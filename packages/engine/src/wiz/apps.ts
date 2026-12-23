/** The apps both newer models share: data editors, equations, distributions and tables. */
import * as R from '../real.ts'
import type { Real } from '../real.ts'
import * as V from '../values.ts'
import { CalcError } from '../errors.ts'
import type { Ast } from '../parser.ts'
import { evaluate } from '../eval.ts'
import { binomial, inverseNormal, normalCd, normalPd, poisson, type StatType } from '../stats.ts'
import { cubic, linear, quadratic, quartic, ratio, turningPoints, type Rel, type Root } from '../solve.ts'
import * as X from '../exact.ts'
import type { VarName } from '../tokens.ts'
import { CalcUi } from './calc.ts'
import type { StatData, Wiz } from './machine.ts'
import { CoefUi, FormUi, GridUi, InequalityUi, SolutionsUi, ValuesUi, type Solution, type ValueRow } from './ui.ts'
import type { Ui, WizScreen } from './types.ts'

const zero = () => R.int(0)

// ---------------------------------------------------------------- Statistics

export const REGRESSIONS: { type: StatType; text: string }[] = [
  { type: 'A+BX', text: 'y=a+bx' }, { type: '_+CX²', text: 'y=a+bx+cx²' }, { type: 'ln X', text: 'y=a+b·ln(x)' }, { type: 'e^X', text: 'y=a·𝑒^(bx)' },
  { type: 'A•B^X', text: 'y=a·b^x' }, { type: 'A•X^B', text: 'y=a·x^b' }, { type: '1/X', text: 'y=a+b/x' },
]
export const regText = (t: StatType) => (t === '1-VAR' ? '1-Variable' : REGRESSIONS.find((r) => r.type === t)!.text)

