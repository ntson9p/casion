/** The MCP server: tools, reference texts, a prompt, and the calculator shown in chat. */
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { ToolError } from './drive.ts'
import { REFERENCE, TOPICS } from './reference.ts'
import * as T from './tools.ts'
import page from '../../web/dist-chat/calculator.html'

export const VERSION = '0.1.0'
const PAGE = 'ui://casion/calculator.html'

const INSTRUCTIONS = `casion is a scientific calculator that behaves like the fx-570VN PLUS (2nd edition). Use it for exact arithmetic instead of working numbers out yourself.
- calculate handles most things. Results come exact where possible (2√3, 7/6) and as a decimal with up to 15 digits.
- Angles are in DEGREES unless you say otherwise. That includes sin, cos and tan inside integrals, derivatives and sums, so set angle to "radians" for calculus.
- The specialised tools solve equations, inequalities, statistics, tables, matrices, vectors, number bases and distributions.
- Every result includes "keys": what a person would press on the real calculator. Share them when someone wants to learn how to do it by hand.
- press_keys works the calculator key by key. Nothing is stored on the server: pass the returned calculator_id to continue from the same state.`

const num = z.union([z.number(), z.string()])
const value = num.describe('A number, or an expression such as "1/3", "sqrt(2)" or "2pi"')
const values = (min: number, max: number) => z.array(num).min(min).max(max)
const angle = z.enum(['degrees', 'radians', 'gradians']).optional().describe('Angle unit. Default: degrees. Use radians for calculus with sin, cos or tan')
const variables = z.partialRecord(z.enum(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M']), num)
const id = z.string().max(4100)

const number = z.object({ text: z.string().describe('As the calculator shows it, exact when possible'), decimal: z.string().describe('Up to 15 significant digits') })
const named = number.extend({ name: z.string() })
const common = { keys: z.string().describe('The key presses that do this on the calculator'), calculator_id: z.string().describe('Pass to press_keys or show_calculator to continue from here') }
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
  const keyLine = (r: { keys: string }) => `\nKeys: ${r.keys}`
  const show = (n: { text: string; decimal: string }) => (n.text === n.decimal || !n.decimal ? n.text : `${n.text} ≈ ${n.decimal}`)

  server.registerTool('calculate', {
    title: 'Calculate',
    description: 'Evaluate a maths expression exactly as the calculator does. Covers arithmetic, fractions, roots, powers, logs, trigonometry (degrees by default), factorials, nPr/nCr, gcd/lcm, integral(f,a,b), derivative(f,x0), sum(f,a,b), product(f,a,b), pol/rec, unit conversions ("5 cm->in"), constants ("const(me)") and complex numbers. A left-out × binds tighter than ÷: 6/2(1+2) = 1. For full syntax call reference with topic "syntax".',
    inputSchema: z.object({
      expression: z.string().min(1).max(2000).describe('For example: sqrt(8)/3 + sin(30), integral(x^2,0,3), 10C4*0.5^10'),
      angle,
      complex: z.boolean().optional().describe('Use complex-number mode, where i and ∠ are allowed'),
      variables: variables.optional().describe('Values for A B C D E F X Y M used in the expression'),
      decimal_places: z.number().int().min(0).max(9).optional().describe('Show the result rounded to this many decimals'),
      significant_digits: z.number().int().min(1).max(10).optional().describe('Show the result in scientific notation with this many digits'),
      calculator_id: id.optional().describe('Continue from an earlier calculator, keeping its variables and Ans'),
    }),
    outputSchema: z.object({ entered: z.string(), result: z.string(), forms: z.array(z.string()).optional().describe('Every form the S⇔D key steps through'), decimal: z.string(), angle_unit: z.string(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.calculate(a), (r) => `${r.entered} = ${r.result}${r.decimal && r.decimal !== r.result ? ` ≈ ${r.decimal}` : ''}${keyLine(r)}`))

  server.registerTool('solve_equation', {
    title: 'Solve any equation numerically',
    description: 'Find one numerical solution of an equation in any form with the SOLVE function (Newton\'s method). Use solve_polynomial or solve_linear_system when they fit, since those give all solutions exactly.',
    inputSchema: z.object({
      equation: z.string().min(1).max(500).describe('For example: x^3=2x+5, or Y=A*x^2+B with values for Y, A and B'),
      variable: z.enum(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M']).optional().describe('The unknown. Default: X'),
      start: value.optional().describe('Where to start looking. A different start can find another solution'),
      variables: variables.optional().describe('Values of the other variables'),
      angle,
    }),
    outputSchema: z.object({ equation: z.string(), variable: z.string(), solution: z.string(), decimal: z.string(), left_minus_right: z.string().describe('0 or nearly 0 when the solution is good'), note: z.string(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveEquation(a), (r) => `${r.variable} = ${r.decimal} (left − right = ${r.left_minus_right}). ${r.note}${keyLine(r)}`))

  server.registerTool('solve_linear_system', {
    title: 'Solve simultaneous linear equations',
    description: 'Solve 2 equations in X, Y or 3 equations in X, Y, Z exactly.',
    inputSchema: z.object({ equations: z.array(values(3, 4)).min(2).max(3).describe('One row per equation: [a, b, c] for aX+bY=c, or [a, b, c, d] for aX+bY+cZ=d') }),
    outputSchema: z.object({ solutions: z.array(named), message: z.string().optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveLinearSystem(a), (r) => `${r.message ?? r.solutions.map((s) => `${s.name} = ${show(s)}`).join('\n')}${keyLine(r)}`))

  server.registerTool('solve_polynomial', {
    title: 'Solve a quadratic or cubic equation',
    description: 'All roots of aX²+bX+c=0 or aX³+bX²+cX+d=0, exact where possible, complex roots included. For a quadratic also the minimum or maximum point. A repeated root is listed once.',
    inputSchema: z.object({ coefficients: values(3, 4).describe('[a, b, c] or [a, b, c, d], highest power first') }),
    outputSchema: z.object({ roots: z.array(named), vertex: z.object({ kind: z.enum(['minimum', 'maximum']), x: named, y: named }).optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solvePolynomial(a), (r) => `${r.roots.map((s) => `${s.name} = ${show(s)}`).join('\n')}${r.vertex ? `\n${r.vertex.kind} at X = ${show(r.vertex.x)}, Y = ${show(r.vertex.y)}` : ''}${keyLine(r)}`))

  server.registerTool('solve_inequality', {
    title: 'Solve a quadratic or cubic inequality',
    description: 'Solve aX²+bX+c or aX³+bX²+cX+d compared with 0.',
    inputSchema: z.object({ coefficients: values(3, 4).describe('[a, b, c] or [a, b, c, d], highest power first'), relation: z.enum(T.RELATIONS).describe('How the polynomial compares with 0') }),
    outputSchema: z.object({ solution: z.string(), decimal: z.string().optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveInequality(a), (r) => `${r.solution}${r.decimal ? `\n≈ ${r.decimal}` : ''}${keyLine(r)}`))

  server.registerTool('solve_proportion', {
    title: 'Solve a proportion',
    description: 'Find X in a:b = X:d (give d) or in a:b = c:X (give c).',
    inputSchema: z.object({ a: value, b: value, c: value.optional(), d: value.optional() }),
    outputSchema: z.object({ x: number, message: z.string().optional(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.solveProportion(a), (r) => `X = ${show(r.x)}${keyLine(r)}`))

  server.registerTool('statistics', {
    title: 'Statistics and regression',
    description: 'Mean, standard deviations, sums, minimum and maximum of one or two variables, and regression in seven models with estimates. Holds up to 80 values (40 with y or frequency, 26 with both).',
    inputSchema: z.object({
      x: values(1, 80),
      y: values(1, 40).optional().describe('For two variables'),
      frequency: values(1, 40).optional().describe('How often each row occurs'),
      regression: z.enum(Object.keys(T.REGRESSIONS) as [T.Regression, ...T.Regression[]]).optional().describe('Default with y: linear'),
      estimate_y_for_x: values(1, 10).optional(),
      estimate_x_for_y: values(1, 10).optional(),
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
    const est = (l: { for: string; estimates: string[] }[] | undefined, of: string, given: string) => (l ?? []).map((e) => `\nestimated ${of} for ${given} = ${e.for}: ${e.estimates.join(' or ')}`).join('')
    return `${list(r.summary)}${r.regression ? `\n${list(r.regression)}` : ''}${est(r.estimated_y, 'y', 'x')}${est(r.estimated_x, 'x', 'y')}${keyLine(r)}`
  }))

  server.registerTool('function_table', {
    title: 'Table of function values',
    description: 'Values of f(X), and optionally g(X), from start to end. Up to 30 rows, or 20 with g. A value that does not exist is null.',
    inputSchema: z.object({ f: z.string().min(1).max(500).describe('For example: x^2+1/2'), g: z.string().min(1).max(500).optional(), start: value, end: value, step: value.optional().describe('Default: 1'), angle }),
    outputSchema: z.object({ rows: z.array(z.object({ x: z.string(), f: z.string().nullable(), g: z.string().nullable().optional() })), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.functionTable(a), (r) => `x\tf(x)${a.g ? '\tg(x)' : ''}\n${r.rows.map((w) => [w.x, w.f ?? 'undefined', ...(a.g ? [w.g ?? 'undefined'] : [])].join('\t')).join('\n')}${keyLine(r)}`))

  const linear = { number: number.optional(), matrix: z.array(z.array(number)).optional(), vector: z.array(number).optional() }
  const lines = (r: { number?: T.NumLike; matrix?: T.NumLike[][]; vector?: T.NumLike[] }) => (r.matrix ? r.matrix.map((w) => `[ ${w.map((x) => x.text).join('  ')} ]`).join('\n') : r.vector ? `( ${r.vector.map((x) => x.text).join(', ')} )` : show(r.number!))
  server.registerTool('matrix', {
    title: 'Matrix calculation',
    description: 'Calculate with matrices of up to 3×3: A+B, 3*A, A*B, det(A), trn(A) for the transpose, A^-1, A^2, A^3, abs(A) for the size of each element.',
    inputSchema: z.object({ A: z.array(values(1, 3)).min(1).max(3).describe('Rows of matrix A'), B: z.array(values(1, 3)).min(1).max(3).optional(), C: z.array(values(1, 3)).min(1).max(3).optional(), expression: z.string().min(1).max(500).describe('Uses A, B and C as the matrices, for example A*B or det(A)') }),
    outputSchema: z.object({ ...linear, ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.matrix(a), (r) => lines(r) + keyLine(r)))

  server.registerTool('vector', {
    title: 'Vector calculation',
    description: 'Calculate with vectors of 2 or 3 dimensions: A+B, 3*A, "A dot B" for the dot product, A*B for the cross product, abs(A) for the length. Angle between A and B: acos((A dot B)/(abs(A)*abs(B))).',
    inputSchema: z.object({ A: values(2, 3), B: values(2, 3).optional(), C: values(2, 3).optional(), expression: z.string().min(1).max(500).describe('Uses A, B and C as the vectors, for example A dot B'), angle }),
    outputSchema: z.object({ ...linear, ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.vector(a), (r) => lines(r) + keyLine(r)))

  server.registerTool('base_n', {
    title: 'Number bases and logic',
    description: 'Whole-number arithmetic and bitwise logic (and, or, xor, xnor, not(), neg()) in binary, octal, decimal or hexadecimal. Negative numbers are two\'s complement: 16 bits in binary, 32 bits otherwise. Division drops the remainder.',
    inputSchema: z.object({ expression: z.string().min(1).max(500).describe('For example: 1010 and 1100, or 0xFF+0b101 mixing bases'), base: z.enum(['decimal', 'hexadecimal', 'binary', 'octal']).optional().describe('The base of numbers without a prefix. Default: decimal') }),
    outputSchema: z.object({ decimal: z.string().nullable(), hexadecimal: z.string().nullable(), octal: z.string().nullable(), binary: z.string().nullable().describe('null when it does not fit in 16 bits'), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.baseN(a), (r) => `decimal ${r.decimal}\nhexadecimal ${r.hexadecimal}\noctal ${r.octal}\nbinary ${r.binary ?? '(does not fit in 16 bits)'}${keyLine(r)}`))

  server.registerTool('distribution', {
    title: 'Probability distributions',
    description: 'Normal, binomial and Poisson probabilities. Parameters by kind — normal_density: x; normal_between: lower, upper; normal_inverse: area (to the left); each with sigma (default 1) and mu (default 0). binomial_exactly and binomial_at_most: x, n, p. poisson_exactly and poisson_at_most: x, mu.',
    inputSchema: z.object({ kind: z.enum(T.DIST_KINDS), x: value.optional(), lower: value.optional(), upper: value.optional(), area: value.optional(), sigma: value.optional(), mu: value.optional(), n: value.optional(), p: value.optional() }),
    outputSchema: z.object({ result: z.string(), ...common }),
    annotations: PURE,
  }, async (a) => answer(() => T.distribution(a), (r) => r.result + keyLine(r)))

  const text = (r: { lines: string[]; indicators: string[]; calculator_id: string }) => `${r.lines.join('\n')}\n(${r.indicators.join(' ')})\ncalculator_id: ${r.calculator_id}`
  server.registerTool('press_keys', {
    title: 'Press calculator keys',
    description: 'Press keys on the calculator and read its display, just as a person would: "SHIFT SIN 0.5 ) =", "MODE 5 3", "1 FRAC 3 RIGHT + 2 =". Leave out calculator_id to start a new calculator; pass the one returned to continue. Key names: call reference with topic "keys".',
    inputSchema: z.object({ keys: z.string().min(1).max(4000).describe('Key names separated by spaces. Digits and signs may be joined: 12.5*3='), calculator_id: id.optional() }),
    outputSchema: z.object({ ...screen, ...common }),
    annotations: { ...PURE, idempotentHint: false },
  }, async (a) => answer(() => T.pressKeys(a), text))

  registerAppTool(server, 'show_calculator', {
    title: 'Show the calculator',
    description: 'Show the working calculator in the chat so the person can see the display and press the keys themselves. Start it empty, with an expression, with keys, or from a calculator_id. What the person then does is reported back with a new calculator_id.',
    inputSchema: z.object({ expression: z.string().min(1).max(2000).optional().describe('Typed in and calculated'), keys: z.string().min(1).max(4000).optional().describe('Pressed after the expression'), calculator_id: id.optional() }),
    outputSchema: z.object({ ...screen, ...common }),
    annotations: { ...PURE, idempotentHint: false },
    _meta: { ui: { resourceUri: PAGE } },
  }, async (a) => answer(() => T.openCalculator(a), text))
  registerAppResource(server, 'casion calculator', PAGE, { description: 'The calculator with its display and keys' }, async () => ({ contents: [{ uri: PAGE, mimeType: RESOURCE_MIME_TYPE, text: page, _meta: { ui: { prefersBorder: false } } }] }))

  server.registerTool('reference', {
    title: 'Look up the calculator\'s reference',
    description: 'How to write expressions, key names, modes and menus, the 40 scientific constants, or the 40 unit conversions.',
    inputSchema: z.object({ topic: z.enum(TOPICS) }),
    annotations: PURE,
  }, async ({ topic }) => ({ content: [{ type: 'text', text: REFERENCE[topic].text }] }))
  for (const t of TOPICS) {
    const uri = `casion://reference/${t}`
    server.registerResource(t, uri, { title: REFERENCE[t].title, mimeType: 'text/markdown' }, async () => ({ contents: [{ uri, mimeType: 'text/markdown', text: REFERENCE[t].text }] }))
  }

  server.registerPrompt('solve_with_keys', {
    title: 'Solve and show the key presses',
    description: 'Solve a problem and explain how to do it on the fx-570VN PLUS',
    argsSchema: z.object({ problem: z.string().describe('The problem to solve'), language: z.string().optional().describe('Language of the answer, for example Vietnamese') }),
  }, ({ problem, language }) => ({
    messages: [{ role: 'user', content: { type: 'text', text: `Solve this problem with the casion tools, then explain it to a student${language ? ` in ${language}` : ''}. Show the maths briefly, then the exact key presses on the fx-570VN PLUS, one step per line, with what the display shows. Check the key presses by running them with press_keys before you give them.\n\n${problem}` } }],
  }))

  return server
}
