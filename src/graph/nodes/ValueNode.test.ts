import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { SliderNode, KnobNode } = await import('./ValueNode')

interface MouseWidget {
  mouse(e: { type: string }, pos: [number, number], node: unknown): boolean
}

describe('ValueNode (Slider/Knob)', () => {
  it('sets the underlying signal value by dragging the slider widget', () => {
    const node = new SliderNode()
    node.size = [200, 100]
    const widget = node.widgets!.find(w => w.name === 'value') as unknown as MouseWidget

    widget.mouse({ type: 'pointerdown' }, [196, 0], node)

    expect((node.getAudioOutput() as unknown as { value: number }).value).toBeCloseTo(1, 5)
  })

  it("rescales the knob's output when the min/max widgets change", () => {
    const node = new KnobNode()
    node.size = [200, 100]
    const widget = node.widgets!.find(w => w.name === 'value') as unknown as MouseWidget
    const minWidget = node.widgets!.find(w => w.name === 'min')!
    const maxWidget = node.widgets!.find(w => w.name === 'max')!

    minWidget.callback!(-100)
    maxWidget.callback!(100)

    const startAngle = Math.PI * 0.6
    widget.mouse(
      { type: 'pointerdown' },
      [100 + 19.5 * Math.cos(startAngle), 24.5 + 19.5 * Math.sin(startAngle)],
      node,
    )

    expect((node.getAudioOutput() as unknown as { value: number }).value).toBeCloseTo(-100, 0)
  })
})
