/** The calculator as a page element: screen, keys, touch and mouse. */
import { KEYS, LCD_H, LCD_W, Machine, describe, renderLcd, type Frame, type KeyId, type KeyInfo } from '@casion/engine'
import { legend } from './legend.ts'

const LIGHTS = ['S', 'A', 'M', 'STO', 'RCL', 'STAT', 'CMPLX', 'MAT', 'VCT', 'D', 'R', 'G', 'FIX', 'SCI', 'Math', '▼', '▲', 'Disp']
/** Holding these keys down repeats them. */
const REPEAT = new Set<KeyId>(['UP', 'DOWN', 'LEFT', 'RIGHT', 'DEL'])

/** Keys whose two legends need smaller lettering to fit side by side. */
const TIGHT = new Set<KeyId>(['MODE', '.', 'ANS', 'SD'])

export interface CalculatorOptions {
  machine: Machine
  screenLabel: string
  onKey?: (key: KeyId) => void
}

function keyHtml(k: KeyInfo): string {
  if (k.kind === 'pad') return ''
  const label = [k.name, k.shift && `SHIFT: ${k.shift}`, k.alpha && `ALPHA: ${k.alpha}`].filter(Boolean).join(', ')
  const top = [k.shift && `<span class="s">${legend(k.shift)}</span>`, k.extra && `<span class="${k.extra.mode === 'CMPLX' ? 'c' : 'n'}">${legend(k.extra.text)}</span>`, k.alpha && `<span class="a">${legend(k.alpha)}</span>`].filter(Boolean).join('')
  return `<div class="cell k-${k.kind}${TIGHT.has(k.id) ? ' tight' : ''}" style="grid-area:${k.row > 5 ? k.row - 5 : k.row}/${k.col}"><div class="top" aria-hidden="true">${top}</div><button type="button" data-key="${k.id}" aria-label="${label.replace(/"/g, '&quot;')}"><span>${legend(k.label)}</span></button></div>`
}

const PAD = (['UP', 'DOWN', 'LEFT', 'RIGHT'] as const).map((id) => `<button type="button" class="${id.toLowerCase()}" data-key="${id}" aria-label="${KEYS.find((k) => k.id === id)!.name}"></button>`).join('')

export class Calculator {
  machine: Machine
  readonly el: HTMLElement
  private canvas: HTMLCanvasElement
  private live: HTMLElement
  private frame!: Frame
  private blink = true
  private onKey?: (key: KeyId) => void
  private flashes = new Map<Element, number>()
  private resize = new ResizeObserver(() => this.paint())
  private blinker?: ReturnType<typeof setInterval>
  /** Everything listening outside `el` stops when this aborts. */
  private gone = new AbortController()

  constructor(host: HTMLElement, opt: CalculatorOptions) {
    this.machine = opt.machine
    this.onKey = opt.onKey
    const el = (this.el = document.createElement('section'))
    el.className = 'calc'
    el.innerHTML = `
      <header><strong>casion</strong><span>scientific<br>calculator</span></header>
      <div class="glass"><div class="lights" aria-hidden="true">${LIGHTS.map((l) => `<b data-l="${l}">${l}</b>`).join('')}</div><canvas role="img" aria-label="${opt.screenLabel}"></canvas></div>
      <p class="sr" aria-live="polite"></p>
      <div class="keys upper">${KEYS.filter((k) => k.row <= 5).map(keyHtml).join('')}<div class="pad" role="group" aria-label="Replay">${PAD}</div></div>
      <div class="keys lower">${KEYS.filter((k) => k.row > 5).map(keyHtml).join('')}</div>`
    host.append(el)
    this.canvas = el.querySelector('canvas')!
    this.live = el.querySelector('.sr')!
    this.wire()
    this.resize.observe(this.canvas)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.blinker = setInterval(() => {
        if (!this.frame.cursor || document.hidden) return
        this.blink = !this.blink
        this.paint()
      }, 530)
    }
    this.refresh()
  }

  private wire() {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => clearTimeout(timer)
    this.el.addEventListener('pointerdown', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-key]')
      if (!b || e.button) return
      // Keep focus where it is, so the computer's Enter key still means "=".
      e.preventDefault()
      const key = b.dataset.key as KeyId
      this.press(key)
      stop()
      if (REPEAT.has(key)) {
        const again = () => {
          this.press(key)
          timer = setTimeout(again, 90)
        }
        timer = setTimeout(again, 450)
      }
    })
    for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, stop, { signal: this.gone.signal })
    this.gone.signal.addEventListener('abort', stop)
    this.el.addEventListener('pointerleave', stop)
    this.el.addEventListener('contextmenu', (e) => (e.target as Element).closest('[data-key]') && e.preventDefault())
    // Clicks without a pointer come from the keyboard or assistive technology.
    this.el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-key]')
      if (b && e.detail === 0) this.press(b.dataset.key as KeyId)
    })
  }

  /** Take the calculator off the page for good, timers and listeners included. */
  destroy() {
    this.gone.abort()
    this.resize.disconnect()
    clearInterval(this.blinker)
    for (const t of this.flashes.values()) clearTimeout(t)
    this.el.remove()
  }

  press(key: KeyId) {
    this.machine.press(key)
    this.flash(key)
    this.refresh()
    this.onKey?.(key)
  }
  private flash(key: KeyId) {
    const b = this.el.querySelector(`[data-key="${CSS.escape(key)}"]`)
    if (!b) return
    clearTimeout(this.flashes.get(b))
    b.classList.add('hit')
    this.flashes.set(b, Number(setTimeout(() => b.classList.remove('hit'), 110)))
  }

  /** Redraw after the machine changed. */
  refresh() {
    const d = this.machine.display()
    this.frame = renderLcd(d)
    this.blink = true
    this.el.dataset.mod = this.machine.mod
    this.el.dataset.mode = this.machine.mode
    for (const l of this.el.querySelectorAll<HTMLElement>('[data-l]')) l.classList.toggle('lit', d.indicators.includes(l.dataset.l!))
    const t = describe(d)
    const say = t.result ?? t.error ?? (d.screen.k === 'calc' ? '' : t.lines.join(', '))
    if (this.live.textContent !== say) this.live.textContent = say
    this.paint()
  }
  /** What Ctrl+C copies. */
  resultText(): string {
    const t = describe(this.machine.display())
    return t.result ?? t.lines.join('\n').replace('▌', '')
  }

  private paint() {
    const { canvas: c, frame: f } = this
    const css = c.clientWidth
    if (!css) return
    // Whole device pixels per dot where that costs little width; otherwise let edges soften evenly.
    const exact = (css * devicePixelRatio) / LCD_W
    const px = exact >= 5 ? Math.floor(exact) : exact
    const w = Math.round(css * devicePixelRatio)
    const h = Math.round((w * LCD_H) / LCD_W)
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    const left = Math.floor((w - px * LCD_W) / 2)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    const gap = px >= 5 ? 1 : px * 0.1
    const ink = 0.55 + this.machine.set.contrast * 0.075
    const off = this.machine.on ? Math.max(0, (this.machine.set.contrast - 6) * 0.025) : 0
    const cur = this.blink ? f.cursor : undefined
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const on = f.dots[y * f.w + x] || (cur && x >= cur.x && x < cur.x + cur.w && y >= cur.y && y < cur.y + cur.h)
        const a = on ? Math.min(1, ink) : off
        if (!a) continue
        g.fillStyle = `rgb(24 32 30 / ${a})`
        g.fillRect(left + x * px, y * px, px - gap, px - gap)
      }
    }
  }
}
