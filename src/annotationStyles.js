/**
 * Text-layer styles follow PDF.js's viewer sheet (the canvas and selectable
 * text share one geometry). Annotation marks are pointer-transparent except
 * while a region is being dragged, so native text selection stays available.
 */
export const ANNOTATION_CSS = `
/* The host applies a global superellipse corner shape. True circles and
   capsules opt out here; fixed-pixel rounded corners keep the host shape. */
.dsh-texview-root,
.dsh-texedit-panel {
  /* PDF pages stay white in every app theme, so annotation marks always need a
     chromatic accent and reference ink. Monochrome DSH themes fall back to
     this blue; explicit chromatic palettes override the accent via themeStyle. */
  --dsh-texedit-text-annotation-accent: #2563eb;
  --dsh-texedit-highlight-accent: #2563eb;
  --dsh-texedit-text-annotation-bg: color-mix(in srgb, var(--dsh-texedit-highlight-accent) 26%, transparent);
  --dsh-texedit-text-annotation-solid: color-mix(in srgb, var(--dsh-texedit-text-annotation-accent) 22%, #ffffff);
  --dsh-texedit-text-annotation-ink: color-mix(in srgb, var(--dsh-texedit-text-annotation-accent) 72%, #0f172a);
  --dsh-texedit-highlight-ink: color-mix(in srgb, var(--dsh-texedit-highlight-accent) 80%, #0f172a);
  --dsh-texedit-active-blue: color-mix(in srgb, #2563eb 55%, transparent);
  /* The annotation panel follows the selected theme accent (including the
     neutral DSH light/dark accents); only marks drawn on white PDF paper use
     the chromatic fallback above. */
  --dsh-texedit-theme-annotation-accent: oklch(from var(--dsh-src-accent, var(--dsw-alias-brand-primary)) l calc(c * 1.25) h);
  /* Shared floating-surface geometry: every popover, menu, and dialog uses the
     same glass, radius, and shadow so they read as one material. */
  --dsh-texedit-popup-radius: 14px;
  --dsh-texedit-popup-shadow:
    0 10px 34px color-mix(in srgb, #000 22%, transparent),
    0 2px 8px color-mix(in srgb, #000 10%, transparent);
  --dsh-texedit-input-focus-glow:
    0 0 12px 2px color-mix(in srgb, #5b8def 21%, transparent),
    0 0 28px 6px color-mix(in srgb, #5b8def 7%, transparent);
  /* One soft neutral capsule language for every control: buttons, toolbar
     toggles, file tabs, segmented switches, and selects. Selection is shown
     by a deeper ink fill instead of the brand colour. */
  --dsh-texedit-pill-bg: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  --dsh-texedit-pill-bg-hover: color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent);
  --dsh-texedit-pill-bg-active: color-mix(in srgb, var(--dsw-alias-label-primary) 15%, transparent);
  --dsh-texedit-pill-radius: 999px;
}

.dsh-texedit-selection-action {
  position: fixed;
  z-index: 450;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 28px;
  padding: 0 14px;
  box-sizing: border-box;
  border: 0.5px solid transparent;
  border-radius: 999px;
  corner-shape: round;
  appearance: none;
  background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 86%, var(--dsw-alias-bg-base));
  -webkit-backdrop-filter: blur(10px) saturate(1.2);
  backdrop-filter: blur(10px) saturate(1.2);
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
  box-shadow: 0 4px 14px color-mix(in srgb, #000 20%, transparent);
  font: inherit;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transform: translate(-50%, 0);
  transition: background-color 160ms ease, box-shadow 160ms ease, transform 120ms ease;
}

.dsh-texedit-selection-action:hover {
  background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 92%, var(--dsw-alias-bg-base));
}

.dsh-texedit-selection-action:active {
  background: var(--dsh-texedit-accent, var(--dsw-alias-brand-primary));
  transform: translate(-50%, 0) scale(0.97);
}

.dsh-texedit-selection-action:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}

.dsh-texedit-inline-composer {
  position: fixed;
  z-index: 460;
  box-sizing: border-box;
  max-width: calc(100vw - 16px);
  max-height: calc(100vh - 16px);
  overflow: visible;
  overscroll-behavior: contain;
  padding: 12px;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
  font-size: 13px;
  line-height: 1.5;
}

.dsh-texedit-inline-composer[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) {
  --dsw-alias-bg-base: var(--dsh-src-chrome-bg, var(--dsh-src-bg));
  --dsw-alias-bg-document-preview: var(--dsh-src-bg);
  --dsw-alias-bg-layer-1: var(--dsh-src-gutter-bg);
  --dsw-alias-bg-layer-2: var(--dsh-src-gutter-bg);
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-label-tertiary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsw-alias-label-primary-inverted: var(--dsh-src-bg);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
}

.dsh-texedit-inline-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 26px;
  margin-bottom: 8px;
}

.dsh-texedit-inline-title {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}

.dsh-texedit-inline-close {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, transform 120ms ease;
}

.dsh-texedit-inline-close:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-inline-close:active {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
  transform: scale(0.96);
}

.dsh-texedit-inline-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-inline-field { position: relative; }

.dsh-texedit-inline-input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  /* Reserve two lines so replacing the wrapped hint with text never shrinks the editor. */
  min-height: calc(2lh + 26px);
  max-height: min(180px, 35vh);
  resize: vertical;
  padding: 12px;
  border: 1px solid var(--dsh-texedit-field-border);
  border-radius: 10px;
  outline: none;
  background-color: var(--dsh-texedit-field-bg);
  color: var(--dsh-texedit-field-ink);
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease;
}

.dsh-texedit-inline-placeholder {
  position: absolute;
  inset: 13px 13px auto;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  pointer-events: none;
  color: var(--dsh-texedit-field-placeholder);
  font-size: 14px;
  line-height: 1.5;
}

.dsh-texedit-inline-input:focus {
  border-color: color-mix(in srgb, #2563eb 58%, var(--dsh-texedit-field-border));
  background-color: var(--dsh-texedit-field-surface);
  box-shadow: 0 0 0 3px color-mix(in srgb, #2563eb 10%, transparent);
}

@supports (field-sizing: content) {
  .dsh-texedit-inline-input {
    field-sizing: content;
  }
}

.dsh-texedit-inline-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}

.dsh-texedit-inline-actions .dsh-texedit-btn {
  min-width: 58px;
  min-height: 30px;
  padding: 5px 12px;
  border-radius: 12px;
  corner-shape: round;
}

.dsh-texview-pdf-host .textLayer {
  --dsh-pdf-selection-blue: #0066cc;
  color-scheme: only light;
  position: absolute;
  inset: 0;
  overflow: clip;
  line-height: 1;
  text-align: initial;
  transform-origin: 0 0;
  letter-spacing: normal;
  word-spacing: normal;
  text-size-adjust: none;
  forced-color-adjust: none;
  caret-color: CanvasText;
  z-index: 0;
  --min-font-size: 1;
  --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
  --min-font-size-inv: calc(1 / var(--min-font-size));
}

.dsh-texview-pdf-host .textLayer[data-main-rotation="90"] {
  transform: rotate(90deg) translateY(-100%);
}

.dsh-texview-pdf-host .textLayer[data-main-rotation="180"] {
  transform: rotate(180deg) translate(-100%, -100%);
}

.dsh-texview-pdf-host .textLayer[data-main-rotation="270"] {
  transform: rotate(270deg) translateX(-100%);
}

.dsh-texview-pdf-host .textLayer :is(span, br) {
  position: absolute;
  color: transparent;
  white-space: pre;
  cursor: text;
  transform-origin: 0 0;
  user-select: text;
}

.dsh-texview-pdf-host .textLayer > :not(.markedContent),
.dsh-texview-pdf-host .textLayer .markedContent span:not(.markedContent) {
  z-index: 1;
  --font-height: 0;
  --scale-x: 1;
  --rotate: 0deg;
  font-size: calc(var(--text-scale-factor) * var(--font-height));
  transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
}

.dsh-texview-pdf-host .textLayer .markedContent {
  display: contents;
}

.dsh-texview-pdf-host .textLayer::selection,
.dsh-texview-pdf-host .textLayer *::selection {
  background-color: color-mix(in srgb, var(--dsh-pdf-selection-blue) 42%, transparent) !important;
  color: transparent !important;
}

.dsh-texview-pdf-host .textLayer br::selection {
  background-color: transparent !important;
}

.dsh-texview-pdf-host .textLayer .endOfContent {
  display: block;
  position: absolute;
  inset: 100% 0 0;
  z-index: 0;
  cursor: default;
  user-select: none;
}

.dsh-texview-pdf-host .textLayer.selecting .endOfContent {
  top: 0;
}

.dsh-texview-toolbar button.dsh-texedit-tool[aria-pressed="true"] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

.dsh-texview-toolbar button.dsh-texedit-tool {
  position: relative;
  gap: 5px;
  padding: 0 8px;
}

.dsh-texedit-tool-icon {
  display: block;
  flex: 0 0 auto;
  width: var(--dsh-texedit-toolbar-icon-size, 15px);
  height: var(--dsh-texedit-toolbar-icon-size, 15px);
  pointer-events: none;
}

.dsh-texview-tool-group-separator {
  display: block;
  flex: 0 0 1px;
  align-self: center;
  width: 1px;
  height: 19px;
  margin: 0 1px;
  background: var(--dsw-alias-border-l2);
  pointer-events: none;
}

.dsh-texedit-count {
  position: absolute;
  top: -5px;
  right: -6px;
  display: inline-block;
  box-sizing: border-box;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border: 1px solid var(--dsw-alias-bg-base);
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsh-texedit-pill-bg-active, color-mix(in srgb, var(--dsw-alias-label-primary) 15%, transparent));
  color: var(--dsw-alias-label-primary);
  font-size: 10px;
  font-weight: 600;
  line-height: 14px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.dsh-texedit-panel {
  --dsh-texedit-panel-inset: 16px;
  /* One gap for sibling buttons, header controls, and annotation cards. */
  --dsh-texedit-panel-gap: 12px;
  flex: 0 0 312px;
  max-width: 44%;
  min-width: 230px;
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
  border-right: 0.5px solid transparent;
  /* Keep the preview colour as an opaque fallback and let the popup glass
     layer decide how much of the surface behind it shows through. */
  --dsh-texedit-panel-bg: var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950));
  --dsh-texedit-panel-bg-image: linear-gradient(var(--dsw-alias-bg-base), var(--dsw-alias-bg-base));
  --dsh-texedit-panel-shade: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  background-color: color-mix(in srgb, var(--dsh-texedit-panel-bg) 40%, transparent);
  background-image: var(--dsh-texedit-panel-shade);
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  --dsh-scrollbar-width: 7px;
  --dsh-scrollbar-thumb: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  --dsh-scrollbar-thumb-hover: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  --dsh-scrollbar-thumb-border: 0px;
  --dsh-scrollbar-track-margin: 4px;
  font-size: 13px;
  line-height: 1.5;
}

.dsh-texedit-panel-clip {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  border-radius: inherit;
}

.dsh-texedit-panel-sticky {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 5;
  box-sizing: border-box;
  margin: 0;
  padding: 10px var(--dsh-texedit-panel-inset) 0;
  background-color: color-mix(in srgb, var(--dsh-texedit-panel-bg) 40%, transparent);
  background-image: var(--dsh-texedit-panel-shade);
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  box-shadow: 0 6px 14px color-mix(in srgb, #000 6%, transparent);
}

.dsh-texedit-panel-scroll {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  /* Start the scroll viewport below the sticky header so its scrollbar never
     runs through the title bar. Cards continue to start with the same gap. */
  margin-top: var(--dsh-texedit-panel-head-height, 0px);
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px var(--dsh-texedit-panel-inset) 20px;
  /* Subtract measured scrollbar width and right frame, not an assumed constant:
     overlay scrollbars occupy zero and the host's native rail may be themed. */
  padding-right: max(0px, calc(var(--dsh-texedit-panel-inset) - var(--dsh-texedit-panel-scrollbar-actual, var(--dsh-scrollbar-width))));
  scroll-padding-top: 12px;
}

.dsh-texedit-panel-scroll::-webkit-scrollbar-track {
  margin-top: var(--dsh-scrollbar-track-margin);
  margin-bottom: var(--dsh-scrollbar-track-margin);
}

.dsh-texedit-panel-head {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: var(--dsh-texedit-panel-gap);
  padding: 2px 0 var(--dsh-texedit-panel-gap);
}

/* An explicit source palette also colors the annotation panel and its review
   surfaces, so they match the source pane instead of the host page theme. */
.dsh-texedit-panel[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) {
  --dsw-alias-bg-base: var(--dsh-src-chrome-bg, var(--dsh-src-bg));
  --dsw-alias-bg-document-preview: var(--dsh-src-bg);
  --dsw-alias-bg-layer-1: var(--dsh-src-gutter-bg);
  --dsw-alias-bg-layer-2: var(--dsh-src-gutter-bg);
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-label-tertiary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsw-alias-label-primary-inverted: var(--dsh-src-bg);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
  --dsh-texedit-panel-bg: var(--dsh-src-bg);
  --dsh-texedit-panel-bg-image: none;
  color: var(--dsh-src-fg);
}

.dsh-texedit-panel[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-diff-dialog {
  --we-panel-color: var(--dsh-src-bg);
  background: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
}

.dsh-texedit-panel-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-resolved-toggle {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-resolved-toggle:hover {
  background: var(--dsh-texedit-pill-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-resolved-toggle[aria-pressed="true"] {
  background: var(--dsh-texedit-pill-bg-active);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-resolved-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-panel-actions {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--dsh-texedit-toolbar-gap, 6px);
  min-width: 0;
  margin: 0;
}

.dsh-texedit-panel-tools {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--dsh-texedit-panel-gap);
  margin-left: auto;
}

/* Button state fills use label ink rather than --dsw-alias-bg-layer-*.
   Wallpaper Engine remaps those layers to glass recipes, which can make hover
   and selection disappear; ink overlays read on both solid and glass surfaces. */
.dsh-texedit-btn {
  box-sizing: border-box;
  min-height: 26px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms ease;
}

.dsh-texedit-ai-btn {
  min-width: 60px;
  min-height: var(--dsh-texedit-toolbar-control-height, 26px);
  padding: 0 12px;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
}

.dsh-texedit-ai-btn-secondary,
.dsh-texedit-ai-btn-secondary:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent);
}

.dsh-texedit-btn:hover:not(:disabled) {
  background: var(--dsh-texedit-pill-bg-hover);
  border-color: transparent;
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-btn:active:not(:disabled) {
  background: var(--dsh-texedit-pill-bg-active);
  transform: scale(0.98);
}

.dsh-texedit-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.dsh-texedit-btn:focus-visible,
.dsh-texedit-card-title:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-btn-primary {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 86%, var(--dsw-alias-bg-base));
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
  font-weight: 600;
  box-shadow: 0 1px 2px color-mix(in srgb, #000 16%, transparent);
}

.dsh-texedit-btn-primary:hover:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 92%, var(--dsw-alias-bg-base));
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
}

.dsh-texedit-btn-primary:active:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-texedit-accent, var(--dsw-alias-brand-primary));
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
}

.dsh-texedit-btn-danger {
  border-color: transparent;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-btn-danger:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-texedit-pill-bg-hover);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-btn-danger:active:not(:disabled) {
  background: var(--dsh-texedit-pill-bg-active);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-btn-small.dsh-texedit-btn-danger {
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  min-height: 26px;
  padding: 0 12px;
}

.dsh-texedit-btn-small {
  min-height: 26px;
  padding: 0 12px;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  font-size: 12px;
}

.dsh-texedit-btn-small.dsh-texedit-compile-btn {
  min-width: 60px;
  min-height: 26px;
  padding: 0 16px;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
}

.dsh-texedit-empty {
  width: fit-content;
  max-width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  line-height: 1.65;
}

/* Shared by the panel comment field, the PDF inline annotation composer and
   the search fields: a white elevated surface, tinted at rest, with a blue
   focus ring. */
.dsh-texedit-card,
.dsh-texedit-inline-composer,
.dsh-texedit-search-panel {
  --dsh-texedit-field-surface: var(--dsw-alias-bg-layer-1, var(--dsh-texedit-panel-bg, var(--dsw-alias-bg-document-preview, #ffffff)));
  --dsh-texedit-field-bg: color-mix(in srgb, var(--dsw-alias-label-primary) 3.5%, var(--dsh-texedit-field-surface));
  --dsh-texedit-field-border: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
  --dsh-texedit-field-ink: color-mix(in srgb, var(--dsw-alias-label-primary) 92%, var(--dsh-texedit-field-surface));
  --dsh-texedit-field-placeholder: color-mix(in srgb, var(--dsw-alias-label-primary) 43%, var(--dsh-texedit-field-surface));
}

.dsh-texedit-card {
  --dsh-texedit-card-surface: var(--dsh-texedit-field-surface);
  --dsh-texedit-card-ink: var(--dsh-texedit-field-ink);
  --dsh-texedit-card-heading: color-mix(in srgb, var(--dsw-alias-label-primary) 67%, var(--dsh-texedit-card-surface));
  --dsh-texedit-card-muted: color-mix(in srgb, var(--dsw-alias-label-primary) 50%, var(--dsh-texedit-card-surface));
  --dsh-texedit-card-faint: var(--dsh-texedit-field-placeholder);
  --dsh-texedit-card-border: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  --dsh-texedit-card-divider: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  --dsh-texedit-card-field-bg: var(--dsh-texedit-field-bg);
  --dsh-texedit-card-field-border: var(--dsh-texedit-field-border);
  --dsh-texedit-card-open-bg: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  --dsh-texedit-card-open-ink: color-mix(in srgb, var(--dsw-alias-label-primary) 82%, var(--dsh-texedit-card-surface));
  --dsh-texedit-card-resolved-bg: color-mix(in srgb, #438251 10%, var(--dsh-texedit-card-surface));
  --dsh-texedit-card-resolved-ink: color-mix(in srgb, #438251 88%, var(--dsw-alias-label-primary));
  --dsh-texedit-card-danger: color-mix(in srgb, #d94b4b 88%, var(--dsw-alias-label-primary));
  --dsh-texedit-card-section-gap: 12px;
  --dsh-texedit-card-rule-inset: 0px;
  margin: 0 0 10px;
  padding: 16px;
  position: relative;
  border: 1px solid var(--dsh-texedit-card-border);
  border-radius: 12px;
  background-color: var(--dsh-texedit-card-surface);
  background-image: none;
  box-shadow:
    0 1px 2px color-mix(in srgb, #000 4%, transparent),
    0 2px 8px color-mix(in srgb, #000 2.5%, transparent);
  cursor: pointer;
  outline: 3px solid transparent;
  outline-offset: 1px;
  transition: border-color 160ms ease, box-shadow 160ms ease, outline-color 300ms ease;
}

.dsh-texedit-card:hover {
  border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
  box-shadow:
    0 1px 3px color-mix(in srgb, #000 5%, transparent),
    0 3px 10px color-mix(in srgb, #000 3.5%, transparent);
}

/* The locator flash and the persistent active selection share one blue frame.
   Active cards keep it after the reveal flash clears. */
.dsh-texedit-card[data-reveal-flash="true"],
.dsh-texedit-card[data-active="true"] {
  outline-color: var(--dsh-texedit-active-blue);
}

.dsh-texedit-card-status {
  display: inline-flex;
  flex: 0 1 auto;
  align-items: center;
  justify-content: center;
  min-width: 0;
  box-sizing: border-box;
  height: 26px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsh-texedit-card-open-bg);
  color: var(--dsh-texedit-card-open-ink);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

button.dsh-texedit-card-status {
  appearance: none;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, transform 120ms ease;
}

button.dsh-texedit-card-status:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent);
  color: var(--dsh-texedit-card-ink);
}

button.dsh-texedit-card-status:active {
  transform: scale(0.98);
}

button.dsh-texedit-card-status:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-card-status[data-status="resolved"] {
  background: var(--dsh-texedit-card-resolved-bg);
  color: var(--dsh-texedit-card-resolved-ink);
}

button.dsh-texedit-card-status[data-status="resolved"]:hover {
  background: color-mix(in srgb, #438251 16%, var(--dsh-texedit-card-surface));
  color: var(--dsh-texedit-card-resolved-ink);
}

.dsh-texedit-card-status[data-status="working"] {
  background: color-mix(in srgb, #3b82f6 10%, var(--dsh-texedit-card-surface));
  color: color-mix(in srgb, #2563eb 82%, var(--dsw-alias-label-primary));
}

.dsh-texedit-card-status[data-status="review"] {
  background: color-mix(in srgb, #16a34a 10%, var(--dsh-texedit-card-surface));
  color: color-mix(in srgb, #15803d 84%, var(--dsw-alias-label-primary));
}

.dsh-texedit-source-content,
.dsh-texedit-annotation-comment,
.dsh-texedit-agent-reply,
.dsh-texedit-agent-changes {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  max-height: 200px;
  overflow: hidden;
  color: var(--dsh-texedit-card-ink);
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.dsh-texedit-scroll-fade {
  position: relative;
  margin: 10px 0;
}

.dsh-texedit-card > .dsh-texedit-scroll-fade,
.dsh-texedit-card > .dsh-texedit-review {
  position: relative;
  margin: var(--dsh-texedit-card-section-gap) 0 0;
  padding-top: var(--dsh-texedit-card-section-gap);
}

.dsh-texedit-card > .dsh-texedit-scroll-fade::before,
.dsh-texedit-card > .dsh-texedit-review::before {
  content: '';
  position: absolute;
  top: 0;
  left: var(--dsh-texedit-card-rule-inset);
  right: var(--dsh-texedit-card-rule-inset);
  height: 1px;
  background: var(--dsh-texedit-card-divider);
  pointer-events: none;
}

.dsh-texedit-card .dsh-texedit-scroll-header {
  padding: 0;
}

.dsh-texedit-card .dsh-texedit-scroll-body {
  padding: 8px 0 0;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-content {
  margin: 0;
}

.dsh-texedit-scroll-header {
  flex: none;
  padding: 8px 10px 4px;
}

.dsh-texedit-scroll-body-wrap {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}

.dsh-texedit-scroll-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 10px 8px;
}

.dsh-texedit-panel:focus,
.dsh-texedit-panel:focus-visible,
.dsh-texedit-scroll-body:focus,
.dsh-texedit-scroll-body:focus-visible {
  outline: none;
}

.dsh-texedit-scroll-shade {
  position: absolute;
  z-index: 1;
  left: 0;
  right: 0;
  height: 26px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease;
}

.dsh-texedit-scroll-shade.top {
  top: 0;
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent),
    transparent
  );
}

.dsh-texedit-scroll-shade.bottom {
  bottom: 0;
  background: linear-gradient(
    to top,
    color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent),
    transparent
  );
}

.dsh-texedit-scroll-fade[data-fade-top="true"] .dsh-texedit-scroll-shade.top,
.dsh-texedit-scroll-fade[data-fade-bottom="true"] .dsh-texedit-scroll-shade.bottom {
  opacity: 1;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-body::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-body::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-body::-webkit-scrollbar-track {
  margin: 4px 0;
  background: transparent;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-body::-webkit-scrollbar-thumb {
  min-height: 32px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background-color: var(--dsh-texedit-scroll-thumb-color, transparent);
  background-clip: padding-box;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-body::-webkit-scrollbar-thumb:hover {
  background-color: var(--dsh-texedit-scroll-thumb-color, transparent);
  background-clip: padding-box;
}

.dsh-texedit-scroll-fade .dsh-texedit-scroll-body::-webkit-scrollbar-corner {
  background: transparent;
}

@supports not selector(::-webkit-scrollbar) {
  .dsh-texedit-scroll-fade .dsh-texedit-scroll-body {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent) transparent;
  }
}

.dsh-texedit-annotation-comment .dsh-texedit-scroll-body > div:last-child,
.dsh-texedit-agent-reply .dsh-texedit-scroll-body > div:last-child {
  white-space: pre-wrap;
}

.dsh-texedit-agent-label {
  margin-bottom: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 600;
}

.dsh-texedit-card .dsh-texedit-agent-label,
.dsh-texedit-card .dsh-texedit-review-title {
  margin: 0;
  color: var(--dsh-texedit-card-heading);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: 0;
}

.dsh-texedit-agent-changes code {
  font: 12.5px/1.45 Consolas, 'SFMono-Regular', monospace;
}

.dsh-texedit-review {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-texedit-diff-dialog {
  position: fixed;
  inset: 0;
  z-index: 300;
  width: min(920px, calc(100vw - 32px));
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  margin: auto;
  padding: 0;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
  overflow: hidden;
  font: inherit;
}

.dsh-texedit-diff-dialog::backdrop {
  background: rgba(0, 0, 0, 0.38);
}

.dsh-texedit-diff-dialog-card {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: calc(100vh - 32px);
  box-sizing: border-box;
}

.dsh-texedit-diff-dialog-head {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-texedit-diff-dialog-title {
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 600;
}

.dsh-texedit-diff-dialog-actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.dsh-texedit-diff-dialog-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 16px;
  overscroll-behavior: contain;
}

.dsh-texedit-diff-dialog-body .dsh-texedit-review-details {
  margin-top: 0;
}

.dsh-texedit-review-edit {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dsh-texedit-review-edit-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.5;
}

.dsh-texedit-review-edit-file {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-texedit-review-edit-name {
  color: var(--dsw-alias-label-primary);
  font: 600 12.5px/1.45 Consolas, 'SFMono-Regular', monospace;
  overflow-wrap: anywhere;
}

.dsh-texedit-review-edit-input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 220px;
  max-height: min(48vh, 520px);
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  outline: none;
  resize: vertical;
  overflow: auto;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: 13px/1.55 Consolas, 'SFMono-Regular', monospace;
  tab-size: 2;
  white-space: pre;
}

.dsh-texedit-review-edit-input:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
}

.dsh-texedit-diff-dialog-body .dsh-texedit-diff {
  max-height: min(58vh, 560px);
}

.dsh-texedit-review-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.dsh-texedit-card .dsh-texedit-review-head,
.dsh-texedit-card .dsh-texedit-review-actions {
  padding-inline: 0;
}

.dsh-texedit-review-title {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
}

.dsh-texedit-review .dsh-texedit-review-toggle {
  padding: 0 12px;
  min-height: 26px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.35;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease;
}

.dsh-texedit-review .dsh-texedit-review-toggle:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-texedit-pill-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-review .dsh-texedit-review-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-review-details {
  margin-top: 8px;
}

.dsh-texedit-review-summary {
  padding: 8px 9px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 5%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-review-section-title {
  margin-bottom: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  font-weight: 600;
}

.dsh-texedit-review-summary-item {
  margin-top: 6px;
}

.dsh-texedit-review-section-title + .dsh-texedit-review-summary-item {
  margin-top: 0;
}

.dsh-texedit-review-summary-loc {
  display: block;
  color: var(--dsw-alias-brand-primary);
  font: 12.5px/1.45 Consolas, 'SFMono-Regular', monospace;
  overflow-wrap: anywhere;
}

.dsh-texedit-review-summary-text {
  margin-top: 2px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-texedit-review-note-line {
  margin-top: 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.dsh-texedit-review-file {
  margin-top: 8px;
  overflow: hidden;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-base);
}

.dsh-texedit-diff-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
}

.dsh-texedit-diff-fname {
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font: 12.5px/1.4 Consolas, 'SFMono-Regular', monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-diff-badge {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  corner-shape: round;
  font-size: 12px;
  line-height: 1.4;
}

.dsh-texedit-diff-badge.added {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
  color: var(--dsw-alias-state-success-primary);
}

.dsh-texedit-diff-badge.deleted {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-diff-stat {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.dsh-texedit-diff-stat .add {
  color: var(--dsw-alias-state-success-primary);
  font-weight: 600;
}

.dsh-texedit-diff-stat .del {
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}

.dsh-texedit-diff {
  min-height: 0;
  max-height: 320px;
  overflow: auto;
  padding: 3px 0;
  background: var(--dsw-alias-bg-layer-1);
  font-family: ui-monospace, Consolas, 'SFMono-Regular', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.55;
  tab-size: 2;
}

.dsh-texedit-diff::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}

.dsh-texedit-diff::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.dsh-texedit-diff::-webkit-scrollbar-thumb {
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  background-clip: padding-box;
}

.dsh-texedit-diff-line {
  display: grid;
  grid-template-columns: 28px 28px 14px minmax(0, 1fr);
  align-items: start;
  column-gap: 4px;
  padding: 1px 8px 1px 4px;
}

.dsh-texedit-diff-no {
  color: color-mix(in srgb, var(--dsw-alias-label-primary) 42%, transparent);
  font-size: 12.5px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  user-select: none;
}

.dsh-texedit-diff-mark {
  font-size: 13px;
  font-weight: 600;
  text-align: center;
  user-select: none;
}

.dsh-texedit-diff-text {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.dsh-texedit-diff-line.add {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}

.dsh-texedit-diff-line.add .dsh-texedit-diff-mark {
  color: var(--dsw-alias-state-success-primary);
}

.dsh-texedit-diff-line.add .dsh-texedit-diff-text {
  color: color-mix(in srgb, var(--dsw-alias-label-primary) 88%, var(--dsw-alias-state-success-primary));
}

.dsh-texedit-diff-line.del {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
}

.dsh-texedit-diff-line.del .dsh-texedit-diff-mark {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-diff-line.del .dsh-texedit-diff-text {
  color: color-mix(in srgb, var(--dsw-alias-label-primary) 88%, var(--dsw-alias-state-error-primary));
}

.dsh-texedit-diff-gap {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin: 3px 0;
  padding: 3px 10px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  cursor: pointer;
  text-align: center;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-diff-gap::before,
.dsh-texedit-diff-gap::after {
  content: '';
  flex: 1 1 auto;
  border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
}

.dsh-texedit-diff-gap span {
  flex: none;
}

.dsh-texedit-diff-gap:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-diff-gap:focus-visible,
.dsh-texedit-diff:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}

.dsh-texedit-review-adjust {
  margin-top: 5px;
}

.dsh-texedit-review-adjust textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  resize: vertical;
  padding: 5px 6px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  outline: none;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
}

.dsh-texedit-review-adjust textarea:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
}

.dsh-texedit-review-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 8px;
}

.dsh-texedit-review-actions .dsh-texedit-btn-small {
  min-height: 28px;
  padding: 4px 10px;
  border-radius: 10px;
  font-size: 13px;
}

.dsh-texedit-anchor-warning {
  margin: 5px 0;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 12px;
  line-height: 1.45;
}

.dsh-texedit-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  min-height: 32px;
  margin-bottom: 0;
}

.dsh-texedit-ai-select {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--dsh-texedit-card-ink);
  cursor: pointer;
}

.dsh-texedit-ai-select:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}

.dsh-texedit-card-title {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
  padding: 2px 0;
  border: 0;
  border-radius: 6px;
  appearance: none;
  background: transparent;
  color: var(--dsh-texedit-card-ink);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-card-title:hover {
  background: transparent;
  color: var(--dsh-texedit-card-ink);
}

.dsh-texedit-card-number {
  flex: none;
  display: inline-grid;
  place-items: center;
  box-sizing: border-box;
  min-width: 26px;
  height: 26px;
  padding: 0 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  color: var(--dsh-texedit-card-ink);
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

.dsh-texedit-card-head-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  margin-left: auto;
}

.dsh-texedit-card-menu-trigger {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsh-texedit-card-heading);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, transform 120ms ease;
}

.dsh-texedit-card-menu-trigger:hover,
.dsh-texedit-card-menu-trigger[aria-expanded="true"] {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
  color: var(--dsh-texedit-card-ink);
}

.dsh-texedit-card-menu-trigger:active {
  transform: scale(0.96);
}

.dsh-texedit-card-menu-trigger:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-card-menu {
  position: fixed;
  inset: auto;
  z-index: 1400;
  box-sizing: border-box;
  width: max-content;
  min-width: min(72px, calc(100vw - 16px));
  max-width: calc(100vw - 16px);
  margin: 0;
  padding: 4px;
  border: 0.5px solid transparent;
  border-radius: 12px;
  background-color: color-mix(in srgb, var(--dsh-texedit-card-surface) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  box-shadow:
    0 8px 24px color-mix(in srgb, #000 15%, transparent),
    0 2px 6px color-mix(in srgb, #000 8%, transparent);
  color: var(--dsh-texedit-card-ink);
  font-family: inherit;
  font-size: 13px;
}

.dsh-texedit-card-menu-danger {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 32px;
  box-sizing: border-box;
  padding: 0 10px;
  border: 0;
  border-radius: 8px;
  appearance: none;
  background: transparent;
  color: var(--dsh-texedit-card-danger);
  font: inherit;
  font-size: 13px;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease;
}

.dsh-texedit-card-menu-danger:hover,
.dsh-texedit-card-menu-danger:focus-visible {
  background: color-mix(in srgb, #d94b4b 10%, transparent);
}

.dsh-texedit-card-menu-danger:focus-visible {
  outline: 2px solid color-mix(in srgb, #d94b4b 60%, transparent);
  outline-offset: -2px;
}

.dsh-texedit-quote {
  margin: 2px 0 6px;
  padding: 6px 9px;
  border: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-texedit-source-content .dsh-texedit-quote {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 1.5;
}

.dsh-texedit-comment {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 48px;
  max-height: 260px;
  resize: none;
  padding: 12px;
  border: 0;
  border-radius: 0;
  outline: none;
  background: transparent;
  color: var(--dsh-texedit-card-ink);
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  box-shadow: none;
}

@supports (field-sizing: content) {
  .dsh-texedit-comment {
    field-sizing: content;
    max-height: none;
    resize: none;
  }
}

.dsh-texedit-comment::placeholder {
  color: var(--dsh-texedit-card-faint);
  opacity: 1;
}

.dsh-texedit-comment:focus-visible {
  outline: none;
  box-shadow: none;
}

.dsh-texedit-annotation-comment-input {
  --dsh-texedit-comment-bg: var(--dsh-texedit-card-field-bg);
  overflow: visible;
}

.dsh-texedit-annotation-comment-input .dsh-texedit-scroll-body-wrap {
  container-type: inline-size;
  margin-top: 8px;
  border: 1px solid var(--dsh-texedit-card-field-border);
  border-radius: 10px;
  background: var(--dsh-texedit-comment-bg);
  box-shadow: none;
  overflow: hidden;
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease;
}

.dsh-texedit-annotation-comment-input .dsh-texedit-scroll-body {
  padding: 0;
}

.dsh-texedit-annotation-comment-input:focus-within .dsh-texedit-scroll-body-wrap {
  --dsh-texedit-comment-bg: var(--dsh-texedit-card-surface);
  border-color: color-mix(in srgb, #2563eb 58%, var(--dsh-texedit-card-field-border));
  box-shadow: 0 0 0 3px color-mix(in srgb, #2563eb 10%, transparent);
}

.dsh-texedit-annotation-comment-input .dsh-texedit-scroll-shade.top {
  background: linear-gradient(
    to bottom,
    var(--dsh-texedit-comment-bg) 0,
    var(--dsh-texedit-comment-bg) 18%,
    transparent 100%
  );
}

.dsh-texedit-annotation-comment-input .dsh-texedit-scroll-shade.bottom {
  background: linear-gradient(
    to top,
    var(--dsh-texedit-comment-bg) 0,
    var(--dsh-texedit-comment-bg) 18%,
    transparent 100%
  );
}

.dsh-texedit-comment-hint {
  display: none;
  position: absolute;
  right: 12px;
  bottom: 10px;
  z-index: 2;
  color: var(--dsh-texedit-card-faint);
  font-size: 11px;
  line-height: 1.2;
  white-space: nowrap;
  pointer-events: none;
}

@container (min-width: 600px) {
  .dsh-texedit-comment-hint {
    display: block;
  }

  .dsh-texedit-annotation-comment-input[data-empty="true"] .dsh-texedit-comment {
    padding-right: 112px;
  }
}

.dsh-texedit-card-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 6px;
}

.dsh-texedit-card-actions > div {
  display: flex;
  gap: 4px;
}

.dsh-texedit-toast {
  margin: 4px 0 10px;
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.5;
}

.dsh-texedit-warning {
  margin: 4px 0 10px;
  padding: 6px 8px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 12.5px;
  line-height: 1.5;
}

.dsh-texedit-mark {
  position: absolute;
  z-index: 3;
  box-sizing: border-box;
  border-radius: 11px;
  pointer-events: none;
}

.dsh-texedit-mark[data-active="true"] {
  z-index: 4;
}

.dsh-texedit-mark-text {
  background: var(--dsh-texedit-text-annotation-bg);
}

.dsh-texedit-mark-text[data-draft="true"] {
  background: var(--dsh-texedit-text-annotation-bg);
  outline: 1px dashed var(--dsh-texedit-highlight-ink);
  outline-offset: 1px;
}

.dsh-texedit-mark-text[data-active="true"] {
  outline: 1px dashed color-mix(in srgb, var(--dsh-texedit-highlight-accent) 72%, transparent);
  outline-offset: 1px;
}

.dsh-texedit-mark-region {
  border: 1.5px solid var(--dsh-texedit-highlight-ink);
  background: var(--dsh-texedit-text-annotation-bg);
}

.dsh-texedit-mark-region[data-draft="true"] {
  border-style: dashed;
  background: var(--dsh-texedit-text-annotation-bg);
}

.dsh-texedit-pin {
  position: absolute;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1.5px solid var(--dsw-alias-bg-base);
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsh-texedit-text-annotation-solid);
  color: var(--dsh-texedit-text-annotation-ink);
  font: 600 10px/1 var(--dsh-font, sans-serif);
  font-variant-numeric: tabular-nums;
  transform: translate(-45%, -55%);
  cursor: pointer;
  pointer-events: auto;
  transition: box-shadow 120ms ease, transform 120ms ease;
}

.dsh-texedit-pin:hover,
.dsh-texedit-pin[data-active="true"] {
  box-shadow: 0 0 0 3px var(--dsh-texedit-active-blue);
}

.dsh-texedit-pin:focus-visible {
  outline: 2px solid var(--dsh-texedit-text-annotation-ink);
  outline-offset: 2px;
}

.dsh-texedit-pin[data-status="working"] {
  box-shadow: 0 0 0 2px #3b82f6;
}

.dsh-texedit-pin[data-status="review"] {
  outline: 2px solid #16a34a;
  outline-offset: 1px;
}

.dsh-texedit-pin[data-status="resolved"] {
  opacity: 0.55;
}

.dsh-texedit-pin[data-active="true"] {
  z-index: 5;
  opacity: 1;
  transform: translate(-45%, -55%) scale(1.2);
  box-shadow:
    0 0 0 1.5px var(--dsw-alias-bg-base),
    0 0 0 4px var(--dsh-texedit-active-blue);
}

.dsh-texedit-panel-overlay {
  position: absolute;
  z-index: 400;
  top: 8px;
  left: 8px;
  max-height: calc(100% - 16px);
  width: 318px;
  min-width: 240px;
  min-height: 180px;
  height: auto;
  resize: none;
  overflow: visible;
  border: 0.5px solid transparent;
  border-radius: 18px;
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
  max-width: calc(100% - 16px);
  transition: opacity 140ms ease;
}

/* The floating panel is resized from any edge or corner. Corner grips have an
   8px reach on both sides of the corner. The right/bottom edge strips stay
   outside where they would cover the rail; the SE corner's inner grip sits
   immediately left of the rail so the scrollbar stays draggable. */
.dsh-texedit-panel-resize {
  position: absolute;
  z-index: 9;
  background: transparent;
  touch-action: none;
}

.dsh-texedit-panel-resize[data-dir="n"] {
  top: -8px;
  left: 8px;
  right: 8px;
  height: 8px;
  cursor: ns-resize;
}

.dsh-texedit-panel-resize[data-dir="s"] {
  bottom: -8px;
  left: 8px;
  right: 8px;
  height: 8px;
  cursor: ns-resize;
}

.dsh-texedit-panel-resize[data-dir="w"] {
  top: 8px;
  bottom: 8px;
  left: -8px;
  width: 8px;
  cursor: ew-resize;
}

.dsh-texedit-panel-resize[data-dir="e"] {
  top: 8px;
  bottom: 8px;
  right: -8px;
  width: 8px;
  cursor: ew-resize;
}

.dsh-texedit-panel-resize[data-dir="nw"] {
  top: -8px;
  left: -8px;
  width: 16px;
  height: 16px;
  z-index: 11;
  cursor: nwse-resize;
}

.dsh-texedit-panel-resize[data-dir="ne"] {
  top: -8px;
  right: -8px;
  width: 16px;
  height: 16px;
  z-index: 11;
  cursor: nesw-resize;
}

.dsh-texedit-panel-resize[data-dir="sw"] {
  bottom: -8px;
  left: -8px;
  width: 16px;
  height: 16px;
  z-index: 11;
  cursor: nesw-resize;
}

.dsh-texedit-panel-resize.dsh-texedit-panel-resize-se-bottom {
  bottom: -8px;
  right: -8px;
  width: 16px;
  height: 8px;
  z-index: 11;
  cursor: nwse-resize;
}

.dsh-texedit-panel-resize.dsh-texedit-panel-resize-se-right {
  bottom: 0;
  right: -8px;
  width: 8px;
  height: 8px;
  z-index: 11;
  cursor: nwse-resize;
}

.dsh-texedit-panel-resize.dsh-texedit-panel-resize-se-inner {
  bottom: 0;
  right: var(--dsh-scrollbar-width, 7px);
  width: 8px;
  height: 8px;
  z-index: 11;
  cursor: nwse-resize;
}

.dsh-texedit-panel-overlay[data-source-active="true"] {
  opacity: 0.45;
}

.dsh-texedit-panel-overlay .dsh-texedit-panel-head {
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.dsh-texedit-panel-overlay .dsh-texedit-panel-head:active {
  cursor: grabbing;
}

.dsh-texedit-source-pulse {
  position: absolute;
  z-index: 7;
  box-sizing: border-box;
  border: 2px solid #3b82f6;
  border-radius: 6px;
  background: color-mix(in srgb, #3b82f6 20%, transparent);
  box-shadow: 0 0 0 4px color-mix(in srgb, #3b82f6 22%, transparent);
  pointer-events: none;
  animation: dsh-texedit-source-flash 2.4s ease-out both;
}

@keyframes dsh-texedit-source-flash {
  0% { opacity: 1; }
  70% { opacity: 1; }
  100% { opacity: 0; }
}

.dsh-texedit-splitter {
  position: relative;
  z-index: 8;
  flex: 0 0 7px;
  width: 7px;
  min-width: 7px;
  box-sizing: border-box;
  border-left: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
  border-right: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
  background: var(--dsw-alias-bg-layer-1);
  cursor: col-resize;
  touch-action: none;
  outline: none;
}

.dsh-texedit-splitter span {
  position: absolute;
  top: 50%;
  left: 1.5px;
  width: 3px;
  height: 38px;
  border-radius: 5px;
  background: var(--dsw-alias-border-l2);
  transform: translateY(-50%);
}

.dsh-texedit-splitter:hover,
.dsh-texedit-splitter:focus-visible {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-splitter:hover span,
.dsh-texedit-splitter:focus-visible span {
  background: var(--dsw-alias-brand-primary);
}

.dsh-texedit-code {
  --dsh-scrollbar-width: 12px;
  /* One crisp, subtle separator for the whole source pane. Avoid mixing
     0.5px borders and different theme border tokens: rounding makes them
     visibly different in weight and contrast. */
  --dsh-texedit-divider: color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
  --dsh-src-bg: var(--dsw-alias-bg-layer-1);
  --dsh-src-gutter-bg: var(--dsw-alias-bg-layer-2);
  --dsh-src-fg: var(--dsw-alias-label-primary);
  --dsh-src-muted: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  --dsh-src-border: var(--dsw-alias-border-l1);
  --dsh-src-active-bg: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent);
  --dsh-src-gutter-active-bg: color-mix(in srgb, var(--dsw-alias-brand-primary) 19%, transparent);
  --dsh-src-selection-bg: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent);
  --dsh-src-selection-fg: var(--dsw-alias-label-primary);
  --dsh-src-cursor: var(--dsw-alias-brand-primary);
  --dsh-src-accent: var(--dsw-alias-brand-primary);
  --dsh-src-syntax-command: color-mix(in srgb, #2563eb 76%, var(--dsh-src-fg));
  --dsh-src-syntax-keyword: color-mix(in srgb, #9333ea 72%, var(--dsh-src-fg));
  --dsh-src-syntax-atom: color-mix(in srgb, #0f766e 76%, var(--dsh-src-fg));
  --dsh-src-syntax-number: color-mix(in srgb, #c2410c 78%, var(--dsh-src-fg));
  --dsh-src-syntax-variable: color-mix(in srgb, #0e7490 78%, var(--dsh-src-fg));
  --dsh-src-syntax-comment: var(--dsh-src-muted);
  --dsh-src-syntax-bracket: color-mix(in srgb, var(--dsh-src-muted) 78%, var(--dsh-src-fg));
  --dsh-src-font-latin: Consolas, 'Cascadia Mono', 'SFMono-Regular';
  --dsh-src-font-cjk: 'Microsoft YaHei', 'Microsoft YaHei UI', 'PingFang SC', 'Noto Sans SC';
  --dsh-texedit-control-font-size: 12.5px;
  /* Keep checkbox and switch surfaces solid even when Wallpaper Engine makes
     the shared page token transparent. The default source palette still uses
     Wallpaper Engine's own theme-aware panel color. */
  --dsh-texedit-control-bg: var(--we-panel-color, var(--dsh-src-bg));
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 230px;
  max-width: 70%;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
  background: var(--dsh-src-bg);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
}

/* The source pane background follows an explicit tex-edit palette. The
   "default" palette intentionally stays on the DSH/Wallpaper Engine
   background. For explicit palettes, remap surfaces as well as inks so the
   chrome and controls stay opaque and coherent instead of mixing host light
   bands with palette-colored borders. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) {
  --dsw-alias-bg-base: var(--dsh-src-chrome-bg, var(--dsh-src-bg));
  --dsw-alias-bg-layer-1: var(--dsh-src-bg);
  --dsw-alias-bg-layer-2: var(--dsh-src-gutter-bg);
  --dsw-alias-bg-overlay: var(--dsh-src-gutter-bg);
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-label-tertiary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsw-alias-label-primary-inverted: var(--dsh-src-bg);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
}

/* An explicit source palette owns the surrounding chrome too. Leaving the
   rail, tabs or status bar on the host background makes light bands beside
   palette-colored borders, which read as stray dark lines in dark themes. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-rail,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-tabbar,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-tab-actions::before,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-status {
  background: var(--dsh-src-chrome-bg, var(--dsh-src-gutter-bg));
}

.dsh-texedit-code-tabbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--dsh-texedit-toolbar-gap, 6px);
  box-sizing: border-box;
  min-height: var(--dsh-texedit-toolbar-height, 38px);
  padding: 4px 6px;
  border-bottom: 1px solid var(--dsh-texedit-divider);
  background: var(--dsw-alias-bg-base);
}

.dsh-texedit-code-tab-actions {
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
}

.dsh-texedit-code-tab-actions::before {
  content: "";
  position: absolute;
  top: -4px;
  bottom: -4px;
  left: -36px;
  width: 32px;
  background: var(--dsw-alias-bg-base);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 100%);
  mask-image: linear-gradient(to right, transparent 0%, #000 100%);
  pointer-events: none;
}

.dsh-texedit-code-tab-actions .dsh-texedit-btn {
  min-height: var(--dsh-texedit-toolbar-control-height, 26px);
  padding: 0 12px;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.25;
  white-space: nowrap;
}

.dsh-texedit-theme-select {
  flex: none;
  height: 28px;
  max-width: 158px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  outline: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.2;
  cursor: pointer;
}

.dsh-texedit-theme-select:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}

/* Theme picker: a pill trigger plus a top-layer glass listbox that matches the
   settings/help popovers instead of Chromium's square native select menu. */
.dsh-texedit-theme-picker {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  box-sizing: border-box;
  height: 28px;
  min-width: 108px;
  max-width: 170px;
  padding: 0 10px 0 12px;
  border: 1px solid transparent;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-theme-picker > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-theme-picker > svg {
  flex: none;
  width: 12px;
  height: 12px;
  color: var(--dsw-alias-label-secondary);
  transition: transform 140ms ease;
}

.dsh-texedit-theme-picker:hover {
  background: var(--dsh-texedit-pill-bg-hover);
}

.dsh-texedit-theme-picker[aria-expanded="true"] > svg {
  transform: rotate(180deg);
}

.dsh-texedit-theme-picker:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-theme-menu {
  position: fixed;
  inset: auto;
  z-index: 1300;
  box-sizing: border-box;
  min-width: 196px;
  margin: 0;
  padding: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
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
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: var(--dsh-texedit-control-font-size);
}

.dsh-texedit-theme-menu::-webkit-scrollbar {
  width: 7px;
}

.dsh-texedit-theme-menu::-webkit-scrollbar-track {
  margin-block: 4px;
  background: transparent;
}

.dsh-texedit-theme-menu::-webkit-scrollbar-thumb {
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  background-clip: padding-box;
}

.dsh-texedit-theme-menu::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  background-clip: padding-box;
}

.dsh-texedit-theme-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  min-height: 30px;
  padding: 0 10px 0 12px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-texedit-control-font-size);
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.dsh-texedit-theme-option:hover,
.dsh-texedit-theme-option:focus-visible {
  background: var(--dsh-texedit-pill-bg-hover);
  outline: none;
}

.dsh-texedit-theme-option[aria-selected="true"] {
  background: var(--dsh-texedit-pill-bg-active);
  font-weight: 600;
}

.dsh-texedit-theme-option-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-theme-option-check {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-label-primary);
  opacity: 0;
}

.dsh-texedit-theme-option[aria-selected="true"] .dsh-texedit-theme-option-check {
  opacity: 1;
}

.dsh-texedit-settings-panel {
  position: fixed;
  margin: 0;
  /* Opened as a manual popover so it escapes the docked pane's stacking
     context and sits in the top layer, above the host approval overlay. */
  z-index: 1200;
  bottom: 6px;
  left: 44px;
  box-sizing: border-box;
  width: 304px;
  max-width: calc(100% - 51px);
  max-height: calc(100% - 18px);
  overflow-y: auto;
  overscroll-behavior: contain;
  --dsh-scrollbar-width: 7px;
  padding: 6px 12px 8px;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  /* Match the annotation panel's sticky header: 24% tint and blur only. */
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
  font-size: var(--dsh-texedit-control-font-size);
}

/* The settings popover matches the selected source palette, but this remap
   is scoped to the popover and does not restyle the rest of the source pane. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-settings-panel {
  --dsw-alias-bg-base: var(--dsh-src-chrome-bg, var(--dsh-src-bg));
  --dsw-alias-bg-document-preview: var(--dsh-src-bg);
  --dsw-alias-bg-layer-1: var(--dsh-src-bg);
  --dsw-alias-bg-layer-2: var(--dsh-src-gutter-bg);
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
}

/* Wallpaper Engine also rewrites the dialog's background tokens, which made
   native selects dark while their text followed the light tex-edit palette.
   Keep the explicit-theme controls on the same solid palette. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-settings-panel .dsh-texedit-theme-select {
  background-color: var(--dsh-src-bg) !important;
  color: var(--dsh-src-fg) !important;
}

.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-settings-panel .dsh-texedit-theme-select option {
  background-color: var(--dsh-src-gutter-bg);
  color: var(--dsh-src-fg);
}

.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-settings-panel .dsh-texedit-theme-select option:checked {
  background-color: var(--dsh-src-accent);
  color: var(--dsh-src-bg);
}

.dsh-texedit-settings-section + .dsh-texedit-settings-section {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-texedit-settings-section-title {
  margin: 2px 1px 1px;
  color: var(--dsw-alias-label-primary);
  font-size: var(--dsh-texedit-control-font-size);
  font-weight: 600;
  line-height: 1.4;
}

.dsh-texedit-settings-details {
  margin-top: 6px;
  padding-top: 4px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-texedit-settings-details > summary {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 1px;
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  line-height: 1.4;
  list-style: none;
  cursor: pointer;
}

.dsh-texedit-settings-details > summary::-webkit-details-marker {
  display: none;
}

.dsh-texedit-settings-details > summary::before {
  content: '▸';
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
}

.dsh-texedit-settings-details[open] > summary::before {
  content: '▾';
}

.dsh-texedit-settings-details > summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
  border-radius: 5px;
}

.dsh-texedit-settings-details .dsh-texedit-settings-section:first-of-type {
  margin-top: 2px;
}

.dsh-texedit-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 32px;
}

.dsh-texedit-settings-label {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}

.dsh-texedit-settings-switch-row {
  cursor: pointer;
}

.dsh-texedit-project-select {
  width: 200px;
  max-width: 200px;
}

.dsh-texedit-settings-input {
  width: 158px;
  max-width: 158px;
  cursor: text;
}

.dsh-texedit-settings-panel select:disabled,
.dsh-texedit-settings-input:disabled,
.dsh-texedit-settings-panel .dsh-texedit-theme-picker:disabled {
  opacity: 0.55;
  cursor: default;
}

.dsh-texedit-settings-summary,
.dsh-texedit-settings-warning,
.dsh-texedit-settings-error {
  margin-top: 4px;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.dsh-texedit-settings-summary {
  padding-top: 4px;
  color: var(--dsw-alias-label-secondary);
}

.dsh-texedit-settings-warning {
  color: var(--dsw-alias-state-warn-primary);
}

.dsh-texedit-settings-error {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-switch {
  position: relative;
  flex: none;
  width: 44px;
  height: 26px;
  margin: 0;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  appearance: none;
  outline: none;
  --dsh-texedit-switch-surface: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 14%, var(--dsh-texedit-switch-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent);
  cursor: pointer;
  transition: background-color .26s ease, transform .12s ease;
}

.dsh-texedit-switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  corner-shape: round;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 70%, var(--dsh-texedit-switch-surface));
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: transform .3s cubic-bezier(.34,1.56,.64,1), background-color .26s ease;
}

.dsh-texedit-switch:checked {
  background: var(--dsw-alias-label-primary);
}

.dsh-texedit-switch:checked::after {
  transform: translateX(18px);
  background: var(--dsh-texedit-switch-surface);
}

.dsh-texedit-switch:active:not(:disabled) { transform: scale(.96); }
.dsh-texedit-switch:disabled { opacity: .55; cursor: default; }

.dsh-texedit-switch-state {
  flex: none;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  transition: color .24s ease;
}

.dsh-texedit-settings-switch-row:has(.dsh-texedit-switch:checked) .dsh-texedit-switch-state {
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-switch:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 3px;
}

@media (max-height: 420px) {
  .dsh-texedit-switch { width: 40px; height: 24px; }
  .dsh-texedit-switch::after { width: 18px; height: 18px; }
  .dsh-texedit-switch:checked::after { transform: translateX(16px); }
  .dsh-texedit-switch-state { font-size: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-texedit-switch, .dsh-texedit-switch::after, .dsh-texedit-switch-state { transition: none; }
}
@media (forced-colors: active) {
  .dsh-texedit-switch { forced-color-adjust: none; background: Canvas; box-shadow: inset 0 0 0 1px ButtonText; }
  .dsh-texedit-switch::after { background: ButtonText; }
  .dsh-texedit-switch:checked { background: Highlight; }
  .dsh-texedit-switch:checked::after { background: HighlightText; }
  .dsh-texedit-switch:focus-visible { outline-color: Highlight; }
}

.dsh-texedit-fontsize {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  white-space: nowrap;
}

.dsh-texedit-font-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 28px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font-family: Consolas, 'SFMono-Regular', monospace;
  font-size: var(--dsh-texedit-control-font-size);
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-font-btn:hover:not(:disabled) {
  background: var(--dsh-texedit-pill-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-font-btn:disabled {
  opacity: 0.32;
  cursor: default;
}

.dsh-texedit-font-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-fontsize-value {
  min-width: 50px;
  padding: 0 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.4;
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-texedit-code-body {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.dsh-texedit-code-work {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.dsh-texedit-rail {
  flex: 0 0 38px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  padding: 6px 0;
  border-right: 1px solid var(--dsh-texedit-divider);
  background: var(--dsw-alias-bg-base);
}

.dsh-texedit-rail-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.dsh-texedit-rail-bottom {
  margin-top: auto;
}

.dsh-texedit-rail-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, transform 120ms ease;
}

.dsh-texedit-rail-btn:hover {
  background: transparent;
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-rail-btn[aria-pressed="true"],
.dsh-texedit-rail-btn[aria-expanded="true"] {
  background: var(--dsh-texedit-pill-bg-active);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-rail-btn:active {
  transform: scale(0.96);
}

.dsh-texedit-rail-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-rail-icon {
  display: block;
  width: 18px;
  height: 18px;
  pointer-events: none;
}

.dsh-texedit-side-panel {
  display: flex;
  flex: 0 0 226px;
  flex-direction: column;
  min-width: 180px;
  max-width: 48%;
  min-height: 0;
  box-sizing: border-box;
  border-right: 1px solid var(--dsh-texedit-divider);
  background: var(--dsw-alias-bg-base);
}

.dsh-texedit-side-panel[data-tool="help"] {
  position: absolute;
  z-index: 350;
  top: auto;
  bottom: 42px;
  left: 44px;
  width: 272px;
  min-width: 0;
  max-width: calc(100% - 56px);
  max-height: calc(100% - 54px);
  overflow: hidden;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  /* Match the annotation panel, settings popover, and composer glass so the
     floating help sheet blurs its backdrop instead of only turning see-through. */
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
}

/* An explicit source palette owns the floating help sheet's glass too, so it
   reads as the same material as the settings popover over that palette. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-side-panel[data-tool="help"] {
  --dsw-alias-bg-base: var(--dsh-src-chrome-bg, var(--dsh-src-bg));
  --dsw-alias-bg-document-preview: var(--dsh-src-bg);
  --dsw-alias-bg-layer-1: var(--dsh-src-bg);
  --dsw-alias-bg-layer-2: var(--dsh-src-gutter-bg);
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-label-tertiary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsw-alias-label-primary-inverted: var(--dsh-src-bg);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
}

.dsh-texedit-side-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 6px 4px 10px;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-weight: 600;
}

.dsh-texedit-side-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-side-close {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-side-close:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-side-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-close-glyph {
  display: block;
  width: 11px;
  height: 11px;
  pointer-events: none;
}

.dsh-texedit-side-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 4px 6px 10px;
}

.dsh-texedit-search-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px;
}

.dsh-texedit-search-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.dsh-texedit-search-replace-field {
  padding-top: 10px;
  border-top: 1px solid var(--dsh-texedit-divider);
}

.dsh-texedit-search-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0.02em;
}

.dsh-texedit-search-scope {
  display: flex;
  gap: 3px;
  padding: 3px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
  border-radius: 999px;
  corner-shape: round;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-base));
}

.dsh-texedit-scope-btn {
  flex: 1 1 0;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 26px;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms ease;
}

.dsh-texedit-scope-btn:hover:not([aria-pressed="true"]) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-scope-btn[aria-pressed="true"] {
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  cursor: default;
  box-shadow:
    0 1px 2px color-mix(in srgb, #000 12%, transparent),
    0 0 0 0.5px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
}

.dsh-texedit-scope-btn:active:not(:disabled):not([aria-pressed="true"]) {
  transform: scale(0.97);
}

.dsh-texedit-scope-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-search-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.dsh-texedit-side-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 30px;
  padding: 4px 9px;
  border: 1px solid var(--dsh-texedit-field-border);
  border-radius: 8px;
  outline: none;
  background-color: var(--dsh-texedit-field-bg);
  color: var(--dsh-texedit-field-ink);
  font-family: inherit;
  font-size: 12px;
  line-height: normal;
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease;
}

.dsh-texedit-side-input:focus {
  border-color: color-mix(in srgb, #2563eb 58%, var(--dsh-texedit-field-border));
  background-color: var(--dsh-texedit-field-surface);
  box-shadow: 0 0 0 3px color-mix(in srgb, #2563eb 10%, transparent);
}

.dsh-texedit-side-input::placeholder {
  color: var(--dsh-texedit-field-placeholder);
  opacity: 1;
}

.dsh-texedit-search-step {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, transform 120ms ease;
}

.dsh-texedit-search-step:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-search-step:active:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
  transform: scale(0.97);
}

.dsh-texedit-search-step:disabled {
  opacity: 0.35;
  cursor: default;
}

.dsh-texedit-search-step:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-search-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 18px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
}

.dsh-texedit-search-case {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.dsh-texedit-search-case input {
  position: relative;
  flex: none;
  box-sizing: border-box;
  width: 14px;
  height: 14px;
  margin: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 5.5px;
  appearance: none;
  -webkit-appearance: none;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%,
    var(--dsh-texedit-control-bg, #ffffff));
  cursor: pointer;
}

.dsh-texedit-search-case input:hover {
  border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 28%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 11%,
    var(--dsh-texedit-control-bg, #ffffff));
}

.dsh-texedit-search-case input:checked {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-brand-primary) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.2l2.2 2.2 4.8-5' fill='none' stroke='%23fff' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 10px 10px no-repeat;
}

.dsh-texedit-search-case input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-search-count {
  padding: 1px 8px;
  border-radius: 999px;
  corner-shape: round;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
  white-space: nowrap;
}

.dsh-texedit-search-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 1px;
}

.dsh-texedit-search-results {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 1px;
  padding-top: 9px;
  border-top: 1px solid var(--dsh-texedit-divider);
}

.dsh-texedit-search-results-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 0 2px 1px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
}

.dsh-texedit-search-results-total {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-texedit-search-result {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  box-sizing: border-box;
  padding: 7px 8px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  border-radius: 9px;
  appearance: none;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 3.5%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.dsh-texedit-search-result:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, var(--dsw-alias-bg-base));
  border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
}

.dsh-texedit-search-result[data-active="true"] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-base));
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, transparent);
}

.dsh-texedit-search-result:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

.dsh-texedit-search-result-file {
  display: block;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-primary);
  font: 600 11px/1.45 Consolas, 'SFMono-Regular', monospace;
}

.dsh-texedit-search-result-line-no {
  margin-left: 2px;
  color: var(--dsw-alias-label-secondary);
  font-weight: 500;
}

.dsh-texedit-search-result-line {
  display: flex;
  align-items: baseline;
  min-width: 0;
  overflow: hidden;
  color: color-mix(in srgb, var(--dsw-alias-label-primary) 86%, var(--dsw-alias-bg-base));
  font-size: 11.5px;
  line-height: 1.5;
  white-space: nowrap;
}

/* Shrink the context first so the selected match survives a narrow sidebar. */
.dsh-texedit-search-result-side {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: pre;
}

.dsh-texedit-search-result-line > .dsh-texedit-search-result-hit {
  flex: 0 0 auto;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: pre;
}

.dsh-texedit-search-result-hit {
  padding: 0 1px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
  color: inherit;
  font-weight: 600;
}

.dsh-texedit-search-empty,
.dsh-texedit-search-error {
  padding: 4px 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  line-height: 1.5;
}

.dsh-texedit-search-error {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-side-action {
  height: 28px;
  padding: 0 13px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 92%, var(--dsw-alias-label-primary));
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms ease;
}

.dsh-texedit-side-action:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, var(--dsw-alias-bg-base));
  border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-side-action:active:not(:disabled) {
  transform: scale(0.97);
}

.dsh-texedit-side-action.dsh-texedit-search-primary {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 86%, var(--dsw-alias-bg-base));
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
  font-weight: 600;
  box-shadow: 0 1px 2px color-mix(in srgb, #000 16%, transparent);
}

.dsh-texedit-side-action.dsh-texedit-search-primary:hover:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 92%, var(--dsw-alias-bg-base));
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
}

.dsh-texedit-side-action.dsh-texedit-search-primary:active:not(:disabled) {
  background: var(--dsh-texedit-accent, var(--dsw-alias-brand-primary));
  color: var(--dsh-texedit-on-accent, var(--dsw-alias-label-primary-inverted));
}

.dsh-texedit-side-action:disabled {
  opacity: 0.45;
  cursor: default;
}

.dsh-texedit-side-action:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}

.dsh-texedit-help {
  padding: 2px 3px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.6;
}

.dsh-texedit-help p {
  margin: 0 0 8px;
}

.dsh-texedit-help-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0 0 10px;
  padding: 0;
  list-style: none;
}

.dsh-texedit-help-list li {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.dsh-texedit-help-list kbd {
  flex: none;
  padding: 1px 5px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: 10px/1.5 Consolas, 'SFMono-Regular', monospace;
  white-space: nowrap;
}

.dsh-texedit-help-note {
  margin-bottom: 0 !important;
  padding-top: 8px;
  border-top: 1px solid var(--dsh-texedit-divider);
}

.dsh-texedit-filetree-row {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  box-sizing: border-box;
  padding: 3px 4px;
  border: 0;
  border-radius: 8px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 11px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-filetree-row:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-filetree-row[data-folder="true"] {
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-filetree-row[data-active="true"] {
  background: var(--dsh-texedit-pill-bg-active);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

.dsh-texedit-filetree-row:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

.dsh-texedit-filetree-chevron {
  flex: none;
  width: 24px;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-size: 10px;
  text-align: center;
}

.dsh-texedit-filetree-ext {
  flex: none;
  min-width: 24px;
  padding: 0 3px;
  box-sizing: border-box;
  border-radius: 5px;
  background: color-mix(in srgb, #3b82f6 12%, transparent);
  color: color-mix(in srgb, #2563eb 76%, var(--dsw-alias-label-primary));
  font-size: 9px;
  line-height: 1.55;
  text-align: center;
  text-transform: uppercase;
}

.dsh-texedit-filetree-ext[data-ext="bib"] {
  background: color-mix(in srgb, #16a34a 12%, transparent);
  color: color-mix(in srgb, #15803d 80%, var(--dsw-alias-label-primary));
}

.dsh-texedit-filetree-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-file-context-menu {
  position: fixed;
  z-index: 130;
  min-width: 184px;
  box-sizing: border-box;
  padding: 4px;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
}

.dsh-texedit-file-context-menu button {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 28px;
  box-sizing: border-box;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 1.4;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 160ms ease;
}

.dsh-texedit-file-context-menu button:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
}

.dsh-texedit-file-context-menu button:disabled {
  opacity: 0.4;
  cursor: default;
}

.dsh-texedit-file-context-menu button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

.dsh-texedit-file-context-separator {
  height: 0.5px;
  margin: 4px 6px;
  background: var(--dsw-alias-border-l1);
}

.dsh-texedit-file-dialog-backdrop {
  position: fixed;
  inset: 0;
  /* Above CodeMirror's panels (z-index 300) and every plugin popover. */
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: color-mix(in srgb, #000000 30%, transparent);
}

.dsh-texedit-tab-close-backdrop {
  background: color-mix(in srgb, #000000 36%, transparent);
}

.dsh-texedit-file-dialog {
  width: min(360px, 100%);
  box-sizing: border-box;
  padding: 14px;
  border: 0.5px solid transparent;
  border-radius: var(--dsh-texedit-popup-radius, 14px);
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 40%, transparent);
  background-image: linear-gradient(
    color-mix(in srgb, #000 4%, transparent),
    color-mix(in srgb, #000 4%, transparent)
  );
  -webkit-backdrop-filter: blur(5px) saturate(1.25);
  backdrop-filter: blur(5px) saturate(1.25);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsh-texedit-popup-shadow, 0 10px 34px color-mix(in srgb, #000 22%, transparent), 0 2px 8px color-mix(in srgb, #000 10%, transparent));
}

.dsh-texedit-file-dialog.dsh-texedit-tab-close-dialog {
  background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 90%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-border-l2) 55%, transparent);
  box-shadow:
    0 18px 48px color-mix(in srgb, #000 28%, transparent),
    0 3px 10px color-mix(in srgb, #000 14%, transparent);
}

.dsh-texedit-file-dialog-title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
}

.dsh-texedit-file-dialog-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 9px;
}

.dsh-texedit-file-dialog-field > span {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
}

.dsh-texedit-file-dialog-field > input {
  height: 29px;
}

.dsh-texedit-file-dialog-hint {
  margin: 4px 0 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.dsh-texedit-file-dialog-path {
  margin: 7px 0 0;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
  font: 11px/1.45 Consolas, 'SFMono-Regular', monospace;
}

.dsh-texedit-file-dialog-error {
  margin: 9px 0 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 11px;
  line-height: 1.45;
}

.dsh-texedit-file-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 14px;
}

.dsh-texedit-code-tabs {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  min-width: 0;
  gap: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 0;
  scrollbar-width: none;
}

.dsh-texedit-code-tabs::-webkit-scrollbar {
  display: none;
}

.dsh-texedit-code-tabs::after {
  content: "";
  flex: none;
  width: 36px;
  height: 1px;
}

.dsh-texedit-code-tab-wrap {
  position: relative;
  display: inline-flex;
  flex: none;
  min-width: 0;
  max-width: min(176px, 100%);
}

.dsh-texedit-code-tab-wrap .dsh-texedit-code-tab {
  max-width: 100%;
  padding-right: 24px;
}

.dsh-texedit-code-tab-wrap[data-closable="false"] .dsh-texedit-code-tab {
  padding-right: 12px;
}

.dsh-texedit-code-tab-close {
  position: absolute;
  top: 50%;
  right: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  corner-shape: round;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  transform: translateY(-50%);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-code-tab-close .dsh-texedit-close-glyph {
  width: 10px;
  height: 10px;
}

.dsh-texedit-code-tab-close:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-code-tab-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-code-tab {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 190px;
  min-height: var(--dsh-texedit-toolbar-control-height, 26px);
  overflow: hidden;
  box-sizing: border-box;
  padding: 0 12px;
  border: 0;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font-family: Consolas, 'SFMono-Regular', monospace;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-code-tab-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-code-tab:hover {
  background: var(--dsh-texedit-pill-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-code-tab:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

.dsh-texedit-code-tab[aria-selected="true"] {
  background: var(--dsh-texedit-pill-bg-active);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

.dsh-texedit-code-tab-dirty {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-state-warn-primary, #f97316);
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f97316) 24%, transparent);
}

.dsh-texedit-code-tab-wrap[data-preview="true"] .dsh-texedit-code-tab-name {
  font-style: italic;
}

.dsh-texedit-conflict {
  flex: none;
  padding: 6px 8px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
}

.dsh-texedit-conflict-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}

.dsh-texedit-conflict-text {
  flex: 1 1 100%;
  line-height: 1.45;
}

.dsh-texedit-conflict-diff {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  max-height: 190px;
  margin-top: 6px;
  overflow: auto;
}

.dsh-texedit-conflict-diff > div {
  min-width: 0;
}

.dsh-texedit-conflict-label {
  margin-bottom: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  font-weight: 600;
}

.dsh-texedit-conflict-diff pre {
  margin: 0;
  padding: 5px 6px;
  overflow: auto;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  font: 10px/1.45 Consolas, 'SFMono-Regular', monospace;
  white-space: pre;
  tab-size: 2;
}

.dsh-texedit-status-action {
  flex: none;
  height: 22px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--dsh-texedit-pill-radius, 999px);
  corner-shape: round;
  appearance: none;
  background: var(--dsh-texedit-pill-bg);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.dsh-texedit-status-action:hover:not(:disabled) {
  background: var(--dsh-texedit-pill-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-status-action:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-status-action:disabled {
  opacity: 0.5;
  cursor: default;
}

.dsh-texedit-code-main {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  background: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
}

.dsh-texedit-code-gutter {
  flex: 0 0 46px;
  width: 46px;
  overflow: hidden;
  box-sizing: border-box;
  border-right: 1px solid var(--dsh-texedit-divider);
  background: var(--dsh-src-gutter-bg);
  color: var(--dsh-src-muted);
  font: 11px/20px Consolas, 'SFMono-Regular', monospace;
  text-align: right;
  user-select: none;
}

.dsh-texedit-code-gutter-inner {
  padding-top: 8px;
  will-change: transform;
}

.dsh-texedit-code-lineno {
  box-sizing: border-box;
  padding-right: 7px;
  border-left: 3px solid transparent;
  font-variant-numeric: tabular-nums;
}

.dsh-texedit-code-lineno[data-active="true"] {
  border-left-color: var(--dsh-src-accent);
  background: var(--dsh-src-gutter-active-bg);
  color: var(--dsh-src-accent);
  font-weight: 700;
}

.dsh-texedit-code-edit {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--dsh-src-bg);
}

.dsh-texedit-code-highlight {
  position: absolute;
  z-index: 0;
  left: 0;
  right: 0;
  box-sizing: border-box;
  border-left: 3px solid var(--dsh-src-accent);
  background: var(--dsh-src-active-bg);
  pointer-events: none;
}

.dsh-texedit-code-input {
  position: relative;
  z-index: 1;
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0 12px 8px 9px;
  border: 0;
  outline: none;
  resize: none;
  overflow: auto;
  background: transparent;
  color: var(--dsh-src-fg);
  caret-color: var(--dsh-src-cursor);
  font-family: Consolas, 'Cascadia Mono', 'SFMono-Regular', monospace;
  font-size: 12px;
  white-space: pre;
  tab-size: 2;
  overflow-wrap: normal;
}

.dsh-texedit-code-input::selection {
  background: var(--dsh-src-selection-bg);
  color: var(--dsh-src-selection-fg);
}

.dsh-texedit-code-cm {
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
  font-size: var(--dsh-src-font-size);
  line-height: var(--dsh-src-line-height);
}

.dsh-texedit-code-cm .cm-editor {
  height: 100%;
  background: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
  font-size: var(--dsh-src-font-size);
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip {
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background-color: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
  overflow: hidden;
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip > ul {
  min-width: 240px;
  max-height: 240px;
  padding: 4px;
  font-family: var(--dsh-src-font-latin), var(--dsh-src-font-cjk), monospace;
  font-size: 12.5px;
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip > ul > li {
  padding: 4px 7px;
  border-radius: 7px;
  line-height: 1.45;
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip > ul > li[aria-selected] {
  background-color: color-mix(in srgb, var(--dsh-src-accent) 17%, transparent) !important;
  color: var(--dsh-src-fg) !important;
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip .cm-completionIcon {
  opacity: 0.65;
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip .cm-completionMatchedText {
  color: var(--dsh-src-accent);
  font-weight: 600;
  text-decoration: none;
}

.cm-tooltip.cm-tooltip-autocomplete.dsh-texedit-completion-tooltip .cm-completionDetail {
  color: var(--dsh-src-muted);
  font-style: normal;
}

/* Wallpaper Engine claims right-sidebar CodeMirror surfaces and paints them
   with its own dark/light content background (!important). An explicit
   tex-edit palette owns this pane, so win over that surface colour while the
   default palette continues to receive the wallpaper-engine treatment. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-main,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-edit,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-cm,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-cm .cm-editor,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]):not([data-source-theme="light"]):not([data-source-theme="dark"]) .dsh-texedit-code-cm .cm-scroller {
  background-color: var(--dsh-src-bg) !important;
  color: var(--dsh-src-fg) !important;
}

.dsh-texedit-code-cm .cm-editor.cm-focused {
  outline: none;
}

.dsh-texedit-code-cm .cm-scroller {
  overflow: auto;
  font-family: var(--dsh-src-font-latin), var(--dsh-src-font-cjk), monospace;
  line-height: var(--dsh-src-line-height);
}

.dsh-texedit-code-cm .cm-content {
  padding: 8px 0;
  caret-color: var(--dsh-src-cursor);
}

.dsh-texedit-code-cm .cm-line {
  padding: 0 12px 0 9px;
}

.dsh-texedit-code[data-source-style="text"] .cm-line {
  padding-left: 15px;
  padding-right: 15px;
}

.dsh-texedit-code-cm .cm-gutters {
  border-right: 1px solid var(--dsh-texedit-divider);
  background: var(--dsh-src-gutter-bg);
  color: var(--dsh-src-muted);
  font-family: var(--dsh-src-font-latin), var(--dsh-src-font-cjk), monospace;
  font-size: calc(var(--dsh-src-font-size) - 1px);
}

.dsh-texedit-code-cm .cm-gutterElement {
  box-sizing: border-box;
  line-height: var(--dsh-src-line-height);
}

.dsh-texedit-code-cm .cm-lineNumbers .cm-gutterElement {
  min-width: 46px;
  padding: 0 8px 0 6px;
  text-align: right;
}

.dsh-texedit-code-cm .cm-foldGutter .cm-gutterElement {
  padding: 0 2px;
  color: var(--dsh-src-muted);
}

.dsh-texedit-code-cm .cm-foldGutter .cm-gutterElement:hover {
  color: var(--dsh-src-fg);
}

.dsh-texedit-code-cm .cm-foldPlaceholder {
  margin: 0 3px;
  padding: 0 3px;
  border: 1px solid var(--dsh-src-border);
  border-radius: 5px;
  background: var(--dsh-src-active-bg);
  color: var(--dsh-src-muted);
}

.dsh-texedit-code-cm .cm-activeLine {
  background: var(--dsh-src-active-bg);
}

/* The selection layer sits under the content, so an opaque active-line
   highlight would paint over the selection on the caret line. Hide that
   highlight while a range is selected so the selection stays visible. */
.dsh-texedit-code-cm .cm-editor:has(.cm-selectionLayer .cm-selectionBackground) .cm-activeLine {
  background: transparent;
}

.dsh-texedit-code-cm .cm-activeLineGutter {
  background: var(--dsh-src-gutter-active-bg);
  color: var(--dsh-src-accent);
  font-weight: 700;
}

.dsh-texedit-code-cm .cm-editor .cm-selectionBackground {
  background: var(--dsh-src-selection-bg) !important;
}

.dsh-texedit-code-cm .cm-cursor {
  border-left-color: var(--dsh-src-cursor);
}

.dsh-texedit-code-cm .cm-editor .cm-panels-bottom {
  border-top: 1px solid var(--dsh-texedit-divider);
  background-color: var(--dsh-src-gutter-bg) !important;
}

/* The bottom panel wrapper already supplies the one shared separator border.
   Do not add another border on the vim panel itself (CodeMirror's default
   bottom-panel border would otherwise stack and look twice as dark). */
.dsh-texedit-code-cm .cm-editor .cm-vim-panel {
  border-top: 0;
  background: transparent !important;
  color: var(--dsh-src-fg) !important;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 11px;
  line-height: 1.6;
  padding: 2px 8px !important;
}

.dsh-texedit-code-cm .cm-editor .cm-vim-panel input {
  color: var(--dsh-src-fg) !important;
}

.dsh-texedit-code-status {
  flex: none;
  max-height: 156px;
  overflow: auto;
  border-top: 1px solid var(--dsh-texedit-divider);
  background: var(--dsw-alias-bg-base);
  font-size: 11px;
  line-height: 1.45;
  --dsh-scrollbar-width: 7px;
}

.dsh-texedit-code-statusline {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 26px;
  padding: 3px 8px;
}

.dsh-texedit-code-message {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-code-status[data-kind="error"] .dsh-texedit-code-message {
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}

.dsh-texedit-code-status[data-kind="info"] .dsh-texedit-code-message {
  color: var(--dsw-alias-brand-primary);
}

.dsh-texedit-code-cursor {
  flex: none;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font: 10px/1.4 Consolas, 'SFMono-Regular', monospace;
  white-space: nowrap;
}

.dsh-texedit-code-log {
  max-height: 118px;
  margin: 0;
  padding: 6px 8px 8px;
  overflow: auto;
  border-top: 1px solid var(--dsh-texedit-divider);
  color: var(--dsw-alias-label-secondary);
  font: 10px/1.45 Consolas, 'SFMono-Regular', monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* Only the live backdrop is refracted, never the controls or text. */
@supports (backdrop-filter: blur(1px)) {
  @media not all and (prefers-reduced-transparency: reduce) {
    :root[data-dsh-texedit-glass] .dsh-texview-root {
      --dsh-texedit-glass-opacity: .48;
      --dsh-texedit-glass-tint: oklch(from var(--dsh-src-bg,
        var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base))) l 0 0);
      /* Diffuse the scene before refracting it, not the polished reflection. */
      --dsh-texedit-glass-backdrop: blur(11px) saturate(1.28);
    }
    :root[data-dsh-texedit-glass] :is(
      .dsh-texedit-panel-overlay, .dsh-texedit-inline-composer,
      .dsh-texedit-settings-panel, .dsh-texedit-theme-menu,
      .dsh-texedit-card-menu, .dsh-texedit-file-context-menu,
      .dsh-texedit-file-dialog, .dsh-texedit-diff-dialog,
      .dsh-texedit-side-panel[data-tool="help"], .dsh-texview-more-menu
    ) {
      background: color-mix(in srgb, var(--dsh-texedit-glass-tint) calc(100% * var(--dsh-texedit-glass-opacity)), transparent);
      -webkit-backdrop-filter: var(--dsh-texedit-glass-backdrop) var(--dsh-texedit-rim, brightness(1));
      backdrop-filter: var(--dsh-texedit-glass-backdrop) var(--dsh-texedit-rim, brightness(1));
      /* Let the rim texture set the direction of the light. An independent,
         four-color stroke can form seams where adjacent borders meet. */
      border-color: rgb(128 128 128 / 12%);
      box-shadow:
        0 1px 4px rgb(28 28 28 / 4%),
        0 4px 13px -2px rgb(28 28 28 / 5%),
        0 10px 28px -5px rgb(28 28 28 / 6%),
        0 18px 48px -10px rgb(28 28 28 / 8%);
    }
    /* After mount, the rim supplies the only visible stroke. Keep the CSS
       border width for layout, but do not draw a second arc on top of it. */
    :root[data-dsh-texedit-glass] .dsh-texview-root [data-texedit-rim-ready] {
      background-color: transparent;
      border-color: transparent;
    }
    /* Liquid glass reuses the frosted surfaces' radii and geometry, so
       switching the material never changes the shape or size of a panel. */
    :root[data-dsh-texedit-glass] .dsh-texedit-panel-overlay .dsh-texedit-panel-sticky {
      /* Keep the toolbar clear between controls, but stop underlying PDF
         glyphs showing through the icons and disabled action labels. */
      --dsh-texedit-pill-bg: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, var(--dsw-alias-bg-layer-1));
      --dsh-texedit-pill-bg-hover: color-mix(in srgb, var(--dsw-alias-label-primary) 11%, var(--dsw-alias-bg-layer-1));
      --dsh-texedit-pill-bg-active: color-mix(in srgb, var(--dsw-alias-label-primary) 15%, var(--dsw-alias-bg-layer-1));
      background: transparent;
      backdrop-filter: none;
      box-shadow: none;
    }
    :root[data-dsh-texedit-glass] .dsh-texedit-panel-overlay .dsh-texedit-panel-sticky .dsh-texedit-btn-primary:disabled {
      opacity: 1;
      background: color-mix(in srgb, var(--dsh-texedit-accent, var(--dsw-alias-brand-primary)) 35%, var(--dsw-alias-bg-layer-1));
    }
  }
}

.dsh-texedit-glass-note { display: none; }
@media (prefers-reduced-transparency: reduce) {
  .dsh-texedit-glass-note { display: block; color: var(--dsw-alias-label-secondary); }
  .dsh-texedit-panel,
  .dsh-texedit-panel-sticky,
  .dsh-texedit-inline-composer,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-theme-menu,
  .dsh-texedit-card-menu,
  .dsh-texedit-settings-panel,
  .dsh-texedit-side-panel[data-tool="help"],
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texview-more-menu {
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
  }

  .dsh-texedit-panel,
  .dsh-texedit-panel-sticky {
    background-color: var(--dsh-texedit-panel-bg) !important;
  }

  .dsh-texedit-card {
    background-color: var(--dsh-texedit-card-surface, var(--dsh-texedit-panel-bg)) !important;
  }

  .dsh-texedit-card-menu {
    background-color: color-mix(in srgb, var(--dsh-texedit-card-surface) 92%, transparent) !important;
  }

  .dsh-texedit-inline-composer,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-theme-menu,
  .dsh-texedit-settings-panel,
  .dsh-texedit-side-panel[data-tool="help"],
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texview-more-menu {
    background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 92%, transparent) !important;
  }
}

/* Increased Contrast raises the tint opacity so labels keep their contrast
   against busy backgrounds while the edge refraction stays intact. */
@media (prefers-contrast: more) {
  .dsh-texedit-panel {
    background-color: color-mix(in srgb, var(--dsh-texedit-panel-bg) 46%, transparent) !important;
  }

  .dsh-texedit-panel-sticky {
    background-color: color-mix(in srgb, var(--dsh-texedit-panel-bg) 40%, transparent) !important;
  }

  .dsh-texedit-card {
    background-color: var(--dsh-texedit-card-surface, var(--dsh-texedit-panel-bg)) !important;
  }

  .dsh-texedit-card-menu {
    background-color: color-mix(in srgb, var(--dsh-texedit-card-surface) 94%, transparent) !important;
  }

  .dsh-texedit-inline-composer,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-theme-menu,
  .dsh-texedit-settings-panel,
  .dsh-texedit-side-panel[data-tool="help"],
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texview-more-menu {
    background-color: color-mix(in srgb, var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950)) 46%, transparent) !important;
  }
}

@property --dsh-texedit-scroll-thumb-color {
  syntax: '<color>';
  inherits: true;
  initial-value: rgba(0, 0, 0, 0);
}

/* Plugin scrollbars stay out of the way while reading. scrollVisibility.js
   updates this custom thumb colour every frame; do NOT set the standard
   scrollbar-color here, because doing so makes Chromium ignore the custom
   ::-webkit-scrollbar width and fall back to the ~15px system rail. */
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texview-more-menu
)::-webkit-scrollbar-thumb,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texview-more-menu
) *::-webkit-scrollbar-thumb {
  background-color: transparent;
}

:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texview-more-menu
)::-webkit-scrollbar-track,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texview-more-menu
) *::-webkit-scrollbar-track {
  background: transparent;
}

/* Every plugin scrollbar (except the PDF rail, which pins its own 12px) is a
   uniform 7px. The explicit widths above are redundant but kept for clarity. */
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
),
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
) * {
  --dsh-scrollbar-width: 7px;
}

:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
)::-webkit-scrollbar,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
) *::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}

/* The source and PDF rails are 12px. Apart from their width they use the same
   auto-hide treatment as the annotation panel: transparent track, the same
   theme thumb colour, and the shared hover/scroll reveal rules. */
:is(
  .dsh-texedit-code-input,
  .dsh-texedit-code-cm .cm-scroller,
  .dsh-texedit-code-status
) {
  --dsh-scrollbar-width: 12px;
  --dsh-scrollbar-thumb: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
}

:is(
  .dsh-texedit-code-input,
  .dsh-texedit-code-cm .cm-scroller,
  .dsh-texedit-code-status
)::-webkit-scrollbar {
  width: 12px;
  height: 12px;
}

:is(
  .dsh-texedit-code-input,
  .dsh-texedit-code-cm .cm-scroller,
  .dsh-texedit-code-status,
  [data-tex-preview] [data-document-zoom-scrollport],
  [data-textpreview-body]:has([data-tex-preview])
)::-webkit-scrollbar-track {
  margin-block: 4px;
  background: transparent;
}

:is(
  .dsh-texedit-code-input,
  .dsh-texedit-code-cm .cm-scroller,
  .dsh-texedit-code-status,
  [data-tex-preview] [data-document-zoom-scrollport],
  [data-textpreview-body]:has([data-tex-preview])
)::-webkit-scrollbar-thumb {
  background-color: var(--dsh-texedit-scroll-thumb-color, transparent);
}

/* The fade colour belongs to one scroll container. Nested rails (for example
   the annotation cards inside the panel) reset it locally so an outer rail's
   reveal never lights them up at the same time. The active element's inline
   colour still wins over this reset. */
:is(
  .dsh-texedit-scroll-fade .dsh-texedit-scroll-body,
  .dsh-texedit-code-input,
  .dsh-texedit-code-cm .cm-scroller,
  .dsh-texedit-code-status,
  [data-tex-preview] [data-document-zoom-scrollport],
  [data-textpreview-body]:has([data-tex-preview])
) {
  --dsh-texedit-scroll-thumb-color: transparent;
}

[data-dsh-scroll-managed] {
  --dsh-texedit-scroll-thumb-color: rgba(0, 0, 0, 0);
}

[data-dsh-scroll-managed]::-webkit-scrollbar-thumb {
  background-color: var(--dsh-texedit-scroll-thumb-color);
}

[data-dsh-scroll-active="true"] {
  --dsh-texedit-scroll-thumb-color: var(--dsh-scrollbar-thumb, color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent));
}

/* Scrollbar interaction stays visually neutral: moving or dragging the thumb
   must not light it up or swap its colour. */
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-panel-overlay,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
)::-webkit-scrollbar-thumb:hover,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-panel-overlay,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
)::-webkit-scrollbar-thumb:active,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-panel-overlay,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
) *::-webkit-scrollbar-thumb:hover,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-panel-overlay,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
) *::-webkit-scrollbar-thumb:active {
  background-color: var(--dsh-texedit-scroll-thumb-color, transparent) !important;
  background-image: none !important;
  border-color: transparent !important;
}

/* Keep native resizing functional but hide Chromium's diagonal resize grip
   ornaments on every panel and text area inside the plugin. */
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-panel-overlay,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
)::-webkit-resizer,
:is(
  .dsh-texview-root,
  .dsh-texedit-code,
  .dsh-texedit-panel-overlay,
  .dsh-texedit-settings-panel,
  .dsh-texedit-theme-menu,
  .dsh-texedit-file-context-menu,
  .dsh-texedit-file-dialog,
  .dsh-texedit-diff-dialog,
  .dsh-texedit-inline-composer,
  .dsh-texedit-side-panel,
  .dsh-texview-more-menu
) *::-webkit-resizer {
  display: none;
  background: transparent;
}

`
