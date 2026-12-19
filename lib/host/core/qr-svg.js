// Clean-room zero-dependency QR Code (ISO/IEC 18004, Byte mode, ECC Level L) SVG renderer.
// Supports Versions 1–6 (up to 134 UTF-8 bytes), sufficient for LAN URLs.

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGenerator(degree) {
  let poly = [1]
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0)
    const root = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], root)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data, ecCount) {
  const gen = rsGenerator(ecCount)
  const rem = new Uint8Array(ecCount)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    for (let j = 0; j < ecCount - 1; j++) rem[j] = rem[j + 1]
    rem[ecCount - 1] = 0
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor)
      }
    }
  }
  return rem
}

// Version specs for ECC Level L (versions 1..6):
// [version, size, dataCodewords, ecPerBlock, blocks, alignmentCenters]
const VERSION_SPECS = [
  [1, 21, 19, 7, 1, []],
  [2, 25, 34, 10, 1, [6, 18]],
  [3, 29, 55, 15, 1, [6, 22]],
  [4, 33, 80, 20, 1, [6, 26]],
  [5, 37, 108, 26, 1, [6, 30]],
  [6, 41, 136, 18, 2, [6, 34]],
]

function pickVersion(byteLen) {
  for (const spec of VERSION_SPECS) {
    // 4-bit mode + 8-bit length + bytes + 4-bit terminator -> overhead = 2 bytes
    if (byteLen + 2 <= spec[2]) return spec
  }
  throw new Error('QR payload exceeds supported length')
}

function encodeCodewords(bytes, dataCount, ecPerBlock, blocks) {
  const bits = []
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }
  pushBits(0b0100, 4) // Byte mode
  pushBits(bytes.length, 8)
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8)
  const totalBits = dataCount * 8
  for (let i = 0; i < 4 && bits.length < totalBits; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const data = new Uint8Array(dataCount)
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]
    data[i] = b
  }
  const padBytes = [0xec, 0x11]
  for (let i = bits.length / 8, p = 0; i < dataCount; i++, p ^= 1) {
    data[i] = padBytes[p]
  }

  const blockSize = Math.floor(dataCount / blocks)
  const dataBlocks = []
  const ecBlocks = []
  for (let b = 0; b < blocks; b++) {
    const slice = data.subarray(b * blockSize, (b + 1) * blockSize)
    dataBlocks.push(slice)
    ecBlocks.push(rsRemainder(slice, ecPerBlock))
  }

  const out = []
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < blocks; b++) out.push(dataBlocks[b][i])
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < blocks; b++) out.push(ecBlocks[b][i])
  }
  return out
}

function computeFormatBits(mask) {
  // ECC Level L = 0b01, 5-bit format info = (0b01 << 3) | mask
  const data = (0b01 << 3) | (mask & 7)
  let rem = data << 10
  const poly = 0x537
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10)
  }
  return ((data << 10) | rem) ^ 0x5412
}

function maskPredicate(mask, r, c) {
  switch (mask) {
    case 0: return ((r + c) & 1) === 0
    case 1: return (r & 1) === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (((r >> 1) + Math.floor(c / 3)) & 1) === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return ((((r * c) % 2) + ((r * c) % 3)) & 1) === 0
    default: return ((((r + c) % 2) + ((r * c) % 3)) & 1) === 0
  }
}

function penaltyScore(grid, size) {
  let score = 0
  for (let r = 0; r < size; r++) {
    let run = 1
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++
      } else {
        if (run >= 5) score += run - 2
        run = 1
      }
    }
    if (run >= 5) score += run - 2
  }
  for (let c = 0; c < size; c++) {
    let run = 1
    for (let r = 1; r < size; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++
      } else {
        if (run >= 5) score += run - 2
        run = 1
      }
    }
    if (run >= 5) score += run - 2
  }
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c]
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3
      }
    }
  }
  let dark = 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (grid[r][c]) dark++
  }
  const pct = (dark * 100) / (size * size)
  score += Math.floor(Math.abs(pct - 50) / 5) * 10
  return score
}

/**
 * Build the QR matrix (finder, timing, alignment, format, and data modules) for the given text.
 */
function buildMatrix(text) {
  const bytes = Buffer.from(String(text ?? ''), 'utf8')
  const [, size, dataCount, ecPerBlock, blocks, alignCenters] = pickVersion(bytes.length)
  const codewords = encodeCodewords(bytes, dataCount, ecPerBlock, blocks)

  const fixed = Array.from({ length: size }, () => new Uint8Array(size))
  const base = Array.from({ length: size }, () => new Uint8Array(size))
  const setFixed = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return
    fixed[r][c] = 1
    base[r][c] = dark ? 1 : 0
  }

  const placeFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr
        const c = tc + dc
        if (r < 0 || c < 0 || r >= size || c >= size) continue
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
        setFixed(r, c, inOuter && (onBorder || inCore))
      }
    }
  }

  placeFinder(0, 0)
  placeFinder(0, size - 7)
  placeFinder(size - 7, 0)

  for (let i = 8; i < size - 8; i++) {
    setFixed(6, i, (i & 1) === 0)
    setFixed(i, 6, (i & 1) === 0)
  }

  for (const ar of alignCenters) {
    for (const ac of alignCenters) {
      if (fixed[ar][ac]) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setFixed(ar + dr, ac + dc, dist !== 1)
        }
      }
    }
  }

  // Reserve format info strips + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFixed(8, i, false)
      setFixed(i, 8, false)
    }
  }
  for (let i = 0; i < 8; i++) setFixed(8, size - 1 - i, false)
  for (let i = 0; i < 7; i++) setFixed(size - 1 - i, 8, false)
  setFixed(size - 8, 8, true)

  // Place data bits in standard upward/downward zigzag
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let upward = true
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc
        if (fixed[r][c]) continue
        const bit = bitIdx < totalBits
          ? (codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1
          : 0
        bitIdx++
        base[r][c] = bit
      }
    }
    upward = !upward
  }

  // Evaluate all 8 masks and choose lowest penalty
  let bestGrid = null
  let bestScore = Infinity
  for (let mask = 0; mask < 8; mask++) {
    const grid = base.map((row, r) => {
      const next = new Uint8Array(row)
      for (let c = 0; c < size; c++) {
        if (!fixed[r][c] && maskPredicate(mask, r, c)) next[c] ^= 1
      }
      return next
    })
    const fmt = computeFormatBits(mask)
    const fmtBit = (i) => (fmt >>> i) & 1
    // Top-left format strip
    for (let i = 0; i <= 5; i++) grid[8][i] = fmtBit(14 - i)
    grid[8][7] = fmtBit(8)
    grid[8][8] = fmtBit(7)
    grid[7][8] = fmtBit(6)
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = fmtBit(5 - i)
    // Top-right & bottom-left format strips
    for (let i = 0; i <= 7; i++) grid[8][size - 1 - i] = fmtBit(i)
    for (let i = 0; i <= 6; i++) grid[size - 1 - i][8] = fmtBit(14 - i)

    const score = penaltyScore(grid, size)
    if (score < bestScore) {
      bestScore = score
      bestGrid = grid
    }
  }

  return { size, grid: bestGrid }
}

export function renderQrSvg(text, { margin = 2, fg = '#111827', bg = '#ffffff' } = {}) {
  const { size, grid } = buildMatrix(text)
  const full = size + margin * 2
  const parts = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) {
        parts.push(`M${c + margin},${r + margin}h1v1h-1z`)
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="${bg}"/><path d="${parts.join('')}" fill="${fg}"/></svg>`
}
