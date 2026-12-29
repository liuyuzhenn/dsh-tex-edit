import * as React from 'react'
import { Compartment, EditorSelection, EditorState, StateEffect, StateField, Transaction } from '@codemirror/state'
import {
  Decoration, EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter,
  keymap, lineNumbers,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { tags as highlightTags } from '@lezer/highlight'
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

const latexHighlight = HighlightStyle.define([
  { tag: highlightTags.tagName, color: 'var(--dsh-src-syntax-command)' },
  { tag: highlightTags.keyword, color: 'var(--dsh-src-syntax-keyword)' },
  { tag: highlightTags.atom, color: 'var(--dsh-src-syntax-atom)' },
  { tag: highlightTags.number, color: 'var(--dsh-src-syntax-number)' },
  { tag: highlightTags.variableName, color: 'var(--dsh-src-syntax-variable)' },
  { tag: highlightTags.comment, color: 'var(--dsh-src-syntax-comment)', fontStyle: 'italic' },
  { tag: [highlightTags.bracket, highlightTags.paren, highlightTags.brace, highlightTags.squareBracket], color: 'var(--dsh-src-syntax-bracket)' },
  { tag: highlightTags.invalid, color: 'var(--dsw-alias-state-error-primary)' },
])

const latexLanguage = StreamLanguage.define(stex)
const codeStyleExtensions = [lineNumbers(), syntaxHighlighting(latexHighlight), latexLanguage]

function insertSourceIndent(view) {
  const changes = view.state.changeByRange(range => ({
    changes: { from: range.from, to: range.to, insert: '  ' },
    range: EditorSelection.cursor(range.from + 2),
  }))
  view.dispatch(changes, { userEvent: 'input' })
  return true
}

/**
 * The single editing surface for LaTeX source. CodeMirror owns history,
 * selection, line measurement and wrapping; its optional extensions provide
 * LaTeX syntax colors, line numbers and Vim keybindings without remounting.
 */
export function SourceCodeEditor({
  initialValue, initialLine, highlight, ariaLabel,
  vimEnabled, wrapLines, sourceStyle,
  onView, onChange, onCursor, onScroll, onAltClick, onSave,
}) {
  const hostRef = React.useRef(null)
  const viewRef = React.useRef(null)
  const callbacksRef = React.useRef({ onView, onChange, onCursor, onScroll, onAltClick, onSave })
  callbacksRef.current = { onView, onChange, onCursor, onScroll, onAltClick, onSave }
  const vimCompartment = React.useMemo(() => new Compartment(), [])
  const wrapCompartment = React.useMemo(() => new Compartment(), [])
  const styleCompartment = React.useMemo(() => new Compartment(), [])
  const vimModeRef = React.useRef(vimEnabled)
  const wrapModeRef = React.useRef(wrapLines)
  const styleModeRef = React.useRef(sourceStyle)

  React.useEffect(() => {
    if (hostRef.current === null) return undefined
    const view = new EditorView({
      doc: initialValue,
      parent: hostRef.current,
      extensions: [
        vimCompartment.of(vimEnabled ? vim({ status: true }) : []),
        wrapCompartment.of(wrapLines ? EditorView.lineWrapping : []),
        styleCompartment.of(sourceStyle === 'code' ? codeStyleExtensions : []),
        drawSelection(),
        history(),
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
        keymap.of([...defaultKeymap, ...historyKeymap, { key: 'Tab', run: insertSourceIndent }]),
      ],
    })
    Vim.defineEx('write', 'w', () => { callbacksRef.current.onSave?.() })
    viewRef.current = view
    const handleScroll = () => {
      callbacksRef.current.onScroll?.(view.scrollDOM.scrollTop, view.scrollDOM.scrollLeft)
    }
    view.scrollDOM.addEventListener('scroll', handleScroll, { passive: true })
    const initialNumber = Math.max(1, Math.min(view.state.doc.lines, initialLine ?? 1))
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(initialNumber).from, { y: 'center' }) })
    if (highlight) view.dispatch({ effects: setSyncHighlight.of(highlight) })
    callbacksRef.current.onView?.({
      scrollToLine(line) {
        const number = Math.max(1, Math.min(view.state.doc.lines, line))
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(number).from, { y: 'center' }) })
      },
      scrollToTop() {
        view.scrollDOM.scrollTop = 0
        view.scrollDOM.scrollLeft = 0
      },
      restorePosition(line, column, scroll) {
        const number = Math.max(1, Math.min(view.state.doc.lines, Number.isInteger(line) ? line : 1))
        const docLine = view.state.doc.line(number)
        const offset = Math.max(0, Math.min(docLine.length, (Number.isInteger(column) ? column : 1) - 1))
        const position = docLine.from + offset
        view.dispatch({ selection: { anchor: position } })
        if (scroll && Number.isFinite(scroll.top) && Number.isFinite(scroll.left)) {
          view.scrollDOM.scrollTop = Math.max(0, scroll.top)
          view.scrollDOM.scrollLeft = Math.max(0, scroll.left)
        } else {
          view.dispatch({ effects: EditorView.scrollIntoView(position, { y: 'center' }) })
        }
      },
      focus() { view.focus() },
      requestMeasure() { view.requestMeasure() },
      selectRange(from, to) {
        const length = view.state.doc.length
        const start = Math.max(0, Math.min(length, from))
        const end = Math.max(start, Math.min(length, to))
        view.dispatch({
          selection: { anchor: start, head: end },
          effects: EditorView.scrollIntoView(start, { y: 'center' }),
        })
      },
      replaceRange(from, to, insert) {
        const length = view.state.doc.length
        const start = Math.max(0, Math.min(length, from))
        const end = Math.max(start, Math.min(length, to))
        view.dispatch({
          changes: { from: start, to: end, insert },
          selection: { anchor: start + insert.length },
          effects: EditorView.scrollIntoView(start, { y: 'center' }),
          userEvent: 'input.replace',
        })
      },
      replaceAllRanges(ranges, insert) {
        if (!Array.isArray(ranges) || ranges.length === 0) return
        view.dispatch({
          changes: ranges.map(range => ({ from: range.from, to: range.to, insert })).sort((left, right) => left.from - right.from),
          userEvent: 'input.replace',
        })
      },
    })
    return () => {
      viewRef.current = null
      callbacksRef.current.onView?.(null)
      view.scrollDOM.removeEventListener('scroll', handleScroll)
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

  React.useEffect(() => {
    if (vimModeRef.current === vimEnabled) return
    vimModeRef.current = vimEnabled
    const view = viewRef.current
    if (view === null) return
    view.dispatch({ effects: vimCompartment.reconfigure(vimEnabled ? vim({ status: true }) : []) })
  }, [vimEnabled, vimCompartment])

  React.useEffect(() => {
    if (wrapModeRef.current === wrapLines) return
    wrapModeRef.current = wrapLines
    const view = viewRef.current
    if (view === null) return
    view.dispatch({ effects: wrapCompartment.reconfigure(wrapLines ? EditorView.lineWrapping : []) })
  }, [wrapLines, wrapCompartment])

  React.useEffect(() => {
    if (styleModeRef.current === sourceStyle) return
    styleModeRef.current = sourceStyle
    const view = viewRef.current
    if (view === null) return
    view.dispatch({ effects: styleCompartment.reconfigure(sourceStyle === 'code' ? codeStyleExtensions : []) })
  }, [sourceStyle, styleCompartment])

  return <div ref={hostRef} className="dsh-texedit-code-cm" />
}
