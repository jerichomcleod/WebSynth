import { LGraphNode } from '@comfyorg/litegraph'
import { addPolledMod, InputMap, type PolledMod } from '../modInput'
import { isNoteSink, isHeldNoteSink, type HeldNoteSink } from '../NoteSink'
import { DRUM_MAP } from '../drumMap'

// A one-shot NoteSink target has no notion of "held" — its note-on already
// takes a fixed duration, so this is only used as a fallback when nothing
// downstream implements HeldNoteSink.
const ONE_SHOT_DURATION_SEC = 0.1

/**
 * A pure MIDI router: one input demuxes incoming note-on/off events (by the
 * same fixed percussion note map a Drum Sequencer tags its rows with) into 8
 * separate trigger outputs — wire each into the Envelope gate of your own
 * Oscillator -> Envelope -> Filter -> Effects chain for that drum. No audio
 * passes through this node at all; each "level" knob instead scales the
 * velocity of the dispatched trigger for that channel, since there's no
 * audio signal left here for a gain stage to act on.
 */
export class DrumRackNode extends LGraphNode implements HeldNoteSink {
  static override title = 'Drum Rack'

  private readonly levels: number[] = []
  private readonly polledMods: PolledMod[] = []

  constructor() {
    super('Drum Rack')
    this.addInput('midi', 'notes')
    const inputMap = new InputMap(this)
    for (const { name } of DRUM_MAP) {
      const index = this.levels.length
      this.levels.push(0.8)
      const mod = addPolledMod(inputMap, `level ${name} mod`, `level ${name}`, 0.8, (value: number) => {
        this.levels[index] = Math.max(0, Math.min(1, value))
      })
      this.polledMods.push(mod)
      this.addWidget(
        'number',
        `level ${name}`,
        0.8,
        (value: number) => {
          this.levels[index] = Math.max(0, Math.min(1, value))
          mod.signal.value = value
        },
        { min: 0, max: 1, step2: 0.01 },
      )
    }
    for (const { name } of DRUM_MAP) this.addOutput(`${name.toLowerCase()} trig`, 'notes')
  }

  noteOn(frequency: number, velocity: number, time: number): void {
    const channelIndex = DRUM_MAP.findIndex(d => d.note === frequency)
    if (channelIndex === -1) return
    const scaledVelocity = velocity * this.levels[channelIndex]
    for (const target of this.getOutputNodes(channelIndex) ?? []) {
      if (isHeldNoteSink(target)) target.noteOn(frequency, scaledVelocity, time)
      else if (isNoteSink(target)) target.noteOn(frequency, scaledVelocity, time, ONE_SHOT_DURATION_SEC)
    }
  }

  noteOff(frequency: number, time: number): void {
    const channelIndex = DRUM_MAP.findIndex(d => d.note === frequency)
    if (channelIndex === -1) return
    for (const target of this.getOutputNodes(channelIndex) ?? []) {
      if (isHeldNoteSink(target)) target.noteOff(frequency, time)
    }
  }

  override onRemoved(): void {
    for (const mod of this.polledMods) mod.dispose()
  }
}
