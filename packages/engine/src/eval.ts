/** Evaluates syntax trees the way the calculator does. */
import { Decimal } from 'decimal.js'
import * as R from './real.ts'
import type { Angle, DClass, Real } from './real.ts'
import * as V from './values.ts'
import type { Value } from './values.ts'
import * as X from './exact.ts'
import type { Ast } from './parser.ts'
import { CalcError, argError, dimError, mathError } from './errors.ts'
import { roundTo, type Digits } from './display.ts'
import { CONSTANTS, CONVERSIONS, ENG_POWER, UNITS } from './constants.ts'
import { normFive, normP, normQ, normR, type Stats } from './stats.ts'
import { WIZ_STATS, type VarName } from './tokens.ts'
import { ELEMENTS } from './science.ts'

export type Mode = 'COMP' | 'CMPLX' | 'STAT' | 'BASE-N' | 'EQN' | 'MATRIX' | 'TABLE' | 'VECTOR' | 'INEQ' | 'RATIO' | 'DIST' | 'VERIFY' | 'SHEET' | 'BOX'
export type Base = 'DEC' | 'HEX' | 'BIN' | 'OCT'

export interface Ctx {
  mode: Mode
  angle: Angle
  digits: Digits
  base: Base
  vars: Partial<Record<VarName, Value>>
  ans: Value
  preAns: Value
  mats: Record<string, V.Mat | undefined>
  vcts: Record<string, V.Vct | undefined>
  stats?: Stats
  random: () => number
  C: DClass
  /** The newer models: 32-bit binary, lower-case variables, and fewer limits on where functions may be used. */
  wiz?: WizCtx
  /** What remains before the calculator gives up. */
  budget: Budget
}

/** Time for calculating, in units of about one sine to 15 digits. */
export interface Pool {
  work: number
}
interface Budget {
  /** Evaluations of the function under Σ, Π, ∫ or d/dx. */
  left: number
  /** Shared by everything one key press sets off, such as a whole table. */
  pool: Pool
}
/** Counted rather than timed, so that the same keys always give the same result. The default stops after a few seconds. */
const EVALUATIONS = 20000
export const newPool = (evaluations = EVALUATIONS): Pool => ({ work: evaluations * 2 })
export const budget = (evaluations = EVALUATIONS, pool = newPool(evaluations)): Budget => ({ left: evaluations, pool })

export interface WizCtx {
  /** Scientific constants by token id. */
  consts: Record<string, string>
  /** f(x) and g(x), where the calculator has them. */
  fns?: { f?: Ast; g?: Ast }
  /** How deep f and g are calling one another. */
  depth?: number
  /** The value of a spreadsheet cell. */
  cell?: (ref: string) => Real
  /** Values of the cells of a range such as A1:A5. */
  range?: (from: string, to: string) => Real[]
}
/** The variable that functions are functions of. */
const xName = (c: Ctx): VarName => (c.wiz ? 'x' : 'X')
/** Function names on the newer models that mean the same as an older one. */
const SAME: Record<string, string> = { 'Arg(': 'arg(', 'Det(': 'det(' }

/** Two results on one screen. `b` is undefined for ordinary values. */
export interface Pair {
  k: 'p'
  kind: 'Pol' | 'Rec' | '÷R'
  a: Real
  b: Real
}

const syntax = () => new CalcError('Syntax ERROR')

export function evalTop(a: Ast, c: Ctx): Value | Pair {
  return guard(a, () => {
    if (a.n === 'bin' && a.op === '÷R' && (c.mode === 'COMP' || c.wiz)) {
      const [x, y] = [real(evaluate(a.a, c)), real(evaluate(a.b, c))]
      const q = quotient(x, y)
      if (q) return { k: 'p', kind: '÷R', a: q, b: R.sub(x, R.mul(q, y)) }
    }
    if (a.n === 'fn' && (a.id === 'Pol(' || a.id === 'Rec(')) return coords(a, c)
    return evaluate(a, c)
  })
}

/** Run f; if it fails without a position, blame this part of the expression. */
function guard<T>(a: Ast, f: () => T): T {
  try {
    return f()
  } catch (e) {
    if (e instanceof CalcError && !e.at) e.at = a.end
    throw e
  }
}

