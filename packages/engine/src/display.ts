/** Rounding and number display settings: Fix, Sci and Norm. */
import type { Decimal } from 'decimal.js'

export interface Digits {
  mode: 'Fix' | 'Sci' | 'Norm'
  n: number
}

const exp10 = (d: Decimal) => (d.isZero() ? 0 : d.e)

/** The value as shown: digits, and a power of ten when needed. */
export function digitsOf(d: Decimal, g: Digits): { s: string; e?: number } {
  const sci = (n: number, trim: boolean) => {
    const r = d.toSignificantDigits(n)
    const e = exp10(r)
    let s = r.div(`1e${e}`).toFixed(n - 1)
    if (trim && s.includes('.')) s = s.replace(/\.?0+$/, '')
    return { s, e }
  }
  if (g.mode === 'Sci') return sci(g.n || 10, false)
  const r = d.toSignificantDigits(10)
  const e = exp10(r)
  if (e >= 10) return sci(10, true)
  if (g.mode === 'Fix') {
    const n = Math.min(g.n, 10 - Math.max(1, e + 1))
    const s = d.toFixed(n)
    return { s: /[1-9]/.test(s) ? s : s.replace('-', '') }
  }
  if (!r.isZero() && e < (g.n === 1 ? -2 : -9)) return sci(10, true)
  const s = r.toFixed(Math.min(12, Math.max(0, 9 - e)))
  return { s: s.includes('.') ? s.replace(/\.?0+$/, '') : s }
}

/** The number the display setting rounds to, as used by Rnd. */
export function roundTo(d: Decimal, g: Digits): Decimal {
  if (g.mode === 'Sci') return d.toSignificantDigits(g.n || 10)
  const r = d.toSignificantDigits(10)
  return g.mode === 'Fix' && exp10(r) < 10 ? r.toDecimalPlaces(g.n) : r
}
