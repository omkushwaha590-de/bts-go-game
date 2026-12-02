import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Radio,
  Search,
  SkipForward,
  X,
} from 'lucide-react';
import { CONCERT_SONGS, type ConcertSong } from '../data/concertSongs';
import { unlockAudio } from '../utils/audioPlayer';

interface ConcertRadioProps {
  isConcertMode: boolean;
  isMuted: boolean;
  isPausedByEncounter: boolean;
}

interface ItunesTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl: string;
}

const previewUrlCache = new Map<string, string>();

export function ConcertRadio({
  isConcertMode,
  isMuted,
  isPausedByEncounter,
}: ConcertRadioProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playlist, setPlaylist] = useState<ConcertSong[]>(CONCERT_SONGS);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loadingTrack, setLoadingTrack] = useState<boolean>(false);
  const [showSetlist, setShowSetlist] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ItunesTrack[]>([]);

  const currentSong = playlist[currentIndex] ?? playlist[0];

  const stopRadioAudio = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current.src = '';
      } catch {
        // Ignore cleanup errors
      }
      audioRef.current = null;
    }
  };

  // Automatically pause Concert Radio during AR encounters or global mute
  useEffect(() => {
    if (isPausedByEncounter || isMuted) {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (isPausedByEncounter) {
        setIsPlaying(false);
      }
    }
  }, [isPausedByEncounter, isMuted]);

  useEffect(() => {
    return () => {
      stopRadioAudio();
    };
  }, []);

  const resolveSongUrl = async (song: ConcertSong): Promise<string | null> => {
    if (song.localAudioPath) return song.localAudioPath;

    const cached = previewUrlCache.get(song.id);
    if (cached) return cached;

    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(
          song.searchQuery
        )}&entity=song&limit=1`
      );
      if (!res.ok) return null;
      const data = await res.json();
      const previewUrl = data?.results?.[0]?.previewUrl as string | undefined;
      if (previewUrl) {
        previewUrlCache.set(song.id, previewUrl);
        return previewUrl;
      }
    } catch {
      // Ignore network errors
    }
    return null;
  };

  const playSongAtIndex = async (index: number, listOverride?: ConcertSong[]) => {
    const activeList = listOverride ?? playlist;
    const song = activeList[index];
    if (!song || isMuted || isPausedByEncounter) return;

    unlockAudio();
    stopRadioAudio();
    setCurrentIndex(index);
    setLoadingTrack(true);

    const url = await resolveSongUrl(song);
    setLoadingTrack(false);

    if (!url) {
      setIsPlaying(false);
      return;
    }

    try {
      const audio = new Audio(url);
      audio.volume = 0.65;
      audio.addEventListener('ended', () => {
        const nextIdx = (index + 1) % activeList.length;
        void playSongAtIndex(nextIdx, activeList);
      });
      audio.addEventListener('error', () => {
        setIsPlaying(false);
      });
      audioRef.current = audio;
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleTogglePlay = () => {
    if (isMuted || isPausedByEncounter) return;
    unlockAudio();

    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    if (audioRef.current && audioRef.current.src) {
      void audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
      return;
    }

    void playSongAtIndex(currentIndex);
  };

  const handleNext = () => {
    const nextIdx = (currentIndex + 1) % playlist.length;
    void playSongAtIndex(nextIdx);
  };

  const handleSearchItunes = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(
          q
        )}&entity=song&limit=4`
      );
      const data = await res.json();
      setSearchResults(
        (data?.results ?? []).filter((t: ItunesTrack) => Boolean(t.previewUrl))
      );
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handlePlayCustomItunesTrack = (track: ItunesTrack) => {
    const id = `itunes-${track.trackId}`;
    previewUrlCache.set(id, track.previewUrl);
    const customSong: ConcertSong = {
      id,
      title: track.trackName,
      artist: track.artistName,
      searchQuery: `${track.trackName} ${track.artistName}`,
    };
    const nextList = [customSong, ...playlist.filter((s) => s.id !== id)];
    setPlaylist(nextList);
    void playSongAtIndex(0, nextList);
  };

  if (!isConcertMode) return null;

  return (
    <>
      {/* Floating Stadium Radio Mini-Player */}
      <div className="pointer-events-auto absolute inset-x-3 bottom-24 z-[420] flex justify-center">
        <div className="flex w-full max-w-[390px] items-center justify-between gap-2 rounded-2xl border-2 border-[#f5c542]/60 bg-[#160b26]/95 px-3 py-2 shadow-[0_8px_28px_rgba(155,81,224,0.45)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => setShowSetlist((prev) => !prev)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#9b51e0] to-[#f5c542] text-white">
              <Radio className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="font-game truncate text-xs font-bold text-white">
                  {currentSong.title}
                </span>
                {showSetlist ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#f5c542]" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#f5c542]" />
                )}
              </div>
              <p className="truncate text-[10px] font-semibold text-purple-200/80">
                🎶 Stadium Radio • {currentSong.artist}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={loadingTrack || isMuted}
              aria-label={isPlaying ? 'Pause radio' : 'Play radio'}
              className="btn-game-gold flex h-8 w-8 items-center justify-center rounded-xl disabled:opacity-50"
            >
              {loadingTrack ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleNext}
              disabled={isMuted}
              aria-label="Next song"
              className="btn-game-dark flex h-8 w-8 items-center justify-center rounded-xl text-purple-100 disabled:opacity-50"
            >
              <SkipForward className="h-3.5 w-3.5 text-[#f5c542]" />
            </button>

            <button
              type="button"
              onClick={() => setShowSetlist((prev) => !prev)}
              aria-label="Toggle setlist"
              className="btn-game-dark flex h-8 w-8 items-center justify-center rounded-xl text-purple-100"
            >
              <ListMusic className="h-3.5 w-3.5 text-[#f5c542]" />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable 20-Song Setlist + Live iTunes Search Drawer */}
      {showSetlist && (
        <div
          className="fixed inset-0 z-[520] flex items-end justify-center bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="hud-panel max-h-[80dvh] w-full max-w-[430px] overflow-y-auto rounded-b-none border-b-0 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-game text-base font-bold text-white">
                  🎶 Stadium Radio Setlist
                </h3>
                <p className="text-[11px] font-semibold text-purple-200/75">
                  Mikrokosmos Tour • {playlist.length} tracks ready
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSetlist(false)}
                className="btn-game-dark rounded-full p-1.5 text-purple-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live iTunes Search */}
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any BTS or other song..."
                className="flex-1 rounded-xl border-2 border-purple-400/35 bg-[#0d0618] px-3 py-2 text-xs font-semibold text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSearchItunes()}
                disabled={searching}
                className="btn-game-purple inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white"
              >
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Find
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="mb-3 space-y-1.5 rounded-2xl border border-[#f5c542]/40 bg-[#0d0618]/80 p-2.5">
                <p className="text-[10px] font-extrabold text-[#f5c542] uppercase">
                  Search Results
                </p>
                {searchResults.map((t) => (
                  <button
                    key={t.trackId}
                    type="button"
                    onClick={() => handlePlayCustomItunesTrack(t)}
                    className="flex w-full items-center justify-between rounded-xl bg-white/5 px-2.5 py-2 text-left hover:bg-white/10"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">
                        {t.trackName}
                      </p>
                      <p className="truncate text-[10px] text-purple-300">
                        {t.artistName}
                      </p>
                    </div>
                    <Play className="h-3.5 w-3.5 shrink-0 text-[#f5c542]" />
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5 pb-4">
              {playlist.map((song, idx) => {
                const active = idx === currentIndex;
                return (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() => void playSongAtIndex(idx)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-[#f5c542] bg-[#9b51e0]/25'
                        : 'border-white/10 bg-[#0d0618]/75 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="font-game w-5 text-center text-xs font-bold text-[#f5c542]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-white">
                          {song.title}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-purple-200/75">
                          {song.artist}
                        </p>
                      </div>
                    </div>
                    {active && isPlaying ? (
                      <span className="rounded-full bg-[#f5c542] px-2 py-0.5 text-[9px] font-extrabold text-[#1a0d2e]">
                        LIVE
                      </span>
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
