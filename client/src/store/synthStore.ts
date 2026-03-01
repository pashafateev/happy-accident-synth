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

export interface ReverbParams {
  decay: number;
  size: number;
  mix: number;
}

export interface PitchEnvParams {
  amount: number;
  decay: number;
}

export interface MasterParams {
  volume: number;
}

export type LFOShape = 'sine' | 'square' | 'triangle' | 'sawtooth';
export type EnvShape = 'linear' | 'exponential' | 'logarithmic';

export interface LFOParams {
  rate: number;
  shape: LFOShape;
}

export interface SampleHoldParams {
  rate: number;
}

export interface ModEnvParams {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  shape: EnvShape;
}

export type ModSource = 'lfo1' | 'lfo2' | 'env1' | 'sampleHold';

export interface ModRouting {
  source: ModSource;
  target: string;
  amount: number;
}

export const MOD_TARGETS: { id: string; label: string; group: string }[] = [
  { id: 'filter.cutoff', label: 'Cutoff', group: 'Filter' },
  { id: 'filter.resonance', label: 'Reso', group: 'Filter' },
  { id: 'osc1.frequency', label: 'Freq', group: 'OSC 1' },
  { id: 'osc1.detune', label: 'Detune', group: 'OSC 1' },
  { id: 'osc2.frequency', label: 'Freq', group: 'OSC 2' },
  { id: 'osc2.detune', label: 'Detune', group: 'OSC 2' },
  { id: 'mixer.osc1Level', label: 'OSC1', group: 'Mixer' },
  { id: 'mixer.osc2Level', label: 'OSC2', group: 'Mixer' },
  { id: 'mixer.noiseLevel', label: 'Noise', group: 'Mixer' },
  { id: 'distortion.amount', label: 'Drive', group: 'Dist' },
  { id: 'distortion.character', label: 'Char', group: 'Dist' },
  { id: 'delay.time', label: 'Time', group: 'Delay' },
  { id: 'delay.feedback', label: 'FB', group: 'Delay' },
  { id: 'delay.mix', label: 'Mix', group: 'Delay' },
  { id: 'reverb.decay', label: 'Decay', group: 'Reverb' },
  { id: 'reverb.size', label: 'Size', group: 'Reverb' },
  { id: 'reverb.mix', label: 'Mix', group: 'Reverb' },
];

export const MOD_SOURCES: { id: ModSource; label: string }[] = [
  { id: 'lfo1', label: 'LFO 1' },
  { id: 'lfo2', label: 'LFO 2' },
  { id: 'env1', label: 'ENV 1' },
  { id: 'sampleHold', label: 'S&H' },
];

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
  reverb: ReverbParams;
  master: MasterParams;
  lfo1: LFOParams;
  lfo2: LFOParams;
  sampleHold: SampleHoldParams;
  pitchEnv: PitchEnvParams;
  modEnv: ModEnvParams;
  modMatrix: ModRouting[];
}

export type DiceMode = 'conservative' | 'moderate' | 'chaotic' | 'percussive' | 'havoc';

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
  reverb: { decay: 1.5, size: 0.5, mix: 0 },
  master: { volume: 0.8 },
  lfo1: { rate: 2, shape: 'sine' },
  lfo2: { rate: 5, shape: 'sine' },
  sampleHold: { rate: 4 },
  pitchEnv: { amount: 0, decay: 0.05 },
  modEnv: { attack: 0.01, decay: 0.4, sustain: 0.3, release: 0.8, shape: 'exponential' },
  modMatrix: [],
};

const paramRanges: Record<string, Record<string, [number, number]>> = {
  osc1: { frequency: [20, 2000], detune: [-50, 50] },
  osc2: { frequency: [20, 2000], detune: [-50, 50] },
  mixer: { osc1Level: [0, 1], osc2Level: [0, 1], noiseLevel: [0, 1] },
  filter: { cutoff: [20, 10000], resonance: [0, 20], envAmount: [-1, 1] },
  filterEnv: { attack: [0, 2], decay: [0, 2], sustain: [0, 1], release: [0, 3] },
  ampEnv: { attack: [0, 2], decay: [0, 2], sustain: [0, 1], release: [0.01, 5] },
  delay: { time: [0, 1.5], feedback: [0, 0.9], mix: [0, 1] },
  distortion: { amount: [0, 100], character: [0, 1], mix: [0, 1] },
  bitcrusher: { bitDepth: [1, 16], crush: [1, 40], mix: [0, 1] },
  reverb: { decay: [0.1, 10], size: [0, 1], mix: [0, 1] },
  master: { volume: [0, 1] },
  lfo1: { rate: [0.1, 20] },
  lfo2: { rate: [0.1, 200] },
  sampleHold: { rate: [0.5, 50] },
  pitchEnv: { amount: [0, 8], decay: [0.001, 0.5] },
  modEnv: { attack: [0, 2], decay: [0, 2], sustain: [0, 1], release: [0, 3] },
};

