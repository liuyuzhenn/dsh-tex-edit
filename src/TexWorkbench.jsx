import * as React from 'react'
import { bridgePost } from './texBridge.js'
import { SOURCE_THEMES, SOURCE_THEME_KEY, themeById, themeStyle } from './sourceThemes.js'
import { VimSourceEditor } from './VimSourceEditor.jsx'

const { useCallback, useEffect, useMemo, useRef, useState } = React
const PAD_TOP = 8
const SOURCE_FONT_SIZE_KEY = 'dsh-tex-edit:source-font-size'
const VIM_ENABLED_KEY = 'dsh-tex-edit:vim-mode'
const LEGACY_PREFERENCE_PREFIX = 'dsh-pdf-edit:'
const DEFAULT_SOURCE_FONT_SIZE = 12
const MIN_SOURCE_FONT_SIZE = 9
const MAX_SOURCE_FONT_SIZE = 24
const sourceLineHeight = size => Math.round(size * 1.65)

function readPreference(key) {
  try {
    const current = window.localStorage.getItem(key)
    if (current !== null) return current
    return window.localStorage.getItem(`${LEGACY_PREFERENCE_PREFIX}${key.slice('dsh-tex-edit:'.length)}`)
  } catch {
    return null
  }
}

function loadSourceFontSize() {
  try {
    const raw = readPreference(SOURCE_FONT_SIZE_KEY)
    if (raw !== null) {
      const size = Number(raw)
      if (Number.isFinite(size)) {
        return Math.min(MAX_SOURCE_FONT_SIZE, Math.max(MIN_SOURCE_FONT_SIZE, Math.round(size)))
      }
    }
  } catch {}
  return DEFAULT_SOURCE_FONT_SIZE
}

function loadVimEnabled() {
  try { return readPreference(VIM_ENABLED_KEY) === '1' } catch { return false }
}

function loadSourceTheme() {
  try {
    const saved = readPreference(SOURCE_THEME_KEY) ?? 'default'
    return themeById(saved === 'overleaf' ? 'warm-light' : saved)
  } catch { return SOURCE_THEMES[0] }
}

const pathKey = value => String(value).replace(/\\/g, '/').toLowerCase()

/**
 * Editable LaTeX source pane. It is intentionally a plain, dependency-free
 * textarea with a line-number gutter: small projects stay fast and the
 * SyncTeX line decorations only need one absolutely positioned highlight.
 */
