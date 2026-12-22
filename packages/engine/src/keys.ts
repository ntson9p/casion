/** The keyboard: where each key sits, what is printed on it, and names people use for it. */
import type { KeyId } from './tokens.ts'

export interface KeyInfo {
  id: KeyId
  /** Main legend. */
  label: string
  /** Yellow legend, reached with SHIFT. */
  shift?: string
  /** Red legend, reached with ALPHA. */
  alpha?: string
  /** Purple (CMPLX) or green (BASE-N) legend. */
  extra?: { text: string; mode: 'CMPLX' | 'BASE-N' }
  row: number
  col: number
  kind: 'fn' | 'num' | 'edit' | 'mod' | 'pad'
  /** Spoken name. */
  name: string
  aliases?: string[]
}

const k = (id: KeyId, label: string, row: number, col: number, kind: KeyInfo['kind'], name: string, more: Partial<KeyInfo> = {}): KeyInfo => ({ id, label, row, col, kind, name, ...more })
const base = (text: string) => ({ text, mode: 'BASE-N' as const })

export const KEYS: KeyInfo[] = [
  k('SHIFT', 'SHIFT', 1, 1, 'mod', 'Shift'),
  k('ALPHA', 'ALPHA', 1, 2, 'mod', 'Alpha'),
  k('UP', '▲', 1, 3, 'pad', 'Up', { aliases: ['↑'] }),
  k('DOWN', '▼', 1, 3, 'pad', 'Down', { aliases: ['↓'] }),
  k('LEFT', '◀', 1, 3, 'pad', 'Left', { aliases: ['←'] }),
  k('RIGHT', '▶', 1, 3, 'pad', 'Right', { aliases: ['→'] }),
  k('MODE', 'MODE', 1, 5, 'mod', 'Mode', { shift: 'SETUP' }),
  k('ON', 'ON', 1, 6, 'mod', 'On'),

  k('CALC', 'CALC', 2, 1, 'fn', 'Calc', { shift: 'SOLVE', alpha: '=' }),
  k('INT', '∫▫', 2, 2, 'fn', 'Integral', { shift: 'd/dx', alpha: ':', aliases: ['∫', 'INTEGRAL'] }),
  k('INV', 'x⁻¹', 2, 5, 'fn', 'Reciprocal', { shift: 'x!', aliases: ['X^-1', 'X⁻¹', 'RECIPROCAL'] }),
  k('LOGAB', 'log▪▫', 2, 6, 'fn', 'Log with base', { shift: 'Σ', alpha: 'Π', aliases: ['LOG_AB', 'LOGBASE'] }),

  k('FRAC', '▫/▫', 3, 1, 'fn', 'Fraction', { shift: '▪▫/▫', alpha: '÷R', aliases: ['A/B', 'AB/C', 'FRACTION'] }),
  k('SQRT', '√▫', 3, 2, 'fn', 'Square root', { shift: '³√▫', alpha: '(▪)', aliases: ['√', 'ROOT'] }),
  k('SQ', 'x²', 3, 3, 'fn', 'Square', { shift: 'x³', extra: base('DEC'), aliases: ['X^2', 'X²', 'SQUARE'] }),
  k('POW', 'x▪', 3, 4, 'fn', 'Power', { shift: 'ˣ√▫', extra: base('HEX'), aliases: ['^', 'X^', 'X^Y', 'POWER'] }),
  k('LOG', 'log', 3, 5, 'fn', 'Log', { shift: '10▪', extra: base('BIN') }),
  k('LN', 'ln', 3, 6, 'fn', 'Natural log', { shift: '𝑒▪', extra: base('OCT') }),

  k('NEG', '(−)', 4, 1, 'fn', 'Negative', { shift: '∠', alpha: 'A', aliases: ['(-)', '+/-', '±', 'NEGATIVE'] }),
  k('DMS', '°’”', 4, 2, 'fn', 'Degrees minutes seconds', { shift: 'FACT', alpha: 'B', aliases: ['°', `°'"`, 'DEGREES'] }),
  k('HYP', 'hyp', 4, 3, 'fn', 'Hyperbolic', { shift: 'Abs', alpha: 'C' }),
  k('SIN', 'sin', 4, 4, 'fn', 'Sine', { shift: 'sin⁻¹', alpha: 'D' }),
  k('COS', 'cos', 4, 5, 'fn', 'Cosine', { shift: 'cos⁻¹', alpha: 'E' }),
  k('TAN', 'tan', 4, 6, 'fn', 'Tangent', { shift: 'tan⁻¹', alpha: 'F' }),

  k('RCL', 'RCL', 5, 1, 'fn', 'Recall', { shift: 'STO', aliases: ['RECALL'] }),
  k('ENG', 'ENG', 5, 2, 'fn', 'Engineering', { shift: '←', extra: { text: '𝑖', mode: 'CMPLX' } }),
  k('(', '(', 5, 3, 'fn', 'Open bracket', { shift: '%', aliases: ['OPEN'] }),
  k(')', ')', 5, 4, 'fn', 'Close bracket', { shift: ',', alpha: 'X', aliases: ['CLOSE'] }),
  k('SD', 'S⇔D', 5, 5, 'fn', 'Standard decimal', { shift: 'a𝑏⁄𝑐⇔𝑑⁄𝑐', alpha: 'Y', aliases: ['S<=>D', 'S⇔D', 'S-D', 'S/D', 'S<>D'] }),
  k('M+', 'M+', 5, 6, 'fn', 'Memory plus', { shift: 'M−', alpha: 'M' }),

  k('7', '7', 6, 1, 'num', '7', { shift: 'CONST' }),
  k('8', '8', 6, 2, 'num', '8', { shift: 'CONV' }),
  k('9', '9', 6, 3, 'num', '9', { shift: 'CLR' }),
  k('DEL', 'DEL', 6, 4, 'edit', 'Delete', { shift: 'INS', aliases: ['DELETE', 'BACKSPACE'] }),
  k('AC', 'AC', 6, 5, 'edit', 'All clear', { shift: 'OFF', aliases: ['CLEAR'] }),

  k('4', '4', 7, 1, 'num', '4', { shift: 'MATRIX' }),
  k('5', '5', 7, 2, 'num', '5', { shift: 'VECTOR' }),
  k('6', '6', 7, 3, 'num', '6'),
  k('*', '×', 7, 4, 'num', 'Times', { shift: 'nPr', alpha: 'GCD', aliases: ['×', 'X*', 'MUL', 'TIMES'] }),
  k('/', '÷', 7, 5, 'num', 'Divide', { shift: 'nCr', alpha: 'LCM', aliases: ['÷', 'DIV', 'DIVIDE'] }),

  k('1', '1', 8, 1, 'num', '1', { shift: 'STAT/DIST' }),
  k('2', '2', 8, 2, 'num', '2', { shift: 'CMPLX' }),
  k('3', '3', 8, 3, 'num', '3', { shift: 'BASE' }),
  k('+', '+', 8, 4, 'num', 'Plus', { shift: 'Pol', alpha: 'Int', aliases: ['PLUS'] }),
  k('-', '−', 8, 5, 'num', 'Minus', { shift: 'Rec', alpha: 'Intg', aliases: ['−', 'MINUS'] }),

  k('0', '0', 9, 1, 'num', '0', { shift: 'Rnd' }),
  k('.', '.', 9, 2, 'num', 'Point', { shift: 'Ran#', alpha: 'RanInt', aliases: ['POINT', 'DOT'] }),
  k('EXP', '×10ˣ', 9, 3, 'num', 'Times ten to the', { shift: 'π', alpha: '𝑒', aliases: ['×10^', '*10^', 'X10^', '×10ˣ', 'EE'] }),
  k('ANS', 'Ans', 9, 4, 'num', 'Answer', { shift: 'DRG▸', alpha: 'PreAns', aliases: ['ANSWER'] }),
  k('=', '=', 9, 5, 'num', 'Equals', { aliases: ['EXE', 'ENTER', 'EQUALS'] }),
]

