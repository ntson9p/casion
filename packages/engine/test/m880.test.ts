/** Worked examples from the fx-880BTG user's guide, replayed key by key. Menus are written {like > this}. */
import { describe as group, expect, it } from 'vitest'
import { Fx880, KEYBOARD_880, describeWiz, parseKeys } from '../src/index.ts'

type Menu = { spec: { rows: { text: string }[][] }; r: number; c: number }
/** Move the cursor of the open menu to an item and press OK, as a person would. */
function choose(m: Fx880, text: string) {
  const top = (m.menu ?? m.ui) as unknown as Menu
  const { rows } = top.spec
  const r = rows.findIndex((x) => x.some((i) => i.text === text))
  if (r < 0) throw new Error(`no "${text}" in ${rows.flat().map((i) => i.text).join(' | ')}`)
  while (top.r !== r) m.press(top.r < r ? 'DOWN' : 'UP')
  for (const c = rows[r].findIndex((i) => i.text === text); top.c < c; ) m.press('RIGHT')
  m.press('OK')
}
const run = (keys: string, m = new Fx880()) => {
  for (const part of keys.split(/(\{[^}]*\})/)) {
    if (part.startsWith('{')) for (const t of part.slice(1, -1).split(' > ')) choose(m, t)
    else m.type(parseKeys(part, KEYBOARD_880))
  }
  return m
}
const seen = (m: Fx880) => describeWiz(m.display())
const res = (keys: string, m?: Fx880) => {
  const s = seen(run(keys, m))
  return s.result ?? s.error ?? s.lines.join(' / ')
}
const lines = (keys: string, m?: Fx880) => seen(run(keys, m)).lines
const signs = (m: Fx880) => seen(m).indicators
const steps = (start: string, ...rest: [string, string][]) => {
  const m = run(start)
  for (const [keys, want] of rest) expect(res(keys, m), keys).toBe(want)
  return m
}
/** The numbers of a data editor or table. */
const cells = (m: Fx880) => m.table()!.map((r) => r.map((v) => (typeof v === 'object' ? m.plain(v) : v)))
const set = (...path: string[]) => `SETTINGS {${path.join(' > ')}} AC `
const LINE = set('Calc Settings', 'Input/Output', 'LineI/LineO')
const DECI = set('Calc Settings', 'Input/Output', 'MathI/DecimalO')
const LINED = set('Calc Settings', 'Input/Output', 'LineI/DecimalO')
const RAD = set('Calc Settings', 'Angle Unit', 'Radian')
const ENG = set('Calc Settings', 'Engineer Symbol', 'On')
const VERIFY = 'TOOLS {Verify ON} '
/** Open an app from HOME. */
const app = (name: string, m = new Fx880()) => {
  m.press('HOME')
  const apps = ['Calculate', 'Statistics', 'Distribution', 'Spreadsheet', 'Table', 'Equation', 'Inequality', 'Complex', 'Base-N', 'Matrix', 'Vector', 'Ratio', 'Math Box']
  const ui = m.ui as unknown as { i: number }
  while (ui.i < apps.indexOf(name)) m.press('RIGHT')
  while (ui.i > apps.indexOf(name)) m.press('LEFT')
  m.press('OK')
  return m
}

group('HOME and menus', () => {
  it('shows the apps in the order of the device', () => {
    const m = run('HOME')
    expect(seen(m).lines).toEqual(['[Calculate]  Statistics  Distribution', 'Spreadsheet  Table  Equation'])
    expect(lines('DOWN DOWN', m)).toEqual(['Spreadsheet  Table  Equation', '[Inequality]  Complex  Base-N'])
    expect(lines('DOWN DOWN DOWN', m)).toEqual(['Matrix  Vector  Ratio', '[Math Box]'])
  })
  it('SETTINGS and its pages', () => {
    const m = run('SETTINGS')
    expect(seen(m).lines).toEqual(['▶ Calc Settings >', 'System Settings >', 'Reset >', 'Get Started'])
    expect(lines('OK', m)).toEqual(['▶ Input/Output >', 'Angle Unit >', 'Number Format >', 'Engineer Symbol >'])
    expect(lines('OK', m)).toEqual(['▶ (•) MathI/MathO', '( ) MathI/DecimalO', '( ) LineI/LineO', '( ) LineI/DecimalO'])
    expect(lines('DOWN OK', m)).toEqual(['( ) MathI/MathO', '▶ (•) MathI/DecimalO', '( ) LineI/LineO', '( ) LineI/DecimalO'])
    expect(lines('BACK PGDN PGDN', m).at(-1)).toBe('▶ Digit Separator >')
    expect(res('AC 1 FRAC 200 EXE', m)).toBe('5×10^-3')
  })
  it('CATALOG of Calculate', () => {
    const m = run('CATALOG')
    expect(seen(m).lines).toEqual(['▶ Func Analysis >', 'Probability >', 'Numeric Calc >', 'Angle/Coord/Sexa >'])
    expect(lines('UP UP', m)).toContain('▶ Atomic Table >')
  })
  it('number formats', () => {
    const IO = DECI
    expect(res(`${IO}${set('Calc Settings', 'Number Format', 'Fix', 'Fix 3')}1/6 EXE`)).toBe('0.167')
    expect(res(`${IO}${set('Calc Settings', 'Number Format', 'Sci', 'Sci 3')}1/6 EXE`)).toBe('1.67×10^-1')
    expect(res(`${IO}${set('Calc Settings', 'Number Format', 'Sci', 'Sci 10')}1/6 EXE`)).toBe('1.666666667×10^-1')
    expect(res(`${IO}1/200 EXE`)).toBe('5×10^-3')
    expect(res(`${IO}${set('Calc Settings', 'Number Format', 'Norm', 'Norm 2')}1/200 EXE`)).toBe('0.005')
  })
  it('the four input and output formats', () => {
    expect(res('1 FRAC 200 EXE')).toBe('1/200')
    expect(res(`${LINE}1 FRAC 200 EXE`)).toBe('1⌟200')
    expect(res(`${LINED}1 FRAC 200 EXE`)).toBe('5×10^-3')
  })
  it('decimal mark, separators and language', () => {
    expect(res(`${set('Calc Settings', 'Decimal Mark', 'Comma')}SHIFT EXE 1.5 SHIFT EXE`)).toBe('1,5')
    expect(res(`${set('Calc Settings', 'Digit Separator', 'On')}1234567*10 EXE`)).toBe('12 345 670')
    expect(lines(`${set('System Settings', 'Language', 'Tiếng Việt')}HOME`)[0]).toBe('[Tính toán]  Thống kê  Phân phối')
  })
  it('contrast', () => {
    const m = run('SETTINGS {System Settings > Contrast} RIGHT RIGHT')
    expect(m.set.contrast).toBe(7)
    expect(lines('BACK', m)[0]).toBe('▶ Contrast >')
  })
})

