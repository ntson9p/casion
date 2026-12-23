/** Screens only the fx-880BTG has: HOME, the variable list, function definitions, Solver, periodic table and QR codes. */
import { CalcError } from '../errors.ts'
import { cloneRow } from '../editor.ts'
import { solve } from '../eval.ts'
import { numberRow } from '../format.ts'
import { parseLine, varsIn, type Stmt } from '../parser.ts'
import type { Real } from '../real.ts'
import { ELEMENTS } from '../science.ts'
import { TOK, type Row, type VarName } from '../tokens.ts'
import { Line, SolvedUi, unsolvable } from './calc.ts'
import { describeWiz } from './describe.ts'
import type { Fx880 } from './m880.ts'
import { qrCode, qrRoom } from './qr.ts'
import type { App, Ui, WizDisplay, WizScreen } from './types.ts'
import { FormUi, MenuUi } from './ui.ts'

export const APPS_880: { app: App; name: string }[] = (['Calculate', 'Statistics', 'Distribution', 'Spreadsheet', 'Table', 'Equation', 'Inequality', 'Complex', 'Base-N', 'Matrix', 'Vector', 'Ratio', 'Math Box'] as App[]).map((app) => ({ app, name: app }))
export const VARS_880 = ['A', 'B', 'C', 'D', 'E', 'F', 'x', 'y', 'z'] as const

export class HomeUi implements Ui {
  private m: Fx880
  i: number
  private top = 0
  constructor(m: Fx880) {
    this.m = m
    this.i = APPS_880.findIndex((a) => a.app === m.app)
  }
  act(a: string) {
    const n = APPS_880.length
    const to = { left: this.i - 1, right: this.i + 1, up: this.i - 3, down: Math.min(this.i + 3, n - 1), pgup: this.i - 6, pgdn: Math.min(this.i + 6, n - 1) }[a]
    if (to !== undefined) this.i = Math.max(0, Math.min(n - 1, to))
    else if (a === '=') this.m.enter(APPS_880[this.i].app)
  }
  screen(): WizScreen {
    const row = Math.floor(this.i / 3)
    this.top = Math.max(Math.min(this.top, row), row - 1)
    return {
      k: 'icons', cols: 3, cur: this.i - this.top * 3, icons: APPS_880.slice(this.top * 3, this.top * 3 + 6).map((a) => ({ ...a, name: this.m.t(a.name) })),
      scroll: { at: this.top, show: 2, of: Math.ceil(APPS_880.length / 3) },
    }
  }
}

/** Values of the variables; OK opens a menu for the one marked, typing changes it. */
export class VariableUi implements Ui {
  m: Fx880
  i = 0
  private ed = new Line(false)
  private editing = false
  typing = true
  constructor(m: Fx880) {
    this.m = m
  }
  private get name(): VarName {
    return VARS_880[this.i]
  }
  act(a: string) {
    const { m, ed } = this
    if (this.editing) {
      if (a === 'ac' || a === 'back') {
        if (ed.empty || a === 'back') this.editing = false
        ed.clear()
      } else if (a === '=' || a === 's=') {
        if (ed.empty) this.editing = false
        else {
          m.attemptIn(this, ed, () => {
            const v = m.valueOf(ed.root)
            if (v.k !== 'r' && v.k !== 'c') throw new CalcError('Math ERROR')
            m.vars[this.name] = v
            ed.clear()
            this.editing = false
          })
        }
      } else if (a === 'up' || a === 'pgup') ed.home()
      else if (a === 'down' || a === 'pgdn') ed.end()
      else ed.key(a)
      return
    }
    const n = VARS_880.length
    const to = { left: this.i - 1, right: this.i + 1, up: this.i - 2, down: Math.min(this.i + 2, n - 1) }[a]
    if (to !== undefined) this.i = to < 0 || to >= n ? this.i : to
    else if (a === 'ac' || a === 'back') m.menu = undefined
    else if (a === '=') this.choose()
    else if (/^[TL]:|^x10$/.test(a)) {
      this.editing = true
      ed.key(a)
    }
  }
  private choose() {
    const { m, name } = this
    const { ui } = m
    m.menu = new MenuUi(m, { back: () => (m.menu = this), rows: [
      [{ text: 'Store', off: !ui.canStore?.() || !ui.store, go: () => ui.store!(name) }],
      [{ text: 'Recall', off: !ui.typing, go: () => ui.act(`T:v${name}`) }],
      [{ text: 'Edit', go: () => {
        this.editing = true
        m.menu = this
      } }],
    ] })
  }
  screen(): WizScreen {
    const { m, ed } = this
    if (this.editing) return { k: 'calc', title: `${TOK[`v${this.name}`].s}=`, math: false, expr: ed.root, cursor: ed.cur, shape: ed.shape }
    const at = m.set.digits
    const row = (v: VarName): Row => {
      m.set.digits = { mode: 'Norm', n: 1 }
      try {
        return m.plainRow(m.vars[v])
      } finally {
        m.set.digits = at
      }
    }
    return { k: 'values', cols: 2, rows: VARS_880.map((v, i) => ({ label: TOK[`v${v}`].s, value: row(v), ...(i === this.i ? { on: true } : {}) })) }
  }
}

