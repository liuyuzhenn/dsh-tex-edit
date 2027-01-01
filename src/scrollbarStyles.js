/**
 * The PDF previews use the same auto-hide rail as the annotation panel, but at
 * 12px (the source pane matches this width too). Geometry and colours come
 * from the shared plugin rules in annotationStyles.js.
 */
export const SCROLLBAR_CSS = `
[data-tex-preview] [data-document-zoom-scrollport],
[data-textpreview-body]:has([data-tex-preview]) {
  --dsh-scrollbar-width: 12px;
  --dsh-scrollbar-thumb: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
}

[data-tex-preview] [data-document-zoom-scrollport]::-webkit-scrollbar,
[data-textpreview-body]:has([data-tex-preview])::-webkit-scrollbar {
  width: 12px;
  height: 12px;
}

@supports not selector(::-webkit-scrollbar) {
  [data-tex-preview] [data-document-zoom-scrollport],
  [data-textpreview-body]:has([data-tex-preview]) {
    scrollbar-width: thin;
    scrollbar-color: var(--dsh-scrollbar-thumb) transparent;
  }
}
`
