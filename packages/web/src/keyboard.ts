/** The computer keyboard, copy and paste. */
import type { KeyId, Machine } from '@casion/engine'

/** Typed character → calculator keys. */
export const TYPED: Record<string, string> = {
  ...Object.fromEntries([...'0123456789.+-*/()='].map((c) => [c, c])),
  ',': 'SHIFT )', '^': 'POW', '!': 'SHIFT INV', '%': 'SHIFT (', '|': 'SHIFT HYP', ':': 'ALPHA INT', '°': 'DMS', "'": 'DMS',
  s: 'SIN', c: 'COS', t: 'TAN', l: 'LN', g: 'LOG', r: 'SQRT', q: 'SQ', f: 'FRAC', n: 'NEG', a: 'ANS', p: 'SHIFT EXP', e: 'ALPHA EXP', i: 'ENG', d: 'SD', j: 'INT', o: 'DMS',
  x: 'ALPHA )', y: 'ALPHA SD', m: 'MODE', u: 'SHIFT MODE', w: 'CALC', v: 'RCL', '[': 'SHIFT', ']': 'ALPHA', h: 'HYP',
  A: 'ALPHA NEG', B: 'ALPHA DMS', C: 'ALPHA HYP', D: 'ALPHA SIN', E: 'ALPHA COS', F: 'ALPHA TAN', X: 'ALPHA )', Y: 'ALPHA SD', M: 'ALPHA M+',
}
const NAMED: Record<string, KeyId> = { Enter: '=', Backspace: 'DEL', Delete: 'DEL', Escape: 'AC', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Home: 'ON' }
const HEX: Record<string, KeyId> = { a: 'NEG', b: 'DMS', c: 'HYP', d: 'SIN', e: 'COS', f: 'TAN' }

/** The calculator keys for a key event, if any. */
export function keysForEvent(e: KeyboardEvent, m: Machine): KeyId[] | undefined {
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined
  if (NAMED[e.key]) return [NAMED[e.key]]
  if (m.mode === 'BASE-N' && HEX[e.key.toLowerCase()]) return [HEX[e.key.toLowerCase()]]
  // In a menu only digits matter.
  return TYPED[e.key]?.split(' ') as KeyId[] | undefined
}
