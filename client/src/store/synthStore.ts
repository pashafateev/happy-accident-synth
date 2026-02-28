import { create } from 'zustand';

export interface OscParams {
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  frequency: number;
  detune: number;
  octave: number;
}

export interface MixerParams {
  osc1Level: number;
  osc2Level: number;
  noiseLevel: number;
}

export interface FilterParams {
  type: 'lowpass' | 'highpass' | 'bandpass';
  cutoff: number;
  resonance: number;
  envAmount: number;
}

export interface ADSRParams {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export interface DelayParams {
  time: number;
  feedback: number;
  mix: number;
}

export interface DistortionParams {
  amount: number;
  character: number;
  mix: number;
}

export interface BitcrusherParams {
  bitDepth: number;
  crush: number;
  mix: number;
}

export interface MasterParams {
  volume: number;
}

export interface Patch {
  osc1: OscParams;
  osc2: OscParams;
  mixer: MixerParams;
  filter: FilterParams;
  filterEnv: ADSRParams;
  ampEnv: ADSRParams;
  delay: DelayParams;
  distortion: DistortionParams;
  bitcrusher: BitcrusherParams;
  master: MasterParams;
}

export type DiceMode = 'conservative' | 'moderate' | 'chaotic';

export const defaultPatch: Patch = {
  osc1: { type: 'sawtooth', frequency: 440, detune: 0, octave: 0 },
  osc2: { type: 'square', frequency: 440, detune: 10, octave: -1 },
  mixer: { osc1Level: 0.8, osc2Level: 0.5, noiseLevel: 0.0 },
  filter: { type: 'lowpass', cutoff: 2000, resonance: 5, envAmount: 0.5 },
  filterEnv: { attack: 0.1, decay: 0.3, sustain: 0.2, release: 1.0 },
  ampEnv: { attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.5 },
  delay: { time: 0.3, feedback: 0.4, mix: 0.2 },
  distortion: { amount: 0, character: 0, mix: 0 },
  bitcrusher: { bitDepth: 16, crush: 1, mix: 0 },
  master: { volume: 0.8 }
};

const paramRanges: Record<string, Record<string, [number, number]>> = {
  osc1: { frequency: [20, 2000], detune: [-50, 50], octave: [-2, 2] },
  osc2: { frequency: [20, 2000], detune: [-50, 50], octave: [-2, 2] },
  mixer: { osc1Level: [0, 1], osc2Level: [0, 1], noiseLevel: [0, 1] },
  filter: { cutoff: [20, 10000], resonance: [0, 20], envAmount: [-1, 1] },
  filterEnv: { attack: [0, 2], decay: [0, 2], sustain: [0, 1], release: [0, 3] },
  ampEnv: { attack: [0, 2], decay: [0, 2], sustain: [0, 1], release: [0.01, 5] },
  delay: { time: [0, 1.5], feedback: [0, 0.9], mix: [0, 1] },
  distortion: { amount: [0, 100], character: [0, 1], mix: [0, 1] },
  bitcrusher: { bitDepth: [1, 16], crush: [1, 40], mix: [0, 1] },
  master: { volume: [0, 1] },
};

function deviate(current: number, min: number, max: number, intensity: number): number {
  const range = max - min;
  const deviation = (Math.random() - 0.5) * 2 * intensity * range;
  return Math.max(min, Math.min(max, current + deviation));
}

const oscTypes = ['sine', 'square', 'sawtooth', 'triangle'] as const;
const filterTypes = ['lowpass', 'highpass', 'bandpass'] as const;

function randomizeStringParam(current: string, options: readonly string[], intensity: number): string {
  if (Math.random() < intensity * 0.6) {
    return options[Math.floor(Math.random() * options.length)];
  }
  return current;
}

function deviateModule(currentModule: Record<string, any>, moduleName: string, intensity: number): Record<string, any> {
  const ranges = paramRanges[moduleName];
  if (!ranges) return currentModule;
  const result = { ...currentModule };
  for (const [param, [min, max]] of Object.entries(ranges)) {
    if (typeof result[param] === 'number') {
      result[param] = deviate(result[param], min, max, intensity);
      if (moduleName.startsWith('osc') && param === 'octave') {
        result[param] = Math.round(result[param]);
      }
      if (param === 'bitDepth' || param === 'crush') {
        result[param] = Math.round(result[param]);
      }
    }
  }
  if ((moduleName === 'osc1' || moduleName === 'osc2') && result.type) {
    result.type = randomizeStringParam(result.type, oscTypes, intensity);
  }
  if (moduleName === 'filter' && result.type) {
    result.type = randomizeStringParam(result.type, filterTypes, intensity);
  }
  return result;
}

export const generateRandomPatch = (mode: DiceMode = 'chaotic', currentPatch?: Patch): Patch => {
  if (mode !== 'chaotic' && currentPatch) {
    const intensity = mode === 'conservative' ? 0.15 : 0.5;
    return {
      osc1: { ...currentPatch.osc1, ...deviateModule(currentPatch.osc1, 'osc1', intensity) },
      osc2: { ...currentPatch.osc2, ...deviateModule(currentPatch.osc2, 'osc2', intensity) },
      mixer: { ...currentPatch.mixer, ...deviateModule(currentPatch.mixer, 'mixer', intensity) },
      filter: { ...currentPatch.filter, ...deviateModule(currentPatch.filter, 'filter', intensity) },
      filterEnv: { ...currentPatch.filterEnv, ...deviateModule(currentPatch.filterEnv, 'filterEnv', intensity) },
      ampEnv: { ...currentPatch.ampEnv, ...deviateModule(currentPatch.ampEnv, 'ampEnv', intensity) },
      delay: { ...currentPatch.delay, ...deviateModule(currentPatch.delay, 'delay', intensity) },
      distortion: { ...currentPatch.distortion, ...deviateModule(currentPatch.distortion, 'distortion', intensity) },
      bitcrusher: { ...currentPatch.bitcrusher, ...deviateModule(currentPatch.bitcrusher, 'bitcrusher', intensity) },
      master: currentPatch.master,
    } as Patch;
  }

  const randType = () => oscTypes[Math.floor(Math.random() * oscTypes.length)];
  const isPercussive = Math.random() < 0.6;
  const isPad = !isPercussive && Math.random() < 0.6;
  
  return {
    osc1: {
      type: randType(),
      frequency: 50 * Math.pow(2, Math.random() * 6),
      detune: (Math.random() - 0.5) * 40,
      octave: Math.floor(Math.random() * 5) - 2,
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
      mix: Math.random() > 0.5 ? Math.random() * 0.6 : 0,
    },
    distortion: {
      amount: Math.random() > 0.6 ? Math.random() * 100 : 0,
      character: Math.random(),
      mix: Math.random() > 0.6 ? Math.random() * 0.8 : 0,
    },
    bitcrusher: {
      bitDepth: Math.random() > 0.7 ? Math.floor(Math.random() * 12) + 1 : 16,
      crush: Math.random() > 0.7 ? Math.floor(Math.random() * 30) + 1 : 1,
      mix: Math.random() > 0.7 ? Math.random() * 0.8 : 0,
    },
    master: { volume: 0.8 }
  };
};

interface SynthStore {
  patch: Patch;
  diceMode: DiceMode;
  setPatch: (patch: Patch) => void;
  setParam: <M extends keyof Patch, P extends keyof Patch[M]>(module: M, param: P, value: Patch[M][P]) => void;
  setDiceMode: (mode: DiceMode) => void;
  randomizeAll: () => void;
  randomizeModule: (module: keyof Patch) => void;
}

export const useSynthStore = create<SynthStore>((set, get) => ({
  patch: defaultPatch,
  diceMode: 'chaotic',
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
  setDiceMode: (mode) => set({ diceMode: mode }),
  randomizeAll: () => {
    const { diceMode, patch } = get();
    set({ patch: generateRandomPatch(diceMode, patch) });
  },
  randomizeModule: (module) => {
    const { diceMode, patch } = get();
    const newPatch = generateRandomPatch(diceMode, patch);
    set({ patch: { ...patch, [module]: newPatch[module] } });
  },
}));