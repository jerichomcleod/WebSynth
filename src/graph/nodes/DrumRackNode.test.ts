import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { DrumRackNode } = await import('./DrumRackNode')
const { DRUM_MAP } = await import('../drumMap')

describe('DrumRackNode', () => {
  it('is a pure MIDI router: one midi input, no audio in or out', () => {
    const rack = new DrumRackNode()
    expect(rack.inputs.filter(i => i.type === 'notes')).toHaveLength(1)
    expect(rack.inputs[0].name).toBe('midi')
    expect(rack.outputs.some(o => o.type === 'audio')).toBe(false)
    expect((rack as unknown as { getAudioOutput?: unknown }).getAudioOutput).toBeUndefined()
  })

  it('exposes a level-mod input per channel, named and aligned to its own level widget', () => {
    const rack = new DrumRackNode()
    const levelInputs = rack.inputs.filter(i => i.name.startsWith('level '))
    expect(levelInputs).toHaveLength(DRUM_MAP.length)
    expect(levelInputs[0].widget?.name).toBe('level Kick')
    expect(levelInputs[7].widget?.name).toBe('level Hi Tom')
  })

  it('exposes one trigger output per drum, in the fixed drum-map order, and no others', () => {
    const rack = new DrumRackNode()
    expect(rack.outputs.map(o => o.name)).toEqual(DRUM_MAP.map(d => `${d.name.toLowerCase()} trig`))
  })

  it('demuxes an incoming held note-on/off by its fixed note number to the matching trigger output', () => {
    const rack = new DrumRackNode()
    const snareSink = { noteOn: vi.fn(), noteOff: vi.fn() }
    const kickSink = { noteOn: vi.fn(), noteOff: vi.fn() }
    const snareSlot = DRUM_MAP.findIndex(d => d.name === 'Snare')
    const kickSlot = DRUM_MAP.findIndex(d => d.name === 'Kick')
    vi.spyOn(rack, 'getOutputNodes').mockImplementation((slot: number) => {
      if (slot === snareSlot) return [snareSink] as never
      if (slot === kickSlot) return [kickSink] as never
      return []
    })

    rack.noteOn(38, 0.9, 1.5) // Snare's fixed note number
    expect(snareSink.noteOn).toHaveBeenCalledWith(38, 0.9 * 0.8, 1.5)
    expect(kickSink.noteOn).not.toHaveBeenCalled()

    rack.noteOff(38, 2.0)
    expect(snareSink.noteOff).toHaveBeenCalledWith(38, 2.0)
  })

  it("scales the dispatched velocity by that channel's level widget", () => {
    const rack = new DrumRackNode()
    const kickSink = { noteOn: vi.fn(), noteOff: vi.fn() }
    const kickSlot = DRUM_MAP.findIndex(d => d.name === 'Kick')
    vi.spyOn(rack, 'getOutputNodes').mockImplementation((slot: number) => (slot === kickSlot ? [kickSink] as never : []))

    rack.widgets!.find(w => w.name === 'level Kick')!.callback!(0.25)
    rack.noteOn(36, 1, 0)
    expect(kickSink.noteOn).toHaveBeenCalledWith(36, 0.25, 0)
  })

  it('falls back to a fixed one-shot duration for a plain NoteSink trigger target', () => {
    const rack = new DrumRackNode()
    const oneShotSink = { noteOn: vi.fn() }
    const kickSlot = DRUM_MAP.findIndex(d => d.name === 'Kick')
    vi.spyOn(rack, 'getOutputNodes').mockImplementation((slot: number) => (slot === kickSlot ? [oneShotSink] as never : []))

    rack.noteOn(36, 0.7, 3.0) // Kick's fixed note number
    expect(oneShotSink.noteOn).toHaveBeenCalledWith(36, 0.7 * 0.8, 3.0, expect.any(Number))
  })

  it('ignores a note number that matches no drum', () => {
    const rack = new DrumRackNode()
    const sink = { noteOn: vi.fn(), noteOff: vi.fn() }
    vi.spyOn(rack, 'getOutputNodes').mockReturnValue([sink] as never)
    rack.noteOn(999, 1, 0)
    expect(sink.noteOn).not.toHaveBeenCalled()
  })
})
