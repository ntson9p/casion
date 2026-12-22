/** The input line: a tree of tokens and textbook templates, with a cursor. */
import { TOK, TPL, tok, type Node, type Row, type Tpl, type TplKind } from './tokens.ts'
import type { ErrorPos } from './errors.ts'

export interface Cursor {
  /** Which (node, slot) to enter at each level. */
  path: [number, number][]
  pos: number
}

const MAX_DEPTH = 12
/** Vertical moves inside a template: slot -> slot. */
const UP: Partial<Record<TplKind, Record<number, number>>> = {
  frac: { 1: 0 }, mixed: { 0: 1, 2: 1 }, root: { 1: 0 }, logb: { 0: 1 }, int: { 0: 2, 1: 2 }, sum: { 0: 2, 1: 2 }, prod: { 0: 2, 1: 2 }, ddx: { 1: 0 },
}
const DOWN: Partial<Record<TplKind, Record<number, number>>> = {
  frac: { 0: 1 }, mixed: { 0: 2, 1: 2 }, root: { 0: 1 }, logb: { 1: 0 }, int: { 0: 1, 2: 1 }, sum: { 0: 1, 2: 1 }, prod: { 0: 1, 2: 1 }, ddx: { 0: 1 },
}
/** The slot that takes over an existing operand. */
const MAIN: Partial<Record<TplKind, number>> = { root: 1, logb: 1 }
/** x², x³, x⁻¹ and powers cannot directly follow one another. */
const isPower = (n: Node | undefined) => n === '²' || n === '³' || n === 'inv' || n === '^(' || (typeof n === 'object' && n.t === 'pow')

export const isTpl = (n: Node | undefined): n is Tpl => typeof n === 'object'
export const cloneRow = (r: Row): Row => r.map((n) => (isTpl(n) ? { t: n.t, s: n.s.map(cloneRow) } : n))
export const size = (r: Row): number =>
  r.reduce<number>((s, n) => s + (isTpl(n) ? n.s.reduce((a, x) => a + size(x), { int: 8, ddx: 6, sum: 8, prod: 8 }[n.t as string] ?? 2) : 1), 0)
export const rowAt = (root: Row, path: [number, number][]): Row => path.reduce<Row>((r, [n, s]) => (r[n] as Tpl).s[s], root)

/** Index just before the operand that ends at `i`. */
function operandStart(r: Row, i: number): number {
  let j = i
  while (j > 0) {
    const n = r[j - 1]
    if (isTpl(n)) j--
    else if (n === ')') {
      let d = 0
      let k = j - 1
      for (; k >= 0; k--) {
        const m = r[k]
        if (m === ')') d++
        else if (typeof m === 'string' && (m === '(' || TOK[m].s.endsWith('('))) if (--d === 0) break
      }
      if (k < 0) return j
      j = k
    } else if (['dig', 'E', 'atom', 'post'].includes(TOK[n].c) && !TOK[n].s.endsWith('(')) j--
    else break
  }
  return j
}
/** Index just after the operand that starts at `i`. */
function operandEnd(r: Row, i: number): number {
  const n = r[i]
  if (n === undefined) return i
  let j = i + 1
  if (typeof n === 'string') {
    if (TOK[n].c === 'dig') while (typeof r[j] === 'string' && TOK[r[j] as string].c === 'dig') j++
    else if (TOK[n].s.endsWith('(')) {
      for (let d = 1; j < r.length && d > 0; j++) {
        const m = r[j]
        if (m === ')') d--
        else if (typeof m === 'string' && TOK[m].s.endsWith('(')) d++
      }
    } else if (TOK[n].c !== 'atom') return i
  }
  while (r[j] !== undefined && (isPower(r[j]) || r[j] === '!')) j++
  return j
}

export class Editor {
  root: Row = []
  cur: Cursor = { path: [], pos: 0 }
  /** Natural Display (templates) or Linear Display (plain tokens). */
  math: boolean
  /** Linear: overwrite mode. Natural: the next template swallows the operand to the right. */
  ins = false

