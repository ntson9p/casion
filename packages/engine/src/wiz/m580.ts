/** The fx-580VN X. */
import * as R from '../real.ts'
import type { Mat, Vct } from '../values.ts'
import type { Base } from '../eval.ts'
import type { Rel } from '../solve.ts'
import { CONST_CATS, ENG_SYMBOLS, SCI_CONSTANTS, UNIT_CATS, UNIT_LIST } from '../science.ts'
import type { Digits } from '../display.ts'
import type { KeyId, Row, VarName } from '../tokens.ts'
import { CalcUi, type Shown } from './calc.ts'
import { WIZ_VARS, Wiz, type WizOptions } from './machine.ts'
import { FormUi, GridUi, MenuUi, SolutionsUi, TextUi, paged, type Item, type MenuSpec } from './ui.ts'
import { DIST, DistListUi, POLY_SHORT, REGRESSIONS, cellGrid, distDefaults, distForm, ineqEditor, newMatrix, newVector, polyEditor, rangeFields, ratioEditor, regText, regressionRows, showValues, simulEditor, statGrid, tableDefaults, tableGrid, tableRows, variableRows, type DistValues, type TableData } from './apps.ts'
import { WIZ_DEFAULTS, type App, type Io, type Ui, type WizScreen, type WizSettings } from './types.ts'
import { Line } from './calc.ts'

type Triple = [string, string?, string?]
/** What each key does alone, after SHIFT, and after ALPHA. T: token, L: template. */
export const KEYS_580: Partial<Record<KeyId, Triple>> = {
  UP: ['up', 'up', 'up'], DOWN: ['down', 'down', 'down'], LEFT: ['left', 'jump<', 'left'], RIGHT: ['right', 'jump>', 'right'],
  MENU: ['menu', 'setup', 'menu'],
  OPTN: ['optn', 'optn', 'optn'], CALC: ['calc', 'solve', 'T:='], INT: ['L:int', 'L:ddx', 'T::'], X: ['T:vx', 'L:sum', 'L:prod'],
  FRAC: ['L:frac', 'L:mixed', 'T:÷R'], SQRT: ['L:sqrt', 'L:cbrt', 'L:rec'], SQ: ['T:²', 'T:³'], POW: ['L:pow', 'L:root'], LOGAB: ['L:logb', 'L:exp10'], LN: ['T:ln(', 'L:exp'],
  NEG: ['T:neg', 'T:log(', 'T:vA'], DMS: ['T:dms', 'fact', 'T:vB'], INV: ['T:inv', 'T:!', 'T:vC'], SIN: ['T:sin(', 'T:asin(', 'T:vD'], COS: ['T:cos(', 'T:acos(', 'T:vE'], TAN: ['T:tan(', 'T:atan(', 'T:vF'],
  STO: ['sto', 'recall'], ENG: ['eng', 'eng<'], '(': ['T:(', 'L:abs', 'T:vx'], ')': ['T:)', 'T:,', 'T:vy'], SD: ['sd', 'mixed', 'T:vz'], 'M+': ['m+', 'm-', 'T:vM'],
  '7': ['T:7', 'const'], '8': ['T:8', 'conv'], '9': ['T:9', 'reset'], DEL: ['del', 'ins', 'undo'], AC: ['ac', 'off'],
  '4': ['T:4'], '5': ['T:5'], '6': ['T:6'], '*': ['T:*', 'T:P', 'T:GCD('], '/': ['T:/', 'T:C', 'T:LCM('],
  '1': ['T:1'], '2': ['T:2'], '3': ['T:3'], '+': ['T:+', 'T:Pol(', 'T:Int('], '-': ['T:-', 'T:Rec(', 'T:Intg('],
  '0': ['T:0', 'T:Rnd('], '.': ['T:.', 'T:Ran#', 'T:RanInt#('], EXP: ['T:E', 'T:π', 'T:e'], ANS: ['T:Ans', 'T:%', 'T:PreAns'], '=': ['=', 's='],
}
/** Keys that name a variable after STO and in the RECALL list, and letters in menus. */
export const VAR_KEYS_580: Partial<Record<KeyId, VarName>> = { NEG: 'A', DMS: 'B', INV: 'C', SIN: 'D', COS: 'E', TAN: 'F', 'M+': 'M', X: 'x', '(': 'x', ')': 'y', SD: 'z' }
const HEX_KEYS: Partial<Record<KeyId, string>> = { NEG: 'hA', DMS: 'hB', INV: 'hC', SIN: 'hD', COS: 'hE', TAN: 'hF' }
const BASE_KEYS: Partial<Record<KeyId, Base>> = { SQ: 'DEC', POW: 'HEX', LOGAB: 'BIN', LN: 'OCT' }
const BASE_LABEL: Record<Base, string> = { DEC: '[Dec]', HEX: '[Hex]', BIN: '[Bin]', OCT: '[Oct]' }

