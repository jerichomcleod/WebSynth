import { vi } from 'vitest'

/**
 * Lightweight Tone.js module mock for vitest/jsdom, which has no real Web
 * Audio implementation. Tone.js needs a real (or native-Node) AudioContext
 * even for Tone.Offline — pulling one in just for tests would mean a
 * platform-specific native dependency for no real benefit here: our own
 * code's job is correct wiring and config, not re-verifying Tone's own DSP,
 * which is already covered by Tone's own upstream test suite. So these
 * mocks record constructor args and connect()/disconnect() calls for
 * assertions, rather than rendering real audio.
 */

export interface ParamMock {
  value: number | string
  rampTo: ReturnType<typeof vi.fn>
  setValueAtTime: ReturnType<typeof vi.fn>
}

export function createParamMock(initial: number | string): ParamMock {
  return { value: initial, rampTo: vi.fn(), setValueAtTime: vi.fn() }
}

export interface ToneNodeMock {
  __type: string
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  toDestination: ReturnType<typeof vi.fn>
  dispose: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
  triggerAttack: ReturnType<typeof vi.fn>
  triggerRelease: ReturnType<typeof vi.fn>
  triggerAttackRelease: ReturnType<typeof vi.fn>
  on: ReturnType<typeof vi.fn>
  off: ReturnType<typeof vi.fn>
  [param: string]: unknown
}

