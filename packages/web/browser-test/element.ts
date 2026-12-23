/** The calculator element on someone else's page: it arrives, works, and leaves nothing behind. */
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium, type Browser } from 'playwright'
import { afterAll, beforeAll, expect, it } from 'vitest'

let browser: Browser
let code: string
beforeAll(async () => {
  const r = await build({
    stdin: { contents: `import { Machine } from '@casion/engine'; import { Calculator } from './calculator.ts'; Object.assign(window, { Machine, Calculator })`, resolveDir: fileURLToPath(new URL('../src', import.meta.url)) },
    bundle: true, format: 'iife', write: false, logLevel: 'warning',
  })
  code = r.outputFiles[0].text
  browser = await chromium.launch()
})
afterAll(() => browser?.close())

it('stops its timers and page listeners when destroyed', async () => {
  const p = await browser.newPage()
  p.on('pageerror', (e) => { throw e })
  await p.setContent('<!doctype html><div id="host"></div>')
  await p.addScriptTag({ content: code })
  const r = await p.evaluate(() => {
    const w = window as any
    const running = new Set<number>()
    const listening = new Set<string>()
    const { setInterval: every, clearInterval: stop, addEventListener: listen } = w
    w.setInterval = (...a: any[]) => { const id = every.apply(w, a); running.add(id); return id }
    w.clearInterval = (id: number) => { running.delete(id); stop.call(w, id) }
    w.addEventListener = (type: string, f: any, o?: any) => {
      listening.add(type)
      o?.signal?.addEventListener('abort', () => listening.delete(type))
      listen.call(w, type, f, o)
    }
    const host = document.querySelector('#host')!
    const c = new w.Calculator(host, { machine: new w.Machine(), screenLabel: 'Screen' })
    for (const k of ['1', '+', '2', '=']) c.press(k)
    const before = { text: c.resultText(), running: running.size, listening: listening.size }
    c.destroy()
    return { before, after: { running: running.size, listening: listening.size, html: host.innerHTML } }
  })
  expect(r).toEqual({ before: { text: '3', running: 1, listening: 3 }, after: { running: 0, listening: 0, html: '' } })
  await p.close()
})
