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

describe('PianoRollNode', () => {
  it('dispatches a scheduled note to every connected NoteSink node', () => {
    const graph = new LGraph()
    const roll = new PianoRollNode()
    graph.add(roll)

    const sinkA = makeNoteSinkNode()
    const sinkB = makeNoteSinkNode()
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([sinkA, sinkB] as never)

    partOf(roll).callback(1.5, { note: { frequency: 440 }, velocity: 0.9, durationSteps: 4 })

    expect(sinkA.noteOn).toHaveBeenCalledWith(440, 0.9, 1.5, expect.any(Number))
    expect(sinkB.noteOn).toHaveBeenCalledWith(440, 0.9, 1.5, expect.any(Number))
  })

  it('ignores connected nodes that are not NoteSinks', () => {
    const graph = new LGraph()
    const roll = new PianoRollNode()
    graph.add(roll)

    const notASink = { inputs: [], outputs: [] }
    vi.spyOn(roll, 'getOutputNodes').mockReturnValue([notASink] as never)

    expect(() => partOf(roll).callback(0, { note: { frequency: 220 }, velocity: 0.5, durationSteps: 1 })).not.toThrow()
  })

  it('wires the velocity widget to the piano roll editor\'s default velocity', () => {
    const roll = new PianoRollNode()
    const editor = (roll as unknown as { editor: { setDefaultVelocity: ReturnType<typeof vi.fn> } }).editor
    vi.spyOn(editor, 'setDefaultVelocity')
    roll.widgets!.find(w => w.name === 'velocity')!.callback!(0.3)
    expect(editor.setDefaultVelocity).toHaveBeenCalledWith(0.3)
  })

  it('wires swing and bpm widgets to the shared transport', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()

    const roll = new PianoRollNode()
    roll.widgets!.find(w => w.name === 'swing')!.callback!(0.4)
    roll.widgets!.find(w => w.name === 'bpm')!.callback!(140)

    expect(transport.swing).toBe(0.4)
    expect(transport.bpm.value).toBe(140)
  })

  it('toggles transport start/stop from the play/stop button', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()

    const roll = new PianoRollNode()
    const playButton = roll.widgets!.find(w => w.name === 'play / stop')!

    playButton.callback!(undefined)
    expect(transport.start).toHaveBeenCalled()

    ;(transport as unknown as { state: string }).state = 'started'
    playButton.callback!(undefined)
    expect(transport.stop).toHaveBeenCalled()
  })
})
