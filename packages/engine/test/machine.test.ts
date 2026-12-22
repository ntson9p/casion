import { describe as group, expect, it } from 'vitest'
import { KEY_IDS, Machine, describe, frameText, parseKeys, renderLcd, Session, restoreMemory, saveMemory, sessionCoversKeyboard } from '../src/index.ts'

const result = (m: Machine) => describe(m.display()).result

group('memory', () => {
  it('survives being saved and restored', () => {
    const m = new Machine().type(parseKeys('SHIFT MODE 63 SQRT 2 RIGHT SHIFT RCL NEG 1 FRAC 3 RIGHT SHIFT RCL DMS 5 ='))
    const n = restoreMemory(saveMemory(m))
    n.type(parseKeys('RCL NEG'))
    expect(result(n)).toBe('√2')
    expect(result(n.type(parseKeys('RCL DMS')))).toBe('1/3')
    expect(n.display().indicators).toContain('FIX')
  })
  it('keeps matrices and the mode', () => {
    const m = new Machine().type(parseKeys('MODE 6 1 5 1=2=3=4= AC'))
    const n = restoreMemory(saveMemory(m)).type(parseKeys('AC SHIFT 4 7 SHIFT 4 3 ) ='))
    expect(n.mode).toBe('MATRIX')
    expect(result(n)).toBe('-2')
  })
  it('falls back to a fresh calculator', () => {
    for (const bad of [null, '', '{', '{"v":1}', '{"v":1,"mode":"COMP","set":{},"vars":{},"ans":{"k":"r"}}']) expect(result(restoreMemory(bad).type(parseKeys('1+1=')))).toBe('2')
  })
})

group('session', () => {
  it('rebuilds the same calculator from its id', () => {
    expect(sessionCoversKeyboard()).toBe(true)
    const s = new Session(12345).press(parseKeys('SHIFT . = SHIFT RCL NEG 2 SQRT 3 ='))
    const t = Session.open(s.id)
    expect(t.id).toBe(s.id)
    expect(t.machine.display()).toEqual(s.machine.display())
    expect(describe(t.press(parseKeys('RCL NEG')).machine.display())).toEqual(describe(s.press(parseKeys('RCL NEG')).machine.display()))
  })
  it('refuses anything else', () => {
    for (const bad of ['', 'c1', 'c1..', 'c1.a.$', 'c1.a._', 'c2.a.A']) expect(() => Session.open(bad), bad).toThrow('calculator_id')
  })
})

group('screen', () => {
  it('draws within the display and shows the result', () => {
    const f = renderLcd(new Machine().type(parseKeys('2 FRAC 3 RIGHT + 1 FRAC 2 =')).display())
    expect(f.dots).toHaveLength(96 * 31)
    expect(frameText(f)).toMatchInlineSnapshot(`
      " ▄▀▀▀▄          ▄█
         ▄▀            █
       ▄█▄▄▄    ▄     ▄█▄
      ▄▄▄▄▄▄▄ ▄▄█▄▄ ▄▄▄▄▄▄▄
        ▄▄▄     █     ▄▄▄
       ▀ ▄▄▀         ▀  ▄▀
       ▄   █          ▄▀
        ▀▀▀          ▀▀▀▀▀
                                                                                               █▀▀▀█
                                                                                                 ▄▀
                                                                                                 █
                                                                                              ▄▄▄▄▄▄▄
                                                                                                ▄▄▄
                                                                                               █▄▄▄
                                                                                               █   █
                                                                                                ▀▀▀"
    `)
  })
})

it('never crashes, whatever is pressed', () => {
  let r = 20261222
  const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const keys = [...KEY_IDS, ...'0123456789+-*/()=', ...'0123456789=', 'SHIFT', 'ALPHA', '='] as string[]
  for (let i = 0; i < 400; i++) {
    const m = new Machine({ maxWork: 2000 })
    for (const k of ['MODE', String(1 + Math.floor(rnd() * 8)), String(1 + Math.floor(rnd() * 4))]) m.press(k as never)
    for (let j = 0; j < 40; j++) {
      m.press(keys[Math.floor(rnd() * keys.length)] as never)
      describe(m.display())
      renderLcd(m.display())
    }
  }
}, 20000)
