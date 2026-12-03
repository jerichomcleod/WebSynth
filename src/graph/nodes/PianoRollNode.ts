import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import { PianoRollEditor } from '../../ui/PianoRollEditor'
import { KeySelector } from '../../ui/KeySelector'
import { getScaleNotes } from '../../sequencer/KeyHelper'
import { createPattern } from '../../sequencer/Pattern'
import type { Pattern, PlacedNote } from '../../types'
import { addDomWidget } from '../domWidget'

/** A node type that can be dispatched a scheduled note event directly. */
export interface NoteSink {
  noteOn(frequency: number, velocity: number, time: number, durationSec: number): void
}

function isNoteSink(node: unknown): node is NoteSink {
  return typeof (node as Partial<NoteSink>).noteOn === 'function'
}

// Fixed for this pass — the old TransportBar's configurable bar/step counts
// aren't exposed here; the Piano Roll node always runs a 2-bar, 16th-note grid.
const BARS = 2
const STEPS_PER_BAR = 16

/**
 * Collapsible node embedding the existing PianoRollEditor DOM component.
 * Doesn't produce audio itself — its "notes" output is a direct dispatch
 * (not a Web Audio connection) to whatever NoteSink-implementing nodes
 * (a Voice Rack) are wired downstream, scheduled via Tone.Transport/Part so
 * timing stays sample-accurate and swing/bpm apply natively.
 */
export class PianoRollNode extends LGraphNode {
  static override title = 'Piano Roll'

  private readonly editor: PianoRollEditor
  private readonly keySelector: KeySelector
  private pattern: Pattern
  private part: Tone.Part | null = null
  private minOctave = 3
  private maxOctave = 5

  constructor() {
    super('Piano Roll')
    this.pattern = createPattern(BARS, STEPS_PER_BAR)
    this.addOutput('notes', 'notes')

    const container = document.createElement('div')
    container.style.cssText = 'display:flex;flex-direction:column;width:100%;height:100%;background:#1b1f28;color:#dde1ea;font-family:inherit;font-size:11px;'
    const keySelectorEl = document.createElement('div')
    const editorEl = document.createElement('div')
    editorEl.style.cssText = 'flex:1;min-height:0;'
    container.append(keySelectorEl, editorEl)

    this.keySelector = new KeySelector(keySelectorEl)
    this.editor = new PianoRollEditor(editorEl)

    this.editor.setOnPatternChange(p => {
      this.pattern = p
      this.rebuildPart()
    })
    this.editor.setOnOctaveUp(() => {
      if (this.maxOctave < 8) { this.maxOctave++; this.keySelector.setOctaveRange(this.minOctave, this.maxOctave); this.refreshNotes() }
    })
    this.editor.setOnOctaveDown(() => {
      if (this.minOctave > 0) { this.minOctave--; this.keySelector.setOctaveRange(this.minOctave, this.maxOctave); this.refreshNotes() }
    })
    this.editor.onOctaveShrinkTop = () => {
      if (this.maxOctave > this.minOctave) { this.maxOctave--; this.keySelector.setOctaveRange(this.minOctave, this.maxOctave); this.refreshNotes() }
    }
    this.editor.onOctaveShrinkBot = () => {
      if (this.minOctave < this.maxOctave) { this.minOctave++; this.keySelector.setOctaveRange(this.minOctave, this.maxOctave); this.refreshNotes() }
    }
    this.keySelector.setOnChange(() => this.refreshNotes())

    addDomWidget(this, 'roll', container, { height: 320 })
    this.size = [580, 440]

    this.addWidget('number', 'velocity', 0.8, (v: number) => {
      this.editor.setDefaultVelocity(v)
    }, { min: 0, max: 1, step2: 0.01 })
    this.addWidget('number', 'swing', 0, (v: number) => {
      Tone.getTransport().swing = Math.max(0, Math.min(1, v))
    }, { min: 0, max: 1, step2: 0.01 })
    this.addWidget('number', 'bpm', 120, (v: number) => {
      Tone.getTransport().bpm.value = Math.max(40, Math.min(300, v))
    }, { min: 40, max: 300, step2: 1 })
    this.addWidget('button', 'play / stop', undefined, () => this.toggleTransport())

    this.keySelector.mount()
    this.editor.mount()
    Tone.getTransport().swingSubdivision = '16n'
    this.refreshNotes()
    this.rebuildPart()
  }

  override onRemoved(): void {
    this.part?.dispose()
  }

  private refreshNotes(): void {
    const { root, scale } = this.keySelector.getState()
    this.editor.setNotes(getScaleNotes(root, scale, this.minOctave, this.maxOctave))
    this.editor.setPattern(this.pattern)
  }

  private rebuildPart(): void {
    this.part?.dispose()
    const events = this.pattern.notes.map(pn => ({ time: stepToTransportTime(pn.startStep), ...pn }))
    this.part = new Tone.Part((time, value) => {
      const pn = value as unknown as PlacedNote
      const durationSec = pn.durationSteps * Tone.Time('16n').toSeconds()
      for (const target of this.getOutputNodes(0) ?? []) {
        if (isNoteSink(target)) target.noteOn(pn.note.frequency, pn.velocity, time, durationSec)
      }
    }, events)
    this.part.loop = true
    this.part.loopEnd = `${BARS}m`
    this.part.start(0)
  }

  private toggleTransport(): void {
    const transport = Tone.getTransport()
    if (transport.state === 'started') transport.stop()
    else transport.start()
  }
}

function stepToTransportTime(step: number): string {
  const bar = Math.floor(step / STEPS_PER_BAR)
  const rem = step % STEPS_PER_BAR
  const beat = Math.floor(rem / 4)
  const sixteenth = rem % 4
  return `${bar}:${beat}:${sixteenth}`
}
