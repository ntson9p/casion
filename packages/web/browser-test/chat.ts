/** The in-chat calculator inside a small chat host built on the official host library. */
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { Session, readScreen, type KeyId } from '@casion/engine'

const page = readFileSync(new URL('../dist-chat/calculator.html', import.meta.url), 'utf8')
// What chat apps enforce by default: no network, no eval.
const strict = page.replace('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">`)

const HOST = `
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge'
window.start = async (html, result, viewState) => {
  window.updates = []; window.sizes = []; window.views = []
  const f = document.createElement('iframe')
  f.sandbox = 'allow-scripts'
  f.style.cssText = 'width:100%;border:0'
  document.body.append(f)
  const b = new AppBridge(null, { name: 'test-chat', version: '1' }, { updateModelContext: { text: {} }, viewState: { maxBytes: 65536 } }, { hostContext: { theme: 'light', displayMode: 'inline', viewState: viewState ?? null } })
  b.onupdatemodelcontext = async (p) => { window.updates.push(p); return {} }
  b.onsetviewstate = async (p) => { window.views.push(p.state); return {} }
  b.onsizechange = (p) => { window.sizes.push(p); if (p.height) f.style.height = p.height + 'px' }
  const ready = new Promise((ok) => { b.oninitialized = ok })
  await b.connect(new PostMessageTransport(f.contentWindow, f.contentWindow))
  f.srcdoc = html
  await ready
  await b.sendToolInput({ arguments: {} })
  await b.sendToolResult(result)
}`
let browser: Browser
let host: string
beforeAll(async () => {
  const r = await build({ stdin: { contents: HOST, resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, format: 'iife', write: false, logLevel: 'warning' })
  host = r.outputFiles[0].text
  browser = await chromium.launch()
})
afterAll(() => browser?.close())

async function chat(session: Session, viewState?: object): Promise<Page> {
  const p = await browser.newPage({ viewport: { width: 420, height: 800 }, deviceScaleFactor: 2 })
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => { throw e })
  await p.setContent('<!doctype html><body style="margin:0"></body>')
  await p.addScriptTag({ content: host })
  await p.evaluate(([h, r, v]) => (window as any).start(h, r, v), [strict, { content: [], structuredContent: { calculator_id: session.id } }, viewState] as const)
  return p
}

it('shows what the agent calculated, and reports what the user does next', async () => {
  const s = new Session(7).press(['1', 'FRAC', '3', 'RIGHT', '+', '1', 'FRAC', '4', '='])
  const p = await chat(s)
  const f = p.frameLocator('iframe')
  await expect.poll(() => f.locator('[aria-live]').textContent()).toBe('7/12')
  for (const k of ['*', '2', '=']) await f.locator(`[data-key="${k}"]`).click()
  expect(await f.locator('[aria-live]').textContent()).toBe('7/6')
  // It reports when the user pauses. On a slow machine that can also be between two of these keys, so the last report counts.
  await expect.poll(() => p.evaluate(() => (window as any).updates.at(-1)?.content[0].text), { timeout: 5000 }).toContain('7/6')
  const u = await p.evaluate(() => (window as any).updates.at(-1))
  // The id it reports is a working calculator in the same state.
  expect(readScreen(Session.open(u.structuredContent.calculator_id).machine).result).toBe('7/6')
  await expect.poll(() => p.evaluate(() => (window as any).views.at(-1)?.calculator_id)).toBe(u.structuredContent.calculator_id)
  expect((await p.evaluate(() => (window as any).sizes)).at(-1).height).toBeGreaterThan(500)
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
})

it('comes back as the user left it', async () => {
  const p = await chat(new Session(7).press(['1', '=']), { calculator_id: new Session(7).press(['9', '=']).id })
  await expect.poll(() => p.frameLocator('iframe').locator('[aria-live]').textContent()).toBe('9')
})

it('shows the newer models too', async () => {
  for (const [model, keys, want] of [['580', '2 FRAC 3 =', '2/3'], ['880', '2 FRAC 3 EXE', '2/3']] as const) {
    const s = new Session(7, { model }).press(keys.split(' ') as KeyId[])
    const p = await chat(s)
    const f = p.frameLocator('iframe')
    await expect.poll(() => f.locator('[aria-live]').textContent()).toBe(want)
    expect(await f.locator('.calc').getAttribute('data-model')).toBe(model)
    await f.locator('[data-key="AC"]').click()
    await f.locator('[data-key="7"]').click()
    await f.locator(`[data-key="${model === '880' ? 'EXE' : '='}"]`).click()
    await expect.poll(() => p.evaluate(() => (window as any).updates.at(-1)?.structuredContent.result), { timeout: 5000 }).toBe('7')
    const id = await p.evaluate(() => (window as any).updates.at(-1).structuredContent.calculator_id)
    expect(id).toContain(`c${model}.`)
    expect(readScreen(Session.open(id).machine).result).toBe('7')
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', `-${model}.png`) })
  }
})
