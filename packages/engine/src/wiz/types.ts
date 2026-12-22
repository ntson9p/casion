/** Shared by the fx-580VN X and the fx-880BTG: settings, screens, and what a screen must be able to do. */
import type { Angle } from '../real.ts'
import type { Digits } from '../display.ts'
import type { Cursor } from '../editor.ts'
import type { ErrorKind } from '../errors.ts'
import type { View } from '../format.ts'
import type { Row, VarName } from '../tokens.ts'

export type App =
  | 'Calculate' | 'Complex' | 'Base-N' | 'Matrix' | 'Vector' | 'Statistics' | 'Distribution' | 'Table' | 'Equation' | 'Inequality' | 'Verify' | 'Ratio' | 'Spreadsheet' | 'Math Box'

export type Io = 'MathI/MathO' | 'MathI/DecimalO' | 'LineI/LineO' | 'LineI/DecimalO'
export interface WizSettings {
  io: Io
  angle: Angle
  digits: Digits
  /** Results with engineer symbols such as k and μ. */
  engSym: boolean
  mixed: boolean
  complex: 'a+bi' | 'r∠θ'
  /** Frequency column in Statistics. */
  freq: boolean
  /** Complex roots of polynomials. */
  eqComplex: boolean
  /** Which functions a table shows. */
  table: 'f' | 'g' | 'fg'
  recurring: boolean
  comma: boolean
  separator: boolean
  lang: 'en' | 'vi'
  contrast: number
  /** Minutes until the calculator switches itself off. */
  autoOff: 10 | 60
  qr: 3 | 11
  verify: boolean
}
export const WIZ_DEFAULTS: WizSettings = {
  io: 'MathI/MathO', angle: 'Deg', digits: { mode: 'Norm', n: 1 }, engSym: false, mixed: false, complex: 'a+bi', freq: false, eqComplex: true, table: 'fg',
  recurring: true, comma: false, separator: false, lang: 'en', contrast: 5, autoOff: 10, qr: 11, verify: false,
}

/** A menu entry as drawn. */
export interface ListCell {
  text: string
  /** 580: the digit or letter that picks it. */
  key?: string
  /** 880: round button, filled when chosen. */
  radio?: boolean
  /** 880: ▶ for a submenu. */
  more?: boolean
  /** Selected, drawn in reverse. */
  on?: boolean
}
export interface Scroll {
  /** First line shown, lines shown, and all lines. */
  at: number
  show: number
  of: number
}
export interface GridCell {
  text: string
  /** Sign written in front of the cell, as in 2x²−3x. */
  sign?: '+' | '-' | ' '
}
export type WizScreen =
  | { k: 'off' }
  | {
    k: 'calc'
    /** Text in front of the input, such as f(x)=. */
    title?: string
    /** Line above the input: the number base. */
    head?: string
    math: boolean
    /** Earlier calculations still on the screen in Line input. */
    above?: { expr: Row; result: View }[]
    expr: Row
    cursor?: Cursor
    /** Shape of the cursor. */
    shape?: 'bar' | 'over' | 'insert' | 'full'
    result?: View
    /** How far the result is scrolled sideways, in characters. */
    pan?: number
    /** Name of the app, at the bottom of an empty screen. */
    foot?: string[]
    /** Value being asked for by CALC or SOLVE. */
    bar?: { label: string; value: Row; cursor?: Cursor }
  }
  | { k: 'list'; title: string[]; rows: ListCell[][]; small: boolean; scroll?: Scroll; foot?: string[] }
  | { k: 'icons'; icons: { app: App; key?: string; name: string }[]; cur: number; cols: number; scroll?: Scroll; foot?: string }
  | { k: 'form'; title: string; fields: { label: string; value: Row; on?: boolean }[]; button?: { text: string; on: boolean }; scroll?: Scroll; cursor?: Cursor }
  | { k: 'values'; title?: string; rows: { label: string; value: Row; on?: boolean; lock?: boolean }[]; cols: number; scroll?: Scroll }
  | {
    k: 'grid'
    style: 'bars' | 'matrix' | 'sheet'
    corner?: string
    cols: string[]
    rows: { label: string; cells: string[] }[]
    cur: { r: number; c: number }
    side?: string[]
    /** Value or formula of the current cell. */
    value: Row
    /** Name of the current cell, in the spreadsheet. */
    at?: string
    expr: Row
    cursor?: Cursor
    /** Cells marked as a block. */
    block?: { r0: number; c0: number; r1: number; c1: number }
  }
  | {
    k: 'coef'
    title?: string
    brace: boolean
    /** Underlined cells, as in the ratio editor. */
    under: boolean
    rows: { cells: GridCell[]; after: string[]; before?: string }[]
    cur: { r: number; c: number }
    value: Row
    expr: Row
    cursor?: Cursor
  }
  | { k: 'solution'; title: string[]; label: string; result?: View; text?: string; pan?: number }
  | { k: 'text'; lines: string[]; small?: boolean; right?: boolean }
  | { k: 'error'; kind: ErrorKind }
  | { k: 'elements'; z: number }
  | { k: 'dice'; faces: number[][]; n: number; of: number; sum?: string }
  | { k: 'coins'; heads: number[]; coins: number; n: number; of: number }
  | { k: 'line'; items: LinePiece[]; from: number; to: number; scale: number; labels: string[]; unit: number }
  | { k: 'circle'; kind: 'Unit Circle' | 'Half Circle' | 'Clock'; angle: number; label: string; rows: { label: string; value: Row }[]; more?: boolean }
  | { k: 'qr'; bits: string[]; text: string; page: number; pages: number }

/** One stretch of a number line. */
export interface LinePiece {
  row: number
  from?: number
  to?: number
  /** Whether the end itself belongs to it. */
  closedFrom?: boolean
  closedTo?: boolean
}

export interface WizDisplay {
  model: 'fx-580VN X' | 'fx-880BTG'
  screen: WizScreen
  /** S A M STO Math D R G FIX SCI E 𝑖 ∠ ✓ ▼ ▲ ◀ ▶ Disp */
  indicators: string[]
  comma: boolean
  separator: boolean
  lang: 'en' | 'vi'
  contrast: number
}

export interface Ui {
  act(a: string): void
  screen(): WizScreen
  marks?(): string[]
  /** Settings changed while this screen is open. */
  refresh?(): void
  store?(v: VarName): void
  /** False on screens where typing a number or a function makes no sense. */
  typing?: boolean
}
