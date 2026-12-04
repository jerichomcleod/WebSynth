import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { InputMap, MOD_IN } from '../modInput'
import { sampleWaveform } from '../waveShapes'

const WAVEFORMS = ['sine', 'square', 'sawtooth', 'triangle']
const VIZ_HEIGHT = 46
const PAD = 8

/**
 * Always running once placed, like a real modular oscillator — whether it's
 * heard depends entirely on what's patched downstream, not on a gate here.
 */
export class OscillatorNode extends LGraphNode {
  static override title = 'Oscillator'

  private readonly osc: Tone.Oscillator
  private readonly inputMap: InputMap

  constructor() {
    super('Oscillator')
    this.osc = new Tone.Oscillator(440, 'sine').start()
    this.inputMap = new InputMap(this)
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
    this.addWidget(
      'number',
      'detune',
      0,
      (value: number) => {
        this.osc.detune.value = Math.max(-1200, Math.min(1200, value))
      },
      { min: -1200, max: 1200, step2: 1 },
    )
    this.addWidget(
      'number',
      'phase',
      0,
      (value: number) => {
        this.osc.phase = Math.max(0, Math.min(360, value))
      },
      { min: 0, max: 360, step2: 1 },
    )
    this.addWidget(
      'number',
      'volume',
      0,
      (value: number) => {
        this.osc.volume.value = Math.max(-60, Math.min(6, value))
      },
      { min: -60, max: 6, step2: 0.1 },
    )

    this.inputMap.add('freq mod', MOD_IN, this.osc.frequency, 'freq')
    this.inputMap.add('vol mod', MOD_IN, this.osc.volume, 'volume')
    this.inputMap.add('detune mod', MOD_IN, this.osc.detune, 'detune')

    this.size = [this.size[0], this.size[1] + VIZ_HEIGHT]
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.osc
  }

  override onRemoved(): void {
    this.osc.dispose()
  }

  override onDrawForeground(ctx: CanvasRenderingContext2D): void {
    if (this.flags.collapsed) return
    const top = this.size[1] - VIZ_HEIGHT
    const width = this.size[0] - 2 * PAD
    const height = VIZ_HEIGHT - PAD
    if (width <= 0 || height <= 0) return

    ctx.fillStyle = '#0c0f14'
    ctx.fillRect(PAD, top, width, height)

    const mid = top + height / 2
    ctx.strokeStyle = '#20b2a0'
    ctx.lineWidth = 2
    ctx.beginPath()
    const steps = 64
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = PAD + t * width
      const y = mid - sampleWaveform(this.osc.type, t) * (height / 2)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}
