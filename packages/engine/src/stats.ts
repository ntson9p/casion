/** Statistics, regressions and probability distributions. */
import { Decimal } from 'decimal.js'
import { base, decimalOnly, real, type Real } from './real.ts'
import { argError, mathError } from './errors.ts'

export type StatType = '1-VAR' | 'A+BX' | '_+CX²' | 'ln X' | 'e^X' | 'A•B^X' | 'A•X^B' | '1/X'
export const STAT_TYPES: StatType[] = ['1-VAR', 'A+BX', '_+CX²', 'ln X', 'e^X', 'A•B^X', 'A•X^B', '1/X']
export const STAT_TYPE_NAMES: Record<StatType, string> = {
  '1-VAR': 'one_variable', 'A+BX': 'linear', '_+CX²': 'quadratic', 'ln X': 'logarithmic', 'e^X': 'e_exponential', 'A•B^X': 'ab_exponential', 'A•X^B': 'power', '1/X': 'inverse',
}
export interface StatRow {
  x: Decimal
  y: Decimal
  f: Decimal
}

const W = Decimal.clone({ precision: 34 })
const w = (v: Decimal.Value) => new W(v)
const out = (v: Decimal): Real => real(new (base())(v).toSignificantDigits(base().precision))

export class Stats {
  type: StatType
  rows: StatRow[]
  private memo = new Map<string, Decimal>()

  constructor(type: StatType, rows: StatRow[]) {
    this.type = type
    this.rows = rows
  }

  private sum(px: number, py: number): Decimal {
    const key = `${px},${py}`
    let s = this.memo.get(key)
    if (!s) {
      s = this.rows.reduce((a, r) => a.plus(w(r.f).times(w(r.x).pow(px)).times(w(r.y).pow(py))), w(0))
      this.memo.set(key, s)
    }
    return s
  }
  get n() {
    return this.sum(0, 0)
  }
  private needN(k = 1) {
    if (this.n.lt(k)) throw mathError()
    return this.n
  }

  value(id: string): Real {
    const n = () => this.needN()
    const spread = (sx: Decimal, sxx: Decimal, sample: boolean, squared = false) => {
      const d = sample ? this.needN(2).minus(1) : n()
      if (d.lte(0)) throw mathError()
      const v = Decimal.max(0, sxx.minus(sx.times(sx).div(n()))).div(d)
      return out(squared ? v : v.sqrt())
    }
    const S: Record<string, () => Real> = {
      n: () => out(this.n),
      'Σx': () => out(this.sum(1, 0)), 'Σx²': () => out(this.sum(2, 0)), 'Σx³': () => out(this.sum(3, 0)), 'Σx⁴': () => out(this.sum(4, 0)),
      'Σy': () => out(this.sum(0, 1)), 'Σy²': () => out(this.sum(0, 2)), 'Σxy': () => out(this.sum(1, 1)), 'Σx²y': () => out(this.sum(2, 1)),
      'x̄': () => out(this.sum(1, 0).div(n())), 'ȳ': () => out(this.sum(0, 1).div(n())),
      'σx': () => spread(this.sum(1, 0), this.sum(2, 0), false), sx: () => spread(this.sum(1, 0), this.sum(2, 0), true),
      'σy': () => spread(this.sum(0, 1), this.sum(0, 2), false), sy: () => spread(this.sum(0, 1), this.sum(0, 2), true),
      'σ²x': () => spread(this.sum(1, 0), this.sum(2, 0), false, true), 's²x': () => spread(this.sum(1, 0), this.sum(2, 0), true, true),
      'σ²y': () => spread(this.sum(0, 1), this.sum(0, 2), false, true), 's²y': () => spread(this.sum(0, 1), this.sum(0, 2), true, true),
      Q1: () => this.quartile(1), Med: () => this.quartile(2), Q3: () => this.quartile(3),
      minX: () => this.ext('x', -1), maxX: () => this.ext('x', 1), minY: () => this.ext('y', -1), maxY: () => this.ext('y', 1),
      regA: () => out(this.reg().A), regB: () => out(this.reg().B), regC: () => out(this.reg().C ?? w(NaN)), regr: () => out(this.reg().r ?? w(NaN)), regr2: () => out(this.r2()),
    }
    const f = S[id]
    if (!f) throw mathError()
    return f()
  }
  /** Quartiles: the medians of the values below and above the median. */
  private quartile(q: 1 | 2 | 3): Real {
    const rows = this.rows.filter((r) => r.f.gt(0)).sort((a, b) => a.x.cmp(b.x))
    const n = this.needN()
    if (rows.some((r) => !r.f.isInteger())) throw mathError()
    const at = (i: Decimal) => {
      let s = w(0)
      for (const r of rows) if ((s = s.plus(r.f)).gte(i)) return w(r.x)
      return w(rows.at(-1)!.x)
    }
    const middle = (from: Decimal, k: Decimal) => {
      const h = k.div(2).floor()
      return k.mod(2).isZero() ? at(from.plus(h)).plus(at(from.plus(h).plus(1))).div(2) : at(from.plus(h).plus(1))
    }
    if (q === 2 || n.eq(1)) return out(middle(w(0), n))
    const half = n.div(2).floor()
    return out(q === 1 ? middle(w(0), half) : middle(n.minus(half), half))
  }
  private r2(): Decimal {
    const r = this.reg().r
    if (r) return r.times(r)
    // Share of the spread in y that the curve explains.
    const n = this.needN()
    const m = this.sum(0, 1).div(n)
    let [left, all] = [w(0), w(0)]
    for (const row of this.rows) {
      left = left.plus(w(row.y).minus(this.yHat(row.x).d).pow(2).times(row.f))
      all = all.plus(w(row.y).minus(m).pow(2).times(row.f))
    }
    return w(1).minus(left.div(all))
  }
  private ext(k: 'x' | 'y', s: number): Real {
    const v = this.rows.filter((r) => r.f.gt(0)).map((r) => r[k])
    if (!v.length) throw mathError()
    return out(v.reduce((a, b) => (b.cmp(a) === s ? b : a)))
  }

