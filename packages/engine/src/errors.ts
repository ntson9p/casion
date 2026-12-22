/** Errors the calculator itself reports, named as on its screen. */
export type ErrorKind =
  | 'Math ERROR'
  | 'Syntax ERROR'
  | 'Stack ERROR'
  | 'Argument ERROR'
  | 'Dimension ERROR'
  | 'Variable ERROR'
  | "Can't Solve"
  | 'Insufficient MEM'
  | 'Time Out'
  | 'Cannot Solve'
  | 'Range ERROR'
  | 'Circular ERROR'
  | 'Memory ERROR'
  | 'No Operator'
  | 'Not Defined'

export class CalcError extends Error {
  readonly kind: ErrorKind
  /** Where in the input the problem was found, when known. */
  at?: ErrorPos
  constructor(kind: ErrorKind, at?: ErrorPos) {
    super(kind)
    this.kind = kind
    this.at = at
  }
}

/** A position in the input tree: the path of (node, slot) pairs and the index in that row. */
export interface ErrorPos {
  path: [number, number][]
  pos: number
}

export const mathError = () => new CalcError('Math ERROR')
export const argError = () => new CalcError('Argument ERROR')
export const dimError = () => new CalcError('Dimension ERROR')