group('input', () => {
  it('basic rules', () => {
    expect(res('4 * SIN 30 ) * ( 30 + 10 * 3 ) EXE')).toBe('120')
    expect(res('7*8-4*5 EXE')).toBe('36')
    expect(lines('6/2(1+2) EXE')[0]).toBe('6÷(2(1+2))')
    expect(lines('6/2 SHIFT 7 EXE')[0]).toBe('6÷(2π)')
  })
  it('fractions, powers and roots', () => {
    expect(res('2 FRAC 3 RIGHT + SHIFT FRAC 1 RIGHT 1 DOWN 2 EXE')).toBe('13/6')
    expect(res('SHIFT FRAC 1 RIGHT 1 RIGHT 2 RIGHT + 2 FRAC 3 EXE')).toBe('13/6')
    expect(res('SHIFT FRAC 3 RIGHT 1 RIGHT 2 RIGHT + SHIFT FRAC 5 RIGHT 3 RIGHT 2 EXE')).toBe('10')
    expect(res(`${LINE}2 FRAC 3 + 1 FRAC 1 FRAC 2 EXE`)).toBe('13⌟6')
    expect(res('( 5 SQ ) POW 3 EXE')).toBe('15625')
    expect(res('SQRT 2 RIGHT * 3 EXE')).toBe('3√2')
    expect(res(`${LINE}SQRT 2 ) * 3 EXE`)).toBe('4.242640687')
    expect(res('SHIFT SQRT 5 RIGHT 32 EXE')).toBe('2')
    expect(res('10 SHIFT POW EXE')).toBe('1/10')
    expect(res('1.23 EXP 3 EXE')).toBe('1230')
  })
  it('INS puts what follows into a template', () => {
    expect(lines('1 + 7 FRAC 6 LEFT LEFT LEFT LEFT SHIFT DEL SQRT')[0]).toBe('1+√(▌7/6)')
  })
  it('Undo', () => {
    const m = run('1 + 7 FRAC 6 RIGHT DEL AC 12')
    expect(lines('TOOLS {Undo}', m)[0]).toBe('1▌')
    expect(lines('TOOLS {Undo}', m)[0]).toBe('12▌')
  })
  it('PGUP and PGDN go to the ends', () => {
    const m = run('123 PGUP')
    expect(seen(m).lines[0]).toBe('▌123')
    expect(lines('PGDN', m)[0]).toBe('123▌')
  })
  it('results can be edited', () => {
    steps('4*3+2 EXE', ['', '14'])
    const m = run('4*3+2 EXE LEFT DEL DEL')
    expect(res('-7 EXE', m)).toBe('5')
    expect(lines('BACK', m)[0]).toBe('4×3-7▌')
  })
})

group('memory', () => {
  it('Ans, PreAns and history', () => {
    expect(res('3*4 EXE /30 EXE')).toBe('2/5')
    expect(res('123+456 EXE 789- ANS EXE')).toBe('210')
    const m = run('1 EXE 1 EXE')
    for (const want of ['2', '3', '5']) expect(res('ANS + SHIFT ANS EXE', m)).toBe(want)
    expect(lines('UP UP', m)).toEqual(['Ans+PreAns', '2'])
    expect(signs(m)).toContain('▼')
    run('HOME OK UP', m)
    expect(seen(m).lines[0]).toBe('▌')
  })
  it('variables: store, change, recall', () => {
    const m = run('3+5 EXE VAR OK')
    expect(seen(m).lines).toEqual(['▶ Store', 'Recall', 'Edit'])
    expect(res('OK', m)).toBe('8')
    expect(lines('VAR', m)[0]).toBe('▶ A=8   B=0')
    expect(lines('1', m)).toEqual(['A=1▌'])
    expect(lines('EXE', m)[0]).toBe('▶ A=1   B=0')
    expect(lines('BACK AC VAR OK', m)).toEqual(['▶ Store (off)', 'Recall', 'Edit'])
    expect(lines('{Recall}', m)[0]).toBe('A▌')
    expect(res('EXE', m)).toBe('1')
    expect(res('8 EXE VAR OK OK SHIFT 4 *10 EXE', m)).toBe('80')
    expect(lines('VAR DOWN DOWN DOWN DOWN', m)[4]).toBe('▶ z=0')
  })
  it('edit a variable from its menu', () => {
    const m = run('VAR RIGHT OK {Edit}')
    expect(seen(m).lines).toEqual(['B=▌'])
    expect(lines('2 FRAC 4 EXE', m)[0]).toBe('A=0   ▶ B=0.5')
  })
  it('CALC', () => {
    const m = run('3 SHIFT 4 + SHIFT 5 TOOLS {CALC}')
    expect(lines('5 EXE', m).at(-1)).toBe('B=0')
    expect(res('10 EXE EXE', m)).toBe('25')
    expect(lines('EXE', m).at(-1)).toBe('A=5')
    expect(lines('BACK', m)[0]).toBe('3A+B▌')
  })
})

group('FORMAT', () => {
  it('goes from one form to another and back', () => {
    const m = steps('3/2 EXE', ['', '3/2'], ['FORMAT {Decimal}', '1.5'], ['FORMAT {Mixed Fraction}', '1 1/2'], ['EXE', '3/2'])
    expect(lines('AC UP', m)).toEqual(['3÷2', '3/2'])
  })
  it('multiples of π', () => {
    const m = run('SHIFT 7 / 6 EXE')
    expect(seen(m).result).toBe('(1/6)π')
    expect(lines('FORMAT', m)).toEqual(['▶ Standard', 'Decimal', 'ENG Notation', 'Sexagesimal'])
    expect(res('{Decimal}', m)).toBe('0.5235987756')
    expect(res('FORMAT {Standard}', m)).toBe('(1/6)π')
  })
  it('prime factors', () => {
    expect(res('1014 EXE FORMAT {Prime Factor}')).toBe('2×3×13^2')
    expect(res('2036162 EXE FORMAT {Prime Factor}')).toBe('2×(1018081)')
  })
  it('recurring decimals', () => {
    const REC = 'CATALOG {Numeric Calc > Recurring Decimal} '
    const m = run(`3. ${REC}021 RIGHT + 0. ${REC}312 EXE`)
    expect(seen(m).result).toBe('10/3')
    expect(res('FORMAT {Recurring Decimal}', m)).toBe('3.(3)')
  })
  it('improper and mixed fractions', () => {
    steps('13 FRAC 4 EXE', ['FORMAT {Mixed Fraction}', '3 1/4'], ['FORMAT {Improper Fraction}', '13/4'])
    steps(`${LINE}3.25 EXE`, ['', '3.25'], ['FORMAT {Improper Fraction}', '13⌟4'], ['FORMAT {Mixed Fraction}', '3⌟1⌟4'])
  })
  it('engineering notation', () => {
    const m = steps('1234 EXE', ['FORMAT {ENG Notation}', '1.234×10^3'], ['RIGHT', '1234×10^0'], ['LEFT', '1.234×10^3'], ['LEFT', '0.001234×10^6'], ['5', '0.001234×10^6'], ['BACK', '0.001234×10^6'])
    expect(res('+1 EXE', m)).toBe('1235')
  })
  it('engineer symbols', () => {
    const K = 'CATALOG {Engineer Symbol > Kilo} '
    expect(res(`${ENG}500 ${K}EXE`)).toBe('500k')
    steps(`${ENG}999 ${K}+25 ${K}EXE`, ['', '1.024M'], ['FORMAT {ENG Notation}', '1024k'], ['RIGHT', '1024000'], ['LEFT', '1024k'])
  })
  it('sexagesimal', () => {
    steps('1.25 EXE', ['', '5/4'], ['FORMAT {Sexagesimal}', '1°15′0″'])
    const D = 'SHIFT + '
    steps(`2 ${D}20 ${D}30 ${D}+ 0 ${D}9 ${D}30 ${D}EXE`, ['', '2°30′0″'], ['FORMAT {Decimal}', '2.5'], ['FORMAT {Sexagesimal}', '2°30′0″'])
  })
  it('has no menu for pairs', () => {
    const m = run('5 CATALOG {Func Analysis > Remainder} 2 EXE FORMAT')
    expect(seen(m).result).toBe('2,R=1')
  })
})

