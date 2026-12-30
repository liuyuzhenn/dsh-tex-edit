import * as React from 'react'
import { Compartment, EditorSelection, EditorState, Transaction } from '@codemirror/state'
import {
  EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter,
  keymap, lineNumbers,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, toggleComment as toggleCommentCommand } from '@codemirror/commands'
import {
  HighlightStyle, StreamLanguage, foldAll, foldedRanges, foldGutter, foldKeymap, foldService,
  syntaxHighlighting, toggleFold, unfoldAll, unfoldCode,
} from '@codemirror/language'
import {
  acceptCompletion, autocompletion, completionStatus, snippetCompletion, startCompletion,
} from '@codemirror/autocomplete'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { tags as highlightTags } from '@lezer/highlight'
import { Vim, vim } from '@replit/codemirror-vim'
import {
  LATEX_BOLD_WRAPPERS, LATEX_ITALIC_WRAPPERS, latexEmphasisChange,
} from './latexFormatting.js'
import { environmentNameSyncChange } from './environmentSync.js'
import { latexFoldRanges } from './latexFolding.js'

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
const codeStyleExtensions = [
  lineNumbers(),
  foldGutter({ openText: '▾', closedText: '▸' }),
  syntaxHighlighting(latexHighlight),
]

const latexFoldCache = new WeakMap()
const latexFoldService = foldService.of((state, lineStart) => {
  const doc = state.doc
  let folds = latexFoldCache.get(doc)
  if (folds === undefined) {
    folds = new Map(latexFoldRanges(doc.toString()).map(range => [range.fromLine, range.toLine]))
    latexFoldCache.set(doc, folds)
  }
  const line = doc.lineAt(lineStart)
  const toLine = folds.get(line.number - 1)
  if (toLine === undefined) return null
  return { from: line.to, to: doc.line(toLine + 1).to }
})

function vimFoldView(cm) {
  return cm?.cm6 ?? null
}

function revealFoldCursor(view) {
  const state = view.state
  const head = state.selection.main.head
  let containing = null
  foldedRanges(state).between(0, state.doc.length, (from, to) => {
    if (from <= head && head <= to && (containing === null || from < containing.from)) {
      containing = { from, to }
    }
  })
  if (containing === null) return
  const headLine = state.doc.lineAt(head).number
  const startLine = state.doc.lineAt(containing.from).number
  if (headLine === startLine) return
  view.dispatch({ selection: { anchor: state.doc.line(startLine).from } })
}

function vimFoldToggle(cm) {
  const view = vimFoldView(cm)
  if (view === null) return
  toggleFold(view)
  revealFoldCursor(view)
}

function vimFoldClose(cm) {
  const view = vimFoldView(cm)
  if (view === null) return
  const line = view.lineBlockAt(view.state.selection.main.head)
  let folded = false
  foldedRanges(view.state).between(line.from, line.to, () => { folded = true })
  if (!folded) {
    toggleFold(view)
    revealFoldCursor(view)
  }
}

function vimFoldOpen(cm) {
  const view = vimFoldView(cm)
  if (view !== null) unfoldCode(view)
}

function vimFoldCloseAll(cm) {
  const view = vimFoldView(cm)
  if (view === null) return
  foldAll(view)
  revealFoldCursor(view)
}

function vimFoldOpenAll(cm) {
  const view = vimFoldView(cm)
  if (view !== null) unfoldAll(view)
}

Vim.defineAction('texFoldToggle', vimFoldToggle)
Vim.defineAction('texFoldClose', vimFoldClose)
Vim.defineAction('texFoldOpen', vimFoldOpen)
Vim.defineAction('texFoldCloseAll', vimFoldCloseAll)
Vim.defineAction('texFoldOpenAll', vimFoldOpenAll)
Vim.mapCommand('za', 'action', 'texFoldToggle', {}, { context: 'normal' })
Vim.mapCommand('zc', 'action', 'texFoldClose', {}, { context: 'normal' })
Vim.mapCommand('zo', 'action', 'texFoldOpen', {}, { context: 'normal' })
Vim.mapCommand('zM', 'action', 'texFoldCloseAll', {}, { context: 'normal' })
Vim.mapCommand('zR', 'action', 'texFoldOpenAll', {}, { context: 'normal' })

