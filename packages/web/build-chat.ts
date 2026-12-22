/** Builds the in-chat calculator as one self-contained HTML file: chat hosts load it without a network. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const at = (p: string) => new URL(p, import.meta.url).pathname
const out = await build({
  stdin: { contents: `import './src/calculator.css'; import './src/chat.css'; import './src/chat.ts'`, resolveDir: at('.') },
  bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, outdir: 'out', legalComments: 'none', logLevel: 'warning',
})
const file = (ext: string) => out.outputFiles.find((f) => f.path.endsWith(ext))!.text
// "</script" inside the code would end the element early.
const js = file('.js').replaceAll('</script', '<\\/script')
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>casion calculator</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${file('.css')}</style></head><body><script>${js}</script></body></html>`
mkdirSync(at('./dist-chat'), { recursive: true })
writeFileSync(at('./dist-chat/calculator.html'), html)
console.log(`dist-chat/calculator.html ${(html.length / 1024).toFixed(0)} kB`)
