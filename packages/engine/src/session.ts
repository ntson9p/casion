/**
 * A calculator whose whole state is a short text: a random seed plus every key pressed so far.
 * Replaying the keys rebuilds it exactly, so nothing needs to be stored anywhere.
 */
import type { MachineOptions } from './machine.ts'
import { MODELS, MODEL_IDS, type Calculator, type ModelId } from './models.ts'
import type { KeyId } from './tokens.ts'

/** One character per key. The order is part of the format: never change it, only append. */
const ORDER: Record<ModelId, KeyId[]> = {
  570: 'SHIFT ALPHA UP DOWN LEFT RIGHT MODE ON CALC INT INV LOGAB FRAC SQRT SQ POW LOG LN NEG DMS HYP SIN COS TAN RCL ENG ( ) SD M+ 7 8 9 DEL AC 4 5 6 * / 1 2 3 + - 0 . EXP ANS ='.split(' ') as KeyId[],
  580: 'SHIFT ALPHA UP DOWN LEFT RIGHT MENU ON OPTN CALC INT X FRAC SQRT SQ POW LOGAB LN NEG DMS INV SIN COS TAN STO ENG ( ) SD M+ 7 8 9 DEL AC 4 5 6 * / 1 2 3 + - 0 . EXP ANS ='.split(' ') as KeyId[],
  880: 'ON HOME UP PGUP SETTINGS BACK LEFT OK RIGHT PGDN SHIFT VAR FUNC DOWN CATALOG TOOLS X FRAC SQRT POW SQ LOGAB ANS SIN COS TAN ( ) 7 8 9 DEL AC 4 5 6 * / 1 2 3 + - 0 . EXP FORMAT EXE'.split(' ') as KeyId[],
}
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const CODE = Object.fromEntries(MODEL_IDS.map((id) => [id, new Map(ORDER[id].map((k, i) => [k, ALPHABET[i]]))])) as Record<ModelId, Map<KeyId, string>>
const KEY = Object.fromEntries(MODEL_IDS.map((id) => [id, new Map(ORDER[id].map((k, i) => [ALPHABET[i], k]))])) as Record<ModelId, Map<string, KeyId>>

export interface SessionOptions extends Omit<MachineOptions, 'seed'> {
  model?: ModelId
}

export const MAX_KEYS = 4000

export class SessionError extends Error {}
const FORM = /^c(1|580|880)\.([0-9a-z]{1,7})\.([\w-]*)$/
const UNKNOWN = 'That is not a calculator_id from this server. Leave it out to start a new calculator.'

export class Session {
  readonly seed: number
  readonly keys: KeyId[] = []
  readonly model: ModelId
  readonly machine: Calculator

  constructor(seed: number, { model = '570', ...opt }: SessionOptions = {}) {
    this.seed = seed >>> 0
    this.model = model
    this.machine = MODELS[model].create({ ...opt, seed: this.seed })
  }
  /** Press keys one by one. `stop` is asked before each key, for callers with a time limit. */
  press(keys: readonly KeyId[], stop?: () => void): this {
    if (this.keys.length + keys.length > MAX_KEYS) throw new SessionError(`This calculator has reached its limit of ${MAX_KEYS} key presses. Start a new one.`)
    for (const k of keys) {
      stop?.()
      this.machine.press(k)
      this.keys.push(k)
    }
    return this
  }
  get id(): string {
    // The first model came before the others and keeps its short prefix.
    return `c${this.model === '570' ? 1 : this.model}.${this.seed.toString(36)}.${this.keys.map((k) => CODE[this.model].get(k)).join('')}`
  }
  /** Which model an id belongs to. */
  static modelOf(id: string): ModelId {
    const m = FORM.exec(id.trim())?.[1]
    if (!m) throw new SessionError(UNKNOWN)
    return m === '1' ? '570' : (m as ModelId)
  }
  static open(id: string, opt: Omit<SessionOptions, 'model'> = {}, stop?: () => void): Session {
    const m = FORM.exec(id.trim())
    const model = m?.[1] === '1' ? '570' : (m?.[1] as ModelId)
    const keys = m && [...m[3]].map((c) => KEY[model].get(c))
    if (!m || !keys || keys.includes(undefined)) throw new SessionError(UNKNOWN)
    return new Session(parseInt(m[2], 36), { ...opt, model }).press(keys as KeyId[], stop)
  }
}
/** For the test that keeps the format in step with the keyboard. */
export const sessionCoversKeyboard = () => MODEL_IDS.every((id) => MODELS[id].keys.every((k) => CODE[id].has(k.id)) && ORDER[id].length === MODELS[id].keys.length)
