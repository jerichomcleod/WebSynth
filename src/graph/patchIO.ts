import type { LGraph } from '@comfyorg/litegraph'
import type { GraphCompiler } from './GraphCompiler'

const FILENAME = 'websynth-patch.json'

/**
 * Downloads the current graph as a JSON file, using litegraph's own
 * serialisation (not a hand-rolled format). `serialize_widgets` defaults to
 * falsy on every node, so widget values are never captured unless this is
 * set first — true for every node, every time, since nothing else in this
 * app depends on it being false.
 */
export function savePatch(graph: LGraph): void {
  for (const node of graph.nodes) node.serialize_widgets = true
  const data = graph.asSerialisable()
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = FILENAME
    a.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Loads a previously-saved patch file into `graph`, replacing its contents.
 * litegraph's `configure()` (used internally by `graph.load()`) restores
 * `widget.value` directly but never invokes `widget.callback` — so without
 * the resync pass below, a reloaded Filter/Oscillator/Knob/etc. would show
 * the right numbers on screen while every real Tone.js object underneath
 * kept its just-constructed default. `compiler.reconcile()` is also called
 * explicitly afterward: `onNodeAdded` reconciles audio connections once per
 * node as they're added mid-load, but nodes with a dynamic output count
 * (Control Surface) only reach their saved slot count in their own
 * `onConfigure` — which runs in a later pass, after wiring has already been
 * reconciled against the wrong (default) slot count.
 */
export function loadPatch(graph: LGraph, compiler: GraphCompiler, file: File, onDone?: () => void): void {
  graph.load(file, () => {
    resyncWidgetCallbacks(graph)
    compiler.reconcile()
    onDone?.()
  })
}

/**
 * litegraph's `configure()`/`graph.load()` restores `widget.value` directly
 * but never invokes `widget.callback` — shared by both the file-based
 * {@link loadPatch} and the localStorage-based autosave loader, since both
 * land their data through `configure()` the same way.
 */
export function resyncWidgetCallbacks(graph: LGraph): void {
  for (const node of graph.nodes) {
    if (!node.widgets) continue
    for (const widget of node.widgets) {
      if (typeof widget.callback === 'function') widget.callback(widget.value)
    }
  }
}
