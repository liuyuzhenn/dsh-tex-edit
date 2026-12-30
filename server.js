/**
 * Host half: a loopback-only filesystem/TeX bridge for the annotation UI.
 * It is deliberately tiny (read/save .tex, compile with latexmk, SyncTeX
 * forward/inverse). The renderer cannot write files or spawn processes itself.
 */
import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { spawn } from 'node:child_process'
import { TextDecoder } from 'node:util'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { BRIDGE_PORTS } from './src/bridgeConstants.js'
import {
  acceptPendingReviews, decideProjectReview, readProjectAnnotations, reanchorProjectAnnotations, rememberAnnotationProject,
  stagePendingReviews, writeProjectAnnotations,
} from './src/annotationStore.js'
import { restoreFileSnapshot, saveFileSnapshot } from './src/fileSnapshots.js'
import { LatexLspClient } from './src/latexLspClient.js'
import { ensureReviewStaged, saveReviewEdits } from './src/reviewStore.js'

const ALLOWED_ROOTS = new Set()
const latexLspClients = new Map()
const SOURCE_RE = /\.(tex|bib|sty|cls|bst|bbl)$/i
const RESERVED_SOURCE_DIRS = new Set(['node_modules', 'build', 'out', 'dist'])
const PROJECT_CONFIG_FILE = '.dsh-tex-edit.json'
const COMPILERS = new Set(['auto', 'xelatex', 'lualatex', 'pdflatex'])
const DEFAULT_PROJECT_CONFIG = Object.freeze({
  version: 1, rootTex: '', compiler: 'auto', texVersion: 'auto', outputDir: '.', haltOnError: true, reviewChanges: true,
})
// SyncTeX builds differ in their output encoding: MiKTeX reports UTF-8 while
// TeX Live on Windows may use the console code page (GBK here). Decode these
// small responses with UTF-8 first and fall back to GBK when that is invalid.
const SYNCTEX_ENCODING = 'auto'

function json(res, status, value, allowedOrigin = null) {
  const body = JSON.stringify(value)
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Headers': 'content-type, x-dsh-tex-edit-token',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  }
  if (allowedOrigin !== null) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin
    headers.Vary = 'Origin'
  }
  res.writeHead(status, headers)
  res.end(body)
}

function sameToken(received, expected) {
  if (typeof received !== 'string' || received.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(received), Buffer.from(expected))
}

function isAllowedOrigin(origin, explicitOrigins) {
  if (typeof origin !== 'string') return false
  if (origin === 'dsh-app://app') return true
  if (explicitOrigins.has(origin)) return true
  try {
    const url = new URL(origin)
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  } catch {
    return false
  }
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 8 * 1024 * 1024) throw new Error('Request is too large')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function absolute(value, what = 'path') {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`Missing ${what}`)
  return path.resolve(value)
}

function isUnder(root, target) {
  const relative = path.relative(root, target)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function allowedRead(target) {
  return [...ALLOWED_ROOTS].some(root => (target === root || isUnder(root, target)) && SOURCE_RE.test(target))
}

function allowedWrite(target) {
  return [...ALLOWED_ROOTS].some(root => isUnder(root, target) && SOURCE_RE.test(target))
}

async function exists(file) {
  try { await fs.access(file); return true } catch { return false }
}

async function listSources(rootDir) {
  const result = []
  async function walk(dir, depth) {
    if (depth > 4 || result.length > 500) return
    let entries
    try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (RESERVED_SOURCE_DIRS.has(entry.name.toLowerCase())) continue
        await walk(full, depth + 1)
      } else if (entry.isFile() && SOURCE_RE.test(entry.name)) {
        result.push({
          path: full,
          relative: path.relative(rootDir, full).split(path.sep).join('/'),
          name: entry.name,
          ext: path.extname(entry.name).slice(1).toLowerCase(),
        })
      }
    }
  }
  await walk(rootDir, 0)
  result.sort((a, b) => (a.relative === 'main.tex' ? -1 : b.relative === 'main.tex' ? 1 : a.relative.localeCompare(b.relative)))
  return result
}

async function listDirectories(rootDir) {
  const result = []
  async function walk(dir, depth) {
    if (depth > 4 || result.length > 500) return
    let entries
    try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')
        || RESERVED_SOURCE_DIRS.has(entry.name.toLowerCase())) continue
      const full = path.join(dir, entry.name)
      result.push({
        path: full,
        relative: posixRelative(rootDir, full),
        name: entry.name,
      })
      await walk(full, depth + 1)
    }
  }
  await walk(rootDir, 0)
  result.sort((a, b) => a.relative.localeCompare(b.relative))
  return result
}

async function findRootTex(pdfPath) {
  const dir = path.dirname(pdfPath)
  const stem = path.basename(pdfPath).replace(/\.pdf$/i, '')
  const direct = [
    path.join(dir, `${stem}.tex`),
    path.join(dir, '..', `${stem}.tex`),
    path.join(dir, '..', 'main.tex'),
    path.join(dir, 'main.tex'),
  ]
  for (const candidate of direct) if (await exists(candidate)) return path.resolve(candidate)
  try {
    const files = (await fs.readdir(dir)).filter(name => name.toLowerCase().endsWith('.tex'))
    for (const name of files) {
      const candidate = path.join(dir, name)
      const text = await fs.readFile(candidate, 'utf8')
      if (text.includes('\\documentclass')) return path.resolve(candidate)
    }
  } catch {}
  return null
}

