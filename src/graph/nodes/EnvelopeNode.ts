import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import type { HeldNoteSink } from '../NoteSink'
import { InputMap, addPolledMod, indexToOption, optionToIndex, type PolledMod } from '../modInput'

const CURVES = ['linear', 'exponential', 'sine', 'cosine', 'bounce', 'ripple', 'step']
const DECAY_CURVES = ['linear', 'exponential']
const VIZ_HEIGHT = 50
const PAD = 8
const SUSTAIN_HOLD_FRAC = 0.2

/**
 * Shapes whatever audio is patched into it by its ADSR envelope. Triggered
 * either manually via its own buttons, or by wiring any note-dispatching
 * node (Piano Roll, MIDI In, Drum Sequencer) into its `gate` input — frequency is
 * ignored since an envelope has no pitch of its own.
 */
export class EnvelopeNode extends LGraphNode implements HeldNoteSink {
  static override title = 'Envelope'

  private readonly env: Tone.AmplitudeEnvelope
  private readonly inputMap: InputMap
  private readonly polledMods: PolledMod[] = []

  constructor() {
    super('Envelope')
    this.env = new Tone.AmplitudeEnvelope(0.01, 0.1, 0.5, 1)
    this.inputMap = new InputMap(this)
    this.inputMap.add('audio', 'audio', this.env)
    this.addInput('gate', 'notes')
    this.addOutput('audio', 'audio')

    const applyAttack = (v: number) => { this.env.attack = Math.max(0, Math.min(5, v)) }
    const attackMod = this.trackMod(addPolledMod(this.inputMap, 'attack mod', 'attack', 0.01, applyAttack))
    this.addWidget('number', 'attack', 0.01, (v: number) => {
      applyAttack(v)
      attackMod.signal.value = v
    }, { min: 0, max: 5, step2: 0.01 })

    const applyDecay = (v: number) => { this.env.decay = Math.max(0, Math.min(5, v)) }
    const decayMod = this.trackMod(addPolledMod(this.inputMap, 'decay mod', 'decay', 0.1, applyDecay))
    this.addWidget('number', 'decay', 0.1, (v: number) => {
      applyDecay(v)
      decayMod.signal.value = v
    }, { min: 0, max: 5, step2: 0.01 })

    const applySustain = (v: number) => { this.env.sustain = Math.max(0, Math.min(1, v)) }
    const sustainMod = this.trackMod(addPolledMod(this.inputMap, 'sustain mod', 'sustain', 0.5, applySustain))
    this.addWidget('number', 'sustain', 0.5, (v: number) => {
      applySustain(v)
      sustainMod.signal.value = v
    }, { min: 0, max: 1, step2: 0.01 })

    const applyRelease = (v: number) => { this.env.release = Math.max(0, Math.min(10, v)) }
    const releaseMod = this.trackMod(addPolledMod(this.inputMap, 'release mod', 'release', 1, applyRelease))
    this.addWidget('number', 'release', 1, (v: number) => {
      applyRelease(v)
      releaseMod.signal.value = v
    }, { min: 0, max: 10, step2: 0.01 })

    const applyAttackCurve = (v: number) => { this.env.attackCurve = indexToOption(v, CURVES) as Tone.EnvelopeCurve }
    const attackCurveMod = this.trackMod(addPolledMod(this.inputMap, 'attackCurve mod', 'attackCurve', optionToIndex('linear', CURVES), applyAttackCurve))
    this.addWidget('combo', 'attackCurve', 'linear', (v: string) => {
      this.env.attackCurve = v as Tone.EnvelopeCurve
      attackCurveMod.signal.value = optionToIndex(v, CURVES)
    }, { values: CURVES })

    const applyDecayCurve = (v: number) => { this.env.decayCurve = indexToOption(v, DECAY_CURVES) as Tone.EnvelopeCurve }
    const decayCurveMod = this.trackMod(addPolledMod(this.inputMap, 'decayCurve mod', 'decayCurve', optionToIndex('exponential', DECAY_CURVES), applyDecayCurve))
    this.addWidget('combo', 'decayCurve', 'exponential', (v: string) => {
      this.env.decayCurve = v as Tone.EnvelopeCurve
      decayCurveMod.signal.value = optionToIndex(v, DECAY_CURVES)
    }, { values: DECAY_CURVES })

    const applyReleaseCurve = (v: number) => { this.env.releaseCurve = indexToOption(v, CURVES) as Tone.EnvelopeCurve }
    const releaseCurveMod = this.trackMod(addPolledMod(this.inputMap, 'releaseCurve mod', 'releaseCurve', optionToIndex('exponential', CURVES), applyReleaseCurve))
    this.addWidget('combo', 'releaseCurve', 'exponential', (v: string) => {
      this.env.releaseCurve = v as Tone.EnvelopeCurve
      releaseCurveMod.signal.value = optionToIndex(v, CURVES)
    }, { values: CURVES })

    this.addWidget('button', 'trigger attack', undefined, () => this.env.triggerAttack())
    this.addWidget('button', 'trigger release', undefined, () => this.env.triggerRelease())

    this.size = [this.size[0], this.size[1] + VIZ_HEIGHT]
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.env
  }

  noteOn(_frequency: number, velocity: number, time: number): void {
    this.env.triggerAttack(time, velocity)
  }

  noteOff(_frequency: number, time: number): void {
    this.env.triggerRelease(time)
  }

  override onRemoved(): void {
    this.env.dispose()
    for (const mod of this.polledMods) mod.dispose()
  }

  private trackMod(mod: PolledMod): PolledMod {
    this.polledMods.push(mod)
    return mod
  }

  override onDrawForeground(ctx: CanvasRenderingContext2D): void {
    if (this.flags.collapsed) return
    const top = this.size[1] - VIZ_HEIGHT
    const width = this.size[0] - 2 * PAD
    const height = VIZ_HEIGHT - PAD
    if (width <= 0 || height <= 0) return

    ctx.fillStyle = '#0c0f14'
    ctx.fillRect(PAD, top, width, height)

    const attack = Tone.Time(this.env.attack).toSeconds()
    const decay = Tone.Time(this.env.decay).toSeconds()
    const release = Tone.Time(this.env.release).toSeconds()
    const sustain = this.env.sustain
    const rampTotal = Math.max(attack + decay + release, 0.001)
    const rampWidth = width * (1 - SUSTAIN_HOLD_FRAC)
    const wA = (attack / rampTotal) * rampWidth
    const wD = (decay / rampTotal) * rampWidth
    const wR = (release / rampTotal) * rampWidth
    const wS = width - wA - wD - wR

    const baseline = top + height
    const peak = top
    const sustainY = baseline - sustain * height

    const x0 = PAD
    const x1 = x0 + wA
    const x2 = x1 + wD
    const x3 = x2 + wS
    const x4 = x3 + wR

    ctx.strokeStyle = '#20b2a0'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x0, baseline)
    ctx.lineTo(x1, peak)
    ctx.lineTo(x2, sustainY)
    ctx.lineTo(x3, sustainY)
    ctx.lineTo(x4, baseline)
    ctx.stroke()
  }
}
