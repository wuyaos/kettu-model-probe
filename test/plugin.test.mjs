import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { loadPlugin } from '@kettuai/plugin-api/testing'

const PLUGIN_ROOT = path.resolve(import.meta.dirname, '..')

/**
 * Build a minimal valid shared_detector.bin binary (byte-transposed Float32)
 * with 2 synthetic models so tests run fast and offline without external network.
 */
function buildSyntheticDetectorBinary() {
  const modelIds = ['claude-opus-4.8', 'gpt-5.4']
  const dimFreq = 355
  const dimOb = 74
  const dimComb = dimFreq + dimOb // 429
  const dimPos = 355 + 74 + 102 + 220 // 751

  /** @type {number[]} */
  const floats = []
  /** @param {number[]} arr */
  const pushF32 = (arr) => {
    const start = floats.length
    for (const v of arr) floats.push(v)
    return { $f32: start, n: arr.length }
  }
  const zeros = (n) => new Array(n).fill(0)
  const ones = (n) => new Array(n).fill(1)

  // Prefix rerank floats (skipped by decodeDetectorBinary)
  const rerank = [pushF32([1, 2, 3, 4]), pushF32([5, 6, 7, 8])]
  const response_counts = pushF32([36, 36])

  const unit = (n, idx) => {
    const a = zeros(n)
    a[idx % n] = 1
    return a
  }

  const head_params = [
    { mean: pushF32(zeros(dimFreq)), scale: pushF32(ones(dimFreq)) },
    { mean: pushF32(zeros(dimOb)), scale: pushF32(ones(dimOb)) },
  ]
  const full_params = [
    { mean: pushF32(zeros(dimFreq)), scale: pushF32(ones(dimFreq)) },
    { mean: pushF32(zeros(dimOb)), scale: pushF32(ones(dimOb)) },
  ]
  // Model 0 prefers low numbers (bins near 0..50); Model 1 prefers high numbers (bins near 300..354)
  const w0 = zeros(dimComb)
  const w1 = zeros(dimComb)
  for (let i = 0; i < 150; i++) w0[i] = 1
  for (let i = 200; i < 355; i++) w1[i] = 1
  const lda_weights = [pushF32(w0), pushF32(w1)]
  const lda_bias = pushF32([0, 0])

  const references = [
    [pushF32(w0), pushF32(w0)],
    [pushF32(w1), pushF32(w1)],
  ]

  const bank = {
    hellinger: {
      feature_mean: pushF32(zeros(dimFreq)),
      feature_scale: pushF32(ones(dimFreq)),
      nuisance_basis: [pushF32(zeros(dimFreq))],
      centroids: [pushF32(w0.slice(0, dimFreq)), pushF32(w1.slice(0, dimFreq))],
    },
    ordered_blocks: {
      feature_mean: pushF32(zeros(dimOb)),
      feature_scale: pushF32(ones(dimOb)),
      nuisance_basis: [pushF32(zeros(dimOb))],
      centroids: [pushF32(unit(dimOb, 0)), pushF32(unit(dimOb, 15))],
      environment_centroids: [[pushF32(unit(dimOb, 0)), pushF32(unit(dimOb, 15))]],
    },
  }

  const positional = {
    params: [
      { mean: pushF32(zeros(355)), scale: pushF32(ones(355)) },
      { mean: pushF32(zeros(74)), scale: pushF32(ones(74)) },
      { mean: pushF32(zeros(102)), scale: pushF32(ones(102)) },
      { mean: pushF32(zeros(220)), scale: pushF32(ones(220)) },
    ],
    weights: [pushF32(unit(dimPos, 10)), pushF32(unit(dimPos, 320))],
    bias: pushF32([0, 0]),
  }

  const baseSha = 'a'.repeat(64)
  const refSha = 'b'.repeat(64)
  const headerObj = {
    schema: 'shared-detector-v2',
    bank_built_at: '2026-12-22T07:32:45.044Z',
    base_sha256: baseSha,
    source_reference_sha256: refSha,
    model_ids: modelIds,
    rerank,
    rerank_version: 2,
    response_counts,
    ranker: {
      head_params,
      full_params,
      lda_weights,
      lda_bias,
      references,
      bank,
      blend: { frequency: 0.5, positional: 0.5 },
      positional,
    },
    calibration: {
      schema: 'shared-confidence-v2',
      method: 'ranking-temperature',
      tau: 4.5,
      binding: {
        base_sha256: baseSha,
        reference_sha256: refSha,
        model_ids: modelIds,
      },
    },
  }

  const headerBytes = Buffer.from(JSON.stringify(headerObj), 'utf8')
  const aligned = Math.ceil((4 + headerBytes.length) / 4) * 4
  const totalFloats = floats.length
  const out = Buffer.alloc(aligned + totalFloats * 4)
  out.writeUInt32LE(headerBytes.length, 0)
  headerBytes.copy(out, 4)

  const f32Buf = Buffer.alloc(totalFloats * 4)
  for (let i = 0; i < totalFloats; i++) f32Buf.writeFloatLE(floats[i], i * 4)
  // Byte-transpose floats matching aimodeltester.com's shared_detector.bin format
  for (let i = 0; i < totalFloats; i++) {
    out[aligned + i] = f32Buf[i * 4]
    out[aligned + totalFloats + i] = f32Buf[i * 4 + 1]
    out[aligned + totalFloats * 2 + i] = f32Buf[i * 4 + 2]
    out[aligned + totalFloats * 3 + i] = f32Buf[i * 4 + 3]
  }
  return out
}

function buildSyntheticPalette() {
  const dim = 355 + 74 + 102 + 220
  return {
    blocks: [
      { mean: new Array(355).fill(0), scale: new Array(355).fill(1), weight: 0.6 },
      { mean: new Array(74).fill(0), scale: new Array(74).fill(1), weight: 0.15 },
      { mean: new Array(102).fill(0), scale: new Array(102).fill(1), weight: 0.125 },
      { mean: new Array(220).fill(0), scale: new Array(220).fill(1), weight: 0.125 },
    ],
    center: new Array(dim).fill(0),
    projection: Array.from({ length: 24 }, (_, i) => {
      const row = new Array(dim).fill(0)
      row[i] = 1
      return row
    }),
    offset: new Array(24).fill(0),
    gain: new Array(24).fill(1),
    tone_basis: Array.from({ length: 6 }, (_, b) =>
      Array.from({ length: 144 }, (_, cell) => Math.sin((cell + b) * 0.2)),
    ),
    tone_field: Array.from({ length: 144 }, (_, cell) => (cell - 72) / 72),
    ink_fields: Array.from({ length: 6 }, (_, ink) =>
      Array.from({ length: 144 }, (_, cell) => Math.cos((cell + ink * 17) * 0.15)),
    ),
  }
}

/**
 * Generate deterministic model-like random integers (large jumps, negative autocorrelation)
 * concentrated in [low, high].
 */
