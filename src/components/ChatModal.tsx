import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Pause,
  Pencil,
  Pin,
  Play,
  Send,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { BTS_MEMBERS, type BtsMember, type CaughtMap } from '../data/btsData';
import { playClip, playTapPop, stopAudio, unlockAudio } from '../utils/audioPlayer';
import {
  computeUpdatedThreadStreak,
  generateCharacterReplies,
  getOrCreateThread,
  type ChatMessage,
  type ChatStore,
} from '../utils/characterChat';
import {
  resolveMemberPhotoPool,
  type CharacterMediaMap,
} from '../utils/customStorage';
import { MemberAvatar } from './MemberAvatar';

interface ChatModalProps {
  members: BtsMember[];
  caughtMap: CaughtMap;
  mediaOverrides: CharacterMediaMap;
  chatStore: ChatStore;
  initialChatId?: string | null;
  onUpdateChatStore: React.Dispatch<React.SetStateAction<ChatStore>>;
  onAudioPlayingChange?: (playing: boolean) => void;
  onClose: () => void;
}

const QUICK_REPLIES = [
  'Send a selfie 📸',
  'Sing for me 🎶',
  'Cheer me up 💜',
  'Did you eat? 🍜',
  'Tell me a secret ✨',
] as const;

function hasKoreanText(text: string): boolean {
  return /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text);
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatModal({
  members,
  caughtMap,
  mediaOverrides,
  chatStore,
  initialChatId = null,
  onUpdateChatStore,
  onAudioPlayingChange,
  onClose,
}: ChatModalProps) {
  const [activeChatId, setActiveChatId] = useState<string | null>(initialChatId);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [editingArtistName, setEditingArtistName] = useState(false);
  const [artistNameDraft, setArtistNameDraft] = useState('');
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const [translatedIds, setTranslatedIds] = useState<Record<string, boolean>>({});
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [lightboxPhotoUrl, setLightboxPhotoUrl] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const audioTimerRef = useRef<number | null>(null);

  const coreCaughtCount = useMemo(
    () => BTS_MEMBERS.filter((m) => Boolean(caughtMap[m.id])).length,
    [caughtMap]
  );
  const isOt7Unlocked = coreCaughtCount === BTS_MEMBERS.length;

  const caughtMembers = useMemo(
    () => members.filter((m) => Boolean(caughtMap[m.id])),
    [members, caughtMap]
  );

  const activeMember = useMemo(() => {
    if (!activeChatId || activeChatId === 'ot7') return undefined;
    return members.find((m) => m.id === activeChatId);
  }, [activeChatId, members]);

  const activeThread = useMemo(() => {
    if (!activeChatId) return null;
    return getOrCreateThread(chatStore, activeChatId, activeMember);
  }, [chatStore, activeChatId, activeMember]);

  // Clear unread count when opening a chatroom
  useEffect(() => {
    if (!activeChatId) return;
    onUpdateChatStore((prev) => {
      const thread = getOrCreateThread(prev, activeChatId, activeMember);
      if (thread.unreadCount === 0 && prev.threads[activeChatId]) {
        return prev;
      }
      return {
        ...prev,
        threads: {
          ...prev.threads,
          [activeChatId]: {
            ...thread,
            unreadCount: 0,
          },
        },
      };
    });
  }, [activeChatId, activeMember, onUpdateChatStore]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isTyping]);

  useEffect(() => {
    return () => {
      if (audioTimerRef.current !== null) {
        window.clearTimeout(audioTimerRef.current);
      }
      stopAudio();
      onAudioPlayingChange?.(false);
    };
  }, [onAudioPlayingChange]);

  const handleCloseModal = () => {
    if (audioTimerRef.current !== null) {
      window.clearTimeout(audioTimerRef.current);
    }
    stopAudio();
    setPlayingMsgId(null);
    onAudioPlayingChange?.(false);
    onClose();
  };

  const handleSendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !activeChatId || !activeThread) return;

    unlockAudio();
    playTapPop();
    setInputValue('');

    const userMsgId = `msg-user-${Date.now()}`;
    const userMessage: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
      read: false,
    };

    const streakUpdate = computeUpdatedThreadStreak(activeThread);

    onUpdateChatStore((prev) => {
      const current = getOrCreateThread(prev, activeChatId, activeMember);
      return {
        ...prev,
        threads: {
          ...prev.threads,
          [activeChatId]: {
            ...current,
            ...streakUpdate,
            unreadCount: 0,
            messages: [...current.messages, userMessage],
          },
        },
      };
    });

    // KakaoTalk/Weverse flow: 0.8s read receipt ('1' disappears) -> 1.2s typing... -> reply
    const photoPool = activeMember
      ? await resolveMemberPhotoPool(activeMember, mediaOverrides)
      : [];

    window.setTimeout(() => {
      onUpdateChatStore((prev) => {
        const current = getOrCreateThread(prev, activeChatId, activeMember);
        return {
          ...prev,
          threads: {
            ...prev.threads,
            [activeChatId]: {
              ...current,
              messages: current.messages.map((m) =>
                m.id === userMsgId ? { ...m, read: true } : m
              ),
            },
          },
        };
      });
      setIsTyping(true);
    }, 800);

    const repliesPromise = generateCharacterReplies({
      chatId: activeChatId,
      member: activeMember,
      userText: trimmed,
      thread: activeThread,
      fanNickname: chatStore.fanNickname,
      geminiApiKey: chatStore.geminiApiKey,
      photoPool,
    });

    window.setTimeout(async () => {
      const replies = await repliesPromise;
      setIsTyping(false);
      playTapPop();

      onUpdateChatStore((prev) => {
        const current = getOrCreateThread(prev, activeChatId, activeMember);
        return {
          ...prev,
          threads: {
            ...prev.threads,
            [activeChatId]: {
              ...current,
              messages: [...current.messages, ...replies],
            },
          },
        };
      });
    }, 2000);
  };

  const handleTogglePin = (messageId: string) => {
    if (!activeChatId) return;
    playTapPop();
    onUpdateChatStore((prev) => {
      const current = getOrCreateThread(prev, activeChatId, activeMember);
      const isPinned = current.pinnedIds.includes(messageId);
      const nextPins = isPinned
        ? current.pinnedIds.filter((id) => id !== messageId)
        : [...current.pinnedIds.slice(-2), messageId]; // Up to 3 pins

      return {
        ...prev,
        threads: {
          ...prev.threads,
          [activeChatId]: {
            ...current,
            pinnedIds: nextPins,
          },
        },
      };
    });
  };

  const handleSaveArtistNickname = () => {
    if (!activeChatId) return;
    onUpdateChatStore((prev) => {
      const current = getOrCreateThread(prev, activeChatId, activeMember);
      return {
        ...prev,
        threads: {
          ...prev.threads,
          [activeChatId]: {
            ...current,
            customArtistName: artistNameDraft.trim() || undefined,
          },
        },
      };
    });
    setEditingArtistName(false);
  };

  const handlePlayVoiceNote = (msg: ChatMessage) => {
    if (!msg.audioUrl) return;
    unlockAudio();

    if (playingMsgId === msg.id) {
      if (audioTimerRef.current !== null) {
        window.clearTimeout(audioTimerRef.current);
      }
      stopAudio();
      setPlayingMsgId(null);
      onAudioPlayingChange?.(false);
      return;
    }

    if (audioTimerRef.current !== null) {
      window.clearTimeout(audioTimerRef.current);
    }

    onAudioPlayingChange?.(true);
    setPlayingMsgId(msg.id);
    void playClip(msg.audioUrl);

    audioTimerRef.current = window.setTimeout(() => {
      setPlayingMsgId((prev) => (prev === msg.id ? null : prev));
      onAudioPlayingChange?.(false);
    }, 6100);
  };

  const pinnedMessages = useMemo(() => {
    if (!activeThread) return [];
    return activeThread.pinnedIds
      .map((id) => activeThread.messages.find((m) => m.id === id))
      .filter((m): m is ChatMessage => Boolean(m));
  }, [activeThread]);

  return (
    <div
      className="fixed inset-0 z-[580] flex items-center justify-center bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex h-dvh w-full max-w-[430px] flex-col overflow-hidden border-x border-purple-900/50 bg-[#0d0618] text-white shadow-2xl">
        {/* INBOX VIEW */}
        {!activeChatId && (
          <>
            <header className="flex items-center justify-between border-b border-purple-400/20 bg-[#160b26] px-4 py-3">
              <div>
                <h2 className="font-game text-lg font-bold text-white">
                  💬 Weverse DM
                </h2>
                <p className="text-[11px] font-semibold text-purple-200/75">
                  Private messages with your caught members
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAiSettings((prev) => !prev)}
                  aria-label="AI Settings"
                  className={`btn-game-dark flex h-9 w-9 items-center justify-center rounded-full ${
                    chatStore.geminiApiKey ? 'text-[#f5c542]' : 'text-purple-200'
                  }`}
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label="Close DMs"
                  className="btn-game-dark flex h-9 w-9 items-center justify-center rounded-full text-purple-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {/* Fan Profile & Nickname Bar */}
              <div className="rounded-2xl border-2 border-purple-400/35 bg-[#160b26] p-3">
                <label
                  htmlFor="fan-nickname-input"
                  className="font-game mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#f5c542] uppercase"
                >
                  <User className="h-3.5 w-3.5" />
                  Fan Profile & Nickname
                </label>
                <input
                  id="fan-nickname-input"
                  type="text"
                  maxLength={24}
                  value={chatStore.fanNickname}
                  onChange={(e) =>
                    onUpdateChatStore((prev) => ({
                      ...prev,
                      fanNickname: e.target.value,
                    }))
                  }
                  placeholder="ARMY"
                  className="w-full rounded-xl border border-purple-400/30 bg-[#0d0618] px-3 py-2 text-xs font-bold text-white focus:border-[#f5c542] focus:outline-none"
                />
              </div>

              {/* Discreet AI Settings Drawer */}
              {showAiSettings && (
                <div className="rounded-2xl border-2 border-[#f5c542]/45 bg-[#1a0d2e] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-game flex items-center gap-1.5 text-xs font-bold text-[#f5c542]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Optional Gemini AI Mode
                    </span>
                    {chatStore.geminiApiKey && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateChatStore((prev) => ({
                            ...prev,
                            geminiApiKey: '',
                          }))
                        }
                        className="text-[11px] font-bold text-rose-300"
                      >
                        Clear Key
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-purple-200/80">
                    Paste a free Google Gemini API key (`gemini-2.5-flash`) for open-ended AI chats, or leave blank to use the built-in persona engine.
                  </p>
                  <input
                    type="password"
                    value={chatStore.geminiApiKey}
                    onChange={(e) =>
                      onUpdateChatStore((prev) => ({
                        ...prev,
                        geminiApiKey: e.target.value,
                      }))
                    }
                    placeholder="AIza... (stored locally only)"
                    className="mt-2 w-full rounded-xl border border-white/15 bg-[#0d0618] px-3 py-2 text-xs text-white focus:border-[#f5c542] focus:outline-none"
                  />
                </div>
              )}

              {/* OT7 Bangtan Room Group Chat */}
              {(() => {
                const ot7Thread = getOrCreateThread(chatStore, 'ot7');
                const lastMsg = ot7Thread.messages[ot7Thread.messages.length - 1];
                return (
                  <button
                    type="button"
                    disabled={!isOt7Unlocked}
                    onClick={() => {
                      playTapPop();
                      setActiveChatId('ot7');
                    }}
                    className={`flex w-full items-center gap-3 rounded-3xl border-2 p-3.5 text-left transition ${
                      isOt7Unlocked
                        ? 'holo-border shadow-lg'
                        : 'border-white/10 bg-[#140924] opacity-70'
                    }`}
                  >
                    <div className="flex w-full items-center gap-3 rounded-[20px] bg-[#160b26] p-2.5">
                      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#f5c542] bg-gradient-to-br from-[#9b51e0] to-[#2e1065] text-xl">
                        💜
                        {isOt7Unlocked && (
                          <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#160b26] bg-emerald-400" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-game truncate text-sm font-bold text-white">
                            💜 OT7 Bangtan Room
                          </span>
                          {!isOt7Unlocked ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold text-[#f5c542]">
                              <Lock className="h-3 w-3" />
                              {coreCaughtCount}/7 caught
                            </span>
                          ) : ot7Thread.unreadCount > 0 ? (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#f5c542]" />
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-purple-200/80">
                          {isOt7Unlocked
                            ? `${lastMsg?.speakerName ? `${lastMsg.speakerName}: ` : ''}${lastMsg?.text ?? ''}`
                            : 'Catch all 7 BTS members to unlock group chat'}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })()}

              {/* Caught Characters Contact List */}
              {caughtMembers.length === 0 ? (
                <div className="rounded-3xl border-2 border-dashed border-purple-400/30 bg-[#140924] p-8 text-center">
                  <p className="font-game text-sm font-bold text-purple-200">
                    No DMs unlocked yet!
                  </p>
                  <p className="mt-1 text-xs text-purple-300/75">
                    Catch characters on the Radar map to start chatting with them here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {caughtMembers.map((member) => {
                    const thread = getOrCreateThread(chatStore, member.id, member);
                    const lastMsg = thread.messages[thread.messages.length - 1];
                    const displayName = thread.customArtistName || member.stageName;

                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => {
                          playTapPop();
                          setActiveChatId(member.id);
                        }}
                        className="flex w-full items-center gap-3 rounded-2xl border-2 border-purple-400/25 bg-[#160b26] p-3 text-left transition hover:border-[#f5c542]/60"
                      >
                        <div className="relative h-12 w-12 shrink-0">
                          <div className="h-full w-full overflow-hidden rounded-full border-2 border-purple-400/60">
                            <MemberAvatar
                              member={member}
                              size="sm"
                              className="h-full w-full"
                            />
                          </div>
                          <span className="absolute right-0 bottom-0 h-3 w-3 animate-pulse rounded-full border-2 border-[#160b26] bg-emerald-400" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="font-game truncate text-sm font-bold text-white">
                                {displayName}
                              </span>
                              <span className="text-[10px] font-bold text-emerald-400">
                                Active now
                              </span>
                            </div>
                            <span className="shrink-0 text-[10px] font-bold text-[#f5c542]">
                              💜 {thread.streakDays}d
                            </span>
                          </div>

                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p className="truncate text-xs text-purple-200/75">
                              {lastMsg?.photoUrl
                                ? '📷 Sent a photo'
                                : lastMsg?.audioUrl
                                  ? `🎵 ${lastMsg.audioTitle || 'Voice Note'}`
                                  : lastMsg?.text}
                            </p>
                            {thread.unreadCount > 0 && (
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#f5c542]" />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* ACTIVE CHATROOM VIEW */}
        {activeChatId && activeThread && (
          <>
            <header className="border-b border-purple-400/25 bg-[#160b26] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      stopAudio();
                      setPlayingMsgId(null);
                      onAudioPlayingChange?.(false);
                      setActiveChatId(null);
                      setEditingArtistName(false);
                    }}
                    aria-label="Back to inbox"
                    className="btn-game-dark flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-purple-100"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  {activeChatId === 'ot7' ? (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#f5c542] bg-gradient-to-br from-[#9b51e0] to-[#2e1065] text-lg">
                      💜
                    </div>
                  ) : (
                    activeMember && (
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-[#f5c542]">
                        <MemberAvatar
                          member={activeMember}
                          size="sm"
                          className="h-full w-full"
                        />
                      </div>
                    )
                  )}

                  <div className="min-w-0">
                    {editingArtistName ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={artistNameDraft}
                          onChange={(e) => setArtistNameDraft(e.target.value)}
                          maxLength={24}
                          className="w-28 rounded-lg border border-[#f5c542] bg-[#0d0618] px-2 py-0.5 text-xs font-bold text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleSaveArtistNickname}
                          className="rounded-lg bg-[#f5c542] p-1 text-[#1a0d2e]"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-game truncate text-sm font-bold text-white">
                          {activeThread.customArtistName ||
                            (activeChatId === 'ot7'
                              ? 'OT7 Bangtan Room'
                              : activeMember?.stageName)}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setArtistNameDraft(
                              activeThread.customArtistName ||
                                (activeChatId === 'ot7'
                                  ? 'OT7 Bangtan Room'
                                  : activeMember?.stageName || '')
                            );
                            setEditingArtistName(true);
                          }}
                          aria-label="Rename artist in chat"
                          className="text-purple-300/75 hover:text-[#f5c542]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    <p className="text-[10px] font-bold text-[#f5c542]">
                      💜 {activeThread.streakDays}{' '}
                      {activeThread.streakDays === 1 ? 'Day' : 'Days'} Together
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label="Close chat"
                  className="btn-game-dark flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-purple-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Pinned Messages Banner (Up to 3 Pins) */}
              {pinnedMessages.length > 0 && (
                <div className="mt-2 rounded-xl border border-[#f5c542]/40 bg-[#0d0618]/85 px-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => setPinsExpanded((prev) => !prev)}
                    className="flex w-full items-center justify-between text-left text-[11px] font-bold text-[#f5c542]"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Pin className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {pinnedMessages[pinnedMessages.length - 1].text}
                      </span>
                    </span>
                    <span className="ml-2 flex shrink-0 items-center gap-1 text-[10px] text-purple-200">
                      {pinnedMessages.length}/3
                      {pinsExpanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </span>
                  </button>

                  {pinsExpanded && (
                    <div className="mt-1.5 space-y-1 border-t border-white/10 pt-1.5">
                      {pinnedMessages.map((pm) => (
                        <div
                          key={pm.id}
                          className="flex items-center justify-between gap-2 text-[11px] text-purple-100"
                        >
                          <span className="truncate">• {pm.text}</span>
                          <button
                            type="button"
                            onClick={() => handleTogglePin(pm.id)}
                            className="shrink-0 text-[10px] font-bold text-rose-300"
                          >
                            Unpin
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </header>

            {/* Message Feed */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
              {activeThread.messages.map((msg) => {
                const isUser = msg.sender === 'user';
                const isPinned = activeThread.pinnedIds.includes(msg.id);
                const showTranslateBtn =
                  !isUser && (Boolean(msg.translation) || hasKoreanText(msg.text));
                const isTranslated = Boolean(translatedIds[msg.id]);
                const speakerMember =
                  msg.speakerId && msg.speakerId !== 'ot7'
                    ? members.find((m) => m.id === msg.speakerId)
                    : activeMember;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex items-end justify-end gap-1.5">
                      <div className="flex flex-col items-end text-[9px] font-bold">
                        {!msg.read && (
                          <span className="text-[#f5c542]">1</span>
                        )}
                        <span className="text-purple-300/60">
                          {formatTime(msg.timestamp)}
                        </span>
                      </div>
                      <div className="max-w-[75%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#9b51e0] to-[#7c3aed] px-3.5 py-2 text-xs font-semibold text-white shadow">
                        {msg.text}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2">
                    {speakerMember ? (
                      <div className="mt-1 h-8 w-8 shrink-0 overflow-hidden rounded-full border border-purple-400/50">
                        <MemberAvatar
                          member={speakerMember}
                          size="sm"
                          className="h-full w-full"
                        />
                      </div>
                    ) : (
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9b51e0] text-xs">
                        💜
                      </div>
                    )}

                    <div className="min-w-0 max-w-[78%] space-y-1">
                      {activeChatId === 'ot7' && msg.speakerName && (
                        <p className="text-[10px] font-extrabold text-[#f5c542]">
                          {msg.speakerName}
                        </p>
                      )}

                      <div className="group relative rounded-2xl rounded-tl-sm border border-purple-400/25 bg-[#1a0d2e] px-3.5 py-2.5 text-xs font-semibold text-purple-50 shadow">
                        <p className="leading-relaxed">{msg.text}</p>

                        {/* Selfie Photo Bubble */}
                        {msg.photoUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxPhotoUrl(msg.photoUrl!)}
                            className="mt-2 block w-44 overflow-hidden rounded-xl border border-white/15"
                          >
                            <img
                              src={msg.photoUrl}
                              alt="Artist selfie"
                              className="aspect-[3/4] w-full object-cover object-top"
                            />
                          </button>
                        )}

                        {/* Voice / Song Recommendation Bubble */}
                        {msg.audioUrl && (
                          <button
                            type="button"
                            onClick={() => handlePlayVoiceNote(msg)}
                            className="mt-2 flex w-full items-center gap-2.5 rounded-xl border border-[#f5c542]/45 bg-[#0d0618]/85 px-3 py-2 text-left transition hover:bg-black"
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f5c542] text-[#1a0d2e]">
                              {playingMsgId === msg.id ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-mono text-[11px] font-bold text-[#f5c542]">
                                {playingMsgId === msg.id ? '▶ Playing...' : '▶ 0:06'} ılıılıılı
                              </p>
                              <p className="truncate text-[10px] text-purple-200/80">
                                {msg.audioTitle || 'Song Recommendation'}
                              </p>
                            </div>
                          </button>
                        )}

                        {isTranslated && msg.translation && (
                          <p className="mt-2 border-t border-white/10 pt-1.5 text-[11px] italic text-[#f5c542]">
                            {msg.translation}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 px-1">
                        <span className="text-[9px] text-purple-300/60">
                          {formatTime(msg.timestamp)}
                        </span>

                        {showTranslateBtn && msg.translation && (
                          <button
                            type="button"
                            onClick={() =>
                              setTranslatedIds((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="rounded-full border border-purple-400/35 bg-[#160b26] px-2 py-0.5 text-[9px] font-bold text-purple-200 hover:border-[#f5c542] hover:text-[#f5c542]"
                          >
                            {isTranslated ? 'Hide Translation' : '가/A Translate'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleTogglePin(msg.id)}
                          aria-label={isPinned ? 'Unpin message' : 'Pin message'}
                          className={`rounded-full p-0.5 transition ${
                            isPinned
                              ? 'text-[#f5c542]'
                              : 'text-purple-300/50 hover:text-purple-100'
                          }`}
                        >
                          <Pin className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Typing Bubble */}
              {isTyping && (
                <div className="flex items-center gap-2">
                  <div className="rounded-2xl rounded-tl-sm border border-purple-400/25 bg-[#1a0d2e] px-3.5 py-2 text-xs font-bold text-purple-200">
                    <span className="animate-pulse">typing...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick-Reply Topic Pills */}
            <div className="flex gap-2 overflow-x-auto border-t border-white/10 bg-[#120722] px-3 py-2">
              {QUICK_REPLIES.map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => void handleSendMessage(pill)}
                  className="shrink-0 rounded-full border border-purple-400/40 bg-[#1a0d2e] px-3 py-1 text-[11px] font-bold text-purple-100 transition hover:border-[#f5c542] hover:text-[#f5c542]"
                >
                  {pill}
                </button>
              ))}
            </div>

            {/* Message Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage(inputValue);
              }}
              className="flex items-center gap-2 border-t border-purple-400/20 bg-[#160b26] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={`Message ${
                  activeThread.customArtistName ||
                  activeMember?.stageName ||
                  'Bangtan'
                }...`}
                className="flex-1 rounded-full border border-purple-400/35 bg-[#0d0618] px-4 py-2 text-xs font-semibold text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputValue.trim()}
                aria-label="Send message"
                className="btn-game-gold flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}

        {/* Full-Screen Selfie Lightbox */}
        {lightboxPhotoUrl && (
          <div
            onClick={() => setLightboxPhotoUrl(null)}
            className="fixed inset-0 z-[650] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setLightboxPhotoUrl(null)}
              className="btn-game-dark absolute top-4 right-4 rounded-full p-2 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhotoUrl}
              alt="Full-screen selfie"
              className="max-h-[85dvh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        )}
      </div>
    </div>
  );
}
