import type { LGraphNode } from '@comfyorg/litegraph'

export interface DomWidgetOptions {
  /** Local widget-space height in px; width always tracks the node's own width. */
  height: number
}

export interface DomWidgetHandle {
  /**
   * Changes the embedded element's *visual* height only — e.g. from the
   * node's own onResize, to grow the element when the user resizes the
   * node. Deliberately does not touch the widget's `computedHeight`: that
   * value feeds into litegraph's own continuous (every-frame, not just
   * at widget-add time) "does this node still fit its content" check, so
   * mutating it from here would re-trigger that same check next frame
   * with a bigger number, forever — an unbounded feedback loop. Keeping
   * computedHeight frozen at its initial value breaks that loop; callers
   * that want the growing widget to not be covered by anything below it
   * should add it last, after any fixed-size widgets.
   */
  setHeight(px: number): void
}

/**
 * Embeds a real DOM element inside a node's body, kept positioned over the
 * node's on-screen rect every frame so it still receives genuine pointer
 * events. litegraph's npm package doesn't ship this — it's ComfyUI's own
 * app-layer `addDOMWidget` pattern (not published with the standalone
 * package) — ported here: a custom widget whose draw() recomputes the
 * element's `position: fixed` rect from the canvas's active 2D transform
 * each frame, hidden while the node is collapsed.
 */
export function addDomWidget(
  node: LGraphNode,
  name: string,
  element: HTMLElement,
  options: DomWidgetOptions,
): DomWidgetHandle {
  element.style.position = 'fixed'
  element.style.pointerEvents = 'auto'
  element.style.zIndex = '10'
  element.style.overflow = 'hidden'
  element.style.transformOrigin = '0 0'
  document.body.appendChild(element)

  const margin = 4
  let visualHeight = options.height

  node.addCustomWidget({
    name,
    type: 'custom',
    value: '',
    options: {},
    y: 0,
    computedHeight: options.height,
    computeSize: (width?: number) => [width ?? 0, options.height] as [number, number],
    draw(ctx: CanvasRenderingContext2D, drawNode: LGraphNode, widgetWidth: number, y: number) {
      if (drawNode.collapsed) {
        element.style.display = 'none'
        return
      }
      const canvasEl = ctx.canvas as HTMLCanvasElement
      const rect = canvasEl.getBoundingClientRect()
      const cssPerBackingX = rect.width / canvasEl.width
      const cssPerBackingY = rect.height / canvasEl.height
      // The transform active during this draw call maps local node-space
      // coordinates (where `y` is already expressed) to backing-store
      // canvas pixels: backing = (t.a*x + t.c*y + t.e, t.b*x + t.d*y + t.f).
      const t = ctx.getTransform()
      const localX = margin
      const localWidth = widgetWidth - margin * 2

      const backingX = t.a * localX + t.c * y + t.e
      const backingY = t.b * localX + t.d * y + t.f

      // Layout box stays at the element's native/design size (just
      // compensated for the backing/css pixel ratio, not zoom), so CSS
      // flex/percentage children inside resolve against a stable size
      // regardless of canvas zoom; `transform: scale()` then visually
      // scales the whole rendered element (its content included) to match
      // the canvas's current zoom, landing at the exact same screen rect
      // transform-origin '0 0' keeps the top-left corner anchored there.
      element.style.display = ''
      element.style.left = `${rect.left + backingX * cssPerBackingX}px`
      element.style.top = `${rect.top + backingY * cssPerBackingY}px`
      element.style.width = `${localWidth * cssPerBackingX}px`
      element.style.height = `${visualHeight * cssPerBackingY}px`
      element.style.transform = `scale(${t.a}, ${t.d})`

      // Stack DOM-widget overlays in the same order litegraph itself paints
      // their canvas-drawn nodes (bringToFront moves the active node to the
      // end of graph.nodes on every pointerdown), so dragging one DOM node
      // over another resolves the same way plain nodes would.
      const order = drawNode.graph?.nodes.indexOf(drawNode) ?? 0
      element.style.zIndex = String(10 + Math.max(0, order))
    },
  })

  const originalCollapse = node.collapse.bind(node)
  node.collapse = (force?: boolean) => {
    originalCollapse(force)
    element.style.display = node.collapsed ? 'none' : ''
  }

  const originalOnRemoved = node.onRemoved?.bind(node)
  node.onRemoved = () => {
    element.remove()
    originalOnRemoved?.()
  }

  return {
    setHeight(px: number): void {
      visualHeight = Math.max(0, px)
    },
  }
}
