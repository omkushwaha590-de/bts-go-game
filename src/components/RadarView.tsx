import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bell,
  BellOff,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Crosshair,
  MapPin,
  Navigation,
  Pencil,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  BtsMember,
  BtsTeam,
  CaughtMap,
  CustomCoordsMap,
  MemberId,
} from '../data/btsData';
import { CATCH_RADIUS_METERS } from '../data/btsData';
import { playTapPop, unlockAudio } from '../utils/audioPlayer';
import {
  getMemberAudioPath,
  resolveMemberPhotoPool,
  type CharacterMediaMap,
} from '../utils/customStorage';
import {
  getTimeUntilMidnight,
  type DailyMysterySpawn,
} from '../utils/dailySpawn';
import {
  calculateBearingDegrees,
  calculateDistanceMeters,
  formatDistance,
  getCompassDirection,
} from '../utils/geo';
import type { NotificationPermissionState } from '../utils/notifications';
import { getThermalZone, type ThermalZone } from '../utils/proximityFeedback';
import { CameraCatchModal } from './CameraCatchModal';

export interface UserCoordinates {
  lat: number;
  lng: number;
  accuracy?: number;
}

export type GpsStatus = 'loading' | 'active' | 'denied' | 'unsupported';

interface RadarViewProps {
  members: BtsMember[];
  caughtMap: CaughtMap;
  customCoords: CustomCoordsMap;
  mediaOverrides: CharacterMediaMap;
  userLocation: UserCoordinates | null;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  demoMode: boolean;
  pingEnabled: boolean;
  wakeLockEnabled: boolean;
  wakeLockSupported: boolean;
  notificationPermission: NotificationPermissionState;
  dailySpawn: DailyMysterySpawn | null;
  drawerOpen: boolean;
  concertMode: boolean;
  onEncounterOpenChange?: (open: boolean) => void;
  onCloseDrawer: () => void;
  onToggleDemoMode: () => void;
  onTogglePing: () => void;
  onToggleWakeLock: () => void;
  onRequestNotifications: () => void;
  onCatchMember: (memberId: MemberId, bonusXp?: number) => BtsTeam[];
  onCatchDailySpawn: (memberId: MemberId, bonusXp?: number) => BtsTeam[];
  onEditCharacterMedia: (member: BtsMember) => void;
  onSetMemberSpot: (memberId: MemberId) => void;
  onScatterNearby: () => void;
}

interface SignalPinItem {
  key: string;
  member: BtsMember;
  lat: number;
  lng: number;
  distanceMeters: number | null;
  compass: string | null;
  isCaught: boolean;
  isWithinRange: boolean;
  isDaily: boolean;
  isGoldenFoil: boolean;
}

const THERMAL_LABELS: Record<
  ThermalZone,
  { text: string; badgeClass: string }
> = {
  cold: {
    text: '❄️ Cold',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50',
  },
  warm: {
    text: '💜 Warm',
    badgeClass: 'bg-[#9b51e0]/25 text-purple-100 border-[#9b51e0]/60',
  },
  hot: {
    text: '🔥 Burning Hot',
    badgeClass: 'bg-pink-500/25 text-pink-200 border-pink-400/60',
  },
  in_range: {
    text: '✨ In Catch Range!',
    badgeClass: 'bg-[#f5c542]/20 text-[#f5c542] border-[#f5c542]/70',
  },
};

