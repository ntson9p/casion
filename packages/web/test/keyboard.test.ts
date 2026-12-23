import { MODELS } from '@casion/engine'
import { expect, it } from 'vitest'
import { LAYOUTS } from '../src/keyboard.ts'

it('every shortcut leads to a key with that function', () => {
  for (const [id, { named, typed, hex }] of Object.entries(LAYOUTS)) {
    const { keys } = MODELS[id as keyof typeof MODELS]
    for (const [k, v] of [...Object.entries(named), ...Object.entries(typed), ...Object.entries(hex)]) {
      const list = v.split(' ')
      const at = keys.find((x) => x.id === list.at(-1))
      expect(at, `${id} ${k} ${v}`).toBeDefined()
      if (list.length === 2) expect(list[0] === 'SHIFT' ? at!.shift : at!.alpha, `${id} ${k} ${v}`).toBeTruthy()
    }
  }
})
