/** The calculation screen of the newer models, and the results it shows. */
import * as R from '../real.ts'
import type { Real } from '../real.ts'
import * as V from '../values.ts'
import type { Value } from '../values.ts'
import * as X from '../exact.ts'
import { CalcError } from '../errors.ts'
import { Editor, cloneRow, size, type Cursor } from '../editor.ts'
import { parseLine, varsIn, type Ast, type Stmt } from '../parser.ts'
import { baseText, evalBase, evalTop, evaluate, solve, type Base, type Ctx, type Pair } from '../eval.ts'
import { dmsRow, engRow, engStart, factorRow, firstView, numberRow, realViews, viewsOf, type Format, type View } from '../format.ts'
import { ENG_POWER } from '../science.ts'
import { TOK, type Row, type TplKind, type VarName } from '../tokens.ts'
import type { Ui, WizScreen } from './types.ts'
import type { Wiz } from './machine.ts'
import { TextUi } from './ui.ts'

/** The input line of these models: 199 bytes, one level of undo, and jumps out of templates. */
export class Line extends Editor {
  private prev?: { root: Row; cur: Cursor }
  constructor(math: boolean) {
    super(math, 199)
  }
  static of(row: Row, math = false): Line {
    const l = new Line(math)
    l.load(row)
    return l
  }
  /** Returns false when the key means nothing to an input line. */
  key(a: string): boolean {
    const before = { root: cloneRow(this.root), cur: structuredClone(this.cur) }
    const edited = this.apply(a)
    if (edited === 'edit') this.prev = before
    return !!edited
  }
  private apply(a: string): 'edit' | 'move' | undefined {
    if (a.startsWith('T:')) return this.token(a.slice(2)), 'edit'
    if (a === 'x10') {
      if (!this.math) for (const t of ['*', '1', '0', '^(']) this.token(t)
      else {
        for (const t of ['*', '1', '0']) this.token(t)
        this.template('pow')
      }
      return 'edit'
    }
    if (a.startsWith('L:')) {
      const k = a.slice(2) as TplKind
      if (this.math) this.template(k)
      else if (k === 'logb') this.token('log(')
      else if (k === 'mixed') return 'move'
      else this.template(k)
      return 'edit'
    }
    switch (a) {
      case 'left': return this.left() || this.end(), 'move'
      case 'right': return this.right() || this.home(), 'move'
      case 'jump<': return this.jump('left'), 'move'
      case 'jump>': return this.jump('right'), 'move'
      case 'del': return this.del(), 'edit'
      case 'ins': return (this.ins = !this.ins), 'move'
      case 'undo': {
        const p = this.prev
        if (p) {
          this.prev = { root: this.root, cur: this.cur }
          this.root = p.root
          this.cur = p.cur
        }
        return 'move'
      }
    }
    return undefined
  }
  get shape(): 'bar' | 'over' | 'insert' | 'full' {
    if (this.used >= this.max - 10) return 'full'
    return this.ins ? (this.math ? 'insert' : 'over') : 'bar'
  }
}

export interface ResultState {
  shown: Row
  v?: Value | Pair
  views: View[]
  i: number
  over?: { kind: 'dms' } | { kind: 'eng'; e: number } | { kind: 'factors' }
  cfmt?: Format['complex']
  base?: true
  mixed?: boolean
  /** ◀ and ▶ move the decimal point (fx-880BTG). */
  eng?: boolean
  /** Changed with the FORMAT menu; OK brings back the first form. */
  turned?: boolean
  /** Asked for in decimal form with ≈. */
  dec?: boolean
  /** True or False, in Verify. */
  text?: string
}