function samePath(left, right) {
  const a = path.resolve(left)
  const b = path.resolve(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function withinDirectory(root, target) {
  const relative = path.relative(root, target)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function posixRelative(root, target) {
  return path.relative(root, target).split(path.sep).join('/') || '.'
}

function requireTrackedProject(value) {
  const projectDir = absolute(value, 'projectDir')
  if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
  return projectDir
}

function latexLspClientFor(projectDir) {
  const key = process.platform === 'win32' ? projectDir.toLowerCase() : projectDir
  let client = latexLspClients.get(key)
  if (client === undefined) {
    client = new LatexLspClient(projectDir)
    latexLspClients.set(key, client)
  }
  return client
}

function validateEntryName(name) {
  if (typeof name !== 'string') throw new Error('Missing file or folder name')
  const value = name.trim()
  if (value.length === 0) throw new Error('The file or folder name cannot be empty')
  if (value !== name) throw new Error('The file or folder name cannot start or end with spaces')
  if (value === '.' || value === '..' || value.startsWith('.')) throw new Error('The file or folder name cannot start with a dot')
  if (value.length > 180) throw new Error('The file or folder name is too long')
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(value)) throw new Error('The file or folder name contains unsupported characters')
  if (/[. ]$/.test(value)) throw new Error('The file or folder name cannot end with a dot or space')
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(value)) throw new Error('That file or folder name is reserved by Windows')
  return value
}

async function projectRealPath(projectDir) {
  return await fs.realpath(projectDir)
}

async function resolveSourceParent(projectDir, value) {
  if (value !== undefined && typeof value !== 'string') throw new Error('Invalid folder')
  const raw = (value ?? '.').trim().replace(/\\/g, '/')
  if (raw === '' || raw === '.') {
    const realProject = await projectRealPath(projectDir)
    return { path: projectDir, relative: '.', real: realProject }
  }
  if (path.isAbsolute(raw) || /^[a-z]:/i.test(raw)) throw new Error('Folder must be relative to the project')
  const segments = raw.split('/').filter(Boolean)
  for (const segment of segments) {
    if (segment === '.' || segment === '..' || segment.startsWith('.')) throw new Error('Invalid folder')
    if (RESERVED_SOURCE_DIRS.has(segment.toLowerCase())) throw new Error('That folder is reserved by the build')
  }
  const parent = path.resolve(projectDir, ...segments)
  if (!withinDirectory(projectDir, parent) || samePath(parent, projectDir)) throw new Error('Folder is outside this project')
  let stat
  try { stat = await fs.lstat(parent) } catch { throw new Error('The target folder does not exist') }
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('The target folder is not a regular directory')
  const [realProject, realParent] = await Promise.all([projectRealPath(projectDir), fs.realpath(parent)])
  if (!withinDirectory(realProject, realParent)) throw new Error('Folder is outside this project')
  return { path: parent, relative: posixRelative(projectDir, parent), real: realParent }
}

async function resolveExistingEntry(projectDir, value) {
  const source = absolute(value)
  if (!withinDirectory(projectDir, source) || samePath(source, projectDir)) throw new Error('The item is outside this project')
  const relative = posixRelative(projectDir, source)
  if (relative.split('/').some(part => part.startsWith('.') || RESERVED_SOURCE_DIRS.has(part.toLowerCase()))) {
    throw new Error('Hidden files and build folders cannot be changed from the file tree')
  }
  let stat
  try { stat = await fs.lstat(source) } catch { throw new Error('The file or folder no longer exists') }
  if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) throw new Error('Only regular files and folders can be changed')
  if (stat.isFile() && !SOURCE_RE.test(source)) throw new Error('That file type is not supported by the source editor')
  const [realProject, realSource] = await Promise.all([projectRealPath(projectDir), fs.realpath(source)])
  if (!withinDirectory(realProject, realSource)) throw new Error('The item is outside this project')
  return { path: source, stat, relative, name: path.basename(source) }
}

async function protectedRoot(projectDir) {
  const settings = await loadProjectSettings(projectDir, null)
  return settings?.rootTex ?? null
}

function containsProtectedRoot(root, target) {
  return root !== null && (samePath(root, target) || isUnder(target, root))
}

function projectTree(projectDir) {
  return Promise.all([listSources(projectDir), listDirectories(projectDir)])
    .then(([files, directories]) => ({ files, directories }))
}

function sourceEntry(projectDir, full) {
  return {
    path: full,
    relative: posixRelative(projectDir, full),
    name: path.basename(full),
    ext: path.extname(full).slice(1).toLowerCase(),
  }
}

async function renameRegularEntry(source, target) {
  const resolvedSource = path.resolve(source)
  const resolvedTarget = path.resolve(target)
  if (resolvedSource === resolvedTarget) return
  const caseOnly = (process.platform === 'win32' || process.platform === 'darwin')
    && resolvedSource.toLowerCase() === resolvedTarget.toLowerCase()
  if (caseOnly) {
    const temporary = path.join(path.dirname(resolvedSource), `.rename-${randomBytes(6).toString('hex')}`)
    await fs.rename(resolvedSource, temporary)
    try {
      await fs.rename(temporary, resolvedTarget)
    } catch (error) {
      try { await fs.rename(temporary, resolvedSource) } catch {}
      throw error
    }
    return
  }
  if (await exists(resolvedTarget)) throw new Error('A file or folder with that name already exists')
  await fs.rename(resolvedSource, resolvedTarget)
}

