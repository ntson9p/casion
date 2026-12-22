import { describe, expect, it } from 'vitest'
import * as R from '../src/real.ts'
import * as X from '../src/exact.ts'

const n = (s: string) => R.literal(s)
const ex = (r: R.Real) => (r.x ? r.x.t.map(({ q, r: s }) => `${q.n}/${q.d}√${s}`).join('+') + (r.x.pi ? 'π' : '') : undefined)

describe('15-digit arithmetic', () => {
  it('keeps decimal fractions exact', () => {
    expect(R.sub(R.add(n('0.1'), n('0.2')), n('0.3')).d.toString()).toBe('0')
  })
  it('rounds everything to 15 digits', () => {
    expect(R.factorial(n('69')).d.toExponential()).toBe('1.71122452428141e+98')
    expect(R.real('1.23456789012345678').d.toString()).toBe('1.23456789012346')
  })
  it('overflows and underflows like the calculator', () => {
    expect(() => R.mul(n('1E99'), n('10'))).toThrow('Math ERROR')
    expect(R.mul(n('1E-99'), n('0.1')).d.toString()).toBe('0')
    expect(() => R.div(n('1'), n('0'))).toThrow('Math ERROR')
    expect(() => R.factorial(n('70'))).toThrow('Math ERROR')
  })
})

describe('exact results', () => {
  it('fractions', () => expect(ex(R.add(R.frac(n('2'), n('3')), R.frac(n('1'), n('2'))))).toBe('7/6√1'))
  it('roots combine and rationalise', () => {
    expect(ex(R.mul(R.sqrt(n('2')), n('3')))).toBe('3/1√2')
    expect(ex(R.div(R.add(n('2'), R.sqrt(n('2'))), R.add(n('1'), R.sqrt(n('2')))))).toBe('1/1√2')
  })
  it('trigonometry at multiples of 15°', () => {
    expect(ex(R.sin(n('75'), 'Deg'))).toBe('1/4√6+1/4√2')
    expect(ex(R.asin(R.div(R.sqrt(n('3')), n('2')), 'Rad'))).toBe('1/3√1π')
    expect(ex(R.cos(n('120'), 'Deg'))).toBe('-1/2√1')
    expect(() => R.tan(n('90'), 'Deg')).toThrow('Math ERROR')
  })
  it('odd roots of negative numbers', () => {
    expect(ex(R.pow(R.neg(n("27")), R.frac(n('1'), n('3'))))).toBe('-3/1√1')
    expect(() => R.sqrt(R.neg(n('1')))).toThrow('Math ERROR')
  })
  it('recurring decimals', () => expect(ex(R.recurring('1', '', '021'))).toBe('340/333√1'))
  it('recognises fractions and multiples of π in decimals', () => {
    expect(X.asRat(R.recognise(R.real('0.333333333333333').d))).toEqual({ n: 1n, d: 3n })
    expect(R.recognise(R.real('0.523598775598299').d)?.pi).toBe(1)
    expect(R.recognise(R.real('1.4142135623731').d)).toBeUndefined()
  })
})
