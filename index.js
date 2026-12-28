/** Host half: a loopback-only TeX project bridge. Presentation lives in the Client module. */
import { startPdfEditBridge } from './server.js'

function bridgeOrigins(ctx) {
  const origins = new Set()
  try {
    const live = ctx.webServer?.getOrigin?.()
    if (typeof live === 'string' && live.length > 0) origins.add(live)
  } catch {}
  if (typeof process.env.DSH_WEB_URL === 'string' && process.env.DSH_WEB_URL.length > 0) {
    origins.add(process.env.DSH_WEB_URL.replace(/\/$/, ''))
  }
  for (const origin of [...origins]) {
    try {
      const url = new URL(origin)
      if (url.hostname === '127.0.0.1') origins.add(`http://localhost:${url.port}`)
      if (url.hostname === 'localhost') origins.add(`http://127.0.0.1:${url.port}`)
    } catch {}
  }
  return [...origins]
}

export function apply(ctx) {
  let disposed = false
  let server = null
  void startPdfEditBridge({ allowedOrigins: bridgeOrigins(ctx) }).then((started) => {
    if (disposed) {
      started.close()
      server = null
    } else {
      server = started
    }
  }).catch(error => { console.error('[dsh-tex-edit] could not start TeX bridge', error) })
  ctx.effect(() => () => {
    disposed = true
    if (server !== null) {
      try { server.closeAllConnections?.() } catch {}
      server.close()
      server = null
    }
  })
}
