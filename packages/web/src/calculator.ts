/** The calculator as a page element: screen, keys, touch and mouse. */
import { MODELS, MODEL_IDS, Machine, drawScreen, modelOf, readScreen, type Calculator as Engine, type Frame, type KeyId, type KeyInfo, type ModelId } from '@casion/engine'
import { legend } from './legend.ts'

/** Signs beside the screen of the fx-570VN PLUS; the newer models draw theirs with dots. */
const LIGHTS = ['S', 'A', 'M', 'STO', 'RCL', 'STAT', 'CMPLX', 'MAT', 'VCT', 'D', 'R', 'G', 'FIX', 'SCI', 'Math', '▼', '▲', 'Disp']
/** Holding these keys down repeats them. */
const REPEAT = new Set<KeyId>(['UP', 'DOWN', 'LEFT', 'RIGHT', 'DEL', 'PGUP', 'PGDN'])

/** Keys whose two legends need smaller lettering to fit side by side. */
const TIGHT: Record<ModelId, Set<KeyId>> = { 570: new Set(['MODE', '.', 'ANS', 'SD']), 580: new Set(['MENU', '.', 'ANS', 'SD', 'DEL']), 880: new Set() }

export interface CalculatorOptions {
  machine: Engine
  screenLabel: string
  /** Name of the control that changes the model. Without it the model is only named. */
  modelLabel?: string
  onKey?: (key: KeyId) => void
  onModel?: (id: ModelId) => void
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
function keyHtml(k: KeyInfo, id: ModelId): string {
  const old = id !== '880'
  if (k.kind === 'pad' && old) return ''
  const label = [k.name, k.shift && `SHIFT: ${k.shift}`, k.alpha && `ALPHA: ${k.alpha}`].filter(Boolean).join(', ')
  const top = [k.shift && `<span class="s">${legend(k.shift)}</span>`, k.extra && `<span class="${k.extra.mode === 'CMPLX' ? 'c' : 'n'}">${legend(k.extra.text)}</span>`, k.alpha && `<span class="a">${legend(k.alpha)}</span>`].filter(Boolean).join('')
  // The names of the topmost keys are printed above them.
  const named = old && k.kind === 'mod'
  const above = named ? `<b class="${k.id.toLowerCase()}">${k.label}</b>${top}` : top
  return `<div class="cell k-${k.kind}${TIGHT[id].has(k.id) ? ' tight' : ''}" style="grid-area:${k.row > 5 ? k.row - 5 : k.row}/${k.col}"><div class="top" aria-hidden="true">${above}</div><button type="button" data-key="${k.id}" aria-label="${attr(label)}">${named ? '' : `<span>${legend(k.label)}</span>`}</button></div>`
}
const pad = (keys: KeyInfo[]) => `<div class="pad" role="group" aria-label="Replay">${keys.filter((k) => k.kind === 'pad').map((k) => `<button type="button" class="${k.id.toLowerCase()}" data-key="${k.id}" aria-label="${k.name}"></button>`).join('')}</div>`

export class Calculator {
  machine!: Engine
  readonly el: HTMLElement
  private opt: CalculatorOptions
  private canvas!: HTMLCanvasElement
  private live!: HTMLElement
  private frame!: Frame
  private big = document.createElement('canvas')
  private blink = true
  private flashes = new Map<Element, number>()
  private sizes = new ResizeObserver(() => this.paint())
  private blinker?: ReturnType<typeof setInterval>
  /** Everything listening outside `el` stops when this aborts. */
  private gone = new AbortController()

  constructor(host: HTMLElement, opt: CalculatorOptions) {
    this.opt = opt
    this.el = document.createElement('section')
    this.el.className = 'calc'
    host.append(this.el)
    this.wire()
    this.use(opt.machine)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.blinker = setInterval(() => {
        if (!this.frame.cursor || document.hidden) return
        this.blink = !this.blink
        this.paint()
      }, 530)
    }
  }

