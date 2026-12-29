/** Line anchors keep a review comment attached when AI edits move its source lines. */

function cleanLines(value, limit) {
  return String(value ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, limit)
}

export function makeSourceAnchor(content, line, endLine) {
  const lines = String(content).split(/\r?\n/)
  const start = Math.max(1, Math.min(lines.length, Number(line) || 1))
  const end = Math.max(start, Math.min(lines.length, Number(endLine) || start))
  return {
    text: lines.slice(start - 1, end).map(value => value.trim()).join('\n'),
    before: cleanLines(lines.slice(Math.max(0, start - 4), start - 1).join('\n'), 3).slice(-2),
    after: cleanLines(lines.slice(end, end + 3).join('\n'), 3).slice(0, 2),
  }
}

function matchingLines(lines, wanted, start) {
  if (wanted.length === 0) return false
  for (let index = 0; index < wanted.length; index++) {
    if ((lines[start + index] ?? '').trim() !== wanted[index]) return false
  }
  return true
}

function contextScore(lines, start, end, anchor) {
  let score = 0
  for (let index = 0; index < anchor.before.length; index++) {
    if (matchingLines(lines, [anchor.before[anchor.before.length - 1 - index]], start - 1 - index)) score += 2
    else break
  }
  for (let index = 0; index < anchor.after.length; index++) {
    if (matchingLines(lines, [anchor.after[index]], end + index)) score += 2
    else break
  }
  return score
}

/** Relocate without guessing when evidence is ambiguous. */
export function relocateSourceAnchor(content, source) {
  const originalLine = source.line
  const originalEnd = source.endLine ?? source.line
  const anchor = source.anchor
  if (!anchor || typeof anchor.text !== 'string' || anchor.text.length === 0) {
    return { state: 'missing', line: originalLine, endLine: originalEnd, anchor: null }
  }
  const lines = String(content).split(/\r?\n/)
  const wanted = anchor.text.split('\n').map(line => line.trim())
  const normalized = { before: Array.isArray(anchor.before) ? anchor.before : [], after: Array.isArray(anchor.after) ? anchor.after : [] }
  if (wanted.length === 0 || wanted.every(line => line.length === 0)) return { state: 'stale', line: originalLine, endLine: originalEnd, anchor }

  const exact = []
  for (let index = 0; index <= lines.length - wanted.length; index++) {
    if (matchingLines(lines, wanted, index)) {
      exact.push({ start: index, end: index + wanted.length - 1, score: contextScore(lines, index, index + wanted.length - 1, normalized) })
    }
  }
  if (exact.length > 0) {
    const current = exact.find(candidate => candidate.start + 1 === originalLine && candidate.end + 1 === originalEnd)
    const best = current ?? [...exact].sort((left, right) => right.score - left.score || Math.abs(left.start + 1 - originalLine) - Math.abs(right.start + 1 - originalLine))[0]
    const line = best.start + 1
    const endLine = best.end + 1
    return {
      state: line === originalLine && endLine === originalEnd ? 'ok' : 'moved',
      line, endLine, anchor: makeSourceAnchor(content, line, endLine),
    }
  }

  // If the annotated block itself was edited, try its unchanged surrounding lines.
  const before = normalized.before
  const after = normalized.after
  if (before.length === 0 && after.length === 0) return { state: 'stale', line: originalLine, endLine: originalEnd, anchor }
  const guesses = []
  for (let index = 0; index < lines.length; index++) {
    if (before.length > 0 && !matchingLines(lines, before, index)) continue
    const start = before.length > 0 ? index + before.length : index
    const afterStart = start
    let limit = lines.length
    if (after.length > 0) {
      let found = -1
      for (let probe = afterStart; probe <= lines.length - after.length; probe++) {
        if (matchingLines(lines, after, probe)) { found = probe; break }
      }
      if (found < 0) continue
      limit = found
    }
    if (limit <= start) continue
    guesses.push({ start, end: Math.min(lines.length - 1, limit - 1), score: before.length + after.length })
  }
  if (guesses.length === 1) {
    const guess = guesses[0]
    let start = guess.start
    let end = guess.end
    while (start < end && lines[start].trim() === '') start++
    while (end > start && lines[end].trim() === '') end--
    return {
      state: 'moved', line: start + 1, endLine: end + 1,
      anchor: makeSourceAnchor(content, start + 1, end + 1),
    }
  }
  return { state: 'stale', line: originalLine, endLine: originalEnd, anchor }
}
