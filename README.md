# casion

A scientific calculator for the web that behaves like three models: the **fx-570VN PLUS (2nd edition)**,
the **fx-580VN X** and the **fx-880BTG**. Each has its own keys in their own places, its own menus and its
own dot-matrix screen. AI agents can use them too, over [MCP](https://modelcontextprotocol.io).

![The three calculators side by side, each with its own keypad and screen](docs/screenshot.webp)

| | fx-570VN PLUS | fx-580VN X | fx-880BTG |
|---|---|---|---|
| What it covers | all 11 modes | all 12 apps | all 13 apps, with Spreadsheet and Math Box |
| Internal digits | 15 | 15 | 23 |
| Linear equations | 3 unknowns | 4 unknowns | 4 unknowns |
| Polynomials | degree 3 | degree 4 | degree 4 |
| Matrices | 3×3 | 4×4 | 4×4 |
| Table rows, with g(x) | 30, 20 | 45, 30 | 45, 30 |

- **Exact where the real one is exact**: `√8÷3+sin(30)` gives `(3+4√2)/6`, and a key steps through
  recurring decimals and decimals.
- **Works anywhere**: phone, tablet or computer, by touch or keyboard, in English or Vietnamese,
  without a network after the first visit.
- **Type maths and watch the keys**: type or paste `sqrt(8)/3 + sin(30)` and the calculator presses
  the keys for you.
- **For agents**: 16 tools, key-by-key control, and the calculator itself inside the chat.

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
| `solve_polynomial`, `solve_linear_system`, `solve_inequality`, `solve_proportion` | Equations, inequalities and proportions |
| `verify` | Whether an equality or inequality is true (fx-580VN X and fx-880BTG) |
| `statistics`, `distribution` | Statistics with seven regressions, and probability distributions |
| `function_table`, `matrix`, `vector`, `base_n` | Tables of a function, matrices, vectors and number bases |
| `press_keys` | Presses keys and reads the screen |
| `show_calculator` | Shows the working calculator in the chat, in apps that support MCP Apps |
| `reference` | Expression syntax, key names, menus, constants, conversions of each model |

Every tool takes an optional `model`. Without it the fx-570VN PLUS is used, or the fx-580VN X for problems
too large for it, such as four unknowns.

Every result includes the model and the keys a person would press on it. Nothing is stored on the server: a
`calculator_id` contains the calculator's whole history of key presses, so any copy of the server can
continue from it.

## Develop

| Folder | Contents |
|---|---|
| `packages/engine` | The calculators themselves: numbers, input, all modes and apps, screen drawing. No browser or server code. `src/wiz` holds the two newer models |
| `packages/web` | The web page, and the single-file version shown in chats |
| `packages/mcp` | The MCP server: over stdio, as a Node server, and as one web-standard `fetch` function |

```bash
npm run dev
```
```bash
npm run typecheck && npm run build && npm test && npm run test:browser
```

The tests replay the worked examples in the three user's guides key by key. How close the calculators are
to the real ones, and what is only inferred, is in [docs/fidelity.md](docs/fidelity.md). The reasons
behind the design are in [docs/research.md](docs/research.md).

---

This is an independent project. It is not made, endorsed or supported by CASIO. "CASIO", "fx-570VN PLUS",
"fx-580VN X" and "fx-880BTG" belong to their owner and are used only to say which calculator's behaviour is
being reproduced. No CASIO firmware, artwork or manuals are included in this repository. The screens of the
newer models use lettering based on Go Mono and DejaVu Sans Mono; their notices are in
[packages/engine/FONTS.md](packages/engine/FONTS.md).
