/** Worked examples from the fx-570VN PLUS (2nd edition) user's guide, replayed key by key. */
import { describe as group, expect, it } from 'vitest'
import { Machine, describe, parseKeys } from '../src/index.ts'

const LINE = 'SHIFT MODE 2 '
const run = (keys: string, m = new Machine()) => m.type(parseKeys(keys))
const seen = (m: Machine) => describe(m.display())
/** Type the keys on a fresh calculator and read the result. */
const res = (keys: string, m?: Machine) => {
  const s = seen(run(keys, m))
  return s.result ?? s.error ?? s.lines.join(' / ')
}
const top = (m: Machine) => seen(m).lines[0]
/** Follow one calculator through several steps, checking the result after each. */
const steps = (start: string, ...rest: [string, string][]) => {
  const m = run(start)
  for (const [keys, want] of rest) expect(res(keys, m), keys).toBe(want)
  return m
}

group('basic calculations', () => {
  it('history and replay', () => {
    steps('', ['1+1=', '2'], ['2+2=', '4'], ['3+3=', '6'], ['UP', '4'], ['UP', '2'], ['DOWN', '4'])
    steps('', ['4*3+2=', '14'], ['LEFT DEL DEL -7=', '5'])
  })
  it('degrees, minutes, seconds', () => {
    steps('', ['2 DMS 20 DMS 30 DMS + 0 DMS 39 DMS 30 DMS =', '3°0′0″'])
    steps('', ['2 DMS 15 DMS 18 DMS =', '2°15′18″'], ['DMS', '2.255'], ['DMS', '2°15′18″'])
  })
  it('engineering notation', () => {
    steps('', ['1234 =', '1234'], ['ENG', '1.234×10^3'], ['ENG', '1234×10^0'])
    steps('', ['123 =', '123'], ['SHIFT ENG', '0.123×10^3'], ['SHIFT ENG', '0.000123×10^6'])
  })
  it('fractions', () => {
    expect(res('2 FRAC 3 RIGHT + 1 FRAC 2 =')).toBe('7/6')
    expect(res('FRAC 2 DOWN 3 RIGHT + FRAC 1 DOWN 2 =')).toBe('7/6')
    expect(res(LINE + '2 FRAC 3 + 1 FRAC 2 =')).toBe('7⌟6')
    expect(res('4 - SHIFT FRAC 3 RIGHT 1 DOWN 2 =')).toBe('1/2')
    expect(res(LINE + '4 - 3 FRAC 1 FRAC 2 =')).toBe('1⌟2')
  })
  it('Ans, PreAns and variables', () => {
    steps(LINE, ['3*4=', '12'], ['/30=', '0.4'])
    steps('', ['123+456=', '579'], ['789 - ANS =', '210'])
    const m = steps('', ['1=', '1'], ['1=', '1'], ['ANS + ALPHA ANS =', '2'], ['=', '3'], ['=', '5'])
    expect(top(m)).toBe('Ans+PreAns')
    steps('', ['3+5 SHIFT RCL NEG', '8'], ['ALPHA NEG *10=', '80'], ['RCL NEG', '8'], ['0 SHIFT RCL NEG', '0'], ['RCL NEG', '0'])
    steps('', ['0 SHIFT RCL M+', '0'], ['10*5 M+', '50'], ['10+5 SHIFT M+', '15'], ['RCL M+', '35'])
  })
  it('multi-statements and percentages', () => {
    steps('', ['3+3 ALPHA INT 3*3=', '6'], ['=', '9'])
    expect(res('150*20 SHIFT ( =')).toBe('30')
    expect(res('660/880 SHIFT ( =')).toBe('75')
    expect(res('2500+2500*15 SHIFT ( =')).toBe('2875')
    expect(res('3500-3500*25 SHIFT ( =')).toBe('2625')
  })
  it('prime factors', () => {
    steps('', ['1014=', '1014'], ['SHIFT DMS', '2×3×13^2'], ['SHIFT DMS', '1014'])
    steps('', ['4104676=', '4104676'], ['SHIFT DMS', '2^2×(1026169)'])
    expect(res('1 FRAC 3 = SHIFT DMS')).toBe('Math ERROR')
  })
  it('recurring decimals', () => {
    steps('', ['1. ALPHA SQRT 021 RIGHT + 2. ALPHA SQRT 312 =', '10/3'], ['SD', '3.(3)'])
    steps('', ['1 FRAC 7 =', '1/7'], ['SD', '0.(142857)'], ['SD', '0.1428571429'], ['SD', '1/7'])
    steps('', ['1/7 SHIFT =', '0.1428571429'], ['SD', '1/7'], ['SD', '0.(142857)'], ['SD', '0.1428571429'])
    steps(LINE, ['1 FRAC 7 =', '1⌟7'], ['SD', '0.(142857)'], ['SD', '0.1428571429'], ['SD', '1⌟7'])
    steps(LINE, ['1/7=', '0.1428571429'], ['SD', '1⌟7'], ['SD', '0.(142857)'], ['SD', '0.1428571429'])
    expect(res('0. ALPHA SQRT 3 RIGHT + 0. ALPHA SQRT 45 = SD')).toBe('0.(78)')
    expect(res('1. ALPHA SQRT 6 RIGHT + 2. ALPHA SQRT 8 = SD')).toBe('4.(5)')
    expect(res('12345 FRAC 99999 = SD')).toBe('0.(12345)')
  })
  it('division with remainder', () => {
    expect(res('5 ALPHA FRAC 2=')).toBe('2,R=1')
    expect(seen(run(LINE + '5 ALPHA FRAC 2=')).lines).toEqual(['5÷R2', '2', 'R=1'])
    steps('', ['5 ALPHA FRAC 2 SHIFT RCL )', '2,R=1'], ['RCL )', '2'])
    expect(res('10+17 ALPHA FRAC 6=')).toBe('12')
    expect(res('NEG 5 ALPHA FRAC 2 =')).toBe('-5/2')
    expect(res('20000000000 ALPHA FRAC 17 =')).toBe('1176470588')
  })
  it('S⇔D', () => {
    steps('', ['SHIFT EXP / 6 =', '(1/6)π'], ['SD', '0.5235987756'], ['SD', '(1/6)π'])
    steps('', ['( SQRT 2 RIGHT + 2 ) * SQRT 3 =', '√6+2√3'], ['SD', '5.913591358'])
    steps(LINE, ['1/5=', '0.2'], ['SD', '1⌟5'])
    steps(LINE, ['1-4 FRAC 5 =', '1⌟5'], ['SD', '0.2'])
  })
})

