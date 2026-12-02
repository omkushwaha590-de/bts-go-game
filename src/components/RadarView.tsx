import { useMemo, useState } from 'react';
import { CheckCircle2, Compass, MapPin, Navigation, Radio } from 'lucide-react';
import type {
  BtsMember,
  BtsTeam,
  CaughtMap,
  CustomCoordsMap,
  MemberId,
} from '../data/btsData';
import { CATCH_RADIUS_METERS } from '../data/btsData';
import {
  calculateBearingDegrees,
  calculateDistanceMeters,
  formatDistance,
  getCompassDirection,
} from '../utils/geo';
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
  userLocation: UserCoordinates | null;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  demoMode: boolean;
  onCatchMember: (memberId: MemberId) => BtsTeam[];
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

function DistanceProgressRing({ distanceMeters }: { distanceMeters: number }) {
  // Maps 60m -> 0% to 15m (or 0m) -> 100%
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
          stroke="rgba(155, 81, 224, 0.22)"
          strokeWidth="3"
        />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke={inRange ? '#f5c542' : '#9b51e0'}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-300"
        />
      </svg>
      <span
        className={`absolute text-[9px] font-extrabold ${
          inRange ? 'text-[#f5c542]' : 'text-purple-200'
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
  userLocation,
  gpsStatus,
  gpsError,
  demoMode,
  onCatchMember,
  onSetMemberSpot,
  onScatterNearby,
}: RadarViewProps) {
  const [encounterMember, setEncounterMember] = useState<BtsMember | null>(null);
  const [justSetSpotId, setJustSetSpotId] = useState<MemberId | null>(null);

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

  const handleSetSpot = (memberId: MemberId) => {
    onSetMemberSpot(memberId);
    setJustSetSpotId(memberId);
    window.setTimeout(() => {
      setJustSetSpotId((prev) => (prev === memberId ? null : prev));
    }, 1500);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* GPS Status Banner */}
      <div className="rounded-2xl border border-[#9b51e0]/25 bg-[#1a0d2e]/90 px-4 py-3 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                gpsStatus === 'active'
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : gpsStatus === 'loading'
                    ? 'animate-pulse bg-[#f5c542]'
                    : 'bg-rose-500'
              }`}
            />
            <span className="text-xs font-medium text-purple-100">
              {gpsStatus === 'active' && userLocation
                ? `GPS Locked (±${Math.round(userLocation.accuracy ?? 0)}m)`
                : gpsStatus === 'loading'
                  ? 'Acquiring high-accuracy GPS signal...'
                  : gpsStatus === 'unsupported'
                    ? 'Geolocation not supported on this device'
                    : gpsError || 'GPS permission denied'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {gpsStatus === 'active' && userLocation && (
              <button
                type="button"
                onClick={onScatterNearby}
                className="rounded-full border border-[#9b51e0]/50 bg-[#9b51e0]/20 px-2.5 py-0.5 text-[10px] font-bold text-purple-100 transition hover:bg-[#9b51e0]/40"
              >
                Respawn Nearby
              </button>
            )}
            {demoMode && (
              <span className="rounded-full bg-[#f5c542]/20 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#f5c542] uppercase">
                Couch Mode
              </span>
            )}
          </div>
        </div>
        {(gpsStatus === 'denied' || gpsStatus === 'unsupported') && !demoMode && (
          <p className="mt-1.5 text-[11px] text-purple-300/80">
            Enable location permissions in your browser, or switch on{' '}
            <strong className="text-[#f5c542]">Demo / Couch Mode</strong> below to test encounters indoors.
          </p>
        )}
      </div>

      {/* Pulsing Purple Radar Graphic */}
      <section className="relative overflow-hidden rounded-3xl border border-[#9b51e0]/35 bg-gradient-to-b from-[#1a0d2e] to-[#120722] p-5 shadow-[0_0_40px_rgba(155,81,224,0.18)]">
        <div className="flex flex-col items-center text-center">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <div className="animate-radar-pulse absolute inset-4 rounded-full border border-[#9b51e0]/50" />
            <div
              className="animate-radar-pulse absolute inset-4 rounded-full border border-[#f5c542]/30"
              style={{ animationDelay: '1.2s' }}
            />

            <div className="absolute inset-0 rounded-full border border-[#9b51e0]/25 bg-[#0d0618]/60" />
            <div className="absolute inset-6 rounded-full border border-[#9b51e0]/25" />
            <div className="absolute inset-12 rounded-full border border-[#9b51e0]/30" />

            <div className="absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-[#9b51e0]/20" />
            <div className="absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-[#9b51e0]/20" />

            <div
              className="animate-radar-sweep absolute inset-1 rounded-full"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(155, 81, 224, 0.45) 0deg, rgba(155, 81, 224, 0.08) 55deg, transparent 90deg, transparent 360deg)',
              }}
            />

            <div className="relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#f5c542]/60 bg-[#1a0d2e]/95 px-2 shadow-[0_0_20px_rgba(155,81,224,0.55)]">
              <Radio className="mb-0.5 h-4 w-4 text-[#f5c542]" />
              {nearestUncaught ? (
                <>
                  <span className="text-sm font-extrabold tracking-tight text-white">
                    {nearestUncaught.distanceMeters !== null
                      ? formatDistance(nearestUncaught.distanceMeters)
                      : 'Scanning'}
                  </span>
                  <span className="max-w-full truncate text-[9px] font-medium text-purple-200">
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

          <div className="mt-3">
            {nearestUncaught ? (
              <p className="text-xs text-purple-200/90">
                Nearest signal:{' '}
                <span className="font-semibold text-[#f5c542]">
                  {nearestUncaught.member.stageName}
                </span>{' '}
                — get within{' '}
                <span className="font-semibold text-white">
                  {CATCH_RADIUS_METERS}m
                </span>{' '}
                to launch AR
              </p>
            ) : (
              <p className="text-xs font-medium text-[#f5c542]">
                All characters captured! Check your Photocard Binder 💜
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Nearby Members List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold tracking-wide text-purple-100 uppercase">
            Nearby Signals
          </h2>
          <span className="text-xs text-purple-300/80">
            Trigger radius: {CATCH_RADIUS_METERS}m
          </span>
        </div>

        <div className="space-y-3">
          {enrichedMembers.map(
            ({
              member,
              distanceMeters,
              compass,
              isCaught,
              isWithinRange,
            }) => {
              const canEncounter = !isCaught && (isWithinRange || demoMode);
              const hasCustomSpot = Boolean(customCoords[member.id]);
              const showProgressRing =
                !isCaught && distanceMeters !== null && distanceMeters <= 60;

              return (
                <div
                  key={member.id}
                  className={`rounded-2xl border p-3.5 transition-all ${
                    isCaught
                      ? 'border-emerald-500/30 bg-[#1a0d2e]/60'
                      : canEncounter
                        ? 'border-[#f5c542]/60 bg-[#1a0d2e] shadow-[0_0_20px_rgba(155,81,224,0.22)]'
                        : 'border-[#9b51e0]/20 bg-[#1a0d2e]/90'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#9b51e0]/40">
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
                        <h3 className="truncate text-base font-bold text-white">
                          {member.stageName}
                        </h3>
                        <span className="truncate rounded-full bg-[#9b51e0]/20 px-2 py-0.5 text-[10px] font-medium text-purple-200">
                          {member.title}
                        </span>
                      </div>

                      <p className="mt-0.5 line-clamp-2 text-xs text-purple-200/75">
                        {member.clue}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-medium">
                        <span className="inline-flex items-center gap-1 text-[#f5c542]">
                          <Navigation className="h-3 w-3" />
                          {distanceMeters !== null ? formatDistance(distanceMeters) : '—'}
                        </span>
                        {compass && (
                          <span className="inline-flex items-center gap-1 text-purple-300">
                            <Compass className="h-3 w-3" />
                            {compass}
                          </span>
                        )}
                        {member.isCustom && (
                          <span className="rounded bg-[#f5c542]/15 px-1.5 py-0.5 text-[10px] text-[#f5c542]">
                            Custom
                          </span>
                        )}
                        {hasCustomSpot && (
                          <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-200">
                            Pinned
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {showProgressRing && distanceMeters !== null && (
                        <DistanceProgressRing distanceMeters={distanceMeters} />
                      )}

                      {isCaught ? (
                        <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
                          Caught ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canEncounter}
                          onClick={() => setEncounterMember(member)}
                          className={`rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all ${
                            canEncounter
                              ? 'bg-gradient-to-r from-[#9b51e0] to-[#b56ef5] text-white shadow-[0_0_16px_rgba(155,81,224,0.75)] hover:brightness-110 active:scale-95'
                              : 'cursor-not-allowed border border-purple-500/20 bg-[#0d0618]/70 text-purple-400/60'
                          }`}
                        >
                          AR Catch
                        </button>
                      )}
                    </div>
                  </div>

                  {demoMode && (
                    <div className="mt-3 flex items-center justify-between border-t border-[#9b51e0]/20 pt-2.5">
                      <span className="text-[11px] text-purple-300/75">
                        Assign real-world spot:
                      </span>
                      <button
                        type="button"
                        disabled={!userLocation}
                        onClick={() => handleSetSpot(member.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#f5c542]/40 bg-[#f5c542]/10 px-2.5 py-1 text-[11px] font-semibold text-[#f5c542] transition hover:bg-[#f5c542]/20 disabled:cursor-not-allowed disabled:opacity-40"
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

      {/* Full-Screen Live Rear-Camera AR Catch Screen */}
      {encounterMember && (
        <CameraCatchModal
          member={encounterMember}
          onCatchComplete={onCatchMember}
          onClose={() => setEncounterMember(null)}
        />
      )}
    </div>
  );
}
