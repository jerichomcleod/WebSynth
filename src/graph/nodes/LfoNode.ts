import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { InputMap, MOD_IN, CV_OUT, addPolledMod, indexToOption, optionToIndex, type PolledMod } from '../modInput'
import { sampleWaveform } from '../waveShapes'

const WAVEFORMS = ['sine', 'square', 'sawtooth', 'triangle']
const VIZ_HEIGHT = 46
const PAD = 8

/**
 * A continuously-running modulation source — its output is a signal
 * oscillating between min and max, patchable into any parameter's
 * modulation input (or even a plain audio input) just like any other node.
 * Its own rate and amount are themselves modulation inputs, so one LFO can
 * drive another's rate for a "string of LFOs" chain.
 */
export class LfoNode extends LGraphNode {
  static override title = 'LFO'

  private readonly lfo: Tone.LFO
  private readonly inputMap: InputMap
  private readonly polledMods: PolledMod[] = []

  constructor() {
    super('LFO')
    this.lfo = new Tone.LFO(2, 0, 1).start()
    this.inputMap = new InputMap(this)
    this.inputMap.add('rate mod', MOD_IN, this.lfo.frequency, 'rate')
    this.inputMap.add('amount mod', MOD_IN, this.lfo.amplitude, 'amount')
    this.addOutput('value', CV_OUT)
    this.addWidget(
      'number',
      'rate',
      2,
      (value: number) => {
        this.lfo.frequency.value = Math.max(0.01, value)
      },
      { min: 0.01, max: 20, step2: 0.01 },
    )
    const applyMin = (v: number) => { this.lfo.min = v }
    const minMod = this.trackMod(addPolledMod(this.inputMap, 'min mod', 'min', 0, applyMin))
    this.addWidget(
      'number',
      'min',
      0,
      (value: number) => {
        applyMin(value)
        minMod.signal.value = value
      },
      { min: -20000, max: 20000, step2: 1 },
    )
    const applyMax = (v: number) => { this.lfo.max = v }
    const maxMod = this.trackMod(addPolledMod(this.inputMap, 'max mod', 'max', 1, applyMax))
    this.addWidget(
      'number',
      'max',
      1,
      (value: number) => {
        applyMax(value)
        maxMod.signal.value = value
      },
      { min: -20000, max: 20000, step2: 1 },
    )
    const applyShape = (v: number) => { this.lfo.type = indexToOption(v, WAVEFORMS) as Tone.ToneOscillatorType }
    const shapeMod = this.trackMod(addPolledMod(this.inputMap, 'shape mod', 'shape', optionToIndex('sine', WAVEFORMS), applyShape))
    this.addWidget(
      'combo',
      'shape',
      'sine',
      (value: string) => {
        this.lfo.type = value as Tone.ToneOscillatorType
        shapeMod.signal.value = optionToIndex(value, WAVEFORMS)
      },
      { values: WAVEFORMS },
    )
    this.addWidget(
      'number',
      'amount',
      1,
      (value: number) => {
        this.lfo.amplitude.value = Math.max(0, Math.min(1, value))
      },
      { min: 0, max: 1, step2: 0.01 },
    )
    const applyPhase = (v: number) => { this.lfo.phase = Math.max(0, Math.min(360, v)) }
    const phaseMod = this.trackMod(addPolledMod(this.inputMap, 'phase mod', 'phase', 0, applyPhase))
    this.addWidget(
      'number',
      'phase',
      0,
      (value: number) => {
        applyPhase(value)
        phaseMod.signal.value = value
      },
      { min: 0, max: 360, step2: 1 },
    )

    this.size = [this.size[0], this.size[1] + VIZ_HEIGHT]
  }

  private trackMod(mod: PolledMod): PolledMod {
    this.polledMods.push(mod)
    return mod
  }

  getAudioInput(slot = 0): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.lfo
  }

  override onRemoved(): void {
    this.lfo.dispose()
    for (const mod of this.polledMods) mod.dispose()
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
      const y = mid - sampleWaveform(this.lfo.type, t) * (height / 2)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}
