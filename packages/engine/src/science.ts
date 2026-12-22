/**
 * Reference data of the fx-580VN X and fx-880BTG: 47 scientific constants (CODATA 2014 and 2018),
 * unit conversions (NIST SP 811) and atomic weights (IUPAC 2019).
 */
import { sub } from './glyphs.ts'

export interface SciConstant {
  /** Token id. */
  id: string
  /** Glyphs on the screen. */
  s: string
  /** Name in text form, also accepted as input. */
  t: string
  cat: string
  v2014: string
  v2018: string
  unit: string
  name: string
}
export const CONST_CATS = ['Universal', 'Electromagnetic', 'Atomic&Nuclear', 'Physico-Chem', 'Adopted Values', 'Other']

const S = (big: string, small = '') => big + sub(small)
const rows: [cat: number, t: string, s: string, v2014: string, v2018: string, unit: string, name: string][] = [
  [0, 'h', 'h', '6.626070040e-34', '6.62607015e-34', 'J s', 'Planck constant'],
  [0, 'ħ', 'ħ', '1.054571800e-34', '1.054571817e-34', 'J s', 'reduced Planck constant'],
  [0, 'c0', S('c', '0'), '299792458', '299792458', 'm/s', 'speed of light in vacuum'],
  [0, 'ε0', S('ε', '0'), '8.85418781762039e-12', '8.8541878128e-12', 'F/m', 'electric constant'],
  [0, 'μ0', S('μ', '0'), '1.25663706143592e-6', '1.25663706212e-6', 'N/A²', 'magnetic constant'],
  [0, 'Z0', S('Z', '0'), '376.730313461770', '376.730313668', 'Ω', 'characteristic impedance of vacuum'],
  [0, 'G', 'G', '6.67408e-11', '6.67430e-11', 'm³/(kg s²)', 'Newtonian constant of gravitation'],
  [0, 'lP', S('l', 'P'), '1.616229e-35', '1.616255e-35', 'm', 'Planck length'],
  [0, 'tP', S('t', 'P'), '5.39116e-44', '5.391247e-44', 's', 'Planck time'],
  [1, 'μN', S('μ', 'N'), '5.050783699e-27', '5.0507837461e-27', 'J/T', 'nuclear magneton'],
  [1, 'μB', S('μ', 'B'), '9.274009994e-24', '9.2740100783e-24', 'J/T', 'Bohr magneton'],
  [1, 'qe', 'e', '1.6021766208e-19', '1.602176634e-19', 'C', 'elementary charge'],
  [1, 'Φ0', S('Φ', '0'), '2.067833831e-15', '2.067833848e-15', 'Wb', 'magnetic flux quantum'],
  [1, 'G0', S('G', '0'), '7.7480917310e-5', '7.748091729e-5', 'S', 'conductance quantum'],
  [1, 'KJ', S('K', 'J'), '483597.8525e9', '483597.8484e9', 'Hz/V', 'Josephson constant'],
  [1, 'RK', S('R', 'K'), '25812.8074555', '25812.80745', 'Ω', 'von Klitzing constant'],
  [2, 'mp', S('m', 'p'), '1.672621898e-27', '1.67262192369e-27', 'kg', 'proton mass'],
  [2, 'mn', S('m', 'n'), '1.674927471e-27', '1.67492749804e-27', 'kg', 'neutron mass'],
  [2, 'me', S('m', 'e'), '9.10938356e-31', '9.1093837015e-31', 'kg', 'electron mass'],
  [2, 'mμ', S('m', 'μ'), '1.883531594e-28', '1.883531627e-28', 'kg', 'muon mass'],
  [2, 'a0', S('a', '0'), '0.52917721067e-10', '5.29177210903e-11', 'm', 'Bohr radius'],
  [2, 'α', 'α', '7.2973525664e-3', '7.2973525693e-3', '', 'fine-structure constant'],
  [2, 're', S('r', 'e'), '2.8179403227e-15', '2.8179403262e-15', 'm', 'classical electron radius'],
  [2, 'λC', S('λ', 'C'), '2.4263102367e-12', '2.42631023867e-12', 'm', 'Compton wavelength'],
  [2, 'γp', S('γ', 'p'), '2.675221900e8', '2.6752218744e8', '1/(s T)', 'proton gyromagnetic ratio'],
  [2, 'λCp', S('λ', 'Cp'), '1.32140985396e-15', '1.32140985539e-15', 'm', 'proton Compton wavelength'],
  [2, 'λCn', S('λ', 'Cn'), '1.31959090481e-15', '1.31959090581e-15', 'm', 'neutron Compton wavelength'],
  [2, 'R∞', S('R', '∞'), '10973731.568508', '10973731.568160', '1/m', 'Rydberg constant'],
  [2, 'μp', S('μ', 'p'), '1.4106067873e-26', '1.41060679736e-26', 'J/T', 'proton magnetic moment'],
  [2, 'μe', S('μ', 'e'), '-928.4764620e-26', '-9.2847647043e-24', 'J/T', 'electron magnetic moment'],
  [2, 'μn', S('μ', 'n'), '-0.96623650e-26', '-9.6623651e-27', 'J/T', 'neutron magnetic moment'],
  [2, 'μμ', S('μ', 'μ'), '-4.49044826e-26', '-4.49044830e-26', 'J/T', 'muon magnetic moment'],
  [2, 'mτ', S('m', 'τ'), '3.16747e-27', '3.16754e-27', 'kg', 'tau mass'],
  [3, 'u', 'u', '1.660539040e-27', '1.66053906660e-27', 'kg', 'atomic mass constant'],
  [3, 'Fc', 'F', '96485.33289', '96485.33212', 'C/mol', 'Faraday constant'],
  [3, 'NA', S('N', 'A'), '6.022140857e23', '6.02214076e23', '1/mol', 'Avogadro constant'],
  [3, 'k', 'k', '1.38064852e-23', '1.380649e-23', 'J/K', 'Boltzmann constant'],
  [3, 'Vm', S('V', 'm'), '22.710947e-3', '22.71095464e-3', 'm³/mol', 'molar volume of ideal gas (273.15 K, 100 kPa)'],
  [3, 'R', 'R', '8.3144598', '8.314462618', 'J/(mol K)', 'molar gas constant'],
  [3, 'C1', S('c', '1'), '3.741771790e-16', '3.741771852e-16', 'W m²', 'first radiation constant'],
  [3, 'C2', S('c', '2'), '1.43877736e-2', '1.438776877e-2', 'm K', 'second radiation constant'],
  [3, 'σ', 'σ', '5.670367e-8', '5.670374419e-8', 'W/(m² K⁴)', 'Stefan-Boltzmann constant'],
  [4, 'g', 'g', '9.80665', '9.80665', 'm/s²', 'standard acceleration of gravity'],
  [4, 'atm', 'atm', '101325', '101325', 'Pa', 'standard atmosphere'],
  [4, 'RK-90', S('R', 'K-90'), '25812.807', '25812.807', 'Ω', 'conventional value of the von Klitzing constant'],
  [4, 'KJ-90', S('K', 'J-90'), '483597.9e9', '483597.9e9', 'Hz/V', 'conventional value of the Josephson constant'],
  [5, 't', 't', '273.15', '273.15', 'K', 'Celsius temperature zero'],
]
/** On the fx-880BTG three constants have other names. */
export const RENAMED: Record<string, string> = { K_c0: 'c', K_u: S('m', 'u'), K_g: S('g', 'n') }
export const SCI_CONSTANTS: SciConstant[] = rows.map(([cat, t, s, v2014, v2018, unit, name]) => ({ id: `K_${t}`, s, t, cat: CONST_CATS[cat], v2014, v2018, unit, name }))

