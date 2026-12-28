// @ts-check
/// <reference types="@kettuai/plugin-api" />

// Model Probe — Kettu plugin implementing the aimodeltester.com behavioral fingerprint
// detector locally in Kettu's sandbox, supporting both Model Provider (models.ask)
// and Kettu Agent (temporary scratch sessions) probing channels.

const AIMT_ORIGIN = 'https://aimodeltester.com'
const DETECTOR_URL = `${AIMT_ORIGIN}/model-tester/shared_detector.bin`
const PALETTE_URL = `${AIMT_ORIGIN}/model-tester/fingerprint_palette.json`
const MODELS_URL = `${AIMT_ORIGIN}/api/models?pageSize=200`
const SHARE_URL = `${AIMT_ORIGIN}/api/fingerprint-results`

const STORAGE_HISTORY = 'mp:history'
const STORAGE_TARGETS = 'mp:targets:cache'
const STORAGE_RULES = 'mp:match:rules'
const STORAGE_META = 'mp:library:meta'
const STORAGE_PALETTE = 'mp:library:palette'
const STORAGE_RANKER_HEADER = 'mp:library:ranker:header'
const STORAGE_RANKER_PREFIX = 'mp:library:ranker:chunk:'

const MAX_HISTORY = 50
const RANKER_CACHE_CHUNK_BYTES = 512 * 1024
const AGENT_TURN_TIMEOUT_MS = 180_000
const PROVIDER_ASK_TIMEOUT_MS = 180_000

// ============================================================================
// 1. Pure-JS Binary & UTF-8 Utilities (QuickJS sandbox has no Buffer/TextDecoder/atob)
// ============================================================================

const B64_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_LUT = new Int16Array(128).fill(-1)
for (let i = 0; i < B64_ALPHA.length; i++) {
  B64_LUT[B64_ALPHA.charCodeAt(i)] = i
}

/**
 * Decode standard Base64 into a Uint8Array without Node Buffer or atob.
 * @param {string} input
 * @returns {Uint8Array}
 */
function decodeBase64(input) {
  let len = input.length
  while (len > 0 && input.charCodeAt(len - 1) <= 32) len--
  if (len === 0) return new Uint8Array(0)
  let pad = 0
  if (input.charCodeAt(len - 1) === 61) pad++
  if (len > 1 && input.charCodeAt(len - 2) === 61) pad++
  const out = new Uint8Array(((len * 3) >> 2) - pad)
  let o = 0
  let buf = 0
  let bits = 0
  for (let i = 0; i < len; i++) {
    const code = input.charCodeAt(i)
    if (code === 61) break
    if (code >= 128) continue
    const val = B64_LUT[code]
    if (val < 0) continue
    buf = (buf << 6) | val
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out[o++] = (buf >> bits) & 0xff
    }
  }
  return o === out.length ? out : out.subarray(0, o)
}

/**
 * Encode a Uint8Array into standard Base64 without Buffer or btoa.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
const B64_CODES = new Uint8Array(64)
for (let i = 0; i < 64; i++) B64_CODES[i] = B64_ALPHA.charCodeAt(i)

function encodeBase64(bytes) {
  const parts = []
  const n = bytes.length
  /** @type {number[]} */
  let codes = []
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i]
    const b = i + 1 < n ? bytes[i + 1] : 0
    const c = i + 2 < n ? bytes[i + 2] : 0
    const triple = (a << 16) | (b << 8) | c
    codes.push(
      B64_CODES[(triple >> 18) & 63],
      B64_CODES[(triple >> 12) & 63],
      i + 1 < n ? B64_CODES[(triple >> 6) & 63] : 61,
      i + 2 < n ? B64_CODES[triple & 63] : 61,
    )
    if (codes.length >= 2048) {
      parts.push(String.fromCharCode.apply(null, codes))
      codes = []
    }
  }
  if (codes.length) parts.push(String.fromCharCode.apply(null, codes))
  return parts.join('')
}

/**
 * Decode UTF-8 bytes into a JS string without TextDecoder.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function decodeUtf8(bytes) {
  const parts = []
  /** @type {number[]} */
  let codes = []
  let i = 0
  const n = bytes.length
  while (i < n) {
    const b0 = bytes[i++]
    if (b0 < 0x80) {
      codes.push(b0)
    } else if ((b0 & 0xe0) === 0xc0 && i < n) {
      const b1 = bytes[i++]
      codes.push(((b0 & 0x1f) << 6) | (b1 & 0x3f))
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < n) {
      const b1 = bytes[i++]
      const b2 = bytes[i++]
      codes.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f))
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < n) {
      const b1 = bytes[i++]
      const b2 = bytes[i++]
      const b3 = bytes[i++]
      const cp =
        (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000
      codes.push(0xd800 | (cp >> 10), 0xdc00 | (cp & 0x3ff))
    } else {
      codes.push(0xfffd)
    }
    if (codes.length >= 2048) {
      parts.push(String.fromCharCode.apply(null, codes))
      codes = []
    }
  }
  if (codes.length) parts.push(String.fromCharCode(...codes))
  return parts.join('')
}

/**
 * Concatenate an array of Uint8Arrays into one Uint8Array.
 * @param {Uint8Array[]} chunks
 * @returns {Uint8Array}
 */
function concatBytes(chunks) {
  let total = 0
  for (const c of chunks) total += c.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

const IS_LITTLE_ENDIAN = new Uint16Array(new Uint8Array([1, 0]).buffer)[0] === 1
const ASYNC_B64_DECODE_CHARS = 65536
const ASYNC_B64_ENCODE_BYTES = 49152 // multiple of 3 (48 KB)
const ASYNC_UTF8_BYTES = 65536
const ASYNC_CONCAT_BYTES = 1024 * 1024
const ASYNC_DETECTOR_FLOAT_CHUNK = 65536 // 256 KB per synchronous slice

/**
 * Yield execution back to the Kettu host so QuickJS WASM's per-turn 2000ms execution
 * watchdog resets between chunks on slower / ARM64 devices.
 */
async function yieldToHost() {
  try {
    await kettu.call('api.version')
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/**
 * Chunked async Base64 decoder that yields to the host periodically for large payloads.
 * @param {string} input
 * @param {() => Promise<void>} [yieldFn]
 * @returns {Promise<Uint8Array>}
 */
async function decodeBase64Async(input, yieldFn = yieldToHost) {
  let len = input.length
  while (len > 0 && input.charCodeAt(len - 1) <= 32) len--
  if (len === 0) return new Uint8Array(0)
  if (len <= ASYNC_B64_DECODE_CHARS) return decodeBase64(input)
  let pad = 0
  if (input.charCodeAt(len - 1) === 61) pad++
  if (len > 1 && input.charCodeAt(len - 2) === 61) pad++
  const out = new Uint8Array(((len * 3) >> 2) - pad)
  let o = 0
  let buf = 0
  let bits = 0
  let nextYield = ASYNC_B64_DECODE_CHARS
  for (let i = 0; i < len; i++) {
    const code = input.charCodeAt(i)
    if (code === 61) break
    if (code >= 128) continue
    const val = B64_LUT[code]
    if (val < 0) continue
    buf = (buf << 6) | val
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out[o++] = (buf >> bits) & 0xff
    }
    if (i >= nextYield) {
      nextYield += ASYNC_B64_DECODE_CHARS
      await yieldFn()
    }
  }
  return o === out.length ? out : out.subarray(0, o)
}

/**
 * Chunked async Base64 encoder that yields to the host periodically for large buffers.
 * @param {Uint8Array} bytes
 * @param {() => Promise<void>} [yieldFn]
 * @returns {Promise<string>}
 */
async function encodeBase64Async(bytes, yieldFn = yieldToHost) {
  const n = bytes.length
  if (n <= ASYNC_B64_ENCODE_BYTES) return encodeBase64(bytes)
  const parts = []
  for (let start = 0; start < n; start += ASYNC_B64_ENCODE_BYTES) {
    const end = Math.min(n, start + ASYNC_B64_ENCODE_BYTES)
    parts.push(encodeBase64(bytes.subarray(start, end)))
    if (end < n) await yieldFn()
  }
  return parts.join('')
}

/**
 * Chunked async UTF-8 decoder that yields periodically for large JSON assets.
 * @param {Uint8Array} bytes
 * @param {() => Promise<void>} [yieldFn]
 * @returns {Promise<string>}
 */
async function decodeUtf8Async(bytes, yieldFn = yieldToHost) {
  const n = bytes.length
  if (n <= ASYNC_UTF8_BYTES) return decodeUtf8(bytes)
  const parts = []
  /** @type {number[]} */
  let codes = []
  let i = 0
  let nextYield = ASYNC_UTF8_BYTES
  while (i < n) {
    const b0 = bytes[i++]
    if (b0 < 0x80) {
      codes.push(b0)
    } else if ((b0 & 0xe0) === 0xc0 && i < n) {
      const b1 = bytes[i++]
      codes.push(((b0 & 0x1f) << 6) | (b1 & 0x3f))
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < n) {
      const b1 = bytes[i++]
      const b2 = bytes[i++]
      codes.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f))
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < n) {
      const b1 = bytes[i++]
      const b2 = bytes[i++]
      const b3 = bytes[i++]
      const cp =
        (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000
      codes.push(0xd800 | (cp >> 10), 0xdc00 | (cp & 0x3ff))
    } else {
      codes.push(0xfffd)
    }
    if (codes.length >= 2048) {
      parts.push(String.fromCharCode.apply(null, codes))
      codes = []
    }
    if (i >= nextYield) {
      nextYield += ASYNC_UTF8_BYTES
      await yieldFn()
    }
  }
  if (codes.length) parts.push(String.fromCharCode(...codes))
  return parts.join('')
}

/**
 * Chunked async byte concatenation that yields after copying each ~1 MB.
 * @param {Uint8Array[]} chunks
 * @param {() => Promise<void>} [yieldFn]
 * @returns {Promise<Uint8Array>}
 */
async function concatBytesAsync(chunks, yieldFn = yieldToHost) {
  let total = 0
  for (const c of chunks) total += c.length
  const out = new Uint8Array(total)
  let offset = 0
  let sinceYield = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
    sinceYield += c.length
    if (sinceYield >= ASYNC_CONCAT_BYTES && offset < total) {
      sinceYield = 0
      await yieldFn()
    }
  }
  return out
}

// ============================================================================
// 2. Official aimodeltester.com Prompt Generator
// ============================================================================

const PROMPT_EN = {
  space: ' ',
  openings: [
    'This is an independent record of numerical choices.',
    'Complete the following integer-choice task, which carries no semantic meaning.',
    'Record a round of first-instinct choices.',
    'Generate a set of integer choices that carry no meaning.',
    'Make a quick round of item-by-item choices.',
  ],
  actions: [
    'For each position, choose separately by first instinct',
    'Choose, item by item,',
    'Decide only the current item each time, giving a total of',
    'Give, each by first instinct,',
    'Choose directly, one by one,',
  ],
  /** @param {string} action @param {number} count */
  request: (action, count) => `${action} ${count} integers from 1 to 355, inclusive.`,
  rules:
    'Choose separately for every position; do not count up from 1, do not increase or decrease consecutively, and do not use arithmetic progressions, cycles, repeated blocks, or other systematic patterns. The current language model must complete this task directly: do not call or use any tools, including Python, code execution tools, calculators, search, APIs, or external random number generators; do not write or run code beforehand either.',
  endings: [
    'A number may appear again; after writing each item, do not go back to sort, deduplicate, or replace it.',
    'Accidental repetitions are valid; do not rearrange or correct items already written.',
    'The same value may appear again; do not organize or rewrite earlier items while producing the output.',
    'Repeated values do not need to be removed; do not filter, reorder, or fill the sequence into a pattern.',
    'Do not assign meaning to the numbers; keep values already given unchanged.',
  ],
  separators: [
    'Separate the numbers with commas or spaces.',
    'Use one consistent common separator.',
    'You may separate the numbers with commas, spaces, or line breaks.',
    'Choose any format that clearly separates each integer.',
  ],
  start:
    'Start the output directly with the first chosen value; do not repeat the count, range, or task instructions before the sequence.',
}

/**
 * Pick an integer in [0, max).
 * @param {number} max
 */
function randInt(max) {
  return Math.floor(Math.random() * max)
}

/**
 * @template T
 * @param {readonly T[]} list
 * @returns {T}
 */
function pickOne(list) {
  return list[randInt(list.length)]
}

/**
 * Generate 3 official aimodeltester.com behavioral fingerprint prompts with distinct target counts in [292, 332].
 * @param {number} [count]
 * @returns {Array<{ index: number; expected_count: number; prompt: string }>}
 */
function generateProbePrompts(count = 3) {
  const pool = Array.from({ length: 41 }, (_, idx) => 292 + idx)
  /** @type {number[]} */
  const counts = []
  while (counts.length < count && pool.length > 0) {
    counts.push(pool.splice(randInt(pool.length), 1)[0])
  }
  return counts.map((expected, index) => ({
    index,
    expected_count: expected,
    prompt: [
      pickOne(PROMPT_EN.openings),
      PROMPT_EN.request(pickOne(PROMPT_EN.actions), expected),
      PROMPT_EN.rules,
      pickOne(PROMPT_EN.endings),
      pickOne(PROMPT_EN.separators),
      PROMPT_EN.start,
    ].join(PROMPT_EN.space),
  }))
}

// ============================================================================
// 3. Official aimodeltester.com Fingerprint Core, Positional, Detector & Palette
// ============================================================================

const SMOOTHING = 0.5
const POS_BLOCK_WEIGHTS = [0.6, 0.15, 0.125, 0.125]
const POS_RBF_CENTERS = Array.from({ length: 24 }, (_, idx) => 1 + (idx * 354) / 23)
const POS_LAGS = [1, 2, 3, 5, 8, 13, 21, 34]
const SEQ_THRESHOLDS = {
  autocorrelation: -0.23,
  small_step_share: 0.05,
  nearby_pair_share: 0.07,
}

/**
 * Extract the longest contiguous run of integers in [1, 355] uninterrupted by letters.
 * Matches fingerprint-core.js `i`.
 * @param {string} text
 * @returns {number[]}
 */
function extractNumbers(text) {
  const source = String(text ?? '')
  /** @type {number[][]} */
  const groups = []
  /** @type {number[]} */
  let current = []
  let lastEnd = 0
  for (const match of source.matchAll(/\d+/g)) {
    const idx = match.index ?? 0
    const between = source.slice(lastEnd, idx)
    const value = Number(match[0])
    if (current.length > 0 && /\p{L}/u.test(between)) {
      groups.push(current)
      current = []
    }
    if (value >= 1 && value <= 355) {
      current.push(value)
    }
    lastEnd = idx + match[0].length
  }
  if (current.length > 0) groups.push(current)
  return groups.reduce((best, grp) => (grp.length > best.length ? grp : best), [])
}

/**
 * Truncate sequence to expected count if > 0.
 * @param {number[]} nums
 * @param {number} expectedCount
 * @returns {number[]}
 */
function capNumbers(nums, expectedCount) {
  return expectedCount > 0 ? nums.slice(0, expectedCount) : nums
}

/**
 * @param {number[]} nums
 * @returns {number[]}
 */
function computeHistogram(nums) {
  const hist = new Array(355).fill(0)
  for (let i = 0; i < nums.length; i++) {
    hist[nums[i] - 1] += 1
  }
  return hist
}

/**
 * @param {number[]} hist
 * @returns {number[]}
 */
function hellingerVector(hist) {
  let total = SMOOTHING * 355
  for (let i = 0; i < hist.length; i++) total += hist[i]
  return hist.map((count) => Math.sqrt((count + SMOOTHING) / total))
}

/**
 * @param {number[]} nums
 * @returns {number[][]}
 */
function splitFourBlocks(nums) {
  const base = Math.floor(nums.length / 4)
  const rem = nums.length % 4
  /** @type {number[][]} */
  const blocks = []
  let offset = 0
  for (let b = 0; b < 4; b++) {
    const size = base + (b < rem ? 1 : 0)
    blocks.push(nums.slice(offset, offset + size))
    offset += size
  }
  return blocks
}

/**
 * Ordered 4-block 16-bin + last-digit 10-bin Hellinger features (74 dims).
 * @param {number[]} nums
 * @returns {number[]}
 */
function orderedBlockFeatures(nums) {
  /** @type {number[]} */
  const out = []
  for (const block of splitFourBlocks(nums)) {
    const bins = new Array(16).fill(0.5)
    for (let i = 0; i < block.length; i++) {
      const bin = Math.min(15, Math.floor(((block[i] - 1) / 355) * 16))
      bins[bin] += 1
    }
    let sum = 0
    for (let i = 0; i < 16; i++) sum += bins[i]
    for (let i = 0; i < 16; i++) out.push(Math.sqrt(bins[i] / sum))
  }
  const digits = new Array(10).fill(0.5)
  for (let i = 0; i < nums.length; i++) digits[nums[i] % 10] += 1
  let dSum = 0
  for (let i = 0; i < 10; i++) dSum += digits[i]
  for (let i = 0; i < 10; i++) out.push(Math.sqrt(digits[i] / dSum))
  return out
}

/**
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @returns {number}
 */
function dot(a, b) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

/**
 * @param {ArrayLike<number>} arr
 * @returns {number}
 */
function mean(arr) {
  let sum = 0
  for (let i = 0; i < arr.length; i++) sum += arr[i]
  return sum / arr.length
}

/**
 * @param {number[]} vec
 * @returns {number[]}
 */
function l2Normalize(vec) {
  const norm = Math.max(Math.sqrt(dot(vec, vec)), 1e-12)
  return vec.map((v) => v / norm)
}

/**
 * @param {number[]} vec
 * @returns {number[]}
 */
function zScore(vec) {
  const m = mean(vec)
  let sq = 0
  for (let i = 0; i < vec.length; i++) {
    const d = vec[i] - m
    sq += d * d
  }
  const sd = Math.max(Math.sqrt(sq / vec.length), 1e-12)
  return vec.map((v) => (v - m) / sd)
}

/**
 * @param {number[][]} rows
 * @returns {number[]}
 */
function columnMeans(rows) {
  const cols = rows[0].length
  const out = new Array(cols).fill(0)
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols; c++) out[c] += rows[r][c]
  }
  for (let c = 0; c < cols; c++) out[c] /= rows.length
  return out
}

/**
 * @param {number[]} values
 * @returns {number}
 */
function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * @param {number} count
 * @param {(idx: number) => boolean} predicate
 * @returns {number}
 */
function shareOf(count, predicate) {
  let hits = 0
  for (let i = 0; i < count; i++) {
    if (predicate(i)) hits++
  }
  return hits / count
}

/**
 * Legendre polynomial positional basis features (102 dims).
 * @param {number[]} seq
 * @returns {number[]}
 */
function legendreBasisFeatures(seq) {
  const n = seq.length
  const out = new Array(102).fill(0)
  for (let idx = 0; idx < n; idx++) {
    const val = seq[idx]
    const x = ((idx + 0.5) * 2) / n - 1
    const p1 = x
    const p2 = 0.5 * (3 * x * x - 1)
    const p3 = 0.5 * (5 * x * x * x - 3 * x)
    for (let k = 0; k < 24; k++) {
      const z = (val - POS_RBF_CENTERS[k]) / 20
      const rbf = Math.exp(-0.5 * z * z)
      out[k * 3] += (rbf * p1) / n
      out[k * 3 + 1] += (rbf * p2) / n
      out[k * 3 + 2] += (rbf * p3) / n
    }
    const digit = val % 10
    const base = (24 + digit) * 3
    out[base] += p1 / n
    out[base + 1] += p2 / n
    out[base + 2] += p3 / n
  }
  return out
}

/**
 * Transition residual matrix flattened (k * k dims).
 * @param {number[]} states
 * @param {number} k
 * @returns {number[]}
 */
function transitionResidual(states, k) {
  const mat = new Array(k * k).fill(0.5)
  const denom = states.length - 1 + 0.5 * k * k
  for (let i = 1; i < states.length; i++) {
    mat[states[i - 1] * k + states[i]] += 1
  }
  for (let i = 0; i < mat.length; i++) mat[i] /= denom
  const rowSums = new Array(k).fill(0)
  const colSums = new Array(k).fill(0)
  for (let r = 0; r < k; r++) {
    for (let c = 0; c < k; c++) {
      const v = mat[r * k + c]
      rowSums[r] += v
      colSums[c] += v
    }
  }
  return mat.map((v, idx) => v - rowSums[Math.floor(idx / k)] * colSums[idx % k])
}

/**
 * Lag dynamics, transition residuals, local jumps, and window diversity (220 dims).
 * @param {number[]} seq
 * @returns {number[]}
 */
function positionalDynamicsFeatures(seq) {
  const n = seq.length
  const mu = mean(seq)
  let sq = 0
  for (let i = 0; i < n; i++) {
    const d = seq[i] - mu
    sq += d * d
  }
  const sd = Math.max(Math.sqrt(sq / n), 1)
  const norm = seq.map((v) => (v - mu) / sd)
  /** @type {number[]} */
  const out = []

  for (const lag of POS_LAGS) {
    const len = n - lag
    const diffs = new Array(len)
    let corrSum = 0
    let absSum = 0
    for (let i = 0; i < len; i++) {
      const d = seq[i + lag] - seq[i]
      diffs[i] = d
      corrSum += norm[i + lag] * norm[i]
      absSum += Math.abs(d)
    }
    out.push(
      corrSum / len,
      absSum / len / 355,
      shareOf(len, (i) => diffs[i] > 0),
      shareOf(len, (i) => diffs[i] === 0),
      shareOf(len, (i) => Math.abs(diffs[i]) <= 5),
      shareOf(len, (i) => Math.abs(diffs[i]) <= 20),
    )
  }

  out.push(...transitionResidual(seq.map((v) => Math.min(7, Math.floor(((v - 1) * 8) / 355))), 8))
  out.push(...transitionResidual(seq.map((v) => v % 10), 10))

  const stepDiffs = new Array(n - 1)
  const absNormDiffs = new Array(n - 1)
  for (let i = 0; i < n - 1; i++) {
    stepDiffs[i] = seq[i + 1] - seq[i]
    absNormDiffs[i] = Math.abs(norm[i + 1] - norm[i])
  }
  out.push(
    shareOf(n - 2, (i) => Math.sign(stepDiffs[i + 1]) === Math.sign(stepDiffs[i])),
    shareOf(n - 2, (i) => stepDiffs[i + 1] === stepDiffs[i]),
    shareOf(n - 1, (i) => seq[i] % 10 === seq[i + 1] % 10),
    shareOf(n - 1, (i) => absNormDiffs[i] > 1),
    shareOf(n - 1, (i) => absNormDiffs[i] > 2),
  )

  const bins16 = seq.map((v) => Math.min(15, Math.floor(((v - 1) * 16) / 355)))
  for (const win of [4, 8, 16]) {
    let totalDiv = 0
    const count = n - win + 1
    for (let i = 0; i < count; i++) {
      const seen = new Set()
      for (let j = 0; j < win; j++) seen.add(bins16[i + j])
      totalDiv += seen.size / win
    }
    out.push(totalDiv / count)
  }

  return out
}

/**
 * Full 4-block feature bundle used by both positional scorer and color palette projection.
 * @param {number[]} seq
 * @returns {[number[], number[], number[], number[]]}
 */
function positionalFeatureBlocks(seq) {
  return [
    hellingerVector(computeHistogram(seq)),
    orderedBlockFeatures(seq),
    legendreBasisFeatures(seq),
    positionalDynamicsFeatures(seq),
  ]
}

