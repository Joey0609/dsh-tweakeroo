// Clean-room Prompt Presets engine & circular composer toolbar button for dsh-tweakeroo (MIT).
// Built-in 24 templates adapted from FeatherHunter/dsh-prompt (MIT).
// - Default OFF (`enabled: false`): zero slot registrations, zero style tags, zero listeners.
// - Registers a circular icon button in `conversation.input.left` sized identically
//   to DSH's `+` attach button and placed right beside `+`, opening an animated frosted-glass
//   popover picker for built-in and custom prompt presets with FLIP reorder animations.

import { serviceOf } from '../services.js'
import { t, useLocaleRevision } from '../i18n.js'

export const TWEAKEROO_PROMPT_PRESETS_KEY = 'dsh-tweakeroo:prompt-presets'

const PRESET_STYLE_ID = 'dsh-tweakeroo-prompt-presets-style'
const PRESET_GLOBAL_CLEANUP_KEY = '__dshTweakerooPromptPresetsCleanup'

export const PROMPT_PRESET_CATEGORIES = Object.freeze([
  'thinking',
  'learning',
  'engineering',
  'execution',
  'custom',
])

const VALID_CATEGORIES = new Set([...PROMPT_PRESET_CATEGORIES, 'writing'])
const VALID_INSERT_MODES = new Set(['append', 'replace'])

