import { useEffect, useState, useRef } from "react";
import { useSynthStore } from "../store/synthStore";
import { audioEngine } from "../engine/AudioEngine";
import { Knob } from "../components/Knob";
import { Dices, Play, Square, Circle, Download } from "lucide-react";
import { audioBufferToWav } from "../utils/wavExport";
import { useToast } from "@/hooks/use-toast";

export default function Synth() {
  const patch = useSynthStore(state => state.patch);
  const setParam = useSynthStore(state => state.setParam);
  const randomizeAll = useSynthStore(state => state.randomizeAll);
  const randomizeModule = useSynthStore(state => state.randomizeModule);
  const { toast } = useToast();
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeNote, setActiveNote] = useState<number | null>(null);
  const [isAudioInitialized, setIsAudioInitialized] = useState(false);
  
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const maxRecordingTimeout = useRef<number | null>(null);

  useEffect(() => {
    if (isAudioInitialized) {
      audioEngine.updatePatch(patch);
    }
  }, [patch, isAudioInitialized]);

  const handleStartAudio = () => {
    if (!isAudioInitialized) {
      audioEngine.init();
      setIsAudioInitialized(true);
    }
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
  };
  
  const handleKeyStop = () => {
    if (!isPlaying) return;
    setActiveNote(null);
    audioEngine.noteOff();
    setIsPlaying(false);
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
          // Decode WebM audio via AudioContext
          const ctx = audioEngine.ctx!;
          const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
          
          // Convert to WAV
          const wavBuffer = audioBufferToWav(audioBuffer);
          finalBlob = new Blob([wavBuffer], { type: 'audio/wav' });
          extension = 'wav';
        } catch (decodeError) {
          console.warn('Failed to decode for WAV conversion, falling back to original format', decodeError);
          toast({
            title: "WAV Conversion Failed",
            description: `Falling back to ${extension.toUpperCase()} download.`,
            variant: "destructive"
          });
        }
        
        // Download
        const url = URL.createObjectURL(finalBlob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `semimod-patch-${new Date().getTime()}.${extension}`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 100);
      } catch (err) {
        console.error("Recording error:", err);
        toast({
          title: "Recording Error",
          description: "An error occurred while stopping the recording.",
          variant: "destructive"
        });
      }
      
      setIsProcessing(false);
    } else {
      setIsRecording(true);
      audioEngine.startRecording();
      // Auto-stop after 30 seconds
      maxRecordingTimeout.current = window.setTimeout(() => {
        handleToggleRecord();
      }, 30000);
    }
  };

  const keys = [
    { note: 'C4', freq: 261.63, isBlack: false },
    { note: 'C#4', freq: 277.18, isBlack: true },
    { note: 'D4', freq: 293.66, isBlack: false },
    { note: 'D#4', freq: 311.13, isBlack: true },
    { note: 'E4', freq: 329.63, isBlack: false },
    { note: 'F4', freq: 349.23, isBlack: false },
    { note: 'F#4', freq: 369.99, isBlack: true },
    { note: 'G4', freq: 392.00, isBlack: false },
    { note: 'G#4', freq: 415.30, isBlack: true },
    { note: 'A4', freq: 440.00, isBlack: false },
    { note: 'A#4', freq: 466.16, isBlack: true },
    { note: 'B4', freq: 493.88, isBlack: false },
    { note: 'C5', freq: 523.25, isBlack: false },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col p-4 md:p-8" onClick={handleStartAudio}>
      <header className="flex justify-between items-center mb-8 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center">
            <div className="w-4 h-4 rounded-full bg-background"></div>
          </div>
          <h1 className="text-2xl font-bold tracking-widest uppercase text-primary drop-shadow-[0_0_10px_rgba(0,240,255,0.5)]">SemiMod</h1>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={handleToggleRecord}
            disabled={isProcessing}
            className={`flex items-center gap-2 bg-card border px-4 py-2 rounded text-sm transition-colors ${
              isRecording 
                ? 'border-destructive text-destructive animate-pulse' 
                : 'border-border hover:border-primary/50 text-muted-foreground hover:text-foreground'
            } ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {isProcessing ? (
              <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
            ) : isRecording ? (
              <Square size={14} className="fill-destructive" />
            ) : (
              <Circle size={14} className="text-destructive fill-destructive" />
            )}
            {isProcessing ? 'PROCESSING...' : isRecording ? 'STOP RECORDING' : 'RECORD'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-6 max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          
          {/* OSC 1 */}
          <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-primary/20"></div>
            <div className="flex justify-between items-center">
              <h2 className="font-bold uppercase tracking-wider text-xs text-muted-foreground">OSC 1</h2>
              <button onClick={() => randomizeModule('osc1')} className="text-muted-foreground hover:text-primary transition-colors">
                <Dices size={16} />
              </button>
            </div>
            
            <div className="flex flex-col gap-4">
              <div className="flex justify-between gap-1">
                {['sine', 'square', 'sawtooth', 'triangle'].map(t => (
                  <button 
                    key={t}
                    onClick={() => setParam('osc1', 'type', t as any)}
                    className={`flex-1 py-1 text-[10px] uppercase rounded border ${patch.osc1.type === t ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-muted-foreground'}`}
                  >
                    {t.slice(0,3)}
                  </button>
                ))}
              </div>
              <div className="flex justify-around mt-2">
                <Knob 
                  label="Freq" 
                  value={patch.osc1.frequency} 
                  min={20} max={2000} 
                  onChange={(v) => setParam('osc1', 'frequency', v)} 
                  format={(v) => `${Math.round(v)} Hz`}
                />
                <Knob 
                  label="Detune" 
                  value={patch.osc1.detune} 
                  min={-50} max={50} 
                  onChange={(v) => setParam('osc1', 'detune', v)} 
                  format={(v) => `${Math.round(v)} ct`}
                />
              </div>
            </div>
          </div>

          {/* OSC 2 */}
          <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-primary/20"></div>
            <div className="flex justify-between items-center">
              <h2 className="font-bold uppercase tracking-wider text-xs text-muted-foreground">OSC 2</h2>
              <button onClick={() => randomizeModule('osc2')} className="text-muted-foreground hover:text-primary transition-colors">
                <Dices size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex justify-between gap-1">
                {['sine', 'square', 'sawtooth', 'triangle'].map(t => (
                  <button 
                    key={t}
                    onClick={() => setParam('osc2', 'type', t as any)}
                    className={`flex-1 py-1 text-[10px] uppercase rounded border ${patch.osc2.type === t ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-muted-foreground'}`}
                  >
                    {t.slice(0,3)}
                  </button>
                ))}
              </div>
              <div className="flex justify-around mt-2">
                <Knob 
                  label="Freq" 
                  value={patch.osc2.frequency} 
                  min={20} max={2000} 
                  onChange={(v) => setParam('osc2', 'frequency', v)} 
                  format={(v) => `${Math.round(v)} Hz`}
                />
                <Knob 
                  label="Octave" 
                  value={patch.osc2.octave} 
                  min={-2} max={2} 
                  onChange={(v) => setParam('osc2', 'octave', Math.round(v))} 
                  format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
                />
              </div>
            </div>
          </div>

          {/* FILTER */}
          <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-[#ffb347]/20"></div>
            <div className="flex justify-between items-center">
              <h2 className="font-bold uppercase tracking-wider text-xs text-muted-foreground">Filter</h2>
              <button onClick={() => randomizeModule('filter')} className="text-muted-foreground hover:text-[#ffb347] transition-colors">
                <Dices size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-0">
              <Knob 
                label="Cutoff" 
                value={patch.filter.cutoff} 
                min={20} max={10000} 
                onChange={(v) => setParam('filter', 'cutoff', v)} 
                format={(v) => `${Math.round(v)}`}
              />
              <Knob 
                label="Res" 
                value={patch.filter.resonance} 
                min={0} max={20} 
                onChange={(v) => setParam('filter', 'resonance', v)} 
                format={(v) => v.toFixed(1)}
              />
              <Knob 
                label="Env Mod" 
                value={patch.filter.envAmount} 
                min={-1} max={1} 
                onChange={(v) => setParam('filter', 'envAmount', v)} 
                format={(v) => v.toFixed(2)}
              />
              <div className="flex flex-col justify-end">
                <select 
                  className="bg-background border border-border text-[10px] uppercase p-1 rounded text-[#ffb347] w-full outline-none"
                  value={patch.filter.type}
                  onChange={(e) => setParam('filter', 'type', e.target.value as any)}
                >
                  <option value="lowpass">LPF</option>
                  <option value="highpass">HPF</option>
                  <option value="bandpass">BPF</option>
                </select>
              </div>
            </div>
          </div>

          {/* ENVELOPES */}
          <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-[#ff3366]/20"></div>
            <div className="flex justify-between items-center">
              <h2 className="font-bold uppercase tracking-wider text-xs text-muted-foreground">Amp Env</h2>
              <button onClick={() => randomizeModule('ampEnv')} className="text-muted-foreground hover:text-[#ff3366] transition-colors">
                <Dices size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-2 mt-0">
              <Knob label="A" value={patch.ampEnv.attack} min={0} max={2} onChange={(v) => setParam('ampEnv', 'attack', v)} format={(v) => `${v.toFixed(2)}s`} />
              <Knob label="D" value={patch.ampEnv.decay} min={0} max={2} onChange={(v) => setParam('ampEnv', 'decay', v)} format={(v) => `${v.toFixed(2)}s`} />
              <Knob label="S" value={patch.ampEnv.sustain} min={0} max={1} onChange={(v) => setParam('ampEnv', 'sustain', v)} format={(v) => v.toFixed(2)} />
              <Knob label="R" value={patch.ampEnv.release} min={0.01} max={5} onChange={(v) => setParam('ampEnv', 'release', v)} format={(v) => `${v.toFixed(2)}s`} />
            </div>
          </div>

          {/* EFFECTS */}
          <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-[#b45eff]/20"></div>
            <div className="flex justify-between items-center">
              <h2 className="font-bold uppercase tracking-wider text-xs text-muted-foreground">Delay</h2>
              <button onClick={() => randomizeModule('delay')} className="text-muted-foreground hover:text-[#b45eff] transition-colors">
                <Dices size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-2 mt-0">
              <Knob label="Time" value={patch.delay.time} min={0} max={1.5} onChange={(v) => setParam('delay', 'time', v)} format={(v) => `${v.toFixed(2)}s`} />
              <Knob label="Fdbk" value={patch.delay.feedback} min={0} max={0.9} onChange={(v) => setParam('delay', 'feedback', v)} format={(v) => v.toFixed(2)} />
              <div className="col-span-2 flex justify-center">
                <Knob label="Mix" value={patch.delay.mix} min={0} max={1} onChange={(v) => setParam('delay', 'mix', v)} format={(v) => v.toFixed(2)} />
              </div>
            </div>
          </div>

        </div>

        {/* Global Randomizer & Mixer */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="bg-card border border-border rounded-lg p-6 flex-1 flex flex-col justify-center items-center gap-4 group hover:border-primary/50 transition-colors cursor-pointer" onClick={randomizeAll}>
            <div className="flex items-center gap-3 text-2xl font-bold tracking-widest text-primary drop-shadow-[0_0_8px_rgba(0,240,255,0.3)] group-hover:drop-shadow-[0_0_15px_rgba(0,240,255,0.6)] transition-all">
              <Dices size={32} />
              RANDOMIZE ALL
            </div>
            <p className="text-muted-foreground text-[10px] uppercase tracking-widest">Generate new patch</p>
          </div>
          
          <div className="bg-card border border-border rounded-lg p-4 flex gap-6 md:min-w-[350px]">
            <div className="flex flex-col gap-2 flex-1">
              <h3 className="text-[10px] uppercase text-muted-foreground font-bold mb-1">Mixer</h3>
              <div className="flex gap-2 justify-between">
                <Knob label="O1" value={patch.mixer.osc1Level} min={0} max={1} onChange={(v) => setParam('mixer', 'osc1Level', v)} format={(v) => v.toFixed(2)} />
                <Knob label="O2" value={patch.mixer.osc2Level} min={0} max={1} onChange={(v) => setParam('mixer', 'osc2Level', v)} format={(v) => v.toFixed(2)} />
                <Knob label="Nse" value={patch.mixer.noiseLevel} min={0} max={1} onChange={(v) => setParam('mixer', 'noiseLevel', v)} format={(v) => v.toFixed(2)} />
              </div>
            </div>
            <div className="w-px bg-border my-2"></div>
            <div className="flex flex-col gap-2 justify-center px-4">
              <h3 className="text-[10px] uppercase text-muted-foreground font-bold mb-1 text-center">Master</h3>
              <Knob label="Vol" value={patch.master.volume} min={0} max={1} onChange={(v) => setParam('master', 'volume', v)} format={(v) => v.toFixed(2)} />
            </div>
          </div>
        </div>

        {/* Keyboard Area */}
        <div className="bg-card border border-border rounded-lg p-4 mt-auto">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-xs font-bold uppercase text-muted-foreground tracking-widest">Trigger</h3>
            <button 
              onClick={handleHold}
              className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-bold transition-all ${isPlaying ? 'bg-primary text-background drop-shadow-[0_0_10px_rgba(0,240,255,0.5)]' : 'bg-background text-primary border border-primary/50'}`}
            >
              {isPlaying ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              HOLD NOTE
            </button>
          </div>
          
          <div className="relative h-32 flex select-none touch-none bg-background rounded-md border border-border p-1">
            {/* White keys */}
            <div className="flex w-full h-full gap-[2px]">
              {keys.filter(k => !k.isBlack).map((k) => (
                <div 
                  key={k.note}
                  onPointerDown={() => handleKeyPlay(k.freq)}
                  onPointerUp={handleKeyStop}
                  onPointerLeave={handleKeyStop}
                  className={`flex-1 rounded flex items-end justify-center pb-2 text-[10px] font-mono transition-colors cursor-pointer ${activeNote === k.freq ? 'bg-primary text-background' : 'bg-[#1e2128] text-muted-foreground hover:bg-[#272a30]'}`}
                >
                  {k.note}
                </div>
              ))}
            </div>
            
            {/* Black keys overlaid */}
            <div className="absolute top-1 left-1 right-1 h-3/5 flex pointer-events-none gap-[2px]">
              <div className="flex-1 relative">
                <div onPointerDown={(e) => { e.stopPropagation(); handleKeyPlay(keys[1].freq); }} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`absolute -right-[20%] w-[40%] h-full rounded shadow-md z-10 pointer-events-auto cursor-pointer ${activeNote === keys[1].freq ? 'bg-primary' : 'bg-[#0f1115] hover:bg-[#15181e] border border-border'}`}></div>
              </div>
              <div className="flex-1 relative">
                <div onPointerDown={(e) => { e.stopPropagation(); handleKeyPlay(keys[3].freq); }} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`absolute -right-[20%] w-[40%] h-full rounded shadow-md z-10 pointer-events-auto cursor-pointer ${activeNote === keys[3].freq ? 'bg-primary' : 'bg-[#0f1115] hover:bg-[#15181e] border border-border'}`}></div>
              </div>
              <div className="flex-1 relative"></div>
              <div className="flex-1 relative">
                <div onPointerDown={(e) => { e.stopPropagation(); handleKeyPlay(keys[6].freq); }} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`absolute -right-[20%] w-[40%] h-full rounded shadow-md z-10 pointer-events-auto cursor-pointer ${activeNote === keys[6].freq ? 'bg-primary' : 'bg-[#0f1115] hover:bg-[#15181e] border border-border'}`}></div>
              </div>
              <div className="flex-1 relative">
                <div onPointerDown={(e) => { e.stopPropagation(); handleKeyPlay(keys[8].freq); }} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`absolute -right-[20%] w-[40%] h-full rounded shadow-md z-10 pointer-events-auto cursor-pointer ${activeNote === keys[8].freq ? 'bg-primary' : 'bg-[#0f1115] hover:bg-[#15181e] border border-border'}`}></div>
              </div>
              <div className="flex-1 relative">
                <div onPointerDown={(e) => { e.stopPropagation(); handleKeyPlay(keys[10].freq); }} onPointerUp={handleKeyStop} onPointerLeave={handleKeyStop} className={`absolute -right-[20%] w-[40%] h-full rounded shadow-md z-10 pointer-events-auto cursor-pointer ${activeNote === keys[10].freq ? 'bg-primary' : 'bg-[#0f1115] hover:bg-[#15181e] border border-border'}`}></div>
              </div>
              <div className="flex-1 relative"></div>
            </div>
          </div>
        </div>

      </main>
    </div>
  );
}