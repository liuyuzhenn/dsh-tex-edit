/** Re-project text annotation highlights after the PDF has been rebuilt. */
import { bridgePost } from './texBridge.js'

const MAX_SOURCE_LINES = 200
const FORWARD_CONCURRENCY = 4
const BOX_TOLERANCE = 0.05
const CONTEXT_LIMIT = 64
const DEFAULT_TEXT_FONT_SIZE = 30

const textAscentCache = new Map()
const isWindowsFirefox = typeof navigator !== 'undefined'
  && /Firefox/i.test(navigator.userAgent)
  && /Windows/i.test(navigator.platform || navigator.userAgent)
const textFontFamilyMap = new Map([
  ['sans-serif', `${isWindowsFirefox ? 'Calibri, ' : ''}sans-serif`],
  ['monospace', `${isWindowsFirefox ? 'Lucida Console, ' : ''}monospace`],
])

/**
 * PDF.js places text-layer spans with the browser's font ascent, not with the
 * PDF font's full em box. Mirror that calculation here so projected highlight
 * rectangles use the same top edge as the text they cover.
 */
function textAscentRatio(style) {
  const family = textFontFamilyMap.get(style?.fontFamily) ?? style?.fontFamily ?? 'sans-serif'
  if (textAscentCache.has(family)) return textAscentCache.get(family)
  let ratio = 0.8
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')
      if (context !== null) {
        context.canvas.width = context.canvas.height = DEFAULT_TEXT_FONT_SIZE
        context.font = `${DEFAULT_TEXT_FONT_SIZE}px ${family}`
        const metrics = context.measureText('')
        const ascent = metrics.fontBoundingBoxAscent
        const descent = Math.abs(metrics.fontBoundingBoxDescent ?? 0)
        if (ascent > 0) {
          ratio = ascent / (ascent + descent)
          textAscentCache.set(family, ratio)
          return ratio
        }
      }
    } catch {}
  }
  if (style?.ascent) ratio = style.ascent
  else if (style?.descent) ratio = 1 + style.descent
  return ratio
}

function roundedRect(rect) {
  const round = value => Math.round(value * 1000) / 1000
  return { x: round(rect.x), y: round(rect.y), w: round(rect.w), h: round(rect.h) }
}

function projectFilePath(projectDir, file) {
  const raw = String(file).replace(/\\/g, '/')
  if (/^[A-Za-z]:\//.test(raw) || raw.startsWith('/')) return raw
  return `${String(projectDir).replace(/\\/g, '/').replace(/\/+$/, '')}/${raw.replace(/^\.\/+/, '')}`
}

function validForwardBox(box) {
  return box !== null && typeof box === 'object'
    && Number.isFinite(box.page) && box.page >= 1
    && Number.isFinite(box.x) && Number.isFinite(box.y)
    && Number.isFinite(box.width) && Number.isFinite(box.height)
    && box.width > 0 && box.height > 0
}

function annotationLineRange(source) {
  if (source === null || source === undefined || typeof source.file !== 'string'
    || !Number.isInteger(source.line) || source.line < 1) return null
  const start = source.line
  const end = Number.isInteger(source.endLine) ? Math.max(start, source.endLine) : start
  if (end - start + 1 > MAX_SOURCE_LINES) return null
  return { start, end }
}

/** Stable key for the source range a highlight projection was computed from. */
export function annotationSourceKey(source) {
  const range = annotationLineRange(source)
  return range === null ? null : `${source.file}|${range.start}|${range.end}`
}

function sameRects(left, right) {
  return Array.isArray(left) && Array.isArray(right) && left.length === right.length
    && left.every((rect, index) => rect.x === right[index].x && rect.y === right[index].y
      && rect.w === right[index].w && rect.h === right[index].h)
}

function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, '')
}

function contextForMatch(index, at, length) {
  return {
    before: index.text.slice(Math.max(0, at - CONTEXT_LIMIT), at),
    after: index.text.slice(at + length, at + length + CONTEXT_LIMIT),
  }
}

