import { LGraphNode } from '@comfyorg/litegraph'
import type { Size } from '@comfyorg/litegraph'
import type { ISerialisedNode } from '@comfyorg/litegraph/dist/types/serialisation'
import * as Tone from 'tone'
import { PianoRollEditor } from '../../ui/PianoRollEditor'
import { KeySelector } from '../../ui/KeySelector'
import { getScaleNotes } from '../../sequencer/KeyHelper'
import { createPattern } from '../../sequencer/Pattern'
import type { Pattern, PlacedNote } from '../../types'
import { addDomWidget, type DomWidgetHandle } from '../domWidget'
import { isNoteSink, isHeldNoteSink } from '../NoteSink'
import { RESOLUTION_LABELS, labelForStepsPerBeat, stepsPerBeatForLabel, stepsPerBar, stepTime, stepsDurationSeconds } from '../sequencerTiming'
import { onGlobalTimeSignatureChange } from '../sequencerSync'

interface PianoRollSaveData {
  pattern: Pattern
  minOctave: number
  maxOctave: number
  bars: number
  stepsPerBeat: number
  loop: boolean
}

// Space reserved below the embedded roll for this node's own widgets
// (velocity, swing, bars, resolution, loop), used to size the roll on resize.
const OTHER_WIDGETS_HEIGHT = 20 * 5 + 10
const MIN_ROLL_HEIGHT = 120

const DEFAULT_BARS = 2
const DEFAULT_STEPS_PER_BEAT = 4

/**
 * Collapsible node embedding the existing PianoRollEditor DOM component.
 * Doesn't produce audio itself — its "notes" output is a direct dispatch
 * (not a Web Audio connection) to whatever NoteSink-implementing nodes
 * (a Voice Rack) are wired downstream, scheduled via Tone.Transport/Part so
 * timing stays sample-accurate and swing applies natively. Tempo, time
 * signature, and play/stop are set globally (see globalTransport.ts) rather
 * than per node; bars, grid resolution, and loop are this node's own.
 */
export class PianoRollNode extends LGraphNode {
  static override title = 'Piano Roll'

  private readonly editor: PianoRollEditor
  private readonly keySelector: KeySelector
  private readonly rollWidget: DomWidgetHandle
  private readonly editorEl: HTMLElement
  private readonly keySelectorEl: HTMLElement
  private pattern: Pattern
  private part: Tone.Part | null = null
  private minOctave = 3
  private maxOctave = 5
  private bars = DEFAULT_BARS
  private stepsPerBeat = DEFAULT_STEPS_PER_BEAT
  private loop = true
  private readonly unsubscribeTimeSignature: () => void

  constructor() {
    super('Piano Roll')
    this.pattern = createPattern(this.bars, stepsPerBar(this.stepsPerBeat))
    this.addOutput('notes', 'notes')

    const container = document.createElement('div')
    container.style.cssText = 'display:flex;flex-direction:column;width:100%;height:100%;background:#1b1f28;color:#dde1ea;font-family:inherit;font-size:11px;'
    this.keySelectorEl = document.createElement('div')
    this.editorEl = document.createElement('div')
    // An explicit pixel height (set in syncEditorHeight, not CSS flex-grow)
    // deliberately: PianoRollEditor's internal `.pre-wrap { height: 100% }`
    // needs a parent with a genuinely definite height to resolve against,
    // and flex-grow's computed size doesn't reliably count as "definite"
    // for percentage children at this nesting depth across browsers — that
    // ambiguity is what silently let the grid grow to fit its content
    // instead of being clipped, which is what broke scrolling.
    this.editorEl.style.cssText = 'overflow:hidden;'
    container.append(this.keySelectorEl, this.editorEl)

    this.keySelector = new KeySelector(this.keySelectorEl)
    this.editor = new PianoRollEditor(this.editorEl)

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

    // The fixed-size controls are added *before* the roll widget on purpose:
    // the roll is the only thing that grows when the node is resized (see
    // onResize), and since nothing is stacked below it, growing it never
    // overlaps anything.
    this.addWidget('number', 'velocity', 0.8, (v: number) => {
      this.editor.setDefaultVelocity(v)
    }, { min: 0, max: 1, step2: 0.01 })
    this.addWidget('number', 'swing', 0, (v: number) => {
      Tone.getTransport().swing = Math.max(0, Math.min(1, v))
    }, { min: 0, max: 1, step2: 0.01 })
    this.addWidget('number', 'bars', this.bars, (v: number) => {
      this.bars = Math.max(1, Math.min(16, Math.round(v)))
      this.resizePattern()
    }, { min: 1, max: 16, step2: 1, precision: 0 })
    this.addWidget('combo', 'resolution', labelForStepsPerBeat(this.stepsPerBeat), (v: string) => {
      this.stepsPerBeat = stepsPerBeatForLabel(v)
      this.resetPattern()
    }, { values: RESOLUTION_LABELS })
    this.addWidget('toggle', 'loop', this.loop, (v: boolean) => {
      this.loop = v
      if (this.part) this.part.loop = v
    })

    this.rollWidget = addDomWidget(this, 'roll', container, { height: 320 })
    this.size = [580, 440]

    this.keySelector.mount()
    this.editor.mount()
    // Re-synced now that keySelectorEl has real rendered content — calling
    // this earlier (before mount) would measure its height as 0.
    this.onResize(this.size)
    Tone.getTransport().swingSubdivision = '16n'
    this.refreshNotes()
    this.rebuildPart()

    this.unsubscribeTimeSignature = onGlobalTimeSignatureChange(() => this.resetPattern())
  }

