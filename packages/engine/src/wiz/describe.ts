/** Screens of the newer models as text. */
import { cloneRow, rowAt, rowText, type Cursor } from '../editor.ts'
import { plainGlyphs, type ScreenText } from '../describe.ts'
import type { View } from '../format.ts'
import type { Row } from '../tokens.ts'
import type { ListCell, WizDisplay, WizScreen } from './types.ts'

/** Ordinary letters for the slanted ones and for the special glyphs. */
const plain = (s: string) => plainGlyphs(s).replace(/[𝑥𝑦𝑧𝑖𝑒]/gu, (c) => 'xyzie'[['𝑥', '𝑦', '𝑧', '𝑖', '𝑒'].indexOf(c)])
const withCursor = (row: Row, cur?: Cursor): Row => {
  if (!cur) return row
  const r = cloneRow(row)
  rowAt(r, cur.path).splice(cur.pos, 0, "'▌")
  return r
}
/** Put a space between groups of three digits in front of the decimal mark. */
export const spaced = (s: string) => s.replace(/(^|[^\d.])(\d{4,})/g, (_, a: string, n: string) => a + n.replace(/\B(?=(\d{3})+$)/g, ' '))

/** A number line drawn with characters: two for every mark on the axis. */
function lineArt(s: WizScreen & { k: 'line' }): string[] {
  const W = 32
  const col = (x: number) => Math.round(W / 2 + (2 * (x - s.center)) / s.scale)
  return s.items.map((p) => {
    const out = Array<string>(W + 1).fill(' ')
    const [a, b] = [p.from === undefined ? -1 : col(p.from), p.to === undefined ? W + 1 : col(p.to)]
    for (let i = Math.max(0, a); i <= Math.min(W, b); i++) out[i] = p.on ? '━' : '─'
    if (a < 0 && b > 0) out[0] = '◀'
    if (b > W && a < W) out[W] = '▶'
    if (a >= 0 && a <= W) out[a] = p.closedFrom ? '●' : '○'
    if (b >= 0 && b <= W) out[b] = p.closedTo ? '●' : '○'
    return `${'ABC'[p.row]} ${out.join('')}`
  })
}

