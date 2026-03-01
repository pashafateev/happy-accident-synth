import { Patch, defaultPatch, paramRanges, type ModRouting } from '../store/synthStore';
import type { Step } from '../store/sequencerStore';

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

function getParamRange(target: string): [number, number] | null {
  const [mod, param] = target.split('.');
  const ranges = paramRanges[mod];
  if (!ranges || !ranges[param]) return null;
  return ranges[param];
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
  effectsInput: GainNode | null = null;
  filterType: BiquadFilterType = 'lowpass';
  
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

  reverbNodes: { delays: DelayNode[]; filters: BiquadFilterNode[]; gains: GainNode[]; wet: GainNode; dry: GainNode } | null = null;
  
  ampEnv: GainNode | null = null;
  
  mediaDestination: MediaStreamAudioDestinationNode | null = null;
  recorder: MediaRecorder | null = null;
  recordedChunks: Blob[] = [];
  
  currentPatch: Patch = defaultPatch;
  isPlaying = false;
  
  midiAccess: MIDIAccess | null = null;
  onMidiNote: ((note: number, velocity: number, isOn: boolean) => void) | null = null;

  lfoOsc: OscillatorNode | null = null;
  lfoGain: GainNode | null = null;
  lfoValue: number = 0;
  lfoAnalyser: AnalyserNode | null = null;
  lfoBuffer: Float32Array = new Float32Array(32);

  lfo2Osc: OscillatorNode | null = null;
  lfo2Gain: GainNode | null = null;
  lfo2Value: number = 0;
  lfo2Analyser: AnalyserNode | null = null;
  lfo2Buffer: Float32Array = new Float32Array(32);

  sampleHoldValue: number = 0;
  sampleHoldLastTime: number = 0;
  sampleHoldRate: number = 4;

  lfo2FmOsc1: GainNode | null = null;
  lfo2FmOsc2: GainNode | null = null;

  envValue: number = 0;
  noteOnTime: number = 0;
  modAnimFrame: number = 0;
  playingBaseFreq: number = 440;
  onModUpdate: ((modValues: Record<string, number>) => void) | null = null;

  private seqTimerId: ReturnType<typeof setTimeout> | null = null;
  private seqNextStepTime: number = 0;
  private seqCurrentStep: number = 0;
  private seqSteps: Step[] = [];
  private seqBpm: number = 120;
  private seqSwing: number = 0;
  private seqIsRunning: boolean = false;
  private seqScheduleAhead: number = 0.1;
  private seqLookahead: number = 25;
  onSeqStep: ((step: number) => void) | null = null;
  onSeqStop: (() => void) | null = null;

  loopBuffer: AudioBuffer | null = null;
  loopSource: AudioBufferSourceNode | null = null;
  private loopOverdubSource: AudioBufferSourceNode | null = null;
  private loopRecordProcessor: ScriptProcessorNode | null = null;
  private loopRecordBuffers: Float32Array[] = [];
  private loopRecordSampleCount: number = 0;
  private loopRecordMaxSamples: number = 0;
  private loopPlaybackGain: GainNode | null = null;
  private loopMonitorGain: GainNode | null = null;
  private loopRecordSink: GainNode | null = null;
  private loopRecordingActive: boolean = false;
  private loopPreviousBuffer: AudioBuffer | null = null;
  onLoopRecordDone: (() => void) | null = null;
  
  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    
    this.mediaDestination = this.ctx.createMediaStreamDestination();
    this.masterGain.connect(this.mediaDestination);
    
    this.effectsInput = this.ctx.createGain();
    this.effectsInput.gain.value = 1;
    
    this.distortion = this.ctx.createWaveShaper();
    this.distortion.oversample = '4x';
    this.distortionDry = this.ctx.createGain();
    this.distortionWet = this.ctx.createGain();
    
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
    
    this.delay = this.ctx.createDelay(2.0);
    this.delayFeedback = this.ctx.createGain();
    this.delayMix = this.ctx.createGain();
    this.dryMix = this.ctx.createGain();
    
    this.effectsInput.connect(this.distortionDry);
    this.effectsInput.connect(this.distortion);
    this.distortion.connect(this.distortionWet);
    
    const postDistortion = this.ctx.createGain();
    this.distortionDry.connect(postDistortion);
    this.distortionWet.connect(postDistortion);
    
    postDistortion.connect(this.bitcrusherDry);
    postDistortion.connect(this.bitcrusherNode);
    this.bitcrusherNode.connect(this.bitcrusherWet);
    
    const postBitcrusher = this.ctx.createGain();
    this.bitcrusherDry.connect(postBitcrusher);
    this.bitcrusherWet.connect(postBitcrusher);
    
    postBitcrusher.connect(this.dryMix);
    postBitcrusher.connect(this.delay);
    
    this.delay.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);
    this.delay.connect(this.delayMix);

    const postDelay = this.ctx.createGain();
    this.dryMix.connect(postDelay);
    this.delayMix.connect(postDelay);

    this.reverbNodes = this.createReverb();

    postDelay.connect(this.reverbNodes.dry);

    const reverbMerge = this.ctx.createGain();
    for (let i = 0; i < this.reverbNodes.delays.length; i++) {
      postDelay.connect(this.reverbNodes.delays[i]);
      this.reverbNodes.delays[i].connect(this.reverbNodes.filters[i]);
      this.reverbNodes.filters[i].connect(this.reverbNodes.gains[i]);
      this.reverbNodes.gains[i].connect(this.reverbNodes.delays[i]);
      this.reverbNodes.filters[i].connect(reverbMerge);
    }

    reverbMerge.connect(this.reverbNodes.wet);
    this.reverbNodes.wet.connect(this.masterGain);
    this.reverbNodes.dry.connect(this.masterGain);

    this.lfoOsc = this.ctx.createOscillator();
    this.lfoOsc.type = 'sine';
    this.lfoOsc.frequency.value = 2;
    this.lfoGain = this.ctx.createGain();
    this.lfoGain.gain.value = 1;
    this.lfoAnalyser = this.ctx.createAnalyser();
    this.lfoAnalyser.fftSize = 32;
    this.lfoOsc.connect(this.lfoGain);
    this.lfoGain.connect(this.lfoAnalyser);
    this.lfoOsc.start();

    this.lfo2Osc = this.ctx.createOscillator();
    this.lfo2Osc.type = 'sine';
    this.lfo2Osc.frequency.value = 5;
    this.lfo2Gain = this.ctx.createGain();
    this.lfo2Gain.gain.value = 1;
    this.lfo2Analyser = this.ctx.createAnalyser();
    this.lfo2Analyser.fftSize = 32;
    this.lfo2Osc.connect(this.lfo2Gain);
    this.lfo2Gain.connect(this.lfo2Analyser);
    this.lfo2Osc.start();

    this.sampleHoldLastTime = this.ctx.currentTime;
    this.sampleHoldValue = Math.random() * 2 - 1;

    this.startModLoop();
  }

  private createReverb() {
    const ctx = this.ctx!;
    const combTimes = [0.0297, 0.0371, 0.0411, 0.0437];
    const delays: DelayNode[] = [];
    const gains: GainNode[] = [];
    const filters: BiquadFilterNode[] = [];

    for (let i = 0; i < combTimes.length; i++) {
      const d = ctx.createDelay(0.1);
      d.delayTime.value = combTimes[i];
      const g = ctx.createGain();
      g.gain.value = 0.7;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 5000;
      delays.push(d);
      gains.push(g);
      filters.push(f);
    }

    const wet = ctx.createGain();
    wet.gain.value = 0;
    const dry = ctx.createGain();
    dry.gain.value = 1;

    return { delays, filters, gains, wet, dry };
  }

  private updateReverbParams(decay: number, size: number, mix: number) {
    if (!this.reverbNodes || !this.ctx) return;
    const baseTimes = [0.0297, 0.0371, 0.0411, 0.0437];
    const sizeScale = 0.5 + size * 2.0;
    const fbGain = Math.min(0.95, 0.5 + (decay / 10) * 0.45);

    for (let i = 0; i < this.reverbNodes.delays.length; i++) {
      this.smoothParam(this.reverbNodes.delays[i].delayTime, baseTimes[i] * sizeScale, 0.05);
      this.smoothParam(this.reverbNodes.gains[i].gain, fbGain);
      const lpf = Math.max(1000, 8000 - decay * 500);
      this.smoothParam(this.reverbNodes.filters[i].frequency, lpf);
    }
    this.smoothParam(this.reverbNodes.wet.gain, mix);
    this.smoothParam(this.reverbNodes.dry.gain, 1.0 - mix * 0.5);
  }

  private startModLoop() {
    const tick = () => {
      this.modAnimFrame = requestAnimationFrame(tick);

      if (this.lfoAnalyser) {
        this.lfoAnalyser.getFloatTimeDomainData(this.lfoBuffer);
        this.lfoValue = this.lfoBuffer[0];
      }

      if (this.lfo2Analyser) {
        this.lfo2Analyser.getFloatTimeDomainData(this.lfo2Buffer);
        this.lfo2Value = this.lfo2Buffer[0];
      }

      if (this.ctx) {
        const now = this.ctx.currentTime;
        const shRate = this.sampleHoldRate;
        const interval = 1.0 / shRate;
        if (now - this.sampleHoldLastTime >= interval) {
          this.sampleHoldValue = Math.random() * 2 - 1;
          this.sampleHoldLastTime = now;
        }
      }

      if (this.isPlaying && this.ctx) {
        const p = this.currentPatch;
        const elapsed = this.ctx.currentTime - this.noteOnTime;
        const me = p.modEnv || { attack: 0.01, decay: 0.4, sustain: 0.3, release: 0.8, shape: 'exponential' as const };
        const envShape = me.shape || 'exponential';
        let rawEnv: number;
        if (elapsed < me.attack) {
          rawEnv = me.attack > 0 ? elapsed / me.attack : 1;
        } else if (elapsed < me.attack + me.decay) {
          rawEnv = 1 - ((elapsed - me.attack) / me.decay) * (1 - me.sustain);
        } else {
          rawEnv = me.sustain;
        }
        if (envShape === 'exponential') {
          this.envValue = rawEnv * rawEnv;
        } else if (envShape === 'logarithmic') {
          this.envValue = Math.sqrt(rawEnv);
        } else {
          this.envValue = rawEnv;
        }
      } else {
        this.envValue *= 0.95;
      }

      this.applyModulations();
    };
    this.modAnimFrame = requestAnimationFrame(tick);
  }

  private applyModulations() {
    const p = this.currentPatch;
    if (!p.modMatrix || p.modMatrix.length === 0) return;

    const modValues: Record<string, number> = {};

    for (const routing of p.modMatrix) {
      if (routing.source === 'lfo2' && (
        routing.target === 'osc1.frequency' || routing.target === 'osc2.frequency' ||
        routing.target === 'osc1.detune' || routing.target === 'osc2.detune'
      )) {
        continue;
      }

      let sourceValue: number;
      switch (routing.source) {
        case 'lfo1': sourceValue = this.lfoValue; break;
        case 'lfo2': sourceValue = this.lfo2Value; break;
        case 'sampleHold': sourceValue = this.sampleHoldValue; break;
        default: sourceValue = this.envValue; break;
      }
      const modAmount = sourceValue * routing.amount;
      const range = getParamRange(routing.target);
      if (!range) continue;

      const [min, max] = range;
      const paramRange = max - min;
      const offset = modAmount * paramRange;

      const [mod, param] = routing.target.split('.');
      const baseValue = (p as any)[mod]?.[param];
      if (typeof baseValue !== 'number') continue;

      const modulated = Math.max(min, Math.min(max, baseValue + offset));
      modValues[routing.target] = modulated;

      this.applyModulatedValue(routing.target, modulated);
    }

    this.onModUpdate?.(modValues);
  }

  private applyModulatedValue(target: string, value: number) {
    if (!this.ctx || !Number.isFinite(value)) return;
    const now = this.ctx.currentTime;

    switch (target) {
      case 'filter.cutoff':
        if (this.filter && this.isPlaying) {
          this.filter.frequency.setTargetAtTime(value, now, 0.01);
        }
        break;
      case 'filter.resonance':
        if (this.filter) this.filter.Q.setTargetAtTime(value, now, 0.01);
        break;
      case 'osc1.frequency':
        if (this.osc1 && this.isPlaying) {
          const baseF = this.currentPatch.osc1.frequency || 440;
          const ratio = value / baseF;
          this.osc1.frequency.setTargetAtTime(this.playingBaseFreq * ratio * Math.pow(2, this.currentPatch.osc1.octave), now, 0.01);
        }
        break;
      case 'osc1.detune':
        if (this.osc1) this.osc1.detune.setTargetAtTime(value, now, 0.01);
        break;
      case 'osc2.frequency':
        if (this.osc2 && this.isPlaying) {
          const baseF = this.currentPatch.osc2.frequency || 440;
          const ratio = value / baseF;
          this.osc2.frequency.setTargetAtTime(this.playingBaseFreq * ratio * Math.pow(2, this.currentPatch.osc2.octave), now, 0.01);
        }
        break;
      case 'osc2.detune':
        if (this.osc2) this.osc2.detune.setTargetAtTime(value, now, 0.01);
        break;
      case 'mixer.osc1Level':
        if (this.osc1Gain) this.osc1Gain.gain.setTargetAtTime(value, now, 0.01);
        break;
      case 'mixer.osc2Level':
        if (this.osc2Gain) this.osc2Gain.gain.setTargetAtTime(value, now, 0.01);
        break;
      case 'mixer.noiseLevel':
        if (this.noiseGain) this.noiseGain.gain.setTargetAtTime(value, now, 0.01);
        break;
      case 'distortion.amount':
        if (this.distortion) {
          this.distortion.curve = makeDistortionCurve(value, this.currentPatch.distortion.character ?? 0);
        }
        break;
      case 'distortion.character':
        if (this.distortion) {
          this.distortion.curve = makeDistortionCurve(this.currentPatch.distortion.amount, value);
        }
        break;
      case 'delay.time':
        if (this.delay) this.delay.delayTime.setTargetAtTime(value, now, 0.05);
        break;
      case 'delay.feedback':
        if (this.delayFeedback) this.delayFeedback.gain.setTargetAtTime(value, now, 0.01);
        break;
      case 'delay.mix':
        if (this.delayMix && this.dryMix) {
          this.delayMix.gain.setTargetAtTime(value, now, 0.01);
          this.dryMix.gain.setTargetAtTime(1.0 - value * 0.5, now, 0.01);
        }
        break;
      case 'reverb.decay':
      case 'reverb.size':
      case 'reverb.mix':
        this.updateReverbParams(
          target === 'reverb.decay' ? value : this.currentPatch.reverb?.decay ?? 1.5,
          target === 'reverb.size' ? value : this.currentPatch.reverb?.size ?? 0.5,
          target === 'reverb.mix' ? value : this.currentPatch.reverb?.mix ?? 0,
        );
        break;
    }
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
    const data = e.data!;
    const status = data[0], note = data[1], velocity = data[2];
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

  startSequencer(bpm: number, steps: Step[], swing: number) {
    this.init();
    if (!this.ctx) return;
    this.seqBpm = bpm;
    this.seqSteps = steps;
    this.seqSwing = swing;
    this.seqCurrentStep = 0;
    this.seqIsRunning = true;
    this.seqNextStepTime = this.ctx.currentTime + 0.05;
    this.seqSchedule();
  }

  stopSequencer() {
    this.seqIsRunning = false;
    if (this.seqTimerId !== null) {
      clearTimeout(this.seqTimerId);
      this.seqTimerId = null;
    }
    this.noteOff();
    this.onSeqStop?.();
  }

  updateSequencerParams(bpm: number, steps: Step[], swing: number) {
    this.seqBpm = bpm;
    this.seqSteps = steps;
    this.seqSwing = swing;
  }

  private seqSchedule() {
    if (!this.ctx || !this.seqIsRunning) return;
    while (this.seqNextStepTime < this.ctx.currentTime + this.seqScheduleAhead) {
      this.seqScheduleStep(this.seqCurrentStep, this.seqNextStepTime);
      this.seqAdvanceStep();
    }
    this.seqTimerId = setTimeout(() => this.seqSchedule(), this.seqLookahead);
  }

  private isTailOfPriorNote(stepIndex: number): boolean {
    const step = this.seqSteps[stepIndex];
    if (!step || !step.active) return false;
    for (let i = stepIndex - 1; i >= 0; i--) {
      const s = this.seqSteps[i];
      if (!s) break;
      if (s.active && s.note === step.note) {
        return i + (s.length || 1) > stepIndex;
      }
      if (s.active) break;
    }
    return false;
  }

  private seqScheduleStep(stepIndex: number, time: number) {
    const step = this.seqSteps[stepIndex];
    if (!step) return;
    this.onSeqStep?.(stepIndex);
    if (!step.active) return;
    if (this.isTailOfPriorNote(stepIndex)) return;
    if (Math.random() > step.probability) return;
    const freq = 440 * Math.pow(2, (step.note - 69) / 12);
    const stepDuration = (60 / this.seqBpm) / 4;
    const noteSteps = step.length || 1;
    const noteLength = stepDuration * noteSteps - stepDuration * 0.1;

    const scheduleNote = () => {
      if (!this.ctx) return;
      if (Math.abs(this.ctx.currentTime - time) < 0.05) {
        this.noteOn(freq);
        setTimeout(() => {
          if (this.seqIsRunning) this.noteOff();
        }, Math.max(10, noteLength * 1000));
      }
    };
    const delay = Math.max(0, (time - (this.ctx?.currentTime || 0)) * 1000);
    setTimeout(scheduleNote, delay);
  }

  private seqAdvanceStep() {
    const stepDuration = (60 / this.seqBpm) / 4;
    const isOdd = this.seqCurrentStep % 2 === 1;
    let nextTime = stepDuration;
    if (isOdd && this.seqSwing > 0) {
      nextTime += stepDuration * this.seqSwing * 0.5;
    } else if (!isOdd && this.seqSwing > 0) {
      nextTime -= stepDuration * this.seqSwing * 0.25;
    }
    this.seqNextStepTime += Math.max(0.01, nextTime);
    this.seqCurrentStep = (this.seqCurrentStep + 1) % this.seqSteps.length;
  }

  startLoopRecord(bars: number, bpm: number) {
    this.init();
    if (!this.ctx) return;

    this.stopLoop();

    const loopDuration = bars * (4 * 60 / bpm);
    const sampleRate = this.ctx.sampleRate;
    this.loopRecordMaxSamples = Math.ceil(loopDuration * sampleRate);
    this.loopRecordBuffers = [];
    this.loopRecordSampleCount = 0;
    this.loopPreviousBuffer = this.loopBuffer;

    if (this.loopRecordProcessor) {
      try { this.loopRecordProcessor.disconnect(); } catch {}
    }

    this.loopRecordProcessor = this.ctx.createScriptProcessor(4096, 2, 2);
    this.loopRecordingActive = true;

    if (!this.loopRecordSink) {
      this.loopRecordSink = this.ctx.createGain();
      this.loopRecordSink.gain.value = 0;
      this.loopRecordSink.connect(this.ctx.destination);
    }

    this.loopRecordProcessor.onaudioprocess = (e) => {
      if (!this.loopRecordingActive) return;
      const left = e.inputBuffer.getChannelData(0);
      const right = e.inputBuffer.getChannelData(1);
      const remaining = this.loopRecordMaxSamples - this.loopRecordSampleCount;
      if (remaining <= 0) return;
      const samplesToTake = Math.min(left.length, remaining);
      this.loopRecordBuffers.push(new Float32Array(left.subarray(0, samplesToTake)));
      this.loopRecordBuffers.push(new Float32Array(right.subarray(0, samplesToTake)));
      this.loopRecordSampleCount += samplesToTake;
    };

    if (this.loopBuffer) {
      this.playLoopForOverdub();
    }

    this.masterGain!.connect(this.loopRecordProcessor);
    this.loopRecordProcessor.connect(this.loopRecordSink!);

    setTimeout(() => {
      this.finishLoopRecord();
    }, loopDuration * 1000 + 100);
  }

  private playLoopForOverdub() {
    if (!this.ctx || !this.loopBuffer) return;
    if (!this.loopMonitorGain) {
      this.loopMonitorGain = this.ctx.createGain();
      this.loopMonitorGain.gain.value = 1;
      this.loopMonitorGain.connect(this.ctx.destination);
    }
    this.stopOverdubSource();
    this.loopOverdubSource = this.ctx.createBufferSource();
    this.loopOverdubSource.buffer = this.loopBuffer;
    this.loopOverdubSource.connect(this.loopMonitorGain);
    this.loopOverdubSource.start();
  }

  private stopOverdubSource() {
    if (this.loopOverdubSource) {
      try { this.loopOverdubSource.stop(); } catch {}
      try { this.loopOverdubSource.disconnect(); } catch {}
      this.loopOverdubSource = null;
    }
  }

  private finishLoopRecord() {
    if (!this.ctx) return;
    this.loopRecordingActive = false;

    if (this.loopRecordProcessor) {
      try { this.masterGain?.disconnect(this.loopRecordProcessor); } catch {}
      try { this.loopRecordProcessor.disconnect(); } catch {}
      this.loopRecordProcessor = null;
    }
    this.stopOverdubSource();

    const sampleRate = this.ctx.sampleRate;
    const totalSamples = this.loopRecordSampleCount;
    if (totalSamples === 0) return;

    const newBuffer = this.ctx.createBuffer(2, totalSamples, sampleRate);
    const leftChannel = newBuffer.getChannelData(0);
    const rightChannel = newBuffer.getChannelData(1);

    let offset = 0;
    for (let i = 0; i < this.loopRecordBuffers.length; i += 2) {
      const left = this.loopRecordBuffers[i];
      const right = this.loopRecordBuffers[i + 1];
      if (left) leftChannel.set(left, offset);
      if (right) rightChannel.set(right, offset);
      offset += left.length;
    }

    if (this.loopPreviousBuffer) {
      const prevLen = this.loopPreviousBuffer.length;
      const prevLeft = this.loopPreviousBuffer.getChannelData(0);
      const prevRight = this.loopPreviousBuffer.getChannelData(1);
      const finalLen = Math.max(totalSamples, prevLen);
      const finalBuffer = this.ctx.createBuffer(2, finalLen, sampleRate);
      const finalLeft = finalBuffer.getChannelData(0);
      const finalRight = finalBuffer.getChannelData(1);

      for (let i = 0; i < finalLen; i++) {
        const newL = i < totalSamples ? leftChannel[i] : 0;
        const newR = i < totalSamples ? rightChannel[i] : 0;
        const prevL = i < prevLen ? prevLeft[i] : 0;
        const prevR = i < prevLen ? prevRight[i] : 0;
        finalLeft[i] = newL + prevL;
        finalRight[i] = newR + prevR;
      }

      let peak = 0;
      for (let i = 0; i < finalLen; i++) {
        const al = Math.abs(finalLeft[i]);
        const ar = Math.abs(finalRight[i]);
        if (al > peak) peak = al;
        if (ar > peak) peak = ar;
      }
      if (peak > 1.0) {
        const norm = 0.95 / peak;
        for (let i = 0; i < finalLen; i++) {
          finalLeft[i] *= norm;
          finalRight[i] *= norm;
        }
      }

      this.loopBuffer = finalBuffer;
    } else {
      this.loopBuffer = newBuffer;
    }

    this.loopRecordBuffers = [];
    this.loopPreviousBuffer = null;
    this.onLoopRecordDone?.();
  }

  playLoop() {
    if (!this.ctx || !this.loopBuffer) return;
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.currentPatch?.master?.volume ?? 0.8, this.ctx.currentTime);
    }
    this.stopLoop();
    if (!this.loopPlaybackGain) {
      this.loopPlaybackGain = this.ctx.createGain();
      this.loopPlaybackGain.gain.value = 1;
      this.loopPlaybackGain.connect(this.masterGain!);
    }
    this.loopSource = this.ctx.createBufferSource();
    this.loopSource.buffer = this.loopBuffer;
    this.loopSource.loop = true;
    this.loopSource.connect(this.loopPlaybackGain);
    this.loopSource.start();
  }

  stopLoop() {
    if (this.loopSource) {
      try { this.loopSource.stop(); } catch {}
      try { this.loopSource.disconnect(); } catch {}
      this.loopSource = null;
    }
    this.stopOverdubSource();
    if (this.loopRecordProcessor) {
      try { this.loopRecordProcessor.disconnect(); } catch {}
      this.loopRecordProcessor = null;
    }
    if (this.loopPlaybackGain) {
      try { this.loopPlaybackGain.disconnect(); } catch {}
      this.loopPlaybackGain = null;
    }
    if (this.loopMonitorGain) {
      try { this.loopMonitorGain.disconnect(); } catch {}
      this.loopMonitorGain = null;
    }
  }

  duplicateLoop(): boolean {
    if (!this.ctx || !this.loopBuffer) return false;
    const oldLen = this.loopBuffer.length;
    const newBuffer = this.ctx.createBuffer(2, oldLen * 2, this.loopBuffer.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const src = this.loopBuffer.getChannelData(ch);
      const dst = newBuffer.getChannelData(ch);
      dst.set(src, 0);
      dst.set(src, oldLen);
    }
    this.loopBuffer = newBuffer;
    return true;
  }

  clearLoop() {
    this.stopLoop();
    this.loopBuffer = null;
  }

  getLoopBuffer(): AudioBuffer | null {
    return this.loopBuffer;
  }

  silenceMaster() {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
  }
  
  private smoothParam(param: AudioParam, value: number, timeConstant: number = 0.01) {
    if (!this.ctx || !Number.isFinite(value)) return;
    param.setTargetAtTime(value, this.ctx.currentTime, timeConstant);
  }

  updatePatch(patch: Patch) {
    this.currentPatch = patch;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    
    this.smoothParam(this.masterGain!.gain, patch.master.volume);
    
    this.filterType = patch.filter.type;
    if (this.filter) {
      this.filter.type = patch.filter.type;
      if (!this.isPlaying) {
        this.smoothParam(this.filter.frequency, patch.filter.cutoff);
        this.smoothParam(this.filter.Q, patch.filter.resonance);
      }
    }
    
    if (this.distortion && this.distortionDry && this.distortionWet) {
      this.distortion.curve = makeDistortionCurve(patch.distortion.amount, patch.distortion.character ?? 0);
      this.smoothParam(this.distortionWet.gain, patch.distortion.mix);
      this.smoothParam(this.distortionDry.gain, 1.0 - patch.distortion.mix);
    }
    
    if (this.bitcrusherDry && this.bitcrusherWet) {
      this._bitDepthValue = patch.bitcrusher.bitDepth;
      this._sampleRateReduction = patch.bitcrusher.crush ?? 1;
      this.smoothParam(this.bitcrusherWet.gain, patch.bitcrusher.mix);
      this.smoothParam(this.bitcrusherDry.gain, 1.0 - patch.bitcrusher.mix);
    }
    
    if (this.delay && this.delayFeedback && this.delayMix && this.dryMix) {
      this.smoothParam(this.delay.delayTime, patch.delay.time, 0.05);
      this.smoothParam(this.delayFeedback.gain, patch.delay.feedback);
      this.smoothParam(this.delayMix.gain, patch.delay.mix);
      this.smoothParam(this.dryMix.gain, 1.0 - patch.delay.mix * 0.5);
    }

    if (patch.reverb) {
      this.updateReverbParams(patch.reverb.decay, patch.reverb.size, patch.reverb.mix);
    }
    
    if (this.isPlaying) {
      if (this.osc1) {
        this.osc1.type = patch.osc1.type;
        const f1 = patch.osc1.frequency * Math.pow(2, patch.osc1.octave);
        if (Number.isFinite(f1)) this.osc1.frequency.setTargetAtTime(f1, now, 0.05);
        this.smoothParam(this.osc1.detune, patch.osc1.detune);
      }
      if (this.osc2) {
        this.osc2.type = patch.osc2.type;
        const f2 = patch.osc2.frequency * Math.pow(2, patch.osc2.octave);
        if (Number.isFinite(f2)) this.osc2.frequency.setTargetAtTime(f2, now, 0.05);
        this.smoothParam(this.osc2.detune, patch.osc2.detune);
      }
      if (this.osc1Gain) this.smoothParam(this.osc1Gain.gain, patch.mixer.osc1Level);
      if (this.osc2Gain) this.smoothParam(this.osc2Gain.gain, patch.mixer.osc2Level);
      if (this.noiseGain) this.smoothParam(this.noiseGain.gain, patch.mixer.noiseLevel);
    }

    if (this.lfoOsc) {
      this.lfoOsc.type = patch.lfo1?.shape ?? 'sine';
      this.smoothParam(this.lfoOsc.frequency, patch.lfo1?.rate ?? 2);
    }

    if (this.lfo2Osc) {
      this.lfo2Osc.type = patch.lfo2?.shape ?? 'sine';
      this.smoothParam(this.lfo2Osc.frequency, patch.lfo2?.rate ?? 5);
    }

    this.sampleHoldRate = patch.sampleHold?.rate ?? 4;

    this.updateLfo2FmDepth();
  }

  private readonly CLICK_GUARD = 0.003;
  private readonly RETRIGGER_FADE = 0.006;

  private safeRampDown(param: AudioParam, now: number, duration: number) {
    param.cancelScheduledValues(now);
    try {
      (param as any).cancelAndHoldAtTime(now);
    } catch {
      param.setValueAtTime(param.value || 0.001, now);
    }
    param.linearRampToValueAtTime(0, now + duration);
  }

  private killOldVoice() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const fade = this.RETRIGGER_FADE;

    const oldAmpEnv = this.ampEnv;
    const oldFilter = this.filter;
    const oldOsc1 = this.osc1;
    const oldOsc2 = this.osc2;
    const oldNoise = this.noise;
    const oldOsc1Gain = this.osc1Gain;
    const oldOsc2Gain = this.osc2Gain;
    const oldNoiseGain = this.noiseGain;
    const oldLfo2Fm1 = this.lfo2FmOsc1;
    const oldLfo2Fm2 = this.lfo2FmOsc2;

    if (oldAmpEnv) {
      this.safeRampDown(oldAmpEnv.gain, now, fade);
    }

    const stopTime = now + fade + 0.02;
    if (oldOsc1) try { oldOsc1.stop(stopTime); } catch {}
    if (oldOsc2) try { oldOsc2.stop(stopTime); } catch {}
    if (oldNoise) try { oldNoise.stop(stopTime); } catch {}

    setTimeout(() => {
      if (oldAmpEnv) try { oldAmpEnv.disconnect(); } catch {}
      if (oldFilter) try { oldFilter.disconnect(); } catch {}
      if (oldOsc1Gain) try { oldOsc1Gain.disconnect(); } catch {}
      if (oldOsc2Gain) try { oldOsc2Gain.disconnect(); } catch {}
      if (oldNoiseGain) try { oldNoiseGain.disconnect(); } catch {}
      if (oldLfo2Fm1) try { oldLfo2Fm1.disconnect(); } catch {}
      if (oldLfo2Fm2) try { oldLfo2Fm2.disconnect(); } catch {}
    }, (fade + 0.08) * 1000);

    this.ampEnv = null;
    this.filter = null;
    this.osc1 = null;
    this.osc2 = null;
    this.noise = null;
    this.osc1Gain = null;
    this.osc2Gain = null;
    this.noiseGain = null;
    this.lfo2FmOsc1 = null;
    this.lfo2FmOsc2 = null;
  }

  noteOn(baseFreq?: number) {
    this.init();
    if (!this.ctx) return;
    
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.currentPatch?.master?.volume ?? 0.8, this.ctx.currentTime);
    }
    
    const p = this.currentPatch;
    const now = this.ctx.currentTime;

    const wasPlaying = this.isPlaying;
    if (wasPlaying) {
      this.killOldVoice();
    }

    const startOffset = wasPlaying ? this.RETRIGGER_FADE * 0.5 : 0;
    const startTime = now + startOffset;

    this.isPlaying = true;
    this.noteOnTime = startTime;
    
    this.playingBaseFreq = baseFreq || p.osc1.frequency;
    const f1 = this.playingBaseFreq * Math.pow(2, p.osc1.octave);
    const f2 = (baseFreq || p.osc2.frequency) * Math.pow(2, p.osc2.octave);
    
    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = p.osc1.type;
    this.osc1.detune.value = p.osc1.detune;
    
    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = p.osc2.type;
    this.osc2.detune.value = p.osc2.detune;

    const pitchEnvAmount = p.pitchEnv?.amount ?? 0;
    const pitchEnvDecay = Math.max(0.002, p.pitchEnv?.decay ?? 0.05);
    if (pitchEnvAmount > 0) {
      const startF1 = f1 * (1 + pitchEnvAmount);
      const startF2 = f2 * (1 + pitchEnvAmount);
      this.osc1.frequency.setValueAtTime(startF1, startTime);
      this.osc1.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startTime + pitchEnvDecay);
      this.osc2.frequency.setValueAtTime(startF2, startTime);
      this.osc2.frequency.exponentialRampToValueAtTime(Math.max(20, f2), startTime + pitchEnvDecay);
    } else {
      this.osc1.frequency.value = f1;
      this.osc2.frequency.value = f2;
    }
    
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
    
    this.osc1Gain.gain.setValueAtTime(0, startTime);
    this.osc2Gain.gain.setValueAtTime(0, startTime);
    this.noiseGain.gain.setValueAtTime(0, startTime);
    this.osc1Gain.gain.linearRampToValueAtTime(p.mixer.osc1Level, startTime + this.CLICK_GUARD);
    this.osc2Gain.gain.linearRampToValueAtTime(p.mixer.osc2Level, startTime + this.CLICK_GUARD);
    this.noiseGain.gain.linearRampToValueAtTime(p.mixer.noiseLevel, startTime + this.CLICK_GUARD);
    
    this.osc1.connect(this.osc1Gain);
    this.osc2.connect(this.osc2Gain);
    this.noise.connect(this.noiseGain);
    
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = this.filterType;
    this.ampEnv = this.ctx.createGain();
    this.ampEnv.gain.setValueAtTime(0, startTime);

    this.osc1Gain.connect(this.filter);
    this.osc2Gain.connect(this.filter);
    this.noiseGain.connect(this.filter);
    this.filter.connect(this.ampEnv);
    this.ampEnv.connect(this.effectsInput!);
    
    this.filter!.Q.value = p.filter.resonance;
    const baseCutoff = p.filter.cutoff;
    const envMod = p.filter.envAmount * 10000;
    const filterAttack = Math.max(this.CLICK_GUARD, p.filterEnv.attack);
    
    this.filter!.frequency.cancelScheduledValues(startTime);
    this.filter!.frequency.setValueAtTime(baseCutoff, startTime);
    this.filter!.frequency.linearRampToValueAtTime(
      Math.max(20, Math.min(20000, baseCutoff + envMod)), 
      startTime + filterAttack
    );
    this.filter!.frequency.linearRampToValueAtTime(
      Math.max(20, Math.min(20000, baseCutoff + envMod * p.filterEnv.sustain)), 
      startTime + filterAttack + p.filterEnv.decay
    );
    
    const ampAttack = Math.max(this.CLICK_GUARD, p.ampEnv.attack);
    this.ampEnv.gain.setValueAtTime(0, startTime);
    this.ampEnv.gain.linearRampToValueAtTime(1, startTime + ampAttack);
    this.ampEnv.gain.linearRampToValueAtTime(p.ampEnv.sustain, startTime + ampAttack + p.ampEnv.decay);
    
    if (this.lfo2FmOsc1) try { this.lfo2FmOsc1.disconnect(); } catch {}
    if (this.lfo2FmOsc2) try { this.lfo2FmOsc2.disconnect(); } catch {}
    this.lfo2FmOsc1 = this.ctx.createGain();
    this.lfo2FmOsc2 = this.ctx.createGain();
    this.lfo2FmOsc1.gain.value = 0;
    this.lfo2FmOsc2.gain.value = 0;

    if (this.lfo2Osc) {
      this.lfo2Osc.connect(this.lfo2FmOsc1);
      this.lfo2Osc.connect(this.lfo2FmOsc2);
    }
    this.lfo2FmOsc1.connect(this.osc1.frequency);
    this.lfo2FmOsc2.connect(this.osc2.frequency);

    this.updateLfo2FmDepth();

    this.osc1.start(startTime);
    this.osc2.start(startTime);
    this.noise.start(startTime);
  }

  private updateLfo2FmDepth() {
    if (!this.ctx) return;
    const p = this.currentPatch;
    let osc1FmDepth = 0;
    let osc2FmDepth = 0;

    const baseFreq = this.playingBaseFreq || p.osc1.frequency;
    const f1 = baseFreq * Math.pow(2, p.osc1.octave);
    const f2 = (this.playingBaseFreq || p.osc2.frequency) * Math.pow(2, p.osc2.octave);

    for (const routing of (p.modMatrix || [])) {
      if (routing.source !== 'lfo2') continue;
      if (routing.target === 'osc1.frequency') {
        osc1FmDepth += routing.amount * f1;
      } else if (routing.target === 'osc2.frequency') {
        osc2FmDepth += routing.amount * f2;
      } else if (routing.target === 'osc1.detune') {
        osc1FmDepth += routing.amount * 100;
      } else if (routing.target === 'osc2.detune') {
        osc2FmDepth += routing.amount * 100;
      }
    }

    if (this.lfo2FmOsc1) {
      this.smoothParam(this.lfo2FmOsc1.gain, osc1FmDepth);
    }
    if (this.lfo2FmOsc2) {
      this.smoothParam(this.lfo2FmOsc2.gain, osc2FmDepth);
    }
  }
  
  noteOff() {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const p = this.currentPatch;
    const release = Math.max(this.CLICK_GUARD, p.ampEnv.release);
    const filterRelease = Math.max(this.CLICK_GUARD, p.filterEnv.release);
    
    this.isPlaying = false;
    
    if (this.filter) {
      this.filter.frequency.cancelScheduledValues(now);
      try {
        (this.filter.frequency as any).cancelAndHoldAtTime(now);
      } catch {
        this.filter.frequency.setValueAtTime(this.filter.frequency.value || p.filter.cutoff, now);
      }
      this.filter.frequency.linearRampToValueAtTime(p.filter.cutoff, now + filterRelease);
    }
    
    if (this.ampEnv) {
      this.ampEnv.gain.cancelScheduledValues(now);
      try {
        (this.ampEnv.gain as any).cancelAndHoldAtTime(now);
      } catch {
        this.ampEnv.gain.setValueAtTime(this.ampEnv.gain.value || 0.001, now);
      }
      this.ampEnv.gain.linearRampToValueAtTime(0, now + release);
    }
    
    const stopTime = now + release + 0.01;
    const oldOsc1 = this.osc1;
    const oldOsc2 = this.osc2;
    const oldNoise = this.noise;
    const oldOsc1Gain = this.osc1Gain;
    const oldOsc2Gain = this.osc2Gain;
    const oldNoiseGain = this.noiseGain;
    const oldAmpEnv = this.ampEnv;
    const oldFilter = this.filter;

    if (oldOsc1) try { oldOsc1.stop(stopTime); } catch {}
    if (oldOsc2) try { oldOsc2.stop(stopTime); } catch {}
    if (oldNoise) try { oldNoise.stop(stopTime); } catch {}

    this.osc1 = null;
    this.osc2 = null;
    this.noise = null;
    this.osc1Gain = null;
    this.osc2Gain = null;
    this.noiseGain = null;
    this.ampEnv = null;
    this.filter = null;

    const oldLfo2Fm1 = this.lfo2FmOsc1;
    const oldLfo2Fm2 = this.lfo2FmOsc2;
    this.lfo2FmOsc1 = null;
    this.lfo2FmOsc2 = null;

    setTimeout(() => {
      if (oldAmpEnv) try { oldAmpEnv.disconnect(); } catch {}
      if (oldFilter) try { oldFilter.disconnect(); } catch {}
      if (oldOsc1Gain) try { oldOsc1Gain.disconnect(); } catch {}
      if (oldOsc2Gain) try { oldOsc2Gain.disconnect(); } catch {}
      if (oldNoiseGain) try { oldNoiseGain.disconnect(); } catch {}
      if (oldLfo2Fm1) try { oldLfo2Fm1.disconnect(); } catch {}
      if (oldLfo2Fm2) try { oldLfo2Fm2.disconnect(); } catch {}
    }, (release + 0.05) * 1000);
  }
  
  midiNoteToFreq(note: number): number {
    return 440 * Math.pow(2, (note - 69) / 12);
  }
}

export const audioEngine = new AudioEngine();