function insertSourceIndent(view) {
  const changes = view.state.changeByRange(range => ({
    changes: { from: range.from, to: range.to, insert: '  ' },
    range: EditorSelection.cursor(range.from + 2),
  }))
  view.dispatch(changes, { userEvent: 'input' })
  return true
}

function lineHasComment(text) {
  for (let index = 0; index < text.length; index++) {
    if (text[index] !== '%') continue
    let backslashes = 0
    for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor--) backslashes++
    if (backslashes % 2 === 0) return true
  }
  return false
}

function hasLatexCompletionContext(state, pos) {
  const doc = state.doc
  const line = doc.lineAt(pos)
  const lineBefore = doc.sliceString(line.from, pos)
  if (lineHasComment(lineBefore)) return false
  if (/(?:^|[^\\])\\[A-Za-z@]*$/.test(lineBefore)) return true
  const before = doc.sliceString(0, pos)
  return /\\[A-Za-z@]+\*?(?:\s*\[[^\]]*\])*\s*\{[^{}]*$/.test(before)
}

function shouldRequestCompletion(context) {
  return context.explicit || hasLatexCompletionContext(context.state, context.pos)
}

function handleSourceTab(view) {
  if (completionStatus(view.state) === 'active' && acceptCompletion(view)) return true
  if (hasLatexCompletionContext(view.state, view.state.selection.main.head)) {
    return startCompletion(view)
  }
  return insertSourceIndent(view)
}

function completionType(kind) {
  if (kind === 14) return 'keyword'
  if (kind === 15) return 'snippet'
  if (kind === 17) return 'file'
  if (kind === 9) return 'namespace'
  if (kind === 7) return 'class'
  if (kind === 3) return 'function'
  return 'text'
}

/**
 * The single editing surface for LaTeX source. CodeMirror owns history,
 * selection, line measurement and wrapping; its optional extensions provide
 * LaTeX syntax colors, line numbers and Vim keybindings without remounting.
 */
