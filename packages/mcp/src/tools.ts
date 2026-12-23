/** The tools as functions: checks what was asked, chooses the model, and has it worked out there. No MCP in here. */
import { MODELS, MODEL_IDS, Session, SessionError, makeRoom, type Fx580, type Fx880, type ModelId } from '@casion/engine'
import * as Classic from './classic.ts'
import * as Newer from './newer.ts'
import { Drive, ToolError } from './drive.ts'
import { done, type Bases, type Calculate, type Check, type Distribution, type DistParam, type Entry, type Equation, type Inequality, type Matrices, type Polynomial, type Proportion, type Statistics, type System, type Table, type Variables, type Vectors } from './args.ts'

export type ModelName = 'fx-570VN PLUS' | 'fx-580VN X' | 'fx-880BTG'
export const MODEL_NAMES = MODEL_IDS.map((id) => MODELS[id].name) as [ModelName, ...ModelName[]]
export const idOf = (name: ModelName | undefined): ModelId | undefined => MODEL_IDS.find((id) => MODELS[id].name === name)
type On<T> = T & { model?: ModelName }

/**
 * The model for a problem: the one asked for, or the fx-570VN PLUS with the fx-580VN X for what is too large for it.
 * `more` says what makes it too large.
 */
function choose(a: { model?: ModelName }, more?: string | false): ModelId {
  const id = idOf(a.model)
  if (id === '570' && more) throw new ToolError(`The fx-570VN PLUS cannot take ${more}. Use model "fx-580VN X" or "fx-880BTG".`)
  return id ?? (more ? '580' : '570')
}
const run = <A extends { model?: ModelName }, R>(a: A, more: string | false | undefined, old: (a: A) => R, newer: (a: A, id: Newer.NewModel) => R): R => {
  const id = choose(a, more)
  return id === '570' ? old(a) : newer(a, id)
}
const usesZ = (v: Variables | undefined, target?: string): string | false => (v?.Z !== undefined || target === 'Z') && 'the variable Z'

export function calculate(a: On<Calculate>) {
  const more = usesZ(a.variables)
  if (!a.calculator_id) return run(a, more, Classic.calculate, Newer.calculate)
  // Going on from an earlier calculator means staying on its model.
  const id = modelOfId(a.calculator_id)
  // STO is a calculation of its own; only the variable list of the fx-880BTG leaves Ans alone.
  if (id !== '880' && Object.keys(a.variables ?? {}).length && /(?<![a-z])(pre)?ans(?![a-z])/i.test(a.expression)) throw new ToolError('Giving variables their values replaces Ans on this calculator. Write the values in the expression itself, and leave out "variables".')
  if (a.model && idOf(a.model) !== id) throw new ToolError(`This calculator_id belongs to an ${MODELS[id].name}. Leave out "model", or leave out "calculator_id" to start on the ${a.model}.`)
  return run({ ...a, model: MODELS[id].name as ModelName }, more, Classic.calculate, Newer.calculate)
}
function modelOfId(id: string): ModelId {
  try {
    return Session.modelOf(id)
  } catch (e) {
    throw e instanceof SessionError ? new ToolError(e.message) : e
  }
}
export const solveEquation = (a: On<Equation>) => run(a, usesZ(a.variables, a.variable), Classic.solveEquation, Newer.solveEquation)

/** Whether a statement is true: only the newer models can say. */
export const verify = (a: On<Check>) => Newer.verify(a, choose(a, 'statements to check') as Newer.NewModel)

export function solveLinearSystem(a: On<System>) {
  const n = a.equations.length
  if (a.equations.some((e) => e.length !== n + 1)) throw new ToolError(`${n} equations in ${n} unknowns need ${n + 1} numbers each: the coefficients, then the right-hand side.`)
  return run(a, n > 3 && 'four unknowns', Classic.solveLinearSystem, Newer.solveLinearSystem)
}
export const solvePolynomial = (a: On<Polynomial>) => run(a, a.coefficients.length > 4 && 'degree 4', Classic.solvePolynomial, Newer.solvePolynomial)
export const solveInequality = (a: On<Inequality>) => run(a, a.coefficients.length > 4 && 'degree 4', Classic.solveInequality, Newer.solveInequality)
export function solveProportion(a: On<Proportion>) {
  if ((a.c === undefined) === (a.d === undefined)) throw new ToolError('Give exactly one of c and d. The other one is the unknown X.')
  return run(a, false, Classic.solveProportion, Newer.solveProportion)
}

