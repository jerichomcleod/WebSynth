import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { addDomWidget } from '../domWidget'

const SIZE = 1024

/** Visual sink: draws the live waveform of whatever's patched in. */
export class OscilloscopeNode extends LGraphNode {
  static override title = 'Oscilloscope'

  private readonly analyser: Tone.Analyser
  private readonly canvas: HTMLCanvasElement
  private rafId: number | null = null

  constructor() {
    super('Oscilloscope')
    this.analyser = new Tone.Analyser('waveform', SIZE)
    this.addInput('audio', 'audio')

    this.canvas = document.createElement('canvas')
    this.canvas.width = 300
    this.canvas.height = 150
    this.canvas.style.cssText = 'width:100%;height:100%;background:#0c0f14;display:block;'
    addDomWidget(this, 'scope', this.canvas, { height: 150 })
    this.size = [320, 190]

    this.draw()
  }

  getAudioInput(): Tone.ToneAudioNode {
    return this.analyser
  }

  override onRemoved(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    this.analyser.dispose()
  }

  private draw = (): void => {
    const ctx = this.canvas.getContext('2d')
    if (ctx) {
      const values = this.analyser.getValue()
      const data = Array.isArray(values) ? values[0] : values
      const { width, height } = this.canvas
      ctx.fillStyle = '#0c0f14'
      ctx.fillRect(0, 0, width, height)
      ctx.strokeStyle = '#20b2a0'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i < data.length; i++) {
        const x = (i / (data.length - 1)) * width
        const y = (0.5 - data[i] * 0.5) * height
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    this.rafId = requestAnimationFrame(this.draw)
  }
}
