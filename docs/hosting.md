# Putting it online

`npm run build` creates everything in `packages/mcp/dist`:

| File | Use |
|---|---|
| `public/` | The web page: plain files |
| `fetch.js` | The MCP server as one web-standard function, for Workers-style hosts |
| `http.js` | The page and the MCP server together, for any computer with Node.js 22 or newer |
| `stdio.js` | The MCP server for apps that start it themselves |

There is no database, no account and nothing to configure. A typical MCP request took 2 to 5 ms of CPU
time when measured; the heaviest sums took up to about 5 seconds before the calculator gave up.

## Cloudflare Workers

`wrangler.jsonc` is ready. This was tested on Cloudflare's runtime locally, not deployed.

```bash
npm run build && npx wrangler deploy
```

The free plan allows 10 ms of CPU per request, so heavy calculations can be cut off there.

## Your own server

```bash
HOST=0.0.0.0 PORT=3570 node packages/mcp/dist/http.js
```

Put it behind something that provides HTTPS, such as Caddy or nginx: Claude on the web only connects to
public `https://` addresses.

With the default `HOST`, only this computer can connect, and requests from other websites are refused.
With any other `HOST` the server is open to everyone. It holds no data to protect, but others could use
its processor, so set a request limit in front of it.

## Only the web page

Upload `packages/web/dist` to any static host, such as GitHub Pages. Everything works except the address
for agents.
