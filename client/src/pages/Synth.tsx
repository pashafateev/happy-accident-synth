import { useEffect, useState, useRef, useCallback } from "react";
import { useSynthStore, type Patch as SynthPatch, type DiceMode } from "../store/synthStore";
import { useSequencerStore, freqToMidi } from "../store/sequencerStore";
import { audioEngine } from "../engine/AudioEngine";
import { Knob } from "../components/Knob";
import { ModMatrix } from "../components/ModMatrix";
import { Sequencer } from "../components/Sequencer";
import { Dices, Play, Square, Circle, Save, FolderOpen, Trash2, X, Usb, ChevronLeft, ChevronRight, ChevronDown, OctagonX } from "lucide-react";
import { audioBufferToWav } from "../utils/wavExport";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

interface SavedPatch {
  id: string;
  name: string;
  data: SynthPatch;
  createdAt: string;
}

const DICE_LABELS: Record<DiceMode, string> = {
  conservative: 'SAFE',
  moderate: 'MOD',
  chaotic: 'CHAOS',
  percussive: 'PERC',
  havoc: 'HAVOC',
};

const DICE_COLORS: Record<DiceMode, string> = {
  conservative: 'text-[#6cba6c] border-[#6cba6c]/50',
  moderate: 'text-[#e8a030] border-[#e8a030]/50',
  chaotic: 'text-[#cc3333] border-[#cc3333]/50',
  percussive: 'text-[#cc66aa] border-[#cc66aa]/50',
  havoc: 'text-[#ff2222] border-[#ff2222]/50',
};

const DICE_GLOW: Record<DiceMode, string> = {
  conservative: '#6cba6c',
  moderate: '#e8a030',
  chaotic: '#cc3333',
  percussive: '#cc66aa',
  havoc: '#ff2222',
};

