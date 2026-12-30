/** Shared review scope filtering and unified diff formatting (client + Host). */

function isWindowsAbsolute(value) {
  return /^[A-Za-z]:\//.test(value)
}

/**
 * Normalize a declared change path to the project-relative POSIX path used by
 * review snapshots. Declared paths may be relative or absolute.
 */
export function normalizeReviewPath(file, projectDir) {
  if (typeof file !== 'string' || file.length === 0) return ''
  let normalized = file.replace(/\\/g, '/')
  if (typeof projectDir === 'string' && projectDir.length > 0) {
    const root = projectDir.replace(/\\/g, '/').replace(/\/+$/, '')
    const windowsStyle = isWindowsAbsolute(root) || isWindowsAbsolute(normalized)
    const candidate = windowsStyle ? normalized.toLowerCase() : normalized
    const prefix = windowsStyle ? `${root.toLowerCase()}/` : `${root}/`
    if (candidate === (windowsStyle ? root.toLowerCase() : root)) return ''
    if (candidate.startsWith(prefix)) normalized = normalized.slice(prefix.length)
  }
  return normalized.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '')
}

/**
 * Paths this annotation's review may own. Returns null only when the
 * annotation carries neither change declarations nor a source file.
 */
export function reviewScopePaths(annotation, projectDir) {
  const changes = Array.isArray(annotation?.changes) ? annotation.changes : []
  const declared = changes
    .map(item => normalizeReviewPath(item?.file, projectDir))
    .filter(Boolean)
  if (declared.length > 0) return [...new Set(declared)]
  const sourceFile = normalizeReviewPath(annotation?.source?.file, projectDir)
  return sourceFile ? [sourceFile] : null
}

/**
 * Keep snapshot entries belonging to this annotation. Legacy snapshots taken
 * over the whole project are filtered the same way, so one annotation's card
 * never lists files edited for another annotation.
 */
export function filterReviewFiles(files, annotation, projectDir) {
  const list = Array.isArray(files) ? files : []
  const scope = reviewScopePaths(annotation, projectDir)
  if (scope === null) return list
  const allowed = new Set(scope)
  return list.filter(file => allowed.has(normalizeReviewPath(file?.path, projectDir)))
}

function toLines(text) {
  if (text === null || text === undefined || text === '') return []
  const normalized = String(text).replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (normalized.endsWith('\n')) lines.pop()
  return lines
}

function diffFlat(beforeLines, afterLines) {
  let start = 0
  while (start < beforeLines.length && start < afterLines.length && beforeLines[start] === afterLines[start]) start++
  let endBefore = beforeLines.length
  let endAfter = afterLines.length
  while (endBefore > start && endAfter > start && beforeLines[endBefore - 1] === afterLines[endAfter - 1]) {
    endBefore--
    endAfter--
  }

  const ops = []
  for (let index = 0; index < start; index++) {
    ops.push({ k: 'ctx', l: index + 1, r: index + 1, t: beforeLines[index] })
  }

  const a = beforeLines.slice(start, endBefore)
  const b = afterLines.slice(start, endAfter)
  const m = a.length
  const n = b.length
  const pairs = []
  if (m > 0 && n > 0 && m * n <= 4_000_000) {
    const width = n + 1
    const dp = new Uint32Array((m + 1) * width)
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i * width + j] = a[i] === b[j]
          ? dp[(i + 1) * width + j + 1] + 1
          : Math.max(dp[(i + 1) * width + j], dp[i * width + j + 1])
      }
    }
    let i = 0
    let j = 0
    while (i < m && j < n) {
      if (a[i] === b[j]) { pairs.push([i, j]); i++; j++ }
      else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) i++
      else j++
    }
  }

  let oldLine = start + 1
  let newLine = start + 1
  let ai = 0
  let bj = 0
  for (const [i, j] of pairs) {
    while (ai < i) { ops.push({ k: 'del', l: oldLine++, t: a[ai++] }) }
    while (bj < j) { ops.push({ k: 'add', r: newLine++, t: b[bj++] }) }
    ops.push({ k: 'ctx', l: oldLine++, r: newLine++, t: a[ai++] })
    bj++
  }
  while (ai < m) ops.push({ k: 'del', l: oldLine++, t: a[ai++] })
  while (bj < n) ops.push({ k: 'add', r: newLine++, t: b[bj++] })

  for (let index = endBefore; index < beforeLines.length; index++) {
    ops.push({ k: 'ctx', l: oldLine++, r: newLine++, t: beforeLines[index] })
  }
  return ops
}

/**
 * Build a unified single-column diff: changed lines plus `context` unchanged
 * lines around them, with longer unchanged runs represented as expandable gaps.
 */
export function computeUnifiedDiff(beforeText, afterText, options = {}) {
  const context = Number.isInteger(options.context) && options.context >= 0 ? options.context : 2
  const flat = diffFlat(toLines(beforeText), toLines(afterText))
  const keep = new Uint8Array(flat.length)
  let added = 0
  let removed = 0
  for (let index = 0; index < flat.length; index++) {
    const row = flat[index]
    if (row.k === 'add') added++
    else if (row.k === 'del') removed++
    if (row.k !== 'ctx') {
      const from = Math.max(0, index - context)
      const to = Math.min(flat.length, index + context + 1)
      keep.fill(1, from, to)
    }
  }
  const rows = []
  let gapIndex = 0
  for (let index = 0; index < flat.length;) {
    if (keep[index]) {
      rows.push(flat[index])
      index++
      continue
    }
    const start = index
    while (index < flat.length && !keep[index]) index++
    rows.push({ k: 'gap', id: gapIndex++, lines: flat.slice(start, index) })
  }
  return { rows, added, removed, hasChanges: added > 0 || removed > 0 }
}

export function formatChangeLocation(item) {
  const file = String(item?.file ?? '').replace(/\\/g, '/')
  const line = Number.isInteger(item?.line) && item.line > 0 ? item.line : null
  const endLine = Number.isInteger(item?.endLine) && item.endLine > 0 ? item.endLine : null
  if (line === null) return file
  return endLine !== null && endLine !== line ? `${file}:${line}–${endLine}` : `${file}:${line}`
}
