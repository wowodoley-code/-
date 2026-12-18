/**
 * Audio PCM Conversion Utilities for Gemini Live API, Gemini TTS & Web Audio API
 * - Input: 16 kHz 16-bit Linear PCM Mono (Microphone -> Gemini Live / STT)
 * - Output: 24 kHz 16-bit Linear PCM Mono or 24 kHz WAV (Gemini Live / TTS -> Web Audio Playback)
 */

export function float32ToPcm16(float32Array: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  let offset = 0;
  for (let i = 0; i < float32Array.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

/**
 * Encodes Float32 mono audio samples into a standard 16-bit PCM WAV Blob
 */
export function encodeWavFromFloat32(samples: Float32Array, sampleRate: number = 16000): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true); // AudioFormat (1 for PCM)
  view.setUint16(22, 1, true); // NumChannels (1 mono)
  view.setUint32(24, sampleRate, true); // SampleRate
  view.setUint32(28, sampleRate * 2, true); // ByteRate (SampleRate * NumChannels * BitsPerSample/8)
  view.setUint16(32, 2, true); // BlockAlign (NumChannels * BitsPerSample/8)
  view.setUint16(34, 16, true); // BitsPerSample (16 bits)
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function pcm16ToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSize = 0x8000;
  for (let i = 0; i < len; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  return btoa(binary);
}

/**
 * Decodes base64 audio (either raw 16-bit PCM or a RIFF/WAV container from Gemini 3.8 TTS)
 * into a clean Int16Array of PCM samples without header clicks or odd-byte RangeErrors.
 */
export function base64ToPcm16(base64: string): { pcm16: Int16Array; detectedSampleRate?: number } {
  const cleanBase64 = base64.replace(/^data:audio\/[a-zA-Z0-9+-]+;base64,/, '').trim();
  const binary = atob(cleanBase64);
  const totalLen = binary.length;
  const bytes = new Uint8Array(totalLen);
  for (let i = 0; i < totalLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  let dataOffset = 0;
  let detectedSampleRate: number | undefined = undefined;

  // Check if the buffer starts with a RIFF/WAVE header (e.g. from unary gemini-3.8-flash-lite-tts)
  if (
    totalLen >= 44 &&
    bytes[0] === 0x52 && // 'R'
    bytes[1] === 0x49 && // 'I'
    bytes[2] === 0x46 && // 'F'
    bytes[3] === 0x46 && // 'F'
    bytes[8] === 0x57 && // 'W'
    bytes[9] === 0x41 && // 'A'
    bytes[10] === 0x56 && // 'V'
    bytes[11] === 0x45 // 'E'
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sr = view.getUint32(24, true);
    if (sr >= 8000 && sr <= 96000) {
      detectedSampleRate = sr;
    }

    // Locate 'data' subchunk
    let pos = 12;
    dataOffset = 44;
    while (pos + 8 <= totalLen) {
      const id0 = bytes[pos];
      const id1 = bytes[pos + 1];
      const id2 = bytes[pos + 2];
      const id3 = bytes[pos + 3];
      const chunkSize = view.getUint32(pos + 4, true);
      if (id0 === 0x64 && id1 === 0x61 && id2 === 0x74 && id3 === 0x61) {
        // 'data'
        dataOffset = pos + 8;
        break;
      }
      pos += 8 + chunkSize;
    }
  }

  const remainingBytes = totalLen - dataOffset;
  const alignedByteLen = remainingBytes - (remainingBytes % 2);
  if (alignedByteLen <= 0) {
    return { pcm16: new Int16Array(0), detectedSampleRate };
  }

  const pcmBuffer = bytes.buffer.slice(bytes.byteOffset + dataOffset, bytes.byteOffset + dataOffset + alignedByteLen);
  return {
    pcm16: new Int16Array(pcmBuffer),
    detectedSampleRate,
  };
}

export function resampleFloat32(
  samples: Float32Array,
  fromSampleRate: number,
  toSampleRate: number = 16000
): Float32Array {
  if (!samples || samples.length === 0) return new Float32Array(0);
  if (!fromSampleRate || fromSampleRate <= 0 || fromSampleRate === toSampleRate) {
    return samples;
  }

  const ratio = fromSampleRate / toSampleRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(samples.length - 1, low + 1);
    const frac = srcIndex - low;
    result[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }

  return result;
}

export function encodeWavFromPcm16(pcm16: Int16Array, sampleRate: number = 24000): Blob {
  const byteLength = pcm16.length * 2;
  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + byteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, byteLength, true);

  let offset = 44;
  for (let i = 0; i < pcm16.length; i++, offset += 2) {
    view.setInt16(offset, pcm16[i], true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Unlocks Web Audio synchronously/on-demand from a user gesture so async TTS responses play reliably on mobile & desktop.
 */
export async function unlockWebAudio(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return false;
    let ctx: AudioContext | null = (window as any).__diabaSharedAudioCtx || null;
    if (!ctx || ctx.state === 'closed') {
      ctx = new AudioCtx();
      (window as any).__diabaSharedAudioCtx = ctx;
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    try {
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function pcm16ToAudioBuffer(
  pcm16: Int16Array,
  audioContext: AudioContext,
  sampleRate: number = 24000
): AudioBuffer {
  const audioBuffer = audioContext.createBuffer(1, pcm16.length, sampleRate);
  const channelData = audioBuffer.getChannelData(0);
  for (let i = 0; i < pcm16.length; i++) {
    channelData[i] = pcm16[i] / (pcm16[i] < 0 ? 32768 : 32767);
  }
  return audioBuffer;
}

export class AudioPlaybackQueue {
  private audioContext: AudioContext | null = null;
  private nextPlayTime: number = 0;
  private isPlaying: boolean = false;
  private currentSources: AudioBufferSourceNode[] = [];
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activeHtmlAudioUrl: string | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private onStateChange?: (isPlaying: boolean) => void;

  constructor(private sampleRate: number = 24000, onStateChange?: (isPlaying: boolean) => void) {
    this.onStateChange = onStateChange;
  }

  public setOnStateChange(cb?: (isPlaying: boolean) => void) {
    this.onStateChange = cb;
  }

  private clearWatchdog() {
    if (this.watchdogTimer !== null) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private scheduleWatchdog(delayMs: number) {
    this.clearWatchdog();
    const safeDelay = Math.max(2500, Math.min(45000, delayMs));
    this.watchdogTimer = setTimeout(() => {
      this.watchdogTimer = null;
      if (this.isPlaying) {
        console.warn('[AudioPlaybackQueue] Playback watchdog triggered; resetting speaking state');
        this.stopAll();
      }
    }, safeDelay);
  }

  private setPlayingState(playing: boolean) {
    if (this.isPlaying !== playing) {
      this.isPlaying = playing;
      this.onStateChange?.(playing);
    }
  }

  private createAudioContext(): AudioContext {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    try {
      return new AudioCtx({ sampleRate: this.sampleRate });
    } catch {
      return new AudioCtx();
    }
  }

  private async ensureRunningAudioContext(): Promise<AudioContext> {
    if (!this.audioContext || this.audioContext.state === 'closed') {
      this.audioContext = this.createAudioContext();
    }
    if (this.audioContext.state === 'suspended') {
      try {
        await this.audioContext.resume();
      } catch {}
    }
    return this.audioContext;
  }

  public async unlock(): Promise<boolean> {
    try {
      const ctx = await this.ensureRunningAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        try {
          const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        } catch {}
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private playViaHtmlAudio(pcm16: Int16Array, sampleRate: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      try {
        this.cleanupHtmlAudio();
        const wavBlob = encodeWavFromPcm16(pcm16, sampleRate);
        const url = URL.createObjectURL(wavBlob);
        const audio = new Audio(url);
        this.activeHtmlAudio = audio;
        this.activeHtmlAudioUrl = url;
        this.setPlayingState(true);
        const durationMs = Math.round((pcm16.length / sampleRate) * 1000);
        this.scheduleWatchdog(durationMs + 2500);

        audio.onended = () => {
          this.cleanupHtmlAudio();
          this.clearWatchdog();
          this.setPlayingState(false);
        };
        audio.onerror = () => {
          this.cleanupHtmlAudio();
          this.clearWatchdog();
          this.setPlayingState(false);
          resolve(false);
        };
        audio.play().then(() => resolve(true)).catch(() => {
          this.cleanupHtmlAudio();
          this.clearWatchdog();
          this.setPlayingState(false);
          resolve(false);
        });
      } catch {
        this.setPlayingState(false);
        resolve(false);
      }
    });
  }

  private cleanupHtmlAudio() {
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.onended = null;
        this.activeHtmlAudio.onerror = null;
        this.activeHtmlAudio.pause();
      } catch {}
      this.activeHtmlAudio = null;
    }
    if (this.activeHtmlAudioUrl) {
      try {
        URL.revokeObjectURL(this.activeHtmlAudioUrl);
      } catch {}
      this.activeHtmlAudioUrl = null;
    }
  }

  public async enqueueChunk(base64Audio: string, overrideSampleRate?: number): Promise<boolean> {
    try {
      const { pcm16, detectedSampleRate } = base64ToPcm16(base64Audio);
      if (pcm16.length === 0) {
        if (this.currentSources.length === 0) {
          this.setPlayingState(false);
        }
        return false;
      }

      const effectiveSampleRate = detectedSampleRate || overrideSampleRate || this.sampleRate;
      const ctx = await this.ensureRunningAudioContext();

      // If Web Audio remains suspended due to autoplay policy, try HTML5 <audio> fallback
      if (ctx.state !== 'running') {
        const htmlOk = await this.playViaHtmlAudio(pcm16, effectiveSampleRate);
        return htmlOk;
      }

      const audioBuffer = pcm16ToAudioBuffer(pcm16, ctx, effectiveSampleRate);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const currentTime = ctx.currentTime;
      const startTime = Math.max(currentTime, this.nextPlayTime);
      source.start(startTime);
      this.nextPlayTime = startTime + audioBuffer.duration;

      this.currentSources.push(source);
      this.setPlayingState(true);

      const remainingMs = Math.max(0, (this.nextPlayTime - currentTime) * 1000) + 2500;
      this.scheduleWatchdog(remainingMs);

      source.onended = () => {
        const index = this.currentSources.indexOf(source);
        if (index > -1) {
          this.currentSources.splice(index, 1);
        }
        if (this.currentSources.length === 0) {
          this.clearWatchdog();
          this.setPlayingState(false);
        }
      };

      return true;
    } catch (e) {
      console.warn('[AudioPlaybackQueue] Failed to enqueue chunk:', e);
      if (this.currentSources.length === 0) {
        this.clearWatchdog();
        this.setPlayingState(false);
      }
      return false;
    }
  }

  public stopAll() {
    this.clearWatchdog();
    this.cleanupHtmlAudio();
    this.currentSources.forEach((src) => {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {}
    });
    this.currentSources = [];
    if (this.audioContext) {
      this.nextPlayTime = this.audioContext.currentTime;
    }
    this.setPlayingState(false);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public close() {
    this.stopAll();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
  }
}

