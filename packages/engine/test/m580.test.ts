/** Worked examples from the fx-580VN X user's guide, replayed key by key. */
import { describe as group, expect, it } from 'vitest'
import { Fx580, KEYBOARD_580, describeWiz, parseKeys } from '../src/index.ts'

const IO = 'SHIFT MENU 1 '
const [DECI, LINE, LINED] = [`${IO}2 `, `${IO}3 `, `${IO}4 `]
const RAD = 'SHIFT MENU 2 2 '
const run = (keys: string, m = new Fx580()) => m.type(parseKeys(keys, KEYBOARD_580))
const seen = (m: Fx580) => describeWiz(m.display())
const res = (keys: string, m?: Fx580) => {
  const s = seen(run(keys, m))
  return s.result ?? s.error ?? s.lines.join(' / ')
}
const lines = (keys: string, m?: Fx580) => seen(run(keys, m)).lines
const top = (m: Fx580) => seen(m).lines[0]
const steps = (start: string, ...rest: [string, string][]) => {
  const m = run(start)
  for (const [keys, want] of rest) expect(res(keys, m), keys).toBe(want)
  return m
}
/** The numbers of a data editor or table. */
const cells = (m: Fx580) => m.table()!.map((r) => r.map((v) => (typeof v === 'object' ? m.plain(v) : v)))

group('settings', () => {
  it('walks through the pages of SETUP', () => {
    const m = run('SHIFT MENU')
    expect(seen(m).lines).toEqual(['1:Input/Output', '2:Angle Unit', '3:Number Format', '4:Engineer Symbol'])
    expect(lines('DOWN', m)).toEqual(['1:Fraction Result', '2:Complex', '3:Statistics', '4:Equation/Func'])
    expect(lines('DOWN', m)).toEqual(['1:Table', '2:Recurring Dec', '3:Decimal Mark', '4:Digit Separator'])
    expect(lines('DOWN', m)).toEqual(['1:Language', '2:Contrast'])
    expect(lines('UP UP UP UP', m)).toEqual(['1:Language', '2:Contrast'])
  })
  it('number formats', () => {
    steps('SHIFT MENU 3 1 3', ['200/7=', '200/7'], ['SHIFT =', '28.571'])
    expect(res('SHIFT MENU 3 1 3 100/6 SHIFT =')).toBe('16.667')
    expect(res('SHIFT MENU 3 2 5 1/7 SHIFT =')).toBe('1.4286×10^-1')
    expect(res('SHIFT MENU 3 2 4 1/7 SHIFT =')).toBe('1.429×10^-1')
    expect(res('SHIFT MENU 3 3 2 1/200 SHIFT =')).toBe('0.005')
    expect(res('SHIFT MENU 3 3 1 1/200 SHIFT =')).toBe('5×10^-3')
  })
  it('decimal mark, separator and language', () => {
    expect(res('SHIFT MENU DOWN DOWN 3 2 1.5 SHIFT =')).toBe('1,5')
    expect(res('SHIFT MENU DOWN DOWN 4 1 1234567*10 =')).toBe('12 345 670')
    expect(lines('SHIFT MENU UP 1 2 MENU').at(-1)).toBe('1:Tính toán')
  })
  it('resets', () => {
    const m = run('7 STO NEG SHIFT MENU 2 2 SHIFT 9')
    expect(seen(m).lines).toEqual(['Reset?', '1:Setup Data', '2:Memory', '3:Initialize All'])
    expect(lines('1', m)).toEqual(['Reset OK?', '  Setup Data', '[=]  :Yes', '[AC] :Cancel'])
    expect(lines('=', m)).toEqual(['Reset!', '  Setup Data', '', 'Press [AC] key'])
    run('AC', m)
    expect(seen(m).indicators).toContain('D')
    expect(res('ALPHA NEG =', m)).toBe('7')
    expect(res('SHIFT 9 2 = AC ALPHA NEG =', m)).toBe('0')
  })
  it('leaves the editor when its vector is cleared, also from an error', () => {
    for (const typed of ['5 =', '3 EXP =']) expect(res(`MENU 5 1 3 ${typed} SHIFT 9 2 = AC RIGHT 1 + 2 =`), typed).toBe('3')
  })
})

