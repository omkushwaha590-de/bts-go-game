import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronLeft,
  Compass,
  Edit3,
  Flame,
  Lock,
  MessageCircle,
  Music,
  Pause,
  Play,
  Plus,
  Radar,
  RefreshCw,
  Send,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

// --- 1. DATA & CONSTANTS ---
interface Character {
  id: string;
  stageName: string;
  title: string;
  clue: string;
  lat: number;
  lng: number;
  photos: string[];
  songQuery: string;
  accentColor: string;
  quote: string;
  isCustom?: boolean;
}

const INITIAL_MEMBERS: Character[] = [
  {
    id: 'jk',
    stageName: 'Jungkook',
    title: 'Golden Maknae',
    clue: 'Golden aura & banana milk detected nearby...',
    lat: 23.0225,
    lng: 72.5714,
    photos: ['/photos/jk.jpg'],
    songQuery: 'Seven Jungkook',
    accentColor: '#f5c542',
    quote: "I'd rather die than live without passion.",
  },
  {
    id: 'thv',
    stageName: 'V (THV)',
    title: 'Winter Bear',
    clue: 'Smooth jazz & soulful vibes around this spot...',
    lat: 23.0231,
    lng: 72.572,
    photos: ['/photos/thv.jpg'],
    songQuery: 'Slow Dancing V',
    accentColor: '#c084fc',
    quote:
      'Purple is the last color of the rainbow. I will trust and love you for a long time.',
  },
  {
    id: 'jimin',
    stageName: 'Jimin',
    title: 'MUSE',
    clue: 'Graceful stage energy & sweet melody nearby...',
    lat: 23.0219,
    lng: 72.5708,
    photos: ['/photos/jimin.jpg'],
    songQuery: 'Who Jimin',
    accentColor: '#f472b6',
    quote:
      'Never give up on a dream that you have been chasing almost your whole life.',
  },
  {
    id: 'rm',
    stageName: 'RM',
    title: 'Indigo Leader',
    clue: 'Art museum calm & lyrical wisdom close by...',
    lat: 23.0238,
    lng: 72.5711,
    photos: ['/photos/rm.jpg'],
    songQuery: 'Wild Flower RM',
    accentColor: '#60a5fa',
    quote:
      'Happiness is not something you have to achieve. You can still feel happy during the process.',
  },
  {
    id: 'jin',
    stageName: 'Jin',
    title: 'Worldwide Handsome',
    clue: 'Astronaut signal & silver voice detected...',
    lat: 23.022,
    lng: 72.5726,
    photos: ['/photos/jin.jpg'],
    songQuery: 'The Astronaut Jin',
    accentColor: '#fb7185',
    quote: 'Your presence can give happiness. I hope you remember that.',
  },
  {
    id: 'suga',
    stageName: 'Suga',
    title: 'Agust D',
    clue: 'Studio beats & fiery D-DAY energy nearby...',
    lat: 23.0214,
    lng: 72.5719,
    photos: ['/photos/suga.jpg'],
    songQuery: 'Haegeum Agust D',
    accentColor: '#a78bfa',
    quote: "It's okay if you don't have a dream. You just have to be happy.",
  },
  {
    id: 'jhope',
    stageName: 'J-Hope',
    title: 'Sunshine Hobi',
    clue: 'Bright street-dance rhythm & hope vibes...',
    lat: 23.0229,
    lng: 72.5703,
    photos: ['/photos/jhope.jpg'],
    songQuery: 'on the street j-hope',
    accentColor: '#fbbf24',
    quote: "I'm your hope, you're my hope, I'm J-Hope!",
  },
];

const TEAMS = [
  { id: 'taekook', name: 'Taekook', req: ['thv', 'jk'], reward: 'Golden Soulmates Duo' },
  { id: 'maknae', name: 'Maknae Line', req: ['jimin', 'thv', 'jk'], reward: 'Triple Threat Pass' },
  {
    id: 'ot7',
    name: 'OT7 Bangtan',
    req: ['rm', 'jin', 'suga', 'jhope', 'jimin', 'thv', 'jk'],
    reward: 'Borahae VIP Finale',
  },
];

const CONCERT_SONGS = [
  { title: 'Mikrokosmos', query: 'Mikrokosmos BTS' },
  { title: 'Spring Day', query: 'Spring Day BTS' },
  { title: 'Magic Shop', query: 'Magic Shop BTS' },
  { title: 'Dynamite', query: 'Dynamite BTS' },
  { title: 'Boy With Luv', query: 'Boy With Luv BTS' },
  { title: 'Butter', query: 'Butter BTS' },
  { title: 'IDOL', query: 'IDOL BTS' },
  { title: 'Fake Love', query: 'Fake Love BTS' },
  { title: 'Blood Sweat & Tears', query: 'Blood Sweat & Tears BTS' },
  { title: 'Life Goes On', query: 'Life Goes On BTS' },
  { title: 'Run BTS', query: 'Run BTS' },
  { title: 'Permission to Dance', query: 'Permission to Dance BTS' },
  { title: 'Seven (Jungkook)', query: 'Seven Jungkook' },
  { title: 'Slow Dancing (V)', query: 'Slow Dancing V' },
  { title: 'Who (Jimin)', query: 'Who Jimin' },
  { title: 'Euphoria', query: 'Euphoria BTS' },
  { title: 'The Astronaut (Jin)', query: 'The Astronaut Jin' },
  { title: 'Haegeum (Agust D)', query: 'Haegeum Agust D' },
  { title: 'Wild Flower (RM)', query: 'Wild Flower RM' },
  { title: 'on the street (j-hope)', query: 'on the street j-hope' },
];

