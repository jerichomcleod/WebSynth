import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { MonoVoiceRackNode } = await import('./MonoVoiceRackNode')

function voiceOf(rack: InstanceType<typeof MonoVoiceRackNode>) {
  return (rack as unknown as {
    voice: {
      oscs: { frequency: { setValueAtTime: ReturnType<typeof vi.fn>; rampTo: ReturnType<typeof vi.fn> }; detune: { value: number } }[]
      env: { triggerAttack: ReturnType<typeof vi.fn>; triggerRelease: ReturnType<typeof vi.fn>; attack: number }
      filter: { frequency: unknown; Q: unknown }
    }
  }).voice
}

describe('MonoVoiceRackNode', () => {
  it('triggers the envelope and sets pitch directly on the first note', () => {
    const rack = new MonoVoiceRackNode()
    rack.noteOn(440, 0.8, 0)

    const voice = voiceOf(rack)
    expect(voice.env.triggerAttack).toHaveBeenCalledWith(0, 0.8)
    expect(voice.oscs[0].frequency.setValueAtTime).toHaveBeenCalledWith(440, 0)
    expect(voice.oscs[0].frequency.rampTo).not.toHaveBeenCalled()
  })

  it('glides pitch without retriggering the envelope when a second note arrives while the first is still held', () => {
    const rack = new MonoVoiceRackNode()
    rack.noteOn(440, 0.8, 0)
    const voice = voiceOf(rack)
    vi.clearAllMocks()

    rack.noteOn(523.25, 0.9, 0.1) // C5, while A4 is still held
    expect(voice.env.triggerAttack).not.toHaveBeenCalled()
    expect(voice.oscs[0].frequency.rampTo).toHaveBeenCalledWith(523.25, expect.any(Number), 0.1)
  })

  it('releases the envelope only once every held note is released', () => {
    const rack = new MonoVoiceRackNode()
    rack.noteOn(440, 0.8, 0) // A4
    rack.noteOn(523.25, 0.9, 0.1) // C5, legato
    const voice = voiceOf(rack)

    rack.noteOff(523.25, 0.5) // release C5 — A4 is still held
    expect(voice.env.triggerRelease).not.toHaveBeenCalled()
    expect(voice.oscs[0].frequency.rampTo).toHaveBeenCalledWith(440, expect.any(Number), 0.5) // falls back to A4

    rack.noteOff(440, 0.6) // release A4 — nothing left held
    expect(voice.env.triggerRelease).toHaveBeenCalledWith(0.6)
  })

  it('ignores a noteOff for a frequency that is not currently held', () => {
    const rack = new MonoVoiceRackNode()
    rack.noteOn(440, 0.8, 0)
    const voice = voiceOf(rack)

    rack.noteOff(220, 0.5) // never held
    expect(voice.env.triggerRelease).not.toHaveBeenCalled()
  })

  it('applies shared ADSR widgets directly to the single voice', () => {
    const rack = new MonoVoiceRackNode()
    rack.widgets!.find(w => w.name === 'attack')!.callback!(0.25)
    expect(voiceOf(rack).env.attack).toBe(0.25)
  })

  it('rebuilds the voice with N detuned oscillators when unison changes', () => {
    const rack = new MonoVoiceRackNode()
    rack.widgets!.find(w => w.name === 'unison')!.callback!(3)
    rack.widgets!.find(w => w.name === 'detune spread')!.callback!(20)

    const voice = voiceOf(rack)
    expect(voice.oscs).toHaveLength(3)
    expect(voice.oscs.map(o => o.detune.value)).toEqual([-20, 0, 20])
  })

  it('exposes filter freq/Q as wireable mod inputs, aligned to the filter widgets', () => {
    const rack = new MonoVoiceRackNode()
    const voice = voiceOf(rack)
    expect(rack.getAudioInput(1)).toBe(voice.filter.frequency)
    expect(rack.getAudioInput(2)).toBe(voice.filter.Q)
    expect(rack.inputs[1].widget?.name).toBe('filter freq')
    expect(rack.inputs[2].widget?.name).toBe('filter Q')
  })
})
