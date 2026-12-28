// @ts-nocheck
// Model Probe — Clean, compact, high-density frontend controller.

const I18N = {
  en: {
    title: 'Model Probe',
    libNotSynced: 'Model Bank',
    libReady: (n) => `${n} models`,
    syncTitle: 'Sync Library',
    syncingText: 'Syncing…',
    refreshBtn: 'Refresh',
    refreshTitle: 'Refresh targets & models',
    rulesTitle: 'Auto-match rules',
    modalLibTitle: 'Supported Reference Models',
    modalLibSub: (n, date) => `${n} models in aimodeltester.com bank${date ? ` · ${date}` : ''}`,
    modalLibLoading: 'Loading model catalog…',
    modalLibEmpty: 'No reference models loaded yet.',
    modalLibSearch: 'Search model name, ID, or family…',
    allFamilies: 'All',
    repliesLabel: (n) => `${n} refs`,
    modeProvider: 'Model Provider',
    modeAgent: 'Kettu Agent',
    lblProvider: 'Provider',
    lblProviderModel: 'Model',
    lblCustomModel: 'Custom Model ID',
    customModelOption: 'Custom model ID…',
    customModelPlaceholder: 'e.g. gpt-5.4 or claude-opus-4.8',
    lblHost: 'Computer',
    hostLocal: 'This PC',
    hostRemote: 'Remote',
    hostOnline: 'online',
    hostOffline: 'offline',
    lblAgent: 'Agent / Account',
    lblAgentModel: 'Model',
    lblCustomAgentModel: 'Custom Model ID',
    agentDefaultModel: 'Agent default',
    lblAgentEffort: 'Effort',
    effortDefault: 'Default',
    effortUnsupported: 'N/A',
    agentModelPlaceholder: 'Enter model ID…',
    lblExpectedShort: 'Check',
    expectedAutoOption: 'Auto',
    expectedAutoLabelHit: (label) => `Auto · ${label}`,
    expectedAutoLabelMiss: 'Auto · Blind',
    modalRulesTitle: 'Auto-Match Rules',
    modalRulesSub: 'Map custom relay names, globs (*), or /regex/ to a reference model.',
    rulesBuiltinSummary: 'Built-in rules automatically strip prefixes (kettu-provider:, vendor/, aws-, az-, pa-), dates, suffixes (-vertex, -highspeed, -preview), normalize version dots (5-5 → 5.5), and expand aliases (Ge-4-*, Cl-Fa-*, ds-*).',
    rulePatternPlaceholder: 'Pattern: e.g. my-opus* or /fast-v\\d/i',
    ruleAddBtn: 'Add',
    rulesEmpty: 'No custom rules yet (built-in alias rules are active).',
    searchPlaceholder: 'Search…',
    noMatches: 'No matches',
    tagSilent: 'Direct · 0 sessions',
    tagSilentAuto: 'Auto-direct · 0 sessions',
    tagTemp: '3 temp sessions',
    tagRemote: (name) => `Remote · ${name}`,
    noProviders: 'No Model Providers configured',
    noAgents: 'No ready Agents found',
    execParallel: 'Parallel',
    execSerial: 'Serial',
    startProbe: 'Start Probe',
    probing: 'Probing…',
    cancel: 'Cancel',
    liveTitle: 'Probing in progress',
    liveSubParallel: 'Collecting 3 independent samples in parallel and scoring locally…',
    liveSubSerial: 'Collecting 3 samples sequentially and scoring locally…',
    liveReturnBtn: 'Back to live probe',
    channelLabel: (i) => `#${i + 1}`,
    states: {
      pending: 'Queued',
      starting: 'Starting',
      configuring: 'Model',
      requesting: 'Connect',
      streaming: 'Streaming',
      done: 'Done',
      error: 'Error',
    },
    scoringText: 'Scoring locally…',
    libStages: {
      cache: 'Loading cache…',
      metadata: 'Fetching catalog…',
      downloading: 'Downloading library…',
      decoding: 'Decoding vectors…',
    },
    emptyTitle: 'Ready to probe',
    emptyDesc: 'Choose a Provider or Agent above and start a 3-sample behavioral fingerprint probe. 100% scored locally.',
    emptySteps: ['Pick Target', '3× Samples', 'Local Fingerprint'],
    compareSimilarity: (pct) => `Similarity ${pct}%`,
    historyTitle: 'History',
    compareBtn: 'Compare',
    compareCancel: 'Done',
    compareTitle: 'Compare',
    compareHint: 'Pick 2 history records',
    clearHistory: 'Clear',
    filterPlaceholder: 'Filter…',
    noHistory: 'No records yet.',
    kChannel: 'Channel',
    kExpected: 'Expected',
    kSamples: 'Samples',
    blindLabel: 'Blind probe',
    matrixCaption: '12×12 Fingerprint',
    topCandidates: 'Top 5 Matches',
    verdictMatch: 'Match',
    verdictMismatch: 'Mismatch',
    verdictPartial: 'Partial',
    verdictUnscorable: 'Unscorable',
    verdictNotModel: 'Not Model-Like',
    verdictCalibrated: 'Blind Match',
    driftTitle: 'Same Target History',
    driftConsistent: 'Consistent',
    driftShifted: 'Shifted!',
    shareNote: 'Local-only by default. Click to share numeric sequences on aimodeltester.com.',
    shareBtn: 'Share Link',
    sharingBtn: 'Sharing…',
    shareReady: 'Public share URL:',
    diagAutocorr: 'Autocorr',
    diagSmallStep: 'Small step',
    diagTruncated: 'Truncated',
    rawRepliesTitle: 'Raw replies & diagnostics',
    rawEmpty: '(empty)',
    deleteItem: 'Delete',
    close: 'Close',
    agentState: {
      ready: 'ready',
      needs_sign_in: 'sign in',
      installing: 'installing',
      not_installed: 'missing',
      failed: 'failed',
    },
  },
  zh: {
    title: '模型指纹探测',
    libNotSynced: '参考模型库',
    libReady: (n) => `${n} 模型`,
    syncTitle: '同步指纹库',
    syncingText: '同步中…',
    refreshBtn: '刷新',
    refreshTitle: '刷新通道与模型列表',
    rulesTitle: '管理预期模型自动探测规则',
    modalLibTitle: '指纹库支持的参考模型',
    modalLibSub: (n, date) => `aimodeltester.com 共收录 ${n} 个模型${date ? ` · ${date}` : ''}`,
    modalLibLoading: '正在获取模型目录…',
    modalLibEmpty: '暂未加载模型目录。',
    modalLibSearch: '搜索模型名、ID 或厂商家族…',
    allFamilies: '全部',
    repliesLabel: (n) => `${n} 样本`,
    modeProvider: 'Model Provider',
    modeAgent: 'Kettu Agent',
    lblProvider: 'Provider',
    lblProviderModel: '模型',
    lblCustomModel: '自定义模型 ID',
    customModelOption: '手动输入模型 ID…',
    customModelPlaceholder: '如 gpt-5.4 或 claude-opus-4.8',
    lblHost: '目标电脑',
    hostLocal: '本机',
    hostRemote: '远程',
    hostOnline: '在线',
    hostOffline: '离线',
    lblAgent: 'Agent / 账号',
    lblAgentModel: '模型',
    lblCustomAgentModel: '自定义模型 ID',
    agentDefaultModel: 'Agent 默认模型',
    lblAgentEffort: '思考程度',
    effortDefault: '默认',
    effortUnsupported: '不可调',
    agentModelPlaceholder: '输入模型 ID…',
    lblExpectedShort: '核对',
    expectedAutoOption: '自动探测',
    expectedAutoLabelHit: (label) => `自动 · ${label}`,
    expectedAutoLabelMiss: '自动 · 盲测',
    modalRulesTitle: '预期模型自动探测规则',
    modalRulesSub: '支持关键词、通配符 (*) 或 /正则/，将中转站别名自动映射到指纹库参考模型。',
    rulesBuiltinSummary: '内置规则已开启：自动剥离前缀（kettu-provider: / 厂商 / aws- / az- / pa-）、日期及后缀（-vertex / -highspeed / -preview / -legal），归一化版本号（5-5 → 5.5）并展开常见缩写（Ge-4-* / Cl-Fa-* / ds-*）。',
    rulePatternPlaceholder: '匹配规则，如 my-opus* 或 /fast-v\\d/i',
    ruleAddBtn: '添加',
    rulesEmpty: '暂无自定义规则（内置智能别名规则已生效）。',
    searchPlaceholder: '搜索…',
    noMatches: '无匹配项',
    tagSilent: '静默直连',
    tagSilentAuto: '自动直连',
    tagTemp: '临时会话',
    tagRemote: (name) => `远程 · ${name}`,
    noProviders: '暂未配置 Model Provider',
    noAgents: '暂未检测到可用 Agent',
    execParallel: '并行',
    execSerial: '串行',
    startProbe: '开始探测',
    probing: '探测中…',
    cancel: '取消',
    liveTitle: '正在探测中',
    liveSubParallel: '正在并行采集 3 路独立数字指纹样本，完成后将在本地计算匹配结果…',
    liveSubSerial: '正在串行采集 3 路数字指纹样本，完成后将在本地计算匹配结果…',
    liveReturnBtn: '返回探测进度',
    channelLabel: (i) => `样本 #${i + 1}`,
    states: {
      pending: '排队',
      starting: '启动',
      configuring: '切模型',
      requesting: '连接',
      streaming: '采样中',
      done: '完成',
      error: '失败',
    },
    scoringText: '正在本地算分…',
    libStages: {
      cache: '读取本地缓存…',
      metadata: '获取模型目录…',
      downloading: '同步官方指纹库…',
      decoding: '解码向量…',
    },
    emptyTitle: '准备探测模型指纹',
    emptyDesc: '选择上方 Provider 或 Agent 点击「开始探测」，3 路独立采样并 100% 在本地算分。',
    emptySteps: ['选目标', '3 路采样', '本地指纹比对'],
    compareSimilarity: (pct) => `相似度 ${pct}%`,
    historyTitle: '历史',
    compareBtn: '对比',
    compareCancel: '退出',
    compareTitle: '并排对比',
    compareHint: '在历史中勾选 2 条记录',
    clearHistory: '清空',
    filterPlaceholder: '筛选历史…',
    noHistory: '暂无记录。',
    kChannel: '通道',
    kExpected: '预期',
    kSamples: '采样',
    blindLabel: '纯盲测',
    matrixCaption: '12×12 行为指纹',
    topCandidates: 'Top 5 候选匹配',
    verdictMatch: '与预期一致',
    verdictMismatch: '疑似不一致',
    verdictPartial: '部分样本',
    verdictUnscorable: '无法判别',
    verdictNotModel: '非模型特征',
    verdictCalibrated: '盲测匹配',
    driftTitle: '同目标跨时间',
    driftConsistent: '稳定一致',
    driftShifted: '发生漂移！',
    shareNote: '默认仅本地保存，点击可上传数字序列到 aimodeltester.com 生成分享页。',
    shareBtn: '生成分享链接',
    sharingBtn: '生成中…',
    shareReady: '官网分享链接：',
    diagAutocorr: '自相关',
    diagSmallStep: '小步长',
    diagTruncated: '输出截断',
    rawRepliesTitle: '查看原始回复与诊断',
    rawEmpty: '（空回复）',
    deleteItem: '删除',
    close: '关闭',
    agentState: {
      ready: '就绪',
      needs_sign_in: '需登录',
      installing: '安装中',
      not_installed: '未安装',
      failed: '异常',
    },
  },
}

