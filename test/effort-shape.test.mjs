import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EFFORT_KNOB_SHAPES, effortIndexFromRatio, parseEffortSliderSettings,
} from '../src/client/features/composer/effort-slider.js'
import {
  effortShapeFrame, effortShapeKeyIndex, effortShapePointerRatio,
} from '../src/client/ui/primitives/EffortShapeSlider.js'

test('the shape preview has three stops independent of the model effort list', () => {
  assert.deepEqual(EFFORT_KNOB_SHAPES, ['pill', 'circle', 'diamond'])
  for (const [ratio, expected] of [[0, 'pill'], [.249, 'pill'], [.25, 'circle'], [.749, 'circle'], [.75, 'diamond'], [1, 'diamond']]) {
    const shape = EFFORT_KNOB_SHAPES[effortIndexFromRatio(EFFORT_KNOB_SHAPES, ratio)]
    assert.equal(shape, expected)
    assert.equal(parseEffortSliderSettings(JSON.stringify({ knobShape: shape })).knobShape, expected)
  }
  assert.equal(effortIndexFromRatio(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'], 1), 6)
})

test('drag follows the pointer and snaps near all three centres at different zoom levels', () => {
  for (const scale of [1, 1.5, 2.25]) {
    const rect = { left: 43, width: 228 * scale, height: 28 * scale }
    const at = x => effortShapePointerRatio(rect.left + scale * x, rect)
    assert.equal(at(-30), 0)
    assert.equal(at(20), 0)
    assert.equal(at(54), .2)
    assert.equal(at(108), .5)
    assert.equal(at(120), .5)
    assert.equal(at(154), .7)
    assert.equal(at(208), 1)
    assert.equal(at(300), 1)
  }
})

test('morph passes through a circle and leaves no grey tail behind the diamond', () => {
  const start = effortShapeFrame(0), middle = effortShapeFrame(.5), end = effortShapeFrame(1)
  assert.equal(start.fillEdge, '0%')
  assert.equal(start.knobStyle.height, '26px')
  assert.equal(start.knobStyle.borderRadius, '10px')
  assert.equal(effortShapeFrame(.25).knobStyle.borderRadius, '12px')
  assert.equal(middle.fillEdge, null)
  assert.equal(middle.knobStyle.width, middle.knobStyle.height)
  assert.equal(middle.knobStyle.borderRadius, '14px')
  assert.equal(effortShapeFrame(.75).knobStyle.width, '24px')
  assert.equal(end.knobStyle.width, '20px')
  assert.equal(end.knobStyle.transform, 'rotate(45deg)')
  assert.equal(end.fillEdge, '100%')
})

test('keyboard moves by one shape, stops at endpoints, and leaves unrelated keys alone', () => {
  assert.equal(effortShapeKeyIndex(0, 'ArrowLeft'), 0)
  assert.equal(effortShapeKeyIndex(0, 'ArrowRight'), 1)
  assert.equal(effortShapeKeyIndex(1, 'ArrowUp'), 2)
  assert.equal(effortShapeKeyIndex(2, 'ArrowDown'), 1)
  assert.equal(effortShapeKeyIndex(2, 'ArrowRight'), 2)
  assert.equal(effortShapeKeyIndex(2, 'Home'), 0)
  assert.equal(effortShapeKeyIndex(0, 'End'), 2)
  assert.equal(effortShapeKeyIndex(1, 'Tab'), null)
})
