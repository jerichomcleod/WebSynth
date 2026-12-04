import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { isNoteSink, isHeldNoteSink } from '../NoteSink'

function midiToFrequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12)
}

/**
 * Drives connected note-taking nodes from a real MIDI controller via the
 * Web MIDI API, the same dispatch mechanism the Piano Roll uses. A
 * HeldNoteSink target (Mono Voice Rack) gets real note-on/note-off pairs,
 * so a held key genuinely sustains and legato/glide works. A plain
 * NoteSink target (Voice Rack) has no notion of "held" — MIDI's real
 * note-off is simply ignored for it, same as before, and its note-on
 * dispatches with the configurable fixed `note length` instead.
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
    const frequency = midiToFrequency(note)
    const time = Tone.now()

    if (status === 0x90 && velocity > 0) {
      for (const target of this.getOutputNodes(0) ?? []) {
        if (isHeldNoteSink(target)) target.noteOn(frequency, velocity, time)
        else if (isNoteSink(target)) target.noteOn(frequency, velocity, time, this.noteLength)
      }
    } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
      for (const target of this.getOutputNodes(0) ?? []) {
        if (isHeldNoteSink(target)) target.noteOff(frequency, time)
      }
    }
  }

  private setStatus(text: string): void {
    this.statusWidget.value = text
  }
}
