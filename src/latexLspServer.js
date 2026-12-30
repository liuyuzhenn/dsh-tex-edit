/**
 * A small, dependency-free LaTeX language server.
 *
 * It implements the subset of LSP needed by the source editor: initialize,
 * full-document sync and textDocument/completion. Completion data combines a
 * curated command set with labels, citations, file paths and user macros found
 * in the workspace.
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const MAX_FILE_SIZE = 2 * 1024 * 1024
const MAX_FILES = 2000
const WORKSPACE_CACHE_MS = 1200
const SKIPPED_DIRS = new Set(['node_modules', 'build', 'out', 'dist', '__pycache__'])
const supportedExtensions = new Set(['.tex', '.sty', '.cls', '.bib', '.bst', '.png', '.jpg', '.jpeg', '.pdf', '.eps', '.svg', '.mps'])
const sourceExtensions = new Set(['.tex', '.sty', '.cls'])
const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.pdf', '.eps', '.svg', '.mps'])

const COMMAND_SPECS = [
  ['\\part', 'part heading', '\\part{${1:title}}'],
  ['\\chapter', 'chapter heading', '\\chapter{${1:title}}'],
  ['\\section', 'section heading', '\\section{${1:title}}'],
  ['\\subsection', 'subsection heading', '\\subsection{${1:title}}'],
  ['\\subsubsection', 'subsubsection heading', '\\subsubsection{${1:title}}'],
  ['\\paragraph', 'paragraph heading', '\\paragraph{${1:title}}'],
  ['\\subparagraph', 'subparagraph heading', '\\subparagraph{${1:title}}'],
  ['\\title', 'document title', '\\title{${1:title}}'],
  ['\\author', 'document author', '\\author{${1:author}}'],
  ['\\date', 'document date', '\\date{${1:date}}'],
  ['\\maketitle', 'typeset the title'],
  ['\\tableofcontents', 'table of contents'],
  ['\\listoffigures', 'list of figures'],
  ['\\listoftables', 'list of tables'],
  ['\\appendix', 'appendix'],
  ['\\frontmatter', 'front matter'],
  ['\\mainmatter', 'main matter'],
  ['\\backmatter', 'back matter'],
  ['\\textbf', 'bold text', '\\textbf{${1:text}}'],
  ['\\textit', 'italic text', '\\textit{${1:text}}'],
  ['\\emph', 'emphasized text', '\\emph{${1:text}}'],
  ['\\underline', 'underlined text', '\\underline{${1:text}}'],
  ['\\texttt', 'monospace text', '\\texttt{${1:text}}'],
  ['\\textsf', 'sans-serif text', '\\textsf{${1:text}}'],
  ['\\textsc', 'small caps', '\\textsc{${1:text}}'],
  ['\\textrm', 'roman text', '\\textrm{${1:text}}'],
  ['\\textnormal', 'normal text', '\\textnormal{${1:text}}'],
  ['\\textsuperscript', 'superscript', '\\textsuperscript{${1:text}}'],
  ['\\textsubscript', 'subscript', '\\textsubscript{${1:text}}'],
  ['\\textcolor', 'colored text', '\\textcolor{${1:red}}{${2:text}}'],
  ['\\colorbox', 'colored box', '\\colorbox{${1:color}}{${2:text}}'],
  ['\\fbox', 'framed box', '\\fbox{${1:text}}'],
  ['\\footnote', 'footnote', '\\footnote{${1:text}}'],
  ['\\caption', 'caption', '\\caption{${1:caption}}'],
  ['\\label', 'label', '\\label{${1:label}}'],
  ['\\ref', 'reference', '\\ref{${1:label}}'],
  ['\\eqref', 'equation reference', '\\eqref{${1:label}}'],
  ['\\pageref', 'page reference', '\\pageref{${1:label}}'],
  ['\\autoref', 'automatic reference', '\\autoref{${1:label}}'],
  ['\\cref', 'clever reference', '\\cref{${1:label}}'],
  ['\\Cref', 'capitalized clever reference', '\\Cref{${1:label}}'],
  ['\\nameref', 'named reference', '\\nameref{${1:label}}'],
  ['\\hyperref', 'hyperlink', '\\hyperref[${1:label}]{${2:text}}'],
  ['\\href', 'hyperlink', '\\href{${1:url}}{${2:text}}'],
  ['\\url', 'URL', '\\url{${1:url}}'],
  ['\\cite', 'citation', '\\cite{${1:key}}'],
  ['\\citep', 'parenthetical citation', '\\citep{${1:key}}'],
  ['\\citet', 'textual citation', '\\citet{${1:key}}'],
  ['\\citealp', 'alphabetic citation', '\\citealp{${1:key}}'],
  ['\\citeauthor', 'citation author', '\\citeauthor{${1:key}}'],
  ['\\citeyear', 'citation year', '\\citeyear{${1:key}}'],
  ['\\citeyearpar', 'parenthetical citation year', '\\citeyearpar{${1:key}}'],
  ['\\nocite', 'include citation in bibliography', '\\nocite{${1:key}}'],
  ['\\parencite', 'parenthetical citation', '\\parencite{${1:key}}'],
  ['\\textcite', 'textual citation', '\\textcite{${1:key}}'],
  ['\\autocite', 'automatic citation', '\\autocite{${1:key}}'],
  ['\\footcite', 'footnote citation', '\\footcite{${1:key}}'],
  ['\\bibliography', 'bibliography file', '\\bibliography{${1:bib}}'],
  ['\\bibliographystyle', 'bibliography style', '\\bibliographystyle{${1:plain}}'],
  ['\\addbibresource', 'BibTeX resource', '\\addbibresource{${1:references.bib}}'],
  ['\\printbibliography', 'print bibliography'],
  ['\\includegraphics', 'image', '\\includegraphics{${1:file}}'],
  ['\\input', 'input file', '\\input{${1:file}}'],
  ['\\include', 'include file', '\\include{${1:file}}'],
  ['\\subfile', 'subfile', '\\subfile{${1:file}}'],
  ['\\usepackage', 'package', '\\usepackage{${1:package}}'],
  ['\\RequirePackage', 'required package', '\\RequirePackage{${1:package}}'],
  ['\\documentclass', 'document class', '\\documentclass{${1:article}}'],
  ['\\begin', 'begin environment', '\\begin{${1:environment}}\n  ${2}\n\\end{${1:environment}}'],
  ['\\end', 'end environment', '\\end{${1:environment}}'],
  ['\\frac', 'fraction', '\\frac{${1:numerator}}{${2:denominator}}'],
  ['\\dfrac', 'display fraction', '\\dfrac{${1:numerator}}{${2:denominator}}'],
  ['\\tfrac', 'text fraction', '\\tfrac{${1:numerator}}{${2:denominator}}'],
  ['\\sqrt', 'square root', '\\sqrt{${1:x}}'],
  ['\\mathbf', 'bold math', '\\mathbf{${1:x}}'],
  ['\\mathrm', 'roman math', '\\mathrm{${1:x}}'],
  ['\\mathcal', 'calligraphic math', '\\mathcal{${1:X}}'],
  ['\\mathbb', 'blackboard bold', '\\mathbb{${1:R}}'],
  ['\\mathfrak', 'Fraktur math', '\\mathfrak{${1:g}}'],
  ['\\mathscr', 'script math', '\\mathscr{${1:X}}'],
  ['\\operatorname', 'operator name', '\\operatorname{${1:name}}'],
  ['\\binom', 'binomial coefficient', '\\binom{${1:n}}{${2:k}}'],
  ['\\overline', 'overline', '\\overline{${1:x}}'],
  ['\\widehat', 'wide hat', '\\widehat{${1:x}}'],
  ['\\widetilde', 'wide tilde', '\\widetilde{${1:x}}'],
  ['\\vec', 'vector', '\\vec{${1:v}}'],
  ['\\dot', 'time derivative', '\\dot{${1:x}}'],
  ['\\ddot', 'second time derivative', '\\ddot{${1:x}}'],
  ['\\text', 'text in math', '\\text{${1:text}}'],
  ['\\item', 'list item'],
  ['\\vspace', 'vertical space', '\\vspace{${1:1em}}'],
  ['\\hspace', 'horizontal space', '\\hspace{${1:1em}}'],
  ['\\multicolumn', 'multicolumn cell', '\\multicolumn{${1:n}}{${2:c}}{${3:content}}'],
  ['\\multirow', 'multirow cell', '\\multirow{${1:n}}{${2:width}}{${3:content}}'],
  ['\\newcommand', 'define command', '\\newcommand{\\${1:name}}{${2:definition}}'],
  ['\\renewcommand', 'redefine command', '\\renewcommand{\\${1:name}}{${2:definition}}'],
  ['\\providecommand', 'define command if missing', '\\providecommand{\\${1:name}}{${2:definition}}'],
  ['\\DeclareMathOperator', 'declare math operator', '\\DeclareMathOperator{\\${1:name}}{${2:text}}'],
  ['\\newenvironment', 'define environment', '\\newenvironment{${1:name}}{${2:begin}}{${3:end}}'],
  ['\\newtheorem', 'define theorem', '\\newtheorem{${1:environment}}{${2:Title}}'],
  ['\\setlength', 'set length', '\\setlength{\\${1:length}}{${2:value}}'],
  ['\\setcounter', 'set counter', '\\setcounter{${1:counter}}{${2:value}}'],
  ['\\addtocounter', 'increment counter', '\\addtocounter{${1:counter}}{${2:value}}'],
]

const PLAIN_COMMANDS = new Set([
  'appendix', 'frontmatter', 'mainmatter', 'backmatter', 'maketitle', 'tableofcontents',
  'listoffigures', 'listoftables', 'printbibliography', 'item',
  'newline', 'linebreak', 'pagebreak', 'clearpage', 'cleardoublepage', 'newpage',
  'noindent', 'centering', 'raggedright', 'raggedleft', 'vfill', 'hfill',
  'hline', 'toprule', 'midrule', 'bottomrule',
  'tiny', 'scriptsize', 'footnotesize', 'small', 'normalsize', 'large', 'Large', 'LARGE', 'huge', 'Huge',
  'displaystyle', 'textstyle', 'scriptstyle', 'limits', 'nolimits',
  'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr',
])

const MATH_COMMANDS = [
  'sum', 'prod', 'coprod', 'int', 'iint', 'iiint', 'oint',
  'lim', 'limsup', 'liminf', 'sup', 'inf', 'max', 'min', 'arg', 'det', 'dim', 'ker', 'deg', 'gcd', 'hom',
  'exp', 'log', 'ln', 'lg', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'coth', 'bmod', 'pmod',
  'partial', 'nabla', 'infty', 'hbar', 'ell', 'prime', 'times', 'cdot', 'cdots', 'ldots', 'dots',
  'div', 'pm', 'mp', 'leq', 'geq', 'neq', 'approx', 'sim', 'simeq', 'cong', 'equiv', 'propto',
  'in', 'notin', 'subset', 'supset', 'subseteq', 'supseteq', 'cup', 'cap', 'setminus',
  'forall', 'exists', 'nexists', 'land', 'lor', 'neg', 'implies', 'iff',
  'rightarrow', 'leftarrow', 'Rightarrow', 'Leftarrow', 'leftrightarrow', 'Leftrightarrow', 'mapsto', 'to',
  'langle', 'rangle', 'lfloor', 'rfloor', 'lceil', 'rceil', 'vert', 'Vert', 'mid', 'parallel', 'perp',
]

const GREEK_COMMANDS = [
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta',
  'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho',
  'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
]

const ENVIRONMENTS = [
  'document', 'abstract', 'itemize', 'enumerate', 'description', 'figure', 'figure*', 'table', 'table*',
  'tabular', 'tabularx', 'longtable', 'equation', 'equation*', 'align', 'align*', 'alignat', 'alignat*',
  'gather', 'gather*', 'multline', 'multline*', 'cases', 'matrix', 'pmatrix', 'bmatrix', 'Bmatrix',
  'vmatrix', 'Vmatrix', 'smallmatrix', 'center', 'flushleft', 'flushright', 'quote', 'quotation', 'verse',
  'verbatim', 'verbatim*', 'lstlisting', 'minted', 'theorem', 'lemma', 'proposition', 'corollary',
  'definition', 'remark', 'example', 'proof', 'algorithm', 'algorithm*', 'algorithmic', 'tikzpicture',
  'minipage', 'subfigure', 'subtable', 'wrapfigure', 'wraptable', 'frame', 'columns', 'column',
]

const PACKAGES = [
  'amsmath', 'amssymb', 'amsthm', 'amsfonts', 'mathtools', 'bm', 'physics', 'siunitx',
  'graphicx', 'xcolor', 'float', 'subcaption', 'caption', 'wrapfig', 'booktabs', 'multirow',
  'array', 'tabularx', 'longtable', 'threeparttable', 'makecell', 'diagbox', 'pifont',
  'enumitem', 'listings', 'minted', 'algorithm', 'algorithmic', 'algorithm2e', 'tikz', 'pgfplots',
  'hyperref', 'cleveref', 'url', 'biblatex', 'natbib', 'cite', 'doi',
  'geometry', 'fancyhdr', 'titlesec', 'tocloft', 'setspace', 'parskip', 'indentfirst',
  'fontspec', 'unicode-math', 'polyglossia', 'ctex', 'xeCJK', 'lmodern', 'times', 'newtxtext', 'newtxmath',
  'mathpazo', 'libertine', 'microtype', 'lipsum', 'blindtext', 'showframe', 'standalone',
]

const CLASSES = [
  'article', 'report', 'book', 'letter', 'minimal', 'standalone',
  'scrartcl', 'scrreprt', 'scrbook', 'scrlttr2', 'beamer', 'IEEEtran', 'acmart', 'revtex4-2',
  'ctexart', 'ctexrep', 'ctexbook', 'memoir',
]

const REF_COMMANDS = new Set([
  'ref', 'eqref', 'pageref', 'autoref', 'cref', 'Cref', 'nameref', 'vref', 'labelcref', 'cpageref',
])
const CITE_COMMANDS = new Set([
  'cite', 'citep', 'citet', 'citealt', 'citealp', 'citeauthor', 'citeyear', 'citeyearpar',
  'citetext', 'citenum', 'citeurl', 'citedate', 'citetitle', 'citealias',
  'Citep', 'Citet', 'Citealt', 'Citealp', 'Citeauthor',
  'nocite',
  'parencite', 'Parencite', 'textcite', 'Textcite', 'autocite', 'Autocite',
  'footcite', 'Footcite', 'footcitetext', 'smartcite', 'Smartcite', 'supercite',
  'fullcite', 'footfullcite',
  'cites', 'parencites', 'Parencites', 'textcites', 'Textcites', 'autocites', 'Autocites',
  'footcites', 'Footcites', 'footcitetexts', 'smartcites', 'Smartcites', 'supercites',
  'volcite', 'volcites', 'pvolcite', 'tvolcite', 'avolcite', 'fvolcite', 'svolcite',
])
const PACKAGE_COMMANDS = new Set(['usepackage', 'RequirePackage'])
const CLASS_COMMANDS = new Set(['documentclass'])
const FILE_COMMANDS = new Map([
  ['input', { extensions: new Set(['.tex']), strip: '.tex', detail: 'TeX file' }],
  ['include', { extensions: new Set(['.tex']), strip: '.tex', detail: 'TeX file' }],
  ['subfile', { extensions: new Set(['.tex']), strip: null, detail: 'TeX file' }],
  ['includegraphics', { extensions: imageExtensions, strip: null, detail: 'image' }],
  ['bibliography', { extensions: new Set(['.bib']), strip: '.bib', detail: 'BibTeX file' }],
  ['addbibresource', { extensions: new Set(['.bib']), strip: null, detail: 'BibTeX file' }],
  ['bibliographystyle', { extensions: new Set(['.bst']), strip: '.bst', detail: 'BibTeX style' }],
])

const commandItems = (() => {
  const seen = new Set()
  const items = []
  for (const [label, detail, snippet] of COMMAND_SPECS) {
    if (seen.has(label)) continue
    seen.add(label)
    items.push({ label, detail, snippet: snippet ?? null })
  }
  for (const name of PLAIN_COMMANDS) {
    const label = `\\${name}`
    if (seen.has(label)) continue
    seen.add(label)
    items.push({ label, detail: 'LaTeX command', snippet: null })
  }
  for (const name of MATH_COMMANDS) {
    const label = `\\${name}`
    if (seen.has(label)) continue
    seen.add(label)
    items.push({ label, detail: 'math command', snippet: null })
  }
  for (const name of GREEK_COMMANDS) {
    const label = `\\${name}`
    if (seen.has(label)) continue
    seen.add(label)
    items.push({ label, detail: 'Greek letter', snippet: null })
  }
  return items
})()

const environmentItems = ENVIRONMENTS.map(name => ({ label: name, detail: 'environment' }))
const documents = new Map()
let workspaceRoot = null
let workspaceCache = null
let workspaceCacheAt = 0
let shutdownRequested = false

function pathKey(value) {
  const resolved = path.resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function offsetAt(text, position) {
  const targetLine = Number.isInteger(position?.line) ? Math.max(0, position.line) : 0
  const targetCharacter = Number.isInteger(position?.character) ? Math.max(0, position.character) : 0
  let start = 0
  for (let line = 0; line < targetLine; line++) {
    const next = text.indexOf('\n', start)
    if (next < 0) return text.length
    start = next + 1
  }
  const next = text.indexOf('\n', start)
  const end = next < 0 ? text.length : next
  return Math.min(end, start + targetCharacter)
}

function positionAt(text, offset) {
  const before = text.slice(0, Math.max(0, Math.min(text.length, offset)))
  const lastNewline = before.lastIndexOf('\n')
  return {
    line: before.split('\n').length - 1,
    character: offset - (lastNewline + 1),
  }
}

function uriPath(uri) {
  try {
    return path.resolve(fileURLToPath(uri))
  } catch {
    return null
  }
}

function readTextFile(file) {
  try {
    const stat = fs.statSync(file)
    if (!stat.isFile() || stat.size > MAX_FILE_SIZE) return null
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function parseSource(text) {
  const labels = []
  const commands = []
  const environments = []
  const citations = []
  for (const match of text.matchAll(/\\label\s*\{([^{}]+)\}/g)) {
    const value = match[1].trim()
    if (value.length > 0) labels.push(value)
  }
  for (const match of text.matchAll(/\\(?:newcommand|renewcommand|providecommand|DeclareRobustCommand)\*?\s*\{?\s*\\([A-Za-z@]+)/g)) {
    commands.push(match[1])
  }
  for (const match of text.matchAll(/\\DeclareMathOperator\*?\s*\{\s*\\([A-Za-z@]+)/g)) {
    commands.push(match[1])
  }
  for (const match of text.matchAll(/\\NewDocumentCommand\s*\{\s*\\([A-Za-z@]+)/g)) {
    commands.push(match[1])
  }
  for (const match of text.matchAll(/\\def\s*\\([A-Za-z@]+)/g)) {
    commands.push(match[1])
  }
  for (const match of text.matchAll(/\\newenvironment\*?\s*\{\s*([^{}]+?)\s*\}/g)) {
    const value = match[1].trim()
    if (value.length > 0) environments.push(value)
  }
  for (const match of text.matchAll(/\\bibitem(?:\[[^\]]*\])?\s*\{([^{}]+)\}/g)) {
    const value = match[1].trim()
    if (value.length > 0) citations.push(value)
  }
  return { labels, commands, environments, citations }
}

function parseBib(text) {
  const citations = []
  for (const match of text.matchAll(/@([A-Za-z]+)\s*\{\s*([^,\s]+)\s*,/g)) {
    if (/^(string|preamble|comment)$/i.test(match[1])) continue
    citations.push(match[2])
  }
  return citations
}

function listWorkspaceFiles(root) {
  const files = []
  const walk = (directory, depth) => {
    if (depth > 5 || files.length >= MAX_FILES) return
    let entries
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (files.length >= MAX_FILES) break
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
      const full = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name.toLowerCase())) walk(full, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      const extension = path.extname(entry.name).toLowerCase()
      if (!supportedExtensions.has(extension)) continue
      files.push({
        path: path.resolve(full),
        relative: path.relative(root, full).split(path.sep).join('/'),
        extension,
      })
    }
  }
  walk(root, 0)
  files.sort((left, right) => left.relative.localeCompare(right.relative))
  return files
}

function buildWorkspaceData(root) {
  const files = listWorkspaceFiles(root)
  const labels = []
  const commands = []
  const environments = []
  const citations = []
  for (const file of files) {
    if (sourceExtensions.has(file.extension)) {
      const text = readTextFile(file.path)
      if (text === null) continue
      const parsed = parseSource(text)
      for (const label of parsed.labels) labels.push({ label, file: file.path })
      for (const command of parsed.commands) commands.push({ name: command, file: file.path })
      for (const environment of parsed.environments) environments.push({ name: environment, file: file.path })
      for (const citation of parsed.citations) citations.push({ label: citation, file: file.path })
    } else if (file.extension === '.bib') {
      const text = readTextFile(file.path)
      if (text === null) continue
      for (const citation of parseBib(text)) citations.push({ label: citation, file: file.path })
    }
  }
  return { files, labels, commands, environments, citations }
}

function workspaceDataFor(currentPath, currentText) {
  const now = Date.now()
  const root = workspaceRoot
  if (root === null) return { files: [], labels: [], commands: [], environments: [], citations: [] }
  if (workspaceCache === null || workspaceCacheAt + WORKSPACE_CACHE_MS < now || workspaceCache.root !== root) {
    workspaceCache = { root, ...buildWorkspaceData(root) }
    workspaceCacheAt = now
  }
  const key = pathKey(currentPath)
  const notCurrent = item => pathKey(item.file) !== key
  const parsed = parseSource(currentText)
  return {
    files: workspaceCache.files,
    labels: [
      ...workspaceCache.labels.filter(notCurrent),
      ...parsed.labels.map(label => ({ label, file: currentPath })),
    ],
    commands: [
      ...workspaceCache.commands.filter(notCurrent),
      ...parsed.commands.map(name => ({ name, file: currentPath })),
    ],
    environments: [
      ...workspaceCache.environments.filter(notCurrent),
      ...parsed.environments.map(name => ({ name, file: currentPath })),
    ],
    citations: [
      ...workspaceCache.citations.filter(notCurrent),
      ...parsed.citations.map(label => ({ label, file: currentPath })),
    ],
  }
}

function isInComment(text, offset) {
  const lineStart = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1
  for (let index = lineStart; index < offset; index++) {
    if (text[index] !== '%') continue
    let backslashes = 0
    for (let cursor = index - 1; cursor >= lineStart && text[cursor] === '\\'; cursor--) backslashes++
    if (backslashes % 2 === 0) return true
  }
  return false
}

function completionContext(text, offset) {
  if (isInComment(text, offset)) return null
  const before = text.slice(0, offset)
  const command = /(?:^|[^\\])(\\[A-Za-z@]*)$/.exec(before)
  if (command !== null) {
    return {
      kind: 'command',
      from: offset - command[1].length,
      nextChar: text[offset] ?? '',
    }
  }
  const open = before.lastIndexOf('{')
  const close = before.lastIndexOf('}')
  if (open <= close) return null
  const head = before.slice(0, open)
  const environment = /\\(begin|end)\s*$/.exec(head)
  if (environment !== null) {
    return {
      kind: environment[1] === 'begin' ? 'environment' : 'environment-end',
      from: open + 1,
      nextChar: text[offset] ?? '',
    }
  }
  const argument = /\\([A-Za-z@]+)\*?(?:\s*\[[^\]]*\])*\s*$/.exec(head)
  if (argument === null) return null
  const name = argument[1]
  let kind = null
  if (REF_COMMANDS.has(name)) kind = 'label'
  else if (CITE_COMMANDS.has(name)) kind = 'citation'
  else if (PACKAGE_COMMANDS.has(name)) kind = 'package'
  else if (CLASS_COMMANDS.has(name)) kind = 'class'
  else if (FILE_COMMANDS.has(name)) kind = 'file'
  if (kind === null) return null
  let from = open + 1
  if (kind === 'label' || kind === 'citation') {
    const comma = before.slice(from).lastIndexOf(',')
    if (comma >= 0) from += comma + 1
  }
  while (from < offset && /\s/.test(text[from])) from++
  return { kind, command: name, from, nextChar: text[offset] ?? '' }
}

function sourceItems(data, currentPath) {
  const seen = new Set()
  const items = []
  for (const entry of commandItems) {
    if (seen.has(entry.label)) continue
    seen.add(entry.label)
    items.push(entry)
  }
  for (const entry of data.commands) {
    const label = `\\${entry.name}`
    if (seen.has(label)) continue
    seen.add(label)
    items.push({ label, detail: 'user command', snippet: null })
  }
  return items
}

function environmentSuggestions(data, context) {
  const seen = new Set()
  const items = []
  const add = name => {
    if (seen.has(name)) return
    seen.add(name)
    let snippet = null
    if (context.kind === 'environment' && context.nextChar !== '}') {
      snippet = `${name}}\n  ${'${1}'}\n\\end{${name}}`
    }
    items.push({ label: name, detail: 'environment', snippet })
  }
  for (const entry of environmentItems) add(entry.label)
  for (const entry of data.environments) add(entry.name)
  return items
}

function fileItems(data, currentPath, command, context) {
  const spec = FILE_COMMANDS.get(command)
  if (spec === undefined) return []
  const key = pathKey(currentPath)
  return data.files
    .filter(file => spec.extensions.has(file.extension) && pathKey(file.path) !== key)
    .map(file => {
      const label = spec.strip !== null && file.relative.endsWith(spec.strip)
        ? file.relative.slice(0, -spec.strip.length)
        : file.relative
      return { label, insertText: label, detail: spec.detail, snippet: null }
    })
}

function completionItems(text, offset, currentPath) {
  const context = completionContext(text, offset)
  if (context === null) return { from: offset, items: [] }
  const data = workspaceDataFor(currentPath, text)
  let entries = []
  if (context.kind === 'command') {
    entries = sourceItems(data, currentPath)
  } else if (context.kind === 'environment' || context.kind === 'environment-end') {
    entries = environmentSuggestions(data, context)
  } else if (context.kind === 'label') {
    const seen = new Set()
    entries = data.labels.filter(entry => {
      if (seen.has(entry.label)) return false
      seen.add(entry.label)
      return true
    }).map(entry => ({
      label: entry.label,
      insertText: entry.label,
      detail: `label · ${path.relative(workspaceRoot ?? currentPath, entry.file).split(path.sep).join('/') || path.basename(entry.file)}`,
      snippet: null,
    }))
  } else if (context.kind === 'citation') {
    const seen = new Set()
    entries = data.citations.filter(entry => {
      if (seen.has(entry.label)) return false
      seen.add(entry.label)
      return true
    }).map(entry => ({
      label: entry.label,
      insertText: entry.label,
      detail: `citation · ${path.basename(entry.file)}`,
      snippet: null,
    }))
  } else if (context.kind === 'package') {
    const names = new Set(PACKAGES)
    for (const file of data.files) {
      if (file.extension === '.sty') names.add(path.basename(file.relative, '.sty'))
    }
    entries = [...names].map(label => ({ label, insertText: label, detail: 'package', snippet: null }))
  } else if (context.kind === 'class') {
    const names = new Set(CLASSES)
    for (const file of data.files) {
      if (file.extension === '.cls') names.add(path.basename(file.relative, '.cls'))
    }
    entries = [...names].map(label => ({ label, insertText: label, detail: 'document class', snippet: null }))
  } else if (context.kind === 'file') {
    entries = fileItems(data, currentPath, context.command, context)
  }
  const start = positionAt(text, context.from)
  const end = positionAt(text, offset)
  const items = entries.map(entry => {
    const snippet = entry.snippet ?? null
    let kind = 14
    if (snippet !== null) kind = 15
    else if (context.kind === 'file') kind = 17
    else if (context.kind === 'label' || context.kind === 'citation') kind = 18
    else if (context.kind === 'package' || context.kind === 'class') kind = 9
    return {
      label: entry.label,
      kind,
      detail: entry.detail,
      insertTextFormat: snippet !== null ? 2 : 1,
      textEdit: {
        range: { start, end },
        newText: snippet !== null ? snippet : (entry.insertText ?? entry.label),
      },
      filterText: entry.label,
    }
  })
  return { from: context.from, items }
}

function send(message) {
  const payload = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }), 'utf8')
  process.stdout.write(`Content-Length: ${payload.length}\r\n\r\n`)
  process.stdout.write(payload)
}

function reply(id, result) {
  send({ id, result })
}

function replyError(id, code, message) {
  send({ id, error: { code, message } })
}

function handle(message) {
  if (message === null || typeof message !== 'object') return
  const method = message.method
  if (method === 'initialize') {
    const rootUri = message.params?.rootUri ?? message.params?.workspaceFolders?.[0]?.uri ?? null
    workspaceRoot = rootUri === null ? null : uriPath(rootUri)
    reply(message.id, {
      capabilities: {
        textDocumentSync: { openClose: true, change: 1 },
        completionProvider: {
          triggerCharacters: ['\\', '{', ',', '/'],
          resolveProvider: false,
        },
      },
      serverInfo: { name: 'dsh-tex-edit-latex-lsp', version: '0.2.0' },
    })
    return
  }
  if (method === 'initialized') return
  if (method === 'shutdown') {
    shutdownRequested = true
    reply(message.id, null)
    return
  }
  if (method === 'exit') {
    process.exit(shutdownRequested ? 0 : 1)
  }
  if (method === 'textDocument/didOpen') {
    const document = message.params?.textDocument
    if (typeof document?.uri === 'string' && typeof document?.text === 'string') {
      documents.set(document.uri, { text: document.text, version: Number.isInteger(document.version) ? document.version : 0 })
    }
    return
  }
  if (method === 'textDocument/didChange') {
    const document = message.params?.textDocument
    const changes = message.params?.contentChanges
    if (typeof document?.uri === 'string' && Array.isArray(changes) && typeof changes[0]?.text === 'string') {
      documents.set(document.uri, {
        text: changes[0].text,
        version: Number.isInteger(document.version) ? document.version : 0,
      })
    }
    return
  }
  if (method === 'textDocument/didClose') {
    const uri = message.params?.textDocument?.uri
    if (typeof uri === 'string') documents.delete(uri)
    return
  }
  if (method === 'textDocument/completion') {
    if (message.id === undefined) return
    const uri = message.params?.textDocument?.uri
    const currentPath = typeof uri === 'string' ? uriPath(uri) : null
    if (currentPath === null) {
      reply(message.id, { isIncomplete: false, items: [] })
      return
    }
    const document = typeof uri === 'string' ? documents.get(uri) : null
    const text = document?.text ?? readTextFile(currentPath)
    if (text === null || text === undefined) {
      reply(message.id, { isIncomplete: false, items: [] })
      return
    }
    const offset = offsetAt(text, message.params?.position)
    const result = completionItems(text, offset, currentPath)
    reply(message.id, { isIncomplete: false, items: result.items })
    return
  }
  if (message.id !== undefined && message.method !== undefined) {
    replyError(message.id, -32601, `Method not found: ${method}`)
  }
}

let buffer = Buffer.alloc(0)
process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk])
  while (true) {
    const headerEnd = buffer.indexOf('\r\n\r\n')
    if (headerEnd < 0) return
    const header = buffer.subarray(0, headerEnd).toString('ascii')
    const length = /Content-Length:\s*(\d+)/i.exec(header)
    if (length === null) {
      buffer = buffer.subarray(headerEnd + 4)
      continue
    }
    const bodyStart = headerEnd + 4
    const bodyEnd = bodyStart + Number(length[1])
    if (buffer.length < bodyEnd) return
    const body = buffer.subarray(bodyStart, bodyEnd).toString('utf8')
    buffer = buffer.subarray(bodyEnd)
    let message
    try {
      message = JSON.parse(body)
    } catch {
      continue
    }
    handle(message)
  }
})
process.stdin.on('end', () => {
  process.exit(shutdownRequested ? 0 : 0)
})
