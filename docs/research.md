# Research

Findings gathered in December 2026, and the decisions that followed. Section 1 was written before the first
code; section 1b when the two newer models were added.

## 1. The model

| | fx-570VN PLUS (2nd ed.) | fx-580VN X | fx-880BTG |
|---|---|---|---|
| Official manual (Vietnamese) | [105 pages][m570] | [192 pages][m580] | [176 pages][m880] |
| Internal precision | 15 digits | 15 digits | 23 digits |
| Simultaneous equations | up to 3 unknowns | up to 4 unknowns | up to 4 unknowns |
| Largest matrix | 3 x 3 | 4 x 4 | 4 x 4 |
| Table rows (with g(x)) | 30 (20) | 45 (30) | 45 (30) |
| Polynomial equations | up to degree 3 | up to degree 4 | up to degree 4 |
| How features are reached | printed on the keys + numbered menus | keys + icon menu | mostly nested menus (Catalog) |
| Extras | - | - | Spreadsheet, Math Box, QR Code |

- Retailers describe the 2nd edition as a new case and key design with no functional change. CASIO does
  not publish a comparison, but the 2nd-edition manual has the same page count as the manual above and
  the pages sampled match.
- The model has 11 modes: COMP, CMPLX, STAT, BASE-N, EQN, MATRIX, TABLE, VECTOR, INEQ, RATIO, DIST.
- The manual specifies what is needed for a faithful rebuild: the 13-level priority order, implicit
  multiplication (`6/2(1+2)` is `6/(2(1+2))`), input range of every function, the limits of the exact
  root form, recurring-decimal rules, the 99-byte input limit and all error types.

**Decision:** this model first, with model facts (keys, menus, limits) kept in data, separate from the
maths, so that other models can be added.

## 1b. The two newer models

| | fx-580VN X | fx-880BTG |
|---|---|---|
| Screen, with the line of status signs | 192 x 71 dots | 192 x 71 dots |
| Languages of the menus | English, Vietnamese | English, Vietnamese |
| Constants | 47, CODATA 2014 | 47, CODATA 2018 |
| Statistics rows (with y or frequency, with both) | 160 (80, 53) | 160 (80, 53) |
| Choosing from a menu | number and letter keys | arrows and OK |
| Verify | an app | a switch in Tools |
| Solver | `SHIFT` `CALC` | in the Equation app |

- They share most of their behaviour with each other and little of it with the fx-570VN PLUS. So the maths is
  shared by all three, and the screens, menus and input are written once for the two newer models
  (`packages/engine/src/wiz`), with one file for what only each of them has (`m580.ts`, `m880.ts`).
- The older model was left as it was, so everything tested on it before still holds.
- The guides' pictures were measured to place text and lines on the screen. The lettering itself is not
  copied: it is drawn for this project or made from openly licensed fonts.
- The QR codes of the real fx-880BTG lead to a CASIO website. Ours hold the calculation as plain text.
- A newer fx-880BTG PLUS exists. It is not covered.

## 2. How to build the calculator core

| Approach | Verdict | Why |
|---|---|---|
| Own engine written from the manual | **chosen** | Legal to publish, testable against every example in the manual, runs in browser and server alike |
| Emulate the CPU and run CASIO's firmware | rejected | The ROM is CASIO's copyright and could not ship in this public repo. [casio-emu-rs][rs] is a strong GPL-3.0 emulator but does not list this model |
| Wrap a general maths library (math.js etc.) | rejected | Different precedence, precision, result forms and errors, so answers would differ from the real device |

Arithmetic is decimal with 15 significant digits, not JavaScript floats. Measured here:

| Expression | JS float | 15-digit decimal |
|---|---|---|
| `0.1 + 0.2 - 0.3` | 5.55e-17 | 0 |
| `1/3*3 - 1` | 0 | -1e-15 |

Measured cost with decimal.js 10.6 at 15 digits: add 0.2 us, divide 1.2 us, sin 22 us, power 55 us.
Integrals and SOLVE take hundreds to thousands of evaluations, so budget tens of milliseconds for them.
Exact results (fractions, roots, multiples of pi) need a separate exact number type beside the decimal one.

## 3. MCP

- Current spec: [2026-07-28][spec]. It removes sessions and the `initialize` handshake; state that spans
  calls must be an explicit handle passed as a tool argument. HTTP+SSE, Roots, Sampling and Logging are
  deprecated and will not be used.
- The official TypeScript SDK v2 (`@modelcontextprotocol/server`) serves 2026-07-28 and older 2025-era
  clients from [one endpoint][sdk], so nothing special is needed for older clients.
- [MCP Apps][apps] lets the server show an interactive UI in the chat. Listed as supported by Claude,
  Claude Desktop, VS Code Copilot, Microsoft 365 Copilot, Goose and others.
- State between key presses needs no storage: the handle given to the agent contains every key pressed so
  far, and replaying them rebuilds the calculator.
- **Decision:** calculation tools, key-by-key control and the calculator shown in chat; no stored user data.
- WebMCP (a page offering tools to a browser's own agent) is not ready to rely on: a Chrome trial whose
  API has moved from `navigator.modelContext` to `document.modelContext`, and whose [current draft][webmcp]
  registers tools on `window.toolManager`.

## 4. Hosting

**Decision:** choose later. The code stays portable: see [hosting.md](hosting.md).

| Host | Free plan | Note |
|---|---|---|
| Cloudflare Workers | 100,000 requests/day, **10 ms CPU per request** | Typical requests measured 2 to 5 ms; heavy integrals exceed 10 ms. The paid plan lifts this |
| Vercel Hobby | 1M calls and 4 CPU-hours/month, up to 300 s per call | Check the plan's terms before any commercial use |
| GitHub Pages | Static files only | Fine for the web page, cannot host a remote MCP server |

[m570]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-vi/f/fx-570VNPLUS_VI.pdf
[m580]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-vi/f/fx-580VNX_VI.pdf
[m880]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-vi/f/fx-880BTG_VI.pdf
[rs]: https://github.com/devilAPI/casio-emu-rs
[spec]: https://modelcontextprotocol.io/specification/2026-07-28/changelog
[sdk]: https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28
[apps]: https://modelcontextprotocol.io/extensions/apps/overview
[webmcp]: https://github.com/webmachinelearning/webmcp