async function moveEntryToTrash(projectDir, source) {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
  const run = path.join(projectDir, '.dsh-tex-edit', 'trash', `${stamp}-${randomBytes(4).toString('hex')}`)
  const destination = path.join(run, path.relative(projectDir, source))
  await fs.mkdir(path.dirname(destination), { recursive: true })
  await fs.rename(source, destination)
  return posixRelative(projectDir, destination)
}

async function loadProjectSettings(projectDir, fallbackRoot) {
  const configFile = path.join(projectDir, PROJECT_CONFIG_FILE)
  let raw = null
  let configExists = false
  let configError = null
  try {
    raw = JSON.parse(await fs.readFile(configFile, 'utf8'))
    configExists = true
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      raw = null
      configError = 'invalid'
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      configExists = true
      configError = 'unreadable'
    }
  }

  let rootTex = null
  if (typeof raw?.rootTex === 'string' && raw.rootTex.trim().length > 0 && !path.isAbsolute(raw.rootTex)) {
    const candidate = path.resolve(projectDir, raw.rootTex)
    try {
      if (withinDirectory(projectDir, candidate) && candidate !== projectDir
        && /\.tex$/i.test(candidate) && fsSync.statSync(candidate).isFile()) rootTex = candidate
    } catch {}
  }
  if (rootTex === null && fallbackRoot !== null && withinDirectory(projectDir, fallbackRoot)) rootTex = path.resolve(fallbackRoot)
  if (rootTex === null) return null

  let outputDir = '.'
  if (typeof raw?.outputDir === 'string' && raw.outputDir.trim().length > 0 && !path.isAbsolute(raw.outputDir.trim())) {
    const candidate = path.resolve(projectDir, raw.outputDir.trim())
    if (withinDirectory(projectDir, candidate)) outputDir = posixRelative(projectDir, candidate)
  }
  const compiler = typeof raw?.compiler === 'string' && COMPILERS.has(raw.compiler) ? raw.compiler : DEFAULT_PROJECT_CONFIG.compiler
  const texVersion = typeof raw?.texVersion === 'string' && raw.texVersion.trim().length > 0 && raw.texVersion.trim().length <= 160
    ? raw.texVersion.trim() : DEFAULT_PROJECT_CONFIG.texVersion

  return {
    configFile,
    configExists,
    configError,
    rootTex,
    config: {
      version: 1,
      rootTex: posixRelative(projectDir, rootTex),
      compiler,
      texVersion,
      outputDir,
      haltOnError: raw?.haltOnError !== false,
      reviewChanges: raw?.reviewChanges !== false,
    },
  }
}

function executableExtensions() {
  return process.platform === 'win32' ? ['.exe', '.cmd', ''] : ['']
}

function executableIn(directory, name) {
  for (const ext of executableExtensions()) {
    const candidate = path.join(directory, name + ext)
    try { if (fsSync.statSync(candidate).isFile()) return candidate } catch {}
  }
  return null
}

function discoverTexInstallations() {
  const directories = []
  const seen = new Set()
  const add = (directory) => {
    if (typeof directory !== 'string' || directory.length === 0) return
    const resolved = path.resolve(directory)
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved
    if (seen.has(key)) return
    seen.add(key)
    directories.push(resolved)
  }
  for (const directory of (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)) add(directory)
  if (process.platform === 'win32') {
    const programDirs = [
      process.env.ProgramFiles,
      process.env.ProgramW6432,
      process.env['ProgramFiles(x86)'],
      'C:\\Program Files',
    ]
    if (process.env.LOCALAPPDATA) programDirs.push(path.join(process.env.LOCALAPPDATA, 'Programs'))
    for (const base of programDirs) {
      if (typeof base !== 'string' || base.length === 0) continue
      add(path.join(base, 'MiKTeX', 'miktex', 'bin', 'x64'))
      add(path.join(base, 'MiKTeX', 'miktex', 'bin'))
    }
    try {
      const texlive = 'C:\\texlive'
      for (const entry of fsSync.readdirSync(texlive, { withFileTypes: true })) {
        if (entry.isDirectory()) add(path.join(texlive, entry.name, 'bin', 'windows'))
      }
    } catch {}
  }

  const installations = []
  for (const directory of directories) {
    if (executableIn(directory, 'latexmk') === null || executableIn(directory, 'synctex') === null) continue
    const match = /[\\/]texlive[\\/]([^\\/]+)[\\/]bin(?:[\\/]|$)/i.exec(directory)
    const miktex = executableIn(directory, 'miktex.exe') !== null
    const key = process.platform === 'win32' ? directory.toLowerCase() : directory
    let id
    let label
    if (match !== null) {
      id = `texlive-${match[1].toLowerCase()}`
      label = `TeX Live ${match[1]}`
    } else if (miktex) {
      id = `miktex:${key}`
      label = 'MiKTeX'
    } else {
      id = key
      label = path.basename(directory)
    }
    installations.push({ id, label, path: directory })
  }
  return installations
}

function resolveTexInstallation(requested) {
  const installations = discoverTexInstallations()
  let active = requested !== 'auto' ? installations.find(item => item.id === requested) ?? null : installations[0] ?? null
  let fallbackFrom = null
  if (requested !== 'auto' && active === null) {
    fallbackFrom = requested
    active = installations[0] ?? null
  }
  return { installations, active, fallbackFrom }
}

