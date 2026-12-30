/** Per-annotation change sets captured between "working" and "review". */
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { saveFileSnapshot } from './fileSnapshots.js'

const SOURCE_RE = /\.(tex|bib|sty|cls|bst|bbl)$/i
const DIR = '.dsh-tex-edit'
const REVIEWS = 'reviews'

function reviewsDir(projectDir) { return path.join(projectDir, DIR, REVIEWS) }
function reviewPath(projectDir, id) { return path.join(reviewsDir(projectDir), `${id}.json`) }

function within(root, target) {
  const relative = path.relative(root, target)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

async function sourceContents(projectDir) {
  const files = []
  async function walk(dir, depth) {
    if (depth > 4 || files.length > 500) return
    let entries
    try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (/^(node_modules|build|out|dist)$/i.test(entry.name)) continue
        await walk(full, depth + 1)
      } else if (entry.isFile() && SOURCE_RE.test(entry.name)) {
        const relative = path.relative(projectDir, full).split(path.sep).join('/')
        try { files.push({ path: relative, content: await fs.readFile(full, 'utf8') }) } catch {}
      }
    }
  }
  await walk(projectDir, 0)
  return files
}

export async function beginReview(projectDir, annotationId) {
  const record = {
    version: 1,
    id: `review-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`,
    annotationId,
    createdAt: new Date().toISOString(),
    status: 'working',
    files: await sourceContents(projectDir),
  }
  await fs.mkdir(reviewsDir(projectDir), { recursive: true })
  await fs.writeFile(reviewPath(projectDir, record.id), JSON.stringify(record), 'utf8')
  return record.id
}

export async function finalizeReview(projectDir, id, scopePaths) {
  if (typeof id !== 'string' || !/^review-[a-z0-9-]+$/.test(id)) throw new Error('Invalid review id')
  let record
  try { record = JSON.parse(await fs.readFile(reviewPath(projectDir, id), 'utf8')) } catch { return null }
  const before = new Map(record.files.map(file => [file.path, file.content]))
  const current = new Map((await sourceContents(projectDir)).map(file => [file.path, file.content]))
  let files = []
  for (const key of new Set([...before.keys(), ...current.keys()])) {
    const oldText = before.has(key) ? before.get(key) : null
    const newText = current.has(key) ? current.get(key) : null
    if (oldText !== newText) files.push({ path: key, before: oldText, after: newText })
  }
  // Scope the stored change set to this annotation. Otherwise concurrent
  // annotations editing the project capture each other's files in one review.
  if (Array.isArray(scopePaths) && scopePaths.length > 0) {
    const allowed = new Set(scopePaths)
    const scoped = files.filter(file => allowed.has(file.path))
    if (scoped.length > 0) files = scoped
  }
  record.files = files
  record.status = 'pending'
  record.staged = false
  record.finalizedAt = new Date().toISOString()
  await fs.writeFile(reviewPath(projectDir, id), JSON.stringify(record), 'utf8')
  return ensureReviewStaged(projectDir, id)
}

/**
 * Keep a pending review's proposed content out of the source files. Legacy
 * reviews that were applied directly are moved back to their "before" state.
 */
export async function ensureReviewStaged(projectDir, id) {
  if (typeof id !== 'string' || !/^review-[a-z0-9-]+$/.test(id)) throw new Error('Invalid review id')
  let record
  try { record = JSON.parse(await fs.readFile(reviewPath(projectDir, id), 'utf8')) } catch { throw new Error('Review record was not found') }
  if (record.status !== 'pending') throw new Error('This review is no longer pending')
  if (record.staged === true) return record
  if (!Array.isArray(record.files)) throw new Error('Review snapshot is incomplete')
  const revert = []
  for (const file of record.files) {
    if (!file || typeof file.path !== 'string' || !('before' in file) || !('after' in file)) {
      throw new Error('Review snapshot is incomplete')
    }
    const target = path.resolve(projectDir, file.path)
    if (!within(projectDir, target) || !SOURCE_RE.test(target)) throw new Error('Review path is outside project sources')
    let current = null
    try { current = await fs.readFile(target, 'utf8') } catch {}
    if (current === file.before) continue
    if (current !== file.after) throw new Error(`File changed after this review: ${file.path}`)
    revert.push({ target, file, current })
  }
  for (const { target, file, current } of revert) {
    if (current !== null) {
      await saveFileSnapshot(projectDir, target, current, 'before-review-stage', record.annotationId)
    }
  }
  for (const { target, file } of revert) {
    if (file.before === null) await fs.rm(target, { force: true })
    else await fs.writeFile(target, file.before, 'utf8')
  }
  record.staged = true
  record.updatedAt = new Date().toISOString()
  await fs.writeFile(reviewPath(projectDir, id), JSON.stringify(record), 'utf8')
  return record
}

