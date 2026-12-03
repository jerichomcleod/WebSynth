import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

abstract class BaseFilterNode extends LGraphNode {
  private readonly filter: Tone.Filter

  constructor(title: string, type: BiquadFilterType, defaultFreq: number) {
    super(title)
    this.filter = new Tone.Filter(defaultFreq, type)
    this.addInput('audio', 'audio')
    this.addInput('freq mod', 'audio')
    this.addOutput('audio', 'audio')
    this.addWidget(
      'number',
      'freq',
      defaultFreq,
      (value: number) => {
        this.filter.frequency.value = Math.max(20, Math.min(20000, value))
      },
      { min: 20, max: 20000, step2: 1 },
    )
    this.addWidget(
      'number',
      'Q',
      1,
      (value: number) => {
        this.filter.Q.value = Math.max(0.1, Math.min(30, value))
      },
      { min: 0.1, max: 30, step2: 0.1 },
    )
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return slot === 0 ? this.filter : this.filter.frequency
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.filter
  }

  override onRemoved(): void {
    this.filter.dispose()
  }
}

export class LpfNode extends BaseFilterNode {
  static override title = 'Low-Pass Filter'
  constructor() {
    super('Low-Pass Filter', 'lowpass', 2000)
  }
}

export class HpfNode extends BaseFilterNode {
  static override title = 'High-Pass Filter'
  constructor() {
    super('High-Pass Filter', 'highpass', 80)
  }
}
