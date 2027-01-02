// Shared by settings, search and the host preference seeder. All switches are opt-in.
export const TWEAK_OPTIONS = Object.freeze([
  ['workspaceColors', 'workspace-colors', '工作区 背景颜色 配色 侧边栏 workspace background color colour sidebar'],
  ['workspaceIcons', 'workspace-icons', '工作区 图标 文件夹 workspace folder icon'],
  ['promptStash', 'prompt-stash', '输入框 提示词 暂存 草稿 恢复 Ctrl+S prompt stash draft restore'],
  ['skillPicker', 'skill-picker', '输入框 技能 搜索 拼音 快速选择 skill picker search pinyin composer'],
  ['composerFullscreen', 'composer-fullscreen', '输入框 高度 展开 收起 编辑 放大 editor composer expand height'],
  ['messageTimestamp', 'message-timestamp', '消息 时间戳 日期 秒 timestamp date time'],
  ['answerStats', 'answer-stats', '增强回答统计 模型与输出 首字 延迟 用时 耗时 输出速度 工具明细 time speed TTFT tok/s'],
])

export function readTweakSwitches(source, previous) {
  return Object.fromEntries(TWEAK_OPTIONS.map(([key]) => [key,
    typeof source?.[key] === 'boolean' ? source[key] : previous?.[key] === true,
  ]))
}
