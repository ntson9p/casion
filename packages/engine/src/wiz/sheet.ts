/** The spreadsheet of the fx-880BTG: cells A1 to E45. */
import { digitsOf } from '../display.ts'
import { CalcError } from '../errors.ts'
import { cloneRow } from '../editor.ts'
import { numberRow } from '../format.ts'
import { parseLine, type Ast } from '../parser.ts'
import * as R from '../real.ts'
import type { Real } from '../real.ts'
import type { Row, VarName } from '../tokens.ts'
import { Line } from './calc.ts'
import { FormUi, cellText } from './ui.ts'
import type { Fx880 } from './m880.ts'
import type { Ui, WizScreen } from './types.ts'

export const SHEET_COLS = 'ABCDE'
export const SHEET_ROWS = 45
const BYTES = 1700
const INPUT = 49

export interface SheetCell {
  /** Formula as typed, with its equals sign. */
  f?: Row
  v: Real | 'ERROR'
}
export const cellName = (r: number, c: number) => `${SHEET_COLS[c]}${r + 1}`
const place = (ref: string): [number, number] => [Number(ref.slice(1)) - 1, SHEET_COLS.indexOf(ref[0])]
const nameRow = (r: number, c: number): Row => [`v${SHEET_COLS[c]}`, ...String(r + 1)]

/** Move the relative cell names in a formula. Names pushed off the sheet turn into question marks. */
export function moved(row: Row, dr: number, dc: number): Row {
  const out: Row = []
  for (let i = 0; i < row.length; ) {
    let j = i
    const fixedCol = row[j] === '$'
    if (fixedCol) j++
    const col = row[j]
    if (typeof col !== 'string' || !/^v[A-E]$/.test(col)) {
      out.push(row[i++])
      continue
    }
    j++
    const fixedRow = row[j] === '$'
    if (fixedRow) j++
    let n = ''
    while (typeof row[j] === 'string' && /^\d$/.test(row[j] as string)) n += row[j++]
    if (!n) {
      out.push(...row.slice(i, j))
      i = j
      continue
    }
    const c = SHEET_COLS.indexOf(col[1]) + (fixedCol ? 0 : dc)
    const r = Number(n) + (fixedRow ? 0 : dr)
    out.push(...(fixedCol ? ['$'] : []), c >= 0 && c < SHEET_COLS.length ? `v${SHEET_COLS[c]}` : '?', ...(fixedRow ? ['$'] : []), ...(r >= 1 && r <= SHEET_ROWS ? String(r) : ['?']))
    i = j
  }
  return out
}

export class Sheet {
  cells = new Map<string, SheetCell>()
  /** Formulas work themselves out after every change. */
  auto = true
  /** The bottom line shows formulas rather than their values. */
  formulas = true
  /** Set while everything is being worked out again. */
  private open?: { done: Set<string>; busy: Set<string>; m: Fx880 }

  get used(): number {
    let n = 0
    for (const c of this.cells.values()) n += c.f ? c.f.length + 15 : 14
    return n
  }
  get free(): number {
    return BYTES - this.used
  }
  /** Value of a cell for a formula. Blank cells count as zero. */
  read(ref: string): Real {
    const cell = this.cells.get(ref)
    if (!cell) return R.int(0)
    if (cell.f && this.open) this.work(ref)
    if (cell.v === 'ERROR') throw new CalcError('Math ERROR')
    return cell.v
  }
  range(from: string, to: string): Real[] {
    const [[r0, c0], [r1, c1]] = [place(from), place(to)]
    const out: Real[] = []
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
      for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) if (this.cells.has(cellName(r, c))) out.push(this.read(cellName(r, c)))
    }
    return out
  }
  private work(ref: string) {
    const { done, busy, m } = this.open!
    const cell = this.cells.get(ref)
    if (!cell?.f || done.has(ref)) return
    if (busy.has(ref)) throw new CalcError('Circular ERROR')
    busy.add(ref)
    try {
      cell.v = m.realOf(cell.f.slice(1))
    } catch (e) {
      if (!(e instanceof CalcError)) throw e
      cell.v = 'ERROR'
    }
    busy.delete(ref)
    done.add(ref)
  }
  /** Work out all formulas, or just one. */
  recalc(m: Fx880, only?: string) {
    this.open = { done: new Set(only ? [...this.cells.keys()].filter((k) => k !== only) : []), busy: new Set(), m }
    try {
      for (const ref of only ? [only] : this.cells.keys()) this.work(ref)
    } finally {
      this.open = undefined
    }
  }
  /** Put something into a cell. A formula starts with an equals sign; anything else is worked out once. */
  set(m: Fx880, r: number, c: number, typed: Row) {
    const ref = cellName(r, c)
    let cell: SheetCell
    if (typed[0] === '=') {
      check(typed.slice(1))
      cell = { f: cloneRow(typed), v: R.int(0) }
    } else {
      const v = m.realOf(typed)
      cell = { v: v.d.sd() > 10 ? R.real(v.d.toSignificantDigits(10)) : { ...v, f: 0 } }
    }
    this.place(m, ref, cell)
  }
  /** Store a cell, unless the memory is full. */
  place(m: Fx880, ref: string, cell: SheetCell) {
    const old = this.cells.get(ref)
    this.cells.set(ref, cell)
    if (this.free < 0) {
      if (old) this.cells.set(ref, old)
      else this.cells.delete(ref)
      throw new CalcError('Memory ERROR')
    }
    this.after(m, ref)
  }
  /** Bring the formulas up to date after a change to a cell. */
  after(m: Fx880, ref: string) {
    if (this.auto) this.recalc(m)
    else if (this.cells.get(ref)?.f) this.recalc(m, ref)
  }
}