  /** Dragging the node's own resize handle grows/shrinks the embedded roll, not just the node's outer frame. */
  override onResize(size: Size): void {
    // litegraph also fires this internally while adding each of the fixed
    // widgets above, before rollWidget is assigned yet.
    if (!this.rollWidget) return
    const rollHeight = Math.max(MIN_ROLL_HEIGHT, size[1] - OTHER_WIDGETS_HEIGHT)
    this.rollWidget.setHeight(rollHeight)
    this.editorEl.style.height = `${Math.max(40, rollHeight - this.keySelectorEl.offsetHeight)}px`
  }

  override onRemoved(): void {
    this.part?.dispose()
    this.unsubscribeTimeSignature()
  }

  override onSerialize(info: ISerialisedNode): void {
    (info as ISerialisedNode & { pianoRoll?: PianoRollSaveData }).pianoRoll = {
      pattern: this.pattern,
      minOctave: this.minOctave,
      maxOctave: this.maxOctave,
      bars: this.bars,
      stepsPerBeat: this.stepsPerBeat,
      loop: this.loop,
    }
  }

  override onConfigure(info: ISerialisedNode): void {
    const saved = (info as ISerialisedNode & { pianoRoll?: PianoRollSaveData }).pianoRoll
    if (!saved) return
    this.pattern = saved.pattern
    this.minOctave = saved.minOctave
    this.maxOctave = saved.maxOctave
    this.bars = saved.bars ?? this.bars
    this.stepsPerBeat = saved.stepsPerBeat ?? this.stepsPerBeat
    this.loop = saved.loop ?? this.loop
    const barsWidget = this.widgets!.find(w => w.name === 'bars')!
    barsWidget.value = this.bars
    const resolutionWidget = this.widgets!.find(w => w.name === 'resolution')!
    resolutionWidget.value = labelForStepsPerBeat(this.stepsPerBeat)
    const loopWidget = this.widgets!.find(w => w.name === 'loop')!
    loopWidget.value = this.loop
    this.keySelector.setOctaveRange(this.minOctave, this.maxOctave)
    this.refreshNotes()
    this.rebuildPart()
    // configure() restores `this.size` via a plain field assignment, not
    // through setSize(), so it never calls onResize on its own — without
    // this the restored node frame and the embedded roll's own height
    // (sized off the *constructor's* default size) would disagree.
    this.onResize(this.size)
  }

  private refreshNotes(): void {
    const { root, scale } = this.keySelector.getState()
    this.editor.setNotes(getScaleNotes(root, scale, this.minOctave, this.maxOctave))
    this.editor.setPattern(this.pattern)
  }

  /** Bar count changed: keep the resolution and drop/truncate any notes that no longer fit, but otherwise preserve the pattern. */
  private resizePattern(): void {
    const total = this.bars * stepsPerBar(this.stepsPerBeat)
    const resized: Pattern = {
      bars: this.bars,
      stepsPerBar: stepsPerBar(this.stepsPerBeat),
      notes: this.pattern.notes
        .filter(n => n.startStep < total)
        .map(n => ({ ...n, durationSteps: Math.min(n.durationSteps, total - n.startStep) })),
    }
    this.pattern = resized
    this.editor.setPattern(this.pattern)
    this.rebuildPart()
  }

  /** Grid resolution or the global time signature changed: the meaning of a step index changed, so start the pattern over rather than guess at a remapping. */
  private resetPattern(): void {
    this.pattern = createPattern(this.bars, stepsPerBar(this.stepsPerBeat))
    this.editor.setPattern(this.pattern)
    this.rebuildPart()
  }

  /**
   * A HeldNoteSink target (Mono Voice Rack) gets a genuine on/off pair —
   * two scheduled Part events per note, at `startStep` and
   * `startStep + durationSteps` — instead of one fixed-duration hit, so
   * legato/glide behaves correctly for overlapping notes. A plain NoteSink
   * target (Voice Rack) is unaffected: it only ever sees the 'on' event,
   * with the duration baked in exactly as before.
   */
  private rebuildPart(): void {
    this.part?.dispose()
    const events: { time: string; kind: 'on' | 'off'; note: PlacedNote }[] = []
    for (const pn of this.pattern.notes) {
      events.push({ time: stepTime(pn.startStep, this.stepsPerBeat), kind: 'on', note: pn })
      events.push({ time: stepTime(pn.startStep + pn.durationSteps, this.stepsPerBeat), kind: 'off', note: pn })
    }
    this.part = new Tone.Part((time, value) => {
      const { kind, note: pn } = value as unknown as { kind: 'on' | 'off'; note: PlacedNote }
      const durationSec = stepsDurationSeconds(pn.durationSteps, this.stepsPerBeat)
      for (const target of this.getOutputNodes(0) ?? []) {
        if (isHeldNoteSink(target)) {
          if (kind === 'on') target.noteOn(pn.note.frequency, pn.velocity, time)
          else target.noteOff(pn.note.frequency, time)
        } else if (kind === 'on' && isNoteSink(target)) {
          target.noteOn(pn.note.frequency, pn.velocity, time, durationSec)
        }
      }
    }, events)
    this.part.loop = this.loop
    this.part.loopEnd = `${this.bars}m`
    this.part.start(0)
  }
}
