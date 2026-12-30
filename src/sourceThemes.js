/** Source-pane palettes with light, warm, high-contrast and dark options. */
export const SOURCE_THEME_KEY = 'dsh-tex-edit:source-theme'
export const SOURCE_THEME_EVENT = 'dsh-tex-edit:source-theme-change'
const LEGACY_SOURCE_THEME_KEY = 'dsh-pdf-edit:source-theme'

export const SOURCE_THEMES = [
  { id: 'default', labelKey: 'themeDefault', vars: null },
  {
    id: 'warm-light', labelKey: 'themeWarmLight', dark: false,
    vars: {
      bg: '#faf9f5', gutterBg: '#f1f0e9', fg: '#263238', muted: '#78848a',
      border: '#dedfd7', activeBg: 'rgba(55, 125, 105, 0.06)', gutterActiveBg: 'rgba(55, 125, 105, 0.12)',
      selectionBg: 'rgba(80, 150, 190, 0.26)', selectionFg: '#17252c', cursor: '#1e6f5c', accent: '#1e6f5c',
      syntax: { command: '#1d5fa8', keyword: '#a64b00', atom: '#7b3fa1', number: '#b45309', variable: '#0f766e', comment: '#78848a', bracket: '#5c6b73' },
    },
  },
  {
    id: 'falcon-light-grey', labelKey: 'themeFalconLightGrey', dark: false,
    vars: {
      bg: '#f0f4f4', gutterBg: '#f0f4f4', fg: '#383a42', muted: '#9da0a8',
      border: '#d4d8d9', activeBg: '#fdfefe', gutterActiveBg: '#fdfefe',
      selectionBg: '#c7dae1', selectionFg: '#383a42', cursor: '#067d17', accent: '#067d17',
      syntax: { command: '#007297', keyword: '#067d17', atom: '#871790', number: '#871790', variable: '#383a42', comment: '#9da0a8', bracket: '#067d17' },
    },
  },
  {
    id: 'falcon-light-buff', labelKey: 'themeFalconLightBuff', dark: false,
    vars: {
      bg: '#f7f7f2', gutterBg: '#f7f7f2', fg: '#383a42', muted: '#9da0a8',
      border: '#dadad7', activeBg: '#eee8d5', gutterActiveBg: '#eee8d5',
      selectionBg: '#ccc8b6', selectionFg: '#383a42', cursor: '#917800', accent: '#917800',
      syntax: { command: '#007297', keyword: '#067d17', atom: '#871790', number: '#871790', variable: '#383a42', comment: '#9da0a8', bracket: '#067d17' },
    },
  },
  {
    id: 'falcon-light-yellow', labelKey: 'themeFalconLightYellow', dark: false,
    vars: {
      bg: '#fffbe8', gutterBg: '#fffbe8', fg: '#383a42', muted: '#9da0a8',
      border: '#e1decf', activeBg: '#eee8d5', gutterActiveBg: '#eee8d5',
      selectionBg: '#ccc8b6', selectionFg: '#383a42', cursor: '#917800', accent: '#917800',
      syntax: { command: '#007297', keyword: '#067d17', atom: '#871790', number: '#871790', variable: '#383a42', comment: '#9da0a8', bracket: '#067d17' },
    },
  },
  {
    id: 'falcon-light-pink', labelKey: 'themeFalconLightPink', dark: false,
    vars: {
      bg: '#fdf5f6', gutterBg: '#fdf5f6', fg: '#383a42', muted: '#9da0a8',
      border: '#dfd8db', activeBg: '#ffe6e7', gutterActiveBg: '#ffe6e7',
      selectionBg: '#ffd6e0', selectionFg: '#383a42', cursor: '#b7447b', accent: '#b7447b',
      syntax: { command: '#007297', keyword: '#b7447b', atom: '#871790', number: '#871790', variable: '#383a42', comment: '#9da0a8', bracket: '#067d17' },
    },
  },
  {
    id: 'solarized-light', labelKey: 'themeSolarizedLight', dark: false,
    vars: {
      bg: '#fdf6e3', gutterBg: '#eee8d5', fg: '#586e75', muted: '#839496',
      border: '#e4dcc6', activeBg: 'rgba(181, 137, 0, 0.075)', gutterActiveBg: 'rgba(38, 139, 210, 0.11)',
      selectionBg: 'rgba(147, 161, 161, 0.34)', selectionFg: '#073642', cursor: '#268bd2', accent: '#b58900',
      syntax: { command: '#268bd2', keyword: '#859900', atom: '#6c71c4', number: '#cb4b16', variable: '#2aa198', comment: '#93a1a1', bracket: '#586e75' },
    },
  },
  {
    id: 'solarized-dark', labelKey: 'themeSolarizedDark', dark: true,
    vars: {
      bg: '#002b36', gutterBg: '#073642', fg: '#93a1a1', muted: '#839496',
      border: '#0b4653', activeBg: 'rgba(147, 161, 161, 0.09)', gutterActiveBg: 'rgba(147, 161, 161, 0.15)',
      selectionBg: 'rgba(38, 139, 210, 0.42)', selectionFg: '#fdf6e3', cursor: '#93a1a1', accent: '#2aa198',
      syntax: { command: '#268bd2', keyword: '#b58900', atom: '#d33682', number: '#cb4b16', variable: '#2aa198', comment: '#6c8b92', bracket: '#93a1a1' },
    },
  },
  {
    id: 'monokai', labelKey: 'themeMonokai', dark: true,
    vars: {
      bg: '#272822', gutterBg: '#22231e', fg: '#f8f8f2', muted: '#9b9b8e',
      border: '#3b3c34', activeBg: 'rgba(255, 255, 255, 0.055)', gutterActiveBg: 'rgba(166, 226, 46, 0.13)',
      selectionBg: 'rgba(117, 115, 99, 0.62)', selectionFg: '#ffffff', cursor: '#f8f8f0', accent: '#a6e22e',
      syntax: { command: '#66d9ef', keyword: '#f92672', atom: '#ae81ff', number: '#fd971f', variable: '#a6e22e', comment: '#75715e', bracket: '#f8f8f2' },
    },
  },
  {
    id: 'tomorrow-night', labelKey: 'themeTomorrowNight', dark: true,
    vars: {
      bg: '#1d1f21', gutterBg: '#161719', fg: '#c5c8c6', muted: '#82888c',
      border: '#2d3034', activeBg: 'rgba(255, 255, 255, 0.05)', gutterActiveBg: 'rgba(129, 162, 190, 0.18)',
      selectionBg: 'rgba(129, 162, 190, 0.36)', selectionFg: '#ffffff', cursor: '#c5c8c6', accent: '#81a2be',
      syntax: { command: '#81a2be', keyword: '#b294bb', atom: '#de935f', number: '#de935f', variable: '#8abeb7', comment: '#969896', bracket: '#c5c8c6' },
    },
  },
]

export function themeById(id) {
  return SOURCE_THEMES.find(theme => theme.id === id) ?? SOURCE_THEMES[0]
}

/** Read the persisted source palette, tolerating the pre-rename preference key. */
export function loadSourceTheme() {
  try {
    const saved = window.localStorage.getItem(SOURCE_THEME_KEY)
      ?? window.localStorage.getItem(LEGACY_SOURCE_THEME_KEY)
      ?? 'default'
    const id = saved === 'overleaf'
      ? 'warm-light'
      : saved === 'eye-care-green' ? 'falcon-light-grey' : saved
    return themeById(id)
  } catch {
    return SOURCE_THEMES[0]
  }
}

/** CSS custom properties consumed by the source editor. */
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
    ...Object.fromEntries(Object.entries(v.syntax ?? {}).map(([token, color]) => [`--dsh-src-syntax-${token}`, color])),
  }
}
