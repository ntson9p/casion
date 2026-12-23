/** Finds the keys that type something on the newer models, by looking at the keyboard and through the menus. */
import type { KeyId } from '../tokens.ts'
import { KEYBOARD_580, KEYBOARD_880 } from './keys.ts'
import type { Wiz } from './machine.ts'
import { MenuUi } from './ui.ts'

/**
 * Keys for everything that can be typed right now, such as 'T:sin(' or 'L:frac'.
 * The calculator is left as it was.
 */
export function keyMap(m: Wiz): Map<string, KeyId[]> {
  const out = new Map<string, KeyId[]>()
  const { menu, opener, ui, mod } = m
  const add = (a: string | undefined, keys: KeyId[]) => {
    if (!a || out.has(a)) return
    if (a.startsWith('T:') ? m.allowed(a.slice(2)) : /^L:|^x10$/.test(a) && m.app !== 'Base-N') out.set(a, keys)
  }
  m.menu = m.opener = undefined
  for (const [now, before] of [['', []], ['S', ['SHIFT']], ['A', ['ALPHA']]] as const) {
    if (now === 'A' && !m.numbered) continue
    for (const { id } of m.numbered ? KEYBOARD_580 : KEYBOARD_880) {
      if (id === 'SHIFT' || id === 'ALPHA') continue
      m.mod = now
      add(m.action(id), [...before, id])
    }
  }
  m.mod = ''
  const look = (list: MenuUi, keys: KeyId[]) => {
    for (const it of list.spec.rows.flat()) {
      const path = () => [...keys, ...list.keysTo((x) => x === it)!]
      if (it.id) add(it.id, path())
      if (!it.more || it.radio || it.off) continue
      m.menu = m.opener = list
      it.go()
      m.opener = undefined
      const next = m.menu as unknown
      if (next instanceof MenuUi && next.parent === list) look(next, path())
    }
  }
  m.within(() => {
    for (const [keys, a] of m.lists) {
      const list = m.peek(a)
      if (list) look(list, [...keys])
    }
  })
  Object.assign(m, { menu, opener, ui, mod })
  return out
}