const WEVERSE_REPLIES: Record<string, { kr: string; en: string }[]> = {
  jk: [
    {
      kr: '오늘도 고생 많았어 {user}! 밥 꼭 챙겨 먹어 🐰💜',
      en: 'You worked really hard today {user}! Make sure you eat well 🐰💜',
    },
    {
      kr: '바나나우유 마시면서 노래 연습 중! Let’s get it!',
      en: 'Drinking banana milk while practicing singing! Let’s get it!',
    },
  ],
  thv: [
    {
      kr: '보라해 {user} 💜 오늘 밤은 재즈 들으면서 푹 쉬어',
      en: 'I purple you {user} 💜 Rest well tonight listening to jazz.',
    },
    {
      kr: '탄이랑 산책하고 왔어! {user}도 좋은 하루 보내 🐻',
      en: 'Just got back from walking Yeontan! Have a great day {user} 🐻',
    },
  ],
  jimin: [
    {
      kr: '{user} 감기 조심해요! 항상 응원하고 있어요 🐥💜',
      en: 'Be careful not to catch a cold {user}! Always cheering for you 🐥💜',
    },
    {
      kr: '오늘 하루도 정말 잘했어요 {user}!',
      en: 'You did so well today {user}!',
    },
  ],
  rm: [
    {
      kr: '오늘도 {user}만의 속도로 잘 걸어가고 있어요 🌿',
      en: 'You are walking well at your own pace today {user} 🌿',
    },
  ],
  jin: [
    {
      kr: '월드와이드 핸섬 진 등장! {user} 밥 먹었어? 🐹',
      en: 'Worldwide Handsome Jin has arrived! Did you eat {user}? 🐹',
    },
  ],
  suga: [
    {
      kr: '괜찮아 {user}, 다 잘 될 거야. 너무 걱정 마 🐱',
      en: 'It is okay {user}, everything will work out. Do not worry too much 🐱',
    },
  ],
  jhope: [
    {
      kr: '{user} 오늘도 파이팅!! 내가 희망이 되어줄게 ☀️💜',
      en: 'Fighting today {user}!! I will be your hope ☀️💜',
    },
  ],
};

