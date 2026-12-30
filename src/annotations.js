/** Review annotations: validation, local persistence, and a portable Markdown report. */

export const STORAGE_PREFIX = 'dsh-tex-edit:v1:'
const LEGACY_STORAGE_PREFIX = 'dsh-pdf-edit:v1:'
export const ANNOTATION_STATUSES = ['open', 'working', 'review', 'resolved']

export function storageKeyFor(resourceAddress) {
  return `${STORAGE_PREFIX}${resourceAddress}`
}

export function createAnnotationId() {
  return `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function cleanRect(rect) {
  if (rect === null || typeof rect !== 'object') return null
  const x = Number(rect.x)
  const y = Number(rect.y)
  const w = Number(rect.w)
  const h = Number(rect.h)
  if (![x, y, w, h].every(Number.isFinite)) return null
  if (w <= 0 || h <= 0) return null
  return {
    x: Math.max(0, Math.min(100, x)),
    y: Math.max(0, Math.min(100, y)),
    w: Math.max(0, Math.min(100 - Math.max(0, x), w)),
    h: Math.max(0, Math.min(100 - Math.max(0, y), h)),
  }
}

function cleanAnnotation(value, totalPages) {
  if (value === null || typeof value !== 'object') return null
  if (typeof value.id !== 'string' || !Number.isInteger(value.page)) return null
  if (value.page < 1) return null
  if (value.kind !== 'text' && value.kind !== 'region') return null
  if (!Array.isArray(value.rects)) return null
  const rects = value.rects.map(cleanRect).filter(Boolean)
  if (rects.length === 0) return null
  const comment = typeof value.comment === 'string' ? value.comment : ''
  const quote = typeof value.quote === 'string' ? value.quote : ''
  const textContext = value.textContext !== null && typeof value.textContext === 'object'
    ? {
        before: typeof value.textContext.before === 'string' ? value.textContext.before.slice(-64) : '',
        after: typeof value.textContext.after === 'string' ? value.textContext.after.slice(0, 64) : '',
      }
    : null
  let source = null
  if (value.source !== null && typeof value.source === 'object'
    && typeof value.source.file === 'string' && value.source.file.length > 0 && value.source.file.length < 1024
    && Number.isInteger(value.source.line) && value.source.line > 0) {
    const endLine = Number.isInteger(value.source.endLine) ? Math.max(value.source.line, value.source.endLine) : value.source.line
    let anchor = null
    if (value.source.anchor !== null && typeof value.source.anchor === 'object' && typeof value.source.anchor.text === 'string') {
      const compact = list => Array.isArray(list) ? list.filter(line => typeof line === 'string').slice(0, 3).map(line => line.slice(0, 2000)) : []
      anchor = { text: value.source.anchor.text.slice(0, 20000), before: compact(value.source.anchor.before), after: compact(value.source.anchor.after) }
    }
    source = {
      file: value.source.file.replace(/\\/g, '/'), line: value.source.line, endLine,
      ...(anchor ? { anchor, anchorState: ['ok', 'moved', 'stale'].includes(value.source.anchorState) ? value.source.anchorState : 'ok' } : {}),
    }
  }
  // A compile can reduce the page count before annotation projection has a
  // chance to move a later annotation to its new page. Keep source-backed
  // annotations until projection can update or explicitly mark them stale.
  if (source === null && value.page > totalPages) return null
  const status = ANNOTATION_STATUSES.includes(value.status) ? value.status : 'open'
  const agentReply = typeof value.agentReply === 'string' ? value.agentReply : ''
  const reviewId = typeof value.reviewId === 'string' && /^review-[a-z0-9-]+$/.test(value.reviewId) ? value.reviewId : null
  const reviewDecision = ['editing', 'pending', 'accepted', 'rejected', 'adjust'].includes(value.reviewDecision) ? value.reviewDecision : null
  const reviewNote = typeof value.reviewNote === 'string' ? value.reviewNote : ''
  const changes = Array.isArray(value.changes) ? value.changes.filter(item => item !== null && typeof item === 'object').slice(0, 20).map(item => ({
    file: typeof item.file === 'string' ? item.file : '',
    line: Number.isInteger(item.line) ? item.line : undefined,
    endLine: Number.isInteger(item.endLine) ? item.endLine : undefined,
    summary: typeof item.summary === 'string' ? item.summary : '',
  })).filter(item => item.file.length > 0 && item.summary.length > 0) : []
  return {
    id: value.id,
    page: value.page,
    kind: value.kind,
    rects,
    quote,
    ...(textContext !== null && (textContext.before.length > 0 || textContext.after.length > 0)
      ? { textContext }
      : {}),
    source,
    comment,
    status,
    ...(agentReply.length > 0 ? { agentReply } : {}),
    ...(changes.length > 0 ? { changes } : {}),
    ...(reviewId ? { reviewId } : {}),
    ...(reviewDecision ? { reviewDecision } : {}),
    ...(reviewNote.length > 0 ? { reviewNote } : {}),
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date(0).toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date(0).toISOString(),
  }
}

function sortAnnotations(list) {
  return [...list].sort((left, right) =>
    left.page - right.page
    || left.createdAt.localeCompare(right.createdAt)
    || left.id.localeCompare(right.id))
}

export function loadAnnotations(key, totalPages) {
  try {
    let raw = window.localStorage.getItem(key)
    if (raw === null && key.startsWith(STORAGE_PREFIX)) {
      raw = window.localStorage.getItem(`${LEGACY_STORAGE_PREFIX}${key.slice(STORAGE_PREFIX.length)}`)
    }
    if (raw === null) return []
    const parsed = JSON.parse(raw)
    const source = Array.isArray(parsed) ? parsed : parsed?.annotations
    if (!Array.isArray(source)) return []
    return normalizeAnnotationList(source, totalPages)
  } catch {
    return []
  }
}

export function normalizeAnnotationList(values, totalPages) {
  if (!Array.isArray(values)) return []
  const seen = new Set()
  const cleaned = []
  for (const value of values) {
    const annotation = cleanAnnotation(value, totalPages)
    if (annotation === null || seen.has(annotation.id)) continue
    seen.add(annotation.id)
    cleaned.push(annotation)
  }
  return sortAnnotations(cleaned)
}

export function saveAnnotations(key, annotations) {
  try {
    if (annotations.length === 0) {
      window.localStorage.removeItem(key)
      return true
    }
    window.localStorage.setItem(key, JSON.stringify({ version: 1, annotations }))
    if (key.startsWith(STORAGE_PREFIX)) {
      window.localStorage.removeItem(`${LEGACY_STORAGE_PREFIX}${key.slice(STORAGE_PREFIX.length)}`)
    }
    return true
  } catch {
    return false
  }
}

export function sortAnnotationList(list) {
  return sortAnnotations(list)
}

/**
 * Turn review annotations into an actionable instruction for the assistant.
 * The text is put in the composer for the user to review and send; nothing is
 * submitted automatically.
 */
export function buildAgentPrompt(annotations) {
  const pending = sortAnnotations(annotations).filter(annotation => annotation.status !== 'resolved')
  if (pending.length === 0) return ''
  const ids = pending.map(annotation => annotation.id).join('、')
  return `请处理 dsh-tex-edit 的 PDF 批注：${ids}。\n先用 tex_edit_annotations 读取这些批注和 reviewChanges；只处理这些批注，并按当前审阅设置回报。\n`
}

export async function copyPlainText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {}
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.left = '-10000px'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  } catch {
    return false
  }
}
