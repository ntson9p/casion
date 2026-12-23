/** Read ordinary typed maths ("sin(30)+2^3/4") into calculator input, and work out which keys enter it. */
import { CONSTANTS, CONVERSIONS } from './constants.ts'
import { CalcError } from './errors.ts'
import { isTpl } from './editor.ts'
import { SCI_CONSTANTS, UNIT_LIST } from './science.ts'
import { TOK, TPL, tok, type KeyId, type Row, type TplKind } from './tokens.ts'

export class TextError extends Error {
  /** Character position in the text. */
  at: number
  constructor(message: string, at: number) {
    super(message)
    this.at = at
  }
}

/** Function names; the value is a token, or a template with its arguments in slot order. */
const FN: Record<string, string> = {
  sin: 'sin(', cos: 'cos(', tan: 'tan(', ln: 'ln(', gcd: 'GCD(', lcm: 'LCM(', int: 'Int(', trunc: 'Int(', intg: 'Intg(', floor: 'Intg(', rnd: 'Rnd(', round: 'Rnd(', ranint: 'RanInt#(', 'ranint#': 'RanInt#(', randint: 'RanInt#(',
  arg: 'arg(', conjg: 'Conjg(', conj: 'Conjg(', det: 'det(', trn: 'Trn(', transpose: 'Trn(', pol: 'Pol(', rec: 'Rec(', not: 'Not(', neg: 'Neg(',
  P: 'P(', Q: 'Q(', R: 'R(',
}
for (const f of ['sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh']) {
  FN[f] = `${f}(`
  for (const n of [`a${f}`, `arc${f}`, `${f}⁻¹`, `${f}^-1`, `${f}^(-1)`]) FN[n] = `a${f}(`
}
const TEMPLATES: Record<string, [TplKind, number, number[]?]> = {
  sqrt: ['sqrt', 1], cbrt: ['cbrt', 1], root: ['root', 2], nthroot: ['root', 2], abs: ['abs', 1], exp: ['exp', 1],
  integral: ['int', 3], integrate: ['int', 3], '∫': ['int', 3], derivative: ['ddx', 2], diff: ['ddx', 2], 'd/dx': ['ddx', 2], sum: ['sum', 3], 'Σ': ['sum', 3], '∑': ['sum', 3], product: ['prod', 3], prod: ['prod', 3], 'Π': ['prod', 3], '∏': ['prod', 3],
}
const WORDS: Record<string, string> = { pi: 'π', ans: 'Ans', preans: 'PreAns', 'ran#': 'Ran#', ran: 'Ran#', rand: 'Ran#', random: 'Ran#', and: 'and', or: 'or', xor: 'xor', xnor: 'xnor', dot: '•', mata: 'MatA', matb: 'MatB', matc: 'MatC', vcta: 'VctA', vctb: 'VctB', vctc: 'VctC', x: 'vX', y: 'vY', m: 'vM' }
const CHARS: Record<string, string> = {
  '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', '⋅': '*', '/': '/', '÷': '/', '•': '•', ')': ')', ',': ',', ';': ',', '=': '=', ':': ':', '!': '!', '%': '%', '∠': '∠',
  π: 'π', '²': '²', '³': '³', '⁻': '', 'ʳ': 'rad', 'ᵍ': 'gra', '°': 'dms', '′': 'dms', '″': 'dms', "'": 'dms', '"': 'dms', '’': 'dms', '”': 'dms',
}
const OTHER = ['log', 'log10', 'log2', 'npr', 'ncr', 'const', 'convert']

