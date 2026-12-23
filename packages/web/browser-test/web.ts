import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium, devices, type Browser, type BrowserContextOptions, type Page } from 'playwright'
import { afterAll, beforeAll, it } from 'vitest'

const PORT = 35712
const BASE = `http://localhost:${PORT}/`
let browser: Browser
let server: ChildProcess
beforeAll(async () => {
  server = spawn(process.execPath, [fileURLToPath(new URL('../../mcp/dist/http.js', import.meta.url))], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise((ok) => server.stdout!.once('data', ok))
  browser = await chromium.launch()
})
afterAll(async () => {
  await browser?.close()
  server?.kill()
})

/** Open the page, failing the test on any script error. */
async function open(o: BrowserContextOptions = {}): Promise<Page> {
  const c = await browser.newContext({ locale: 'en-GB', reducedMotion: 'reduce', ...o })
  const p = await c.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => { throw e })
  p.on('console', (m) => { if (m.type() === 'error') throw new Error(m.text()) })
  await p.goto(BASE)
  return p
}
const choose = (p: Page, id: '570' | '580' | '880') => p.locator('.calc select').selectOption(id)
const result = (p: Page) => p.locator('.calc [aria-live]').textContent()
const press = async (p: Page, keys: string) => {
  for (const k of keys.split(' ')) await p.locator(`[data-key="${k}"]`).dispatchEvent('pointerdown', { button: 0 })
}

it.concurrent('works by mouse, keyboard and typed maths', async ({ expect }) => {
  const p = await open()
  await p.locator('[data-key="7"]').click()
  await p.locator('[data-key="*"]').click()
  await p.locator('[data-key="8"]').click()
  await p.locator('[data-key="="]').click()
  expect(await result(p)).toBe('56')
  // One press of the computer's Enter key counts once, even after clicking.
  await p.keyboard.type('+1')
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('57')
  await p.keyboard.press('Escape')
  await p.keyboard.type('s30)')
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('1/2')
  await p.fill('#expr', 'sqrt(8)/3+integral(x^2,0,3)')
  await p.keyboard.press('Enter')
  await expect.poll(() => result(p)).toBe('(27+2√2)/3')
  expect(await p.locator('#expr-keys kbd.done').count()).toBeGreaterThan(10)
  await p.fill('#expr', 'sin 30')
  await p.keyboard.press('Enter')
  expect(await p.locator('#expr-note').textContent()).toContain('sin(…)')
})

it.concurrent('can be used with Tab and Enter alone', async ({ expect }) => {
  const p = await open()
  await p.locator('[data-key="5"]').focus()
  await p.keyboard.press('Enter')
  await p.locator('[data-key="="]').focus()
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('5')
  // The model picker keeps the focus when it changes the keyboard.
  await p.locator('.calc select').focus()
  await p.keyboard.press('ArrowDown')
  await expect.poll(() => p.locator('.calc').getAttribute('data-model')).toBe('580')
  expect(await p.evaluate(() => document.activeElement?.tagName)).toBe('SELECT')
  const nameless = await p.$$eval('button', (bs) => bs.filter((b) => !(b.getAttribute('aria-label') || b.textContent?.trim())).length)
  expect(nameless).toBe(0)
})

it.concurrent('keeps memory and setup after reloading', async ({ expect }) => {
  const p = await open()
  await press(p, '4 2 SHIFT RCL NEG AC SHIFT MODE 6 3')
  await p.reload()
  await press(p, 'RCL NEG')
  expect(await result(p)).toBe('42.000')
  expect(await p.locator('[data-l="FIX"].lit').count()).toBe(1)
})

it.concurrent('works without a network after the first visit', async ({ expect }) => {
  const p = await open()
  await p.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => p.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).length)).toBeGreaterThan(10)
  await p.context().setOffline(true)
  await p.reload()
  await press(p, '9 SQ =')
  expect(await result(p)).toBe('81')
})

it.concurrent('fits phones and speaks Vietnamese', async ({ expect }) => {
  for (const width of [320, 390, 760, 1280]) {
    const p = await open({ viewport: { width, height: 800 } })
    for (const id of ['570', '580', '880'] as const) {
      await choose(p, id)
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px ${id}`).toBe(true)
      // Every legend stays clear of its neighbours.
      const crowded = await p.$$eval('.calc .top', (tops) => {
        const boxes = tops.map((t) => [...t.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width)).flatMap((r) => (r.length ? [{ l: r[0].left, r: r.at(-1)!.right, t: r[0].top }] : []))
        return boxes.filter((a) => boxes.some((b) => b !== a && Math.abs(a.t - b.t) < 6 && a.l < b.l && a.r > b.l)).length
      })
      expect(crowded, `${width}px ${id}`).toBe(0)
    }
  }
  const p = await open({ ...devices['iPhone 13'], locale: 'vi-VN' })
  expect(await p.locator('h1').textContent()).toContain('máy tính khoa học')
  const box = (await p.locator('.calc').boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(devices['iPhone 13'].viewport.height)
  await p.locator('#lang').click()
  expect(await p.locator('h1').textContent()).toContain('scientific calculator')
})

it.concurrent('works as an fx-580VN X', async ({ expect }) => {
  const p = await open()
  await choose(p, '580')
  await p.keyboard.type('2f3')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.type('+r8')
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('(2+6√2)/3')
  await p.locator('[data-key="SD"]').click()
  expect(await result(p)).toBe('3.495093791')
  // Quartic equation x⁴ − 5x² + 4 = 0.
  await press(p, 'MENU 9 2 4 1 = 0 = NEG 5 = 0 = 4 = =')
  expect(await result(p)).toContain('x₁=2')
  await p.fill('#expr', 'product(x+1,1,4)+ln(e^2)')
  await p.keyboard.press('Enter')
  expect(await p.locator('#expr-note').textContent()).toContain('Nothing can be typed')
  await press(p, 'MENU 1')
  await p.keyboard.press('Enter')
  await expect.poll(() => result(p)).toBe('122')
})

it.concurrent('works as an fx-880BTG', async ({ expect }) => {
  const p = await open()
  await choose(p, '880')
  await p.keyboard.type('2f3')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.type('+r8')
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('(2+6√2)/3')
  // From the start screen, typed maths first opens the calculation.
  await press(p, 'HOME')
  await p.fill('#expr', '5!+|-3|+nCr(5,2)')
  await p.keyboard.press('Enter')
  await expect.poll(() => result(p)).toBe('133')
  // Characters without a key come from the menus.
  await p.locator('#expr').evaluate((e: HTMLElement) => e.blur())
  await p.keyboard.press('Escape')
  await p.keyboard.type('6!')
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('720')
})

it.concurrent('keeps the chosen model, and a memory for each', async ({ expect }) => {
  const p = await open()
  await press(p, '4 2 SHIFT RCL NEG')
  await choose(p, '580')
  await press(p, '5 STO NEG')
  await choose(p, '880')
  await press(p, '6 EXE VAR OK OK')
  await p.reload()
  expect(await p.locator('.calc').getAttribute('data-model')).toBe('880')
  await p.keyboard.type('A')
  await p.keyboard.press('Enter')
  expect(await result(p)).toBe('6')
  await choose(p, '580')
  await press(p, 'ALPHA NEG =')
  expect(await result(p)).toBe('5')
  await choose(p, '570')
  await press(p, 'RCL NEG')
  expect(await result(p)).toBe('42')
})

it.concurrent('shows where agents connect', async ({ expect }) => {
  const p = await open()
  await expect.poll(() => p.locator('#agent-code').textContent()).toBe(`${BASE}mcp`)
})
