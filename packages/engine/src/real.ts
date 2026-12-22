/** Real numbers as the calculator holds them: 15 decimal digits, plus an exact form when there is one. */
import { Decimal } from 'decimal.js'
import * as X from './exact.ts'
import type { Exact, Rat } from './exact.ts'
import { argError, mathError } from './errors.ts'

const cls = (precision: number) => Decimal.clone({ precision, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -999, toExpPos: 999, minE: -9e15, maxE: 9e15 })
export type DClass = typeof Decimal
/** The calculator's own arithmetic. */
export const D15 = cls(15)
/** The fx-880BTG calculates with 23 digits. */
export const D23 = cls(23)
/** For numerical derivatives, where cancellation would eat 15 digits. */
export const D34 = cls(34)
const W15 = cls(22)
const W23 = cls(31)
const W34 = cls(42)
/** Working precision for function evaluation, so results are right in every kept digit. */
const work = (C: DClass): DClass => (C === D15 ? W15 : C === D23 ? W23 : W34)

/** The arithmetic of the calculator now running; each machine sets it before it does anything. */
let BASE: DClass = D15
export const base = (): DClass => BASE
/** Run f with a calculator's own precision, then put the previous one back. */
export function withBase<T>(C: DClass, f: () => T): T {
  const old = BASE
  BASE = C
  try {
    return f()
  } finally {
    BASE = old
  }
}
/** Relative error below which a computed decimal counts as equal to a simple fraction. */
const noise = () => (BASE === D15 ? 2e-15 : 2e-22)

/** The values the calculator uses internally (user's guide, "Pi, natural logarithm base e"). */
const PI15 = new D15('3.14159265358980')
const E15 = new D15('2.71828182845904')
const PI23 = new D23('3.1415926535897932384626')
const E23 = new D23('2.7182818284590452353602')
const PI34 = new D34('3.14159265358979323846264338327950288')
const E34 = new D34('2.71828182845904523536028747135266250')
const PIW = new W34('3.14159265358979323846264338327950288419716939937511')
export const piOf = (C: DClass) => (C === D15 ? PI15 : C === D23 ? PI23 : PI34)
export const eOf = (C: DClass) => (C === D15 ? E15 : C === D23 ? E23 : E34)

/** How a value came about; decides whether it is first shown as a fraction, decimal or in degrees. */
export const FRAC = 1 // a fraction was entered
export const LIT = 2 // a decimal point was entered
export const DEC = 4 // made by division or a function
export const DMS = 8 // degrees, minutes, seconds

export interface Real {
  readonly k: 'r'
  readonly d: Decimal
  readonly x?: Exact
  readonly f: number
}

const MAX = new D15('1e100')
const MIN = new D15('1e-99')
function check(d: Decimal): Decimal {
  if (!d.isFinite() || d.abs().gte(MAX)) throw mathError()
  return d.abs().lt(MIN) ? (new (d.constructor as DClass)(0) as Decimal) : d
}

export function toDec(x: Exact, C: DClass = BASE): Decimal {
  const W = work(C)
  let s: Decimal = new W(0)
  for (const { q, r } of x.t) {
    let v: Decimal = new W(q.n.toString())
    if (r !== 1) v = v.times(new W(r).sqrt())
    s = s.plus(v.div(q.d.toString()))
  }
  if (x.pi) s = s.times(piOf(C).toString())
  return new C(s).toSignificantDigits(C.precision)
}

export const real = (d: Decimal | number | string, f = 0, C: DClass = BASE): Real => ({
  k: 'r',
  d: check(typeof d === 'string' ? new C(d).toSignificantDigits(C.precision) : new C(d)),
  f,
})
export const exact = (x: Exact, f = 0, C: DClass = BASE): Real => ({ k: 'r', d: check(toDec(x, C)), x, f })
export const int = (n: number | bigint, C: DClass = BASE): Real => {
  const x = X.fromInt(n)
  return x ? { k: 'r', d: new C(n.toString()), x, f: 0 } : real(n.toString(), 0, C)
}
/** Exact if possible, else the decimal. */
const pick = (x: Exact | undefined, d: () => Decimal, f: number, C: DClass): Real => (x ? exact(x, f, C) : { k: 'r', d: check(d()), f })
const round = (C: DClass, d: Decimal): Decimal => new C(d).toSignificantDigits(C.precision)
export const clsOf = (a: Real): DClass => a.d.constructor as DClass

