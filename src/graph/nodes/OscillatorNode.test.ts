import { describe, it, expect, vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'
import { createFakeCtx } from '../../test-utils/canvasMocks'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { OscillatorNode } = await import('./OscillatorNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('OscillatorNode', () => {
  it('wires detune and phase widgets to the real oscillator', () => {
    const node = new OscillatorNode()
    const osc = node.getAudioOutput() as unknown as { detune: { value: number }; phase: number }
    widget(node, 'detune').callback!(50)
    widget(node, 'phase').callback!(90)
    expect(osc.detune.value).toBe(50)
    expect(osc.phase).toBe(90)
  })

  it('exposes freq/vol/detune as wireable mod inputs, in declared order', () => {
    const node = new OscillatorNode()
    const osc = node.getAudioOutput() as unknown as { frequency: unknown; volume: unknown; detune: unknown }
    expect(node.getAudioInput(0)).toBe(osc.frequency)
    expect(node.getAudioInput(1)).toBe(osc.volume)
    expect(node.getAudioInput(2)).toBe(osc.detune)
  })

  it('aligns each mod input\'s socket to its own widget\'s row', () => {
    const node = new OscillatorNode()
    expect(node.inputs[0].widget?.name).toBe('freq')
    expect(node.inputs[1].widget?.name).toBe('volume')
    expect(node.inputs[2].widget?.name).toBe('detune')
  })

  it('wires the volume widget to the real oscillator', () => {
    const node = new OscillatorNode()
    const osc = node.getAudioOutput() as unknown as { volume: { value: number } }
    widget(node, 'volume').callback!(-6)
    expect(osc.volume.value).toBe(-6)
  })

  it('draws a one-cycle waveform preview without throwing, for every waveform type', () => {
    const node = new OscillatorNode()
    for (const type of ['sine', 'square', 'sawtooth', 'triangle']) {
      widget(node, 'type').callback!(type)
      const ctx = createFakeCtx()
      expect(() => node.onDrawForeground!(ctx as never)).not.toThrow()
      expect(ctx.stroke).toHaveBeenCalled()
    }
  })
})