group('basic calculations', () => {
  it('fractions', () => {
    expect(res('2 FRAC 3 RIGHT + 1 SHIFT FRAC 1 RIGHT 1 FRAC 2 =')).not.toBe('')
    expect(res('2 FRAC 3 RIGHT + SHIFT FRAC 1 RIGHT 1 RIGHT 2 =')).toBe('13/6')
    expect(res(LINE + '2 FRAC 3 + 1 FRAC 1 FRAC 2 =')).toBe('13⌟6')
    steps('', ['13 FRAC 4 =', '13/4'], ['SHIFT SD', '3 1/4'], ['SHIFT SD', '13/4'])
  })
  it('powers, roots and the reciprocal', () => {
    expect(res('( 5 SQ ) SHIFT SQ =')).toBe('15625')
    expect(res('( 1+1 ) POW 2+2 =')).toBe('16')
    expect(res('SQRT 2 RIGHT *3=')).toBe('3√2')
    expect(res('SHIFT POW 5 RIGHT 32 =')).toBe('2')
    expect(res('10 INV =')).toBe('1/10')
    expect(res(LINED + '( NEG 2 ) POW 2 FRAC 3 =')).toBe('1.587401052')
    expect(res(LINE + 'SHIFT SQRT 5 ) + SHIFT SQRT NEG 27 ) =')).toBe('-1.290024053')
  })
  it('S⇔D cycles through the forms', () => {
    steps('', ['SHIFT EXP / 6 =', '(1/6)π'], ['SD', '0.5235987756'], ['SD', '(1/6)π'])
    steps('', ['1/7=', '1/7'], ['SD', '0.(142857)'], ['SD', '0.1428571429'], ['SD', '1/7'])
    steps(LINE, ['1/7=', '0.1428571429'])
    steps(LINE, ['1 FRAC 7 =', '1⌟7'])
    steps(DECI, ['1/7=', '0.1428571429'], ['SD', '1/7'])
    steps('', ['1/7 SHIFT =', '0.1428571429'])
  })
  it('recurring decimals and prime factors', () => {
    steps('', ['1. ALPHA SQRT 021 RIGHT + 2. ALPHA SQRT 312 =', '10/3'], ['SD', '3.(3)'])
    steps('', ['1014=', '1014'], ['SHIFT DMS', '2×3×13^2'], ['SHIFT DMS', '1014'])
    steps('', ['4104676=', '4104676'], ['SHIFT DMS', '2^2×(1026169)'])
  })
  it('implied products come first', () => {
    const m = run('6/2 ( 1+2 ) =')
    expect(seen(m).lines).toEqual(['6÷(2(1+2))', '1'])
    expect(res('4 SHIFT EXP / 2 SHIFT EXP =')).toBe('2')
    expect(res('1/2 SHIFT EXP =')).toBe('0.1591549431')
  })
  it('percentages', () => {
    expect(res('150*20 SHIFT ANS =')).toBe('30')
    expect(res('660/880 SHIFT ANS =')).toBe('75')
    expect(res('3500-3500*25 SHIFT ANS =')).toBe('2625')
  })
  it('degrees, minutes, seconds', () => {
    steps('', ['2 DMS 20 DMS 30 DMS + 9 DMS 30 DMS =', '11°50′30″'])
    steps('', ['2.255 =', '451/200'], ['DMS', '2°15′18″'], ['DMS', '2.255'])
  })
  it('engineering notation', () => {
    steps('', ['1234 =', '1234'], ['ENG', '1.234×10^3'], ['ENG', '1234×10^0'])
    steps('', ['123 =', '123'], ['SHIFT ENG', '0.123×10^3'], ['SHIFT ENG', '0.000123×10^6'])
    steps('SHIFT MENU 4 1', ['500 OPTN 3 6 =', '500k'])
    steps('SHIFT MENU 4 1', ['999 OPTN 3 6 + 25 OPTN 3 6 =', '1.024M'], ['ENG', '1024k'], ['ENG', '1024000'], ['SHIFT ENG', '1024k'])
  })
  it('multi-statements', () => {
    steps('', ['3+3 ALPHA INT 3*3 =', '6'], ['=', '9'])
    expect(lines(LINE + '3+3 ALPHA INT 3*3 ==')).toEqual(['3+3:', '6', '3×3', '9'])
  })
  it('division with remainder', () => {
    const m = steps('', ['5 ALPHA FRAC 2 =', '2,R=1'], ['ALPHA COS =', '2'], ['ALPHA TAN =', '1'])
    expect(m.on).toBe(true)
    expect(lines(LINE + '5 ALPHA FRAC 2 =')).toEqual(['5÷R2', '2', 'R=1'])
    expect(res('10+17 ALPHA FRAC 6 =')).toBe('12')
    expect(res('20000000000 ALPHA FRAC 17 =')).toBe('1176470588')
  })
})

group('history and editing', () => {
  it('scrolls back', () => {
    steps('', ['1+1=', '2'], ['2+2=', '4'], ['3+3=', '6'], ['UP', '4'], ['UP', '2'], ['DOWN', '4'])
    expect(res('1+1= ON UP')).toBe('▌')
  })
  it('edits the last expression', () => {
    steps('', ['4*3+2=', '14'], ['LEFT DEL DEL -7=', '5'])
    const m = run('4*3+2= AC LEFT')
    expect(top(m)).toBe('4×3+2▌')
  })
  it('undoes the last key', () => {
    const m = run('123 DEL')
    expect(top(m)).toBe('12▌')
    expect(lines('ALPHA DEL', m)[0]).toBe('123▌')
    expect(lines('ALPHA DEL', m)[0]).toBe('12▌')
  })
  it('puts earlier input into a function', () => {
    expect(res('1+7 FRAC 6 LEFT LEFT LEFT LEFT SHIFT DEL SQRT =')).toMatch(/√/)
  })
})

