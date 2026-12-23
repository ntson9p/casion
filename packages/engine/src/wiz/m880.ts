/** The fx-880BTG. Everything is reached through menus that a cursor moves through. */
import { CalcError } from '../errors.ts'
import type { Editor } from '../editor.ts'
import { evaluate, type Base, type Ctx } from '../eval.ts'
import { linear, quadratic, type Rel } from '../solve.ts'
import { CONST_CATS, ENG_SYMBOLS, RENAMED, SCI_CONSTANTS, UNIT_CATS, UNIT_LIST } from '../science.ts'
import * as R from '../real.ts'
import type { Real } from '../real.ts'
import { parseLine, type Ast } from '../parser.ts'
import { TOK, type KeyId, type Row } from '../tokens.ts'
import type { Mat, Value, Vct } from '../values.ts'
import { DIST, DistListUi, POLY, REGRESSIONS, cellGrid, distDefaults, distForm, ineqEditor, linearSolutions, newMatrix, newVector, polyEditor, polySolutions, rangeFields, ratioEditor, regText, regressionRows, showValues, simulEditor, statGrid, tableDefaults, tableGrid, tableRows, tableValue, variableRows, type Dist, type DistValues, type TableData } from './apps.ts'
import { LineUi, NumberLines, circleForm, trialForm } from './box.ts'
import { CalcUi, PromptsUi, compare, type Shown } from './calc.ts'
import { Wiz, type WizOptions } from './machine.ts'
import { Sheet, SheetUi } from './sheet.ts'
import { WIZ_DEFAULTS, type App, type Io, type Ui, type WizSettings } from './types.ts'
import { CoefUi, ErrorUi, FormUi, GridUi, MenuUi, SolutionsUi, type Item, type MenuSpec, type Solution } from './ui.ts'
import { APPS_880, ContrastUi, DefineUi, HomeUi, PROJECT, PeriodicUi, QrUi, SolverUi, VariableUi, screenText } from './ui880.ts'

/** What each key does alone and after SHIFT. T: token, L: template. */
export const KEYS_880: Partial<Record<KeyId, [string, string?]>> = {
  HOME: ['home'], UP: ['up', 'up'], DOWN: ['down', 'down'], LEFT: ['left', 'jump<'], RIGHT: ['right', 'jump>'], PGUP: ['pgup'], PGDN: ['pgdn'],
  SETTINGS: ['settings'], BACK: ['back'], OK: ['='], VAR: ['var'], FUNC: ['func'], CATALOG: ['catalog'], TOOLS: ['tools'],
  X: ['T:vx', 'qr'], FRAC: ['L:frac', 'L:mixed'], SQRT: ['L:sqrt', 'L:root'], POW: ['L:pow', 'T:inv'], SQ: ['T:²', 'T:log('], LOGAB: ['L:logb', 'T:ln('],
  ANS: ['T:Ans', 'T:PreAns'], SIN: ['T:sin(', 'T:asin('], COS: ['T:cos(', 'T:acos('], TAN: ['T:tan(', 'T:atan('], '(': ['T:(', 'T:='], ')': ['T:)', 'T:,'],
  '7': ['T:7', 'T:π'], '8': ['T:8', 'T:e'], '9': ['T:9', 'T:i'], DEL: ['del', 'ins'], AC: ['ac', 'off'],
  '4': ['T:4', 'T:vA'], '5': ['T:5', 'T:vB'], '6': ['T:6', 'T:vC'], '*': ['T:*'], '/': ['T:/'],
  '1': ['T:1', 'T:vD'], '2': ['T:2', 'T:vE'], '3': ['T:3', 'T:vF'], '+': ['T:+', 'T:dms'], '-': ['T:-', 'T:neg'],
  '0': ['T:0', 'T:vx'], '.': ['T:.', 'T:vy'], EXP: ['x10', 'T:vz'], FORMAT: ['format'], EXE: ['=', 's='],
}
const BASE_LABEL: Record<Base, string> = { DEC: '[Decimal]', HEX: '[Hexadecimal]', BIN: '[Binary]', OCT: '[Octal]' }
const BASE_NEXT: Record<Base, Base> = { DEC: 'HEX', HEX: 'BIN', BIN: 'OCT', OCT: 'DEC' }
const CONSTS = Object.fromEntries(SCI_CONSTANTS.map((c) => [c.id, c.v2018]))
/** Order in which the parameters are listed. */
const DIST_ORDER: Record<string, string[]> = { npd: ['x', 'μ', 'σ'], ncd: ['Lower', 'Upper', 'μ', 'σ'], inv: ['Area', 'μ', 'σ'] }
const NO_FUNCTIONS = new Set<App>(['Distribution', 'Inequality', 'Base-N', 'Ratio', 'Math Box'])
const CAN_VERIFY = new Set<App>(['Calculate', 'Complex', 'Table', 'Equation'])
const pairs = <T>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => list.slice(i * 2, i * 2 + 2))
const one = (items: Item[]): Item[][] => items.map((it) => [it])

export class Fx880 extends Wiz {
  readonly model = 'fx-880BTG' as const
  readonly numbered = false
  readonly consts = CONSTS
  readonly lists = [[['CATALOG'], 'catalog'], [['FUNC'], 'func']] as const satisfies [KeyId[], string][]
  dist: DistValues = distDefaults()
  /** Values of x in the list of a distribution. */
  distXs: Real[] = []
  tab: TableData = tableDefaults()
  sheet = new Sheet()
  lines?: NumberLines
  /** The calculation screen behind a matrix or vector editor. */
  private board?: CalcUi

  constructor(opt: WizOptions = {}) {
    super(R.D23, opt)
    this.within(() => {
      this.dist = distDefaults()
      this.tab = tableDefaults()
      this.ui = new CalcUi(this)
    })
  }

