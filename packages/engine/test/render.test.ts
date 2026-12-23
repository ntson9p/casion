/** The dot screens of the fx-580VN X and fx-880BTG. */
import { describe as group, expect, it } from 'vitest'
import { Fx580, Fx880, WIZ_H, WIZ_W, frameText, parseKeys, renderWiz, KEYBOARD_580, KEYBOARD_880 } from '../src/index.ts'
import { canDraw } from '../src/wiz/render.ts'
import { VI, translate } from '../src/wiz/vi.ts'

const press580 = (keys: string, m = new Fx580()) => m.type(parseKeys(keys, KEYBOARD_580))
const press880 = (keys: string, m = new Fx880()) => m.type(parseKeys(keys, KEYBOARD_880))
const draw = (m: Fx580 | Fx880) => renderWiz(m.display())
/** Dots of a rectangle, as text. */
const part = (m: Fx580 | Fx880, x: number, y: number, w: number, h: number) => {
  const { dots } = draw(m)
  return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (dots[(y + r) * WIZ_W + x + c] ? '#' : '.')).join(''))
}
const lit = (m: Fx580 | Fx880) => draw(m).dots.reduce((n, d) => n + (d ? 1 : 0), 0)

group('Vietnamese texts', () => {
  it('fit on a line', () => {
    expect(Object.values(VI).filter((t) => [...t].length > 17)).toEqual([])
  })
  it('can be drawn in both kinds of lettering', () => {
    const chars = new Set(Object.values(VI).join(''))
    for (const sans of [true, false]) expect([...chars].filter((c) => !canDraw(c, sans))).toEqual([])
  })
  it('keep the indent of a line', () => {
    expect(translate('  Memory')).toBe('  Bộ nhớ')
    expect(translate('     Columns?')).toBe('     cột?')
    expect(translate('MatA')).toBe('MatA')
  })
})

group('screens', () => {
  it('have 192 by 71 dots and are blank when off', () => {
    const m = press580('SHIFT AC')
    expect(draw(m).dots).toHaveLength(WIZ_W * WIZ_H)
    expect(lit(m)).toBe(0)
  })
  it('put a plain result at the lower right', () => {
    for (const m of [press580('7*8='), press880('7*8 OK')]) {
      const { dots } = draw(m)
      const at = [...dots.keys()].filter((i) => dots[i] && i >= 45 * WIZ_W)
      const xs = at.map((i) => i % WIZ_W)
      expect(Math.max(...xs)).toBeGreaterThan(184)
      expect(Math.min(...xs)).toBeGreaterThan(160)
    }
  })
  it('keep the cursor inside the screen, however long the line is', () => {
    for (const m of [press580('123456789+123456789+123456789+1'), press880('FRAC FRAC FRAC FRAC 1 DOWN 2')]) {
      const { cursor } = draw(m)
      expect(cursor).toBeDefined()
      expect(cursor!.x).toBeGreaterThanOrEqual(0)
      expect(cursor!.y).toBeGreaterThanOrEqual(0)
      expect(cursor!.x + cursor!.w).toBeLessThanOrEqual(WIZ_W)
      expect(cursor!.y + cursor!.h).toBeLessThanOrEqual(WIZ_H)
    }
  })
  it('scroll a result that is too wide', () => {
    const m = press580('SHIFT MENU 1 3')
    m.press('AC')
    press580('SHIFT MENU DOWN 1 2 AC MENU 2 1.23456789 SHIFT LN 5 RIGHT + 9.87654321 ENG SHIFT LN 5 =', m)
    const before = frameText(draw(m))
    m.press('RIGHT')
    expect(frameText(draw(m))).not.toBe(before)
  })
  it('draw what cannot be chosen, and the ▶ of a menu, in grey', () => {
    expect(draw(press880('SETTINGS')).dots).toContain(2)
    expect(draw(press880('7*8 OK')).dots).not.toContain(2)
  })
  it('mark the selected line in reverse', () => {
    const m = press880('SETTINGS')
    expect(part(m, 2, 8, 1, 8)).toEqual(Array(8).fill('#'))
    m.press('DOWN')
    expect(part(m, 2, 8, 1, 8)).toEqual(Array(8).fill('.'))
    expect(part(m, 2, 24, 1, 8)).toEqual(Array(8).fill('#'))
  })
  it('make a different picture for every app', () => {
    const pictures = new Set<string>()
    for (let i = 0; i < 12; i++) pictures.add(frameText(draw(press580(`MENU ${'RIGHT '.repeat(i)}`))))
    for (let i = 0; i < 13; i++) pictures.add(frameText(draw(press880(`HOME ${'RIGHT '.repeat(i)}`))))
    expect(pictures.size).toBe(25)
  })
})
