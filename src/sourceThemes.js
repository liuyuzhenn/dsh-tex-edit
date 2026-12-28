/** Source-pane palettes with light, warm, high-contrast and dark options. */
export const SOURCE_THEME_KEY = 'dsh-tex-edit:source-theme'

export const SOURCE_THEMES = [
  { id: 'default', labelKey: 'themeDefault', vars: null },
  {
    id: 'warm-light', labelKey: 'themeWarmLight', dark: false,
    vars: {
      bg: '#faf9f5', gutterBg: '#f1f0e9', fg: '#263238', muted: '#78848a',
      border: '#dedfd7', activeBg: 'rgba(55, 125, 105, 0.06)', gutterActiveBg: 'rgba(55, 125, 105, 0.12)',
      selectionBg: 'rgba(80, 150, 190, 0.26)', selectionFg: '#17252c', cursor: '#1e6f5c', accent: '#1e6f5c',
    },
  },
  {
    id: 'solarized-light', labelKey: 'themeSolarizedLight', dark: false,
    vars: {
      bg: '#fdf6e3', gutterBg: '#eee8d5', fg: '#586e75', muted: '#839496',
      border: '#e4dcc6', activeBg: 'rgba(181, 137, 0, 0.075)', gutterActiveBg: 'rgba(38, 139, 210, 0.11)',
      selectionBg: 'rgba(147, 161, 161, 0.34)', selectionFg: '#073642', cursor: '#268bd2', accent: '#b58900',
    },
  },
  {
    id: 'solarized-dark', labelKey: 'themeSolarizedDark', dark: true,
    vars: {
      bg: '#002b36', gutterBg: '#073642', fg: '#93a1a1', muted: '#839496',
      border: '#0b4653', activeBg: 'rgba(147, 161, 161, 0.09)', gutterActiveBg: 'rgba(147, 161, 161, 0.15)',
      selectionBg: 'rgba(38, 139, 210, 0.42)', selectionFg: '#fdf6e3', cursor: '#93a1a1', accent: '#2aa198',
    },
  },
  {
    id: 'monokai', labelKey: 'themeMonokai', dark: true,
    vars: {
      bg: '#272822', gutterBg: '#22231e', fg: '#f8f8f2', muted: '#9b9b8e',
      border: '#3b3c34', activeBg: 'rgba(255, 255, 255, 0.055)', gutterActiveBg: 'rgba(166, 226, 46, 0.13)',
      selectionBg: 'rgba(117, 115, 99, 0.62)', selectionFg: '#ffffff', cursor: '#f8f8f0', accent: '#a6e22e',
    },
  },
  {
    id: 'tomorrow-night', labelKey: 'themeTomorrowNight', dark: true,
    vars: {
      bg: '#1d1f21', gutterBg: '#161719', fg: '#c5c8c6', muted: '#82888c',
      border: '#2d3034', activeBg: 'rgba(255, 255, 255, 0.05)', gutterActiveBg: 'rgba(129, 162, 190, 0.18)',
      selectionBg: 'rgba(129, 162, 190, 0.36)', selectionFg: '#ffffff', cursor: '#c5c8c6', accent: '#81a2be',
    },
  },
]

export function themeById(id) {
  return SOURCE_THEMES.find(theme => theme.id === id) ?? SOURCE_THEMES[0]
}

/** CSS custom properties consumed by both the textarea and CodeMirror views. */
export function themeStyle(theme) {
  if (!theme?.vars) return {}
  const v = theme.vars
  return {
    '--dsh-src-bg': v.bg,
    '--dsh-src-gutter-bg': v.gutterBg,
    '--dsh-src-fg': v.fg,
    '--dsh-src-muted': v.muted,
    '--dsh-src-border': v.border,
    '--dsh-src-active-bg': v.activeBg,
    '--dsh-src-gutter-active-bg': v.gutterActiveBg,
    '--dsh-src-selection-bg': v.selectionBg,
    '--dsh-src-selection-fg': v.selectionFg,
    '--dsh-src-cursor': v.cursor,
    '--dsh-src-accent': v.accent,
  }
}
