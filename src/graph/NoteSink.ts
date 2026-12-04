/** A node type that can be dispatched a scheduled note event directly. */
export interface NoteSink {
  noteOn(frequency: number, velocity: number, time: number, durationSec: number): void
}

export function isNoteSink(node: unknown): node is NoteSink {
  return typeof (node as Partial<NoteSink>).noteOn === 'function'
}

/**
 * A node type that takes real note-on/note-off pairs instead of a
 * fixed-duration hit — for a mono/lead voice doing legato (gliding pitch
 * without retriggering the envelope while a note is still held) or anything
 * else that needs to know when a key is actually released, not just how
 * long it was pre-scheduled to last. `noteOff` carries `frequency` so a
 * note-priority voice can tell *which* held note was released, not just
 * that some note was.
 */
export interface HeldNoteSink {
  noteOn(frequency: number, velocity: number, time: number): void
  noteOff(frequency: number, time: number): void
}

export function isHeldNoteSink(node: unknown): node is HeldNoteSink {
  const n = node as Partial<HeldNoteSink>
  return typeof n.noteOn === 'function' && typeof n.noteOff === 'function'
}
