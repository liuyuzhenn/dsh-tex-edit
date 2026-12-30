/** Pure LaTeX emphasis editing helpers used by SourceCodeEditor. */

export const LATEX_BOLD_WRAPPERS = [{ open: '\\textbf{', close: '}' }]
export const LATEX_ITALIC_WRAPPERS = [
  { open: '\\textit{', close: '}' },
  { open: '\\emph{', close: '}' },
]

/**
 * Wrap or unwrap the selected text. Empty selections insert an empty command
 * and place the caret between its braces.
 */
export function latexEmphasisChange(state, range, wrappers) {
  const from = range.from
  const to = range.to
  const primary = wrappers[0]
  if (from === to) {
    return {
      changes: { from, to, insert: `${primary.open}${primary.close}` },
      selection: { anchor: from + primary.open.length, head: from + primary.open.length },
    }
  }
  const selected = state.sliceDoc(from, to)
  for (const wrapper of wrappers) {
    if (selected.startsWith(wrapper.open) && selected.endsWith(wrapper.close)
      && selected.length >= wrapper.open.length + wrapper.close.length) {
      const inner = selected.slice(wrapper.open.length, selected.length - wrapper.close.length)
      return {
        changes: { from, to, insert: inner },
        selection: { anchor: from, head: from + inner.length },
      }
    }
    const beforeStart = from - wrapper.open.length
    const afterEnd = to + wrapper.close.length
    if (beforeStart >= 0 && afterEnd <= state.doc.length
      && state.sliceDoc(beforeStart, from) === wrapper.open
      && state.sliceDoc(to, afterEnd) === wrapper.close) {
      return {
        changes: [
          { from: beforeStart, to: from, insert: '' },
          { from: to, to: afterEnd, insert: '' },
        ],
        selection: { anchor: beforeStart, head: beforeStart + selected.length },
      }
    }
  }
  const insert = `${primary.open}${selected}${primary.close}`
  return {
    changes: { from, to, insert },
    selection: { anchor: from + primary.open.length, head: to + primary.open.length },
  }
}