function makeModelLikeSequence(count, low, high, seed = 1) {
  let s = seed
  const out = []
  for (let i = 0; i < count; i++) {
    s = (s * 1664525 + 1013904223) >>> 0
    const span = high - low
    // Alternate low/high halves to guarantee negative lag-1 autocorrelation & low small-step share
    const half = Math.floor(span / 2)
    const val = i % 2 === 0 ? low + (s % Math.max(1, half)) : low + half + (s % Math.max(1, span - half))
    out.push(Math.min(355, Math.max(1, val)))
  }
  return out.join(', ')
}

function makeFakeFetch(detectorBuf, paletteObj, shareCalls) {
  return async (req) => {
    if (req.url.includes('shared_detector.bin')) {
      return {
        status: 200,
        headers: { 'content-length': String(detectorBuf.length) },
        body: detectorBuf,
      }
    }
    if (req.url.includes('fingerprint_palette.json')) {
      return { status: 200, body: JSON.stringify(paletteObj) }
    }
    if (req.url.includes('/api/models')) {
      return {
        status: 200,
        body: JSON.stringify({
          code: 0,
          message: 'ok',
          data: {
            total: 2,
            items: [
              { id: 'claude-opus-4.8', name: 'claude-opus-4.8', label: 'Claude Opus 4.8', family: 'Claude' },
              { id: 'gpt-5.4', name: 'gpt-5.4', label: 'GPT-5.4', family: 'GPT' },
            ],
          },
        }),
      }
    }
    if (req.url.includes('/api/fingerprint-results') && req.method === 'POST') {
      const rawBody = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body)
      shareCalls.push(JSON.parse(rawBody))
      return {
        status: 200,
        body: JSON.stringify({ code: 0, message: 'ok', data: { id: 'shr_abc123' } }),
      }
    }
    return { status: 404, body: 'not found' }
  }
}

test('pure-JS base64/utf8, binary decoder, local scorer, and 12x12 palette work accurately', () => {
  const plugin = loadPlugin(PLUGIN_ROOT)
  const {
    decodeBase64,
    encodeBase64,
    decodeUtf8,
    extractNumbers,
    generateProbePrompts,
    decodeDetectorBinary,
    analyzeOutputs,
    computeFingerprintColors,
  } = plugin.exports

  // Base64 & UTF-8 roundtrip
  const sampleBytes = new Uint8Array([72, 101, 108, 108, 111, 32, 0xe4, 0xb8, 0xad, 0xe6, 0x96, 0x87])
  assert.equal(decodeUtf8(decodeBase64(encodeBase64(sampleBytes))), 'Hello 中文')

  // Prompt generator produces 3 distinct counts in [292, 332]
  const prompts = generateProbePrompts(3)
  assert.equal(prompts.length, 3)
  assert.equal(new Set(prompts.map((p) => p.expected_count)).size, 3)
  for (const p of prompts) {
    assert.ok(p.expected_count >= 292 && p.expected_count <= 332)
    assert.ok(p.prompt.includes('1 to 355'))
  }

  // extractNumbers keeps longest contiguous run in [1, 355] across letter boundaries
  const extracted = Array.from(extractNumbers('Intro 1 2 3 text: 10, 20, 400, 30, 40, 50 done 99'))
  assert.deepEqual(extracted, [10, 20, 30, 40, 50])

  // Binary decode + local scoring distinguishes low-biased vs high-biased models
  const bin = buildSyntheticDetectorBinary()
  const { detector } = decodeDetectorBinary(new Uint8Array(bin))
  assert.equal(detector.model_ids.length, 2)
  assert.equal(detector.rerank, undefined)

  const lowSamples = [1, 2, 3].map((seed) => ({
    expected_count: 300,
    text: makeModelLikeSequence(300, 1, 140, seed),
  }))
  const lowResult = analyzeOutputs(lowSamples, detector, {})
  assert.equal(lowResult.decision, 'calibrated')
  assert.equal(lowResult.prediction, 'claude-opus-4.8')
  assert.ok(lowResult.probability > 0.5)

  const highSamples = [4, 5, 6].map((seed) => ({
    expected_count: 300,
    text: makeModelLikeSequence(300, 210, 355, seed),
  }))
  const highResult = analyzeOutputs(highSamples, detector, {})
  assert.equal(highResult.decision, 'calibrated')
  assert.equal(highResult.prediction, 'gpt-5.4')
  assert.ok(highResult.probability > 0.5)

  // 12x12 palette returns 144 valid hex colors
  const colors = computeFingerprintColors(lowResult.scored_sequences, buildSyntheticPalette())
  assert.equal(colors.length, 144)
  for (const hex of colors) assert.match(hex, /^#[0-9a-f]{6}$/)
})

test('Provider mode probes via models.ask, stays local by default, and shares only on manual click', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  const shareCalls = []
  let askCount = 0

  const plugin = loadPlugin(PLUGIN_ROOT, {
    providers: [
      {
        id: 'openrouter',
        name: 'OpenRouter',
        kind: 'preset',
        presetId: 'openrouter',
        isLocal: false,
        endpoints: { chat: 'https://openrouter.ai/api/v1' },
        models: ['claude-opus-4.8', 'gpt-5.4'],
      },
    ],
    fetch: makeFakeFetch(detectorBuf, paletteObj, shareCalls),
    modelsAsk: async (question) => {
      askCount++
      return {
        text: makeModelLikeSequence(310, 1, 140, askCount * 17),
        model: question.model ?? 'claude-opus-4.8',
        provider: question.provider ?? 'openrouter',
        agent: null,
        usage: { input: 100, output: 350, cacheRead: 0, cacheWrite: 0 },
        truncated: false,
      }
    },
  })

  const record = await plugin.exports.startProbe({
    channel: 'provider',
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    model: 'claude-opus-4.8',
  })

  assert.equal(askCount, 3)
  assert.equal(record.channel, 'provider')
  assert.equal(record.decision, 'calibrated')
  assert.equal(record.topMatch, 'claude-opus-4.8')
  assert.equal(record.verdict, 'match')
  assert.equal(record.colors.length, 144)
  assert.equal(record.shareUrl, null)
  // Must NOT auto-upload to aimodeltester.com!
  assert.equal(shareCalls.length, 0)

  // Manual share uploads exactly once and returns aimodeltester.com URL
  const shared = await plugin.exports.shareProbeRecord(record.id)
  assert.equal(shareCalls.length, 1)
  assert.equal(shared.shareUrl, 'https://aimodeltester.com/api-key-tester/result/shr_abc123')

  // Statusbar slot reflects the completed probe
  const statusItem = await plugin.hook('slot.item', {
    slot: 'statusbar.item',
    id: 'model-probe-status',
    locale: 'zh-CN',
  })
  assert.ok(statusItem.text.endsWith('%'))
  assert.ok(statusItem.detail.includes('Claude Opus 4.8'))
  assert.equal(statusItem.tone, 'success')
  assert.equal(statusItem.icon, 'check')
  assert.ok(String(statusItem.id).startsWith('record:'))
})

