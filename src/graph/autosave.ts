import type { LGraph } from '@comfyorg/litegraph'
import * as Tone from 'tone'
import type { GraphCompiler } from './GraphCompiler'
import { resyncWidgetCallbacks } from './patchIO'

const STORAGE_KEY = 'websynth-autosave'
const SAVE_INTERVAL_MS = 4000

type SerializedGraph = ReturnType<LGraph['asSerialisable']>

interface AutosavePayload {
  graph: SerializedGraph
  bpm: number
  timeSignature: number
}

/**
 * Serializes the current graph, plus the global transport's bpm/time
 * signature (not part of the graph itself — see globalTransport.ts),
 * straight to localStorage. Best-effort only — a quota error or similar is
 * swallowed rather than surfaced, since losing the autosave is never worse
 * than not having one.
 */
export function saveAutosave(graph: LGraph): void {
  try {
    for (const node of graph.nodes) node.serialize_widgets = true
    const transport = Tone.getTransport()
    const payload: AutosavePayload = {
      graph: graph.asSerialisable(),
      bpm: transport.bpm.value,
      timeSignature: transport.timeSignature as number,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    /* best-effort */
  }
}

/**
 * Starts the periodic autosave. A timer, rather than hooking litegraph's own
 * onAfterChange, because the content most worth not losing — Drum
 * Sequencer/Piano Roll pattern edits, widget value changes — never fires
 * that hook at all (it only covers structural changes: nodes and links), so
 * a change-triggered save would silently miss exactly the thing this exists
 * to protect. Also saves once on `beforeunload` as a last-chance capture for
 * an ordinary tab close/refresh (a genuine hang won't run this, but a clean
 * exit will catch anything since the last timer tick).
 */
export function installAutosave(graph: LGraph): void {
  setInterval(() => saveAutosave(graph), SAVE_INTERVAL_MS)
  window.addEventListener('beforeunload', () => saveAutosave(graph))
}

/** Restores a previous autosave into `graph`, if one exists. Returns whether anything was loaded. */
export function loadAutosave(graph: LGraph, compiler: GraphCompiler): boolean {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return false
  try {
    const payload = JSON.parse(raw) as AutosavePayload
    graph.configure(payload.graph)
    resyncWidgetCallbacks(graph)
    compiler.reconcile()
    const transport = Tone.getTransport()
    if (typeof payload.bpm === 'number') transport.bpm.value = payload.bpm
    if (typeof payload.timeSignature === 'number') transport.timeSignature = payload.timeSignature
    return true
  } catch {
    return false
  }
}

export function clearAutosave(): void {
  localStorage.removeItem(STORAGE_KEY)
}
