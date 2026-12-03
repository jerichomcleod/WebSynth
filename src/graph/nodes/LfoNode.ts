import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

const WAVEFORMS = ['sine', 'square', 'sawtooth', 'triangle']

/**
 * A continuously-running modulation source — its output is a signal
 * oscillating between min and max, patchable into any parameter's
 * modulation input (or even a plain audio input) just like any other node.
 */
export class LfoNode extends LGraphNode {
  static override title = 'LFO'

  private readonly lfo: Tone.LFO

  constructor() {
    super('LFO')
    this.lfo = new Tone.LFO(2, 0, 1).start()
    this.addOutput('audio', 'audio')
    this.addWidget(
      'number',
      'rate',
      2,
      (value: number) => {
        this.lfo.frequency.value = Math.max(0.01, value)
      },
      { min: 0.01, max: 20, step2: 0.01 },
    )
    this.addWidget(
      'number',
      'min',
      0,
      (value: number) => {
        this.lfo.min = value
      },
      { min: -20000, max: 20000, step2: 1 },
    )
    this.addWidget(
      'number',
      'max',
      1,
      (value: number) => {
        this.lfo.max = value
      },
      { min: -20000, max: 20000, step2: 1 },
    )
    this.addWidget(
      'combo',
      'shape',
      'sine',
      (value: string) => {
        this.lfo.type = value as Tone.ToneOscillatorType
      },
      { values: WAVEFORMS },
    )
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.lfo
  }

  override onRemoved(): void {
    this.lfo.dispose()
  }
}
