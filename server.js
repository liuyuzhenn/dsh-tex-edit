/**
 * Host half: a loopback-only filesystem/TeX bridge for the annotation UI.
 * It is deliberately tiny (read/save .tex, compile with latexmk, SyncTeX
 * forward/inverse). The renderer cannot write files or spawn processes itself.
 */
import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { BRIDGE_PORTS } from './src/bridgeConstants.js'

const ALLOWED_ROOTS = new Set()
const SOURCE_RE = /\.(tex|bib|sty|cls|bst|bbl)$/i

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
        if (/^(node_modules|build|out|dist)$/i.test(entry.name)) continue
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

function locateExecutable(name) {
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', ''] : ['']
  const dirs = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)
  dirs.push('C:\\texlive\\2023\\bin\\windows', 'C:\\texlive\\2024\\bin\\windows', 'C:\\texlive\\2025\\bin\\windows')
  for (const dir of dirs) {
    for (const ext of extensions) {
      const candidate = path.join(dir, name + ext)
      if (fsSync.existsSync(candidate)) return candidate
    }
  }
  throw new Error(`Cannot find ${name}. Ensure TeX Live is on PATH.`)
}

function run(exe, args, cwd, timeoutMs, onProgress) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, windowsHide: true, env: process.env })
    const output = []
    let size = 0
    let finished = false
    const append = (chunk) => {
      if (size > 120000) return
      const text = chunk.toString('utf8')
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
      reply(200, { ok: true, service: 'dsh-tex-edit-bridge', version: 3 })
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
      const rootTex = await findRootTex(pdfPath)
      if (rootTex === null) {
        reply(200, { ok: true, tex: null })
        return
      }
      const projectDir = path.dirname(rootTex)
      ALLOWED_ROOTS.add(projectDir)
      const files = await listSources(projectDir)
      const expectedPdf = path.join(projectDir, path.basename(rootTex).replace(/\.tex$/i, '.pdf'))
      const synctexPath = expectedPdf.replace(/\.pdf$/i, '.synctex.gz')
      let synctexMtimeMs = null
      try { synctexMtimeMs = (await fs.stat(synctexPath)).mtimeMs } catch {}
      reply(200, {
        ok: true,
        projectDir,
        rootTex,
        expectedPdf,
        synctexPath,
        synctexMtimeMs,
        files,
      })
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
    if (req.url === '/save' && req.method === 'POST') {
      const target = absolute(body.path)
      if (!allowedWrite(target)) throw new Error('Only project source files opened by /project can be written')
      if (typeof body.content !== 'string') throw new Error('Missing content')
      await fs.writeFile(target, body.content, 'utf8')
      const stat = await fs.stat(target)
      reply(200, { ok: true, path: target, mtimeMs: stat.mtimeMs, size: stat.size })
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
      const dir = path.dirname(rootTex)
      const latexmk = locateExecutable('latexmk')
      const result = await run(latexmk, [
        '-xelatex', '-synctex=1', '-interaction=nonstopmode', '-file-line-error', '-halt-on-error',
        path.basename(rootTex),
      ], dir, 180000)
      const expectedPdf = rootTex.replace(/\.tex$/i, '.pdf')
      let pdfMtimeMs = null
      try { pdfMtimeMs = (await fs.stat(expectedPdf)).mtimeMs } catch {}
      reply(200, { ok: result.code === 0, exitCode: result.code, output: result.output, pdfPath: expectedPdf, pdfMtimeMs })
      return
    }
    if (req.url === '/forward' && req.method === 'POST') {
      const rootTex = absolute(body.rootTex, 'rootTex')
      if (!allowedRead(rootTex)) throw new Error('rootTex is outside an inspected project')
      const file = absolute(body.file, 'file')
      const line = Math.max(1, Math.floor(Number(body.line) || 1))
      const column = Math.max(0, Math.floor(Number(body.column) || 0))
      const synctex = locateExecutable('synctex')
      const dir = path.dirname(rootTex)
      const pdf = rootTex.replace(/\.tex$/i, '.pdf')
      const result = await run(synctex, ['view', '-i', `${line}:${column}:${file}`, '-o', pdf], dir, 15000)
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
      const synctex = locateExecutable('synctex')
      const result = await run(synctex, ['edit', '-o', `${page}:${x.toFixed(3)}:${y.toFixed(3)}:${pdf}`], path.dirname(pdf), 15000)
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
      console.info(`[dsh-tex-edit] local TeX bridge listening on 127.0.0.1:${port}`)
      return server
    } catch (error) {
      if (error?.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error('No free loopback port for the dsh-tex-edit TeX bridge')
}
