# WebSynth

A browser-based modular synthesizer: a ComfyUI-style node-graph editor where oscillators, filters, envelopes, effects, modulation sources, and a piano roll are placeable objects you wire together, built on [litegraph](https://github.com/Comfy-Org/litegraph.js) (the canvas/graph engine) and [Tone.js](https://tonejs.github.io/) (the audio layer).

## Features

- **Node-graph canvas** — add a node from the panel by clicking it (drops at the viewport center) or dragging it onto the canvas (drops at the cursor), wire outputs to inputs, pan/zoom; each node's title bar has its own close (✕) and minimize (▲/▼, flips direction when collapsed) buttons instead of one overloaded dot; DOM-embedded nodes (Piano Roll, Drum Sequencer, Automation Pad) visually scale with zoom and stack in the same front-to-back order as plain nodes
- **Global transport** — one shared Play/Stop, BPM, and beats-per-bar (time signature) control in the header, driving every sequencer at once since they all schedule against the same `Tone.Transport`; each Drum Sequencer/Piano Roll still has its own bar count, grid resolution (8th/16th/32nd), and loop on/off
- **Sources** — Oscillator (sine/square/sawtooth/triangle, with detune/phase/volume and a live waveform preview), Noise (white/pink/brown)
- **Widget-aligned mod inputs** — every continuously-modulatable parameter (a real Tone.js `Signal`/`Param`, not a plain property) exposes a wireable mod-input socket drawn right on that widget's own row via litegraph's native widget-input-slot support, rather than stacked in an unrelated block; the widget greys out while its socket is wired (the wire is "in control") but its last value still contributes as the Web-Audio-summed base/offset
- **Modulation routing** — a dedicated `cv` socket type marks control-rate outputs (Knob, Slider, LFO, Sample & Hold, Automation Pad, Control Surface) so litegraph itself refuses to wire one into an audio-chain socket; any of them can drive a Filter's freq/Q, an Oscillator's freq/volume/detune, a Pan's pan amount, a Mixer or Drum Rack channel's level, a Voice Rack/Mono Voice Rack's filter freq/Q, an effect's wet mix (plus Delay's feedback/time, Chorus's rate, Bitcrusher's bits, Frequency Shifter's shift), or another LFO's own rate/amount (chaining modulators); an LFO preview redraws live as its shape changes
- **Envelope** — ADSR with per-stage curve shapes (linear/exponential/sine/cosine/bounce/ripple/step), manual trigger buttons, a `notes`-typed `gate` input so any note-dispatching node (Piano Roll, MIDI In, Drum Sequencer) can trigger it directly via `HeldNoteSink` (frequency is ignored — an envelope has no pitch), and an on-node sketch of the resulting attack/decay/sustain/release shape
- **Filters** — Low-Pass, High-Pass, each with freq/Q mod inputs, a rolloff combo (-12/-24/-48/-96 dB/oct), and an illustrative frequency-response curve drawn from the current freq/Q/rolloff
- **Effects** — Reverb, Delay (now with a time mod input alongside feedback/wet), Distortion (with oversample control), Chorus (with delayTime/spread and a rate mod input), Bitcrusher (with a bits mod input), Frequency Shifter (with a shift mod input) — each a single-purpose node you can chain in any order
- **Control Surface** — one node hosting 1–8 independently min/max/value-configurable knobs or sliders, each with its own wireable `cv` output socket; a redesigned Knob also supports angle-based ("compass") dragging in addition to vertical drag
- **Mixing** — Mixer (4 independent-level inputs, each level also wireable via its own mod input), Pan (with a pan mod input)
- **Piano Roll** — the original drag-to-place grid editor, embedded directly in a node, with per-note velocity and swing, scheduled via Tone.Transport/Tone.Part; its own bar count and grid resolution (8th/16th/32nd) are independent of every other sequencer, and a loop toggle controls whether its pattern repeats; its pattern, octave range, bars, resolution, and loop state all persist through Save/Load
- **Drum Sequencer** — a fixed-row (8-channel) step grid reusing the Piano Roll's own grid/drag mechanics, with each row tagged by a fixed percussion note number (`drumMap.ts`) rather than a tunable frequency; dispatches through one combined `midi` output (real note-on/off events, like a MIDI cable), meant to be wired into a Drum Rack's `midi` input; has its own bars/resolution/loop controls, same as Piano Roll
- **Drum Rack** — a pure MIDI router: one `midi` input demuxes incoming note-on/off events (by the same fixed note map Drum Sequencer tags its rows with) into 8 separate trigger outputs, each meant to gate your own hand-built Oscillator → Envelope → Filter → Effects chain for that drum; no audio passes through this node at all — each channel's `level` widget instead scales the velocity of the dispatched trigger
- **Voice Rack** — a fixed 8-voice polyphonic instrument (Oscillator → Envelope → Filter) with round-robin/steal-oldest allocation, portamento, unison (1–4 detuned oscillators per voice), and a shared filter freq/Q mod input that reaches every voice at once via an internal "mod bus" signal; chords and overlapping notes genuinely play on distinct voices
- **Mono Voice Rack** — a single persistent voice with real legato (a new note while one is still held glides pitch without retriggering the envelope, and releasing falls back to the next still-held note — last-note priority — rather than cutting out) and its own filter freq/Q mod inputs
- **MIDI In** — drive a Voice Rack or Mono Voice Rack from a real MIDI controller via the Web MIDI API, honoring real note-off (or velocity-0 note-on) against anything that takes held notes
- **Held-note model** — `HeldNoteSink` (real `noteOn`/`noteOff` pairs) alongside the original fixed-duration `NoteSink`; the Piano Roll and MIDI In prefer it when the connected instrument supports it, enabling genuine legato/glide
- **Oscilloscope** — live waveform display for whatever's patched in
- **Save / Load patch** — buttons in the top-right of the header, on the same row as the title — save the whole graph (wiring, widget values, and each node's own extra state — patterns, automation paths, control-surface layout) as a `.json` file and load it back, via litegraph's own serialize/configure plus per-node `onSerialize`/`onConfigure` hooks
- **Autosave** — the whole graph (plus the global BPM/time signature) is saved to `localStorage` every few seconds and on tab close, and silently restored on the next load — a hang that's resolved with a refresh doesn't cost you the patch
- **Clear** — wipes the current patch back to empty, disposing every node's real Tone.js objects properly; confirms first if there's anything on the canvas to lose
- **Undo / Redo** — toolbar buttons and Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z track node add/remove, link add/remove, and parameter (widget) changes — any number of steps back and forward; making a new tracked change after undoing discards the redo history, same as any standard editor. Dragging a node around the canvas is deliberately **not** tracked and never affects undo/redo — a node's on-screen position always reflects wherever it currently sits, not whatever position was live when some earlier change was recorded. Load Patch and Clear are each recorded as one step (not one per node) so either can itself be undone back to the prior patch
- **Save (audio)** — record and download the output as a WebM audio file

## Getting Started

```bash
npm install
npm run dev       # start dev server at http://localhost:5173
npm run build     # production build → dist/
npm test          # run tests once
npm run test:watch  # watch mode
```

Click anywhere on the canvas once to start the audio context (required by browser autoplay policy), then build a patch: place an Oscillator, a Low-Pass Filter, and an Output node, wire them left to right, and turn the knobs. Use the **Save Patch**/**Load Patch** buttons in the top-right of the header to persist a graph to a `.json` file and reload it later.

## Tech Stack

| Tool | Purpose |
|------|---------|
| [Vite](https://vite.dev) | Dev server & bundler |
| TypeScript | Type safety |
| [litegraph](https://github.com/Comfy-Org/litegraph.js) (`@comfyorg/litegraph`, pinned at 0.17.2) | Node-graph canvas UI — deprecated upstream (folded into ComfyUI_frontend's own repo), so this is a frozen, working snapshot; pinned exactly rather than range-matched since there will be no further releases |
| [Tone.js](https://tonejs.github.io/) | Audio synthesis, effects, and Transport/Part scheduling |
| Web MIDI API | MIDI controller input |
| [Vitest](https://vitest.dev) | Unit testing |

## Architecture

- **`src/graph/nodes/`** — one class per node type, each an `LGraphNode` subclass wrapping a real Tone.js object (or, for the Piano Roll/Drum Sequencer/Automation Pad, an embedded DOM component)
- **`src/graph/GraphCompiler.ts`** — keeps Tone.js's real `.connect()` graph in sync with the litegraph canvas's current wiring; audio-rate links become `.connect()` calls, including straight into a parameter's `Signal`/`Param` (so a widget-set base value and a patched-in modulation source sum natively, no extra plumbing); its connect loop bounds-checks slot indices defensively since links can reference not-yet-constructed slots mid-load
- **`src/graph/modInput.ts`** — the `cv`/`audio,cv` socket-type constants and `InputMap`, a small helper that keeps a node's `getAudioInput(slot)` mapping in the same order its input sockets are declared and, when given a widget's name, tags the socket so litegraph draws it on that widget's own row (its native widget-input-slot support) instead of stacked in a separate block
- **`src/graph/voiceChain.ts`** — the shared oscillator(s) → gain → envelope → filter chain builder used by the Voice Rack and Mono Voice Rack, so each doesn't hand-roll its own wiring
- **`src/graph/ValueWidget.ts`** — the shared custom-widget draw/drag logic behind Knob, Slider, and the Control Surface's per-control widgets
- **`src/graph/NoteSink.ts`** — two interfaces a node can implement to receive scheduled note events directly (a method call, not a Web Audio connection): `NoteSink` (one fixed-duration hit) and `HeldNoteSink` (real `noteOn`/`noteOff` pairs, for legato or for gating an Envelope); the Piano Roll, Drum Sequencer, and MIDI In all prefer `HeldNoteSink` when the connected target supports it
- **`src/graph/patchIO.ts`** — `savePatch`/`loadPatch`, built on litegraph's own `graph.asSerialisable()`/`graph.load()`; nodes with extra non-widget state (pattern data, automation paths, control-surface layout) persist it via `onSerialize`/`onConfigure`
- **`src/graph/autosave.ts`** — periodic (4s) + `beforeunload` save of the serialized graph and global BPM/time signature to `localStorage`, restored on load via the same `configure()`/`resyncWidgetCallbacks`/`reconcile()` path as `patchIO.ts`
- **`src/graph/history.ts`** — undo/redo: a content-only diff (ignoring `pos`/`size`) against a tracked baseline, re-checked after every `onAfterChange` (node drag, link add/remove), `onNodeAdded`/`onNodeRemoved`, and `onWidgetChanged` (fires only for a real interactive widget edit — litegraph's own `BaseWidget.setValue`, never this app's own `.callback()`-only restores) — chains onto `GraphCompiler`'s existing hook assignments rather than replacing them. A restore (`graph.configure()`) re-applies whatever positions were live immediately beforehand, so undo/redo never moves nodes as a side effect; `beginBatch`/`endBatch` bracket a multi-node operation (Load, Clear) into one step instead of one per node
- **`src/graph/domWidget.ts`** — embeds a real, pointer-interactive DOM element inside a node's body (litegraph's npm package doesn't ship this; it's ComfyUI's own unpublished app-layer technique, reimplemented here from the canvas's transform math); the element scales with canvas zoom via CSS `transform` and its z-index tracks litegraph's own node paint order
- **`src/graph/titleButtons.ts`** — monkeypatches `LiteGraph.createNode` and installs `onDrawTitleBox` so every node gets its own close/minimize dot buttons, independent of litegraph's single built-in collapse dot
- **`src/graph/globalTransport.ts`** / **`src/graph/sequencerSync.ts`** — the header's shared Play/Stop/BPM/beats-per-bar control, and the pub/sub each sequencer node subscribes to so a time-signature change resets its own pattern
- **`src/graph/sequencerTiming.ts`** — shared step-scheduling math for Drum Sequencer/Piano Roll: converts a grid step to an absolute tick offset (`"<n>i"`, Tone's own tick-time notation), independent of both the current BPM and time signature, so a sequencer's own bar count/grid resolution and the global tempo/time signature can all change independently without retiming anything
- **`src/audio/`, `src/sequencer/`, `src/ui/`** — the original hand-rolled DSP/piano-roll/automation-pad code. Most of the UI layer (`PianoRollEditor`, `DrumSequencerEditor` — a thin wrapper around `PianoRollEditor` with fixed channel rows instead of a chromatic keyboard — `AutomationPad`, `KeySelector`) is reused unchanged inside the new nodes; the old native-Web-Audio DSP classes (`Oscillator`, `Envelope`, `Instrument`, `EffectsChain`, `Sequencer`, `Exporter`, `AudioEngine`) are superseded by Tone.js inside the graph nodes but still present (and still tested) since nothing currently deletes them
- **`src/test-utils/toneMocks.ts`, `src/test-utils/canvasMocks.ts`** — Tone.js needs a real (or native-binding) AudioContext even for offline rendering, and jsdom has no 2D canvas backend, neither of which exist under jsdom; node tests mock the `tone` module and stub a minimal `CanvasRenderingContext2D`, asserting on wiring/config/draw-calls rather than re-verifying Tone's own DSP or doing pixel comparison

## Known limitations

- The Voice Rack's internal chain (Oscillator → Envelope → Filter) is fixed, not a rewireable nested subgraph — litegraph's `SubgraphNode` isn't a normal registrable node type, and cloning an arbitrary user-wired chain into 8 synced voices would need substantially more machinery than this pass built
- The Piano Roll's and Drum Sequencer's velocity is a single per-pattern default, not a draggable per-note velocity lane
- A DOM-embedded node (Piano Roll, Drum Sequencer, Automation Pad) is always real DOM content layered above the `<canvas>`, so it still visually covers a plain canvas-drawn node dragged behind it regardless of z-order — only DOM-vs-DOM stacking order was fixed; DOM-above-canvas-always is an accepted tradeoff, same as ComfyUI's own behavior
- Changing a sequencer's grid resolution (or the global beats-per-bar) clears that sequencer's own pattern rather than trying to remap existing notes onto the new grid — what a step index means has genuinely changed, so there's no non-guessing way to carry old notes forward; changing only its bar count preserves notes that still fit and drops/truncates any that don't
- The graph editor renders at standard rather than retina-sharp resolution on high-DPI displays (works around a bug in litegraph's background-compositing code, which always fills exactly `1/devicePixelRatio` of the canvas otherwise)
- The Filter and Envelope on-node visualizations are illustrative sketches from current widget values, not FFT-measured or envelope-simulated — a filter's resonance bump and an envelope's segment widths are both approximations

## Project Structure

```
src/
  graph/
    nodes/        # One class per node type (see Features above)
    GraphCompiler.ts
    domWidget.ts
    modInput.ts
    voiceChain.ts
    ValueWidget.ts
    NoteSink.ts
    patchIO.ts
    autosave.ts
    history.ts
    titleButtons.ts
    globalTransport.ts
    sequencerSync.ts
    sequencerTiming.ts
    registerNodes.ts
  audio/          # Original Web Audio DSP: AudioEngine, Oscillator, Envelope, NoiseGenerator, Instrument, Exporter
  sequencer/      # Sequencer clock, Pattern data model (PlacedNote), KeyHelper (scales/frequencies)
  ui/             # Reused DOM components: PianoRollEditor, DrumSequencerEditor, AutomationPad, KeySelector, SoundDesigner, TransportBar
  automation/     # Spline/AutomationPath math behind the Automation Pad
  test-utils/     # audioMocks (native Web Audio), toneMocks (Tone.js), canvasMocks (2D canvas stub)
  types.ts        # Shared TypeScript interfaces
  main.ts         # App entry point — mounts the litegraph canvas
index.html
```

## Implementation Status

- [x] Phase 1 — litegraph + Tone.js scaffold, full-canvas graph editor shell
- [x] Phase 2 — Core signal-path nodes (Oscillator, Noise, LPF, HPF, Envelope, Mixer, Pan, Output) + GraphCompiler
- [x] Phase 3 — Modulation nodes (LFO, Slider, Knob) and parameter modulation inputs
- [x] Phase 4 — Effects (Reverb, Delay, Distortion, Chorus) + Save/export node
- [x] Phase 5 — Piano Roll node (embedded editor, velocity, swing) + 8-voice Voice Rack
- [x] Phase 6 — Automation Pad node (generic X/Y outputs)
- [x] Phase 7 — Portamento, unison, Sample & Hold, MIDI In, Oscilloscope, Bitcrusher, Frequency Shifter

**Round 2** — flexible modulation, UI polish, voice variants, save/load, visualizations:

- [x] Phase A — `cv` modulation socket type; Filter Q, Oscillator detune, and LFO rate/amount exposed as mod inputs
- [x] Phase B — DOM widgets scale with canvas zoom and stack in litegraph's own paint order
- [x] Phase C — Knob/Slider redesign (cleaner face, value label, angle-based "compass" drag) behind a shared `ValueWidget`
- [x] Phase D — Control Surface node (1–8 independently wireable knobs/sliders)
- [x] Phase E — richer Chorus/Distortion/Envelope/Oscillator/LFO/Filter controls (delayTime/spread, oversample, curve shapes, detune/phase, rolloff)
- [x] Phase F — Save/Load patch (toolbar buttons, litegraph serialize/configure, per-node `onSerialize`/`onConfigure`)
- [x] Phase G — `HeldNoteSink` + Mono Voice Rack (real legato/glide/last-note-priority release)
- [x] Phase H — Drum Sequencer (fixed-channel step grid) + Drum Voice Rack (8 independent one-shot voices) — superseded in Round 3, see below
- [x] Phase I — On-node visualizations (Envelope ADSR shape, LFO/Oscillator waveform preview, Filter frequency response)

**Round 3** — real, widget-aligned parameter inputs everywhere a Tone.js `Signal`/`Param` genuinely exists, and a Drum Sequencer/Drum Rack split:

- [x] Widget-aligned mod inputs — `InputMap` gained an optional widget-name tag; every existing mod input (Filter, LFO, Oscillator, effects' wet) now sits on its own widget's row instead of stacked above the widgets
- [x] Filled the real gaps this surfaced — Oscillator gained a `volume` widget to pair with its previously-orphaned `vol mod` input; Delay/Chorus/Bitcrusher/Frequency Shifter gained mod inputs for every remaining `Signal`/`Param` target (time, rate, bits, shift) they were missing
- [x] New mod inputs on nodes that had none at all — Pan (pan), Mixer (per-channel level), and — the gap called out hardest — Voice Rack and Mono Voice Rack's filter freq/Q (Voice Rack's reaches all 8 cloned voices at once via an internal "mod bus" `Tone.Signal` pair, since one wire can't fan out to 8 separate targets through `getAudioInput` alone)
- [x] Envelope gate input — implements `HeldNoteSink` (`noteOn`/`noteOff` → `triggerAttack`/`triggerRelease`, frequency ignored), so any note-dispatching node can trigger it directly over a real wire, not just its own manual buttons
- [x] Drum Sequencer/Drum Rack split — Drum Sequencer is now a pure trigger source with one `notes` output per row, wired directly to a hand-built voice's own Envelope gate; Drum Rack is now a pure 8-channel audio mixer with no note-handling at all, replacing the old combined node's fixed-internal-oscillator design; Drum Voice Rack is removed outright (superseded by wiring real Oscillator → Envelope → Effects chains per drum sound)

**Round 4** — title-bar buttons, drag-to-place, a MIDI-based Drum Sequencer/Drum Rack redesign, and global transport:

- [x] Node title bar gained its own close (✕) and minimize (▲/▼) buttons, replacing litegraph's single overloaded collapse dot
- [x] Dragging a node-panel entry onto the canvas drops it at the cursor, alongside the existing click-to-center behavior
- [x] Drum Sequencer now dispatches one combined `midi` output (real note-on/off events) instead of a `notes` output per row; Drum Rack is now a pure MIDI router — one `midi` input demuxed by a fixed note map (`drumMap.ts`) into 8 trigger outputs, with no audio passing through it at all and each channel's `level` widget scaling the dispatched trigger's velocity instead of an audio gain
- [x] Global transport — one shared Play/Stop, BPM, and beats-per-bar control in the header, replacing each sequencer's own now-removed `bpm`/`play / stop` widgets; every sequencer still schedules against the same `Tone.Transport`, so one control reaches all of them
- [x] Per-sequencer bars, grid resolution (8th/16th/32nd), and loop on/off, replacing hardcoded 2-bar/16th-note/always-looping patterns; a resolution or global time-signature change resets that sequencer's own pattern (what a step index means has changed), while a bar-count change preserves notes that still fit

**Round 5** — autosave, a Clear button, and undo/redo:

- [x] Autosave — the graph and global BPM/time signature persist to `localStorage` on a timer and on tab close, and restore automatically on the next load, so a hang resolved by a refresh doesn't cost a patch
- [x] Clear button — alongside Save/Load, confirms first if there's anything on the canvas
- [x] Undo/Redo — toolbar buttons plus Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z; tracks node add/remove, link add/remove, and parameter changes any number of steps back and forward, discarding redo history on a new change; on-canvas dragging is deliberately excluded from the record entirely, and Load/Clear are each one undoable step rather than one per node

**Tests:** 386 passing across 41 test files

## License

ISC