export { paramRanges };

function deviate(current: number, min: number, max: number, intensity: number): number {
  const range = max - min;
  const deviation = (Math.random() - 0.5) * 2 * intensity * range;
  return Math.max(min, Math.min(max, current + deviation));
}

const oscTypes = ['sine', 'square', 'sawtooth', 'triangle'] as const;
const filterTypes = ['lowpass', 'highpass', 'bandpass'] as const;
const lfoShapes: LFOShape[] = ['sine', 'square', 'triangle', 'sawtooth'];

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
  if (moduleName === 'lfo1' && result.shape) {
    result.shape = randomizeStringParam(result.shape, lfoShapes, intensity);
  }
  if (moduleName === 'lfo2' && result.shape) {
    result.shape = randomizeStringParam(result.shape, lfoShapes, intensity);
  }
  return result;
}

function generateRandomModMatrix(intensity: number, current?: ModRouting[]): ModRouting[] {
  if (intensity < 1 && current) {
    return current.map(r => ({
      ...r,
      amount: Math.max(-1, Math.min(1, r.amount + (Math.random() - 0.5) * 2 * intensity * 0.5)),
    })).filter(r => Math.abs(r.amount) > 0.02 || Math.random() > 0.3);
  }

  const routings: ModRouting[] = [];
  const numRoutings = Math.floor(Math.random() * 5) + 1;
  const sources: ModSource[] = ['lfo1', 'lfo2', 'env1', 'sampleHold'];
  for (let i = 0; i < numRoutings; i++) {
    const source = sources[Math.floor(Math.random() * sources.length)];
    const target = MOD_TARGETS[Math.floor(Math.random() * MOD_TARGETS.length)];
    if (!routings.find(r => r.source === source && r.target === target.id)) {
      routings.push({
        source,
        target: target.id,
        amount: (Math.random() - 0.5) * 2 * 0.8,
      });
    }
  }
  return routings;
}

function ensureReverbAndNewFields(patch: Partial<Patch>): Patch {
  return {
    osc1: { ...defaultPatch.osc1, ...patch.osc1 },
    osc2: { ...defaultPatch.osc2, ...patch.osc2 },
    mixer: { ...defaultPatch.mixer, ...patch.mixer },
    filter: { ...defaultPatch.filter, ...patch.filter },
    filterEnv: { ...defaultPatch.filterEnv, ...patch.filterEnv },
    ampEnv: { ...defaultPatch.ampEnv, ...patch.ampEnv },
    delay: { ...defaultPatch.delay, ...patch.delay },
    distortion: { ...defaultPatch.distortion, ...patch.distortion },
    bitcrusher: { ...defaultPatch.bitcrusher, ...patch.bitcrusher },
    reverb: { ...defaultPatch.reverb, ...patch.reverb },
    master: { ...defaultPatch.master, ...patch.master },
    lfo1: { ...defaultPatch.lfo1, ...patch.lfo1 },
    lfo2: { ...defaultPatch.lfo2, ...patch.lfo2 },
    sampleHold: { ...defaultPatch.sampleHold, ...patch.sampleHold },
    pitchEnv: { ...defaultPatch.pitchEnv, ...patch.pitchEnv },
    modEnv: { ...defaultPatch.modEnv, ...patch.modEnv },
    modMatrix: patch.modMatrix ?? defaultPatch.modMatrix,
  };
}