test('Agent mode launches 3 temporary scratch sessions, scores locally, and archives all 3', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  const shareCalls = []

  const plugin = loadPlugin(PLUGIN_ROOT, {
    workspace: {
      agents: [
        { id: 'codex', name: 'Codex', harness: 'codex', state: 'ready', version: '1.0', default: true },
      ],
    },
    fetch: makeFakeFetch(detectorBuf, paletteObj, shareCalls),
    turns: {
      'sess-1': [{ number: 1, agent: 'codex', user: 'p1', assistant: makeModelLikeSequence(310, 210, 355, 11) }],
      'sess-2': [{ number: 1, agent: 'codex', user: 'p2', assistant: makeModelLikeSequence(310, 210, 355, 22) }],
      'sess-3': [{ number: 1, agent: 'codex', user: 'p3', assistant: makeModelLikeSequence(310, 210, 355, 33) }],
    },
  })

  const probePromise = plugin.exports.startProbe({
    channel: 'agent',
    agentId: 'codex',
    agentName: 'Codex',
    forceSession: true,
  })

  // Wait briefly for sessions.start to register all 3 scratch sessions, then emit turnEnded
  await new Promise((r) => setTimeout(r, 40))
  for (const sid of ['sess-1', 'sess-2', 'sess-3']) {
    await plugin.emit('session.turnEnded', {
      session: {
        id: sid,
        title: '[Model Probe]',
        project: '/scratch',
        agent: 'codex',
        state: 'idle',
        doing: null,
        parentId: null,
        createdAt: 1,
        updatedAt: 2,
        archived: false,
        origin: 'user',
        model: 'gpt-5.4',
        effort: null,
        mode: null,
        branch: null,
        pullRequests: [],
        attention: 'none',
        waiting: 0,
        activity: null,
        plan: null,
        background: null,
        turnStartedAt: null,
        lastTurn: null,
      },
      outcome: 'end_turn',
      durationMs: 1200,
    })
  }

  const record = await probePromise
  assert.equal(record.channel, 'agent')
  assert.equal(record.topMatch, 'gpt-5.4', JSON.stringify({ decision: record.decision, used: record.usedOutputs, errors: record.channelErrors, diag: record.diagnostics }))
  assert.equal(record.usedOutputs, 3)

  // Verify every temporary scratch session was archived!
  const archived = plugin.sessionActions.filter((a) => a.call === 'sessions.archive')
  assert.equal(archived.length, 3)
  assert.deepEqual(
    archived.map((a) => a.options.id).sort(),
    ['sess-1', 'sess-2', 'sess-3'],
  )
})

test('menu.item slot prefills session agent/model and fallback view renders cleanly', async () => {
  const plugin = loadPlugin(PLUGIN_ROOT, {
    workspace: {
      agents: [
        { id: 'antigravity', name: 'Antigravity', harness: 'antigravity', state: 'ready', version: '1.0', default: true },
      ],
    },
  })

  const menuResult = await plugin.hook('slot.run', {
    slot: 'menu.item',
    id: 'probe-session-model',
    locale: 'zh-CN',
    in: 'session',
    session: {
      id: 'user-sess-1',
      title: 'My chat',
      project: '/proj',
      agent: 'antigravity~11',
      model: 'gemini-4-neon',
      effort: 'low',
      state: 'idle',
      archived: false,
    },
  })
  assert.equal(menuResult.open.view, 'probe')
  assert.equal(menuResult.open.params.mode, 'agent')
  assert.equal(menuResult.open.params.agent, 'antigravity~11')
  assert.equal(menuResult.open.params.model, 'gemini-4-neon')
  assert.equal(menuResult.open.params.effort, 'low')
  assert.equal(menuResult.open.params.autostart, '1')

  // Custom view init receives the prefill + targets
  await plugin.emit('ui.message', { view: 'probe', frame: 'f1', message: { type: 'init' } })
  const initMsg = plugin.posted.find((p) => p.message?.type === 'state:init')
  assert.ok(initMsg)
  assert.equal(initMsg.message.prefill.agent, 'antigravity~11')
  assert.equal(initMsg.message.prefill.effort, 'low')
  assert.equal(initMsg.message.prefill.model, 'gemini-4-neon')

  // Fallback page view renders valid PageViewData
  const fallback = await plugin.hook('view.data', { view: 'probe-fallback', locale: 'zh-CN' })
  assert.ok(Array.isArray(fallback.blocks))
  assert.ok(fallback.blocks.length >= 3)
})

test('list_agents parser & start_session tool pass exact agent account, model, and effort', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  const shareCalls = []
  const startedCalls = []
  let sessSeq = 0

  const listAgentsText = [
    'codex: Codex (Codex), ready; modes read-only, agent; models gpt-5.4 [low, medium, high, xhigh], gpt-6-luna [low, high]',
    'antigravity~11: yingbartylla (Google Antigravity), ready, current account (used when agent is omitted); modes default, auto; models gemini-4-neon [low, medium, high, xhigh], gemini-4-carbon, claude-opus-4.8 [low, medium, high]',
  ].join('\n')

  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: makeFakeFetch(detectorBuf, paletteObj, shareCalls),
    sessions: [
      { id: 'direct-1', title: 'Probe 1', project: '/scratch', agent: 'antigravity~11', model: 'claude-opus-4.8', state: 'idle', archived: false },
      { id: 'direct-2', title: 'Probe 2', project: '/scratch', agent: 'antigravity~11', model: 'claude-opus-4.8', state: 'idle', archived: false },
      { id: 'direct-3', title: 'Probe 3', project: '/scratch', agent: 'antigravity~11', model: 'claude-opus-4.8', state: 'idle', archived: false },
    ],
    turns: {
      'direct-1': [{ number: 1, agent: 'antigravity~11', user: 'p1', assistant: makeModelLikeSequence(310, 1, 140, 10) }],
      'direct-2': [{ number: 1, agent: 'antigravity~11', user: 'p2', assistant: makeModelLikeSequence(310, 1, 140, 20) }],
      'direct-3': [{ number: 1, agent: 'antigravity~11', user: 'p3', assistant: makeModelLikeSequence(310, 1, 140, 30) }],
    },
    toolsCall: async (call) => {
      if (call.name === 'list_agents') {
        return { text: listAgentsText, data: null, failed: false }
      }
      if (call.name === 'start_session') {
        sessSeq++
        startedCalls.push(call.input)
        return { text: `Started session direct-${sessSeq}`, data: { id: `direct-${sessSeq}` }, failed: false }
      }
      return { text: '', data: null, failed: true }
    },
  })

  const targets = await plugin.exports.discoverTargets()
  assert.equal(targets.agents.length, 2)
  const agy = targets.agents.find((a) => a.id === 'antigravity~11')
  assert.ok(agy)
  assert.equal(agy.default, true)
  assert.deepEqual(
    Array.from(agy.models, (m) => m.id),
    ['gemini-4-neon', 'gemini-4-carbon', 'claude-opus-4.8'],
  )
  assert.deepEqual(Array.from(agy.models[0].efforts), ['low', 'medium', 'high', 'xhigh'])
  assert.deepEqual(Array.from(agy.models[1].efforts), [])

  const record = await plugin.exports.startProbe({
    channel: 'agent',
    agentId: 'antigravity~11',
    agentName: 'yingbartylla (antigravity~11)',
    model: 'claude-opus-4.8',
    effort: 'low',
    forceSession: true,
  })

  assert.equal(startedCalls.length, 3)
  for (const args of startedCalls) {
    assert.equal(args.agent, 'antigravity~11')
    assert.equal(args.model, 'claude-opus-4.8')
    assert.equal(args.effort, 'low')
    assert.equal(args.project, null)
  }
  assert.equal(record.effort, 'low')
  assert.equal(record.topMatch, 'claude-opus-4.8')
  assert.equal(record.verdict, 'match')
  assert.equal(plugin.sessionActions.filter((a) => a.call === 'sessions.archive').length, 3)
})

