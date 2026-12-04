import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { InputMap, MOD_IN, addPolledMod, indexToOption, optionToIndex, type PolledMod } from '../modInput'

const OVERSAMPLE_VALUES: OverSampleType[] = ['none', '2x', '4x']

/** Shared audio in/out + wet-mix widget (and its mod input) for every single-purpose effect node. */
abstract class BaseEffectNode<E extends Tone.ToneAudioNode> extends LGraphNode {
  protected readonly effect: E
  protected readonly inputMap: InputMap
  private readonly polledMods: PolledMod[] = []

  constructor(title: string, effect: E, wet: Tone.Signal<'normalRange'>) {
    super(title)
    this.effect = effect
    this.inputMap = new InputMap(this)
    this.inputMap.add('audio', 'audio', effect)
    this.addOutput('audio', 'audio')
    this.addWidget(
      'number',
      'wet',
      wet.value,
      (value: number) => {
        wet.value = Math.max(0, Math.min(1, value))
      },
      { min: 0, max: 1, step2: 0.01 },
    )
    this.inputMap.add('wet mod', MOD_IN, wet, 'wet')
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.effect
  }

  override onRemoved(): void {
    this.effect.dispose()
    for (const mod of this.polledMods) mod.dispose()
  }

  protected trackMod(mod: PolledMod): PolledMod {
    this.polledMods.push(mod)
    return mod
  }
}

export class ReverbNode extends BaseEffectNode<Tone.Reverb> {
  static override title = 'Reverb'

  constructor() {
    const reverb = new Tone.Reverb(2)
    super('Reverb', reverb, reverb.wet)
    const applyDecay = (v: number) => { reverb.decay = Math.max(0.1, Math.min(10, v)) }
    const decayMod = this.trackMod(addPolledMod(this.inputMap, 'decay mod', 'decay', 2, applyDecay))
    this.addWidget(
      'number',
      'decay',
      2,
      (value: number) => {
        applyDecay(value)
        decayMod.signal.value = value
      },
      { min: 0.1, max: 10, step2: 0.1 },
    )
    const applyPreDelay = (v: number) => { reverb.preDelay = Math.max(0, Math.min(1, v)) }
    const preDelayMod = this.trackMod(addPolledMod(this.inputMap, 'preDelay mod', 'preDelay', 0, applyPreDelay))
    this.addWidget(
      'number',
      'preDelay',
      0,
      (value: number) => {
        applyPreDelay(value)
        preDelayMod.signal.value = value
      },
      { min: 0, max: 1, step2: 0.01 },
    )
  }
}

export class DelayNode extends BaseEffectNode<Tone.FeedbackDelay> {
  static override title = 'Delay'

  constructor() {
    const delay = new Tone.FeedbackDelay(0.25, 0.3)
    super('Delay', delay, delay.wet)
    this.addWidget(
      'number',
      'time',
      0.25,
      (value: number) => {
        delay.delayTime.value = Math.max(0, Math.min(1, value))
      },
      { min: 0, max: 1, step2: 0.01 },
    )
    this.addWidget(
      'number',
      'feedback',
      0.3,
      (value: number) => {
        delay.feedback.value = Math.max(0, Math.min(0.95, value))
      },
      { min: 0, max: 0.95, step2: 0.01 },
    )
    this.inputMap.add('feedback mod', MOD_IN, delay.feedback, 'feedback')
    this.inputMap.add('time mod', MOD_IN, delay.delayTime, 'time')
  }
}

export class DistortionNode extends BaseEffectNode<Tone.Distortion> {
  static override title = 'Distortion'

