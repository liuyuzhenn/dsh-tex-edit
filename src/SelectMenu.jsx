import * as React from 'react'

const { useEffect, useRef, useState } = React

/**
 * A pill trigger + top-layer glass listbox styled exactly like the theme
 * picker. Replaces native <select> in the settings panel so every dropdown
 * shares the same frosted material, rounded corners and keyboard behaviour.
 */
export function SelectMenu({
  value,
  options,
  onChange,
  ariaLabel,
  hint,
  disabled = false,
  className = '',
}) {
  const buttonRef = useRef(null)
  const menuRef = useRef(null)
  const [open, setOpen] = useState(false)
  const selected = options.find(option => option.value === value)

  useEffect(() => {
    if (!open) return undefined
    const menu = menuRef.current
    const anchor = buttonRef.current
    if (menu === null || menu === undefined || anchor === null || anchor === undefined) return undefined
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const width = Math.max(196, Math.min(260, rect.width, window.innerWidth - 16))
      const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width))
      const gap = 6
      const belowSpace = window.innerHeight - rect.bottom - gap - 8
      const aboveSpace = rect.top - gap - 8
      // Prefer below; if there isn't enough room, open upward and anchor to
      // the trigger using the menu's real rendered height (not its max height).
      const openBelow = belowSpace >= 160 || belowSpace >= aboveSpace
      const available = openBelow ? belowSpace : aboveSpace
      const maxHeight = Math.max(96, Math.min(320, available))
      menu.style.left = `${left}px`
      menu.style.width = `${width}px`
      menu.style.maxHeight = `${maxHeight}px`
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
    window.addEventListener('resize', place)
    document.addEventListener('scroll', place, true)
    const onPointerDown = (event) => {
      if (menu.contains(event.target) || anchor.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    const frame = requestAnimationFrame(() => {
      place()
      const target = menu.querySelector('[aria-selected="true"]') ?? menu.querySelector('.dsh-texedit-theme-option')
      target?.focus({ preventScroll: true })
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', place, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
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
        buttonRef.current?.focus()
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        event.preventDefault()
        const items = [...(menuRef.current?.querySelectorAll('.dsh-texedit-theme-option') ?? [])]
        if (items.length === 0) return
        const index = items.indexOf(document.activeElement)
        let next = 0
        if (event.key === 'ArrowDown') next = (index + 1) % items.length
        else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length
        else if (event.key === 'Home') next = 0
        else next = items.length - 1
        items[next].focus()
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        const active = document.activeElement
        const option = active?.closest('.dsh-texedit-theme-option')
        const next = option?.getAttribute('data-value')
        if (next !== undefined && next !== null && next !== value) onChange(next)
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, value, onChange])

  const pick = (next) => {
    if (next !== value) onChange(next)
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        className={`dsh-texedit-theme-picker${className ? ` ${className}` : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        data-texedit-tip={hint}
        disabled={disabled}
        onClick={() => setOpen(current => !current)}
      >
        <span>{selected?.label ?? value}</span>
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div ref={menuRef} className="dsh-texedit-theme-menu" popover="manual" role="listbox" aria-label={ariaLabel}>
          {options.map(option => (
            <button
              type="button"
              key={option.value}
              role="option"
              tabIndex={-1}
              data-value={option.value}
              className="dsh-texedit-theme-option"
              aria-selected={option.value === value}
              onClick={() => pick(option.value)}
            >
              <span className="dsh-texedit-theme-option-label">{option.label}</span>
              <svg className="dsh-texedit-theme-option-check" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
