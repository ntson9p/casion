/** Draws the display onto 96×31 dots, laying expressions out as in a textbook. */
import { AXIS, LINE, glyphOf, type Size } from './font.ts'
import type { Cursor } from './editor.ts'
import type { Display, GridScreen, Screen } from './machine.ts'
import type { View } from './format.ts'
import { TOK, tok, type Row, type Tpl } from './tokens.ts'

export const LCD_W = 96
export const LCD_H = 31

export interface Frame {
  w: number
  h: number
  /** One byte per dot, row by row. */
  dots: Uint8Array
  /** Where the blinking cursor goes. */
  cursor?: { x: number; y: number; w: number; h: number }
  indicators: string[]
}

/** A laid-out piece: dots relative to its top-left corner, and the row its axis is on. */
interface Box {
  w: number
  h: number
  mid: number
  d: [number, number][]
  cur?: { x: number; y: number; h: number }
}
const EMPTY: Box = { w: 0, h: 0, mid: 0, d: [] }
const shift = (b: Box, x: number, y: number): Pick<Box, 'd' | 'cur'> => ({
  d: b.d.map(([a, c]) => [a + x, c + y]),
  ...(b.cur ? { cur: { ...b.cur, x: b.cur.x + x, y: b.cur.y + y } } : {}),
})

function chars(s: string, size: Size): Box {
  const out: Box = { w: 0, h: LINE[size], mid: AXIS[size], d: [] }
  for (const ch of s) {
    const c = ch.codePointAt(0)!
    let g = glyphOf(ch, size)
    let y = 0
    if (ch === '⏨') {
      // ×₁₀
      const t = [...glyphOf('×', 'med').rows.entries()].flatMap(([r, b]) => bitsAt(b, 4).map((x): [number, number] => [out.w + x, r + LINE[size] - 7]))
      out.d.push(...t)
      for (const [i, k] of ['1', '0'].entries()) {
        for (const [r, b] of glyphOf(k, 'tiny').rows.entries()) for (const x of bitsAt(b, 3)) out.d.push([out.w + 5 + i * 3 + x - (i ? 0 : 1), r + LINE[size] - 6])
      }
      out.w += 12
      continue
    }
    if (c >= 0xe100 && c < 0xe300) {
      g = glyphOf(String.fromCharCode(c - 0xe100), 'med')
      y = LINE[size] - 7
    } else if (c >= 0xe300 && c < 0xe700) {
      g = glyphOf(String.fromCharCode(c - 0xe300), 'med')
      y = size === 'big' ? -1 : -2
    }
    for (const [r, b] of g.rows.entries()) for (const x of bitsAt(b, g.w)) out.d.push([out.w + x, r + y])
    out.w += g.w + 1
  }
  // Raised characters may stick out at the top.
  const top = Math.min(0, ...out.d.map(([, y]) => y))
  if (top < 0) return { ...out, h: out.h - top, mid: out.mid - top, ...shift(out, 0, -top) }
  return out
}
function bitsAt(b: number, w: number): number[] {
  const r: number[] = []
  for (let i = 0; i < w; i++) if (b & (1 << i)) r.push(i)
  return r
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
const hline = (x0: number, x1: number, y: number): [number, number][] => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y])
const vline = (x: number, y0: number, y1: number): [number, number][] => Array.from({ length: y1 - y0 + 1 }, (_, i) => [x, y0 + i])

/** Brackets as tall as what they hold. */
function bracket(inner: Box, open: boolean, size: Size): Box {
  if (inner.h <= LINE[size] + 1) return chars(open ? '(' : ')', size)
  const h = inner.h - 1
  const x = (i: number) => (open ? 3 - i : i + 1)
  return { w: 6, h: inner.h, mid: inner.mid, d: [[x(0), 0], [x(1), 1], ...vline(x(2), 2, h - 3), [x(1), h - 2], [x(0), h - 1]] as [number, number][] }
}

interface Opt {
  size: Size
  comma: boolean
}
const down = (cur: Cursor | undefined, i: number, s: number): Cursor | undefined => {
  if (!cur || cur.path.length === 0) return undefined
  const [[a, b], ...rest] = cur.path
  return a === i && b === s ? { path: rest, pos: cur.pos } : undefined
}