/** What can be written for a calculator. */
interface Language {
  fn: Record<string, string>
  words: Record<string, string>
  names: string[]
  variables: RegExp
  letters: string
}
const language = (fn: Language['fn'], words: Language['words'], variables: RegExp, letters: string): Language => ({
  fn, words, variables, letters, names: [...new Set([...Object.keys(fn), ...Object.keys(TEMPLATES), ...Object.keys(words), ...OTHER])].sort((a, b) => b.length - a.length),
})
const CLASSIC = language(FN, WORDS, /[A-FXYM]/, 'capitals A B C D E F X Y M')
/** The fx-580VN X and fx-880BTG have the variables x y z, four matrices and a few more functions. */
const NEW_FN: Record<string, string> = {
  ...FN, arg: 'Arg(', det: 'Det(', rep: 'ReP(', re: 'ReP(', real: 'ReP(', imp: 'ImP(', im: 'ImP(', imag: 'ImP(', identity: 'Identity(', angle: 'Angle(', unitv: 'UnitV(', unit: 'UnitV(', atwt: 'AtWt',
}
const NEW_WORDS: Record<string, string> = {
  ...WORDS, x: 'vx', y: 'vy', z: 'vz', m: 'vM', matd: 'MatD', matans: 'MatAns', vctd: 'VctD', vctans: 'VctAns',
  milli: 'eng:m', micro: 'eng:μ', nano: 'eng:n', pico: 'eng:p', femto: 'eng:f', kilo: 'eng:k', mega: 'eng:M', giga: 'eng:G', tera: 'eng:T', peta: 'eng:P', exa: 'eng:E',
}
const NEW = language(NEW_FN, NEW_WORDS, /[A-FM]/, 'letters A B C D E F M x y z')
const NEW_880 = language({ ...NEW_FN, f: 'f(', g: 'g(' }, NEW_WORDS, /[A-FM]/, NEW.letters)
const SHEET = language({ ...NEW_880.fn, min: 'S:Min(', max: 'S:Max(', mean: 'S:Mean(', average: 'S:Mean(', sum: 'S:Sum(' }, NEW_WORDS, /[A-EM]/, 'cells A1 to E45 and the letters M x y z')
const LATER_NAMES: Record<string, string> = { c: 'K_c0', mu: 'K_u', gn: 'K_g', e: 'K_qe', F: 'K_Fc' }
const RELATIONS: Record<string, string> = { '>=': '≥', '=>': '≥', '<=': '≤', '=<': '≤', '<>': '≠', '≥': '≥', '≤': '≤', '≠': '≠', '>': '>', '<': '<' }

export interface TextOptions {
  baseN?: boolean
  /** Read for one of the newer models. */
  wiz?: 'fx-580VN X' | 'fx-880BTG'
  /** Read for a spreadsheet cell. */
  sheet?: boolean
  /** Statistics results that can be typed, such as x̄. */
  stats?: string[]
}

class Reader {
  s: string
  i = 0
  opt: TextOptions
  lang: Language
  constructor(s: string, opt: TextOptions) {
    this.s = s
    this.opt = opt
    this.lang = !opt.wiz ? CLASSIC : opt.sheet ? SHEET : opt.wiz === 'fx-880BTG' ? NEW_880 : NEW
  }
  fail(msg: string, at = this.i): never {
    throw new TextError(msg, at)
  }
  space() {
    while (/\s/.test(this.s[this.i] ?? '')) this.i++
  }
  peek(re: RegExp): RegExpExecArray | null {
    const m = new RegExp(re.source, `${re.flags.replace('y', '')}y`)
    m.lastIndex = this.i
    return m.exec(this.s)
  }
  eat(re: RegExp): RegExpExecArray | null {
    const m = this.peek(re)
    if (m) this.i += m[0].length
    return m
  }

  /** Read until one of the closing characters at this level. */
  row(stop: string): Row {
    const out: Row = []
    for (;;) {
      this.space()
      const c = this.s[this.i]
      if (c === undefined) {
        if (stop && stop !== '|') this.fail('A closing bracket is missing')
        return out
      }
      if (stop.includes(c)) return out
      this.item(out)
    }
  }
  /** The arguments of a function, after its opening bracket. */
  args(): Row[] {
    const out: Row[] = []
    for (;;) {
      out.push(this.row(',;)'))
      if (this.s[this.i++] === ')') return out
    }
  }
  digits(out: Row, s: string) {
    for (const ch of s) out.push(ch)
  }

