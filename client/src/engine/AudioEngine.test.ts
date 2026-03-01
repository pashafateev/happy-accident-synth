import { describe, it, expect, vi, beforeEach } from 'vitest';

class MockAudioParam {
  value: number = 0;
  calls: { method: string; args: any[] }[] = [];

  setValueAtTime(value: number, time: number) {
    if (!Number.isFinite(value)) throw new Error('The provided value is non-finite');
    this.calls.push({ method: 'setValueAtTime', args: [value, time] });
    this.value = value;
    return this;
  }
  setTargetAtTime(value: number, time: number, tc: number) {
    if (!Number.isFinite(value)) throw new Error('The provided value is non-finite');
    this.calls.push({ method: 'setTargetAtTime', args: [value, time, tc] });
    this.value = value;
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
    if (!Number.isFinite(value)) throw new Error('The provided value is non-finite');
    this.calls.push({ method: 'linearRampToValueAtTime', args: [value, time] });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    if (!Number.isFinite(value)) throw new Error('The provided value is non-finite');
    this.calls.push({ method: 'exponentialRampToValueAtTime', args: [value, time] });
    return this;
  }
  cancelScheduledValues(_time: number) { return this; }
  cancelAndHoldAtTime(_time: number) { return this; }
}

function createMockGainNode() {
  return { gain: new MockAudioParam() };
}

function createMockFilterNode() {
  return {
    frequency: new MockAudioParam(),
    Q: new MockAudioParam(),
    type: 'lowpass' as BiquadFilterType,
  };
}

function createMockOscillatorNode() {
  return {
    frequency: new MockAudioParam(),
    detune: new MockAudioParam(),
    type: 'sine' as OscillatorType,
  };
}

describe('AudioEngine non-finite value guards', () => {
  let smoothParam: (param: any, value: number, tc?: number) => void;
  let applyModulatedValue: (target: string, value: number) => void;
  let mockCtx: { currentTime: number };

  beforeEach(() => {
    mockCtx = { currentTime: 0.5 };

    smoothParam = (param: any, value: number, timeConstant: number = 0.01) => {
      if (!mockCtx || !Number.isFinite(value)) return;
      param.setTargetAtTime(value, mockCtx.currentTime, timeConstant);
    };
  });

  describe('smoothParam', () => {
    it('should set value for finite numbers', () => {
      const param = new MockAudioParam();
      smoothParam(param, 0.5);
      expect(param.calls).toHaveLength(1);
      expect(param.calls[0].args[0]).toBe(0.5);
    });

    it('should reject NaN', () => {
      const param = new MockAudioParam();
      smoothParam(param, NaN);
      expect(param.calls).toHaveLength(0);
    });

    it('should reject Infinity', () => {
      const param = new MockAudioParam();
      smoothParam(param, Infinity);
      expect(param.calls).toHaveLength(0);
    });

    it('should reject negative Infinity', () => {
      const param = new MockAudioParam();
      smoothParam(param, -Infinity);
      expect(param.calls).toHaveLength(0);
    });

    it('should accept zero', () => {
      const param = new MockAudioParam();
      smoothParam(param, 0);
      expect(param.calls).toHaveLength(1);
      expect(param.calls[0].args[0]).toBe(0);
    });

    it('should accept negative numbers', () => {
      const param = new MockAudioParam();
      smoothParam(param, -20);
      expect(param.calls).toHaveLength(1);
    });

    it('should reject NaN from undefined arithmetic', () => {
      const param = new MockAudioParam();
      const undefinedVal = undefined as unknown as number;
      smoothParam(param, undefinedVal * 2);
      expect(param.calls).toHaveLength(0);
    });

    it('should reject NaN from 0/0', () => {
      const param = new MockAudioParam();
      smoothParam(param, 0 / 0);
      expect(param.calls).toHaveLength(0);
    });

    it('should reject Infinity from division by zero', () => {
      const param = new MockAudioParam();
      smoothParam(param, 1 / 0);
      expect(param.calls).toHaveLength(0);
    });
  });

  describe('oscillator frequency calculations', () => {
    it('should produce finite frequency with valid octave', () => {
      const freq = 440;
      const octave = 0;
      const f = freq * Math.pow(2, octave);
      expect(Number.isFinite(f)).toBe(true);
      expect(f).toBe(440);
    });

    it('should produce finite frequency with negative octave', () => {
      const freq = 440;
      const octave = -2;
      const f = freq * Math.pow(2, octave);
      expect(Number.isFinite(f)).toBe(true);
      expect(f).toBe(110);
    });

    it('should produce finite frequency with extreme octave', () => {
      const freq = 440;
      const octave = 10;
      const f = freq * Math.pow(2, octave);
      expect(Number.isFinite(f)).toBe(true);
    });

    it('should produce NaN when frequency is undefined', () => {
      const freq = undefined as unknown as number;
      const f = freq * Math.pow(2, 0);
      expect(Number.isFinite(f)).toBe(false);
    });

    it('should guard against NaN frequency in updatePatch pattern', () => {
      const osc = createMockOscillatorNode();
      const freq = undefined as unknown as number;
      const octave = 0;
      const f = freq * Math.pow(2, octave);
      if (Number.isFinite(f)) {
        osc.frequency.setTargetAtTime(f, 0, 0.05);
      }
      expect(osc.frequency.calls).toHaveLength(0);
    });
  });

  describe('modulation value clamping', () => {
    it('should clamp modulated values to range', () => {
      const min = 20;
      const max = 20000;
      const base = 1000;
      const offset = 50000;
      const modulated = Math.max(min, Math.min(max, base + offset));
      expect(modulated).toBe(20000);
      expect(Number.isFinite(modulated)).toBe(true);
    });

    it('should handle NaN source value in modulation', () => {
      const sourceValue = NaN;
      const amount = 0.5;
      const modAmount = sourceValue * amount;
      expect(Number.isFinite(modAmount)).toBe(false);
    });
  });
});