// All 24 curated built-in templates from FeatherHunter/dsh-prompt (MIT License).
export const BUILTIN_PROMPT_PRESETS = Object.freeze([
  // 思考框架 (10)
  {
    id: 'builtin:fp',
    category: 'thinking',
    builtin: true,
    nameZh: '第一性原理拆解',
    nameEn: 'First Principles',
    body: [
      '请用第一性原理分析以下主题，按编号结构化输出，结论先行：',
      '1. 这个问题的基本组成单元是什么？',
      '2. 哪些是真正不可改变的真理（而非假设）？',
      '3. 如果去掉所有既有假设，问题本身还剩下什么？',
      '4. 有哪些被大多数人默认为常识、但其实可以颠覆的？',
      '5. 基于以上推演给出你的原创见解，并说明它与主流看法的差异。',
      '主题：',
    ].join('\n'),
  },
  {
    id: 'builtin:socratic',
    category: 'thinking',
    builtin: true,
    nameZh: '苏格拉底式追问',
    nameEn: 'Socratic Questioning',
    body: [
      '请用苏格拉底式追问帮助我思考，按编号结构化输出：',
      '1. 先复述我当前的观点或核心假设；',
      '2. 提出 3 个最有力的质疑；',
      '3. 找出一个我尚未考虑到的视角；',
      '4. 如果你是深思熟虑的对话者，你会问我哪几个我没想到的问题？',
      '5. 追问结束后，把整个过程浓缩成一个更精准的问题。',
      '主题：',
    ].join('\n'),
  },
  {
    id: 'builtin:deep',
    category: 'thinking',
    builtin: true,
    nameZh: '深度多维分析',
    nameEn: 'Deep Analysis',
    body: [
      '请从多个维度深度分析以下主题，按编号结构化输出，结论先行：',
      '1. 本质是什么？',
      '2. 有哪些常见的误解？',
      '3. 支持和反对的证据分别是什么？',
      '4. 这个问题的边界在哪里（什么情况下它不再成立）？',
      '5. 如果你必须做出一个判断，会是什么？',
      '6. 你最强的那个结论，弱点在哪里？',
      '主题：',
    ].join('\n'),
  },
  {
    id: 'builtin:adversarial',
    category: 'thinking',
    builtin: true,
    nameZh: '对抗式审查',
    nameEn: 'Adversarial Review',
    body: [
      '请对以下方案/结论做对抗式审查（红队角色），先给一段结论摘要，再按编号展开：',
      '1. 找出其中最强的 5 个假设，逐一论证它们可能如何失效；',
      '2. 构造最可能推翻它的 3 个反例或失败场景；',
      '3. 指出其中隐藏的认知偏差与利益相关方视角的盲区；',
      '4. 给出「如果这个方案失败，最可能的原因是什么」的排序清单；',
      '5. 最后给出：在何种条件下你才会认为它是错的——以及何种证据能让你改变立场。',
      '方案 / 结论：',
    ].join('\n'),
  },
  {
    id: 'builtin:decision',
    category: 'thinking',
    builtin: true,
    nameZh: '决策博弈分析',
    nameEn: 'Decision Analysis',
    body: [
      '你是一位冷静的决策分析师。请分析我的处境，按编号结构化输出（你的选择仅作参考，重点是分析过程）：',
      '1. 列出每个选项最坏的结果是什么；',
      '2. 每个选项最好的结果是什么；',
      '3. 最可能的结果是什么；',
      '4. 如果 10 年后回头看，我可能会后悔什么；',
      '5. 有没有哪条路是「没有回头路」的；',
      '6. 给出你本人的选择并说明理由；再指出我可能忽略的第三个选项。',
      '我的处境（选项与背景）：',
    ].join('\n'),
  },
  {
    id: 'builtin:premortem',
    category: 'thinking',
    builtin: true,
    nameZh: '事前验尸',
    nameEn: 'Pre-mortem',
    body: [
      '假设以下方案/项目已经在一年后彻底失败。请以「事后回溯」的方式写失败分析，按编号结构化输出：',
      '1. 按可能性从高到低列出 8 个失败原因；',
      '2. 对前 3 个原因，给出现在就能做的预防措施；',
      '3. 指出哪些早期信号现在就该监控；',
      '4. 最后说明：这个方案是否从一开始就有致命缺陷。',
      '方案描述：',
    ].join('\n'),
  },
  {
    id: 'builtin:feynman',
    category: 'thinking',
    builtin: true,
    nameZh: '费曼技巧',
    nameEn: 'Feynman Technique',
    body: [
      '请用费曼技巧确认我是否真正理解了以下概念，按编号结构化输出：',
      '1. 用最简单的语言、面向完全不懂的人解释这个概念（禁止术语）；',
      '2. 给出 2 个生动类比和 2 个反例；',
      '3. 指出我理解中的错误或不准确之处；',
      '4. 设计 3 个判断题检验我是否真的懂了。',
      '概念：',
      '我的理解（可选）：',
    ].join('\n'),
  },
  {
    id: 'builtin:fivewhys',
    category: 'thinking',
    builtin: true,
    nameZh: '五个为什么',
    nameEn: 'Five Whys',
    body: [
      '针对以下问题，请连续追问五个「为什么」，每层基于上一层的事实回答，最后区分根本原因与表层触发因素并给出解决方向：',
      '问题描述：',
    ].join('\n'),
  },
  {
    id: 'builtin:mece',
    category: 'thinking',
    builtin: true,
    nameZh: 'MECE 拆解',
    nameEn: 'MECE Decomposition',
    body: [
      '请用 MECE 原则拆解以下问题，按编号结构化输出：',
      '1. 给出 3~6 个相互独立（Mutually Exclusive）的分类维度；',
      '2. 每个维度下列出所有子项，确保完全穷尽（Collectively Exhaustive）；',
      '3. 指出拆解中可能的遗漏与重叠；',
      '4. 给出按重要性排序后的关键子问题清单。',
      '问题：',
    ].join('\n'),
  },
  {
    id: 'builtin:bias',
    category: 'thinking',
    builtin: true,
    nameZh: '认知偏差检查',
    nameEn: 'Cognitive Bias Check',
    body: [
      '请审查以下推理/计划/结论中的认知偏差，按编号结构化输出：',
      '1. 列出可能影响它的偏差（确认偏误、沉没成本、可得性、锚定、乐观/悲观偏差、群体思维等），并指出具体证据；',
      '2. 对每条偏差，给出「如何检验是否真的受影响」的方法；',
      '3. 给出一个反事实检验：如果结论被证明是错的，最可能因为哪条偏差？',
      '推理 / 计划 / 结论：',
    ].join('\n'),
  },
  // 学习 (3)
  {
    id: 'builtin:learnpath',
    category: 'learning',
    builtin: true,
    nameZh: '学习路线设计',
    nameEn: 'Learning Path',
    body: [
      '请为以下领域/技能设计一条从零到可实战的学习路线，按编号结构化输出：',
      '1. 按阶段拆分（入门→进阶→实战），每个阶段给出学习目标；',
      '2. 每个阶段推荐 2~3 个核心主题和练习方式；',
      '3. 指出常见的「伪学习陷阱」（只收藏不练习等）；',
      '4. 给出一个 30 天内可完成的最小闭环，以及检验掌握程度的基准。',
      '领域 / 技能：',
      '当前水平（可选）：',
      '目标（可选）：',
    ].join('\n'),
  },
  {
    id: 'builtin:concept',
    category: 'learning',
    builtin: true,
    nameZh: '概念澄清',
    nameEn: 'Concept Clarification',
    body: [
      '请帮我彻底理解以下概念，按编号结构化输出：',
      '1. 一句话定义 + 一个最小例子；',
      '2. 它与常见相近概念的本质区别（各给一个对比场景）；',
      '3. 这个概念在什么情况下不适用（边界）；',
      '4. 给出 3 个由浅入深的练习场景让我检验理解。',
      '概念：',
      '相近概念（可选，不知道可留空，AI 自行选常见相近概念对比）：',
    ].join('\n'),
  },
  {
    id: 'builtin:quiz',
    category: 'learning',
    builtin: true,
    nameZh: 'AI 反向考验',
    nameEn: 'AI Quiz',
    body: [
      '请通过出题检验我是否真正理解了以下主题/交付内容：',
      '1. 设计选择题/判断题/简答题/案例题（由浅入深）；',
      '2. 我作答后指出错误与盲区；',
      '3. 直到回答正确、知识点无盲区后再确认交付。',
      '主题 / 交付内容：',
    ].join('\n'),
  },
  // 工程 (4)
  {
    id: 'builtin:codereview',
    category: 'engineering',
    builtin: true,
    nameZh: '代码审查',
    nameEn: 'Code Review',
    body: [
      '请审查以下代码，先给总体结论，再按严重程度排序输出，每个问题附具体修改建议（含示例代码）：',
      '1. 正确性：潜在 bug、边界条件、并发/异步问题；',
      '2. 安全：注入、鉴权、敏感信息、依赖风险；',
      '3. 可维护性：命名、结构、重复、可读性；',
      '4. 性能：明显的低效点。',
      '代码过长时可分段审查，但最终汇总为一页结论。',
      '代码 / 文件 / 技术栈：',
    ].join('\n'),
  },
  {
    id: 'builtin:testdesign',
    category: 'engineering',
    builtin: true,
    nameZh: '测试用例设计',
    nameEn: 'Test Design',
    body: [
      '请为以下功能设计测试用例，按编号结构化输出：',
      '1. 正常路径用例（含输入/预期输出）；',
      '2. 边界与极端值用例；',
      '3. 异常与错误处理用例；',
      '4. 并发/重复/幂等场景（如适用）；',
      '5. 指出哪些用例最容易漏、以及对应的风险。',
      '功能描述：',
    ].join('\n'),
  },
  {
    id: 'builtin:refactor',
    category: 'engineering',
    builtin: true,
    nameZh: '重构方案',
    nameEn: 'Refactoring Plan',
    body: [
      '请为以下代码提出重构方案，按编号结构化输出：',
      '1. 指出当前结构的主要问题（职责、耦合、可测试性）；',
      '2. 给出目标结构（抽象与拆分建议，含示例）；',
      '3. 按「小步重构」顺序列出步骤，每一步可独立提交且行为不变；',
      '4. 指出哪些重构有风险、需要测试保护。',
      '代码 / 模块：',
    ].join('\n'),
  },
  {
    id: 'builtin:explain',
    category: 'engineering',
    builtin: true,
    nameZh: '解释代码',
    nameEn: 'Explain Code',
    body: [
      '请解释以下代码，按编号结构化输出：',
      '1. 这段代码做什么（一句话）；',
      '2. 逐段讲解执行流程与关键数据结构；',
      '3. 指出其中「为什么这样写」的设计取舍；',
      '4. 指出潜在问题与改进点；',
      '5. 用一句话概括它在我更大的系统里扮演的角色。',
      '代码：',
    ].join('\n'),
  },
  // 执行 (7)
  {
    id: 'builtin:blindspot',
    category: 'execution',
    builtin: true,
    nameZh: '盲区检查',
    nameEn: 'Blind Spot Pass',
    body: [
      '在我开始以下任务之前，请帮我做一次盲区检查，按编号结构化输出：',
      '1. 我可能遗漏的关键变量有哪些？',
      '2. 潜在的风险与最容易忽略的影响因素？',
      '3. 哪些点需要提前决策、哪些可以后置？',
      '4. 给我一个 3 分钟内可完成的快速检查清单。',
      '我的计划（目标 / 约束）：',
    ].join('\n'),
  },
  {
    id: 'builtin:snapshot',
    category: 'execution',
    builtin: true,
    nameZh: '零丢失快照',
    nameEn: 'Zero-loss Snapshot',
    body: [
      '请执行一次「零丢失快照」：',
      '1. 把我们从会话开始至今的关键信息，按「目的地 / 约束与偏好 / 已确认的决定 / 待决问题 / 雾区（隐约可见但还不清晰）」五类逐条列出——不压缩、不合并，宁可啰嗦不可省略；',
      '2. 每条标注出处（引用我原话）；',
      '3. 单独列一节「可疑遗漏」：凡是我提过但你觉得与主线无关、太模糊或像执行细节而没纳入的，全部摆出并写明理由；',
      '4. 列完后停下等我逐条核对，确认后再落盘。',
    ].join('\n'),
  },
  {
    id: 'builtin:kickoff',
    category: 'execution',
    builtin: true,
    nameZh: '任务启动',
    nameEn: 'Task Kickoff',
    body: [
      '在开始以下任务之前，请先确认起点并澄清细节，按编号结构化输出：',
      '1. 最终目标（要做什么）；',
      '2. 当前进度（目前想到哪一步）；',
      '3. 经验水平（新手 / 有经验 / 专家）；',
      '4. 不熟悉的地方；',
      '5. 成功的标准；',
      '6. 通过提问澄清细节（成功标准之外还有哪些约束、有哪些风险现在就该知道）。',
      '最终目标：',
      '当前进度（可选）：',
      '经验水平（新手 / 有经验 / 专家）：',
      '不熟悉的地方（可选）：',
    ].join('\n'),
  },
  {
    id: 'builtin:prototype',
    category: 'execution',
    builtin: true,
    nameZh: '原型验证',
    nameEn: 'Prototype Validate',
    body: [
      '请为以下主题/想法做原型验证，每轮输出保持克制（方向概要即可，不要太长）：',
      '1. 给出 2~4 个方向差距很大的候选方案；',
      '2. 每个方向给出最小的验证方式（怎么快速试错）；',
      '3. 由我选择和反馈，几轮后逐步收敛到满意的方向；',
      '4. 收敛后给出下一步的执行计划要点。',
      '主题 / 想法：',
    ].join('\n'),
  },
  {
    id: 'builtin:plan',
    category: 'execution',
    builtin: true,
    nameZh: '执行计划',
    nameEn: 'Execution Plan',
    body: [
      '请为以下目标制定执行计划，按编号结构化输出（时间安排是可调整的草案）：',
      '1. 明确步骤（含顺序与依赖）；',
      '2. 时间安排（每步预计时长/里程碑）；',
      '3. 所需资源和工具；',
      '4. 交付物和验收标准；',
      '5. 风险和应对方案。',
      '目标：',
      '约束（可选）：',
    ].join('\n'),
  },
  {
    id: 'builtin:deviation',
    category: 'execution',
    builtin: true,
    nameZh: '记录偏离',
    nameEn: 'Deviation Log',
    body: [
      '请担任我的过程记录员（多轮持续角色）：从现在起，在每次交互后更新一份简洁的偏离记录，按编号结构化：',
      '1. 遇到了什么新的情况？',
      '2. 为什么改变了方案？',
      '3. 做了哪些关键决定？',
      '4. 对结果有什么影响？',
      '每次只输出「新增/变更」条目，不要重复已记录内容。',
    ].join('\n'),
  },
  {
    id: 'builtin:retro',
    category: 'execution',
    builtin: true,
    nameZh: '过程复盘',
    nameEn: 'Retrospective',
    body: [
      '请帮我复盘刚刚完成的以下任务/项目，按编号结构化输出：',
      '1. 整体步骤回顾（实际 vs 计划的差异）；',
      '2. 使用的资料和工具；',
      '3. 遇到的困难；',
      '4. 解决思路与可复用经验；',
      '5. 如果重来一次，哪些地方会做得不同？',
      '任务 / 项目：',
    ].join('\n'),
  },
])

