import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookHeart,
  Compass,
  Flame,
  Plus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AddCharacterModal } from './components/AddCharacterModal';
import { CameraCatchModal } from './components/CameraCatchModal';
import { EditCharacterModal } from './components/EditCharacterModal';
import { PhotocardBinder } from './components/PhotocardBinder';
import { RadarView, type GpsStatus, type UserCoordinates } from './components/RadarView';
import {
  BTS_MEMBERS,
  BTS_TEAMS,
  CATCH_RADIUS_METERS,
  type BtsMember,
  type BtsTeam,
  type CaughtMap,
  type CustomCoordsMap,
  type MemberId,
} from './data/btsData';
import {
  isMuted,
  playTapPop,
  stopAudio,
  toggleMute,
  unlockAudio,
} from './utils/audioPlayer';
import {
  deleteAudioBlobFromIdb,
  getMemberAudioPath,
  loadCustomCharacters,
  loadMediaOverrides,
  resolveMemberPhotoPool,
  saveCustomCharacters,
  saveMediaOverrides,
  type CharacterMediaMap,
  type CharacterMediaOverride,
} from './utils/customStorage';
import {
  loadOrCreateDailySpawn,
  loadStreak,
  markDailySpawnCaught,
  recordDailyCatchStreak,
  type CatchStreakState,
  type DailyMysterySpawn,
} from './utils/dailySpawn';
import { calculateDistanceMeters, offsetCoordinates } from './utils/geo';
import {
  getNotificationPermission,
  registerNotificationServiceWorker,
  requestNotificationPermission,
  sendProximityNotification,
  type NotificationPermissionState,
} from './utils/notifications';
import {
  handleProximityFeedback,
  unlockAudioContext,
} from './utils/proximityFeedback';
import {
  disableScreenWakeLock,
  enableScreenWakeLock,
  isWakeLockSupported,
} from './utils/wakeLock';

type ActiveTab = 'radar' | 'cards';

const STORAGE_KEYS = {
  caught: 'army_radar_caught_v1',
  customCoords: 'army_radar_custom_coords_v1',
  friendshipNote: 'army_radar_friendship_note_v1',
  pingEnabled: 'army_radar_ping_enabled_v1',
  xp: 'army_radar_xp_v1',
} as const;

