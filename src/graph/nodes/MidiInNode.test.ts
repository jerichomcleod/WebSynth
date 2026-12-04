import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { MidiInNode } = await import('./MidiInNode')

function makeFakeMidiAccess(input: { onmidimessage: ((e: unknown) => void) | null }) {
  return { inputs: new Map([['id1', input]]), onstatechange: null }
}

function makeNoteSinkNode() {
  return { inputs: [], outputs: [], noteOn: vi.fn() }
}

function makeHeldNoteSinkNode() {
  return { inputs: [], outputs: [], noteOn: vi.fn(), noteOff: vi.fn() }
}

describe('MidiInNode', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports no MIDI support when the browser lacks the API', async () => {
    vi.stubGlobal('navigator', { requestMIDIAccess: undefined })
    const node = new MidiInNode()
    await Promise.resolve()
    const status = node.widgets!.find(w => w.name === 'status')!
    expect(status.value).toBe('Web MIDI not supported')
  })

  it('dispatches a note-on message to connected NoteSink nodes', async () => {
    const fakeInput: { onmidimessage: ((e: unknown) => void) | null } = { onmidimessage: null }
    vi.stubGlobal('navigator', {
      requestMIDIAccess: vi.fn().mockResolvedValue(makeFakeMidiAccess(fakeInput)),
    })

    const node = new MidiInNode()
    await Promise.resolve()
    await Promise.resolve()

    const sink = makeNoteSinkNode()
    vi.spyOn(node, 'getOutputNodes').mockReturnValue([sink] as never)

    fakeInput.onmidimessage!({ data: new Uint8Array([0x90, 69, 100]) }) // A4, velocity 100

    expect(sink.noteOn).toHaveBeenCalledWith(440, 100 / 127, expect.any(Number), 2)
  })

  it('ignores note-on with velocity 0 (treated as note-off) and non-note-on statuses', async () => {
    const fakeInput: { onmidimessage: ((e: unknown) => void) | null } = { onmidimessage: null }
    vi.stubGlobal('navigator', {
      requestMIDIAccess: vi.fn().mockResolvedValue(makeFakeMidiAccess(fakeInput)),
    })

    const node = new MidiInNode()
    await Promise.resolve()
    await Promise.resolve()

    const sink = makeNoteSinkNode()
    vi.spyOn(node, 'getOutputNodes').mockReturnValue([sink] as never)

    fakeInput.onmidimessage!({ data: new Uint8Array([0x90, 69, 0]) }) // note-on, velocity 0
    fakeInput.onmidimessage!({ data: new Uint8Array([0x80, 69, 64]) }) // note-off

    expect(sink.noteOn).not.toHaveBeenCalled()
  })

  it('dispatches real note-on/note-off pairs to a connected HeldNoteSink, honoring both 0x80 and velocity-0 0x90 as note-off', async () => {
    const fakeInput: { onmidimessage: ((e: unknown) => void) | null } = { onmidimessage: null }
    vi.stubGlobal('navigator', {
      requestMIDIAccess: vi.fn().mockResolvedValue(makeFakeMidiAccess(fakeInput)),
    })

    const node = new MidiInNode()
    await Promise.resolve()
    await Promise.resolve()

    const sink = makeHeldNoteSinkNode()
    vi.spyOn(node, 'getOutputNodes').mockReturnValue([sink] as never)

    fakeInput.onmidimessage!({ data: new Uint8Array([0x90, 69, 100]) }) // A4 on, velocity 100
    expect(sink.noteOn).toHaveBeenCalledWith(440, 100 / 127, expect.any(Number))

    fakeInput.onmidimessage!({ data: new Uint8Array([0x80, 69, 64]) }) // A4 off (0x80)
    expect(sink.noteOff).toHaveBeenCalledWith(440, expect.any(Number))

    fakeInput.onmidimessage!({ data: new Uint8Array([0x90, 69, 0]) }) // A4 off (velocity-0 note-on)
    expect(sink.noteOff).toHaveBeenCalledTimes(2)
  })
})
