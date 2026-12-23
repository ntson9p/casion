/** A small QR code writer: byte mode, error correction level L, versions 3 and 11, the two sizes the fx-880BTG offers. */

interface Version {
  size: number
  /** Data code words in each block, and how many blocks. */
  data: number
  blocks: number
  /** Error correction code words in each block. */
  ec: number
  align: number[]
  /** Bits of the length in front of the data. */
  len: number
}
const VERSIONS: Record<3 | 11, Version> = {
  3: { size: 29, data: 55, blocks: 1, ec: 15, align: [6, 22], len: 8 },
  11: { size: 61, data: 81, blocks: 4, ec: 20, align: [6, 30, 54], len: 16 },
}
/** Bytes that fit into one code. */
export const qrRoom = (v: 3 | 11): number => Math.floor((VERSIONS[v].data * VERSIONS[v].blocks * 8 - 4 - VERSIONS[v].len) / 8)

// Arithmetic in the field of 256 elements.
const EXP: number[] = []
const LOG: number[] = []
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x
  LOG[x] = i
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0)

function correction(data: number[], n: number): number[] {
  let g = [1]
  for (let i = 0; i < n; i++) g = [...g, 0].map((c, j) => c ^ (j ? mul(g[j - 1], EXP[i]) : 0))
  const rest = [...data, ...Array<number>(n).fill(0)]
  data.forEach((_, i) => {
    const f = rest[i]
    if (f) g.forEach((c, j) => (rest[i + j] ^= mul(c, f)))
  })
  return rest.slice(data.length)
}
/** Remainder of a polynomial over two elements, for the format and version fields. */
function remainder(value: number, by: number, bits: number): number {
  let v = value << bits
  for (let i = Math.floor(Math.log2(v || 1)); i >= bits; i--) if ((v >> i) & 1) v ^= by << (i - bits)
  return v
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

function penalty(m: boolean[][]): number {
  const n = m.length
  let score = 0
  const lines = [...m, ...m.map((_, c) => m.map((r) => r[c]))]
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++
      else {
        if (run >= 5) score += run - 2
        run = 1
      }
    }
    const s = line.map((b) => (b ? '1' : '0')).join('')
    for (const p of ['10111010000', '00001011101']) for (let i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + 1)) score += 40
  }
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) if (m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) score += 3
  const dark = m.flat().filter(Boolean).length / (n * n)
  return score + Math.floor(Math.abs(dark - 0.5) * 20) * 10
}

/** Draw a text as rows of 0 and 1. */
export function qrCode(text: string, version: 3 | 11): string[] {
  const v = VERSIONS[version]
  const bytes = [...new TextEncoder().encode(text)]
  if (bytes.length > qrRoom(version)) throw new RangeError('too long')
  let bits = '0100' + bytes.length.toString(2).padStart(v.len, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('')
  const all = v.data * v.blocks
  bits += '0'.repeat(Math.min(4, all * 8 - bits.length))
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0')
  const words = bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))
  for (let i = 0; words.length < all; i++) words.push(i % 2 ? 0x11 : 0xec)
  const data = Array.from({ length: v.blocks }, (_, i) => words.slice(i * v.data, (i + 1) * v.data))
  const ec = data.map((d) => correction(d, v.ec))
  const stream = [...Array.from({ length: v.data }, (_, i) => data.map((d) => d[i])).flat(), ...Array.from({ length: v.ec }, (_, i) => ec.map((d) => d[i])).flat()]
    .map((b) => b.toString(2).padStart(8, '0')).join('')

  const n = v.size
  const grid: (boolean | undefined)[][] = Array.from({ length: n }, () => Array(n).fill(undefined))
  const set = (r: number, c: number, on: boolean) => {
    if (r >= 0 && c >= 0 && r < n && c < n) grid[r][c] = on
  }
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
      const edge = Math.max(Math.abs(r - 3), Math.abs(c - 3))
      set(r0 + r, c0 + c, edge !== 2 && edge !== 4)
    }
  }
  for (const r of v.align) for (const c of v.align) {
    if (grid[r][c] !== undefined) continue
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1)
  }
  for (let i = 8; i < n - 8; i++) {
    grid[6][i] ??= i % 2 === 0
    grid[i][6] ??= i % 2 === 0
  }
  const format = (mask: number) => {
    const word = ((1 << 3) | mask) << 10 | remainder((1 << 3) | mask, 0x537, 10)
    const f = (word ^ 0x5412).toString(2).padStart(15, '0')
    const at = (i: number, on: boolean) => {
      // Once around the corner at the top left, once split between the other two.
      if (i < 6) grid[8][i] = on
      else if (i < 8) grid[8][i + 1] = on
      else if (i === 8) grid[7][8] = on
      else grid[14 - i][8] = on
      if (i < 7) grid[n - 1 - i][8] = on
      else grid[8][n - 15 + i] = on
    }
    ;[...f].forEach((b, i) => at(i, b === '1'))
    grid[n - 8][8] = true
  }
  format(0)
  if (version >= 7) {
    const w = (version << 12) | remainder(version, 0x1f25, 12)
    for (let i = 0; i < 18; i++) {
      const on = ((w >> i) & 1) === 1
      grid[Math.floor(i / 3)][n - 11 + (i % 3)] = on
      grid[n - 11 + (i % 3)][Math.floor(i / 3)] = on
    }
  }
  const free: [number, number][] = []
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) {
    if (c === 6) c--
    for (let k = 0; k < n; k++) for (const x of [c, c - 1]) {
      const r = up ? n - 1 - k : k
      if (grid[r][x] === undefined) free.push([r, x])
    }
  }
  let best: { score: number; rows: boolean[][] } | undefined
  MASKS.forEach((mask, id) => {
    format(id)
    const rows = grid.map((r) => r.map(Boolean))
    free.forEach(([r, c], i) => (rows[r][c] = (stream[i] === '1') !== mask(r, c)))
    const score = penalty(rows)
    if (!best || score < best.score) best = { score, rows }
  })
  return best!.rows.map((r) => r.map((b) => (b ? '1' : '0')).join(''))
}
