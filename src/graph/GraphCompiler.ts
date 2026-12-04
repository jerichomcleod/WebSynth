import type { LGraph, LGraphNode } from '@comfyorg/litegraph'
import type { InputNode, ToneAudioNode } from 'tone'

/**
 * A node type that other nodes can wire audio into. Typed as ToneAudioNode
 * specifically (narrower than Tone's own OutputNode union, which also
 * allows a raw native AudioNode) because every node in this app wraps a
 * real Tone object — and ToneAudioNode.connect() has a single overload
 * accepting the full InputNode union, where a union return type here would
 * make TypeScript try to satisfy AudioNode.connect()'s native-only overloads
 * too.
 */
export interface AudioSourceNode {
  getAudioOutput(slot: number): ToneAudioNode
}

/**
 * A node type that can receive audio from another node. The target can be a
 * plain audio passthrough or a specific Param/Signal (e.g. a filter's
 * frequency) — Web Audio sums multiple connections into the same Param, so
 * a modulation input and a widget-set base value compose for free.
 */
export interface AudioSinkNode {
  getAudioInput(slot: number): InputNode
}

export function isAudioSource(node: LGraphNode): node is LGraphNode & AudioSourceNode {
  return typeof (node as Partial<AudioSourceNode>).getAudioOutput === 'function'
}

export function isAudioSink(node: LGraphNode): node is LGraphNode & AudioSinkNode {
  return typeof (node as Partial<AudioSinkNode>).getAudioInput === 'function'
}

/**
 * Keeps the real Tone.js audio graph in sync with the litegraph node graph's
 * current topology. A link between an audio-rate output socket and an
 * audio-rate input socket becomes a real Tone.js .connect() call.
 *
 * This does a full disconnect-and-rebuild on every topology change rather
 * than diffing — simple and correct for the node counts this app expects,
 * and avoids currently-sounding voices being left half-wired by a partial
 * reconciliation.
 */
export class GraphCompiler {
  constructor(private readonly graph: LGraph) {
    // Connecting/disconnecting a link calls the per-node onConnectionsChange
    // hook, not a graph-level one — graph.afterChange() → onAfterChange is
    // the hook that actually fires after any structural change (links,
    // node add/remove), so that's what we reconcile from.
    graph.onAfterChange = () => this.reconcile()
    graph.onNodeAdded = () => this.reconcile()
    graph.onNodeRemoved = () => this.reconcile()
  }

  reconcile(): void {
    for (const node of this.graph.nodes) {
      if (!isAudioSource(node)) continue
      for (let slot = 0; slot < node.outputs.length; slot++) {
        node.getAudioOutput(slot).disconnect()
      }
    }

    for (const link of this.graph.links.values()) {
      const fromNode = this.graph.getNodeById(link.origin_id)
      const toNode = this.graph.getNodeById(link.target_id)
      if (!fromNode || !toNode) continue
      if (!isAudioSource(fromNode) || !isAudioSink(toNode)) continue
      // During a patch load, links are parsed before nodes are even added
      // (then reconciled once per node added), so a link can briefly name a
      // slot a dynamic-output node (e.g. Control Surface) hasn't grown to
      // yet. Guard against the resulting out-of-range getAudioOutput call
      // rather than crashing mid-load — the next reconcile (explicitly
      // triggered once loading finishes) picks it up correctly.
      if (link.origin_slot >= fromNode.outputs.length) continue
      if (link.target_slot >= toNode.inputs.length) continue
      // A node can implement AudioSourceNode/AudioSinkNode while also having
      // plain 'notes'-type slots for note dispatch (e.g. Drum Rack's audio
      // output alongside its per-drum trigger outputs) — isAudioSource/Sink
      // only say the node has *some* audio slot, not that *this* link's own
      // slots are among them, so a note-type link still has to be excluded
      // by its own socket type here, or it gets wired as if it were audio.
      if (fromNode.outputs[link.origin_slot].type === 'notes') continue
      if (toNode.inputs[link.target_slot].type === 'notes') continue
      fromNode.getAudioOutput(link.origin_slot).connect(toNode.getAudioInput(link.target_slot))
    }
  }
}
