import * as React from 'react'

const { useEffect, useLayoutEffect, useRef, useState } = React

/** Compact card overflow menu opened from the trailing ellipsis button. */
export function AnnotationCardMenu({
  label,
  deleteLabel,
  deleteTitle,
  onDelete,
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  useLayoutEffect(() => {
    if (!open) return undefined
    const menu = menuRef.current
    const anchor = triggerRef.current
    if (menu === null || menu === undefined || anchor === null || anchor === undefined) return undefined
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const width = menu.offsetWidth
      const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width))
      const gap = 6
      const belowSpace = window.innerHeight - rect.bottom - gap - 8
      const aboveSpace = rect.top - gap - 8
      const openBelow = belowSpace >= 56 || belowSpace >= aboveSpace
      menu.style.left = `${left}px`
      menu.style.top = '0px'
      const height = menu.offsetHeight
      const top = openBelow ? rect.bottom + gap : rect.top - height - gap
      menu.style.top = `${Math.max(8, Math.min(window.innerHeight - height - 8, top))}px`
    }
    place()
    if (typeof menu.showPopover === 'function') {
      try {
        if (!menu.matches(':popover-open')) menu.showPopover()
      } catch {}
      place()
    }
    const closeOnPointer = (event) => {
      if (menu.contains(event.target) || anchor.contains(event.target)) return
      setOpen(false)
    }
    const close = () => setOpen(false)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('blur', close)
    document.addEventListener('pointerdown', closeOnPointer, true)
    const frame = requestAnimationFrame(() => {
      menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true })
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('blur', close)
      document.removeEventListener('pointerdown', closeOnPointer, true)
      try {
        if (menu.matches(':popover-open')) menu.hidePopover()
      } catch {}
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
        return
      }
      if (event.key === 'Tab') {
        setOpen(false)
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp'
        && event.key !== 'Home' && event.key !== 'End') return
      event.preventDefault()
      const items = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])]
      if (items.length === 0) return
      const current = items.indexOf(document.activeElement)
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? items.length - 1
          : event.key === 'ArrowDown' ? (current + 1 + items.length) % items.length
            : (current - 1 + items.length) % items.length
      items[next]?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="dsh-texedit-card-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        data-texedit-tip={label}
        onClick={(event) => {
          event.stopPropagation()
          setOpen(current => !current)
        }}
      >
        <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <circle cx="4.25" cy="10" r="1.45" />
          <circle cx="10" cy="10" r="1.45" />
          <circle cx="15.75" cy="10" r="1.45" />
        </svg>
      </button>
      {open && (
        <div ref={menuRef} className="dsh-texedit-card-menu"
          popover="manual" role="menu" aria-label={label}>
          <button type="button" role="menuitem" className="dsh-texedit-card-menu-danger"
            aria-label={deleteTitle}
            onClick={() => {
              setOpen(false)
              onDelete()
            }}>
            {deleteLabel}
          </button>
        </div>
      )}
    </>
  )
}