test('kettu-provider models chosen in Agent tab route silently via models.ask with 0 sessions', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  let askCount = 0
  let sessionStartCount = 0

  const plugin = loadPlugin(PLUGIN_ROOT, {
    providers: [
      {
        id: 'paratera',
        name: 'Paratera',
        kind: 'custom',
        presetId: null,
        isLocal: false,
        endpoints: { chat: 'https://example.com/v1' },
        models: ['claude-opus-4.8'],
      },
    ],
    fetch: makeFakeFetch(detectorBuf, paletteObj, []),
    modelsAsk: async (q) => {
      askCount++
      assert.equal(q.provider, 'paratera')
      assert.equal(q.model, 'claude-opus-4.8')
      return {
        text: makeModelLikeSequence(310, 1, 140, askCount * 13),
        model: 'claude-opus-4.8',
        provider: 'paratera',
        agent: null,
        usage: null,
        truncated: false,
      }
    },
    toolsCall: async (call) => {
      if (call.name === 'start_session') sessionStartCount++
      return { text: '', data: null, failed: true }
    },
  })

  const record = await plugin.exports.startProbe({
    channel: 'agent',
    agentId: 'codex',
    agentName: 'Codex',
    model: 'kettu-provider:paratera/claude-opus-4.8',
    effort: '',
  })

  assert.equal(askCount, 3)
  assert.equal(sessionStartCount, 0)
  assert.equal(record.silentRouted, true)
  assert.equal(record.topMatch, 'claude-opus-4.8')
  assert.equal(plugin.sessionActions.length, 0)
})

test('library:models message fetches and returns supported reference models without downloading 13MB bin', async () => {
  let binRequested = false
  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: async (req) => {
      if (req.url.includes('shared_detector.bin')) {
        binRequested = true
        return { status: 500, body: 'should not be called' }
      }
      if (req.url.includes('/api/models')) {
        return {
          status: 200,
          body: JSON.stringify({
            code: 0,
            message: 'ok',
            data: {
              total: 2,
              items: [
                { id: 'claude-opus-5.6', name: 'claude-opus-5.6', label: 'Claude Opus 5.6', family: 'Claude', replies: 72, updated: '2026-12-22' },
                { id: 'gemini-4-neon', name: 'gemini-4-neon', label: 'Gemini 4 Neon', family: 'Gemini', replies: 36, updated: '2026-12-20' },
              ],
            },
          }),
        }
      }
      return { status: 404, body: 'not found' }
    },
  })

  await plugin.emit('ui.message', { view: 'probe', frame: 'f-lib', message: { type: 'library:models' } })
  const msg = plugin.posted.find((p) => p.message?.type === 'library:models')
  assert.ok(msg)
  assert.equal(binRequested, false)
  assert.equal(msg.message.models.length, 2)
  assert.equal(msg.message.models[0].id, 'claude-opus-5.6')
  assert.equal(msg.message.models[0].family, 'Claude')
})

test('serial mode executes the 3 probes strictly one after another (max concurrency = 1)', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  let inFlight = 0
  let maxInFlight = 0
  let calls = 0

  const plugin = loadPlugin(PLUGIN_ROOT, {
    providers: [
      {
        id: 'p1',
        name: 'P1',
        kind: 'custom',
        presetId: null,
        isLocal: false,
        endpoints: { chat: 'https://example.com/v1' },
        models: ['gpt-5.4'],
      },
    ],
    fetch: makeFakeFetch(detectorBuf, paletteObj, []),
    modelsAsk: async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      calls++
      const idx = calls
      await new Promise((r) => setTimeout(r, 15))
      inFlight--
      return {
        text: makeModelLikeSequence(310, 210, 355, idx * 29),
        model: 'gpt-5.4',
        provider: 'p1',
        agent: null,
        usage: null,
        truncated: false,
      }
    },
  })

  const record = await plugin.exports.startProbe({
    channel: 'provider',
    concurrency: 'serial',
    providerId: 'p1',
    providerName: 'P1',
    model: 'gpt-5.4',
  })

  assert.equal(calls, 3)
  assert.equal(maxInFlight, 1)
  assert.equal(record.concurrency, 'serial')
  assert.equal(record.topMatch, 'gpt-5.4')
  assert.equal(record.usedOutputs, 3)
})