const real = (v: Value): Real => {
  if (v.k !== 'r') throw mathError()
  return v
}
const scalar = (v: Value): Real | V.Cx => {
  if (v.k !== 'r' && v.k !== 'c') throw mathError()
  return v
}

/** Whole-number quotient, or undefined when ÷R acts as an ordinary division. */
function quotient(x: Real, y: Real): Real | undefined {
  if (R.isZero(y)) throw mathError()
  if (x.d.abs().gte(1e10) || y.d.abs().gte(1e10)) return undefined
  const q = R.trunc(R.div(x, y))
  const r = R.sub(x, R.mul(q, y))
  return q.d.gt(0) && r.d.gte(0) && (R.isInt(r) || X.asRat(r.x)) ? q : undefined
}

function coords(a: Ast & { n: 'fn' }, c: Ctx): Pair {
  if (c.mode !== 'COMP' && !(c.wiz && ['STAT', 'MATRIX', 'VECTOR'].includes(c.mode))) throw syntax()
  const [p, q] = a.args.map((x) => real(evaluate(x, c)))
  const [u, v] = a.id === 'Pol(' ? [R.sqrt(R.add(R.mul(p, p), R.mul(q, q))), R.atan2(q, p, c.angle)] : [R.mul(p, R.cos(q, c.angle)), R.mul(p, R.sin(q, c.angle))]
  if (a.id === 'Rec(' && p.d.isNeg()) throw mathError()
  c.vars[xName(c)] = u
  c.vars[c.wiz ? 'y' : 'Y'] = v
  return { k: 'p', kind: a.id === 'Pol(' ? 'Pol' : 'Rec', a: u, b: v }
}

export function evaluate(a: Ast, c: Ctx): Value {
  return guard(a, () => step(a, c))
}

function step(a: Ast, c: Ctx): Value {
  switch (a.n) {
    case 'num':
      return a.v && R.clsOf(a.v) === c.C ? a.v : (a.v = R.literal(a.s, c.C))
    case 'rec':
      return a.v && R.clsOf(a.v) === c.C ? a.v : (a.v = R.recurring(a.whole, a.fixed, a.period, c.C))
    case 'base':
      throw syntax()
    case 'atom':
      return atom(a.id, c)
    case 'neg':
      return negate(evaluate(a.a, c))
    case 'post':
      return postfix(a.id, evaluate(a.a, c), c)
    case 'dms': {
      const p = a.p.map((x) => real(evaluate(x, c)))
      const v = p.reduceRight((s, x) => R.add(x, R.div(s, R.int(60, c.C))), R.int(0, c.C))
      return { ...v, f: R.DMS }
    }
    case 'bin':
      return binary(a.op, evaluate(a.a, c), evaluate(a.b, c), c)
    case 'fn':
      return call(a, c)
  }
}

const negate = (v: Value): Value => (v.k === 'm' ? V.mMap(v, R.neg) : v.k === 'v' ? V.vMap(v, R.neg) : V.cNeg(v))

const STAT_IDS = new Set(['n', 'x̄', 'ȳ', 'σx', 'sx', 'σy', 'sy', 'minX', 'maxX', 'minY', 'maxY', 'regA', 'regB', 'regC', 'regr'])

function lifted(v: Value, C: DClass): Value {
  return v.k !== 'r' ? v : R.lift(v, C)
}