const state = {
  locale: kettu.locale || 'en',
  mode: 'agent',
  concurrency: 'parallel',
  targets: { providers: [], hosts: [], agentsByHost: {}, agents: [] },
  hostId: 'local',
  refreshingTargets: false,
  history: [],
  selectedId: null,
  compareMode: false,
  compareIds: [],
  filterText: '',
  libraryMeta: null,
  libraryModels: [],
  matchRules: [],
  libraryModelsLoading: false,
  librarySearch: '',
  libraryFamily: 'all',
  librarySyncing: false,
  activeRun: null,
  viewingLive: true,
  scoring: false,
  sharingId: null,
  error: null,
  elapsedTimer: null,
}

const $ = (id) => document.getElementById(id)
const t = () => (String(state.locale).startsWith('zh') ? I18N.zh : I18N.en)

// ============================================================================
// Smart Alias Normalization (mirrors main.js)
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

function matchesCustomPattern(pattern, raw, norm) {
  const p = String(pattern ?? '').trim()
  if (!p) return false
  const rawLow = String(raw ?? '').toLowerCase()
  const normLow = String(norm ?? '').toLowerCase()
  if (p.startsWith('/') && p.lastIndexOf('/') > 0) {
    const last = p.lastIndexOf('/')
    try {
      const re = new RegExp(p.slice(1, last), p.slice(last + 1) || 'i')
      return re.test(raw) || re.test(norm)
    } catch {
      return false
    }
  }
  if (p.includes('*')) {
    const escaped = p.toLowerCase().replace(/[.+?^$()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
    const re = new RegExp(`^${escaped}$`)
    return re.test(rawLow) || re.test(normLow)
  }
  const needle = p.toLowerCase()
  return rawLow.includes(needle) || normLow.includes(needle)
}

function normalizeModelId(name) {
  let s = String(name ?? '').trim().toLowerCase()
  if (!s) return ''
  s = s.replace(/^kettu-provider:[^/]+\//, '')
  if (s.includes('/')) s = s.slice(s.lastIndexOf('/') + 1)
  s = s.replace(/[:_\s]+/g, '-').replace(/-+/g, '-')
  s = s.replace(/^(?:aws|az|azure|vertex|bedrock|openrouter|pa|gcp|anthropic|openai|google)-/, '')
  s = s.replace(/-(?:20\d{2}-\d{2}-\d{2}|20\d{6})$/g, '')
  s = s.replace(/-(?:vertex|highspeed|thinking|preview|latest|free|nitro|exacto|online|legal|exp|chat|instruct)$/g, '')
  s = s.replace(/-(?:vertex|highspeed|thinking|preview|latest|legal|exp)$/g, '')
  s = s.replace(/(?<=[a-z]-\d)-(?=\d(?:$|-))/g, '.')
  for (const [pattern, repl] of MODEL_ALIAS_RULES) {
    if (pattern.test(s)) {
      s = s.replace(pattern, repl)
      break
    }
  }
  s = s.replace(/(?<=-[a-z]+)-\d$/, '')
  return s.trim()
}

function resolveAutoExpectedModel(declared) {
  const raw = String(declared ?? '').trim()
  const norm = normalizeModelId(raw)
  if (!norm || norm === 'default' || state.libraryModels.length === 0) return null
  for (const r of state.matchRules) {
    if (matchesCustomPattern(r.pattern, raw, norm)) {
      const found = state.libraryModels.find((m) => m.id === r.targetModel)
      return { id: r.targetModel, label: found?.label || r.targetModel, rule: 'custom' }
    }
  }
  for (const m of state.libraryModels) {
    if (normalizeModelId(m.id) === norm || (m.label && normalizeModelId(m.label) === norm)) {
      return {
        id: m.id,
        label: m.label || m.id,
        rule: raw.toLowerCase() === m.id.toLowerCase() ? 'exact' : 'alias',
      }
    }
  }
  const normNoShortDate = norm.replace(/-\d{4}$/, '')
  let best = null
  for (const m of state.libraryModels) {
    const refNorm = normalizeModelId(m.id)
    if (!refNorm) continue
    if (refNorm === normNoShortDate) return { id: m.id, label: m.label || m.id, rule: 'alias' }
    if (norm.includes(refNorm) || refNorm.includes(norm)) {
      const score = Math.min(norm.length, refNorm.length) * 10 - Math.abs(norm.length - refNorm.length)
      if (!best || score > best.score) best = { model: m, score }
    }
  }
  return best ? { id: best.model.id, label: best.model.label || best.model.id, rule: 'alias' } : null
}

function getCurrentDeclaredModel() {
  if (state.mode === 'provider') {
    const v = comboProviderModel.getValue()
    return v === '__custom__' ? $('input-provider-model').value.trim() : v
  }
  const v = comboAgentModel.getValue()
  return v === '__custom__' ? $('input-agent-model').value.trim() : v
}

// ============================================================================
// Pure-DOM Searchable Dropdown (ComboSelect)
// ============================================================================

const allCombos = []

function closeAllCombos(except = null) {
  for (const c of allCombos) {
    if (c !== except) c.close()
  }
}

document.addEventListener('pointerdown', (ev) => {
  for (const c of allCombos) {
    if (c.isOpen() && !c.root.contains(ev.target)) c.close()
  }
})

function createComboSelect(rootEl, { onChange }) {
  let options = []
  let value = ''
  let disabled = false
  let open = false
  let query = ''
  let kbdIdx = -1

  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'combo-trigger'
  trigger.setAttribute('aria-haspopup', 'listbox')
  trigger.setAttribute('aria-expanded', 'false')

  const triggerText = document.createElement('span')
  triggerText.className = 'combo-trigger-text'
  const caret = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  caret.setAttribute('viewBox', '0 0 12 12')
  caret.setAttribute('width', '12')
  caret.setAttribute('height', '12')
  caret.setAttribute('fill', 'none')
  caret.setAttribute('stroke', 'currentColor')
  caret.setAttribute('stroke-width', '1.6')
  caret.setAttribute('stroke-linecap', 'round')
  caret.setAttribute('stroke-linejoin', 'round')
  caret.setAttribute('aria-hidden', 'true')
  caret.classList.add('combo-caret')
  const caretPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  caretPath.setAttribute('d', 'M3 4.5L6 7.5L9 4.5')
  caret.appendChild(caretPath)
  trigger.append(triggerText, caret)

  const popover = document.createElement('div')
  popover.className = 'combo-popover'
  popover.hidden = true

  const searchWrap = document.createElement('div')
  searchWrap.className = 'combo-search-wrap'
  const searchInput = document.createElement('input')
  searchInput.type = 'search'
  searchInput.className = 'combo-search'
  searchInput.autocomplete = 'off'
  searchWrap.appendChild(searchInput)

  const listEl = document.createElement('div')
  listEl.className = 'combo-list'
  listEl.role = 'listbox'

  popover.append(searchWrap, listEl)
  rootEl.replaceChildren(trigger, popover)

  function updateTrigger() {
    const cur = options.find((o) => o.value === value)
    triggerText.textContent = cur ? cur.label : options[0]?.label || '—'
    trigger.title = triggerText.textContent
    trigger.disabled = disabled || options.length === 0
  }

  function filteredOptions() {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        String(o.value).toLowerCase().includes(q) ||
        String(o.meta || '').toLowerCase().includes(q),
    )
  }

  function renderList() {
    const list = filteredOptions()
    listEl.replaceChildren()
    searchWrap.hidden = options.length <= 7
    searchInput.placeholder = t().searchPlaceholder

    if (list.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'combo-empty'
      empty.textContent = t().noMatches
      listEl.appendChild(empty)
      return
    }

    list.forEach((opt, idx) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.role = 'option'
      btn.className =
        'combo-option' +
        (opt.value === value ? ' selected' : '') +
        (idx === kbdIdx ? ' active-kbd' : '')
      btn.setAttribute('aria-selected', String(opt.value === value))

      const main = document.createElement('span')
      main.className = 'combo-option-main'
      main.textContent = opt.label
      btn.appendChild(main)

      if (opt.meta) {
        const meta = document.createElement('span')
        meta.className = 'combo-option-meta'
        meta.textContent = opt.meta
        btn.appendChild(meta)
      }

      btn.onpointerdown = (ev) => {
        ev.preventDefault()
        const changed = value !== opt.value
        value = opt.value
        updateTrigger()
        api.close()
        if (changed && onChange) onChange(value)
      }
      listEl.appendChild(btn)
    })
    const activeEl = listEl.querySelector('.combo-option.active-kbd')
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  }

  const api = {
    root: rootEl,
    isOpen: () => open,
    getValue: () => value,
    setValue(next, silent = true) {
      const changed = value !== next
      value = next
      updateTrigger()
      if (open) renderList()
      if (!silent && changed && onChange) onChange(value)
    },
    setOptions(nextOptions, nextValue, isDisabled = false) {
      options = Array.isArray(nextOptions) ? nextOptions : []
      disabled = Boolean(isDisabled)
      if (nextValue !== undefined) {
        value = nextValue
      } else if (!options.some((o) => o.value === value)) {
        value = options[0]?.value ?? ''
      }
      updateTrigger()
      if (open) renderList()
    },
    open() {
      if (disabled || options.length === 0) return
      closeAllCombos(api)
      open = true
      query = ''
      searchInput.value = ''
      kbdIdx = -1
      popover.classList.remove('combo-popover-up')
      popover.hidden = false
      trigger.setAttribute('aria-expanded', 'true')
      renderList()
      const tRect = trigger.getBoundingClientRect()
      const pRect = popover.getBoundingClientRect()
      if (tRect.bottom + pRect.height + 12 > window.innerHeight && tRect.top > pRect.height + 12) {
        popover.classList.add('combo-popover-up')
      }
      if (!searchWrap.hidden) searchInput.focus()
    },
    close() {
      if (!open) return
      open = false
      popover.hidden = true
      trigger.setAttribute('aria-expanded', 'false')
    },
  }

  trigger.onpointerdown = (ev) => {
    if (ev.button !== 0) return
    ev.preventDefault()
    if (open) api.close()
    else api.open()
  }

  trigger.onkeydown = (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'ArrowDown') {
      ev.preventDefault()
      if (!open) api.open()
    } else if (ev.key === 'Escape') {
      api.close()
    }
  }

  searchInput.oninput = () => {
    query = searchInput.value
    kbdIdx = 0
    renderList()
  }

  searchInput.onkeydown = (ev) => {
    const list = filteredOptions()
    if (ev.key === 'Escape') {
      ev.preventDefault()
      api.close()
      trigger.focus()
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      kbdIdx = Math.min(list.length - 1, kbdIdx + 1)
      renderList()
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      kbdIdx = Math.max(0, kbdIdx - 1)
      renderList()
    } else if (ev.key === 'Enter' && list.length > 0) {
      ev.preventDefault()
      const pick = list[Math.max(0, kbdIdx)]
      if (pick) {
        const changed = value !== pick.value
        value = pick.value
        updateTrigger()
        api.close()
        if (changed && onChange) onChange(value)
      }
    }
  }

  allCombos.push(api)
  return api
}