test('smart alias resolution and manual expectedModel override judge relay aliases accurately', () => {
  const plugin = loadPlugin(PLUGIN_ROOT)
  const { normalizeModelId, resolveExpectedReferenceModel, judgeDeclaredMatch } = plugin.exports

  const catalog = [
    { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
    { id: 'claude-fable-5.2', label: 'Claude Fable 5.2' },
    { id: 'claude-opus-5.5', label: 'Claude Opus 5.5' },
    { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol' },
    { id: 'glm-5.4', label: 'GLM-5.4' },
  ]

  assert.equal(normalizeModelId('kettu-provider:paratera/Ge-4-Ca'), 'gemini-4-carbon')
  assert.equal(normalizeModelId('pa-claude/Cl-Fa-5.2'), 'claude-fable-5.2')
  assert.equal(normalizeModelId('claude-opus-5-5'), 'claude-opus-5.5')
  assert.equal(normalizeModelId('kettu-provider:paratera/AZ-GPT-6.1-Sol-2'), 'gpt-6.1-sol')
  assert.equal(normalizeModelId('zai-coding-cn/glm-5.4'), 'glm-5.4')

  assert.equal(resolveExpectedReferenceModel('pa-gemini/Ge-4-Ca-Vertex', catalog)?.id, 'gemini-4-carbon')
  assert.equal(resolveExpectedReferenceModel('pa-claude/Cl-Fa-5.2', catalog)?.id, 'claude-fable-5.2')

  // Alias matches true model -> 'match'
  assert.equal(
    judgeDeclaredMatch('kettu-provider:paratera/Ge-4-Ca', 'gemini-4-carbon', 'Gemini 4 Carbon', '', catalog),
    'match',
  )
  // Manual expectedModel overrides anonymous relay name -> 'mismatch' if actual differs
  assert.equal(
    judgeDeclaredMatch('my-secret-alias', 'glm-5.4', 'GLM-5.4', 'claude-opus-5.5', catalog),
    'mismatch',
  )
  assert.equal(
    judgeDeclaredMatch('my-secret-alias', 'claude-opus-5.5', 'Claude Opus 5.5', 'claude-opus-5.5', catalog),
    'match',
  )

  // Custom glob and regex auto-match rules
  const customRules = [
    { pattern: 'my-secret-*', targetModel: 'claude-opus-5.5' },
    { pattern: '/^internal-v\\d+$/i', targetModel: 'glm-5.4' },
  ]
  assert.equal(
    resolveExpectedReferenceModel('my-secret-fast', catalog, customRules)?.id,
    'claude-opus-5.5',
  )
  assert.equal(
    resolveExpectedReferenceModel('internal-v2', catalog, customRules)?.id,
    'glm-5.4',
  )
  assert.equal(
    judgeDeclaredMatch('my-secret-fast', 'glm-5.4', 'GLM-5.4', '', catalog, customRules),
    'mismatch',
  )
})

test('paired remote host discovery, probing, reply polling, and remote archiving work end-to-end', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  const startedHosts = []
  const archivedRemote = []
  let seq = 0

  const targetsText = [
    '- MiniPC [host: local, this computer, win32, online, working: 2]',
    '- 无涯 [host: remote-host-1, paired remote, win32, online, working: 1]',
  ].join('\n')

  const remoteAgentsText = [
    'Agents on "无涯":',
    'antigravity~2077: lynn (Google Antigravity), ready; modes default, auto; models claude-opus-4.8 [low, high]',
    'Roles:',
    'room-coder: Room Coder (should not be parsed as an agent)',
  ].join('\n')

  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: makeFakeFetch(detectorBuf, paletteObj, []),
    toolsCall: async (call) => {
      if (call.name === 'list_targets') return { text: targetsText, data: null, failed: false }
      if (call.name === 'list_agents') {
        if (call.input?.host === 'remote-host-1') {
          return { text: remoteAgentsText, data: null, failed: false }
        }
        return { text: 'codex: Codex (Codex), ready; models gpt-5.4 [low]', data: null, failed: false }
      }
      if (call.name === 'start_session') {
        seq++
        startedHosts.push(call.input)
        return { text: `Started session rem-${seq}`, data: { id: `rem-${seq}` }, failed: false }
      }
      if (call.name === 'get_session') {
        const idx = Number(String(call.input?.id).split('-')[1] || 1)
        return {
          text: `Probe (id: ${call.input?.id}), idle on Claude (claude-opus-4.8)\nLatest reply:\n${makeModelLikeSequence(310, 1, 140, idx * 41)}`,
          data: null,
          failed: false,
        }
      }
      if (call.name === 'archive_session') {
        archivedRemote.push(call.input)
        return { text: 'Archived', data: null, failed: false }
      }
      if (call.name === 'stop_session') {
        return { text: 'Stopped', data: null, failed: false }
      }
      return { text: '', data: null, failed: true }
    },
  })

  const targets = await plugin.exports.discoverTargets()
  assert.equal(targets.hosts.length, 2)
  assert.equal(targets.hosts[1].name, '无涯')
  assert.equal(targets.hosts[1].isLocal, false)
  // Roles section must NOT be parsed as an agent
  assert.equal(targets.agentsByHost['remote-host-1'].length, 1)
  assert.equal(targets.agentsByHost['remote-host-1'][0].id, 'antigravity~2077')

  const record = await plugin.exports.startProbe({
    channel: 'agent',
    hostId: 'remote-host-1',
    hostName: '无涯',
    agentId: 'antigravity~2077',
    agentName: 'lynn (antigravity~2077)',
    model: 'claude-opus-4.8',
    effort: 'low',
  })

  assert.equal(startedHosts.length, 3)
  for (const s of startedHosts) {
    assert.equal(s.host, 'remote-host-1')
    assert.equal(s.agent, 'antigravity~2077')
    assert.equal(s.model, 'claude-opus-4.8')
    assert.equal(s.effort, 'low')
  }
  assert.equal(record.hostId, 'remote-host-1')
  assert.equal(record.hostName, '无涯')
  assert.ok(record.targetLabel.startsWith('[无涯]'))
  assert.equal(record.topMatch, 'claude-opus-4.8')
  assert.equal(record.verdict, 'match')
  assert.equal(archivedRemote.length, 3)
  assert.equal(archivedRemote[0].host, 'remote-host-1')
})