function layRow(r: Row, o: Opt, cur?: Cursor, placeholder = false): Box {
  const here = cur && cur.path.length === 0 ? cur.pos : -1
  if (!r.length && placeholder) {
    const b = chars('□', o.size)
    return here >= 0 ? { ...b, cur: { x: 0, y: 0, h: LINE[o.size] - 1 } } : b
  }
  const parts: Box[] = []
  const at: number[] = []
  let x = 0
  const add = (b: Box) => {
    parts.push(b)
    x += b.w
  }
  /** Lay out nodes i..end, matching brackets as we go. */
  const run = (i: number, end: number) => {
    while (i < end) {
      at[i] = x
      const n = r[i]
      if (typeof n !== 'string') {
        add(template(n, o, i, cur, parts.at(-1)))
        i++
        continue
      }
      let s = tok(n).s
      if (o.comma) s = n === '.' ? ',' : n === ',' ? ';' : s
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
        if (name) add(chars(name, o.size))
        // Size the brackets by what is between them.
        const inner = join(r.slice(i + 1, j).map((m, k) => (typeof m === 'string' ? chars('0', o.size) : template(m, o, i + 1 + k, undefined, undefined))))
        add(bracket(inner, true, o.size))
        run(i + 1, j)
        if (j < end) {
          at[j] = x
          add(bracket(inner, false, o.size))
        }
        i = j + 1
        continue
      }
      add(chars(s, o.size))
      i++
    }
  }
  run(0, r.length)
  at[r.length] = x
  const out = parts.length ? join(parts) : { ...EMPTY, h: LINE[o.size], mid: AXIS[o.size] }
  if (here >= 0) out.cur = { x: at[here], y: out.mid - AXIS[o.size], h: LINE[o.size] - 1 }
  return out
}

function template(t: Tpl, o: Opt, i: number, cur: Cursor | undefined, prev: Box | undefined): Box {
  const med: Opt = { ...o, size: 'med' }
  const slot = (k: number, p: Opt) => layRow(t.s[k], p, down(cur, i, k), true)
  switch (t.t) {
    case 'frac': return fraction(slot(0, med), slot(1, med))
    case 'mixed': return join([slot(0, o), fraction(slot(1, med), slot(2, med))])
    case 'pow': return raise(slot(0, med), prev, o.size)
    case 'exp': return withPower(chars('𝑒', o.size), slot(0, med), o.size)
    case 'exp10': return withPower(chars('10', o.size), slot(0, med), o.size)
    case 'sqrt': return radical(slot(0, o))
    case 'cbrt': return radical(slot(0, o), chars('3', 'med'))
    case 'root': return radical(slot(1, o), slot(0, med))
    case 'abs': {
      const b = slot(0, o)
      const bar: Box = { w: 4, h: b.h, mid: b.mid, d: vline(1, 0, b.h - 2) }
      return join([bar, b, bar])
    }
    case 'rec': {
      const b = slot(0, o)
      const y = b.mid + (o.size === 'big' ? 0 : -1)
      const h = o.size === 'big' ? 5 : 4
      const paren = (x0: number, x1: number): Box => ({ w: 3, h: b.h, mid: b.mid, d: [[x0, y], ...vline(x1, y + 1, y + h - 2), [x0, y + h - 1]] })
      return join([paren(1, 0), b, paren(0, 1), { ...EMPTY, w: 1, h: b.h, mid: b.mid }])
    }
    case 'logb': {
      const base = slot(0, med)
      const arg = slot(1, o)
      const name = chars('log', o.size)
      const y = LINE[o.size] - 4
      const low: Box = { w: base.w, h: Math.max(1, y - name.mid + base.h) + name.mid, mid: name.mid, ...shift(base, 0, y) }
      return join([name, low, bracket(arg, true, o.size), arg, bracket(arg, false, o.size)])
    }
    case 'int': {
      const [f, a, b] = [slot(0, o), slot(1, med), slot(2, med)]
      const h = Math.max(f.h + 6, a.h + b.h + 1)
      const sign: Box = { w: 5, h, mid: b.h - 3 + f.mid, d: [[4, 1], [3, 0], ...vline(2, 1, h - 3), [1, h - 2], [0, h - 3]] }
      const lim: Box = { w: Math.max(a.w, b.w) + 1, h, mid: sign.mid, ...merge(shift(b, 1, 0), shift(a, 0, h - a.h)) }
      return join([sign, lim, f, chars('dx', o.size)])
    }
    case 'ddx': {
      const [f, a] = [slot(0, o), slot(1, med)]
      const body = join([fraction(chars('d', 'med'), chars('dx', 'med')), bracket(f, true, o.size), f, bracket(f, false, o.size)])
      const sub = join([chars('x=', 'med'), a])
      const bar: Box = { w: 3, h: body.h + 2, mid: body.mid, d: vline(1, 0, body.h) }
      const low: Box = { w: sub.w, h: body.h + 2 + Math.max(0, sub.h - 7), mid: body.mid, ...shift(sub, 0, body.h - 5) }
      return join([body, bar, low])
    }
    case 'sum': case 'prod': {
      const [f, a, b] = [slot(0, o), join([chars('x=', 'med'), slot(1, med)]), slot(2, med)]
      const g = chars(t.t === 'sum' ? 'Σ' : 'Π', 'big')
      const w = Math.max(a.w, b.w, g.w)
      const c = (z: Box) => Math.floor((w - z.w) / 2)
      const y1 = b.h
      const y2 = b.h + 10
      const sign: Box = { w, h: y2 + a.h, mid: y1 + 4, ...merge(shift(b, c(b), 0), shift(g, c(g), y1), shift(a, c(a), y2)) }
      return join([sign, bracket(f, true, o.size), f, bracket(f, false, o.size)])
    }
  }
}
const merge = (...p: Pick<Box, 'd' | 'cur'>[]): Pick<Box, 'd' | 'cur'> => {
  const cur = p.find((x) => x.cur)?.cur
  return { d: p.flatMap((x) => x.d), ...(cur ? { cur } : {}) }
}