/** Where f(x) or g(x) is typed. */
export class DefineUi implements Ui {
  private m: Fx880
  which: 'f' | 'g'
  ed: Line
  private done: () => void
  typing = true
  constructor(m: Fx880, which: 'f' | 'g', done: () => void) {
    this.m = m
    this.which = which
    this.done = done
    this.ed = new Line(m.set.io.startsWith('MathI'))
    this.ed.load(m.fns[which])
  }
  act(a: string) {
    const { m, ed, which } = this
    if (a === '=' || a === 's=') {
      return m.attemptIn(this, ed, () => {
        m.fnAst(ed.root)
        m.fns[which] = cloneRow(ed.root)
        m.fnChanged(which)
        this.done()
      })
    }
    if (a === 'ac') return ed.clear()
    if (a === 'back') return this.done()
    if (a === 'pgup') return ed.home()
    if (a === 'pgdn') return ed.end()
    if (a === 'up' || a === 'down') return void ((a === 'up' ? ed.up() : ed.down()) || (a === 'up' ? ed.home() : ed.end()))
    ed.key(a)
  }
  screen(): WizScreen {
    const { ed } = this
    return { k: 'calc', title: `${this.which}(𝑥)=`, math: ed.math, expr: ed.root, cursor: ed.cur, shape: ed.shape }
  }
}

/** Equations solved numerically for any variable. */
export class SolverUi implements Ui {
  private m: Fx880
  ed: Line
  private quit: () => void
  typing = true
  constructor(m: Fx880, quit: () => void) {
    this.m = m
    this.quit = quit
    this.ed = new Line(m.mathIn)
  }
  act(a: string) {
    const { m, ed } = this
    if (a === '=' || a === 's=') {
      if (ed.empty) return
      return m.attemptIn(this, ed, () => {
        const [s, ...more] = parseLine(ed.root)
        if (more.length || s.solveFor || s.cfmt || unsolvable(s.ast) || (s.rhs && unsolvable(s.rhs))) throw new CalcError('Syntax ERROR', { path: [], pos: ed.root.length })
        const names = varsIn(s)
        if (!names.length) throw new CalcError('Variable ERROR')
        this.targets(s, names)
      })
    }
    if (a === 'ac') return ed.clear()
    if (a === 'back') return ed.empty ? this.quit() : undefined
    if (a === 'pgup') return ed.home()
    if (a === 'pgdn') return ed.end()
    if (a === 'up' || a === 'down') return void ((a === 'up' ? ed.up() : ed.down()) || (a === 'up' ? ed.home() : ed.end()))
    ed.key(a)
  }
  private targets(s: Stmt, names: VarName[]) {
    const { m } = this
    const order = VARS_880.filter((v) => names.includes(v))
    const menu: MenuUi = new MenuUi(m, {
      title: ['Solve Target'], fixed: true, at: Math.max(0, order.indexOf('x')), back: () => (m.ui = this),
      rows: order.map((name) => [{ text: TOK[`v${name}`].s, go: () => this.start(s, name, menu) }]),
    })
    m.ui = menu
  }
  private start(s: Stmt, name: VarName, menu: Ui) {
    const { m } = this
    const sign = TOK[`v${name}`].s
    let from = m.vars[name] as Real
    const form: FormUi = new FormUi(m, {
      title: ['Enter Initial', 'Value'], pad: 2, button: 'Execute', ac: () => {}, back: () => (m.ui = menu),
      fields: [{ label: sign, raw: true, sep: '=', get: () => from, set: (v) => (from = v) }],
      done: () => go(from),
    })
    const stop = () => (m.ui = this)
    const go = (x0: Real) => {
      const r = solve(s.ast, s.rhs, name, x0, m.ctx())
      if (r.converged) {
        m.vars[name] = r.x
        m.setAns(r.x)
        m.ui = new SolvedUi(m, this.ed.root, name, r.x, r.diff, () => (m.ui = form), stop)
        return
      }
      const short = (v: Real) => numberRow(v.d.toSignificantDigits(7), m.set.digits)
      m.ui = new MenuUi(m, {
        pairs: [{ label: `${sign}=`, value: short(r.x) }, { label: 'L−R=', value: short(r.diff) }], message: true, fixed: true, back: stop,
        rows: [[{ text: 'Continue', go: () => m.attemptIn(form, undefined, () => go(r.x)) }], [{ text: 'Exit', go: stop }]],
      })
    }
    m.ui = form
  }
  screen(): WizScreen {
    const { ed } = this
    return { k: 'calc', math: ed.math, expr: ed.root, cursor: ed.cur, shape: ed.shape }
  }
}

