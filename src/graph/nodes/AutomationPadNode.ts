import { LGraphNode } from '@comfyorg/litegraph'
import type { ISerialisedNode } from '@comfyorg/litegraph/dist/types/serialisation'
import * as Tone from 'tone'
import { AutomationPad } from '../../ui/AutomationPad'
import type { AutomationPadState } from '../../ui/AutomationPad'
import type { AutomationTarget } from '../../automation/AutomationParams'
import { addDomWidget } from '../domWidget'
import { CV_OUT, InputMap, addPolledMod, type PolledMod } from '../modInput'

// xMin/xMax/yMin/yMax aren't included here — they're plain numeric widgets,
// already round-tripped generically by patchIO's save/load (widget.value +
// a post-load callback resync); only the pad's own non-widget state (the
// drawn path, playback settings) needs this bespoke hook.
type AutomationPadSaveData = AutomationPadState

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
  private readonly inputMap: InputMap
  private readonly polledMods: PolledMod[] = []
  private xMin = 0
  private xMax = 1
  private yMin = 0
  private yMax = 1

  constructor() {
    super('Automation Pad')
    this.xSignal = new Tone.Signal(0)
    this.ySignal = new Tone.Signal(0)
    this.addOutput('X', CV_OUT)
    this.addOutput('Y', CV_OUT)
    this.inputMap = new InputMap(this)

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

    const applyXMin = (v: number) => { this.xMin = v; this.pad.refresh() }
    const xMinMod = this.trackMod(addPolledMod(this.inputMap, 'x min mod', 'x min', 0, applyXMin))
    this.addWidget('number', 'x min', 0, (v: number) => {
      applyXMin(v)
      xMinMod.signal.value = v
    }, { step2: 0.01 })

    const applyXMax = (v: number) => { this.xMax = v; this.pad.refresh() }
    const xMaxMod = this.trackMod(addPolledMod(this.inputMap, 'x max mod', 'x max', 1, applyXMax))
    this.addWidget('number', 'x max', 1, (v: number) => {
      applyXMax(v)
      xMaxMod.signal.value = v
    }, { step2: 0.01 })

    const applyYMin = (v: number) => { this.yMin = v; this.pad.refresh() }
    const yMinMod = this.trackMod(addPolledMod(this.inputMap, 'y min mod', 'y min', 0, applyYMin))
    this.addWidget('number', 'y min', 0, (v: number) => {
      applyYMin(v)
      yMinMod.signal.value = v
    }, { step2: 0.01 })

    const applyYMax = (v: number) => { this.yMax = v; this.pad.refresh() }
    const yMaxMod = this.trackMod(addPolledMod(this.inputMap, 'y max mod', 'y max', 1, applyYMax))
    this.addWidget('number', 'y max', 1, (v: number) => {
      applyYMax(v)
      yMaxMod.signal.value = v
    }, { step2: 0.01 })

    this.pad.mount()
  }

  getAudioOutput(slot: number): Tone.ToneAudioNode {
    return slot === 0 ? this.xSignal : this.ySignal
  }

  getAudioInput(slot: number): Tone.InputNode {
    return this.inputMap.resolve(slot)
  }

  override onSerialize(info: ISerialisedNode): void {
    (info as ISerialisedNode & { automationPad?: AutomationPadSaveData }).automationPad = this.pad.getState()
  }

  override onConfigure(info: ISerialisedNode): void {
    const saved = (info as ISerialisedNode & { automationPad?: AutomationPadSaveData }).automationPad
    if (!saved) return
    this.pad.setState(saved)
  }

  override onRemoved(): void {
    this.xSignal.dispose()
    this.ySignal.dispose()
    for (const mod of this.polledMods) mod.dispose()
  }

  private trackMod(mod: PolledMod): PolledMod {
    this.polledMods.push(mod)
    return mod
  }
}