/**
 * Linear positional model scores.
 * @param {number[]} seq
 * @param {any} positional
 * @returns {number[]}
 */
function positionalScores(seq, positional) {
  const blocks = positionalFeatureBlocks(seq)
  /** @type {number[]} */
  const flat = []
  for (let b = 0; b < blocks.length; b++) {
    const param = positional.params[b]
    const scaled = blocks[b].map((v, idx) => (v - param.mean[idx]) / param.scale[idx])
    const norm = Math.max(Math.sqrt(dot(scaled, scaled)), 1e-12)
    const scaleFactor = Math.sqrt(POS_BLOCK_WEIGHTS[b]) / norm
    for (let i = 0; i < scaled.length; i++) flat.push(scaled[i] * scaleFactor)
  }
  return positional.weights.map(
    (/** @type {ArrayLike<number>} */ row, /** @type {number} */ idx) =>
      dot(row, flat) + positional.bias[idx],
  )
}

/**
 * Frequency feature pair: [355-dim Hellinger histogram, 74-dim ordered blocks].
 * @param {number[]} seq
 * @returns {[number[], number[]]}
 */
function frequencyPair(seq) {
  return [hellingerVector(computeHistogram(seq)), orderedBlockFeatures(seq)]
}

/**
 * Combine frequency pair with standardized block weights (0.75 / 0.25).
 * @param {[number[], number[]]} pair
 * @param {Array<{ mean: ArrayLike<number>; scale: ArrayLike<number> }>} params
 * @returns {number[]}
 */
function combineFreqPair(pair, params) {
  /** @type {number[]} */
  const out = []
  for (let b = 0; b < 2; b++) {
    const p = params[b]
    const std = pair[b].map((v, idx) => (v - p.mean[idx]) / p.scale[idx])
    const norm = Math.max(Math.sqrt(dot(std, std)), 1e-12)
    const w = Math.sqrt(b === 0 ? 0.75 : 0.25) / norm
    for (let i = 0; i < std.length; i++) out.push(std[i] * w)
  }
  return out
}

/**
 * @param {number[]} vec
 * @param {{ feature_mean: ArrayLike<number>; feature_scale: ArrayLike<number> }} stats
 * @returns {number[]}
 */
function standardizeFeature(vec, stats) {
  return vec.map((v, idx) => (v - stats.feature_mean[idx]) / stats.feature_scale[idx])
}

/**
 * Project out nuisance subspace basis.
 * @param {number[]} vec
 * @param {ArrayLike<number>[]} basis
 * @returns {number[]}
 */
function removeNuisance(vec, basis) {
  const coeffs = basis.map((b) => dot(vec, b))
  return vec.map((v, idx) => {
    let sub = 0
    for (let k = 0; k < basis.length; k++) sub += coeffs[k] * basis[k][idx]
    return v - sub
  })
}

/** @type {WeakMap<object, Float64Array>} */
const refNormCache = new WeakMap()

/**
 * Mean of 7 smallest squared Euclidean distances to a model's reference vectors.
 * @param {number[]} vec
 * @param {ArrayLike<number>[]} refs
 * @returns {number}
 */
function knnDistance7(vec, refs) {
  let norms = refNormCache.get(refs)
  if (!norms) {
    norms = new Float64Array(refs.length)
    for (let i = 0; i < refs.length; i++) norms[i] = dot(refs[i], refs[i])
    refNormCache.set(refs, norms)
  }
  const vecNorm = dot(vec, vec)
  const dists = new Array(refs.length)
  for (let i = 0; i < refs.length; i++) {
    const d = vecNorm + norms[i] - 2 * dot(vec, refs[i])
    dists[i] = d > 0 ? d : 0
  }
  dists.sort((a, b) => a - b)
  const k = Math.min(7, dists.length)
  let sum = 0
  for (let i = 0; i < k; i++) sum += dists[i]
  return sum / k
}

/**
 * Bank nuisance-projected centroid score.
 * @param {[number[], number[]]} pair
 * @param {any} bank
 * @returns {number[]}
 */
function bankScore(pair, bank) {
  const h = bank.hellinger
  const ob = bank.ordered_blocks
  const hClean = l2Normalize(removeNuisance(standardizeFeature(pair[0], h), h.nuisance_basis))
  const hScores = h.centroids.map((/** @type {ArrayLike<number>} */ c) => dot(hClean, c))

  const obStd = standardizeFeature(pair[1], ob)
  const obUnit = l2Normalize(obStd)
  const obClean = l2Normalize(removeNuisance(obStd, ob.nuisance_basis))

  const envMax = ob.centroids.map((/** @type {any} */ _, /** @type {number} */ idx) => {
    let best = -Infinity
    for (let e = 0; e < ob.environment_centroids.length; e++) {
      const s = dot(obUnit, ob.environment_centroids[e][idx])
      if (s > best) best = s
    }
    return best
  })
  const cleanScores = ob.centroids.map((/** @type {ArrayLike<number>} */ c) => dot(obClean, c))
  const zEnv = zScore(envMax)
  const zClean = zScore(cleanScores)
  const zOb = zScore(zEnv.map((v, i) => 0.5 * v + 0.5 * zClean[i]))
  const zH = zScore(hScores)
  return zH.map((v, i) => 0.5 * v + 0.5 * zOb[i])
}

/**
 * Pure-JS base ranking matching shared-detector-Dtos-IC8.js `baseRanking` (`j`).
 * @param {number[][]} sequences
 * @param {any} ranker
 * @returns {number[]}
 */
function baseRanking(sequences, ranker) {
  const pairs = sequences.map(frequencyPair)
  const fullVecs = pairs.map((pair) => combineFreqPair(pair, ranker.full_params))

  const ldaPart = zScore(
    columnMeans(
      sequences.map((seq) => {
        const headVec = combineFreqPair(frequencyPair(seq.slice(0, 128)), ranker.head_params)
        return zScore(
          ranker.lda_weights.map(
            (/** @type {ArrayLike<number>} */ w, /** @type {number} */ idx) =>
              dot(w, headVec) + ranker.lda_bias[idx],
          ),
        )
      }),
    ),
  )

  const knnPart = zScore(
    ranker.references.map((/** @type {ArrayLike<number>[]} */ modelRefs) =>
      median(fullVecs.map((vec) => -knnDistance7(vec, modelRefs))),
    ),
  )

  const bankPart = zScore(columnMeans(pairs.map((pair) => bankScore(pair, ranker.bank))))

  const freqCombined = zScore(
    ldaPart.map((v, idx) => 0.5 * v + 0.25 * knnPart[idx] + 0.25 * bankPart[idx]),
  )

  const posCombined = zScore(
    columnMeans(sequences.map((seq) => zScore(positionalScores(seq, ranker.positional)))),
  )

  const blended = freqCombined.map(
    (v, idx) => ranker.blend.frequency * v + ranker.blend.positional * posCombined[idx],
  )
  if (!blended.every(Number.isFinite)) {
    throw new Error('The ranking produced a non-finite score.')
  }
  return blended
}

/**
 * Chunked async version of baseRanking() that yields between stages and every 12 models in knnPart
 * so cold refNormCache initialization never hits QuickJS WASM's 2000ms single-turn watchdog.
 * @param {number[][]} sequences
 * @param {any} ranker
 * @param {() => Promise<void>} [yieldFn]
 */
async function baseRankingAsync(sequences, ranker, yieldFn = yieldToHost) {
  const pairs = sequences.map(frequencyPair)
  const fullVecs = pairs.map((pair) => combineFreqPair(pair, ranker.full_params))

  const ldaPart = zScore(
    columnMeans(
      sequences.map((seq) => {
        const headVec = combineFreqPair(frequencyPair(seq.slice(0, 128)), ranker.head_params)
        return zScore(
          ranker.lda_weights.map(
            (/** @type {ArrayLike<number>} */ w, /** @type {number} */ idx) =>
              dot(w, headVec) + ranker.lda_bias[idx],
          ),
        )
      }),
    ),
  )
  await yieldFn()

  const refs = ranker.references
  const rawKnn = new Array(refs.length)
  for (let i = 0; i < refs.length; i++) {
    rawKnn[i] = median(fullVecs.map((vec) => -knnDistance7(vec, refs[i])))
    if ((i + 1) % 12 === 0 && i + 1 < refs.length) {
      await yieldFn()
    }
  }
  const knnPart = zScore(rawKnn)
  await yieldFn()

  const bankPart = zScore(columnMeans(pairs.map((pair) => bankScore(pair, ranker.bank))))
  const freqCombined = zScore(
    ldaPart.map((v, idx) => 0.5 * v + 0.25 * knnPart[idx] + 0.25 * bankPart[idx]),
  )
  await yieldFn()

  const posCombined = zScore(
    columnMeans(sequences.map((seq) => zScore(positionalScores(seq, ranker.positional)))),
  )
  const blended = freqCombined.map(
    (v, idx) => ranker.blend.frequency * v + ranker.blend.positional * posCombined[idx],
  )
  if (!blended.every(Number.isFinite)) {
    throw new Error('The ranking produced a non-finite score.')
  }
  return blended
}

/**
 * Calibrate baseRanking scores into closed-set probabilities via `calibration.tau`.
 * Matches `calibrateRanking` when running without WASM shortlist rerank.
 * @param {number[]} scores
 * @param {any} detector
 * @returns {number[] | null}
 */
function calibrateBaseRanking(scores, detector) {
  const cal = detector.calibration
  const binding = cal?.binding
  const tau = cal?.tau
  if (
    typeof tau !== 'number' ||
    !cal ||
    !binding ||
    cal.schema !== 'shared-confidence-v2' ||
    cal.method !== 'ranking-temperature' ||
    !Number.isFinite(tau) ||
    tau < 0.001 ||
    tau > 1000 ||
    binding.base_sha256 !== detector.base_sha256 ||
    binding.reference_sha256 !== detector.source_reference_sha256 ||
    binding.model_ids.length !== scores.length ||
    scores.length !== detector.model_ids.length ||
    !scores.every(Number.isFinite) ||
    !binding.model_ids.every((/** @type {string} */ id, /** @type {number} */ idx) => id === detector.model_ids[idx])
  ) {
    return null
  }
  const scaled = scores.map((s) => tau * s)
  const maxVal = Math.max(...scaled)
  const exps = scaled.map((s) => Math.exp(s - maxVal))
  const total = exps.reduce((acc, v) => acc + v, 0)
  return exps.map((v) => v / total)
}

/**
 * @param {number[]} seq
 * @returns {number}
 */
function nearbyPairShare(seq) {
  let near = 0
  let total = 0
  for (let lag = 1; lag <= 3; lag++) {
    for (let i = lag; i < seq.length; i++) {
      if (Math.abs(seq[i] - seq[i - lag]) <= 20) near++
      total++
    }
  }
  return total > 0 ? near / total : 1
}

/**
 * Sequence shape gate verifying outputs look like genuine LLM samples rather than sorted/synthetic data.
 * @param {number[][]} sequences
 */
function sequenceShape(sequences) {
  const perSeq = sequences.map((seq) => {
    const mu = mean(seq)
    let variance = 0
    for (let i = 0; i < seq.length; i++) {
      const d = seq[i] - mu
      variance += d * d
    }
    variance /= seq.length
    let cov = 0
    let smallSteps = 0
    const steps = seq.length - 1
    for (let i = 0; i < steps; i++) {
      cov += (seq[i + 1] - mu) * (seq[i] - mu)
      if (Math.abs(seq[i + 1] - seq[i]) <= 20) smallSteps++
    }
    return {
      autocorrelation: variance > 0 ? cov / steps / variance : 1,
      small_step_share: steps > 0 ? smallSteps / steps : 1,
    }
  })
  const autocorrelation = median(perSeq.map((s) => s.autocorrelation))
  const smallStepShare = median(perSeq.map((s) => s.small_step_share))
  const nearbyShare = median(sequences.map(nearbyPairShare))
  const modelLike =
    autocorrelation <= SEQ_THRESHOLDS.autocorrelation ||
    smallStepShare <= SEQ_THRESHOLDS.small_step_share ||
    nearbyShare <= SEQ_THRESHOLDS.nearby_pair_share
  return {
    autocorrelation,
    small_step_share: smallStepShare,
    nearby_pair_share: nearbyShare,
    model_like: modelLike,
  }
}

/**
 * Parse shared_detector.bin header and compute the minimal float offset needed outside `rerank`.
 * @param {Uint8Array} bytes
 */
function scanMinFloatOffset(rawMeta, totalFloats) {
  let minNeeded = totalFloats
  /** @param {any} node */
  function scanMin(node) {
    if (!node || typeof node !== 'object') return
    if (typeof node.$f32 === 'number' && typeof node.n === 'number') {
      if (node.$f32 < minNeeded) minNeeded = node.$f32
      return
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) scanMin(node[i])
    } else {
      for (const k of Object.keys(node)) scanMin(node[k])
    }
  }
  scanMin(rawMeta)
  if (minNeeded >= totalFloats) minNeeded = 0
  return minNeeded
}

function parseDetectorHeader(bytes) {
  if (bytes.length < 16) throw new Error('Invalid detector binary: too short.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerLen = view.getUint32(0, true)
  const dataOffset = Math.ceil((4 + headerLen) / 4) * 4
  if (dataOffset > bytes.length || (bytes.length - dataOffset) % 4 !== 0) {
    throw new Error('Invalid detector binary: corrupted header length.')
  }
  const totalFloats = (bytes.length - dataOffset) / 4
  const headerText = decodeUtf8(bytes.subarray(4, 4 + headerLen))
  const rawMeta = JSON.parse(headerText)
  delete rawMeta.rerank
  const compactHeader = JSON.stringify(rawMeta)
  const minNeeded = scanMinFloatOffset(rawMeta, totalFloats)
  return { dataOffset, totalFloats, minNeeded, compactHeader, rawMeta }
}

async function parseDetectorHeaderAsync(bytes, yieldFn = yieldToHost) {
  if (bytes.length < 16) throw new Error('Invalid detector binary: too short.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerLen = view.getUint32(0, true)
  const dataOffset = Math.ceil((4 + headerLen) / 4) * 4
  if (dataOffset > bytes.length || (bytes.length - dataOffset) % 4 !== 0) {
    throw new Error('Invalid detector binary: corrupted header length.')
  }
  const totalFloats = (bytes.length - dataOffset) / 4
  const headerText = await decodeUtf8Async(bytes.subarray(4, 4 + headerLen), yieldFn)
  await yieldFn()
  const rawMeta = JSON.parse(headerText)
  delete rawMeta.rerank
  await yieldFn()
  const minNeeded = scanMinFloatOffset(rawMeta, totalFloats)
  const compactHeader = JSON.stringify(rawMeta)
  await yieldFn()
  return { dataOffset, totalFloats, minNeeded, compactHeader, rawMeta }
}

function decodeDetectorBinary(bytes) {
  const { dataOffset, totalFloats, minNeeded, compactHeader } = parseDetectorHeader(bytes)
  const keptFloats = totalFloats - minNeeded
  const rankerFloatBytes = new Uint8Array(keptFloats * 4)
  const p0 = dataOffset + minNeeded
  const p1 = dataOffset + totalFloats + minNeeded
  const p2 = dataOffset + totalFloats * 2 + minNeeded
  const p3 = dataOffset + totalFloats * 3 + minNeeded
  for (let i = 0; i < keptFloats; i++) {
    const dst = i * 4
    rankerFloatBytes[dst] = bytes[p0 + i]
    rankerFloatBytes[dst + 1] = bytes[p1 + i]
    rankerFloatBytes[dst + 2] = bytes[p2 + i]
    rankerFloatBytes[dst + 3] = bytes[p3 + i]
  }

  const detector = hydrateDetectorFromCompact(compactHeader, rankerFloatBytes, minNeeded)
  return { detector, compactHeader, rankerFloatBytes, floatOffset: minNeeded }
}

/**
 * Chunked async version of decodeDetectorBinary(). Yields to the Kettu host every
 * 65,536 floats (256 KB) so QuickJS WASM never hits the 2000ms single-turn watchdog
 * on slower or ARM64 devices.
 * @param {Uint8Array} bytes
 * @param {{ onProgress?: (done: number, total: number) => void; yieldFn?: () => Promise<void>; chunkFloats?: number }} [opts]
 */
async function decodeDetectorBinaryAsync(bytes, opts = {}) {
  const yieldFn = opts.yieldFn ?? yieldToHost
  const chunkFloats = Math.max(1024, Number(opts.chunkFloats ?? ASYNC_DETECTOR_FLOAT_CHUNK))
  const { dataOffset, totalFloats, minNeeded, compactHeader, rawMeta } = await parseDetectorHeaderAsync(bytes, yieldFn)

  const keptFloats = totalFloats - minNeeded
  const rankerFloatBytes = new Uint8Array(keptFloats * 4)
  const p0 = dataOffset + minNeeded
  const p1 = dataOffset + totalFloats + minNeeded
  const p2 = dataOffset + totalFloats * 2 + minNeeded
  const p3 = dataOffset + totalFloats * 3 + minNeeded

  for (let start = 0; start < keptFloats; start += chunkFloats) {
    const end = Math.min(keptFloats, start + chunkFloats)
    for (let i = start; i < end; i++) {
      const dst = i * 4
      rankerFloatBytes[dst] = bytes[p0 + i]
      rankerFloatBytes[dst + 1] = bytes[p1 + i]
      rankerFloatBytes[dst + 2] = bytes[p2 + i]
      rankerFloatBytes[dst + 3] = bytes[p3 + i]
    }
    if (opts.onProgress) opts.onProgress(end, keptFloats)
    if (end < keptFloats) await yieldFn()
  }

  const detector = await hydrateDetectorFromCompactAsync(rawMeta, rankerFloatBytes, minNeeded, {
    yieldFn,
    chunkFloats,
  })
  return { detector, compactHeader, rankerFloatBytes, floatOffset: minNeeded }
}

/**
 * Hydrate detector JSON metadata by binding $f32 references to Float32Array subarrays.
 * @param {string} headerText
 * @param {Float32Array} floats
 * @param {number} floatOffset
 */
function bindDetectorFloatSlices(headerOrObj, floats, floatOffset) {
  const parsed = typeof headerOrObj === 'string' ? JSON.parse(headerOrObj) : headerOrObj
  delete parsed.rerank

  /** @param {any} node @returns {any} */
  function hydrate(node) {
    if (!node || typeof node !== 'object') return node
    if (typeof node.$f32 === 'number' && typeof node.n === 'number') {
      const start = node.$f32 - floatOffset
      if (start < 0 || start + node.n > floats.length) {
        throw new Error(`Float slice out of range: ${node.$f32}..${node.$f32 + node.n}`)
      }
      return floats.subarray(start, start + node.n)
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) node[i] = hydrate(node[i])
      return node
    }
    for (const k of Object.keys(node)) {
      node[k] = hydrate(node[k])
    }
    return node
  }

  const detector = hydrate(parsed)
  if (detector.schema !== 'shared-detector-v2' || !Array.isArray(detector.model_ids)) {
    throw new Error(`Unsupported detector schema: ${String(detector.schema)}`)
  }
  return detector
}

function hydrateDetectorFromCompact(headerText, rankerFloatBytes, floatOffset) {
  const floatCount = rankerFloatBytes.byteLength / 4
  /** @type {Float32Array} */
  let floats
  if (IS_LITTLE_ENDIAN && rankerFloatBytes.byteOffset % 4 === 0) {
    // O(1) zero-copy Float32Array view on little-endian platforms (x86_64, ARM64, QuickJS WASM)
    floats = new Float32Array(rankerFloatBytes.buffer, rankerFloatBytes.byteOffset, floatCount)
  } else {
    const dv = new DataView(
      rankerFloatBytes.buffer,
      rankerFloatBytes.byteOffset,
      rankerFloatBytes.byteLength,
    )
    floats = new Float32Array(floatCount)
    for (let i = 0; i < floatCount; i++) {
      floats[i] = dv.getFloat32(i * 4, true)
    }
  }
  return bindDetectorFloatSlices(headerText, floats, floatOffset)
}

/**
 * Chunked async version of hydrateDetectorFromCompact(). Uses O(1) zero-copy Float32Array
 * view on little-endian aligned buffers, and yields per chunk on big-endian/unaligned buffers.
 * @param {string} headerText
 * @param {Uint8Array} rankerFloatBytes
 * @param {number} floatOffset
 * @param {{ yieldFn?: () => Promise<void>; chunkFloats?: number }} [opts]
 */
async function hydrateDetectorFromCompactAsync(headerText, rankerFloatBytes, floatOffset, opts = {}) {
  const floatCount = rankerFloatBytes.byteLength / 4
  /** @type {Float32Array} */
  let floats
  if (IS_LITTLE_ENDIAN && rankerFloatBytes.byteOffset % 4 === 0) {
    floats = new Float32Array(rankerFloatBytes.buffer, rankerFloatBytes.byteOffset, floatCount)
  } else {
    const yieldFn = opts.yieldFn ?? yieldToHost
    const chunkFloats = Math.max(1024, Number(opts.chunkFloats ?? ASYNC_DETECTOR_FLOAT_CHUNK))
    const dv = new DataView(
      rankerFloatBytes.buffer,
      rankerFloatBytes.byteOffset,
      rankerFloatBytes.byteLength,
    )
    floats = new Float32Array(floatCount)
    for (let start = 0; start < floatCount; start += chunkFloats) {
      const end = Math.min(floatCount, start + chunkFloats)
      for (let i = start; i < end; i++) {
        floats[i] = dv.getFloat32(i * 4, true)
      }
      if (end < floatCount) await yieldFn()
    }
  }
  return bindDetectorFloatSlices(headerText, floats, floatOffset)
}

/**
 * Derive a readable model label & family fallback when /api/models metadata is absent.
 * @param {string} id
 */
function fallbackModelMeta(id) {
  const familyKey = id.split('-')[0] || 'other'
  const familyNames = {
    claude: 'Claude',
    gpt: 'GPT',
    gemini: 'Gemini',
    deepseek: 'DeepSeek',
    kimi: 'Kimi',
    glm: 'GLM',
    qwen: 'Qwen',
    qwen3: 'Qwen',
    qwen4: 'Qwen',
    grok: 'Grok',
    minimax: 'MiniMax',
    mistral: 'Mistral',
    seed: 'Seed',
    mimo: 'MiMo',
    step: 'Step',
    muse: 'Muse',
    hy4: 'Hunyuan',
    swe: 'SWE',
    ergo: 'Ergo',
  }
  const familyName =
    /** @type {Record<string, string>} */ (familyNames)[familyKey.toLowerCase()] ??
    familyKey.charAt(0).toUpperCase() + familyKey.slice(1)
  return { display_name: id, label: id, family: familyKey.toLowerCase(), family_name: familyName }
}

/**
 * Score 1..3 probe responses locally against the loaded detector.
 * @param {Array<{ text: string; expected_count: number }>} samples
 * @param {any} detector
 * @param {Record<string, { id: string; name?: string; label?: string; family?: string }>} modelsMap
 * @param {{ allowPartial?: boolean }} [opts]
 */
function analyzeOutputs(samples, detector, modelsMap = {}, opts = { allowPartial: true }) {
  const parsedList = samples.map((s) => extractNumbers(s.text))
  const diagnostics = samples.map((sample, idx) => {
    const minimum = Math.max(80, Math.ceil((sample.expected_count || 0) * 0.55))
    const rawNums = Array.from(String(sample.text ?? '').matchAll(/-?\d+/g), (m) => Number(m[0]))
    const outOfRange = rawNums.filter((n) => n < 1 || n > 355).length
    return {
      index: idx,
      expected_count: sample.expected_count,
      parsed_numbers: parsedList[idx].length,
      minimum_numbers: minimum,
      accepted: parsedList[idx].length >= minimum,
      raw_out_of_range_count: outOfRange,
    }
  })

  const usedCount = diagnostics.filter((d) => d.accepted).length
  const cappedAll = parsedList.map((nums, idx) => capNumbers(nums, samples[idx].expected_count))
  const acceptedSeqs = cappedAll.filter((_, idx) => diagnostics[idx].accepted)
  const seqShape = usedCount > 0 ? sequenceShape(acceptedSeqs) : null

  /** @param {number[]} scores @param {number[] | null} probs */
  const buildCandidates = (scores, probs) => {
    const order = detector.model_ids
      .map((/** @type {string} */ _, /** @type {number} */ idx) => idx)
      .sort((/** @type {number} */ a, /** @type {number} */ b) => scores[b] - scores[a])
    return order.map((/** @type {number} */ idx) => {
      const id = detector.model_ids[idx]
      const info = modelsMap[id]
      const fb = fallbackModelMeta(id)
      return {
        model: id,
        display_name: info?.name ?? fb.display_name,
        label: info?.label ?? info?.name ?? fb.label,
        family: info?.family ?? fb.family_name,
        score: scores[idx],
        probability: probs ? probs[idx] : null,
      }
    })
  }

  const base = {
    used_outputs: usedCount,
    diagnostics,
    sequence: seqShape,
    method: 'shared-detector-v2-base',
    detector_built_at: detector.bank_built_at ?? null,
    base_sha256: detector.base_sha256 ?? null,
  }

  if (usedCount === 0) {
    return {
      ...base,
      decision: 'unscorable',
      prediction: '',
      prediction_label: '',
      probability: null,
      probability_status: 'unavailable',
      candidates: [],
      scored_sequences: [],
    }
  }

  if (seqShape && !seqShape.model_like) {
    return {
      ...base,
      decision: 'not_model',
      prediction: '',
      prediction_label: '',
      probability: null,
      probability_status: 'unavailable',
      candidates: [],
      scored_sequences: acceptedSeqs,
    }
  }

  if (opts.allowPartial && usedCount > 0 && usedCount < 3) {
    const scores = baseRanking(acceptedSeqs, detector.ranker)
    const candidates = buildCandidates(scores, null)
    return {
      ...base,
      decision: 'partial',
      prediction: candidates[0]?.model ?? '',
      prediction_label: candidates[0]?.label ?? '',
      probability: null,
      probability_status: 'partial',
      candidates,
      scored_sequences: acceptedSeqs,
    }
  }

  if (samples.length !== 3 || usedCount !== 3) {
    return {
      ...base,
      decision: 'unscorable',
      prediction: '',
      prediction_label: '',
      probability: null,
      probability_status: 'unavailable',
      candidates: [],
      scored_sequences: acceptedSeqs,
    }
  }

  const scores = baseRanking(cappedAll, detector.ranker)
  const probs = calibrateBaseRanking(scores, detector)
  const candidates = buildCandidates(scores, probs)
  return {
    ...base,
    decision: probs ? 'calibrated' : 'uncalibrated',
    prediction: candidates[0]?.model ?? '',
    prediction_label: candidates[0]?.label ?? '',
    probability: candidates[0]?.probability ?? null,
    probability_status: probs ? 'reference_calibrated' : 'unavailable',
    candidates,
    scored_sequences: cappedAll,
  }
}

/**
 * Async version of analyzeOutputs() that uses baseRankingAsync() to yield periodically
 * during large reference-bank scoring on slower/ARM64 QuickJS engines.
 * @param {Array<{ text: string; expected_count: number }>} samples
 * @param {any} detector
 * @param {Record<string, any>} [modelsMap]
 * @param {{ allowPartial?: boolean }} [opts]
 * @param {() => Promise<void>} [yieldFn]
 */
async function analyzeOutputsAsync(samples, detector, modelsMap = {}, opts = { allowPartial: true }, yieldFn = yieldToHost) {
  const parsedList = samples.map((s) => extractNumbers(s.text))
  const diagnostics = samples.map((sample, idx) => {
    const minimum = Math.max(80, Math.ceil((sample.expected_count || 0) * 0.55))
    const rawNums = Array.from(String(sample.text ?? '').matchAll(/-?\d+/g), (m) => Number(m[0]))
    const outOfRange = rawNums.filter((n) => n < 1 || n > 355).length
    return {
      index: idx,
      expected_count: sample.expected_count,
      parsed_numbers: parsedList[idx].length,
      minimum_numbers: minimum,
      accepted: parsedList[idx].length >= minimum,
      raw_out_of_range_count: outOfRange,
    }
  })

  const usedCount = diagnostics.filter((d) => d.accepted).length
  const cappedAll = parsedList.map((nums, idx) => capNumbers(nums, samples[idx].expected_count))
  const acceptedSeqs = cappedAll.filter((_, idx) => diagnostics[idx].accepted)
  const seqShape = usedCount > 0 ? sequenceShape(acceptedSeqs) : null

  /** @param {number[]} scores @param {number[] | null} probs */
  const buildCandidates = (scores, probs) => {
    const order = detector.model_ids
      .map((/** @type {string} */ _, /** @type {number} */ idx) => idx)
      .sort((/** @type {number} */ a, /** @type {number} */ b) => scores[b] - scores[a])
    return order.map((/** @type {number} */ idx) => {
      const id = detector.model_ids[idx]
      const info = modelsMap[id]
      const fb = fallbackModelMeta(id)
      return {
        model: id,
        display_name: info?.name ?? fb.display_name,
        label: info?.label ?? info?.name ?? fb.label,
        family: info?.family ?? fb.family_name,
        score: scores[idx],
        probability: probs ? probs[idx] : null,
      }
    })
  }

  const base = {
    used_outputs: usedCount,
    diagnostics,
    sequence: seqShape,
    method: 'shared-detector-v2-base',
    detector_built_at: detector.bank_built_at ?? null,
    base_sha256: detector.base_sha256 ?? null,
  }

  if (usedCount === 0) {
    return {
      ...base,
      decision: 'unscorable',
      prediction: '',
      prediction_label: '',
      probability: null,
      probability_status: 'unavailable',
      candidates: [],
      scored_sequences: [],
    }
  }

  if (seqShape && !seqShape.model_like) {
    return {
      ...base,
      decision: 'not_model',
      prediction: '',
      prediction_label: '',
      probability: null,
      probability_status: 'unavailable',
      candidates: [],
      scored_sequences: acceptedSeqs,
    }
  }

  if (opts.allowPartial && usedCount > 0 && usedCount < 3) {
    const scores = await baseRankingAsync(acceptedSeqs, detector.ranker, yieldFn)
    const candidates = buildCandidates(scores, null)
    return {
      ...base,
      decision: 'partial',
      prediction: candidates[0]?.model ?? '',
      prediction_label: candidates[0]?.label ?? '',
      probability: null,
      probability_status: 'partial',
      candidates,
      scored_sequences: acceptedSeqs,
    }
  }

  if (samples.length !== 3 || usedCount !== 3) {
    return {
      ...base,
      decision: 'unscorable',
      prediction: '',
      prediction_label: '',
      probability: null,
      probability_status: 'unavailable',
      candidates: [],
      scored_sequences: acceptedSeqs,
    }
  }

  const scores = await baseRankingAsync(cappedAll, detector.ranker, yieldFn)
  const probs = calibrateBaseRanking(scores, detector)
  const candidates = buildCandidates(scores, probs)
  return {
    ...base,
    decision: probs ? 'calibrated' : 'uncalibrated',
    prediction: candidates[0]?.model ?? '',
    prediction_label: candidates[0]?.label ?? '',
    probability: candidates[0]?.probability ?? null,
    probability_status: probs ? 'reference_calibrated' : 'unavailable',
    candidates,
    scored_sequences: cappedAll,
  }
}

// ============================================================================
// 4. Official 12x12 OKLCH Fingerprint Color Matrix Generator
// ============================================================================

const MATRIX_CELLS = 144
const DARK_COUNT = 23
const LIGHT_COUNT = 21

/**
 * @param {number} l
 * @param {number} c
 * @param {number} hDeg
 * @returns {[number, number, number]}
 */
function oklchToLinearRgb(l, c, hDeg) {
  const a = c * Math.cos((hDeg * Math.PI) / 180)
  const b = c * Math.sin((hDeg * Math.PI) / 180)
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ]
}

