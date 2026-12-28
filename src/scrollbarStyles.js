/**
 * Merged from the former pdf-scrollbar plugin. The theme's 5px, low-contrast
 * thumb is replaced by a visible drag rail on every PDF preview, including
 * the built-in fallback viewer if the reader chooses it.
 */
export const SCROLLBAR_CSS = `
/* Keep the PDF reader scrollbar visible and easy to grab. */
[data-tex-preview] [data-document-zoom-scrollport],
[data-textpreview-body]:has([data-tex-preview]) {
  --dsh-scrollbar-width: 16px;
  --dsh-scrollbar-thumb: var(--dsw-alias-label-secondary);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-label-primary);
  --dsh-scrollbar-thumb-border: 2px;
  --dsh-scrollbar-track-margin: 8px;
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar {
  width: 16px;
  height: 16px;
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar-track,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar-track {
  margin-block: 8px;
  background-color: var(--dsw-alias-border-l1);
  border-radius: 999px;
}

@supports not selector(::-webkit-scrollbar) {
  [data-tex-preview] [data-document-zoom-scrollport],
  [data-textpreview-body]:has([data-tex-preview]) {
    scrollbar-width: auto;
    scrollbar-color: var(--dsw-alias-label-secondary) var(--dsw-alias-border-l1);
  }
}
`
