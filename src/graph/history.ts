import type { LGraph, NodeId } from '@comfyorg/litegraph'
import type { GraphCompiler } from './GraphCompiler'
import { resyncWidgetCallbacks } from './patchIO'

type SerializedGraph = ReturnType<LGraph['asSerialisable']>

const undoStack: SerializedGraph[] = []
const redoStack: SerializedGraph[] = []
let baseline: SerializedGraph | null = null
let suppressed = false

const listeners = new Set<() => void>()

/** Notified whenever the undo/redo stacks change — e.g. to enable/disable toolbar buttons. */
export function onHistoryChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function notifyChange(): void {
  for (const cb of listeners) cb()
}

function snapshot(graph: LGraph): SerializedGraph {
  for (const node of graph.nodes) node.serialize_widgets = true
  return graph.asSerialisable()
}

/**
 * Two snapshots compare equal for undo/redo purposes if they differ only in
 * node `pos`/`size` — on-canvas repositioning is explicitly not part of the
 * tracked record, only node/link add-remove and parameter (widget) changes.
 */
function normalize(data: SerializedGraph): string {
  const clone = JSON.parse(JSON.stringify(data)) as { nodes?: Array<Record<string, unknown>> }
  for (const node of clone.nodes ?? []) {
    delete node.pos
    delete node.size
  }
  return JSON.stringify(clone)
}

function currentPositions(graph: LGraph): Map<NodeId, [number, number]> {
  const map = new Map<NodeId, [number, number]>()
  for (const node of graph.nodes) map.set(node.id, [node.pos[0], node.pos[1]])
  return map
}

/**
 * Re-applies whatever positions were live on screen just before a
 * configure()-based restore, so undo/redo never silently moves nodes around
 * as a side effect — only genuinely tracked content is restored. A node that
 * didn't exist in the live graph (e.g. reappearing via undo of its own
 * deletion) keeps whatever position its own snapshot carried.
 */
function restorePositions(graph: LGraph, positions: Map<NodeId, [number, number]>): void {
  for (const node of graph.nodes) {
    const pos = positions.get(node.id)
    if (pos) {
      node.pos[0] = pos[0]
      node.pos[1] = pos[1]
    }
  }
}

function attachWidgetTracking(graph: LGraph): void {
  for (const node of graph.nodes) {
    node.onWidgetChanged = () => checkForChange(graph)
  }
}

/**
 * Called after every hook that *might* indicate a tracked change (node
 * add/remove, link add/remove via onAfterChange, or a widget value change
 * via onWidgetChanged) — all of these also fire for plain node dragging
 * (onAfterChange) or not at all for programmatic restores (onWidgetChanged
 * is only reached through real interactive widget input, never through this
 * module's own `.callback()`-only resync), so the actual gate is a content
 * diff against the last tracked baseline, ignoring pos/size.
 */
function checkForChange(graph: LGraph): void {
  if (suppressed || baseline === null) return
  const current = snapshot(graph)
  if (normalize(current) === normalize(baseline)) return
  undoStack.push(baseline)
  redoStack.length = 0
  baseline = current
  notifyChange()
}

/**
 * Wires up undo/redo tracking. Must run after `GraphCompiler` (so its own
 * onAfterChange/onNodeAdded/onNodeRemoved assignments exist to chain onto)
 * and after any initial autosave restore (so the restored patch becomes the
 * starting baseline rather than a few hundred spurious per-node undo steps).
 */
export function installHistory(graph: LGraph): void {
  undoStack.length = 0
  redoStack.length = 0
  baseline = snapshot(graph)
  attachWidgetTracking(graph)

  const prevAfterChange = graph.onAfterChange
  graph.onAfterChange = (g, info) => {
    prevAfterChange?.(g, info)
    checkForChange(graph)
  }

  const prevNodeAdded = graph.onNodeAdded
  graph.onNodeAdded = node => {
    prevNodeAdded?.(node)
    node.onWidgetChanged = () => checkForChange(graph)
    checkForChange(graph)
  }

  const prevNodeRemoved = graph.onNodeRemoved
  graph.onNodeRemoved = node => {
    prevNodeRemoved?.(node)
    checkForChange(graph)
  }
}

/**
 * Brackets a bulk, multi-node operation (Load Patch, Clear) that would
 * otherwise fire `onNodeAdded`/`onNodeRemoved` once per node and leave a
 * trail of spurious intermediate undo steps — suppresses tracking until
 * {@link endBatch}, which then records the whole operation as one step.
 */
export function beginBatch(): void {
  suppressed = true
}

export function endBatch(graph: LGraph): void {
  suppressed = false
  checkForChange(graph)
}

function restoreSnapshot(graph: LGraph, compiler: GraphCompiler, data: SerializedGraph): void {
  suppressed = true
  try {
    const positions = currentPositions(graph)
    graph.configure(data)
    restorePositions(graph, positions)
    resyncWidgetCallbacks(graph)
    compiler.reconcile()
    attachWidgetTracking(graph)
    baseline = snapshot(graph)
  } finally {
    suppressed = false
  }
}

export function canUndo(): boolean {
  return undoStack.length > 0
}

export function canRedo(): boolean {
  return redoStack.length > 0
}

export function undo(graph: LGraph, compiler: GraphCompiler): void {
  if (baseline === null || undoStack.length === 0) return
  const prev = undoStack.pop()!
  redoStack.push(baseline)
  restoreSnapshot(graph, compiler, prev)
  notifyChange()
}

export function redo(graph: LGraph, compiler: GraphCompiler): void {
  if (baseline === null || redoStack.length === 0) return
  const next = redoStack.pop()!
  undoStack.push(baseline)
  restoreSnapshot(graph, compiler, next)
  notifyChange()
}
