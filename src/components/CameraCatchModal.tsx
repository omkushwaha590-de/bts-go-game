import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  Camera,
  ChevronUp,
  Download,
  RefreshCw,
  Sparkles,
  VideoOff,
  X,
} from 'lucide-react';
import type { BtsMember, BtsTeam, MemberId } from '../data/btsData';
import { isMuted, playClip, stopAudio } from '../utils/audioPlayer';
import { playShutterSound, unlockAudioContext } from '../utils/proximityFeedback';
import { MemberAvatar } from './MemberAvatar';

interface CameraCatchModalProps {
  member: BtsMember;
  isGoldenFoil?: boolean;
  onCatchComplete: (memberId: MemberId) => BtsTeam[];
  onClose: () => void;
}

type CatchPhase = 'aiming' | 'throwing' | 'caught';
type FacingMode = 'environment' | 'user';

function formatSouvenirDate(date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const months = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ];
  return `${day} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function CameraCatchModal({
  member,
  isGoldenFoil = false,
  onCatchComplete,
  onClose,
}: CameraCatchModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const throwTimerRef = useRef<number | null>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);
  const [phase, setPhase] = useState<CatchPhase>('aiming');
  const [showFlash, setShowFlash] = useState(false);
  const [unlockedTeams, setUnlockedTeams] = useState<BtsTeam[]>([]);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function startCamera(mode: FacingMode) {
      stopCameraTracks();
      setCameraReady(false);
      setCameraFallback(false);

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
          video: { facingMode: mode },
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

    void startCamera(facingMode);

    return () => {
      cancelled = true;
      if (throwTimerRef.current !== null) {
        window.clearTimeout(throwTimerRef.current);
      }
      stopCameraTracks();
    };
  }, [facingMode]);

  const handleClose = () => {
    if (phase === 'throwing') return;
    stopAudio();
    stopCameraTracks();
    onClose();
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const triggerThrow = () => {
    if (phase !== 'aiming') return;
    unlockAudioContext();
    setPhase('throwing');

    throwTimerRef.current = window.setTimeout(() => {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate?.([100, 50, 200]);
        } catch {
          // Ignore vibration errors
        }
      }

      setShowFlash(true);
      window.setTimeout(() => setShowFlash(false), 550);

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

  const handleTakeSnapshot = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    unlockAudioContext();
    playShutterSound(isMuted());
    setShowFlash(true);
    window.setTimeout(() => setShowFlash(false), 380);

    try {
      const vw = Math.max(360, window.innerWidth);
      const vh = Math.max(640, window.innerHeight);
      const scale = Math.min(2, window.devicePixelRatio || 1);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);

      // 1. Background: Video frame (cover) or Cosmic Purple AR Backdrop
      const video = videoRef.current;
      if (
        !cameraFallback &&
        cameraReady &&
        video &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        const videoRatio = video.videoWidth / video.videoHeight;
        const canvasRatio = vw / vh;
        let drawW = vw;
        let drawH = vh;
        let offsetX = 0;
        let offsetY = 0;

        if (videoRatio > canvasRatio) {
          drawW = vh * videoRatio;
          offsetX = (vw - drawW) / 2;
        } else {
          drawH = vw / videoRatio;
          offsetY = (vh - drawH) / 2;
        }

        ctx.save();
        if (facingMode === 'user') {
          ctx.translate(vw, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      } else {
        const grad = ctx.createRadialGradient(
          vw * 0.5,
          vh * 0.3,
          20,
          vw * 0.5,
          vh * 0.45,
          vh * 0.85
        );
        grad.addColorStop(0, '#4c1d95');
        grad.addColorStop(0.5, '#1e0b36');
        grad.addColorStop(1, '#0d0618');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, vw, vh);
      }

      // 2. Composite floating character card in center-upper area
      const cardW = 160;
      const cardH = 206;
      const cardX = (vw - cardW) / 2;
      const cardY = vh * 0.25;

      // Glow behind card
      ctx.save();
      ctx.shadowColor = isGoldenFoil ? '#f5c542' : '#9b51e0';
      ctx.shadowBlur = 28;
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
      ctx.fillStyle = '#1a0d2e';
      ctx.fill();
      ctx.restore();

      // Portrait image or fallback gradient
      const portrait = await loadImage(member.photoPath);
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
      ctx.clip();

      if (portrait) {
        const imgRatio = portrait.width / portrait.height;
        const boxRatio = cardW / cardH;
        let dw = cardW;
        let dh = cardH;
        let dx = cardX;
        let dy = cardY;
        if (imgRatio > boxRatio) {
          dw = cardH * imgRatio;
          dx = cardX - (dw - cardW) / 2;
        } else {
          dh = cardW / imgRatio;
          dy = cardY - (dh - cardH) / 2;
        }
        ctx.drawImage(portrait, dx, dy, dw, dh);
      } else {
        const avatarGrad = ctx.createLinearGradient(
          cardX,
          cardY,
          cardX + cardW,
          cardY + cardH
        );
        avatarGrad.addColorStop(0, member.accentColor || '#9b51e0');
        avatarGrad.addColorStop(1, '#1a0d2e');
        ctx.fillStyle = avatarGrad;
        ctx.fillRect(cardX, cardY, cardW, cardH);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 44px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          member.stageName.slice(0, 2).toUpperCase(),
          cardX + cardW / 2,
          cardY + cardH / 2
        );
      }
      ctx.restore();

      // Card border
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
      ctx.lineWidth = 3;
      ctx.strokeStyle = isGoldenFoil ? '#f5c542' : '#9b51e0';
      ctx.stroke();
      ctx.restore();

      // Name pill above card
      const pillW = Math.min(vw - 48, 220);
      const pillH = 38;
      const pillX = (vw - pillW) / 2;
      const pillY = cardY - pillH - 12;
      ctx.save();
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 19);
      ctx.fillStyle = 'rgba(13, 6, 24, 0.85)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(245, 197, 66, 0.7)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(member.stageName, vw / 2, pillY + pillH / 2);
      ctx.restore();

      // 3. Bottom-right souvenir stamp badge
      const stampText = `ARMY RADAR • ${member.stageName.toUpperCase()} • ${formatSouvenirDate()} 💜`;
      ctx.save();
      ctx.font = '700 10px sans-serif';
      const measured = ctx.measureText(stampText).width;
      const stampW = Math.min(vw - 32, measured + 24);
      const stampH = 34;
      const stampX = vw - stampW - 16;
      const stampY = vh - stampH - 20;

      drawRoundedRect(ctx, stampX, stampY, stampW, stampH, 12);
      ctx.fillStyle = 'rgba(13, 6, 24, 0.84)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(155, 81, 224, 0.75)';
      ctx.stroke();

      ctx.fillStyle = '#f5c542';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stampText, stampX + stampW / 2, stampY + stampH / 2);
      ctx.restore();

      setSnapshotDataUrl(canvas.toDataURL('image/png'));
    } finally {
      setIsCapturing(false);
    }
  };

  const handleSaveSnapshotToPhone = async () => {
    if (!snapshotDataUrl) return;
    const filename = `army-ar-${member.id}.png`;

    try {
      const res = await fetch(snapshotDataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `ARMY Radar — ${member.stageName}`,
        });
        return;
      }
    } catch {
      // Fallback to direct anchor download below
    }

    const link = document.createElement('a');
    link.href = snapshotDataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    touchStartYRef.current = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (touchStartYRef.current === null) return;
    const deltaY = e.clientY - touchStartYRef.current;
    touchStartYRef.current = null;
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
      {/* Background: Live Camera or Cosmic Purple AR Fallback */}
      {!cameraFallback && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            cameraReady ? 'opacity-100' : 'opacity-0'
          } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
        />
      )}

      {(cameraFallback || !cameraReady) && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 28%, rgba(155, 81, 224, 0.42), rgba(22, 11, 38, 0.94) 58%, #0d0618 100%)',
          }}
        >
          <div
            className="absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(155,81,224,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(155,81,224,0.35) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
          />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/75" />

      {showFlash && (
        <div className="animate-capture-flash pointer-events-none absolute inset-0 z-40 bg-white" />
      )}

      {/* Top AR HUD Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 backdrop-blur-md">
          {cameraFallback ? (
            <VideoOff className="h-3.5 w-3.5 text-[#f5c542]" />
          ) : (
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          )}
          <span className="text-[11px] font-semibold tracking-wide text-white">
            {cameraFallback
              ? 'Cosmic AR'
              : facingMode === 'user'
                ? 'Selfie AR'
                : 'Live AR'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!cameraFallback && (
            <button
              type="button"
              onClick={handleFlipCamera}
              disabled={phase === 'throwing'}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-black/75 disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#f5c542]" />
              Flip Camera
            </button>
          )}

          <button
            type="button"
            onClick={handleClose}
            disabled={phase === 'throwing'}
            aria-label="Close AR encounter"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center-Upper Floating Character Overlay (140px x 180px) */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-14">
        <div
          className={`flex flex-col items-center transition-all duration-500 ${
            phase === 'caught' ? 'scale-90 opacity-25' : 'animate-ar-bob'
          }`}
        >
          <div
            className={`mb-2.5 rounded-full border px-3.5 py-1 text-center backdrop-blur-md ${
              isGoldenFoil
                ? 'border-[#f5c542] bg-[#1a0d2e]/90 shadow-[0_0_24px_rgba(245,197,66,0.45)]'
                : 'border-white/20 bg-[#0d0618]/80 shadow-lg'
            }`}
          >
            <p id="ar-encounter-title" className="text-sm font-bold text-white">
              {member.stageName}
            </p>
            <p className="text-[10px] font-semibold tracking-wider text-[#f5c542] uppercase">
              {isGoldenFoil ? 'Golden Foil • Limited Daily' : member.title}
            </p>
          </div>

          <div
            className={`relative h-[180px] w-[140px] overflow-hidden rounded-2xl border-2 bg-[#1a0d2e] ${
              isGoldenFoil
                ? 'border-[#f5c542] shadow-[0_0_32px_rgba(245,197,66,0.65)]'
                : 'border-[#9b51e0] shadow-[0_0_28px_rgba(155,81,224,0.65)]'
            }`}
          >
            <MemberAvatar member={member} size="lg" className="h-full w-full" />
          </div>

          <p className="mt-3 max-w-[260px] rounded-xl bg-black/55 px-3 py-1.5 text-center text-[11px] text-purple-100 backdrop-blur-sm">
            {member.clue}
          </p>
        </div>
      </div>

      {/* Bottom Controls: BTS Ball + Snapshot Shutter */}
      {phase !== 'caught' && (
        <div className="relative z-20 flex flex-col items-center pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="mb-3 flex items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-purple-100 backdrop-blur-sm">
            <ChevronUp className="h-3.5 w-3.5 animate-bounce text-[#f5c542]" />
            Swipe up or tap BTS Ball
          </div>

          <div className="relative flex w-full max-w-xs items-center justify-center">
            <button
              type="button"
              onClick={triggerThrow}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              disabled={phase === 'throwing'}
              aria-label="Throw ARMY Bomb BTS Ball"
              className={`relative flex h-[76px] w-[76px] touch-none items-center justify-center rounded-full border-2 border-[#f5c542] bg-gradient-to-b from-[#9b51e0] via-[#6d28d9] to-[#2e1065] text-white shadow-[0_0_28px_rgba(155,81,224,0.85)] transition-all duration-600 ease-out select-none active:scale-95 ${
                phase === 'throwing'
                  ? '-translate-y-[270px] scale-[0.55] opacity-0'
                  : ''
              }`}
            >
              <span className="pointer-events-none absolute -inset-2 rounded-full border border-[#f5c542]/45 opacity-75" />
              <div className="flex flex-col items-center">
                <span className="text-2xl leading-none">💜</span>
                <span className="mt-0.5 text-[9px] font-extrabold tracking-wider text-[#f5c542] uppercase">
                  BTS Ball
                </span>
              </div>
            </button>

            {/* Circular Camera Shutter Button */}
            <button
              type="button"
              onClick={handleTakeSnapshot}
              disabled={isCapturing || phase === 'throwing'}
              aria-label="Take AR photo"
              className="absolute right-4 flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-md transition hover:bg-black/80 active:scale-95 disabled:opacity-40"
            >
              <Camera className="h-5 w-5 text-[#f5c542]" />
            </button>
          </div>
        </div>
      )}

      {/* Post-Catch Celebration Overlay */}
      {phase === 'caught' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#160b26] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#9b51e0]/25 text-[#f5c542]">
              <Sparkles className="h-5 w-5" />
            </div>

            <p className="text-[11px] font-bold tracking-widest text-[#f5c542] uppercase">
              Gotcha!
            </p>
            <h3 className="mt-1 text-2xl font-extrabold text-white">
              {member.stageName} Caught!
            </h3>
            <p className="mt-0.5 text-xs text-purple-200/80">
              {isGoldenFoil
                ? 'Golden Foil Daily Variant collected'
                : `${member.title} added to your binder`}
            </p>

            <div
              className={`mx-auto my-4 h-36 w-28 overflow-hidden rounded-2xl border-2 ${
                isGoldenFoil ? 'border-[#f5c542]' : 'border-[#9b51e0]'
              }`}
            >
              <MemberAvatar member={member} size="lg" className="h-full w-full" />
            </div>

            {unlockedTeams.length > 0 && (
              <div className="mb-4 space-y-2">
                {unlockedTeams.map((team) => (
                  <div
                    key={team.id}
                    className="rounded-2xl border border-[#f5c542]/40 bg-[#f5c542]/10 p-3 text-left"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#f5c542]">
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

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleTakeSnapshot}
                disabled={isCapturing}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/10"
              >
                <Camera className="h-4 w-4 text-[#f5c542]" />
                Take Photo
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 rounded-2xl bg-[#9b51e0] py-3 text-sm font-bold text-white transition hover:brightness-110 active:scale-95"
              >
                Collect & Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AR Souvenir Photo Preview Sheet */}
      {snapshotDataUrl && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 p-4 backdrop-blur-md sm:items-center">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#160b26] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">AR Souvenir Photo</h4>
              <button
                type="button"
                onClick={() => setSnapshotDataUrl(null)}
                className="rounded-full bg-white/10 p-1.5 text-purple-200 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
              <img
                src={snapshotDataUrl}
                alt={`AR Souvenir with ${member.stageName}`}
                className="max-h-[55dvh] w-full object-contain"
              />
            </div>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setSnapshotDataUrl(null)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-purple-100 hover:bg-white/10"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveSnapshotToPhone}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f5c542] py-2.5 text-xs font-extrabold text-[#0d0618] hover:brightness-105"
              >
                <Download className="h-4 w-4" />
                Save / Share Photo ⬇️
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
