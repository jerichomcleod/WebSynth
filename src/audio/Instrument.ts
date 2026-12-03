import type { InstrumentConfig, FilterConfig } from '../types'
import { SynthOscillator } from './Oscillator'
import { NoiseGenerator } from './NoiseGenerator'
import { Envelope } from './Envelope'

const DEFAULT_CONFIG: InstrumentConfig = {
  oscillators: [{ type: 'sine', detune: 0, volume: 0.8 }],
  noise: { enabled: false, type: 'white', volume: 0.3 },
  envelope: { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.3 },
  filter: { lpfEnabled: false, lpfFreq: 2000, lpfResonance: 1, hpfEnabled: false, hpfFreq: 80, hpfResonance: 1 },
  lfo: { enabled: false, rate: 5, depth: 0.5, target: 'amplitude', shape: 'sine' },
  effects: {
    reverb: { enabled: false, decay: 2, wet: 0.3 },
    delay: { enabled: false, time: 0.25, feedback: 0.3, wet: 0.3 },
    distortion: { enabled: false, amount: 0.3, wet: 0.5 },
  },
}

/**
 * Composes oscillators + noise + ADSR envelope into a playable voice.
 *
 * Signal chain:
 *   oscillators/noise → envelope.gain → HPF → LPF → outGain → destination
 *                                                        ↑
 *                                         LFO → lfoDepth → [target param]
 */
export class Instrument {
  private context: AudioContext
  private config: InstrumentConfig
  private oscillators: SynthOscillator[] = []
  private noise: NoiseGenerator
  private envelope: Envelope
  private hpf: BiquadFilterNode
  private lpf: BiquadFilterNode
  private outGain: GainNode
  private lfoNode: OscillatorNode | null = null
  private lfoDepth: GainNode | null = null
  private decayEndTime: number | null = null

  /** Called once this voice's release tail finishes and it will produce no more sound. */
  onEnded: (() => void) | null = null

  constructor(
    context: AudioContext,
    destination: AudioNode,
    config: InstrumentConfig = DEFAULT_CONFIG,
  ) {
    this.context = context
    this.config = JSON.parse(JSON.stringify(config)) as InstrumentConfig

    // Build signal chain: envelope → HPF → LPF → outGain → destination
    this.outGain = context.createGain()
    this.outGain.gain.value = 1
    this.outGain.connect(destination)

    this.lpf = context.createBiquadFilter()
    this.lpf.type = 'lowpass'
    this.lpf.connect(this.outGain)

    this.hpf = context.createBiquadFilter()
    this.hpf.type = 'highpass'
    this.hpf.connect(this.lpf)

    // Envelope connects its gainNode to HPF
    this.envelope = new Envelope(context, config.envelope, this.hpf)

    // Oscillators and noise connect to envelope's gain node
    this.noise = new NoiseGenerator(context, config.noise, this.envelope.gainNode)
    for (const oscConfig of config.oscillators) {
      this.oscillators.push(
        new SynthOscillator(context, oscConfig, this.envelope.gainNode),
      )
    }

    this.applyFilterConfig(config.filter)
  }

  noteOn(frequency: number, startTime: number = this.context.currentTime): void {
    for (const osc of this.oscillators) {
      osc.start(frequency, startTime)
    }
    this.noise.start(startTime)
    this.envelope.noteOn(startTime)
    this.startLFO(startTime)

    const { attack, decay } = this.config.envelope
    this.decayEndTime = startTime + Math.max(attack, 0.003) + Math.max(decay, 0.005)
  }

  noteOff(stopTime: number = this.context.currentTime): void {
    const silenceTime = this.envelope.noteOff(stopTime)
    for (const osc of this.oscillators) {
      osc.stop(silenceTime)
    }
    this.noise.stop(silenceTime)
    if (this.lfoNode) {
      try { this.lfoNode.stop(silenceTime) } catch { /* ignore */ }
      this.lfoNode = null
      this.lfoDepth = null
    }

    const delayMs = Math.max(0, (silenceTime - this.context.currentTime) * 1000)
    setTimeout(() => this.onEnded?.(), delayMs)
  }

