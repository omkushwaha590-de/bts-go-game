import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Pencil,
  Radio,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  BtsMember,
  BtsTeam,
  CaughtMap,
  CustomCoordsMap,
  MemberId,
} from '../data/btsData';
import { CATCH_RADIUS_METERS } from '../data/btsData';
import { unlockAudio } from '../utils/audioPlayer';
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
import { MemberAvatar } from './MemberAvatar';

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
  onTogglePing: () => void;
  onToggleWakeLock: () => void;
  onRequestNotifications: () => void;
  onCatchMember: (memberId: MemberId) => BtsTeam[];
  onCatchDailySpawn: (memberId: MemberId) => BtsTeam[];
  onEditCharacterMedia: (member: BtsMember) => void;
  onSetMemberSpot: (memberId: MemberId) => void;
  onScatterNearby: () => void;
}

interface MemberWithDistance {
  member: BtsMember;
  lat: number;
  lng: number;
  distanceMeters: number | null;
  compass: string | null;
  isCaught: boolean;
  isWithinRange: boolean;
}

const THERMAL_THEMES: Record<
  ThermalZone,
  {
    color: string;
    pulseDuration: string;
    label: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  cold: {
    color: '#6366f1',
    pulseDuration: '3s',
    label: '❄️ Signal Faint',
    badgeBg: 'bg-indigo-500/15 border-indigo-400/35',
    badgeText: 'text-indigo-200',
  },
  warm: {
    color: '#9b51e0',
    pulseDuration: '1.5s',
    label: '💜 Getting Closer',
    badgeBg: 'bg-[#9b51e0]/20 border-[#9b51e0]/45',
    badgeText: 'text-purple-100',
  },
  hot: {
    color: '#ec4899',
    pulseDuration: '0.8s',
    label: '🔥 Very Close!',
    badgeBg: 'bg-pink-500/20 border-pink-400/45',
    badgeText: 'text-pink-200',
  },
  in_range: {
    color: '#f5c542',
    pulseDuration: '0.55s',
    label: '✨ IN RANGE — CATCH NOW!',
    badgeBg: 'bg-[#f5c542]/20 border-[#f5c542]/60',
    badgeText: 'text-[#f5c542]',
  },
};