// --- 2. HELPERS ---
function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function fetchItunesPreview(query: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(
        query
      )}&entity=song&limit=1`
    );
    const data = await res.json();
    return data.results?.[0]?.previewUrl || null;
  } catch {
    return null;
  }
}

// --- 3. MAIN APP COMPONENT ---
export default function ArmyRadarGame() {
  // Persistent State
  const [characters, setCharacters] = useState<Character[]>(() => {
    const saved = localStorage.getItem('army_chars_v2');
    return saved ? (JSON.parse(saved) as Character[]) : INITIAL_MEMBERS;
  });
  const [caughtIds, setCaughtIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('army_caught_v2');
    return saved ? (JSON.parse(saved) as string[]) : [];
  });
  const [xp, setXp] = useState<number>(() =>
    Number(localStorage.getItem('army_xp_v2') || 0)
  );
  const [streak, setStreak] = useState<number>(() =>
    Number(localStorage.getItem('army_streak_v2') || 1)
  );
  const [fanNickname, setFanNickname] = useState<string>(
    () => localStorage.getItem('army_nick_v2') || 'ARMY'
  );

  // UI & Mode State
  const [activeTab, setActiveTab] = useState<'map' | 'cards' | 'dms'>('map');
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [concertMode, setConcertMode] = useState<boolean>(() => {
    const hr = new Date().getHours();
    return hr >= 19 || hr < 5;
  });
  const [muted, setMuted] = useState<boolean>(false);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number }>({
    lat: 23.0225,
    lng: 72.5714,
  });
  const [selectedPin, setSelectedPin] = useState<Character | null>(null);

  // Modals
  const [arTarget, setArTarget] = useState<{
    char: Character;
    photo: string;
    bearing: number;
  } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editChar, setEditChar] = useState<Character | null>(null);
  const [activeChatChar, setActiveChatChar] = useState<Character | null>(null);

  // Concert Radio
  const [songIdx, setSongIdx] = useState(0);
  const [isPlayingRadio, setIsPlayingRadio] = useState(false);
  const [showSetlist, setShowSetlist] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Save to localStorage
  useEffect(
    () => localStorage.setItem('army_chars_v2', JSON.stringify(characters)),
    [characters]
  );
  useEffect(
    () => localStorage.setItem('army_caught_v2', JSON.stringify(caughtIds)),
    [caughtIds]
  );
  useEffect(() => localStorage.setItem('army_xp_v2', String(xp)), [xp]);
  useEffect(
    () => localStorage.setItem('army_streak_v2', String(streak)),
    [streak]
  );
  useEffect(
    () => localStorage.setItem('army_nick_v2', fanNickname),
    [fanNickname]
  );

  // Live GPS Watch
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) =>
        setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Audio Playback Helper
  const playTrack = async (query: string, autoStopMs?: number) => {
    if (muted) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const url = await fetchItunesPreview(query);
    if (!url) return;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.play().catch(() => {});
    if (autoStopMs) {
      setTimeout(() => audio.pause(), autoStopMs);
    }
  };

  const toggleRadio = async (index = songIdx) => {
    if (isPlayingRadio && index === songIdx) {
      audioRef.current?.pause();
      setIsPlayingRadio(false);
      return;
    }
    setSongIdx(index);
    setIsPlayingRadio(true);
    await playTrack(CONCERT_SONGS[index].query);
  };

  const startEncounter = (char: Character) => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlayingRadio(false);
    }
    // Unlock iOS compass on user tap
    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof DOE?.requestPermission === 'function') {
      DOE.requestPermission().catch(() => {});
    }
    const randomPhoto =
      char.photos[Math.floor(Math.random() * char.photos.length)] ||
      '/photos/jk.jpg';
    const randomBearing = Math.floor(Math.random() * 360);
    setArTarget({ char, photo: randomPhoto, bearing: randomBearing });
  };

  const handleCatchSuccess = (char: Character, bonusXp = 100) => {
    if (!caughtIds.includes(char.id)) {
      setCaughtIds((prev) => [...prev, char.id]);
      setXp((prev) => prev + bonusXp);
      const todayKey = new Date().toISOString().slice(0, 10);
      const lastDay = localStorage.getItem('army_streak_date_v2');
      if (lastDay !== todayKey) {
        localStorage.setItem('army_streak_date_v2', todayKey);
        if (lastDay) setStreak((prev) => prev + 1);
      }
    }
    void playTrack(char.songQuery, 7000);
  };

  const level = Math.floor(xp / 250) + 1;
  const rankTitle =
    caughtIds.length >= 7
      ? 'OT7 Grandmaster'
      : caughtIds.length >= 4
        ? 'Borahae Hunter'
        : caughtIds.length >= 2
          ? 'Signal Seeker'
          : 'Rookie Tracker';

  return (
    <div className="max-w-[430px] mx-auto h-dvh bg-[#0d0618] text-white relative overflow-hidden flex flex-col font-sans select-none shadow-2xl border-x border-purple-900/50">
      {/* TOP FLOATING GAME HUD */}
      <header className="z-20 px-3 pt-3 pb-2 bg-gradient-to-b from-[#0d0618] via-[#0d0618]/90 to-transparent flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 bg-[#1a0d2e]/90 border-2 border-purple-500/40 rounded-2xl px-2.5 py-1.5 shadow-lg">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-amber-400 flex items-center justify-center font-black text-xs text-black">
            L{level}
          </div>
          <div>
            <div className="text-[11px] font-extrabold text-amber-300 leading-tight">
              {rankTitle}
            </div>
            <div className="w-20 h-1.5 bg-purple-950 rounded-full overflow-hidden mt-0.5">
              <div
                className="h-full bg-gradient-to-r from-purple-400 to-amber-400"
                style={{ width: `${(xp % 250) / 2.5}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="bg-[#1a0d2e]/90 border border-amber-400/40 rounded-full px-2 py-1 text-[11px] font-bold flex items-center gap-1 text-amber-300">
            <Flame className="w-3.5 h-3.5" /> {streak}d
          </div>
          <button
            onClick={() => setConcertMode(!concertMode)}
            className={`px-2 py-1 rounded-full text-[11px] font-bold border transition ${
              concertMode
                ? 'bg-purple-600 border-amber-300 text-white shadow-[0_0_12px_#9b51e0]'
                : 'bg-[#1a0d2e] border-purple-700 text-purple-300'
            }`}
          >
            💜 Concert
          </button>
          <button
            onClick={() => {
              setMuted(!muted);
              if (!muted) audioRef.current?.pause();
            }}
            className="p-1.5 rounded-full bg-[#1a0d2e] border border-purple-700 text-purple-200"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="p-1.5 rounded-full bg-purple-600 border-b-2 border-purple-900 active:translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* CONCERT STADIUM RADIO MINI-PLAYER */}
      {concertMode && activeTab === 'map' && (
        <div className="z-20 mx-3 mb-1 bg-[#1e0f38]/95 border border-purple-400/50 rounded-2xl px-3 py-2 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2 overflow-hidden">
            <Music className="w-4 h-4 text-amber-300 shrink-0 animate-pulse" />
            <span className="text-xs font-bold truncate">
              ♪ {CONCERT_SONGS[songIdx].title}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void toggleRadio(songIdx)}
              className="p-1 bg-purple-600 rounded-full"
            >
              {isPlayingRadio ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              onClick={() =>
                void toggleRadio((songIdx + 1) % CONCERT_SONGS.length)
              }
              className="p-1 bg-purple-800 rounded-full"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowSetlist(!showSetlist)}
              className="text-[10px] font-bold bg-purple-900/80 px-2 py-1 rounded-lg border border-purple-500/40"
            >
              Setlist
            </button>
          </div>
        </div>
      )}

      {/* SETLIST DRAWER */}
      {showSetlist && (
        <div className="z-30 mx-3 mb-2 max-h-48 overflow-y-auto bg-[#160a2b] border border-purple-500/40 rounded-2xl p-2 space-y-1">
          {CONCERT_SONGS.map((s, idx) => (
            <button
              key={s.title}
              onClick={() => {
                void toggleRadio(idx);
                setShowSetlist(false);
              }}
              className={`w-full text-left text-xs px-2.5 py-1.5 rounded-xl flex justify-between ${
                idx === songIdx && isPlayingRadio
                  ? 'bg-purple-600 font-bold'
                  : 'hover:bg-purple-900/50 text-purple-200'
              }`}
            >
              <span>
                {idx + 1}. {s.title}
              </span>
              <span>▶</span>
            </button>
          ))}
        </div>
      )}

      {/* MAIN VIEWPORT */}
      <main className="flex-1 relative overflow-y-auto pb-24">
        {/* TAB 1: TREASURE HUNT RADAR MAP */}
        {activeTab === 'map' && (
          <div className="h-full flex flex-col items-center justify-between p-4 relative">
            {/* ARMY BOMB OCEAN STARS (CONCERT MODE) */}
            {concertMode && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {[...Array(24)].map((_, i) => (
                  <div
                    key={i}
                    className="absolute w-1.5 h-1.5 rounded-full bg-purple-300 animate-ping"
                    style={{
                      top: `${(i * 17) % 90}%`,
                      left: `${(i * 29) % 95}%`,
                      animationDuration: `${1.5 + (i % 3)}s`,
                      opacity: 0.6,
                    }}
                  />
                ))}
              </div>
            )}

            {/* RADAR VISUALIZER */}
            <div className="relative w-64 h-64 mt-2 flex items-center justify-center">
              <div
                className="absolute inset-0 rounded-full border-2 border-purple-500/30 animate-ping"
                style={{ animationDuration: '3s' }}
              />
              <div className="absolute inset-6 rounded-full border-2 border-purple-400/40" />
              <div className="absolute inset-14 rounded-full border-2 border-amber-400/50 bg-purple-900/20" />
              <div className="w-5 h-5 rounded-full bg-purple-400 shadow-[0_0_20px_#c084fc] z-10" />

              {/* MYSTERY PINS AROUND RADAR */}
              {characters.map((c, idx) => {
                const angle = (idx / characters.length) * Math.PI * 2;
                const dist = getDistanceMeters(
                  userPos.lat,
                  userPos.lng,
                  c.lat,
                  c.lng
                );
                const inRange = demoMode || dist <= 15;
                const radius = inRange ? 54 : 102;
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                const isCaught = caughtIds.includes(c.id);

                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedPin(c)}
                    style={{ transform: `translate(${x}px, ${y}px)` }}
                    className={`absolute z-20 w-10 h-10 rounded-full flex items-center justify-center font-black text-sm border-2 transition shadow-lg ${
                      isCaught
                        ? 'bg-emerald-900/90 border-emerald-400 text-emerald-200'
                        : inRange
                          ? 'bg-amber-400 border-white text-black animate-bounce shadow-[0_0_15px_#f5c542]'
                          : 'bg-purple-800 border-purple-300 text-white'
                    }`}
                  >
                    {isCaught ? '✓' : '?'}
                  </button>
                );
              })}
            </div>

            {/* DEMO MODE & SELECTED CLUE CARD */}
            <div className="w-full space-y-2 z-20">
              <div className="flex justify-between items-center bg-[#1a0d2e]/90 border border-purple-700/50 rounded-2xl px-3 py-2 text-xs">
                <span className="text-purple-200 font-semibold">
                  Caught: {caughtIds.length}/{characters.length}
                </span>
                <button
                  onClick={() => setDemoMode(!demoMode)}
                  className={`px-2.5 py-1 rounded-xl font-bold ${
                    demoMode
                      ? 'bg-amber-400 text-black'
                      : 'bg-purple-900 text-purple-200'
                  }`}
                >
                  {demoMode ? '🛋️ Couch Mode ON' : '📍 Live 15m GPS'}
                </button>
              </div>

              {selectedPin ? (
                <div className="bg-[#1a0d2e] border-2 border-purple-400/60 rounded-3xl p-4 shadow-2xl space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                        {caughtIds.includes(selectedPin.id)
                          ? selectedPin.stageName
                          : '❓ Mystery Signal'}
                      </span>
                      <p className="text-sm font-bold text-white mt-0.5">
                        "{selectedPin.clue}"
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedPin(null)}
                      className="p-1 text-purple-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-bold text-purple-300">
                      {demoMode
                        ? '✨ In Range (Demo)'
                        : `${getDistanceMeters(
                            userPos.lat,
                            userPos.lng,
                            selectedPin.lat,
                            selectedPin.lng
                          )}m away`}
                    </span>
                    <button
                      disabled={
                        !demoMode &&
                        getDistanceMeters(
                          userPos.lat,
                          userPos.lng,
                          selectedPin.lat,
                          selectedPin.lng
                        ) > 15
                      }
                      onClick={() => startEncounter(selectedPin)}
                      className="px-4 py-2 rounded-2xl bg-gradient-to-r from-purple-500 to-fuchsia-500 border-b-4 border-purple-900 font-extrabold text-xs active:translate-y-0.5 disabled:opacity-40"
                    >
                      Launch AR Catch 📸
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-center text-xs text-purple-300/80">
                  Tap any glowing <b className="text-amber-300">?</b> beacon on
                  the radar to inspect its treasure clue.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: HOLOGRAPHIC PHOTOCARD BINDER */}
        {activeTab === 'cards' && (
          <div className="p-4 space-y-4">
            {/* TEAM BADGES */}
            <div className="grid grid-cols-3 gap-2">
              {TEAMS.map((team) => {
                const unlocked = team.req.every((id) => caughtIds.includes(id));
                return (
                  <div
                    key={team.id}
                    className={`rounded-2xl p-2.5 text-center border-2 ${
                      unlocked
                        ? 'bg-gradient-to-b from-purple-700/80 to-amber-500/30 border-amber-300'
                        : 'bg-[#160a2b] border-purple-900/60 opacity-50'
                    }`}
                  >
                    <Award
                      className={`w-5 h-5 mx-auto mb-1 ${
                        unlocked ? 'text-amber-300' : 'text-purple-500'
                      }`}
                    />
                    <div className="text-[11px] font-extrabold">{team.name}</div>
                    <div className="text-[9px] text-purple-200">
                      {unlocked ? 'Unlocked!' : 'Locked'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2-COLUMN PHOTOCARD GRID */}
            <div className="grid grid-cols-2 gap-3">
              {characters.map((c) => {
                const isCaught = caughtIds.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className="bg-[#1a0d2e] border-2 border-purple-500/40 rounded-3xl overflow-hidden flex flex-col shadow-xl"
                  >
                    <div className="aspect-[3/4] relative bg-[#120722] flex items-center justify-center overflow-hidden">
                      {isCaught ? (
                        <img
                          src={c.photos[0]}
                          alt={c.stageName}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display =
                              'none';
                          }}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="text-center p-3">
                          <Lock className="w-7 h-7 mx-auto text-purple-500 mb-1" />
                          <span className="text-[10px] font-bold text-purple-400">
                            SIGNAL ENCRYPTED
                          </span>
                        </div>
                      )}
                      <button
                        onClick={() => setEditChar(c)}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white border border-white/20"
                        title="Edit Photos / Song"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-extrabold">
                          {isCaught ? c.stageName : '???'}
                        </div>
                        <div className="text-[10px] text-purple-300">
                          {c.photos.length} photo(s)
                        </div>
                      </div>
                      {isCaught && (
                        <button
                          onClick={() => {
                            setActiveChatChar(c);
                            setActiveTab('dms');
                          }}
                          className="p-1.5 rounded-xl bg-purple-600 border-b-2 border-purple-900"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: WEVERSE-STYLE DM INBOX */}
        {activeTab === 'dms' && !activeChatChar && (
          <div className="p-4 space-y-3">
            <div className="bg-[#1a0d2e] border border-purple-500/40 rounded-2xl p-3 flex items-center justify-between">
              <span className="text-xs font-bold text-purple-200">
                Your Fan Nickname:
              </span>
              <input
                value={fanNickname}
                onChange={(e) => setFanNickname(e.target.value)}
                className="bg-[#0d0618] border border-purple-600 rounded-xl px-2.5 py-1 text-xs font-bold w-32 text-right focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              {characters.filter((c) => caughtIds.includes(c.id)).length ===
                0 && (
                <p className="text-center text-xs text-purple-400 py-10">
                  Catch a character on the Radar to unlock their Weverse DM!
                </p>
              )}
              {characters
                .filter((c) => caughtIds.includes(c.id))
                .map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveChatChar(c)}
                    className="w-full bg-[#1a0d2e] border border-purple-500/30 rounded-2xl p-3 flex items-center gap-3 hover:border-purple-400"
                  >
                    <div className="relative w-11 h-11 rounded-full overflow-hidden bg-purple-800 shrink-0">
                      <img
                        src={c.photos[0]}
                        alt={c.stageName}
                        className="w-full h-full object-cover object-top"
                      />
                      <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#1a0d2e]" />
                    </div>
                    <div className="text-left flex-1">
                      <div className="text-sm font-extrabold">{c.stageName}</div>
                      <div className="text-[11px] text-purple-300">
                        Tap to open Weverse DM 💜
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* ACTIVE WEVERSE CHATROOM */}
        {activeTab === 'dms' && activeChatChar && (
          <WeverseChatView
            char={activeChatChar}
            fanNickname={fanNickname}
            onBack={() => setActiveChatChar(null)}
            onPlaySong={() => void playTrack(activeChatChar.songQuery, 7000)}
          />
        )}
      </main>

      {/* BOTTOM FLOATING POKEMON-GO STYLE ORBS */}
      <nav className="absolute bottom-4 left-0 right-0 z-20 flex items-center justify-center gap-6 pointer-events-none">
        <button
          onClick={() => {
            setActiveTab('map');
            setActiveChatChar(null);
          }}
          className={`pointer-events-auto w-12 h-12 rounded-full flex items-center justify-center border-2 shadow-xl transition ${
            activeTab === 'map'
              ? 'bg-purple-600 border-amber-300 scale-110'
              : 'bg-[#1a0d2e] border-purple-600'
          }`}
        >
          <Radar className="w-5 h-5" />
        </button>

        <button
          onClick={() => {
            const nextUncaught =
              characters.find((c) => !caughtIds.includes(c.id)) || characters[0];
            if (demoMode) startEncounter(nextUncaught);
            else setSelectedPin(nextUncaught);
          }}
          className="pointer-events-auto w-16 h-16 rounded-full bg-gradient-to-b from-purple-400 via-purple-600 to-indigo-900 border-4 border-amber-300 shadow-[0_0_25px_#9b51e0] flex items-center justify-center text-2xl active:scale-95 transition"
        >
          💜
        </button>

        <button
          onClick={() => {
            setActiveTab('cards');
            setActiveChatChar(null);
          }}
          className={`pointer-events-auto w-12 h-12 rounded-full flex items-center justify-center border-2 shadow-xl transition ${
            activeTab === 'cards'
              ? 'bg-purple-600 border-amber-300 scale-110'
              : 'bg-[#1a0d2e] border-purple-600'
          }`}
        >
          <Sparkles className="w-5 h-5" />
        </button>

        <button
          onClick={() => setActiveTab('dms')}
          className={`pointer-events-auto w-12 h-12 rounded-full flex items-center justify-center border-2 shadow-xl transition ${
            activeTab === 'dms'
              ? 'bg-purple-600 border-amber-300 scale-110'
              : 'bg-[#1a0d2e] border-purple-600'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
        </button>
      </nav>

      {/* AR CAMERA CATCH MODAL */}
      {arTarget && (
        <ARCameraModal
          target={arTarget.char}
          photo={arTarget.photo}
          targetBearing={arTarget.bearing}
          onClose={() => setArTarget(null)}
          onCaught={(bonus) => handleCatchSuccess(arTarget.char, bonus)}
        />
      )}

      {/* ADD CUSTOM CHARACTER MODAL */}
      {showAddModal && (
        <AddEditCharacterModal
          userPos={userPos}
          onClose={() => setShowAddModal(false)}
          onSave={(newChar) => {
            setCharacters((prev) => [...prev, newChar]);
            setShowAddModal(false);
          }}
        />
      )}

      {/* EDIT EXISTING CHARACTER PHOTOS / SONG MODAL */}
      {editChar && (
        <AddEditCharacterModal
          existing={editChar}
          userPos={userPos}
          onClose={() => setEditChar(null)}
          onSave={(updated) => {
            setCharacters((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            );
            setEditChar(null);
          }}
        />
      )}
    </div>
  );
}

// --- 4. AR CAMERA CATCH MODAL (360° COMPASS + TIMING RING + 3-SHAKE) ---
function ARCameraModal({
  target,
  photo,
  targetBearing,
  onClose,
  onCaught,
}: {
  target: Character;
  photo: string;
  targetBearing: number;
  onClose: () => void;
  onCaught: (xp: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [heading, setHeading] = useState(0);
  const [manualPan, setManualPan] = useState(0);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [phase, setPhase] = useState<'aim' | 'throwing' | 'shaking' | 'caught'>(
    'aim'
  );
  const [missMsg, setMissMsg] = useState('');
  const dragStartX = useRef<number | null>(null);

  // Start Camera
  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => {});
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [facingMode]);

  // Device Compass
  useEffect(() => {
    const handleOrientation = (e: DeviceOrientationEvent) => {
      const webkitHeading = (
        e as DeviceOrientationEvent & { webkitCompassHeading?: number }
      ).webkitCompassHeading;
      const h =
        webkitHeading ?? (e.alpha != null ? (360 - e.alpha) % 360 : null);
      if (h != null) setHeading(h);
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () =>
      window.removeEventListener('deviceorientation', handleOrientation);
  }, []);

  const effectiveHeading = (heading + manualPan + 360) % 360;
  const deltaAngle = ((targetBearing - effectiveHeading + 540) % 360) - 180;
  const inSight = Math.abs(deltaAngle) <= 24;
  const offsetX = (deltaAngle / 35) * 160;

  const throwBall = () => {
    if (phase !== 'aim') return;
    if (!inSight) {
      setMissMsg('Missed! Turn to center the character inside the ring!');
      setTimeout(() => setMissMsg(''), 1800);
      return;
    }
    setPhase('throwing');
    setTimeout(() => {
      setPhase('shaking');
      navigator.vibrate?.([100, 120, 100, 120, 200]);
      setTimeout(() => {
        setPhase('caught');
        onCaught(150);
      }, 1400);
    }, 550);
  };

  return (
    <div
      className="fixed inset-0 z-50 max-w-[430px] mx-auto bg-gradient-to-b from-[#16062b] to-[#080212] flex flex-col justify-between overflow-hidden"
      onPointerDown={(e) => {
        dragStartX.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (dragStartX.current !== null) {
          const dx = e.clientX - dragStartX.current;
          dragStartX.current = e.clientX;
          setManualPan((p) => (p - dx * 0.6 + 360) % 360);
        }
      }}
      onPointerUp={() => {
        dragStartX.current = null;
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover ${
          facingMode === 'user' ? 'scale-x-[-1]' : ''
        }`}
      />

      {/* TOP COMPASS HUD */}
      <div className="relative z-10 p-4 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent">
        <button
          onClick={onClose}
          className="p-2 rounded-full bg-black/60 border border-white/20"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="px-3 py-1 rounded-full bg-black/70 border border-purple-400/50 text-xs font-extrabold flex items-center gap-1.5">
          <Compass className="w-4 h-4 text-amber-300" />
          {inSight
            ? '✨ TARGET IN SIGHT!'
            : deltaAngle < 0
              ? `◀ Turn Left ${Math.abs(Math.round(deltaAngle))}°`
              : `Turn Right ${Math.round(deltaAngle)}° ▶`}
        </div>
        <button
          onClick={() =>
            setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
          }
          className="p-2 rounded-full bg-black/60 border border-white/20"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
      </div>

      {/* CENTER AR CHARACTER & 3D PORTAL */}
      <div className="relative z-10 flex-1 flex items-center justify-center pointer-events-none">
        {phase !== 'caught' && (
          <div
            style={{ transform: `translateX(${offsetX}px)` }}
            className="transition-transform duration-75 flex flex-col items-center"
          >
            <div
              className={`w-40 h-52 rounded-3xl overflow-hidden border-2 shadow-[0_0_30px_#9b51e0] relative ${
                inSight ? 'border-amber-300' : 'border-purple-400/60'
              } ${
                phase === 'shaking'
                  ? 'scale-0 opacity-0 transition-all duration-300'
                  : ''
              }`}
            >
              <img
                src={photo}
                alt={target.stageName}
                className="w-full h-full object-cover object-top"
              />
              {inSight && (
                <div className="absolute inset-4 rounded-full border-4 border-amber-300/80 animate-ping" />
              )}
            </div>
            {/* 3D GROUND PORTAL RING */}
            <div
              className="w-44 h-12 rounded-full border-4 border-purple-400 bg-purple-600/30 shadow-[0_0_25px_#c084fc] -mt-3"
              style={{ transform: 'perspective(400px) rotateX(68deg)' }}
            />
          </div>
        )}

        {phase === 'shaking' && (
          <div className="w-20 h-20 rounded-full bg-gradient-to-b from-purple-400 to-purple-900 border-4 border-amber-300 flex items-center justify-center text-3xl animate-bounce shadow-[0_0_35px_#f5c542]">
            💜
          </div>
        )}

        {phase === 'caught' && (
          <div className="pointer-events-auto bg-[#1a0d2e]/95 border-2 border-amber-300 rounded-3xl p-5 mx-6 text-center space-y-3 shadow-2xl">
            <div className="text-xs font-black text-amber-300 uppercase tracking-widest">
              ✨ EXCELLENT! +150 XP ✨
            </div>
            <img
              src={photo}
              alt={target.stageName}
              className="w-36 h-48 mx-auto rounded-2xl object-cover object-top border-2 border-purple-400"
            />
            <div className="text-lg font-black">{target.stageName} Caught!</div>
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-purple-500 to-amber-400 text-black font-black text-sm"
            >
              Collect Photocard
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM THROW CONTROLS */}
      {phase !== 'caught' && (
        <div className="relative z-10 pb-8 pt-4 flex flex-col items-center gap-2 bg-gradient-to-t from-black/80 to-transparent">
          {missMsg && (
            <div className="text-xs font-bold bg-rose-600/90 px-3 py-1 rounded-full">
              {missMsg}
            </div>
          )}
          <p className="text-[11px] text-purple-200/80">
            Turn phone or drag screen left/right to aim
          </p>
          <button
            onClick={throwBall}
            className={`w-20 h-20 rounded-full border-4 flex items-center justify-center text-3xl shadow-2xl transition active:scale-90 ${
              inSight
                ? 'bg-purple-600 border-amber-300 shadow-[0_0_30px_#f5c542]'
                : 'bg-purple-950/80 border-purple-500/40 opacity-70'
            }`}
          >
            💜
          </button>
        </div>
      )}
    </div>
  );
}

// --- 5. WEVERSE-STYLE CHATROOM COMPONENT ---
function WeverseChatView({
  char,
  fanNickname,
  onBack,
  onPlaySong,
}: {
  char: Character;
  fanNickname: string;
  onBack: () => void;
  onPlaySong: () => void;
}) {
  type Msg = {
    id: string;
    sender: 'user' | 'artist';
    text?: string;
    en?: string;
    photo?: string;
    isSong?: boolean;
    read?: boolean;
    translated?: boolean;
  };
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: 'init',
      sender: 'artist',
      text: (WEVERSE_REPLIES[char.id]?.[0]?.kr || `안녕 ${fanNickname}! 💜`).replace(
        '{user}',
        fanNickname
      ),
      en: (WEVERSE_REPLIES[char.id]?.[0]?.en || `Hello ${fanNickname}! 💜`).replace(
        '{user}',
        fanNickname
      ),
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  const sendMessage = (
    text: string,
    type: 'text' | 'selfie' | 'song' = 'text'
  ) => {
    if (!text.trim()) return;
    const msgId = String(Date.now());
    setMessages((prev) => [
      ...prev,
      { id: msgId, sender: 'user', text, read: false },
    ]);
    setInput('');

    setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, read: true } : m))
      );
      setTyping(true);
    }, 600);

    setTimeout(() => {
      setTyping(false);
      if (type === 'selfie') {
        const pic = char.photos[Math.floor(Math.random() * char.photos.length)];
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now()),
            sender: 'artist',
            photo: pic,
            text: `For ${fanNickname} 📸💜`,
          },
        ]);
      } else if (type === 'song') {
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now()),
            sender: 'artist',
            isSong: true,
            text: `Voice / Song Note • ${char.songQuery}`,
          },
        ]);
      } else {
        const pool = WEVERSE_REPLIES[char.id] || [
          {
            kr: `${fanNickname} 오늘도 화이팅! 💜`,
            en: `Fighting today ${fanNickname}! 💜`,
          },
        ];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now()),
            sender: 'artist',
            text: pick.kr.replace('{user}', fanNickname),
            en: pick.en.replace('{user}', fanNickname),
          },
        ]);
      }
    }, 1800);
  };

  return (
    <div className="h-full flex flex-col bg-[#110722]">
      <div className="px-3 py-2.5 bg-[#1a0d2e] border-b border-purple-800/60 flex items-center gap-2.5">
        <button onClick={onBack} className="p-1">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <img
          src={char.photos[0]}
          alt={char.stageName}
          className="w-9 h-9 rounded-full object-cover object-top"
        />
        <div>
          <div className="text-sm font-extrabold leading-tight">
            {char.stageName}
          </div>
          <div className="text-[10px] text-emerald-400 font-bold">
            ● Active now • 💜 1 Day Together
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${
              m.sender === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs ${
                m.sender === 'user'
                  ? 'bg-purple-600 text-white rounded-br-sm'
                  : 'bg-[#231240] text-purple-50 rounded-bl-sm border border-purple-500/30'
              }`}
            >
              {m.photo && (
                <img
                  src={m.photo}
                  alt="Selfie"
                  className="w-40 h-48 rounded-xl object-cover object-top mb-1.5"
                />
              )}
              {m.isSong ? (
                <button
                  onClick={onPlaySong}
                  className="flex items-center gap-2 font-bold text-amber-300"
                >
                  <Play className="w-4 h-4 fill-current" />{' '}
                  <span>▶ 0:06 ılıılıılı {m.text}</span>
                </button>
              ) : (
                <p>{m.text}</p>
              )}
              {m.en && m.translated && (
                <p className="mt-1.5 pt-1.5 border-t border-purple-400/30 text-amber-200 text-[11px]">
                  {m.en}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5 px-1">
              {m.sender === 'user' && !m.read && (
                <span className="text-[10px] font-black text-amber-300">1</span>
              )}
              {m.en && (
                <button
                  onClick={() =>
                    setMessages((prev) =>
                      prev.map((x) =>
                        x.id === m.id ? { ...x, translated: !x.translated } : x
                      )
                    )
                  }
                  className="text-[10px] font-bold text-purple-300 hover:text-amber-300"
                >
                  가/A {m.translated ? 'Hide' : 'Translate'}
                </button>
              )}
            </div>
          </div>
        ))}
        {typing && (
          <div className="text-[11px] text-purple-300 italic animate-pulse">
            {char.stageName} is typing...
          </div>
        )}
      </div>

      {/* QUICK REPLY PILLS */}
      <div className="px-3 py-1.5 flex gap-1.5 overflow-x-auto">
        <button
          onClick={() => sendMessage('Send a selfie 📸', 'selfie')}
          className="shrink-0 text-[11px] font-bold bg-[#231240] border border-purple-500/40 px-3 py-1 rounded-full"
        >
          Send a selfie 📸
        </button>
        <button
          onClick={() => sendMessage('Sing for me 🎶', 'song')}
          className="shrink-0 text-[11px] font-bold bg-[#231240] border border-purple-500/40 px-3 py-1 rounded-full"
        >
          Sing for me 🎶
        </button>
        <button
          onClick={() => sendMessage('Cheer me up 💜')}
          className="shrink-0 text-[11px] font-bold bg-[#231240] border border-purple-500/40 px-3 py-1 rounded-full"
        >
          Cheer me up 💜
        </button>
      </div>

      <div className="p-2.5 bg-[#1a0d2e] flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
          placeholder={`Message ${char.stageName}...`}
          className="flex-1 bg-[#0d0618] border border-purple-700 rounded-full px-3.5 py-2 text-xs focus:outline-none"
        />
        <button
          onClick={() => sendMessage(input)}
          className="p-2.5 rounded-full bg-purple-600"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// --- 6. ADD / EDIT CHARACTER MODAL (MULTI-PHOTO + SONG) ---
function AddEditCharacterModal({
  existing,
  userPos,
  onClose,
  onSave,
}: {
  existing?: Character;
  userPos: { lat: number; lng: number };
  onClose: () => void;
  onSave: (c: Character) => void;
}) {
  const [name, setName] = useState(existing?.stageName || '');
  const [clue, setClue] = useState(existing?.clue || '');
  const [songQuery, setSongQuery] = useState(existing?.songQuery || '');
  const [photos, setPhotos] = useState<string[]>(existing?.photos || []);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = () => {
    if (!name.trim()) return;
    onSave({
      id: existing?.id || `custom_${Date.now()}`,
      stageName: name,
      title: existing?.title || 'Custom Collectible',
      clue: clue || `${name} spotted nearby...`,
      lat: existing?.lat || userPos.lat,
      lng: existing?.lng || userPos.lng,
      photos: photos.length > 0 ? photos : ['/photos/jk.jpg'],
      songQuery: songQuery || 'Dynamite BTS',
      accentColor: existing?.accentColor || '#c084fc',
      quote: existing?.quote || 'Special collectible!',
      isCustom: existing ? existing.isCustom : true,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-[380px] bg-[#1a0d2e] border-2 border-purple-500 rounded-3xl p-4 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-black text-sm">
            {existing ? `Edit ${existing.stageName}` : 'Add Custom Character'}
          </h3>
          <button onClick={onClose}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Character Name"
          className="w-full bg-[#0d0618] border border-purple-700 rounded-xl px-3 py-2 text-xs"
        />
        <input
          value={clue}
          onChange={(e) => setClue(e.target.value)}
          placeholder="Treasure Hunt Clue"
          className="w-full bg-[#0d0618] border border-purple-700 rounded-xl px-3 py-2 text-xs"
        />
        <input
          value={songQuery}
          onChange={(e) => setSongQuery(e.target.value)}
          placeholder="Song Search (e.g. Dynamite BTS)"
          className="w-full bg-[#0d0618] border border-purple-700 rounded-xl px-3 py-2 text-xs"
        />

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-purple-300 block">
            Photos (Randomizes on AR Encounter):
          </label>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handlePhotoUpload}
            className="text-xs text-purple-200 w-full"
          />
          <div className="flex gap-1.5 overflow-x-auto pt-1">
            {photos.map((p, i) => (
              <img
                key={i}
                src={p}
                alt=""
                className="w-12 h-16 rounded-lg object-cover border border-purple-400 shrink-0"
              />
            ))}
          </div>
        </div>

        <button
          onClick={handleSubmit}
          className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-purple-500 to-amber-400 text-black font-black text-xs"
        >
          Save Character
        </button>
      </div>
    </div>
  );
}
