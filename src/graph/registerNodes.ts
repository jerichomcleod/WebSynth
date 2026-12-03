import { LiteGraph } from '@comfyorg/litegraph'
import { OscillatorNode } from './nodes/OscillatorNode'
import { NoiseNode } from './nodes/NoiseNode'
import { LpfNode, HpfNode } from './nodes/FilterNode'
import { EnvelopeNode } from './nodes/EnvelopeNode'
import { MixerNode } from './nodes/MixerNode'
import { PanNode } from './nodes/PanNode'
import { OutputNode } from './nodes/OutputNode'

export function registerNodes(): void {
  LiteGraph.registerNodeType('source/oscillator', OscillatorNode)
  LiteGraph.registerNodeType('source/noise', NoiseNode)
  LiteGraph.registerNodeType('filter/lowpass', LpfNode)
  LiteGraph.registerNodeType('filter/highpass', HpfNode)
  LiteGraph.registerNodeType('modulator/envelope', EnvelopeNode)
  LiteGraph.registerNodeType('mixing/mixer', MixerNode)
  LiteGraph.registerNodeType('mixing/pan', PanNode)
  LiteGraph.registerNodeType('io/output', OutputNode)
}