export const generateRandomPatch = (mode: DiceMode = 'chaotic', currentPatch?: Patch): Patch => {
  if (mode === 'percussive') {
    return generatePercussivePatch(currentPatch);
  }
  if (mode === 'havoc') {
    return generateHavocPatch(currentPatch);
  }

  if (mode !== 'chaotic' && currentPatch) {
    const intensity = mode === 'conservative' ? 0.15 : 0.5;
    return ensureReverbAndNewFields({
      osc1: { ...currentPatch.osc1, ...deviateModule(currentPatch.osc1, 'osc1', intensity) },
      osc2: { ...currentPatch.osc2, ...deviateModule(currentPatch.osc2, 'osc2', intensity) },
      mixer: { ...currentPatch.mixer, ...deviateModule(currentPatch.mixer, 'mixer', intensity) },
      filter: { ...currentPatch.filter, ...deviateModule(currentPatch.filter, 'filter', intensity) },
      filterEnv: { ...currentPatch.filterEnv, ...deviateModule(currentPatch.filterEnv, 'filterEnv', intensity) },
      ampEnv: { ...currentPatch.ampEnv, ...deviateModule(currentPatch.ampEnv, 'ampEnv', intensity) },
      delay: { ...currentPatch.delay, ...deviateModule(currentPatch.delay, 'delay', intensity) },
      distortion: { ...currentPatch.distortion, ...deviateModule(currentPatch.distortion, 'distortion', intensity) },
      bitcrusher: { ...currentPatch.bitcrusher, ...deviateModule(currentPatch.bitcrusher, 'bitcrusher', intensity) },
      reverb: { ...(currentPatch.reverb || defaultPatch.reverb), ...deviateModule(currentPatch.reverb || defaultPatch.reverb, 'reverb', intensity) },
      master: currentPatch.master,
      lfo1: { ...currentPatch.lfo1, ...deviateModule(currentPatch.lfo1, 'lfo1', intensity) } as LFOParams,
      lfo2: { ...(currentPatch.lfo2 || defaultPatch.lfo2), ...deviateModule(currentPatch.lfo2 || defaultPatch.lfo2, 'lfo2', intensity) } as LFOParams,
      sampleHold: { ...(currentPatch.sampleHold || defaultPatch.sampleHold), ...deviateModule(currentPatch.sampleHold || defaultPatch.sampleHold, 'sampleHold', intensity) } as SampleHoldParams,
      pitchEnv: { ...(currentPatch.pitchEnv || defaultPatch.pitchEnv), ...deviateModule(currentPatch.pitchEnv || defaultPatch.pitchEnv, 'pitchEnv', intensity) } as PitchEnvParams,
      modEnv: {
        ...currentPatch.modEnv || defaultPatch.modEnv,
        ...deviateModule(currentPatch.modEnv || defaultPatch.modEnv, 'modEnv', intensity),
        shape: (currentPatch.modEnv?.shape || 'exponential'),
      } as ModEnvParams,
      modMatrix: generateRandomModMatrix(intensity, currentPatch.modMatrix),
    } as Patch);
  }

  const randType = () => oscTypes[Math.floor(Math.random() * oscTypes.length)];
  const isPercussive = Math.random() < 0.6;
  const isPad = !isPercussive && Math.random() < 0.6;
  
  return {
    osc1: {
      type: randType(),
      frequency: 50 * Math.pow(2, Math.random() * 6),
      detune: (Math.random() - 0.5) * 40,
      octave: currentPatch?.osc1.octave ?? 0,
    },
    osc2: {
      type: randType(),
      frequency: 50 * Math.pow(2, Math.random() * 6),
      detune: (Math.random() - 0.5) * 40,
      octave: currentPatch?.osc2.octave ?? 0,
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
      mix: Math.random() > 0.4 ? Math.random() * 0.6 : 0,
    },
    distortion: {
      amount: Math.random() > 0.4 ? Math.random() * 100 : 0,
      character: Math.random(),
      mix: Math.random() > 0.4 ? Math.random() * 0.8 : 0,
    },
    bitcrusher: {
      bitDepth: Math.random() > 0.5 ? Math.floor(Math.random() * 12) + 1 : 16,
      crush: Math.random() > 0.5 ? Math.floor(Math.random() * 30) + 1 : 1,
      mix: Math.random() > 0.5 ? Math.random() * 0.8 : 0,
    },
    reverb: {
      decay: 0.5 + Math.random() * 5,
      size: Math.random(),
      mix: Math.random() > 0.4 ? Math.random() * 0.6 : 0,
    },
    master: { volume: 0.8 },
    lfo1: {
      rate: 0.1 + Math.random() * 15,
      shape: lfoShapes[Math.floor(Math.random() * lfoShapes.length)],
    },
    lfo2: {
      rate: Math.random() < 0.3 ? 20 + Math.random() * 80 : 0.5 + Math.random() * 15,
      shape: lfoShapes[Math.floor(Math.random() * lfoShapes.length)],
    },
    sampleHold: {
      rate: 1 + Math.random() * 20,
    },
    pitchEnv: { amount: 0, decay: 0.05 },
    modEnv: {
      attack: isPercussive ? Math.random() * 0.05 : Math.random() * 1.5,
      decay: Math.random() * 2,
      sustain: isPercussive ? 0 : Math.random(),
      release: Math.random() * 2.5,
      shape: (['linear', 'exponential', 'logarithmic'] as EnvShape[])[Math.floor(Math.random() * 3)],
    },
    modMatrix: generateRandomModMatrix(1),
  };
};