function fraction(n: Box, d: Box): Box {
  const w = Math.max(n.w, d.w) + 1
  const bar = n.h
  return { w: w + 1, h: bar + 2 + d.h, mid: bar, ...merge(shift(n, 1 + Math.floor((w - n.w) / 2), 0), { d: hline(0, w - 1, bar) }, shift(d, 1 + Math.floor((w - d.w) / 2), bar + 2)) }
}
/** An exponent, placed against the top of what it follows. */
function raise(e: Box, prev: Box | undefined, size: Size): Box {
  const base = prev && prev.h > LINE[size] + 1 ? { up: prev.mid } : { up: AXIS[size] }
  // Bottom of the exponent sits four rows below the top of the base.
  const top = -(e.h - 1) + 4
  const mid = base.up - top
  return { w: e.w, h: Math.max(e.h, mid + 1), mid, ...shift(e, 0, 0) }
}
const withPower = (b: Box, e: Box, size: Size) => join([b, raise(e, b, size)])
function radical(b: Box, index?: Box): Box {
  const h = b.h + 2
  const x = index ? Math.max(0, index.w - 3) : 0
  const lift = index ? Math.max(0, index.h - Math.floor(h / 2)) : 0
  const sign: [number, number][] = [[x, h - 4], [x + 1, h - 3], [x + 2, h - 2], ...vline(x + 3, 0, h - 3), ...hline(x + 3, x + 4 + b.w, 0)]
  return { w: x + 6 + b.w, h: h + lift, mid: b.mid + 2 + lift, ...merge({ d: sign.map(([a, y]) => [a, y + lift]) }, shift(b, x + 5, 2 + lift), index ? shift(index, 0, 0) : { d: [] }) }
}

// ---------------------------------------------------------------- screens

class Canvas {
  dots = new Uint8Array(LCD_W * LCD_H)
  set(x: number, y: number, v = 1) {
    if (x >= 0 && x < LCD_W && y >= 0 && y < LCD_H) this.dots[y * LCD_W + x] = v
  }
  put(b: Pick<Box, 'd'>, x: number, y: number, clip: [number, number, number, number] = [0, 0, LCD_W, LCD_H]) {
    for (const [a, c] of b.d) if (a + x >= clip[0] && c + y >= clip[1] && a + x < clip[2] && c + y < clip[3]) this.set(a + x, c + y)
  }
  clear(x0: number, y0: number, x1: number, y1: number) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.set(x, y, 0)
  }
  invert(x0: number, y0: number, x1: number, y1: number) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (x >= 0 && x < LCD_W && y >= 0 && y < LCD_H) this.dots[y * LCD_W + x] ^= 1
  }
  /** ◂ or ▸ at the edge, to show there is more. */
  arrow(right: boolean, y: number) {
    this.clear(right ? LCD_W - 5 : 0, y - 4, right ? LCD_W : 5, y + 5)
    for (let i = 0; i < 4; i++) for (let k = -(3 - i); k <= 3 - i; k++) this.set(right ? LCD_W - 4 + i : 3 - i, y + k)
  }
}

