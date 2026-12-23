/** Turns an input line into a syntax tree, following the priority table in the user's guide. */
import { CalcError, type ErrorPos } from './errors.ts'
import { cloneRow, isTpl, rowAt } from './editor.ts'
import { TOK, type Node, type Row, type VarName } from './tokens.ts'
import type { Real } from './real.ts'

export type Ast = { end: ErrorPos } & (
  | { n: 'num'; s: string; v?: Real }
  | { n: 'rec'; whole: string; fixed: string; period: string; v?: Real }
  | { n: 'base'; s: string; base?: string }
  | { n: 'atom'; id: string }
  | { n: 'neg'; a: Ast }
  | { n: 'post'; id: string; a: Ast }
  | { n: 'dms'; p: Ast[] }
  | { n: 'bin'; op: string; a: Ast; b: Ast }
  | { n: 'fn'; id: string; args: Ast[] }
)

export interface Stmt {
  ast: Ast
  /** Right-hand side when the statement is an equation. */
  rhs?: Ast
  /** "…,Y" after an equation names the variable to solve for. */
  solveFor?: VarName
  cfmt?: 'a+bi' | 'r∠θ'
  /** Relations and right-hand sides in Verify. */
  chain?: { rel: string; ast: Ast }[]
  /** The statement as displayed, with the brackets the calculator adds. */
  shown: Row
}

export interface ParseOptions {
  baseN?: boolean
  /** Verify: = ≠ > < ≥ ≤ between expressions. */
  verify?: boolean
  /** Spreadsheet: letters followed by a number are cells. */
  sheet?: boolean
}

const ARITY: Record<string, [number, number]> = {
  'log(': [1, 2], '∫(': [3, 4], 'd/dx(': [2, 3], 'Σ(': [3, 3], 'Π(': [3, 3],
  'Pol(': [2, 2], 'Rec(': [2, 2], 'GCD(': [2, 2], 'LCM(': [2, 2], 'RanInt#(': [2, 2], 'Angle(': [2, 2],
}
const CALCULUS = new Set(['∫(', 'd/dx(', 'Σ(', 'Π('])
/** Not allowed inside the function being integrated, differentiated or summed. */
const NOT_INSIDE = new Set([...CALCULUS, 'Pol(', 'Rec('])
const TPL_FN: Record<string, string> = { sqrt: '√(', cbrt: '³√(', abs: 'Abs(', exp: 'e^(', exp10: '10^(', int: '∫(', ddx: 'd/dx(', sum: 'Σ(', prod: 'Π(', logb: 'log(' }

class Parser {
  root: Row
  opt: ParseOptions
  path: [number, number][] = []
  row: Row
  i = 0
  inside = 0
  depth = 0
  inserts: { path: [number, number][]; from: number; to: number }[] = []

  constructor(root: Row, opt: ParseOptions) {
    this.root = root
    this.row = root
    this.opt = opt
  }

  pos(i = this.i): ErrorPos {
    return { path: this.path.map(([a, b]) => [a, b]), pos: i }
  }
  fail(i = this.i): never {
    throw new CalcError('Syntax ERROR', this.pos(i))
  }
  get cur(): Node | undefined {
    return this.row[this.i]
  }
  /** Step over the token if it is this one. */
  take(id: string): boolean {
    if (this.row[this.i] !== id) return false
    this.i++
    return true
  }
  cls(n: Node | undefined = this.cur): string {
    return n === undefined ? '' : isTpl(n) ? 'tpl' : TOK[n].c
  }

  /** Parse one slot of the template at the current position. */
  slot(k: number): Ast {
    const { row, i, path } = this
    const t = row[i]
    if (!isTpl(t)) this.fail()
    this.path = [...path, [i, k]]
    this.row = t.s[k]
    this.i = 0
    const a = this.expr()
    if (this.i < this.row.length) this.fail()
    Object.assign(this, { row, i, path })
    return a
  }

  expr(p = 13): Ast {
    if (++this.depth > 60) throw new CalcError('Stack ERROR', this.pos())
    try {
      return p === 7 ? this.implicit() : p === 6 ? this.converted() : this.infix(p)
    } finally {
      this.depth--
    }
  }

