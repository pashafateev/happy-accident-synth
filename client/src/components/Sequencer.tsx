import React, { useEffect, useRef, useCallback, useState } from 'react';
import { useSequencerStore, midiToNoteName, noteToFreq, SCALE_LABELS, SCALE_INTERVALS } from '../store/sequencerStore';
import { audioEngine } from '../engine/AudioEngine';
import { audioBufferToWav } from '../utils/wavExport';
import { PianoRoll } from './PianoRoll';
import { Dices, Play, Square, Circle, Trash2, Download, Copy, Music, ChevronUp, ChevronDown } from 'lucide-react';

const ACCENT = '#40b0b0';
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const Sequencer: React.FC = () => {
  const {
    bpm, steps, swing, currentStep, isPlaying,
    loopBars, isLoopRecording, isLoopPlaying, hasLoop, loopLayers, loopBarLength,
    scaleRoot, scaleType, pianoRollOctave, defaultNoteLength, isStepRecording,
    setBpm, setSwing,
    setCurrentStep, setIsPlaying, setLoopBars,
    setIsLoopRecording, setIsLoopPlaying, setHasLoop, setLoopLayers, setLoopBarLength,
    randomizePattern, randomizeRhythm, randomizeNotes, clearPattern,
    shiftAllNotes,
    setScaleRoot, setScaleType, setPianoRollOctave, setDefaultNoteLength,
    setIsStepRecording,
  } = useSequencerStore();

  const autoStartedRef = useRef(false);
  const [bpmInput, setBpmInput] = useState(String(bpm));

  useEffect(() => {
    setBpmInput(String(bpm));
  }, [bpm]);

  const commitBpm = useCallback(() => {
    const parsed = parseInt(bpmInput, 10);
    if (!isNaN(parsed) && parsed >= 40 && parsed <= 240) {
      setBpm(parsed);
    } else if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.max(40, Math.min(240, parsed));
      setBpm(clamped);
      setBpmInput(String(clamped));
    } else {
      setBpmInput(String(bpm));
    }
  }, [bpmInput, bpm, setBpm]);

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

  useEffect(() => {
    if (!isPlaying && isStepRecording) {
      setIsStepRecording(false);
    }
  }, [isPlaying, isStepRecording, setIsStepRecording]);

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

  const handleStepRecord = useCallback(() => {
    if (isStepRecording) {
      setIsStepRecording(false);
    } else {
      if (!isPlaying) {
        audioEngine.startSequencer(bpm, steps, swing);
        setIsPlaying(true);
      }
      setIsStepRecording(true);
    }
  }, [isStepRecording, isPlaying, bpm, steps, swing, setIsPlaying, setIsStepRecording]);

  const handleLoopRecord = useCallback(() => {
    if (isLoopRecording) return;
    const wasPlaying = isPlaying;
    if (!wasPlaying) {
      audioEngine.startSequencer(bpm, steps, swing);
      setIsPlaying(true);
      autoStartedRef.current = true;
    }
    const currentLayers = loopLayers;
    const recordBars = hasLoop ? loopBarLength : loopBars;
    audioEngine.onLoopRecordDone = () => {
      setIsLoopRecording(false);
      setHasLoop(true);
      setLoopLayers(currentLayers + 1);
      setLoopBarLength(recordBars);
      if (autoStartedRef.current) {
        audioEngine.stopSequencer();
        setIsPlaying(false);
        setCurrentStep(-1);
        autoStartedRef.current = false;
      }
      audioEngine.onLoopRecordDone = null;
    };
    setIsLoopPlaying(false);
    audioEngine.startLoopRecord(recordBars, bpm);
    setIsLoopRecording(true);
  }, [isLoopRecording, isPlaying, bpm, steps, swing, loopBars, loopLayers, hasLoop, loopBarLength, setIsLoopRecording, setIsLoopPlaying, setHasLoop, setLoopLayers, setLoopBarLength, setIsPlaying, setCurrentStep]);

  const handleLoopPlay = useCallback(() => {
    if (isLoopPlaying) {
      audioEngine.stopLoop();
      setIsLoopPlaying(false);
      if (isPlaying) {
        audioEngine.stopSequencer();
        setIsPlaying(false);
        setCurrentStep(-1);
      }
    } else {
      audioEngine.playLoop();
      setIsLoopPlaying(true);
      if (!isPlaying) {
        audioEngine.startSequencer(bpm, steps, swing);
        setIsPlaying(true);
      }
    }
  }, [isLoopPlaying, isPlaying, bpm, steps, swing, setIsLoopPlaying, setIsPlaying, setCurrentStep]);

  const handleDuplicate = useCallback(() => {
    if (audioEngine.duplicateLoop()) {
      setLoopBarLength(loopBarLength * 2);
    }
  }, [loopBarLength, setLoopBarLength]);

  const handleExport = useCallback(() => {
    try {
      const buf = audioEngine.getLoopBuffer();
      if (!buf) {
        console.warn('No loop buffer to export');
        return;
      }
      const wav = audioBufferToWav(buf);
      const blob = new Blob([wav], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `semimod-loop-${Date.now()}.wav`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 100);
    } catch (err) {
      console.error('WAV export failed:', err);
    }
  }, []);

  const handleClearLoop = useCallback(() => {
    audioEngine.clearLoop();
    setHasLoop(false);
    setIsLoopPlaying(false);
    setLoopLayers(0);
    setLoopBarLength(0);
  }, [setHasLoop, setIsLoopPlaying, setLoopLayers, setLoopBarLength]);

  const btnClass = "px-2 py-0.5 text-[10px] font-bold rounded-sm border transition-colors";
  const btnActive = "border-[#40b0b0] text-[#40b0b0] bg-[#40b0b0]/10";
  const btnInactive = "border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]";
  const actionBtn = "flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#40b0b0] hover:text-[#40b0b0] transition-colors";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={handlePlay}
          className="flex items-center gap-2 px-3 py-1.5 rounded-sm border font-bold text-xs uppercase tracking-widest transition-colors border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]"
          style={isPlaying ? { borderColor: ACCENT, color: ACCENT, backgroundColor: `${ACCENT}15` } : {}}
          data-testid="button-seq-play"
        >
          {isPlaying ? <Square size={12} /> : <Play size={12} />}
          {isPlaying ? 'STOP' : 'PLAY'}
        </button>

        <button
          onClick={handleStepRecord}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-sm border font-bold text-xs uppercase tracking-widest transition-colors ${
            isStepRecording
              ? 'border-[#cc3333] text-[#cc3333] bg-[#cc3333]/10 animate-pulse'
              : 'border-[#3a332c] text-[#9a8e7e] hover:border-[#cc3333]/60 hover:text-[#cc3333]'
          }`}
          data-testid="button-step-rec"
        >
          <Circle size={10} fill={isStepRecording ? '#cc3333' : 'none'} />
          REC
        </button>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase text-[#9a8e7e] tracking-widest">BPM</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={bpmInput}
            onChange={(e) => setBpmInput(e.target.value)}
            onBlur={commitBpm}
            onKeyDown={(e) => { if (e.key === 'Enter') { commitBpm(); (e.target as HTMLInputElement).blur(); } }}
            className="w-14 bg-[#1a1714] border border-[#3a332c] text-center text-sm rounded-sm px-1 py-0.5 text-[#e8dcc8] outline-none focus:border-[#40b0b0]"
            data-testid="input-bpm"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase text-[#9a8e7e] tracking-widest">Sw</span>
          <input
            type="range"
            value={swing}
            onChange={(e) => setSwing(Number(e.target.value))}
            min={0} max={1} step={0.05}
            className="w-12 accent-[#40b0b0]"
            data-testid="input-swing"
          />
          <span className="text-[9px] text-[#40b0b0] w-6">{Math.round(swing * 100)}%</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-0.5">
          <span className="text-[9px] uppercase text-[#5a4e40] tracking-widest mr-1">Key</span>
          {NOTE_NAMES.map((name, i) => (
            <button
              key={name}
              onClick={() => setScaleRoot(i)}
              className={`${btnClass} ${scaleRoot === i ? btnActive : btnInactive} ${name.includes('#') ? 'px-1' : 'px-1.5'}`}
              data-testid={`button-root-${name}`}
            >
              {name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5">
          <span className="text-[9px] uppercase text-[#5a4e40] tracking-widest mr-1">Scale</span>
          {Object.entries(SCALE_LABELS).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setScaleType(key)}
              className={`${btnClass} ${scaleType === key ? btnActive : btnInactive}`}
              data-testid={`button-scale-${key}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5">
          <span className="text-[9px] uppercase text-[#5a4e40] tracking-widest mr-1">Len</span>
          {[1, 2, 4, 8].map((len) => (
            <button
              key={len}
              onClick={() => setDefaultNoteLength(len)}
              className={`${btnClass} ${defaultNoteLength === len ? btnActive : btnInactive}`}
              data-testid={`button-len-${len}`}
            >
              {len}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 ml-auto">
          <button
            onClick={() => setPianoRollOctave(pianoRollOctave - 1)}
            className={`${btnClass} ${btnInactive}`}
            data-testid="button-pr-oct-down"
          >
            <ChevronDown size={10} />
          </button>
          <span className="text-[9px] text-[#9a8e7e] font-bold w-6 text-center">C{pianoRollOctave}</span>
          <button
            onClick={() => setPianoRollOctave(pianoRollOctave + 1)}
            className={`${btnClass} ${btnInactive}`}
            data-testid="button-pr-oct-up"
          >
            <ChevronUp size={10} />
          </button>
        </div>
      </div>

      <PianoRoll totalSteps={steps.length} />

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={randomizePattern} className={actionBtn} data-testid="button-randomize-pattern">
          <Dices size={12} /> Pattern
        </button>
        <button onClick={randomizeRhythm} className={actionBtn} data-testid="button-randomize-rhythm">
          <Dices size={12} /> Rhythm
        </button>
        <button onClick={randomizeNotes} className={actionBtn} data-testid="button-randomize-notes">
          <Music size={12} /> Notes
        </button>
        <button
          onClick={clearPattern}
          className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest rounded-sm border border-[#3a332c] text-[#9a8e7e] hover:border-[#cc3333]/50 hover:text-[#cc3333] transition-colors"
          data-testid="button-clear-pattern"
        >
          <Trash2 size={12} /> Clear
        </button>

        <div className="flex items-center gap-1 ml-auto">
          <span className="text-[9px] uppercase text-[#5a4e40] tracking-widest mr-0.5">Transpose</span>
          <button
            onClick={() => shiftAllNotes(-12)}
            className={actionBtn}
            data-testid="button-transpose-oct-down"
          >
            <ChevronDown size={12} /> Oct
          </button>
          <button
            onClick={() => shiftAllNotes(-1)}
            className={actionBtn}
            data-testid="button-transpose-semi-down"
          >
            <ChevronDown size={10} />
          </button>
          <button
            onClick={() => shiftAllNotes(1)}
            className={actionBtn}
            data-testid="button-transpose-semi-up"
          >
            <ChevronUp size={10} />
          </button>
          <button
            onClick={() => shiftAllNotes(12)}
            className={actionBtn}
            data-testid="button-transpose-oct-up"
          >
            <ChevronUp size={12} /> Oct
          </button>
        </div>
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
            {isLoopRecording ? 'REC...' : hasLoop ? 'Overdub' : 'Record'}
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
