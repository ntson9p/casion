/** Rough width of a result in dots, to tell whether it has to scroll. */
import type { View } from '../format.ts'
import { tok, type Row } from '../tokens.ts'

export function viewWidth(v: View, _math: boolean): number {
  return rowWidth(v.row, 11)
}
function rowWidth(r: Row, w: number): number {
  let n = 0
  for (const c of r) {
    if (typeof c === 'string') n += [...tok(c).s].length * w
    else if (c.t === 'frac') n += Math.max(...c.s.map((s) => rowWidth(s, w))) + 4
    else if (c.t === 'pow') n += rowWidth(c.s[0], 6)
    else if (c.t === 'mixed') n += rowWidth(c.s[0], w) + Math.max(rowWidth(c.s[1], w), rowWidth(c.s[2], w)) + 4
    else n += c.s.reduce((s, x) => s + rowWidth(x, w), 0) + 8
  }
  return n
}
