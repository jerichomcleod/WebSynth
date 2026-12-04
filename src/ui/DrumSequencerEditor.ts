import type { Pattern, NoteEvent } from '../types'
import { PianoRollEditor, type PatternChangeCallback } from './PianoRollEditor'

export interface DrumChannel {
  name: string
  /** Fixed percussion note number (see drumMap.ts) — not a tunable Hz value. */
  note: number
}

/**
 * A fixed-row step grid for percussion, reusing PianoRollEditor's grid/drag
 * mechanics (place a hit by click-drag for its gate length, drag its edge
 * to resize, click to remove) instead of reimplementing them — the only
 * real difference from a piano roll is *what a row means*: a fixed drum
 * channel, not a pitch on a chromatic scale. So channels are fed in as
 * pseudo-notes (`midi` used only for row ordering, `frequency` repurposed to
 * carry each channel's fixed percussion note number rather than a real
 * pitch — `frequencyUnit: ''` keeps the row tooltip from mislabeling it as
 * Hz) and the octave +/- controls — meaningless for a fixed channel count —
 * are hidden rather than wired to anything.
 */
export class DrumSequencerEditor {
  private readonly roll: PianoRollEditor
  private channels: DrumChannel[] = []

  constructor(container: HTMLElement) {
    this.roll = new PianoRollEditor(container, { showOctaveControls: false, frequencyUnit: '' })
  }

  setOnPatternChange(cb: PatternChangeCallback): void {
    this.roll.setOnPatternChange(cb)
  }

  setDefaultVelocity(v: number): void {
    this.roll.setDefaultVelocity(v)
  }

  setChannels(channels: DrumChannel[]): void {
    this.channels = channels
    this.roll.setNotes(channels.map((ch, i) => this.toNoteEvent(ch, i)))
  }

  setPattern(pattern: Pattern): void {
    this.roll.setPattern(pattern)
  }

  getPattern(): Pattern | null {
    return this.roll.getPattern()
  }

  mount(): void {
    this.roll.mount()
  }

  private toNoteEvent(ch: DrumChannel, index: number): NoteEvent {
    // Sorted by descending `midi` inside PianoRollEditor.setNotes — assigning
    // it in reverse index order keeps channel 0 pinned to the top row.
    return { note: ch.name, midi: this.channels.length - index, frequency: ch.note }
  }
}