group('advanced calculations', () => {
  const F = (t: string) => `CATALOG {Func Analysis > ${t}} `
  it('calculus', () => {
    expect(res(`${RAD}${F('Derivative(d/dx)')}SIN X ) RIGHT SHIFT 7 FRAC 2 EXE`)).toBe('0')
    expect(res(`${LINE}${RAD}${F('Derivative(d/dx)')}SIN X ) SHIFT ) SHIFT 7 FRAC 2 ) EXE`)).toBe('0')
    expect(res(`${F('Integration(∫)')}SHIFT LOGAB X ) DOWN 1 UP SHIFT 8 EXE`)).toBe('1')
    expect(res(`${LINE}${F('Integration(∫)')}SHIFT LOGAB X ) SHIFT ) 1 SHIFT ) SHIFT 8 ) EXE`)).toBe('1')
    expect(res(`${F('Summation(Σ)')}X + 1 DOWN 1 UP 5 EXE`)).toBe('20')
    expect(res(`${F('Product(Π)')}X + 1 DOWN 1 UP 5 EXE`)).toBe('720')
    expect(res(`${LINE}${F('Product(Π)')}X + 1 SHIFT ) 1 SHIFT ) 5 ) EXE`)).toBe('720')
  })
  it('remainder', () => {
    expect(res(`${LINE}5 ${F('Remainder')}2 EXE`)).toBe('2; R=1')
    expect(res(`5 ${F('Remainder')}2 EXE ANS EXE`)).toBe('2')
  })
  it('logarithms', () => {
    expect(res('SHIFT SQ 1000 ) EXE')).toBe('3')
    expect(res('SHIFT SQ 2 SHIFT ) 16 ) EXE')).toBe('4')
    expect(res('LOGAB 2 RIGHT 16 EXE')).toBe('4')
    expect(res('SHIFT LOGAB 90 ) EXE')).toBe('4.49980967')
  })
  it('probability', () => {
    const P = (t: string) => `CATALOG {Probability > ${t}} `
    expect(res(`150*20 ${P('%')}EXE`)).toBe('30')
    expect(res(`660/880 ${P('%')}EXE`)).toBe('75')
    expect(res(`3500-3500*25 ${P('%')}EXE`)).toBe('2625')
    expect(res(`( 5+3 ) ${P('Factorial(!)')}EXE`)).toBe('40320')
    expect(res(`10 ${P('Permutation(P)')}4 EXE`)).toBe('5040')
    expect(res(`10 ${P('Combination(C)')}4 EXE`)).toBe('210')
    expect(Number(res(`1000 ${P('Random Number')}EXE`))).toBeLessThan(1000)
    expect(res(`${P('Random Integer')}1 SHIFT ) 6 ) EXE`)).toMatch(/^[1-6]$/)
  })
  it('numeric functions', () => {
    const N = (t: string) => `CATALOG {Numeric Calc > ${t}} `
    expect(res(`${N('GCD')}28 SHIFT ) 35 ) EXE`)).toBe('7')
    expect(res(`${N('LCM')}9 SHIFT ) 15 ) EXE`)).toBe('45')
    expect(res(`${N('Absolute Value')}2-7 EXE`)).toBe('5')
    expect(res(`${LINE}${N('Absolute Value')}2-7 ) EXE`)).toBe('5')
    expect(res(`${N('Integer Part')}SHIFT - 3.5 ) EXE`)).toBe('-3')
    expect(res(`${N('Largest Integer')}SHIFT - 3.5 ) EXE`)).toBe('-4')
    const FIX = DECI + set('Calc Settings', 'Number Format', 'Fix', 'Fix 3')
    expect(res(`${FIX}10/3*3 EXE`)).toBe('10.000')
    expect(res(`${FIX}${N('Round Off')}10/3 ) *3 EXE`)).toBe('9.999')
  })
  it('angles and coordinates', () => {
    const A = (t: string) => `CATALOG {Angle/Coord/Sexa > ${t}} `
    expect(res(`SHIFT 7 FRAC 2 RIGHT ${A('Radians')}EXE`)).toBe('90')
    expect(res(`${A('Rect to Polar')}SQRT 2 RIGHT SHIFT ) SQRT 2 RIGHT ) EXE`)).toBe('r=2,θ=45')
    const m = run(`${A('Polar to Rect')}SQRT 2 RIGHT SHIFT ) 45 ) EXE`)
    expect(seen(m).result).toBe('x=1,y=1')
    expect(lines('VAR', m)[3]).toBe('x=1   y=1')
  })
  it('hyperbolic and trigonometric functions', () => {
    expect(res('CATALOG {Hyperbolic/Trig > sinh} 1 ) EXE')).toBe('1.175201194')
    expect(res('SIN 30 ) EXE')).toBe('1/2')
    expect(res('CATALOG {Hyperbolic/Trig > sin⁻¹} 1 ) EXE')).toBe('90')
  })
  it('constants, conversions and atomic weights', () => {
    const m = run('CATALOG {Sci Constants > Universal}')
    expect(seen(m).lines).toEqual(['▶ h   ħ', 'c   ε0', 'μ0   Z0', 'G   lP', 'tP'])
    expect(res('{c} EXE', m)).toBe('299792458')
    expect(res(`${LINE}5 CATALOG {Unit Conversions > Length > cm▸in} EXE`)).toBe('1.968503937')
    const p = run('CATALOG {Atomic Table > Periodic Table}')
    expect(seen(p).lines).toEqual(['1', 'H', '1.008'])
    expect(lines('DOWN DOWN DOWN RIGHT RIGHT', p)).toEqual(['21', 'Sc', '44.955908'])
    expect(lines('OK', p)[0]).toBe('AtWt 21▌')
    expect(res('EXE', p)).toBe('44.955908')
    expect(res('CATALOG {Atomic Table > Atomic Weight} 8 EXE')).toBe('15.999')
  })
  it('exact results stay within the limits of the display', () => {
    expect(res(`${LINE}1 FRAC 1 FRAC 123456 EXE`)).toBe('123457⌟123456')
    expect(res(`${LINE}1 FRAC 1 FRAC 1234567 EXE`)).toBe('1.00000081')
  })
})

group('f(x) and g(x)', () => {
  it('defines, uses and combines them', () => {
    const m = run('FUNC')
    expect(seen(m).lines).toEqual(['▶ f(x)', 'g(x)', 'Define f(x)', 'Define g(x)'])
    expect(lines('{Define f(𝑥)}', m)).toEqual(['f(x)=▌'])
    run('X SQ + 1 EXE', m)
    expect(lines('FUNC {f(𝑥)}', m)[0]).toBe('f(▌')
    expect(res('3 ) EXE', m)).toBe('10')
    run('AC FUNC {Define g(𝑥)} FUNC', m)
    expect(seen(m).lines).toEqual(['▶ f(x)'])
    run('{f(𝑥)} X ) *2 -X EXE', m)
    expect(res('FUNC {g(𝑥)} 3 ) EXE', m)).toBe('17')
  })
  it('errors', () => {
    expect(res('FUNC {f(𝑥)} 3 ) EXE')).toBe('Not Defined')
    const m = run('FUNC {Define f(𝑥)} FUNC {g(𝑥)} X ) EXE FUNC {Define g(𝑥)} FUNC {f(𝑥)} X ) EXE')
    expect(res('FUNC {f(𝑥)} 1 ) EXE', m)).toBe('Circular ERROR')
  })
  it('are cleared by ON', () => {
    expect(res('FUNC {Define f(𝑥)} X EXE ON FUNC {f(𝑥)} 3 ) EXE')).toBe('Not Defined')
  })
})

