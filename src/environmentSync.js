/** Keep matching LaTeX environment names in sync while editing. */

function inComment(text, offset) {
  const lineStart = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1
  for (let index = lineStart; index < offset; index++) {
    if (text[index] !== '%') continue
    let backslashes = 0
    for (let cursor = index - 1; cursor >= lineStart && text[cursor] === '\\'; cursor--) backslashes++
    if (backslashes % 2 === 0) return true
  }
  return false
}

export function scanEnvironments(text) {
  const tokens = []
  const pairByBegin = new Map()
  const pairByEnd = new Map()
  const stack = []
  const pattern = /\\(begin|end)\s*\{([^{}]*)\}/g
  let match
  while ((match = pattern.exec(text)) !== null) {
    if (inComment(text, match.index)) continue
    const name = match[2]
    const brace = match[0].indexOf('{')
    const nameStart = match.index + brace + 1
    const token = {
      type: match[1],
      name,
      start: match.index,
      nameStart,
      nameEnd: nameStart + name.length,
    }
    tokens.push(token)
    if (token.type === 'begin') {
      stack.push(tokens.length - 1)
    } else if (stack.length > 0) {
      const begin = stack.pop()
      pairByBegin.set(begin, tokens.length - 1)
      pairByEnd.set(tokens.length - 1, begin)
    }
  }
  return { tokens, pairByBegin, pairByEnd }
}

/**
 * If the transaction edited an environment name, return a change for the
 * counterpart `\begin`/`\end` name. The pair is found by nesting order, so it
 * still works while one side temporarily has the old name.
 */
export function environmentNameSyncChange(oldState, newState, changes, cursor) {
  const oldText = oldState.doc.toString()
  const { tokens, pairByBegin, pairByEnd } = scanEnvironments(oldText)
  const index = tokens.findIndex(token => {
    const start = changes.mapPos(token.nameStart, -1)
    const end = changes.mapPos(token.nameEnd, 1)
    return cursor >= start && cursor <= end
  })
  if (index < 0) return null
  const token = tokens[index]
  const counterpartIndex = token.type === 'begin' ? pairByBegin.get(index) : pairByEnd.get(index)
  if (counterpartIndex === undefined) return null
  const counterpart = tokens[counterpartIndex]
  const editedStart = changes.mapPos(token.nameStart, -1)
  const editedEnd = changes.mapPos(token.nameEnd, 1)
  const newName = newState.sliceDoc(editedStart, editedEnd)
  const counterpartStart = changes.mapPos(counterpart.nameStart, -1)
  const counterpartEnd = changes.mapPos(counterpart.nameEnd, 1)
  if (newState.sliceDoc(counterpartStart, counterpartEnd) === newName) return null
  return { from: counterpartStart, to: counterpartEnd, insert: newName }
}
