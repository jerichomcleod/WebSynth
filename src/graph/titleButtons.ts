import { LGraphNode, LiteGraph } from '@comfyorg/litegraph'

/**
 * Splits litegraph's single default collapse dot (the full
 * NODE_TITLE_HEIGHT x NODE_TITLE_HEIGHT hit region at a node's top-left --
 * see LGraphNode.isPointInCollapse) into two visually distinct dots: a close
 * (X) dot on the left half, a minimize/expand caret on the right half. The
 * right half's existing collapse-toggle click handling in
 * LGraphCanvas#processNodeClick is untouched (isPointInCollapse still spans
 * the full square, but a close-dot hit below returns `true` first and
 * overrides it); only clicks in the left half are intercepted, via a
 * wrapped onMouseDown -- the same mechanism litegraph's own title_buttons
 * use to act directly on pointerdown -- to remove the node instead.
 */

type DrawTitleBoxArgs = Parameters<NonNullable<LGraphNode['onDrawTitleBox']>>

const DOT_RADIUS = 4.5
const CLOSE_FILL = 'rgba(214, 100, 100, 0.85)'
const MINIMIZE_FILL = 'rgba(221, 225, 234, 0.75)'
const MARK_COLOR = 'rgba(20, 20, 24, 0.9)'

function titleSplitX(titleHeight: number): number {
  return titleHeight * 0.5
}

function drawCloseDot(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = CLOSE_FILL
  ctx.beginPath()
  ctx.arc(cx, cy, DOT_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = MARK_COLOR
  ctx.lineWidth = 1.2
  const r = DOT_RADIUS * 0.5
  ctx.beginPath()
  ctx.moveTo(cx - r, cy - r)
  ctx.lineTo(cx + r, cy + r)
  ctx.moveTo(cx + r, cy - r)
  ctx.lineTo(cx - r, cy + r)
  ctx.stroke()
}

function drawMinimizeDot(ctx: CanvasRenderingContext2D, cx: number, cy: number, collapsed: boolean): void {
  ctx.fillStyle = MINIMIZE_FILL
  ctx.beginPath()
  ctx.arc(cx, cy, DOT_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = MARK_COLOR
  ctx.lineWidth = 1.2
  const rx = DOT_RADIUS * 0.55
  const ry = DOT_RADIUS * 0.35
  ctx.beginPath()
  // Points down when collapsed (clicking expands), up when expanded
  // (clicking collapses) -- the caret always shows what the click will do.
  if (collapsed) {
    ctx.moveTo(cx - rx, cy - ry)
    ctx.lineTo(cx, cy + ry)
    ctx.lineTo(cx + rx, cy - ry)
  } else {
    ctx.moveTo(cx - rx, cy + ry)
    ctx.lineTo(cx, cy - ry)
    ctx.lineTo(cx + rx, cy + ry)
  }
  ctx.stroke()
}

function wrapCloseButton(node: LGraphNode): void {
  const original = node.onMouseDown
  const titleHeight = LiteGraph.NODE_TITLE_HEIGHT
  const split = titleSplitX(titleHeight)
  node.onMouseDown = (e, pos, canvas) => {
    if (pos[0] >= 0 && pos[0] < split && pos[1] >= -titleHeight && pos[1] < 0) {
      node.graph?.remove(node)
      return true
    }
    return original?.call(node, e, pos, canvas) ?? false
  }
}

export function installTitleButtons(): void {
  LGraphNode.prototype.onDrawTitleBox = function (this: LGraphNode, ...args: DrawTitleBoxArgs): void {
    const [ctx, titleHeight] = args
    const split = titleSplitX(titleHeight)
    const cy = titleHeight * -0.5
    drawCloseDot(ctx, split * 0.5, cy)
    drawMinimizeDot(ctx, split * 1.5, cy, this.collapsed)
  }

  // LiteGraph.createNode is the single choke point every node passes
  // through -- UI-menu creation, programmatic cloning, and patch loading via
  // graph.configure() all call it -- so wrapping it here covers every node,
  // however it was created.
  const originalCreateNode = LiteGraph.createNode.bind(LiteGraph)
  LiteGraph.createNode = (type, title, options) => {
    const node = originalCreateNode(type, title, options)
    if (node) wrapCloseButton(node)
    return node
  }
}