  /** Show another calculator, with the keyboard of its model. */
  use(machine: Engine) {
    const { el, opt } = this
    const { id, name, keys } = modelOf(machine)
    this.machine = machine
    if (el.dataset.model !== id) {
      const focused = document.activeElement?.matches('.calc select')
      el.dataset.model = id
      const html = (list: KeyInfo[]) => list.map((k) => keyHtml(k, id)).join('')
      const picker = opt.modelLabel === undefined
        ? `<span>${name}</span>`
        : `<label><span class="sr">${attr(opt.modelLabel)}</span><select>${MODEL_IDS.map((m) => `<option value="${m}"${m === id ? ' selected' : ''}>${MODELS[m].name}</option>`).join('')}</select></label>`
      el.innerHTML = `
        <header><strong>casion</strong>${picker}</header>
        <div class="glass">${id === '570' ? `<div class="lights" aria-hidden="true">${LIGHTS.map((l) => `<b data-l="${l}">${l}</b>`).join('')}</div>` : ''}<canvas role="img" aria-label="${attr(opt.screenLabel)}"></canvas></div>
        <p class="sr" aria-live="polite"></p>
        <div class="keys upper">${html(keys.filter((k) => k.row <= 5))}${id === '880' ? '' : pad(keys)}</div>
        <div class="keys lower">${html(keys.filter((k) => k.row > 5))}</div>`
      this.canvas = el.querySelector('canvas')!
      this.live = el.querySelector('.sr[aria-live]')!
      const select = el.querySelector('select')
      if (focused) select?.focus()
      select?.addEventListener('change', (e) => opt.onModel?.((e.target as HTMLSelectElement).value as ModelId))
      this.sizes.disconnect()
      this.sizes.observe(this.canvas)
    }
    this.refresh()
  }

  /** Names for screen readers, in another language. */
  name(screen: string, model: string) {
    Object.assign(this.opt, { screenLabel: screen, modelLabel: model })
    this.canvas.setAttribute('aria-label', screen)
    const label = this.el.querySelector('header .sr')
    if (label) label.textContent = model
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
    this.sizes.disconnect()
    clearInterval(this.blinker)
    for (const t of this.flashes.values()) clearTimeout(t)
    this.el.remove()
  }

  press(key: KeyId) {
    this.machine.press(key)
    this.flash(key)
    this.refresh()
    this.opt.onKey?.(key)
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
    const { machine: m, el } = this
    this.frame = drawScreen(m)
    this.blink = true
    el.dataset.mod = m.mod
    for (const l of el.querySelectorAll<HTMLElement>('[data-l]')) l.classList.toggle('lit', this.frame.indicators.includes(l.dataset.l!))
    const t = readScreen(m)
    const say = t.result ?? t.error ?? (m.display().screen.k === 'calc' ? '' : t.lines.join(', '))
    if (this.live.textContent !== say) this.live.textContent = say
    this.paint()
  }
  /** What Ctrl+C copies. */
  resultText(): string {
    const t = readScreen(this.machine)
    return t.result ?? t.lines.join('\n').replace('▌', '')
  }

  private paint() {
    const { canvas: c, frame: f, machine: m } = this
    const css = c.clientWidth
    if (!css) return
    // Whole device pixels per dot where that costs little width; otherwise let edges soften evenly.
    const exact = (css * devicePixelRatio) / f.w
    const whole = Math.floor(exact)
    const px = exact >= 5 || (whole >= 2 && whole / exact > 0.93) ? whole : exact
    const w = Math.round(css * devicePixelRatio)
    const h = Math.round((w * f.h) / f.w)
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    const left = Math.floor((w - px * f.w) / 2)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    // Small dots that do not land on whole pixels are drawn large and then scaled down, so no seams show between them.
    const soft = f.w > 100 && px !== whole
    const [to, at, size] = soft ? [this.big.getContext('2d')!, 0, 6] : [g, left, px]
    if (soft) {
      this.big.width = f.w * size
      this.big.height = f.h * size
    }
    const gap = px >= 5 ? 1 : f.w > 100 ? 0 : px * 0.1
    const { contrast } = m.set
    // Smaller dots need more ink.
    const ink = 0.55 + (m instanceof Machine ? contrast : contrast + 1) * 0.075
    const off = m.on ? Math.max(0, (contrast - 6) * 0.025) : 0
    const cur = this.blink ? f.cursor : undefined
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const dot = cur && x >= cur.x && x < cur.x + cur.w && y >= cur.y && y < cur.y + cur.h ? 1 : f.dots[y * f.w + x]
        const a = dot ? Math.min(1, ink) * (dot === 2 ? 0.42 : 1) : off
        if (!a) continue
        to.fillStyle = `rgb(24 32 30 / ${a})`
        to.fillRect(at + x * size, y * size, size - gap, size - gap)
      }
    }
    if (soft) {
      g.imageSmoothingQuality = 'high'
      g.drawImage(this.big, 0, 0, w, h)
    }
  }
}
