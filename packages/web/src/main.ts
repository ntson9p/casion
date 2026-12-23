import '@fontsource/be-vietnam-pro/latin-500.css'
import '@fontsource/be-vietnam-pro/latin-700.css'
import '@fontsource/be-vietnam-pro/vietnamese-500.css'
import '@fontsource/be-vietnam-pro/vietnamese-700.css'
import './calculator.css'
import './page.css'
import { CalcError, MODELS, MODEL_IDS, TextError, keysForText, makeRoom, modelOf, restoreMemory, saveMemory, type KeyId, type ModelId } from '@casion/engine'
import { Calculator } from './calculator.ts'
import { keysForEvent } from './keyboard.ts'
import { legend } from './legend.ts'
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
/** Each model keeps its own memory. The first one was there before the others and has no number in its name. */
const slot = (id: ModelId) => (id === '570' ? 'memory' : `memory.${id}`)
const recall = (id: ModelId) => restoreMemory(store.get(slot(id)), id, { seed: crypto.getRandomValues(new Uint32Array(1))[0] })
const chosen = MODEL_IDS.find((id) => id === store.get('model')) ?? '570'
const calc = new Calculator($('#calc'), { machine: recall(chosen), screenLabel: TEXT[lang].screen, modelLabel: TEXT[lang].model, onModel: change })
const save = () => store.set(slot(modelOf(calc.machine).id), saveMemory(calc.machine))
function change(id: ModelId) {
  save()
  run++
  store.set('model', id)
  calc.use(recall(id))
  strip.hidden = true
  note.textContent = TEXT[lang].typeHint
  note.className = ''
  words()
}
addEventListener('pagehide', save)
document.addEventListener('visibilitychange', () => document.hidden && save())

// ---------------------------------------------------------------- typed maths

const input = $<HTMLInputElement>('#expr')
const note = $('#expr-note')
const strip = $('#expr-keys')

/** Label for a key in the strip: the legend it stands for after SHIFT or ALPHA. */
function strips(keys: KeyId[]): string {
  let mod = ''
  const { id: model, keys: all } = modelOf(calc.machine)
  return keys
    .map((id) => {
      const k = all.find((x) => x.id === id)!
      const cls = mod ? ` class="${mod}"` : ''
      const text = mod === 's' ? k.shift : mod === 'a' ? k.alpha : k.label
      mod = id === 'SHIFT' ? 's' : id === 'ALPHA' ? 'a' : ''
      return id === 'SHIFT' ? `<kbd class="s">${model === '880' ? legend('↑') : 'SHIFT'}</kbd>` : id === 'ALPHA' ? '<kbd class="a">ALPHA</kbd>' : `<kbd${cls}><span>${legend(text ?? k.label)}</span></kbd>`
    })
    .join('')
}
let run = 0
async function typeMaths(text: string) {
  const mine = ++run
  const say = (t: string, bad = true) => {
    note.textContent = t
    note.className = bad ? 'bad' : ''
  }
  if (!makeRoom(calc.machine, (k) => calc.press(k))) return say(TEXT[lang].typeNowhere)
  let keys: KeyId[]
  try {
    keys = keysForText(calc.machine, text)
  } catch (e) {
    if (!(e instanceof TextError || e instanceof CalcError)) throw e
    return say(`${TEXT[lang].typeError}: ${e.message}`)
  }
  say(TEXT[lang].typeHint, false)
  keys.push(modelOf(calc.machine).id === '880' ? 'EXE' : '=')
  strip.innerHTML = strips(keys)
  strip.hidden = false
  const marks = [...strip.children]
  const slow = !matchMedia('(prefers-reduced-motion: reduce)').matches && keys.length < 40
  for (const [i, k] of keys.entries()) {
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

const typing = () => document.activeElement?.matches('input, select')
addEventListener('keydown', (e) => {
  // After choosing a model, the next digit already goes to the calculator.
  if (document.activeElement?.matches('.calc select') && /^[^a-z ]$/i.test(e.key)) (document.activeElement as HTMLElement).blur()
  if (typing()) return
  const onButton = document.activeElement?.matches('button, a, summary')
  if (onButton && (e.key === 'Enter' || e.key === ' ')) return
  const keys = keysForEvent(e, calc.machine)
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
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t[el.dataset.t as Exclude<keyof typeof t, 'names' | 'modelList'>].replaceAll('fx-', 'fx\u2060-\u2060')
  const n = t.names
  const { id } = modelOf(calc.machine)
  const own: [string, string][] = id === '570'
    ? [['A–F  X  Y  M', n.vars], ['d  n', n.sd], ['m  u  w', n.mode]]
    : id === '580'
      ? [['A–F  x  y  z  M', n.vars], ['d  n', n.sd], ['m  u  w  k', n.menu]]
      : [['A–F  x  y  z', n.vars], ['d  n', n.format], ['m  u  b  k', n.home], ['h  v', n.lists], ['PgUp  PgDn', n.page]]
  $('#shortcuts').innerHTML = [
    ['0–9 + - * / ( ) .', n.digits], ['Enter', id === '880' ? 'EXE' : n.enter], ['Backspace', n.del], ['Esc', n.ac], ['←  ↑  →  ↓', n.arrows], [id === '880' ? '[' : '[  ]', id === '880' ? 'SHIFT' : n.shift], ['s  c  t', n.fn], ['g  l  r', n.logs], ['^  q  f', n.pow], ['p  e  a', n.consts], ...own, ['Ctrl+V  Ctrl+C', n.paste],
  ].map(([k, v]) => `<tr><td>${k.split(/  +/).map((x) => `<kbd>${x}</kbd>`).join(' ')}</td><td>${v}</td></tr>`).join('')
  $('#shortcuts-more').textContent = id === '880' ? t.onlyMenus : ''
  $('#models').innerHTML = MODEL_IDS.map((m) => `<tr><td>${MODELS[m].name}</td><td>${t.modelList[m]}</td></tr>`).join('')
  $('#agent-text').textContent = !agentUrl ? t.agentsOff : /^(localhost|127\.|\[::1\])/.test(location.hostname) ? t.agentsLocal : t.agentsOn
  $('#agent-code').textContent = agentUrl || RUN
  calc.name(t.screen, t.model)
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
