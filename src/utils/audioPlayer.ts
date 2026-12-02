import { getAudioBlobFromIdb } from './customStorage';

const MUTE_STORAGE_KEY = 'army_radar_muted';
const MAX_CLIP_DURATION_MS = 6000;
const IDB_AUDIO_PREFIX = 'idb:';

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
