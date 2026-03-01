import React, { useMemo, useCallback, useRef } from 'react';
import { useSequencerStore, midiToNoteName, noteToFreq, getScaleNotes } from '../store/sequencerStore';
import { audioEngine } from '../engine/AudioEngine';

const ACCENT = '#40b0b0';
const ACCENT_DIM = '#2a7a7a';
const ACCENT_TAIL = '#1d5555';

interface PianoRollProps {
  totalSteps: number;
}

export const PianoRoll: React.FC<PianoRollProps> = ({ totalSteps }) => {
  const {
    steps, currentStep, scaleRoot, scaleType, pianoRollOctave,
    defaultNoteLength, isStepRecording,
    placeNoteAtStep, removeNoteAtStep,
    trimNoteAt, extendNoteBefore,
  } = useSequencerStore();

  const scrollRef = useRef<HTMLDivElement>(null);

  const pitchRows = useMemo(() => {
    const lowMidi = (pianoRollOctave + 1) * 12;
    const highMidi = lowMidi + 24 - 1;
    return getScaleNotes(scaleRoot, scaleType, lowMidi, highMidi).reverse();
  }, [scaleRoot, scaleType, pianoRollOctave]);

  const findNoteHeadForPitch = useCallback((stepIndex: number, pitchMidi: number): number | null => {
    for (let i = stepIndex; i >= 0; i--) {
      if (steps[i].active && steps[i].note === pitchMidi) {
        const end = i + (steps[i].length || 1);
        if (end > stepIndex) return i;
        return null;
      }
    }
    return null;
  }, [steps]);

  const getCellState = useCallback((stepIndex: number, pitchMidi: number): 'empty' | 'head' | 'tail' | 'extendable' => {
    const step = steps[stepIndex];
    if (!step) return 'empty';

    if (step.active && step.note === pitchMidi) {
      const headIdx = findNoteHeadForPitch(stepIndex, pitchMidi);
      if (headIdx !== null && headIdx !== stepIndex) {
        return 'tail';
      }
      return 'head';
    }

    const headIdx = findNoteHeadForPitch(stepIndex, pitchMidi);
    if (headIdx !== null && headIdx !== stepIndex) {
      return 'tail';
    }

    for (let i = stepIndex - 1; i >= 0; i--) {
      if (steps[i].active && steps[i].note === pitchMidi) {
        const end = i + (steps[i].length || 1);
        if (end === stepIndex) {
          return 'extendable';
        }
        break;
      }
    }

    return 'empty';
  }, [steps, findNoteHeadForPitch]);

  const handleCellTap = useCallback((stepIndex: number, pitchMidi: number) => {
    const state = getCellState(stepIndex, pitchMidi);

    if (state === 'head') {
      removeNoteAtStep(stepIndex);
    } else if (state === 'tail') {
      trimNoteAt(stepIndex, pitchMidi);
    } else if (state === 'extendable') {
      extendNoteBefore(stepIndex, pitchMidi);
    } else {
      placeNoteAtStep(stepIndex, pitchMidi);
    }
  }, [getCellState, removeNoteAtStep, trimNoteAt, extendNoteBefore, placeNoteAtStep]);

  const handleAudition = useCallback((midi: number, isDown: boolean) => {
    if (isDown) {
      const freq = noteToFreq(midi);
      audioEngine.noteOn(freq);
    } else {
      audioEngine.noteOff();
    }
  }, []);

  const barCount = Math.ceil(totalSteps / 16);

  return (
    <div
      ref={scrollRef}
      className="overflow-y-auto overflow-x-auto border border-[#2e2822] rounded-sm"
      style={{ maxHeight: 320 }}
      data-testid="piano-roll-container"
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: `36px repeat(${totalSteps}, minmax(18px, 1fr))`,
          gridTemplateRows: `${barCount > 1 ? '16px ' : ''}repeat(${pitchRows.length}, 28px)`,
        }}
      >
        {barCount > 1 && (
          <>
            <div className="bg-[#1a1714]" />
            {Array.from({ length: totalSteps }, (_, col) => (
              <div
                key={`bar-${col}`}
                className="flex items-center justify-center text-[8px] font-bold tracking-wider text-[#5a4e40] bg-[#1a1714]"
                style={{
                  borderLeft: col % 16 === 0 ? '1px solid #4a3f35' : 'none',
                }}
              >
                {col % 16 === 0 ? col / 16 + 1 : ''}
              </div>
            ))}
          </>
        )}

        {pitchRows.map((midi) => {
          const noteName = midiToNoteName(midi);
          const isC = midi % 12 === scaleRoot;
          const isSharp = noteName.includes('#');

          return (
            <React.Fragment key={midi}>
              <button
                className={`flex items-center justify-end pr-1 text-[9px] font-mono select-none border-b border-[#2e2822] ${
                  isC ? 'text-[#e8dcc8] font-bold bg-[#252018]' : isSharp ? 'text-[#5a4e40] bg-[#1a1714]' : 'text-[#7a6e60] bg-[#1e1a16]'
                }`}
                style={{ touchAction: 'none' }}
                onPointerDown={() => handleAudition(midi, true)}
                onPointerUp={() => handleAudition(midi, false)}
                onPointerLeave={() => handleAudition(midi, false)}
                data-testid={`pitch-label-${midi}`}
              >
                {noteName}
              </button>

              {Array.from({ length: totalSteps }, (_, col) => {
                const cellState = getCellState(col, midi);
                const isBeat = col % 4 === 0;
                const isBarBoundary = col % 16 === 0 && col > 0;
                const isCurrentStep = currentStep === col;

                let bg = isBeat ? '#222018' : '#1c1814';
                let borderColor = '#2e2822';

                if (cellState === 'head') {
                  bg = isCurrentStep ? ACCENT : ACCENT_DIM;
                } else if (cellState === 'tail') {
                  bg = isCurrentStep ? ACCENT_DIM : ACCENT_TAIL;
                } else if (cellState === 'extendable') {
                  bg = isBeat ? '#222018' : '#1c1814';
                }

                if (isCurrentStep && cellState === 'empty') {
                  bg = isStepRecording ? '#3a2020' : '#2a2520';
                }

                return (
                  <div
                    key={`${midi}-${col}`}
                    className="border-b border-r cursor-pointer select-none"
                    style={{
                      backgroundColor: bg,
                      borderColor,
                      borderLeftWidth: isBarBoundary ? 2 : 0,
                      borderLeftColor: isBarBoundary ? '#4a3f35' : borderColor,
                      touchAction: 'none',
                      boxShadow: isCurrentStep
                        ? cellState === 'head'
                          ? `inset 0 0 6px ${ACCENT}80`
                          : isStepRecording
                          ? 'inset 0 0 4px rgba(204,51,51,0.3)'
                          : 'inset 0 0 4px rgba(255,255,255,0.08)'
                        : 'none',
                    }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleCellTap(col, midi);
                    }}
                    data-testid={`cell-${col}-${midi}`}
                  />
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
