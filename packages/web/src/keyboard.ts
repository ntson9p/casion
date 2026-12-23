/** The computer keyboard, copy and paste. */
import { Machine, keyMap, type Calculator, type KeyId } from '@casion/engine'

const PLAIN = Object.fromEntries([...'0123456789.+-*/()'].map((c) => [c, c]))
const NAMED: Record<string, KeyId> = { Enter: '=', Backspace: 'DEL', Delete: 'DEL', Escape: 'AC', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Home: 'ON' }
/** Letters that do the same on every model. */
const LETTERS: Record<string, string> = { '^': 'POW', s: 'SIN', c: 'COS', t: 'TAN', r: 'SQRT', q: 'SQ', f: 'FRAC', a: 'ANS', '[': 'SHIFT' }

interface Layout {
  named: Record<string, KeyId>
  /** Typed character → calculator keys. */
  typed: Record<string, string>
  /** Digits above 9 in Base-N. */
  hex: Record<string, string>
}
export const LAYOUTS: Record<'570' | '580' | '880', Layout> = {
  570: {
    named: NAMED,
    typed: {
      ...PLAIN, ...LETTERS, '=': '=', ',': 'SHIFT )', '!': 'SHIFT INV', '%': 'SHIFT (', '|': 'SHIFT HYP', ':': 'ALPHA INT', '°': 'DMS', "'": 'DMS',
      l: 'LN', g: 'LOG', n: 'NEG', p: 'SHIFT EXP', e: 'ALPHA EXP', i: 'ENG', d: 'SD', j: 'INT', o: 'DMS', x: 'ALPHA )', y: 'ALPHA SD', m: 'MODE', u: 'SHIFT MODE', w: 'CALC', v: 'RCL', ']': 'ALPHA', h: 'HYP',
      A: 'ALPHA NEG', B: 'ALPHA DMS', C: 'ALPHA HYP', D: 'ALPHA SIN', E: 'ALPHA COS', F: 'ALPHA TAN', X: 'ALPHA )', Y: 'ALPHA SD', M: 'ALPHA M+',
    },
    hex: { a: 'NEG', b: 'DMS', c: 'HYP', d: 'SIN', e: 'COS', f: 'TAN' },
  },
  580: {
    named: NAMED,
    typed: {
      ...PLAIN, ...LETTERS, '=': '=', ',': 'SHIFT )', '!': 'SHIFT INV', '%': 'SHIFT ANS', '|': 'SHIFT (', ':': 'ALPHA INT', '°': 'DMS', "'": 'DMS',
      l: 'LN', g: 'SHIFT NEG', n: 'NEG', p: 'SHIFT EXP', e: 'ALPHA EXP', i: 'ENG', d: 'SD', j: 'INT', o: 'DMS', x: 'X', y: 'ALPHA )', z: 'ALPHA SD', m: 'MENU', u: 'SHIFT MENU', w: 'CALC', v: 'SHIFT STO', k: 'OPTN', ']': 'ALPHA',
      A: 'ALPHA NEG', B: 'ALPHA DMS', C: 'ALPHA INV', D: 'ALPHA SIN', E: 'ALPHA COS', F: 'ALPHA TAN', X: 'X', Y: 'ALPHA )', Z: 'ALPHA SD', M: 'ALPHA M+',
    },
    hex: { a: 'NEG', b: 'DMS', c: 'INV', d: 'SIN', e: 'COS', f: 'TAN' },
  },
  880: {
    named: { ...NAMED, Enter: 'EXE', Home: 'HOME', PageUp: 'PGUP', PageDown: 'PGDN' },
    typed: {
      ...PLAIN, ...LETTERS, ',': 'SHIFT )', '°': 'SHIFT +', "'": 'SHIFT +',
      l: 'SHIFT LOGAB', g: 'SHIFT SQ', n: 'SHIFT -', p: 'SHIFT 7', e: 'SHIFT 8', i: 'SHIFT 9', d: 'FORMAT', o: 'SHIFT +', x: 'X', y: 'SHIFT .', z: 'SHIFT EXP', m: 'HOME', u: 'SETTINGS', b: 'BACK', v: 'VAR', k: 'TOOLS', h: 'CATALOG',
      A: 'SHIFT 4', B: 'SHIFT 5', C: 'SHIFT 6', D: 'SHIFT 1', E: 'SHIFT 2', F: 'SHIFT 3', X: 'X', Y: 'SHIFT .', Z: 'SHIFT EXP',
    },
    hex: { a: 'SHIFT 4', b: 'SHIFT 5', c: 'SHIFT 6', d: 'SHIFT 1', e: 'SHIFT 2', f: 'SHIFT 3' },
  },
}
/** Characters that some models only have in a menu. */
const IN_MENUS: Record<string, string> = { '!': 'T:!', '%': 'T:%', '|': 'L:abs', j: 'L:int', '<': 'T:<', '>': 'T:>', '$': 'T:$', ':': 'T:..', M: 'T:vM' }

/** The calculator keys for a key event, if any. */
export function keysForEvent(e: KeyboardEvent, m: Calculator): KeyId[] | undefined {
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined
  const old = m instanceof Machine
  const { named, typed, hex } = LAYOUTS[old ? '570' : m.numbered ? '580' : '880']
  if (named[e.key]) return [named[e.key]]
  const split = (t?: string) => t?.split(' ') as KeyId[] | undefined
  const digit = hex[e.key.toLowerCase()]
  if (digit && (old ? m.mode : m.app) === (old ? 'BASE-N' : 'Base-N') && (old || !m.menu)) return split(digit)
  // The fx-880BTG tells = and EXE apart, where an equals sign can be typed at all.
  if (e.key === '=' && !typed['=']) return !old && m.allowed('=') ? ['SHIFT', '('] : ['EXE']
  if (typed[e.key]) return split(typed[e.key])
  return old || m.menu || !IN_MENUS[e.key] ? undefined : keyMap(m).get(IN_MENUS[e.key])
}
