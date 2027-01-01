export const TOOLTIP_CSS = `
.dsh-texedit-tooltip {
  position: fixed;
  inset: auto;
  z-index: 2147483647;
  box-sizing: border-box;
  width: max-content;
  max-width: min(290px, calc(100vw - 16px));
  margin: 0;
  padding: 5px 9px;
  overflow: visible;
  border: 0;
  border-radius: 7px;
  color: var(--tex-tip-bg, var(--dsw-alias-bg-layer-1));
  background: color-mix(in srgb, var(--tex-tip-ink, var(--dsw-alias-label-primary)) 92%, transparent);
  box-shadow: 0 6px 18px rgb(0 0 0 / 24%);
  font: var(--dsw-font-xs-13, 400 13px/1.4 var(--dsw-font, system-ui, sans-serif));
  white-space: pre-line;
  overflow-wrap: anywhere;
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, -100%) translateY(4px);
}
.dsh-texedit-tooltip[data-below] { transform: translateX(-50%) translateY(-4px); }
.dsh-texedit-tooltip.is-visible {
  opacity: 1;
  transform: translate(-50%, -100%);
  transition: opacity .12s ease, transform .16s cubic-bezier(.2,.8,.25,1);
}
.dsh-texedit-tooltip.is-visible[data-below] { transform: translateX(-50%); }
@media (max-height: 420px) {
  .dsh-texedit-tooltip { padding: 4px 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-texedit-tooltip.is-visible { transition: none; }
}
`

const trigger = '[data-texedit-tip]'
const clamp = (value, low, high) => Math.min(Math.max(value, low), high)
const closest = node => node instanceof Element ? node.closest(trigger) : null

export function installTooltips() {
  const tip = document.createElement('div')
  tip.id = 'dsh-texedit-tooltip'
  tip.className = 'dsh-texedit-tooltip'
  tip.setAttribute('role', 'tooltip')
  const text = document.createElement('span')
  tip.append(text)
  const topLayer = typeof tip.showPopover === 'function'
  if (topLayer) tip.setAttribute('popover', 'manual')
  tip.hidden = true
  document.body.append(tip)

  const events = new AbortController()
  const observer = new MutationObserver(() => {
    if (!anchor?.isConnected || anchor.getAttribute('data-texedit-tip') !== text.textContent) hide()
  })
  let anchor = null
  let described = null
  let timer = 0
  let frame = 0

  function hide() {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    observer.disconnect()
    anchor = null
    if (described) {
      const ids = (described.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(id => id && id !== tip.id)
      if (ids.length) described.setAttribute('aria-describedby', ids.join(' '))
      else described.removeAttribute('aria-describedby')
      described = null
    }
    if (topLayer && tip.matches(':popover-open')) tip.hidePopover()
    tip.hidden = true
    tip.classList.remove('is-visible')
  }

  function show(el, focused) {
    const value = el.getAttribute('data-texedit-tip')
    const rect = el.getBoundingClientRect()
    if (!el.isConnected || !value?.trim() || !rect.width || !rect.height) return
    const style = getComputedStyle(el)
    tip.style.setProperty('--tex-tip-ink', style.getPropertyValue('--dsw-alias-label-primary'))
    tip.style.setProperty('--tex-tip-bg', style.getPropertyValue('--dsw-alias-bg-layer-1'))
    text.textContent = value
    tip.hidden = false
    if (topLayer) tip.showPopover()
    const half = tip.offsetWidth / 2
    const middle = rect.left + rect.width / 2
    const left = clamp(middle, 8 + half, innerWidth - 8 - half)
    const below = rect.top - 8 - tip.offsetHeight < 8 && innerHeight - rect.bottom > rect.top
    tip.toggleAttribute('data-below', below)
    tip.style.left = `${left}px`
    tip.style.top = `${below ? rect.bottom + 8 : rect.top - 8}px`
    if (focused && focused === document.activeElement && value !== focused.getAttribute('aria-label')) {
      const ids = (focused.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
      focused.setAttribute('aria-describedby', [...new Set([...ids, tip.id])].join(' '))
      described = focused
    }
    // Close immediately if React removes the trigger or changes its hint.
    for (let node = el; node; node = node.parentElement) {
      observer.observe(node, node === el
        ? { attributes: true, attributeFilter: ['data-texedit-tip'] }
        : { childList: true })
      if (node === document.body) break
    }
    tip.getBoundingClientRect()
    frame = requestAnimationFrame(() => tip.classList.add('is-visible'))
  }

  function schedule(el, focused = null) {
    hide()
    if (!el) return
    anchor = el
    if (focused) show(el, focused)
    else timer = setTimeout(() => show(el, null), 400)
  }

  const listen = (el, name, handler) => el.addEventListener(name, handler, { capture: true, signal: events.signal })
  listen(document, 'pointerover', event => {
    if (event.pointerType === 'touch') return
    const el = closest(event.target)
    if (el && el !== closest(event.relatedTarget) && el !== anchor) schedule(el)
  })
  listen(document, 'pointerout', event => {
    if (event.pointerType !== 'touch' && anchor && closest(event.target) === anchor && closest(event.relatedTarget) !== anchor) hide()
  })
  listen(document, 'focusin', event => {
    if (event.target instanceof Element && event.target.matches(':focus-visible')) schedule(closest(event.target), event.target)
  })
  listen(document, 'focusout', hide)
  listen(document, 'pointerdown', hide)
  listen(document, 'scroll', hide)
  listen(window, 'resize', hide)
  listen(window, 'blur', hide)
  listen(document, 'keydown', event => { if (event.key === 'Escape') hide() })
  return () => { events.abort(); hide(); tip.remove() }
}