export interface Unit {
  id: string
  from: string
  to: string
  cat: string
  /** Multiply, or divide when `inv`. Temperature is handled by name. */
  k: string
  inv: boolean
}
export const UNIT_CATS = ['Length', 'Area', 'Volume', 'Mass', 'Velocity', 'Pressure', 'Energy', 'Power', 'Temperature']
const pairs: [cat: number, from: string, to: string, k: string][] = [
  [0, 'in', 'cm', '2.54'], [0, 'ft', 'm', '0.3048'], [0, 'yd', 'm', '0.9144'], [0, 'mile', 'km', '1.609344'], [0, 'n mile', 'm', '1852'], [0, 'pc', 'km', '3.085678e13'],
  [1, 'acre', 'm²', '4046.856'],
  [2, 'gal(US)', 'L', '3.785412'], [2, 'gal(UK)', 'L', '4.54609'],
  [3, 'oz', 'g', '28.34952'], [3, 'lb', 'kg', '0.4535924'],
  [4, 'km/h', 'm/s', '1/3.6'],
  [5, 'atm', 'Pa', '101325'], [5, 'mmHg', 'Pa', '133.3224'], [5, 'kgf/cm²', 'Pa', '98066.5'], [5, 'lbf/in²', 'kPa', '6.894757'],
  [6, 'kgf·m', 'J', '9.80665'], [6, 'J', 'cal', '1/4.1858'],
  [7, 'hp', 'kW', '0.7457'],
  [8, '°F', '°C', 'temp'],
]
export const UNIT_LIST: Unit[] = pairs.flatMap(([cat, a, b, k]) => {
  const flip = k.startsWith('1/')
  const f = flip ? k.slice(2) : k
  return [
    { id: `U_${a}▸${b}`, from: a, to: b, cat: UNIT_CATS[cat], k: f, inv: flip },
    { id: `U_${b}▸${a}`, from: b, to: a, cat: UNIT_CATS[cat], k: f, inv: !flip },
  ]
})