/** Parse digits typed by the user: "12.5", "1.2E-3". */
export function literal(s: string, C: DClass = BASE): Real {
  const m = /^(\d*)(?:\.(\d*))?(?:E(-?\d+))?$/.exec(s)
  if (!m || (!m[1] && !m[2])) throw argError()
  const e = Number(m[3] ?? 0)
  const digits = (m[1] + (m[2] ?? '')).replace(/^0+(?=\d)/, '')
  const shift = e - (m[2]?.length ?? 0)
  const f = m[2] !== undefined || m[3] ? LIT : 0
  let x: Exact | undefined
  if (digits.length <= 15 && Math.abs(shift) <= 15) {
    const n = BigInt(digits)
    x = X.fromRat(shift >= 0 ? X.rat(n * 10n ** BigInt(shift)) : X.rat(n, 10n ** BigInt(-shift)))
  }
  return { k: 'r', d: check(new C(`${digits}e${shift}`).toSignificantDigits(C.precision)), x, f }
}

/** 1.2(34) = 1.2343434… */
export function recurring(whole: string, fixed: string, period: string, C: DClass = BASE): Real {
  if (period.length > 14) return literal(`${whole}.${fixed}${period.slice(0, 15)}`, C)
  const p = 10n ** BigInt(fixed.length)
  const nines = 10n ** BigInt(period.length) - 1n
  const n = BigInt(whole + fixed || '0') * nines + BigInt(period)
  const q = X.rat(n, p * nines)
  if (q) return exact(X.fromRat(q)!, 0, C)
  return { k: 'r', d: round(C, new (work(C))(n.toString()).div((p * nines).toString())), f: 0 }
}

// ---------------------------------------------------------------- arithmetic

export const isZero = (a: Real) => a.d.isZero()
export const isInt = (a: Real) => a.d.isInteger()
export const cmp = (a: Real, b: Real) => a.d.cmp(b.d)
export const neg = (a: Real): Real => ({ k: 'r', d: a.d.neg().plus(0), x: X.neg(a.x), f: a.f })
export const abs = (a: Real): Real => (a.d.isNeg() ? neg(a) : a)

const sumFlags = (a: Real, b: Real) => ((a.f | b.f) & 7) | (a.f & b.f & DMS) | ((a.f & DMS) && isZero(b) ? DMS : 0) | ((b.f & DMS) && isZero(a) ? DMS : 0)
/** When two inexact values cancel down to the last digit, the leftover is noise and becomes zero. */
function plus(a: Decimal, b: Decimal): Decimal {
  const s = a.plus(b)
  if (s.isZero() || a.isZero() || b.isZero()) return s
  const C = a.constructor as DClass
  return s.e < Math.max(a.e, b.e) - C.precision + 2 ? new C(0) : s
}
export const add = (a: Real, b: Real): Real => pick(X.add(a.x, b.x), () => plus(a.d, b.d), sumFlags(a, b), clsOf(a))
export const sub = (a: Real, b: Real): Real => add(a, neg(b))
export const mul = (a: Real, b: Real): Real => {
  const dms = (a.f & DMS) !== (b.f & DMS) ? DMS : 0
  return pick(X.mul(a.x, b.x), () => a.d.times(b.d), ((a.f | b.f) & 7) | dms, clsOf(a))
}
/** The ÷ key: an inexact quotient of whole numbers counts as a decimal in Linear Display. */
export function div(a: Real, b: Real): Real {
  if (isZero(b)) throw mathError()
  const dms = a.f & DMS && !(b.f & DMS) ? DMS : 0
  const r = pick(X.div(a.x, b.x), () => a.d.div(b.d), ((a.f | b.f) & 7) | dms, clsOf(a))
  return r.f & FRAC || isInt(r) ? r : { ...r, f: r.f | DEC }
}
/** The fraction key. */
export function frac(a: Real, b: Real): Real {
  const r = div(a, b)
  return { ...r, f: ((a.f | b.f) & (LIT | DEC)) | FRAC }
}
export const inv = (a: Real): Real => div(int(1, clsOf(a)), a)

/** x² and x³: zero is allowed. */
export const powInt2 = (a: Real, n: number): Real => (isZero(a) ? int(0, clsOf(a)) : powInt(a, n))
export function powInt(a: Real, n: number): Real {
  const C = clsOf(a)
  if (isZero(a)) {
    if (n <= 0) throw mathError()
    return int(0, C)
  }
  const f = (a.f & 7) | (n < 0 && !(a.f & FRAC) ? DEC : 0)
  return pick(X.pow(a.x, n), () => round(C, new (work(C))(a.d).pow(n)), f, C)
}

