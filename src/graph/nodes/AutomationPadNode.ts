import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { AutomationPad } from '../../ui/AutomationPad'
import type { AutomationTarget } from '../../automation/AutomationParams'
import { addDomWidget } from '../domWidget'

/**
 * The existing XY-pad/spline automation system (draw a path, sweep a
 * playhead along it) as a node with two generic wireable outputs, instead
 * of the old fixed dropdown of hardcoded targets. AutomationPad itself is
 * reused unchanged — it already takes its targets as a constructor param,
 * so passing it two plain 0-1 "X"/"Y" placeholders turns its own param
 * dropdowns into a no-op, and this node does the real min/max scaling
 * (same pattern as the Slider/Knob nodes) before pushing into Tone.Signals.
 */
export class AutomationPadNode extends LGraphNode {
  static override title = 'Automation Pad'

  private readonly xSignal: Tone.Signal<'number'>
  private readonly ySignal: Tone.Signal<'number'>
  private readonly pad: AutomationPad
  private xMin = 0
  private xMax = 1
  private yMin = 0
  private yMax = 1

  constructor() {
    super('Automation Pad')
    this.xSignal = new Tone.Signal(0)
    this.ySignal = new Tone.Signal(0)
    this.addOutput('X', 'audio')
    this.addOutput('Y', 'audio')

    const xTarget: AutomationTarget = { id: 'x', label: 'X', min: 0, max: 1, format: v => v.toFixed(2) }
    const yTarget: AutomationTarget = { id: 'y', label: 'Y', min: 0, max: 1, format: v => v.toFixed(2) }

    const container = document.createElement('div')
    container.style.cssText = 'width:100%;height:100%;background:#1b1f28;color:#dde1ea;font-family:inherit;font-size:11px;'
    this.pad = new AutomationPad(container, [xTarget, yTarget])
    this.pad.setOnValuesChange((_xId, xVal, _yId, yVal) => {
      this.xSignal.value = this.xMin + xVal * (this.xMax - this.xMin)
      this.ySignal.value = this.yMin + yVal * (this.yMax - this.yMin)
    })

    addDomWidget(this, 'pad', container, { height: 300 })
    this.size = [360, 400]

    this.addWidget('number', 'x min', 0, (v: number) => { this.xMin = v; this.pad.refresh() }, { step2: 0.01 })
    this.addWidget('number', 'x max', 1, (v: number) => { this.xMax = v; this.pad.refresh() }, { step2: 0.01 })
    this.addWidget('number', 'y min', 0, (v: number) => { this.yMin = v; this.pad.refresh() }, { step2: 0.01 })
    this.addWidget('number', 'y max', 1, (v: number) => { this.yMax = v; this.pad.refresh() }, { step2: 0.01 })

    this.pad.mount()
  }

  getAudioOutput(slot: number): Tone.ToneAudioNode {
    return slot === 0 ? this.xSignal : this.ySignal
  }

  override onRemoved(): void {
    this.xSignal.dispose()
    this.ySignal.dispose()
  }
}