export function describeWiz(d: WizDisplay): ScreenText {
  const { screen: s, indicators } = d
  const base = { indicators }
  const num = (r: Row) => {
    let t = rowText(r).replace(/⏨\^\(?(-?\d+)\)?/g, '×10^$1')
    if (d.separator) t = spaced(t)
    return d.comma ? t.replace(/,/g, ';').replace(/\./g, ',') : t
  }
  const view = (v: View) => plain(v.label ?? '') + num(v.row) + (v.below ? `\n${plain(v.below.label)}${num(v.below.row)}` : '')
  const input = (r: Row, c?: Cursor) => rowText(withCursor(r, c))
  const cell = (t: string) => (d.comma ? t.replace('.', ',') : t).replace('ᴇ', '×10^')
  switch (s.k) {
    case 'off': return { ...base, lines: ['(off)'] }
    case 'error': return { ...base, lines: d.model === 'fx-580VN X' ? [s.kind, '', '[AC]  :Cancel', '[◀][▶]:Goto'] : [s.kind, '', '[Back]'], error: s.kind }
    case 'text': return { ...base, lines: s.lines }
    case 'calc': {
      const lines: string[] = []
      if (s.head) lines.push(s.head)
      for (const a of s.above ?? []) lines.push(input(a.expr), ...view(a.result).split('\n'))
      lines.push(plain(s.title ?? '') + input(s.expr, s.cursor))
      if (s.foot) lines.push(...s.foot)
      if (s.bar) lines.push(`${plain(s.bar.label)}=${s.bar.cursor ? input(s.bar.value, s.bar.cursor) : num(s.bar.value)}`)
      if (!s.result) return { ...base, lines }
      const result = view(s.result)
      return { ...base, lines: [...lines, ...result.split('\n')], ...(s.cursor ? {} : { result: result.replace('\n', '; ') }) }
    }
    case 'list': {
      const one = (c: ListCell) => `${c.on ? '▶ ' : ''}${c.key ? `${c.key}:` : ''}${c.radio === undefined ? '' : c.radio ? '(•) ' : '( ) '}${plain(c.text)}${c.off ? ' (off)' : ''}${c.more ? ' >' : ''}`
      const lines = [...s.title, ...(s.pairs ?? []).map((p) => plain(p.label) + num(p.value)), ...s.rows.map((r) => r.map(one).filter((t) => t !== '').join('   ')), ...(s.foot ?? [])]
      return { ...base, lines, ...(s.title[0] === 'True' || s.title[0] === 'False' ? { result: s.title[0] } : {}) }
    }
    case 'icons': return { ...base, lines: [...Array.from({ length: Math.ceil(s.icons.length / s.cols) }, (_, i) => s.icons.slice(i * s.cols, (i + 1) * s.cols).map((c, j) => {
      const t = c.key ? `${c.key}:${c.name}` : c.name
      return i * s.cols + j === s.cur ? `[${t}]` : t
    }).join('  ')), ...(s.foot ? [s.foot] : [])] }
    case 'form': return { ...base, lines: [...s.title, ...s.fields.map((f) => `${f.on ? '▶ ' : '  '}${plain(f.label)}${f.sep ?? ':'}${f.on && s.cursor ? input(f.value, s.cursor) : num(f.value)}${f.more ? ' >' : ''}`), ...(s.button ? [`${s.button.on ? '▶ ' : '  '}[${s.button.text}]${s.button.off ? ' (off)' : ''}`] : [])] }
    case 'values': return { ...base, lines: [...(s.title ? [s.title] : []), ...Array.from({ length: Math.ceil(s.rows.length / s.cols) }, (_, i) => s.rows.slice(i * s.cols, (i + 1) * s.cols).map((r) => `${r.on ? '▶ ' : ''}${plain(r.label)}=${num(r.value)}`).join('   '))] }
    case 'grid': {
      const w = 9
      const lines: string[] = []
      if (s.cols.some(Boolean) || s.corner) lines.push(`${(s.corner ?? '').padEnd(5)}${s.cols.map((c) => plain(c).padStart(w)).join('')}${s.side ? `  ${s.side.join(' ')}` : ''}`)
      s.rows.forEach((r, i) => lines.push(`${(s.style === 'matrix' ? '' : r.label).padEnd(5)}${r.cells.map((c, j) => (i === s.cur.r && j === s.cur.c ? `[${cell(c)}]` : cell(c)).padStart(w)).join('')}`))
      lines.push(plain(s.foot ?? '') || (s.at ? `${s.at}: ` : '') + (s.cursor ? input(s.expr, s.cursor) : s.value[0] === '=' ? input(s.value) : num(s.value)))
      return { ...base, lines }
    }
    case 'coef': return { ...base, lines: [...(s.title ? [s.title] : []), ...s.rows.map((r, i) => (r.before ?? '') + r.cells.map((c, j) => {
      const t = cell(c.text)
      return `${c.sign ? ` ${c.sign} `.replace('   ', ' ') : ''}${i === s.cur.r && j === s.cur.c ? `[${t}]` : t}${r.after[j]}`
    }).join('')), s.cursor ? input(s.expr, s.cursor) : num(s.value)] }
    case 'solution': {
      if (s.text) return { ...base, lines: [s.text], result: s.text }
      const v = view(s.result!)
      return { ...base, lines: [...s.title, s.label + v], result: s.label + v }
    }
    case 'elements': return { ...base, lines: [String(s.z), s.symbol, s.weight] }
    case 'line': {
      const [lo, mid, hi] = s.labels.map(num)
      return { ...base, lines: [...lineArt(s), `  ${lo.padEnd(12)}${mid.padStart(4).padEnd(8)}${hi.padStart(13)}`, input(s.text)] }
    }
    case 'circle': return { ...base, lines: [`${s.kind}${s.kind === 'Clock' ? '' : ` ${s.rays.map((r) => (r.on ? '[/]' : '/')).join(' ')}`}`, ...(s.time ? [s.time] : []), ...s.rows.map((r) => r.label + num(r.value)), ...(s.foot ? [s.foot.label + num(s.foot.value)] : [])] }
    case 'qr': return { ...base, lines: [...(s.lines ?? []), '[QR code]', ...s.text.split('\n'), ...(s.pages > 1 ? [`${s.page}/${s.pages}`] : [])] }
    case 'contrast': return { ...base, lines: ['■'.repeat(s.level) + '□'.repeat(9 - s.level), 'Light [◀]   [▶] Dark'] }
  }
}