group('Verify', () => {
  const V = (t: string) => `CATALOG {Verify > ${t}} `
  it('in Calculate', () => {
    const m = run(`${VERIFY}4 SQRT 9 RIGHT ${V('=')}12 EXE`)
    expect(seen(m).result).toBe('True')
    expect(signs(m)).toEqual(['Math', 'D', '✓', '▲'])
    expect(res(`AC 0 ${V('<')}( 8 FRAC 9 RIGHT ) SQ - 8 FRAC 9 EXE`, m)).toBe('False')
    expect(res('AC ANS SHIFT ( 0 EXE', m)).toBe('True')
    expect(res('AC 5 EXE', m)).toBe('Syntax ERROR')
  })
  it('carries the right-hand side on', () => {
    const m = run(`${VERIFY}( X + 1 ) ( X + 5 ) SHIFT ( X SQ + X + 5 X + 5 EXE`)
    expect(seen(m).result).toBe('True')
    expect(lines(V('='), m)[0]).toBe('x²+x+5x+5=▌')
    expect(res('X SQ + 6 X + 5 EXE', m)).toBe('True')
  })
  it('chains of relations', () => {
    expect(res(`${VERIFY}1 ${V('≤')}1 ${V('<')}1+1 EXE`)).toBe('True')
    expect(res(`${VERIFY}5 ${V('≤')}6 ${V('≥')}4 EXE`)).toBe('Syntax ERROR')
    expect(res(`${VERIFY}4 ${V('<')}6 ${V('≠')}8 EXE`)).toBe('Syntax ERROR')
    expect(res(`${VERIFY}2+3 ${V('=')}5 ${V('≠')}2+5 ${V('=')}8 EXE`)).toBe('False')
  })
  it('stays on for the same app only', () => {
    const m = run(VERIFY)
    expect(signs(run('HOME OK', m))).toContain('✓')
    app('Complex', m)
    expect(signs(m)).not.toContain('✓')
    app('Calculate', m)
    expect(signs(m)).not.toContain('✓')
  })
  it('in Complex', () => {
    const m = run(VERIFY, app('Complex'))
    expect(res('SHIFT 9 SQ SHIFT ( SHIFT - 1 EXE', m)).toBe('True')
  })
})

group('Statistics', () => {
  const ONE = '1 EXE 2 EXE 3 EXE 4 EXE 5 EXE 6 EXE 7 EXE 8 EXE 9 EXE 10 EXE DOWN RIGHT DOWN 2 EXE DOWN 2 EXE 2 EXE 2 EXE 3 EXE 4 EXE 2 EXE'
  const start = (kind: string, more = '') => run(`{${kind}} ${more}`, app('Statistics'))
  it('one variable with frequencies', () => {
    const m = start('1-Variable', `TOOLS {Frequency > On} AC ${ONE}`)
    expect(cells(m).map((r) => r[1])).toEqual(['1', '2', '1', '2', '2', '2', '3', '4', '2', '1'])
    expect(lines('OK', m)).toEqual(['▶ 1-Var Results', 'Statistics Calc'])
    expect(lines('OK', m)).toEqual(['x̄=5.95', 'Σx=119', 'Σx²=837', 'σ²x=6.4475', 'σx=2.539192785', 's²x=6.786842105'])
    expect(lines('DOWN', m)).toEqual(['sx=2.605156829', 'n=20', 'min(x)=1', 'Q₁=4', 'Med=6.5', 'Q₃=8'])
    expect(lines('DOWN', m)).toEqual(['max(x)=10'])
    run('BACK OK {Statistics Calc}', m)
    expect(seen(m).lines).toEqual(['▌', 'Statistics', '1-Variable'])
    expect(res('2 CATALOG {Statistics > Norm Dist > ▸t} EXE', m)).toBe('-1.555612486')
    expect(res('CATALOG {Statistics > Norm Dist > P(} ANS ) EXE', m)).toBe('0.0599')
    expect(lines('TOOLS {1-Var Results}', m)[0]).toBe('x̄=5.95')
    expect(res('BACK CATALOG {Statistics > Summation > Σx} EXE', m)).toBe('119')
    run('AC BACK', m)
    expect(cells(m)).toHaveLength(10)
  })
  it('two variables and regression', () => {
    const m = start('2-Variable', '1.0 EXE 1.2 EXE 1.5 EXE 1.6 EXE 1.9 EXE 2.1 EXE 2.4 EXE 2.5 EXE 2.7 EXE 3.0 EXE DOWN RIGHT 1.0 EXE 1.1 EXE 1.2 EXE 1.3 EXE 1.4 EXE 1.5 EXE 1.6 EXE 1.7 EXE 1.8 EXE 2.0 EXE')
    expect(lines('OK {2-Var Results}', m)).toEqual(['x̄=1.99', 'Σx=19.9', 'Σx²=43.57', 'σ²x=0.3969', 'σx=0.63', 's²x=0.441'])
    expect(lines('DOWN DOWN', m)).toEqual(['σy=0.3039736831', 's²y=0.1026666667', 'sy=0.3204163958', 'Σxy=30.96', 'Σx³=102.451', 'Σx²y=71.244'])
    expect(lines('BACK OK {Reg Results}', m)[0]).toBe('▶ y=a+bx')
    expect(lines('{y=a+bx}', m)).toEqual(['y=a+bx', 'a=0.5043587805', 'b=0.4802217183', 'r=0.9952824846'])
    expect(lines('BACK OK {Reg Results > y=a+bx+cx²}', m)).toEqual(['y=a+bx+cx²', 'a=0.7028598638', 'b=0.2576384379', 'c=0.0561027415'])
    run('BACK OK {Statistics Calc > y=a+bx}', m)
    expect(seen(m).lines.slice(1)).toEqual(['Statistics', 'y=a+bx'])
    expect(res('5.5 CATALOG {Statistics > Regression > ŷ} EXE', m)).toBe('3.145578231')
    expect(lines('TOOLS', m)).toEqual(['▶ 2-Var Results', 'Reg Results', 'Select Reg Type >'])
    expect(lines('{Select Reg Type > y=a+bx+cx²}', m).at(-1)).toBe('y=a+bx+cx²')
  })
  it('sorting and editing', () => {
    const m = start('2-Variable', '170 EXE 179 EXE 173 EXE DOWN RIGHT 66 EXE 75 EXE 68 EXE TOOLS {Sort > x Ascending}')
    expect(cells(m)).toEqual([['170', '66'], ['173', '68'], ['179', '75']])
    run('TOOLS {Sort > y Descending}', m)
    expect(cells(m)).toEqual([['179', '75'], ['173', '68'], ['170', '66']])
    run('TOOLS {Edit > Insert Row}', m)
    expect(cells(m)[0]).toEqual(['0', '0'])
    run('DEL', m)
    expect(cells(m)).toHaveLength(3)
  })
  it('keeps its data until they are deleted', () => {
    const m = start('1-Variable', '5 EXE 6 EXE')
    app('Calculate', m)
    app('Statistics', m)
    run('{1-Variable}', m)
    expect(cells(m)).toHaveLength(2)
    run('ON {1-Variable}', m)
    expect(cells(m)).toHaveLength(2)
    run('BACK {2-Variable}', m)
    expect(cells(m)).toHaveLength(0)
  })
  it('allows 160, 80 or 53 rows', () => {
    const max = (m: Fx880) => (m.ui as unknown as { spec: { open: number } }).spec.open
    expect(max(start('1-Variable'))).toBe(160)
    expect(max(start('2-Variable'))).toBe(80)
    expect(max(start('2-Variable', 'TOOLS {Frequency > On} AC'))).toBe(53)
  })
})