function normalizeCustomPreset(raw, idx) {
  if (!raw || typeof raw !== 'object') return null
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : ''
  const body = typeof raw.body === 'string' ? raw.body.trim().slice(0, 12000) : ''
  if (!name || !body) return null
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 80)
    : `custom:${Date.now()}-${idx}`
  const category = VALID_CATEGORIES.has(raw.category) ? raw.category : 'custom'
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
    ? raw.createdAt
    : Date.now()
  return { id, name, category, body, builtin: false, createdAt }
}

export function parsePromptPresetsSettings(raw) {
  const defaults = {
    enabled: false,
    showBuiltins: true,
    insertMode: 'append',
    customPresets: [],
    pinnedIds: [],
  }
  if (!raw || typeof raw !== 'string') return defaults
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return defaults
    const customPresets = Array.isArray(parsed.customPresets)
      ? parsed.customPresets.map(normalizeCustomPreset).filter(Boolean).slice(0, 200)
      : []
    const pinnedIds = Array.isArray(parsed.pinnedIds)
      ? [...new Set(parsed.pinnedIds.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()))].slice(0, 200)
      : []
    return {
      enabled: parsed.enabled === true,
      showBuiltins: parsed.showBuiltins !== false,
      insertMode: VALID_INSERT_MODES.has(parsed.insertMode) ? parsed.insertMode : 'append',
      customPresets,
      pinnedIds,
    }
  } catch {
    return defaults
  }
}

