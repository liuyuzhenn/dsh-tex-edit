import * as React from 'react'
import {
  BASE_SCALE,
  MAX_CANVAS_PIXELS,
  MAX_DEVICE_PIXEL_RATIO,
  destinationToPage,
  enqueueRender,
  loadPageSizes,
  openPdf,
  TextLayer,
} from './engine.js'
import {
  buildAgentPrompt,
  copyPlainText,
  createAnnotationId,
  loadAnnotations,
  normalizeAnnotationList,
  saveAnnotations,
  sortAnnotationList,
  storageKeyFor,
} from './annotations.js'
import { bridgePost, fetchCompiledPdf } from './texBridge.js'
import { TexWorkbench } from './TexWorkbench.jsx'
import { makeSourceAnchor } from './sourceAnchors.js'
import { ReviewBox } from './ReviewBox.jsx'

const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React
const PAGE_GAP = 12
const PAGE_INSET = 12
const HORIZONTAL_INSET = 24
const PANEL_MARGIN = 8
const WHEEL_ZOOM_MAX_DELTA = 20
const WHEEL_ZOOM_STEP = 0.15
const MAX_RENDERED_PAGES = 6
const SCROLL_SETTLE_MS = 180
const PANEL_POSITION_KEY = 'dsh-tex-edit:annotation-panel-position:v1'
const PANEL_SIZE_KEY = 'dsh-tex-edit:annotation-panel-size:v1'
const PANEL_MIN_WIDTH = 240
const PANEL_MIN_HEIGHT = 180
const pdfViewUiCache = new Map()

function rememberPdfViewUi(key, patch) {
  pdfViewUiCache.set(key, { ...(pdfViewUiCache.get(key) ?? {}), ...patch })
}

// Text layers and link annotations use a separate serial queue. Page paints
// can keep moving through the raster queue while this slower DOM work waits
// for the reader to stop scrolling.
let decorationChain = Promise.resolve()

function enqueueDecoration(work) {
  const next = decorationChain.then(work, work)
  decorationChain = next.then(() => undefined, () => undefined)
  return next
}

function waitForVisiblePage(visiblePagesRef, waitersRef, index, signal) {
  if (visiblePagesRef?.current.has(index) ?? true) return Promise.resolve()
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    let waiters = waitersRef.current.get(index)
    if (waiters === undefined) {
      waiters = new Set()
      waitersRef.current.set(index, waiters)
    }
    const wake = () => {
      waiters.delete(wake)
      if (waiters.size === 0) waitersRef.current.delete(index)
      signal.removeEventListener('abort', wake)
      resolve()
    }
    waiters.add(wake)
    signal.addEventListener('abort', wake, { once: true })
  })
}

function panelRatio(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0
}

function loadPanelPosition() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PANEL_POSITION_KEY) ?? 'null')
    return { x: panelRatio(parsed?.x), y: panelRatio(parsed?.y) }
  } catch {
    return { x: 0, y: 0 }
  }
}

function loadPanelSize() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PANEL_SIZE_KEY) ?? 'null')
    const width = Number(parsed?.width)
    const height = Number(parsed?.height)
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      return { width: Math.max(PANEL_MIN_WIDTH, width), height: Math.max(PANEL_MIN_HEIGHT, height) }
    }
  } catch {}
  return null
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

const pathKey = value => String(value).replace(/\\/g, '/').toLowerCase()

function withWorkerFailure(promise, failure) {
  return Promise.race([promise, failure.then((error) => { throw error })])
}

function openExternal(raw) {
  if (typeof raw !== 'string') return
  try {
    const url = new URL(raw, window.location.href)
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'mailto:') return
    window.open(url.href, '_blank', 'noopener,noreferrer')
  } catch {}
}

/**
 * Remember the document point at the middle of the viewport. When fit-width
 * zoom, a pane resize, or an outline toggle changes page geometry, the same
 * point is put back under that viewport position instead of jumping to the
 * middle of the page.
 */
