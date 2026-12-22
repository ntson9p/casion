/** The smaller screens of the newer models: menus, forms, lists, solutions, coefficient and cell editors. */
import * as R from '../real.ts'
import type { Real } from '../real.ts'
import * as V from '../values.ts'
import type { Value } from '../values.ts'
import { CalcError, type ErrorKind } from '../errors.ts'
import { digitsOf } from '../display.ts'
import { firstView, realViews } from '../format.ts'
import { inequality, type Rel, type Root } from '../solve.ts'
import type { Row, VarName } from '../tokens.ts'
import { Line, Shown } from './calc.ts'
import type { Ui, WizScreen, ListCell, Scroll } from './types.ts'
import type { Wiz } from './machine.ts'

const scroll = (at: number, show: number, of: number): Scroll | undefined => (of > show ? { at, show, of } : undefined)
export const DIGIT = /^T:(\d)$/

// ---------------------------------------------------------------- menus

export interface Item {
  text: string
  go: () => void
  /** Leads to another menu. */
  more?: boolean
  /** Shown as a round button on the fx-880BTG: whether it is the present choice. The menu stays open. */
  radio?: () => boolean
  /** Present value, written after the name (fx-880BTG). */
  value?: () => string
  /** Key that picks it on the fx-580VN X, when not its number on the page. */
  key?: string
}
export interface MenuSpec {
  title?: string[]
  /** Items by line; most lines hold one. */
  rows: Item[][]
  /** Small letters, as in the lists of constants. */
  small?: boolean
  /** Opened by the app itself: AC does not close it on the fx-880BTG. */
  fixed?: boolean
  /** Lines per page. */
  show?: number
  /** What BACK does on the outermost menu (fx-880BTG). */
  back?: () => void
  /** Where the cursor starts (880). */
  at?: number
  foot?: string[]
}
const KEYS = '123456789ABCDEFMx'

export class MenuUi implements Ui {
  m: Wiz
  spec: MenuSpec
  parent?: MenuUi
  private top = 0
  r = 0
  c = 0
  constructor(m: Wiz, spec: MenuSpec, parent?: MenuUi) {
    this.m = m
    this.spec = spec
    this.parent = parent
    this.r = spec.at ?? 0
    this.follow()
  }
  private get show() {
    return this.spec.show ?? 4 - (this.spec.title?.length ?? 0)
  }
  private get page() {
    return this.spec.rows.slice(this.top, this.top + this.show)
  }
  private keyed(): [string, Item][] {
    let i = 0
    return this.page.flat().map((it) => [it.key ?? KEYS[i++], it])
  }
  private follow() {
    if (this.m.numbered) return
    this.top = Math.max(0, Math.min(this.top, this.r), this.r - this.show + 1)
  }
  act(a: string) {
    const { m, spec } = this
    const n = spec.rows.length
    if (m.numbered) {
      const last = Math.floor((n - 1) / this.show) * this.show
      if (a === 'down') this.top = this.top >= last ? 0 : this.top + this.show
      else if (a === 'up') this.top = this.top <= 0 ? last : this.top - this.show
      else if (a === 'left') this.back()
      else if (a === 'ac') {
        if (!spec.fixed) m.menu = undefined
      } else {
        const key = m.menuKey(a)
        const hit = key && this.keyed().find(([k]) => k === key)
        if (hit) this.choose(hit[1])
      }
      return
    }
    switch (a) {
      case 'ac':
        if (!spec.fixed) m.menu = undefined
        return
      case 'back': return this.back()
      case 'up': this.r = (this.r - 1 + n) % n; break
      case 'down': this.r = (this.r + 1) % n; break
      case 'pgup': this.r = Math.max(0, this.r - this.show); break
      case 'pgdn': this.r = Math.min(n - 1, this.r + this.show); break
      case 'left':
        if (this.c > 0) this.c--
        else return this.parent && spec.rows.every((r) => r.length === 1) ? this.back() : undefined
        break
      case 'right':
        if (this.c < spec.rows[this.r].length - 1) this.c++
        else if (spec.rows[this.r][this.c].more) this.choose(spec.rows[this.r][this.c])
        break
      case '=': this.choose(spec.rows[this.r][this.c]); break
    }
    this.c = Math.min(this.c, spec.rows[this.r].length - 1)
    this.follow()
  }
  private back() {
    if (this.parent) this.m.menu = this.parent
    else if (this.m.numbered) return
    else if (this.spec.back) this.spec.back()
    else this.m.menuBack()
  }
  private choose(it: Item) {
    const { m } = this
    if (it.radio && !m.numbered) return it.go()
    if (m.menu === this && !it.more) m.menu = undefined
    m.opener = it.more ? this : undefined
    it.go()
    m.opener = undefined
  }
  marks() {
    return this.m.numbered && this.parent ? ['◀'] : []
  }
  screen(): WizScreen {
    const { m, spec } = this
    const keys = m.numbered ? new Map(this.keyed().map(([k, it]) => [it, k])) : undefined
    const cells = (row: Item[], r: number): ListCell[] =>
      row.map((it, c) => ({
        text: m.t(it.text) + (it.value ? it.value() : ''), ...(keys ? { key: keys.get(it) } : {}), ...(!it.radio || keys ? {} : { radio: it.radio() }),
        ...(it.more && !keys ? { more: true } : {}), ...(!keys && this.top + r === this.r && c === this.c ? { on: true } : {}),
      }))
    return {
      k: 'list', title: (spec.title ?? []).map((t) => m.t(t)), rows: this.page.map(cells).map((r) => r.filter((c) => c.text)).filter((r) => r.length), small: !!spec.small, foot: spec.foot?.map((t) => m.t(t)),
      scroll: scroll(this.top, this.show, spec.rows.length),
    }
  }
}

