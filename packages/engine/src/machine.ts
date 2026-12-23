/** The calculator as a device: press keys, read the screen. */
import * as R from './real.ts'
import type { Real } from './real.ts'
import * as V from './values.ts'
import type { Value } from './values.ts'
import * as X from './exact.ts'
import { CalcError, type ErrorKind, type ErrorPos } from './errors.ts'
import { Editor, cloneRow, size, type Cursor } from './editor.ts'
import { parseLine, varsIn, type Stmt } from './parser.ts'
import { baseText, evalBase, evalTop, evaluate, solve, type Base, type Ctx, type Mode, type Pair } from './eval.ts'
import { STAT_TYPES, Stats, binomial, inverseNormal, normalCd, normalPd, poisson, type StatType } from './stats.ts'
import { cubic, inequality, linear, quadratic, ratio, type Rel, type Root } from './solve.ts'
import { dmsRow, engRow, engStart, factorRow, firstView, numberRow, realViews, viewsOf, type Format, type View } from './format.ts'
import { digitsOf, type Digits } from './display.ts'
import { STAT_MENUS, TOK, TPL, VARS, VAR_KEYS, tok, type KeyId, type OldKey, type OldVar, type Row, type TplKind, type VarName } from './tokens.ts'

export interface Settings {
  io: 'MathO' | 'LineO' | 'LineIO'
  angle: R.Angle
  digits: Digits
  mixed: boolean
  complex: 'a+bi' | 'r∠θ'
  freq: boolean
  tableG: boolean
  recurring: boolean
  comma: boolean
  contrast: number
}
export const DEFAULTS: Settings = {
  io: 'MathO', angle: 'Deg', digits: { mode: 'Norm', n: 1 }, mixed: false, complex: 'a+bi', freq: false, tableG: true, recurring: true, comma: false, contrast: 5,
}

export interface GridScreen {
  k: 'grid'
  corner?: string
  cols: string[]
  rows: { label: string; cells: string[] }[]
  /** Highlighted cell, relative to the rows shown. */
  cur: { r: number; c: number }
  style: 'matrix' | 'bars'
  numbered: boolean
  note?: string
  side?: string
  value: Row
  expr: Row
  cursor?: Cursor
}
export type Screen =
  | { k: 'off' }
  | { k: 'calc'; title?: string; expr: Row; cursor?: Cursor; math: boolean; over?: boolean; result?: View; base?: string; note?: string; pan?: number }
  | { k: 'menu'; lines: string[]; entry?: string }
  | { k: 'error'; kind: ErrorKind }
  | { k: 'lines'; small: boolean; lines: { label?: string; row: Row }[] }
  | GridScreen

export interface Display {
  screen: Screen
  /** S A M STO RCL STAT CMPLX MAT VCT D R G FIX SCI Math ▼ ▲ Disp */
  indicators: string[]
  comma: boolean
}

interface Ui {
  act(a: string): void
  screen(): Screen
  marks?(): string[]
  /** Settings changed while this screen is open. */
  refresh?(): void
  store?(v: OldVar): void
}
interface Menu {
  pages: { lines: string[]; on: Record<string, () => void> }[]
  p: number
  /** Two-digit entry, as for constants. */
  entry?: { s: string; done: (n: number) => void }
}

type Triple = [string, string?, string?]
/** What each key does alone, after SHIFT, and after ALPHA. T: token, L: template. */
export const KEYMAP: Record<OldKey, Triple> = {
  SHIFT: ['shift', 'shift', 'shift'], ALPHA: ['alpha', 'alpha', 'alpha'], UP: ['up', 'up', 'up'], DOWN: ['down', 'down', 'down'], LEFT: ['left', 'left', 'left'], RIGHT: ['right', 'right', 'right'],
  MODE: ['mode', 'setup', 'mode'], ON: ['on', 'on', 'on'],
  CALC: ['calc', 'solve', 'T:='], INT: ['L:int', 'L:ddx', 'T::'], INV: ['T:inv', 'T:!'], LOGAB: ['L:logb', 'L:sum', 'L:prod'],
  FRAC: ['L:frac', 'L:mixed', 'T:÷R'], SQRT: ['L:sqrt', 'L:cbrt', 'L:rec'], SQ: ['T:²', 'T:³'], POW: ['L:pow', 'L:root'], LOG: ['T:log(', 'L:exp10'], LN: ['T:ln(', 'L:exp'],
  NEG: ['T:neg', 'T:∠', 'T:vA'], DMS: ['T:dms', 'fact', 'T:vB'], HYP: ['hyp', 'L:abs', 'T:vC'], SIN: ['T:sin(', 'T:asin(', 'T:vD'], COS: ['T:cos(', 'T:acos(', 'T:vE'], TAN: ['T:tan(', 'T:atan(', 'T:vF'],
  RCL: ['rcl', 'sto'], ENG: ['eng', 'eng<'], '(': ['T:(', 'T:%'], ')': ['T:)', 'T:,', 'T:vX'], SD: ['sd', 'mixed', 'T:vY'], 'M+': ['m+', 'm-', 'T:vM'],
  '7': ['T:7', 'const'], '8': ['T:8', 'conv'], '9': ['T:9', 'clr'], DEL: ['del', 'ins'], AC: ['ac', 'off'],
  '4': ['T:4', 'matrix'], '5': ['T:5', 'vector'], '6': ['T:6'], '*': ['T:*', 'T:P', 'T:GCD('], '/': ['T:/', 'T:C', 'T:LCM('],
  '1': ['T:1', 'stat'], '2': ['T:2', 'cmplx'], '3': ['T:3', 'base'], '+': ['T:+', 'T:Pol(', 'T:Int('], '-': ['T:-', 'T:Rec(', 'T:Intg('],
  '0': ['T:0', 'T:Rnd('], '.': ['T:.', 'T:Ran#', 'T:RanInt#('], EXP: ['T:E', 'T:π', 'T:e'], ANS: ['T:Ans', 'drg', 'T:PreAns'], '=': ['=', 's='],
}
const HEX_KEYS: Partial<Record<KeyId, string>> = { NEG: 'hA', DMS: 'hB', HYP: 'hC', SIN: 'hD', COS: 'hE', TAN: 'hF' }
const BASE_KEYS: Partial<Record<KeyId, Base>> = { SQ: 'DEC', POW: 'HEX', LOG: 'BIN', LN: 'OCT' }
const BASE_LABEL: Record<Base, string> = { DEC: 'Dec', HEX: 'Hex', BIN: 'Bin', OCT: 'Oct' }
/** Pressed right after a result, these continue from Ans. */
const CONTINUES = new Set(['op', 'post', 'low'])
const DIGIT = /^T:\d$/

const memoZero = () => Object.fromEntries(VARS.map((v) => [v, R.int(0)])) as Record<OldVar, Value>

export interface MachineOptions {
  /** Seed for Ran# and RanInt#, so that a run can be repeated. */
  seed?: number
  /** Largest number of function evaluations in one calculation. */
  maxWork?: number
}

export class Machine {
  mode: Mode = 'COMP'
  set: Settings = structuredClone(DEFAULTS)
  vars = memoZero()
  ans: Value = R.int(0)
  preAns: Value = R.int(0)
  mats: Record<string, V.Mat | undefined> = {}
  vcts: Record<string, V.Vct | undefined> = {}
  base: Base = 'DEC'
  stat?: { type: StatType; rows: { x: Real; y: Real; f: Real }[] }
  history: { root: Row; result: ResultState }[] = []
  mod: '' | 'S' | 'A' | 'STO' | 'RCL' = ''
  menu?: Menu
  ui: Ui
  on = true
  private rng: number
  private maxWork: number

  constructor(opt: MachineOptions = {}) {
    this.rng = (opt.seed ?? 1) >>> 0
    this.maxWork = opt.maxWork ?? 20000
    this.ui = new CalcUi(this)
  }

