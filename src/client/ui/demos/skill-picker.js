import { QUICK_ATTACH_ICON_PATH } from '../../features/composer/quick-attach.js'
import { SKILL_WAND_PATH } from '../../features/composer/skill-picker.js'
import { composerDemoGlyph } from './composer.js'
import { createDemoStage, setDemoText } from './shared.js'

export function createSkillPickerScene(stage, id, en) {
  const { root, add, at, pointer, ease, reveal, press, tint, muted, surface, box, popup, center } = createDemoStage(stage)
  const bar = at(root, 12, 118, `${box}${surface}width:336px;height:59px;`)
  const draft = at(bar, 10, 3, muted)
  const circle = `${center}width:24px;height:24px;border-radius:50%;background:var(--dsw-specific-selector,#8882);`
  composerDemoGlyph(at(bar, 8, 28, circle), 14, 16, 1.5, 'M8 2v12 M2 8h12')
  composerDemoGlyph(at(bar, 38, 28, circle), 14, 16, 1.5, QUICK_ATTACH_ICON_PATH)
  composerDemoGlyph(at(bar, 68, 28, circle), 14, 16, 1.5, SKILL_WAND_PATH)
  composerDemoGlyph(at(bar, 98, 28, circle), 14, 16, 1.5, 'M3.5 2.75Q3.5 1.5 4.75 1.5H11.25Q12.5 1.5 12.5 2.75V14.1L8 11.45L3.5 14.1Z M6 5.25H10M6 7.75H8.8')
  const menu = at(root, 76, 7, `${popup}${muted}width:228px;padding:8px;`)
  const search = add(menu, `${box}padding:4px 8px;`)
  const item = add(menu, 'margin-top:5px;padding:4px 8px;border-radius:6px;line-height:18px;')
  add(item, 'font-weight:500;', 'dsh-doc')
  add(item, '', en ? 'Search DSH documentation' : '查询 DSH 文档')
  function seek(p) {
    setDemoText(draft, (p >= .72 ? '/dsh-doc ' : '') + (en ? 'Check the API' : '查询接口'))
    setDemoText(search, p < .36 ? (en ? 'Search skills' : '搜索技能') : 'dsh')
    item.style.background = p >= .5 ? tint : 'transparent'
    reveal(menu, ease(p, .15, .25) - ease(p, .72, .82))
    pointer(92 + 55 * ease(p, .31, .55), 158 - 84 * ease(p, .31, .55), press(p, .15) + press(p, .72), 1 - ease(p, .75, .86))
  }
  seek(0)
  return { seek }
}