function atom(id: string, c: Ctx): Value {
  const { C } = c
  if (/^v[A-Za-z]$/.test(id)) {
    const v = c.vars[id[1] as VarName]
    if (!v) throw syntax()
    return lifted(v, C)
  }
  if (id === 'Ans') return lifted(c.ans, C)
  if (id === 'PreAns') return lifted(c.preAns, C)
  if (id === 'π') return R.exact(X.PI_EXACT, 0, C)
  if (id === 'e') return R.real(R.eOf(C), 0, C)
  if (id === 'i') {
    if (c.mode !== 'CMPLX') throw syntax()
    return { k: 'c', re: R.int(0), im: R.int(1) }
  }
  if (id === 'Ran#') return R.literal(`0.${String(Math.floor(c.random() * 1000)).padStart(3, '0')}`, C)
  if (id.startsWith('K_')) {
    const v = c.wiz?.consts[id]
    if (!v) throw syntax()
    return /^\d{1,12}$/.test(v) ? R.int(Number(v), C) : R.real(v, 0, C)
  }
  if (id.startsWith('const')) return R.real(CONSTANTS[Number(id.slice(5)) - 1].v, 0, C)
  if (id.startsWith('Mat')) {
    const m = c.mats[id]
    if (c.mode !== 'MATRIX') throw syntax()
    if (!m) throw dimError()
    return m
  }
  if (id.startsWith('Vct')) {
    const v = c.vcts[id]
    if (c.mode !== 'VECTOR') throw syntax()
    if (!v) throw dimError()
    return v
  }
  if (id.startsWith('@')) {
    if (!c.wiz?.cell) throw syntax()
    return lifted(c.wiz.cell(id.slice(1)), C)
  }
  if (id.startsWith('s:')) {
    if (!c.stats) throw syntax()
    return c.stats.value(WIZ_STATS[id.slice(2)])
  }
  if (id.startsWith('Σ') || STAT_IDS.has(id)) {
    if (!c.stats) throw syntax()
    return c.stats.value(id)
  }
  throw syntax()
}

function postfix(id: string, v: Value, c: Ctx): Value {
  const { C } = c
  if (v.k === 'm') {
    if (id === '²') return V.mMul(v, v)
    if (id === '³') return V.mMul(V.mMul(v, v), v)
    if (id === 'inv') return V.mInv(v)
    throw mathError()
  }
  const s = scalar(v)
  if (id === '²') return s.k === 'r' ? R.powInt2(s, 2) : V.cMul(s, s)
  if (id === '³') return s.k === 'r' ? R.powInt2(s, 3) : V.cMul(V.cMul(s, s), s)
  if (id === 'inv') return V.cDiv(R.int(1, C), s)
  const r = real(s)
  switch (id) {
    case '!': return R.factorial(r)
    case '%': return R.div(r, R.int(100, C))
    case 'deg': return turn(r, 'Deg', c)
    case 'rad': return turn(r, 'Rad', c)
    case 'gra': return turn(r, 'Gra', c)
    case '▸t': return stat(c).t(r.d)
    case 'x̂': case 'x̂1': return stat(c).xHat(r.d, 1)
    case 'x̂2': return stat(c).xHat(r.d, 2)
    case 'ŷ': return stat(c).yHat(r.d)
  }
  if (id.startsWith('eng:')) return R.mul(r, R.literal(`1E${ENG_POWER[id.slice(4)]}`, C))
  const old = id.startsWith('conv')
  if (old || id.startsWith('U_')) {
    const k = old ? CONVERSIONS[Number(id.slice(4)) - 1] : UNITS[id]
    const plain = (v: Real) => (old ? decimal(v) : v)
    if (k.k === 'temp') {
      const [t, r95, r59] = [R.int(32, C), R.frac(R.int(9, C), R.int(5, C)), R.frac(R.int(5, C), R.int(9, C))]
      const v = k.from === '°F' ? R.mul(R.sub(r, t), r59) : R.add(R.mul(r, r95), t)
      // Temperatures stay decimal even where lengths and weights give fractions.
      return old ? decimal(v) : R.decimalOnly(v.d)
    }
    return plain((k.inv ? R.div : R.mul)(r, R.literal(k.k, C)))
  }
  throw syntax()
}
/** Unit conversions on the older model give plain decimals. */
const decimal = (v: Real): Real => ({ ...v, f: R.LIT })

const stat = (c: Ctx): Stats => {
  if (!c.stats) throw syntax()
  return c.stats
}

const FULL: Record<Angle, number> = { Deg: 180, Rad: 1, Gra: 200 }
/** Read a value as an angle in another unit. */
function turn(r: Real, from: Angle, c: Ctx): Real {
  if (from === c.angle) return r
  const k = (u: Angle) => (u === 'Rad' ? R.exact(X.PI_EXACT, 0, c.C) : R.int(FULL[u], c.C))
  const [a, b] = [k(c.angle), k(from)]
  const q = R.div(a, b)
  // Keep full precision when only the decimal is available.
  return q.x ? R.mul(r, q) : R.div(R.mul(r, a), b)
}

