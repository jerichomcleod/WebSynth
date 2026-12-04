import { describe, it, expect, vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'
import { createFakeCtx } from '../../test-utils/canvasMocks'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { LfoNode } = await import('./LfoNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('LfoNode', () => {
  it('wires the amount and phase widgets to the real LFO', () => {
    const node = new LfoNode()
    const lfo = node.getAudioOutput() as unknown as { amplitude: { value: number }; phase: number }
    widget(node, 'amount').callback!(0.5)
    widget(node, 'phase').callback!(180)
    expect(lfo.amplitude.value).toBe(0.5)
    expect(lfo.phase).toBe(180)
  })

  it('exposes rate and amount as wireable mod inputs, so one LFO can drive another\'s rate', () => {
    const node = new LfoNode()
    const lfo = node.getAudioOutput() as unknown as { frequency: unknown; amplitude: unknown }
    expect(node.getAudioInput(0)).toBe(lfo.frequency)
    expect(node.getAudioInput(1)).toBe(lfo.amplitude)
  })

  it('aligns the rate/amount mod inputs to their own widgets\' rows', () => {
    const node = new LfoNode()
    expect(node.inputs[0].widget?.name).toBe('rate')
    expect(node.inputs[1].widget?.name).toBe('amount')
  })

  it('outputs a CV-typed socket, not an audio-chain one', () => {
    const node = new LfoNode()
    expect(node.outputs[0].type).toBe('cv')
  })

  it('draws a one-cycle waveform preview without throwing, for every shape', () => {
    const node = new LfoNode()
    for (const shape of ['sine', 'square', 'sawtooth', 'triangle']) {
      widget(node, 'shape').callback!(shape)
      const ctx = createFakeCtx()
      expect(() => node.onDrawForeground!(ctx as never)).not.toThrow()
      expect(ctx.stroke).toHaveBeenCalled()
    }
  })
})