/** A line that scrolls sideways (and up and down) to keep the cursor in view. */
function scrolled(c: Canvas, b: Box, y0: number, y1: number, pan?: number): Frame['cursor'] {
  const room = y1 - y0
  let x = 0
  let y = y0
  const over = b.w > LCD_W
  if (b.cur) {
    if (over) x = -Math.max(0, Math.min(b.cur.x - LCD_W + 8, b.w - LCD_W + 4))
    if (over && b.cur.x + x < 6) x = Math.min(0, 6 - b.cur.x)
    if (b.h - 1 > room) y = y0 - Math.max(0, Math.min(b.cur.y - 1, b.h - room))
  } else if (pan !== undefined && over) x = -Math.min(pan * 16, b.w - LCD_W)
  c.put(b, x, y, [0, y0, LCD_W, y1])
  if (over) {
    if (x < 0) c.arrow(false, Math.min(y1 - 5, y + b.mid))
    if (b.w + x > LCD_W + 1) c.arrow(true, Math.min(y1 - 5, y + b.mid))
  }
  return b.cur && { x: b.cur.x + x, y: b.cur.y + y, w: 1, h: b.cur.h }
}

const text = (s: string, size: Size) => chars(s, size)

function calcScreen(c: Canvas, s: Screen & { k: 'calc' }, comma: boolean): Frame['cursor'] {
  const o: Opt = { size: 'big', comma: false }
  const res: Opt = { size: 'big', comma }
  let cur: Frame['cursor']
  let resTop = LCD_H
  const right = (r: Row): Box => layRow(r, res)
  let result: Box | undefined
  if (s.result) {
    result = right(s.result.row)
    resTop = LCD_H - (result.h - 1)
    if (s.result.below) resTop = LCD_H - 20
  }
  const title = s.title ? join([text(s.title.replace(/[₁₂₃]/g, (d) => String.fromCharCode(0xe100 + '₁₂₃'.indexOf(d) + 49)), 'big')]) : undefined
  const isFn = s.note === 'fn'
  if (title && !isFn) {
    c.put(title.w > LCD_W ? text(s.title!, 'med') : title, 0, 0)
    if (s.expr.length || s.cursor) cur = scrolled(c, layRow(s.expr, o, s.cursor), LCD_H - 10, LCD_H)
  } else {
    let b = layRow(s.expr, o, s.cursor)
    if (title) b = join([title, b])
    cur = scrolled(c, b, 0, LCD_H, undefined)
  }
  if (s.result && result) {
    const wide = Math.min(LCD_W, result.w + 2)
    if (s.result.below || s.base) c.clear(0, LCD_H - 20, LCD_W, LCD_H)
    else c.clear(LCD_W - wide, Math.max(0, resTop - 1), LCD_W, LCD_H)
    if (s.base) c.put(text(s.base, 'big'), LCD_W - s.base.length * 6, LCD_H - 20)
    const line = (v: { row: Row; label?: string }, b: Box, y: number) => {
      if (v.label) c.put(text(v.label, 'big'), 0, y)
      const x = LCD_W - b.w
      if (x >= 0) c.put(b, x, y)
      else scrolled(c, b, y, Math.min(LCD_H, y + b.h), s.pan ?? 0)
    }
    if (s.result.below) {
      line(s.result, result, LCD_H - 20)
      line(s.result.below, right(s.result.below.row), LCD_H - 10)
    } else line({ row: s.result.row, label: (s.result as View).label }, result, resTop)
  }
  return cur
}

