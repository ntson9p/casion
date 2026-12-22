/** Reference texts for agents, built from the engine's own tables so that they cannot drift. */
import { CONSTANTS, CONVERSIONS, KEYS } from '@casion/engine'

export const TOPICS = ['syntax', 'keys', 'modes', 'constants', 'conversions'] as const
export type Topic = (typeof TOPICS)[number]

const syntax = `# Writing expressions

- Operators: + - * / ^ ! % and brackets. A × may be left out: 2pi, 3(4+5), 2sqrt(3).
- A left-out × binds tighter than ÷, as on the calculator: 6/2(1+2) = 6÷(2×(1+2)) = 1. Write 6/2*(1+2) for 9.
- -2^2 = -4; write (-2)^2 for 4. 2^3^2 = 2^(3^2).
- Roots and powers: sqrt(x), cbrt(x), root(n, x), e^x, exp(x), 10^x, x^-1
- Logarithms: ln(x), log(x) in base 10, log(base, x)
- Trigonometry: sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh. Angles are in degrees unless the angle unit is changed. 30°, 0.5ʳ and 50ᵍ fix the unit of one value.
- Whole numbers: gcd(a, b), lcm(a, b), 17÷R5 (quotient and remainder), 5!, 10C4 or nCr(10, 4), 10P4 or nPr(10, 4)
- Rounding: int(x) drops the decimals, intg(x) rounds down, rnd(x) rounds to the displayed digits. abs(x) or |x|
- Calculus and series, in the variable X: integral(f, a, b), derivative(f, x0), sum(f, a, b), product(f, a, b)
- Coordinates: pol(x, y) gives r and θ; rec(r, θ) gives x and y
- Random: ran# (0 to 0.999), ranint(a, b)
- Numbers: 1.5e3, 6.02*10^23, recurring decimals such as 0.1(6), degrees-minutes-seconds such as 2°30'15"
- Constants: pi, e, and const(1) to const(40) or their symbols, such as const(me)
- Conversions follow the number: 5 cm->in
- Variables: A B C D E F X Y M (capitals; x and y are also accepted), Ans, PreAns
- Complex mode: i, 2∠45, arg(z), conjg(z), abs(z), and ▸r∠θ or ▸a+bi at the end
- BASE-N: digits up to F, prefixes 0x 0b 0o or d h b o, and or xor xnor not( neg(`

const modes = `# Modes (press MODE)

1 COMP: ordinary calculations · 2 CMPLX: complex numbers · 3 STAT: statistics and regression · 4 BASE-N: binary, octal, decimal, hexadecimal · 5 EQN: 1 two unknowns, 2 three unknowns, 3 quadratic, 4 cubic · 6 MATRIX · 7 TABLE: f(X) and g(X) · 8 VECTOR
On the second page (MODE DOWN): 1 INEQ: 1 quadratic, 2 cubic · 2 RATIO: 1 a:b=X:d, 2 a:b=c:X · 3 DIST: distributions

SETUP (SHIFT MODE): 1 MthIO, 2 LineIO, 3 degrees, 4 radians, 5 gradians, 6 Fix, 7 Sci, 8 Norm; DOWN for 1 ab/c, 2 d/c, 3 CMPLX, 4 STAT frequency, 5 TABLE, 6 recurring decimals, 7 decimal mark, 8 contrast

In a menu, press the digit of the item. AC leaves a menu or clears the line.`

const cell = (t: string | undefined) => (t ?? '').replace(/\|/g, '\\|')
const keys = `# Keys

Names for press_keys, separated by spaces. Digits and signs may be written together: "12.5*3=". Names of the printed legends such as √ × ÷ also work. Press SHIFT for the yellow function and ALPHA for the red one, as separate keys: "SHIFT SIN 0.5 ) =".

After FRAC, SQRT, POW and similar keys the cursor is inside the shape; press RIGHT to leave it: "2 POW 3 RIGHT + 1 =" is 2³+1.

| Key | Legend | After SHIFT | After ALPHA | Other |
|---|---|---|---|---|
${KEYS.map((k) => `| ${cell(k.id)} | ${cell(k.label)} (${k.name}) | ${cell(k.shift)} | ${cell(k.alpha)} | ${k.extra ? `${k.extra.text} in ${k.extra.mode}` : ''} |`).join('\n')}`

const constants = `# Constants

SHIFT 7 and a two-digit number, or const(number) or const(symbol) in an expression. SI units, CODATA 2014.

| No. | Symbol | Name | Value | Unit |
|---|---|---|---|---|
${CONSTANTS.map((c, i) => `| ${String(i + 1).padStart(2, '0')} | ${c.t} | ${c.name} | ${c.v} | ${c.unit} |`).join('\n')}`

const conversions = `# Unit conversions

SHIFT 8 and a two-digit number after a value, or for example 5 cm->in in an expression.

| No. | From | To |
|---|---|---|
${CONVERSIONS.map((c, i) => `| ${String(i + 1).padStart(2, '0')} | ${c.from} | ${c.to} |`).join('\n')}`

export const REFERENCE: Record<Topic, { title: string; text: string }> = {
  syntax: { title: 'How to write expressions', text: syntax },
  keys: { title: 'Key names and legends', text: keys },
  modes: { title: 'Modes and setup menus', text: modes },
  constants: { title: 'Scientific constants', text: constants },
  conversions: { title: 'Unit conversions', text: conversions },
}