/** Row and column of each element; the two long rows are drawn apart below the table. */
export const elementAt = (z: number): [number, number] => {
  if (z === 1) return [0, 0]
  if (z === 2) return [0, 17]
  if (z <= 18) return [z <= 10 ? 1 : 2, (z - 3) % 8 < 2 ? (z - 3) % 8 : ((z - 3) % 8) + 10]
  if (z <= 54) return [z <= 36 ? 3 : 4, (z - 19) % 18]
  const [row, i] = z <= 86 ? [5, z - 55] : [6, z - 87]
  if (i < 2) return [row, i]
  return i < 17 ? [row + 2, i + 1] : [row, i - 14]
}
const PLACES = new Map(ELEMENTS.map(({ z }) => [elementAt(z).join(), z]))

export class PeriodicUi implements Ui {
  private m: Fx880
  private back: () => void
  z = 1
  constructor(m: Fx880, back: () => void) {
    this.m = m
    this.back = back
  }
  act(a: string) {
    const { m } = this
    if (a === 'ac') m.menu = undefined
    else if (a === 'back') this.back()
    else if (a === 'left') this.z = Math.max(1, this.z - 1)
    else if (a === 'right') this.z = Math.min(ELEMENTS.length, this.z + 1)
    else if (a === 'up' || a === 'down') {
      const [r, c] = elementAt(this.z)
      for (let i = r + (a === 'up' ? -1 : 1); i >= 0 && i < 9; i += a === 'up' ? -1 : 1) {
        const z = PLACES.get(`${i},${c}`)
        if (z) return void (this.z = z)
      }
    } else if (a === '=') {
      m.menu = undefined
      for (const t of ['AtWt', ...String(this.z)]) m.ui.act(`T:${t}`)
    }
  }
  screen(): WizScreen {
    return { k: 'elements', ...ELEMENTS[this.z - 1] }
  }
}

export class ContrastUi implements Ui {
  private m: Fx880
  private parent?: MenuUi
  constructor(m: Fx880, parent?: MenuUi) {
    this.m = m
    this.parent = parent
  }
  act(a: string) {
    const { m } = this
    if (a === 'left' || a === 'right') m.setContrast(a === 'right' ? 1 : -1)
    else if (a === 'back') m.menu = this.parent
    else if (a === 'ac') m.menu = undefined
  }
  screen(): WizScreen {
    return { k: 'contrast', level: this.m.set.contrast }
  }
}

/** What the project has in place of the maker's web service. */
export const PROJECT = 'https://github.com/ntson9p/casion'
const MAX_PAGES = 9
/** The screen as text for the QR code, so that a phone can read it without a web service. */
export function screenText(d: WizDisplay): string {
  return describeWiz(d).lines.map((l) => l.replace(/▌/g, '').trimEnd()).filter(Boolean).join('\n')
}
export class QrUi implements Ui {
  private m: Fx880
  private pages: { text: string; bits: string[] }[] = []
  private i = 0
  private lines?: string[]
  private back: Ui | undefined
  constructor(m: Fx880, text: string, back: Ui | undefined, more: { lines?: string[] } = {}) {
    this.m = m
    this.back = back
    this.lines = more.lines
    const version = more.lines ? 3 : m.set.qr
    const size = (s: string) => new TextEncoder().encode(s).length
    let part = ''
    const parts: string[] = []
    for (const ch of text) {
      if (size(part + ch) > qrRoom(version)) {
        parts.push(part)
        part = ''
      }
      part += ch
    }
    if (part) parts.push(part)
    if (parts.length <= MAX_PAGES) this.pages = parts.map((t) => ({ text: t, bits: qrCode(t, version) }))
  }
  act(a: string) {
    const { m } = this
    if (a === 'left' || a === 'right') m.setContrast(a === 'right' ? 1 : -1)
    else if (a === 'back') m.menu = this.back
    else if (a === 'ac') m.menu = undefined
    else if ((a === 'down' || a === '=') && this.i < this.pages.length - 1) this.i++
    else if (a === 'up' && this.i > 0) this.i--
  }
  screen(): WizScreen {
    const p = this.pages[this.i]
    if (!p) return { k: 'text', lines: [this.m.t('Not Supported'), `(Version ${this.m.set.qr})`] }
    return { k: 'qr', bits: p.bits, text: p.text, page: this.i + 1, pages: this.pages.length, ...(this.lines ? { lines: this.lines } : {}) }
  }
}
