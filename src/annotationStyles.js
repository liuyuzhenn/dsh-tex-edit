/**
 * Text-layer styles follow PDF.js's viewer sheet (the canvas and selectable
 * text share one geometry). Annotation marks are pointer-transparent except
 * while a region is being dragged, so native text selection stays available.
 */
export const ANNOTATION_CSS = `
.dsh-texview-text {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: clip;
  line-height: 1;
  text-align: initial;
  text-size-adjust: none;
  forced-color-adjust: none;
  transform-origin: 0 0;
  caret-color: CanvasText;
}

.dsh-texview-text .textLayer {
  position: absolute;
  inset: 0;
  overflow: clip;
  line-height: 1;
  text-align: initial;
  transform-origin: 0 0;
  --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
  --min-font-size-inv: calc(1 / var(--min-font-size));
}

.dsh-texview-text .textLayer[data-main-rotation="90"] {
  transform: rotate(90deg) translateY(-100%);
}

.dsh-texview-text .textLayer[data-main-rotation="180"] {
  transform: rotate(180deg) translate(-100%, -100%);
}

.dsh-texview-text .textLayer[data-main-rotation="270"] {
  transform: rotate(270deg) translateX(-100%);
}

.dsh-texview-text .textLayer :is(span, br) {
  position: absolute;
  color: transparent;
  white-space: pre;
  cursor: text;
  transform-origin: 0 0;
  user-select: text;
}

.dsh-texview-text .textLayer > :not(.markedContent),
.dsh-texview-text .textLayer .markedContent span:not(.markedContent) {
  z-index: 1;
  --font-height: 0;
  --scale-x: 1;
  --rotate: 0deg;
  font-size: calc(var(--text-scale-factor) * var(--font-height));
  transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
}

.dsh-texview-text .textLayer .markedContent {
  display: contents;
}

.dsh-texview-text .textLayer ::selection {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent);
  color: transparent;
}

.dsh-texview-text .textLayer br::selection {
  background: transparent;
}

.dsh-texview-text .textLayer .endOfContent {
  display: block;
  position: absolute;
  inset: 100% 0 0;
  z-index: 0;
  cursor: default;
  user-select: none;
}

.dsh-texview-text .textLayer.selecting .endOfContent {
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
  opacity: 0;
  transform: translateY(2px) scale(0.92);
  transform-origin: top right;
  transition: opacity 120ms ease, transform 120ms ease;
  pointer-events: none;
}

.dsh-texedit-tool:hover .dsh-texedit-count,
.dsh-texedit-tool:focus-visible .dsh-texedit-count {
  opacity: 1;
  transform: translateY(0) scale(1);
}

.dsh-texedit-panel {
  flex: 0 0 312px;
  max-width: 44%;
  min-width: 230px;
  box-sizing: border-box;
  overflow: auto;
  padding: 8px 8px 18px;
  border-right: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  --dsh-scrollbar-width: 8px;
  --dsh-scrollbar-thumb: var(--dsw-alias-border-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-label-secondary);
  --dsh-scrollbar-thumb-border: 2px;
  --dsh-scrollbar-track-margin: 4px;
}

.dsh-texedit-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 4px 8px;
}

.dsh-texedit-panel-title {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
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
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-inverted);
}

.dsh-texedit-btn-primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary));
  color: var(--dsw-alias-label-primary-inverted);
}

.dsh-texedit-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-texedit-btn-small {
  min-height: 22px;
  padding: 2px 6px;
  font-size: 12px;
}

.dsh-texedit-empty {
  margin: 0;
  padding: 12px 6px;
  color: var(--dsw-alias-label-secondary);
  line-height: 1.65;
}

.dsh-texedit-hint {
  display: block;
  margin: 4px 1px 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.5;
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

.dsh-texedit-card[data-draft="true"] {
  border-color: var(--dsw-alias-state-warn-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 6%, var(--dsw-alias-bg-layer-1));
}

.dsh-texedit-card-head {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 4px;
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
  font-size: 12px;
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
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  box-sizing: border-box;
  border-radius: 999px;
  appearance: none;
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-inverted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.dsh-texedit-kind {
  flex: none;
  padding: 0 5px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.6;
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
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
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
  font-size: 12px;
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
  justify-content: space-between;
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
  font-size: 12px;
  line-height: 1.5;
}

.dsh-texedit-warning {
  margin: 4px 2px 8px;
  padding: 6px 8px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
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
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-inverted);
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

.dsh-texedit-mark-text + .dsh-texedit-pin {
  background: var(--dsw-alias-state-warn-primary);
}

.dsh-texedit-panel-overlay {
  position: absolute;
  z-index: 18;
  top: 8px;
  right: 8px;
  bottom: 8px;
  width: 318px;
  max-width: min(360px, 48%);
  height: auto;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  box-shadow: 0 8px 28px color-mix(in srgb, var(--dsw-alias-label-primary) 19%, transparent);
}

.dsh-texedit-source-ref {
  margin: 4px 2px 5px;
  padding: 4px 7px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
  color: var(--dsw-alias-brand-primary);
  font: 11px/1.5 Consolas, 'SFMono-Regular', monospace;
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
  border: 2px solid var(--dsw-alias-brand-primary);
  border-radius: 4px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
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
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 230px;
  max-width: 70%;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
}

.dsh-texedit-code-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 7px;
  box-sizing: border-box;
  height: 44px;
  padding: 0 8px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  white-space: nowrap;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.dsh-texedit-code-toolbar::-webkit-scrollbar {
  display: none;
}

.dsh-texedit-code-dirty {
  color: var(--dsw-alias-state-warn-primary);
  font-size: 12px;
}

.dsh-texedit-code-toolbar .dsh-texview-tools-spacer {
  flex: 1 1 auto;
}

.dsh-texedit-code-toolbar .dsh-texedit-btn {
  min-height: 32px;
  padding: 4px 11px;
  border-radius: 6px;
  font-size: var(--dsh-texedit-control-font-size);
  line-height: 1.25;
  white-space: nowrap;
}

.dsh-texedit-code-toolbar .dsh-texedit-compile-btn {
  border-color: color-mix(in srgb, #3b82f6 30%, transparent);
  background: color-mix(in srgb, #3b82f6 12%, transparent);
  color: color-mix(in srgb, #2563eb 74%, var(--dsw-alias-label-primary));
  font-weight: 600;
}

.dsh-texedit-code-toolbar .dsh-texedit-compile-btn:hover:not(:disabled) {
  border-color: color-mix(in srgb, #3b82f6 42%, transparent);
  background: color-mix(in srgb, #3b82f6 19%, transparent);
  color: color-mix(in srgb, #1d4ed8 80%, var(--dsw-alias-label-primary));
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

.dsh-texedit-settings-toggle {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 32px;
  width: 32px;
  padding: 0;
  border: 0.5px solid transparent;
  border-radius: 6px;
  appearance: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
}

.dsh-texedit-settings-icon {
  display: block;
  width: 19px;
  height: 19px;
  pointer-events: none;
}

.dsh-texedit-settings-toggle:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-settings-toggle[aria-expanded="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 17%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-texedit-settings-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}

.dsh-texedit-settings-panel {
  position: absolute;
  z-index: 30;
  top: 42px;
  left: 7px;
  box-sizing: border-box;
  width: 248px;
  padding: 6px 12px 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 5px 18px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
  font-size: var(--dsh-texedit-control-font-size);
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
  background: var(--dsw-alias-border-l2);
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
  background: var(--dsw-alias-bg-base);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent);
  transition: transform 120ms ease;
}

.dsh-texedit-switch:checked {
  background: var(--dsw-alias-brand-primary);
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

.dsh-texedit-code-tabs {
  display: flex;
  flex: none;
  gap: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 5px 6px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  scrollbar-width: thin;
}

.dsh-texedit-code-tab {
  flex: none;
  max-width: 190px;
  overflow: hidden;
  box-sizing: border-box;
  padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 5px;
  appearance: none;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font: 11px/1.45 Consolas, 'SFMono-Regular', monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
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

.dsh-texedit-code-cm .cm-activeLineGutter {
  background: var(--dsh-src-gutter-active-bg);
  color: var(--dsh-src-accent);
  font-weight: 700;
}

.dsh-texedit-code-cm .cm-line.dsh-texedit-cm-sync {
  background: var(--dsh-src-active-bg);
  box-shadow: inset 3px 0 0 var(--dsh-src-accent);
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

.dsh-texedit-code-status[data-kind="ok"] .dsh-texedit-code-message {
  color: var(--dsw-alias-state-success-primary, var(--dsw-alias-label-primary));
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