  /** Least-squares line through (u, v), where u and v are the transformed data. */
  private line(tx: (d: Decimal) => Decimal, ty: (d: Decimal) => Decimal) {
    const n = this.needN(2)
    let [u, v, uu, vv, uv] = [w(0), w(0), w(0), w(0), w(0)]
    for (const r of this.rows) {
      const a = tx(w(r.x))
      const b = ty(w(r.y))
      if (!a.isFinite() || !b.isFinite()) throw mathError()
      u = u.plus(a.times(r.f))
      v = v.plus(b.times(r.f))
      uu = uu.plus(a.times(a).times(r.f))
      vv = vv.plus(b.times(b).times(r.f))
      uv = uv.plus(a.times(b).times(r.f))
    }
    const [Suu, Svv, Suv] = [uu.minus(u.times(u).div(n)), vv.minus(v.times(v).div(n)), uv.minus(u.times(v).div(n))]
    if (Suu.lte(1e-22)) throw mathError()
    const B = Suv.div(Suu)
    const r = Svv.lte(0) ? w(NaN) : Suv.div(Suu.times(Svv).sqrt())
    return { A: v.minus(B.times(u)).div(n), B, r }
  }

  private fit?: { A: Decimal; B: Decimal; C?: Decimal; r?: Decimal }
  reg() {
    this.fit ??= this.compute()
    return this.fit
  }
  private compute(): { A: Decimal; B: Decimal; C?: Decimal; r?: Decimal } {
    const id = (d: Decimal) => d
    const ln = (d: Decimal) => d.ln()
    switch (this.type) {
      case '1-VAR': throw mathError()
      case 'A+BX': return this.line(id, id)
      case 'ln X': return this.line(ln, id)
      case '1/X': return this.line((d) => w(1).div(d), id)
      case 'e^X': {
        const l = this.line(id, ln)
        return { ...l, A: l.A.exp() }
      }
      case 'A•B^X': {
        const l = this.line(id, ln)
        return { ...l, A: l.A.exp(), B: l.B.exp() }
      }
      case 'A•X^B': {
        const l = this.line(ln, ln)
        return { ...l, A: l.A.exp() }
      }
      case '_+CX²': {
        const n = this.needN(3)
        const [x, y] = [this.sum(1, 0).div(n), this.sum(0, 1).div(n)]
        const x2 = this.sum(2, 0).div(n)
        const Sxx = this.sum(2, 0).minus(x.times(x).times(n))
        const Sxy = this.sum(1, 1).minus(x.times(y).times(n))
        const Sxx2 = this.sum(3, 0).minus(x.times(this.sum(2, 0)))
        const Sx2x2 = this.sum(4, 0).minus(x2.times(this.sum(2, 0)))
        const Sx2y = this.sum(2, 1).minus(x2.times(this.sum(0, 1)))
        const d = Sxx.times(Sx2x2).minus(Sxx2.times(Sxx2))
        if (d.abs().lte(1e-20)) throw mathError()
        const B = Sxy.times(Sx2x2).minus(Sx2y.times(Sxx2)).div(d)
        const C = Sx2y.times(Sxx).minus(Sxy.times(Sxx2)).div(d)
        return { A: y.minus(B.times(x)).minus(C.times(x2)), B, C }
      }
    }
  }

