import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { CV_OUT } from '../modInput'
import { addValueWidget, type ValueWidgetHandle } from '../ValueWidget'

/**
 * A directly-settable value, backed by a Tone.Signal so it can patch into
 * any parameter's modulation input exactly like an LFO can — the only
 * difference from a modulation source is that this one doesn't move on its
 * own. Editable min/max/current, per the spec; the value widget's own
 * range is kept in sync when min/max change.
 */
abstract class BaseValueNode extends LGraphNode {
  private readonly signal: Tone.Signal<'number'>
  private readonly valueWidget: ValueWidgetHandle
  private min = 0
  private max = 1

  constructor(title: string, widgetKind: 'slider' | 'knob') {
    super(title)
    this.signal = new Tone.Signal(0.5)
    this.addOutput('value', CV_OUT)

    this.valueWidget = addValueWidget(this, widgetKind, 'value', 0.5, { min: this.min, max: this.max }, (v: number) => {
      this.signal.value = v
    })
    this.addWidget(
      'number',
      'min',
      0,
      (v: number) => {
        this.min = v
        this.valueWidget.setMinMax(this.min, this.max)
      },
      { step2: 0.01 },
    )
    this.addWidget(
      'number',
      'max',
      1,
      (v: number) => {
        this.max = v
        this.valueWidget.setMinMax(this.min, this.max)
      },
      { step2: 0.01 },
    )
  }

  getAudioOutput(): Tone.ToneAudioNode {
    return this.signal
  }

  /**
   * The value widget restores its own `.value` generically (litegraph's
   * configure() writes it directly), but ValueWidget uses `.mouse()`, not
   * `.callback` — so the generic post-load resync that pushes other
   * widgets' restored values into their real Tone objects skips it. This
   * pushes the now-correctly-restored widget value into the real Signal.
   */
  override onConfigure(): void {
    this.signal.value = this.valueWidget.getValue()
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
