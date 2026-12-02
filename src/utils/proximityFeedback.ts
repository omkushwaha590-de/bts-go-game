export type ThermalZone = 'cold' | 'warm' | 'hot' | 'in_range';

let audioCtx: AudioContext | null = null;
let lastPingTimestamp = 0;
let lastZone: ThermalZone | null = null;
let playedInRangeChimeForTarget = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function getThermalZone(distanceMeters: number | null): ThermalZone {
  if (distanceMeters === null) return 'cold';
  if (distanceMeters <= 15) return 'in_range';
  if (distanceMeters <= 25) return 'hot';
  if (distanceMeters <= 50) return 'warm';
  return 'cold';
}

export function resetProximitySession(): void {
  lastZone = null;
  playedInRangeChimeForTarget = false;
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  gainValue: number,
  durationSec: number,
  startOffsetSec = 0
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainValue), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Subtle camera shutter click synthesized via Web Audio API.
 */
export function playShutterSound(isMuted: boolean): void {
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  try {
    playTone(ctx, 1200, 0.12, 0.04, 0);
    playTone(ctx, 680, 0.08, 0.05, 0.035);
  } catch {
    // Ignore audio errors
  }
}

/**
 * Plays distance-scaled sonar ping & triggers smart zone-crossing haptics.
 */
export function handleProximityFeedback(
  distanceMeters: number | null,
  options: { isMuted: boolean; pingEnabled: boolean }
): void {
  if (distanceMeters === null) return;

  const zone = getThermalZone(distanceMeters);

  // Smart haptic feedback ONLY when crossing into a hotter zone
  if (lastZone !== null && zone !== lastZone) {
    const zoneRank: Record<ThermalZone, number> = {
      cold: 0,
      warm: 1,
      hot: 2,
      in_range: 3,
    };

    if (zoneRank[zone] > zoneRank[lastZone]) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          if (zone === 'in_range') {
            navigator.vibrate?.([150, 80, 200]);
          } else if (zone === 'hot') {
            navigator.vibrate?.(120);
          } else if (zone === 'warm') {
            navigator.vibrate?.(70);
          }
        } catch {
          // Ignore vibration errors
        }
      }
    }
  }

  if (zone !== 'in_range') {
    playedInRangeChimeForTarget = false;
  }
  lastZone = zone;

  // Dynamic Sonar Ping within 60m
  if (options.isMuted || !options.pingEnabled || distanceMeters > 60) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const nowMs = Date.now();

  if (zone === 'in_range') {
    if (!playedInRangeChimeForTarget) {
      playedInRangeChimeForTarget = true;
      lastPingTimestamp = nowMs;
      try {
        playTone(ctx, 740, 0.3, 0.16, 0);
        playTone(ctx, 880, 0.35, 0.24, 0.14);
      } catch {
        // Ignore audio errors
      }
    }
    return;
  }

  const intervalMs = zone === 'hot' ? 2000 : 4000;
  if (nowMs - lastPingTimestamp < intervalMs) {
    return;
  }
  lastPingTimestamp = nowMs;

  // Scale volume 0.05 (at 60m) -> 0.35 (at 15m) and pitch 440Hz -> 880Hz
  const closeness = Math.max(0, Math.min(1, (60 - distanceMeters) / 45));
  const volume = 0.05 + closeness * 0.3;
  const freq = 440 + closeness * 440;

  try {
    playTone(ctx, freq, volume, 0.22, 0);
  } catch {
    // Ignore audio errors
  }
}
