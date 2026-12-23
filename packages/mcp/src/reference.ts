/** Reference texts for agents, built from the engine's own tables so that they cannot drift. */
import { APPS_580, APPS_880, CONSTANTS, CONST_CATS, CONVERSIONS, MODELS, MODEL_IDS, SCI_CONSTANTS, UNIT_CATS, UNIT_LIST, type ModelId } from '@casion/engine'

export const TOPICS = ['syntax', 'keys', 'modes', 'constants', 'conversions'] as const
export type Topic = (typeof TOPICS)[number]
export const TITLES: Record<Topic, string> = { syntax: 'How to write expressions', keys: 'Key names and legends', modes: 'Modes or apps, and menus', constants: 'Scientific constants', conversions: 'Unit conversions' }

const syntax = (id: ModelId) => {
  const old = id === '570'
  const x = old ? 'X' : 'x'
  return `# Writing expressions for the ${MODELS[id].name}

- Operators: + - * / ^ ! % and brackets. A × may be left out: 2pi, 3(4+5), 2sqrt(3).
- A left-out × binds tighter than ÷, as on the calculator: 6/2(1+2) = 6÷(2×(1+2)) = 1. Write 6/2*(1+2) for 9.
- -2^2 = -4; write (-2)^2 for 4. 2^3^2 = 2^(3^2).
- Roots and powers: sqrt(x), cbrt(x), root(n, x), e^x, exp(x), 10^x, x^-1
- Logarithms: ln(x), log(x) in base 10, log(base, x)
- Trigonometry: sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh. Angles are in degrees unless the angle unit is changed. 30°, 0.5ʳ and 50ᵍ fix the unit of one value.
- Whole numbers: gcd(a, b), lcm(a, b), 17÷R5 (quotient and remainder), 5!, 10C4 or nCr(10, 4), 10P4 or nPr(10, 4)
- Rounding: int(x) drops the decimals, intg(x) rounds down, rnd(x) rounds to the displayed digits. abs(x) or |x|
- Calculus and series, in the variable ${x}: integral(f, a, b), derivative(f, x0), sum(f, a, b), product(f, a, b)
- Coordinates: pol(x, y) gives r and θ; rec(r, θ) gives x and y
- Random: ran# (0 to 0.999), ranint(a, b)
- Numbers: 1.5e3, 6.02*10^23, recurring decimals such as 0.1(6), degrees-minutes-seconds such as 2°30'15"
- Constants: pi, e, and ${old ? 'const(1) to const(40) or their symbols, such as const(me)' : 'const(symbol), such as const(me)'}
- Conversions follow the number: 5 cm->in
- Variables: ${{ 570: 'A B C D E F X Y M (capitals; x and y are also accepted)', 580: 'A B C D E F M x y z', 880: 'A B C D E F x y z' }[id]}, Ans, PreAns
- Complex ${old ? 'mode' : 'app'}: i, 2∠45, arg(z), conjg(z), abs(z)${old ? ', and ▸r∠θ or ▸a+bi at the end' : `, rep(z), imp(z)${id === '580' ? ', and ▸r∠θ or ▸a+bi at the end' : ''}`}
- ${old ? 'BASE-N' : 'Base-N'}: digits up to F, prefixes 0x 0b 0o or d h b o, and or xor xnor not( neg(${old ? '' : `
- Engineer symbols follow the number: 5 kilo, 3 micro (milli micro nano pico femto kilo mega giga tera peta exa)
- Matrix: MatA to MatD, det( trn( identity(n) abs( · Vector: VctA to VctD, "VctA dot VctB", VctA*VctB (cross product), angle(a, b), unitv(a), abs(
- ${id === '580' ? 'Verify app' : 'With Verify on'}: = ≠ > < >= <= , also in a row: 1<x<=3`}${id === '880' ? `
- Functions of your own: f(x) and g(x), once defined with FUNC. Atomic weight: atwt(6)
- Spreadsheet: cells A1 to E45, $A$1, sum(A1:A5), min( max( mean(; a formula starts with =` : ''}`
}

const MODES: Record<ModelId, string> = {
  570: `# Modes of the fx-570VN PLUS (press MODE)

1 COMP: ordinary calculations · 2 CMPLX: complex numbers · 3 STAT: statistics and regression · 4 BASE-N: binary, octal, decimal, hexadecimal · 5 EQN: 1 two unknowns, 2 three unknowns, 3 quadratic, 4 cubic · 6 MATRIX · 7 TABLE: f(X) and g(X) · 8 VECTOR
On the second page (MODE DOWN): 1 INEQ: 1 quadratic, 2 cubic · 2 RATIO: 1 a:b=X:d, 2 a:b=c:X · 3 DIST: distributions

SETUP (SHIFT MODE): 1 MthIO, 2 LineIO, 3 degrees, 4 radians, 5 gradians, 6 Fix, 7 Sci, 8 Norm; DOWN for 1 ab/c, 2 d/c, 3 CMPLX, 4 STAT frequency, 5 TABLE, 6 recurring decimals, 7 decimal mark, 8 contrast

In a menu, press the digit of the item. AC leaves a menu or clears the line.`,
  580: `# Apps of the fx-580VN X (press MENU, then the key)

${APPS_580.map((a) => `${a.key} ${a.name}`).join(' · ')}
The letters are the keys that carry them in red: A is NEG, B is DMS, C is INV. So Verify is "MENU DMS".

- SHIFT MENU is SETUP: 1 Input/Output, 2 Angle Unit (1 degree, 2 radian, 3 gradian), 3 Number Format (1 Fix, 2 Sci, 3 Norm, then the digits), 4 Engineer Symbol; then with DOWN Fraction Result, Complex, Statistics (frequency), Equation/Func (complex roots); Table (f only, or f and g), Recurring Dec, Decimal Mark, Digit Separator; Language, Contrast.
- OPTN opens what the current app has more of: hyperbolic functions, angle units and engineer symbols everywhere; matrices, statistics results, conjugates, logic operators, relation signs and so on in their app.
- SHIFT 7 constants, SHIFT 8 conversions, SHIFT 9 reset. STO and a letter key stores a value; SHIFT STO lists all variables. CALC asks for values; SHIFT CALC solves.
- Lists have four lines to a page: DOWN turns the page, and the digit counts within the page. The screen shows the digits.
- Equation: 1 simultaneous (2 to 4 unknowns), 2 polynomial (degree 2 to 4). Data go in cell by cell with =; one more = solves; = and DOWN step through the solutions.
- In Statistics, Matrix and Vector, AC leaves the editor for the calculation screen.`,
  880: `# Apps of the fx-880BTG (press HOME, move with the arrows, press OK)

Three to a line: ${APPS_880.map((a) => a.name).join(' · ')}
HOME starts at the app that was open; LEFT and RIGHT run on from line to line.

- Every menu works the same way: UP and DOWN move, OK chooses, BACK goes one step back, AC closes it. PGUP and PGDN move by a screen.
- EXE calculates or enters a value; OK does the same where no menu is open. SHIFT EXE gives the decimal.
- SETTINGS: Calc Settings (Input/Output, Angle Unit, Number Format, Engineer Symbol, Fraction Result, Complex Result, Decimal Mark, Digit Separator), System Settings (Contrast, Auto Power Off, Language, QR Code), Reset.
- CATALOG holds every function without a key: d/dx, ∫, Σ, Π, remainder, %, !, P, C, random numbers, GCD, LCM, absolute value, recurring decimals, Pol, Rec, hyperbolic functions, engineer symbols, constants, conversions, atomic weights, and what belongs to the current app.
- FORMAT changes the form of a result (fraction, decimal, prime factors, degrees-minutes-seconds, engineer notation) and, in Base-N, the base.
- TOOLS holds what the current app can do: CALC, Undo and Verify in Calculate; defining matrices and vectors; the range, type and functions of a table; editing, sorting and frequency in Statistics; fill, cut, copy and recalculate in Spreadsheet.
- VAR lists the variables: typing a number and EXE changes the marked one, OK offers Store, Recall and Edit. FUNC defines and uses f(x) and g(x).
- Statistics: OK on the data shows results. Equation: Simul Equation, Polynomial, Solver. Math Box: Dice Roll, Coin Toss, Number Line, Circle.
- SHIFT X shows the screen as a QR code.`,
}

const cell = (t: string | undefined) => (t ?? '').replace(/\|/g, '\\|')
const keys = (id: ModelId) => {
  const after = id !== '880'
  return `# Keys of the ${MODELS[id].name}

Names for press_keys, separated by spaces. Digits and signs may be written together: "12.5*3${after ? '=' : ''}". √ × ÷ also work. ${after ? 'Press SHIFT for the yellow function and ALPHA for the red one, as separate keys: "SHIFT SIN 0.5 ) =".' : 'Press SHIFT for the second function, as a separate key: "SHIFT SIN 0.5 ) EXE". The key that calculates is EXE, which may also be written "="; an equals sign inside an expression is SHIFT (.'}

After FRAC, SQRT, POW and similar keys the cursor is inside the shape; press RIGHT to leave it: "2 POW 3 RIGHT + 1 ${after ? '=' : 'EXE'}" is 2³+1.

| Key | Legend | After SHIFT |${after ? ' After ALPHA | Other |' : ''}
|---|---|---|${after ? '---|---|' : ''}
${MODELS[id].keys.map((k) => `| ${cell(k.id)} | ${cell(k.label)} (${k.name}) | ${cell(k.shift)} |${after ? ` ${cell(k.alpha)} | ${k.extra ? `${k.extra.text} in ${id === '580' ? { CMPLX: 'Complex', 'BASE-N': 'Base-N' }[k.extra.mode] : k.extra.mode}` : ''} |` : ''}`).join('\n')}`
}

const constants = (id: ModelId) => (id === '570'
  ? `# Constants of the fx-570VN PLUS

SHIFT 7 and a two-digit number, or const(number) or const(symbol) in an expression. SI units, CODATA 2014.

| No. | Symbol | Name | Value | Unit |
|---|---|---|---|---|
${CONSTANTS.map((c, i) => `| ${String(i + 1).padStart(2, '0')} | ${c.t} | ${c.name} | ${c.v} | ${c.unit} |`).join('\n')}`
  : `# Constants of the ${MODELS[id].name}

${id === '580' ? 'SHIFT 7' : 'CATALOG, Sci Constants'} and the group, or const(symbol) in an expression. SI units, CODATA ${id === '580' ? 2014 : 2018}.
${CONST_CATS.map((cat) => `
## ${cat}

| Symbol | Name | Value | Unit |
|---|---|---|---|
${SCI_CONSTANTS.filter((c) => c.cat === cat).map((c) => `| ${c.t} | ${c.name} | ${id === '580' ? c.v2014 : c.v2018} | ${c.unit} |`).join('\n')}`).join('\n')}`)

const conversions = (id: ModelId) => (id === '570'
  ? `# Unit conversions of the fx-570VN PLUS

SHIFT 8 and a two-digit number after a value, or for example 5 cm->in in an expression.

| No. | From | To |
|---|---|---|
${CONVERSIONS.map((c, i) => `| ${String(i + 1).padStart(2, '0')} | ${c.from} | ${c.to} |`).join('\n')}`
  : `# Unit conversions of the ${MODELS[id].name}

${id === '580' ? 'SHIFT 8' : 'CATALOG, Unit Conversions'} and the group after a value, or for example 5 cm->in in an expression.

${UNIT_CATS.map((cat) => `- ${cat}: ${UNIT_LIST.filter((u) => u.cat === cat).map((u) => `${u.from}->${u.to}`).join(', ')}`).join('\n')}`)

const make: Record<Topic, (id: ModelId) => string> = { syntax, keys, modes: (id) => MODES[id], constants, conversions }
export const REFERENCE = Object.fromEntries(MODEL_IDS.map((id) => [id, Object.fromEntries(TOPICS.map((t) => [t, make[t](id)]))])) as Record<ModelId, Record<Topic, string>>