function binary(op: string, a: Value, b: Value, c: Ctx): Value {
  if (a.k === 'm' || b.k === 'm') {
    if (a.k === 'm' && b.k === 'm') {
      if (op === '+') return V.mAdd(a, b)
      if (op === '-') return V.mAdd(a, V.mMap(b, R.neg))
      if (op === '*' || op === 'imp') return V.mMul(a, b)
    } else if ((op === '*' || op === 'imp') && (a.k === 'r' || b.k === 'r')) {
      const [m, k] = (a.k === 'm' ? [a, b] : [b, a]) as [V.Mat, Real]
      return V.mMap(m, (x) => R.mul(k, x))
    } else if (op === '/' && a.k === 'm' && b.k === 'r') return V.mMap(a, (x) => R.div(x, b))
    throw mathError()
  }
  if (a.k === 'v' || b.k === 'v') {
    if (a.k === 'v' && b.k === 'v') {
      if (op === '+') return V.vAdd(a, b)
      if (op === '-') return V.vAdd(a, V.vMap(b, R.neg))
      if (op === '*' || op === 'imp') return V.cross(a, b)
      if (op === '•') return V.dot(a, b)
    } else if ((op === '*' || op === 'imp') && (a.k === 'r' || b.k === 'r')) {
      const [m, k] = (a.k === 'v' ? [a, b] : [b, a]) as [V.Vct, Real]
      return V.vMap(m, (x) => R.mul(k, x))
    } else if (op === '/' && a.k === 'v' && b.k === 'r') return V.vMap(a, (x) => R.div(x, b))
    throw mathError()
  }
  switch (op) {
    case '+': return V.cAdd(a, b)
    case '-': return V.cAdd(a, V.cNeg(b))
    case '*': case 'imp': return V.cMul(a, b)
    case '/': return V.cDiv(a, b)
    case 'frac': return a.k === 'r' && b.k === 'r' ? R.frac(a, b) : V.cDiv(a, b)
  }
  if (op === 'pow' && a.k === 'c' && b.k === 'r' && R.isInt(b) && b.d.abs().lt(c.wiz ? 1e10 : 401)) {
    let v: Real | V.Cx = R.int(1)
    let sq: Real | V.Cx = a
    for (let i = b.d.abs().toNumber(); i > 0; i = Math.floor(i / 2)) {
      if (i % 2) v = V.cMul(v, sq)
      if (i > 1) sq = V.cMul(sq, sq)
    }
    return b.d.isNeg() ? V.cDiv(R.int(1), v) : v
  }
  const [x, y] = [real(a), real(b)]
  switch (op) {
    case '÷R': return quotient(x, y) ?? R.div(x, y)
    case 'P': return R.permutations(x, y)
    case 'C': return R.combinations(x, y)
    case 'pow': return R.pow(x, y)
    case 'root': return R.root(x, y)
    case '∠':
      if (c.mode !== 'CMPLX') throw syntax()
      return V.polar(x, y, c.angle)
  }
  throw syntax()
}