  baseLabel(b: Base) {
    return this.t(BASE_LABEL[b])
  }
  footer(): string[] | undefined {
    switch (this.app) {
      case 'Statistics': return [this.t('Statistics'), this.stat?.type === '1-VAR' ? this.t('1-Variable') : regText(this.stat?.type ?? '1-VAR')]
      case 'Base-N': return [this.t('Press [FORMAT]'), this.t('to change format.')]
      case 'Matrix': return [this.t('Press [TOOLS]'), this.t('to define Matrix.')]
      case 'Vector': return [this.t('Press [TOOLS]'), this.t('to define Vector.')]
    }
    return undefined
  }
  get keepsHistory() {
    return ['Calculate', 'Complex', 'Base-N'].includes(this.app)
  }
  get canCalc() {
    return this.app === 'Calculate' && !this.set.verify
  }
  verifying() {
    return this.set.verify && (this.app === 'Calculate' || this.app === 'Complex')
  }
  resetForm(s: Shown) {
    return s.reset()
  }
  protected override extra(): Partial<NonNullable<Ctx['wiz']>> {
    const fns: { f?: Ast; g?: Ast } = {}
    for (const k of ['f', 'g'] as const) if (this.fns[k].length) fns[k] = parseLine(this.fns[k])[0].ast
    return { fns, cell: (ref) => this.sheet.read(ref), range: (a, b) => this.sheet.range(a, b) }
  }
  override allowed(id: string): boolean {
    const { app, ui } = this
    if (id === '=' || TOK[id]?.c === 'rel') return this.verifying() || (id === '=' && (app === 'Spreadsheet' || ui instanceof SolverUi))
    if (id === 'i' && app === 'Equation') return this.set.verify && this.set.eqComplex
    if (id === '%' && app === 'Complex') return false
    if (id === 'Ran#' || id === 'RanInt#(') return !(ui instanceof SolverUi)
    if (id === 'Pol(' || id === 'Rec(') return this.onCalc && app !== 'Complex' && !this.set.verify
    return super.allowed(id)
  }
  private get onCalc() {
    return this.ui instanceof CalcUi || this.ansGrid
  }
  private get ansGrid() {
    return this.ui instanceof GridUi && !!this.ui.spec.corner?.endsWith('Ans=')
  }

  // -------------------------------------------------------------- keys

  action(key: KeyId): string | undefined {
    const shift = this.mod === 'S'
    if (key === 'SHIFT') {
      this.mod = shift ? '' : 'S'
      return undefined
    }
    this.mod = ''
    const keys = KEYS_880[key]
    if (!keys) return undefined
    const a = shift ? keys[1] : keys[0]
    // In Base-N the letters are digits.
    return shift && this.app === 'Base-N' && a && /^T:v[A-F]$/.test(a) ? a.replace('T:v', 'T:h') : a
  }
  keysToApp(app: App): KeyId[] {
    // HOME starts at the app that is open; ◀ and ▶ run on from one line to the next.
    const at = (x: App) => APPS_880.findIndex((a) => a.app === x)
    const by = at(app) - at(this.app)
    const many = (k: KeyId, n: number) => Array<KeyId>(Math.max(0, n)).fill(k)
    const [down, right] = [Math.trunc(by / 3), by % 3]
    return ['HOME', ...many('DOWN', down), ...many('UP', -down), ...many('RIGHT', right), ...many('LEFT', -right), 'OK']
  }
  protected open(a: string): boolean {
    const { ui, menu } = this
    if (a === 'home') return this.home(), true
    if (a === 'qr') return this.openQr(), true
    if (ui instanceof HomeUi) {
      if (a === 'settings') this.start0()
      return menu ? false : ['settings', 'var', 'func', 'catalog', 'tools', 'format'].includes(a)
    }
    if (!['settings', 'var', 'func', 'catalog', 'tools', 'format'].includes(a)) return false
    if (ui instanceof ErrorUi) return true
    if (ui instanceof CalcUi && ui.res?.st.eng) return true
    this.menu = undefined
    if (a === 'settings') this.openSettings()
    else if (a === 'var') this.menu = new VariableUi(this)
    else if (a === 'func') this.openFunctions()
    else if (a === 'catalog') this.openCatalog()
    else if (a === 'tools') this.openTools()
    else this.openFormat()
    return true
  }
  /** Show the menu with these items, if there are any. */
  private list(rows: Item[][], more: Partial<MenuSpec> = {}) {
    if (rows.length) this.openMenu({ rows, ...more })
  }
  private sub = (text: string, spec: () => MenuSpec): Item => ({ text, more: true, go: () => this.openMenu(spec()) })
  private item = (id: string, text: string): Item => {
    const a = /^L:/.test(id) ? id : `T:${id}`
    return { text, id: a, go: () => this.ui.act(a) }
  }
  private cat = (text: string, ...items: [string, string][]): Item => this.sub(text, () => ({ rows: one(items.map(([id, t]) => this.item(id, t))) }))
  /** Run something for a screen with an input line; errors come back to that screen. */
  attemptIn(ui: Ui, ed: Editor | undefined, f: () => void) {
    // The screen may be a list lying over another one.
    const over = this.menu === ui ? this.ui : undefined
    const back = () => {
      if (over) [this.ui, this.menu] = [over, ui]
      else this.ui = ui
    }
    this.attempt(f, { ed, back, clear: back })
  }
  setContrast(by: number) {
    this.set.contrast = Math.max(1, Math.min(9, this.set.contrast + by))
  }

  // -------------------------------------------------------------- HOME and apps

  home() {
    this.menu = undefined
    this.history = []
    this.board = undefined
    this.lines = undefined
    this.ui = new HomeUi(this)
  }
  override menuBack() {
    if (this.menu) this.menu = undefined
    else this.home()
  }
  protected override powerOn() {
    this.set.verify = false
    this.sheet.cells.clear()
    this.tab.rows = []
    super.powerOn()
  }
  protected override leave(next: App) {
    const { stat, preAns } = this
    super.leave(next)
    // Sample data stay until they are deleted.
    this.stat = stat
    this.preAns = preAns
    this.set.verify = false
    this.mats.MatAns = this.vcts.VctAns = undefined
    this.distXs = []
    this.tab = tableDefaults()
    this.lines = undefined
  }
  protected start(app: App) {
    this.board = undefined
    this.ui = new CalcUi(this)
    const first = (rows: Item[][], more: Partial<MenuSpec> = {}) => {
      this.ui = new MenuUi(this, { rows, fixed: true, ...more })
    }
    switch (app) {
      case 'Statistics': return first(one((['1-Variable', '2-Variable'] as const).map((text, i) => ({ text, go: () => {
        const from = this.ui
        if (!this.stat || (this.stat.type === '1-VAR') !== !i) this.stat = { type: i ? 'A+BX' : '1-VAR', rows: [] }
        this.statEditor(from)
      } }))))
      case 'Distribution': return first(one(['bpd', 'bcd', 'npd', 'ncd', 'inv', 'ppd', 'pcd'].map((id) => this.distItem(DIST[id]))))
      case 'Spreadsheet':
        this.ui = new SheetUi(this)
        return
      case 'Table':
        this.showTable()
        return
      case 'Equation': return first([[{ ...this.simul(), quiet: true }], [{ ...this.polynomial(), quiet: true }], [{ text: 'Solver', go: () => {
        const from = this.ui
        if (this.set.verify) return this.incompatible(from)
        this.ui = new SolverUi(this, () => (this.ui = from))
      } }]])
      case 'Inequality': return first(one([2, 3, 4].map((n) => this.sub(POLY[n], () => ({ fixed: true, rows: one((['>', '<', '≥', '≤'] as Rel[]).map((rel) => ({ text: `${POLY[n]}${rel}0`, go: () => {
        const from = this.ui
        const ed = ineqEditor(this, n, rel)
        ed.spec.back = () => (this.ui = from)
        this.ui = ed
      } }))) })))).map(([it]) => [{ ...it, quiet: true }]))
      case 'Ratio': return first(one(([['A:B=X:D', 1], ['A:B=C:X', 2]] as const).map(([text, kind]) => ({ text, go: () => {
        const from = this.ui
        const ed = ratioEditor(this, kind, 0)
        Object.assign(ed.spec, { title: undefined, acSets: 0, back: () => (this.ui = from) })
        this.ui = ed
      } }))))
      case 'Math Box': return first([
        [{ text: 'Dice Roll', icon: 'dice', go: () => (this.ui = trialForm(this, 'dice', this.ui)) }],
        [{ text: 'Coin Toss', icon: 'coin', go: () => (this.ui = trialForm(this, 'coin', this.ui)) }],
        [{ text: 'Number Line', icon: 'line', go: () => {
          this.lines = new NumberLines(this, this.ui)
          this.ui = this.lines.form
        } }],
        [{ text: 'Circle', icon: 'circle', go: () => (this.ui = circleForm(this, this.ui)) }],
      ])
    }
  }
  /** BACK on an empty calculation line. */
  override escape(ui: CalcUi) {
    if (this.app === 'Statistics' && ui.ed.empty) this.statEditor()
  }

