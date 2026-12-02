import { useEffect, useState } from 'react';
import { Award, Lock, MessageCircle, Pencil, RotateCcw, Sparkles, Trash2, Trophy } from 'lucide-react';
import type { BtsMember, BtsTeam, CaughtMap, MemberId } from '../data/btsData';
import { playTapPop } from '../utils/audioPlayer';
import {
  getMemberPhotoCount,
  resolveMemberPhotoPool,
  type CharacterMediaMap,
} from '../utils/customStorage';
import { MemberAvatar } from './MemberAvatar';

interface PhotocardBinderProps {
  members: BtsMember[];
  teams: BtsTeam[];
  caughtMap: CaughtMap;
  mediaOverrides: CharacterMediaMap;
  friendshipNote: string;
  onUpdateFriendshipNote: (note: string) => void;
  onEditCharacterMedia: (member: BtsMember) => void;
  onOpenChat: (memberId: MemberId) => void;
  onDeleteCustomCharacter: (memberId: MemberId) => void;
  onResetProgress: () => void;
}

interface TiltState {
  rx: number;
  ry: number;
  gx: number;
  gy: number;
  active: boolean;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function PhotocardBinder({
  members,
  teams,
  caughtMap,
  mediaOverrides,
  friendshipNote,
  onUpdateFriendshipNote,
  onEditCharacterMedia,
  onOpenChat,
  onDeleteCustomCharacter,
  onResetProgress,
}: PhotocardBinderProps) {
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [tiltById, setTiltById] = useState<Record<string, TiltState>>({});
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [randomPhotoByMember, setRandomPhotoByMember] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let active = true;
    void Promise.all(
      members.map(async (member) => {
        const pool = await resolveMemberPhotoPool(member, mediaOverrides);
        const chosen =
          pool.length > 0
            ? pool[Math.floor(Math.random() * pool.length)]
            : member.photoPath;
        return [member.id, chosen] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setRandomPhotoByMember(Object.fromEntries(entries));
    });

    return () => {
      active = false;
    };
  }, [members, mediaOverrides]);

