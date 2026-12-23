/** What each tool does on the fx-570VN PLUS. No MCP in here: plain functions from arguments to results. */
import { STAT_TYPES, type Machine, type StatType } from '@casion/engine'
import { Drive as AnyDrive, ToolError } from './drive.ts'
import { ANGLE_NAME, FORMULA, NOTE, RELATIONS, done, named, type Angle, type BaseName, type Bases, type Calculate, type Calculated, type DistKind, type Distribution, type Entry, type Equation, type Fourth, type InBases, type Inequality, type Letter, type Linear, type Matrices, type Named, type Polynomial, type Probability, type Proportion, type Range, type Regression, type Roots, type Rows, type Solutions, type Solved, type Statistics, type Summary, type System, type Table, type Vectors } from './args.ts'

class Drive extends AnyDrive<Machine> {
  constructor(id?: string) {
    super('570', id)
  }
}
const row = (d: Drive, list: readonly Entry[]) => list.forEach((v) => d.text(v, true).go())

const ANGLE: Record<Angle, string> = { degrees: '3', radians: '4', gradians: '5' }
function setAngle(d: Drive, angle: Angle | undefined) {
  if (angle && ANGLE_NAME[d.m.set.angle] !== angle) d.keys(`SHIFT MODE ${ANGLE[angle]}`)
}
const VAR_KEY: Partial<Record<Letter, string>> = { A: 'NEG', B: 'DMS', C: 'HYP', D: 'SIN', E: 'COS', F: 'TAN', X: ')', Y: 'SD', M: 'M+' }

export function calculate(a: Calculate): Calculated {
  const d = new Drive(a.calculator_id)
  // Choosing the mode again also closes whatever the calculator was showing.
  if (a.calculator_id || a.complex) d.keys(a.complex ? 'MODE 2' : 'MODE 1')
  setAngle(d, a.angle)
  if (a.decimal_places !== undefined) d.keys(`SHIFT MODE 6 ${a.decimal_places}`)
  else if (a.significant_digits !== undefined) d.keys(`SHIFT MODE 7 ${a.significant_digits % 10}`)
  for (const [k, v] of Object.entries(a.variables ?? {})) d.text(v).go(`SHIFT RCL ${VAR_KEY[k as Letter]}`).keys('AC')
  // SHIFT = goes straight to the decimal.
  d.text(a.expression).go(a.decimal_places !== undefined || a.significant_digits !== undefined ? 'SHIFT =' : '=')
  const s = d.screen()
  const forms = [...new Set(d.m.forms().map((v) => d.view(v)))]
  const v = d.m.ans
  return done(d, {
    entered: s.lines[0],
    result: s.result!,
    ...(forms.length > 1 ? { forms } : {}),
    decimal: v.k === 'r' || v.k === 'c' ? d.num(v).decimal : '',
    angle_unit: ANGLE_NAME[d.m.set.angle],
  })
}

export function solveEquation(a: Equation): Solved {
  const d = new Drive()
  setAngle(d, a.angle)
  const x = a.variable ?? 'X'
  d.text(a.equation)
  if (a.variable && a.variable !== 'X') d.keys(`SHIFT ) ALPHA ${VAR_KEY[x]}`)
  d.go('SHIFT CALC')
  for (let i = 0; i < 12; i++) {
    const s = d.screen()
    if (s.lines.some((l) => l.startsWith('L−R='))) {
      return done(d, { equation: s.lines[0], variable: x, solution: s.lines[1].replace(/^.=/, ''), decimal: d.num(d.m.vars[x as Exclude<Letter, 'Z'>]).decimal, left_minus_right: s.lines[2].replace('L−R=', ''), note: NOTE })
    }
    const ask = /^(.)\?$/.exec(s.lines[0])?.[1] as Letter | undefined
    const value = ask ? a.variables?.[ask] : a.start
    if (ask && value === undefined && ask !== x) throw new ToolError(`Give a value for ${ask} in "variables".`)
    if (value !== undefined) d.text(value, true)
    d.go()
  }
  throw new ToolError('The equation could not be solved.')
}

