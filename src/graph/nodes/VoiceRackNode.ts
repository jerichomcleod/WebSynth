import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { buildVoiceChain, makeOscillators, applyDetuneSpread, disposeVoiceChain, type VoiceChain } from '../voiceChain'
import { InputMap, MOD_IN, addPolledMod, indexToOption, optionToIndex, type PolledMod } from '../modInput'

const VOICE_COUNT = 8
const RELEASE_TAIL_S = 0.05 // safety margin before a voice is considered free again
const MAX_UNISON = 4
const OSC_TYPES: Tone.ToneOscillatorType[] = ['sine', 'square', 'sawtooth', 'triangle']

interface Voice extends VoiceChain {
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
  /**
   * A single incoming wire needs to reach every cloned voice's filter at
   * once, which `getAudioInput(slot)` can't do by returning 8 different
   * targets for one slot — so each bus is permanently `.connect()`'d into
   * every voice's filter at build time, and Web Audio sums it with that
   * voice's own widget-set base value, identically across all 8.
   */
  private readonly filterFreqMod: Tone.Signal<'frequency'>
  private readonly filterQMod: Tone.Signal<'positive'>
  private readonly inputMap: InputMap
  private readonly polledMods: PolledMod[] = []
  private oscType: Tone.ToneOscillatorType = 'sawtooth'
  private unisonCount = 1
  private detuneSpread = 0
  private portamento = 0

  constructor() {
    super('Voice Rack')
    this.out = new Tone.Gain(1)
    this.filterFreqMod = new Tone.Signal(0, 'frequency')
    this.filterQMod = new Tone.Signal(0, 'positive')
    this.voices = Array.from({ length: VOICE_COUNT }, () => this.buildVoice())
    this.addInput('notes', 'notes')
    this.addOutput('audio', 'audio')
    this.inputMap = new InputMap(this)
    this.inputMap.add('filter freq mod', MOD_IN, this.filterFreqMod, 'filter freq')
    this.inputMap.add('filter Q mod', MOD_IN, this.filterQMod, 'filter Q')

    const applyOscType = (v: Tone.ToneOscillatorType) => {
      this.oscType = v
      for (const voice of this.voices) {
        for (const osc of voice.oscs) osc.type = this.oscType
      }
    }
    const oscTypeMod = this.trackMod(addPolledMod(
      this.inputMap, 'osc type mod', 'osc type', optionToIndex(this.oscType, OSC_TYPES),
      v => applyOscType(indexToOption(v, OSC_TYPES)),
    ))
    this.addWidget('combo', 'osc type', this.oscType, (v: string) => {
      applyOscType(v as Tone.ToneOscillatorType)
      oscTypeMod.signal.value = optionToIndex(v as Tone.ToneOscillatorType, OSC_TYPES)
    }, { values: OSC_TYPES })

    const applyUnison = (v: number) => {
      this.unisonCount = Math.max(1, Math.min(MAX_UNISON, Math.round(v)))
      this.rebuildUnison()
    }
    const unisonMod = this.trackMod(addPolledMod(this.inputMap, 'unison mod', 'unison', this.unisonCount, applyUnison))
    this.addWidget('number', 'unison', this.unisonCount, (v: number) => {
      applyUnison(v)
      unisonMod.signal.value = v
    }, { min: 1, max: MAX_UNISON, step2: 1 })

    const applyDetuneSpreadParam = (v: number) => {
      this.detuneSpread = Math.max(0, Math.min(100, v))
      for (const voice of this.voices) applyDetuneSpread(voice.oscs, this.detuneSpread)
    }
    const detuneSpreadMod = this.trackMod(addPolledMod(this.inputMap, 'detune spread mod', 'detune spread', 0, applyDetuneSpreadParam))
    this.addWidget('number', 'detune spread', 0, (v: number) => {
      applyDetuneSpreadParam(v)
      detuneSpreadMod.signal.value = v
    }, { min: 0, max: 100, step2: 1 })

    const applyPortamento = (v: number) => { this.portamento = Math.max(0, Math.min(2, v)) }
    const portamentoMod = this.trackMod(addPolledMod(this.inputMap, 'portamento mod', 'portamento', 0, applyPortamento))
    this.addWidget('number', 'portamento', 0, (v: number) => {
      applyPortamento(v)
      portamentoMod.signal.value = v
    }, { min: 0, max: 2, step2: 0.01 })

    const applyAttack = (v: number) => { for (const voice of this.voices) voice.env.attack = Math.max(0, Math.min(5, v)) }
    const attackMod = this.trackMod(addPolledMod(this.inputMap, 'attack mod', 'attack', 0.01, applyAttack))
    this.addWidget('number', 'attack', 0.01, (v: number) => {
      applyAttack(v)
      attackMod.signal.value = v
    }, { min: 0, max: 5, step2: 0.01 })

    const applyDecay = (v: number) => { for (const voice of this.voices) voice.env.decay = Math.max(0, Math.min(5, v)) }
    const decayMod = this.trackMod(addPolledMod(this.inputMap, 'decay mod', 'decay', 0.1, applyDecay))
    this.addWidget('number', 'decay', 0.1, (v: number) => {
      applyDecay(v)
      decayMod.signal.value = v
    }, { min: 0, max: 5, step2: 0.01 })

    const applySustain = (v: number) => { for (const voice of this.voices) voice.env.sustain = Math.max(0, Math.min(1, v)) }
    const sustainMod = this.trackMod(addPolledMod(this.inputMap, 'sustain mod', 'sustain', 0.7, applySustain))
    this.addWidget('number', 'sustain', 0.7, (v: number) => {
      applySustain(v)
      sustainMod.signal.value = v
    }, { min: 0, max: 1, step2: 0.01 })

    const applyRelease = (v: number) => { for (const voice of this.voices) voice.env.release = Math.max(0, Math.min(10, v)) }
    const releaseMod = this.trackMod(addPolledMod(this.inputMap, 'release mod', 'release', 0.3, applyRelease))
    this.addWidget('number', 'release', 0.3, (v: number) => {
      applyRelease(v)
      releaseMod.signal.value = v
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

  getAudioInput(slot: number): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  private trackMod(mod: PolledMod): PolledMod {
    this.polledMods.push(mod)
    return mod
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
    for (const voice of this.voices) disposeVoiceChain(voice)
    this.out.dispose()
    this.filterFreqMod.dispose()
    this.filterQMod.dispose()
    for (const mod of this.polledMods) mod.dispose()
  }

  private buildVoice(): Voice {
    const chain = buildVoiceChain(
      { oscType: this.oscType, unisonCount: this.unisonCount, detuneSpread: this.detuneSpread },
      this.out,
    )
    this.filterFreqMod.connect(chain.filter.frequency)
    this.filterQMod.connect(chain.filter.Q)
    return { ...chain, busyUntil: 0 }
  }

  private rebuildUnison(): void {
    for (const voice of this.voices) {
      for (const osc of voice.oscs) osc.dispose()
      voice.oscs = makeOscillators(
        { oscType: this.oscType, unisonCount: this.unisonCount, detuneSpread: this.detuneSpread },
        voice.oscGain,
      )
      applyDetuneSpread(voice.oscs, this.detuneSpread)
    }
  }

  /** Prefers a free voice; otherwise steals whichever finishes soonest. */
  private allocateVoice(time: number): Voice {
    const free = this.voices.find(v => v.busyUntil <= time)
    if (free) return free
    return this.voices.reduce((oldest, v) => (v.busyUntil < oldest.busyUntil ? v : oldest))
  }
}
