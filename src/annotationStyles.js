/**
 * Text-layer styles follow PDF.js's viewer sheet (the canvas and selectable
 * text share one geometry). Annotation marks are pointer-transparent except
 * while a region is being dragged, so native text selection stays available.
 */
export const ANNOTATION_CSS = `
.dsh-texedit-selection-action {
  position: fixed;
  z-index: 80;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 30px;
  padding: 0 10px;
  box-sizing: border-box;
  border: 0.5px solid transparent;
  border-radius: 999px;
  appearance: none;
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-inverted);
  box-shadow: 0 4px 14px color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, transparent);
  font: inherit;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transform: translate(-50%, 0);
}

.dsh-texedit-selection-action:hover {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 92%, #000);
}

.dsh-texedit-selection-action:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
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
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 17%, transparent);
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
  width: 15px;
  height: 15px;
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
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  font-size: 10px;
  font-weight: 600;
  line-height: 14px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.dsh-texedit-panel {
  flex: 0 0 312px;
  max-width: 44%;
  min-width: 230px;
  box-sizing: border-box;
  overflow: auto;
  padding: 0 8px 18px;
  border-right: 0.5px solid var(--dsw-alias-border-l1);
  /* Match the plugin background (the host page base). When a glass theme
     makes that base transparent, keep the panel opaque with the solid
     document-preview surface underneath instead of showing the PDF. */
  --dsh-texedit-panel-bg: var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950));
  --dsh-texedit-panel-bg-image: linear-gradient(var(--dsw-alias-bg-base), var(--dsw-alias-bg-base));
  background-color: var(--dsh-texedit-panel-bg);
  background-image: var(--dsh-texedit-panel-bg-image);
  --dsh-scrollbar-width: 8px;
  --dsh-scrollbar-thumb: var(--dsw-alias-border-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-label-secondary);
  --dsh-scrollbar-thumb-border: 2px;
  --dsh-scrollbar-track-margin: 4px;
  font-size: 13px;
  line-height: 1.5;
}

.dsh-texedit-panel-sticky {
  position: sticky;
  top: 0;
  z-index: 5;
  margin: 0 -8px;
  padding: 8px 8px 0;
  background-color: var(--dsh-texedit-panel-bg);
  background-image: var(--dsh-texedit-panel-bg-image);
}

.dsh-texedit-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 4px 8px;
}

/* An explicit source palette also colors the annotation panel and its review
   surfaces, so they match the source pane instead of the host page theme. */
.dsh-texedit-panel[data-source-theme]:not([data-source-theme="default"]) {
  --dsw-alias-bg-base: var(--dsh-src-bg);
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
  background-color: var(--dsh-texedit-panel-bg);
  background-image: var(--dsh-texedit-panel-bg-image);
  color: var(--dsh-src-fg);
}

.dsh-texedit-panel[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-diff-dialog {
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
  padding: 2px 5px;
  border: 0;
  border-radius: 4px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dsh-texedit-resolved-toggle:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-resolved-toggle:focus-visible {
  outline: 2px solid #3b82f6;
  outline-offset: 1px;
}

.dsh-texedit-panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0 2px 8px;
  padding-bottom: 8px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-texedit-btn {
  box-sizing: border-box;
  min-height: 26px;
  padding: 3px 8px;
  border: 0.5px solid transparent;
  border-radius: 6px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  line-height: 1.4;
  cursor: pointer;
}

.dsh-texedit-fill-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  margin-right: 4px;
}

.dsh-texedit-fill-count {
  position: absolute;
  top: -7px;
  right: -7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  box-sizing: border-box;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent);
  border-radius: 999px;
  /* The counter sits on the primary button; paint the same brand tint over
     the same panel surface so it reads as part of the button. */
  background-color: var(--dsh-texedit-panel-bg);
  background-image:
    linear-gradient(
      color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent),
      color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent)
    ),
    linear-gradient(var(--dsw-alias-bg-base), var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.dsh-texedit-btn:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.dsh-texedit-btn:focus-visible,
.dsh-texedit-card textarea:focus-visible,
.dsh-texedit-card-title:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-btn-primary {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-btn-primary:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 44%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-btn-small {
  min-height: 22px;
  padding: 2px 6px;
  font-size: 12.5px;
}

.dsh-texedit-empty {
  margin: 0;
  padding: 12px 6px;
  color: var(--dsw-alias-label-secondary);
  line-height: 1.65;
}

.dsh-texedit-card {
  margin: 0 0 8px;
  padding: 8px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
}

.dsh-texedit-card[data-active="true"] {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}

.dsh-texedit-card[data-status="resolved"] {
  opacity: 0.7;
}

.dsh-texedit-status-switch {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-base);
}

.dsh-texedit-status-choice {
  height: 22px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 22px;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.dsh-texedit-status-choice:hover {
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-status-choice[aria-pressed="true"] {
  background: color-mix(in srgb, #3b82f6 13%, transparent);
  color: color-mix(in srgb, #2563eb 76%, var(--dsw-alias-label-primary));
  font-weight: 600;
  cursor: default;
}

.dsh-texedit-status-choice:focus-visible {
  outline: 2px solid #3b82f6;
  outline-offset: 1px;
}

.dsh-texedit-ai-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  box-sizing: border-box;
  height: 26px;
  padding: 0 8px;
  border: 0.5px solid transparent;
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
  cursor: default;
}

.dsh-texedit-ai-status::before {
  content: '';
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.dsh-texedit-ai-status[data-status="working"] {
  border-color: color-mix(in srgb, #3b82f6 30%, transparent);
  background: color-mix(in srgb, #3b82f6 9%, transparent);
  color: color-mix(in srgb, #2563eb 80%, var(--dsw-alias-label-primary));
}

.dsh-texedit-ai-status[data-status="review"] {
  border-color: color-mix(in srgb, #16a34a 30%, transparent);
  background: color-mix(in srgb, #16a34a 9%, transparent);
  color: color-mix(in srgb, #15803d 82%, var(--dsw-alias-label-primary));
}

.dsh-texedit-source-content,
.dsh-texedit-annotation-comment,
.dsh-texedit-agent-reply,
.dsh-texedit-agent-changes {
  margin: 6px 0;
  padding: 7px 9px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-left-width: 2px;
  border-radius: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.dsh-texedit-source-content {
  border-left-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 45%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 4%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-annotation-comment {
  border-left-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 72%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 6%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-agent-reply {
  border-left-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 68%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 6%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-agent-changes {
  border-left-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 68%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 6%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-review-note {
  border-left-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 68%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 5%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-annotation-comment > div:last-child,
.dsh-texedit-agent-reply > div:last-child {
  white-space: pre-wrap;
}

.dsh-texedit-agent-label {
  margin-bottom: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 600;
}

.dsh-texedit-source-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.dsh-texedit-source-head > .dsh-texedit-agent-label {
  flex: none;
  margin-bottom: 0;
  color: color-mix(in srgb, var(--dsw-alias-label-secondary) 82%, var(--dsw-alias-label-primary));
}

.dsh-texedit-annotation-comment > .dsh-texedit-agent-label,
.dsh-texedit-review-note > .dsh-texedit-agent-label {
  color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 70%, var(--dsw-alias-label-primary));
}

.dsh-texedit-agent-reply:not(.dsh-texedit-review-note) > .dsh-texedit-agent-label {
  color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 80%, var(--dsw-alias-label-primary));
}

.dsh-texedit-agent-changes > .dsh-texedit-agent-label {
  color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 80%, var(--dsw-alias-label-primary));
}

.dsh-texedit-agent-changes code {
  font: 12.5px/1.45 Consolas, 'SFMono-Regular', monospace;
}

.dsh-texedit-review {
  margin: 8px 0;
  padding: 8px 9px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background-color: var(--dsw-alias-bg-document-preview, var(--dsw-static-neutral-bluish-950));
  background-image: linear-gradient(var(--dsw-alias-bg-base), var(--dsw-alias-bg-base));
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
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--we-panel-color, var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base)));
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.3);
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
  border-radius: 6px;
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

.dsh-texedit-review-title {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
}

.dsh-texedit-review .dsh-texedit-review-toggle {
  padding: 3px 9px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font-size: 13px;
  line-height: 1.35;
}

.dsh-texedit-review .dsh-texedit-review-toggle:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent);
  color: var(--dsw-alias-brand-primary);
}

.dsh-texedit-review-details {
  margin-top: 8px;
}

.dsh-texedit-review-summary {
  padding: 8px 9px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 6px;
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
  border-radius: 6px;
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
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent) transparent;
}

.dsh-texedit-diff::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.dsh-texedit-diff::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.dsh-texedit-diff::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent);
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
  color: var(--dsw-alias-brand-primary);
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
  border-radius: 5px;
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
  gap: 4px;
  margin-bottom: 4px;
}

.dsh-texedit-ai-select {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 0 1px 0 2px;
  accent-color: #3b82f6;
  cursor: pointer;
}

.dsh-texedit-ai-select:focus-visible {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}

.dsh-texedit-card-title {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 2px 3px;
  border: 0;
  border-radius: 5px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.dsh-texedit-card-title:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  box-sizing: border-box;
  border-radius: 999px;
  appearance: none;
  background: color-mix(in srgb, #3b82f6 18%, var(--dsw-alias-bg-base));
  color: color-mix(in srgb, #2563eb 80%, var(--dsw-alias-label-primary));
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.dsh-texedit-card[data-kind="text"] .dsh-texedit-badge {
  background: var(--dsw-alias-state-warn-primary);
  color: var(--dsw-alias-label-primary-inverted);
}

.dsh-texedit-where {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-quote {
  margin: 2px 0 6px;
  padding: 4px 7px;
  border-left: 2px solid var(--dsw-alias-state-warn-primary);
  border-radius: 0 4px 4px 0;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-texedit-source-content > .dsh-texedit-quote {
  margin: 6px 0 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.6;
}

.dsh-texedit-comment {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 64px;
  max-height: 260px;
  resize: vertical;
  padding: 6px 7px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  outline: none;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.55;
}

.dsh-texedit-comment::placeholder {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.72;
}

.dsh-texedit-comment:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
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
  margin: 4px 2px 8px;
  padding: 5px 8px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.5;
}

.dsh-texedit-warning {
  margin: 4px 2px 8px;
  padding: 6px 8px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 12.5px;
  line-height: 1.5;
}

.dsh-texedit-mark {
  position: absolute;
  z-index: 3;
  box-sizing: border-box;
  border-radius: 9px;
  pointer-events: none;
}

.dsh-texedit-mark-text {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 27%, transparent);
  box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--dsw-alias-state-warn-primary) 70%, transparent);
}

.dsh-texedit-mark-text[data-active="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, transparent);
}

.dsh-texedit-mark-text[data-draft="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, transparent);
  outline: 1px dashed var(--dsw-alias-state-warn-primary);
  outline-offset: 1px;
}

.dsh-texedit-mark-region {
  border: 1.5px solid var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}

.dsh-texedit-mark-region[data-active="true"] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 19%, transparent);
}

.dsh-texedit-mark-region[data-draft="true"] {
  border-style: dashed;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
}

.dsh-texedit-pin {
  position: absolute;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border: 1.5px solid var(--dsw-alias-bg-base);
  border-radius: 999px;
  background: color-mix(in srgb, #3b82f6 18%, var(--dsw-alias-bg-base));
  color: color-mix(in srgb, #2563eb 80%, var(--dsw-alias-label-primary));
  font: 600 10px/1 var(--dsh-font, sans-serif);
  font-variant-numeric: tabular-nums;
  transform: translate(-45%, -55%);
  cursor: pointer;
  pointer-events: auto;
  transition: box-shadow 120ms ease;
}

.dsh-texedit-pin:hover,
.dsh-texedit-pin[data-active="true"] {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
}

.dsh-texedit-pin:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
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

.dsh-texedit-mark-text + .dsh-texedit-pin {
  background: var(--dsw-alias-state-warn-primary);
  color: var(--dsw-alias-label-primary-inverted);
}

.dsh-texedit-panel-overlay {
  position: absolute;
  z-index: 18;
  top: 8px;
  left: 8px;
  max-height: calc(100% - 16px);
  width: 318px;
  min-width: 240px;
  min-height: 180px;
  height: auto;
  resize: both;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  box-shadow: 0 8px 28px color-mix(in srgb, var(--dsw-alias-label-primary) 19%, transparent);
  max-width: calc(100% - 16px);
  transition: opacity 140ms ease;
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

.dsh-texedit-source-ref {
  margin: 4px 2px 5px;
  padding: 4px 7px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent);
  color: var(--dsw-alias-brand-primary);
  font: 12.5px/1.5 Consolas, 'SFMono-Regular', monospace;
  overflow-wrap: anywhere;
}

.dsh-texedit-source-head > .dsh-texedit-source-ref {
  display: inline-flex;
  align-items: center;
  flex: 0 1 auto;
  width: fit-content;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}

.dsh-texedit-source-ref[data-state="locating"] {
  opacity: 0.72;
}

.dsh-texedit-source-ref[data-state="unmapped"] {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
  color: var(--dsw-alias-label-secondary);
}

.dsh-texedit-source-pulse {
  position: absolute;
  z-index: 7;
  box-sizing: border-box;
  border: 2px solid #3b82f6;
  border-radius: 4px;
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
  border-left: 0.5px solid var(--dsw-alias-border-l1);
  border-right: 0.5px solid var(--dsw-alias-border-l1);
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
  border-radius: 3px;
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
   background. Keep control surfaces opaque; do not remap the whole pane. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) {
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-label-tertiary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
  color: var(--dsh-src-fg);
}

.dsh-texedit-code-tabbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  min-height: 38px;
  padding: 4px 6px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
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
  min-height: 28px;
  padding: 3px 9px;
  border-radius: 6px;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.25;
  white-space: nowrap;
}

.dsh-texedit-code-tab-actions .dsh-texedit-compile-btn {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  color: var(--dsh-src-fg);
  font-weight: 600;
}

.dsh-texedit-code-tab-actions .dsh-texedit-compile-btn:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
  color: var(--dsh-src-fg);
}

.dsh-texedit-theme-select {
  flex: none;
  height: 28px;
  max-width: 158px;
  padding: 0 6px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  outline: none;
  background: var(--dsw-alias-bg-layer-1);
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

.dsh-texedit-settings-panel {
  position: absolute;
  z-index: 30;
  top: 6px;
  left: 44px;
  box-sizing: border-box;
  width: 304px;
  max-width: calc(100% - 51px);
  max-height: calc(100% - 12px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 6px 12px 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  /* Floating settings stay opaque. Wallpaper Engine's solid theme panel color
     is used while its glass token mapping is active. */
  background: var(--we-panel-color, var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base)));
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 5px 18px rgba(0, 0, 0, 0.16);
  font-size: var(--dsh-texedit-control-font-size);
}

/* The settings popover matches the selected source palette, but this remap
   is scoped to the popover and does not restyle the rest of the source pane. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-settings-panel {
  --dsw-alias-bg-base: var(--dsh-src-bg);
  --dsw-alias-bg-layer-1: var(--dsh-src-bg);
  --dsw-alias-bg-layer-2: var(--dsh-src-gutter-bg);
  --dsw-alias-label-primary: var(--dsh-src-fg);
  --dsw-alias-label-secondary: var(--dsh-src-muted);
  --dsw-alias-border-l1: var(--dsh-src-border);
  --dsw-alias-border-l2: var(--dsh-src-border);
  --dsw-alias-brand-primary: var(--dsh-src-accent);
  --dsh-texedit-control-bg: var(--dsh-src-bg);
  background: var(--dsh-src-bg);
}

/* Wallpaper Engine also rewrites the dialog's background tokens, which made
   native selects dark while their text followed the light tex-edit palette.
   Keep the explicit-theme controls on the same solid palette. */
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-settings-panel .dsh-texedit-theme-select {
  background-color: var(--dsh-src-bg) !important;
  color: var(--dsh-src-fg) !important;
}

.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-settings-panel .dsh-texedit-theme-select option {
  background-color: var(--dsh-src-gutter-bg);
  color: var(--dsh-src-fg);
}

.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-settings-panel .dsh-texedit-theme-select option:checked {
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
  border-radius: 3px;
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
.dsh-texedit-settings-input:disabled {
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
  border-top: 0.5px dashed var(--dsw-alias-border-l1);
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
  width: 36px;
  height: 20px;
  margin: 0;
  border: 0;
  border-radius: 999px;
  appearance: none;
  outline: none;
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 38%,
    var(--dsh-texedit-control-bg, #ffffff));
  cursor: pointer;
  transition: background 120ms ease;
}

.dsh-texedit-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: transform 120ms ease;
}

.dsh-texedit-switch:checked {
  background: var(--dsw-alias-brand-primary);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, #000000 12%, transparent);
}

.dsh-texedit-switch:checked::after {
  transform: translateX(16px);
}

.dsh-texedit-switch:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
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
  width: 29px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: Consolas, 'SFMono-Regular', monospace;
  font-size: var(--dsh-texedit-control-font-size);
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
}

.dsh-texedit-font-btn:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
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
  border-right: 0.5px solid var(--dsw-alias-border-l1);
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
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}

.dsh-texedit-rail-btn:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-rail-btn[aria-pressed="true"],
.dsh-texedit-rail-btn[aria-expanded="true"] {
  background: color-mix(in srgb, #3b82f6 14%, transparent);
  color: color-mix(in srgb, #2563eb 76%, var(--dsw-alias-label-primary));
}

.dsh-texedit-rail-btn:focus-visible {
  outline: 2px solid #3b82f6;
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
  border-right: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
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
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}

.dsh-texedit-side-close:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-side-close:focus-visible {
  outline: 2px solid #3b82f6;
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
  scrollbar-width: thin;
}

.dsh-texedit-search-panel {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 2px;
}

.dsh-texedit-search-scope {
  display: flex;
  gap: 1px;
  padding: 2px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-base);
}

.dsh-texedit-scope-btn {
  flex: 1 1 0;
  height: 22px;
  padding: 0 6px;
  border: 0;
  border-radius: 999px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
}

.dsh-texedit-scope-btn:hover {
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-scope-btn[aria-pressed="true"] {
  background: color-mix(in srgb, #3b82f6 13%, transparent);
  color: color-mix(in srgb, #2563eb 76%, var(--dsw-alias-label-primary));
  font-weight: 600;
  cursor: default;
}

.dsh-texedit-scope-btn:focus-visible {
  outline: 2px solid #3b82f6;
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
  height: 27px;
  padding: 3px 7px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  outline: none;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
}

.dsh-texedit-side-input:focus {
  border-color: #3b82f6;
  box-shadow: 0 0 0 2px color-mix(in srgb, #3b82f6 18%, transparent);
}

.dsh-texedit-side-input::placeholder {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.7;
}

.dsh-texedit-search-step {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 25px;
  height: 27px;
  padding: 0;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  appearance: none;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dsh-texedit-search-step:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-search-step:disabled {
  opacity: 0.35;
  cursor: default;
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
  border-radius: 3.5px;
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
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  white-space: nowrap;
}

.dsh-texedit-search-actions {
  display: flex;
  justify-content: flex-end;
  gap: 5px;
}

.dsh-texedit-search-results {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 2px;
  padding-top: 6px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-texedit-search-result {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  box-sizing: border-box;
  padding: 5px 6px;
  border: 0.5px solid transparent;
  border-radius: 5px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.dsh-texedit-search-result:hover {
  background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l1);
}

.dsh-texedit-search-result[data-active="true"] {
  background: color-mix(in srgb, #3b82f6 11%, transparent);
  border-color: color-mix(in srgb, #3b82f6 30%, transparent);
}

.dsh-texedit-search-result-file {
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
  font: 10px/1.4 Consolas, 'SFMono-Regular', monospace;
}

.dsh-texedit-search-result-line {
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-search-empty,
.dsh-texedit-search-error {
  padding: 3px 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.5;
}

.dsh-texedit-search-error {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-side-action {
  height: 26px;
  padding: 0 9px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  appearance: none;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
}

.dsh-texedit-side-action:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-side-action:last-child {
  border-color: color-mix(in srgb, #3b82f6 32%, transparent);
  background: color-mix(in srgb, #3b82f6 12%, transparent);
  color: color-mix(in srgb, #2563eb 76%, var(--dsw-alias-label-primary));
}

.dsh-texedit-side-action:disabled {
  opacity: 0.4;
  cursor: default;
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
  border-radius: 5px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: 10px/1.5 Consolas, 'SFMono-Regular', monospace;
  white-space: nowrap;
}

.dsh-texedit-help-note {
  margin-bottom: 0 !important;
  padding-top: 8px;
  border-top: 0.5px dashed var(--dsw-alias-border-l1);
}

.dsh-texedit-filetree-row {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  box-sizing: border-box;
  padding: 3px 4px;
  border: 0;
  border-radius: 4px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 11px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
}

.dsh-texedit-filetree-row:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-filetree-row[data-folder="true"] {
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-filetree-row[data-active="true"] {
  background: color-mix(in srgb, #3b82f6 13%, transparent);
  color: color-mix(in srgb, #2563eb 76%, var(--dsw-alias-label-primary));
  font-weight: 600;
}

.dsh-texedit-filetree-row:focus-visible {
  outline: 2px solid #3b82f6;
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
  border-radius: 3px;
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
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 6px 22px color-mix(in srgb, #000000 24%, transparent);
}

.dsh-texedit-file-context-menu button {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 28px;
  box-sizing: border-box;
  padding: 5px 8px;
  border: 0;
  border-radius: 5px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 1.4;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

.dsh-texedit-file-context-menu button:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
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
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: color-mix(in srgb, #000000 30%, transparent);
}

.dsh-texedit-file-dialog {
  width: min(360px, 100%);
  box-sizing: border-box;
  padding: 14px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 10px 30px color-mix(in srgb, #000000 26%, transparent);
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
  max-width: 220px;
}

.dsh-texedit-code-tab-wrap .dsh-texedit-code-tab {
  max-width: 220px;
  padding-right: 22px;
}

.dsh-texedit-code-tab-wrap[data-closable="false"] .dsh-texedit-code-tab {
  padding-right: 8px;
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
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  transform: translateY(-50%);
  cursor: pointer;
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
  outline: 2px solid #3b82f6;
  outline-offset: 1px;
}

.dsh-texedit-code-tab {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 190px;
  overflow: hidden;
  box-sizing: border-box;
  padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 5px;
  appearance: none;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-family: Consolas, 'SFMono-Regular', monospace;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.45;
  white-space: nowrap;
  cursor: pointer;
}

.dsh-texedit-code-tab-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-texedit-code-tab:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-code-tab[aria-selected="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 17%, transparent);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

.dsh-texedit-code-tab-dirty {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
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
  border-radius: 5px;
  background: var(--dsw-alias-bg-base);
  font: 10px/1.45 Consolas, 'SFMono-Regular', monospace;
  white-space: pre;
  tab-size: 2;
}

.dsh-texedit-status-action {
  flex: none;
  padding: 1px 5px;
  border: 0;
  border-radius: 4px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}

.dsh-texedit-status-action:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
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
  border-right: 0.5px solid var(--dsh-src-border);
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
  --dsh-scrollbar-thumb: color-mix(in srgb, var(--dsh-src-fg) 24%, transparent);
  --dsh-scrollbar-thumb-hover: var(--dsh-src-fg);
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
  border-radius: 8px;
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
  border-radius: 5px;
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
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-code-main,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-code-edit,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-code-cm,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-code-cm .cm-editor,
.dsh-texedit-code[data-source-theme]:not([data-source-theme="default"]) .dsh-texedit-code-cm .cm-scroller {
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
  border-right: 1px solid var(--dsh-src-border);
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

.dsh-texedit-code-cm .cm-editor .cm-vim-panel {
  border-top: 1px solid var(--dsh-src-border);
  background: var(--dsh-src-gutter-bg) !important;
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
  border-top: 0.5px solid var(--dsw-alias-border-l1);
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
  border-top: 0.5px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  font: 10px/1.45 Consolas, 'SFMono-Regular', monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
`
