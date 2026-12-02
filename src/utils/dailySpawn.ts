import type { BtsMember } from '../data/btsData';
import { offsetCoordinates } from './geo';

const DAILY_SPAWN_STORAGE_KEY = 'army_radar_daily_spawn_v1';
const STREAK_STORAGE_KEY = 'army_radar_streak_v1';

export interface DailyMysterySpawn {
  dateKey: string;
  memberId: string;
  isGoldenFoil: boolean;
  lat: number;
  lng: number;
  caught: boolean;
}

export interface CatchStreakState {
  currentStreak: number;
  lastCatchDate: string | null;
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

export function loadOrCreateDailySpawn(
  allMembers: BtsMember[],
  centerCoords: { lat: number; lng: number } | null
): DailyMysterySpawn | null {
  if (allMembers.length === 0) return null;
  const today = getLocalDateKey();

  try {
    const raw = localStorage.getItem(DAILY_SPAWN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyMysterySpawn;
      if (parsed.dateKey === today) {
        // If user just got GPS and spawn was previously created at fallback, we keep it or update if needed
        return parsed;
      }
    }
  } catch {
    // Ignore parse errors
  }

  const randomIndex = Math.floor(Math.random() * allMembers.length);
  const chosen = allMembers[randomIndex];
  const isGoldenFoil = Math.random() < 0.25;
  const base = centerCoords ?? { lat: 23.0225, lng: 72.5714 };
  const distanceMeters = 8 + Math.random() * 6; // 8m - 14m
  const bearing = Math.floor(Math.random() * 360);
  const coords = offsetCoordinates(base.lat, base.lng, distanceMeters, bearing);

  const spawn: DailyMysterySpawn = {
    dateKey: today,
    memberId: chosen.id,
    isGoldenFoil,
    lat: coords.lat,
    lng: coords.lng,
    caught: false,
  };

  try {
    localStorage.setItem(DAILY_SPAWN_STORAGE_KEY, JSON.stringify(spawn));
  } catch {
    // Ignore storage errors
  }

  return spawn;
}

export function markDailySpawnCaught(): DailyMysterySpawn | null {
  try {
    const raw = localStorage.getItem(DAILY_SPAWN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyMysterySpawn;
    const updated: DailyMysterySpawn = { ...parsed, caught: true };
    localStorage.setItem(DAILY_SPAWN_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return null;
  }
}

export function getTimeUntilMidnight(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export function loadStreak(): CatchStreakState {
  try {
    const raw = localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return { currentStreak: 0, lastCatchDate: null };
    const parsed = JSON.parse(raw) as CatchStreakState;
    const today = getLocalDateKey();
    const yesterday = getYesterdayDateKey();

    if (
      parsed.lastCatchDate &&
      parsed.lastCatchDate !== today &&
      parsed.lastCatchDate !== yesterday
    ) {
      return { currentStreak: 0, lastCatchDate: parsed.lastCatchDate };
    }
    return parsed;
  } catch {
    return { currentStreak: 0, lastCatchDate: null };
  }
}

export function recordDailyCatchStreak(): CatchStreakState {
  const today = getLocalDateKey();
  const yesterday = getYesterdayDateKey();
  const current = loadStreak();

  let nextStreak = current.currentStreak;
  if (current.lastCatchDate === today) {
    nextStreak = Math.max(1, current.currentStreak);
  } else if (current.lastCatchDate === yesterday) {
    nextStreak = current.currentStreak + 1;
  } else {
    nextStreak = 1;
  }

  const nextState: CatchStreakState = {
    currentStreak: nextStreak,
    lastCatchDate: today,
  };

  try {
    localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage errors
  }

  return nextState;
}