function call(a: Ast & { n: 'fn' }, c: Ctx): Value {
  const id = SAME[a.id] ?? a.id
  const { args } = a
  if (id === '∫(' || id === 'd/dx(' || id === 'Σ(' || id === 'Π(') return calculus(id, args, c)
  if (id === 'Pol(' || id === 'Rec(') return coords(a, c).a
  if (id.startsWith('S:')) {
    const [from, to] = args.map((x) => (x.n === 'atom' ? x.id.slice(1) : ''))
    const v = c.wiz?.range?.(from, to)
    if (!v?.length) throw mathError()
    if (id === 'S:Min(') return v.reduce((x, y) => (R.cmp(y, x) < 0 ? y : x))
    if (id === 'S:Max(') return v.reduce((x, y) => (R.cmp(y, x) > 0 ? y : x))
    const sum = v.reduce(R.add)
    return id === 'S:Sum(' ? sum : R.div(sum, R.int(v.length))
  }
  const v = args.map((x) => evaluate(x, c))
  const [p] = v
  if (id === 'f(' || id === 'g(') return defined(id[0] as 'f', real(p), c)
  if (id === 'Abs(') return p.k === 'm' ? V.mMap(p, R.abs) : p.k === 'v' ? V.vAbs(p) : V.cAbs(p)
  if (id === 'det(' || id === 'Trn(') {
    if (p.k !== 'm') throw mathError()
    return id === 'det(' ? V.det(p) : V.transpose(p)
  }
  if (id === 'arg(' || id === 'Conjg(') {
    if (c.mode !== 'CMPLX') throw syntax()
    return id === 'arg(' ? V.cArg(scalar(p), c.angle) : V.conj(scalar(p))
  }
  if (c.wiz) {
    if (id === 'AtWt') {
      const e = ELEMENTS[R.isInt(real(p)) ? real(p).d.toNumber() - 1 : -1]
      if (!e) throw argError()
      return R.literal(e.weight.replace(/[[\]]/g, ''), c.C)
    }
    if (id === 'ReP(' || id === 'ImP(') {
      if (c.mode !== 'CMPLX') throw syntax()
      return id === 'ReP(' ? V.re(scalar(p)) : V.im(scalar(p))
    }
    if (id === 'UnitV(' || id === 'Angle(') {
      if (p.k !== 'v') throw mathError()
      if (id === 'UnitV(') return V.vUnit(p)
      const q = v[1]
      if (q.k !== 'v') throw mathError()
      return R.acos(R.div(V.dot(p, q), R.mul(V.vAbs(p), V.vAbs(q))), c.angle)
    }
  }
  const [x, y, z] = v.map(real)
  switch (id) {
    case 'Identity(': {
      if (c.mode !== 'MATRIX') throw syntax()
      if (!R.isInt(x) || x.d.lt(1) || x.d.gt(4)) throw argError()
      const n = x.d.toNumber()
      return V.mat(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => R.int(i === j ? 1 : 0))))
    }
    case 'sin(': return R.sin(x, c.angle)
    case 'cos(': return R.cos(x, c.angle)
    case 'tan(': return R.tan(x, c.angle)
    case 'asin(': return R.asin(x, c.angle)
    case 'acos(': return R.acos(x, c.angle)
    case 'atan(': return R.atan(x, c.angle)
    case 'sinh(': case 'cosh(': case 'tanh(': case 'asinh(': case 'acosh(': case 'atanh(':
      return R.hyp(id.slice(0, -1) as 'sinh', x)
    case 'log(': return y ? R.log(y, x) : R.log(x)
    case 'ln(': return R.ln(x)
    case 'e^(': return R.exp(x)
    case '10^(': return R.exp10(x)
    case '√(': return R.sqrt(x)
    case '³√(': return R.root(R.int(3, c.C), x)
    case 'Int(': return R.trunc(x)
    case 'Intg(': return R.floor(x)
    case 'GCD(': return R.gcd(x, y)
    case 'LCM(': return R.lcm(x, y)
    case 'Rnd(': return R.decimalOnly(roundTo(x.d, c.digits))
    case 'mixed': {
      const f = R.frac(y, z)
      const m = R.add(R.abs(x), f)
      return x.d.isNeg() ? R.neg(m) : m
    }
    case 'RanInt#(': {
      if (!R.isInt(x) || !R.isInt(y) || x.d.gte(y.d) || x.d.abs().gte(1e10) || y.d.abs().gte(1e10)) throw argError()
      return R.int(x.d.toNumber() + Math.floor(c.random() * (y.d.toNumber() - x.d.toNumber() + 1)), c.C)
    }
    case 'P(': case 'Q(': case 'R(':
      stat(c)
      {
        const t = x.d.toNumber()
        return c.wiz ? normFive(id[0] as 'P', t) : { P: normP, Q: normQ, R: normR }[id[0] as 'P'](t)
      }
  }
  throw syntax()
}

/** f(x) or g(x) as registered on the fx-880BTG. */
function defined(name: 'f' | 'g', x: Real, c: Ctx): Value {
  const w = c.wiz!
  const f = w.fns?.[name]
  if (!f) throw new CalcError('Not Defined')
  if ((w.depth ?? 0) > 8) throw new CalcError('Circular ERROR')
  spend(f, c)
  return evaluate(f, { ...c, vars: { ...c.vars, x }, wiz: { ...w, depth: (w.depth ?? 0) + 1 } })
}

// ---------------------------------------------------------------- calculus