export const APPS_580: { app: App; key: string; name: string }[] = [
  { app: 'Calculate', key: '1', name: 'Calculate' }, { app: 'Complex', key: '2', name: 'Complex' }, { app: 'Base-N', key: '3', name: 'Base-N' }, { app: 'Matrix', key: '4', name: 'Matrix' },
  { app: 'Vector', key: '5', name: 'Vector' }, { app: 'Statistics', key: '6', name: 'Statistics' }, { app: 'Distribution', key: '7', name: 'Distribution' }, { app: 'Table', key: '8', name: 'Table' },
  { app: 'Equation', key: '9', name: 'Equation/Func' }, { app: 'Inequality', key: 'A', name: 'Inequality' }, { app: 'Verify', key: 'B', name: 'Verify' }, { app: 'Ratio', key: 'C', name: 'Ratio' },
]

const CONSTS = Object.fromEntries(SCI_CONSTANTS.map((c) => [c.id, c.v2014]))
/** Put a list into lines of n items. */
const lines = <T>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))

export class Fx580 extends Wiz {
  readonly model = 'fx-580VN X' as const
  readonly numbered = true
  readonly consts = CONSTS
  readonly lists = [[['OPTN'], 'optn'], [['SHIFT', '7'], 'const'], [['SHIFT', '8'], 'conv']] as const satisfies [KeyId[], string][]
  /** The key pressed last, to tell letters apart in menus. */
  private key?: KeyId
  dist: DistValues = distDefaults()
  tab: TableData = tableDefaults()

  constructor(opt: WizOptions = {}) {
    super(R.D15, opt)
    this.within(() => (this.dist = distDefaults()))
    this.within(() => (this.tab = tableDefaults()))
  }

  baseLabel(b: Base) {
    return BASE_LABEL[b]
  }
  footer(): string[] | undefined {
    if (this.app === 'Statistics') return ['Statistics', regText(this.stat?.type ?? '1-VAR')]
    return this.app === 'Matrix' || this.app === 'Vector' || this.app === 'Verify' ? [this.t(this.app)] : undefined
  }
  get keepsHistory() {
    return ['Calculate', 'Complex', 'Base-N', 'Verify'].includes(this.app)
  }
  get canCalc() {
    return this.app === 'Calculate' || this.app === 'Complex'
  }
  verifying() {
    return this.app === 'Verify'
  }
  resetForm(_s: Shown) {
    return false
  }

  // -------------------------------------------------------------- keys

  action(key: KeyId): string | undefined {
    const { mod } = this
    this.key = key
    if (key === 'SHIFT' || key === 'ALPHA') {
      const k = key === 'SHIFT' ? 'S' : 'A'
      this.mod = mod === k ? '' : k
      return undefined
    }
    this.mod = ''
    if (mod === 'STO') {
      const name = VAR_KEYS_580[key]
      if (name) this.ui.store?.(name)
      return key === 'MENU' ? 'menu' : undefined
    }
    const keys = KEYS_580[key]
    if (!keys) return undefined
    let a = mod === 'S' ? keys[1] : mod === 'A' ? keys[2] : keys[0]
    if (key === 'ENG' && this.app === 'Complex' && !this.menu && mod !== 'A') a = mod ? 'T:∠' : 'T:i'
    if (this.app === 'Base-N' && !mod && !this.menu) {
      const hex = HEX_KEYS[key]
      const after = this.ui instanceof CalcUi && this.afterHexPrefix(this.ui.ed.row, this.ui.ed.cur.pos)
      if (BASE_KEYS[key]) a = `base:${BASE_KEYS[key]}`
      else if (hex && (this.base === 'HEX' || after)) a = `T:${hex}`
      else if (hex && key !== 'NEG') a = undefined
    }
    return a
  }
  /** Letters may follow the prefix h in any number base. */
  private afterHexPrefix(row: Row, pos: number): boolean {
    let i = pos - 1
    while (i >= 0 && typeof row[i] === 'string' && /^(\d|h[A-F])$/.test(row[i] as string)) i--
    return row[i] === 'base-h'
  }
  override letterKey(l: string): KeyId {
    return (Object.keys(VAR_KEYS_580) as KeyId[]).find((k) => VAR_KEYS_580[k] === l) ?? (l as KeyId)
  }
  keysToApp(app: App): KeyId[] {
    return ['MENU', this.letterKey(APPS_580.find((a) => a.app === app)!.key)]
  }
  override menuKey(a: string): string | undefined {
    const d = /^T:(\d)$/.exec(a)
    if (d) return d[1]
    const v = this.key && VAR_KEYS_580[this.key]
    return v
  }

