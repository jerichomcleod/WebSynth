import '@comfyorg/litegraph/style.css'
import { LiteGraph, LGraph, LGraphCanvas, LGraphNode } from '@comfyorg/litegraph'

declare global {
  interface CanvasRenderingContext2D {
    start2D?(): void
  }
}

// litegraph's drawFrontCanvas() only resets the canvas transform before
// compositing its offscreen background buffer if `ctx.start2D` exists —
// a non-standard method ComfyUI's own app shell installs, never shipped by
// the standalone npm package. Harmless, cheap to provide; kept in case
// other internal paths also check for it.
if (!CanvasRenderingContext2D.prototype.start2D) {
  CanvasRenderingContext2D.prototype.start2D = function (this: CanvasRenderingContext2D) {
    this.save()
  }
}

// The actual bug: drawFrontCanvas() composites bgcanvas onto the visible
// canvas via `ctx.drawImage(bgcanvas, 0, 0, bgcanvas.width / devicePixelRatio,
// bgcanvas.height / devicePixelRatio)` under an identity transform — but
// resize() always keeps bgcanvas.width === canvas.width, and re-equalizes
// them again on every background redraw. So on any devicePixelRatio > 1
// display, that compositing step mathematically can only ever fill
// 1/devicePixelRatio of the canvas, permanently — no resize() call can fix
// it, since the ratio it depends on is one litegraph itself never allows to
// exist. Forcing devicePixelRatio to report 1 sidesteps the whole retina
// code path consistently (every other internal use of it reads the same
// forced value), at the cost of non-retina-sharp rendering in the graph
// editor specifically.
Object.defineProperty(window, 'devicePixelRatio', { get: () => 1 })

// Phase 1 scaffold: proves the canvas, pan/zoom, add-node menu, and wiring
// all work end to end. Replaced by real audio node types in later phases.
class PlaceholderNode extends LGraphNode {
  static override title = 'Placeholder'

  constructor() {
    super('Placeholder')
    this.addInput('in', 'number')
    this.addOutput('out', 'number')
    this.addWidget('number', 'value', 0, () => {})
  }
}
LiteGraph.registerNodeType('scaffold/placeholder', PlaceholderNode)

function mount(): void {
  const canvasEl = document.getElementById('graph-canvas') as HTMLCanvasElement
  const shell = document.getElementById('graph-shell')!

  const graph = new LGraph()
  const canvas = new LGraphCanvas(canvasEl, graph)

  function resize(): void {
    canvas.resize(shell.clientWidth, shell.clientHeight)
  }
  window.addEventListener('resize', resize)
  resize()

  canvas.startRendering()
  graph.start()
}

mount()