  /**
   * Applies an automated parameter change to this currently-sounding voice,
   * live, while the note rings — this is what lets a held/sequenced note's
   * timbre keep evolving instead of being frozen at note-on.
   *
   * Attack/decay reshape a one-shot envelope ramp that's already playing out
   * (there's no physical way to retroactively redraw it), and release only
   * matters at the moment noteOff fires, so those three take effect on the
   * next note instead — same as they always have. Everything else here is
   * a live Web Audio node and can be ramped at any time.
   */
  setLiveParam(id: string, value: number): void {
    const now = this.context.currentTime
    switch (id) {
      case 'osc1-detune':
        this.oscillators[0]?.rampDetune(Math.round(value))
        break
      case 'osc1-volume':
        this.oscillators[0]?.rampVolume(value)
        break
      case 'lpf-freq':
        this.config.filter.lpfFreq = value
        this.lpf.frequency.setTargetAtTime(value, now, 0.02)
        break
      case 'lpf-res':
        this.config.filter.lpfResonance = value
        this.lpf.Q.setTargetAtTime(value, now, 0.02)
        break
      case 'hpf-freq':
        this.config.filter.hpfFreq = value
        this.hpf.frequency.setTargetAtTime(value, now, 0.02)
        break
      case 'hpf-res':
        this.config.filter.hpfResonance = value
        this.hpf.Q.setTargetAtTime(value, now, 0.02)
        break
      case 'lfo-rate':
        this.config.lfo.rate = value
        this.lfoNode?.frequency.setTargetAtTime(value, now, 0.02)
        break
      case 'lfo-depth':
        this.config.lfo.depth = value
        this.applyLfoDepth(value)
        break
      case 'env-sustain':
        this.config.envelope.sustain = value
        if (this.decayEndTime !== null && now >= this.decayEndTime) {
          this.envelope.rampSustain(value)
        }
        break
      default:
        // env-attack / env-decay / env-release / anything unrecognized:
        // next-note-only, as documented above.
        break
    }
  }

  updateConfig(partial: Partial<InstrumentConfig>): void {
    this.config = { ...this.config, ...partial }
    if (partial.envelope) {
      this.envelope.setConfig(partial.envelope)
    }
    if (partial.filter) {
      this.applyFilterConfig(partial.filter)
    }
  }

  get currentConfig(): Readonly<InstrumentConfig> {
    return JSON.parse(JSON.stringify(this.config)) as InstrumentConfig
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private applyFilterConfig(filter: FilterConfig): void {
    if (filter.hpfEnabled) {
      this.hpf.frequency.value = filter.hpfFreq
      this.hpf.Q.value = filter.hpfResonance
    } else {
      this.hpf.frequency.value = 20    // effectively bypassed
      this.hpf.Q.value = 0.1
    }
    if (filter.lpfEnabled) {
      this.lpf.frequency.value = filter.lpfFreq
      this.lpf.Q.value = filter.lpfResonance
    } else {
      this.lpf.frequency.value = 20000  // effectively bypassed
      this.lpf.Q.value = 0.1
    }
  }

  private startLFO(startTime: number): void {
    const { lfo, filter } = this.config
    if (!lfo.enabled) return

    this.lfoNode = this.context.createOscillator()
    this.lfoDepth = this.context.createGain()

    this.lfoNode.type = lfo.shape
    this.lfoNode.frequency.value = lfo.rate
    this.lfoNode.connect(this.lfoDepth)

    switch (lfo.target) {
      case 'amplitude':
        // Tremolo: center outGain at (1 - depth/2), modulate by ±(depth/2)
        this.outGain.gain.value = 1 - lfo.depth * 0.5
        this.lfoDepth.gain.value = lfo.depth * 0.5
        this.lfoDepth.connect(this.outGain.gain)
        break

      case 'lpf-freq': {
        const base = filter.lpfEnabled ? filter.lpfFreq : 5000
        this.lpf.frequency.value = base
        this.lfoDepth.gain.value = lfo.depth * 4000  // ±4000 Hz swing
        this.lfoDepth.connect(this.lpf.frequency)
        break
      }

      case 'hpf-freq': {
        const base = filter.hpfEnabled ? filter.hpfFreq : 200
        this.hpf.frequency.value = base
        this.lfoDepth.gain.value = lfo.depth * 2000  // ±2000 Hz swing
        this.lfoDepth.connect(this.hpf.frequency)
        break
      }

      case 'pitch':
        // Vibrato: ±100 cents (one semitone) at full depth
        this.lfoDepth.gain.value = lfo.depth * 100
        for (const osc of this.oscillators) {
          const dp = osc.detuneParam
          if (dp) this.lfoDepth.connect(dp)
        }
        break
    }

    this.lfoNode.start(startTime)
  }

  /** Re-scales the running LFO's modulation depth for its current target. */
  private applyLfoDepth(depth: number): void {
    if (!this.lfoDepth) return
    const now = this.context.currentTime
    switch (this.config.lfo.target) {
      case 'amplitude':
        this.outGain.gain.setTargetAtTime(1 - depth * 0.5, now, 0.02)
        this.lfoDepth.gain.setTargetAtTime(depth * 0.5, now, 0.02)
        break
      case 'lpf-freq':
        this.lfoDepth.gain.setTargetAtTime(depth * 4000, now, 0.02)
        break
      case 'hpf-freq':
        this.lfoDepth.gain.setTargetAtTime(depth * 2000, now, 0.02)
        break
      case 'pitch':
        this.lfoDepth.gain.setTargetAtTime(depth * 100, now, 0.02)
        break
    }
  }
}