  private infix(p: number): Ast {
    if (p < 8) return this.expr(p)
    let a = this.infix(p - 1)
    for (;;) {
      const op = this.cur
      if (typeof op !== 'string' || TOK[op].c !== 'op' || TOK[op].p !== p) return a
      if (op === '÷R' && this.inside) this.fail()
      this.i++
      const from = this.i
      const b = this.infix(p - 1)
      if ((op === '/' || op === '÷R') && b.n === 'bin' && b.op === 'imp') this.inserts.push({ path: this.path, from, to: this.i })
      a = { n: 'bin', op, a, b, end: this.pos() }
    }
  }

  /** Multiplication with the sign left out. */
  private implicit(): Ast {
    let a = this.converted()
    for (;;) {
      const n = this.cur
      const c = this.cls()
      if (!(c === 'tpl' || c === 'fn' || c === '(' || c === 'atom' || c === 'pre' || n === '$') || (isTpl(n) && (n.t === 'pow' || n.t === 'rec'))) return a
      const from = this.i
      const b = this.converted()
      if (isTpl(n) && (n.t === 'frac' || n.t === 'mixed')) this.inserts.push({ path: this.path, from, to: this.i })
      a = { n: 'bin', op: 'imp', a, b, end: this.pos() }
    }
  }

  /** Unit conversions and regression estimates. */
  private converted(): Ast {
    let a = this.signed()
    while (this.cls() === 'low') {
      const id = this.cur as string
      this.i++
      a = { n: 'post', id, a, end: this.pos() }
    }
    return a
  }

  private signed(): Ast {
    const n = this.cur
    if (n === 'neg' || n === '-' || n === '+') {
      this.i++
      const a = this.signed()
      return n === '+' ? a : { n: 'neg', a, end: this.pos() }
    }
    if (this.cls() === 'base') {
      this.i++
      if (!this.opt.baseN || this.cls() !== 'dig') this.fail()
      return { n: 'base', s: this.digits(), base: (n as string).slice(5), end: this.pos() }
    }
    let a = this.powered()
    // Fractions typed on one line: a⌟b or a⌟b⌟c.
    if (this.cur === '⌟') {
      const parts = [a]
      while (this.take('⌟')) {
        if (parts.length === 3) this.fail(this.i - 1)
        const minus = this.take('neg')
        const b = this.powered()
        parts.push(minus ? { n: 'neg', a: b, end: b.end } : b)
      }
      a = parts.length === 3 ? { n: 'fn', id: 'mixed', args: parts, end: this.pos() } : { n: 'bin', op: 'frac', a: parts[0], b: parts[1], end: this.pos() }
    }
    return a
  }

  private powered(): Ast {
    let a = this.primary()
    for (;;) {
      const n = this.cur
      if (isTpl(n)) {
        if (n.t !== 'pow') return a
        const b = this.slot(0)
        this.i++
        a = { n: 'bin', op: 'pow', a, b, end: this.pos() }
      } else if (n === '^(' || n === 'ˣ√(') {
        this.i++
        const b = this.expr()
        this.close()
        a = { n: 'bin', op: n === '^(' ? 'pow' : 'root', a, b, end: this.pos() }
      } else if (n === 'dms') {
        a = this.sexagesimal(a)
      } else if (this.cls() === 'post') {
        this.i++
        a = { n: 'post', id: n as string, a, end: this.pos() }
      } else return a
    }
  }

  /** d°m°s° */
  private sexagesimal(first: Ast): Ast {
    const p = [first]
    this.i++
    while (p.length < 3 && this.cls() === 'dig') {
      p.push(this.number())
      if (this.cur !== 'dms') this.fail()
      this.i++
    }
    return { n: 'dms', p, end: this.pos() }
  }

  /** A closing bracket may be left out at the end of a statement. */
  private close() {
    if (this.cur === ')') this.i++
    else if (!['', ':', '=', 'cfmt', 'rel'].includes(this.cls())) this.fail()
  }