  constructor() {
    const distortion = new Tone.Distortion(0.4)
    super('Distortion', distortion, distortion.wet)
    const applyDrive = (v: number) => { distortion.distortion = Math.max(0, Math.min(1, v)) }
    const driveMod = this.trackMod(addPolledMod(this.inputMap, 'drive mod', 'drive', 0.4, applyDrive))
    this.addWidget(
      'number',
      'drive',
      0.4,
      (value: number) => {
        applyDrive(value)
        driveMod.signal.value = value
      },
      { min: 0, max: 1, step2: 0.01 },
    )
    const applyOversample = (v: number) => { distortion.oversample = indexToOption(v, OVERSAMPLE_VALUES) }
    const oversampleMod = this.trackMod(addPolledMod(this.inputMap, 'oversample mod', 'oversample', 0, applyOversample))
    this.addWidget(
      'combo',
      'oversample',
      'none',
      (value: string) => {
        distortion.oversample = value as OverSampleType
        oversampleMod.signal.value = optionToIndex(value as OverSampleType, OVERSAMPLE_VALUES)
      },
      { values: OVERSAMPLE_VALUES },
    )
  }
}

export class ChorusNode extends BaseEffectNode<Tone.Chorus> {
  static override title = 'Chorus'

  constructor() {
    const chorus = new Tone.Chorus(4, 2.5, 0.5).start()
    super('Chorus', chorus, chorus.wet)
    this.addWidget(
      'number',
      'rate',
      4,
      (value: number) => {
        chorus.frequency.value = Math.max(0.1, Math.min(20, value))
      },
      { min: 0.1, max: 20, step2: 0.1 },
    )
    this.inputMap.add('rate mod', MOD_IN, chorus.frequency, 'rate')
    const applyDepth = (v: number) => { chorus.depth = Math.max(0, Math.min(1, v)) }
    const depthMod = this.trackMod(addPolledMod(this.inputMap, 'depth mod', 'depth', 0.5, applyDepth))
    this.addWidget(
      'number',
      'depth',
      0.5,
      (value: number) => {
        applyDepth(value)
        depthMod.signal.value = value
      },
      { min: 0, max: 1, step2: 0.01 },
    )
    const applyDelayTime = (v: number) => { chorus.delayTime = Math.max(0, Math.min(20, v)) }
    const delayTimeMod = this.trackMod(addPolledMod(this.inputMap, 'delayTime mod', 'delayTime', 2.5, applyDelayTime))
    this.addWidget(
      'number',
      'delayTime',
      2.5,
      (value: number) => {
        applyDelayTime(value)
        delayTimeMod.signal.value = value
      },
      { min: 0, max: 20, step2: 0.1 },
    )
    const applySpread = (v: number) => { chorus.spread = Math.max(0, Math.min(180, v)) }
    const spreadMod = this.trackMod(addPolledMod(this.inputMap, 'spread mod', 'spread', 180, applySpread))
    this.addWidget(
      'number',
      'spread',
      180,
      (value: number) => {
        applySpread(value)
        spreadMod.signal.value = value
      },
      { min: 0, max: 180, step2: 1 },
    )
  }
}

export class BitCrusherNode extends BaseEffectNode<Tone.BitCrusher> {
  static override title = 'Bitcrusher'

  constructor() {
    const crusher = new Tone.BitCrusher(4)
    super('Bitcrusher', crusher, crusher.wet)
    this.addWidget(
      'number',
      'bits',
      4,
      (value: number) => {
        crusher.bits.value = Math.max(1, Math.min(16, Math.round(value)))
      },
      { min: 1, max: 16, step2: 1 },
    )
    this.inputMap.add('bits mod', MOD_IN, crusher.bits, 'bits')
  }
}

export class FrequencyShifterNode extends BaseEffectNode<Tone.FrequencyShifter> {
  static override title = 'Frequency Shifter'

  constructor() {
    const shifter = new Tone.FrequencyShifter(0)
    super('Frequency Shifter', shifter, shifter.wet)
    this.addWidget(
      'number',
      'shift',
      0,
      (value: number) => {
        shifter.frequency.value = Math.max(-1000, Math.min(1000, value))
      },
      { min: -1000, max: 1000, step2: 1 },
    )
    this.inputMap.add('shift mod', MOD_IN, shifter.frequency, 'shift')
  }
}