const CALCULUS = ['Σ(', 'Π(', '∫(', 'd/dx(']
const WORK = new WeakMap<Ast, number>()
/** What evaluating an expression once costs: functions and powers count, the rest is quick. */
function workOf(a: Ast): number {
  const known = WORK.get(a)
  if (known !== undefined) return known
  const sum = (list: Ast[]) => list.reduce((s, x) => s + workOf(x), 0)
  let w = 0.05
  if (a.n === 'neg' || a.n === 'post') w += workOf(a.a)
  else if (a.n === 'dms') w += sum(a.p)
  else if (a.n === 'bin') w += (a.op === 'pow' || a.op === 'root' ? 1 : 0) + workOf(a.a) + workOf(a.b)
  // What is under another Σ or ∫ is counted there.
  else if (a.n === 'fn') w += CALCULUS.includes(a.id) ? sum(a.args.slice(1)) : 1 + sum(a.args)
  WORK.set(a, w)
  return w
}
function spend(a: Ast, c: Ctx) {
  c.budget.pool.work -= workOf(a) * (c.C === R.D15 ? 1 : c.C === R.D23 ? 2 : 3)
  if (c.budget.pool.work < 0) throw new CalcError('Time Out')
}

/** f as a function of X. */
export function fnOf(f: Ast, c: Ctx, name: VarName = xName(c)): (x: Real) => Real {
  const vars = { ...c.vars }
  const k: Ctx = { ...c, vars }
  return (x) => {
    if (--c.budget.left < 0) throw new CalcError('Time Out')
    spend(f, c)
    vars[name] = x
    return real(evaluate(f, k))
  }
}

function calculus(id: string, args: Ast[], c: Ctx): Value {
  if (c.mode === 'BASE-N' || (!c.wiz && (c.mode === 'TABLE' || (c.mode !== 'COMP' && (id === '∫(' || id === 'd/dx('))))) throw syntax()
  if (id === 'Σ(' || id === 'Π(') {
    const [a, b] = args.slice(1).map((x) => real(evaluate(x, c)))
    if (!R.isInt(a) || !R.isInt(b) || a.d.gt(b.d) || a.d.abs().gte(1e10) || b.d.abs().gte(1e10)) throw mathError()
    const f = fnOf(args[0], c)
    let s = R.int(id === 'Σ(' ? 0 : 1, c.C)
    for (let k = a.d.toNumber(); k <= b.d.toNumber(); k++) s = (id === 'Σ(' ? R.add : R.mul)(s, f(R.int(k, c.C)))
    return s
  }
  const [a, b, t] = args.slice(1).map((x) => real(evaluate(x, c)))
  // The fx-880BTG works to more digits and lets the user ask for more.
  const fine = c.C === R.D23
  if (fine && [id === 'd/dx(' ? b : t].some((x) => x && x.d.lt('1e-22'))) throw mathError()
  if (id === 'd/dx(') {
    if (b && b.d.lte(0)) throw mathError()
    return derivative(args[0], a, c)
  }
  if (t && t.d.lte(0)) throw mathError()
  return integral(args[0], a, b, t ? t.d.toNumber() : fine ? 1e-10 : 1e-5, c)
}

export function derivative(f: Ast, at: Real, c: Ctx, name: VarName = xName(c)): Real {
  const C = R.D34
  const g = fnOf(f, { ...c, C }, name)
  const x = R.lift(at, C).d
  const h = Decimal.max(x.abs(), 1).times('1e-6')
  const y = (k: number) => g(R.real(new C(x.plus(h.times(k))), 0, C)).d
  const [p1, m1, p2, m2] = [y(1), y(-1), y(2), y(-2)]
  // Five-point central difference: the error is of order h⁴.
  const d = p1.minus(m1).times(8).minus(p2.minus(m2)).div(h.times(12))
  const size = Decimal.max(p1.abs(), m1.abs(), p2.abs(), m2.abs())
  if (d.abs().lte(size.times('1e-24'))) return R.int(0)
  return snap(short(d), 1e-14)
}

/** Round to the digits this calculator keeps. */
const short = (d: Decimal): Decimal => new (R.base())(d).toSignificantDigits(R.base().precision)

/** Attach an exact form to a numerically computed value when one fits. */
function snap(d: Decimal, tol: number): Real {
  const x = R.recognise(d, tol)
  return x ? { ...R.exact(x), f: R.LIT } : R.real(new (R.base())(d), R.LIT)
}

const XK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.58608723546769113029414483825873, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0]
const WK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.16900472663926790282829543337, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714]
const WG = [0.129484966168869693270611432679082, 0.27970539148927666790146777142378, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327]

