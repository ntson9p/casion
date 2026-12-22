/**
 * The whole server as one web-standard function, Request in and Response out.
 * Works as it is on Cloudflare Workers, Vercel, Deno, Bun and Node; nothing is stored between requests.
 */
import { createMcpHandler } from '@modelcontextprotocol/server'
import { createServer } from './server.ts'

const mcp = createMcpHandler(createServer, { maxRequestBodySize: 256 * 1024 })

/** Anyone may call it from anywhere: there are no accounts, cookies or data to protect. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': '*',
  'access-control-max-age': '86400',
}

export async function handle(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url)
  // Tells the web page that agents can connect here.
  if (pathname === '/mcp-info.json') return Response.json({ name: 'casion', path: './mcp' })
  if (pathname !== '/mcp') return new Response('Not found', { status: 404 })
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  const r = await mcp.fetch(request)
  const headers = new Headers(r.headers)
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v)
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers })
}
export default { fetch: handle }
