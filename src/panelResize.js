/** Geometry for the floating annotation panel's eight resize handles. */

function clamp01(value) {
  return Math.max(0, Math.min(1, value))
}

export function resizePanelRect({
  direction, dx, dy, left, top, width, height,
  leftMin, rightMax, topMin, bottomMax, minWidth, minHeight,
}) {
  const startRight = left + width
  const startBottom = top + height
  let nextLeft = left
  let nextTop = top
  let nextWidth = width
  let nextHeight = height
  if (direction.includes('w')) {
    const available = Math.max(1, startRight - leftMin)
    const minimum = Math.max(1, Math.min(minWidth, available))
    nextLeft = Math.max(leftMin, Math.min(startRight - minimum, left + dx))
    nextWidth = startRight - nextLeft
  } else if (direction.includes('e')) {
    const available = Math.max(1, rightMax - left)
    const minimum = Math.max(1, Math.min(minWidth, available))
    nextWidth = Math.max(minimum, Math.min(available, width + dx))
  }
  if (direction.includes('n')) {
    const available = Math.max(1, startBottom - topMin)
    const minimum = Math.max(1, Math.min(minHeight, available))
    nextTop = Math.max(topMin, Math.min(startBottom - minimum, top + dy))
    nextHeight = startBottom - nextTop
  } else if (direction.includes('s')) {
    const available = Math.max(1, bottomMax - top)
    const minimum = Math.max(1, Math.min(minHeight, available))
    nextHeight = Math.max(minimum, Math.min(available, height + dy))
  }
  return {
    left: Math.round(nextLeft),
    top: Math.round(nextTop),
    width: Math.max(1, Math.round(nextWidth)),
    height: Math.max(1, Math.round(nextHeight)),
  }
}

export function panelResizeTravel({
  left, top, width, height, parentWidth, parentHeight, inset, rightInset, margin,
}) {
  const maxX = Math.max(0, parentWidth - inset - rightInset - width - margin * 2)
  const maxY = Math.max(0, parentHeight - height - margin * 2)
  return {
    maxX,
    maxY,
    ratio: {
      x: maxX > 0 ? clamp01((left - margin - inset) / maxX) : 0,
      y: maxY > 0 ? clamp01((top - margin) / maxY) : 0,
    },
  }
}
