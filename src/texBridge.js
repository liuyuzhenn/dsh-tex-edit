/** Browser side of the loopback-only Host bridge. The access token is issued per Host launch (v4). */
import { BRIDGE_PORTS } from './bridgeConstants.js'

let connectionPromise = null

async function connect() {
  if (connectionPromise !== null) return connectionPromise
  connectionPromise = (async () => {
    try {
      const base = await Promise.any(BRIDGE_PORTS.map(async (port) => {
        const candidate = `http://127.0.0.1:${port}`
        const response = await fetch(`${candidate}/health`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(1800),
        })
        if (!response.ok) throw new Error(`bridge health ${response.status}`)
        const health = await response.json()
        if (health?.service !== 'dsh-tex-edit-bridge') throw new Error('not the PDF edit bridge')
        return candidate
      }))
      const sessionResponse = await fetch(`${base}/session`, {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      })
      if (!sessionResponse.ok) throw new Error(`bridge session HTTP ${sessionResponse.status}`)
      const session = await sessionResponse.json()
      if (typeof session?.token !== 'string' || session.token.length < 32) {
        throw new Error('bridge did not issue a launch token')
      }
      return { base, token: session.token }
    } catch (error) {
      connectionPromise = null
      const detail = error?.name === 'AggregateError'
        ? '没有可用的环回端口'
        : String(error?.message ?? error).slice(0, 160)
      throw new Error(`TeX 本地桥接服务不可用，请确认 dsh-tex-edit 的 Host 半边已启用后重试（${detail}）`)
    }
  })()
  return connectionPromise
}

async function request(route, options = {}) {
  let connection = await connect()
  for (let attempt = 0; attempt < 2; attempt++) {
    let response
    try {
      response = await fetch(`${connection.base}${route}`, {
        ...options,
    headers: { ...(options.headers ?? {}), 'X-Dsh-Tex-Edit-Token': connection.token },
      })
    } catch (error) {
      connectionPromise = null
      throw new Error(`无法连接 TeX 本地桥接服务：${String(error?.message ?? error).slice(0, 160)}`)
    }
    if (response.status === 403 && attempt === 0) {
      // The Host may have hot-reloaded and rotated its launch token. Handshake once more.
      connectionPromise = null
      connection = await connect()
      continue
    }
    return response
  }
  throw new Error('TeX bridge authorization failed')
}

export async function bridgePost(route, payload) {
  const response = await request(route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  let data
  try { data = await response.json() } catch { throw new Error(`TeX bridge returned HTTP ${response.status}`) }
  if (!response.ok || data?.ok === false) {
    const error = new Error(data?.error ?? `TeX bridge HTTP ${response.status}`)
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}

export async function fetchCompiledPdf(pdfPath) {
  const response = await request('/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pdfPath }),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`无法重新读取编译后的 PDF（HTTP ${response.status}）`)
  return new Uint8Array(await response.arrayBuffer())
}
