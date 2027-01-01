/** Show plugin scrollbars while scrolling or while the pointer is near the rail. */

const MANAGER_KEY = '__dshTexEditScrollVisibility'
const ACTIVE_ATTRIBUTE = 'data-dsh-scroll-active'
const MANAGED_ATTRIBUTE = 'data-dsh-scroll-managed'
const FADE_PROPERTY = '--dsh-texedit-scroll-thumb-color'
const HIDE_DELAY = 1000
const FADE_DURATION = 300
const HOVER_REACH = 6
const PLUGIN_ROOTS = [
  '.dsh-texview-root',
  '.dsh-texedit-code',
  '.dsh-texedit-settings-panel',
  '.dsh-texedit-theme-menu',
  '.dsh-texedit-card-menu',
  '.dsh-texedit-file-context-menu',
  '.dsh-texedit-file-dialog',
  '.dsh-texedit-diff-dialog',
  '.dsh-texview-more-menu',
  '[data-tex-preview]',
  '[data-textpreview-body]:has([data-tex-preview])',
].join(',')

function snapshotInline(element, property) {
  return {
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  }
}

function restoreInline(element, property, snapshot) {
  if (snapshot.value === '') element.style.removeProperty(property)
  else element.style.setProperty(property, snapshot.value, snapshot.priority)
}

function setAlpha(record, alpha) {
  const amount = Math.max(0, Math.min(1, alpha))
  // Drive Chromium's custom scrollbar thumb. Setting standard `scrollbar-color`
  // here would switch Chromium to the wide system scrollbar and ignore widths.
  const color = amount >= 1
    ? record.color
    : `color-mix(in srgb, ${record.color} ${Math.round(amount * 1000) / 10}%, transparent)`
  record.element.style.setProperty(FADE_PROPERTY, color)
}

