/** The MCP server: tools, reference texts, a prompt, and the calculator shown in chat. */
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { ToolError } from './drive.ts'
import { MODELS, MODEL_IDS } from '@casion/engine'
import { BASES, DIST_KINDS, LETTERS, REGRESSIONS, RELATIONS, type Estimate, type Point } from './args.ts'
import type { Num } from './drive.ts'
import { REFERENCE, TITLES, TOPICS } from './reference.ts'
import * as T from './tools.ts'
import page from '../../web/dist-chat/calculator.html'

export const VERSION = '0.1.0'
const PAGE = 'ui://casion/calculator.html'

const INSTRUCTIONS = `casion is a scientific calculator that behaves like three models: the fx-570VN PLUS (2nd edition), the fx-580VN X and the fx-880BTG. Use it for exact arithmetic instead of working numbers out yourself.
- calculate handles most things. Results come exact where possible (2√3, 7/6) and as a decimal with 15 digits, or 23 on the fx-880BTG.
- Angles are in DEGREES unless you say otherwise. That includes sin, cos and tan inside integrals, derivatives and sums, so set angle to "radians" for calculus.
- The specialised tools solve equations, inequalities, statistics, tables, matrices, vectors, number bases and distributions, and check whether a statement is true.
- "model" chooses the calculator. Set it when the person says which one they have, because the keys differ. Leave it out otherwise: you get the fx-570VN PLUS, or the fx-580VN X for problems too large for it, such as four unknowns or degree 4.
- Every result includes "keys": what a person would press on that model. Share them when someone wants to learn how to do it by hand.
- press_keys works the calculator key by key, and reaches everything else a model has: on the fx-880BTG also the spreadsheet, dice and coins, number line and circle. Nothing is stored on the server: pass the returned calculator_id to continue from the same state.`

const num = z.union([z.number(), z.string()])
const value = num.describe('A number, or an expression such as "1/3", "sqrt(2)" or "2pi"')
const values = (min: number, max: number) => z.array(num).min(min).max(max)
const angle = z.enum(['degrees', 'radians', 'gradians']).optional().describe('Angle unit. Default: degrees. Use radians for calculus with sin, cos or tan')
const model = z.enum(T.MODEL_NAMES).optional().describe('Which calculator to use. Default: fx-570VN PLUS, or fx-580VN X when the problem is too large for it')
const variables = z.partialRecord(z.enum(LETTERS), num)
const id = z.string().max(4100)

const number = z.object({ text: z.string().describe('As the calculator shows it, exact when possible'), decimal: z.string().describe('Up to 15 significant digits') })
const named = number.extend({ name: z.string() })
const point = z.object({ kind: z.enum(['minimum', 'maximum']), x: number, y: number })
const common = { model: z.string().describe('The calculator this was done on'), keys: z.string().describe('The key presses that do this on the calculator'), calculator_id: z.string().describe('Pass to press_keys or show_calculator to continue from here') }
const screen = { lines: z.array(z.string()).describe('What the display shows. ▌ is the cursor'), indicators: z.array(z.string()), result: z.string().optional(), error: z.string().optional() }

/** Everything here only computes: nothing is stored, sent or changed. */
const PURE = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

