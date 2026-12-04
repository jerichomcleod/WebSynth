import { LGraphNode } from '@comfyorg/litegraph'

const DOT_RADIUS = 3
const DOT_COLOR = 'rgba(221, 225, 234, 0.4)'

type DrawSlotsCtx = Parameters<LGraphNode['drawSlots']>[0]
type DrawSlotsOptions = Parameters<LGraphNode['drawSlots']>[1]

/**
 * Litegraph only draws a widget-aligned input slot's own circle when it's
 * hovered, mid-drag, or already connected (litegraph.es.js's own
 * LGraphNode.drawSlots(), matching ComfyUI's "convert widget to input"
 * look) — so an unconnected mod input is otherwise fully invisible. On a
 * node with a dozen such inputs (every effect, oscillator, filter, voice
 * rack, ...) that reads as "these parameters have no inputs at all", even
 * though GraphCompiler will happily wire anything into them. This patches
 * every node to also draw one small, dim, always-visible dot per
 * unconnected widget-aligned input, so every modulatable parameter visibly
 * is one, not just on hover.
 */
export function installModInputVisibility(): void {
  const original = LGraphNode.prototype.drawSlots
  LGraphNode.prototype.drawSlots = function (this: LGraphNode, ctx: DrawSlotsCtx, options: DrawSlotsOptions) {
    original.call(this, ctx, options)
    if (!this.inputs) return
    for (const slot of this.inputs) {
      if (!slot.widget || slot.link != null || !slot.pos) continue
      ctx.save()
      ctx.globalAlpha = options.editorAlpha * 0.6
      ctx.fillStyle = DOT_COLOR
      ctx.beginPath()
      ctx.arc(slot.pos[0], slot.pos[1], DOT_RADIUS, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
}
