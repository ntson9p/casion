/** EQN, INEQ and RATIO: closed-form solutions, exact wherever the coefficients allow. */
import { Decimal } from 'decimal.js'
import * as R from './real.ts'
import * as X from './exact.ts'
import type { Real } from './real.ts'
import * as V from './values.ts'
import { CalcError, mathError } from './errors.ts'

export type Root = Real | V.Cx
export type LinearResult = Real[] | 'none' | 'infinite'

/** Solve n equations in n unknowns; each row holds the coefficients then the constant. */
export function linear(rows: Real[][]): LinearResult {
  const m = rows.map((r) => [...r])
  const n = m.length
  let rank = 0
  const pivots: number[] = []
  for (let c = 0; c < n && rank < n; c++) {
    let p = -1
    for (let r = rank; r < n; r++) if (!tiny(m[r][c], rows) && (p < 0 || m[r][c].d.abs().gt(m[p][c].d.abs()))) p = r
    if (p < 0) continue
    ;[m[rank], m[p]] = [m[p], m[rank]]
    const k = m[rank][c]
    for (let r = 0; r < n; r++) {
      if (r === rank || R.isZero(m[r][c])) continue
      const f = R.div(m[r][c], k)
      for (let j = c; j <= n; j++) m[r][j] = j === c ? R.int(0) : R.sub(m[r][j], R.mul(f, m[rank][j]))
    }
    pivots.push(c)
    rank++
  }
  if (rank < n) return m.slice(rank).some((r) => !tiny(r[n], rows)) ? 'none' : 'infinite'
  return m.map((r, i) => plain(R.div(r[n], r[pivots[i]])))
}
const tiny = (v: Real, rows: Real[][]) => R.isZero(v) || (!v.x && v.d.abs().lt(rows.flat().reduce((s, x) => Math.max(s, Math.abs(x.d.toNumber())), 0) * 1e-13))
/** Clear the display flags: solutions open in fraction form in Linear Display only when entered so. */
const plain = (v: Real): Real => ({ ...v, f: R.DEC })

export interface QuadraticResult {
  roots: Root[]
  /** Turning point. */
  x: Real
  y: Real
  kind: 'Minimum' | 'Maximum'
}

export function quadratic(a: Real, b: Real, c: Real): QuadraticResult {
  if (R.isZero(a)) throw mathError()
  const two = R.mul(R.int(2), a)
  const mid = R.div(R.neg(b), two)
  const disc = R.sub(R.mul(b, b), R.mul(R.int(4), R.mul(a, c)))
  const y = R.div(R.neg(disc), R.mul(R.int(4), a))
  let roots: Root[]
  if (R.isZero(disc)) roots = [plain(mid)]
  else {
    const s = R.div(R.sqrt(R.abs(disc)), two)
    if (disc.d.isNeg()) roots = [V.cx(mid, s), V.cx(mid, R.neg(s))]
    else if (s.x && mid.x) roots = [plain(R.add(mid, s)), plain(R.sub(mid, s))]
    else {
      // Avoid cancellation: get the smaller root from the product of the roots.
      const q = b.d.isNeg() !== a.d.isNeg() ? R.add(mid, R.abs(s)) : R.sub(mid, R.abs(s))
      const other = R.isZero(q) ? R.int(0) : R.div(R.div(c, a), q)
      const [hi, lo] = q.d.gt(other.d) ? [q, other] : [other, q]
      roots = a.d.isNeg() ? [plain(lo), plain(hi)] : [plain(hi), plain(lo)]
    }
  }
  return { roots, x: plain(mid), y: plain(y), kind: a.d.isNeg() ? 'Maximum' : 'Minimum' }
}

const horner = (k: Decimal[], x: Decimal) => k.reduce((s, c) => s.times(x).plus(c), new R.D34(0) as Decimal)

/** One real root of a cubic, the leftmost when there are three. */
function leftmost(k: Decimal[]): Decimal {
  const C = R.D34
  const [a, b, c, d] = k
  // Cauchy bound, then Newton from the left converges monotonically to the leftmost root
  // unless there is a single root to the right of the turning points.
  let x: Decimal = Decimal.max(b.div(a).abs(), c.div(a).abs(), d.div(a).abs()).plus(1).neg()
  const dk = [a.times(3), b.times(2), c]
  for (let i = 0; i < 400; i++) {
    const s = horner(dk, x)
    if (s.isZero()) {
      x = x.plus('0.12345')
      continue
    }
    const step: Decimal = horner(k, x).div(s)
    x = new C(x.minus(step))
    if (step.abs().lte(x.abs().times('1e-31')) || step.abs().lt('1e-60')) return x
  }
  // Bisection as a last resort.
  let [lo, hi]: [Decimal, Decimal] = [new C('-1e20'), new C('1e20')]
  for (let i = 0; i < 400; i++) {
    const m = lo.plus(hi).div(2)
    if (horner(k, m).isNeg() === horner(k, lo).isNeg()) lo = m
    else hi = m
  }
  return lo
}