  random = () => {
    // mulberry32
    this.rng = (this.rng + 0x6d2b79f5) >>> 0
    let t = this.rng
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** STAT, BASE-N, MATRIX and VECTOR always use Linear Display. */
  get io(): Settings['io'] {
    return ['STAT', 'BASE-N', 'MATRIX', 'VECTOR'].includes(this.mode) ? 'LineIO' : this.set.io
  }
  get mathIn() {
    return this.io !== 'LineIO'
  }
  format(): Format {
    return { math: this.io === 'MathO', digits: this.set.digits, mixed: this.set.mixed, recurring: this.set.recurring, complex: this.set.complex, angle: this.set.angle }
  }
  ctx(): Ctx {
    return {
      mode: this.mode, angle: this.set.angle, digits: this.set.digits, base: this.base, vars: this.vars, ans: this.ans, preAns: this.preAns, mats: this.mats, vcts: this.vcts,
      stats: this.stat && new Stats(this.stat.type, this.stat.rows.map(({ x, y, f }) => ({ x: x.d, y: y.d, f: f.d }))),
      random: this.random, C: R.D15, budget: { left: this.maxWork },
    }
  }

  /** Evaluate a single value typed into a prompt or a table cell. */
  valueOf(root: Row): Value {
    const [s, ...more] = parseLine(root, { baseN: this.mode === 'BASE-N' })
    if (more.length || s.rhs || s.solveFor || s.cfmt) throw new CalcError('Syntax ERROR', { path: [], pos: root.length })
    return evaluate(s.ast, this.ctx())
  }
  realOf(root: Row): Real {
    const v = this.valueOf(root)
    if (v.k !== 'r') throw new CalcError('Math ERROR', { path: [], pos: root.length })
    return v
  }

  setAns(v: Value) {
    if (this.mode === 'COMP') this.preAns = this.ans
    this.ans = v
  }

  // -------------------------------------------------------------- keys

  press(key: KeyId): void {
    const mod = this.mod
    if (!this.on) {
      if (key === 'ON') this.powerOn()
      return
    }
    if (key === 'ON') return this.powerOn()
    if (key === 'SHIFT' || key === 'ALPHA') {
      const k = key === 'SHIFT' ? 'S' : 'A'
      this.mod = mod === k ? '' : k
      return
    }
    if (mod === 'STO' || mod === 'RCL') {
      this.mod = ''
      const name = VARS.find((v) => VAR_KEYS[v] === key)
      if (name) {
        if (mod === 'STO') this.ui.store?.(name)
        else this.recall(name)
      } else if (key === 'MODE') this.openMode()
      return
    }
    this.mod = ''
    if (!(key in KEYMAP)) return
    const [plain, shift, alpha] = KEYMAP[key as OldKey]
    let a = mod === 'S' ? shift : mod === 'A' ? alpha : plain
    if (!mod && this.mode === 'CMPLX' && key === 'ENG') a = 'T:i'
    if (!mod && this.mode === 'BASE-N' && !this.menu) {
      if (BASE_KEYS[key]) a = `base:${BASE_KEYS[key]}`
      else if (HEX_KEYS[key] && (this.base === 'HEX' || this.ui instanceof CalcUi && this.ui.afterHexPrefix())) a = `T:${HEX_KEYS[key]}`
      else if (HEX_KEYS[key] && key !== 'NEG') a = undefined
    }
    if (!a) return
    if (this.menu) return this.menuKey(key, a)
    this.run(a)
  }

  /** Press several keys, given as an array or separated by spaces. */
  type(keys: string | KeyId[]): this {
    for (const k of typeof keys === 'string' ? keys.trim().split(/\s+/) : keys) this.press(k as KeyId)
    return this
  }

  private run(a: string) {
    switch (a) {
      case 'mode': return this.openMode()
      case 'setup': return this.openSetup()
      case 'clr': return this.openClear()
      case 'off':
        this.on = false
        return
      case 'sto': case 'rcl':
        if (a === 'sto' ? this.ui.store : this.ui instanceof CalcUi) this.mod = a === 'sto' ? 'STO' : 'RCL'
        return
      case 'const':
        if (this.mode === 'BASE-N') return
        return this.openTwoDigit('CONSTANT', (n) => this.ui.act(`T:const${n}`))
      case 'conv':
        if (this.mode === 'BASE-N' || this.mode === 'TABLE') return
        return this.openTwoDigit('CONVERSION', (n) => this.ui.act(`T:conv${n}`))
      case 'hyp':
        return this.pick(['1:sinh  2:cosh', '3:tanh  4:sinh⁻¹', '5:cosh⁻¹6:tanh⁻¹'], ['sinh(', 'cosh(', 'tanh(', 'asinh(', 'acosh(', 'atanh('])
      case 'drg':
        return this.pick(['1:°     2:ʳ', '3:ᵍ'], ['deg', 'rad', 'gra'])
      case 'cmplx':
        if (this.mode === 'CMPLX') this.pick(['1:arg   2:Conjg', '3:▸r∠θ  4:▸a+b𝑖'], ['arg(', 'Conjg(', '▸r∠θ', '▸a+bi'])
        return
      case 'base':
        if (this.mode !== 'BASE-N') return
        this.menu = {
          p: 0,
          pages: [
            { lines: ['1:and   2:or', '3:xor   4:xnor', '5:Not   6:Neg'], on: this.tokens(['and', 'or', 'xor', 'xnor', 'Not(', 'Neg(']) },
            { lines: ['1:d     2:h', '3:b     4:o'], on: this.tokens(['base-d', 'base-h', 'base-b', 'base-o']) },
          ],
        }
        return
      case 'matrix':
        if (this.mode === 'MATRIX') this.openMatVct('Mat')
        return
      case 'vector':
        if (this.mode === 'VECTOR') this.openMatVct('Vct')
        return
      case 'stat':
        if (this.mode === 'STAT') this.openStat()
        else if (this.mode === 'DIST') this.openDistMenu()
        return
    }
    if (a.startsWith('T:') && !this.allowed(a.slice(2))) return
    this.ui.act(a)
  }
  /** Keys that do nothing in the current mode. */
  private allowed(id: string): boolean {
    if (this.mode === 'BASE-N') return ['dig', '(', ')', 'neg'].includes(TOK[id].c) ? id !== '.' : ['+', '-', '*', '/', 'Ans', 'and', 'or', 'xor', 'xnor', 'Not(', 'Neg(', ':'].includes(id) || /^(v[A-Z]|base-.)$/.test(id)
    if (id === '∠') return this.mode === 'CMPLX'
    if (id === 'PreAns') return this.mode === 'COMP'
    return true
  }

  private tokens = (ids: readonly string[]): Record<string, () => void> => Object.fromEntries(ids.map((id, i) => [String(i + 1), () => this.ui.act(`T:${id}`)]))
  private pick(lines: string[], ids: readonly string[]) {
    this.menu = { p: 0, pages: [{ lines, on: this.tokens(ids) }] }
  }
  openMenu(pages: Menu['pages']) {
    this.menu = { p: 0, pages }
  }
  private openTwoDigit(title: string, done: (n: number) => void) {
    this.menu = { p: 0, pages: [{ lines: [title, 'Number 01~40?'], on: {} }], entry: { s: '', done } }
  }
  private menuKey(key: KeyId, a: string) {
    const m = this.menu!
    if (a === 'mode') return this.openMode()
    if (a === 'ac') {
      this.menu = undefined
      return
    }
    if (m.entry) {
      if (a === 'del') m.entry.s = m.entry.s.slice(0, -1)
      if (!DIGIT.test(a)) return
      m.entry.s += key
      if (m.entry.s.length < 2) return
      const n = Number(m.entry.s)
      if (n < 1 || n > 40) {
        m.entry.s = ''
        return
      }
      this.menu = undefined
      m.entry.done(n)
      return
    }
    if (a === 'down' && m.p < m.pages.length - 1) m.p++
    else if (a === 'up' && m.p > 0) m.p--
    else {
      const f = m.pages[m.p].on[key]
      if (!f) return
      this.menu = undefined
      f()
    }
  }

  // -------------------------------------------------------------- menus

  private powerOn() {
    this.on = true
    this.mod = ''
    this.menu = undefined
    this.history = []
    this.enter(this.mode)
  }

  private openMode() {
    const go = (m: Mode) => () => this.enter(m)
    this.openMenu([
      { lines: ['1:COMP  2:CMPLX', '3:STAT  4:BASE-N', '5:EQN   6:MATRIX', '7:TABLE 8:VECTOR'], on: { 1: go('COMP'), 2: go('CMPLX'), 3: go('STAT'), 4: go('BASE-N'), 5: go('EQN'), 6: go('MATRIX'), 7: go('TABLE'), 8: go('VECTOR') } },
      { lines: ['1:INEQ  2:RATIO', '3:DIST'], on: { 1: go('INEQ'), 2: go('RATIO'), 3: go('DIST') } },
    ])
  }

  /** Change calculation mode. */
  enter(mode: Mode) {
    if (mode !== this.mode) {
      // An imaginary part only survives in CMPLX mode.
      if (mode !== 'CMPLX') {
        for (const v of VARS) if (this.vars[v].k === 'c') this.vars[v] = V.re(this.vars[v] as V.Cx)
        if (this.ans.k !== 'r') this.ans = this.ans.k === 'c' ? this.ans.re : R.int(0)
      }
      this.stat = undefined
    }
    this.mode = mode
    this.history = []
    this.base = 'DEC'
    this.ui = new CalcUi(this)
    if (mode === 'STAT') this.openStatType()
    else if (mode === 'MATRIX') this.openWhich('Mat', (n) => this.openDim('Mat', n))
    else if (mode === 'VECTOR') this.openWhich('Vct', (n) => this.openDim('Vct', n))
    else if (mode === 'EQN') this.openEqn()
    else if (mode === 'INEQ') this.openIneq()
    else if (mode === 'RATIO') this.openRatio()
    else if (mode === 'DIST') this.openDistType()
    else if (mode === 'TABLE') this.ui = new TableUi(this)
  }

  private openSetup() {
    const s = this.set
    const go = (f: () => void) => () => {
      f()
      this.ui.refresh?.()
    }
    const sub = (lines: string[], on: Record<string, () => void>) => () => this.openMenu([{ lines, on: Object.fromEntries(Object.entries(on).map(([k, f]) => [k, go(f)])) }])
    const io = (v: Settings['io']) => {
      if (s.io === v) return
      s.io = v
      // Changing the display format clears the history and any function being tabulated.
      this.history = []
      if (['COMP', 'CMPLX'].includes(this.mode)) this.ui = new CalcUi(this)
      if (this.mode === 'TABLE') this.ui = new TableUi(this)
    }
    const digits = (mode: 'Fix' | 'Sci') => () => this.openMenu([{ lines: [`${mode} 0~9?`], on: Object.fromEntries([...'0123456789'].map((d) => [d, go(() => (s.digits = { mode, n: Number(d) }))])) }])
    this.openMenu([
      {
        lines: ['1:MthIO 2:LineIO', '3:Deg   4:Rad', '5:Gra   6:Fix', '7:Sci   8:Norm'],
        on: {
          1: sub(['1:MathO 2:LineO'], { 1: () => io('MathO'), 2: () => io('LineO') }),
          2: go(() => io('LineIO')),
          3: go(() => (s.angle = 'Deg')), 4: go(() => (s.angle = 'Rad')), 5: go(() => (s.angle = 'Gra')),
          6: digits('Fix'), 7: digits('Sci'),
          8: () => this.openMenu([{ lines: ['Norm 1~2?'], on: { 1: go(() => (s.digits = { mode: 'Norm', n: 1 })), 2: go(() => (s.digits = { mode: 'Norm', n: 2 })) } }]),
        },
      },
      {
        lines: ['1:ab/c  2:d/c', '3:CMPLX 4:STAT', '5:TABLE 6:Rdec', '7:Disp  8:◂CONT▸'],
        on: {
          1: go(() => (s.mixed = true)), 2: go(() => (s.mixed = false)),
          3: sub(['1:a+b𝑖  2:r∠θ'], { 1: () => (s.complex = 'a+bi'), 2: () => (s.complex = 'r∠θ') }),
          4: sub(['Frequency?', '1:ON    2:OFF'], { 1: () => this.setFreq(true), 2: () => this.setFreq(false) }),
          5: sub(['1:f(x)  2:f,g'], { 1: () => (s.tableG = false), 2: () => (s.tableG = true) }),
          6: sub(['1:ON    2:OFF'], { 1: () => (s.recurring = true), 2: () => (s.recurring = false) }),
          7: sub(['1:Dot   2:Comma'], { 1: () => (s.comma = false), 2: () => (s.comma = true) }),
          8: () => this.openContrast(),
        },
      },
    ])
  }
  private openContrast() {
    const by = (d: number) => () => {
      this.set.contrast = Math.min(9, Math.max(1, this.set.contrast + d))
      this.openContrast()
    }
    this.openMenu([{ lines: ['    CONTRAST', 'LIGHT      DARK', ' [◂]        [▸]'], on: { LEFT: by(-1), RIGHT: by(1) } }])
  }
  private setFreq(on: boolean) {
    if (this.set.freq !== on && this.stat) this.stat.rows = []
    this.set.freq = on
  }

  private openClear() {
    const ask = (name: string, f: () => void) => () =>
      this.openMenu([{ lines: [`Clear ${name}?`, '[=]  :Yes', '[AC] :Cancel'], on: { '=': () => {
        f()
        this.openMenu([{ lines: [`${name === 'All' ? 'Reset' : name} Clear`, '', 'Press [AC] key'], on: {} }])
      } } }])
    const setup = () => {
      this.set = structuredClone(DEFAULTS)
      this.enter('COMP')
    }
    const memory = () => {
      this.vars = memoZero()
      this.ans = this.preAns = R.int(0)
      this.mats = {}
      this.vcts = {}
      // The matrix or vector being edited is gone, also for an error message that would go back to it.
      if (!(this.ui instanceof CalcUi) && (this.mode === 'MATRIX' || this.mode === 'VECTOR')) this.ui = new CalcUi(this)
    }
    this.openMenu([{
      lines: ['Clear?', '1:Setup 2:Memory', '3:All'],
      on: { 1: ask('Setup', setup), 2: ask('Memory', memory), 3: ask('All', () => {
        memory()
        setup()
      }) },
    }])
  }

  private recall(name: OldVar) {
    if (this.ui instanceof CalcUi) this.ui.recall(name)
  }

  // -------------------------------------------------------------- STAT

  private openStatType() {
    const go = (t: StatType) => () => {
      const single = t === '1-VAR'
      const keep = this.stat && (this.stat.type === '1-VAR') === single
      this.stat = { type: t, rows: keep ? this.stat!.rows : [] }
      this.ui = this.statGrid()
    }
    this.openMenu([{
      lines: ['1:1-VAR 2:A+BX', '3:_+CX² 4:ln X', '5:𝑒^X   6:A•B^X', '7:A•X^B 8:1/X'],
      on: Object.fromEntries(STAT_TYPES.map((t, i) => [i + 1, go(t)])),
    }])
  }
  statGrid(): GridUi {
    const s = this.stat!
    const cols: ('x' | 'y' | 'f')[] = s.type === '1-VAR' ? ['x'] : ['x', 'y']
    if (this.set.freq) cols.push('f')
    const max = [0, 80, 40, 26][cols.length]
    return new GridUi(this, {
      style: 'bars', numbered: true, cols: cols.map((c) => ({ x: 'X', y: 'Y', f: 'FREQ' })[c]), open: max,
      rows: () => s.rows.length,
      get: (r, c) => s.rows[r]?.[cols[c]],
      put: (r, c, v) => {
        s.rows[r] ??= { x: R.int(0), y: R.int(0), f: R.int(1) }
        s.rows[r][cols[c]] = v
      },
      next: (r, c) => [r + 1, c],
      remove: (r) => s.rows.splice(r, 1),
      insert: (r) => s.rows.splice(r, 0, { x: R.int(0), y: R.int(0), f: R.int(1) }),
      clear: () => (s.rows = []),
      ac: () => (this.ui = new CalcUi(this)),
    })
  }
  private openStat() {
    const s = this.stat
    if (!s) return this.openStatType()
    const type = () => this.openStatType()
    const data = () => (this.ui = this.statGrid())
    if (this.ui instanceof GridUi) return this.openMenu([{ lines: ['1:Type  2:Data', '3:Edit'], on: { 1: type, 2: data, 3: () => this.openEdit() } }])
    const one = s.type === '1-VAR'
    const quad = s.type === '_+CX²'
    const list = (ids: readonly string[]) => () => {
      const lines: string[] = []
      ids.forEach((id, i) => {
        const text = `${i + 1}:${TOK[id].s}`
        if (i % 2) lines[lines.length - 1] = lines.at(-1)!.padEnd(8) + text
        else lines.push(text)
      })
      this.openMenu([{ lines, on: this.tokens(ids) }])
    }
    const m = one ? STAT_MENUS.one : STAT_MENUS.two
    const five = one ? ['P(', 'Q(', 'R(', '▸t'] : quad ? [...STAT_MENUS.regQuad, 'x̂1', 'x̂2', 'ŷ'] : [...STAT_MENUS.reg, 'x̂', 'ŷ']
    this.openMenu([{
      lines: ['1:Type  2:Data', '3:Sum   4:Var', one ? '5:Distr 6:MinMax' : '5:Reg   6:MinMax'],
      on: { 1: type, 2: data, 3: list(m.Sum), 4: list(m.Var), 5: list(five), 6: list(m.MinMax) },
    }])
  }
  private openEdit() {
    const g = this.ui as GridUi
    this.openMenu([{ lines: ['1:Ins   2:Del-A'], on: { 1: () => g.insertRow(), 2: () => g.clearAll() } }])
  }

  // -------------------------------------------------------------- MATRIX and VECTOR

  private openWhich(kind: 'Mat' | 'Vct', done: (n: string) => void) {
    this.openMenu([{
      lines: [kind === 'Mat' ? 'Matrix?' : 'Vector?', `1:${kind}A   2:${kind}B`, `3:${kind}C`],
      on: { 1: () => done(`${kind}A`), 2: () => done(`${kind}B`), 3: () => done(`${kind}C`) },
    }])
  }
  private openDim(kind: 'Mat' | 'Vct', name: string) {
    const zero = () => R.int(0)
    if (kind === 'Vct') {
      const go = (n: number) => () => {
        this.vcts[name] = V.vct(Array.from({ length: n }, zero))
        this.ui = this.cellGrid(name)
      }
      this.openMenu([{ lines: [`${name}(m)  m?`, '1:3     2:2'], on: { 1: go(3), 2: go(2) } }])
      return
    }
    const go = (r: number, c: number) => () => {
      this.mats[name] = V.mat(Array.from({ length: r }, () => Array.from({ length: c }, zero)))
      this.ui = this.cellGrid(name)
    }
    this.openMenu([
      { lines: [`${name}(m×n) m×n?`, '1:3×3   2:3×2', '3:3×1   4:2×3', '5:2×2   6:2×1'], on: { 1: go(3, 3), 2: go(3, 2), 3: go(3, 1), 4: go(2, 3), 5: go(2, 2), 6: go(2, 1) } },
      { lines: [`${name}(m×n) m×n?`, '1:1×3   2:1×2', '3:1×1'], on: { 1: go(1, 3), 2: go(1, 2), 3: go(1, 1) } },
    ])
  }
  /** Editor for a matrix or vector; the answer matrix is read-only. */
  cellGrid(name: string): GridUi {
    const rows = () => (name.startsWith('Mat') ? this.mats[name]!.v : [this.vcts[name]!.v])
    const w = rows()[0].length
    const h = rows().length
    return new GridUi(this, {
      style: 'matrix', numbered: false, corner: name.slice(3), cols: rows()[0].map(() => ''), rows: () => h, open: 0,
      get: (r, c) => rows()[r][c],
      put: name.endsWith('Ans') ? undefined : (r, c, v) => {
        // Copy on write, so that a copy made with STO stays independent.
        const next = rows().map((x) => [...x])
        next[r][c] = v
        if (name.startsWith('Mat')) this.mats[name] = V.mat(next)
        else this.vcts[name] = V.vct(next[0])
      },
      next: (r, c) => (c + 1 < w ? [r, c + 1] : r + 1 < h ? [r + 1, 0] : [r, c]),
      ac: () => (this.ui = new CalcUi(this)),
      other: (a) => {
        // From the answer screen, an operator starts a new calculation with it.
        const id = a.slice(2)
        const ok = name.startsWith('Mat') ? ['+', '-', '*', '/', 'inv', '²', '³'] : ['+', '-', '*', '/']
        if (!name.endsWith('Ans') || !a.startsWith('T:') || !ok.includes(id)) return
        const ui = new CalcUi(this)
        ui.ed.load([name, id])
        this.ui = ui
      },
      store: (v) => {
        if (!'ABC'.includes(v)) return
        const to = name.slice(0, 3) + v
        if (name.startsWith('Mat')) this.mats[to] = this.mats[name]
        else this.vcts[to] = this.vcts[name]
        this.ui = this.cellGrid(to)
      },
    })
  }
  private openMatVct(kind: 'Mat' | 'Vct') {
    const mem = kind === 'Mat' ? this.mats : this.vcts
    const ids = [`${kind}A`, `${kind}B`, `${kind}C`, `${kind}Ans`]
    const tokens = Object.fromEntries([...ids, ...(kind === 'Mat' ? ['det(', 'Trn('] : ['•'])].map((id, i) => [i + 3, () => {
      if (!(this.ui instanceof CalcUi)) this.ui = new CalcUi(this)
      this.ui.act(`T:${id}`)
    }]))
    const data = (n: string) => {
      if (mem[n]) this.ui = this.cellGrid(n)
      else this.openDim(kind, n)
    }
    this.openMenu([{
      lines: ['1:Dim   2:Data', `3:${kind}A   4:${kind}B`, `5:${kind}C   6:${kind}Ans`, kind === 'Mat' ? '7:det   8:Trn' : '7:Dot'],
      on: { 1: () => this.openWhich(kind, (n) => this.openDim(kind, n)), 2: () => this.openWhich(kind, data), ...tokens },
    }])
  }

  // -------------------------------------------------------------- EQN, INEQ, RATIO

  /** Grid for coefficients; `solve` runs when = is pressed with nothing typed. */
  private coefGrid(names: string[], h: number, done: (m: Real[][]) => void, note?: string): GridUi {
    let m = Array.from({ length: h }, () => names.map(() => R.int(0)))
    const w = names.length
    return new GridUi(this, {
      style: 'matrix', numbered: h > 1, cols: names, rows: () => h, open: 0, note,
      get: (r, c) => m[r][c],
      put: (r, c, v) => (m[r][c] = v),
      next: (r, c) => (c + 1 < w ? [r, c + 1] : r + 1 < h ? [r + 1, 0] : [r, c]),
      solve: () => done(m),
      ac: (g) => {
        m = Array.from({ length: h }, () => names.map(() => R.int(0)))
        g.r = g.c = 0
      },
    })
  }

  private openEqn() {
    const show = (g: GridUi, items: Solution[]) => (this.ui = new SolutionsUi(this, items, () => (this.ui = g)))
    const lin = (n: 2 | 3) => () => {
      const g: GridUi = this.coefGrid(n === 2 ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'], n, (m) => {
        const r = linear(m)
        if (r === 'none') return show(g, [{ label: '', text: 'No-Solution' }])
        if (r === 'infinite') return show(g, [{ label: '', text: 'Infinite Sol' }])
        // Solutions of linear systems are never shown with roots.
        show(g, r.map((v, i) => ({ label: `${'XYZ'[i]}=`, v: X.asRat(v.x) ? v : R.decimalOnly(v.d) })))
      })
      this.ui = g
    }
    const poly = (n: 2 | 3) => () => {
      const g: GridUi = this.coefGrid(n === 2 ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'], 1, ([k]) => {
        const q = n === 2 ? quadratic(k[0], k[1], k[2]) : undefined
        const roots: Root[] = q ? q.roots : cubic(k[0], k[1], k[2], k[3])
        const items: Solution[] = roots.map((v, i) => ({ label: roots.length === 1 ? 'X=' : `X${'₁₂₃'[i]}=`, v }))
        if (q) items.push({ label: `X-Value ${q.kind}=`, v: q.x }, { label: `Y-Value ${q.kind}=`, v: q.y })
        show(g, items)
      })
      this.ui = g
    }
    this.openMenu([{
      lines: ['1:aₙX+bₙY=cₙ', '2:aₙX+bₙY+cₙZ=dₙ', '3:aX²+bX+c=0', '4:aX³+bX²+cX+d=0'],
      on: { 1: lin(2), 2: lin(3), 3: poly(2), 4: poly(3) },
    }])
  }

  private openIneq() {
    const body = { 2: 'aX²+bX+c', 3: 'aX³+bX²+cX+d' }
    const rel = (n: 2 | 3) => () => {
      const go = (r: Rel) => () => {
        const g: GridUi = this.coefGrid(n === 2 ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'], 1, ([k]) => {
          this.ui = new InequalityUi(this, k, r, () => (this.ui = g))
        }, `${body[n]}${r}0`)
        this.ui = g
      }
      this.openMenu([{ lines: ['1', '2', '3', '4'].map((d, i) => `${d}:${body[n]}${'><≥≤'[i]}0`), on: { 1: go('>'), 2: go('<'), 3: go('≥'), 4: go('≤') } }])
    }
    this.openMenu([{ lines: [`1:${body[2]}`, `2:${body[3]}`], on: { 1: rel(2), 2: rel(3) } }])
  }

  private openRatio() {
    const go = (kind: 1 | 2) => () => {
      const g: GridUi = this.coefGrid(kind === 1 ? ['a', 'b', 'd'] : ['a', 'b', 'c'], 1, ([[a, b, c]]) => {
        this.ui = new SolutionsUi(this, [{ label: 'X=', v: ratio(kind, a, b, c) }], () => (this.ui = g))
      }, kind === 1 ? 'a:b=X:d' : 'a:b=c:X')
      this.ui = g
    }
    this.openMenu([{ lines: ['1:a:b=X:d', '2:a:b=c:X'], on: { 1: go(1), 2: go(2) } }])
  }

  // -------------------------------------------------------------- DIST

  private openDistType() {
    const vary = (d: Dist) => () => this.openMenu([{ lines: ['1:List  2:Var'], on: { 1: () => (this.ui = new DistListUi(this, d)), 2: () => (this.ui = new DistUi(this, d)) } }])
    const go = (d: Dist) => () => (this.ui = new DistUi(this, d))
    const D = DISTS
    this.openMenu([
      { lines: ['1:Normal PD', '2:Normal CD', '3:Inverse Normal', '4:Binomial PD'], on: { 1: go(D.npd), 2: go(D.ncd), 3: go(D.inv), 4: vary(D.bpd) } },
      { lines: ['1:Binomial CD', '2:Poisson PD', '3:Poisson CD'], on: { 1: vary(D.bcd), 2: vary(D.ppd), 3: vary(D.pcd) } },
    ])
  }
  private openDistMenu() {
    const g = this.ui
    const type = () => this.openDistType()
    if (g instanceof DistListUi) this.openMenu([{ lines: ['1:Type  2:Edit'], on: { 1: type, 2: () => this.openMenu([{ lines: ['1:Ins   2:Del-A'], on: { 1: () => g.grid.insertRow(), 2: () => g.grid.clearAll() } }]) } }])
    else this.openMenu([{ lines: ['1:Type'], on: { 1: type } }])
  }

  // -------------------------------------------------------------- screen

  display(): Display {
    if (!this.on) return { screen: { k: 'off' }, indicators: [], comma: false }
    const ind: string[] = []
    const add = (c: unknown, s: string) => c && ind.push(s)
    if (this.menu) {
      const { pages, p, entry } = this.menu
      add(this.mod === 'S', 'S')
      add(this.mod === 'A', 'A')
      add(p < pages.length - 1, '▼')
      add(p > 0, '▲')
      return { screen: { k: 'menu', lines: pages[p].lines, ...(entry ? { entry: entry.s } : {}) }, indicators: ind, comma: false }
    }
    add(this.mod === 'S', 'S')
    add(this.mod === 'A', 'A')
    const m = this.vars.M
    add(m.k !== 'r' || !R.isZero(m), 'M')
    add(this.mod === 'STO', 'STO')
    add(this.mod === 'RCL', 'RCL')
    add(this.mode === 'STAT', 'STAT')
    add(this.mode === 'CMPLX', 'CMPLX')
    add(this.mode === 'MATRIX', 'MAT')
    add(this.mode === 'VECTOR', 'VCT')
    if (this.mode !== 'BASE-N') {
      ind.push({ Deg: 'D', Rad: 'R', Gra: 'G' }[this.set.angle])
      add(this.set.digits.mode === 'Fix', 'FIX')
      add(this.set.digits.mode === 'Sci', 'SCI')
      add(this.mathIn && this.mode !== 'DIST', 'Math')
    }
    ind.push(...(this.ui.marks?.() ?? []))
    return { screen: this.ui.screen(), indicators: ind, comma: this.set.comma }
  }

  /** Run something that may fail; show the error screen if it does. */
  /** For programs: every form of the result on screen that S⇔D steps through. */
  forms(): View[] {
    return this.ui instanceof CalcUi && this.ui.res ? this.ui.res.st.views : []
  }
  /** For programs: all solutions behind the current EQN or RATIO screen. */
  solutions(): Solution[] | undefined {
    return this.ui instanceof SolutionsUi ? this.ui.items : undefined
  }
  /** For programs: every value of the table on screen, including rows scrolled out of sight. */
  table(): (Real | 'ERROR' | undefined)[][] | undefined {
    if (!(this.ui instanceof GridUi)) return undefined
    const { spec } = this.ui
    return Array.from({ length: spec.rows() }, (_, r) => spec.cols.map((_, c) => spec.get(r, c)))
  }

  attempt(f: () => void, fix: { ed?: Editor; back: () => void; clear: () => void }) {
    try {
      f()
    } catch (e) {
      if (!(e instanceof CalcError)) throw e
      this.ui = new ErrorUi(this, e.kind, () => {
        fix.back()
        if (fix.ed) fix.ed.goto(e.at ?? { path: [], pos: fix.ed.root.length })
      }, fix.clear)
    }
  }
}

