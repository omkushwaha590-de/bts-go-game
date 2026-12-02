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
import {
  isMuted,
  playBallTick,
  playBallWhoosh,
  playClip,
  playLevelUpFanfare,
  stopAudio,
} from '../utils/audioPlayer';
import { playShutterSound, unlockAudioContext } from '../utils/proximityFeedback';
import { MemberAvatar } from './MemberAvatar';

interface CameraCatchModalProps {
  member: BtsMember;
  photoPool?: string[];
  audioOverride?: string;
  targetBearing?: number;
  isGoldenFoil?: boolean;
  hasNextTarget?: boolean;
  onNextTarget?: () => void;
  onCatchComplete: (memberId: MemberId, bonusXp?: number) => BtsTeam[];
  onClose: () => void;
}

type CatchPhase =
  | 'aiming'
  | 'throwing'
  | 'absorbing'
  | 'shaking'
  | 'missed'
  | 'caught';
type FacingMode = 'environment' | 'user';
type StickerId = 'seven' | 'borahae' | 'whalien' | 'bomb';
type StampCorner = 'br' | 'bl' | 'tr' | 'tl';

const BTS_STICKERS: Array<{ id: StickerId; label: string; badge: string }> = [
  { id: 'seven', label: '7', badge: 'Friendship 7' },
  { id: 'borahae', label: '보라해 💜', badge: 'Borahae' },
  { id: 'whalien', label: '🐋', badge: 'Whalien 52' },
  { id: 'bomb', label: '💣✨', badge: 'ARMY Bomb' },
];