  yHat(x: Decimal): Real {
    const { A, B, C } = this.reg()
    const X = w(x)
    switch (this.type) {
      case 'A+BX': return out(A.plus(B.times(X)))
      case '_+CX²': return out(A.plus(B.times(X)).plus(C!.times(X).times(X)))
      case 'ln X': return out(A.plus(B.times(X.ln())))
      case 'e^X': return out(A.times(B.times(X).exp()))
      case 'A•B^X': return out(A.times(X.times(B.ln()).exp()))
      case 'A•X^B': return out(A.times(B.times(X.ln()).exp()))
      case '1/X': return out(A.plus(B.div(X)))
      default: throw mathError()
    }
  }
  xHat(y: Decimal, which: 1 | 2 = 1): Real {
    const { A, B, C } = this.reg()
    const Y = w(y)
    switch (this.type) {
      case 'A+BX': return out(Y.minus(A).div(B))
      case '_+CX²': {
        const disc = B.times(B).minus(C!.times(4).times(A.minus(Y)))
        if (disc.lt(0)) throw mathError()
        const s = disc.sqrt()
        return out((which === 1 ? s.minus(B) : s.neg().minus(B)).div(C!.times(2)))
      }
      case 'ln X': return out(Y.minus(A).div(B).exp())
      case 'e^X': return out(Y.ln().minus(A.ln()).div(B))
      case 'A•B^X': return out(Y.ln().minus(A.ln()).div(B.ln()))
      case 'A•X^B': return out(Y.ln().minus(A.ln()).div(B).exp())
      case '1/X': return out(B.div(Y.minus(A)))
      default: throw mathError()
    }
  }
  /** Standardised value for the normal distribution commands. */
  t(x: Decimal): Real {
    const s = this.value('σx').d
    if (s.isZero()) throw mathError()
    return out(w(x).minus(this.value('x̄').d).div(s))
  }
}

// ---------------------------------------------------------------- distributions

const SQRT2PI = Math.sqrt(2 * Math.PI)
/** Upper tail of the standard normal distribution, accurate to about 15 digits. */
function upper(z: number): number {
  if (z < 0) return 1 - upper(-z)
  if (z < 3) {
    // Series for the central area.
    let term = z
    let sum = z
    for (let k = 1; Math.abs(term) > 1e-18 * sum && k < 200; k++) {
      term *= (z * z) / (2 * k + 1)
      sum += term
    }
    return 0.5 - (sum * Math.exp((-z * z) / 2)) / SQRT2PI
  }
  // Continued fraction for the tail.
  let f = 0
  for (let k = 160; k > 0; k--) f = k / (z + f)
  return Math.exp((-z * z) / 2) / SQRT2PI / (z + f)
}
const num = (v: number): Real => {
  if (!Number.isFinite(v)) throw mathError()
  return decimalOnly(new (base())(v.toPrecision(15)))
}
export const normP = (t: number): Real => num(1 - upper(t))
export const normR = (t: number): Real => num(upper(t))
export const normQ = (t: number): Real => num(Math.abs(0.5 - upper(Math.abs(t))))

/**
 * P, Q and R of the newer models: five decimals, from the approximation in Abramowitz & Stegun 26.2.19.
 * It is the one that agrees with every example in both user's guides, including one where the exact value rounds the other way.
 */
export function normFive(id: 'P' | 'Q' | 'R', t: number): Real {
  const z = Math.abs(t)
  const tail = 0.5 * [0.0000053830, 0.0000488906, 0.0000380036, 0.0032776263, 0.0211410061, 0.0498673470, 1].reduce((s, k) => s * z + k) ** -16
  const v = id === 'Q' ? 0.5 - tail : (id === 'P') === t < 0 ? tail : 1 - tail
  return decimalOnly(new (base())(v.toFixed(5)))
}

