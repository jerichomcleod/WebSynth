import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

const WAVEFORMS = ['sine', 'square', 'sawtooth', 'triangle']

/**
 * Always running once placed, like a real modular oscillator — whether it's
 * heard depends entirely on what's patched downstream, not on a gate here.
 */
export class OscillatorNode extends LGraphNode {
  static override title = 'Oscillator'

  private readonly osc: Tone.Oscillator

  constructor() {
    super('Oscillator')
    this.osc = new Tone.Oscillator(440, 'sine').start()
    this.addInput('freq mod', 'audio')
    this.addInput('vol mod', 'audio')
    this.addOutput('audio', 'audio')
    this.addWidget(
      'number',
      'freq',
      440,
      (value: number) => {
        this.osc.frequency.value = Math.max(1, value)
      },
      { min: 1, max: 20000, step2: 1 },
    )
    this.addWidget(
      'combo',
      'type',
      'sine',
      (value: string) => {
        this.osc.type = value as Tone.ToneOscillatorType
      },
      { values: WAVEFORMS },
    )
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return slot === 0 ? this.osc.frequency : this.osc.volume
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.osc
  }

  override onRemoved(): void {
    this.osc.dispose()
  }
}
