/** What each tool does. No MCP in here: plain functions from arguments to results. */
import { STAT_TYPES, Session, describe, viewText, type StatType } from '@casion/engine'
import { Drive, ToolError, type Num } from './drive.ts'

export type Entry = string | number
type Out<T = object> = T & { keys: string; calculator_id: string }

const done = <T extends object>(d: Drive, r: T): Out<T> => ({ ...r, keys: d.keyText(), calculator_id: d.s.id })
const row = (d: Drive, list: readonly Entry[]) => list.forEach((v) => d.text(v, true).go())

const ANGLE = { degrees: '3', radians: '4', gradians: '5' } as const
export type Angle = keyof typeof ANGLE
const ANGLE_NAME = { Deg: 'degrees', Rad: 'radians', Gra: 'gradians' } as const
function setAngle(d: Drive, angle: Angle | undefined) {
  if (angle && ANGLE_NAME[d.m.set.angle] !== angle) d.keys(`SHIFT MODE ${ANGLE[angle]}`)
}
export type VarKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'X' | 'Y' | 'M'
const VAR_KEY: Record<VarKey, string> = { A: 'NEG', B: 'DMS', C: 'HYP', D: 'SIN', E: 'COS', F: 'TAN', X: ')', Y: 'SD', M: 'M+' }

export function calculate(a: { expression: string; angle?: Angle; complex?: boolean; variables?: Partial<Record<VarKey, Entry>>; decimal_places?: number; significant_digits?: number; calculator_id?: string }) {
  const d = new Drive(a.calculator_id)
  // Choosing the mode again also closes whatever the calculator was showing.
  if (a.calculator_id || a.complex) d.keys(a.complex ? 'MODE 2' : 'MODE 1')
  setAngle(d, a.angle)
  if (a.decimal_places !== undefined) d.keys(`SHIFT MODE 6 ${a.decimal_places}`)
  else if (a.significant_digits !== undefined) d.keys(`SHIFT MODE 7 ${a.significant_digits % 10}`)
  for (const [k, v] of Object.entries(a.variables ?? {})) d.text(v).go(`SHIFT RCL ${VAR_KEY[k as VarKey]}`).keys('AC')
  // SHIFT = goes straight to the decimal.
  d.text(a.expression).go(a.decimal_places !== undefined || a.significant_digits !== undefined ? 'SHIFT =' : '=')
  const s = d.screen()
  const forms = [...new Set(d.m.forms().map((v) => viewText(v).replace('\n', '; ')))]
  const v = d.m.ans
  return done(d, {
    entered: s.lines[0],
    result: s.result!,
    ...(forms.length > 1 ? { forms } : {}),
    decimal: v.k === 'r' || v.k === 'c' ? d.num(v).decimal : '',
    angle_unit: ANGLE_NAME[d.m.set.angle],
  })
}

export function solveEquation(a: { equation: string; variable?: VarKey; start?: Entry; variables?: Partial<Record<VarKey, Entry>>; angle?: Angle }) {
  const d = new Drive()
  setAngle(d, a.angle)
  const x = a.variable ?? 'X'
  d.text(a.equation)
  if (a.variable && a.variable !== 'X') d.keys(`SHIFT ) ALPHA ${VAR_KEY[x]}`)
  d.go('SHIFT CALC')
  for (let i = 0; i < 12; i++) {
    const s = d.screen()
    if (s.lines.some((l) => l.startsWith('L−R='))) {
      return done(d, { equation: s.lines[0], variable: x, solution: s.lines[1].replace(/^.=/, ''), decimal: d.num(d.m.vars[x]).decimal, left_minus_right: s.lines[2].replace('L−R=', ''), note: 'One numerical solution, the one found from this start. An equation may have others: try other starts.' })
    }
    const ask = /^(.)\?$/.exec(s.lines[0])?.[1] as VarKey | undefined
    const value = ask ? a.variables?.[ask] : a.start
    if (ask && value === undefined && ask !== x) throw new ToolError(`Give a value for ${ask} in "variables".`)
    if (value !== undefined) d.text(value, true)
    d.go()
  }
  throw new ToolError('The equation could not be solved.')
}

