const FILE_ADDRESS_PREFIX = 'dsh-resource://file/'
export const PDF_READ_WINDOW_BYTES = 2 * 1024 * 1024
export const MAX_PDF_BYTES = 256 * 1024 * 1024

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

/**
 * Read a complete PDF in bounded byte windows. DSH caps a complete-file
 * `readBytes` call at 32 MiB by default, while its ranged reads are independent
 * of that cap. Each window still respects the host's per-window byte limit.
 * @param {Function} readBytes DSH workspace byte reader.
 * @param {string} sessionId authorizing session.
 * @param {{ path: string, hostId?: string }} location absolute file location.
 * @param {AbortSignal} signal caller cancellation.
 * @returns {Promise<{ ok: boolean, value?: { data: Uint8Array }, error?: Error }>} assembled result.
 */
export async function readSessionFileBytes(readBytes, sessionId, location, signal, options = {}) {
  const chunks = []
  let total = 0
  let offset = 0
  let last
  while (true) {
    const result = await readBytes(sessionId, location, {
      range: { offset, length: PDF_READ_WINDOW_BYTES },
    }, signal)
    if (result?.ok !== true) return result
    const value = result.value
    if (value === null || typeof value !== 'object' || !(value.data instanceof Uint8Array)) return result
    last = value
    const { data } = value
    if (typeof value.bytes === 'number' && value.bytes > MAX_PDF_BYTES) {
      throw new Error(options.tooLargeMessage ?? 'PDF exceeds the 256 MB reader limit')
    }
    if (data.byteLength > 0) {
      total += data.byteLength
      if (total > MAX_PDF_BYTES) {
        throw new Error(options.tooLargeMessage ?? 'PDF exceeds the 256 MB reader limit')
      }
      chunks.push(data)
      offset += data.byteLength
    }
    if (value.eof === true) break
    if (data.byteLength === 0) throw new Error('PDF read ended before the file was complete')
    if (typeof value.bytes === 'number' && offset >= value.bytes) break
  }
  const data = new Uint8Array(total)
  let position = 0
  for (const chunk of chunks) {
    data.set(chunk, position)
    position += chunk.byteLength
  }
  return { ok: true, value: { ...last, offset: 0, data, eof: true } }
}
