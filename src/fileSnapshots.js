/** Small project-local snapshots taken before external changes are accepted or reverted. */
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'

const STORE_DIR = '.dsh-tex-edit'
const SNAPSHOT_DIR = 'snapshots'
const SOURCE_RE = /\.(tex|bib|sty|cls|bst|bbl)$/i

function within(root, target) {
  const relative = path.relative(root, target)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function snapshotDir(projectDir) {
  return path.join(projectDir, STORE_DIR, SNAPSHOT_DIR)
}

function publicMeta(snapshot) {
  return {
    id: snapshot.id, path: snapshot.path, createdAt: snapshot.createdAt,
    reason: snapshot.reason, annotationId: snapshot.annotationId ?? null,
  }
}

export async function saveFileSnapshot(projectDir, filePath, content, reason, annotationId) {
  const target = path.resolve(projectDir, filePath)
  if (!within(projectDir, target) || !SOURCE_RE.test(target)) throw new Error('Snapshot path is outside the project sources')
  if (typeof content !== 'string') throw new Error('Snapshot content must be a string')
  const dir = snapshotDir(projectDir)
  await fs.mkdir(dir, { recursive: true })
  const now = new Date()
  const snapshot = {
    version: 1,
    id: `snap-${now.getTime().toString(36)}-${randomBytes(4).toString('hex')}`,
    path: path.relative(projectDir, target).split(path.sep).join('/'),
    content,
    createdAt: now.toISOString(),
    reason: typeof reason === 'string' ? reason.slice(0, 60) : 'external',
    annotationId: typeof annotationId === 'string' ? annotationId : null,
  }
  const file = path.join(dir, `${snapshot.id}.json`)
  await fs.writeFile(file, `${JSON.stringify(snapshot)}\n`, 'utf8')
  try {
    const names = (await fs.readdir(dir)).filter(name => name.endsWith('.json')).sort()
    for (const old of names.slice(0, Math.max(0, names.length - 40))) await fs.rm(path.join(dir, old), { force: true })
  } catch {}
  return publicMeta(snapshot)
}

export async function restoreFileSnapshot(projectDir, id) {
  if (typeof id !== 'string' || !/^snap-[a-z0-9-]+$/.test(id)) throw new Error('Invalid snapshot id')
  const dir = snapshotDir(projectDir)
  const file = path.join(dir, `${id}.json`)
  const snapshot = JSON.parse(await fs.readFile(file, 'utf8'))
  const target = path.resolve(projectDir, snapshot.path)
  if (!within(projectDir, target) || !SOURCE_RE.test(target)) throw new Error('Snapshot does not point inside this project')
  let before = ''
  try { before = await fs.readFile(target, 'utf8') } catch {}
  let backup = null
  if (before.length > 0 && before !== snapshot.content) {
    backup = await saveFileSnapshot(projectDir, target, before, 'before-undo')
  }
  await fs.writeFile(target, snapshot.content, 'utf8')
  const stat = await fs.stat(target)
  return { path: target, content: snapshot.content, mtimeMs: stat.mtimeMs, backup }
}