// ---------------------------------------------------------------- results

interface ResultState {
  shown: Row
  v?: Value | Pair
  views: View[]
  i: number
  over?: { kind: 'dms' } | { kind: 'eng'; e: number } | { kind: 'factors' }
  cfmt?: Format['complex']
  base?: true
  /** Set once SHIFT S⇔D has switched between a/b and a b/c. */
  mixed?: boolean
}

/** The part shared by every screen that shows a value: S⇔D, ENG, °'" and FACT. */
class Shown {
  m: Machine
  st: ResultState
  constructor(m: Machine, st: ResultState) {
    this.m = m
    this.st = st
  }
  static of(m: Machine, shown: Row, v: Value | Pair, decimal = false, cfmt?: Format['complex']): Shown {
    const s = new Shown(m, { shown, v, views: [], i: 0, cfmt })
    s.build(decimal)
    return s
  }
  private build(decimal: boolean) {
    const { st, m } = this
    if (!st.v) return
    const f: Format = { ...m.format(), ...(st.cfmt ? { complex: st.cfmt } : {}) }
    st.views = viewsOf(st.v, f)
    // With SHIFT =, a root or multiple of π is given only as a decimal.
    if (decimal && st.v.k === 'r' && st.views.length === 2 && !X.asRat(st.v.x ?? R.recognise(st.v.d))) st.views = st.views.slice(-1)
    st.i = st.v.k === 'r' ? firstView(st.v, st.views, f, decimal) : decimal ? st.views.length - 1 : f.math ? 0 : st.views.length - 1
    st.over = st.v.k === 'r' && st.v.f & R.DMS && dmsRow(st.v.d) ? { kind: 'dms' } : undefined
  }
  refresh() {
    if (this.st.v && !this.st.base) this.build(false)
  }
  /** The value as a single number, where there is one. */
  get real(): Real | undefined {
    return this.st.v?.k === 'r' ? this.st.v : undefined
  }
  view(): View {
    const { st, m } = this
    const r = this.real
    if (st.base && r) {
      return { kind: 'text', row: baseRow(r, m.base) }
    }
    if (st.over && r) {
      if (st.over.kind === 'dms') return { kind: 'dms', row: dmsRow(r.d)! }
      if (st.over.kind === 'eng') return { kind: 'eng', row: engRow(r.d, st.over.e)! }
      return { kind: 'factors', row: factorRow(r) }
    }
    return st.views[st.i]
  }
  /** Returns true when the key was handled. */
  act(a: string, eng = true): boolean {
    const { st, m } = this
    const r = this.real
    if (st.base) return false
    if (a === 'sd') {
      if (st.v?.k === 'p' && st.v.kind === '÷R') return true
      if (st.over) st.over = undefined
      else st.i = (st.i + 1) % st.views.length
      return true
    }
    if (a === 'mixed') {
      if (!r) return true
      const q = X.asRat(r.x ?? R.recognise(r.d))
      if (!q || q.d === 1n) return true
      const f = m.format()
      // Toggle the form of the fraction on screen; from any other form, go to the mixed number.
      const mixed = st.views[st.i].kind === 'exact' && !st.over ? !(st.mixed ?? f.mixed) : true
      const views = realViews(r, { ...f, mixed })
      if (views[0].kind !== 'exact') return true
      st.views = views
      st.mixed = mixed
      st.over = undefined
      st.i = 0
      return true
    }
    if (!r) return a === 'T:dms' || a === 'fact' || a === 'eng' || a === 'eng<'
    if (a === 'T:dms') {
      st.over = st.over?.kind === 'dms' ? undefined : dmsRow(r.d) ? { kind: 'dms' } : st.over
      if (!st.over) st.i = st.views.length - 1
      return true
    }
    if ((a === 'eng' || a === 'eng<') && eng) {
      const step = a === 'eng' ? -3 : 3
      const e = st.over?.kind === 'eng' ? st.over.e + step : engStart(r.d, m.set.digits) + (a === 'eng' ? 0 : 3)
      if (engRow(r.d, e)) st.over = { kind: 'eng', e }
      return true
    }
    if (a === 'fact') {
      if (m.mode !== 'COMP') return true
      if (st.over?.kind === 'factors') st.over = undefined
      else {
        if (st.views[st.i].kind !== 'decimal' || !R.isInt(r)) throw new CalcError('Math ERROR')
        factorRow(r)
        st.over = { kind: 'factors' }
      }
      return true
    }
    return false
  }
}
const baseRow = (v: Real, b: Base): Row => [...baseText(BigInt(v.d.toFixed(0)), b)].map((c) => (c === '-' ? 'neg' : /[A-F]/.test(c) ? `h${c}` : c))

