import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

const NOISE_TYPES = ['white', 'pink', 'brown']

export class NoiseNode extends LGraphNode {
  static override title = 'Noise'

  private readonly noise: Tone.Noise

  constructor() {
    super('Noise')
    this.noise = new Tone.Noise('white').start()
    this.addOutput('audio', 'audio')
    this.addWidget(
      'combo',
      'type',
      'white',
      (value: string) => {
        this.noise.type = value as Tone.NoiseType
      },
      { values: NOISE_TYPES },
    )
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.noise
  }

  override onRemoved(): void {
    this.noise.dispose()
  }
}
