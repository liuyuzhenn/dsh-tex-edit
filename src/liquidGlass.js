import * as React from 'react'
import { installGlassRims } from './glassRim.js'

const key = 'dsh-tex-edit:liquid-glass'
const listeners = new Set()
let enabled = readPreference()

function readPreference() {
  try { return localStorage.getItem(key) === '1' } catch { return false }
}

function syncSurface() {
  const active = enabled && listeners.size > 0
  document.documentElement.toggleAttribute('data-dsh-texedit-glass', active)
}

function update(value) {
  enabled = value
  syncSurface()
  for (const notify of listeners) notify(value)
}

function onStorage(event) {
  if (event.key === key || event.key === null) update(readPreference())
}

export function useLiquidGlass(readerRef) {
  const [checked, setChecked] = React.useState(enabled)
  React.useLayoutEffect(() => {
    if (!listeners.size) {
      window.addEventListener('storage', onStorage)
      enabled = readPreference()
    }
    listeners.add(setChecked)
    setChecked(enabled)
    syncSurface()
    return () => {
      listeners.delete(setChecked)
      if (!listeners.size) window.removeEventListener('storage', onStorage)
      syncSurface()
    }
  }, [])
  React.useLayoutEffect(() => {
    if (!checked || !readerRef?.current || !window.ResizeObserver || !window.CSS?.supports('backdrop-filter', 'url(#rim)')) return
    const reader = readerRef.current
    const reduced = window.matchMedia('(prefers-reduced-transparency: reduce)')
    let dispose
    const sync = () => {
      dispose?.()
      dispose = reduced.matches ? undefined : installGlassRims(reader)
    }
    sync()
    reduced.addEventListener('change', sync)
    return () => {
      reduced.removeEventListener('change', sync)
      dispose?.()
    }
  }, [checked, readerRef])
  return [checked, value => {
    try { localStorage.setItem(key, value ? '1' : '0') } catch {}
    update(value)
  }]
}
