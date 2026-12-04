import { describe, it, expect } from 'vitest'
import { vi } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'
import { createFakeCtx } from '../../test-utils/canvasMocks'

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

  it('wires the attack/decay/release curve-shape widgets to the real envelope', () => {
    const node = new EnvelopeNode()
    const env = node.getAudioOutput() as unknown as {
      attackCurve: string
      decayCurve: string
      releaseCurve: string
    }
    widget(node, 'attackCurve').callback!('sine')
    widget(node, 'decayCurve').callback!('linear')
    widget(node, 'releaseCurve').callback!('bounce')
    expect(env.attackCurve).toBe('sine')
    expect(env.decayCurve).toBe('linear')
    expect(env.releaseCurve).toBe('bounce')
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

  it('implements HeldNoteSink, triggering attack/release via a wired gate input and ignoring frequency', () => {
    const node = new EnvelopeNode()
    const env = node.getAudioOutput() as unknown as {
      triggerAttack: ReturnType<typeof vi.fn>
      triggerRelease: ReturnType<typeof vi.fn>
    }
    node.noteOn(440, 0.8, 1.5)
    expect(env.triggerAttack).toHaveBeenCalledWith(1.5, 0.8)
    node.noteOff(440, 2.5)
    expect(env.triggerRelease).toHaveBeenCalledWith(2.5)
  })

  it('exposes a notes-typed gate input alongside its audio input', () => {
    const node = new EnvelopeNode()
    expect(node.inputs[0].type).toBe('audio')
    expect(node.inputs[1].name).toBe('gate')
    expect(node.inputs[1].type).toBe('notes')
  })

  it('draws an ADSR shape sized to its current widget values without throwing', () => {
    const node = new EnvelopeNode()
    widget(node, 'attack').callback!(0.5)
    widget(node, 'decay').callback!(0.4)
    widget(node, 'sustain').callback!(0.3)
    widget(node, 'release').callback!(2)

    const ctx = createFakeCtx()
    expect(() => node.onDrawForeground!(ctx as never)).not.toThrow()
    expect(ctx.stroke).toHaveBeenCalled()
    expect(ctx.moveTo).toHaveBeenCalledTimes(1)
    expect(ctx.lineTo).toHaveBeenCalledTimes(4)
  })

  it('does not draw when collapsed', () => {
    const node = new EnvelopeNode()
    node.flags.collapsed = true
    const ctx = createFakeCtx()
    node.onDrawForeground!(ctx as never)
    expect(ctx.stroke).not.toHaveBeenCalled()
  })

  it('handles all-zero attack/decay/release without dividing by zero', () => {
    const node = new EnvelopeNode()
    widget(node, 'attack').callback!(0)
    widget(node, 'decay').callback!(0)
    widget(node, 'release').callback!(0)
    const ctx = createFakeCtx()
    expect(() => node.onDrawForeground!(ctx as never)).not.toThrow()
  })
})
