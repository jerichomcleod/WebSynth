import { LGraphNode } from '@comfyorg/litegraph'
import * as Tone from 'tone'

/** Sink: records whatever's patched in and downloads it as a file on stop. */
export class RecorderNode extends LGraphNode {
  static override title = 'Save'

  private readonly recorder: Tone.Recorder
  private recording = false

  constructor() {
    super('Save')
    this.recorder = new Tone.Recorder()
    this.addInput('audio', 'audio')
    this.addWidget('button', 'start recording', undefined, () => void this.start())
    this.addWidget('button', 'stop + download', undefined, () => void this.stopAndDownload())
  }

  getAudioInput(): Tone.InputNode {
    return this.recorder
  }

  private async start(): Promise<void> {
    if (this.recording) return
    this.recording = true
    await this.recorder.start()
  }

  private async stopAndDownload(): Promise<void> {
    if (!this.recording) return
    this.recording = false
    const blob = await this.recorder.stop()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'websynth-export.webm'
    a.click()
    URL.revokeObjectURL(url)
  }

  override onRemoved(): void {
    this.recorder.dispose()
  }
}
