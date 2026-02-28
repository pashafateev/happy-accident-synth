import { Patch, defaultPatch } from '../store/synthStore';

function makeSaturationCurve(drive: number): Float32Array {
  const n = 44100;
  const curve = new Float32Array(n);
  const k = drive * 2;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh((1 + k) * x);
  }
  return curve;
}

function makeHeavyCurve(drive: number): Float32Array {
  const n = 44100;
  const curve = new Float32Array(n);
  const k = 1 + drive * 10;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    const shaped = x * k;
    curve[i] = shaped / (1 + Math.abs(shaped));
    curve[i] = Math.sign(curve[i]) * Math.pow(Math.abs(curve[i]), 0.6);
  }
  return curve;
}

function makeObliterationCurve(drive: number): Float32Array {
  const n = 44100;
  const curve = new Float32Array(n);
  const k = 1 + drive * 50;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    let s = x * k;
    s = Math.max(-1, Math.min(1, s));
    s = Math.sign(s) * Math.pow(Math.abs(s), 0.15);
    const fold = Math.sin(s * Math.PI * (1 + drive * 0.5));
    curve[i] = Math.max(-1, Math.min(1, fold));
  }
  return curve;
}

function makeDistortionCurve(amount: number, character: number): Float32Array {
  const n = 44100;
  const drive = amount / 100;
  const sat = makeSaturationCurve(drive);
  const heavy = makeHeavyCurve(drive);
  const obliterate = makeObliterationCurve(drive);

  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (character <= 0.5) {
      const t = character * 2;
      curve[i] = sat[i] * (1 - t) + heavy[i] * t;
    } else {
      const t = (character - 0.5) * 2;
      curve[i] = heavy[i] * (1 - t) + obliterate[i] * t;
    }
  }
  return curve;
}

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
  
  distortion: WaveShaperNode | null = null;
  distortionDry: GainNode | null = null;
  distortionWet: GainNode | null = null;
  
  bitcrusherNode: ScriptProcessorNode | null = null;
  bitcrusherDry: GainNode | null = null;
  bitcrusherWet: GainNode | null = null;
  _bitDepthValue: number = 16;
  _sampleRateReduction: number = 1;
  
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
  
  midiAccess: MIDIAccess | null = null;
  onMidiNote: ((note: number, velocity: number, isOn: boolean) => void) | null = null;
  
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
    
    // Distortion
    this.distortion = this.ctx.createWaveShaper();
    this.distortion.oversample = '4x';
    this.distortionDry = this.ctx.createGain();
    this.distortionWet = this.ctx.createGain();
    
    // Bitcrusher (ScriptProcessor)
    this.bitcrusherNode = this.ctx.createScriptProcessor(2048, 2, 2);
    this._bitDepthValue = 16;
    this._sampleRateReduction = 1;
    const self = this;
    let lastL = 0;
    let lastR = 0;
    let counter = 0;
    this.bitcrusherNode.onaudioprocess = (e) => {
      const inL = e.inputBuffer.getChannelData(0);
      const outL = e.outputBuffer.getChannelData(0);
      const inR = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : inL;
      const outR = e.outputBuffer.numberOfChannels > 1 ? e.outputBuffer.getChannelData(1) : outL;
      const bits = self._bitDepthValue;
      const srReduce = Math.max(1, Math.floor(self._sampleRateReduction));
      const levels = Math.pow(2, bits);
      for (let i = 0; i < inL.length; i++) {
        counter++;
        if (counter >= srReduce) {
          counter = 0;
          lastL = Math.round(inL[i] * levels) / levels;
          lastR = Math.round(inR[i] * levels) / levels;
        }
        outL[i] = lastL;
        if (outR !== outL) outR[i] = lastR;
      }
    };
    this.bitcrusherDry = this.ctx.createGain();
    this.bitcrusherWet = this.ctx.createGain();
    
    // Delay
    this.delay = this.ctx.createDelay(2.0);
    this.delayFeedback = this.ctx.createGain();
    this.delayMix = this.ctx.createGain();
    this.dryMix = this.ctx.createGain();
    
    // Signal chain:
    // Filter -> AmpEnv -> Distortion(dry/wet) -> Bitcrusher(dry/wet) -> Delay(dry/wet) -> Master
    this.filter.connect(this.ampEnv);
    
    // AmpEnv -> Distortion mix
    this.ampEnv.connect(this.distortionDry);
    this.ampEnv.connect(this.distortion);
    this.distortion.connect(this.distortionWet);
    
    // Merge distortion -> bitcrusher mix
    const postDistortion = this.ctx.createGain();
    this.distortionDry.connect(postDistortion);
    this.distortionWet.connect(postDistortion);
    
    postDistortion.connect(this.bitcrusherDry);
    postDistortion.connect(this.bitcrusherNode);
    this.bitcrusherNode.connect(this.bitcrusherWet);
    
    // Merge bitcrusher -> delay mix
    const postBitcrusher = this.ctx.createGain();
    this.bitcrusherDry.connect(postBitcrusher);
    this.bitcrusherWet.connect(postBitcrusher);
    
    postBitcrusher.connect(this.dryMix);
    postBitcrusher.connect(this.delay);
    
    this.delay.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);
    this.delay.connect(this.delayMix);
    
    this.dryMix.connect(this.masterGain);
    this.delayMix.connect(this.masterGain);
  }
  
  async initMidi() {
    if (!navigator.requestMIDIAccess) return false;
    try {
      this.midiAccess = await navigator.requestMIDIAccess();
      this.midiAccess.inputs.forEach((input) => {
        input.onmidimessage = (e) => this.handleMidiMessage(e);
      });
      this.midiAccess.onstatechange = () => {
        this.midiAccess!.inputs.forEach((input) => {
          input.onmidimessage = (e) => this.handleMidiMessage(e);
        });
      };
      return true;
    } catch {
      return false;
    }
  }
  
  private handleMidiMessage(e: MIDIMessageEvent) {
    const [status, note, velocity] = e.data!;
    const command = status & 0xf0;
    if (command === 0x90 && velocity > 0) {
      this.onMidiNote?.(note, velocity, true);
    } else if (command === 0x80 || (command === 0x90 && velocity === 0)) {
      this.onMidiNote?.(note, velocity, false);
    }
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
    
    // Distortion
    if (this.distortion && this.distortionDry && this.distortionWet) {
      this.distortion.curve = makeDistortionCurve(patch.distortion.amount, patch.distortion.character ?? 0);
      this.distortionWet.gain.value = patch.distortion.mix;
      this.distortionDry.gain.value = 1.0 - patch.distortion.mix;
    }
    
    // Bitcrusher
    if (this.bitcrusherDry && this.bitcrusherWet) {
      this._bitDepthValue = patch.bitcrusher.bitDepth;
      this._sampleRateReduction = patch.bitcrusher.crush ?? 1;
      this.bitcrusherWet.gain.value = patch.bitcrusher.mix;
      this.bitcrusherDry.gain.value = 1.0 - patch.bitcrusher.mix;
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
  
  midiNoteToFreq(note: number): number {
    return 440 * Math.pow(2, (note - 69) / 12);
  }
}

export const audioEngine = new AudioEngine();