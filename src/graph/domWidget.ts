import type { LGraphNode } from '@comfyorg/litegraph'

export interface DomWidgetOptions {
  /** Local widget-space height in px; width tracks the node's own width. */
  height: number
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
export function addDomWidget(node: LGraphNode, name: string, element: HTMLElement, options: DomWidgetOptions): void {
  element.style.position = 'fixed'
  element.style.pointerEvents = 'auto'
  element.style.zIndex = '10'
  element.style.overflow = 'hidden'
  document.body.appendChild(element)

  const margin = 4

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

      element.style.display = ''
      element.style.left = `${rect.left + backingX * cssPerBackingX}px`
      element.style.top = `${rect.top + backingY * cssPerBackingY}px`
      element.style.width = `${localWidth * t.a * cssPerBackingX}px`
      element.style.height = `${options.height * t.d * cssPerBackingY}px`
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
}
