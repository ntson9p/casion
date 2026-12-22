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
    expect(tools.map((t) => t.name).sort()).toEqual(['base_n', 'calculate', 'distribution', 'function_table', 'matrix', 'press_keys', 'reference', 'show_calculator', 'solve_equation', 'solve_inequality', 'solve_linear_system', 'solve_polynomial', 'solve_proportion', 'statistics', 'vector'])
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
    const p = await c.getPrompt({ name: 'solve_with_keys', arguments: { problem: 'x^2=2' } })
    expect((p.messages[0].content as { text: string }).text).toContain('x^2=2')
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
