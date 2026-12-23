/** What each tool does on the fx-580VN X and fx-880BTG: through their apps and menus, with the keys a person would press. */
import { MenuUi, POLY, REGRESSIONS_X, ValuesUi, VARS_880, keyMap, readScreen, type App, type Fx580, type Fx880, type KeyId, type ModelId, type Solution, type StatType, type VarName } from '@casion/engine'
import { Drive as AnyDrive, ToolError, type Num } from './drive.ts'
import { ANGLE_NAME, FORMULA, NOTE, done, named, type Angle, type BaseName, type Bases, type Calculate, type Calculated, type Check, type DistKind, type DistParam, type Distribution, type Entry, type Equation, type Estimate, type Fourth, type InBases, type Inequality, type Letter, type Linear, type Matrices, type Named, type Point, type Polynomial, type Probability, type Proportion, type Range, type Regression, type Roots, type Rows, type Solutions, type Solved, type Statistics, type Summary, type System, type Table, type Variables, type Vectors, type Verdict } from './args.ts'

export type NewModel = Exclude<ModelId, '570'>
const ANGLE: Record<Angle, string> = { degrees: 'Degree', radians: 'Radian', gradians: 'Gradian' }
const varName = (k: Letter) => (/[XYZ]/.test(k) ? k.toLowerCase() : k) as VarName
const LETTER = (label: string) => ({ '𝑥': 'X', '𝑦': 'Y', '𝑧': 'Z' })[label] ?? label

class Drive extends AnyDrive<Fx580 | Fx880> {
  /** The fx-580VN X answers menus with number keys and has OPTN; the fx-880BTG has a cursor and TOOLS. */
  get old() {
    return this.model === '580'
  }
  app(app: App): this {
    return this.press(this.m.keysToApp(app))
  }
  /** Choose from the menu that is open, and from those it leads to. */
  pick(...path: string[]): this {
    for (const text of path) {
      const menu = this.m.menu ?? this.m.ui
      const keys = menu instanceof MenuUi ? menu.keysTo((it) => it.text === text) : undefined
      if (!keys) throw new Error(`no "${text}" in this menu`)
      this.press(keys)
    }
    return this
  }
  /** Change a setting; the menus of the fx-880BTG stay open until AC. */
  setup(...path: string[]): this {
    return this.old ? this.keys('SHIFT MENU').pick(...path) : this.keys('SETTINGS').pick('Calc Settings', ...path).keys('AC')
  }
  angle(a: Angle | undefined): this {
    return a && ANGLE_NAME[this.m.set.angle] !== a ? this.setup('Angle Unit', ANGLE[a]) : this
  }
  row(list: readonly Entry[]): this {
    for (const v of list) this.text(v, true).go()
    return this
  }
  /** Fill in a form and carry it out. */
  form(list: readonly Entry[]): this {
    return this.row(list).go()
  }
  /** Give variables their values, on an empty calculation screen. */
  variables(vars: Variables | undefined): this {
    const list = Object.entries(vars ?? {}) as [Letter, Entry][]
    if (!list.length) return this
    if (this.old) {
      for (const [k, v] of list) this.text(v).go('STO').go((this.m as Fx580).letterKey(varName(k))).keys('AC')
      return this
    }
    if (list.some(([k]) => k === 'M')) throw new ToolError('The fx-880BTG has the variables A B C D E F x y z, but no M.')
    this.keys('VAR')
    let at = 0
    for (const [k, v] of list) {
      const to = VARS_880.indexOf(varName(k) as (typeof VARS_880)[number])
      const by = to - at
      const many = (key: KeyId, n: number) => Array<KeyId>(Math.max(0, n)).fill(key)
      // Two columns; ◀ and ▶ run on from one line to the next.
      const down = Math.trunc(by / 2)
      this.press([...many('DOWN', down), ...many('UP', -down), ...many('RIGHT', by % 2), ...many('LEFT', -(by % 2))])
      this.text(v, true).go()
      at = to
    }
    return this.keys('AC')
  }
  solutions(): Solution[] {
    const list = this.m.solutions()
    if (!list) throw new ToolError(this.screen().lines.join(' '))
    return list
  }
}
const digits = (s: string) => s.replace(/[₁₂₃₄]/g, (c) => String('₁₂₃₄'.indexOf(c) + 1))
const nameOf = (s: Solution) => digits(s.label.replace(/=$/, ''))

