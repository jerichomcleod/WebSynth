import { describe, it, expect, vi } from 'vitest'
import { LGraph } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { DrumSequencerNode } = await import('./DrumSequencerNode')
const { DRUM_MAP } = await import('../drumMap')

interface PartMock {
  callback: (time: number, value: unknown) => void
}

function partOf(roll: InstanceType<typeof DrumSequencerNode>): PartMock {
  return (roll as unknown as { part: PartMock }).part
}

function channelsOf(roll: InstanceType<typeof DrumSequencerNode>) {
  return (roll as unknown as { channels: { name: string; note: number }[] }).channels
}

function makeHeldNoteSinkNode() {
  return { inputs: [], outputs: [], noteOn: vi.fn(), noteOff: vi.fn() }
}

function makeNoteSinkNode() {
  return { inputs: [], outputs: [], noteOn: vi.fn() }
}

function onEvent(channelIndex: number, channelCount: number, velocity: number, durationSteps: number) {
  return { kind: 'on' as const, note: { id: 'hit', note: { note: 'ch', midi: channelCount - channelIndex, frequency: 0 }, startStep: 0, durationSteps, velocity } }
}

function offEvent(channelIndex: number, channelCount: number, velocity: number, durationSteps: number) {
  return { kind: 'off' as const, note: { id: 'hit', note: { note: 'ch', midi: channelCount - channelIndex, frequency: 0 }, startStep: 0, durationSteps, velocity } }
}

