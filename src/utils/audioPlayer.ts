import { getAudioBlobFromIdb } from './customStorage';
import { getMedia } from './mediaStore';
import { unlockAudioContext } from './proximityFeedback';

const MUTE_STORAGE_KEY = 'army_radar_muted';
const MAX_CLIP_DURATION_MS = 6000;
const IDB_AUDIO_PREFIX = 'idb:';
const MEDIA_STORE_PREFIX = 'media:';

let currentAudio: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let stopTimerId: number | null = null;
let activePlaybackToken = 0;

function readInitialMuteState(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

let mutedState = readInitialMuteState();

export function isMuted(): boolean {
  return mutedState;
}

export function setMuted(muted: boolean): void {
  mutedState = muted;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
  } catch {
    // Ignore storage errors in restricted contexts
  }
  if (muted) {
    stopAudio();
  }
}

export function toggleMute(): boolean {
  const next = !mutedState;
  setMuted(next);
  return next;
}

/**
 * Unlocks Web Audio & HTML5 Audio playback inside a user tap handler
 * for iOS Safari and mobile Chrome.
 */
export function unlockAudio(): void {
  unlockAudioContext();
}

let sfxCtx: AudioContext | null = null;

function getSfxContext(): AudioContext | null {
  if (typeof window === 'undefined' || mutedState) return null;
  if (!sfxCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    try {
      sfxCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sfxCtx.state === 'suspended') {
    void sfxCtx.resume().catch(() => {});
  }
  return sfxCtx;
}

function synthTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  gainVal = 0.14,
  delaySec = 0
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playTapPop(): void {
  const ctx = getSfxContext();
  if (!ctx) return;
  try {
    synthTone(ctx, 520, 820, 0.06, 'sine', 0.1);
  } catch {
    // Ignore
  }
}

export function playBallWhoosh(): void {
  const ctx = getSfxContext();
  if (!ctx) return;
  try {
    synthTone(ctx, 260, 740, 0.22, 'sine', 0.14);
  } catch {
    // Ignore
  }
}

export function playBallTick(): void {
  const ctx = getSfxContext();
  if (!ctx) return;
  try {
    synthTone(ctx, 420, 310, 0.07, 'square', 0.08);
  } catch {
    // Ignore
  }
}

export function playLevelUpFanfare(): void {
  const ctx = getSfxContext();
  if (!ctx) return;
  try {
    synthTone(ctx, 523.25, 523.25, 0.11, 'triangle', 0.14, 0);
    synthTone(ctx, 659.25, 659.25, 0.11, 'triangle', 0.14, 0.09);
    synthTone(ctx, 783.99, 783.99, 0.12, 'triangle', 0.15, 0.18);
    synthTone(ctx, 1046.5, 1046.5, 0.26, 'triangle', 0.18, 0.28);
  } catch {
    // Ignore
  }
}

export function stopAudio(): void {
  activePlaybackToken += 1;

  if (stopTimerId !== null) {
    window.clearTimeout(stopTimerId);
    stopTimerId = null;
  }

  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio.src = '';
    } catch {
      // Ignore cleanup errors
    }
    currentAudio = null;
  }

  if (currentObjectUrl) {
    try {
      URL.revokeObjectURL(currentObjectUrl);
    } catch {
      // Ignore revoke errors
    }
    currentObjectUrl = null;
  }
}

export async function playClip(src: string): Promise<void> {
  stopAudio();

  if (mutedState || !src) {
    return;
  }

  const token = activePlaybackToken;

  try {
    let resolvedSrc = src;

    if (src.startsWith(IDB_AUDIO_PREFIX)) {
      const key = src.slice(IDB_AUDIO_PREFIX.length);
      const blob = await getAudioBlobFromIdb(key);
      if (!blob || token !== activePlaybackToken || mutedState) {
        return;
      }
      resolvedSrc = URL.createObjectURL(blob);
      currentObjectUrl = resolvedSrc;
    } else if (src.startsWith(MEDIA_STORE_PREFIX)) {
      const key = src.slice(MEDIA_STORE_PREFIX.length);
      const stored = await getMedia<Blob | string>(key);
      if (!stored || token !== activePlaybackToken || mutedState) {
        return;
      }
      if (stored instanceof Blob) {
        resolvedSrc = URL.createObjectURL(stored);
        currentObjectUrl = resolvedSrc;
      } else {
        resolvedSrc = stored;
      }
    }

    const audio = new Audio(resolvedSrc);
    audio.volume = 0.85;

    audio.addEventListener('error', () => {
      if (currentAudio === audio) {
        stopAudio();
      }
    });

    audio.addEventListener('ended', () => {
      if (currentAudio === audio) {
        stopAudio();
      }
    });

    currentAudio = audio;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (currentAudio === audio) {
          stopAudio();
        }
      });
    }

    stopTimerId = window.setTimeout(() => {
      if (currentAudio === audio) {
        stopAudio();
      }
    }, MAX_CLIP_DURATION_MS);
  } catch {
    stopAudio();
  }
}