/** Enter tokens and templates, and move the cursor. */
function editKey(ed: Editor, a: string): boolean {
  if (a.startsWith('T:')) {
    ed.token(a.slice(2))
    return true
  }
  if (a.startsWith('L:')) {
    const k = a.slice(2) as TplKind
    if (k === 'mixed' && !ed.math) return true
    ed.template(k)
    return true
  }
  switch (a) {
    case 'left': return ed.left() || (ed.end(), true)
    case 'right': return ed.right() || (ed.home(), true)
    case 'del': ed.del(); return true
    case 'ins': ed.ins = !ed.ins; return true
  }
  return false
}

// ---------------------------------------------------------------- calculation screen

class CalcUi implements Ui {
  m: Machine
  ed: Editor
  res?: Shown
  /** Index in the history while scrolling back. */
  at?: number
  private stmts: Stmt[] = []
  private si = 0
  /** Set while CALC is active, so = asks for values again. */
  private again?: () => void
  private pan = 0

  constructor(m: Machine) {
    this.m = m
    this.ed = new Editor(m.mathIn)
  }

  afterHexPrefix(): boolean {
    const r = this.ed.root
    let i = this.ed.cur.pos
    while (i > 0 && /^(\d|h[A-F])$/.test(String(r[i - 1]))) i--
    return !this.res && r[i - 1] === 'base-h'
  }