const comboProvider = createComboSelect($('combo-provider'), {
  onChange: () => {
    populateProviderModels()
    updateChannelTag()
    updateExpectedPreview()
    updateStartButtonState()
  },
})

const comboProviderModel = createComboSelect($('combo-provider-model'), {
  onChange: (val) => {
    $('custom-provider-model-wrap').hidden = val !== '__custom__'
    updateChannelTag()
    updateExpectedPreview()
  },
})

const comboHost = createComboSelect($('combo-host'), {
  onChange: (nextHost) => {
    state.hostId = nextHost || 'local'
    $('input-agent-model').value = ''
    renderHostAgents(true)
    const cached = state.targets.agentsByHost?.[state.hostId]
    if (!cached || cached.length === 0) {
      kettu.postMessage({ type: 'host:agents', hostId: state.hostId })
    }
    updateChannelTag()
    updateExpectedPreview()
    updateStartButtonState()
  },
})

const comboAgent = createComboSelect($('combo-agent'), {
  onChange: () => {
    $('input-agent-model').value = ''
    populateAgentModels(undefined, '', true)
    updateChannelTag()
    updateExpectedPreview()
    updateStartButtonState()
  },
})

const comboAgentModel = createComboSelect($('combo-agent-model'), {
  onChange: (val) => {
    $('custom-agent-model-wrap').hidden = val !== '__custom__'
    populateAgentEfforts('')
    updateChannelTag()
    updateExpectedPreview()
  },
})

const comboAgentEffort = createComboSelect($('combo-agent-effort'), {
  onChange: () => updateChannelTag(),
})

const comboExpectedModel = createComboSelect($('combo-expected-model'), {
  onChange: () => updateExpectedPreview(),
})

const comboRuleTarget = createComboSelect($('combo-rule-target'), {
  onChange: () => {},
})

// ============================================================================
// Helpers
// ============================================================================

function formatTime(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleString(state.locale || undefined, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return new Date(ts).toISOString().slice(5, 16)
  }
}

function formatDateShort(iso) {
  return iso ? String(iso).slice(0, 10) : ''
}

function formatPct(prob) {
  if (typeof prob !== 'number' || !Number.isFinite(prob)) return '—'
  return `${(prob * 100).toFixed(1)}%`
}

function buildMatrixSvg(colors, sizeClass = 'fp-svg', onHoverCell = null) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 12 12')
  svg.setAttribute('shape-rendering', 'crispEdges')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', t().matrixCaption)
  svg.classList.add(sizeClass)

  const list = Array.isArray(colors) && colors.length === 144 ? colors : null
  for (let i = 0; i < 144; i++) {
    const rect = document.createElementNS(ns, 'rect')
    rect.setAttribute('x', String(i % 12))
    rect.setAttribute('y', String(Math.floor(i / 12)))
    rect.setAttribute('width', '1')
    rect.setAttribute('height', '1')
    const hex = list ? list[i] : null
    rect.setAttribute('fill', hex || (i % 2 === 0 ? 'var(--bg-subtle)' : 'var(--bg-raised)'))
    if (onHoverCell && hex) {
      rect.onpointerenter = () => onHoverCell({ x: i % 12, y: Math.floor(i / 12), hex })
    }
    svg.appendChild(rect)
  }
  if (onHoverCell) svg.onpointerleave = () => onHoverCell(null)
  return svg
}

function renderEmptyDecor() {
  const mosaic = $('empty-mosaic')
  if (mosaic && mosaic.childElementCount === 0) {
    const ns = 'http://www.w3.org/2000/svg'
    const palette = ['#8b6ef3', '#50b883', '#d17fa2', '#5e9ce6', '#f0d999', '#5eb3ae', '#e0896b', '#a88bfa']
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 6 6')
    svg.setAttribute('shape-rendering', 'crispEdges')
    for (let i = 0; i < 36; i++) {
      const rect = document.createElementNS(ns, 'rect')
      rect.setAttribute('x', String(i % 6))
      rect.setAttribute('y', String(Math.floor(i / 6)))
      rect.setAttribute('width', '1')
      rect.setAttribute('height', '1')
      rect.setAttribute('fill', palette[(i * 7 + (i >> 2) * 3) % palette.length])
      svg.appendChild(rect)
    }
    mosaic.appendChild(svg)
  }
  const stepsEl = $('empty-steps')
  if (stepsEl) {
    stepsEl.replaceChildren()
    t().emptySteps.forEach((label, idx) => {
      const pill = document.createElement('span')
      pill.className = 'empty-step'
      const num = document.createElement('span')
      num.className = 'empty-step-num mono'
      num.textContent = `${idx + 1}.`
      const txt = document.createElement('span')
      txt.textContent = label
      pill.append(num, txt)
      stepsEl.appendChild(pill)
    })
  }
}

