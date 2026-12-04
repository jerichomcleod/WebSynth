import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { SampleHoldNode } = await import('./SampleHoldNode')
const { SliderNode } = await import('./ValueNode')

function sampleNow(node: InstanceType<typeof SampleHoldNode>) {
  ;(node as unknown as { sample(): void }).sample()
}

describe('SampleHoldNode', () => {
  it('holds a random value when nothing is connected', () => {
    const node = new SampleHoldNode()
    sampleNow(node)
    const value = (node.getAudioOutput() as unknown as { value: number }).value
    expect(value).toBeGreaterThanOrEqual(-1)
    expect(value).toBeLessThanOrEqual(1)
  })

  it("reads the connected upstream node's current value", () => {
    const node = new SampleHoldNode()
    const slider = new SliderNode()
    vi.spyOn(node, 'getInputNode').mockReturnValue(slider)

    ;(slider.getAudioOutput() as unknown as { value: number }).value = 0.42
    sampleNow(node)

    expect((node.getAudioOutput() as unknown as { value: number }).value).toBe(0.42)
  })

  it('maps the rate widget to the loop interval', () => {
    const node = new SampleHoldNode()
    const loop = (node as unknown as { loop: { interval: number } }).loop
    node.widgets!.find(w => w.name === 'rate')!.callback!(10)
    expect(loop.interval).toBeCloseTo(0.1)
  })
})