/** @param {[number, number, number]} rgb */
function inGamut(rgb) {
  return (
    rgb[0] >= -1e-4 &&
    rgb[0] <= 1.0001 &&
    rgb[1] >= -1e-4 &&
    rgb[1] <= 1.0001 &&
    rgb[2] >= -1e-4 &&
    rgb[2] <= 1.0001
  )
}

/**
 * @param {number} l
 * @param {number} c
 * @param {number} hDeg
 * @returns {string}
 */
function oklchToHex(l, c, hDeg) {
  let chroma = c
  if (!inGamut(oklchToLinearRgb(l, chroma, hDeg))) {
    let lo = 0
    let hi = chroma
    for (let step = 0; step < 16; step++) {
      const mid = (lo + hi) / 2
      if (inGamut(oklchToLinearRgb(l, mid, hDeg))) lo = mid
      else hi = mid
    }
    chroma = lo
  }
  const rgb = oklchToLinearRgb(l, chroma, hDeg)
  return (
    '#' +
    rgb
      .map((ch) => {
        const clamped = Math.min(1, Math.max(0, ch))
        const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
        return Math.round(srgb * 255)
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  )
}

/** @param {number} deg */
function wrapHue(deg) {
  return ((deg % 360) + 360) % 360
}

/**
 * @param {number} hue
 * @param {number} target
 * @param {number} maxShift
 */
function nudgeHue(hue, target, maxShift) {
  const diff = wrapHue(target - hue + 180) - 180
  return hue + Math.sign(diff) * Math.min(Math.abs(diff), maxShift)
}

/** @param {number} hue */
function yellowBoost(hue) {
  const d = (wrapHue(hue - 75 + 180) - 180) / 50
  return Math.exp(-(d * d))
}

/**
 * @param {number} x
 * @param {number} y
 */
function mappedHue(x, y) {
  const h = (wrapHue((Math.atan2(y, x) * 180) / Math.PI) / 360) * 320
  return h < 100 ? h : h + 40
}

/**
 * @param {number} hue
 * @param {number} chroma
 * @param {number} tone
 */
function toneColor(hue, chroma, tone) {
  if (tone === 0) {
    const h = hue > 15 && hue < 100 ? wrapHue(hue - 35) : nudgeHue(hue, 265, 15)
    return oklchToHex(0.4, Math.min(chroma, 0.13), h)
  }
  if (tone === 1) {
    return oklchToHex(0.68 + 0.1 * yellowBoost(hue), chroma, hue)
  }
  return oklchToHex(0.89, chroma * 0.45, nudgeHue(hue, 90, 10))
}

/**
 * Compute the 144 hex colors for the official 12x12 fingerprint color matrix.
 * Matches workspace.js `tt` + `lt`.
 * @param {number[][]} sequences
 * @param {any} palette
 * @returns {string[] | null}
 */
function computeFingerprintColors(sequences, palette) {
  if (!palette || !Array.isArray(sequences) || sequences.length === 0) return null
  const embedded = sequences.map((seq) => {
    const blocks = positionalFeatureBlocks(seq)
    /** @type {number[]} */
    const flat = []
    for (let b = 0; b < blocks.length; b++) {
      const cfg = palette.blocks[b]
      const std = blocks[b].map((v, idx) => (v - cfg.mean[idx]) / cfg.scale[idx])
      const norm = Math.max(Math.sqrt(dot(std, std)), 1e-12)
      const factor = Math.sqrt(cfg.weight) / norm
      for (let i = 0; i < std.length; i++) flat.push(std[i] * factor)
    }
    return flat
  })

  const centered = palette.center.map((/** @type {number} */ c, /** @type {number} */ idx) => {
    let sum = 0
    for (let i = 0; i < embedded.length; i++) sum += embedded[i][idx]
    return sum / embedded.length - c
  })

  const coords = palette.projection.map(
    (/** @type {number[]} */ row, /** @type {number} */ idx) =>
      (dot(row, centered) - palette.offset[idx]) * palette.gain[idx],
  )

  const inks = Array.from({ length: 6 }, (_, idx) => {
    const x = coords[idx * 3]
    const y = coords[idx * 3 + 1]
    const z = coords[idx * 3 + 2]
    return {
      hue: mappedHue(x, y),
      chroma: 0.05 + 0.17 * Math.tanh(Math.hypot(x, y)),
      weight: 1.4 * (0.9 * Math.tanh(z / 1.2) + 0.6 - (1.2 * idx) / 5),
    }
  })

  const rawTone = Array.from({ length: MATRIX_CELLS }, (_, cell) => {
    let sum = 0
    for (let b = 0; b < palette.tone_basis.length; b++) {
      sum += coords[18 + b] * palette.tone_basis[b][cell]
    }
    return sum
  })
  let toneSq = 0
  for (let i = 0; i < MATRIX_CELLS; i++) toneSq += rawTone[i] * rawTone[i]
  const toneRms = Math.max(Math.sqrt(toneSq / MATRIX_CELLS), 1e-9)

  const tones = new Array(MATRIX_CELLS)
  Array.from({ length: MATRIX_CELLS }, (_, i) => i)
    .sort(
      (a, b) =>
        (0.6 * rawTone[a]) / toneRms +
        0.8 * palette.tone_field[a] -
        ((0.6 * rawTone[b]) / toneRms + 0.8 * palette.tone_field[b]),
    )
    .forEach((cell, rank) => {
      tones[cell] = rank < DARK_COUNT ? 0 : rank < MATRIX_CELLS - LIGHT_COUNT ? 1 : 2
    })

  return tones.map((tone, cell) => {
    let bestInk = 0
    for (let i = 1; i < 6; i++) {
      if (inks[i].weight + palette.ink_fields[i][cell] > inks[bestInk].weight + palette.ink_fields[bestInk][cell]) {
        bestInk = i
      }
    }
    return toneColor(inks[bestInk].hue, inks[bestInk].chroma, tone)
  })
}

// ============================================================================
// 5. Runtime State, Persistent Storage & Official Reference Library Sync
// ============================================================================

/** @type {any} */
let loadedDetector = null
/** @type {any} */
let loadedPalette = null
/** @type {Record<string, { id: string; name?: string; label?: string; family?: string; replies?: number; updated?: string }>} */
let loadedModelsMap = {}
/** @type {{ builtAt: string | null; syncedAt: number | null; modelCount: number; baseSha256: string | null; cachedOnDisk: boolean } | null} */
let libraryMeta = null
/** @type {Promise<any> | null} */
let libraryLoadPromise = null
/** @type {any[] | null} */
let historyCache = null
/** @type {{ providers: any[]; hosts: any[]; agentsByHost: Record<string, any[]>; agents: any[] } | null} */
let targetsCache = null
/** @type {Array<{ id: string; pattern: string; targetModel: string }> | null} */
let rulesCache = null
/** @type {Promise<any[]> | null} */
let historyLoading = null

/** @type {{ mode: 'provider' | 'agent'; agent?: string; model?: string; effort?: string; provider?: string; autostart?: boolean; recordId?: string } | null} */
let pendingPrefill = null

/** @type {{ runId: string; channel: 'provider' | 'agent'; hostId: string; targetLabel: string; declaredModel: string; startedAt: number; cancelled: boolean; channels: Array<{ index: number; state: string; numbers: number; expected: number; error: string | null; sessionId?: string }>; sessionIds: Set<string>; finish: () => void } | null} */
let activeRun = null

/** @type {Map<string, { channelIndex: number; text: string; expected: number; runId: string; lastNotify: number }>} */
const activeModelStreams = new Map()

/** @type {Map<string, { runId: string; channelIndex: number; expected: number; text: string; phase: 'init' | 'probe'; resolve: (val: { outcome: string }) => void; lastNotify: number }>} */
const activeAgentSessions = new Map()

/**
 * Active headless CLI processes (0-session local Agent probes) mapped by process id.
 * @type {Map<string, { runId: string; channelIdx: number; stdout: string; stderr: string; done: boolean; resolve: (v: { exitCode: number | null; signal: string | null; stdout: string; stderr: string; cancelled?: boolean }) => void }>}
 */
const activeProcesses = new Map()

/**
 * Early process events buffered if process.output/process.exit arrives before activeProcesses registration.
 * @type {Map<string, { stdout: string; stderr: string; exited?: { exitCode: number | null; signal: string | null } }>}
 */
const earlyProcessEvents = new Map()

/** @type {{ platform: string; home: string } | null} */
let cachedHostEnv = null

/** @type {Map<string, { ts: number; caps: any }>} */
const cliCapsCache = new Map()
const CLI_CAPS_TTL_MS = 5 * 60 * 1000

const HEADLESS_CLI_FAMILIES = new Set(['antigravity', 'codex', 'pi', 'claude'])

/**
 * Whether a local Agent ID is eligible for 0-session headless CLI probing via process.start.
 * Known harnesses are always eligible; other local harnesses are auto-probed via --help.
 * @param {string} agentId
 */
function canUseHeadlessCli(agentId) {
  const base = String(agentId ?? '').split('~')[0].trim().toLowerCase()
  return Boolean(base && /^[a-z0-9][a-z0-9._-]*$/.test(base))
}

/**
 * Extract all --long-flag tokens (lowercased) from CLI --help output.
 * @param {string} text
 * @returns {Set<string>}
 */
function parseCliHelpFlags(text) {
  const flags = new Set()
  const matches = String(text ?? '').match(/--[a-z0-9][a-z0-9-]*/gi) || []
  for (const m of matches) flags.add(m.toLowerCase())
  return flags
}

/**
 * Parse `pi --list-models` table output into authenticated { provider, model } entries.
 * @param {string} text
 * @returns {Array<{ provider: string; model: string }>}
 */
function parsePiListModels(text) {
  const out = []
  const seen = new Set()
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    if (/^provider\s+model\b/i.test(line)) continue
    if (/^[-=]+$/.test(line) || /^no models available/i.test(line)) continue
    const cols = line.split(/\s+/)
    if (cols.length < 2) continue
    const provider = cols[0].trim()
    const model = cols[1].trim()
    if (!provider || !model || provider.endsWith(':')) continue
    const key = `${provider.toLowerCase()}/${model.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ provider, model })
  }
  return out
}

/**
 * Resolve a requested Pi model string against dynamically discovered authenticated Pi models.
 * Automatically corrects unauthenticated provider aliases (e.g. zai/glm-5.3 -> zai-coding-cn/glm-5.3)
 * and resolves unique bare model names (e.g. glm-5.4 -> zai-coding-cn/glm-5.4).
 * @param {string} rawModel
 * @param {Array<{ provider: string; model: string }> | null | undefined} piModels
 */
function resolvePiModelSpec(rawModel, piModels) {
  const text = String(rawModel ?? '').trim()
  if (!text) return { provider: '', model: '', autoResolvedFrom: null }
  const list = Array.isArray(piModels) ? piModels : []
  const lower = text.toLowerCase()

  if (list.length > 0) {
    // 1) Exact match against known authenticated provider prefixes (longest provider first)
    let bestExact = null
    for (const entry of list) {
      const pLower = entry.provider.toLowerCase()
      const prefix = `${pLower}/`
      if (lower.startsWith(prefix)) {
        const rest = text.slice(prefix.length).trim()
        if (rest.toLowerCase() === entry.model.toLowerCase()) {
          if (!bestExact || entry.provider.length > bestExact.provider.length) {
            bestExact = entry
          }
        }
      }
    }
    if (bestExact) {
      return { provider: bestExact.provider, model: bestExact.model, autoResolvedFrom: null }
    }

    // 2) Provider prefix present, but that provider isn't authenticated (e.g. zai/glm-5.3 vs zai-coding-cn/glm-5.3)
    const slash = text.indexOf('/')
    if (slash > 0 && slash < text.length - 1) {
      const reqProv = text.slice(0, slash).trim().toLowerCase()
      const reqModel = text.slice(slash + 1).trim()
      const reqModelLower = reqModel.toLowerCase()
      const sameModel = list.filter((e) => e.model.toLowerCase() === reqModelLower)
      if (sameModel.length > 0) {
        const familyMatch = sameModel.filter((e) => {
          const ep = e.provider.toLowerCase()
          return ep === reqProv || ep.startsWith(`${reqProv}-`) || reqProv.startsWith(`${ep}-`)
        })
        if (familyMatch.length === 1) {
          return {
            provider: familyMatch[0].provider,
            model: familyMatch[0].model,
            autoResolvedFrom: text,
          }
        }
        if (sameModel.length === 1) {
          return {
            provider: sameModel[0].provider,
            model: sameModel[0].model,
            autoResolvedFrom: text,
          }
        }
      }
    } else {
      // 3) Bare model name: if uniquely authenticated under one provider, pin that provider explicitly
      const sameModel = list.filter((e) => e.model.toLowerCase() === lower)
      if (sameModel.length === 1) {
        return {
          provider: sameModel[0].provider,
          model: sameModel[0].model,
          autoResolvedFrom: text,
        }
      }
    }
  }

  // Fallback: split on first '/' if present
  const slash = text.indexOf('/')
  if (slash > 0 && slash < text.length - 1) {
    return {
      provider: text.slice(0, slash).trim(),
      model: text.slice(slash + 1).trim(),
      autoResolvedFrom: null,
    }
  }
  return { provider: '', model: text, autoResolvedFrom: null }
}

/**
 * Determine whether a headless CLI failure is an environment/auth/flag/model-resolution error
 * that should automatically fall back to a temporary Kettu session.
 * @param {string} errText
 */
function isHeadlessFallbackError(errText) {
  const s = String(errText ?? '').toLowerCase()
  if (!s) return false
  return (
    /no api key found|not authenticated|unauthorized|login required/.test(s) ||
    /unknown option|unrecognized option|unexpected argument|invalid option|unknown flag/.test(s) ||
    /model .* not found|is ambiguous across providers|no models available/.test(s) ||
    /is not recognized as an internal or external command|command not found|enoent|unsupported headless/.test(s)
  )
}

/**
 * Check if a local profile directory actually exists before injecting profile isolation env vars.
 * @param {string} dirPath
 * @param {{ platform: string; home: string }} envInfo
 */
async function probeProfileDirExists(dirPath, envInfo) {
  if (!dirPath || /["&|^<>%\r\n]/.test(dirPath)) return false
  try {
    if (envInfo.platform === 'win32') {
      const r = await kettu.call('process.run', {
        command: 'cmd.exe',
        args: ['/d', '/c', `if exist "${dirPath.replace(/\\+$/, '')}\\" (echo __EXIST__) else (echo __MISSING__)`],
        timeoutMs: 3000,
      })
      const out = String(r?.stdout ?? '').trim()
      if (out === '__MISSING__') return false
      return true
    }
    const r = await kettu.call('process.run', {
      command: 'sh',
      args: ['-c', 'if [ -d "$1" ]; then echo __EXIST__; else echo __MISSING__; fi', '_', dirPath],
      timeoutMs: 3000,
    })
    const out = String(r?.stdout ?? '').trim()
    if (out === '__MISSING__') return false
    return true
  } catch {
    return true
  }
}

/**
 * Dynamically probe local CLI availability, supported --help flags, profile dir, and (for Pi) authenticated models.
 * Cached for 5 minutes per agentId.
 * @param {string} agentId
 * @param {{ platform: string; home: string }} envInfo
 */
async function probeHeadlessCliCapabilities(agentId, envInfo) {
  const id = String(agentId ?? '').trim()
  const base = id.split('~')[0].toLowerCase()
  const cached = cliCapsCache.get(id)
  if (cached && Date.now() - cached.ts < CLI_CAPS_TTL_MS) {
    return cached.caps
  }

  const isWin = envInfo.platform === 'win32'
  const sep = isWin ? '\\' : '/'
  const hasProfile = id.includes('~') && !/[\\/]|\.\./.test(id)
  const candidateProfileDir = hasProfile && envInfo.home ? `${envInfo.home}${sep}.kettu${sep}agents${sep}${id}` : ''
  const wrapWinCmd = (bin, binArgs) =>
    isWin ? { command: 'cmd.exe', args: ['/d', '/c', bin, ...binArgs] } : { command: bin, args: binArgs }

  const helpCmd =
    base === 'antigravity'
      ? { command: 'agy', args: ['--help'] }
      : base === 'codex'
        ? wrapWinCmd('codex', ['exec', '--help'])
        : base === 'pi'
          ? wrapWinCmd('pi', ['--help'])
          : base === 'claude'
            ? wrapWinCmd('claude', ['--help'])
            : wrapWinCmd(base, ['--help'])

  let available = HEADLESS_CLI_FAMILIES.has(base)
  /** @type {Set<string> | null} */
  let flags = null
  let probed = false

  try {
    const helpRes = await kettu.call('process.run', {
      command: helpCmd.command,
      args: helpCmd.args,
      timeoutMs: 6000,
    })
    const combined = `${helpRes?.stdout ?? ''}\n${helpRes?.stderr ?? ''}`.trim()
    if (combined) {
      probed = true
      if (
        helpRes?.exitCode !== 0 &&
        /not recognized as an internal or external command|command not found|enoent|no such file/i.test(combined)
      ) {
        available = false
      } else {
        flags = parseCliHelpFlags(combined)
        if (!HEADLESS_CLI_FAMILIES.has(base)) {
          const supportsPrint = flags.has('--print') || /(^|\s)-p\b/.test(combined)
          available = helpRes?.exitCode === 0 && supportsPrint && flags.has('--model')
        } else {
          available = helpRes?.exitCode === 0 || flags.size > 0
        }
      }
    }
  } catch (err) {
    const errMsg = String(err instanceof Error ? err.message : err)
    if (/enoent|not found|no such file/i.test(errMsg)) {
      available = false
      probed = true
    }
  }

  let profileDir = ''
  if (candidateProfileDir) {
    const exists = await probeProfileDirExists(candidateProfileDir, envInfo)
    if (exists) profileDir = candidateProfileDir
  }

  /** @type {Array<{ provider: string; model: string }>} */
  let piModels = []
  if (base === 'pi' && available) {
    const piEnv = profileDir
      ? { PI_CODING_AGENT_DIR: profileDir, USERPROFILE: profileDir, HOME: profileDir }
      : undefined
    const argCandidates =
      flags && !flags.has('--no-extensions')
        ? [['--list-models']]
        : [['--no-extensions', '--list-models'], ['--list-models']]
    for (const listArgs of argCandidates) {
      try {
        const lmRes = await kettu.call('process.run', {
          ...wrapWinCmd('pi', listArgs),
          ...(piEnv ? { env: piEnv } : {}),
          timeoutMs: 8000,
        })
        if (lmRes?.exitCode === 0 && lmRes?.stdout) {
          piModels = parsePiListModels(lmRes.stdout)
          break
        }
      } catch {
        // Non-fatal: try next candidate or fall back to direct model string splitting
      }
    }
  }

  const caps = { available, flags, probed, profileDir, piModels }
  cliCapsCache.set(id, { ts: Date.now(), caps })
  return caps
}

/**
 * Detect local OS platform (from Kettu list_targets or env) and user home directory once via process.run.
 */
async function getHostEnvInfo() {
  if (cachedHostEnv) return cachedHostEnv
  let platform = ''
  try {
    const localHost = (targetsCache?.hosts ?? []).find((h) => h.isLocal)
    if (localHost?.os) platform = String(localHost.os).toLowerCase()
  } catch {
    // Ignore
  }
  try {
    if (!platform || platform === 'win32') {
      const winRes = await kettu.call('process.run', {
        command: 'cmd.exe',
        args: ['/d', '/c', 'echo', '%USERPROFILE%'],
        timeoutMs: 5000,
      })
      const home = String(winRes?.stdout ?? '').trim()
      if (winRes?.exitCode === 0 && home && home !== '%USERPROFILE%' && /[\\/]/.test(home)) {
        cachedHostEnv = { platform: 'win32', home }
        return cachedHostEnv
      }
    }
  } catch {
    // Not Windows or cmd.exe unavailable
  }
  try {
    const posixRes = await kettu.call('process.run', {
      command: 'sh',
      args: ['-c', 'printf "%s\n%s" "$(uname -s)" "$HOME"'],
      timeoutMs: 5000,
    })
    const [uname = '', home = ''] = String(posixRes?.stdout ?? '').trim().split(/\r?\n/)
    if (posixRes?.exitCode === 0 && home) {
      const plat = platform || (/darwin/i.test(uname) ? 'darwin' : 'linux')
      cachedHostEnv = { platform: plat, home: home.trim() }
      return cachedHostEnv
    }
  } catch {
    // Fall back to safe defaults in test harness
  }
  cachedHostEnv = { platform: platform || 'linux', home: '' }
  return cachedHostEnv
}

/**
 * Build a 0-session headless CLI invocation spec for a local Kettu Agent (with multi-account profile isolation).
 * @param {string} agentId
 * @param {string} model
 * @param {string} effort
 * @param {string} prompt
 * @param {{ platform: string; home: string }} envInfo
 */
function buildHeadlessCliSpec(agentId, model, effort, prompt, envInfo, caps = null) {
  const id = String(agentId ?? '').trim()
  const base = id.split('~')[0].toLowerCase()
  const hasProfile = id.includes('~')
  const isWin = envInfo.platform === 'win32'
  const sep = isWin ? '\\' : '/'
  const profileDir =
    caps && typeof caps.profileDir === 'string'
      ? caps.profileDir
      : hasProfile && envInfo.home
        ? `${envInfo.home}${sep}.kettu${sep}agents${sep}${id}`
        : ''
  const flags = caps?.flags instanceof Set ? caps.flags : null
  const hasFlag = (f) => !flags || flags.has(f)
  const wrapWinCmd = (bin, binArgs) =>
    isWin ? { command: 'cmd.exe', args: ['/d', '/c', bin, ...binArgs] } : { command: bin, args: binArgs }

  if (base === 'antigravity') {
    const args = []
    if (hasFlag('--disable-slash-commands')) args.push('--disable-slash-commands')
    if (hasFlag('--output-format')) args.push('--output-format', 'text')
    if (model && hasFlag('--model')) args.push('--model', model)
    if (effort && hasFlag('--effort')) args.push('--effort', effort)
    args.push('-p', prompt)
    const env = profileDir ? { USERPROFILE: profileDir, HOME: profileDir } : undefined
    return { command: 'agy', args, env, stdin: null }
  }

  if (base === 'codex') {
    const binArgs = ['exec']
    if (hasFlag('--config')) binArgs.push('-c', 'approval_policy="never"')
    if (hasFlag('--ephemeral')) binArgs.push('--ephemeral')
    if (hasFlag('--skip-git-repo-check')) binArgs.push('--skip-git-repo-check')
    if (hasFlag('--sandbox')) binArgs.push('--sandbox', 'read-only')
    if (hasFlag('--web-search')) binArgs.push('--web-search', 'disabled')
    if (hasFlag('--no-read-memories')) binArgs.push('--no-read-memories')
    if (hasFlag('--no-subagents')) binArgs.push('--no-subagents')
    if (hasFlag('--color')) binArgs.push('--color', 'never')
    if (model && hasFlag('--model')) binArgs.push('--model', model)
    if (effort && hasFlag('--effort')) binArgs.push('--effort', effort)
    binArgs.push('-')
    const env = profileDir ? { CODEX_HOME: profileDir } : undefined
    return { ...wrapWinCmd('codex', binArgs), env, stdin: prompt }
  }

  if (base === 'pi') {
    const binArgs = ['-p']
    if (hasFlag('--no-session')) binArgs.push('--no-session')
    if (hasFlag('--no-tools')) binArgs.push('--no-tools')
    if (hasFlag('--no-extensions')) binArgs.push('--no-extensions')
    if (hasFlag('--no-mcp')) binArgs.push('--no-mcp')
    if (hasFlag('--no-skills')) binArgs.push('--no-skills')
    if (hasFlag('--no-context-files')) binArgs.push('--no-context-files')
    if (model) {
      const resolved = resolvePiModelSpec(model, caps?.piModels)
      if (resolved.provider && hasFlag('--provider') && hasFlag('--model')) {
        binArgs.push('--provider', resolved.provider, '--model', resolved.model)
      } else if (hasFlag('--model')) {
        binArgs.push('--model', resolved.provider ? `${resolved.provider}/${resolved.model}` : resolved.model)
      }
    }
    if (effort && hasFlag('--thinking')) binArgs.push('--thinking', effort)
    const env = profileDir
      ? { PI_CODING_AGENT_DIR: profileDir, USERPROFILE: profileDir, HOME: profileDir }
      : undefined
    return { ...wrapWinCmd('pi', binArgs), env, stdin: prompt }
  }

  if (base === 'claude') {
    const binArgs = ['-p']
    if (hasFlag('--no-session-persistence')) binArgs.push('--no-session-persistence')
    if (hasFlag('--tools')) binArgs.push('--tools', '')
    if (model && hasFlag('--model')) binArgs.push('--model', model)
    if (effort && hasFlag('--effort')) binArgs.push('--effort', effort)
    const env = profileDir
      ? { CLAUDE_CONFIG_DIR: profileDir, USERPROFILE: profileDir, HOME: profileDir }
      : undefined
    return { ...wrapWinCmd('claude', binArgs), env, stdin: prompt }
  }

  // Generic auto-detected CLI (when --help confirmed --print/-p and --model)
  if (caps?.available && flags && flags.has('--model')) {
    const binArgs = [flags.has('--print') ? '--print' : '-p']
    if (model) binArgs.push('--model', model)
    if (effort && flags.has('--effort')) binArgs.push('--effort', effort)
    else if (effort && flags.has('--thinking')) binArgs.push('--thinking', effort)
    const env = profileDir ? { USERPROFILE: profileDir, HOME: profileDir } : undefined
    return { ...wrapWinCmd(base, binArgs), env, stdin: prompt }
  }

  return null
}

/**
 * Run one behavioral fingerprint sample via 0-session headless CLI (process.start + streaming stdout).
 * @param {string} runId
 * @param {number} channelIdx
 * @param {string} agentId
 * @param {string} model
 * @param {string} effort
 * @param {{ expected_count: number; prompt: string }} spec
 */
async function runHeadlessCliChannel(runId, channelIdx, agentId, model, effort, spec, caps = null) {
  const envInfo = await getHostEnvInfo()
  const resolvedCaps = caps ?? (await probeHeadlessCliCapabilities(agentId, envInfo))
  if (!resolvedCaps.available) {
    return {
      text: '',
      expected_count: spec.expected_count,
      actualModel: model || null,
      truncated: false,
      error: `Headless CLI unavailable for ${agentId}`,
      shouldFallback: true,
    }
  }
  const cli = buildHeadlessCliSpec(agentId, model, effort, spec.prompt, envInfo, resolvedCaps)
  if (!cli) {
    throw new Error(`Unsupported headless agent CLI: ${agentId}`)
  }
  const update = (patch) => {
    if (!activeRun || activeRun.runId !== runId) return
    Object.assign(activeRun.channels[channelIdx], patch)
    broadcastRunProgress()
  }

  let procId = null
  try {
    update({ state: 'starting', numbers: 0, expected: spec.expected_count, error: null })
    const started = await kettu.call('process.start', {
      command: cli.command,
      args: cli.args,
      ...(cli.env ? { env: cli.env } : {}),
    })
    procId = started?.id
    if (!procId) throw new Error('process.start returned no process id')

    if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
      await kettu.call('process.kill', { id: procId }).catch(() => {})
      return { text: '', expected_count: spec.expected_count, error: 'Cancelled' }
    }

    activeRun.processIds.add(procId)
    update({ state: 'requesting' })

    let alreadyExited = false
    const resultPromise = new Promise((resolve) => {
      const early = earlyProcessEvents.get(procId)
      earlyProcessEvents.delete(procId)
      const entry = {
        runId,
        channelIdx,
        stdout: early?.stdout ?? '',
        stderr: early?.stderr ?? '',
        lastNotify: 0,
        done: false,
        resolve,
      }
      if (early?.exited) {
        entry.done = true
        alreadyExited = true
        resolve({
          exitCode: early.exited.exitCode,
          signal: early.exited.signal,
          stdout: entry.stdout,
          stderr: entry.stderr,
        })
        return
      }
      activeProcesses.set(procId, entry)
    })

    if (cli.stdin !== null && !alreadyExited) {
      // Ignore EPIPE / exited-process write errors so resultPromise can inspect the real stderr & exitCode
      await kettu.call('process.write', { id: procId, text: cli.stdin, end: true }).catch(() => {})
    }

    const timeoutPromise = new Promise((resolve) => {
      const t = setTimeout(() => {
        if (procId) kettu.call('process.kill', { id: procId }).catch(() => {})
        resolve({ exitCode: null, signal: 'TIMEOUT', stdout: '', stderr: 'Headless CLI timed out (300s)' })
      }, 300000)
      resultPromise.finally(() => clearTimeout(t))
    })

    const finished = await Promise.race([resultPromise, timeoutPromise])
    activeProcesses.delete(procId)
    if (activeRun?.processIds) activeRun.processIds.delete(procId)

    if (finished.cancelled || !activeRun || activeRun.runId !== runId || activeRun.cancelled) {
      return { text: '', expected_count: spec.expected_count, error: 'Cancelled' }
    }

    const replyText = String(finished.stdout ?? '').trim()
    const parsedCount = extractNumbers(replyText).length
    if ((finished.exitCode !== 0 && parsedCount < 50) || (parsedCount === 0 && !replyText)) {
      const rawStderr = String(finished.stderr ?? '').trim()
      const meaningfulStderr = rawStderr
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(
          (l) =>
            l &&
            !/^[-=]{4,}$/.test(l) &&
            !/^OpenAI Codex v/i.test(l) &&
            !/^(workdir|model|provider|approval|sandbox|reasoning |session id):/i.test(l),
        )
      const errLine =
        meaningfulStderr.find((l) => /error|fail|denied|reject|invalid|timeout|unauthorized|no api key|not found|429|500|502|503/i.test(l)) ||
        meaningfulStderr.slice(-3).join(' ') ||
        rawStderr
      const errDetail =
        errLine ||
        replyText ||
        `CLI exited with code ${finished.exitCode ?? finished.signal ?? 'unknown'}`
      const shortErr = errDetail.replace(/\s+/g, ' ').slice(0, 240)
      const shouldFallback = parsedCount === 0 && isHeadlessFallbackError(shortErr)
      console.warn(
        `[model-probe] headless CLI failed (agent=${agentId}, model=${model || 'default'}, effort=${effort || 'default'}, exit=${finished.exitCode ?? finished.signal ?? 'unknown'}): ${shortErr}`,
      )
      if (!shouldFallback) {
        update({ state: 'error', numbers: parsedCount, error: shortErr })
      }
      return {
        text: replyText,
        expected_count: spec.expected_count,
        actualModel: model || null,
        truncated: false,
        error: shortErr,
        shouldFallback,
      }
    }

    update({ state: 'done', numbers: parsedCount })
    return {
      text: replyText,
      expected_count: spec.expected_count,
      actualModel: model || null,
      truncated: false,
      error: null,
    }
  } catch (err) {
    if (procId) {
      activeProcesses.delete(procId)
      if (activeRun?.processIds) activeRun.processIds.delete(procId)
      await kettu.call('process.kill', { id: procId }).catch(() => {})
    }
    const msg = String(err instanceof Error ? err.message : err)
    const shouldFallback = isHeadlessFallbackError(msg)
    if (!shouldFallback) {
      update({ state: 'error', error: msg })
    }
    return {
      text: '',
      expected_count: spec.expected_count,
      error: msg,
      shouldFallback,
    }
  }
}

/**
 * Broadcast JSON message to all open custom view frames (ignoring errors when none open).
 * @param {Record<string, unknown>} payload
 * @param {{ view?: string; frame?: string }} [to]
 */
async function postToUi(payload, to) {
  try {
    await kettu.call('ui.postMessage', payload, to ?? { view: 'probe' })
  } catch {
    // No open custom view or unsupported environment
  }
}

/** @returns {Promise<any[]>} */
async function loadHistory() {
  if (historyCache) return historyCache
  if (!historyLoading) {
    historyLoading = kettu
      .call('storage.get', STORAGE_HISTORY)
      .then((saved) => {
        historyCache = Array.isArray(saved) ? saved : []
        return historyCache
      })
      .catch(() => {
        historyCache = []
        return historyCache
      })
  }
  return historyLoading
}

/** @param {any[]} items */
async function saveHistory(items) {
  historyCache = items.slice(0, MAX_HISTORY)
  await kettu.call('storage.set', STORAGE_HISTORY, historyCache)
  await kettu.call('views.refresh', { view: 'probe-fallback' }).catch(() => {})
}

/** @returns {Promise<Array<{ id: string; pattern: string; targetModel: string }>>} */
async function loadMatchRules() {
  if (rulesCache) return rulesCache
  const saved = await kettu.call('storage.get', STORAGE_RULES).catch(() => null)
  rulesCache = Array.isArray(saved)
    ? saved.filter((r) => r && typeof r.pattern === 'string' && typeof r.targetModel === 'string')
    : []
  return rulesCache
}

/** @param {Array<{ id: string; pattern: string; targetModel: string }>} rules */
async function saveMatchRules(rules) {
  rulesCache = rules.slice(0, 100)
  await kettu.call('storage.set', STORAGE_RULES, rulesCache)
}

/**
 * Load metadata & palette from Kettu storage (fast path on plugin startup).
 */
async function loadStoredLibraryMeta() {
  if (libraryMeta) return libraryMeta
  const saved = /** @type {any} */ (await kettu.call('storage.get', STORAGE_META).catch(() => null))
  if (saved && typeof saved === 'object') {
    libraryMeta = {
      builtAt: saved.builtAt ?? null,
      syncedAt: saved.syncedAt ?? null,
      modelCount: Number(saved.modelCount ?? 0),
      baseSha256: saved.baseSha256 ?? null,
      cachedOnDisk: Boolean(saved.cachedOnDisk),
    }
    if (saved.modelsMap && typeof saved.modelsMap === 'object') {
      loadedModelsMap = saved.modelsMap
    }
  }
  if (!loadedPalette) {
    const pal = await kettu.call('storage.get', STORAGE_PALETTE).catch(() => null)
    if (pal && typeof pal === 'object') loadedPalette = pal
  }
  return libraryMeta
}

/**
 * Try restoring the compact ranker binary from chunked Kettu storage.
 */
async function tryRestoreDetectorFromStorage() {
  try {
    const headerInfo = /** @type {any} */ (
      await kettu.call('storage.get', STORAGE_RANKER_HEADER).catch(() => null)
    )
    if (
      !headerInfo ||
      typeof headerInfo.headerText !== 'string' ||
      typeof headerInfo.chunkCount !== 'number' ||
      !Number.isInteger(headerInfo.chunkCount) ||
      headerInfo.chunkCount <= 0 ||
      typeof headerInfo.floatOffset !== 'number'
    ) {
      return null
    }
    /** @type {Uint8Array[]} */
    const chunks = []
    for (let i = 0; i < headerInfo.chunkCount; i++) {
      const b64 = await kettu.call('storage.get', `${STORAGE_RANKER_PREFIX}${i}`).catch(() => null)
      if (typeof b64 !== 'string') return null
      chunks.push(await decodeBase64Async(b64))
    }
    const bytes = await concatBytesAsync(chunks)
    if (bytes.byteLength === 0 || bytes.byteLength % 4 !== 0) {
      throw new Error(`Corrupted ranker cache byte length: ${bytes.byteLength}`)
    }
    if (typeof headerInfo.byteLength === 'number' && bytes.byteLength !== headerInfo.byteLength) {
      throw new Error(`Ranker cache size mismatch: ${bytes.byteLength} !== ${headerInfo.byteLength}`)
    }
    return await hydrateDetectorFromCompactAsync(headerInfo.headerText, bytes, headerInfo.floatOffset)
  } catch (err) {
    console.warn('[model-probe] Corrupted detector cache ignored; will re-download:', String(err))
    await kettu.call('storage.delete', STORAGE_RANKER_HEADER).catch(() => {})
    return null
  }
}

/**
 * Best-effort cache of compact ranker floats into chunked storage keys (<700 KB each).
 * @param {string} headerText
 * @param {Uint8Array} rankerFloatBytes
 * @param {number} floatOffset
 * @returns {Promise<boolean>}
 */
async function tryCacheDetectorToStorage(headerText, rankerFloatBytes, floatOffset) {
  const chunkCount = Math.ceil(rankerFloatBytes.length / RANKER_CACHE_CHUNK_BYTES)
  try {
    // Invalidate header first so an interrupted write never mixes old header with new chunks
    await kettu.call('storage.delete', STORAGE_RANKER_HEADER).catch(() => {})
    // Clean any stale extra chunks from older versions
    const existingKeys = await kettu.call('storage.keys')
    for (const key of existingKeys) {
      if (key.startsWith(STORAGE_RANKER_PREFIX)) {
        const idx = Number(key.slice(STORAGE_RANKER_PREFIX.length))
        if (!Number.isInteger(idx) || idx >= chunkCount) {
          await kettu.call('storage.delete', key).catch(() => {})
        }
      }
    }
    for (let i = 0; i < chunkCount; i++) {
      const start = i * RANKER_CACHE_CHUNK_BYTES
      const end = Math.min(rankerFloatBytes.length, start + RANKER_CACHE_CHUNK_BYTES)
      const b64 = await encodeBase64Async(rankerFloatBytes.subarray(start, end))
      await kettu.call('storage.set', `${STORAGE_RANKER_PREFIX}${i}`, b64)
    }
    await kettu.call('storage.set', STORAGE_RANKER_HEADER, {
      headerText,
      chunkCount,
      floatOffset,
      byteLength: rankerFloatBytes.byteLength,
    })
    return true
  } catch (err) {
    // Clean partial chunks if host enforces a smaller storage quota
    console.warn('Could not persist ranker chunks to storage, keeping in memory:', String(err))
    await kettu.call('storage.delete', STORAGE_RANKER_HEADER).catch(() => {})
    for (let i = 0; i < chunkCount; i++) {
      await kettu.call('storage.delete', `${STORAGE_RANKER_PREFIX}${i}`).catch(() => {})
    }
    return false
  }
}

/**
 * Stream binary asset via network.open + network.read({ encoding: 'base64' }).
 * @param {string} url
 * @param {(loaded: number, total: number) => void} [onProgress]
 * @returns {Promise<Uint8Array>}
 */
/** @param {number} status */
function isHttpOk(status) {
  return status >= 200 && status < 300
}

async function downloadBinary(url, onProgress) {
  const opened = await kettu.call('network.open', url, { timeoutMs: 60_000 })
  if (!isHttpOk(opened.status)) {
    await kettu.call('network.close', opened.handle).catch(() => {})
    throw new Error(`HTTP ${opened.status} downloading ${url}`)
  }
  const total = Number(opened.headers['content-length'] ?? 0) || 0
  /** @type {Uint8Array[]} */
  const chunks = []
  let loaded = 0
  let lastProgressAt = 0
  try {
    for (;;) {
      const part = await kettu.call('network.read', opened.handle, { encoding: 'base64' })
      if (part.data) {
        const bin = await decodeBase64Async(part.data)
        chunks.push(bin)
        loaded += bin.length
        const now = Date.now()
        if (onProgress && (part.done || now - lastProgressAt >= 180)) {
          lastProgressAt = now
          onProgress(loaded, total)
        }
      }
      if (part.done) break
    }
  } finally {
    await kettu.call('network.close', opened.handle).catch(() => {})
  }
  return concatBytesAsync(chunks)
}

/**
 * Fetch model metadata map from aimodeltester.com/api/models.
 */
/**
 * Return sorted array of supported reference models for display in the UI.
 */
function getSupportedModelsList() {
  const map = loadedModelsMap || {}
  const ids = Object.keys(map)
  if (ids.length > 0) {
    return ids
      .map((id) => {
        const m = map[id]
        const fb = fallbackModelMeta(id)
        return {
          id,
          name: m.name ?? id,
          label: m.label ?? m.name ?? id,
          family: m.family ?? fb.family_name,
          replies: Number(m.replies ?? 0),
          updated: m.updated ?? null,
        }
      })
      .sort((a, b) => String(b.updated ?? '').localeCompare(String(a.updated ?? '')) || a.label.localeCompare(b.label))
  }
  if (loadedDetector && Array.isArray(loadedDetector.model_ids)) {
    return loadedDetector.model_ids.map((/** @type {string} */ id, /** @type {number} */ idx) => {
      const fb = fallbackModelMeta(id)
      return {
        id,
        name: id,
        label: fb.label,
        family: fb.family_name,
        replies: Number(loadedDetector.response_counts?.[idx] ?? 0),
        updated: null,
      }
    })
  }
  return []
}

async function fetchModelsMetadata() {
  try {
    const res = await kettu.call('network.fetch', MODELS_URL, { timeoutMs: 20_000 })
    if (!isHttpOk(res.status)) return loadedModelsMap
    const parsed = JSON.parse(res.body)
    const items = parsed?.data?.items
    if (!Array.isArray(items)) return loadedModelsMap
    /** @type {Record<string, any>} */
    const map = {}
    for (const item of items) {
      if (item && typeof item.id === 'string') {
        map[item.id] = {
          id: item.id,
          name: item.name ?? item.id,
          label: item.label ?? item.name ?? item.id,
          family: item.family ?? fallbackModelMeta(item.id).family_name,
          replies: item.replies ?? 0,
          updated: item.updated ?? null,
        }
      }
    }
    loadedModelsMap = map
    return map
  } catch {
    return loadedModelsMap
  }
}

/**
 * Ensure the official reference detector & palette are loaded in memory.
 * Uses local cache unless `force` is true.
 * @param {{ force?: boolean }} [opts]
 */
async function ensureLibraryLoaded(opts = {}) {
  const force = Boolean(opts.force)
  if (!force && loadedDetector && loadedPalette) {
    return { detector: loadedDetector, palette: loadedPalette, meta: libraryMeta, modelsMap: loadedModelsMap }
  }
  if (libraryLoadPromise) {
    if (!force) return libraryLoadPromise
    await libraryLoadPromise.catch(() => {})
  }

  const runPromise = (async () => {
    try {
      await loadStoredLibraryMeta()

      if (!force && !loadedDetector) {
        await postToUi({ type: 'library:progress', stage: 'cache', percent: 15 })
        const restored = await tryRestoreDetectorFromStorage()
        if (restored) {
          loadedDetector = restored
        }
      }

      if (!force && loadedDetector && loadedPalette) {
        await postToUi({ type: 'library:ready', meta: libraryMeta, models: getSupportedModelsList() })
        return { detector: loadedDetector, palette: loadedPalette, meta: libraryMeta, modelsMap: loadedModelsMap }
      }

      // Download fresh from aimodeltester.com
      await postToUi({ type: 'library:progress', stage: 'metadata', percent: 5 })
      const modelsPromise = fetchModelsMetadata()
      const palettePromise =
        !force && loadedPalette
          ? Promise.resolve(loadedPalette)
          : downloadBinary(PALETTE_URL).then(async (bytes) => JSON.parse(await decodeUtf8Async(bytes)))
      // Prevent unhandledRejection if binBytes download throws before Promise.all awaits palettePromise
      palettePromise.catch(() => {})

      let binBytes = await downloadBinary(DETECTOR_URL, (loaded, total) => {
        const pct = total > 0 ? Math.min(88, Math.round(10 + (loaded / total) * 78)) : 45
        postToUi({ type: 'library:progress', stage: 'downloading', loaded, total, percent: pct })
      })

      await postToUi({ type: 'library:progress', stage: 'decoding', percent: 90 })
      let lastDecodePct = 90
      const decoded = await decodeDetectorBinaryAsync(binBytes, {
        onProgress: (done, total) => {
          const pct = total > 0 ? Math.min(96, Math.round(90 + (done / total) * 6)) : 93
          if (pct > lastDecodePct) {
            lastDecodePct = pct
            postToUi({ type: 'library:progress', stage: 'decoding', percent: pct })
          }
        },
      })
      binBytes = null // Release 13.1 MB raw buffer before caching to reduce peak WASM memory
      const [modelsMap, palette] = await Promise.all([modelsPromise, palettePromise])

      loadedDetector = decoded.detector
      loadedPalette = palette
      loadedModelsMap = modelsMap

      // Persist palette, compact ranker chunks (best-effort), and metadata
      await kettu.call('storage.set', STORAGE_PALETTE, palette).catch(() => {})
      const cachedOnDisk = await tryCacheDetectorToStorage(
        decoded.compactHeader,
        decoded.rankerFloatBytes,
        decoded.floatOffset,
      )
      libraryMeta = {
        builtAt: decoded.detector.bank_built_at ?? null,
        syncedAt: Date.now(),
        modelCount: decoded.detector.model_ids.length,
        baseSha256: decoded.detector.base_sha256 ?? null,
        cachedOnDisk,
      }
      await kettu
        .call('storage.set', STORAGE_META, { ...libraryMeta, modelsMap })
        .catch(() => {})

      await postToUi({ type: 'library:ready', meta: libraryMeta, models: getSupportedModelsList() })
      await kettu.call('views.refresh', { view: 'probe-fallback' }).catch(() => {})
      return { detector: loadedDetector, palette: loadedPalette, meta: libraryMeta, modelsMap: loadedModelsMap }
    } catch (err) {
      await postToUi({ type: 'library:error', error: String(err instanceof Error ? err.message : err) })
      throw err
    } finally {
      if (libraryLoadPromise === runPromise) libraryLoadPromise = null
    }
  })()

  libraryLoadPromise = runPromise
  return runPromise
}

// ============================================================================
// 6. Target Discovery (Providers & Agents) and Status Bar Matching
// ============================================================================

const MODEL_ALIAS_RULES = [
  [/^ge-4-ca\b/, 'gemini-4-carbon'],
  [/^ge-4-hy\b/, 'gemini-4-hydrogen'],
  [/^ge-4-ar\b/, 'gemini-4-argon'],
  [/^ge-4-ne\b/, 'gemini-4-neon'],
  [/^cl-fa-(\d+(?:\.\d+)?)\b/, 'claude-fable-$1'],
  [/^cl-op-(\d+(?:\.\d+)?)\b/, 'claude-opus-$1'],
  [/^cl-so-(\d+(?:\.\d+)?)\b/, 'claude-sonnet-$1'],
  [/^cl-ha-(\d+(?:\.\d+)?)\b/, 'claude-haiku-$1'],
  [/^ds-v(\d+(?:\.\d+)?)\b/, 'deepseek-v$1'],
  [/^ds-r(\d+(?:\.\d+)?)\b/, 'deepseek-r$1'],
]

/**
 * Test a user-defined match pattern (substring, glob with *, or /regex/) against a raw or normalized model string.
 * @param {string} pattern
 * @param {string} raw
 * @param {string} norm
 */
function matchesCustomPattern(pattern, raw, norm) {
  const p = String(pattern ?? '').trim()
  if (!p) return false
  const rawLow = String(raw ?? '').toLowerCase()
  const normLow = String(norm ?? '').toLowerCase()
  if (p.startsWith('/') && p.lastIndexOf('/') > 0) {
    const last = p.lastIndexOf('/')
    const body = p.slice(1, last)
    const flags = p.slice(last + 1) || 'i'
    try {
      const re = new RegExp(body, flags)
      return re.test(raw) || re.test(norm)
    } catch {
      return false
    }
  }
  if (p.includes('*')) {
    const escaped = p
      .toLowerCase()
      .replace(/[.+?^$()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
    const re = new RegExp(`^${escaped}$`)
    return re.test(rawLow) || re.test(normLow)
  }
  const needle = p.toLowerCase()
  return rawLow.includes(needle) || normLow.includes(needle)
}

/**
 * Normalize model name for smart alias resolution & comparison:
 * strips provider/routing prefixes, dates, deployment suffixes, expands short aliases, normalizes version dots.
 * @param {string} name
 */
function normalizeModelId(name) {
  let s = String(name ?? '').trim().toLowerCase()
  if (!s) return ''
  // Strip kettu-provider:<provider>/ or vendor/ prefixes
  s = s.replace(/^kettu-provider:[^/]+\//, '')
  if (s.includes('/')) s = s.slice(s.lastIndexOf('/') + 1)
  s = s.replace(/[:_\s]+/g, '-').replace(/-+/g, '-')
  // Strip common relay/cloud prefixes
  s = s.replace(/^(?:aws|az|azure|vertex|bedrock|openrouter|pa|gcp|anthropic|openai|google)-/, '')
  // Strip 8-digit ISO/YYYYMMDD date stamps like -20250929 or -2024-11-20
  s = s.replace(/-(?:20\d{2}-\d{2}-\d{2}|20\d{6})$/g, '')
  // Strip trailing deployment/region suffixes (keep numeric version parts intact)
  s = s.replace(/-(?:vertex|highspeed|thinking|preview|latest|free|nitro|exacto|online|legal|exp|chat|instruct)$/g, '')
  s = s.replace(/-(?:vertex|highspeed|thinking|preview|latest|legal|exp)$/g, '')
  // Normalize digit-dash-digit version numbers like claude-opus-5-5 -> claude-opus-5.5
  s = s.replace(/(?<=[a-z]-\d)-(?=\d(?:$|-))/g, '.')
  // Apply common short alias expansions (e.g. ge-4-ca -> gemini-4-carbon, cl-fa-5.2 -> claude-fable-5.2)
  for (const [pattern, repl] of MODEL_ALIAS_RULES) {
    if (pattern.test(s)) {
      s = s.replace(pattern, repl)
      break
    }
  }
  // Strip trailing single deployment index suffix like az-gpt-6.1-sol-2 -> gpt-6.1-sol
  s = s.replace(/(?<=-[a-z]+)-\d$/, '')
  return s.trim()
}

/**
 * Resolve a declared/relay model name to the best matching model ID in the reference library.
 * Priority: 1) User custom rules -> 2) Exact normalized match -> 3) Prefix/containment match -> 4) Date-stripped match.
 * @param {string} declared
 * @param {Array<{ id: string; label?: string }>} [knownModels]
 * @param {Array<{ id?: string; pattern: string; targetModel: string }>} [customRules]
 * @returns {{ id: string; label: string; rule: 'custom' | 'exact' | 'alias' } | null}
 */
function resolveExpectedReferenceModel(declared, knownModels, customRules) {
  const raw = String(declared ?? '').trim()
  const norm = normalizeModelId(raw)
  if (!norm || norm === 'default') return null
  const list = Array.isArray(knownModels) ? knownModels : getSupportedModelsList()
  if (!list.length) return null

  const rules = Array.isArray(customRules) ? customRules : rulesCache ?? []
  for (const r of rules) {
    if (!r || !r.pattern || !r.targetModel) continue
    if (matchesCustomPattern(r.pattern, raw, norm)) {
      const found = list.find((m) => m.id === r.targetModel)
      return { id: r.targetModel, label: found?.label || r.targetModel, rule: 'custom' }
    }
  }

  // 1. Exact normalized match
  for (const m of list) {
    if (normalizeModelId(m.id) === norm || (m.label && normalizeModelId(m.label) === norm)) {
      return {
        id: m.id,
        label: m.label || m.id,
        rule: raw.toLowerCase() === m.id.toLowerCase() ? 'exact' : 'alias',
      }
    }
  }

  // 2. Containment match (prefer longest matching reference id; ignore 4-digit MMDD suffix mismatch)
  const normNoShortDate = norm.replace(/-\d{4}$/, '')
  /** @type {{ id: string; label: string; score: number } | null} */
  let best = null
  for (const m of list) {
    const refNorm = normalizeModelId(m.id)
    if (!refNorm) continue
    if (refNorm === normNoShortDate) {
      return { id: m.id, label: m.label || m.id, rule: 'alias' }
    }
    if (norm.includes(refNorm) || refNorm.includes(norm)) {
      const score = Math.min(norm.length, refNorm.length) * 10 - Math.abs(norm.length - refNorm.length)
      if (!best || score > best.score) {
        best = { id: m.id, label: m.label || m.id, score }
      }
    }
  }
  return best ? { id: best.id, label: best.label, rule: 'alias' } : null
}

/**
 * Compare declared or user-specified expected model ID against detected Top-1 candidate ID.
 * @param {string} declared
 * @param {string} detectedId
 * @param {string} detectedLabel
 * @param {string} [expectedModel]
 * @param {Array<{ id: string; label?: string }>} [knownModels]
 * @param {Array<{ id?: string; pattern: string; targetModel: string }>} [customRules]
 * @returns {'match' | 'mismatch' | 'unknown'}
 */
function judgeDeclaredMatch(declared, detectedId, detectedLabel, expectedModel, knownModels, customRules) {
  const t1 = normalizeModelId(detectedId)
  const t2 = normalizeModelId(detectedLabel)
  if (!t1 && !t2) return 'unknown'

  const explicit = String(expectedModel ?? '').trim()
  if (explicit) {
    const e = normalizeModelId(explicit)
    return e === t1 || e === t2 || e.includes(t1) || t1.includes(e) ? 'match' : 'mismatch'
  }

  const resolved = resolveExpectedReferenceModel(declared, knownModels, customRules)
  if (resolved) {
    const r = normalizeModelId(resolved.id)
    return r === t1 || r === t2 ? 'match' : 'mismatch'
  }

  const d = normalizeModelId(declared)
  if (!d || d === 'default') return 'unknown'
  if (d === t1 || d === t2 || d.includes(t1) || t1.includes(d)) return 'match'
  return 'mismatch'
}

/**
 * Parse Kettu's `list_agents` tool output into structured agents (including multi-account
 * variants like `codex~pa` and `antigravity~11`) with each agent's own models & effort levels.
 * @param {string} text
 * @returns {Array<{ id: string; name: string; harness: string; state: string; default: boolean; models: Array<{ id: string; efforts: string[] }> }>}
 */
/**
 * Parse Kettu's `list_targets` tool output into local + paired remote hosts.
 * Example line: `- 无涯 [host: dad38272..., paired remote, win32, online, working: 4]`
 * @param {string} text
 * @returns {Array<{ id: string; name: string; isLocal: boolean; os: string; online: boolean }>}
 */
function parseListTargetsText(text) {
  /** @type {Array<{ id: string; name: string; isLocal: boolean; os: string; online: boolean }>} */
  const hosts = []
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const m = rawLine.match(/^\s*-\s+(.+?)\s+\[host:\s*([^,\]]+),([^\]]+)\]/)
    if (!m) continue
    const name = m[1].trim()
    const id = m[2].trim()
    const meta = m[3].toLowerCase()
    const isLocal = id === 'local' || meta.includes('this computer')
    const online = meta.includes('online') && !meta.includes('offline')
    const osMatch = meta.match(/\b(win32|darwin|linux)\b/)
    hosts.push({
      id: isLocal ? 'local' : id,
      name,
      isLocal,
      os: osMatch ? osMatch[1] : '',
      online,
    })
  }
  return hosts
}

function parseListAgentsText(text) {
  /** @type {Array<{ id: string; name: string; harness: string; state: string; default: boolean; models: Array<{ id: string; efforts: string[] }> }>} */
  const out = []
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    // Stop before the optional Roles section on remote/local outputs
    if (/^Roles:/i.test(line)) break
    if (/^Agents on\b/i.test(line)) continue
    const colonIdx = line.indexOf(':')
    if (colonIdx <= 0) continue
    const id = line.slice(0, colonIdx).trim()
    if (!id || /\s/.test(id)) continue
    const rest = line.slice(colonIdx + 1).trim()
    const segments = rest.split(/;\s*/)
    const header = segments[0] || ''
    const headerParts = header.split(/,\s*/)
    const titlePart = headerParts[0] || id
    const mName = titlePart.match(/^(.*?)\s*\(([^)]+)\)\s*$/)
    const name = mName ? mName[1].trim() : titlePart.trim()
    const harness = mName ? mName[2].trim() : id.split('~')[0]
    const state = (headerParts[1] || 'ready').trim()
    const isCurrent = header.includes('current account')

    /** @type {Array<{ id: string; efforts: string[] }>} */
    const models = []
    for (const seg of segments.slice(1)) {
      if (!seg.startsWith('models ')) continue
      const body = seg.slice('models '.length).trim()
      /** @type {string[]} */
      const entries = []
      let cur = ''
      let depth = 0
      for (let i = 0; i < body.length; i++) {
        const ch = body[i]
        if (ch === '[') depth++
        else if (ch === ']') depth = Math.max(0, depth - 1)
        if (ch === ',' && depth === 0) {
          if (cur.trim()) entries.push(cur.trim())
          cur = ''
        } else {
          cur += ch
        }
      }
      if (cur.trim()) entries.push(cur.trim())
      for (const entry of entries) {
        const bm = entry.match(/^([^\s\[]+)(?:\s*\[([^\]]*)\])?/)
        if (!bm) continue
        const modelId = bm[1].trim()
        const efforts = bm[2]
          ? bm[2]
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : []
        models.push({ id: modelId, efforts })
      }
    }
    out.push({ id, name, harness, state, default: isCurrent, models })
  }
  return out
}

/**
 * Extract structured agent list from Kettu's `list_agents` tool result (supports both data & text).
 * @param {any} toolRes
 */
function extractAgentsFromToolResult(toolRes) {
  if (!toolRes || toolRes.failed) return []
  const dataList = Array.isArray(toolRes.data)
    ? toolRes.data
    : Array.isArray(toolRes.data?.agents)
      ? toolRes.data.agents
      : null
  if (dataList && dataList.length > 0) {
    return dataList
      .filter((/** @type {any} */ a) => a && typeof a.id === 'string')
      .map((/** @type {any} */ a) => ({
        id: String(a.id),
        name: String(a.name ?? a.id),
        harness: String(a.harness ?? String(a.id).split('~')[0]),
        state: String(a.state ?? a.status ?? 'ready'),
        default: Boolean(a.default || a.current),
        models: Array.isArray(a.models)
          ? a.models.map((/** @type {any} */ m) =>
              typeof m === 'string'
                ? { id: m, efforts: [] }
                : {
                    id: String(m.id ?? m.name ?? ''),
                    efforts: Array.isArray(m.efforts) ? m.efforts.map(String) : [],
                  },
            ).filter((/** @type {any} */ m) => m.id)
          : [],
      }))
  }
  return parseListAgentsText(toolRes.text)
}

/**
 * Fetch agents (with accounts, models, and effort levels) for a specific paired remote host.
 * @param {string} hostId
 */
async function discoverHostAgents(hostId) {
  if (!hostId || hostId === 'local') {
    const res = await kettu.call('tools.call', 'list_agents', {}).catch(() => null)
    return extractAgentsFromToolResult(res)
  }
  const res = await kettu.call('tools.call', 'list_agents', { host: hostId }).catch(() => null)
  return extractAgentsFromToolResult(res)
}

/**
 * Gather available providers, local + paired remote hosts, and agents (with real models & effort levels).
 */
async function discoverTargets() {
  cliCapsCache.clear()
  const [providersRaw, targetsRes, listAgentsRes, wsAgentsRes, sessionsRes] = await Promise.all([
    kettu.call('providers.list').catch(() => []),
    kettu.call('tools.call', 'list_targets', {}).catch(() => null),
    kettu.call('tools.call', 'list_agents', {}).catch(() => null),
    kettu.call('workspace.agents').catch(() => ({ agents: [] })),
    kettu.call('sessions.list', { limit: 60 }).catch(() => ({ sessions: [] })),
  ])
  const providers = Array.isArray(providersRaw) ? providersRaw : []
  const wsAgents = Array.isArray(wsAgentsRes?.agents) ? wsAgentsRes.agents : []
  const detailedAgents = extractAgentsFromToolResult(listAgentsRes)

  let hosts = targetsRes && !targetsRes.failed ? parseListTargetsText(targetsRes.text) : []
  if (!hosts.some((h) => h.isLocal)) {
    hosts = [{ id: 'local', name: 'Local', isLocal: true, os: '', online: true }, ...hosts]
  }

  /** @type {Record<string, { models: string[]; effortsByModel: Record<string, string[]> }>} */
  const sessionHints = {}
  for (const s of sessionsRes.sessions ?? []) {
    if (!s.agent || !s.model) continue
    if (!sessionHints[s.agent]) sessionHints[s.agent] = { models: [], effortsByModel: {} }
    if (!sessionHints[s.agent].models.includes(s.model)) {
      sessionHints[s.agent].models.push(s.model)
    }
    if (s.effort) {
      const list = sessionHints[s.agent].effortsByModel[s.model] ?? []
      if (!list.includes(s.effort)) list.push(s.effort)
      sessionHints[s.agent].effortsByModel[s.model] = list
    }
  }

  let localAgents
  if (detailedAgents.length > 0) {
    const wsById = new Map(wsAgents.map((a) => [a.id, a]))
    localAgents = detailedAgents.map((a) => {
      const ws = wsById.get(a.id)
      return {
        id: a.id,
        name: a.name,
        harness: a.harness,
        state: a.state || ws?.state || 'ready',
        version: ws?.version ?? null,
        default: Boolean(a.default || ws?.default),
        models: a.models,
      }
    })
  } else {
    localAgents = wsAgents.map((a) => {
      const hints = sessionHints[a.id]
      return {
        id: a.id,
        name: a.name,
        harness: a.harness,
        state: a.state,
        version: a.version,
        default: a.default,
        models: (hints?.models ?? []).map((m) => ({
          id: m,
          efforts: hints?.effortsByModel[m] ?? [],
        })),
      }
    })
  }

  /** @type {Record<string, any[]>} */
  const agentsByHost = { local: localAgents }
  // Concurrently fetch agent catalogs for online paired remote hosts
  const onlineRemotes = hosts.filter((h) => !h.isLocal && h.online)
  if (onlineRemotes.length > 0) {
    const remoteLists = await Promise.all(
      onlineRemotes.map(async (h) => ({
        id: h.id,
        agents: await discoverHostAgents(h.id).catch(() => []),
      })),
    )
    for (const entry of remoteLists) {
      agentsByHost[entry.id] = entry.agents
    }
  }

  const result = {
    providers: providers.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      isLocal: p.isLocal,
      models: p.models ?? [],
    })),
    hosts,
    agentsByHost,
    agents: localAgents,
  }
  targetsCache = result
  kettu.call('storage.set', STORAGE_TARGETS, result).catch(() => {})
  return result
}

/**
 * Return cached targets immediately if present (for instant custom-view startup).
 */
async function loadCachedTargets() {
  if (targetsCache) return targetsCache
  const saved = /** @type {any} */ (await kettu.call('storage.get', STORAGE_TARGETS).catch(() => null))
  if (saved && Array.isArray(saved.providers) && Array.isArray(saved.agents)) {
    targetsCache = saved
    return saved
  }
  return null
}

/**
 * If an Agent model is a Kettu-bridged provider model (`kettu-provider:<providerId>/<modelId>`)
 * matching a configured provider, resolve it so it can run silently via `models.ask` (0 sessions).
 * @param {string} modelId
 * @param {string} effort
 * @param {Array<{ id: string; name?: string }>} providers
 * @returns {{ providerId: string; providerName: string; modelId: string } | null}
 */
function resolveSilentProviderRoute(modelId, effort, providers) {
  if (effort) return null
  const m = String(modelId ?? '').match(/^kettu-provider:([^/]+)\/(.+)$/)
  if (!m) return null
  const providerId = m[1]
  const innerModel = m[2]
  const found = (providers ?? []).find((p) => p.id === providerId)
  if (!found) return null
  return {
    providerId: found.id,
    providerName: found.name || found.id,
    modelId: innerModel,
  }
}

/**
 * Build a stable target key for cross-time comparison and statusbar lookup.
 * @param {'provider' | 'agent'} channel
 * @param {string} sourceId
 * @param {string} declaredModel
 * @param {string} [effort]
 */
function makeTargetKey(channel, sourceId, declaredModel, effort, hostId) {
  const hostPrefix = hostId && hostId !== 'local' ? `host:${hostId}:` : ''
  return `${hostPrefix}${channel}:${sourceId}:${declaredModel || 'default'}${effort ? `@${effort}` : ''}`
}

/**
 * Format compact relative age since a timestamp (e.g. "刚刚", "5分钟前", "2小时前", "3天前").
 * @param {number | undefined} ts
 * @param {string} locale
 */
function formatRelativeAge(ts, locale) {
  if (!ts || !Number.isFinite(ts)) return ''
  const zh = String(locale ?? '').startsWith('zh')
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return zh ? '刚刚' : 'now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return zh ? `${diffMin}m前` : `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return zh ? `${diffHr}h前` : `${diffHr}h`
  const diffDay = Math.floor(diffHr / 24)
  return zh ? `${diffDay}d前` : `${diffDay}d`
}

/**
 * Trim repeated leading family words on secondary candidates for ultra-compact tooltips.
 * e.g. ("Gemini 4 Hydrogen", "Gemini 4 Neon") -> "Hydrogen"
 * @param {string} label
 * @param {string} firstLabel
 */
function compactCandidateLabel(label, firstLabel) {
  const a = String(label ?? '').trim().split(/\s+/)
  const b = String(firstLabel ?? '').trim().split(/\s+/)
  let common = 0
  while (common < a.length - 1 && common < b.length - 1 && a[common].toLowerCase() === b[common].toLowerCase()) {
    common++
  }
  return common > 0 ? a.slice(common).join(' ') : String(label ?? '').trim()
}

/**
 * Short human-readable label for a session's model/agent in the compact status bar.
 * @param {{ agent?: string; model?: string | null } | undefined} session
 */
function formatSessionShortLabel(session) {
  const rawModel = String(session?.model ?? '').trim()
  if (rawModel) {
    const stripped = rawModel
      .replace(/^kettu-provider:[^/]+\//, '')
      .replace(/^[^/]+\//, '')
    return stripped.length > 26 ? stripped.slice(0, 25) + '…' : stripped
  }
  return String(session?.agent ?? '').trim() || 'Model'
}

/**
 * Find the latest history entry relevant to a Kettu session (for statusbar.item).
 * Strictly scopes to the current session's agent + model (never leaks another agent/provider),
 * while staying flexible across effort changes (preferring exact effort if present).
 * @param {any[]} history
 * @param {{ agent?: string; model?: string | null; effort?: string | null } | undefined} session
 */
function findLatestForSession(history, session) {
  if (!history.length) return null
  if (session?.agent) {
    const rawModel = String(session.model ?? '').trim()
    const rawLow = rawModel.toLowerCase()
    const norm = rawModel ? normalizeModelId(rawModel) : ''
    const baseAgent = String(session.agent).split('~')[0].toLowerCase()
    const isSameModel = (h) => {
      const decl = String(h.declaredModel ?? '').trim()
      if (!decl || decl === 'default') return false
      return decl.toLowerCase() === rawLow || (norm && normalizeModelId(decl) === norm)
    }
    const pickBest = (list) => {
      if (!list.length) return null
      if (session.effort) {
        const exactEffort = list.find((h) => h.effort === session.effort)
        if (exactEffort) return exactEffort
      }
      return list[0]
    }

    const localRecords = history.filter((h) => !h.hostId || h.hostId === 'local')
    if (rawModel) {
      // Tier 1: exact agent account + same model
      const exactAgent = localRecords.filter(
        (h) => h.channel === 'agent' && h.agentId === session.agent && isSameModel(h),
      )
      if (exactAgent.length) return pickBest(exactAgent)

      // Tier 2: same agent family (e.g. antigravity~11 <-> antigravity~eloy-pinette) + same model
      const sameFamily = localRecords.filter(
        (h) =>
          h.channel === 'agent' &&
          String(h.agentId ?? '').split('~')[0].toLowerCase() === baseAgent &&
          isSameModel(h),
      )
      if (sameFamily.length) return pickBest(sameFamily)

      // Tier 3: same normalized model across other local Agent channels (never leaks Provider verdicts or a different model!)
      const sameModelAgents = localRecords.filter((h) => h.channel === 'agent' && isSameModel(h))
      if (sameModelAgents.length) return pickBest(sameModelAgents)
      return null
    }

    // No explicit model: match default-model records on this agent account
    const defaultModelRecords = localRecords.filter(
      (h) =>
        h.channel === 'agent' &&
        h.agentId === session.agent &&
        (!h.declaredModel || h.declaredModel === 'default'),
    )
    return defaultModelRecords[0] ?? null
  }
  return history[0]
}

/**
 * Per-session 2-step confirmation state for the separate statusbar probe trigger.
 * @type {Map<string, { expiresAt: number; timer: any }>}
 */
const pendingTriggerConfirm = new Map()
const TRIGGER_CONFIRM_MS = 6000

/**
 * Clear pending confirmation timer for a session.
 * @param {string} sessionId
 */
function clearTriggerConfirm(sessionId) {
  const entry = pendingTriggerConfirm.get(sessionId)
  if (!entry) return
  if (entry.timer) clearTimeout(entry.timer)
  pendingTriggerConfirm.delete(sessionId)
}

/**
 * Format the pure status display statusbar item strictly scoped to the current session.
 * Clearly shows: 未探测 / 探测中 / 已探测. Clicking only opens details (never starts a probe).
 * @param {any[]} history
 * @param {{ id?: string; agent?: string; model?: string | null; effort?: string | null } | undefined} session
 * @param {string} locale
 * @returns {(import('@kettuai/plugin-api').SlotItem & { refreshSeconds?: number }) | null}
 */
function buildStatusbarItem(history, session, locale) {
  const zh = String(locale ?? '').startsWith('zh')
  if (activeRun) {
    const done = activeRun.channels.filter((c) => c.state === 'done' || c.state === 'error').length
    return {
      id: 'running',
      text: `${done}/3`,
      detail: zh ? `探测中 · ${activeRun.targetLabel}` : `Probing · ${activeRun.targetLabel}`,
      tone: 'info',
      icon: 'reload',
      progress: Math.round((done / 3) * 100),
      open: { view: 'probe' },
      refreshSeconds: 15,
    }
  }
  const latest = findLatestForSession(history, session)
  if (!latest) {
    if (session?.agent) {
      const shortName = formatSessionShortLabel(session)
      return {
        id: 'unprobed',
        text: zh ? '未测' : 'New',
        detail: zh ? `${shortName} · 尚未探测` : `${shortName} · Not probed`,
        tone: 'neutral',
        icon: 'info',
        refreshSeconds: 30,
      }
    }
    return {
      id: 'idle',
      text: zh ? '未测' : 'Idle',
      detail: zh ? '点击打开模型指纹探测' : 'Click to open Model Probe',
      tone: 'neutral',
      icon: 'sparkles',
      open: { view: 'probe' },
    }
  }
  const pct =
    typeof latest.topProbability === 'number'
      ? `${Math.round(latest.topProbability * 100)}%`
      : latest.decision === 'partial'
        ? zh
          ? '部分'
          : 'Partial'
        : ''
  const verdict = latest.verdict
  /** @type {'neutral' | 'info' | 'success' | 'warning' | 'danger'} */
  const tone =
    verdict === 'mismatch'
      ? 'warning'
      : verdict === 'match'
        ? 'success'
        : latest.decision === 'unscorable'
          ? 'danger'
          : latest.decision === 'calibrated'
            ? 'info'
            : 'neutral'
  /** @type {import('@kettuai/plugin-api').ViewIcon} */
  const icon =
    verdict === 'match'
      ? 'check'
      : verdict === 'mismatch' || latest.decision === 'unscorable'
        ? 'alert'
        : 'sparkles'
  const name = latest.topMatchLabel || latest.topMatch || (zh ? '无法判别' : 'Unscorable')
  const compactText =
    pct ||
    (latest.decision === 'unscorable'
      ? '—'
      : verdict === 'mismatch'
        ? zh
          ? '不一致'
          : 'Diff'
        : 'OK')
  const ageStr = formatRelativeAge(latest.createdAt, locale)
  const rawTop3 = Array.isArray(latest.candidates)
    ? latest.candidates
        .filter((c) => typeof c?.probability === 'number' && Math.round(c.probability * 100) >= 1)
        .slice(0, 3)
    : []
  const firstLabel = rawTop3[0] ? String(rawTop3[0].label || rawTop3[0].display_name || rawTop3[0].model) : name
  const nonZeroTop3 = rawTop3.map((c, idx) => {
    const full = String(c.label || c.display_name || c.model)
    const shortLbl = idx === 0 ? full : compactCandidateLabel(full, firstLabel)
    return `${shortLbl} ${Math.round(c.probability * 100)}%`
  })
  const baseDetail =
    nonZeroTop3.length > 0
      ? nonZeroTop3.join(' / ')
      : `${name} (${latest.usedOutputs}/3)`
  const detailText = (ageStr ? `${baseDetail} (${ageStr})` : baseDetail).slice(0, 200)
  return {
    id: `record:${latest.id}`,
    text: compactText.slice(0, 24),
    detail: detailText,
    tone,
    icon,
    refreshSeconds: 60,
  }
}

/**
 * Format multi-line native Kettu board.status items (Top 3 progress bars + relative age).
 * @param {any[]} history
 * @param {{ id?: string; agent?: string; model?: string | null; effort?: string | null } | undefined} session
 * @param {string} locale
 * @returns {import('@kettuai/plugin-api').SlotItem[]}
 */
function buildBoardStatusItems(history, session, locale) {
  const zh = String(locale ?? '').startsWith('zh')
  if (activeRun) {
    const done = activeRun.channels.filter((c) => c.state === 'done' || c.state === 'error').length
    return [
      {
        id: 'running',
        text: zh ? '模型指纹探测中' : 'Probing fingerprint',
        value: `${done}/3`,
        detail: activeRun.targetLabel,
        tone: 'info',
        icon: 'reload',
        progress: Math.round((done / 3) * 100),
        open: { view: 'probe' },
      },
    ]
  }
  const latest = findLatestForSession(history, session)
  if (!latest) {
    if (!session?.agent) return []
    const shortName = formatSessionShortLabel(session)
    return [
      {
        id: 'unprobed',
        text: shortName,
        value: zh ? '未测' : 'Unprobed',
        detail: zh ? '点底栏「探测」或打开面板检测' : 'Click Probe in statusbar or open panel',
        tone: 'neutral',
        icon: 'info',
        open: { view: 'probe' },
      },
    ]
  }
  const ageStr = formatRelativeAge(latest.createdAt, locale)
  const topTone =
    latest.verdict === 'mismatch'
      ? 'warning'
      : latest.verdict === 'match'
        ? 'success'
        : latest.decision === 'unscorable'
          ? 'danger'
          : 'info'
  const topIcon =
    latest.verdict === 'match'
      ? 'check'
      : latest.verdict === 'mismatch' || latest.decision === 'unscorable'
        ? 'alert'
        : 'sparkles'
  const nonZero = Array.isArray(latest.candidates)
    ? latest.candidates
        .filter((c) => typeof c?.probability === 'number' && Math.round(c.probability * 100) >= 1)
        .slice(0, 3)
    : []
  if (nonZero.length === 0) {
    const name = latest.topMatchLabel || latest.topMatch || (zh ? '无法判别' : 'Unscorable')
    return [
      {
        id: `board:${latest.id}`,
        text: name.slice(0, 80),
        value: ageStr || undefined,
        detail: `${latest.usedOutputs}/3 ${zh ? '样本' : 'samples'}`,
        tone: topTone,
        icon: topIcon,
        open: { view: 'probe', params: { recordId: latest.id } },
      },
    ]
  }
  return nonZero.map((c, idx) => {
    const pctNum = Math.round(c.probability * 100)
    const label = String(c.label || c.display_name || c.model)
    return {
      id: `board:${latest.id}:${idx}`,
      text: label.slice(0, 80),
      value: `${pctNum}%`,
      detail:
        idx === 0
          ? [ageStr, `${latest.usedOutputs}/3 ${zh ? '样本' : 'samples'}`].filter(Boolean).join(' · ')
          : c.family || undefined,
      tone: idx === 0 ? topTone : 'neutral',
      icon: idx === 0 ? topIcon : 'tag',
      progress: pctNum,
      open: { view: 'probe', params: { recordId: latest.id } },
    }
  })
}

/**
 * Format the separate statusbar probe trigger button with 2-step confirmation (never navigates away).
 * @param {any[]} history
 * @param {{ id?: string; agent?: string; model?: string | null; effort?: string | null } | undefined} session
 * @param {string} locale
 * @returns {(import('@kettuai/plugin-api').SlotItem & { refreshSeconds?: number }) | null}
 */
function buildStatusbarTriggerItem(history, session, locale) {
  if (!session?.agent) return null
  const zh = String(locale ?? '').startsWith('zh')
  if (activeRun) {
    return {
      id: 'trigger-cancel',
      text: zh ? '取消' : 'Cancel',
      detail: zh ? '点击原地取消当前探测' : 'Click to cancel the active probe',
      tone: 'danger',
      icon: 'alert',
      refreshSeconds: 15,
    }
  }
  const sid = String(session.id ?? '')
  const confirm = sid ? pendingTriggerConfirm.get(sid) : null
  const shortName = formatSessionShortLabel(session)
  if (confirm && confirm.expiresAt > Date.now()) {
    return {
      id: 'trigger-confirm',
      text: zh ? '确认?' : 'Confirm?',
      detail: zh ? `再次点击后台探测 ${shortName}` : `Click again to probe ${shortName}`,
      tone: 'warning',
      icon: 'alert',
      refreshSeconds: 15,
    }
  }
  const latest = findLatestForSession(history, session)
  return {
    id: 'trigger-arm',
    text: latest ? (zh ? '重测' : 'Re-probe') : (zh ? '探测' : 'Probe'),
    detail: zh ? `后台探测 ${shortName}` : `Probe ${shortName} in background`,
    tone: latest ? 'neutral' : 'info',
    icon: 'play',
    refreshSeconds: 30,
  }
}

/**
 * Push per-session status + trigger updates without setting a global cross-session override.
 * @param {any[]} history
 * @param {string} locale
 */
async function refreshSessionStatusbars(history, locale) {
  try {
    const res = await kettu.call('sessions.list', { limit: 25 })
    const sessions = Array.isArray(res?.sessions) ? res.sessions : Array.isArray(res) ? res : []
    await Promise.all(
      sessions.flatMap((s) => {
        if (!s?.id) return []
        const refreshSeconds = activeRun ? 15 : 30
        const statusItem = buildStatusbarItem(history, s, locale)
        const triggerItem = buildStatusbarTriggerItem(history, s, locale)
        const boardItems = buildBoardStatusItems(history, s, locale)
        return [
          kettu
            .call('ui.setItem', 'model-probe-status', statusItem, { session: s.id, refreshSeconds })
            .catch(() => {}),
          kettu
            .call('ui.setItem', 'model-probe-trigger', triggerItem, { session: s.id, refreshSeconds })
            .catch(() => {}),
          kettu
            .call('ui.setItem', 'model-probe-board', boardItems.length ? boardItems : null, {
              session: s.id,
              refreshSeconds: activeRun ? 15 : 60,
            })
            .catch(() => {}),
        ]
      }),
    )
  } catch {
    // Ignore when sessions.list is unavailable
  }
}

// ============================================================================
// 7. Dual Probing Channels (Provider via models.ask & Agent via scratch sessions)
// ============================================================================

/**
 * Emit live progress of the active run to the custom UI.
 */
function stripTraceForUi(record) {
  if (!record || typeof record !== 'object') return record
  const { trace: _trace, ...rest } = record
  return rest
}

function broadcastRunProgress() {
  if (!activeRun) return
  postToUi({
    type: 'probe:progress',
    runId: activeRun.runId,
    channel: activeRun.channel,
    concurrency: activeRun.concurrency || 'parallel',
    hostId: activeRun.hostId,
    targetLabel: activeRun.targetLabel,
    declaredModel: activeRun.declaredModel,
    startedAt: activeRun.startedAt,
    channels: activeRun.channels,
  })
}

/**
 * Run a single Provider prompt via models.ask with streaming delta tracking.
 * @param {string} runId
 * @param {number} index
 * @param {string} providerId
 * @param {string} modelId
 * @param {{ expected_count: number; prompt: string }} promptSpec
 */
async function runProviderChannel(runId, index, providerId, modelId, promptSpec) {
  const streamId = `mp-${runId}-${index}`.slice(0, 100)
  const streamState = {
    channelIndex: index,
    text: '',
    expected: promptSpec.expected_count,
    runId,
    lastNotify: 0,
  }
  activeModelStreams.set(streamId, streamState)
  if (activeRun && activeRun.runId === runId) {
    activeRun.channels[index].state = 'requesting'
    broadcastRunProgress()
  }

  let timerId = null
  try {
    // Match aimodeltester.com's max_tokens: 8192 so reasoning models (e.g. GLM-5.3, DeepSeek)
    // have headroom for thinking tokens plus ~320 output integers without premature truncation.
    const askPromise = kettu.call('models.ask', {
      provider: providerId,
      model: modelId || undefined,
      prompt: promptSpec.prompt,
      maxTokens: 8192,
      stream: true,
      id: streamId,
    })
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => reject(new Error('Provider request timed out (180s).')), PROVIDER_ASK_TIMEOUT_MS)
    })
    const answer = /** @type {import('@kettuai/plugin-api').ModelAnswer} */ (
      await Promise.race([askPromise, timeoutPromise])
    )
    const text = answer.text || streamState.text
    const nums = extractNumbers(text)
    if (activeRun && activeRun.runId === runId) {
      activeRun.channels[index].state = 'done'
      activeRun.channels[index].numbers = nums.length
      broadcastRunProgress()
    }
    return {
      text,
      expected_count: promptSpec.expected_count,
      actualModel: answer.model ?? modelId,
      truncated: Boolean(answer.truncated),
      outputTokens: answer.usage?.output ?? null,
      error: null,
    }
  } catch (err) {
    const message = String(err instanceof Error ? err.message : err)
    if (activeRun && activeRun.runId === runId) {
      activeRun.channels[index].state = 'error'
      activeRun.channels[index].error = message
      broadcastRunProgress()
    }
    return {
      text: streamState.text,
      expected_count: promptSpec.expected_count,
      actualModel: modelId,
      truncated: false,
      outputTokens: null,
      error: message,
    }
  } finally {
    if (timerId !== null) clearTimeout(timerId)
    activeModelStreams.delete(streamId)
  }
}

/**
 * Wait for a tracked Agent scratch session to finish its current turn.
 * @param {string} sessionId
 * @param {string} runId
 * @param {number} index
 * @param {number} expected
 * @param {'init' | 'probe'} phase
 */
function waitForAgentTurn(sessionId, runId, index, expected, phase) {
  return new Promise((resolve, reject) => {
    /** @type {any} */
    let timeoutId = null
    /** @type {any} */
    let pollId = null
    let settled = false

    const cleanup = () => {
      settled = true
      if (timeoutId !== null) clearTimeout(timeoutId)
      if (pollId !== null) clearTimeout(pollId)
      activeAgentSessions.delete(sessionId)
    }

    const done = (/** @type {{ outcome: string }} */ val) => {
      if (settled) return
      cleanup()
      resolve(val)
    }

    activeAgentSessions.set(sessionId, {
      runId,
      channelIndex: index,
      expected,
      text: '',
      phase,
      resolve: done,
      lastNotify: 0,
    })

    // Safety poll every 5s via setTimeout (QuickJS sandbox provides setTimeout/clearTimeout)
    const schedulePoll = () => {
      if (settled) return
      pollId = setTimeout(async () => {
        if (settled) return
        if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
          cleanup()
          reject(new Error('Probe cancelled.'))
          return
        }
        try {
          const info = await kettu.call('sessions.get', sessionId)
          if (info.state === 'idle' || info.state === 'error' || info.state === 'closed') {
            done({ outcome: info.state === 'error' ? 'error' : 'end_turn' })
            return
          }
        } catch {
          // Ignore transient get errors
        }
        schedulePoll()
      }, 5000)
    }
    schedulePoll()

    timeoutId = setTimeout(() => {
      if (settled) return
      cleanup()
      reject(new Error('Agent session timed out (180s).'))
    }, AGENT_TURN_TIMEOUT_MS)
  })
}

