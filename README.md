# casion

A scientific calculator for the web that behaves like the **fx-570VN PLUS (2nd edition)**: the same
keys in the same places, all 11 modes, a dot-matrix screen with textbook-style fractions and roots.
AI agents can use it too, over [MCP](https://modelcontextprotocol.io).

![The calculator showing the integral of x² plus a root, with the keys that were pressed](docs/screenshot.png)

- **Exact where the real one is exact**: `√8÷3+sin(30)` gives `(3+4√2)/6`, and S⇔D steps through
  recurring decimals and decimals. Arithmetic is decimal with 15 digits.
- **Works anywhere**: phone, tablet or computer, by touch or keyboard, in English or Vietnamese,
  without a network after the first visit.
- **Type maths and watch the keys**: type or paste `sqrt(8)/3 + sin(30)` and the calculator presses
  the keys for you.
- **For agents**: 15 tools, key-by-key control, and the calculator itself inside the chat.

## Run it

Needs Node.js 22 or newer.

```bash
git clone https://github.com/ntson9p/casion && cd casion
```
```bash
npm install && npm run build && npm start
```

Open <http://localhost:3570>. The MCP server is at `http://localhost:3570/mcp`.
Set `PORT` to change the port, and `HOST=0.0.0.0` to accept other computers.

To put it online, see [docs/hosting.md](docs/hosting.md).

## Connect an AI agent

**Claude Code**

```bash
claude mcp add casion -- node /path/to/casion/packages/mcp/dist/stdio.js
```

**Claude Desktop and other apps that start servers themselves**

```json
{ "mcpServers": { "casion": { "command": "node", "args": ["/path/to/casion/packages/mcp/dist/stdio.js"] } } }
```

**Claude on the web, and other online apps**: put the server online, then add its `https://…/mcp`
address as a custom connector.

| Tool | What it does |
|---|---|
| `calculate` | Any expression, exact and decimal, real or complex |
| `solve_equation` | One numerical solution of any equation (SOLVE) |
| `solve_polynomial`, `solve_linear_system`, `solve_inequality`, `solve_proportion` | EQN, INEQ and RATIO modes |
| `statistics`, `distribution` | STAT and DIST modes, with seven regressions |
| `function_table`, `matrix`, `vector`, `base_n` | TABLE, MATRIX, VECTOR and BASE-N modes |
| `press_keys` | Presses keys and reads the screen |
| `show_calculator` | Shows the working calculator in the chat, in apps that support MCP Apps |
| `reference` | Expression syntax, key names, menus, constants, conversions |

Every result includes the keys a person would press. Nothing is stored on the server: a
`calculator_id` contains the calculator's whole history of key presses, so any copy of the server can
continue from it.

## Develop

| Folder | Contents |
|---|---|
| `packages/engine` | The calculator itself: numbers, input, all modes, screen drawing. No browser or server code |
| `packages/web` | The web page, and the single-file version shown in chats |
| `packages/mcp` | The MCP server: over stdio, as a Node server, and as one web-standard `fetch` function |

```bash
npm run dev
```
```bash
npm run typecheck && npm run build && npm test && npm run test:browser
```

The tests replay the worked examples in the user's guide key by key. How close the calculator is to
the real one, and what is only inferred, is in [docs/fidelity.md](docs/fidelity.md). The reasons
behind the design are in [docs/research.md](docs/research.md).

---

This is an independent project. It is not made, endorsed or supported by CASIO. "CASIO" and
"fx-570VN PLUS" are trademarks of their owner and are used only to say which calculator's behaviour is
being reproduced. No CASIO firmware, artwork or manuals are included in this repository.
