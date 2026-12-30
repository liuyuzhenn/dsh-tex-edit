/** Host-side client for the bundled, stdio-based LaTeX language server. */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SERVER_PATH = fileURLToPath(new URL('./latexLspServer.js', import.meta.url))
const REQUEST_TIMEOUT = 5000

function offsetAt(text, position) {
  const targetLine = Number.isInteger(position?.line) ? Math.max(0, position.line) : 0
  const targetCharacter = Number.isInteger(position?.character) ? Math.max(0, position.character) : 0
  let start = 0
  for (let line = 0; line < targetLine; line++) {
    const next = text.indexOf('\n', start)
    if (next < 0) return text.length
    start = next + 1
  }
  const next = text.indexOf('\n', start)
  const end = next < 0 ? text.length : next
  return Math.min(end, start + targetCharacter)
}

class LspConnection {
  constructor(child, onExit) {
    this.child = child
    this.onExit = onExit
    this.buffer = Buffer.alloc(0)
    this.nextId = 1
    this.pending = new Map()
    this.closed = false
    child.stdin.on('error', () => {})
    child.stdout.on('data', chunk => this.receive(chunk))
    child.stderr.on('data', chunk => {
      const text = chunk.toString('utf8').trim()
      if (text.length > 0) console.warn('[dsh-tex-edit][latex-lsp]', text.slice(0, 800))
    })
    child.on('error', error => {
      this.fail(error)
      onExit?.()
    })
    child.on('exit', () => {
      this.closed = true
      this.fail(new Error('LaTeX language server exited'))
      onExit?.()
    })
  }

  send(message) {
    if (this.closed) throw new Error('LaTeX language server is not running')
    const payload = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }), 'utf8')
    this.child.stdin.write(`Content-Length: ${payload.length}\r\n\r\n`)
    this.child.stdin.write(payload)
  }

  request(method, params, timeout = REQUEST_TIMEOUT) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return
        this.pending.delete(id)
        reject(new Error(`LaTeX language server timed out: ${method}`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.send({ id, method, params })
      } catch (error) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      }
    })
  }

  notify(method, params) {
    this.send({ method, params })
  }

  receive(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk])
    while (true) {
      const headerEnd = this.buffer.indexOf('\r\n\r\n')
      if (headerEnd < 0) return
      const header = this.buffer.subarray(0, headerEnd).toString('ascii')
      const length = /Content-Length:\s*(\d+)/i.exec(header)
      if (length === null) {
        this.buffer = this.buffer.subarray(headerEnd + 4)
        continue
      }
      const bodyStart = headerEnd + 4
      const bodyEnd = bodyStart + Number(length[1])
      if (this.buffer.length < bodyEnd) return
      const body = this.buffer.subarray(bodyStart, bodyEnd).toString('utf8')
      this.buffer = this.buffer.subarray(bodyEnd)
      let message
      try {
        message = JSON.parse(body)
      } catch {
        continue
      }
      if (message.id === undefined || message.id === null) continue
      if (message.method !== undefined) {
        try {
          this.send({ id: message.id, result: null })
        } catch {}
        continue
      }
      const pending = this.pending.get(message.id)
      if (pending === undefined) continue
      this.pending.delete(message.id)
      clearTimeout(pending.timer)
      if (message.error !== undefined) {
        pending.reject(new Error(String(message.error?.message ?? 'LaTeX language server error')))
      } else {
        pending.resolve(message.result)
      }
    }
  }

  fail(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(error)
    }
    this.pending.clear()
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(new Error('LaTeX language server stopped'))
    }
    this.pending.clear()
    try { this.child.stdin.end() } catch {}
    try { this.child.kill() } catch {}
  }
}

export class LatexLspClient {
  constructor(projectDir) {
    this.projectDir = path.resolve(projectDir)
    this.connection = null
    this.startPromise = null
    this.documents = new Map()
    this.disposed = false
  }

  async start() {
    if (this.disposed) throw new Error('LaTeX language server was stopped')
    if (this.startPromise !== null) return this.startPromise
    this.startPromise = this.spawnAndInitialize().catch(error => {
      this.startPromise = null
      throw error
    })
    return this.startPromise
  }

  async spawnAndInitialize() {
    const env = { ...process.env }
    if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1'
    const child = spawn(process.execPath, [SERVER_PATH], {
      cwd: this.projectDir,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })
    const connection = new LspConnection(child, () => {
      if (this.connection === connection) {
        this.connection = null
        this.startPromise = null
        this.documents.clear()
      }
    })
    this.connection = connection
    const rootUri = pathToFileURL(this.projectDir).href
    try {
      await connection.request('initialize', {
        processId: process.pid,
        rootUri,
        workspaceFolders: [{ uri: rootUri, name: path.basename(this.projectDir) }],
        capabilities: {
          textDocument: {
            completion: { completionItem: { snippetSupport: true, documentationFormat: ['plaintext'] } },
          },
        },
      })
      connection.notify('initialized', {})
    } catch (error) {
      connection.dispose()
      if (this.connection === connection) this.connection = null
      this.startPromise = null
      throw error
    }
  }

  async complete({ filePath, document, position }) {
    await this.start()
    const connection = this.connection
    if (connection === null) throw new Error('LaTeX language server is not running')
    const absolute = path.resolve(filePath)
    const uri = pathToFileURL(absolute).href
    const existing = this.documents.get(uri)
    if (existing === undefined) {
      connection.notify('textDocument/didOpen', {
        textDocument: { uri, languageId: 'latex', version: 0, text: document },
      })
      this.documents.set(uri, { version: 0, text: document })
    } else if (existing.text !== document) {
      existing.version += 1
      existing.text = document
      connection.notify('textDocument/didChange', {
        textDocument: { uri, version: existing.version },
        contentChanges: [{ text: document }],
      })
    }
    const raw = await connection.request('textDocument/completion', {
      textDocument: { uri },
      position,
    })
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.items) ? raw.items : [])
    let from = null
    const items = []
    for (const item of list) {
      if (item === null || typeof item !== 'object') continue
      const label = typeof item.label === 'string' ? item.label : ''
      if (label.length === 0) continue
      const edit = item.textEdit !== null && item.textEdit !== undefined && !Array.isArray(item.textEdit)
        ? item.textEdit
        : null
      let insertText = item.insertText
      if (edit !== null && typeof edit.newText === 'string') {
        insertText = edit.newText
        const start = edit.range?.start
        if (start !== undefined && Number.isInteger(start.line) && Number.isInteger(start.character)
          && from === null) {
          from = offsetAt(document, start)
        }
      }
      if (typeof insertText !== 'string') insertText = label
      items.push({
        label,
        insertText,
        snippet: item.insertTextFormat === 2,
        kind: Number.isInteger(item.kind) ? item.kind : 0,
        ...(typeof item.detail === 'string' && item.detail.length > 0 ? { detail: item.detail } : {}),
        ...(typeof item.documentation === 'string' ? { documentation: item.documentation } : {}),
      })
    }
    return {
      from: from === null ? offsetAt(document, position) : from,
      items,
    }
  }

  dispose() {
    this.disposed = true
    const connection = this.connection
    this.connection = null
    this.startPromise = null
    this.documents.clear()
    connection?.dispose()
  }
}