// ---------------------------------------------------------------- plain messages

export class TextUi implements Ui {
  private lines: string[]
  private on: Record<string, () => void>
  small?: boolean
  right?: boolean
  constructor(lines: string[], on: Record<string, () => void>, more: { small?: boolean; right?: boolean } = {}) {
    this.lines = lines
    this.on = on
    this.small = more.small
    this.right = more.right
  }
  act(a: string) {
    this.on[a === 'back' && !this.on.back ? 'ac' : a]?.()
  }
  screen(): WizScreen {
    return { k: 'text', lines: this.lines, ...(this.small ? { small: true } : {}), ...(this.right ? { right: true } : {}) }
  }
}

export class ErrorUi implements Ui {
  m: Wiz
  kind: ErrorKind
  goto: () => void
  clear: () => void
  constructor(m: Wiz, kind: ErrorKind, goto: () => void, clear: () => void) {
    this.m = m
    this.kind = kind
    this.goto = goto
    this.clear = clear
  }
  act(a: string) {
    // The fx-880BTG always goes back to the place of the error.
    if (this.m.numbered && a === 'ac') this.clear()
    else if (a === 'left' || a === 'right' || (!this.m.numbered && ['ac', 'back', '='].includes(a))) this.goto()
  }
  screen(): WizScreen {
    return { k: 'error', kind: this.kind }
  }
}

/** Run something for a screen with an input line; errors come back to that screen. */
function tried(ui: Ui & { m: Wiz }, ed: Line | undefined, f: () => void) {
  const { m } = ui
  m.attempt(f, { ed, back: () => (m.ui = ui), clear: () => {
    ed?.clear()
    m.ui = ui
  } })
}

// ---------------------------------------------------------------- forms

export interface FormSpec {
  title: string
  /** `raw` labels are symbols and stay as they are in every language. */
  fields: { label: string; raw?: boolean; get: () => Real | undefined; set: (v: Real) => void }[]
  done: () => void
  ac: () => void
  /** Text of the last line on the fx-880BTG, such as Execute. */
  button?: string
}
/** Pages of a menu that are not full: later lines start on a new page. */
export const paged = (pages: Item[][][], show = 4): Item[][] => pages.flatMap((p, i) => (i < pages.length - 1 ? [...p, ...Array.from({ length: Math.max(0, Math.ceil(p.length / show) * show - p.length) }, () => [])] : p))

