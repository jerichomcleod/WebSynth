import { describe, it, expect, vi, beforeEach } from 'vitest'
import { LGraph, LiteGraph } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

const { registerNodes } = await import('./registerNodes')
const { GraphCompiler } = await import('./GraphCompiler')
const { saveAutosave, loadAutosave, installAutosave, clearAutosave } = await import('./autosave')

// Nodes must come from LiteGraph.createNode (as the real node panel does),
// not `new XyzNode()` directly — only createNode stamps the instance's own
// `.type`, which save/load round-trips through.
registerNodes()

describe('autosave', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useRealTimers()
  })

  it('does nothing when there is no stored autosave', () => {
    const graph = new LGraph()
    const compiler = new GraphCompiler(graph)
    expect(loadAutosave(graph, compiler)).toBe(false)
    expect(graph.nodes).toHaveLength(0)
  })

  it('round-trips a graph through localStorage, restoring a widget-backed real value', () => {
    const saveGraph = new LGraph()
    const osc = LiteGraph.createNode('source/oscillator')!
    saveGraph.add(osc)
    // Litegraph's built-in number widget keeps `.value` and `.callback`'s
    // effect in sync itself when dragged for real; simulate both halves of
    // that here rather than only the real-object side (see patchIO.test.ts).
    const detuneWidget = osc.widgets!.find(w => w.name === 'detune')!
    detuneWidget.value = 75
    detuneWidget.callback!(75)

    saveAutosave(saveGraph)

    const loadGraph = new LGraph()
    const compiler = new GraphCompiler(loadGraph)
    expect(loadAutosave(loadGraph, compiler)).toBe(true)

    const loaded = loadGraph.nodes[0]
    expect(loaded.has_errors).toBeFalsy()
    expect(loaded.widgets!.find(w => w.name === 'detune')!.value).toBe(75)
    const realOsc = (loaded as unknown as { getAudioOutput(): { detune: { value: number } } }).getAudioOutput()
    expect(realOsc.detune.value).toBe(75)
  })

  it('also round-trips the global transport bpm and time signature', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()
    transport.bpm.value = 140
    transport.timeSignature = 3

    const saveGraph = new LGraph()
    saveAutosave(saveGraph)

    transport.bpm.value = 120
    transport.timeSignature = 4

    const loadGraph = new LGraph()
    const compiler = new GraphCompiler(loadGraph)
    loadAutosave(loadGraph, compiler)

    expect(transport.bpm.value).toBe(140)
    expect(transport.timeSignature).toBe(3)
  })

  it('clearAutosave removes the stored entry', () => {
    const graph = new LGraph()
    graph.add(LiteGraph.createNode('source/oscillator')!)
    saveAutosave(graph)
    expect(localStorage.getItem('websynth-autosave')).not.toBeNull()

    clearAutosave()
    expect(localStorage.getItem('websynth-autosave')).toBeNull()
  })

  it('installAutosave saves on an interval and once on beforeunload', () => {
    vi.useFakeTimers()
    const graph = new LGraph()
    graph.add(LiteGraph.createNode('source/oscillator')!)

    installAutosave(graph)
    expect(localStorage.getItem('websynth-autosave')).toBeNull()

    vi.advanceTimersByTime(4000)
    expect(localStorage.getItem('websynth-autosave')).not.toBeNull()

    clearAutosave()
    window.dispatchEvent(new Event('beforeunload'))
    expect(localStorage.getItem('websynth-autosave')).not.toBeNull()
    vi.useRealTimers()
  })

  it('ignores corrupted stored JSON rather than throwing', () => {
    localStorage.setItem('websynth-autosave', 'not json')
    const graph = new LGraph()
    const compiler = new GraphCompiler(graph)
    expect(loadAutosave(graph, compiler)).toBe(false)
  })
})