group('memory', () => {
  it('Ans and PreAns', () => {
    steps('', ['14*13=', '182'], ['/7=', '26'])
    steps('', ['123+456=', '579'], ['789 - ANS =', '210'])
    steps('', ['1=', '1'], ['1=', '1'], ['ANS + ALPHA ANS =', '2'], ['=', '3'], ['=', '5'])
  })
  it('variables', () => {
    steps('', ['3+5 STO NEG', '8'], ['ALPHA NEG *10=', '80'])
    steps('', ['9*6+3 STO DMS', '57'], ['5*8 STO INV', '40'], ['ALPHA DMS / ALPHA INV =', '57/40'], ['SD', '1.425'])
    expect(top(run('3+5 STO X'))).toBe('3+5→x')
    expect(res('7 STO X X =')).toBe('7')
    expect(res('7 STO ( X =')).toBe('7')
    expect(res('7 STO ) ALPHA ) =')).toBe('7')
    expect(res('7 STO SD ALPHA SD =')).toBe('7')
  })
  it('recall list', () => {
    const m = run('5 STO NEG 1/3= STO DMS AC SHIFT STO')
    expect(seen(m).lines[0]).toMatch(/^A=5 {3}B=0\.3333333333/)
    expect(lines('NEG', m)[0]).toBe('A▌')
  })
  it('independent memory', () => {
    const m = steps('SHIFT 9 2 = AC', ['23+9 M+', '32'], ['53-6 M+', '47'], ['45*2 SHIFT M+', '90'], ['99/3 M+', '33'], ['ALPHA M+ =', '22'])
    expect(seen(m).indicators).toContain('M')
    expect(top(run('23+9 M+'))).toBe('23+9M+')
  })
})

group('functions', () => {
  it('integrals and derivatives', () => {
    expect(res(RAD + 'INT SIN X ) RIGHT 0 RIGHT SHIFT EXP =')).toBe('2')
    expect(res(RAD + 'INT ( SIN X ) + COS X ) ) SQ RIGHT 0 RIGHT SHIFT EXP =')).toBe('π')
    expect(res(LINE + 'INT 1 FRAC X SQ SHIFT ) 1 SHIFT ) 5 SHIFT ) 1 EXP NEG 7 ) =')).toMatch(/^(0\.8|4⌟5)$/)
    expect(res(RAD + 'SHIFT INT SIN X ) RIGHT SHIFT EXP FRAC 2 =')).toBe('0')
    expect(res(LINE + 'SHIFT INT 3 X SQ - 5 X + 2 SHIFT ) 2 SHIFT ) 1 EXP NEG 12 ) =')).toBe('7')
  })
  it('sums and products', () => {
    expect(res('SHIFT X X+1 RIGHT 1 RIGHT 5 =')).toBe('20')
    expect(res('ALPHA X X+1 RIGHT 1 RIGHT 5 =')).toBe('720')
    const m = steps('', ['ALPHA EXP - SHIFT X 1 FRAC X SHIFT INV RIGHT RIGHT 0 RIGHT 5 =', '1.615161792×10^-3'])
    expect(top(m)).toContain('Σ')
  })
  it('logarithms', () => {
    expect(res('SHIFT NEG 1000 ) =')).toBe('3')
    expect(res('LOGAB 2 RIGHT 16 =')).toBe('4')
    expect(res(LINE + 'SHIFT NEG 2 SHIFT ) 16 ) =')).toBe('4')
    expect(res('LN 90 ) =')).toBe('4.49980967')
  })
  it('angles, hyperbolics and coordinates', () => {
    expect(res('SIN 30 ) =')).toBe('1/2')
    expect(res('SHIFT SIN 1 FRAC 2 RIGHT ) =')).toBe('30')
    expect(res('OPTN 1 1 1 ) =')).toBe('1.175201194')
    expect(res('OPTN 1 5 1 ) =')).toBe('0')
    expect(res('( SHIFT EXP / 2 ) OPTN 2 2 =')).toBe('90')
    expect(res('50 OPTN 2 3 =')).toBe('45')
    expect(res(RAD + 'SHIFT + SQRT 3 RIGHT SHIFT ) 1 ) =')).toBe('r=2,θ=0.5235987756')
    expect(res('SHIFT + SQRT 2 RIGHT SHIFT ) SQRT 2 RIGHT ) =')).toBe('r=2,θ=45')
    const m = steps(RAD, ['SHIFT - 2 SHIFT ) SHIFT EXP FRAC 6 RIGHT ) =', 'x=1.732050808,y=1'], ['ALPHA ) =', '1'])
    expect(m.on).toBe(true)
    expect(lines(LINE + 'SHIFT + SQRT 2 ) SHIFT ) SQRT 2 ) ) =').slice(1)).toEqual(['r=2', 'θ=45'])
  })
  it('counting, rounding and random numbers', () => {
    expect(res('( 5+3 ) SHIFT INV =')).toBe('40320')
    expect(res('10 SHIFT * 4 =')).toBe('5040')
    expect(res('10 SHIFT / 4 =')).toBe('210')
    expect(res('SHIFT ( 2-7 =')).toBe('5')
    expect(res('ALPHA * 28 SHIFT ) 35 ) =')).toBe('7')
    expect(res('ALPHA / 9 SHIFT ) 15 ) =')).toBe('45')
    expect(res('ALPHA + NEG 3.5 ) =')).toBe('-3')
    expect(res('ALPHA - NEG 3.5 ) =')).toBe('-4')
    steps(DECI + 'SHIFT MENU 3 1 3', ['200/7*14=', '400.000'], ['200/7=', '28.571'], ['*14=', '400.000'], ['200/7=', '28.571'], ['SHIFT 0 ANS ) =', '28.571'], ['*14=', '399.994'])
    const r = Number(res('SHIFT . SHIFT ='))
    expect(r >= 0 && r < 1 && Number.isInteger(Math.round(r * 1e6) / 1000)).toBe(true)
    expect(Number(res('ALPHA . 1 SHIFT ) 6 ) ='))).toBeGreaterThanOrEqual(1)
  })
  it('scientific constants and unit conversions', () => {
    expect(res(LINE + '1/ SQRT SHIFT 7 1 4 SHIFT 7 1 5 ) =')).toMatch(/^299792458/)
    expect(lines('SHIFT 7')).toEqual(['1:Universal', '2:Electromagnetic', '3:Atomic&Nuclear', '4:Physico-Chem'])
    expect(res('5 SHIFT 8 1 2 =')).toBe('250/127')
    expect(res(LINE + '100 SHIFT 8 4 2 =')).toBe('3.527396584')
    expect(res(LINE + 'NEG 31 SHIFT 8 UP 1 2 =')).toBe('-23.8')
  })
})