/** A simple rational equal to the exponent or index, used to decide roots of negative numbers. */
const smallRat = (a: Real): Rat | undefined => X.asRat(a.x) ?? toRational(a.d, 7)

export function pow(a: Real, b: Real): Real {
  const C = clsOf(a)
  if (isZero(a)) {
    if (b.d.lte(0)) throw mathError()
    return int(0, C)
  }
  if (isInt(b)) {
    const n = b.d.toNumber()
    if (Math.abs(n) <= 400) return powInt(a, n)
    if (!Number.isSafeInteger(n)) {
      if (a.d.abs().eq(1)) return int(1, C)
      throw mathError()
    }
    const sign = a.d.isNeg() && n % 2 !== 0
    const v = powDec(C, a.d.abs(), b.d)
    return real(sign ? v.neg() : v, DEC, C)
  }
  const q = smallRat(b)
  if (q && q.d === 2n && a.x && !a.d.isNeg()) {
    const x = X.pow(X.sqrt(a.x), Number(q.n))
    if (x) return exact(x, (a.f & 7) | DEC, C)
  }
  if (a.d.isNeg()) {
    if (!q || q.d % 2n === 0n) throw mathError()
    const v = pow(neg(a), b)
    return q.n % 2n === 0n ? v : neg(v)
  }
  if (q && q.d <= 99n && Math.abs(Number(q.n)) <= 99) {
    const r = exactRoot(a.x, Number(q.d))
    const x = X.pow(r, Number(q.n))
    if (x) return exact(x, (a.f & 7) | DEC, C)
  }
  return real(powDec(C, a.d, b.d), DEC, C)
}
function powDec(C: DClass, a: Decimal, b: Decimal): Decimal {
  const W = work(C)
  const l = new W(a).ln().times(new W(b))
  if (l.gte(231)) throw mathError()
  return l.lt(-300) ? new C(0) : round(C, l.exp())
}

/** n-th root of a rational that is a perfect n-th power. */
function exactRoot(x: Exact | undefined, n: number): Exact | undefined {
  const q = X.asRat(x)
  if (!q || q.n < 0n || n < 2) return undefined
  const root = (v: bigint) => {
    const r = BigInt(Math.round(Number(v) ** (1 / n)))
    return r ** BigInt(n) === v ? r : undefined
  }
  const a = root(q.n)
  const b = root(q.d)
  return a !== undefined && b !== undefined ? X.fromRat(X.rat(a, b)) : undefined
}

export function sqrt(a: Real): Real {
  if (a.d.isNeg()) throw mathError()
  const C = clsOf(a)
  return pick(X.sqrt(a.x), () => round(C, new (work(C))(a.d).sqrt()), (a.f & 7) | DEC, C)
}
/** Index-n root of y. */
export function root(n: Real, y: Real): Real {
  if (isZero(n)) throw mathError()
  const C = clsOf(y)
  if (isZero(y)) {
    if (n.d.isNeg()) throw mathError()
    return int(0, C)
  }
  if (n.d.eq(2)) return sqrt(y)
  if (y.d.isNeg()) {
    const q = smallRat(n)
    if (!q || q.n % 2n === 0n) throw mathError()
    const v = root(n, neg(y))
    return q.d % 2n === 0n ? v : neg(v)
  }
  const k = isInt(n) ? n.d.toNumber() : 0
  const x = k >= 2 && k <= 99 ? exactRoot(y.x, k) : undefined
  if (x) return exact(x, (y.f & 7) | DEC, C)
  const W = work(C)
  return real(round(C, new W(y.d).ln().div(new W(n.d)).exp()), DEC, C)
}

// ---------------------------------------------------------------- recognising decimals

/** The fraction with the fewest digits equal to d in all 15 digits, if numerator and denominator fit. */
export function toRational(d: Decimal, digits: number, tol = noise()): Rat | undefined {
  if (d.isZero()) return { n: 0n, d: 1n }
  const v = d.abs()
  if (v.gte('1e10') || v.lt('1e-10')) return undefined
  let x: Decimal = new W34(v)
  let [h0, h1, k0, k1] = [0n, 1n, 1n, 0n]
  for (let i = 0; i < 30; i++) {
    const a = x.floor()
    const ai = BigInt(a.toFixed(0))
    ;[h0, h1] = [h1, ai * h1 + h0]
    ;[k0, k1] = [k1, ai * k1 + k0]
    if (h1.toString().length + (k1 === 1n ? 0 : k1.toString().length) > digits) return undefined
    const err = new W34(h1.toString()).div(k1.toString()).minus(v).abs().div(v)
    if (err.lte(tol)) return { n: d.isNeg() ? -h1 : h1, d: k1 }
    const fr = x.minus(a)
    if (fr.isZero()) return undefined
    x = new W34(1).div(fr)
  }
  return undefined
}