/** Labelled values, filled in from the top. */
export class FormUi implements Ui {
  m: Wiz
  spec: FormSpec
  i = 0
  ed = new Line(false)
  typing = true
  constructor(m: Wiz, spec: FormSpec) {
    this.m = m
    this.spec = spec
  }
  private get button() {
    return this.m.numbered ? undefined : (this.spec.button ?? 'Execute')
  }
  private get count() {
    return this.spec.fields.length + (this.button ? 1 : 0)
  }
  act(a: string) {
    const { ed, spec, m } = this
    const n = spec.fields.length
    if (a === 'ac' || a === 'back') return ed.empty ? spec.ac() : ed.clear()
    if (a === '=' || a === 's=') {
      if (!ed.empty) {
        return tried(this, ed, () => {
          spec.fields[this.i].set(m.realOf(ed.root))
          ed.clear()
          if (this.i < this.count - 1) this.i++
        })
      }
      if (this.i < this.count - 1) this.i++
      else tried(this, undefined, spec.done)
      return
    }
    if (a === 'up' || a === 'down') {
      if (!ed.empty) return a === 'up' ? ed.home() : ed.end()
      this.i = (this.i + (a === 'up' ? -1 : 1) + this.count) % this.count
      return
    }
    if (this.i >= n || (ed.empty && !/^[TL]:|^x10$|^undo$/.test(a))) return
    ed.key(a)
  }
  marks() {
    const n = this.spec.fields.length
    return this.m.numbered && n > 3 ? [...(this.i < 3 ? ['▼'] : []), ...(this.i >= 3 ? ['▲'] : [])] : []
  }
  screen(): WizScreen {
    const { spec, m, ed } = this
    const fields = spec.fields.map((f, i) => {
      const v = f.get()
      const typed = i === this.i && !ed.empty
      return { label: f.raw ? f.label : m.t(f.label), value: typed ? ed.root : v ? m.plainRow(v) : [], ...(i === this.i ? { on: true } : {}) }
    })
    const show = 3
    const at = Math.max(0, this.i - show + 1)
    const all = this.count
    return {
      k: 'form', title: m.t(spec.title), fields: fields.slice(at, at + show), ...(ed.empty ? {} : { cursor: ed.cur }), scroll: m.numbered ? undefined : scroll(at, show, all),
      ...(this.button && at + show >= all ? { button: { text: m.t(this.button), on: this.i === spec.fields.length } } : {}),
    }
  }
}

// ---------------------------------------------------------------- lists of values

export interface ValueRow {
  label: string
  v?: Value | string
}
/** Statistics results and the like, six lines at a time. */
export class ValuesUi implements Ui {
  m: Wiz
  private title?: string
  private rows: ValueRow[]
  private quit: () => void
  private top = 0
  private show: number
  constructor(m: Wiz, title: string | undefined, rows: ValueRow[], quit: () => void) {
    this.m = m
    this.title = title
    this.rows = rows
    this.quit = quit
    this.show = title ? 5 : 6
  }
  act(a: string) {
    const step = this.m.numbered || a.startsWith('pg') ? this.show : 1
    const last = this.m.numbered ? Math.floor((this.rows.length - 1) / this.show) * this.show : Math.max(0, this.rows.length - this.show)
    if (a === 'down' || a === 'pgdn') this.top = Math.min(last, this.top + step)
    else if (a === 'up' || a === 'pgup') this.top = Math.max(0, this.top - step)
    else if (a === 'ac' || a === 'back' || a === '=' || a === 'left') this.quit()
  }
  marks() {
    return this.m.numbered ? ['◀'] : []
  }
  get values() {
    return this.rows
  }
  screen(): WizScreen {
    const { m } = this
    return {
      k: 'values', title: this.title, cols: 1, scroll: scroll(this.top, this.show, this.rows.length),
      rows: this.rows.slice(this.top, this.top + this.show).map(({ label, v }) => ({ label, value: v === undefined ? [] : typeof v === 'string' ? [`'${v}`] : m.plainRow(v) })),
    }
  }
}

