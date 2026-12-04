import type { CanvasPointerEvent, LGraphNode, Point } from '@comfyorg/litegraph'

export type ValueWidgetKind = 'knob' | 'slider'

export interface ValueWidgetHandle {
  getValue(): number
  setMinMax(min: number, max: number): void
}

const START_ANGLE = Math.PI * 0.6
const END_ANGLE = Math.PI * 2.4
const MARGIN = 4
const LABEL_H = 13

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function formatValue(v: number): string {
  return Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)
}

/**
 * A knob or slider, drawn and dragged by hand instead of relying on
 * litegraph's built-in KnobWidget/SliderWidget — those bake the live
 * numeric value directly onto the dial/track face, which reads as
 * cluttered at small node sizes. This keeps the dial/track face clean and
 * puts a small "name: value" caption underneath instead.
 *
 * The knob supports two drag gestures at once, chosen by where the gesture
 * starts (decided once per drag, not re-evaluated mid-drag): grabbing the
 * dial face itself rotates it like a real knob — the value tracks the
 * pointer's absolute angle from the dial's center. Grabbing anywhere else
 * in the widget's row nudges the value via vertical drag, like a fader.
 */
export function addValueWidget(
  node: LGraphNode,
  kind: ValueWidgetKind,
  name: string,
  initial: number,
  initialOptions: { min: number; max: number },
  onChange: (value: number) => void,
): ValueWidgetHandle {
  const height = kind === 'knob' ? 58 : 34
  let min = initialOptions.min
  let max = initialOptions.max
  let compassDrag = false

  function dialGeometry(widgetWidth: number): { cx: number; cy: number; r: number } {
    const dialD = Math.max(10, Math.min(widgetWidth - MARGIN * 2, height - LABEL_H))
    return { cx: widgetWidth / 2, cy: dialD / 2 + 2, r: dialD / 2 - 3 }
  }

  // `widget.value` (not a separate closure variable) is the single source of
  // truth: litegraph's own serialize()/configure() read and write that
  // property directly, with no callback involved, so draw()/mouse() below
  // read and write it too (via this outer `widget` binding, not `this` —
  // litegraph's draw() dispatch can invoke this through a wrapper whose
  // `this` is a copy, but it always closes over this same object).
  const widget = {
    name,
    type: 'custom' as const,
    value: initial,
    options: {},
    y: 0,
    computedHeight: height,
    computeSize: (w?: number): [number, number] => [w ?? 0, height],

    draw(ctx: CanvasRenderingContext2D, _drawNode: LGraphNode, widgetWidth: number, y: number): void {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.font = '10px sans-serif'
      const value = widget.value
      const t = max > min ? clamp((value - min) / (max - min), 0, 1) : 0

      if (kind === 'knob') {
        const { cx, cy: localCy, r } = dialGeometry(widgetWidth)
        const cy = y + localCy

        ctx.lineWidth = 4
        ctx.strokeStyle = '#3a3f4b'
        ctx.beginPath()
        ctx.arc(cx, cy, r, START_ANGLE, END_ANGLE)
        ctx.stroke()

        const valueAngle = START_ANGLE + (END_ANGLE - START_ANGLE) * t
        ctx.strokeStyle = '#20b2a0'
        ctx.beginPath()
        ctx.arc(cx, cy, r, START_ANGLE, valueAngle)
        ctx.stroke()

        ctx.lineWidth = 2
        ctx.strokeStyle = '#dde1ea'
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(valueAngle) * (r - 2), cy + Math.sin(valueAngle) * (r - 2))
        ctx.stroke()

        ctx.fillStyle = '#9aa0ab'
        ctx.fillText(`${name}: ${formatValue(value)}`, cx, y + r * 2 + LABEL_H + 2)
      } else {
        const barH = Math.max(8, height - LABEL_H - 2)
        ctx.fillStyle = '#20222b'
        ctx.fillRect(MARGIN, y, widgetWidth - MARGIN * 2, barH)
        ctx.fillStyle = '#20b2a0'
        ctx.fillRect(MARGIN, y, t * (widgetWidth - MARGIN * 2), barH)
        ctx.strokeStyle = '#3a3f4b'
        ctx.strokeRect(MARGIN, y, widgetWidth - MARGIN * 2, barH)
        ctx.fillStyle = '#9aa0ab'
        ctx.fillText(`${name}: ${formatValue(value)}`, widgetWidth / 2, y + barH + LABEL_H - 2)
      }
      ctx.restore()
    },

    mouse(e: CanvasPointerEvent, pointerOffset: Point, mouseNode: LGraphNode): boolean {
      const x = pointerOffset[0]
      const localY = pointerOffset[1] - (this.y ?? 0)
      const widgetWidth = mouseNode.size[0]

      if (kind === 'slider') {
        const t = clamp((x - MARGIN) / (widgetWidth - MARGIN * 2), 0, 1)
        widget.value = min + t * (max - min)
        onChange(widget.value)
        return true
      }

      const { cx, cy, r } = dialGeometry(widgetWidth)
      if (e.type === 'pointerdown') {
        compassDrag = Math.hypot(x - cx, localY - cy) <= r + 6
      }

      if (compassDrag) {
        // atan2 returns an angle in (-pi, pi], but the dial's travel spans
        // [START_ANGLE, END_ANGLE] (START_ANGLE..2pi, then wrapping to
        // END_ANGLE - 2pi) with a small dead zone at the bottom where the
        // dial doesn't go. Snap anything landing in that dead zone to
        // whichever end is nearer, rather than picking a wrap threshold
        // that sits exactly on one of the boundary angles themselves (where
        // floating-point noise from the cos/sin round trip could tip a
        // click placed exactly on an endpoint to the wrong side).
        let angle = Math.atan2(localY - cy, x - cx)
        const wrappedEnd = END_ANGLE - Math.PI * 2
        if (angle >= START_ANGLE) {
          // already on the upper arc segment
        } else if (angle <= wrappedEnd) {
          angle += Math.PI * 2
        } else {
          angle = angle - wrappedEnd < START_ANGLE - angle ? END_ANGLE : START_ANGLE
        }
        angle = clamp(angle, START_ANGLE, END_ANGLE)
        const t = (angle - START_ANGLE) / (END_ANGLE - START_ANGLE)
        widget.value = min + t * (max - min)
      } else {
        const delta = -(e.movementY ?? 0)
        widget.value = clamp(widget.value + (delta / 100) * (max - min), min, max)
      }
      onChange(widget.value)
      return true
    },
  }

  node.addCustomWidget(widget)

  return {
    getValue: () => widget.value,
    setMinMax(newMin: number, newMax: number): void {
      min = newMin
      max = newMax
    },
  }
}