export function RadarView({
  members,
  caughtMap,
  customCoords,
  mediaOverrides,
  userLocation,
  gpsStatus,
  gpsError,
  demoMode,
  pingEnabled,
  wakeLockEnabled,
  wakeLockSupported,
  notificationPermission,
  dailySpawn,
  drawerOpen,
  concertMode,
  onEncounterOpenChange,
  onCloseDrawer,
  onToggleDemoMode,
  onTogglePing,
  onToggleWakeLock,
  onRequestNotifications,
  onCatchMember,
  onCatchDailySpawn,
  onEditCharacterMedia,
  onSetMemberSpot,
  onScatterNearby,
}: RadarViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const playerMarkerRef = useRef<L.Marker | null>(null);
  const catchCircleRef = useRef<L.Circle | null>(null);
  const trailPolylineRef = useRef<L.Polyline | null>(null);
  const signalLayerRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredMapRef = useRef(false);

  const [walkingTrail, setWalkingTrail] = useState<[number, number][]>([]);
  const [selectedPinKey, setSelectedPinKey] = useState<string | null>(null);
  const [justSetSpotId, setJustSetSpotId] = useState<MemberId | null>(null);
  const [countdown, setCountdown] = useState<string>(() => getTimeUntilMidnight());

  const [encounterTarget, setEncounterTarget] = useState<{
    member: BtsMember;
    photoPool: string[];
    isDaily: boolean;
    isGoldenFoil: boolean;
    targetBearing: number;
  } | null>(null);

  useEffect(() => {
    onEncounterOpenChange?.(Boolean(encounterTarget));
  }, [encounterTarget, onEncounterOpenChange]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getTimeUntilMidnight());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!userLocation) return;
    setWalkingTrail((prev) => {
      const last = prev[prev.length - 1];
      if (last) {
        const moved = calculateDistanceMeters(
          last[0],
          last[1],
          userLocation.lat,
          userLocation.lng
        );
        if (moved < 3) return prev;
      }
      return [...prev.slice(-120), [userLocation.lat, userLocation.lng]];
    });
  }, [userLocation]);

  const signalItems = useMemo<SignalPinItem[]>(() => {
    const items: SignalPinItem[] = members.map((member) => {
      const override = customCoords[member.id];
      const lat = override ? override.lat : member.lat;
      const lng = override ? override.lng : member.lng;
      const isCaught = Boolean(caughtMap[member.id]);

      let distanceMeters: number | null = null;
      let compass: string | null = null;
      if (userLocation) {
        distanceMeters = calculateDistanceMeters(
          userLocation.lat,
          userLocation.lng,
          lat,
          lng
        );
        compass = getCompassDirection(
          calculateBearingDegrees(userLocation.lat, userLocation.lng, lat, lng)
        );
      }

      return {
        key: member.id,
        member,
        lat,
        lng,
        distanceMeters,
        compass,
        isCaught,
        isWithinRange:
          distanceMeters !== null && distanceMeters <= CATCH_RADIUS_METERS,
        isDaily: false,
        isGoldenFoil: false,
      };
    });

    if (dailySpawn && !dailySpawn.caught) {
      const dailyMember = members.find((m) => m.id === dailySpawn.memberId);
      if (dailyMember) {
        let distanceMeters: number | null = null;
        let compass: string | null = null;
        if (userLocation) {
          distanceMeters = calculateDistanceMeters(
            userLocation.lat,
            userLocation.lng,
            dailySpawn.lat,
            dailySpawn.lng
          );
          compass = getCompassDirection(
            calculateBearingDegrees(
              userLocation.lat,
              userLocation.lng,
              dailySpawn.lat,
              dailySpawn.lng
            )
          );
        }

        items.unshift({
          key: `daily-${dailyMember.id}`,
          member: dailyMember,
          lat: dailySpawn.lat,
          lng: dailySpawn.lng,
          distanceMeters,
          compass,
          isCaught: false,
          isWithinRange:
            distanceMeters !== null && distanceMeters <= CATCH_RADIUS_METERS,
          isDaily: true,
          isGoldenFoil: dailySpawn.isGoldenFoil,
        });
      }
    }

    return items.sort((a, b) => {
      if (a.distanceMeters !== null && b.distanceMeters !== null) {
        return a.distanceMeters - b.distanceMeters;
      }
      return 0;
    });
  }, [members, customCoords, caughtMap, userLocation, dailySpawn]);

  const selectedPin = useMemo(
    () => signalItems.find((item) => item.key === selectedPinKey) ?? null,
    [signalItems, selectedPinKey]
  );

  // Initialize Full-Bleed Leaflet Dark Treasure Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : [23.0225, 72.5714];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 18,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        maxZoom: 20,
        subdomains: 'abcd',
      }
    ).addTo(map);

    signalLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      playerMarkerRef.current = null;
      catchCircleRef.current = null;
      trailPolylineRef.current = null;
      signalLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;

    const pos: [number, number] = [userLocation.lat, userLocation.lng];

    if (!hasCenteredMapRef.current) {
      map.setView(pos, 18);
      hasCenteredMapRef.current = true;
    }

    if (!playerMarkerRef.current) {
      const playerIcon = L.divIcon({
        className: 'army-div-icon',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        html: `<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(155,81,224,0.45);animation:radarPulse 2s infinite;"></span>
          <span style="width:16px;height:16px;border-radius:9999px;background:linear-gradient(180deg,#ffe066,#f59e0b);border:2.5px solid #ffffff;box-shadow:0 0 14px #9b51e0;"></span>
        </div>`,
      });
      playerMarkerRef.current = L.marker(pos, { icon: playerIcon, zIndexOffset: 500 }).addTo(map);
    } else {
      playerMarkerRef.current.setLatLng(pos);
    }

    if (!catchCircleRef.current) {
      catchCircleRef.current = L.circle(pos, {
        radius: CATCH_RADIUS_METERS,
        color: '#f5c542',
        weight: 2,
        dashArray: '5, 6',
        fillColor: '#9b51e0',
        fillOpacity: 0.16,
      }).addTo(map);
    } else {
      catchCircleRef.current.setLatLng(pos);
    }

    if (walkingTrail.length > 1) {
      if (!trailPolylineRef.current) {
        trailPolylineRef.current = L.polyline(walkingTrail, {
          color: '#c084fc',
          weight: 3.5,
          opacity: 0.9,
          dashArray: '4, 8',
        }).addTo(map);
      } else {
        trailPolylineRef.current.setLatLngs(walkingTrail);
      }
    }
  }, [userLocation, walkingTrail]);

  // Custom Animated Game Map Markers (Swirling Vortex + Floating Crystals)
  useEffect(() => {
    const layer = signalLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const item of signalItems) {
      const isSelected = item.key === selectedPinKey;
      let html = '';

      if (item.isCaught) {
        html = `<div style="width:32px;height:32px;border-radius:9999px;background:rgba(16,185,129,0.25);border:2px solid #34d399;display:flex;align-items:center;justify-content:center;color:#6ee7b7;font-size:13px;font-weight:900;box-shadow:0 0 12px rgba(16,185,129,0.45);">✓</div>`;
      } else if (item.isDaily || item.isWithinRange) {
        html = `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;transform:scale(${isSelected ? 1.15 : 1
          });">
          <span style="position:absolute;inset:0;border-radius:9999px;border:2.5px dashed #f5c542;animation:vortexSpin 5s linear infinite;box-shadow:0 0 18px #f5c542;"></span>
          <span style="width:30px;height:30px;border-radius:9999px;background:linear-gradient(180deg,#ffe066,#9b51e0);border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:900;color:#1a0d2e;">${item.isDaily ? '✨' : '!'
          }</span>
        </div>`;
      } else {
        html = `<div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;transform:scale(${isSelected ? 1.15 : 1
          });">
          <span style="position:absolute;inset:2px;border-radius:9999px;border:2px dashed #c084fc;animation:vortexSpin 7s linear infinite;opacity:0.8;"></span>
          <span style="width:28px;height:28px;border-radius:9999px;background:radial-gradient(circle,#7c3aed,#1a0d2e);border:2px solid #c084fc;display:flex;align-items:center;justify-content:center;color:#f5c542;font-size:13px;font-weight:900;box-shadow:0 0 14px rgba(155,81,224,0.75);">?</span>
        </div>`;
      }

      const icon = L.divIcon({
        className: 'army-div-icon',
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        html,
      });

      const marker = L.marker([item.lat, item.lng], { icon });
      marker.on('click', () => {
        playTapPop();
        setSelectedPinKey(item.key);
      });
      marker.addTo(layer);
    }
  }, [signalItems, selectedPinKey]);

  const handleStartEncounter = async (item: SignalPinItem) => {
    unlockAudio();
    playTapPop();
    const DOE =
      typeof DeviceOrientationEvent !== 'undefined'
        ? (DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<string>;
        })
        : null;
    if (typeof DOE?.requestPermission === 'function') {
      void DOE.requestPermission().catch(() => { });
    }

    const pool = await resolveMemberPhotoPool(item.member, mediaOverrides);
    const bearing =
      demoMode ||
        item.isDaily ||
        userLocation === null ||
        (item.distanceMeters !== null && item.distanceMeters <= CATCH_RADIUS_METERS)
        ? Math.floor(Math.random() * 360)
        : calculateBearingDegrees(
          userLocation.lat,
          userLocation.lng,
          item.lat,
          item.lng
        );

    setEncounterTarget({
      member: item.member,
      photoPool: pool,
      isDaily: item.isDaily,
      isGoldenFoil: item.isGoldenFoil,
      targetBearing: bearing,
    });
  };

  const handleCenterMap = () => {
    if (!mapRef.current || !userLocation) return;
    playTapPop();
    mapRef.current.setView([userLocation.lat, userLocation.lng], 18, {
      animate: true,
    });
  };

  const handleSetSpot = (memberId: MemberId) => {
    playTapPop();
    onSetMemberSpot(memberId);
    setJustSetSpotId(memberId);
    window.setTimeout(() => {
      setJustSetSpotId((prev) => (prev === memberId ? null : prev));
    }, 1500);
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0d0618]">
      {/* Full-Bleed 100% Viewport Dark Treasure Map */}
      <div ref={mapContainerRef} className="h-full w-full" />

      {/* Concert Stadium Mode: ARMY Bomb Ocean Twinkling Stars */}
      {concertMode && (
        <div
          className="pointer-events-none absolute inset-0 z-[350] overflow-hidden bg-gradient-to-b from-[#1a0536]/35 via-transparent to-[#2e1065]/40"
          aria-hidden="true"
        >
          {Array.from({ length: 28 }).map((_, i) => (
            <span
              key={i}
              className="animate-army-twinkle absolute rounded-full"
              style={{
                width: `${i % 3 === 0 ? 5 : 3}px`,
                height: `${i % 3 === 0 ? 5 : 3}px`,
                left: `${(i * 37 + 11) % 94}%`,
                top: `${(i * 53 + 14) % 86}%`,
                backgroundColor:
                  i % 4 === 0 ? '#f5c542' : i % 2 === 0 ? '#e9d5ff' : '#c084fc',
                boxShadow:
                  i % 4 === 0 ? '0 0 10px #f5c542' : '0 0 10px #c084fc',
                animationDelay: `${(i % 7) * 0.35}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle Floating GPS & Mystery Status Pills below Top Game HUD */}
      <div className="pointer-events-none absolute inset-x-3 top-[78px] z-[400] flex items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-purple-400/40 bg-[#140924]/85 px-2.5 py-1 text-[10px] font-extrabold text-purple-100 shadow-lg backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full ${gpsStatus === 'active'
              ? 'bg-emerald-400'
              : gpsStatus === 'loading'
                ? 'animate-pulse bg-[#f5c542]'
                : 'bg-rose-500'
              }`}
          />
          <span>
            {gpsStatus === 'active' && userLocation
              ? `GPS ±${Math.round(userLocation.accuracy ?? 0)}m`
              : gpsStatus === 'loading'
                ? 'Scanning GPS...'
                : gpsError || 'GPS Off'}
          </span>
          {demoMode && (
            <span className="rounded bg-[#f5c542]/20 px-1.5 py-0.5 text-[9px] text-[#f5c542]">
              COUCH
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {dailySpawn && !dailySpawn.caught && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#f5c542]/50 bg-[#140924]/85 px-2.5 py-1 text-[10px] font-extrabold text-[#f5c542] tabular-nums shadow-lg backdrop-blur-md">
              <Clock className="h-3 w-3" />
              {countdown}
            </span>
          )}
          {userLocation && (
            <button
              type="button"
              onClick={handleCenterMap}
              aria-label="Center map on my location"
              className="btn-game-dark flex h-8 w-8 items-center justify-center rounded-full text-[#f5c542]"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Selected Mystery Signal Treasure Clue Card */}
      {selectedPin && (
        <div
          className={`absolute inset-x-3 z-[400] ${
            concertMode ? 'bottom-40' : 'bottom-28'
          }`}
        >
          {(() => {
            const canRevealIdentity =
              selectedPin.isCaught || selectedPin.isWithinRange || demoMode;
            const zone = getThermalZone(selectedPin.distanceMeters);
            const thermal = THERMAL_LABELS[zone];
            const canLaunchAr =
              selectedPin.isCaught || selectedPin.isWithinRange || demoMode;

            return (
              <div className="hud-panel p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-game text-base font-bold text-white">
                        {canRevealIdentity
                          ? selectedPin.member.stageName
                          : selectedPin.isDaily
                            ? '✨ Daily Mystery Signal'
                            : '❓ Hidden Mystery Signal'}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${thermal.badgeClass}`}
                      >
                        {thermal.text}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-3 text-xs font-bold tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[#f5c542]">
                        <Navigation className="h-3.5 w-3.5" />
                        {selectedPin.distanceMeters !== null
                          ? `${formatDistance(selectedPin.distanceMeters)} away`
                          : 'Distance unknown'}
                      </span>
                      {selectedPin.compass && (
                        <span className="inline-flex items-center gap-1 text-purple-200">
                          <Compass className="h-3.5 w-3.5" />
                          {selectedPin.compass}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditCharacterMedia(selectedPin.member)}
                      aria-label="Edit photos or song"
                      className="btn-game-dark rounded-full p-1.5 text-purple-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPinKey(null)}
                      aria-label="Close clue card"
                      className="btn-game-dark rounded-full p-1.5 text-purple-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-2.5 rounded-xl border border-purple-400/20 bg-black/40 px-3 py-2 text-xs font-semibold italic text-purple-100">
                  “{selectedPin.member.clue}”
                </p>

                <div className="mt-3">
                  {canLaunchAr ? (
                    <button
                      type="button"
                      onClick={() => void handleStartEncounter(selectedPin)}
                      className="btn-game-gold font-game flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-bold"
                    >
                      <Camera className="h-4 w-4" />
                      {selectedPin.isCaught
                        ? 'Open AR Camera Pose'
                        : 'Launch AR Catch ✨'}
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-white/15 bg-black/35 py-2.5 text-center text-xs font-bold text-purple-200/85">
                      Walk within {CATCH_RADIUS_METERS}m to reveal & catch!
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Slide-Up Clue Dossier Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-end justify-center bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="hud-panel max-h-[82dvh] w-full max-w-[430px] overflow-y-auto rounded-b-none border-b-0 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-game text-base font-bold tracking-wide text-white uppercase">
                Clue Dossier & Controls
              </h2>
              <button
                type="button"
                onClick={onCloseDrawer}
                className="btn-game-dark rounded-full p-1.5 text-purple-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  onToggleDemoMode();
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${demoMode
                  ? 'btn-game-gold'
                  : 'btn-game-dark text-purple-200'
                  }`}
              >
                {demoMode ? '✓ Couch Mode: ON' : 'Couch Mode: OFF'}
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  onTogglePing();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${pingEnabled
                  ? 'btn-game-purple text-white'
                  : 'btn-game-dark text-purple-300/70'
                  }`}
              >
                {pingEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#f5c542]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                Sonar Ping
              </button>

              {wakeLockSupported && (
                <button
                  type="button"
                  onClick={() => {
                    playTapPop();
                    onToggleWakeLock();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${wakeLockEnabled
                    ? 'btn-game-gold'
                    : 'btn-game-dark text-purple-200'
                    }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  Wake Lock
                </button>
              )}

              {notificationPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => {
                    playTapPop();
                    onRequestNotifications();
                  }}
                  className="btn-game-dark inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-purple-100"
                >
                  {notificationPermission === 'denied' ? (
                    <BellOff className="h-3.5 w-3.5 text-rose-300" />
                  ) : (
                    <Bell className="h-3.5 w-3.5 text-[#f5c542]" />
                  )}
                  {notificationPermission === 'granted' ? 'Alerts On' : 'Enable Alerts'}
                </button>
              )}

              {gpsStatus === 'active' && userLocation && (
                <button
                  type="button"
                  onClick={() => {
                    playTapPop();
                    onScatterNearby();
                  }}
                  className="btn-game-purple inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#f5c542]" />
                  Respawn Nearby
                </button>
              )}
            </div>

            <div className="space-y-2.5 pb-4">
              {signalItems.map((item, idx) => {
                const revealName = item.isCaught || item.isWithinRange || demoMode;
                return (
                  <div
                    key={item.key}
                    className="rounded-2xl border-2 border-purple-400/25 bg-[#0d0618]/85 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {item.isCaught ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <span className="text-xs font-bold text-[#f5c542]">
                              {item.isDaily ? '✨' : '❓'}
                            </span>
                          )}
                          <span className="font-game truncate text-xs font-bold text-white">
                            {revealName
                              ? item.member.stageName
                              : `Mystery Signal #${idx + 1}`}
                          </span>
                          <span className="text-[11px] font-extrabold text-[#f5c542] tabular-nums">
                            {item.distanceMeters !== null
                              ? formatDistance(item.distanceMeters)
                              : '—'}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-[11px] font-semibold italic text-purple-200/75">
                          “{item.member.clue}”
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            playTapPop();
                            onCloseDrawer();
                            setSelectedPinKey(item.key);
                            mapRef.current?.setView([item.lat, item.lng], 18, {
                              animate: true,
                            });
                          }}
                          className="btn-game-dark rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-purple-100"
                        >
                          Locate
                        </button>
                        {(item.isWithinRange || demoMode || item.isCaught) && (
                          <button
                            type="button"
                            onClick={() => {
                              onCloseDrawer();
                              void handleStartEncounter(item);
                            }}
                            className="btn-game-purple rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white"
                          >
                            AR
                          </button>
                        )}
                      </div>
                    </div>

                    {demoMode && !item.isDaily && (
                      <div className="mt-2 flex justify-end border-t border-white/10 pt-2">
                        <button
                          type="button"
                          disabled={!userLocation}
                          onClick={() => handleSetSpot(item.member.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#f5c542] disabled:opacity-40"
                        >
                          <MapPin className="h-3 w-3" />
                          {justSetSpotId === item.member.id
                            ? 'Spot Updated!'
                            : 'Set to My Current Spot'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Live Camera AR Catch Screen */}
      {encounterTarget && (
        <CameraCatchModal
          member={encounterTarget.member}
          photoPool={encounterTarget.photoPool}
          audioOverride={getMemberAudioPath(encounterTarget.member, mediaOverrides)}
          targetBearing={encounterTarget.targetBearing}
          isGoldenFoil={encounterTarget.isGoldenFoil}
          hasNextTarget={false}
          onCatchComplete={(memberId, bonusXp) =>
            encounterTarget.isDaily
              ? onCatchDailySpawn(memberId, bonusXp)
              : onCatchMember(memberId, bonusXp)
          }
          onClose={() => setEncounterTarget(null)}
        />
      )}
    </div>
  );
}