// ---------------------------------------------------------------- solutions

export interface Solution {
  title: string[]
  label: string
  v?: Root
  text?: string
}
export class SolutionsUi implements Ui {
  m: Wiz
  items: Solution[]
  back: () => void
  i = 0
  shown?: Shown
  private pan = 0
  private signs: string[]
  constructor(m: Wiz, items: Solution[], back: () => void, signs: string[] = []) {
    this.m = m
    this.items = items
    this.back = back
    this.signs = signs
    this.go(0)
  }
  private go(i: number) {
    this.i = i
    this.pan = 0
    const { v } = this.items[i]
    this.shown = v && Shown.of(this.m, [], v)
    if (v) this.m.ans = v
  }
  refresh() {
    this.shown?.refresh()
  }
  store(name: VarName) {
    const { v } = this.items[this.i]
    if (v) this.m.vars[name] = v
  }
  act(a: string) {
    if (a === 'ac' || a === 'back') return this.back()
    if (a === 'down' && this.i < this.items.length - 1) return this.go(this.i + 1)
    if (a === 'up' && this.i > 0) return this.go(this.i - 1)
    if (a === '=') {
      if (this.shown && this.m.resetForm(this.shown)) return
      return this.i < this.items.length - 1 ? this.go(this.i + 1) : this.back()
    }
    if (a === 'right' || a === 'left') {
      const room = this.shown ? this.m.overflow(this.shown.view()) : 0
      this.pan = Math.min(room, Math.max(0, this.pan + (a === 'right' ? 1 : -1)))
      return
    }
    if (this.shown && ['sd', 'mixed', 'T:dms', 'eng', 'eng<'].includes(a)) this.shown.act(a)
  }
  marks() {
    return [...this.signs, ...(this.i < this.items.length - 1 ? ['▼'] : []), ...(this.i > 0 ? ['▲'] : [])]
  }
  screen(): WizScreen {
    const it = this.items[this.i]
    if (it.text) return { k: 'solution', title: [], label: '', text: this.m.t(it.text) }
    return { k: 'solution', title: it.title.map((t) => this.m.t(t)), label: it.label, result: this.shown!.view(), pan: this.pan }
  }
}

export class InequalityUi implements Ui {
  m: Wiz
  back: () => void
  private found: ReturnType<typeof inequality>
  decimal = false
  private pan = 0
  constructor(m: Wiz, k: Real[], rel: Rel, back: () => void) {
    this.m = m
    this.back = back
    this.found = inequality(k, rel)
    this.decimal = m.decimalFirst
  }
  act(a: string) {
    if (a === 'ac' || a === '=' || a === 'back') this.back()
    if (a === 'sd') this.decimal = !this.decimal
    if (a === 'right' || a === 'left') {
      const s = this.screen()
      const room = s.k === 'solution' && s.result ? this.m.overflow(s.result) : 0
      this.pan = Math.min(room, Math.max(0, this.pan + (a === 'right' ? 1 : -1)))
    }
  }
  /** The solution as text and values, for the screen and for programs. */
  screen(): WizScreen {
    const { pieces, strict } = this.found
    if (typeof pieces === 'string') return { k: 'solution', title: [], label: '', text: this.m.t(pieces === 'all' ? 'All Real Numbers' : 'No Solution') }
    const rel = strict ? '<' : '≤'
    const f = this.m.format()
    const used: Real[] = []
    const name = (v: Real) => {
      if (!used.includes(v)) used.push(v)
      return 'abcd'[used.indexOf(v)]
    }
    const exact = f.math && !this.decimal
    const val = (v: Real): Row => realViews(v, { ...f, recurring: false }).at(exact ? 0 : -1)!.row
    const pattern: string[] = []
    const values: Row = []
    pieces.forEach((p, i) => {
      if (i) values.push(',')
      if (p.eq) {
        pattern.push(`x=${name(p.eq)}`)
        values.push("'x", '=', ...val(p.eq))
        return
      }
      const lo = p.lo ? name(p.lo) + rel : ''
      const hi = p.hi ? rel + name(p.hi) : ''
      pattern.push(`${lo}x${hi}`)
      values.push(...(p.lo ? [...val(p.lo), rel] : []), "'x", ...(p.hi ? [rel, ...val(p.hi)] : []))
    })
    const title = pattern.join(this.m.set.comma ? ';' : ',')
    if (f.math && !this.m.decimalFirst) return { k: 'solution', title: [title], label: '', result: { kind: exact ? 'exact' : 'decimal', row: values }, pan: this.pan }
    return { k: 'values', title, cols: 1, rows: used.map((v, i) => ({ label: 'abcd'[i], value: val(v) })) }
  }
}

