import type { LGraph, LGraphCanvas } from '@comfyorg/litegraph'

const PADDING = 20

/**
 * A small overview of the whole patch: every node as a tiny rectangle, plus
 * a box showing the main canvas's current viewport. Click or drag within it
 * to jump the main view there.
 */
export class Minimap {
  private readonly canvasEl: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private rafId: number | null = null
  private dragging = false

  constructor(
    canvasEl: HTMLCanvasElement,
    private readonly graph: LGraph,
    private readonly mainCanvas: LGraphCanvas,
  ) {
    this.canvasEl = canvasEl
    const ctx = canvasEl.getContext('2d')
    if (!ctx) throw new Error('Minimap canvas has no 2d context')
    this.ctx = ctx

    canvasEl.addEventListener('pointerdown', e => {
      this.dragging = true
      this.jumpTo(e)
    })
    canvasEl.addEventListener('pointermove', e => {
      if (this.dragging) this.jumpTo(e)
    })
    window.addEventListener('pointerup', () => { this.dragging = false })
  }

  start(): void {
    const loop = () => {
      this.draw()
      this.rafId = requestAnimationFrame(loop)
    }
    loop()
  }

  stop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
  }

  private getBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    const nodes = this.graph.nodes
    if (nodes.length === 0) return { minX: 0, minY: 0, maxX: 1000, maxY: 1000 }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const node of nodes) {
      minX = Math.min(minX, node.pos[0])
      minY = Math.min(minY, node.pos[1])
      maxX = Math.max(maxX, node.pos[0] + node.size[0])
      maxY = Math.max(maxY, node.pos[1] + node.size[1])
    }
    return { minX, minY, maxX, maxY }
  }

  /** Maps a graph-space point to minimap-canvas pixels, matching the transform used in draw(). */
  private toMinimapPixels(gx: number, gy: number): [number, number] {
    const { minX, minY, maxX, maxY } = this.getBounds()
    const w = this.canvasEl.width, h = this.canvasEl.height
    const spanX = Math.max(1, maxX - minX)
    const spanY = Math.max(1, maxY - minY)
    const scale = Math.min((w - PADDING * 2) / spanX, (h - PADDING * 2) / spanY)
    return [PADDING + (gx - minX) * scale, PADDING + (gy - minY) * scale]
  }

  private draw(): void {
    const { ctx, canvasEl } = this
    const w = canvasEl.width, h = canvasEl.height
    ctx.clearRect(0, 0, w, h)

    const { minX, minY, maxX, maxY } = this.getBounds()
    const spanX = Math.max(1, maxX - minX)
    const spanY = Math.max(1, maxY - minY)
    const scale = Math.min((w - PADDING * 2) / spanX, (h - PADDING * 2) / spanY)

    ctx.fillStyle = '#20b2a0'
    for (const node of this.graph.nodes) {
      const [x, y] = this.toMinimapPixels(node.pos[0], node.pos[1])
      ctx.globalAlpha = node.collapsed ? 0.4 : 0.8
      ctx.fillRect(x, y, Math.max(2, node.size[0] * scale), Math.max(2, node.size[1] * scale))
    }
    ctx.globalAlpha = 1

    // Current main-canvas viewport, in minimap space.
    const { offset, scale: mainScale } = this.mainCanvas.ds
    const rect = this.mainCanvas.canvas.getBoundingClientRect()
    const viewLeft = -offset[0]
    const viewTop = -offset[1]
    const viewW = rect.width / mainScale
    const viewH = rect.height / mainScale
    const [vx, vy] = this.toMinimapPixels(viewLeft, viewTop)
    ctx.strokeStyle = '#dde1ea'
    ctx.lineWidth = 1
    ctx.strokeRect(vx, vy, viewW * scale, viewH * scale)
  }

  private jumpTo(e: PointerEvent): void {
    const rect = this.canvasEl.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * this.canvasEl.width
    const py = ((e.clientY - rect.top) / rect.height) * this.canvasEl.height

    const { minX, minY, maxX, maxY } = this.getBounds()
    const spanX = Math.max(1, maxX - minX)
    const spanY = Math.max(1, maxY - minY)
    const scale = Math.min((this.canvasEl.width - PADDING * 2) / spanX, (this.canvasEl.height - PADDING * 2) / spanY)

    const gx = minX + (px - PADDING) / scale
    const gy = minY + (py - PADDING) / scale

    const mainRect = this.mainCanvas.canvas.getBoundingClientRect()
    const mainScale = this.mainCanvas.ds.scale
    this.mainCanvas.ds.offset[0] = -(gx - (mainRect.width / 2) / mainScale)
    this.mainCanvas.ds.offset[1] = -(gy - (mainRect.height / 2) / mainScale)
    this.mainCanvas.setDirty(true, true)
  }
}
