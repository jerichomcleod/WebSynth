import { describe, it, expect, vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { ReverbNode, DelayNode, DistortionNode, ChorusNode, BitCrusherNode, FrequencyShifterNode } = await import('./EffectNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('ReverbNode', () => {
  it('wires decay, preDelay, and wet widgets to the real effect', () => {
    const node = new ReverbNode()
    const reverb = node.getAudioOutput() as unknown as { decay: number; preDelay: number; wet: { value: number } }
    widget(node, 'decay').callback!(5)
    widget(node, 'preDelay').callback!(0.2)
    widget(node, 'wet').callback!(0.8)
    expect(reverb.decay).toBe(5)
    expect(reverb.preDelay).toBe(0.2)
    expect(reverb.wet.value).toBe(0.8)
  })
})

describe('DelayNode', () => {
  it('wires time, feedback, and wet widgets to the real effect', () => {
    const node = new DelayNode()
    const delay = node.getAudioOutput() as unknown as {
      delayTime: { value: number }
      feedback: { value: number }
      wet: { value: number }
    }
    widget(node, 'time').callback!(0.5)
    widget(node, 'feedback').callback!(0.6)
    widget(node, 'wet').callback!(0.4)
    expect(delay.delayTime.value).toBe(0.5)
    expect(delay.feedback.value).toBe(0.6)
    expect(delay.wet.value).toBe(0.4)
  })
})

describe('DistortionNode', () => {
  it('wires drive and wet widgets to the real effect', () => {
    const node = new DistortionNode()
    const distortion = node.getAudioOutput() as unknown as { distortion: number; wet: { value: number } }
    widget(node, 'drive').callback!(0.9)
    widget(node, 'wet').callback!(0.7)
    expect(distortion.distortion).toBe(0.9)
    expect(distortion.wet.value).toBe(0.7)
  })
})

describe('ChorusNode', () => {
  it('wires rate, depth, and wet widgets to the real effect', () => {
    const node = new ChorusNode()
    const chorus = node.getAudioOutput() as unknown as {
      frequency: { value: number }
      depth: number
      wet: { value: number }
    }
    widget(node, 'rate').callback!(6)
    widget(node, 'depth').callback!(0.3)
    widget(node, 'wet').callback!(0.9)
    expect(chorus.frequency.value).toBe(6)
    expect(chorus.depth).toBe(0.3)
    expect(chorus.wet.value).toBe(0.9)
  })
})

describe('BitCrusherNode', () => {
  it('wires bits and wet widgets to the real effect', () => {
    const node = new BitCrusherNode()
    const crusher = node.getAudioOutput() as unknown as { bits: { value: number }; wet: { value: number } }
    widget(node, 'bits').callback!(8)
    widget(node, 'wet').callback!(0.6)
    expect(crusher.bits.value).toBe(8)
    expect(crusher.wet.value).toBe(0.6)
  })
})

describe('FrequencyShifterNode', () => {
  it('wires shift and wet widgets to the real effect', () => {
    const node = new FrequencyShifterNode()
    const shifter = node.getAudioOutput() as unknown as { frequency: { value: number }; wet: { value: number } }
    widget(node, 'shift').callback!(250)
    widget(node, 'wet').callback!(1)
    expect(shifter.frequency.value).toBe(250)
    expect(shifter.wet.value).toBe(1)
  })
})