group('setup', () => {
  it('number formats', () => {
    expect(res(LINE + 'SHIFT MODE 63 100/7=')).toBe('14.286')
    expect(res(LINE + 'SHIFT MODE 62 100/7=')).toBe('14.29')
    expect(res(LINE + 'SHIFT MODE 75 1/7=')).toBe('1.4286×10^-1')
    expect(res(LINE + 'SHIFT MODE 74 1/7=')).toBe('1.429×10^-1')
    expect(res(LINE + 'SHIFT MODE 70 1/7=')).toBe('1.428571429×10^-1')
    expect(res(LINE + '1/200=')).toBe('5×10^-3')
    expect(res(LINE + 'SHIFT MODE 82 1/200=')).toBe('0.005')
    expect(res('1/200=')).toBe('1/200')
    expect(res('SHIFT MODE 1 2 1/200=')).toBe('5×10^-3')
  })
  it('clearing', () => {
    const m = run(LINE + '5 SHIFT RCL NEG SHIFT 9 1 = AC')
    expect(res('1/2=', m)).toBe('1/2')
    expect(res('RCL NEG', m)).toBe('5')
    expect(res('SHIFT 9 2 = AC RCL NEG', m)).toBe('0')
  })
  it('decimal comma', () => expect(res('SHIFT MODE DOWN 7 2 SHIFT + 1.5 SHIFT ) 2 ) = SD')).toBe('r=2,5;θ=53,13010235'))
})