function texExecutable(active, name) {
  if (active === null) {
    throw new Error('No TeX installation was detected. Ensure TeX Live or MiKTeX provides latexmk, a TeX engine and synctex.')
  }
  const executable = executableIn(active.path, name)
  if (executable === null) throw new Error(`Cannot find ${name} in ${active.path}.`)
  return executable
}

function discoverPerlDirectory() {
  const directories = []
  const seen = new Set()
  const add = (directory) => {
    if (typeof directory !== 'string' || directory.length === 0) return
    const resolved = path.resolve(directory)
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved
    if (seen.has(key)) return
    seen.add(key)
    directories.push(resolved)
  }
  for (const directory of (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)) add(directory)
  if (process.platform === 'win32') {
    const programDirs = [
      process.env.ProgramFiles,
      process.env.ProgramW6432,
      process.env['ProgramFiles(x86)'],
      'C:\\Program Files',
    ]
    for (const base of programDirs) {
      if (typeof base !== 'string' || base.length === 0) continue
      add(path.join(base, 'Strawberry', 'perl', 'bin'))
      add(path.join(base, 'Git', 'usr', 'bin'))
    }
    if (process.env.LOCALAPPDATA) {
      add(path.join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'usr', 'bin'))
      add(path.join(process.env.LOCALAPPDATA, 'Programs', 'Strawberry', 'perl', 'bin'))
    }
    add('C:\\Strawberry\\perl\\bin')
    add('C:\\msys64\\usr\\bin')
    add('C:\\cygwin64\\bin')
  }
  for (const directory of directories) {
    if (executableIn(directory, 'perl') !== null) return directory
  }
  return null
}

function environmentWithTex(active) {
  const environment = { ...process.env }
  const pathKey = Object.keys(environment).find(key => key.toLowerCase() === 'path') ?? 'PATH'
  const entries = [active.path]
  if (active.id.startsWith('miktex:')) {
    const perl = discoverPerlDirectory()
    if (perl === null) {
      throw new Error('MiKTeX latexmk requires Perl. Install Strawberry Perl or Git for Windows, or add a directory containing perl.exe to PATH, then retry the compile.')
    }
    entries.push(perl)
  }
  environment[pathKey] = `${entries.join(path.delimiter)}${path.delimiter}${environment[pathKey] ?? ''}`
  return environment
}

function activeCompilerFor(rootTex, configured) {
  if (configured !== 'auto') return configured
  try {
    const text = fsSync.readFileSync(rootTex, 'utf8')
    const magic = /^[ \t]*%+[ \t]*!TEX[ \t]+(?:TS-)?program[ \t]*=[ \t]*(xelatex|lualatex|pdflatex)\b/im.exec(text)
    if (magic !== null) return magic[1].toLowerCase()
  } catch {}
  return 'xelatex'
}

async function inspectTexProject(pdfPath) {
  const discoveredRoot = await findRootTex(pdfPath)
  let projectDir = discoveredRoot === null ? null : path.dirname(discoveredRoot)
  if (projectDir === null) {
    for (const candidate of [path.dirname(pdfPath), path.dirname(path.dirname(pdfPath))]) {
      try {
        if (fsSync.statSync(path.join(candidate, PROJECT_CONFIG_FILE)).isFile()) {
          projectDir = candidate
          break
        }
      } catch {}
    }
  }
  if (projectDir === null) return null
  const settings = await loadProjectSettings(projectDir, discoveredRoot)
  if (settings === null) return null
  ALLOWED_ROOTS.add(projectDir)
  rememberAnnotationProject(projectDir, pdfPath, settings.rootTex)

  const tex = resolveTexInstallation(settings.config.texVersion)
  const config = { ...settings.config, texVersion: tex.fallbackFrom === null && tex.active !== null ? settings.config.texVersion : 'auto' }
  const compiler = activeCompilerFor(settings.rootTex, config.compiler)
  const buildDir = path.resolve(projectDir, config.outputDir)
  const outputStem = path.basename(settings.rootTex).replace(/\.tex$/i, '')
  const expectedPdf = path.join(buildDir, `${outputStem}.pdf`)
  const expectedSynctex = path.join(buildDir, `${outputStem}.synctex.gz`)
  const actualSynctex = pdfPath.replace(/\.pdf$/i, '.synctex.gz')
  let inversePdfPath = expectedPdf
  let syncSource = 'missing'
  if (await exists(actualSynctex)) {
    inversePdfPath = pdfPath
    syncSource = 'opened'
  } else if (await exists(expectedSynctex)) {
    syncSource = 'configured'
  } else {
    const legacyPdf = path.join(path.dirname(settings.rootTex), `${outputStem}.pdf`)
    const legacySynctex = legacyPdf.replace(/\.pdf$/i, '.synctex.gz')
    if (await exists(legacySynctex)) {
      inversePdfPath = legacyPdf
      syncSource = 'root'
    }
  }
  let synctexMtimeMs = null
  try { synctexMtimeMs = (await fs.stat(inversePdfPath.replace(/\.pdf$/i, '.synctex.gz'))).mtimeMs } catch {}
  const [files, directories] = await Promise.all([
    listSources(projectDir),
    listDirectories(projectDir),
  ])

  return {
    ok: true,
    projectDir,
    pdfPath,
    rootTex: settings.rootTex,
    expectedPdf,
    expectedSynctexPath: expectedSynctex,
    inversePdfPath,
    syncSource,
    synctexPath: inversePdfPath.replace(/\.pdf$/i, '.synctex.gz'),
    synctexMtimeMs,
    files,
    directories,
    config,
    configPath: settings.configFile,
    configExists: settings.configExists,
    configError: settings.configError,
    autoRootTex: discoveredRoot,
    compiler,
    texInstallations: tex.installations,
    activeTex: tex.active,
    texFallbackFrom: tex.fallbackFrom,
  }
}

