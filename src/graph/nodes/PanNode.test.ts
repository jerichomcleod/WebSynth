import { describe, it, expect, vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { PanNode } = await import('./PanNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('PanNode', () => {
  it('wires the pan widget to the real panner', () => {
    const node = new PanNode()
    const panner = node.getAudioOutput() as unknown as { pan: { value: number } }
    widget(node, 'pan').callback!(0.5)
    expect(panner.pan.value).toBe(0.5)
  })

  it('exposes audio-in and pan mod as (audio, pan mod) in declared order', () => {
    const node = new PanNode()
    const panner = node.getAudioOutput() as unknown as { pan: unknown }
    expect(node.getAudioInput(0)).toBe(panner)
    expect(node.getAudioInput(1)).toBe(panner.pan)
  })

  it('aligns the pan mod input to the pan widget\'s row', () => {
    const node = new PanNode()
    expect(node.inputs[1].widget?.name).toBe('pan')
  })
})