function isNearScrollbar(element, x, y) {
  const rect = element.getBoundingClientRect()
  const barWidth = element.offsetWidth - element.clientWidth
  const barHeight = element.offsetHeight - element.clientHeight
  if (barWidth > 0) {
    const left = rect.right - barWidth - HOVER_REACH
    if (x >= left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true
  }
  if (barHeight > 0) {
    const top = rect.bottom - barHeight - HOVER_REACH
    if (y >= top && y <= rect.bottom && x >= rect.left && x <= rect.right) return true
  }
  return false
}

function isInPlugin(element) {
  return element.matches(PLUGIN_ROOTS) || element.closest(PLUGIN_ROOTS) !== null
}

export function installScrollVisibility() {
  if (typeof document === 'undefined') return null
  globalThis[MANAGER_KEY]?.destroy()
  const records = new Map()
  let lastPointer = null
  let pointerFrame = 0

  function finish(record) {
    record.frame = 0
    restoreInline(record.element, FADE_PROPERTY, record.originalThumb)
    record.element.removeAttribute(ACTIVE_ATTRIBUTE)
    record.element.removeAttribute(MANAGED_ATTRIBUTE)
    records.delete(record.element)
  }

  function show(record) {
    if (record.timer !== undefined) window.clearTimeout(record.timer)
    if (record.frame !== 0) cancelAnimationFrame(record.frame)
    record.timer = undefined
    record.frame = 0
    record.element.setAttribute(MANAGED_ATTRIBUTE, '')
    record.element.setAttribute(ACTIVE_ATTRIBUTE, 'true')
    setAlpha(record, 1)
  }

  function scheduleHide(record) {
    if (record.hovered) return
    if (record.timer !== undefined) window.clearTimeout(record.timer)
    if (record.frame !== 0) return // already fading
    record.timer = window.setTimeout(() => startFade(record), HIDE_DELAY)
  }

  function startFade(record) {
    record.timer = undefined
    if (record.hovered) return
    record.element.removeAttribute(ACTIVE_ATTRIBUTE)
    let started = 0
    const tick = (now) => {
      if (record.hovered) {
        record.frame = 0
        show(record)
        return
      }
      if (started === 0) started = now
      const progress = Math.max(0, Math.min(1, (now - started) / FADE_DURATION))
      setAlpha(record, 1 - progress)
      if (progress < 1) record.frame = requestAnimationFrame(tick)
      else finish(record)
    }
    record.frame = requestAnimationFrame(tick)
  }

  function setHovered(record, hovered) {
    if (record.hovered === hovered) return
    record.hovered = hovered
    if (hovered) show(record)
    else scheduleHide(record)
  }

  function ensureRecord(target) {
    let record = records.get(target)
    if (record !== undefined) return record
    const computed = getComputedStyle(target)
    const configured = computed.getPropertyValue('--dsh-scrollbar-thumb').trim()
    record = {
      element: target,
      color: configured || computed.color || '#888',
      originalThumb: snapshotInline(target, FADE_PROPERTY),
      timer: undefined,
      frame: 0,
      hovered: false,
    }
    records.set(target, record)
    return record
  }

  // Native scrollbars receive pointer events on their scroll container, so the
  // nearest scrollable ancestor with the pointer near its rail is the target.
  function findHoverTarget(x, y) {
    let element = document.elementFromPoint(x, y)
    while (element instanceof Element) {
      if (!isInPlugin(element)) return null
      if (isNearScrollbar(element, x, y)) return element
      element = element.parentElement
    }
    return null
  }

  function updateHover(x, y) {
    const target = findHoverTarget(x, y)
    const matched = target === null ? null : ensureRecord(target)
    for (const record of [...records.values()]) {
      if (!record.element.isConnected) {
        finish(record)
        continue
      }
      setHovered(record, record === matched)
    }
  }

  function clearHover() {
    lastPointer = null
    for (const record of records.values()) setHovered(record, false)
  }

  const onScroll = (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    if (!target.matches(PLUGIN_ROOTS) && target.closest(PLUGIN_ROOTS) === null) return
    const record = ensureRecord(target)
    if (lastPointer !== null) {
      setHovered(record, isNearScrollbar(target, lastPointer.x, lastPointer.y))
    }
    show(record)
    if (!record.hovered) scheduleHide(record)
  }

  const onPointerMove = (event) => {
    lastPointer = { x: event.clientX, y: event.clientY }
    if (pointerFrame !== 0) return
    pointerFrame = window.requestAnimationFrame(() => {
      pointerFrame = 0
      if (lastPointer !== null) updateHover(lastPointer.x, lastPointer.y)
    })
  }
  const onDocumentLeave = () => clearHover()
  const onBlur = () => clearHover()

  document.addEventListener('scroll', onScroll, true)
  document.addEventListener('pointermove', onPointerMove, { passive: true })
  document.addEventListener('mouseleave', onDocumentLeave)
  window.addEventListener('blur', onBlur)

  const manager = {
    destroy() {
      if (pointerFrame !== 0) window.cancelAnimationFrame(pointerFrame)
      pointerFrame = 0
      lastPointer = null
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('mouseleave', onDocumentLeave)
      window.removeEventListener('blur', onBlur)
      for (const record of records.values()) {
        if (record.timer !== undefined) window.clearTimeout(record.timer)
        if (record.frame !== 0) cancelAnimationFrame(record.frame)
        restoreInline(record.element, FADE_PROPERTY, record.originalThumb)
        record.element.removeAttribute(ACTIVE_ATTRIBUTE)
        record.element.removeAttribute(MANAGED_ATTRIBUTE)
      }
      records.clear()
      document.querySelectorAll(`[${MANAGED_ATTRIBUTE}]`).forEach(element => {
        element.removeAttribute(ACTIVE_ATTRIBUTE)
        element.removeAttribute(MANAGED_ATTRIBUTE)
      })
      if (globalThis[MANAGER_KEY] === manager) delete globalThis[MANAGER_KEY]
    },
  }
  globalThis[MANAGER_KEY] = manager
  return manager
}

installScrollVisibility()