function computeMatrixSimilarity(colorsA, colorsB) {
  if (!Array.isArray(colorsA) || !Array.isArray(colorsB) || colorsA.length !== 144 || colorsB.length !== 144) {
    return null
  }
  const toRgb = (hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
  let totalDist = 0
  for (let i = 0; i < 144; i++) {
    const a = toRgb(colorsA[i])
    const b = toRgb(colorsB[i])
    totalDist += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441.67
  }
  return Math.max(0, Math.min(100, Math.round((1 - totalDist / 144) * 100)))
}

function showError(msg) {
  state.error = msg || null
  const el = $('alert-banner')
  el.hidden = !state.error
  el.textContent = state.error || ''
}

function getCurrentHostAgents() {
  const byHost = state.targets.agentsByHost
  if (byHost && Array.isArray(byHost[state.hostId])) return byHost[state.hostId]
  return state.hostId === 'local' ? state.targets.agents ?? [] : []
}

function getCurrentHostInfo() {
  return (state.targets.hosts ?? []).find((h) => h.id === state.hostId) || {
    id: 'local',
    name: t().hostLocal,
    isLocal: true,
    online: true,
  }
}



function updateChannelTag() {
  // Intentionally no-op: mode & host are already clear from the tab and property sheet.
}

function populateExpectedModelOptions() {
  const tr = t()
  const prev = comboExpectedModel.getValue()
  const declared = getCurrentDeclaredModel()
  const autoHit = resolveAutoExpectedModel(declared)
  const autoLabel = autoHit
    ? tr.expectedAutoLabelHit(autoHit.label || autoHit.id)
    : state.libraryModels.length > 0
      ? tr.expectedAutoLabelMiss
      : tr.expectedAutoOption
  const opts = [
    { value: '', label: autoLabel, meta: 'Auto' },
    ...state.libraryModels.map((m) => ({
      value: m.id,
      label: m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id,
      meta: m.family || '',
    })),
  ]
  const nextVal = prev && opts.some((o) => o.value === prev) ? prev : ''
  comboExpectedModel.setOptions(opts, nextVal, false)

  const ruleOpts = state.libraryModels.map((m) => ({
    value: m.id,
    label: m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id,
    meta: m.family || '',
  }))
  comboRuleTarget.setOptions(ruleOpts, comboRuleTarget.getValue() || ruleOpts[0]?.value || '', ruleOpts.length === 0)
}

function updateExpectedPreview() {
  const tr = t()
  const manualVal = comboExpectedModel.getValue()
  if (!manualVal) {
    const autoHit = resolveAutoExpectedModel(getCurrentDeclaredModel())
    const autoLabel = autoHit
      ? tr.expectedAutoLabelHit(autoHit.label || autoHit.id)
      : state.libraryModels.length > 0
        ? tr.expectedAutoLabelMiss
        : tr.expectedAutoOption
    const curOpts = [
      { value: '', label: autoLabel, meta: 'Auto' },
      ...state.libraryModels.map((m) => ({
        value: m.id,
        label: m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id,
        meta: m.family || '',
      })),
    ]
    comboExpectedModel.setOptions(curOpts, '', false)
  }
}

function renderStaticLabels() {
  const tr = t()
  $('btn-sync').title = tr.syncTitle
  $('btn-sync').disabled = state.librarySyncing
  $('btn-sync').classList.toggle('spinning', state.librarySyncing)
  $('btn-sync-label').textContent = state.librarySyncing ? tr.syncingText : tr.syncTitle
  $('btn-refresh-targets').title = tr.refreshTitle
  $('btn-refresh-targets').disabled = state.refreshingTargets
  $('btn-refresh-targets').classList.toggle('spinning', state.refreshingTargets)
  $('btn-rules').title = state.matchRules.length ? `${tr.rulesTitle} (${state.matchRules.length})` : tr.rulesTitle
  $('tab-provider').textContent = tr.modeProvider
  $('tab-agent').textContent = tr.modeAgent
  $('lbl-provider').textContent = tr.lblProvider
  $('lbl-provider-model').textContent = tr.lblProviderModel
  $('lbl-custom-model').textContent = tr.lblCustomModel
  $('input-provider-model').placeholder = tr.customModelPlaceholder
  $('lbl-host').textContent = tr.lblHost
  $('lbl-agent').textContent = tr.lblAgent
  $('lbl-agent-model').textContent = tr.lblAgentModel
  $('lbl-custom-agent-model').textContent = tr.lblCustomAgentModel
  $('lbl-agent-effort').textContent = tr.lblAgentEffort
  $('lbl-expected-short').textContent = tr.lblExpectedShort
  $('input-agent-model').placeholder = tr.agentModelPlaceholder
  $('exec-parallel').textContent = tr.execParallel
  $('exec-serial').textContent = tr.execSerial
  $('btn-start-label').textContent = state.activeRun ? tr.probing : tr.startProbe
  $('btn-cancel').textContent = tr.cancel
  $('empty-title').textContent = tr.emptyTitle
  $('empty-desc').textContent = tr.emptyDesc
  $('history-title').textContent = `${tr.historyTitle} (${state.history.length})`
  $('btn-compare-mode').textContent = state.compareMode ? tr.compareCancel : tr.compareBtn
  $('btn-clear-history').textContent = tr.clearHistory
  $('btn-clear-history').disabled = state.history.length === 0
  $('history-filter').placeholder = tr.filterPlaceholder
  $('compare-title').textContent = tr.compareTitle
  $('btn-close-compare').textContent = tr.close
  renderEmptyDecor()
  updateChannelTag()
  renderLibraryBadge()
  populateExpectedModelOptions()
}

function renderLibraryBadge() {
  const badge = $('lib-badge')
  const tr = t()
  const count = state.libraryMeta?.modelCount || state.libraryModels.length
  badge.replaceChildren()
  const dot = document.createElement('span')
  dot.className = state.librarySyncing
    ? 'lib-dot lib-dot-sync'
    : count > 0
      ? 'lib-dot lib-dot-ok'
      : 'lib-dot'
  const label = document.createElement('span')
  label.textContent = state.librarySyncing
    ? tr.syncingText
    : count > 0
      ? tr.libReady(count)
      : tr.libNotSynced
  badge.title =
    count > 0
      ? tr.modalLibSub(count, formatDateShort(state.libraryMeta?.builtAt))
      : tr.modalLibTitle
  const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  chev.setAttribute('viewBox', '0 0 12 12')
  chev.setAttribute('width', '11')
  chev.setAttribute('height', '11')
  chev.setAttribute('fill', 'none')
  chev.setAttribute('stroke', 'currentColor')
  chev.setAttribute('stroke-width', '1.6')
  chev.setAttribute('stroke-linecap', 'round')
  chev.setAttribute('stroke-linejoin', 'round')
  chev.setAttribute('aria-hidden', 'true')
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', 'M3 4.5L6 7.5L9 4.5')
  chev.appendChild(p)
  badge.append(dot, label, chev)
}

function setMode(mode) {
  closeAllCombos()
  state.mode = mode === 'agent' ? 'agent' : 'provider'
  $('tab-provider').classList.toggle('active', state.mode === 'provider')
  $('tab-provider').setAttribute('aria-selected', String(state.mode === 'provider'))
  $('tab-agent').classList.toggle('active', state.mode === 'agent')
  $('tab-agent').setAttribute('aria-selected', String(state.mode === 'agent'))
  $('provider-fields').hidden = state.mode !== 'provider'
  $('agent-fields').hidden = state.mode !== 'agent'
  updateChannelTag()
  updateExpectedPreview()
  updateStartButtonState()
}

function setConcurrency(next) {
  state.concurrency = next === 'serial' ? 'serial' : 'parallel'
  $('exec-parallel').classList.toggle('active', state.concurrency === 'parallel')
  $('exec-parallel').setAttribute('aria-pressed', String(state.concurrency === 'parallel'))
  $('exec-serial').classList.toggle('active', state.concurrency === 'serial')
  $('exec-serial').setAttribute('aria-pressed', String(state.concurrency === 'serial'))
}

function populateProviderModels(preferredModel) {
  const tr = t()
  const providerId = comboProvider.getValue()
  const provider = state.targets.providers.find((p) => p.id === providerId)
  const models = provider?.models ?? []
  const prev = preferredModel !== undefined ? preferredModel : comboProviderModel.getValue()

  const opts = models.map((m) => ({ value: m, label: m }))
  opts.push({ value: '__custom__', label: tr.customModelOption })

  const nextVal =
    prev && models.includes(prev) ? prev : models.length > 0 ? models[0] : '__custom__'
  comboProviderModel.setOptions(opts, nextVal, !providerId)
  $('custom-provider-model-wrap').hidden = nextVal !== '__custom__'
}

function populateAgentEfforts(preferredEffort) {
  const tr = t()
  const agent = getCurrentHostAgents().find((a) => a.id === comboAgent.getValue())
  const modelId = comboAgentModel.getValue()
  const modelObj = (agent?.models ?? []).find((m) => m.id === modelId)
  const prevEffort = preferredEffort !== undefined ? preferredEffort : comboAgentEffort.getValue()

  let efforts = Array.isArray(modelObj?.efforts) ? modelObj.efforts : []
  if (modelId === '__custom__' && agent) {
    const seen = new Set()
    for (const m of agent.models ?? []) {
      for (const e of m.efforts ?? []) seen.add(e)
    }
    efforts = [...seen]
  }

  const opts = [
    { value: '', label: efforts.length > 0 || modelId === '' ? tr.effortDefault : tr.effortUnsupported },
    ...efforts.map((e) => ({ value: e, label: e })),
  ]
  const nextVal = prevEffort && efforts.includes(prevEffort) ? prevEffort : ''
  comboAgentEffort.setOptions(opts, nextVal, efforts.length === 0)
}

function populateAgentModels(preferredModel, preferredEffort, resetToFirst = false) {
  const tr = t()
  const agent = getCurrentHostAgents().find((a) => a.id === comboAgent.getValue())
  const models = Array.isArray(agent?.models) ? agent.models : []
  const currentVal = comboAgentModel.getValue()
  const prevModel = resetToFirst
    ? undefined
    : preferredModel !== undefined
      ? preferredModel
      : currentVal || undefined

  const opts = [
    { value: '', label: tr.agentDefaultModel },
    ...models.map((m) => ({
      value: m.id,
      label: m.id,
      meta: m.efforts?.length ? `${m.efforts.length}` : '',
    })),
    { value: '__custom__', label: tr.customModelOption },
  ]

  let nextVal = ''
  if (prevModel === undefined) nextVal = models.length > 0 ? models[0].id : ''
  else if (prevModel === '') nextVal = ''
  else if (models.some((m) => m.id === prevModel)) nextVal = prevModel
  else if (preferredModel !== undefined && prevModel !== '__custom__') {
    nextVal = '__custom__'
    $('input-agent-model').value = prevModel
  } else {
    nextVal = models.length > 0 ? models[0].id : ''
  }

  comboAgentModel.setOptions(opts, nextVal, !agent)
  $('custom-agent-model-wrap').hidden = nextVal !== '__custom__'
  populateAgentEfforts(preferredEffort)
}

function renderHostAgents(resetSelection) {
  const tr = t()
  const hostAgents = getCurrentHostAgents()
  const prevA = resetSelection ? '' : comboAgent.getValue()
  if (hostAgents.length === 0) {
    comboAgent.setOptions([{ value: '', label: tr.noAgents }], '', true)
  } else {
    const sorted = [...hostAgents].sort((a, b) => {
      if (a.state === 'ready' && b.state !== 'ready') return -1
      if (a.state !== 'ready' && b.state === 'ready') return 1
      if (a.default && !b.default) return -1
      if (!a.default && b.default) return 1
      return a.id.localeCompare(b.id)
    })
    const aOpts = sorted.map((a) => {
      const title =
        a.name && a.name.toLowerCase() !== a.id.toLowerCase() ? `${a.name} (${a.id})` : a.id
      const stLabel = tr.agentState[a.state] || a.state
      const cnt = Array.isArray(a.models) && a.models.length ? `${a.models.length}` : ''
      return { value: a.id, label: title, meta: cnt ? `${stLabel} · ${cnt}` : stLabel }
    })
    const nextA = prevA && aOpts.some((o) => o.value === prevA) ? prevA : aOpts[0].value
    comboAgent.setOptions(aOpts, nextA, false)
  }
  populateAgentModels(undefined, resetSelection ? '' : undefined, resetSelection)
}

function renderTargets() {
  const tr = t()
  const prevP = comboProvider.getValue()
  if (state.targets.providers.length === 0) {
    comboProvider.setOptions([{ value: '', label: tr.noProviders }], '', true)
  } else {
    const pOpts = state.targets.providers.map((p) => ({
      value: p.id,
      label: p.name,
      meta: `${p.models.length}`,
    }))
    const nextP = prevP && pOpts.some((o) => o.value === prevP) ? prevP : pOpts[0].value
    comboProvider.setOptions(pOpts, nextP, false)
  }
  populateProviderModels()

  const hosts =
    Array.isArray(state.targets.hosts) && state.targets.hosts.length > 0
      ? state.targets.hosts
      : [{ id: 'local', name: tr.hostLocal, isLocal: true, os: '', online: true }]
  $('host-field-wrap').hidden = hosts.length <= 1
  const hOpts = hosts.map((h) => ({
    value: h.id,
    label: h.isLocal ? `${h.name} (${tr.hostLocal})` : h.name,
    meta: h.isLocal ? tr.hostOnline : `${tr.hostRemote} · ${h.online ? tr.hostOnline : tr.hostOffline}`,
  }))
  const nextHost = hOpts.some((o) => o.value === state.hostId) ? state.hostId : hOpts[0].value
  state.hostId = nextHost
  comboHost.setOptions(hOpts, nextHost, false)

  renderHostAgents(false)
  updateChannelTag()
  updateExpectedPreview()
  updateStartButtonState()
}

function updateStartButtonState() {
  const running = Boolean(state.activeRun)
  const hasTarget =
    state.mode === 'provider'
      ? Boolean(comboProvider.getValue())
      : Boolean(comboAgent.getValue())
  const tr = t()
  $('exec-parallel').disabled = running
  $('exec-serial').disabled = running
  $('btn-start').disabled = running || !hasTarget
  $('btn-start-label').textContent = running ? tr.probing : tr.startProbe
  $('btn-cancel').hidden = !running
}

// ============================================================================
// Live 3-Channel Progress
// ============================================================================

let channelNodes = []

function ensureChannelNodes(count) {
  const grid = $('live-channels')
  if (channelNodes.length === count) return
  grid.replaceChildren()
  channelNodes = []
  for (let i = 0; i < count; i++) {
    const box = document.createElement('div')
    box.className = 'channel-box'
    const head = document.createElement('div')
    head.className = 'channel-box-head'
    const label = document.createElement('span')
    const status = document.createElement('span')
    head.append(label, status)

    const track = document.createElement('div')
    track.className = 'bar-track'
    const fill = document.createElement('div')
    fill.className = 'bar-fill'
    track.appendChild(fill)

    const meta = document.createElement('div')
    meta.className = 'channel-meta mono'
    const countSpan = document.createElement('span')
    const pctSpan = document.createElement('span')
    meta.append(countSpan, pctSpan)

    const errEl = document.createElement('div')
    errEl.className = 'channel-error'
    errEl.hidden = true

    box.append(head, track, meta, errEl)
    grid.appendChild(box)
    channelNodes.push({ label, status, fill, countSpan, pctSpan, errEl })
  }
}

function ensureProbingMosaic() {
  const host = $('probing-mosaic')
  if (!host || host.childElementCount > 0) return
  const ns = 'http://www.w3.org/2000/svg'
  const palette = ['#8b6ef3', '#50b883', '#5e9ce6', '#5eb3ae', '#e0896b', '#d17fa2', '#f0d999', '#a88bfa']
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 8 8')
  svg.setAttribute('shape-rendering', 'crispEdges')
  svg.classList.add('probing-mosaic-svg')
  for (let i = 0; i < 64; i++) {
    const rect = document.createElementNS(ns, 'rect')
    rect.setAttribute('x', String(i % 8))
    rect.setAttribute('y', String(Math.floor(i / 8)))
    rect.setAttribute('width', '1')
    rect.setAttribute('height', '1')
    rect.setAttribute('fill', palette[(i * 7 + (i >> 3) * 5) % palette.length])
    rect.style.animationDelay = `${((i * 97) % 1600)}ms`
    svg.appendChild(rect)
  }
  host.appendChild(svg)
}

function renderLiveRun() {
  const probingEl = $('result-probing')
  const peekBanner = $('live-peek-banner')
  const tr = t()
  if (!state.activeRun) {
    probingEl.hidden = true
    peekBanner.hidden = true
    if (state.elapsedTimer) {
      clearInterval(state.elapsedTimer)
      state.elapsedTimer = null
    }
    updateStartButtonState()
    renderResult()
    return
  }

  updateStartButtonState()
  ensureProbingMosaic()
  const showInPlace = state.viewingLive
  probingEl.hidden = !showInPlace
  peekBanner.hidden = showInPlace
  if (showInPlace) {
    $('result-empty').hidden = true
    $('result-body').hidden = true
    $('result-section').classList.remove('has-aura')
  }

  const stageTitle = state.scoring ? tr.scoringText : tr.liveTitle
  $('live-title').textContent = stageTitle
  $('probing-target').textContent = state.activeRun.targetLabel || '—'
  $('probing-sub').textContent =
    state.activeRun.concurrency === 'serial' ? tr.liveSubSerial : tr.liveSubParallel
  $('live-peek-text').textContent = `${stageTitle} · ${state.activeRun.targetLabel || ''}`
  $('btn-return-live').textContent = tr.liveReturnBtn

  const updateElapsed = () => {
    if (!state.activeRun) return
    $('live-elapsed').textContent = `${Math.max(0, Math.floor((Date.now() - state.activeRun.startedAt) / 1000))}s`
  }
  updateElapsed()
  if (!state.elapsedTimer) state.elapsedTimer = setInterval(updateElapsed, 500)

  const channels = state.activeRun.channels ?? []
  ensureChannelNodes(channels.length)
  channels.forEach((ch, idx) => {
    const node = channelNodes[idx]
    node.label.textContent = tr.channelLabel(ch.index)
    node.status.className =
      ch.state === 'done'
        ? 'pill pill-success'
        : ch.state === 'error'
          ? 'pill pill-danger'
          : 'pill pill-info'
    node.status.textContent = tr.states[ch.state] || ch.state

    const pct =
      ch.state === 'done'
        ? 100
        : ch.expected > 0
          ? Math.min(96, Math.round((ch.numbers / ch.expected) * 100))
          : 0

    node.fill.className =
      'bar-fill' +
      (ch.state === 'done' ? ' bar-fill-done' : ch.state === 'error' ? ' bar-fill-err' : ' bar-fill-shimmer')
    node.fill.style.width = `${pct}%`
    node.countSpan.textContent = `${ch.numbers}/${ch.expected}`
    node.pctSpan.textContent = `${pct}%`
    node.errEl.hidden = !ch.error
    node.errEl.textContent = ch.error || ''
  })
}

// ============================================================================
// Results (Clean Editorial Table & Telemetry)
// ============================================================================

function getVerdictBadge(record) {
  const tr = t()
  if (record.decision === 'unscorable') return { text: tr.verdictUnscorable, cls: 'pill pill-danger' }
  if (record.decision === 'not_model') return { text: tr.verdictNotModel, cls: 'pill pill-warning' }
  if (record.decision === 'partial') return { text: tr.verdictPartial, cls: 'pill pill-warning' }
  if (record.verdict === 'match') return { text: tr.verdictMatch, cls: 'pill pill-success' }
  if (record.verdict === 'mismatch') return { text: tr.verdictMismatch, cls: 'pill pill-warning' }
  return { text: tr.verdictCalibrated, cls: 'pill pill-info' }
}

function buildCandidatesTable(candidates, verdict) {
  const chart = document.createElement('div')
  chart.className = 'cand-chart'
  chart.setAttribute('role', 'list')
  if (!candidates || !candidates.length) return chart

  const maxScore = Math.max(...candidates.map((c) => Number(c.score ?? 0)), 1e-6)
  const minScore = Math.min(...candidates.map((c) => Number(c.score ?? 0)), 0)
  const span = Math.max(maxScore - minScore, 1e-6)

  candidates.forEach((cand, idx) => {
    const hasProb = typeof cand.probability === 'number'
    const pct = hasProb ? cand.probability * 100 : ((Number(cand.score ?? 0) - minScore) / span) * 100
    const clampedPct = Math.max(0, Math.min(100, pct))
    const isTop = idx === 0
    const isWarn = isTop && verdict === 'mismatch'
    const row = document.createElement('div')
    row.setAttribute('role', 'listitem')
    row.className =
      'cand-bar-row' +
      (isTop ? (isWarn ? ' cand-top cand-top-warn' : ' cand-top') : clampedPct < 1 ? ' cand-zero' : '')

    const rank = document.createElement('span')
    rank.className = 'cand-rank mono'
    rank.textContent = String(idx + 1).padStart(2, '0')

    const main = document.createElement('div')
    main.className = 'cand-main'
    const name = document.createElement('span')
    name.className = 'cand-name'
    name.textContent = cand.label || cand.display_name || cand.model
    name.title = cand.model
    main.appendChild(name)
    if (cand.family) {
      const fam = document.createElement('span')
      fam.className = 'cand-family'
      fam.textContent = cand.family
      main.appendChild(fam)
    }

    const track = document.createElement('div')
    track.className = 'cand-track'
    track.setAttribute('aria-hidden', 'true')
    const fill = document.createElement('div')
    fill.className = 'cand-fill'
    fill.style.width = clampedPct > 0.05 ? `${Math.max(2.5, clampedPct).toFixed(1)}%` : '0%'
    track.appendChild(fill)

    const prob = document.createElement('span')
    prob.className = 'cand-prob mono'
    prob.textContent = hasProb ? formatPct(cand.probability) : Number(cand.score ?? 0).toFixed(2)

    row.append(rank, main, track, prob)
    chart.appendChild(row)
  })
  return chart
}

function renderResult() {
  const tr = t()
  const emptyEl = $('result-empty')
  const bodyEl = $('result-body')
  if (state.activeRun && state.viewingLive) {
    emptyEl.hidden = true
    bodyEl.hidden = true
    return
  }
  const record = state.history.find((h) => h.id === state.selectedId) || state.history[0] || null

  if (!record) {
    $('result-section').classList.remove('has-aura')
    emptyEl.hidden = false
    bodyEl.hidden = true
    return
  }

  state.selectedId = record.id
  emptyEl.hidden = true
  bodyEl.hidden = false
  bodyEl.replaceChildren()

  // Hero: 118x118 Matrix + Headline + Borderless Metadata List
  const hero = document.createElement('div')
  hero.className = 'result-hero'

  const matrixWrap = document.createElement('div')
  matrixWrap.className = 'matrix-wrap'
  const frame = document.createElement('div')
  frame.className = 'matrix-frame'
  const cardEl = $('result-section')
  if (Array.isArray(record.colors) && record.colors.length === 144) {
    frame.style.setProperty('--fp-glow', record.colors[65])
    cardEl.style.setProperty('--fp-glow-a', record.colors[29])
    cardEl.style.setProperty('--fp-glow-b', record.colors[104])
    cardEl.classList.add('has-aura')
  } else {
    cardEl.classList.remove('has-aura')
  }
  const caption = document.createElement('span')
  caption.className = 'matrix-caption mono'
  caption.textContent = tr.matrixCaption
  frame.appendChild(
    buildMatrixSvg(record.colors, 'fp-svg', (cell) => {
      caption.replaceChildren()
      if (!cell) {
        caption.textContent = tr.matrixCaption
        return
      }
      const sw = document.createElement('span')
      sw.className = 'swatch-dot'
      sw.style.background = cell.hex
      const txt = document.createElement('span')
      txt.textContent = `${cell.x + 1},${cell.y + 1} ${cell.hex}`
      caption.append(sw, txt)
    }),
  )
  matrixWrap.append(frame, caption)

  const summary = document.createElement('div')
  summary.className = 'result-summary'

  const verdictRow = document.createElement('div')
  verdictRow.className = 'verdict-row'
  const badgeInfo = getVerdictBadge(record)
  const tone = badgeInfo.cls.includes('success')
    ? 'ok'
    : badgeInfo.cls.includes('warning')
      ? 'warn'
      : badgeInfo.cls.includes('danger')
        ? 'err'
        : 'info'
  const vFlag = document.createElement('span')
  vFlag.className = `verdict-flag verdict-flag-${tone}`
  const vDot = document.createElement('span')
  vDot.className = 'verdict-dot'
  const vTxt = document.createElement('span')
  vTxt.textContent = badgeInfo.text
  vFlag.append(vDot, vTxt)

  const eyebrowMeta = document.createElement('span')
  eyebrowMeta.className = 'eyebrow-meta mono'
  const modeTxt = record.channel === 'agent' ? tr.modeAgent : tr.modeProvider
  const parts = [modeTxt]
  if (record.concurrency === 'serial') parts.push(tr.execSerial)
  parts.push(formatTime(record.createdAt))
  eyebrowMeta.textContent = parts.join(' · ')
  verdictRow.append(vFlag, eyebrowMeta)

  const headline = document.createElement('div')
  headline.className = 'match-headline'
  const matchHeading = document.createElement('h2')
  matchHeading.className = 'match-name'
  matchHeading.textContent = record.topMatchLabel || record.topMatch || badgeInfo.text
  headline.appendChild(matchHeading)
  if (typeof record.topProbability === 'number') {
    const conf = document.createElement('span')
    conf.className = 'match-conf-text mono' + (record.verdict === 'mismatch' ? ' match-conf-warn' : '')
    conf.textContent = formatPct(record.topProbability)
    headline.appendChild(conf)
  }

  const dl = document.createElement('dl')
  dl.className = 'meta-list'
  const durationStr = record.durationMs ? `${(record.durationMs / 1000).toFixed(1)}s` : '—'
  const expectedVal = record.expectedModelLabel || record.expectedModel || tr.blindLabel
  const rows = [
    [tr.kChannel, record.targetLabel || record.declaredModel || '—'],
    [tr.kExpected, expectedVal],
    [tr.kSamples, `${record.usedOutputs} / 3 · ${durationStr}`],
  ]
  for (const [k, v] of rows) {
    const dt = document.createElement('dt')
    dt.className = 'meta-k'
    dt.textContent = k
    const dd = document.createElement('dd')
    dd.className = 'meta-v'
    dd.style.margin = '0'
    dd.textContent = String(v)
    dd.title = String(v)
    dl.append(dt, dd)
  }

  summary.append(verdictRow, headline, dl)
  hero.append(matrixWrap, summary)
  bodyEl.appendChild(hero)

  // Compact Top 5 Table
  if (record.candidates && record.candidates.length > 0) {
    const cBlock = document.createElement('div')
    cBlock.className = 'candidates-block'
    const h = document.createElement('h3')
    h.className = 'block-label'
    h.textContent = tr.topCandidates
    cBlock.append(h, buildCandidatesTable(record.candidates, record.verdict))
    bodyEl.appendChild(cBlock)
  }

  // Whisper-clean monospace telemetry row
  const tel = document.createElement('div')
  tel.className = 'telemetry-strip mono'
  for (const d of record.diagnostics ?? []) {
    const s = document.createElement('span')
    s.className = d.accepted ? 'tel-item tel-ok' : 'tel-item tel-err'
    const dot = document.createElement('span')
    dot.className = 'tel-dot'
    const tx = document.createElement('span')
    tx.textContent = `#${d.index + 1} ${d.parsed_numbers}/${d.expected_count}`
    s.append(dot, tx)
    tel.appendChild(s)
  }
  if (record.sequence) {
    const ac = document.createElement('span')
    ac.textContent = `${tr.diagAutocorr} ${record.sequence.autocorrelation.toFixed(3)}`
    const ss = document.createElement('span')
    ss.textContent = `${tr.diagSmallStep} ${(record.sequence.small_step_share * 100).toFixed(1)}%`
    tel.append(ac, ss)
  }
  if ((record.samplePreviews ?? []).some((s) => s.truncated)) {
    const w = document.createElement('span')
    w.className = 'tel-warn'
    w.textContent = tr.diagTruncated
    tel.appendChild(w)
  }
  const errs = (record.channelErrors ?? []).filter(Boolean)
  if (errs.length) {
    const e = document.createElement('span')
    e.className = 'tel-err'
    e.textContent = errs[0]
    tel.appendChild(e)
  }
  bodyEl.appendChild(tel)

  // Cross-time same-target drift
  const sameTarget = state.history.filter((h) => h.targetKey === record.targetKey)
  if (sameTarget.length > 1) {
    const uniqueTop = new Set(sameTarget.map((h) => h.topMatch).filter(Boolean))
    const shifted = uniqueTop.size > 1
    const drift = document.createElement('div')
    drift.className = 'drift-box'
    const dHead = document.createElement('div')
    dHead.className = 'drift-head'
    const dTitle = document.createElement('span')
    dTitle.textContent = `${tr.driftTitle} (${sameTarget.length})`
    dHead.appendChild(dTitle)
    if (uniqueTop.size > 0) {
      const dBadge = document.createElement('span')
      dBadge.className = shifted ? 'pill pill-warning' : 'pill pill-success'
      dBadge.textContent = shifted ? tr.driftShifted : tr.driftConsistent
      dHead.appendChild(dBadge)
    }
    const timeline = document.createElement('div')
    timeline.className = 'drift-timeline'
    for (const item of sameTarget.slice(0, 8)) {
      const chip = document.createElement('button')
      chip.type = 'button'
      chip.className = item.id === record.id ? 'drift-chip current' : 'drift-chip'
      chip.textContent = `${formatTime(item.createdAt)} → ${item.topMatchLabel || item.topMatch || '—'} ${formatPct(item.topProbability)}`
      chip.onclick = () => {
        state.selectedId = item.id
        renderResult()
        renderHistory()
      }
      timeline.appendChild(chip)
    }
    drift.append(dHead, timeline)
    bodyEl.appendChild(drift)
  }

  // Footer: Raw replies disclosure + Share link bar
  const footer = document.createElement('div')
  footer.className = 'result-footer'

  if (Array.isArray(record.samplePreviews) && record.samplePreviews.length > 0) {
    const details = document.createElement('details')
    details.className = 'raw-details'
    if (record.usedOutputs === 0) details.open = true
    const sum = document.createElement('summary')
    sum.textContent = tr.rawRepliesTitle
    details.appendChild(sum)

    const list = document.createElement('div')
    list.className = 'raw-list'
    for (const sp of record.samplePreviews) {
      const box = document.createElement('div')
      box.className = 'raw-item'
      const head = document.createElement('div')
      head.className = 'raw-item-head mono'
      const d = record.diagnostics?.[sp.index]
      const left = document.createElement('span')
      left.textContent = `#${sp.index + 1} · ${d ? `${d.parsed_numbers}/${d.expected_count}` : ''} · ${sp.textLength} chars${sp.outputTokens ? ` · ${sp.outputTokens} tok` : ''}`
      head.appendChild(left)
      if (sp.truncated) {
        const badge = document.createElement('span')
        badge.className = 'tel-warn'
        badge.textContent = tr.diagTruncated
        head.appendChild(badge)
      } else if (sp.error) {
        const badge = document.createElement('span')
        badge.className = 'tel-err'
        badge.textContent = sp.error
        head.appendChild(badge)
      }
      const pre = document.createElement('pre')
      pre.className = 'raw-item-pre'
      pre.textContent = sp.textPreview ? (sp.textLength > 600 ? sp.textPreview + '…' : sp.textPreview) : tr.rawEmpty
      box.append(head, pre)
      list.appendChild(box)
    }
    details.appendChild(list)
    footer.appendChild(details)
  }

  const shareRow = document.createElement('div')
  shareRow.className = 'share-row'
  const note = document.createElement('p')
  note.className = 'share-note'
  note.textContent = record.shareUrl ? tr.shareReady : tr.shareNote
  shareRow.appendChild(note)

  if (!record.shareUrl) {
    const shareBtn = document.createElement('button')
    shareBtn.type = 'button'
    shareBtn.className = 'btn btn-xs'
    shareBtn.disabled = state.sharingId === record.id || record.usedOutputs === 0
    shareBtn.textContent = state.sharingId === record.id ? tr.sharingBtn : tr.shareBtn
    shareBtn.onclick = () => {
      state.sharingId = record.id
      showError(null)
      renderResult()
      kettu.postMessage({ type: 'probe:share', recordId: record.id })
    }
    shareRow.appendChild(shareBtn)
  } else {
    const urlInput = document.createElement('input')
    urlInput.type = 'text'
    urlInput.readOnly = true
    urlInput.className = 'share-url-input'
    urlInput.value = record.shareUrl
    urlInput.onclick = () => urlInput.select()
    shareRow.appendChild(urlInput)
  }
  footer.appendChild(shareRow)
  bodyEl.appendChild(footer)
}

function renderCompare() {
  const sec = $('compare-section')
  const grid = $('compare-grid')
  const simEl = $('compare-similarity')
  const tr = t()
  if (!state.compareMode) {
    sec.hidden = true
    return
  }
  sec.hidden = false
  grid.replaceChildren()
  const items = state.compareIds.map((id) => state.history.find((h) => h.id === id)).filter(Boolean)

  if (items.length < 2) {
    simEl.hidden = true
    const hint = document.createElement('p')
    hint.className = 'muted-xs'
    hint.textContent = `${tr.compareHint} (${items.length}/2)`
    grid.appendChild(hint)
    return
  }

  const sim = computeMatrixSimilarity(items[0].colors, items[1].colors)
  simEl.hidden = sim === null
  if (sim !== null) simEl.textContent = tr.compareSimilarity(sim)

  for (const item of items) {
    const col = document.createElement('div')
    col.className = 'compare-col'
    const head = document.createElement('div')
    head.className = 'compare-col-head'
    head.appendChild(buildMatrixSvg(item.colors, 'fp-svg-md'))
    const info = document.createElement('div')
    const title = document.createElement('div')
    title.style.fontWeight = '640'
    title.textContent = item.topMatchLabel || item.topMatch || '—'
    const sub = document.createElement('div')
    sub.className = 'muted-xs'
    sub.textContent = `${item.targetLabel} · ${formatPct(item.topProbability)}`
    const ts = document.createElement('div')
    ts.className = 'muted-xs mono'
    ts.textContent = formatTime(item.createdAt)
    info.append(title, sub, ts)
    head.appendChild(info)
    col.append(head, buildCandidatesTable(item.candidates, item.verdict))
    grid.appendChild(col)
  }
}

function renderHistory() {
  const tr = t()
  const listEl = $('history-list')
  listEl.replaceChildren()
  $('history-title').textContent = `${tr.historyTitle} (${state.history.length})`
  $('btn-clear-history').disabled = state.history.length === 0

  const q = state.filterText.trim().toLowerCase()
  const visible = state.history.filter((h) => {
    if (!q) return true
    return (
      String(h.targetLabel ?? '').toLowerCase().includes(q) ||
      String(h.topMatchLabel ?? '').toLowerCase().includes(q) ||
      String(h.topMatch ?? '').toLowerCase().includes(q) ||
      String(h.expectedModelLabel ?? '').toLowerCase().includes(q)
    )
  })

  if (visible.length === 0) {
    const p = document.createElement('p')
    p.className = 'muted-xs'
    p.style.textAlign = 'center'
    p.style.padding = '14px 6px'
    p.textContent = tr.noHistory
    listEl.appendChild(p)
    return
  }

  for (const item of visible) {
    const row = document.createElement('div')
    const isSel = item.id === state.selectedId
    const cmpIdx = state.compareIds.indexOf(item.id)
    row.className =
      'hist-item' +
      (isSel ? ' selected' : '') +
      (state.compareMode && cmpIdx >= 0 ? ' compare-picked' : '')
    row.tabIndex = 0
    row.role = 'button'

    const onSelect = () => {
      if (state.compareMode) {
        if (state.compareIds.includes(item.id)) state.compareIds = state.compareIds.filter((x) => x !== item.id)
        else state.compareIds = [...state.compareIds.slice(-1), item.id]
        renderCompare()
        renderHistory()
      } else {
        state.selectedId = item.id
        if (state.activeRun) state.viewingLive = false
        renderLiveRun()
        renderResult()
        renderHistory()
      }
    }
    row.onclick = onSelect
    row.onkeydown = (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault()
        onSelect()
      }
    }

    row.appendChild(buildMatrixSvg(item.colors, 'fp-svg-sm'))

    const info = document.createElement('div')
    info.className = 'hist-info'
    const top = document.createElement('div')
    top.className = 'hist-top'
    const titleWrap = document.createElement('div')
    titleWrap.className = 'hist-title-wrap'
    const dot = document.createElement('span')
    dot.className =
      'hist-dot' +
      (item.decision === 'unscorable'
        ? ' hist-dot-err'
        : item.verdict === 'match'
          ? ' hist-dot-match'
          : item.verdict === 'mismatch'
            ? ' hist-dot-mismatch'
            : '')
    const targetSpan = document.createElement('span')
    targetSpan.className = 'hist-target'
    targetSpan.textContent = item.topMatchLabel || item.topMatch || '—'
    titleWrap.append(dot, targetSpan)
    if (state.compareMode && cmpIdx >= 0) {
      const cmpTag = document.createElement('span')
      cmpTag.className = 'hist-cmp-tag mono'
      cmpTag.textContent = cmpIdx === 0 ? 'A' : 'B'
      titleWrap.appendChild(cmpTag)
    }
    const probSpan = document.createElement('span')
    probSpan.className = 'mono'
    probSpan.style.fontSize = '0.75rem'
    probSpan.textContent = formatPct(item.topProbability)
    top.append(titleWrap, probSpan)

    const sub = document.createElement('div')
    sub.className = 'hist-sub'
    const decl = document.createElement('span')
    decl.className = 'hist-target'
    decl.textContent = item.targetLabel
    const ts = document.createElement('span')
    ts.className = 'mono'
    ts.textContent = formatTime(item.createdAt)
    sub.append(decl, ts)

    info.append(top, sub)
    row.appendChild(info)

    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'hist-del'
    del.title = tr.deleteItem
    del.setAttribute('aria-label', tr.deleteItem)
    del.textContent = '×'
    del.onclick = (ev) => {
      ev.stopPropagation()
      kettu.postMessage({ type: 'history:delete', recordId: item.id })
    }
    row.appendChild(del)

    listEl.appendChild(row)
  }
}

