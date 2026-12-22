import '@fontsource/be-vietnam-pro/latin-500.css'
import '@fontsource/be-vietnam-pro/latin-700.css'
import '@fontsource/be-vietnam-pro/vietnamese-500.css'
import '@fontsource/be-vietnam-pro/vietnamese-700.css'
import './calculator.css'
import './page.css'
import { CalcError, TextError, keysFor, readText, restoreMemory, saveMemory, toLinear, type KeyId, type Row } from '@casion/engine'
import { Calculator } from './calculator.ts'
import { keysForEvent } from './keyboard.ts'
import { legend } from './legend.ts'
import { KEYS } from '@casion/engine'
import { TEXT, type Lang } from './i18n.ts'

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(`casion.${k}`)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(`casion.${k}`, v)
    } catch {
      // Private windows may refuse; the calculator still works.
    }
  },
}
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!

let lang: Lang = store.get('lang') === 'vi' || (!store.get('lang') && navigator.language.startsWith('vi')) ? 'vi' : 'en'
const machine = restoreMemory(store.get('memory'), { seed: crypto.getRandomValues(new Uint32Array(1))[0] })
const calc = new Calculator($('#calc'), { machine, screenLabel: TEXT[lang].screen })
const save = () => store.set('memory', saveMemory(machine))
addEventListener('pagehide', save)
document.addEventListener('visibilitychange', () => document.hidden && save())

// ---------------------------------------------------------------- typed maths

const input = $<HTMLInputElement>('#expr')
const note = $('#expr-note')
const strip = $('#expr-keys')

/** Label for a key in the strip: the legend it stands for after SHIFT or ALPHA. */
function strips(keys: KeyId[]): string {
  let mod = ''
  return keys
    .map((id) => {
      const k = KEYS.find((x) => x.id === id)!
      const cls = mod ? ` class="${mod}"` : ''
      const text = mod === 's' ? k.shift : mod === 'a' ? k.alpha : k.label
      mod = id === 'SHIFT' ? 's' : id === 'ALPHA' ? 'a' : ''
      return id === 'SHIFT' ? '<kbd class="s">SHIFT</kbd>' : id === 'ALPHA' ? '<kbd class="a">ALPHA</kbd>' : `<kbd${cls}><span>${legend(text ?? k.label)}</span></kbd>`
    })
    .join('')
}
let run = 0
async function typeMaths(text: string) {
  const mine = ++run
  let keys: KeyId[]
  try {
    let row: Row = readText(text, { baseN: machine.mode === 'BASE-N' })
    if (!machine.mathIn) row = toLinear(row)
    keys = keysFor(row)
  } catch (e) {
    if (!(e instanceof TextError || e instanceof CalcError)) throw e
    note.textContent = `${TEXT[lang].typeError}: ${e.message}`
    note.className = 'bad'
    return
  }
  note.textContent = TEXT[lang].typeHint
  note.className = ''
  strip.innerHTML = strips([...keys, '='])
  strip.hidden = false
  calc.press('AC')
  const marks = [...strip.children]
  const slow = !matchMedia('(prefers-reduced-motion: reduce)').matches && keys.length < 40
  for (const [i, k] of [...keys, '=' as const].entries()) {
    if (slow) await new Promise((r) => setTimeout(r, 90))
    if (mine !== run) return
    marks[i].classList.add('done')
    calc.press(k)
  }
}
$('#type').addEventListener('submit', (e) => {
  e.preventDefault()
  if (input.value.trim()) void typeMaths(input.value)
})

// ---------------------------------------------------------------- keyboard, copy, paste

const typing = () => document.activeElement instanceof HTMLInputElement
addEventListener('keydown', (e) => {
  if (typing()) return
  const onButton = document.activeElement?.matches('button, a, summary')
  if (onButton && (e.key === 'Enter' || e.key === ' ')) return
  const keys = keysForEvent(e, machine)
  if (!keys) return
  e.preventDefault()
  run++
  for (const k of keys) calc.press(k)
})
addEventListener('paste', (e) => {
  if (typing()) return
  const t = e.clipboardData?.getData('text/plain').trim()
  if (!t) return
  e.preventDefault()
  input.value = t
  void typeMaths(t)
})
addEventListener('copy', (e) => {
  if (typing() || String(getSelection())) return
  e.preventDefault()
  e.clipboardData?.setData('text/plain', calc.resultText())
})

// ---------------------------------------------------------------- page text

const RUN = 'git clone https://github.com/ntson9p/casion && cd casion && npm install && npm run build && npm start'
let agentUrl = ''
function words() {
  const t = TEXT[lang]
  document.documentElement.lang = lang
  document.title = t.title
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t[el.dataset.t as Exclude<keyof typeof t, 'names'>]
  const n = t.names
  $('#shortcuts').innerHTML = ([
    ['0–9 + - * / ( ) .', n.digits], ['Enter', n.enter], ['Backspace', n.del], ['Esc', n.ac], ['←  ↑  →  ↓', n.arrows], ['[  ]', n.shift], ['s  c  t', n.fn], ['g  l  r', n.logs], ['^  q  f', n.pow], ['p  e  a', n.consts], ['A–F  X  Y  M', n.vars], ['d  n', n.sd], ['m  u  w', n.mode], ['Ctrl+V  Ctrl+C', n.paste],
  ] as const).map(([k, v]) => `<tr><td>${k.split(/  +/).map((x) => `<kbd>${x}</kbd>`).join(' ')}</td><td>${v}</td></tr>`).join('')
  $('#agent-text').textContent = !agentUrl ? t.agentsOff : /^(localhost|127\.|\[::1\])/.test(location.hostname) ? t.agentsLocal : t.agentsOn
  $('#agent-code').textContent = agentUrl || RUN
  calc.el.querySelector('canvas')!.setAttribute('aria-label', t.screen)
}
$('#lang').addEventListener('click', () => {
  lang = lang === 'en' ? 'vi' : 'en'
  store.set('lang', lang)
  words()
})
$('#copy').addEventListener('click', async (e) => {
  await navigator.clipboard.writeText($('#agent-code').textContent!)
  const b = e.currentTarget as HTMLElement
  b.textContent = TEXT[lang].copied
  setTimeout(() => (b.textContent = TEXT[lang].copy), 1500)
})
words()
// The agent server, when it is the one serving this page, says so here.
fetch('./mcp-info.json')
  .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : undefined))
  .then((i) => {
    if (!i?.path) return
    agentUrl = new URL(i.path, location.href).href
    words()
  })
  .catch(() => undefined)

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js')