/** Editor for sample data. */
export function statGrid(m: Wiz, on: { ac: () => void; solve?: () => void }): GridUi {
  const s = m.stat as StatData
  const cols: ('x' | 'y' | 'f')[] = s.type === '1-VAR' ? ['x'] : ['x', 'y']
  if (m.set.freq) cols.push('f')
  return new GridUi(m, {
    style: 'bars', cols: cols.map((c) => ({ x: 'x', y: 'y', f: 'Freq' })[c]), open: [0, 160, 80, 53][cols.length],
    rows: () => s.rows.length,
    get: (r, c) => s.rows[r]?.[cols[c]],
    put: (r, c, v) => {
      s.rows[r] ??= { x: zero(), y: zero(), f: R.int(1) }
      s.rows[r][cols[c]] = v
    },
    next: (r, c) => [r + 1, c],
    remove: (r) => s.rows.splice(r, 1),
    insert: (r) => s.rows.splice(r, 0, { x: zero(), y: zero(), f: R.int(1) }),
    clear: () => (s.rows.length = 0),
    ac: on.ac, solve: on.solve,
  })
}
const ONE = ['x̄', 'Σx', 'Σx²', 'σ²x', 'σx', 's²x', 'sx', 'n', 'min(x)', 'Q₁', 'Med', 'Q₃', 'max(x)']
const TWO = ['x̄', 'Σx', 'Σx²', 'σ²x', 'σx', 's²x', 'sx', 'n', 'ȳ', 'Σy', 'Σy²', 'σ²y', 'σy', 's²y', 'sy', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴', 'min(x)', 'max(x)', 'min(y)', 'max(y)']
const STAT_ID: Record<string, string> = { 'min(x)': 'minX', 'max(x)': 'maxX', 'min(y)': 'minY', 'max(y)': 'maxY', 'Q₁': 'Q1', 'Q₃': 'Q3', a: 'regA', b: 'regB', c: 'regC', r: 'regr' }

/** Every statistic of the data; with too little data, those that cannot be worked out say ERROR. */
export function statRows(m: Wiz, ids: string[]): ValueRow[] {
  const s = m.stats()!
  if (s.n.lte(0)) throw new CalcError('Math ERROR')
  return ids.map((id) => {
    try {
      return { label: id, v: s.value(STAT_ID[id] ?? id) }
    } catch (e) {
      if (!(e instanceof CalcError)) throw e
      return { label: id, v: 'ERROR' }
    }
  })
}
export const variableRows = (m: Wiz) => statRows(m, m.stat!.type === '1-VAR' ? ONE : TWO)
export function regressionRows(m: Wiz): ValueRow[] {
  const s = m.stats()!
  // Not enough data is an error rather than a list of errors.
  s.reg()
  return statRows(m, m.stat!.type === '_+CX²' ? ['a', 'b', 'c'] : ['a', 'b', 'r'])
}
export const showValues = (m: Wiz, title: string | undefined, rows: ValueRow[], quit: () => void) => (m.ui = new ValuesUi(m, title, rows, quit))

// ---------------------------------------------------------------- Matrix and Vector

export const newMatrix = (r: number, c: number) => V.mat(Array.from({ length: r }, () => Array.from({ length: c }, zero)))
export const newVector = (n: number) => V.vct(Array.from({ length: n }, zero))

/** Editor for a matrix or vector. The answer memory can only be looked at. */
export function cellGrid(m: Wiz, name: string, on: { ac: () => void; back?: () => void; solve?: () => void }): GridUi {
  const mat = name.startsWith('Mat')
  const ans = name.endsWith('Ans')
  // Vectors are written as a column.
  const rows = () => (mat ? m.mats[name]!.v : m.vcts[name]!.v.map((v) => [v]))
  const [h, w] = [rows().length, rows()[0].length]
  return new GridUi(m, {
    style: 'matrix', corner: `${name}=`, cols: rows()[0].map(() => ''), rows: () => h, open: 0,
    get: (r, c) => rows()[r][c],
    put: ans ? undefined : (r, c, v) => {
      // Copy on write, so that a copy made with STO stays independent.
      const next = rows().map((x) => [...x])
      next[r][c] = v
      if (mat) m.mats[name] = V.mat(next)
      else m.vcts[name] = V.vct(next.map((x) => x[0]))
    },
    next: (r, c) => (c + 1 < w ? [r, c + 1] : r + 1 < h ? [r + 1, 0] : [r, c]),
    ac: on.ac, back: on.back, solve: on.solve,
    other: ans ? (a) => {
      // From the answer, an operator starts a new calculation with it and anything else a fresh one.
      const id = a.slice(2)
      const post = mat ? ['inv', '²', '³'] : []
      if (!/^[TL]:/.test(a)) return a === 'del'
      m.ui = new CalcUi(m)
      if (a === 'L:inv' || a === 'L:pow' || ['+', '-', '*', '/', '•', ...post].includes(id)) m.ui.act(`T:${name}`)
      m.ui.act(a)
      return true
    } : undefined,
    store: (v) => {
      if (m.numbered && 'ABCD'.includes(v)) {
        const to = name.slice(0, 3) + v
        if (mat) m.mats[to] = m.mats[name]
        else m.vcts[to] = m.vcts[name]
        m.ui = cellGrid(m, to, on)
      } else if (!m.numbered) m.vars[v] = grid().value as Real
    },
  })
  function grid() {
    return m.ui as GridUi
  }
}

// ---------------------------------------------------------------- Equation, Inequality, Ratio

const SUBS = '₁₂₃₄'
export const POLY: Record<number, string> = { 2: 'ax²+bx+c', 3: 'ax³+bx²+cx+d', 4: 'ax⁴+bx³+cx²+dx+e' }
/** Shorter form for titles. */
export const POLY_SHORT: Record<number, string> = { ...POLY, 4: 'ax⁴+bx³+···+e' }
const terms = (n: number) => Array.from({ length: n + 1 }, (_, i) => (n - i > 1 ? `x${'⁰¹²³⁴'[n - i]}` : n - i ? 'x' : ''))

const showing = (m: Wiz, g: CoefUi, items: Solution[]) => (m.ui = new SolutionsUi(m, items, () => (m.ui = g), g.marks()))

/** Solutions of a linear system. They are never shown with roots. */
export function linearSolutions(k: Real[][]): Solution[] {
  const r = linear(k)
  if (r === 'none') return [{ title: [], label: '', text: 'No Solution' }]
  if (r === 'infinite') return [{ title: [], label: '', text: 'Infinite Solution' }]
  return r.map((v, i) => ({ title: [], label: `${'xyzt'[i]}=`, v: X.asRat(v.x) ? v : R.decimalOnly(v.d) }))
}
export function simulEditor(m: Wiz, n: number): CoefUi {
  const names = [...'xyzt'].slice(0, n)
  return new CoefUi(m, {
    brace: true, after: Array.from({ length: n }, () => [...names.map((v, i) => (i < n - 1 ? v : `${v}=`)), '']), perLine: 3, signs: true, init: 0,
    solve: (k, g) => showing(m, g, linearSolutions(k)),
  })
}
/** Roots, then the highest and lowest points where there are some. */
export function polySolutions(m: Wiz, k: Real[]): Solution[] {
  const n = k.length - 1
  if (R.isZero(k[0])) throw new CalcError('Math ERROR')
  const q = n === 2 ? quadratic(k[0], k[1], k[2]) : undefined
  let roots: Root[] = q ? q.roots : n === 3 ? cubic(k[0], k[1], k[2], k[3]) : quartic(k)
  const title = [`${POLY_SHORT[n]}=0`]
  const complex = roots.some((v) => v.k === 'c')
  const items: Solution[] = []
  if (complex && !m.set.eqComplex) {
    roots = roots.filter((v) => v.k === 'r')
    if (!roots.length) items.push({ title: [], label: '', text: 'No Real Roots' })
  }
  items.push(...roots.map((v, i) => ({ title, label: roots.length === 1 ? 'x=' : `x${SUBS[i]}=`, v })))
  if (q) items.push(...(['x', 'y'] as const).map((c) => ({ title: [`${q.kind.slice(0, 3)} of y=${POLY[2]}`], label: `${c}=`, v: q[c] })))
  if (n === 3) {
    const t = turningPoints(k[0], k[1], k[2], k[3])
    if (!t) items.push({ title: [], label: '', text: 'No Local Max/Min' })
    else for (const w of ['max', 'min'] as const) items.push(...(['x', 'y'] as const).map((c) => ({ title: [`Local ${w === 'max' ? 'Max' : 'Min'} of`, `y=${POLY[3]}`], label: `${c}=`, v: t[w][c] })))
  }
  return items
}
export function polyEditor(m: Wiz, n: number, solve?: (k: Real[], g: CoefUi) => void): CoefUi {
  return new CoefUi(m, { title: POLY[n], after: [terms(n)], perLine: 3, signs: true, init: 0, marks: m.set.eqComplex ? [m.set.complex === 'a+bi' ? 'i' : '∠'] : [], solve: ([k], g) => (solve ? solve(k, g) : void showing(m, g, polySolutions(m, k))) })
}
export function ineqEditor(m: Wiz, n: number, rel: Rel): CoefUi {
  const after = terms(n)
  after[n] = `${rel}0`
  return new CoefUi(m, { title: `${POLY[n]}${rel}0`, after: [after], perLine: 3, signs: true, init: 0, solve: ([k], g) => {
    if (R.isZero(k[0])) throw new CalcError('Math ERROR')
    m.ui = new InequalityUi(m, k, rel, () => (m.ui = g))
  } })
}
export function ratioEditor(m: Wiz, kind: 1 | 2, init: number): CoefUi {
  return new CoefUi(m, {
    title: kind === 1 ? 'A:B=X:D' : 'A:B=C:X', under: true, after: [kind === 1 ? [':', ' = X:', ''] : [':', ' = ', ':X']], perLine: 3, signs: false, init, acSets: 1,
    solve: ([[a, b, c]], g) => showing(m, g, [{ title: [], label: 'X=', v: ratio(kind, a, b, c) }]),
  })
}

// ---------------------------------------------------------------- Distribution

export interface Dist {
  id: string
  name: string
  vars: string[]
  label: string
  f: (v: Real[]) => Real
  /** Can be worked out for a whole list. */
  list: boolean
}
const n = (v: Real) => v.d.toNumber()
export const DIST: Record<string, Dist> = {
  npd: { id: 'npd', name: 'Normal PD', vars: ['x', 'σ', 'μ'], label: 'p=', f: ([x, s, u]) => normalPd(n(x), n(s), n(u)), list: false },
  ncd: { id: 'ncd', name: 'Normal CD', vars: ['Lower', 'Upper', 'σ', 'μ'], label: 'p=', f: ([a, b, s, u]) => normalCd(n(a), n(b), n(s), n(u)), list: false },
  inv: { id: 'inv', name: 'Inverse Normal', vars: ['Area', 'σ', 'μ'], label: 'xInv=', f: ([a, s, u]) => inverseNormal(n(a), n(s), n(u)), list: false },
  bpd: { id: 'bpd', name: 'Binomial PD', vars: ['x', 'N', 'p'], label: 'p=', f: ([x, N, p]) => binomial(x.d, N.d, p.d, false), list: true },
  bcd: { id: 'bcd', name: 'Binomial CD', vars: ['x', 'N', 'p'], label: 'p=', f: ([x, N, p]) => binomial(x.d, N.d, p.d, true), list: true },
  ppd: { id: 'ppd', name: 'Poisson PD', vars: ['x', 'λ'], label: 'p=', f: ([x, u]) => poisson(x.d, u.d, false), list: true },
  pcd: { id: 'pcd', name: 'Poisson CD', vars: ['x', 'λ'], label: 'p=', f: ([x, u]) => poisson(x.d, u.d, true), list: true },
}
/** Parameters are remembered by name, whatever distribution they were typed for. */
export type DistValues = Record<string, Real>
export const distDefaults = (): DistValues => ({ x: zero(), σ: R.int(1), μ: zero(), Lower: zero(), Upper: zero(), Area: zero(), N: zero(), p: zero(), λ: zero() })

const distField = (vals: DistValues, v: string) => ({ label: v, raw: true, get: () => vals[v], set: (r: Real) => (vals[v] = r) })
/** Form for one value, and its result. `order` is how the model lists the parameters. */
export function distForm(m: Wiz, d: Dist, vals: DistValues, order: string[], ac: () => void): FormUi {
  const form: FormUi = new FormUi(m, {
    title: [d.name], fields: order.map((v) => distField(vals, v)), pad: 5, indent: true, ac,
    done: () => {
      const v = d.f(d.vars.map((k) => vals[k]))
      m.setAns(v)
      m.ui = new SolutionsUi(m, [{ title: [], label: d.label, v }], () => {
        form.i = 0
        m.ui = form
      })
    },
  })
  return form
}
/** The same distribution for up to 45 values of x. */
export class DistListUi implements Ui {
  m: Wiz
  d: Dist
  xs: Real[]
  out?: (Real | string)[]
  grid: GridUi
  form: FormUi
  typing = true
  constructor(m: Wiz, d: Dist, vals: DistValues, xs: Real[], quit: () => void) {
    this.m = m
    this.d = d
    this.xs = xs
    const edit = <T extends unknown[]>(f: (...a: T) => void) => (...a: T) => {
      this.out = undefined
      f(...a)
    }
    this.form = new FormUi(m, {
      title: [d.name], fields: d.vars.slice(1).map((v) => distField(vals, v)), pad: 5, indent: true, ac: () => (m.ui = this),
      done: () => {
        const par = d.vars.slice(1).map((v) => vals[v])
        // A parameter outside its range is an error; a value of x outside it only spoils its own row.
        d.f([zero(), ...par])
        this.out = this.xs.map((x) => {
          try {
            return d.f([x, ...par])
          } catch (e) {
            if (e instanceof CalcError) return 'ERROR'
            throw e
          }
        })
        m.ui = this
        this.grid.r = this.grid.c = 0
      },
    })
    this.grid = new GridUi(m, {
      style: 'bars', cols: ['x', 'P'], side: d.name.split(' '), open: 45, rows: () => this.xs.length,
      get: (r, c) => (c ? this.out?.[r] : this.xs[r]),
      put: edit((r, _c, v) => (this.xs[r] = v)), editable: (_r, c) => c === 0,
      next: (r) => [r + 1, 0],
      remove: edit((r) => this.xs.splice(r, 1)), insert: edit((r) => this.xs.splice(r, 0, zero())), clear: edit(() => (this.xs.length = 0)),
      solve: () => {
        if (this.xs.length) m.ui = this.form
      },
      ac: quit,
    })
  }
  store = (v: VarName) => this.grid.store(v)
  act(a: string) {
    const { m, grid } = this
    if (grid.c === 1 && a === 'del') return
    grid.act(a)
    // Errors come back to this screen rather than to the bare grid.
    if (m.ui === grid) m.ui = this
    else if (m.ui !== this && 'goto' in m.ui) {
      const e = m.ui as unknown as { goto: () => void; clear: () => void }
      const { goto, clear } = e
      e.goto = () => (goto(), (m.ui = this))
      e.clear = () => (clear(), (m.ui = this))
    }
  }
  screen(): WizScreen {
    return this.grid.screen()
  }
}

// ---------------------------------------------------------------- Table

export interface TableRow {
  x: Real
  f?: Real | string
  g?: Real | string
}
export interface TableData {
  start: Real
  end: Real
  step: Real
  rows: TableRow[]
}
export const tableDefaults = (): TableData => ({ start: R.int(1), end: R.int(5), step: R.int(1), rows: [] })
export const rangeFields = (t: TableData) =>
  (['Start', 'End', 'Step'] as const).map((label) => {
    const k = label.toLowerCase() as 'start' | 'end' | 'step'
    return { label, get: () => t[k], set: (v: Real) => (t[k] = v) }
  })
/** The value of a function at x, or ERROR where it has none. */
export function tableValue(m: Wiz, ast: Ast | undefined, x: Real): Real | string | undefined {
  if (!ast) return undefined
  try {
    const c = m.ctx()
    const v = evaluate(ast, { ...c, vars: { ...c.vars, x } })
    return v.k === 'r' ? v : 'ERROR'
  } catch (e) {
    if (e instanceof CalcError && ['Math ERROR', 'Argument ERROR', 'Not Defined', 'Circular ERROR'].includes(e.kind)) return 'ERROR'
    throw e
  }
}
export function tableRows(t: TableData, max: number): Real[] {
  const { start, end, step } = t
  if (R.isZero(step) || R.cmp(start, end) * step.d.s > 0) throw new CalcError('Math ERROR')
  const count = end.d.minus(start.d).div(step.d).plus('1e-12').floor().plus(1)
  if (count.gt(max)) throw new CalcError('Range ERROR')
  const out: Real[] = []
  for (let x = start, i = 0; i < count.toNumber(); i++, x = R.add(x, step)) out.push(x)
  return out
}
/** The number table. Changing x works the functions out again; + and − take a step from the row above. */
export function tableGrid(m: Wiz, t: TableData, fns: { f?: Ast; g?: Ast }, on: { ac: () => void; max: number; cols: ('f' | 'g')[]; step?: string[] }): GridUi {
  const fill = (row: TableRow) => {
    for (const k of on.cols) row[k] = tableValue(m, fns[k], row.x)
    m.vars.x = row.x
  }
  const set = (r: number, x: Real) => {
    t.rows[r] = { x }
    fill(t.rows[r])
  }
  return new GridUi(m, {
    style: 'bars', cols: ['x', ...on.cols.map((c) => `${c}(x)`)], rows: () => t.rows.length, open: on.max,
    get: (r, c) => (c ? t.rows[r]?.[on.cols[c - 1]] : t.rows[r]?.x),
    put: (r, _c, v) => set(r, v), editable: (_r, c) => c === 0,
    next: (r, c) => [r + 1, c],
    remove: (r) => t.rows.splice(r, 1),
    insert: (r) => {
      t.rows.splice(r, 0, { x: zero() })
      fill(t.rows[r])
    },
    clear: () => (t.rows.length = 0),
    ac: on.ac,
    other: (a, g) => {
      const by = a === 'T:-' ? R.neg(t.step) : a === 'T:+' || a === '=' ? t.step : undefined
      if (!by || g.c || !g.r || !t.rows[g.r - 1]) return false
      set(g.r, R.add(t.rows[g.r - 1].x, by))
      g.r = Math.min(g.r + 1, Math.min(on.max, t.rows.length + 1) - 1)
      return true
    },
  })
}
