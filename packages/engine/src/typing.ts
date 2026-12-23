/** From ordinary typed maths to the keys that enter it, on any model. */
import { isTpl } from './editor.ts'
import { Machine } from './machine.ts'
import type { Calculator } from './models.ts'
import { TextError, keyGroups, readText, toLinear } from './text.ts'
import { TOK, TPL, tok, type KeyId, type Node, type Row, type TplKind } from './tokens.ts'
import { keyMap } from './wiz/keymap.ts'
import type { Wiz } from './wiz/machine.ts'

/** Whether maths is entered on one line where the cursor is now. */
export function onOneLine(m: Calculator): boolean {
  if (m instanceof Machine) return !m.mathIn
  const { ed } = (m.menu ?? m.ui) as { ed?: { math: boolean } }
  return ed ? !ed.math : !m.mathIn
}

/** The keys that type `text` where the cursor is now. Throws a TextError when that is impossible. */
export const keysForText = (m: Calculator, text: string, line = onOneLine(m)): KeyId[] => keyGroupsForText(m, text, line).flat()
/** The same keys, with those that enter one thing together: a digit alone, or the way through a menu. */
export function keyGroupsForText(m: Calculator, text: string, line = onOneLine(m)): KeyId[][] {
  if (m instanceof Machine) {
    const row = readText(text, { baseN: m.mode === 'BASE-N' })
    return keyGroups(line ? toLinear(row) : row)
  }
  const map = keyMap(m)
  const stats = [...map.keys()].filter((k) => k.startsWith('T:s:')).map((k) => k.slice(2))
  const row = adapt(readText(text, { baseN: m.app === 'Base-N', sheet: m.app === 'Spreadsheet', wiz: m.model, stats }), map)
  return keysOn(m, line ? toLinear(row) : row, map)
}

const LINEAR = new Map(Object.entries(TPL).flatMap(([k, t]) => (t.linear && k !== 'mixed' ? [[t.linear as string, `L:${k}`]] : [])))
const isDigit = (n: Node | undefined) => typeof n === 'string' && tok(n).c === 'dig'

/** Write what a model has no key for with what it has: ³√ as a root with index 3, 𝑒▪ as 𝑒 and a power. */
function adapt(row: Row, map: Map<string, KeyId[]>): Row {
  const out: Row = []
  const pow = (s: Row): Node => ({ t: 'pow', s: [s] })
  for (let i = 0; i < row.length; i++) {
    const n = row[i]
    if (isTpl(n)) {
      const s = n.s.map((r) => adapt(r, map))
      if (map.has(`L:${n.t}`)) out.push({ t: n.t, s })
      else if (n.t === 'cbrt') out.push({ t: 'root', s: [['3'], s[0]] })
      else if (n.t === 'exp') out.push('e', pow(s[0]))
      else if (n.t === 'exp10') out.push(...(isDigit(out.at(-1)) ? ['*'] : []), '1', '0', pow(s[0]))
      else out.push({ t: n.t, s })
    } else if (map.has(`T:${n}`)) out.push(n)
    else if (n === '³') out.push(pow(['3']))
    else if (n === 'E' && map.has('x10')) {
      // ×10▫ is a multiplication here, so hold it together where a neighbour would bind tighter.
      let from = out.length
      while (from && (isDigit(out[from - 1]) || (isTpl(out[from - 1]) && (out[from - 1] as { t: TplKind }).t === 'rec'))) from--
      let to = i + 1
      if (row[to] === 'neg') to++
      while (isDigit(row[to])) to++
      const [p, q] = [out[from - 1], row[to]]
      const tight = (p !== undefined && !isTpl(p) && ['/', '÷R', 'P', 'C', '∠'].includes(p)) || (q !== undefined && (isTpl(q) ? q.t === 'pow' : tok(q).c === 'post' || ['P', 'C'].includes(q)))
      const number: Row = [...out.splice(from), '*', '1', '0', pow(row.slice(i + 1, to))]
      out.push(...(tight ? ['(', ...number, ')'] : number))
      i = to - 1
    } else out.push(n)
  }
  return out
}

const HEX_580: Record<string, KeyId> = { hA: 'NEG', hB: 'DMS', hC: 'INV', hD: 'SIN', hE: 'COS', hF: 'TAN' }

function keysOn(m: Wiz, row: Row, map: Map<string, KeyId[]>): KeyId[][] {
  const out: KeyId[][] = []
  const fail = (what: string): never => {
    throw new TextError(`The ${m.model} has no key for ${what} in ${m.app}`, 0)
  }
  const slots = (s: Row[]) => {
    for (const r of s) {
      walk(r)
      out.push(['RIGHT'])
    }
  }
  const walk = (r: Row) => {
    for (let i = 0; i < r.length; i++) {
      const n = r[i]
      const [a, b, c] = [r[i + 1], r[i + 2], r[i + 3]]
      if (n === '*' && a === '1' && b === '0' && (c === '^(' || (isTpl(c ?? '') && (c as { t: TplKind }).t === 'pow')) && map.has('x10')) {
        out.push(map.get('x10')!)
        if (isTpl(c)) slots(c.s)
        i += 3
        continue
      }
      if (!isTpl(n)) {
        const hex = m.numbered && r.slice(0, i).includes('base-h') ? HEX_580[n] : undefined
        out.push(map.get(`T:${n}`) ?? map.get(LINEAR.get(n) ?? '') ?? (hex ? [hex] : fail(TOK[n]?.t.trim() ?? n)))
        continue
      }
      // The fraction key takes over an operand to its left, so keep them apart.
      const p = r[i - 1]
      if (n.t === 'frac' && p !== undefined && (isTpl(p) || !['op', '(', ',', ':', '=', 'rel', 'neg', 'fn'].includes(tok(p).c))) out.push(['*'])
      out.push(map.get(`L:${n.t}`) ?? fail({ logb: 'logarithms with a base', rec: 'recurring decimals' }[n.t as string] ?? TPL[n.t].linear.replace('(', '')))
      slots(n.s)
    }
  }
  walk(row)
  while (out.at(-1)?.[0] === 'RIGHT') out.pop()
  return out
}

/** Clear the way for typing with the keys a person would press. False when the screen that is open takes no maths. */
export function makeRoom(m: Calculator, press: (k: KeyId) => void): boolean {
  if (m instanceof Machine) {
    press(m.on ? 'AC' : 'ON')
    return true
  }
  if (!m.on) press('ON')
  for (let i = 0; i < 4; i++) {
    const { screen } = m.display()
    if (screen.k === 'icons' && !m.menu) press('OK')
    else if (m.menu || screen.k === 'error' || (screen.k === 'calc' && (screen.expr.length || screen.result))) press('AC')
    else break
  }
  return !!(m.menu ?? m.ui).typing
}