export function calculate(a: Calculate, model: NewModel): Calculated {
  const d = new Drive(model, a.calculator_id)
  // Opening the app again also closes whatever the calculator was showing.
  if (a.calculator_id || a.complex) d.app(a.complex ? 'Complex' : 'Calculate')
  d.angle(a.angle)
  const fixed = a.decimal_places !== undefined ? (['Fix', a.decimal_places] as const) : a.significant_digits !== undefined ? (['Sci', a.significant_digits] as const) : undefined
  if (fixed) {
    if (d.old) d.setup('Number Format', fixed[0]).keys(String(fixed[1] % 10))
    else d.setup('Number Format', fixed[0], `${fixed[0]} ${fixed[1]}`)
  }
  d.variables(a.variables)
  // SHIFT and the key that calculates goes straight to the decimal.
  d.text(a.expression).go(fixed ? `SHIFT ${d.exe}` : d.exe)
  const s = d.screen()
  if (s.result === undefined) throw new ToolError(`This is not a calculation: ${s.lines.join(' ')}`)
  const forms = [...new Set(d.m.forms().map((v) => d.view(v)))]
  const v = d.m.ans
  return done(d, {
    entered: s.lines[0], result: s.result, ...(forms.length > 1 ? { forms } : {}),
    decimal: v.k === 'r' || v.k === 'c' ? d.num(v).decimal : '', angle_unit: ANGLE_NAME[d.m.set.angle],
  })
}

export function verify(a: Check, model: NewModel): Verdict {
  const d = new Drive(model).angle(a.angle).variables(a.variables)
  if (d.old) d.app('Verify')
  else d.keys('TOOLS').pick('Verify ON')
  d.text(a.statement).go()
  const s = d.screen()
  return done(d, { statement: s.lines[0], result: s.result === 'True' })
}

export function solveEquation(a: Equation, model: NewModel): Solved {
  const target = a.variable ?? 'X'
  const others = Object.fromEntries(Object.entries(a.variables ?? {}).filter(([k]) => k !== target)) as Variables
  const start = a.start ?? a.variables?.[target]
  const d = new Drive(model).angle(a.angle)
  const check = (names: Letter[]) => {
    if (!names.includes(target)) throw new ToolError(`${target} does not occur in the equation. Set "variable" to one of ${names.join(', ')}.`)
    const missing = names.filter((n) => n !== target && others[n] === undefined)
    if (missing.length) throw new ToolError(`Give a value for ${missing.join(', ')} in "variables".`)
  }
  let more: () => void
  if (d.old) {
    d.text(a.equation).go('SHIFT CALC')
    // Every variable is asked for in turn; "=" on one that is not being changed solves for it.
    const ask = d.m.ui as unknown as { names: VarName[]; i: number }
    const names = ask.names.map((n) => n.toUpperCase() as Letter)
    check(names)
    for (const [i, n] of names.entries()) {
      const v = n === target ? start : others[n]
      if (v !== undefined) d.text(v, true).go()
      else if (i < names.length - 1) d.keys('DOWN')
    }
    const up = ask.i - names.indexOf(target)
    d.press([...Array<KeyId>(up).fill('UP'), '=']).go('')
    more = () => d.go()
  } else {
    d.variables(others).app('Equation').pick('Solver').text(a.equation).go()
    const menu = d.m.ui as MenuUi
    check(menu.spec.rows.map(([it]) => LETTER(it.text) as Letter))
    d.press(menu.keysTo((it) => LETTER(it.text) === target)!)
    if (start === undefined) d.go()
    else d.text(start, true).go()
    d.go()
    more = () => d.pick('Continue').go('')
  }
  for (let i = 0; i < 12; i++) {
    const s = d.screen()
    const at = s.lines.findIndex((l) => l.startsWith('L−R='))
    if (at > 0 && s.result !== undefined) {
      return done(d, { equation: s.lines[0], variable: target, solution: s.lines[at - 1].replace(/^.=/, ''), decimal: d.num(d.m.vars[varName(target)]).decimal, left_minus_right: s.lines[at].replace('L−R=', ''), note: NOTE })
    }
    more()
  }
  throw new ToolError('No solution was found from this starting value. Try another start.')
}