/** An exact value for a computed decimal: a fraction, or a simple multiple of pi. */
export function recognise(d: Decimal, tol = noise()): Exact | undefined {
  const q = toRational(d, 9, tol)
  if (q) return X.fromRat(X.rat(q.n, q.d))
  if (d.abs().gte(1e6)) return undefined
  const p = toRational(new W34(d).div(PIW), 5, Math.max(tol, BASE === D15 ? 1e-14 : 1e-21))
  return p && p.n !== 0n ? X.fromRat(X.rat(p.n, p.d), 1) : undefined
}

// ---------------------------------------------------------------- functions

export type Angle = 'Deg' | 'Rad' | 'Gra'
const q = (n: number, d = 1): Rat => X.rat(BigInt(n), BigInt(d))!
const surd = (...t: [number, number, number][]): Exact => t.reduce<Exact>((s, [n, d, r]) => X.add(s, n ? { t: [{ q: q(n, d), r }], pi: 0 } : X.ZERO)!, X.ZERO)
/** sin of 0°, 15°, … 90°. */
const SIN: Exact[] = [X.ZERO, surd([1, 4, 6], [-1, 4, 2]), surd([1, 2, 1]), surd([1, 2, 2]), surd([1, 2, 3]), surd([1, 4, 6], [1, 4, 2]), surd([1, 1, 1])]
/** tan of 0°, 15°, … 75°. */
const TAN: Exact[] = [X.ZERO, surd([2, 1, 1], [-1, 1, 3]), surd([1, 3, 3]), surd([1, 1, 1]), surd([1, 1, 3]), surd([2, 1, 1], [1, 1, 3])]

const PER_DEG: Record<Angle, Rat> = { Deg: q(1), Rad: q(1, 180), Gra: q(10, 9) }
/** Exact angle in degrees, if it has one. */
function exactDeg(a: Real, u: Angle): Rat | undefined {
  if (!a.x) return undefined
  if (u === 'Rad') {
    if (a.x.t.length === 0) return q(0)
    return a.x.pi ? X.asRat(X.mul({ t: a.x.t, pi: 0 }, X.fromInt(180))) : undefined
  }
  const r = X.asRat(a.x)
  return r && (u === 'Deg' ? r : X.rat(r.n * 9n, r.d * 10n))
}
const degTo = (deg: number, u: Angle): Exact => X.mul(X.fromInt(deg), X.fromRat(PER_DEG[u], u === 'Rad' ? 1 : 0))!

/** Angle in radians at working precision, after removing whole turns. */
function radians(a: Real, u: Angle): Decimal {
  const W = work(clsOf(a))
  if (u === 'Rad') return new W(a.d)
  const half = u === 'Deg' ? 180 : 200
  return new W(new W34(a.d).mod(half * 2).times(PIW).div(half))
}
function trigRange(a: Real, u: Angle) {
  const lim = u === 'Deg' ? 9e9 : u === 'Rad' ? 157079632.7 : 1e10
  if (a.d.abs().gte(lim)) throw mathError()
}
/** In radians, a value that is k·π/2 to 15 digits is treated as exactly that. */
function quarterTurns(a: Real, u: Angle): number | undefined {
  const deg = exactDeg(a, u)
  if (deg) return deg.d === 1n && deg.n % 90n === 0n ? Number(((deg.n / 90n) % 4n + 4n) % 4n) : undefined
  if (u !== 'Rad' || isZero(a)) return undefined
  const k = new W34(a.d).div(PIW).times(2)
  const n = k.round()
  return !n.isZero() && k.minus(n).abs().div(n.abs()).lt(clsOf(a) === D15 ? 1e-14 : 1e-21) ? n.mod(4).plus(4).mod(4).toNumber() : undefined
}

const fnReal = (C: DClass, d: Decimal, f = DEC) => real(round(C, d), f, C)