  screen(): Screen {
    const base = this.m.mode === 'BASE-N' ? BASE_LABEL[this.m.base] : undefined
    if (this.res) return { k: 'calc', expr: this.res.st.shown, math: this.m.mathIn, result: this.res.view(), base, pan: this.pan }
    const zero: View = { kind: 'text', row: base ? baseRow(R.int(0), this.m.base) : ['0'] }
    return { k: 'calc', expr: this.ed.root, cursor: this.ed.cur, math: this.m.mathIn, over: this.ed.ins, base, ...(this.m.mathIn ? {} : { result: zero }) }
  }
  marks(): string[] {
    const h = this.m.history
    const out: string[] = []
    const i = this.at ?? h.length - 1
    if (this.res ? i > 0 : this.ed.empty && h.length > 0) out.push('▲')
    if (this.res && this.at !== undefined && i < h.length - 1) out.push('▼')
    if (this.res && this.si < this.stmts.length - 1) out.push('Disp')
    return out
  }
  refresh() {
    if (this.res) this.res.refresh()
  }

  private fix = () => ({
    ed: this.ed,
    back: () => {
      this.res = undefined
      this.m.ui = this
    },
    clear: () => (this.m.ui = new CalcUi(this.m)),
  })

  act(a: string): void {
    const { m, ed } = this
    if (a === 'ac') {
      m.ui = new CalcUi(m)
      return
    }
    if (a.startsWith('base:')) {
      m.attempt(() => {
        const b = a.slice(5) as Base
        this.fits(this.res, b)
        m.base = b
      }, this.fix())
      return
    }
    if (a === 'up' || a === 'down') return this.vertical(a)
    if (a === '=' || a === 's=') {
      if (this.again && this.res && this.si >= this.stmts.length - 1) return this.again()
      if (this.res && this.si < this.stmts.length - 1) {
        this.si++
        return this.step(a === 's=')
      }
      if (!ed.empty) this.execute(a === 's=')
      return
    }
    if (a === 'calc') return this.again ? this.again() : this.startCalc()
    if (a === 'solve') return this.startSolve()
    if (a === 'm+' || a === 'm-') return this.memory(a)
    if (this.res) {
      if (a === 'left' || a === 'right') {
        this.res = undefined
        this.again = undefined
        if (a === 'left') ed.end()
        else ed.home()
        return
      }
      let done = false
      m.attempt(() => (done = this.res!.act(a)), this.fix())
      if (done || m.ui !== this || a === 'del' || a === 'ins') return
      // Typing after a result starts a new line; operators carry on from Ans.
      this.res = undefined
      this.again = undefined
      this.at = undefined
      ed.clear()
      const id = a.slice(2)
      if (a.startsWith('T:') ? CONTINUES.has(TOK[id].c) : ['L:frac', 'L:pow'].includes(a)) ed.token('Ans')
    }
    if (a === 'eng' || a === 'eng<' || a === 'sd' || a === 'mixed' || a === 'fact') return
    editKey(ed, a)
  }

