import { describe, it, expect } from 'vitest'
import { vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { VoiceRackNode } = await import('./VoiceRackNode')

// Reaches into the private `voices` array via the same accessor pattern
// used elsewhere in this suite for internals that have no public getter.
function voicesOf(rack: InstanceType<typeof VoiceRackNode>) {
  return (rack as unknown as { voices: { oscs: { frequency: { setValueAtTime: ReturnType<typeof vi.fn>; rampTo: ReturnType<typeof vi.fn> }; detune: { value: number }; type: string }[]; env: { triggerAttack: ReturnType<typeof vi.fn>; triggerRelease: ReturnType<typeof vi.fn> }; filter: { frequency: unknown; Q: unknown }; busyUntil: number }[] }).voices
}

function modBusesOf(rack: InstanceType<typeof VoiceRackNode>) {
  return (rack as unknown as { filterFreqMod: { connect: ReturnType<typeof vi.fn> }; filterQMod: { connect: ReturnType<typeof vi.fn> } })
}

describe('VoiceRackNode', () => {
  it('builds 8 independent voices, each with its own real oscillator/envelope/filter', () => {
    const rack = new VoiceRackNode()
    const voices = voicesOf(rack)
    expect(voices).toHaveLength(8)
    const oscillators = new Set(voices.map(v => v.oscs[0]))
    expect(oscillators.size).toBe(8) // no shared instances
  })

  it('plays overlapping notes on distinct voices rather than stealing', () => {
    const rack = new VoiceRackNode()
    rack.noteOn(261.63, 0.8, 0, 1) // C4
    rack.noteOn(329.63, 0.8, 0, 1) // E4
    rack.noteOn(392.0, 0.8, 0, 1) // G4

    const voices = voicesOf(rack)
    const triggeredCount = voices.filter(v => v.env.triggerAttack.mock.calls.length > 0).length
    expect(triggeredCount).toBe(3) // a C major chord uses 3 distinct voices
  })

  it('steals the voice that finishes soonest once all 8 are busy', () => {
    const rack = new VoiceRackNode()
    for (let i = 0; i < 8; i++) rack.noteOn(440, 0.8, 0, 1 + i * 0.1) // staggered busyUntil
    const voices = voicesOf(rack)
    const voiceExpectedToBeStolen = voices.reduce((a, b) => (b.busyUntil < a.busyUntil ? b : a))

    vi.clearAllMocks()
    rack.noteOn(220, 0.8, 0.05, 1) // a 9th note, while all 8 are still busy at t=0.05

    const triggered = voices.filter(v => v.env.triggerAttack.mock.calls.length > 0)
    expect(triggered).toHaveLength(1)
    expect(triggered[0]).toBe(voiceExpectedToBeStolen)
  })

  it('applies shared ADSR/filter widgets to every voice identically', () => {
    const rack = new VoiceRackNode()
    const attackWidget = rack.widgets!.find(w => w.name === 'attack')!
    attackWidget.callback!(0.33)
    const voices = voicesOf(rack) as unknown as { env: { attack: number } }[]
    expect(voices.every(v => v.env.attack === 0.33)).toBe(true)
  })

  it('rebuilds every voice with N detuned oscillators when unison changes', () => {
    const rack = new VoiceRackNode()
    rack.widgets!.find(w => w.name === 'unison')!.callback!(3)
    rack.widgets!.find(w => w.name === 'detune spread')!.callback!(20)

    const voices = voicesOf(rack)
    expect(voices.every(v => v.oscs.length === 3)).toBe(true)
    const detunes = voices[0].oscs.map(o => o.detune.value)
    expect(detunes).toEqual([-20, 0, 20])
  })

  it('ramps pitch instead of jumping when portamento is set', () => {
    const rack = new VoiceRackNode()
    rack.widgets!.find(w => w.name === 'portamento')!.callback!(0.5)
    rack.noteOn(440, 0.8, 0, 1)

    const voice = voicesOf(rack)[0]
    expect(voice.oscs[0].frequency.rampTo).toHaveBeenCalledWith(440, 0.5, 0)
    expect(voice.oscs[0].frequency.setValueAtTime).not.toHaveBeenCalled()
  })

  it('wires the filter freq/Q mod buses into every voice\'s filter, aligned to the filter widgets', () => {
    const rack = new VoiceRackNode()
    const { filterFreqMod, filterQMod } = modBusesOf(rack)
    const voices = voicesOf(rack)
    expect(voices).toHaveLength(8)
    for (const voice of voices) {
      expect(filterFreqMod.connect).toHaveBeenCalledWith(voice.filter.frequency)
      expect(filterQMod.connect).toHaveBeenCalledWith(voice.filter.Q)
    }
    expect(rack.getAudioInput(1)).toBe(filterFreqMod)
    expect(rack.getAudioInput(2)).toBe(filterQMod)
    expect(rack.inputs[1].widget?.name).toBe('filter freq')
    expect(rack.inputs[2].widget?.name).toBe('filter Q')
  })
})