test('statusbar scopes strictly to current session agent+model (ignoring effort) and supports one-click trigger', async () => {
  const plugin = loadPlugin(PLUGIN_ROOT, {
    locale: 'zh-CN',
    storage: {
      'mp:history': [
        {
          id: 'prov-glm',
          channel: 'provider',
          providerId: 'glm-coding',
          declaredModel: 'glm-5.4',
          targetKey: 'provider:glm-coding:glm-5.4',
          targetLabel: 'GLM Coding Plan / glm-5.4',
          topMatch: 'glm-5.4',
          topMatchLabel: 'GLM-5.4',
          topProbability: 1.0,
          verdict: 'match',
          decision: 'calibrated',
          usedOutputs: 3,
          createdAt: Date.now(),
        },
        {
          id: 'agent-gemini-med',
          channel: 'agent',
          hostId: 'local',
          agentId: 'antigravity~11',
          declaredModel: 'gemini-4-neon',
          effort: 'medium',
          targetKey: 'agent:antigravity~11:gemini-4-neon@medium',
          targetLabel: 'Antigravity (antigravity~11) / gemini-4-neon [medium]',
          topMatch: 'gemini-4-neon',
          topMatchLabel: 'Gemini 4 Neon',
          topProbability: 0.94,
          candidates: [
            { model: 'gemini-4-neon', label: 'Gemini 4 Neon', probability: 0.643 },
            { model: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', probability: 0.24 },
            { model: 'gemini-helium', label: 'Gemini Helium', probability: 0.103 },
            { model: 'glm-5.4', label: 'GLM-5.4', probability: 0.0 },
          ],
          verdict: 'match',
          decision: 'calibrated',
          usedOutputs: 3,
          createdAt: Date.now() - 1000,
        },
      ],
    },
  })

  // 1) Unprobed session must NOT leak GLM-5.4; status shows '未探测', trigger button is separate
  const unprobedSession = {
    id: 'sess-codex',
    title: 'Codex chat',
    project: '/p',
    agent: 'codex~pa',
    model: 'gpt-5.4',
    effort: 'high',
    state: 'idle',
  }
  const itemUnprobed = await plugin.hook('slot.item', {
    slot: 'statusbar.item',
    id: 'model-probe-status',
    locale: 'zh-CN',
    session: unprobedSession,
  })
  assert.equal(itemUnprobed.id, 'unprobed')
  assert.equal(itemUnprobed.icon, 'info')
  assert.equal(itemUnprobed.text, '未测')
  assert.ok(itemUnprobed.detail.includes('gpt-5.4'))

  // Clicking status opens panel prefilled WITHOUT autostart
  const runStatusUnprobed = await plugin.hook('slot.run', {
    slot: 'statusbar.item',
    id: 'model-probe-status',
    item: 'unprobed',
    locale: 'zh-CN',
    session: unprobedSession,
  })
  assert.equal(runStatusUnprobed.open.view, 'probe')
  assert.equal(runStatusUnprobed.open.params.agent, 'codex~pa')
  assert.equal(runStatusUnprobed.open.params.autostart, undefined)

  // Separate trigger button: 1st click arms 2-step confirmation WITHOUT jumping (no open!)
  const triggerBefore = await plugin.hook('slot.item', {
    slot: 'statusbar.item',
    id: 'model-probe-trigger',
    locale: 'zh-CN',
    session: unprobedSession,
  })
  assert.equal(triggerBefore.id, 'trigger-arm')
  assert.equal(triggerBefore.text, '探测')

  const clickArm = await plugin.hook('slot.run', {
    slot: 'statusbar.item',
    id: 'model-probe-trigger',
    item: 'trigger-arm',
    locale: 'zh-CN',
    session: unprobedSession,
  })
  assert.equal(clickArm.open, undefined)

  const triggerArmed = await plugin.hook('slot.item', {
    slot: 'statusbar.item',
    id: 'model-probe-trigger',
    locale: 'zh-CN',
    session: unprobedSession,
  })
  assert.equal(triggerArmed.id, 'trigger-confirm')
  assert.equal(triggerArmed.text, '确认?')
  assert.equal(triggerArmed.tone, 'warning')

  // 2) Same agent family + same model (even across sibling accounts like antigravity~other -> antigravity~11 & different effort) loads historical probe!
  const probedDiffEffortSession = {
    id: 'sess-agy',
    title: 'Agy chat',
    project: '/p',
    agent: 'antigravity~other',
    model: 'gemini-4-neon',
    effort: 'high',
    state: 'idle',
  }
  const itemProbed = await plugin.hook('slot.item', {
    slot: 'statusbar.item',
    id: 'model-probe-status',
    locale: 'zh-CN',
    session: probedDiffEffortSession,
  })
  assert.equal(itemProbed.id, 'record:agent-gemini-med')
  assert.equal(itemProbed.icon, 'check')
  assert.equal(itemProbed.text, '94%')
  assert.equal(
    itemProbed.detail,
    'Gemini 4 Neon 64% / Hydrogen 24% / Helium 10% (刚刚)',
  )

  // Verify board.status returns multi-line progress bars for non-zero Top 3 + relative age
  const boardItems = await plugin.hook('slot.item', {
    slot: 'board.status',
    id: 'model-probe-board',
    locale: 'zh-CN',
    session: probedDiffEffortSession,
  })
  assert.equal(boardItems.length, 3)
  assert.equal(boardItems[0].text, 'Gemini 4 Neon')
  assert.equal(boardItems[0].value, '64%')
  assert.equal(boardItems[0].progress, 64)
  assert.ok(boardItems[0].detail.includes('刚刚'))
  assert.equal(boardItems[1].value, '24%')
  assert.equal(boardItems[2].value, '10%')

  const triggerProbed = await plugin.hook('slot.item', {
    slot: 'statusbar.item',
    id: 'model-probe-trigger',
    locale: 'zh-CN',
    session: probedDiffEffortSession,
  })
  assert.equal(triggerProbed.id, 'trigger-arm')
  assert.equal(triggerProbed.text, '重测')

  // Clicking probed status opens its record details (does NOT trigger probe)
  const runProbed = await plugin.hook('slot.run', {
    slot: 'statusbar.item',
    id: 'model-probe-status',
    item: itemProbed.id,
    locale: 'zh-CN',
    session: probedDiffEffortSession,
  })
  assert.equal(runProbed.open.view, 'probe')
  assert.equal(runProbed.open.params.recordId, 'agent-gemini-med')
})

test('local Agent probes run via 0-session headless CLI (process.start) with multi-account isolation', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  const shareCalls = []
  let seqIdx = 0

  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: makeFakeFetch(detectorBuf, paletteObj, shareCalls),
    processRun: (cmd) => {
      if (cmd.command === 'cmd.exe') {
        return { exitCode: 0, stdout: 'C:\\Users\\tester\r\n' }
      }
      return { exitCode: 1, stdout: '' }
    },
    processStart: (prog) => {
      const idx = seqIdx++
      setTimeout(async () => {
        await prog.output(makeModelLikeSequence(310, 1, 140, 10 + idx * 10), 'stdout')
        await prog.exit(0)
      }, 10)
    },
  })

  // 1) Verify CLI spec builder for all 3 multi-account families
  const envWin = { platform: 'win32', home: 'C:\\Users\\tester' }
  const agySpec = plugin.exports.buildHeadlessCliSpec('antigravity~11', 'gemini-4-neon', 'low', 'PROMPT', envWin)
  assert.equal(agySpec.command, 'agy')
  assert.equal(agySpec.env.USERPROFILE, 'C:\\Users\\tester\\.kettu\\agents\\antigravity~11')
  assert.ok(agySpec.args.includes('--model') && agySpec.args.includes('gemini-4-neon'))
  assert.ok(agySpec.args.includes('--effort') && agySpec.args.includes('low'))
  assert.equal(agySpec.args.at(-2), '-p')
  assert.equal(agySpec.args.at(-1), 'PROMPT')

  const codexSpec = plugin.exports.buildHeadlessCliSpec('codex~pa', 'gpt-5.4', 'high', 'PROMPT', envWin)
  assert.equal(codexSpec.command, 'cmd.exe')
  assert.equal(codexSpec.env.CODEX_HOME, 'C:\\Users\\tester\\.kettu\\agents\\codex~pa')
  assert.ok(codexSpec.args.includes('-c') && codexSpec.args.includes('approval_policy="never"'))
  assert.ok(codexSpec.args.includes('--web-search') && codexSpec.args.includes('disabled'))
  assert.ok(codexSpec.args.includes('--ephemeral'))
  assert.equal(codexSpec.stdin, 'PROMPT')

  const piSpec = plugin.exports.buildHeadlessCliSpec('pi', 'zai-coding-cn/glm-5.4', 'medium', 'PROMPT', envWin)
  assert.equal(piSpec.command, 'cmd.exe')
  assert.ok(piSpec.args.includes('--no-session') && piSpec.args.includes('--no-tools'))
  assert.ok(piSpec.args.includes('--thinking') && piSpec.args.includes('medium'))
  assert.equal(piSpec.stdin, 'PROMPT')

  // 2) End-to-end local Agent probe: 0 sessions started, 3 headless processes executed & scored!
  const record = await plugin.exports.startProbe({
    channel: 'agent',
    hostId: 'local',
    agentId: 'antigravity~11',
    agentName: 'Antigravity (antigravity~11)',
    model: 'claude-opus-4.8',
    effort: 'low',
  })

  assert.equal(record.channel, 'agent')
  assert.equal(record.usedOutputs, 3)
  assert.equal(record.topMatch, 'claude-opus-4.8')
  assert.equal(record.verdict, 'match')
  assert.equal(plugin.sessionActions.length, 0, 'Must create ZERO Kettu sessions!')
  assert.equal(plugin.programs.length, 3, 'Must launch 3 headless CLI processes')
  const agyCmds = plugin.commands.filter((c) => c.command === 'agy' && !c.args?.includes('--help'))
  assert.equal(agyCmds.length, 3)
  for (const cmd of agyCmds) {
    assert.equal(cmd.env.USERPROFILE, 'C:\\Users\\tester\\.kettu\\agents\\antigravity~11')
  }
})

