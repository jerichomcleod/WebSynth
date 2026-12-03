import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { AutomationPadNode } = await import('./AutomationPadNode')

describe('AutomationPadNode', () => {
  it('exposes two distinct Signal outputs', () => {
    const node = new AutomationPadNode()
    expect(node.getAudioOutput(0)).not.toBe(node.getAudioOutput(1))
  })

  it("scales the pad's 0-1 position into the configured x/y range", () => {
    const node = new AutomationPadNode()
    node.widgets!.find(w => w.name === 'x min')!.callback!(-100)
    node.widgets!.find(w => w.name === 'x max')!.callback!(100)
    node.widgets!.find(w => w.name === 'y min')!.callback!(0)
    node.widgets!.find(w => w.name === 'y max')!.callback!(10)

    // Default path's resting point (phase 0) is {x: 0.2, y: 0.8}; y is
    // inverted (top of the pad = max), matching AutomationPad's own convention.
    const xSignal = node.getAudioOutput(0) as unknown as { value: number }
    const ySignal = node.getAudioOutput(1) as unknown as { value: number }
    expect(xSignal.value).toBeCloseTo(-100 + 0.2 * 200)
    expect(ySignal.value).toBeCloseTo(0 + 0.2 * 10)
  })
})