// ============================================================================
// Modals (Library Models + Auto-Match Rules)
// ============================================================================

function renderLibraryModal() {
  const modal = $('lib-modal')
  if (!modal.open) return
  const tr = t()
  const models = state.libraryModels
  $('modal-lib-title').textContent = tr.modalLibTitle
  $('btn-close-lib-modal').textContent = tr.close
  $('lib-model-search').placeholder = tr.modalLibSearch
  $('modal-lib-sub').textContent = models.length
    ? tr.modalLibSub(models.length, formatDateShort(state.libraryMeta?.builtAt))
    : state.libraryModelsLoading
      ? tr.modalLibLoading
      : ''

  const chipsEl = $('lib-family-chips')
  chipsEl.replaceChildren()
  const famCounts = new Map()
  for (const m of models) {
    const f = m.family || 'Other'
    famCounts.set(f, (famCounts.get(f) || 0) + 1)
  }
  const families = [...famCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const chipDefs = [
    { key: 'all', label: `${tr.allFamilies} (${models.length})` },
    ...families.map(([fam, cnt]) => ({ key: fam, label: `${fam} (${cnt})` })),
  ]
  for (const def of chipDefs) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'family-chip' + (state.libraryFamily === def.key ? ' active' : '')
    btn.textContent = def.label
    btn.onclick = () => {
      state.libraryFamily = def.key
      renderLibraryModal()
    }
    chipsEl.appendChild(btn)
  }

  const grid = $('lib-model-grid')
  grid.replaceChildren()
  if (state.libraryModelsLoading && models.length === 0) {
    const p = document.createElement('p')
    p.className = 'muted-xs'
    p.textContent = tr.modalLibLoading
    grid.appendChild(p)
    return
  }
  const q = state.librarySearch.trim().toLowerCase()
  const filtered = models.filter((m) => {
    if (state.libraryFamily !== 'all' && (m.family || 'Other') !== state.libraryFamily) return false
    if (!q) return true
    return (
      String(m.label || '').toLowerCase().includes(q) ||
      String(m.id || '').toLowerCase().includes(q) ||
      String(m.family || '').toLowerCase().includes(q)
    )
  })

  if (filtered.length === 0) {
    const p = document.createElement('p')
    p.className = 'muted-xs'
    p.textContent = models.length === 0 ? tr.modalLibEmpty : tr.noMatches
    grid.appendChild(p)
    return
  }

  for (const m of filtered) {
    const card = document.createElement('div')
    card.className = 'lib-model-card'
    const top = document.createElement('div')
    top.className = 'lib-model-top'
    const name = document.createElement('span')
    name.className = 'lib-model-name'
    name.textContent = m.label || m.id
    const fam = document.createElement('span')
    fam.className = 'cand-family'
    fam.textContent = m.family || ''
    top.append(name, fam)

    const idEl = document.createElement('div')
    idEl.className = 'lib-model-id mono'
    idEl.textContent = m.id

    const meta = document.createElement('div')
    meta.className = 'lib-model-meta mono'
    const rep = document.createElement('span')
    rep.textContent = m.replies ? tr.repliesLabel(m.replies) : ''
    const upd = document.createElement('span')
    upd.textContent = formatDateShort(m.updated)
    meta.append(rep, upd)

    card.append(top, idEl, meta)
    grid.appendChild(card)
  }
}