  // -------------------------------------------------------------- settings

  private radio(text: string, get: () => unknown, options: [string, unknown][], set: (v: never) => void): Item {
    return this.sub(text, () => ({
      at: Math.max(0, options.findIndex(([, v]) => v === get())),
      rows: one(options.map(([t, v]) => ({ text: t, radio: () => get() === v, go: () => {
        if (get() === v) return
        set(v as never)
        this.changed()
      } }))),
    }))
  }
  private openSettings() {
    const s = this.set
    const radio = <K extends keyof WizSettings>(text: string, k: K, options: [string, WizSettings[K]][]) => this.radio(text, () => s[k], options, (v: never) => (s[k] = v))
    const onOff: [string, boolean][] = [['On', true], ['Off', false]]
    const digits = (mode: 'Fix' | 'Sci' | 'Norm', from: number, to: number): Item => ({ text: mode, more: true, radio: () => s.digits.mode === mode, go: () => this.openMenu({
      at: s.digits.mode === mode ? (mode === 'Sci' ? (s.digits.n || 10) : s.digits.n) - from : 0,
      // Sci 10 is kept as 0, as on the older models.
      rows: one(Array.from({ length: to - from + 1 }, (_, i) => ({ text: `${mode} ${from + i}`, radio: () => s.digits.mode === mode && s.digits.n === (from + i) % 10, go: () => {
        s.digits = { mode, n: (from + i) % 10 }
        this.changed()
      } }))),
    }) })
    const calc = () => ({ rows: one([
      this.radio('Input/Output', () => s.io, (['MathI/MathO', 'MathI/DecimalO', 'LineI/LineO', 'LineI/DecimalO'] as Io[]).map((v) => [v, v]), (v: never) => this.setIo(v)),
      this.radio('Angle Unit', () => s.angle, [['Degree', 'Deg'], ['Radian', 'Rad'], ['Gradian', 'Gra']], (v: never) => {
        s.angle = v
        if (!this.lines) return
        this.lines.clear()
        if (this.ui instanceof LineUi) this.ui = this.lines.form
      }),
      this.sub('Number Format', () => ({ rows: one([digits('Fix', 0, 9), digits('Sci', 1, 10), digits('Norm', 1, 2)]), at: ['Fix', 'Sci', 'Norm'].indexOf(s.digits.mode) })),
      radio('Engineer Symbol', 'engSym', onOff),
      radio('Fraction Result', 'mixed', [['Mixed Fraction', true], ['Improp Fraction', false]]),
      radio('Complex Result', 'complex', [['a+bi', 'a+bi'], ['r∠θ', 'r∠θ']]),
      radio('Decimal Mark', 'comma', [['Dot', false], ['Comma', true]]),
      radio('Digit Separator', 'separator', onOff),
    ]) })
    const system = () => ({ rows: one([
      { text: 'Contrast', more: true, go: () => (this.menu = new ContrastUi(this, this.opener)) },
      radio('Auto Power Off', 'autoOff', [['10 Min.', 10], ['60 Min.', 60]]),
      radio('Language', 'lang', [['English', 'en'], ['Tiếng Việt', 'vi']]),
      radio('QR Code', 'qr', [['Version 3', 3], ['Version 11', 11]]),
    ]) })
    this.openMenu({ rows: [
      [this.sub('Calc Settings', calc)], [this.sub('System Settings', system)],
      [this.sub('Reset', () => ({ rows: one([['Settings & Data', () => this.reset(false)], ['Variable Memory', () => this.clearVariables()], ['Initialize All', () => this.reset(true)]].map(([text, go]) => this.sub(text as string, () => ({
        title: ['Reset OK?', text as string], rows: one([{ text: 'Yes', go: go as () => void }, { text: 'Cancel', go: () => (this.menu = undefined) }]),
      })))) }))],
      [{ text: 'Get Started', go: () => this.start0() }],
    ] })
  }
  private setIo(io: Io) {
    const { set } = this
    const math = io.startsWith('MathI')
    if (math !== set.io.startsWith('MathI')) this.fns = { f: [], g: [] }
    set.io = io
    this.history = []
    this.tab.rows = []
    if (this.app === 'Table') this.showTable()
    else if (this.ui instanceof CalcUi) this.ui = new CalcUi(this)
    else if (this.ui instanceof SolverUi || this.ui instanceof DefineUi) this.ui.ed = Object.assign(this.ui.ed, { math, root: [], cur: { path: [], pos: 0 } })
  }
  private clearVariables() {
    const { mats, vcts } = this
    this.clearMemory()
    Object.assign(this, { mats, vcts })
  }
  /** Back to the state it was delivered in; the variables only go when everything goes. */
  private reset(all: boolean) {
    const { contrast, autoOff, lang } = this.set
    this.set = { ...structuredClone(WIZ_DEFAULTS), ...(all ? {} : { contrast, autoOff, lang }) }
    if (all) this.clearVariables()
    this.mats = {}
    this.vcts = {}
    this.fns = { f: [], g: [] }
    this.stat = undefined
    this.sheet = new Sheet()
    this.dist = distDefaults()
    this.distXs = []
    this.tab = tableDefaults()
    this.app = 'Calculate'
    this.home()
  }