export function sin(a: Real, u: Angle): Real {
  trigRange(a, u)
  const C = clsOf(a)
  const deg = exactDeg(a, u)
  if (deg && deg.d === 1n && deg.n % 15n === 0n) {
    let k = Number(((deg.n / 15n) % 24n + 24n) % 24n)
    const minus = k >= 12
    if (minus) k -= 12
    const v = SIN[k > 6 ? 12 - k : k]
    return exact(minus ? X.neg(v)! : v, DEC, C)
  }
  const t = quarterTurns(a, u)
  if (t !== undefined) return int([0, 1, 0, -1][t], C)
  return fnReal(C, radians(a, u).sin())
}
export function cos(a: Real, u: Angle): Real {
  trigRange(a, u)
  const C = clsOf(a)
  const deg = exactDeg(a, u)
  if (deg && deg.d === 1n && deg.n % 15n === 0n) return sin(exact(X.fromRat(X.rat(deg.n + 90n))!, 0, C), 'Deg')
  const t = quarterTurns(a, u)
  if (t !== undefined) return int([1, 0, -1, 0][t], C)
  return fnReal(C, radians(a, u).cos())
}
export function tan(a: Real, u: Angle): Real {
  trigRange(a, u)
  const C = clsOf(a)
  const deg = exactDeg(a, u)
  if (deg && deg.d === 1n && deg.n % 15n === 0n) {
    const k = Number(((deg.n / 15n) % 12n + 12n) % 12n)
    if (k === 6) throw mathError()
    return exact(k > 6 ? X.neg(TAN[12 - k])! : TAN[k], DEC, C)
  }
  const t = quarterTurns(a, u)
  if (t !== undefined) {
    if (t % 2) throw mathError()
    return int(0, C)
  }
  const r = radians(a, u)
  return fnReal(C, r.sin().div(r.cos()))
}

function fromRadians(C: DClass, r: Decimal, u: Angle): Real {
  return fnReal(C, u === 'Rad' ? r : new W34(r).times(u === 'Deg' ? 180 : 200).div(PIW))
}
const lookup = (table: Exact[], x: Exact | undefined) => (x ? table.findIndex((v) => X.same(v, x)) : -1)

export function asin(a: Real, u: Angle): Real {
  if (a.d.abs().gt(1)) throw mathError()
  if (a.d.isNeg()) return neg(asin(neg(a), u))
  const i = lookup(SIN, a.x)
  if (i >= 0) return exact(degTo(i * 15, u), DEC, clsOf(a))
  return fromRadians(clsOf(a), new (work(clsOf(a)))(a.d).asin(), u)
}
export function acos(a: Real, u: Angle): Real {
  if (a.d.abs().gt(1)) throw mathError()
  const i = lookup(SIN, abs(a).x)
  if (i >= 0) return exact(degTo(a.d.isNeg() ? 90 + i * 15 : 90 - i * 15, u), DEC, clsOf(a))
  return fromRadians(clsOf(a), new (work(clsOf(a)))(a.d).acos(), u)
}
export function atan(a: Real, u: Angle): Real {
  if (a.d.isNeg()) return neg(atan(neg(a), u))
  const i = lookup(TAN, a.x)
  if (i >= 0) return exact(degTo(i * 15, u), DEC, clsOf(a))
  return fromRadians(clsOf(a), new (work(clsOf(a)))(a.d).atan(), u)
}
/** Angle of the point (x, y), in (-180°, 180°]. */
export function atan2(y: Real, x: Real, u: Angle): Real {
  const C = clsOf(x)
  if (isZero(x) && isZero(y)) return int(0, C)
  if (isZero(x)) return exact(degTo(y.d.isNeg() ? -90 : 90, u), DEC, C)
  const a = atan(div(y, x), u)
  if (!x.d.isNeg()) return a
  const half = exact(degTo(180, u), 0, C)
  return y.d.isNeg() ? sub(a, half) : add(a, half)
}

export function hyp(name: 'sinh' | 'cosh' | 'tanh' | 'asinh' | 'acosh' | 'atanh', a: Real): Real {
  const C = clsOf(a)
  const v = a.d.abs()
  if ((name === 'sinh' || name === 'cosh') && v.gt('230.2585092')) throw mathError()
  if (name === 'asinh' && v.gt('4.999999999e99')) throw mathError()
  if (name === 'acosh' && (a.d.lt(1) || v.gt('4.999999999e99'))) throw mathError()
  if (name === 'atanh' && v.gt('0.9999999999')) throw mathError()
  if (name === 'tanh' && v.gt(60)) return int(a.d.isNeg() ? -1 : 1, C)
  const W = work(C)
  const w = new W(a.d)
  if (name === 'asinh' && v.gt(1e20)) {
    const r = new W(v).times(2).ln()
    return fnReal(C, a.d.isNeg() ? r.neg() : r)
  }
  if (name === 'acosh' && v.gt(1e20)) return fnReal(C, w.times(2).ln())
  return fnReal(C, w[name]())
}

