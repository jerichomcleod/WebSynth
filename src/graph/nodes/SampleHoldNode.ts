import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { MOD_IN, CV_OUT } from '../modInput'

/**
 * Classic modular sample & hold: at a fixed rate, reads whatever is
 * connected to its input and holds that value until the next tick.
 *
 * Reads the upstream node's own Tone.Signal `.value` directly (via
 * litegraph's own graph, not a real Web Audio connection) rather than
 * genuinely sampling an arbitrary incoming audio waveform — reading a
 * modulated AudioParam's instantaneous value isn't something the Web Audio
 * API exposes to JS at all. This works correctly for the common case (an
 * LFO, Slider, or Automation Pad feeding it) and falls back to a random
 * value when nothing meaningful is connected, rather than overclaiming
 * "samples any audio signal."
 */
export class SampleHoldNode extends LGraphNode {
  static override title = 'Sample & Hold'

  private readonly output: Tone.Signal<'number'>
  private readonly loop: Tone.Loop

  constructor() {
    super('Sample & Hold')
    this.output = new Tone.Signal(0)
    this.addInput('in', MOD_IN)
    this.addOutput('value', CV_OUT)

    this.loop = new Tone.Loop(() => this.sample(), 0.25).start(0)
    this.addWidget('number', 'rate', 4, (v: number) => {
      this.loop.interval = 1 / Math.max(0.1, Math.min(50, v))
    }, { min: 0.1, max: 50, step2: 0.1 })
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.output
  }

  override onRemoved(): void {
    this.loop.dispose()
    this.output.dispose()
  }

  private sample(): void {
    const upstream = this.getInputNode(0) as unknown as { getAudioOutput?(): { value: unknown } } | null
    const raw = upstream?.getAudioOutput?.()?.value
    this.output.value = typeof raw === 'number' ? raw : Math.random() * 2 - 1
  }
}