/** Adaptive 7/15-point Gauss-Kronrod quadrature. */
function integral(fa: Ast, a: Real, b: Real, tol: number, c: Ctx): Real {
  if (a.d.eq(b.d)) return R.int(0)
  const f = fnOf(fa, c)
  const [lo, hi] = [a.d, b.d]
  const rule = (p: Decimal, q: Decimal) => {
    const m = p.plus(q).div(2)
    const h = q.minus(p).div(2)
    const at = (t: number) => f(R.real(new (R.base())(m.plus(h.times(t))))).d
    let k: Decimal = new R.D34(0)
    let g: Decimal = new R.D34(0)
    let s = 0
    XK.forEach((t, i) => {
      const v = t ? [at(-t), at(t)] : [at(0)]
      for (const y of v) {
        k = k.plus(new R.D34(y).times(WK[i]))
        if (i % 2) g = g.plus(new R.D34(y).times(WG[(i - 1) / 2]))
        s += Math.abs(y.toNumber()) * WK[i]
      }
    })
    const w = Math.abs(h.toNumber())
    return { p, q, v: k.times(h), err: k.minus(g).abs().toNumber() * w, abs: s * w }
  }
  const started = { left: c.budget.left, work: c.budget.pool.work }
  const parts = [rule(lo, hi)]
  for (;;) {
    const err = parts.reduce((s, x) => s + x.err, 0)
    const size = parts.reduce((s, x) => s + x.abs, 0)
    const used = started.left - c.budget.left
    // Aim well beyond the requested tolerance, but settle for it once enough work is done.
    if (err <= 1e-11 * size || err === 0 || ((used > 2500 || started.work - c.budget.pool.work > 20000) && err <= tol)) {
      const v = parts.reduce((s, x) => s.plus(x.v), new R.D34(0) as Decimal)
      if (v.abs().lte(size * 1e-14)) return R.int(0)
      return snap(short(v), 3e-13)
    }
    if (used > 12000) throw new CalcError('Time Out')
    parts.sort((x, y) => x.err - y.err)
    const w = parts.pop()!
    const m = w.p.plus(w.q).div(2)
    if (m.eq(w.p) || m.eq(w.q)) throw new CalcError('Time Out')
    parts.push(rule(w.p, m), rule(m, w.q))
  }
}

export interface SolveResult {
  x: Real
  /** Left side minus right side at the solution. */
  diff: Real
  converged: boolean
}
/** Newton's method on lhs - rhs = 0. */
export function solve(lhs: Ast, rhs: Ast | undefined, name: VarName, start: Real, c: Ctx, rounds = 60): SolveResult {
  const C = R.D34
  const wide: Ctx = { ...c, C }
  const l = fnOf(lhs, wide, name)
  const r = rhs && fnOf(rhs, wide, name)
  const f = (x: Decimal): Decimal => {
    const v = R.real(new C(x), 0, C)
    return r ? l(v).d.minus(r(v).d) : l(v).d
  }
  const fail = () => new CalcError("Can't Solve")
  const safe = (x: Decimal) => {
    try {
      return f(x)
    } catch (e) {
      if (e instanceof CalcError && e.kind === 'Math ERROR') return undefined
      throw e
    }
  }
  let x: Decimal = new C(start.d)
  let y = safe(x)
  if (!y) {
    x = x.plus('0.1')
    y = safe(x)
    if (!y) throw fail()
  }
  let done = y.isZero()
  for (let i = 0; i < rounds && !done; i++) {
    const h: Decimal = Decimal.max(x.abs(), '1e-3').times('1e-11')
    const [p, m] = [safe(x.plus(h)), safe(x.minus(h))]
    const slope: Decimal | undefined = p && m ? p.minus(m).div(h.times(2)) : p ? p.minus(y).div(h) : m ? y.minus(m).div(h) : undefined
    if (!slope) throw fail()
    if (slope.isZero()) {
      // Flat spot: step aside and try again.
      x = x.plus(Decimal.max(x.abs(), 1).times('0.1'))
      y = safe(x)
      if (!y) throw fail()
      continue
    }
    let dx: Decimal = y.div(slope).neg()
    let nx = x.plus(dx)
    let ny = nx.abs().lt('1e99') ? safe(nx) : undefined
    for (let k = 0; !ny && k < 40; k++) {
      dx = dx.div(2)
      nx = x.plus(dx)
      ny = safe(nx)
    }
    if (!ny) throw fail()
    done = ny.isZero() || dx.abs().lte(nx.abs().times('1e-17')) || (nx.abs().lt('1e-30') && ny.abs().lt('1e-30'))
    x = nx
    y = ny
  }
  let root: Decimal = short(x)
  if (root.abs().lt('1e-20')) root = new (R.base())(0)
  // Prefer a nearby round number when it satisfies the equation at least as well.
  const neat = root.toSignificantDigits(11)
  if (done && !neat.eq(root)) {
    const e = safe(new C(neat))
    if (e && e.abs().lte('1e-30')) root = neat
  }
  const v = R.withInt(R.real(root, R.LIT))
  const at = (g: Ast) => real(evaluate(g, { ...c, vars: { ...c.vars, [name]: v } }))
  return { x: v, diff: rhs ? R.sub(at(lhs), at(rhs)) : at(lhs), converged: done }
}