  item(out: Row): void {
    const { s } = this
    const at = this.i
    const c0 = s[at]
    if (this.opt.baseN) return this.baseItem(out)
    // Numbers, with 1.2e-3 and recurring decimals such as 0.(3).
    const num = this.eat(/\d+(?:\.\d*)?|\.\d+/)
    if (num) {
      this.digits(out, num[0])
      const per = num[0].includes('.') ? this.eat(/\((\d+)\)/) : null
      if (per) out.push({ t: 'rec', s: [[...per[1]]] })
      const e = this.eat(/(?:[eE](?=[-+−]?\d)|\s*[×*]\s*10\s*\^\s*(?=[-+−]?\d+(?![\d.(]))|\s*[×*]\s*10\s*\^\s*\((?=[-+−]?\d+\)))([-+−]?)(\d+)/)
      if (e) {
        out.push('E', ...(e[1] && e[1] !== '+' ? ['neg'] : []), ...e[2])
        if (/\($/.test(e[0].slice(0, -(e[1] + e[2]).length))) this.i++
      }
      return
    }
    if (this.eat(/\*\*|\^/)) return this.power(out)
    if (this.eat(/⁻¹/)) return void out.push('inv')
    if (this.eat(/÷R|\/\/R/)) return void out.push('÷R')
    if (this.eat(/√/)) return void out.push({ t: 'sqrt', s: [this.unit()] })
    if (this.eat(/³√|∛/)) return void out.push({ t: 'cbrt', s: [this.unit()] })
    const { wiz } = this.opt
    for (const [i, c] of (wiz ? UNIT_LIST : CONVERSIONS).entries()) {
      for (const arrow of ['▸', '->', '→']) {
        const t = `${c.from}${arrow}${c.to}`
        if (s.startsWith(t, at) && !/[a-z]/i.test(s[at + t.length] ?? '')) {
          this.i += t.length
          return void out.push(wiz ? UNIT_LIST[i].id : `conv${i + 1}`)
        }
      }
    }
    if (wiz) {
      const rel = this.eat(/>=|=>|<=|=<|<>|[≥≤≠><]/)
      if (rel) return void out.push(RELATIONS[rel[0]])
      if (this.opt.sheet && (c0 === '$' || c0 === ':')) {
        this.i++
        return void out.push(c0 === ':' ? '..' : '$')
      }
      // The longest name first: Σx²y before Σx².
      const stat = (this.opt.stats ?? []).filter((t) => s.startsWith(t.slice(2), at) && !/[A-Za-z(²]/.test(s[at + t.length - 2] ?? '')).sort((a, b) => b.length - a.length)[0]
      if (stat && !(stat.length === 3 && out.length && !/[+\-*/(,\s]/.test(s[at - 1]))) {
        this.i += stat.length - 2
        return void out.push(stat)
      }
    }
    if (this.eat(/▸r∠θ/)) return void out.push('▸r∠θ')
    if (this.eat(/▸a\+bi/)) return void out.push('▸a+bi')
    const c = s[at]
    if (c === '(') {
      this.i++
      const inner = this.row(')')
      this.i++
      return void out.push('(', ...inner, ')')
    }
    if (c === '|') {
      this.i++
      const inner = this.row('|')
      if (s[this.i++] !== '|') this.fail('| is not closed', at)
      return void out.push({ t: 'abs', s: [inner] })
    }
    // 10C4 and 10P4
    const comb = /\d|\)/.test(s.slice(0, at).trimEnd().at(-1) ?? '') ? this.eat(/([PC])\s*(?=\d)/) : null
    if (comb) return void out.push(comb[1])
    const word = this.word(out, at)
    if (word) return
    if (c === '-' || c === '−' || c === '–') {
      this.i++
      const p = out.at(-1)
      const operand = p !== undefined && (isTpl(p) || p === ')' || ['dig', 'atom', 'post', 'low'].includes(tok(p).c))
      return void out.push(operand ? '-' : 'neg')
    }
    if (c === '°') {
      this.i++
      // 30° on its own is an angle in degrees; 2°30′ is degrees and minutes.
      return void out.push(this.peek(/\s*\d+(?:\.\d+)?\s*['′’]/) || out.includes('dms') ? 'dms' : 'deg')
    }
    const id = CHARS[c]
    if (!id) this.fail(`"${c}" is not something the calculator can enter`)
    this.i++
    out.push(id)
  }

  /** Names of functions, constants and variables. */
  word(out: Row, at: number): boolean {
    const { s, lang } = this
    const constants: { t: string; id?: string }[] = this.opt.wiz ? SCI_CONSTANTS : CONSTANTS
    // A symbol stands alone: "imp" is not i times the proton mass mp.
    const con = /[A-Za-z]/.test(s[at - 1] ?? '') ? -1 : constants.findIndex((c) => c.t.length > 1 && s.startsWith(c.t, at) && !/[A-Za-z0-9]/.test(s[at + c.t.length] ?? ''))
    if (con >= 0) {
      this.i += constants[con].t.length
      out.push(constants[con].id ?? `const${con + 1}`)
      return true
    }
    const low = s.slice(at).toLowerCase()
    for (const n of lang.names) {
      const exactCase = n.length === 1 && /[PQRfg]/.test(n)
      if (!(exactCase ? s.startsWith(n, at) && s[at + 1] === '(' : low.startsWith(n.toLowerCase()))) continue
      const isWord = n in lang.words
      const end = at + n.length
      const open = /^\s*\(/.exec(s.slice(end))
      if (!isWord && !open) {
        // "sin 30" without brackets is not accepted: the calculator always opens one.
        if (/^[a-z]+$/i.test(n) && /[a-z]/i.test(s[end] ?? '')) continue
        if (n.length === 1) continue
        this.fail(`${n} needs its argument in brackets, like ${n}(…)`)
      }
      this.i = end
      if (isWord) {
        out.push(lang.words[n])
        return true
      }
      this.i += open![0].length
      return this.call(n, out, at)
    }
    if (s[at] === 'e') {
      this.i++
      if (this.eat(/\s*(?:\^|\*\*)/)) out.push({ t: 'exp', s: [this.unit()] })
      else out.push('e')
      return true
    }
    if (s[at] === 'i') {
      this.i++
      out.push('i')
      return true
    }
    if (lang.variables.test(s[at])) {
      this.i++
      out.push(`v${s[at]}`)
      return true
    }
    if (/[a-df]/.test(s[at])) this.fail(`Unknown name "${/^[A-Za-z]+/.exec(s.slice(at))![0]}". Variables are the ${lang.letters}`)
    return false
  }

  call(name: string, out: Row, at: number): boolean {
    if (name === 'const') {
      const m = this.eat(/\s*([^)]+?)\s*\)/)
      if (this.opt.wiz) {
        const t = m?.[1] ?? ''
        const near = SCI_CONSTANTS.filter((c) => c.t.toLowerCase() === t.toLowerCase())
        const id = SCI_CONSTANTS.find((c) => c.t === t)?.id ?? LATER_NAMES[t] ?? (near.length === 1 ? near[0].id : undefined)
        if (!id) this.fail('Unknown constant', at)
        out.push(id!)
        return true
      }
      const like = CONSTANTS.filter((c) => c.t.toLowerCase() === m?.[1].toLowerCase())
      const exact = CONSTANTS.find((c) => c.t === m?.[1]) ?? (like.length === 1 ? like[0] : undefined)
      const i = m && /^\d+$/.test(m[1]) ? Number(m[1]) - 1 : exact ? CONSTANTS.indexOf(exact) : -1
      if (!CONSTANTS[i]) this.fail('Unknown constant', at)
      out.push(`const${i + 1}`)
      return true
    }
    const a = this.args()
    const need = (lo: number, hi = lo) => {
      if (a.length < lo || a.length > hi) this.fail(`${name} takes ${lo === hi ? lo : `${lo} to ${hi}`} argument${hi === 1 ? '' : 's'}`, at)
    }
    const group = (r: Row): Row => (r.length === 1 || r.every((n) => typeof n === 'string' && TOK[n]?.c === 'dig') ? r : ['(', ...r, ')'])
    if (name === 'npr' || name === 'ncr') {
      need(2)
      out.push(...group(a[0]), name === 'npr' ? 'P' : 'C', ...group(a[1]))
    } else if (name === 'convert') {
      need(3)
      this.fail('Write conversions as 5 cm->in', at)
    } else if (name === 'log' || name === 'log10' || name === 'log2') {
      need(1, name === 'log' ? 2 : 1)
      if (name === 'log2') out.push({ t: 'logb', s: [['2'], a[0]] })
      else if (a.length === 2) out.push({ t: 'logb', s: [a[0], a[1]] })
      else out.push('log(', ...a[0], ')')
    } else if (name === 'atwt') {
      need(1)
      out.push('AtWt', ...a[0])
    } else if (TEMPLATES[name] && !(this.lang.fn[name] && a.length < TEMPLATES[name][1])) {
      const [t, n] = TEMPLATES[name]
      need(n)
      out.push({ t, s: a })
    } else {
      const id = this.lang.fn[name]
      if (id.startsWith('S:')) need(1, 20)
      else need(['GCD(', 'LCM(', 'RanInt#(', 'Pol(', 'Rec(', 'Angle('].includes(id) ? 2 : 1)
      out.push(id, ...a.flatMap((r, i) => (i ? [',', ...r] : r)), ')')
    }
    return true
  }

  /** What a power or a root sign applies to: a bracketed group, or one number, name or function. */
  unit(): Row {
    this.space()
    const out: Row = []
    const sign = this.eat(/[-−+]/)
    if (sign && sign[0] !== '+') out.push('neg')
    this.space()
    if (this.s[this.i] === undefined) this.fail('Something is missing after the power or root')
    const from = out.length
    this.item(out)
    // Drop brackets that only grouped the exponent.
    if (!from && out[0] === '(' && out.at(-1) === ')') {
      out.shift()
      out.pop()
    }
    this.space()
    if (this.eat(/\*\*|\^/)) this.power(out)
    return out
  }
  power(out: Row) {
    const u = this.unit()
    const flat = u.length === 1 ? u[0] : u.length === 2 && u[0] === 'neg' && u[1] === '1' ? 'inv' : ''
    out.push(flat === '2' ? '²' : flat === '3' ? '³' : flat === 'inv' ? 'inv' : { t: 'pow', s: [u] })
  }

  /** BASE-N input: digits up to F, prefixes d h b o, and logic operators. */
  baseItem(out: Row) {
    const op = this.eat(/and|or|xor|xnor/i)
    if (op) return void out.push(op[0].toLowerCase())
    const f = this.eat(/(not|neg)\s*\(/i)
    if (f) {
      const a = this.args()
      return void out.push(f[1].toLowerCase() === 'not' ? 'Not(' : 'Neg(', ...a[0], ')')
    }
    if (this.eat(/ans/i)) return void out.push('Ans')
    const pre = this.eat(/0x(?=[\dA-F])|0b(?=[01])|0o(?=[0-7])|[dhbo](?=[\dA-F])/i)
    if (pre) out.push(`base-${{ '0x': 'h', '0b': 'b', '0o': 'o' }[pre[0].toLowerCase()] ?? pre[0]}`)
    const n = this.eat(/[\dA-Fa-f]+/)
    if (n) {
      for (const c of n[0].toUpperCase()) out.push(/\d/.test(c) ? c : `h${c}`)
      return
    }
    const c = this.s[this.i++]
    if (c === '(') {
      const inner = this.row(')')
      this.i++
      return void out.push('(', ...inner, ')')
    }
    if ('-−–'.includes(c)) {
      const p = out.at(-1)
      return void out.push(typeof p === 'string' && (p === ')' || p === 'Ans' || TOK[p].c === 'dig') ? '-' : 'neg')
    }
    const id = { '+': '+', '*': '*', '×': '*', '/': '/', '÷': '/' }[c]
    if (!id) this.fail(`"${c}" cannot be used in BASE-N`, this.i - 1)
    out.push(id)
  }
}

export function readText(text: string, opt: TextOptions = {}): Row {
  const r = new Reader(text, opt)
  const row = r.row('')
  if (!row.length) throw new TextError('The expression is empty', 0)
  return row
}

/** The keys that enter an expression in Natural Display, starting from an empty line. */
export const keysFor = (row: Row): KeyId[] => keyGroups(row).flat()
/** The same keys, with those that enter one thing together. */
export function keyGroups(row: Row): KeyId[][] {
  const out: KeyId[][] = []
  const walk = (r: Row) => {
    for (const [i, n] of r.entries()) {
      if (!isTpl(n)) {
        const k = tok(n).k
        if (!k) throw new CalcError('Syntax ERROR')
        out.push(k.split(' ') as KeyId[])
        continue
      }
      // The fraction key takes over an operand to its left, so keep them apart.
      const p = r[i - 1]
      if (n.t === 'frac' && p !== undefined && (isTpl(p) || !['op', '(', ',', ':', '=', 'neg', 'fn'].includes(tok(p).c))) out.push(['*'])
      out.push(TPL[n.t].k.split(' ') as KeyId[])
      for (const s of n.s) {
        walk(s)
        out.push(['RIGHT'])
      }
    }
  }
  walk(row)
  while (out.at(-1)?.[0] === 'RIGHT') out.pop()
  return out
}

/** Rewrite templates as one-line input, for modes that only have Linear Display. */
export function toLinear(row: Row): Row {
  const group = (r: Row): Row => (r.every((n) => typeof n === 'string' && ['dig', 'atom'].includes(tok(n).c)) && r.length ? r : ['(', ...r, ')'])
  // A lone root closes with its own bracket.
  const part = (r: Row, lin: Row): Row => (r.length === 1 && isTpl(r[0]) && ['sqrt', 'cbrt'].includes(r[0].t) ? lin : group(lin))
  return row.flatMap((n): Row => {
    if (!isTpl(n)) return [n]
    const s = n.s.map(toLinear)
    switch (n.t) {
      case 'frac': return [...part(n.s[0], s[0]), '⌟', ...part(n.s[1], s[1])]
      case 'mixed': return [...group(s[0]), '⌟', ...group(s[1]), '⌟', ...group(s[2])]
      case 'root': return [...group(s[0]), 'ˣ√(', ...s[1], ')']
      case 'pow': return ['^(', ...s[0], ')']
      case 'logb': return ['log(', ...s[0], ',', ...s[1], ')']
      case 'rec': throw new CalcError('Syntax ERROR')
      default: return [TPL[n.t].linear, ...s.flatMap((x, i) => (i ? [',', ...x] : x)), ')']
    }
  })
}
