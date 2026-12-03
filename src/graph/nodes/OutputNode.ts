import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

/** Sink: routes whatever's patched in to the speakers, through a limiter. */
export class OutputNode extends LGraphNode {
  static override title = 'Output'

  private readonly limiter: Tone.Limiter

  constructor() {
    super('Output')
    this.limiter = new Tone.Limiter(-3).toDestination()
    this.addInput('audio', 'audio')
  }

  getAudioInput(): Tone.ToneAudioNode {
    return this.limiter
  }

  override onRemoved(): void {
    this.limiter.dispose()
  }
}