  /** Binary has only 16 bits, so not every result can be shown in it. */
  private fits(res: Shown | undefined, b: Base) {
    if (this.m.mode === 'BASE-N' && res?.real) baseText(BigInt(res.real.d.toFixed(0)), b)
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
    const i = (this.at ?? h.length - 1) + (a === 'up' ? -1 : 1)
    if (i >= 0 && i < h.length) this.showHistory(i)
  }
  private showHistory(i: number) {
    const { root, result } = this.m.history[i]
    this.m.attempt(() => {
      const res = new Shown(this.m, { ...result })
      this.fits(res, this.m.base)
      this.at = i
      this.ed.load(root)
      this.stmts = []
      this.si = 0
      this.again = undefined
      this.res = res
    }, this.fix())
  }

  private execute(decimal: boolean) {
    const { m, ed } = this
    m.attempt(() => {
      this.stmts = parseLine(ed.root, { baseN: m.mode === 'BASE-N' })
      for (const s of this.stmts) if (s.rhs || s.solveFor) throw new CalcError('Syntax ERROR')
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
      if (m.mode === 'BASE-N') {
        const v = R.int(evalBase(s.ast, c))
        m.setAns(v)
        this.res = new Shown(m, { shown, v, views: [], i: 0, base: true })
      } else {
        const v = evalTop(s.rhs ?? s.ast, c)
        if (v.k === 'm' || v.k === 'v') {
          const name = v.k === 'm' ? 'MatAns' : 'VctAns'
          if (v.k === 'm') m.mats[name] = v
          else m.vcts[name] = v
          m.ui = m.cellGrid(name)
          return
        }
        m.setAns(v.k === 'p' ? v.a : v)
        this.res = Shown.of(m, shown, v, decimal, s.cfmt)
      }
      this.pan = 0
      if (this.si === this.stmts.length - 1) this.remember()
    }, this.fix())
  }
  private remember() {
    const { m } = this
    if (!['COMP', 'CMPLX', 'BASE-N'].includes(m.mode)) return
    m.history.push({ root: cloneRow(this.stmts.length > 1 || this.stmts[0]?.rhs ? this.ed.root : this.stmts[0].shown), result: this.res!.st })
    this.at = undefined
    // Edits start from the expression with its automatic brackets.
    if (this.stmts.length === 1 && !this.stmts[0].rhs) this.ed.load(this.stmts[0].shown)
    while (m.history.length > 1 && m.history.reduce((s, x) => s + size(x.root) + 4, 0) > 200) m.history.shift()
  }

  /** Evaluate what is typed (or take the current result) for STO, M+ and M-. */
  private settle(suffix: Row): Value | undefined {
    const { m, ed } = this
    let ok = false
    if (this.res) {
      const v = this.res.st.v
      this.res.st = { ...this.res.st, shown: ['Ans', ...suffix] }
      ed.load(['Ans'])
      this.stmts = []
      this.si = 0
      this.again = undefined
      return v?.k === 'p' ? v.a : v
    }
    if (ed.empty) return undefined
    m.attempt(() => {
      this.stmts = parseLine(ed.root, { baseN: m.mode === 'BASE-N' })
      if (this.stmts.length > 1 || this.stmts[0].rhs || this.stmts[0].solveFor) throw new CalcError('Syntax ERROR')
      this.si = 0
      this.step(false, suffix)
      ok = m.ui === this
    }, this.fix())
    return ok ? m.ans : undefined
  }
  store(name: OldVar) {
    const v = this.settle([`'→${name}`])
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
  recall(name: OldVar) {
    this.res = undefined
    this.again = undefined
    this.ed.load([`v${name}`])
    this.execute(false)
  }

  // -------------------------------------------------------------- CALC and SOLVE

  private startCalc() {
    const { m, ed } = this
    if (!['COMP', 'CMPLX'].includes(m.mode) || ed.empty) return
    m.attempt(() => {
      const stmts = parseLine(ed.root)
      if (stmts.some((s) => s.solveFor || (s.rhs && !(s.ast.n === 'atom' && /^v[A-Z]$/.test(s.ast.id))))) throw new CalcError('Syntax ERROR')
      const names = [...new Set(stmts.flatMap((s) => varsIn(s.rhs ? { ...s, ast: s.rhs, rhs: undefined } : s)))]
      this.again = () => {
        this.res = undefined
        this.ask(names, 0, () => {
          this.stmts = stmts
          this.si = 0
          m.ui = this
          this.step(false)
        })
      }
      this.again()
    }, this.fix())
  }

  private ask(names: VarName[], i: number, done: () => void) {
    const { m } = this
    if (i === names.length) return done()
    const n = names[i] as OldVar
    m.ui = new PromptUi(m, `${n}?`, m.vars[n] as Real, (v) => {
      m.vars[n] = v
      this.ask(names, i + 1, done)
    }, () => (m.ui = new CalcUi(m)), m.mode === 'CMPLX')
  }

  private startSolve() {
    const { m, ed } = this
    if (m.mode !== 'COMP' || ed.empty) return
    m.attempt(() => {
      const [s, ...more] = parseLine(ed.root)
      if (more.length) throw new CalcError('Syntax ERROR')
      const name = (s.solveFor ?? 'X') as OldVar
      const all = varsIn(s)
      if (!all.includes(name)) throw new CalcError('Variable ERROR')
      const others = all.filter((v) => v !== name)
      const back = () => (m.ui = new CalcUi(m))
      const begin = () => this.ask(others, 0, () => {
        m.ui = new PromptUi(m, `Solve for ${name}`, m.vars[name] as Real, (v) => go(v as Real), back)
      })
      const go = (start: Real) => {
        m.attempt(() => {
          const r = solve(s.ast, s.rhs, name, start, m.ctx())
          if (!r.converged) {
            m.ui = new MessageUi(['Continue:[=]'], () => go(r.x), back, { label: `${name}=`, row: numberRow(r.x.d, m.set.digits) })
            return
          }
          m.vars[name] = r.x
          m.setAns(r.x)
          const f = { ...m.format(), math: false }
          m.ui = new LinesUi(m, [
            { row: ed.root },
            { label: `${name}=`, row: numberRow(r.x.d, f.digits) },
            { label: 'L−R=', row: numberRow(r.diff.d, f.digits) },
          ], begin, back, r.x)
        }, this.fix())
      }
      begin()
    }, this.fix())
  }
}

// ---------------------------------------------------------------- small screens

class ErrorUi implements Ui {
  m: Machine
  kind: ErrorKind
  goto: () => void
  clear: () => void
  constructor(m: Machine, kind: ErrorKind, goto: () => void, clear: () => void) {
    this.m = m
    this.kind = kind
    this.goto = goto
    this.clear = clear
  }
  act(a: string) {
    if (a === 'ac') this.clear()
    else if (a === 'left' || a === 'right') this.goto()
  }
  screen(): Screen {
    return { k: 'error', kind: this.kind }
  }
}

class MessageUi implements Ui {
  text: string[]
  ok: () => void
  cancel: () => void
  extra?: { label?: string; row: Row }
  constructor(text: string[], ok: () => void, cancel: () => void, extra?: { label?: string; row: Row }) {
    this.text = text
    this.ok = ok
    this.cancel = cancel
    this.extra = extra
  }
  act(a: string) {
    if (a === 'ac') this.cancel()
    else if (a === '=') this.ok()
  }
  screen(): Screen {
    return { k: 'lines', small: false, lines: [...this.text.map((t) => ({ label: t, row: [] })), ...(this.extra ? [this.extra] : [])] }
  }
}

class LinesUi implements Ui {
  m: Machine
  lines: { label?: string; row: Row }[]
  next: () => void
  cancel: () => void
  value?: Real
  constructor(m: Machine, lines: { label?: string; row: Row }[], next: () => void, cancel: () => void, value?: Real) {
    this.m = m
    this.lines = lines
    this.next = next
    this.cancel = cancel
    this.value = value
  }
  act(a: string) {
    if (a === 'ac') this.cancel()
    else if (a === '=' || a === 'solve') this.next()
  }
  store(v: OldVar) {
    if (this.value) this.m.vars[v] = this.value
  }
  screen(): Screen {
    return { k: 'lines', small: false, lines: this.lines }
  }
}

/** Asks for one value; = alone keeps the value shown. */
class PromptUi implements Ui {
  m: Machine
  title: string
  value: Real | V.Cx
  done: (v: Real | V.Cx) => void
  cancel: () => void
  complex: boolean
  ed = new Editor(false)
  constructor(m: Machine, title: string, value: Real | V.Cx, done: (v: Real | V.Cx) => void, cancel: () => void, complex = false) {
    this.m = m
    this.title = title
    this.value = value
    this.done = done
    this.cancel = cancel
    this.complex = complex
  }
  act(a: string) {
    const { m, ed } = this
    if (a === 'ac') {
      if (ed.empty) this.cancel()
      else ed.clear()
      return
    }
    if (a === '=') {
      m.attempt(() => {
        const v = ed.empty ? this.value : this.complex ? m.valueOf(ed.root) : m.realOf(ed.root)
        if (v.k !== 'r' && v.k !== 'c') throw new CalcError('Math ERROR')
        this.done(v)
      }, { ed, back: () => (m.ui = this), clear: () => {
        ed.clear()
        m.ui = this
      } })
      return
    }
    if (a === 'up') return ed.home()
    if (a === 'down') return ed.end()
    if (['left', 'right', 'del'].includes(a) && ed.empty) return
    editKey(ed, a)
  }
  screen(): Screen {
    const s = Shown.of(this.m, [], this.value)
    return { k: 'calc', title: this.title, expr: this.ed.root, cursor: this.ed.empty ? undefined : this.ed.cur, math: false, over: this.ed.ins, ...(this.ed.empty ? { result: s.view() } : {}) }
  }
}

export interface Solution {
  label: string
  v?: Root
  text?: string
}
class SolutionsUi implements Ui {
  m: Machine
  items: Solution[]
  back: () => void
  i = 0
  shown?: Shown
  constructor(m: Machine, items: Solution[], back: () => void) {
    this.m = m
    this.items = items
    this.back = back
    this.go(0)
  }
  private go(i: number) {
    this.i = i
    const { v } = this.items[i]
    this.shown = v && Shown.of(this.m, [], v)
    if (v) this.m.ans = v
  }
  refresh() {
    this.shown?.refresh()
  }
  store(name: OldVar) {
    const { v } = this.items[this.i]
    if (v) this.m.vars[name] = v
  }
  act(a: string) {
    if (a === 'ac') return this.back()
    if (a === 'down' && this.i < this.items.length - 1) return this.go(this.i + 1)
    if (a === 'up' && this.i > 0) return this.go(this.i - 1)
    if (a === '=') return this.i < this.items.length - 1 ? this.go(this.i + 1) : this.back()
    if (a === 'sd' || a === 'mixed' || a === 'T:dms') this.shown?.act(a, false)
  }
  marks() {
    return [...(this.i < this.items.length - 1 ? ['▼'] : []), ...(this.i > 0 ? ['▲'] : [])]
  }
  screen(): Screen {
    const it = this.items[this.i]
    if (it.text) return { k: 'calc', title: '', expr: [], math: true, result: { kind: 'text', row: [`'${it.text}`] } }
    return { k: 'calc', title: it.label, expr: [], math: true, result: this.shown!.view() }
  }
}

class InequalityUi implements Ui {
  m: Machine
  back: () => void
  private pieces: ReturnType<typeof inequality>
  private decimal = false
  private pan = 0
  constructor(m: Machine, k: Real[], rel: Rel, back: () => void) {
    this.m = m
    this.back = back
    this.pieces = inequality(k, rel)
  }
  act(a: string) {
    if (a === 'ac' || a === '=') this.back()
    if (a === 'sd') this.decimal = !this.decimal
    if (a === 'right') this.pan++
    if (a === 'left') this.pan = Math.max(0, this.pan - 1)
  }
  screen(): Screen {
    const { pieces, strict } = this.pieces
    if (typeof pieces === 'string') return { k: 'calc', title: '', expr: [], math: true, result: { kind: 'text', row: [pieces === 'all' ? "'All Real Numbers" : "'No-Solution"] } }
    const rel = strict ? '<' : '≤'
    const f = this.m.format()
    const used: Real[] = []
    const name = (v: Real) => {
      if (!used.includes(v)) used.push(v)
      return 'ABC'[used.indexOf(v)]
    }
    const val = (v: Real): Row => realViews(v, { ...f, recurring: false }).at(this.decimal || !f.math ? -1 : 0)!.row
    const pattern: string[] = []
    const values: Row = []
    pieces.forEach((p, i) => {
      if (i) values.push(',')
      if (p.eq) {
        pattern.push(`X=${name(p.eq)}`)
        values.push("'X", '=', ...val(p.eq))
        return
      }
      const lo = p.lo ? name(p.lo) + rel : ''
      const hi = p.hi ? rel + name(p.hi) : ''
      pattern.push(`${lo}X${hi}`)
      values.push(...(p.lo ? [...val(p.lo), `'${rel}`] : []), "'X", ...(p.hi ? [`'${rel}`, ...val(p.hi)] : []))
    })
    const title = pattern.join(',')
    if (f.math) return { k: 'calc', title, expr: [], math: true, result: { kind: this.decimal ? 'decimal' : 'exact', row: values }, pan: this.pan }
    return { k: 'lines', small: true, lines: [{ label: title, row: [] }, ...used.map((v, i) => ({ label: `${'ABC'[i]}=`, row: val(v) }))] }
  }
}

// ---------------------------------------------------------------- grids

interface GridSpec {
  style: 'matrix' | 'bars'
  numbered: boolean
  cols: string[]
  corner?: string
  note?: string
  side?: string
  /** Rows holding data. */
  rows: () => number
  /** When above zero, one blank row follows the data, up to this many rows. */
  open: number
  get: (r: number, c: number) => Real | 'ERROR' | undefined
  put?: (r: number, c: number, v: Real) => void
  next: (r: number, c: number) => [number, number]
  solve?: () => void
  remove?: (r: number) => void
  insert?: (r: number) => void
  clear?: () => void
  ac: (g: GridUi) => void
  other?: (a: string) => void
  store?: (v: OldVar) => void
}

/** Cut a number down to the six characters of a table cell. Extra decimals are dropped, not rounded. */
export function cellText(v: Real | 'ERROR' | undefined, g: Digits): string {
  if (v === undefined) return ''
  if (v === 'ERROR') return v
  const { s, e } = digitsOf(v.d, { mode: 'Norm', n: g.mode === 'Norm' ? g.n : 1 })
  const cut = (t: string, w: number) => t.slice(0, w).replace(/\.$/, '')
  if (e === undefined && (s.length <= 6 || s.slice(0, 7).includes('.'))) return s.length <= 6 ? s : cut(s, 6)
  const m = e === undefined ? digitsOf(v.d, { mode: 'Sci', n: 0 }) : { s, e }
  const tail = `ᴇ${m.e}`
  return cut(m.s, Math.max(m.s.startsWith('-') ? 2 : 1, 6 - tail.length)) + tail
}

class GridUi implements Ui {
  m: Machine
  spec: GridSpec
  r = 0
  c = 0
  private top = 0
  private left = 0
  ed = new Editor(false)
  store?: (v: OldVar) => void

