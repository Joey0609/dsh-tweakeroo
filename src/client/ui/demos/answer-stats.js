import { ANSWER_TIME_PATH } from '../../features/answer-stats.js'
import { METER_PALETTE } from '../../features/composer/context-panel.js'
import { composerDemoGlyph } from './composer.js'
import { createDemoStage } from './shared.js'

export function createAnswerStatsScene(stage, id, en) {
  const { root, add, at, pointer, ease, reveal, press, tint, muted, popup } = createDemoStage(stage)
  const labels = en ? ['Model wait', 'Reasoning', 'Response'] : ['模型等待', '模型思考', '正文生成']
  const pill = at(root, 18, 144, `${muted}display:flex;align-items:center;gap:4px;padding:5px 8px;border-radius:7px;`)
  composerDemoGlyph(pill, 14, 16, 1.3, ANSWER_TIME_PATH)
  add(pill, '', en ? 'TTFT 1 s · Elapsed 10 s' : '首字 1秒 · 用时 10秒')
  const card = at(root, 18, 9, `${popup}${muted}width:248px;padding:10px 14px;`)
  const title = add(card, 'font-weight:500;display:flex;align-items:center;gap:6px;')
  composerDemoGlyph(title, 14, 16, 1.3, ANSWER_TIME_PATH)
  add(title, 'flex:1;', en ? 'Elapsed' : '用时')
  add(title, '', en ? '10 s' : '10秒')
  const colors = [METER_PALETTE.system, METER_PALETTE.injected, METER_PALETTE.assistant]
  add(card, `margin:8px 0;height:6px;border-radius:2px;background:linear-gradient(90deg,${colors[0]} 10%,${colors[1]} 10% 30%,${colors[2]} 30%)`)
  labels.forEach((label, i) => {
    const line = add(card, 'display:flex;gap:6px;align-items:center;line-height:20px;')
    add(line, `background:${colors[i]};width:7px;height:7px;border-radius:2px;`)
    add(line, 'flex:1;', label)
    const seconds = [1, 2, 7][i]
    add(line, '', `${seconds * 10}%　${seconds}${en ? ' s' : '秒'}`)
  })
  function seek(p) {
    const open = ease(p, .22, .34) - ease(p, .83, .94)
    reveal(card, open)
    pill.style.background = open > .1 ? tint : 'transparent'
    pointer(105, 156, press(p, .22), 1 - ease(p, .5, .75))
  }
  seek(0)
  return { seek }
}
