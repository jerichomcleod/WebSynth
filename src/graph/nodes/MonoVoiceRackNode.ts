import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { buildVoiceChain, makeOscillators, applyDetuneSpread, disposeVoiceChain, type VoiceChain } from '../voiceChain'
import type { HeldNoteSink } from '../NoteSink'
import { InputMap, MOD_IN, addPolledMod, indexToOption, optionToIndex, type PolledMod } from '../modInput'

const MAX_UNISON = 4
const OSC_TYPES: Tone.ToneOscillatorType[] = ['sine', 'square', 'sawtooth', 'triangle']

interface HeldNote {
  frequency: number
  velocity: number
}

/**
 * A single-voice instrument for bass/leads, built on real held-note
 * on/off pairs instead of a fixed-duration hit: a new note while one is
 * already held glides pitch (legato) without retriggering the envelope;
 * releasing a held note falls back to whichever other held note is still
 * down (last-note priority), or silences the voice if none remain.
 */
export class MonoVoiceRackNode extends LGraphNode implements HeldNoteSink {
  static override title = 'Mono Voice Rack'

  private readonly voice: VoiceChain
  private readonly out: Tone.Gain
  private readonly inputMap: InputMap
  private readonly polledMods: PolledMod[] = []
  private oscType: Tone.ToneOscillatorType = 'sawtooth'
  private unisonCount = 1
  private detuneSpread = 0
  private glideTime = 0.05
  private readonly held: HeldNote[] = []

  constructor() {
    super('Mono Voice Rack')
    this.out = new Tone.Gain(1)
    this.voice = buildVoiceChain(
      { oscType: this.oscType, unisonCount: this.unisonCount, detuneSpread: this.detuneSpread },
      this.out,
    )
    this.addInput('notes', 'notes')
    this.addOutput('audio', 'audio')
    this.inputMap = new InputMap(this)
    this.inputMap.add('filter freq mod', MOD_IN, this.voice.filter.frequency, 'filter freq')
    this.inputMap.add('filter Q mod', MOD_IN, this.voice.filter.Q, 'filter Q')

    const applyOscType = (v: Tone.ToneOscillatorType) => {
      this.oscType = v
      for (const osc of this.voice.oscs) osc.type = this.oscType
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
      applyDetuneSpread(this.voice.oscs, this.detuneSpread)
    }
    const detuneSpreadMod = this.trackMod(addPolledMod(this.inputMap, 'detune spread mod', 'detune spread', 0, applyDetuneSpreadParam))
    this.addWidget('number', 'detune spread', 0, (v: number) => {
      applyDetuneSpreadParam(v)
      detuneSpreadMod.signal.value = v
    }, { min: 0, max: 100, step2: 1 })

    const applyGlide = (v: number) => { this.glideTime = Math.max(0, Math.min(2, v)) }
    const glideMod = this.trackMod(addPolledMod(this.inputMap, 'glide mod', 'glide', this.glideTime, applyGlide))
    this.addWidget('number', 'glide', this.glideTime, (v: number) => {
      applyGlide(v)
      glideMod.signal.value = v
    }, { min: 0, max: 2, step2: 0.01 })

    const applyAttack = (v: number) => { this.voice.env.attack = Math.max(0, Math.min(5, v)) }
    const attackMod = this.trackMod(addPolledMod(this.inputMap, 'attack mod', 'attack', 0.01, applyAttack))
    this.addWidget('number', 'attack', 0.01, (v: number) => {
      applyAttack(v)
      attackMod.signal.value = v
    }, { min: 0, max: 5, step2: 0.01 })

    const applyDecay = (v: number) => { this.voice.env.decay = Math.max(0, Math.min(5, v)) }
    const decayMod = this.trackMod(addPolledMod(this.inputMap, 'decay mod', 'decay', 0.1, applyDecay))
    this.addWidget('number', 'decay', 0.1, (v: number) => {
      applyDecay(v)
      decayMod.signal.value = v
    }, { min: 0, max: 5, step2: 0.01 })

    const applySustain = (v: number) => { this.voice.env.sustain = Math.max(0, Math.min(1, v)) }
    const sustainMod = this.trackMod(addPolledMod(this.inputMap, 'sustain mod', 'sustain', 0.7, applySustain))
    this.addWidget('number', 'sustain', 0.7, (v: number) => {
      applySustain(v)
      sustainMod.signal.value = v
    }, { min: 0, max: 1, step2: 0.01 })

    const applyRelease = (v: number) => { this.voice.env.release = Math.max(0, Math.min(10, v)) }
    const releaseMod = this.trackMod(addPolledMod(this.inputMap, 'release mod', 'release', 0.3, applyRelease))
    this.addWidget('number', 'release', 0.3, (v: number) => {
      applyRelease(v)
      releaseMod.signal.value = v
    }, { min: 0, max: 10, step2: 0.01 })

    this.addWidget('number', 'filter freq', 4000, (v: number) => {
      this.voice.filter.frequency.value = Math.max(20, Math.min(20000, v))
    }, { min: 20, max: 20000, step2: 1 })
    this.addWidget('number', 'filter Q', 1, (v: number) => {
      this.voice.filter.Q.value = Math.max(0.1, Math.min(30, v))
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

  noteOn(frequency: number, velocity: number, time: number): void {
    const wasHeld = this.held.length > 0
    this.held.push({ frequency, velocity })
    if (wasHeld) {
      for (const osc of this.voice.oscs) osc.frequency.rampTo(frequency, this.glideTime, time)
    } else {
      for (const osc of this.voice.oscs) osc.frequency.setValueAtTime(frequency, time)
      this.voice.env.triggerAttack(time, velocity)
    }
  }

  noteOff(frequency: number, time: number): void {
    const index = this.held.findIndex(n => n.frequency === frequency)
    if (index === -1) return
    this.held.splice(index, 1)
    if (this.held.length === 0) {
      this.voice.env.triggerRelease(time)
      return
    }
    const next = this.held[this.held.length - 1]
    for (const osc of this.voice.oscs) osc.frequency.rampTo(next.frequency, this.glideTime, time)
  }

  override onRemoved(): void {
    disposeVoiceChain(this.voice)
    this.out.dispose()
    for (const mod of this.polledMods) mod.dispose()
  }

  private rebuildUnison(): void {
    for (const osc of this.voice.oscs) osc.dispose()
    this.voice.oscs = makeOscillators(
      { oscType: this.oscType, unisonCount: this.unisonCount, detuneSpread: this.detuneSpread },
      this.voice.oscGain,
    )
    applyDetuneSpread(this.voice.oscs, this.detuneSpread)
  }
}
