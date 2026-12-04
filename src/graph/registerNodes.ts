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
import { ReverbNode, DelayNode, DistortionNode, ChorusNode, BitCrusherNode, FrequencyShifterNode } from './nodes/EffectNode'
import { RecorderNode } from './nodes/RecorderNode'
import { VoiceRackNode } from './nodes/VoiceRackNode'
import { MonoVoiceRackNode } from './nodes/MonoVoiceRackNode'
import { PianoRollNode } from './nodes/PianoRollNode'
import { AutomationPadNode } from './nodes/AutomationPadNode'
import { MidiInNode } from './nodes/MidiInNode'
import { OscilloscopeNode } from './nodes/OscilloscopeNode'
import { SampleHoldNode } from './nodes/SampleHoldNode'
import { ControlSurfaceNode } from './nodes/ControlSurfaceNode'
import { DrumRackNode } from './nodes/DrumRackNode'
import { DrumSequencerNode } from './nodes/DrumSequencerNode'

export function registerNodes(): void {
  LiteGraph.registerNodeType('source/oscillator', OscillatorNode)
  LiteGraph.registerNodeType('source/noise', NoiseNode)
  LiteGraph.registerNodeType('filter/lowpass', LpfNode)
  LiteGraph.registerNodeType('filter/highpass', HpfNode)
  LiteGraph.registerNodeType('modulator/envelope', EnvelopeNode)
  LiteGraph.registerNodeType('modulator/lfo', LfoNode)
  LiteGraph.registerNodeType('control/slider', SliderNode)
  LiteGraph.registerNodeType('control/knob', KnobNode)
  LiteGraph.registerNodeType('control/surface', ControlSurfaceNode)
  LiteGraph.registerNodeType('mixing/mixer', MixerNode)
  LiteGraph.registerNodeType('mixing/pan', PanNode)
  LiteGraph.registerNodeType('io/output', OutputNode)
  LiteGraph.registerNodeType('effect/reverb', ReverbNode)
  LiteGraph.registerNodeType('effect/delay', DelayNode)
  LiteGraph.registerNodeType('effect/distortion', DistortionNode)
  LiteGraph.registerNodeType('effect/chorus', ChorusNode)
  LiteGraph.registerNodeType('io/save', RecorderNode)
  LiteGraph.registerNodeType('instrument/voice-rack', VoiceRackNode)
  LiteGraph.registerNodeType('instrument/mono-voice-rack', MonoVoiceRackNode)
  LiteGraph.registerNodeType('sequencing/piano-roll', PianoRollNode)
  LiteGraph.registerNodeType('modulator/automation-pad', AutomationPadNode)
  LiteGraph.registerNodeType('sequencing/midi-in', MidiInNode)
  LiteGraph.registerNodeType('effect/bitcrusher', BitCrusherNode)
  LiteGraph.registerNodeType('effect/frequency-shifter', FrequencyShifterNode)
  LiteGraph.registerNodeType('utility/oscilloscope', OscilloscopeNode)
  LiteGraph.registerNodeType('utility/sample-hold', SampleHoldNode)
  LiteGraph.registerNodeType('instrument/drum-rack', DrumRackNode)
  LiteGraph.registerNodeType('sequencing/drum-sequencer', DrumSequencerNode)
}
