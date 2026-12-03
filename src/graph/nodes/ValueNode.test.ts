import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { SliderNode, KnobNode } = await import('./ValueNode')

describe('ValueNode (Slider/Knob)', () => {
  it('sets the underlying signal value from the value widget', () => {
    const node = new SliderNode()
    const valueWidget = node.widgets!.find(w => w.name === 'value')!
    valueWidget.callback!(0.75)
    expect((node.getAudioOutput() as unknown as { value: number }).value).toBe(0.75)
  })

  it('updates the value widget\'s range when min/max widgets change', () => {
    const node = new KnobNode()
    const valueWidget = node.widgets!.find(w => w.name === 'value')!
    const minWidget = node.widgets!.find(w => w.name === 'min')!
    const maxWidget = node.widgets!.find(w => w.name === 'max')!

    minWidget.callback!(-100)
    maxWidget.callback!(100)

    expect(valueWidget.options?.min).toBe(-100)
    expect(valueWidget.options?.max).toBe(100)
  })
})