type Names = Map<string, KeyId>
const namesOf = (keys: KeyInfo[]): Names => {
  const map: Names = new Map(keys.map(({ id }) => [id, id]))
  for (const { id, aliases } of keys) for (const a of aliases ?? []) if (!map.has(a.toUpperCase())) map.set(a.toUpperCase(), id)
  return map
}
const NAMES = new WeakMap<KeyInfo[], Names>()

export class UnknownKey extends Error {}

/**
 * Read a key sequence such as "SHIFT SIN 0.5 ) =" or "[SHIFT][SIN] 30".
 * Names are separated by spaces or square brackets; runs of digits and signs may be written together.
 */
export function parseKeys(text: string, keys: KeyInfo[] = KEYS): KeyId[] {
  const names = NAMES.get(keys) ?? namesOf(keys)
  NAMES.set(keys, names)
  const out: KeyId[] = []
  // [KEY] groups may contain anything but a bracket.
  const run = names.has('X') ? /^[\d.()+\-*/=×÷−X𝑥]+$/iu : /^[\d.()+\-*/=×÷−]+$/
  for (const part of text.replace(/\[([^\]]+)\]/g, ' $1 ').trim().split(/[\s]+/)) {
    if (!part) continue
    const id = names.get(part.toUpperCase())
    if (id) {
      out.push(id)
      continue
    }
    const chars = [...part].map((c) => names.get(c.toUpperCase()))
    if (!run.test(part) || chars.some((c) => !c)) throw new UnknownKey(part)
    out.push(...(chars as KeyId[]))
  }
  return out
}
