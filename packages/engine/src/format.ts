/** Turns values into what the display shows, including every form the S⇔D key cycles through. */
import { Decimal } from 'decimal.js'
import * as X from './exact.ts'
import type { Exact, Rat } from './exact.ts'
import * as R from './real.ts'
import type { Real } from './real.ts'
import * as V from './values.ts'
import { digitsOf, type Digits } from './display.ts'
import type { Row } from './tokens.ts'
import { CalcError, mathError } from './errors.ts'
import type { Pair } from './eval.ts'

export interface Format {
  /** Textbook output (fractions, roots, π) or one-line output. */
  math: boolean
  digits: Digits
  /** Show fractions as mixed numbers. */
  mixed: boolean
  recurring: boolean
  complex: 'a+bi' | 'r∠θ'
  angle: R.Angle
  /** The newer models write x and y in lower case. */
  wiz?: boolean
  /** Put both parts of a complex number over one denominator (fx-880BTG). */
  joint?: boolean
}

export type ViewKind = 'exact' | 'recurring' | 'decimal' | 'dms' | 'eng' | 'factors' | 'text'
export interface View {
  kind: ViewKind
  row: Row
  /** A second line, with an optional label at the left of each line. */
  below?: { label: string; row: Row }
  label?: string
}

const digits = (s: string): Row => [...s].map((c) => (c === '-' ? 'neg' : c))

export function numberRow(d: Decimal, g: Digits): Row {
  const { s, e } = digitsOf(d, g)
  return e === undefined ? digits(s) : sciRow(s, e)
}
const sciRow = (s: string, e: number): Row => [...digits(s), "'⏨", { t: 'pow', s: [digits(String(e))] }]

const len = (n: bigint) => (n < 0n ? -n : n).toString().length
/** Digits a mixed number needs, separators included. */
function mixedLen({ n, d }: Rat): number {
  const a = n < 0n ? -n : n
  const w = a / d
  return (w ? len(w) + 1 : 0) + (d === 1n ? 0 : len(a % d) + len(d) + 1)
}

/** a/b or a b/c, or undefined when it needs more than ten digits. */
export function fractionRow(q: Rat, math: boolean, mixed: boolean, wiz = false): Row | undefined {
  if (q.d === 1n) return digits(q.n.toString())
  const a = q.n < 0n ? -q.n : q.n
  const [w, r] = [a / q.d, a % q.d]
  const minus: Row = q.n < 0n ? ['neg'] : []
  const s = (n: bigint) => digits(n.toString())
  if (mixed && w > 0n) {
    if (mixedLen(q) > 10) return undefined
    return math ? [...minus, { t: 'mixed', s: [s(w), s(r), s(q.d)] }] : [...minus, ...s(w), '⌟', ...s(r), '⌟', ...s(q.d)]
  }
  // The newer guides count the digits of the mixed number: 123457⌟123456 is 1⌟1⌟123456.
  if ((wiz ? mixedLen(q) : len(a) + len(q.d) + 1) > 10) return undefined
  return math ? [...minus, { t: 'frac', s: [s(a), s(q.d)] }] : [...minus, ...s(a), '⌟', ...s(q.d)]
}

/** 0.(142857), or undefined when the period is too long. */
export function recurringRow(q: Rat): Row | undefined {
  if (mixedLen(q) > 10) return undefined
  const a = q.n < 0n ? -q.n : q.n
  let [twos, fives] = [0, 0]
  let d = q.d
  while (d % 2n === 0n) (d /= 2n), twos++
  while (d % 5n === 0n) (d /= 5n), fives++
  if (d === 1n) return undefined
  const lead = Math.max(twos, fives)
  let out = ''
  let r = (a % q.d) * 10n
  const step = () => {
    out += (r / q.d).toString()
    r = (r % q.d) * 10n
  }
  for (let i = 0; i < lead; i++) step()
  const fixed = out
  out = ''
  const start = r
  const whole = (a / q.d).toString()
  do {
    step()
    if (whole.length + 1 + fixed.length + out.length > 99) return undefined
  } while (r !== start)
  // Each byte count: digits, point and period must fit in 99 bytes; the screen scrolls.
  return [...(q.n < 0n ? ['neg'] : []), ...digits(`${whole}.${fixed}`), { t: 'rec', s: [digits(out)] }]
}