const CORNER_ORDER: StampCorner[] = ['br', 'bl', 'tr', 'tl'];
const CORNER_LABELS: Record<StampCorner, string> = {
  br: 'Bottom-Right',
  bl: 'Bottom-Left',
  tr: 'Top-Right',
  tl: 'Top-Left',
};

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface WebkitDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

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
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function CameraCatchModal({
  member,
  photoPool,
  audioOverride,
  targetBearing: propTargetBearing,
  isGoldenFoil = false,
  hasNextTarget = false,
  onNextTarget,
  onCatchComplete,
  onClose,
}: CameraCatchModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const targetBearing = useMemo(
    () => propTargetBearing ?? Math.floor(Math.random() * 360),
    [propTargetBearing]
  );

  const selectedPhotoPath = useMemo(() => {
    const pool = (
      photoPool && photoPool.length > 0 ? photoPool : [member.photoPath]
    ).filter(Boolean);
    if (pool.length === 0) return '';
    return pool[Math.floor(Math.random() * pool.length)];
  }, [photoPool, member.photoPath]);

  const activeAudioPath = audioOverride || member.audioPath;

  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [pitchBeta, setPitchBeta] = useState<number>(60);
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
  const [shakeCount, setShakeCount] = useState<number>(0);
  const [missToast, setMissToast] = useState<string | null>(null);
  const [showFlash, setShowFlash] = useState(false);
  const [isScreenShaking, setIsScreenShaking] = useState(false);
  const [timingScale, setTimingScale] = useState<number>(1);
  const [throwPopup, setThrowPopup] = useState<{
    label: string;
    color: string;
  } | null>(null);
  const [unlockedTeams, setUnlockedTeams] = useState<BtsTeam[]>([]);
  const [baseSnapshot, setBaseSnapshot] = useState<{
    dataUrl: string;
    vw: number;
    vh: number;
    scale: number;
  } | null>(null);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);
  const [selectedStickers, setSelectedStickers] = useState<StickerId[]>(['borahae']);
  const [stampCorner, setStampCorner] = useState<StampCorner>('br');
  const [vipTicketMode, setVipTicketMode] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [rewardCardFlipped, setRewardCardFlipped] = useState(false);

  const timingScaleRef = useRef<number>(1);
  timingScaleRef.current = timingScale;

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    clearAllTimers();
    setPhase('aiming');
    setShakeCount(0);
    setMissToast(null);
    setThrowPopup(null);
    setRewardCardFlipped(false);
    setUnlockedTeams([]);
    setManualPanOffsetDeg(0);
  }, [member.id, propTargetBearing]);

  // Shrinking Pokémon GO-style timing ring animation (1.8s cycle)
  useEffect(() => {
    if (phase !== 'aiming') return;
    let frameId = 0;
    const cycleMs = 1800;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - start) % cycleMs;
      const progress = elapsed / cycleMs;
      const nextScale = 1 - progress * 0.78; // 1.0 -> 0.22
      setTimingScale(nextScale);
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [phase]);

  const effectiveHeading = useMemo(() => {
    const base = compassHeading ?? 0;
    return normalizeDegrees(base + manualPanOffsetDeg);
  }, [compassHeading, manualPanOffsetDeg]);

  const deltaAngle = useMemo(
    () => computeDeltaAngle(targetBearing, effectiveHeading),
    [targetBearing, effectiveHeading]
  );

  const deltaAngleRef = useRef<number>(deltaAngle);
  deltaAngleRef.current = deltaAngle;

  const isTargetInFrame = Math.abs(deltaAngle) <= 28;
  const isTargetLocked = Math.abs(deltaAngle) <= 25;
  const offsetXPercent = (deltaAngle / 35) * 50;
  const pitchOffsetPx = Math.max(-28, Math.min(28, (60 - pitchBeta) * 0.8));

  const timingRingColor =
    timingScale < 0.38
      ? '#c084fc' // Tight -> Purple (EXCELLENT)
      : timingScale < 0.65
        ? '#f5c542' // Medium -> Gold (GREAT)
        : '#34d399'; // Wide -> Green (NICE)

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async (mode: FacingMode, isCancelled: () => boolean) => {
    stopCameraTracks();
    setCameraReady(false);
    setCameraFallback(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      if (!isCancelled()) setCameraFallback(true);
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      } catch {
        stream = null;
      }
    }

    if (!stream) {
      if (!isCancelled()) setCameraFallback(true);
      return;
    }

    if (isCancelled()) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      try {
        await videoRef.current.play();
      } catch {
        // Ignore muted inline autoplay promise rejection
      }
    }
    setCameraReady(true);
  };

  useEffect(() => {
    let cancelled = false;
    void startCamera(facingMode, () => cancelled);

    return () => {
      cancelled = true;
      clearAllTimers();
      stopCameraTracks();
    };
  }, [facingMode]);

  useEffect(() => {
    if (compassNeedsPermission && !compassPermissionGranted) {
      return;
    }

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (typeof event.beta === 'number' && Number.isFinite(event.beta)) {
        setPitchBeta(event.beta);
      }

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
      // Manual drag pan remains available
    }
  };

  const isBusy =
    phase === 'throwing' || phase === 'absorbing' || phase === 'shaking';

  const handleClose = () => {
    if (isBusy) return;
    stopAudio();
    stopCameraTracks();
    onClose();
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'aiming') return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartXRef.current = e.clientX;
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null || phase !== 'aiming') return;
    const dx = e.clientX - dragStartXRef.current;
    dragStartXRef.current = e.clientX;
    setManualPanOffsetDeg((prev) => prev - dx * 0.35);
  };

  const handleViewportPointerUp = () => {
    dragStartXRef.current = null;
  };

  const triggerThrow = () => {
    if (phase !== 'aiming') return;
    unlockAudioContext();
    playBallWhoosh();
    setMissToast(null);
    setPhase('throwing');

    const capturedTiming = timingScaleRef.current;

    const impactTimer = window.setTimeout(() => {
      const liveDelta = Math.abs(deltaAngleRef.current);
      const isHit = liveDelta <= 22;

      if (!isHit) {
        setPhase('missed');
        setMissToast('Missed! Center the character in the reticle first!');
        try {
          navigator.vibrate?.(60);
        } catch {
          // Ignore
        }
        timersRef.current.push(
          window.setTimeout(() => setPhase('aiming'), 450),
          window.setTimeout(() => setMissToast(null), 2200)
        );
        return;
      }

      // Evaluate Timing Ring Bonus
      let bonusXp = 0;
      let popup = { label: 'NICE! +100 XP', color: '#34d399' };
      if (capturedTiming < 0.38) {
        bonusXp = 50;
        popup = { label: 'EXCELLENT! +150 XP', color: '#f5c542' };
      } else if (capturedTiming < 0.65) {
        bonusXp = 25;
        popup = { label: 'GREAT! +125 XP', color: '#c084fc' };
      }
      setThrowPopup(popup);

      // Impact screen shake + purple flash
      setIsScreenShaking(true);
      timersRef.current.push(
        window.setTimeout(() => setIsScreenShaking(false), 360)
      );

      setPhase('absorbing');
      setShowFlash(true);
      timersRef.current.push(window.setTimeout(() => setShowFlash(false), 380));

      // 3 Suspenseful Wiggles on the Ground Portal
      const startShaking = window.setTimeout(() => {
        setPhase('shaking');
        setShakeCount(1);
        playBallTick();
        try {
          navigator.vibrate?.(70);
        } catch {
          // Ignore
        }

        timersRef.current.push(
          window.setTimeout(() => {
            setShakeCount(2);
            playBallTick();
            try {
              navigator.vibrate?.(70);
            } catch {
              // Ignore
            }
          }, 550),
          window.setTimeout(() => {
            setShakeCount(3);
            playBallTick();
            try {
              navigator.vibrate?.(80);
            } catch {
              // Ignore
            }
          }, 1100),
          window.setTimeout(() => {
            try {
              navigator.vibrate?.([120, 60, 220]);
            } catch {
              // Ignore
            }
            playLevelUpFanfare();
            void playClip(activeAudioPath);
            const newlyUnlocked = onCatchComplete(member.id, bonusXp);
            setUnlockedTeams(newlyUnlocked);
            setPhase('caught');

            const isOt7 = newlyUnlocked.some((t) => t.id === 'ot7');
            const colors = ['#9b51e0', '#f5c542', '#c084fc', '#ffffff'];
            confetti({
              particleCount: isOt7 ? 150 : 95,
              spread: isOt7 ? 105 : 75,
              origin: { y: 0.52 },
              colors,
            });
          }, 1680)
        );
      }, 320);

      timersRef.current.push(startShaking);
    }, 550);

    timersRef.current.push(impactTimer);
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

      const cardW = 160;
      const cardH = 215;
      const cardX = (vw - cardW) / 2 + (deltaAngle / 35) * (vw * 0.5);
      const cardY = vh * 0.24;

      ctx.save();
      ctx.strokeStyle = isGoldenFoil ? '#f5c542' : '#9b51e0';
      ctx.lineWidth = 3;
      ctx.fillStyle = 'rgba(155, 81, 224, 0.25)';
      ctx.beginPath();
      ctx.ellipse(
        cardX + cardW / 2,
        cardY + cardH + 22,
        84,
        22,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const portrait = await loadImage(selectedPhotoPath);
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.clip();

      if (portrait) {
        const imgRatio = portrait.width / portrait.height;
        const boxRatio = cardW / cardH;
        let dw = cardW;
        let dh = cardH;
        let dx = cardX;
        const dy = cardY;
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

      setBaseSnapshot({
        dataUrl: canvas.toDataURL('image/png'),
        vw,
        vh,
        scale,
      });
    } finally {
      setIsCapturing(false);
    }
  };

  // Live re-composite of stickers, stamp corner, and perforated VIP Soundcheck ticket frame
  useEffect(() => {
    if (!baseSnapshot) {
      setSnapshotDataUrl(null);
      return;
    }

    let active = true;
    const { dataUrl, vw, vh, scale } = baseSnapshot;

    void loadImage(dataUrl).then((baseImg) => {
      if (!active || !baseImg) return;

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);
      ctx.drawImage(baseImg, 0, 0, vw, vh);

      // 1. Perforated VIP SOUNDCHECK Concert Ticket Frame
      if (vipTicketMode) {
        const pad = 12;
        const tw = vw - pad * 2;
        const th = vh - pad * 2;

        ctx.save();
        ctx.strokeStyle = '#f5c542';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        drawRoundedRect(ctx, pad, pad, tw, th, 20);
        ctx.stroke();
        ctx.restore();

        // Top ticket header banner
        ctx.save();
        drawRoundedRect(ctx, pad + 10, pad + 10, tw - 20, 42, 12);
        ctx.fillStyle = 'rgba(22, 11, 38, 0.9)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#f5c542';
        ctx.stroke();

        ctx.fillStyle = '#f5c542';
        ctx.font = '800 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `🎟️ VIP SOUNDCHECK • ${member.stageName.toUpperCase()}`,
          vw / 2,
          pad + 31
        );
        ctx.restore();

        // Semicircular ticket notches on left & right edges
        ctx.save();
        ctx.fillStyle = '#0d0618';
        for (const ny of [vh * 0.28, vh * 0.72]) {
          ctx.beginPath();
          ctx.arc(pad, ny, 12, -Math.PI / 2, Math.PI / 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(vw - pad, ny, 12, Math.PI / 2, (Math.PI * 3) / 2);
          ctx.fill();
        }
        ctx.restore();

        // Perforated ticket stub divider + serial at bottom
        const stubY = vh - pad - 54;
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 197, 66, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(pad + 14, stubY);
        ctx.lineTo(vw - pad - 14, stubY);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.fillStyle = 'rgba(13, 6, 24, 0.85)';
        drawRoundedRect(ctx, pad + 16, stubY + 8, tw - 32, 34, 10);
        ctx.fill();
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '700 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `ARMY-VIP • ${formatSouvenirDate()} • ||| || ||| ||||`,
          vw / 2,
          stubY + 25
        );
        ctx.restore();
      }

      // 2. BTS Stickers
      const stickerPositions: Record<StickerId, { x: number; y: number }> = {
        seven: { x: 26, y: vipTicketMode ? 84 : 34 },
        borahae: { x: vw - 110, y: vipTicketMode ? 84 : 34 },
        whalien: { x: 26, y: vh - (vipTicketMode ? 120 : 96) },
        bomb: { x: vw - 86, y: vh * 0.56 },
      };

      selectedStickers.forEach((id) => {
        const sticker = BTS_STICKERS.find((s) => s.id === id);
        if (!sticker) return;
        const pos = stickerPositions[id];

        ctx.save();
        if (id === 'seven') {
          drawRoundedRect(ctx, pos.x, pos.y, 44, 44, 12);
          ctx.fillStyle = 'rgba(155, 81, 224, 0.9)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#f5c542';
          ctx.stroke();
          ctx.fillStyle = '#f5c542';
          ctx.font = '900 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('7', pos.x + 22, pos.y + 23);
        } else if (id === 'borahae') {
          drawRoundedRect(ctx, pos.x, pos.y, 90, 34, 17);
          ctx.fillStyle = 'rgba(22, 11, 38, 0.88)';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#c084fc';
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('보라해 💜', pos.x + 45, pos.y + 17);
        } else {
          ctx.font = '32px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(sticker.label, pos.x, pos.y);
        }
        ctx.restore();
      });

      // 3. Souvenir Stamp at Selected Corner
      const stampText = `ARMY RADAR • ${member.stageName.toUpperCase()} • ${formatSouvenirDate()} 💜`;
      ctx.save();
      ctx.font = '700 10px sans-serif';
      const measured = ctx.measureText(stampText).width;
      const stampW = Math.min(vw - 32, measured + 24);
      const stampH = 32;
      const marginX = vipTicketMode ? 22 : 16;
      const marginTop = vipTicketMode ? 68 : 20;
      const marginBottom = vipTicketMode ? 72 : 20;

      const stampX =
        stampCorner === 'br' || stampCorner === 'tr'
          ? vw - stampW - marginX
          : marginX;
      const stampY =
        stampCorner === 'br' || stampCorner === 'bl'
          ? vh - stampH - marginBottom
          : marginTop;

      drawRoundedRect(ctx, stampX, stampY, stampW, stampH, 12);
      ctx.fillStyle = 'rgba(13, 6, 24, 0.86)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(155, 81, 224, 0.8)';
      ctx.stroke();

      ctx.fillStyle = '#f5c542';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stampText, stampX + stampW / 2, stampY + stampH / 2);
      ctx.restore();

      if (active) {
        setSnapshotDataUrl(canvas.toDataURL('image/png'));
      }
    });

    return () => {
      active = false;
    };
  }, [baseSnapshot, selectedStickers, stampCorner, vipTicketMode, member.stageName]);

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
      // Fallback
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
  const markerLeftPercent = Math.max(6, Math.min(94, 50 + (deltaAngle / 180) * 44));

  return (
    <div
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      className={`fixed inset-0 z-[600] flex touch-pan-y flex-col justify-between overflow-hidden bg-[#0d0618] select-none ${
        isScreenShaking ? 'animate-screen-shake' : ''
      }`}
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

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75" />

      {showFlash && (
        <div className="animate-capture-flash pointer-events-none absolute inset-0 z-40 bg-white" />
      )}

      {/* Top AR HUD Bar + 360° Compass Strip */}
      <div className="relative z-20 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-purple-400/50 bg-black/65 px-3 py-1.5 backdrop-blur-md">
              {cameraFallback ? (
                <VideoOff className="h-3.5 w-3.5 text-[#f5c542]" />
              ) : (
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              )}
              <span className="font-game text-[11px] font-bold tracking-wide text-white">
                {cameraFallback
                  ? 'COSMIC AR'
                  : facingMode === 'user'
                    ? 'SELFIE AR'
                    : 'LIVE AR'}
              </span>
            </div>

            {compassNeedsPermission && (
              <button
                type="button"
                onClick={handleRequestCompass}
                className="btn-game-gold inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold"
              >
                <Compass className="h-3.5 w-3.5" />
                Compass
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {cameraFallback && (
              <button
                type="button"
                onClick={() => void startCamera(facingMode, () => false)}
                className="btn-game-gold inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold"
              >
                <RefreshCw className="h-3 w-3" />
                Retry Camera
              </button>
            )}

            {!cameraFallback && (
              <button
                type="button"
                onClick={handleFlipCamera}
                disabled={isBusy}
                className="btn-game-dark inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#f5c542]" />
                Flip
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              disabled={isBusy}
              aria-label="Close AR encounter"
              className="btn-game-dark flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 360° Compass Strip */}
        {phase !== 'caught' && (
          <div className="mx-auto mt-2.5 max-w-xs">
            <div className="relative flex items-center justify-between rounded-full border-2 border-purple-400/40 bg-black/70 px-3 py-1 text-[9px] font-extrabold tracking-widest text-purple-200/80 backdrop-blur-md">
              {COMPASS_LABELS.map((lbl) => (
                <span key={lbl}>{lbl}</span>
              ))}
              <span
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-white bg-[#9b51e0] shadow-[0_0_10px_#f5c542] transition-all duration-100"
                style={{ left: `${markerLeftPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Pokémon GO-Style Shrinking Timing Ring Reticle */}
      {phase !== 'caught' && phase !== 'shaking' && (
        <div
          className="pointer-events-none absolute left-1/2 top-[44%] z-10 -translate-x-1/2 -translate-y-1/2"
          aria-hidden="true"
        >
          <div
            className={`relative flex h-48 w-48 items-center justify-center rounded-full border-2 transition-opacity duration-200 ${
              isTargetInFrame
                ? 'border-white/85 shadow-[0_0_24px_rgba(255,255,255,0.25)]'
                : 'border-white/25 opacity-40'
            }`}
          >
            {isTargetInFrame && (
              <div
                className="absolute inset-0 rounded-full border-4"
                style={{
                  borderColor: timingRingColor,
                  transform: `scale(${timingScale})`,
                  boxShadow: `0 0 18px ${timingRingColor}`,
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Floating XP / Timing Popup */}
      {throwPopup && (
        <div className="animate-xp-popup pointer-events-none absolute top-[32%] left-1/2 z-30 -translate-x-1/2">
          <span
            className="font-game rounded-full border-2 border-white/60 bg-black/80 px-4 py-1.5 text-base font-bold tracking-wide shadow-2xl"
            style={{ color: throwPopup.color }}
          >
            {throwPopup.label}
          </span>
        </div>
      )}

      {/* World-Space Grounded 3D AR Portal + Moving Character */}
      {phase !== 'caught' && (
        <div
          className="pointer-events-none absolute left-1/2 z-10 transition-transform duration-75 ease-out"
          style={{
            top: `calc(44% + ${pitchOffsetPx}px)`,
            transform: `translate(calc(-50% + ${offsetXPercent}vw), -50%)`,
          }}
        >
          <div className="relative flex flex-col items-center">
            <div
              className={`transition-all duration-300 ${
                phase === 'absorbing' || phase === 'shaking'
                  ? 'scale-0 opacity-0'
                  : 'animate-figure8 scale-100 opacity-100'
              }`}
            >
              <div
                className={`relative h-[205px] w-[154px] overflow-hidden rounded-2xl border-2 bg-[#1a0d2e] shadow-[0_14px_38px_rgba(155,81,224,0.65)] ${
                  isGoldenFoil || isTargetLocked
                    ? 'border-[#f5c542]'
                    : 'border-purple-400'
                }`}
              >
                <MemberAvatar
                  member={member}
                  srcOverride={selectedPhotoPath}
                  size="card"
                  className="h-full w-full"
                />
              </div>

              <div className="mx-auto mt-2 w-max rounded-full border-2 border-purple-400/50 bg-[#0d0618]/90 px-3.5 py-1 text-center shadow-lg backdrop-blur-md">
                <p id="ar-encounter-title" className="font-game text-xs font-bold text-white">
                  {member.stageName}
                </p>
                <p className="text-[9px] font-extrabold tracking-wider text-[#f5c542] uppercase">
                  {isGoldenFoil ? 'Golden Foil • Daily' : member.title}
                </p>
              </div>
            </div>

            {phase === 'shaking' && (
              <div className="absolute bottom-6 z-20 flex flex-col items-center">
                <div
                  key={shakeCount}
                  className="animate-ball-wiggle flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#f5c542] bg-gradient-to-b from-[#9b51e0] to-[#2e1065] text-2xl shadow-[0_0_28px_rgba(245,197,66,0.8)]"
                >
                  💜
                </div>
                <span className="font-game mt-2 rounded-full border border-[#f5c542]/50 bg-black/75 px-3 py-0.5 text-xs font-bold text-[#f5c542]">
                  Wiggle {shakeCount}/3...
                </span>
              </div>
            )}

            <div
              className="pointer-events-none -mt-3 h-24 w-44"
              style={{ transform: 'perspective(600px) rotateX(68deg)' }}
            >
              <div
                className={`h-full w-full rounded-full border-4 shadow-[0_0_32px_rgba(155,81,224,0.85)] ${
                  isGoldenFoil || isTargetLocked
                    ? 'border-[#f5c542] bg-[#f5c542]/20'
                    : 'border-[#9b51e0] bg-[#9b51e0]/20'
                }`}
              >
                <div className="h-full w-full animate-ping rounded-full border border-[#f5c542]/50 opacity-35" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Off-Screen Left / Right Directional HUD Arrows */}
      {phase !== 'caught' && phase !== 'shaking' && Math.abs(deltaAngle) > 25 && (
        <>
          {deltaAngle < -25 ? (
            <div className="pointer-events-none absolute top-[44%] left-3 z-20 flex -translate-y-1/2 animate-pulse items-center gap-1 rounded-full border-2 border-[#f5c542] bg-black/80 px-3 py-1.5 text-xs font-extrabold text-[#f5c542] shadow-lg backdrop-blur-md">
              <ChevronLeft className="h-4 w-4" />
              <span>{absDeltaDeg}°</span>
            </div>
          ) : (
            <div className="pointer-events-none absolute top-[44%] right-3 z-20 flex -translate-y-1/2 animate-pulse items-center gap-1 rounded-full border-2 border-[#f5c542] bg-black/80 px-3 py-1.5 text-xs font-extrabold text-[#f5c542] shadow-lg backdrop-blur-md">
              <span>{absDeltaDeg}°</span>
              <ChevronRight className="h-4 w-4" />
            </div>
          )}
        </>
      )}

      {/* Miss Toast */}
      {missToast && (
        <div className="pointer-events-none absolute top-28 left-1/2 z-30 -translate-x-1/2 rounded-full border-2 border-rose-400 bg-rose-950/90 px-4 py-1.5 text-xs font-extrabold text-rose-200 shadow-lg backdrop-blur-md">
          {missToast}
        </div>
      )}

      {/* Bottom Controls: Guidance Prompt, BTS Ball & Snapshot Shutter */}
      {phase !== 'caught' && phase !== 'shaking' && (
        <div className="relative z-20 flex flex-col items-center pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="mb-2 flex flex-col items-center gap-1">
            {isTargetLocked ? (
              <div className="font-game rounded-full border-2 border-[#f5c542] bg-[#f5c542]/20 px-4 py-1 text-xs font-bold text-[#f5c542] backdrop-blur-md">
                ✨ Time Your Throw!
              </div>
            ) : !isTargetInFrame ? (
              <div className="rounded-full border border-white/20 bg-black/70 px-3.5 py-1 text-xs font-bold text-purple-100 backdrop-blur-md">
                {deltaAngle < 0
                  ? `◀ Turn Left ${absDeltaDeg}°`
                  : `Turn Right ${absDeltaDeg}° ▶`}
              </div>
            ) : (
              <div className="rounded-full border border-purple-400/50 bg-black/70 px-3.5 py-1 text-xs font-bold text-purple-100 backdrop-blur-md">
                Center {member.stageName} in the ring
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[10px] font-bold text-purple-200/80">
              {isTargetInFrame ? (
                <>
                  <ChevronUp className="h-3 w-3 text-[#f5c542]" />
                  <span>Swipe up or tap BTS Ball</span>
                </>
              ) : (
                <>
                  <MoveHorizontal className="h-3 w-3 text-[#f5c542]" />
                  <span>Turn {turnDirection} or drag view</span>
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
              disabled={isBusy}
              aria-label="Throw ARMY Bomb BTS Ball"
              className={`relative flex h-[78px] w-[78px] touch-none items-center justify-center rounded-full border-2 text-white transition-all duration-550 ease-out select-none active:scale-95 ${
                isBusy
                  ? '-translate-y-[300px] scale-[0.5] opacity-0'
                  : phase === 'missed'
                    ? 'translate-x-10 -translate-y-24 scale-75 opacity-30'
                    : isTargetInFrame
                      ? 'border-[#f5c542] bg-gradient-to-b from-[#b86bff] via-[#7c3aed] to-[#2e1065] shadow-[0_0_30px_rgba(155,81,224,0.9)]'
                      : 'border-white/25 bg-[#1a0d2e]/75 opacity-60'
              }`}
            >
              <span
                className={`pointer-events-none absolute -inset-2 rounded-full border-2 ${
                  isTargetInFrame ? 'border-[#f5c542]/60' : 'border-white/10'
                }`}
              />
              <div className="flex flex-col items-center">
                <span className="text-2xl leading-none">💜</span>
                <span className="font-game mt-0.5 text-[9px] font-bold tracking-wider text-[#f5c542] uppercase">
                  BTS Ball
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={handleTakeSnapshot}
              disabled={isCapturing || isBusy}
              aria-label="Take AR photo"
              className="btn-game-dark absolute right-4 flex h-12 w-12 items-center justify-center rounded-full text-white disabled:opacity-40"
            >
              <Camera className="h-5 w-5 text-[#f5c542]" />
            </button>
          </div>
        </div>
      )}

      {/* Post-Catch Celebration Overlay with Flipping High-Res Photocard */}
      {phase === 'caught' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="hud-panel w-full max-w-sm p-6 text-center">
            <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#9b51e0]/30 text-[#f5c542]">
              <Sparkles className="h-6 w-6" />
            </div>

            <p className="font-game text-xs font-bold tracking-widest text-[#f5c542] uppercase">
              Gotcha!
            </p>
            <h3 className="font-game mt-0.5 text-2xl font-bold text-white">
              {member.stageName} Caught!
            </h3>
            <p className="mt-0.5 text-xs font-semibold text-purple-200/85">
              {isGoldenFoil
                ? 'Golden Foil Variant • Tap card to flip'
                : 'Photocard unlocked • Tap card to flip'}
            </p>

            <button
              type="button"
              onClick={() => setRewardCardFlipped((prev) => !prev)}
              className="animate-card-reveal perspective-1000 mx-auto my-4 block aspect-[3/4] w-32 text-left focus:outline-none"
              aria-label="Flip caught photocard"
            >
              <div
                className={`transform-style-3d relative h-full w-full transition-transform duration-500 ${
                  rewardCardFlipped ? 'rotate-y-180' : ''
                }`}
              >
                <div className="backface-hidden holo-border absolute inset-0 rounded-2xl p-[2px] shadow-xl">
                  <div className="relative h-full w-full overflow-hidden rounded-[14px] bg-[#1a0d2e]">
                    <MemberAvatar
                      member={member}
                      srcOverride={selectedPhotoPath}
                      size="lg"
                      className="h-full w-full"
                    />
                  </div>
                </div>

                <div className="backface-hidden rotate-y-180 holo-border absolute inset-0 rounded-2xl p-[2px] shadow-xl">
                  <div className="flex h-full w-full flex-col justify-between rounded-[14px] bg-gradient-to-b from-[#23113d] to-[#110620] p-3 text-center">
                    <span className="font-game text-[11px] font-bold text-[#f5c542]">
                      {member.stageName}
                    </span>
                    <p className="text-[10px] leading-snug italic text-purple-100">
                      “{member.quote}”
                    </p>
                    <span className="text-[10px] text-purple-300">💜 ARMY</span>
                  </div>
                </div>
              </div>
            </button>

            {unlockedTeams.length > 0 && (
              <div className="mb-4 space-y-2">
                {unlockedTeams.map((team) => (
                  <div
                    key={team.id}
                    className="rounded-2xl border-2 border-[#f5c542]/55 bg-[#f5c542]/15 p-3 text-left"
                  >
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#f5c542]">
                      <Award className="h-4 w-4 shrink-0" />
                      <span>Unlocked: {team.name}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-purple-100">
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
                className="btn-game-dark inline-flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-3 text-xs font-bold text-white"
              >
                <Camera className="h-4 w-4 text-[#f5c542]" />
                Photo
              </button>
              {hasNextTarget && onNextTarget ? (
                <button
                  type="button"
                  onClick={() => {
                    stopAudio();
                    onNextTarget();
                  }}
                  className="btn-game-gold font-game flex-1 rounded-2xl py-3 text-sm font-bold"
                >
                  Hunt Next Target →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClose}
                  className="btn-game-purple font-game flex-1 rounded-2xl py-3 text-sm font-bold text-white"
                >
                  Collect & Continue
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AR Souvenir Photo & VIP Ticket Customizer Sheet */}
      {snapshotDataUrl && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 p-4 backdrop-blur-md sm:items-center">
          <div className="hud-panel max-h-[92dvh] w-full max-w-sm overflow-y-auto p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="font-game text-sm font-bold text-white">
                AR Souvenir & VIP Ticket
              </h4>
              <button
                type="button"
                onClick={() => {
                  setBaseSnapshot(null);
                  setSnapshotDataUrl(null);
                }}
                className="rounded-full bg-white/10 p-1.5 text-purple-200 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border-2 border-white/15 bg-black">
              <img
                src={snapshotDataUrl}
                alt={`AR Souvenir with ${member.stageName}`}
                className="max-h-[45dvh] w-full object-contain"
              />
            </div>

            {/* BTS Stickers + Stamp Corner + VIP Soundcheck Ticket Frame Controls */}
            <div className="mt-3 space-y-2.5">
              <div>
                <p className="mb-1.5 text-[10px] font-extrabold tracking-wider text-[#f5c542] uppercase">
                  BTS Stickers
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {BTS_STICKERS.map((s) => {
                    const active = selectedStickers.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setSelectedStickers((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((item) => item !== s.id)
                              : [...prev, s.id]
                          )
                        }
                        className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? 'btn-game-purple text-white'
                            : 'btn-game-dark text-purple-200/80'
                        }`}
                      >
                        {s.label} {s.badge}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx =
                      (CORNER_ORDER.indexOf(stampCorner) + 1) % CORNER_ORDER.length;
                    setStampCorner(CORNER_ORDER[nextIdx]);
                  }}
                  className="btn-game-dark flex-1 rounded-xl px-2.5 py-2 text-[11px] font-bold text-purple-100"
                >
                  Stamp: {CORNER_LABELS[stampCorner]}
                </button>
                <button
                  type="button"
                  onClick={() => setVipTicketMode((prev) => !prev)}
                  className={`flex-1 rounded-xl px-2.5 py-2 text-[11px] font-extrabold ${
                    vipTicketMode
                      ? 'btn-game-gold'
                      : 'btn-game-dark text-purple-100'
                  }`}
                >
                  🎟️ VIP Ticket: {vipTicketMode ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="mt-3.5 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setBaseSnapshot(null);
                  setSnapshotDataUrl(null);
                }}
                className="btn-game-dark flex-1 rounded-xl py-2.5 text-xs font-bold text-purple-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveSnapshotToPhone}
                className="btn-game-gold inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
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