group('functions', () => {
  it('absolute value and angle units', () => {
    expect(res('SHIFT HYP 2-7 RIGHT *2=')).toBe('10')
    expect(res(LINE + 'SHIFT HYP 2-7)*2=')).toBe('10')
    expect(res('( SHIFT EXP / 2 ) SHIFT ANS 2 =')).toBe('90')
    expect(res('50 SHIFT ANS 3 =')).toBe('45')
  })
  it('sums and products', () => {
    expect(res('SHIFT LOGAB ALPHA ) + 1 RIGHT 1 RIGHT 5 =')).toBe('20')
    expect(res(LINE + 'SHIFT LOGAB ALPHA ) + 1 SHIFT ) 1 SHIFT ) 5 ) =')).toBe('20')
    expect(res('ALPHA LOGAB ALPHA ) + 1 RIGHT 1 RIGHT 5 =')).toBe('720')
    expect(res(LINE + 'ALPHA LOGAB ALPHA ) + 1 SHIFT ) 1 SHIFT ) 5 ) =')).toBe('720')
  })
  it('Pol and Rec', () => {
    expect(res('SHIFT + SQRT 2 RIGHT SHIFT ) SQRT 2 RIGHT ) =')).toBe('r=2,θ=45')
    expect(seen(run(LINE + 'SHIFT + SQRT 2 ) SHIFT ) SQRT 2 ) ) =')).lines.slice(1)).toEqual(['r=2', 'θ=45'])
    const m = run('SHIFT - SQRT 2 RIGHT SHIFT ) 45 ) =')
    expect(seen(m).result).toBe('X=1,Y=1')
    expect(res('RCL SD', m)).toBe('1')
  })
  it('derivatives', () => {
    expect(res('SHIFT MODE 4 SHIFT INT SIN ALPHA ) ) RIGHT FRAC SHIFT EXP RIGHT 2 =')).toBe('0')
    expect(res(LINE + 'SHIFT MODE 4 SHIFT INT SIN ALPHA ) ) SHIFT ) SHIFT EXP FRAC 2 ) =')).toBe('0')
    expect(res(LINE + 'SHIFT INT 3 ALPHA ) SQ - 5 ALPHA ) + 2 SHIFT ) 2 SHIFT ) 1 EXP NEG 12 ) =')).toBe('7')
  })
  it('integrals', () => {
    expect(res('INT LN ALPHA ) ) RIGHT 1 RIGHT ALPHA EXP =')).toBe('1')
    expect(res(LINE + 'INT LN ALPHA ) ) SHIFT ) 1 SHIFT ) ALPHA EXP ) =')).toBe('1')
    expect(res(LINE + 'INT 1 / ALPHA ) SQ SHIFT ) 1 SHIFT ) 5 SHIFT ) 1 EXP NEG 7 ) =')).toBe('0.8')
    expect(res('SHIFT MODE 4 INT ( SIN ALPHA ) ) + COS ALPHA ) ) ) SQ RIGHT 0 UP SHIFT EXP =')).toBe('π')
  })
  it('exponentials, factorials, GCD, LCM', () => {
    expect(res('SHIFT MODE 73 SHIFT LN 5 RIGHT * 2 =')).toBe('2.97×10^2')
    expect(res(LINE + 'SHIFT MODE 73 SHIFT LN 5 ) * 2 =')).toBe('2.97×10^2')
    expect(res('(5+3) SHIFT INV =')).toBe('40320')
    expect(res('ALPHA * 28 SHIFT ) 35 ) =')).toBe('7')
    expect(res('ALPHA / 9 SHIFT ) 15 ) =')).toBe('45')
  })
  it('hyperbolic, Int and Intg', () => {
    expect(res('HYP 1 1 ) =')).toBe('1.175201194')
    expect(res('HYP 5 1 ) =')).toBe('0')
    expect(res('ALPHA + NEG 3.5 ) =')).toBe('-3')
    expect(res('ALPHA - NEG 3.5 ) =')).toBe('-4')
  })
  it('logarithms', () => {
    expect(res('LOG 1000 ) =')).toBe('3')
    expect(res('LOG 2 SHIFT ) 16 ) =')).toBe('4')
    expect(res('LOGAB 2 RIGHT 16 =')).toBe('4')
    expect(res('LOGAB 2 RIGHT 4 SHIFT SQ =')).toBe('6')
    expect(res('LOGAB 2 RIGHT 4 RIGHT SHIFT SQ =')).toBe('8')
    expect(res('SHIFT MODE 73 LN 90 ) =')).toBe('4.50×10^0')
  })
  it('unit conversions and constants', () => {
    expect(res(LINE + 'AC 5 SHIFT 8 02 =')).toBe('1.968503937')
    expect(res(LINE + 'AC 100 SHIFT 8 22 =')).toBe('3.527396584')
    expect(res(LINE + 'AC NEG 31 SHIFT 8 38 =')).toBe('-23.8')
    expect(res('AC SHIFT 7 28 =')).toBe('299792458')
    expect(res('AC FRAC 1 DOWN SQRT SHIFT 7 32 SHIFT 7 33 =')).toBe('299792458')
  })
  it('permutations, powers and roots', () => {
    expect(res('10 SHIFT * 4 =')).toBe('5040')
    expect(res('10 SHIFT / 4 =')).toBe('210')
    expect(res('1.2*10 POW 3 =')).toBe('1200')
    expect(res('(1+1) POW 2+2 =')).toBe('16')
    expect(res('(5 SQ ) SHIFT SQ =')).toBe('15625')
    expect(res('SHIFT POW 5 RIGHT 32 =')).toBe('2')
    expect(res(LINE + '5 SHIFT POW 32 ) =')).toBe('2')
    steps('SHIFT MODE 63', ['SQRT 2 RIGHT * 3 =', '3√2'], ['SHIFT =', '4.243'])
    expect(res(LINE + 'SHIFT MODE 63 SQRT 2 ) * 3 =')).toBe('4.243')
    expect(res(LINE + 'SHIFT SQRT 5 ) + SHIFT SQRT NEG 27 ) =')).toBe('-1.290024053')
    expect(res(LINE + '( 3 INV - 4 INV ) INV =')).toBe('12')
  })
  it('random numbers', () => {
    const m = run('ALPHA . 1 SHIFT ) 6 ) =')
    for (let i = 0; i < 30; i++) expect(Number(res('=', m))).toBeOneOf([1, 2, 3, 4, 5, 6])
    const n = Number(res('1000 SHIFT . ='))
    expect(Number.isInteger(n) && n >= 0 && n < 1000).toBe(true)
  })
  it('rounding', () => {
    expect(res(LINE + 'SHIFT MODE 63 10/3*3=')).toBe('10.000')
    expect(res(LINE + 'SHIFT MODE 63 SHIFT 0 10/3)*3=')).toBe('9.999')
  })
  it('trigonometry', () => {
    expect(res(LINE + 'SIN 30 ) =')).toBe('0.5')
    expect(res(LINE + 'SHIFT SIN 0.5 ) =')).toBe('30')
  })
})

