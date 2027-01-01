import { CSS_TEXT } from './styles.js'
import { SCROLLBAR_CSS } from './scrollbarStyles.js'
import { ANNOTATION_CSS } from './annotationStyles.js'
import { FastPdfBody } from './FastPdf.jsx'
import { RENDERER_ID } from './engine.js'
import { zh, en } from './locales.js'
import { MAX_PDF_BYTES, readSessionFileBytes, sessionFileOf } from './previewFile.js'
import { installTooltips, TOOLTIP_CSS } from './tooltip.js'

const LOCALE_NAMESPACE = 'texEditReview'

/**
 * Client-only bundle: register an external-priority PDF implementation and
 * its keyed body in the document-preview slot.
 */
export default {
  inject: ['slots', 'documentPreviews', 'locale', 'remote', 'remote:workspaceFiles'],
  apply(ctx) {
    ctx.effect(
      () => ctx.locale.register(LOCALE_NAMESPACE, {
        zh, en, ja: en, es: en, fr: en, de: en, ru: en, pt: en,
      }),
      'dsh-tex-edit: dictionaries',
    )
    const t = ctx.locale.bind(LOCALE_NAMESPACE)

    ctx.effect(() => {
      const style = document.createElement('style')
      style.setAttribute('data-dsh-tex-edit', '')
      style.textContent = `${SCROLLBAR_CSS}\n${CSS_TEXT}\n${ANNOTATION_CSS}\n${TOOLTIP_CSS}`
      document.head.append(style)
      return () => style.remove()
    }, 'dsh-tex-edit: styles')
    ctx.effect(installTooltips, 'dsh-tex-edit: tooltips')

    ctx.effect(() => ctx.documentPreviews.register({
      id: RENDERER_ID,
      extensions: ['pdf'],
      binaryExtensions: ['pdf'],
      priority: 'extension',
      title: () => t('rendererTitle'),
      // Own the read lifecycle so DSH's auto-refresh never clears the body
      // content and never unmounts the source workbench with it.
      loading: 'renderer',
      wrap: false,
    }), 'dsh-tex-edit: preview definition')

    ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
      name: 'sidebar.right.tab.document',
      key: RENDERER_ID,
      locale: LOCALE_NAMESPACE,
      inject: () => ({
        readPdfBytes: (address, signal) => {
          const file = sessionFileOf(address)
          const location = file.hostId === undefined
            ? { path: file.path }
            : { path: file.path, hostId: file.hostId }
          return readSessionFileBytes(
            ctx.remote.workspaceFiles.readBytes.bind(ctx.remote.workspaceFiles),
            file.sessionId,
            location,
            signal,
            { tooLargeMessage: t('pdfTooLarge', { limit: MAX_PDF_BYTES / (1024 * 1024) }) },
          )
        },
      }),
    }, FastPdfBody)), 'dsh-tex-edit: preview body')
  },
}
