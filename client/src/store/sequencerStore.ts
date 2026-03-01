import { create } from 'zustand';

export interface Step {
  active: boolean;
  note: number;
  velocity: number;
  probability: number;
}

export interface SequencerState {
  bpm: number;
  steps: Step[];
  swing: number;
  currentStep: number;
  isPlaying: boolean;
  loopBars: 1 | 2 | 4;
  isLoopRecording: boolean;
  isLoopPlaying: boolean;
  hasLoop: boolean;
  loopLayers: number;
  loopBarLength: number;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

export function noteToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createDefaultSteps(count: number = 16): Step[] {
  return Array.from({ length: count }, (_, i) => ({
    active: i % 16 === 0,
    note: 60,
    velocity: 0.8,
    probability: 1.0,
  }));
}

function resizeSteps(existing: Step[], newCount: number): Step[] {
  if (newCount <= existing.length) {
    return existing.slice(0, newCount);
  }
  const result = [...existing];
  while (result.length < newCount) {
    result.push({
      active: false,
      note: 60,
      velocity: 0.8,
      probability: 1.0,
    });
  }
  return result;
}

interface SequencerActions {
  toggleStep: (index: number) => void;
  setStepNote: (index: number, note: number) => void;
  setStepVelocity: (index: number, velocity: number) => void;
  setStepProbability: (index: number, prob: number) => void;
  setBpm: (bpm: number) => void;
  setSwing: (swing: number) => void;
  setLoopBars: (bars: 1 | 2 | 4) => void;
  setCurrentStep: (step: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setIsLoopRecording: (recording: boolean) => void;
  setIsLoopPlaying: (playing: boolean) => void;
  setHasLoop: (has: boolean) => void;
  setLoopLayers: (layers: number) => void;
  setLoopBarLength: (bars: number) => void;
  randomizePattern: () => void;
  randomizeRhythm: () => void;
  randomizeNotes: () => void;
  clearPattern: () => void;
  shiftAllNotes: (delta: number) => void;
}

export const useSequencerStore = create<SequencerState & SequencerActions>((set, get) => ({
  bpm: 120,
  steps: createDefaultSteps(),
  swing: 0,
  currentStep: -1,
  isPlaying: false,
  loopBars: 1,
  isLoopRecording: false,
  isLoopPlaying: false,
  hasLoop: false,
  loopLayers: 0,
  loopBarLength: 0,

  toggleStep: (index) => set((state) => {
    const steps = [...state.steps];
    steps[index] = { ...steps[index], active: !steps[index].active };
    return { steps };
  }),

  setStepNote: (index, note) => set((state) => {
    const steps = [...state.steps];
    steps[index] = { ...steps[index], note: Math.max(24, Math.min(96, note)) };
    return { steps };
  }),

  setStepVelocity: (index, velocity) => set((state) => {
    const steps = [...state.steps];
    steps[index] = { ...steps[index], velocity: Math.max(0, Math.min(1, velocity)) };
    return { steps };
  }),

  setStepProbability: (index, prob) => set((state) => {
    const steps = [...state.steps];
    steps[index] = { ...steps[index], probability: Math.max(0, Math.min(1, prob)) };
    return { steps };
  }),

  setBpm: (bpm) => set({ bpm: Math.max(40, Math.min(240, bpm)) }),
  setSwing: (swing) => set({ swing: Math.max(0, Math.min(1, swing)) }),

  setLoopBars: (bars) => set((state) => {
    const newCount = bars * 16;
    return {
      loopBars: bars,
      steps: resizeSteps(state.steps, newCount),
    };
  }),

  setCurrentStep: (step) => set({ currentStep: step }),
  setIsPlaying: (playing) => set({ isPlaying: playing }),
  setIsLoopRecording: (recording) => set({ isLoopRecording: recording }),
  setIsLoopPlaying: (playing) => set({ isLoopPlaying: playing }),
  setHasLoop: (has) => set({ hasLoop: has }),
  setLoopLayers: (layers) => set({ loopLayers: layers }),
  setLoopBarLength: (bars) => set({ loopBarLength: bars }),

  randomizePattern: () => set((state) => {
    const density = 0.3 + Math.random() * 0.4;
    const scaleNotes = [60, 62, 63, 65, 67, 68, 70, 72, 55, 57, 58, 48, 53];
    const steps: Step[] = Array.from({ length: state.steps.length }, (_, i) => ({
      active: Math.random() < density,
      note: scaleNotes[Math.floor(Math.random() * scaleNotes.length)],
      velocity: 0.4 + Math.random() * 0.6,
      probability: Math.random() < 0.2 ? 0.3 + Math.random() * 0.5 : 1.0,
    }));
    steps[0].active = true;
    return { steps };
  }),

  randomizeRhythm: () => set((state) => {
    const density = 0.3 + Math.random() * 0.4;
    const steps = state.steps.map((step) => ({
      ...step,
      active: Math.random() < density,
      velocity: 0.4 + Math.random() * 0.6,
      probability: Math.random() < 0.2 ? 0.3 + Math.random() * 0.5 : 1.0,
    }));
    steps[0].active = true;
    return { steps };
  }),

  randomizeNotes: () => set((state) => {
    const scaleNotes = [60, 62, 63, 65, 67, 68, 70, 72, 55, 57, 58, 48, 53];
    const steps = state.steps.map((step) => ({
      ...step,
      note: scaleNotes[Math.floor(Math.random() * scaleNotes.length)],
    }));
    return { steps };
  }),

  clearPattern: () => set((state) => ({
    steps: createDefaultSteps(state.steps.length).map(s => ({ ...s, active: false })),
  })),

  shiftAllNotes: (delta) => set((state) => ({
    steps: state.steps.map((step) => ({
      ...step,
      note: Math.max(24, Math.min(96, step.note + delta)),
    })),
  })),
}));