group('Distribution', () => {
  it('normal density', () => {
    const m = run('{Normal PD}', app('Distribution'))
    expect(lines('36 EXE 35 EXE 2 EXE', m)).toEqual(['Normal PD', '  μ:35', '  σ:2', '▶ [Execute]'])
    expect(res('EXE', m)).toBe('p=0.1760326634')
    expect(lines('BACK', m)[0]).toBe('Normal PD')
  })
  it('a list of binomial probabilities', () => {
    const m = run('{Binomial CD > List} 2 EXE 3 EXE 4 EXE 5 EXE OK 5 EXE 0.5 EXE EXE', app('Distribution'))
    expect(cells(m)).toEqual([['2', '0.5'], ['3', '0.8125'], ['4', '0.96875'], ['5', '1']])
    expect(lines('OK', m)[0]).toBe('Binomial CD')
    run('BACK TOOLS {Edit > Delete All}', m)
    expect(cells(m)).toEqual([])
  })
  it('remembers parameters by name', () => {
    const m = run('{Normal PD} 36 EXE 35 EXE 2 EXE BACK {Normal CD}', app('Distribution'))
    expect(lines('DOWN DOWN', m).slice(-1)).toEqual(['▶ μ:35'])
  })
})

group('Spreadsheet', () => {
  const A = 'SHIFT 4 '
  const B = 'SHIFT 5 '
  const EQ = 'SHIFT ( '
  const CAT = (t: string) => `CATALOG {Spreadsheet > ${t}} `
  const grid = (m: Fx880) => Object.fromEntries([...m.sheet.cells].map(([k, c]) => [k, c.v === 'ERROR' ? 'ERROR' : m.plain(c.v)]))
  const first = () => run(`7*5 EXE 7*6 EXE ${A}2 +7 EXE UP UP UP RIGHT ${EQ}${A}1 +7 EXE`, app('Spreadsheet'))
  it('constants and formulas', () => {
    const m = first()
    expect(grid(m)).toEqual({ A1: '35', A2: '42', A3: '49', B1: '42' })
    expect(lines('UP', m).at(-1)).toBe('B1: =A1+7')
    run('LEFT 1 EXE', m)
    expect(grid(m)).toMatchObject({ A1: '1', B1: '8' })
  })
  it('Grab', () => {
    const m = run(`${EQ}${CAT('Grab')}LEFT`, first())
    expect(seen(m).lines.at(-1)).toBe('Set:[OK]')
    expect(lines('OK', m).at(-1)).toBe('B2: =A2▌')
    run('+7 EXE', m)
    expect(grid(m).B2).toBe('49')
  })
  it('sums', () => {
    const m = run(`LEFT DOWN DOWN ${EQ}${CAT('Sum')}${A}1 ${CAT(':')}${A}3 ) EXE`, first())
    expect(grid(m).A4).toBe('126')
    expect(lines('UP', m).at(-1)).toBe('A4: =Sum(A1:A3)')
  })
  it('fills a range with a formula, then with values', () => {
    const m = run(`UP TOOLS {Fill Formula} 2 ${A}1 -3 EXE`, first())
    expect(seen(m).lines).toEqual(['Fill Formula', '  Form=2A1-3', '▶ Range:B1:B1', '  [Confirm]'])
    run('OK DOWN DEL 3 EXE OK', m)
    expect(grid(m)).toMatchObject({ B1: '67', B2: '81', B3: '95' })
    run(`RIGHT TOOLS {Fill Value} ${B}1 *3 EXE OK DOWN DEL 3 EXE OK`, m)
    expect(grid(m)).toMatchObject({ C1: '201', C2: '243', C3: '285' })
    expect(seen(m).lines.at(-1)).toBe('C1: 201')
  })
  it('copies relative references and cuts them unchanged', () => {
    const m = run('UP TOOLS {Copy & Paste} DOWN RIGHT RIGHT OK', first())
    expect(m.sheet.cells.get('D2')!.f).toEqual(['=', 'vC', '2', '+', '7'])
    run('BACK UP UP LEFT LEFT TOOLS {Cut & Paste} DOWN DOWN OK', m)
    expect(m.sheet.cells.get('B3')!.f).toEqual(['=', 'vA', '1', '+', '7'])
    expect(m.sheet.cells.has('B1')).toBe(false)
    run(`UP UP LEFT ${EQ}${A}1 0 + CATALOG {Spreadsheet > $} ${B}2 EXE`, m)
    expect(m.sheet.cells.get('A1')!.f).toEqual(['=', 'vA', '1', '0', '+', '$', 'vB', '2'])
    expect(grid(m).A1).toBe('0')
  })
  it('names pushed off the sheet spoil the cell', () => {
    const m = run('UP TOOLS {Copy & Paste} LEFT OK', first())
    expect(grid(m).A1).toBe('ERROR')
    expect(seen(m).lines.at(-1)).not.toBe('')
    expect(lines('BACK', m).at(-1)).toBe('A1: =?1+7')
  })
  it('counts memory', () => {
    const m = run('TOOLS {Available Memory}', first())
    expect(seen(m).lines[1]).toBe(`  Bytes: ${1700 - 14 * 3 - (5 + 15)}`)
    run('OK TOOLS {Delete All}', m)
    expect(grid(m)).toEqual({})
  })
  it('works things out by hand when asked to', () => {
    const m = run('TOOLS {Auto Calc > Off} AC UP LEFT 1 EXE', first())
    expect(grid(m).B1).toBe('42')
    run('TOOLS {Recalculate}', m)
    expect(grid(m).B1).toBe('8')
    run('UP RIGHT TOOLS {Show Cell > Value} AC', m)
    expect(seen(m).lines.at(-1)).toBe('B1: 8')
  })
  it('is cleared by ON but not by another app', () => {
    const m = app('Calculate', first())
    app('Spreadsheet', m)
    expect(m.sheet.cells.size).toBe(4)
    run('ON', m)
    expect(m.sheet.cells.size).toBe(0)
  })
  it('a cell that needs itself is an error', () => {
    const m = run(`${EQ}${A}1 EXE`, app('Spreadsheet'))
    expect(grid(m).A1).toBe('ERROR')
  })
})

group('Table', () => {
  const start = () => {
    const m = app('Table')
    expect(seen(m).lines.at(-1)).toBe('f(x)/g(x):None')
    return run('TOOLS {Define f(𝑥)/g(𝑥) > Define f(𝑥)} X SQ + 1 FRAC 2 EXE TOOLS {Define f(𝑥)/g(𝑥) > Define g(𝑥)} X SQ - 1 FRAC 2 EXE TOOLS {Table Range} SHIFT - 1 EXE 1 EXE 0.5 EXE', m)
  }
  it('makes a table of two functions', () => {
    const m = start()
    expect(seen(m).lines).toEqual(['Table Range', '  End:1', '  Step:0.5', '▶ [Execute]'])
    run('EXE', m)
    expect(cells(m)).toEqual([['-1', '1.5', '0.5'], ['-0.5', '0.75', '-0.25'], ['0', '0.5', '-0.5'], ['0.5', '0.75', '-0.25'], ['1', '1.5', '0.5']])
    run('2 EXE', m)
    expect(cells(m)[0]).toEqual(['2', '4.5', '3.5'])
  })
  it('new definitions and other types', () => {
    const m = run('EXE TOOLS {Define f(𝑥)/g(𝑥) > Define f(𝑥)} AC X EXE', start())
    expect(cells(m)[0]).toEqual(['-1', '-1', '0.5'])
    run('TOOLS {Table Type > g(𝑥)} AC', m)
    expect(cells(m)).toEqual([])
    expect(lines('TOOLS {Table Range}', m)[1]).toBe('▶ Start:-1')
  })
  it('Verify', () => {
    const m = run('EXE TOOLS {Verify ON}', start())
    expect(cells(m)[0]).toEqual(['-1', undefined, undefined])
    expect(lines('RIGHT', m).at(-1)).toBe('Enter Value')
    expect(lines('1.5 EXE', m)).toEqual(['True', '▶ OK'])
    run('OK', m)
    expect(cells(m)[0]).toEqual(['-1', '1.5', undefined])
    expect(lines('9 EXE', m)[0]).toBe('False')
    run('BACK TOOLS {Verify OFF}', m)
    expect(cells(m)[1]).toEqual(['-0.5', '0.75', '-0.25'])
  })
  it('what other apps and ON leave behind', () => {
    const m = run('EXE', start())
    app('Calculate', m)
    app('Table', m)
    expect(cells(m)).toEqual([])
    expect(m.fns.f).not.toEqual([])
    run('TOOLS {Table Range} 2 EXE 3 EXE 1 EXE EXE ON', m)
    expect(cells(m)).toEqual([])
    expect(m.fns.f).toEqual([])
    expect(m.tab.start.d.toString()).toBe('2')
  })
})

