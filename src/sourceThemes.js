/** Source-pane palettes with light, warm, high-contrast and dark options. */
export const SOURCE_THEME_KEY = 'dsh-tex-edit:source-theme'
export const SOURCE_THEME_EVENT = 'dsh-tex-edit:source-theme-change'
const LEGACY_SOURCE_THEME_KEY = 'dsh-pdf-edit:source-theme'

export const SOURCE_THEMES = [
  { id: 'default', labelKey: 'themeAuto', vars: null },
  {
    id: 'light', labelKey: 'themeLight', dark: false,
    // Fixed DSH-stock light mode: the same alias tokens DSH renders when
    // its own preference is light, so Auto matches this when DSH is stock.
    stock: true,
    vars: {
      bg: '#ffffff', gutterBg: '#ffffff', chromeBg: '#ffffff',
      fg: '#0f1115', muted: '#81858c', border: 'rgba(0, 0, 0, 0.04)',
      activeBg: 'rgba(15, 17, 21, 0.15)', gutterActiveBg: 'rgba(15, 17, 21, 0.19)',
      selectionBg: 'rgba(15, 17, 21, 0.28)', selectionFg: '#0f1115', cursor: '#0f1115', accent: '#0f1115',
    },
    tokens: {
      '--dsw-alias-bg-base': '#ffffff',
      '--dsw-alias-bg-document-preview': '#ebedf0',
      '--dsw-alias-bg-layer-1': '#ffffff',
      '--dsw-alias-bg-layer-2': '#ffffff',
      '--dsw-alias-bg-overlay': '#e9ecf2',
      '--dsw-alias-bg-skeleton': 'rgba(0, 0, 0, 0.04)',
      '--dsw-alias-border-l1': 'rgba(0, 0, 0, 0.04)',
      '--dsw-alias-border-l2': 'rgba(0, 0, 0, 0.1)',
      '--dsw-alias-brand-primary': '#0f1115',
      '--dsw-alias-label-primary': '#0f1115',
      '--dsw-alias-label-primary-inverted': '#ffffff',
      '--dsw-alias-label-secondary': '#61666b',
      '--dsw-alias-label-tertiary': '#81858c',
      '--dsw-alias-state-error-primary': '#ec1313',
      '--dsw-alias-state-success-primary': '#22c55e',
      '--dsw-alias-state-warn-primary': '#f59e0b',
    },
  },
  {
    id: 'dark', labelKey: 'themeDark', dark: true,
    stock: true,
    vars: {
      bg: '#232324', gutterBg: '#2c2c2e', chromeBg: '#151517',
      fg: '#f9fafb', muted: '#adb2b8', border: 'rgba(255, 255, 255, 0.06)',
      activeBg: 'rgba(249, 250, 251, 0.15)', gutterActiveBg: 'rgba(249, 250, 251, 0.19)',
      selectionBg: 'rgba(249, 250, 251, 0.28)', selectionFg: '#f9fafb', cursor: '#f9fafb', accent: '#f9fafb',
    },
    tokens: {
      '--dsw-alias-bg-base': '#151517',
      '--dsw-alias-bg-document-preview': '#151517',
      '--dsw-alias-bg-layer-1': '#232324',
      '--dsw-alias-bg-layer-2': '#2c2c2e',
      '--dsw-alias-bg-overlay': '#61666b',
      '--dsw-alias-bg-skeleton': 'rgba(255, 255, 255, 0.08)',
      '--dsw-alias-border-l1': 'rgba(255, 255, 255, 0.06)',
      '--dsw-alias-border-l2': 'rgba(255, 255, 255, 0.12)',
      '--dsw-alias-brand-primary': '#f9fafb',
      '--dsw-alias-label-primary': '#f9fafb',
      '--dsw-alias-label-primary-inverted': '#353638',
      '--dsw-alias-label-secondary': '#cfd3d6',
      '--dsw-alias-label-tertiary': '#adb2b8',
      '--dsw-alias-state-error-primary': '#f25a5a',
      '--dsw-alias-state-success-primary': '#22c55e',
      '--dsw-alias-state-warn-primary': '#f59e0b',
    },
  },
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
    solidAccent: { preferWhite: true, contrast: 5 },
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

function parseHexColor(value) {
  const hex = String(value).trim().replace(/^#/, '')
  const expanded = hex.length === 3 ? hex.split('').map(character => character + character).join('') : hex
  if (!/^[0-9a-f]{6}$/i.test(expanded)) return null
  return [0, 2, 4].map(index => parseInt(expanded.slice(index, index + 2), 16) / 255)
}

function colorLuminance(rgb) {
  const channel = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  return channel(rgb[0]) * 0.2126 + channel(rgb[1]) * 0.7152 + channel(rgb[2]) * 0.0722
}

function contrastRatio(left, right) {
  const first = colorLuminance(left)
  const second = colorLuminance(right)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

function mixColor(from, to, amount) {
  return from.map((channel, index) => channel * (1 - amount) + to[index] * amount)
}

function colorToHex(rgb) {
  return `#${rgb.map(value => Math.round(Math.max(0, Math.min(1, value)) * 255).toString(16).padStart(2, '0')).join('')}`
}

/** Choose readable text and a hover shade for a solid accent button. */
function accentPresentation(accent, preference = {}) {
  const rgb = parseHexColor(accent)
  if (rgb === null) return null
  const white = [1, 1, 1]
  const black = [0, 0, 0]
  const preferWhite = preference?.preferWhite === true
  const target = Math.max(4.5, Number(preference?.contrast) || 4.5)
  let surface = rgb
  let ink = white
  if (contrastRatio(surface, ink) < target) {
    const canDarkenForWhite = preferWhite
      ? true
      : contrastRatio(rgb, white) >= 4 && contrastRatio(rgb, black) >= 4.5
    if (canDarkenForWhite) {
      const limit = preferWhite ? 0.3 : 0.2
      for (let amount = 0.005; amount <= limit; amount += 0.005) {
        const candidate = mixColor(rgb, black, amount)
        if (contrastRatio(candidate, white) >= target) {
          surface = candidate
          break
        }
      }
    }
    if (contrastRatio(surface, white) < target) {
      surface = rgb
      ink = contrastRatio(rgb, white) >= contrastRatio(rgb, black) ? white : black
    }
  }
  const hover = [mixColor(surface, white, 0.06), mixColor(surface, black, 0.06)]
    .sort((left, right) => contrastRatio(right, ink) - contrastRatio(left, ink))[0]
  return { accent: colorToHex(surface), ink: colorToHex(ink), hover: colorToHex(hover) }
}

/** Accent tokens for controls that sit outside the themed source pane. */
export function accentStyle(theme) {
  // Stock DSH light/dark reuse the host primary-button ink fallback, exactly
  // like Auto, so the fixed options stay pixel-identical to stock DSH.
  if (theme?.stock) return {}
  const accent = accentPresentation(theme?.vars?.accent, theme?.solidAccent)
  if (accent === null) return {}
  return {
    '--dsh-texedit-accent': accent.accent,
    '--dsh-texedit-on-accent': accent.ink,
    '--dsh-texedit-accent-hover': accent.hover,
  }
}

/** True for accents with enough saturation to carry an annotation highlight;
 *  near-black and near-white DSH tokens are left to the blue CSS fallback. */
function isChromaticAccent(accent) {
  const rgb = parseHexColor(accent)
  if (rgb === null) return false
  return Math.max(...rgb) - Math.min(...rgb) >= 0.08
}

/** CSS custom properties consumed by the source editor. */
export function themeStyle(theme) {
  if (!theme?.vars) return {}
  const v = theme.vars
  const style = {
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
    // Stock DSH light/dark modes reuse DSH's own alias tokens and button-ink
    // fallback, so Auto and the fixed counterpart render identically.
    ...(theme.stock ? {} : accentStyle(theme)),
    ...(theme.tokens ?? {}),
    ...Object.fromEntries(Object.entries(v.syntax ?? {}).map(([token, color]) => [`--dsh-src-syntax-${token}`, color])),
  }
  if (!theme.stock && isChromaticAccent(v.accent)) {
    const annotationAccent = `oklch(from ${v.accent} l calc(c * 1.25) h)`
    style['--dsh-texedit-text-annotation-accent'] = annotationAccent
    style['--dsh-texedit-highlight-accent'] = annotationAccent
  }
  // Fixed stock modes ignore Wallpaper Engine's panel tint so they stay
  // identical to DSH's own light/dark rendering.
  if (theme.stock) style['--dsh-texedit-control-bg'] = v.bg
  // Only the fixed DSH-matched light/dark themes pin the chrome background;
  // named palettes keep their original gutter-coloured chrome.
  if (v.chromeBg) style['--dsh-src-chrome-bg'] = v.chromeBg
  return style
}
