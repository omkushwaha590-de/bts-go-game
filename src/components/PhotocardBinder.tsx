import { useEffect, useState } from 'react';
import { Award, Lock, Pencil, RotateCcw, Sparkles, Trash2, Trophy } from 'lucide-react';
import type { BtsMember, BtsTeam, CaughtMap, MemberId } from '../data/btsData';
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
  onDeleteCustomCharacter: (memberId: MemberId) => void;
  onResetProgress: () => void;
}

export function PhotocardBinder({
  members,
  teams,
  caughtMap,
  mediaOverrides,
  friendshipNote,
  onUpdateFriendshipNote,
  onEditCharacterMedia,
  onDeleteCustomCharacter,
  onResetProgress,
}: PhotocardBinderProps) {
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [randomPhotoByMember, setRandomPhotoByMember] = useState<
    Record<string, string>
  >({});

  // Pick a random photo from each character's IndexedDB + default pool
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
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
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

  return (
    <div className="space-y-6 pb-8">
      {/* 3 Team Badges */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-purple-100 uppercase">
            <Trophy className="h-4 w-4 text-[#f5c542]" />
            Unit & Group Badges
          </h2>
          <span className="text-xs text-purple-300/80">Auto-unlocks</span>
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
                className={`rounded-2xl p-[1.5px] transition-all ${
                  isUnlocked
                    ? 'holo-border shadow-[0_0_22px_rgba(155,81,224,0.35)]'
                    : 'bg-[#9b51e0]/20 opacity-60'
                }`}
              >
                <div className="rounded-[14.5px] bg-[#1a0d2e] p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          isUnlocked
                            ? 'bg-gradient-to-br from-[#9b51e0] to-[#f5c542] text-white'
                            : 'bg-[#0d0618] text-purple-400/60'
                        }`}
                      >
                        {isUnlocked ? (
                          <Award className="h-5 w-5" />
                        ) : (
                          <Lock className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">{team.name}</h3>
                        <p className="text-xs font-semibold text-[#f5c542]">
                          {team.rewardTitle}
                        </p>
                        <p className="mt-1 text-xs text-purple-200/80">
                          {isUnlocked
                            ? team.message
                            : `Collect ${team.requiredIds.length} required members to unlock.`}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isUnlocked
                          ? 'bg-[#f5c542]/20 text-[#f5c542]'
                          : 'bg-[#0d0618] text-purple-300/70'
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

      {/* Collectible Photocard Grid (7 BTS + Custom Characters) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-purple-100 uppercase">
            <Sparkles className="h-4 w-4 text-[#9b51e0]" />
            Photocard Binder
          </h2>
          <span className="text-xs text-purple-300/80">Tap caught cards to flip</span>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {members.map((member) => {
            const record = caughtMap[member.id];
            const isCaught = Boolean(record);
            const isFlipped = Boolean(flippedIds[member.id]);
            const photoPoolCount = getMemberPhotoCount(member, mediaOverrides);

            if (!isCaught) {
              return (
                <div
                  key={member.id}
                  className="relative flex aspect-[3/4] flex-col items-center justify-center rounded-2xl border border-dashed border-[#9b51e0]/30 bg-[#140924] p-4 text-center"
                >
                  <button
                    type="button"
                    onClick={() => onEditCharacterMedia(member)}
                    aria-label={`Edit ${member.stageName} photos and song`}
                    title="Edit Photos / Song"
                    className="absolute top-2.5 left-2.5 rounded-full bg-white/10 p-1.5 text-purple-200 transition hover:bg-[#9b51e0] hover:text-white"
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

                  <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border border-[#9b51e0]/25 bg-[#0d0618] text-2xl font-black text-[#9b51e0]/60">
                    ?
                  </div>
                  <p className="text-sm font-bold text-purple-300/60">
                    {member.stageName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-purple-400/50">
                    Undiscovered
                  </p>
                </div>
              );
            }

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
                  className="absolute top-2.5 left-2.5 z-20 rounded-full bg-black/65 p-1.5 text-purple-100 backdrop-blur-sm transition hover:bg-[#9b51e0]"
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
                  className="perspective-1000 group h-full w-full text-left focus:outline-none"
                  aria-label={`${member.stageName} photocard, tap to flip`}
                >
                  <div
                    className={`transform-style-3d relative h-full w-full transition-transform duration-500 ${
                      isFlipped ? 'rotate-y-180' : ''
                    }`}
                  >
                    {/* Front of Photocard */}
                    <div className="backface-hidden holo-border absolute inset-0 rounded-2xl p-[2px] shadow-[0_8px_24px_rgba(155,81,224,0.28)]">
                      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[14px] bg-[#1a0d2e]">
                        <MemberAvatar
                          member={member}
                          srcOverride={randomPhotoByMember[member.id]}
                          size="card"
                          className="h-full w-full flex-1"
                        />
                        {photoPoolCount > 1 && (
                          <span className="absolute top-2.5 right-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-[#f5c542] backdrop-blur-sm">
                            {photoPoolCount} photos
                          </span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0d0618] via-[#0d0618]/85 to-transparent px-3 pt-8 pb-2.5">
                          <p className="text-sm font-extrabold text-white">
                            {member.stageName}
                          </p>
                          <p className="text-[10px] font-semibold text-[#f5c542]">
                            {member.title}
                          </p>
                          {record && (
                            <p className="mt-0.5 text-[9px] text-purple-200/75">
                              {formatCatchDate(record.caughtAt)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Back of Photocard */}
                    <div className="backface-hidden rotate-y-180 holo-border absolute inset-0 rounded-2xl p-[2px] shadow-[0_8px_24px_rgba(245,197,66,0.25)]">
                      <div className="flex h-full w-full flex-col justify-between rounded-[14px] bg-gradient-to-b from-[#23113d] to-[#110620] p-3.5 pt-10">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-[#f5c542]">
                              {member.stageName}
                            </span>
                            <span className="text-[10px] text-purple-300">💜</span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed italic text-purple-100">
                            “{member.quote}”
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#9b51e0]/30 bg-[#0d0618]/70 p-2">
                          <p className="text-[9px] font-semibold tracking-wider text-[#f5c542] uppercase">
                            ARMY Note
                          </p>
                          <p className="mt-0.5 line-clamp-3 text-[11px] text-purple-100">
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
      <section className="rounded-2xl border border-[#9b51e0]/25 bg-[#1a0d2e]/85 p-4">
        <label
          htmlFor="friendship-note-input"
          className="block text-xs font-bold tracking-wide text-[#f5c542] uppercase"
        >
          Custom Friendship Note (Shown on Photocard Backs & OT7 Finale)
        </label>
        <input
          id="friendship-note-input"
          type="text"
          maxLength={120}
          value={friendshipNote}
          onChange={(e) => onUpdateFriendshipNote(e.target.value)}
          placeholder="Borahae forever! Best ARMY adventure ever 💜"
          className="mt-2 w-full rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-3 py-2 text-xs text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
        />
      </section>

      {/* Reset Game Progress */}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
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
          <div className="w-full max-w-xs rounded-2xl border border-rose-500/40 bg-[#1a0d2e] p-5 text-center shadow-2xl">
            <h3 className="text-base font-bold text-white">Reset Progress?</h3>
            <p className="mt-1.5 text-xs text-purple-200/80">
              This will clear all caught members and unlocked team badges. Custom characters, photos, and GPS spots will be kept.
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 rounded-xl border border-[#9b51e0]/30 bg-[#0d0618] py-2 text-xs font-semibold text-purple-200"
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
                className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white hover:bg-rose-500"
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