  // -------------------------------------------------------------- QR codes

  /** What the calculator is, in place of the maker's start page. */
  private start0() {
    this.menu = new QrUi(this, PROJECT, this.menu, { lines: ['Get Started'] })
  }
  private openQr() {
    const { ui, menu } = this
    if (menu instanceof QrUi) return
    if (ui instanceof HomeUi || menu) return this.start0()
    const text = this.report()
    if (text) this.menu = new QrUi(this, text, undefined)
  }
  /** The screen in words, or the whole table where only part of it is on the screen. */
  private report(): string {
    const table = this.table()
    const name = `${this.model} ${this.app}`
    if (!table || this.ansGrid) return `${name}\n${screenText(this.display())}`
    const { spec } = (this.ui as { grid?: GridUi }).grid ?? (this.ui as GridUi)
    const cell = (v: Real | string | undefined) => (v === undefined ? '' : typeof v === 'string' ? v : this.plain(v))
    return [name, spec.cols.join(','), ...table.map((r) => r.map(cell).join(','))].join('\n')
  }

  // -------------------------------------------------------------- functions

  private openFunctions() {
    const { ui, app } = this
    if (!ui.typing || NO_FUNCTIONS.has(app) || (app === 'Equation' && !(ui instanceof SolverUi))) return
    if (ui instanceof DefineUi) {
      const k = ui.which === 'f' ? 'g' : 'f'
      return this.list([[this.item(`${k}(`, `${k}(𝑥)`)]])
    }
    this.list([[this.item('f(', 'f(𝑥)')], [this.item('g(', 'g(𝑥)')], ...this.defining()])
  }
  private defining(): Item[][] {
    return one((['f', 'g'] as const).map((k) => ({ text: `Define ${k}(𝑥)`, go: () => {
      const { ui } = this
      this.ui = new DefineUi(this, k, () => (this.ui = ui))
    } })))
  }
  /** A function has a new definition: its column of the table follows. */
  fnChanged(k: 'f' | 'g') {
    if (this.app !== 'Table' || this.set.verify) return
    const ast = this.fnAst(this.fns[k])
    for (const row of this.tab.rows) row[k] = tableValue(this, ast, row.x)
  }

  // -------------------------------------------------------------- FORMAT

  private openFormat() {
    const { ui } = this
    if (this.app === 'Base-N') return ui.act(`base:${BASE_NEXT[this.base]}`)
    const shown = ui instanceof CalcUi ? ui.res : ui instanceof SolutionsUi ? ui.shown : undefined
    if (!shown || shown.st.eng) return
    this.list(one(shown.formats().map((text) => ({ text, go: () => this.attempt(() => shown.convert(text), { back: () => (this.ui = ui), clear: () => (this.ui = ui) }) }))))
  }

  // -------------------------------------------------------------- CATALOG

