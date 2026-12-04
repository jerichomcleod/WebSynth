import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { InputMap, MOD_IN } from '../modInput'

export class PanNode extends LGraphNode {
  static override title = 'Pan'

  private readonly panner: Tone.Panner
  private readonly inputMap: InputMap

  constructor() {
    super('Pan')
    this.panner = new Tone.Panner(0)
    this.inputMap = new InputMap(this)
    this.inputMap.add('audio', 'audio', this.panner)
    this.addOutput('audio', 'audio')
    this.addWidget(
      'number',
      'pan',
      0,
      (value: number) => {
        this.panner.pan.value = Math.max(-1, Math.min(1, value))
      },
      { min: -1, max: 1, step2: 0.01 },
    )
    this.inputMap.add('pan mod', MOD_IN, this.panner.pan, 'pan')
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.panner
  }

  override onRemoved(): void {
    this.panner.dispose()
  }
}
