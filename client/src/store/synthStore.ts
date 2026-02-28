import { create } from 'zustand';

export interface OscParams {
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  frequency: number; // 20 - 20000
  detune: number; // -100 to 100
  octave: number; // -2 to 2
}

export interface MixerParams {
  osc1Level: number; // 0 - 1
  osc2Level: number; // 0 - 1
  noiseLevel: number; // 0 - 1
}

export interface FilterParams {
  type: 'lowpass' | 'highpass' | 'bandpass';
  cutoff: number; // 20 - 20000
  resonance: number; // 0 - 30
  envAmount: number; // -1 to 1
}

export interface ADSRParams {
  attack: number; // 0 - 5
  decay: number; // 0 - 5
  sustain: number; // 0 - 1
  release: number; // 0 - 10
}

export interface DelayParams {
  time: number; // 0 - 2
  feedback: number; // 0 - 0.95
  mix: number; // 0 - 1
}

export interface MasterParams {
  volume: number; // 0 - 1
}

export interface Patch {
  osc1: OscParams;
  osc2: OscParams;
  mixer: MixerParams;
  filter: FilterParams;
  filterEnv: ADSRParams;
  ampEnv: ADSRParams;
  delay: DelayParams;
  master: MasterParams;
}

export const defaultPatch: Patch = {
  osc1: { type: 'sawtooth', frequency: 440, detune: 0, octave: 0 },
  osc2: { type: 'square', frequency: 440, detune: 10, octave: -1 },
  mixer: { osc1Level: 0.8, osc2Level: 0.5, noiseLevel: 0.0 },
  filter: { type: 'lowpass', cutoff: 2000, resonance: 5, envAmount: 0.5 },
  filterEnv: { attack: 0.1, decay: 0.3, sustain: 0.2, release: 1.0 },
  ampEnv: { attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.5 },
  delay: { time: 0.3, feedback: 0.4, mix: 0.2 },
  master: { volume: 0.8 }
};

interface SynthStore {
  patch: Patch;
  setPatch: (patch: Patch) => void;
  setParam: <M extends keyof Patch, P extends keyof Patch[M]>(module: M, param: P, value: Patch[M][P]) => void;
  randomizeAll: () => void;
  randomizeModule: (module: keyof Patch) => void;
}

export const generateRandomPatch = (): Patch => {
  // Weighted randomization strategy
  const types = ['sine', 'square', 'sawtooth', 'triangle'] as const;
  const filterTypes = ['lowpass', 'highpass', 'bandpass'] as const;
  
  const randType = () => types[Math.floor(Math.random() * types.length)];
  
  // Frequency bias toward musical notes (simplified here with log scale)
  const isPercussive = Math.random() < 0.6;
  const isPad = !isPercussive && Math.random() < 0.6;
  
  return {
    osc1: {
      type: randType(),
      frequency: 50 * Math.pow(2, Math.random() * 6), // 50 to ~3200 Hz
      detune: (Math.random() - 0.5) * 40,
      octave: Math.floor(Math.random() * 5) - 2, // -2 to +2
    },
    osc2: {
      type: randType(),
      frequency: 50 * Math.pow(2, Math.random() * 6),
      detune: (Math.random() - 0.5) * 40,
      octave: Math.floor(Math.random() * 5) - 2,
    },
    mixer: {
      osc1Level: Math.random(),
      osc2Level: Math.random(),
      noiseLevel: Math.random() * 0.5,
    },
    filter: {
      type: filterTypes[Math.floor(Math.random() * filterTypes.length)],
      cutoff: 100 * Math.pow(2, Math.random() * 7),
      resonance: Math.random() * 20,
      envAmount: (Math.random() - 0.5) * 2,
    },
    filterEnv: {
      attack: isPercussive ? Math.random() * 0.1 : (isPad ? 1 + Math.random() * 3 : Math.random() * 2),
      decay: Math.random() * 2,
      sustain: isPercussive ? 0 : Math.random(),
      release: Math.random() * 3,
    },
    ampEnv: {
      attack: isPercussive ? Math.random() * 0.05 : (isPad ? 1 + Math.random() * 3 : Math.random() * 2),
      decay: Math.random() * 2,
      sustain: isPercussive ? 0 : Math.random(),
      release: Math.random() * 3,
    },
    delay: {
      time: Math.random() * 1.5,
      feedback: Math.random() * 0.8,
      mix: Math.random() > 0.5 ? Math.random() * 0.6 : 0, // 50% probability to use delay
    },
    master: { volume: 0.8 }
  };
};

export const useSynthStore = create<SynthStore>((set) => ({
  patch: defaultPatch,
  setPatch: (patch) => set({ patch }),
  setParam: (module, param, value) => set((state) => ({
    patch: {
      ...state.patch,
      [module]: {
        ...state.patch[module],
        [param]: value
      }
    }
  })),
  randomizeAll: () => set({ patch: generateRandomPatch() }),
  randomizeModule: (module) => set((state) => ({
    patch: { ...state.patch, [module]: generateRandomPatch()[module] }
  }))
}));