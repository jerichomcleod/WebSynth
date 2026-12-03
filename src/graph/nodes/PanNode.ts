import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

export class PanNode extends LGraphNode {
  static override title = 'Pan'

  private readonly panner: Tone.Panner

  constructor() {
    super('Pan')
    this.panner = new Tone.Panner(0)
    this.addInput('audio', 'audio')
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
  }

  getAudioInput(): Tone.ToneAudioNode {
    return this.panner
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.panner
  }

  override onRemoved(): void {
    this.panner.dispose()
  }
}
