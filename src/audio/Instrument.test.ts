import { describe, it, expect, vi } from 'vitest'
import { createAudioContextMock, createGainNodeMock, createOscillatorNodeMock } from '../test-utils/audioMocks'
import { Instrument } from './Instrument'
import type { InstrumentConfig } from '../types'

function baseConfig(overrides: Partial<InstrumentConfig> = {}): InstrumentConfig {
  return {
    oscillators: [{ type: 'sine', detune: 0, volume: 0.8 }],
    noise: { enabled: false, type: 'white', volume: 0.3 },
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.3 },
    filter: {
      lpfEnabled: true, lpfFreq: 2000, lpfResonance: 1,
      hpfEnabled: true, hpfFreq: 80, hpfResonance: 1,
    },
    lfo: { enabled: false, rate: 5, depth: 0.5, target: 'amplitude', shape: 'sine' },
    effects: {
      reverb: { enabled: false, decay: 2, wet: 0.3 },
      delay: { enabled: false, time: 0.25, feedback: 0.3, wet: 0.3 },
      distortion: { enabled: false, amount: 0.3, wet: 0.5 },
    },
    ...overrides,
  }
}

type MockCtx = ReturnType<typeof createAudioContextMock>

/**
 * Instrument builds several gain/oscillator/filter nodes at once, so (unlike
 * the single-node Oscillator/Envelope tests) it needs a fresh node per call
 * rather than the shared mock's single reused instance. createBiquadFilter
 * already does this by default; createGain/createOscillator are overridden
 * here to match, without touching their shared singleton-returning default
 * (which Oscillator.test.ts/Envelope.test.ts rely on).
 */
function setup(configOverrides: Partial<InstrumentConfig> = {}) {
  const ctx = createAudioContextMock()
  ;(ctx.createGain as ReturnType<typeof vi.fn>).mockImplementation(() => createGainNodeMock())
  ;(ctx.createOscillator as ReturnType<typeof vi.fn>).mockImplementation(() => createOscillatorNodeMock())

  const destination = { connect: vi.fn() } as unknown as AudioNode
  const config = baseConfig(configOverrides)
  const inst = new Instrument(ctx as unknown as AudioContext, destination, config)

  // Read live each time (not a one-off snapshot) — some nodes, like the LFO
  // depth gain, are only created later on noteOn().
  const gainNodeAt = (i: number) => (ctx.createGain as ReturnType<typeof vi.fn>).mock.results[i].value
  const biquads = (ctx.createBiquadFilter as ReturnType<typeof vi.fn>).mock.results.map(r => r.value)

  return {
    ctx,
    inst,
    // Construction order: outGain, envelope gain, noise gain, osc0 gain
    outGain: gainNodeAt(0),
    envelopeGain: gainNodeAt(1),
    osc0Gain: gainNodeAt(3),
    lpf: biquads[0],
    hpf: biquads[1],
    oscNodeAt: (i: number) => (ctx.createOscillator as ReturnType<typeof vi.fn>).mock.results[i].value,
    gainNodeAt,
  }
}

function setCurrentTime(ctx: MockCtx, t: number): void {
  ;(ctx as unknown as { currentTime: number }).currentTime = t
}

describe('Instrument.setLiveParam', () => {
  it('ramps the first oscillator detune live while the note sounds', () => {
    const { inst, oscNodeAt } = setup()
    inst.noteOn(440, 0)
    inst.setLiveParam('osc1-detune', 42)
    expect(oscNodeAt(0).detune.setTargetAtTime).toHaveBeenCalledWith(42, 0, 0.02)
  })

  it('ramps the first oscillator volume live while the note sounds', () => {
    const { inst, osc0Gain } = setup()
    inst.noteOn(440, 0)
    inst.setLiveParam('osc1-volume', 0.3)
    expect(osc0Gain.gain.setTargetAtTime).toHaveBeenCalledWith(0.3, 0, 0.02)
  })

  it('ramps the low-pass filter frequency and resonance live, at any time', () => {
    const { inst, lpf } = setup()
    inst.setLiveParam('lpf-freq', 5000)
    inst.setLiveParam('lpf-res', 8)
    expect(lpf.frequency.setTargetAtTime).toHaveBeenCalledWith(5000, 0, 0.02)
    expect(lpf.Q.setTargetAtTime).toHaveBeenCalledWith(8, 0, 0.02)
  })

  it('ramps the high-pass filter live, at any time', () => {
    const { inst, hpf } = setup()
    inst.setLiveParam('hpf-freq', 300)
    inst.setLiveParam('hpf-res', 4)
    expect(hpf.frequency.setTargetAtTime).toHaveBeenCalledWith(300, 0, 0.02)
    expect(hpf.Q.setTargetAtTime).toHaveBeenCalledWith(4, 0, 0.02)
  })

  it('ramps sustain live once the attack/decay ramp has finished', () => {
    const { inst, envelopeGain, ctx } = setup({ envelope: { attack: 0.01, decay: 0.01, sustain: 0.7, release: 0.3 } })
    inst.noteOn(440, 0)
    setCurrentTime(ctx, 1) // well past attack+decay
    inst.setLiveParam('env-sustain', 0.2)
    expect(envelopeGain.gain.setTargetAtTime).toHaveBeenCalledWith(0.2, 1, 0.02)
  })

  it('does not touch the live gain while still inside the attack/decay ramp', () => {
    const { inst, envelopeGain } = setup({ envelope: { attack: 5, decay: 5, sustain: 0.7, release: 0.3 } })
    inst.noteOn(440, 0)
    inst.setLiveParam('env-sustain', 0.2)
    expect(envelopeGain.gain.setTargetAtTime).not.toHaveBeenCalled()
  })

  it('leaves attack/decay/release for the next note — they only reshape an already-committed ramp', () => {
    const { inst, envelopeGain } = setup()
    inst.noteOn(440, 0)
    inst.setLiveParam('env-attack', 2)
    inst.setLiveParam('env-decay', 2)
    inst.setLiveParam('env-release', 2)
    expect(envelopeGain.gain.setTargetAtTime).not.toHaveBeenCalled()
  })

  it('ramps a running LFO rate and depth live, scaled to its target', () => {
    const { inst, oscNodeAt, gainNodeAt } = setup({
      lfo: { enabled: true, rate: 5, depth: 0.5, target: 'lpf-freq', shape: 'sine' },
    })
    inst.noteOn(440, 0)
    // createOscillator calls: [0] voice oscillator, [1] LFO oscillator
    // createGain calls: [0..3] outGain/envelope/noise/osc0, [4] LFO depth
    inst.setLiveParam('lfo-rate', 9)
    inst.setLiveParam('lfo-depth', 0.9)
    expect(oscNodeAt(1).frequency.setTargetAtTime).toHaveBeenCalledWith(9, 0, 0.02)
    expect(gainNodeAt(4).gain.setTargetAtTime).toHaveBeenCalledWith(0.9 * 4000, 0, 0.02)
  })

  it('does nothing for an unrecognized id', () => {
    const { inst } = setup()
    expect(() => inst.setLiveParam('not-a-real-param', 1)).not.toThrow()
  })
})

describe('Instrument onEnded', () => {
  it('fires once the release tail finishes, not before', () => {
    vi.useFakeTimers()
    const { inst } = setup({ envelope: { attack: 0.01, decay: 0.01, sustain: 0.7, release: 0.1 } })
    const cb = vi.fn()
    inst.onEnded = cb
    inst.noteOn(440, 0)
    inst.noteOff(0)

    expect(cb).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(cb).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