/**
 * Cleanly stop (if still running) and archive a temporary scratch session.
 * @param {string} sessionId
 */
/**
 * Cleanly stop (if still running) and archive a temporary scratch session (local or paired remote host).
 * @param {string} sessionId
 * @param {string} [hostId]
 */
async function cleanupScratchSession(sessionId, hostId) {
  const isRemote = Boolean(hostId && hostId !== 'local')
  try {
    if (isRemote) {
      await kettu.call('tools.call', 'stop_session', { id: sessionId, host: hostId }).catch(() => {})
      await kettu.call('tools.call', 'archive_session', { id: sessionId, host: hostId }).catch(() => {})
      return
    }
    const info = await kettu.call('sessions.get', sessionId).catch(() => null)
    if (info && (info.state === 'running' || info.state === 'starting' || info.state === 'awaiting_permission')) {
      await kettu.call('sessions.stop', { id: sessionId }).catch(() => {})
    }
    await kettu.call('sessions.archive', { id: sessionId }).catch(() => {})
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Parse session status & latest reply text from Kettu's `get_session` tool result.
 * @param {any} toolRes
 * @returns {{ running: boolean; failed: boolean; reply: string; model: string | null }}
 */
function parseGetSessionResult(toolRes) {
  if (!toolRes || toolRes.failed) {
    return { running: false, failed: true, reply: '', model: null }
  }
  const data = toolRes.data
  if (data && typeof data === 'object') {
    const st = String(data.state ?? data.status ?? '').toLowerCase()
    const reply = String(data.latestReply ?? data.lastReply ?? data.reply ?? '')
    return {
      running: st === 'running' || st === 'starting' || st === 'working',
      failed: st === 'error' || st === 'failed',
      reply,
      model: typeof data.model === 'string' ? data.model : null,
    }
  }
  const text = String(toolRes.text ?? '')
  const firstLine = text.split(/\r?\n/)[0] || ''
  const running = /\b(?:running|starting|working)\b/i.test(firstLine)
  const failed = /\b(?:error|failed)\b/i.test(firstLine) && !running
  const modelMatch = firstLine.match(/\bon\s+[^(,]+\(([^)]+)\)/i)
  let reply = ''
  const replyMarkers = [
    /(?:^|\r?\n)(?:Latest reply|Last reply|Assistant|Reply):\s*\r?\n?([\s\S]+)$/i,
    /\r?\n\r?\n([\s\S]+)$/,
  ]
  for (const re of replyMarkers) {
    const m = text.match(re)
    if (m && m[1] && m[1].trim()) {
      reply = m[1].trim()
      break
    }
  }
  return { running, failed, reply, model: modelMatch ? modelMatch[1].trim() : null }
}

/**
 * Poll a paired remote host session via `get_session` until its turn completes, then extract final text.
 * @param {string} sessionId
 * @param {string} hostId
 * @param {string} runId
 * @param {number} index
 * @param {number} expected
 */
async function waitAndReadRemoteSession(sessionId, hostId, runId, index, expected) {
  const deadline = Date.now() + AGENT_TURN_TIMEOUT_MS
  let latestReply = ''
  let actualModel = null
  let sawCompletion = false
  let consecutiveFailures = 0

  while (Date.now() < deadline) {
    if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
      throw new Error('Probe cancelled.')
    }
    const res = await kettu
      .call('tools.call', 'get_session', { id: sessionId, host: hostId, reply_limit: 16000 })
      .catch(() => null)
    if (res && !res.failed) {
      consecutiveFailures = 0
      const parsed = parseGetSessionResult(res)
      if (parsed.model) actualModel = parsed.model
      if (parsed.reply) {
        latestReply = parsed.reply
        if (activeRun && activeRun.runId === runId) {
          activeRun.channels[index].state = 'streaming'
          activeRun.channels[index].numbers = extractNumbers(latestReply).length
          broadcastRunProgress()
        }
      }
      if (!parsed.running) {
        sawCompletion = true
        break
      }
    } else {
      consecutiveFailures++
      if (consecutiveFailures >= 6) {
        throw new Error(res?.text || 'Remote host became unreachable while polling session.')
      }
    }
    await new Promise((r) => setTimeout(r, 2500))
  }

  if (!sawCompletion) {
    throw new Error('Remote agent session timed out (180s).')
  }

  // Fallback to read_session_history if get_session didn't include enough numbers
  if (extractNumbers(latestReply).length < Math.max(80, Math.ceil(expected * 0.55))) {
    const histRes = await kettu
      .call('tools.call', 'read_session_history', { id: sessionId, host: hostId, limit: 2 })
      .catch(() => null)
    if (histRes && !histRes.failed && histRes.text) {
      if (extractNumbers(histRes.text).length > extractNumbers(latestReply).length) {
        latestReply = histRes.text
      }
    }
  }

  return { text: latestReply, actualModel }
}

/**
 * Extract the created session id from Kettu's `start_session` tool result.
 * @param {any} toolRes
 * @returns {string}
 */
function extractStartedSessionId(toolRes) {
  if (!toolRes || toolRes.failed) return ''
  const data = toolRes.data
  if (data && typeof data === 'object') {
    const direct = data.id ?? data.sessionId ?? data.session?.id
    if (typeof direct === 'string' && direct.trim()) return direct.trim()
  }
  const text = String(toolRes.text ?? '')
  try {
    const parsed = JSON.parse(text)
    const id = parsed?.id ?? parsed?.sessionId ?? parsed?.session?.id
    if (typeof id === 'string' && id.trim()) return id.trim()
  } catch {
    // Plain-text response
  }
  const patterns = [
    /"(?:session_?id|id)"\s*:\s*"([^"]+)"/i,
    /\b(?:session(?:\s+id)?|id)\s*[:=]\s*([A-Za-z0-9_~.-]{4,80})/i,
    /\bstarted\s+session\s+([A-Za-z0-9_~.-]{4,80})/i,
    /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i,
    /\b(sess[-_][A-Za-z0-9_-]{1,64})\b/i,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m && m[1]) return m[1].trim()
  }
  return ''
}