  private digits(): string {
    let s = ''
    while (this.cls() === 'dig') s += TOK[this.row[this.i++] as string].t
    return s
  }

  private number(): Ast {
    const start = this.i
    if (this.opt.baseN) {
      const s = this.digits()
      if (s.includes('.')) this.fail(start)
      return { n: 'base', s, end: this.pos() }
    }
    let s = this.digits()
    if (/[A-F]/.test(s) || s.split('.').length > 2 || s === '.') this.fail(start)
    const r = this.cur
    if (isTpl(r) && r.t === 'rec') {
      const period = r.s[0].map((n) => (typeof n === 'string' ? n : 'x')).join('')
      const [whole, fixed] = s.split('.')
      if (fixed === undefined || !/^\d+$/.test(period)) this.fail()
      this.i++
      if (this.cls() === 'dig' || this.cls() === 'E') this.fail()
      return { n: 'rec', whole, fixed, period, end: this.pos() }
    }
    if (this.take('E')) {
      let e = ''
      while (!this.take('+') && (this.take('neg') || this.take('-'))) e = e ? '' : '-'
      const d = this.digits()
      if (!/^\d+$/.test(d)) this.fail()
      if (d.length > 3) throw new CalcError('Math ERROR', this.pos())
      s += `E${e}${d}`
    }
    return { n: 'num', s, end: this.pos() }
  }

  private primary(): Ast {
    const n = this.cur
    const at = this.i
    if (n === undefined) this.fail()
    if (isTpl(n)) return this.template(n.t, n.s.length)
    const c = TOK[n].c
    if (this.opt.sheet && (n === '$' || (c === 'atom' && /^v[A-E]$/.test(n)))) return { n: 'atom', id: `@${this.cell()}`, end: this.pos() }
    if (c === 'pre') {
      this.i++
      return { n: 'fn', id: n, args: [this.primary()], end: this.pos() }
    }
    if (n.startsWith('S:')) {
      this.i++
      if (!this.opt.sheet) this.fail(at)
      const from = this.cell()
      if (!this.take('..')) this.fail()
      const to = this.cell()
      this.close()
      return { n: 'fn', id: n, args: [{ n: 'atom', id: `@${from}`, end: this.pos() }, { n: 'atom', id: `@${to}`, end: this.pos() }], end: this.pos() }
    }
    if (c === 'dig') return this.number()
    if (c === 'atom') {
      this.i++
      return { n: 'atom', id: n, end: this.pos() }
    }
    if (n === '(') {
      this.i++
      const a = this.expr()
      this.close()
      return { ...a, ...(a.n === 'bin' && a.op === 'imp' ? { op: '*' } : {}), end: this.pos() } as Ast
    }
    if (c !== 'fn') this.fail()
    this.i++
    this.enter(n, at)
    const args: Ast[] = []
    for (;;) {
      args.push(this.expr())
      if (this.cur !== ',') break
      this.i++
    }
    this.leave(n)
    this.close()
    const [lo, hi] = ARITY[n] ?? [1, 1]
    if (args.length < lo || args.length > hi) this.fail()
    return { n: 'fn', id: n, args, end: this.pos() }
  }
  /** A cell name such as A1 or $B$12. */
  private cell(): string {
    this.take('$')
    const v = this.cur
    if (typeof v !== 'string' || !/^v[A-E]$/.test(v)) this.fail()
    this.i++
    this.take('$')
    const d = this.digits()
    if (!/^[1-9]\d?$/.test(d) || Number(d) > 45) this.fail()
    return v[1] + d
  }
  private enter(id: string, at: number) {
    if (this.inside && NOT_INSIDE.has(id)) this.fail(at)
    if (CALCULUS.has(id)) this.inside++
  }
  private leave(id: string) {
    if (CALCULUS.has(id)) this.inside--
  }

