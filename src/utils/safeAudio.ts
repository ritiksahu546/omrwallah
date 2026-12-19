/**
 * Optional gentle synthesized Web Audio cues for Educational Games.
 * Uses browser Web Audio API directly — zero external audio files or network calls.
 * AudioContext is created strictly after user interaction to satisfy browser autoplay rules.
 */

let audioCtx: AudioContext | null = null;
let globalVolume = 0.65; // 0..1

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setGameAudioVolume(volume: number): void {
  if (!Number.isFinite(volume)) return;
  globalVolume = Math.max(0, Math.min(1, volume));
}

export function getGameAudioVolume(): number {
  return globalVolume;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  delaySec = 0,
  baseGain = 0.08
): void {
  if (globalVolume <= 0.01) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const peak = Math.max(0.001, baseGain * globalVolume);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delaySec);
    gain.gain.setValueAtTime(peak, ctx.currentTime + delaySec);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delaySec + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delaySec);
    osc.stop(ctx.currentTime + delaySec + durationSec);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function playKidsClickSound(enabled: boolean, volume?: number): void {
  if (!enabled) return;
  if (typeof volume === 'number') setGameAudioVolume(volume);
  playTone(440, 0.06, 'sine', 0, 0.04);
}

export function playKidsFlipSound(enabled: boolean, volume?: number): void {
  if (!enabled) return;
  if (typeof volume === 'number') setGameAudioVolume(volume);
  playTone(392, 0.07, 'triangle', 0, 0.05);
}

export function playKidsCorrectSound(enabled: boolean, volume?: number): void {
  if (!enabled) return;
  if (typeof volume === 'number') setGameAudioVolume(volume);
  playTone(523.25, 0.14, 'triangle', 0, 0.09);
  playTone(659.25, 0.18, 'triangle', 0.1, 0.09);
}

export function playKidsWrongSound(enabled: boolean, volume?: number): void {
  if (!enabled) return;
  if (typeof volume === 'number') setGameAudioVolume(volume);
  playTone(260, 0.2, 'sine', 0, 0.055);
}

export function playKidsCompleteSound(enabled: boolean, volume?: number): void {
  if (!enabled) return;
  if (typeof volume === 'number') setGameAudioVolume(volume);
  playTone(523.25, 0.15, 'triangle', 0, 0.08);
  playTone(659.25, 0.15, 'triangle', 0.12, 0.08);
  playTone(783.99, 0.26, 'triangle', 0.24, 0.09);
}

/** Optional gentle speech pronunciation via browser SpeechSynthesis (100% local). */
export function speakLocalWord(text: string, enabled: boolean, lang = 'en-IN'): boolean {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 0.88;
    utter.volume = Math.max(0.1, Math.min(1, globalVolume));
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function cancelLocalSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}