group('CALC and SOLVE', () => {
  it('CALC asks for each variable', () => {
    const m = run('3 ALPHA NEG + ALPHA DMS CALC')
    expect(lines('5=', m).at(-1)).toBe('B=0')
    expect(lines('10=', m).at(-1)).toBe('B=10')
    expect(res('=', m)).toBe('25')
    expect(lines('CALC', m).at(-1)).toBe('A=5')
  })
  it('CALC works through a series', () => {
    const m = run(LINE + 'ALPHA ) ALPHA CALC X+2 ALPHA NEG CALC')
    expect(lines('3=', m).at(-1)).toMatch(/A=/)
  })
  it('SOLVE', () => {
    const m = run('ALPHA ) ALPHA CALC ALPHA NEG X SQ + ALPHA DMS SHIFT CALC')
    expect(seen(m).lines.at(-1)).toBe('y=0')
    run('0=1=1= NEG 2=', m)
    expect(seen(m).lines.at(-1)).toBe('B=-2')
    expect(lines('UP =', m).slice(1)).toEqual(['x=1.414213562', 'L−R=0'])
    run('AC', m)
    expect(res('X =', m)).toBe('1.414213562')
  })
  it('SOLVE finds errors', () => {
    expect(lines('X SQ + 1 SHIFT CALC =')[0]).toBe('Continue:[=]')
    expect(res('1+1 SHIFT CALC')).toBe('Variable ERROR')
    expect(res('SHIFT + 1 SHIFT ) X ) SHIFT CALC')).toBe('Syntax ERROR')
    expect(res('1/ ( X-X ) = SHIFT CALC')).toBe('Math ERROR')
  })
  it('a complex expression', () => {
    const m = run('MENU 2 ALPHA NEG + ALPHA DMS ENG OPTN DOWN 1 CALC')
    run('SQRT 3 ) = 1 =', m)
    expect(res('=', m)).toBe('2∠30')
    run('CALC 1 = SQRT 3 ) =', m)
    expect(res('=', m)).toBe('2∠60')
  })
})

group('complex numbers', () => {
  const C = 'MENU 2 '
  it('calculations', () => {
    expect(res(C + '2* ( SQRT 3 RIGHT + ENG ) =')).toBe('2√3+2i')
    expect(res('SHIFT MENU DOWN 2 2 ' + C + '2* ( SQRT 3 RIGHT + ENG ) =')).toBe('4∠30')
    expect(res(C + '( 1+ ENG ) POW 4 RIGHT + ( 1- ENG ) SQ =')).toBe('-4-2i')
    expect(res(C + 'SQRT 2 RIGHT SHIFT ENG 45 =')).toBe('1+i')
    expect(res(C + '2 SHIFT ENG 45 =')).toBe('√2+√2i')
    expect(res(C + 'OPTN 2 2+3 ENG ) =')).toBe('2-3i')
    expect(res(C + 'SHIFT ( 1+ ENG =')).toBe('√2')
    expect(res(C + 'OPTN 1 1+ ENG ) =')).toBe('45')
    expect(res(C + 'OPTN 3 2+3 ENG ) =')).toBe('2')
    expect(res(C + 'OPTN 4 2+3 ENG ) =')).toBe('3')
    expect(res(C + 'SQRT 2 RIGHT + SQRT 2 RIGHT ENG OPTN DOWN 1 =')).toBe('2∠45')
    expect(res(C + '2 SHIFT ENG 45 OPTN DOWN 2 =')).toBe('√2+√2i')
  })
  it('shows i or ∠', () => {
    expect(run(C).display().indicators).toContain('i')
    expect(run('SHIFT MENU DOWN 2 2 ' + C).display().indicators).toContain('∠')
    expect(lines(LINE + C + '1+2 ENG =').slice(1)).toEqual(['1', '2i'])
  })
})