// ---------------------------------------------------------------- cells

/** Cut a number down to the six characters of a table cell. Extra decimals are dropped, not rounded. */
export function cellText(m: Wiz, v: Real | string | undefined, w = 6): string {
  if (v === undefined) return ''
  if (typeof v === 'string') return v
  const { s, e } = digitsOf(v.d, { mode: 'Norm', n: m.set.digits.mode === 'Norm' ? m.set.digits.n : 1 })
  const cut = (t: string, n: number) => t.slice(0, n).replace(/\.$/, '')
  if (e === undefined && (s.length <= w || s.slice(0, w + 1).includes('.'))) return s.length <= w ? s : cut(s, w)
  const x = e === undefined ? digitsOf(v.d, { mode: 'Sci', n: 0 }) : { s, e }
  const tail = `ᴇ${x.e}`
  const mant = x.s.includes('.') ? x.s.replace(/\.?0+$/, '') : x.s
  return cut(mant, Math.max(mant.startsWith('-') ? 2 : 1, w - tail.length)) + tail
}

export interface GridSpec {
  style: 'bars' | 'matrix'
  corner?: string
  cols: string[]
  side?: string[]
  /** Rows holding data. */
  rows: () => number
  /** When above zero, one blank row follows the data, up to this many rows. */
  open: number
  get: (r: number, c: number) => Real | string | undefined
  put?: (r: number, c: number, v: Real) => void
  /** Columns that can be typed into. */
  editable?: (r: number, c: number) => boolean
  next: (r: number, c: number) => [number, number]
  solve?: (g: GridUi) => void
  remove?: (r: number) => void
  insert?: (r: number) => void
  clear?: () => void
  ac: (g: GridUi) => void
  back?: (g: GridUi) => void
  other?: (a: string, g: GridUi) => boolean | void
  store?: (v: VarName, g: GridUi) => void
}
/** Editor for lists of data, matrices and tables: four rows at a time. */
export class GridUi implements Ui {
  m: Wiz
  spec: GridSpec
  r = 0
  c = 0
  ed = new Line(false)
  typing = true
  private top = 0
  private left = 0
  constructor(m: Wiz, spec: GridSpec) {
    this.m = m
    this.spec = spec
  }
  private get height() {
    const n = this.spec.rows()
    return this.spec.open ? Math.min(this.spec.open, n + 1) : n
  }
  private get canType() {
    return !!this.spec.put && (this.spec.editable?.(this.r, this.c) ?? true)
  }
  insertRow() {
    if (!this.spec.insert || this.r >= this.spec.rows() || this.spec.rows() >= this.spec.open) return
    this.spec.insert(this.r)
  }
  clearAll() {
    this.spec.clear?.()
    this.r = this.c = this.top = 0
  }
  /** Value of the current cell. */
  get value() {
    return this.spec.get(this.r, this.c)
  }
  private set(v: Real) {
    this.spec.put!(this.r, this.c, { ...v, f: v.f & R.DMS ? 0 : v.f })
    const [r, c] = this.spec.next(this.r, this.c)
    this.r = Math.min(r, this.height - 1)
    this.c = c
  }
  store = (name: VarName) => {
    if (this.spec.store) return this.spec.store(name, this)
    const v = this.value
    if (v !== undefined && typeof v !== 'string') this.m.vars[name] = v
  }
  act(a: string) {
    const { ed, m, spec } = this
    if (!ed.empty) {
      if (a === 'ac' || a === 'back') return ed.clear()
      if (a === '=' || a === 's=') {
        return tried(this, ed, () => {
          const v = m.realOf(ed.root)
          ed.clear()
          this.set(v)
        })
      }
      if (a === 'up') return ed.home()
      if (a === 'down') return ed.end()
      ed.key(a)
      return
    }
    if (spec.other?.(a, this)) return
    switch (a) {
      case 'ac': return spec.ac(this)
      case 'back': return (spec.back ?? spec.ac)(this)
      case '=': return tried(this, undefined, () => spec.solve?.(this))
      case 'up': this.r = (this.r - 1 + this.height) % this.height; return
      case 'down': this.r = (this.r + 1) % this.height; return
      case 'pgup': this.r = Math.max(0, this.r - 4); return
      case 'pgdn': this.r = Math.min(this.height - 1, this.r + 4); return
      case 'left': if (this.c > 0) this.c--; return
      case 'right': if (this.c < spec.cols.length - 1) this.c++; return
      case 'del':
        if (spec.remove && this.r < spec.rows()) spec.remove(this.r)
        this.r = Math.min(this.r, this.height - 1)
        return
    }
    if (this.canType && /^[TL]:|^x10$/.test(a)) ed.key(a)
  }
  screen(): WizScreen {
    const { spec, m } = this
    const h = this.height
    this.r = Math.min(this.r, h - 1)
    const wide = spec.cols.length > 3 ? 3 : spec.cols.length
    const show = 4
    this.top = Math.max(Math.min(this.top, this.r, Math.max(0, h - show)), this.r - show + 1, 0)
    const w = spec.style === 'matrix' ? 4 : wide
    this.left = Math.max(Math.min(this.left, this.c), this.c - w + 1)
    const cols = spec.cols.slice(this.left, this.left + w)
    const n = spec.style === 'bars' ? show : Math.min(show, h)
    const v = this.value
    return {
      k: 'grid', style: spec.style, corner: spec.corner, side: spec.side?.map((t) => m.t(t)), cols,
      rows: Array.from({ length: n }, (_, i) => ({ label: String(this.top + i + 1), cells: cols.map((_, j) => cellText(m, spec.get(this.top + i, this.left + j))) })),
      cur: { r: this.r - this.top, c: this.c - this.left },
      value: this.ed.empty ? cellValue(m, v) : [], expr: this.ed.root, ...(this.ed.empty ? {} : { cursor: this.ed.cur }),
    }
  }
}
/** The current cell in full, at the bottom of the screen. */
export function cellValue(m: Wiz, v: Real | string | undefined): Row {
  if (v === undefined) return []
  if (typeof v === 'string') return [`'${v}`]
  const f = { ...m.format(), math: m.mathOut, recurring: false }
  const views = realViews(v, f)
  return views[firstView(v, views, f, m.decimalFirst)].row
}

