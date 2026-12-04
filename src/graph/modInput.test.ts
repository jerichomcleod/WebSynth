import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

const { InputMap, addPolledMod } = await import('./modInput')
const { LGraphNode } = await import('@comfyorg/litegraph')

function makeNode() {
  return new LGraphNode('Test')
}

describe('InputMap', () => {
  it('resolves slots by the node\'s actual input position, not call order, so a plain addInput in between stays aligned', () => {
    const node = makeNode()
    const inputMap = new InputMap(node)
    const audioTarget = {}
    inputMap.add('audio', 'audio', audioTarget as never)
    node.addInput('gate', 'notes') // a plain, non-InputMap input in between
    const modTarget = {}
    inputMap.add('mod', 'audio,cv', modTarget as never, 'widget')

    expect(inputMap.resolve(0)).toBe(audioTarget)
    expect(inputMap.resolve(2)).toBe(modTarget)
    expect(node.inputs[2].widget?.name).toBe('widget')
  })
})

describe('addPolledMod', () => {
  // A single shared fake-timer session for the whole block: addPolledMod's
  // poll loop is a module-level singleton interval, started once on first
  // use — resetting fake timers between tests would tear down that same
  // interval the earlier test started, leaving later tests' advanceTimers
  // calls ticking a clock nothing is actually listening to.
  beforeAll(() => vi.useFakeTimers())
  afterAll(() => vi.useRealTimers())

  it('wires a mod input and applies the widget-set base value immediately via the caller\'s own apply call', () => {
    const node = makeNode()
    const inputMap = new InputMap(node)
    const apply = vi.fn()
    const mod = addPolledMod(inputMap, 'decay mod', 'decay', 2, () => {})
    apply(mod.signal.value)
    expect(apply).toHaveBeenCalledWith(2)
    expect(node.inputs[0].widget?.name).toBe('decay')
    mod.dispose()
  })

  it('polls the signal\'s own (possibly wired) output and re-applies it whenever it changes', () => {
    const node = makeNode()
    const inputMap = new InputMap(node)
    const apply = vi.fn()
    const mod = addPolledMod(inputMap, 'decay mod', 'decay', 2, apply)

    // Simulate a connection summing a modulation value into the signal —
    // the analyser mock's getValue() is what the poll loop actually reads.
    const analyser = (mod.signal as unknown as { connect: ReturnType<typeof vi.fn> }).connect.mock.calls[0][0]
    analyser.getValue.mockReturnValue(new Float32Array([5]))

    vi.advanceTimersByTime(50)
    expect(apply).toHaveBeenCalledWith(5)

    apply.mockClear()
    vi.advanceTimersByTime(50)
    expect(apply).not.toHaveBeenCalled() // unchanged value, no redundant re-apply

    mod.dispose()
  })

  it('stops polling once disposed', () => {
    const node = makeNode()
    const inputMap = new InputMap(node)
    const apply = vi.fn()
    const mod = addPolledMod(inputMap, 'decay mod', 'decay', 2, apply)
    const analyser = (mod.signal as unknown as { connect: ReturnType<typeof vi.fn> }).connect.mock.calls[0][0]
    mod.dispose()

    analyser.getValue.mockReturnValue(new Float32Array([9]))
    vi.advanceTimersByTime(200)
    expect(apply).not.toHaveBeenCalled()
  })
})