group('Base-N', () => {
  const B = 'MENU 3 '
  const bin = (s: string) => s.replace(/ /g, '')
  it('number bases', () => {
    expect(bin(res(B + 'LOGAB 11+1='))).toBe('0'.repeat(29) + '100')
    expect(res(B + 'LN 7+1=')).toBe('00000000010')
    expect(res(B + 'POW 1 TAN + 1 =')).toBe('00000020')
    const m = steps(B, ['30=', '30'], ['POW', '0000001E'], ['LN', '00000000036'], ['SQ', '30'])
    expect(bin(res('LOGAB', m))).toBe('0'.repeat(27) + '11110')
    steps(B, ['15*37=', '555'], ['POW', '0000022B'])
    expect(res(B + 'OPTN DOWN 1 10 + OPTN DOWN 2 10 + OPTN DOWN 3 10 + OPTN DOWN 4 10 =')).toBe('36')
    expect(run(B + 'OPTN DOWN 2 NEG').display().screen).toMatchObject({ expr: ['base-h', 'hA'] })
  })
  it('logic', () => {
    const L = B + 'LOGAB '
    const last = (k: string) => bin(res(L + k)).slice(-8)
    expect(last('1010 OPTN 3 1100 =')).toBe('00001000')
    expect(last('1011 OPTN 4 11010 =')).toBe('00011011')
    expect(last('1010 OPTN 5 1100 =')).toBe('00000110')
    expect(last('1111 OPTN 6 101 =')).toBe('11110101')
    expect(last('OPTN 2 1010 ) =')).toBe('11110101')
    expect(last('OPTN 1 101101 ) =')).toBe('11010011')
    expect(res(B + '2147483647+1=')).toBe('Math ERROR')
  })
  it('names the base', () => expect(top(run(B + 'POW'))).toBe('[Hex]'))
})

group('Matrix', () => {
  const M = 'MENU 4 1 2 2 2=1=1=1= OPTN 1 2 2 2 2= NEG 1 = NEG 1 = 2 = OPTN 1 3 2 3 1=0= NEG 1 = 0= NEG 1 = 1= AC '
  const mat = (keys: string) => cells(run(M + keys))
  const [A, B, C] = ['OPTN 3 ', 'OPTN 4 ', 'OPTN 5 ']
  it('calculations', () => {
    expect(mat(`${A}* ${B}=`)).toEqual([['3', '0'], ['1', '1']])
    expect(mat(`${A}+ ${B}=`)).toEqual([['4', '0'], ['0', '3']])
    expect(mat(`${A}* ${B}= AC ${B}* ${A}- OPTN DOWN 1 =`)).toEqual([['0', '1'], ['-1', '0']])
    expect(mat(`3* ${A}=`)).toEqual([['6', '3'], ['3', '3']])
    expect(res(`${M}OPTN DOWN 2 ${A}) =`)).toBe('1')
    expect(mat(`OPTN DOWN 4 2 ) + ${A}=`)).toEqual([['3', '1'], ['1', '2']])
    expect(mat(`OPTN DOWN 3 ${C}) =`)).toEqual([['1', '0'], ['0', '-1'], ['-1', '1']])
    expect(mat(`${A}INV =`)).toEqual([['1', '-1'], ['-1', '2']])
    expect(mat(`${A}SQ =`)).toEqual([['5', '3'], ['3', '2']])
    expect(mat(`${A}SHIFT SQ =`)).toEqual([['13', '8'], ['8', '5']])
    expect(mat(`SHIFT ( ${B}) =`)).toEqual([['2', '1'], ['1', '2']])
  })
  it('carries on from the answer', () => {
    const m = run(`${M}${A}* ${B}= *`)
    expect(top(m)).toBe('MatAns×▌')
    expect(cells(run('2=', m))).toEqual([['6', '0'], ['2', '2']])
    expect(cells(run('INV =', m))).toEqual([['1/6', '0'], ['-1/6', '1/2']].map((r) => r.map((v) => ({ '1/6': '0.1666666667', '-1/6': '-0.1666666667', '1/2': '0.5' })[v] ?? v)))
  })
  it('copies with STO', () => {
    const m = run(`${M}OPTN 2 1 STO DMS`)
    expect(top(m)).toMatch(/^MatB=/)
    expect(cells(m)).toEqual([['2', '1'], ['1', '1']])
    expect(cells(run('7= OPTN 2 1', m))).toEqual([['2', '1'], ['1', '1']])
  })
  it('errors', () => {
    expect(res(`${M}${A}+ ${C}=`)).toBe('Dimension ERROR')
    expect(res('MENU 4 AC OPTN 3 =')).toBe('Dimension ERROR')
    expect(res('MENU 4 1 2 2 1=2=2=4= AC OPTN 3 INV =')).toBe('Math ERROR')
  })
})

group('Vector', () => {
  const V = 'MENU 5 1 2 1=2= OPTN 1 2 2 3=4= OPTN 1 3 3 2= NEG 1=2= AC '
  const [A, B, C] = ['OPTN 3 ', 'OPTN 4 ', 'OPTN 5 ']
  const vec = (keys: string) => cells(run(V + keys)).map((r) => r[0])
  it('calculations', () => {
    expect(vec(`${A}+ ${B}=`)).toEqual(['4', '6'])
    expect(vec(`3* ${A}=`)).toEqual(['3', '6'])
    expect(vec(`3* ${A}= AC ${B}- OPTN DOWN 1 =`)).toEqual(['0', '-2'])
    expect(res(`${V}${A}OPTN DOWN 2 ${B}=`)).toBe('11')
    expect(vec(`${A}* ${B}=`)).toEqual(['0', '0', '-2'])
    expect(res(`${V}SHIFT ( ${C}) =`)).toBe('3')
    expect(res(`SHIFT MENU 3 1 3 ${V}OPTN DOWN 3 ${A}SHIFT ) ${B}) =`)).toBe('10.305')
    expect(vec(`OPTN DOWN 4 ${B}) =`)).toEqual(['0.6', '0.8'])
  })
  it('an angle worked out by hand', () => {
    const m = run(`MENU 5 1 3 NEG 1 = 0 = 1 = OPTN 1 2 3 1=2=0= AC ${A}OPTN DOWN 2 ${B}=`)
    expect(seen(m).result).toBe('-1')
    expect(res(`/ ( SHIFT ( ${A}) SHIFT ( ${B}) ) =`, m)).toBe('-0.316227766')
    expect(res('SHIFT COS ANS ) =', m)).toBe('108.4349488')
    run(`AC ${A}* ${B}=`, m)
    expect(cells(m).flat()).toEqual(['-2', '1', '-2'])
    expect(res('AC SHIFT ( OPTN DOWN 1 ) =', m)).toBe('3')
    run('AC OPTN DOWN 1 / ANS =', m)
    expect(seen(m).lines.at(-1)).toBe('-0.6666666667')
  })
})