test('dynamic CLI --help flag detection and pi --list-models authenticated provider auto-matching', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  let seqIdx = 0

  const piHelpText = [
    'Usage: pi [options]',
    '  -p, --print         Print mode',
    '  --provider <name>   Provider name',
    '  --model <id>        Model id',
    '  --no-session        Ephemeral',
    '  --no-tools          Disable tools',
    '  --no-extensions     Disable extensions',
    '  --thinking <level>  Thinking level',
  ].join('\n')

  const piModelsTable = [
    'provider        model          context  max-out  thinking  images',
    'zai-coding-cn   glm-5.3        1M       131.1K   yes       no',
    'zai-coding-cn   glm-5.4        1M       131.1K   yes       yes',
    'pa-completions  GLM-5.3        1M       1.0M     yes       no',
  ].join('\n')

  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: makeFakeFetch(detectorBuf, paletteObj, []),
    processRun: (cmd) => {
      const joined = [cmd.command, ...(cmd.args ?? [])].join(' ')
      if (joined.includes('%USERPROFILE%')) return { exitCode: 0, stdout: 'C:\\Users\\tester\r\n' }
      if (joined.includes('pi --help')) return { exitCode: 0, stdout: piHelpText }
      if (joined.includes('--list-models')) return { exitCode: 0, stdout: piModelsTable }
      return { exitCode: 1, stdout: '' }
    },
    processStart: (prog) => {
      const idx = seqIdx++
      setTimeout(async () => {
        await prog.output(makeModelLikeSequence(310, 1, 140, 10 + idx * 10), 'stdout')
        await prog.exit(0)
      }, 10)
    },
  })

  // Direct pure-function checks
  const parsed = plugin.exports.parsePiListModels(piModelsTable)
  assert.equal(parsed.length, 3)
  const resolvedAlias = plugin.exports.resolvePiModelSpec('zai/glm-5.3', parsed)
  assert.equal(resolvedAlias.provider, 'zai-coding-cn')
  assert.equal(resolvedAlias.model, 'glm-5.3')
  assert.equal(resolvedAlias.autoResolvedFrom, 'zai/glm-5.3')

  const resolvedBare = plugin.exports.resolvePiModelSpec('glm-5.4', parsed)
  assert.equal(resolvedBare.provider, 'zai-coding-cn')
  assert.equal(resolvedBare.model, 'glm-5.4')

  // End-to-end probe: zai/glm-5.3 auto-corrects to --provider zai-coding-cn --model glm-5.3
  // and omits unsupported --no-mcp / --no-skills / --no-context-files flags!
  const record = await plugin.exports.startProbe({
    channel: 'agent',
    hostId: 'local',
    agentId: 'pi',
    agentName: 'Pi',
    model: 'zai/glm-5.3',
    effort: 'high',
  })

  assert.equal(record.usedOutputs, 3)
  assert.equal(plugin.sessionActions.length, 0)
  assert.equal(plugin.programs.length, 3)
  for (const p of plugin.programs) {
    const args = p.options.args
    const pIdx = args.indexOf('--provider')
    const mIdx = args.indexOf('--model')
    assert.ok(pIdx > 0 && args[pIdx + 1] === 'zai-coding-cn')
    assert.ok(mIdx > 0 && args[mIdx + 1] === 'glm-5.3')
    assert.ok(!args.includes('--no-mcp'), 'Must omit flags not present in --help')
    assert.ok(!args.includes('--no-skills'), 'Must omit flags not present in --help')
  }
})

test('headless CLI auth/flag error automatically falls back to temporary Kettu session and archives it', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()
  let sessSeq = 0

  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: makeFakeFetch(detectorBuf, paletteObj, []),
    sessions: [
      { id: 'fb-1', title: 'Fallback 1', project: '/scratch', agent: 'pi', model: 'zai/glm-5.3', state: 'idle', archived: false },
      { id: 'fb-2', title: 'Fallback 2', project: '/scratch', agent: 'pi', model: 'zai/glm-5.3', state: 'idle', archived: false },
      { id: 'fb-3', title: 'Fallback 3', project: '/scratch', agent: 'pi', model: 'zai/glm-5.3', state: 'idle', archived: false },
    ],
    turns: {
      'fb-1': [{ number: 1, agent: 'pi', user: 'p1', assistant: makeModelLikeSequence(310, 1, 140, 10) }],
      'fb-2': [{ number: 1, agent: 'pi', user: 'p2', assistant: makeModelLikeSequence(310, 1, 140, 20) }],
      'fb-3': [{ number: 1, agent: 'pi', user: 'p3', assistant: makeModelLikeSequence(310, 1, 140, 30) }],
    },
    processRun: (cmd) => {
      const joined = [cmd.command, ...(cmd.args ?? [])].join(' ')
      if (joined.includes('%USERPROFILE%')) return { exitCode: 0, stdout: 'C:\\Users\\tester\r\n' }
      if (joined.includes('pi --help')) return { exitCode: 0, stdout: 'Usage: pi -p --provider --model' }
      if (joined.includes('--list-models')) return { exitCode: 0, stdout: 'No models available.' }
      return { exitCode: 1, stdout: '' }
    },
    processStart: (prog) => {
      setTimeout(async () => {
        await prog.output('No API key found for zai. Use /login to log into a provider.', 'stderr')
        await prog.exit(1)
      }, 10)
    },
    toolsCall: async (call) => {
      if (call.name === 'start_session') {
        sessSeq++
        return { text: `Started session fb-${sessSeq}`, data: { id: `fb-${sessSeq}` }, failed: false }
      }
      return { text: '', data: null, failed: true }
    },
  })

  const record = await plugin.exports.startProbe({
    channel: 'agent',
    hostId: 'local',
    agentId: 'pi',
    agentName: 'Pi',
    model: 'zai/glm-5.3',
  })

  assert.equal(record.usedOutputs, 3)
  assert.equal(record.topMatch, 'claude-opus-4.8')
  assert.equal(sessSeq, 3, 'All 3 failed headless channels should seamlessly fall back to Kettu sessions')
  assert.equal(plugin.sessionActions.filter((a) => a.call === 'sessions.archive').length, 3)
})

