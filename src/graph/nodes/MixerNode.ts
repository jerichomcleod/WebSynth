import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { MOD_IN } from '../modInput'

const CHANNEL_COUNT = 4

/**
 * N independent-level inputs summed into one output, like a mixing console.
 * Accepts audio or CV on every channel (Web Audio sums either the same way),
 * so this also doubles as the way to combine several modulators — e.g. two
 * LFOs — into one signal before patching that into a single mod input.
 */
export class MixerNode extends LGraphNode {
  static override title = 'Mixer'

  private readonly channels: Tone.Gain[] = []
  private readonly out: Tone.Gain

  constructor() {
    super('Mixer')
    this.out = new Tone.Gain(1)
    for (let i = 0; i < CHANNEL_COUNT; i++) {
      const channel = new Tone.Gain(0.8)
      channel.connect(this.out)
      this.channels.push(channel)
      this.addInput(`in ${i + 1}`, MOD_IN)
      this.addWidget(
        'number',
        `level ${i + 1}`,
        0.8,
        (value: number) => {
          channel.gain.value = Math.max(0, Math.min(1, value))
        },
        { min: 0, max: 1, step2: 0.01 },
      )
    }
    this.addOutput('audio', 'audio')
    for (let i = 0; i < CHANNEL_COUNT; i++) {
      this.addInput(`level ${i + 1} mod`, MOD_IN, { widget: { name: `level ${i + 1}` } })
    }
  }

  getAudioInput(slot = 0): Tone.InputNode {
    if (slot >= CHANNEL_COUNT) return this.channels[slot - CHANNEL_COUNT].gain
    return this.channels[slot]
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.out
  }

  override onRemoved(): void {
    for (const channel of this.channels) channel.dispose()
    this.out.dispose()
  }
}