function contextMatchesExactly(index, at, length, textContext) {
  if (textContext === null || textContext === undefined || typeof textContext !== 'object') return false
  const before = normalizeText(textContext.before)
  const after = normalizeText(textContext.after)
  if (before.length === 0 && after.length === 0) return false
  if (before.length > 0) {
    if (at < before.length) return false
    if (index.text.slice(at - before.length, at) !== before) return false
  }
  if (after.length > 0) {
    if (index.text.slice(at + length, at + length + after.length) !== after) return false
  }
  return true
}

export function buildPageTextIndex(items, pageWidth, pageHeight, styles = {}) {
  const chars = []
  const itemInfo = []
  for (const item of items) {
    if (item === null || typeof item !== 'object' || typeof item.str !== 'string' || item.str.length === 0) continue
    const transform = item.transform
    if (!Array.isArray(transform) || transform.length < 6) continue
    const [a, b, c, d, e, f] = transform
    if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01) continue
    const height = Math.abs(d)
    if (!(height > 0) || !(item.width > 0)) continue
    const style = styles?.[item.fontName]
    const ascentHeight = height * textAscentRatio(style)
    const index = itemInfo.length
    itemInfo.push({
      str: item.str,
      x: e / pageWidth * 100,
      // PDF.js positions the text span at the baseline minus its ascent.
      // Starting the highlight a full font height above the baseline makes it
      // sit above the selected text by the font's descent.
      y: (pageHeight - (f + ascentHeight)) / pageHeight * 100,
      w: item.width / pageWidth * 100,
      h: height / pageHeight * 100,
    })
    for (let offset = 0; offset < item.str.length; offset++) {
      const ch = item.str[offset]
      if (/\s/.test(ch)) continue
      chars.push({ ch, item: index, offset })
    }
  }
  return { text: chars.map(entry => entry.ch).join(''), chars, itemInfo }
}

async function loadPageTextIndex(pdfDocument, pageNumber, cache) {
  if (!cache.has(pageNumber)) {
    cache.set(pageNumber, (async () => {
      try {
        const page = await pdfDocument.getPage(pageNumber)
        const viewport = page.getViewport({ scale: 1 })
        const content = await page.getTextContent()
        return buildPageTextIndex(content.items, viewport.width, viewport.height, content.styles)
      } catch {
        return null
      }
    })())
  }
  return cache.get(pageNumber)
}

function quoteRectsForMatch(index, at, length) {
  const runs = []
  let run = null
  for (let position = at; position < at + length; position++) {
    const entry = index.chars[position]
    if (run !== null && run.item === entry.item && run.end === entry.offset) {
      run.end = entry.offset + 1
      continue
    }
    if (run !== null) runs.push(run)
    run = { item: entry.item, start: entry.offset, end: entry.offset + 1 }
  }
  if (run !== null) runs.push(run)
  const rects = []
  for (const part of runs) {
    const item = index.itemInfo[part.item]
    if (item === undefined || item.str.length === 0) continue
    const rect = roundedRect({
      x: item.x + item.w * (part.start / item.str.length),
      y: item.y,
      w: item.w * ((part.end - part.start) / item.str.length),
      h: item.h,
    })
    if (!(rect.w > 0) || !(rect.h > 0)) continue
    rects.push(rect)
  }
  // Merge the matching runs of one visual line into a single bar. Per-item
  // rectangles leave visible rounded gaps around inline maths and superscripts.
  return groupRectsByLine(rects).map(group => {
    const x = Math.min(...group.rects.map(rect => rect.x))
    const right = Math.max(...group.rects.map(rect => rect.x + rect.w))
    const y = Math.min(...group.rects.map(rect => rect.y))
    const bottom = Math.max(...group.rects.map(rect => rect.y + rect.h))
    return roundedRect({ x, y, w: right - x, h: bottom - y })
  }).sort((left, right) => left.y - right.y || left.x - right.x)
}

