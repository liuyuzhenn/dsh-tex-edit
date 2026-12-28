/** Curated source-editor fonts, kept as font-family fallback lists without a generic family. */
export const SOURCE_LATIN_FONT_KEY = 'dsh-tex-edit:font-latin'
export const SOURCE_CJK_FONT_KEY = 'dsh-tex-edit:font-cjk'

export const SOURCE_LATIN_FONTS = [
  { id: 'consolas', label: 'Consolas', family: "Consolas, 'Cascadia Mono', 'SFMono-Regular'" },
  { id: 'cascadia-mono', label: 'Cascadia Mono', family: "'Cascadia Mono', Consolas, 'SFMono-Regular'" },
  { id: 'cascadia-code', label: 'Cascadia Code', family: "'Cascadia Code', Consolas, 'SFMono-Regular'" },
  { id: 'courier-new', label: 'Courier New', family: "'Courier New', Consolas, 'SFMono-Regular'" },
  { id: 'lucida-console', label: 'Lucida Console', family: "'Lucida Console', Consolas, 'SFMono-Regular'" },
  { id: 'dejavu-sans-mono', label: 'DejaVu Sans Mono', family: "'DejaVu Sans Mono', 'DejaVuSansM Nerd Font Mono', Consolas" },
]

export const SOURCE_CJK_FONTS = [
  { id: 'microsoft-yahei', label: '微软雅黑', family: "'Microsoft YaHei', 'Microsoft YaHei UI', 'PingFang SC', 'Noto Sans SC'" },
  { id: 'dengxian', label: '等线', family: "DengXian, 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC'" },
  { id: 'simhei', label: '黑体', family: "SimHei, 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC'" },
  { id: 'simsun', label: '宋体', family: "SimSun, NSimSun, 'Songti SC', 'Noto Serif SC'" },
  { id: 'kaiti', label: '楷体', family: "KaiTi, STKaiti, 'Kaiti SC', 'Songti SC'" },
  { id: 'fangsong', label: '仿宋', family: "FangSong, STFangsong, 'Songti SC'" },
  { id: 'noto-sans-sc', label: 'Noto Sans SC', family: "'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC'" },
  { id: 'noto-serif-sc', label: 'Noto Serif SC', family: "'Noto Serif SC', 'Songti SC', SimSun" },
]

export function sourceFontById(fonts, id) {
  return fonts.find(font => font.id === id) ?? fonts[0]
}
