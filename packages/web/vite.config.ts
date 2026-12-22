import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js, which keeps every built file for use without a network. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const pub = new URL('./public/', import.meta.url)
      const files = [...Object.keys(bundle), ...readdirSync(pub)]
      const hash = createHash('sha256')
      for (const [f, b] of Object.entries(bundle)) hash.update(f).update(b.type === 'chunk' ? b.code : b.source)
      for (const f of readdirSync(pub)) hash.update(readFileSync(new URL(f, pub)))
      const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        .replace('__CACHE__', `casion-${hash.digest('hex').slice(0, 12)}`)
        .replace("['__FILES__']", JSON.stringify(['./', ...files.filter((f) => f !== 'index.html').map((f) => `./${f}`)]))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
})
