/** The 40 scientific constants (CODATA 2014) and 40 unit conversions (NIST SP 811, 2008). */

import { sub, sup } from './glyphs.ts'

export { sub, sup }
export { ENG_POWER } from './science.ts'
import { UNIT_LIST, type Unit } from './science.ts'
/** The newer models' conversions by token id. */
export const UNITS: Record<string, Unit> = Object.fromEntries(UNIT_LIST.map((u) => [u.id, u]))

export interface Constant {
  /** Glyphs on the LCD. */
  s: string
  /** Name in text form, also accepted as input. */
  t: string
  v: string
  unit: string
  name: string
}
const c = (s: string, t: string, v: string, unit: string, name: string): Constant => ({ s, t, v, unit, name })

export const CONSTANTS: Constant[] = [
  c('m' + sub('p'), 'mp', '1.672621898e-27', 'kg', 'proton mass'),
  c('m' + sub('n'), 'mn', '1.674927471e-27', 'kg', 'neutron mass'),
  c('m' + sub('e'), 'me', '9.10938356e-31', 'kg', 'electron mass'),
  c('m' + sub('μ'), 'mμ', '1.883531594e-28', 'kg', 'muon mass'),
  c('a' + sub('0'), 'a0', '0.52917721067e-10', 'm', 'Bohr radius'),
  c('h', 'h', '6.626070040e-34', 'J s', 'Planck constant'),
  c('μ' + sub('N'), 'μN', '5.050783699e-27', 'J/T', 'nuclear magneton'),
  c('μ' + sub('B'), 'μB', '9.274009994e-24', 'J/T', 'Bohr magneton'),
  c('ħ', 'ħ', '1.054571800e-34', 'J s', 'reduced Planck constant'),
  c('α', 'α', '7.2973525664e-3', '', 'fine-structure constant'),
  c('r' + sub('e'), 're', '2.8179403227e-15', 'm', 'classical electron radius'),
  c('λ' + sub('C'), 'λC', '2.4263102367e-12', 'm', 'Compton wavelength'),
  c('γ' + sub('p'), 'γp', '2.675221900e8', '1/(s T)', 'proton gyromagnetic ratio'),
  c('λ' + sub('Cp'), 'λCp', '1.32140985396e-15', 'm', 'proton Compton wavelength'),
  c('λ' + sub('Cn'), 'λCn', '1.31959090481e-15', 'm', 'neutron Compton wavelength'),
  c('R' + sub('∞'), 'R∞', '10973731.568508', '1/m', 'Rydberg constant'),
  c('u', 'u', '1.660539040e-27', 'kg', 'atomic mass unit'),
  c('μ' + sub('p'), 'μp', '1.4106067873e-26', 'J/T', 'proton magnetic moment'),
  c('μ' + sub('e'), 'μe', '-9.284764620e-24', 'J/T', 'electron magnetic moment'),
  c('μ' + sub('n'), 'μn', '-9.6623650e-27', 'J/T', 'neutron magnetic moment'),
  c('μ' + sub('μ'), 'μμ', '-4.49044826e-26', 'J/T', 'muon magnetic moment'),
  c('F', 'Fc', '96485.33289', 'C/mol', 'Faraday constant'),
  c('e', 'qe', '1.6021766208e-19', 'C', 'elementary charge'),
  c('N' + sub('A'), 'NA', '6.022140857e23', '1/mol', 'Avogadro constant'),
  c('k', 'k', '1.38064852e-23', 'J/K', 'Boltzmann constant'),
  c('V' + sub('m'), 'Vm', '22.710947e-3', 'm³/mol', 'molar volume of ideal gas (273.15 K, 100 kPa)'),
  c('R', 'R', '8.3144598', 'J/(mol K)', 'molar gas constant'),
  c('C' + sub('0'), 'C0', '299792458', 'm/s', 'speed of light in vacuum'),
  c('C' + sub('1'), 'C1', '3.741771790e-16', 'W m²', 'first radiation constant'),
  c('C' + sub('2'), 'C2', '1.43877736e-2', 'm K', 'second radiation constant'),
  c('σ', 'σ', '5.670367e-8', 'W/(m² K⁴)', 'Stefan-Boltzmann constant'),
  c('ε' + sub('0'), 'ε0', '8.85418781762039e-12', 'F/m', 'electric constant'),
  c('μ' + sub('0'), 'μ0', '1.25663706143592e-6', 'N/A²', 'magnetic constant'),
  c('Φ' + sub('0'), 'Φ0', '2.067833831e-15', 'Wb', 'magnetic flux quantum'),
  c('g', 'g', '9.80665', 'm/s²', 'standard acceleration of gravity'),
  c('G' + sub('0'), 'G0', '7.7480917310e-5', 'S', 'conductance quantum'),
  c('Z' + sub('0'), 'Z0', '376.730313461770', 'Ω', 'characteristic impedance of vacuum'),
  c('t', 't', '273.15', 'K', 'Celsius temperature zero'),
  c('G', 'G', '6.67408e-11', 'm³/(kg s²)', 'Newtonian constant of gravitation'),
  c('atm', 'atm', '101325', 'Pa', 'standard atmosphere'),
]

export interface Conversion {
  from: string
  to: string
  /** Multiply, or divide when `inv`. Temperature is handled by name. */
  k: string
  inv: boolean
}
const PAIRS: [string, string, string][] = [
  ['in', 'cm', '2.54'],
  ['ft', 'm', '0.3048'],
  ['yd', 'm', '0.9144'],
  ['mile', 'km', '1.609344'],
  ['n mile', 'm', '1852'],
  ['acre', 'm²', '4046.856'],
  ['gal(US)', 'ℓ', '3.785412'],
  ['gal(UK)', 'ℓ', '4.54609'],
  ['pc', 'km', '3.085678e13'],
  ['km/h', 'm/s', '1/3.6'],
  ['oz', 'g', '28.34952'],
  ['lb', 'kg', '0.4535924'],
  ['atm', 'Pa', '101325'],
  ['mmHg', 'Pa', '133.3224'],
  ['hp', 'kW', '0.7456999'],
  ['kgf/cm²', 'Pa', '98066.5'],
  ['kgf·m', 'J', '9.80665'],
  ['lbf/in²', 'kPa', '6.894757'],
  ['°F', '°C', 'temp'],
  ['J', 'cal', '1/4.1858'],
]
export const CONVERSIONS: Conversion[] = PAIRS.flatMap(([a, b, k]) => {
  const flip = k.startsWith('1/')
  const f = flip ? k.slice(2) : k
  return [
    { from: a, to: b, k: f, inv: flip },
    { from: b, to: a, k: f, inv: !flip },
  ]
})
