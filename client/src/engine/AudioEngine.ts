import { Patch, defaultPatch } from '../store/synthStore';

export class AudioEngine {
  ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  
  osc1: OscillatorNode | null = null;
  osc2: OscillatorNode | null = null;
  osc1Gain: GainNode | null = null;
  osc2Gain: GainNode | null = null;
  noise: AudioBufferSourceNode | null = null;
  noiseGain: GainNode | null = null;
  
  filter: BiquadFilterNode | null = null;
  delay: DelayNode | null = null;
  delayFeedback: GainNode | null = null;
  delayMix: GainNode | null = null;
  dryMix: GainNode | null = null;
  
  ampEnv: GainNode | null = null;
  
  mediaDestination: MediaStreamAudioDestinationNode | null = null;
  recorder: MediaRecorder | null = null;
  recordedChunks: Blob[] = [];
  
  currentPatch: Patch = defaultPatch;
  isPlaying = false;
  
  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    
    this.mediaDestination = this.ctx.createMediaStreamDestination();
    this.masterGain.connect(this.mediaDestination);
    
    this.filter = this.ctx.createBiquadFilter();
    this.ampEnv = this.ctx.createGain();
    this.ampEnv.gain.value = 0;
    
    this.delay = this.ctx.createDelay(2.0);
    this.delayFeedback = this.ctx.createGain();
    this.delayMix = this.ctx.createGain();
    this.dryMix = this.ctx.createGain();
    
    // Routing: Mixer -> Filter -> AmpEnv -> (Dry/Wet Delay) -> Master
    this.filter.connect(this.ampEnv);
    
    this.ampEnv.connect(this.dryMix);
    this.ampEnv.connect(this.delay);
    
