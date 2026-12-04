import { describe, it, expect, vi } from 'vitest'
import { LGraph } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { PianoRollNode } = await import('./PianoRollNode')

interface PartMock {
  callback: (time: number, value: unknown) => void
}

function partOf(roll: InstanceType<typeof PianoRollNode>): PartMock {
  return (roll as unknown as { part: PartMock }).part
}

function makeNoteSinkNode() {
  return { inputs: [], outputs: [], noteOn: vi.fn() }
}

function makeHeldNoteSinkNode() {
  return { inputs: [], outputs: [], noteOn: vi.fn(), noteOff: vi.fn() }
}

function onEventOf(note: { frequency: number }, velocity: number, durationSteps: number) {
  return { kind: 'on' as const, note: { note, velocity, durationSteps } }
}

describe('PianoRollNode', () => {
  it('dispatches a scheduled note to every connected NoteSink node', () => {
    const graph = new LGraph()
    const roll = new PianoRollNode()
    graph.add(roll)

    const sinkA = makeNoteSinkNode()
    const sinkB = makeNoteSinkNode()
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([sinkA, sinkB] as never)

    partOf(roll).callback(1.5, onEventOf({ frequency: 440 }, 0.9, 4))

    expect(sinkA.noteOn).toHaveBeenCalledWith(440, 0.9, 1.5, expect.any(Number))
    expect(sinkB.noteOn).toHaveBeenCalledWith(440, 0.9, 1.5, expect.any(Number))
  })

  it('ignores connected nodes that are not NoteSinks', () => {
    const graph = new LGraph()
    const roll = new PianoRollNode()
    graph.add(roll)

    const notASink = { inputs: [], outputs: [] }
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([notASink] as never)

    expect(() => partOf(roll).callback(0, onEventOf({ frequency: 220 }, 0.5, 1))).not.toThrow()
  })

  it('dispatches a real on/off pair to a connected HeldNoteSink instead of one fixed-duration hit', () => {
    const graph = new LGraph()
    const roll = new PianoRollNode()
    graph.add(roll)

    const sink = makeHeldNoteSinkNode()
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([sink] as never)

    partOf(roll).callback(1.5, { kind: 'on', note: { note: { frequency: 330 }, velocity: 0.7, durationSteps: 4 } })
    expect(sink.noteOn).toHaveBeenCalledWith(330, 0.7, 1.5)
    expect(sink.noteOff).not.toHaveBeenCalled()

    partOf(roll).callback(2.5, { kind: 'off', note: { note: { frequency: 330 }, velocity: 0.7, durationSteps: 4 } })
    expect(sink.noteOff).toHaveBeenCalledWith(330, 2.5)
  })

  it('wires the velocity widget to the piano roll editor\'s default velocity', () => {
    const roll = new PianoRollNode()
    const editor = (roll as unknown as { editor: { setDefaultVelocity: ReturnType<typeof vi.fn> } }).editor
    vi.spyOn(editor, 'setDefaultVelocity')
    roll.widgets!.find(w => w.name === 'velocity')!.callback!(0.3)
    expect(editor.setDefaultVelocity).toHaveBeenCalledWith(0.3)
  })

  it('wires the swing widget to the shared transport', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()

    const roll = new PianoRollNode()
    roll.widgets!.find(w => w.name === 'swing')!.callback!(0.4)

    expect(transport.swing).toBe(0.4)
  })

  it('has no bpm or play/stop widgets of its own — those are global now', () => {
    const roll = new PianoRollNode()
    expect(roll.widgets!.find(w => w.name === 'bpm')).toBeUndefined()
    expect(roll.widgets!.find(w => w.name === 'play / stop')).toBeUndefined()
  })

  it('resizing bars rebuilds the pattern, dropping notes that no longer fit', () => {
    const roll = new PianoRollNode()
    const pattern = (roll as unknown as { pattern: { bars: number; stepsPerBar: number } }).pattern
    const total = pattern.bars * pattern.stepsPerBar

    ;(roll as unknown as { pattern: unknown }).pattern = {
      ...pattern,
      notes: [{ id: 'keep', note: { note: 'C4', midi: 60, frequency: 261.63 }, startStep: 0, durationSteps: 1, velocity: 0.5 }],
    }

    roll.widgets!.find(w => w.name === 'bars')!.callback!(1)
    const resized = (roll as unknown as { pattern: { bars: number; stepsPerBar: number; notes: unknown[] } }).pattern
    expect(resized.bars).toBe(1)
    expect(resized.stepsPerBar * resized.bars).toBeLessThan(total)
    expect(resized.notes).toHaveLength(1)
  })

  it('changing resolution clears the pattern and rebuilds the grid width', () => {
    const roll = new PianoRollNode()
    const before = (roll as unknown as { pattern: { stepsPerBar: number; notes: unknown[] } }).pattern

    roll.widgets!.find(w => w.name === 'resolution')!.callback!('8th')
    const after = (roll as unknown as { pattern: { stepsPerBar: number; notes: unknown[] } }).pattern

    expect(after.stepsPerBar).toBeLessThan(before.stepsPerBar)
    expect(after.notes).toHaveLength(0)
  })

  it('toggles the part\'s own loop flag from the loop widget', () => {
    const roll = new PianoRollNode()
    roll.widgets!.find(w => w.name === 'loop')!.callback!(false)
    const part = (roll as unknown as { part: { loop: boolean } }).part
    expect(part.loop).toBe(false)
  })

  it('is idempotent: repeated onResize calls with the same size settle to the same height, not growing each time', () => {
    const roll = new PianoRollNode()
    const editorEl = (roll as unknown as { editorEl: HTMLElement }).editorEl
    roll.onResize([580, 440])
    const first = editorEl.style.height
    roll.onResize([580, 440])
    roll.onResize([580, 440])
    expect(editorEl.style.height).toBe(first)
  })

  it("grows the embedded roll's height when the node is resized bigger", () => {
    const roll = new PianoRollNode()
    const editorEl = (roll as unknown as { editorEl: HTMLElement }).editorEl
    roll.onResize([580, 440])
    const smallHeight = parseFloat(editorEl.style.height)

    roll.onResize([580, 800])
    const bigHeight = parseFloat(editorEl.style.height)

    expect(bigHeight).toBeGreaterThan(smallHeight)
  })

  it('round-trips its pattern and octave range through onSerialize/onConfigure', () => {
    const saved = new PianoRollNode()
    ;(saved as unknown as { minOctave: number }).minOctave = 2
    ;(saved as unknown as { maxOctave: number }).maxOctave = 6
    const pattern = { bars: 2, stepsPerBar: 16, notes: [{ id: 'n1', note: { note: 'C4', midi: 60, frequency: 261.63 }, startStep: 3, durationSteps: 2, velocity: 0.6 }] }
    ;(saved as unknown as { pattern: unknown }).pattern = pattern

    const info: Record<string, unknown> = {}
    saved.onSerialize!(info as never)

    const loaded = new PianoRollNode()
    const keySelector = (loaded as unknown as { keySelector: { setOctaveRange: ReturnType<typeof vi.fn> } }).keySelector
    vi.spyOn(keySelector, 'setOctaveRange')
    loaded.onConfigure!(info as never)

    expect((loaded as unknown as { pattern: unknown }).pattern).toEqual(pattern)
    expect((loaded as unknown as { minOctave: number }).minOctave).toBe(2)
    expect((loaded as unknown as { maxOctave: number }).maxOctave).toBe(6)
    expect(keySelector.setOctaveRange).toHaveBeenCalledWith(2, 6)
  })
})