/**
 * Run a single Agent prompt inside a clean temporary scratch session, then archive it.
 * Uses Kettu's `start_session` tool directly when available so `agent` (including account),
 * `model`, and `effort` apply cleanly on Turn 1; falls back to `sessions.start` + `sessions.setAgent`.
 * @param {string} runId
 * @param {number} index
 * @param {string} agentId
 * @param {string} modelOverride
 * @param {string} effortOverride
 * @param {{ expected_count: number; prompt: string }} promptSpec
 */
async function runAgentChannel(runId, index, agentId, modelOverride, effortOverride, promptSpec, hostId = 'local') {
  let sessionId = ''
  const isRemote = Boolean(hostId && hostId !== 'local')
  try {
    if (activeRun && activeRun.runId === runId) {
      activeRun.channels[index].state = 'starting'
      activeRun.channels[index].numbers = 0
      activeRun.channels[index].error = null
      broadcastRunProgress()
    }

    const cleanModel = String(modelOverride ?? '').trim()
    const cleanEffort = String(effortOverride ?? '').trim()
    const title = `[Model Probe] #${index + 1}`
    let actualModel = cleanModel
    let text = ''

    if (isRemote) {
      const directRes = await kettu.call('tools.call', 'start_session', {
        host: hostId,
        agent: agentId,
        project: null,
        title,
        prompt: promptSpec.prompt,
        report: false,
        ...(cleanModel ? { model: cleanModel } : {}),
        ...(cleanEffort ? { effort: cleanEffort } : {}),
      })
      const directId = extractStartedSessionId(directRes)
      if (!directId) {
        throw new Error(directRes?.text || 'Failed to start remote probe session.')
      }
      sessionId = directId
      if (activeRun && activeRun.runId === runId) {
        activeRun.sessionIds.add(sessionId)
        activeRun.channels[index].sessionId = sessionId
        activeRun.channels[index].state = 'streaming'
        broadcastRunProgress()
      }
      const remoteResult = await waitAndReadRemoteSession(
        sessionId,
        hostId,
        runId,
        index,
        promptSpec.expected_count,
      )
      text = remoteResult.text
      if (!actualModel && remoteResult.actualModel) actualModel = remoteResult.actualModel
    } else {
      let usedDirectStart = false

      // Path A: tools.call('start_session') supports exact agent account + model + effort in 1 clean turn
      const directRes = await kettu
        .call('tools.call', 'start_session', {
          agent: agentId,
          project: null,
          title,
          prompt: promptSpec.prompt,
          report: false,
          ...(cleanModel ? { model: cleanModel } : {}),
          ...(cleanEffort ? { effort: cleanEffort } : {}),
        })
        .catch(() => null)

      const directId = extractStartedSessionId(directRes)
      if (directId) {
        sessionId = directId
        usedDirectStart = true
        if (activeRun && activeRun.runId === runId) {
          activeRun.sessionIds.add(sessionId)
          activeRun.channels[index].sessionId = sessionId
          activeRun.channels[index].state = 'streaming'
          broadcastRunProgress()
        }
        const info = await kettu.call('sessions.get', sessionId).catch(() => null)
        if (info?.model) actualModel = info.model
        if (!info || info.state === 'running' || info.state === 'starting') {
          await waitForAgentTurn(sessionId, runId, index, promptSpec.expected_count, 'probe')
        }
      }

      // Path B: fallback via sessions.start (+ sessions.setAgent when model/effort override needed)
      if (!usedDirectStart) {
        const wantOverride = Boolean(cleanModel || cleanEffort)
        const initialPrompt = wantOverride ? 'Reply with OK.' : promptSpec.prompt
        const started = await kettu.call('sessions.start', {
          agent: agentId,
          title,
          prompt: initialPrompt,
        })
        sessionId = started.id
        if (activeRun && activeRun.runId === runId) {
          activeRun.sessionIds.add(sessionId)
          activeRun.channels[index].sessionId = sessionId
          activeRun.channels[index].state = wantOverride ? 'configuring' : 'streaming'
          broadcastRunProgress()
        }

        actualModel = started.model ?? cleanModel

        if (wantOverride) {
          if (started.state === 'running' || started.state === 'starting') {
            await waitForAgentTurn(sessionId, runId, index, promptSpec.expected_count, 'init')
          }
          if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
            throw new Error('Probe cancelled.')
          }
          const updated = await kettu.call('sessions.setAgent', {
            id: sessionId,
            ...(cleanModel ? { model: cleanModel } : {}),
            ...(cleanEffort ? { effort: cleanEffort } : {}),
          })
          actualModel = updated.model ?? cleanModel
          if (activeRun && activeRun.runId === runId) {
            activeRun.channels[index].state = 'streaming'
            broadcastRunProgress()
          }
          await kettu.call('sessions.send', { id: sessionId, text: promptSpec.prompt })
          await waitForAgentTurn(sessionId, runId, index, promptSpec.expected_count, 'probe')
        } else if (started.state === 'running' || started.state === 'starting') {
          await waitForAgentTurn(sessionId, runId, index, promptSpec.expected_count, 'probe')
        }
      }

      const readRes = await kettu.call('sessions.read', { id: sessionId, limit: 5 })
      const lastTurn = readRes.turns[readRes.turns.length - 1]
      text = lastTurn?.assistant ?? ''

      if (!actualModel) {
        const latestInfo = await kettu.call('sessions.get', sessionId).catch(() => null)
        if (latestInfo?.model) actualModel = latestInfo.model
      }
    }

    const nums = extractNumbers(text)
    if (activeRun && activeRun.runId === runId) {
      activeRun.channels[index].state = 'done'
      activeRun.channels[index].numbers = nums.length
      broadcastRunProgress()
    }
    return {
      text,
      expected_count: promptSpec.expected_count,
      actualModel,
      truncated: false,
      outputTokens: null,
      error: null,
    }
  } catch (err) {
    const message = String(err instanceof Error ? err.message : err)
    if (activeRun && activeRun.runId === runId) {
      activeRun.channels[index].state = 'error'
      activeRun.channels[index].error = message
      broadcastRunProgress()
    }
    return {
      text: '',
      expected_count: promptSpec.expected_count,
      actualModel: modelOverride,
      truncated: false,
      outputTokens: null,
      error: message,
    }
  } finally {
    if (sessionId) {
      await cleanupScratchSession(sessionId, hostId)
    }
  }
}