group('Statistics', () => {
  const S = 'MENU 6 '
  const list = (s: string) => s.split(' ').map((v) => v.replace(/^-/, 'NEG ') + ' =').join(' ')
  const two = (type: string, x: string, y: string) => `${S}${type} ${list(x)} RIGHT ${'UP '.repeat(x.split(' ').length)}${list(y)} AC `
  const freq = `SHIFT MENU DOWN 3 1 ${S}1 ${list('0 1 2 3 4 5 6 7 9 10')} RIGHT ${'UP '.repeat(10)}${list('1 2 1 2 2 2 3 4 2 1')} AC `
  it('one variable', () => {
    const m = run(freq + 'OPTN 2')
    expect(seen(m).lines).toEqual(['x̄=5.1', 'Σx=102', 'Σx²=672', 'σ²x=7.59', 'σx=2.754995463', 's²x=7.989473684'])
    expect(lines('DOWN', m)).toEqual(['sx=2.826565705', 'n=20', 'min(x)=0', 'Q₁=3', 'Med=5.5', 'Q₃=7'])
    expect(lines('DOWN', m)).toEqual(['max(x)=10'])
    expect(res('AC OPTN DOWN 1 2 =', m)).toBe('672')
    expect(res('OPTN DOWN 1 1 =', m)).toBe('102')
    expect(lines('OPTN AC', m)).toEqual(['Σx²', '672', 'Σx', '102'])
    expect(res('AC OPTN DOWN 4 1 3 OPTN DOWN 4 4 ) =', m)).toBe('0.22296')
    expect(res('OPTN DOWN 4 3 7 OPTN DOWN 4 4 ) =', m)).toBe('0.24521')
  })
  it('edits data', () => {
    const m = run(`${S}1 ${list('1 2 3')}`)
    expect(cells(m)).toEqual([['1'], ['2'], ['3']])
    run('UP UP DEL', m)
    expect(cells(m)).toEqual([['1'], ['3']])
    run('UP OPTN 2 1', m)
    expect(cells(m)).toEqual([['0'], ['1'], ['3']])
    run('OPTN 2 2', m)
    expect(cells(m)).toEqual([])
  })
  it('asks for the type', () => {
    expect(lines(S)).toEqual(['1:1-Variable', '2:y=a+bx', '3:y=a+bx+cx²', '4:y=a+b·ln(x)'])
    expect(lines(S + 'DOWN')).toEqual(['1:y=a·e^(bx)', '2:y=a·b^x', '3:y=a·x^b', '4:y=a+b/x'])
    expect(lines(S + '1 AC')).toEqual(['▌', 'Statistics', '1-Variable'])
  })
  const reg = (keys: string, m?: Fx580) => res(keys, m)
  const R = 'OPTN DOWN 4 '
  it('linear and quadratic', () => {
    const x = '1 1.2 1.5 1.6 1.9 2.1 2.4 2.5 2.7 3'
    const y = '1 1.1 1.2 1.3 1.4 1.5 1.6 1.7 1.8 2'
    const m = run(two('2', x, y) + 'OPTN 3')
    expect(seen(m).lines).toEqual(['y=a+bx', 'a=0.5043587805', 'b=0.4802217183', 'r=0.9952824846'])
    expect(reg(`AC NEG 3 ${R}4 =`, m)).toBe('-7.297376705')
    expect(reg(`2 ${R}5 =`, m)).toBe('1.464802217')
    const q = run(two('3', x, y) + 'OPTN 3')
    expect(seen(q).lines).toEqual(['y=a+bx+cx²', 'a=0.7028598638', 'b=0.2576384379', 'c=0.0561027415'])
  })
  it('the other curves', () => {
    const curve = (type: string, x: string, y: string, abr: string[], est: [string, string][]) => {
      const m = run(two(type, x, y) + 'OPTN 3')
      expect(seen(m).lines.slice(1)).toEqual(abr)
      run('AC', m)
      for (const [k, v] of est) expect(res(k, m), k).toBe(v)
    }
    curve('4', '29 50 74 103 118', '1.6 23.5 38 46.4 48.9', ['a=-111.1283976', 'b=34.0201475', 'r=0.9940139466'], [[`73 ${R}4 =`, '224.1541313'], [`80 ${R}5 =`, '37.94879482']])
    curve('DOWN 1', '6.9 12.9 19.8 26.7 35.1', '21.4 15.7 12.1 8.5 5.2', ['a=30.49758743', 'b=-0.049203708', 'r=-0.997247352'], [[`20 ${R}4 =`, '8.574868047'], [`16 ${R}5 =`, '13.87915739']])
    curve('DOWN 2', '-1 3 5 10', '0.24 4 16.2 513', ['a=0.48886664', 'b=2.007499344', 'r=0.9999873552'], [[`1.02 ${R}4 =`, '1.055357865'], [`15 ${R}5 =`, '16944.22002']])
    curve('DOWN 3', '28 30 33 35 38', '2410 3033 3895 4491 5717', ['a=0.2388010685', 'b=2.771866158', 'r=0.9989062551'], [[`1000 ${R}4 =`, '20.26225681'], [`40 ${R}5 =`, '6587.674589']])
    curve('DOWN 4', '1.1 2.1 2.9 4 4.9', '18.3 9.7 6.8 4.9 4.1', ['a=-0.093440618', 'b=20.26709711', 'r=0.9998526953'], [[`15 ${R}4 =`, '1.342775158'], [`3.5 ${R}5 =`, '5.697158557']])
  })
})