export function createServer(): McpServer {
  const server = new McpServer({ name: 'casion', title: 'casion scientific calculator', version: VERSION }, { instructions: INSTRUCTIONS })

  /** Run a tool; problems the agent can fix come back as readable errors. */
  const answer = <R extends object>(f: () => R, text: (r: R) => string): CallToolResult => {
    try {
      const r = f()
      return { content: [{ type: 'text', text: text(r) }], structuredContent: r as Record<string, unknown> }
    } catch (e) {
      if (!(e instanceof ToolError)) throw e
      return { isError: true, content: [{ type: 'text', text: e.message }] }
    }
  }
  const keyLine = (r: { keys: string; model: string }) => `\nKeys on the ${r.model}: ${r.keys}`
  const show = (n: Num) => (n.text === n.decimal || !n.decimal ? n.text : `${n.text} ≈ ${n.decimal}`)

  server.registerTool('calculate', {
    title: 'Calculate',
    description: 'Evaluate a maths expression exactly as the calculator does. Covers arithmetic, fractions, roots, powers, logs, trigonometry (degrees by default), factorials, nPr/nCr, gcd/lcm, integral(f,a,b), derivative(f,x0), sum(f,a,b), product(f,a,b), pol/rec, unit conversions ("5 cm->in"), constants ("const(me)") and complex numbers. A left-out × binds tighter than ÷: 6/2(1+2) = 1. For full syntax call reference with topic "syntax".',
    inputSchema: z.object({
      expression: z.string().min(1).max(2000).describe('For example: sqrt(8)/3 + sin(30), integral(x^2,0,3), 10C4*0.5^10'),
      angle,
      complex: z.boolean().optional().describe('Use complex-number mode, where i and ∠ are allowed'),
      variables: variables.optional().describe('Values for the variables in the expression: A to F, X, Y; also Z on the newer models, and M except on the fx-880BTG'),
      decimal_places: z.number().int().min(0).max(9).optional().describe('Show the result rounded to this many decimals'),
      significant_digits: z.number().int().min(1).max(10).optional().describe('Show the result in scientific notation with this many digits'),
      model,
      calculator_id: id.optional().describe('Continue from an earlier calculator, keeping its model, variables and Ans'),
    }),
    outputSchema: z.object({ entered: z.string(), result: z.string(), forms: z.array(z.string()).optional().describe('Every form the result can be changed to'), decimal: z.string(), angle_unit: z.string(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.calculate(a), (r) => `${r.entered} = ${r.result}${r.decimal && r.decimal !== r.result ? ` ≈ ${r.decimal}` : ''}${keyLine(r)}`))

  server.registerTool('solve_equation', {
    title: 'Solve any equation numerically',
    description: 'Find one numerical solution of an equation in any form with the SOLVE function (Newton\'s method). Use solve_polynomial or solve_linear_system when they fit, since those give all solutions exactly.',
    inputSchema: z.object({
      equation: z.string().min(1).max(500).describe('For example: x^3=2x+5, or Y=A*x^2+B with values for Y, A and B'),
      variable: z.enum(LETTERS).optional().describe('The unknown. Default: X'),
      start: value.optional().describe('Where to start looking. A different start can find another solution'),
      variables: variables.optional().describe('Values of the other variables'),
      angle,
      model,
    }),
    outputSchema: z.object({ equation: z.string(), variable: z.string(), solution: z.string(), decimal: z.string(), left_minus_right: z.string().describe('0 or nearly 0 when the solution is good'), note: z.string(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveEquation(a), (r) => `${r.variable} = ${r.decimal} (left − right = ${r.left_minus_right}). ${r.note}${keyLine(r)}`))

  server.registerTool('solve_linear_system', {
    title: 'Solve simultaneous linear equations',
    description: 'Solve 2, 3 or 4 linear equations in as many unknowns (x, y, z, t) exactly. Four need a newer model.',
    inputSchema: z.object({ equations: z.array(values(3, 5)).min(2).max(4).describe('One row per equation, the coefficients and then the right-hand side: [a, b, c] for ax+by=c, [a, b, c, d] for ax+by+cz=d'), model }),
    outputSchema: z.object({ solutions: z.array(named), message: z.string().optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveLinearSystem(a), (r) => `${r.message ?? r.solutions.map((s) => `${s.name} = ${show(s)}`).join('\n')}${keyLine(r)}`))

  server.registerTool('solve_polynomial', {
    title: 'Solve a polynomial equation',
    description: 'All roots of a polynomial of degree 2, 3 or 4, exact where possible, complex roots included. For a quadratic also the minimum or maximum point, and on the newer models the turning points of a cubic. A repeated root is listed once. Degree 4 needs a newer model.',
    inputSchema: z.object({ coefficients: values(3, 5).describe('Highest power first: [a, b, c] for ax²+bx+c=0, up to [a, b, c, d, e]. Write 0 for a missing power'), model }),
    outputSchema: z.object({ roots: z.array(named), vertex: point.optional(), turning_points: z.array(point).optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solvePolynomial(a), (r) => `${r.roots.map((s) => `${s.name} = ${show(s)}`).join('\n')}${[...(r.vertex ? [r.vertex] : []), ...(r.turning_points ?? [])].map((p: Point) => `\n${p.kind} at x = ${show(p.x)}, y = ${show(p.y)}`).join('')}${keyLine(r)}`))

  server.registerTool('solve_inequality', {
    title: 'Solve a polynomial inequality',
    description: 'Solve a polynomial of degree 2, 3 or 4 compared with 0. Degree 4 needs a newer model.',
    inputSchema: z.object({ coefficients: values(3, 5).describe('Highest power first: [a, b, c] for ax²+bx+c, up to [a, b, c, d, e]'), relation: z.enum(RELATIONS).describe('How the polynomial compares with 0'), model }),
    outputSchema: z.object({ solution: z.string(), decimal: z.string().optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveInequality(a), (r) => `${r.solution}${r.decimal ? `\n≈ ${r.decimal}` : ''}${keyLine(r)}`))

  server.registerTool('solve_proportion', {
    title: 'Solve a proportion',
    description: 'Find X in a:b = X:d (give d) or in a:b = c:X (give c).',
    inputSchema: z.object({ a: value, b: value, c: value.optional(), d: value.optional(), model }),
    outputSchema: z.object({ x: number, message: z.string().optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveProportion(a), (r) => `X = ${show(r.x)}${keyLine(r)}`))

  server.registerTool('statistics', {
    title: 'Statistics and regression',
    description: 'Mean, standard deviations, sums, minimum and maximum of one or two variables, and regression in seven forms with estimates. The newer models add variances, quartiles and the median. Holds up to 160 values (80 with y or frequency, 53 with both); beyond 80 (40, 26) a newer model is used.',
    inputSchema: z.object({
      x: values(1, 160),
      y: values(1, 80).optional().describe('For two variables'),
      frequency: values(1, 80).optional().describe('How often each row occurs'),
      regression: z.enum(REGRESSIONS).optional().describe('Default with y: linear'),
      estimate_y_for_x: values(1, 10).optional(),
      estimate_x_for_y: values(1, 10).optional(),
      model,
    }),
    outputSchema: z.object({
      summary: z.record(z.string(), z.string().nullable()),
      regression: z.record(z.string(), z.string().nullable()).optional(),
      estimated_y: z.array(z.object({ for: z.string(), estimates: z.array(z.string()) })).optional(),
      estimated_x: z.array(z.object({ for: z.string(), estimates: z.array(z.string()) })).optional(),
      ...common,
    }),
    annotations: PURE,
  }, async (a) => answer(() => T.statistics(a), (r) => {
    const list = (o: Record<string, string | null>) => Object.entries(o).map(([k, v]) => `${k} = ${v ?? 'undefined'}`).join('\n')
    const est = (l: Estimate[] | undefined, of: string, given: string) => (l ?? []).map((e) => `\nestimated ${of} for ${given} = ${e.for}: ${e.estimates.join(' or ')}`).join('')
    return `${list(r.summary)}${r.regression ? `\n${list(r.regression)}` : ''}${est(r.estimated_y, 'y', 'x')}${est(r.estimated_x, 'x', 'y')}${keyLine(r)}`
  }))

  server.registerTool('function_table', {
    title: 'Table of function values',
    description: 'Values of f(x), and optionally g(x), from start to end. Up to 45 rows, or 30 with g; beyond 30 (20) a newer model is used. A value that does not exist is null.',
    inputSchema: z.object({ f: z.string().min(1).max(500).describe('For example: x^2+1/2'), g: z.string().min(1).max(500).optional(), start: value, end: value, step: value.optional().describe('Default: 1'), angle, model }),
    outputSchema: z.object({ rows: z.array(z.object({ x: z.string(), f: z.string().nullable(), g: z.string().nullable().optional() })), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.functionTable(a), (r) => `x\tf(x)${a.g ? '\tg(x)' : ''}\n${r.rows.map((w) => [w.x, w.f ?? 'undefined', ...(a.g ? [w.g ?? 'undefined'] : [])].join('\t')).join('\n')}${keyLine(r)}`))

  const rows = z.array(values(1, 4)).min(1).max(4)
  const linear = { number: number.optional(), matrix: z.array(z.array(number)).optional(), vector: z.array(number).optional() }
  const lines = (r: { number?: Num; matrix?: Num[][]; vector?: Num[] }) => (r.matrix ? r.matrix.map((w) => `[ ${w.map((x) => x.text).join('  ')} ]`).join('\n') : r.vector ? `( ${r.vector.map((x) => x.text).join(', ')} )` : show(r.number!))
  server.registerTool('matrix', {
    title: 'Matrix calculation',
    description: 'Calculate with matrices: A+B, 3*A, A*B, det(A), trn(A) for the transpose, A^-1, A^2, A^3, abs(A) for the size of each element, and identity(n) on the newer models. Up to 3×3 and three matrices; the newer models take 4×4 and a fourth matrix D.',
    inputSchema: z.object({ A: rows.describe('Rows of matrix A'), B: rows.optional(), C: rows.optional(), D: rows.optional(), expression: z.string().min(1).max(500).describe('Uses A, B, C and D as the matrices, for example A*B or det(A)'), model }),
    outputSchema: z.object({ ...linear, ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.matrix(a), (r) => lines(r) + keyLine(r)))

  server.registerTool('vector', {
    title: 'Vector calculation',
    description: 'Calculate with vectors of 2 or 3 dimensions: A+B, 3*A, "A dot B" for the dot product, A*B for the cross product, abs(A) for the length. Angle between A and B: acos((A dot B)/(abs(A)*abs(B))), or angle(A,B) on the newer models, which also have unitv(A).',
    inputSchema: z.object({ A: values(2, 3), B: values(2, 3).optional(), C: values(2, 3).optional(), D: values(2, 3).optional().describe('Needs a newer model'), expression: z.string().min(1).max(500).describe('Uses A, B, C and D as the vectors, for example A dot B'), angle, model }),
    outputSchema: z.object({ ...linear, ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.vector(a), (r) => lines(r) + keyLine(r)))

  server.registerTool('base_n', {
    title: 'Number bases and logic',
    description: 'Whole-number arithmetic and bitwise logic (and, or, xor, xnor, not(), neg()) in binary, octal, decimal or hexadecimal. Negative numbers are two\'s complement with 32 bits; the fx-570VN PLUS has only 16 bits in binary. Division drops the remainder.',
    inputSchema: z.object({ expression: z.string().min(1).max(500).describe('For example: 1010 and 1100, or 0xFF+0b101 mixing bases'), base: z.enum(BASES).optional().describe('The base of numbers without a prefix. Default: decimal'), model }),
    outputSchema: z.object({ decimal: z.string().nullable(), hexadecimal: z.string().nullable(), octal: z.string().nullable(), binary: z.string().nullable().describe('null when it does not fit in the 16 bits of the fx-570VN PLUS'), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.baseN(a), (r) => `decimal ${r.decimal}\nhexadecimal ${r.hexadecimal}\noctal ${r.octal}\nbinary ${r.binary ?? '(does not fit in 16 bits)'}${keyLine(r)}`))

  server.registerTool('distribution', {
    title: 'Probability distributions',
    description: 'Normal, binomial and Poisson probabilities. Parameters by kind — normal_density: x; normal_between: lower, upper; normal_inverse: area (to the left); each with sigma (default 1) and mu (default 0). binomial_exactly and binomial_at_most: x, n, p. poisson_exactly and poisson_at_most: x, mu.',
    inputSchema: z.object({ kind: z.enum(DIST_KINDS), x: value.optional(), lower: value.optional(), upper: value.optional(), area: value.optional(), sigma: value.optional(), mu: value.optional(), n: value.optional(), p: value.optional(), model }),
    outputSchema: z.object({ result: z.string(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.distribution(a), (r) => r.result + keyLine(r)))

  server.registerTool('verify', {
    title: 'Check whether a statement is true',
    description: 'Check an equality or inequality of numbers with the Verify function of the newer models: sqrt(8)=2sqrt(2), 1<A<=3. Values that are equal exactly, or to the digits the calculator can tell apart, count as equal.',
    inputSchema: z.object({ statement: z.string().min(1).max(500).describe('Uses =, ≠ (or <>), >, <, >= or <=, also several in a row: 0<1<2'), variables: variables.optional().describe('Values for the variables in the statement'), angle, model: z.enum(['fx-580VN X', 'fx-880BTG']).optional().describe('Default: fx-580VN X') }),
    outputSchema: z.object({ statement: z.string(), result: z.boolean(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.verify(a), (r) => `${r.statement} is ${r.result}${keyLine(r)}`))

  const text = (r: { lines: string[]; indicators: string[]; calculator_id: string }) => `${r.lines.join('\n')}\n(${r.indicators.join(' ')})\ncalculator_id: ${r.calculator_id}`
  server.registerTool('press_keys', {
    title: 'Press calculator keys',
    description: 'Press keys on the calculator and read its display, just as a person would: "SHIFT SIN 0.5 ) =", "MODE 5 3", "1 FRAC 3 RIGHT + 2 =". Leave out calculator_id to start a new calculator of the model you choose; pass the one returned to continue. The newer models have other keys and menus: "MENU 9 2 2" on the fx-580VN X, "HOME DOWN RIGHT RIGHT OK" and EXE on the fx-880BTG. Key names: call reference with topic "keys" and the model.',
    inputSchema: z.object({ keys: z.string().min(1).max(4000).describe('Key names separated by spaces. Digits and signs may be joined: 12.5*3='), model: z.enum(T.MODEL_NAMES).optional().describe('For a new calculator. Default: fx-570VN PLUS'), calculator_id: id.optional() }),
    outputSchema: z.object({ ...screen, ...common }),
    annotations: { ...PURE, idempotentHint: false },
  }, async (a) => answer(() => T.pressKeys(a), text))

  registerAppTool(server, 'show_calculator', {
    title: 'Show the calculator',
    description: 'Show the working calculator in the chat so the person can see the display and press the keys themselves. It looks and works like the model you choose. Start it empty, with an expression, with keys, or from a calculator_id. What the person then does is reported back with a new calculator_id.',
    inputSchema: z.object({ expression: z.string().min(1).max(2000).optional().describe('Typed in and calculated'), keys: z.string().min(1).max(4000).optional().describe('Pressed after the expression'), model: z.enum(T.MODEL_NAMES).optional().describe('For a new calculator. Default: fx-570VN PLUS'), calculator_id: id.optional() }),
    outputSchema: z.object({ ...screen, ...common }),
    annotations: { ...PURE, idempotentHint: false },
    _meta: { ui: { resourceUri: PAGE } },
  }, async (a) => answer(() => T.openCalculator(a), text))
  registerAppResource(server, 'casion calculator', PAGE, { description: 'The calculator with its display and keys' }, async () => ({ contents: [{ uri: PAGE, mimeType: RESOURCE_MIME_TYPE, text: page, _meta: { ui: { prefersBorder: false } } }] }))

  server.registerTool('reference', {
    title: 'Look up the calculator\'s reference',
    description: 'How to write expressions, key names, modes or apps and their menus, the scientific constants, or the unit conversions, for one model.',
    inputSchema: z.object({ topic: z.enum(TOPICS), model: z.enum(T.MODEL_NAMES).optional().describe('Default: fx-570VN PLUS') }),
    annotations: PURE,
  }, async ({ topic, model: name }) => ({ content: [{ type: 'text', text: REFERENCE[T.idOf(name) ?? '570'][topic] }] }))
  for (const m of MODEL_IDS) {
    for (const t of TOPICS) {
      // The addresses of the first model stay as they were before there were others.
      const uri = `casion://reference/${m === '570' ? '' : `${m}/`}${t}`
      server.registerResource(m === '570' ? t : `${t}-${m}`, uri, { title: `${TITLES[t]}, ${MODELS[m].name}`, mimeType: 'text/markdown' }, async () => ({ contents: [{ uri, mimeType: 'text/markdown', text: REFERENCE[m][t] }] }))
    }
  }

  server.registerPrompt('solve_with_keys', {
    title: 'Solve and show the key presses',
    description: 'Solve a problem and explain how to do it on the calculator',
    argsSchema: z.object({ problem: z.string().describe('The problem to solve'), language: z.string().optional().describe('Language of the answer, for example Vietnamese'), model: z.string().optional().describe('fx-570VN PLUS (default), fx-580VN X or fx-880BTG') }),
  }, ({ problem, language, model: wanted }) => ({
    messages: [{ role: 'user', content: { type: 'text', text: `Solve this problem with the casion tools, then explain it to a student${language ? ` in ${language}` : ''}. Show the maths briefly, then the exact key presses on the ${MODELS[MODEL_IDS.find((m) => wanted?.includes(m)) ?? '570'].name}, one step per line, with what the display shows. Pass that model to every tool. Check the key presses by running them with press_keys before you give them.\n\n${problem}` } }],
  }))

  return server
}
