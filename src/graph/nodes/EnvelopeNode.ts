import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

/**
 * Shapes whatever audio is patched into it by its ADSR envelope. Triggered
 * manually here via widgets until Phase 5 wires a real gate socket from the
 * Piano Roll/Voice Rack.
 */
export class EnvelopeNode extends LGraphNode {
  static override title = 'Envelope'

  private readonly env: Tone.AmplitudeEnvelope

  constructor() {
    super('Envelope')
    this.env = new Tone.AmplitudeEnvelope(0.01, 0.1, 0.5, 1)
    this.addInput('audio', 'audio')
    this.addOutput('audio', 'audio')

    this.addWidget('number', 'attack', 0.01, (v: number) => {
      this.env.attack = Math.max(0, Math.min(5, v))
    }, { min: 0, max: 5, step2: 0.01 })
    this.addWidget('number', 'decay', 0.1, (v: number) => {
      this.env.decay = Math.max(0, Math.min(5, v))
    }, { min: 0, max: 5, step2: 0.01 })
    this.addWidget('number', 'sustain', 0.5, (v: number) => {
      this.env.sustain = Math.max(0, Math.min(1, v))
    }, { min: 0, max: 1, step2: 0.01 })
    this.addWidget('number', 'release', 1, (v: number) => {
      this.env.release = Math.max(0, Math.min(10, v))
    }, { min: 0, max: 10, step2: 0.01 })
    this.addWidget('button', 'trigger attack', undefined, () => this.env.triggerAttack())
    this.addWidget('button', 'trigger release', undefined, () => this.env.triggerRelease())
  }

  getAudioInput(): Tone.ToneAudioNode {
    return this.env
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.env
  }

  override onRemoved(): void {
    this.env.dispose()
  }
}