const solved = (d: Drive): { list?: Named[]; message?: string } => {
  const list = d.m.solutions()
  if (!list) throw new ToolError(d.screen().lines.join(' '))
  if (list[0].text) return { message: list[0].text }
  return { list: list.map((s) => ({ name: s.label.replace(/=$/, '').replace(/[₁₂₃]/g, (c) => String('₁₂₃'.indexOf(c) + 1)), ...d.num(s.v) })) }
}
export function solveLinearSystem(a: System): Solutions {
  const n = a.equations.length
  const d = new Drive().keys(`MODE 5 ${n - 1}`)
  for (const e of a.equations) row(d, e)
  d.go()
  const r = solved(d)
  return done(d, { solutions: r.list ?? [], ...(r.message ? { message: r.message } : {}) })
}
export function solvePolynomial(a: Polynomial): Roots {
  const n = a.coefficients.length - 1
  const d = new Drive().keys(`MODE 5 ${n + 1}`)
  row(d, a.coefficients)
  d.go()
  const r = solved(d)
  if (!r.list) throw new ToolError(r.message ?? 'No solution')
  const roots = r.list.filter((s) => !/Value/.test(s.name))
  const [top, height] = r.list.filter((s) => /Value/.test(s.name)).map(({ name, ...n }) => ({ kind: /Min/.test(name) ? 'minimum' as const : 'maximum' as const, n }))
  return done(d, { roots, ...(top ? { vertex: { kind: top.kind, x: top.n, y: height.n } } : {}) })
}
export function solveInequality(a: Inequality): Range {
  const d = new Drive().keys(`MODE DOWN 1 ${a.coefficients.length - 2} ${RELATIONS.indexOf(a.relation) + 1}`)
  row(d, a.coefficients)
  d.go()
  const exact = d.screen().lines.at(-1)!
  // S⇔D shows the same bounds as decimals; look on a copy.
  const decimal = d.after(['SD']).lines.at(-1)!
  return done(d, { solution: exact, ...(decimal !== exact ? { decimal } : {}) })
}
export function solveProportion(a: Proportion): Fourth {
  const d = new Drive().keys(`MODE DOWN 2 ${a.d !== undefined ? 1 : 2}`)
  row(d, [a.a, a.b, (a.d ?? a.c)!])
  d.go()
  const r = solved(d)
  return done(d, { x: d.num(d.m.solutions()?.[0].v), ...(r.message ? { message: r.message } : {}) })
}

const REGRESSIONS = { linear: 'A+BX', quadratic: '_+CX²', logarithmic: 'ln X', exponential_e: 'e^X', exponential_ab: 'A•B^X', power: 'A•X^B', inverse: '1/X' } as const satisfies Record<Regression, StatType>
const NAMES: Record<string, string> = { 'x̄': 'mean_x', 'σx': 'population_sd_x', sx: 'sample_sd_x', 'ȳ': 'mean_y', 'σy': 'population_sd_y', sy: 'sample_sd_y', minX: 'min_x', maxX: 'max_x', minY: 'min_y', maxY: 'max_y', regA: 'A', regB: 'B', regC: 'C', regr: 'r', 'Σx²': 'sum_x2', 'Σx': 'sum_x', 'Σy²': 'sum_y2', 'Σy': 'sum_y', 'Σxy': 'sum_xy' }

/** Rows of data that fit. */
export const statRoom = (a: Statistics) => (a.y ? (a.frequency ? 26 : 40) : a.frequency ? 40 : 80)
export function statistics(a: Statistics): Summary {
  const kind = a.y ? (a.regression ?? 'linear') : undefined
  const type: StatType = kind ? REGRESSIONS[kind] : '1-VAR'
  const d = new Drive()
  if (a.frequency) d.keys('SHIFT MODE DOWN 4 1')
  d.keys(`MODE 3 ${STAT_TYPES.indexOf(type) + 1}`)
  const cols = [a.x, a.y, a.frequency].filter((c) => c !== undefined)
  cols.forEach((c, i) => {
    if (i) d.keys('DOWN RIGHT')
    row(d, c)
  })
  d.keys('AC')
  const get = (ids: string[]) => Object.fromEntries(ids.map((id) => {
    try {
      return [NAMES[id] ?? id, d.num(d.m.valueOf([id])).decimal]
    } catch {
      return [NAMES[id] ?? id, null]
    }
  })) as Record<string, string | null>
  const summary = get(['n', 'x̄', 'σx', 'sx', 'Σx', 'Σx²', 'minX', 'maxX', ...(a.y ? ['ȳ', 'σy', 'sy', 'Σy', 'Σy²', 'Σxy', 'minY', 'maxY'] : [])])
  if (!kind) return done(d, { summary })
  const coefficients = get(kind === 'quadratic' ? ['regA', 'regB', 'regC'] : ['regA', 'regB', 'regr'])
  const est = (list: Entry[] | undefined, ids: string[]) => list?.map((v) => ({ for: String(v), estimates: ids.map((id) => {
    d.keys('AC').text(v, true).keys(id === 'x̂2' ? 'SHIFT 1 5 5' : id === 'ŷ' ? `SHIFT 1 5 ${kind === 'quadratic' ? 6 : 5}` : 'SHIFT 1 5 4').go()
    return d.num(d.m.ans).decimal
  }) }))
  const y = est(a.estimate_y_for_x, ['ŷ'])
  const x = est(a.estimate_x_for_y, kind === 'quadratic' ? ['x̂1', 'x̂2'] : ['x̂'])
  return done(d, { summary, regression: { model: FORMULA[kind], ...coefficients }, ...(y ? { estimated_y: y } : {}), ...(x ? { estimated_x: x } : {}) })
}

