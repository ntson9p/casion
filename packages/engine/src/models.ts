/** The three calculators, and what programs can do with any of them. */
import { describe, type ScreenText } from './describe.ts'
import { KEYS, type KeyInfo } from './keys.ts'
import { LCD_H, LCD_W, renderLcd, type Frame } from './lcd.ts'
import { Machine, type MachineOptions } from './machine.ts'
import { describeWiz } from './wiz/describe.ts'
import { KEYBOARD_580, KEYBOARD_880 } from './wiz/keys.ts'
import { Fx580 } from './wiz/m580.ts'
import { Fx880 } from './wiz/m880.ts'
import { WIZ_H, WIZ_W, renderWiz } from './wiz/render.ts'

export type Calculator = Machine | Fx580 | Fx880
export const MODEL_IDS = ['570', '580', '880'] as const
export type ModelId = (typeof MODEL_IDS)[number]

export interface Model {
  id: ModelId
  name: string
  keys: KeyInfo[]
  /** Dots of the screen. */
  w: number
  h: number
  create: (opt?: MachineOptions) => Calculator
}
export const MODELS: Record<ModelId, Model> = {
  570: { id: '570', name: 'fx-570VN PLUS', keys: KEYS, w: LCD_W, h: LCD_H, create: (opt) => new Machine(opt) },
  580: { id: '580', name: 'fx-580VN X', keys: KEYBOARD_580, w: WIZ_W, h: WIZ_H, create: (opt) => new Fx580(opt) },
  880: { id: '880', name: 'fx-880BTG', keys: KEYBOARD_880, w: WIZ_W, h: WIZ_H, create: (opt) => new Fx880(opt) },
}
export const modelOf = (m: Calculator): Model => MODELS[m instanceof Machine ? '570' : m.numbered ? '580' : '880']

/** What the screen shows, as text. */
export const readScreen = (m: Calculator): ScreenText => (m instanceof Machine ? describe(m.display()) : describeWiz(m.display()))
/** What the screen shows, as dots. */
export const drawScreen = (m: Calculator): Frame => (m instanceof Machine ? renderLcd(m.display()) : renderWiz(m.display()))