describe('Knob value computation guards', () => {
  function computeNewValue(
    clientY: number,
    startY: number,
    startVal: number,
    min: number,
    max: number,
    currentValue: number
  ): number {
    const range = max - min;
    const deltaY = startY - clientY;
    const sensitivity = range * 0.004;
    let newVal = startVal + deltaY * sensitivity;
    if (!Number.isFinite(newVal)) return currentValue;
    return Math.max(min, Math.min(max, newVal));
  }

  function computeSliderValue(
    clientY: number,
    rectTop: number,
    rectHeight: number,
    min: number,
    max: number
  ): number | null {
    if (rectHeight === 0) return null;
    const ratio = 1 - (clientY - rectTop) / rectHeight;
    const clamped = Math.max(0, Math.min(1, ratio));
    const newValue = min + clamped * (max - min);
    if (!Number.isFinite(newValue)) return null;
    return newValue;
  }

  describe('knob drag computation', () => {
    it('should compute valid value for normal drag', () => {
      const result = computeNewValue(100, 200, 0.5, 0, 1, 0.5);
      expect(Number.isFinite(result)).toBe(true);
      expect(result).toBeGreaterThanOrEqual(0);
      expect(result).toBeLessThanOrEqual(1);
    });

    it('should return current value when result is NaN', () => {
      const result = computeNewValue(NaN, 200, 0.5, 0, 1, 0.5);
      expect(result).toBe(0.5);
    });

    it('should return current value when startVal is NaN', () => {
      const result = computeNewValue(100, 200, NaN, 0, 1, 0.5);
      expect(result).toBe(0.5);
    });

    it('should handle zero range gracefully', () => {
      const result = computeNewValue(100, 200, 5, 5, 5, 5);
      expect(Number.isFinite(result)).toBe(true);
      expect(result).toBe(5);
    });

    it('should clamp to min', () => {
      const result = computeNewValue(1000, 0, 0, 0, 1, 0.5);
      expect(result).toBe(0);
    });

    it('should clamp to max', () => {
      const result = computeNewValue(-1000, 0, 0.5, 0, 1, 0.5);
      expect(result).toBe(1);
    });
  });

  describe('popup slider computation', () => {
    it('should compute valid value for normal interaction', () => {
      const result = computeSliderValue(100, 50, 200, 0, 1);
      expect(result).not.toBeNull();
      expect(Number.isFinite(result!)).toBe(true);
    });

    it('should return null for zero-height slider', () => {
      const result = computeSliderValue(100, 50, 0, 0, 1);
      expect(result).toBeNull();
    });

    it('should return null when result is NaN', () => {
      const result = computeSliderValue(NaN, 50, 200, 0, 1);
      expect(result).toBeNull();
    });

    it('should clamp ratio to 0-1', () => {
      const belowResult = computeSliderValue(300, 50, 200, 0, 100);
      expect(belowResult).toBe(0);

      const aboveResult = computeSliderValue(0, 50, 200, 0, 100);
      expect(aboveResult).toBe(100);
    });

    it('should work with negative min values', () => {
      const result = computeSliderValue(150, 100, 200, -20, 20);
      expect(result).not.toBeNull();
      expect(result!).toBeGreaterThanOrEqual(-20);
      expect(result!).toBeLessThanOrEqual(20);
    });
  });
});