export function solveLinearSystem(a: System, model: NewModel): Solutions {
  const n = a.equations.length
  const d = new Drive(model).app('Equation').pick('Simul Equation')
  if (d.old) d.keys(String(n))
  else d.pick(`${n} Unknowns`)
  d.form(a.equations.flat())
  const list = d.solutions()
  return done(d, list[0].text ? { solutions: [], message: list[0].text } : { solutions: list.map((s): Named => ({ name: nameOf(s), ...d.num(s.v) })) })
}

export function solvePolynomial(a: Polynomial, model: NewModel): Roots {
  const n = a.coefficients.length - 1
  const d = new Drive(model).app('Equation').pick('Polynomial')
  if (d.old) d.keys(String(n))
  else d.pick(POLY[n])
  d.form(a.coefficients)
  const list = d.solutions().filter((s) => s.v)
  const points: Point[] = []
  for (const [i, s] of list.entries()) {
    const kind = /^(?:Local )?(Max|Min) of/.exec(s.title[0])?.[1]
    if (kind && s.label === 'x=') points.push({ kind: kind === 'Min' ? 'minimum' : 'maximum', x: d.num(s.v), y: d.num(list[i + 1].v) })
  }
  const roots = list.filter((s) => !/M(ax|in) of/.test(s.title[0])).map((s): Named => ({ name: nameOf(s), ...d.num(s.v) }))
  return done(d, { roots, ...(n === 2 ? { vertex: points[0] } : points.length ? { turning_points: points } : {}) })
}

const REL = { '>': '>', '<': '<', '>=': '≥', '<=': '≤' } as const
export function solveInequality(a: Inequality, model: NewModel): Range {
  const n = a.coefficients.length - 1
  const d = new Drive(model).app('Inequality')
  if (d.old) d.keys(String(n))
  else d.pick(POLY[n])
  const menu = d.m.menu ?? d.m.ui
  d.press((menu as MenuUi).keysTo((it) => it.text.endsWith(`${REL[a.relation]}0`))!)
  d.form(a.coefficients)
  const exact = d.screen().result!
  // The fx-880BTG has no key for the decimals here, so ask the screen itself, on a copy.
  const twin = d.copy().machine
  Object.assign((twin as Fx880).ui, { decimal: true })
  const decimal = readScreen(twin).result!
  return done(d, { solution: exact, ...(decimal !== exact ? { decimal } : {}) })
}

export function solveProportion(a: Proportion, model: NewModel): Fourth {
  const d = new Drive(model).app('Ratio').pick(a.d !== undefined ? 'A:B=X:D' : 'A:B=C:X').form([a.a, a.b, (a.d ?? a.c)!])
  return done(d, { x: d.num(d.solutions()[0].v) })
}

