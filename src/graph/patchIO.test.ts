import { describe, it, expect, vi, beforeEach } from 'vitest'
import { LGraph, LGraphNode, LiteGraph } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

const { registerNodes } = await import('./registerNodes')
const { GraphCompiler } = await import('./GraphCompiler')
const { savePatch, loadPatch } = await import('./patchIO')

// Nodes must come from LiteGraph.createNode (as the real node panel does),
// not `new XyzNode()` directly — only createNode stamps the instance's own
// `.type` with the registered type string that save/load round-trips
// through; a directly-constructed node serializes with an empty type and
// can never be recreated on load.
registerNodes()

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

/** `graph.load` only accepts a Blob/File; builds one from a JS object, round-tripped through JSON like a real save/load would be. */
function fileOf(data: unknown): File {
  return new File([JSON.stringify(data)], 'patch.json', { type: 'application/json' })
}

describe('patchIO', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('save sets serialize_widgets on every node and captures their widget values', () => {
    const graph = new LGraph()
    const osc = LiteGraph.createNode('source/oscillator')!
    graph.add(osc)
    widget(osc, 'detune').callback!(75)

    vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    savePatch(graph)

    expect(osc.serialize_widgets).toBe(true)
    expect(clickSpy).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })

  it('restores a widget-backed real value (detune) that only reaches the live node via a callback resync', async () => {
    const saveGraph = new LGraph()
    const saveOsc = LiteGraph.createNode('source/oscillator')!
    saveGraph.add(saveOsc)
    for (const node of saveGraph.nodes) node.serialize_widgets = true
    // Litegraph's built-in number widget keeps `.value` and `.callback`'s
    // effect in sync itself when dragged for real; simulate both halves of
    // that here rather than only the real-object side.
    const detuneWidget = widget(saveOsc, 'detune')
    detuneWidget.value = 75
    detuneWidget.callback!(75)
    const data = saveGraph.asSerialisable()

    const loadGraph = new LGraph()
    const compiler = new GraphCompiler(loadGraph)
    await new Promise<void>(resolve => {
      loadPatch(loadGraph, compiler, fileOf(data), resolve)
    })

    const loadedOsc = loadGraph.nodes[0]
    expect(loadedOsc.has_errors).toBeFalsy()
    expect(widget(loadedOsc, 'detune').value).toBe(75)
    const realOsc = (loadedOsc as unknown as { getAudioOutput(): { detune: { value: number } } }).getAudioOutput()
    expect(realOsc.detune.value).toBe(75)
  })

  it("restores a Knob's dragged value, not its construction-time default", async () => {
    const saveGraph = new LGraph()
    const saveKnob = LiteGraph.createNode('control/knob')!
    saveGraph.add(saveKnob)
    for (const node of saveGraph.nodes) node.serialize_widgets = true
    const valueWidget = widget(saveKnob, 'value')
    valueWidget.mouse!({ type: 'pointerdown' } as never, [100, 10], saveKnob)
    valueWidget.mouse!({ type: 'pointermove', movementY: -4000 } as never, [100, 10], saveKnob)
    const draggedValue = valueWidget.value as number
    expect(draggedValue).not.toBe(0.5)
    const data = saveGraph.asSerialisable()

    const loadGraph = new LGraph()
    const compiler = new GraphCompiler(loadGraph)
    await new Promise<void>(resolve => {
      loadPatch(loadGraph, compiler, fileOf(data), resolve)
    })

    const loadedKnob = loadGraph.nodes[0]
    expect(loadedKnob.has_errors).toBeFalsy()
    expect(widget(loadedKnob, 'value').value).toBe(draggedValue)
    const realSignal = (loadedKnob as unknown as { getAudioOutput(): { value: number } }).getAudioOutput()
    expect(realSignal.value).toBe(draggedValue)
  })

  it('restores a Control Surface whose saved control count differs from a freshly-constructed default, and reconnects a link into its grown slot', async () => {
    const saveGraph = new LGraph()
    const surface = LiteGraph.createNode('control/surface')!
    const lpf = LiteGraph.createNode('filter/lowpass')!
    saveGraph.add(surface)
    saveGraph.add(lpf)
    for (const node of saveGraph.nodes) node.serialize_widgets = true
    widget(surface, 'count').callback!(5)
    surface.connect(4, lpf, 1) // the 5th control, which doesn't exist at construction time (default count=2)
    const data = saveGraph.asSerialisable()

    const loadGraph = new LGraph()
    const compiler = new GraphCompiler(loadGraph)
    await new Promise<void>(resolve => {
      loadPatch(loadGraph, compiler, fileOf(data), resolve)
    })

    const loadedSurface = loadGraph.nodes.find(n => n.type === 'control/surface')!
    const loadedLpf = loadGraph.nodes.find(n => n.type === 'filter/lowpass') as unknown as {
      getAudioInput(slot: number): { connect: ReturnType<typeof vi.fn> }
    }
    expect(loadedSurface.has_errors).toBeFalsy()
    expect(loadedSurface.outputs.length).toBe(5)
    const realOutput = (loadedSurface as unknown as { getAudioOutput(slot: number): { connect: ReturnType<typeof vi.fn> } })
      .getAudioOutput(4)
    expect(realOutput.connect).toHaveBeenCalledWith(loadedLpf.getAudioInput(1))
  })
})
