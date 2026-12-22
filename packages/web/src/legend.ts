/** Key legends as small pieces of HTML, so roots, powers and fractions look like maths. */
const B = '<i class="bx"></i>'
const S = '<i class="bx on"></i>'
const x = '<em>x</em>'
const root = (inside: string) => `<span class="rt"><svg viewBox="0 0 20 20" preserveAspectRatio="none"><path d="M0 12l2-1.5 3 7L8.5 1H20"/></svg>${inside}</span>`

const HTML: Record<string, string> = {
  '∫▫': `<span class="int">∫</span>${B}`,
  'd/dx': `<span class="fr"><em>d</em><u></u><em>dx</em></span>${B}`,
  'x⁻¹': `${x}<sup>−1</sup>`,
  'x!': `${x}!`,
  'log▪▫': `log<sub>${S}</sub>${B}`,
  'Σ': `Σ${S}`,
  'Π': `Π${S}`,
  '▫/▫': `<span class="fr">${S}<u></u>${B}</span>`,
  '▪▫/▫': `${S}<span class="fr">${B}<u></u>${B}</span>`,
  '√▫': `${root(S)}`,
  '³√▫': `<sup>3</sup>${root(S)}`,
  '(▪)': `${B}.(${S})`,
  'x²': `${x}<sup>2</sup>`,
  'x³': `${x}<sup>3</sup>`,
  'x▪': `${x}<sup>${S}</sup>`,
  'ˣ√▫': `<sup>${S}</sup>${root(B)}`,
  '10▪': `10<sup>${S}</sup>`,
  '𝑒▪': `<em>e</em><sup>${S}</sup>`,
  '𝑒': '<em>e</em>',
  '𝑖': '<em>i</em>',
  'sin⁻¹': 'sin<sup>−1</sup>',
  'cos⁻¹': 'cos<sup>−1</sup>',
  'tan⁻¹': 'tan<sup>−1</sup>',
  'a𝑏⁄𝑐⇔𝑑⁄𝑐': '<span class="nw"><em>a b⁄c</em>⇔<em>d⁄c</em></span>',
  'nPr': 'n<b>P</b>r',
  'nCr': 'n<b>C</b>r',
  '×10ˣ': `×10<sup>${x}</sup>`,
  'Ran#': 'Ran#',
}
export const legend = (t: string) => HTML[t] ?? t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