function quoteMatchPositions(index, wanted) {
  const positions = []
  let from = 0
  while (true) {
    const at = index.text.indexOf(wanted, from)
    if (at < 0) return positions
    positions.push(at)
    from = at + 1
  }
}

function rectsInsideBoxes(rects, boxes) {
  if (!Array.isArray(rects) || rects.length === 0) return false
  return rects.every(rect => {
    const cx = rect.x + rect.w / 2
    const cy = rect.y + rect.h / 2
    return boxes.some(box => cx >= box.x - BOX_TOLERANCE && cx <= box.x + box.w + BOX_TOLERANCE
      && cy >= box.y - BOX_TOLERANCE && cy <= box.y + box.h + BOX_TOLERANCE)
  })
}

function quoteCandidates(index, wanted, boxes) {
  const candidates = []
  for (const at of quoteMatchPositions(index, wanted)) {
    const rects = quoteRectsForMatch(index, at, wanted.length)
    if (rects.length === 0) continue
    candidates.push({ at, rects, inside: rectsInsideBoxes(rects, boxes) })
  }
  return candidates
}

/**
 * SyncTeX can report several overlapping boxes for one typeset line (for
 * example an enumerate item and its label). Keep one box per visual line so
 * translucent theme colours are not composited multiple times.
 */
function reduceOverlappingBoxes(rects) {
  const result = []
  for (const rect of rects) {
    let matched = -1
    for (let index = 0; index < result.length; index++) {
      const other = result[index]
      const overlapH = Math.min(other.y + other.h, rect.y + rect.h) - Math.max(other.y, rect.y)
      const overlapW = Math.min(other.x + other.w, rect.x + rect.w) - Math.max(other.x, rect.x)
      if (overlapH > Math.min(other.h, rect.h) * 0.5 && overlapW > 0) {
        matched = index
        break
      }
    }
    if (matched < 0) {
      result.push(rect)
      continue
    }
    const other = result[matched]
    const rectArea = rect.w * rect.h
    const otherArea = other.w * other.h
    if (rectArea > otherArea + 0.01 || (Math.abs(rectArea - otherArea) <= 0.01 && rect.x < other.x)) {
      result[matched] = rect
    }
  }
  return result
}

function overlapHeight(left, right) {
  return Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y)
}

/** Group rectangles into visual lines. */
function groupRectsByLine(rects) {
  const groups = []
  for (const rect of [...rects].sort((left, right) => left.y - right.y)) {
    const group = groups.find(item => item.rects.some(other =>
      overlapHeight(other, rect) > Math.min(other.h, rect.h) * 0.5))
    if (group === undefined) groups.push({ rects: [rect] })
    else group.rects.push(rect)
  }
  return groups
}

function boxRectsForPage(pageBoxes, size) {
  if (size === undefined || !(size.width > 0) || !(size.height > 0)) return null
  const widthPt = size.width * 0.75
  const heightPt = size.height * 0.75
  const rawRects = []
  const seen = new Set()
  for (const box of pageBoxes) {
    const x = Math.min(100, Math.max(0, box.x / widthPt * 100))
    // SyncTeX reports y at the text baseline; the highlight starts at the
    // top of the line box, one line height above it.
    const y = Math.min(100, Math.max(0, (box.y - box.height) / heightPt * 100))
    const rawW = box.width / widthPt * 100
    const rawH = box.height / heightPt * 100
    if (!(rawW > 0) || !(rawH > 0)) continue
    const rect = roundedRect({
      x, y,
      w: Math.min(100 - x, Math.max(0.5, rawW)),
      h: Math.min(100 - y, Math.max(0.5, rawH)),
    })
    if (!(rect.w > 0) || !(rect.h > 0)) continue
    const key = `${rect.x}:${rect.y}:${rect.w}:${rect.h}`
    if (seen.has(key)) continue
    seen.add(key)
    rawRects.push(rect)
  }
  return reduceOverlappingBoxes(rawRects.sort((left, right) => left.y - right.y || left.x - right.x))
}

