import { describe, it, expect, beforeEach, vi } from 'vitest'
import { LGraph, LiteGraph, type LGraphCanvas } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

const { OscillatorNode } = await import('./nodes/OscillatorNode')
const { buildNodePanel } = await import('./NodePanel')

LiteGraph.registerNodeType('source/oscillator', OscillatorNode)

const NODE_TYPE_DATA = 'application/x-websynth-node-type'

function makeFakeCanvas(rect: { left: number; top: number; width: number; height: number }) {
  const canvasEl = document.createElement('canvas')
  canvasEl.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => '' })
  return {
    canvasEl,
    fake: {
      ds: { offset: [0, 0], scale: 1 },
      canvas: canvasEl,
    } as unknown as LGraphCanvas,
  }
}

function makeDataTransfer(initial: Record<string, string> = {}) {
  const store = { ...initial }
  return {
    getData: (k: string) => store[k] ?? '',
    setData: (k: string, v: string) => { store[k] = v },
    get types() { return Object.keys(store) },
    dropEffect: 'none',
    effectAllowed: 'none',
  }
}

function dispatchDrag(target: EventTarget, type: string, dataTransfer: ReturnType<typeof makeDataTransfer>, point = { clientX: 0, clientY: 0 }): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer, configurable: true })
  Object.defineProperty(event, 'clientX', { value: point.clientX, configurable: true })
  Object.defineProperty(event, 'clientY', { value: point.clientY, configurable: true })
  target.dispatchEvent(event)
  return event
}

describe('NodePanel', () => {
  let container: HTMLElement
  let graph: LGraph

  beforeEach(() => {
    container = document.createElement('div')
    graph = new LGraph()
  })

  it('adds a node at the viewport center on click', () => {
    const { fake } = makeFakeCanvas({ left: 0, top: 0, width: 200, height: 100 })
    buildNodePanel(container, graph, fake)

    const btn = Array.from(container.querySelectorAll('button')).find(b => b.textContent === 'Oscillator')!
    btn.click()

    expect(graph._nodes).toHaveLength(1)
    const node = graph._nodes[0]
    expect(node.pos[0] + (node.size?.[0] ?? 0) / 2).toBeCloseTo(100)
    expect(node.pos[1] + (node.size?.[1] ?? 0) / 2).toBeCloseTo(50)
  })

  it('marks each node button draggable and tags dragstart with its node type', () => {
    const { fake } = makeFakeCanvas({ left: 0, top: 0, width: 200, height: 100 })
    buildNodePanel(container, graph, fake)

    const btn = Array.from(container.querySelectorAll('button')).find(b => b.textContent === 'Oscillator')!
    expect(btn.draggable).toBe(true)

    const dataTransfer = makeDataTransfer()
    dispatchDrag(btn, 'dragstart', dataTransfer)
    expect(dataTransfer.getData(NODE_TYPE_DATA)).toBe('source/oscillator')
  })

  it('drops a dragged node at the cursor position, not the viewport center', () => {
    const { fake, canvasEl } = makeFakeCanvas({ left: 20, top: 10, width: 200, height: 100 })
    buildNodePanel(container, graph, fake)

    const dataTransfer = makeDataTransfer({ [NODE_TYPE_DATA]: 'source/oscillator' })
    dispatchDrag(canvasEl, 'drop', dataTransfer, { clientX: 120, clientY: 60 })

    expect(graph._nodes).toHaveLength(1)
    const node = graph._nodes[0]
    // Drop point (120,60) minus rect origin (20,10) = graph-space (100,50) at scale 1.
    expect(node.pos[0] + (node.size?.[0] ?? 0) / 2).toBeCloseTo(100)
    expect(node.pos[1] + (node.size?.[1] ?? 0) / 2).toBeCloseTo(50)
  })

  it('ignores a drop that carries no recognized node-type data', () => {
    const { fake, canvasEl } = makeFakeCanvas({ left: 0, top: 0, width: 200, height: 100 })
    buildNodePanel(container, graph, fake)

    dispatchDrag(canvasEl, 'drop', makeDataTransfer())
    expect(graph._nodes).toHaveLength(0)
  })

  it('allows the drop by calling preventDefault on dragover only when node-type data is present', () => {
    const { fake, canvasEl } = makeFakeCanvas({ left: 0, top: 0, width: 200, height: 100 })
    buildNodePanel(container, graph, fake)

    const withData = dispatchDrag(canvasEl, 'dragover', makeDataTransfer({ [NODE_TYPE_DATA]: 'source/oscillator' }))
    expect(withData.defaultPrevented).toBe(true)

    const withoutData = dispatchDrag(canvasEl, 'dragover', makeDataTransfer())
    expect(withoutData.defaultPrevented).toBe(false)
  })
})
