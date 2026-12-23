/** Everything that can appear in an expression, and the keys that enter it. */
import { CONSTANTS, CONVERSIONS, sub, sup } from './constants.ts'
import { ENG_SYMBOLS, SCI_CONSTANTS, UNIT_LIST } from './science.ts'

/** Keys of the fx-570VN PLUS. */
export const KEY_IDS = [
  'SHIFT', 'ALPHA', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'MODE', 'ON',
  'CALC', 'INT', 'INV', 'LOGAB',
  'FRAC', 'SQRT', 'SQ', 'POW', 'LOG', 'LN',
  'NEG', 'DMS', 'HYP', 'SIN', 'COS', 'TAN',
  'RCL', 'ENG', '(', ')', 'SD', 'M+',
  '7', '8', '9', 'DEL', 'AC',
  '4', '5', '6', '*', '/',
  '1', '2', '3', '+', '-',
  '0', '.', 'EXP', 'ANS', '=',
] as const
export type OldKey = (typeof KEY_IDS)[number]
/** Keys that only the newer models have. */
export const NEW_KEYS = ['MENU', 'OPTN', 'STO', 'X', 'HOME', 'SETTINGS', 'BACK', 'OK', 'PGUP', 'PGDN', 'VAR', 'FUNC', 'CATALOG', 'TOOLS', 'FORMAT', 'EXE'] as const
export type KeyId = OldKey | (typeof NEW_KEYS)[number]

export type TokClass =
  | 'dig' // digits, decimal point, hex digits
  | 'E' // ×10 exponent
  | 'op' // infix operator
  | 'neg'
  | 'fn' // function name with its opening bracket
  | 'post' // follows its argument
  | 'low' // follows its argument but binds loosely (conversions, estimates)
  | 'atom' // variable, constant, Ans…
  | '(' | ')' | ',' | ':' | '='
  | 'base' // number-base prefix
  | 'cfmt' // complex result format, last in the input
  | 'rel' // relation in Verify
  | 'pre' // stands before a number, without a bracket
  | 'cell' // spreadsheet marks: $ and the range colon

export interface Tok {
  /** LCD glyphs. */
  s: string
  /** Plain text. */
  t: string
  c: TokClass
  /** Keys that enter it, separated by spaces. */
  k: string
  /** Precedence for infix operators, as in the user's guide (smaller binds tighter). */
  p?: number
}

export const VARS = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'] as const
export type OldVar = (typeof VARS)[number]
export type VarName = OldVar | 'x' | 'y' | 'z'
export const VAR_KEYS: Record<OldVar, OldKey> = { A: 'NEG', B: 'DMS', C: 'HYP', D: 'SIN', E: 'COS', F: 'TAN', X: ')', Y: 'SD', M: 'M+' }

export const TOK: Record<string, Tok> = {}
const def = (id: string, s: string, t: string, c: TokClass, k: string, p?: number) => {
  TOK[id] = { s, t, c, k, ...(p ? { p } : {}) }
}

for (const d of '0123456789') def(d, d, d, 'dig', d)
def('.', '.', '.', 'dig', '.')
def('E', '⏨', '×10^', 'E', 'EXP')
def('+', '+', '+', 'op', '+', 11)
def('-', '−', '-', 'op', '-', 11)
def('*', '×', '×', 'op', '*', 10)
def('/', '÷', '÷', 'op', '/', 10)
def('÷R', '÷R', '÷R', 'op', 'ALPHA FRAC', 10)
def('•', '•', '•', 'op', 'SHIFT 5 7', 9)
def('P', 'P', 'P', 'op', 'SHIFT *', 8)
def('C', 'C', 'C', 'op', 'SHIFT /', 8)
def('∠', '∠', '∠', 'op', 'SHIFT NEG', 8)
def('and', 'and', ' and ', 'op', 'SHIFT 3 1', 12)
def('or', 'or', ' or ', 'op', 'SHIFT 3 2', 13)
def('xor', 'xor', ' xor ', 'op', 'SHIFT 3 3', 13)
def('xnor', 'xnor', ' xnor ', 'op', 'SHIFT 3 4', 13)
def('neg', '-', '-', 'neg', 'NEG')
def('(', '(', '(', '(', '(')
def(')', ')', ')', ')', ')')
def(',', ',', ',', ',', 'SHIFT )')
def(':', ':', ':', ':', 'ALPHA INT')
def('=', '=', '=', '=', 'ALPHA CALC')
def('⌟', '⌟', '⌟', 'op', 'FRAC', 4)