/** The part shared by every screen that shows a value: S⇔D, FORMAT, ENG, °'" and FACT. */
export class Shown {
  m: Wiz
  st: ResultState
  constructor(m: Wiz, st: ResultState) {
    this.m = m
    this.st = st
  }
  static of(m: Wiz, shown: Row, v: Value | Pair, decimal = false, cfmt?: Format['complex']): Shown {
    const s = new Shown(m, { shown, v, views: [], i: 0, cfmt, dec: decimal })
    s.build(decimal)
    return s
  }
  private build(decimal: boolean) {
    const { st, m } = this
    if (!st.v || st.base) return
    const f: Format = { ...m.format(), ...(st.cfmt ? { complex: st.cfmt } : {}) }
    st.views = viewsOf(st.v, f)
    const dec = decimal || m.decimalFirst
    st.i = st.v.k === 'r' ? firstView(st.v, st.views, f, dec) : dec ? st.views.length - 1 : f.math ? 0 : st.views.length - 1
    st.over = st.v.k === 'r' && st.v.f & R.DMS && dmsRow(st.v.d) ? { kind: 'dms' } : undefined
    st.mixed = undefined
  }
  refresh() {
    this.build(false)
  }

  // The FORMAT menu of the fx-880BTG.

  /** Forms this result can be shown in, by menu text. */
  formats(): string[] {
    const { st, m } = this
    if (st.base || st.text || !st.v) return []
    if (st.v.k === 'c') return ['Standard', 'Decimal', 'Rectangular Coord', 'Polar Coord']
    const r = this.real
    if (!r) return []
    const q = X.asRat(r.x ?? R.recognise(r.d))
    const out = ['Standard', 'Decimal']
    if (m.app === 'Calculate') {
      if (R.isInt(r) && r.d.gt(0) && r.d.lt(1e10)) out.push('Prime Factor')
      if (st.views.some((v) => v.kind === 'recurring')) out.push('Recurring Decimal')
    }
    if (q && q.d !== 1n && realViews(r, { ...m.format(), mixed: false })[0].kind === 'exact') out.push('Improper Fraction', 'Mixed Fraction')
    out.push('ENG Notation')
    if (dmsRow(r.d)) out.push('Sexagesimal')
    return out
  }
  convert(to: string) {
    const { st } = this
    switch (to) {
      case 'Standard':
        this.build(false)
        st.i = 0
        st.over = undefined
        break
      case 'Decimal': this.pick('decimal'); break
      case 'Recurring Decimal': this.pick('recurring'); break
      case 'Prime Factor': this.factors(); break
      case 'Rectangular Coord': case 'Polar Coord':
        st.cfmt = to === 'Polar Coord' ? 'r∠θ' : 'a+bi'
        this.build(st.i > 0 || !!st.dec)
        break
      case 'Improper Fraction': case 'Mixed Fraction': this.setMixed(to === 'Mixed Fraction'); break
      case 'ENG Notation':
        this.shift(false)
        st.eng = true
        break
      case 'Sexagesimal': st.over = { kind: 'dms' }; break
    }
    st.turned = true
  }
  /** Back to the form the result had at first. */
  reset(): boolean {
    const { st } = this
    if (!st.turned) return false
    st.turned = undefined
    st.cfmt = undefined
    this.build(!!st.dec)
    return true
  }
  /** While the decimal point is being moved, the other keys do nothing. */
  engKey(a: string): boolean {
    const { st } = this
    if (!st.eng) return false
    if (a === 'left' || a === 'right') this.shift(a === 'left')
    else if (a === 'back' || a === '=' || a === 'ac') st.eng = undefined
    return true
  }
  /** The value as a single number, where there is one. */
  get real(): Real | undefined {
    return this.st.v?.k === 'r' ? this.st.v : undefined
  }
  view(): View {
    const { st, m } = this
    const r = this.real
    if (st.text) return { kind: 'text', row: [`'${st.text}`] }
    if (st.base && r) return { kind: 'text', row: baseRow(r, m.base) }
    if (st.over && r) {
      if (st.over.kind === 'dms') return { kind: 'dms', row: dmsRow(r.d)! }
      if (st.over.kind === 'eng') return { kind: 'eng', row: this.engView(r, st.over.e)! }
      return { kind: 'factors', row: factorRow(r) }
    }
    const v = st.views[st.i]
    if (m.set.engSym && r && v.kind === 'decimal') {
      const e = engStart(r.d, m.set.digits)
      const row = e ? this.engView(r, e) : undefined
      if (row) return { kind: 'eng', row }
    }
    return v
  }
  /** a×10ⁿ, or a followed by an engineer symbol when that setting is on. */
  private engView(r: Real, e: number): Row | undefined {
    if (!this.m.set.engSym) return engRow(r.d, e)
    const sym = Object.keys(ENG_POWER).find((k) => ENG_POWER[k] === e)
    const row = engRow(r.d, e)
    if (!row || (e && !sym)) return row
    const digits = row.slice(0, row.indexOf("'⏨"))
    return sym ? [...digits, `eng:${sym}`] : digits
  }
  /** ENG and SHIFT ENG: move the decimal point by three places. */
  shift(up: boolean): boolean {
    const { st, m } = this
    const r = this.real
    if (!r) return false
    const start = engStart(r.d, m.set.digits)
    const e = st.over?.kind === 'eng' ? st.over.e + (up ? 3 : -3) : m.set.engSym && st.views[st.i].kind === 'decimal' && start ? start + (up ? 3 : -3) : start + (up ? 3 : 0)
    if (this.engView(r, e)) st.over = { kind: 'eng', e }
    return true
  }
  setMixed(mixed: boolean): boolean {
    const { st, m } = this
    const r = this.real
    const q = r && X.asRat(r.x ?? R.recognise(r.d))
    if (!r || !q || q.d === 1n) return false
    const views = realViews(r, { ...m.format(), mixed })
    if (views[0].kind !== 'exact') return false
    Object.assign(st, { views, mixed, over: undefined, i: 0 })
    return true
  }
  factors() {
    const r = this.real
    if (!r || !R.isInt(r)) throw new CalcError('Math ERROR')
    factorRow(r)
    this.st.over = { kind: 'factors' }
  }
  toggleDms() {
    const { st } = this
    const r = this.real
    if (!r) return
    if (st.over?.kind === 'dms') {
      st.over = undefined
      st.i = st.views.length - 1
    } else if (dmsRow(r.d)) st.over = { kind: 'dms' }
  }
  /** Show the form of this kind; false when the result has none. */
  pick(kind: View['kind']): boolean {
    const { st } = this
    const i = st.views.findIndex((v) => v.kind === kind)
    if (i < 0) return false
    st.i = i
    st.over = undefined
    return true
  }
  /** The keys of the fx-580VN X. Returns true when the key was handled. */
  act(a: string): boolean {
    const { st, m } = this
    if (st.base || st.text) return ['sd', 'mixed', 'fact', 'eng', 'eng<'].includes(a)
    const pair = st.v?.k === 'p' && st.v.kind === '÷R'
    switch (a) {
      case 'sd':
        if (pair) return true
        if (st.over) {
          // From an engineering form, S⇔D gives the plain decimal.
          if (st.over.kind === 'eng') st.i = st.views.length - 1
          st.over = undefined
        } else st.i = (st.i + 1) % st.views.length
        return true
      case 'mixed':
        this.setMixed(st.views[st.i]?.kind === 'exact' && !st.over ? !(st.mixed ?? m.set.mixed) : true)
        return true
      case 'T:dms':
        if (!this.real) return true
        this.toggleDms()
        return true
      case 'eng': case 'eng<':
        this.shift(a === 'eng<')
        return true
      case 'fact':
        if (m.app !== 'Calculate' || !this.real) return true
        if (st.over?.kind === 'factors') st.over = undefined
        else this.factors()
        return true
    }
    return false
  }
}
export const baseRow = (v: Real, b: Base): Row => [...baseText(BigInt(v.d.toFixed(0)), b, true)].map((c) => (c === '-' ? 'neg' : /[A-F]/.test(c) ? `h${c}` : c))

