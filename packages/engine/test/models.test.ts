/** What all three calculators share: typed maths, sessions and saved memory. */
import { describe as group, expect, it } from 'vitest'
import { Fx580, Fx880, KEYBOARD_580, KEYBOARD_880, MODELS, MODEL_IDS, Machine, Session, TextError, drawScreen, keysForText, modelOf, parseKeys, readScreen, restoreMemory, saveMemory, type Calculator, type ModelId } from '../src/index.ts'
import { keyMap } from '../src/wiz/keymap.ts'
import { SCI_CONSTANTS, UNIT_LIST } from '../src/science.ts'

const start = (id: ModelId, keys = '') => MODELS[id].create().type(parseKeys(keys, MODELS[id].keys))
const GO = { 570: '=', 580: '=', 880: 'EXE' } as const
const LINE = { 570: 'SHIFT MODE 2', 580: 'SHIFT MENU 1 3', 880: 'SETTINGS OK OK DOWN DOWN OK AC' } as const
const calc = (m: Calculator, text: string) => {
  const { id } = modelOf(m)
  m.type(keysForText(m, text)).press(GO[id])
  const s = readScreen(m)
  return s.result ?? s.error ?? s.lines.join('/')
}

group('models', () => {
  it('know what they are', () => {
    for (const id of MODEL_IDS) {
      const m = start(id)
      expect(modelOf(m)).toBe(MODELS[id])
      const f = drawScreen(m)
      expect([f.w, f.h]).toEqual([MODELS[id].w, MODELS[id].h])
    }
  })
  it('have no key or key name twice', () => {
    for (const id of MODEL_IDS) {
      const ids = MODELS[id].keys.map((k) => k.id)
      expect(new Set(ids).size).toBe(ids.length)
      const names = MODELS[id].keys.flatMap((k) => (k.aliases ?? []).map((a) => a.toUpperCase()))
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([])
    }
  })
})

group('keys that type something', () => {
  const apps580 = ['1', '2', '3', '6 1 AC', '6 2 AC', '6 3 AC', '4 AC', '5 AC', '8', 'DMS']
  it.each(apps580)('fx-580VN X, app %s', (app) => {
    const m = start('580', `MENU ${app}`) as Fx580
    const before = JSON.stringify(m.display())
    for (const [id, keys] of keyMap(m)) {
      if (id.startsWith('L:') || id === 'T:▸r∠θ' || id === 'T:▸a+bi') continue
      const t = start('580', `MENU ${app}`) as Fx580
      t.type(keys)
      const { ed } = t.ui as unknown as { ed?: { root: unknown[] } }
      expect(ed?.root, `${id} by ${keys.join(' ')}`).toEqual([id.slice(2)])
    }
    expect(JSON.stringify(m.display())).toBe(before)
  })
  it.each([0, 1, 3, 4, 7, 8, 9, 10])('fx-880BTG, app %i', (n) => {
    const open = () => {
      const m = start('880', `HOME ${'RIGHT '.repeat(n)}OK`) as Fx880
      if (n === 1) m.type(parseKeys('OK 1 OK OK DOWN OK', KEYBOARD_880))
      return m
    }
    const m = open()
    const before = JSON.stringify(m.display())
    for (const [id, keys] of keyMap(m)) {
      if (id.startsWith('L:') || id === 'x10') continue
      const t = open()
      t.type(keys)
      const { ed } = t.ui as unknown as { ed?: { root: unknown[] } }
      expect(ed?.root, `${id} by ${keys.join(' ')}`).toEqual([id.slice(2)])
    }
    expect(JSON.stringify(m.display())).toBe(before)
  })
})

