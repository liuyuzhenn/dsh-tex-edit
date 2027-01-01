// Shared match finding and hit-centred previews for current-file and project search.

export const SEARCH_PREVIEW_CONTEXT = 48
export const SEARCH_MATCH_LIMIT = 5000

const ELLIPSIS = '…'

function clampOffset(value, length) {
  const offset = Number.isFinite(value) ? Math.trunc(value) : 0
  return Math.min(length, Math.max(0, offset))
}

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff
}

function displayText(value) {
  return String(value ?? '').replace(/\s+/g, ' ')
}

export function findSourceMatches(text, query, caseSensitive) {
  const source = typeof text === 'string' ? text : String(text ?? '')
  const needle = typeof query === 'string' ? query : ''
  if (needle.length === 0) return []
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let pattern
  try { pattern = new RegExp(escaped, caseSensitive ? 'g' : 'gi') } catch { return [] }
  const matches = []
  let match
  while ((match = pattern.exec(source)) !== null) {
    matches.push({ from: match.index, to: match.index + match[0].length })
    if (match[0].length === 0) pattern.lastIndex++
    if (matches.length >= SEARCH_MATCH_LIMIT) break
  }
  return matches
}

export function lineNumberAt(text, offset) {
  const source = typeof text === 'string' ? text : String(text ?? '')
  const end = clampOffset(offset, source.length)
  let line = 1
  for (let index = 0; index < end; index++) {
    if (source.charCodeAt(index) === 10) line++
  }
  return line
}

// Build a preview window centred on the hit. Whitespace in the window is
// flattened so the row stays single-line; the hit itself is kept as its own
// segment so the UI can keep it visible even when the context is clipped.
export function buildSearchPreview(content, match, options = {}) {
  const text = typeof content === 'string' ? content : String(content ?? '')
  const context = Number.isFinite(options.context)
    ? Math.max(0, Math.trunc(options.context))
    : SEARCH_PREVIEW_CONTEXT
  const from = clampOffset(match?.from, text.length)
  const to = Math.max(from, clampOffset(match?.to, text.length))

  let start = Math.max(0, from - context)
  let end = Math.min(text.length, to + context)
  if (start > 0 && start < text.length && isLowSurrogate(text.charCodeAt(start))
    && isHighSurrogate(text.charCodeAt(start - 1))) start++
  if (end > 0 && end < text.length && isHighSurrogate(text.charCodeAt(end - 1))
    && isLowSurrogate(text.charCodeAt(end))) end--

  const truncatedStart = start > 0
  const truncatedEnd = end < text.length
  const before = displayText(text.slice(start, from)).replace(/^\s+/, '')
  const hit = displayText(text.slice(from, to))
  const after = displayText(text.slice(to, end)).replace(/\s+$/, '')
  const prefix = `${truncatedStart ? ELLIPSIS : ''}${before}`
  const suffix = `${after}${truncatedEnd ? ELLIPSIS : ''}`

  return {
    prefix,
    hit,
    suffix,
    snippet: `${prefix}${hit}${suffix}`,
    truncatedStart,
    truncatedEnd,
    line: Number.isFinite(options.line) ? options.line : lineNumberAt(text, from),
    from,
    to,
  }
}

export function buildSearchMatch(content, match, options = {}) {
  const text = typeof content === 'string' ? content : String(content ?? '')
  const preview = buildSearchPreview(text, match, options)
  return {
    ...match,
    from: preview.from,
    to: preview.to,
    line: preview.line,
    snippet: preview.snippet,
    preview: {
      prefix: preview.prefix,
      hit: preview.hit,
      suffix: preview.suffix,
      truncatedStart: preview.truncatedStart,
      truncatedEnd: preview.truncatedEnd,
    },
  }
}

// Matches from findSourceMatches are ordered by offset, so line numbers can be
// counted in one forward pass for both search scopes.
export function buildSearchMatches(content, matches, options = {}) {
  const text = typeof content === 'string' ? content : String(content ?? '')
  const built = []
  let cursor = 0
  let line = 1
  for (const match of matches) {
    const from = clampOffset(match?.from, text.length)
    while (cursor < from) {
      if (text.charCodeAt(cursor) === 10) line++
      cursor++
    }
    built.push(buildSearchMatch(text, match, { ...options, line }))
  }
  return built
}
