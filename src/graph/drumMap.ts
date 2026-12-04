/**
 * Fixed, shared percussion note-number map (General-MIDI-ish), used by both
 * Drum Sequencer (to tag each row's note-on/off with the right number on its
 * one combined MIDI output) and Drum Rack (to demux that same number back
 * into the matching channel's trigger output) — fixed rather than a
 * per-channel tunable field, so the two nodes always agree on which number
 * means which drum with nothing to keep in sync by hand.
 */
export interface DrumMapEntry {
  readonly name: string
  readonly note: number
}

export const DRUM_MAP: readonly DrumMapEntry[] = [
  { name: 'Kick', note: 36 },
  { name: 'Snare', note: 38 },
  { name: 'Clap', note: 39 },
  { name: 'Cl Hat', note: 42 },
  { name: 'Op Hat', note: 46 },
  { name: 'Lo Tom', note: 45 },
  { name: 'Mid Tom', note: 47 },
  { name: 'Hi Tom', note: 50 },
]