group('typed maths', () => {
  const SAME: [string, string][] = [
    ['1/2+1/3', '5/6'], ['2^10', '1024'], ['2^-3', '1/8'], ['2^3^2', '512'], ['-2^2', '-4'], ['(-2)^2', '4'], ['2^3', '8'], ['sqrt(8)', '2√2'], ['cbrt(-27)', '-3'], ['root(5,32)', '2'], ['sin(30)', '1/2'], ['sin^-1(0.5)', '30'], ['sinh(0)', '0'], ['atanh(0)', '0'],
    ['log(1000)', '3'], ['log(2,8)', '3'], ['ln(e)', '1'], ['e^2', '7.389056099'], ['|3-5|', '2'], ['5!', '120'], ['10C4', '210'], ['10P4', '5040'], ['gcd(28,35)', '7'], ['lcm(4,6)', '12'], ['1.5e3', '1500'], ['2pi', '2π'], ['0.(3)', '1/3'],
    ['integral(x^2,0,3)', '9'], ['derivative(x^3,2)', '12'], ['sum(x,1,100)', '5050'], ['product(x,1,5)', '120'], ['2°30\'0"+0°30\'0"', '3°0′0″'], ['50%', '1/2'], ['6/2(1+2)', '1'], ['5÷R2', '2,R=1'], ['floor(-3.5)', '-4'], ['int(-3.5)', '-3'], ['7--3', '10'], ['1/0', 'Math ERROR'], ['const(c0)', '299792458'],
  ]
  it.each(SAME)('%s = %s on all three', (text, want) => {
    for (const id of MODEL_IDS) expect(calc(start(id), text), id).toBe(want)
  })
  it.each([
    ['me', '9.10938356×10^-31', '9.109383702×10^-31'], ['5 cm->in', '250/127', '250/127'], ['100 °F->°C', '340/9', '340/9'], ['2 kilo', '2000', '2000'], ['pol(1,1)', 'r=1.414213562,θ=45', 'r=1.414213562,θ=45'], ['const(qe)', '1.602176621×10^-19', '1.602176634×10^-19'],
  ])('%s on the newer models', (text, a, b) => {
    expect(calc(start('580'), text).replace(/; |\n/g, ',')).toBe(a)
    expect(calc(start('880'), text).replace(/; |\n/g, ',')).toBe(b)
  })
  it('gives up on very long calculations, also when there are many of them in a table', () => {
    for (const id of MODEL_IDS) {
      expect(calc(start(id), 'sum(x^3,1,2000)'), id).toBe('4.004001×10^12')
      expect(calc(start(id), 'sum(x,1,30000)'), id).toBe('Time Out')
      // Fewer terms, but more to do for each of them.
      expect(calc(start(id), 'sum(abs(abs(abs(abs(abs(abs(x)))))),1,15000)'), id).toBe('Time Out')
    }
    const m = start('580', 'MENU 8')
    calc(m, 'sum(abs(abs(x)),1,2000)')
    calc(m, '1')
    m.type(parseKeys('1 = 20 = 1 = =', modelOf(m).keys))
    expect(readScreen(m).error).toBe('Time Out')
  }, 60000)
  it('gives the same values on one line', () => {
    for (const id of ['580', '880'] as const) {
      for (const t of ['1/2+1/3', '(1+2)/(3+4)', '2^(1+2)', 'root(3,8)+cbrt(27)', 'sqrt(x^2+9)', 'integral(x^2,0,3)', 'derivative(x^3,2)', 'sum(x,1,10)', 'log(2,8)', '|3-5|', 'e^2', '2^-3', '6/2e3', '3e2^2', '1.5e3', '2^3', 'exp(1)+5*10^2']) {
        const [math, line] = ['', LINE[id]].map((setup) => {
          const m = start(id, setup)
          expect(m.mathIn).toBe(!setup)
          calc(m, t)
          expect(readScreen(m).error, `${id} ${t}`).toBeUndefined()
          return m.ans.k === 'r' ? m.ans.d.toNumber() : NaN
        })
        expect(line, `${id} ${t}`).toBeCloseTo(math, 10)
      }
    }
    const m = start('880')
    calc(m, '6/2e3')
    expect(m.ans.k === 'r' && m.ans.d.toString()).toBe('0.003')
  })
  it('knows the variables, functions and relations of the app that is open', () => {
    expect(calc(start('580', 'MENU 2'), 'arg(1+i)+abs(3+4i)')).toBe('50')
    expect(calc(start('580', 'MENU 2'), '2∠45*rep(3-i)')).toBe('3√2+3√2i')
    expect(calc(start('880', 'HOME DOWN DOWN RIGHT OK'), 'conjg(2+3i)')).toBe('2-3i')
    expect(calc(start('580', 'MENU DMS'), '4*sqrt(9)=12')).toBe('True')
    expect(calc(start('580', 'MENU DMS'), '1 <= 2 < 1+1')).toBe('False')
    expect(calc(start('580', 'MENU 3 POW'), 'ff and 0x0f + b1')).toBe('00000010')
    expect(calc(start('880', 'HOME DOWN DOWN RIGHT RIGHT OK'), 'hff + 1')).toBe('256')
    expect(calc(start('880'), 'atwt(8)*2')).toBe('15999/500')
    const s = start('880', 'HOME RIGHT RIGHT RIGHT OK')
    for (const t of ['5', '7']) s.type(keysForText(s, t)).press('EXE')
    s.type(keysForText(s, '=sum(A1:A2)+$A$1')).press('EXE')
    expect(s.table()?.length ?? 0).toBe(0)
    expect((s as Fx880).sheet.read('A3').d.toString()).toBe('17')
  })
  it('says what a model cannot do', () => {
    expect(() => keysForText(start('880'), '1:2')).toThrow('has no key for :')
    expect(() => keysForText(start('580'), 'f(2)')).toThrow(TextError)
    expect(() => keysForText(start('580'), 'foo(2)')).toThrow('letters A B C D E F M x y z')
    expect(() => keysForText(start('580'), 'const(12)')).toThrow('Unknown constant')
  })
  it('knows every constant and conversion by name', () => {
    for (const id of ['580', '880'] as const) {
      const m = start(id)
      for (const c of SCI_CONSTANTS) expect(keysForText(m, `const(${c.t})`), c.t).toEqual(keyMap(m as Fx580).get(`T:${c.id}`))
      for (const u of UNIT_LIST) expect(keysForText(m, `5 ${u.from}->${u.to}`).slice(1), u.id).toEqual(keyMap(m as Fx580).get(`T:${u.id}`))
    }
  })
})