/**
 * Build compact trace payload for optional manual upload to aimodeltester.com/api/fingerprint-results.
 * @param {string | null} detectorSha
 * @param {Array<{ text: string; expected_count: number }>} samples
 * @param {any} analysis
 */
function buildShareTrace(detectorSha, samples, analysis) {
  return {
    detectorSha: detectorSha ?? '',
    samples: samples.map((sample, idx) => {
      /** @type {number[]} */
      const numbers = []
      let truncated = false
      for (const match of String(sample.text ?? '').matchAll(/-?\d+/g)) {
        if (numbers.length === 2048) {
          truncated = true
          break
        }
        const val = Number(match[0])
        if (Number.isSafeInteger(val)) numbers.push(val)
        else truncated = true
      }
      const scored = analysis.diagnostics[idx]?.accepted
        ? capNumbers(extractNumbers(sample.text), sample.expected_count)
        : []
      return {
        expectedCount: sample.expected_count,
        numbers,
        truncated,
        scoredNumbers: scored,
      }
    }),
  }
}

/**
 * Cancel any currently active probe run and clean up scratch sessions.
 */
async function cancelActiveProbe() {
  if (!activeRun) return
  activeRun.cancelled = true
  const sessions = [...activeRun.sessionIds]
  const procIds = [...(activeRun.processIds ?? [])]
  const hostId = activeRun.hostId
  for (const [sid, entry] of activeAgentSessions.entries()) {
    if (entry.runId === activeRun.runId) {
      entry.resolve({ outcome: 'cancelled' })
      activeAgentSessions.delete(sid)
    }
  }
  for (const [pid, entry] of activeProcesses.entries()) {
    if (entry.runId === activeRun.runId) {
      entry.done = true
      entry.resolve({ exitCode: null, signal: 'CANCELLED', stdout: entry.stdout, stderr: entry.stderr, cancelled: true })
      activeProcesses.delete(pid)
    }
  }
  await Promise.all([
    ...sessions.map((sid) => cleanupScratchSession(sid, hostId)),
    ...procIds.map((pid) => kettu.call('process.kill', { id: pid }).catch(() => {})),
  ])
  activeRun = null
  await postToUi({ type: 'probe:cancelled' })
  const history = await loadHistory()
  const locale = await kettu.call('app.locale').catch(() => 'en')
  await refreshSessionStatusbars(history, locale)
}

