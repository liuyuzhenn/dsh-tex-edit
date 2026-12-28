import * as React from 'react'
import { EditorState, StateEffect, StateField, Transaction } from '@codemirror/state'
import {
  Decoration, EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter,
  keymap, lineNumbers,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { Vim, vim } from '@replit/codemirror-vim'

const setSyncHighlight = StateEffect.define()

function buildHighlight(value, doc) {
  if (!value || !Number.isInteger(value.line)) return Decoration.none
  const start = Math.max(1, Math.min(doc.lines, value.line))
  const end = Math.max(start, Math.min(doc.lines, value.endLine ?? start))
  const ranges = []
  for (let number = start; number <= end; number++) {
    ranges.push(Decoration.line({ class: 'dsh-texedit-cm-sync' }).range(doc.line(number).from))
  }
  return Decoration.set(ranges, true)
}

// The sync range comes from the PDF inverse-sync flow. Line decorations keep
// the gutter and text aligned while CodeMirror reflows at another font size.
const syncHighlightField = StateField.define({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setSyncHighlight)) next = buildHighlight(effect.value, transaction.state.doc)
    }
    return next
  },
  provide: field => EditorView.decorations.from(field),
})

/**
 * Optional Vim editing surface, loaded only while the user has Vim mode on.
 * CodeMirror owns modal key handling and history; the parent still owns the
 * document text, save/compile and SyncTeX callbacks.
 */
export function VimSourceEditor({
  initialValue, initialLine, highlight, ariaLabel, onView, onChange, onCursor, onAltClick, onSave,
}) {
  const hostRef = React.useRef(null)
  const viewRef = React.useRef(null)
  const callbacksRef = React.useRef({ onView, onChange, onCursor, onAltClick, onSave })
  callbacksRef.current = { onView, onChange, onCursor, onAltClick, onSave }

  React.useEffect(() => {
    if (hostRef.current === null) return undefined
    const view = new EditorView({
      doc: initialValue,
      parent: hostRef.current,
      extensions: [
        vim({ status: true }),
        drawSelection(),
        history(),
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        EditorState.tabSize.of(2),
        syncHighlightField,
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel, spellcheck: 'false' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const next = update.state.doc.toString()
            callbacksRef.current.onChange(next)
          }
          if (update.selectionSet || update.docChanged || update.focusChanged) {
            const head = update.state.selection.main.head
            const line = update.state.doc.lineAt(head)
            callbacksRef.current.onCursor(line.number, head - line.from + 1)
          }
        }),
        EditorView.domEventHandlers({
          mousedown(event, currentView) {
            if (event.button !== 0 || !event.altKey) return false
            const position = currentView.posAtCoords({ x: event.clientX, y: event.clientY })
            if (position === null) return false
            event.preventDefault()
            currentView.dispatch({ selection: { anchor: position } })
            callbacksRef.current.onAltClick?.(currentView.state.doc.lineAt(position).number)
            return true
          },
        }),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      ],
    })
    Vim.defineEx('write', 'w', () => { callbacksRef.current.onSave?.() })
    viewRef.current = view
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(Math.max(1, initialLine ?? 1)).from, { y: 'center' }) })
    if (highlight) view.dispatch({ effects: setSyncHighlight.of(highlight) })
    callbacksRef.current.onView?.({
      scrollToLine(line) {
        const number = Math.max(1, Math.min(view.state.doc.lines, line))
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(number).from, { y: 'center' }) })
      },
      focus() { view.focus() },
      requestMeasure() { view.requestMeasure() },
    })
    return () => {
      viewRef.current = null
      callbacksRef.current.onView?.(null)
      view.destroy()
    }
    // This component is remounted with key={doc.path} for each source file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  React.useEffect(() => {
    const view = viewRef.current
    if (view === null) return
    view.dispatch({ effects: setSyncHighlight.of(highlight ?? null) })
  }, [highlight?.nonce])

  // The document is loaded asynchronously after this component mounts. Pull
  // that external value into CodeMirror without making it an undoable edit.
  React.useEffect(() => {
    const view = viewRef.current
    if (view === null) return
    const current = view.state.doc.toString()
    if (current === initialValue) return
    view.dispatch({
      changes: { from: 0, to: current.length, insert: initialValue },
      annotations: Transaction.addToHistory.of(false),
    })
  }, [initialValue])

  return <div ref={hostRef} className="dsh-texedit-code-cm" />
}