function captureReadingAnchor(
  scroller,
  layout,
  viewportOffset = scroller === null ? 0 : scroller.clientHeight / 2,
  viewportOffsetX = scroller === null ? 0 : scroller.clientWidth / 2,
) {
  if (scroller === null || layout === null || layout.offsets.length === 0) return null
  const focus = scroller.scrollTop + viewportOffset
  let low = 0
  let high = layout.offsets.length - 1
  let index = 0
  while (low <= high) {
    const middle = (low + high) >> 1
    if (layout.offsets[middle] <= focus) {
      index = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  const height = Math.max(1, layout.heights[index])
  const anchor = {
    index,
    ratio: Math.min(1, Math.max(0, (focus - layout.offsets[index]) / height)),
    viewportOffset,
  }
  if (layout.widths !== undefined) {
    const width = Math.max(1, layout.widths[index])
    const pageLeft = (layout.contentWidth - width) / 2
    anchor.ratioX = Math.min(1, Math.max(0, (scroller.scrollLeft + viewportOffsetX - pageLeft) / width))
    anchor.viewportOffsetX = viewportOffsetX
  }
  return anchor
}

function restoreReadingAnchor(scroller, layout, anchor) {
  const index = Math.min(layout.offsets.length - 1, Math.max(0, anchor.index))
  const focus = layout.offsets[index] + layout.heights[index] * anchor.ratio
  const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
  scroller.scrollTop = Math.max(0, Math.min(maximum, focus - anchor.viewportOffset))
  if (anchor.ratioX !== undefined && layout.widths !== undefined) {
    const width = layout.widths[index]
    const pageLeft = (layout.contentWidth - width) / 2
    const maximumX = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
    scroller.scrollLeft = Math.max(0, Math.min(maximumX, pageLeft + anchor.ratioX * width - anchor.viewportOffsetX))
  }
}

/** Convert a pointer position to percentage coordinates inside a page's content box. */
function pointerInPage(element, event) {
  const bounds = element.getBoundingClientRect()
  const left = bounds.left + element.clientLeft
  const top = bounds.top + element.clientTop
  const width = Math.max(1, element.clientWidth)
  const height = Math.max(1, element.clientHeight)
  return {
    x: Math.min(100, Math.max(0, (event.clientX - left) / width * 100)),
    y: Math.min(100, Math.max(0, (event.clientY - top) / height * 100)),
  }
}

function roundedRect(rect) {
  const round = value => Math.round(value * 1000) / 1000
  return { x: round(rect.x), y: round(rect.y), w: round(rect.w), h: round(rect.h) }
}

/**
 * Geometry for virtual placement. Page boxes are exact from their PDF
 * viewports, so only the rendered pages occupy the DOM at any time.
 */
function makeLayout(sizes, viewportWidth, zoomPreference) {
  if (viewportWidth <= 0 || sizes.length === 0) return null
  const total = sizes.length
  let maxWidth = 0
  for (const size of sizes) maxWidth = Math.max(maxWidth, size.width)
  const fit = Math.min(1, Math.max(0.1, (viewportWidth - HORIZONTAL_INSET) / maxWidth))
  const zoom = zoomPreference ?? fit
  const offsets = new Array(total)
  const heights = new Array(total)
  const widths = new Array(total)
  let y = PAGE_INSET
  for (let index = 0; index < total; index++) {
    offsets[index] = y
    heights[index] = sizes[index].height * zoom
    widths[index] = sizes[index].width * zoom
    y += heights[index] + PAGE_GAP
  }
  return {
    zoom,
    fit,
    offsets,
    heights,
    widths,
    totalHeight: y - PAGE_GAP + PAGE_INSET,
    contentWidth: Math.max(viewportWidth, maxWidth * zoom + HORIZONTAL_INSET),
  }
}

function LoadingState({ label, error, onRetry, retryLabel }) {
  return (
    <div className="dsh-texview-status" data-error={error ? '' : undefined} role={error ? 'alert' : 'status'}>
      <span>{label}</span>
      {error && onRetry && (
        <button type="button" className="dsh-texview-retry" onClick={onRetry}>{retryLabel}</button>
      )}
    </div>
  )
}

/**
 * Own the PDF.js worker, document, and page geometry for one preview body.
 * @param {object} props document body props supplied by the preview slot.
 */
export function FastPdfBody(props) {
  const { content } = props
  const data = content.kind === 'bytes' ? content.data : undefined
  const t = props.t
  const inputState = typeof props.useInput === 'function' ? props.useInput(state => state) : undefined
  const composerDraft = inputState?.draft ?? ''
  const composerPhase = inputState?.phase ?? 'plain'
  const fileMeta = typeof props.useResource === 'function' ? props.useResource(props.resourceAddress) : undefined
  const documentLabel = fileMeta?.value?.absolutePath ?? String(props.resourceAddress ?? 'PDF')
  const [attempt, setAttempt] = useState(0)
  const [compiledData, setCompiledData] = useState(null)
  const [session, setSession] = useState({ status: 'loading' })
  const openedRef = useRef(null)
  const activeData = compiledData ?? data

  useEffect(() => { setCompiledData(null) }, [data])

  useEffect(() => {
    if (activeData === undefined) {
      const opened = openedRef.current
      openedRef.current = null
      if (opened !== null) void opened.dispose()
      setSession({ status: 'unsupported' })
      return undefined
    }
    let cancelled = false
    let opened
    try {
      opened = openPdf(activeData)
    } catch (error) {
      setSession({ status: 'failed', error })
      return undefined
    }
    // Keep a ready preview mounted while replacement bytes open. Otherwise a
    // compile would unmount the source workbench and reset it to the root file.
    setSession(current => current.status === 'ready' ? current : { status: 'loading' })
    opened.failure.then((error) => {
      if (cancelled) return
      const current = openedRef.current
      openedRef.current = null
      if (current !== null) void current.dispose()
      void opened.dispose()
      setSession({ status: 'failed', error })
    })
    opened.document.then((document) => {
      if (cancelled) {
        void opened.dispose()
        return
      }
      const previous = openedRef.current
      openedRef.current = opened
      if (previous !== null && previous !== opened) void previous.dispose()
      setSession({ status: 'ready', document, failure: opened.failure })
    }, (error) => {
      const current = openedRef.current
      openedRef.current = null
      if (current !== null && current !== opened) void current.dispose()
      void opened.dispose()
      if (!cancelled) setSession({ status: 'failed', error })
    })
    return () => {
      cancelled = true
      if (openedRef.current !== opened) void opened.dispose()
    }
  }, [activeData, attempt])
  useEffect(() => () => {
    const opened = openedRef.current
    openedRef.current = null
    if (opened !== null) void opened.dispose()
  }, [])

  if (session.status === 'unsupported') {
    return <div className="dsh-texview-root"><LoadingState label={t('unsupported')} /></div>
  }
  if (session.status === 'failed') {
    const label = session.error?.name === 'PasswordException'
      ? t('password')
      : t('failed', { message: messageOf(session.error) })
    return (
      <div className="dsh-texview-root">
        <LoadingState label={label} error onRetry={() => setAttempt(value => value + 1)} retryLabel={t('retry')} />
      </div>
    )
  }
  if (session.status === 'loading') {
    return <div className="dsh-texview-root"><LoadingState label={t('loading')} /></div>
  }
  return (
    <FastPdfDocumentView
      document={session.document}
      workerFailure={session.failure}
      storageKey={storageKeyFor(String(props.resourceAddress))}
      inputActions={props.inputActions}
      composerDraft={composerDraft}
      composerPhase={composerPhase}
      documentLabel={documentLabel}
      onPdfCompiled={bytes => setCompiledData(bytes)}
      scrollportRef={props.scrollportRef}
      t={t}
    />
  )
}

function FastPdfDocumentView({
  document: pdfDocument, workerFailure, storageKey, inputActions, composerDraft, composerPhase, documentLabel, onPdfCompiled,
  scrollportRef, t,
}) {
  const [failure, setFailure] = useState(undefined)
  const [attempt, setAttempt] = useState(0)
  const [readyView, setReadyView] = useState(null)

  useEffect(() => {
    let alive = true
    setFailure(undefined)
    withWorkerFailure(Promise.all([
      loadPageSizes(pdfDocument),
      pdfDocument.getOutline().catch(() => null),
      pdfDocument.getPageLabels().catch(() => null),
    ]), workerFailure).then(([sizes, outline, labels]) => {
      if (alive) {
        setReadyView({
          document: pdfDocument,
          workerFailure,
          sizes,
          outline: Array.isArray(outline) ? outline : [],
          labels: Array.isArray(labels) && labels.length === sizes.length ? labels : null,
        })
      }
    }, (error) => {
      if (alive) setFailure(error)
    })
    return () => { alive = false }
  }, [pdfDocument, workerFailure, attempt])

  if (failure !== undefined) {
    return (
      <div className="dsh-texview-root">
        <LoadingState label={t('failed', { message: messageOf(failure) })} error
          onRetry={() => setAttempt(value => value + 1)} retryLabel={t('retry')} />
      </div>
    )
  }
  if (readyView === null) {
    return (
      <div className="dsh-texview-root">
        <LoadingState label={t('preparing', { count: pdfDocument.numPages })} />
      </div>
    )
  }
  return (
    <FastPdfLayout
      key={storageKey}
      document={readyView.document}
      sizes={readyView.sizes}
      outline={readyView.outline}
      labels={readyView.labels}
      workerFailure={readyView.workerFailure}
      storageKey={storageKey}
      inputActions={inputActions}
      composerDraft={composerDraft}
      composerPhase={composerPhase}
      documentLabel={documentLabel}
      onPdfCompiled={onPdfCompiled}
      scrollportRef={scrollportRef}
      t={t}
    />
  )
}

function FastPdfLayout({
  document: pdfDocument, sizes, outline, labels, workerFailure, storageKey, inputActions, composerDraft,
  composerPhase, documentLabel, onPdfCompiled, scrollportRef, t,
}) {
  const total = sizes.length
  const initialUiRef = useRef(null)
  if (initialUiRef.current === null) {
    const cached = pdfViewUiCache.get(storageKey) ?? {}
    initialUiRef.current = {
      outlineOpen: cached.outlineOpen === true,
      annotationsOpen: cached.annotationsOpen === true,
      highlightsVisible: cached.highlightsVisible !== false,
      showResolvedAnnotations: cached.showResolvedAnnotations === true,
      zoomPreference: Number.isFinite(cached.zoomPreference)
        ? Math.min(3, Math.max(0.25, cached.zoomPreference))
        : null,
      texOpen: cached.texOpen !== false,
      texOnRight: cached.texOnRight === true,
      texShare: Number.isFinite(cached.texShare)
        ? Math.min(0.70, Math.max(0.22, cached.texShare))
        : 0.42,
    }
  }
  const initialUi = initialUiRef.current
  const [viewportWidth, setViewportWidth] = useState(0)
  const [pageWindow, setPageWindow] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [outlineOpen, setOutlineOpen] = useState(initialUi.outlineOpen)
  const [outlineWidth, setOutlineWidth] = useState(0)
  const [zoomPreference, setZoomPreference] = useState(initialUi.zoomPreference)
  const [scrollerNode, setScrollerNode] = useState(null)
  const [selectionAction, setSelectionAction] = useState(null)
  const scrollerRef = useRef(null)
  const outlineRef = useRef(null)
  const currentPageRef = useRef(1)
  const anchorRef = useRef(null)
  const jumpRef = useRef(null)
  const pendingScrollRef = useRef(null)
  const viewportWidthRef = useRef(0)
  const zoomTargetRef = useRef(null)
  const pageWindowRef = useRef([])
  const renderedZoomRef = useRef(null)
  const scrollActivityRef = useRef(0)
  const visiblePagesRef = useRef(new Set())
  const visibilityWaitersRef = useRef(new Map())
  const [annotations, setAnnotations] = useState(() => loadAnnotations(storageKey, total))
  const [highlightsVisible, setHighlightsVisible] = useState(initialUi.highlightsVisible)
  const [annotationsOpen, setAnnotationsOpen] = useState(initialUi.annotationsOpen)
  const [pending, setPending] = useState(null)
  const [draftComment, setDraftComment] = useState('')
  const [activeAnnotation, setActiveAnnotation] = useState(null)
  const [annotationReveal, setAnnotationReveal] = useState(null)
  const [toast, setToast] = useState('')
  const [storageFailed, setStorageFailed] = useState(false)
  const [lastDeleted, setLastDeleted] = useState(null)
  const [reviewBusyId, setReviewBusyId] = useState(null)
  const [excludedAiIds, setExcludedAiIds] = useState(() => new Set())
  const [showResolvedAnnotations, setShowResolvedAnnotations] = useState(initialUi.showResolvedAnnotations)
  const annotationsRef = useRef(annotations)
  const annotationSyncRef = useRef({ projectDir: null, ready: false, lastSerialized: null, saving: false })
  const toastTimerRef = useRef(null)
  const mainRef = useRef(null)
  const moreRef = useRef(null)
  const [texProject, setTexProject] = useState(null)
  const [texProjectError, setTexProjectError] = useState('')
  const [texProjectNonce, setTexProjectNonce] = useState(0)
  const [texOpen, setTexOpen] = useState(initialUi.texOpen)
  const [texOnRight, setTexOnRight] = useState(initialUi.texOnRight)
  const [texShare, setTexShare] = useState(initialUi.texShare)
  const [texSyncTarget, setTexSyncTarget] = useState(null)
  const [texPulse, setTexPulse] = useState(null)
  useEffect(() => {
    rememberPdfViewUi(storageKey, {
      outlineOpen, annotationsOpen, highlightsVisible, showResolvedAnnotations,
      zoomPreference, texOpen, texOnRight, texShare,
    })
  }, [storageKey, outlineOpen, annotationsOpen, highlightsVisible, showResolvedAnnotations, zoomPreference, texOpen, texOnRight, texShare])
  useLayoutEffect(() => {
    const outline = outlineRef.current
    if (!outlineOpen || texProject === null || !texOpen || outline === null) {
      setOutlineWidth(0)
      return undefined
    }
    const updateWidth = () => {
      const width = outline.getBoundingClientRect().width
      setOutlineWidth(previous => Math.abs(previous - width) < 0.5 ? previous : width)
    }
    updateWidth()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateWidth)
    observer?.observe(outline)
    return () => observer?.disconnect()
  }, [outlineOpen, texProject, texOpen])
  annotationsRef.current = annotations
  const splitDragRef = useRef(null)
  const pulseTimerRef = useRef(null)

  const layout = useMemo(() => makeLayout(sizes, viewportWidth, zoomPreference), [sizes, viewportWidth, zoomPreference])
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  viewportWidthRef.current = viewportWidth

  const showToast = useCallback((message) => {
    setToast(message)
    clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(''), 2600)
  }, [])
  useEffect(() => () => {
    clearTimeout(toastTimerRef.current)
    clearTimeout(pulseTimerRef.current)
  }, [])
  useEffect(() => {
    if (selectionAction === null) return undefined
    const dismiss = (event) => {
      if (event.type === 'pointerdown' && event.target instanceof Element
        && event.target.closest('[data-tex-selection-action]')) return
      setSelectionAction(null)
    }
    window.addEventListener('pointerdown', dismiss, true)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('pointerdown', dismiss, true)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [selectionAction])
  useEffect(() => {
    const closeMore = (event) => {
      if (moreRef.current?.open && !moreRef.current.contains(event.target)) moreRef.current.open = false
    }
    const closeMoreOnEscape = (event) => {
      if (event.key === 'Escape' && moreRef.current?.open) moreRef.current.open = false
    }
    document.addEventListener('pointerdown', closeMore, true)
    document.addEventListener('keydown', closeMoreOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMore, true)
      document.removeEventListener('keydown', closeMoreOnEscape)
    }
  }, [])
  useEffect(() => {
    setStorageFailed(!saveAnnotations(storageKey, annotations))
  }, [annotations, storageKey])

  useEffect(() => {
    if (texProject === null) return undefined
    let cancelled = false
    const sync = annotationSyncRef.current
    sync.projectDir = texProject.projectDir
    sync.ready = false
    sync.lastSerialized = null
    void (async () => {
      try {
        const host = await bridgePost('/annotations', { projectDir: texProject.projectDir })
        if (cancelled) return
        if (host.exists) {
          const normalized = normalizeAnnotationList(host.annotations, total)
          sync.lastSerialized = JSON.stringify(normalized)
          sync.ready = true
          if (sync.lastSerialized !== JSON.stringify(annotationsRef.current)) setAnnotations(normalized)
        } else {
          const local = annotationsRef.current
          if (local.length > 0) {
            await bridgePost('/annotations-save', { projectDir: texProject.projectDir, annotations: local })
            if (cancelled) return
          }
          sync.lastSerialized = JSON.stringify(local)
          sync.ready = true
        }
      } catch {
        if (!cancelled) sync.ready = false
      }
    })()
    return () => { cancelled = true }
  }, [texProject?.projectDir, total])

  useEffect(() => {
    if (texProject === null) return
    const sync = annotationSyncRef.current
    const projectDir = texProject.projectDir
    if (!sync.ready || sync.projectDir !== projectDir) return
    const serialized = JSON.stringify(annotations)
    if (serialized === sync.lastSerialized) return
    sync.lastSerialized = serialized
    sync.saving = true
    void bridgePost('/annotations-save', { projectDir, annotations })
      .catch(() => { if (sync.lastSerialized === serialized) sync.lastSerialized = null })
      .finally(() => { if (sync.projectDir === projectDir) sync.saving = false })
  }, [annotations, texProject?.projectDir])

  useEffect(() => {
    if (texProject === null) return undefined
    const projectDir = texProject.projectDir
    let cancelled = false
    let timer
    const poll = async () => {
      const sync = annotationSyncRef.current
      if (!cancelled && sync.ready && !sync.saving && sync.projectDir === projectDir) {
        try {
          const host = await bridgePost('/annotations', { projectDir })
          if (cancelled) return
          if (host.exists) {
            const normalized = normalizeAnnotationList(host.annotations, total)
            const serialized = JSON.stringify(normalized)
            if (serialized !== sync.lastSerialized) {
              sync.lastSerialized = serialized
              if (serialized !== JSON.stringify(annotationsRef.current)) setAnnotations(normalized)
            }
          }
        } catch {}
      }
      if (!cancelled) timer = setTimeout(poll, 1400)
    }
    timer = setTimeout(poll, 900)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [texProject?.projectDir, total])

  const revealAnnotation = useCallback((id) => {
    setActiveAnnotation(id)
    setAnnotationsOpen(true)
    setAnnotationReveal({ id, nonce: Date.now() + Math.random() })
  }, [])
  useEffect(() => {
    let alive = true
    setTexProject(null)
    setTexProjectError('')
    if (!/\.pdf$/i.test(documentLabel)) return
    bridgePost('/project', { pdfPath: documentLabel }).then((project) => {
      if (!alive) return
      if (project.tex !== null && project.rootTex) {
        setTexProject(project)
      } else {
        setTexProjectError(t('texProjectNotFound'))
      }
    }).catch((error) => {
      if (alive) setTexProjectError(String(error?.message ?? error))
    })
    return () => { alive = false }
  }, [documentLabel, texProjectNonce, t])

  const bindScroller = useCallback((node) => {
    scrollerRef.current = node
    setScrollerNode(node)
  }, [])

  const updateView = useCallback(() => {
    const scroller = scrollerRef.current
    const currentLayout = layoutRef.current
    if (scroller === null || currentLayout === null) return
    const top = Math.max(0, scroller.scrollTop)
    const bottom = top + scroller.clientHeight
    const count = currentLayout.offsets.length
    let low = 0
    let high = count - 1
    let firstVisible = count
    while (low <= high) {
      const middle = (low + high) >> 1
      if (currentLayout.offsets[middle] + currentLayout.heights[middle] <= top) low = middle + 1
      else {
        firstVisible = middle
        high = middle - 1
      }
    }
    if (firstVisible >= count) return
    let lastVisible = firstVisible - 1
    for (let index = firstVisible; index < count; index++) {
      if (currentLayout.offsets[index] >= bottom) break
      lastVisible = index
    }
    if (lastVisible < firstVisible) {
      visiblePagesRef.current = new Set()
      return
    }
    const visiblePages = new Set()
    for (let index = firstVisible; index <= lastVisible; index++) visiblePages.add(index)
    visiblePagesRef.current = visiblePages
    for (const index of visiblePages) {
      const waiters = visibilityWaitersRef.current.get(index)
      if (waiters === undefined) continue
      visibilityWaitersRef.current.delete(index)
      for (const wake of [...waiters]) wake()
    }
    const first = Math.max(0, firstVisible - 1)
    const last = Math.min(count - 1, lastVisible + 1)
    const target = []
    for (let index = first; index <= last; index++) target.push(index)
    const targetSet = new Set(target)
    const previous = [...pageWindowRef.current].sort((left, right) => left - right)
    let next = renderedZoomRef.current === currentLayout.zoom
      ? pageWindowRef.current.filter(index => index >= 0 && index < count)
      : []
    renderedZoomRef.current = currentLayout.zoom
    next = next.filter(index => !targetSet.has(index))
    next.push(...target)
    const limit = Math.max(MAX_RENDERED_PAGES, target.length)
    while (next.length > limit) next.shift()
    const sorted = [...next].sort((left, right) => left - right)
    pageWindowRef.current = next
    if (sorted.length !== previous.length || sorted.some((value, index) => value !== previous[index])) {
      setPageWindow(sorted)
    }
    let strongest = firstVisible
    let strongestOverlap = -1
    for (let index = firstVisible; index <= lastVisible; index++) {
      const overlap = Math.min(bottom, currentLayout.offsets[index] + currentLayout.heights[index])
        - Math.max(top, currentLayout.offsets[index])
      if (overlap > strongestOverlap) {
        strongestOverlap = overlap
        strongest = index
      }
    }
    let page = strongest + 1
    const jumped = jumpRef.current
    if (jumped !== null) {
      // Keep an explicit navigation target until a real scroll happens:
      // bottom-clamped last pages and short pages can otherwise lose the
      // largest-overlap tie immediately after the jump.
      if (Math.abs(scroller.scrollTop - jumped.scrollTop) <= 1.5) page = jumped.page
      else jumpRef.current = null
    }
    currentPageRef.current = page
    setCurrentPage(previous => previous === page ? previous : page)
  }, [])

  const restoreScroll = useCallback((top) => {
    const scroller = scrollerRef.current
    const currentLayout = layoutRef.current
    if (scroller === null) return
    if (currentLayout === null) {
      pendingScrollRef.current = top
      return
    }
    pendingScrollRef.current = null
    jumpRef.current = null
    const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    scroller.scrollTop = Math.max(0, Math.min(maximum, top))
    updateView()
  }, [updateView])
  const navigation = useMemo(() => ({ revealLine: () => {}, restoreScroll }), [restoreScroll])

  useEffect(() => {
    if (scrollerNode === null) return
    scrollportRef(scrollerNode, navigation)
    return () => { scrollportRef(null) }
  }, [scrollerNode, navigation, scrollportRef])

  useEffect(() => {
    if (scrollerNode === null) return
    const measure = () => {
      const width = scrollerNode.clientWidth
      if (width === viewportWidthRef.current) return
      anchorRef.current = captureReadingAnchor(scrollerNode, layoutRef.current)
      viewportWidthRef.current = width
      setViewportWidth(width)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scrollerNode)
    const onScroll = () => {
      scrollActivityRef.current = performance.now()
      updateView()
    }
    scrollerNode.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      scrollerNode.removeEventListener('scroll', onScroll)
    }
  }, [scrollerNode, updateView])

  // Ctrl+wheel (and trackpad pinch, which Chromium reports as Ctrl+wheel)
  // zooms around the document point under the pointer. The listener is
  // non-passive so this does not trigger Chromium's own page zoom.
  useEffect(() => {
    if (scrollerNode === null) return
    const onWheel = (event) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      const currentLayout = layoutRef.current
      if (currentLayout === null) return
      const unit = event.deltaMode === 1
        ? 16
        : event.deltaMode === 2 ? scrollerNode.clientHeight : 1
      const delta = Math.max(-WHEEL_ZOOM_MAX_DELTA, Math.min(WHEEL_ZOOM_MAX_DELTA, event.deltaY * unit))
      if (delta === 0) return
      const base = zoomTargetRef.current ?? currentLayout.zoom
      const scale = 1 - (delta / WHEEL_ZOOM_MAX_DELTA) * WHEEL_ZOOM_STEP
      const next = Math.min(3, Math.max(0.25, Math.round(
        base * scale * 1000,
      ) / 1000))
      if (Math.abs(next - base) < 0.0005) return
      zoomTargetRef.current = next
      const bounds = scrollerNode.getBoundingClientRect()
      anchorRef.current = captureReadingAnchor(
        scrollerNode,
        currentLayout,
        event.clientY - bounds.top,
        event.clientX - bounds.left,
      )
      setZoomPreference(next)
    }
    scrollerNode.addEventListener('wheel', onWheel, { passive: false })
    return () => { scrollerNode.removeEventListener('wheel', onWheel) }
  }, [scrollerNode])

  // Reflow keeps the document point at the viewport middle fixed. A pending
  // restore from TextPreview is applied only once the virtual layout exists.
  useLayoutEffect(() => {
    if (layout === null) return
    const scroller = scrollerRef.current
    if (anchorRef.current !== null && scroller !== null) {
      restoreReadingAnchor(scroller, layout, anchorRef.current)
      anchorRef.current = null
      jumpRef.current = null
    }
    if (pendingScrollRef.current !== null && scroller !== null) {
      const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      scroller.scrollTop = Math.max(0, Math.min(maximum, pendingScrollRef.current))
      pendingScrollRef.current = null
      jumpRef.current = null
    }
    zoomTargetRef.current = null
    updateView()
  }, [layout, total, updateView])

  const displayedLabel = labels?.[currentPage - 1] ?? String(currentPage)
  useEffect(() => {
    setPageInput(displayedLabel)
  }, [displayedLabel])

  const goToPage = useCallback((page) => {
    const scroller = scrollerRef.current
    const currentLayout = layoutRef.current
    if (scroller === null || currentLayout === null) return
    const index = Math.min(total - 1, Math.max(0, Math.round(page) - 1))
    const centered = currentLayout.offsets[index] + currentLayout.heights[index] / 2 - scroller.clientHeight / 2
    const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    scroller.scrollTop = Math.max(0, Math.min(maximum, centered))
    jumpRef.current = { page: index + 1, scrollTop: scroller.scrollTop }
    currentPageRef.current = index + 1
    setCurrentPage(index + 1)
    updateView()
  }, [total, updateView])

  const submitPage = (event) => {
    event.preventDefault()
    const raw = pageInput.trim()
    let target = null
    if (labels !== null) {
      const labelIndex = labels.indexOf(raw)
      if (labelIndex !== -1) target = labelIndex + 1
    }
    if (target === null) {
      const physical = raw.startsWith('#') ? raw.slice(1) : raw
      if (/^\d+$/.test(physical)) {
        const parsed = Number.parseInt(physical, 10)
        if (parsed >= 1 && parsed <= total) target = parsed
      }
    }
    if (target !== null) goToPage(target)
    else setPageInput(displayedLabel)
  }

  const toggleOutline = () => {
    anchorRef.current = captureReadingAnchor(scrollerRef.current, layoutRef.current)
    setOutlineOpen(open => !open)
  }

  const stepZoom = (direction) => {
    const currentLayout = layoutRef.current
    if (currentLayout === null) return
    const base = zoomTargetRef.current ?? currentLayout.zoom
    const next = Math.min(3, Math.max(0.25, Math.round((base + direction * 0.1) * 10) / 10))
    if (Math.abs(next - base) < 0.001) return
    zoomTargetRef.current = next
    anchorRef.current = captureReadingAnchor(scrollerRef.current, currentLayout)
    setZoomPreference(next)
  }

  const fitWidth = () => {
    if (zoomPreference === null) return
    zoomTargetRef.current = null
    anchorRef.current = captureReadingAnchor(scrollerRef.current, layoutRef.current)
    setZoomPreference(null)
  }

  const toggleAnnotations = () => {
    setAnnotationsOpen(open => !open)
  }

  const proposeAnnotation = (draft) => {
    if (pending !== null && draftComment.trim().length > 0) {
      showToast(t('draftPendingWarning'))
      return false
    }
    setPending(draft)
    setDraftComment('')
    setActiveAnnotation(null)
    setAnnotationsOpen(true)
    return true
  }

  const findProjectFile = (hit) => texProject === null ? undefined
    : texProject.files.find(file => pathKey(file.path) === pathKey(hit.input))

  const inversePoint = async (pageNumber, xPercent, yPercent) => {
    if (texProject === null) return null
    const size = sizes[pageNumber - 1]
    if (size === undefined) return null
    try {
      const response = await bridgePost('/inverse', {
        pdfPath: texProject.inversePdfPath ?? texProject.expectedPdf ?? documentLabel,
        texVersion: texProject.config?.texVersion ?? 'auto',
        page: pageNumber,
        x: xPercent / 100 * size.width * 0.75,
        y: yPercent / 100 * size.height * 0.75,
      })
      for (const hit of response.hits ?? []) {
        const file = findProjectFile(hit)
        if (file !== undefined) return { file, line: hit.line, column: hit.column }
      }
    } catch {}
    return null
  }

  const inverseRange = async (pageNumber, rects) => {
    if (texProject === null || rects.length === 0) return null
    const first = rects[0]
    const last = rects[rects.length - 1]
    const start = await inversePoint(pageNumber, first.x + first.w / 2, first.y + first.h / 2)
    if (start === null) return null
    let end = start
    if (rects.length > 1) {
      const maybeEnd = await inversePoint(pageNumber, last.x + last.w / 2, last.y + last.h / 2)
      if (maybeEnd !== null && pathKey(maybeEnd.file.path) === pathKey(start.file.path)) end = maybeEnd
    }
    const line = Math.min(start.line, end.line)
    const endLine = Math.max(start.line, end.line)
    let anchor = null
    try {
      const data = await bridgePost('/read', { path: start.file.path })
      anchor = makeSourceAnchor(data.content, line, endLine)
    } catch {}
    return {
      file: start.file,
      column: start.column,
      source: { file: start.file.relative, line, endLine, ...(anchor ? { anchor, anchorState: 'ok' } : {}) },
    }
  }

  const handleTextMouseUp = (event) => {
    if (event.button !== 0) return
    const altLocate = event.altKey
    const origin = event.target instanceof Element ? event.target : null
    const originPage = origin?.closest('[data-texview-page]') ?? null
    if (origin === null || originPage === null) return
    const selection = window.getSelection()
    const range = selection !== null && !selection.isCollapsed && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null
    if (range === null) {
      setSelectionAction(null)
      // Plain clicks never navigate; Alt+click is the explicit PDF → source gesture.
      if (texProject === null || !altLocate) return
      const pageNumber = Number(originPage.getAttribute('data-texview-page'))
      const point = pointerInPage(originPage, event)
      void inversePoint(pageNumber, point.x, point.y).then((hit) => {
        if (hit !== null) {
          setTexSyncTarget({ file: hit.file.path, column: hit.column, line: hit.line, nonce: Date.now() })
        }
      })
      return
    }
    const pageOf = (node) => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)
      ?.closest?.('[data-texview-page]')
    const startPage = pageOf(range.startContainer) ?? null
    const endPage = pageOf(range.endContainer) ?? null
    if (startPage === null || startPage !== endPage) {
      setSelectionAction(null)
      return
    }
    const pageNumber = Number(startPage.getAttribute('data-texview-page'))
    if (!Number.isInteger(pageNumber)) return
    const bounds = startPage.getBoundingClientRect()
    const contentLeft = bounds.left + startPage.clientLeft
    const contentTop = bounds.top + startPage.clientTop
    const width = Math.max(1, startPage.clientWidth)
    const height = Math.max(1, startPage.clientHeight)
    const rawRects = []
    for (const clientRect of range.getClientRects()) {
      if (clientRect.width < 0.5 || clientRect.height < 0.5) continue
      const x = Math.max(0, Math.min(100, (clientRect.left - contentLeft) / width * 100))
      const y = Math.max(0, Math.min(100, (clientRect.top - contentTop) / height * 100))
      const right = Math.max(0, Math.min(100, (clientRect.right - contentLeft) / width * 100))
      const bottom = Math.max(0, Math.min(100, (clientRect.bottom - contentTop) / height * 100))
      if (right - x <= 0 || bottom - y <= 0) continue
      rawRects.push(roundedRect({ x, y, w: right - x, h: bottom - y }))
    }
    rawRects.sort((left, right) => left.y - right.y || left.x - right.x)
    const rects = []
    for (const rect of rawRects) {
      const previous = rects[rects.length - 1]
      if (previous !== undefined && Math.abs(previous.y - rect.y) < 0.2
        && Math.abs(previous.h - rect.h) < 0.2 && rect.x <= previous.x + previous.w + 0.4) {
        const right = Math.max(previous.x + previous.w, rect.x + rect.w)
        previous.w = Math.round((right - previous.x) * 1000) / 1000
      } else {
        rects.push({ ...rect })
      }
    }
    const fullQuote = selection.toString().replace(/\s+/g, ' ').trim()
    if (rects.length === 0 || fullQuote.length === 0) return
    const quote = fullQuote.length > 4000
      ? `${fullQuote.slice(0, 4000)} …（原文较长，已截断；本次共选中 ${fullQuote.length} 个字符）`
      : fullQuote
    if (altLocate) {
      setSelectionAction(null)
      if (texProject === null) return
      void inverseRange(pageNumber, rects).then((mapped) => {
        if (mapped !== null) {
          setTexSyncTarget({
            file: mapped.file.path, column: mapped.column, line: mapped.source.line,
            nonce: Date.now(),
          })
        }
      })
      return
    }
    const rangeRects = [...range.getClientRects()]
    const selectionRect = rangeRects[rangeRects.length - 1] ?? range.getBoundingClientRect()
    const below = selectionRect.bottom + 42 <= window.innerHeight
    setSelectionAction({
      page: pageNumber,
      rects,
      quote,
      x: Math.max(72, Math.min(window.innerWidth - 72, selectionRect.left + selectionRect.width / 2)),
      y: below ? selectionRect.bottom + 8 : Math.max(8, selectionRect.top - 38),
    })
  }

  const addAnnotationFromSelection = () => {
    const draft = selectionAction
    if (draft === null) return
    setSelectionAction(null)
    const pendingToken = createAnnotationId()
    const accepted = proposeAnnotation({
      token: pendingToken, kind: 'text', page: draft.page, rects: draft.rects, quote: draft.quote,
      source: null, sourceState: 'locating',
    })
    if (!accepted) {
      window.getSelection()?.removeAllRanges()
      return
    }
    void inverseRange(draft.page, draft.rects).then((mapped) => {
      if (mapped !== null) {
        setTexSyncTarget({
          file: mapped.file.path, column: mapped.column, line: mapped.source.line,
          nonce: Date.now(),
        })
        setPending(previous => previous !== null && previous.token === pendingToken
          ? { ...previous, source: mapped.source, sourceState: 'mapped' }
          : previous)
      } else {
        setPending(previous => previous !== null && previous.token === pendingToken
          ? { ...previous, source: null, sourceState: 'unmapped' }
          : previous)
      }
    })
  }

  const savePending = () => {
    const comment = draftComment.trim()
    if (pending === null || pending.sourceState === 'locating' || comment.length === 0) return
    const now = new Date().toISOString()
    const annotation = {
      id: createAnnotationId(),
      page: pending.page,
      kind: pending.kind,
      rects: pending.rects,
      quote: pending.quote ?? '',
      source: pending.source ?? null,
      comment,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    }
    setAnnotations(previous => sortAnnotationList([...previous, annotation]))
    setPending(null)
    setDraftComment('')
    setActiveAnnotation(annotation.id)
    window.getSelection()?.removeAllRanges()
    showToast(t('savedToast'))
  }

  const cancelPending = () => {
    setPending(null)
    setDraftComment('')
    window.getSelection()?.removeAllRanges()
  }

  const updateAnnotationComment = (id, comment) => {
    setAnnotations(previous => previous.map(annotation => annotation.id === id
      ? { ...annotation, comment, updatedAt: new Date().toISOString() }
      : annotation))
  }

  const updateAnnotationStatus = (id, status) => {
    if (status !== 'open' && status !== 'resolved') return
    setAnnotations(previous => previous.map(annotation => annotation.id === id
      ? {
          ...annotation, status, reviewDecision: undefined, reviewNote: undefined,
          updatedAt: new Date().toISOString(),
        }
      : annotation))
  }

  const placePromptInComposer = async (prompt, filledKey, appendedKey, copiedKey = 'aiPromptCopied') => {
    const existing = composerDraft.trim().length > 0
    if (inputActions !== undefined && typeof inputActions.setDraft === 'function'
      && composerPhase === 'plain') {
      try {
        inputActions.setDraft(existing ? `${composerDraft.replace(/\s+$/, '')}\n\n${prompt}` : prompt)
        showToast(t(existing ? appendedKey : filledKey))
        return
      } catch {}
    }
    const copied = await copyPlainText(prompt)
    showToast(t(copied ? copiedKey : 'copyFailed'))
  }

  const decideReview = async (id, decision, note) => {
    if (texProject === null || reviewBusyId !== null) return
    const annotation = annotations.find(item => item.id === id)
    if (annotation === undefined) return
    const number = annotations.indexOf(annotation) + 1
    setReviewBusyId(id)
    try {
      const result = await bridgePost('/review-decide', {
        projectDir: texProject.projectDir, id, decision, note,
      })
      const normalized = normalizeAnnotationList([result.annotation], total)[0] ?? result.annotation
      setAnnotations(previous => previous.map(item => item.id === id ? normalized : item))
      if (decision === 'adjust') {
        const location = annotation.source ? `（${annotation.source.file}:${annotation.source.line}）` : ''
        const prompt = `请在当前 AI 修改的基础上继续调整第 ${number} 条批注${location}。不要回退当前已保留的修改。\n调整要求：${note}\n请先用 tex_edit_annotations 读取该批注的 reviewChanges 和 reviewNote，按当前项目设置继续处理。`
        await placePromptInComposer(prompt, 'reviewAdjustFilled', 'reviewAdjustAppended', 'reviewAdjustCopied')
      } else if (decision === 'accept') {
        showToast(t('reviewAccepted'))
      } else {
        showToast(t('reviewRejected'))
      }
    } catch (error) {
      showToast(t('reviewSaveFailed', { message: String(error?.message ?? error) }))
    } finally {
      setReviewBusyId(null)
    }
  }

  const deleteAnnotation = (id) => {
    const target = annotations.find(annotation => annotation.id === id)
    if (target === undefined) return
    setLastDeleted(target)
    setAnnotations(previous => previous.filter(annotation => annotation.id !== id))
    if (activeAnnotation === id) setActiveAnnotation(null)
    showToast(t('deletedToast'))
  }

  const undoDelete = () => {
    if (lastDeleted === null) return
    setAnnotations(previous => sortAnnotationList([...previous, lastDeleted]))
    setActiveAnnotation(lastDeleted.id)
    setLastDeleted(null)
    showToast(t('deleteUndone'))
  }

  const sendReviewToAi = async () => {
    if (annotations.length === 0) return
    const selected = annotations.filter(annotation =>
      annotation.status !== 'resolved' && !excludedAiIds.has(annotation.id))
    if (selected.length === 0) {
      showToast(t(annotations.some(annotation => annotation.status !== 'resolved')
        ? 'aiPromptNoSelection'
        : 'aiPromptNoPending'))
      return
    }
    const prompt = buildAgentPrompt(selected)
    if (prompt.length === 0) {
      showToast(t('aiPromptNoPending'))
      return
    }
    await placePromptInComposer(prompt, 'aiPromptAdded', 'aiPromptAppended')
  }

  const toggleAiSelection = (id) => {
    setExcludedAiIds(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const jumpToSourceLine = async (file, line) => {
    if (texProject === null) return
    try {
      const response = await bridgePost('/forward', {
        rootTex: texProject.rootTex, file, line: Math.max(1, line), column: 1,
        pdfPath: texProject.expectedPdf, texVersion: texProject.config?.texVersion ?? 'auto',
      })
      const box = response.boxes?.[0]
      if (box === undefined) return
      const index = box.page - 1
      const size = sizes[index]
      const currentLayout = layoutRef.current
      const scroller = scrollerRef.current
      if (size === undefined || currentLayout === undefined || currentLayout === null || scroller === null) return
      const widthPt = size.width * 0.75
      const heightPt = size.height * 0.75
      const x = Math.min(100, Math.max(0, box.x / widthPt * 100))
      const y = Math.min(100, Math.max(0, box.y / heightPt * 100))
      const w = Math.min(100 - x, Math.max(0.5, box.width / widthPt * 100))
      const h = Math.min(100 - y, Math.max(0.5, box.height / heightPt * 100))
      const target = currentLayout.offsets[index] + currentLayout.heights[index] * y / 100 - scroller.clientHeight * 0.32
      const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      scroller.scrollTop = Math.max(0, Math.min(maximum, target))
      jumpRef.current = { page: box.page, scrollTop: scroller.scrollTop }
      currentPageRef.current = box.page
      setCurrentPage(box.page)
      setTexPulse({ page: box.page, x, y, w, h, nonce: Date.now() })
      clearTimeout(pulseTimerRef.current)
      pulseTimerRef.current = setTimeout(() => setTexPulse(null), 2400)
      updateView()
    } catch (error) {
      showToast(t('sourceJumpFailed', { message: String(error?.message ?? error) }))
    }
  }

  const handleCompiledPdf = async (result) => {
    try {
      const bytes = await fetchCompiledPdf(result.pdfPath)
      onPdfCompiled?.(bytes)
      // Keep the workbench mounted so compilation does not reset the active
      // source tab, cursor or scroll position back to the root document.
      try {
        const relocated = await bridgePost('/annotations-reanchor', {
          projectDir: texProject.projectDir,
          annotations: annotationsRef.current,
        })
        if (relocated.changed) setAnnotations(normalizeAnnotationList(relocated.annotations, total))
      } catch {}
    } catch (error) {
      showToast(t('texPdfRefreshFailed', { message: String(error?.message ?? error) }))
    }
  }

  const saveProjectSettings = async (config) => {
    if (texProject === null) return null
    const project = await bridgePost('/project-config', {
      projectDir: texProject.projectDir,
      pdfPath: documentLabel,
      config,
    })
    setTexProject(project)
    return project
  }

  const updateTexFileTree = (files, directories) => {
    setTexProject(current => current === null ? current : {
      ...current,
      files: Array.isArray(files) ? files : current.files,
      directories: Array.isArray(directories) ? directories : (current.directories ?? []),
    })
  }

  const devicePixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, 1), MAX_DEVICE_PIXEL_RATIO)
  const pages = pageWindow
  const numberedAnnotations = annotations.map((annotation, index) => ({ ...annotation, number: index + 1 }))
  const visibleNumberedAnnotations = showResolvedAnnotations
    ? numberedAnnotations
    : numberedAnnotations.filter(annotation => annotation.status !== 'resolved')
  const visibleAnnotationCount = visibleNumberedAnnotations.length
  const workbenchActive = texProject !== null && texOpen
  const texPane = workbenchActive ? (
    <TexWorkbench
      key={texProject.rootTex}
      project={texProject}
      syncTarget={texSyncTarget}
      onForward={jumpToSourceLine}
      onSaveConfig={saveProjectSettings}
      onFileTreeChange={updateTexFileTree}
      onCompiled={handleCompiledPdf}
      t={t}
      style={{
        flex: `0 0 ${(texShare * 100).toFixed(2)}%`,
        width: `${(texShare * 100).toFixed(2)}%`,
        order: texOnRight ? 3 : 1,
      }}
    />
  ) : null
  const texSplitter = workbenchActive ? (
    <div className="dsh-texedit-splitter" role="separator" aria-orientation="vertical"
      style={{ order: 2 }}
      aria-label={t('texResizeHint')} aria-valuemin={22} aria-valuemax={70}
      aria-valuenow={Math.round(texShare * 100)} tabIndex={0}
      title={t('texResizeHint')}
      onPointerDown={(event) => {
        if (event.button !== 0 || mainRef.current === null) return
        event.preventDefault()
        const pane = mainRef.current.querySelector('.dsh-texedit-code')
        if (pane === null) return
        splitDragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startShare: texShare,
          mainWidth: Math.max(1, mainRef.current.clientWidth),
        }
        try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
      }}
      onPointerMove={(event) => {
        const drag = splitDragRef.current
        if (drag === null || drag.pointerId !== event.pointerId) return
        const raw = (event.clientX - drag.startX) / drag.mainWidth
        setTexShare(Math.max(0.22, Math.min(0.70, drag.startShare + (texOnRight ? -raw : raw))))
      }}
      onPointerUp={(event) => {
        const drag = splitDragRef.current
        if (drag === null || drag.pointerId !== event.pointerId) return
        splitDragRef.current = null
        try { event.currentTarget.releasePointerCapture(event.pointerId) } catch {}
      }}
      onPointerCancel={() => { splitDragRef.current = null }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        setTexShare(value => Math.max(0.22, Math.min(0.70, value + (texOnRight ? -direction : direction) * 0.03)))
      }}
    ><span aria-hidden="true" /></div>
  ) : null

  return (
    <div className="dsh-texview-root" data-tex-preview data-tex-edit-reader
      role="region" aria-label={t('readerLabel')} onMouseUp={handleTextMouseUp}>
      {selectionAction !== null && (
        <button type="button" className="dsh-texedit-selection-action" data-tex-selection-action
          style={{ left: `${selectionAction.x}px`, top: `${selectionAction.y}px` }}
          title={t('selectionAnnotateHint')} onClick={addAnnotationFromSelection}>
          <span aria-hidden="true">＋</span>
          <span>{t('selectionAnnotate')}</span>
        </button>
      )}
      <div className="dsh-texview-toolbar" role="toolbar" aria-label={t('toolbar')}>
        <button type="button" className="dsh-texview-outline-toggle" aria-pressed={outlineOpen}
          aria-label={outlineOpen ? t('closeOutline') : t('openOutline')} onClick={toggleOutline}>
          <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.6 3.5h.02M2.6 8h.02M2.6 12.5h.02M5.4 3.5h7.1M5.4 8h7.1M5.4 12.5h5.1"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{t('outline')}</span>
        </button>
        {texProject !== null && (
          <button type="button" className="dsh-texedit-tool" aria-pressed={texOpen}
            title={t('texToggleHint')} onClick={() => setTexOpen(value => !value)}>
            <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M5.6 4.4 2.3 8l3.3 3.6M10.4 4.4 13.7 8l-3.3 3.6M9.2 2.7 6.8 13.3"
                stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{t('texSourceShort')}</span>
          </button>
        )}
        {workbenchActive && (
          <details ref={moreRef} className="dsh-texview-more">
            <summary aria-label={t('moreTools')} title={t('moreToolsHint')}>
              <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <circle cx="3" cy="8" r="1.2" /><circle cx="8" cy="8" r="1.2" /><circle cx="13" cy="8" r="1.2" />
              </svg>
            </summary>
            <div className="dsh-texview-more-menu" role="menu">
              <button type="button" role="menuitem" title={t('texSwapHint')}
                onClick={() => {
                  setTexOnRight(value => !value)
                  if (moreRef.current) moreRef.current.open = false
                }}>
                <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2.3 5h10.2M10.3 2.8 12.5 5l-2.2 2.2M13.7 11H3.5M5.7 8.8 3.5 11l2.2 2.2"
                    stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{t('texSwap')}</span>
              </button>
            </div>
          </details>
        )}
        <span className="dsh-texview-tool-group-separator" role="separator" aria-orientation="vertical"
          aria-label={t('toolbarGroupSeparator')} />
        <button type="button" className="dsh-texedit-tool" aria-pressed={annotationsOpen}
          title={t('annotationsHint')} aria-label={t('annotationsWithCount', { count: visibleAnnotationCount })}
          onClick={toggleAnnotations}>
          <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.5 3.2h11v7.2H7.1L4.3 12.9v-2.5H2.5z" stroke="currentColor" strokeWidth="1.35"
              strokeLinejoin="round" />
            <path d="M4.8 5.7h6.4M4.8 7.9h4.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          </svg>
          <span>{t('annotations')}</span>
          <span className="dsh-texedit-count" aria-hidden="true">{visibleAnnotationCount}</span>
        </button>
        <span className="dsh-texview-tools-spacer" />
        <div className="dsh-texview-page-tools">
          <button type="button" aria-label={t('previousPage')} title={t('previousPage')}
            disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)}>‹</button>
          <form className="dsh-texview-page-form" onSubmit={submitPage}>
            <input className="dsh-texview-page-input" aria-label={t('pageNumber')} title={t('goToPageHint')}
              inputMode="text" autoComplete="off" spellCheck={false} value={pageInput}
              onChange={event => setPageInput(event.target.value.slice(0, 32))}
              onFocus={event => event.currentTarget.select()}
              onBlur={() => setPageInput(displayedLabel)} />
            <span title={t('pageTotal', { count: total })}>/ {total}</span>
          </form>
          <button type="button" aria-label={t('nextPage')} title={t('nextPage')}
            disabled={currentPage >= total} onClick={() => goToPage(currentPage + 1)}>›</button>
        </div>
        <span className="dsh-texview-tools-spacer" />
        <div className="dsh-texview-zoom-tools">
          <button type="button" aria-label={t('zoomOut')} title={t('zoomOut')} onClick={() => stepZoom(-1)}>−</button>
          <button type="button" className="dsh-texview-zoom-value"
            aria-label={t('zoomCurrent', { percent: Math.round((layout?.zoom ?? 1) * 100) })}
            title={t('fitWidth')} onClick={fitWidth}>
            {zoomPreference === null ? t('fitWidth') : `${Math.round((layout?.zoom ?? 1) * 100)}%`}
          </button>
          <button type="button" aria-label={t('zoomIn')} title={t('zoomIn')} onClick={() => stepZoom(1)}>+</button>
        </div>
      </div>
      {texProject === null && texProjectError && (
        <div className="dsh-texview-notice" role="status">
          <span>{texProjectError}</span>
          <button type="button" onClick={() => setTexProjectNonce(value => value + 1)}>
            {t('texRetryDetect')}
          </button>
        </div>
      )}
      <div className="dsh-texview-main" ref={mainRef}>
        {outlineOpen && (
          <div ref={outlineRef} className="dsh-texview-outline" role="navigation" aria-label={t('outline')}>
            <div className="dsh-texview-outline-heading">{t('outline')}</div>
            {outline.length === 0
              ? <div className="dsh-texview-outline-empty">{t('noOutline')}</div>
              : <OutlineBranch items={outline} depth={0} document={pdfDocument} onNavigate={goToPage} />}
          </div>
        )}
        {annotationsOpen && !workbenchActive && (
          <AnnotationPanel
            annotations={annotations}
            pending={pending}
            draftComment={draftComment}
            onDraftComment={setDraftComment}
            onSavePending={savePending}
            onCancelPending={cancelPending}
            activeAnnotation={activeAnnotation}
            onActive={setActiveAnnotation}
            revealTarget={annotationReveal}
            onGoToPage={goToPage}
            onUpdate={updateAnnotationComment}
            onStatus={updateAnnotationStatus}
            onReviewDecision={decideReview}
            reviewBusyId={reviewBusyId}
            projectDir={texProject?.projectDir}
            onDelete={deleteAnnotation}
            onUndoDelete={undoDelete}
            canUndoDelete={lastDeleted !== null}
            onSendToAi={sendReviewToAi}
            excludedAiIds={excludedAiIds}
            onToggleAiSelection={toggleAiSelection}
            showResolved={showResolvedAnnotations}
            onToggleResolved={() => setShowResolvedAnnotations(value => !value)}
            highlightsVisible={highlightsVisible}
            onToggleHighlights={() => setHighlightsVisible(value => !value)}
            labels={labels}
            toast={toast}
            storageFailed={storageFailed}
            t={t}
          />
        )}
        {workbenchActive && texPane}
        {texSplitter}
        <div ref={bindScroller} className="dsh-texview-scroller" data-document-zoom-scrollport tabIndex={-1}
          style={{ order: texOnRight ? 1 : 3 }}>
          {layout !== null && (
            <div className="dsh-texview-content" style={{ width: layout.contentWidth, height: layout.totalHeight }}>
              {pages.map(index => (
                <FastPdfPage
                  key={index}
                  document={pdfDocument}
                  pageNumber={index + 1}
                  width={sizes[index].width * layout.zoom}
                  height={layout.heights[index]}
                  top={layout.offsets[index]}
                  renderScale={devicePixelRatio * layout.zoom}
                  zoom={layout.zoom}
                  workerFailure={workerFailure}
                  goToPage={goToPage}
                  marks={visibleNumberedAnnotations.filter(annotation => annotation.page === index + 1)}
                  showMarks={highlightsVisible}
                  pending={pending !== null && pending.page === index + 1 ? pending : null}
                  sourcePulse={texPulse !== null && texPulse.page === index + 1 ? texPulse : null}
                  activeAnnotation={activeAnnotation}
                  onOpenAnnotation={revealAnnotation}
                  scrollActivityRef={scrollActivityRef}
                  visiblePagesRef={visiblePagesRef}
                  visibilityWaitersRef={visibilityWaitersRef}
                  t={t}
                />
              ))}
            </div>
          )}
        </div>
        {annotationsOpen && workbenchActive && (
          <AnnotationPanel
            overlay
            overlayInsetLeft={outlineOpen ? outlineWidth : 0}
            annotations={annotations}
            pending={pending}
            draftComment={draftComment}
            onDraftComment={setDraftComment}
            onSavePending={savePending}
            onCancelPending={cancelPending}
            activeAnnotation={activeAnnotation}
            onActive={setActiveAnnotation}
            revealTarget={annotationReveal}
            onGoToPage={goToPage}
            onUpdate={updateAnnotationComment}
            onStatus={updateAnnotationStatus}
            onReviewDecision={decideReview}
            reviewBusyId={reviewBusyId}
            projectDir={texProject.projectDir}
            onDelete={deleteAnnotation}
            onUndoDelete={undoDelete}
            canUndoDelete={lastDeleted !== null}
            onSendToAi={sendReviewToAi}
            excludedAiIds={excludedAiIds}
            onToggleAiSelection={toggleAiSelection}
            showResolved={showResolvedAnnotations}
            onToggleResolved={() => setShowResolvedAnnotations(value => !value)}
            highlightsVisible={highlightsVisible}
            onToggleHighlights={() => setHighlightsVisible(value => !value)}
            labels={labels}
            toast={toast}
            storageFailed={storageFailed}
            t={t}
          />
        )}
      </div>
    </div>
  )
}

