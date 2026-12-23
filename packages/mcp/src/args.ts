/** What the tools take and give back, the same for every model. */
import { MODELS } from '@casion/engine'
import type { Drive, Num } from './drive.ts'

export type Entry = string | number
export type Angle = 'degrees' | 'radians' | 'gradians'
export const ANGLE_NAME = { Deg: 'degrees', Rad: 'radians', Gra: 'gradians' } as const satisfies Record<string, Angle>
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'Z', 'M'] as const
export type Letter = (typeof LETTERS)[number]
export type Variables = Partial<Record<Letter, Entry>>

export interface Calculate { expression: string; angle?: Angle; complex?: boolean; variables?: Variables; decimal_places?: number; significant_digits?: number; calculator_id?: string }
export interface Equation { equation: string; variable?: Letter; start?: Entry; variables?: Variables; angle?: Angle }
export interface System { equations: Entry[][] }
export interface Polynomial { coefficients: Entry[] }
export const RELATIONS = ['>', '<', '>=', '<='] as const
export interface Inequality { coefficients: Entry[]; relation: (typeof RELATIONS)[number] }
export interface Proportion { a: Entry; b: Entry; c?: Entry; d?: Entry }
export const REGRESSIONS = ['linear', 'quadratic', 'logarithmic', 'exponential_e', 'exponential_ab', 'power', 'inverse'] as const
export type Regression = (typeof REGRESSIONS)[number]
export interface Statistics { x: Entry[]; y?: Entry[]; frequency?: Entry[]; regression?: Regression; estimate_y_for_x?: Entry[]; estimate_x_for_y?: Entry[] }
export interface Table { f: string; g?: string; start: Entry; end: Entry; step?: Entry; angle?: Angle }
export interface Matrices { A: Entry[][]; B?: Entry[][]; C?: Entry[][]; D?: Entry[][]; expression: string }
export interface Vectors { A: Entry[]; B?: Entry[]; C?: Entry[]; D?: Entry[]; expression: string; angle?: Angle }
export const BASES = ['decimal', 'hexadecimal', 'binary', 'octal'] as const
export type BaseName = (typeof BASES)[number]
export interface Bases { expression: string; base?: BaseName }
export const DIST_KINDS = ['normal_density', 'normal_between', 'normal_inverse', 'binomial_exactly', 'binomial_at_most', 'poisson_exactly', 'poisson_at_most'] as const
export type DistKind = (typeof DIST_KINDS)[number]
export type DistParam = 'x' | 'lower' | 'upper' | 'area' | 'sigma' | 'mu' | 'n' | 'p'
export type Distribution = { kind: DistKind } & Partial<Record<DistParam, Entry>>
export interface Check { statement: string; variables?: Variables; angle?: Angle }

export type Named = Num & { name: string }
type Out<T> = T & { model: string; keys: string; calculator_id: string }
export type Calculated = Out<{ entered: string; result: string; forms?: string[]; decimal: string; angle_unit: string }>
export type Solved = Out<{ equation: string; variable: string; solution: string; decimal: string; left_minus_right: string; note: string }>
export type Solutions = Out<{ solutions: Named[]; message?: string }>
export interface Point { kind: 'minimum' | 'maximum'; x: Num; y: Num }
export type Roots = Out<{ roots: Named[]; vertex?: Point; turning_points?: Point[] }>
export type Range = Out<{ solution: string; decimal?: string }>
export type Fourth = Out<{ x: Num; message?: string }>
type Values = Record<string, string | null>
export interface Estimate { for: string; estimates: string[] }
export type Summary = Out<{ summary: Values; regression?: Values; estimated_y?: Estimate[]; estimated_x?: Estimate[] }>
export type Rows = Out<{ rows: { x: string; f: string | null; g?: string | null }[] }>
export type Linear = Out<{ number?: Num; matrix?: Num[][]; vector?: Num[] }>
export type InBases = Out<Record<BaseName, string | null>>
export type Probability = Out<{ result: string }>
export type Verdict = Out<{ statement: string; result: boolean }>

export const done = <T extends object>(d: Drive, r: T): Out<T> => ({ ...r, model: MODELS[d.model].name, keys: d.keyText(), calculator_id: d.s.id })
export const FORMULA: Record<Regression, string> = { linear: 'y=A+BX', quadratic: 'y=A+BX+CX²', logarithmic: 'y=A+B·ln X', exponential_e: 'y=A·e^(BX)', exponential_ab: 'y=A·B^X', power: 'y=A·X^B', inverse: 'y=A+B/X' }
/** In the matrix and vector tools A, B, C and D name the matrices or vectors themselves. */
export const named = (e: string, kind: 'Mat' | 'Vct') => e.replace(/(?<![A-Za-z])([A-D])(?![A-Za-z(])/g, `${kind}$1`)
export const NOTE = 'One numerical solution, the one found from this start. An equation may have others: try other starts.'
