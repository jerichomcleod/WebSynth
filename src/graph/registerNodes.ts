import { LiteGraph } from '@comfyorg/litegraph'
import { OscillatorNode } from './nodes/OscillatorNode'
import { NoiseNode } from './nodes/NoiseNode'
import { LpfNode, HpfNode } from './nodes/FilterNode'
import { EnvelopeNode } from './nodes/EnvelopeNode'
import { MixerNode } from './nodes/MixerNode'
import { PanNode } from './nodes/PanNode'
import { OutputNode } from './nodes/OutputNode'
import { LfoNode } from './nodes/LfoNode'
import { SliderNode, KnobNode } from './nodes/ValueNode'

export function registerNodes(): void {
  LiteGraph.registerNodeType('source/oscillator', OscillatorNode)
  LiteGraph.registerNodeType('source/noise', NoiseNode)
  LiteGraph.registerNodeType('filter/lowpass', LpfNode)
  LiteGraph.registerNodeType('filter/highpass', HpfNode)
  LiteGraph.registerNodeType('modulator/envelope', EnvelopeNode)
  LiteGraph.registerNodeType('modulator/lfo', LfoNode)
  LiteGraph.registerNodeType('control/slider', SliderNode)
  LiteGraph.registerNodeType('control/knob', KnobNode)
  LiteGraph.registerNodeType('mixing/mixer', MixerNode)
  LiteGraph.registerNodeType('mixing/pan', PanNode)
  LiteGraph.registerNodeType('io/output', OutputNode)
}