const TYPES: Record<Regression, StatType> = { linear: 'A+BX', quadratic: '_+CX²', logarithmic: 'ln X', exponential_e: 'e^X', exponential_ab: 'A•B^X', power: 'A•X^B', inverse: '1/X' }
const NAMES: Record<string, string> = {
  'x̄': 'mean_x', 'σ²x': 'population_variance_x', 'σx': 'population_sd_x', 's²x': 'sample_variance_x', sx: 'sample_sd_x', 'min(x)': 'min_x', 'Q₁': 'quartile_1', Med: 'median', 'Q₃': 'quartile_3', 'max(x)': 'max_x',
  'ȳ': 'mean_y', 'σ²y': 'population_variance_y', 'σy': 'population_sd_y', 's²y': 'sample_variance_y', sy: 'sample_sd_y', 'min(y)': 'min_y', 'max(y)': 'max_y',
  'Σx': 'sum_x', 'Σx²': 'sum_x2', 'Σy': 'sum_y', 'Σy²': 'sum_y2', 'Σxy': 'sum_xy', 'Σx³': 'sum_x3', 'Σx²y': 'sum_x2y', 'Σx⁴': 'sum_x4', a: 'A', b: 'B', c: 'C',
}
/** Rows of data that fit. */
export const statRoom = (a: Statistics) => [160, 80, 53][(a.y ? 1 : 0) + (a.frequency ? 1 : 0)]
export function statistics(a: Statistics, model: NewModel): Summary {
  const kind = a.y ? (a.regression ?? 'linear') : undefined
  const type = kind && REGRESSIONS_X.find((r) => r.type === TYPES[kind])!.text
  const d = new Drive(model)
  if (d.old) {
    if (a.frequency) d.setup('Statistics', 'On')
    d.app('Statistics').pick(type ?? '1-Variable')
  } else {
    d.app('Statistics').pick(kind ? '2-Variable' : '1-Variable')
    if (a.frequency) d.keys('TOOLS').pick('Frequency', 'On').keys('AC')
  }
  const cols = [a.x, a.y, a.frequency].filter((c) => c !== undefined)
  // The cursor stops below the last value; ▼ goes back to the top.
  cols.forEach((c, i) => (i ? d.keys('DOWN RIGHT') : d).row(c))
  const read = () => {
    if (!(d.m.ui instanceof ValuesUi)) throw new ToolError(d.screen().lines.join(' '))
    return Object.fromEntries(d.m.ui.values.map(({ label, v }) => [NAMES[label] ?? label, d.num(v).decimal || null]))
  }
  d.keys(d.old ? 'OPTN' : 'OK').pick(d.old ? (kind ? '2-Variable Calc' : '1-Variable Calc') : kind ? '2-Var Results' : '1-Var Results').go('')
  const summary = read()
  if (!type) return done(d, { summary })
  if (d.old) d.keys('AC OPTN').pick('Regression Calc').go('')
  else d.keys('BACK OK').pick('Reg Results', type).go('')
  const coefficients = read()
  const estimates = (list: Entry[] | undefined, ids: string[]): Estimate[] | undefined => list?.map((v) => ({ for: String(v), estimates: ids.map((id) => {
    d.keys('AC').text(v, true).press(keyMap(d.m).get(`T:${id}`)!).go()
    return d.num(d.m.ans).decimal
  }) }))
  if (a.estimate_y_for_x || a.estimate_x_for_y) {
    if (d.old) d.keys('AC OPTN').pick('Statistics Calc')
    else d.keys('BACK OK').pick('Statistics Calc', type)
  }
  const y = estimates(a.estimate_y_for_x, ['ŷ'])
  const x = estimates(a.estimate_x_for_y, kind === 'quadratic' ? ['x̂1', 'x̂2'] : ['x̂'])
  return done(d, { summary, regression: { model: FORMULA[kind!], ...coefficients }, ...(y ? { estimated_y: y } : {}), ...(x ? { estimated_x: x } : {}) })
}

export function functionTable(a: Table, model: NewModel): Rows {
  const d = new Drive(model).angle(a.angle)
  const range = [a.start, a.end, a.step ?? 1]
  if (d.old) {
    if (!a.g) d.setup('Table', 'f(x)')
    d.app('Table').text(a.f).go()
    if (a.g) d.text(a.g).go()
    d.form(range)
  } else {
    d.app('Table')
    if (!a.g) d.keys('TOOLS').pick('Table Type', 'f(𝑥)').keys('AC')
    for (const k of a.g ? (['f', 'g'] as const) : (['f'] as const)) d.keys('TOOLS').pick('Define f(𝑥)/g(𝑥)', `Define ${k}(𝑥)`).text(a[k]!).go()
    d.keys('TOOLS').pick('Table Range').form(range)
  }
  const cell = (v: Parameters<Drive['num']>[0]) => d.num(v).decimal || null
  return done(d, { rows: d.m.table()!.map(([x, f, g]) => ({ x: d.num(x).decimal, f: cell(f), ...(a.g ? { g: cell(g) } : {}) })) })
}

