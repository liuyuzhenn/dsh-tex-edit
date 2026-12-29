const FILE_ADDRESS_PREFIX = 'dsh-resource://file/'

/**
 * Read a tab's session-scoped file address into the inputs of
 * `workspaceFiles.readBytes`. The grammar matches DSH's
 * `dsh-resource://file/session/<sessionId>/<path>[?host=<hostId>]` addresses:
 * every id and path segment is component-encoded.
 * @param {string} address file resource address of the document tab.
 * @returns {{ sessionId: string, path: string, hostId?: string }} session and wire location parts.
 */
export function sessionFileOf(address) {
  if (typeof address !== 'string' || !address.startsWith(FILE_ADDRESS_PREFIX)) {
    throw new Error(`dsh-tex-edit: not a session file address "${String(address)}"`)
  }
  const suffix = address.slice(FILE_ADDRESS_PREFIX.length)
  const end = suffix.search(/[?#]/)
  const [scope, sessionId, ...segments] = (end === -1 ? suffix : suffix.slice(0, end)).split('/')
  if (scope !== 'session' || !sessionId || segments.length === 0) {
    throw new Error(`dsh-tex-edit: not a session file address "${address}"`)
  }
  let hostId
  if (end !== -1 && suffix[end] === '?') {
    const hash = suffix.indexOf('#', end + 1)
    const query = suffix.slice(end + 1, hash === -1 ? undefined : hash)
    for (const part of query.split('&')) {
      if (!part.startsWith('host=')) continue
      try {
        const decoded = decodeURIComponent(part.slice(5))
        if (decoded.length > 0) hostId = decoded
      } catch {}
      break
    }
  }
  let decodedSession
  try {
    decodedSession = decodeURIComponent(sessionId)
  } catch {
    throw new Error(`dsh-tex-edit: malformed session file address "${address}"`)
  }
  let path
  try {
    path = segments.map(decodeURIComponent).join('/')
  } catch {
    throw new Error(`dsh-tex-edit: malformed session file address "${address}"`)
  }
  return hostId === undefined
    ? { sessionId: decodedSession, path }
    : { sessionId: decodedSession, path, hostId }
}
