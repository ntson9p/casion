/** The screen as text, for tests, screen readers and AI agents. */
import { cloneRow, rowAt, rowText, type Cursor } from './editor.ts'
import type { Display } from './machine.ts'
import type { Row } from './tokens.ts'
import type { View } from './format.ts'

export interface ScreenText {
  /** Status indicators that are lit, such as D (degrees), Math, M, STAT. */
  indicators: string[]
  /** What is on the screen, line by line. ▌ marks the cursor. */
  lines: string[]
  /** The result, when one is showing. */
  result?: string
  error?: string
}

/** Private-use glyph codes back to ordinary characters. */
export function plainGlyphs(s: string): string {
  let out = ''
  for (const ch of s) {
    const c = ch.codePointAt(0)!
    if (c === 0xe001) out += 'x̄'
    else if (c === 0xe002) out += 'ȳ'
    else if (c === 0xe003) out += 'x̂'
    else if (c === 0xe004) out += 'ŷ'
    else if (c >= 0xe100 && c < 0xe300) out += String.fromCharCode(c - 0xe100)
    else if (c >= 0xe300 && c < 0xe700) out += { '-': '⁻', '1': '¹', '2': '²', '3': '³', '4': '⁴', r: 'ʳ', g: 'ᵍ', x: 'ˣ' }[String.fromCharCode(c - 0xe300)] ?? String.fromCharCode(c - 0xe300)
    else out += ch
  }
  return out
}

function withCursor(row: Row, cur?: Cursor): Row {
  if (!cur) return row
  const r = cloneRow(row)
  rowAt(r, cur.path).splice(cur.pos, 0, "'▌")
  return r
}
export function viewText(v: View, comma = false): string {
  const t = (r: Row) => {
    const s = rowText(r).replace(/×₁₀\^\(?(-?\d+)\)?/g, '×10^$1')
    return comma ? s.replace(/,/g, ';').replace(/\./g, ',') : s
  }
  const first = (v.label ?? '') + t(v.row)
  return v.below ? `${first}\n${v.below.label}${t(v.below.row)}` : first
}

export function describe(d: Display): ScreenText {
  const { screen: s, indicators } = d
  const base = { indicators }
  switch (s.k) {
    case 'off': return { ...base, lines: ['(off)'] }
    case 'menu': return { ...base, lines: [...s.lines.map(plainGlyphs), ...(s.entry !== undefined ? [`[${s.entry.padEnd(2, '_')}]`] : [])] }
    case 'error': return { ...base, lines: [s.kind, '', '[AC]  :Cancel', '[◀][▶]:Goto'], error: s.kind }
    case 'lines': return { ...base, lines: s.lines.map((l) => (l.label ?? '') + viewText({ kind: 'text', row: l.row }, d.comma)) }
    case 'grid': {
      const w = 8
      const lines: string[] = []
      if (s.cols.some(Boolean) || s.corner) lines.push(`${(s.corner ?? '').padEnd(4)}${s.cols.map((c) => c.padStart(w)).join('')}${s.side ? `  ${s.side}` : ''}`)
      s.rows.forEach((r, i) => lines.push(`${(s.numbered ? r.label : '').padEnd(4)}${r.cells.map((c, j) => (i === s.cur.r && j === s.cur.c ? `[${c}]` : c).padStart(w)).join('')}`))
      if (s.note) lines.push(plainGlyphs(s.note))
      lines.push(s.cursor ? rowText(withCursor(s.expr, s.cursor)) : viewText({ kind: 'text', row: s.value }, d.comma))
      return { ...base, lines }
    }
    case 'calc': {
      const lines = [plainGlyphs(s.title ?? '') + rowText(withCursor(s.expr, s.cursor))]
      if (s.base) lines.push(s.base)
      if (!s.result) return { ...base, lines }
      const result = viewText(s.result, d.comma)
      return { ...base, lines: [...lines, ...result.split('\n')], ...(s.cursor ? {} : { result: result.replace('\n', '; ') }) }
    }
  }
}
