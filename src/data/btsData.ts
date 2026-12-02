export type CoreMemberId = 'jk' | 'thv' | 'jimin' | 'rm' | 'jin' | 'suga' | 'jhope';
export type MemberId = string;

export interface BtsMember {
  id: MemberId;
  stageName: string;
  title: string;
  clue: string;
  lat: number;
  lng: number;
  photoPath: string;
  audioPath: string;
  accentColor: string;
  quote: string;
  isCustom?: boolean;
}

export type TeamId = 'taekook' | 'maknae' | 'ot7';

export interface BtsTeam {
  id: TeamId;
  name: string;
  requiredIds: CoreMemberId[];
  teamAudioPath: string;
  rewardTitle: string;
  message: string;
}

export interface CaughtRecord {
  caughtAt: string;
}

export type CaughtMap = Record<string, CaughtRecord | undefined>;
export type CustomCoordsMap = Record<string, { lat: number; lng: number } | undefined>;

export const CATCH_RADIUS_METERS = 15;

// Default coordinates centered around Ahmedabad (23.0225, 72.5714)
export const BTS_MEMBERS: BtsMember[] = [
  {
    id: 'jk',
    stageName: 'Jungkook',
    title: 'Golden Maknae',
    clue: 'Golden aura & banana milk detected nearby...',
    lat: 23.0231,
    lng: 72.5720,
    photoPath: '/photos/jk.jpg',
    audioPath: '/audio/jk.m4a',
    accentColor: '#f5c542',
    quote: 'Living without passion is like being dead.',
  },
  {
    id: 'thv',
    stageName: 'V (THV)',
    title: 'Winter Bear',
    clue: 'Smooth jazz & soulful vibes around this spot...',
    lat: 23.0219,
    lng: 72.5724,
    photoPath: '/photos/thv.jpg',
    audioPath: '/audio/thv.m4a',
    accentColor: '#38bdf8',
    quote: 'I purple you. It means I will trust and love you for a long time.',
  },
  {
    id: 'jimin',
    stageName: 'Jimin',
    title: 'MUSE',
    clue: 'Graceful stage energy & sweet melody nearby...',
    lat: 23.0234,
    lng: 72.5707,
    photoPath: '/photos/jimin.jpg',
    audioPath: '/audio/jimin.m4a',
    accentColor: '#f472b6',
    quote: 'Go on your path, even if you live for a day.',
  },
  {
    id: 'rm',
    stageName: 'RM',
    title: 'Indigo Leader',
    clue: 'Art museum calm & lyrical wisdom close by...',
    lat: 23.0216,
    lng: 72.5704,
    photoPath: '/photos/rm.jpg',
    audioPath: '/audio/rm.m4a',
    accentColor: '#6366f1',
    quote: 'No matter who you are, where you’re from, speak yourself.',
  },
  {
    id: 'jin',
    stageName: 'Jin',
    title: 'Worldwide Handsome',
    clue: 'Astronaut signal & silver voice detected...',
    lat: 23.0241,
    lng: 72.5718,
    photoPath: '/photos/jin.jpg',
    audioPath: '/audio/jin.m4a',
    accentColor: '#fb7185',
    quote: 'Your presence can give happiness. I hope you remember that.',
  },
  {
    id: 'suga',
    stageName: 'Suga',
    title: 'Agust D',
    clue: 'Studio beats & fiery D-DAY energy nearby...',
    lat: 23.0209,
    lng: 72.5716,
    photoPath: '/photos/suga.jpg',
    audioPath: '/audio/suga.m4a',
    accentColor: '#a855f7',
    quote: 'Future’s gonna be okay. Everything will be alright.',
  },
  {
    id: 'jhope',
    stageName: 'J-Hope',
    title: 'Sunshine Hobi',
    clue: 'Bright street-dance rhythm & hope vibes...',
    lat: 23.0228,
    lng: 72.5733,
    photoPath: '/photos/jhope.jpg',
    audioPath: '/audio/jhope.m4a',
    accentColor: '#fb923c',
    quote: 'I’m your hope, you’re my hope, I’m J-Hope!',
  },
];

export const BTS_TEAMS: BtsTeam[] = [
  {
    id: 'taekook',
    name: 'Taekook (V & Jungkook)',
    requiredIds: ['thv', 'jk'],
    teamAudioPath: '/audio/taekook.m4a',
    rewardTitle: 'Golden Soulmates Duo Card',
    message: 'V and Jungkook have reunited on your radar! Double the vocals, double the magic.',
  },
  {
    id: 'maknae',
    name: 'Maknae Line (Jimin, V & Jungkook)',
    requiredIds: ['jimin', 'thv', 'jk'],
    teamAudioPath: '/audio/maknae.m4a',
    rewardTitle: 'Triple Threat Stage Pass',
    message: 'The unstoppable Maknae Line is complete! Stage charisma levels are off the charts.',
  },
  {
    id: 'ot7',
    name: 'OT7 (Complete BTS)',
    requiredIds: ['rm', 'jin', 'suga', 'jhope', 'jimin', 'thv', 'jk'],
    teamAudioPath: '/audio/ot7.m4a',
    rewardTitle: 'Borahae VIP Finale',
    message: 'All 7 members found! Borahae forever — thank you for walking this ARMY Radar adventure together! 💜✨',
  },
];
