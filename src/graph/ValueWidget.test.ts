import { describe, it, expect } from 'vitest'
import { LGraphNode } from '@comfyorg/litegraph'
import { addValueWidget } from './ValueWidget'

interface MouseEventLike {
  type: string
  movementY?: number
}

interface TestWidget {
  mouse(e: MouseEventLike, pos: [number, number], node: LGraphNode): boolean
}

function makeNode(width = 200): LGraphNode {
  const node = new LGraphNode('Test')
  node.size = [width, 200]
  return node
}

function widgetOf(node: LGraphNode): TestWidget {
  return node.widgets!.find(w => w.name === 'value') as unknown as TestWidget
}

const START_ANGLE = Math.PI * 0.6
const END_ANGLE = Math.PI * 2.4

describe('addValueWidget', () => {
  describe('slider', () => {
    it('maps the leftmost/rightmost/midpoint drag positions to min/max/mid', () => {
      let value = 0
      const node = makeNode(200)
      addValueWidget(node, 'slider', 'value', 0, { min: -10, max: 10 }, v => { value = v })
      const widget = widgetOf(node)

      widget.mouse({ type: 'pointerdown' }, [4, 0], node)
      expect(value).toBeCloseTo(-10, 5)

      widget.mouse({ type: 'pointerdown' }, [196, 0], node)
      expect(value).toBeCloseTo(10, 5)

      widget.mouse({ type: 'pointerdown' }, [100, 0], node)
      expect(value).toBeCloseTo(0, 5)
    })
  })

  describe('knob', () => {
    // Dial geometry for a 200-wide, 58-tall knob widget: dialD = min(192, 45)
    // = 45, so cx = 100, cyLocal = 24.5, r = 19.5.
    const cx = 100
    const cy = 24.5
    const r = 19.5

    it('rotating to the dial\'s start/end angle (compass mode) reaches min/max', () => {
      let value = 0
      const node = makeNode(200)
      addValueWidget(node, 'knob', 'value', 0, { min: -10, max: 10 }, v => { value = v })
      const widget = widgetOf(node)

      widget.mouse({ type: 'pointerdown' }, [cx + r * Math.cos(START_ANGLE), cy + r * Math.sin(START_ANGLE)], node)
      expect(value).toBeCloseTo(-10, 1)

      widget.mouse({ type: 'pointerdown' }, [cx + r * Math.cos(END_ANGLE), cy + r * Math.sin(END_ANGLE)], node)
      expect(value).toBeCloseTo(10, 1)
    })

    it('dragging from outside the dial face nudges the value vertically instead of jumping to an angle', () => {
      let value = 0
      const node = makeNode(200)
      addValueWidget(node, 'knob', 'value', 0, { min: -10, max: 10 }, v => { value = v })
      const widget = widgetOf(node)

      // Starting well outside the dial's radius (r + 6) keeps this in fader mode.
      widget.mouse({ type: 'pointerdown' }, [190, 55], node)
      const afterDown = value
      widget.mouse({ type: 'pointermove', movementY: -50 }, [190, 5], node)
      expect(value).toBeGreaterThan(afterDown)
    })
  })

  describe('setMinMax', () => {
    it('rescales subsequent drags to the new range', () => {
      let value = 0
      const node = makeNode(200)
      const handle = addValueWidget(node, 'slider', 'value', 0, { min: 0, max: 1 }, v => { value = v })
      const widget = widgetOf(node)

      handle.setMinMax(0, 100)
      widget.mouse({ type: 'pointerdown' }, [196, 0], node)
      expect(value).toBeCloseTo(100, 5)
    })
  })
})