group('Equation', () => {
  const N = 'SHIFT - '
  it('three linear equations', () => {
    const m = run(`{Simul Equation > 3 Unknowns} 1 EXE ${N}1 EXE 1 EXE 2 EXE 1 EXE 1 EXE ${N}1 EXE 0 EXE ${N}1 EXE 1 EXE 1 EXE 4 EXE`, app('Equation'))
    steps('')
    for (const want of ['x=1', 'y=2', 'z=3']) expect(res('EXE', m)).toBe(want)
    expect(res('BACK', m)).toBe('y=2')
    expect(lines('AC', m).at(-1)).toBe('4')
  })
  it('a quadratic equation and its lowest point', () => {
    const m = run(`{Polynomial > ax²+bx+c} 1 EXE 2 EXE ${N}2 EXE`, app('Equation'))
    for (const want of ['x₁=-1+√3', 'x₂=-1-√3', 'x=-1', 'y=-3']) expect(res('EXE', m)).toBe(want)
    expect(seen(m).lines[0]).toBe('Min of y=ax²+bx+c')
    expect(lines('EXE', m)[0]).toBe('ax²+bx+c')
    expect(lines('BACK', m)[0]).toBe('▶ ax²+bx+c')
    expect(lines('BACK', m)[1]).toBe('▶ Polynomial')
  })
  it('complex roots', () => {
    const m = run('{Polynomial > ax²+bx+c} 2 EXE 3 EXE 4 EXE EXE', app('Equation'))
    expect(seen(m).result).toBe('x₁=(-3+√23i)/4')
    expect(res('FORMAT {Polar Coord}', m)).toBe('x₁=√2∠122.0277601')
    expect(res('FORMAT {Rectangular Coord}', m)).toBe('x₁=(-3+√23i)/4')
    expect(res('DOWN DOWN', m)).toBe('x=-3/4')
    expect(res('DOWN', m)).toBe('y=23/8')
    expect(res('AC TOOLS {Complex Roots > Off} AC EXE', m)).toBe('No Real Roots')
  })
  it('a cubic equation without extremes', () => {
    const m = run('{Polynomial > ax³+bx²+cx+d} 1 EXE 0 EXE 0 EXE 0 EXE EXE', app('Equation'))
    expect(res('EXE', m)).toBe('No Local Max/Min')
  })
  it('Solver', () => {
    const m = run('{Solver} VAR RIGHT 4 EXE BACK X SQ - SHIFT 5 FRAC 2 RIGHT SHIFT ( 0 EXE', app('Equation'))
    expect(seen(m).lines).toEqual(['Solve Target', 'B', '▶ x'])
    expect(lines('OK', m)).toEqual(['Enter Initial', 'Value', '▶ x=0', '  [Execute]'])
    expect(lines('1 EXE EXE', m)).toEqual(['x²-B/2=0', 'x=1.414213562', 'L−R=0'])
    expect(lines('BACK', m)[2]).toBe('  x=1')
    expect(lines('EXE EXE', m)[0]).toBe('x²-B/2=0▌')
  })
  it('Solver without an answer', () => {
    const m = run('{Solver} X SQ + 1 EXE OK 1 EXE EXE', app('Equation'))
    expect(seen(m).error ?? seen(m).lines.slice(-2)).toEqual(['▶ Continue', 'Exit'])
    expect(lines('{Exit}', m)[0]).toBe('x²+1▌')
    expect(res('AC 5 EXE', m)).toBe('Variable ERROR')
  })
  it('Verify with a quadratic equation', () => {
    const m = run(`{Polynomial > ax²+bx+c} 1 EXE 2 EXE ${N}2 EXE ${VERIFY}`, app('Equation'))
    expect(lines('EXE', m)).toEqual(['▶ Solution >', 'Max', 'Min'])
    expect(lines('OK', m)).toEqual(['▶ 1 Solution', '2 Solutions'])
    run(`{2 Solutions} ${N}1+ SQRT 3 ) EXE ${N}1- SQRT 3 ) EXE`, m)
    expect(seen(m).lines).toEqual(['ax²+bx+c=0', '  x₁:-1+√(3)', '  x₂:-1-√(3)', '▶ [Execute]'])
    expect(lines('OK', m)).toEqual(['True', '▶ Back to Equation', 'Confirm Solution'])
    run(`OK EXE {Min} ${N}1 EXE ${N}3 EXE`, m)
    expect(seen(m).lines[0]).toBe('Min of y=ax²+bx+c')
    expect(lines('OK', m)[0]).toBe('True')
    expect(res('{Confirm Solution}', m)).toBe('x₁=-1+√3')
    run(`AC EXE {Max} ${N}1 EXE ${N}3 EXE OK`, m)
    expect(seen(m).lines[0]).toBe('False')
    expect(lines('OK', m)[0]).toBe('Max of y=ax²+bx+c')
  })
  it('Verify with two linear equations, and what it cannot do', () => {
    const m = run('{Simul Equation > 2 Unknowns} 1 EXE 1 EXE 3 EXE 1 EXE ' + `${N}1 EXE 1 EXE ${VERIFY}EXE`, app('Equation'))
    expect(seen(m).lines).toEqual(['▶ Enter Solution', 'No Solution', 'Infinite Solution'])
    expect(lines('{No Solution}', m)[0]).toBe('False')
    expect(lines('OK {Enter Solution} 2 EXE 1 EXE EXE', m)[0]).toBe('True')
    expect(lines('OK BACK {3 Unknowns}', m).slice(0, 2)).toEqual(['Not Compatible', 'with Verify'])
    expect(lines('OK BACK {Solver}', m)[0]).toBe('Not Compatible')
  })
})

group('Inequality and Ratio', () => {
  it('x²+2x−3≥0', () => {
    const start = (m: Fx880) => run('{ax²+bx+c > ax²+bx+c≥0} 1 EXE 2 EXE SHIFT - 3 EXE EXE', m)
    const m = start(app('Inequality'))
    expect(seen(m).lines).toEqual(['x≤a,b≤x', 'x≤-3,1≤x'])
    expect(lines('BACK BACK', m)).toEqual(['ax²+bx+c>0', 'ax²+bx+c<0', '▶ ax²+bx+c≥0', 'ax²+bx+c≤0'])
    expect(start(app('Inequality', run(LINE))).display().screen).toMatchObject({ k: 'values', title: 'x≤a,b≤x' })
  })
  it('without or with every solution', () => {
    expect(res('{ax²+bx+c > ax²+bx+c<0} 1 EXE 0 EXE 1 EXE EXE', app('Inequality'))).toBe('No Solution')
    expect(res('{ax²+bx+c > ax²+bx+c>0} 1 EXE 0 EXE 1 EXE EXE', app('Inequality'))).toBe('All Real Numbers')
  })
  it('ratios', () => {
    const m = run('{A:B=X:D} 3 EXE 8 EXE 12 EXE EXE', app('Ratio'))
    expect(seen(m).result).toBe('X=9/2')
    expect(res('BACK AC 1 EXE 2 EXE 10 EXE EXE', m)).toBe('X=5')
    expect(res('BACK AC EXE', m)).toBe('Math ERROR')
    expect(res('{A:B=C:X} 1 EXE 2 EXE 10 EXE EXE', app('Ratio'))).toBe('X=20')
  })
})