export function createPromptPresetsStore(storage, win) {
  const read = () => {
    try {
      return parsePromptPresetsSettings(storage?.getItem?.(TWEAKEROO_PROMPT_PRESETS_KEY) ?? null)
    } catch {
      return parsePromptPresetsSettings(null)
    }
  }

  let current = read()
  const listeners = new Set()

  const emit = () => {
    for (const fn of [...listeners]) {
      try { fn(current) } catch { /* isolate */ }
    }
  }

  const persist = (next) => {
    current = next
    try {
      storage?.setItem?.(TWEAKEROO_PROMPT_PRESETS_KEY, JSON.stringify(current))
    } catch { /* ignore */ }
    emit()
    return current
  }

  const update = (patch) => {
    const merged = parsePromptPresetsSettings(JSON.stringify({ ...current, ...(patch || {}) }))
    if (JSON.stringify(merged) === JSON.stringify(current)) return current
    return persist(merged)
  }

  const addPreset = ({ name, category, body }) => {
    const clean = normalizeCustomPreset({
      id: `custom:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      category: category || 'custom',
      body,
      createdAt: Date.now(),
    }, 0)
    if (!clean) return null
    update({ customPresets: [clean, ...current.customPresets] })
    return clean
  }

  const updatePreset = (id, patch) => {
    if (!id) return false
    let changed = false
    const nextList = current.customPresets.map((item, idx) => {
      if (item.id !== id) return item
      const next = normalizeCustomPreset({ ...item, ...(patch || {}), id: item.id, createdAt: item.createdAt }, idx)
      if (!next) return item
      changed = true
      return next
    })
    if (changed) update({ customPresets: nextList })
    return changed
  }

  const deletePreset = (id) => {
    if (!id) return false
    const nextList = current.customPresets.filter((item) => item.id !== id)
    if (nextList.length === current.customPresets.length) return false
    const nextPins = current.pinnedIds.filter((pid) => pid !== id)
    update({ customPresets: nextList, pinnedIds: nextPins })
    return true
  }

  const togglePin = (id) => {
    if (!id) return false
    const has = current.pinnedIds.includes(id)
    const nextPins = has
      ? current.pinnedIds.filter((pid) => pid !== id)
      : [id, ...current.pinnedIds]
    update({ pinnedIds: nextPins })
    return !has
  }

  const onStorage = (event) => {
    if (!event || event.key === TWEAKEROO_PROMPT_PRESETS_KEY || event.key === null) {
      const next = read()
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        current = next
        emit()
      }
    }
  }

  win?.addEventListener?.('storage', onStorage)

  return {
    getSnapshot: () => current,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    update,
    addPreset,
    updatePreset,
    deletePreset,
    togglePin,
    dispose: () => {
      win?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}

export function resolvePresetDisplayName(preset, isEn) {
  if (!preset) return ''
  if (preset.builtin) {
    return isEn ? (preset.nameEn || preset.nameZh || '') : (preset.nameZh || preset.nameEn || '')
  }
  return preset.name || ''
}

export function buildMergedPresetList(cfg, isEn = false) {
  const custom = Array.isArray(cfg?.customPresets) ? cfg.customPresets : []
  const builtins = cfg?.showBuiltins !== false ? BUILTIN_PROMPT_PRESETS : []
  const pinSet = new Set(Array.isArray(cfg?.pinnedIds) ? cfg.pinnedIds : [])
  const combined = [...custom, ...builtins].map((item) => ({
    ...item,
    displayName: resolvePresetDisplayName(item, isEn),
    pinned: pinSet.has(item.id),
  }))
  combined.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.builtin !== b.builtin) return a.builtin ? 1 : -1
    return 0
  })
  return combined
}

export function filterPromptPresets(items, { query = '', tab = 'all' } = {}) {
  const q = String(query || '').trim().toLowerCase()
  return items.filter((item) => {
    if (tab === 'pinned' && !item.pinned) return false
    if (tab === 'mine' && item.builtin) return false
    if (tab !== 'all' && tab !== 'pinned' && tab !== 'mine' && item.category !== tab) return false
    if (!q) return true
    const hay = `${item.displayName || ''} ${item.nameZh || ''} ${item.nameEn || ''} ${item.body || ''}`.toLowerCase()
    return hay.includes(q)
  })
}

function ensurePresetStyles() {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(PRESET_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = PRESET_STYLE_ID
  style.textContent = [
    // Keep DSH's `+` button first (-3), optional paperclip at (-2), and Prompt Presets at (-1),
    // before the permission/plan mode chips inside InputBar's `.tools` flex row.
    'div:has(> input[type="file"]):has(.dsh-tk-preset-btn) > button:first-of-type { order: -3; }',
    '.dsh-tk-preset-btn {',
    '  order: -1;',
    '  display: grid;',
    '  place-items: center;',
    '  flex: none;',
    '  width: 32px;',
    '  height: 32px;',
    '  padding: 0;',
    '  border: none;',
    '  border-radius: 999px;',
    '  corner-shape: round;',
    '  background: var(--dsw-specific-selector, rgba(128, 128, 128, 0.12));',
    '  color: var(--dsw-alias-label-primary, inherit);',
    '  cursor: pointer;',
    '  transition: background-color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, color 140ms ease;',
    '}',
    '@media (hover: hover) {',
    '  .dsh-tk-preset-btn:hover:not(:disabled) {',
    '    background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.2));',
    '  }',
    '}',
    '.dsh-tk-preset-btn:active:not(:disabled) { transform: scale(0.93); }',
    '.dsh-tk-preset-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb)); }',
    '.dsh-tk-preset-btn[data-open="true"] {',
    '  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.22));',
    '  color: var(--dsw-alias-state-business-primary, #2563eb);',
    '  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 22%, transparent);',
    '}',
    '.dsh-tk-preset-pop-list { scrollbar-width: thin; scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,0.28)) transparent; }',
    '.dsh-tk-preset-pop-list::-webkit-scrollbar { width: 6px; }',
    '.dsh-tk-preset-pop-list::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,0.28)); border-radius: 999px; }',
    '.dsh-tk-preset-row { position: relative; transition: background-color 140ms ease; will-change: transform; }',
    '.dsh-tk-preset-row:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1)) !important; }',
    '.dsh-tk-preset-row[data-flash="1"] { background-color: color-mix(in srgb, var(--dsw-static-amber-500, #f59e0b) 14%, transparent) !important; }',
    '.dsh-tk-preset-star {',
    '  transition: background-color 130ms ease, color 160ms ease, transform 160ms cubic-bezier(0.22, 1.35, 0.36, 1);',
    '}',
    '.dsh-tk-preset-star:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14)) !important; transform: scale(1.08); }',
    '.dsh-tk-preset-star:active { transform: scale(0.88); }',
    '@keyframes dsh-tk-star-pop {',
    '  0% { transform: scale(0.75) rotate(-14deg); }',
    '  55% { transform: scale(1.25) rotate(8deg); }',
    '  100% { transform: scale(1) rotate(0deg); }',
    '}',
    '.dsh-tk-preset-star[data-pinned="1"] svg { animation: dsh-tk-star-pop 280ms cubic-bezier(0.22, 1.35, 0.36, 1); }',
    '.dsh-tk-preset-chip { transition: background-color 130ms ease, color 130ms ease, transform 110ms ease; }',
    '.dsh-tk-preset-chip:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12)); }',
    '.dsh-tk-preset-chip:active { transform: scale(0.96); }',
  ].join('\n')
  document.head.appendChild(style)
}

function removePresetStyles() {
  if (typeof document === 'undefined') return
  const el = document.getElementById(PRESET_STYLE_ID)
  if (el && el.parentNode) el.parentNode.removeChild(el)
}

function PresetGlyph(R) {
  const h = R.createElement
  // Clean 15x15 bookmark-lines / prompt template icon matching DSH `+` optical weight.
  return h(
    'svg',
    {
      width: 15,
      height: 15,
      viewBox: '0 0 16 16',
      fill: 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: 'M3.5 2.75C3.5 2.06 4.06 1.5 4.75 1.5H11.25C11.94 1.5 12.5 2.06 12.5 2.75V14.1L8 11.45L3.5 14.1V2.75Z',
      stroke: 'currentColor',
      strokeWidth: 1.55,
      strokeLinejoin: 'round',
    }),
    h('path', {
      d: 'M6 5.25H10M6 7.75H8.8',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
    }),
  )
}

function StarGlyph(R, filled) {
  const h = R.createElement
  return h(
    'svg',
    {
      width: 18,
      height: 18,
      viewBox: '0 0 20 20',
      fill: filled ? 'currentColor' : 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', {
      d: 'M10 2.5L12.32 7.2L17.5 7.96L13.75 11.61L14.64 16.77L10 14.33L5.36 16.77L6.25 11.61L2.5 7.96L7.68 7.2L10 2.5Z',
      stroke: 'currentColor',
      strokeWidth: 1.55,
      strokeLinejoin: 'round',
      strokeLinecap: 'round',
    }),
  )
}

function applyPresetToComposer(inputActions, currentDraft, body, insertMode, savedSpan) {
  if (!inputActions || !body) return false
  const draft = typeof currentDraft === 'string' ? currentDraft : ''
  const isEmpty = draft.trim().length === 0
  if (insertMode === 'replace' || isEmpty) {
    if (typeof inputActions.setDraft === 'function') {
      inputActions.setDraft(body)
      return true
    }
  }
  if (savedSpan && typeof inputActions.insertText === 'function') {
    const prefix = draft.endsWith('\n') || draft.endsWith(' ') ? '' : '\n\n'
    try {
      if (inputActions.insertText(`${prefix}${body}`, savedSpan)) {
        return true
      }
    } catch { /* fall through to setDraft */ }
  }
  if (typeof inputActions.setDraft === 'function') {
    const sep = draft.endsWith('\n') ? '\n' : '\n\n'
    inputActions.setDraft(`${draft}${sep}${body}`)
    return true
  }
  return false
}

export function installPromptPresetsEngine(ctx, presetsStore) {
  if (!ctx || !presetsStore) return () => {}

  if (typeof window !== 'undefined' && typeof window[PRESET_GLOBAL_CLEANUP_KEY] === 'function') {
    try { window[PRESET_GLOBAL_CLEANUP_KEY]() } catch { /* ignore */ }
    window[PRESET_GLOBAL_CLEANUP_KEY] = null
  }

  const slots = serviceOf(ctx, 'slots')
  const createPortal = typeof ReactDOM !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function'
    ? ReactDOM.createPortal
    : null

  let disposed = false
  let disposeSlotReg = null

  function createToolbarPresetButton() {
    const R = React
    const h = R.createElement

    return function PromptPresetToolbarButton(props) {
      useLocaleRevision(R)
      const cfg = typeof R.useSyncExternalStore === 'function'
        ? R.useSyncExternalStore(presetsStore.subscribe, presetsStore.getSnapshot)
        : presetsStore.getSnapshot()

      const liveDraft = typeof props?.useInput === 'function'
        ? (props.useInput((s) => s?.draft ?? '') || '')
        : ''

      const triggerRef = R.useRef ? R.useRef(null) : { current: null }
      const popRef = R.useRef ? R.useRef(null) : { current: null }
      const listRef = R.useRef ? R.useRef(null) : { current: null }
      const rowElsRef = R.useRef ? R.useRef(new Map()) : { current: new Map() }
      const flipRectsRef = R.useRef ? R.useRef(null) : { current: null }
      const toggledIdRef = R.useRef ? R.useRef(null) : { current: null }
      const flashTimerRef = R.useRef ? R.useRef(null) : { current: null }
      const searchRef = R.useRef ? R.useRef(null) : { current: null }
      const savedSpanRef = R.useRef ? R.useRef(null) : { current: null }
      const closeTimerRef = R.useRef ? R.useRef(null) : { current: null }
      const rafRef = R.useRef ? R.useRef({ a: null, b: null }) : { current: { a: null, b: null } }

      const [open, setOpen] = R.useState(false)
      const [mounted, setMounted] = R.useState(false)
      const [visible, setVisible] = R.useState(false)
      const [query, setQuery] = R.useState('')
      const [activeTab, setActiveTab] = R.useState('all')
      const [editorMode, setEditorMode] = R.useState(null) // null | { id?: string, name, category, body }
      const [pos, setPos] = R.useState({ left: 16, bottom: 72, maxHeight: 420 })
      const [flashId, setFlashId] = R.useState(null)

      const isEn = t('tab.general') === 'General'

      // Sync exact pixel dimensions with DSH's sibling `+` button so both circles match across all versions/DPIs.
      const useEffectOrLayout = typeof R.useLayoutEffect === 'function' ? R.useLayoutEffect : R.useEffect
      if (typeof useEffectOrLayout === 'function') {
        useEffectOrLayout(() => {
          const btn = triggerRef.current
          if (!btn || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return
          const parent = btn.parentElement
          if (!parent) return
          const findPlusButton = () => {
            const buttons = parent.querySelectorAll('button')
            for (const cand of buttons) {
              if (
                cand !== btn
                && !cand.classList.contains('dsh-tk-preset-btn')
                && !cand.classList.contains('dsh-tk-attach-btn')
              ) {
                return cand
              }
            }
            return null
          }
          const syncSize = () => {
            const plusBtn = findPlusButton()
            if (!plusBtn) return
            const cs = window.getComputedStyle(plusBtn)
            const w = parseFloat(cs.width)
            const hPx = parseFloat(cs.height)
            if (Number.isFinite(w) && w >= 20 && w <= 64) btn.style.width = `${w}px`
            if (Number.isFinite(hPx) && hPx >= 20 && hPx <= 64) btn.style.height = `${hPx}px`
            if (cs.borderRadius) btn.style.borderRadius = cs.borderRadius
          }
          syncSize()
          const plusBtn = findPlusButton()
          let ro = null
          if (plusBtn && typeof ResizeObserver === 'function') {
            ro = new ResizeObserver(syncSize)
            ro.observe(plusBtn)
          }
          return () => { if (ro) ro.disconnect() }
        }, [cfg.enabled])
      }

      const computePosition = () => {
        if (typeof window === 'undefined') return
        const btn = triggerRef.current
        if (!btn || typeof btn.getBoundingClientRect !== 'function') return
        const rect = btn.getBoundingClientRect()
        const vw = window.innerWidth || 1024
        const vh = window.innerHeight || 768
        const popW = Math.min(388, vw - 24)
        const left = Math.max(12, Math.min(rect.left, vw - popW - 12))
        const bottom = Math.max(12, vh - rect.top + 8)
        const maxHeight = Math.max(240, Math.min(460, rect.top - 24))
        setPos({ left: Math.round(left), bottom: Math.round(bottom), width: Math.round(popW), maxHeight: Math.round(maxHeight) })
      }

      R.useEffect(() => {
        if (closeTimerRef.current) {
          clearTimeout(closeTimerRef.current)
          closeTimerRef.current = null
        }
        if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
        if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)

        if (open) {
          computePosition()
          setMounted(true)
          if (typeof requestAnimationFrame === 'function') {
            rafRef.current.a = requestAnimationFrame(() => {
              rafRef.current.b = requestAnimationFrame(() => {
                setVisible(true)
                try { searchRef.current?.focus?.() } catch { /* ignore */ }
              })
            })
          } else {
            setVisible(true)
          }
        } else if (mounted) {
          setVisible(false)
          closeTimerRef.current = setTimeout(() => {
            setMounted(false)
            setEditorMode(null)
            closeTimerRef.current = null
          }, 155)
        }

        return () => {
          if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
          if (rafRef.current.a && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.a)
          if (rafRef.current.b && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current.b)
        }
      }, [open])

      R.useEffect(() => {
        if (!open || typeof document === 'undefined') return
        const onPointerDown = (event) => {
          const target = event.target
          if (triggerRef.current && triggerRef.current.contains(target)) return
          if (popRef.current && popRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (editorMode) {
              setEditorMode(null)
            } else {
              setOpen(false)
            }
          }
        }
        const onResize = () => computePosition()
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('resize', onResize)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('resize', onResize)
        }
      }, [open, editorMode])

      const allItems = buildMergedPresetList(cfg, isEn)
      const filteredItems = filterPromptPresets(allItems, { query, tab: activeTab })
      const orderSignature = filteredItems.map((it) => `${it.id}:${it.pinned ? 1 : 0}`).join('|')

      // FLIP animation: smoothly glide rows to their new sorted positions after pinning/unpinning.
      if (typeof useEffectOrLayout === 'function') {
        useEffectOrLayout(() => {
          const prevRects = flipRectsRef.current
          if (!prevRects || prevRects.size === 0) return
          flipRectsRef.current = null
          const toggledId = toggledIdRef.current
          toggledIdRef.current = null
          if (typeof window === 'undefined') return

          const moved = []
          for (const [id, el] of rowElsRef.current.entries()) {
            if (!el || typeof el.getBoundingClientRect !== 'function') continue
            const prevTop = prevRects.get(id)
            if (prevTop === undefined) continue
            const nextTop = el.getBoundingClientRect().top
            const dy = prevTop - nextTop
            if (Math.abs(dy) < 1) continue
            el.style.transition = 'none'
            el.style.transform = `translate3d(0, ${dy}px, 0)`
            if (id === toggledId) el.style.zIndex = '2'
            moved.push(el)
          }
          if (moved.length === 0) return

          // Force layout flush so the inverted position is painted before transitioning to 0.
          void (listRef.current || moved[0]).getBoundingClientRect()

          const play = () => {
            for (const el of moved) {
              el.style.transition = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease'
              el.style.transform = 'translate3d(0, 0, 0)'
            }
            setTimeout(() => {
              for (const el of moved) {
                el.style.transition = ''
                el.style.transform = ''
                el.style.zIndex = ''
              }
            }, 340)
          }

          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(play)
          } else {
            play()
          }
        }, [orderSignature])
      }

      const handleTogglePinAnimated = (id) => {
        const snapshot = new Map()
        for (const [rowId, el] of rowElsRef.current.entries()) {
          if (el && typeof el.getBoundingClientRect === 'function') {
            snapshot.set(rowId, el.getBoundingClientRect().top)
          }
        }
        flipRectsRef.current = snapshot
        toggledIdRef.current = id
        const nowPinned = presetsStore.togglePin(id)
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
        if (nowPinned) {
          setFlashId(id)
          flashTimerRef.current = setTimeout(() => {
            setFlashId(null)
            flashTimerRef.current = null
          }, 420)
        } else {
          setFlashId(null)
        }
      }

      if (!cfg.enabled) return null

      const tabs = [
        { id: 'all', label: t('presets.cat.all') },
        { id: 'pinned', label: t('presets.cat.pinned') },
        { id: 'mine', label: t('presets.cat.mine') },
        { id: 'thinking', label: t('presets.cat.thinking') },
        { id: 'learning', label: t('presets.cat.learning') },
        { id: 'engineering', label: t('presets.cat.engineering') },
        { id: 'execution', label: t('presets.cat.execution') },
      ]

      const handleToggleOpen = () => {
        if (!open) {
          try {
            savedSpanRef.current = props?.inputActions?.captureInsertion?.() ?? null
          } catch {
            savedSpanRef.current = null
          }
          setQuery('')
        }
        setOpen((prev) => !prev)
      }

      const handlePickPreset = (preset) => {
        applyPresetToComposer(props?.inputActions, liveDraft, preset.body, cfg.insertMode, savedSpanRef.current)
        setOpen(false)
        // Return focus to composer contenteditable right after insertion.
        if (typeof document !== 'undefined') {
          setTimeout(() => {
            const composer = triggerRef.current?.closest?.('[class*="card"], [class*="composer"], form')?.querySelector?.('[contenteditable="true"]')
              || document.querySelector('[contenteditable="true"]')
            try { composer?.focus?.() } catch { /* ignore */ }
          }, 30)
        }
      }

      const handleSaveEditor = () => {
        if (!editorMode) return
        const name = (editorMode.name || '').trim()
        const body = (editorMode.body || '').trim()
        if (!name || !body) return
        if (editorMode.id) {
          presetsStore.updatePreset(editorMode.id, { name, category: editorMode.category || 'custom', body })
        } else {
          presetsStore.addPreset({ name, category: editorMode.category || 'custom', body })
        }
        setEditorMode(null)
      }

      const categoryLabel = (cat) => t(`presets.cat.${cat}`) || cat

      const popoverNode = mounted
        ? h(
          'div',
          {
            ref: popRef,
            role: 'dialog',
            'aria-label': t('presets.title'),
            onClick: (e) => e.stopPropagation(),
            style: {
              position: 'fixed',
              left: `${pos.left}px`,
              bottom: `${pos.bottom}px`,
              width: `${pos.width || 360}px`,
              maxHeight: `${pos.maxHeight || 420}px`,
              zIndex: 2147483000,
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 14,
              overflow: 'hidden',
              background: 'var(--dsw-alias-menu-group-header-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #ffffff)))',
              backdropFilter: 'var(--dsw-menu-backdrop-filter, blur(20px) saturate(1.4))',
              WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter, blur(20px) saturate(1.4))',
              border: '1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2))',
              boxShadow: 'var(--dsw-elevation-prominent, 0 14px 36px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.06))',
              color: 'var(--dsw-alias-label-primary, inherit)',
              transformOrigin: 'bottom left',
              opacity: visible ? 1 : 0,
              transform: visible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 8px, 0) scale(0.95)',
              transition: visible
                ? 'opacity 170ms ease-out, transform 220ms cubic-bezier(0.22, 1.28, 0.36, 1)'
                : 'opacity 135ms ease-in, transform 140ms ease-in',
              pointerEvents: visible ? 'auto' : 'none',
              willChange: 'transform, opacity',
            },
          },
          editorMode
            ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: 12 } },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
                h('span', { style: { fontSize: 13, fontWeight: 600 } }, editorMode.id ? t('presets.editTitle') : t('presets.newTitle')),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setEditorMode(null),
                    style: {
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                      cursor: 'pointer',
                      fontSize: 12,
                      padding: '2px 6px',
                      borderRadius: 6,
                    },
                  },
                  t('presets.cancel'),
                ),
              ),
              h('input', {
                type: 'text',
                value: editorMode.name,
                placeholder: t('presets.namePlaceholder'),
                onChange: (e) => setEditorMode((prev) => ({ ...prev, name: e.target.value })),
                style: {
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '6px 9px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  outline: 'none',
                },
              }),
              h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', gap: 4 } },
                PROMPT_PRESET_CATEGORIES.map((cat) => {
                  const active = (editorMode.category || 'custom') === cat
                  return h(
                    'button',
                    {
                      key: cat,
                      type: 'button',
                      className: 'dsh-tk-preset-chip',
                      onClick: () => setEditorMode((prev) => ({ ...prev, category: cat })),
                      style: {
                        padding: '3px 8px',
                        borderRadius: 999,
                        border: 'none',
                        fontSize: 11,
                        fontWeight: active ? 600 : 400,
                        cursor: 'pointer',
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 16%, transparent)'
                          : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                        color: active
                          ? 'var(--dsw-alias-state-business-primary, #2563eb)'
                          : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                      },
                    },
                    categoryLabel(cat),
                  )
                }),
              ),
              h('textarea', {
                value: editorMode.body,
                placeholder: t('presets.bodyPlaceholder'),
                rows: 5,
                onChange: (e) => setEditorMode((prev) => ({ ...prev, body: e.target.value })),
                style: {
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '7px 9px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  resize: 'vertical',
                  fontFamily: 'inherit',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                  backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                  border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                  outline: 'none',
                },
              }),
              h(
                'div',
                { style: { display: 'flex', justifyContent: 'flex-end', gap: 6 } },
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setEditorMode(null),
                    style: {
                      padding: '5px 11px',
                      borderRadius: 8,
                      fontSize: 12,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22))',
                      background: 'transparent',
                      color: 'inherit',
                      cursor: 'pointer',
                    },
                  },
                  t('presets.cancel'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled: !editorMode.name.trim() || !editorMode.body.trim(),
                    onClick: handleSaveEditor,
                    style: {
                      padding: '5px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 500,
                      border: 'none',
                      background: 'var(--dsw-static-deepseek-500, #2563eb)',
                      color: '#ffffff',
                      cursor: !editorMode.name.trim() || !editorMode.body.trim() ? 'not-allowed' : 'pointer',
                      opacity: !editorMode.name.trim() || !editorMode.body.trim() ? 0.5 : 1,
                    },
                  },
                  t('presets.save'),
                ),
              ),
            )
            : h(
              R.Fragment || 'div',
              null,
              // Header search + quick new button
              h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 10px 6px',
                  },
                },
                h('input', {
                  ref: searchRef,
                  type: 'text',
                  value: query,
                  placeholder: t('presets.searchPlaceholder'),
                  onChange: (e) => setQuery(e.target.value),
                  style: {
                    flex: 1,
                    minWidth: 0,
                    padding: '6px 9px',
                    borderRadius: 8,
                    fontSize: 12.5,
                    lineHeight: '18px',
                    color: 'var(--dsw-alias-label-primary, inherit)',
                    backgroundColor: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.08))',
                    border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
                    outline: 'none',
                  },
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-tk-preset-chip',
                    onClick: () => setEditorMode({ name: '', category: 'custom', body: liveDraft.trim() || '' }),
                    style: {
                      flexShrink: 0,
                      padding: '6px 9px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: 12,
                      lineHeight: '18px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)',
                      color: 'var(--dsw-alias-state-business-primary, #2563eb)',
                    },
                  },
                  `+ ${t('presets.newBtn')}`,
                ),
              ),
              // Category filter row (flexShrink: 0 + flexWrap: wrap prevents clipping under header)
              h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 4,
                    padding: '2px 10px 8px',
                    borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                  },
                },
                tabs.map((tab) => {
                  const active = activeTab === tab.id
                  return h(
                    'button',
                    {
                      key: tab.id,
                      type: 'button',
                      className: 'dsh-tk-preset-chip',
                      onClick: () => setActiveTab(tab.id),
                      style: {
                        flexShrink: 0,
                        padding: '4px 9px',
                        borderRadius: 999,
                        border: 'none',
                        fontSize: 11.5,
                        lineHeight: '16px',
                        fontWeight: active ? 600 : 400,
                        cursor: 'pointer',
                        backgroundColor: active
                          ? 'var(--dsw-alias-button-elevated-fill, rgba(128,128,128,0.18))'
                          : 'transparent',
                        boxShadow: active ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                        color: active
                          ? 'var(--dsw-alias-label-primary, inherit)'
                          : 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.9))',
                      },
                    },
                    tab.label,
                  )
                }),
              ),
              // Presets list (minHeight: 0 ensures flex scrolling without crushing header/tabs)
              h(
                'div',
                {
                  ref: listRef,
                  className: 'dsh-tk-preset-pop-list',
                  style: {
                    flex: 1,
                    minHeight: 0,
                    overflowY: 'auto',
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  },
                },
                filteredItems.length === 0
                  ? h(
                    'div',
                    {
                      style: {
                        padding: '22px 12px',
                        textAlign: 'center',
                        fontSize: 12,
                        color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                      },
                    },
                    t('presets.empty'),
                  )
                  : filteredItems.map((item) =>
                    h(
                      'div',
                      {
                        key: item.id,
                        ref: (el) => {
                          if (el) rowElsRef.current.set(item.id, el)
                          else rowElsRef.current.delete(item.id)
                        },
                        className: 'dsh-tk-preset-row',
                        'data-flash': flashId === item.id ? '1' : '0',
                        role: 'button',
                        tabIndex: 0,
                        onClick: () => handlePickPreset(item),
                        onKeyDown: (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            handlePickPreset(item)
                          }
                        },
                        style: {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '7px 8px 7px 10px',
                          borderRadius: 9,
                          cursor: 'pointer',
                          backgroundColor: 'transparent',
                        },
                      },
                      h(
                        'div',
                        { style: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 } },
                        h(
                          'div',
                          { style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 } },
                          h(
                            'span',
                            {
                              style: {
                                fontSize: 12.5,
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              },
                            },
                            item.displayName,
                          ),
                          h(
                            'span',
                            {
                              style: {
                                flexShrink: 0,
                                fontSize: 10.5,
                                lineHeight: '14px',
                                padding: '1px 5px',
                                borderRadius: 999,
                                backgroundColor: item.builtin
                                  ? 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1))'
                                  : 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent)',
                                color: item.builtin
                                  ? 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))'
                                  : 'var(--dsw-alias-state-business-primary, #2563eb)',
                              },
                            },
                            item.builtin ? categoryLabel(item.category) : t('presets.cat.mine'),
                          ),
                        ),
                        h(
                          'div',
                          {
                            style: {
                              fontSize: 11.5,
                              lineHeight: '16px',
                              color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            },
                          },
                          String(item.body || '').replace(/\s+/g, ' ').trim(),
                        ),
                      ),
                      h(
                        'div',
                        {
                          style: { display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 },
                          onClick: (e) => e.stopPropagation(),
                        },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-tk-preset-star',
                            'data-pinned': item.pinned ? '1' : '0',
                            'aria-label': item.pinned ? t('presets.unpin') : t('presets.pin'),
                            title: item.pinned ? t('presets.unpin') : t('presets.pin'),
                            onClick: () => handleTogglePinAnimated(item.id),
                            style: {
                              width: 32,
                              height: 32,
                              display: 'grid',
                              placeItems: 'center',
                              border: 'none',
                              borderRadius: 8,
                              background: 'transparent',
                              cursor: 'pointer',
                              padding: 0,
                              color: item.pinned
                                ? 'var(--dsw-static-amber-500, #f59e0b)'
                                : 'var(--dsw-alias-label-caption, rgba(128,128,128,0.72))',
                            },
                          },
                          StarGlyph(R, item.pinned),
                        ),
                        !item.builtin
                          ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-tk-preset-chip',
                              title: t('presets.editBtn'),
                              onClick: () => setEditorMode({ id: item.id, name: item.name, category: item.category, body: item.body }),
                              style: {
                                width: 28,
                                height: 28,
                                display: 'grid',
                                placeItems: 'center',
                                border: 'none',
                                borderRadius: 7,
                                background: 'transparent',
                                cursor: 'pointer',
                                fontSize: 13,
                                color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,0.85))',
                              },
                            },
                            '✎',
                          )
                          : null,
                        !item.builtin
                          ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-tk-preset-chip',
                              title: t('presets.deleteBtn'),
                              onClick: () => presetsStore.deletePreset(item.id),
                              style: {
                                width: 28,
                                height: 28,
                                display: 'grid',
                                placeItems: 'center',
                                border: 'none',
                                borderRadius: 7,
                                background: 'transparent',
                                cursor: 'pointer',
                                fontSize: 15,
                                color: 'var(--dsw-alias-state-error-primary, #dc2626)',
                              },
                            },
                            '×',
                          )
                          : null,
                      ),
                    ),
                  ),
              ),
              // Compact footer
              h(
                'div',
                {
                  style: {
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '7px 10px',
                    borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14))',
                    fontSize: 11,
                    color: 'var(--dsw-alias-label-tertiary, rgba(128,128,128,0.85))',
                  },
                },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-tk-preset-chip',
                    onClick: () => presetsStore.update({
                      insertMode: cfg.insertMode === 'replace' ? 'append' : 'replace',
                    }),
                    style: {
                      padding: '2px 7px',
                      borderRadius: 6,
                      border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: 11,
                      cursor: 'pointer',
                    },
                  },
                  cfg.insertMode === 'replace' ? t('presets.mode.replace') : t('presets.mode.append'),
                ),
                h(
                  'div',
                  { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-tk-preset-chip',
                      onClick: () => presetsStore.update({ showBuiltins: !cfg.showBuiltins }),
                      style: {
                        padding: '2px 7px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        fontSize: 11,
                        cursor: 'pointer',
                      },
                    },
                    cfg.showBuiltins ? t('presets.hideBuiltins') : t('presets.showBuiltins'),
                  ),
                  h('span', null, t('presets.count', { n: filteredItems.length })),
                ),
              ),
            ),
        )
        : null

      const portalPop = popoverNode
        ? (createPortal && typeof document !== 'undefined' && document.body
          ? createPortal(popoverNode, document.body)
          : popoverNode)
        : null

      return h(
        R.Fragment || 'div',
        null,
        h(
          'button',
          {
            ref: triggerRef,
            type: 'button',
            className: 'dsh-tk-preset-btn',
            'data-open': open ? 'true' : 'false',
            'aria-label': t('presets.title'),
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            title: t('presets.title'),
            onMouseDown: (e) => e.preventDefault(),
            onClick: handleToggleOpen,
          },
          PresetGlyph(R),
        ),
        portalPop,
      )
    }
  }

  function installSlot() {
    if (disposeSlotReg || !slots || typeof slots.register !== 'function' || !React) return
    ensurePresetStyles()
    const Btn = createToolbarPresetButton()
    const registerNow = () => {
      try {
        return slots.register(
          {
            name: 'conversation.input.left',
            id: 'tweakeroo-prompt-presets',
            order: -10,
          },
          Btn,
        )
      } catch {
        return () => {}
      }
    }
    if (typeof slots.inject === 'function') {
      disposeSlotReg = slots.inject('conversation.input.left', registerNow)
    } else {
      disposeSlotReg = registerNow()
    }
  }

  function uninstallSlot() {
    if (disposeSlotReg) {
      const d = disposeSlotReg
      disposeSlotReg = null
      try { d() } catch { /* ignore */ }
    }
    removePresetStyles()
  }

  const sync = () => {
    if (disposed) return
    if (presetsStore.getSnapshot().enabled === true) {
      installSlot()
    } else {
      uninstallSlot()
    }
  }

  const unsubStore = presetsStore.subscribe(sync)
  sync()

  const dispose = () => {
    if (disposed) return
    disposed = true
    unsubStore()
    uninstallSlot()
    if (typeof window !== 'undefined' && window[PRESET_GLOBAL_CLEANUP_KEY] === dispose) {
      window[PRESET_GLOBAL_CLEANUP_KEY] = null
    }
  }

  if (typeof window !== 'undefined') {
    window[PRESET_GLOBAL_CLEANUP_KEY] = dispose
  }

  return dispose
}