group('CALC and SOLVE', () => {
  it('CALC', () => {
    const m = run('3 ALPHA NEG + ALPHA DMS CALC')
    expect(seen(m).lines).toEqual(['A?', '0'])
    expect(res('5=10=', m)).toBe('25')
    expect(top(m)).toBe('3A+B')
    run('CALC', m)
    expect(seen(m).lines).toEqual(['A?', '5'])
    expect(res('7=20=', m)).toBe('41')
  })
  it('CALC with complex numbers', () => {
    const m = run('MODE 2 ALPHA NEG + ALPHA DMS ENG SHIFT 2 3 CALC SQRT 3 ) = 1 =')
    expect(seen(m).result).toBe('2∠30')
    expect(res('CALC 1 = SQRT 3 ) =', m)).toBe('2∠60')
  })
  it('SOLVE', () => {
    const m = run('ALPHA SD ALPHA CALC ALPHA NEG ALPHA ) SQ + ALPHA DMS SHIFT CALC')
    expect(top(m)).toBe('Y?')
    run('0=1= NEG 2 =', m)
    expect(top(m)).toBe('Solve for X')
    run('1=', m)
    expect(seen(m).lines).toEqual(['Y=AX²+B', 'X=1.414213562', 'L−R=0'])
    const k = run('ALPHA SD ALPHA CALC ALPHA ) SQ - ALPHA ) + 1 SHIFT CALC 3 = 1 =')
    expect(seen(k).lines[1]).toBe('X=2')
    run('= 7 = =', k)
    expect(seen(k).lines[1]).toBe('X=3')
    run('= 13 = =', k)
    expect(seen(k).lines[1]).toBe('X=4')
  })
})