/**
 * Compute new page/rects patches for text annotations. A highlight is updated
 * only when the occurrence is uniquely identifiable; otherwise the annotation
 * is marked stale instead of applying a best-effort guess.
 */
export async function projectAnnotationHighlights(project, annotations, sizes, pdfDocument = null) {
  const patches = new Map()
  if (project === null || project === undefined || annotations.length === 0 || sizes.length === 0) return patches
  const rootTex = project.rootTex
  const pdfPath = project.expectedPdf ?? project.pdfPath
  if (typeof rootTex !== 'string' || typeof pdfPath !== 'string') return patches

  const lineTasks = new Map()
  for (const annotation of annotations) {
    if (annotation?.kind !== 'text') continue
    const source = annotation.source
    if (source === null || source === undefined || source.anchorState === 'stale' || source.anchorState === 'missing') continue
    const range = annotationLineRange(source)
    if (range === null) continue
    const file = projectFilePath(project.projectDir, source.file)
    for (let line = range.start; line <= range.end; line++) {
      const key = `${file}\u0000${line}`
      if (!lineTasks.has(key)) lineTasks.set(key, { key, file, line })
    }
  }
  if (lineTasks.size === 0) return patches

  const boxesByLine = new Map()
  const textIndexCache = new Map()
  const entries = [...lineTasks.values()]
  let nextTask = 0
  const worker = async () => {
    while (nextTask < entries.length) {
      const entry = entries[nextTask++]
      try {
        const response = await bridgePost('/forward', {
          rootTex,
          file: entry.file,
          line: entry.line,
          column: 1,
          pdfPath,
          texVersion: project.config?.texVersion ?? 'auto',
        })
        boxesByLine.set(entry.key, Array.isArray(response?.boxes) ? response.boxes : [])
      } catch {
        boxesByLine.set(entry.key, [])
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(FORWARD_CONCURRENCY, entries.length) }, worker))

  for (const annotation of annotations) {
    if (annotation?.kind !== 'text') continue
    const source = annotation.source
    if (source === null || source === undefined || source.anchorState === 'stale' || source.anchorState === 'missing') continue
    const range = annotationLineRange(source)
    if (range === null) continue
    const file = projectFilePath(project.projectDir, source.file)
    const boxesByPage = new Map()
    for (let line = range.start; line <= range.end; line++) {
      for (const box of boxesByLine.get(`${file}\u0000${line}`) ?? []) {
        if (!validForwardBox(box)) continue
        const pageBoxes = boxesByPage.get(box.page)
        if (pageBoxes === undefined) boxesByPage.set(box.page, [box])
        else pageBoxes.push(box)
      }
    }
    const sourceKey = annotationSourceKey(source)
    const markStale = () => patches.set(annotation.id, { sourceKey, markStale: true })
    if (boxesByPage.size === 0 || pdfDocument === null || pdfDocument === undefined) {
      markStale()
      continue
    }
    const wanted = normalizeText(annotation.quote)
    if (wanted.length === 0) {
      markStale()
      continue
    }
    const lineRectsByPage = new Map()
    for (const [page, pageBoxes] of boxesByPage) {
      const lineRects = boxRectsForPage(pageBoxes, sizes[page - 1])
      if (lineRects === null || lineRects.length === 0) {
        lineRectsByPage.clear()
        break
      }
      lineRectsByPage.set(page, lineRects)
    }
    if (lineRectsByPage.size !== boxesByPage.size) {
      markStale()
      continue
    }
    const candidates = []
    const indexes = new Map()
    let searchable = true
    for (const [page, lineRects] of lineRectsByPage) {
      const index = await loadPageTextIndex(pdfDocument, page, textIndexCache)
      if (index === null) {
        searchable = false
        break
      }
      indexes.set(page, index)
      for (const candidate of quoteCandidates(index, wanted, lineRects)) {
        candidates.push({ ...candidate, page })
      }
    }
    if (!searchable) {
      markStale()
      continue
    }
    let chosen = null
    if (candidates.length === 1) {
      chosen = candidates[0]
    } else if (candidates.length > 1) {
      const inBoxes = candidates.filter(candidate => candidate.inside)
      if (inBoxes.length === 1) {
        chosen = inBoxes[0]
      } else if (inBoxes.length > 1) {
        const contextMatches = inBoxes.filter(candidate =>
          contextMatchesExactly(indexes.get(candidate.page), candidate.at, wanted.length, annotation.textContext))
        if (contextMatches.length === 1) chosen = contextMatches[0]
      }
    }
    if (chosen === null) {
      markStale()
      continue
    }
    patches.set(annotation.id, {
      page: chosen.page,
      rects: chosen.rects,
      sourceKey,
    })
  }
  return patches
}

