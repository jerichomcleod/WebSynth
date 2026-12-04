import { LGraphNode } from '@comfyorg/litegraph'
import type { Size } from '@comfyorg/litegraph'
import type { ISerialisedNode } from '@comfyorg/litegraph/dist/types/serialisation'
import { DrumSequencerEditor, type DrumChannel } from '../../ui/DrumSequencerEditor'
import { createPattern } from '../../sequencer/Pattern'
import type { Pattern, PlacedNote } from '../../types'
import { addDomWidget, type DomWidgetHandle } from '../domWidget'
import { isNoteSink, isHeldNoteSink } from '../NoteSink'
import { DRUM_MAP } from '../drumMap'
import * as Tone from 'tone'
import { RESOLUTION_LABELS, labelForStepsPerBeat, stepsPerBeatForLabel, stepsPerBar, stepTime, stepsDurationSeconds } from '../sequencerTiming'
import { onGlobalTimeSignatureChange } from '../sequencerSync'

interface DrumSequencerSaveData {
  pattern: Pattern
  bars: number
  stepsPerBeat: number
  loop: boolean
}

const OTHER_WIDGETS_HEIGHT = 20 * 3 + 10
const MIN_ROLL_HEIGHT = 120
const DEFAULT_BARS = 2
const DEFAULT_STEPS_PER_BEAT = 4

const DEFAULT_CHANNELS: DrumChannel[] = DRUM_MAP.map(({ name, note }) => ({ name, note }))

/**
 * A step grid for percussion: fixed drum channels instead of a chromatic
 * keyboard, each row tagged with a fixed percussion note number (see
 * drumMap.ts) rather than a tunable frequency. All rows dispatch through one
 * combined "midi" output — a real MIDI cable's worth of note-on/off events —
 * meant to be wired into a Drum Rack's MIDI input, which demuxes them back
 * into separate per-drum triggers. Scheduled through Tone.Transport/Part
 * like Piano Roll. Tempo, time signature, and play/stop are set globally
 * (see globalTransport.ts) rather than per node; bars, grid resolution, and
 * loop are this node's own.
 */
export class DrumSequencerNode extends LGraphNode {
  static override title = 'Drum Sequencer'

  private readonly editor: DrumSequencerEditor
  private readonly rollWidget: DomWidgetHandle
  private readonly editorEl: HTMLElement
  private readonly channels: DrumChannel[]
  private pattern: Pattern
  private part: Tone.Part | null = null
  private bars = DEFAULT_BARS
  private stepsPerBeat = DEFAULT_STEPS_PER_BEAT
  private loop = true
  private readonly unsubscribeTimeSignature: () => void

  constructor() {
    super('Drum Sequencer')
    this.channels = DEFAULT_CHANNELS.map(ch => ({ ...ch }))
    this.pattern = createPattern(this.bars, stepsPerBar(this.stepsPerBeat))
    this.addOutput('midi', 'notes')

    this.editorEl = document.createElement('div')
    this.editorEl.style.cssText = 'overflow:hidden;background:#1b1f28;color:#dde1ea;font-family:inherit;font-size:11px;'
    this.editor = new DrumSequencerEditor(this.editorEl)
    this.editor.setOnPatternChange(p => {
      this.pattern = p
      this.rebuildPart()
    })

    this.addWidget('number', 'velocity', 0.8, (v: number) => {
      this.editor.setDefaultVelocity(v)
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

    this.rollWidget = addDomWidget(this, 'roll', this.editorEl, { height: 320 })
    this.size = [580, 400]

    this.editor.mount()
    this.editor.setChannels(this.channels)
    this.editor.setPattern(this.pattern)
    this.onResize(this.size)
    this.rebuildPart()

    this.unsubscribeTimeSignature = onGlobalTimeSignatureChange(() => this.resetPattern())
  }

  override onResize(size: Size): void {
    if (!this.rollWidget) return
    const rollHeight = Math.max(MIN_ROLL_HEIGHT, size[1] - OTHER_WIDGETS_HEIGHT)
    this.rollWidget.setHeight(rollHeight)
    this.editorEl.style.height = `${rollHeight}px`
  }

  override onRemoved(): void {
    this.part?.dispose()
    this.unsubscribeTimeSignature()
  }

  override onSerialize(info: ISerialisedNode): void {
    (info as ISerialisedNode & { drumSequencer?: DrumSequencerSaveData }).drumSequencer = {
      pattern: this.pattern,
      bars: this.bars,
      stepsPerBeat: this.stepsPerBeat,
      loop: this.loop,
    }
  }

  override onConfigure(info: ISerialisedNode): void {
    const saved = (info as ISerialisedNode & { drumSequencer?: DrumSequencerSaveData }).drumSequencer
    if (!saved) return
    this.pattern = saved.pattern
    this.bars = saved.bars ?? this.bars
    this.stepsPerBeat = saved.stepsPerBeat ?? this.stepsPerBeat
    this.loop = saved.loop ?? this.loop
    const barsWidget = this.widgets!.find(w => w.name === 'bars')!
    barsWidget.value = this.bars
    const resolutionWidget = this.widgets!.find(w => w.name === 'resolution')!
    resolutionWidget.value = labelForStepsPerBeat(this.stepsPerBeat)
    const loopWidget = this.widgets!.find(w => w.name === 'loop')!
    loopWidget.value = this.loop
    this.editor.setChannels(this.channels)
    this.editor.setPattern(this.pattern)
    this.rebuildPart()
    this.onResize(this.size)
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

  private rebuildPart(): void {
    this.part?.dispose()
    const events: { time: string; kind: 'on' | 'off'; note: PlacedNote }[] = []
    for (const pn of this.pattern.notes) {
      events.push({ time: stepTime(pn.startStep, this.stepsPerBeat), kind: 'on', note: pn })
      events.push({ time: stepTime(pn.startStep + pn.durationSteps, this.stepsPerBeat), kind: 'off', note: pn })
    }
    this.part = new Tone.Part((time, value) => {
      const { kind, note: pn } = value as unknown as { kind: 'on' | 'off'; note: PlacedNote }
      // The row's *current* channel, not whatever it was when the hit was
      // placed — read at playback time via the row's `midi` index, which
      // DrumSequencerEditor assigns as `channelCount - channelIndex`.
      const channelIndex = this.channels.length - pn.note.midi
      const channel = this.channels[channelIndex]
      if (!channel) return
      const durationSec = stepsDurationSeconds(pn.durationSteps, this.stepsPerBeat)
      for (const target of this.getOutputNodes(0) ?? []) {
        if (isHeldNoteSink(target)) {
          if (kind === 'on') target.noteOn(channel.note, pn.velocity, time)
          else target.noteOff(channel.note, time)
        } else if (kind === 'on' && isNoteSink(target)) {
          target.noteOn(channel.note, pn.velocity, time, durationSec)
        }
      }
    }, events)
    this.part.loop = this.loop
    this.part.loopEnd = `${this.bars}m`
    this.part.start(0)
  }
}
