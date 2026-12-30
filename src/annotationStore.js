/** Host-side shared review store used by the bridge UI and by agent tools. */
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { makeSourceAnchor, relocateSourceAnchor } from './sourceAnchors.js'
import {
  beginReview, applyReviewAfter, deleteReview, ensureReviewStaged, finalizeReview, readReview,
} from './reviewStore.js'
import { reviewScopePaths } from './reviewDiff.js'

export const ANNOTATION_STATUSES = ['open', 'working', 'review', 'resolved']
const STORE_DIR = '.dsh-tex-edit'
const STORE_FILE = 'annotations.json'
const knownProjects = new Map()
let latestProjectDir = null

function within(root, target) {
  const relative = path.relative(root, target)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

export function rememberAnnotationProject(projectDir, pdfPath, rootTex) {
  const resolved = path.resolve(projectDir)
  knownProjects.delete(resolved)
  knownProjects.set(resolved, { pdfPath, rootTex })
  latestProjectDir = resolved
}

export function resolveAnnotationProject(projectDir) {
  if (typeof projectDir === 'string' && projectDir.trim().length > 0) return path.resolve(projectDir)
  return latestProjectDir
}

function storePath(projectDir) {
  return path.join(projectDir, STORE_DIR, STORE_FILE)
}

export async function reviewChangesEnabled(projectDir) {
  try {
    const config = JSON.parse(await fs.readFile(path.join(projectDir, '.dsh-tex-edit.json'), 'utf8'))
    return config?.reviewChanges !== false
  } catch { return true }
}

function clampLine(value, lines) {
  const number = Number(value)
  return Number.isInteger(number) ? Math.max(1, Math.min(lines, number)) : null
}

function withAnchor(projectDir, annotation) {
  if (annotation === null || typeof annotation !== 'object' || annotation.source === null || typeof annotation.source !== 'object') return annotation
  const source = annotation.source
  if (typeof source.file !== 'string' || typeof source.line !== 'number') return annotation
  let content
  try {
    const target = path.resolve(projectDir, source.file)
    if (!within(projectDir, target)) return { ...annotation, source: { ...source, anchorState: 'stale' } }
    content = fsSync.readFileSync(target, 'utf8')
  } catch {
    return { ...annotation, source: { ...source, anchorState: 'stale' } }
  }
  const lines = content.split(/\r?\n/)
  const line = clampLine(source.line, lines.length) ?? 1
  const endLine = clampLine(source.endLine ?? source.line, lines.length) ?? line
  const anchor = makeSourceAnchor(content, line, endLine)
  return { ...annotation, source: { ...source, line, endLine: Math.max(line, endLine), anchor, anchorState: 'ok' } }
}

async function ensureAnchors(projectDir, annotations) {
  let changed = false
  const result = annotations.map(annotation => {
    if (annotation?.source?.anchor && annotation?.source?.anchorState) return annotation
    const next = withAnchor(projectDir, annotation)
    if (next !== annotation) changed = true
    return next
  })
  return { annotations: result, changed }
}

export async function readProjectAnnotations(projectDir) {
  try {
    const stat = await fs.stat(storePath(projectDir))
    const parsed = JSON.parse(await fs.readFile(storePath(projectDir), 'utf8'))
    const list = Array.isArray(parsed) ? parsed : parsed?.annotations
    if (!Array.isArray(list)) return { exists: true, mtimeMs: stat.mtimeMs, annotations: [] }
    const checked = await ensureAnchors(projectDir, list)
    if (checked.changed) return writeProjectAnnotations(projectDir, checked.annotations)
    return { exists: true, mtimeMs: stat.mtimeMs, annotations: checked.annotations }
  } catch (error) {
    if (error?.code === 'ENOENT') return { exists: false, mtimeMs: null, annotations: [] }
    return { exists: true, mtimeMs: null, annotations: [], error: 'unreadable' }
  }
}

export async function writeProjectAnnotations(projectDir, annotations) {
  const dir = path.join(projectDir, STORE_DIR)
  await fs.mkdir(dir, { recursive: true })
  const target = path.join(dir, STORE_FILE)
  const temp = `${target}.tmp`
  await fs.writeFile(temp, `${JSON.stringify({ version: 1, annotations }, null, 2)}\n`, 'utf8')
  await fs.rename(temp, target)
  const stat = await fs.stat(target)
  return { exists: true, mtimeMs: stat.mtimeMs, annotations }
}

function cleanChanges(value) {
  if (!Array.isArray(value)) return undefined
  return value.filter(item => item !== null && typeof item === 'object')
    .slice(0, 20)
    .map(item => ({
      file: typeof item.file === 'string' ? item.file.slice(0, 500) : '',
      line: Number.isInteger(item.line) ? item.line : undefined,
      endLine: Number.isInteger(item.endLine) ? item.endLine : undefined,
      summary: typeof item.summary === 'string' ? item.summary.slice(0, 1000) : '',
    }))
    .filter(item => item.file.length > 0 && item.summary.length > 0)
}

export function annotationsForAgent(projectDir, annotations) {
  return annotations.map((annotation, index) => ({
    number: index + 1,
    id: annotation.id,
    status: annotation.status ?? 'open',
    page: annotation.page,
    kind: annotation.kind,
    comment: annotation.comment,
    quote: typeof annotation.quote === 'string' ? annotation.quote.slice(0, 500) : '',
    source: annotation.source
      ? {
          file: annotation.source.file, line: annotation.source.line, endLine: annotation.source.endLine,
          anchorState: annotation.source.anchorState ?? 'missing',
        }
      : null,
    agentReply: annotation.agentReply ?? '',
    changes: Array.isArray(annotation.changes) ? annotation.changes : [],
    reviewId: annotation.reviewId ?? null,
    reviewDecision: annotation.reviewDecision ?? null,
    reviewNote: annotation.reviewNote ?? '',
  }))
}

export async function updateProjectAnnotation(projectDir, id, patch) {
  const current = await readProjectAnnotations(projectDir)
  if (!current.exists) throw new Error('No shared annotations exist for this project')
  const index = current.annotations.findIndex(annotation => annotation?.id === id)
  if (index < 0) throw new Error(`Annotation ${id} was not found`)
  const previous = current.annotations[index]
  let next = { ...previous }
  const patchChanges = patch.changes !== undefined ? cleanChanges(patch.changes) : undefined
  if (patchChanges !== undefined) next.changes = patchChanges
  const reviewEnabled = await reviewChangesEnabled(projectDir)
  if (patch.status !== undefined) {
    const status = String(patch.status)
    if (!ANNOTATION_STATUSES.includes(status)) throw new Error(`Unsupported annotation status: ${status}`)
    if (status === 'resolved' && reviewEnabled) {
      throw new Error('Review is enabled: use status "review" after editing. Only the user can accept, reject or request adjustment.')
    }
    if (status === 'working' && reviewEnabled) {
      if (!next.reviewId || await readReview(projectDir, next.reviewId).then(() => false, () => true)) {
        next.reviewId = await beginReview(projectDir, id)
      }
      next.reviewDecision = 'editing'
      delete next.reviewNote
    }
    if (status === 'review' && reviewEnabled) {
      if (!next.reviewId) throw new Error('Start with status="working" before editing so a before-change snapshot can be captured.')
      const review = await finalizeReview(projectDir, next.reviewId, reviewScopePaths(next, projectDir))
      if (review === null) throw new Error('The before-change snapshot is missing; use status="working" and try again.')
      next.reviewDecision = 'pending'
    }
    if (status === 'resolved' && !reviewEnabled) {
      if (next.reviewId) await deleteReview(projectDir, next.reviewId)
      delete next.reviewId
      next.reviewDecision = 'accepted'
      delete next.reviewNote
    }
    next.status = status
  }
  if (patch.reply !== undefined) next.agentReply = String(patch.reply).trim().slice(0, 4000)
  next.updatedAt = new Date().toISOString()
  if (next.source?.anchor) {
    try {
      const target = path.resolve(projectDir, next.source.file)
      if (within(projectDir, target)) {
        const content = await fs.readFile(target, 'utf8')
        const located = relocateSourceAnchor(content, next.source)
        next.source = {
          ...next.source, line: located.line, endLine: located.endLine,
          anchorState: located.state,
          ...(located.anchor ? { anchor: located.anchor } : {}),
        }
      }
    } catch {}
  }
  current.annotations[index] = next
  await writeProjectAnnotations(projectDir, current.annotations)
  return { projectDir, annotation: next, number: index + 1, count: current.annotations.length }
}

export async function decideProjectReview(projectDir, id, decision, note) {
  const current = await readProjectAnnotations(projectDir)
  if (!current.exists) throw new Error('No shared annotations exist for this project')
  const index = current.annotations.findIndex(annotation => annotation?.id === id)
  if (index < 0) throw new Error(`Annotation ${id} was not found`)
  const annotation = { ...current.annotations[index] }
  if (!annotation.reviewId) throw new Error('This annotation has no pending AI change to review')
  const record = await readReview(projectDir, annotation.reviewId)
  if (decision === 'accept') {
    await applyReviewAfter(projectDir, record.id)
    annotation.status = 'resolved'
    annotation.reviewDecision = 'accepted'
    delete annotation.reviewId
    delete annotation.reviewNote
    await deleteReview(projectDir, record.id)
  } else if (decision === 'reject') {
    await ensureReviewStaged(projectDir, record.id)
    annotation.status = 'open'
    annotation.reviewDecision = 'rejected'
    // Rejecting discards the AI's proposal: do not leave the old reply or
    // rejected change summary attached to the reopened annotation.
    delete annotation.agentReply
    delete annotation.changes
    delete annotation.reviewId
    delete annotation.reviewNote
    await deleteReview(projectDir, record.id)
  } else if (decision === 'adjust') {
    const text = String(note ?? '').trim()
    if (text.length === 0) throw new Error('Describe what to adjust based on the current AI changes')
    annotation.status = 'working'
    annotation.reviewDecision = 'adjust'
    annotation.reviewNote = text.slice(0, 2000)
    delete annotation.reviewId
    await deleteReview(projectDir, record.id)
  } else {
    throw new Error(`Unsupported review decision: ${String(decision)}`)
  }
  annotation.updatedAt = new Date().toISOString()
  current.annotations[index] = annotation
  await writeProjectAnnotations(projectDir, current.annotations)
  return { projectDir, annotation, number: index + 1, count: current.annotations.length }
}

export async function acceptPendingReviews(projectDir) {
  const current = await readProjectAnnotations(projectDir)
  if (!current.exists) return { changed: false, annotations: [] }
  let changed = false
  const annotations = []
  for (const annotation of current.annotations) {
    if (!annotation?.reviewId) { annotations.push(annotation); continue }
    changed = true
    const record = await readReview(projectDir, annotation.reviewId).catch(() => null)
    if (record?.status === 'pending') await applyReviewAfter(projectDir, annotation.reviewId)
    await deleteReview(projectDir, annotation.reviewId)
    const next = { ...annotation, status: 'resolved', reviewDecision: 'accepted' }
    delete next.reviewId
    delete next.reviewNote
    next.updatedAt = new Date().toISOString()
    annotations.push(next)
  }
  if (changed) await writeProjectAnnotations(projectDir, annotations)
  return { changed, annotations }
}

export async function stagePendingReviews(projectDir) {
  const current = await readProjectAnnotations(projectDir)
  if (!current.exists) return
  for (const annotation of current.annotations) {
    if (annotation?.status !== 'review' || !annotation.reviewId) continue
    try { await ensureReviewStaged(projectDir, annotation.reviewId) } catch {}
  }
}

export async function reanchorProjectAnnotations(projectDir, annotations) {
  let changed = false
  const result = annotations.map(annotation => {
    const source = annotation?.source
    if (source === null || source === undefined || typeof source.file !== 'string') return annotation
    let content
    try {
      const target = path.resolve(projectDir, source.file)
      if (!within(projectDir, target)) return annotation
      content = fsSync.readFileSync(target, 'utf8')
    } catch {
      if (source.anchorState === 'stale') return annotation
      changed = true
      return { ...annotation, source: { ...source, anchorState: 'stale' }, updatedAt: new Date().toISOString() }
    }
    const located = relocateSourceAnchor(content, source)
    const nextSource = {
      ...source, line: located.line, endLine: located.endLine, anchorState: located.state,
      ...(located.anchor ? { anchor: located.anchor } : {}),
    }
    if (nextSource.line === source.line && nextSource.endLine === source.endLine
      && nextSource.anchorState === source.anchorState
      && JSON.stringify(nextSource.anchor) === JSON.stringify(source.anchor)) return annotation
    changed = true
    return { ...annotation, source: nextSource, updatedAt: new Date().toISOString() }
  })
  return { annotations: result, changed }
}

export function annotationToolTarget(projectDir) {
  const resolved = resolveAnnotationProject(projectDir)
  if (resolved === null) throw new Error('No inspected dsh-tex-edit project is available. Open the PDF in Latex view first.')
  if (projectDir !== undefined && !knownProjects.has(resolved)) throw new Error('That project has not been opened in dsh-tex-edit.')
  return { projectDir: resolved, ...(knownProjects.get(resolved) ?? {}) }
}

export function knownAnnotationProjects() {
  return [...knownProjects.entries()].map(([projectDir, value]) => ({ projectDir, ...value }))
}