type DrumType = 'kick' | 'snare' | 'hihat' | 'clap' | 'tom' | 'abstract';

function pickDrumType(): DrumType {
  const r = Math.random();
  if (r < 0.25) return 'kick';
  if (r < 0.45) return 'snare';
  if (r < 0.60) return 'hihat';
  if (r < 0.70) return 'clap';
  if (r < 0.85) return 'tom';
  return 'abstract';
}

function generatePercussivePatch(currentPatch?: Patch): Patch {
  const envShapes: EnvShape[] = ['linear', 'exponential', 'logarithmic'];
  const drumType = pickDrumType();

  const basePatch: Patch = {
    ...defaultPatch,
    master: { volume: 0.8 },
    lfo1: { rate: 2 + Math.random() * 18, shape: lfoShapes[Math.floor(Math.random() * lfoShapes.length)] },
    lfo2: { rate: 1 + Math.random() * 30, shape: lfoShapes[Math.floor(Math.random() * lfoShapes.length)] },
    sampleHold: { rate: 2 + Math.random() * 15 },
    modEnv: {
      attack: Math.random() * 0.01,
      decay: 0.05 + Math.random() * 0.25,
      sustain: 0,
      release: 0.05 + Math.random() * 0.25,
      shape: envShapes[Math.floor(Math.random() * envShapes.length)],
    },
    modMatrix: generateRandomModMatrix(0.3),
  };

  switch (drumType) {
    case 'kick': {
      const baseFreq = 40 + Math.random() * 40;
      return {
        ...basePatch,
        osc1: { type: Math.random() < 0.8 ? 'sine' : 'triangle', frequency: baseFreq, detune: 0, octave: currentPatch?.osc1.octave ?? 0 },
        osc2: { type: 'sine', frequency: baseFreq * (0.9 + Math.random() * 0.2), detune: 0, octave: currentPatch?.osc2.octave ?? 0 },
        mixer: { osc1Level: 0.8 + Math.random() * 0.2, osc2Level: Math.random() * 0.3, noiseLevel: Math.random() * 0.15 },
        filter: { type: 'lowpass', cutoff: 200 + Math.random() * 600, resonance: Math.random() * 5, envAmount: 0.3 + Math.random() * 0.5 },
        filterEnv: { attack: 0, decay: 0.05 + Math.random() * 0.15, sustain: 0, release: 0.05 + Math.random() * 0.1 },
        ampEnv: { attack: 0, decay: 0.1 + Math.random() * 0.2, sustain: 0, release: 0.02 + Math.random() * 0.08 },
        pitchEnv: { amount: 3 + Math.random() * 5, decay: 0.02 + Math.random() * 0.04 },
        distortion: { amount: Math.random() < 0.5 ? 10 + Math.random() * 40 : 0, character: Math.random() * 0.4, mix: Math.random() < 0.5 ? 0.2 + Math.random() * 0.4 : 0 },
        bitcrusher: { bitDepth: 16, crush: 1, mix: 0 },
        delay: { time: 0, feedback: 0, mix: 0 },
        reverb: { decay: 0.3 + Math.random() * 0.5, size: Math.random() * 0.2, mix: Math.random() < 0.3 ? Math.random() * 0.15 : 0 },
      };
    }

    case 'snare': {
      const bodyFreq = 100 + Math.random() * 150;
      const bodyType = Math.random() < 0.6 ? 'triangle' as const : 'square' as const;
      return {
        ...basePatch,
        osc1: { type: bodyType, frequency: bodyFreq, detune: 0, octave: currentPatch?.osc1.octave ?? 0 },
        osc2: { type: 'triangle', frequency: bodyFreq * (1.5 + Math.random()), detune: (Math.random() - 0.5) * 20, octave: currentPatch?.osc2.octave ?? 0 },
        mixer: { osc1Level: 0.4 + Math.random() * 0.3, osc2Level: 0.1 + Math.random() * 0.2, noiseLevel: 0.5 + Math.random() * 0.5 },
        filter: { type: Math.random() < 0.5 ? 'bandpass' : 'highpass', cutoff: 1000 + Math.random() * 4000, resonance: Math.random() * 8, envAmount: 0.2 + Math.random() * 0.5 },
        filterEnv: { attack: 0, decay: 0.05 + Math.random() * 0.1, sustain: 0, release: 0.03 + Math.random() * 0.1 },
        ampEnv: { attack: 0, decay: 0.05 + Math.random() * 0.15, sustain: 0, release: 0.02 + Math.random() * 0.08 },
        pitchEnv: { amount: 1 + Math.random() * 2, decay: 0.01 + Math.random() * 0.03 },
        distortion: { amount: Math.random() < 0.4 ? 10 + Math.random() * 30 : 0, character: 0.3 + Math.random() * 0.4, mix: Math.random() < 0.4 ? 0.2 + Math.random() * 0.3 : 0 },
        bitcrusher: { bitDepth: Math.random() < 0.2 ? 8 + Math.floor(Math.random() * 4) : 16, crush: 1, mix: Math.random() < 0.2 ? 0.3 : 0 },
        delay: { time: 0, feedback: 0, mix: 0 },
        reverb: { decay: 0.3 + Math.random() * 0.7, size: 0.1 + Math.random() * 0.3, mix: Math.random() < 0.5 ? 0.1 + Math.random() * 0.2 : 0 },
      };
    }

    case 'hihat': {
      return {
        ...basePatch,
        osc1: { type: 'square', frequency: 200 + Math.random() * 400, detune: (Math.random() - 0.5) * 50, octave: currentPatch?.osc1.octave ?? 0 },
        osc2: { type: 'square', frequency: 300 + Math.random() * 500, detune: (Math.random() - 0.5) * 60, octave: currentPatch?.osc2.octave ?? 0 },
        mixer: { osc1Level: Math.random() * 0.15, osc2Level: Math.random() * 0.15, noiseLevel: 0.7 + Math.random() * 0.3 },
        filter: { type: 'highpass', cutoff: 4000 + Math.random() * 6000, resonance: Math.random() * 6, envAmount: Math.random() * 0.3 },
        filterEnv: { attack: 0, decay: 0.02 + Math.random() * 0.06, sustain: 0, release: 0.01 + Math.random() * 0.03 },
        ampEnv: { attack: 0, decay: 0.02 + Math.random() * 0.08, sustain: 0, release: 0.01 + Math.random() * 0.04 },
        pitchEnv: { amount: 0, decay: 0.01 },
        distortion: { amount: 0, character: 0, mix: 0 },
        bitcrusher: { bitDepth: Math.random() < 0.3 ? 6 + Math.floor(Math.random() * 6) : 16, crush: Math.random() < 0.3 ? 2 + Math.floor(Math.random() * 4) : 1, mix: Math.random() < 0.3 ? 0.3 + Math.random() * 0.4 : 0 },
        delay: { time: 0, feedback: 0, mix: 0 },
        reverb: { decay: 0.2 + Math.random() * 0.4, size: Math.random() * 0.2, mix: Math.random() < 0.3 ? Math.random() * 0.15 : 0 },
      };
    }

    case 'clap': {
      return {
        ...basePatch,
        osc1: { type: 'triangle', frequency: 100 + Math.random() * 200, detune: 0, octave: currentPatch?.osc1.octave ?? 0 },
        osc2: { type: 'square', frequency: 150 + Math.random() * 200, detune: (Math.random() - 0.5) * 30, octave: currentPatch?.osc2.octave ?? 0 },
        mixer: { osc1Level: Math.random() * 0.2, osc2Level: Math.random() * 0.15, noiseLevel: 0.6 + Math.random() * 0.4 },
        filter: { type: 'bandpass', cutoff: 1000 + Math.random() * 3000, resonance: 2 + Math.random() * 6, envAmount: 0.3 + Math.random() * 0.4 },
        filterEnv: { attack: 0, decay: 0.03 + Math.random() * 0.07, sustain: 0, release: 0.02 + Math.random() * 0.05 },
        ampEnv: { attack: 0.003 + Math.random() * 0.005, decay: 0.05 + Math.random() * 0.1, sustain: 0, release: 0.03 + Math.random() * 0.07 },
        pitchEnv: { amount: 0, decay: 0.01 },
        distortion: { amount: 0, character: 0, mix: 0 },
        bitcrusher: { bitDepth: 16, crush: 1, mix: 0 },
        delay: { time: 0, feedback: 0, mix: 0 },
        reverb: { decay: 0.5 + Math.random() * 1, size: 0.2 + Math.random() * 0.3, mix: 0.15 + Math.random() * 0.25 },
      };
    }

    case 'tom': {
      const tomFreq = 80 + Math.random() * 220;
      return {
        ...basePatch,
        osc1: { type: Math.random() < 0.7 ? 'sine' : 'triangle', frequency: tomFreq, detune: 0, octave: currentPatch?.osc1.octave ?? 0 },
        osc2: { type: 'sine', frequency: tomFreq * (1 + Math.random() * 0.1), detune: (Math.random() - 0.5) * 10, octave: currentPatch?.osc2.octave ?? 0 },
        mixer: { osc1Level: 0.7 + Math.random() * 0.3, osc2Level: 0.2 + Math.random() * 0.3, noiseLevel: Math.random() * 0.2 },
        filter: { type: 'lowpass', cutoff: 400 + Math.random() * 1200, resonance: Math.random() * 6, envAmount: 0.2 + Math.random() * 0.4 },
        filterEnv: { attack: 0, decay: 0.08 + Math.random() * 0.15, sustain: 0, release: 0.05 + Math.random() * 0.1 },
        ampEnv: { attack: 0, decay: 0.1 + Math.random() * 0.2, sustain: 0, release: 0.03 + Math.random() * 0.1 },
        pitchEnv: { amount: 2 + Math.random() * 3, decay: 0.05 + Math.random() * 0.1 },
        distortion: { amount: Math.random() < 0.3 ? 5 + Math.random() * 20 : 0, character: Math.random() * 0.3, mix: Math.random() < 0.3 ? 0.2 + Math.random() * 0.3 : 0 },
        bitcrusher: { bitDepth: 16, crush: 1, mix: 0 },
        delay: { time: 0, feedback: 0, mix: 0 },
        reverb: { decay: 0.4 + Math.random() * 0.8, size: 0.1 + Math.random() * 0.3, mix: Math.random() < 0.4 ? 0.1 + Math.random() * 0.2 : 0 },
      };
    }

    case 'abstract':
    default: {
      const randType = () => oscTypes[Math.floor(Math.random() * oscTypes.length)];
      return {
        ...basePatch,
        osc1: { type: randType(), frequency: 30 + Math.random() * 770, detune: (Math.random() - 0.5) * 30, octave: currentPatch?.osc1.octave ?? 0 },
        osc2: { type: randType(), frequency: 30 + Math.random() * 770, detune: (Math.random() - 0.5) * 30, octave: currentPatch?.osc2.octave ?? 0 },
        mixer: { osc1Level: 0.3 + Math.random() * 0.7, osc2Level: Math.random() * 0.8, noiseLevel: Math.random() * 0.7 },
        filter: { type: Math.random() < 0.7 ? 'lowpass' : filterTypes[Math.floor(Math.random() * filterTypes.length)], cutoff: 500 + Math.random() * 7500, resonance: Math.random() * 12, envAmount: Math.random() * 0.8 + 0.1 },
        filterEnv: { attack: Math.random() * 0.02, decay: 0.05 + Math.random() * 0.45, sustain: Math.random() * 0.1, release: 0.05 + Math.random() * 0.35 },
        ampEnv: { attack: Math.random() * 0.01, decay: 0.02 + Math.random() * 0.38, sustain: 0, release: 0.01 + Math.random() * 0.29 },
        pitchEnv: { amount: Math.random() < 0.3 ? Math.random() * 2 : 0, decay: 0.02 + Math.random() * 0.1 },
        distortion: { amount: Math.random() > 0.5 ? Math.random() * 100 : 0, character: Math.random(), mix: Math.random() > 0.5 ? Math.random() * 0.8 : 0 },
        bitcrusher: { bitDepth: Math.random() > 0.6 ? Math.floor(Math.random() * 12) + 1 : 16, crush: Math.random() > 0.6 ? Math.floor(Math.random() * 20) + 1 : 1, mix: Math.random() > 0.6 ? Math.random() * 0.8 : 0 },
        delay: { time: 0.05 + Math.random() * 0.4, feedback: Math.random() * 0.4, mix: Math.random() < 0.6 ? Math.random() * 0.3 : 0 },
        reverb: { decay: 0.3 + Math.random() * 1.5, size: Math.random() * 0.5, mix: Math.random() < 0.4 ? Math.random() * 0.3 : 0 },
      };
    }
  }
}

