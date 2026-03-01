# SemiMod — Semi-Modular Random Sound Generator

## Overview
A web-based synthesizer that generates creative sounds with randomized parameters. Built with a semi-modular architecture inspired by hardware synths like the Moog Grandmother.

## Tech Stack
- **Frontend**: React + Tailwind CSS + Zustand (state management)
- **Backend**: Express.js
- **Database**: PostgreSQL via Drizzle ORM (`drizzle-orm/node-postgres` with `pg` Pool)
- **Audio**: Web Audio API (native browser)
- **Recording**: MediaRecorder API with client-side WAV export
- **Build**: Vite

## Architecture

### Signal Chain
```
[OSC 1] ──┐                    ┌─ per-voice ──────────────────────┐   ┌─ persistent effects ──────────────────────────────────────────────┐
           ├──► [MIXER GAINS] ──► [FILTER] ──► [AMP ENV] ──► [EFFECTS INPUT] ──► [DISTORTION] ──► [BITCRUSHER] ──► [DELAY] ──► [REVERB] ──► [MASTER]
[OSC 2] ──┘                    └──────────────────────────────────┘   └────────────────────────────────────────────────────────────────────┘   │
[NOISE] ──┘                                                                                                                            [RECORDER]
```
- Per-voice nodes (filter, ampEnv, osc gains) are created on each noteOn and cleaned up after release
- 3ms click guard on all envelope attack/release to prevent DC step discontinuities
- Retrigger: old voice fades out independently via its own ampEnv while new voice starts fresh

### Modulation System
- **LFO 1**: Persistent OscillatorNode (sine/triangle/square/sawtooth), sampled via AnalyserNode (fftSize=32)
- **LFO 2**: Audio-rate capable (0.1–200Hz), persistent OscillatorNode. For osc frequency/detune targets, connects directly to AudioParams via gain nodes (`lfo2FmOsc1`/`lfo2FmOsc2`) for sample-accurate FM — bypasses rAF loop for those targets
- **Sample & Hold**: Stepped random value generator at configurable rate (0.5–50Hz), updated in rAF mod loop using `ctx.currentTime`
- **ENV 1**: Separate modulation envelope with its own ADSR knobs + curve shape (linear/exponential/logarithmic), tracked in rAF loop
- **Mod Matrix**: Source × target grid (lfo1, lfo2, sampleHold, env1), targets across filter/osc/mixer/distortion/delay/reverb modules
- **Application**: `requestAnimationFrame` loop applies modulation offsets to Audio API parameters in real-time (except LFO2→osc freq/detune which use direct AudioParam connections)
- **Frequency modulation**: Uses ratio-based approach relative to currently playing note (not patch default)
- **Flip Animation**: CSS 3D `rotateY(180deg)` with `preserve-3d` — BACK button flips synth to reveal ModMatrix

### Patch Data Model
```typescript
Patch {
  osc1, osc2: OscParams (type, frequency, detune, octave)
  mixer: MixerParams (osc1Level, osc2Level, noiseLevel)
  filter: FilterParams (type, cutoff, resonance, envAmount)
  filterEnv, ampEnv: ADSRParams (attack, decay, sustain, release)
  delay: DelayParams (time, feedback, mix)
  distortion: DistortionParams (amount, character, mix)
  bitcrusher: BitcrusherParams (bitDepth, crush, mix)
  master: MasterParams (volume — locked at 0.8 during randomization)
  lfo1: LFOParams (rate, shape)
  lfo2: LFOParams (rate 0.1–200Hz, shape)
  sampleHold: SampleHoldParams (rate 0.5–50Hz)
  pitchEnv: PitchEnvParams (amount: 0–8 multiplier, decay: 0.001–0.5s)
  reverb: ReverbParams (decay, size, mix)
  modEnv: ModEnvParams (attack, decay, sustain, release, shape: linear | exponential | logarithmic)
  modMatrix: ModRouting[] (source: lfo1|lfo2|sampleHold|env1, target, amount)
}
```

### Key Files
- `client/src/store/synthStore.ts` — Zustand store with patch state, randomization engine, mod matrix types
- `client/src/engine/AudioEngine.ts` — Web Audio API graph, note on/off, recording, LFO, mod routing
- `client/src/components/Knob.tsx` — Reusable SVG knob component (drag to rotate)
- `client/src/components/ModMatrix.tsx` — Modulation matrix UI with source × target grid, LFO/ENV controls
- `client/src/pages/Synth.tsx` — Main synthesizer page with flip animation
- `client/src/utils/wavExport.ts` — Client-side AudioBuffer to WAV conversion
- `shared/schema.ts` — Drizzle schema for saved patches
- `server/db.ts` — PostgreSQL/Drizzle database connection
- `server/storage.ts` — Database storage interface (CRUD for patches)
- `server/routes.ts` — API routes for patch save/load/delete

### API Routes
- `GET /api/patches` — List all saved patches
- `GET /api/patches/:id` — Get a single patch
- `POST /api/patches` — Save a new patch (body: `{ name, data }`)
- `DELETE /api/patches/:id` — Delete a patch

### Database Schema
- `patches` table: `id` (UUID), `name` (text), `data` (jsonb), `created_at` (timestamp)

