import { useEffect, useMemo, useRef, useState } from 'react';
import { BookHeart, Plus, Radar, Volume2, VolumeX } from 'lucide-react';
import { AddCharacterModal } from './components/AddCharacterModal';
import { PhotocardBinder } from './components/PhotocardBinder';
import { RadarView, type GpsStatus, type UserCoordinates } from './components/RadarView';
import {
  BTS_MEMBERS,
  BTS_TEAMS,
  type BtsMember,
  type BtsTeam,
  type CaughtMap,
  type CustomCoordsMap,
  type MemberId,
} from './data/btsData';
import { isMuted, stopAudio, toggleMute } from './utils/audioPlayer';
import {
  deleteAudioBlobFromIdb,
  loadCustomCharacters,
  saveCustomCharacters,
} from './utils/customStorage';
import { calculateDistanceMeters, offsetCoordinates } from './utils/geo';

type ActiveTab = 'radar' | 'cards';

const STORAGE_KEYS = {
  caught: 'army_radar_caught_v1',
  customCoords: 'army_radar_custom_coords_v1',
  friendshipNote: 'army_radar_friendship_note_v1',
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
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('loading');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const hasAutoScatteredRef = useRef(false);

  const allMembers = useMemo(
    () => [...BTS_MEMBERS, ...customCharacters],
    [customCharacters]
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

  // Persist custom characters
  useEffect(() => {
    saveCustomCharacters(customCharacters);
  }, [customCharacters]);

  // Persist friendship note
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.friendshipNote, friendshipNote);
    } catch {
      // Ignore storage errors
    }
  }, [friendshipNote]);

  // Live GPS tracking
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('unsupported');
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setGpsStatus('active');
        setGpsError(null);
      },
      (error) => {
        setGpsStatus('denied');
        setGpsError(error.message || 'Unable to retrieve GPS location.');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Auto-scatter default members within 8m-48m on first GPS lock if they are > 250m away
  useEffect(() => {
    if (!userLocation || hasAutoScatteredRef.current) return;
    hasAutoScatteredRef.current = true;

    const distances = [8, 13, 19, 25, 32, 40, 48];
    setCustomCoords((prev) => {
      const next = { ...prev };
      let changed = false;

      BTS_MEMBERS.forEach((member, idx) => {
        const existing = prev[member.id];
        const currentLat = existing ? existing.lat : member.lat;
        const currentLng = existing ? existing.lng : member.lng;
        const dist = calculateDistanceMeters(
          userLocation.lat,
          userLocation.lng,
          currentLat,
          currentLng
        );

        if (!existing && dist > 250) {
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
  }, [userLocation]);

  const handleScatterNearby = () => {
    if (!userLocation) return;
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

  const handleCatchMember = (memberId: MemberId): BtsTeam[] => {
    if (caughtMap[memberId]) return [];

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

    return newlyUnlocked;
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
    const nextMuted = toggleMute();
    setMutedState(nextMuted);
  };

  const handleResetProgress = () => {
    stopAudio();
    setCaughtMap({});
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-[#0d0618] text-white">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#9b51e0]/25 bg-[#0d0618]/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate bg-gradient-to-r from-white via-[#c084fc] to-[#f5c542] bg-clip-text text-lg font-extrabold tracking-tight text-transparent">
              ARMY Radar: BTS Hunt
            </h1>
            <p className="text-[11px] text-purple-300/75">
              AR Camera Hunt • 15m radius
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#9b51e0]/50 bg-[#9b51e0]/20 px-2.5 py-1 text-xs font-bold text-purple-100 transition hover:bg-[#9b51e0]/35"
            >
              <Plus className="h-3.5 w-3.5 text-[#f5c542]" />
              Add
            </button>

            <span className="rounded-full border border-[#f5c542]/40 bg-[#1a0d2e] px-2.5 py-1 text-xs font-extrabold text-[#f5c542]">
              {caughtCount}/{allMembers.length}
            </span>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#9b51e0]/35 bg-[#1a0d2e] text-purple-100 transition hover:border-[#f5c542]/60"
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
            userLocation={userLocation}
            gpsStatus={gpsStatus}
            gpsError={gpsError}
            demoMode={demoMode}
            onCatchMember={handleCatchMember}
            onSetMemberSpot={handleSetMemberSpot}
            onScatterNearby={handleScatterNearby}
          />
        ) : (
          <PhotocardBinder
            members={allMembers}
            teams={BTS_TEAMS}
            caughtMap={caughtMap}
            friendshipNote={friendshipNote}
            onUpdateFriendshipNote={setFriendshipNote}
            onDeleteCustomCharacter={handleDeleteCustomCharacter}
            onResetProgress={handleResetProgress}
          />
        )}

        {/* Discreet Demo / Couch Mode Toggle */}
        <div className="mt-4 flex items-center justify-center">
          <button
            type="button"
            onClick={() => setDemoMode((prev) => !prev)}
            className={`rounded-full border px-3.5 py-1.5 text-[11px] font-medium transition ${
              demoMode
                ? 'border-[#f5c542]/60 bg-[#f5c542]/15 text-[#f5c542]'
                : 'border-purple-500/20 bg-[#1a0d2e]/60 text-purple-300/70 hover:text-purple-100'
            }`}
          >
            {demoMode ? '✓ Demo / Couch Mode: ON' : 'Demo / Couch Mode: OFF'}
          </button>
        </div>
      </main>

      {/* Bottom Tab Bar */}
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-[#9b51e0]/30 bg-[#120722]/95 px-6 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md"
      >
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold transition ${
              activeTab === 'radar'
                ? 'bg-[#9b51e0] text-white shadow-[0_0_16px_rgba(155,81,224,0.5)]'
                : 'text-purple-300/75 hover:bg-[#1a0d2e]'
            }`}
          >
            <Radar className="h-4 w-4" />
            Radar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cards')}
            className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold transition ${
              activeTab === 'cards'
                ? 'bg-[#9b51e0] text-white shadow-[0_0_16px_rgba(155,81,224,0.5)]'
                : 'text-purple-300/75 hover:bg-[#1a0d2e]'
            }`}
          >
            <BookHeart className="h-4 w-4" />
            My Cards ({caughtCount}/{allMembers.length})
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
    </div>
  );
}

export default App;