const inv = sup('-1')
def('sin(', 'sin(', 'sin(', 'fn', 'SIN')
def('cos(', 'cos(', 'cos(', 'fn', 'COS')
def('tan(', 'tan(', 'tan(', 'fn', 'TAN')
def('asin(', `sin${inv}(`, 'sin⁻¹(', 'fn', 'SHIFT SIN')
def('acos(', `cos${inv}(`, 'cos⁻¹(', 'fn', 'SHIFT COS')
def('atan(', `tan${inv}(`, 'tan⁻¹(', 'fn', 'SHIFT TAN')
;['sinh', 'cosh', 'tanh'].forEach((n, i) => {
  def(`${n}(`, `${n}(`, `${n}(`, 'fn', `HYP ${i + 1}`)
  def(`a${n}(`, `${n}${inv}(`, `${n}⁻¹(`, 'fn', `HYP ${i + 4}`)
})
def('log(', 'log(', 'log(', 'fn', 'LOG')
def('ln(', 'ln(', 'ln(', 'fn', 'LN')
def('Pol(', 'Pol(', 'Pol(', 'fn', 'SHIFT +')
def('Rec(', 'Rec(', 'Rec(', 'fn', 'SHIFT -')
def('Int(', 'Int(', 'Int(', 'fn', 'ALPHA +')
def('Intg(', 'Intg(', 'Intg(', 'fn', 'ALPHA -')
def('GCD(', 'GCD(', 'GCD(', 'fn', 'ALPHA *')
def('LCM(', 'LCM(', 'LCM(', 'fn', 'ALPHA /')
def('Rnd(', 'Rnd(', 'Rnd(', 'fn', 'SHIFT 0')
def('RanInt#(', 'RanInt#(', 'RanInt#(', 'fn', 'ALPHA .')
def('arg(', 'arg(', 'arg(', 'fn', 'SHIFT 2 1')
def('Conjg(', 'Conjg(', 'Conjg(', 'fn', 'SHIFT 2 2')
def('det(', 'det(', 'det(', 'fn', 'SHIFT 4 7')
def('Trn(', 'Trn(', 'Trn(', 'fn', 'SHIFT 4 8')
def('Not(', 'Not(', 'Not(', 'fn', 'SHIFT 3 5')
def('Neg(', 'Neg(', 'Neg(', 'fn', 'SHIFT 3 6')
def('P(', 'P(', 'P(', 'fn', 'SHIFT 1 5 1')
def('Q(', 'Q(', 'Q(', 'fn', 'SHIFT 1 5 2')
def('R(', 'R(', 'R(', 'fn', 'SHIFT 1 5 3')
// Linear Display forms of what Natural Display draws as templates.
def('√(', '√(', '√(', 'fn', 'SQRT')
def('³√(', `${sup('3')}√(`, '³√(', 'fn', 'SHIFT SQRT')
def('ˣ√(', `${sup('x')}√(`, 'ˣ√(', 'post', 'SHIFT POW')
def('^(', '^(', '^(', 'post', 'POW')
def('e^(', '𝑒^(', 'e^(', 'fn', 'SHIFT LN')
def('10^(', '⏨^(', '10^(', 'fn', 'SHIFT LOG')
def('Abs(', 'Abs(', 'Abs(', 'fn', 'SHIFT HYP')
def('∫(', '∫(', '∫(', 'fn', 'INT')
def('d/dx(', 'd/dx(', 'd/dx(', 'fn', 'SHIFT INT')
def('Σ(', 'Σ(', 'Σ(', 'fn', 'SHIFT LOGAB')
def('Π(', 'Π(', 'Π(', 'fn', 'ALPHA LOGAB')

def('²', '²', '²', 'post', 'SQ')
def('³', '³', '³', 'post', 'SHIFT SQ')
def('inv', inv, '⁻¹', 'post', 'INV')
def('!', '!', '!', 'post', 'SHIFT INV')
def('%', '%', '%', 'post', 'SHIFT (')
def('dms', '°', '°', 'post', 'DMS')
def('min', '′', '′', 'post', '')
def('sec', '″', '″', 'post', '')
def('deg', '°', '°', 'post', 'SHIFT ANS 1')
def('rad', sup('r'), 'ʳ', 'post', 'SHIFT ANS 2')
def('gra', sup('g'), 'ᵍ', 'post', 'SHIFT ANS 3')
def('▸t', '▸t', '▸t', 'post', 'SHIFT 1 5 4')

