export interface ConcertSong {
  id: string;
  title: string;
  artist: string;
  searchQuery: string;
  localAudioPath?: string;
}

export const CONCERT_SONGS: ConcertSong[] = [
  {
    id: 'mikrokosmos',
    title: 'Mikrokosmos',
    artist: 'BTS',
    searchQuery: 'Mikrokosmos BTS',
    localAudioPath: '/audio/ot7.m4a',
  },
  {
    id: 'spring-day',
    title: 'Spring Day',
    artist: 'BTS',
    searchQuery: 'Spring Day BTS',
  },
  {
    id: 'magic-shop',
    title: 'Magic Shop',
    artist: 'BTS',
    searchQuery: 'Magic Shop BTS',
  },
  {
    id: 'dynamite',
    title: 'Dynamite',
    artist: 'BTS',
    searchQuery: 'Dynamite BTS',
  },
  {
    id: 'boy-with-luv',
    title: 'Boy With Luv',
    artist: 'BTS feat. Halsey',
    searchQuery: 'Boy With Luv BTS',
  },
  {
    id: 'butter',
    title: 'Butter',
    artist: 'BTS',
    searchQuery: 'Butter BTS',
  },
  {
    id: 'idol',
    title: 'IDOL',
    artist: 'BTS',
    searchQuery: 'IDOL BTS',
  },
  {
    id: 'fake-love',
    title: 'FAKE LOVE',
    artist: 'BTS',
    searchQuery: 'FAKE LOVE BTS',
  },
  {
    id: 'bst',
    title: 'Blood Sweat & Tears',
    artist: 'BTS',
    searchQuery: 'Blood Sweat Tears BTS',
  },
  {
    id: 'life-goes-on',
    title: 'Life Goes On',
    artist: 'BTS',
    searchQuery: 'Life Goes On BTS',
  },
  {
    id: 'run-bts',
    title: 'Run BTS',
    artist: 'BTS',
    searchQuery: 'Run BTS',
  },
  {
    id: 'ptd',
    title: 'Permission to Dance',
    artist: 'BTS',
    searchQuery: 'Permission to Dance BTS',
  },
  {
    id: 'seven',
    title: 'Seven',
    artist: 'Jung Kook',
    searchQuery: 'Seven Jungkook',
    localAudioPath: '/audio/jk.m4a',
  },
  {
    id: 'slow-dancing',
    title: 'Slow Dancing',
    artist: 'V',
    searchQuery: 'Slow Dancing V',
    localAudioPath: '/audio/thv.m4a',
  },
  {
    id: 'who',
    title: 'Who',
    artist: 'Jimin',
    searchQuery: 'Who Jimin',
    localAudioPath: '/audio/jimin.m4a',
  },
  {
    id: 'euphoria',
    title: 'Euphoria',
    artist: 'BTS',
    searchQuery: 'Euphoria BTS',
  },
  {
    id: 'the-astronaut',
    title: 'The Astronaut',
    artist: 'Jin',
    searchQuery: 'The Astronaut Jin',
    localAudioPath: '/audio/jin.m4a',
  },
  {
    id: 'haegeum',
    title: 'Haegeum',
    artist: 'Agust D',
    searchQuery: 'Haegeum Agust D',
    localAudioPath: '/audio/suga.m4a',
  },
  {
    id: 'wild-flower',
    title: 'Wild Flower',
    artist: 'RM',
    searchQuery: 'Wild Flower youjeen RM',
    localAudioPath: '/audio/rm.m4a',
  },
  {
    id: 'on-the-street',
    title: 'on the street',
    artist: 'j-hope',
    searchQuery: 'on the street j-hope',
    localAudioPath: '/audio/jhope.m4a',
  },
];