group('input', () => {
  it('order of operations and brackets', () => {
    expect(res('4* SIN 30)*(30+10*3)=')).toBe('120')
    expect(res('4 SIN 30)(30+10*3=')).toBe('120')
    expect(res('NEG 2 SQ =')).toBe('-4')
    const shown = (keys: string) => top(run(keys))
    expect(shown('6/2(1+2)=')).toBe('6÷(2(1+2))')
    expect(res('6/2(1+2)=')).toBe('1')
    expect(shown('1/(2+3) SIN 30 ) =')).toBe('1÷((2+3)sin(30))')
    expect(shown('6/2 SHIFT EXP =')).toBe('6÷(2π)')
    expect(shown('2/2 SQRT 2 =')).toBe('2÷(2√2)')
    expect(shown('4 SHIFT EXP / 2 SHIFT EXP =')).toBe('4π÷(2π)')
    expect(res('FRAC 1 DOWN 3 LEFT LEFT LEFT LEFT 2 =')).toBe('2/3')
    expect(shown('FRAC 1 DOWN 3 LEFT LEFT LEFT LEFT 2 =')).toBe('2(1/3)')
    expect(res('FRAC 4 DOWN 5 LEFT LEFT LEFT LEFT SIN 30 ) =')).toBe('2/5')
  })
  it('putting an expression inside a function', () => {
    expect(top(run('1+7 FRAC 6 LEFT LEFT LEFT LEFT SHIFT DEL SQRT'))).toBe('1+√(▌7/6)')
  })
  it('roots in fractions', () => expect(res('FRAC 2+ SQRT 2 RIGHT RIGHT 1+ SQRT 2 =')).toBe('√2'))
  it('range of the √ form', () => {
    expect(res('10 SQRT 2 RIGHT + 15 * 3 SQRT 3 =')).toBe('45√3+10√2')
    expect(res('99 SQRT 999 =')).toBe('3129.089165')
  })
  it('errors', () => {
    const m = run('14/0*2=')
    expect(seen(m).error).toBe('Math ERROR')
    run('RIGHT', m)
    expect(top(m)).toBe('14÷0▌×2')
    expect(res('LEFT 1 =', m)).toBe('14/5')
    expect(res('1+=')).toBe('Syntax ERROR')
  })
  it('ignores x² straight after x²', () => expect(res('2 SQ SQ =')).toBe('4'))
})

