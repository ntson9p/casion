/** Save and restore what the real calculators keep when switched off: app, settings, variables, Ans, matrices and data. */
import { Decimal } from 'decimal.js'
import { DEFAULTS, Machine, type MachineOptions } from './machine.ts'
import { MODELS, modelOf, type Calculator, type ModelId } from './models.ts'
import { D15, D23 } from './real.ts'
import { Fx880 } from './wiz/m880.ts'
import { WIZ_DEFAULTS } from './wiz/types.ts'

const VERSION = 1

/** Everything that is kept, by name. */
function kept(m: Calculator): object {
  const { set, vars, ans, preAns, mats, vcts } = m
  const all = { set, vars, ans, preAns, mats, vcts }
  if (m instanceof Machine) return { ...all, mode: m.mode, base: m.base }
  // Sample data stay in the fx-880BTG until they are deleted; its Verify is always off after switching on.
  return { ...all, app: m.app, ...(m instanceof Fx880 ? { stat: m.stat, set: { ...set, verify: false } } : {}) }
}

export function saveMemory(m: Calculator): string {
  return JSON.stringify({ v: VERSION, model: modelOf(m).id, ...kept(m) }, function (key, value) {
    // Decimal has its own toJSON, so look at the original.
    const raw = (this as Record<string, unknown>)[key]
    if (Decimal.isDecimal(raw)) return { $d: raw.toString() }
    return typeof value === 'bigint' ? { $n: value.toString() } : value
  })
}

/** A calculator with saved memory, or a fresh one when the text is missing, unreadable or of another model. */
export function restoreMemory(text: string | null | undefined, model?: '570', opt?: MachineOptions): Machine
export function restoreMemory(text: string | null | undefined, model: ModelId, opt?: MachineOptions): Calculator
export function restoreMemory(text: string | null | undefined, model: ModelId = '570', opt: MachineOptions = {}): Calculator {
  const { create } = MODELS[model]
  const m = create(opt)
  if (!text) return m
  try {
    const D = model === '880' ? D23 : D15
    const s = JSON.parse(text, (_, v) => (v && typeof v === 'object' && '$d' in v ? new D(v.$d) : v && typeof v === 'object' && '$n' in v ? BigInt(v.$n) : v))
    // Text saved before there was a choice names no model.
    if (s.v !== VERSION || (s.model ?? '570') !== model) return m
    m.set = { ...structuredClone(m instanceof Machine ? DEFAULTS : WIZ_DEFAULTS), ...s.set }
    if (m instanceof Machine) m.enter(s.mode)
    Object.assign(m.vars, s.vars)
    m.ans = s.ans
    m.preAns = s.preAns
    m.mats = s.mats
    m.vcts = s.vcts
    if (m instanceof Machine) m.base = s.base
    else {
      m.stat = s.stat
      m.resume(s.app)
    }
    m.display()
    return m
  } catch {
    return create(opt)
  }
}
