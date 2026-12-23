/**
 * Draws the screens of the fx-580VN X and the fx-880BTG onto 192×71 dots: a status line of eight rows
 * and 63 rows for the rest. Sizes and positions follow the pictures in the user's guides; the lettering
 * and the pictures are our own (see FONTS.md).
 */
import { AXIS as AX, LINE as LN, glyphOf, hasGlyph } from '../font.ts'
import type { Cursor } from '../editor.ts'
import type { View } from '../format.ts'
import { placed } from '../glyphs.ts'
import type { Frame } from '../lcd.ts'
import { TOK, tok, type Row, type Tpl } from '../tokens.ts'
import { SANS, TYPEWRITER } from './fontdata.ts'
import type { GridCell, ListCell, Scroll, WizDisplay, WizScreen } from './types.ts'

export const WIZ_W = 192
export const WIZ_H = 71

type Dot = [number, number]
type Size = 'big' | 'small' | 'tiny'
/** A laid-out piece: dots relative to its top-left corner, and the row its axis is on. */
interface Box {
  w: number
  h: number
  mid: number
  d: Dot[]
  cur?: { x: number; y: number; h: number; w?: number }
}
/** Rows of a line, the row of its fraction bars, and the width of a character. */
const LINE = { big: 16, small: LN.big + 1, tiny: LN.plain + 1 }
const AXIS = { big: 7, small: AX.big, tiny: AX.plain }
const PITCH = { big: 11, small: 6, tiny: 6 }

// ---------------------------------------------------------------- lettering

const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const cache = new Map<string, Dot[]>()
function large(ch: string, sans: boolean): Dot[] | undefined {
  const key = (sans ? 's' : 't') + ch
  const known = cache.get(key)
  if (known) return known
  const s = (sans ? SANS : TYPEWRITER)[ch]
  if (s === undefined) return undefined
  const d: Dot[] = []
  for (let y = 0; y * 2 < s.length; y++) {
    const v = CODE.indexOf(s[y * 2]) * 64 + CODE.indexOf(s[y * 2 + 1])
    for (let x = 0; x < 11; x++) if (v & (1 << x)) d.push([x, y])
  }
  cache.set(key, d)
  return d
}

const MARKS: Record<string, string[]> = {
  '\u0301': ['..#', '.#.'], '\u0300': ['#..', '.#.'], '\u0309': ['.#.', '..#', '.#.'], '\u0303': ['.#.#', '#.#.'], '\u0302': ['.#.', '#.#'], '\u0306': ['#..#', '.##.'],
  '\u0323': ['#'], '\u031b': ['.#', '#.'],
}
const art = (rows: string[], x = 0, y = 0): Dot[] => rows.flatMap((r, j) => [...r].flatMap((c, i): Dot[] => (c === '#' ? [[x + i, y + j]] : [])))
const FLAT: Record<string, string> = { '\u0304': '\uE001\uE002', '\u0302': '\uE003\uE004' }

/** Letters from the small fonts, with Vietnamese accents put on by hand. */
function little(ch: string, size: 'small' | 'tiny'): { w: number; d: Dot[] } {
  const f = size === 'small' ? 'big' : 'plain'
  const plainForm = '𝑥𝑦𝑧'.includes(ch) && size === 'tiny' ? 'xyz'[['𝑥', '𝑦', '𝑧'].indexOf(ch)] : ch
  if (ch === '●' || ch === '○') return { w: 6, d: art(ch === '●' ? ['.###.', '#####', '#####', '#####', '.###.'] : ['.###.', '#...#', '#...#', '#...#', '.###.'], 0, size === 'small' ? 2 : 1) }
  if (ch === '▶' || ch === '◀') return { w: 6, d: art(ch === '▶' ? ['#....', '###..', '#####', '###..', '#....'] : ['....#', '..###', '#####', '..###', '....#'], 0, size === 'small' ? 2 : 1) }
  if (ch === 'ᴇ') return { w: 4, d: art(['###', '#..', '##.', '#..', '###'], 0, size === 'small' ? 4 : 2) }
  if (hasGlyph(plainForm, f)) {
    const g = glyphOf(plainForm, f)
    return { w: g.w + 1, d: g.rows.flatMap((b, y) => bitsOf(b).map((x): Dot => [x, y])) }
  }
  const [letter, ...marks] = ch.normalize('NFD')
  const base = letter === 'đ' ? 'd' : letter === 'Đ' ? 'D' : letter === 'ı' ? 'i' : letter
  if (!hasGlyph(base, f)) {
    const g = glyphOf('□', f)
    return { w: g.w + 1, d: g.rows.flatMap((b, y) => bitsOf(b).map((x): Dot => [x, y])) }
  }
  let d = little(base, size).d.slice()
  if (letter === 'đ') d.push([2, 2], [3, 2], [4, 2])
  if (letter === 'Đ') d.push([0, 4], [1, 4], [2, 4])
  // Accents stand on small letters, and just above the line on capitals.
  const cap = letter !== letter.toLowerCase()
  if (letter === 'i' && marks.some((m) => m !== '\u0323')) d = d.filter(([, y]) => y > 1)
  let top = cap ? 0 : size === 'small' ? 3 : 2
  for (const m of marks) {
    const a = MARKS[m]
    if (!a) continue
    if (m === '\u0323') d.push([2, size === 'small' ? 10 : 8])
    else if (m === '\u031b') d.push(...art(a, 4, top - 1))
    else {
      top -= a.length
      d.push(...art(a, marks.length > 1 && m !== '\u0302' && m !== '\u0306' ? 2 : 1, top + (marks.length > 1 && m !== '\u0302' && m !== '\u0306' ? 1 : 0)))
    }
  }
  return { w: 6, d }
}
const bitsOf = (b: number) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => b & (1 << i))

