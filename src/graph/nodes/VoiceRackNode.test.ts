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
  return (rack as unknown as { voices: { osc: { frequency: { setValueAtTime: ReturnType<typeof vi.fn> } }; env: { triggerAttack: ReturnType<typeof vi.fn>; triggerRelease: ReturnType<typeof vi.fn> }; busyUntil: number }[] }).voices
}

describe('VoiceRackNode', () => {
  it('builds 8 independent voices, each with its own real oscillator/envelope/filter', () => {
    const rack = new VoiceRackNode()
    const voices = voicesOf(rack)
    expect(voices).toHaveLength(8)
    const oscillators = new Set(voices.map(v => v.osc))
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
})
