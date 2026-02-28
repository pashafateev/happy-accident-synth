# SemiMod — Semi-Modular Random Sound Generator

## Overview
A web-based synthesizer that generates creative sounds with randomized parameters. Built with a semi-modular architecture inspired by hardware synths like the Moog Grandmother.

## Tech Stack
- **Frontend**: React + Tailwind CSS + Zustand (state management)
- **Backend**: Express.js
- **Database**: PostgreSQL via Drizzle ORM (Neon driver)
- **Audio**: Web Audio API (native browser)
- **Recording**: MediaRecorder API with client-side WAV export
- **Build**: Vite

## Architecture

### Signal Chain
```
[OSC 1] ──┐
           ├──► [MIXER] ──► [FILTER] ──► [AMP ENV] ──► [DELAY] ──► [MASTER OUT]
[OSC 2] ──┘                                                            │
[NOISE] ──┘                                                       [RECORDER]
```

### Key Files
- `client/src/store/synthStore.ts` — Zustand store with patch state, randomization engine
- `client/src/engine/AudioEngine.ts` — Web Audio API graph, note on/off, recording
- `client/src/components/Knob.tsx` — Reusable SVG knob component (drag to rotate)
- `client/src/pages/Synth.tsx` — Main synthesizer page
- `client/src/utils/wavExport.ts` — Client-side AudioBuffer to WAV conversion
- `shared/schema.ts` — Drizzle schema for saved patches
- `server/db.ts` — Neon/Drizzle database connection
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
- Dark theme with neon cyan (#00f0ff) accent
- Space Mono monospace typography
- Hardware synth aesthetic with SVG knob controls

## Phase Status
- Phase 1 (MVP): Complete — synth engine, modules, keyboard, recording, WAV export, patch save/load
- Phase 2: Complete — MIDI input, dice modes (conservative/moderate/chaotic), distortion, bitcrusher, computer keyboard mapping (A-K)
- Phase 3: Pending — AI-suggested patches
