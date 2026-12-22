/** The calculator shown inside a chat (MCP App). It continues from the agent's calculator and reports back what the user does. */
import { App } from '@modelcontextprotocol/ext-apps'
import { MAX_KEYS, Machine, Session, describe } from '@casion/engine'
import { Calculator } from './calculator.ts'
import { keysForEvent } from './keyboard.ts'

let session = new Session(crypto.getRandomValues(new Uint32Array(1))[0])
const app = new App({ name: 'casion', version: '0.1.0' }, {}, { autoResize: true })
const calc = new Calculator(document.body, { machine: session.machine, screenLabel: 'Calculator display', onKey: (k) => {
  session.keys.push(k)
  report()
} })

function open(id: unknown): boolean {
  if (typeof id !== 'string') return false
  try {
    session = Session.open(id)
  } catch {
    return false
  }
  calc.machine = session.machine as Machine
  calc.refresh()
  return true
}

let timer: ReturnType<typeof setTimeout> | undefined
/** Tell the chat what is on the screen now, once the user pauses. */
function report() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (session.keys.length > MAX_KEYS) return
    const screen = describe(session.machine.display())
    const can = app.getHostCapabilities()
    if (can?.updateModelContext) {
      void app.updateModelContext({
        content: [{ type: 'text', text: `The user pressed keys on the calculator in the chat. It now shows:\n${screen.lines.join('\n')}\ncalculator_id: ${session.id}` }],
        structuredContent: { calculator_id: session.id, ...screen },
      }).catch(() => undefined)
    }
    if (can?.viewState && !can.viewState.readOnly) void app.setViewState({ calculator_id: session.id }).catch(() => undefined)
  }, 500)
}

addEventListener('keydown', (e) => {
  if (document.activeElement?.matches('button') && (e.key === 'Enter' || e.key === ' ')) return
  const keys = keysForEvent(e, session.machine)
  if (!keys) return
  e.preventDefault()
  for (const k of keys) calc.press(k)
})
addEventListener('copy', (e) => {
  e.preventDefault()
  e.clipboardData?.setData('text/plain', calc.resultText())
})

let restored = false
app.ontoolresult = (r) => {
  // Coming back to an old chat: what the user last left on the calculator wins.
  if (!restored) open((r.structuredContent as { calculator_id?: string } | undefined)?.calculator_id)
}
app.onteardown = () => ({})
app.connect().then(() => {
  restored = open(app.getHostContext()?.viewState?.calculator_id)
}, () => undefined)
