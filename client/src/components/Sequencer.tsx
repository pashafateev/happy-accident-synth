import React, { useEffect, useRef, useCallback } from 'react';
import { useSequencerStore, midiToNoteName, noteToFreq } from '../store/sequencerStore';
import { audioEngine } from '../engine/AudioEngine';
import { audioBufferToWav } from '../utils/wavExport';
import { Dices, Play, Square, Circle, Trash2, Download, Copy, Music } from 'lucide-react';

const ACCENT = '#40b0b0';
const ACCENT_DIM = '#2a7a7a';

export const Sequencer: React.FC = () => {
  const {
    bpm, steps, swing, currentStep, isPlaying,
    loopBars, isLoopRecording, isLoopPlaying, hasLoop, loopLayers, loopBarLength,
    setBpm, setSwing, toggleStep, setStepNote,
    setCurrentStep, setIsPlaying, setLoopBars,
    setIsLoopRecording, setIsLoopPlaying, setHasLoop, setLoopLayers, setLoopBarLength,
    randomizePattern, randomizeRhythm, randomizeNotes, clearPattern,
  } = useSequencerStore();

  const autoStartedRef = useRef(false);

  useEffect(() => {
    audioEngine.onSeqStep = (step: number) => {
      setCurrentStep(step);
    };
    audioEngine.onSeqStop = () => {
      setCurrentStep(-1);
    };
    return () => {
      audioEngine.onSeqStep = null;
      audioEngine.onSeqStop = null;
    };
  }, [setCurrentStep]);

  useEffect(() => {
    if (isPlaying) {
      audioEngine.updateSequencerParams(bpm, steps, swing);
    }
  }, [bpm, steps, swing, isPlaying]);

  const handlePlay = useCallback(() => {
    if (isPlaying) {
      audioEngine.stopSequencer();
      setIsPlaying(false);
      setCurrentStep(-1);
      autoStartedRef.current = false;
    } else {
      audioEngine.startSequencer(bpm, steps, swing);
      setIsPlaying(true);
      autoStartedRef.current = false;
    }
  }, [isPlaying, bpm, steps, swing, setIsPlaying, setCurrentStep]);

  const handleNoteChange = useCallback((index: number, delta: number) => {
    const newNote = steps[index].note + delta;
    if (newNote >= 24 && newNote <= 96) {
      setStepNote(index, newNote);
    }
  }, [steps, setStepNote]);

  const handleLoopRecord = useCallback(() => {
    if (isLoopRecording) return;
    const wasPlaying = isPlaying;
    if (!wasPlaying) {
      audioEngine.startSequencer(bpm, steps, swing);
      setIsPlaying(true);
      autoStartedRef.current = true;
    }
    const currentLayers = loopLayers;
    const currentBars = loopBars;
    audioEngine.onLoopRecordDone = () => {
      setIsLoopRecording(false);
      setHasLoop(true);
      setLoopLayers(currentLayers + 1);
      setLoopBarLength(currentBars);
      if (autoStartedRef.current) {
        audioEngine.stopSequencer();
        setIsPlaying(false);
        setCurrentStep(-1);
        autoStartedRef.current = false;
      }
      audioEngine.onLoopRecordDone = null;
    };
    setIsLoopPlaying(false);
    audioEngine.startLoopRecord(loopBars, bpm);
    setIsLoopRecording(true);
  }, [isLoopRecording, isPlaying, bpm, steps, swing, loopBars, loopLayers, setIsLoopRecording, setIsLoopPlaying, setHasLoop, setLoopLayers, setLoopBarLength, setIsPlaying, setCurrentStep]);

  const handleLoopPlay = useCallback(() => {
    if (isLoopPlaying) {
      audioEngine.stopLoop();
      setIsLoopPlaying(false);
    } else {
      audioEngine.playLoop();
      setIsLoopPlaying(true);
    }
  }, [isLoopPlaying, setIsLoopPlaying]);

  const handleDuplicate = useCallback(() => {
    if (audioEngine.duplicateLoop()) {
      setLoopBarLength(loopBarLength * 2);
    }
  }, [loopBarLength, setLoopBarLength]);

  const handleExport = useCallback(() => {
    const buf = audioEngine.getLoopBuffer();
    if (!buf) return;
    const wav = audioBufferToWav(buf);
    const blob = new Blob([wav], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `semimod-loop-${Date.now()}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleClearLoop = useCallback(() => {
    audioEngine.clearLoop();
    setHasLoop(false);
    setIsLoopPlaying(false);
    setLoopLayers(0);
    setLoopBarLength(0);
  }, [setHasLoop, setIsLoopPlaying, setLoopLayers, setLoopBarLength]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={handlePlay}
          className={`flex items-center gap-2 px-4 py-2 rounded-sm border font-bold text-xs uppercase tracking-widest transition-colors ${
            isPlaying
              ? `border-[${ACCENT}] text-[${ACCENT}] bg-[${ACCENT}]/10`
              : 'border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]'
          }`}
          style={isPlaying ? { borderColor: ACCENT, color: ACCENT, backgroundColor: `${ACCENT}15` } : {}}
          data-testid="button-seq-play"
        >
          {isPlaying ? <Square size={14} /> : <Play size={14} />}
          {isPlaying ? 'STOP' : 'PLAY'}
        </button>

        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase text-[#9a8e7e] tracking-widest">BPM</span>
          <input
            type="number"
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="w-16 bg-[#1a1714] border border-[#3a332c] text-center text-sm rounded-sm px-1 py-1 text-[#e8dcc8] outline-none focus:border-[#40b0b0]"
            min={40}
            max={240}
            data-testid="input-bpm"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase text-[#9a8e7e] tracking-widest">Swing</span>
          <input
            type="range"
            value={swing}
            onChange={(e) => setSwing(Number(e.target.value))}
            min={0}
            max={1}
            step={0.05}
            className="w-16 accent-[#40b0b0]"
            data-testid="input-swing"
          />
          <span className="text-[10px] text-[#40b0b0] w-8">{Math.round(swing * 100)}%</span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className="grid grid-cols-16 gap-[2px]" style={{ gridTemplateColumns: 'repeat(16, 1fr)' }}>
          {steps.map((step, i) => (
            <button
              key={i}
              onClick={() => toggleStep(i)}
              className={`relative aspect-square rounded-sm border transition-all ${
                i % 4 === 0 ? 'border-[#4a3f35]' : 'border-[#2e2822]'
              }`}
              style={{
                backgroundColor: step.active
                  ? currentStep === i ? ACCENT : ACCENT_DIM
                  : currentStep === i ? '#3a332c' : '#1e1a16',
                boxShadow: currentStep === i && step.active
                  ? `0 0 8px ${ACCENT}, inset 0 0 4px ${ACCENT}40`
                  : currentStep === i
                  ? '0 0 4px rgba(255,255,255,0.1)'
                  : 'none',
              }}
              data-testid={`button-step-${i}`}
            >
              {step.active && (
                <div
                  className="absolute inset-1 rounded-sm"
                  style={{
                    opacity: step.velocity,
                    backgroundColor: ACCENT,
                  }}
                />
              )}
            </button>
          ))}
        </div>

        <div className="grid gap-[2px]" style={{ gridTemplateColumns: 'repeat(16, 1fr)' }}>
          {steps.map((step, i) => (
            <div key={i} className="flex flex-col items-center">
              <button
                onClick={() => handleNoteChange(i, 1)}
                className="text-[8px] text-[#9a8e7e] hover:text-[#40b0b0] leading-none"
                data-testid={`button-note-up-${i}`}
              >
                ▲
              </button>
              <span
                className="text-[8px] font-mono leading-tight"
                style={{ color: step.active ? ACCENT : '#5a4e40' }}
                data-testid={`text-note-${i}`}
              >
                {midiToNoteName(step.note)}
              </span>
              <button
                onClick={() => handleNoteChange(i, -1)}
                className="text-[8px] text-[#9a8e7e] hover:text-[#40b0b0] leading-none"
                data-testid={`button-note-down-${i}`}
              >
                ▼
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={randomizePattern}
          className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#40b0b0] hover:text-[#40b0b0] transition-colors"
          data-testid="button-randomize-pattern"
        >
          <Dices size={12} /> Pattern
        </button>
        <button
          onClick={randomizeRhythm}
          className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#40b0b0] hover:text-[#40b0b0] transition-colors"
          data-testid="button-randomize-rhythm"
        >
          <Dices size={12} /> Rhythm
        </button>
        <button
          onClick={randomizeNotes}
          className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#40b0b0] hover:text-[#40b0b0] transition-colors"
          data-testid="button-randomize-notes"
        >
          <Music size={12} /> Notes
        </button>
        <button
          onClick={clearPattern}
          className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#cc3333]/50 hover:text-[#cc3333] transition-colors"
          data-testid="button-clear-pattern"
        >
          <Trash2 size={12} /> Clear
        </button>
      </div>

      <div className="border-t border-[#3a332c] pt-3 flex flex-col gap-2">
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-[#9a8e7e] font-bold">
          <Circle size={10} style={{ color: ACCENT }} /> Loop Recorder
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase text-[#9a8e7e] tracking-widest">Bars:</span>
            {([1, 2, 4] as const).map((b) => (
              <button
                key={b}
                onClick={() => setLoopBars(b)}
                className={`px-2 py-0.5 text-[10px] font-bold rounded-sm border transition-colors ${
                  loopBars === b
                    ? 'border-[#40b0b0] text-[#40b0b0] bg-[#40b0b0]/10'
                    : 'border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]'
                }`}
                data-testid={`button-bars-${b}`}
              >
                {b}
              </button>
            ))}
          </div>

          <button
            onClick={handleLoopRecord}
            disabled={isLoopRecording}
            className={`flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border transition-colors ${
              isLoopRecording
                ? 'border-[#cc3333] text-[#cc3333] bg-[#cc3333]/10 animate-pulse'
                : 'border-[#cc3333]/50 text-[#cc3333] hover:border-[#cc3333] hover:bg-[#cc3333]/10'
            }`}
            data-testid="button-loop-record"
          >
            <Circle size={10} fill={isLoopRecording ? '#cc3333' : 'none'} />
            {isLoopRecording ? 'Recording...' : hasLoop ? 'Overdub' : 'Record'}
          </button>

          {hasLoop && (
            <>
              <button
                onClick={handleLoopPlay}
                className={`flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border transition-colors ${
                  isLoopPlaying
                    ? 'border-[#40b0b0] text-[#40b0b0] bg-[#40b0b0]/10'
                    : 'border-[#3a332c] text-[#9a8e7e] hover:border-[#40b0b0] hover:text-[#40b0b0]'
                }`}
                data-testid="button-loop-play"
              >
                {isLoopPlaying ? <Square size={10} /> : <Play size={10} />}
                {isLoopPlaying ? 'Stop' : 'Play'}
              </button>

              {loopBarLength < 4 && (
                <button
                  onClick={handleDuplicate}
                  className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#40b0b0] hover:text-[#40b0b0] transition-colors"
                  data-testid="button-loop-duplicate"
                >
                  <Copy size={10} /> {loopBarLength}→{loopBarLength * 2}
                </button>
              )}

              <button
                onClick={handleExport}
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#e8a030] hover:text-[#e8a030] transition-colors"
                data-testid="button-loop-export"
              >
                <Download size={10} /> WAV
              </button>

              <button
                onClick={handleClearLoop}
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#cc3333]/50 hover:text-[#cc3333] transition-colors"
                data-testid="button-loop-clear"
              >
                <Trash2 size={10} />
              </button>
            </>
          )}
        </div>

        {hasLoop && (
          <div className="text-[10px] text-[#9a8e7e]">
            {loopBarLength} bar{loopBarLength > 1 ? 's' : ''} · {loopLayers} layer{loopLayers > 1 ? 's' : ''}
          </div>
        )}
      </div>
    </div>
  );
};
