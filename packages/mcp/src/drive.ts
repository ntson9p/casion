/** Works a calculator the way a person would: every tool presses real keys and reads the screen. */
import { MAX_KEYS, Machine, Session, SessionError, TextError, UnknownKey, describe, keysFor, parseKeys, readText, realViews, toLinear, viewText, type KeyId, type Row, type ScreenText, type Value } from '@casion/engine'

/** A problem the caller can fix; its message is shown to the agent. */
export class ToolError extends Error {}

const WHY: Record<string, string> = {
  'Math ERROR': 'The calculation is impossible (such as dividing by zero) or its result is outside ±9.999999999×10^99.',
  'Syntax ERROR': 'The expression is not written in a way the calculator understands.',
  'Stack ERROR': 'The expression nests too deeply.',
  'Argument ERROR': 'A function received a value it does not accept.',
  'Dimension ERROR': 'The matrix or vector sizes do not fit this operation.',
  'Variable ERROR': 'SOLVE needs an equation that contains the variable to solve for.',
  "Can't Solve": 'No solution was found from this starting value. Try another start.',
  'Insufficient MEM': 'There is more data than the calculator can hold.',
  'Time Out': 'The calculation did not reach the required accuracy in time.',
}
const TIME_LIMIT = 5000

export interface Num {
  /** As the calculator shows it, exact when possible: 2√3, 7/6, π/4. */
  text: string
  /** Up to 15 significant digits. */
  decimal: string
}

const joinDigits = (k: readonly KeyId[]) => k.join(' ').replace(/(?<=(?:^| )[\d. ]*[\d.]) (?=[\d.](?: |$))/g, '')

export class Drive {
  s: Session
  /** The keys pressed, spaced so that numbers stay together. */
  private pressed: string[] = []
  private until = Date.now() + TIME_LIMIT
  private stop = () => {
    if (Date.now() > this.until) throw new ToolError('This took too long. Use fewer or simpler calculations.')
  }

  constructor(id?: string) {
    try {
      this.s = id ? Session.open(id, {}, this.stop) : new Session(crypto.getRandomValues(new Uint32Array(1))[0])
    } catch (e) {
      throw e instanceof SessionError ? new ToolError(e.message) : e
    }
  }
  get m(): Machine {
    return this.s.machine
  }
  screen(): ScreenText {
    return describe(this.m.display())
  }

  /** Press keys, given by name. */
  keys(k: string): this {
    try {
      this.s.press(parseKeys(k), this.stop)
      if (k.trim()) this.pressed.push(k.trim())
    } catch (e) {
      if (e instanceof UnknownKey) throw new ToolError(`"${e.message}" is not a key. Call the reference tool with topic "keys" for the list.`)
      if (e instanceof SessionError) throw new ToolError(e.message)
      throw e
    }
    return this
  }
  /** Type maths written as text. Grids and prompts only take one-line input. */
  text(t: string | number, line = !this.m.mathIn): this {
    const s = String(t)
    try {
      const row = readText(s, { baseN: this.m.mode === 'BASE-N' })
      return this.keys(joinDigits(keysFor(line ? toLinear(row) : row)))
    } catch (e) {
      if (e instanceof TextError) throw new ToolError(`Cannot read "${s}" at position ${e.at + 1}: ${e.message}. Call the reference tool with topic "syntax" for what can be written.`)
      if (e instanceof Error && e.name === 'CalcError') throw new ToolError(`"${s}" cannot be entered here.`)
      throw e
    }
  }
  /** Press a key that calculates, and turn the calculator's error screen into a message. */
  go(k = '='): this {
    this.keys(k)
    const { error } = this.screen()
    if (!error) return this
    // Pressing ▶ on the real thing jumps to the place of the error; do that on a copy.
    const at = describe(Session.open(this.s.id).press(['RIGHT']).machine.display()).lines[0]
    throw new ToolError(`${error}${at.includes('▌') ? ` at ▌ in ${at}` : ''}. ${WHY[error] ?? ''}`.trim())
  }

  /** The keys as text that press_keys accepts. */
  keyText(): string {
    return this.pressed.join(' ')
  }
  num(v: Value | 'ERROR' | undefined): Num {
    if (v === undefined || v === 'ERROR') return { text: 'ERROR', decimal: '' }
    const f = { ...this.m.format(), math: true }
    const one = (r: Extract<Value, { k: 'r' }>) => ({ text: viewText(realViews(r, f)[0]), decimal: r.d.toString() })
    if (v.k === 'r') return one(v)
    if (v.k !== 'c') throw new Error('not a number')
    const [a, b] = [one(v.re), one(v.im)]
    const sign = b.decimal.startsWith('-') ? '' : '+'
    return { text: v.re.d.isZero() ? `${b.text}i` : `${a.text}${sign}${b.text}i`, decimal: v.re.d.isZero() ? `${b.decimal}i` : `${a.decimal}${sign}${b.decimal}i` }
  }
}
export { MAX_KEYS, type Row }
