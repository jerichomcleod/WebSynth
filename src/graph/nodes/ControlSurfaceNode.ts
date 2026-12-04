import { LGraphNode } from '@comfyorg/litegraph'
import type { ISerialisedNode } from '@comfyorg/litegraph/dist/types/serialisation'
import * as Tone from 'tone'
import { CV_OUT } from '../modInput'
import { addValueWidget, type ValueWidgetHandle, type ValueWidgetKind } from '../ValueWidget'

const MAX_CONTROLS = 8

interface Control {
  signal: Tone.Signal<'number'>
  min: number
  max: number
  handle: ValueWidgetHandle
}

interface ControlSurfaceSaveData {
  kind: ValueWidgetKind
  controls: { value: number; min: number; max: number }[]
}

/**
 * A rack of independently-wireable knobs or sliders — for building a small
 * control surface (a mixing-console front panel, a macro-control bank) in
 * one node instead of placing a separate Knob/Slider node per control.
 */
export class ControlSurfaceNode extends LGraphNode {
  static override title = 'Control Surface'

  private readonly controls: Control[] = []
  private kind: ValueWidgetKind = 'knob'
  private count = 2

  constructor() {
    super('Control Surface')
    this.addWidget(
      'combo',
      'style',
      this.kind,
      (v: string) => {
        this.kind = v as ValueWidgetKind
        this.rebuild()
      },
      { values: ['knob', 'slider'] },
    )
    this.addWidget(
      'number',
      'count',
      this.count,
      (v: number) => {
        this.count = Math.max(1, Math.min(MAX_CONTROLS, Math.round(v)))
        this.rebuild()
      },
      { min: 1, max: MAX_CONTROLS, step2: 1 },
    )
    this.rebuild()
  }

  getAudioOutput(slot: number): Tone.ToneAudioNode {
    return this.controls[slot].signal
  }

  override onRemoved(): void {
    for (const control of this.controls) control.signal.dispose()
  }

  override onSerialize(info: ISerialisedNode): void {
    const saved: ControlSurfaceSaveData = {
      kind: this.kind,
      controls: this.controls.map(c => ({ value: c.signal.value, min: c.min, max: c.max })),
    }
    ;(info as ISerialisedNode & { controlSurface?: ControlSurfaceSaveData }).controlSurface = saved
  }

  /**
   * A fresh node (constructed with defaults) is configured after the fact —
   * its widget count won't generally match a saved `count`, so this can't
   * rely on the generic positional widgets_values restoration at all.
   * Instead: resize the controls array to match the saved data, push each
   * saved value/min/max into the real Signals first, *then* rebuild the
   * widgets — so each new value widget picks up the already-correct value
   * as its initial display value instead of the stale constructor default.
   */
  override onConfigure(info: ISerialisedNode): void {
    const saved = (info as ISerialisedNode & { controlSurface?: ControlSurfaceSaveData }).controlSurface
    if (!saved) return
    this.kind = saved.kind
    this.count = saved.controls.length
    this.syncControlCount()
    saved.controls.forEach((c, i) => {
      const control = this.controls[i]
      control.min = c.min
      control.max = c.max
      control.signal.value = c.value
    })
    this.rebuildWidgets()

    const styleWidget = this.widgets?.find(w => w.name === 'style')
    if (styleWidget) styleWidget.value = this.kind
    const countWidget = this.widgets?.find(w => w.name === 'count')
    if (countWidget) countWidget.value = this.count
  }

  private rebuild(): void {
    this.syncControlCount()
    this.rebuildWidgets()
  }

  /**
   * Grows/shrinks the output sockets and the controls array to match
   * `count` — as two independent loops, not one interleaved pass. During a
   * patch load, litegraph's generic configure() machinery already
   * overwrites `this.outputs` wholesale from the saved data *before*
   * `onConfigure` (and so this) runs, leaving it already at the saved
   * length while `this.controls` is still at its construction-time
   * default — one interleaved loop driven off `this.controls.length` would
   * then grow `this.outputs` a second time, past the correct count.
   */
  private syncControlCount(): void {
    while (this.outputs.length > this.count) this.removeOutput(this.outputs.length - 1)
    while (this.outputs.length < this.count) this.addOutput(`out ${this.outputs.length + 1}`, CV_OUT)

    while (this.controls.length > this.count) this.controls.pop()!.signal.dispose()
    while (this.controls.length < this.count) {
      this.controls.push({ signal: new Tone.Signal(0.5), min: 0, max: 1, handle: undefined! })
    }
  }

  /**
   * Rebuilds every per-control widget (value/min/max) from scratch, in
   * order, reading each control's *current* signal/min/max as the new
   * widget's initial value — simplest way to keep widget ordering correct
   * after a style/count change. The Signals themselves (and so any existing
   * wires into/out of this node) are untouched by this.
   */
  private rebuildWidgets(): void {
    for (let i = 0; i < MAX_CONTROLS; i++) {
      this.removeWidgetByName(`value ${i + 1}`)
      this.removeWidgetByName(`min ${i + 1}`)
      this.removeWidgetByName(`max ${i + 1}`)
    }

    this.controls.forEach((control, i) => {
      control.handle = addValueWidget(
        this,
        this.kind,
        `value ${i + 1}`,
        control.signal.value,
        { min: control.min, max: control.max },
        (v: number) => {
          control.signal.value = v
        },
      )
      this.addWidget(
        'number',
        `min ${i + 1}`,
        control.min,
        (v: number) => {
          control.min = v
          control.handle.setMinMax(control.min, control.max)
        },
        { step2: 0.01 },
      )
      this.addWidget(
        'number',
        `max ${i + 1}`,
        control.max,
        (v: number) => {
          control.max = v
          control.handle.setMinMax(control.min, control.max)
        },
        { step2: 0.01 },
      )
    })
  }
}
