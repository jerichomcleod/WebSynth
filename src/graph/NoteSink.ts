/** A node type that can be dispatched a scheduled note event directly. */
export interface NoteSink {
  noteOn(frequency: number, velocity: number, time: number, durationSec: number): void
}

export function isNoteSink(node: unknown): node is NoteSink {
  return typeof (node as Partial<NoteSink>).noteOn === 'function'
}