/** Apply the final staged content to the source files only when the user accepts. */
export async function applyReviewAfter(projectDir, id) {
  const record = await ensureReviewStaged(projectDir, id)
  if (record.status !== 'pending') throw new Error('This review is no longer pending')
  const files = Array.isArray(record.files) ? record.files : []
  const targets = []
  for (const file of files) {
    if (!file || typeof file.path !== 'string' || !('before' in file) || !('after' in file)) {
      throw new Error('Review snapshot is incomplete')
    }
    const target = path.resolve(projectDir, file.path)
    if (!within(projectDir, target) || !SOURCE_RE.test(target)) throw new Error('Review path is outside project sources')
    let current = null
    try { current = await fs.readFile(target, 'utf8') } catch {}
    if (current !== file.before) throw new Error(`File changed after this review: ${file.path}`)
    targets.push({ target, file, current })
  }
  for (const { target, file, current } of targets) {
    if (current !== null) {
      await saveFileSnapshot(projectDir, target, current, 'before-accept', record.annotationId)
    }
  }
  for (const { target, file } of targets) {
    if (file.after === null) await fs.rm(target, { force: true })
    else await fs.writeFile(target, file.after, 'utf8')
  }
  return record
}

/**
 * Save manual edits on top of a pending AI change set. Only the staged
 * "after" content changes; source files stay at their "before" content until
 * the review is accepted.
 */
export async function saveReviewEdits(projectDir, id, edits) {
  const record = await ensureReviewStaged(projectDir, id)
  if (!Array.isArray(edits)) throw new Error('Review edits must be an array')
  const byPath = new Map(record.files.map(file => [file.path, file]))
  const seen = new Set()
  const accepted = []
  for (const edit of edits) {
    if (typeof edit?.path !== 'string' || edit.path.length === 0) throw new Error('Review edit is missing a file path')
    if (typeof edit.content !== 'string') throw new Error(`Edited content must be a string: ${edit.path}`)
    const file = byPath.get(edit.path)
    if (!file) throw new Error(`File is not part of this review: ${edit.path}`)
    if (seen.has(edit.path)) throw new Error(`Duplicate review edit: ${edit.path}`)
    seen.add(edit.path)
    if (file.after === null) throw new Error(`Deleted files cannot be edited in this review: ${edit.path}`)
    accepted.push({ file, content: edit.content })
  }
  for (const { file, content } of accepted) {
    file.after = content
  }
  record.updatedAt = new Date().toISOString()
  await fs.writeFile(reviewPath(projectDir, id), JSON.stringify(record), 'utf8')
  return record
}

export async function readReview(projectDir, id) {
  if (typeof id !== 'string' || !/^review-[a-z0-9-]+$/.test(id)) throw new Error('Invalid review id')
  return JSON.parse(await fs.readFile(reviewPath(projectDir, id), 'utf8'))
}

export async function deleteReview(projectDir, id) {
  if (typeof id !== 'string' || !/^review-[a-z0-9-]+$/.test(id)) return
  await fs.rm(reviewPath(projectDir, id), { force: true }).catch(() => {})
}

export async function restoreBefore(projectDir, record, scopePaths) {
  const allowed = Array.isArray(scopePaths) && scopePaths.length > 0 ? new Set(scopePaths) : null
  const files = allowed ? record.files.filter(file => allowed.has(file.path)) : record.files
  const targets = []
  for (const file of files) {
    const target = path.resolve(projectDir, file.path)
    if (!within(projectDir, target) || !SOURCE_RE.test(target)) throw new Error('Review path is outside project sources')
    let current = null
    try { current = await fs.readFile(target, 'utf8') } catch {}
    if (current !== file.after) throw new Error(`File changed after this review: ${file.path}`)
    targets.push({ target, file, current })
  }
  // Validate every file before touching disk, and keep overwritten versions recoverable.
  for (const { target, file, current } of targets) {
    if (current !== null) await saveFileSnapshot(projectDir, target, current, 'before-reject', record.annotationId)
  }
  for (const { target, file } of targets) {
    if (file.before === null) await fs.rm(target, { force: true })
    else await fs.writeFile(target, file.before, 'utf8')
  }
}