function generateHavocPatch(currentPatch?: Patch): Patch {
  const aggressiveTypes = ['sawtooth', 'square'] as const;
  const randAggressive = () => aggressiveTypes[Math.floor(Math.random() * aggressiveTypes.length)];
  const envShapes: EnvShape[] = ['linear', 'exponential', 'logarithmic'];
  const isDrone = Math.random() < 0.3;

  const patch: Patch = {
    osc1: {
      type: Math.random() < 0.8 ? randAggressive() : oscTypes[Math.floor(Math.random() * oscTypes.length)],
      frequency: 20 * Math.pow(2, Math.random() * 7),
      detune: (Math.random() - 0.5) * 100,
      octave: currentPatch?.osc1.octave ?? 0,
    },
    osc2: {
      type: Math.random() < 0.8 ? randAggressive() : oscTypes[Math.floor(Math.random() * oscTypes.length)],
      frequency: 20 * Math.pow(2, Math.random() * 7),
      detune: (Math.random() - 0.5) * 100,
      octave: currentPatch?.osc2.octave ?? 0,
    },
    mixer: {
      osc1Level: 0.5 + Math.random() * 0.5,
      osc2Level: 0.3 + Math.random() * 0.7,
      noiseLevel: 0.1 + Math.random() * 0.6,
    },
    filter: {
      type: filterTypes[Math.floor(Math.random() * filterTypes.length)],
      cutoff: 50 * Math.pow(2, Math.random() * 8),
      resonance: 10 + Math.random() * 10,
      envAmount: (Math.random() - 0.5) * 2,
    },
    filterEnv: {
      attack: isDrone ? 0.5 + Math.random() * 3 : Math.random() * 0.1,
      decay: Math.random() * 2,
      sustain: isDrone ? 0.3 + Math.random() * 0.7 : Math.random() * 0.3,
      release: isDrone ? 2 + Math.random() * 3 : Math.random() * 1,
    },
    ampEnv: {
      attack: isDrone ? 0.5 + Math.random() * 4 : Math.random() * 0.05,
      decay: Math.random() * 2,
      sustain: isDrone ? 0.4 + Math.random() * 0.6 : Math.random() * 0.3,
      release: isDrone ? 2 + Math.random() * 3 : Math.random() * 1.5,
    },
    delay: {
      time: Math.random() * 1.5,
      feedback: 0.5 + Math.random() * 0.4,
      mix: 0.3 + Math.random() * 0.5,
    },
    distortion: {
      amount: 60 + Math.random() * 40,
      character: 0.5 + Math.random() * 0.5,
      mix: 0.5 + Math.random() * 0.5,
    },
    bitcrusher: {
      bitDepth: Math.floor(2 + Math.random() * 5),
      crush: Math.floor(1 + Math.random() * 20),
      mix: 0.3 + Math.random() * 0.7,
    },
    reverb: {
      decay: 2 + Math.random() * 8,
      size: 0.4 + Math.random() * 0.6,
      mix: 0.3 + Math.random() * 0.6,
    },
    master: { volume: 0.8 },
    lfo1: {
      rate: 5 + Math.random() * 15,
      shape: lfoShapes[Math.floor(Math.random() * lfoShapes.length)],
    },
    lfo2: {
      rate: 20 + Math.random() * 180,
      shape: lfoShapes[Math.floor(Math.random() * lfoShapes.length)],
    },
    sampleHold: {
      rate: 3 + Math.random() * 30,
    },
    pitchEnv: { amount: Math.random() < 0.4 ? 1 + Math.random() * 7 : 0, decay: 0.01 + Math.random() * 0.15 },
    modEnv: {
      attack: isDrone ? Math.random() * 1 : Math.random() * 0.05,
      decay: Math.random() * 2,
      sustain: isDrone ? 0.3 + Math.random() * 0.5 : Math.random() * 0.2,
      release: Math.random() * 3,
      shape: envShapes[Math.floor(Math.random() * envShapes.length)],
    },
    modMatrix: [],
  };

  const havocRoutings: ModRouting[] = [];
  const fmTarget = Math.random() < 0.5 ? 'osc1.frequency' : 'osc2.frequency';
  havocRoutings.push({ source: 'lfo2', target: fmTarget, amount: 0.3 + Math.random() * 0.7 });
  havocRoutings.push({ source: 'sampleHold', target: 'filter.cutoff', amount: (Math.random() - 0.3) * 1.4 });
  havocRoutings.push({ source: 'lfo1', target: 'filter.cutoff', amount: 0.3 + Math.random() * 0.7 });

  const extraTargets = MOD_TARGETS.filter(t => !havocRoutings.find(r => r.target === t.id));
  const extraCount = Math.floor(Math.random() * 4);
  const allSources: ModSource[] = ['lfo1', 'lfo2', 'env1', 'sampleHold'];
  for (let i = 0; i < extraCount && extraTargets.length > 0; i++) {
    const idx = Math.floor(Math.random() * extraTargets.length);
    const target = extraTargets.splice(idx, 1)[0];
    havocRoutings.push({
      source: allSources[Math.floor(Math.random() * allSources.length)],
      target: target.id,
      amount: (Math.random() - 0.5) * 2 * 0.9,
    });
  }

  patch.modMatrix = havocRoutings;
  return patch;
}

