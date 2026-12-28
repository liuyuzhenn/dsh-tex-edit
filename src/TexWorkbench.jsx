import * as React from 'react'
import { bridgePost } from './texBridge.js'
import { SOURCE_THEMES, SOURCE_THEME_KEY, themeById, themeStyle } from './sourceThemes.js'
import { SOURCE_CJK_FONT_KEY, SOURCE_CJK_FONTS, SOURCE_LATIN_FONT_KEY, SOURCE_LATIN_FONTS, sourceFontById } from './sourceFonts.js'
import { SourceCodeEditor } from './SourceEditor.jsx'

const { useCallback, useEffect, useRef, useState } = React
const SOURCE_FONT_SIZE_KEY = 'dsh-tex-edit:source-font-size'
const VIM_ENABLED_KEY = 'dsh-tex-edit:vim-mode'
const SOURCE_STYLE_KEY = 'dsh-tex-edit:source-style'
const WRAP_LINES_KEY = 'dsh-tex-edit:wrap-lines'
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

function loadSourceStyle() {
  try { return readPreference(SOURCE_STYLE_KEY) === 'text' ? 'text' : 'code' } catch { return 'code' }
}

function loadWrapLines() {
  try {
    const saved = readPreference(WRAP_LINES_KEY)
    if (saved === '0' || saved === 'false') return false
  } catch {}
  return true
}

function loadSourceLatinFont() {
  try { return sourceFontById(SOURCE_LATIN_FONTS, readPreference(SOURCE_LATIN_FONT_KEY)).id } catch { return SOURCE_LATIN_FONTS[0].id }
}

function loadSourceCjkFont() {
  try { return sourceFontById(SOURCE_CJK_FONTS, readPreference(SOURCE_CJK_FONT_KEY)).id } catch { return SOURCE_CJK_FONTS[0].id }
}

const pathKey = value => String(value).replace(/\\/g, '/').toLowerCase()

/**
 * Editable LaTeX source pane. CodeMirror owns the source view, sync line
 * decorations, optional syntax colors/wrapping and optional Vim keybindings.
 */