  constructor(m: Machine, spec: GridSpec) {
    this.m = m
    this.spec = spec
    this.store = spec.store
  }
  /** Rows the cursor can visit. */
  private get height() {
    const n = this.spec.rows()
    return this.spec.open ? Math.min(this.spec.open, n + 1) : n
  }
  get blank() {
    return this.spec.get(this.r, this.c) === undefined
  }
  insertRow() {
    if (!this.spec.insert || this.r >= this.spec.rows() || this.spec.rows() >= this.spec.open) return
    this.spec.insert(this.r)
  }
  clearAll() {
    this.spec.clear?.()
    this.r = this.c = this.top = 0
  }

  act(a: string) {
    const { ed, m, spec } = this
    if (!ed.empty) {
      if (a === 'ac') return ed.clear()
      if (a === '=') {
        m.attempt(() => {
          const v = m.realOf(ed.root)
          if (this.r >= spec.rows() && spec.open && this.r >= spec.open) throw new CalcError('Insufficient MEM')
          spec.put!(this.r, this.c, { ...v, f: v.f & R.DMS ? 0 : v.f })
          ed.clear()
          const [r, c] = spec.next(this.r, this.c)
          this.r = Math.min(r, this.height - 1)
          this.c = c
        }, { ed, back: () => (m.ui = this), clear: () => {
          ed.clear()
          m.ui = this
        } })
        return
      }
      if (a === 'up') return ed.home()
      if (a === 'down') return ed.end()
      editKey(ed, a)
      return
    }
    switch (a) {
      case 'ac': return spec.ac(this)
      case '=': return void m.attempt(() => spec.solve?.(), { back: () => (m.ui = this), clear: () => (m.ui = this) })
      case 'up': this.r = (this.r - 1 + this.height) % this.height; return
      case 'down': this.r = (this.r + 1) % this.height; return
      case 'left':
        if (this.c > 0) this.c--
        else if (this.r > 0 && spec.cols.length > 1) [this.r, this.c] = [this.r - 1, spec.cols.length - 1]
        return
      case 'right':
        if (this.c < spec.cols.length - 1) this.c++
        else if (this.r < this.height - 1 && spec.cols.length > 1) [this.r, this.c] = [this.r + 1, 0]
        return
      case 'del':
        if (spec.remove && this.r < spec.rows()) spec.remove(this.r)
        return
      case 'ins': case 'sd': case 'mixed': case 'eng': case 'eng<': case 'fact': return
    }
    if (!spec.put) return spec.other?.(a)
    if (a.startsWith('T:') || a.startsWith('L:')) editKey(ed, a)
  }