function DistanceProgressRing({ distanceMeters }: { distanceMeters: number }) {
  const clamped = Math.max(0, Math.min(60, distanceMeters));
  const progress =
    clamped <= CATCH_RADIUS_METERS
      ? 1
      : (60 - clamped) / (60 - CATCH_RADIUS_METERS);
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const inRange = distanceMeters <= CATCH_RADIUS_METERS;

  return (
    <div
      className="relative flex h-9 w-9 shrink-0 items-center justify-center"
      title={`0m–${CATCH_RADIUS_METERS}m encounter ring`}
    >
      <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.1)"
          strokeWidth="2.5"
        />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke={inRange ? '#f5c542' : '#9b51e0'}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-300"
        />
      </svg>
      <span
        className={`absolute text-[9px] font-bold tabular-nums ${
          inRange ? 'text-[#f5c542]' : 'text-purple-100'
        }`}
      >
        {Math.round(distanceMeters)}m
      </span>
    </div>
  );
}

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
  onTogglePing,
  onToggleWakeLock,
  onRequestNotifications,
  onCatchMember,
  onCatchDailySpawn,
  onEditCharacterMedia,
  onSetMemberSpot,
  onScatterNearby,
}: RadarViewProps) {
  const [encounterTarget, setEncounterTarget] = useState<{
    member: BtsMember;
    photoPool: string[];
    isDaily: boolean;
    isGoldenFoil: boolean;
    targetBearing: number;
  } | null>(null);
  const [justSetSpotId, setJustSetSpotId] = useState<MemberId | null>(null);
  const [countdown, setCountdown] = useState<string>(() => getTimeUntilMidnight());

  const handleStartEncounter = async (
    member: BtsMember,
    options: { isDaily: boolean; isGoldenFoil: boolean; targetBearing: number }
  ) => {
    // Unlock audio & iOS compass permission directly inside user tap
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
    setEncounterTarget({
      member,
      photoPool: pool,
      ...options,
    });
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getTimeUntilMidnight());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const enrichedMembers = useMemo<MemberWithDistance[]>(() => {
    const list = members.map((member) => {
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
        const bearing = calculateBearingDegrees(
          userLocation.lat,
          userLocation.lng,
          lat,
          lng
        );
        compass = getCompassDirection(bearing);
      }

      const isWithinRange =
        distanceMeters !== null && distanceMeters <= CATCH_RADIUS_METERS;

      return {
        member,
        lat,
        lng,
        distanceMeters,
        compass,
        isCaught,
        isWithinRange,
      };
    });

    return list.sort((a, b) => {
      if (a.distanceMeters !== null && b.distanceMeters !== null) {
        return a.distanceMeters - b.distanceMeters;
      }
      if (a.distanceMeters !== null) return -1;
      if (b.distanceMeters !== null) return 1;
      return 0;
    });
  }, [members, customCoords, userLocation, caughtMap]);

  const nearestUncaught = useMemo(
    () => enrichedMembers.find((item) => !item.isCaught) ?? null,
    [enrichedMembers]
  );

  const dailyMember = useMemo(() => {
    if (!dailySpawn) return null;
    return members.find((m) => m.id === dailySpawn.memberId) ?? null;
  }, [dailySpawn, members]);

  const dailyDistance = useMemo(() => {
    if (!dailySpawn || !userLocation) return null;
    return calculateDistanceMeters(
      userLocation.lat,
      userLocation.lng,
      dailySpawn.lat,
      dailySpawn.lng
    );
  }, [dailySpawn, userLocation]);

  const nearestDistanceForThermal = useMemo(() => {
    const candidates: number[] = [];
    if (nearestUncaught?.distanceMeters !== null && nearestUncaught?.distanceMeters !== undefined) {
      candidates.push(nearestUncaught.distanceMeters);
    }
    if (dailySpawn && !dailySpawn.caught && dailyDistance !== null) {
      candidates.push(dailyDistance);
    }
    if (candidates.length === 0) return null;
    return Math.min(...candidates);
  }, [nearestUncaught, dailySpawn, dailyDistance]);

  const thermalZone = getThermalZone(nearestDistanceForThermal);
  const thermal = THERMAL_THEMES[thermalZone];

  const handleSetSpot = (memberId: MemberId) => {
    onSetMemberSpot(memberId);
    setJustSetSpotId(memberId);
    window.setTimeout(() => {
      setJustSetSpotId((prev) => (prev === memberId ? null : prev));
    }, 1500);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Compact GPS & Utility Controls */}
      <div className="rounded-2xl border border-white/10 bg-[#160b26]/90 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                gpsStatus === 'active'
                  ? 'bg-emerald-400'
                  : gpsStatus === 'loading'
                    ? 'animate-pulse bg-[#f5c542]'
                    : 'bg-rose-500'
              }`}
            />
            <span className="truncate text-xs font-medium text-purple-100">
              {gpsStatus === 'active' && userLocation
                ? 'GPS Locked'
                : gpsStatus === 'loading'
                  ? 'Acquiring GPS signal...'
                  : gpsStatus === 'unsupported'
                    ? 'Geolocation unsupported'
                    : gpsError || 'GPS permission denied'}
            </span>
            {gpsStatus === 'active' && userLocation && (
              <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 tabular-nums">
                GPS ±{Math.round(userLocation.accuracy ?? 0)}m
              </span>
            )}
          </div>

          {demoMode && (
            <span className="shrink-0 rounded-md bg-[#f5c542]/15 px-2 py-0.5 text-[10px] font-bold text-[#f5c542] uppercase">
              Couch Mode
            </span>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
          {notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestNotifications}
              disabled={notificationPermission === 'granted'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                notificationPermission === 'granted'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : notificationPermission === 'denied'
                    ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
                    : 'border-white/15 bg-white/5 text-purple-100 hover:bg-white/10'
              }`}
            >
              {notificationPermission === 'denied' ? (
                <BellOff className="h-3 w-3" />
              ) : (
                <Bell className="h-3 w-3 text-[#f5c542]" />
              )}
              {notificationPermission === 'granted'
                ? 'Alerts On'
                : notificationPermission === 'denied'
                  ? 'Alerts Blocked'
                  : 'Enable Alerts 🔔'}
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePing}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              pingEnabled
                ? 'border-[#9b51e0]/50 bg-[#9b51e0]/20 text-purple-100'
                : 'border-white/10 bg-white/5 text-purple-300/60'
            }`}
          >
            {pingEnabled ? (
              <Volume2 className="h-3 w-3 text-[#f5c542]" />
            ) : (
              <VolumeX className="h-3 w-3" />
            )}
            Radar Ping: {pingEnabled ? 'ON' : 'OFF'}
          </button>

          {wakeLockSupported && (
            <button
              type="button"
              onClick={onToggleWakeLock}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                wakeLockEnabled
                  ? 'border-[#f5c542]/45 bg-[#f5c542]/15 text-[#f5c542]'
                  : 'border-white/10 bg-white/5 text-purple-200/80 hover:bg-white/10'
              }`}
            >
              <Sun className="h-3 w-3" />
              {wakeLockEnabled ? 'Screen Awake: ON' : 'Keep Screen Awake'}
            </button>
          )}

          {gpsStatus === 'active' && userLocation && (
            <button
              type="button"
              onClick={onScatterNearby}
              className="ml-auto rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-purple-100 transition hover:bg-white/10"
            >
              Respawn Nearby
            </button>
          )}
        </div>
      </div>

      {/* Daily Mystery Signal Card */}
      {dailySpawn && dailyMember && (
        <section
          className={`rounded-2xl border p-3.5 transition-all ${
            dailySpawn.caught
              ? 'border-emerald-400/25 bg-[#160b26]/70'
              : dailySpawn.isGoldenFoil
                ? 'border-[#f5c542]/70 bg-gradient-to-br from-[#281642] to-[#160b26] shadow-[0_8px_28px_rgba(245,197,66,0.16)]'
                : 'border-[#f5c542]/40 bg-[#1a0d2e]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#f5c542]" />
              <span className="text-xs font-extrabold tracking-wide text-[#f5c542] uppercase">
                {dailySpawn.caught
                  ? 'Daily Mystery Claimed'
                  : 'Mystery Signal Active!'}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 rounded-md bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-purple-200 tabular-nums">
              <Clock className="h-3 w-3 text-[#f5c542]" />
              Resets in {countdown}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div
              className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl border ${
                dailySpawn.isGoldenFoil ? 'border-[#f5c542]' : 'border-white/20'
              }`}
            >
              <MemberAvatar
                member={dailyMember}
                size="md"
                className="h-full w-full"
                dimmed={dailySpawn.caught}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-bold text-white">
                  {dailyMember.stageName}
                </span>
                <span className="rounded bg-[#f5c542]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#f5c542]">
                  {dailySpawn.isGoldenFoil ? '🌟 Golden Foil' : 'LIMITED DAILY'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-purple-200/80 tabular-nums">
                {dailyDistance !== null
                  ? `${formatDistance(dailyDistance)} from your current spot`
                  : 'Home spawn ready'}
              </p>
            </div>

            {dailySpawn.caught ? (
              <span className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                Done ✓
              </span>
            ) : (
              <button
                type="button"
                disabled={
                  !demoMode &&
                  (dailyDistance === null || dailyDistance > CATCH_RADIUS_METERS)
                }
                onClick={() => {
                  const bearing = Math.floor(Math.random() * 360);
                  void handleStartEncounter(dailyMember, {
                    isDaily: true,
                    isGoldenFoil: dailySpawn.isGoldenFoil,
                    targetBearing: bearing,
                  });
                }}
                className="shrink-0 rounded-xl bg-[#f5c542] px-3.5 py-2 text-xs font-extrabold text-[#0d0618] transition hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-purple-300/50"
              >
                AR Catch
              </button>
            )}
          </div>
        </section>
      )}

      {/* Visual "Hot / Cold" Thermal Radar */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#160b26] p-5">
        <div className="flex flex-col items-center text-center">
          <div
            className={`mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${thermal.badgeBg} ${thermal.badgeText}`}
          >
            {thermal.label}
          </div>

          <div className="relative flex h-44 w-44 items-center justify-center">
            <div
              className="animate-radar-pulse absolute inset-4 rounded-full border-2"
              style={{
                borderColor: thermal.color,
                animationDuration: thermal.pulseDuration,
              }}
            />
            <div
              className="animate-radar-pulse absolute inset-4 rounded-full border"
              style={{
                borderColor: thermal.color,
                animationDuration: thermal.pulseDuration,
                animationDelay: '0.4s',
              }}
            />

            <div
              className="absolute inset-0 rounded-full border bg-[#0d0618]/75 transition-colors duration-500"
              style={{ borderColor: `${thermal.color}44` }}
            />
            <div
              className="absolute inset-6 rounded-full border"
              style={{ borderColor: `${thermal.color}33` }}
            />
            <div
              className="absolute inset-12 rounded-full border"
              style={{ borderColor: `${thermal.color}44` }}
            />

            <div className="absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-white/10" />
            <div className="absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-white/10" />

            <div
              className="animate-radar-sweep absolute inset-1 rounded-full"
              style={{
                background: `conic-gradient(from 0deg, ${thermal.color}66 0deg, ${thermal.color}14 55deg, transparent 90deg, transparent 360deg)`,
              }}
            />

            <div
              className="relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 bg-[#160b26]/95 px-2 shadow-lg transition-colors duration-300"
              style={{ borderColor: thermal.color }}
            >
              <Radio className="mb-0.5 h-4 w-4" style={{ color: thermal.color }} />
              {nearestUncaught ? (
                <>
                  <span className="text-sm font-extrabold tracking-tight text-white tabular-nums">
                    {nearestUncaught.distanceMeters !== null
                      ? formatDistance(nearestUncaught.distanceMeters)
                      : 'Scanning'}
                  </span>
                  <span className="max-w-full truncate text-[9px] font-medium text-purple-200/80">
                    {nearestUncaught.compass
                      ? `${nearestUncaught.compass} • ${nearestUncaught.member.stageName}`
                      : nearestUncaught.member.stageName}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-extrabold text-[#f5c542]">All!</span>
                  <span className="text-[9px] text-purple-200">Complete</span>
                </>
              )}
            </div>
          </div>

          <p className="mt-3 text-xs text-purple-200/80">
            {nearestUncaught ? (
              <>
                Nearest:{' '}
                <span className="font-semibold text-white">
                  {nearestUncaught.member.stageName}
                </span>{' '}
                • Catch within{' '}
                <span className="font-semibold text-[#f5c542]">
                  {CATCH_RADIUS_METERS}m
                </span>
              </>
            ) : (
              'All characters captured! Check your Photocard Binder.'
            )}
          </p>
        </div>
      </section>

      {/* Nearby Signals List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold tracking-wider text-purple-200/80 uppercase">
            Nearby Signals
          </h2>
          <span className="text-[11px] text-purple-300/65">
            Sorted by distance
          </span>
        </div>

        <div className="space-y-2.5">
          {enrichedMembers.map(
            ({
              member,
              distanceMeters,
              compass,
              isCaught,
              isWithinRange,
            }) => {
              const canEncounter = !isCaught && (isWithinRange || demoMode);
              const showProgressRing =
                !isCaught && distanceMeters !== null && distanceMeters <= 60;

              return (
                <div
                  key={member.id}
                  className={`rounded-2xl border p-3.5 transition-all ${
                    isCaught
                      ? 'border-emerald-500/20 bg-[#160b26]/55'
                      : canEncounter
                        ? 'border-[#f5c542]/55 bg-[#1b0e30]'
                        : 'border-white/10 bg-[#160b26]/90'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/15">
                      <MemberAvatar
                        member={member}
                        size="md"
                        className="h-full w-full"
                        dimmed={isCaught}
                      />
                      {isCaught && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#0d0618]/55">
                          <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-white">
                          {member.stageName}
                        </h3>
                        <span className="truncate rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-purple-200/85">
                          {member.title}
                        </span>
                      </div>

                      <p className="mt-0.5 line-clamp-1 text-xs text-purple-200/65">
                        {member.clue}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-medium tabular-nums">
                        <span className="inline-flex items-center gap-1 text-[#f5c542]">
                          <Navigation className="h-3 w-3" />
                          {distanceMeters !== null ? formatDistance(distanceMeters) : '—'}
                        </span>
                        {compass && (
                          <span className="inline-flex items-center gap-1 text-purple-300/80">
                            <Compass className="h-3 w-3" />
                            {compass}
                          </span>
                        )}
                        {member.isCustom && (
                          <span className="rounded bg-[#f5c542]/15 px-1.5 py-0.5 text-[10px] text-[#f5c542]">
                            Custom
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditCharacterMedia(member)}
                        aria-label={`Edit ${member.stageName} photos and song`}
                        title="Edit Photos / Song"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-purple-200 transition hover:bg-white/15"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      {showProgressRing && distanceMeters !== null && (
                        <DistanceProgressRing distanceMeters={distanceMeters} />
                      )}

                      {isCaught ? (
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-semibold text-emerald-300">
                            Caught ✓
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleStartEncounter(member, {
                                isDaily: false,
                                isGoldenFoil: false,
                                targetBearing: Math.floor(Math.random() * 360),
                              })
                            }
                            aria-label={`Open AR Camera with ${member.stageName}`}
                            title="Open AR Camera"
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#9b51e0]/50 bg-[#9b51e0]/20 text-purple-100 transition hover:bg-[#9b51e0]/40"
                          >
                            <Camera className="h-3.5 w-3.5 text-[#f5c542]" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canEncounter}
                          onClick={() => {
                            const bearing =
                              demoMode ||
                              userLocation === null ||
                              (distanceMeters !== null &&
                                distanceMeters <= CATCH_RADIUS_METERS)
                                ? Math.floor(Math.random() * 360)
                                : calculateBearingDegrees(
                                    userLocation.lat,
                                    userLocation.lng,
                                    customCoords[member.id]?.lat ?? member.lat,
                                    customCoords[member.id]?.lng ?? member.lng
                                  );
                            void handleStartEncounter(member, {
                              isDaily: false,
                              isGoldenFoil: false,
                              targetBearing: bearing,
                            });
                          }}
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                            canEncounter
                              ? 'bg-[#9b51e0] text-white shadow-md hover:brightness-110 active:scale-95'
                              : 'cursor-not-allowed border border-white/10 bg-white/5 text-purple-300/45'
                          }`}
                        >
                          AR Catch
                        </button>
                      )}
                    </div>
                  </div>

                  {demoMode && (
                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                      <span className="text-[11px] text-purple-300/70">
                        Assign real-world spot:
                      </span>
                      <button
                        type="button"
                        disabled={!userLocation}
                        onClick={() => handleSetSpot(member.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#f5c542]/35 bg-[#f5c542]/10 px-2.5 py-1 text-[11px] font-semibold text-[#f5c542] transition hover:bg-[#f5c542]/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <MapPin className="h-3 w-3" />
                        {justSetSpotId === member.id
                          ? 'Spot Updated!'
                          : 'Set to My Current Spot'}
                      </button>
                    </div>
                  )}
                </div>
              );
            }
          )}
        </div>
      </section>

      {/* Full-Screen Live Camera AR Catch Screen */}
      {encounterTarget && (
        <CameraCatchModal
          member={encounterTarget.member}
          photoPool={encounterTarget.photoPool}
          audioOverride={getMemberAudioPath(encounterTarget.member, mediaOverrides)}
          targetBearing={encounterTarget.targetBearing}
          isGoldenFoil={encounterTarget.isGoldenFoil}
          onCatchComplete={(memberId) =>
            encounterTarget.isDaily
              ? onCatchDailySpawn(memberId)
              : onCatchMember(memberId)
          }
          onClose={() => setEncounterTarget(null)}
        />
      )}
    </div>
  );
}
