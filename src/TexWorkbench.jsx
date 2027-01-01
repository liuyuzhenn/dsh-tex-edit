import * as React from 'react'
import { bridgePost } from './texBridge.js'
import { SOURCE_THEMES, SOURCE_THEME_KEY, SOURCE_THEME_EVENT, loadSourceTheme, themeById, themeStyle } from './sourceThemes.js'
import { SOURCE_CJK_FONT_KEY, SOURCE_CJK_FONTS, SOURCE_LATIN_FONT_KEY, SOURCE_LATIN_FONTS, sourceFontById } from './sourceFonts.js'
import { SourceCodeEditor } from './SourceEditor.jsx'
import { SelectMenu } from './SelectMenu.jsx'
import { useLiquidGlass } from './liquidGlass.js'
import { buildSearchMatches, findSourceMatches } from './searchPreview.js'

const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React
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
const workbenchUiCache = new Map()

function workbenchCacheKey(project) {
  return `${project.projectDir}\u0000${project.rootTex}`
}

function cachedWorkbenchEntry(key) {
  let entry = workbenchUiCache.get(key)
  if (entry === undefined) {
    entry = { activePath: '', openFiles: [], views: {} }
    workbenchUiCache.set(key, entry)
  }
  return entry
}

function buildSourceTree(files, directories = []) {
  const root = { name: '', path: '', dirs: new Map(), files: [] }
  const ensureDirectory = (parts) => {
    let node = root
    for (let index = 0; index < parts.length; index++) {
      const name = parts[index]
      const directoryPath = node.path === '' ? name : `${node.path}/${name}`
      if (!node.dirs.has(name)) {
        node.dirs.set(name, { name, path: directoryPath, dirs: new Map(), files: [] })
      }
      node = node.dirs.get(name)
    }
    return node
  }
  for (const directory of directories) {
    const parts = String(directory.relative ?? '').split('/').filter(Boolean)
    if (parts.length > 0) ensureDirectory(parts)
  }
  for (const file of files) {
    const parts = file.relative.split('/')
    const node = ensureDirectory(parts.slice(0, -1))
    node.files.push(file)
  }
  return root
}

function projectEntryPath(projectDir, relative) {
  const base = String(projectDir).replace(/[\\/]+$/, '')
  if (!relative || relative === '.') return base
  return `${base}/${String(relative).replace(/\\/g, '/')}`
}

function parentDirectoryOf(relative) {
  const value = String(relative ?? '').replace(/\\/g, '/')
  const slash = value.lastIndexOf('/')
  return slash < 0 ? '.' : value.slice(0, slash)
}

function normalizeLocation(value) {
  const raw = String(value ?? '').trim().replace(/\\/g, '/')
  if (raw === '' || raw === '.') return '.'
  return raw.replace(/^\.\/+/, '').replace(/\/+$/, '')
}

function remapRelativePath(relative, from, to, kind) {
  const value = String(relative).replace(/\\/g, '/')
  const oldPath = String(from).replace(/\\/g, '/')
  const newPath = String(to).replace(/\\/g, '/')
  if (kind === 'file') return value.toLowerCase() === oldPath.toLowerCase() ? newPath : value
  if (value.toLowerCase() === oldPath.toLowerCase()) return newPath
  if (value.toLowerCase().startsWith(`${oldPath.toLowerCase()}/`)) return `${newPath}${value.slice(oldPath.length)}`
  return value
}

function highlightSearchSnippet(snippet, query, caseSensitive) {
  if (!snippet || query.length === 0) return snippet
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let pattern
  try { pattern = new RegExp(escaped, caseSensitive ? 'g' : 'gi') } catch { return snippet }
  const parts = []
  let last = 0
  let match
  while ((match = pattern.exec(snippet)) !== null) {
    if (match.index > last) parts.push(snippet.slice(last, match.index))
    parts.push(
      <mark key={`${match.index}:${parts.length}`} className="dsh-texedit-search-result-hit">
        {match[0]}
      </mark>,
    )
    last = match.index + match[0].length
    if (match[0].length === 0) pattern.lastIndex++
  }
  if (last < snippet.length) parts.push(snippet.slice(last))
  return parts
}

function SwitchState({ checked, t }) {
  return <span className="dsh-texedit-switch-state" aria-hidden="true">{t(checked ? 'texSwitchOn' : 'texSwitchOff')}</span>
}

function CloseGlyph() {
  return (
    <svg className="dsh-texedit-close-glyph" viewBox="0 0 12 12" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M3.2 3.2 8.8 8.8M8.8 3.2 3.2 8.8" />
    </svg>
  )
}

function SourceTreeBranch({
  node, depth, collapsed, onToggleDirectory, activePath, openPaths, onOpenFile, onPinFile, openHint,
  onOpenContextMenu,
}) {
  const directories = [...node.dirs.values()].sort((left, right) => left.name.localeCompare(right.name))
  return (
    <>
      {directories.map(directory => {
        const closed = collapsed.has(directory.path)
        return (
          <React.Fragment key={directory.path}>
            <button type="button" className="dsh-texedit-filetree-row" data-folder="true"
              aria-expanded={!closed} data-texedit-tip={directory.path} style={{ paddingLeft: `${6 + depth * 12}px` }}
              onClick={() => onToggleDirectory(directory.path)}
              onContextMenu={event => onOpenContextMenu(event, {
                kind: 'directory', path: directory.path, relative: directory.path, name: directory.name,
              })}>
              <span className="dsh-texedit-filetree-chevron" aria-hidden="true">{closed ? '▸' : '▾'}</span>
              <span className="dsh-texedit-filetree-name">{directory.name}</span>
            </button>
            {!closed && (
              <SourceTreeBranch node={directory} depth={depth + 1} collapsed={collapsed}
                onToggleDirectory={onToggleDirectory} activePath={activePath} openPaths={openPaths}
                onOpenFile={onOpenFile} onPinFile={onPinFile} openHint={openHint}
                onOpenContextMenu={onOpenContextMenu} />
            )}
          </React.Fragment>
        )
      })}
      {node.files.map(file => {
        const active = pathKey(file.path) === activePath
        const opened = openPaths.has(pathKey(file.path))
        return (
          <button type="button" key={file.path} className="dsh-texedit-filetree-row"
            data-active={active ? 'true' : undefined} data-open={opened ? 'true' : undefined}
            data-texedit-tip={openHint ? `${file.relative} — ${openHint}` : file.relative}
            style={{ paddingLeft: `${6 + depth * 12}px` }}
            onClick={event => onOpenFile(file, event)} onDoubleClick={() => onPinFile?.(file)}
            onContextMenu={event => onOpenContextMenu(event, { kind: 'file', file })}>
            <span className="dsh-texedit-filetree-ext" data-ext={file.ext}>{file.ext || 'file'}</span>
            <span className="dsh-texedit-filetree-name">{file.name}</span>
          </button>
        )
      })}
    </>
  )
}

/**
 * Editable LaTeX source pane. CodeMirror owns the source view, sync line
 * decorations, optional syntax colors/wrapping and optional Vim keybindings.
 */