const solved = (d: Drive): { list?: (Num & { name: string })[]; message?: string } => {
  const list = d.m.solutions()
  if (!list) throw new ToolError(d.screen().lines.join(' '))
  if (list[0].text) return { message: list[0].text }
  return { list: list.map((s) => ({ name: s.label.replace(/=$/, '').replace(/[₁₂₃]/g, (c) => String('₁₂₃'.indexOf(c) + 1)), ...d.num(s.v) })) }
}
export function solveLinearSystem(a: { equations: Entry[][] }) {
  const n = a.equations.length
  if (a.equations.some((e) => e.length !== n + 1)) throw new ToolError(`${n} equations in ${n} unknowns need ${n + 1} numbers each: the coefficients, then the right-hand side.`)
  const d = new Drive().keys(`MODE 5 ${n - 1}`)
  for (const e of a.equations) row(d, e)
  d.go()
  const r = solved(d)
  return done(d, { solutions: r.list ?? [], ...(r.message ? { message: r.message } : {}) })
}
export function solvePolynomial(a: { coefficients: Entry[] }) {
  const n = a.coefficients.length - 1
  const d = new Drive().keys(`MODE 5 ${n + 1}`)
  row(d, a.coefficients)
  d.go()
  const r = solved(d)
  if (!r.list) throw new ToolError(r.message ?? 'No solution')
  const roots = r.list.filter((s) => !/Value/.test(s.name))
  const extreme = r.list.filter((s) => /Value/.test(s.name))
  return done(d, { roots, ...(extreme.length ? { vertex: { kind: /Min/.test(extreme[0].name) ? 'minimum' as const : 'maximum' as const, x: extreme[0], y: extreme[1] } } : {}) })
}
export const RELATIONS = ['>', '<', '>=', '<='] as const
export function solveInequality(a: { coefficients: Entry[]; relation: (typeof RELATIONS)[number] }) {
  const d = new Drive().keys(`MODE DOWN 1 ${a.coefficients.length - 2} ${RELATIONS.indexOf(a.relation) + 1}`)
  row(d, a.coefficients)
  d.go()
  const exact = d.screen().lines.at(-1)!
  // S⇔D shows the same bounds as decimals; look on a copy.
  const decimal = describe(Session.open(d.s.id).press(['SD']).machine.display()).lines.at(-1)!
  return done(d, { solution: exact, ...(decimal !== exact ? { decimal } : {}) })
}
export function solveProportion(a: { a: Entry; b: Entry; c?: Entry; d?: Entry }) {
  if ((a.c === undefined) === (a.d === undefined)) throw new ToolError('Give exactly one of c and d. The other one is the unknown X.')
  const d = new Drive().keys(`MODE DOWN 2 ${a.d !== undefined ? 1 : 2}`)
  row(d, [a.a, a.b, (a.d ?? a.c)!])
  d.go()
  const r = solved(d)
  return done(d, { x: d.num(d.m.solutions()?.[0].v), ...(r.message ? { message: r.message } : {}) })
}

export const REGRESSIONS = { linear: 'A+BX', quadratic: '_+CX²', logarithmic: 'ln X', exponential_e: 'e^X', exponential_ab: 'A•B^X', power: 'A•X^B', inverse: '1/X' } as const satisfies Record<string, StatType>
export type Regression = keyof typeof REGRESSIONS
const FORMULA: Record<Regression, string> = { linear: 'y=A+BX', quadratic: 'y=A+BX+CX²', logarithmic: 'y=A+B·ln X', exponential_e: 'y=A·e^(BX)', exponential_ab: 'y=A·B^X', power: 'y=A·X^B', inverse: 'y=A+B/X' }
const NAMES: Record<string, string> = { 'x̄': 'mean_x', 'σx': 'population_sd_x', sx: 'sample_sd_x', 'ȳ': 'mean_y', 'σy': 'population_sd_y', sy: 'sample_sd_y', minX: 'min_x', maxX: 'max_x', minY: 'min_y', maxY: 'max_y', regA: 'A', regB: 'B', regC: 'C', regr: 'r', 'Σx²': 'sum_x2', 'Σx': 'sum_x', 'Σy²': 'sum_y2', 'Σy': 'sum_y', 'Σxy': 'sum_xy' }

