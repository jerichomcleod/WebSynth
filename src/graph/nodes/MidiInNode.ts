import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { isNoteSink } from '../NoteSink'

function midiToFrequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12)
}

/**
 * Drives connected NoteSink nodes (a Voice Rack) from a real MIDI
 * controller via the Web MIDI API, the same dispatch mechanism the Piano
 * Roll uses. MIDI's natural "note-on now, note-off whenever the key is
 * released" model doesn't fit NoteSink's fixed-duration noteOn() signature
 * (which the Piano Roll's fixed-duration steps already assume) — rather
 * than reworking Voice Rack's voice-tracking to support open-ended held
 * notes in this pass, each note-on dispatches with a configurable fixed
 * duration and real note-off events are currently ignored. Scoped this way
 * deliberately, not silently: proper legato/held-note support is a
 * follow-up, not something this claims to already do.
 */
export class MidiInNode extends LGraphNode {
  static override title = 'MIDI In'

  private noteLength = 2
  private readonly statusWidget: { value: string }

  constructor() {
    super('MIDI In')
    this.addOutput('notes', 'notes')
    this.statusWidget = this.addWidget('text', 'status', 'connecting…', () => {}, { read_only: true }) as unknown as { value: string }
    this.addWidget('number', 'note length', this.noteLength, (v: number) => {
      this.noteLength = Math.max(0.05, Math.min(10, v))
    }, { min: 0.05, max: 10, step2: 0.01 })

    void this.connectMidi()
  }

  private async connectMidi(): Promise<void> {
    if (!navigator.requestMIDIAccess) {
      this.setStatus('Web MIDI not supported')
      return
    }
    try {
      const access = await navigator.requestMIDIAccess()
      this.bindInputs(access)
      access.onstatechange = () => this.bindInputs(access)
    } catch {
      this.setStatus('MIDI access denied')
    }
  }

  private bindInputs(access: MIDIAccess): void {
    const inputs = [...access.inputs.values()]
    for (const input of inputs) {
      input.onmidimessage = (e: MIDIMessageEvent) => this.handleMessage(e)
    }
    this.setStatus(inputs.length > 0 ? `${inputs.length} input(s) connected` : 'no MIDI inputs found')
  }

  private handleMessage(e: MIDIMessageEvent): void {
    const data = e.data
    if (!data || data.length < 3) return
    const status = data[0] & 0xf0
    const note = data[1]
    const velocity = data[2] / 127
    if (status === 0x90 && velocity > 0) {
      const time = Tone.now()
      for (const target of this.getOutputNodes(0) ?? []) {
        if (isNoteSink(target)) target.noteOn(midiToFrequency(note), velocity, time, this.noteLength)
      }
    }
  }

  private setStatus(text: string): void {
    this.statusWidget.value = text
  }
}
