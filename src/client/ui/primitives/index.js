// Shared UI primitives aggregator for dsh-tweakeroo "更多设置" pages.

import { createBasicPrimitives } from './controls.js'
import { createSelectDropdown } from './select.js'

export function createUiPrimitives(R, RDOM) {
  return {
    ...createBasicPrimitives(R),
    SelectDropdown: createSelectDropdown(R, RDOM),
  }
}
