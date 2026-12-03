/**
 * Metadata for every parameter the automation pad can drive. Pure data —
 * wiring each id to an actual setter lives in main.ts.
 */
export interface AutomationTarget {
  id: string
  label: string
  min: number
  max: number
  format: (v: number) => string
}

function hzFmt(v: number): string {
  return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`
}
function pctFmt(v: number): string {
  return `${Math.round(v * 100)}%`
}
function secFmt(decimals: number): (v: number) => string {
  return v => `${v.toFixed(decimals)}s`
}

export const AUTOMATION_TARGETS: AutomationTarget[] = [
  { id: 'osc1-detune', label: 'Osc1 Detune', min: -100, max: 100, format: v => `${v >= 0 ? '+' : ''}${Math.round(v)}¢` },
  { id: 'osc1-volume', label: 'Osc1 Volume', min: 0, max: 1, format: pctFmt },
  { id: 'env-attack', label: 'Attack', min: 0, max: 5, format: secFmt(2) },
  { id: 'env-decay', label: 'Decay', min: 0, max: 5, format: secFmt(2) },
  { id: 'env-sustain', label: 'Sustain', min: 0, max: 1, format: pctFmt },
  { id: 'env-release', label: 'Release', min: 0, max: 10, format: secFmt(2) },
  { id: 'lpf-freq', label: 'LPF Freq', min: 20, max: 20000, format: v => `${hzFmt(v)}Hz` },
  { id: 'lpf-res', label: 'LPF Res', min: 0.1, max: 30, format: v => v.toFixed(1) },
  { id: 'hpf-freq', label: 'HPF Freq', min: 20, max: 20000, format: v => `${hzFmt(v)}Hz` },
  { id: 'hpf-res', label: 'HPF Res', min: 0.1, max: 30, format: v => v.toFixed(1) },
  { id: 'lfo-rate', label: 'LFO Rate', min: 0.1, max: 20, format: v => `${v.toFixed(1)}Hz` },
  { id: 'lfo-depth', label: 'LFO Depth', min: 0, max: 1, format: pctFmt },
  { id: 'reverb-decay', label: 'Reverb Decay', min: 0.1, max: 10, format: secFmt(1) },
  { id: 'reverb-wet', label: 'Reverb Wet', min: 0, max: 1, format: pctFmt },
  { id: 'delay-time', label: 'Delay Time', min: 0.01, max: 1, format: secFmt(2) },
  { id: 'delay-feedback', label: 'Delay Feedback', min: 0, max: 0.95, format: pctFmt },
  { id: 'delay-wet', label: 'Delay Wet', min: 0, max: 1, format: pctFmt },
  { id: 'distortion-amount', label: 'Distortion Drive', min: 0, max: 1, format: pctFmt },
  { id: 'distortion-wet', label: 'Distortion Wet', min: 0, max: 1, format: pctFmt },
  { id: 'master-volume', label: 'Master Volume', min: 0, max: 1, format: pctFmt },
]

export function getAutomationTarget(id: string): AutomationTarget | undefined {
  return AUTOMATION_TARGETS.find(t => t.id === id)
}