interface SynthStore {
  patch: Patch;
  diceMode: DiceMode;
  setPatch: (patch: Patch) => void;
  setParam: <M extends keyof Patch, P extends keyof Patch[M]>(module: M, param: P, value: Patch[M][P]) => void;
  setDiceMode: (mode: DiceMode) => void;
  randomizeAll: () => void;
  randomizeModule: (module: keyof Patch) => void;
  setModRouting: (source: ModSource, target: string, amount: number) => void;
  removeModRouting: (source: ModSource, target: string) => void;
  randomizeModMatrix: () => void;
}

export const useSynthStore = create<SynthStore>((set, get) => ({
  patch: defaultPatch,
  diceMode: 'chaotic',
  setPatch: (patch) => set({ patch: ensureReverbAndNewFields(patch) }),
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
  setModRouting: (source, target, amount) => set((state) => {
    const existing = state.patch.modMatrix.filter(r => !(r.source === source && r.target === target));
    if (Math.abs(amount) > 0.01) {
      existing.push({ source, target, amount });
    }
    return { patch: { ...state.patch, modMatrix: existing } };
  }),
  removeModRouting: (source, target) => set((state) => ({
    patch: {
      ...state.patch,
      modMatrix: state.patch.modMatrix.filter(r => !(r.source === source && r.target === target)),
    }
  })),
  randomizeModMatrix: () => {
    const { diceMode, patch } = get();
    const intensity = diceMode === 'conservative' ? 0.15 : diceMode === 'moderate' ? 0.5 : 1;
    set({
      patch: {
        ...patch,
        modMatrix: generateRandomModMatrix(intensity, patch.modMatrix),
        lfo1: {
          ...patch.lfo1,
          ...deviateModule(patch.lfo1, 'lfo1', intensity),
          shape: randomizeStringParam(patch.lfo1.shape, lfoShapes, intensity),
        } as LFOParams,
        lfo2: {
          ...(patch.lfo2 || defaultPatch.lfo2),
          ...deviateModule(patch.lfo2 || defaultPatch.lfo2, 'lfo2', intensity),
          shape: randomizeStringParam((patch.lfo2 || defaultPatch.lfo2).shape, lfoShapes, intensity),
        } as LFOParams,
        sampleHold: {
          ...(patch.sampleHold || defaultPatch.sampleHold),
          ...deviateModule(patch.sampleHold || defaultPatch.sampleHold, 'sampleHold', intensity),
        } as SampleHoldParams,
        modEnv: {
          ...(patch.modEnv || defaultPatch.modEnv),
          ...deviateModule(patch.modEnv || defaultPatch.modEnv, 'modEnv', intensity),
          shape: Math.random() < intensity * 0.3
            ? (['linear', 'exponential', 'logarithmic'] as EnvShape[])[Math.floor(Math.random() * 3)]
            : (patch.modEnv?.shape || 'exponential'),
        } as ModEnvParams,
      }
    });
  },
}));