export function functionTable(a: Table): Rows {
  const d = new Drive()
  setAngle(d, a.angle)
  if (!a.g) d.keys('SHIFT MODE DOWN 5 1')
  d.keys('MODE 7').text(a.f).go()
  if (a.g) d.text(a.g).go()
  for (const v of [a.start, a.end, a.step ?? 1]) d.text(v, true).go()
  const t = d.m.table()
  if (!t) throw new ToolError('The table could not be made.')
  return done(d, { rows: t.map(([x, f, g]) => ({ x: d.num(x).decimal, f: f === 'ERROR' ? null : d.num(f).decimal, ...(a.g ? { g: g === 'ERROR' ? null : d.num(g).decimal } : {}) })) })
}

const DIMS = ['3x3', '3x2', '3x1', '2x3', '2x2', '2x1', '1x3', '1x2', '1x1']
export function matrix(a: Matrices): Linear {
  const d = new Drive()
  let first = true
  for (const [i, m] of [a.A, a.B, a.C].entries()) {
    if (!m) continue
    const k = DIMS.indexOf(`${m.length}x${m[0].length}`)
    d.keys(`${first ? 'MODE 6' : 'SHIFT 4 1'} ${i + 1} ${k > 5 ? `DOWN ${k - 5}` : k + 1}`)
    first = false
    row(d, m.flat())
  }
  d.keys('AC').text(named(a.expression, 'Mat'), true).go()
  return done(d, value(d))
}
export function vector(a: Vectors): Linear {
  const d = new Drive()
  setAngle(d, a.angle)
  let first = true
  for (const [i, v] of [a.A, a.B, a.C].entries()) {
    if (!v) continue
    d.keys(`${first ? 'MODE 8' : 'SHIFT 5 1'} ${i + 1} ${v.length === 3 ? 1 : 2}`)
    first = false
    row(d, v)
  }
  d.keys('AC').text(named(a.expression.replace(/·/g, '•'), 'Vct'), true).go()
  return done(d, value(d))
}
function value(d: Drive) {
  // Matrix and vector results fill the screen and go to MatAns or VctAns; Ans keeps the last number.
  const v = d.m.table() ? (d.m.mode === 'MATRIX' ? d.m.mats.MatAns : d.m.vcts.VctAns)! : d.m.ans
  if (v.k === 'm') return { matrix: v.v.map((r) => r.map((x) => d.num(x))) }
  if (v.k === 'v') return { vector: v.v.map((x) => d.num(x)) }
  return { number: d.num(v) }
}

const BASE_KEY = { decimal: 'SQ', hexadecimal: 'POW', binary: 'LOG', octal: 'LN' } as const satisfies Record<BaseName, string>
export function baseN(a: Bases): InBases {
  const d = new Drive().keys('MODE 4')
  if (a.base && a.base !== 'decimal') d.keys(BASE_KEY[a.base])
  d.text(a.expression).go()
  const show = (b: BaseName) => d.after([BASE_KEY[b]]).result ?? null
  return done(d, { decimal: show('decimal'), hexadecimal: show('hexadecimal'), octal: show('octal'), binary: show('binary') })
}

const DIST = {
  normal_density: ['1', ['x', 'sigma', 'mu']], normal_between: ['2', ['lower', 'upper', 'sigma', 'mu']], normal_inverse: ['3', ['area', 'sigma', 'mu']],
  binomial_exactly: ['4 2', ['x', 'n', 'p']], binomial_at_most: ['DOWN 1 2', ['x', 'n', 'p']], poisson_exactly: ['DOWN 2 2', ['x', 'mu']], poisson_at_most: ['DOWN 3 2', ['x', 'mu']],
} as const satisfies Record<DistKind, unknown>
export function distribution(a: Distribution): Probability {
  const [menu, names] = DIST[a.kind]
  const d = new Drive().keys(`MODE DOWN 3 ${menu}`)
  row(d, names.map((n) => a[n]!))
  return done(d, { result: d.num(d.m.ans).decimal })
}