/** Choose a size in one of the forms of the fx-880BTG. */
const size = (d: Drive, n: number, unit: string) => d.keys('OK').pick(`${n} ${unit}${n > 1 ? 's' : ''}`)
export function matrix(a: Matrices, model: NewModel): Linear {
  const d = new Drive(model).app('Matrix')
  let first = true
  for (const k of ['A', 'B', 'C', 'D'] as const) {
    const m = a[k]
    if (!m) continue
    const [h, w] = [m.length, m[0].length]
    if (d.old) (first ? d : d.keys('OPTN').pick('Define Matrix')).pick(`Mat${k}`).keys(`${h} ${w}`)
    else size(size(d.keys('TOOLS').pick(`Mat${k}`), h, 'Row').keys('DOWN'), w, 'Column').keys('DOWN OK')
    d.row(m.flat()).keys('AC')
    first = false
  }
  return done(d.text(named(a.expression, 'Mat')).go(), value(d))
}
export function vector(a: Vectors, model: NewModel): Linear {
  const d = new Drive(model).angle(a.angle).app('Vector')
  let first = true
  for (const k of ['A', 'B', 'C', 'D'] as const) {
    const v = a[k]
    if (!v) continue
    if (d.old) (first ? d : d.keys('OPTN').pick('Define Vector')).pick(`Vct${k}`).keys(String(v.length))
    else size(d.keys('TOOLS').pick(`Vct${k}`), v.length, 'Dimension').keys('DOWN OK')
    d.row(v).keys('AC')
    first = false
  }
  return done(d.text(named(a.expression.replace(/·/g, '•'), 'Vct')).go(), value(d))
}
function value(d: Drive): { number?: Num; matrix?: Num[][]; vector?: Num[] } {
  // Matrix and vector results fill the screen and go to MatAns or VctAns; Ans keeps the last number.
  const { m } = d
  if (!m.table()) return { number: d.num(m.ans) }
  return m.app === 'Matrix' ? { matrix: m.mats.MatAns!.v.map((r) => r.map((x) => d.num(x))) } : { vector: m.vcts.VctAns!.v.map((x) => d.num(x)) }
}

const BASE_KEY = { decimal: 'SQ', hexadecimal: 'POW', binary: 'LOGAB', octal: 'LN' } as const satisfies Record<BaseName, KeyId>
const CODE = { decimal: 'DEC', hexadecimal: 'HEX', binary: 'BIN', octal: 'OCT' } as const
/** The order in which FORMAT steps through the bases. */
const ROUND = ['DEC', 'HEX', 'BIN', 'OCT']
export function baseN(a: Bases, model: NewModel): InBases {
  const d = new Drive(model).app('Base-N')
  const to = (b: BaseName): KeyId[] => (d.old ? (CODE[b] === d.m.base ? [] : [BASE_KEY[b]]) : Array<KeyId>((ROUND.indexOf(CODE[b]) - ROUND.indexOf(d.m.base) + 4) % 4).fill('FORMAT'))
  if (a.base) d.press(to(a.base))
  d.text(a.expression).go()
  const show = (b: BaseName) => d.after(to(b)).result ?? null
  return done(d, { decimal: show('decimal'), hexadecimal: show('hexadecimal'), octal: show('octal'), binary: show('binary') })
}

const DIST: Record<DistKind, string> = {
  normal_density: 'Normal PD', normal_between: 'Normal CD', normal_inverse: 'Inverse Normal', binomial_exactly: 'Binomial PD', binomial_at_most: 'Binomial CD', poisson_exactly: 'Poisson PD', poisson_at_most: 'Poisson CD',
}
const PARAM: Record<string, DistParam> = { x: 'x', Lower: 'lower', Upper: 'upper', Area: 'area', σ: 'sigma', μ: 'mu', N: 'n', p: 'p', λ: 'mu' }
export function distribution(a: Distribution, model: NewModel): Probability {
  const d = new Drive(model).app('Distribution').pick(DIST[a.kind])
  if (!a.kind.startsWith('normal')) d.pick('Variable')
  const { fields } = (d.m.ui as unknown as { spec: { fields: { label: string }[] } }).spec
  d.form(fields.map((f) => a[PARAM[f.label]]!))
  return done(d, { result: d.num(d.m.ans).decimal })
}
