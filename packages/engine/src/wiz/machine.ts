/** What the fx-580VN X and the fx-880BTG have in common: memory, settings, apps and the screen that is open. */
import * as R from '../real.ts'
import type { DClass, Real } from '../real.ts'
import * as V from '../values.ts'
import type { Value } from '../values.ts'
import { CalcError } from '../errors.ts'
import type { Editor } from '../editor.ts'
import { parseLine, type Ast } from '../parser.ts'
import { budget, evaluate, newPool, type Base, type Ctx, type Mode, type Pool } from '../eval.ts'
import { Stats, type StatType } from '../stats.ts'
import { numberRow, realViews, viewsOf, type Format, type View } from '../format.ts'
import { rowText } from '../editor.ts'
import { TOK, type KeyId, type Row, type VarName } from '../tokens.ts'
import { CalcUi, type ResultState, type Shown } from './calc.ts'
import { ErrorUi, GridUi, MenuUi, SolutionsUi, type MenuSpec, type Solution } from './ui.ts'
import { WIZ_DEFAULTS, type App, type Ui, type WizDisplay, type WizSettings } from './types.ts'
import { translate } from './vi.ts'
import { boxWidth, WIZ_W } from './render.ts'

const MODES: Record<App, Mode> = {
  Calculate: 'COMP', Complex: 'CMPLX', 'Base-N': 'BASE-N', Matrix: 'MATRIX', Vector: 'VECTOR', Statistics: 'STAT', Distribution: 'DIST', Table: 'TABLE', Equation: 'EQN',
  Inequality: 'INEQ', Verify: 'VERIFY', Ratio: 'RATIO', Spreadsheet: 'SHEET', 'Math Box': 'BOX',
}
/** Apps whose calculation screen always uses one-line input. */
const LINEAR = new Set<App>(['Statistics', 'Distribution', 'Base-N', 'Matrix', 'Vector', 'Spreadsheet'])
export const WIZ_VARS = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'x', 'y', 'z'] as const

export interface WizOptions {
  /** Seed for Ran# and RanInt#, so that a run can be repeated. */
  seed?: number
  /** Largest number of function evaluations in one calculation. */
  maxWork?: number
}
export interface StatData {
  type: StatType
  rows: { x: Real; y: Real; f: Real }[]
}

export abstract class Wiz {
  abstract readonly model: WizDisplay['model']
  /** Menus are answered with number keys (fx-580VN X) or by moving a cursor (fx-880BTG). */
  abstract readonly numbered: boolean
  /** Scientific constants by token id. */
  abstract readonly consts: Record<string, string>
  /** Digits kept in calculations. */
  readonly C: DClass
  app: App = 'Calculate'
  set: WizSettings = structuredClone(WIZ_DEFAULTS)
  vars!: Record<VarName, Value>
  ans!: Value
  preAns!: Value
  mats: Record<string, V.Mat | undefined> = {}
  vcts: Record<string, V.Vct | undefined> = {}
  base: Base = 'DEC'
  stat?: StatData
  /** Definitions of f(x) and g(x) as typed. */
  fns: { f: Row; g: Row } = { f: [], g: [] }
  history: { root: Row; result: ResultState }[] = []
  /** The last expression, brought back with ◀ or ▶ after AC. */
  last?: Row
  mod: '' | 'S' | 'A' | 'STO' = ''
  /** A menu or list lying over the screen. */
  menu?: Ui
  /** The menu that is opening another one. */
  opener?: MenuUi
  ui!: Ui
  on = true
  private rng: number
  private maxWork?: number
  private pool: Pool = newPool()

  constructor(C: DClass, opt: WizOptions = {}) {
    this.C = C
    this.rng = (opt.seed ?? 1) >>> 0
    this.maxWork = opt.maxWork
    this.within(() => {
      this.clearMemory()
      this.ui = new CalcUi(this)
    })
  }
  /** Work with this calculator's number of digits. */
  within<T>(f: () => T): T {
    return R.withBase(this.C, f)
  }