function renderRulesModal() {
  const modal = $('rules-modal')
  if (!modal.open) return
  const tr = t()
  $('modal-rules-title').textContent = tr.modalRulesTitle
  $('modal-rules-sub').textContent = tr.modalRulesSub
  $('btn-close-rules-modal').textContent = tr.close
  $('rules-builtin-summary').textContent = tr.rulesBuiltinSummary
  $('rule-pattern-input').placeholder = tr.rulePatternPlaceholder
  $('btn-add-rule').textContent = tr.ruleAddBtn

  const list = $('rules-list')
  list.replaceChildren()
  if (state.matchRules.length === 0) {
    const p = document.createElement('p')
    p.className = 'muted-xs'
    p.style.textAlign = 'center'
    p.style.padding = '10px 0'
    p.textContent = tr.rulesEmpty
    list.appendChild(p)
    return
  }
  for (const r of state.matchRules) {
    const row = document.createElement('div')
    row.className = 'rule-row'
    const expr = document.createElement('div')
    expr.className = 'rule-expr'
    const pat = document.createElement('span')
    pat.className = 'rule-pattern'
    pat.textContent = r.pattern
    const arrow = document.createElement('span')
    arrow.className = 'muted-xs'
    arrow.textContent = '→'
    const target = document.createElement('span')
    const found = state.libraryModels.find((m) => m.id === r.targetModel)
    target.textContent = found?.label ? `${found.label} (${r.targetModel})` : r.targetModel
    expr.append(pat, arrow, target)

    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-ghost btn-xs'
    del.textContent = '×'
    del.onclick = () => kettu.postMessage({ type: 'rules:delete', id: r.id })
    row.append(expr, del)
    list.appendChild(row)
  }
}

