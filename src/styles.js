/**
 * Scoped styles for the virtualized reader. Theme tokens keep the toolbar and
 * status surfaces in step with light/dark appearance; page artwork is drawn by
 * PDF.js on its own canvas.
 */
export const CSS_TEXT = `
.dsh-texview-root {
  --dsh-texedit-toolbar-height: 38px;
  --dsh-texedit-toolbar-control-height: 26px;
  --dsh-texedit-toolbar-icon-size: 15px;
  --dsh-texedit-toolbar-gap: 6px;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  --dsh-scrollbar-thumb: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  font-family: var(--dsh-font, sans-serif);
  font-size: 13px;
}

.dsh-texview-toolbar {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--dsh-texedit-toolbar-gap);
  box-sizing: border-box;
  min-height: var(--dsh-texedit-toolbar-height);
  padding: 3px 24px 3px 8px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  white-space: nowrap;
}

.dsh-texview-toolbar button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 30px;
  min-height: var(--dsh-texedit-toolbar-control-height);
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, transform 120ms ease;
}

.dsh-texview-toolbar button:hover:not(:disabled):not([aria-pressed="true"]) {
  background: var(--dsh-texedit-pill-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent));
  color: var(--dsw-alias-label-primary);
}

.dsh-texview-toolbar button:active:not(:disabled) {
  transform: scale(0.96);
}

.dsh-texview-toolbar button:disabled {
  opacity: 0.35;
  cursor: default;
}

.dsh-texview-toolbar button:focus-visible,
.dsh-texview-outline button:focus-visible,
.dsh-texview-retry:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texview-toolbar button[aria-pressed="true"] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texview-more {
  position: relative;
  flex: none;
}

.dsh-texview-more > summary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 30px;
  min-height: var(--dsh-texedit-toolbar-control-height);
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  list-style: none;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, transform 120ms ease;
}

.dsh-texview-more > summary::-webkit-details-marker {
  display: none;
}

.dsh-texview-more > summary:hover,
.dsh-texview-more[open] > summary {
  background: var(--dsh-texedit-pill-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent));
  color: var(--dsw-alias-label-primary);
}

.dsh-texview-more[open] > summary {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}

.dsh-texview-more > summary:active {
  transform: scale(0.96);
}

.dsh-texview-more > summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texview-more-menu {
  position: absolute;
  z-index: 30;
  top: calc(100% + 4px);
  left: 0;
  min-width: 128px;
  padding: 4px;
  box-sizing: border-box;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
}

.dsh-texview-more-menu button {
  width: 100%;
  justify-content: flex-start;
  gap: 6px;
  color: var(--dsw-alias-label-primary);
}

.dsh-texview-more-divider {
  height: 0.5px;
  margin: 4px 4px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
}

.dsh-texview-color-picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 4px 3px;
}

.dsh-texview-color-label {
  padding: 0 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.4;
}

.dsh-texview-color-swatches {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dsh-texview-more-menu .dsh-texview-color-swatch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 24px;
  height: 24px;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  corner-shape: round;
  appearance: none;
  cursor: pointer;
  box-shadow: none;
  transition: transform 120ms ease, box-shadow 160ms ease;
}

.dsh-texview-more-menu .dsh-texview-color-swatch:hover {
  transform: scale(1.06);
}

.dsh-texview-more-menu .dsh-texview-color-swatch:active {
  transform: scale(0.96);
}

.dsh-texview-more-menu .dsh-texview-color-swatch[aria-pressed="true"] {
  box-shadow:
    0 0 0 2px var(--dsw-alias-bg-base),
    0 0 0 4px color-mix(in srgb, var(--dsw-alias-label-primary) 42%, transparent);
}

.dsh-texview-more-menu .dsh-texview-color-swatch:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}

.dsh-texview-color-swatch svg {
  display: block;
  width: 12px;
  height: 12px;
}

.dsh-texview-outline-toggle {
  gap: 5px !important;
}

.dsh-texview-tools-spacer {
  flex: 1 1 auto;
  min-width: 0;
}

.dsh-texview-page-tools {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
}

.dsh-texview-page-form {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 2px;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}

.dsh-texview-page-input {
  box-sizing: border-box;
  width: 58px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  outline: none;
  background: var(--dsh-texedit-pill-bg, color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent));
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: center;
}

.dsh-texview-page-input:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
}

.dsh-texview-main {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

/* Keep the PDF pane on its own compositor layer while a document replacement
   churns its page canvases, so that churn does not invalidate the source pane
   beside it. The class exists only for that transition, so normal text
   rasterization resumes immediately afterwards. */
.dsh-texview-main.dsh-texview-refreshing > .dsh-texview-scroller-shell {
  contain: layout paint;
  will-change: transform;
  transform: translateZ(0);
}

.dsh-texview-notice {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  box-sizing: border-box;
  padding: 6px 10px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.dsh-texview-notice span {
  flex: 1 1 240px;
  min-width: 0;
}

.dsh-texview-notice button {
  flex: none;
  box-sizing: border-box;
  height: 26px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg, color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent));
  color: var(--dsw-alias-label-primary);
  font: inherit;
  line-height: 1;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, transform 120ms ease;
}

.dsh-texview-notice button:hover {
  border-color: transparent;
  background: var(--dsh-texedit-pill-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent));
}

.dsh-texview-notice button:active {
  transform: scale(0.98);
}

.dsh-texview-notice button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texview-outline {
  flex: 0 0 270px;
  order: 4;
  box-sizing: border-box;
  max-width: 42%;
  min-width: 170px;
  overflow: auto;
  padding: 8px 6px 18px;
  border-left: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  /* The document rail stays prominent; the long outline gets a quieter one. */
  --dsh-scrollbar-width: 7px;
  --dsh-scrollbar-thumb: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  --dsh-scrollbar-thumb-hover: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  --dsh-scrollbar-thumb-border: 0px;
  --dsh-scrollbar-track-margin: 4px;
}

.dsh-texview-outline-heading {
  padding: 4px 8px 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

.dsh-texview-outline-empty {
  padding: 8px;
  color: var(--dsw-alias-label-secondary);
  line-height: 1.5;
}

.dsh-texview-outline button {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  line-height: 1.5;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texview-outline button:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texview-outline button:disabled {
  opacity: 0.5;
  cursor: default;
}

.dsh-texview-scroller-shell {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
}

.dsh-texview-scroller {
  position: absolute;
  inset: 0;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--dsw-alias-bg-base);
}

.dsh-texview-snapshot {
  position: absolute;
  z-index: 3;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.dsh-texview-snapshot:empty {
  display: none;
}

.dsh-texview-snapshot canvas {
  position: absolute;
  display: block;
}

/* PDF.js PDFViewer markup: the same page/text-layer contract DSH's PDF body uses. */
.dsh-texview-pdf-host {
  --scale-factor: 1;
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  min-height: 100%;
  padding-block: 12px;
  background: var(--dsw-alias-bg-base);
  white-space: normal;
}

.dsh-texview-pdf-host .page {
  --user-unit: 1;
  --total-scale-factor: calc(var(--scale-factor) * var(--user-unit));
  --scale-round-x: 1px;
  --scale-round-y: 1px;
  position: relative;
  box-sizing: content-box;
  flex: none;
  border-inline: 12px solid transparent;
  margin-inline: auto;
  background-clip: content-box;
  background-color: #ffffff;
  direction: ltr;
}

.dsh-texview-pdf-host .page:not([data-loaded]) {
  background-color: var(--dsw-alias-bg-skeleton, var(--dsw-alias-bg-layer-2));
}

.dsh-texview-pdf-host .canvasWrapper {
  width: 100%;
  height: 100%;
  overflow: hidden;
  box-shadow: 0 1px 4px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
}

.dsh-texview-pdf-host .canvasWrapper canvas {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  width: 100%;
  max-width: none;
  height: 100%;
  margin: 0;
  contain: content;
}

.dsh-texview-pdf-host .canvasWrapper canvas.detailView {
  image-rendering: pixelated;
}

/* Keep PDF link annotations clickable (internal destinations and external
   URLs) while hiding form fields and comment icons the plugin doesn't edit. */
.dsh-texview-pdf-host .annotationLayer {
  color-scheme: only light;
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  transform-origin: 0 0;
}

.dsh-texview-pdf-host .annotationLayer > section {
  position: absolute;
  box-sizing: border-box;
  text-align: initial;
  transform-origin: 0 0;
  pointer-events: auto;
  user-select: none;
}

.dsh-texview-pdf-host .annotationLayer > section:not(.linkAnnotation) {
  display: none;
}

.dsh-texview-pdf-host .annotationLayer[data-main-rotation="90"] .norotate {
  transform: rotate(270deg) translateX(-100%);
}

.dsh-texview-pdf-host .annotationLayer[data-main-rotation="180"] .norotate {
  transform: rotate(180deg) translate(-100%, -100%);
}

.dsh-texview-pdf-host .annotationLayer[data-main-rotation="270"] .norotate {
  transform: rotate(90deg) translateY(-100%);
}

.dsh-texview-pdf-host .annotationLayer .linkAnnotation > a {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.dsh-texview-pdf-host .textLayer.selecting ~ .annotationLayer section {
  pointer-events: none;
}

.dsh-texview-overlay {
  position: absolute;
  z-index: 4;
  top: 0;
  left: 0;
  pointer-events: none;
}

.dsh-texview-mark-page {
  position: absolute;
  pointer-events: none;
}

.dsh-texview-status {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  gap: 12px;
  height: 100%;
  min-height: 160px;
  padding: 24px;
  color: var(--dsw-alias-label-secondary);
  font-family: var(--dsh-font, sans-serif);
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
}

.dsh-texview-status[data-error] {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texview-retry {
  box-sizing: border-box;
  height: 28px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg, color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent));
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, transform 120ms ease;
}

.dsh-texview-retry:hover {
  border-color: transparent;
  background: var(--dsh-texedit-pill-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent));
}

.dsh-texview-retry:active {
  transform: scale(0.98);
}
`
