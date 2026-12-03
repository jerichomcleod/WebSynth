import '@comfyorg/litegraph/style.css'
import { LGraph, LGraphCanvas } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { registerNodes } from './graph/registerNodes'
import { GraphCompiler } from './graph/GraphCompiler'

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

function mount(): void {
  const canvasEl = document.getElementById('graph-canvas') as HTMLCanvasElement
  const shell = document.getElementById('graph-shell')!

  registerNodes()
  const graph = new LGraph()
  const canvas = new LGraphCanvas(canvasEl, graph)
  new GraphCompiler(graph)

  function resize(): void {
    canvas.resize(shell.clientWidth, shell.clientHeight)
  }
  window.addEventListener('resize', resize)
  resize()

  canvas.startRendering()
  graph.start()

  // Browser autoplay policy: the real AudioContext can only start from a
  // user gesture, so kick it off on the first interaction with the canvas.
  canvasEl.addEventListener('pointerdown', () => void Tone.start(), { once: true })
}

mount()
