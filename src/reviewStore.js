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
  record.finalizedAt = new Date().toISOString()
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
