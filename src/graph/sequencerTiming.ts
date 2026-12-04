import * as Tone from 'tone'

/** Grid resolutions offered per-sequencer, as how many grid steps make up one quarter-note beat. */
export const RESOLUTIONS = [
  { label: '8th', stepsPerBeat: 2 },
  { label: '16th', stepsPerBeat: 4 },
  { label: '32nd', stepsPerBeat: 8 },
] as const

export const RESOLUTION_LABELS = RESOLUTIONS.map(r => r.label)

export function stepsPerBeatForLabel(label: string): number {
  return RESOLUTIONS.find(r => r.label === label)?.stepsPerBeat ?? 4
}

export function labelForStepsPerBeat(stepsPerBeat: number): string {
  return RESOLUTIONS.find(r => r.stepsPerBeat === stepsPerBeat)?.label ?? '16th'
}

/**
 * A grid step's position as an absolute tick offset from the start of the
 * pattern, in Tone's own tick-time notation ("<n>i"). Ticks are the
 * Transport's fundamental clock unit — independent of the current BPM (so a
 * tempo change never retimes already-scheduled events) and, unlike the
 * "bars:beats:sixteenths" notation this replaces, independent of the
 * current time signature too (no "N beats per bar" grouping assumption).
 * The only thing that varies per sequencer is how many ticks one grid step
 * spans, from its own chosen resolution.
 */
export function stepTime(step: number, stepsPerBeat: number): string {
  const ticksPerStep = Tone.getTransport().PPQ / stepsPerBeat
  return `${Math.round(step * ticksPerStep)}i`
}

/** The real-time duration of a span of grid steps, at the current tempo. */
export function stepsDurationSeconds(steps: number, stepsPerBeat: number): number {
  return Tone.Time(stepTime(steps, stepsPerBeat)).toSeconds()
}

/** Total grid columns for one bar, from the global beats-per-bar and this sequencer's own resolution. */
export function stepsPerBar(stepsPerBeat: number): number {
  const beatsPerBar = Tone.getTransport().timeSignature as number
  return beatsPerBar * stepsPerBeat
}
