/**
 * A calculator whose whole state is a short text: a random seed plus every key pressed so far.
 * Replaying the keys rebuilds it exactly, so nothing needs to be stored anywhere.
 */
import { Machine, type MachineOptions } from './machine.ts'
import { KEY_IDS, type KeyId } from './tokens.ts'

/** One character per key. The order is part of the format: never change it, only append. */
const ORDER = 'SHIFT ALPHA UP DOWN LEFT RIGHT MODE ON CALC INT INV LOGAB FRAC SQRT SQ POW LOG LN NEG DMS HYP SIN COS TAN RCL ENG ( ) SD M+ 7 8 9 DEL AC 4 5 6 * / 1 2 3 + - 0 . EXP ANS ='.split(' ') as KeyId[]
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const CODE = new Map(ORDER.map((k, i) => [k, ALPHABET[i]]))
const KEY = new Map(ORDER.map((k, i) => [ALPHABET[i], k]))

export const MAX_KEYS = 4000

export class SessionError extends Error {}

export class Session {
  readonly seed: number
  readonly keys: KeyId[] = []
  readonly machine: Machine

  constructor(seed: number, opt: Omit<MachineOptions, 'seed'> = {}) {
    this.seed = seed >>> 0
    this.machine = new Machine({ ...opt, seed: this.seed })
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
    return `c1.${this.seed.toString(36)}.${this.keys.map((k) => CODE.get(k)).join('')}`
  }
  static open(id: string, opt: Omit<MachineOptions, 'seed'> = {}, stop?: () => void): Session {
    const m = /^c1\.([0-9a-z]{1,7})\.([\w-]*)$/.exec(id.trim())
    const keys = m && [...m[2]].map((c) => KEY.get(c))
    if (!m || !keys || keys.includes(undefined)) throw new SessionError('That is not a calculator_id from this server. Leave it out to start a new calculator.')
    return new Session(parseInt(m[1], 36), opt).press(keys as KeyId[], stop)
  }
}
/** For the test that keeps the format in step with the keyboard. */
export const sessionCoversKeyboard = () => KEY_IDS.every((k) => CODE.has(k)) && ORDER.length === KEY_IDS.length
