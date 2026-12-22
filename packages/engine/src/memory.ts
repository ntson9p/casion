/** Save and restore what the real calculator keeps when switched off: mode, setup, variables, Ans, matrices and data. */
import { Decimal } from 'decimal.js'
import { DEFAULTS, Machine, type MachineOptions } from './machine.ts'
import { D15 } from './real.ts'

const VERSION = 1

export function saveMemory(m: Machine): string {
  const { mode, set, vars, ans, preAns, mats, vcts, base } = m
  return JSON.stringify({ v: VERSION, mode, set, vars, ans, preAns, mats, vcts, base }, function (key, value) {
    // Decimal has its own toJSON, so look at the original.
    const raw = (this as Record<string, unknown>)[key]
    if (Decimal.isDecimal(raw)) return { $d: raw.toString() }
    return typeof value === 'bigint' ? { $n: value.toString() } : value
  })
}

/** A calculator with saved memory, or a fresh one when the text is missing or unreadable. */
export function restoreMemory(text: string | null | undefined, opt: MachineOptions = {}): Machine {
  const m = new Machine(opt)
  if (!text) return m
  try {
    const s = JSON.parse(text, (_, v) => (v && typeof v === 'object' && '$d' in v ? new D15(v.$d) : v && typeof v === 'object' && '$n' in v ? BigInt(v.$n) : v))
    if (s.v !== VERSION) return m
    m.set = { ...structuredClone(DEFAULTS), ...s.set }
    m.enter(s.mode)
    Object.assign(m.vars, s.vars)
    m.ans = s.ans
    m.preAns = s.preAns
    m.mats = s.mats
    m.vcts = s.vcts
    m.base = s.base
    m.display()
    return m
  } catch {
    return new Machine(opt)
  }
}