export function TexWorkbench({ project, syncTarget, onForward, onCompiled, t, style }) {
  const files = project.files
  const rootFile = files.find(file => pathKey(file.path) === pathKey(project.rootTex)) ?? files[0]
  const [doc, setDoc] = useState({ path: rootFile?.path ?? '', relative: rootFile?.relative ?? '', content: '', saved: '', mtimeMs: 0 })
  const [activeFile, setActiveFile] = useState(rootFile ?? null)
  const [status, setStatus] = useState({ kind: 'loading', text: t('texLoading') })
  const [compiling, setCompiling] = useState(false)
  const [highlight, setHighlight] = useState(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [fontSize, setFontSize] = useState(loadSourceFontSize)
  const [sourceTheme, setSourceTheme] = useState(loadSourceTheme)
  const [vimEnabled, setVimEnabled] = useState(loadVimEnabled)
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const lineHeight = sourceLineHeight(fontSize)
  const textareaRef = useRef(null)
  const gutterRef = useRef(null)
  const docRef = useRef(doc)
  const activeRef = useRef(activeFile)
  const lineHeightRef = useRef(lineHeight)
  const pendingFontScrollRef = useRef(null)
  const cmApiRef = useRef(null)
  const loadSeq = useRef(0)
  docRef.current = doc
  activeRef.current = activeFile
  lineHeightRef.current = lineHeight

  const scrollToLine = useCallback((line) => {
    if (cmApiRef.current !== null) {
      cmApiRef.current.scrollToLine(line)
      return
    }
    const area = textareaRef.current
    if (area === null) return
    const top = Math.max(0, PAD_TOP + (line - 1) * lineHeightRef.current - area.clientHeight * 0.34)
    area.scrollTop = top
    setScrollTop(area.scrollTop)
  }, [])

  const loadFile = useCallback(async (file, target) => {
    const seq = ++loadSeq.current
    setStatus({ kind: 'loading', text: t('texOpening', { file: file.relative }) })
    try {
      const data = await bridgePost('/read', { path: file.path })
      if (seq !== loadSeq.current) return false
      const next = { path: file.path, relative: file.relative, content: data.content, saved: data.content, mtimeMs: data.mtimeMs }
      docRef.current = next
      setDoc(next)
      setActiveFile(file)
      activeRef.current = file
      setScrollTop(0)
      setStatus({ kind: 'idle', text: '' })
      if (target) {
        setHighlight({ line: target.line, endLine: target.endLine, nonce: Date.now() })
        setCursor({ line: target.line, column: 1 })
        requestAnimationFrame(() => requestAnimationFrame(() => scrollToLine(target.line)))
      } else {
        setHighlight(null)
        setCursor({ line: 1, column: 1 })
        if (textareaRef.current !== null) textareaRef.current.scrollTop = 0
      }
      return true
    } catch (error) {
      if (seq === loadSeq.current) setStatus({ kind: 'error', text: t('texLoadFailed', { message: String(error?.message ?? error) }) })
      return false
    }
  }, [scrollToLine, t])

  const saveCurrent = useCallback(async () => {
    const snapshot = docRef.current
    if (snapshot.path === '' || snapshot.content === snapshot.saved) return true
    try {
      const data = await bridgePost('/save', { path: snapshot.path, content: snapshot.content })
      setDoc(current => current.path === snapshot.path
        ? { ...current, saved: snapshot.content, mtimeMs: data.mtimeMs }
        : current)
      setStatus({ kind: 'ok', text: t('texSaved', { file: snapshot.relative }) })
      return true
    } catch (error) {
      setStatus({ kind: 'error', text: t('texSaveFailed', { message: String(error?.message ?? error) }) })
      return false
    }
  }, [t])

  useEffect(() => {
    if (rootFile !== undefined) void loadFile(rootFile, null)
    // Project identity is the root path; a compile does not recreate the pane.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.rootTex])

  useEffect(() => {
    if (!syncTarget || syncTarget.nonce === undefined) return
    let cancelled = false
    const targetFile = files.find(file => pathKey(file.path) === pathKey(syncTarget.file))
      ?? files.find(file => pathKey(file.relative) === pathKey(syncTarget.file))
    if (targetFile === undefined) return
    void (async () => {
      if (pathKey(docRef.current.path) !== pathKey(targetFile.path)) {
        if (docRef.current.content !== docRef.current.saved) {
          const saved = await saveCurrent()
          if (!saved || cancelled) return
        }
        await loadFile(targetFile, { line: syncTarget.line, endLine: syncTarget.endLine ?? syncTarget.line })
      } else {
        setHighlight({ line: syncTarget.line, endLine: syncTarget.endLine ?? syncTarget.line, nonce: syncTarget.nonce })
        setCursor({ line: syncTarget.line, column: 1 })
        requestAnimationFrame(() => requestAnimationFrame(() => scrollToLine(syncTarget.line)))
      }
    })()
    return () => { cancelled = true }
  }, [syncTarget, files, loadFile, saveCurrent, scrollToLine])

  const switchFile = async (file) => {
    if (pathKey(file.path) === pathKey(docRef.current.path)) return
    if (docRef.current.content !== docRef.current.saved) {
      const saved = await saveCurrent()
      if (!saved) return
    }
    await loadFile(file, null)
  }

  const compile = async () => {
    if (compiling) return
    if (!(await saveCurrent())) return
    setCompiling(true)
    setStatus({ kind: 'info', text: t('texCompiling') })
    try {
      const result = await bridgePost('/compile', { rootTex: project.rootTex })
      if (!result.ok) {
        setStatus({
          kind: 'error',
          text: t('texCompileFailed', { code: result.exitCode }),
          detail: String(result.output ?? '').slice(-2600),
        })
        return
      }
      setStatus({ kind: 'ok', text: t('texCompiled') })
      await onCompiled?.(result)
    } catch (error) {
      setStatus({ kind: 'error', text: t('texCompileFailed', { code: '?' }), detail: String(error?.message ?? error) })
    } finally {
      setCompiling(false)
    }
  }

  const updateCursor = () => {
    const area = textareaRef.current
    if (area === null) return undefined
    const before = docRef.current.content.slice(0, area.selectionStart)
    const pieces = before.split('\n')
    const line = pieces.length
    const column = pieces[pieces.length - 1].length + 1
    setCursor(previous => previous.line === line && previous.column === column ? previous : { line, column })
    return line
  }

  // Source → PDF is an explicit Alt+click gesture. Moving the caret, typing,
  // or an ordinary click only updates the line/column indicator.
  const handleEditorClick = (event) => {
    const line = updateCursor()
    if (!event.altKey || line === undefined || activeRef.current === null || activeRef.current.ext !== 'tex') return
    void onForward?.(activeRef.current.path, line)
  }

  const changeFontSize = (delta) => {
    const next = Math.min(MAX_SOURCE_FONT_SIZE, Math.max(MIN_SOURCE_FONT_SIZE, fontSize + delta))
    if (next === fontSize) return
    const area = textareaRef.current
    if (area !== null && !vimEnabled) {
      const top = area.scrollTop
      pendingFontScrollRef.current = {
        topLine: Math.max(1, Math.floor(Math.max(0, top - PAD_TOP) / lineHeight) + 1),
        atTop: top <= 0,
      }
    }
    setFontSize(next)
  }

  useEffect(() => {
    const pending = pendingFontScrollRef.current
    pendingFontScrollRef.current = null
    const area = textareaRef.current
    if (pending === null || area === null) return
    area.scrollTop = pending.atTop ? 0 : PAD_TOP + (pending.topLine - 1) * lineHeight
    setScrollTop(area.scrollTop)
  }, [lineHeight])

  useEffect(() => {
    try { window.localStorage.setItem(SOURCE_FONT_SIZE_KEY, String(fontSize)) } catch {}
  }, [fontSize])

  useEffect(() => {
    try { window.localStorage.setItem(SOURCE_THEME_KEY, sourceTheme.id) } catch {}
  }, [sourceTheme])

  useEffect(() => {
    try { window.localStorage.setItem(VIM_ENABLED_KEY, vimEnabled ? '1' : '0') } catch {}
  }, [vimEnabled])

  useEffect(() => {
    if (vimEnabled) cmApiRef.current?.requestMeasure()
  }, [fontSize, vimEnabled])

  useEffect(() => {
    if (vimEnabled || textareaRef.current === null) return
    const lines = docRef.current.content.split('\n')
    const index = Math.max(0, Math.min(lines.length - 1, cursor.line - 1))
    let offset = 0
    for (let i = 0; i < index; i++) offset += lines[i].length + 1
    offset += Math.min(Math.max(0, cursor.column - 1), lines[index].length)
    textareaRef.current.setSelectionRange(offset, offset)
    // Only restore the caret when returning from CodeMirror, not on every cursor update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vimEnabled])

  const onKeyDown = (event) => {
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      const area = event.currentTarget
      const start = area.selectionStart
      const end = area.selectionEnd
      const next = `${doc.content.slice(0, start)}  ${doc.content.slice(end)}`
      setDoc(current => ({ ...current, content: next }))
      requestAnimationFrame(() => {
        area.selectionStart = area.selectionEnd = start + 2
      })
      return
    }
  }

  const lineCount = useMemo(() => doc.content.split('\n').length, [doc.content])
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveCurrent()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saveCurrent])

  const dirty = doc.content !== doc.saved
  const highlightTop = highlight === null ? 0 : PAD_TOP + (Math.max(1, highlight.line) - 1) * lineHeight - scrollTop
  const highlightHeight = highlight === null ? 0 : (Math.max(1, highlight.endLine - highlight.line + 1)) * lineHeight
  const activeLines = highlight === null
    ? null
    : { start: Math.max(1, highlight.line), end: Math.max(highlight.line, highlight.endLine) }
  const editorStyle = {
    ...style,
    ...themeStyle(sourceTheme),
    '--dsh-src-font-size': `${fontSize}px`,
    '--dsh-src-line-height': `${lineHeight}px`,
    colorScheme: sourceTheme.id === 'default' ? undefined : (sourceTheme.dark ? 'dark' : 'light'),
  }

  return (
    <section className="dsh-texedit-code" style={editorStyle} data-source-theme={sourceTheme.id}
      aria-label={t('texSourcePanel')}>
      <div className="dsh-texedit-code-toolbar">
        <span className="dsh-texedit-code-heading">{t('texSourceTitle')}</span>
        {dirty && <span className="dsh-texedit-code-dirty" title={t('texDirtyHint')}>● {t('texUnsaved')}</span>}
        <span className="dsh-texview-tools-spacer" />
        <label className="dsh-texedit-theme-control" title={t('texThemeHint')}>
          <span className="dsh-texedit-theme-label">{t('texThemeLabel')}</span>
          <select className="dsh-texedit-theme-select" aria-label={t('texThemeAria')}
            value={sourceTheme.id} onChange={event => setSourceTheme(themeById(event.target.value))}>
            {SOURCE_THEMES.map(theme => <option key={theme.id} value={theme.id}>{t(theme.labelKey)}</option>)}
          </select>
        </label>
        <div className="dsh-texedit-fontsize" role="group" aria-label={t('texFontGroup')}>
          <button type="button" className="dsh-texedit-font-btn" aria-label={t('texFontDecrease')}
            title={t('texFontHint', { size: fontSize })} disabled={fontSize <= MIN_SOURCE_FONT_SIZE}
            onClick={() => changeFontSize(-1)}>A−</button>
          <output className="dsh-texedit-fontsize-value" title={t('texFontHint', { size: fontSize })}>
            {t('texFontValue', { size: fontSize })}
          </output>
          <button type="button" className="dsh-texedit-font-btn" aria-label={t('texFontIncrease')}
            title={t('texFontHint', { size: fontSize })} disabled={fontSize >= MAX_SOURCE_FONT_SIZE}
            onClick={() => changeFontSize(1)}>A+</button>
        </div>
        <button type="button" className="dsh-texedit-vim-toggle" aria-pressed={vimEnabled}
          aria-label={t('texVimAria')} title={vimEnabled ? t('texVimOnHint') : t('texVimOffHint')}
          onClick={() => setVimEnabled(value => !value)}>{t('texVimLabel')}</button>
        <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small" disabled={!dirty || compiling}
          title={t('texSaveHint')} onClick={() => void saveCurrent()}>{t('texSave')}</button>
        <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
          disabled={compiling} title={t('texCompileHint')} onClick={() => void compile()}>
          {compiling ? t('texCompilingShort') : t('texCompile')}
        </button>
      </div>
      <div className="dsh-texedit-code-tabs" role="tablist" aria-label={t('texSourceFiles')}>
        {files.map(file => (
          <button type="button" role="tab" key={file.path} className="dsh-texedit-code-tab"
            aria-selected={pathKey(file.path) === pathKey(activeFile?.path)}
            title={file.relative} onClick={() => void switchFile(file)}>
            {file.relative}{pathKey(file.path) === pathKey(doc.path) && dirty ? ' ●' : ''}
          </button>
        ))}
      </div>
      <div className="dsh-texedit-code-main">
        {vimEnabled ? (
          <VimSourceEditor key={doc.path} initialValue={doc.content} initialLine={cursor.line}
            highlight={highlight} ariaLabel={t('texEditorLabel', { file: doc.relative })}
            onView={api => { cmApiRef.current = api }}
            onChange={value => setDoc(current => current.content === value ? current : { ...current, content: value })}
            onCursor={(line, column) => setCursor(previous => previous.line === line && previous.column === column ? previous : { line, column })}
            onSave={() => { void saveCurrent() }}
            onAltClick={(line) => {
              if (activeRef.current !== null && activeRef.current.ext === 'tex') {
                void onForward?.(activeRef.current.path, line)
              }
            }} />
        ) : (
          <>
            <div className="dsh-texedit-code-gutter" aria-hidden="true" ref={gutterRef}
              style={{ fontSize: Math.max(10, fontSize - 1), lineHeight: `${lineHeight}px` }}>
              <div className="dsh-texedit-code-gutter-inner" style={{ transform: `translateY(${-scrollTop}px)` }}>
                {Array.from({ length: lineCount }, (_, index) => (
                  <div className="dsh-texedit-code-lineno" key={index}
                    data-active={activeLines !== null && index + 1 >= activeLines.start && index + 1 <= activeLines.end ? 'true' : undefined}
                    style={{ height: lineHeight }}>{index + 1}</div>
                ))}
              </div>
            </div>
            <div className="dsh-texedit-code-edit">
              {highlight !== null && (
                <div className="dsh-texedit-code-highlight" aria-hidden="true"
                  style={{ top: highlightTop, height: highlightHeight }} />
              )}
              <textarea ref={textareaRef} className="dsh-texedit-code-input" wrap="off"
                aria-label={t('texEditorLabel', { file: doc.relative })}
                title={t('texAltClickHint')}
                spellCheck={false} autoCapitalize="off" autoCorrect="off" value={doc.content}
                onChange={event => setDoc(current => ({ ...current, content: event.target.value }))}
                onScroll={event => setScrollTop(event.currentTarget.scrollTop)}
                onKeyDown={onKeyDown} onKeyUp={updateCursor} onClick={handleEditorClick} onSelect={updateCursor}
                style={{ paddingTop: PAD_TOP, lineHeight: `${lineHeight}px`, fontSize: `${fontSize}px` }} />
            </div>
          </>
        )}
      </div>
      <div className="dsh-texedit-code-status" data-kind={status.kind} role={status.kind === 'error' ? 'alert' : undefined}>
        <div className="dsh-texedit-code-statusline" title={status.text ? undefined : t('texAltClickHint')}>
          <span className="dsh-texedit-code-message">{status.text || t('texAltHint')}</span>
          <span className="dsh-texedit-code-cursor">{t('texCursor', { line: cursor.line, column: cursor.column })}</span>
        </div>
        {status.detail && <pre className="dsh-texedit-code-log">{status.detail}</pre>}
      </div>
    </section>
  )
}