## Design
- Dark cyberpunk theme: bg #0f1115, primary #00f0ff
- Space Mono monospace typography
- Per-module accent colors (orange distortion, green bitcrusher, purple envelope)
- Hardware synth aesthetic with SVG knob controls
- Flip animation reveals mod matrix on back panel

## Effects Details
- **Distortion character**: 0=Saturation (tanh), 0.5=Heavy (fold+power), 1.0=Obliterate (wavefolding + sine)
- **Bitcrusher**: ScriptProcessorNode with `(2048, 2, 2)` — stereo channels; `_bitDepthValue` and `_sampleRateReduction` are instance properties
- **Reverb**: Algorithmic Schroeder-style — 4 comb filters (times: 0.0297, 0.0371, 0.0411, 0.0437s) with LPF + feedback gain; `updateReverbParams(decay, size, mix)` scales times and feedback dynamically
- **Pitch envelope**: Frequency multiplier sweep on noteOn — `amount` × base freq exponentially decays to base freq over `decay` seconds. Creates kick drum thump (high amount, fast decay) and tom pitch drop. Applied to both oscillators via `exponentialRampToValueAtTime`. Disabled when amount=0 (default for melodic patches)
- **Dice modes**: SAFE (conservative, ±15% deviation), MOD (moderate, ±50%), CHAOS (full random with LFO2/reverb sometimes, 2–4 mod routings), PERC (drum sub-types: kick 25%, snare 20%, hihat 15%, clap 10%, tom 15%, abstract 15% — each with tailored pitch env, filter, amp env, and effects), HAVOC (extreme — near self-oscillating resonance, all effects maxed, LFO2 at 20–200Hz FM, S&H modulation, 3–7 aggressive routings, 40% chance of pitch env)
- **Master volume**: Fixed at 0.8 in all randomize modes; octave excluded from randomization

### Sequencer & Loop Recorder
- **Store**: `client/src/store/sequencerStore.ts` — Separate Zustand store from synth (sequencer pattern persists when sound is randomized)
- **Component**: `client/src/components/Sequencer.tsx` — Transport + scale selector + PianoRoll + loop recorder
- **Piano Roll**: `client/src/components/PianoRoll.tsx` — Deluge-inspired pitch×time grid, tap-to-place notes
- **Engine**: Sequencer clock + loop recorder methods in `AudioEngine.ts`
- **Clock**: setTimeout + ctx.currentTime lookahead scheduling (scheduleAheadTime=0.1s, lookahead=25ms)
- **Step data model**: `Step { active, note, velocity, probability, length }` — length controls note duration in steps
- **Note length (Option C)**: Default length selector (1/2/4/8 steps). Tap to place with default length. Tap tail to trim. Tap cell after tail to extend. Head = bright teal, tail = dim teal
- **Tail step detection**: Pitch-aware in both AudioEngine (`isTailOfPriorNote`) and PianoRoll (`findNoteHeadForPitch`). Tail steps don't retrigger in the engine
- **Scale system**: `scaleRoot` (0–11) + `scaleType` (chromatic/major/minor/pentatonic/blues/dorian). `getScaleNotes()` filters MIDI range. Piano roll rows = scale pitches only. Randomize uses current scale
- **Piano roll view**: `pianoRollOctave` controls vertical viewport (2 octaves visible). Pitch labels on left; tap label to audition note. Vertical scroll for more range
- **Step Record mode**: `isStepRecording` flag. When active + sequencer playing, keyboard/MIDI input writes notes into current step. Debounced via `lastRecordedStepRef` (resets on loop wrap)
- **Multi-bar**: 16 steps per bar, resized dynamically when loopBars changes (1=16, 2=32, 4=64 steps). Horizontal scroll for multi-bar. Bar numbers shown above grid
- **Randomize**: Separate dice for PATTERN (all), RHYTHM (on/off+velocity only), NOTES (pitch only) — uses current scale. Independent from main synth RANDOMIZE
- **Panic button**: Stops synth notes, sequencer, and loop playback + resets all sequencer store flags
- **Loop Recorder**: Records sequencer output into AudioBuffer via ScriptProcessorNode tap on masterGain (silenced sink to avoid double-routing). Overdub mixes new recording with previous buffer using sample-accurate addition + peak normalization. Fixed bar count (1/2/4), bar duplication (1→2, 2→4), WAV export via existing `audioBufferToWav`

## Phase Status
- Phase 1 (MVP): Complete — synth engine, modules, keyboard, recording, WAV export, patch save/load
- Phase 2: Complete — MIDI input, dice modes, distortion, bitcrusher, computer keyboard mapping
- Phase 3: Complete — Modulation matrix with LFO/ENV routing, flip animation, envelope shape selector
- Phase 4: Complete — LFO2 (audio-rate FM), Sample & Hold, reverb, HAVOC dice mode, enhanced CHAOS mode
- Phase 5: Complete — Step sequencer (16-step, BPM/swing, pattern/rhythm/notes randomize), destructive loop recorder (overdub, duplicate, WAV export)
- Phase 6: Complete — Deluge-inspired piano roll (tap-to-place grid, note length with trim/extend, scale system, step record mode, pitch audition)
