import { describe, it, expect } from 'vitest'
import { vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { EnvelopeNode } = await import('./EnvelopeNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('EnvelopeNode', () => {
  it('wires ADSR widgets to plain properties on the real envelope', () => {
    const node = new EnvelopeNode()
    const env = node.getAudioOutput() as unknown as {
      attack: number
      decay: number
      sustain: number
      release: number
    }
    widget(node, 'attack').callback!(0.5)
    widget(node, 'decay').callback!(0.4)
    widget(node, 'sustain').callback!(0.3)
    widget(node, 'release').callback!(2)
    expect(env.attack).toBe(0.5)
    expect(env.decay).toBe(0.4)
    expect(env.sustain).toBe(0.3)
    expect(env.release).toBe(2)
  })

  it('triggers attack/release from the manual buttons', () => {
    const node = new EnvelopeNode()
    const env = node.getAudioOutput() as unknown as {
      triggerAttack: ReturnType<typeof vi.fn>
      triggerRelease: ReturnType<typeof vi.fn>
    }
    widget(node, 'trigger attack').callback!(undefined)
    widget(node, 'trigger release').callback!(undefined)
    expect(env.triggerAttack).toHaveBeenCalled()
    expect(env.triggerRelease).toHaveBeenCalled()
  })
})