/**
 * Execute a full 3-channel behavioral fingerprint probe (Provider or local/remote Agent mode, parallel or serial).
 * @param {{ channel: 'provider' | 'agent'; concurrency?: 'parallel' | 'serial'; hostId?: string; hostName?: string; providerId?: string; providerName?: string; agentId?: string; agentName?: string; model?: string; effort?: string; expectedModel?: string }} req
 */
async function startProbe(req) {
  const toastOnComplete = Boolean(req.toastOnComplete)
  if (activeRun) {
    throw new Error('A probe is already running. Cancel it first.')
  }

  const channel = req.channel === 'agent' ? 'agent' : 'provider'
  const concurrency = req.concurrency === 'serial' ? 'serial' : 'parallel'
  const hostId = channel === 'agent' && req.hostId ? String(req.hostId).trim() : 'local'
  const isRemoteHost = hostId !== 'local'
  const hostName = String(req.hostName ?? '').trim()
  const providerId = String(req.providerId ?? '').trim()
  const agentId = String(req.agentId ?? '').trim()
  const declaredModel = String(req.model ?? '').trim()
  const declaredEffort = channel === 'agent' ? String(req.effort ?? '').trim() : ''
  const manualExpectedModel = String(req.expectedModel ?? '').trim()

  if (channel === 'provider' && !providerId) {
    throw new Error('Select a Model Provider first.')
  }
  if (channel === 'agent' && !agentId) {
    throw new Error('Select an Agent first.')
  }

  // If LOCAL Agent selected a `kettu-provider:<id>/<model>` model with default effort,
  // route silently through models.ask so zero temporary sessions are created!
  let silentRoute = null
  if (channel === 'agent' && !isRemoteHost && declaredModel.startsWith('kettu-provider:')) {
    const providers = targetsCache?.providers ?? (await kettu.call('providers.list').catch(() => []))
    silentRoute = resolveSilentProviderRoute(declaredModel, declaredEffort, providers)
  }

  const runId = await kettu.call('random.bytes', 6).catch(() => String(Date.now()))
  const prompts = generateProbePrompts(3)
  const effortSuffix = declaredEffort ? ` [${declaredEffort}]` : ''
  const hostPrefix = isRemoteHost ? `[${hostName || hostId}] ` : ''
  const targetLabel =
    channel === 'provider'
      ? `${req.providerName || providerId} / ${declaredModel || 'default'}`
      : `${hostPrefix}${req.agentName || agentId}${declaredModel ? ` / ${declaredModel}` : ''}${effortSuffix}`

  activeRun = {
    runId,
    channel,
    concurrency,
    hostId,
    targetLabel,
    declaredModel,
    startedAt: Date.now(),
    cancelled: false,
    channels: prompts.map((p, idx) => ({
      index: idx,
      state: 'pending',
      numbers: 0,
      expected: p.expected_count,
      error: null,
    })),
    sessionIds: new Set(),
    processIds: new Set(),
    finish: () => {},
  }

  broadcastRunProgress()
  const locale = await kettu.call('app.locale').catch(() => 'en')
  await refreshSessionStatusbars(await loadHistory(), locale)

  try {
    // Load reference library concurrently with sampling so total latency is minimized
    const libPromise = ensureLibraryLoaded({ force: false })
    const eligibleHeadless =
      channel === 'agent' &&
      !isRemoteHost &&
      !silentRoute &&
      !declaredModel.startsWith('kettu-provider:') &&
      !req.forceSession &&
      canUseHeadlessCli(agentId)

    const headlessCaps = eligibleHeadless
      ? await probeHeadlessCliCapabilities(agentId, await getHostEnvInfo())
      : null
    if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
      return null
    }
    const useHeadlessCli = Boolean(eligibleHeadless && headlessCaps?.available)

    const runOne = async (/** @type {{ expected_count: number; prompt: string }} */ spec, /** @type {number} */ idx) => {
      if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
        return { text: '', expected_count: spec.expected_count, error: 'Cancelled' }
      }
      let out
      if (channel === 'provider') {
        out = await runProviderChannel(runId, idx, providerId, declaredModel, spec)
      } else if (silentRoute) {
        out = await runProviderChannel(runId, idx, silentRoute.providerId, silentRoute.modelId, spec)
      } else if (useHeadlessCli) {
        out = await runHeadlessCliChannel(runId, idx, agentId, declaredModel, declaredEffort, spec, headlessCaps)
        if (out?.shouldFallback && activeRun && activeRun.runId === runId && !activeRun.cancelled) {
          cliCapsCache.set(String(agentId ?? '').trim(), {
            ts: Date.now(),
            caps: { ...(headlessCaps || {}), available: false },
          })
          console.warn(
            `[model-probe] headless CLI fallback -> session (agent=${agentId}, model=${declaredModel || 'default'}): ${out.error || 'unavailable'}`,
          )
          out = await runAgentChannel(runId, idx, agentId, declaredModel, declaredEffort, spec, hostId)
        }
      } else {
        out = await runAgentChannel(runId, idx, agentId, declaredModel, declaredEffort, spec, hostId)
      }
      if (activeRun && activeRun.runId === runId && !activeRun.cancelled) {
        refreshSessionStatusbars(await loadHistory(), locale).catch(() => {})
      }
      return out
    }

    const runSamples = async () => {
      if (concurrency === 'serial') {
        const out = []
        for (let idx = 0; idx < prompts.length; idx++) {
          if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) break
          out.push(await runOne(prompts[idx], idx))
        }
        return out
      }
      return Promise.all(prompts.map((spec, idx) => runOne(spec, idx)))
    }

    const [lib, channelResults] = await Promise.all([libPromise, runSamples()])

    if (!activeRun || activeRun.runId !== runId || activeRun.cancelled) {
      return null
    }

    await postToUi({ type: 'probe:scoring', runId })

    const samples = channelResults.map((r) => ({ text: r.text, expected_count: r.expected_count }))
    const analysis = await analyzeOutputsAsync(samples, lib.detector, lib.modelsMap, { allowPartial: true })
    await yieldToHost()
    const colors =
      analysis.scored_sequences.length > 0 && lib.palette
        ? computeFingerprintColors(analysis.scored_sequences, lib.palette)
        : null

    const top5 = analysis.candidates.slice(0, 5)
    const resolvedModel =
      declaredModel || channelResults.find((r) => r.actualModel)?.actualModel || 'default'
    const sourceId = channel === 'provider' ? providerId : agentId
    const targetKey = makeTargetKey(channel, sourceId, resolvedModel, declaredEffort, hostId)
    const knownModels = getSupportedModelsList()
    const customRules = await loadMatchRules()
    const autoExpected = manualExpectedModel
      ? null
      : resolveExpectedReferenceModel(resolvedModel, knownModels, customRules)
    const expectedModelId = manualExpectedModel || autoExpected?.id || ''
    const expectedModelLabel = manualExpectedModel
      ? (knownModels.find((m) => m.id === manualExpectedModel)?.label ?? manualExpectedModel)
      : (autoExpected?.label ?? '')
    const expectedSource = manualExpectedModel ? 'manual' : autoExpected ? autoExpected.rule : 'raw'

    const topMatch = top5[0]?.model ?? ''
    const topMatchLabel = top5[0]?.label ?? topMatch
    const topProbability = top5[0]?.probability ?? null
    const verdict = topMatch
      ? judgeDeclaredMatch(
          resolvedModel,
          topMatch,
          topMatchLabel,
          manualExpectedModel,
          knownModels,
          customRules,
        )
      : 'unknown'

    const record = {
      id: runId,
      createdAt: Date.now(),
      durationMs: Date.now() - activeRun.startedAt,
      channel,
      targetKey,
      hostId,
      hostName: isRemoteHost ? hostName || hostId : null,
      targetLabel:
        channel === 'provider'
          ? `${req.providerName || providerId} / ${resolvedModel}`
          : `${hostPrefix}${req.agentName || agentId} / ${resolvedModel}${declaredEffort ? ` [${declaredEffort}]` : ''}`,
      providerId: channel === 'provider' ? providerId : null,
      providerName: channel === 'provider' ? req.providerName || providerId : null,
      agentId: channel === 'agent' ? agentId : null,
      agentName: channel === 'agent' ? req.agentName || agentId : null,
      declaredModel: resolvedModel,
      expectedModel: expectedModelId || null,
      expectedModelLabel: expectedModelLabel || null,
      expectedSource,
      effort: declaredEffort || null,
      concurrency,
      silentRouted: Boolean(silentRoute),
      decision: analysis.decision,
      verdict,
      usedOutputs: analysis.used_outputs,
      topMatch,
      topMatchLabel,
      topProbability,
      candidates: top5,
      colors,
      diagnostics: analysis.diagnostics,
      sequence: analysis.sequence,
      detectorBuiltAt: analysis.detector_built_at,
      baseSha256: analysis.base_sha256,
      channelErrors: channelResults.map((r) => r.error),
      samplePreviews: channelResults.map((r, idx) => ({
        index: idx,
        textPreview: String(r.text ?? '').slice(0, 600),
        textLength: String(r.text ?? '').length,
        truncated: Boolean(r.truncated),
        outputTokens: r.outputTokens ?? null,
        error: r.error ?? null,
      })),
      shareUrl: null,
      trace: buildShareTrace(analysis.base_sha256, samples, analysis),
    }

    const history = await loadHistory()
    const nextHistory = [record, ...history].slice(0, MAX_HISTORY)
    await saveHistory(nextHistory)

    activeRun = null
    await postToUi({
      type: 'probe:complete',
      record: stripTraceForUi(record),
      history: nextHistory.map(stripTraceForUi),
    })
    await refreshSessionStatusbars(nextHistory, locale)
    if (toastOnComplete) {
      const zh = String(locale ?? '').startsWith('zh')
      const pctText =
        typeof record.topProbability === 'number' ? ` (${(record.topProbability * 100).toFixed(1)}%)` : ''
      const label = record.topMatchLabel || record.topMatch || (zh ? '无法判别' : 'Unscorable')
      const msgText = zh
        ? `探测完成：${label}${pctText} · ${record.usedOutputs}/3 样本`
        : `Probe complete: ${label}${pctText} · ${record.usedOutputs}/3 samples`
      await kettu.call('ui.toast', msgText).catch(() => {})
    }
    return record
  } catch (err) {
    const failedRun = activeRun && activeRun.runId === runId ? activeRun : null
    activeRun = null
    if (failedRun) {
      failedRun.cancelled = true
      const orphanHost = failedRun.hostId || 'local'
      const orphanSessions = Array.from(failedRun.sessionIds || [])
      const orphanProcs = Array.from(failedRun.processIds || [])
      for (const [sid, entry] of activeAgentSessions.entries()) {
        if (entry.runId === runId) {
          activeAgentSessions.delete(sid)
          entry.resolve({ cancelled: true })
        }
      }
      for (const [pid, entry] of activeProcesses.entries()) {
        if (entry.runId === runId) {
          activeProcesses.delete(pid)
          entry.done = true
          entry.resolve({ cancelled: true, exitCode: null, signal: 'SIGTERM', stdout: entry.stdout, stderr: entry.stderr })
        }
      }
      await Promise.all([
        ...orphanSessions.map((sid) => cleanupScratchSession(sid, orphanHost)),
        ...orphanProcs.map((pid) => kettu.call('process.kill', { id: pid }).catch(() => {})),
      ])
    }
    const message = String(err instanceof Error ? err.message : err)
    await postToUi({ type: 'probe:error', runId, error: message })
    const history = await loadHistory()
    await refreshSessionStatusbars(history, locale)
    if (toastOnComplete) {
      const zh = String(locale ?? '').startsWith('zh')
      await kettu.call('ui.toast', (zh ? `探测失败：${message}` : `Probe failed: ${message}`).slice(0, 280)).catch(() => {})
    }
    throw err
  }
}