export function ln(a: Real): Real {
  if (a.d.lte(0)) throw mathError()
  const C = clsOf(a)
  if (a.d.eq(eOf(C))) return int(1, C)
  return fnReal(C, new (work(C))(a.d).ln())
}
/** Logarithm to any base; base 10 when omitted. */
export function log(a: Real, b?: Real): Real {
  if (a.d.lte(0) || (b && (b.d.lte(0) || b.d.eq(1)))) throw mathError()
  const C = clsOf(a)
  const W = work(C)
  return fnReal(C, new W(a.d).ln().div(b ? new W(b.d).ln() : W.ln(10)))
}
export function exp(a: Real): Real {
  const C = clsOf(a)
  if (a.d.gt('230.2585092')) throw mathError()
  if (isZero(a)) return int(1, C)
  if (C !== D34 && a.d.eq(1)) return real(eOf(C), DEC, C)
  return a.d.lt(-300) ? int(0, C) : fnReal(C, new (work(C))(a.d).exp())
}
export function exp10(a: Real): Real {
  const C = clsOf(a)
  if (a.d.gt('99.99999999')) throw mathError()
  if (a.d.lt(-120)) return int(0, C)
  if (isInt(a)) return powInt(int(10, C), a.d.toNumber() || 0)
  return pow(int(10, C), a)
}

export function factorial(a: Real): Real {
  const C = clsOf(a)
  if (!isInt(a) || a.d.isNeg() || a.d.gt(69)) throw mathError()
  let r = 1n
  for (let i = 2n; i <= BigInt(a.d.toNumber()); i++) r *= i
  return int(r, C)
}
function choose(n: Real, r: Real, combos: boolean): Real {
  if (!isInt(n) || !isInt(r) || n.d.isNeg() || r.d.isNeg() || r.d.gt(n.d) || n.d.gte(1e10)) throw mathError()
  const C = clsOf(n)
  const W = work(C)
  let k = r.d.toNumber()
  const m = n.d.toNumber()
  if (combos) k = Math.min(k, m - k)
  let v: Decimal = new W(1)
  for (let i = 0; i < k; i++) {
    v = v.times(m - i)
    if (combos) v = v.div(i + 1)
    if (v.gte(MAX)) throw mathError()
  }
  return real(round(C, v.lt(1e18) ? v.round() : v), 0, C)
}
export const permutations = (n: Real, r: Real) => withInt(choose(n, r, false))
export const combinations = (n: Real, r: Real) => withInt(choose(n, r, true))
/** Attach the exact integer to a whole-number result. */
export const withInt = (a: Real): Real => (!a.x && isInt(a) && a.d.abs().lt(1e15) ? { ...a, x: X.fromInt(BigInt(a.d.toFixed(0))) } : a)

const bigOf = (a: Real) => {
  if (!isInt(a) || a.d.abs().gte(1e10)) throw mathError()
  return BigInt(a.d.toFixed(0))
}
export const gcd = (a: Real, b: Real): Real => int(X.gcdBig(bigOf(a), bigOf(b)), clsOf(a))
export function lcm(a: Real, b: Real): Real {
  const [x, y] = [bigOf(a), bigOf(b)]
  if (x < 0n || y < 0n) throw mathError()
  return x === 0n || y === 0n ? int(0, clsOf(a)) : withInt(real(((x / X.gcdBig(x, y)) * y).toString(), 0, clsOf(a)))
}
export const trunc = (a: Real): Real => withInt({ k: 'r', d: a.d.trunc().plus(0), f: 0 })
export const floor = (a: Real): Real => withInt({ k: 'r', d: a.d.floor().plus(0), f: 0 })
/** The same number at another precision. */
export const lift = (a: Real, C: DClass): Real => (clsOf(a) === C ? a : { k: 'r', d: a.x ? toDec(a.x, C) : new C(a.d).toSignificantDigits(C.precision), x: a.x, f: a.f })
/** Drop the exact form, keeping the decimal. */
export const decimalOnly = (d: Decimal): Real => ({ k: 'r', d: check(d), f: LIT })
