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
  /** Cannot be chosen now, drawn in grey. */
  off?: boolean
  /** Small picture in front, in Math Box. */
  icon?: 'dice' | 'coin' | 'line' | 'circle'
}
export interface FormField {
  label: string
  value: Row
  on?: boolean
  /** Between label and value; a colon when left out. */
  sep?: string
  /** Leads to a menu. */
  more?: boolean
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
    /** ◀ and ▶ move the decimal point of the result (fx-880BTG). */
    eng?: boolean
    /** Name of the app, at the bottom of an empty screen. */
    foot?: string[]
    /** Value being asked for by CALC or SOLVE. */
    bar?: { label: string; value: Row; cursor?: Cursor }
  }
  | {
    k: 'list'
    title: string[]
    /** Values above the choices, as when SOLVE asks whether to go on. */
    pairs?: { label: string; value: Row }[]
    rows: ListCell[][]
    small: boolean
    /** The choices stand at the bottom of the screen. */
    bottom?: boolean
    scroll?: Scroll
    foot?: string[]
  }
  | { k: 'icons'; icons: { app: App; key?: string; name: string }[]; cur: number; cols: number; scroll?: Scroll; foot?: string }
  | {
    k: 'form'
    title: string[]
    fields: FormField[]
    /** Characters set aside for the labels. */
    pad: number
    /** Labels start one character in from the left. */
    indent?: boolean
    button?: { text: string; on: boolean; off?: boolean }
    scroll?: Scroll
    cursor?: Cursor
  }
  | { k: 'values'; title?: string; rows: { label: string; value: Row; on?: boolean; lock?: boolean }[]; cols: number; scroll?: Scroll; /** Labels at the left edge and values at the right. */ spread?: boolean }
  | {
    k: 'grid'
    style: 'bars' | 'matrix' | 'sheet'
    corner?: string
    cols: string[]
    rows: { label: string; cells: string[] }[]
    /** The current cell; −1 on screens that are only looked at. */
    cur: { r: number; c: number }
    side?: string[]
    /** Message in place of the value, such as f(x)/g(x):None. */
    foot?: string
    /** Value or formula of the current cell. */
    value: Row
    /** Name of the current cell, in the spreadsheet. */
    at?: string
    expr: Row
    cursor?: Cursor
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
  | { k: 'solution'; title: string[]; label: string; result?: View; text?: string; pan?: number; eng?: boolean }
  | { k: 'text'; lines: string[]; small?: boolean; right?: boolean }
  | { k: 'error'; kind: ErrorKind }
  | { k: 'elements'; z: number; symbol: string; weight: string }
  | {
    k: 'line'
    items: LinePiece[]
    /** The value in the middle and the distance between two marks; eight marks either way. */
    center: number
    scale: number
    /** Numbers under the axis: at both ends and in the middle. */
    labels: Row[]
    /** The selected line in words. */
    text: Row
  }
  | {
    k: 'circle'
    kind: 'Unit Circle' | 'Half Circle' | 'Clock'
    /** Angles in degrees; the selected one is drawn bold. */
    rays: { deg: number; on: boolean }[]
    /** Name of the selected angle. */
    label: string
    /** The time, on the clock. */
    time?: string
    rows: { label: string; value: Row }[]
    /** The selected angle itself. */
    foot?: { label: string; value: Row }
    scroll?: Scroll
  }
  | { k: 'qr'; bits: string[]; text: string; page: number; pages: number; lines?: string[] }
  | { k: 'contrast'; level: number }

/** One stretch of a number line. */
export interface LinePiece {
  /** Axis A, B or C. */
  row: number
  from?: number
  to?: number
  /** Whether the end itself belongs to it. */
  closedFrom?: boolean
  closedTo?: boolean
  on: boolean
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
  /** Whether there is a value to store right now (fx-880BTG). */
  canStore?(): boolean
  /** False on screens where typing a number or a function makes no sense. */
  typing?: boolean
}
