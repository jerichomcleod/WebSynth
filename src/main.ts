import '@comfyorg/litegraph/style.css'
import { LGraph, LGraphCanvas } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { registerNodes } from './graph/registerNodes'
import { GraphCompiler } from './graph/GraphCompiler'
import { fixAddNodeMenu } from './graph/fixAddNodeMenu'
import { buildNodePanel } from './graph/NodePanel'
import { Minimap } from './graph/Minimap'
import { savePatch, loadPatch } from './graph/patchIO'
import { installModInputVisibility } from './graph/modInputVisibility'
import { installTitleButtons } from './graph/titleButtons'
import { installGlobalTransport } from './graph/globalTransport'
import { installAutosave, loadAutosave, saveAutosave } from './graph/autosave'
import { installHistory, beginBatch, endBatch, undo, redo, canUndo, canRedo, onHistoryChange } from './graph/history'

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
  const canvasArea = document.getElementById('canvas-area')!
  const nodePanelEl = document.getElementById('node-panel')!
  const minimapEl = document.getElementById('minimap-canvas') as HTMLCanvasElement

  // litegraph's own Delete/Backspace handling (processKey -> deleteSelected)
  // is real and already wired to a keydown listener on the canvas element —
  // but it calls canvas.focus() on click without ever setting tabIndex, so
  // that focus() call silently does nothing on a plain <canvas> and the
  // listener never fires. This is the one thing the embedding app needs to
  // provide itself for it to actually work.
  canvasEl.tabIndex = 0

  registerNodes()
  fixAddNodeMenu()
  installModInputVisibility()
  installTitleButtons()
  const graph = new LGraph()
  const canvas = new LGraphCanvas(canvasEl, graph)
  const compiler = new GraphCompiler(graph)

  // Restore whatever was on the canvas before the last refresh/crash *before*
  // the global transport bar reads its initial bpm/time-signature values off
  // Tone.Transport, so a restored tempo shows up there too, not just on the
  // graph.
  loadAutosave(graph, compiler)
  installAutosave(graph)
  // Must come after the restore above, so the restored patch becomes the
  // starting baseline rather than being replayed as a few hundred spurious
  // undo steps (one per node the restore itself adds).
  installHistory(graph)

  buildNodePanel(nodePanelEl, graph, canvas)

  installGlobalTransport(document.getElementById('global-transport')!)

  const saveBtn = document.getElementById('save-patch-btn') as HTMLButtonElement
  const loadBtn = document.getElementById('load-patch-btn') as HTMLButtonElement
  const loadInput = document.getElementById('load-patch-input') as HTMLInputElement
  const clearBtn = document.getElementById('clear-patch-btn') as HTMLButtonElement
  const undoBtn = document.getElementById('undo-btn') as HTMLButtonElement
  const redoBtn = document.getElementById('redo-btn') as HTMLButtonElement
  saveBtn.addEventListener('click', () => savePatch(graph))
  loadBtn.addEventListener('click', () => loadInput.click())
  loadInput.addEventListener('change', () => {
    const file = loadInput.files?.[0]
    if (file) {
      // Loading replaces the whole graph node-by-node, which would otherwise
      // leave a trail of spurious intermediate undo steps — bracket it as
      // one step so a Load can itself be undone back to the prior patch.
      beginBatch()
      loadPatch(graph, compiler, file, () => endBatch(graph))
    }
    loadInput.value = ''
  })
  clearBtn.addEventListener('click', () => {
    if (graph.nodes.length > 0 && !window.confirm('Clear the current patch? This cannot be undone.')) return
    beginBatch()
    graph.clear()
    compiler.reconcile()
    saveAutosave(graph)
    endBatch(graph)
  })
  // Node types are only registered once at startup, but a node a user adds
  // via the right-click menu doesn't change the panel's own content, so no
  // further rebuild is needed here.

  function refreshUndoRedoButtons(): void {
    undoBtn.disabled = !canUndo()
    redoBtn.disabled = !canRedo()
  }
  onHistoryChange(refreshUndoRedoButtons)
  refreshUndoRedoButtons()
  undoBtn.addEventListener('click', () => {
    undo(graph, compiler)
    saveAutosave(graph)
  })
  redoBtn.addEventListener('click', () => {
    redo(graph, compiler)
    saveAutosave(graph)
  })
  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.code !== 'KeyZ') return
    // Don't hijack native text-field undo (e.g. typing in the BPM input).
    const active = document.activeElement
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return
    e.preventDefault()
    if (e.shiftKey) redoBtn.click()
    else undoBtn.click()
  })

  const minimapRect = minimapEl.getBoundingClientRect()
  minimapEl.width = minimapRect.width
  minimapEl.height = minimapRect.height
  const minimap = new Minimap(minimapEl, graph, canvas)
  minimap.start()

  function resize(): void {
    canvas.resize(canvasArea.clientWidth, canvasArea.clientHeight)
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