/**
 * Capture a PDF-text fingerprint for annotations created before context
 * matching existed. Only use it when the existing highlight clearly identifies
 * one occurrence, so a previous mislocation is not frozen into the store.
 */
export async function captureAnnotationTextContexts(pdfDocument, annotations) {
  const contexts = new Map()
  if (pdfDocument === null || pdfDocument === undefined || annotations.length === 0) return contexts
  const cache = new Map()
  for (const annotation of annotations) {
    if (annotation?.kind !== 'text' || annotation.textContext
      || !Number.isInteger(annotation.page) || annotation.page < 1) continue
    const wanted = normalizeText(annotation.quote)
    if (wanted.length === 0) continue
    const index = await loadPageTextIndex(pdfDocument, annotation.page, cache)
    if (index === null || index.text.length < wanted.length) continue
    const matches = quoteMatchPositions(index, wanted)
    if (matches.length === 0) continue
    if (matches.length === 1) {
      contexts.set(annotation.id, contextForMatch(index, matches[0], wanted.length))
      continue
    }
    if (!Array.isArray(annotation.rects) || annotation.rects.length === 0) continue
    const covered = []
    for (const position of matches) {
      const rects = quoteRectsForMatch(index, position, wanted.length)
      if (rects.length > 0 && rectsInsideBoxes(rects, annotation.rects)) covered.push(position)
    }
    if (covered.length !== 1) continue
    contexts.set(annotation.id, contextForMatch(index, covered[0], wanted.length))
  }
  return contexts
}

/** Apply captured PDF context without touching newer annotation edits. */
export function applyAnnotationTextContexts(annotations, contexts) {
  if (!(contexts instanceof Map) || contexts.size === 0) return { annotations, changed: false }
  let changed = false
  const next = annotations.map(annotation => {
    if (annotation.textContext) return annotation
    const context = contexts.get(annotation.id)
    if (context === undefined) return annotation
    changed = true
    return { ...annotation, textContext: context }
  })
  return changed ? { annotations: next, changed: true } : { annotations, changed: false }
}

/** Apply projection patches without overwriting comments or other concurrent edits. */
export function applyAnnotationHighlights(annotations, patches) {
  if (!(patches instanceof Map) || patches.size === 0) return { annotations, changed: false }
  let changed = false
  const next = annotations.map(annotation => {
    const patch = patches.get(annotation.id)
    if (patch === undefined) return annotation
    if (annotationSourceKey(annotation.source) !== patch.sourceKey) return annotation
    if (patch.markStale === true) {
      if (annotation.source?.anchorState === 'stale') return annotation
      changed = true
      return {
        ...annotation,
        source: { ...annotation.source, anchorState: 'stale' },
        updatedAt: new Date().toISOString(),
      }
    }
    if (annotation.page === patch.page && sameRects(annotation.rects, patch.rects)) return annotation
    changed = true
    return {
      ...annotation,
      page: patch.page,
      rects: patch.rects,
      updatedAt: new Date().toISOString(),
    }
  })
  return changed ? { annotations: next, changed: true } : { annotations, changed: false }
}