export function statistics(a: On<Statistics>) {
  const n = a.x.length
  for (const [k, l] of [['y', a.y], ['frequency', a.frequency]] as const) if (l && l.length !== n) throw new ToolError(`${k} has ${l.length} values but x has ${n}.`)
  if (!a.y && (a.regression || a.estimate_y_for_x || a.estimate_x_for_y)) throw new ToolError('Regression needs y values.')
  const room = Newer.statRoom(a)
  if (n > room) throw new ToolError(`The calculators hold at most ${room} rows of this kind and ${n} were given. Combine equal values with "frequency".`)
  return run(a, n > Classic.statRoom(a) && `${n} rows of data like this, only ${Classic.statRoom(a)}`, Classic.statistics, Newer.statistics)
}

export function functionTable(a: On<Table>) {
  if (a.model) return run(a, false, Classic.functionTable, Newer.functionTable)
  try {
    return Classic.functionTable(a)
  } catch (e) {
    // More rows than it holds: the newer models have room for 45, or 30 with g.
    if (e instanceof ToolError && e.message.startsWith('Insufficient MEM')) return Newer.functionTable(a, '580')
    throw e
  }
}

export function matrix(a: On<Matrices>) {
  const list = [a.A, a.B, a.C, a.D].filter((m) => m !== undefined)
  for (const m of list) if (m.some((r) => r.length !== m[0].length)) throw new ToolError('The rows of a matrix must have the same length.')
  return run(a, a.D ? 'a fourth matrix' : list.some((m) => m.length > 3 || m[0].length > 3) && 'matrices larger than 3×3', Classic.matrix, Newer.matrix)
}
export const vector = (a: On<Vectors>) => run(a, a.D && 'a fourth vector', Classic.vector, Newer.vector)
export const baseN = (a: On<Bases>) => run(a, false, Classic.baseN, Newer.baseN)

const NEEDS: Record<string, DistParam[]> = {
  normal_density: ['x', 'sigma', 'mu'], normal_between: ['lower', 'upper', 'sigma', 'mu'], normal_inverse: ['area', 'sigma', 'mu'],
  binomial_exactly: ['x', 'n', 'p'], binomial_at_most: ['x', 'n', 'p'], poisson_exactly: ['x', 'mu'], poisson_at_most: ['x', 'mu'],
}
export function distribution(a: On<Distribution>) {
  const all = { ...(a.kind.startsWith('normal') ? { sigma: 1, mu: 0 } : {}), ...a }
  const missing = NEEDS[a.kind].filter((k) => all[k] === undefined)
  if (missing.length) throw new ToolError(`${a.kind} needs ${NEEDS[a.kind].join(', ')}. Missing: ${missing.join(', ')}.`)
  return run(all, false, Classic.distribution, Newer.distribution)
}

/** A new calculator, or an earlier one going on. */
function start(a: { calculator_id?: string; model?: ModelName }): Drive {
  const d = new Drive(idOf(a.model), a.calculator_id)
  if (a.calculator_id && a.model && idOf(a.model) !== d.model) throw new ToolError(`This calculator_id belongs to an ${MODELS[d.model].name}. Leave out "model", or leave out "calculator_id" to start on the ${a.model}.`)
  return d
}
export function pressKeys(a: On<{ keys: string; calculator_id?: string }>) {
  const d = start(a).keys(a.keys)
  return done(d, d.screen())
}
export function openCalculator(a: On<{ calculator_id?: string; expression?: string; keys?: string }>) {
  const d = start(a)
  if (a.expression) {
    // A screen that takes no typing, such as a menu of equations, makes way for ordinary calculations.
    if (a.calculator_id && !makeRoom(d.m, (k) => d.press([k]))) d.press(d.model === '570' ? ['MODE', '1'] : (d.m as Fx580 | Fx880).keysToApp('Calculate'))
    d.text(a.expression).press([d.exe])
  }
  if (a.keys) d.keys(a.keys)
  return done(d, d.screen())
}
export type { Entry }