/** Pressed right after a result, these continue from Ans. */
const CONTINUES = new Set(['op', 'post', 'low', 'rel'])
/** Parts of an expression that SOLVE cannot handle. */
export const unsolvable = (a: Ast): boolean =>
  a.n === 'fn' ? ['Σ(', 'Π(', 'Pol(', 'Rec('].includes(a.id) || a.args.some(unsolvable)
    : a.n === 'bin' ? a.op === '÷R' || unsolvable(a.a) || unsolvable(a.b)
      : a.n === 'neg' || a.n === 'post' ? unsolvable(a.a) : a.n === 'dms' ? a.p.some(unsolvable) : false

export class CalcUi implements Ui {
  m: Wiz
  ed: Line
  res?: Shown
  /** Index in the history while scrolling back. */
  at?: number
  /** Line input keeps earlier calculations on the screen until AC. */
  above: { expr: Row; result: View }[] = []
  typing = true
  private stmts: Stmt[] = []
  private si = 0
  /** Set while CALC is active, so = asks for values again. */
  private again?: () => void
  private pan = 0

  constructor(m: Wiz) {
    this.m = m
    this.ed = new Line(m.mathIn)
  }

  screen(): WizScreen {
    const { m, ed, res } = this
    const head = m.app === 'Base-N' ? m.baseLabel(m.base) : undefined
    const base = { k: 'calc' as const, head, math: m.mathIn, ...(m.mathIn ? {} : { above: this.above }) }
    if (res) return { ...base, expr: this.shownRow(), result: res.view(), pan: this.pan, ...(res.st.eng ? { eng: true } : {}) }
    const foot = ed.empty && !this.above.length ? m.footer() : undefined
    return { ...base, expr: ed.root, cursor: ed.cur, shape: ed.shape, ...(foot ? { foot } : {}) }
  }
  /** A statement that is followed by another keeps its colon. */
  private shownRow(): Row {
    const s = this.res!.st.shown
    return this.si < this.stmts.length - 1 ? [...s, ':'] : s
  }
  marks(): string[] {
    const h = this.m.history
    const out: string[] = []
    const i = this.at ?? h.length - 1
    if (this.res && this.si < this.stmts.length - 1) out.push('Disp')
    if (this.res && this.at !== undefined && i < h.length - 1) out.push('▼')
    if (this.res ? i > 0 || (i === 0 && this.at === undefined) : this.ed.empty && h.length > 0) out.push('▲')
    return out
  }
  refresh() {
    this.res?.refresh()
  }
  /** Start afresh on the same screen, as after AC. */
  private blank() {
    this.m.ui = new CalcUi(this.m)
  }
  private fix = () => ({
    ed: this.ed,
    back: () => {
      this.res = undefined
      this.m.ui = this
    },
    clear: () => this.blank(),
  })
  private keepLine() {
    if (!this.m.mathIn && this.res) this.above.push({ expr: this.shownRow(), result: this.res.view() })
    if (this.above.length > 8) this.above.shift()
  }
  /** Go back to editing what was just calculated. */
  edit(at: 'start' | 'end') {
    this.res = undefined
    this.again = undefined
    this.pan = 0
    if (at === 'end') this.ed.end()
    else this.ed.home()
  }