/** a√b terms, within the coefficient limits of the guide. */
export function surdRow(x: Exact): Row | undefined {
  if (x.pi || !x.t.length || x.t.length > 2) return undefined
  for (const { q, r } of x.t) if ((q.n < 0n ? -q.n : q.n) >= 100n || q.d >= 100n || r >= 1000) return undefined
  // Whole-number part first, then by descending radicand.
  const terms = [...x.t].sort((a, b) => (a.r === 1 ? -1 : b.r === 1 ? 1 : b.r - a.r))
  const g = terms.reduce((s, { q }) => (s * q.d) / X.gcdBig(s, q.d), 1n)
  const top: Row = []
  terms.forEach(({ q, r }, i) => {
    const n = (q.n * g) / q.d
    if (n < 0n) top.push(i ? '-' : 'neg')
    else if (i) top.push('+')
    const a = n < 0n ? -n : n
    if (r === 1 || a !== 1n) top.push(...digits(a.toString()))
    if (r !== 1) top.push({ t: 'sqrt', s: [digits(String(r))] })
  })
  if (g === 1n) return top
  // A single negative term keeps its sign in front of the fraction.
  if (terms.length === 1 && top[0] === 'neg') return ['neg', { t: 'frac', s: [top.slice(1), digits(g.toString())] }]
  return [{ t: 'frac', s: [top, digits(g.toString())] }]
}

export function piRow(q: Rat): Row | undefined {
  if (len(q.n) + len(q.d) > 9) return undefined
  const a = q.n < 0n ? -q.n : q.n
  const sign: Row = q.n < 0n ? ['neg'] : []
  if (q.d === 1n) return [...sign, ...(a === 1n ? [] : digits(a.toString())), 'π']
  return [...sign, { t: 'frac', s: [digits(a.toString()), digits(q.d.toString())] }, 'π']
}

const exactOf = (v: Real): Exact | undefined => v.x ?? R.recognise(v.d)

/** Every form of a real result, in S⇔D order. The first one is not necessarily the one shown first. */
export function realViews(v: Real, f: Format): View[] {
  const dec: View = { kind: 'decimal', row: numberRow(v.d, f.digits) }
  const x = exactOf(v)
  const q = X.asRat(x)
  if (q) {
    if (q.d === 1n) return [dec]
    const out: View[] = []
    const row = fractionRow(q, f.math, f.mixed, f.wiz)
    if (row) out.push({ kind: 'exact', row })
    const rec = f.recurring ? recurringRow(q) : undefined
    if (rec) out.push({ kind: 'recurring', row: rec })
    return [...out, dec]
  }
  if (!f.math || !x) return [dec]
  const row = x.pi ? (v.d.abs().lt(1e6) && x.t.length === 1 ? piRow(x.t[0].q) : undefined) : surdRow(x)
  return row ? [{ kind: 'exact', row }, dec] : [dec]
}

/** Which view a fresh result opens with. */
export function firstView(v: Real, views: View[], f: Format, decimal: boolean): number {
  const last = views.length - 1
  if (decimal) return last
  if (f.math) return 0
  return v.f & R.FRAC && !(v.f & (R.LIT | R.DEC)) ? 0 : last
}

const joinComplex = (a: Row | undefined, b: Row): Row => {
  const i: Row = b.length === 1 && b[0] === '1' ? ['i'] : b.length === 2 && b[0] === 'neg' && b[1] === '1' ? ['neg', 'i'] : [...b, 'i']
  if (!a) return i
  return i[0] === 'neg' ? [...a, '-', ...i.slice(1)] : [...a, '+', ...i]
}

/** Two parts with a root and the same denominator become one fraction, as in (−3+√23 𝑖)/4. */
function jointRow(v: V.Cx): Row | undefined {
  const [a, b] = [exactOf(v.re), exactOf(v.im)]
  if (!a?.t.length || !b?.t.length || a.pi || b.pi || ![...a.t, ...b.t].some((t) => t.r !== 1)) return undefined
  const den = (x: Exact) => x.t.reduce((s, { q }) => (s * q.d) / X.gcdBig(s, q.d), 1n)
  const g = den(a)
  if (g === 1n || den(b) !== g) return undefined
  const times = (x: Exact): Exact => ({ ...x, t: x.t.map(({ q, r }) => ({ q: { n: (q.n * g) / q.d, d: 1n }, r })) })
  const [s, t] = [surdRow(times(a)), surdRow(times(b))]
  return s && t && surdRow(a) && surdRow(b) ? [{ t: 'frac', s: [joinComplex(s, t), digits(g.toString())] }] : undefined
}