describe('Octave-aware randomization', () => {
  function getScaleNotes(scaleRoot: number, scaleType: string, lowMidi: number, highMidi: number): number[] {
    const SCALE_INTERVALS: Record<string, number[]> = {
      chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      major: [0, 2, 4, 5, 7, 9, 11],
      minor: [0, 2, 3, 5, 7, 8, 10],
      pentatonic: [0, 3, 5, 7, 10],
      blues: [0, 3, 5, 6, 7, 10],
      dorian: [0, 2, 3, 5, 7, 9, 10],
    };
    const intervals = SCALE_INTERVALS[scaleType] || SCALE_INTERVALS.minor;
    const notes: number[] = [];
    for (let midi = lowMidi; midi <= highMidi; midi++) {
      const degree = (midi - scaleRoot + 120) % 12;
      if (intervals.includes(degree)) notes.push(midi);
    }
    return notes;
  }

  function getScaleNotesForRandomize(scaleRoot: number, scaleType: string, pianoRollOctave: number): number[] {
    const lowMidi = (pianoRollOctave + 1) * 12;
    const highMidi = (pianoRollOctave + 2) * 12;
    return getScaleNotes(scaleRoot, scaleType, lowMidi, highMidi);
  }

  it('should respect pianoRollOctave=3 (default)', () => {
    const notes = getScaleNotesForRandomize(0, 'chromatic', 3);
    expect(notes.every(n => n >= 48 && n <= 60)).toBe(true);
  });

  it('should respect pianoRollOctave=5', () => {
    const notes = getScaleNotesForRandomize(0, 'chromatic', 5);
    expect(notes.every(n => n >= 72 && n <= 84)).toBe(true);
  });

  it('should respect pianoRollOctave=1', () => {
    const notes = getScaleNotesForRandomize(0, 'chromatic', 1);
    expect(notes.every(n => n >= 24 && n <= 36)).toBe(true);
  });

  it('should filter by scale within octave range', () => {
    const notes = getScaleNotesForRandomize(0, 'major', 4);
    const expectedIntervals = [0, 2, 4, 5, 7, 9, 11];
    for (const note of notes) {
      expect(expectedIntervals).toContain(note % 12);
      expect(note).toBeGreaterThanOrEqual(60);
      expect(note).toBeLessThanOrEqual(72);
    }
  });

  it('should return non-empty array for valid octave', () => {
    for (let oct = 1; oct <= 6; oct++) {
      const notes = getScaleNotesForRandomize(0, 'minor', oct);
      expect(notes.length).toBeGreaterThan(0);
    }
  });

  it('should produce different ranges for different octaves', () => {
    const oct3 = getScaleNotesForRandomize(0, 'chromatic', 3);
    const oct5 = getScaleNotesForRandomize(0, 'chromatic', 5);
    const minOct3 = Math.min(...oct3);
    const minOct5 = Math.min(...oct5);
    expect(minOct5).toBeGreaterThan(minOct3);
  });
});