function validateProjectConfig(value, projectDir) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid project settings')
  if (typeof value.rootTex !== 'string' || value.rootTex.trim().length === 0 || path.isAbsolute(value.rootTex)) {
    throw new Error('Main document must be a relative .tex path inside the project')
  }
  const rootTex = path.resolve(projectDir, value.rootTex.trim())
  let rootIsFile = false
  try { rootIsFile = fsSync.statSync(rootTex).isFile() } catch {}
  if (!withinDirectory(projectDir, rootTex) || rootTex === projectDir || !/\.tex$/i.test(rootTex) || !rootIsFile) {
    throw new Error('Main document must be an existing .tex file inside the project')
  }
  if (typeof value.compiler !== 'string' || !COMPILERS.has(value.compiler)) throw new Error('Unsupported compiler')
  if (typeof value.texVersion !== 'string' || value.texVersion.trim().length === 0 || value.texVersion.length > 160) throw new Error('Invalid TeX version')
  if (typeof value.outputDir !== 'string' || path.isAbsolute(value.outputDir.trim())) throw new Error('Output directory must be relative to the project')
  const buildDir = path.resolve(projectDir, value.outputDir.trim() || '.')
  if (!withinDirectory(projectDir, buildDir)) throw new Error('Output directory must stay inside the project')
  let existing = null
  try { existing = fsSync.statSync(buildDir) } catch {}
  if (existing !== null && !existing.isDirectory()) throw new Error('Output path is not a directory')
  if (existing === null) fsSync.mkdirSync(buildDir, { recursive: true })
  return {
    version: 1,
    rootTex: posixRelative(projectDir, rootTex),
    compiler: value.compiler,
    texVersion: value.texVersion.trim(),
    outputDir: posixRelative(projectDir, buildDir),
    haltOnError: value.haltOnError !== false,
    reviewChanges: value.reviewChanges !== false,
  }
}

function decodeAutoText(chunks) {
  const bytes = Buffer.concat(chunks)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gbk').decode(bytes)
  }
}

function run(exe, args, cwd, timeoutMs, onProgress, encoding = 'utf-8', environment = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, windowsHide: true, env: environment })
    const output = []
    const rawChunks = encoding === 'auto' ? [] : null
    const decoder = rawChunks === null ? new TextDecoder(encoding) : null
    let size = 0
    let finished = false
    const append = (chunk) => {
      if (size > 120000) return
      if (rawChunks !== null) {
        rawChunks.push(chunk)
        size += chunk.length
        onProgress?.()
        return
      }
      const text = decoder.decode(chunk, { stream: true })
      if (text.length === 0) return
      size += text.length
      output.push(text)
      onProgress?.()
    }
    const timer = setTimeout(() => {
      if (finished) return
      finished = true
      try { child.kill() } catch {}
      reject(new Error(`Command timed out after ${Math.round(timeoutMs / 1000)}s`))
    }, timeoutMs)
    child.stdout.on('data', append)
    child.stderr.on('data', append)
    child.on('error', (error) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      if (rawChunks !== null) {
        resolve({ code, output: decodeAutoText(rawChunks).slice(-30000) })
        return
      }
      const tail = decoder.decode()
      if (tail.length > 0) output.push(tail)
      resolve({ code, output: output.join('').slice(-30000) })
    })
  })
}

function parseForward(output) {
  const results = []
  let current = null
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('Output:')) {
      if (current !== null) results.push(current)
      current = { output: line.slice(7) }
    } else if (current !== null) {
      const pair = /^(Page|x|y|W|H):\s*(-?[0-9.]+)/.exec(line)
      if (pair !== null) current[pair[1] === 'W' ? 'width' : pair[1] === 'H' ? 'height' : pair[1].toLowerCase()] = Number(pair[2])
    }
  }
  if (current !== null) results.push(current)
  return results.filter(item => Number.isFinite(item.page) && Number.isFinite(item.x) && Number.isFinite(item.y))
    .map(item => ({ page: item.page, x: item.x, y: item.y, width: item.width ?? 0, height: item.height ?? 0 }))
}

function parseInverse(output) {
  const results = []
  let current = null
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim()
    if (line === 'SyncTeX result begin') continue
    if (line === 'SyncTeX result end') continue
    if (line.startsWith('Input:')) {
      if (current !== null) results.push(current)
      current = { input: path.normalize(line.slice(6).trim()) }
    } else if (current !== null && line.startsWith('Line:')) {
      current.line = Number(line.slice(5).trim())
    } else if (current !== null && line.startsWith('Column:')) {
      current.column = Number(line.slice(7).trim())
    }
  }
  if (current !== null) results.push(current)
  return results.filter(item => Number.isInteger(item.line) && item.line > 0 && typeof item.input === 'string')
}

