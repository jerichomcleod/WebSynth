import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

/** The only part of litegraph's widget union this file actually touches. */
interface RangedWidget {
  options: { min?: number; max?: number }
}

/**
 * A directly-settable value, backed by a Tone.Signal so it can patch into
 * any parameter's modulation input exactly like an LFO can — the only
 * difference from a modulation source is that this one doesn't move on its
 * own. Editable min/max/current, per the spec; the value widget's own
 * range is kept in sync when min/max change.
 */
abstract class BaseValueNode extends LGraphNode {
  private readonly signal: Tone.Signal<'number'>
  private readonly valueWidget: RangedWidget

  constructor(title: string, widgetType: 'slider' | 'knob') {
    super(title)
    this.signal = new Tone.Signal(0.5)
    this.addOutput('audio', 'audio')

    this.valueWidget = this.addWidget(
      widgetType,
      'value',
      0.5,
      (v: number) => {
        this.signal.value = v
      },
      { min: 0, max: 1, step2: 0.01 },
    )
    this.addWidget(
      'number',
      'min',
      0,
      (v: number) => {
        this.valueWidget.options = { ...this.valueWidget.options, min: v }
      },
      { step2: 0.01 },
    )
    this.addWidget(
      'number',
      'max',
      1,
      (v: number) => {
        this.valueWidget.options = { ...this.valueWidget.options, max: v }
      },
      { step2: 0.01 },
    )
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.signal
  }

  override onRemoved(): void {
    this.signal.dispose()
  }
}

export class SliderNode extends BaseValueNode {
  static override title = 'Slider'
  constructor() {
    super('Slider', 'slider')
  }
}

export class KnobNode extends BaseValueNode {
  static override title = 'Knob'
  constructor() {
    super('Knob', 'knob')
  }
}
