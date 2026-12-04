import { describe, it, expect, vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { MixerNode } = await import('./MixerNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('MixerNode', () => {
  it('wires each level widget to its own channel gain', () => {
    const node = new MixerNode()
    widget(node, 'level 1').callback!(0.3)
    widget(node, 'level 2').callback!(0.5)
    const ch1 = node.getAudioInput(0) as unknown as { gain: { value: number } }
    const ch2 = node.getAudioInput(1) as unknown as { gain: { value: number } }
    expect(ch1.gain.value).toBe(0.3)
    expect(ch2.gain.value).toBe(0.5)
  })

  it('exposes a level-mod input per channel, appended after the 4 audio-in channels', () => {
    const node = new MixerNode()
    const ch1 = node.getAudioInput(0) as unknown as { gain: unknown }
    const ch4 = node.getAudioInput(3) as unknown as { gain: unknown }
    expect(node.getAudioInput(4)).toBe(ch1.gain)
    expect(node.getAudioInput(7)).toBe(ch4.gain)
  })

  it('aligns each level-mod input to its own level widget\'s row', () => {
    const node = new MixerNode()
    expect(node.inputs[4].widget?.name).toBe('level 1')
    expect(node.inputs[7].widget?.name).toBe('level 4')
  })
})