export default function Synth() {
  const patch = useSynthStore(state => state.patch);
  const setParam = useSynthStore(state => state.setParam);
  const setPatch = useSynthStore(state => state.setPatch);
  const randomizeAll = useSynthStore(state => state.randomizeAll);
  const randomizeModule = useSynthStore(state => state.randomizeModule);
  const diceMode = useSynthStore(state => state.diceMode);
  const setDiceMode = useSynthStore(state => state.setDiceMode);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeNote, setActiveNote] = useState<number | null>(null);
  const [isAudioInitialized, setIsAudioInitialized] = useState(false);
  
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRandomizing, setIsRandomizing] = useState(false);
  const randomizeAnimKey = useRef(0);
  const maxRecordingTimeout = useRef<number | null>(null);
  
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  const [patchName, setPatchName] = useState("");
  const [midiConnected, setMidiConnected] = useState(false);
  const [keyboardOctave, setKeyboardOctave] = useState(4);
  const [isFlipped, setIsFlipped] = useState(false);
  const [seqSectionOpen, setSeqSectionOpen] = useState(true);
  const lastRecordedStepRef = useRef(-1);
  const [oscSectionOpen, setOscSectionOpen] = useState(false);
  const [fxSectionOpen, setFxSectionOpen] = useState(false);

  const { data: savedPatches = [] } = useQuery<SavedPatch[]>({
    queryKey: ["/api/patches"],
    queryFn: async () => {
      const res = await fetch("/api/patches");
      if (!res.ok) throw new Error("Failed to fetch patches");
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (body: { name: string; data: SynthPatch }) => {
      const res = await fetch("/api/patches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to save patch");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/patches"] });
      toast({ title: "Patch Saved" });
      setShowSaveDialog(false);
      setPatchName("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/patches/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete patch");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/patches"] });
      toast({ title: "Patch Deleted" });
    },
  });

  useEffect(() => {
    if (isAudioInitialized) {
      audioEngine.updatePatch(patch);
    }
  }, [patch, isAudioInitialized]);

  const handleStartAudio = useCallback(() => {
    if (!isAudioInitialized) {
      audioEngine.init();
      audioEngine.updatePatch(patch);
      setIsAudioInitialized(true);
    }
  }, [isAudioInitialized, patch]);

  // MIDI setup
  useEffect(() => {
    audioEngine.onMidiNote = (note, _velocity, isOn) => {
      handleStartAudio();
      const freq = audioEngine.midiNoteToFreq(note);
      if (isOn) {
        setActiveNote(freq);
        audioEngine.noteOn(freq);
        setIsPlaying(true);
        tryStepRecord(note);
      } else {
        setActiveNote(null);
        audioEngine.noteOff();
        setIsPlaying(false);
      }
    };
    return () => { audioEngine.onMidiNote = null; };
  }, [handleStartAudio]);

  // Keyboard shortcuts
  useEffect(() => {
    const semitones = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const kbKeys = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k'];
    const getKeyFreq = (semitone: number) => 440 * Math.pow(2, (semitone - 9 + (keyboardOctave - 4) * 12) / 12);
    
    const keyMap: Record<string, number> = {};
    kbKeys.forEach((k, i) => { keyMap[k] = getKeyFreq(semitones[i]); });
    
    const activeKeys = new Set<string>();
    
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const key = e.key.toLowerCase();
      if (key === 'z') { setKeyboardOctave(o => Math.max(1, o - 1)); return; }
      if (key === 'x') { setKeyboardOctave(o => Math.min(7, o + 1)); return; }
      if (keyMap[key] && !activeKeys.has(key)) {
        activeKeys.add(key);
        handleStartAudio();
        const freq = keyMap[key];
        setActiveNote(freq);
        audioEngine.noteOn(freq);
        setIsPlaying(true);
        tryStepRecord(freqToMidi(freq));
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (keyMap[key]) {
        activeKeys.delete(key);
        if (activeKeys.size === 0) {
          setActiveNote(null);
          audioEngine.noteOff();
          setIsPlaying(false);
        }
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [handleStartAudio, keyboardOctave]);

  const handleConnectMidi = async () => {
    handleStartAudio();
    const ok = await audioEngine.initMidi();
    setMidiConnected(ok);
    toast({ title: ok ? "MIDI Connected" : "MIDI Not Available" });
  };

  const handleHold = () => {
    handleStartAudio();
    if (isPlaying) {
      audioEngine.noteOff();
      setIsPlaying(false);
    } else {
      audioEngine.noteOn();
      setIsPlaying(true);
    }
  };
  
  const handleKeyPlay = (freq: number) => {
    handleStartAudio();
    setActiveNote(freq);
    audioEngine.noteOn(freq);
    setIsPlaying(true);
    tryStepRecord(freqToMidi(freq));
  };
  
  const handleKeyStop = () => {
    if (!isPlaying) return;
    setActiveNote(null);
    audioEngine.noteOff();
    setIsPlaying(false);
  };

  const tryStepRecord = (midiNote: number) => {
    const seqState = useSequencerStore.getState();
    if (!seqState.isStepRecording || !seqState.isPlaying) return;
    const step = seqState.currentStep;
    if (step < 0 || step === lastRecordedStepRef.current) return;
    if (step < lastRecordedStepRef.current) {
      lastRecordedStepRef.current = -1;
    }
    lastRecordedStepRef.current = step;
    seqState.recordNoteAtStep(step, midiNote);
  };

  const handleToggleRecord = async () => {
    handleStartAudio();
    if (isRecording) {
      setIsRecording(false);
      setIsProcessing(true);
      if (maxRecordingTimeout.current) clearTimeout(maxRecordingTimeout.current);
      
      try {
        const blob = await audioEngine.stopRecording();
        const arrayBuffer = await blob.arrayBuffer();
        let finalBlob = blob;
        let extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
        try {
          const ctx = audioEngine.ctx!;
          const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
          const wavBuffer = audioBufferToWav(audioBuffer);
          finalBlob = new Blob([wavBuffer], { type: 'audio/wav' });
          extension = 'wav';
        } catch {
          toast({ title: "WAV Conversion Failed", description: `Falling back to ${extension.toUpperCase()}.`, variant: "destructive" });
        }
        const url = URL.createObjectURL(finalBlob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `semimod-patch-${new Date().getTime()}.${extension}`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
      } catch (err) {
        console.error("Recording error:", err);
        toast({ title: "Recording Error", variant: "destructive" });
      }
      setIsProcessing(false);
    } else {
      setIsRecording(true);
      audioEngine.startRecording();
      maxRecordingTimeout.current = window.setTimeout(() => { handleToggleRecord(); }, 30000);
    }
  };

  const handleSavePatch = () => {
    if (!patchName.trim()) return;
    saveMutation.mutate({ name: patchName.trim(), data: patch });
  };

  const handleLoadPatch = (saved: SavedPatch) => {
    setPatch(saved.data as SynthPatch);
    setShowLoadDialog(false);
    toast({ title: `Loaded "${saved.name}"` });
  };

  const cycleDiceMode = () => {
    const modes: DiceMode[] = ['conservative', 'moderate', 'chaotic', 'percussive', 'havoc'];
    const idx = modes.indexOf(diceMode);
    setDiceMode(modes[(idx + 1) % modes.length]);
  };

  const handleRandomize = useCallback(() => {
    randomizeAnimKey.current += 1;
    setIsRandomizing(true);
    randomizeAll();
    setTimeout(() => setIsRandomizing(false), 500);
  }, [randomizeAll]);

  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const kbLabels = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K'];
  const getFreq = (noteIndex: number, octave: number) => 440 * Math.pow(2, (noteIndex - 9 + (octave - 4) * 12) / 12);
  
  const keys = [
    ...noteNames.map((name, i) => ({
      note: `${name}${keyboardOctave}`,
      freq: getFreq(i, keyboardOctave),
      isBlack: name.includes('#'),
      kb: kbLabels[i],
    })),
    { note: `C${keyboardOctave + 1}`, freq: getFreq(0, keyboardOctave + 1), isBlack: false, kb: kbLabels[12] },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" onClick={handleStartAudio}>
      <div className="wood-grain h-3 w-full"></div>
      <header className="px-3 md:px-8 py-2 md:py-3 bg-[#2a2520] border-b border-[#3a332c]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-3 h-3 rounded-full bg-[#cc3333] led-glow text-[#cc3333]"></div>
            <h1 className="text-sm font-bold tracking-[0.3em] uppercase text-[#e8dcc8] hidden md:block" data-testid="text-app-title">SemiMod</h1>
          </div>
          <div className="flex gap-1.5 items-center">
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                audioEngine.noteOff();
                audioEngine.stopSequencer();
                audioEngine.stopLoop();
                audioEngine.silenceMaster();
                const seqStore = useSequencerStore.getState();
                seqStore.setIsPlaying(false);
                seqStore.setCurrentStep(-1);
                seqStore.setIsLoopPlaying(false);
                seqStore.setIsLoopRecording(false);
              }}
              className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#3a332c] text-[#cc3333] hover:bg-[#cc3333] hover:text-[#1a1714] transition-colors touch-manipulation"
              data-testid="button-panic"
              title="Stop all sound"
            >
              <OctagonX size={18} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setIsFlipped(!isFlipped); }}
              className="flex items-center gap-1.5 h-9 px-3 rounded-sm transition-colors bg-[#3a332c] hover:bg-[#4a3f35] border border-[#4a3f35]"
              data-testid="button-flip"
              title={isFlipped ? 'Show Synth' : 'Show Mod Matrix'}
            >
              <span className={`text-[10px] font-bold tracking-wider uppercase ${!isFlipped ? 'text-[#e8a030]' : 'text-[#6a5f52]'}`}>SYNTH</span>
              <div className="w-6 h-3 bg-[#1a1714] rounded-full relative">
                <div className={`absolute top-0.5 w-2 h-2 rounded-full transition-all duration-200 ${isFlipped ? 'left-3.5 bg-[#e8a030]' : 'left-0.5 bg-[#9a8e7e]'}`}></div>
              </div>
              <span className={`text-[10px] font-bold tracking-wider uppercase ${isFlipped ? 'text-[#e8a030]' : 'text-[#6a5f52]'}`}>MOD</span>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleConnectMidi(); }}
              className={`flex items-center justify-center w-9 h-9 rounded-sm transition-colors ${midiConnected ? 'bg-[#6cba6c] text-[#1a1714]' : 'bg-[#3a332c] text-[#9a8e7e] hover:text-[#e8dcc8] hover:bg-[#4a3f35]'}`}
              data-testid="button-midi"
              title="MIDI"
            >
              <Usb size={18} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setShowSaveDialog(true); }}
              className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#3a332c] text-[#9a8e7e] hover:text-[#e8dcc8] hover:bg-[#4a3f35] transition-colors"
              data-testid="button-save-patch"
              title="Save"
            >
              <Save size={18} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setShowLoadDialog(true); }}
              className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#3a332c] text-[#9a8e7e] hover:text-[#e8dcc8] hover:bg-[#4a3f35] transition-colors"
              data-testid="button-load-patch"
              title="Load"
            >
              <FolderOpen size={18} />
            </button>
            <button 
              onClick={handleToggleRecord}
              disabled={isProcessing}
              className={`flex items-center justify-center w-9 h-9 rounded-sm transition-colors ${isRecording ? 'bg-[#cc3333] text-white animate-pulse' : 'bg-[#3a332c] text-[#9a8e7e] hover:text-[#e8dcc8] hover:bg-[#4a3f35]'} ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
              data-testid="button-record"
              title={isProcessing ? 'Processing' : isRecording ? 'Stop' : 'Record'}
            >
              {isProcessing ? <div className="w-4 h-4 border-2 border-[#e8a030] border-t-transparent rounded-full animate-spin"></div> : isRecording ? <Square size={16} className="fill-white" /> : <Circle size={16} className="text-[#cc3333] fill-[#cc3333]" />}
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6" style={{ perspective: '2000px' }}>
        <div
          className="relative w-full transition-transform duration-700 ease-in-out"
          style={{
            transformStyle: 'preserve-3d',
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          {/* FRONT FACE */}
          <main
            className="flex flex-col gap-4 w-full"
            style={{ backfaceVisibility: 'hidden', visibility: isFlipped ? 'hidden' : 'visible' }}
          >
        {/* Randomize + Mixer (always visible) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            className={`bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col justify-center items-center gap-3 panel-groove group hover:border-[#e8a030]/50 transition-colors cursor-pointer relative overflow-hidden ${isRandomizing ? 'animate-randomize-border' : ''}`}
            style={{ '--randomize-color': DICE_GLOW[diceMode] } as React.CSSProperties}
            onClick={handleRandomize}
            data-testid="button-randomize-all"
          >
            <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(circle at center, ${DICE_GLOW[diceMode]}30 0%, transparent 70%)` }}>
              {isRandomizing && <div className="absolute inset-0 animate-randomize-flash" style={{ background: `radial-gradient(circle at center, ${DICE_GLOW[diceMode]}40 0%, transparent 70%)` }} />}
            </div>
            <div className="flex items-center gap-3 text-xl font-bold tracking-[0.2em] text-[#e8a030] transition-all relative z-10">
              <Dices size={28} className={isRandomizing ? 'animate-dice-spin' : ''} key={randomizeAnimKey.current} />
              <span className={isRandomizing ? 'animate-slot-scramble' : ''} key={`txt-${randomizeAnimKey.current}`}>RANDOMIZE</span>
            </div>
            <button 
              onClick={(e) => { e.stopPropagation(); cycleDiceMode(); }}
              className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-sm border transition-colors relative z-10 ${DICE_COLORS[diceMode]}`}
              data-testid="button-dice-mode"
            >
              {DICE_LABELS[diceMode]}
            </button>
          </div>
          
          <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex gap-4 panel-groove">
            <div className="flex flex-col gap-2 flex-1">
              <h3 className="text-[10px] uppercase text-[#9a8e7e] font-bold tracking-[0.2em] mb-1">Mixer</h3>
              <div className="flex gap-2 justify-between">
                <Knob label="O1" value={patch.mixer.osc1Level} min={0} max={1} onChange={(v) => setParam('mixer', 'osc1Level', v)} format={(v) => v.toFixed(2)} />
                <Knob label="O2" value={patch.mixer.osc2Level} min={0} max={1} onChange={(v) => setParam('mixer', 'osc2Level', v)} format={(v) => v.toFixed(2)} />
                <Knob label="Nse" value={patch.mixer.noiseLevel} min={0} max={1} onChange={(v) => setParam('mixer', 'noiseLevel', v)} format={(v) => v.toFixed(2)} />
              </div>
            </div>
            <div className="w-px bg-[#3a332c] my-2"></div>
            <div className="flex flex-col gap-2 justify-center px-2">
              <h3 className="text-[10px] uppercase text-[#9a8e7e] font-bold tracking-[0.2em] mb-1 text-center">Master</h3>
              <Knob label="Vol" value={patch.master.volume} min={0} max={1} onChange={(v) => setParam('master', 'volume', v)} format={(v) => v.toFixed(2)} />
            </div>
          </div>
        </div>

        {/* Keyboard (always visible) */}
        <div className="bg-card border border-[#3a332c] rounded-sm p-4 panel-groove">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-xs font-bold uppercase text-[#9a8e7e] tracking-[0.2em]">Trigger <span className="text-[10px] text-[#9a8e7e]/50 ml-2">Keys: A-K</span></h3>
            <button 
              onClick={handleHold}
              className={`flex items-center gap-2 px-4 py-2 rounded-sm text-xs font-bold transition-all ${isPlaying ? 'bg-[#e8a030] text-[#1a1714]' : 'bg-[#1a1714] text-[#e8a030] border border-[#e8a030]/50'}`}
              data-testid="button-hold-note"
            >
              {isPlaying ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              HOLD
            </button>
          </div>
          
          <div className="flex items-center gap-2 mb-2">
            <button
              onClick={() => setKeyboardOctave(o => Math.max(1, o - 1))}
              disabled={keyboardOctave <= 1}
              className="flex items-center justify-center w-8 h-8 rounded-sm bg-[#3a332c] text-[#9a8e7e] hover:text-[#e8dcc8] hover:bg-[#4a3f35] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              data-testid="button-octave-down"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-mono text-[#e8a030] uppercase tracking-wider min-w-[60px] text-center" data-testid="text-octave">OCT {keyboardOctave}</span>
            <button
              onClick={() => setKeyboardOctave(o => Math.min(7, o + 1))}
              disabled={keyboardOctave >= 7}
              className="flex items-center justify-center w-8 h-8 rounded-sm bg-[#3a332c] text-[#9a8e7e] hover:text-[#e8dcc8] hover:bg-[#4a3f35] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              data-testid="button-octave-up"
            >
              <ChevronRight size={16} />
            </button>
            <span className="text-[9px] font-mono text-[#9a8e7e]/50 ml-2 hidden md:inline">Z/X to shift</span>
          </div>

          <div className="relative h-28 flex select-none touch-none bg-[#1a1714] rounded-sm border border-[#3a332c] p-1">
            <div className="flex w-full h-full gap-[2px]">
              {keys.filter(k => !k.isBlack).map((k) => (
                <div key={k.note} onPointerDown={() => handleKeyPlay(k.freq)} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`flex-1 rounded-sm flex flex-col items-center justify-end pb-1 text-[10px] font-mono transition-colors cursor-pointer ${activeNote === k.freq ? 'bg-[#e8a030] text-[#1a1714]' : 'bg-[#e8dcc8] text-[#5a4e40] hover:bg-[#d8ccb8]'}`} data-testid={`key-${k.note}`}>
                  <span className="text-[8px] opacity-40">{k.kb}</span>
                  <span>{k.note}</span>
                </div>
              ))}
            </div>
            
            <div className="absolute top-1 left-1 right-1 h-3/5 flex pointer-events-none gap-[2px]">
              {keys.filter(k => !k.isBlack).map((k, i) => {
                const blackKey = keys.find(bk => bk.isBlack && keys.indexOf(bk) === keys.indexOf(k) + 1);
                return (
                  <div key={k.note} className="flex-1 relative">
                    {blackKey && (
                      <div onPointerDown={(e) => { e.stopPropagation(); handleKeyPlay(blackKey.freq); }} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`absolute -right-[20%] w-[40%] h-full rounded-sm shadow-md z-10 pointer-events-auto cursor-pointer ${activeNote === blackKey.freq ? 'bg-[#e8a030]' : 'bg-[#1a1714] hover:bg-[#2a2520] border border-[#3a332c]'}`} data-testid={`key-${blackKey.note.replace('#', 's')}`}></div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Collapsible: Sequencer & Loop */}
        <div className="border border-[#3a332c] rounded-sm overflow-hidden">
          <button
            onClick={() => setSeqSectionOpen(!seqSectionOpen)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-[#2a2520] hover:bg-[#322c26] transition-colors"
            data-testid="button-toggle-seq-section"
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#40b0b0]">Sequencer & Loop</span>
            <ChevronDown size={16} className={`text-[#40b0b0] transition-transform duration-300 ${seqSectionOpen ? 'rotate-180' : ''}`} />
          </button>
          <div
            className="transition-all duration-300 ease-in-out"
            style={{ maxHeight: seqSectionOpen ? '2000px' : '0px', opacity: seqSectionOpen ? 1 : 0, overflow: seqSectionOpen ? 'visible' : 'hidden' }}
          >
            <div className="p-3">
              <Sequencer />
            </div>
          </div>
        </div>

        {/* Collapsible: Oscillators & Filter */}
        <div className="border border-[#3a332c] rounded-sm overflow-hidden">
          <button
            onClick={() => setOscSectionOpen(!oscSectionOpen)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-[#2a2520] hover:bg-[#322c26] transition-colors"
            data-testid="button-toggle-osc-section"
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#e8a030]">Oscillators & Filter</span>
            <ChevronDown size={16} className={`text-[#e8a030] transition-transform duration-300 ${oscSectionOpen ? 'rotate-180' : ''}`} />
          </button>
          <div
            className="transition-all duration-300 ease-in-out"
            style={{ maxHeight: oscSectionOpen ? '2000px' : '0px', opacity: oscSectionOpen ? 1 : 0, overflow: oscSectionOpen ? 'visible' : 'hidden' }}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-3">
              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-osc1">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#e8a030]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">OSC 1</h2>
                  <button onClick={() => randomizeModule('osc1')} className="text-[#9a8e7e] hover:text-[#e8a030] transition-colors" data-testid="button-randomize-osc1"><Dices size={14} /></button>
                </div>
                <div className="flex justify-between gap-1">
                  {['sine', 'square', 'sawtooth', 'triangle'].map(t => (
                    <button key={t} onClick={() => setParam('osc1', 'type', t as any)} className={`flex-1 py-1 text-[10px] uppercase rounded-sm border ${patch.osc1.type === t ? 'border-[#e8a030] text-[#e8a030] bg-[#e8a030]/10' : 'border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]'}`} data-testid={`button-osc1-${t}`}>{t.slice(0,3)}</button>
                  ))}
                </div>
                <div className="flex justify-around">
                  <Knob label="Freq" value={patch.osc1.frequency} min={20} max={2000} onChange={(v) => setParam('osc1', 'frequency', v)} format={(v) => `${Math.round(v)} Hz`} />
                  <Knob label="Detune" value={patch.osc1.detune} min={-50} max={50} onChange={(v) => setParam('osc1', 'detune', v)} format={(v) => `${Math.round(v)} ct`} />
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-osc2">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#e8a030]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">OSC 2</h2>
                  <button onClick={() => randomizeModule('osc2')} className="text-[#9a8e7e] hover:text-[#e8a030] transition-colors" data-testid="button-randomize-osc2"><Dices size={14} /></button>
                </div>
                <div className="flex justify-between gap-1">
                  {['sine', 'square', 'sawtooth', 'triangle'].map(t => (
                    <button key={t} onClick={() => setParam('osc2', 'type', t as any)} className={`flex-1 py-1 text-[10px] uppercase rounded-sm border ${patch.osc2.type === t ? 'border-[#e8a030] text-[#e8a030] bg-[#e8a030]/10' : 'border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]'}`} data-testid={`button-osc2-${t}`}>{t.slice(0,3)}</button>
                  ))}
                </div>
                <div className="flex justify-around">
                  <Knob label="Freq" value={patch.osc2.frequency} min={20} max={2000} onChange={(v) => setParam('osc2', 'frequency', v)} format={(v) => `${Math.round(v)} Hz`} />
                  <Knob label="Octave" value={patch.osc2.octave} min={-2} max={2} onChange={(v) => setParam('osc2', 'octave', Math.round(v))} format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`} />
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-pitchenv">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#e8a030]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Pitch Env</h2>
                </div>
                <div className="flex justify-around">
                  <Knob label="Amount" value={patch.pitchEnv?.amount ?? 0} min={0} max={8} onChange={(v) => setParam('pitchEnv', 'amount', v)} format={(v) => `${v.toFixed(1)}×`} />
                  <Knob label="Decay" value={patch.pitchEnv?.decay ?? 0.05} min={0.001} max={0.5} onChange={(v) => setParam('pitchEnv', 'decay', v)} format={(v) => `${(v * 1000).toFixed(0)}ms`} />
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-filter">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#cc8833]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Filter</h2>
                  <button onClick={() => randomizeModule('filter')} className="text-[#9a8e7e] hover:text-[#cc8833] transition-colors" data-testid="button-randomize-filter"><Dices size={14} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Knob label="Cutoff" value={patch.filter.cutoff} min={20} max={10000} onChange={(v) => setParam('filter', 'cutoff', v)} format={(v) => `${Math.round(v)}`} color="#cc8833" />
                  <Knob label="Reso" value={patch.filter.resonance} min={0} max={20} onChange={(v) => setParam('filter', 'resonance', v)} format={(v) => v.toFixed(1)} color="#cc8833" />
                  <Knob label="Env" value={patch.filter.envAmount} min={-1} max={1} onChange={(v) => setParam('filter', 'envAmount', v)} format={(v) => v.toFixed(2)} color="#cc8833" />
                  <div className="flex flex-col justify-end">
                    <select className="bg-[#1a1714] border border-[#3a332c] text-[10px] uppercase p-1 rounded-sm text-[#cc8833] w-full outline-none" value={patch.filter.type} onChange={(e) => setParam('filter', 'type', e.target.value as any)} data-testid="select-filter-type">
                      <option value="lowpass">LPF</option>
                      <option value="highpass">HPF</option>
                      <option value="bandpass">BPF</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-ampenv">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#cc3333]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Amp Env</h2>
                  <button onClick={() => randomizeModule('ampEnv')} className="text-[#9a8e7e] hover:text-[#cc3333] transition-colors" data-testid="button-randomize-ampenv"><Dices size={14} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Knob label="A" value={patch.ampEnv.attack} min={0} max={2} onChange={(v) => setParam('ampEnv', 'attack', v)} format={(v) => `${v.toFixed(2)}s`} color="#cc3333" />
                  <Knob label="D" value={patch.ampEnv.decay} min={0} max={2} onChange={(v) => setParam('ampEnv', 'decay', v)} format={(v) => `${v.toFixed(2)}s`} color="#cc3333" />
                  <Knob label="S" value={patch.ampEnv.sustain} min={0} max={1} onChange={(v) => setParam('ampEnv', 'sustain', v)} format={(v) => v.toFixed(2)} color="#cc3333" />
                  <Knob label="R" value={patch.ampEnv.release} min={0.01} max={5} onChange={(v) => setParam('ampEnv', 'release', v)} format={(v) => `${v.toFixed(2)}s`} color="#cc3333" />
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-delay">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#7a6aaa]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Delay</h2>
                  <button onClick={() => randomizeModule('delay')} className="text-[#9a8e7e] hover:text-[#7a6aaa] transition-colors" data-testid="button-randomize-delay"><Dices size={14} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Knob label="Time" value={patch.delay.time} min={0} max={1.5} onChange={(v) => setParam('delay', 'time', v)} format={(v) => `${v.toFixed(2)}s`} color="#7a6aaa" />
                  <Knob label="Fdbk" value={patch.delay.feedback} min={0} max={0.9} onChange={(v) => setParam('delay', 'feedback', v)} format={(v) => v.toFixed(2)} color="#7a6aaa" />
                  <div className="col-span-2 flex justify-center">
                    <Knob label="Mix" value={patch.delay.mix} min={0} max={1} onChange={(v) => setParam('delay', 'mix', v)} format={(v) => v.toFixed(2)} color="#7a6aaa" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible: Effects */}
        <div className="border border-[#3a332c] rounded-sm overflow-hidden">
          <button
            onClick={() => setFxSectionOpen(!fxSectionOpen)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-[#2a2520] hover:bg-[#322c26] transition-colors"
            data-testid="button-toggle-fx-section"
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#e8a030]">Effects</span>
            <ChevronDown size={16} className={`text-[#e8a030] transition-transform duration-300 ${fxSectionOpen ? 'rotate-180' : ''}`} />
          </button>
          <div
            className="transition-all duration-300 ease-in-out"
            style={{ maxHeight: fxSectionOpen ? '2000px' : '0px', opacity: fxSectionOpen ? 1 : 0, overflow: fxSectionOpen ? 'visible' : 'hidden' }}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3">
              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-distortion">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#cc6633]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Distortion</h2>
                  <button onClick={() => randomizeModule('distortion')} className="text-[#9a8e7e] hover:text-[#cc6633] transition-colors" data-testid="button-randomize-distortion"><Dices size={14} /></button>
                </div>
                <div className="flex justify-around">
                  <Knob label="Drive" value={patch.distortion.amount} min={0} max={100} onChange={(v) => setParam('distortion', 'amount', v)} format={(v) => Math.round(v).toString()} color="#cc6633" />
                  <Knob label="Mix" value={patch.distortion.mix} min={0} max={1} onChange={(v) => setParam('distortion', 'mix', v)} format={(v) => v.toFixed(2)} color="#cc6633" />
                </div>
                <div className="flex flex-col gap-1.5 px-1">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] font-mono text-[#9a8e7e] uppercase tracking-wider">Character</span>
                    <span className="text-[9px] font-mono text-[#cc6633]" data-testid="text-distortion-character">
                      {patch.distortion.character <= 0.33 ? 'SATURATION' : patch.distortion.character <= 0.66 ? 'HEAVY' : 'OBLITERATE'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={patch.distortion.character}
                    onChange={(e) => setParam('distortion', 'character', parseFloat(e.target.value))}
                    className="w-full h-2 appearance-none bg-[#1a1714] rounded-sm cursor-pointer touch-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#cc6633] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#dd7744] [&::-webkit-slider-thumb]:shadow-[0_2px_4px_rgba(0,0,0,0.4)] [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:h-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#cc6633] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#dd7744]"
                    data-testid="slider-distortion-character"
                  />
                  <div className="flex justify-between text-[7px] font-mono text-[#9a8e7e]/40">
                    <span>SAT</span>
                    <span>HEAVY</span>
                    <span>OBLTR</span>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-bitcrusher">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#6cba6c]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Bitcrusher</h2>
                  <button onClick={() => randomizeModule('bitcrusher')} className="text-[#9a8e7e] hover:text-[#6cba6c] transition-colors" data-testid="button-randomize-bitcrusher"><Dices size={14} /></button>
                </div>
                <div className="flex justify-around">
                  <Knob label="Bits" value={patch.bitcrusher.bitDepth} min={1} max={16} onChange={(v) => setParam('bitcrusher', 'bitDepth', Math.round(v))} format={(v) => Math.round(v).toString()} color="#6cba6c" />
                  <Knob label="Crush" value={patch.bitcrusher.crush} min={1} max={40} onChange={(v) => setParam('bitcrusher', 'crush', Math.round(v))} format={(v) => `${Math.round(v)}x`} color="#6cba6c" />
                  <Knob label="Mix" value={patch.bitcrusher.mix} min={0} max={1} onChange={(v) => setParam('bitcrusher', 'mix', v)} format={(v) => v.toFixed(2)} color="#6cba6c" />
                </div>
              </div>

              <div className="bg-card border border-[#3a332c] rounded-sm p-4 flex flex-col gap-3 panel-groove relative" data-testid="module-reverb">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-[#5588aa]/40"></div>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold uppercase tracking-[0.2em] text-xs text-[#e8dcc8]">Reverb</h2>
                  <button onClick={() => randomizeModule('reverb')} className="text-[#9a8e7e] hover:text-[#5588aa] transition-colors" data-testid="button-randomize-reverb"><Dices size={14} /></button>
                </div>
                <div className="flex justify-around">
                  <Knob label="Decay" value={patch.reverb?.decay ?? 1.5} min={0.1} max={10} onChange={(v) => setParam('reverb', 'decay', v)} format={(v) => `${v.toFixed(1)}s`} color="#5588aa" />
                  <Knob label="Size" value={patch.reverb?.size ?? 0.5} min={0} max={1} onChange={(v) => setParam('reverb', 'size', v)} format={(v) => v.toFixed(2)} color="#5588aa" />
                  <Knob label="Mix" value={patch.reverb?.mix ?? 0} min={0} max={1} onChange={(v) => setParam('reverb', 'mix', v)} format={(v) => v.toFixed(2)} color="#5588aa" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

          {/* BACK FACE */}
          <div
            className="absolute top-0 left-0 w-full min-h-[500px] flex flex-col gap-4 bg-[#1a1714] p-4 rounded-sm border border-[#3a332c] panel-groove"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <ModMatrix />
          </div>
        </div>
      </div>

      {/* Save Dialog */}
      {showSaveDialog && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowSaveDialog(false)}>
          <div className="bg-[#2a2520] border border-[#3a332c] rounded-sm p-6 w-[400px] max-w-[90vw] panel-groove" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[#e8a030]">Save Patch</h2>
              <button onClick={() => setShowSaveDialog(false)} className="text-[#9a8e7e] hover:text-[#e8dcc8]" data-testid="button-close-save"><X size={16} /></button>
            </div>
            <input type="text" placeholder="Patch name..." value={patchName} onChange={(e) => setPatchName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSavePatch()} className="w-full bg-[#1a1714] border border-[#3a332c] rounded-sm px-3 py-2 text-sm text-[#e8dcc8] outline-none focus:border-[#e8a030]/50 mb-4" autoFocus data-testid="input-patch-name" />
            <button onClick={handleSavePatch} disabled={!patchName.trim() || saveMutation.isPending} className="w-full bg-[#e8a030] text-[#1a1714] py-2 rounded-sm text-sm font-bold uppercase tracking-[0.2em] hover:bg-[#d89020] disabled:opacity-50 disabled:cursor-not-allowed transition-colors" data-testid="button-confirm-save">{saveMutation.isPending ? 'SAVING...' : 'SAVE PATCH'}</button>
          </div>
        </div>
      )}

      {/* Load Dialog */}
      {showLoadDialog && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowLoadDialog(false)}>
          <div className="bg-card border border-border rounded-lg p-6 w-[450px] max-w-[90vw] max-h-[70vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-sm font-bold uppercase tracking-widest text-primary">Load Patch</h2>
              <button onClick={() => setShowLoadDialog(false)} className="text-muted-foreground hover:text-foreground" data-testid="button-close-load"><X size={16} /></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {savedPatches.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">No saved patches yet</p>
              ) : savedPatches.map((saved) => (
                <div key={saved.id} className="flex items-center justify-between bg-background border border-border rounded p-3 hover:border-primary/30 transition-colors group" data-testid={`patch-item-${saved.id}`}>
                  <button onClick={() => handleLoadPatch(saved)} className="flex-1 text-left" data-testid={`button-load-${saved.id}`}>
                    <div className="text-sm font-bold text-foreground">{saved.name}</div>
                    <div className="text-[10px] text-muted-foreground mt-1">{new Date(saved.createdAt).toLocaleDateString()} {new Date(saved.createdAt).toLocaleTimeString()}</div>
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(saved.id); }} className="text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100 ml-2" data-testid={`button-delete-${saved.id}`}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}