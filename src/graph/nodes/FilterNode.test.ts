import { describe, it, expect, vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'
import { createFakeCtx } from '../../test-utils/canvasMocks'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { LpfNode, HpfNode } = await import('./FilterNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('FilterNode', () => {
  it('wires the rolloff widget to the real filter', () => {
    const node = new LpfNode()
    const filter = node.getAudioOutput() as unknown as { rolloff: number }
    widget(node, 'rolloff').callback!(-48)
    expect(filter.rolloff).toBe(-48)
  })

  it('exposes audio/freq/Q as (audio-in, freq mod, Q mod) in declared order', () => {
    const node = new HpfNode()
    const filter = node.getAudioOutput() as unknown as { frequency: unknown; Q: unknown }
    expect(node.getAudioInput(0)).toBe(filter)
    expect(node.getAudioInput(1)).toBe(filter.frequency)
    expect(node.getAudioInput(2)).toBe(filter.Q)
  })

  it('aligns the freq/Q mod inputs to their own widgets\' rows', () => {
    const node = new LpfNode()
    expect(node.inputs[1].widget?.name).toBe('freq')
    expect(node.inputs[2].widget?.name).toBe('Q')
  })

  it('draws a frequency-response curve for both lowpass and highpass without throwing', () => {
    for (const Node of [LpfNode, HpfNode]) {
      const node = new Node()
      widget(node, 'Q').callback!(5)
      widget(node, 'rolloff').callback!(-24)
      const ctx = createFakeCtx()
      expect(() => node.onDrawForeground!(ctx as never)).not.toThrow()
      expect(ctx.stroke).toHaveBeenCalled()
    }
  })
})