export function cubic(a: Real, b: Real, c: Real, d: Real): Root[] {
  if (R.isZero(a)) throw mathError()
  const k = [a, b, c, d]
  const rational = k.every((v) => X.asRat(v.x))
  // Look for a rational root, so the other two come out exactly.
  let r: Real | undefined
  if (R.isZero(d)) r = R.int(0)
  else if (rational) {
    const wide = k.map((v) => R.lift(v, R.D34).d)
    // Repeated roots converge slowly, so looser guesses are tried too; every guess is checked exactly.
    for (const [g, tol] of numericRoots(wide).flatMap((g) => [1e-13, 1e-9, 1e-6].map((t) => [g, t] as const))) {
      const q = R.toRational(new (R.base())(g).toSignificantDigits(15), 12, tol)
      const cand = q && R.exact(X.fromRat(q)!)
      if (cand && R.isZero(k.reduce((s, v) => R.add(R.mul(s, cand), v), R.int(0)))) {
        r = cand
        break
      }
    }
  }
  let roots: Root[]
  if (r) {
    const b1 = R.add(R.mul(a, r), b)
    const c1 = R.add(R.mul(b1, r), c)
    roots = [plain(r), ...quadratic(a, b1, c1).roots]
  } else {
    const wide = k.map((v) => R.lift(v, R.D34).d)
    const x = leftmost(wide)
    const b1 = wide[0].times(x).plus(wide[1])
    const c1 = b1.times(x).plus(wide[2])
    const w = (v: Decimal) => R.real(new R.D34(v), 0, R.D34)
    const small = (v: Real) => ({ ...R.real(new (R.base())(v.d).toSignificantDigits(R.base().precision), R.DEC), ...(v.x ? { x: v.x } : {}) })
    const q = quadratic(w(wide[0]), w(b1), w(c1)).roots
    roots = [small(w(x)), ...q.map((v) => (v.k === 'c' ? V.cx(small(v.re), small(v.im)) : small(v)))]
  }
  const real = roots.filter((v): v is Real => v.k === 'r')
  const distinct = real.filter((v, i) => real.findIndex((u) => u.d.eq(v.d)) === i)
  // The leftmost real root comes first, then the others from the largest down.
  distinct.sort((p, q) => q.d.cmp(p.d))
  if (distinct.length > 1) distinct.unshift(distinct.pop()!)
  return [...distinct, ...roots.filter((v) => v.k === 'c')]
}
function numericRoots(k: Decimal[]): Decimal[] {
  const x = leftmost(k)
  const b1 = k[0].times(x).plus(k[1])
  const c1 = b1.times(x).plus(k[2])
  const disc = b1.times(b1).minus(k[0].times(c1).times(4))
  if (disc.lt('-1e-20')) return [x]
  const s = Decimal.max(disc, 0).sqrt()
  return [x, b1.neg().plus(s).div(k[0].times(2)), b1.neg().minus(s).div(k[0].times(2))]
}

// ---------------------------------------------------------------- inequalities

export type Rel = '>' | '<' | '≥' | '≤'
export interface Inequality {
  /** 'all', 'none', or pieces such as X<A, A<X<B, X=A, B≤X with values. */
  pieces: 'all' | 'none' | { lo?: Real; hi?: Real; eq?: Real }[]
  strict: boolean
}

export function inequality(coef: Real[], rel: Rel): Inequality {
  const roots = (coef.length === 3 ? quadratic(coef[0], coef[1], coef[2]).roots : cubic(coef[0], coef[1], coef[2], coef[3]))
    .filter((v): v is Real => v.k === 'r')
    .sort((p, q) => p.d.cmp(q.d))
  const strict = rel === '>' || rel === '<'
  const want = rel === '>' || rel === '≥' ? 1 : -1
  const at = (x: Decimal) => {
    const v = horner(coef.map((c) => new R.D34(c.d)), new R.D34(x))
    return v.isNeg() ? -1 : 1
  }
  const n = roots.length
  if (!n) return { strict, pieces: at(new R.D34(0)) === want ? 'all' : 'none' }
  const good: boolean[] = []
  for (let i = 0; i <= n; i++) {
    const x = i === 0 ? roots[0].d.minus(1) : i === n ? roots[n - 1].d.plus(1) : roots[i - 1].d.plus(roots[i].d).div(2)
    good.push(at(x) === want)
  }
  const pieces: { lo?: Real; hi?: Real; eq?: Real }[] = []
  for (let i = 0; i <= n; i++) {
    if (good[i]) {
      const lo = i ? roots[i - 1] : undefined
      const hi = i < n ? roots[i] : undefined
      const last = pieces.at(-1)
      // With ≤ and ≥ the root itself belongs to the solution, so neighbours join up.
      if (!strict && last && last.hi && lo && last.hi === lo) last.hi = hi
      else pieces.push({ lo, hi })
    } else if (!strict && i > 0 && !good[i - 1]) pieces.push({ eq: roots[i - 1] })
  }
  if (!pieces.length) return { strict, pieces: 'none' }
  if (pieces.length === 1 && !pieces[0].lo && !pieces[0].hi && !pieces[0].eq) return { strict, pieces: 'all' }
  return { strict, pieces }
}

export function ratio(kind: 1 | 2, a: Real, b: Real, c: Real): Real {
  if ([a, b, c].some(R.isZero)) throw new CalcError('Math ERROR')
  return kind === 1 ? R.div(R.mul(a, c), b) : R.div(R.mul(b, c), a)
}
