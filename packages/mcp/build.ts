/** Bundles the server into single files that need no node_modules, next to the built web app. */
import { cpSync, existsSync, rmSync, statSync } from 'node:fs'
import { build } from 'esbuild'

const at = (p: string) => new URL(p, import.meta.url).pathname
if (!existsSync(at('../web/dist-chat/calculator.html'))) throw new Error('Build @casion/web first: npm run build')
rmSync(at('./dist'), { recursive: true, force: true })
const shared = { outdir: at('./dist'), bundle: true, minify: true, format: 'esm', loader: { '.html': 'text' }, legalComments: 'none', logLevel: 'warning' } as const
await Promise.all([
  // Some bundled packages still call require().
  build({ ...shared, entryPoints: [at('./src/stdio.ts'), at('./src/http.ts')], platform: 'node', target: 'node22', banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } }),
  // Web standards only, for Workers, Vercel, Deno and the like.
  build({ ...shared, entryPoints: [at('./src/fetch.ts')], platform: 'browser', target: 'es2022', conditions: ['workerd', 'worker', 'browser'] }),
])
for (const f of ['stdio', 'http', 'fetch']) console.log(`dist/${f}.js ${(statSync(at(`./dist/${f}.js`)).size / 1024).toFixed(0)} kB`)
cpSync(at('../web/dist'), at('./dist/public'), { recursive: true })
