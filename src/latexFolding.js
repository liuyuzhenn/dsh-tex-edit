/** Line ranges that can be folded in the LaTeX source editor. */

// Environments whose bodies are literal text. Command-like strings inside them
// must not create environments or section folds.
const RAW_ENVIRONMENTS = new Set([
  'verbatim', 'verbatim*', 'Verbatim', 'Verbatim*', 'BVerbatim', 'BVerbatim*',
  'LVerbatim', 'LVerbatim*', 'lstlisting', 'minted', 'alltt', 'comment',
  'filecontents', 'filecontents*',
])

const SECTION_LEVELS = new Map([
  ['part', 0],
  ['chapter', 1],
  ['section', 2],
  ['subsection', 3],
  ['subsubsection', 4],
  ['paragraph', 5],
  ['subparagraph', 6],
])

const TOKEN_PATTERN = /\\(begin|end)\s*\{([^{}]*)\}|\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?(?![A-Za-z@])|\\verb\*?([^A-Za-z@\s])[^\n]*?\4|\\[A-Za-z@]+\*?|\\.|%/g

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function collectLineStarts(text) {
  const starts = [0]
  for (let index = 0; index < text.length; index++) {
    if (text.charCodeAt(index) === 10) starts.push(index + 1)
  }
  return starts
}

function lineIndexAt(starts, offset) {
  let low = 0
  let high = starts.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    if (starts[middle] <= offset) low = middle + 1
    else high = middle - 1
  }
  return high
}

function findRawEnvironmentEnd(text, name, from) {
  const pattern = new RegExp(`\\\\end\\s*\\{\\s*${escapeRegExp(name)}\\s*\\}`, 'g')
  pattern.lastIndex = from
  const match = pattern.exec(text)
  return match === null ? null : match.index + match[0].length
}

function isCommentLine(text, starts, index) {
  const from = starts[index]
  const to = index + 1 < starts.length ? starts[index + 1] - 1 : text.length
  for (let cursor = from; cursor < to; cursor++) {
    const char = text[cursor]
    if (char === ' ' || char === '\t' || char === '\r') continue
    return char === '%'
  }
  return false
}

/**
 * Return foldable line ranges, as 0-based inclusive line indexes. The fold
 * starts at the end of `fromLine`, so the opening line stays visible.
 * @param {string} text complete document text
 * @returns {{ fromLine: number, toLine: number }[]}
 */
export function latexFoldRanges(text) {
  const starts = collectLineStarts(text)
  const lastLine = starts.length - 1
  const foldsByLine = new Map()
  const addFold = (fromLine, toLine) => {
    if (toLine <= fromLine) return
    const current = foldsByLine.get(fromLine)
    if (current === undefined || toLine > current) foldsByLine.set(fromLine, toLine)
  }
  const environments = []
  const sections = []
  const rawRanges = []

  TOKEN_PATTERN.lastIndex = 0
  let match
  while ((match = TOKEN_PATTERN.exec(text)) !== null) {
    if (match[0] === '%') {
      const newline = text.indexOf('\n', match.index + 1)
      if (newline < 0) break
      TOKEN_PATTERN.lastIndex = newline + 1
      continue
    }
    if (match[1] === 'begin') {
      const name = match[2]
      const token = {
        name,
        start: match.index,
        end: match.index + match[0].length,
        line: lineIndexAt(starts, match.index),
      }
      if (RAW_ENVIRONMENTS.has(name)) {
        const rawEnd = findRawEnvironmentEnd(text, name, token.end)
        if (rawEnd !== null) {
          addFold(token.line, lineIndexAt(starts, rawEnd - 1))
          rawRanges.push({ from: token.start, to: rawEnd })
          TOKEN_PATTERN.lastIndex = rawEnd
          continue
        }
      }
      environments.push(token)
    } else if (match[1] === 'end') {
      const begin = environments.pop()
      if (begin !== undefined) addFold(begin.line, lineIndexAt(starts, match.index + match[0].length - 1))
    } else if (match[3] !== undefined) {
      const level = SECTION_LEVELS.get(match[3])
      if (level !== undefined) sections.push({ level, line: lineIndexAt(starts, match.index) })
    }
  }

  // A section runs until the next heading of the same or a higher level.
  const nextLower = new Array(sections.length).fill(undefined)
  const pending = []
  for (let index = 0; index < sections.length; index++) {
    while (pending.length > 0 && sections[pending[pending.length - 1]].level >= sections[index].level) {
      nextLower[pending.pop()] = sections[index]
    }
    pending.push(index)
  }
  for (let index = 0; index < sections.length; index++) {
    const next = nextLower[index]
    addFold(sections[index].line, next === undefined ? lastLine : next.line - 1)
  }

  // Consecutive lines that start with `%` form one foldable comment block.
  const rawLines = new Set()
  for (const range of rawRanges) {
    const firstLine = lineIndexAt(starts, range.from)
    const lastRawLine = lineIndexAt(starts, range.to - 1)
    for (let line = firstLine; line <= lastRawLine; line++) rawLines.add(line)
  }
  let commentStart = -1
  for (let line = 0; line <= lastLine; line++) {
    if (!rawLines.has(line) && isCommentLine(text, starts, line)) {
      if (commentStart < 0) commentStart = line
    } else if (commentStart >= 0) {
      addFold(commentStart, line - 1)
      commentStart = -1
    }
  }
  if (commentStart >= 0) addFold(commentStart, lastLine)

  return [...foldsByLine]
    .map(([fromLine, toLine]) => ({ fromLine, toLine }))
    .sort((left, right) => left.fromLine - right.fromLine)
}