  protected open(a: string): boolean {
    switch (a) {
      case 'menu': this.menu = new MainMenu(this); return true
      case 'setup': this.openSetup(); return true
      case 'reset': this.openReset(); return true
      case 'optn': this.menu = undefined; this.openOptn(); return true
      case 'recall':
        if (this.ui.typing || this.ui instanceof SolutionsUi) this.menu = new RecallUi(this)
        return true
      case 'sto':
        if (this.ui.store && !this.menu) this.mod = 'STO'
        return true
      case 'const':
        if (this.ui.typing && this.app !== 'Base-N') this.openConst()
        return true
      case 'conv':
        if (this.ui.typing && this.app !== 'Base-N') this.openConv()
        return true
    }
    return false
  }
  private put = (id: string) => () => this.ui.act(`T:${id}`)
  private item = (id: string, text: string): Item => ({ text, id: `T:${id}`, go: this.put(id) })
  private sub = (text: string, spec: () => MenuSpec): Item => ({ text, more: true, go: () => this.openMenu(spec()) })

  // -------------------------------------------------------------- settings

  private pick(text: string, get: () => unknown, options: [string, unknown][], set: (v: never) => void, title?: string[]): Item {
    return this.sub(text, () => ({ title, rows: options.map(([t, v]) => [{ text: t, go: () => {
      if (get() === v) return
      set(v as never)
      this.changed()
    } }]) }))
  }
  private openSetup() {
    const s = this.set
    const pick = <K extends keyof WizSettings>(text: string, k: K, options: [string, WizSettings[K]][], title?: string[]) => this.pick(text, () => s[k], options, (v: never) => (s[k] = v), title)
    const digits = (mode: Digits['mode'], from: number, to: number) => this.sub(mode, () => this.ask([mode, '', '', `Select ${from}~${to}`], from, to, (n) => {
      s.digits = { mode, n }
      this.changed()
    }))
    const onOff: [string, boolean][] = [['On', true], ['Off', false]]
    this.openMenu({
      rows: [
        this.pick('Input/Output', () => s.io, (['MathI/MathO', 'MathI/DecimalO', 'LineI/LineO', 'LineI/DecimalO'] as Io[]).map((v) => [v, v]), (v: never) => this.setIo(v)),
        pick('Angle Unit', 'angle', [['Degree', 'Deg'], ['Radian', 'Rad'], ['Gradian', 'Gra']]),
        this.sub('Number Format', () => ({ rows: [[digits('Fix', 0, 9)], [digits('Sci', 0, 9)], [digits('Norm', 1, 2)]] })),
        pick('Engineer Symbol', 'engSym', onOff),
        pick('Fraction Result', 'mixed', [['ab/c', true], ['d/c', false]]),
        pick('Complex', 'complex', [['a+bi', 'a+bi'], ['r∠θ', 'r∠θ']]),
        this.pick('Statistics', () => s.freq, onOff, (v: never) => {
          s.freq = v
          if (this.stat) this.stat.rows = []
          if (this.ui instanceof GridUi && this.app === 'Statistics') this.ui = this.statEditor()
        }, ['Frequency?']),
        pick('Equation/Func', 'eqComplex', onOff, ['Complex Roots?']),
        this.pick('Table', () => s.table, [['f(x)', 'f'], ['f(x),g(x)', 'fg']], (v: never) => {
          s.table = v
          if (this.app === 'Table') this.ui = new TableUi(this)
        }),
        pick('Recurring Dec', 'recurring', onOff),
        pick('Decimal Mark', 'comma', [['Dot', false], ['Comma', true]]),
        pick('Digit Separator', 'separator', onOff),
        pick('Language', 'lang', [['English', 'en'], ['Tiếng Việt', 'vi']]),
        this.sub('Contrast', () => ({ rows: [] })),
      ].map((it) => (it.text === 'Contrast' ? [{ ...it, go: () => (this.menu = new ContrastUi(this, this.opener)) }] : [it])),
    })
  }
  /** Changing the input or output format clears the history and the functions of a table. */
  private setIo(io: Io) {
    this.set.io = io
    this.history = []
    this.last = undefined
    if (this.app === 'Table') {
      this.fns = { f: [], g: [] }
      this.ui = new TableUi(this)
    } else if (this.ui instanceof CalcUi) this.ui = new CalcUi(this)
  }