export function normalPd(x: number, s: number, m: number): Real {
  if (s <= 0) throw mathError()
  return num(Math.exp(-(((x - m) / s) ** 2) / 2) / (s * SQRT2PI))
}
export function normalCd(lo: number, hi: number, s: number, m: number): Real {
  if (s <= 0) throw mathError()
  const [a, b] = [(lo - m) / s, (hi - m) / s]
  return num(Math.max(0, a > 0 ? upper(a) - upper(b) : upper(-b) - upper(-a)))
}
/** Left-tail inverse. */
export function inverseNormal(area: number, s: number, m: number): Real {
  if (s <= 0 || area <= 0 || area >= 1) throw mathError()
  const p = Math.min(area, 1 - area)
  let z = Math.sqrt(-2 * Math.log(p))
  z -= (2.515517 + 0.802853 * z + 0.010328 * z * z) / (1 + 1.432788 * z + 0.189269 * z * z + 0.001308 * z ** 3)
  for (let i = 0; i < 20; i++) {
    const e = (upper(z) - p) / (Math.exp((-z * z) / 2) / SQRT2PI)
    z += e / (1 - (z * e) / 2)
    if (Math.abs(e) < 1e-15 * Math.max(1, z)) break
  }
  if (p === 0.5) z = 0
  return num(m + s * (area < 0.5 ? -z : z))
}

const count = (v: Decimal) => {
  if (!v.isInteger() || v.isNeg()) throw argError()
  return v.toNumber()
}
function binomialTerm(x: number, n: number, p: number): number {
  if (p === 0) return x === 0 ? 1 : 0
  if (p === 1) return x === n ? 1 : 0
  if (n < 1000) {
    let v = 1
    // Interleave the factors so that nothing overflows.
    let [i, j] = [0, 0]
    while (i < x || j < n - x) {
      if (i < x && (v < 1 || j >= n - x)) v *= ((n - i) / (x - i)) * p, i++
      else v *= 1 - p, j++
    }
    return v
  }
  if (x === 0) return Math.exp(n * Math.log1p(-p))
  if (x === n) return Math.exp(n * Math.log(p))
  return Math.exp(stirling(n) - stirling(x) - stirling(n - x) - deviance(x, n * p) - deviance(n - x, n * (1 - p))) * Math.sqrt(n / (2 * Math.PI * x * (n - x)))
}
/** What Stirling's formula leaves out of ln(k!). */
function stirling(k: number): number {
  if (k < 16) {
    let f = 1
    for (let i = 2; i <= k; i++) f *= i
    return Math.log(f) - (k * Math.log(k) - k + Math.log(2 * Math.PI * k) / 2)
  }
  return (1 / 12 - (1 / 360 - (1 / 1260 - 1 / 1680 / k ** 2) / k ** 2) / k ** 2) / k
}
/** x·ln(x/m) + m − x without losing digits where x is close to m (Loader's method). */
function deviance(x: number, m: number): number {
  if (Math.abs(x - m) > 0.1 * (x + m)) return x * Math.log(x / m) + m - x
  const v = (x - m) / (x + m)
  let sum = (x - m) * v
  let e = 2 * x * v
  for (let j = 1; j < 100; j++) {
    e *= v * v
    const next = sum + e / (2 * j + 1)
    if (next === sum) break
    sum = next
  }
  return sum
}
export function binomial(x: Decimal, n: Decimal, p: Decimal, cumulative: boolean): Real {
  const [X, N, P] = [count(x), count(n), p.toNumber()]
  if (P < 0 || P > 1) throw argError()
  if (N > 1e6) throw mathError()
  if (!cumulative) return num(X > N ? 0 : binomialTerm(X, N, P))
  let s = 0
  for (let i = 0; i <= Math.min(X, N); i++) s += binomialTerm(i, N, P)
  return num(Math.min(1, s))
}
export function poisson(x: Decimal, mu: Decimal, cumulative: boolean): Real {
  const [X, M] = [count(x), mu.toNumber()]
  if (M < 0) throw argError()
  if (X > 1e6) throw mathError()
  const term = (k: number) => {
    if (M === 0) return k ? 0 : 1
    if (k > 170 || M > 700) return k ? Math.exp(-stirling(k) - deviance(k, M)) / Math.sqrt(2 * Math.PI * k) : Math.exp(-M)
    let v = Math.exp(-M / 2)
    for (let i = 1; i <= k; i++) v *= M / i
    return v * Math.exp(-M / 2)
  }
  if (!cumulative) return num(term(X))
  // Add from the largest term outwards until nothing more counts.
  const top = Math.min(X, Math.floor(M))
  let s = 0
  for (let i = top, t = term(top); i >= 0 && t > s * 1e-18; i--) (s += t), (t *= i / M)
  for (let i = top + 1, t = term(top); i <= X; i++) {
    t *= M / i
    if (t < s * 1e-18) break
    s += t
  }
  return num(Math.min(1, s))
}
