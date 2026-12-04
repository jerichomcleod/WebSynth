import { describe, it, expect, vi } from 'vitest'
import { DrumSequencerEditor, type DrumChannel } from './DrumSequencerEditor'

const CHANNELS: DrumChannel[] = [
  { name: 'Kick', note: 36 },
  { name: 'Snare', note: 38 },
  { name: 'Clap', note: 39 },
]

function makeContainer(): HTMLElement {
  const div = document.createElement('div')
  document.body.appendChild(div)
  return div
}

function makeEditor(): { editor: DrumSequencerEditor; container: HTMLElement } {
  const container = makeContainer()
  const editor = new DrumSequencerEditor(container)
  editor.mount()
  editor.setChannels(CHANNELS)
  return { editor, container }
}

describe('DrumSequencerEditor', () => {
  it('hides the octave +/- controls, unlike a full piano roll', () => {
    const { container } = makeEditor()
    expect(container.querySelectorAll('.pre-oct-bar')).toHaveLength(0)
  })

  it('renders one row per channel, in the given order top-to-bottom', () => {
    const { container } = makeEditor()
    const labels = Array.from(container.querySelectorAll('.pre-key-label')).map(el => el.textContent?.trim())
    expect(labels).toEqual(['Kick', 'Snare', 'Clap'])
  })

  it('round-trips a pattern through setPattern/getPattern', () => {
    const { editor } = makeEditor()
    const pattern = { bars: 2, stepsPerBar: 16, notes: [] }
    editor.setPattern(pattern)
    expect(editor.getPattern()).toEqual(pattern)
  })

  it('forwards setDefaultVelocity to the wrapped piano roll', () => {
    const { editor } = makeEditor()
    const roll = (editor as unknown as { roll: { setDefaultVelocity: ReturnType<typeof vi.fn> } }).roll
    vi.spyOn(roll, 'setDefaultVelocity')
    editor.setDefaultVelocity(0.4)
    expect(roll.setDefaultVelocity).toHaveBeenCalledWith(0.4)
  })

  it('forwards setOnPatternChange to the wrapped piano roll', () => {
    const { editor } = makeEditor()
    const roll = (editor as unknown as { roll: { setOnPatternChange: ReturnType<typeof vi.fn> } }).roll
    vi.spyOn(roll, 'setOnPatternChange')
    const cb = vi.fn()
    editor.setOnPatternChange(cb)
    expect(roll.setOnPatternChange).toHaveBeenCalledWith(cb)
  })
})
