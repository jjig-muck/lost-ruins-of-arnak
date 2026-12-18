// Web Audio API 프로시저럴 보드게임 효과음 + 모바일 햅틱 진동

const SOUND_KEY = 'arnak-sound-on';

let soundOn = true;
try {
  soundOn = localStorage.getItem(SOUND_KEY) !== '0';
} catch {
  soundOn = true;
}

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (!soundOn || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  return soundOn;
}

export function setSoundEnabled(on: boolean): void {
  soundOn = on;
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    /* 무시 */
  }
}

export function triggerHaptic(ms = 12): void {
  if (!soundOn || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}

export type SoundCue = 'tap' | 'card' | 'resource' | 'discover' | 'guardian' | 'research' | 'round';

export function playSound(cue: SoundCue): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playTone = (freq: number, dur: number, type: OscillatorType, gainVal = 0.08, delay = 0) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + delay);
    gain.gain.setValueAtTime(0.001, now + delay);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + dur + 0.02);
  };

  switch (cue) {
    case 'tap':
      playTone(540, 0.05, 'triangle', 0.04);
      triggerHaptic(8);
      break;
    case 'card':
      playTone(320, 0.08, 'sine', 0.06);
      playTone(480, 0.09, 'triangle', 0.05, 0.04);
      triggerHaptic(12);
      break;
    case 'resource':
      playTone(660, 0.09, 'sine', 0.07);
      playTone(880, 0.12, 'triangle', 0.06, 0.05);
      triggerHaptic(15);
      break;
    case 'discover':
      playTone(392, 0.12, 'triangle', 0.08);
      playTone(523, 0.14, 'triangle', 0.08, 0.07);
      playTone(659, 0.22, 'sine', 0.09, 0.14);
      triggerHaptic(24);
      break;
    case 'guardian':
      playTone(220, 0.14, 'sawtooth', 0.05);
      playTone(440, 0.15, 'triangle', 0.08, 0.08);
      playTone(660, 0.24, 'sine', 0.09, 0.16);
      triggerHaptic(30);
      break;
    case 'research':
      playTone(523, 0.1, 'sine', 0.07);
      playTone(784, 0.18, 'sine', 0.08, 0.06);
      triggerHaptic(16);
      break;
    case 'round':
      playTone(330, 0.14, 'triangle', 0.08);
      playTone(440, 0.14, 'triangle', 0.08, 0.08);
      playTone(554, 0.24, 'triangle', 0.09, 0.16);
      triggerHaptic(20);
      break;
  }
}