group('CMPLX', () => {
  const C = 'MODE 2 '
  it('arithmetic', () => {
    expect(res(C + '(2+6 ENG )/(2 ENG )=')).toBe('3-i')
    expect(res(C + '2 SHIFT NEG 45 =')).toBe('√2+√2i')
    expect(res(C + 'SHIFT MODE DOWN 3 2 SQRT 2 RIGHT + SQRT 2 RIGHT ENG =')).toBe('2∠45')
    expect(res(C + '(1- ENG ) INV =')).toBe('1/2+(1/2)i')
    expect(res(C + '(1+ ENG ) POW 4 RIGHT +(1- ENG ) SQ =')).toBe('-4-2i')
    expect(res(C + 'SHIFT 2 2 2+3 ENG )=')).toBe('2-3i')
    expect(res(C + 'SHIFT HYP 1+ ENG =')).toBe('√2')
    expect(res(C + 'SHIFT 2 1 1+ ENG ) =')).toBe('45')
    expect(res(C + 'SQRT 2 RIGHT + SQRT 2 RIGHT ENG SHIFT 2 3 =')).toBe('2∠45')
    expect(res(C + '2 SHIFT NEG 45 SHIFT 2 4 =')).toBe('√2+√2i')
  })
})

group('BASE-N', () => {
  it('arithmetic in each base', () => {
    steps('MODE 4 LOG', ['11+1=', '0000000000000100'], ['AC POW 1 TAN + 1 =', '00000020'], ['AC LN 7+1=', '00000000010'])
    expect(res('MODE 4 AC SQ SHIFT 3 DOWN 1 10 + SHIFT 3 DOWN 2 10 + SHIFT 3 DOWN 3 10 + SHIFT 3 DOWN 4 10 =')).toBe('36')
    steps('MODE 4', ['15*37=', '555'], ['POW', '0000022B'], ['LOG', '0000001000101011'], ['LN', '00000001053'])
  })
  it('logic', () => {
    const b = (k: string) => res('MODE 4 LOG AC ' + k)
    expect(b('1010 SHIFT 3 1 1100 =')).toBe('0000000000001000')
    expect(b('1011 SHIFT 3 2 11010 =')).toBe('0000000000011011')
    expect(b('1010 SHIFT 3 3 1100 =')).toBe('0000000000000110')
    expect(b('1111 SHIFT 3 4 101 =')).toBe('1111111111110101')
    expect(b('SHIFT 3 5 1010 ) =')).toBe('1111111111110101')
    expect(b('SHIFT 3 6 101101 ) =')).toBe('1111111111010011')
  })
})

group('EQN', () => {
  it('simultaneous equations', () => {
    steps('MODE 5 1 1=2=3= 2=3=4=', ['=', '-1'], ['DOWN', '2'])
    const m = steps('MODE 5 2 1= NEG 1=1=2= 1=1= NEG 1=0= NEG 1=1=1=4=', ['=', '1'], ['DOWN', '2'], ['DOWN', '3'])
    expect(top(m)).toBe('Z=')
  })
  it('polynomials', () => {
    const m = steps('MODE 5 3 2= NEG 3= NEG 6=', ['=', '(3+√57)/4'], ['DOWN', '(3-√57)/4'], ['DOWN', '3/4'], ['DOWN', '-57/8'])
    expect(top(m)).toBe('Y-Value Minimum=')
    const d = steps('MODE 5 3 1= NEG 2 SQRT 2 ) = 2 =', ['=', '√2'])
    expect(top(d)).toBe('X=')
    steps('MODE 5 4 1= NEG 2= NEG 1=2=', ['=', '-1'], ['DOWN', '2'], ['DOWN', '1'])
  })
})

