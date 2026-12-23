/** Works a calculator the way a person would: every tool presses real keys and reads the screen. */
import { MAX_KEYS, MODELS, Session, SessionError, TextError, UnknownKey, keyGroupsForText, onOneLine, parseKeys, plainGlyphs, readScreen, realViews, viewText, type Calculator, type KeyId, type ModelId, type Row, type ScreenText, type Value, type View } from '@casion/engine'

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
  'Cannot Solve': 'No solution was found from this starting value. Try another start.',
  'Insufficient MEM': 'There is more data than the calculator can hold.',
  'Memory ERROR': 'There is more data than the calculator can hold.',
  'Range ERROR': 'The table would have more rows than the calculator can hold.',
  'Not Defined': 'The function or matrix has not been defined.',
  'Circular ERROR': 'A function or cell refers to itself.',
  'No Operator': 'The expression needs one of = ≠ > < ≥ ≤.',
  'Time Out': 'The calculation did not reach the required accuracy in time.',
}
const TIME_LIMIT = 5000

export interface Num {
  /** As the calculator shows it, exact when possible: 2√3, 7/6, π/4. */
  text: string
  /** Every digit the calculator keeps: 15, or 23 on the fx-880BTG. */
  decimal: string
}

/** Write numbers in one piece: "12.5" rather than "1 2 . 5". Digits that answer a menu stay alone. */
const written = (groups: KeyId[][]) => groups.map((g, i) => {
  const digit = (x: KeyId[] | undefined) => x?.length === 1 && /^[\d.]$/.test(x[0])
  return (i && !(digit(g) && digit(groups[i - 1])) ? ' ' : '') + g.join(' ')
}).join('')

export class Drive<M extends Calculator = Calculator> {
  s: Session
  /** The keys pressed, spaced so that numbers stay together. */
  private pressed: string[] = []
  private until = Date.now() + TIME_LIMIT
  private stop = () => {
    if (Date.now() > this.until) throw new ToolError('This took too long. Use fewer or simpler calculations.')
  }

  constructor(model: ModelId = '570', id?: string) {
    try {
      this.s = id ? Session.open(id, {}, this.stop) : new Session(crypto.getRandomValues(new Uint32Array(1))[0], { model })
    } catch (e) {
      throw e instanceof SessionError ? new ToolError(e.message) : e
    }
  }
  get m(): M {
    return this.s.machine as M
  }
  get model(): ModelId {
    return this.s.model
  }
  /** The key that calculates. */
  get exe(): KeyId {
    return this.model === '880' ? 'EXE' : '='
  }
  screen(): ScreenText {
    return readScreen(this.m)
  }
  /** What the screen would show after more keys. */
  after(keys: readonly KeyId[]): ScreenText {
    return readScreen(this.copy().press(keys).machine)
  }
  copy(): Session {
    return Session.open(this.s.id, {}, this.stop)
  }

  press(keys: readonly KeyId[], text = keys.join(' ')): this {
    try {
      this.s.press(keys, this.stop)
      if (text.trim()) this.pressed.push(text.trim())
    } catch (e) {
      throw e instanceof SessionError ? new ToolError(e.message) : e
    }
    return this
  }
  /** Press keys, given by name. */
  keys(k: string): this {
    try {
      return this.press(parseKeys(k, MODELS[this.model].keys), k)
    } catch (e) {
      if (e instanceof UnknownKey) throw new ToolError(`"${e.message}" is not a key of the ${MODELS[this.model].name}. Call the reference tool with topic "keys" for the list.`)
      throw e
    }
  }
  /** Type maths written as text. Grids and prompts only take one-line input. */
  text(t: string | number, line = onOneLine(this.m)): this {
    const s = String(t)
    try {
      const keys = keyGroupsForText(this.m, s, line)
      return this.press(keys.flat(), written(keys))
    } catch (e) {
      if (e instanceof TextError) throw new ToolError(`Cannot read "${s}"${e.at ? ` at position ${e.at + 1}` : ''}: ${e.message}. Call the reference tool with topic "syntax" for what can be written.`)
      if (e instanceof Error && e.name === 'CalcError') throw new ToolError(`"${s}" cannot be entered here.`)
      throw e
    }
  }
  /** Press a key that calculates, and turn the calculator's error screen into a message. */
  go(k: string = this.exe): this {
    this.keys(k)
    const { error } = this.screen()
    if (!error) return this
    // Pressing ▶ on the real thing jumps to the place of the error; do that on a copy.
    const at = this.after(['RIGHT']).lines.find((l) => l.includes('▌'))
    throw new ToolError(`${error}${at ? ` at ▌ in ${at}` : ''}. ${WHY[error] ?? ''}`.trim())
  }

  /** The keys as text that press_keys accepts. */
  keyText(): string {
    return this.pressed.join(' ')
  }
  view(v: View): string {
    return plainGlyphs(viewText(v)).replace('\n', '; ')
  }
  num(v: Value | string | undefined): Num {
    if (v === undefined || typeof v === 'string') return { text: 'ERROR', decimal: '' }
    const f = { ...this.m.format(), math: true }
    const one = (r: Extract<Value, { k: 'r' }>) => ({ text: this.view(realViews(r, f)[0]), decimal: r.d.toString() })
    if (v.k === 'r') return one(v)
    if (v.k !== 'c') throw new Error('not a number')
    const [a, b] = [one(v.re), one(v.im)]
    const part = (t: string) => `${t === '1' ? '' : t === '-1' ? '-' : t}i`
    const both = (re: string, im: string) => (v.re.d.isZero() ? im : `${re}${im.startsWith('-') ? '' : '+'}${im}`)
    return { text: both(a.text, part(b.text)), decimal: both(a.decimal, part(b.decimal)) }
  }
}
export { MAX_KEYS, type Row }
