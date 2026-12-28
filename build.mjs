import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
const plugin = process.env.DSH_TEX_EDIT_PLUGIN_DIR
  ? path.resolve(process.env.DSH_TEX_EDIT_PLUGIN_DIR)
  : here
const pdfRoot = process.env.PDFJS_DIST
  ? path.resolve(process.env.PDFJS_DIST)
  : path.join(plugin, 'node_modules', 'pdfjs-dist')
const PACKAGE_ID = 'dsh-tex-edit'

function base64Files(directory, accept) {
  const result = {}
  for (const name of fs.readdirSync(path.join(pdfRoot, directory)).sort()) {
    if (!accept(name)) continue
    result[name] = fs.readFileSync(path.join(pdfRoot, directory, name)).toString('base64')
  }
  return result
}

const assets = {
  cMapUrl: base64Files('cmaps', name => name.endsWith('.bcmap')),
  standardFontDataUrl: base64Files('standard_fonts', name => name.endsWith('.pfb') || name.endsWith('.ttf')),
  wasmUrl: base64Files('wasm', name => !name.startsWith('LICENSE')),
}
const workerSource = fs.readFileSync(path.join(pdfRoot, 'build', 'pdf.worker.min.mjs'), 'utf8')

const result = await esbuild.build({
  entryPoints: [path.join(plugin, 'src', 'client.jsx')],
  absWorkingDir: here,
  alias: {
    'pdfjs-dist': path.join(pdfRoot, 'build', 'pdf.mjs'),
  },
  nodePaths: [path.join(here, 'node_modules')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: ['chrome124'],
  external: ['react'],
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  define: {
    __PDFJS_WORKER_SOURCE__: JSON.stringify(workerSource),
    __PDFJS_ASSETS_B64__: JSON.stringify(assets),
  },
  legalComments: 'none',
  minifySyntax: false,
  minifyWhitespace: false,
  minifyIdentifiers: false,
  logLevel: 'info',
})

const code = result.outputFiles[0].text
const wrapped = [
  '/* Built from plugins/dsh-tex-edit/src with esbuild and pdfjs-dist 6.3.289. */',
  `window.__ModuleLoader__.load({ id: ${JSON.stringify(PACKAGE_ID)}, factory(require) {`,
  '  const module = { exports: {} };',
  '  const exports = module.exports;',
  code,
  '  return module.exports.default ?? module.exports;',
  '} });',
  '',
].join('\n')
fs.writeFileSync(path.join(plugin, 'client.js'), wrapped)
console.log(`wrote ${path.join(plugin, 'client.js')} (${(wrapped.length / 1024 / 1024).toFixed(2)} MiB)`)
console.log('assets', Object.fromEntries(Object.entries(assets).map(([kind, map]) => [kind, Object.keys(map).length])))