  private openReset() {
    const ask = (name: string, f: () => void): Item[] => [{ text: name, go: () => (this.menu = new TextUi(['Reset OK?', `  ${name}`, '[=]  :Yes', '[AC] :Cancel'].map((t) => this.t(t)), {
      '=': () => {
        f()
        this.menu = new TextUi(['Reset!', `  ${name}`, '', 'Press [AC] key'].map((t) => this.t(t)), { ac: () => (this.menu = undefined) })
      },
      ac: () => (this.menu = undefined),
    })) }]
    const setup = () => {
      const { lang, contrast } = this.set
      this.set = { ...structuredClone(WIZ_DEFAULTS), lang, contrast }
      this.dist = distDefaults()
      this.tab = tableDefaults()
      this.enter('Calculate')
    }
    const memory = () => {
      this.clearMemory()
      // An editor for a matrix or vector that is gone has nothing left to show, nor an error message that leads back to it.
      if (!(this.ui instanceof CalcUi) && ['Matrix', 'Vector'].includes(this.app)) this.start(this.app)
    }
    this.openMenu({ title: ['Reset?'], rows: [ask('Setup Data', setup), ask('Memory', memory), ask('Initialize All', () => (memory(), setup()))] })
  }

  // -------------------------------------------------------------- constants and conversions

  private openConst() {
    const cat = (text: string) => this.sub(text, () => ({ small: true, show: 8, rows: lines(SCI_CONSTANTS.filter((c) => c.cat === text).map((c) => this.item(c.id, c.s)), 3) }))
    this.openMenu({ rows: CONST_CATS.map((c) => [cat(c)]) })
  }
  private openConv() {
    const cat = (text: string) => this.sub(text, () => ({ small: true, show: 8, rows: lines(UNIT_LIST.filter((u) => u.cat === text).map((u) => this.item(u.id, `${u.from}▸${u.to}`)), 2) }))
    this.openMenu({ rows: UNIT_CATS.map((c) => [cat(c)]) })
  }

  // -------------------------------------------------------------- OPTN