  canStore() {
    return !!this.res?.st.v
  }
  act(a: string): void {
    const { m, ed } = this
    if (!m.numbered && this.res?.engKey(a)) return
    if (a === 'ac') return this.blank()
    if (a.startsWith('base:')) {
      m.attempt(() => {
        const b = a.slice(5) as Base
        if (this.res?.real) baseText(BigInt(this.res.real.d.toFixed(0)), b, true)
        m.base = b
      }, this.fix())
      return
    }
    if (a === 'up' || a === 'down') return this.vertical(a)
    if (a === '=' || a === 's=') return this.equals(a === 's=')
    if (a === 'calc') return this.again ? this.again() : this.startCalc()
    if (a === 'solve') return this.startSolve()
    if (a === 'm+' || a === 'm-') return this.memory(a)
    if (this.res) {
      if (a === 'back') return this.edit('end')
      if (['left', 'right', 'pgup', 'pgdn'].includes(a)) {
        const room = m.overflow(this.res.view())
        if (room > 0) {
          this.pan = { left: Math.max(0, this.pan - 1), right: Math.min(room, this.pan + 1), pgup: 0, pgdn: room }[a as 'left']
          return
        }
        if (a === 'pgup' || a === 'pgdn') return
        return this.edit(a === 'left' ? 'end' : 'start')
      }
      if (!m.numbered) {
        if (a === 'del' || a === 'ins' || a.startsWith('jump')) return
        if (a === 'undo') return this.edit('end')
        if (this.res.st.text && this.stmts[0]?.chain?.length === 1 && ['=', 'rel'].includes(TOK[a.slice(2)]?.c)) return this.carry(a.slice(2))
        this.fresh(CONTINUES.has(TOK[a.slice(2)]?.c) || ['L:frac', 'L:pow', 'x10'].includes(a) || (a === 'L:root' && !m.mathIn))
        ed.key(a)
        return
      }
      let done = false
      const st = { ...this.res.st }
      m.attempt(() => (done = this.res!.act(a)), { ...this.fix(), back: () => {
        this.res = new Shown(m, st)
        m.ui = this
      } })
      if (done || m.ui !== this || a === 'del' || a === 'ins' || a === 'undo' || a.startsWith('jump')) return
      this.fresh(CONTINUES.has(TOK[a.slice(2)]?.c) || a === 'L:frac' || a === 'L:pow' || a === 'x10' || a === 'L:inv')
    }
    if (a === 'back') return m.escape(this)
    if (ed.empty && (a === 'left' || a === 'right') && m.last && !this.above.length && m.numbered) {
      // After AC the last expression can be brought back.
      ed.load(m.last)
      if (a === 'right') ed.home()
      return
    }
    if (a === 'pgup') return ed.home()
    if (a === 'pgdn') return ed.end()
    ed.key(a)
  }
  /** Typing after a result starts a new line; operators carry on from Ans. */
  private fresh(withAns: boolean) {
    this.keepLine()
    this.res = undefined
    this.again = undefined
    this.at = undefined
    this.pan = 0
    this.stmts = []
    this.si = 0
    this.ed.clear()
    if (withAns) this.ed.token('Ans')
  }
  /** Put a token in from a menu or a list. */
  insert(id: string) {
    this.act(`T:${id}`)
  }