for (const v of VARS) def(`v${v}`, v, v, 'atom', `ALPHA ${VAR_KEYS[v]}`)
def('π', 'π', 'π', 'atom', 'SHIFT EXP')
def('e', '𝑒', 'e', 'atom', 'ALPHA EXP')
def('i', '𝑖', 'i', 'atom', 'ENG')
def('Ans', 'Ans', 'Ans', 'atom', 'ANS')
def('PreAns', 'PreAns', 'PreAns', 'atom', 'ALPHA ANS')
def('Ran#', 'Ran#', 'Ran#', 'atom', 'SHIFT .')
;['A', 'B', 'C', 'Ans'].forEach((n, i) => {
  def(`Mat${n}`, `Mat${n}`, `Mat${n}`, 'atom', `SHIFT 4 ${i + 3}`)
  def(`Vct${n}`, `Vct${n}`, `Vct${n}`, 'atom', `SHIFT 5 ${i + 3}`)
})
def('▸r∠θ', '▸r∠θ', '▸r∠θ', 'cfmt', 'SHIFT 2 3')
def('▸a+bi', '▸a+b𝑖', '▸a+bi', 'cfmt', 'SHIFT 2 4')

for (const [i, h] of ['A', 'B', 'C', 'D', 'E', 'F'].entries()) def(`h${h}`, h, h, 'dig', ['NEG', 'DMS', 'HYP', 'SIN', 'COS', 'TAN'][i])
;['d', 'h', 'b', 'o'].forEach((b, i) => def(`base-${b}`, b, b, 'base', `SHIFT 3 DOWN ${i + 1}`))

const two = (i: number) => String(i + 1).padStart(2, '0').split('').join(' ')
CONSTANTS.forEach((c, i) => def(`const${i + 1}`, c.s, c.t, 'atom', `SHIFT 7 ${two(i)}`))
CONVERSIONS.forEach((c, i) => def(`conv${i + 1}`, `${c.from}▸${c.to}`, `${c.from}▸${c.to}`, 'low', `SHIFT 8 ${two(i)}`))

// ---------------------------------------------------------------- the fx-580VN X and fx-880BTG
// Their keys are found by looking through the menus of the model in question, so `k` stays empty.

for (const [v, s] of [['x', '𝑥'], ['y', '𝑦'], ['z', '𝑧']]) def(`v${v}`, s, v, 'atom', '')
for (const e of ENG_SYMBOLS) def(`eng:${e}`, e, e, 'post', '')
for (const [id, t] of [['Arg(', 'Arg('], ['ReP(', 'ReP('], ['ImP(', 'ImP('], ['Det(', 'Det('], ['Identity(', 'Identity('], ['Angle(', 'Angle('], ['UnitV(', 'UnitV('], ['f(', 'f('], ['g(', 'g('], ['Ref(', 'Ref('], ['Rref(', 'Rref(']]) def(id, t, t, 'fn', '')
for (const n of ['Min(', 'Max(', 'Mean(', 'Sum(']) def(`S:${n}`, n, n, 'fn', '')
for (const r of '≠><≥≤') def(r, r, r, 'rel', '')
def('AtWt', 'AtWt ', 'AtWt ', 'pre', '')
def('$', '$', '$', 'cell', '')
def('..', ':', ':', 'cell', '')
// A cell name that a copied formula has pushed off the sheet.
def('?', '?', '?', 'cell', '')
def('MatD', 'MatD', 'MatD', 'atom', '')
def('VctD', 'VctD', 'VctD', 'atom', '')
for (const k of SCI_CONSTANTS) def(k.id, k.s, k.t, 'atom', '')
for (const u of UNIT_LIST) def(u.id, `${u.from}▸${u.to}`, `${u.from}▸${u.to}`, 'low', '')
/** Statistics results as the newer models write them: token, glyphs, and the value it stands for. */
export const WIZ_STATS: Record<string, string> = {
  'Σx': 'Σx', 'Σx²': 'Σx²', 'Σy': 'Σy', 'Σy²': 'Σy²', 'Σxy': 'Σxy', 'Σx³': 'Σx³', 'Σx²y': 'Σx²y', 'Σx⁴': 'Σx⁴',
  'x̄': 'x̄', 'σ²x': 'σ²x', 'σx': 'σx', 's²x': 's²x', sx: 'sx', n: 'n', 'ȳ': 'ȳ', 'σ²y': 'σ²y', 'σy': 'σy', 's²y': 's²y', sy: 'sy',
  'min(x)': 'minX', 'Q₁': 'Q1', Med: 'Med', 'Q₃': 'Q3', 'max(x)': 'maxX', 'min(y)': 'minY', 'max(y)': 'maxY',
  a: 'regA', b: 'regB', c: 'regC', d: 'regD', r: 'regr', 'r²': 'regr2',
}
const wizGlyph = (t: string) => t.replace('x̄', '\uE001').replace('ȳ', '\uE002').replace('⁴', sup('4')).replace('₁', sub('1')).replace('₃', sub('3'))
for (const t of Object.keys(WIZ_STATS)) def(`s:${t}`, wizGlyph(t), t, 'atom', '')