  private template(t: string, slots: number): Ast {
    if (t === 'pow' || t === 'rec') this.fail()
    const id = TPL_FN[t]
    if (id) this.enter(id, this.i)
    const s = Array.from({ length: slots }, (_, k) => this.slot(k))
    if (id) this.leave(id)
    this.i++
    const end = this.pos()
    if (t === 'frac') return { n: 'bin', op: 'frac', a: s[0], b: s[1], end }
    if (t === 'root') return { n: 'bin', op: 'root', a: s[0], b: s[1], end }
    return { n: 'fn', id: id ?? t, args: s, end }
  }
}

/** The row with the automatic brackets put in, for statement [from, to) of the input. */
function withBrackets(root: Row, inserts: Parser['inserts'], from: number, to: number): Row {
  const out = cloneRow(root)
  const marks = inserts.flatMap(({ path, from: a, to: b }) => [
    { path, at: a, t: '(' },
    { path, at: b, t: ')' },
  ])
  // Deepest rows first, and from the right, so earlier positions stay valid.
  marks.sort((x, y) => y.path.length - x.path.length || y.at - x.at || (x.t === '(' ? 1 : -1))
  let extra = 0
  let before = 0
  for (const m of marks) {
    rowAt(out, m.path).splice(m.at, 0, m.t)
    if (m.path.length === 0) {
      if (m.at < from || (m.at === from && m.t === ')' && from > 0)) before++
      else if (m.at <= to) extra++
    }
  }
  return out.slice(from + before, to + before + extra)
}

export function parseLine(root: Row, opt: ParseOptions = {}): Stmt[] {
  const p = new Parser(root, opt)
  const out: (Omit<Stmt, 'shown'> & { from: number; to: number })[] = []
  for (;;) {
    const from = p.i
    const ast = p.expr()
    const st: Omit<Stmt, 'shown'> & { from: number; to: number } = { ast, from, to: 0 }
    if (opt.verify) {
      st.chain = []
      while (p.cur === '=' || p.cls() === 'rel') {
        const rel = p.cur as string
        p.i++
        st.chain.push({ rel, ast: p.expr() })
      }
      // The comparison signs of one chain must point the same way, and ≠ does not go with them.
      const signs = st.chain.map((x) => x.rel).join('')
      if (!st.chain.length || [/[<≤]/, /[>≥]/, /≠/].filter((r) => r.test(signs)).length > 1) p.fail()
    } else if (p.cur === '=') {
      p.i++
      st.rhs = p.expr()
    }
    if (p.cur === ',') {
      const v = root[p.i + 1]
      if (typeof v !== 'string' || !/^v[A-Za-z]$/.test(v)) return p.fail(p.i)
      st.solveFor = v.slice(1) as VarName
      p.i += 2
    }
    if (p.cls() === 'cfmt') st.cfmt = p.take('▸r∠θ') ? 'r∠θ' : p.take('▸a+bi') ? 'a+bi' : undefined
    st.to = p.i
    out.push(st)
    if (p.i >= root.length) break
    if (p.cur !== ':') p.fail()
    p.i++
    if (p.i >= root.length) p.fail()
  }
  return out.map(({ from, to, ...s }) => ({ ...s, shown: withBrackets(root, p.inserts, from, to) }))
}

/** Variables in order of appearance. */
export function varsIn(s: Stmt): VarName[] {
  const seen: VarName[] = []
  const walk = (a: Ast, bound: boolean) => {
    if (a.n === 'atom' && /^v[A-Za-z]$/.test(a.id)) {
      const v = a.id[1] as VarName
      if (!(bound && (v === 'X' || v === 'x')) && !seen.includes(v)) seen.push(v)
    } else if (a.n === 'neg' || a.n === 'post') walk(a.a, bound)
    else if (a.n === 'dms') a.p.forEach((x) => walk(x, bound))
    else if (a.n === 'bin') {
      walk(a.a, bound)
      walk(a.b, bound)
    } else if (a.n === 'fn') a.args.forEach((x, i) => walk(x, bound || (CALCULUS.has(a.id) && i === 0)))
  }
  walk(s.ast, false)
  for (const x of s.chain ?? []) walk(x.ast, false)
  if (s.rhs) walk(s.rhs, false)
  return seen
}