group('INEQ', () => {
  const q = (keys: string) => seen(run('MODE DOWN 1 ' + keys)).lines
  it('quadratic and cubic inequalities', () => {
    expect(q('1 2 1=2= NEG 3= =')).toEqual(['A<X<B', '-3<X<1'])
    expect(q('1 3 1=2= NEG 3= =')).toEqual(['X≤A,B≤X', 'X≤-3,1≤X'])
    expect(q('2 3 2= NEG 3= =')).toEqual(['X=A,B≤X', 'X=0,3/2≤X'])
    expect(q('2 1 3=3= NEG 1= =')).toEqual(['A<X<B,C<X', '(-3-√21)/6<X<0,(-3+√21)/6<X'])
    expect(q('1 3 1=0=0= =')).toEqual(['', 'All Real Numbers'])
    expect(q('1 2 1=0=0= =')).toEqual(['', 'No-Solution'])
  })
  it('Linear Display', () => {
    expect(seen(run(LINE + 'MODE DOWN 1 1 3 1=2= NEG 3= =')).lines).toEqual(['X≤A,B≤X', 'A=-3', 'B=1'])
    expect(seen(run(LINE + 'MODE DOWN 1 2 1 3=3= NEG 1= =')).lines).toEqual(['A<X<B,C<X', 'A=-1.263762616', 'B=0', 'C=0.2637626158'])
  })
})

it('RATIO', () => {
  expect(res('MODE DOWN 2 1 1=2=10= =')).toBe('5')
  expect(res('MODE DOWN 2 2 1=2=10= =')).toBe('20')
  expect(res('MODE DOWN 2 1 3=8=12= =')).toBe('9/2')
  expect(res('MODE DOWN 2 1 0=8=12= =')).toBe('Math ERROR')
})

it('TABLE', () => {
  const m = run('MODE 7 ALPHA ) SQ + 1 FRAC 2')
  expect(top(m)).toBe('f(X)=X²+1/(2▌)')
  run('=', m)
  expect(top(m)).toBe('g(X)=▌')
  run('ALPHA ) SQ - 1 FRAC 2 = NEG 1=1=0.5=', m)
  const s = seen(m).lines.join('\n')
  expect(s).toMatch(/1\s+\[-1\]\s+1\.5\s+0\.5\n2\s+-0\.5\s+0\.75\s+-0\.25\n3\s+0\s+0\.5\s+-0\.5\n-1$/)
})

group('STAT', () => {
  it('one variable with frequencies', () => {
    const m = run('SHIFT MODE DOWN 4 1 MODE 3 1 1=2=3=4=5= DOWN RIGHT 1=2=3=2=')
    steps2(m, ['AC SHIFT 1 4 2 =', '3'], ['AC SHIFT 1 4 3 =', '1.154700538'])
  })
  it('regressions', () => {
    const m = run('SHIFT MODE DOWN 4 2 SHIFT MODE 63 MODE 3 2 20=110=200=290= DOWN RIGHT 3150=7310=8800=9310=')
    steps2(m, ['AC SHIFT 1 5 3 =', '0.923'], ['AC SHIFT 1 1 4 AC SHIFT 1 5 3 =', '0.998'], ['AC SHIFT 1 5 1 =', '-3857.984'], ['AC SHIFT 1 5 2 =', '2357.532'], ['AC NEG 130 SHIFT 1 5 4 =', '4.861'])
  })
  it('normal distribution', () => {
    const m = run('SHIFT MODE DOWN 4 1 SHIFT MODE 63 MODE 3 1 0=1=2=3=4=5=6=7=9=10= DOWN RIGHT 1=2=1=2=2=2=3=4=2=1=')
    steps2(m, ['AC 3 SHIFT 1 5 4 =', '-0.762'], ['SHIFT 1 5 1 ANS ) =', '0.223'])
  })
})
const steps2 = (m: Machine, ...rest: [string, string][]) => rest.forEach(([k, want]) => expect(res(k, m), k).toBe(want))