/** Is this a well-formed formula? Its value does not matter here. */
function check(row: Row): Ast {
  const [s, ...more] = parseLine(row, { sheet: true })
  if (more.length || s.rhs || s.solveFor || s.cfmt) throw new CalcError('Syntax ERROR', { path: [], pos: row.length + 1 })
  return s.ast
}
/** Read a range such as B1:B3. */
function area(row: Row): [number, number, number, number] {
  const bad = () => new CalcError('Range ERROR')
  let from: Ast
  try {
    from = check(['S:Sum(', ...row, ')'])
  } catch (e) {
    throw e instanceof CalcError ? bad() : e
  }
  if (from.n !== 'fn' || from.args.length !== 2) throw bad()
  const [[r0, c0], [r1, c1]] = from.args.map((a) => place((a as Ast & { n: 'atom' }).id.slice(1)))
  if (r1 < r0 || c1 < c0) throw bad()
  return [r0, c0, r1, c1]
}

/** A constant as it can be typed. */
function typedNumber(v: Real): Row {
  const { s, e } = digitsOf(v.d, { mode: 'Norm', n: 2 })
  const digits = [...s].map((c) => (c === '-' ? 'neg' : c))
  return e === undefined ? digits : [...digits, '*', '1', '0', '^(', ...[...String(e)].map((c) => (c === '-' ? 'neg' : c)), ')']
}

type State = { k: 'grab'; r: number; c: number } | { k: 'cut' | 'copy'; r: number; c: number }