/** Shared compile operation for both the toolbar button and the restricted AI tool. */
export async function compileTexProject(projectDir, rootTex) {
  projectDir = path.resolve(projectDir)
  rootTex = path.resolve(rootTex)
  if (!/\.tex$/i.test(rootTex) || !allowedRead(rootTex)) throw new Error('rootTex is outside the inspected project')
  if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
  const settings = await loadProjectSettings(projectDir, rootTex)
  if (settings === null || !samePath(settings.rootTex, rootTex)) throw new Error('Project root changed; reopen the project settings')
  const dir = path.dirname(rootTex)
  const tex = resolveTexInstallation(settings.config.texVersion)
  const active = tex.active
  const compiler = activeCompilerFor(rootTex, settings.config.compiler)
  const latexmk = texExecutable(active, 'latexmk')
  texExecutable(active, compiler)
  const buildDir = path.resolve(projectDir, settings.config.outputDir)
  fsSync.mkdirSync(buildDir, { recursive: true })
  const args = [`-${compiler}`, '-synctex=1', '-interaction=nonstopmode', '-file-line-error']
  if (settings.config.haltOnError) args.push('-halt-on-error')
  if (!samePath(buildDir, dir)) args.push(`-outdir=${buildDir}`)
  args.push(path.basename(rootTex))
  const result = await run(latexmk, args, dir, 180000, undefined, 'utf-8', environmentWithTex(active))
  const expectedPdf = path.join(buildDir, `${path.basename(rootTex).replace(/\.tex$/i, '')}.pdf`)
  let pdfMtimeMs = null
  try { pdfMtimeMs = (await fs.stat(expectedPdf)).mtimeMs } catch {}
  return {
    ok: result.code === 0, exitCode: result.code, output: result.output,
    pdfPath: expectedPdf, pdfMtimeMs, compiler, texVersion: active?.id ?? null,
  }
}

