import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Award, ChevronUp, Sparkles, VideoOff, X } from 'lucide-react';
import type { BtsMember, BtsTeam, MemberId } from '../data/btsData';
import { playClip, stopAudio } from '../utils/audioPlayer';
import { MemberAvatar } from './MemberAvatar';

interface CameraCatchModalProps {
  member: BtsMember;
  onCatchComplete: (memberId: MemberId) => BtsTeam[];
  onClose: () => void;
}

type CatchPhase = 'aiming' | 'throwing' | 'caught';

export function CameraCatchModal({
  member,
  onCatchComplete,
  onClose,
}: CameraCatchModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const throwTimerRef = useRef<number | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);
  const [phase, setPhase] = useState<CatchPhase>('aiming');
  const [showFlash, setShowFlash] = useState(false);
  const [unlockedTeams, setUnlockedTeams] = useState<BtsTeam[]>([]);

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function startRearCamera() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) setCameraFallback(true);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraReady(true);
      } catch {
        if (!cancelled) {
          setCameraFallback(true);
        }
      }
    }

    void startRearCamera();

    return () => {
      cancelled = true;
      if (throwTimerRef.current !== null) {
        window.clearTimeout(throwTimerRef.current);
      }
      stopCameraTracks();
    };
  }, []);

  const handleClose = () => {
    if (phase === 'throwing') return;
    stopAudio();
    stopCameraTracks();
    onClose();
  };

  const triggerThrow = () => {
    if (phase !== 'aiming') return;
    setPhase('throwing');

    throwTimerRef.current = window.setTimeout(() => {
      // Impact feedback: vibration + flash + confetti + song playback
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate?.([100, 50, 200]);
        } catch {
          // Ignore vibration errors
        }
      }

      setShowFlash(true);
      window.setTimeout(() => setShowFlash(false), 550);

      // Play character's song ON CATCH (plays for 6 seconds via audioPlayer)
      void playClip(member.audioPath);

      const newlyUnlocked = onCatchComplete(member.id);
      setUnlockedTeams(newlyUnlocked);
      setPhase('caught');

      const isOt7 = newlyUnlocked.some((t) => t.id === 'ot7');
      const colors = ['#9b51e0', '#f5c542', '#c084fc', '#ffffff'];
      confetti({
        particleCount: isOt7 ? 150 : 90,
        spread: isOt7 ? 105 : 75,
        origin: { y: 0.52 },
        colors,
      });
    }, 600);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    touchStartYRef.current = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (touchStartYRef.current === null) return;
    const deltaY = e.clientY - touchStartYRef.current;
    touchStartYRef.current = null;
    // Swipe up (deltaY < -28) or tap (small movement) both throw
    if (deltaY < -28 || Math.abs(deltaY) <= 14) {
      triggerThrow();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY < -28) {
      triggerThrow();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#0d0618]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ar-encounter-title"
    >
      {/* Background: Live Rear Camera or Cosmic Purple AR Fallback */}
      {!cameraFallback ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            cameraReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}

      {/* Cosmic Purple AR Backdrop (shown when camera unavailable or loading) */}
      {(cameraFallback || !cameraReady) && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 28%, rgba(155, 81, 224, 0.45), rgba(26, 13, 46, 0.92) 55%, #0d0618 100%)',
          }}
        >
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(155,81,224,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(155,81,224,0.35) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
          />
        </div>
      )}

      {/* Subtle AR HUD Vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75" />

      {/* Capture Flash */}
      {showFlash && (
        <div className="animate-capture-flash pointer-events-none absolute inset-0 z-40 bg-white" />
      )}

      {/* Top AR HUD Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#9b51e0]/50 bg-[#0d0618]/75 px-3 py-1.5 backdrop-blur-md">
          {cameraFallback ? (
            <VideoOff className="h-3.5 w-3.5 text-[#f5c542]" />
          ) : (
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          )}
          <span className="text-[11px] font-bold tracking-wide text-purple-100">
            {cameraFallback ? 'COSMIC AR MODE' : 'LIVE AR CAMERA'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleClose}
          disabled={phase === 'throwing'}
          aria-label="Close AR encounter"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Center-Upper Floating Character Overlay (140px x 180px) */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-16">
        <div
          className={`flex flex-col items-center transition-all duration-500 ${
            phase === 'caught' ? 'scale-90 opacity-30' : 'animate-ar-bob'
          }`}
        >
          {/* Floating Name/Title Badge */}
          <div className="mb-2.5 rounded-full border border-[#f5c542]/60 bg-[#0d0618]/85 px-3.5 py-1 text-center shadow-[0_0_20px_rgba(155,81,224,0.6)] backdrop-blur-md">
            <p id="ar-encounter-title" className="text-sm font-extrabold text-white">
              {member.stageName}
            </p>
            <p className="text-[10px] font-semibold tracking-wider text-[#f5c542] uppercase">
              {member.title}
            </p>
          </div>

          {/* 140px x 180px Floating Collectible Card */}
          <div className="relative h-[180px] w-[140px] overflow-hidden rounded-2xl border-2 border-[#9b51e0] bg-[#1a0d2e] shadow-[0_0_32px_rgba(155,81,224,0.8)]">
            <MemberAvatar
              member={member}
              size="lg"
              className="h-full w-full"
            />
            <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-[#f5c542]/45" />
          </div>

          <p className="mt-3 max-w-[260px] rounded-xl bg-black/55 px-3 py-1.5 text-center text-[11px] italic text-purple-100 backdrop-blur-sm">
            “{member.clue}”
          </p>
        </div>
      </div>

      {/* Bottom Throwable ARMY Bomb ("BTS Ball") Controls */}
      {phase !== 'caught' && (
        <div className="relative z-20 flex flex-col items-center pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="mb-3 flex items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-purple-100 backdrop-blur-sm">
            <ChevronUp className="h-3.5 w-3.5 animate-bounce text-[#f5c542]" />
            Swipe up or tap BTS Ball to catch!
          </div>

          <button
            type="button"
            onClick={triggerThrow}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            disabled={phase === 'throwing'}
            aria-label="Throw ARMY Bomb BTS Ball"
            className={`relative flex h-[76px] w-[76px] touch-none items-center justify-center rounded-full border-2 border-[#f5c542] bg-gradient-to-b from-[#9b51e0] via-[#6d28d9] to-[#2e1065] text-white shadow-[0_0_30px_rgba(155,81,224,0.9),0_0_16px_rgba(245,197,66,0.65)] transition-all duration-600 ease-out select-none active:scale-95 ${
              phase === 'throwing'
                ? '-translate-y-[270px] scale-[0.55] opacity-0'
                : 'animate-pulse'
            }`}
          >
            {/* Pulsing Halo */}
            <span className="pointer-events-none absolute -inset-2 rounded-full border border-[#f5c542]/50 opacity-75" />
            <div className="flex flex-col items-center">
              <span className="text-2xl leading-none">💜</span>
              <span className="mt-0.5 text-[9px] font-extrabold tracking-wider text-[#f5c542] uppercase">
                BTS Ball
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Celebratory "Gotcha! [Name] Caught!" Overlay */}
      {phase === 'caught' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="holo-border w-full max-w-sm rounded-3xl p-[2px] shadow-[0_0_50px_rgba(245,197,66,0.45)]">
            <div className="rounded-[22px] bg-gradient-to-b from-[#251242] to-[#110620] p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9b51e0] to-[#f5c542] text-white shadow-lg">
                <Sparkles className="h-6 w-6" />
              </div>

              <p className="text-xs font-extrabold tracking-widest text-[#f5c542] uppercase">
                Gotcha!
              </p>
              <h3 className="mt-1 text-2xl font-extrabold text-white">
                {member.stageName} Caught!
              </h3>
              <p className="mt-0.5 text-xs font-medium text-purple-200">
                {member.title} added to your Photocard Binder
              </p>

              <div className="mx-auto my-4 h-36 w-28 overflow-hidden rounded-2xl border-2 border-[#f5c542] shadow-[0_0_24px_rgba(245,197,66,0.35)]">
                <MemberAvatar member={member} size="lg" className="h-full w-full" />
              </div>

              {unlockedTeams.length > 0 && (
                <div className="mb-4 space-y-2">
                  {unlockedTeams.map((team) => (
                    <div
                      key={team.id}
                      className="rounded-2xl border border-[#f5c542]/50 bg-[#f5c542]/10 p-3 text-left"
                    >
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[#f5c542]">
                        <Award className="h-4 w-4 shrink-0" />
                        <span>Unlocked: {team.name}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-purple-100">
                        {team.rewardTitle}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleClose}
                className="w-full rounded-2xl bg-gradient-to-r from-[#9b51e0] to-[#f5c542] py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-95"
              >
                Collect & Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