group('Complex and Base-N', () => {
  const C = (t: string) => `CATALOG {Complex > ${t}} `
  const I = 'SHIFT 9 '
  it('complex numbers', () => {
    const m = app('Complex')
    expect(res(`( 1+ ${I}) POW 4 RIGHT + ( 1- ${I}) SQ EXE`, m)).toBe('-4-2i')
    expect(res(`2 ${C('∠')}45 EXE`, m)).toBe('√2+√2i')
    expect(res(`${C('Conjugate')}2+3 ${I}) EXE`, m)).toBe('2-3i')
    expect(res(`CATALOG {Numeric Calc > Absolute Value} 1+ ${I}EXE`, m)).toBe('√2')
    expect(res(`${C('Argument')}1+ ${I}) EXE`, m)).toBe('45')
    expect(res(`${C('Real Part')}2+3 ${I}) EXE`, m)).toBe('2')
    expect(res(`${C('Imaginary Part')}2+3 ${I}) EXE`, m)).toBe('3')
    expect(res(`SQRT 2 RIGHT + SQRT 2 RIGHT ${I}EXE FORMAT {Polar Coord}`, m)).toBe('2∠45')
    expect(res('FORMAT {Rectangular Coord}', m)).toBe('√2+√2i')
  })
  it('polar results', () => {
    const m = app('Complex', run(set('Calc Settings', 'Complex Result', 'r∠θ')))
    expect(res(`SQRT 2 RIGHT + SQRT 2 RIGHT ${I}EXE`, m)).toBe('2∠45')
    expect(signs(m)).toContain('∠')
  })
  it('number bases', () => {
    const m = app('Base-N')
    expect(seen(m).lines).toEqual(['[Decimal]', '▌', 'Press [FORMAT]', 'to change format.'])
    expect(res('15*37 EXE', m)).toBe('555')
    expect(res('FORMAT', m)).toBe('0000022B')
    expect(res('AC 1 SHIFT 3 + 1 EXE', m)).toBe('00000020')
    expect(res('FORMAT AC 11+1 EXE', m).replace(/\s/g, '')).toBe('100'.padStart(32, '0'))
    expect(res('1010 CATALOG {Logic Operation > and} 1100 EXE', m).replace(/\s/g, '')).toBe('1000'.padStart(32, '0'))
    expect(res('CATALOG {Logic Operation > Not} 1010 ) EXE', m).replace(/\s/g, '')).toBe('11111111111111111111111111110101')
    const P = (t: string) => `CATALOG {Base Prefix > ${t}} 10 `
    expect(res(`FORMAT FORMAT AC ${P('Decimal(d)')}+ ${P('Hexadecimal(h)')}+ ${P('Binary(b)')}+ ${P('Octal(o)')}EXE`, m)).toBe('36')
  })
})

group('Matrix and Vector', () => {
  const M = (t: string) => `CATALOG {Matrix > ${t}} `
  const V = (t: string) => `CATALOG {Vector > ${t}} `
  const values = (m: Fx880) => cells(m).map((r) => r.join(' ')).join(' | ')
  it('defines matrices and multiplies them', () => {
    const m = app('Matrix')
    expect(seen(m).lines).toEqual(['▌', 'Press [TOOLS]', 'to define Matrix.'])
    run('TOOLS', m)
    const list = m.display().screen
    expect(list.k === 'list' && list.rows.map((r) => r[0].text)).toEqual(['MatA:None', 'MatB:None', 'MatC:None', 'MatD:None'])
    expect(lines('OK', m)).toEqual(['Matrix Size?', '▶ Rows:2 >', '  Columns:2 >', '  [Confirm]'])
    run('DOWN DOWN OK 2 EXE 1 EXE 1 EXE 1 EXE BACK', m)
    run('TOOLS {MatB} DOWN DOWN OK 2 EXE SHIFT - 1 EXE SHIFT - 1 EXE 2 EXE AC', m)
    expect(lines(`${M('MatA')}* ${M('MatB')}`, m)[0]).toBe('MatA×MatB▌')
    run('EXE', m)
    expect(values(m)).toBe('3 0 | 1 1')
    expect(lines('BACK', m)[0]).toBe('MatA×MatB▌')
    run(`AC ${M('MatA')}SQ EXE`, m)
    expect(values(m)).toBe('5 3 | 3 2')
    run(`AC ${M('MatA')}${M('Matrix Calc > Matrix Cubed')}EXE`, m)
    expect(values(m)).toBe('13 8 | 8 5')
    run(`AC ${M('MatA')}SHIFT POW EXE`, m)
    expect(values(m)).toBe('1 -1 | -1 2')
    expect(res(`AC ${M('Matrix Calc > Determinant')}${M('MatA')}) EXE`, m)).toBe('1')
    run(`AC ${M('Matrix Calc > Identity')}2 ) + ${M('MatA')}EXE`, m)
    expect(values(m)).toBe('3 1 | 1 2')
    run('*2 EXE', m)
    expect(values(m)).toBe('6 2 | 2 4')
    run('TOOLS {Store > MatD}', m)
    expect(values(m)).toBe('6 2 | 2 4')
    run('AC TOOLS', m)
    const again = m.display().screen
    expect(again.k === 'list' && again.rows.map((r) => r[0].text)).toEqual(['MatA:2×2', 'MatB:2×2', 'MatC:None', 'MatD:2×2'])
    expect(lines('OK', m)).toEqual(['▶ Edit', 'Define New'])
  })
  it('other sizes', () => {
    const m = run('TOOLS {MatC} DOWN OK {3 Columns} DOWN OK 1 EXE 0 EXE SHIFT - 1 EXE 0 EXE SHIFT - 1 EXE 1 EXE BACK', app('Matrix'))
    run(`${M('Matrix Calc > Transposition')}${M('MatC')}) EXE`, m)
    expect(values(m)).toBe('1 0 | 0 -1 | -1 1')
    run(`AC CATALOG {Numeric Calc > Absolute Value} ${M('MatC')}) EXE`, m)
    expect(values(m)).toBe('1 0 1 | 0 1 1')
  })
  it('vectors', () => {
    const m = app('Vector')
    run('TOOLS {VctA} DOWN OK 1 EXE 2 EXE BACK TOOLS {VctB} DOWN OK 3 EXE 4 EXE BACK TOOLS {VctC} OK {3 Dimensions} DOWN OK 2 EXE SHIFT - 1 EXE 2 EXE BACK', m)
    run(`${V('VctA')}+ ${V('VctB')}EXE`, m)
    expect(values(m)).toBe('4 | 6')
    expect(res(`AC ${V('VctA')}${V('Vector Calc > Dot Product')}${V('VctB')}EXE`, m)).toBe('11')
    run(`AC ${V('VctA')}* ${V('VctB')}EXE`, m)
    expect(values(m)).toBe('0 | 0 | -2')
    run(set('Calc Settings', 'Number Format', 'Fix', 'Fix 3'), m)
    expect(res(`AC ${V('Vector Calc > Angle')}${V('VctA')}SHIFT ) ${V('VctB')}) EXE`, m)).toBe('10.305')
    run(set('Calc Settings', 'Number Format', 'Norm', 'Norm 1'), m)
    run(`AC ${V('Vector Calc > Unit Vector')}${V('VctB')}) EXE`, m)
    expect(values(m)).toBe('0.6 | 0.8')
    expect(res(`AC CATALOG {Numeric Calc > Absolute Value} ${V('VctC')}) EXE`, m)).toBe('3')
  })
})