    this.delay.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);
    this.delay.connect(this.delayMix);
    
    this.dryMix.connect(this.masterGain);
    this.delayMix.connect(this.masterGain);
  }
  
  startRecording() {
    if (!this.mediaDestination) return;
    this.recordedChunks = [];
    this.recorder = new MediaRecorder(this.mediaDestination.stream);
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.recordedChunks.push(e.data);
    };
    this.recorder.start();
  }

  stopRecording(): Promise<Blob> {
    return new Promise((resolve) => {
      if (!this.recorder) return resolve(new Blob());
      this.recorder.onstop = () => {
        const type = this.recorder?.mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type });
        resolve(blob);
      };
      this.recorder.stop();
    });
  }
  
  updatePatch(patch: Patch) {
    this.currentPatch = patch;
    if (!this.ctx) return;
    
    this.masterGain!.gain.value = patch.master.volume;
    
    if (this.filter) {
      this.filter.type = patch.filter.type;
      if (!this.isPlaying) {
        this.filter.frequency.value = patch.filter.cutoff;
        this.filter.Q.value = patch.filter.resonance;
      }
    }
    
    if (this.delay && this.delayFeedback && this.delayMix && this.dryMix) {
      this.delay.delayTime.value = patch.delay.time;
      this.delayFeedback.gain.value = patch.delay.feedback;
      this.delayMix.gain.value = patch.delay.mix;
      this.dryMix.gain.value = 1.0 - patch.delay.mix * 0.5;
    }
    
    if (this.isPlaying) {
      if (this.osc1) {
        this.osc1.type = patch.osc1.type;
        this.osc1.frequency.setTargetAtTime(patch.osc1.frequency * Math.pow(2, patch.osc1.octave), this.ctx.currentTime, 0.05);
        this.osc1.detune.value = patch.osc1.detune;
      }
      if (this.osc2) {
        this.osc2.type = patch.osc2.type;
        this.osc2.frequency.setTargetAtTime(patch.osc2.frequency * Math.pow(2, patch.osc2.octave), this.ctx.currentTime, 0.05);
        this.osc2.detune.value = patch.osc2.detune;
      }
      if (this.osc1Gain) this.osc1Gain.gain.value = patch.mixer.osc1Level;
      if (this.osc2Gain) this.osc2Gain.gain.value = patch.mixer.osc2Level;
      if (this.noiseGain) this.noiseGain.gain.value = patch.mixer.noiseLevel;
    }
  }

  noteOn(baseFreq?: number) {
    this.init();
    if (!this.ctx) return;
    
    const p = this.currentPatch;
    const now = this.ctx.currentTime;
    
    this.noteOff();
    this.isPlaying = true;
    
    const f1 = baseFreq ? baseFreq * Math.pow(2, p.osc1.octave) : p.osc1.frequency * Math.pow(2, p.osc1.octave);
    const f2 = baseFreq ? baseFreq * Math.pow(2, p.osc2.octave) : p.osc2.frequency * Math.pow(2, p.osc2.octave);
    
    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = p.osc1.type;
    this.osc1.frequency.value = f1;
    this.osc1.detune.value = p.osc1.detune;
    
    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = p.osc2.type;
    this.osc2.frequency.value = f2;
    this.osc2.detune.value = p.osc2.detune;
    
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }
    this.noise = this.ctx.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;
    
    this.osc1Gain = this.ctx.createGain();
    this.osc2Gain = this.ctx.createGain();
    this.noiseGain = this.ctx.createGain();
    
    this.osc1Gain.gain.value = p.mixer.osc1Level;
    this.osc2Gain.gain.value = p.mixer.osc2Level;
    this.noiseGain.gain.value = p.mixer.noiseLevel;
    
    this.osc1.connect(this.osc1Gain);
    this.osc2.connect(this.osc2Gain);
    this.noise.connect(this.noiseGain);
    
    this.osc1Gain.connect(this.filter!);
    this.osc2Gain.connect(this.filter!);
    this.noiseGain.connect(this.filter!);
    
    // Filter Env
    this.filter!.Q.value = p.filter.resonance;
    const baseCutoff = p.filter.cutoff;
    const envMod = p.filter.envAmount * 10000;
    
    this.filter!.frequency.cancelScheduledValues(now);
    this.filter!.frequency.setValueAtTime(baseCutoff, now);
    this.filter!.frequency.linearRampToValueAtTime(
      Math.max(20, Math.min(20000, baseCutoff + envMod)), 
      now + p.filterEnv.attack
    );
    this.filter!.frequency.linearRampToValueAtTime(
      Math.max(20, Math.min(20000, baseCutoff + envMod * p.filterEnv.sustain)), 
      now + p.filterEnv.attack + p.filterEnv.decay
    );
    
    // Amp Env
    this.ampEnv!.gain.cancelScheduledValues(now);
    this.ampEnv!.gain.setValueAtTime(0, now);
    this.ampEnv!.gain.linearRampToValueAtTime(1, now + p.ampEnv.attack);
    this.ampEnv!.gain.linearRampToValueAtTime(p.ampEnv.sustain, now + p.ampEnv.attack + p.ampEnv.decay);
    
    this.osc1.start();
    this.osc2.start();
    this.noise.start();
  }
  
  noteOff() {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const p = this.currentPatch;
    
    this.isPlaying = false;
    
    const currentCutoff = this.filter!.frequency.value;
    this.filter!.frequency.cancelScheduledValues(now);
    this.filter!.frequency.setValueAtTime(currentCutoff, now);
    this.filter!.frequency.linearRampToValueAtTime(p.filter.cutoff, now + p.filterEnv.release);
    
    const currentGain = this.ampEnv!.gain.value;
    this.ampEnv!.gain.cancelScheduledValues(now);
    this.ampEnv!.gain.setValueAtTime(currentGain, now);
    this.ampEnv!.gain.linearRampToValueAtTime(0, now + p.ampEnv.release);
    
    if (this.osc1) {
      this.osc1.stop(now + p.ampEnv.release);
      this.osc1 = null;
    }
    if (this.osc2) {
      this.osc2.stop(now + p.ampEnv.release);
      this.osc2 = null;
    }
    if (this.noise) {
      this.noise.stop(now + p.ampEnv.release);
      this.noise = null;
    }
  }
}

export const audioEngine = new AudioEngine();