describe('DrumSequencerNode', () => {
  it('has one combined notes-typed MIDI output, named per the fixed drum map', () => {
    const roll = new DrumSequencerNode()
    const channels = channelsOf(roll)
    expect(channels.map(c => c.name)).toEqual(DRUM_MAP.map(d => d.name))
    expect(channels.map(c => c.note)).toEqual(DRUM_MAP.map(d => d.note))
    expect(roll.outputs).toHaveLength(1)
    expect(roll.outputs[0].type).toBe('notes')
    expect(roll.outputs[0].name).toBe('midi')
  })

  it('dispatches a hit on the combined output, tagged with that row\'s fixed note number', () => {
    const graph = new LGraph()
    const roll = new DrumSequencerNode()
    graph.add(roll)

    const sink = makeNoteSinkNode()
    const getOutputNodesSpy = vi.spyOn(roll, 'getOutputNodes').mockImplementation((slot: number) => (slot === 0 ? [sink] : []) as never)
    const channels = channelsOf(roll)

    partOf(roll).callback(1.5, onEvent(0, channels.length, 0.9, 4))

    expect(sink.noteOn).toHaveBeenCalledWith(channels[0].note, 0.9, 1.5, expect.any(Number))
    expect(getOutputNodesSpy).toHaveBeenCalledWith(0)
  })

  it('prefers a HeldNoteSink target, dispatching a real on/off pair instead of a fixed-duration hit', () => {
    const graph = new LGraph()
    const roll = new DrumSequencerNode()
    graph.add(roll)

    const sink = makeHeldNoteSinkNode()
    vi.spyOn(roll, 'getOutputNodes').mockImplementation((slot: number) => (slot === 0 ? [sink] : []) as never)
    const channels = channelsOf(roll)

    partOf(roll).callback(1.5, onEvent(0, channels.length, 0.9, 4))
    expect(sink.noteOn).toHaveBeenCalledWith(channels[0].note, 0.9, 1.5)

    partOf(roll).callback(2.0, offEvent(0, channels.length, 0.9, 4))
    expect(sink.noteOff).toHaveBeenCalledWith(channels[0].note, 2.0)
  })

  it('ignores a hit whose row index does not resolve to a known channel', () => {
    const graph = new LGraph()
    const roll = new DrumSequencerNode()
    graph.add(roll)

    const sink = makeNoteSinkNode()
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([sink] as never)
    const channels = channelsOf(roll)

    expect(() => partOf(roll).callback(0, onEvent(channels.length + 5, channels.length, 0.5, 1))).not.toThrow()
    expect(sink.noteOn).not.toHaveBeenCalled()
  })

  it('ignores connected nodes that are not note sinks', () => {
    const graph = new LGraph()
    const roll = new DrumSequencerNode()
    graph.add(roll)

    const notASink = { inputs: [], outputs: [] }
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([notASink] as never)
    const channels = channelsOf(roll)

    expect(() => partOf(roll).callback(0, onEvent(0, channels.length, 0.5, 1))).not.toThrow()
  })

  it('wires the velocity widget to the embedded editor\'s default velocity', () => {
    const roll = new DrumSequencerNode()
    const editor = (roll as unknown as { editor: { setDefaultVelocity: ReturnType<typeof vi.fn> } }).editor
    vi.spyOn(editor, 'setDefaultVelocity')
    roll.widgets!.find(w => w.name === 'velocity')!.callback!(0.3)
    expect(editor.setDefaultVelocity).toHaveBeenCalledWith(0.3)
  })

  it('has no bpm or play/stop widgets of its own — those are global now', () => {
    const roll = new DrumSequencerNode()
    expect(roll.widgets!.find(w => w.name === 'bpm')).toBeUndefined()
    expect(roll.widgets!.find(w => w.name === 'play / stop')).toBeUndefined()
  })

  it('resizing bars rebuilds the pattern, dropping notes that no longer fit', () => {
    const roll = new DrumSequencerNode()
    const pattern = (roll as unknown as { pattern: { bars: number; stepsPerBar: number } }).pattern
    const total = pattern.bars * pattern.stepsPerBar

    ;(roll as unknown as { pattern: unknown }).pattern = {
      ...pattern,
      notes: [{ id: 'keep', note: { note: 'ch', midi: 1, frequency: 0 }, startStep: 0, durationSteps: 1, velocity: 0.5 }],
    }

    roll.widgets!.find(w => w.name === 'bars')!.callback!(1)
    const resized = (roll as unknown as { pattern: { bars: number; stepsPerBar: number; notes: unknown[] } }).pattern
    expect(resized.bars).toBe(1)
    expect(resized.stepsPerBar * resized.bars).toBeLessThan(total)
    expect(resized.notes).toHaveLength(1)
  })

  it('changing resolution clears the pattern and rebuilds the grid width', () => {
    const roll = new DrumSequencerNode()
    const before = (roll as unknown as { pattern: { stepsPerBar: number; notes: unknown[] } }).pattern

    roll.widgets!.find(w => w.name === 'resolution')!.callback!('32nd')
    const after = (roll as unknown as { pattern: { stepsPerBar: number; notes: unknown[] } }).pattern

    expect(after.stepsPerBar).toBeGreaterThan(before.stepsPerBar)
    expect(after.notes).toHaveLength(0)
  })

  it('toggles the part\'s own loop flag from the loop widget', () => {
    const roll = new DrumSequencerNode()
    roll.widgets!.find(w => w.name === 'loop')!.callback!(false)
    const part = (roll as unknown as { part: { loop: boolean } }).part
    expect(part.loop).toBe(false)
  })

  it('clears its pattern when the global time signature changes, and stops listening once removed', async () => {
    const { notifyGlobalTimeSignatureChange } = await import('../sequencerSync')
    const roll = new DrumSequencerNode()
    ;(roll as unknown as { pattern: { notes: unknown[] } }).pattern.notes.push({
      id: 'n', note: { note: 'ch', midi: 1, frequency: 0 }, startStep: 0, durationSteps: 1, velocity: 0.5,
    })

    notifyGlobalTimeSignatureChange()
    expect((roll as unknown as { pattern: { notes: unknown[] } }).pattern.notes).toHaveLength(0)

    roll.onRemoved!()
    ;(roll as unknown as { pattern: { notes: unknown[] } }).pattern.notes.push({
      id: 'n2', note: { note: 'ch', midi: 1, frequency: 0 }, startStep: 0, durationSteps: 1, velocity: 0.5,
    })
    notifyGlobalTimeSignatureChange()
    expect((roll as unknown as { pattern: { notes: unknown[] } }).pattern.notes).toHaveLength(1)
  })

  it('round-trips its pattern through onSerialize/onConfigure', () => {
    const saved = new DrumSequencerNode()
    const channels = channelsOf(saved)
    const pattern = { bars: 2, stepsPerBar: 16, notes: [{ id: 'n1', note: { note: 'ch', midi: channels.length, frequency: 0 }, startStep: 1, durationSteps: 2, velocity: 0.6 }] }
    ;(saved as unknown as { pattern: unknown }).pattern = pattern

    const info: Record<string, unknown> = {}
    saved.onSerialize!(info as never)

    const loaded = new DrumSequencerNode()
    loaded.onConfigure!(info as never)

    expect((loaded as unknown as { pattern: unknown }).pattern).toEqual(pattern)
  })

  it('grows the embedded roll\'s height when the node is resized bigger', () => {
    const roll = new DrumSequencerNode()
    const editorEl = (roll as unknown as { editorEl: HTMLElement }).editorEl
    roll.onResize([580, 400])
    const smallHeight = parseFloat(editorEl.style.height)

    roll.onResize([580, 800])
    const bigHeight = parseFloat(editorEl.style.height)

    expect(bigHeight).toBeGreaterThan(smallHeight)
  })
})
