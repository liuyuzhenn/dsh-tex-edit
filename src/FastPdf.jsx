import * as React from 'react'
import { AnnotationEditorType, AnnotationMode } from 'pdfjs-dist'
import { EventBus, LinkTarget, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs'
import {
  destinationToPage,
  loadPageSizes,
  openPdf,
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
import { annotationFocusScroll } from './annotationFocus.js'
import { panelResizeTravel, resizePanelRect } from './panelResize.js'
import { ReviewBox } from './ReviewBox.jsx'
import { AnnotationCardMenu } from './AnnotationCardMenu.jsx'
import { useLiquidGlass } from './liquidGlass.js'
import { SOURCE_THEME_EVENT, accentStyle, loadSourceTheme, themeById, themeStyle } from './sourceThemes.js'
import { ANNOTATION_COLORS, annotationColorStyle, loadAnnotationColor, saveAnnotationColor } from './annotationColors.js'
import './scrollVisibility.js'
import { ScrollFade } from './scrollFade.jsx'
import {
  applyAnnotationHighlights, applyAnnotationTextContexts, captureAnnotationTextContexts,
  projectAnnotationHighlights,
} from './annotationProjection.js'

const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React
const PAGE_GAP = 12
const PAGE_INSET = 12
const HORIZONTAL_INSET = 24
const PANEL_MARGIN = 8
const WHEEL_ZOOM_MAX_DELTA = 20
const WHEEL_ZOOM_STEP = 0.15
const PANEL_POSITION_KEY = 'dsh-tex-edit:annotation-panel-position:v1'
const PANEL_SIZE_KEY = 'dsh-tex-edit:annotation-panel-size:v1'
const PANEL_MIN_WIDTH = 240
const PANEL_MIN_HEIGHT = 180
const pdfViewUiCache = new Map()

function rememberPdfViewUi(key, patch) {
  pdfViewUiCache.set(key, { ...(pdfViewUiCache.get(key) ?? {}), ...patch })
}

// PDF.js does not load its own localization bundle here. These methods mirror
// the small interface DSH's bundled PDF reader supplies to PDFViewer.
const PDF_VIEWER_L10N = {
  getLanguage: () => document.documentElement.lang,
  getDirection: () => document.documentElement.dir,
  get: () => Promise.resolve(''),
  translate: () => Promise.resolve(),
  translateOnce: () => Promise.resolve(),
  destroy: () => Promise.resolve(),
  pause: () => {},
  resume: () => {},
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
  if (error instanceof Error) return error.message
  if (error !== null && typeof error === 'object' && typeof error.message === 'string') return error.message
  return String(error)
}

function sameBytes(left, right) {
  if (left === right) return true
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array)) return false
  if (left.byteLength !== right.byteLength) return false
  for (let index = 0; index < left.byteLength; index++) {
    if (left[index] !== right[index]) return false
  }
  return true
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

function normalizedTextFragment(value) {
  return String(value ?? '').replace(/\s+/g, '')
}

/** Capture the rendered PDF text immediately around a fresh selection. */
function selectionTextContext(range, pageElement) {
  const layer = pageElement.querySelector('.textLayer')
  if (layer === null) return null
  const beforeRange = document.createRange()
  const afterRange = document.createRange()
  try {
    beforeRange.selectNodeContents(layer)
    beforeRange.setEnd(range.startContainer, range.startOffset)
    afterRange.selectNodeContents(layer)
    afterRange.setStart(range.endContainer, range.endOffset)
  } catch {
    return null
  }
  const before = normalizedTextFragment(beforeRange.toString()).slice(-64)
  const after = normalizedTextFragment(afterRange.toString()).slice(0, 64)
  if (before.length === 0 && after.length === 0) return null
  return { before, after }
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
    // PDF.js sizes page elements with CSS round(down, scale * pageSize, var(--scale-round-x/y)),
    // which is 1px here. Mirror that rounding so page heights used by the annotation
    // overlay match the real DOM page heights; otherwise the fractional loss accumulates
    // over pages and every annotation on later pages drifts downward.
    heights[index] = Math.floor(sizes[index].height * zoom)
    widths[index] = Math.floor(sizes[index].width * zoom)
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

/**
 * Keep the currently visible raster pages above a viewer reset while a
 * replacement PDF is opened. PDFViewer.setDocument clears its pages
 * immediately; these short-lived canvas copies avoid a blank viewport until
 * the new visible pages report data-loaded.
 */
function capturePdfSnapshot(layer, scroller, host) {
  if (layer === null || host === null) return false
  layer.replaceChildren()
  const shell = scroller.parentElement
  if (shell === null) return false
  const shellRect = shell.getBoundingClientRect()
  const view = scroller.getBoundingClientRect()
  let captured = 0
  for (const page of host.querySelectorAll('.page[data-page-number]')) {
    const pageRect = page.getBoundingClientRect()
    if (pageRect.bottom <= view.top || pageRect.top >= view.bottom) continue
    for (const canvas of page.querySelectorAll('.canvasWrapper canvas')) {
      if (!(canvas instanceof HTMLCanvasElement) || canvas.width === 0 || canvas.height === 0) continue
      const rect = canvas.getBoundingClientRect()
      if (rect.right <= view.left || rect.left >= view.right
        || rect.bottom <= view.top || rect.top >= view.bottom) continue
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      const context = copy.getContext('2d')
      if (context === null) continue
      context.drawImage(canvas, 0, 0)
      copy.style.left = `${rect.left - shellRect.left}px`
      copy.style.top = `${rect.top - shellRect.top}px`
      copy.style.width = `${rect.width}px`
      copy.style.height = `${rect.height}px`
      layer.append(copy)
      captured += 1
    }
  }
  return captured > 0
}

function setPdfRefreshing(scroller, active) {
  const main = scroller?.closest?.('.dsh-texview-main')
  if (main === null || main === undefined) return
  main.classList.toggle('dsh-texview-refreshing', active)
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
  const t = props.t
  const inputState = typeof props.useInput === 'function' ? props.useInput(state => state) : undefined
  const composerDraft = inputState?.draft ?? ''
  const composerPhase = inputState?.phase ?? 'plain'
  const composerHasNonTextContent = (inputState?.attachmentIds?.length ?? 0) > 0
    || (inputState?.occurrences?.length ?? 0) > 0
  const fileMeta = typeof props.useResource === 'function' ? props.useResource(props.resourceAddress) : undefined
  // Keep the last real filesystem path for this resource. A transient resource
  // refresh (status loading with no value) must not change the project path,
  // because FastPdfLayout re-detects the TeX project whenever it changes and
  // clears the source workbench first.
  const resolvedPathRef = useRef({ address: props.resourceAddress, path: '' })
  if (resolvedPathRef.current.address !== props.resourceAddress) {
    resolvedPathRef.current = { address: props.resourceAddress, path: '' }
  }
  const resolvedPath = typeof fileMeta?.value?.absolutePath === 'string' && fileMeta.value.absolutePath.length > 0
    ? fileMeta.value.absolutePath
    : ''
  if (resolvedPath !== '') resolvedPathRef.current.path = resolvedPath
  const documentLabel = resolvedPathRef.current.path || resolvedPath || String(props.resourceAddress ?? 'PDF')
  const [attempt, setAttempt] = useState(0)
  const [sourceTheme, setSourceTheme] = useState(loadSourceTheme)
  useEffect(() => {
    const onChange = event => setSourceTheme(themeById(event?.detail))
    const onStorage = event => {
      if (event.key === null || String(event.key).endsWith(':source-theme')) {
        setSourceTheme(loadSourceTheme())
      }
    }
    window.addEventListener(SOURCE_THEME_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(SOURCE_THEME_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  const [compiledData, setCompiledData] = useState(null)
  const [remoteBytes, setRemoteBytes] = useState(null)
  const [remoteFailure, setRemoteFailure] = useState(undefined)
  const [session, setSession] = useState({ status: 'loading' })
  const openedRef = useRef(null)
  const compiledRef = useRef(null)
  const compileSeqRef = useRef(0)
  const readPdfBytesRef = useRef(props.readPdfBytes)
  readPdfBytesRef.current = props.readPdfBytes
  const request = content.kind === 'renderer' ? content : undefined
  const revision = request?.revision
  const directData = content.kind === 'bytes' ? content.data : undefined
  const data = directData !== undefined ? directData : request !== undefined ? remoteBytes ?? undefined : undefined
  const activeData = compiledData ?? data

  useEffect(() => {
    if (request !== undefined) return undefined
    // Direct byte content has no renderer-owned read; a newer payload replaces
    // the last locally compiled result just as it always has.
    compiledRef.current = null
    setCompiledData(null)
    return undefined
  }, [directData, request])

  useEffect(() => {
    if (revision === undefined) return undefined
    let cancelled = false
    const controller = new AbortController()
    const compileSeq = compileSeqRef.current
    const read = readPdfBytesRef.current
    setRemoteFailure(undefined)
    if (typeof read !== 'function') {
      setRemoteFailure(new Error(t('pdfReadUnavailable')))
      request?.failed?.()
      return undefined
    }
    Promise.resolve()
      .then(() => read(props.resourceAddress, controller.signal))
      .then((result) => {
        if (cancelled) return
        if (result === null || typeof result !== 'object' || result.ok !== true
          || result.value === null || typeof result.value !== 'object'
          || !(result.value.data instanceof Uint8Array)) {
          setRemoteFailure(result?.error ?? new Error('PDF read failed'))
          request?.failed?.()
          return
        }
        const value = result.value
        const next = value.data
        const compiled = compiledRef.current
        if (compiled !== null && sameBytes(compiled, next)) {
          // The compiled PDF is already on screen. Keep that exact buffer so
          // the host's refresh does not open the same document a second time.
        } else if (compiled !== null && compileSeq !== compileSeqRef.current) {
          // A compile landed while this read was in flight; its bytes win and
          // the next host revision reconciles with the file watcher.
        } else {
          compiledRef.current = null
          setCompiledData(null)
        }
        setRemoteFailure(undefined)
        setRemoteBytes(previous => previous !== null && sameBytes(previous, next) ? previous : next)
        request?.loaded?.(value.version ?? value.absolutePath ?? '')
      }, (error) => {
        if (cancelled) return
        setRemoteFailure(error)
        request?.failed?.()
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [revision, props.resourceAddress])

  useEffect(() => {
    if (activeData === undefined) {
      const opened = openedRef.current
      openedRef.current = null
      if (opened !== null) void opened.dispose()
      setSession({ status: 'loading' })
      return undefined
    }
    let cancelled = false
    let opened
    const reportOpenFailure = (error) => {
      if (cancelled) return
      // A watcher can observe a PDF while LaTeX is still replacing it. Keep
      // the last good document and the source workbench alive; only the PDF
      // pane reports the failed replacement and offers a retry.
      setSession(current => current.status === 'ready'
        ? { ...current, refreshError: error }
        : { status: 'failed', error })
    }
    try {
      opened = openPdf(activeData)
    } catch (error) {
      reportOpenFailure(error)
      return undefined
    }
    // Keep a ready preview mounted while replacement bytes open. Otherwise a
    // compile would unmount the source workbench and reset it to the root file.
    setSession(current => current.status === 'ready' ? current : { status: 'loading' })
    opened.failure.then((error) => {
      if (cancelled) return
      void opened.dispose()
      reportOpenFailure(error)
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
      void opened.dispose()
      reportOpenFailure(error)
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

  const onPdfCompiled = useCallback((bytes) => {
    compileSeqRef.current += 1
    compiledRef.current = bytes
    setCompiledData(bytes)
  }, [])
  const retryPdf = useCallback(() => {
    // Renderer-owned content must be read again: retrying openPdf on the same
    // truncated byte array can never recover a file that has since finished
    // writing. Direct byte callers retain the local reopen fallback.
    if (request !== undefined) request.reload()
    else setAttempt(value => value + 1)
  }, [request])

  if (activeData === undefined) {
    if (request !== undefined && remoteFailure !== undefined) {
      return (
        <div className="dsh-texview-root">
          <LoadingState label={t('failed', { message: messageOf(remoteFailure) })} error
            onRetry={() => request.reload()} retryLabel={t('retry')} />
        </div>
      )
    }
    if (request !== undefined) {
      return <div className="dsh-texview-root"><LoadingState label={t('loading')} /></div>
    }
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
      composerHasNonTextContent={composerHasNonTextContent}
      documentLabel={documentLabel}
      onPdfCompiled={onPdfCompiled}
      refreshError={session.refreshError}
      onRetry={retryPdf}
      scrollportRef={props.scrollportRef}
      sourceTheme={sourceTheme}
      t={t}
    />
  )
}

function FastPdfDocumentView({
  document: pdfDocument, workerFailure, storageKey, inputActions, composerDraft, composerPhase, composerHasNonTextContent, documentLabel, onPdfCompiled,
  refreshError, onRetry, scrollportRef, sourceTheme, t,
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

  if (failure !== undefined && readyView === null) {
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
      storageKey={storageKey}
      inputActions={inputActions}
      composerDraft={composerDraft}
      composerPhase={composerPhase}
      composerHasNonTextContent={composerHasNonTextContent}
      documentLabel={documentLabel}
      onPdfCompiled={onPdfCompiled}
      refreshError={failure ?? refreshError}
      onRetry={onRetry}
      scrollportRef={scrollportRef}
      sourceTheme={sourceTheme}
      t={t}
    />
  )
}

function FastPdfLayout({
  document: pdfDocument, sizes, outline, labels, storageKey, inputActions, composerDraft,
  composerPhase, composerHasNonTextContent, documentLabel, onPdfCompiled, refreshError, onRetry, scrollportRef, sourceTheme, t,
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
  const [currentPage, setCurrentPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [annotationColor, setAnnotationColor] = useState(loadAnnotationColor)
  const [outlineOpen, setOutlineOpen] = useState(initialUi.outlineOpen)
  const [outlineWidth, setOutlineWidth] = useState(0)
  const [zoomPreference, setZoomPreference] = useState(initialUi.zoomPreference)
  const [scrollerNode, setScrollerNode] = useState(null)
  const [selectionAction, setSelectionAction] = useState(null)
  const scrollerRef = useRef(null)
  const pdfHostRef = useRef(null)
  const pdfSnapshotRef = useRef(null)
  const pdfSnapshotTimerRef = useRef(null)
  const pdfViewerRef = useRef(null)
  const pdfLinkServiceRef = useRef(null)
  const outlineRef = useRef(null)
  const currentPageRef = useRef(1)
  const anchorRef = useRef(null)
  const jumpRef = useRef(null)
  const pendingScrollRef = useRef(null)
  const viewportWidthRef = useRef(0)
  const zoomTargetRef = useRef(null)
  const readerRootRef = useRef(null)
  useLiquidGlass(readerRootRef)
  const directSendShortcutRef = useRef(null)
  const [annotations, setAnnotationsState] = useState(() => loadAnnotations(storageKey, total))
  const [annotationSyncTick, setAnnotationSyncTick] = useState(0)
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
  useEffect(() => {
    const clearAnnotationFocus = (event) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return
      if (event.target.closest('.dsh-texedit-card')) return
      setActiveAnnotation(current => current === null ? current : null)
    }
    document.addEventListener('pointerdown', clearAnnotationFocus, true)
    return () => document.removeEventListener('pointerdown', clearAnnotationFocus, true)
  }, [])
  const annotationsRef = useRef(annotations)
  const annotationRevisionRef = useRef(0)
  const setAnnotations = useCallback((updater) => {
    annotationRevisionRef.current += 1
    setAnnotationsState(updater)
  }, [])
  const annotationProjectionRef = useRef({ document: null, sources: new Map(), run: 0, syncTick: -1 })
  const annotationContextRef = useRef({ document: null, pending: new Set(), done: new Set() })
  const pdfDocumentRef = useRef(pdfDocument)
  pdfDocumentRef.current = pdfDocument
  const viewerDocumentRef = useRef(null)
  const annotationSyncRef = useRef({
    projectDir: null, ready: false, lastSerialized: null, saving: false, saveToken: null,
  })
  const flushAnnotationSave = useCallback(async () => {
    const sync = annotationSyncRef.current
    const projectDir = sync.projectDir
    if (projectDir === null || !sync.ready || sync.saving) return
    const token = {}
    sync.saving = true
    sync.saveToken = token
    try {
      while (sync.ready && sync.projectDir === projectDir) {
        const serialized = JSON.stringify(annotationsRef.current)
        if (serialized === sync.lastSerialized) break
        // Optimistically mark this snapshot as the Host copy so polls cannot
        // apply an older response while this save request is in flight.
        sync.lastSerialized = serialized
        try {
          await bridgePost('/annotations-save', {
            projectDir, annotations: annotationsRef.current,
          })
        } catch {
          if (sync.lastSerialized === serialized) sync.lastSerialized = null
          break
        }
      }
    } finally {
      if (sync.saveToken === token) {
        sync.saving = false
        sync.saveToken = null
      }
    }
  }, [])
  const toastTimerRef = useRef(null)
  const mainRef = useRef(null)
  const moreRef = useRef(null)
  const [texProject, setTexProject] = useState(null)
  const [texProjectError, setTexProjectError] = useState('')
  const [texProjectNonce, setTexProjectNonce] = useState(0)
  const [texOpen, setTexOpen] = useState(initialUi.texOpen)
  const [texOnRight, setTexOnRight] = useState(initialUi.texOnRight)
  const [texShare, setTexShare] = useState(initialUi.texShare)
  const [sourcePaneActive, setSourcePaneActive] = useState(false)
  const [texSyncTarget, setTexSyncTarget] = useState(null)
  const [texPulse, setTexPulse] = useState(null)
  const lastReadingAnchorRef = useRef(null)
  const reloadReadingAnchorRef = useRef(null)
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
  const clearPdfSnapshot = useCallback(() => {
    if (pdfSnapshotTimerRef.current !== null) {
      clearTimeout(pdfSnapshotTimerRef.current)
      pdfSnapshotTimerRef.current = null
    }
    pdfSnapshotRef.current?.replaceChildren()
    setPdfRefreshing(scrollerRef.current, false)
  }, [])
  const watchPdfSnapshot = useCallback(() => {
    if (pdfSnapshotTimerRef.current !== null) {
      clearTimeout(pdfSnapshotTimerRef.current)
      pdfSnapshotTimerRef.current = null
    }
    const layer = pdfSnapshotRef.current
    if (layer === null || layer.childElementCount === 0) return
    const started = performance.now()
    const check = () => {
      const current = pdfSnapshotRef.current
      if (current === null || current.childElementCount === 0) {
        pdfSnapshotTimerRef.current = null
        return
      }
      const scroller = scrollerRef.current
      const host = pdfHostRef.current
      let ready = false
      if (scroller !== null && host !== null) {
        const view = scroller.getBoundingClientRect()
        ready = [...host.querySelectorAll('.page[data-page-number][data-loaded]')].some(page => {
          const rect = page.getBoundingClientRect()
          return rect.bottom > view.top && rect.top < view.bottom
            && rect.right > view.left && rect.left < view.right
            && (page.querySelector('.canvasWrapper canvas')?.width ?? 0) > 0
        })
      }
      if (ready) {
        pdfSnapshotTimerRef.current = setTimeout(() => {
          pdfSnapshotTimerRef.current = null
          clearPdfSnapshot()
        }, 60)
        return
      }
      if (performance.now() - started > 2500) {
        pdfSnapshotTimerRef.current = null
        clearPdfSnapshot()
        return
      }
      pdfSnapshotTimerRef.current = setTimeout(check, 50)
    }
    pdfSnapshotTimerRef.current = setTimeout(check, 0)
  }, [clearPdfSnapshot])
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
    const projectDir = texProject.projectDir
    const sync = annotationSyncRef.current
    if (sync.ready && sync.projectDir === projectDir) {
      // A compile can change the page count. Revalidate the local list in
      // place instead of re-reading Host and racing a pending local save.
      const normalized = normalizeAnnotationList(annotationsRef.current, total)
      if (JSON.stringify(normalized) !== JSON.stringify(annotationsRef.current)) setAnnotations(normalized)
      return undefined
    }
    let cancelled = false
    if (sync.projectDir !== projectDir) {
      sync.saving = false
      sync.saveToken = null
    }
    sync.projectDir = projectDir
    sync.ready = false
    sync.lastSerialized = null
    const startedRevision = annotationRevisionRef.current
    void (async () => {
      try {
        const host = await bridgePost('/annotations', { projectDir })
        if (cancelled) return
        if (host.exists) {
          const normalized = normalizeAnnotationList(host.annotations, total)
          const serialized = JSON.stringify(normalized)
          sync.lastSerialized = serialized
          sync.ready = true
          setAnnotationSyncTick(value => value + 1)
          // If the user changed an annotation while this request was in
          // flight, keep that newer local state and let the save queue persist
          // it instead of restoring the older Host snapshot.
          if (annotationRevisionRef.current === startedRevision
            && serialized !== JSON.stringify(annotationsRef.current)) setAnnotations(normalized)
        } else {
          const local = annotationsRef.current
          sync.ready = true
          sync.lastSerialized = local.length > 0 ? null : '[]'
          setAnnotationSyncTick(value => value + 1)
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
    void flushAnnotationSave()
  }, [annotations, texProject?.projectDir, annotationSyncTick, flushAnnotationSave])

  useEffect(() => {
    if (texProject === null) return undefined
    const projectDir = texProject.projectDir
    let cancelled = false
    let timer
    const poll = async () => {
      const sync = annotationSyncRef.current
      if (!cancelled && sync.ready && !sync.saving && sync.projectDir === projectDir) {
        const startedSerialized = JSON.stringify(annotationsRef.current)
        // Only read Host when every local edit has reached it. A stale poll
        // response must never roll a newer resolution/deletion back.
        if (startedSerialized === sync.lastSerialized) {
          const startedRevision = annotationRevisionRef.current
          try {
            const host = await bridgePost('/annotations', { projectDir })
            const localSerialized = JSON.stringify(annotationsRef.current)
            if (!cancelled && sync.ready && !sync.saving && sync.projectDir === projectDir
              && annotationRevisionRef.current === startedRevision
              && localSerialized === startedSerialized && host.exists) {
              const normalized = normalizeAnnotationList(host.annotations, total)
              const serialized = JSON.stringify(normalized)
              if (serialized !== sync.lastSerialized) {
                sync.lastSerialized = serialized
                if (serialized !== localSerialized) setAnnotations(normalized)
              }
            }
          } catch {}
        }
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
    if (!/\.pdf$/i.test(documentLabel) || /^dsh-resource:/i.test(documentLabel)) return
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
    if (lastVisible < firstVisible) return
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
      if (layoutRef.current !== null) {
        lastReadingAnchorRef.current = captureReadingAnchor(scrollerNode, layoutRef.current)
      }
      updateView()
      watchPdfSnapshot()
    }
    scrollerNode.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      scrollerNode.removeEventListener('scroll', onScroll)
    }
  }, [scrollerNode, updateView])

  // Use the same PDF.js viewer core as DSH's builtin PDF preview. PDFViewer
  // owns page layout, text layers, rendering buffers, DPR-aware canvases and
  // the visible-area detail canvas; this plugin keeps only its toolbar,
  // annotation overlays and SyncTeX integration around it.
  useEffect(() => {
    if (scrollerNode === null || pdfHostRef.current === null) return undefined
    const eventBus = new EventBus()
    const linkService = new PDFLinkService({
      eventBus,
      externalLinkTarget: LinkTarget.BLANK,
      externalLinkRel: 'noopener noreferrer',
      ignoreDestinationZoom: true,
    })
    const viewer = new PDFViewer({
      container: scrollerNode,
      viewer: pdfHostRef.current,
      eventBus,
      linkService,
      l10n: PDF_VIEWER_L10N,
      annotationMode: AnnotationMode.ENABLE,
      annotationEditorMode: AnnotationEditorType.DISABLE,
      enableAutoLinking: false,
      enableSelectionRendering: false,
      imageResourcesPath: 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22/%3E#',
    })
    linkService.setViewer(viewer)
    linkService.setDocument(pdfDocumentRef.current)
    pdfLinkServiceRef.current = linkService
    pdfViewerRef.current = viewer
    viewerDocumentRef.current = pdfDocumentRef.current
    const onPagesInit = () => {
      const zoom = layoutRef.current?.zoom
      if (typeof zoom === 'number') viewer.currentScale = zoom
      const pendingAnchor = reloadReadingAnchorRef.current
      if (pendingAnchor !== null && layoutRef.current !== null) {
        reloadReadingAnchorRef.current = null
        restoreReadingAnchor(scrollerNode, layoutRef.current, pendingAnchor)
      }
      updateView()
    }
    eventBus.on('pagesinit', onPagesInit)
    viewer.setDocument(pdfDocumentRef.current)
    return () => {
      if (lastReadingAnchorRef.current !== null) {
        reloadReadingAnchorRef.current = lastReadingAnchorRef.current
      }
      eventBus.off('pagesinit', onPagesInit)
      if (pdfViewerRef.current === viewer) pdfViewerRef.current = null
      if (pdfLinkServiceRef.current === linkService) pdfLinkServiceRef.current = null
      try { linkService.setDocument(null) } catch {}
      viewerDocumentRef.current = null
      try { viewer.setDocument(null) } catch {}
      pdfHostRef.current?.replaceChildren()
      clearPdfSnapshot()
    }
  }, [scrollerNode, updateView, watchPdfSnapshot, clearPdfSnapshot])

  // A compile replaces the PDF bytes, not the viewer instance. Reusing the
  // PDFViewer keeps its scroll/render machinery and selection listeners
  // attached; only page views are reset and rebuilt.
  useEffect(() => {
    const viewer = pdfViewerRef.current
    if (viewer === null || viewerDocumentRef.current === pdfDocument) return
    if (lastReadingAnchorRef.current !== null) {
      reloadReadingAnchorRef.current = lastReadingAnchorRef.current
    }
    const captured = capturePdfSnapshot(pdfSnapshotRef.current, scrollerNode, pdfHostRef.current)
    setPdfRefreshing(scrollerNode, captured)
    viewerDocumentRef.current = pdfDocument
    pdfLinkServiceRef.current?.setDocument(pdfDocument)
    viewer.setDocument(pdfDocument)
    watchPdfSnapshot()
  }, [pdfDocument, scrollerNode, watchPdfSnapshot])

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
    const viewer = pdfViewerRef.current
    if (viewer !== null && Math.abs(viewer.currentScale - layout.zoom) > 0.0001) {
      // Apply the resize before restoring the anchor so scrollTop is clamped
      // against the new page heights rather than the old document height.
      viewer.currentScale = layout.zoom
    }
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

  const focusAnnotation = useCallback((annotation) => {
    const scroller = scrollerRef.current
    const currentLayout = layoutRef.current
    if (scroller === null || currentLayout === null || annotation === null || annotation === undefined) return
    const target = annotationFocusScroll({
      annotation,
      layout: currentLayout,
      viewportWidth: scroller.clientWidth,
      viewportHeight: scroller.clientHeight,
      scrollWidth: scroller.scrollWidth,
      scrollHeight: scroller.scrollHeight,
    })
    if (target === null) return
    scroller.scrollTop = target.top
    scroller.scrollLeft = target.left
    jumpRef.current = { page: target.page, scrollTop: target.top }
    currentPageRef.current = target.page
    setCurrentPage(target.page)
    updateView()
  }, [updateView])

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
    const originPage = origin?.closest('.page[data-page-number]') ?? null
    if (origin === null || originPage === null) return
    const selection = window.getSelection()
    const range = selection !== null && !selection.isCollapsed && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null
    if (range === null) {
      setSelectionAction(null)
      // Plain clicks never navigate; Alt+click is the explicit PDF → source gesture.
      if (texProject === null || !altLocate) return
      const pageNumber = Number(originPage.getAttribute('data-page-number'))
      const point = pointerInPage(originPage, event)
      void inversePoint(pageNumber, point.x, point.y).then((hit) => {
        if (hit !== null) {
          setTexSyncTarget({ file: hit.file.path, column: hit.column, line: hit.line, nonce: Date.now() })
        }
      })
      return
    }
    const pageOf = (node) => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)
      ?.closest?.('.page[data-page-number]')
    const startPage = pageOf(range.startContainer) ?? null
    const endPage = pageOf(range.endContainer) ?? null
    if (startPage === null || startPage !== endPage) {
      setSelectionAction(null)
      return
    }
    const pageNumber = Number(startPage.getAttribute('data-page-number'))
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
    const textContext = selectionTextContext(range, startPage)
    if (textContext !== null && fullQuote.length > 4000) textContext.after = ''
    const rangeRects = [...range.getClientRects()]
    const selectionRect = rangeRects[rangeRects.length - 1] ?? range.getBoundingClientRect()
    const below = selectionRect.bottom + 42 <= window.innerHeight
    const composerWidth = Math.min(360, window.innerWidth - 16)
    const composerHeight = 180
    const composerLeft = Math.max(8, Math.min(
      window.innerWidth - composerWidth - 8,
      selectionRect.left + selectionRect.width / 2 - composerWidth / 2,
    ))
    let composerTop = selectionRect.bottom + 10
    if (composerTop + composerHeight > window.innerHeight - 8) composerTop = selectionRect.top - composerHeight - 10
    composerTop = Math.max(8, Math.min(window.innerHeight - composerHeight - 8, composerTop))
    setSelectionAction({
      page: pageNumber,
      rects,
      quote,
      textContext,
      x: Math.max(72, Math.min(window.innerWidth - 72, selectionRect.left + selectionRect.width / 2)),
      y: below ? selectionRect.bottom + 8 : Math.max(8, selectionRect.top - 38),
      composer: { left: composerLeft, top: composerTop, width: composerWidth },
    })
  }

  const addAnnotationFromSelection = () => {
    const draft = selectionAction
    if (draft === null) return
    setSelectionAction(null)
    const pendingToken = createAnnotationId()
    const accepted = proposeAnnotation({
      token: pendingToken, kind: 'text', page: draft.page, rects: draft.rects, quote: draft.quote,
      textContext: draft.textContext ?? null,
      source: null, sourceState: 'locating', composer: draft.composer,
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
      textContext: pending.textContext ?? null,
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
    setAnnotationsOpen(true)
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

  const composerOccupied = composerDraft.trim().length > 0 || composerHasNonTextContent
  const canSendToAiDirect = composerPhase === 'plain' && !composerOccupied
    && inputActions !== undefined
    && typeof inputActions.setDraft === 'function'
    && typeof inputActions.submit === 'function'

  const selectedReviewPrompt = () => {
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
    return prompt
  }

  const sendReviewToAi = async () => {
    const prompt = selectedReviewPrompt()
    if (prompt === undefined) return
    await placePromptInComposer(prompt, 'aiPromptAdded', 'aiPromptAppended')
  }

  const sendReviewToAiDirect = () => {
    const prompt = selectedReviewPrompt()
    if (prompt === undefined) return
    if (!canSendToAiDirect) {
      showToast(t(composerOccupied ? 'sendToAiDirectBlocked' : 'sendToAiDirectBusy'))
      return
    }
    // The host commits setDraft synchronously, so submit reads this prompt.
    inputActions.setDraft(prompt)
    inputActions.submit()
    showToast(t('sendToAiDirectSent'))
  }

  directSendShortcutRef.current = sendReviewToAiDirect
  useEffect(() => {
    if (!annotationsOpen) return undefined
    const handleDirectSendShortcut = (event) => {
      if (event.defaultPrevented || event.isComposing) return
      if (event.key !== 'Enter' || event.altKey || event.repeat || !event.shiftKey
        || (!event.ctrlKey && !event.metaKey)) return
      const root = readerRootRef.current
      if (root === null) return
      const visible = typeof root.checkVisibility === 'function'
        ? root.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        : root.getClientRects().length > 0
      if (!visible) return
      event.preventDefault()
      event.stopPropagation()
      directSendShortcutRef.current?.()
    }
    window.addEventListener('keydown', handleDirectSendShortcut, true)
    return () => window.removeEventListener('keydown', handleDirectSendShortcut, true)
  }, [annotationsOpen])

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
      const y = Math.min(100, Math.max(0, (box.y - box.height) / heightPt * 100))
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
        const submitted = annotationsRef.current
        const submittedRevision = annotationRevisionRef.current
        const relocated = await bridgePost('/annotations-reanchor', {
          projectDir: texProject.projectDir,
          annotations: submitted,
        })
        if (relocated.changed && annotationRevisionRef.current === submittedRevision) {
          setAnnotations(normalizeAnnotationList(relocated.annotations, total))
        }
      } catch {}
    } catch (error) {
      showToast(t('texPdfRefreshFailed', { message: String(error?.message ?? error) }))
    }
  }

  // New annotations capture their context from the selection itself. Backfill
  // older annotations while their current highlight still identifies the
  // occurrence unambiguously.
  useEffect(() => {
    if (pdfDocument === null || pdfDocument === undefined || annotations.length === 0) return
    const state = annotationContextRef.current
    if (state.document !== pdfDocument) {
      state.document = pdfDocument
      state.pending = new Set()
      state.done = new Set()
    }
    const missing = annotations.filter(annotation => annotation?.kind === 'text'
      && !annotation.textContext
      && !state.pending.has(annotation.id) && !state.done.has(annotation.id))
    if (missing.length === 0) return
    for (const annotation of missing) state.pending.add(annotation.id)
    void captureAnnotationTextContexts(pdfDocument, missing).then(contexts => {
      if (state.document !== pdfDocument) return
      for (const annotation of missing) {
        state.pending.delete(annotation.id)
        state.done.add(annotation.id)
      }
      if (contexts.size === 0) return
      setAnnotations(previous => {
        const merged = applyAnnotationTextContexts(previous, contexts)
        return merged.changed ? merged.annotations : previous
      })
    }).catch(() => {
      if (state.document !== pdfDocument) return
      for (const annotation of missing) {
        state.pending.delete(annotation.id)
        state.done.add(annotation.id)
      }
    })
  }, [annotations, pdfDocument])

  // After a rebuild or a source re-anchor, map every text annotation back to
  // the new PDF layout. Unchanged highlights keep their precise rectangles.
  useEffect(() => {
    if (!annotationSyncRef.current.ready) return
    if (texProject === null || pdfDocument === null || pdfDocument === undefined || sizes.length === 0) return
    const sources = new Map()
    for (const annotation of annotations) {
      const source = annotation?.source
      if (source === null || source === undefined || typeof source.file !== 'string'
        || !Number.isInteger(source.line)) continue
      const endLine = Number.isInteger(source.endLine) ? Math.max(source.line, source.endLine) : source.line
      sources.set(annotation.id, `${source.file}|${source.line}|${endLine}|${source.anchorState ?? ''}`)
    }
    const state = annotationProjectionRef.current
    let trigger = state.document !== pdfDocument || state.syncTick !== annotationSyncTick
    if (!trigger) {
      for (const [id, value] of sources) {
        if (state.sources.has(id) && state.sources.get(id) !== value) {
          trigger = true
          break
        }
      }
    }
    state.document = pdfDocument
    state.sources = sources
    state.syncTick = annotationSyncTick
    if (!trigger) return
    const run = ++state.run
    void projectAnnotationHighlights(texProject, annotations, sizes, pdfDocument).then(patches => {
      if (run !== state.run || patches.size === 0) return
      setAnnotations(previous => {
        const merged = applyAnnotationHighlights(previous, patches)
        return merged.changed ? merged.annotations : previous
      })
    }).catch(() => {})
  }, [annotations, annotationSyncTick, pdfDocument, sizes, texProject])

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

  const numberedAnnotations = annotations.map((annotation, index) => ({ ...annotation, number: index + 1 }))
  const visibleNumberedAnnotations = showResolvedAnnotations
    ? numberedAnnotations
    : numberedAnnotations.filter(annotation => annotation.status !== 'resolved')
  const visibleAnnotationCount = visibleNumberedAnnotations.length
  const workbenchActive = texProject !== null && texOpen
  useEffect(() => {
    if (workbenchActive && annotationsOpen) return
    setSourcePaneActive(false)
  }, [workbenchActive, annotationsOpen])
  const trackSourcePanePointer = (event) => {
    const target = event.target
    setSourcePaneActive(target instanceof Element && target.closest('.dsh-texedit-code') !== null)
  }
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
      data-texedit-tip={t('texResizeHint')}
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
    <div ref={readerRootRef} className="dsh-texview-root" data-tex-preview data-tex-edit-reader
      style={{ ...themeStyle(sourceTheme), ...annotationColorStyle(annotationColor) }}
      role="region" aria-label={t('readerLabel')} onMouseUp={handleTextMouseUp}
      onPointerDownCapture={trackSourcePanePointer}>
      {selectionAction !== null && (
        <button type="button" className="dsh-texedit-selection-action" data-tex-selection-action
          style={{ left: `${selectionAction.x}px`, top: `${selectionAction.y}px`, ...accentStyle(sourceTheme) }}
          data-texedit-tip={t('selectionAnnotateHint')} onClick={addAnnotationFromSelection}>
          <span aria-hidden="true">＋</span>
          <span>{t('selectionAnnotate')}</span>
        </button>
      )}
      {pending !== null && pending.composer && (
        <div className="dsh-texedit-inline-composer" role="dialog" aria-label={t('selectionAnnotate')}
          data-source-theme={sourceTheme?.id ?? 'default'}
          style={{
            left: pending.composer.left,
            top: pending.composer.top,
            width: pending.composer.width,
            ...themeStyle(sourceTheme),
          }}
          onKeyDown={(event) => {
            // Escape and Ctrl+Enter belong to the IME while a composition is
            // active; cancelling or saving there would discard unfinished text.
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Escape') {
              event.preventDefault()
              cancelPending()
            } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
              event.preventDefault()
              savePending()
            }
          }}>
          <div className="dsh-texedit-inline-head">
            <span className="dsh-texedit-inline-title">{t('selectionAnnotate')}</span>
            <button type="button" className="dsh-texedit-inline-close" aria-label={t('cancel')}
              data-texedit-tip={t('cancel')} onClick={cancelPending}>×</button>
          </div>
          <div className="dsh-texedit-inline-field">
            <textarea autoFocus className="dsh-texedit-inline-input" rows={2}
              aria-label={t('newCommentLabel')} aria-description={t('commentPlaceholder')}
              value={draftComment} onChange={event => setDraftComment(event.target.value)} />
            {draftComment.length === 0 && <span className="dsh-texedit-inline-placeholder" aria-hidden="true">
              {t('commentPlaceholder')}
            </span>}
          </div>
          <div className="dsh-texedit-inline-actions">
            <button type="button" className="dsh-texedit-btn" onClick={cancelPending}>{t('cancel')}</button>
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-primary"
              disabled={draftComment.trim().length === 0 || pending.sourceState === 'locating'}
              data-texedit-tip={pending.sourceState === 'locating' ? t('texLocating') : t('saveHint')}
              onClick={savePending}>{t('confirm')}</button>
          </div>
        </div>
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
            data-texedit-tip={t('texToggleHint')} onClick={() => setTexOpen(value => !value)}>
            <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M5.6 4.4 2.3 8l3.3 3.6M10.4 4.4 13.7 8l-3.3 3.6M9.2 2.7 6.8 13.3"
                stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{t('texSourceShort')}</span>
          </button>
        )}
        {workbenchActive && (
          <details ref={moreRef} className="dsh-texview-more">
            <summary aria-label={t('moreTools')} data-texedit-tip={t('moreToolsHint')}>
              <svg className="dsh-texedit-tool-icon" width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <circle cx="3" cy="8" r="1.2" /><circle cx="8" cy="8" r="1.2" /><circle cx="13" cy="8" r="1.2" />
              </svg>
            </summary>
            <div className="dsh-texview-more-menu" role="menu">
              <button type="button" role="menuitem" data-texedit-tip={t('texSwapHint')}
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
              <div className="dsh-texview-more-divider" role="separator" />
              <div className="dsh-texview-color-picker" role="group" aria-label={t('annotationColorLabel')}>
                <span className="dsh-texview-color-label">{t('annotationColorLabel')}</span>
                <div className="dsh-texview-color-swatches">
                  {ANNOTATION_COLORS.map(color => (
                    <button type="button" key={color.id} className="dsh-texview-color-swatch"
                      style={{ background: color.color, color: color.ink }}
                      aria-label={t(color.labelKey)} data-texedit-tip={t(color.labelKey)}
                      aria-pressed={annotationColor === color.id}
                      onClick={() => {
                        setAnnotationColor(color.id)
                        saveAnnotationColor(color.id)
                      }}>
                      {annotationColor === color.id && (
                        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.8"
                            strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </details>
        )}
        <span className="dsh-texview-tool-group-separator" role="separator" aria-orientation="vertical"
          aria-label={t('toolbarGroupSeparator')} />
        <button type="button" className="dsh-texedit-tool" aria-pressed={annotationsOpen}
          data-texedit-tip={t('annotationsHint')} aria-label={t('annotationsWithCount', { count: visibleAnnotationCount })}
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
          <button type="button" aria-label={t('previousPage')} data-texedit-tip={t('previousPage')}
            disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)}>‹</button>
          <form className="dsh-texview-page-form" onSubmit={submitPage}>
            <input className="dsh-texview-page-input" aria-label={t('pageNumber')} data-texedit-tip={t('goToPageHint')}
              inputMode="text" autoComplete="off" spellCheck={false} value={pageInput}
              onChange={event => setPageInput(event.target.value.slice(0, 32))}
              onFocus={event => event.currentTarget.select()}
              onBlur={() => setPageInput(displayedLabel)} />
            <span data-texedit-tip={t('pageTotal', { count: total })}>/ {total}</span>
          </form>
          <button type="button" aria-label={t('nextPage')} data-texedit-tip={t('nextPage')}
            disabled={currentPage >= total} onClick={() => goToPage(currentPage + 1)}>›</button>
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
            activeAnnotation={activeAnnotation}
            onActive={setActiveAnnotation}
            revealTarget={annotationReveal}
            onFocusAnnotation={focusAnnotation}
            onUpdate={updateAnnotationComment}
            onStatus={updateAnnotationStatus}
            onReviewDecision={decideReview}
            reviewBusyId={reviewBusyId}
            projectDir={texProject?.projectDir}
            onDelete={deleteAnnotation}
            onUndoDelete={undoDelete}
            canUndoDelete={lastDeleted !== null}
            onSendToAi={sendReviewToAi}
            onSendToAiDirect={sendReviewToAiDirect}
            canSendToAiDirect={canSendToAiDirect}
            composerOccupied={composerOccupied}
            excludedAiIds={excludedAiIds}
            onToggleAiSelection={toggleAiSelection}
            showResolved={showResolvedAnnotations}
            onToggleResolved={() => setShowResolvedAnnotations(value => !value)}
            highlightsVisible={highlightsVisible}
            onToggleHighlights={() => setHighlightsVisible(value => !value)}
            labels={labels}
            toast={toast}
            storageFailed={storageFailed}
            sourceTheme={sourceTheme}
            t={t}
          />
        )}
        {workbenchActive && texPane}
        {texSplitter}
        <div className="dsh-texview-scroller-shell" style={{ order: texOnRight ? 1 : 3 }}>
          <div ref={bindScroller} className="dsh-texview-scroller" data-document-zoom-scrollport tabIndex={-1}>
            <div ref={pdfHostRef} className="dsh-texview-pdf-host"
              style={layout === null ? undefined : { width: layout.contentWidth, minHeight: layout.totalHeight }} />
            {layout !== null && (
              <PdfAnnotationOverlay
                layout={layout}
                annotations={visibleNumberedAnnotations}
                showMarks={highlightsVisible}
                pending={pending}
                sourcePulse={texPulse}
                activeAnnotation={activeAnnotation}
                onOpenAnnotation={revealAnnotation}
                t={t}
              />
            )}
          </div>
          <div ref={pdfSnapshotRef} className="dsh-texview-snapshot" aria-hidden="true" />
        </div>
        {annotationsOpen && workbenchActive && (
          <AnnotationPanel
            overlay
            overlayInsetRight={outlineOpen ? outlineWidth : 0}
            sourceActive={sourcePaneActive}
            annotations={annotations}
            activeAnnotation={activeAnnotation}
            onActive={setActiveAnnotation}
            revealTarget={annotationReveal}
            onFocusAnnotation={focusAnnotation}
            onUpdate={updateAnnotationComment}
            onStatus={updateAnnotationStatus}
            onReviewDecision={decideReview}
            reviewBusyId={reviewBusyId}
            projectDir={texProject.projectDir}
            onDelete={deleteAnnotation}
            onUndoDelete={undoDelete}
            canUndoDelete={lastDeleted !== null}
            onSendToAi={sendReviewToAi}
            onSendToAiDirect={sendReviewToAiDirect}
            canSendToAiDirect={canSendToAiDirect}
            composerOccupied={composerOccupied}
            excludedAiIds={excludedAiIds}
            onToggleAiSelection={toggleAiSelection}
            showResolved={showResolvedAnnotations}
            onToggleResolved={() => setShowResolvedAnnotations(value => !value)}
            highlightsVisible={highlightsVisible}
            onToggleHighlights={() => setHighlightsVisible(value => !value)}
            labels={labels}
            toast={toast}
            storageFailed={storageFailed}
            sourceTheme={sourceTheme}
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

function annotationLocationLabel(annotation, labels, t) {
  const page = pagePositionLabel(annotation.page, labels, t)
  const source = annotation.source
  if (!source || typeof source.file !== 'string' || source.file.length === 0) return page
  const line = Number(source.line)
  if (!Number.isFinite(line)) return `${page} · ${source.file}`
  const endLine = Number(source.endLine)
  return `${page} · ${source.file}:${line}${Number.isFinite(endLine) && endLine > line ? `–${endLine}` : ''}`
}

function AnnotationPanel({
  overlay,
  overlayInsetLeft = 0,
  overlayInsetRight = 0,
  annotations,
  activeAnnotation,
  onActive,
  revealTarget,
  onFocusAnnotation,
  onUpdate,
  onStatus,
  onReviewDecision,
  reviewBusyId,
  projectDir,
  onDelete,
  onUndoDelete,
  canUndoDelete,
  onSendToAi,
  onSendToAiDirect,
  canSendToAiDirect = false,
  composerOccupied = false,
  excludedAiIds,
  onToggleAiSelection,
  showResolved,
  onToggleResolved,
  highlightsVisible,
  onToggleHighlights,
  labels,
  toast,
  storageFailed,
  sourceTheme,
  sourceActive = false,
  t,
}) {
  const cardRefs = useRef(new Map())
  const panelRef = useRef(null)
  const panelHeaderRef = useRef(null)
  const panelScrollRef = useRef(null)
  const panelDragRef = useRef(null)
  const panelResizeRef = useRef(null)
  const panelBoundsReadyRef = useRef(false)
  const [panelPosition, setPanelPosition] = useState(loadPanelPosition)
  const [panelSize, setPanelSize] = useState(loadPanelSize)
  const [panelBounds, setPanelBounds] = useState({ x: 0, y: 0 })
  const [panelInset, setPanelInset] = useState(0)
  const [revealFlash, setRevealFlash] = useState(null)
  const scrollCardToView = useCallback((id) => {
    const card = cardRefs.current.get(id)
    if (card !== undefined) {
      card.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
  }, [])
  useLayoutEffect(() => {
    const panel = panelRef.current
    const header = panelHeaderRef.current
    const scroll = panelScrollRef.current
    if (panel === null || header === null || scroll === null) return undefined
    const update = () => {
      panel.style.setProperty('--dsh-texedit-panel-head-height', `${header.getBoundingClientRect().height}px`)
      const panelRect = panel.getBoundingClientRect()
      const innerRight = panelRect.left + panel.clientLeft + panel.clientWidth
      const rightFrame = innerRight - scroll.getBoundingClientRect().right
      panel.style.setProperty('--dsh-texedit-panel-scrollbar-actual', `${Math.max(0, scroll.offsetWidth - scroll.clientWidth + rightFrame)}px`)
    }
    update()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(header)
    observer?.observe(scroll)
    return () => observer?.disconnect()
  }, [])
  const selectableAnnotations = annotations.filter(annotation =>
    annotation.status !== 'resolved' && !annotation.reviewId)
  const selectedAnnotations = selectableAnnotations.filter(annotation => !excludedAiIds.has(annotation.id))
  const resolvedCount = annotations.filter(annotation => annotation.status === 'resolved').length
  const visibleAnnotationEntries = annotations
    .map((annotation, index) => ({ annotation, index }))
    .filter(({ annotation }) => showResolved || annotation.status !== 'resolved')
  useEffect(() => {
    const scroll = panelScrollRef.current
    if (scroll !== null && panelRef.current !== null) {
      const panelRect = panelRef.current.getBoundingClientRect()
      const innerRight = panelRect.left + panelRef.current.clientLeft + panelRef.current.clientWidth
      const rightFrame = innerRight - scroll.getBoundingClientRect().right
      panelRef.current.style.setProperty('--dsh-texedit-panel-scrollbar-actual', `${Math.max(0, scroll.offsetWidth - scroll.clientWidth + rightFrame)}px`)
    }
  }, [visibleAnnotationEntries.length])
  const fillTitle = selectedAnnotations.length > 0
    ? t('sendToAiHint')
    : selectableAnnotations.length > 0
      ? t('aiPromptNoSelection')
      : annotations.some(annotation => annotation.reviewId) ? t('aiPromptReviewPending') : t('aiPromptNoPending')
  const directSendTitle = selectedAnnotations.length === 0
    ? fillTitle
    : canSendToAiDirect
      ? t('sendToAiDirectHint')
      : t(composerOccupied ? 'sendToAiDirectBlocked' : 'sendToAiDirectBusy')
  const clampOverlayInset = (parent, panel) => Math.max(0, Math.min(
    Math.max(0, overlayInsetLeft),
    Math.max(0, parent.clientWidth - Math.max(0, overlayInsetRight) - panel.offsetWidth - PANEL_MARGIN * 2),
  ))
  const panelStyle = overlay ? {
    left: `${PANEL_MARGIN + panelInset + panelPosition.x * panelBounds.x}px`,
    top: `${PANEL_MARGIN + panelPosition.y * panelBounds.y}px`,
    ...(panelSize ? { width: `${panelSize.width}px`, height: `${panelSize.height}px` } : {}),
    // Stop the bottom-right resize handle at the workspace edge so the
    // top-left corner never has to move to keep the panel in bounds.
    ...(panelSize ? {
      maxWidth: `${panelSize.width + panelBounds.x}px`,
      maxHeight: `${panelSize.height + panelBounds.y}px`,
    } : {}),
  } : undefined
  useEffect(() => {
    if (revealTarget === null) return undefined
    const card = cardRefs.current.get(revealTarget.id)
    if (card === undefined) return undefined
    const frame = requestAnimationFrame(() => {
      scrollCardToView(revealTarget.id)
      const input = card.querySelector('textarea')
      if (input instanceof HTMLTextAreaElement) input.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [revealTarget, scrollCardToView])
  useEffect(() => {
    if (revealTarget === null) return undefined
    setRevealFlash(revealTarget.id)
    const timer = window.setTimeout(() => {
      setRevealFlash(current => current === revealTarget.id ? null : current)
    }, 1000)
    const clear = () => setRevealFlash(null)
    document.addEventListener('pointerdown', clear, true)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', clear, true)
    }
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
        const measuredWidth = panel.offsetWidth
        const measuredHeight = panel.offsetHeight
        setPanelSize(previous => previous !== null
          && Math.round(previous.width) === Math.round(measuredWidth)
          && Math.round(previous.height) === Math.round(measuredHeight)
          ? previous
          : { width: Math.round(measuredWidth), height: Math.round(measuredHeight) })
      }
      const inset = clampOverlayInset(parent, panel)
      setPanelInset(previous => previous === inset ? previous : inset)
      const next = {
        x: Math.max(0, parent.clientWidth - inset - Math.max(0, overlayInsetRight) - panel.offsetWidth - PANEL_MARGIN * 2),
        y: Math.max(0, parent.clientHeight - panel.offsetHeight - PANEL_MARGIN * 2),
      }
      setPanelBounds(previous => previous.x === next.x && previous.y === next.y ? previous : next)
      if (!panelBoundsReadyRef.current) {
        // On the first pass the panel was rendered before its bounds were
        // known, at the top-left placeholder position. Keep the saved ratio;
        // the next render places it correctly before pointer interaction.
        panelBoundsReadyRef.current = true
        return
      }
      // Keep the visual top-left anchored while the native resize handle
      // changes the panel size. Positions stay ratio-based for persistence.
      const parentRect = parent.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      // `left`/`top` are relative to the parent's padding box; its border is
      // not part of those coordinates and must not accumulate on each resize.
      const currentLeft = panelRect.left - parentRect.left - parent.clientLeft
      const currentTop = panelRect.top - parentRect.top - parent.clientTop
      setPanelPosition(previous => {
        const left = Math.max(PANEL_MARGIN + inset, Math.min(currentLeft, PANEL_MARGIN + inset + next.x))
        const top = Math.max(PANEL_MARGIN, Math.min(currentTop, PANEL_MARGIN + next.y))
        const ratio = {
          x: next.x > 0 ? (left - PANEL_MARGIN - inset) / next.x : 0,
          y: next.y > 0 ? (top - PANEL_MARGIN) / next.y : 0,
        }
        if (Math.abs(ratio.x - previous.x) < 0.0005 && Math.abs(ratio.y - previous.y) < 0.0005) return previous
        return ratio
      })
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
  }, [overlay, overlayInsetLeft, overlayInsetRight])
  useEffect(() => {
    if (!overlay || panelSize === null) return
    try { window.localStorage.setItem(PANEL_SIZE_KEY, JSON.stringify(panelSize)) } catch {}
  }, [overlay, panelSize])
  useEffect(() => {
    if (!overlay) return
    try { window.localStorage.setItem(PANEL_POSITION_KEY, JSON.stringify(panelPosition)) } catch {}
  }, [overlay, panelPosition])
  const beginPanelDrag = (event) => {
    if (!overlay || event.button !== 0) return
    const panel = panelRef.current
    const parent = panel?.parentElement
    if (!panel || !parent) return
    if (event.target instanceof Element && event.target.closest('button, input, textarea, select, a')) return
    const panelRect = panel.getBoundingClientRect()
    const parentRect = parent.getBoundingClientRect()
    const inset = clampOverlayInset(parent, panel)
    const maxX = Math.max(0, parent.clientWidth - inset - Math.max(0, overlayInsetRight) - panel.offsetWidth - PANEL_MARGIN * 2)
    const maxY = Math.max(0, parent.clientHeight - panel.offsetHeight - PANEL_MARGIN * 2)
    panelDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: panelRect.left - parentRect.left - parent.clientLeft,
      startTop: panelRect.top - parentRect.top - parent.clientTop,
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
  const beginPanelResize = (event, direction) => {
    if (!overlay || event.button !== 0) return
    const panel = panelRef.current
    const parent = panel?.parentElement
    if (!panel || !parent) return
    event.preventDefault()
    event.stopPropagation()
    const panelRect = panel.getBoundingClientRect()
    const parentRect = parent.getBoundingClientRect()
    const inset = clampOverlayInset(parent, panel)
    const rightInset = Math.max(0, overlayInsetRight)
    panelResizeRef.current = {
      pointerId: event.pointerId,
      direction,
      parent,
      inset,
      rightInset,
      startX: event.clientX,
      startY: event.clientY,
      left: panelRect.left - parentRect.left - parent.clientLeft,
      top: panelRect.top - parentRect.top - parent.clientTop,
      width: panelRect.width,
      height: panelRect.height,
      leftMin: PANEL_MARGIN + inset,
      rightMax: parent.clientWidth - PANEL_MARGIN - rightInset,
      topMin: PANEL_MARGIN,
      bottomMax: parent.clientHeight - PANEL_MARGIN,
      moved: false,
      size: panelSize ?? { width: Math.round(panelRect.width), height: Math.round(panelRect.height) },
      ratio: panelPosition,
    }
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
  }
  const movePanelResize = (event) => {
    const resize = panelResizeRef.current
    if (resize === null || resize.pointerId !== event.pointerId) return
    const { left, top, width, height } = resizePanelRect({
      direction: resize.direction,
      dx: event.clientX - resize.startX,
      dy: event.clientY - resize.startY,
      left: resize.left,
      top: resize.top,
      width: resize.width,
      height: resize.height,
      leftMin: resize.leftMin,
      rightMax: resize.rightMax,
      topMin: resize.topMin,
      bottomMax: resize.bottomMax,
      minWidth: PANEL_MIN_WIDTH,
      minHeight: PANEL_MIN_HEIGHT,
    })
    const { maxX, maxY, ratio } = panelResizeTravel({
      left,
      top,
      width,
      height,
      parentWidth: resize.parent.clientWidth,
      parentHeight: resize.parent.clientHeight,
      inset: resize.inset,
      rightInset: resize.rightInset,
      margin: PANEL_MARGIN,
    })
    resize.moved = true
    resize.size = { width, height }
    resize.ratio = ratio
    setPanelSize(previous => previous !== null && previous.width === width && previous.height === height ? previous : { width, height })
    // Update the available travel in the same render as the new size; otherwise
    // the ratio would briefly be applied against stale bounds and shift the
    // edge opposite the one being dragged.
    setPanelBounds(previous => previous.x === maxX && previous.y === maxY ? previous : { x: maxX, y: maxY })
    setPanelPosition(previous => previous.x === ratio.x && previous.y === ratio.y ? previous : ratio)
  }
  const endPanelResize = (event) => {
    const resize = panelResizeRef.current
    if (resize === null || resize.pointerId !== event.pointerId) return
    panelResizeRef.current = null
    try { event.currentTarget.releasePointerCapture(event.pointerId) } catch {}
    if (!resize.moved) return
    try {
      window.localStorage.setItem(PANEL_SIZE_KEY, JSON.stringify(resize.size))
      window.localStorage.setItem(PANEL_POSITION_KEY, JSON.stringify(resize.ratio))
    } catch {}
  }
  const sourceThemeId = sourceTheme?.id ?? 'default'
  const activateAnnotationCard = (annotation) => {
    onActive(annotation.id)
    onFocusAnnotation?.(annotation)
    scrollCardToView(annotation.id)
  }
  return (
    <aside ref={panelRef} className={`dsh-texedit-panel${overlay ? ' dsh-texedit-panel-overlay' : ''}`}
      style={{ ...panelStyle, ...themeStyle(sourceTheme) }} data-source-theme={sourceThemeId}
      data-source-active={overlay && sourceActive ? 'true' : undefined}
      aria-label={t('annotations')}>
      <div className="dsh-texedit-panel-clip">
      <div ref={panelHeaderRef} className="dsh-texedit-panel-sticky">
        <div className="dsh-texedit-panel-head"
          onPointerDown={beginPanelDrag} onPointerMove={movePanelDrag}
          onPointerUp={endPanelDrag} onPointerCancel={endPanelDrag}>
          <div className="dsh-texedit-panel-actions">
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-primary dsh-texedit-ai-btn"
              disabled={selectedAnnotations.length === 0} data-texedit-tip={fillTitle}
              aria-label={t('sendToAiAria')} onClick={onSendToAi}>{t('sendToAi')}</button>
             <button type="button" className="dsh-texedit-btn dsh-texedit-ai-btn dsh-texedit-ai-btn-secondary"
               disabled={selectedAnnotations.length === 0 || !canSendToAiDirect}
              data-texedit-tip={directSendTitle} aria-label={t('sendToAiDirectAria')}
              aria-keyshortcuts="Control+Shift+Enter"
              onClick={onSendToAiDirect}>{t('sendToAiDirect')}</button>
            {canUndoDelete && (
              <button type="button" className="dsh-texedit-btn" data-texedit-tip={t('undoDeleteHint')}
                onClick={onUndoDelete}>{t('undoDelete')}</button>
            )}
          </div>
          <div className="dsh-texedit-panel-tools">
            <button type="button" className="dsh-texedit-resolved-toggle" aria-pressed={highlightsVisible}
              aria-label={highlightsVisible ? t('hideHighlights') : t('showHighlights')}
              data-texedit-tip={t('highlightsHint')} onClick={onToggleHighlights}>
               <svg className="dsh-texedit-tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M1.8 8s2.4-4.1 6.2-4.1S14.2 8 14.2 8s-2.4 4.1-6.2 4.1S1.8 8 1.8 8Z" />
                <circle cx="8" cy="8" r="1.7" />
                {!highlightsVisible && <path d="M2.5 2.5 13.5 13.5" />}
              </svg>
            </button>
            {resolvedCount > 0 && (
              <button type="button" className="dsh-texedit-resolved-toggle" aria-pressed={showResolved}
                aria-label={showResolved ? t('hideResolved') : t('showResolved')}
                data-texedit-tip={showResolved ? t('hideResolved') : t('showResolved')} onClick={onToggleResolved}>
                 <svg className="dsh-texedit-tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                  strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="8" cy="8" r="5.6" />
                  <path d="m5.3 8.2 1.8 1.8 3.5-4" />
                  {!showResolved && <path d="M2.7 2.7 13.3 13.3" />}
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
      <div ref={panelScrollRef} className="dsh-texedit-panel-scroll">
      {storageFailed && <div className="dsh-texedit-warning" role="alert">{t('storageFailed')}</div>}
      {toast.length > 0 && <div className="dsh-texedit-toast" role="status">{toast}</div>}
      {visibleAnnotationEntries.length === 0 && (
        <p className="dsh-texedit-empty">{annotations.length === 0 ? t('emptyAnnotations') : t('emptyPendingAnnotations')}</p>
      )}
      {visibleAnnotationEntries.map(({ annotation, index }) => (
        <div className="dsh-texedit-card" key={annotation.id}
          ref={(node) => {
            if (node === null) cardRefs.current.delete(annotation.id)
            else cardRefs.current.set(annotation.id, node)
          }}
          data-active={activeAnnotation === annotation.id ? 'true' : undefined}
          data-reveal-flash={revealFlash === annotation.id ? 'true' : undefined}
          data-status={annotation.status ?? 'open'}
          data-kind={annotation.kind}
          aria-current={activeAnnotation === annotation.id ? 'true' : undefined}
          onClick={(event) => {
            if (event.target instanceof Element
              && event.target.closest('button, a, label, summary, input, textarea, select, [contenteditable="true"]')) return
            activateAnnotationCard(annotation)
          }}>
          <div className="dsh-texedit-card-head">
            {annotation.status !== 'resolved' && !annotation.reviewId && (
              <input type="checkbox" className="dsh-texedit-ai-select"
                checked={!excludedAiIds.has(annotation.id)}
                aria-label={t('aiSelectAnnotation', { number: index + 1 })}
                data-texedit-tip={t('aiSelectAnnotation', { number: index + 1 })}
                onChange={() => onToggleAiSelection(annotation.id)} />
            )}
            <button type="button" className="dsh-texedit-card-title"
              aria-label={`${String(index + 1).padStart(2, '0')} · ${t('annotationCardKind')} · ${annotationLocationLabel(annotation, labels, t)}`}
              onClick={() => activateAnnotationCard(annotation)}>
              <span className="dsh-texedit-card-number"
                data-texedit-tip={annotationLocationLabel(annotation, labels, t)}>{String(index + 1).padStart(2, '0')}</span>
            </button>
            <div className="dsh-texedit-card-head-right">
              {annotation.status === 'working' || annotation.status === 'review' ? (
                <span className="dsh-texedit-card-status" data-status={annotation.status}
                  data-texedit-tip={t('annotationAiStateHint')}>
                  {annotation.status === 'working' ? t('annotationStatusWorking') : t('annotationStatusReview')}
                </span>
              ) : (
                <button type="button" className="dsh-texedit-card-status"
                  data-status={annotation.status ?? 'open'}
                  data-texedit-tip={annotation.status === 'resolved' ? t('annotationReopen') : t('annotationResolve')}
                  aria-label={t('annotationStatusToggleAria', {
                    number: index + 1,
                    status: annotation.status === 'resolved'
                      ? t('annotationStatusResolved')
                      : t('annotationStatusOpen'),
                  })}
                  onClick={() => onStatus(annotation.id, annotation.status === 'resolved' ? 'open' : 'resolved')}>
                  {annotation.status === 'resolved'
                    ? t('annotationStatusResolved')
                    : t('annotationStatusOpen')}
                </button>
              )}
              {!annotation.reviewId && (
                <AnnotationCardMenu
                  label={t('annotationMoreActions', { number: index + 1 })}
                  deleteLabel={t('delete')}
                  deleteTitle={t('deleteAnnotationNumbered', { number: index + 1 })}
                  onDelete={() => onDelete(annotation.id)} />
              )}
            </div>
          </div>
          {(annotation.source || annotation.quote.length > 0 || annotation.source?.anchorState === 'stale') && (
            <ScrollFade className="dsh-texedit-source-content" role="group" aria-label={t('sourceContentLabel')}
              header={<div className="dsh-texedit-agent-label">{t('sourceContentLabel')}</div>}>
              {annotation.quote.length > 0 && (
                <blockquote className="dsh-texedit-quote">{annotation.quote}</blockquote>
              )}
              {annotation.source?.anchorState === 'stale' && (
                <div className="dsh-texedit-anchor-warning">{t('texAnchorStale')}</div>
              )}
            </ScrollFade>
          )}
          {(!annotation.reviewId || annotation.comment.length > 0) && (
            <ScrollFade className={`dsh-texedit-annotation-comment${annotation.reviewId ? '' : ' dsh-texedit-annotation-comment-input'}`}
              role="group" aria-label={t('annotationCommentLabel')}
              data-empty={!annotation.reviewId && annotation.comment.length === 0 ? 'true' : undefined}
              overlay={!annotation.reviewId && annotation.comment.length === 0
                ? <span className="dsh-texedit-comment-hint" aria-hidden="true">{t('commentMultilineHint')}</span>
                : undefined}
              header={<div className="dsh-texedit-agent-label">{t('annotationCommentLabel')}</div>}>
              {annotation.reviewId ? (
                <div>{annotation.comment}</div>
              ) : (
                <textarea className="dsh-texedit-comment" rows={3} value={annotation.comment}
                  aria-label={t('commentNumbered', { number: index + 1 })} placeholder={t('commentPlaceholder')}
                  onChange={event => onUpdate(annotation.id, event.target.value)} />
              )}
            </ScrollFade>
          )}
          {annotation.agentReply && (
            <ScrollFade className="dsh-texedit-agent-reply" role="group" aria-label={t('agentReplyLabel')}
              header={<div className="dsh-texedit-agent-label">{t('agentReplyLabel')}</div>}>
              <div>{annotation.agentReply}</div>
            </ScrollFade>
          )}
          {annotation.reviewNote && (
            <ScrollFade className="dsh-texedit-agent-reply dsh-texedit-review-note"
              role="group" aria-label={t('reviewNoteLabel')}
              header={<div className="dsh-texedit-agent-label">{t('reviewNoteLabel')}</div>}>
              <div>{annotation.reviewNote}</div>
            </ScrollFade>
          )}
          {annotation.reviewId && annotation.status === 'review' && (
            <ReviewBox annotation={annotation} projectDir={projectDir} t={t}
              busy={reviewBusyId === annotation.id} onDecision={onReviewDecision} />
          )}
        </div>
      ))}
      </div>
      </div>
      {overlay && ['n', 'ne', 'e', 's', 'sw', 'w', 'nw'].map(direction => (
        <div key={direction} className="dsh-texedit-panel-resize" data-dir={direction}
          aria-hidden="true" onPointerDown={event => beginPanelResize(event, direction)}
          onPointerMove={movePanelResize} onPointerUp={endPanelResize}
          onPointerCancel={endPanelResize} onLostPointerCapture={endPanelResize} />
      ))}
      {overlay && ['bottom', 'right', 'inner'].map(part => (
        <div key={`se-${part}`} className={`dsh-texedit-panel-resize dsh-texedit-panel-resize-se-${part}`}
          data-dir="se" aria-hidden="true" onPointerDown={event => beginPanelResize(event, 'se')}
          onPointerMove={movePanelResize} onPointerUp={endPanelResize}
          onPointerCancel={endPanelResize} onLostPointerCapture={endPanelResize} />
      ))}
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

/**
 * Annotation, draft and SyncTeX marks live in one transparent layer above the
 * PDF.js pages. PDFViewer owns the page DOM; this plugin only positions marks
 * using the same page geometry it uses for navigation and reading anchors.
 */
function PdfAnnotationOverlay({
  layout, annotations, showMarks, pending, sourcePulse, activeAnnotation, onOpenAnnotation, t,
}) {
  const visiblePages = new Set()
  if (showMarks) for (const annotation of annotations) visiblePages.add(annotation.page)
  if (pending !== null) visiblePages.add(pending.page)
  if (sourcePulse !== null) visiblePages.add(sourcePulse.page)
  return (
    <div className="dsh-texview-overlay" style={{ width: layout.contentWidth, height: layout.totalHeight }}>
      {[...visiblePages].sort((left, right) => left - right).map(page => {
        const index = page - 1
        if (index < 0 || index >= layout.offsets.length) return null
        const width = layout.widths[index]
        const height = layout.heights[index]
        const marks = showMarks ? annotations.filter(annotation => annotation.page === page) : []
        const pagePending = pending !== null && pending.page === page ? pending : null
        const pagePulse = sourcePulse !== null && sourcePulse.page === page ? sourcePulse : null
        if (marks.length === 0 && pagePending === null && pagePulse === null) return null
        return (
          <div key={page} className="dsh-texview-mark-page"
            style={{
              left: (layout.contentWidth - width) / 2,
              top: layout.offsets[index],
              width,
              height,
            }}>
            {marks.map(mark => mark.rects.map((rect, rectIndex) => (
              <React.Fragment key={`${mark.id}-${rectIndex}`}>
                <div
                  className={`dsh-texedit-mark ${mark.kind === 'text' ? 'dsh-texedit-mark-text' : 'dsh-texedit-mark-region'}`}
                  data-texview-mark={mark.id}
                  data-active={activeAnnotation === mark.id ? 'true' : undefined}
                  style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
                />
                {rectIndex === 0 && (
                  <button type="button" className="dsh-texedit-pin"
                    aria-label={t('openAnnotationPin', { number: mark.number })}
                    data-texedit-tip={t('openAnnotationPin', { number: mark.number })}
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
            {pagePending !== null && pagePending.rects.map((rect, index) => (
              <div
                key={`pending-${index}`}
                className={`dsh-texedit-mark ${pagePending.kind === 'text' ? 'dsh-texedit-mark-text' : 'dsh-texedit-mark-region'}`}
                data-draft="true"
                style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
              />
            ))}
            {pagePulse !== null && (
              <div className="dsh-texedit-source-pulse" aria-hidden="true"
                style={{ left: `${pagePulse.x}%`, top: `${pagePulse.y}%`, width: `${pagePulse.w}%`, height: `${pagePulse.h}%` }} />
            )}
          </div>
        )
      })}
    </div>
  )
}