export function TexWorkbench({ project, syncTarget, onForward, onCompiled, t, style }) {
  const files = project.files
  const rootFile = files.find(file => pathKey(file.path) === pathKey(project.rootTex)) ?? files[0]
  const [doc, setDoc] = useState({ path: rootFile?.path ?? '', relative: rootFile?.relative ?? '', content: '', saved: '', mtimeMs: 0 })
  const [activeFile, setActiveFile] = useState(rootFile ?? null)
  const [status, setStatus] = useState({ kind: 'loading', text: t('texLoading') })
  const [compiling, setCompiling] = useState(false)
  const [highlight, setHighlight] = useState(null)
  const [fontSize, setFontSize] = useState(loadSourceFontSize)
  const [sourceTheme, setSourceTheme] = useState(loadSourceTheme)
  const [sourceStyle, setSourceStyle] = useState(loadSourceStyle)
  const [wrapLines, setWrapLines] = useState(loadWrapLines)
  const [latinFontId, setLatinFontId] = useState(loadSourceLatinFont)
  const [cjkFontId, setCjkFontId] = useState(loadSourceCjkFont)
  const [vimEnabled, setVimEnabled] = useState(loadVimEnabled)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const lineHeight = sourceLineHeight(fontSize)
  const latinFont = sourceFontById(SOURCE_LATIN_FONTS, latinFontId)
  const cjkFont = sourceFontById(SOURCE_CJK_FONTS, cjkFontId)
  const docRef = useRef(doc)
  const activeRef = useRef(activeFile)
  const cmApiRef = useRef(null)
  const settingsButtonRef = useRef(null)
  const settingsPanelRef = useRef(null)
  const loadSeq = useRef(0)
  docRef.current = doc
  activeRef.current = activeFile

  const scrollToLine = useCallback((line) => {
    cmApiRef.current?.scrollToLine(line)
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
      setStatus({ kind: 'idle', text: '' })
      if (target) {
        setHighlight({ line: target.line, endLine: target.endLine, nonce: Date.now() })
        setCursor({ line: target.line, column: 1 })
        requestAnimationFrame(() => requestAnimationFrame(() => scrollToLine(target.line)))
      } else {
        setHighlight(null)
        setCursor({ line: 1, column: 1 })
        cmApiRef.current?.scrollToTop()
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

  const changeFontSize = (delta) => {
    const next = Math.min(MAX_SOURCE_FONT_SIZE, Math.max(MIN_SOURCE_FONT_SIZE, fontSize + delta))
    if (next === fontSize) return
    setFontSize(next)
  }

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
    try { window.localStorage.setItem(SOURCE_STYLE_KEY, sourceStyle) } catch {}
  }, [sourceStyle])

  useEffect(() => {
    try { window.localStorage.setItem(WRAP_LINES_KEY, wrapLines ? '1' : '0') } catch {}
  }, [wrapLines])

  useEffect(() => {
    try { window.localStorage.setItem(SOURCE_LATIN_FONT_KEY, latinFontId) } catch {}
  }, [latinFontId])

  useEffect(() => {
    try { window.localStorage.setItem(SOURCE_CJK_FONT_KEY, cjkFontId) } catch {}
  }, [cjkFontId])

  useEffect(() => {
    cmApiRef.current?.requestMeasure()
  }, [fontSize, sourceStyle, wrapLines, latinFontId, cjkFontId])

  useEffect(() => {
    if (!settingsOpen) return undefined
    const onPointerDown = (event) => {
      if (settingsButtonRef.current?.contains(event.target) || settingsPanelRef.current?.contains(event.target)) return
      setSettingsOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      setSettingsOpen(false)
      settingsButtonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [settingsOpen])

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
  const editorStyle = {
    ...style,
    ...themeStyle(sourceTheme),
    '--dsh-src-font-size': `${fontSize}px`,
    '--dsh-src-line-height': `${lineHeight}px`,
    '--dsh-src-font-latin': latinFont.family,
    '--dsh-src-font-cjk': cjkFont.family,
    colorScheme: sourceTheme.id === 'default' ? undefined : (sourceTheme.dark ? 'dark' : 'light'),
  }

  return (
    <section className="dsh-texedit-code" style={editorStyle} data-source-theme={sourceTheme.id}
      data-source-style={sourceStyle} data-wrap-lines={wrapLines ? 'true' : 'false'}
      data-latin-font={latinFontId} data-cjk-font={cjkFontId} aria-label={t('texSourcePanel')}>
      <div className="dsh-texedit-code-toolbar">
        <button type="button" ref={settingsButtonRef} className="dsh-texedit-settings-toggle"
          aria-expanded={settingsOpen} aria-controls="dsh-texedit-source-settings"
          aria-label={t('texSettingsButton')} title={t('texSettingsHint')}
          onClick={() => setSettingsOpen(open => !open)}>
          <svg className="dsh-texedit-settings-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
        {dirty && <span className="dsh-texedit-code-dirty" title={t('texDirtyHint')}>● {t('texUnsaved')}</span>}
        <span className="dsh-texview-tools-spacer" />
        <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small" disabled={!dirty || compiling}
          title={t('texSaveHint')} onClick={() => void saveCurrent()}>{t('texSave')}</button>
        <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary dsh-texedit-compile-btn"
          disabled={compiling} title={t('texCompileHint')} onClick={() => void compile()}>
          {compiling ? t('texCompilingShort') : t('texCompile')}
        </button>
      </div>
      {settingsOpen && (
        <div ref={settingsPanelRef} id="dsh-texedit-source-settings"
          className="dsh-texedit-settings-panel" role="dialog" aria-label={t('texSettingsTitle')}>
          <div className="dsh-texedit-settings-row">
            <span className="dsh-texedit-settings-label">{t('texThemeLabel')}</span>
            <select className="dsh-texedit-theme-select" aria-label={t('texThemeAria')}
              title={t('texThemeHint')} value={sourceTheme.id}
              onChange={event => setSourceTheme(themeById(event.target.value))}>
              {SOURCE_THEMES.map(theme => <option key={theme.id} value={theme.id}>{t(theme.labelKey)}</option>)}
            </select>
          </div>
          <div className="dsh-texedit-settings-row">
            <span className="dsh-texedit-settings-label">{t('texFontLabel')}</span>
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
          </div>
          <div className="dsh-texedit-settings-row">
            <span className="dsh-texedit-settings-label">{t('texLatinFontLabel')}</span>
            <select className="dsh-texedit-theme-select" aria-label={t('texLatinFontAria')}
              value={latinFontId} onChange={event => setLatinFontId(event.target.value)}>
              {SOURCE_LATIN_FONTS.map(font => <option key={font.id} value={font.id}>{font.label}</option>)}
            </select>
          </div>
          <div className="dsh-texedit-settings-row">
            <span className="dsh-texedit-settings-label">{t('texCjkFontLabel')}</span>
            <select className="dsh-texedit-theme-select" aria-label={t('texCjkFontAria')}
              value={cjkFontId} onChange={event => setCjkFontId(event.target.value)}>
              {SOURCE_CJK_FONTS.map(font => <option key={font.id} value={font.id}>{font.label}</option>)}
            </select>
          </div>
          <div className="dsh-texedit-settings-row">
            <span className="dsh-texedit-settings-label">{t('texStyleLabel')}</span>
            <select className="dsh-texedit-theme-select" aria-label={t('texStyleAria')}
              title={t('texStyleHint')} value={sourceStyle}
              onChange={event => setSourceStyle(event.target.value)}>
              <option value="code">{t('texStyleCode')}</option>
              <option value="text">{t('texStyleText')}</option>
            </select>
          </div>
          <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row" title={t('texWrapHint')}>
            <span className="dsh-texedit-settings-label">{t('texWrapLabel')}</span>
            <input type="checkbox" role="switch" className="dsh-texedit-switch"
              aria-label={t('texWrapAria')} checked={wrapLines}
              onChange={event => setWrapLines(event.target.checked)} />
          </label>
          <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row"
            title={vimEnabled ? t('texVimOnHint') : t('texVimOffHint')}>
            <span className="dsh-texedit-settings-label">{t('texVimLabel')}</span>
            <input type="checkbox" role="switch" className="dsh-texedit-switch"
              aria-label={t('texVimAria')} checked={vimEnabled}
              onChange={event => setVimEnabled(event.target.checked)} />
          </label>
        </div>
      )}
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
        <SourceCodeEditor key={doc.path} initialValue={doc.content} initialLine={cursor.line}
          vimEnabled={vimEnabled} wrapLines={wrapLines} sourceStyle={sourceStyle}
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
