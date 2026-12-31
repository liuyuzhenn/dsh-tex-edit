/**
 * User-selectable annotation colours for the PDF layer. The four swatches
 * share the blue accent's HSL saturation/lightness (83% / 53%); each has a
 * darker companion ink so pin numbers and highlight strokes stay readable on
 * white PDF paper.
 */
export const ANNOTATION_COLOR_KEY = 'dsh-tex-edit:annotation-color'

export const ANNOTATION_COLORS = [
  { id: 'blue', color: '#2563eb', ink: '#0d2e77', labelKey: 'annotationColorBlue' },
  { id: 'yellow', color: '#ebba25', ink: '#775d0d', labelKey: 'annotationColorYellow' },
  { id: 'green', color: '#25eb6e', ink: '#0d7734', labelKey: 'annotationColorGreen' },
  { id: 'red', color: '#eb2525', ink: '#770d0d', labelKey: 'annotationColorRed' },
]

export function annotationColorById(id) {
  return ANNOTATION_COLORS.find(color => color.id === id) ?? ANNOTATION_COLORS[0]
}

export function loadAnnotationColor() {
  try {
    const saved = window.localStorage.getItem(ANNOTATION_COLOR_KEY)
    return ANNOTATION_COLORS.some(color => color.id === saved) ? saved : ANNOTATION_COLORS[0].id
  } catch {
    return ANNOTATION_COLORS[0].id
  }
}

export function saveAnnotationColor(id) {
  try {
    window.localStorage.setItem(ANNOTATION_COLOR_KEY, annotationColorById(id).id)
  } catch {}
}

/** Accent tokens for marks drawn on the PDF and their text highlights. */
export function annotationColorStyle(id) {
  const color = annotationColorById(id)
  return {
    '--dsh-texedit-text-annotation-accent': color.color,
    '--dsh-texedit-highlight-accent': color.color,
    '--dsh-texedit-text-annotation-ink': color.ink,
    '--dsh-texedit-highlight-ink': color.ink,
  }
}
