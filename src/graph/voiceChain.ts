import * as Tone from 'tone'

/** One oscillator(s) -> gain -> envelope -> filter chain, as used by every voice-based instrument node. */
export interface VoiceChain {
  oscs: Tone.Oscillator[]
  oscGain: Tone.Gain
  env: Tone.AmplitudeEnvelope
  filter: Tone.Filter
}

export interface VoiceChainParams {
  oscType: Tone.ToneOscillatorType
  unisonCount: number
  detuneSpread: number
}

/** Builds one full voice chain, pre-wired through to `destination`. */
export function buildVoiceChain(params: VoiceChainParams, destination: Tone.ToneAudioNode): VoiceChain {
  const oscGain = new Tone.Gain(1)
  const env = new Tone.AmplitudeEnvelope(0.01, 0.1, 0.7, 0.3)
  const filter = new Tone.Filter(4000, 'lowpass')
  oscGain.connect(env)
  env.connect(filter)
  filter.connect(destination)
  const oscs = makeOscillators(params, oscGain)
  applyDetuneSpread(oscs, params.detuneSpread)
  return { oscs, oscGain, env, filter }
}

export function makeOscillators(params: VoiceChainParams, dest: Tone.Gain): Tone.Oscillator[] {
  return Array.from({ length: params.unisonCount }, () => {
    const osc = new Tone.Oscillator(440, params.oscType).start()
    osc.connect(dest)
    return osc
  })
}

/** Spreads unison oscillators symmetrically around 0 cents of detune. */
export function applyDetuneSpread(oscs: Tone.Oscillator[], detuneSpread: number): void {
  const n = oscs.length
  const step = n > 1 ? (2 * detuneSpread) / (n - 1) : 0
  oscs.forEach((osc, i) => {
    osc.detune.value = n > 1 ? -detuneSpread + i * step : 0
  })
}

export function disposeVoiceChain(voice: VoiceChain): void {
  for (const osc of voice.oscs) osc.dispose()
  voice.oscGain.dispose()
  voice.env.dispose()
  voice.filter.dispose()
}
