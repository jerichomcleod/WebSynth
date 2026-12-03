import type { LGraph, LGraphNode } from '@comfyorg/litegraph'
import type { ToneAudioNode } from 'tone'

/** A node type that other nodes can wire audio into. */
export interface AudioSourceNode {
  getAudioOutput(slot: number): ToneAudioNode
}

/** A node type that can receive audio from another node. */
export interface AudioSinkNode {
  getAudioInput(slot: number): ToneAudioNode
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
      fromNode.getAudioOutput(link.origin_slot).connect(toNode.getAudioInput(link.target_slot))
    }
  }
}