/** Forms of a complex result: exact, then decimal. */
export function complexViews(v: V.Cx, f: Format): View[] {
  const polar = f.complex === 'r∠θ'
  const joint = f.joint && !polar && f.math ? jointRow(v) : undefined
  const [p, q] = polar ? [V.cAbs(v), V.cArg(v, f.angle)] : [v.re, v.im]
  const [a, b] = [realViews(p, { ...f, recurring: false }), realViews(q, { ...f, recurring: false })]
  const make = (i: number): View => {
    const [s, t] = [a.at(i)!.row, b.at(i)!.row]
    const row = polar ? [...s, '∠', ...t] : joinComplex(R.isZero(p) ? undefined : s, t)
    if (f.math) return { kind: i ? 'decimal' : 'exact', row: (!i && joint) || row }
    return { kind: i ? 'decimal' : 'exact', row: polar ? s : R.isZero(p) ? ['0'] : s, below: { label: '', row: polar ? ['∠', ...t] : [...t, 'i'] } }
  }
  return a.length === 1 && b.length === 1 ? [make(-1)] : [make(0), make(-1)]
}

export function pairViews(p: Pair, f: Format): View[] {
  const plain: Format = { ...f, recurring: false }
  // The newer models show coordinates as plain numbers.
  const seen = (v: Real) => (f.wiz ? [{ row: numberRow(v.d, f.digits) }] : realViews(v, plain))
  const [a, b] = [seen(p.a), seen(p.b)]
  const names = { Pol: ['r', 'θ'], Rec: f.wiz ? ['x', 'y'] : ['X', 'Y'], '÷R': ['', 'R'] }[p.kind]
  const make = (i: number): View => {
    const [s, t] = [a.at(i)!.row, b.at(i)!.row]
    if (f.math) return { kind: i ? 'decimal' : 'exact', row: [...(names[0] ? [`'${names[0]}`, '='] : []), ...s, ',', `'${names[1]}`, '=', ...t] }
    return { kind: i ? 'decimal' : 'exact', label: names[0] ? `${names[0]}=` : '', row: s, below: { label: `${names[1]}=`, row: t } }
  }
  if (p.kind === '÷R') return [make(0)]
  return a.length === 1 && b.length === 1 ? [make(-1)] : f.math ? [make(0), make(-1)] : [make(-1)]
}

/** Degrees, minutes and seconds; undefined when the value is out of range. */
export function dmsRow(d: Decimal): Row | undefined {
  if (d.abs().gte(1e7)) return undefined
  const D = R.D34
  let s: Decimal = new D(d.abs()).times(3600).toDecimalPlaces(2)
  const deg = s.div(3600).floor()
  s = s.minus(deg.times(3600))
  const min = s.div(60).floor()
  s = s.minus(min.times(60))
  return [...(d.isNeg() && !(deg.isZero() && min.isZero() && s.isZero()) ? (['neg'] as Row) : []), ...digits(deg.toFixed(0)), 'dms', ...digits(min.toFixed(0)), 'min', ...digits(s.toString()), 'sec']
}

/** The exponent ENG starts from. */
export const engStart = (d: Decimal, g: Digits): number => (d.isZero() ? 0 : Math.floor((digitsOf(d, g).e ?? d.toSignificantDigits(10).e) / 3) * 3)
export function engRow(d: Decimal, e: number): Row | undefined {
  const m = d.toSignificantDigits(10).div(`1e${e}`)
  if (Math.abs(e) > 99 || m.abs().gte(1e10) || (!m.isZero() && m.abs().lt(1e-9))) return undefined
  return sciRow(m.toFixed(), e)
}

/** Prime factors, with a part that has no factor of three digits or fewer left in brackets. */
export function factorRow(v: Real): Row {
  if (!R.isInt(v) || v.d.lte(0) || v.d.gte(1e10)) throw mathError()
  let n = v.d.toNumber()
  if (n === 1) return ['1']
  const out: Row = []
  const push = (r: Row, k: number) => {
    if (out.length) out.push('*')
    out.push(...r, ...(k > 1 ? [{ t: 'pow' as const, s: [digits(String(k))] }] : []))
  }
  for (let p = 2; p < 1000 && p * p <= n; p++) {
    let k = 0
    while (n % p === 0) (n /= p), k++
    if (k) push(digits(String(p)), k)
  }
  if (n > 1) push(n < 1000 || n < 1000 * 1000 ? digits(String(n)) : ['(', ...digits(String(n)), ')'], 1)
  return out
}

export function viewsOf(v: V.Value | Pair, f: Format): View[] {
  if (v.k === 'r') return realViews(v, f)
  if (v.k === 'c') return complexViews(v, f)
  if (v.k === 'p') return pairViews(v, f)
  throw new CalcError('Math ERROR')
}