  private equals(decimal: boolean) {
    const { m, ed } = this
    if (this.again && this.res && this.si >= this.stmts.length - 1) return this.again()
    if (this.res && this.si < this.stmts.length - 1) {
      this.keepLine()
      this.si++
      return this.step(decimal)
    }
    if (this.res && m.resetForm(this.res)) return
    if (m.numbered && this.res?.st.text === 'True' && this.stmts[0]?.chain?.length === 1) return this.carry('=')
    if (ed.empty) return
    if (this.res) this.keepLine()
    this.execute(decimal)
  }

  /** The right-hand side becomes the left-hand side of the next check. */
  private carry(rel: string) {
    const { ed } = this
    const at = ed.root.findIndex((n) => typeof n === 'string' && ['=', 'rel'].includes(TOK[n].c))
    const next = [...cloneRow(ed.root.slice(at + 1)), rel]
    this.fresh(false)
    ed.load(next)
  }

  private vertical(a: 'up' | 'down') {
    const { m, ed } = this
    const h = m.history
    if (!this.res) {
      if (!ed.empty) {
        if (!(a === 'up' ? ed.up() : ed.down())) {
          if (a === 'up') ed.home()
          else ed.end()
        }
        return
      }
      if (a === 'up' && h.length) this.showHistory(h.length - 1)
      return
    }
    const i = this.at === undefined ? (a === 'up' ? h.length - 2 : h.length) : this.at + (a === 'up' ? -1 : 1)
    if (i >= 0 && i < h.length) this.showHistory(i)
  }
  private showHistory(i: number) {
    const { root, result } = this.m.history[i]
    this.at = i
    this.above = []
    this.ed.load(root)
    this.stmts = []
    this.si = 0
    this.pan = 0
    this.again = undefined
    this.res = new Shown(this.m, { ...result })
  }