/** ×₁₀ */
const TEN: Dot[] = [...art(['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], 0, 2), ...art(['..#', '.##', '###', '.##', '.##', '.##', '.##'], 5, 0), ...art(['.###.', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'], 9, 0)]

/** Characters from outside the fonts that stand for raised or lowered ones. */
const HIGH: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ʳ': 'r', 'ᵍ': 'g', 'ˣ': 'x' }
const LOW: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n' }
const where = (ch: string) => placed(ch) ?? (ch in HIGH ? { ch: HIGH[ch], at: 'high' as const } : ch in LOW ? { ch: LOW[ch], at: 'low' as const } : undefined)
/** Letters with a bar or a hat are single characters in the fonts. */
const compose = (s: string) => s.normalize('NFC').replace(/ȳ/g, '\uE002').replace(/ŷ/g, '\uE004').replace(/([xy])([\u0302\u0304])/g, (_, l: string, m: string) => FLAT[m]['xy'.indexOf(l)])

interface Opt {
  size: Size
  comma: boolean
  sans: boolean
  separator?: boolean
  /** Distance between large characters, when a line has to be squeezed. */
  pitch?: number
}

function chars(text: string, o: Opt): Box {
  const { size } = o
  const pitch = size === 'big' ? (o.pitch ?? PITCH.big) : 6
  const out: Box = { w: 0, h: LINE[size], mid: AXIS[size], d: [] }
  const add = (d: Dot[], dy: number, w: number, dx = 0) => {
    for (const [x, y] of d) out.d.push([out.w + x + dx, y + dy])
    out.w += w
  }
  for (const ch of compose(text)) {
    if (ch === ' ') out.w += pitch
    else if (ch === '⏨') add(TEN, size === 'big' ? 6 : size === 'small' ? 2 : 0, 14)
    else {
      const p = where(ch)
      if (p) {
        const g = little(p.ch, 'tiny')
        add(g.d, p.at === 'low' ? (size === 'big' ? 8 : size === 'small' ? 4 : 2) : size === 'big' ? 0 : -1, 6)
        if (size === 'big') out.w += 1
        continue
      }
      const big = size === 'big' ? large(ch, o.sans) : undefined
      if (big) add(big, 0, pitch, pitch < 11 && Math.max(...big.map(([x]) => x)) >= pitch ? -1 : 0)
      else {
        const g = little(ch, size === 'big' ? 'small' : size)
        add(g.d, size === 'big' ? 3 : 0, size === 'big' ? pitch : g.w, size === 'big' ? 2 : 0)
      }
    }
  }
  return out
}

/** Letters without their side bearings, for the names under the icons. */
function narrow(text: string, room: number): Box {
  const set = (tight: boolean) => {
    const out: Box = { w: 0, h: LINE.small, mid: AXIS.small, d: [] }
    for (const c of compose(text)) {
      if (c === ' ') {
        out.w += 3
        continue
      }
      const { d } = little(c, 'small')
      const lo = Math.min(...d.map(([x]) => x))
      const hi = Math.max(...d.map(([x]) => x))
      const taken = new Set(out.d.map(([x, y]) => x + y * 1000))
      const at = out.w - lo
      // Slide letters together where their shapes leave room.
      const free = tight && d.every(([x, y]) => [-1, 0, 1].every((k) => !taken.has(x + at - 2 + (y + k) * 1000)) && !taken.has(x + at - 1 + y * 1000))
      const x0 = at - (free ? 1 : 0)
      for (const [x, y] of d) out.d.push([x0 + x, y])
      out.w = x0 + hi + 2
    }
    return out
  }
  const b = set(false)
  return b.w <= room + 1 ? b : set(true)
}

// ---------------------------------------------------------------- expressions

const EMPTY: Box = { w: 0, h: 0, mid: 0, d: [] }
const shift = (b: Box, x: number, y: number): Pick<Box, 'd' | 'cur'> => ({
  d: b.d.map(([a, c]): Dot => [a + x, c + y]),
  ...(b.cur ? { cur: { ...b.cur, x: b.cur.x + x, y: b.cur.y + y } } : {}),
})
const merge = (...p: Pick<Box, 'd' | 'cur'>[]): Pick<Box, 'd' | 'cur'> => {
  const cur = p.find((x) => x.cur)?.cur
  return { d: p.flatMap((x) => x.d), ...(cur ? { cur } : {}) }
}
/** Put boxes side by side on a common axis. */
function join(list: Box[]): Box {
  const mid = Math.max(0, ...list.map((b) => b.mid))
  const low = Math.max(0, ...list.map((b) => b.h - b.mid))
  const out: Box = { w: 0, h: mid + low, mid, d: [] }
  for (const b of list) {
    const s = shift(b, out.w, mid - b.mid)
    out.d.push(...s.d)
    if (s.cur) out.cur = s.cur
    out.w += b.w
  }
  return out
}
const hline = (x0: number, x1: number, y: number): Dot[] => Array.from({ length: Math.max(0, x1 - x0 + 1) }, (_, i) => [x0 + i, y])
const vline = (x: number, y0: number, y1: number): Dot[] => Array.from({ length: Math.max(0, y1 - y0 + 1) }, (_, i) => [x, y0 + i])

/** Brackets as tall as what they hold. */
function bracket(inner: Box, open: boolean, o: Opt): Box {
  if (inner.h <= LINE[o.size] + 3) return chars(open ? '(' : ')', o)
  const big = o.size === 'big'
  const h = inner.h - (big ? 2 : 1)
  const w = big ? 8 : 5
  const side = (i: number) => (open ? w - 2 - i : i + 1)
  const d: Dot[] = [[side(0), 0], [side(1), 1], [side(2), 2], ...vline(side(3), 3, h - 4), [side(2), h - 3], [side(1), h - 2], [side(0), h - 1]]
  if (big) d.push([side(1), 2], [side(2), 3], ...vline(side(2), 3, h - 4), [side(1), h - 3])
  return { w, h: inner.h, mid: inner.mid, d: d.map(([x, y]): Dot => [x, y + (big ? 1 : 0)]) }
}

const down = (cur: Cursor | undefined, i: number, s: number): Cursor | undefined => {
  if (!cur || cur.path.length === 0) return undefined
  const [[a, b], ...rest] = cur.path
  return a === i && b === s ? { path: rest, pos: cur.pos } : undefined
}
/** Digits before the decimal mark get a gap after every third one. */
function gaps(r: Row): Set<number> {
  const at = new Set<number>()
  const isDigit = (n: Row[number]) => typeof n === 'string' && /^\d$/.test(tok(n).s)
  for (let i = 0; i < r.length; i++) {
    if (!isDigit(r[i])) continue
    let j = i
    while (j < r.length && isDigit(r[j])) j++
    const before = r[i - 1]
    if (!(typeof before === 'string' && before === '.')) for (let k = j - 3; k > i; k -= 3) at.add(k)
    i = j
  }
  return at
}

const rowOf = (r: Row) => r.map((n) => (typeof n === 'string' ? tok(n).s : '')).join('')
function layRow(r: Row, o: Opt, cur?: Cursor, placeholder = false): Box {
  const here = cur && cur.path.length === 0 ? cur.pos : -1
  const tall = o.size === 'big' ? 14 : 10
  if (!r.length && placeholder) {
    const b = o.size === 'big' ? chars('□', o) : { w: 6, h: LINE.small, mid: AXIS.small, d: art(['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '#####']) }
    return here >= 0 ? { ...b, cur: { x: 0, y: 0, h: tall } } : b
  }
  const parts: Box[] = []
  const at: number[] = []
  const gap = o.separator ? gaps(r) : undefined
  let x = 0
  const add = (b: Box) => {
    parts.push(b)
    x += b.w
  }
  /** Lay out nodes i..end, matching brackets as we go. */
  const run = (i: number, end: number) => {
    while (i < end) {
      if (gap?.has(i)) add({ w: o.size === 'big' ? 4 : 3, h: 1, mid: 0, d: [] })
      at[i] = x
      const n = r[i]
      if (typeof n !== 'string') {
        // Powers of ten in results are set close and small.
        const ten = i > 0 && r[i - 1] === "'⏨" && n.t === 'pow' && !cur && n.s[0].every((m) => typeof m === 'string')
        add(ten ? { ...chars(rowOf(n.s[0]), { ...o, size: 'tiny' }), h: AXIS[o.size] + 1, mid: AXIS[o.size] - (o.size === 'big' ? 1 : 0) } : template(n, o, i, cur, parts.at(-1)))
        i++
        continue
      }
      let s = tok(n).s
      if (o.comma) s = n === '.' ? ',' : n === ',' ? ';' : n[0] === "'" ? s.replace(/,/g, ';').replace(/(\d)\.(?=\d)/g, '$1,') : s
      const opens = n === '(' || (s.endsWith('(') && TOK[n]?.c !== undefined)
      if (opens) {
        let d = 1
        let j = i + 1
        for (; j < end; j++) {
          const m = r[j]
          if (m === ')') {
            if (--d === 0) break
          } else if (typeof m === 'string' && tok(m).s.endsWith('(')) d++
        }
        const name = s.slice(0, -1)
        if (name) add(chars(name, o))
        // Size the brackets by what is between them.
        const inner = join(r.slice(i + 1, j).map((m, k) => (typeof m === 'string' ? chars('0', o) : m.t === 'pow' ? chars('0', o) : template(m, o, i + 1 + k, undefined, undefined))))
        add(bracket(inner, true, o))
        run(i + 1, j)
        if (j < end) {
          at[j] = x
          add(bracket(inner, false, o))
        }
        i = j + 1
        continue
      }
      add(chars(s, o))
      i++
    }
  }
  run(0, r.length)
  at[r.length] = x
  const out = parts.length ? join(parts) : { ...EMPTY, h: LINE[o.size], mid: AXIS[o.size] }
  if (here >= 0) out.cur = { x: at[here], y: out.mid - AXIS[o.size], h: tall, w: Math.max(4, (at[here + 1] ?? x + PITCH[o.size]) - at[here]) }
  return out
}

function template(t: Tpl, o: Opt, i: number, cur: Cursor | undefined, prev: Box | undefined): Box {
  const small: Opt = { ...o, size: 'small' }
  const slot = (k: number, p: Opt) => layRow(t.s[k], p, down(cur, i, k), true)
  const big = o.size === 'big'
  switch (t.t) {
    case 'frac': return fraction(slot(0, o), slot(1, o), big)
    case 'mixed': return join([slot(0, o), fraction(slot(1, o), slot(2, o), big)])
    case 'pow': return raise(slot(0, small), prev, o)
    case 'exp': return withPower(chars('𝑒', o), slot(0, small), o)
    case 'exp10': return withPower(chars('10', o), slot(0, small), o)
    case 'sqrt': return radical(slot(0, o), o)
    case 'cbrt': return radical(slot(0, o), o, chars('3', small))
    case 'root': return radical(slot(1, o), o, slot(0, small))
    case 'abs': {
      const b = slot(0, o)
      const bar = (w: number, x: number): Box => ({ w, h: b.h, mid: b.mid, d: [...vline(x, 1, b.h - (big ? 2 : 1)), ...(big ? vline(x + 1, 1, b.h - 2) : [])] })
      return join([bar(big ? 6 : 3, big ? 2 : 1), b, bar(big ? 6 : 3, big ? 2 : 1)])
    }
    case 'rec': {
      const b = slot(0, o)
      const y = b.mid + (big ? 0 : 1)
      const h = big ? 7 : 5
      const paren = (x0: number, x1: number): Box => ({ w: big ? 5 : 3, h: b.h, mid: b.mid, d: [[x0, y], ...vline(x1, y + 1, y + h - 2), [x0, y + h - 1]].map(([x, z]): Dot => [x + (big ? 1 : 0), z]) })
      return join([paren(1, 0), b, paren(0, 1)])
    }
    case 'logb': {
      const base = slot(0, small)
      const arg = slot(1, o)
      const name = chars('log', o)
      const y = big ? 8 : 4
      const low: Box = { w: base.w, h: y + base.h, mid: name.mid, ...shift(base, 0, y) }
      return join([name, low, bracket(arg, true, o), arg, bracket(arg, false, o)])
    }
    case 'int': {
      const [f, a, b] = [slot(0, o), slot(1, small), slot(2, small)]
      const top = Math.max(big ? 9 : 5, b.h - 4)
      const h = Math.max(top + f.h + (big ? 5 : 3), b.h + a.h + 4)
      const w = big ? 8 : 6
      const sign: Box = {
        w, h, mid: top + f.mid,
        d: big
          ? [[4, 0], [5, 0], [6, 0], [3, 1], [4, 1], [6, 1], [7, 1], ...vline(3, 2, Math.floor(h / 2)), ...vline(4, 2, Math.floor(h / 2) - 4), ...vline(2, Math.floor(h / 2) - 4, h - 3), ...vline(3, Math.floor(h / 2), h - 3), [3, h - 2], [2, h - 2], [0, h - 2], [2, h - 1], [1, h - 1]]
          : [[4, 1], [3, 0], ...vline(2, 1, h - 2), [1, h - 1], [0, h - 2]],
      }
      const lim: Box = { w: Math.max(a.w, b.w) + 2, h, mid: sign.mid, ...merge(shift(b, 1, 0), shift(a, 0, h - a.h)) }
      return join([sign, lim, f, chars('d𝑥', o)])
    }
    case 'ddx': {
      const [f, a] = [slot(0, o), slot(1, small)]
      const body = join([fraction(chars('d', o), chars('d𝑥', o), big), bracket(f, true, o), f, bracket(f, false, o)])
      const sub = join([chars('𝑥=', small), a])
      const bar: Box = { w: 4, h: body.h + 4, mid: body.mid, d: [...vline(1, 0, body.h + 2), ...(big ? vline(2, 0, body.h + 2) : [])] }
      const y = body.h - AXIS.small - (big ? 6 : 3)
      const low: Box = { w: sub.w, h: y + sub.h, mid: body.mid, ...shift(sub, 0, Math.max(0, y)) }
      return join([body, bar, low])
    }
    case 'sum': case 'prod': {
      const [f, a, b] = [slot(0, o), join([chars('𝑥=', small), slot(1, small)]), slot(2, small)]
      const g: Box = big ? { w: 17, h: 13, mid: 6, d: t.t === 'sum' ? SIGMA : PRODUCT } : chars(t.t === 'sum' ? 'Σ' : 'Π', o)
      const w = Math.max(a.w, b.w, g.w)
      const c = (z: Box) => Math.floor((w - z.w) / 2)
      const y1 = b.h - 1
      const y2 = y1 + g.h + (big ? 1 : 0)
      const sign: Box = { w: w + 1, h: y2 + a.h, mid: y1 + g.mid, ...merge(shift(b, c(b), 0), shift(g, c(g), y1), shift(a, c(a), y2)) }
      return join([sign, bracket(f, true, o), f, bracket(f, false, o)])
    }
  }
}
const SIGMA = art(['###############', '###############', '..####.......##', '...####.......#', '....####.......', '.....####......', '......###......', '.....###.......', '....###.......#', '...###.......##', '..###.......###', '###############', '###############'], 1)
const PRODUCT = art(['###############', '###############', '..###.....###..', '..###.....###..', '..###.....###..', '..###.....###..', '..###.....###..', '..###.....###..', '..###.....###..', '..###.....###..', '..###.....###..', '.#####...#####.', '.#####...#####.'], 1)

function fraction(n: Box, d: Box, big: boolean): Box {
  const w = Math.max(n.w, d.w) + (big ? 4 : 3)
  const bar = n.h - 1
  const at = (b: Box) => (big ? 3 : 2) + Math.floor((Math.max(n.w, d.w) - b.w) / 2)
  return { w, h: bar + 2 + d.h, mid: bar, ...merge(shift(n, at(n), 0), { d: hline(1, w - 2, bar) }, shift(d, at(d), bar + (big ? 1 : 2))) }
}
/** An exponent, placed against the top of what it follows. */
function raise(e: Box, prev: Box | undefined, o: Opt): Box {
  const up = prev && prev.h > LINE[o.size] + 1 ? prev.mid : AXIS[o.size]
  // The foot of the exponent stands level with the top of the base.
  const top = (o.size === 'big' ? 4 : 5) - e.h
  const mid = up - top
  return { w: e.w + 1, h: Math.max(e.h, mid + 1), mid, ...shift(e, 0, 0) }
}
const withPower = (b: Box, e: Box, o: Opt) => join([b, raise(e, b, o)])
function radical(b: Box, o: Opt, index?: Box): Box {
  const big = o.size === 'big'
  // The last rows of a line only hold the tails of letters.
  const h = b.h + 2 - (big ? 3 : 2)
  const x = index ? Math.max(0, index.w - (big ? 0 : 2)) : 0
  const lift = index ? Math.max(0, index.h - (big ? 9 : 6)) : 0
  const sign: Dot[] = big
    ? [...vline(5, 0, 3), ...vline(4, 4, h - 6), ...vline(3, h - 5, h - 1), [1, h - 9], [0, h - 8], [1, h - 8], [0, h - 7], [2, h - 7], ...vline(2, h - 6, h - 3)]
    : [...vline(3, 0, h - 5), ...vline(2, h - 4, h - 1), [0, h - 5], [1, h - 4], [1, h - 3]]
  const start = big ? 5 : 3
  const inner = big ? 8 : 5
  return { w: x + inner + b.w + (big ? 4 : 2), h: b.h + 2 + lift, mid: b.mid + 2 + lift, ...merge({ d: [...sign, ...hline(start, inner + b.w - 1, 0)].map(([a, y]): Dot => [a + x, y + lift]) }, shift(b, x + inner, 2 + lift), index ? shift(index, 0, 0) : { d: [] }) }
}

/** Whether large text can show a character. */
export const canDraw = (ch: string, sans: boolean) => ch === ' ' || ch === '⏨' || where(ch) !== undefined || large(ch, sans) !== undefined || hasGlyph(ch, 'big') || (ch.normalize('NFD').length > 1 && ch.normalize('NFD').split('').slice(1).every((m) => m in MARKS))
/** Width of a result in dots. */
export const boxWidth = (v: View, o: Omit<Opt, 'size'>) => layRow(v.row, { ...o, size: 'big' }).w + (v.label ? chars(v.label, { ...o, size: 'big' }).w : 0)

// ---------------------------------------------------------------- the screen

class Canvas {
  dots = new Uint8Array(WIZ_W * WIZ_H)
  set(x: number, y: number, v = 1) {
    if (x >= 0 && x < WIZ_W && y >= 0 && y < WIZ_H) this.dots[y * WIZ_W + x] = v
  }
  put(b: Pick<Box, 'd'>, x: number, y: number, v = 1, clip: [number, number, number, number] = [0, 0, WIZ_W, WIZ_H]) {
    for (const [a, c] of b.d) if (a + x >= clip[0] && c + y >= clip[1] && a + x < clip[2] && c + y < clip[3]) this.set(a + x, c + y, v)
  }
  fill(x0: number, y0: number, x1: number, y1: number, v: number) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.set(x, y, v)
  }
  invert(x0: number, y0: number, x1: number, y1: number) {
    for (let y = Math.max(0, y0); y < Math.min(WIZ_H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(WIZ_W, x1); x++) this.dots[y * WIZ_W + x] = this.dots[y * WIZ_W + x] ? 0 : 1
  }
  /** A mark at the edge, to show there is more: filled for results, hollow for input. */
  arrow(right: boolean, y: number, solid: boolean) {
    const x0 = right ? WIZ_W - 9 : 0
    this.fill(right ? x0 - 1 : 0, y - 5, right ? WIZ_W : 10, y + 6, 0)
    for (let i = 0; i < 8; i++) {
      const k = Math.ceil((7 - i) / 2)
      for (let j = -k; j <= k; j++) if (solid || i === 0 || Math.abs(j) === k) this.set(right ? x0 + 1 + i : 7 - i, y + j)
    }
  }
}

const SIGNS: Record<string, [number, string[]]> = {
  S: [1, ['#######', '##...##', '#.#####', '##...##', '#####.#', '##...##', '#######']],
  A: [10, ['#######', '###.###', '##.#.##', '#.###.#', '#.....#', '#.###.#', '#######']],
  M: [22, ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#']],
  STO: [70, ['.##.###..#.', '#....#..#.#', '.#...#..#.#', '..#..#..#.#', '..#..#..#.#', '##...#...#.', '...........']],
  Math: [23, ['...########', '...#.......', '...#.####.#', '#..#.#..###', '#.#..#..##.', '.##..#.##..', '.#...###...']],
  D: [41, ['#######', '#.....#', '#.##..#', '#.#.#.#', '#.##..#', '#.....#', '#######']],
  R: [41, ['#######', '#.##..#', '#.#.#.#', '#.##..#', '#.#.#.#', '#.....#', '#######']],
  G: [41, ['#######', '#..##.#', '#.#...#', '#.#.#.#', '#..##.#', '#.....#', '#######']],
  FIX: [66, ['###.#.#.#', '#...#.#.#', '#...#.#.#', '##..#..#.', '#...#.#.#', '#...#.#.#', '#...#.#.#']],
  SCI: [66, ['.##..##..#', '#...#..#.#', '#...#....#', '.#..#....#', '..#.#....#', '..#.#..#.#', '##...##..#']],
  E: [97, ['####', '#...', '#...', '###.', '#...', '#...', '####']],
  '𝑖': [104, ['..##', '..##', '....', '.##.', '..#.', '.#..', '.###']],
  '∠': [104, ['.....#', '....#.', '...#..', '..#...', '.#....', '#.....', '######']],
  '✓': [128, ['..###..', '.#####.', '####.##', '#.#.###', '##.####', '.#####.', '..###..']],
  '▼': [149, ['#######', '.#####.', '.#####.', '..###..', '..###..', '...#...', '.......']],
  '▲': [157, ['.......', '...#...', '..###..', '..###..', '.#####.', '.#####.', '#######']],
  '◀': [143, ['.....#', '...###', '.#####', '######', '.#####', '...###', '.....#']],
  '▶': [166, ['#.....', '###...', '#####.', '######', '#####.', '###...', '#.....']],
  Disp: [174, ['##..#..###.##.', '#.#....#...#.#', '#.#.#...#..##.', '#.#.#....#.#..', '##..#..###.#..', '..............', '..............']],
}

const TOP = 7
/** Large text starts this far from the edge. */
const LEFT = 2
/** Lines of large text are this far apart when a screen is filled with them, and in calculations. */
const MENU = 16
const PACKED = 14

/** A binary number is spread over two lines, in groups of four digits. */
const isBits = (r: Row) => r.length >= 16 && r.every((n) => typeof n === 'string') && /^[01 ]{16,}$/.test(rowOf(r))

class Painter {
  c = new Canvas()
  cursor: Frame['cursor']
  d: WizDisplay
  sans: boolean
  big: Opt
  small: Opt
  tiny: Opt
  constructor(d: WizDisplay) {
    this.d = d
    this.sans = d.model === 'fx-880BTG'
    const base = { comma: false, sans: this.sans }
    this.big = { ...base, size: 'big' }
    this.small = { ...base, size: 'small' }
    this.tiny = { ...base, size: 'tiny' }
  }
  /** Numbers use the chosen decimal mark and grouping. */
  num(o: Opt): Opt {
    return { ...o, comma: this.d.comma, separator: this.d.separator }
  }

  /** Large text, squeezed if it would not fit. */
  fit(s: string, room: number): Box {
    let b = chars(s, this.big)
    for (const pitch of [10, 9]) if (b.w > room + 1) b = chars(s, { ...this.big, pitch })
    if (b.w <= room + 1) return b
    b = chars(s, this.small)
    return { ...b, h: 16, mid: 7, d: b.d.map(([x, y]): Dot => [x, y + 3]) }
  }
  text(s: string, x: number, y: number, room = WIZ_W - x) {
    this.c.put(this.fit(s, room), x, y)
  }
  textRight(s: string, y: number, x1 = WIZ_W - 1) {
    const b = this.fit(s, x1)
    this.c.put(b, x1 - b.w, y)
  }

  /** A line that scrolls to keep the cursor in view; y0 is the top of a plain line. */
  line(b: Box, x0: number, y0: number, y1: number, opt: { pan?: number; solid?: boolean; shape?: string } = {}) {
    const { c } = this
    const right = WIZ_W
    const room = right - x0
    const over = b.w > room
    let x = x0
    let y = y0
    if (b.cur) {
      if (over) x = x0 - Math.max(0, Math.min(b.cur.x - room + 22, b.w - room + 6))
      if (over && b.cur.x + x < x0 + 11) x = Math.min(x0, x0 + 11 - b.cur.x)
      if (b.h > y1 - y0 + 1) y = y0 - Math.max(0, Math.min(b.cur.y - 2, b.h - (y1 - y0)))
    } else if (over) x = x0 - Math.min((opt.pan ?? 0) * PITCH.big, b.w - room + 1)
    c.put(b, x, y, 1, [x0, Math.min(y0, TOP), right, y1])
    if (over) {
      const row = Math.max(y0 + 6, Math.min(y1 - 6, y + b.mid))
      if (x < x0) c.arrow(false, row, !!opt.solid)
      if (b.w + x > right + 2) c.arrow(true, row, !!opt.solid)
    }
    if (b.cur) {
      const at = { x: b.cur.x + x, y: b.cur.y + y }
      const under = opt.shape === 'over'
      this.cursor = under ? { x: at.x, y: at.y + b.cur.h - 1, w: Math.min(10, b.cur.w ?? 10), h: 2 } : { x: at.x - (opt.shape === 'bar' || !opt.shape ? 0 : 1), y: at.y, w: opt.shape === 'full' ? 8 : 2, h: b.cur.h }
      if (opt.shape === 'insert') this.cursor = { x: at.x, y: at.y + Math.floor(b.cur.h / 2) - 3, w: 5, h: 7 }
    }
  }
  /** An expression from the left edge; raised parts keep clear of the status line. */
  input(b: Box, y: number, y1: number, shape?: string) {
    this.line(b, LEFT, y + (b.d.some((p) => p[1] === 0) ? 1 : 0), y1, { shape: shape ?? 'bar' })
  }
  /** A result at the right edge, with its top row at y. */
  result(r: Row, y: number, pan?: number, eng?: boolean, label?: string) {
    const o = this.num(this.big)
    let b = layRow(r, o)
    if (label) b = join([chars(label, this.big), b])
    const edge = WIZ_W - 1 - (eng ? 8 : 0)
    if (b.w <= edge + 1) this.c.put(b, edge - b.w, y)
    else this.line(b, 0, y, Math.min(WIZ_H, y + b.h), { pan: pan ?? 0, solid: true })
    if (eng) {
      const m = Math.min(WIZ_H - 6, y + b.h - 8)
      this.c.put({ d: [...art(['##...', '####.', '#####', '####.', '##...'], WIZ_W - 7, m - 6), ...art(['...##', '.####', '#####', '.####', '...##'], WIZ_W - 7, m)] }, 0, 0)
    }
  }
  height(r: Row) {
    return layRow(r, this.big).h
  }

  scrollBar(s: Scroll | undefined, page = 4) {
    if (!s || s.of <= s.show) return
    const show = Math.max(s.show, Math.min(page, s.of - 1))
    const [y0, y1] = [this.sans ? 9 : 9, 70]
    const h = Math.max(8, Math.round(((y1 - y0) * show) / s.of))
    const y = y0 + Math.round(((y1 - y0 - h) * Math.min(s.at, s.of - show)) / Math.max(1, s.of - show))
    for (const x of this.sans ? [190, 191] : [189, 190, 191]) this.c.put({ d: vline(x, y, y + h - 1) }, 0, 0)
  }
  /** Bar over a selected line. */
  bar(y: number, x0 = 0, x1 = 188, h = 15) {
    this.c.invert(x0, y, x1, y + h)
  }

  // ------------------------------------------------------------ screens

  calc(s: WizScreen & { k: 'calc' }) {
    const { c, big } = this
    let y = TOP
    if (s.head) {
      this.text(s.head, LEFT, y)
      y += PACKED
    }
    const pair = (expr: Row, res: View, top: number) => {
      const r = this.lineResult(res, top + PACKED)
      this.input(layRow(expr, big), top, WIZ_H)
      return r
    }
    if (!s.math) {
      // Only the calculations that leave room for the current one stay.
      const lines = (v: View) => (isBits(v.row) ? 2 : v.below ? 2 : 1) + 1
      let room = 4 - (s.head ? 1 : 0) - (s.result ? lines(s.result) : 1)
      const kept: NonNullable<typeof s.above> = []
      for (const a of [...(s.above ?? [])].reverse()) {
        room -= lines(a.result)
        if (room < 0) break
        kept.unshift(a)
      }
      for (const a of kept) y = pair(a.expr, a.result, y)
    }
    let b = layRow(s.expr, big, s.cursor)
    if (s.title) b = join([chars(s.title, big), b])
    // Input gives way to the result below it.
    const bottom = s.bar ? WIZ_H - 16 : WIZ_H
    if (!s.result) {
      if (s.foot && b.w < 160) this.lowerRight(s.foot)
      this.input(b, y, bottom, s.shape)
      if (s.bar) {
        const label = chars(`${s.bar.label}`, big)
        c.put(label, LEFT, WIZ_H - 16)
        const eq = LEFT + Math.max(22, label.w)
        c.put(chars('=', big), eq, WIZ_H - 16)
        const v = layRow(s.bar.value, s.bar.cursor ? big : this.num(big), s.bar.cursor)
        this.cursor = undefined
        this.line(v, eq + 11, WIZ_H - 16, WIZ_H)
        this.bar(WIZ_H - 15, 0, WIZ_W)
      }
      return
    }
    if (!s.math) {
      this.lineResult(s.result, y + PACKED, s.pan, s.eng)
      this.input(b, y, y + b.h)
      return
    }
    if (s.result.below) {
      this.input(b, y, bottom)
      const two = [s.result, s.result.below]
      c.fill(0, WIZ_H + 1 - 16 - PACKED, WIZ_W, WIZ_H, 0)
      two.forEach((v, i) => {
        const at = WIZ_H + 1 - 16 - (1 - i) * PACKED
        if (v.label) this.text(v.label, LEFT, at)
        this.result(v.row, at)
      })
      return
    }
    this.input(b, y, bottom)
    const h = this.height(s.result.row)
    const top = WIZ_H + 1 - h
    const w = Math.min(WIZ_W, layRow(s.result.row, this.num(big)).w + (s.eng ? 10 : 3) + (s.result.label ? chars(s.result.label, big).w : 0))
    if (y + b.h > top + 2) c.fill(WIZ_W - w, top, WIZ_W, WIZ_H, 0)
    this.result(s.result.row, top, s.pan, s.eng, s.result.label)
  }
  /** A result in one-line format; returns where the next line starts. */
  lineResult(v: View, y: number, pan?: number, eng?: boolean): number {
    if (isBits(v.row)) {
      const bits = rowOf(v.row).replace(/ /g, '')
      for (let i = 0; i < bits.length; i += 16) {
        let x = 6
        for (let k = 0; k < 16; k++) {
          this.c.put(chars(bits[i + k], this.big), x, y)
          x += k % 4 === 3 ? 17 : 10
        }
        y += PACKED
      }
      return y
    }
    const one = (r: Row, label: string | undefined, solo: boolean) => {
      if (label) this.text(label, LEFT, y)
      this.result(r, y, solo ? pan : undefined, solo && eng)
      y += PACKED
    }
    one(v.row, v.label, true)
    if (v.below) one(v.below.row, v.below.label, false)
    return y
  }
  lowerRight(lines: string[]) {
    lines.forEach((l, i) => this.textRight(l, WIZ_H - 15 - (lines.length - 1 - i) * PACKED))
  }

  list(s: WizScreen & { k: 'list' }) {
    if (s.small) return this.smallList(s)
    const { c } = this
    const lines = s.title.length + (s.pairs?.length ?? 0)
    let y = 8
    const step = lines + s.rows.length > 4 || (s.foot?.length ?? 0) + lines + s.rows.length > 4 ? PACKED : MENU
    for (const t of s.title) {
      this.text(t, LEFT, y)
      y += step
    }
    for (const p of s.pairs ?? []) {
      this.text(p.label, LEFT, y)
      this.result(p.value, y)
      y += step
    }
    if (s.bottom) y = Math.max(y, WIZ_H + 1 - step * s.rows.length)
    const cols = Math.max(1, ...s.rows.map((r) => r.length))
    const wide = (this.sans ? 188 : 187) / cols
    // Cells line up, so all of them use the same lettering.
    const lead = (cell: ListCell) => (cell.key ? `${cell.key}:` : '') + (cell.radio === undefined ? '' : ' ') + (cell.icon ? ' ' : '') + cell.text
    const room = (cell: ListCell) => wide - (cell.more ? 9 : 0) - LEFT
    const pitch = [11, 10, 9, 0].find((p) => s.rows.every((r) => r.every((cell) => (p ? chars(lead(cell), { ...this.big, pitch: p }).w : 0) <= room(cell) + 1)))!
    for (const r of s.rows) {
      r.forEach((cell, j) => {
        if (!cell.text && !cell.key) return
        const x = LEFT + Math.round(j * (cols === 2 ? 96 : wide))
        const text = lead(cell)
        const b = pitch ? chars(text, { ...this.big, pitch }) : this.lowered(chars(text, this.small))
        c.put(b, x, y, cell.off ? 2 : 1, [x, 0, x + room(cell) + 1, WIZ_H])
        if (cell.radio !== undefined) c.put({ d: cell.radio ? RADIO_ON : RADIO_OFF }, x, y + 2)
        if (cell.icon) c.put({ d: ICON[cell.icon] }, x, y + 2)
        if (cell.more) c.put({ d: MORE }, x + Math.floor(wide) - 11, y + 3, 2)
        if (cell.on) this.bar(y, x - LEFT, x - LEFT + Math.floor(wide))
      })
      y += step
    }
    if (s.foot) this.lowerRight(s.foot)
    this.scrollBar(s.scroll)
  }
  lowered(b: Box): Box {
    return { ...b, h: 16, mid: 7, d: b.d.map(([x, y]): Dot => [x, y + 3]) }
  }
  smallList(s: WizScreen & { k: 'list' }) {
    const cols = Math.max(1, ...s.rows.map((r) => r.length))
    let y = 9
    for (const t of s.title) {
      this.c.put(chars(t, this.small), 2, y)
      y += 12
    }
    const step = Math.min(13, Math.floor((WIZ_H - y) / Math.max(1, s.rows.length)))
    const wide = Math.floor(188 / cols)
    for (const r of s.rows) {
      r.forEach((cell, j) => {
        const x = j * wide + 2
        this.c.put(chars((cell.key ? `${cell.key}:` : '') + cell.text, this.small), x, y, cell.off ? 2 : 1, [x, 0, x + wide - 3, WIZ_H])
        if (cell.on) this.bar(y - 1, x - 2, x + wide - 8, 11)
      })
      y += step
    }
    this.scrollBar(s.scroll)
  }

  icons(s: WizScreen & { k: 'icons' }) {
    const { c } = this
    const rows = Math.ceil(s.icons.length / s.cols)
    if (this.sans) {
      const [w, h] = [62, 32]
      s.icons.forEach((it, i) => {
        const x = (i % s.cols) * 63
        const y = 7 + Math.floor(i / s.cols) * h
        const pic = appIcon(it.app, this.big)
        c.put(pic, x + Math.floor((w - pic.w) / 2), y + 2)
        const t = narrow(it.name, w)
        // The longest names reach a little into the gaps beside them.
        const at = Math.max(1, Math.min(x + Math.floor((w + 1 - t.w) / 2), 189 - t.w))
        c.put(t, at, y + 20)
        if (i === s.cur) {
          const [l, r] = [Math.min(x, at - 1), Math.max(x + w, at + t.w)]
          c.invert(l, y, r, y + h)
          for (const [a, b] of [[l, y], [r - 1, y], [l, y + h - 1], [r - 1, y + h - 1]]) c.set(a, b, 0)
        }
      })
      this.scrollBar(s.scroll)
      return
    }
    const show = Math.min(2, rows)
    const first = Math.max(0, Math.min(rows - show, Math.floor(s.cur / s.cols) - 0))
    const from = rows > show ? Math.min(first, rows - show) : 0
    if (from > 0) c.put({ d: art(SIGNS['▲'][1], SIGNS['▲'][0], 0) }, 0, 0)
    if (from + show < rows) c.put({ d: art(SIGNS['▼'][1], SIGNS['▼'][0], 0) }, 0, 0)
    s.icons.slice(from * s.cols, (from + show) * s.cols).forEach((it, k) => {
      const x = (k % s.cols) * 48
      const y = 9 + Math.floor(k / s.cols) * 24
      const pic = appIcon(it.app, this.big)
      c.put(pic, x + Math.max(0, Math.floor((36 - pic.w) / 2)), y + 2)
      c.fill(x + 37, y + 11, x + 45, y + 22, 1)
      if (it.key) c.put(chars(it.key, this.small), x + 39, y + 12, 0)
      c.put({ d: [...hline(x, x + 45, y + 21), ...vline(x + 45, y, y + 21)] }, 0, 0)
      if (from * s.cols + k === s.cur) {
        c.invert(x, y, x + 45, y + 21)
        c.fill(x + 37, y + 11, x + 45, y + 21, 1)
        if (it.key) c.put(chars(it.key, this.small), x + 39, y + 12, 0)
      }
    })
    if (s.foot) this.text(s.foot, LEFT, WIZ_H - 15)
  }

  form(s: WizScreen & { k: 'form' }) {
    const { c, big } = this
    const all = s.title.length + s.fields.length + (s.button ? 1 : 0)
    const step = all > 4 ? PACKED : MENU
    let y = 8
    for (const t of s.title) {
      this.text(t, LEFT, y)
      y += step
    }
    const dent = s.indent ? PITCH.big : 0
    const label = Math.max(s.pad * PITCH.big, ...s.fields.map((f) => chars(f.label, big).w)) + dent
    const squeeze = Math.min(label, 132)
    for (const f of s.fields) {
      c.put(this.fit(f.label, squeeze - dent), LEFT + dent, y)
      const sep = chars(f.sep ?? ':', big)
      c.put(sep, LEFT + squeeze, y)
      const typing = f.on && s.cursor
      const x0 = LEFT + squeeze + sep.w
      const v = layRow(f.value, typing ? big : this.num(big), typing ? s.cursor : undefined)
      if (typing || v.w <= WIZ_W - x0 - (f.more ? 10 : 4)) this.line(v, x0, y, y + 16)
      else {
        const t = this.lowered(layRow(f.value, this.num(this.small)))
        c.put(t, x0, y, 1, [x0, 0, 187 - (f.more ? 9 : 0), WIZ_H])
      }
      if (f.more) c.put({ d: MORE }, 179, y + 3, 2)
      if (f.on) this.bar(y)
      y += step
    }
    if (s.button) {
      c.put({ d: s.button.off ? NO_GO : GO }, LEFT, y + 2, s.button.off ? 2 : 1)
      c.put(this.fit(s.button.text, 174), LEFT + 11, y, s.button.off ? 2 : 1)
      if (s.button.on) this.bar(y)
    }
    this.scrollBar(s.scroll)
  }

  values(s: WizScreen & { k: 'values' }) {
    const { c } = this
    const num = this.num(this.small)
    if (s.cols > 1) {
      const wide = Math.floor(188 / s.cols)
      const n = Math.ceil(s.rows.length / s.cols)
      const step = Math.min(13, Math.floor(63 / n))
      s.rows.forEach((r, i) => {
        const x = (i % s.cols) * wide + 2
        const y = 9 + Math.floor(i / s.cols) * step
        const b = join([chars(`${r.label}=`, this.small), layRow(r.value, num)])
        c.put(b, x, y, 1, [x, 0, x + wide - (r.lock ? 14 : 6), WIZ_H])
        if (r.lock) c.put({ d: art(['.###.', '#...#', '#...#', '#####', '#####', '#####', '#####']) }, x + wide - 13, y + 1)
        if (r.on) this.bar(y - 1, x - 2, x + wide - 8, 11)
      })
      this.scrollBar(s.scroll)
      return
    }
    let y = 8
    if (s.spread) {
      c.put(chars(s.title ?? '', this.small), LEFT, y)
      for (const r of s.rows) {
        y += 12
        c.put(chars(`${r.label}=`, this.small), LEFT, y)
        const b = layRow(r.value, num)
        c.put(b, WIZ_W - 3 - b.w, y)
      }
      return
    }
    let [x, eq] = [37, 79]
    if (s.title) {
      c.put(chars(s.title, this.small), x, y)
      y += 10
      x = 67
      eq = 0
    }
    for (const r of s.rows) {
      const label = chars(r.label, this.small)
      c.put(label, x, y)
      const at = eq ? Math.max(eq, x + label.w) : x + label.w
      c.put(join([chars('=', this.small), layRow(r.value, num)]), at, y, 1, [0, 0, 188, WIZ_H])
      y += 10
    }
    this.scrollBar(s.scroll, 6)
  }

  /** Input or value at the bottom of tables. */
  bottom(s: { value: Row; expr: Row; cursor?: Cursor }, x0 = LEFT) {
    if (s.cursor) return this.line(layRow(s.expr, this.big, s.cursor), x0, WIZ_H - 15, WIZ_H)
    if (!s.value.length) return
    const h = this.height(s.value)
    const formula = s.value[0] === '='
    const b = layRow(s.value, formula ? this.big : this.num(this.big))
    const y = WIZ_H + 1 - h
    if (h > 16) this.c.fill(WIZ_W - 3 - b.w, y, WIZ_W, WIZ_H, 0)
    if (b.w > WIZ_W - x0) this.line(b, x0, y, WIZ_H, { solid: true })
    else this.c.put(b, WIZ_W - 1 - b.w, y)
  }
  cell(t: string) {
    const [m, e] = (this.d.comma ? t.replace('.', ',') : t).split('ᴇ')
    const b = chars(m, this.tiny)
    if (e === undefined) return b
    // ×₁₀ and its exponent in the smallest digits.
    b.d.push(...art(['#.#', '.#.', '#.#'], b.w - 1, 3), ...art(['#.###', '#.#.#', '#.#.#', '#.#.#', '#.###'], b.w + 3, 2))
    b.w += 9
    for (const ch of e) {
      b.d.push(...glyphOf(ch, 'tiny').rows.flatMap((r, y) => bitsOf(r).map((x): Dot => [b.w + x, y - 1])))
      b.w += 4
    }
    return b
  }

  grid(s: WizScreen & { k: 'grid' }) {
    const { c } = this
    const label = (t: string, x1: number, y: number) => {
      const b = this.cell(t)
      c.put(b, Math.max(0, x1 - b.w), y)
    }
    if (s.style === 'sheet') {
      const [x0, w, y0, h] = [20, 42, 7, 10]
      c.fill(0, y0, WIZ_W, y0 + h, 1)
      s.cols.forEach((n, j) => {
        const g = chars(n, this.tiny)
        c.put(g, x0 + j * w + Math.floor((w - 5) / 2), y0 + 1, 0)
        if (j === s.cur.c) return
        c.put({ d: vline(x0 + j * w, y0, y0 + h - 1) }, 0, 0, 0)
      })
      s.rows.forEach((r, i) => {
        const y = y0 + h + i * h
        c.fill(0, y, x0, y + h, 1)
        const n = this.cell(r.label)
        c.put(n, x0 - 2 - n.w, y + 1, 0)
        c.put({ d: hline(0, x0 - 1, y) }, 0, 0, 0)
        c.put({ d: hline(x0, WIZ_W - 1, y + h - 1) }, 0, 0)
        r.cells.forEach((t, j) => {
          const x = x0 + j * w
          const b = this.cell(t)
          c.put(b, x + w - 3 - b.w, y + 1)
          if (i === s.cur.r && j === s.cur.c) c.invert(x + 1, y, x + w - 1, y + h - 1)
          c.put({ d: vline(x + w - 1, y, y + h - 1) }, 0, 0)
        })
      })
      // The current column and row stand out from the grey headings.
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < WIZ_W; x++) if (Math.floor((x - x0) / w) !== s.cur.c && c.dots[y * WIZ_W + x] === 1) c.set(x, y, 2)
      s.rows.forEach((_, i) => {
        if (i === s.cur.r) return
        for (let y = y0 + h + i * h; y < y0 + 2 * h + i * h; y++) for (let x = 0; x < x0; x++) if (c.dots[y * WIZ_W + x] === 1) c.set(x, y, 2)
      })
      if (s.foot) return this.text(s.foot, LEFT, WIZ_H - 15)
      return this.bottom(s)
    }
    const matrix = s.style === 'matrix'
    const narrow = !matrix && s.side && s.corner
    const w = narrow ? 36 : 42
    const x0 = matrix ? 20 : narrow ? 25 : 19
    const top = matrix ? 19 : 18
    const inBox = narrow ? 32 : 36
    if (matrix) {
      if (s.corner) c.put(chars(s.corner, this.tiny), 1, 8)
    } else {
      if (s.corner) c.put(chars(s.corner, this.tiny), 0, 8)
      const end = top + 40
      s.cols.forEach((h, j) => {
        const b = chars(h.replace(/[𝑥]/gu, 'x'), this.tiny)
        c.put(b, x0 + j * w + Math.max(1, Math.round((w - b.w) / 2)), 8)
      })
      for (let j = 0; j <= s.cols.length; j++) c.put({ d: vline(x0 + j * w, 8, end - 3) }, 0, 0)
    }
    s.rows.forEach((r, i) => {
      const y = top + i * 10
      if (!matrix) label(r.label.replace('○', '○'), x0 - 1, y)
      r.cells.forEach((t, j) => {
        const x = x0 + j * w
        const b = this.cell(t)
        c.put(b, x + w - 2 - b.w, y)
        if (i === s.cur.r && j === s.cur.c) this.bar(y - 1, x + w - 2 - inBox, x + w - 2, 9)
      })
    })
    if (matrix) {
      const end = top + s.rows.length * 10
      const right = x0 + s.cols.length * w + 1
      c.put({ d: [...vline(x0 - 3, top - 2, end - 1), ...vline(x0 - 2, top - 2, end - 1), ...hline(x0 - 1, x0, top - 2), ...hline(x0 - 1, x0, end - 1), ...vline(right, top - 2, end - 1), ...vline(right + 1, top - 2, end - 1), ...hline(right - 2, right - 1, top - 2), ...hline(right - 2, right - 1, end - 1)] }, 0, 0)
    }
    if (s.side) {
      const x = x0 + s.cols.length * w + 3
      s.side.forEach((t, i) => this.text(t, x, 8 + i * 16))
    }
    if (s.foot) this.text(s.foot, LEFT, WIZ_H - 15)
    else this.bottom(s)
  }

  coef(s: WizScreen & { k: 'coef' }) {
    const { c } = this
    const o = s.brace || s.title ? this.small : this.small
    let y = s.title ? 20 : s.under ? 24 : 10
    if (s.title) c.put(chars(s.title, this.small), 1, 8)
    const x0 = s.brace ? 10 : 9
    const per = Math.max(...s.rows.map((r) => r.cells.length))
    // Room for a coefficient; what follows it takes the rest.
    const tail = (t: string) => chars(t.replace(/^X$/, 'X'), o).w
    const widest = Math.max(...s.rows.map((r) => r.after.reduce((n, t) => n + tail(t) + 2, 0) + (r.before ? tail(r.before) : 0)))
    const signs = s.rows.some((r) => r.cells.some((g) => g.sign)) ? 7 : 0
    const room = Math.min(37, Math.floor((WIZ_W - x0 - 4 - widest) / per) - signs)
    const top = y
    s.rows.forEach((r, i) => {
      let x = x0
      if (r.before) {
        c.put(chars(r.before, o), x, y)
        x += tail(r.before)
      }
      r.cells.forEach((g: GridCell, j) => {
        const start = x
        if (signs) {
          if (g.sign && g.sign !== ' ') c.put(chars(g.sign, o), x + 1, y)
          x += j || g.sign ? signs : 0
        }
        const b = this.numCell(g.text)
        c.put(b, x + room - b.w, y)
        if (s.under) c.put({ d: hline(start, x + room - 1, y + 10) }, 0, 0)
        if (i === s.cur.r && j === s.cur.c) this.bar(y - 1, start, x + room, 11)
        x += room + 1
        c.put(chars(r.after[j], o), x, y)
        // Terms of all equations stay in line.
        x += Math.max(...s.rows.map((q) => tail(q.after[j] ?? ''))) + 1
      })
      y += 12
    })
    if (s.brace) {
      const [y0, y1] = [top - 1, y - 2]
      const m = Math.floor((y0 + y1) / 2)
      c.put({ d: [[5, y0], [4, y0 + 1], [5, y0 + 1], ...vline(3, y0 + 2, m - 1), ...vline(4, y0 + 1, m - 1), [2, m], [3, m], [1, m], ...vline(3, m + 1, y1 - 2), ...vline(4, m + 1, y1 - 1), [4, y1 - 1], [5, y1 - 1], [5, y1]] }, 0, 0)
    }
    this.bottom(s)
  }
  numCell(t: string) {
    return chars(this.d.comma ? t.replace('.', ',') : t, this.small)
  }

  solution(s: WizScreen & { k: 'solution' }) {
    if (s.text !== undefined) return this.textRight(s.text, WIZ_H - 15)
    let y = TOP
    for (const t of s.title) {
      this.text(t, LEFT, y)
      y += 15
    }
    if (s.label) this.text(s.label, LEFT, y)
    if (!s.result) return
    const h = this.height(s.result.row)
    this.result(s.result.row, WIZ_H + 1 - h, s.pan, s.eng, s.result.label)
  }

  words(s: WizScreen & { k: 'text' }) {
    if (s.small) return s.lines.forEach((l, i) => this.c.put(chars(l, this.small), s.right ? WIZ_W - 1 - l.length * 6 : 1, 9 + i * 12))
    s.lines.forEach((l, i) => (s.right ? this.textRight(l, WIZ_H - 15 - (s.lines.length - 1 - i) * 15) : this.text(l, LEFT, 8 + i * MENU)))
  }

  error(kind: string) {
    this.text(kind, LEFT, 8)
    if (!this.sans) {
      this.text('[AC]  :Cancel', LEFT, 40)
      this.text('[◀][▶]:Goto', LEFT, 56)
      return
    }
    for (let y = 0; y < 18; y++) {
      const k = Math.floor(y / 1.8) + 1
      for (let x = -k; x <= k; x++) this.c.set(96 + x, 27 + y, Math.abs(x) >= k - 1 || y === 0 || y === 17 ? 1 : 2)
    }
    this.c.put({ d: [...vline(96, 33, 39), ...vline(95, 33, 37), [96, 41], [95, 41]] }, 0, 0)
    this.text(this.d.lang === 'vi' ? 'Quay lại' : 'Back', LEFT, 56)
    this.bar(56)
  }

  elements(s: WizScreen & { k: 'elements' }) {
    const { c } = this
    const box = (col: number, row: number, on: boolean) => {
      const x = 1 + col * 6
      const y = row < 7 ? 10 + row * 6 : 56 + (row - 7) * 6
      c.put({ d: [...hline(x, x + 6, y), ...hline(x, x + 6, y + 6), ...vline(x, y, y + 6), ...vline(x + 6, y, y + 6)] }, 0, 0)
      if (on) c.fill(x, y, x + 7, y + 7, 1)
    }
    for (let z = 1; z <= 118; z++) box(...cellOf(z), z === s.z)
    for (const [t, y] of [['L', 41], ['A', 47], ['L', 57], ['A', 63]] as const) c.put({ d: art(t === 'L' ? ['#..', '#..', '#..', '###'] : ['.#.', '#.#', '###', '#.#'], y < 50 ? 15 : 15, y) }, 0, 0)
    for (const row of [5, 6]) {
      const y = 10 + row * 6
      c.put({ d: [...hline(13, 19, y), ...hline(13, 19, y + 6), ...vline(13, y, y + 6), ...vline(19, y, y + 6)] }, 0, 0)
    }
    const mid = (b: Box, y: number) => c.put(b, Math.max(112, 151 - Math.floor(b.w / 2)), y)
    mid(chars(String(s.z), this.big), 13)
    mid(chars(s.symbol, this.big), 30)
    mid(chars(this.d.comma ? s.weight.replace('.', ',') : s.weight, this.small), 48)
  }

  lines(s: WizScreen & { k: 'line' }) {
    const { c } = this
    const X = (v: number) => 93 + ((v - s.center) / s.scale) * 10
    s.items.forEach((p, i) => {
      const y = 12 + i * 9
      const [a, b] = [p.from === undefined ? -99 : X(p.from), p.to === undefined ? 999 : X(p.to)]
      const [x0, x1] = [Math.max(4, Math.round(a)), Math.min(186, Math.round(b))]
      if (x0 <= x1) for (const dy of p.on ? [-1, 0, 1] : [0]) c.put({ d: hline(x0, x1, y + dy) }, 0, 0)
      if (a < 4 && b > 4) c.put({ d: art(p.on ? ['....#', '..###', '#####', '#####', '#####', '..###', '....#'] : ['..#', '.#.', '#..', '.#.', '..#'], 1, y - (p.on ? 3 : 2)) }, 0, 0)
      if (b > 186 && a < 186) c.put({ d: art(p.on ? ['#....', '###..', '#####', '#####', '#####', '###..', '#....'] : ['#..', '.#.', '..#', '.#.', '#..'], 186, y - (p.on ? 3 : 2)) }, 0, 0)
      const end = (x: number, closed: boolean | undefined) => {
        if (x < 4 || x > 186) return
        const at = Math.round(x) - (p.on ? 3 : 2)
        const r = p.on ? ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'] : ['.###.', '#####', '#####', '#####', '.###.']
        const n = r.length
        c.fill(at, y - (n >> 1), at + n, y + (n >> 1) + 1, 0)
        c.put({ d: art(r, at, y - (n >> 1)) }, 0, 0)
        if (!closed) c.fill(at + 1 + (n > 5 ? 1 : 0), y - (n > 5 ? 1 : 1), at + n - 1 - (n > 5 ? 1 : 0), y + 2, 0)
      }
      if (p.from !== undefined) end(a, p.closedFrom)
      if (p.to !== undefined) end(b, p.closedTo)
    })
    const y = 39
    c.put({ d: [...hline(11, 180, y), ...art(['....##', '..####', '######', '######', '######', '..####', '....##'], 4, y - 3), ...art(['##....', '####..', '######', '######', '######', '####..', '##....'], 182, y - 3)] }, 0, 0)
    for (let i = -8; i <= 8; i++) c.put({ d: vline(93 + i * 10, y, y + (i % 8 ? 1 : 3)) }, 0, 0)
    s.labels.forEach((r, i) => {
      const b = layRow(r, this.num(this.tiny))
      const x = Math.max(0, Math.min(WIZ_W - b.w, 13 + i * 80 - Math.floor(b.w / 2)))
      c.put(b, x, 45)
    })
    c.put({ d: hline(0, WIZ_W - 1, 54) }, 0, 0)
    this.input(layRow(s.text, this.num(this.big)), 55, WIZ_H)
  }

  circle(s: WizScreen & { k: 'circle' }) {
    const { c } = this
    const clock = s.kind === 'Clock'
    const half = s.kind === 'Half Circle'
    const [cx, cy, r] = half ? [34, 46, 26] : [34, 40, 26]
    for (let i = 0; i < 720; i++) {
      const a = (i * Math.PI) / 360
      if (half && a > Math.PI + 0.01) break
      for (const k of clock ? [28, 29] : [r, r + 0.8]) c.set(Math.round(cx + k * Math.cos(a)), Math.round(cy - k * Math.sin(a)))
    }
    if (clock) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        for (const k of [24, 25]) c.set(Math.round(cx + k * Math.sin(a)), Math.round(cy - k * Math.cos(a)))
      }
      this.ray(cx, cy, 20, 90, false, 2)
      this.ray(cx, cy, 13, 90 - s.rays[0].deg, true)
    } else {
      for (let x = 2; x < 66; x++) if (x % 3) c.set(x, cy)
      if (!half) for (let y = 9; y < WIZ_H; y++) if (y % 3) c.set(cx, y)
      if (half) for (let y = 9; y < cy; y++) if (y % 3) c.set(cx, y)
      c.put({ d: [...art(['#..', '##.', '.##', '##.', '#..'], 65, cy - 2), ...art(['..#..', '.###.', '##.##'], cx - 2, half ? 14 : 8)] }, 0, 0)
      for (const ray of [...s.rays].sort((a, b) => Number(a.on) - Number(b.on))) {
        this.ray(cx, cy, 25, ray.deg, ray.on)
        if (!ray.on) continue
        const a = (ray.deg * Math.PI) / 180
        const t = chars(s.label, this.small)
        const [x, y] = [cx + 35 * Math.cos(a), cy - 32 * Math.sin(a)]
        const [lx, ly] = [Math.round(Math.max(0, Math.min(66, x - 5))), Math.round(Math.max(9, Math.min(60, y - 5)))]
        c.put(t, lx, ly)
      }
    }
    if (clock) {
      const x = 84
      c.put({ d: [...art(['....#....', '...###...', '..#####..', '.#######.', '#########'], 71, 9), ...art(['#########', '.#######.', '..#####..', '...###...', '....#....'], 71, 17)] }, 0, 0)
      this.text(s.time ?? '', x + 11 * (5 - (s.time ?? '').length), 8)
      s.rows.forEach((q, i) => {
        c.put(chars(q.label, this.big), x, 24 + i * 16)
        const v = layRow(q.value, this.num(this.big))
        c.put(v.w <= WIZ_W - x - 33 ? v : this.lowered(layRow(q.value, this.num(this.small))), x + 33, 24 + i * 16)
      })
      return
    }
    s.rows.forEach((q, i) => c.put(join([chars(q.label, this.small), layRow(q.value, this.num(this.small))]), 84, 12 + i * 13, 1, [84, 0, 187, WIZ_H]))
    if (s.foot) {
      const b = join([chars(s.foot.label, this.big), layRow(s.foot.value, this.num(this.big))])
      c.put(b.w <= 118 ? b : this.lowered(join([chars(s.foot.label, this.small), layRow(s.foot.value, this.num(this.small))])), 72, 55)
    }
    this.scrollBar(s.scroll, 1)
  }
  ray(cx: number, cy: number, len: number, deg: number, bold: boolean, thick = 1) {
    const a = (deg * Math.PI) / 180
    for (let i = 0; i <= len * 2; i++) {
      const [x, y] = [cx + (i / 2) * Math.cos(a), cy - (i / 2) * Math.sin(a)]
      const n = bold ? 2 : thick - 1
      for (let p = 0; p <= n; p++) for (let q = 0; q <= n; q++) this.c.set(Math.round(x) + p - (n >> 1), Math.round(y) + q - (n >> 1))
    }
  }

  qr(s: WizScreen & { k: 'qr' }) {
    const n = s.bits.length
    const k = Math.max(1, Math.floor(63 / n))
    const y0 = 8 + Math.floor((63 - n * k) / 2)
    s.bits.forEach((r, y) => [...r].forEach((b, x) => b === '1' || b === '#' ? this.c.fill(3 + x * k, y0 + y * k, 3 + (x + 1) * k, y0 + (y + 1) * k, 1) : undefined))
    const x = n * k + 10
    const lines = s.lines ?? []
    lines.forEach((l, i) => this.c.put(chars(l, this.small), x, 10 + i * 12))
    if (s.pages > 1) this.c.put(chars(`${s.page}/${s.pages}`, this.big), x, 50)
  }

  contrast(level: number) {
    const { c } = this
    const vi = this.d.lang === 'vi'
    const [light, dark] = vi ? ['Nhạt', 'Đậm'] : ['Light', 'Dark']
    if (this.sans) {
      c.put({ d: [...hline(4, 187, 14), ...hline(4, 187, 32), ...vline(4, 14, 32), ...vline(187, 14, 32)] }, 0, 0)
      c.fill(51, 15, 97, 32, 2)
      for (let y = 15; y < 32; y++) for (let x = 97; x < 142; x++) c.set(x, y, (x + y) % 2 ? 1 : 2)
      c.fill(142, 15, 187, 32, 1)
      const x = 6 + Math.round(((level - 1) * 176) / 8)
      c.put({ d: art(['...#...', '..###..', '.#####.', '#######'], x - 1, 34) }, 0, 0)
    } else this.text(vi ? 'Độ tương phản' : 'Contrast', 0, 8)
    this.text(light, 0, 40)
    this.textRight(dark, 40)
    this.text('[◀]', this.sans ? 0 : 11, 55)
    this.textRight('[▶]', 55, this.sans ? 191 : 180)
  }
}

/** Column and row of an element; rows 7 and 8 stand apart below. */
export function cellOf(z: number): [number, number] {
  if (z === 1) return [0, 0]
  if (z === 2) return [17, 0]
  if (z <= 10) return z <= 4 ? [z - 3, 1] : [z + 7, 1]
  if (z <= 18) return z <= 12 ? [z - 11, 2] : [z - 1, 2]
  if (z <= 36) return [z - 19, 3]
  if (z <= 54) return [z - 37, 4]
  if (z >= 57 && z <= 71) return [z - 54, 7]
  if (z >= 89 && z <= 103) return [z - 86, 8]
  if (z <= 86) return [z <= 56 ? z - 55 : z - 69, 5]
  return [z <= 88 ? z - 87 : z - 101, 6]
}

const MORE = art(['##.....', '####...', '#####..', '#######', '#######', '#####..', '####...', '##.....'])
const RADIO_OFF = art(['...###...', '.##...##.', '.#.....#.', '#.......#', '#.......#', '#.......#', '.#.....#.', '.##...##.', '...###...'])
const RADIO_ON = art(['...###...', '.##...##.', '.#.###.#.', '#.#####.#', '#.#####.#', '#.#####.#', '.#.###.#.', '.##...##.', '...###...'])
const GO = art(['...###...', '..#####..', '.##.####.', '###..####', '###...###', '###..####', '.##.####.', '..#####..', '...###...'])
const NO_GO = art(['...###...', '..#####..', '.#######.', '#########', '##.....##', '#########', '.#######.', '..#####..', '...###...'])
const ICON: Record<'dice' | 'coin' | 'line' | 'circle', Dot[]> = {
  dice: art(['.########', '.#......#', '.#.#..#.#', '.#......#', '.#......#', '.#.#..#.#', '.#......#', '.########']),
  coin: art(['...###...', '..#.#.#..', '.#.#...#.', '.#.#...#.', '.#.#...#.', '.#.#...#.', '..#.#.#..', '...###...']),
  line: art(['.........', '.........', '.##......', '#..######', '#..######', '.##......', '.........']),
  circle: art(['...###...', '.##.#.##.', '.#..#..#.', '#...#...#', '#########', '#...#...#', '.#..#..#.', '.##.#.##.', '...###...']),
}

/** Pictures for the main menu, drawn for this project. */
function appIcon(app: string, o: Opt): Box {
  const box = (w: number, d: Dot[]): Box => ({ w, h: 16, mid: 8, d })
  const t = (s: string, x: number, y: number, size: Size = 'small') => shift(chars(s, { ...o, size }), x, y).d
  switch (app) {
    case 'Calculate': return box(20, [...art(['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], 2, 2), ...art(['..##.', '.....', '#####', '.....', '..##.'], 12, 2), ...art(['..#..', '..#..', '#####', '..#..', '..#..'], 2, 10), ...hline(12, 16, 12)])
    case 'Complex': return box(24, [...hline(0, 23, 13), ...vline(5, 1, 15), ...Array.from({ length: 11 }, (_, i): Dot => [5 + i, 13 - i]), ...art(['##', '##'], 15, 2), ...t('𝑖', 18, 4)])
    case 'Base-N': return box(24, [...t('10', 0, 0), ...t('F', 16, 0), ...hline(0, 22, 10), ...t('2', 3, 12, 'tiny').map(([x, y]): Dot => [x, y - 1]), ...t('16', 11, 12, 'tiny').map(([x, y]): Dot => [x, y - 1])])
    case 'Matrix': return box(24, [...vline(2, 1, 15), ...vline(21, 1, 15), ...hline(2, 5, 1), ...hline(2, 5, 15), ...hline(18, 21, 1), ...hline(18, 21, 15), ...[4, 10].flatMap((y) => [6, 14].flatMap((x) => art(['###', '###', '###'], x, y)))])
    case 'Vector': return box(24, [...Array.from({ length: 12 }, (_, i): Dot[] => [[3 + i, 14 - i], [4 + i, 14 - i]]).flat(), ...hline(9, 15, 2), ...vline(15, 2, 8), ...vline(16, 2, 8), ...hline(4, 21, 14), ...art(['#..', '##.', '###', '##.', '#..'], 20, 12)])
    case 'Statistics': return box(24, [...hline(0, 23, 15), ...[[2, 9], [7, 4], [12, 1], [17, 7]].flatMap(([x, y]) => [...vline(x, y, 15), ...vline(x + 1, y, 15), ...vline(x + 2, y, 15)])])
    case 'Distribution': return box(26, [...hline(0, 25, 15), ...Array.from({ length: 26 }, (_, x): Dot[] => {
      const f = (z: number) => 14 - 13 * Math.exp(-(((z - 12.5) / 5) ** 2) / 1.4)
      return vline(x, Math.round(Math.min(f(x), f(x + 1))), Math.round(Math.max(f(x), f(x + 1))))
    }).flat(), ...vline(12, 3, 15)])
    case 'Table': return box(24, [...hline(1, 22, 1), ...hline(1, 22, 5), ...hline(1, 22, 10), ...hline(1, 22, 15), ...hline(1, 22, 2), ...vline(1, 1, 15), ...vline(11, 1, 15), ...vline(12, 1, 15), ...vline(22, 1, 15)])
    case 'Spreadsheet': return box(24, [...hline(1, 22, 1), ...hline(1, 22, 2), ...hline(1, 22, 3), ...hline(1, 22, 4), ...hline(1, 22, 8), ...hline(1, 22, 12), ...hline(1, 22, 15), ...[1, 2, 3, 4, 5, 6, 12, 17, 22].flatMap((x) => vline(x, 1, 15))])
    case 'Equation': return box(26, [...t('𝑥', 1, 2), ...t('=', 10, 2), ...t('?', 19, 2), ...hline(0, 25, 14)])
    case 'Inequality': return box(26, [...t('𝑥', 1, 2), ...t('≥', 10, 2), ...t('0', 19, 2), ...hline(0, 25, 14)])
    case 'Verify': return box(26, [...t('a', 0, 3), ...t('=', 8, 3), ...t('b', 16, 3), ...art(['......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'], 19, 10)])
    case 'Ratio': return box(26, [...t('a:b', 4, 0), ...hline(2, 23, 10), ...hline(2, 23, 13)])
    case 'Math Box': return box(24, [...hline(3, 20, 1), ...hline(3, 20, 15), ...vline(3, 1, 15), ...vline(20, 1, 15), ...[[6, 3], [15, 3], [11, 7], [6, 11], [15, 11]].flatMap(([x, y]) => art(['###', '###', '###'], x, y))])
    default: return EMPTY
  }
}

/** Draw what the calculator shows. */
export function renderWiz(d: WizDisplay): Frame {
  const p = new Painter(d)
  const { screen: s } = d
  switch (s.k) {
    case 'off': break
    case 'calc': p.calc(s); break
    case 'list': p.list(s); break
    case 'icons': p.icons(s); break
    case 'form': p.form(s); break
    case 'values': p.values(s); break
    case 'grid': p.grid(s); break
    case 'coef': p.coef(s); break
    case 'solution': p.solution(s); break
    case 'text': p.words(s); break
    case 'error': p.error(s.kind); break
    case 'elements': p.elements(s); break
    case 'line': p.lines(s); break
    case 'circle': p.circle(s); break
    case 'qr': p.qr(s); break
    case 'contrast': p.contrast(s.level); break
  }
  const right = new Set(['▼', '▲'])
  for (const i of d.indicators) {
    const sign = SIGNS[i]
    if (!sign) continue
    // The fx-580VN X has its signs further to the right.
    const x = sign[0] + (p.sans || right.has(i) || i === '◀' || i === '▶' || i === 'S' || i === 'A' || i === 'M' || i === 'Disp' ? 0 : 17)
    p.c.put({ d: art(sign[1], x, 0) }, 0, 0)
  }
  return { w: WIZ_W, h: WIZ_H, dots: p.c.dots, ...(p.cursor ? { cursor: p.cursor } : {}), indicators: d.indicators }
}