group('DIST', () => {
  it('normal density', () => {
    const m = run('MODE DOWN 3 1')
    expect(seen(m).lines).toEqual(['Normal PD:x?', '0'])
    expect(res('36=2=35=', m)).toBe('0.1760326634')
  })
  it('binomial list', () => {
    const m = run('MODE DOWN 3 4 1 10=11=12=13=14= = 15=0.6=')
    const s = seen(m).lines
    expect(s[0]).toMatch(/X\s+Ans\s+Bpd/)
    expect(s[1]).toMatch(/\[10\]\s+0\.1859/)
    expect(s[2]).toMatch(/11\s+0\.1267/)
    expect(s[3]).toMatch(/12\s+0\.0633/)
    run('RIGHT DOWN DOWN DOWN DOWN', m)
    expect(seen(m).lines.at(-1)).toBe('4.701849846×10^-3')
  })
})

group('MATRIX', () => {
  const AB = 'MODE 6 1 5 2=1=1=1= SHIFT 4 2 2 5 2= NEG 1= NEG 1=2= '
  const C = 'SHIFT 4 1 3 4 1=0= NEG 1=0= NEG 1=1= '
  /** Cells of the matrix on screen. */
  const cells = (m: Machine) => {
    const s = m.display().screen
    return s.k === 'grid' ? s.rows.map((r) => r.cells.join(' ')).join(' | ') : seen(m).lines.join('/')
  }
  const calc = (keys: string) => cells(run(AB + C + 'AC ' + keys))
  it('matches the examples', () => {
    expect(calc('SHIFT 4 3 * SHIFT 4 4 =')).toBe('3 0 | 1 1')
    expect(calc('SHIFT 4 3 + SHIFT 4 4 =')).toBe('4 0 | 0 3')
    expect(calc('3 * SHIFT 4 3 =')).toBe('6 3 | 3 3')
    expect(res(AB + 'AC SHIFT 4 7 SHIFT 4 3 ) =')).toBe('1')
    expect(calc('SHIFT 4 8 SHIFT 4 5 ) =')).toBe('1 0 | 0 -1 | -1 1')
    expect(calc('SHIFT 4 3 INV =')).toBe('1 -1 | -1 2')
    expect(calc('SHIFT HYP SHIFT 4 4 ) =')).toBe('2 1 | 1 2')
    expect(calc('SHIFT 4 3 SQ =')).toBe('5 3 | 3 2')
    expect(calc('SHIFT 4 3 SHIFT SQ =')).toBe('13 8 | 8 5')
  })
  it('reports size mismatches', () => expect(res(AB + C + 'AC SHIFT 4 3 + SHIFT 4 5 =')).toBe('Dimension ERROR'))
})

group('VECTOR', () => {
  const AB = 'MODE 8 1 2 1=2= SHIFT 5 2 2 2 3=4= '
  const cells = (m: Machine) => {
    const s = m.display().screen
    return s.k === 'grid' ? s.rows[0].cells.join(' ') : seen(m).lines.join('/')
  }
  it('matches the examples', () => {
    expect(cells(run(AB + 'AC SHIFT 5 3 + SHIFT 5 4 ='))).toBe('4 6')
    const m = run(AB + 'AC 3 * SHIFT 5 3 =')
    expect(cells(m)).toBe('3 6')
    expect(cells(run('- SHIFT 5 4 =', m))).toBe('0 2')
    expect(res(AB + 'AC SHIFT 5 3 SHIFT 5 7 SHIFT 5 4 =')).toBe('11')
    expect(cells(run(AB + 'AC SHIFT 5 3 * SHIFT 5 4 ='))).toBe('0 0 -2')
    expect(res('MODE 8 3 1 2= NEG 1=2= AC SHIFT HYP SHIFT 5 5 ) =')).toBe('3')
    const a = run(AB + 'SHIFT MODE 63 AC ( SHIFT 5 3 SHIFT 5 7 SHIFT 5 4 ) / ( SHIFT HYP SHIFT 5 3 ) SHIFT HYP SHIFT 5 4 ) ) =')
    expect(seen(a).result).toBe('0.984')
    expect(res('SHIFT COS ANS ) =', a)).toBe('10.305')
  })
})
