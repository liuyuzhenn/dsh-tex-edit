/**
 * A slim, low-contrast drag rail shared by every PDF preview, including the
 * built-in fallback viewer.
 */
export const SCROLLBAR_CSS = `
/* Keep the PDF reader scrollbar visible and easy to grab. */
[data-tex-preview] [data-document-zoom-scrollport],
[data-textpreview-body]:has([data-tex-preview]) {
  --dsh-scrollbar-width: 12px;
  --dsh-scrollbar-thumb: #9aa1a8;
  --dsh-scrollbar-thumb-hover: #7f8790;
  --dsh-scrollbar-thumb-border: 2px;
  --dsh-scrollbar-track-margin: 6px;
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar {
  width: 12px;
  height: 12px;
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar-track,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar-track {
  margin-block: 6px;
  background-color: var(--dsw-alias-border-l1);
  border-radius: 999px;
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar-thumb,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar-thumb {
  min-height: 44px;
  border: 2px solid transparent;
  border-radius: 999px;
  background-color: var(--dsh-scrollbar-thumb);
  background-clip: content-box;
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar-thumb:hover,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar-thumb:hover {
  background-color: var(--dsh-scrollbar-thumb-hover);
}

@supports not selector(::-webkit-scrollbar) {
  [data-tex-preview] [data-document-zoom-scrollport],
  [data-textpreview-body]:has([data-tex-preview]) {
    scrollbar-width: thin;
    scrollbar-color: var(--dsh-scrollbar-thumb) var(--dsw-alias-border-l1);
  }
}
`