  private parse(root: Row): Stmt[] {
    const { m } = this
    const verify = m.verifying(root)
    const list = parseLine(root, { baseN: m.app === 'Base-N', verify })
    if (list.some((s) => s.rhs || s.solveFor)) throw new CalcError('Syntax ERROR', { path: [], pos: root.length })
    return list
  }
  private execute(decimal: boolean) {
    const { m, ed } = this
    m.last = cloneRow(ed.root)
    m.attempt(() => {
      this.stmts = this.parse(ed.root)
      this.si = 0
      this.step(decimal)
    }, this.fix())
  }

  /** Evaluate the current statement and show its result. */
  private step(decimal: boolean, suffix: Row = []) {
    const { m } = this
    m.attempt(() => {
      const s = this.stmts[this.si]
      const c = m.ctx()
      const shown = [...s.shown, ...suffix]
      if (m.app === 'Base-N') {
        const v = R.int(evalBase(s.ast, c))
        m.setAns(v)
        this.res = new Shown(m, { shown, v, views: [], i: 0, base: true })
      } else if (s.chain) {
        const ok = holds(s, c)
        m.setAns(R.int(ok ? 1 : 0))
        this.res = new Shown(m, { shown, v: R.int(ok ? 1 : 0), views: [], i: 0, text: ok ? 'True' : 'False' })
      } else {
        const v = evalTop(s.rhs ?? s.ast, c)
        if (v.k === 'm' || v.k === 'v') {
          m.showCells(v)
          return
        }
        if (v.k === 'p' && v.kind === '÷R' && m.numbered) Object.assign(m.vars, { E: v.a, F: v.b })
        if (s.rhs && s.ast.n === 'atom') m.vars[s.ast.id[1] as VarName] = v.k === 'p' ? v.a : v
        m.setAns(v.k === 'p' ? v.a : v)
        this.res = Shown.of(m, shown, v, decimal, s.cfmt)
      }
      this.pan = 0
      if (this.si === this.stmts.length - 1) this.remember()
    }, this.fix())
  }
  private remember() {
    const { m } = this
    if (!m.keepsHistory) return
    const one = this.stmts.length === 1 && !this.stmts[0].rhs
    m.history.push({ root: cloneRow(one ? this.stmts[0].shown : this.ed.root), result: { ...this.res!.st } })
    this.at = undefined
    // Edits start from the expression with its automatic brackets.
    if (one) this.ed.load(this.stmts[0].shown)
    while (m.history.length > 1 && m.history.reduce((s, x) => s + size(x.root) + 4, 0) > 400) m.history.shift()
  }

  /** Evaluate what is typed (or take the current result) for STO, M+ and M-. */
  private settle(suffix: Row): Value | undefined {
    const { m, ed } = this
    if (this.res) {
      const v = this.res.st.v
      this.keepLine()
      this.res = new Shown(m, { ...this.res.st, shown: ['Ans', ...suffix] })
      ed.load(['Ans'])
      this.stmts = []
      this.si = 0
      this.again = undefined
      return v?.k === 'p' ? v.a : v
    }
    if (ed.empty) return undefined
    let ok = false
    m.attempt(() => {
      this.stmts = this.parse(ed.root)
      if (this.stmts.length > 1) throw new CalcError('Syntax ERROR')
      this.si = 0
      this.step(false, suffix)
      ok = m.ui === this
    }, this.fix())
    return ok ? m.ans : undefined
  }
  store(name: VarName) {
    if (!this.m.numbered) {
      const v = this.res?.st.v
      if (v) this.m.vars[name] = v.k === 'p' ? v.a : v
      return
    }
    const v = this.settle([`'→`, `v${name}`])
    if (v) this.m.vars[name] = v
  }
  private memory(a: 'm+' | 'm-') {
    const { m } = this
    const v = this.settle([a === 'm+' ? "'M+" : "'M−"])
    if (!v || v.k === 'm' || v.k === 'v') return
    m.attempt(() => {
      const M = m.vars.M as Real | V.Cx
      m.vars.M = V.cAdd(M, a === 'm+' ? v : V.cNeg(v))
    }, this.fix())
  }

