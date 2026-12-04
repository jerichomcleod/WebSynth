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

  it('exposes feedback, time, and the shared wet as wireable mod inputs', () => {
    const node = new DelayNode()
    const delay = node.getAudioOutput() as unknown as { feedback: unknown; delayTime: unknown; wet: unknown }
    expect(node.getAudioInput(1)).toBe(delay.wet)
    expect(node.getAudioInput(2)).toBe(delay.feedback)
    expect(node.getAudioInput(3)).toBe(delay.delayTime)
  })

  it('aligns each mod input\'s socket to its own widget\'s row', () => {
    const node = new DelayNode()
    expect(node.inputs[1].widget?.name).toBe('wet')
    expect(node.inputs[2].widget?.name).toBe('feedback')
    expect(node.inputs[3].widget?.name).toBe('time')
  })
})

describe('DistortionNode', () => {
  it('wires drive, oversample, and wet widgets to the real effect', () => {
    const node = new DistortionNode()
    const distortion = node.getAudioOutput() as unknown as {
      distortion: number
      oversample: string
      wet: { value: number }
    }
    widget(node, 'drive').callback!(0.9)
    widget(node, 'oversample').callback!('4x')
    widget(node, 'wet').callback!(0.7)
    expect(distortion.distortion).toBe(0.9)
    expect(distortion.oversample).toBe('4x')
    expect(distortion.wet.value).toBe(0.7)
  })
})

describe('ChorusNode', () => {
  it('wires rate, depth, delayTime, spread, and wet widgets to the real effect', () => {
    const node = new ChorusNode()
    const chorus = node.getAudioOutput() as unknown as {
      frequency: { value: number }
      depth: number
      delayTime: number
      spread: number
      wet: { value: number }
    }
    widget(node, 'rate').callback!(6)
    widget(node, 'depth').callback!(0.3)
    widget(node, 'delayTime').callback!(5)
    widget(node, 'spread').callback!(90)
    widget(node, 'wet').callback!(0.9)
    expect(chorus.frequency.value).toBe(6)
    expect(chorus.depth).toBe(0.3)
    expect(chorus.delayTime).toBe(5)
    expect(chorus.spread).toBe(90)
    expect(chorus.wet.value).toBe(0.9)
  })

  it('exposes rate as a wireable mod input, aligned to the rate widget', () => {
    const node = new ChorusNode()
    const chorus = node.getAudioOutput() as unknown as { frequency: unknown }
    expect(node.getAudioInput(2)).toBe(chorus.frequency)
    expect(node.inputs[2].widget?.name).toBe('rate')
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

  it('exposes bits as a wireable mod input, aligned to the bits widget', () => {
    const node = new BitCrusherNode()
    const crusher = node.getAudioOutput() as unknown as { bits: unknown }
    expect(node.getAudioInput(2)).toBe(crusher.bits)
    expect(node.inputs[2].widget?.name).toBe('bits')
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

  it('exposes shift as a wireable mod input, aligned to the shift widget', () => {
    const node = new FrequencyShifterNode()
    const shifter = node.getAudioOutput() as unknown as { frequency: unknown }
    expect(node.getAudioInput(2)).toBe(shifter.frequency)
    expect(node.inputs[2].widget?.name).toBe('shift')
  })
})