function gridScreen(c: Canvas, s: GridScreen, comma: boolean): Frame['cursor'] {
  const colW = s.style === 'bars' ? 24 : 26
  const x0 = s.numbered ? 5 : s.style === 'matrix' ? 4 : 5
  const top = 6
  const put = (t: string, x: number, y: number) => c.put(text(t, 'tiny'), x, y)
  if (s.corner) put(s.corner, 0, 0)
  s.cols.forEach((h, j) => {
    const w = h.length * 4 - 1
    put(h, x0 + 2 + j * (colW + 2) + Math.floor((colW - w) / 2), 0)
  })
  const bottom = top + s.rows.length * 6 - 1
  s.rows.forEach((r, i) => {
    const y = top + i * 6
    if (s.numbered) put(r.label.slice(-2), r.label.length > 1 ? -3 : 0, y)
    r.cells.forEach((t, j) => {
      const x = x0 + 2 + j * (colW + 2)
      const v = comma ? t.replace('.', ',') : t
      put(v, x + colW - v.length * 4, y)
      if (i === s.cur.r && j === s.cur.c) c.invert(x - 1, y - 1, x + colW, y + 6)
    })
  })
  const right = x0 + 2 + s.cols.length * (colW + 2)
  if (s.style === 'bars') {
    for (let j = 0; j <= s.cols.length; j++) c.put({ d: vline(x0 + j * (colW + 2) - (j ? 1 : 0), 0, bottom) }, 0, 0)
    if (s.side) c.put(text(s.side, 'med'), right + 2, 0)
  } else {
    c.put({ d: [...vline(x0 - 1, top - 1, bottom), ...hline(x0 - 1, x0, top - 1), ...hline(x0 - 1, x0, bottom), ...vline(right, top - 1, bottom), ...hline(right - 1, right, top - 1), ...hline(right - 1, right, bottom)] }, 0, 0)
  }
  if (s.note) c.put(text(s.note, 'med'), Math.max(0, LCD_W - [...s.note].length * 6), 14)
  if (s.cursor) {
    const b = layRow(s.expr, { size: 'med', comma: false }, s.cursor)
    c.clear(0, LCD_H - 7, LCD_W, LCD_H)
    return scrolled(c, b, LCD_H - 7, LCD_H)
  }
  const v = layRow(s.value, { size: 'med', comma })
  c.put(v, LCD_W - v.w, LCD_H - Math.max(6, v.h - 1))
  return undefined
}

/** Menu lines, with superscripts and subscripts mapped to the fonts. */
const menuText = (s: string) =>
  s.replace('⁻¹', '\uE32D\uE331').replace(/ₙ/g, String.fromCharCode(0xe100 + 110)).replace('ʳ', String.fromCharCode(0xe300 + 114)).replace('ᵍ', String.fromCharCode(0xe300 + 103))

export function renderLcd({ screen: s, indicators, comma }: Display): Frame {
  const c = new Canvas()
  let cursor: Frame['cursor']
  switch (s.k) {
    case 'off': break
    case 'calc': cursor = calcScreen(c, s, comma); break
    case 'grid': cursor = gridScreen(c, s, comma); break
    case 'menu':
      s.lines.forEach((l, i) => {
        const b = text(menuText(l), 'med')
        c.put(b, 0, i * 8 + (7 - b.h))
      })
      if (s.entry !== undefined) {
        const e = `[${s.entry.padEnd(2, '_')}]`
        c.put(text(e, 'big'), LCD_W - e.length * 6, LCD_H - 10)
      }
      break
    case 'error':
      ;[s.kind, '', '[AC]  :Cancel', '[◂][▸]:Goto'].forEach((l, i) => c.put(text(l, 'med'), 0, i * 8))
      break
    case 'lines': {
      let y = 0
      for (const l of s.lines) {
        const size: Size = s.small ? 'med' : 'big'
        const b = layRow(l.row, { size, comma: comma && !!l.label })
        if (l.label) c.put(text(l.label, size), 0, y)
        if (l.label) c.put(b, LCD_W - b.w, y)
        else {
          // The equation at the top gives way to the results below it.
          const extra = Math.max(0, b.h - 11)
          scrolled(c, { ...b, ...shift(b, 0, -Math.min(0, extra)) }, 0, LCD_H - (s.lines.length - 1) * 10, 0)
        }
        y = s.small ? y + 8 : LCD_H - (s.lines.length - 1 - s.lines.indexOf(l)) * 10
      }
    }
  }
  return { w: LCD_W, h: LCD_H, dots: c.dots, cursor, indicators }
}

/** The frame as text, two rows of dots per line, for tests and terminals. */
export function frameText(f: Frame): string {
  const at = (x: number, y: number) => (y < f.h ? f.dots[y * f.w + x] : 0) || (f.cursor && x === f.cursor.x && y >= f.cursor.y && y < f.cursor.y + f.cursor.h ? 1 : 0)
  const out: string[] = []
  for (let y = 0; y < f.h; y += 2) {
    let l = ''
    for (let x = 0; x < f.w; x++) l += [' ', '▀', '▄', '█'][(at(x, y) ? 1 : 0) + (at(x, y + 1) ? 2 : 0)]
    out.push(l.trimEnd())
  }
  return out.join('\n')
}
