/** Math Box of the fx-880BTG: dice, coins, number lines and circles. */
import { CalcError } from '../errors.ts'
import { numberRow, realViews } from '../format.ts'
import * as R from '../real.ts'
import type { Real } from '../real.ts'
import { toLinear } from '../text.ts'
import * as X from '../exact.ts'
import type { Row } from '../tokens.ts'
import type { Fx880 } from './m880.ts'
import { FormUi, GridUi, MenuUi, type Item } from './ui.ts'
import type { LinePiece, Ui, WizScreen } from './types.ts'

const text = (s: string): Row => [`'${s}`]
const none = () => {}

// ---------------------------------------------------------------- dice and coins

type Kind = 'dice' | 'coin'
interface Trial {
  n: number
  attempts: number
  /** 0: different every time; 1 to 3: the same result on every calculator. */
  same: number
}
/** Numbers that depend only on the settings. */
function fixedRandom(kind: Kind, t: Trial): () => number {
  let s = (t.same * 7919 + t.n * 104729 + t.attempts * 1299709 + (kind === 'coin' ? 15485863 : 0)) >>> 0
  return () => {
    s = (s + 0x9e3779b9) >>> 0
    let z = s
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad)
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97)
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296
  }
}

export function trialForm(m: Fx880, kind: Kind, home: Ui): FormUi {
  const t: Trial = { n: 1, attempts: 5, same: 0 }
  const unit = kind === 'dice' ? 'Dice' : 'Coin'
  const many = kind === 'dice' ? 'Dice' : 'Coins'
  const choose = (items: [string, () => void][]) => () => m.openMenu({ rows: items.map(([label, go]) => [{ text: label, go }]) })
  const form: FormUi = new FormUi(m, {
    title: [], button: 'Execute', ac: none, back: () => (m.ui = home), pad: 12,
    fields: [
      { label: many, get: () => text(String(t.n)), more: choose([1, 2, 3].map((n) => [`${n} ${n > 1 ? many : unit}`, () => (t.n = n)])) },
      { label: 'Attempts', get: () => text(String(t.attempts)), more: () => {
        let v = R.int(t.attempts)
        const back = () => (m.ui = form)
        m.ui = new FormUi(m, {
          title: ['Attempts'], button: 'Confirm', ac: back, back,
          fields: [{ label: 'Attempts', get: () => v, set: (x) => {
            if (!R.isInt(x) || x.d.lt(1) || x.d.gt(250)) throw new CalcError('Range ERROR')
            v = x
          } }],
          done: () => {
            t.attempts = v.d.toNumber()
            back()
          },
        })
      } },
      { label: 'Same Result', get: () => text(t.same ? `#${t.same}` : m.t('Off')), more: choose([['Off', () => (t.same = 0)], ...[1, 2, 3].map((n): [string, () => void] => [`#${n}`, () => (t.same = n)])]) },
    ],
    done: () => {
      const random = t.same ? fixedRandom(kind, t) : m.random
      const rolls = Array.from({ length: t.attempts }, () => Array.from({ length: t.n }, () => (kind === 'dice' ? 1 + Math.floor(random() * 6) : random() < 0.5 ? 1 : 0)))
      results(m, kind, t, rolls, form)
    },
  })
  return form
}
const sum = (r: number[]) => r.reduce((a, b) => a + b, 0)