  // -------------------------------------------------------------- CALC and SOLVE

  startCalc() {
    const { m, ed } = this
    if (!m.canCalc || ed.empty) return
    m.last = cloneRow(ed.root)
    m.attempt(() => {
      const stmts = parseLine(ed.root)
      if (stmts.some((s) => s.solveFor || (s.rhs && !(s.ast.n === 'atom' && /^v[A-Za-z]$/.test(s.ast.id))))) throw new CalcError('Syntax ERROR')
      const names = [...new Set(stmts.flatMap((s) => varsIn(s.rhs ? { ...s, ast: s.rhs, rhs: undefined } : s)))]
      const run = () => {
        this.stmts = stmts
        this.si = 0
        m.ui = this
        this.step(false)
      }
      if (!names.length) return run()
      this.again = () => {
        this.res = undefined
        // The fx-880BTG goes back to the expression, the other model to an empty line.
        m.ui = new PromptsUi(m, ed.root, names, run, () => (m.numbered ? this.blank() : (m.ui = this)), 'run')
      }
      this.again()
    }, this.fix())
  }

  startSolve() {
    const { m, ed } = this
    if (m.app !== 'Calculate' || ed.empty) return
    m.last = cloneRow(ed.root)
    m.attempt(() => {
      const [s, ...more] = parseLine(ed.root)
      if (more.length || s.solveFor || unsolvable(s.ast) || (s.rhs && unsolvable(s.rhs))) throw new CalcError('Syntax ERROR')
      const names = varsIn(s)
      if (!names.length) throw new CalcError('Variable ERROR')
      const start = () => {
        const p: PromptsUi = new PromptsUi(m, ed.root, names, (name) => go(name, p), () => this.blank(), 'solve')
        m.ui = p
      }
      const go = (name: VarName, p: PromptsUi, from?: Real) => {
        m.attempt(() => {
          const r = solve(s.ast, s.rhs, name, from ?? (m.vars[name] as Real), m.ctx())
          if (!r.converged) {
            m.ui = new TextUi([m.t('Continue:[=]'), `${name}=`, `  ${m.plain(r.x)}`], { '=': () => go(name, p, r.x), ac: () => this.blank() })
            return
          }
          m.vars[name] = r.x
          m.setAns(r.x)
          m.ui = new SolvedUi(m, ed.root, name, r.x, r.diff, () => (m.ui = p), () => this.blank())
        }, { ed, back: () => (this.res = undefined, m.ui = this), clear: () => this.blank() })
      }
      start()
    }, this.fix())
  }
}

/** Is every relation of the chain true? Values are compared as they are kept, to ten digits or more. */
export function holds(s: Stmt, c: Ctx): boolean {
  let left = evaluate(s.ast, c)
  for (const { rel, ast } of s.chain!) {
    const right = evaluate(ast, c)
    if (!compare(left, rel, right)) return false
    left = right
  }
  return true
}
export function compare(a: Value, rel: string, b: Value): boolean {
  if (a.k === 'c' || b.k === 'c') {
    if (!['r', 'c'].includes(a.k) || !['r', 'c'].includes(b.k)) throw new CalcError('Math ERROR')
    const [p, q] = [a, b] as [Real | V.Cx, Real | V.Cx]
    if (rel !== '=' && rel !== '≠') throw new CalcError('Math ERROR')
    const eq = close(V.re(p), V.re(q)) && close(V.im(p), V.im(q))
    return rel === '=' ? eq : !eq
  }
  if (a.k !== 'r' || b.k !== 'r') throw new CalcError('Math ERROR')
  const eq = close(a, b)
  switch (rel) {
    case '=': return eq
    case '≠': return !eq
    case '>': return !eq && R.cmp(a, b) > 0
    case '<': return !eq && R.cmp(a, b) < 0
    case '≥': return eq || R.cmp(a, b) > 0
    default: return eq || R.cmp(a, b) < 0
  }
}
/** Equal exactly where both are exact, otherwise to the digits that rounding leaves reliable. */
function close(a: Real, b: Real): boolean {
  if (a.x && b.x) return X.same(a.x, b.x)
  if (a.d.eq(b.d)) return true
  const big = R.D34.max(a.d.abs(), b.d.abs())
  return a.d.minus(b.d).abs().lte(big.times(`1e-${R.base().precision - 3}`))
}

