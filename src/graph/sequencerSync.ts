const listeners = new Set<() => void>()

/**
 * Called whenever the global transport's time signature (beats per bar)
 * changes. Each sequencer node's own grid width is derived from that global
 * value together with its own per-node bars/resolution settings, so every
 * live sequencer registers here to recompute its pattern and re-schedule.
 */
export function onGlobalTimeSignatureChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function notifyGlobalTimeSignatureChange(): void {
  for (const cb of listeners) cb()
}