function results(m: Fx880, kind: Kind, t: Trial, rolls: number[][], form: Ui) {
  const back = () => (m.ui = menu)
  const list = () => {
    const names = [...'ABC'].slice(0, t.n)
    const cols = kind === 'coin' ? [...names, ...(t.n > 1 ? ['●'] : [])] : [...names, ...(t.n > 1 ? ['Sum'] : []), ...(t.n === 2 ? ['Diff'] : [])]
    const rows = rolls.map((r) => (kind === 'coin'
      ? [...r.map((v) => (v ? '●' : '○')), ...(t.n > 1 ? [String(sum(r))] : [])]
      : [...r, ...(t.n > 1 ? [sum(r)] : []), ...(t.n === 2 ? [Math.abs(r[0] - r[1])] : [])].map(String)))
    m.ui = new GridUi(m, { style: 'bars', cols, view: true, rows: () => rows.length, open: 0, get: (r, c) => rows[r][c], next: (r, c) => [r, c], ac: none, back })
  }
  const frequency = (corner: string, from: number, to: number, of: (r: number[]) => number, label: (v: number) => string) => {
    const counts = Array.from({ length: to - from + 1 }, (_, i) => rolls.filter((r) => of(r) === from + i).length)
    m.ui = new GridUi(m, {
      style: 'bars', corner, cols: ['Freq', 'Rel Fr'], only: 1, side: ['Attempts', String(t.attempts)], rows: () => counts.length, open: 0,
      label: (r) => label(from + r), get: (r, c) => (c ? R.decimalOnly(R.int(counts[r]).d.div(t.attempts)) : R.int(counts[r])), next: (r, c) => [r, c], ac: none, back,
    })
  }
  const relative: Item = kind === 'coin'
    ? { text: 'Relative Freq', go: () => (t.n === 1 ? frequency('Side', 0, 1, (r) => 1 - r[0], (v) => (v ? '○' : '●')) : frequency('Side', 0, t.n, sum, (v) => `●×${v}`)) }
    : t.n === 2
      ? { text: 'Relative Freq', more: true, go: () => m.openMenu({ rows: [
        [{ text: 'Sum', go: () => frequency('Sum', 2, 12, sum, String) }],
        [{ text: 'Difference', go: () => frequency('Diff', 0, 5, (r) => Math.abs(r[0] - r[1]), String) }],
      ] }) }
      : { text: 'Relative Freq', go: () => frequency('Sum', t.n, t.n * 6, sum, String) }
  const menu: MenuUi = new MenuUi(m, { title: ['Result Type'], fixed: true, back: () => (m.ui = form), rows: [[{ text: 'List', go: list }], [relative]] })
  m.ui = menu
}

// ---------------------------------------------------------------- number lines

interface LineType {
  name: string
  /** Signs in front of and behind x; a one-sided type has one of them. */
  lo?: '<' | '≤'
  hi?: '<' | '≤'
  one?: '<' | '≤' | '=' | '>' | '≥'
}
const LINE_TYPES: LineType[] = [
  ...(['<', '≤', '=', '>', '≥'] as const).map((one) => ({ name: `x${one}a`, one })),
  { name: 'a<x<b', lo: '<', hi: '<' }, { name: 'a≤x<b', lo: '≤', hi: '<' }, { name: 'a<x≤b', lo: '<', hi: '≤' }, { name: 'a≤x≤b', lo: '≤', hi: '≤' },
]
interface Expr {
  type: LineType
  /** Values as typed. */
  a: Row
  b: Row
  lo: Real
  hi: Real
}
const exprRow = ({ type, a, b }: Expr): Row => (type.one ? ["'x", type.one, ...a] : [...a, type.lo!, "'x", type.hi!, ...b])

export class NumberLines {
  m: Fx880
  lines: (Expr | undefined)[] = [undefined, undefined, undefined]
  form: FormUi
  constructor(m: Fx880, home: Ui) {
    this.m = m
    this.form = new FormUi(m, {
      title: [], button: 'Execute', off: () => this.lines.every((x) => !x), ac: none, back: () => (m.ui = home), pad: 1,
      del: (i) => (this.lines[i] = undefined),
      fields: [0, 1, 2].map((i) => ({ label: 'ABC'[i], raw: true, get: () => (this.lines[i] ? exprRow(this.lines[i]) : undefined), more: () => this.pick(i) })),
      done: () => (m.ui = new LineUi(this)),
    })
  }
  private pick(i: number) {
    const { m } = this
    const types = () => m.openMenu({ rows: LINE_TYPES.map((t) => [{ text: t.name, go: () => this.define(i, t) }]) })
    const old = this.lines[i]
    if (!old) return types()
    m.openMenu({ rows: [[{ text: 'Edit', go: () => this.define(i, old.type, old) }], [{ text: 'Define New', more: true, go: types }]] })
  }
  private define(i: number, type: LineType, old?: Expr) {
    const { m, form } = this
    const v: { a: Row; b: Row } = { a: old?.a ?? [], b: old?.b ?? [] }
    const back = () => (m.ui = form)
    m.ui = new FormUi(m, {
      title: [type.name], button: 'Confirm', off: () => !v.a.length || (!type.one && !v.b.length), ac: back, back,
      fields: (type.one ? (['a'] as const) : (['a', 'b'] as const)).map((k) => ({ label: k, raw: true, get: () => v[k], take: (t) => {
        limit(m.realOf(t))
        v[k] = t
      } })),
      done: () => {
        const lo = m.realOf(v.a)
        const hi = type.one ? lo : m.realOf(v.b)
        if (!type.one && R.cmp(lo, hi) >= 0) throw new CalcError('Range ERROR')
        this.lines[i] = { type, a: v.a, b: v.b, lo, hi }
        back()
        form.i = i + 1
      },
    })
  }
  clear() {
    this.lines = [undefined, undefined, undefined]
    this.form.i = 0
  }
}
function limit(v: Real) {
  if (v.d.abs().gt(1e10)) throw new CalcError('Range ERROR')
}

