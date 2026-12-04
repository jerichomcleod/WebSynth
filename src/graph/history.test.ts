import { describe, it, expect, vi } from 'vitest'
import { LGraph, LiteGraph } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

// Nodes must come from LiteGraph.createNode (as the real node panel does),
// not `new XyzNode()` directly — only createNode stamps the instance's own
// `.type`, which asSerialisable()/configure() round-trip through (see
// autosave.test.ts).
const { registerNodes } = await import('./registerNodes')
const { GraphCompiler } = await import('./GraphCompiler')
const { installHistory, beginBatch, endBatch, undo, redo, canUndo, canRedo, onHistoryChange } = await import(
  './history'
)

registerNodes()

function setup() {
  const graph = new LGraph()
  const compiler = new GraphCompiler(graph)
  installHistory(graph)
  return { graph, compiler }
}

describe('history', () => {
  it('starts with nothing to undo or redo', () => {
    const { graph } = setup()
    expect(canUndo()).toBe(false)
    expect(canRedo()).toBe(false)
    expect(graph.nodes).toHaveLength(0)
  })

  it('tracks adding a node, and undo removes it again', () => {
    const { graph, compiler } = setup()
    graph.add(LiteGraph.createNode('source/oscillator')!)
    expect(graph.nodes).toHaveLength(1)
    expect(canUndo()).toBe(true)

    undo(graph, compiler)
    expect(graph.nodes).toHaveLength(0)
    expect(canUndo()).toBe(false)
    expect(canRedo()).toBe(true)
  })

  it('redo re-applies an undone node add', () => {
    const { graph, compiler } = setup()
    graph.add(LiteGraph.createNode('source/oscillator')!)
    undo(graph, compiler)
    expect(graph.nodes).toHaveLength(0)

    redo(graph, compiler)
    expect(graph.nodes).toHaveLength(1)
    expect(canRedo()).toBe(false)
  })

  it('tracks removing a node, and undo restores it', () => {
    const { graph, compiler } = setup()
    const osc = LiteGraph.createNode('source/oscillator')!
    graph.add(osc)
    // The add above is itself a tracked step; removing is a second one.
    expect(canUndo()).toBe(true)

    graph.remove(osc)
    expect(graph.nodes).toHaveLength(0)

    undo(graph, compiler)
    expect(graph.nodes).toHaveLength(1)
  })

  it('tracks a link add/remove between two nodes', () => {
    const { graph, compiler } = setup()
    const osc = LiteGraph.createNode('source/oscillator')!
    const lpf = LiteGraph.createNode('filter/lowpass')!
    graph.add(osc)
    graph.add(lpf)

    osc.connect(0, lpf, 0)
    expect(graph.links.size).toBe(1)
    expect(canUndo()).toBe(true)

    undo(graph, compiler)
    expect(graph.links.size).toBe(0)

    redo(graph, compiler)
    expect(graph.links.size).toBe(1)
  })

  it('tracks an interactive widget value change', () => {
    const { graph, compiler } = setup()
    const osc = LiteGraph.createNode('source/oscillator')!
    graph.add(osc)
    const undoEntriesAfterAdd = canUndo()
    expect(undoEntriesAfterAdd).toBe(true)

    const detuneWidget = osc.widgets!.find(w => w.name === 'detune')!
    // Simulates what litegraph's own BaseWidget.setValue() does on a real
    // interactive drag: set .value, then invoke the node-level hook it
    // calls afterward (see history.ts's attachWidgetTracking).
    detuneWidget.value = 75
    osc.onWidgetChanged?.('detune', 75, 0, detuneWidget)

    undo(graph, compiler)
    const restoredWidget = graph.nodes[0].widgets!.find(w => w.name === 'detune')!
    expect(restoredWidget.value).toBe(0)
  })

  it('does not track a pure position change (dragging a node)', () => {
    const { graph, compiler } = setup()
    const osc = LiteGraph.createNode('source/oscillator')!
    graph.add(osc)
    undo(graph, compiler) // back to empty, nothing left to undo
    expect(canUndo()).toBe(false)

    graph.add(LiteGraph.createNode('source/oscillator')!)
    const beforeUndoCount = canUndo()
    expect(beforeUndoCount).toBe(true)

    // Drag: pos changes, then litegraph fires the same onAfterChange hook
    // it fires for any other structural change.
    graph.nodes[0].pos[0] = 999
    graph.nodes[0].pos[1] = 999
    graph.onAfterChange?.(graph)

    // A pure drag must not have pushed a second undo entry: one undo still
    // only removes the node-add step, which is itself still there.
    undo(graph, compiler)
    expect(graph.nodes).toHaveLength(0)
    expect(canUndo()).toBe(false)
  })

  it('discards redo history once a new tracked change is made after undoing', () => {
    const { graph, compiler } = setup()
    graph.add(LiteGraph.createNode('source/oscillator')!)
    graph.add(LiteGraph.createNode('source/oscillator')!)
    undo(graph, compiler)
    expect(canRedo()).toBe(true)

    graph.add(LiteGraph.createNode('source/noise')!)
    expect(canRedo()).toBe(false)
  })

  it('beginBatch/endBatch coalesces a multi-node operation into one undo step', () => {
    const { graph, compiler } = setup()
    beginBatch()
    graph.add(LiteGraph.createNode('source/oscillator')!)
    graph.add(LiteGraph.createNode('source/noise')!)
    expect(canUndo()).toBe(false) // suppressed mid-batch
    endBatch(graph)
    expect(graph.nodes).toHaveLength(2)
    expect(canUndo()).toBe(true)

    undo(graph, compiler)
    expect(graph.nodes).toHaveLength(0)
    expect(canRedo()).toBe(true)
  })

  it('preserves current node positions across an undo, not the snapshot-time position', () => {
    const { graph, compiler } = setup()
    const osc = LiteGraph.createNode('source/oscillator')!
    graph.add(osc)

    const detuneWidget = osc.widgets!.find(w => w.name === 'detune')!
    detuneWidget.value = 75
    osc.onWidgetChanged?.('detune', 75, 0, detuneWidget)

    // Drag happens after the tracked parameter change, untracked.
    osc.pos[0] = 500
    osc.pos[1] = 420

    undo(graph, compiler)
    const restored = graph.nodes[0]
    expect(restored.widgets!.find(w => w.name === 'detune')!.value).toBe(0)
    expect(restored.pos[0]).toBe(500)
    expect(restored.pos[1]).toBe(420)
  })

  it('notifies listeners whenever the undo/redo stacks change', () => {
    const { graph } = setup()
    const cb = vi.fn()
    const unsubscribe = onHistoryChange(cb)
    graph.add(LiteGraph.createNode('source/oscillator')!)
    expect(cb).toHaveBeenCalled()
    unsubscribe()
  })
})
