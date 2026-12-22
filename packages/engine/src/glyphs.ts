/** Raised and lowered characters are kept as private-use codes, so that a line stays a plain string. */
const LOW: Record<string, string> = { '\uE2FF': '∞', '\uE2FE': 'μ', '\uE2FD': 'τ', '\uE2FC': 'θ' }
const TO_LOW = Object.fromEntries(Object.entries(LOW).map(([a, b]) => [b, a]))

/** Mark characters as subscripts for the screen fonts. */
export const sub = (s: string) => [...s].map((c) => TO_LOW[c] ?? String.fromCharCode(0xe100 + c.charCodeAt(0))).join('')
/** Mark characters as superscripts. */
export const sup = (s: string) => [...s].map((c) => String.fromCharCode(0xe300 + c.charCodeAt(0))).join('')

/** The character behind such a code, and whether it is raised or lowered. */
export function placed(ch: string): { ch: string; at: 'low' | 'high' } | undefined {
  const c = ch.codePointAt(0)!
  if (c >= 0xe100 && c < 0xe300) return { ch: LOW[ch] ?? String.fromCharCode(c - 0xe100), at: 'low' }
  if (c >= 0xe300 && c < 0xe700) return { ch: String.fromCharCode(c - 0xe300), at: 'high' }
  return undefined
}
