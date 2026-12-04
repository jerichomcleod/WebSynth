import * as Tone from 'tone'
import { notifyGlobalTimeSignatureChange } from './sequencerSync'

const MIN_BPM = 40
const MAX_BPM = 300
const MIN_BEATS_PER_BAR = 1
const MAX_BEATS_PER_BAR = 32

/**
 * One shared transport control in the page header: starts/stops every
 * sequencer at once (they already schedule against the same shared
 * Tone.Transport, so a single start/stop here reaches all of them) and sets
 * the global tempo and time signature — replacing each sequencer node's own
 * now-removed 'play / stop' and 'bpm' widgets.
 */
export function installGlobalTransport(container: HTMLElement): void {
  container.innerHTML = ''
  container.className = 'global-transport'
  const transport = Tone.getTransport()

  const playBtn = document.createElement('button')
  playBtn.type = 'button'
  playBtn.className = 'gt-play-btn'
  const syncPlayLabel = (): void => {
    playBtn.textContent = transport.state === 'started' ? '■ Stop' : '▶ Play'
  }
  playBtn.addEventListener('click', () => {
    if (transport.state === 'started') transport.stop()
    else transport.start()
  })
  transport.on('start', syncPlayLabel)
  transport.on('stop', syncPlayLabel)
  syncPlayLabel()

  const bpmInput = document.createElement('input')
  bpmInput.type = 'number'
  bpmInput.className = 'gt-input'
  bpmInput.min = String(MIN_BPM)
  bpmInput.max = String(MAX_BPM)
  bpmInput.value = String(transport.bpm.value)
  bpmInput.addEventListener('change', () => {
    const value = Math.max(MIN_BPM, Math.min(MAX_BPM, Number(bpmInput.value) || 120))
    transport.bpm.value = value
    bpmInput.value = String(value)
  })
  const bpmLabel = document.createElement('label')
  bpmLabel.className = 'gt-label'
  bpmLabel.append('BPM', bpmInput)

  const tsInput = document.createElement('input')
  tsInput.type = 'number'
  tsInput.className = 'gt-input'
  tsInput.min = String(MIN_BEATS_PER_BAR)
  tsInput.max = String(MAX_BEATS_PER_BAR)
  tsInput.value = String(transport.timeSignature)
  tsInput.addEventListener('change', () => {
    const value = Math.max(MIN_BEATS_PER_BAR, Math.min(MAX_BEATS_PER_BAR, Math.round(Number(tsInput.value) || 4)))
    transport.timeSignature = value
    tsInput.value = String(value)
    notifyGlobalTimeSignatureChange()
  })
  const tsLabel = document.createElement('label')
  tsLabel.className = 'gt-label'
  tsLabel.append('Beats / bar', tsInput)

  container.append(playBtn, bpmLabel, tsLabel)
}