function pagePositionLabel(page, labels, t) {
  const label = labels?.[page - 1] ?? String(page)
  return label === String(page)
    ? t('physicalPage', { page })
    : t('printedPage', { label, page })
}

function AnnotationPanel({
  overlay,
  overlayInsetLeft = 0,
  annotations,
  pending,
  draftComment,
  onDraftComment,
  onSavePending,
  onCancelPending,
  activeAnnotation,
  onActive,
  revealTarget,
  onGoToPage,
  onUpdate,
  onStatus,
  onReviewDecision,
  reviewBusyId,
  projectDir,
  onDelete,
  onUndoDelete,
  canUndoDelete,
  onSendToAi,
  excludedAiIds,
  onToggleAiSelection,
  showResolved,
  onToggleResolved,
  highlightsVisible,
  onToggleHighlights,
  labels,
  toast,
  storageFailed,
  t,
}) {
  const cardRefs = useRef(new Map())
  const panelRef = useRef(null)
  const panelDragRef = useRef(null)
  const [panelPosition, setPanelPosition] = useState(loadPanelPosition)
  const [panelSize, setPanelSize] = useState(loadPanelSize)
  const [panelBounds, setPanelBounds] = useState({ x: 0, y: 0 })
  const [panelInset, setPanelInset] = useState(0)
  const selectableAnnotations = annotations.filter(annotation =>
    annotation.status !== 'resolved' && !annotation.reviewId)
  const selectedAnnotations = selectableAnnotations.filter(annotation => !excludedAiIds.has(annotation.id))
  const resolvedCount = annotations.filter(annotation => annotation.status === 'resolved').length
  const visibleAnnotationEntries = annotations
    .map((annotation, index) => ({ annotation, index }))
    .filter(({ annotation }) => showResolved || annotation.status !== 'resolved')
  const fillTitle = selectedAnnotations.length > 0
    ? t('sendToAiHint')
    : selectableAnnotations.length > 0
      ? t('aiPromptNoSelection')
      : annotations.some(annotation => annotation.reviewId) ? t('aiPromptReviewPending') : t('aiPromptNoPending')
  const clampOverlayInset = (parent, panel) => Math.max(0, Math.min(
    Math.max(0, overlayInsetLeft),
    Math.max(0, parent.clientWidth - panel.offsetWidth - PANEL_MARGIN * 2),
  ))
  const panelStyle = overlay ? {
    left: `${PANEL_MARGIN + panelInset + panelPosition.x * panelBounds.x}px`,
    top: `${PANEL_MARGIN + panelPosition.y * panelBounds.y}px`,
    ...(panelSize ? { width: `${panelSize.width}px`, height: `${panelSize.height}px` } : {}),
  } : undefined
  const draftKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      onSavePending()
    }
  }
  useEffect(() => {
    if (revealTarget === null) return undefined
    const card = cardRefs.current.get(revealTarget.id)
    if (card === undefined) return undefined
    const frame = requestAnimationFrame(() => {
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      const input = card.querySelector('textarea')
      if (input instanceof HTMLTextAreaElement) input.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [revealTarget])
  useLayoutEffect(() => {
    if (!overlay) return undefined
    const panel = panelRef.current
    const parent = panel?.parentElement
    if (!panel || !parent) return undefined
    const updateBounds = () => {
      const inlineWidth = Number.parseFloat(panel.style.width)
      const inlineHeight = Number.parseFloat(panel.style.height)
      if (Number.isFinite(inlineWidth) && Number.isFinite(inlineHeight)
        && inlineWidth > 0 && inlineHeight > 0) {
        setPanelSize(previous => previous !== null
          && Math.round(previous.width) === Math.round(inlineWidth)
          && Math.round(previous.height) === Math.round(inlineHeight)
          ? previous
          : { width: Math.round(inlineWidth), height: Math.round(inlineHeight) })
      }
      const inset = clampOverlayInset(parent, panel)
      setPanelInset(previous => previous === inset ? previous : inset)
      const next = {
        x: Math.max(0, parent.clientWidth - inset - panel.offsetWidth - PANEL_MARGIN * 2),
        y: Math.max(0, parent.clientHeight - panel.offsetHeight - PANEL_MARGIN * 2),
      }
      setPanelBounds(previous => previous.x === next.x && previous.y === next.y ? previous : next)
    }
    updateBounds()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateBounds)
    observer?.observe(panel)
    observer?.observe(parent)
    window.addEventListener('resize', updateBounds)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', updateBounds)
    }
  }, [overlay, overlayInsetLeft])
  useEffect(() => {
    if (!overlay || panelSize === null) return
    try { window.localStorage.setItem(PANEL_SIZE_KEY, JSON.stringify(panelSize)) } catch {}
  }, [overlay, panelSize])
  const beginPanelDrag = (event) => {
    if (!overlay || event.button !== 0) return
    const panel = panelRef.current
    const parent = panel?.parentElement
    if (!panel || !parent) return
    if (event.target instanceof Element && event.target.closest('button, input, textarea, select, a')) return
    const panelRect = panel.getBoundingClientRect()
    const parentRect = parent.getBoundingClientRect()
    const inset = clampOverlayInset(parent, panel)
    const maxX = Math.max(0, parent.clientWidth - inset - panel.offsetWidth - PANEL_MARGIN * 2)
    const maxY = Math.max(0, parent.clientHeight - panel.offsetHeight - PANEL_MARGIN * 2)
    panelDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: panelRect.left - parentRect.left,
      startTop: panelRect.top - parentRect.top,
      inset,
      maxX,
      maxY,
      ratio: panelPosition,
    }
    event.preventDefault()
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
  }
  const movePanelDrag = (event) => {
    const drag = panelDragRef.current
    if (drag === null || drag.pointerId !== event.pointerId) return
    const left = Math.max(PANEL_MARGIN + drag.inset, Math.min(
      PANEL_MARGIN + drag.inset + drag.maxX,
      drag.startLeft + event.clientX - drag.startX,
    ))
    const top = Math.max(PANEL_MARGIN, Math.min(PANEL_MARGIN + drag.maxY, drag.startTop + event.clientY - drag.startY))
    const next = {
      x: drag.maxX > 0 ? (left - PANEL_MARGIN - drag.inset) / drag.maxX : 0,
      y: drag.maxY > 0 ? (top - PANEL_MARGIN) / drag.maxY : 0,
    }
    drag.ratio = next
    setPanelPosition(previous => previous.x === next.x && previous.y === next.y ? previous : next)
  }
  const endPanelDrag = (event) => {
    const drag = panelDragRef.current
    if (drag === null || drag.pointerId !== event.pointerId) return
    panelDragRef.current = null
    try { event.currentTarget.releasePointerCapture(event.pointerId) } catch {}
    try { window.localStorage.setItem(PANEL_POSITION_KEY, JSON.stringify(drag.ratio)) } catch {}
  }
  return (
    <aside ref={panelRef} className={`dsh-texedit-panel${overlay ? ' dsh-texedit-panel-overlay' : ''}`}
      style={panelStyle} aria-label={t('annotations')}>
      <div className="dsh-texedit-panel-head" title={overlay ? t('panelDragHint') : undefined}
        onPointerDown={beginPanelDrag} onPointerMove={movePanelDrag}
        onPointerUp={endPanelDrag} onPointerCancel={endPanelDrag}>
        <span className="dsh-texedit-panel-title">{t('annotationsTitle', { count: visibleAnnotationEntries.length })}</span>
        <button type="button" className="dsh-texedit-resolved-toggle" aria-pressed={highlightsVisible}
          aria-label={highlightsVisible ? t('hideHighlights') : t('showHighlights')}
          title={t('highlightsHint')} onClick={onToggleHighlights}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
            strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1.8 8s2.4-4.1 6.2-4.1S14.2 8 14.2 8s-2.4 4.1-6.2 4.1S1.8 8 1.8 8Z" />
            <circle cx="8" cy="8" r="1.7" />
            {!highlightsVisible && <path d="M2.5 2.5 13.5 13.5" />}
          </svg>
        </button>
        {resolvedCount > 0 && (
          <button type="button" className="dsh-texedit-resolved-toggle" aria-pressed={showResolved}
            onClick={onToggleResolved}>
            {showResolved ? t('hideResolved') : t('showResolved')}
          </button>
        )}
      </div>
      <div className="dsh-texedit-panel-actions">
        <button type="button" className="dsh-texedit-btn dsh-texedit-btn-primary dsh-texedit-fill-btn"
          disabled={selectedAnnotations.length === 0} title={fillTitle}
          aria-label={t('sendToAiCount', { count: selectedAnnotations.length })}
          onClick={onSendToAi}>
          {t('sendToAi')}
          {selectedAnnotations.length > 0 && (
            <span className="dsh-texedit-fill-count" aria-hidden="true">{selectedAnnotations.length}</span>
          )}
        </button>
        {canUndoDelete && (
          <button type="button" className="dsh-texedit-btn" onClick={onUndoDelete}>{t('undoDelete')}</button>
        )}
      </div>
      {storageFailed && <div className="dsh-texedit-warning" role="alert">{t('storageFailed')}</div>}
      {pending !== null && (
        <div className="dsh-texedit-card" data-draft="true" data-kind={pending.kind}>
          <div className="dsh-texedit-card-head">
            <span className="dsh-texedit-badge" aria-hidden="true">＋</span>
            <span className="dsh-texedit-where">{pagePositionLabel(pending.page, labels, t)}</span>
          </div>
          {pending.sourceState === 'locating' && <div className="dsh-texedit-source-ref" data-state="locating">{t('texLocating')}</div>}
          {pending.source !== null && pending.source !== undefined && (
            <div className="dsh-texedit-source-ref">
              {t('texSourceRef', { file: pending.source.file, line: pending.source.line,
                range: pending.source.endLine > pending.source.line ? `–${pending.source.endLine}` : '' })}
            </div>
          )}
          {pending.sourceState === 'unmapped' && <div className="dsh-texedit-source-ref" data-state="unmapped">{t('texLocatingFailed')}</div>}
          {pending.quote.length > 0 && <blockquote className="dsh-texedit-quote">{pending.quote}</blockquote>}
          <textarea autoFocus className="dsh-texedit-comment" rows={3}
            aria-label={t('newCommentLabel')} placeholder={t('commentPlaceholder')}
            value={draftComment} onChange={event => onDraftComment(event.target.value)}
            onKeyDown={draftKeyDown} />
          <div className="dsh-texedit-card-actions">
            <span className="dsh-texedit-hint">{t('saveHint')}</span>
            <div>
              <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small" onClick={onCancelPending}>{t('cancel')}</button>
              <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
                disabled={draftComment.trim().length === 0 || pending.sourceState === 'locating'}
                onClick={onSavePending}>{t('saveAnnotation')}</button>
            </div>
          </div>
        </div>
      )}
      {toast.length > 0 && <div className="dsh-texedit-toast" role="status">{toast}</div>}
      {visibleAnnotationEntries.length === 0 && pending === null && (
        <p className="dsh-texedit-empty">{annotations.length === 0 ? t('emptyAnnotations') : t('emptyPendingAnnotations')}</p>
      )}
      {visibleAnnotationEntries.map(({ annotation, index }) => (
        <div className="dsh-texedit-card" key={annotation.id}
          ref={(node) => {
            if (node === null) cardRefs.current.delete(annotation.id)
            else cardRefs.current.set(annotation.id, node)
          }}
          data-active={activeAnnotation === annotation.id ? 'true' : undefined}
          data-status={annotation.status ?? 'open'}
          data-kind={annotation.kind}
          aria-current={activeAnnotation === annotation.id ? 'true' : undefined}>
          <div className="dsh-texedit-card-head">
            {annotation.status !== 'resolved' && !annotation.reviewId && (
              <input type="checkbox" className="dsh-texedit-ai-select"
                checked={!excludedAiIds.has(annotation.id)}
                aria-label={t('aiSelectAnnotation', { number: index + 1 })}
                title={t('aiSelectAnnotation', { number: index + 1 })}
                onChange={() => onToggleAiSelection(annotation.id)} />
            )}
            <button type="button" className="dsh-texedit-card-title" title={t('goToAnnotationHint')}
              onClick={() => { onActive(annotation.id); onGoToPage(annotation.page) }}>
              <span className="dsh-texedit-badge">{index + 1}</span>
              <span className="dsh-texedit-where">{pagePositionLabel(annotation.page, labels, t)}</span>
            </button>
            {!annotation.reviewId && (
              <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-danger"
                aria-label={t('deleteAnnotationNumbered', { number: index + 1 })} title={t('deleteAnnotation')}
                onClick={() => onDelete(annotation.id)}>{t('delete')}</button>
            )}
          </div>
          <div className="dsh-texedit-status-row">
            {annotation.status === 'working' || annotation.status === 'review' ? (
              <span className="dsh-texedit-ai-status" data-status={annotation.status}
                title={t('annotationAiStateHint')}>
                {annotation.status === 'working' ? t('annotationStatusWorking') : t('annotationStatusReview')}
              </span>
            ) : (
              <div className="dsh-texedit-status-switch" role="group"
                aria-label={t('annotationStatusAria', { number: index + 1 })}>
                <button type="button" className="dsh-texedit-status-choice"
                  aria-pressed={(annotation.status ?? 'open') === 'open'}
                  onClick={() => { if (annotation.status !== 'open') onStatus(annotation.id, 'open') }}>
                  {t('annotationStatusOpen')}
                </button>
                <button type="button" className="dsh-texedit-status-choice"
                  aria-pressed={annotation.status === 'resolved'}
                  onClick={() => { if (annotation.status !== 'resolved') onStatus(annotation.id, 'resolved') }}>
                  {t('annotationStatusResolved')}
                </button>
              </div>
            )}
          </div>
          <ReviewBox annotation={annotation} projectDir={projectDir} t={t}
            busy={reviewBusyId === annotation.id} onDecision={onReviewDecision} />
          {annotation.source && (
            <div className="dsh-texedit-source-ref">
              {t('texSourceRef', { file: annotation.source.file, line: annotation.source.line,
                range: annotation.source.endLine > annotation.source.line ? `–${annotation.source.endLine}` : '' })}
            </div>
          )}
          {annotation.quote.length > 0 && (
            <blockquote className="dsh-texedit-quote">{annotation.quote}</blockquote>
          )}
          {annotation.source?.anchorState === 'stale' && (
            <div className="dsh-texedit-anchor-warning">{t('texAnchorStale')}</div>
          )}
          {annotation.agentReply && (
            <div className="dsh-texedit-agent-reply">
              <div className="dsh-texedit-agent-label">{t('agentReplyLabel')}</div>
              <div>{annotation.agentReply}</div>
            </div>
          )}
          {annotation.reviewNote && (
            <div className="dsh-texedit-agent-reply">
              <div className="dsh-texedit-agent-label">{t('reviewNoteLabel')}</div>
              <div>{annotation.reviewNote}</div>
            </div>
          )}
          {Array.isArray(annotation.changes) && annotation.changes.length > 0 && (
            <div className="dsh-texedit-agent-changes">
              <div className="dsh-texedit-agent-label">{t('agentChangesLabel')}</div>
              {annotation.changes.map((change, changeIndex) => (
                <div key={changeIndex}>
                  <code>{change.file}{change.line ? `:${change.line}${change.endLine && change.endLine !== change.line ? `–${change.endLine}` : ''}` : ''}</code>
                  <span> · {change.summary}</span>
                </div>
              ))}
            </div>
          )}
          {annotation.reviewId ? (
            annotation.comment.length > 0 && (
              <div className="dsh-texedit-agent-reply">
                <div className="dsh-texedit-agent-label">{t('annotationCommentLabel')}</div>
                <div>{annotation.comment}</div>
              </div>
            )
          ) : (
            <textarea className="dsh-texedit-comment" rows={3} value={annotation.comment}
              aria-label={t('commentNumbered', { number: index + 1 })} placeholder={t('commentPlaceholder')}
              onChange={event => onUpdate(annotation.id, event.target.value)} />
          )}
        </div>
      ))}
      {visibleAnnotationEntries.length > 0 && <span className="dsh-texedit-hint">{t('autosaveHint')}</span>}
    </aside>
  )
}