group('sessions', () => {
  it('rebuild every model from an id', () => {
    for (const [id, keys] of [['580', 'SHIFT . = STO NEG MENU 9 2 2 1=2='], ['880', 'CATALOG DOWN OK DOWN DOWN DOWN DOWN DOWN DOWN OK EXE HOME DOWN DOWN DOWN OK']] as const) {
      const s = new Session(777, { model: id }).press(parseKeys(keys, MODELS[id].keys))
      expect(s.id).toMatch(`c${id}.lk`.slice(0, 5))
      const t = Session.open(s.id)
      expect(t.model).toBe(id)
      expect(t.machine.display()).toEqual(s.machine.display())
    }
    expect(new Session(1).machine).toBeInstanceOf(Machine)
  })
  it('refuse keys of another model', () => {
    expect(() => Session.open('c990.a.A')).toThrow('calculator_id')
  })
})

group('memory', () => {
  it('keeps variables, settings, matrices and the app', () => {
    const m = start('580', 'SHIFT MENU 2 2 SQRT 2 RIGHT STO NEG MENU 4 1 2 2 1=2=3=4= AC')
    const n = restoreMemory(saveMemory(m), '580') as Fx580
    expect(n.app).toBe('Matrix')
    expect(n.set.angle).toBe('Rad')
    n.type(parseKeys('AC', KEYBOARD_580))
    expect(calc(n, 'det(MatA)')).toBe('-2')
    n.type(parseKeys('MENU 1 ALPHA NEG =', KEYBOARD_580))
    expect(readScreen(n).result).toBe('√2')
  })
  it('keeps 23 digits and sample data on the fx-880BTG', () => {
    const m = start('880', '1 FRAC 7 OK VAR OK OK HOME RIGHT OK OK 5 OK 6 OK')
    const n = restoreMemory(saveMemory(m), '880') as Fx880
    expect(n.app).toBe('Statistics')
    expect(n.vars.A).toEqual((m as Fx880).vars.A)
    expect(n.stat?.rows).toHaveLength(2)
  })
  it('starts afresh from anything else', () => {
    const old = saveMemory(start('570', '5 SHIFT RCL NEG'))
    for (const text of [null, '{', '{"v":1}', old]) for (const id of ['580', '880'] as const) expect(calc(restoreMemory(text, id), '1+1')).toBe('2')
    expect(calc(restoreMemory(old.replace('"model":"570",', '')), 'A')).toBe('5')
  })
})