export function TexWorkbench({ project, syncTarget, onForward, onCompiled, onSaveConfig, onFileTreeChange, t, style }) {
  const [localTree, setLocalTree] = useState(null)
  const files = localTree?.files ?? project.files
  const directories = localTree?.directories ?? project.directories ?? []
  const rootFile = files.find(file => pathKey(file.path) === pathKey(project.rootTex)) ?? files[0]
  const projectConfig = project.config ?? {
    version: 1, rootTex: rootFile?.relative ?? '', compiler: 'auto', texVersion: 'auto', outputDir: '.', haltOnError: true, reviewChanges: true,
  }
  const texInstallations = project.texInstallations ?? []
  const stateKey = workbenchCacheKey(project)
  const initialViewRef = useRef(null)
  if (initialViewRef.current === null) {
    const cached = workbenchUiCache.get(stateKey)
    const filesByKey = new Map(files.map(file => [pathKey(file.path), file]))
    const cachedActive = typeof cached?.activePath === 'string'
      ? filesByKey.get(pathKey(cached.activePath))
      : undefined
    const restore = cachedActive !== undefined
    const active = restore ? cachedActive : rootFile
    const restoredOpenFiles = []
    const restoredKeys = new Set()
    if (restore) {
      for (const item of Array.isArray(cached?.openFiles) ? cached.openFiles : []) {
        if (typeof item?.path !== 'string') continue
        const key = pathKey(item.path)
        const file = filesByKey.get(key)
        if (file === undefined || restoredKeys.has(key)) continue
        restoredKeys.add(key)
        restoredOpenFiles.push({ ...file, ...(item.preview === true ? { preview: true } : {}) })
      }
    }
    if (active !== undefined && !restoredKeys.has(pathKey(active.path))) restoredOpenFiles.push(active)
    if (restoredOpenFiles.length === 0 && rootFile !== undefined) restoredOpenFiles.push(rootFile)
    const savedView = restore && active !== undefined ? cached.views?.[pathKey(active.path)] : undefined
    const savedCursor = Number.isInteger(savedView?.cursor?.line) && savedView.cursor.line > 0
      ? {
          line: savedView.cursor.line,
          column: Number.isInteger(savedView.cursor.column) && savedView.cursor.column > 0 ? savedView.cursor.column : 1,
        }
      : null
    const savedScroll = Number.isFinite(savedView?.scroll?.top) && Number.isFinite(savedView?.scroll?.left)
      ? { top: Math.max(0, savedView.scroll.top), left: Math.max(0, savedView.scroll.left) }
      : null
    initialViewRef.current = {
      active: active ?? null,
      openFiles: restoredOpenFiles,
      cursor: savedCursor ?? { line: 1, column: 1 },
      scroll: savedScroll,
      restore,
      leftTool: restore && ['files', 'search', 'help', 'settings'].includes(cached?.leftTool)
        ? cached.leftTool
        : null,
    }
  }
  const initialView = initialViewRef.current
  const [doc, setDoc] = useState({ path: initialView.active?.path ?? '', relative: initialView.active?.relative ?? '', content: '', saved: '', mtimeMs: 0 })
  const [activeFile, setActiveFile] = useState(initialView.active)
  const [status, setStatus] = useState({ kind: 'loading', text: t('texLoading') })
  const [compiling, setCompiling] = useState(false)
  const [fontSize, setFontSize] = useState(loadSourceFontSize)
  const [sourceTheme, setSourceTheme] = useState(loadSourceTheme)
  const [sourceStyle, setSourceStyle] = useState(loadSourceStyle)
  const [wrapLines, setWrapLines] = useState(loadWrapLines)
  const [glass, setGlass] = useLiquidGlass()
  const [latinFontId, setLatinFontId] = useState(loadSourceLatinFont)
  const [cjkFontId, setCjkFontId] = useState(loadSourceCjkFont)
  const [vimEnabled, setVimEnabled] = useState(loadVimEnabled)
  const [leftTool, setLeftTool] = useState(initialView.leftTool)
  const settingsOpen = leftTool === 'settings'
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [collapsedDirs, setCollapsedDirs] = useState(() => new Set())
  const [openFiles, setOpenFiles] = useState(initialView.openFiles)
  const [searchQuery, setSearchQuery] = useState('')
  const [replaceQuery, setReplaceQuery] = useState('')
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false)
  const [searchScope, setSearchScope] = useState('file')
  const [searchIndex, setSearchIndex] = useState(-1)
  const [projectSearch, setProjectSearch] = useState({ loading: false, error: '', results: [] })
  const [projectSearchNonce, setProjectSearchNonce] = useState(0)
  const [pendingSearchSelection, setPendingSearchSelection] = useState(null)
  const [outputDirDraft, setOutputDirDraft] = useState(projectConfig.outputDir)
  const [projectSaving, setProjectSaving] = useState(false)
  const [projectError, setProjectError] = useState('')
  const [fileConflict, setFileConflict] = useState(null)
  const [lastSnapshot, setLastSnapshot] = useState(null)
  const [showConflictDiff, setShowConflictDiff] = useState(false)
  const [fileBusy, setFileBusy] = useState(false)
  const [fileDialog, setFileDialog] = useState(null)
  const [fileMenu, setFileMenu] = useState(null)
  const [pendingTabClose, setPendingTabClose] = useState(null)
  const [tabCloseBusy, setTabCloseBusy] = useState(false)
  const [tabCloseError, setTabCloseError] = useState('')
  const [, setDraftRevision] = useState(0)
  const [cursor, setCursor] = useState(initialView.cursor)
  const lineHeight = sourceLineHeight(fontSize)
  const latinFont = sourceFontById(SOURCE_LATIN_FONTS, latinFontId)
  const cjkFont = sourceFontById(SOURCE_CJK_FONTS, cjkFontId)
  const docRef = useRef(doc)
  const activeRef = useRef(activeFile)
  const draftsRef = useRef(new Map())
  const openFilesRef = useRef(openFiles)
  const tabCloseInFlightRef = useRef(false)
  const cmApiRef = useRef(null)
  const compileRef = useRef(null)
  const searchInputRef = useRef(null)
  const replaceInputRef = useRef(null)
  const searchResultsRef = useRef(null)
  const tabRefs = useRef(new Map())
  const tabsRef = useRef(null)
  const treeClickTimerRef = useRef(null)
  const treeLastClickRef = useRef({ key: null, time: 0 })
  const treeActionRef = useRef(Promise.resolve())
  const settingsButtonRef = useRef(null)
  const settingsPanelRef = useRef(null)
  const themeButtonRef = useRef(null)
  const themeMenuRef = useRef(null)
  const fileMenuRef = useRef(null)
  const loadSeq = useRef(0)
  const conflictRef = useRef(null)
  const restoringScrollRef = useRef(initialView.restore && initialView.scroll !== null)
  docRef.current = doc
  activeRef.current = activeFile
  openFilesRef.current = openFiles
  conflictRef.current = fileConflict
  const sourceTree = useMemo(() => buildSourceTree(files, directories), [files, directories])
  const protectedFileKeys = useMemo(() => new Set(rootFile === undefined ? [] : [pathKey(rootFile.path)]), [rootFile?.path])
  const protectedDirectoryPaths = useMemo(() => {
    const parts = String(rootFile?.relative ?? '').split('/')
    const protectedPaths = new Set()
    for (let index = 1; index < parts.length; index++) protectedPaths.add(parts.slice(0, index).join('/'))
    return protectedPaths
  }, [rootFile?.relative])
  const sourceSearchMatches = useMemo(
    () => findSourceMatches(doc.content, searchQuery, searchCaseSensitive),
    [doc.content, searchQuery, searchCaseSensitive])
  const projectSearchMatches = useMemo(
    () => projectSearch.results.flatMap(entry => entry.matches.map(match => ({ ...match, file: entry.file }))),
    [projectSearch.results])
  const fileSearchMatches = useMemo(() => {
    if (searchScope !== 'file' || searchQuery.length === 0) return []
    const relative = doc.relative || doc.path
    return buildSearchMatches(doc.content, sourceSearchMatches).map(match => ({
      ...match,
      file: { path: doc.path, relative },
    }))
  }, [searchScope, searchQuery, sourceSearchMatches, doc.content, doc.path, doc.relative])
  const activeSearchMatches = searchScope === 'project' ? projectSearchMatches : sourceSearchMatches
  const searchPreviewMatches = searchScope === 'project' ? projectSearchMatches : fileSearchMatches
  const openFileKeys = new Set(openFiles.map(file => pathKey(file.path)))

  const cacheEditorView = useCallback((path, patch) => {
    if (typeof path !== 'string' || path.length === 0) return
    const cached = cachedWorkbenchEntry(stateKey)
    const key = pathKey(path)
    cached.views[key] = { ...(cached.views[key] ?? {}), ...patch }
  }, [stateKey])

  const captureEditorScroll = useCallback((top, left) => {
    if (restoringScrollRef.current) return
    const path = docRef.current.path
    if (path === '') return
    cacheEditorView(path, { scroll: { top: Math.max(0, top), left: Math.max(0, left) } })
  }, [cacheEditorView])

  const removeDraft = useCallback((key) => {
    if (draftsRef.current.delete(key)) setDraftRevision(value => value + 1)
  }, [])

  const loadFile = useCallback(async (file, target, restore = null) => {
    const seq = ++loadSeq.current
    const key = pathKey(file.path)
    setStatus({ kind: 'loading', text: t('texOpening', { file: file.relative }) })
    try {
      const draft = draftsRef.current.get(key)
      let next
      if (draft !== undefined) {
        next = { path: file.path, relative: file.relative, content: draft.content, saved: draft.saved, mtimeMs: draft.mtimeMs }
      } else {
        const data = await bridgePost('/read', { path: file.path })
        next = { path: file.path, relative: file.relative, content: data.content, saved: data.content, mtimeMs: data.mtimeMs }
      }
      if (seq !== loadSeq.current) return false
      if (draft !== undefined) removeDraft(key)
      docRef.current = next
      setDoc(next)
      setActiveFile(file)
      activeRef.current = file
      setOpenFiles(previous => previous.some(item => pathKey(item.path) === pathKey(file.path))
        ? previous
        : [...previous, file])
      conflictRef.current = null
      setFileConflict(null)
      setShowConflictDiff(false)
      setLastSnapshot(null)
      setStatus({ kind: 'idle', text: '' })
      if (target) {
        const column = Number.isInteger(target.column) && target.column > 0 ? target.column : 1
        setCursor({ line: target.line, column })
        requestAnimationFrame(() => requestAnimationFrame(() => {
          cmApiRef.current?.restorePosition?.(target.line, column, null)
        }))
      } else if (restore !== null) {
        setCursor(restore.cursor)
        requestAnimationFrame(() => requestAnimationFrame(() => {
          cmApiRef.current?.restorePosition?.(
            restore.cursor.line,
            restore.cursor.column,
            restore.scroll,
          )
          requestAnimationFrame(() => { restoringScrollRef.current = false })
        }))
      } else {
        setCursor({ line: 1, column: 1 })
        cmApiRef.current?.scrollToTop()
        restoringScrollRef.current = false
        cacheEditorView(file.path, { cursor: { line: 1, column: 1 }, scroll: { top: 0, left: 0 } })
      }
      return true
    } catch (error) {
      if (restore !== null) restoringScrollRef.current = false
      if (seq === loadSeq.current) setStatus({ kind: 'error', text: t('texLoadFailed', { message: String(error?.message ?? error) }) })
      return false
    }
  }, [cacheEditorView, removeDraft, t])

  const saveCurrent = useCallback(async () => {
    const snapshot = docRef.current
    if (snapshot.path === '') return true
    const key = pathKey(snapshot.path)
    if (snapshot.content === snapshot.saved) {
      removeDraft(key)
      return true
    }
    if (conflictRef.current?.path === snapshot.path) {
      setStatus({ kind: 'error', text: t('texExternalConflict') })
      return false
    }
    try {
      const data = await bridgePost('/save', {
        path: snapshot.path, content: snapshot.content, expectedContent: snapshot.saved,
      })
      if (docRef.current.path === snapshot.path) {
        docRef.current = { ...docRef.current, saved: snapshot.content, mtimeMs: data.mtimeMs }
      }
      setDoc(current => current.path === snapshot.path
        ? { ...current, saved: snapshot.content, mtimeMs: data.mtimeMs }
        : current)
      const staleDraft = draftsRef.current.get(key)
      if (staleDraft !== undefined) {
        if (staleDraft.content === snapshot.content) {
          removeDraft(key)
        } else {
          draftsRef.current.set(key, { ...staleDraft, saved: snapshot.content, mtimeMs: data.mtimeMs })
          setDraftRevision(value => value + 1)
        }
      }
      setStatus({ kind: 'ok', text: t('texSaved', { file: snapshot.relative }) })
      return true
    } catch (error) {
      if (error?.data?.conflict === true) {
        const conflict = {
          path: snapshot.path, relative: snapshot.relative,
          diskContent: String(error.data.content ?? ''), diskMtimeMs: error.data.mtimeMs,
        }
        let snap = null
        try {
          const saved = await bridgePost('/snapshot-save', {
            projectDir: project.projectDir, path: snapshot.path, content: snapshot.saved, reason: 'external',
          })
          snap = saved.snapshot
        } catch {}
        conflictRef.current = conflict
        setFileConflict(conflict)
        setShowConflictDiff(false)
        if (snap) setLastSnapshot(snap)
        setStatus({ kind: 'error', text: t('texExternalConflict') })
        return false
      }
      setStatus({ kind: 'error', text: t('texSaveFailed', { message: String(error?.message ?? error) }) })
      return false
    }
  }, [project.projectDir, removeDraft, t])

  const stashCurrentDraft = useCallback(() => {
    const current = docRef.current
    if (current.path === '') return
    const key = pathKey(current.path)
    if (current.content === current.saved) {
      removeDraft(key)
      return
    }
    draftsRef.current.set(key, {
      path: current.path,
      relative: current.relative,
      content: current.content,
      saved: current.saved,
      mtimeMs: current.mtimeMs,
    })
    setDraftRevision(value => value + 1)
    setOpenFiles(previous => {
      const index = previous.findIndex(item => pathKey(item.path) === key)
      if (index < 0 || previous[index].preview !== true) return previous
      const next = previous.slice()
      next[index] = { ...previous[index], preview: false }
      return next
    })
  }, [removeDraft])

  useEffect(() => {
    const start = initialViewRef.current
    if (start.active !== null) {
      void loadFile(start.active, null, start.restore ? { cursor: start.cursor, scroll: start.scroll } : null)
    }
    // A preview-host remount keeps its editor position in the module cache.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.rootTex])

  useEffect(() => {
    if (doc.path === '') return
    cacheEditorView(doc.path, { cursor })
  }, [cacheEditorView, cursor, doc.path])

  useEffect(() => {
    const cached = cachedWorkbenchEntry(stateKey)
    cached.activePath = activeFile?.path ?? ''
    cached.openFiles = openFiles.map(file => ({ path: file.path, preview: file.preview === true }))
    cached.leftTool = leftTool
  }, [stateKey, openFiles, activeFile, leftTool])

  useEffect(() => {
    if (!syncTarget || syncTarget.nonce === undefined) return
    const targetFile = files.find(file => pathKey(file.path) === pathKey(syncTarget.file))
      ?? files.find(file => pathKey(file.relative) === pathKey(syncTarget.file))
    if (targetFile === undefined) return
    void (async () => {
      if (pathKey(docRef.current.path) !== pathKey(targetFile.path)) {
        stashCurrentDraft()
        await loadFile(targetFile, { line: syncTarget.line, column: syncTarget.column })
      } else {
        const column = Number.isInteger(syncTarget.column) && syncTarget.column > 0 ? syncTarget.column : 1
        setCursor({ line: syncTarget.line, column })
        requestAnimationFrame(() => requestAnimationFrame(() => {
          cmApiRef.current?.restorePosition?.(syncTarget.line, column, null)
        }))
      }
    })()
  }, [syncTarget, files, loadFile, stashCurrentDraft])

  const switchFile = async (file) => {
    if (pathKey(file.path) === pathKey(docRef.current.path)) return true
    stashCurrentDraft()
    return await loadFile(file, null)
  }

  const performCloseSourceTab = async (file) => {
    const list = openFilesRef.current
    if (list.length <= 1) return
    const key = pathKey(file.path)
    const index = list.findIndex(item => pathKey(item.path) === key)
    if (index < 0) return
    const active = key === pathKey(docRef.current.path)
    let remaining = list.filter(item => pathKey(item.path) !== key)
    if (remaining.length === 1 && remaining[0].preview === true) {
      remaining = [{ ...remaining[0], preview: false }]
    }
    openFilesRef.current = remaining
    setOpenFiles(remaining)
    removeDraft(key)
    if (!active) return
    const next = remaining[Math.min(index, remaining.length - 1)]
    if (next !== undefined) await loadFile(next, null)
  }

  const requestCloseSourceTab = async (file) => {
    const list = openFilesRef.current
    if (list.length <= 1) return
    const key = pathKey(file.path)
    const active = key === pathKey(docRef.current.path)
    const dirty = active ? docRef.current.content !== docRef.current.saved : draftsRef.current.has(key)
    if (!dirty) {
      await performCloseSourceTab(file)
      return
    }
    setTabCloseError('')
    setTabCloseBusy(false)
    setPendingTabClose({ path: file.path, relative: file.relative })
  }

  const cancelTabClose = () => {
    if (tabCloseInFlightRef.current) return
    setPendingTabClose(null)
    setTabCloseError('')
  }

  const resolveTabClose = async (action) => {
    const target = pendingTabClose
    if (target === null || tabCloseInFlightRef.current) return
    tabCloseInFlightRef.current = true
    setTabCloseBusy(true)
    setTabCloseError('')
    try {
      const key = pathKey(target.path)
      const active = key === pathKey(docRef.current.path)
      if (action === 'save') {
        if (active) {
          const saved = await saveCurrent()
          if (!saved) {
            throw new Error(conflictRef.current?.path === target.path
              ? t('texExternalConflict') : t('texCloseUnsavedSaveFailed'))
          }
        } else {
          const draft = draftsRef.current.get(key)
          if (draft !== undefined) {
            try {
              await bridgePost('/save', { path: draft.path, content: draft.content, expectedContent: draft.saved })
            } catch (error) {
              throw new Error(error?.data?.conflict === true
                ? t('texExternalConflict') : t('texCloseUnsavedSaveFailed'))
            }
            removeDraft(key)
          }
        }
      }
      removeDraft(key)
      setPendingTabClose(null)
      await performCloseSourceTab(target)
    } catch (error) {
      setTabCloseError(String(error?.message ?? error))
    } finally {
      tabCloseInFlightRef.current = false
      setTabCloseBusy(false)
    }
  }

  const pinPreviewTab = (file) => {
    const key = pathKey(file.path)
    setOpenFiles(previous => {
      const index = previous.findIndex(item => pathKey(item.path) === key)
      if (index < 0 || previous[index].preview !== true) return previous
      const next = previous.slice()
      next[index] = { ...previous[index], preview: false }
      return next
    })
  }

  const previewSourceFile = async (file) => {
    const key = pathKey(file.path)
    if (openFilesRef.current.some(item => pathKey(item.path) === key)) {
      await switchFile(file)
      return
    }
    stashCurrentDraft()
    const current = docRef.current
    const currentKey = pathKey(current.path)
    const currentDirty = current.path !== '' && current.content !== current.saved
    setOpenFiles(previous => {
      const pinned = previous.map(item => {
        const itemKey = pathKey(item.path)
        const dirty = itemKey === currentKey ? currentDirty : draftsRef.current.has(itemKey)
        return dirty && item.preview === true ? { ...item, preview: false } : item
      })
      if (pinned.some(item => pathKey(item.path) === key)) return pinned
      const previewIndex = pinned.findIndex(item => item.preview === true)
      if (previewIndex < 0) return [...pinned, { ...file, preview: true }]
      const next = pinned.slice()
      next[previewIndex] = { ...file, preview: true }
      return next
    })
    await loadFile(file, null)
  }

  const pinSourceFile = async (file) => {
    pinPreviewTab(file)
    await switchFile(file)
  }

  const applyFileTree = (result) => {
    const nextFiles = Array.isArray(result.files) ? result.files : files
    const nextDirectories = Array.isArray(result.directories) ? result.directories : directories
    setLocalTree({ files: nextFiles, directories: nextDirectories })
    try { onFileTreeChange?.(nextFiles, nextDirectories) } catch {}
    return { files: nextFiles, directories: nextDirectories }
  }

  const expandTreePath = (relative) => {
    const parts = String(relative ?? '').split('/').filter(Boolean)
    setCollapsedDirs(previous => {
      const next = new Set(previous)
      let current = ''
      for (const part of parts) {
        current = current === '' ? part : `${current}/${part}`
        next.delete(current)
      }
      return next
    })
  }

  const entryProtected = (entry) => entry.kind === 'file'
    ? protectedFileKeys.has(pathKey(entry.file.path))
    : protectedDirectoryPaths.has(entry.relative)

  const unsavedFileInsideEntry = (entry) => {
    const current = docRef.current
    const target = String(entry.kind === 'file' ? entry.file.relative : entry.relative).replace(/\\/g, '/').toLowerCase()
    const matches = (relative) => {
      const value = String(relative ?? '').replace(/\\/g, '/').toLowerCase()
      return entry.kind === 'file' ? value === target : value === target || value.startsWith(`${target}/`)
    }
    if (current.path !== '' && current.content !== current.saved && matches(current.relative)) return true
    for (const draft of draftsRef.current.values()) {
      if (matches(draft.relative)) return true
    }
    return false
  }

  const openNewFileDialog = (location = parentDirectoryOf(activeFile?.relative ?? '')) => {
    setFileDialog({
      kind: 'new-file',
      location,
      name: '',
      error: '',
    })
  }

  const openNewFolderDialog = (location = parentDirectoryOf(activeFile?.relative ?? '')) => {
    setFileDialog({
      kind: 'new-folder',
      location,
      name: '',
      error: '',
    })
  }

  const openRenameDialog = (entry) => {
    if (entryProtected(entry)) {
      setStatus({ kind: 'error', text: t('texFileRootProtected') })
      return
    }
    setFileDialog({
      kind: 'rename',
      entry,
      name: entry.kind === 'file' ? entry.file.name : entry.relative.split('/').at(-1),
      error: '',
    })
  }

  const openDeleteDialog = (entry) => {
    if (entryProtected(entry)) {
      setStatus({ kind: 'error', text: t('texFileRootProtected') })
      return
    }
    setFileDialog({ kind: 'delete', entry, error: '' })
  }

  const openTreeContextMenu = (event, entry) => {
    event.preventDefault()
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    const keyboard = event.clientX === 0 && event.clientY === 0
    event.currentTarget.focus()
    setFileMenu({
      x: keyboard ? rect.left + 18 : event.clientX,
      y: keyboard ? rect.bottom : event.clientY,
      entry,
    })
  }

  const dialogName = (dialog) => {
    const folder = dialog.kind === 'new-folder'
      || (dialog.kind === 'rename' && dialog.entry?.kind === 'directory')
    let name = String(dialog.name ?? '').trim()
    if (name.length === 0) throw new Error(t('texFileNameRequired'))
    if (/[\\/]/.test(name) || name === '.' || name === '..'
      || name.startsWith('.') || name.endsWith('.') || name.endsWith(' ')) {
      throw new Error(t('texFileNameInvalid'))
    }
    if (!folder) {
      if (!/\.[^./\\]+$/.test(name)) {
        const original = dialog.entry?.file?.name ?? ''
        const extension = original.includes('.') ? original.slice(original.lastIndexOf('.')) : '.tex'
        name += extension
      }
      if (!/\.(tex|bib|sty|cls|bst|bbl)$/i.test(name)) throw new Error(t('texUnsupportedFileExtension'))
    }
    return name
  }

  const submitFileDialog = async (event) => {
    event?.preventDefault()
    if (fileDialog === null || fileBusy || compiling || projectSaving) return
    setFileBusy(true)
    setFileDialog(current => current === null ? current : { ...current, error: '' })
    let clearDialog = false
    try {
      if (fileDialog.kind === 'new-file' || fileDialog.kind === 'new-folder') {
        const name = dialogName(fileDialog)
        const location = normalizeLocation(fileDialog.location)
        const result = await bridgePost('/file-create', {
          projectDir: project.projectDir,
          parent: location,
          name,
          kind: fileDialog.kind === 'new-file' ? 'file' : 'directory',
        })
        applyFileTree(result)
        expandTreePath(result.entry.relative)
        clearDialog = true
        if (fileDialog.kind === 'new-file') {
          stashCurrentDraft()
          const opened = await loadFile(result.entry, null)
          if (opened) setStatus({ kind: 'ok', text: t('texFileCreated', { file: result.entry.relative }) })
        } else {
          setStatus({ kind: 'ok', text: t('texFolderCreated', { folder: result.entry.relative }) })
        }
      } else if (fileDialog.kind === 'rename') {
        const entry = fileDialog.entry
        if (entryProtected(entry)) throw new Error(t('texFileRootProtected'))
        if (unsavedFileInsideEntry(entry)) throw new Error(t('texFileUnsaved'))
        const name = dialogName(fileDialog)
        const result = await bridgePost('/file-rename', {
          projectDir: project.projectDir,
          path: entry.kind === 'file' ? entry.file.path : projectEntryPath(project.projectDir, entry.relative),
          name,
        })
        applyFileTree(result)
        const oldRelative = entry.kind === 'file' ? entry.file.relative : entry.relative
        const newRelative = result.entry.relative
        const oldFiles = openFiles
        setOpenFiles(previous => previous.map(file => {
          const nextRelative = remapRelativePath(file.relative, oldRelative, newRelative, entry.kind)
          if (nextRelative === file.relative) return file
          const next = result.files.find(item => pathKey(item.relative) === pathKey(nextRelative))
          return next === undefined ? file : { ...next, ...(file.preview === true ? { preview: true } : {}) }
        }))
        const cached = cachedWorkbenchEntry(stateKey)
        for (const file of oldFiles) {
          const nextRelative = remapRelativePath(file.relative, oldRelative, newRelative, entry.kind)
          if (nextRelative === file.relative) continue
          const next = result.files.find(item => pathKey(item.relative) === pathKey(nextRelative))
          if (next === undefined) continue
          const oldKey = pathKey(file.path)
          const nextKey = pathKey(next.path)
          if (cached.views[oldKey] !== undefined && cached.views[nextKey] === undefined) {
            cached.views[nextKey] = cached.views[oldKey]
            delete cached.views[oldKey]
          }
        }
        const currentActive = activeRef.current
        if (currentActive !== null) {
          const nextRelative = remapRelativePath(currentActive.relative, oldRelative, newRelative, entry.kind)
          if (nextRelative !== currentActive.relative) {
            const next = result.files.find(item => pathKey(item.relative) === pathKey(nextRelative))
            if (next !== undefined) {
              const previousPath = currentActive.path
              setActiveFile(next)
              activeRef.current = next
              setDoc(current => {
                if (pathKey(current.path) !== pathKey(previousPath)) return current
                const updated = { ...current, path: next.path, relative: next.relative }
                docRef.current = updated
                return updated
              })
            }
          }
        }
        if (entry.kind === 'directory') {
          setCollapsedDirs(previous => new Set([...previous].map(path => remapRelativePath(path, oldRelative, newRelative, 'directory'))))
        }
        clearDialog = true
        setStatus({ kind: 'ok', text: t('texFileRenamed', { name: result.entry.name }) })
      } else if (fileDialog.kind === 'delete') {
        const entry = fileDialog.entry
        if (entryProtected(entry)) throw new Error(t('texFileRootProtected'))
        if (unsavedFileInsideEntry(entry)) throw new Error(t('texFileUnsaved'))
        const target = entry.kind === 'file' ? entry.file.relative : entry.relative
        const targetLower = target.replace(/\\/g, '/').toLowerCase()
        const within = file => {
          const relative = String(file.relative).replace(/\\/g, '/').toLowerCase()
          return entry.kind === 'file' ? relative === targetLower : relative === targetLower || relative.startsWith(`${targetLower}/`)
        }
        const oldFiles = openFiles
        const oldIndex = oldFiles.findIndex(file => pathKey(file.path) === pathKey(docRef.current.path))
        const activeRemoved = oldFiles.some(file => within(file) && pathKey(file.path) === pathKey(docRef.current.path))
        const result = await bridgePost('/file-delete', {
          projectDir: project.projectDir,
          path: entry.kind === 'file' ? entry.file.path : projectEntryPath(project.projectDir, entry.relative),
        })
        applyFileTree(result)
        if (entry.kind === 'directory') {
          setCollapsedDirs(previous => new Set([...previous].filter(path => {
            const lower = path.toLowerCase()
            return lower !== targetLower && !lower.startsWith(`${targetLower}/`)
          })))
        }
        const cached = cachedWorkbenchEntry(stateKey)
        let remaining = oldFiles.filter(file => !within(file))
        if (remaining.length === 0) {
          const fallback = result.files.find(file => pathKey(file.path) === pathKey(project.rootTex)) ?? result.files[0]
          if (fallback !== undefined) remaining = [fallback]
        }
        if (remaining.length === 1 && remaining[0].preview === true) {
          remaining = [{ ...remaining[0], preview: false }]
        }
        for (const file of oldFiles) if (within(file)) delete cached.views[pathKey(file.path)]
        setOpenFiles(remaining)
        if (activeRemoved) {
          const next = remaining[Math.min(Math.max(oldIndex, 0), remaining.length - 1)]
          if (next !== undefined) await loadFile(next, null)
        }
        clearDialog = true
        setStatus({ kind: 'ok', text: t('texFileDeleted', { name: target }) })
      }
    } catch (error) {
      const message = String(error?.message ?? error)
      setFileDialog(current => current === null ? current : { ...current, error: message })
    } finally {
      if (clearDialog) setFileDialog(null)
      setFileBusy(false)
    }
  }

  const cancelTreeFileClick = () => {
    if (treeClickTimerRef.current !== null) {
      clearTimeout(treeClickTimerRef.current)
      treeClickTimerRef.current = null
    }
  }

  const queueTreeFileAction = (action) => {
    const next = treeActionRef.current.then(action, action)
    treeActionRef.current = next.catch(() => {})
    return next
  }

  const handleTreeFileClick = (file, event) => {
    cancelTreeFileClick()
    const key = pathKey(file.path)
    const now = Date.now()
    const last = treeLastClickRef.current
    if ((last.key === key && now - last.time <= 300) || (event?.detail ?? 0) >= 2) {
      treeLastClickRef.current = { key: null, time: 0 }
      void queueTreeFileAction(() => pinSourceFile(file))
      return
    }
    treeLastClickRef.current = { key, time: now }
    treeClickTimerRef.current = setTimeout(() => {
      treeClickTimerRef.current = null
      treeLastClickRef.current = { key: null, time: 0 }
      void queueTreeFileAction(() => previewSourceFile(file))
    }, 180)
  }

  const handleTreeFileDoubleClick = (file) => {
    cancelTreeFileClick()
    treeLastClickRef.current = { key: null, time: 0 }
    void queueTreeFileAction(() => pinSourceFile(file))
  }

  const toggleDirectory = (path) => {
    setCollapsedDirs(previous => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const selectProjectSearchMatch = async (index) => {
    const match = projectSearchMatches[index]
    if (match === undefined) return
    setSearchIndex(index)
    const opened = await switchFile(match.file)
    if (!opened) return
    setPendingSearchSelection({ path: match.file.path, from: match.from, to: match.to, nonce: Date.now() })
  }

  const selectFileSearchMatch = (index) => {
    const match = sourceSearchMatches[index]
    if (match === undefined) return
    setSearchIndex(index)
    cmApiRef.current?.selectRange(match.from, match.to)
  }

  const moveSearchSelection = async (delta) => {
    const matches = activeSearchMatches
    if (matches.length === 0) return
    const next = searchIndex < 0
      ? (delta > 0 ? 0 : matches.length - 1)
      : (searchIndex + delta + matches.length) % matches.length
    if (searchScope === 'project') {
      await selectProjectSearchMatch(next)
      return
    }
    setSearchIndex(next)
    cmApiRef.current?.selectRange(matches[next].from, matches[next].to)
  }

  const replaceCurrentSearchMatch = async () => {
    if (searchScope === 'project') {
      if (projectSearchMatches.length === 0) return
      const index = searchIndex >= 0 && searchIndex < projectSearchMatches.length ? searchIndex : 0
      const match = projectSearchMatches[index]
      if (pathKey(match.file.path) === pathKey(docRef.current.path)) {
        cmApiRef.current?.replaceRange(match.from, match.to, replaceQuery)
        setSearchIndex(-1)
        return
      }
      const entry = projectSearch.results.find(item => pathKey(item.file.path) === pathKey(match.file.path))
      if (entry === undefined) return
      let next = entry.content.slice(0, match.from) + replaceQuery + entry.content.slice(match.to)
      try {
        await bridgePost('/save', { path: match.file.path, content: next, expectedContent: entry.content })
        setProjectSearchNonce(value => value + 1)
        setSearchIndex(-1)
        setStatus({ kind: 'ok', text: t('texSaved', { file: match.file.relative }) })
      } catch (error) {
        setStatus({ kind: 'error', text: t('texSaveFailed', { message: String(error?.message ?? error) }) })
      }
      return
    }
    if (sourceSearchMatches.length === 0) return
    const index = searchIndex >= 0 && searchIndex < sourceSearchMatches.length ? searchIndex : 0
    const match = sourceSearchMatches[index]
    cmApiRef.current?.replaceRange(match.from, match.to, replaceQuery)
    setSearchIndex(-1)
  }

  const replaceAllSearchMatches = async () => {
    if (searchScope === 'project') {
      if (projectSearchMatches.length === 0) return
      const currentKey = pathKey(docRef.current.path)
      const otherEntries = projectSearch.results.filter(entry => pathKey(entry.file.path) !== currentKey)
      try {
        for (const entry of otherEntries) {
          const data = await bridgePost('/read', { path: entry.file.path })
          if (data.content !== entry.content) throw new Error(t('texProjectSearchStale', { file: entry.file.relative }))
        }
        let changed = 0
        const currentMatches = findSourceMatches(docRef.current.content, searchQuery, searchCaseSensitive)
        if (currentMatches.length > 0) {
          cmApiRef.current?.replaceAllRanges(currentMatches, replaceQuery)
          changed++
        }
        for (const entry of otherEntries) {
          let next = entry.content
          for (let index = entry.matches.length - 1; index >= 0; index--) {
            const match = entry.matches[index]
            next = next.slice(0, match.from) + replaceQuery + next.slice(match.to)
          }
          await bridgePost('/save', { path: entry.file.path, content: next, expectedContent: entry.content })
          changed++
        }
        setProjectSearchNonce(value => value + 1)
        setSearchIndex(-1)
        setStatus({ kind: 'ok', text: t('texProjectReplaced', { count: changed }) })
      } catch (error) {
        setProjectSearchNonce(value => value + 1)
        setStatus({ kind: 'error', text: t('texProjectReplaceFailed', { message: String(error?.message ?? error) }) })
      }
      return
    }
    if (sourceSearchMatches.length === 0) return
    cmApiRef.current?.replaceAllRanges(sourceSearchMatches, replaceQuery)
    setSearchIndex(-1)
  }

  const compile = async (alreadySaved = false) => {
    if (compiling || projectSaving) return
    if (!alreadySaved && !(await saveCurrent())) return
    setCompiling(true)
    setStatus({ kind: 'info', text: t('texCompiling') })
    try {
      const result = await bridgePost('/compile', { rootTex: project.rootTex, projectDir: project.projectDir })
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
  compileRef.current = compile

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
    window.dispatchEvent(new CustomEvent(SOURCE_THEME_EVENT, { detail: sourceTheme.id }))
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
    setOutputDirDraft(projectConfig.outputDir)
  }, [projectConfig.outputDir])

  useEffect(() => {
    setLocalTree(null)
  }, [project.files, project.directories])

  useEffect(() => {
    if (doc.path === '') return undefined
    let stopped = false
    let checking = false
    const check = async () => {
      if (checking || stopped) return
      const current = docRef.current
      if (current.path === '' || current.mtimeMs <= 0 || conflictRef.current?.path === current.path) return
      checking = true
      try {
        const state = await bridgePost('/file-state', { path: current.path })
        if (stopped || Math.abs(state.mtimeMs - current.mtimeMs) < 0.5) return
        const disk = await bridgePost('/read', { path: current.path })
        if (stopped || docRef.current.path !== current.path || Math.abs(disk.mtimeMs - current.mtimeMs) < 0.5) return
        const latest = docRef.current
        if (disk.content === latest.saved) {
          if (latest.content === latest.saved) {
            const next = { ...latest, mtimeMs: disk.mtimeMs }
            docRef.current = next
            setDoc(next)
            removeDraft(pathKey(latest.path))
          }
          return
        }
        let snap = null
        try {
          const saved = await bridgePost('/snapshot-save', {
            projectDir: project.projectDir, path: current.path, content: current.saved, reason: 'external',
          })
          snap = saved.snapshot
        } catch {}
        if (stopped || docRef.current.path !== current.path) return
        const after = docRef.current
        if (after.content === after.saved) {
          const next = { ...after, content: disk.content, saved: disk.content, mtimeMs: disk.mtimeMs }
          docRef.current = next
          setDoc(next)
          removeDraft(pathKey(after.path))
          conflictRef.current = null
          setFileConflict(null)
          setShowConflictDiff(false)
          if (snap) setLastSnapshot(snap)
          setStatus({ kind: 'ok', text: t('texExternalReloaded', { file: current.relative }) })
        } else {
          const conflict = {
            path: current.path, relative: current.relative,
            diskContent: disk.content, diskMtimeMs: disk.mtimeMs,
          }
          conflictRef.current = conflict
          setFileConflict(conflict)
          setShowConflictDiff(false)
          if (snap) setLastSnapshot(snap)
          setStatus({ kind: 'error', text: t('texExternalConflict') })
        }
      } catch {} finally {
        checking = false
      }
    }
    const timer = setInterval(() => { void check() }, 1300)
    const onFocus = () => { void check() }
    window.addEventListener('focus', onFocus)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [doc.path, project.projectDir, t])

  useEffect(() => {
    if (searchScope === 'file') setSearchIndex(-1)
  }, [doc.path, searchScope])

  useEffect(() => {
    setSearchIndex(-1)
  }, [searchQuery, searchCaseSensitive, searchScope])

  useEffect(() => {
    if (leftTool !== 'search' || searchIndex < 0) return
    const node = searchResultsRef.current?.querySelector('[data-active="true"]')
    node?.scrollIntoView({ block: 'nearest' })
  }, [leftTool, searchIndex, searchScope])

  useEffect(() => {
    const node = tabRefs.current.get(pathKey(activeFile?.path ?? ''))
    const strip = node?.parentElement
    if (!node || !strip) return undefined
    const reveal = () => {
      const stripRect = strip.getBoundingClientRect()
      const nodeRect = node.getBoundingClientRect()
      const left = nodeRect.left - stripRect.left
      const right = nodeRect.right - stripRect.left
      // Keep the highlighted tab clear of the 36px frosted fade before 编译.
      const usableRight = strip.clientWidth - 36
      if (nodeRect.width > usableRight) {
        strip.scrollLeft += left
      } else if (right > usableRight) {
        strip.scrollLeft += right - usableRight
      } else if (left < 0) {
        strip.scrollLeft += left
      }
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(strip)
    return () => observer.disconnect()
  }, [activeFile?.path, openFiles, leftTool])

  useEffect(() => {
    const strip = tabsRef.current
    if (strip === null) return undefined
    const onWheel = (event) => {
      if (event.ctrlKey || event.metaKey) return
      if (strip.scrollWidth <= strip.clientWidth + 1) return
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (delta === 0) return
      event.preventDefault()
      strip.scrollLeft = Math.max(
        0,
        Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + delta * unit),
      )
    }
    strip.addEventListener('wheel', onWheel, { passive: false })
    return () => strip.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    if (leftTool !== 'search') return undefined
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [leftTool])

  useEffect(() => {
    if (pendingSearchSelection === null) return undefined
    if (pathKey(doc.path) !== pathKey(pendingSearchSelection.path)) return undefined
    const timer = setTimeout(() => {
      cmApiRef.current?.selectRange(pendingSearchSelection.from, pendingSearchSelection.to)
      setPendingSearchSelection(null)
    }, 100)
    return () => clearTimeout(timer)
  }, [doc.path, pendingSearchSelection])

  useEffect(() => {
    if (leftTool !== 'search' || searchScope !== 'project' || searchQuery.length === 0) {
      setProjectSearch({ loading: false, error: '', results: [] })
      return undefined
    }
    let cancelled = false
    setProjectSearch({ loading: true, error: '', results: [] })
    const timer = setTimeout(async () => {
      const results = []
      try {
        for (const file of files) {
          if (cancelled) return
          let content
          if (pathKey(file.path) === pathKey(docRef.current.path)) {
            content = docRef.current.content
          } else {
            try { content = (await bridgePost('/read', { path: file.path })).content } catch { continue }
          }
          const raw = findSourceMatches(content, searchQuery, searchCaseSensitive)
          if (raw.length === 0) continue
          results.push({
            file,
            content,
            matches: buildSearchMatches(content, raw),
          })
        }
        if (!cancelled) setProjectSearch({ loading: false, error: '', results })
      } catch (error) {
        if (!cancelled) setProjectSearch({ loading: false, error: String(error?.message ?? error), results: [] })
      }
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [leftTool, searchScope, searchQuery, searchCaseSensitive, files, doc.path, doc.content, projectSearchNonce])

  useLayoutEffect(() => {
    if (!settingsOpen) return undefined
    const panel = settingsPanelRef.current
    const host = panel?.parentElement
    if (panel === null || panel === undefined || host === null || host === undefined) return undefined
    const place = () => {
      const bounds = host.getBoundingClientRect()
      const width = Math.max(0, Math.min(304, bounds.width - 51))
      const left = Math.max(0, Math.min(Math.max(0, window.innerWidth - width), bounds.left + 44))
      const bottom = Math.max(0, window.innerHeight - bounds.bottom + 6)
      panel.style.left = `${left}px`
      panel.style.bottom = `${bottom}px`
      panel.style.top = 'auto'
      panel.style.width = `${width}px`
      panel.style.maxWidth = `${width}px`
      panel.style.maxHeight = `${Math.max(0, Math.min(bounds.height - 18, window.innerHeight - 12))}px`
    }
    place()
    if (typeof panel.showPopover === 'function') {
      try {
        if (!panel.matches(':popover-open')) panel.showPopover()
      } catch {}
      place()
    }
    window.addEventListener('resize', place)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    observer?.observe(host)
    return () => {
      window.removeEventListener('resize', place)
      observer?.disconnect()
      try {
        if (panel.matches(':popover-open')) panel.hidePopover()
      } catch {}
    }
  }, [settingsOpen])

  useEffect(() => {
    if (!settingsOpen) return undefined
    const onPointerDown = (event) => {
      if (settingsButtonRef.current?.contains(event.target) || settingsPanelRef.current?.contains(event.target)) return
      setLeftTool(null)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      setLeftTool(null)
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
    if (!settingsOpen) setThemeMenuOpen(false)
  }, [settingsOpen])

  useLayoutEffect(() => {
    if (!themeMenuOpen) return undefined
    const menu = themeMenuRef.current
    const anchor = themeButtonRef.current
    if (menu === null || menu === undefined || anchor === null || anchor === undefined) return undefined
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const width = Math.max(196, Math.min(260, rect.width, window.innerWidth - 16))
      const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width))
      const gap = 6
      const belowSpace = window.innerHeight - rect.bottom - gap - 8
      const aboveSpace = rect.top - gap - 8
      const openBelow = belowSpace >= 160 || belowSpace >= aboveSpace
      const available = openBelow ? belowSpace : aboveSpace
      const maxHeight = Math.max(96, Math.min(320, available))
      menu.style.left = `${left}px`
      menu.style.width = `${width}px`
      menu.style.maxHeight = `${maxHeight}px`
      menu.style.top = '0px'
      const height = menu.offsetHeight
      const top = openBelow ? rect.bottom + gap : rect.top - height - gap
      menu.style.top = `${Math.max(8, Math.min(window.innerHeight - height - 8, top))}px`
    }
    place()
    if (typeof menu.showPopover === 'function') {
      try {
        if (!menu.matches(':popover-open')) menu.showPopover()
      } catch {}
      place()
    }
    window.addEventListener('resize', place)
    const panel = settingsPanelRef.current
    panel?.addEventListener('scroll', place, { passive: true })
    const onPointerDown = (event) => {
      if (menu.contains(event.target) || anchor.contains(event.target)) return
      setThemeMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    const frame = requestAnimationFrame(() => {
      const selected = menu.querySelector('[aria-selected="true"]') ?? menu.querySelector('.dsh-texedit-theme-option')
      selected?.focus({ preventScroll: true })
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
      panel?.removeEventListener('scroll', place)
      document.removeEventListener('pointerdown', onPointerDown, true)
      try {
        if (menu.matches(':popover-open')) menu.hidePopover()
      } catch {}
    }
  }, [themeMenuOpen])

  useEffect(() => {
    if (!themeMenuOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setThemeMenuOpen(false)
        themeButtonRef.current?.focus()
        return
      }
      const menu = themeMenuRef.current
      if (menu === null || menu === undefined) return
      const options = [...menu.querySelectorAll('.dsh-texedit-theme-option')]
      if (options.length === 0) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        event.preventDefault()
        const current = Math.max(0, options.indexOf(document.activeElement))
        const next = event.key === 'Home' ? 0
          : event.key === 'End' ? options.length - 1
            : event.key === 'ArrowDown' ? (current + 1) % options.length
              : (current - 1 + options.length) % options.length
        options[next]?.focus()
      } else if (event.key === 'Tab') {
        setThemeMenuOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [themeMenuOpen])

  useEffect(() => {
    if (fileMenu === null) return undefined
    const menu = fileMenuRef.current
    const closeOnPointer = (event) => {
      if (menu?.contains(event.target)) return
      setFileMenu(null)
    }
    const close = () => setFileMenu(null)
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setFileMenu(null)
    }
    window.addEventListener('pointerdown', closeOnPointer, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    const frame = requestAnimationFrame(() => {
      menu?.querySelector('button:not(:disabled)')?.focus()
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', closeOnPointer, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [fileMenu])

  useEffect(() => {
    if (leftTool !== 'files') setFileMenu(null)
  }, [leftTool])

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (event.shiftKey) void compileRef.current?.()
        else void saveCurrent()
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setLeftTool('search')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saveCurrent])

  const dirty = doc.content !== doc.saved

  useEffect(() => {
    if (!dirty) return
    const key = pathKey(doc.path)
    setOpenFiles(previous => {
      const index = previous.findIndex(item => pathKey(item.path) === key)
      if (index < 0 || previous[index].preview !== true) return previous
      const next = previous.slice()
      next[index] = { ...previous[index], preview: false }
      return next
    })
  }, [dirty, doc.path])

  useEffect(() => () => {
    if (treeClickTimerRef.current !== null) {
      clearTimeout(treeClickTimerRef.current)
      treeClickTimerRef.current = null
    }
  }, [])

  const applyProjectConfig = async (patch) => {
    if (projectSaving || onSaveConfig === undefined) return false
    setProjectError('')
    setProjectSaving(true)
    try {
      if (Object.hasOwn(patch, 'rootTex') && patch.rootTex !== projectConfig.rootTex
        && docRef.current.content !== docRef.current.saved) {
        const saved = await saveCurrent()
        if (!saved) return false
      }
      await onSaveConfig({ ...projectConfig, ...patch })
      return true
    } catch (error) {
      setProjectError(String(error?.message ?? error))
      setOutputDirDraft(projectConfig.outputDir)
      return false
    } finally {
      setProjectSaving(false)
    }
  }

  const commitOutputDir = async () => {
    const next = outputDirDraft.trim() || '.'
    if (next === projectConfig.outputDir) {
      setOutputDirDraft(projectConfig.outputDir)
      return
    }
    await applyProjectConfig({ outputDir: next })
  }

  const reloadConflictFromDisk = async () => {
    const conflict = conflictRef.current
    if (conflict === null || fileBusy) return
    setFileBusy(true)
    try {
      const current = docRef.current
      if (current.path !== conflict.path) return
      let snap = null
      try {
        const saved = await bridgePost('/snapshot-save', {
          projectDir: project.projectDir, path: current.path, content: current.content, reason: 'conflict-local',
        })
        snap = saved.snapshot
      } catch {}
      const next = { ...current, content: conflict.diskContent, saved: conflict.diskContent, mtimeMs: conflict.diskMtimeMs }
      docRef.current = next
      setDoc(next)
      removeDraft(pathKey(current.path))
      conflictRef.current = null
      setFileConflict(null)
      setShowConflictDiff(false)
      if (snap) setLastSnapshot(snap)
      setStatus({ kind: 'ok', text: t('texConflictReloaded', { file: current.relative }) })
    } finally {
      setFileBusy(false)
    }
  }

  const keepLocalConflictVersion = async () => {
    const conflict = conflictRef.current
    if (conflict === null || fileBusy) return
    setFileBusy(true)
    try {
      let snap = null
      try {
        const saved = await bridgePost('/snapshot-save', {
          projectDir: project.projectDir, path: conflict.path, content: conflict.diskContent, reason: 'external-overwritten',
        })
        snap = saved.snapshot
      } catch {}
      const current = docRef.current
      const data = await bridgePost('/save', {
        path: conflict.path, content: current.content, expectedContent: conflict.diskContent,
      })
      const next = { ...current, saved: current.content, mtimeMs: data.mtimeMs }
      docRef.current = next
      setDoc(next)
      removeDraft(pathKey(current.path))
      conflictRef.current = null
      setFileConflict(null)
      setShowConflictDiff(false)
      if (snap) setLastSnapshot(snap)
      setStatus({ kind: 'ok', text: t('texConflictKept', { file: current.relative }) })
    } catch (error) {
      if (error?.data?.conflict === true) {
        const next = { path: conflict.path, relative: conflict.relative, diskContent: String(error.data.content ?? ''), diskMtimeMs: error.data.mtimeMs }
        conflictRef.current = next
        setFileConflict(next)
        setShowConflictDiff(false)
        setStatus({ kind: 'error', text: t('texExternalConflict') })
      } else {
        setStatus({ kind: 'error', text: t('texSaveFailed', { message: String(error?.message ?? error) }) })
      }
    } finally {
      setFileBusy(false)
    }
  }

  const restoreLastSnapshot = async () => {
    const snapshot = lastSnapshot
    if (snapshot === null || fileBusy) return
    setFileBusy(true)
    try {
      const restored = await bridgePost('/snapshot-restore', { projectDir: project.projectDir, id: snapshot.id })
      const current = docRef.current
      if (current.path !== restored.path) return
      const next = { ...current, content: restored.content, saved: restored.content, mtimeMs: restored.mtimeMs }
      docRef.current = next
      setDoc(next)
      removeDraft(pathKey(current.path))
      conflictRef.current = null
      setFileConflict(null)
      setShowConflictDiff(false)
      setLastSnapshot(restored.backup ?? null)
      setStatus({ kind: 'ok', text: t('texSnapshotRestored', { file: current.relative }) })
    } catch (error) {
      setStatus({ kind: 'error', text: t('texSaveFailed', { message: String(error?.message ?? error) }) })
    } finally {
      setFileBusy(false)
    }
  }

  const activeCompilerLabel = { xelatex: 'XeLaTeX', lualatex: 'LuaLaTeX', pdflatex: 'pdfLaTeX' }[project.compiler] ?? project.compiler
  const outputFileLabel = project.expectedPdf?.startsWith(project.projectDir)
    ? project.expectedPdf.slice(project.projectDir.length).replace(/^[\\/]+/, '').replace(/\\/g, '/')
    : project.expectedPdf
  const editorStyle = {
    ...style,
    ...themeStyle(sourceTheme),
    '--dsh-src-font-size': `${fontSize}px`,
    '--dsh-src-line-height': `${lineHeight}px`,
    '--dsh-src-font-latin': latinFont.family,
    '--dsh-src-font-cjk': cjkFont.family,
    colorScheme: sourceTheme.id === 'default' ? undefined : (sourceTheme.dark ? 'dark' : 'light'),
  }
  const sidePanelTitle = leftTool === 'files'
    ? t('texFileTree')
    : leftTool === 'search' ? t('texSearchTitle') : leftTool === 'help' ? t('texHelpTitle') : ''
  const fileDialogTitle = fileDialog === null
    ? ''
    : fileDialog.kind === 'new-file' ? t('texNewFile')
      : fileDialog.kind === 'new-folder' ? t('texNewFolder')
        : fileDialog.kind === 'rename' ? t('texRenameEntry') : t('texDeleteEntry')
  const fileDialogEntryRelative = fileDialog?.entry?.kind === 'file'
    ? fileDialog.entry.file.relative
    : fileDialog?.entry?.relative ?? ''
  const fileMenuEntry = fileMenu?.entry ?? null
  const fileMenuDirectory = fileMenuEntry === null
    ? '.'
    : fileMenuEntry.kind === 'directory'
      ? fileMenuEntry.relative
      : parentDirectoryOf(fileMenuEntry.file.relative)
  const fileMenuProtected = fileMenuEntry === null ? false : entryProtected(fileMenuEntry)
  const fileMenuPosition = fileMenu === null ? null : {
    left: Math.max(8, Math.min(fileMenu.x, window.innerWidth - 200)),
    top: Math.max(8, Math.min(fileMenu.y, window.innerHeight - (fileMenuEntry === null ? 96 : 188))),
  }
  const fileActionsDisabled = fileBusy || compiling || projectSaving
  const searchBusy = searchScope === 'project' && projectSearch.loading
  const searchCount = searchBusy
    ? t('texSearching')
    : activeSearchMatches.length === 0
      ? (searchQuery.length > 0 ? t('texSearchNoMatches') : '')
      : t('texSearchCount', {
          current: searchIndex >= 0 && searchIndex < activeSearchMatches.length ? searchIndex + 1 : 1,
          total: activeSearchMatches.length,
        })
  const forwardFromSource = (line) => {
    if (activeRef.current !== null && activeRef.current.ext === 'tex') {
      void onForward?.(activeRef.current.path, line)
    }
  }

  return (
    <section className="dsh-texedit-code" style={editorStyle} data-source-theme={sourceTheme.id}
      data-we-surface-preserve={sourceTheme.id === 'default' ? undefined : ''}
      data-source-style={sourceStyle} data-wrap-lines={wrapLines ? 'true' : 'false'}
      data-latin-font={latinFontId} data-cjk-font={cjkFontId} aria-label={t('texSourcePanel')}>
      {settingsOpen && (
        <div ref={settingsPanelRef} id="dsh-texedit-source-settings"
          className="dsh-texedit-settings-panel" role="dialog" popover="manual"
          aria-label={t('texSettingsTitle')}>
          <section className="dsh-texedit-settings-section" aria-labelledby="dsh-texedit-settings-appearance">
            <div className="dsh-texedit-settings-section-title" id="dsh-texedit-settings-appearance">
              {t('texSettingsAppearance')}
            </div>
            <div className="dsh-texedit-settings-row">
              <span className="dsh-texedit-settings-label">{t('texThemeLabel')}</span>
              <button type="button" ref={themeButtonRef} className="dsh-texedit-theme-picker"
                aria-label={t('texThemeAria')} aria-haspopup="listbox" aria-expanded={themeMenuOpen}
                data-texedit-tip={t('texThemeHint')} onClick={() => setThemeMenuOpen(open => !open)}>
                <span>{t(sourceTheme.labelKey)}</span>
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            <div className="dsh-texedit-settings-row">
              <span className="dsh-texedit-settings-label">{t('texFontLabel')}</span>
              <div className="dsh-texedit-fontsize" role="group" aria-label={t('texFontGroup')}>
                <button type="button" className="dsh-texedit-font-btn" aria-label={t('texFontDecrease')}
                  data-texedit-tip={t('texFontHint', { size: fontSize })} disabled={fontSize <= MIN_SOURCE_FONT_SIZE}
                  onClick={() => changeFontSize(-1)}>A−</button>
                <output className="dsh-texedit-fontsize-value" data-texedit-tip={t('texFontHint', { size: fontSize })}>
                  {t('texFontValue', { size: fontSize })}
                </output>
                <button type="button" className="dsh-texedit-font-btn" aria-label={t('texFontIncrease')}
                  data-texedit-tip={t('texFontHint', { size: fontSize })} disabled={fontSize >= MAX_SOURCE_FONT_SIZE}
                  onClick={() => changeFontSize(1)}>A+</button>
              </div>
            </div>
          </section>
          <section className="dsh-texedit-settings-section" aria-labelledby="dsh-texedit-settings-status">
            <div className="dsh-texedit-settings-section-title" id="dsh-texedit-settings-status">
              {t('texBuildStatus')}
            </div>
            <div className="dsh-texedit-settings-summary"
              data-texedit-tip={project.activeTex === null || project.activeTex === undefined
                ? undefined : `${project.activeTex.path} · ${project.compiler}.exe`}>
              {t('texBuildSummary', {
                compiler: activeCompilerLabel,
                tex: project.activeTex?.label ?? t('texNoDistribution'),
                output: outputFileLabel ?? t('texOutputUnknown'),
              })}
            </div>
            {project.configError && <div className="dsh-texedit-settings-warning">{t('texConfigInvalid')}</div>}
            {project.texFallbackFrom && (
              <div className="dsh-texedit-settings-warning">
                {t('texVersionFallback', { version: project.texFallbackFrom })}
              </div>
            )}
            {projectError && (
              <div className="dsh-texedit-settings-error" role="alert">
                {t('texConfigSaveFailed', { message: projectError })}
              </div>
            )}
          </section>
          <details className="dsh-texedit-settings-details">
            <summary>{t('texAdvancedSettings')}</summary>
            <section className="dsh-texedit-settings-section" aria-labelledby="dsh-texedit-settings-editing">
              <div className="dsh-texedit-settings-section-title" id="dsh-texedit-settings-editing">
                {t('texSettingsEditing')}
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label">{t('texLatinFontLabel')}</span>
                <SelectMenu ariaLabel={t('texLatinFontAria')} value={latinFontId}
                  options={SOURCE_LATIN_FONTS.map(font => ({ value: font.id, label: font.label }))}
                  onChange={setLatinFontId} />
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label">{t('texCjkFontLabel')}</span>
                <SelectMenu ariaLabel={t('texCjkFontAria')} value={cjkFontId}
                  options={SOURCE_CJK_FONTS.map(font => ({ value: font.id, label: font.label }))}
                  onChange={setCjkFontId} />
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label">{t('texStyleLabel')}</span>
                 <SelectMenu ariaLabel={t('texStyleAria')} hint={t('texStyleHint')} value={sourceStyle}
                  options={[{ value: 'code', label: t('texStyleCode') }, { value: 'text', label: t('texStyleText') }]}
                  onChange={setSourceStyle} />
              </div>
              <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row" data-texedit-tip={t('texGlassHint')}>
                <span className="dsh-texedit-settings-label">{t('texGlassLabel')}
                  {glass && <small className="dsh-texedit-glass-note">{t('texGlassPaused')}</small>}
                </span>
                <SwitchState checked={glass} t={t} />
                <input type="checkbox" role="switch" className="dsh-texedit-switch" checked={glass}
                  onChange={event => setGlass(event.target.checked)} />
              </label>
              <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row" data-texedit-tip={t('texWrapHint')}>
                <span className="dsh-texedit-settings-label">{t('texWrapLabel')}</span>
                <SwitchState checked={wrapLines} t={t} />
                <input type="checkbox" role="switch" className="dsh-texedit-switch"
                  aria-label={t('texWrapAria')} checked={wrapLines}
                  onChange={event => setWrapLines(event.target.checked)} />
              </label>
              <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row"
                data-texedit-tip={vimEnabled ? t('texVimOnHint') : t('texVimOffHint')}>
                <span className="dsh-texedit-settings-label">{t('texVimLabel')}</span>
                <SwitchState checked={vimEnabled} t={t} />
                <input type="checkbox" role="switch" className="dsh-texedit-switch"
                  aria-label={t('texVimAria')} checked={vimEnabled}
                  onChange={event => setVimEnabled(event.target.checked)} />
              </label>
            </section>
            <section className="dsh-texedit-settings-section" aria-labelledby="dsh-texedit-settings-collab">
              <div className="dsh-texedit-settings-section-title" id="dsh-texedit-settings-collab">
                {t('texSettingsCollab')}
              </div>
              <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row" data-texedit-tip={t('texReviewHint')}>
                <span className="dsh-texedit-settings-label">{t('texReviewLabel')}</span>
                <SwitchState checked={projectConfig.reviewChanges !== false} t={t} />
                <input type="checkbox" role="switch" className="dsh-texedit-switch"
                  aria-label={t('texReviewAria')} checked={projectConfig.reviewChanges !== false} disabled={projectSaving}
                  onChange={event => { void applyProjectConfig({ reviewChanges: event.target.checked }) }} />
              </label>
            </section>
            <section className="dsh-texedit-settings-section" aria-labelledby="dsh-texedit-settings-build">
              <div className="dsh-texedit-settings-section-title" id="dsh-texedit-settings-build">
                {t('texSettingsBuild')}
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label" data-texedit-tip={t('texRootHint')}>{t('texRootLabel')}</span>
                 <SelectMenu ariaLabel={t('texRootAria')} hint={t('texRootHint')}
                  value={projectConfig.rootTex} disabled={projectSaving} className="dsh-texedit-project-select"
                  options={files.filter(file => file.ext === 'tex').map(file => ({ value: file.relative, label: file.relative }))}
                  onChange={value => { void applyProjectConfig({ rootTex: value }) }} />
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label">{t('texCompilerLabel')}</span>
                 <SelectMenu ariaLabel={t('texCompilerAria')} hint={t('texCompilerHint')}
                  value={projectConfig.compiler} disabled={projectSaving}
                  options={[
                    { value: 'auto', label: t('texCompilerAuto') },
                    { value: 'xelatex', label: 'XeLaTeX' },
                    { value: 'lualatex', label: 'LuaLaTeX' },
                    { value: 'pdflatex', label: 'pdfLaTeX' },
                  ]}
                  onChange={value => { void applyProjectConfig({ compiler: value }) }} />
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label">{t('texVersionLabel')}</span>
                 <SelectMenu ariaLabel={t('texVersionAria')} hint={t('texVersionHint')}
                  value={projectConfig.texVersion} disabled={projectSaving}
                  options={[
                    { value: 'auto', label: t('texVersionAuto') },
                    ...texInstallations.map(installation => ({ value: installation.id, label: installation.label })),
                  ]}
                  onChange={value => { void applyProjectConfig({ texVersion: value }) }} />
              </div>
              <div className="dsh-texedit-settings-row">
                <span className="dsh-texedit-settings-label" data-texedit-tip={t('texOutputDirHint')}>{t('texOutputDirLabel')}</span>
                <input type="text" className="dsh-texedit-theme-select dsh-texedit-settings-input"
                  aria-label={t('texOutputDirAria')} data-texedit-tip={t('texOutputDirHint')}
                  spellCheck={false} autoCapitalize="off" autoCorrect="off"
                  value={outputDirDraft} disabled={projectSaving}
                  onChange={event => setOutputDirDraft(event.target.value)}
                  onBlur={() => { void commitOutputDir() }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.currentTarget.blur()
                    } else if (event.key === 'Escape') {
                      setOutputDirDraft(projectConfig.outputDir)
                      event.currentTarget.blur()
                    }
                  }} />
              </div>
              <label className="dsh-texedit-settings-row dsh-texedit-settings-switch-row" data-texedit-tip={t('texHaltHint')}>
                <span className="dsh-texedit-settings-label">{t('texHaltLabel')}</span>
                <SwitchState checked={projectConfig.haltOnError !== false} t={t} />
                <input type="checkbox" role="switch" className="dsh-texedit-switch"
                  aria-label={t('texHaltAria')} checked={projectConfig.haltOnError !== false} disabled={projectSaving}
                  onChange={event => { void applyProjectConfig({ haltOnError: event.target.checked }) }} />
              </label>
            </section>
          </details>
          <div ref={themeMenuRef} id="dsh-texedit-theme-menu" className="dsh-texedit-theme-menu"
            popover="manual" role="listbox" aria-label={t('texThemeAria')}>
            {SOURCE_THEMES.map(theme => (
              <button type="button" key={theme.id} role="option" tabIndex={-1}
                className="dsh-texedit-theme-option" aria-selected={sourceTheme.id === theme.id}
                onClick={() => {
                  setSourceTheme(theme)
                }}>
                <span className="dsh-texedit-theme-option-label">{t(theme.labelKey)}</span>
                <svg className="dsh-texedit-theme-option-check" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="dsh-texedit-code-body">
        <nav className="dsh-texedit-rail" aria-label={t('texRailLabel')}>
          <div className="dsh-texedit-rail-group">
            <button type="button" className="dsh-texedit-rail-btn" aria-pressed={leftTool === 'files'}
              aria-label={t('texFileTree')} data-texedit-tip={t('texFileTreeHint')}
              onClick={() => setLeftTool(tool => tool === 'files' ? null : 'files')}>
              <svg className="dsh-texedit-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6.5h6l2 2h10v9.5H3z" />
                <path d="M7 11.4h7.5M7 14.5h5.2" />
              </svg>
            </button>
            <button type="button" className="dsh-texedit-rail-btn" aria-pressed={leftTool === 'search'}
              aria-label={t('texSearchTitle')} data-texedit-tip={t('texSearchHint')}
              onClick={() => setLeftTool(tool => tool === 'search' ? null : 'search')}>
              <svg className="dsh-texedit-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6" />
                <path d="m15 15 5 5" />
              </svg>
            </button>
          </div>
          <div className="dsh-texedit-rail-group dsh-texedit-rail-bottom">
            <button type="button" className="dsh-texedit-rail-btn" aria-pressed={leftTool === 'help'}
              aria-label={t('texHelpTitle')} data-texedit-tip={t('texHelpTitle')}
              onClick={() => setLeftTool(tool => tool === 'help' ? null : 'help')}>
              <svg className="dsh-texedit-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.6 9.4a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.3 1-1.3 1.9" />
                <path d="M12 16.7h.01" />
              </svg>
            </button>
            <button type="button" ref={settingsButtonRef} className="dsh-texedit-rail-btn"
              aria-expanded={settingsOpen} aria-controls="dsh-texedit-source-settings"
              aria-label={t('texSettingsButton')} data-texedit-tip={t('texSettingsHint')}
              onClick={() => setLeftTool(tool => tool === 'settings' ? null : 'settings')}>
              <svg className="dsh-texedit-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </div>
        </nav>
        {leftTool !== null && leftTool !== 'settings' && (
          <aside id="dsh-texedit-side-panel" className="dsh-texedit-side-panel" data-tool={leftTool}
            aria-label={sidePanelTitle}>
            <div className="dsh-texedit-side-head">
              <span className="dsh-texedit-side-title">{sidePanelTitle}</span>
              {leftTool !== 'files' && (
                <button type="button" className="dsh-texedit-side-close"
                  aria-label={t('texCloseSidebar')} data-texedit-tip={t('texCloseSidebar')}
                  onClick={() => setLeftTool(null)}><CloseGlyph /></button>
              )}
            </div>
            <div className="dsh-texedit-side-scroll"
              onContextMenu={leftTool === 'files'
                ? event => openTreeContextMenu(event, null)
                : undefined}>
              {leftTool === 'files' && (
                <SourceTreeBranch node={sourceTree} depth={0} collapsed={collapsedDirs}
                  onToggleDirectory={toggleDirectory} activePath={pathKey(activeFile?.path ?? '')}
                  openPaths={openFileKeys} onOpenFile={handleTreeFileClick}
                  onPinFile={handleTreeFileDoubleClick} openHint={t('texFileOpenHint')}
                  onOpenContextMenu={openTreeContextMenu} />
              )}
              {leftTool === 'search' && (
                <div className="dsh-texedit-search-panel">
                  <div className="dsh-texedit-search-scope" role="group" aria-label={t('texSearchScope')}>
                    <button type="button" className="dsh-texedit-scope-btn" aria-pressed={searchScope === 'file'}
                      onClick={() => setSearchScope('file')}>{t('texSearchScopeFile')}</button>
                    <button type="button" className="dsh-texedit-scope-btn" aria-pressed={searchScope === 'project'}
                      onClick={() => setSearchScope('project')}>{t('texSearchScopeProject')}</button>
                  </div>
                  <div className="dsh-texedit-search-field">
                    <span className="dsh-texedit-search-label">{t('texSearchFind')}</span>
                    <div className="dsh-texedit-search-row">
                      <input ref={searchInputRef} className="dsh-texedit-side-input"
                        placeholder={searchScope === 'project' ? t('texSearchProjectPlaceholder') : t('texSearchPlaceholder')}
                        aria-label={searchScope === 'project' ? t('texSearchProjectPlaceholder') : t('texSearchPlaceholder')}
                        value={searchQuery} onChange={event => setSearchQuery(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            void moveSearchSelection(event.shiftKey ? -1 : 1)
                          } else if (event.key === 'Escape') {
                            setLeftTool(null)
                          }
                        }} />
                      <button type="button" className="dsh-texedit-search-step" disabled={activeSearchMatches.length === 0 || searchBusy}
                        aria-label={t('texSearchPrev')} data-texedit-tip={t('texSearchPrev')}
                        onClick={() => { void moveSearchSelection(-1) }}>↑</button>
                      <button type="button" className="dsh-texedit-search-step" disabled={activeSearchMatches.length === 0 || searchBusy}
                        aria-label={t('texSearchNext')} data-texedit-tip={t('texSearchNext')}
                        onClick={() => { void moveSearchSelection(1) }}>↓</button>
                    </div>
                    <div className="dsh-texedit-search-info">
                      <label className="dsh-texedit-search-case">
                        <input type="checkbox" checked={searchCaseSensitive}
                          onChange={event => setSearchCaseSensitive(event.target.checked)} />
                        <span>{t('texSearchCase')}</span>
                      </label>
                      <span className="dsh-texedit-search-count">{searchCount}</span>
                    </div>
                  </div>
                  <div className="dsh-texedit-search-field dsh-texedit-search-replace-field">
                    <span className="dsh-texedit-search-label">{t('texSearchReplaceWith')}</span>
                    <input ref={replaceInputRef} className="dsh-texedit-side-input"
                      placeholder={t('texReplacePlaceholder')} aria-label={t('texSearchReplaceWith')}
                      value={replaceQuery} onChange={event => setReplaceQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          void replaceCurrentSearchMatch()
                        }
                      }} />
                    <div className="dsh-texedit-search-actions">
                      <button type="button" className="dsh-texedit-side-action" disabled={activeSearchMatches.length === 0 || searchBusy}
                        onClick={() => { void replaceCurrentSearchMatch() }}>{t('texReplace')}</button>
                      <button type="button" className="dsh-texedit-side-action dsh-texedit-search-primary" disabled={activeSearchMatches.length === 0 || searchBusy}
                        onClick={() => { void replaceAllSearchMatches() }}>{t('texReplaceAll')}</button>
                    </div>
                  </div>
                  {searchQuery.length > 0 && (
                    <div ref={searchResultsRef} className="dsh-texedit-search-results" role="region" aria-label={t('texSearchResults')}>
                      <div className="dsh-texedit-search-results-head">
                        <span>{t('texSearchResults')}</span>
                        {!searchBusy && activeSearchMatches.length > 0 && (
                          <span className="dsh-texedit-search-results-total">
                            {t('texSearchResultsCount', { count: activeSearchMatches.length })}
                          </span>
                        )}
                      </div>
                      {projectSearch.error && <div className="dsh-texedit-search-error">{projectSearch.error}</div>}
                      {searchBusy && <div className="dsh-texedit-search-empty">{t('texSearching')}</div>}
                      {!searchBusy && !projectSearch.error && activeSearchMatches.length === 0 && (
                        <div className="dsh-texedit-search-empty">{t('texSearchNoMatches')}</div>
                      )}
                      {searchPreviewMatches.map((match, index) => (
                        <button type="button" key={`${match.file.path}:${match.from}`}
                          className="dsh-texedit-search-result" data-active={index === searchIndex ? 'true' : undefined}
                          data-texedit-tip={`${match.file.relative}:${match.line}`}
                          onClick={() => {
                            if (searchScope === 'project') void selectProjectSearchMatch(index)
                            else selectFileSearchMatch(index)
                          }}>
                          <span className="dsh-texedit-search-result-file">
                            {match.file.relative || match.file.path}
                            <span className="dsh-texedit-search-result-line-no">:{match.line}</span>
                          </span>
                           <span className="dsh-texedit-search-result-line">
                            {match.preview.prefix && (
                               <span className="dsh-texedit-search-result-side">
                                {highlightSearchSnippet(match.preview.prefix, searchQuery, searchCaseSensitive)}
                              </span>
                            )}
                             <mark className="dsh-texedit-search-result-hit">
                              {match.preview.hit}
                            </mark>
                            {match.preview.suffix && (
                               <span className="dsh-texedit-search-result-side">
                                {highlightSearchSnippet(match.preview.suffix, searchQuery, searchCaseSensitive)}
                              </span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {leftTool === 'help' && (
                <div className="dsh-texedit-help">
                  <p>{t('texHelpIntro')}</p>
                  <ul className="dsh-texedit-help-list">
                    <li><kbd>Ctrl+S</kbd><span>{t('texHelpSave')}</span></li>
<li><kbd>Ctrl+Shift+S</kbd><span>{t('texHelpCompile')}</span></li>
<li><kbd>Ctrl+L</kbd><span>{t('texHelpJumpPdf')}</span></li>
<li><kbd>Ctrl+F</kbd><span>{t('texHelpSearch')}</span></li>
<li><kbd>Ctrl+/</kbd><span>{t('texHelpComment')}</span></li>
<li><kbd>Ctrl+Shift+/</kbd><span>{t('texHelpComment')}</span></li>
<li><kbd>Ctrl+B</kbd><span>{t('texHelpBold')}</span></li>
<li><kbd>Ctrl+I</kbd><span>{t('texHelpItalic')}</span></li>
<li><kbd>Tab</kbd><span>{t('texHelpCompletion')}</span></li>
<li><kbd>Ctrl+Space</kbd><span>{t('texHelpCompletion')}</span></li>
<li><kbd>Ctrl+Shift+[</kbd><span>{t('texHelpFold')}</span></li>
<li><kbd>Ctrl+Shift+]</kbd><span>{t('texHelpUnfold')}</span></li>
<li><kbd>Ctrl+Alt+[</kbd><span>{t('texHelpFoldAll')}</span></li>
<li><kbd>Ctrl+Alt+]</kbd><span>{t('texHelpUnfoldAll')}</span></li>
                    <li><kbd>{t('texAltCap')}</kbd><span>{t('texHelpLocate')}</span></li>
                  </ul>
                  <p className="dsh-texedit-help-note">{t('texHelpFileTree')}</p>
                </div>
              )}
            </div>
          </aside>
        )}
        <div className="dsh-texedit-code-work">
          <div className="dsh-texedit-code-tabbar">
            <div ref={tabsRef} className="dsh-texedit-code-tabs" role="tablist"
              aria-label={t('texSourceFiles')} data-texedit-tip={t('texTabsScrollHint')}>
              {openFiles.map(file => {
                const selected = pathKey(file.path) === pathKey(activeFile?.path)
                const tabDirty = (pathKey(file.path) === pathKey(doc.path) && dirty)
                  || draftsRef.current.has(pathKey(file.path))
                const preview = file.preview === true
                return (
                  <div key={file.path} ref={node => {
                    if (node) tabRefs.current.set(pathKey(file.path), node)
                    else tabRefs.current.delete(pathKey(file.path))
                  }} className="dsh-texedit-code-tab-wrap"
                    data-closable={openFiles.length > 1 ? 'true' : 'false'}
                    data-preview={preview ? 'true' : undefined} role="presentation">
                    <button type="button" role="tab" className="dsh-texedit-code-tab"
                      aria-selected={selected}
                      data-texedit-tip={preview ? `${file.relative} · ${t('texPreviewTabHint')}` : file.relative}
                      onClick={(event) => { if (event.detail <= 1) void switchFile(file) }}
                      onDoubleClick={preview ? () => pinPreviewTab(file) : undefined}>
                      <span className="dsh-texedit-code-tab-name">{file.relative}</span>
                      {tabDirty && (
                        <span className="dsh-texedit-code-tab-dirty" role="img"
                          aria-label={t('texUnsaved')} data-texedit-tip={t('texDirtyHint')} />
                      )}
                    </button>
                    {openFiles.length > 1 && (
                      <button type="button" className="dsh-texedit-code-tab-close"
                        aria-label={t('texCloseTab', { file: file.relative })} data-texedit-tip={t('texCloseTabHint')}
                        onClick={() => void requestCloseSourceTab(file)}><CloseGlyph /></button>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="dsh-texedit-code-tab-actions">
              <button type="button"
                className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary dsh-texedit-compile-btn"
                disabled={compiling || projectSaving} data-texedit-tip={t('texCompileHint')}
                onClick={() => void compile()}>
                {compiling ? t('texCompilingShort') : t('texCompile')}
              </button>
            </div>
          </div>
      {fileConflict !== null && (
        <div className="dsh-texedit-conflict" role="alert">
          <div className="dsh-texedit-conflict-row">
            <span className="dsh-texedit-conflict-text">
              {t('texConflictBanner', { file: fileConflict.relative })}
            </span>
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small" disabled={fileBusy}
              data-texedit-tip={t('texConflictDiffHint')} onClick={() => setShowConflictDiff(open => !open)}>
              {showConflictDiff ? t('texHideDiff') : t('texShowDiff')}
            </button>
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small" disabled={fileBusy}
              onClick={() => void reloadConflictFromDisk()}>{t('texReloadDisk')}</button>
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
              disabled={fileBusy} onClick={() => void keepLocalConflictVersion()}>{t('texKeepLocal')}</button>
          </div>
          {showConflictDiff && (
            <div className="dsh-texedit-conflict-diff">
              <div>
                <div className="dsh-texedit-conflict-label">{t('texLocalDraft')}</div>
                <pre>{doc.content}</pre>
              </div>
              <div>
                <div className="dsh-texedit-conflict-label">{t('texDiskVersion')}</div>
                <pre>{fileConflict.diskContent}</pre>
              </div>
            </div>
          )}
        </div>
      )}
      <div className="dsh-texedit-code-main">
        <SourceCodeEditor key={doc.path} initialValue={doc.content} initialLine={cursor.line}
          vimEnabled={vimEnabled} wrapLines={wrapLines} sourceStyle={sourceStyle}
          ariaLabel={t('texEditorLabel', { file: doc.relative })}
          onView={api => { cmApiRef.current = api }}
          onChange={value => setDoc(current => {
            if (current.content === value) return current
            const next = { ...current, content: value }
            docRef.current = next
            return next
          })}
          onCursor={(line, column) => setCursor(previous => previous.line === line && previous.column === column ? previous : { line, column })}
          onScroll={captureEditorScroll}
          onSave={() => { void saveCurrent() }}
          onComplete={(request) => {
            const file = activeRef.current
            if (file === null || !/\.(tex|sty|cls)$/i.test(file.path)) return Promise.resolve(null)
            return bridgePost('/completion', {
              projectDir: project.projectDir,
              filePath: file.path,
              document: request.document,
              position: request.position,
            })
          }}
          onAltClick={forwardFromSource}
          onJumpToPdf={forwardFromSource} />
      </div>
      <div className="dsh-texedit-code-status" data-kind={status.kind} role={status.kind === 'error' ? 'alert' : undefined}>
        <div className="dsh-texedit-code-statusline">
          <span className="dsh-texedit-code-message">
            {status.kind === 'error' ? status.text : ''}
          </span>
          <span className="dsh-texedit-code-cursor">{t('texCursor', { line: cursor.line, column: cursor.column })}</span>
        </div>
        {status.detail && <pre className="dsh-texedit-code-log">{status.detail}</pre>}
      </div>
        </div>
      </div>
      {fileMenu !== null && fileMenuPosition !== null && (
        <div ref={fileMenuRef} className="dsh-texedit-file-context-menu" role="menu"
          aria-label={t('texFileActions')} style={{ left: fileMenuPosition.left, top: fileMenuPosition.top }}
          onContextMenu={event => event.preventDefault()}>
          <button type="button" role="menuitem" disabled={fileActionsDisabled}
            onClick={() => {
              setFileMenu(null)
              openNewFileDialog(fileMenuDirectory)
            }}>{t('texNewFile')}</button>
          <button type="button" role="menuitem" disabled={fileActionsDisabled}
            onClick={() => {
              setFileMenu(null)
              openNewFolderDialog(fileMenuDirectory)
            }}>{t('texNewFolder')}</button>
          {fileMenuEntry !== null && (
            <>
              <div className="dsh-texedit-file-context-separator" role="separator" />
              <button type="button" role="menuitem" disabled={fileActionsDisabled || fileMenuProtected}
                data-texedit-tip={fileMenuProtected ? t('texFileRootProtected') : undefined}
                onClick={() => {
                  const entry = fileMenuEntry
                  setFileMenu(null)
                  openRenameDialog(entry)
                }}>{t('texRenameEntry')}</button>
              <button type="button" role="menuitem" disabled={fileActionsDisabled || fileMenuProtected}
                data-texedit-tip={fileMenuProtected ? t('texFileRootProtected') : undefined}
                onClick={() => {
                  const entry = fileMenuEntry
                  setFileMenu(null)
                  openDeleteDialog(entry)
                }}>{t('texDeleteEntry')}</button>
            </>
          )}
        </div>
      )}
      {fileDialog !== null && (
        <div className="dsh-texedit-file-dialog-backdrop" role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !fileBusy) setFileDialog(null)
          }}>
          <form className="dsh-texedit-file-dialog" role="dialog" aria-modal="true"
            aria-label={fileDialogTitle}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !fileBusy) setFileDialog(null)
            }}
            onSubmit={submitFileDialog}>
            <h2 className="dsh-texedit-file-dialog-title">{fileDialogTitle}</h2>
            {(fileDialog.kind === 'new-file' || fileDialog.kind === 'new-folder') && (
              <>
                <label className="dsh-texedit-file-dialog-field">
                  <span>{t('texFileLocation')}</span>
                  <input className="dsh-texedit-side-input" value={fileDialog.location}
                    data-texedit-tip={t('texFileLocationHint')} spellCheck={false}
                    onChange={event => setFileDialog(current => current === null
                      ? current : { ...current, location: event.target.value, error: '' })} />
                </label>
                <p className="dsh-texedit-file-dialog-hint">{t('texFileLocationHint')}</p>
                <label className="dsh-texedit-file-dialog-field">
                  <span>{fileDialog.kind === 'new-file' ? t('texFileName') : t('texFolderName')}</span>
                  <input className="dsh-texedit-side-input" value={fileDialog.name} autoFocus spellCheck={false}
                    placeholder={fileDialog.kind === 'new-file' ? t('texFileNamePlaceholder') : t('texFolderNamePlaceholder')}
                    onChange={event => setFileDialog(current => current === null
                      ? current : { ...current, name: event.target.value, error: '' })} />
                </label>
              </>
            )}
            {fileDialog.kind === 'rename' && (
              <>
                <p className="dsh-texedit-file-dialog-path">{fileDialogEntryRelative}</p>
                <label className="dsh-texedit-file-dialog-field">
                  <span>{fileDialog.entry.kind === 'file' ? t('texFileName') : t('texFolderName')}</span>
                  <input className="dsh-texedit-side-input" value={fileDialog.name} autoFocus spellCheck={false}
                    onChange={event => setFileDialog(current => current === null
                      ? current : { ...current, name: event.target.value, error: '' })} />
                </label>
              </>
            )}
            {fileDialog.kind === 'delete' && (
              <>
                <p>{t(fileDialog.entry.kind === 'directory' ? 'texFileDeleteFolderConfirm' : 'texFileDeleteConfirm', {
                  file: fileDialogEntryRelative, folder: fileDialogEntryRelative,
                })}</p>
                <p className="dsh-texedit-file-dialog-hint">{t('texFileDeleteHint')}</p>
              </>
            )}
            {fileDialog.error && <p className="dsh-texedit-file-dialog-error" role="alert">{fileDialog.error}</p>}
            <div className="dsh-texedit-file-dialog-actions">
              <button type="button" className="dsh-texedit-btn" disabled={fileBusy}
                autoFocus={fileDialog.kind === 'delete'} onClick={() => setFileDialog(null)}>{t('cancel')}</button>
              <button type="submit" className={`dsh-texedit-btn ${fileDialog.kind === 'delete' ? 'dsh-texedit-btn-danger' : 'dsh-texedit-btn-primary'}`}
                disabled={fileBusy}>{fileDialogTitle}</button>
            </div>
          </form>
        </div>
      )}
      {pendingTabClose !== null && (
        <div className="dsh-texedit-file-dialog-backdrop dsh-texedit-tab-close-backdrop" role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !tabCloseBusy) cancelTabClose()
          }}>
          <div className="dsh-texedit-file-dialog dsh-texedit-tab-close-dialog" role="dialog" aria-modal="true"
            aria-label={t('texCloseUnsavedTitle')}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !tabCloseBusy) cancelTabClose()
            }}>
            <h2 className="dsh-texedit-file-dialog-title">{t('texCloseUnsavedTitle')}</h2>
            <p>{t('texCloseUnsavedMessage', { file: pendingTabClose.relative })}</p>
            {tabCloseError && <p className="dsh-texedit-file-dialog-error" role="alert">{tabCloseError}</p>}
            <div className="dsh-texedit-file-dialog-actions">
              <button type="button" className="dsh-texedit-btn" disabled={tabCloseBusy}
                onClick={cancelTabClose}>{t('cancel')}</button>
              <button type="button" className="dsh-texedit-btn dsh-texedit-btn-danger" disabled={tabCloseBusy}
                onClick={() => void resolveTabClose('discard')}>{t('texCloseUnsavedDiscard')}</button>
              <button type="button" className="dsh-texedit-btn dsh-texedit-btn-primary" disabled={tabCloseBusy}
                autoFocus onClick={() => void resolveTabClose('save')}>{t('texCloseUnsavedSave')}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