function OutlineBranch({ items, depth, document: pdfDocument, onNavigate }) {
  return items.map((item, index) => {
    const url = item.url ?? item.unsafeUrl
    const hasTarget = Boolean(item.dest || url)
    const navigate = () => {
      void (async () => {
        if (item.dest) {
          const page = await destinationToPage(pdfDocument, item.dest)
          if (page !== null) onNavigate(page)
        } else if (url) {
          openExternal(url)
        }
      })()
    }
    return (
      <React.Fragment key={`${depth}-${index}-${item.title}`}>
        <button type="button" disabled={!hasTarget} onClick={navigate}
          style={{
            paddingLeft: `${8 + depth * 14}px`,
            fontWeight: item.bold ? 600 : undefined,
            fontStyle: item.italic ? 'italic' : undefined,
          }}>{item.title}</button>
        {Array.isArray(item.items) && item.items.length > 0 && (
          <OutlineBranch items={item.items} depth={depth + 1} document={pdfDocument} onNavigate={onNavigate} />
        )}
      </React.Fragment>
    )
  })
}

function FastPdfPage({
  document: pdfDocument,
  pageNumber,
  width,
  height,
  top,
  renderScale,
  zoom,
  workerFailure,
  goToPage,
  marks,
  showMarks,
  pending,
  sourcePulse,
  activeAnnotation,
  onOpenAnnotation,
  scrollActivityRef,
  visiblePagesRef,
  visibilityWaitersRef,
  t,
}) {
  const canvasRef = useRef(null)
  const textLayerRef = useRef(null)
  const [status, setStatus] = useState('loading')
  const [failure, setFailure] = useState(undefined)
  const [links, setLinks] = useState([])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const canvas = canvasRef.current
    let page
    let task
    let textLayer
    let cancelIdle = null
    setStatus('loading')
    setFailure(undefined)
    setLinks([])

    const waitForIdle = () => new Promise((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        cancelIdle = null
        resolve()
      }
      if (typeof requestIdleCallback === 'function') {
        const handle = requestIdleCallback(finish, { timeout: 250 })
        cancelIdle = () => {
          cancelIdleCallback(handle)
          finish()
        }
      } else {
        const handle = setTimeout(finish, 0)
        cancelIdle = () => {
          clearTimeout(handle)
          finish()
        }
      }
    })

    const paint = async () => {
      if (!active || canvas === null) return null
      page = await withWorkerFailure(pdfDocument.getPage(pageNumber), workerFailure)
      if (!active) return null
      const viewport = page.getViewport({ scale: BASE_SCALE })
      const pixelRatio = Math.min(renderScale, Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)))
      canvas.width = Math.max(1, Math.floor(viewport.width * pixelRatio))
      canvas.height = Math.max(1, Math.floor(viewport.height * pixelRatio))
      task = page.render({
        canvas,
        viewport,
        transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
      })
      await withWorkerFailure(task.promise, workerFailure)
      task = undefined
      if (!active || controller.signal.aborted) return null
      setStatus('ready')
      return viewport
    }

    const decorate = async (viewport) => {
      const textLayerNode = textLayerRef.current
      if (textLayerNode !== null) {
        try {
          textLayerNode.replaceChildren()
          const textViewport = page.getViewport({ scale: BASE_SCALE * zoom })
          textLayerNode.style.setProperty('--total-scale-factor', String(textViewport.scale * textViewport.userUnit))
          textLayerNode.style.setProperty('--scale-round-x', '1px')
          textLayerNode.style.setProperty('--scale-round-y', '1px')
          const textContent = await withWorkerFailure(
            page.getTextContent({ includeMarkedContent: true }),
            workerFailure,
          )
          if (!active || controller.signal.aborted) return
          textLayer = new TextLayer({ textContentSource: textContent, container: textLayerNode, viewport: textViewport })
          await textLayer.render()
          if (!active || controller.signal.aborted) return
        } catch (error) {
          if (!active || controller.signal.aborted) return
          console.warn('[dsh-tex-edit] selectable text layer unavailable for this page', error)
          try { textLayer?.cancel() } catch {}
          textLayer = undefined
          textLayerNode.replaceChildren()
        }
      }

      // Link annotations make a typeset table of contents clickable. Fetch
      // them only after the page is painted, so links never delay its bitmap.
      let annotations = []
      try { annotations = await withWorkerFailure(page.getAnnotations({ intent: 'display' }), workerFailure) } catch {}
      if (!active || controller.signal.aborted) return
      const nextLinks = []
      if (Array.isArray(annotations)) for (let index = 0; index < annotations.length; index++) {
        try {
          const annotation = annotations[index]
          if (annotation.subtype !== 'Link' || !Array.isArray(annotation.rect)) continue
          const destination = annotation.dest
          const url = annotation.url ?? annotation.unsafeUrl
          if (!destination && !url) continue
          // PDF.js 6 exposes point conversion only; two opposite corners are
          // enough for a bounding box under the quarter-turn rotations.
          const first = viewport.convertToViewportPoint(annotation.rect[0], annotation.rect[1])
          const second = viewport.convertToViewportPoint(annotation.rect[2], annotation.rect[3])
          const x1 = Math.min(first[0], second[0])
          const x2 = Math.max(first[0], second[0])
          const y1 = Math.min(first[1], second[1])
          const y2 = Math.max(first[1], second[1])
          nextLinks.push({
            id: annotation.id ?? `${pageNumber}-${index}`,
            left: `${x1 / viewport.width * 100}%`,
            top: `${y1 / viewport.height * 100}%`,
            width: `${Math.max(0, x2 - x1) / viewport.width * 100}%`,
            height: `${Math.max(0, y2 - y1) / viewport.height * 100}%`,
            destination,
            url,
          })
        } catch {
          // One malformed annotation must not hide a correctly painted page.
        }
      }
      setLinks(nextLinks)
    }

    void (async () => {
      try {
        const viewport = await enqueueRender(paint)
        if (viewport === null || viewport === undefined || !active) return
        // Paint the bitmap first; the much larger text-layer DOM and link
        // overlays are built when the renderer is idle.
        await waitForIdle()
        if (!active || controller.signal.aborted) return
        // A scroll can keep producing idle slices between frames. Wait until
        // reading pauses and this page is visible. Off-screen LRU pages keep
        // their canvas, but do not spend main-thread time on selectable text
        // until they are actually read again.
        while (
          active
          && !controller.signal.aborted
        ) {
          if (!(visiblePagesRef?.current.has(pageNumber - 1) ?? true)) {
            await waitForVisiblePage(visiblePagesRef, visibilityWaitersRef, pageNumber - 1, controller.signal)
            continue
          }
          if (performance.now() - (scrollActivityRef?.current ?? 0) >= SCROLL_SETTLE_MS) break
          await new Promise(resolve => setTimeout(resolve, 80))
        }
        if (!active || controller.signal.aborted) return
        await enqueueDecoration(() => {
          if (!active || controller.signal.aborted) return undefined
          return decorate(viewport)
        })
      } catch (error) {
        if (task !== undefined) {
          try { task.cancel() } catch {}
          task = undefined
        }
        if (!active || error?.name === 'RenderingCancelledException' || error?.name === 'AbortError') return
        setFailure(error)
        setStatus('error')
      } finally {
        if (page !== undefined) {
          try { page.cleanup() } catch {}
        }
      }
    })()

    return () => {
      active = false
      controller.abort()
      cancelIdle?.()
      if (task !== undefined) {
        try { task.cancel() } catch {}
      }
      if (textLayer !== undefined) {
        try { textLayer.cancel() } catch {}
      }
      const textNode = textLayerRef.current
      if (textNode !== null) {
        textNode.replaceChildren()
        textNode.removeAttribute('style')
      }
      if (canvas !== null) {
        canvas.width = 0
        canvas.height = 0
      }
    }
  }, [pdfDocument, pageNumber, renderScale, zoom, workerFailure])

  const followLink = (link) => {
    void (async () => {
      if (link.destination) {
        const page = await destinationToPage(pdfDocument, link.destination)
        if (page !== null) goToPage(page)
      } else {
        openExternal(link.url)
      }
    })()
  }

  return (
    <div className="dsh-texview-page" data-texview-page={pageNumber}
      style={{ top, width, height }} role="group" aria-label={t('pageImage', { page: pageNumber })}>
      <canvas ref={canvasRef} className="dsh-texview-canvas" role="img"
        aria-label={t('pageImage', { page: pageNumber })} />
      <div className="dsh-texview-text">
        <div ref={textLayerRef} className="textLayer" />
      </div>
      {status !== 'ready' && (
        <div className="dsh-texview-placeholder" role={status === 'error' ? 'alert' : 'status'}
          aria-label={status === 'error' ? undefined : t('renderingPage', { page: pageNumber })}>
          {status === 'error' ? t('failed', { message: messageOf(failure) }) : null}
        </div>
      )}
      {showMarks && marks.map(mark => mark.rects.map((rect, index) => (
        <React.Fragment key={`${mark.id}-${index}`}>
          <div
            className={`dsh-texedit-mark ${mark.kind === 'text' ? 'dsh-texedit-mark-text' : 'dsh-texedit-mark-region'}`}
            data-texview-mark={mark.id}
            data-active={activeAnnotation === mark.id ? 'true' : undefined}
            style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
          />
          {index === 0 && (
            <button type="button" className="dsh-texedit-pin"
              aria-label={t('openAnnotationPin', { number: mark.number })}
              title={t('openAnnotationPin', { number: mark.number })}
              data-active={activeAnnotation === mark.id ? 'true' : undefined}
              data-status={mark.status ?? 'open'}
              style={{ left: `${rect.x}%`, top: `${rect.y}%` }}
              onMouseUp={event => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                onOpenAnnotation(mark.id)
              }}>
              {mark.number}
            </button>
          )}
        </React.Fragment>
      )))}
      {pending !== null && pending.rects.map((rect, index) => (
        <div
          key={`pending-${index}`}
          className={`dsh-texedit-mark ${pending.kind === 'text' ? 'dsh-texedit-mark-text' : 'dsh-texedit-mark-region'}`}
          data-draft="true"
          style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
        />
      ))}
      {sourcePulse !== null && (
        <div className="dsh-texedit-source-pulse" aria-hidden="true"
          style={{ left: `${sourcePulse.x}%`, top: `${sourcePulse.y}%`, width: `${sourcePulse.w}%`, height: `${sourcePulse.h}%` }} />
      )}
      {links.map(link => (
        <button type="button" key={link.id} className="dsh-texview-link"
          style={{ left: link.left, top: link.top, width: link.width, height: link.height }}
          aria-label={t('followLink')} title={t('followLink')} onClick={() => followLink(link)} />
      ))}
    </div>
  )
}