group('Math Box', () => {
  it('two dice', () => {
    const m = run('{Dice Roll}', app('Math Box'))
    expect(seen(m).lines).toEqual(['▶ Dice:1 >', '  Attempts:5 >', '  Same Result:Off >', '  [Execute]'])
    run('OK {2 Dice} DOWN OK 100 EXE EXE DOWN OK {#1} DOWN OK', m)
    expect(seen(m).lines).toEqual(['Result Type', '▶ List', 'Relative Freq >'])
    run('OK', m)
    const rolls = m.table()!.map((r) => r.map(Number))
    expect(rolls).toHaveLength(100)
    for (const [a, b, sum, diff] of rolls) expect([sum, diff]).toEqual([a + b, Math.abs(a - b)])
    run('BACK {Relative Freq > Difference}', m)
    const freq = cells(m)
    expect(freq.map((r) => Number(r[0])).reduce((a, b) => a + b)).toBe(100)
    expect(Number(freq[0][1])).toBeCloseTo(Number(freq[0][0]) / 100)
    expect(Number(freq[0][0])).toBe(rolls.filter((r) => r[3] === 0).length)
    run('VAR OK {Store}', m)
    expect(m.plain(m.vars.A)).toBe(freq[0][1])
    // The same settings give the same throws on every calculator.
    const other = run('{Dice Roll} OK {2 Dice} DOWN OK 100 EXE EXE DOWN OK {#1} DOWN OK OK', app('Math Box', new Fx880({ seed: 99 })))
    expect(other.table()!.map((r) => r.map(Number))).toEqual(rolls)
  })
  it('three coins', () => {
    const m = run('{Coin Toss} OK {3 Coins} DOWN DOWN DOWN OK OK', app('Math Box'))
    expect(m.table()).toHaveLength(5)
    expect(seen(m).lines[0].trim().split(/\s+/)).toEqual(['A', 'B', 'C', '●'])
    run('BACK {Relative Freq}', m)
    expect(seen(m).lines[1]).toContain('●×0')
  })
  it('more than 250 attempts are refused', () => {
    expect(res('{Dice Roll} DOWN OK 251 EXE', app('Math Box'))).toBe('Range ERROR')
  })
  it('number lines', () => {
    const N = 'SHIFT - '
    const m = run('{Number Line}', app('Math Box'))
    expect(seen(m).lines).toEqual(['▶ A: >', '  B: >', '  C: >', '  [Execute] (off)'])
    expect(lines('OK {x≤a}', m)).toEqual(['x≤a', '▶ a:', '  [Confirm] (off)'])
    expect(lines(`${N}1.5 OK`, m)).toEqual(['x≤a', '  a:-1.5', '▶ [Confirm]'])
    run(`OK OK {x>a} ${N}1.0 OK OK OK {a<x≤b} ${N}2.0 OK ${N}0.5 OK OK`, m)
    expect(seen(m).lines).toEqual(['  A:x≤-1.5 >', '  B:x>-1.0 >', '  C:-2.0<x≤-0.5 >', '▶ [Execute]'])
    run('OK', m)
    expect(seen(m).lines.at(-1)).toBe('A:x≤-1.5')
    const s = m.display().screen
    expect(s).toMatchObject({ k: 'line', center: -1.2, scale: 0.2 })
    expect(s.k === 'line' && s.labels.map((r) => r.join('').replace('neg', '-'))).toEqual(['-2.8', '-1.2', '0.4'])
    expect(lines('DOWN', m).at(-1)).toBe('B:x>-1.0')
    run('TOOLS {View-Window} 1 OK 2 OK OK', m)
    expect(m.display().screen).toMatchObject({ center: 2, scale: 1 })
    run('TOOLS {View-Reset}', m)
    expect(m.display().screen).toMatchObject({ center: -1.2, scale: 0.2 })
    run(`BACK UP OK {Edit} ${N}1.5 OK 0.5 OK OK`, m)
    expect(seen(m).lines[2]).toBe('  C:-1.5<x≤0.5 >')
    expect(lines('UP DEL', m)[2]).toBe('▶ C: >')
    run(set('Calc Settings', 'Angle Unit', 'Radian'), m)
    expect(seen(m).lines[0]).toBe('▶ A: >')
  })
  it('the unit circle', () => {
    const m = run('{Circle}', app('Math Box'))
    expect(seen(m).lines).toEqual(['▶ Type:Unit Circle >', '  θ1:', '  θ2:', '  [Execute] (off)'])
    run('DOWN 45 OK 135 OK OK', m)
    expect(seen(m).lines.slice(1)).toEqual(['sinθ1=√(2)⌟2', 'cosθ1=√(2)⌟2', 'tanθ1=1', 'θ1:45'])
    expect(lines('DOWN', m).at(-1)).toBe('θ2:135')
  })
  it('the half circle and the clock', () => {
    const m = run('{Circle} OK {Half Circle} DOWN 181 OK', app('Math Box'))
    expect(seen(m).error).toBe('Range ERROR')
    const c = run('{Circle} OK {Clock} DOWN OK', app('Math Box'))
    expect(seen(c).lines.slice(1)).toEqual(['12:00', 'θ1:0', 'θ2:360', 'θ1≤θ2'])
    expect(lines('UP UP UP', c).slice(1)).toEqual(['3:00', 'θ1:90', 'θ2:270', 'θ1≤θ2'])
    expect(lines('DOWN DOWN DOWN DOWN', c)[1]).toBe('11:00')
  })
})

group('errors, reset and QR codes', () => {
  it('goes to the place of an error', () => {
    const m = run('14/0*2 EXE')
    expect(seen(m).lines).toEqual(['Math ERROR', '', '[Back]'])
    expect(lines('OK', m)[0]).toBe('14÷0▌×2')
    expect(res('LEFT 1 EXE', m)).toBe('14/5')
  })
  it('resets', () => {
    const m = run(`5 EXE VAR OK OK ${RAD}SETTINGS {Reset}`)
    expect(seen(m).lines).toEqual(['▶ Settings & Data >', 'Variable Memory >', 'Initialize All >'])
    expect(lines('OK', m)).toEqual(['Reset OK?', 'Settings & Data', '▶ Yes', 'Cancel'])
    run('OK OK', m)
    expect(signs(m)).toContain('D')
    expect(res('SHIFT 4 EXE', m)).toBe('5')
    run('SETTINGS {Reset > Variable Memory > Yes}', m)
    expect(res('AC SHIFT 4 EXE', m)).toBe('0')
  })
  it('puts a calculation into a QR code', () => {
    const m = run('3/2 EXE SHIFT X')
    const s = m.display().screen
    expect(s).toMatchObject({ k: 'qr', text: 'fx-880BTG Calculate\n3÷2\n3/2', page: 1, pages: 1 })
    expect(s.k === 'qr' && s.bits.length).toBe(61)
    expect(res('AC', m)).toBe('3/2')
    run(`${set('System Settings', 'QR Code', 'Version 3')}SHIFT X`, m)
    const v3 = m.display().screen
    expect(v3.k === 'qr' && v3.bits.length).toBe(29)
  })
  it('switches off and on', () => {
    const m = run('5 EXE SHIFT AC')
    expect(seen(m).lines).toEqual(['(off)'])
    expect(lines('7', m)).toEqual(['(off)'])
    expect(lines('ON', m)[0]).toBe('▌')
  })
})
