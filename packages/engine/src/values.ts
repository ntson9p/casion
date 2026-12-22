/** Complex numbers, matrices and vectors built on calculator reals. */
import * as R from './real.ts'
import type { Real } from './real.ts'
import { dimError, mathError } from './errors.ts'

export interface Cx { k: 'c'; re: Real; im: Real }
export interface Mat { k: 'm'; v: Real[][] }
export interface Vct { k: 'v'; v: Real[] }
export type Value = Real | Cx | Mat | Vct

export const cx = (re: Real, im: Real): Real | Cx => (R.isZero(im) ? re : { k: 'c', re, im })
export const re = (v: Real | Cx): Real => (v.k === 'c' ? v.re : v)
export const im = (v: Real | Cx): Real => (v.k === 'c' ? v.im : R.int(0))

type N = Real | Cx
export const cAdd = (a: N, b: N): N => cx(R.add(re(a), re(b)), R.add(im(a), im(b)))
export const cNeg = (a: N): N => (a.k === 'c' ? cx(R.neg(a.re), R.neg(a.im)) : R.neg(a))
export const conj = (a: N): N => (a.k === 'c' ? cx(a.re, R.neg(a.im)) : a)
export function cMul(a: N, b: N): N {
  if (a.k === 'r' && b.k === 'r') return R.mul(a, b)
  return cx(R.sub(R.mul(re(a), re(b)), R.mul(im(a), im(b))), R.add(R.mul(re(a), im(b)), R.mul(im(a), re(b))))
}
const norm2 = (a: Cx) => R.add(R.mul(a.re, a.re), R.mul(a.im, a.im))
export function cDiv(a: N, b: N): N {
  if (b.k === 'r') return a.k === 'r' ? R.div(a, b) : cx(R.div(a.re, b), R.div(a.im, b))
  const n = cMul(a, conj(b))
  const d = norm2(b)
  return cx(R.div(re(n), d), R.div(im(n), d))
}
export const cAbs = (a: N): Real => (a.k === 'c' ? R.sqrt(norm2(a)) : R.abs(a))
export const cArg = (a: N, u: R.Angle): Real => R.atan2(im(a), re(a), u)
export const polar = (r: Real, t: Real, u: R.Angle): N => cx(R.mul(r, R.cos(t, u)), R.mul(r, R.sin(t, u)))

// ---------------------------------------------------------------- matrices

export const mat = (v: Real[][]): Mat => ({ k: 'm', v })
const same = (a: Mat, b: Mat) => {
  if (a.v.length !== b.v.length || a.v[0].length !== b.v[0].length) throw dimError()
}
export const mAdd = (a: Mat, b: Mat): Mat => {
  same(a, b)
  return mat(a.v.map((r, i) => r.map((x, j) => R.add(x, b.v[i][j]))))
}
export const mMap = (a: Mat, f: (x: Real) => Real): Mat => mat(a.v.map((r) => r.map(f)))
export function mMul(a: Mat, b: Mat): Mat {
  if (a.v[0].length !== b.v.length) throw dimError()
  return mat(a.v.map((r) => b.v[0].map((_, j) => r.map((x, k) => R.mul(x, b.v[k][j])).reduce(R.add))))
}
export const transpose = (a: Mat): Mat => mat(a.v[0].map((_, j) => a.v.map((r) => r[j])))
const minor = (v: Real[][], i: number, j: number) => v.filter((_, r) => r !== i).map((r) => r.filter((_, c) => c !== j))
function detOf(v: Real[][]): Real {
  if (v.length === 1) return v[0][0]
  return v[0].map((x, j) => (j % 2 ? R.neg : (y: Real) => y)(R.mul(x, detOf(minor(v, 0, j))))).reduce(R.add)
}
export function det(a: Mat): Real {
  if (a.v.length !== a.v[0].length) throw dimError()
  return detOf(a.v)
}
export function mInv(a: Mat): Mat {
  const d = det(a)
  if (R.isZero(d)) throw mathError()
  if (a.v.length === 1) return mat([[R.inv(d)]])
  return mat(a.v.map((r, i) => r.map((_, j) => {
    const m = R.div(detOf(minor(a.v, j, i)), d)
    return (i + j) % 2 ? R.neg(m) : m
  })))
}

// ---------------------------------------------------------------- vectors

export const vct = (v: Real[]): Vct => ({ k: 'v', v })
const sameLen = (a: Vct, b: Vct) => {
  if (a.v.length !== b.v.length) throw dimError()
}
export const vAdd = (a: Vct, b: Vct): Vct => {
  sameLen(a, b)
  return vct(a.v.map((x, i) => R.add(x, b.v[i])))
}
export const vMap = (a: Vct, f: (x: Real) => Real): Vct => vct(a.v.map(f))
export const dot = (a: Vct, b: Vct): Real => {
  sameLen(a, b)
  return a.v.map((x, i) => R.mul(x, b.v[i])).reduce(R.add)
}
export function cross(a: Vct, b: Vct): Vct {
  sameLen(a, b)
  const [x, y] = [a, b].map(({ v }) => (v.length === 2 ? [...v, R.int(0)] : v))
  const m = (i: number, j: number) => R.sub(R.mul(x[i], y[j]), R.mul(x[j], y[i]))
  return vct([m(1, 2), m(2, 0), m(0, 1)])
}
export const vAbs = (a: Vct): Real => R.sqrt(dot(a, a))
export function vUnit(a: Vct): Vct {
  const n = vAbs(a)
  if (R.isZero(n)) throw mathError()
  return vMap(a, (x) => R.div(x, n))
}
