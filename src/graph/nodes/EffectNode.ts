import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

/** Shared audio in/out + wet-mix widget for every single-purpose effect node. */
abstract class BaseEffectNode<E extends Tone.ToneAudioNode> extends LGraphNode {
  protected readonly effect: E

  constructor(title: string, effect: E, wet: Tone.Signal<'normalRange'>) {
    super(title)
    this.effect = effect
    this.addInput('audio', 'audio')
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
  }

  getAudioInput(): Tone.InputNode {
    return this.effect
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.effect
  }

  override onRemoved(): void {
    this.effect.dispose()
  }
}

export class ReverbNode extends BaseEffectNode<Tone.Reverb> {
  static override title = 'Reverb'

  constructor() {
    const reverb = new Tone.Reverb(2)
    super('Reverb', reverb, reverb.wet)
    this.addWidget(
      'number',
      'decay',
      2,
      (value: number) => {
        reverb.decay = Math.max(0.1, Math.min(10, value))
      },
      { min: 0.1, max: 10, step2: 0.1 },
    )
    this.addWidget(
      'number',
      'preDelay',
      0,
      (value: number) => {
        reverb.preDelay = Math.max(0, Math.min(1, value))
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
  }
}

export class DistortionNode extends BaseEffectNode<Tone.Distortion> {
  static override title = 'Distortion'

  constructor() {
    const distortion = new Tone.Distortion(0.4)
    super('Distortion', distortion, distortion.wet)
    this.addWidget(
      'number',
      'drive',
      0.4,
      (value: number) => {
        distortion.distortion = Math.max(0, Math.min(1, value))
      },
      { min: 0, max: 1, step2: 0.01 },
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
    this.addWidget(
      'number',
      'depth',
      0.5,
      (value: number) => {
        chorus.depth = Math.max(0, Math.min(1, value))
      },
      { min: 0, max: 1, step2: 0.01 },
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
  }
}