let supportsDisplayTransition
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  getComputedStyle(probe).display
  probe.style.display = 'none'
  supportsDisplayTransition = getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransition
}

async function closeDialogAnimated(modal) {
  if (!modal.open) return
  if (!(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay())) {
    modal.setAttribute('data-closing', '')
    const anims = modal.getAnimations ? modal.getAnimations({ subtree: true }) : []
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ])
    }
    if (!modal.hasAttribute('data-closing')) return
    modal.removeAttribute('data-closing')
  }
  modal.close()
}

function bindModalDismiss(modal, closeBtn) {
  closeBtn.onclick = () => closeDialogAnimated(modal)
  modal.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    closeDialogAnimated(modal)
  })
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    modal.addEventListener('click', (ev) => {
      if (ev.target !== modal) return
      const rect = modal.getBoundingClientRect()
      const inside =
        rect.top <= ev.clientY &&
        ev.clientY <= rect.top + rect.height &&
        rect.left <= ev.clientX &&
        ev.clientX <= rect.left + rect.width
      if (!inside) closeDialogAnimated(modal)
    })
  }
}

bindModalDismiss($('lib-modal'), $('btn-close-lib-modal'))
bindModalDismiss($('rules-modal'), $('btn-close-rules-modal'))

// ============================================================================
// Actions & Kettu Bridge
// ============================================================================

function triggerProbeFromForm() {
  closeAllCombos()
  showError(null)
  const expectedModel = comboExpectedModel.getValue()
  if (state.mode === 'provider') {
    const providerId = comboProvider.getValue()
    const provider = state.targets.providers.find((p) => p.id === providerId)
    const modelVal = comboProviderModel.getValue()
    const model = modelVal === '__custom__' ? $('input-provider-model').value.trim() : modelVal
    if (!providerId) return

    state.viewingLive = true
    state.activeRun = {
      runId: 'starting',
      channel: 'provider',
      concurrency: state.concurrency,
      targetLabel: `${provider?.name || providerId} / ${model || 'default'}`,
      startedAt: Date.now(),
      channels: [0, 1, 2].map((index) => ({ index, state: 'pending', numbers: 0, expected: 310, error: null })),
    }
    renderLiveRun()
    kettu.postMessage({
      type: 'probe:start',
      channel: 'provider',
      concurrency: state.concurrency,
      providerId,
      providerName: provider?.name || providerId,
      model,
      expectedModel,
    })
  } else {
    const hostInfo = getCurrentHostInfo()
    const agentId = comboAgent.getValue()
    const agent = getCurrentHostAgents().find((a) => a.id === agentId)
    const modelVal = comboAgentModel.getValue()
    const model = modelVal === '__custom__' ? $('input-agent-model').value.trim() : modelVal
    const effort = comboAgentEffort.getValue()
    if (!agentId) return
    const agentName = agent?.name && agent.name !== agentId ? `${agent.name} (${agentId})` : agentId
    const hostPrefix = !hostInfo.isLocal ? `[${hostInfo.name}] ` : ''

    state.viewingLive = true
    state.activeRun = {
      runId: 'starting',
      channel: 'agent',
      concurrency: state.concurrency,
      targetLabel: `${hostPrefix}${agentName}${model ? ` / ${model}` : ''}${effort ? ` [${effort}]` : ''}`,
      startedAt: Date.now(),
      channels: [0, 1, 2].map((index) => ({ index, state: 'starting', numbers: 0, expected: 310, error: null })),
    }
    renderLiveRun()
    kettu.postMessage({
      type: 'probe:start',
      channel: 'agent',
      concurrency: state.concurrency,
      hostId: state.hostId,
      hostName: hostInfo.name,
      agentId,
      agentName,
      model,
      effort,
      expectedModel,
    })
  }
}