  random = () => {
    // mulberry32
    this.rng = (this.rng + 0x6d2b79f5) >>> 0
    let t = this.rng
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  // -------------------------------------------------------------- settings

  private get io() {
    return LINEAR.has(this.app) ? (this.set.io.endsWith('DecimalO') ? 'LineI/DecimalO' : 'LineI/LineO') : this.set.io
  }
  get mathIn() {
    return this.io.startsWith('MathI')
  }
  get mathOut() {
    return this.io === 'MathI/MathO'
  }
  get decimalFirst() {
    return this.io.endsWith('DecimalO')
  }
  format(): Format {
    const { digits, mixed, recurring, complex, angle } = this.set
    return { math: this.mathIn, digits, mixed, recurring: recurring && this.mathIn, complex, angle, wiz: true, joint: !this.numbered }
  }
  /** Text in the language of the menus. */
  t(s: string): string {
    return this.set.lang === 'vi' ? translate(s) : s
  }
  /** Name of a number base above the input. */
  abstract baseLabel(b: Base): string
  /** What an empty calculation screen says at the bottom. */
  abstract footer(): string[] | undefined
  abstract get keepsHistory(): boolean
  abstract get canCalc(): boolean
  /** Whether what is typed is to be checked instead of calculated. */
  abstract verifying(root: Row): boolean
  /** OK after a conversion returns to the first form of the result (fx-880BTG). */
  abstract resetForm(s: Shown): boolean

  ctx(): Ctx {
    return {
      mode: MODES[this.app], angle: this.set.angle, digits: this.set.digits, base: this.base, vars: this.vars, ans: this.ans, preAns: this.preAns, mats: this.mats, vcts: this.vcts,
      stats: this.stats(), random: this.random, C: this.C, wiz: { consts: this.consts, ...this.extra() }, budget: budget(this.maxWork, this.pool),
    }
  }
  /** Functions and spreadsheet cells, where the model has them. */
  protected extra(): Partial<NonNullable<Ctx['wiz']>> {
    return {}
  }
  stats(): Stats | undefined {
    return this.stat && new Stats(this.stat.type, this.stat.rows.map(({ x, y, f }) => ({ x: x.d, y: y.d, f: f.d })))
  }

  /** Evaluate a single value typed into a form or a cell. */
  valueOf(root: Row): Value {
    const [s, ...more] = parseLine(root, { baseN: this.app === 'Base-N', sheet: this.app === 'Spreadsheet' })
    if (more.length || s.rhs || s.solveFor || s.cfmt) throw new CalcError('Syntax ERROR', { path: [], pos: root.length })
    return evaluate(s.ast, this.ctx())
  }
  realOf(root: Row): Real {
    const v = this.valueOf(root)
    if (v.k !== 'r') throw new CalcError('Math ERROR', { path: [], pos: root.length })
    return v
  }
  /** A function of x such as those of a table. */
  fnAst(root: Row): Ast | undefined {
    if (!root.length) return undefined
    const [s, ...more] = parseLine(root)
    if (more.length || s.rhs || s.solveFor || s.cfmt) throw new CalcError('Syntax ERROR', { path: [], pos: root.length })
    return s.ast
  }
  setAns(v: Value) {
    if (this.app === 'Calculate') this.preAns = this.ans
    this.ans = v
  }

  /** A value on one line, as in lists and forms. */
  plainRow(v: Value): Row {
    if (v.k === 'r') return numberRow(v.d, this.set.digits)
    if (v.k !== 'c') return []
    return viewsOf(v, { ...this.format(), math: true, recurring: false, complex: this.set.complex }).at(-1)!.row
  }
  plain(v: Value): string {
    return rowText(this.plainRow(v))
  }
  /** How many character widths of a result do not fit on the screen. */
  overflow(v: View): number {
    const { comma, separator } = this.set
    return Math.max(0, Math.ceil((boxWidth(v, { comma, separator, sans: !this.numbered }) - WIZ_W + 1) / 11))
  }

  // -------------------------------------------------------------- keys

  /** What a key does now, given SHIFT, ALPHA and the app. */
  abstract action(key: KeyId): string | undefined
  /** Open a menu or list; false when the action is not one of those. */
  protected abstract open(a: string): boolean
  /** The key for a digit or letter that picks something from a menu. */
  letterKey(l: string): KeyId {
    return l as KeyId
  }
  /** Keys that open an app, from any screen. */
  abstract keysToApp(app: App): KeyId[]
  /** Keys that open lists of things to type, with what each does. */
  abstract readonly lists: readonly (readonly [KeyId[], string])[]
  /** Open one of those lists to look through it; undefined when it is not available now. */
  peek(a: string): MenuUi | undefined {
    this.menu = this.opener = undefined
    this.open(a)
    return (this.menu as Ui | undefined) instanceof MenuUi ? (this.menu as unknown as MenuUi) : undefined
  }
  /** Go on in an app after the calculator was put away, as when it is switched on. */
  resume(app: App) {
    this.within(() => {
      this.app = app
      this.start(app)
    })
  }
  /** The digit or letter a key stands for in a menu. */
  menuKey(_a: string): string | undefined {
    return undefined
  }

  press(key: KeyId): void {
    this.pool = newPool(this.maxWork)
    this.within(() => {
      if (key === 'ON') return this.powerOn()
      if (!this.on) return
      const a = this.action(key)
      if (a) this.run(a)
    })
  }
  /** Press several keys, given as an array or separated by spaces. */
  type(keys: string | KeyId[]): this {
    for (const k of typeof keys === 'string' ? keys.trim().split(/\s+/) : keys) this.press(k as KeyId)
    return this
  }
  run(a: string) {
    if (a === 'off') {
      this.on = false
      return
    }
    if (this.open(a)) return
    if (this.menu) return this.menu.act(a)
    if (a.startsWith('T:') && !this.allowed(a.slice(2))) return
    if (this.app === 'Base-N' && (a.startsWith('L:') || a === 'x10')) return
    this.ui.act(a)
  }
  /** False for keys that do nothing in the current app. */
  allowed(id: string): boolean {
    if (this.app === 'Base-N') {
      return ['dig', '(', ')', 'neg'].includes(TOK[id].c) ? id !== '.' : ['+', '-', '*', '/', 'Ans', 'and', 'or', 'xor', 'xnor', 'Not(', 'Neg(', ':'].includes(id) || /^(v[A-Za-z]|base-.)$/.test(id)
    }
    if (id === '∠' || id === 'i') return this.app === 'Complex'
    if (id === 'PreAns') return this.app === 'Calculate'
    return true
  }

  protected powerOn() {
    this.on = true
    this.mod = ''
    this.menu = undefined
    this.history = []
    this.last = undefined
    this.fns = { f: [], g: [] }
    this.start(this.app)
  }

  // -------------------------------------------------------------- apps

  /** Open an app from the main menu. */
  enter(app: App) {
    if (app !== this.app) {
      // An imaginary part only survives in Complex.
      if (app !== 'Complex') {
        for (const v of WIZ_VARS) if (this.vars[v].k === 'c') this.vars[v] = V.re(this.vars[v] as V.Cx)
      }
      if (this.ans.k !== 'r' && !(this.ans.k === 'c' && app === 'Complex')) this.ans = this.ans.k === 'c' ? this.ans.re : R.int(0)
      this.leave(app)
    }
    this.app = app
    this.history = []
    this.last = undefined
    this.base = 'DEC'
    this.menu = undefined
    this.start(app)
  }
  /** Forget what belongs to the app being left. */
  protected leave(_next: App) {
    this.stat = undefined
    this.preAns = R.int(0)
  }
  /** First screen of an app. */
  protected abstract start(app: App): void

  openMenu(spec: MenuSpec) {
    const menu = new MenuUi(this, spec, this.opener)
    // A menu that is the screen itself leads to others of its kind.
    if (this.opener && this.ui === this.opener) this.ui = menu
    else this.menu = menu
  }
  /** BACK on the outermost menu. */
  menuBack() {
    this.menu = undefined
  }
  /** Show a matrix or vector result. */
  abstract showCells(v: V.Mat | V.Vct): void
  /** BACK on a calculation screen without a result (fx-880BTG). */
  escape(_ui: CalcUi) {}
  /** Tell the open screen that a setting has changed. */
  changed() {
    this.ui.refresh?.()
  }

  clearMemory() {
    this.vars = Object.fromEntries(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M', 'x', 'y', 'z'].map((v) => [v, R.int(0)])) as Record<VarName, Value>
    this.ans = this.preAns = R.int(0)
    this.mats = {}
    this.vcts = {}
  }

  // -------------------------------------------------------------- screen

  display(): WizDisplay {
    return this.within(() => {
      const { set } = this
      const base = { model: this.model, comma: set.comma, separator: set.separator, lang: set.lang, contrast: set.contrast }
      if (!this.on) return { ...base, screen: { k: 'off' as const }, indicators: [] }
      const top = this.menu ?? this.ui
      return { ...base, screen: top.screen(), indicators: [...this.status(), ...(top.marks?.() ?? [])] }
    })
  }
  /** Lit signs in the status line, before those of the screen itself. */
  protected abstract status(): string[]

  /** For programs: every form of the result on screen. */
  forms(): View[] {
    const { ui } = this
    return this.within(() => (ui instanceof CalcUi && ui.res ? ui.res.st.views : ui instanceof SolutionsUi && ui.shown ? ui.shown.st.views : []))
  }
  /** For programs: all solutions behind the current screen. */
  solutions(): Solution[] | undefined {
    return this.ui instanceof SolutionsUi ? this.ui.items : undefined
  }
  /** For programs: every value of the table on screen, including rows scrolled out of sight. */
  table(): (Real | string | undefined)[][] | undefined {
    const grid = (this.ui as { grid?: Ui }).grid ?? this.ui
    if (!(grid instanceof GridUi)) return undefined
    const { spec } = grid
    return this.within(() => Array.from({ length: spec.rows() }, (_, r) => spec.cols.map((_, c) => spec.get(r, c))))
  }

  /** Run something that may fail; show the error screen if it does. */
  attempt(f: () => void, fix: { ed?: Editor; back: () => void; clear: () => void }) {
    try {
      f()
    } catch (e) {
      if (!(e instanceof CalcError)) throw e
      this.menu = undefined
      this.ui = new ErrorUi(this, e.kind, () => {
        fix.back()
        if (fix.ed) fix.ed.goto(e.at ?? { path: [], pos: fix.ed.root.length })
      }, fix.clear)
    }
  }
}

/** The value as shown in lists: fractions and roots become decimals. */
export const decimalRow = (m: Wiz, v: Real): Row => realViews(v, { ...m.format(), math: false, recurring: false }).at(-1)!.row