  /** Hyperbolic functions, angle units and engineer symbols, on the last page of every OPTN menu. */
  private common(): Item[][] {
    const { item } = this
    return [
      [this.sub('Hyperbolic Func', () => ({ rows: lines([item('sinh(', 'sinh'), item('cosh(', 'cosh'), item('tanh(', 'tanh'), item('asinh(', 'sinh⁻¹'), item('acosh(', 'cosh⁻¹'), item('atanh(', 'tanh⁻¹')], 2) }))],
      [this.sub('Angle Unit', () => ({ rows: lines([item('deg', '°'), item('rad', 'ʳ'), item('gra', 'ᵍ')], 2) }))],
      [this.sub('Engineer Symbol', () => ({ rows: lines(ENG_SYMBOLS.map((e) => item(`eng:${e}`, e)), 3) }))],
    ]
  }
  private openOptn() {
    const { item, ui } = this
    const calc = ui instanceof CalcUi || (ui instanceof GridUi && ui.spec.corner?.endsWith('Ans=')) || (ui instanceof TableUi)
    const pages = (...p: Item[][][]) => this.openMenu({ rows: paged([...p, this.common()]) })
    switch (this.app) {
      case 'Calculate': case 'Table':
        if (ui.typing) this.openMenu({ rows: this.common() })
        return
      case 'Complex':
        return pages([[item('Arg(', 'Argument')], [item('Conjg(', 'Conjugate')], [item('ReP(', 'Real Part')], [item('ImP(', 'Imaginary Part')]], [[item('▸r∠θ', '▸r∠θ')], [item('▸a+bi', '▸a+bi')]])
      case 'Base-N':
        return this.openMenu({ rows: paged([lines([item('Neg(', 'Neg'), item('Not(', 'Not'), item('and', 'and'), item('or', 'or'), item('xor', 'xor'), item('xnor', 'xnor')], 2), lines([item('base-d', 'd'), item('base-h', 'h'), item('base-b', 'b'), item('base-o', 'o')], 2)]) })
      case 'Verify':
        return pages(lines([['=', '='], ['≠', '≠'], ['>', '>'], ['<', '<'], ['≥', '≥'], ['≤', '≤']].map(([id, t]) => item(id, t)), 2))
      case 'Matrix': case 'Vector': {
        const [k, word] = this.app === 'Matrix' ? ['Mat', 'Matrix'] : ['Vct', 'Vector']
        const define: Item[] = [this.sub(`Define ${word}`, () => this.which(`Define ${word}`, (name) => this.define(name)))]
        const edit: Item[] = [this.sub(`Edit ${word}`, () => this.which(`Edit ${word}`, (name) => {
          if (k === 'Mat' ? this.mats[name] : this.vcts[name]) this.ui = this.cells(name)
        }))]
        if (!calc) return pages([define, edit, [{ text: `${word} Calc`, go: () => (this.ui = new CalcUi(this)) }]])
        const names = lines([...'ABCD'].map((v) => item(k + v, k + v)), 2)
        return pages([define, edit, ...names], k === 'Mat'
          ? [[item('MatAns', 'MatAns')], [item('Det(', 'Determinant')], [item('Trn(', 'Transposition')], [item('Identity(', 'Identity')]]
          : [[item('VctAns', 'VctAns')], [item('•', 'Dot Product')], [item('Angle(', 'Angle')], [item('UnitV(', 'Unit Vector')]])
      }
      case 'Statistics': return this.openStat(pages)
      case 'Distribution': {
        const g = ui instanceof DistListUi ? ui.grid : undefined
        return pages([[{ ...this.sub('Select Type', () => this.distTypes()) }], ...(g ? [[this.sub('Editor', () => this.rowEditing(g))]] : [])])
      }
      case 'Equation':
        return pages(this.eqnTypes().rows)
      case 'Inequality': return pages([[this.sub('Polynomial', () => this.degrees())]])
      case 'Ratio': return pages([[this.sub('Select Type', () => this.ratioTypes(0))]])
    }
  }
  private rowEditing(g: GridUi): MenuSpec {
    return { rows: [[{ text: 'Insert Row', go: () => g.insertRow() }], [{ text: 'Delete All', go: () => g.clearAll() }]] }
  }

  // -------------------------------------------------------------- apps

  protected start(app: App) {
    this.ui = new CalcUi(this)
    switch (app) {
      case 'Statistics':
        this.stat = { type: '1-VAR', rows: [] }
        this.ui = this.statEditor()
        this.openMenu(this.statTypes())
        break
      case 'Matrix': this.openMenu(this.which('Define Matrix', (n) => this.define(n))); break
      case 'Vector': this.openMenu(this.which('Define Vector', (n) => this.define(n))); break
      case 'Distribution':
        this.ui = new TextUi([], {})
        this.openMenu({ ...this.distTypes(), fixed: true })
        break
      case 'Equation':
        this.ui = new TextUi([], {})
        this.openMenu(this.eqnTypes(true))
        break
      case 'Inequality':
        this.ui = new TextUi([], {})
        this.openMenu(this.degrees(true))
        break
      case 'Ratio':
        this.ui = new TextUi([], {})
        this.openMenu({ ...this.ratioTypes(1), fixed: true })
        break
      case 'Table': this.ui = new TableUi(this); break
    }
  }
  protected override leave(next: App) {
    super.leave(next)
    this.fns = { f: [], g: [] }
    this.tab = tableDefaults()
  }

  /** A question answered with one digit. With `more`, the answer leads to another question. */
  private ask(title: string[], from: number, to: number, go: (n: number) => void, opt: { more?: boolean; fixed?: boolean } = {}): MenuSpec {
    return { title, show: 1, fixed: opt.fixed, rows: [Array.from({ length: to - from + 1 }, (_, i) => ({ text: '', key: String(from + i), more: opt.more, go: () => go(from + i) }))] }
  }