function applyPrefill(prefill) {
  if (!prefill) return
  if (prefill.recordId) {
    state.selectedId = prefill.recordId
    renderResult()
    renderHistory()
    return
  }
  if (prefill.mode === 'agent') {
    setMode('agent')
    state.hostId = 'local'
    comboHost.setValue('local', true)
    renderHostAgents(false)
    if (prefill.agent && getCurrentHostAgents().some((a) => a.id === prefill.agent)) {
      comboAgent.setValue(prefill.agent, true)
    }
    populateAgentModels(prefill.model ?? '', prefill.effort ?? '')
    comboExpectedModel.setValue('', true)
    updateChannelTag()
    updateExpectedPreview()
    updateStartButtonState()
    if (prefill.autostart && !state.activeRun && comboAgent.getValue()) triggerProbeFromForm()
  } else if (prefill.mode === 'provider') {
    setMode('provider')
    if (prefill.provider && state.targets.providers.some((p) => p.id === prefill.provider)) {
      comboProvider.setValue(prefill.provider, true)
      populateProviderModels()
    }
    updateChannelTag()
    updateExpectedPreview()
    updateStartButtonState()
  }
}

$('tab-provider').onclick = () => setMode('provider')
$('tab-agent').onclick = () => setMode('agent')
$('exec-parallel').onclick = () => setConcurrency('parallel')
$('exec-serial').onclick = () => setConcurrency('serial')
$('input-provider-model').oninput = () => updateExpectedPreview()
$('input-agent-model').oninput = () => {
  updateChannelTag()
  updateExpectedPreview()
}
$('btn-refresh-targets').onclick = () => {
  state.refreshingTargets = true
  renderStaticLabels()
  kettu.postMessage({ type: 'targets:refresh' })
}
$('lib-badge').onclick = () => {
  const modal = $('lib-modal')
  state.librarySearch = ''
  state.libraryFamily = 'all'
  $('lib-model-search').value = ''
  if (!modal.open) modal.showModal()
  if (state.libraryModels.length === 0) {
    state.libraryModelsLoading = true
    kettu.postMessage({ type: 'library:models' })
  }
  renderLibraryModal()
}
$('lib-model-search').oninput = (ev) => {
  state.librarySearch = ev.target.value
  renderLibraryModal()
}
$('btn-rules').onclick = () => {
  const modal = $('rules-modal')
  if (!modal.open) modal.showModal()
  if (state.libraryModels.length === 0) kettu.postMessage({ type: 'library:models' })
  renderRulesModal()
}
$('rule-add-form').onsubmit = (ev) => {
  ev.preventDefault()
  const pat = $('rule-pattern-input').value.trim()
  const targetModel = comboRuleTarget.getValue()
  if (!pat || !targetModel) return
  $('rule-pattern-input').value = ''
  kettu.postMessage({ type: 'rules:add', pattern: pat, targetModel })
}
$('btn-sync').onclick = () => {
  state.librarySyncing = true
  showError(null)
  renderStaticLabels()
  kettu.postMessage({ type: 'library:sync', force: true })
}
$('probe-form').onsubmit = (ev) => {
  ev.preventDefault()
  triggerProbeFromForm()
}
$('btn-cancel').onclick = () => {
  $('btn-cancel').disabled = true
  kettu.postMessage({ type: 'probe:cancel' })
}
$('btn-return-live').onclick = () => {
  state.viewingLive = true
  renderLiveRun()
}
$('btn-compare-mode').onclick = () => {
  state.compareMode = !state.compareMode
  if (!state.compareMode) state.compareIds = []
  else if (state.selectedId) state.compareIds = [state.selectedId]
  renderStaticLabels()
  renderCompare()
  renderHistory()
}
$('btn-close-compare').onclick = () => {
  state.compareMode = false
  state.compareIds = []
  renderStaticLabels()
  renderCompare()
  renderHistory()
}
let clearHistoryArmTimer = null
let clearHistoryArmed = false
function disarmClearHistory() {
  clearHistoryArmed = false
  if (clearHistoryArmTimer) {
    clearTimeout(clearHistoryArmTimer)
    clearHistoryArmTimer = null
  }
  const btn = $('btn-clear-history')
  if (btn) btn.textContent = t().clearHistory
}
$('btn-clear-history').onclick = () => {
  if (!clearHistoryArmed) {
    clearHistoryArmed = true
    $('btn-clear-history').textContent = state.locale === 'zh' ? '确认清空?' : 'Confirm?'
    clearHistoryArmTimer = setTimeout(disarmClearHistory, 5000)
    return
  }
  disarmClearHistory()
  kettu.postMessage({ type: 'history:clear' })
}
$('history-filter').oninput = (ev) => {
  state.filterText = ev.target.value
  renderHistory()
}

kettu.onMessage((msg) => {
  if (!msg || typeof msg !== 'object') return

  if (msg.type === 'state:init') {
    state.targets = msg.targets || { providers: [], hosts: [], agentsByHost: {}, agents: [] }
    state.history = Array.isArray(msg.history) ? msg.history : []
    state.libraryMeta = msg.libraryMeta || null
    state.libraryModels = Array.isArray(msg.libraryModels) ? msg.libraryModels : []
    state.matchRules = Array.isArray(msg.matchRules) ? msg.matchRules : []
    state.activeRun = msg.activeRun || null
    state.scoring = false
    if (!state.selectedId && state.history.length > 0) state.selectedId = state.history[0].id
    if ((state.targets.agents?.length ?? 0) === 0 && state.targets.providers.length > 0) setMode('provider')
    else setMode(state.mode)
    renderStaticLabels()
    renderTargets()
    renderLiveRun()
    renderResult()
    renderHistory()
    if (msg.prefill) applyPrefill(msg.prefill)
    if (state.libraryModels.length === 0) kettu.postMessage({ type: 'library:models' })
    return
  }

  if (msg.type === 'targets:updated') {
    state.refreshingTargets = false
    state.targets = msg.targets || state.targets
    renderStaticLabels()
    renderTargets()
    return
  }

  if (msg.type === 'host:agents') {
    if (!state.targets.agentsByHost) state.targets.agentsByHost = {}
    state.targets.agentsByHost[msg.hostId] = Array.isArray(msg.agents) ? msg.agents : []
    if (msg.hostId === state.hostId) {
      renderHostAgents(false)
      updateChannelTag()
      updateExpectedPreview()
      updateStartButtonState()
    }
    return
  }

  if (msg.type === 'probe:prefill') {
    applyPrefill(msg.prefill)
    return
  }

  if (msg.type === 'library:progress') {
    state.librarySyncing = true
    $('btn-sync').disabled = true
    $('btn-sync').classList.add('spinning')
    renderLibraryBadge()
    const banner = $('lib-progress')
    banner.hidden = false
    const stageText = t().libStages[msg.stage] || ''
    const mbInfo =
      msg.loaded && msg.total
        ? ` (${(msg.loaded / 1048576).toFixed(1)}/${(msg.total / 1048576).toFixed(1)} MB)`
        : ''
    $('lib-progress-text').textContent = stageText + mbInfo
    $('lib-progress-pct').textContent = `${msg.percent ?? 0}%`
    $('lib-progress-fill').style.width = `${msg.percent ?? 0}%`
    return
  }

  if (msg.type === 'library:ready') {
    state.librarySyncing = false
    state.libraryMeta = msg.meta || state.libraryMeta
    if (Array.isArray(msg.models)) state.libraryModels = msg.models
    $('lib-progress').hidden = true
    renderStaticLabels()
    renderLibraryModal()
    return
  }

  if (msg.type === 'library:models') {
    state.libraryModelsLoading = false
    state.libraryModels = Array.isArray(msg.models) ? msg.models : []
    if (msg.meta) state.libraryMeta = msg.meta
    renderLibraryBadge()
    populateExpectedModelOptions()
    renderLibraryModal()
    renderRulesModal()
    return
  }

  if (msg.type === 'rules:updated') {
    state.matchRules = Array.isArray(msg.matchRules) ? msg.matchRules : []
    renderStaticLabels()
    renderRulesModal()
    return
  }

  if (msg.type === 'library:error') {
    state.librarySyncing = false
    $('lib-progress').hidden = true
    showError(msg.error)
    renderStaticLabels()
    return
  }

  if (msg.type === 'probe:progress') {
    const isNewRun = !state.activeRun || (state.activeRun.runId !== 'starting' && state.activeRun.runId !== msg.runId)
    if (isNewRun) state.viewingLive = true
    state.activeRun = { ...msg, concurrency: msg.concurrency || state.activeRun?.concurrency || state.concurrency }
    state.scoring = false
    $('btn-cancel').disabled = false
    renderLiveRun()
    return
  }

  if (msg.type === 'probe:scoring') {
    state.scoring = true
    renderLiveRun()
    return
  }

  if (msg.type === 'probe:complete') {
    state.activeRun = null
    state.viewingLive = true
    state.scoring = false
    $('btn-cancel').disabled = false
    state.history = Array.isArray(msg.history) ? msg.history : state.history
    if (msg.record?.id) state.selectedId = msg.record.id
    renderLiveRun()
    renderStaticLabels()
    renderResult()
    renderHistory()
    return
  }

  if (msg.type === 'probe:cancelled') {
    state.activeRun = null
    state.scoring = false
    $('btn-cancel').disabled = false
    renderLiveRun()
    renderStaticLabels()
    return
  }

  if (msg.type === 'probe:error') {
    state.activeRun = null
    state.scoring = false
    $('btn-cancel').disabled = false
    showError(msg.error)
    renderLiveRun()
    renderStaticLabels()
    return
  }

  if (msg.type === 'probe:shared') {
    state.sharingId = null
    state.history = Array.isArray(msg.history) ? msg.history : state.history
    renderResult()
    renderHistory()
    return
  }

  if (msg.type === 'probe:shareError') {
    state.sharingId = null
    showError(msg.error)
    renderResult()
    return
  }

  if (msg.type === 'history:updated') {
    state.history = Array.isArray(msg.history) ? msg.history : []
    if (!state.history.some((h) => h.id === state.selectedId)) {
      state.selectedId = state.history[0]?.id ?? null
    }
    state.compareIds = state.compareIds.filter((id) => state.history.some((h) => h.id === id))
    renderResult()
    renderCompare()
    renderHistory()
  }
})

kettu.onLocale((nextLocale) => {
  state.locale = nextLocale
  renderStaticLabels()
  renderTargets()
  renderLiveRun()
  renderResult()
  renderHistory()
})

renderStaticLabels()
kettu.postMessage({ type: 'init' })