export function createToneNodeMock(
  type: string,
  params: Record<string, number | string> = {},
): ToneNodeMock {
  const node = {
    __type: type,
    connect: vi.fn(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    dispose: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    triggerAttack: vi.fn(),
    triggerRelease: vi.fn(),
    triggerAttackRelease: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  } as ToneNodeMock
  node.connect.mockReturnValue(node)
  node.disconnect.mockReturnValue(node)
  node.toDestination.mockReturnValue(node)
  node.start.mockReturnValue(node)
  node.stop.mockReturnValue(node)

  for (const [key, value] of Object.entries(params)) {
    node[key] = createParamMock(value)
  }
  return node
}

export function createToneModuleMock() {
  // Regular `function` expressions, not arrows: these mocks are invoked with
  // `new` (e.g. `new Tone.Oscillator(...)`), and arrow functions can never
  // be used as constructors.
  return {
    Oscillator: vi.fn().mockImplementation(function (frequency = 440, type = 'sine') {
      return createToneNodeMock('Oscillator', { frequency, type, detune: 0, volume: 0 })
    }),
    Noise: vi.fn().mockImplementation(function (type = 'white') {
      return createToneNodeMock('Noise', { type })
    }),
    Filter: vi.fn().mockImplementation(function (frequency = 350, type = 'lowpass') {
      const node = createToneNodeMock('Filter', { frequency, Q: 1, type })
      // rolloff is a plain settable property on the real Tone.Filter, not a
      // nested Param object, and real Tone.Filter defaults it to -12 even
      // when the constructor isn't given one — matched here so code that
      // reads it before any widget sets it (e.g. a response-curve preview)
      // sees the same default it would against the real class.
      node.rolloff = -12
      return node
    }),
    // attack/decay/sustain/release are plain settable properties on the real
    // Tone.AmplitudeEnvelope, not nested Param objects like frequency/Q are
    // on Filter/Oscillator — so these aren't passed through createParamMock.
    AmplitudeEnvelope: vi.fn().mockImplementation(function (
      attack = 0.01,
      decay = 0.1,
      sustain = 0.5,
      release = 1,
    ) {
      const node = createToneNodeMock('AmplitudeEnvelope')
      node.attack = attack
      node.decay = decay
      node.sustain = sustain
      node.release = release
      return node
    }),
    Gain: vi.fn().mockImplementation(function (gain = 1) {
      return createToneNodeMock('Gain', { gain })
    }),
    Panner: vi.fn().mockImplementation(function (pan = 0) {
      return createToneNodeMock('Panner', { pan })
    }),
    Destination: createToneNodeMock('Destination'),
    Limiter: vi.fn().mockImplementation(function (threshold = -3) {
      return createToneNodeMock('Limiter', { threshold })
    }),
    LFO: vi.fn().mockImplementation(function (frequency = 1, min = 0, max = 1) {
      const node = createToneNodeMock('LFO', { frequency, amplitude: 1 })
      node.min = min
      node.max = max
      node.type = 'sine'
      node.phase = 0
      return node
    }),
    // Signal's `.value` is a getter/setter directly on the instance (unlike
    // Filter/Oscillator, whose frequency/Q/etc are nested Param objects).
    Signal: vi.fn().mockImplementation(function (value = 0) {
      const node = createToneNodeMock('Signal')
      node.value = value
      return node
    }),
    Reverb: vi.fn().mockImplementation(function (decay = 2) {
      const node = createToneNodeMock('Reverb', { wet: 1 })
      node.decay = decay
      node.preDelay = 0
      return node
    }),
    FeedbackDelay: vi.fn().mockImplementation(function (delayTime = 0.25, feedback = 0.3) {
      return createToneNodeMock('FeedbackDelay', { wet: 1, delayTime, feedback })
    }),
    Distortion: vi.fn().mockImplementation(function (distortion = 0.4) {
      const node = createToneNodeMock('Distortion', { wet: 1 })
      node.distortion = distortion
      return node
    }),
    Chorus: vi.fn().mockImplementation(function (frequency = 4, delayTime = 2.5, depth = 0.5) {
      const node = createToneNodeMock('Chorus', { wet: 1, frequency })
      node.depth = depth
      node.delayTimeMs = delayTime
      return node
    }),
    BitCrusher: vi.fn().mockImplementation(function (bits = 4) {
      return createToneNodeMock('BitCrusher', { wet: 1, bits })
    }),
    FrequencyShifter: vi.fn().mockImplementation(function (frequency = 0) {
      return createToneNodeMock('FrequencyShifter', { wet: 1, frequency })
    }),
    Recorder: vi.fn().mockImplementation(function () {
      const node = createToneNodeMock('Recorder')
      node.start = vi.fn().mockResolvedValue(undefined)
      node.stop = vi.fn().mockResolvedValue(new Blob())
      return node
    }),
    Part: vi.fn().mockImplementation(function (
      callback: (time: number, value: unknown) => void,
      events: unknown[] = [],
    ) {
      const node = createToneNodeMock('Part')
      node.callback = callback
      node.events = events
      node.loop = false
      node.loopEnd = 0
      return node
    }),
    // A fixed value is fine here — tests only need a real number back, not
    // genuine tempo-aware conversion.
    Time: vi.fn().mockImplementation(() => ({ toSeconds: () => 0.125 })),
    Loop: vi.fn().mockImplementation(function (callback: (time: number) => void, interval = 1) {
      const node = createToneNodeMock('Loop')
      node.callback = callback
      node.interval = interval
      return node
    }),
    Analyser: vi.fn().mockImplementation(function (type = 'waveform', size = 1024) {
      const node = createToneNodeMock('Analyser', { type })
      node.getValue = vi.fn().mockReturnValue(new Float32Array(size))
      return node
    }),
    getTransport: vi.fn().mockReturnValue(createTransportMock()),
    now: vi.fn().mockReturnValue(0),
    start: vi.fn().mockResolvedValue(undefined),
    getContext: vi.fn().mockReturnValue({ state: 'running' }),
  }
}

function createTransportMock() {
  const transport = createToneNodeMock('Transport')
  transport.bpm = createParamMock(120)
  transport.swing = 0
  transport.swingSubdivision = '16n'
  transport.state = 'stopped'
  transport.PPQ = 192
  transport.timeSignature = 4
  transport.start = vi.fn(() => { transport.state = 'started' })
  transport.stop = vi.fn(() => { transport.state = 'stopped' })
  return transport
}
