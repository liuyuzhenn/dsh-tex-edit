import * as React from 'react'

const { useEffect, useLayoutEffect, useRef } = React

/**
 * A bounded content block with a fixed header and a scrolling body. The edge
 * fades sit over the body only, so the header stays readable in place.
 */
export function ScrollFade({ className, header, overlay, children, ...props }) {
  const wrapperRef = useRef(null)
  const scrollRef = useRef(null)
  const scheduleRef = useRef(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const scroller = scrollRef.current
    if (wrapper === null || scroller === null) return undefined

    let frame = 0
    let resizeObserver = null
    const update = () => {
      frame = 0
      const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      const scrollable = maximum > 2
      wrapper.dataset.fadeTop = scrollable && scroller.scrollTop > 2 ? 'true' : 'false'
      wrapper.dataset.fadeBottom = scrollable && scroller.scrollTop < maximum - 2 ? 'true' : 'false'
      scroller.tabIndex = scrollable ? 0 : -1
    }
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update)
    }
    const observeChildren = () => {
      if (resizeObserver === null) return
      resizeObserver.disconnect()
      resizeObserver.observe(scroller)
      for (const child of scroller.children) resizeObserver.observe(child)
    }

    scroller.addEventListener('scroll', schedule, { passive: true })
    const mutations = typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
        observeChildren()
        schedule()
      })
    mutations?.observe(scroller, { childList: true, subtree: true, characterData: true })
    resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observeChildren()
    window.addEventListener('resize', schedule, { passive: true })
    scheduleRef.current = schedule
    schedule()

    return () => {
      scheduleRef.current = null
      if (frame !== 0) cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      mutations?.disconnect()
      resizeObserver?.disconnect()
    }
  }, [])

  // Parent updates (including textarea value changes) can change scrollHeight
  // without a DOM mutation, so re-measure after each render.
  useLayoutEffect(() => {
    scheduleRef.current?.()
  })

  return (
    <div ref={wrapperRef} className="dsh-texedit-scroll-fade"
      data-fade-top="false" data-fade-bottom="false">
      <div className={`dsh-texedit-scroll-content${className ? ` ${className}` : ''}`} {...props}>
        {header !== undefined && <div className="dsh-texedit-scroll-header">{header}</div>}
        <div className="dsh-texedit-scroll-body-wrap">
          <div ref={scrollRef} className="dsh-texedit-scroll-body">
            {children}
          </div>
          {overlay}
          <span className="dsh-texedit-scroll-shade top" aria-hidden="true" />
          <span className="dsh-texedit-scroll-shade bottom" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}