// ---------------------------------------------------------------- BASE-N

const RADIX: Record<string, number> = { d: 10, h: 16, b: 2, o: 8, DEC: 10, HEX: 16, BIN: 2, OCT: 8 }

/** Bring a whole number into the range of the current base: 32 bits, but 16 for binary on the older model. */
function fit(n: bigint, base: Base, wide = false): bigint {
  const lim = base === 'BIN' && !wide ? 1n << 15n : 1n << 31n
  if (n >= lim || n < -lim) throw mathError()
  return n
}
const wrap = (n: bigint, base: Base, wide = false) => BigInt.asIntN(base === 'BIN' && !wide ? 16 : 32, n)

export function evalBase(a: Ast, c: Ctx): bigint {
  return guard(a, () => stepBase(a, c))
}
function stepBase(a: Ast, c: Ctx): bigint {
  const b = c.base
  const w = !!c.wiz
  switch (a.n) {
    case 'base': {
      const radix = RADIX[a.base ?? b]
      const ok = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[\dA-F]+$/ }[radix]!
      if (!ok.test(a.s)) throw syntax()
      const n = BigInt({ 2: '0b', 8: '0o', 10: '', 16: '0x' }[radix] + a.s)
      if (radix === 10) return fit(n, b, w)
      // Bit patterns above the sign bit are negative numbers.
      if (n >> (radix === 2 && !w ? 16n : 32n)) throw mathError()
      return fit(BigInt.asIntN(radix === 2 && !w ? 16 : 32, n), b, w)
    }
    case 'atom': {
      const v = a.id === 'Ans' ? c.ans : /^v[A-Za-z]$/.test(a.id) ? c.vars[a.id[1] as VarName] : undefined
      if (!v) throw syntax()
      return fit(BigInt(real(v).d.trunc().toFixed(0)), b, w)
    }
    case 'neg':
      return fit(-evalBase(a.a, c), b, w)
    case 'fn': {
      const x = evalBase(a.args[0], c)
      if (a.id === 'Not(') return wrap(~x, b, w)
      if (a.id === 'Neg(') return fit(-x, b, w)
      throw syntax()
    }
    case 'bin': {
      const [x, y] = [evalBase(a.a, c), evalBase(a.b, c)]
      switch (a.op) {
        case '+': return fit(x + y, b, w)
        case '-': return fit(x - y, b, w)
        case '*': case 'imp': return fit(x * y, b, w)
        case '/':
          if (y === 0n) throw mathError()
          return fit(x / y, b, w)
        case 'and': return x & y
        case 'or': return x | y
        case 'xor': return x ^ y
        case 'xnor': return wrap(~(x ^ y), b, w)
      }
    }
  }
  throw syntax()
}
/** Zero-padded digits as shown on the screen. */
export function baseText(n: bigint, base: Base, wide = false): string {
  if (base === 'DEC') return n.toString()
  const bits = base === 'BIN' && !wide ? 16 : 32
  const w = { HEX: 8, BIN: bits, OCT: 11 }[base]
  return BigInt.asUintN(bits, fit(n, base, wide)).toString(RADIX[base]).toUpperCase().padStart(w, '0')
}
