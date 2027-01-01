/** Resolve the PDF scroll offsets that bring an annotation into view. */

export function annotationFocusScroll({
  annotation, layout, viewportWidth, viewportHeight, scrollWidth, scrollHeight,
}) {
  if (layout === null || layout === undefined || annotation === null || annotation === undefined) return null
  const total = Array.isArray(layout.offsets) ? layout.offsets.length : 0
  if (total === 0) return null
  const index = Math.min(total - 1, Math.max(0, Math.round(Number(annotation.page) || 1) - 1))
  const pageTop = layout.offsets[index] ?? 0
  const pageHeight = layout.heights[index] ?? 0
  const pageWidth = layout.widths[index] ?? 0
  const pageLeft = (layout.contentWidth - pageWidth) / 2
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let hasRect = false
  for (const rect of Array.isArray(annotation.rects) ? annotation.rects : []) {
    const x = Number(rect?.x)
    const y = Number(rect?.y)
    const w = Number(rect?.w)
    const h = Number(rect?.h)
    if (![x, y, w, h].every(Number.isFinite)) continue
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + w)
    maxY = Math.max(maxY, y + h)
    hasRect = true
  }
  const focusX = hasRect
    ? pageLeft + ((minX + maxX) / 200) * pageWidth
    : pageLeft + pageWidth / 2
  const focusY = hasRect
    ? pageTop + ((minY + maxY) / 200) * pageHeight
    : pageTop + pageHeight / 2
  const top = Math.max(0, Math.min(
    Math.max(0, scrollHeight - viewportHeight),
    focusY - viewportHeight / 2,
  ))
  const left = Math.max(0, Math.min(
    Math.max(0, scrollWidth - viewportWidth),
    focusX - viewportWidth / 2,
  ))
  return { page: index + 1, top, left }
}