export function SourceCodeEditor({
  initialValue, initialLine, ariaLabel,
  vimEnabled, wrapLines, sourceStyle,
  onView, onChange, onCursor, onScroll, onAltClick, onJumpToPdf, onSave, onComplete,
}) {
  const hostRef = React.useRef(null)
  const viewRef = React.useRef(null)
  const callbacksRef = React.useRef({ onView, onChange, onCursor, onScroll, onAltClick, onJumpToPdf, onSave, onComplete })
  callbacksRef.current = { onView, onChange, onCursor, onScroll, onAltClick, onJumpToPdf, onSave, onComplete }
  const vimCompartment = React.useMemo(() => new Compartment(), [])
  const wrapCompartment = React.useMemo(() => new Compartment(), [])
  const styleCompartment = React.useMemo(() => new Compartment(), [])
  const vimModeRef = React.useRef(vimEnabled)
  const wrapModeRef = React.useRef(wrapLines)
  const styleModeRef = React.useRef(sourceStyle)

  React.useEffect(() => {
    if (hostRef.current === null) return undefined
    const completeLatex = async (context) => {
      if (!shouldRequestCompletion(context)) return null
      const onComplete = callbacksRef.current.onComplete
      if (typeof onComplete !== 'function') return null
      context.addEventListener('abort', () => {}, { onDocChange: true })
      const doc = context.state.doc
      const line = doc.lineAt(context.pos)
      let result
      try {
        result = await onComplete({
          document: doc.toString(),
          position: { line: line.number - 1, character: context.pos - line.from },
        })
      } catch {
        return null
      }
      if (context.aborted) return null
      if (result === null || result === undefined || !Array.isArray(result.items)) return null
      const from = Number.isInteger(result.from) ? result.from : null
      if (from === null || from < 0 || from > context.pos) return null
      const options = []
      for (const item of result.items) {
        if (item === null || typeof item !== 'object') continue
        if (typeof item.label !== 'string' || item.label.length === 0) continue
        const insertText = typeof item.insertText === 'string' ? item.insertText : item.label
        const type = completionType(item.kind)
        const detail = typeof item.detail === 'string' && item.detail.length > 0 ? item.detail : undefined
        if (item.snippet === true) {
          options.push(snippetCompletion(insertText, { label: item.label, type, detail }))
        } else {
          const option = { label: item.label, type, ...(detail === undefined ? {} : { detail }) }
          if (insertText !== item.label) option.apply = insertText
          options.push(option)
        }
      }
      return options.length > 0 ? { from, options } : null
    }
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
        // The LaTeX streaming mode also supplies the `%` comment metadata used
        // by toggleComment. Keep it active in the plain-text appearance too.
        latexLanguage,
        latexFoldService,
        autocompletion({
          override: [completeLatex],
          activateOnTyping: true,
          maxRenderedOptions: 80,
          tooltipClass: () => 'dsh-texedit-completion-tooltip',
        }),
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel, spellcheck: 'false' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const next = update.state.doc.toString()
            callbacksRef.current.onChange(next)
            const head = update.state.selection.main.head
            const line = update.state.doc.lineAt(head)
            const lineBefore = update.state.sliceDoc(line.from, head)
            if (/\\(?:begin|end)\s*\{[^{}]*$/.test(lineBefore)) {
              const sync = environmentNameSyncChange(update.startState, update.state, update.changes, head)
              if (sync !== null) {
                update.view.dispatch({
                  changes: sync,
                  annotations: Transaction.addToHistory.of(false),
                })
              }
            }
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
        keymap.of([
          { key: 'Mod-/', run: toggleCommentCommand },
          ...defaultKeymap, ...historyKeymap, ...foldKeymap,
          { key: 'Tab', run: handleSourceTab },
        ]),
      ],
    })
    Vim.defineEx('write', 'w', () => { callbacksRef.current.onSave?.() })
    viewRef.current = view
    const handleScroll = () => {
      callbacksRef.current.onScroll?.(view.scrollDOM.scrollTop, view.scrollDOM.scrollLeft)
    }
    view.scrollDOM.addEventListener('scroll', handleScroll, { passive: true })
    const onCommentKeyDown = (event) => {
      if (event.defaultPrevented || event.repeat || event.altKey || !(event.ctrlKey || event.metaKey)) return
      if (event.code !== 'Slash' && event.code !== 'NumpadDivide' && event.key !== '/') return
      if (!view.dom.contains(document.activeElement)) return
      event.preventDefault()
      event.stopPropagation()
      toggleCommentCommand(view)
    }
    // Capture the shortcut before Vim or an in-page input handler can consume
    // it. The command remains scoped to the editor while it owns focus.
    window.addEventListener('keydown', onCommentKeyDown, true)
    const onEditorShortcutKeyDown = (event) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.shiftKey
        || !(event.ctrlKey || event.metaKey)) return
      if (!view.dom.contains(document.activeElement)) return
      const lowerKey = event.key.toLowerCase()
      if (event.code === 'KeyL' || lowerKey === 'l') {
        event.preventDefault()
        event.stopPropagation()
        const line = view.state.doc.lineAt(view.state.selection.main.head).number
        callbacksRef.current.onJumpToPdf?.(line)
        return
      }
      const key = event.code === 'KeyB' || lowerKey === 'b'
        ? 'b'
        : event.code === 'KeyI' || lowerKey === 'i' ? 'i' : null
      if (key === null) return
      event.preventDefault()
      event.stopPropagation()
      const change = latexEmphasisChange(
        view.state,
        view.state.selection.main,
        key === 'b' ? LATEX_BOLD_WRAPPERS : LATEX_ITALIC_WRAPPERS,
      )
      view.dispatch({ ...change, userEvent: 'input' })
    }
    // Ctrl/Cmd+L, Ctrl/Cmd+B and Ctrl/Cmd+I must win over Vim's own bindings too.
    window.addEventListener('keydown', onEditorShortcutKeyDown, true)
    const initialNumber = Math.max(1, Math.min(view.state.doc.lines, initialLine ?? 1))
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(initialNumber).from, { y: 'center' }) })
    callbacksRef.current.onView?.({
      toggleComment() {
        return toggleCommentCommand(view)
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
      window.removeEventListener('keydown', onCommentKeyDown, true)
      window.removeEventListener('keydown', onEditorShortcutKeyDown, true)
      view.destroy()
    }
    // This component is remounted with key={doc.path} for each source file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
