import { describe, it, expect, vi, beforeEach } from 'vitest'
import { LGraph } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

const { OscillatorNode } = await import('./nodes/OscillatorNode')
const { LpfNode } = await import('./nodes/FilterNode')
const { OutputNode } = await import('./nodes/OutputNode')
const { MixerNode } = await import('./nodes/MixerNode')
const { LfoNode } = await import('./nodes/LfoNode')
const { SliderNode } = await import('./nodes/ValueNode')
const { GraphCompiler } = await import('./GraphCompiler')

describe('GraphCompiler', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('connects a wired oscillator into a filter', () => {
    const graph = new LGraph()
    const osc = new OscillatorNode()
    const lpf = new LpfNode()
    graph.add(osc)
    graph.add(lpf)
    new GraphCompiler(graph)

    osc.connect(0, lpf, 0)

    expect(osc.getAudioOutput().connect).toHaveBeenCalledWith(lpf.getAudioInput())
  })

  it('propagates a chain through to the output', () => {
    const graph = new LGraph()
    const osc = new OscillatorNode()
    const lpf = new LpfNode()
    const out = new OutputNode()
    graph.add(osc)
    graph.add(lpf)
    graph.add(out)
    new GraphCompiler(graph)

    osc.connect(0, lpf, 0)
    lpf.connect(0, out, 0)

    expect(osc.getAudioOutput().connect).toHaveBeenCalledWith(lpf.getAudioInput())
    expect(lpf.getAudioOutput().connect).toHaveBeenCalledWith(out.getAudioInput())
  })

  it('disconnects a removed link rather than leaving it wired', () => {
    const graph = new LGraph()
    const osc = new OscillatorNode()
    const lpf = new LpfNode()
    graph.add(osc)
    graph.add(lpf)
    const compiler = new GraphCompiler(graph)

    osc.connect(0, lpf, 0)
    vi.clearAllMocks()

    osc.disconnectOutput(0)
    compiler.reconcile()

    expect(osc.getAudioOutput().connect).not.toHaveBeenCalled()
  })

  it('routes each mixer channel input independently', () => {
    const graph = new LGraph()
    const oscA = new OscillatorNode()
    const oscB = new OscillatorNode()
    const mixer = new MixerNode()
    graph.add(oscA)
    graph.add(oscB)
    graph.add(mixer)
    new GraphCompiler(graph)

    oscA.connect(0, mixer, 0)
    oscB.connect(0, mixer, 1)

    expect(oscA.getAudioOutput().connect).toHaveBeenCalledWith(mixer.getAudioInput(0))
    expect(oscB.getAudioOutput().connect).toHaveBeenCalledWith(mixer.getAudioInput(1))
    expect(mixer.getAudioInput(0)).not.toBe(mixer.getAudioInput(1))
  })

  it('wires an LFO into a filter\'s frequency modulation input, distinct from its main audio input', () => {
    const graph = new LGraph()
    const lfo = new LfoNode()
    const lpf = new LpfNode()
    graph.add(lfo)
    graph.add(lpf)
    new GraphCompiler(graph)

    lfo.connect(0, lpf, 1) // slot 1 = "freq mod", not the main "audio" input

    expect(lfo.getAudioOutput().connect).toHaveBeenCalledWith(lpf.getAudioInput(1))
    expect(lpf.getAudioInput(1)).not.toBe(lpf.getAudioInput(0))
  })

  it('wires a slider into an oscillator\'s volume modulation input', () => {
    const graph = new LGraph()
    const slider = new SliderNode()
    const osc = new OscillatorNode()
    graph.add(slider)
    graph.add(osc)
    new GraphCompiler(graph)

    slider.connect(0, osc, 1) // slot 1 = "vol mod"

    expect(slider.getAudioOutput().connect).toHaveBeenCalledWith(osc.getAudioInput(1))
  })
})
