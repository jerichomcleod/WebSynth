import type { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import type { InputNode } from 'tone'

/**
 * Socket type for a pure control-rate source (Knob, Slider, LFO, Sample &
 * Hold, Automation Pad) — distinct from 'audio' so litegraph's own
 * connection validation refuses to wire one straight into an audio-chain
 * input/output (e.g. a Knob into the master Output) and vice versa.
 */
export const CV_OUT = 'cv'

/**
 * Socket type for a modulation input. Accepts either a CV source or a full
 * audio-rate signal — litegraph matches comma-separated type lists against
 * either side, so this keeps audio-rate FM-style patching (oscillator ->
 * oscillator's own freq-mod input, already possible before this type
 * existed) working alongside the new CV sources.
 */
export const MOD_IN = 'audio,cv'

/**
 * Builds up a node's `getAudioInput(slot)` mapping in the same order its
 * input sockets are declared, so adding another modulation input is one
 * `add()` call instead of a hand-written switch that has to be kept in sync
 * with addInput call order by hand.
 */
export class InputMap {
  private readonly targets: InputNode[] = []

  constructor(private readonly node: LGraphNode) {}

  /**
   * Registers a litegraph input socket and the Tone target it resolves to.
   * `widgetName`, when given, must name an already-added widget on this
   * node — litegraph then draws the socket on that widget's own row
   * (via its native "widget input slot" support) instead of stacking it
   * in a separate block above the widgets, and hides the slot's redundant
   * text label. Purely cosmetic: GraphCompiler still just `.connect()`s
   * into whatever `target` is, same as an unaligned input.
   */
  add(name: string, type: string, target: InputNode, widgetName?: string): InputNode {
    this.node.addInput(name, type, widgetName ? { widget: { name: widgetName } } : undefined)
    // Indexed by the node's actual input count, not a private running
    // counter: a node may also add plain (non-audio) inputs itself between
    // `add()` calls — e.g. a 'notes' gate — and this keeps slot numbers
    // aligned with `this.node.inputs` either way.
    this.targets[(this.node.inputs?.length ?? 1) - 1] = target
    return target
  }

  resolve(slot: number): InputNode {
    return this.targets[slot]
  }
}

const POLL_INTERVAL_MS = 50
const pollRegistry = new Set<() => void>()
let pollHandle: ReturnType<typeof setInterval> | undefined

function ensurePollLoop(): void {
  if (pollHandle !== undefined) return
  pollHandle = setInterval(() => {
    for (const tick of pollRegistry) tick()
  }, POLL_INTERVAL_MS)
}

export interface PolledMod {
  signal: Tone.Signal<'number'>
  dispose(): void
}

/**
 * A modulation input for a Tone.js parameter that is a plain property, not
 * a connectable Signal/Param — Reverb.decay, Envelope.attack, LFO min/max,
 * a filter's `rolloff` combo, etc. A real Tone.Signal carries the widget's
 * own base value plus whatever gets wired into it (Web Audio sums them at
 * the signal's own output, same as it would for a true Param); since the
 * plain property can't be `.connect()`-ed to directly, a small shared poll
 * loop reads the signal's actual post-summing output through a 1-sample
 * Analyser (`.value` alone would only ever report the base, never anything
 * summed in from a wired connection) and re-applies it to the property
 * whenever it changes.
 */
export function addPolledMod(
  inputMap: InputMap,
  name: string,
  widgetName: string,
  initial: number,
  apply: (value: number) => void,
): PolledMod {
  const signal = new Tone.Signal(initial, 'number')
  // 32 is the smallest fftSize a real Web Audio AnalyserNode accepts; only
  // index 0 is read, since a signal summed from a widget's base value plus
  // whatever's wired in is effectively constant across one analysis frame.
  const analyser = new Tone.Analyser('waveform', 32)
  signal.connect(analyser)
  inputMap.add(name, MOD_IN, signal, widgetName)
  let last = initial
  const tick = (): void => {
    const value = analyser.getValue() as Float32Array
    const current = value[0]
    if (current !== last) {
      last = current
      apply(current)
    }
  }
  pollRegistry.add(tick)
  ensurePollLoop()
  return {
    signal,
    dispose(): void {
      pollRegistry.delete(tick)
      analyser.dispose()
      signal.dispose()
    },
  }
}

/** Nearest value in a numeric option list (e.g. a filter's -12/-24/-48/-96 rolloff combo). */
export function nearestOption(value: number, options: readonly number[]): number {
  return options.reduce((best, opt) => (Math.abs(opt - value) < Math.abs(best - value) ? opt : best))
}

/** Maps a continuous mod value to one entry of a string-combo widget's option list, by rounding to the nearest index. */
export function indexToOption<T>(value: number, options: readonly T[]): T {
  const index = Math.max(0, Math.min(options.length - 1, Math.round(value)))
  return options[index]
}

/** Inverse of {@link indexToOption}: the option list index for a given combo value, for seeding a polled signal's base value from the widget's own selection. */
export function optionToIndex<T>(option: T, options: readonly T[]): number {
  const index = options.indexOf(option)
  return index === -1 ? 0 : index
}