export class SheetUi implements Ui {
  m: Fx880
  r = 0
  c = 0
  ed = new Line(false)
  typing = true
  private top = 0
  private left = 0
  /** Waiting for a cell to be pointed at. */
  private wait?: State
  constructor(m: Fx880) {
    this.m = m
    this.ed.max = INPUT
  }
  private get sheet() {
    return this.m.sheet
  }
  private get cell() {
    return this.sheet.cells.get(cellName(this.r, this.c))
  }
  canStore() {
    return this.ed.empty && !!this.cell && this.cell.v !== 'ERROR'
  }
  store(name: VarName) {
    const v = this.cell?.v
    if (v && v !== 'ERROR') this.m.vars[name] = v
  }
  /** Menu actions that wait for a cell. */
  begin(k: State['k']) {
    if (k === 'grab' ? this.ed.empty : !this.cell) return
    this.wait = { k, r: this.r, c: this.c }
  }
  edit() {
    const { cell } = this
    if (cell) this.ed.load(cell.f ?? (cell.v === 'ERROR' ? [] : typedNumber(cell.v)), 'start')
  }
  clearAll() {
    this.sheet.cells.clear()
    this.r = this.c = this.top = this.left = 0
  }
  private move(a: string) {
    if (a === 'up') this.r = Math.max(0, this.r - 1)
    else if (a === 'down') this.r = Math.min(SHEET_ROWS - 1, this.r + 1)
    else if (a === 'left') this.c = Math.max(0, this.c - 1)
    else if (a === 'right') this.c = Math.min(SHEET_COLS.length - 1, this.c + 1)
    else if (a === 'pgup') this.r = Math.max(0, this.r - 4)
    else if (a === 'pgdn') this.r = Math.min(SHEET_ROWS - 1, this.r + 4)
    else return false
    return true
  }
  private paste(from: State) {
    const { m, sheet } = this
    const name = cellName(from.r, from.c)
    const to = cellName(this.r, this.c)
    const cell = sheet.cells.get(name)!
    if (from.k === 'cut') {
      this.wait = undefined
      if (name === to) return
      sheet.cells.delete(name)
      sheet.place(m, to, cell)
      return
    }
    m.attempt(() => sheet.place(m, to, cell.f ? { f: moved(cell.f, this.r - from.r, this.c - from.c), v: R.int(0) } : { ...cell }), this.fix)
  }
  private fix = { back: () => void (this.m.ui = this), clear: () => void (this.m.ui = this) }
  act(a: string) {
    const { m, ed, wait } = this
    if (wait) {
      if (this.move(a)) return
      if (a === 'back' || a === 'ac') {
        this.wait = undefined
        if (wait.k === 'grab') [this.r, this.c] = [wait.r, wait.c]
      } else if (a === '=' && wait.k === 'grab') {
        const ref = nameRow(this.r, this.c)
        ;[this.r, this.c] = [wait.r, wait.c]
        this.wait = undefined
        for (const t of ref) ed.key(`T:${t}`)
      } else if (a === '=') this.paste(wait)
      return
    }
    if (!ed.empty) {
      if (a === 'ac' || a === 'back') return ed.clear()
      if (a === '=' || a === 's=') {
        m.attempt(() => {
          this.sheet.set(m, this.r, this.c, ed.root)
          ed.clear()
          this.r = Math.min(SHEET_ROWS - 1, this.r + 1)
        }, { ...this.fix, ed })
        return
      }
      if (a === 'up' || a === 'pgup') return ed.home()
      if (a === 'down' || a === 'pgdn') return ed.end()
      ed.key(a)
      return
    }
    if (this.move(a)) return
    if (a === '=') return this.edit()
    if (a === 'del') {
      this.sheet.cells.delete(cellName(this.r, this.c))
      return this.sheet.after(m, cellName(this.r, this.c))
    }
    if (/^[TL]:|^x10$/.test(a)) ed.key(a)
  }
  /** Fill Formula and Fill Value. */
  fill(kind: 'Formula' | 'Value') {
    const { m, sheet } = this
    const here = nameRow(this.r, this.c)
    let what: Row = []
    let range: Row = [...here, '..', ...here]
    const quit = () => (m.ui = this)
    m.ui = new FormUi(m, {
      title: [`Fill ${kind}`], button: 'Confirm', ac: quit, back: quit, pad: 6,
      fields: [
        { label: kind === 'Formula' ? 'Form' : 'Value', ...(kind === 'Formula' ? { sep: '=' } : {}), get: () => what, take: (t) => (what = t), edit: () => what },
        { label: 'Range', get: () => range, take: (t) => {
          area(t)
          range = t
        }, edit: () => range },
      ],
      done: () => {
        const [r0, c0, r1, c1] = area(range)
        const body = what[0] === '=' ? what.slice(1) : what
        if (!body.length) return void quit()
        check(body)
        const { auto } = sheet
        // Every cell is filled before anything is worked out again.
        sheet.auto = false
        try {
          for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) sheet.set(m, r, c, kind === 'Formula' ? ['=', ...moved(body, r - r0, c - c0)] : moved(body, r - r0, c - c0))
          }
        } finally {
          sheet.auto = auto
        }
        if (auto) sheet.recalc(m)
        quit()
      },
    })
  }
  screen(): WizScreen {
    const { m, sheet, ed, wait } = this
    this.top = Math.max(Math.min(this.top, this.r), this.r - 3)
    this.left = Math.max(Math.min(this.left, this.c), this.c - 3)
    const cols = [...SHEET_COLS].slice(this.left, this.left + 4)
    const { cell } = this
    const value: Row = !ed.empty || !cell ? [] : cell.f && sheet.formulas ? cell.f : cell.v === 'ERROR' ? ["'ERROR"] : numberRow(cell.v.d, m.set.digits)
    const foot = wait && (wait.k === 'grab' ? 'Set:[OK]' : 'Paste:[OK]')
    return {
      k: 'grid', style: 'sheet', cols, at: cellName(this.r, this.c),
      rows: [0, 1, 2, 3].map((i) => ({ label: String(this.top + i + 1), cells: cols.map((_, j) => cellText(m, sheet.cells.get(cellName(this.top + i, this.left + j))?.v)) })),
      cur: { r: this.r - this.top, c: this.c - this.left }, value: foot ? [] : value, expr: foot ? [] : ed.root,
      ...(foot ? { foot } : ed.empty ? {} : { cursor: ed.cur }),
    }
  }
}