export interface CoefSpec {
  title?: string
  brace?: boolean
  under?: boolean
  /** For each equation: text after each coefficient. */
  after: string[][]
  /** Coefficients on one line of the screen. */
  perLine: number
  /** Whether a sign is written between terms. */
  signs: boolean
  init: number
  /** Signs in the status line. */
  marks?: string[]
  solve: (k: Real[][], g: CoefUi) => void
  /** Extra keys, such as OPTN and TOOLS menus, are handled by the app. */
  acSets?: number
}
/** Coefficients written into the equation they belong to. */
export class CoefUi implements Ui {
  m: Wiz
  spec: CoefSpec
  k: Real[][]
  r = 0
  c = 0
  ed = new Line(false)
  typing = true
  constructor(m: Wiz, spec: CoefSpec) {
    this.m = m
    this.spec = spec
    this.k = this.fill(spec.init)
  }
  private fill(n: number): Real[][] {
    return this.spec.after.map((row) => row.map(() => R.int(n)))
  }
  private get width() {
    return this.spec.after[0].length
  }
  reset() {
    this.k = this.fill(this.spec.acSets ?? 0)
    this.r = this.c = 0
  }
  store = (name: VarName) => {
    this.m.vars[name] = this.k[this.r][this.c]
  }
  marks() {
    return this.spec.marks ?? []
  }
  act(a: string) {
    const { ed, m } = this
    const h = this.k.length
    const w = this.width
    if (!ed.empty) {
      if (a === 'ac' || a === 'back') return ed.clear()
      if (a === '=' || a === 's=') {
        return tried(this, ed, () => {
          const v = m.realOf(ed.root)
          this.k[this.r][this.c] = { ...v, f: v.f & R.DMS ? 0 : v.f }
          ed.clear()
          if (this.c + 1 < w) this.c++
          else if (this.r + 1 < h) [this.r, this.c] = [this.r + 1, 0]
        })
      }
      if (a === 'up') return ed.home()
      if (a === 'down') return ed.end()
      ed.key(a)
      return
    }
    switch (a) {
      case 'ac': return this.reset()
      case 'back': return m.menuBack()
      case '=': return tried(this, undefined, () => this.spec.solve(this.k, this))
      case 'left':
        if (this.c > 0) this.c--
        else if (this.r > 0) [this.r, this.c] = [this.r - 1, w - 1]
        return
      case 'right':
        if (this.c < w - 1) this.c++
        else if (this.r < h - 1) [this.r, this.c] = [this.r + 1, 0]
        return
      case 'up':
        if (h > 1) this.r = Math.max(0, this.r - 1)
        else if (this.c >= this.spec.perLine) this.c -= this.spec.perLine
        return
      case 'down':
        if (h > 1) this.r = Math.min(h - 1, this.r + 1)
        else if (this.c + this.spec.perLine < w) this.c += this.spec.perLine
        return
    }
    if (/^[TL]:|^x10$/.test(a)) ed.key(a)
  }
  screen(): WizScreen {
    const { spec, m } = this
    const w = this.width
    const per = spec.perLine
    const cell = (v: Real, c: number) => {
      const text = cellText(m, v)
      if (!spec.signs || c === 0) return { text }
      const constant = spec.brace && c === w - 1
      return text.startsWith('-') ? { sign: '-' as const, text: text.slice(1) } : { sign: constant ? (' ' as const) : ('+' as const), text }
    }
    const rows: { cells: { text: string; sign?: '+' | '-' | ' ' }[]; after: string[] }[] = []
    let cur = { r: this.r, c: this.c }
    if (this.k.length > 1) {
      // Systems scroll sideways, three terms at a time.
      const from = Math.max(0, Math.min(w - per, this.c - per + 1))
      this.k.forEach((row, r) => rows.push({ cells: row.slice(from, from + per).map((v, i) => cell(v, from + i)), after: spec.after[r].slice(from, from + per) }))
      cur = { r: this.r, c: this.c - from }
    } else {
      for (let i = 0; i < w; i += per) rows.push({ cells: this.k[0].slice(i, i + per).map((v, j) => cell(v, i + j)), after: spec.after[0].slice(i, i + per) })
      cur = { r: Math.floor(this.c / per), c: this.c % per }
    }
    return {
      k: 'coef', title: spec.title, brace: !!spec.brace, under: !!spec.under, rows, cur,
      value: this.ed.empty ? cellValue(m, this.k[this.r][this.c]) : [], expr: this.ed.root, ...(this.ed.empty ? {} : { cursor: this.ed.cur }),
    }
  }
}

export const isComplex = (v: Value): v is V.Cx => v.k === 'c'
export { CalcError }