const DEFAULT_FRIENDSHIP_NOTE = 'Borahae forever! Best ARMY adventure ever 💜';

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('radar');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [caughtMap, setCaughtMap] = useState<CaughtMap>(() =>
    loadJsonStorage<CaughtMap>(STORAGE_KEYS.caught, {})
  );
  const [customCoords, setCustomCoords] = useState<CustomCoordsMap>(() =>
    loadJsonStorage<CustomCoordsMap>(STORAGE_KEYS.customCoords, {})
  );
  const [customCharacters, setCustomCharacters] = useState<BtsMember[]>(() =>
    loadCustomCharacters()
  );
  const [mediaOverrides, setMediaOverrides] = useState<CharacterMediaMap>(() =>
    loadMediaOverrides()
  );
  const [editingMember, setEditingMember] = useState<BtsMember | null>(null);
  const [xp, setXp] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.xp);
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  });

  const [friendshipNote, setFriendshipNote] = useState<string>(() => {
    try {
      return (
        localStorage.getItem(STORAGE_KEYS.friendshipNote) ?? DEFAULT_FRIENDSHIP_NOTE
      );
    } catch {
      return DEFAULT_FRIENDSHIP_NOTE;
    }
  });

  const [muted, setMutedState] = useState<boolean>(() => isMuted());
  const [pingEnabled, setPingEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.pingEnabled);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [arHuntSession, setArHuntSession] = useState<{
    member: BtsMember;
    photoPool: string[];
    targetBearing: number;
  } | null>(null);

  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('loading');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const lastScatterAnchorRef = useRef<{ lat: number; lng: number } | null>(null);

  const [streak, setStreak] = useState<CatchStreakState>(() => loadStreak());
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermission());
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const wakeLockSupported = useMemo(() => isWakeLockSupported(), []);

  useEffect(() => {
    void registerNotificationServiceWorker();
    return () => {
      void disableScreenWakeLock();
    };
  }, []);

  const allMembers = useMemo(
    () => [...BTS_MEMBERS, ...customCharacters],
    [customCharacters]
  );

  const [dailySpawn, setDailySpawn] = useState<DailyMysterySpawn | null>(() =>
    loadOrCreateDailySpawn([...BTS_MEMBERS, ...loadCustomCharacters()], null)
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.caught, JSON.stringify(caughtMap));
    } catch {
      // Ignore
    }
  }, [caughtMap]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.xp, String(xp));
    } catch {
      // Ignore
    }
  }, [xp]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customCoords, JSON.stringify(customCoords));
    } catch {
      // Ignore
    }
  }, [customCoords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.pingEnabled, String(pingEnabled));
    } catch {
      // Ignore
    }
  }, [pingEnabled]);

  useEffect(() => {
    saveCustomCharacters(customCharacters);
  }, [customCharacters]);

  useEffect(() => {
    saveMediaOverrides(mediaOverrides);
  }, [mediaOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.friendshipNote, friendshipNote);
    } catch {
      // Ignore
    }
  }, [friendshipNote]);

  // Live GPS tracking with indoor timeout fallback
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('unsupported');
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    let activeWatchId: number | null = null;
    let usingFallback = false;

    const startWatch = (highAccuracy: boolean) => {
      if (activeWatchId !== null) {
        navigator.geolocation.clearWatch(activeWatchId);
      }

      activeWatchId = navigator.geolocation.watchPosition(
        (position) => {
          const nextLat = position.coords.latitude;
          const nextLng = position.coords.longitude;
          const nextAcc = position.coords.accuracy;

          setUserLocation((prev) => {
            if (prev) {
              const movedMeters = calculateDistanceMeters(
                prev.lat,
                prev.lng,
                nextLat,
                nextLng
              );
              const prevAcc = prev.accuracy ?? 999;
              if (movedMeters < 3 && nextAcc >= prevAcc * 0.7) {
                return prev;
              }
            }
            return {
              lat: nextLat,
              lng: nextLng,
              accuracy: nextAcc,
            };
          });
          setGpsStatus('active');
          setGpsError(null);
        },
        (error) => {
          if (error.code === 3 && highAccuracy && !usingFallback) {
            usingFallback = true;
            startWatch(false);
            return;
          }
          setGpsStatus('denied');
          setGpsError(error.message || 'Unable to retrieve GPS location.');
        },
        highAccuracy
          ? { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
          : { enableHighAccuracy: false, maximumAge: 10000, timeout: 15000 }
      );
    };

    startWatch(true);

    return () => {
      if (activeWatchId !== null) {
        navigator.geolocation.clearWatch(activeWatchId);
      }
    };
  }, []);

  // Auto-scatter default members within 5m-26m on first GPS lock
  useEffect(() => {
    if (!userLocation) return;

    const anchor = lastScatterAnchorRef.current;
    const movedFarFromAnchor =
      anchor !== null &&
      calculateDistanceMeters(
        anchor.lat,
        anchor.lng,
        userLocation.lat,
        userLocation.lng
      ) > 120;

    if (anchor !== null && !movedFarFromAnchor) return;
    lastScatterAnchorRef.current = {
      lat: userLocation.lat,
      lng: userLocation.lng,
    };

    const distances = [5, 8, 11, 14, 18, 22, 26];
    setCustomCoords((prev) => {
      const next = { ...prev };
      let changed = false;

      BTS_MEMBERS.forEach((member, idx) => {
        if (caughtMap[member.id]) return;
        const existing = prev[member.id];
        const currentLat = existing ? existing.lat : member.lat;
        const currentLng = existing ? existing.lng : member.lng;
        const dist = calculateDistanceMeters(
          userLocation.lat,
          userLocation.lng,
          currentLat,
          currentLng
        );

        if ((!existing && dist > 120) || movedFarFromAnchor) {
          next[member.id] = offsetCoordinates(
            userLocation.lat,
            userLocation.lng,
            distances[idx % distances.length],
            (idx * 52 + 15) % 360
          );
          changed = true;
        }
      });

      return changed ? next : prev;
    });

    setDailySpawn((prev) => {
      if (!prev) return loadOrCreateDailySpawn(allMembers, userLocation);
      const dist = calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        prev.lat,
        prev.lng
      );
      if (!prev.caught && dist > 120) {
        const nearby = offsetCoordinates(
          userLocation.lat,
          userLocation.lng,
          6 + Math.random() * 6,
          Math.floor(Math.random() * 360)
        );
        const updated: DailyMysterySpawn = {
          ...prev,
          lat: nearby.lat,
          lng: nearby.lng,
        };
        try {
          localStorage.setItem(
            'army_radar_daily_spawn_v1',
            JSON.stringify(updated)
          );
        } catch {
          // Ignore
        }
        return updated;
      }
      return prev;
    });
  }, [userLocation, allMembers, caughtMap]);

  // Proximity sonar ping, smart haptics, and notifications
  const { closestUncaughtDist, anyTargetInRange } = useMemo(() => {
    if (!userLocation) {
      return { closestUncaughtDist: null, anyTargetInRange: false };
    }
    let minDist: number | null = null;
    for (const member of allMembers) {
      if (caughtMap[member.id]) continue;
      const override = customCoords[member.id];
      const d = calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        override ? override.lat : member.lat,
        override ? override.lng : member.lng
      );
      if (minDist === null || d < minDist) minDist = d;
    }
    if (dailySpawn && !dailySpawn.caught) {
      const dd = calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        dailySpawn.lat,
        dailySpawn.lng
      );
      if (minDist === null || dd < minDist) minDist = dd;
    }
    return {
      closestUncaughtDist: minDist,
      anyTargetInRange: minDist !== null && minDist <= CATCH_RADIUS_METERS,
    };
  }, [userLocation, allMembers, caughtMap, customCoords, dailySpawn]);

  useEffect(() => {
    if (!userLocation) return;

    let closestInRangeMember: BtsMember | null = null;
    for (const member of allMembers) {
      if (caughtMap[member.id]) continue;
      const override = customCoords[member.id];
      const dist = calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        override ? override.lat : member.lat,
        override ? override.lng : member.lng
      );
      if (dist <= CATCH_RADIUS_METERS) {
        closestInRangeMember = member;
        break;
      }
    }

    handleProximityFeedback(closestUncaughtDist, {
      isMuted: muted,
      pingEnabled,
    });

    if (closestInRangeMember) {
      void sendProximityNotification(
        closestInRangeMember.stageName,
        closestInRangeMember.id
      );
    }
  }, [
    userLocation,
    allMembers,
    caughtMap,
    customCoords,
    closestUncaughtDist,
    muted,
    pingEnabled,
  ]);

  const handleScatterNearby = () => {
    if (!userLocation) return;
    unlockAudioContext();
    const distances = [5, 8, 11, 14, 18, 22, 26];
    setCustomCoords((prev) => {
      const next = { ...prev };
      allMembers.forEach((member, idx) => {
        if (!caughtMap[member.id]) {
          next[member.id] = offsetCoordinates(
            userLocation.lat,
            userLocation.lng,
            distances[idx % distances.length],
            (idx * 52 + Math.floor(Math.random() * 25)) % 360
          );
        }
      });
      return next;
    });
  };

  const caughtCount = useMemo(
    () => allMembers.filter((m) => Boolean(caughtMap[m.id])).length,
    [allMembers, caughtMap]
  );

  // XP Leveling System (LVL 1 -> LVL 10)
  const level = Math.min(10, Math.floor(xp / 200) + 1);
  const xpProgressPercent = level >= 10 ? 100 : ((xp % 200) / 200) * 100;
  const hunterRank =
    level >= 9
      ? 'Borahae Master'
      : level >= 6
        ? 'Borahae Hunter'
        : level >= 4
          ? 'Signal Seeker'
          : level >= 2
            ? 'Tracker'
            : 'Rookie';

  const commitCatchAndTeams = (memberId: MemberId, bonusXp = 0): BtsTeam[] => {
    const prevStreakDate = streak.lastCatchDate;
    const updatedStreak = recordDailyCatchStreak();
    setStreak(updatedStreak);

    let gainedXp = 100 + bonusXp;
    if (updatedStreak.lastCatchDate !== prevStreakDate) {
      gainedXp += 50; // +50 XP daily streak bonus
    }

    if (caughtMap[memberId]) {
      setXp((prev) => prev + gainedXp);
      return [];
    }

    const nextCaught: CaughtMap = {
      ...caughtMap,
      [memberId]: { caughtAt: new Date().toISOString() },
    };
    setCaughtMap(nextCaught);

    const newlyUnlocked = BTS_TEAMS.filter((team) => {
      const wasAlreadyComplete = team.requiredIds.every((id) =>
        Boolean(caughtMap[id])
      );
      const isNowComplete = team.requiredIds.every((id) =>
        Boolean(nextCaught[id])
      );
      return (
        !wasAlreadyComplete &&
        isNowComplete &&
        team.requiredIds.some((id) => id === memberId)
      );
    });

    if (newlyUnlocked.length > 0) {
      gainedXp += newlyUnlocked.length * 250; // +250 XP per Team unlock
    }
    setXp((prev) => prev + gainedXp);

    return newlyUnlocked;
  };

  const handleCatchDailySpawn = (memberId: MemberId, bonusXp = 0): BtsTeam[] => {
    const updated = markDailySpawnCaught();
    if (updated) {
      setDailySpawn(updated);
    }
    return commitCatchAndTeams(memberId, bonusXp);
  };

  const handleSetMemberSpot = (memberId: MemberId) => {
    if (!userLocation) return;
    setCustomCoords((prev) => ({
      ...prev,
      [memberId]: {
        lat: userLocation.lat,
        lng: userLocation.lng,
      },
    }));
  };

  const handleSaveCustomCharacter = (character: BtsMember) => {
    setCustomCharacters((prev) => [...prev, character]);
  };

  const handleSaveMediaOverride = (
    memberId: string,
    next: CharacterMediaOverride
  ) => {
    setMediaOverrides((prev) => ({
      ...prev,
      [memberId]: next,
    }));
  };

  const handleDeleteCustomCharacter = (memberId: MemberId) => {
    const target = customCharacters.find((c) => c.id === memberId);
    if (target?.audioPath.startsWith('idb:')) {
      void deleteAudioBlobFromIdb(target.audioPath.slice(4));
    }
    setCustomCharacters((prev) => prev.filter((c) => c.id !== memberId));
    setCaughtMap((prev) => {
      const copy = { ...prev };
      delete copy[memberId];
      return copy;
    });
    setCustomCoords((prev) => {
      const copy = { ...prev };
      delete copy[memberId];
      return copy;
    });
  };

  const handleToggleMute = () => {
    unlockAudio();
    const nextMuted = toggleMute();
    setMutedState(nextMuted);
    if (!nextMuted) playTapPop();
  };

  const handleTogglePing = () => {
    unlockAudio();
    setPingEnabled((prev) => !prev);
  };

  const handleRequestNotifications = async () => {
    unlockAudio();
    playTapPop();
    const result = await requestNotificationPermission();
    setNotificationPermission(result);
  };

  const handleToggleWakeLock = async () => {
    if (wakeLockEnabled) {
      await disableScreenWakeLock();
      setWakeLockEnabled(false);
    } else {
      const ok = await enableScreenWakeLock();
      setWakeLockEnabled(ok);
    }
  };

  const handleResetProgress = () => {
    stopAudio();
    setCaughtMap({});
    setXp(0);
  };

  const launchArHuntForMember = async (member: BtsMember) => {
    unlockAudio();
    playTapPop();
    const DOE =
      typeof DeviceOrientationEvent !== 'undefined'
        ? (DeviceOrientationEvent as unknown as {
            requestPermission?: () => Promise<string>;
          })
        : null;
    if (typeof DOE?.requestPermission === 'function') {
      void DOE.requestPermission().catch(() => {});
    }

    const pool = await resolveMemberPhotoPool(member, mediaOverrides);
    setArHuntSession({
      member,
      photoPool: pool,
      targetBearing: Math.floor(Math.random() * 360),
    });
  };

  const handleOpenAlwaysOnArHunt = () => {
    const uncaught = allMembers.filter((m) => !caughtMap[m.id]);
    let target: BtsMember = uncaught[0] ?? allMembers[0];

    if (uncaught.length > 0 && userLocation) {
      let bestDist = Infinity;
      for (const m of uncaught) {
        const override = customCoords[m.id];
        const dist = calculateDistanceMeters(
          userLocation.lat,
          userLocation.lng,
          override ? override.lat : m.lat,
          override ? override.lng : m.lng
        );
        if (dist < bestDist) {
          bestDist = dist;
          target = m;
        }
      }
    }

    if (target) {
      void launchArHuntForMember(target);
    }
  };

  const handleNextArTarget = () => {
    const remaining = allMembers.filter(
      (m) => !caughtMap[m.id] && m.id !== arHuntSession?.member.id
    );
    const nextMember = remaining[0] ?? allMembers[0];
    if (nextMember) {
      void launchArHuntForMember(nextMember);
    }
  };

  return (
    <div className="relative mx-auto h-dvh max-w-[430px] overflow-hidden border-x border-purple-900/40 bg-[#0d0618] text-white shadow-2xl">
      {/* Top Floating Game HUD Bar */}
      <header className="pointer-events-none absolute inset-x-3 top-3 z-[450] flex items-center justify-between gap-2">
        {/* Top-Left: Trainer Avatar + Level Pill + XP Bar */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border-2 border-purple-400/50 bg-[#140924]/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#f5c542] bg-gradient-to-br from-[#9b51e0] to-[#2e1065] text-sm shadow">
            💜
            <span className="font-game absolute -bottom-1 rounded-full bg-[#f5c542] px-1.5 text-[8px] font-bold text-[#1a0d2e]">
              L{level}
            </span>
          </div>

          <div className="min-w-[82px]">
            <div className="flex items-center justify-between gap-1">
              <span className="font-game text-[11px] font-bold text-white">
                {hunterRank}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9b51e0] to-[#f5c542] transition-all duration-500"
                style={{ width: `${xpProgressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top-Right: Currency / Streak Pills & Floating Action Icons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <span className="font-game inline-flex items-center gap-0.5 rounded-full border-2 border-[#f5c542]/50 bg-[#140924]/90 px-2 py-1 text-[11px] font-bold text-[#f5c542] shadow-lg backdrop-blur-md">
            <Flame className="h-3.5 w-3.5" />
            {streak.currentStreak}
          </span>

          <span className="font-game inline-flex items-center gap-0.5 rounded-full border-2 border-purple-400/50 bg-[#140924]/90 px-2 py-1 text-[11px] font-bold text-white tabular-nums shadow-lg backdrop-blur-md">
            💜 {caughtCount}/{allMembers.length}
          </span>

          <button
            type="button"
            onClick={() => {
              playTapPop();
              setShowAddModal(true);
            }}
            aria-label="Add Custom Character"
            className="btn-game-purple flex h-8 w-8 items-center justify-center rounded-full text-white"
          >
            <Plus className="h-4 w-4" />
          </button>

          {notificationPermission !== 'unsupported' &&
            notificationPermission !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                aria-label="Enable Alerts"
                className="btn-game-gold flex h-8 w-8 items-center justify-center rounded-full"
              >
                <Bell className="h-3.5 w-3.5" />
              </button>
            )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="btn-game-dark flex h-8 w-8 items-center justify-center rounded-full text-purple-100"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#f5c542]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content: Full-Bleed Map OR Scrollable Photocard Deck */}
      {activeTab === 'radar' ? (
        <RadarView
          members={allMembers}
          caughtMap={caughtMap}
          customCoords={customCoords}
          mediaOverrides={mediaOverrides}
          userLocation={userLocation}
          gpsStatus={gpsStatus}
          gpsError={gpsError}
          demoMode={demoMode}
          pingEnabled={pingEnabled}
          wakeLockEnabled={wakeLockEnabled}
          wakeLockSupported={wakeLockSupported}
          notificationPermission={notificationPermission}
          dailySpawn={dailySpawn}
          drawerOpen={drawerOpen}
          onCloseDrawer={() => setDrawerOpen(false)}
          onToggleDemoMode={() => {
            unlockAudioContext();
            setDemoMode((prev) => !prev);
          }}
          onTogglePing={handleTogglePing}
          onToggleWakeLock={handleToggleWakeLock}
          onRequestNotifications={handleRequestNotifications}
          onCatchMember={commitCatchAndTeams}
          onCatchDailySpawn={handleCatchDailySpawn}
          onEditCharacterMedia={setEditingMember}
          onSetMemberSpot={handleSetMemberSpot}
          onScatterNearby={handleScatterNearby}
        />
      ) : (
        <main className="h-dvh overflow-y-auto px-4 pt-20">
          <PhotocardBinder
            members={allMembers}
            teams={BTS_TEAMS}
            caughtMap={caughtMap}
            mediaOverrides={mediaOverrides}
            friendshipNote={friendshipNote}
            onUpdateFriendshipNote={setFriendshipNote}
            onEditCharacterMedia={setEditingMember}
            onDeleteCustomCharacter={handleDeleteCustomCharacter}
            onResetProgress={handleResetProgress}
          />
        </main>
      )}

      {/* Pokémon GO-Style Floating Circular Action Orbs */}
      <nav
        aria-label="Game action orbs"
        className="pointer-events-none fixed inset-x-0 bottom-5 z-[450] mx-auto flex max-w-[430px] items-end justify-center gap-7 px-6 pb-[env(safe-area-inset-bottom)]"
      >
        {/* Left Orb: Radar Pulse / Clues */}
        <button
          type="button"
          onClick={() => {
            playTapPop();
            if (activeTab !== 'radar') {
              setActiveTab('radar');
            } else {
              setDrawerOpen(true);
            }
          }}
          aria-label="Clues & Radar"
          className={`pointer-events-auto flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 text-white shadow-xl transition active:scale-95 ${
            activeTab === 'radar'
              ? 'border-purple-300 bg-gradient-to-b from-[#7c3aed] to-[#2e1065]'
              : 'border-white/25 bg-[#160b26]/90'
          }`}
        >
          <Compass className="h-5 w-5 text-[#f5c542]" />
          <span className="font-game text-[9px] font-bold">
            {activeTab === 'radar' ? 'Clues' : 'Map'}
          </span>
        </button>

        {/* Center Large Glowing ARMY Bomb / Hunt Orb */}
        <button
          type="button"
          onClick={handleOpenAlwaysOnArHunt}
          aria-label="Open AR Camera Hunt"
          className={`pointer-events-auto relative flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-[3px] text-white shadow-2xl transition active:scale-95 ${
            anyTargetInRange
              ? 'animate-bounce border-[#f5c542] bg-gradient-to-b from-[#ffe066] via-[#f59e0b] to-[#9b51e0] shadow-[0_0_32px_#f5c542]'
              : 'border-[#f5c542]/80 bg-gradient-to-b from-[#b86bff] via-[#7c3aed] to-[#2e1065] shadow-[0_0_24px_rgba(155,81,224,0.8)]'
          }`}
        >
          <span className="text-2xl leading-none">💜</span>
          <span className="font-game mt-0.5 text-[9px] font-bold tracking-wide text-[#f5c542] uppercase">
            AR Hunt
          </span>
        </button>

        {/* Right Orb: Photocard Deck */}
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setActiveTab((prev) => (prev === 'cards' ? 'radar' : 'cards'));
          }}
          aria-label="Photocard Deck"
          className={`pointer-events-auto flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 text-white shadow-xl transition active:scale-95 ${
            activeTab === 'cards'
              ? 'border-[#f5c542] bg-gradient-to-b from-[#9b51e0] to-[#3b0764]'
              : 'border-white/25 bg-[#160b26]/90'
          }`}
        >
          <BookHeart className="h-5 w-5 text-[#f5c542]" />
          <span className="font-game text-[9px] font-bold">Deck</span>
        </button>
      </nav>

      {/* Add Custom Character Modal */}
      {showAddModal && (
        <AddCharacterModal
          userLocation={userLocation}
          onSaveCharacter={handleSaveCustomCharacter}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {/* Edit Photos / Song Modal */}
      {editingMember && (
        <EditCharacterModal
          member={editingMember}
          override={mediaOverrides[editingMember.id]}
          onSaveOverride={handleSaveMediaOverride}
          onClose={() => setEditingMember(null)}
        />
      )}

      {/* Always-Available AR Hunt Camera */}
      {arHuntSession && (
        <CameraCatchModal
          member={arHuntSession.member}
          photoPool={arHuntSession.photoPool}
          audioOverride={getMemberAudioPath(arHuntSession.member, mediaOverrides)}
          targetBearing={arHuntSession.targetBearing}
          hasNextTarget={allMembers.some(
            (m) => !caughtMap[m.id] && m.id !== arHuntSession.member.id
          )}
          onNextTarget={handleNextArTarget}
          onCatchComplete={commitCatchAndTeams}
          onClose={() => setArHuntSession(null)}
        />
      )}
    </div>
  );
}

export default App;
