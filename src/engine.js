/** PDF.js session, page geometry, and the single-render queue used by the fast reader. */
import { getDocument, PDFWorker, TextLayer } from 'pdfjs-dist'

export { TextLayer }

export const RENDERER_ID = 'dsh-tex-edit/pdf'
export const BASE_SCALE = 96 / 72
export const MAX_CANVAS_PIXELS = 10_000_000
export const MAX_DEVICE_PIXEL_RATIO = 1.5

// The worker source is embedded at build time so the plugin never fetches code
// or fonts from the network.
const WORKER_SOURCE = __PDFJS_WORKER_SOURCE__
const ASSETS = __PDFJS_ASSETS_B64__

function createBinaryDataFactory() {
  return class {
    fetch({ kind, filename }) {
      const data = Object.hasOwn(ASSETS[kind], filename) ? ASSETS[kind][filename] : undefined
      if (data === undefined) return Promise.reject(new Error(`PDF.js asset is not bundled: ${kind}/${filename}`))
      const binary = atob(data)
      const bytes = new Uint8Array(binary.length)
      for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
      return Promise.resolve(bytes)
    }
  }
}

/**
 * Open a private PDF.js worker for one mounted preview. The caller receives a
 * complete file copy, independent of the document's retained preview bytes.
 * @param {Uint8Array} data complete PDF bytes.
 * `failure` resolves if the worker dies after it became ready. Callers race
 * long-running PDF.js requests against it so a dead worker cannot leave the
 * serialized render queue or document teardown pending forever.
 * @returns {{document: Promise<import('pdfjs-dist').PDFDocumentProxy>, failure: Promise<Error>, dispose: () => Promise<void>}}
 */
export function openPdf(data) {
  let workerUrl
  let worker
  let bridge
  let task
  let disposed = false
  let disposing
  let failed = false
  let resolveFailure
  let resolveDisposal
  const failure = new Promise((resolve) => { resolveFailure = resolve })
  const disposal = new Promise((resolve) => { resolveDisposal = resolve })

  const fail = (error) => {
    if (failed) return
    failed = true
    resolveFailure(error instanceof Error ? error : new Error('The PDF worker failed'))
  }
  const onWorkerError = (event) => {
    const error = event?.error instanceof Error
      ? event.error
      : new Error(typeof event?.message === 'string' && event.message.length > 0
        ? event.message
        : 'The PDF worker failed')
    fail(error)
  }

  const dispose = () => {
    if (disposing !== undefined) return disposing
    disposed = true
    resolveDisposal()
    disposing = (async () => {
      if (task !== undefined) {
        // PDF.js waits for a Terminate acknowledgement. A dead worker never
        // sends one, so let the failure signal release teardown.
        const destruction = Promise.resolve().then(() => task.destroy()).catch(() => {})
        await Promise.race([destruction, failure])
      }
      try { bridge?.destroy() } catch {}
      try { worker?.terminate() } catch {}
      if (workerUrl !== undefined) URL.revokeObjectURL(workerUrl)
    })()
    return disposing
  }

  const document = (async () => {
    if (disposed) throw new Error('PDF preview was disposed before it started')
    const readyMessage = JSON.stringify('dsh-texview-worker-ready')
    const source = `${WORKER_SOURCE}\nself.postMessage({type:${readyMessage}});\n`
    workerUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    worker = new Worker(workerUrl, { type: 'module', name: 'dsh-texview' })
    worker.addEventListener('error', onWorkerError)
    worker.addEventListener('messageerror', onWorkerError)
    let onReady
    try {
      const ready = new Promise((resolve) => {
        onReady = (event) => {
          if (event.data?.type === 'dsh-texview-worker-ready') resolve()
        }
        worker.addEventListener('message', onReady)
      })
      const disposedError = new Error('PDF preview was disposed while its worker started')
      await Promise.race([
        ready,
        failure.then((error) => { throw error }),
        disposal.then(() => { throw disposedError }),
      ])
    } finally {
      if (onReady !== undefined) worker.removeEventListener('message', onReady)
    }
    if (disposed) throw new Error('PDF preview was disposed while its worker started')
    if (failed) throw await failure
    bridge = PDFWorker.create({ port: worker })
    task = getDocument({
      data: data.slice(),
      worker: bridge,
      BinaryDataFactory: createBinaryDataFactory(),
      cMapPacked: true,
      useWorkerFetch: false,
      enableXfa: false,
      stopAtErrors: true,
      isEvalSupported: false,
    })
    return task.promise
  })()

  return { document, failure, dispose }
}

/**
 * Read display geometry for every page without allocating page bitmaps.
 * Only a handful of page dictionaries are parsed concurrently.
 * @param {import('pdfjs-dist').PDFDocumentProxy} doc loaded document.
 * @returns {Promise<{width: number, height: number}[]>} CSS-pixel page sizes.
 */
export async function loadPageSizes(doc) {
  const total = doc.numPages
  const sizes = new Array(total)
  let next = 0
  const work = async () => {
    while (next < total) {
      const index = next++
      const page = await doc.getPage(index + 1)
      try {
        const viewport = page.getViewport({ scale: BASE_SCALE })
        sizes[index] = { width: viewport.width, height: viewport.height }
      } finally {
        page.cleanup()
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, total) }, work))
  return sizes
}

/**
 * Resolve a PDF destination, named or explicit, to a 1-based page number.
 * @param {import('pdfjs-dist').PDFDocumentProxy} doc loaded document.
 * @param {string | unknown[] | null | undefined} destination PDF.js destination.
 * @returns {Promise<number | null>} 1-based page, or null when it cannot be resolved.
 */
export async function destinationToPage(doc, destination) {
  let explicit = destination
  try {
    if (typeof explicit === 'string') explicit = await doc.getDestination(explicit)
    if (!Array.isArray(explicit) || explicit.length === 0) return null
    const reference = explicit[0]
    let index
    if (Number.isInteger(reference)) index = reference
    else if (reference !== null && typeof reference === 'object') index = await doc.getPageIndex(reference)
    if (!Number.isInteger(index) || index < 0 || index >= doc.numPages) return null
    return index + 1
  } catch {
    return null
  }
}

// One page is rasterized at a time so a fast scroll cannot start several
// full-page paints at once on the renderer thread.
let renderChain = Promise.resolve()

/**
 * @template T
 * @param {() => Promise<T>} work serialized page-render work.
 * @returns {Promise<T>} work result.
 */
export function enqueueRender(work) {
  const next = renderChain.then(work, work)
  renderChain = next.then(() => undefined, () => undefined)
  return next
}