export class LineUi implements Ui {
  private all: NumberLines
  center!: Real
  scale!: Real
  private sel: number
  constructor(all: NumberLines) {
    this.all = all
    this.sel = all.lines.findIndex(Boolean)
    this.reset()
  }
  private get used() {
    return this.all.lines.flatMap((x, i) => (x ? [i] : []))
  }
  /** The window that shows every end point with some room around it. */
  reset() {
    const ends = this.all.lines.flatMap((x) => (x ? [x.lo.d, x.hi.d] : []))
    const lo = ends.reduce((a, b) => (b.lt(a) ? b : a))
    const hi = ends.reduce((a, b) => (b.gt(a) ? b : a))
    const half = hi.minus(lo).div(2)
    let scale = R.int(1)
    if (half.gt(0)) {
      const want = half.div(6)
      const ten = R.real(10).d.pow(Math.floor(want.log(10).toNumber()))
      scale = R.real([1, 2, 5, 10].map((k) => ten.times(k)).find((s) => s.gte(want))!)
    }
    this.scale = scale
    const mid = lo.plus(hi).div(2)
    this.center = R.real(half.gt(0) ? mid.div(scale.d).round().times(scale.d) : mid)
  }
  window() {
    const { all } = this
    const { m } = all
    const v = { scale: this.scale, center: this.center }
    const back = () => (m.ui = this)
    m.ui = new FormUi(m, {
      title: [], button: 'Execute', ac: back, back,
      fields: [
        { label: 'Scale', get: () => v.scale, set: (x) => {
          if (x.d.lt('1e-10') || x.d.gt(1e10)) throw new CalcError('Range ERROR')
          v.scale = x
        } },
        { label: 'Center', get: () => v.center, set: (x) => {
          limit(x)
          v.center = x
        } },
      ],
      done: () => {
        Object.assign(this, v)
        back()
      },
    })
  }
  act(a: string) {
    const { used } = this
    const i = used.indexOf(this.sel)
    if (a === 'back') this.all.m.ui = this.all.form
    else if (a === 'left' || a === 'right') this.center = R.real(this.center.d.plus(this.scale.d.times(a === 'left' ? -1 : 1)))
    else if (a === 'up') this.sel = used[Math.max(0, i - 1)]
    else if (a === 'down') this.sel = used[Math.min(used.length - 1, i + 1)]
  }
  screen(): WizScreen {
    const { all, center, scale } = this
    const items: LinePiece[] = this.used.map((row) => {
      const { type, lo, hi } = all.lines[row]!
      const on = row === this.sel
      const [a, b] = [lo.d.toNumber(), hi.d.toNumber()]
      if (type.one === '=') return { row, on, from: a, to: a, closedFrom: true, closedTo: true }
      if (type.one === '<' || type.one === '≤') return { row, on, to: a, closedTo: type.one === '≤' }
      if (type.one) return { row, on, from: a, closedFrom: type.one === '≥' }
      return { row, on, from: a, to: b, closedFrom: type.lo === '≤', closedTo: type.hi === '≤' }
    })
    return {
      k: 'line', items, center: center.d.toNumber(), scale: scale.d.toNumber(),
      labels: [-8, 0, 8].map((n) => numberRow(center.d.plus(scale.d.times(n)).toSignificantDigits(5), { mode: 'Norm', n: 2 })),
      text: [`'${'ABC'[this.sel]}:`, ...exprRow(all.lines[this.sel]!)],
    }
  }
}

// ---------------------------------------------------------------- circles

export const CIRCLES = ['Unit Circle', 'Half Circle', 'Clock'] as const
type Circle = (typeof CIRCLES)[number]
const HALF: Record<R.Angle, () => Real> = { Deg: () => R.int(180), Rad: () => R.exact(X.PI_EXACT), Gra: () => R.int(200) }

