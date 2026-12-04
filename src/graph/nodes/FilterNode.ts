import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { InputMap, MOD_IN, addPolledMod, nearestOption, type PolledMod } from '../modInput'

const VIZ_HEIGHT = 50
const PAD = 8
const MIN_FREQ = 20
const MAX_FREQ = 20000
const DB_MIN = -36
const DB_MAX = 12
const ROLLOFF_VALUES: Tone.FilterRollOff[] = [-12, -24, -48, -96]

abstract class BaseFilterNode extends LGraphNode {
  private readonly filter: Tone.Filter
  private readonly filterType: BiquadFilterType
  private readonly inputMap: InputMap
  private readonly rolloffMod: PolledMod

  constructor(title: string, type: BiquadFilterType, defaultFreq: number) {
    super(title)
    this.filterType = type
    this.filter = new Tone.Filter(defaultFreq, type)
    this.inputMap = new InputMap(this)
    this.inputMap.add('audio', 'audio', this.filter)
    this.inputMap.add('freq mod', MOD_IN, this.filter.frequency, 'freq')
    this.inputMap.add('Q mod', MOD_IN, this.filter.Q, 'Q')
    this.addOutput('audio', 'audio')
    this.addWidget(
      'number',
      'freq',
      defaultFreq,
      (value: number) => {
        this.filter.frequency.value = Math.max(20, Math.min(20000, value))
      },
      { min: 20, max: 20000, step2: 1 },
    )
    this.addWidget(
      'number',
      'Q',
      1,
      (value: number) => {
        this.filter.Q.value = Math.max(0.1, Math.min(30, value))
      },
      { min: 0.1, max: 30, step2: 0.1 },
    )
    const applyRolloff = (v: number) => { this.filter.rolloff = nearestOption(v, ROLLOFF_VALUES) as Tone.FilterRollOff }
    this.rolloffMod = addPolledMod(this.inputMap, 'rolloff mod', 'rolloff', -12, applyRolloff)
    this.addWidget(
      'combo',
      'rolloff',
      -12,
      (value: number) => {
        this.filter.rolloff = value as Tone.FilterRollOff
        this.rolloffMod.signal.value = value
      },
      { values: ROLLOFF_VALUES },
    )

    this.size = [this.size[0], this.size[1] + VIZ_HEIGHT]
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.filter
  }

  override onRemoved(): void {
    this.filter.dispose()
    this.rolloffMod.dispose()
  }

  /** Illustrative response, not FFT-measured: flat passband, a resonance bump near cutoff scaled by Q, then a straight rolloff-dB/octave slope into the stopband. */
  private responseDb(freq: number): number {
    const cutoff = this.filter.frequency.value as number
    const q = this.filter.Q.value as number
    const rolloff = Math.abs(this.filter.rolloff as number)
    const octavesFromCutoff = Math.log2(freq / cutoff)
    const inStopband = this.filterType === 'lowpass' ? octavesFromCutoff > 0 : octavesFromCutoff < 0
    const slope = inStopband ? -rolloff * Math.abs(octavesFromCutoff) : 0
    const bumpDb = Math.min(18, Math.max(0, 20 * Math.log10(Math.max(q, 0.0001))))
    const bump = bumpDb * Math.exp(-Math.pow(octavesFromCutoff / 0.35, 2))
    return slope + bump
  }

  override onDrawForeground(ctx: CanvasRenderingContext2D): void {
    if (this.flags.collapsed) return
    const top = this.size[1] - VIZ_HEIGHT
    const width = this.size[0] - 2 * PAD
    const height = VIZ_HEIGHT - PAD
    if (width <= 0 || height <= 0) return

    ctx.fillStyle = '#0c0f14'
    ctx.fillRect(PAD, top, width, height)

    const logMin = Math.log2(MIN_FREQ)
    const logMax = Math.log2(MAX_FREQ)
    ctx.strokeStyle = '#20b2a0'
    ctx.lineWidth = 2
    ctx.beginPath()
    const steps = 64
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const freq = Math.pow(2, logMin + t * (logMax - logMin))
      const db = Math.max(DB_MIN, Math.min(DB_MAX, this.responseDb(freq)))
      const x = PAD + t * width
      const y = top + height * (DB_MAX - db) / (DB_MAX - DB_MIN)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

export class LpfNode extends BaseFilterNode {
  static override title = 'Low-Pass Filter'
  constructor() {
    super('Low-Pass Filter', 'lowpass', 2000)
  }
}

export class HpfNode extends BaseFilterNode {
  static override title = 'High-Pass Filter'
  constructor() {
    super('High-Pass Filter', 'highpass', 80)
  }
}
