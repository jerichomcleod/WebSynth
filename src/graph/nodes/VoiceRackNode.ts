import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

const VOICE_COUNT = 8
const RELEASE_TAIL_S = 0.05 // safety margin before a voice is considered free again
const MAX_UNISON = 4

interface Voice {
  oscs: Tone.Oscillator[]
  oscGain: Tone.Gain
  env: Tone.AmplitudeEnvelope
  filter: Tone.Filter
  busyUntil: number
}

/**
 * A fixed 8-voice polyphonic instrument: Oscillator(s) -> Envelope -> Filter,
 * cloned into 8 independent, real Tone.js voices so overlapping/chord notes
 * from a Piano Roll genuinely sound simultaneously rather than stealing or
 * retriggering a single shared chain. One set of widgets shapes every
 * voice identically, like a real polyphonic synth.
 *
 * Takes "notes" (pitch/velocity/gate) as a direct method call from whatever
 * dispatches them (the Piano Roll), not a Web Audio connection — note
 * timing is an event-scheduling concern, not a continuous signal.
 */
export class VoiceRackNode extends LGraphNode {
  static override title = 'Voice Rack'

  private readonly voices: Voice[]
  private readonly out: Tone.Gain
  private oscType: Tone.ToneOscillatorType = 'sawtooth'
  private unisonCount = 1
  private detuneSpread = 0
  private portamento = 0

  constructor() {
    super('Voice Rack')
    this.out = new Tone.Gain(1)
    this.voices = Array.from({ length: VOICE_COUNT }, () => this.buildVoice())
    this.addInput('notes', 'notes')
    this.addOutput('audio', 'audio')

    this.addWidget('combo', 'osc type', this.oscType, (v: string) => {
      this.oscType = v as Tone.ToneOscillatorType
      for (const voice of this.voices) {
        for (const osc of voice.oscs) osc.type = this.oscType
      }
    }, { values: ['sine', 'square', 'sawtooth', 'triangle'] })

    this.addWidget('number', 'unison', this.unisonCount, (v: number) => {
      this.unisonCount = Math.max(1, Math.min(MAX_UNISON, Math.round(v)))
      this.rebuildUnison()
    }, { min: 1, max: MAX_UNISON, step2: 1 })
    this.addWidget('number', 'detune spread', 0, (v: number) => {
      this.detuneSpread = Math.max(0, Math.min(100, v))
      for (const voice of this.voices) this.applyDetuneSpread(voice)
    }, { min: 0, max: 100, step2: 1 })
    this.addWidget('number', 'portamento', 0, (v: number) => {
      this.portamento = Math.max(0, Math.min(2, v))
    }, { min: 0, max: 2, step2: 0.01 })

    this.addWidget('number', 'attack', 0.01, (v: number) => {
      for (const voice of this.voices) voice.env.attack = Math.max(0, Math.min(5, v))
    }, { min: 0, max: 5, step2: 0.01 })
    this.addWidget('number', 'decay', 0.1, (v: number) => {
      for (const voice of this.voices) voice.env.decay = Math.max(0, Math.min(5, v))
    }, { min: 0, max: 5, step2: 0.01 })
    this.addWidget('number', 'sustain', 0.7, (v: number) => {
      for (const voice of this.voices) voice.env.sustain = Math.max(0, Math.min(1, v))
    }, { min: 0, max: 1, step2: 0.01 })
    this.addWidget('number', 'release', 0.3, (v: number) => {
      for (const voice of this.voices) voice.env.release = Math.max(0, Math.min(10, v))
    }, { min: 0, max: 10, step2: 0.01 })

    this.addWidget('number', 'filter freq', 4000, (v: number) => {
      for (const voice of this.voices) voice.filter.frequency.value = Math.max(20, Math.min(20000, v))
    }, { min: 20, max: 20000, step2: 1 })
    this.addWidget('number', 'filter Q', 1, (v: number) => {
      for (const voice of this.voices) voice.filter.Q.value = Math.max(0.1, Math.min(30, v))
    }, { min: 0.1, max: 30, step2: 0.1 })
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.out
  }

  /** Allocates a voice and plays a note from `time` for `durationSec`. */
  noteOn(frequency: number, velocity: number, time: number, durationSec: number): void {
    const voice = this.allocateVoice(time)
    for (const osc of voice.oscs) {
      if (this.portamento > 0) osc.frequency.rampTo(frequency, this.portamento, time)
      else osc.frequency.setValueAtTime(frequency, time)
    }
    voice.env.triggerAttack(time, velocity)
    voice.env.triggerRelease(time + durationSec)
    voice.busyUntil = time + durationSec + Number(voice.env.release) + RELEASE_TAIL_S
  }

  override onRemoved(): void {
    for (const voice of this.voices) {
      for (const osc of voice.oscs) osc.dispose()
      voice.oscGain.dispose()
      voice.env.dispose()
      voice.filter.dispose()
    }
    this.out.dispose()
  }

  private buildVoice(): Voice {
    const oscGain = new Tone.Gain(1)
    const env = new Tone.AmplitudeEnvelope(0.01, 0.1, 0.7, 0.3)
    const filter = new Tone.Filter(4000, 'lowpass')
    oscGain.connect(env)
    env.connect(filter)
    filter.connect(this.out)
    const voice: Voice = { oscs: [], oscGain, env, filter, busyUntil: 0 }
    voice.oscs = this.makeOscillators(oscGain)
    this.applyDetuneSpread(voice)
    return voice
  }

  private makeOscillators(dest: Tone.Gain): Tone.Oscillator[] {
    return Array.from({ length: this.unisonCount }, () => {
      const osc = new Tone.Oscillator(440, this.oscType).start()
      osc.connect(dest)
      return osc
    })
  }

  /** Spreads unison oscillators symmetrically around 0 cents of detune. */
  private applyDetuneSpread(voice: Voice): void {
    const n = voice.oscs.length
    const step = n > 1 ? (2 * this.detuneSpread) / (n - 1) : 0
    voice.oscs.forEach((osc, i) => {
      osc.detune.value = n > 1 ? -this.detuneSpread + i * step : 0
    })
  }

  private rebuildUnison(): void {
    for (const voice of this.voices) {
      for (const osc of voice.oscs) osc.dispose()
      voice.oscs = this.makeOscillators(voice.oscGain)
      this.applyDetuneSpread(voice)
    }
  }

  /** Prefers a free voice; otherwise steals whichever finishes soonest. */
  private allocateVoice(time: number): Voice {
    const free = this.voices.find(v => v.busyUntil <= time)
    if (free) return free
    return this.voices.reduce((oldest, v) => (v.busyUntil < oldest.busyUntil ? v : oldest))
  }
}
