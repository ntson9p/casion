/** Talks to the built server as an agent's app would. Run `npm run build` first. */
import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { afterAll, beforeAll, describe as group, expect, it } from 'vitest'

const dist = (f: string) => fileURLToPath(new URL(`../dist/${f}`, import.meta.url))
const PORT = 35711
const BASE = `http://localhost:${PORT}`
let http: ChildProcess
beforeAll(async () => {
  http = spawn(process.execPath, [dist('http.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise<void>((ok, bad) => {
    http.stdout!.once('data', () => ok())
    http.once('exit', (c) => bad(new Error(`server stopped with ${c}`)))
  })
}, 10000)
afterAll(() => void http?.kill())

const info = { name: 'casion-test', version: '1' }
const connect = async (kind: 'http' | 'stdio', mode: 'auto' | 'legacy') => {
  const c = new Client(info, { versionNegotiation: { mode } })
  await c.connect(kind === 'http' ? new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`)) : new StdioClientTransport({ command: process.execPath, args: [dist('stdio.js')] }))
  return c
}
type Result = { isError?: boolean; structuredContent?: Record<string, never>; content: { type: string; text: string }[] }

group.each([['http', 'auto'], ['http', 'legacy'], ['stdio', 'auto'], ['stdio', 'legacy']] as const)('%s, %s protocol', (kind, mode) => {
  let c: Client
  const call = async (name: string, args: object) => (await c.callTool({ name, arguments: args as Record<string, unknown> })) as unknown as Result
  const data = async (name: string, args: object) => {
    const r = await call(name, args)
    expect(r.isError, r.content[0]?.text).toBeFalsy()
    return r.structuredContent as unknown as Record<string, any>
  }
  beforeAll(async () => {
    c = await connect(kind, mode)
  }, 10000)
  afterAll(() => c?.close())

  it('introduces itself', async () => {
    expect(c.getServerVersion()?.name).toBe('casion')
    expect(c.getInstructions()).toContain('DEGREES')
    const { tools } = await c.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(['base_n', 'calculate', 'distribution', 'function_table', 'matrix', 'press_keys', 'reference', 'show_calculator', 'solve_equation', 'solve_inequality', 'solve_linear_system', 'solve_polynomial', 'solve_proportion', 'statistics', 'vector', 'verify'])
    for (const t of tools) expect(t.annotations?.readOnlyHint, t.name).toBe(true)
  })
  it('calculates', async () => {
    expect(await data('calculate', { expression: 'sqrt(8)/3+sin(30)' })).toMatchObject({ result: '(3+4√2)/6', decimal: '1.44280904158206' })
    expect(await data('calculate', { expression: '(1+i)^4', complex: true })).toMatchObject({ result: '-4' })
    expect(await data('calculate', { expression: 'A^2+B', variables: { A: '1/3', B: -2 } })).toMatchObject({ result: '-17/9' })
    expect(await data('calculate', { expression: '100/7', decimal_places: 3 })).toMatchObject({ result: '14.286' })
  })
  it('explains errors', async () => {
    const r = await call('calculate', { expression: '14/0*2' })
    expect(r.isError).toBe(true)
    expect(r.content[0].text).toContain('Math ERROR at ▌ in 14÷0▌×2')
    expect((await call('calculate', { expression: 'sin 30' })).content[0].text).toContain('sin(…)')
  })
  it('solves', async () => {
    expect((await data('solve_polynomial', { coefficients: [2, -3, -6] })).roots[0]).toMatchObject({ text: '(3+√57)/4' })
    expect((await data('solve_linear_system', { equations: [[1, -1, 1, 2], [1, 1, -1, 0], [-1, 1, 1, 4]] })).solutions.map((s: { text: string }) => s.text)).toEqual(['1', '2', '3'])
    expect(await data('solve_linear_system', { equations: [[1, 2, 3], [2, 4, 6]] })).toMatchObject({ solutions: [] })
    expect(await data('solve_inequality', { coefficients: [1, 2, -3], relation: '<=' })).toMatchObject({ solution: '-3≤X≤1' })
    expect((await data('solve_proportion', { a: 1, b: 2, d: 10 })).x.text).toBe('5')
    expect(await data('solve_equation', { equation: 'x^3=2x+5', start: 2 })).toMatchObject({ solution: '2.094551482' })
  })
  it('handles data, tables, matrices, vectors, bases and distributions', async () => {
    expect((await data('statistics', { x: [1, 2, 3, 4, 5], frequency: [1, 2, 3, 2, 1] })).summary).toMatchObject({ n: '9', mean_x: '3', population_sd_x: '1.15470053837925' })
    expect((await data('statistics', { x: [20, 110, 200, 290], y: [3150, 7310, 8800, 9310], regression: 'logarithmic', estimate_x_for_y: [-130] })).estimated_x[0].estimates[0]).toMatch(/^4\.8613/)
    expect((await data('function_table', { f: '1/x', start: -1, end: 1 })).rows).toEqual([{ x: '-1', f: '-1' }, { x: '0', f: null }, { x: '1', f: '1' }])
    expect((await data('matrix', { A: [[1, 2], [3, 4]], expression: 'A^-1' })).matrix.map((r: { decimal: string }[]) => r.map((x) => x.decimal))).toEqual([['-2', '1'], ['1.5', '-0.5']])
    expect((await data('matrix', { A: [[1, 2, 3]], B: [[1], [2], [3]], expression: 'A*B' })).matrix[0][0].text).toBe('14')
    expect((await data('matrix', { A: [[1, 2], [3, 4]], expression: 'det(A)' })).number.text).toBe('-2')
    expect((await data('vector', { A: [1, 2, 3], B: [3, 4, 5], expression: 'A*B' })).vector.map((x: { text: string }) => x.text)).toEqual(['-2', '4', '-2'])
    expect((await data('vector', { A: [1, 2], B: [3, 4], expression: 'A dot B' })).number.text).toBe('11')
    expect(await data('base_n', { expression: '1010 and 1100', base: 'binary' })).toMatchObject({ decimal: '8', binary: '0000000000001000' })
    expect(await data('base_n', { expression: '255*300' })).toMatchObject({ decimal: '76500', binary: null })
    expect(Number((await data('distribution', { kind: 'normal_between', lower: -1.96, upper: 1.96 })).result)).toBeCloseTo(0.9500042097, 9)
    expect(Number((await data('distribution', { kind: 'binomial_at_most', x: 10, n: 15, p: 0.6 })).result)).toBeCloseTo(0.782722294349824, 11)
  })
  it('works the keys and continues from the same state', async () => {
    const a = await data('press_keys', { keys: '3 SQRT 2 RIGHT SHIFT RCL NEG' })
    const b = await data('press_keys', { keys: 'AC RCL NEG', calculator_id: a.calculator_id })
    expect(b.result).toBe('3√2')
    expect((await call('press_keys', { keys: 'FOO' })).content[0].text).toContain('"FOO" is not a key')
    expect((await call('press_keys', { keys: '1', calculator_id: 'nope' })).isError).toBe(true)
  })
  it('the keys a tool reports give the same answer when pressed', async () => {
    for (const [tool, args] of [['calculate', { expression: 'integral(x^2,0,3)+root(3,8)/7' }], ['matrix', { A: [[2, 1], [1, 1]], expression: 'A^2' }], ['solve_polynomial', { coefficients: [1, '-sqrt(5)', 1] }], ['statistics', { x: [1, 2], y: [3, 5], estimate_y_for_x: [7] }]] as const) {
      const r = await data(tool, args)
      const again = await data('press_keys', { keys: r.keys })
      expect(again.calculator_id.split('.')[2], tool).toBe(r.calculator_id.split('.')[2])
    }
  })
  it('shows the calculator in chat', async () => {
    const tool = (await c.listTools()).tools.find((t) => t.name === 'show_calculator')!
    const uri = (tool._meta as { ui: { resourceUri: string } }).ui.resourceUri
    const { contents } = await c.readResource({ uri })
    expect(contents[0].mimeType).toBe('text/html;profile=mcp-app')
    expect((contents[0] as { text: string }).text).toMatch(/^<!doctype html>/)
    expect(await data('show_calculator', { expression: '1/3+1/4' })).toMatchObject({ result: '7/12' })
  })
  it('has reference texts and a prompt', async () => {
    expect((await c.listResources()).resources.map((r) => r.uri)).toContain('casion://reference/keys')
    expect((await call('reference', { topic: 'constants' })).content[0].text).toContain('| 28 | C0 |')
    expect((await call('reference', { topic: 'modes', model: 'fx-880BTG' })).content[0].text).toContain('Math Box')
    const p = await c.getPrompt({ name: 'solve_with_keys', arguments: { problem: 'x^2=2' } })
    expect((p.messages[0].content as { text: string }).text).toContain('x^2=2')
  })
})

const NEWER = ['fx-580VN X', 'fx-880BTG'] as const
const ALL = ['fx-570VN PLUS', ...NEWER] as const
group('three models', () => {
  let c: Client
  beforeAll(async () => {
    c = await connect('http', 'auto')
  }, 10000)
  afterAll(() => c?.close())
  const call = async (name: string, args: object) => (await c.callTool({ name, arguments: args as Record<string, unknown> })) as unknown as Result
  const data = async (name: string, args: object) => {
    const r = await call(name, args)
    expect(r.isError, r.content[0]?.text).toBeFalsy()
    return r.structuredContent as unknown as Record<string, any>
  }
  const failure = async (name: string, args: object) => {
    const r = await call(name, args)
    expect(r.isError, `${name} ${JSON.stringify(args)}`).toBe(true)
    return r.content[0].text
  }
  /** What a problem is, and what must be in the answer whatever the model. */
  const TASKS: [string, object, object][] = [
    ['calculate', { expression: 'sqrt(8)/3+sin(30)' }, { result: '(3+4√2)/6', angle_unit: 'degrees' }],
    ['calculate', { expression: 'A^2+B*x', variables: { A: '1/3', B: -2, X: 'sqrt(2)', F: 1, Y: 2 } }, { result: '(1-18√2)/9' }],
    ['calculate', { expression: 'integral(ln(x),1,e)+sin(pi/3)', angle: 'radians' }, { result: '(2+√3)/2', angle_unit: 'radians' }],
    ['calculate', { expression: '100/7', decimal_places: 3 }, { result: '14.286' }],
    ['calculate', { expression: '100/7', significant_digits: 10 }, { result: '1.428571429×10^1' }],
    ['calculate', { expression: '(1+i)^4+i', complex: true }, { result: '-4+i', decimal: '-4+i' }],
    ['solve_equation', { equation: 'x^3=2x+5', start: 2 }, { solution: '2.094551482', left_minus_right: '0' }],
    ['solve_equation', { equation: 'Y=A*x^2+B', variables: { Y: 9, X: 2, B: 1 }, variable: 'A' }, { solution: '2', variable: 'A' }],
    ['solve_equation', { equation: 'Y=A*x^2+B', variables: { Y: 9, A: 2, B: 1 }, start: -1 }, { solution: '-2' }],
    ['solve_linear_system', { equations: [[1, -1, 1, 2], [1, 1, -1, 0], [-1, 1, 1, 4]] }, { solutions: [{ text: '1' }, { text: '2' }, { text: '3' }] }],
    ['solve_linear_system', { equations: [[1, 2, 3], [2, 4, 6]] }, { solutions: [] }],
    ['solve_polynomial', { coefficients: [2, -3, -6] }, { roots: [{ text: '(3+√57)/4' }, { text: '(3-√57)/4' }], vertex: { kind: 'minimum', x: { text: '3/4' }, y: { text: '-57/8' } } }],
    ['solve_polynomial', { coefficients: [1, 0, 1] }, { roots: [{ text: 'i' }, { text: '-i' }] }],
    ['solve_polynomial', { coefficients: [1, -3, 0, 2] }, { roots: [{ text: '1-√3' }, { text: '1+√3' }, { text: '1' }] }],
    ['solve_proportion', { a: 1, b: 2, d: 10 }, { x: { text: '5' } }],
    ['solve_proportion', { a: 1, b: 2, c: 10 }, { x: { text: '20' } }],
    ['statistics', { x: [1, 2, 3, 4, 5], frequency: [1, 2, 3, 2, 1] }, { summary: { n: '9', mean_x: '3', sum_x2: '93' } }],
    ['statistics', { x: [1, 2, 3], y: [2, 4, 6], frequency: [2, 1, 1], estimate_y_for_x: [10], estimate_x_for_y: [5] }, { regression: { A: '0', B: '2', r: '1' }, estimated_y: [{ for: '10', estimates: ['20'] }], estimated_x: [{ for: '5', estimates: ['2.5'] }] }],
    ['statistics', { x: [0, 1, 2, 3], y: [1, 2, 5, 10], regression: 'quadratic', estimate_x_for_y: [17] }, { regression: { A: '1', B: '0', C: '1' }, estimated_x: [{ estimates: ['4', '-4'] }] }],
    ['function_table', { f: '1/x', start: -1, end: 1 }, { rows: [{ x: '-1', f: '-1' }, { x: '0', f: null }, { x: '1', f: '1' }] }],
    ['function_table', { f: 'x^2+1/2', g: 'x^2-1/2', start: 0, end: 1, step: '1/2' }, { rows: [{ x: '0', f: '0.5', g: '-0.5' }, { x: '0.5', f: '0.75', g: '-0.25' }, { x: '1', f: '1.5', g: '0.5' }] }],
    ['matrix', { A: [[1, 2], [3, 4]], expression: 'A^-1' }, { matrix: [[{ text: '-2' }, { text: '1' }], [{ text: '3/2' }, { text: '-1/2' }]] }],
    ['matrix', { A: [[1, 2, 3]], C: [[1], [2], [3]], expression: 'A*C' }, { matrix: [[{ text: '14' }]] }],
    ['matrix', { A: [[1, 2], [3, 4]], expression: 'det(A)' }, { number: { text: '-2' } }],
    ['vector', { A: [1, 2, 3], B: [3, 4, 5], expression: 'A*B' }, { vector: [{ text: '-2' }, { text: '4' }, { text: '-2' }] }],
    ['vector', { A: [1, 2], B: [3, 4], expression: 'A dot B' }, { number: { text: '11' } }],
    ['base_n', { expression: '0xFF+0b101', base: 'octal' }, { decimal: '260', hexadecimal: '00000104', octal: '00000000404' }],
    ['distribution', { kind: 'normal_between', lower: 0, upper: 0 }, { result: '0' }],
    ['distribution', { kind: 'binomial_exactly', x: 1, n: 2, p: 0.5 }, { result: '0.5' }],
    ['distribution', { kind: 'poisson_at_most', x: 0, mu: 'ln(2)' }, { result: '0.5' }],
  ]
  it.each(TASKS)('%s %j on each model, by keys that give the same again', async (tool, args, want) => {
    for (const model of ALL) {
      const r = await data(tool, { ...args, model })
      expect(r, model).toMatchObject({ ...want, model })
      const again = await data('press_keys', { keys: r.keys, model })
      expect(again.calculator_id, model).toBe(r.calculator_id.replace(/^(c\d+)\.[^.]*/, `$1.${again.calculator_id.split('.')[1]}`))
    }
  })
  it('names the inequality in each model\'s own way', async () => {
    const q = { coefficients: [1, 0, -2], relation: '>' }
    expect(await data('solve_inequality', { ...q, model: 'fx-570VN PLUS' })).toMatchObject({ solution: 'X<-√2,√2<X', decimal: 'X<-1.414213562,1.414213562<X' })
    for (const model of NEWER) expect(await data('solve_inequality', { ...q, model })).toMatchObject({ solution: 'x<-√2,√2<x', decimal: 'x<-1.414213562,1.414213562<x' })
  })
  /** What only the newer models can do: without a model, the fx-580VN X does it. */
  const LARGE: [string, object, object][] = [
    ['calculate', { expression: 'x+y+z', variables: { X: 1, Y: 2, Z: 3 } }, { result: '6' }],
    ['solve_equation', { equation: 'z^2=x', variables: { X: 9 }, variable: 'Z', start: 1 }, { solution: '3' }],
    ['solve_linear_system', { equations: [[1, 1, 1, 1, 10], [1, -1, 0, 0, -1], [0, 1, 1, 0, 5], [0, 0, 1, 1, 7]] }, { solutions: [{ name: 'x', text: '1' }, { name: 'y', text: '2' }, { name: 'z', text: '3' }, { name: 't', text: '4' }] }],
    ['solve_polynomial', { coefficients: [1, 0, -5, 0, 4] }, { roots: [{ text: '2' }, { text: '1' }, { text: '-1' }, { text: '-2' }] }],
    ['solve_inequality', { coefficients: [1, 0, -5, 0, 4], relation: '<=' }, { solution: '-2≤x≤-1,1≤x≤2' }],
    ['matrix', { A: [[1, 2, 3, 4], [0, 1, 2, 3], [0, 0, 1, 2], [1, 0, 0, 1]], expression: 'det(A)' }, { number: { text: '1' } }],
    ['matrix', { A: [[1, 2], [3, 4]], D: [[0, 1], [1, 0]], expression: 'A*D' }, { matrix: [[{ text: '2' }, { text: '1' }], [{ text: '4' }, { text: '3' }]] }],
    ['vector', { A: [1, 0], D: [1, 1], expression: 'angle(A,D)' }, { number: { text: '45' } }],
    ['statistics', { x: Array.from({ length: 160 }, (_, i) => i + 1) }, { summary: { n: '160', median: '80.5', sum_x: '12880' } }],
    ['statistics', { x: Array.from({ length: 53 }, (_, i) => i), y: Array.from({ length: 53 }, (_, i) => 2 * i), frequency: Array.from({ length: 53 }, () => 2) }, { summary: { n: '106' }, regression: { B: '2' } }],
    ['verify', { statement: 'sqrt(8)=2sqrt(2)' }, { statement: '√8=2√2', result: true }],
    ['verify', { statement: '1<A<3', variables: { A: 3 } }, { result: false }],
  ]
  it.each(LARGE)('%s %j needs a newer model', async (tool, args, want) => {
    expect(await data(tool, args)).toMatchObject({ ...want, model: 'fx-580VN X' })
    for (const model of NEWER) {
      const r = await data(tool, { ...args, model })
      expect(r).toMatchObject({ ...want, model })
      const again = await data('press_keys', { keys: r.keys, model })
      expect(again.calculator_id.split('.')[2], model).toBe(r.calculator_id.split('.')[2])
    }
    if (tool !== 'verify') expect(await failure(tool, { ...args, model: 'fx-570VN PLUS' })).toContain('fx-580VN X')
  })
  it('fills longer tables on a newer model', async () => {
    expect((await data('function_table', { f: 'x', start: 1, end: 45 }))).toMatchObject({ model: 'fx-580VN X', rows: { length: 45 } })
    expect(await failure('function_table', { f: 'x', start: 1, end: 40, model: 'fx-570VN PLUS' })).toContain('Insufficient MEM')
    expect(await failure('function_table', { f: 'x', start: 1, end: 46 })).toContain('more rows than the calculator can hold')
  })
  it('gives what the newer models add', async () => {
    expect(await data('solve_polynomial', { coefficients: [1, -3, 0, 2], model: 'fx-580VN X' })).toMatchObject({ turning_points: [{ kind: 'maximum', x: { text: '0' }, y: { text: '2' } }, { kind: 'minimum', x: { text: '2' }, y: { text: '-2' } }] })
    expect((await data('base_n', { expression: '-1', model: 'fx-880BTG' })).binary).toBe('1'.repeat(32))
    expect((await data('base_n', { expression: '-1' })).binary).toBe('1'.repeat(16))
    expect((await data('statistics', { x: [1, 2, 3, 4], model: 'fx-880BTG' })).summary).toMatchObject({ quartile_1: '1.5', median: '2.5', quartile_3: '3.5' })
    expect((await data('calculate', { expression: '2/3', model: 'fx-880BTG' })).decimal).toBe('0.66666666666666666666667')
    // The older values of the constants, and those of 2018.
    expect((await data('calculate', { expression: 'const(NA)', model: 'fx-580VN X' })).result).toBe('6.022140857×10^23')
    expect((await data('calculate', { expression: 'const(NA)', model: 'fx-880BTG' })).result).toBe('6.02214076×10^23')
    expect((await data('calculate', { expression: 'atwt(6)', model: 'fx-880BTG' })).decimal).toBe('12.011')
  })
  it('says what a model lacks', async () => {
    expect(await failure('calculate', { expression: 'M+1', variables: { M: 2 }, model: 'fx-880BTG' })).toContain('no M')
    expect(await failure('solve_linear_system', { equations: [[1, 2, 3], [1, 2]] })).toBeTruthy()
    expect(await failure('solve_linear_system', { equations: [[1, 2, 3, 4], [1, 2, 3, 4]] })).toContain('need 3 numbers each')
    expect(await failure('matrix', { A: [[1, 2], [3]], expression: 'A' })).toContain('same length')
    expect(await failure('statistics', { x: [1, 2], y: [1] })).toContain('y has 1 values')
    expect(await failure('statistics', { x: Array(100).fill(1), y: Array(80).fill(1) })).toContain('values but x has 100')
    expect(await failure('solve_proportion', { a: 1, b: 2, c: 3, d: 4 })).toContain('exactly one')
    expect(await failure('distribution', { kind: 'poisson_exactly', x: 1 })).toContain('Missing: mu')
    for (const model of NEWER) {
      expect(await failure('solve_equation', { equation: 'x^2=-1', model })).toContain('Try another start')
      expect(await failure('solve_equation', { equation: 'Y=A*x', variables: { Y: 1 }, model })).toContain('Give a value for A')
      expect(await failure('solve_equation', { equation: 'x=1', variable: 'A', model })).toContain('A does not occur')
      expect(await failure('calculate', { expression: '1/0', model })).toContain('Math ERROR')
      expect(await failure('solve_polynomial', { coefficients: [0, 1, 2], model })).toContain('Math ERROR')
      expect(await failure('verify', { statement: '1+1', model })).toContain('Syntax ERROR')
      expect(await failure('calculate', { expression: '1=1', model })).toBeTruthy()
    }
  })
  it('continues on the model it started on', async () => {
    for (const model of NEWER) {
      const a = await data('calculate', { expression: '3sqrt(2)', model })
      expect(await data('calculate', { expression: 'Ans+1', calculator_id: a.calculator_id })).toMatchObject({ result: '1+3√2', model })
      const withAns = { expression: 'Ans+A', variables: { A: 1 }, calculator_id: a.calculator_id }
      if (model === 'fx-880BTG') expect((await data('calculate', withAns)).result).toBe('1+3√2')
      else expect(await failure('calculate', withAns)).toContain('replaces Ans')
      const b = await data('calculate', { expression: '5A', variables: { A: 1 }, calculator_id: a.calculator_id })
      expect(b).toMatchObject({ result: '5', model })
      // From the middle of a menu as well.
      const menu = await data('press_keys', { keys: model === 'fx-580VN X' ? 'MENU 9' : 'HOME', calculator_id: b.calculator_id })
      expect(menu.model).toBe(model)
      expect((await data('calculate', { expression: 'A+1', calculator_id: menu.calculator_id })).result).toBe('2')
      expect((await data('show_calculator', { expression: 'A+2', calculator_id: menu.calculator_id })).result).toBe('3')
      expect(await failure('calculate', { expression: '1', calculator_id: a.calculator_id, model: 'fx-570VN PLUS' })).toContain(`belongs to an ${model}`)
      expect(await failure('press_keys', { keys: '1', calculator_id: a.calculator_id, model: 'fx-570VN PLUS' })).toContain(`belongs to an ${model}`)
    }
  })
  it('refuses keys of another model', async () => {
    expect(await failure('press_keys', { keys: 'HOME' })).toContain('"HOME" is not a key')
    expect(await failure('press_keys', { keys: 'MODE', model: 'fx-880BTG' })).toContain('"MODE" is not a key')
  })
  it('shows the newer models in chat', async () => {
    for (const model of NEWER) expect(await data('show_calculator', { expression: '1/3+1/4', model })).toMatchObject({ result: '7/12', model })
  })
  it('has reference texts for each model', async () => {
    const uris = (await c.listResources()).resources.map((r) => r.uri)
    expect(uris.filter((u) => u.startsWith('casion://reference/'))).toHaveLength(15)
    const read = async (uri: string) => ((await c.readResource({ uri })).contents[0] as { text: string }).text
    expect(await read('casion://reference/580/keys')).toContain('| OPTN |')
    expect(await read('casion://reference/880/keys')).toContain('| TOOLS |')
    expect(await read('casion://reference/880/constants')).toContain('6.62607015')
    expect(await read('casion://reference/580/constants')).toContain('6.62607004')
    expect(await read('casion://reference/580/conversions')).toContain('in->cm')
  })
})

group('http server', () => {
  it('serves the web app and says where agents connect', async () => {
    const page = await fetch(`${BASE}/`)
    expect(page.headers.get('content-type')).toContain('text/html')
    expect(await (await fetch(`${BASE}/mcp-info.json`)).json()).toEqual({ name: 'casion', path: './mcp' })
    expect((await fetch(`${BASE}/../../package.json`)).status).toBe(404)
    expect((await fetch(`${BASE}/%2e%2e/stdio.js`)).status).toBe(404)
  })
  it('refuses other websites when it runs on your computer', async () => {
    const r = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' })
    expect(r.status).toBe(403)
  })
})
