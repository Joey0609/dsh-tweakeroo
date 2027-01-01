// Shared by settings, search and the host preference seeder. All switches are opt-in.
export const TWEAK_OPTIONS = Object.freeze([
  ['workspaceColors', 'workspace-colors', '工作区 背景颜色 配色 侧边栏 workspace background color colour sidebar'],
  ['workspaceIcons', 'workspace-icons', '工作区 图标 文件夹 workspace folder icon'],
  ['activeSessionHighlight', 'active-session-highlight', '当前 活动 会话 高亮 颜色 侧边栏 active selected session highlight color colour sidebar'],
  ['promptStash', 'prompt-stash', '输入框 提示词 暂存 草稿 恢复 Ctrl+S prompt stash draft restore'],
  ['composerFullscreen', 'composer-fullscreen', '输入框 高度 展开 收起 编辑 放大 editor composer expand height'],
  ['messageTimestamp', 'message-timestamp', '消息 时间戳 日期 秒 timestamp date time'],
])

export function readTweakSwitches(source, previous) {
  return Object.fromEntries(TWEAK_OPTIONS.map(([key]) => [key,
    typeof source?.[key] === 'boolean' ? source[key] : previous?.[key] === true,
  ]))
}
