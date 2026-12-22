/**
 * Exact real numbers: sums of rational multiples of square roots, optionally times pi.
 * They let results appear as 2/3, (3+√57)/4 or 1/6 π instead of as decimals.
 */

/** A fraction in lowest terms with a positive denominator. */
export interface Rat {
  readonly n: bigint
  readonly d: bigint
}
export interface Term {
  readonly q: Rat
  /** Squarefree radicand; 1 for a plain rational term. */
  readonly r: number
}
export interface Exact {
  /** Terms by descending radicand; empty means zero. */
  readonly t: readonly Term[]
  /** Power of pi the whole sum is multiplied by. */
  readonly pi: 0 | 1
}

/** Beyond this the calculator's 15 digits could not hold the number, so exactness is dropped. */
const LIMIT = 10n ** 15n
const MAX_RADICAND = 1_000_000_000_000

const abs = (a: bigint) => (a < 0n ? -a : a)
export function gcdBig(a: bigint, b: bigint): bigint {
  a = abs(a)
  b = abs(b)
  while (b) [a, b] = [b, a % b]
  return a
}

/** Undefined when the fraction is too large to be worth keeping. */
export function rat(n: bigint, d = 1n): Rat | undefined {
  if (d === 0n) return undefined
  const g = gcdBig(n, d) || 1n
  n /= g
  d /= g
  if (d < 0n) {
    n = -n
    d = -d
  }
  return abs(n) >= LIMIT || d >= LIMIT ? undefined : { n, d }
}

export const ZERO: Exact = { t: [], pi: 0 }
export const fromRat = (q: Rat | undefined, pi: 0 | 1 = 0): Exact | undefined =>
  q && (q.n === 0n ? ZERO : { t: [{ q, r: 1 }], pi })
export const fromInt = (n: number | bigint): Exact | undefined => fromRat(rat(BigInt(n)))
export const PI_EXACT: Exact = { t: [{ q: { n: 1n, d: 1n }, r: 1 }], pi: 1 }

/** The rational value, or undefined if roots or pi are involved. */
export function asRat(x: Exact | undefined): Rat | undefined {
  if (!x) return undefined
  if (x.t.length === 0) return { n: 0n, d: 1n }
  return x.t.length === 1 && x.t[0].r === 1 && x.pi === 0 ? x.t[0].q : undefined
}
export const asInt = (x: Exact | undefined): bigint | undefined => {
  const q = asRat(x)
  return q && q.d === 1n ? q.n : undefined
}

function build(terms: Map<number, Rat>, pi: 0 | 1): Exact | undefined {
  const t = [...terms].filter(([, q]) => q.n !== 0n).map(([r, q]) => ({ q, r }))
  if (t.length === 0) return ZERO
  // A product of roots and pi has no display form on the calculator.
  if (pi && (t.length > 1 || t[0].r !== 1)) return undefined
  if (t.length > 4) return undefined
  return { t: t.sort((a, b) => b.r - a.r), pi }
}

export function add(a?: Exact, b?: Exact): Exact | undefined {
  if (!a || !b) return undefined
  if (a.t.length === 0) return b
  if (b.t.length === 0) return a
  if (a.pi !== b.pi) return undefined
  const m = new Map(a.t.map((x) => [x.r, x.q] as const))
  for (const { q, r } of b.t) {
    const o = m.get(r)
    const s = o ? rat(o.n * q.d + q.n * o.d, o.d * q.d) : q
    if (!s) return undefined
    m.set(r, s)
  }
  return build(m, a.pi)
}

export const neg = (a?: Exact): Exact | undefined =>
  a && { t: a.t.map(({ q, r }) => ({ q: { n: -q.n, d: q.d }, r })), pi: a.pi }

/** Write n as s² · r with r squarefree. */
export function squareParts(n: number): [number, number] | undefined {
  if (!Number.isSafeInteger(n) || n < 1 || n > MAX_RADICAND) return undefined
  let s = 1
  let r = n
  for (let p = 2; p * p <= r; p++) while (r % (p * p) === 0) [r, s] = [r / (p * p), s * p]
  return [s, r]
}

export function mul(a?: Exact, b?: Exact): Exact | undefined {
  if (!a || !b) return undefined
  if (a.t.length === 0 || b.t.length === 0) return ZERO
  if (a.pi + b.pi > 1) return undefined
  const m = new Map<number, Rat>()
  for (const x of a.t)
    for (const y of b.t) {
      const sq = x.r === 1 || y.r === 1 ? ([1, x.r * y.r] as [number, number]) : squareParts(x.r * y.r)
      if (!sq) return undefined
      const q = rat(x.q.n * y.q.n * BigInt(sq[0]), x.q.d * y.q.d)
      const o = m.get(sq[1])
      const s = q && o ? rat(o.n * q.d + q.n * o.d, o.d * q.d) : q
      if (!s) return undefined
      m.set(sq[1], s)
    }
  return build(m, (a.pi + b.pi) as 0 | 1)
}

export function inv(a?: Exact): Exact | undefined {
  if (!a || a.t.length === 0 || a.pi) return undefined
  if (a.t.length === 1) {
    // 1/(q√r) = √r/(q·r)
    const { q, r } = a.t[0]
    const c = rat(q.d, q.n * BigInt(r))
    return c && { t: [{ q: c, r }], pi: 0 }
  }
  if (a.t.length > 2) return undefined
  const conj: Exact = { t: [a.t[0], { q: { n: -a.t[1].q.n, d: a.t[1].q.d }, r: a.t[1].r }], pi: 0 }
  const norm = asRat(mul(a, conj))
  return norm && norm.n !== 0n ? mul(conj, fromRat(rat(norm.d, norm.n))) : undefined
}

export function div(a?: Exact, b?: Exact): Exact | undefined {
  if (!a || !b) return undefined
  // π/π and kπ/mπ are rational.
  if (b.pi) return a.pi ? div({ t: a.t, pi: 0 }, { t: b.t, pi: 0 }) : a.t.length === 0 ? ZERO : undefined
  return mul(a, inv(b))
}

/** Square root of a non-negative rational. */
export function sqrt(a?: Exact): Exact | undefined {
  const q = asRat(a)
  if (!q || q.n < 0n) return undefined
  if (q.n === 0n) return ZERO
  const p = q.n * q.d
  const sq = p <= BigInt(MAX_RADICAND) ? squareParts(Number(p)) : undefined
  const c = sq && rat(BigInt(sq[0]), q.d)
  return c && { t: [{ q: c, r: sq[1] }], pi: 0 }
}

/** Integer power, positive or negative. */
export function pow(a: Exact | undefined, n: number): Exact | undefined {
  if (!a || !Number.isInteger(n) || Math.abs(n) > 400) return undefined
  if (n < 0) return pow(inv(a), -n)
  let r = fromInt(1)
  for (let i = 0; i < n && r; i++) r = mul(r, a)
  return r
}

export const isNeg = (q: Rat) => q.n < 0n
export const same = (a?: Exact, b?: Exact): boolean => {
  const d = add(a, neg(b))
  return !!d && d.t.length === 0
}