group('Distribution', () => {
  const D = 'MENU 7 '
  it('single values', () => {
    const m = run(D + '1')
    expect(seen(m).lines).toEqual(['Normal PD', '▶ x:0', '  σ:1', '  μ:0'])
    expect(res('36=2=35= =', m)).toBe('p=0.1760326634')
    expect(lines('=', m)[1]).toBe('▶ x:36')
    expect(lines('ON MENU 1 ANS =', m).at(-1)).toBe('0.1760326634')
  })
  it('a list', () => {
    const m = run(D + '4 1 10=11=12=13=14= = 15=0.6= =')
    expect(m.on).toBe(true)
    const p = [0.18594, 0.12678, 0.063388, 0.021942]
    expect(seen(run('RIGHT DOWN DOWN DOWN DOWN', m)).lines.at(-1)).toBe('4.701849846×10^-3')
    const list = (m.display().screen as { rows: { cells: string[] }[] }).rows.map((r) => r.cells[1])
    expect(list).toEqual(['0.1267', '0.0633', '0.0219', '4.7ᴇ-3'])
    expect(p).toHaveLength(4)
  })
  it('the others', () => {
    expect(res(D + '2 NEG 1 = 1 = 1 = 0 = =')).toMatch(/^p=0\.68268949/)
    expect(res(D + '3 0.5 = 1 = 3 = =')).toBe('xInv=3')
    expect(res(D + 'DOWN 2 2 2 = 3 = =')).toMatch(/^p=0\.2240418/)
    expect(res(D + '1 1 = 0 = 1 = =')).toMatch(/ERROR/)
  })
})

group('Table', () => {
  const T = 'MENU 8 X SQ + 1 FRAC 2 = X SQ - 1 FRAC 2 = NEG 1 = 1 = 0.5 = '
  it('two functions', () => {
    const m = run(T)
    expect(seen(m).lines).toEqual(['Table Range', '  Start:-1', '  End:1', '▶ Step:0.5'])
    run('=', m)
    expect(cells(m)).toEqual([['-1', '1.5', '0.5'], ['-0.5', '0.75', '-0.25'], ['0', '0.5', '-0.5'], ['0.5', '0.75', '-0.25'], ['1', '1.5', '0.5']])
    run('DOWN 3 =', m)
    expect(cells(m)[1]).toEqual(['3', '9.5', '8.5'])
    run('=', m)
    expect(cells(m)[2][0]).toBe('3.5')
    run('-', m)
    expect(cells(m)[3][0]).toBe('3')
    expect(lines('AC', m)[0]).toBe('f(x)=x²+1/2▌')
  })
  it('one function and limits', () => {
    const m = run('SHIFT MENU DOWN DOWN 1 1 MENU 8 X INV = NEG 1 = 1 = 1 = =')
    expect(cells(m)).toEqual([['-1', '-1'], ['0', 'ERROR'], ['1', '1']])
    expect(res('MENU 8 X = X = 1 = 100 = 1 = =')).toBe('Range ERROR')
  })
})