test('chunked async binary decode, zero-copy/unaligned hydration, and large codecs yield periodically with byte-identical output', async () => {
  const plugin = loadPlugin(PLUGIN_ROOT, {})

  // 1) Large Base64 & UTF-8 & concatBytes async codecs yield multiple times and match sync output
  const rawLarge = new Uint8Array(120 * 1024)
  for (let i = 0; i < rawLarge.length; i++) rawLarge[i] = (i * 31 + 7) & 0xff
  let encYields = 0
  const b64Async = await plugin.exports.encodeBase64Async(rawLarge, async () => {
    encYields++
  })
  assert.ok(encYields >= 2, `Expected >=2 yields during encodeBase64Async, got ${encYields}`)
  assert.equal(b64Async, plugin.exports.encodeBase64(rawLarge))

  let decYields = 0
  const decAsync = await plugin.exports.decodeBase64Async(b64Async, async () => {
    decYields++
  })
  assert.ok(decYields >= 2, `Expected >=2 yields during decodeBase64Async, got ${decYields}`)
  assert.deepEqual(Array.from(decAsync.subarray(0, 64)), Array.from(rawLarge.subarray(0, 64)))
  assert.equal(decAsync.length, rawLarge.length)

  const utf8Sample = new TextEncoder().encode('model-probe-指纹-'.repeat(6000))
  let utf8Yields = 0
  const utf8Str = await plugin.exports.decodeUtf8Async(utf8Sample, async () => {
    utf8Yields++
  })
  assert.ok(utf8Yields >= 1, 'Expected >=1 yield during decodeUtf8Async')
  assert.equal(utf8Str, plugin.exports.decodeUtf8(utf8Sample))

  let concatYields = 0
  const joined = await plugin.exports.concatBytesAsync(
    [new Uint8Array(700 * 1024), new Uint8Array(700 * 1024), new Uint8Array(200 * 1024)],
    async () => {
      concatYields++
    },
  )
  assert.ok(concatYields >= 1, 'Expected >=1 yield during concatBytesAsync')
  assert.equal(joined.length, 1600 * 1024)

  // 2) decodeDetectorBinaryAsync yields across chunks and matches sync decode byte-for-byte
  const detectorBuf = buildSyntheticDetectorBinary()
  const syncDecoded = plugin.exports.decodeDetectorBinary(detectorBuf)
  let binYields = 0
  let progressCalls = 0
  const asyncDecoded = await plugin.exports.decodeDetectorBinaryAsync(detectorBuf, {
    chunkFloats: 1024,
    yieldFn: async () => {
      binYields++
    },
    onProgress: () => {
      progressCalls++
    },
  })
  assert.ok(binYields >= 1, 'Expected at least 1 host yield during decodeDetectorBinaryAsync')
  assert.ok(progressCalls >= 1, 'Expected decode progress callbacks')
  assert.equal(asyncDecoded.floatOffset, syncDecoded.floatOffset)
  assert.equal(asyncDecoded.compactHeader, syncDecoded.compactHeader)
  assert.deepEqual(Array.from(asyncDecoded.rankerFloatBytes), Array.from(syncDecoded.rankerFloatBytes))
  const collectFloats = (node, out = []) => {
    if (ArrayBuffer.isView(node)) {
      for (let i = 0; i < node.length; i++) out.push(node[i])
      return out
    }
    if (Array.isArray(node)) {
      for (const item of node) collectFloats(item, out)
    } else if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) collectFloats(node[k], out)
    }
    return out
  }
  const syncFloats = collectFloats(syncDecoded.detector)
  assert.ok(syncFloats.length > 0)
  assert.deepEqual(collectFloats(asyncDecoded.detector), syncFloats)

  // 3) Unaligned Uint8Array buffer (byteOffset % 4 !== 0) still hydrates accurately via chunked DataView path
  const padded = new Uint8Array(syncDecoded.rankerFloatBytes.length + 1)
  padded.set(syncDecoded.rankerFloatBytes, 1)
  const unaligned = padded.subarray(1)
  assert.notEqual(unaligned.byteOffset % 4, 0)
  const hydratedUnaligned = await plugin.exports.hydrateDetectorFromCompactAsync(
    syncDecoded.compactHeader,
    unaligned,
    syncDecoded.floatOffset,
    { chunkFloats: 1024, yieldFn: async () => {} },
  )
  assert.deepEqual(collectFloats(hydratedUnaligned), syncFloats)
})

test('analyzeOutputsAsync yields periodically and matches sync analyzeOutputs exactly', async () => {
  const plugin = loadPlugin(PLUGIN_ROOT, {})
  const detectorBuf = buildSyntheticDetectorBinary()
  const { detector } = plugin.exports.decodeDetectorBinary(detectorBuf)
  const samples = [
    { text: makeModelLikeSequence(310, 1, 140, 10), expected_count: 310 },
    { text: makeModelLikeSequence(310, 1, 140, 20), expected_count: 310 },
    { text: makeModelLikeSequence(310, 1, 140, 30), expected_count: 310 },
  ]
  const syncRes = plugin.exports.analyzeOutputs(samples, detector, {}, { allowPartial: true })
  let yields = 0
  const asyncRes = await plugin.exports.analyzeOutputsAsync(
    samples,
    detector,
    {},
    { allowPartial: true },
    async () => {
      yields++
    },
  )
  assert.ok(yields >= 3, `Expected >=3 yields in analyzeOutputsAsync, got ${yields}`)
  assert.equal(asyncRes.decision, syncRes.decision)
  assert.equal(asyncRes.prediction, syncRes.prediction)
  assert.equal(asyncRes.probability, syncRes.probability)
  assert.deepEqual(
    asyncRes.candidates.map((c) => ({ model: c.model, score: c.score, probability: c.probability })),
    syncRes.candidates.map((c) => ({ model: c.model, score: c.score, probability: c.probability })),
  )
})

test('corrupted ranker storage cache is safely cleared and recovers via fresh download', async () => {
  const detectorBuf = buildSyntheticDetectorBinary()
  const paletteObj = buildSyntheticPalette()

  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: makeFakeFetch(detectorBuf, paletteObj, []),
    storage: {
      'mp:ranker:header:v1': {
        headerText: '{"schema":"shared-detector-v2","model_ids":["a"]}',
        chunkCount: 1,
        floatOffset: 0,
        byteLength: 4096,
      },
      'mp:ranker:chunk:v1:0': 'AAAA',
    },
  })

  const loaded = await plugin.exports.ensureLibraryLoaded({ force: false })
  assert.ok(loaded.detector)
  assert.equal(loaded.detector.model_ids.length, 2)
  assert.equal(loaded.meta.cachedOnDisk, true)
})

test('startProbe cleans up orphaned headless processes when library download fails and ui.message reports validation errors', async () => {
  const plugin = loadPlugin(PLUGIN_ROOT, {
    fetch: async () => ({ status: 503, headers: {}, body: 'Service Unavailable' }),
    processRun: (cmd) => {
      const joined = [cmd.command, ...(cmd.args ?? [])].join(' ')
      if (joined.includes('%USERPROFILE%')) return { exitCode: 0, stdout: 'C:\\Users\\tester\r\n' }
      if (joined.includes('agy --help')) return { exitCode: 0, stdout: 'Usage: agy --model --effort -p' }
      return { exitCode: 1, stdout: '' }
    },
    processStart: () => {
      // Intentionally never exits until killed
    },
  })

  await plugin.emit('ui.message', {
    view: 'probe',
    frame: 'f-err',
    message: { type: 'probe:start', channel: 'provider', providerId: '' },
  })
  const errMsg = plugin.posted.find((p) => p.message?.type === 'probe:error' && p.frame === 'f-err')
  assert.ok(errMsg, 'Early validation throw must send probe:error back to frame')

  await assert.rejects(
    () =>
      plugin.exports.startProbe({
        channel: 'agent',
        hostId: 'local',
        agentId: 'antigravity',
        agentName: 'Antigravity',
        model: 'gemini-4-neon',
      }),
    /HTTP 503/,
  )
  for (const prog of plugin.programs) {
    assert.equal(prog.running, false, 'Orphaned headless process must be killed when libPromise rejects')
  }
})