export function circleForm(m: Fx880, home: Ui): FormUi {
  let type: Circle = 'Unit Circle'
  const angles: (Real | undefined)[] = [undefined, undefined]
  const typeField = { label: 'Type', get: () => text(m.t(type)), more: () => m.openMenu({ rows: CIRCLES.map((c) => [{ text: c, go: () => {
    if (c !== type) angles.fill(undefined)
    type = c
    form.spec.fields = c === 'Clock' ? [typeField] : [typeField, ...thetas]
  } }]) }) }
  const thetas = [0, 1].map((i) => ({ label: `θ${i + 1}`, raw: true, get: () => angles[i], set: (v: Real) => {
    if (type === 'Unit Circle' ? v.d.abs().gte(10000) : v.d.lt(0) || R.cmp(v, HALF[m.set.angle]()) > 0) throw new CalcError('Range ERROR')
    angles[i] = v
  } }))
  const form: FormUi = new FormUi(m, {
    title: [], button: 'Execute', ac: none, back: () => (m.ui = home), pad: 4, off: () => type !== 'Clock' && angles.every((v) => !v),
    del: (i) => {
      if (i) angles[i - 1] = undefined
    },
    fields: [typeField, ...thetas],
    done: () => (m.ui = type === 'Clock' ? new ClockUi(m, form) : new CircleUi(m, type, angles, form)),
  })
  return form
}
/** An exact value on one line, or a decimal, as the Input/Output setting asks. */
function oneLine(m: Fx880, v: Real): Row {
  const views = realViews(v, { ...m.format(), math: m.mathIn, mixed: false, recurring: false })
  const exact = views.find((x) => x.kind === 'exact')
  return exact && !m.decimalFirst ? toLinear(exact.row) : views.at(-1)!.row
}

export class CircleUi implements Ui {
  private m: Fx880
  private kind: Circle
  private angles: { name: string; v: Real }[]
  private form: Ui
  private i = 0
  constructor(m: Fx880, kind: Circle, angles: (Real | undefined)[], form: Ui) {
    this.m = m
    this.kind = kind
    this.angles = angles.flatMap((v, i) => (v ? [{ name: `θ${i + 1}`, v }] : []))
    this.form = form
  }
  act(a: string) {
    if (a === 'back') this.m.ui = this.form
    else if (a === 'up') this.i = 0
    else if (a === 'down') this.i = this.angles.length - 1
  }
  screen(): WizScreen {
    const { m, angles } = this
    const { name, v } = angles[this.i]
    const u = m.set.angle
    const value = (f: (a: Real, u: R.Angle) => Real): Row => {
      try {
        return oneLine(m, f(v, u))
      } catch (e) {
        if (e instanceof CalcError) return text('ERROR')
        throw e
      }
    }
    return {
      k: 'circle', kind: this.kind, label: name,
      rays: angles.map((a, i) => ({ deg: a.v.d.times(180).div(HALF[u]().d).toNumber(), on: i === this.i })),
      rows: [{ label: `sin${name}=`, value: value(R.sin) }, { label: `cos${name}=`, value: value(R.cos) }, { label: `tan${name}=`, value: value(R.tan) }],
      foot: { label: `${name}:`, value: oneLine(m, v) }, ...(angles.length > 1 ? { scroll: { at: this.i, show: 1, of: 2 } } : {}),
    }
  }
}

export class ClockUi implements Ui {
  private m: Fx880
  private form: Ui
  private h = 0
  constructor(m: Fx880, form: Ui) {
    this.m = m
    this.form = form
  }
  act(a: string) {
    if (a === 'back') this.m.ui = this.form
    else if (a === 'up') this.h = (this.h + 1) % 12
    else if (a === 'down') this.h = (this.h + 11) % 12
  }
  screen(): WizScreen {
    const { m, h } = this
    const small = Math.min(h, 12 - h)
    const angle = (n: number) => oneLine(m, R.div(R.mul(R.int(n), HALF[m.set.angle]()), R.int(6)))
    return {
      k: 'circle', kind: 'Clock', label: '', rays: [{ deg: h * 30, on: true }], time: `${h || 12}:00`,
      rows: [{ label: 'θ1:', value: angle(small) }, { label: 'θ2:', value: angle(12 - small) }, { label: 'θ1≤θ2', value: [] }],
    }
  }
}
