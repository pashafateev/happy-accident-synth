import { create } from 'zustand';

export interface Step {
  active: boolean;
  note: number;
  velocity: number;
  probability: number;
  length: number;
}

export const SCALE_INTERVALS: Record<string, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

export const SCALE_LABELS: Record<string, string> = {
  chromatic: 'CHR',
  major: 'MAJ',
  minor: 'MIN',
  pentatonic: 'PENT',
  blues: 'BLU',
  dorian: 'DOR',
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

export function noteToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq: number): number {
  return Math.round(12 * Math.log2(freq / 440) + 69);
}

export function getScaleNotes(scaleRoot: number, scaleType: string, lowMidi: number, highMidi: number): number[] {
  const intervals = SCALE_INTERVALS[scaleType] || SCALE_INTERVALS.minor;
  const notes: number[] = [];
  for (let midi = lowMidi; midi <= highMidi; midi++) {
    const degree = (midi - scaleRoot + 120) % 12;
    if (intervals.includes(degree)) {
      notes.push(midi);
    }
  }
  return notes;
}

function getScaleNotesForRandomize(scaleRoot: number, scaleType: string, pianoRollOctave: number): number[] {
  const lowMidi = (pianoRollOctave + 1) * 12;
  const highMidi = (pianoRollOctave + 2) * 12;
  return getScaleNotes(scaleRoot, scaleType, lowMidi, highMidi);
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
  scaleRoot: number;
  scaleType: string;
  pianoRollOctave: number;
  defaultNoteLength: number;
  isStepRecording: boolean;
}

function createDefaultSteps(count: number = 16): Step[] {
  return Array.from({ length: count }, (_, i) => ({
    active: i % 16 === 0,
    note: 60,
    velocity: 0.8,
    probability: 1.0,
    length: 1,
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
      length: 1,
    });
  }
  return result;
}

interface SequencerActions {
  toggleStep: (index: number) => void;
  setStepNote: (index: number, note: number) => void;
  setStepVelocity: (index: number, velocity: number) => void;
  setStepProbability: (index: number, prob: number) => void;
  setStepLength: (index: number, length: number) => void;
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
  setScaleRoot: (root: number) => void;
  setScaleType: (type: string) => void;
  setPianoRollOctave: (oct: number) => void;
  setDefaultNoteLength: (len: number) => void;
  setIsStepRecording: (recording: boolean) => void;
  recordNoteAtStep: (stepIndex: number, midiNote: number) => void;
  placeNoteAtStep: (stepIndex: number, midiNote: number) => void;
  removeNoteAtStep: (stepIndex: number) => void;
  trimNoteAt: (stepIndex: number, pitchMidi: number) => void;
  extendNoteBefore: (stepIndex: number, pitchMidi: number) => void;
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
  scaleRoot: 0,
  scaleType: 'minor',
  pianoRollOctave: 3,
  defaultNoteLength: 1,
  isStepRecording: false,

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

  setStepLength: (index, length) => set((state) => {
    const steps = [...state.steps];
    const maxLen = state.steps.length - index;
    steps[index] = { ...steps[index], length: Math.max(1, Math.min(maxLen, length)) };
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
  setScaleRoot: (root) => set({ scaleRoot: root }),
  setScaleType: (type) => set({ scaleType: type }),
  setPianoRollOctave: (oct) => set({ pianoRollOctave: Math.max(1, Math.min(6, oct)) }),
  setDefaultNoteLength: (len) => set({ defaultNoteLength: len }),
  setIsStepRecording: (recording) => set({ isStepRecording: recording }),

  recordNoteAtStep: (stepIndex, midiNote) => set((state) => {
    if (stepIndex < 0 || stepIndex >= state.steps.length) return state;
    const steps = [...state.steps];
    steps[stepIndex] = {
      ...steps[stepIndex],
      active: true,
      note: Math.max(24, Math.min(96, midiNote)),
      length: state.defaultNoteLength,
    };
    return { steps };
  }),

  placeNoteAtStep: (stepIndex, midiNote) => set((state) => {
    if (stepIndex < 0 || stepIndex >= state.steps.length) return state;
    const steps = [...state.steps];
    const maxLen = state.steps.length - stepIndex;
    steps[stepIndex] = {
      ...steps[stepIndex],
      active: true,
      note: Math.max(24, Math.min(96, midiNote)),
      length: Math.min(state.defaultNoteLength, maxLen),
      velocity: 0.8,
    };
    return { steps };
  }),

  removeNoteAtStep: (stepIndex) => set((state) => {
    if (stepIndex < 0 || stepIndex >= state.steps.length) return state;
    const steps = [...state.steps];
    steps[stepIndex] = { ...steps[stepIndex], active: false, length: 1 };
    return { steps };
  }),

  trimNoteAt: (stepIndex, pitchMidi) => set((state) => {
    const steps = [...state.steps];
    for (let i = stepIndex - 1; i >= 0; i--) {
      if (steps[i].active && steps[i].note === pitchMidi) {
        const originalEnd = i + steps[i].length;
        if (originalEnd > stepIndex) {
          steps[i] = { ...steps[i], length: stepIndex - i };
        }
        break;
      }
    }
    return { steps };
  }),

  extendNoteBefore: (stepIndex, pitchMidi) => set((state) => {
    const steps = [...state.steps];
    for (let i = stepIndex - 1; i >= 0; i--) {
      if (steps[i].active && steps[i].note === pitchMidi) {
        const currentEnd = i + steps[i].length;
        if (currentEnd === stepIndex) {
          const maxLen = state.steps.length - i;
          steps[i] = { ...steps[i], length: Math.min(steps[i].length + 1, maxLen) };
        }
        break;
      }
    }
    return { steps };
  }),

  randomizePattern: () => set((state) => {
    const density = 0.3 + Math.random() * 0.4;
    const scaleNotes = getScaleNotesForRandomize(state.scaleRoot, state.scaleType, state.pianoRollOctave);
    if (scaleNotes.length === 0) return state;
    const steps: Step[] = Array.from({ length: state.steps.length }, () => ({
      active: Math.random() < density,
      note: scaleNotes[Math.floor(Math.random() * scaleNotes.length)],
      velocity: 0.4 + Math.random() * 0.6,
      probability: Math.random() < 0.2 ? 0.3 + Math.random() * 0.5 : 1.0,
      length: Math.random() < 0.3 ? Math.floor(Math.random() * 3) + 2 : 1,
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
      length: Math.random() < 0.3 ? Math.floor(Math.random() * 3) + 2 : 1,
    }));
    steps[0].active = true;
    return { steps };
  }),

  randomizeNotes: () => set((state) => {
    const scaleNotes = getScaleNotesForRandomize(state.scaleRoot, state.scaleType, state.pianoRollOctave);
    if (scaleNotes.length === 0) return state;
    const steps = state.steps.map((step) => ({
      ...step,
      note: scaleNotes[Math.floor(Math.random() * scaleNotes.length)],
    }));
    return { steps };
  }),

  clearPattern: () => set((state) => ({
    steps: Array.from({ length: state.steps.length }, () => ({
      active: false,
      note: 60,
      velocity: 0.8,
      probability: 1.0,
      length: 1,
    })),
  })),

  shiftAllNotes: (delta) => set((state) => ({
    steps: state.steps.map((step) => ({
      ...step,
      note: Math.max(24, Math.min(96, step.note + delta)),
    })),
  })),
}));