/** The values CALC and SOLVE ask for, one after another at the bottom of the screen. */
export class PromptsUi implements Ui {
  m: Wiz
  expr: Row
  names: VarName[]
  i = 0
  ed = new Line(false)
  typing = true
  private run: (at: VarName) => void
  private quit: () => void
  private kind: 'run' | 'solve'
  constructor(m: Wiz, expr: Row, names: VarName[], run: (at: VarName) => void, quit: () => void, kind: 'run' | 'solve') {
    this.m = m
    this.expr = expr
    this.names = names
    this.run = run
    this.quit = quit
    this.kind = kind
  }
  act(a: string) {
    const { m, ed } = this
    const name = this.names[this.i]
    if (a === 'ac') return ed.empty ? this.quit() : ed.clear()
    if (a === 'back') return ed.empty ? this.quit() : ed.clear()
    if (a === '=' || a === 's=') {
      if (!ed.empty) {
        m.attempt(() => {
          const v = m.app === 'Complex' ? m.valueOf(ed.root) : m.realOf(ed.root)
          if (v.k !== 'r' && v.k !== 'c') throw new CalcError('Math ERROR')
          m.vars[name] = v
          ed.clear()
          if (this.i < this.names.length - 1) this.i++
        }, { ed, back: () => (m.ui = this), clear: () => {
          ed.clear()
          m.ui = this
        } })
        return
      }
      if (this.kind === 'solve') return this.run(name)
      if (this.i < this.names.length - 1) this.i++
      else {
        this.i = 0
        this.run(name)
      }
      return
    }
    if (a === 'up' || a === 'down') {
      if (!ed.empty) return a === 'up' ? ed.home() : ed.end()
      this.i = Math.min(this.names.length - 1, Math.max(0, this.i + (a === 'up' ? -1 : 1)))
      return
    }
    if (['left', 'right', 'del'].includes(a) && ed.empty) return
    ed.key(a)
  }
  marks() {
    return [...(this.i < this.names.length - 1 ? ['▼'] : []), ...(this.i > 0 ? ['▲'] : [])]
  }
  screen(): WizScreen {
    const { m, ed } = this
    const name = this.names[this.i]
    const v = m.vars[name] ?? R.int(0)
    const bar = { label: TOK[`v${name}`].s, value: ed.empty ? m.plainRow(v) : ed.root, ...(ed.empty ? {} : { cursor: ed.cur }) }
    return { k: 'calc', math: m.mathIn, expr: this.expr, bar }
  }
}

/** What SOLVE found. */
export class SolvedUi implements Ui {
  m: Wiz
  private expr: Row
  private name: VarName
  private x: Real
  private diff: Real
  private next: () => void
  private quit: () => void
  constructor(m: Wiz, expr: Row, name: VarName, x: Real, diff: Real, next: () => void, quit: () => void) {
    this.m = m
    this.expr = expr
    this.name = name
    this.x = x
    this.diff = diff
    this.next = next
    this.quit = quit
  }
  act(a: string) {
    if (a === 'ac' || (a === '=' && !this.m.numbered)) this.quit()
    else if (a === '=' || a === 'solve' || a === 'back') this.next()
  }
  canStore() {
    return true
  }
  store(v: VarName) {
    this.m.vars[v] = this.x
  }
  screen(): WizScreen {
    const g = this.m.set.digits
    return { k: 'calc', math: this.m.mathIn, expr: this.expr, result: { kind: 'text', row: numberRow(this.x.d, g), label: `${TOK[`v${this.name}`].s}=`, below: { label: 'L−R=', row: numberRow(this.diff.d, g) } } }
  }
}