  /** How long the line may be. */
  max: number

  constructor(math: boolean, max = 99) {
    this.math = math
    this.max = max
  }
  get used(): number {
    return size(this.root)
  }

  get row(): Row {
    return rowAt(this.root, this.cur.path)
  }
  get empty(): boolean {
    return this.root.length === 0
  }
  clear() {
    this.root = []
    this.cur = { path: [], pos: 0 }
    if (this.math) this.ins = false
  }
  load(root: Row, at: 'start' | 'end' = 'end') {
    this.root = cloneRow(root)
    this.cur = { path: [], pos: at === 'end' ? root.length : 0 }
  }
  goto(p: ErrorPos) {
    this.cur = { path: p.path.map(([a, b]) => [a, b]), pos: p.pos }
  }

  private put(n: Node, bytes: number): boolean {
    if (size(this.root) + bytes > this.max || this.cur.path.length > MAX_DEPTH) return false
    const over = !this.math && this.ins && this.cur.pos < this.row.length ? 1 : 0
    this.row.splice(this.cur.pos, over, n)
    return true
  }

  /** Insert a token; false when the input is full or the token is not allowed here. */
  token(id: string): boolean {
    if (isPower(id) && isPower(this.row[this.cur.pos - 1])) return false
    if (!this.put(id, 1)) return false
    this.cur.pos++
    if (this.math) this.ins = false
    return true
  }

  template(kind: TplKind): boolean {
    if (!this.math) return TPL[kind].linear !== '' && this.token(TPL[kind].linear)
    const r = this.row
    let { pos } = this.cur
    if (kind === 'pow' && isPower(r[pos - 1])) return false
    const slots: Row[] = Array.from({ length: TPL[kind].slots }, () => [])
    let start = 0
    if (this.ins) {
      const end = operandEnd(r, pos)
      slots[MAIN[kind] ?? 0] = r.splice(pos, end - pos)
    } else if (kind === 'frac') {
      const from = operandStart(r, pos)
      if (from < pos) {
        slots[0] = r.splice(from, pos - from)
        pos = from
        start = 1
      }
    }
    this.cur.pos = pos
    if (!this.put({ t: kind, s: slots }, size([{ t: kind, s: [[]] }]))) {
      r.splice(pos, 0, ...slots.flat())
      this.cur.pos = pos + slots.flat().length
      return false
    }
    this.cur.path.push([pos, start])
    this.cur.pos = this.ins ? 0 : slots[start].length
    this.ins = false
    return true
  }

  right(): boolean {
    const n = this.row[this.cur.pos]
    if (isTpl(n)) {
      this.cur.path.push([this.cur.pos, 0])
      this.cur.pos = 0
      return true
    }
    if (n !== undefined) {
      this.cur.pos++
      return true
    }
    const top = this.cur.path.at(-1)
    if (!top) return false
    const t = this.parentTpl()
    if (top[1] + 1 < t.s.length) {
      top[1]++
      this.cur.pos = 0
    } else {
      this.cur.path.pop()
      this.cur.pos = top[0] + 1
    }
    return true
  }
  left(): boolean {
    if (this.cur.pos > 0) {
      const n = this.row[this.cur.pos - 1]
      if (isTpl(n)) {
        this.cur.path.push([this.cur.pos - 1, n.s.length - 1])
        this.cur.pos = this.row.length
      } else this.cur.pos--
      return true
    }
    const top = this.cur.path.at(-1)
    if (!top) return false
    if (top[1] > 0) {
      top[1]--
      this.cur.pos = this.row.length
    } else {
      this.cur.path.pop()
      this.cur.pos = top[0]
    }
    return true
  }
  up = () => this.vertical(UP)
  down = () => this.vertical(DOWN)
  private vertical(map: typeof UP): boolean {
    for (let i = this.cur.path.length - 1; i >= 0; i--) {
      const path = this.cur.path.slice(0, i + 1)
      const [n, s] = path[i]
      const t = rowAt(this.root, path.slice(0, i))[n] as Tpl
      const to = map[t.t]?.[s]
      if (to !== undefined) {
        path[i] = [n, to]
        this.cur = { path, pos: 0 }
        this.cur.pos = this.row.length
        return true
      }
    }
    return false
  }
  /** Leave the innermost template, to the right or to the left of it. */
  jump(to: 'left' | 'right'): boolean {
    const top = this.cur.path.pop()
    if (!top) return false
    this.cur.pos = top[0] + (to === 'right' ? 1 : 0)
    return true
  }
  home() {
    this.cur = { path: [], pos: 0 }
  }
  end() {
    this.cur = { path: [], pos: this.root.length }
  }
  private parentTpl(): Tpl {
    const p = this.cur.path
    return rowAt(this.root, p.slice(0, -1))[p.at(-1)![0]] as Tpl
  }

