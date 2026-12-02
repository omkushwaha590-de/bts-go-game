import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BookHeart, Camera, Flame, Plus, Radar, Volume2, VolumeX } from 'lucide-react';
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
import { isMuted, stopAudio, toggleMute, unlockAudio } from './utils/audioPlayer';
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

  // Persist caught members
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.caught, JSON.stringify(caughtMap));
    } catch {
      // Ignore storage errors
    }
  }, [caughtMap]);

  // Persist custom coordinates
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customCoords, JSON.stringify(customCoords));
    } catch {
      // Ignore storage errors
    }
  }, [customCoords]);

  // Persist ping toggle
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.pingEnabled, String(pingEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [pingEnabled]);

  // Persist custom characters
  useEffect(() => {
    saveCustomCharacters(customCharacters);
  }, [customCharacters]);

  // Persist character media overrides (extra photos & custom songs)
  useEffect(() => {
    saveMediaOverrides(mediaOverrides);
  }, [mediaOverrides]);

  // Persist friendship note
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.friendshipNote, friendshipNote);
    } catch {
      // Ignore storage errors
    }
  }, [friendshipNote]);

  // Live GPS tracking with automatic indoor low-accuracy fallback on TIMEOUT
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
          // TIMEOUT (code 3) on high-accuracy -> fall back to indoor network/Wi-Fi GPS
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

  // Auto-scatter default members within 5m-26m on first GPS lock, or re-anchor
  // if coarse initial GPS jumped > 120m to a real GPS lock.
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

  // Proximity sonar ping, smart haptics, and browser notifications
  useEffect(() => {
    if (!userLocation) return;

    let closestUncaughtDist: number | null = null;
    let closestInRangeMember: BtsMember | null = null;

    for (const member of allMembers) {
      if (caughtMap[member.id]) continue;
      const override = customCoords[member.id];
      const lat = override ? override.lat : member.lat;
      const lng = override ? override.lng : member.lng;
      const dist = calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        lat,
        lng
      );

      if (closestUncaughtDist === null || dist < closestUncaughtDist) {
        closestUncaughtDist = dist;
      }
      if (dist <= CATCH_RADIUS_METERS && !closestInRangeMember) {
        closestInRangeMember = member;
      }
    }

    if (dailySpawn && !dailySpawn.caught) {
      const dailyDist = calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        dailySpawn.lat,
        dailySpawn.lng
      );
      if (closestUncaughtDist === null || dailyDist < closestUncaughtDist) {
        closestUncaughtDist = dailyDist;
      }
      if (dailyDist <= CATCH_RADIUS_METERS && !closestInRangeMember) {
        closestInRangeMember =
          allMembers.find((m) => m.id === dailySpawn.memberId) ?? null;
      }
    }

    handleProximityFeedback(closestUncaughtDist, {
      isMuted: muted,
      pingEnabled,
    });

    if (closestInRangeMember) {
      sendProximityNotification(
        closestInRangeMember.stageName,
        closestInRangeMember.id
      );
    }
  }, [userLocation, allMembers, caughtMap, customCoords, dailySpawn, muted, pingEnabled]);

  const handleScatterNearby = () => {
    if (!userLocation) return;
    unlockAudioContext();
    const distances = [8, 12, 17, 23, 30, 38, 46];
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

  const commitCatchAndTeams = (memberId: MemberId): BtsTeam[] => {
    const updatedStreak = recordDailyCatchStreak();
    setStreak(updatedStreak);

    if (caughtMap[memberId]) {
      return [];
    }

    const nextCaught: CaughtMap = {
      ...caughtMap,
      [memberId]: { caughtAt: new Date().toISOString() },
    };
    setCaughtMap(nextCaught);

    return BTS_TEAMS.filter((team) => {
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
  };

  const handleCatchDailySpawn = (memberId: MemberId): BtsTeam[] => {
    const updated = markDailySpawnCaught();
    if (updated) {
      setDailySpawn(updated);
    }
    return commitCatchAndTeams(memberId);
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
    unlockAudioContext();
    const nextMuted = toggleMute();
    setMutedState(nextMuted);
  };

  const handleTogglePing = () => {
    unlockAudioContext();
    setPingEnabled((prev) => !prev);
  };

  const handleRequestNotifications = async () => {
    unlockAudioContext();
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
  };

  const launchArHuntForMember = async (member: BtsMember) => {
    unlockAudio();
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
    // Pick nearest uncaught character (or first member if all caught)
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
    <div className="relative mx-auto flex min-h-dvh max-w-[430px] flex-col overflow-x-hidden border-x border-purple-900/40 bg-[#0d0618] text-white shadow-2xl">
      {/* Refined Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0d0618]/92 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold tracking-tight text-white">
              ARMY Radar
            </h1>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-purple-200/70">
              <span>BTS Hunt</span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#f5c542]">
                <Flame className="h-3 w-3" />
                {streak.currentStreak} Day Streak
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {notificationPermission !== 'unsupported' &&
              notificationPermission !== 'granted' && (
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  aria-label="Enable Alerts"
                  title="Enable Alerts"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#f5c542]/40 bg-[#f5c542]/10 text-[#f5c542] transition hover:bg-[#f5c542]/20"
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
              )}

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5 text-[#f5c542]" />
              Add
            </button>

            <span className="rounded-full border border-[#f5c542]/35 bg-[#160b26] px-2.5 py-1 text-xs font-bold text-[#f5c542] tabular-nums">
              {caughtCount}/{allMembers.length}
            </span>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#160b26] text-purple-100 transition hover:bg-white/10"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#f5c542]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-4 pb-24">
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
        )}

        {/* Discreet Demo / Couch Mode Toggle */}
        <div className="mt-4 flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              unlockAudioContext();
              setDemoMode((prev) => !prev);
            }}
            className={`rounded-full border px-3.5 py-1.5 text-[11px] font-medium transition ${
              demoMode
                ? 'border-[#f5c542]/50 bg-[#f5c542]/15 text-[#f5c542]'
                : 'border-white/10 bg-white/5 text-purple-300/70 hover:text-white'
            }`}
          >
            {demoMode ? '✓ Demo / Couch Mode: ON' : 'Demo / Couch Mode: OFF'}
          </button>
        </div>
      </main>

      {/* Bottom Tab Bar (Radar | AR Hunt | My Cards) */}
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[430px] border-t border-white/10 bg-[#110720]/95 px-4 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md"
      >
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold transition ${
              activeTab === 'radar'
                ? 'bg-[#9b51e0] text-white'
                : 'text-purple-200/70 hover:bg-white/5'
            }`}
          >
            <Radar className="h-4 w-4" />
            Radar
          </button>

          <button
            type="button"
            onClick={handleOpenAlwaysOnArHunt}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#f5c542]/50 bg-gradient-to-r from-[#9b51e0]/35 to-[#f5c542]/25 py-2.5 text-xs font-extrabold text-[#f5c542] transition hover:brightness-110 active:scale-95"
          >
            <Camera className="h-4 w-4" />
            AR Hunt
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cards')}
            className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold transition ${
              activeTab === 'cards'
                ? 'bg-[#9b51e0] text-white'
                : 'text-purple-200/70 hover:bg-white/5'
            }`}
          >
            <BookHeart className="h-4 w-4" />
            Cards ({caughtCount}/{allMembers.length})
          </button>
        </div>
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