async function handle(req, res, state) {
  const requestOrigin = req.headers.origin
  const allowedOrigin = isAllowedOrigin(requestOrigin, state.allowedOrigins) ? requestOrigin : null
  const reply = (status, value) => json(res, status, value, allowedOrigin)
  try {
    if (req.method === 'OPTIONS') {
      const headers = {
        'Access-Control-Allow-Headers': 'content-type, x-dsh-tex-edit-token',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Max-Age': '600',
      }
      if (allowedOrigin !== null) {
        headers['Access-Control-Allow-Origin'] = allowedOrigin
        headers.Vary = 'Origin'
      }
      res.writeHead(204, headers)
      res.end()
      return
    }
    if (req.url === '/health' && req.method === 'GET') {
      reply(200, { ok: true, service: 'dsh-tex-edit-bridge', version: 7 })
      return
    }
    // A browser may read the per-launch token only from the DSH origin.
    // Non-browser local tools have no Origin header and already have file access.
    if (req.url === '/session' && req.method === 'POST') {
      if (requestOrigin !== undefined && allowedOrigin === null) {
        reply(403, { ok: false, error: 'Origin is not allowed' })
        return
      }
      reply(200, { ok: true, token: state.token })
      return
    }
    if (!sameToken(req.headers['x-dsh-tex-edit-token'], state.token)) {
      reply(403, { ok: false, error: 'Forbidden' })
      return
    }
    const body = req.method === 'POST' ? await readJson(req) : {}
    if (req.url === '/project' && req.method === 'POST') {
      const pdfPath = absolute(body.pdfPath, 'pdfPath')
      if (!/\.pdf$/i.test(pdfPath)) throw new Error('Expected a .pdf path')
      const project = await inspectTexProject(pdfPath)
      if (project === null) {
        reply(200, { ok: true, tex: null })
        return
      }
      await stagePendingReviews(project.projectDir).catch(error => {
        console.warn('[dsh-tex-edit] could not stage pending reviews', error)
      })
      reply(200, project)
      return
    }
    if (req.url === '/project-config' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      const pdfPath = absolute(body.pdfPath, 'pdfPath')
      if (!/\.pdf$/i.test(pdfPath) || !withinDirectory(projectDir, pdfPath)) throw new Error('pdfPath is outside this project')
      const config = validateProjectConfig(body.config, projectDir)
      await fs.writeFile(path.join(projectDir, PROJECT_CONFIG_FILE), `${JSON.stringify(config, null, 2)}\n`, 'utf8')
      if (!config.reviewChanges) await acceptPendingReviews(projectDir)
      const project = await inspectTexProject(pdfPath)
      if (project === null) throw new Error('Project sources are no longer available')
      reply(200, project)
      return
    }
    if (req.url === '/file-create' && req.method === 'POST') {
      const projectDir = requireTrackedProject(body.projectDir)
      const parent = await resolveSourceParent(projectDir, body.parent)
      const name = validateEntryName(body.name)
      const kind = body.kind
      if (kind !== 'file' && kind !== 'directory') throw new Error('Unsupported file operation kind')
      const target = path.join(parent.path, name)
      if (!withinDirectory(projectDir, target)) throw new Error('Target is outside this project')
      if (kind === 'directory') {
        if (RESERVED_SOURCE_DIRS.has(name.toLowerCase())) throw new Error('That folder is reserved by the build')
        if (await exists(target)) throw new Error('A file or folder with that name already exists')
        try {
          await fs.mkdir(target)
        } catch (error) {
          if (error?.code === 'EEXIST') throw new Error('A file or folder with that name already exists')
          throw error
        }
        const tree = await projectTree(projectDir)
        reply(200, { ok: true, ...tree, entry: { path: target, relative: posixRelative(projectDir, target), name } })
        return
      }
      if (!SOURCE_RE.test(target)) {
        throw new Error('Supported source extensions are .tex, .bib, .sty, .cls, .bst and .bbl')
      }
      try {
        await fs.writeFile(target, '', { encoding: 'utf8', flag: 'wx' })
      } catch (error) {
        if (error?.code === 'EEXIST') throw new Error('A file or folder with that name already exists')
        throw error
      }
      const tree = await projectTree(projectDir)
      reply(200, { ok: true, ...tree, entry: sourceEntry(projectDir, target) })
      return
    }
    if (req.url === '/file-rename' && req.method === 'POST') {
      const projectDir = requireTrackedProject(body.projectDir)
      const entry = await resolveExistingEntry(projectDir, body.path)
      const name = validateEntryName(body.name)
      const target = path.join(path.dirname(entry.path), name)
      if (!withinDirectory(projectDir, target)) throw new Error('Target is outside this project')
      const root = await protectedRoot(projectDir)
      if (containsProtectedRoot(root, entry.path)) throw new Error('The main document and its parent folders cannot be renamed here')
      if (entry.stat.isDirectory() && RESERVED_SOURCE_DIRS.has(name.toLowerCase())) {
        throw new Error('That folder name is reserved by the build')
      }
      if (entry.stat.isFile() && !SOURCE_RE.test(target)) {
        throw new Error('Supported source extensions are .tex, .bib, .sty, .cls, .bst and .bbl')
      }
      await renameRegularEntry(entry.path, target)
      const tree = await projectTree(projectDir)
      const renamed = entry.stat.isFile()
        ? sourceEntry(projectDir, target)
        : { path: target, relative: posixRelative(projectDir, target), name }
      reply(200, { ok: true, ...tree, entry: renamed })
      return
    }
    if (req.url === '/file-delete' && req.method === 'POST') {
      const projectDir = requireTrackedProject(body.projectDir)
      const entry = await resolveExistingEntry(projectDir, body.path)
      const root = await protectedRoot(projectDir)
      if (containsProtectedRoot(root, entry.path)) throw new Error('The main document and its parent folders cannot be deleted here')
      const trash = await moveEntryToTrash(projectDir, entry.path)
      const tree = await projectTree(projectDir)
      reply(200, { ok: true, ...tree, trash })
      return
    }
    if (req.url === '/annotations' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      reply(200, { ok: true, ...(await readProjectAnnotations(projectDir)) })
      return
    }
    if (req.url === '/annotations-save' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      if (!Array.isArray(body.annotations)) throw new Error('annotations must be an array')
      reply(200, { ok: true, ...(await writeProjectAnnotations(projectDir, body.annotations)) })
      return
    }
    if (req.url === '/annotations-reanchor' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      if (!Array.isArray(body.annotations)) throw new Error('annotations must be an array')
      reply(200, { ok: true, ...(await reanchorProjectAnnotations(projectDir, body.annotations)) })
      return
    }
    if (req.url === '/review-get' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      reply(200, { ok: true, review: await ensureReviewStaged(projectDir, body.id) })
      return
    }
    if (req.url === '/review-decide' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      reply(200, { ok: true, ...(await decideProjectReview(projectDir, body.id, body.decision, body.note)) })
      return
    }
    if (req.url === '/review-save' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      if (!Array.isArray(body.files)) throw new Error('files must be an array')
      reply(200, { ok: true, review: await saveReviewEdits(projectDir, body.id, body.files) })
      return
    }
    if (req.url === '/read' && req.method === 'POST') {
      const target = absolute(body.path)
      if (!allowedRead(target)) throw new Error('Only project source files opened by /project can be read')
      const text = await fs.readFile(target, 'utf8')
      const stat = await fs.stat(target)
      reply(200, { ok: true, path: target, content: text, mtimeMs: stat.mtimeMs, size: stat.size })
      return
    }
    if (req.url === '/completion' && req.method === 'POST') {
      const projectDir = requireTrackedProject(body.projectDir)
      const filePath = absolute(body.filePath, 'filePath')
      if (!withinDirectory(projectDir, filePath)) throw new Error('The file is outside this project')
      if (typeof body.document !== 'string') throw new Error('Missing document')
      if (body.document.length > 8 * 1024 * 1024) throw new Error('The document is too large for completion')
      const position = body.position
      if (!position || !Number.isInteger(position.line) || !Number.isInteger(position.character)
        || position.line < 0 || position.character < 0) {
        throw new Error('Missing completion position')
      }
      if (!/\.(tex|sty|cls)$/i.test(filePath)) {
        reply(200, { ok: true, from: null, items: [] })
        return
      }
      const result = await latexLspClientFor(projectDir).complete({
        filePath,
        document: body.document,
        position: { line: position.line, character: position.character },
      })
      reply(200, { ok: true, ...result })
      return
    }
    if (req.url === '/file-state' && req.method === 'POST') {
      const target = absolute(body.path, 'path')
      if (!allowedRead(target)) throw new Error('Only project source files opened by /project can be inspected')
      const stat = await fs.stat(target)
      reply(200, { ok: true, path: target, mtimeMs: stat.mtimeMs, size: stat.size })
      return
    }
    if (req.url === '/save' && req.method === 'POST') {
      const target = absolute(body.path)
      if (!allowedWrite(target)) throw new Error('Only project source files opened by /project can be written')
      if (typeof body.content !== 'string') throw new Error('Missing content')
      let diskContent = null
      try { diskContent = await fs.readFile(target, 'utf8') } catch {}
      if (body.force !== true && typeof body.expectedContent === 'string' && diskContent !== null
        && diskContent !== body.expectedContent) {
        const stat = await fs.stat(target)
        reply(409, {
          ok: false, conflict: true, error: 'File changed on disk',
          path: target, mtimeMs: stat.mtimeMs, content: diskContent,
        })
        return
      }
      await fs.writeFile(target, body.content, 'utf8')
      const stat = await fs.stat(target)
      reply(200, { ok: true, path: target, mtimeMs: stat.mtimeMs, size: stat.size })
      return
    }
    if (req.url === '/snapshot-save' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      const snapshot = await saveFileSnapshot(projectDir, absolute(body.path, 'path'), body.content, body.reason, body.annotationId)
      reply(200, { ok: true, snapshot })
      return
    }
    if (req.url === '/snapshot-restore' && req.method === 'POST') {
      const projectDir = absolute(body.projectDir, 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      reply(200, { ok: true, ...(await restoreFileSnapshot(projectDir, body.id)) })
      return
    }
    if (req.url === '/pdf' && req.method === 'POST') {
      const target = absolute(body.pdfPath, 'pdfPath')
      if (![...ALLOWED_ROOTS].some(root => isUnder(root, target)) || !/\.pdf$/i.test(target)) {
        throw new Error('pdfPath is outside an inspected project')
      }
      const bytes = await fs.readFile(target)
      const headers = {
        'Content-Type': 'application/pdf',
        'Content-Length': bytes.length,
        'Cache-Control': 'no-store',
      }
      if (allowedOrigin !== null) {
        headers['Access-Control-Allow-Origin'] = allowedOrigin
        headers.Vary = 'Origin'
      }
      res.writeHead(200, headers)
      res.end(bytes)
      return
    }
    if (req.url === '/compile' && req.method === 'POST') {
      const rootTex = absolute(body.rootTex, 'rootTex')
      if (!/\.tex$/i.test(rootTex) || !allowedRead(rootTex)) throw new Error('rootTex is outside an inspected project')
      const projectDir = absolute(body.projectDir ?? path.dirname(rootTex), 'projectDir')
      if (![...ALLOWED_ROOTS].some(root => samePath(root, projectDir))) throw new Error('Project was not inspected')
      reply(200, { ok: true, ...(await compileTexProject(projectDir, rootTex)) })
      return
    }
    if (req.url === '/forward' && req.method === 'POST') {
      const rootTex = absolute(body.rootTex, 'rootTex')
      if (!allowedRead(rootTex)) throw new Error('rootTex is outside an inspected project')
      const file = absolute(body.file, 'file')
      const line = Math.max(1, Math.floor(Number(body.line) || 1))
      const column = Math.max(0, Math.floor(Number(body.column) || 0))
      const pdf = body.pdfPath ? absolute(body.pdfPath, 'pdfPath') : rootTex.replace(/\.tex$/i, '.pdf')
      if (![...ALLOWED_ROOTS].some(root => isUnder(root, pdf)) || !/\.pdf$/i.test(pdf)) throw new Error('pdfPath is outside an inspected project')
      const tex = resolveTexInstallation(typeof body.texVersion === 'string' ? body.texVersion : 'auto')
      const synctex = texExecutable(tex.active, 'synctex')
      const result = await run(synctex, ['view', '-i', `${line}:${column}:${file}`, '-o', pdf], path.dirname(pdf), 15000, undefined, SYNCTEX_ENCODING)
      reply(200, { ok: result.code === 0, boxes: parseForward(result.output), output: result.code === 0 ? undefined : result.output })
      return
    }
    if (req.url === '/inverse' && req.method === 'POST') {
      const pdf = absolute(body.pdfPath, 'pdfPath')
      if (![...ALLOWED_ROOTS].some(root => isUnder(root, pdf)) || !/\.pdf$/i.test(pdf)) {
        throw new Error('pdfPath is outside an inspected project')
      }
      const page = Math.max(1, Math.floor(Number(body.page) || 1))
      const x = Number(body.x)
      const y = Number(body.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid PDF point')
      const tex = resolveTexInstallation(typeof body.texVersion === 'string' ? body.texVersion : 'auto')
      const synctex = texExecutable(tex.active, 'synctex')
      const result = await run(synctex, ['edit', '-o', `${page}:${x.toFixed(3)}:${y.toFixed(3)}:${pdf}`], path.dirname(pdf), 15000, undefined, SYNCTEX_ENCODING)
      reply(200, { ok: result.code === 0, hits: parseInverse(result.output), output: result.code === 0 ? undefined : result.output })
      return
    }
    reply(404, { ok: false, error: 'Unknown bridge action' })
  } catch (error) {
    try { reply(500, { ok: false, error: error instanceof Error ? error.message : String(error) }) } catch {}
  }
}

function listenOnce(port, state) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => { void handle(req, res, state) })
    const onError = (error) => { server.removeListener('listening', onListening); reject(error) }
    const onListening = () => { server.removeListener('error', onError); resolve(server) }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

export async function startPdfEditBridge(options = {}) {
  const state = {
    token: randomBytes(32).toString('hex'),
    allowedOrigins: new Set(options.allowedOrigins ?? []),
  }
  for (const port of BRIDGE_PORTS) {
    try {
      const server = await listenOnce(port, state)
      server.on('error', error => { console.warn('[dsh-tex-edit] bridge error', error) })
      server.on('close', () => {
        for (const client of latexLspClients.values()) client.dispose()
        latexLspClients.clear()
      })
      console.info(`[dsh-tex-edit] local TeX bridge listening on 127.0.0.1:${port}`)
      return server
    } catch (error) {
      if (error?.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error('No free loopback port for the dsh-tex-edit TeX bridge')
}