  screen(): Screen {
    const { spec, m } = this
    const h = this.height
    this.r = Math.min(this.r, h - 1)
    this.top = Math.max(Math.min(this.top, this.r, Math.max(0, h - 3)), this.r - 2, 0)
    this.left = Math.max(Math.min(this.left, this.c), this.c - 2)
    const shown = spec.style === 'bars' ? 3 : Math.min(3, h)
    const cols = spec.cols.slice(this.left, this.left + 3)
    const v = spec.get(this.r, this.c)
    const f = { ...m.format(), math: false, recurring: false }
    let value: Row = []
    if (v === 'ERROR') value = ["'ERROR"]
    else if (v) {
      const views = realViews(v, f)
      value = views[firstView(v, views, f, false)].row
    }
    return {
      k: 'grid', style: spec.style, numbered: spec.numbered, corner: spec.corner, note: spec.note, side: spec.side, cols,
      rows: Array.from({ length: shown }, (_, i) => ({ label: String(this.top + i + 1), cells: cols.map((_, j) => cellText(spec.get(this.top + i, this.left + j), m.set.digits)) })),
      cur: { r: this.r - this.top, c: this.c - this.left },
      value: this.ed.empty ? value : [], expr: this.ed.root, cursor: this.ed.empty ? undefined : this.ed.cur,
    }
  }
}

// ---------------------------------------------------------------- TABLE

class TableUi implements Ui {
  m: Machine
  fns: Editor[]
  i = 0
  range: Record<'Start' | 'End' | 'Step', Real> = { Start: R.int(1), End: R.int(5), Step: R.int(1) }
  constructor(m: Machine) {
    this.m = m
    this.fns = [new Editor(m.mathIn), new Editor(m.mathIn)]
  }
  screen(): Screen {
    const ed = this.fns[this.i]
    return { k: 'calc', title: `${'fg'[this.i]}(X)=`, expr: ed.root, cursor: ed.cur, math: this.m.mathIn, over: ed.ins, note: 'fn' }
  }
  act(a: string) {
    const ed = this.fns[this.i]
    if (a === 'ac') {
      if (ed.empty && this.i) this.i = 0
      else ed.clear()
      return
    }
    if (a === '=') return this.enter()
    if (a === 'up') return void (ed.up() || ed.home())
    if (a === 'down') return void (ed.down() || ed.end())
    editKey(ed, a)
  }
  private enter() {
    const { m } = this
    const ed = this.fns[this.i]
    if (ed.empty && this.i === 0) return
    m.attempt(() => {
      const parsed = this.fns.slice(0, this.i + 1).map((e) => (e.empty ? undefined : parseLine(e.root)))
      if (parsed.some((p) => p && (p.length > 1 || p[0].rhs || p[0].solveFor || p[0].cfmt))) throw new CalcError('Syntax ERROR')
      if (this.i === 0 && m.set.tableG) {
        this.i = 1
        return
      }
      this.ask(['Start', 'End', 'Step'], 0, () => this.build(parsed.map((p) => p?.[0])))
    }, { ed, back: () => (m.ui = this), clear: () => {
      ed.clear()
      m.ui = this
    } })
  }
  private home = () => {
    this.i = 0
    this.m.ui = this
  }
  private ask(names: ('Start' | 'End' | 'Step')[], i: number, done: () => void) {
    if (i === names.length) return done()
    const n = names[i]
    this.m.ui = new PromptUi(this.m, `${n}?`, this.range[n], (v) => {
      this.range[n] = v as Real
      this.ask(names, i + 1, done)
    }, this.home)
  }
  private build([f, g]: (Stmt | undefined)[]) {
    const { m } = this
    const { Start, End, Step } = this.range
    m.attempt(() => {
      if (R.isZero(Step) || R.cmp(Start, End) * Step.d.s > 0) throw new CalcError('Math ERROR')
      const n = End.d.minus(Start.d).div(Step.d).plus('1e-12').floor().plus(1)
      if (n.gt(g ? 20 : 30)) throw new CalcError('Insufficient MEM')
      const c = m.ctx()
      const at = (s: Stmt, x: Real): Real | 'ERROR' => {
        try {
          const v = evaluate(s.ast, { ...c, vars: { ...c.vars, X: x } })
          return v.k === 'r' ? v : 'ERROR'
        } catch (e) {
          if (e instanceof CalcError && e.kind === 'Math ERROR') return 'ERROR'
          throw e
        }
      }
      const rows: (Real | 'ERROR')[][] = []
      let x = Start
      for (let i = 0; i < n.toNumber(); i++) {
        rows.push([x, ...[f, g].filter((s) => s !== undefined).map((s) => at(s, x))])
        m.vars.X = x
        x = R.add(x, Step)
      }
      m.ui = new GridUi(m, {
        style: 'bars', numbered: true, cols: ['X', 'F(X)', ...(g ? ['G(X)'] : [])], rows: () => rows.length, open: 0,
        get: (r, c2) => rows[r]?.[c2], next: (r, c2) => [r, c2], ac: this.home, solve: this.home,
      })
    }, { back: this.home, clear: this.home })
  }
}

// ---------------------------------------------------------------- DIST

interface Dist {
  name: string
  short: string
  vars: string[]
  init: number[]
  label: string
  f: (v: Real[]) => Real
}
const n = (v: Real) => v.d.toNumber()
export const DISTS: Record<'npd' | 'ncd' | 'inv' | 'bpd' | 'bcd' | 'ppd' | 'pcd', Dist> = {
  npd: { name: 'Normal PD', short: 'Npd', vars: ['x', 'σ', 'μ'], init: [0, 1, 0], label: 'p=', f: ([x, s, m]) => normalPd(n(x), n(s), n(m)) },
  ncd: { name: 'Normal CD', short: 'Ncd', vars: ['Lower', 'Upper', 'σ', 'μ'], init: [0, 0, 1, 0], label: 'p=', f: ([a, b, s, m]) => normalCd(n(a), n(b), n(s), n(m)) },
  inv: { name: 'Inverse Normal', short: 'InvN', vars: ['Area', 'σ', 'μ'], init: [0, 1, 0], label: 'xInv=', f: ([a, s, m]) => inverseNormal(n(a), n(s), n(m)) },
  bpd: { name: 'Binomial PD', short: 'Bpd', vars: ['x', 'N', 'p'], init: [0, 0, 0], label: 'p=', f: ([x, N, p]) => binomial(x.d, N.d, p.d, false) },
  bcd: { name: 'Binomial CD', short: 'Bcd', vars: ['x', 'N', 'p'], init: [0, 0, 0], label: 'p=', f: ([x, N, p]) => binomial(x.d, N.d, p.d, true) },
  ppd: { name: 'Poisson PD', short: 'Ppd', vars: ['x', 'μ'], init: [0, 0], label: 'p=', f: ([x, m]) => poisson(x.d, m.d, false) },
  pcd: { name: 'Poisson CD', short: 'Pcd', vars: ['x', 'μ'], init: [0, 0], label: 'p=', f: ([x, m]) => poisson(x.d, m.d, true) },
}

/** Asks for each parameter in turn, then shows the probability. */
class DistUi implements Ui {
  m: Machine
  d: Dist
  vals: Real[]
  private p!: PromptUi
  private i = 0
  constructor(m: Machine, d: Dist) {
    this.m = m
    this.d = d
    this.vals = d.init.map((v) => R.int(v))
    this.prompt(0)
  }
  private prompt(i: number) {
    this.i = i
    const { d, m } = this
    const title = d.vars[i] === 'Area' ? 'Area?' : `${d.name}:${d.vars[i]}?`
    this.p = new PromptUi(m, title, this.vals[i], (v) => {
      this.vals[i] = v as Real
      if (i + 1 < d.vars.length) return this.prompt(i + 1)
      const r = d.f(this.vals)
      m.setAns(r)
      m.ui = new SolutionsUi(m, [{ label: d.label, v: r }], () => {
        this.prompt(0)
        m.ui = this
      })
    }, () => this.prompt(0))
  }
  act(a: string) {
    if (this.p.ed.empty && a === 'up' && this.i > 0) return this.prompt(this.i - 1)
    if (this.p.ed.empty && a === 'down' && this.i + 1 < this.d.vars.length) return this.prompt(this.i + 1)
    const { m, p } = this
    p.act(a)
    // Errors return to this screen, not to the bare prompt.
    if (m.ui instanceof ErrorUi) {
      const { goto, clear } = m.ui
      m.ui.goto = () => (goto(), (m.ui = this))
      m.ui.clear = () => (clear(), (m.ui = this))
    }
  }
  screen(): Screen {
    return this.p.screen()
  }
}

/** The same distributions applied to a list of up to 25 values. */
class DistListUi implements Ui {
  m: Machine
  d: Dist
  xs: Real[] = []
  out?: (Real | 'ERROR')[]
  params: Real[]
  grid: GridUi
  private p?: PromptUi
  constructor(m: Machine, d: Dist) {
    this.m = m
    this.d = d
    this.params = d.vars.slice(1).map(() => R.int(0))
    const edit = <T extends unknown[]>(f: (...a: T) => void) => (...a: T) => {
      this.out = undefined
      f(...a)
    }
    this.grid = new GridUi(m, {
      style: 'bars', numbered: true, cols: ['X', 'Ans'], side: d.short, open: 25, rows: () => this.xs.length,
      get: (r, c) => (c ? this.out?.[r] : this.xs[r]),
      put: edit((r, c, v) => {
        if (c === 0) this.xs[r] = v
      }),
      next: (r) => [r + 1, 0],
      remove: edit((r) => this.xs.splice(r, 1)),
      insert: edit((r) => this.xs.splice(r, 0, R.int(0))),
      clear: edit(() => (this.xs = [])),
      solve: () => this.xs.length && this.ask(0),
      ac: () => (this.out = undefined),
    })
  }
  private ask(i: number) {
    const { d, m } = this
    this.p = new PromptUi(m, `${d.name}:${d.vars[i + 1]}?`, this.params[i], (v) => {
      this.params[i] = v as Real
      if (i + 1 < this.params.length) return this.ask(i + 1)
      this.out = this.xs.map((x) => {
        try {
          return d.f([x, ...this.params])
        } catch {
          return 'ERROR'
        }
      })
      this.p = undefined
      this.grid.r = this.grid.c = 0
    }, () => (this.p = undefined))
  }
  act(a: string) {
    const { m, grid } = this
    // Results are read-only.
    if (!this.p && grid.c === 1 && (a.startsWith('T:') || a.startsWith('L:') || a === 'del')) return
    ;(this.p ?? grid).act(a)
    if (m.ui instanceof ErrorUi) {
      const { goto, clear } = m.ui
      m.ui.goto = () => (goto(), (m.ui = this))
      m.ui.clear = () => (clear(), (m.ui = this))
    }
  }
  screen(): Screen {
    return (this.p ?? this.grid).screen()
  }
}

export type { ErrorPos }
export { tok, TPL }
