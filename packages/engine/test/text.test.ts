import { describe as group, expect, it } from 'vitest'
import { KEYS, KEYMAP, KEY_IDS, Machine, TextError, describe, keysFor, parseKeys, readText, rowText, toLinear, type OldKey } from '../src/index.ts'

/** Type an expression by pressing real keys, and read the result. */
const calc = (text: string, setup = '') => {
  const m = new Machine()
  m.type(parseKeys(setup)).type(keysFor(readText(text))).press('=')
  const s = describe(m.display())
  return s.result ?? s.error
}

group('typed maths', () => {
  it.each([
    ['1/2+1/3', '5/6'], ['2^10', '1024'], ['2^-3', '1/8'], ['2^3^2', '512'], ['-2^2', '-4'], ['(-2)^2', '4'], ['sqrt(8)', '2√2'], ['√2*√3', '√6'], ['cbrt(-27)', '-3'], ['root(5,32)', '2'],
    ['sin(30)', '1/2'], ['sin^-1(0.5)', '30'], ['arctan(1)', '45'], ['asinh(0)', '0'], ['log(1000)', '3'], ['log(2,8)', '3'], ['log2(1024)', '10'], ['ln(e)', '1'], ['e^2', '7.389056099'], ['e^(1+1)', '7.389056099'], ['exp(0)', '1'],
    ['|3-5|', '2'], ['abs(-3)', '3'], ['5!', '120'], ['10C4', '210'], ['nPr(10,4)', '5040'], ['gcd(28,35)', '7'], ['1.5e3', '1500'], ['6.02×10^23', '6.02×10^23'], ['2×10^(-3)', '1/500'], ['2pi', '2π'], ['0.(3)', '1/3'], ['0.1(6)', '1/6'],
    ['integral(x^2,0,3)', '9'], ['derivative(x^3,2)', '12'], ['sum(x,1,100)', '5050'], ['product(x,1,5)', '120'], ['2°30\'0"+0°30\'0"', '3°0′0″'], ['30°', '30'], ['50%', '1/2'], ['6/2(1+2)', '1'],
    ['5 cm->in', '250/127'], ['const(C0)', '299792458'], ['const(c0)', '299792458'], ['const(28)', '299792458'], ['me', '9.10938356×10^-31'], ['pol(1,1)', 'r=√2,θ=45'], ['5÷R2', '2,R=1'], ['floor(-3.5)', '-4'], ['7-3', '4'], ['7--3', '10'], ['2x', '0'], ['1/0', 'Math ERROR'],
  ])('%s = %s', (text, want) => expect(calc(text)).toBe(want))

  it('enters the same maths in Linear Display', () => {
    for (const t of ['1/2+1/3', '(1+2)/(3+4)', '2^(1+2)', 'root(3,8)+cbrt(27)', 'sqrt(x^2+9)', 'integral(x^2,0,3)', 'derivative(x^3,2)', 'sum(x,1,10)', 'log(2,8)', '|3-5|', 'e^2', '2^-3']) {
      const [math, line] = ['', 'SHIFT MODE 2'].map((setup) => {
        const m = new Machine().type(parseKeys(setup))
        m.type(keysFor(m.mathIn ? readText(t) : toLinear(readText(t)))).press('=')
        expect(describe(m.display()).error, t).toBeUndefined()
        return m.ans.k === 'r' ? m.ans.d.toNumber() : NaN
      })
      expect(line, t).toBeCloseTo(math, 10)
    }
  })

  it('explains what it cannot read', () => {
    expect(() => readText('sin 30')).toThrow('sin needs its argument in brackets')
    expect(() => readText('foo(2)')).toThrow(TextError)
    // Functions of the newer models, not i times the proton mass.
    expect(() => readText('imp(2+i)')).toThrow(TextError)
    expect(() => readText('(1+2')).toThrow('closing bracket')
    expect(() => readText('2 $ 3')).toThrow('"$"')
    expect(() => readText('gcd(4)')).toThrow('2 arguments')
  })
  it('keys reproduce the expression exactly', () => {
    for (const t of ['sqrt(x^2+1)/(1+cbrt(5))', 'integral(sin(x)^2,0,π)+3', 'root(3,sum(x,1,4))^2', 'log(2,abs(-8))-1']) {
      const m = new Machine().type(keysFor(readText(t)))
      const s = m.display().screen
      expect(s.k === 'calc' && rowText(s.expr)).toBe(rowText(readText(t)))
    }
  })
  it('the keyboard list covers every key once', () => {
    expect(KEYS.map((k) => k.id).sort()).toEqual([...KEY_IDS].sort())
    for (const k of KEYS) {
      const [plain, shift, alpha] = KEYMAP[k.id as OldKey]
      // SHIFT = shows a decimal at once; the keyboard has no legend for it.
      if (k.id !== '=') expect(!!k.shift, k.id).toBe(!!shift && shift !== plain)
      expect(!!k.alpha, k.id).toBe(!!alpha && alpha !== plain)
    }
  })
})
