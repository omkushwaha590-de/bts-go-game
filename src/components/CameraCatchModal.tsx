import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Download,
  MoveHorizontal,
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
  targetBearing?: number;
  isGoldenFoil?: boolean;
  onCatchComplete: (memberId: MemberId) => BtsTeam[];
  onClose: () => void;
}

type CatchPhase = 'aiming' | 'throwing' | 'missed' | 'caught';
type FacingMode = 'environment' | 'user';

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface WebkitDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function computeDeltaAngle(targetDeg: number, currentDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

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
  targetBearing: propTargetBearing,
  isGoldenFoil = false,
  onCatchComplete,
  onClose,
}: CameraCatchModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const throwTimerRef = useRef<number | null>(null);
  const missTimerRef = useRef<number | null>(null);

  const targetBearing = useMemo(
    () => propTargetBearing ?? Math.floor(Math.random() * 360),
    [propTargetBearing]
  );

  // Start simulated heading offset by +42° so desktop/no-magnetometer users
  // immediately see the directional prompt and can drag to aim.
  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [manualPanOffsetDeg, setManualPanOffsetDeg] = useState<number>(0);
  const [compassNeedsPermission, setCompassNeedsPermission] = useState<boolean>(
    () =>
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof (DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission)
        .requestPermission === 'function'
  );
  const [compassPermissionGranted, setCompassPermissionGranted] =
    useState<boolean>(false);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);
  const [phase, setPhase] = useState<CatchPhase>('aiming');
  const [missToast, setMissToast] = useState<string | null>(null);
  const [showFlash, setShowFlash] = useState(false);
  const [unlockedTeams, setUnlockedTeams] = useState<BtsTeam[]>([]);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  // Effective heading: live compass + manual pan, or simulated heading + manual pan
  const effectiveHeading = useMemo(() => {
    const base = compassHeading ?? normalizeDegrees(targetBearing + 42);
    return normalizeDegrees(base + manualPanOffsetDeg);
  }, [compassHeading, manualPanOffsetDeg, targetBearing]);

  const deltaAngle = useMemo(
    () => computeDeltaAngle(targetBearing, effectiveHeading),
    [targetBearing, effectiveHeading]
  );

  const deltaAngleRef = useRef<number>(deltaAngle);
  deltaAngleRef.current = deltaAngle;

  const isTargetInFrame = Math.abs(deltaAngle) <= 28;
  const isTargetLocked = Math.abs(deltaAngle) <= 25;
  const offsetXPercent = (deltaAngle / 35) * 50;

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  // Start rear / front camera stream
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
      if (missTimerRef.current !== null) {
        window.clearTimeout(missTimerRef.current);
      }
      stopCameraTracks();
    };
  }, [facingMode]);

  // Device compass listener (deviceorientationabsolute + deviceorientation fallback)
  useEffect(() => {
    if (compassNeedsPermission && !compassPermissionGranted) {
      return;
    }

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const webkitHeading = (event as WebkitDeviceOrientationEvent)
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setCompassHeading(normalizeDegrees(webkitHeading));
        return;
      }
      if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
        setCompassHeading(normalizeDegrees(360 - event.alpha));
      }
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [compassNeedsPermission, compassPermissionGranted]);

  const handleRequestCompass = async () => {
    const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
    if (typeof DOE?.requestPermission !== 'function') {
      setCompassNeedsPermission(false);
      setCompassPermissionGranted(true);
      return;
    }
    try {
      const res = await DOE.requestPermission();
      if (res === 'granted') {
        setCompassPermissionGranted(true);
        setCompassNeedsPermission(false);
      }
    } catch {
      // User denied or unsupported; manual drag pan remains available
    }
  };

  const handleClose = () => {
    if (phase === 'throwing') return;
    stopAudio();
    stopCameraTracks();
    onClose();
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Manual horizontal pan drag on AR viewport
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'aiming') return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartXRef.current = e.clientX;
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null || phase !== 'aiming') return;
    const dx = e.clientX - dragStartXRef.current;
    dragStartXRef.current = e.clientX;
    // Dragging left pans heading right (+), dragging right pans heading left (-)
    setManualPanOffsetDeg((prev) => prev - dx * 0.25);
  };

  const handleViewportPointerUp = () => {
    dragStartXRef.current = null;
  };

  const triggerThrow = () => {
    if (phase !== 'aiming') return;
    unlockAudioContext();
    setMissToast(null);
    setPhase('throwing');

    throwTimerRef.current = window.setTimeout(() => {
      const liveDelta = Math.abs(deltaAngleRef.current);
      const isHit = liveDelta <= 22;

      if (!isHit) {
        // MISS: do NOT catch the character
        setPhase('missed');
        setMissToast('Missed! Keep them inside the target ring!');
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate?.(60);
          } catch {
            // Ignore
          }
        }
        missTimerRef.current = window.setTimeout(() => {
          setPhase('aiming');
        }, 450);
        window.setTimeout(() => {
          setMissToast(null);
        }, 2200);
        return;
      }

      // HIT!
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
    }, 550);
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

      // 1. Background: Video frame or Cosmic Purple AR Backdrop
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

      // 2. Composite floating 160x215 character card (top-aligned crop for faces)
      const cardW = 160;
      const cardH = 215;
      const cardX = (vw - cardW) / 2 + (deltaAngle / 35) * (vw * 0.5);
      const cardY = vh * 0.23;

      ctx.save();
      ctx.shadowColor = isGoldenFoil ? '#f5c542' : '#9b51e0';
      ctx.shadowBlur = 28;
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.fillStyle = '#1a0d2e';
      ctx.fill();
      ctx.restore();

      const portrait = await loadImage(member.photoPath);
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.clip();

      if (portrait) {
        const imgRatio = portrait.width / portrait.height;
        const boxRatio = cardW / cardH;
        let dw = cardW;
        let dh = cardH;
        let dx = cardX;
        const dy = cardY; // object-top framing
        if (imgRatio > boxRatio) {
          dw = cardH * imgRatio;
          dx = cardX - (dw - cardW) / 2;
        } else {
          dh = cardW / imgRatio;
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

      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.lineWidth = 3;
      ctx.strokeStyle = isGoldenFoil ? '#f5c542' : '#c084fc';
      ctx.stroke();
      ctx.restore();

      // Name pill directly beneath card
      const pillW = Math.min(vw - 48, 200);
      const pillH = 34;
      const pillX = cardX + (cardW - pillW) / 2;
      const pillY = cardY + cardH + 10;
      ctx.save();
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 17);
      ctx.fillStyle = 'rgba(13, 6, 24, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(245, 197, 66, 0.7)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(member.stageName, pillX + pillW / 2, pillY + pillH / 2);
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

  const handleBallPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    touchStartYRef.current = e.clientY;
  };

  const handleBallPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (touchStartYRef.current === null) return;
    const deltaY = e.clientY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY < -28 || Math.abs(deltaY) <= 14) {
      triggerThrow();
    }
  };

  const handleBallTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleBallTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY < -28) {
      triggerThrow();
    }
  };

  const absDeltaDeg = Math.round(Math.abs(deltaAngle));
  const turnDirection = deltaAngle > 0 ? 'Right' : 'Left';

  return (
    <div
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      className="fixed inset-0 z-50 flex touch-pan-y flex-col justify-between overflow-hidden bg-[#0d0618] select-none"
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

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75" />

      {showFlash && (
        <div className="animate-capture-flash pointer-events-none absolute inset-0 z-40 bg-white" />
      )}

      {/* Top AR HUD Bar */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 backdrop-blur-md">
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

          {compassNeedsPermission && (
            <button
              type="button"
              onClick={handleRequestCompass}
              className="inline-flex items-center gap-1 rounded-full border border-[#f5c542]/50 bg-[#f5c542]/20 px-2.5 py-1.5 text-[11px] font-bold text-[#f5c542] backdrop-blur-md"
            >
              <Compass className="h-3.5 w-3.5" />
              Enable Compass 🧭
            </button>
          )}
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
              Flip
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

      {/* Center Target Reticle (50% X, 42% Y) */}
      {phase !== 'caught' && (
        <div
          className="pointer-events-none absolute left-1/2 top-[42%] z-10 -translate-x-1/2 -translate-y-1/2"
          aria-hidden="true"
        >
          <div
            className={`flex h-56 w-44 items-center justify-center rounded-3xl border-2 border-dashed transition-all duration-200 ${
              isTargetLocked
                ? 'scale-105 border-[#f5c542] bg-[#f5c542]/10 shadow-[0_0_28px_rgba(245,197,66,0.45)]'
                : isTargetInFrame
                  ? 'border-[#9b51e0]/70 bg-[#9b51e0]/5'
                  : 'border-white/20 opacity-40'
            }`}
          >
            <span
              className={`text-lg font-bold ${
                isTargetLocked ? 'text-[#f5c542]' : 'text-white/40'
              }`}
            >
              [ + ]
            </span>
          </div>
        </div>
      )}

      {/* World-Space Positioned Floating Character Card (160px x 215px) */}
      {phase !== 'caught' && (
        <div
          className="pointer-events-none absolute top-[42%] left-1/2 z-10 -translate-y-1/2 transition-transform duration-75 ease-out"
          style={{
            transform: `translate(calc(-50% + ${offsetXPercent}vw), -50%)`,
          }}
        >
          <div className="animate-ar-bob flex flex-col items-center">
            {/* 160px x 215px Floating Holographic Frame */}
            <div
              className={`relative h-[215px] w-[160px] overflow-hidden rounded-2xl border-2 bg-[#1a0d2e] shadow-[0_12px_36px_rgba(155,81,224,0.65)] ${
                isGoldenFoil
                  ? 'border-[#f5c542]'
                  : isTargetLocked
                    ? 'border-[#f5c542]'
                    : 'border-purple-400'
              }`}
            >
              <MemberAvatar
                member={member}
                size="card"
                className="h-full w-full"
              />
            </div>

            {/* Clean Name Pill Directly Beneath (no text overlapping face) */}
            <div className="mt-2.5 rounded-full border border-white/20 bg-[#0d0618]/90 px-3.5 py-1 text-center shadow-lg backdrop-blur-md">
              <p id="ar-encounter-title" className="text-xs font-extrabold text-white">
                {member.stageName}
              </p>
              <p className="text-[10px] font-semibold tracking-wider text-[#f5c542] uppercase">
                {isGoldenFoil ? 'Golden Foil • Daily' : member.title}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Off-Screen Left / Right Directional HUD Arrows */}
      {phase !== 'caught' && Math.abs(deltaAngle) > 25 && (
        <>
          {deltaAngle < -25 ? (
            <div className="pointer-events-none absolute top-[42%] left-3 z-20 flex -translate-y-1/2 items-center gap-1 rounded-full border border-[#f5c542]/60 bg-black/75 px-3 py-1.5 text-xs font-bold text-[#f5c542] shadow-lg backdrop-blur-md animate-pulse">
              <ChevronLeft className="h-4 w-4" />
              <span>Turn Left</span>
            </div>
          ) : (
            <div className="pointer-events-none absolute top-[42%] right-3 z-20 flex -translate-y-1/2 items-center gap-1 rounded-full border border-[#f5c542]/60 bg-black/75 px-3 py-1.5 text-xs font-bold text-[#f5c542] shadow-lg backdrop-blur-md animate-pulse">
              <span>Turn Right</span>
              <ChevronRight className="h-4 w-4" />
            </div>
          )}
        </>
      )}

      {/* Miss Toast */}
      {missToast && (
        <div className="pointer-events-none absolute top-24 left-1/2 z-30 -translate-x-1/2 rounded-full border border-rose-400/50 bg-rose-950/90 px-4 py-1.5 text-xs font-bold text-rose-200 shadow-lg backdrop-blur-md">
          {missToast}
        </div>
      )}

      {/* Bottom Controls: Guidance Prompt, BTS Ball & Snapshot Shutter */}
      {phase !== 'caught' && (
        <div className="relative z-20 flex flex-col items-center pb-[max(2rem,env(safe-area-inset-bottom))]">
          {/* Guidance Status Banner */}
          <div className="mb-2 flex flex-col items-center gap-1">
            {isTargetLocked ? (
              <div className="rounded-full border border-[#f5c542]/60 bg-[#f5c542]/20 px-3.5 py-1 text-xs font-bold text-[#f5c542] backdrop-blur-md">
                ✨ Target in Sight! Throw ARMY Bomb!
              </div>
            ) : !isTargetInFrame ? (
              <div className="rounded-full border border-white/15 bg-black/65 px-3.5 py-1 text-xs font-semibold text-purple-100 backdrop-blur-md">
                Turn {turnDirection} {absDeltaDeg}° to spot {member.stageName}
              </div>
            ) : (
              <div className="rounded-full border border-purple-400/40 bg-black/65 px-3.5 py-1 text-xs font-semibold text-purple-100 backdrop-blur-md">
                Center {member.stageName} in the target ring
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[10px] font-medium text-purple-200/75">
              {isTargetInFrame ? (
                <>
                  <ChevronUp className="h-3 w-3 text-[#f5c542]" />
                  <span>Swipe up or tap BTS Ball</span>
                </>
              ) : (
                <>
                  <MoveHorizontal className="h-3 w-3 text-[#f5c542]" />
                  <span>Aim camera at character • Drag view ↔️</span>
                </>
              )}
            </div>
          </div>

          <div className="relative flex w-full max-w-xs items-center justify-center">
            <button
              type="button"
              onClick={triggerThrow}
              onPointerDown={handleBallPointerDown}
              onPointerUp={handleBallPointerUp}
              onTouchStart={handleBallTouchStart}
              onTouchEnd={handleBallTouchEnd}
              disabled={phase === 'throwing'}
              aria-label="Throw ARMY Bomb BTS Ball"
              className={`relative flex h-[76px] w-[76px] touch-none items-center justify-center rounded-full border-2 text-white transition-all duration-550 ease-out select-none active:scale-95 ${
                phase === 'throwing'
                  ? '-translate-y-[300px] scale-[0.5] opacity-0'
                  : phase === 'missed'
                    ? 'translate-x-10 -translate-y-24 scale-75 opacity-30'
                    : isTargetInFrame
                      ? 'border-[#f5c542] bg-gradient-to-b from-[#9b51e0] via-[#6d28d9] to-[#2e1065] shadow-[0_0_28px_rgba(155,81,224,0.85)]'
                      : 'border-white/25 bg-[#1a0d2e]/70 opacity-55'
              }`}
            >
              <span
                className={`pointer-events-none absolute -inset-2 rounded-full border ${
                  isTargetInFrame ? 'border-[#f5c542]/50' : 'border-white/10'
                }`}
              />
              <div className="flex flex-col items-center">
                <span className="text-2xl leading-none">💜</span>
                <span className="mt-0.5 text-[9px] font-extrabold tracking-wider text-[#f5c542] uppercase">
                  BTS Ball
                </span>
              </div>
            </button>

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
              className={`mx-auto my-4 aspect-[3/4] w-28 overflow-hidden rounded-2xl border-2 ${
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