  const toggleFlip = (id: MemberId) => {
    playTapPop();
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCardPointerMove = (
    id: MemberId,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    const ry = (xPct - 0.5) * 20;
    const rx = (0.5 - yPct) * 20;

    setTiltById((prev) => ({
      ...prev,
      [id]: {
        rx,
        ry,
        gx: Math.round(xPct * 100),
        gy: Math.round(yPct * 100),
        active: true,
      },
    }));
  };

  const handleCardPointerLeave = (id: MemberId) => {
    setTiltById((prev) => ({
      ...prev,
      [id]: { rx: 0, ry: 0, gx: 50, gy: 50, active: false },
    }));
  };

  const formatCatchDate = (isoString: string): string => {
    try {
      return new Date(isoString).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Caught';
    }
  };

  const isNewlyCaught = (isoString: string): boolean => {
    const ts = Date.parse(isoString);
    return Number.isFinite(ts) && Date.now() - ts < ONE_DAY_MS;
  };

  return (
    <div className="space-y-6 pb-28">
      {/* 3 Team Badges */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-game flex items-center gap-2 text-sm font-bold tracking-wide text-purple-100 uppercase">
            <Trophy className="h-4 w-4 text-[#f5c542]" />
            Unit & Group Trophies
          </h2>
          <span className="text-xs font-bold text-purple-300/80">Auto-unlocks</span>
        </div>

        <div className="space-y-3">
          {teams.map((team) => {
            const caughtInTeam = team.requiredIds.filter((id) =>
              Boolean(caughtMap[id])
            ).length;
            const isUnlocked = caughtInTeam === team.requiredIds.length;

            return (
              <div
                key={team.id}
                className={`rounded-3xl p-[2px] transition-all ${
                  isUnlocked
                    ? 'holo-border shadow-[0_0_24px_rgba(155,81,224,0.4)]'
                    : 'bg-purple-500/20 opacity-65'
                }`}
              >
                <div className="rounded-[22px] bg-[#1a0d2e] p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          isUnlocked
                            ? 'border-[#f5c542]/60 bg-gradient-to-br from-[#9b51e0] to-[#f5c542] text-white'
                            : 'border-white/10 bg-[#0d0618] text-purple-400/60'
                        }`}
                      >
                        {isUnlocked ? (
                          <Award className="h-5 w-5" />
                        ) : (
                          <Lock className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-game text-sm font-bold text-white">
                          {team.name}
                        </h3>
                        <p className="text-xs font-extrabold text-[#f5c542]">
                          {team.rewardTitle}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-purple-200/80">
                          {isUnlocked
                            ? team.message
                            : `Collect ${team.requiredIds.length} required members to unlock.`}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`font-game shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        isUnlocked
                          ? 'border-[#f5c542]/60 bg-[#f5c542]/20 text-[#f5c542]'
                          : 'border-white/10 bg-[#0d0618] text-purple-300/70'
                      }`}
                    >
                      {caughtInTeam}/{team.requiredIds.length}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Collectible Holographic Photocard Deck */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-game flex items-center gap-2 text-sm font-bold tracking-wide text-purple-100 uppercase">
            <Sparkles className="h-4 w-4 text-[#9b51e0]" />
            Photocard Deck
          </h2>
          <span className="text-xs font-bold text-purple-300/80">
            Drag to tilt • Tap to flip
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {members.map((member) => {
            const record = caughtMap[member.id];
            const isCaught = Boolean(record);
            const isFlipped = Boolean(flippedIds[member.id]);
            const photoPoolCount = getMemberPhotoCount(member, mediaOverrides);
            const tilt = tiltById[member.id] ?? {
              rx: 0,
              ry: 0,
              gx: 50,
              gy: 50,
              active: false,
            };

            if (!isCaught) {
              return (
                <div
                  key={member.id}
                  className="relative flex aspect-[3/4] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-purple-400/35 bg-[#140924] p-4 text-center shadow-inner"
                >
                  <button
                    type="button"
                    onClick={() => onEditCharacterMedia(member)}
                    aria-label={`Edit ${member.stageName} photos and song`}
                    title="Edit Photos / Song"
                    className="btn-game-dark absolute top-2.5 left-2.5 rounded-full p-1.5 text-purple-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  {member.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomCharacter(member.id)}
                      aria-label={`Delete ${member.stageName}`}
                      className="absolute top-2.5 right-2.5 rounded-full bg-rose-500/20 p-1.5 text-rose-300 transition hover:bg-rose-500/35"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <div className="font-game mb-2.5 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#9b51e0]/45 bg-[#0d0618] text-xl font-bold text-[#9b51e0]">
                    ?
                  </div>
                  <p className="font-game text-[10px] font-bold tracking-widest text-[#f5c542] uppercase">
                    SIGNAL ENCRYPTED
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] font-semibold italic text-purple-200/75">
                    “{member.clue}”
                  </p>
                  <p className="mt-1.5 text-[10px] font-bold text-purple-300/75">
                    Catch to unlock DM 🔒
                  </p>
                </div>
              );
            }

            const showNewBadge = record ? isNewlyCaught(record.caughtAt) : false;

            return (
              <div key={member.id} className="relative aspect-[3/4] w-full">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditCharacterMedia(member);
                  }}
                  aria-label={`Edit ${member.stageName} photos and song`}
                  title="Edit Photos / Song"
                  className="btn-game-dark absolute top-2.5 left-2.5 z-20 rounded-full p-1.5 text-purple-100"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>

                {member.isCustom && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomCharacter(member.id);
                    }}
                    aria-label={`Delete ${member.stageName}`}
                    className="absolute top-2.5 right-2.5 z-20 rounded-full bg-black/65 p-1.5 text-rose-300 backdrop-blur-sm transition hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleFlip(member.id)}
                  onPointerMove={(e) => handleCardPointerMove(member.id, e)}
                  onPointerLeave={() => handleCardPointerLeave(member.id)}
                  className="perspective-1000 group h-full w-full touch-pan-y text-left focus:outline-none"
                  aria-label={`${member.stageName} photocard, tap to flip`}
                >
                  <div
                    className="transform-style-3d relative h-full w-full transition-transform duration-200 ease-out"
                    style={{
                      transform: `rotateX(${tilt.rx}deg) rotateY(${
                        isFlipped ? 180 + tilt.ry : tilt.ry
                      }deg)`,
                    }}
                  >
                    {/* Front of Photocard */}
                    <div className="backface-hidden holo-border absolute inset-0 rounded-3xl p-[2.5px] shadow-[0_10px_28px_rgba(155,81,224,0.35)]">
                      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[21.5px] bg-[#1a0d2e]">
                        <MemberAvatar
                          member={member}
                          srcOverride={randomPhotoByMember[member.id]}
                          size="card"
                          className="h-full w-full flex-1"
                        />

                        {/* Moving Rainbow Holographic Foil Glare */}
                        <div
                          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                          style={{
                            opacity: tilt.active ? 0.55 : 0.18,
                            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55), rgba(245,197,66,0.22) 25%, rgba(155,81,224,0.2) 50%, transparent 72%)`,
                            mixBlendMode: 'overlay',
                          }}
                        />

                        <div className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1">
                          {showNewBadge && (
                            <span className="font-game rounded-full border border-white/60 bg-gradient-to-r from-[#f5c542] to-amber-500 px-2 py-0.5 text-[9px] font-bold text-[#1a0d2e] shadow">
                              NEW!
                            </span>
                          )}
                          {photoPoolCount > 1 && (
                            <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-[#f5c542] backdrop-blur-sm">
                              {photoPoolCount} photos
                            </span>
                          )}
                        </div>

                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0d0618] via-[#0d0618]/85 to-transparent px-3 pt-8 pb-2.5">
                          <div className="flex items-end justify-between gap-1">
                            <div className="min-w-0">
                              <p className="font-game truncate text-sm font-bold text-white">
                                {member.stageName}
                              </p>
                              <p className="truncate text-[10px] font-extrabold text-[#f5c542]">
                                {member.title}
                              </p>
                              {record && (
                                <p className="mt-0.5 text-[9px] font-semibold text-purple-200/75">
                                  {formatCatchDate(record.caughtAt)}
                                </p>
                              )}
                            </div>
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenChat(member.id);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.stopPropagation();
                                  onOpenChat(member.id);
                                }
                              }}
                              className="btn-game-gold inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-extrabold"
                            >
                              <MessageCircle className="h-3 w-3" />
                              Chat
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Back of Photocard */}
                    <div className="backface-hidden rotate-y-180 holo-border absolute inset-0 rounded-3xl p-[2.5px] shadow-[0_10px_28px_rgba(245,197,66,0.3)]">
                      <div className="flex h-full w-full flex-col justify-between rounded-[21.5px] bg-gradient-to-b from-[#23113d] to-[#110620] p-3.5 pt-10">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-game text-xs font-bold text-[#f5c542]">
                              {member.stageName}
                            </span>
                            <span className="text-[10px] text-purple-300">💜</span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed font-semibold italic text-purple-100">
                            “{member.quote}”
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#9b51e0]/40 bg-[#0d0618]/75 p-2">
                          <p className="font-game text-[9px] font-bold tracking-wider text-[#f5c542] uppercase">
                            ARMY Note
                          </p>
                          <p className="mt-0.5 line-clamp-3 text-[11px] font-semibold text-purple-100">
                            {friendshipNote}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Customizable Friendship Note */}
      <section className="hud-panel p-4">
        <label
          htmlFor="friendship-note-input"
          className="font-game block text-xs font-bold tracking-wide text-[#f5c542] uppercase"
        >
          Custom Friendship Note
        </label>
        <input
          id="friendship-note-input"
          type="text"
          maxLength={120}
          value={friendshipNote}
          onChange={(e) => onUpdateFriendshipNote(e.target.value)}
          placeholder="Borahae forever! Best ARMY adventure ever 💜"
          className="mt-2 w-full rounded-xl border-2 border-purple-400/35 bg-[#0d0618] px-3 py-2 text-xs font-semibold text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
        />
      </section>

      {/* Reset Game Progress */}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="btn-game-dark inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold text-rose-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Game Progress
        </button>
      </div>

      {/* Confirmation Dialog */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="hud-panel w-full max-w-xs p-5 text-center">
            <h3 className="font-game text-base font-bold text-white">
              Reset Progress?
            </h3>
            <p className="mt-1.5 text-xs font-semibold text-purple-200/80">
              This will clear all caught members and unlocked team badges. Custom characters, photos, and GPS spots will be kept.
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="btn-game-dark flex-1 rounded-xl py-2 text-xs font-bold text-purple-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setFlippedIds({});
                  setShowResetConfirm(false);
                }}
                className="flex-1 rounded-xl border-b-4 border-rose-900 bg-rose-600 py-2 text-xs font-extrabold text-white active:translate-y-1 active:border-b-0"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