  /** Delete left of the cursor. At the start of a template, remove it but keep its contents. */
  del() {
    const { pos, path } = this.cur
    if (!this.math && this.ins) {
      if (pos < this.row.length) this.row.splice(pos, 1)
      else if (pos > 0) this.row.splice(--this.cur.pos, 1)
      return
    }
    if (pos > 0) {
      const n = this.row[pos - 1]
      if (isTpl(n) && n.s.some((s) => s.length)) this.left()
      else this.row.splice(--this.cur.pos, 1)
      return
    }
    const top = path.at(-1)
    if (!top) {
      if (this.root.length && !isTpl(this.root[0])) this.root.shift()
      return
    }
    if (top[1] > 0 && this.parentTpl().s.some((s) => s.length)) {
      this.left()
      return
    }
    const inner = this.parentTpl().s.flat()
    path.pop()
    this.row.splice(top[0], 1, ...inner)
    this.cur.pos = top[0]
  }
}

const loose = (n: Node | undefined, set: string) => n === undefined || (typeof n === 'string' && (set.includes(n) || n === 'neg' || /^'[<≤▌x]|^[<>≤≥≠]$/.test(n) || (n.endsWith('(') && set.includes('('))))

/** Plain-text form of an expression or result. */
export function rowText(r: Row): string {
  const wrap = (x: Row) => {
    const s = rowText(x)
    return x.length > 1 && !x.every((n) => typeof n === 'string' && tok(n).c === 'dig') ? `(${s})` : s
  }
  let out = ''
  for (const [i, n] of r.entries()) {
    if (!isTpl(n)) {
      out += tok(n).t
      continue
    }
    const s = n.s
    if (n.t === 'frac') {
      // Written as a/b; brackets are needed only where the neighbours would bind to it differently.
      const text = `${wrap(s[0])}/${wrap(s[1])}`
      out += loose(r[i - 1], '+-*(,=:') && loose(r[i + 1], '+-*),=:') ? text : `(${text})`
    }
    else if (n.t === 'mixed') out += `${rowText(s[0])} ${wrap(s[1])}/${wrap(s[2])}`
    else if (n.t === 'sqrt') out += `√${wrap(s[0])}`
    else if (n.t === 'cbrt') out += `³√${wrap(s[0])}`
    else if (n.t === 'root') out += `root(${rowText(s[0])},${rowText(s[1])})`
    else if (n.t === 'pow') out += `^${wrap(s[0])}`
    else if (n.t === 'logb') out += `log(${rowText(s[0])},${rowText(s[1])})`
    else if (n.t === 'abs') out += `Abs(${rowText(s[0])})`
    else if (n.t === 'rec') out += `(${rowText(s[0])})`
    else if (n.t === 'exp') out += `e^${wrap(s[0])}`
    else if (n.t === 'exp10') out += `10^${wrap(s[0])}`
    else out += `${{ int: '∫', ddx: 'd/dx', sum: 'Σ', prod: 'Π' }[n.t]}(${s.map(rowText).join(',')})`
  }
  return out
}