interface StatResult {
  summary: Record<string, string | null>
  regression?: Record<string, string | null>
  estimated_y?: { for: string; estimates: string[] }[]
  estimated_x?: { for: string; estimates: string[] }[]
}
export function statistics(a: { x: Entry[]; y?: Entry[]; frequency?: Entry[]; regression?: Regression; estimate_y_for_x?: Entry[]; estimate_x_for_y?: Entry[] }): Out<StatResult> {
  const n = a.x.length
  for (const [k, l] of [['y', a.y], ['frequency', a.frequency]] as const) if (l && l.length !== n) throw new ToolError(`${k} has ${l.length} values but x has ${n}.`)
  const max = a.y ? (a.frequency ? 26 : 40) : a.frequency ? 40 : 80
  if (n > max) throw new ToolError(`The calculator holds ${max} rows of this kind and ${n} were given. Combine equal values with "frequency".`)
  if (!a.y && (a.regression || a.estimate_y_for_x || a.estimate_x_for_y)) throw new ToolError('Regression needs y values.')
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

export function functionTable(a: { f: string; g?: string; start: Entry; end: Entry; step?: Entry; angle?: Angle }) {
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
/** In these tools A, B and C name the matrices or vectors themselves. */
const named = (e: string, kind: 'Mat' | 'Vct') => e.replace(/(?<![A-Za-z])([ABC])(?![A-Za-z(])/g, `${kind}$1`)

export function matrix(a: { A: Entry[][]; B?: Entry[][]; C?: Entry[][]; expression: string }) {
  const d = new Drive()
  let first = true
  for (const [i, m] of [a.A, a.B, a.C].entries()) {
    if (!m) continue
    if (m.some((r) => r.length !== m[0].length)) throw new ToolError(`The rows of matrix ${'ABC'[i]} have different lengths.`)
    const k = DIMS.indexOf(`${m.length}x${m[0].length}`)
    if (k < 0) throw new ToolError('The calculator holds matrices of up to 3 rows and 3 columns.')
    d.keys(`${first ? 'MODE 6' : 'SHIFT 4 1'} ${i + 1} ${k > 5 ? `DOWN ${k - 5}` : k + 1}`)
    first = false
    row(d, m.flat())
  }
  d.keys('AC').text(named(a.expression, 'Mat'), true).go()
  return done(d, value(d))
}
export function vector(a: { A: Entry[]; B?: Entry[]; C?: Entry[]; expression: string; angle?: Angle }) {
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
function value(d: Drive): { number?: Num; matrix?: Num[][]; vector?: Num[] } {
  // Matrix and vector results fill the screen and go to MatAns or VctAns; Ans keeps the last number.
  const v = d.m.table() ? (d.m.mode === 'MATRIX' ? d.m.mats.MatAns : d.m.vcts.VctAns)! : d.m.ans
  if (v.k === 'm') return { matrix: v.v.map((r) => r.map((x) => d.num(x))) }
  if (v.k === 'v') return { vector: v.v.map((x) => d.num(x)) }
  return { number: d.num(v) }
}

const BASE_KEY = { decimal: 'SQ', hexadecimal: 'POW', binary: 'LOG', octal: 'LN' } as const
export type BaseName = keyof typeof BASE_KEY
export function baseN(a: { expression: string; base?: BaseName }) {
  const d = new Drive().keys('MODE 4')
  if (a.base && a.base !== 'decimal') d.keys(BASE_KEY[a.base])
  d.text(a.expression).go()
  const show = (b: BaseName) => {
    const s = describe(Session.open(d.s.id).press([BASE_KEY[b]]).machine.display())
    return s.result ?? null
  }
  return done(d, { decimal: show('decimal'), hexadecimal: show('hexadecimal'), octal: show('octal'), binary: show('binary') })
}

const DIST = {
  normal_density: ['1', ['x', 'sigma', 'mu']], normal_between: ['2', ['lower', 'upper', 'sigma', 'mu']], normal_inverse: ['3', ['area', 'sigma', 'mu']],
  binomial_exactly: ['4 2', ['x', 'n', 'p']], binomial_at_most: ['DOWN 1 2', ['x', 'n', 'p']], poisson_exactly: ['DOWN 2 2', ['x', 'mu']], poisson_at_most: ['DOWN 3 2', ['x', 'mu']],
} as const
export type DistKind = keyof typeof DIST
export const DIST_KINDS = Object.keys(DIST) as [DistKind, ...DistKind[]]
export function distribution(a: { kind: DistKind } & Partial<Record<'x' | 'lower' | 'upper' | 'area' | 'sigma' | 'mu' | 'n' | 'p', Entry>>) {
  const [menu, names] = DIST[a.kind]
  const d = new Drive().keys(`MODE DOWN 3 ${menu}`)
  for (const n of names) {
    const v = a[n] ?? (a.kind.startsWith('normal') ? ({ sigma: 1, mu: 0 } as Record<string, number>)[n] : undefined)
    if (v === undefined) throw new ToolError(`${a.kind} needs ${names.join(', ')}. Missing: ${n}.`)
    d.text(v, true).go()
  }
  return done(d, { result: d.num(d.m.ans).decimal })
}

export function pressKeys(a: { keys: string; calculator_id?: string }) {
  const d = new Drive(a.calculator_id).keys(a.keys)
  return done(d, d.screen())
}
export function openCalculator(a: { calculator_id?: string; expression?: string; keys?: string }) {
  const d = new Drive(a.calculator_id)
  if (a.expression) d.keys(a.calculator_id ? 'AC' : '').text(a.expression).keys('=')
  if (a.keys) d.keys(a.keys)
  return done(d, d.screen())
}
export type NumLike = Num