/** Token details; an id starting with an apostrophe is literal text used in results. */
export const tok = (id: string): Tok => TOK[id] ?? { s: id.replace(/^'/, ''), t: id.replace(/^'/, ''), c: 'atom', k: '' }

/** Statistics results, by menu position. `two` holds the paired-variable menus. */
export const STAT_MENUS = {
  one: { Sum: ['Σx²', 'Σx'], Var: ['n', 'x̄', 'σx', 'sx'], MinMax: ['minX', 'maxX'] },
  two: { Sum: ['Σx²', 'Σx', 'Σy²', 'Σy', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴'], Var: ['n', 'x̄', 'σx', 'sx', 'ȳ', 'σy', 'sy'], MinMax: ['minX', 'maxX', 'minY', 'maxY'] },
  reg: ['regA', 'regB', 'regr'],
  regQuad: ['regA', 'regB', 'regC'],
} as const
const glyph = (t: string) =>
  t.replace('σx', `σ${sub('x')}`).replace('sx', `s${sub('x')}`).replace('σy', `σ${sub('y')}`).replace('sy', `s${sub('y')}`).replace('x̄', '\uE001').replace('ȳ', '\uE002').replace('⁴', sup('4'))
const statKeys: Record<string, string> = {}
for (const [m, list] of Object.entries(STAT_MENUS.two)) list.forEach((t, i) => (statKeys[t] = `SHIFT 1 ${{ Sum: 3, Var: 4, MinMax: 6 }[m]} ${i + 1}`))
for (const [t, k] of Object.entries(statKeys)) def(t, glyph(t), t, 'atom', k)
def('regA', 'A', 'A', 'atom', 'SHIFT 1 5 1')
def('regB', 'B', 'B', 'atom', 'SHIFT 1 5 2')
def('regC', 'C', 'C', 'atom', 'SHIFT 1 5 3')
def('regr', 'r', 'r', 'atom', 'SHIFT 1 5 3')
def('x̂', '\uE003', 'x̂', 'low', 'SHIFT 1 5 4')
def('ŷ', '\uE004', 'ŷ', 'low', 'SHIFT 1 5 5')
def('x̂1', `\uE003${sub('1')}`, 'x̂₁', 'low', 'SHIFT 1 5 4')
def('x̂2', `\uE003${sub('2')}`, 'x̂₂', 'low', 'SHIFT 1 5 5')

/** Structures drawn as in a textbook in Natural Display. Slots are listed in cursor order. */
export const TPL = {
  frac: { slots: 2, linear: '⌟', k: 'FRAC' },
  mixed: { slots: 3, linear: '⌟', k: 'SHIFT FRAC' },
  sqrt: { slots: 1, linear: '√(', k: 'SQRT' },
  cbrt: { slots: 1, linear: '³√(', k: 'SHIFT SQRT' },
  root: { slots: 2, linear: 'ˣ√(', k: 'SHIFT POW' },
  pow: { slots: 1, linear: '^(', k: 'POW' },
  logb: { slots: 2, linear: '', k: 'LOGAB' },
  abs: { slots: 1, linear: 'Abs(', k: 'SHIFT HYP' },
  int: { slots: 3, linear: '∫(', k: 'INT' },
  ddx: { slots: 2, linear: 'd/dx(', k: 'SHIFT INT' },
  sum: { slots: 3, linear: 'Σ(', k: 'SHIFT LOGAB' },
  prod: { slots: 3, linear: 'Π(', k: 'ALPHA LOGAB' },
  rec: { slots: 1, linear: '', k: 'ALPHA SQRT' },
  exp: { slots: 1, linear: 'e^(', k: 'SHIFT LN' },
  exp10: { slots: 1, linear: '10^(', k: 'SHIFT LOG' },
} as const
export type TplKind = keyof typeof TPL

export interface Tpl {
  t: TplKind
  s: Row[]
}
export type Node = string | Tpl
export type Row = Node[]