  // Statistics

  private statEditor(): GridUi {
    return statGrid(this, { ac: () => (this.ui = new CalcUi(this)) })
  }
  private statTypes(): MenuSpec {
    return {
      rows: [{ type: '1-VAR' as const, text: '1-Variable' }, ...REGRESSIONS].map(({ type, text }) => [{ text, go: () => {
        const keep = this.stat && (this.stat.type === '1-VAR') === (type === '1-VAR')
        this.stat = { type, rows: keep ? this.stat!.rows : [] }
        this.ui = this.statEditor()
      } }]),
    }
  }
  private openStat(pages: (...p: Item[][][]) => void) {
    const { item, ui } = this
    const s = this.stat!
    const one = s.type === '1-VAR'
    const back = () => (this.ui = ui)
    const show = (f: () => void): (() => void) => () => this.attempt(f, { back, clear: back })
    const type = this.sub('Select Type', () => this.statTypes())
    const vars: Item = { text: one ? '1-Variable Calc' : '2-Variable Calc', go: show(() => showValues(this, undefined, variableRows(this), back)) }
    const reg: Item = { text: 'Regression Calc', go: show(() => showValues(this, regText(s.type), regressionRows(this), back)) }
    if (ui instanceof GridUi) {
      const calc: Item = { text: 'Statistics Calc', go: () => (this.ui = new CalcUi(this)) }
      const edit = this.sub('Editor', () => this.rowEditing(ui))
      return pages(one ? [[type], [edit], [vars], [calc]] : [[type], [edit], [vars], [reg]], ...(one ? [] : [[[calc]]]))
    }
    const list = (text: string, ids: string[]) => this.sub(text, () => ({ rows: lines(ids.map((id) => item(['P(', 'Q(', 'R(', '▸t', 'x̂', 'x̂1', 'x̂2', 'ŷ'].includes(id) ? id : `s:${id}`, id.replace('x̂1', 'x̂₁').replace('x̂2', 'x̂₂'))), 2) }))
    const data: Item = { text: 'Data', go: () => (this.ui = this.statEditor()) }
    if (one) {
      return pages([[type], [vars], [data]], [
        [list('Summation', ['Σx', 'Σx²'])], [list('Variable', ['x̄', 'σ²x', 'σx', 's²x', 'sx', 'n'])], [list('Min/Max', ['min(x)', 'Q₁', 'Med', 'Q₃', 'max(x)'])], [list('Norm Dist', ['P(', 'Q(', 'R(', '▸t'])],
      ])
    }
    return pages([[type], [vars], [reg], [data]], [
      [list('Summation', ['Σx', 'Σx²', 'Σy', 'Σy²', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴'])], [list('Variable', ['x̄', 'σ²x', 'σx', 's²x', 'sx', 'n', 'ȳ', 'σ²y', 'σy', 's²y', 'sy'])],
      [list('Min/Max', ['min(x)', 'max(x)', 'min(y)', 'max(y)'])], [list('Regression', s.type === '_+CX²' ? ['a', 'b', 'c', 'x̂1', 'x̂2', 'ŷ'] : ['a', 'b', 'r', 'x̂', 'ŷ'])],
    ])
  }

  // Matrix and Vector

  private which(title: string, go: (name: string) => void): MenuSpec {
    const k = title.endsWith('Matrix') ? 'Mat' : 'Vct'
    return { title: [title], rows: lines([...'ABCD'].map((v) => ({ text: k + v, more: title.startsWith('Define'), go: () => go(k + v) })), 2) }
  }
  private define(name: string) {
    const open = () => (this.ui = this.cells(name))
    if (name.startsWith('Vct')) return this.openMenu(this.ask([name, 'Dimension?', '', 'Select 2~3'], 2, 3, (d) => (this.vcts[name] = newVector(d), open())))
    this.openMenu(this.ask([name, 'Number of Rows?', '', 'Select 1~4'], 1, 4, (r) => this.openMenu(
      this.ask([name, 'Number of', '     Columns?', 'Select 1~4'], 1, 4, (c) => (this.mats[name] = newMatrix(r, c), open())),
    ), { more: true }))
  }
  private cells(name: string): GridUi {
    return cellGrid(this, name, { ac: () => (this.ui = new CalcUi(this)) })
  }
  showCells(v: Mat | Vct) {
    if (v.k === 'm') this.mats.MatAns = v
    else this.vcts.VctAns = v
    this.ui = this.cells(v.k === 'm' ? 'MatAns' : 'VctAns')
  }

  // Distribution

  private distTypes(): MenuSpec {
    const order: Record<string, string[]> = { npd: ['x', 'σ', 'μ'], ncd: ['Lower', 'Upper', 'σ', 'μ'], inv: ['Area', 'σ', 'μ'] }
    return {
      rows: ['npd', 'ncd', 'inv', 'bpd', 'bcd', 'ppd', 'pcd'].map((id) => {
        const d = DIST[id]
        const form = () => {
          this.dist = distDefaults()
          this.ui = distForm(this, d, this.dist, order[id] ?? d.vars, () => (this.dist = distDefaults(), form()))
        }
        if (!d.list) return [{ text: d.name, go: form }]
        return [this.sub(d.name, () => ({ rows: [[{ text: 'List', go: () => {
          this.dist = distDefaults()
          this.ui = new DistListUi(this, d, this.dist, [], () => {})
        } }], [{ text: 'Variable', go: form }]] }))]
      }),
    }
  }

  // Equation, Inequality, Ratio

  private eqnTypes(fixed = false): MenuSpec {
    return {
      fixed,
      rows: [
        [this.sub('Simul Equation', () => this.ask(['Simul Equation', 'Number of', '    Unknowns?', 'Select 2~4'], 2, 4, (n) => (this.ui = simulEditor(this, n)), { fixed }))],
        [this.sub('Polynomial', () => this.ask(['Polynomial', 'Degree?', '', 'Select 2~4'], 2, 4, (n) => (this.ui = polyEditor(this, n)), { fixed }))],
      ],
    }
  }
  private degrees(fixed = false): MenuSpec {
    return this.ask(['Polynomial', 'Degree?', '', 'Select 2~4'], 2, 4, (n) => this.openMenu({
      fixed, rows: (['>', '<', '≥', '≤'] as Rel[]).map((r) => [{ text: `${POLY_SHORT[n]}${r}0`, go: () => (this.ui = ineqEditor(this, n, r)) }]),
    }), { more: true, fixed })
  }
  private ratioTypes(init: number): MenuSpec {
    return { rows: [[{ text: 'A:B=X:D', go: () => (this.ui = ratioEditor(this, 1, init)) }], [{ text: 'A:B=C:X', go: () => (this.ui = ratioEditor(this, 2, init)) }]] }
  }

  // -------------------------------------------------------------- status line

  protected status(): string[] {
    const { set, mod } = this
    const out: string[] = []
    const add = (c: unknown, s: string) => c && out.push(s)
    add(mod === 'S', 'S')
    add(mod === 'A', 'A')
    if (this.menu) return out
    const m = this.vars.M
    add(m.k !== 'r' || !R.isZero(m), 'M')
    add(mod === 'STO', 'STO')
    if (this.app === 'Base-N') return out
    add(this.mathIn, 'Math')
    out.push({ Deg: 'D', Rad: 'R', Gra: 'G' }[set.angle])
    add(set.digits.mode === 'Fix', 'FIX')
    add(set.digits.mode === 'Sci', 'SCI')
    add(set.engSym, 'E')
    if (this.app === 'Complex') out.push(set.complex === 'a+bi' ? 'i' : '∠')
    return out
  }

}

/** The main menu: pictures, picked with the cursor or by number. */
class MainMenu implements Ui {
  m: Fx580
  i: number
  constructor(m: Fx580) {
    this.m = m
    this.i = APPS_580.findIndex((a) => a.app === m.app)
  }
  act(a: string) {
    const { m } = this
    const n = APPS_580.length
    const key = m.menuKey(a)
    const hit = key ? APPS_580.findIndex((x) => x.key === key) : -1
    if (hit >= 0) return m.enter(APPS_580[hit].app)
    if (a === 'left') this.i = (this.i - 1 + n) % n
    else if (a === 'right') this.i = (this.i + 1) % n
    else if (a === 'up') this.i = (this.i - 4 + n) % n
    else if (a === 'down') this.i = (this.i + 4) % n
    else if (a === '=') m.enter(APPS_580[this.i].app)
  }
  screen(): WizScreen {
    const page = Math.floor(this.i / 8)
    const { key, name } = APPS_580[this.i]
    return {
      k: 'icons', cols: 4, cur: this.i - page * 8, icons: APPS_580.slice(page * 8, page * 8 + 8).map((a) => ({ ...a, name: this.m.t(a.name) })),
      foot: `${key}:${this.m.t(name)}`, scroll: { at: page, show: 1, of: 2 },
    }
  }
}

/** Values of all variables; a variable's key puts it into the calculation. */
class RecallUi implements Ui {
  m: Fx580
  constructor(m: Fx580) {
    this.m = m
  }
  act(a: string) {
    const { m } = this
    if (a === 'ac' || a === 'left') m.menu = undefined
    const v = m.menuKey(a)
    if (!v || /\d/.test(v)) return
    m.menu = undefined
    m.ui.act(`T:v${v}`)
  }
  screen(): WizScreen {
    return { k: 'values', cols: 2, rows: WIZ_VARS.map((v) => ({ label: v, value: this.m.plainRow(this.m.vars[v]) })) }
  }
}

class ContrastUi implements Ui {
  m: Fx580
  private parent?: MenuUi
  constructor(m: Fx580, parent?: MenuUi) {
    this.m = m
    this.parent = parent
  }
  act(a: string) {
    const { set } = this.m
    if (a === 'left') set.contrast = Math.max(1, set.contrast - 1)
    else if (a === 'right') set.contrast = Math.min(9, set.contrast + 1)
    else if (a === 'ac') this.m.menu = undefined
    else if (a === 'up' && this.parent) this.m.menu = this.parent
  }
  screen(): WizScreen {
    return { k: 'text', lines: [this.m.t('Contrast'), '', this.m.t('Light       Dark'), '[◀]          [▶]'] }
  }
}

/** Functions of the table, its range, and the table. */
export class TableUi implements Ui {
  m: Fx580
  eds: { f: Line; g: Line }
  i: 'f' | 'g' = 'f'
  typing = true
  constructor(m: Fx580) {
    this.m = m
    this.eds = { f: new Line(m.mathIn), g: new Line(m.mathIn) }
    this.eds.f.load(m.fns.f)
    this.eds.g.load(m.fns.g)
  }
  get ed() {
    return this.eds[this.i]
  }
  private home = () => {
    this.i = 'f'
    this.eds.f.end()
    this.eds.g.end()
    this.m.ui = this
  }
  act(a: string) {
    const { m, ed } = this
    if (a === 'ac') {
      if (ed.empty && this.i === 'g') this.i = 'f'
      else ed.clear()
      return
    }
    if (a === 'up' || a === 'down') return void ((a === 'up' ? ed.up() : ed.down()) || (a === 'up' ? ed.home() : ed.end()))
    if (a !== '=' && a !== 's=') return void ed.key(a)
    if (ed.empty && this.i === 'f') return
    m.attempt(() => {
      const f = m.fnAst(this.eds.f.root)
      const g = m.set.table === 'fg' && this.i === 'g' ? m.fnAst(this.eds.g.root) : undefined
      if (this.i === 'f' && m.set.table === 'fg') {
        this.i = 'g'
        return
      }
      m.fns = { f: this.eds.f.root, g: this.eds.g.root }
      const cols: ('f' | 'g')[] = g ? ['f', 'g'] : ['f']
      const max = m.set.table === 'fg' ? 30 : 45
      m.ui = new FormUi(m, {
        title: ['Table Range'], fields: rangeFields(m.tab), indent: true, ac: this.home,
        done: () => {
          const xs = tableRows(m.tab, max)
          const grid = tableGrid(m, m.tab, { f, g }, { ac: this.home, max, cols })
          m.tab.rows = []
          xs.forEach((x, r) => grid.spec.put!(r, 0, x))
          m.ui = grid
        },
      })
    }, { ed, back: () => (m.ui = this), clear: () => {
      ed.clear()
      m.ui = this
    } })
  }
  screen(): WizScreen {
    const ed = this.eds[this.i]
    return { k: 'calc', title: `${this.i}(𝑥)=`, math: this.m.mathIn, expr: ed.root, cursor: ed.cur, shape: ed.shape }
  }
}