/** Atomic number, symbol and weight. Brackets hold the mass number of a well-known isotope of an element with no stable one. */
export const ELEMENTS: { z: number; symbol: string; weight: string }[] = `
H 1.008 He 4.002602 Li 6.94 Be 9.0121831 B 10.81 C 12.011 N 14.007 O 15.999 F 18.998403163 Ne 20.1797
Na 22.98976928 Mg 24.305 Al 26.9815384 Si 28.085 P 30.973761998 S 32.06 Cl 35.45 Ar 39.95 K 39.0983 Ca 40.078
Sc 44.955908 Ti 47.867 V 50.9415 Cr 51.9961 Mn 54.938043 Fe 55.845 Co 58.933194 Ni 58.6934 Cu 63.546 Zn 65.38
Ga 69.723 Ge 72.630 As 74.921595 Se 78.971 Br 79.904 Kr 83.798 Rb 85.4678 Sr 87.62 Y 88.90584 Zr 91.224
Nb 92.90637 Mo 95.95 Tc [98] Ru 101.07 Rh 102.90549 Pd 106.42 Ag 107.8682 Cd 112.414 In 114.818 Sn 118.710
Sb 121.760 Te 127.60 I 126.90447 Xe 131.293 Cs 132.90545196 Ba 137.327 La 138.90547 Ce 140.116 Pr 140.90766 Nd 144.242
Pm [145] Sm 150.36 Eu 151.964 Gd 157.25 Tb 158.925354 Dy 162.500 Ho 164.930328 Er 167.259 Tm 168.934218 Yb 173.045
Lu 174.9668 Hf 178.486 Ta 180.94788 W 183.84 Re 186.207 Os 190.23 Ir 192.217 Pt 195.084 Au 196.966570 Hg 200.592
Tl 204.38 Pb 207.2 Bi 208.98040 Po [209] At [210] Rn [222] Fr [223] Ra [226] Ac [227] Th 232.0377
Pa 231.03588 U 238.02891 Np [237] Pu [244] Am [243] Cm [247] Bk [247] Cf [251] Es [252] Fm [257]
Md [258] No [259] Lr [262] Rf [267] Db [268] Sg [271] Bh [270] Hs [277] Mt [278] Ds [281]
Rg [282] Cn [285] Nh [286] Fl [289] Mc [290] Lv [293] Ts [294] Og [294]`
  .trim().split(/\s+/).reduce<string[][]>((out, w, i) => (i % 2 ? out.at(-1)!.push(w) : out.push([w]), out), [])
  .map(([symbol, weight], i) => ({ z: i + 1, symbol, weight }))

/** The eleven engineer symbols, in menu order. */
export const ENG_SYMBOLS = ['m', 'μ', 'n', 'p', 'f', 'k', 'M', 'G', 'T', 'P', 'E'] as const
export const ENG_POWER: Record<string, number> = { m: -3, μ: -6, n: -9, p: -12, f: -15, k: 3, M: 6, G: 9, T: 12, P: 15, E: 18 }