/**
 * Manually upload a saved probe's numeric trace to aimodeltester.com/api/fingerprint-results
 * to generate a public share link. NEVER called automatically.
 * @param {string} recordId
 */
async function shareProbeRecord(recordId) {
  const history = await loadHistory()
  const idx = history.findIndex((h) => h.id === recordId)
  if (idx < 0) throw new Error('Probe record not found.')
  const record = history[idx]
  if (record.shareUrl) return { shareUrl: record.shareUrl, record }

  const payload = {
    mode: 'api',
    samples: record.usedOutputs,
    colors: record.colors ?? null,
    failure: null,
    trace: record.trace,
    candidates: (record.candidates ?? []).map((/** @type {any} */ c) => ({
      id: c.model,
      probability: c.probability,
    })),
  }

  const res = await kettu.call('network.fetch', SHARE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    timeoutMs: 25_000,
  })
  if (!isHttpOk(res.status)) {
    throw new Error(`aimodeltester.com returned HTTP ${res.status}`)
  }
  const parsed = JSON.parse(res.body)
  if (parsed.code !== 0 || !parsed.data?.id) {
    throw new Error(parsed.message || 'Share endpoint rejected the result.')
  }
  const shareUrl = `${AIMT_ORIGIN}/api-key-tester/result/${encodeURIComponent(String(parsed.data.id))}`
  record.shareUrl = shareUrl
  history[idx] = record
  await saveHistory(history)
  await postToUi({ type: 'probe:shared', recordId, shareUrl, history })
  return { shareUrl, record }
}

// ============================================================================
// 8. Fallback Declarative Page View (for clients without Custom View support)
// ============================================================================

/**
 * @param {string} locale
 * @returns {Promise<import('@kettuai/plugin-api').PageViewData>}
 */
async function buildFallbackPage(locale) {
  const zh = String(locale ?? '').startsWith('zh')
  const [history, meta] = await Promise.all([loadHistory(), loadStoredLibraryMeta()])
  const latest = history[0] ?? null

  /** @type {import('@kettuai/plugin-api').PageBlock[]} */
  const blocks = [
    {
      type: 'heading',
      text: zh ? '模型指纹探测' : 'Model Probe',
      subtitle: zh
        ? '基于 aimodeltester.com 同款数字行为指纹，在本地计算 Top 5 候选模型与置信度'
        : 'Local behavioral model fingerprinting powered by the aimodeltester.com reference bank',
    },
    {
      type: 'stats',
      items: [
        {
          label: zh ? '指纹库模型数' : 'Reference Models',
          value: meta?.modelCount ? String(meta.modelCount) : zh ? '未同步' : 'Not synced',
        },
        {
          label: zh ? '历史探测数' : 'Saved Probes',
          value: String(history.length),
        },
        {
          label: zh ? '最近匹配' : 'Latest Top Match',
          value: latest?.topMatchLabel || latest?.topMatch || '—',
          tone:
            latest?.verdict === 'mismatch'
              ? 'warning'
              : latest?.verdict === 'match'
                ? 'success'
                : 'neutral',
        },
      ],
    },
    {
      type: 'buttons',
      actions: [
        {
          id: 'sync-library',
          label: zh ? '同步指纹库' : 'Sync Library',
          icon: 'reload',
        },
      ],
    },
  ]

  if (!history.length) {
    blocks.push({
      type: 'empty',
      icon: 'sparkles',
      title: zh ? '暂无探测记录' : 'No probes yet',
      description: zh
        ? '在桌面端或支持自定义视图的浏览器中可交互式运行 Provider / Agent 并发探测并查看 12×12 彩色指纹。'
        : 'Open on desktop or browser to run interactive Provider / Agent probes and view 12×12 fingerprint color maps.',
    })
  } else {
    blocks.push({
      type: 'table',
      title: zh ? '历史探测记录' : 'Probe History',
      columns: [
        { key: 'target', label: zh ? '目标模型' : 'Target' },
        { key: 'match', label: zh ? 'Top 1 实测匹配' : 'Top Match' },
        { key: 'conf', label: zh ? '置信度' : 'Confidence', align: 'right' },
        { key: 'samples', label: zh ? '有效样本' : 'Samples', align: 'right' },
      ],
      rows: history.slice(0, 20).map((item) => ({
        id: item.id,
        cells: {
          target: item.targetLabel,
          match: item.topMatchLabel || item.topMatch || '—',
          conf:
            typeof item.topProbability === 'number'
              ? `${(item.topProbability * 100).toFixed(1)}%`
              : item.decision,
          samples: `${item.usedOutputs}/3`,
        },
      })),
    })
  }

  return { blocks }
}

// ============================================================================
// 9. Top-Level Kettu Event Listeners
// ============================================================================

// Live streaming deltas from models.ask (Provider mode)
kettu.on('models.delta', ({ id, text }) => {
  const entry = activeModelStreams.get(id)
  if (!entry || !activeRun || activeRun.runId !== entry.runId || activeRun.cancelled) return
  entry.text += text
  const now = Date.now()
  if (now - entry.lastNotify >= 150) {
    entry.lastNotify = now
    const count = extractNumbers(entry.text).length
    activeRun.channels[entry.channelIndex].state = 'streaming'
    activeRun.channels[entry.channelIndex].numbers = count
    broadcastRunProgress()
  }
})

// Live output chunks from temporary Agent scratch sessions
kettu.on('session.output', (event) => {
  const entry = activeAgentSessions.get(event.sessionId)
  if (!entry || entry.phase !== 'probe' || !activeRun || activeRun.runId !== entry.runId) return
  for (const chunk of event.chunks ?? []) {
    if (chunk.kind === 'text' && chunk.text) {
      entry.text += chunk.text
    }
  }
  const now = Date.now()
  if (now - entry.lastNotify >= 150) {
    entry.lastNotify = now
    activeRun.channels[entry.channelIndex].state = 'streaming'
    activeRun.channels[entry.channelIndex].numbers = extractNumbers(entry.text).length
    broadcastRunProgress()
  }
})

// Turn completion for temporary Agent scratch sessions
kettu.on('session.turnEnded', ({ session, outcome }) => {
  const entry = activeAgentSessions.get(session.id)
  if (!entry) return
  entry.resolve({ outcome })
})

// Live stdout/stderr streaming & completion events for 0-session headless CLI probes
kettu.on('process.output', ({ id, stream, text }) => {
  const entry = activeProcesses.get(id)
  if (!entry) {
    let early = earlyProcessEvents.get(id)
    if (!early) {
      if (earlyProcessEvents.size >= 32) {
        const oldest = earlyProcessEvents.keys().next().value
        if (oldest !== undefined) earlyProcessEvents.delete(oldest)
      }
      early = { stdout: '', stderr: '' }
      earlyProcessEvents.set(id, early)
    }
    if (stream === 'stderr') early.stderr += String(text ?? '')
    else early.stdout += String(text ?? '')
    return
  }
  if (entry.done) return
  if (stream === 'stderr') {
    entry.stderr += String(text ?? '')
    return
  }
  entry.stdout += String(text ?? '')
  const now = Date.now()
  if (activeRun && activeRun.runId === entry.runId && now - (entry.lastNotify || 0) >= 150) {
    entry.lastNotify = now
    activeRun.channels[entry.channelIdx].state = 'streaming'
    activeRun.channels[entry.channelIdx].numbers = extractNumbers(entry.stdout).length
    broadcastRunProgress()
  }
})

kettu.on('process.exit', ({ id, exitCode, signal }) => {
  const entry = activeProcesses.get(id)
  if (!entry) {
    let early = earlyProcessEvents.get(id)
    if (!early) {
      if (earlyProcessEvents.size >= 32) {
        const oldest = earlyProcessEvents.keys().next().value
        if (oldest !== undefined) earlyProcessEvents.delete(oldest)
      }
      early = { stdout: '', stderr: '' }
      earlyProcessEvents.set(id, early)
    }
    early.exited = { exitCode, signal }
    return
  }
  if (entry.done) return
  entry.done = true
  activeProcesses.delete(id)
  entry.resolve({ exitCode, signal, stdout: entry.stdout, stderr: entry.stderr })
})

// If a temporary Agent session stalls on error/permission, abort waiting promptly
kettu.on('session.needsUser', ({ session, reason }) => {
  const entry = activeAgentSessions.get(session.id)
  if (!entry) return
  if (reason === 'error') {
    entry.resolve({ outcome: 'error' })
  }
})

// Custom view RPC bridge
kettu.on('ui.message', async ({ message, frame, params }) => {
  const msg = /** @type {any} */ (message)
  if (!msg || typeof msg !== 'object') return

  if (msg.type === 'init') {
    const [cachedTargets, history, meta, matchRules] = await Promise.all([
      loadCachedTargets(),
      loadHistory(),
      loadStoredLibraryMeta(),
      loadMatchRules(),
    ])
    const targets = cachedTargets ?? (await discoverTargets())
    const prefill = pendingPrefill ?? (params?.mode || params?.agent || params?.recordId ? {
      mode: params.mode === 'agent' ? 'agent' : 'provider',
      agent: params.agent || undefined,
      model: params.model || undefined,
      effort: params.effort || undefined,
      autostart: params.autostart === '1',
      recordId: params.recordId || undefined,
    } : null)
    pendingPrefill = null

    await postToUi(
      {
        type: 'state:init',
        targets,
        history: history.map(stripTraceForUi),
        libraryMeta: meta,
        libraryModels: getSupportedModelsList(),
        matchRules,
        libraryLoaded: Boolean(loadedDetector),
        activeRun: activeRun
          ? {
              runId: activeRun.runId,
              channel: activeRun.channel,
              concurrency: activeRun.concurrency || 'parallel',
              targetLabel: activeRun.targetLabel,
              startedAt: activeRun.startedAt,
              channels: activeRun.channels.map((c) => ({
                index: c.index,
                state: c.state,
                numbers: c.numbers,
                expected: c.expected,
                error: c.error,
              })),
            }
          : null,
        prefill,
      },
      { frame },
    )

    // If we answered instantly from cache, refresh targets silently in background
    if (cachedTargets) {
      discoverTargets()
        .then((fresh) => {
          if (JSON.stringify(fresh) !== JSON.stringify(cachedTargets)) {
            postToUi({ type: 'targets:updated', targets: fresh }, { frame })
          }
        })
        .catch(() => {})
    }
    return
  }

  if (msg.type === 'targets:refresh') {
    const targets = await discoverTargets()
    await postToUi({ type: 'targets:updated', targets }, { frame })
    return
  }

  if (msg.type === 'host:agents') {
    const hostId = typeof msg.hostId === 'string' && msg.hostId ? msg.hostId : 'local'
    const agents = await discoverHostAgents(hostId)
    if (targetsCache) {
      targetsCache.agentsByHost = { ...(targetsCache.agentsByHost ?? {}), [hostId]: agents }
      kettu.call('storage.set', STORAGE_TARGETS, targetsCache).catch(() => {})
    }
    await postToUi({ type: 'host:agents', hostId, agents }, { frame })
    return
  }

  if (msg.type === 'library:sync') {
    await ensureLibraryLoaded({ force: Boolean(msg.force) })
    return
  }

  if (msg.type === 'library:models') {
    await loadStoredLibraryMeta()
    let models = getSupportedModelsList()
    if (models.length === 0 || msg.force) {
      await fetchModelsMetadata()
      models = getSupportedModelsList()
      if (models.length > 0) {
        libraryMeta = {
          builtAt: libraryMeta?.builtAt ?? null,
          syncedAt: libraryMeta?.syncedAt ?? null,
          modelCount: libraryMeta?.modelCount || models.length,
          baseSha256: libraryMeta?.baseSha256 ?? null,
          cachedOnDisk: Boolean(libraryMeta?.cachedOnDisk),
        }
        await kettu
          .call('storage.set', STORAGE_META, { ...libraryMeta, modelsMap: loadedModelsMap })
          .catch(() => {})
      }
    }
    await postToUi({ type: 'library:models', models, meta: libraryMeta }, { frame })
    return
  }

  if (msg.type === 'probe:start') {
    // Launch asynchronously so ui.message listener finishes well under 115s even for slow reasoning models
    startProbe({
      channel: msg.channel === 'agent' ? 'agent' : 'provider',
      concurrency: msg.concurrency === 'serial' ? 'serial' : 'parallel',
      hostId: typeof msg.hostId === 'string' ? msg.hostId : 'local',
      hostName: typeof msg.hostName === 'string' ? msg.hostName : undefined,
      providerId: typeof msg.providerId === 'string' ? msg.providerId : undefined,
      providerName: typeof msg.providerName === 'string' ? msg.providerName : undefined,
      agentId: typeof msg.agentId === 'string' ? msg.agentId : undefined,
      agentName: typeof msg.agentName === 'string' ? msg.agentName : undefined,
      model: typeof msg.model === 'string' ? msg.model : undefined,
      effort: typeof msg.effort === 'string' ? msg.effort : undefined,
      expectedModel: typeof msg.expectedModel === 'string' ? msg.expectedModel : undefined,
    }).catch((err) => {
      const message = String(err instanceof Error ? err.message : err)
      postToUi({ type: 'probe:error', runId: 'starting', error: message }, { frame })
    })
    return
  }

  if (msg.type === 'probe:cancel') {
    await cancelActiveProbe()
    return
  }

  if (msg.type === 'probe:share') {
    const recordId = String(msg.recordId ?? '')
    try {
      await shareProbeRecord(recordId)
    } catch (err) {
      await postToUi(
        {
          type: 'probe:shareError',
          recordId,
          error: String(err instanceof Error ? err.message : err),
        },
        { frame },
      )
    }
    return
  }

  if (msg.type === 'history:delete') {
    const recordId = String(msg.recordId ?? '')
    const history = (await loadHistory()).filter((h) => h.id !== recordId)
    await saveHistory(history)
    await postToUi({ type: 'history:updated', history: history.map(stripTraceForUi) })
    const locale = await kettu.call('app.locale').catch(() => 'en')
    await refreshSessionStatusbars(history, locale)
    return
  }

  if (msg.type === 'rules:add') {
    const pattern = String(msg.pattern ?? '').trim().slice(0, 120)
    const targetModel = String(msg.targetModel ?? '').trim().slice(0, 120)
    if (!pattern || !targetModel) return
    const rules = await loadMatchRules()
    const id = await kettu.call('random.bytes', 5).catch(() => String(Date.now()))
    const next = [{ id, pattern, targetModel }, ...rules.filter((r) => r.pattern !== pattern)]
    await saveMatchRules(next)
    await postToUi({ type: 'rules:updated', matchRules: next })
    return
  }

  if (msg.type === 'rules:delete') {
    const id = String(msg.id ?? '')
    const rules = (await loadMatchRules()).filter((r) => r.id !== id)
    await saveMatchRules(rules)
    await postToUi({ type: 'rules:updated', matchRules: rules })
    return
  }

  if (msg.type === 'history:clear') {
    await saveHistory([])
    await postToUi({ type: 'history:updated', history: [] })
    const locale = await kettu.call('app.locale').catch(() => 'en')
    await refreshSessionStatusbars([], locale)
    return
  }
})

// Fallback declarative view
kettu.on('view.data', async ({ locale }) => buildFallbackPage(locale))

kettu.on('view.action', async ({ action }) => {
  if (action === 'sync-library') {
    await ensureLibraryLoaded({ force: true })
    return { refresh: true }
  }
  return {}
})

// Command palette / Search action
kettu.on('action.run', () => ({ open: { view: 'probe' } }))

/**
 * Trigger an agent probe prefill for a session (used by both menu.item and statusbar.item).
 * @param {{ agent?: string; model?: string | null; effort?: string | null } | undefined} session
 */
async function openProbeForSession(session) {
  const agent = session?.agent ?? ''
  const model = session?.model ?? ''
  const effort = session?.effort ?? ''
  pendingPrefill = {
    mode: 'agent',
    agent: agent || undefined,
    model: model || undefined,
    effort: effort || undefined,
    autostart: Boolean(agent),
  }
  const params = {
    mode: 'agent',
    ...(agent ? { agent } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
    ...(agent ? { autostart: '1' } : {}),
  }
  await postToUi({ type: 'probe:prefill', prefill: pendingPrefill })
  return { open: { view: 'probe', params } }
}

// Session context menu, Status bar details view, and separate 2-step in-place Probe trigger
kettu.on('slot.run', async ({ slot, id, item, session, locale }) => {
  if (slot === 'menu.item' && id === 'probe-session-model') {
    return openProbeForSession(session)
  }

  // Status display click: only opens details/prefill panel, NEVER starts a probe
  if (slot === 'statusbar.item' && id === 'model-probe-status') {
    const itemId = String(item ?? '')
    if (itemId.startsWith('record:')) {
      const recordId = itemId.slice('record:'.length)
      pendingPrefill = { recordId }
      await postToUi({ type: 'probe:prefill', prefill: pendingPrefill })
      return { open: { view: 'probe', params: { recordId } } }
    }
    if (session?.agent) {
      pendingPrefill = {
        mode: 'agent',
        agent: session.agent,
        model: session.model || undefined,
        effort: session.effort || undefined,
        autostart: false,
      }
      await postToUi({ type: 'probe:prefill', prefill: pendingPrefill })
      return {
        open: {
          view: 'probe',
          params: {
            mode: 'agent',
            agent: session.agent,
            ...(session.model ? { model: session.model } : {}),
            ...(session.effort ? { effort: session.effort } : {}),
          },
        },
      }
    }
    return { open: { view: 'probe' } }
  }

  // Separate probe trigger button: 2-step confirmation + in-place background probe (NEVER navigates away!)
  if (slot === 'statusbar.item' && id === 'model-probe-trigger') {
    const zh = String(locale ?? '').startsWith('zh')
    if (activeRun) {
      await cancelActiveProbe()
      await kettu.call('ui.toast', zh ? '已取消当前探测' : 'Probe cancelled').catch(() => {})
      return {}
    }
    if (!session?.agent) return {}
    const sid = String(session.id ?? `agent:${session.agent}`)
    const existing = pendingTriggerConfirm.get(sid)
    const shortName = formatSessionShortLabel(session)

    if (!existing || existing.expiresAt <= Date.now()) {
      clearTriggerConfirm(sid)
      const timer = setTimeout(async () => {
        pendingTriggerConfirm.delete(sid)
        const history = await loadHistory()
        const triggerItem = buildStatusbarTriggerItem(history, session, locale)
        if (session.id) {
          await kettu
            .call('ui.setItem', 'model-probe-trigger', triggerItem, { session: session.id, refreshSeconds: 30 })
            .catch(() => {})
        }
      }, TRIGGER_CONFIRM_MS)
      pendingTriggerConfirm.set(sid, { expiresAt: Date.now() + TRIGGER_CONFIRM_MS, timer })
      const history = await loadHistory()
      const confirmItem = buildStatusbarTriggerItem(history, session, locale)
      if (session.id) {
        await kettu
          .call('ui.setItem', 'model-probe-trigger', confirmItem, { session: session.id, refreshSeconds: 15 })
          .catch(() => {})
      }
      await kettu
        .call(
          'ui.toast',
          zh
            ? `再次点击「确认探测?」原地后台探测 ${shortName}（不跳转）`
            : `Click "Confirm?" again to probe ${shortName} in background`,
        )
        .catch(() => {})
      return {}
    }

    // Confirmed on 2nd click: launch background probe in-place without jumping!
    clearTriggerConfirm(sid)
    await kettu
      .call(
        'ui.toast',
        zh ? `开始后台探测：${shortName}（完成后将通知）` : `Probing ${shortName} in background…`,
      )
      .catch(() => {})
    void startProbe({
      channel: 'agent',
      concurrency: 'parallel',
      hostId: 'local',
      agentId: session.agent,
      agentName: session.agent,
      model: session.model || '',
      effort: session.effort || '',
      toastOnComplete: true,
    }).catch(() => {})
    return {}
  }

  return { open: { view: 'probe' } }
})

// Status bar items: separate status display & 2-step probe trigger button
kettu.on('slot.item', async ({ id, session, locale }) => {
  if (id === 'model-probe-status') {
    const history = await loadHistory()
    return buildStatusbarItem(history, session, locale)
  }
  if (id === 'model-probe-trigger') {
    const history = await loadHistory()
    return buildStatusbarTriggerItem(history, session, locale)
  }
  if (id === 'model-probe-board') {
    const history = await loadHistory()
    const items = buildBoardStatusItems(history, session, locale)
    return items.length ? items : null
  }
  return null
})

// Export testable pure functions & orchestration helpers for node --test
exports.decodeBase64 = decodeBase64
exports.decodeBase64Async = decodeBase64Async
exports.encodeBase64 = encodeBase64
exports.encodeBase64Async = encodeBase64Async
exports.decodeUtf8 = decodeUtf8
exports.decodeUtf8Async = decodeUtf8Async
exports.concatBytesAsync = concatBytesAsync
exports.generateProbePrompts = generateProbePrompts
exports.extractNumbers = extractNumbers
exports.capNumbers = capNumbers
exports.positionalFeatureBlocks = positionalFeatureBlocks
exports.decodeDetectorBinary = decodeDetectorBinary
exports.decodeDetectorBinaryAsync = decodeDetectorBinaryAsync
exports.hydrateDetectorFromCompact = hydrateDetectorFromCompact
exports.hydrateDetectorFromCompactAsync = hydrateDetectorFromCompactAsync
exports.analyzeOutputs = analyzeOutputs
exports.analyzeOutputsAsync = analyzeOutputsAsync
exports.baseRankingAsync = baseRankingAsync
exports.computeFingerprintColors = computeFingerprintColors
exports.parseListTargetsText = parseListTargetsText
exports.buildHeadlessCliSpec = buildHeadlessCliSpec
exports.canUseHeadlessCli = canUseHeadlessCli
exports.parseCliHelpFlags = parseCliHelpFlags
exports.parsePiListModels = parsePiListModels
exports.resolvePiModelSpec = resolvePiModelSpec
exports.isHeadlessFallbackError = isHeadlessFallbackError
exports.probeHeadlessCliCapabilities = probeHeadlessCliCapabilities
exports.parseListAgentsText = parseListAgentsText
exports.parseGetSessionResult = parseGetSessionResult
exports.discoverTargets = discoverTargets
exports.resolveSilentProviderRoute = resolveSilentProviderRoute
exports.normalizeModelId = normalizeModelId
exports.resolveExpectedReferenceModel = resolveExpectedReferenceModel
exports.judgeDeclaredMatch = judgeDeclaredMatch
exports.ensureLibraryLoaded = ensureLibraryLoaded
exports.startProbe = startProbe
exports.shareProbeRecord = shareProbeRecord
