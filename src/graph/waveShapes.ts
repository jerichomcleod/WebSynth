/** Shared one-cycle waveform math for the LFO/Oscillator node previews. `t` is phase in [0, 1). Returns a value in [-1, 1]. */
export function sampleWaveform(type: string, t: number): number {
  switch (type) {
    case 'square':
      return t < 0.5 ? 1 : -1
    case 'sawtooth':
      return 2 * t - 1
    case 'triangle':
      if (t < 0.25) return 4 * t
      if (t < 0.75) return 2 - 4 * t
      return -4 + 4 * t
    case 'sine':
    default:
      return Math.sin(2 * Math.PI * t)
  }
}