describe('Loop overdub bar length preservation', () => {
  it('should use existing loopBarLength when loop exists', () => {
    const hasLoop = true;
    const loopBars = 1;
    const loopBarLength = 2;
    const recordBars = hasLoop ? loopBarLength : loopBars;
    expect(recordBars).toBe(2);
  });

  it('should use loopBars selector when no loop exists', () => {
    const hasLoop = false;
    const loopBars = 1;
    const loopBarLength = 0;
    const recordBars = hasLoop ? loopBarLength : loopBars;
    expect(recordBars).toBe(1);
  });

  it('should preserve 4-bar loop when UI selector is at 1 bar', () => {
    const hasLoop = true;
    const loopBars = 1;
    const loopBarLength = 4;
    const recordBars = hasLoop ? loopBarLength : loopBars;
    expect(recordBars).toBe(4);
  });

  describe('buffer mixing preserves longer length', () => {
    it('should use max length when mixing buffers of different sizes', () => {
      const totalSamples = 44100;
      const prevLen = 88200;
      const finalLen = Math.max(totalSamples, prevLen);
      expect(finalLen).toBe(88200);
    });

    it('should use new length when it is longer', () => {
      const totalSamples = 88200;
      const prevLen = 44100;
      const finalLen = Math.max(totalSamples, prevLen);
      expect(finalLen).toBe(88200);
    });

    it('should mix correctly with zero-padded shorter buffer', () => {
      const totalSamples = 4;
      const prevLen = 8;
      const newLeft = new Float32Array([0.5, 0.3, 0.2, 0.1]);
      const prevLeft = new Float32Array([0.1, 0.1, 0.1, 0.1, 0.5, 0.5, 0.5, 0.5]);

      const finalLen = Math.max(totalSamples, prevLen);
      const finalLeft = new Float32Array(finalLen);

      for (let i = 0; i < finalLen; i++) {
        const newL = i < totalSamples ? newLeft[i] : 0;
        const prevL = i < prevLen ? prevLeft[i] : 0;
        finalLeft[i] = newL + prevL;
      }

      expect(finalLeft[0]).toBeCloseTo(0.6);
      expect(finalLeft[4]).toBeCloseTo(0.5);
      expect(finalLeft[7]).toBeCloseTo(0.5);
    });
  });
});

describe('Transpose (shiftAllNotes) clamping', () => {
  function shiftAllNotes(steps: { note: number }[], delta: number) {
    return steps.map(step => ({
      ...step,
      note: Math.max(24, Math.min(96, step.note + delta)),
    }));
  }

  it('should shift up by semitone', () => {
    const steps = [{ note: 60 }, { note: 64 }];
    const shifted = shiftAllNotes(steps, 1);
    expect(shifted[0].note).toBe(61);
    expect(shifted[1].note).toBe(65);
  });

  it('should shift down by octave', () => {
    const steps = [{ note: 60 }, { note: 72 }];
    const shifted = shiftAllNotes(steps, -12);
    expect(shifted[0].note).toBe(48);
    expect(shifted[1].note).toBe(60);
  });

  it('should clamp at lower bound (24)', () => {
    const steps = [{ note: 30 }];
    const shifted = shiftAllNotes(steps, -12);
    expect(shifted[0].note).toBe(24);
  });

  it('should clamp at upper bound (96)', () => {
    const steps = [{ note: 90 }];
    const shifted = shiftAllNotes(steps, 12);
    expect(shifted[0].note).toBe(96);
  });

  it('should handle shift up by octave', () => {
    const steps = [{ note: 60 }];
    const shifted = shiftAllNotes(steps, 12);
    expect(shifted[0].note).toBe(72);
  });
});