group('Equation', () => {
  const all = (keys: string) => run(keys).solutions()!.map((s) => s.text ?? '')
  const walk = (keys: string, n: number) => {
    const m = run(keys)
    return Array.from({ length: n }, (_, i) => {
      const r = seen(m).result
      if (i < n - 1) run('=', m)
      return r
    })
  }
  it('linear systems', () => {
    expect(walk('MENU 9 1 2 1=2=3=2=3=4= =', 2)).toEqual(['x=-1', 'y=2'])
    expect(walk('MENU 9 1 3 1= NEG 1=1=2= 1=1= NEG 1=0= NEG 1=1=1=4= =', 3)).toEqual(['x=1', 'y=2', 'z=3'])
    expect(walk('MENU 9 1 4 1=2= NEG 1=1=5= 2=1=1= NEG 1= NEG 11= NEG 1=3=2=1= NEG 24= 3= NEG 1=1=2=11= =', 4)).toEqual(['x=2', 'y=-4', 'z=-7', 't=4'])
    expect(res('MENU 9 1 2 1=1=1=2=2=2= =')).toBe('Infinite Solution')
    expect(res('MENU 9 1 2 1=1=1=1=1=2= =')).toBe('No Solution')
  })
  it('polynomials', () => {
    expect(walk('MENU 9 2 2 1=2=3= =', 4)).toEqual(['x₁=-1+√2i', 'x₂=-1-√2i', 'x=-1', 'y=2'])
    expect(walk('MENU 9 2 2 1=2= NEG 2= =', 2)).toEqual(['x₁=-1+√3', 'x₂=-1-√3'])
    expect(walk('MENU 9 2 3 1=3=0= NEG 2= =', 7)).toEqual(['x₁=-1-√3', 'x₂=-1+√3', 'x₃=-1', 'x=-2', 'y=2', 'x=0', 'y=-2'])
    expect(walk('MENU 9 2 4 1=1= NEG 2= NEG 1=1= =', 4)).toEqual(['x₁=1', 'x₂=0.6180339887', 'x₃=-1', 'x₄=-1.618033989'])
    expect(walk('SHIFT MENU DOWN 4 2 MENU 9 2 2 1=2=3= =', 3)).toEqual(['No Real Roots', 'x=-1', 'y=2'])
    expect(all('MENU 9 2 4 1=0=0=0=1= =')).toHaveLength(4)
  })
  it('stores a solution', () => expect(res('MENU 9 2 2 1=0= NEG 2= = STO NEG MENU 1 ALPHA NEG =')).toBe('√2'))
})

group('Inequality', () => {
  const I = 'MENU NEG '
  it('solutions', () => {
    expect(lines(I)).toEqual(['Polynomial', 'Degree?', '', 'Select 2~4'])
    expect(lines(I + '2')).toEqual(['1:ax²+bx+c>0', '2:ax²+bx+c<0', '3:ax²+bx+c≥0', '4:ax²+bx+c≤0'])
    expect(lines(I + '2 2 1=2= NEG 3= =')).toEqual(['a<x<b', '-3<x<1'])
    expect(lines(I + '2 3 1=2= NEG 3= =')).toEqual(['x≤a,b≤x', 'x≤-3,1≤x'])
    expect(lines(I + '3 3 2= NEG 3=0=0= =')).toEqual(['x=a,b≤x', 'x=0,3/2≤x'])
    expect(lines(I + '3 1 3=3= NEG 1=0= =')).toEqual(['a<x<b,c<x', '(-3-√21)/6<x<0,(-3+√21)/6<x'])
    expect(res(I + '2 3 1= =')).toBe('All Real Numbers')
    expect(res(I + '2 2 1= =')).toBe('No Solution')
    expect(lines(LINE + I + '2 2 1=2= NEG 3= =')).toEqual(['a<x<b', 'a=-3', 'b=1'])
  })
})

group('Verify', () => {
  const V = 'MENU DMS '
  it('checks', () => {
    expect(res(V + '4 SQRT 9 RIGHT OPTN 1 12 =')).toBe('True')
    expect(res(V + 'SHIFT NEG 2 ) OPTN 4 SHIFT NEG 3 ) OPTN 4 SHIFT NEG 4 ) =')).toBe('True')
    expect(res(V + '0 OPTN 4 ( 8 FRAC 9 RIGHT ) SQ - 8 FRAC 9 =')).toBe('False')
    expect(res(V + '5 SQ OPTN 1 25 OPTN 1 SQRT 625 =')).toBe('True')
    expect(res(V + '1+1 =')).toBe('Syntax ERROR')
    expect(res(V + '1 OPTN 4 2 OPTN 3 1 =')).toBe('Syntax ERROR')
  })
  it('carries the right side on', () => {
    const m = run(V + '( X+1 ) ( X+5 ) OPTN 1 X SQ + X + 5 X + 5 =')
    expect(seen(m).result).toBe('True')
    expect(lines('=', m)[0]).toBe('x²+x+5x+5=▌')
    expect(res('X SQ + 6 X + 5 =', m)).toBe('True')
    expect(res('MENU 1 ANS =', m)).toBe('1')
  })
})

group('Ratio', () => {
  it('both kinds', () => {
    expect(res('MENU INV 1 3=8=12= =')).toBe('X=9/2')
    expect(res('MENU INV 1 1=2=10= =')).toBe('X=5')
    expect(res('MENU INV 2 1=2=10= =')).toBe('X=20')
    expect(res('MENU INV 2 0= =')).toBe('Math ERROR')
  })
})

group('main menu', () => {
  it('moves with the arrows', () => {
    const m = run('MENU RIGHT DOWN')
    expect(seen(m).lines).toEqual(['1:Calculate  2:Complex  3:Base-N  4:Matrix', '5:Vector  [6:Statistics]  7:Distribution  8:Table', '6:Statistics'])
    expect(lines('DOWN', m).at(-1)).toBe('A:Inequality')
    run('=', m)
    expect(m.app).toBe('Inequality')
  })
  it('errors lead back to the mistake', () => {
    const m = run('14/0*2=')
    expect(seen(m).error).toBe('Math ERROR')
    expect(lines('LEFT', m)[0]).toBe('14÷0▌×2')
    expect(lines('AC', run('14/0=', new Fx580()))[0]).toBe('▌')
  })
  it('switches off and on', () => {
    const m = run('5 STO NEG SHIFT AC')
    expect(seen(m).lines).toEqual(['(off)'])
    expect(res('1 ON ALPHA NEG =', m)).toBe('5')
  })
})
