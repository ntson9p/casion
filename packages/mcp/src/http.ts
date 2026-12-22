#!/usr/bin/env node
/** Serves the web app and the MCP endpoint from one Node process. */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node'
import { handle } from './fetch.ts'

const PORT = Number(process.env.PORT ?? 3570)
const HOST = process.env.HOST ?? '127.0.0.1'
const ROOT = fileURLToPath(new URL('./public', import.meta.url))
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }

const node = toNodeHandler({ fetch: handle })
// On your own computer, only pages from this computer may call the server (against DNS rebinding).
const local = ['127.0.0.1', 'localhost', '::1'].includes(HOST)
const okHost = localhostHostValidation()
const okOrigin = localhostOriginValidation()

createServer((req, res) => {
  if (local && !(okHost(req, res) && okOrigin(req, res))) return
  const path = decodeURI(new URL(req.url ?? '/', 'http://x').pathname)
  if (path === '/mcp' || path === '/mcp-info.json') return void node(req, res)
  if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end()
  const file = normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path))
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found')
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  })
  if (req.method === 'HEAD') return void res.end()
  createReadStream(file).pipe(res)
}).listen(PORT, HOST, () => {
  const at = `http://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}`
  console.log(`Calculator: ${at}/\nMCP server: ${at}/mcp`)
})