  private openCatalog() {
    const { ui, app, item, cat, sub, set } = this
    if (!ui.typing) return
    const math = app === 'Base-N' ? false : ui instanceof CalcUi || ui instanceof SolverUi || ui instanceof DefineUi ? ui.ed.math : false
    const other: [string, string][] = [['Ans', 'Ans'], ...(app === 'Calculate' ? [['PreAns', 'PreAns'] as [string, string]] : []), ['π', 'π'], ['e', '𝑒'], ['L:sqrt', '√('], ['L:root', 'ˣ√('], ['inv', '⁻¹'], ['²', '²'], ['L:pow', '^('], ['neg', '(−)'], [',', ','], ['(', '('], [')', ')']]
    if (app === 'Base-N') {
      return this.list([
        [cat('Hex Value', ...[...'ABCDEF'].map((h): [string, string] => [`h${h}`, h]))],
        [cat('Base Prefix', ['base-d', 'Decimal(d)'], ['base-h', 'Hexadecimal(h)'], ['base-b', 'Binary(b)'], ['base-o', 'Octal(o)'])],
        [cat('Logic Operation', ['Neg(', 'Neg'], ['Not(', 'Not'], ['and', 'and'], ['or', 'or'], ['xor', 'xor'], ['xnor', 'xnor'])],
        [cat('Other', ['Ans', 'Ans'], ['neg', '(−)'], ['(', '('], [')', ')'])],
      ])
    }
    const solver = ui instanceof SolverUi
    const own: Item[] = []
    if (this.verifying()) own.push(cat('Verify', ...[...'=≠><≥≤'].map((r): [string, string] => [r, r])))
    switch (app) {
      case 'Complex': own.unshift(cat('Complex', ['i', '𝑖'], ['∠', '∠'], ['Arg(', 'Argument'], ['Conjg(', 'Conjugate'], ['ReP(', 'Real Part'], ['ImP(', 'Imaginary Part'])); break
      case 'Matrix': case 'Vector': {
        const m = app === 'Matrix'
        const k = m ? 'Mat' : 'Vct'
        const calc = m
          ? cat('Matrix Calc', ['Det(', 'Determinant'], ['Trn(', 'Transposition'], ['Identity(', 'Identity'], ['²', 'Matrix Squared'], ['³', 'Matrix Cubed'], ['inv', 'Inverse Matrix'])
          : cat('Vector Calc', ['•', 'Dot Product'], ['*', 'Cross Product'], ['Angle(', 'Angle'], ['UnitV(', 'Unit Vector'])
        own.push(sub(app, () => ({ rows: one([...['A', 'B', 'C', 'D', 'Ans'].map((n) => item(k + n, k + n)), calc]) })))
        break
      }
      case 'Statistics': if (this.onCalc) own.push(this.statCatalog()); break
      case 'Spreadsheet': own.push(sub('Spreadsheet', () => ({ rows: one([
        item('S:Min(', 'Min'), item('S:Max(', 'Max'), item('S:Mean(', 'Mean'), item('S:Sum(', 'Sum'),
        ...(ui instanceof SheetUi ? [{ text: 'Grab', go: () => ui.begin('grab') }] : []), item('$', '$'), item('..', ':'),
      ]) }))); break
      case 'Equation': if (solver) own.push(cat('Equation', ['=', '='])); break
    }
    const onCalc = this.onCalc && !set.verify && app !== 'Complex'
    this.list(one([
      ...own,
      cat('Func Analysis', ['L:ddx', 'Derivative(d/dx)'], ['L:int', 'Integration(∫)'], ...(solver ? [] : [['L:sum', 'Summation(Σ)'], ['L:prod', 'Product(Π)']] as [string, string][]), ...(onCalc ? [['÷R', 'Remainder'] as [string, string]] : []),
        ...(math ? [['L:logb', 'Logarithm(logab)'] as [string, string]] : []), ['log(', 'Logarithm(log)'], ['ln(', 'Natural Logarithm']),
      cat('Probability', ...(app === 'Complex' ? [] : [['%', '%'] as [string, string]]), ['!', 'Factorial(!)'], ['P', 'Permutation(P)'], ['C', 'Combination(C)'], ...(solver ? [] : [['Ran#', 'Random Number'], ['RanInt#(', 'Random Integer']] as [string, string][])),
      cat('Numeric Calc', ['GCD(', 'GCD'], ['LCM(', 'LCM'], ['L:abs', 'Absolute Value'], ...(math ? [['L:rec', 'Recurring Decimal'] as [string, string]] : []), ['Int(', 'Integer Part'], ['Rnd(', 'Round Off'], ['Intg(', 'Largest Integer']),
      cat('Angle/Coord/Sexa', ['deg', 'Degrees'], ['rad', 'Radians'], ['gra', 'Gradians'], ...(onCalc ? [['Pol(', 'Rect to Polar'], ['Rec(', 'Polar to Rect']] as [string, string][] : []), ['dms', 'Degs Mins Secs']),
      cat('Hyperbolic/Trig', ...['sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan'].map((f): [string, string] => [`${f}(`, f[0] === 'a' ? `${f.slice(1)}⁻¹` : f])),
      cat('Engineer Symbol', ...ENG_SYMBOLS.map((e): [string, string] => [`eng:${e}`, ENG_NAMES[e]])),
      sub('Sci Constants', () => ({ rows: one(CONST_CATS.map((c) => sub(c, () => ({ small: true, show: 5, rows: pairs(SCI_CONSTANTS.filter((k) => k.cat === c).map((k) => item(k.id, RENAMED[k.id] ?? k.s))) })))) })),
      sub('Unit Conversions', () => ({ rows: one(UNIT_CATS.map((c) => sub(c, () => ({ small: true, show: 5, rows: pairs(UNIT_LIST.filter((u) => u.cat === c).map((u) => item(u.id, `${u.from}▸${u.to}`))) })))) })),
      sub('Atomic Table', () => ({ rows: one([
        { text: 'Periodic Table', more: true, go: () => {
          const back = this.opener
          this.menu = new PeriodicUi(this, () => (this.menu = back))
        } },
        item('AtWt', 'Atomic Weight'),
      ]) })),
      cat('Other', ...other),
    ]))
  }
  private statCatalog(): Item {
    const { sub, item } = this
    const type = this.stat!.type
    const list = (text: string, ids: string[]) => sub(text, () => ({ rows: one(ids.map((id) => item(['P(', 'Q(', 'R(', '▸t', 'x̂', 'x̂1', 'x̂2', 'ŷ'].includes(id) ? id : `s:${id}`, id.replace('x̂1', 'x̂₁').replace('x̂2', 'x̂₂')))) }))
    return sub('Statistics', () => ({ rows: one(type === '1-VAR'
      ? [list('Summation', ['Σx', 'Σx²']), list('Mean/Var/Dev...', ['x̄', 'σ²x', 'σx', 's²x', 'sx', 'n']), list('Min/Max/Quartile', ['min(x)', 'Q₁', 'Med', 'Q₃', 'max(x)']), list('Norm Dist', ['P(', 'Q(', 'R(', '▸t'])]
      : [
        list('Summation', ['Σx', 'Σx²', 'Σy', 'Σy²', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴']), list('Mean/Var/Dev...', ['x̄', 'σ²x', 'σx', 's²x', 'sx', 'n', 'ȳ', 'σ²y', 'σy', 's²y', 'sy']),
        list('Min/Max', ['min(x)', 'max(x)', 'min(y)', 'max(y)']), list('Regression', type === '_+CX²' ? ['a', 'b', 'c', 'x̂1', 'x̂2', 'ŷ'] : ['a', 'b', 'r', 'x̂', 'ŷ']),
      ]) }))
  }

  // -------------------------------------------------------------- TOOLS

  private openTools() {
    const { ui, app, set, sub } = this
    const undo: Item = { text: 'Undo', go: () => ui.act('undo') }
    const verify: Item = { text: set.verify ? 'Verify OFF' : 'Verify ON', go: () => this.setVerify(!set.verify) }
    const editing = (g: GridUi, ...more: Item[]) => sub('Edit', () => ({ rows: one([{ text: 'Insert Row', go: () => g.insertRow() }, { text: 'Delete All', go: () => g.clearAll() }, ...more]) }))
    const calc: Item = { text: 'CALC', go: () => ui.act('calc') }
    if (ui instanceof DefineUi || ui instanceof PromptsUi) return this.list([[undo]])
    if (app !== 'Equation' && (ui instanceof MenuUi || ui instanceof FormUi)) return
    switch (app) {
      case 'Calculate': return this.list(one([...(set.verify ? [] : [calc]), undo, verify]))
      case 'Complex': return this.list(one([undo, verify]))
      case 'Base-N': return this.list([[undo]])
      case 'Statistics': return this.statTools()
      case 'Distribution': return ui instanceof DistListUi ? this.list([[editing(ui.grid)]]) : undefined
      case 'Spreadsheet': return ui instanceof SheetUi ? this.sheetTools(ui) : undefined
      case 'Table': {
        if (!(ui instanceof GridUi)) return
        return this.list(one([
          { text: 'Table Range', go: () => this.tableRange(ui) },
          sub('Define f(𝑥)/g(𝑥)', () => ({ rows: this.defining() })),
          this.radio('Table Type', () => set.table, [['f(𝑥)/g(𝑥)', 'fg'], ['f(𝑥)', 'f'], ['g(𝑥)', 'g']], (v: never) => {
            set.table = v
            this.tab.rows = []
            this.showTable()
          }),
          editing(ui, ...(set.verify ? [{ text: 'Delete f/g Column', go: () => this.tab.rows.forEach((r) => (r.f = r.g = undefined)) }] : [])),
          { text: 'Recalculate', go: () => this.fillTable() },
          verify,
        ]))
      }
      case 'Equation': {
        if (ui instanceof SolverUi) return this.list([[undo]])
        const poly = ui instanceof CoefUi && !ui.spec.brace
        if (ui instanceof SolutionsUi || (ui instanceof MenuUi && ui.spec.message) || ui instanceof FormUi) return
        const roots = this.radio('Complex Roots', () => set.eqComplex, [['On', true], ['Off', false]], (v: never) => {
          set.eqComplex = v
          if (ui instanceof CoefUi) ui.spec.marks = this.polyMarks()
        })
        const fits = !(ui instanceof CoefUi) || ui.spec.after[0].length === 3
        return this.list(one([...(poly ? [roots] : []), ...(fits ? [verify] : [])]))
      }
      case 'Matrix': case 'Vector': {
        if (ui instanceof CalcUi) {
          this.board = ui
          return this.openMenu(this.cellNames())
        }
        const name = (ui as GridUi).spec.corner!.slice(0, -1)
        const kind = name.slice(0, 3)
        const store = kind === 'Mat' ? this.mats : this.vcts
        return this.list(one([
          sub(`Define ${app}`, () => this.cellNames()),
          sub('Store', () => ({ rows: one([...'ABCD'].map((n) => ({ text: kind + n, go: () => {
            ;(store as Record<string, unknown>)[kind + n] = store[name]
            this.ui = this.cells(kind + n)
          } }))) })),
        ]))
      }
      case 'Math Box':
        if (ui instanceof LineUi) this.list(one([{ text: 'View-Window', go: () => ui.window() }, { text: 'View-Reset', go: () => ui.reset() }]))
    }
  }
  private setVerify(on: boolean) {
    this.set.verify = on
    if (this.app === 'Calculate' || this.app === 'Complex') {
      this.history = []
      this.ui = new CalcUi(this)
    } else if (this.app === 'Table') {
      if (on) for (const r of this.tab.rows) r.f = r.g = undefined
      this.showTable()
      if (!on) this.fillTable()
    }
  }

  // -------------------------------------------------------------- Statistics

  /** The editor, with the menu it was opened from behind it. */
  private statEditor(from?: Ui) {
    const g = statGrid(this, { ac: () => {}, solve: () => this.statMenu(g) })
    g.spec.back = () => {
      if (from) this.ui = from
      else this.start('Statistics')
    }
    this.ui = g
  }
  private statShow(f: () => void, back: Ui) {
    const go = () => (this.ui = back)
    this.attempt(f, { back: go, clear: go })
  }
  private varItem(back: Ui): Item {
    const text = this.stat!.type === '1-VAR' ? '1-Var Results' : '2-Var Results'
    return { text, go: () => this.statShow(() => showValues(this, undefined, variableRows(this), () => (this.ui = back)), back) }
  }
  private regItem(back: Ui): Item {
    return { text: 'Reg Results', go: () => this.statShow(() => showValues(this, regText(this.stat!.type), regressionRows(this), () => (this.ui = back)), back) }
  }
  private regTypes(go: () => void): MenuSpec {
    return { rows: one(REGRESSIONS.map(({ type, text }) => ({ text, go: () => {
      this.stat!.type = type
      go()
    } }))), at: Math.max(0, REGRESSIONS.findIndex((r) => r.type === this.stat!.type)) }
  }
  private statMenu(g: GridUi) {
    const calc = () => (this.ui = new CalcUi(this))
    if (this.stat!.type === '1-VAR') return this.list(one([this.varItem(g), { text: 'Statistics Calc', go: calc }]))
    this.list(one([this.varItem(g), this.sub('Reg Results', () => this.regTypes(() => this.regItem(g).go())), this.sub('Statistics Calc', () => this.regTypes(calc))]))
  }
  private statTools() {
    const { ui, sub, set } = this
    const s = this.stat!
    if (ui instanceof CalcUi) {
      const again = () => (this.ui = new CalcUi(this))
      return this.list(one(s.type === '1-VAR' ? [this.varItem(ui)] : [this.varItem(ui), this.regItem(ui), sub('Select Reg Type', () => this.regTypes(again))]))
    }
    if (!(ui instanceof GridUi)) return
    const cols = (s.type === '1-VAR' ? ['x'] : ['x', 'y']).concat(set.freq ? ['f'] : []) as ('x' | 'y' | 'f')[]
    this.list(one([
      sub('Edit', () => ({ rows: one([{ text: 'Insert Row', go: () => ui.insertRow() }, { text: 'Delete All', go: () => ui.clearAll() }]) })),
      this.radio('Frequency', () => set.freq, [['On', true], ['Off', false]], (v: never) => {
        set.freq = v
        s.rows = []
        this.statEditor()
      }),
      sub('Sort', () => ({ rows: one(cols.flatMap((k, c) => ([['Ascending', 1], ['Descending', -1]] as const).map(([word, sign]) => ({ text: `${k === 'f' ? 'Freq' : k} ${word}`, go: () => {
        s.rows.sort((a, b) => sign * R.cmp(a[k], b[k]))
        ui.r = 0
        ui.c = c
      } })))) })),
    ]))
  }

  // -------------------------------------------------------------- Distribution

  private distItem(d: Dist): Item {
    const form = () => {
      const from = this.ui
      const f = distForm(this, d, this.dist, DIST_ORDER[d.id] ?? d.vars, () => {})
      f.spec.back = () => (this.ui = from)
      this.ui = f
    }
    if (!d.list) return { text: d.name, go: form }
    return this.sub(d.name, () => ({ fixed: true, rows: [[{ text: 'List', go: () => {
      const from = this.ui
      const list = new DistListUi(this, d, this.dist, this.distXs, () => {})
      list.grid.spec.back = () => (this.ui = from)
      this.ui = list
    } }], [{ text: 'Variable', go: form }]] }))
  }

  // -------------------------------------------------------------- Spreadsheet

  private sheetTools(ui: SheetUi) {
    const { sheet } = this
    const onOff = (text: string, get: () => boolean, set: (v: boolean) => void, names: [string, string]) => this.radio(text, get, [[names[0], true], [names[1], false]], set as (v: never) => void)
    this.list(one([
      { text: 'Fill Formula', go: () => ui.fill('Formula') }, { text: 'Fill Value', go: () => ui.fill('Value') }, { text: 'Edit Cell', go: () => ui.edit() },
      { text: 'Available Memory', go: () => {
        const back = () => (this.ui = ui)
        this.ui = new MenuUi(this, { title: ['Available Memory', `  ${this.t('Bytes')}: ${sheet.free}`], message: true, bottom: true, fixed: true, back, ac: back, rows: [[{ text: 'OK', go: back }]] })
      } },
      { text: 'Cut & Paste', go: () => ui.begin('cut') }, { text: 'Copy & Paste', go: () => ui.begin('copy') }, { text: 'Delete All', go: () => ui.clearAll() }, { text: 'Recalculate', go: () => sheet.recalc(this) },
      onOff('Auto Calc', () => sheet.auto, (v) => (sheet.auto = v), ['On', 'Off']), onOff('Show Cell', () => sheet.formulas, (v) => (sheet.formulas = v), ['Formula', 'Value']),
    ]))
  }

  // -------------------------------------------------------------- Table

  private get tableMax() {
    return this.set.table === 'fg' ? 30 : 45
  }
  private fnsNow() {
    return { f: this.fnAst(this.fns.f), g: this.fnAst(this.fns.g) }
  }
  private fillTable() {
    const fns = this.fnsNow()
    if (!this.set.verify) for (const row of this.tab.rows) for (const k of ['f', 'g'] as const) row[k] = tableValue(this, fns[k], row.x)
  }
  private showTable() {
    const { set, tab } = this
    const cols: ('f' | 'g')[] = set.table === 'fg' ? ['f', 'g'] : [set.table]
    const m = this
    const live = {
      get f() { return set.verify || !m.fns.f.length ? undefined : m.fnAst(m.fns.f) },
      get g() { return set.verify || !m.fns.g.length ? undefined : m.fnAst(m.fns.g) },
    }
    const g = tableGrid(this, tab, live, { ac: () => {}, max: this.tableMax, cols })
    const { put } = g.spec
    g.spec.editable = (r, c) => c === 0 || (set.verify && r < tab.rows.length && this.fns[cols[c - 1]].length > 0)
    g.spec.put = (r, c, v) => {
      if (!c) return put!(r, c, v)
      const k = cols[c - 1]
      const right = tableValue(this, this.fnAst(this.fns[k]), tab.rows[r].x)
      const ok = typeof right === 'object' && compare(v, '=', right)
      if (ok) tab.rows[r][k] = v
      this.verdict(ok, () => {
        this.ui = g
        if (!ok) [g.r, g.c] = [r, c]
      })
    }
    g.spec.foot = () => {
      if (g.value !== undefined) return undefined
      if (set.verify && g.c && g.r < tab.rows.length) return this.t('Enter Value')
      const missing = cols.filter((k) => !this.fns[k].length)
      return missing.length ? `${missing.map((k) => `${k}(𝑥)`).join('/')}:${this.t('None')}` : undefined
    }
    this.ui = g
  }
  /** True or False, with OK to go on. */
  private verdict(ok: boolean, go: () => void) {
    this.ui = new MenuUi(this, { title: [ok ? 'True' : 'False'], rows: [[{ text: 'OK', go }]], back: go, ac: go, fixed: true, bottom: true, message: true })
  }
  private tableRange(ui: GridUi) {
    const { tab } = this
    const v = { ...tab }
    const back = () => (this.ui = ui)
    this.ui = new FormUi(this, {
      title: ['Table Range'], indent: true, button: 'Execute', ac: back, back, fields: rangeFields(v),
      done: () => {
        const xs = tableRows(v, this.tableMax)
        Object.assign(tab, { start: v.start, end: v.end, step: v.step, rows: xs.map((x) => ({ x })) })
        this.vars.x = xs.at(-1)!
        this.fillTable()
        ui.r = ui.c = 0
        back()
      },
    })
  }

  // -------------------------------------------------------------- Equation

  private polyMarks() {
    return this.set.eqComplex ? [this.set.complex === 'a+bi' ? 'i' : '∠'] : []
  }
  private incompatible(back: Ui) {
    const go = () => (this.ui = back)
    this.ui = new MenuUi(this, { title: ['Not Compatible', 'with Verify'], rows: [[{ text: 'Back', go }]], back: go, ac: go, fixed: true, bottom: true, message: true })
  }
  /** Let the editor go back to its menu, and answer with a question while Verify is on. */
  private place(ed: CoefUi, ask: ((k: Real[][], g: CoefUi) => void) | undefined) {
    const from = this.ui
    if (this.set.verify && !ask) return this.incompatible(from)
    const { solve } = ed.spec
    ed.spec.back = () => (this.ui = from)
    ed.spec.solve = (k, g) => (this.set.verify && ask ? ask(k, g) : solve(k, g))
    this.ui = ed
  }
  private simul(): Item {
    return this.sub('Simul Equation', () => ({ fixed: true, rows: one([2, 3, 4].map((n) => ({ text: `${n} Unknowns`, go: () => this.place(simulEditor(this, n), n === 2 ? (k, g) => this.askSimul(k, g) : undefined) }))) }))
  }
  private polynomial(): Item {
    return this.sub('Polynomial', () => ({ fixed: true, rows: one([2, 3, 4].map((n) => ({ text: POLY[n], go: () => this.place(polyEditor(this, n), n === 2 ? ([k], g) => this.askPoly(k, g) : undefined) }))) }))
  }
  private question(rows: Item[], back: Ui): MenuUi {
    const go = () => (this.ui = back)
    return new MenuUi(this, { rows: one(rows), fixed: true, back: go })
  }
  /** After a right answer: on with the equation, or a look at the solution. */
  private answer(ok: boolean, g: CoefUi, retry: Ui, solutions: () => Solution[]) {
    if (!ok) return this.verdict(false, () => (this.ui = retry))
    const back = () => (this.ui = g)
    this.ui = new MenuUi(this, {
      title: ['True'], fixed: true, bottom: true, message: true, back, ac: back,
      rows: one([{ text: 'Back to Equation', go: back }, { text: 'Confirm Solution', go: () => (this.ui = new SolutionsUi(this, solutions(), back, g.marks())) }]),
    })
  }
  /** Fields that keep what was typed, such as −1+√(3). */
  private answerForm(title: string[], labels: string[], back: Ui, done: (v: Value[], form: Ui) => void): FormUi {
    const typed: Row[] = labels.map(() => [])
    const value = (root: Row): Value => {
      const [s, ...more] = parseLine(root)
      if (more.length || s.rhs || s.solveFor || s.cfmt) throw new CalcError('Syntax ERROR', { path: [], pos: root.length })
      return evaluate(s.ast, { ...this.ctx(), mode: this.set.eqComplex ? 'CMPLX' : 'EQN' })
    }
    const form: FormUi = new FormUi(this, {
      title, pad: 2, button: 'Execute', ac: () => {}, back: () => (this.ui = back), off: () => typed.some((t) => !t.length), marks: this.polyMarks(),
      fields: labels.map((label, i) => ({ label, raw: true, get: () => typed[i], take: (t: Row) => {
        value(t)
        typed[i] = t
      } })),
      done: () => done(typed.map(value), form),
    })
    return form
  }
  private askSimul(k: Real[][], g: CoefUi) {
    const right = linear(k)
    const all = () => linearSolutions(k)
    const menu: MenuUi = this.question([
      { text: 'Enter Solution', go: () => (this.ui = this.answerForm(['Enter Solution'], ['x', 'y'], menu, (v, form) => this.answer(typeof right !== 'string' && right.every((x, i) => compare(x, '=', v[i])), g, form, all))) },
      { text: 'No Solution', go: () => this.answer(right === 'none', g, menu, all) },
      { text: 'Infinite Solution', go: () => this.answer(right === 'infinite', g, menu, all) },
    ], g)
    this.ui = menu
  }
  private askPoly(k: Real[], g: CoefUi) {
    if (R.isZero(k[0])) throw new CalcError('Math ERROR')
    const q = quadratic(k[0], k[1], k[2])
    const all = () => polySolutions(this, k)
    const roots = this.set.eqComplex ? q.roots : q.roots.filter((v) => v.k === 'r')
    const solution = (n: number, menu: Ui) => () => {
      this.ui = this.answerForm([`${POLY[2]}=0`], n === 1 ? ['x'] : ['x₁', 'x₂'], menu, (v, form) => {
        const same = (a: number, b: number) => compare(v[0], '=', roots[a]) && (n === 1 || compare(v[1], '=', roots[b]))
        this.answer(roots.length === n && (same(0, 1) || (n === 2 && same(1, 0))), g, form, all)
      })
    }
    const extreme = (kind: 'Max' | 'Min') => () => {
      this.ui = this.answerForm([`${kind} of y=${POLY[2]}`], ['x', 'y'], menu, (v, form) => this.answer(q.kind.startsWith(kind) && compare(v[0], '=', q.x) && compare(v[1], '=', q.y), g, form, all))
    }
    const menu: MenuUi = this.question([
      { text: 'Solution', more: true, go: () => {
        const count: MenuUi = this.question([
          { text: '1 Solution', go: () => solution(1, count)() }, { text: '2 Solutions', go: () => solution(2, count)() },
          ...(this.set.eqComplex ? [] : [{ text: 'No Real Roots', go: () => this.answer(!roots.length, g, count, all) }]),
        ], menu)
        this.ui = count
      } },
      { text: 'Max', go: extreme('Max') }, { text: 'Min', go: extreme('Min') },
    ], g)
    this.ui = menu
  }

  // -------------------------------------------------------------- Matrix and Vector

  /** The four memories with their sizes. */
  private cellNames(): MenuSpec {
    const mat = this.app === 'Matrix'
    return { rows: one([...'ABCD'].map((n) => {
      const name = (mat ? 'Mat' : 'Vct') + n
      const have = mat ? this.mats[name]?.v : this.vcts[name]?.v
      const size = !have ? this.t('None') : mat ? `${have.length}×${(have[0] as Real[]).length}` : String(have.length)
      return { text: name, value: () => `:${size}`, more: false, go: () => {
        if (have) return this.list([[{ text: 'Edit', go: () => (this.ui = this.cells(name)) }], [{ text: 'Define New', go: () => this.sizeForm(name) }]])
        this.sizeForm(name)
      } }
    })) }
  }
  private sizeForm(name: string) {
    const mat = this.app === 'Matrix'
    const size = [2, 2]
    const { ui } = this
    const field = (label: string, i: number, from: number, to: number, unit: (n: number) => string) => ({ label, get: (): Row => [`'${size[i]}`], more: () => this.openMenu({
      at: size[i] - from, rows: one(Array.from({ length: to - from + 1 }, (_, k) => ({ text: unit(from + k), go: () => (size[i] = from + k) }))),
    }) })
    this.ui = new FormUi(this, {
      title: [mat ? 'Matrix Size?' : 'Vector Dimension?'], button: 'Confirm', ac: () => (this.ui = ui), back: () => (this.ui = ui), pad: 12,
      fields: mat ? [field('Rows', 0, 1, 4, (n) => (n > 1 ? `${n} Rows` : '1 Row')), field('Columns', 1, 1, 4, (n) => (n > 1 ? `${n} Columns` : '1 Column'))] : [field('Dimensions', 0, 2, 3, (n) => `${n} Dimensions`)],
      done: () => {
        if (mat) this.mats[name] = newMatrix(size[0], size[1])
        else this.vcts[name] = newVector(size[0])
        this.ui = this.cells(name)
      },
    })
  }
  private cells(name: string): GridUi {
    const back = () => (this.ui = this.board ?? new CalcUi(this))
    return cellGrid(this, name, { ac: back, back, solve: back })
  }
  showCells(v: Mat | Vct) {
    const { ui } = this
    if (v.k === 'm') this.mats.MatAns = v
    else this.vcts.VctAns = v
    this.board = ui instanceof CalcUi ? ui : undefined
    const back = () => {
      this.ui = ui
      if (ui instanceof CalcUi) ui.edit('end')
    }
    this.ui = cellGrid(this, v.k === 'm' ? 'MatAns' : 'VctAns', { ac: () => (this.ui = new CalcUi(this)), back, solve: back })
  }

  // -------------------------------------------------------------- status line

  protected status(): string[] {
    const { set, ui, app } = this
    const out: string[] = this.mod ? ['S'] : []
    const check = set.verify && CAN_VERIFY.has(app) ? ['✓'] : []
    const top = this.menu ?? ui
    if (top instanceof MenuUi && !top.spec.message) return top.spec.fixed ? [...out, ...check] : out
    if (this.menu || ui instanceof HomeUi || app === 'Base-N') return out
    if (this.mathIn) out.push('Math')
    out.push({ Deg: 'D', Rad: 'R', Gra: 'G' }[set.angle])
    if (set.digits.mode !== 'Norm') out.push(set.digits.mode === 'Fix' ? 'FIX' : 'SCI')
    if (set.engSym) out.push('E')
    if (app === 'Complex') out.push(...(set.complex === 'a+bi' ? ['i'] : ['∠']))
    return [...out, ...check]
  }
}
const ENG_NAMES: Record<string, string> = { m: 'Milli', μ: 'Micro', n: 'Nano', p: 'Pico', f: 'Femto', k: 'Kilo', M: 'Mega', G: 'Giga', T: 'Tera', P: 'Peta', E: 'Exa' }
