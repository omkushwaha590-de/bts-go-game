import { BTS_MEMBERS, type BtsMember } from '../data/btsData';
import { CONCERT_SONGS } from '../data/concertSongs';
import { getLocalDateKey } from './dailySpawn';

const CHAT_STORAGE_KEY = 'army_radar_chat_v1';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'artist';
  speakerId?: string;
  speakerName?: string;
  text: string;
  translation?: string;
  photoUrl?: string;
  audioUrl?: string;
  audioTitle?: string;
  timestamp: string;
  read?: boolean;
}

export interface ChatThreadState {
  messages: ChatMessage[];
  pinnedIds: string[];
  customArtistName?: string;
  streakDays: number;
  lastChatDate: string | null;
  unreadCount: number;
}

export interface ChatStore {
  fanNickname: string;
  geminiApiKey: string;
  threads: Record<string, ChatThreadState>;
}

interface PersonaLine {
  text: string;
  translation?: string;
  topic?: 'selfie' | 'song' | 'cheer' | 'eat' | 'secret' | 'general';
}

const PERSONA_LINES: Record<string, PersonaLine[]> = {
  jk: [
    {
      text: '오늘도 고생했어 {user}! Let’s get it! 🐰💜',
      translation: 'You worked hard today too, {user}! Let’s get it!',
      topic: 'cheer',
    },
    {
      text: '{user}~ 방금 연습 끝나고 바나나우유 마시는 중 🍌',
      translation: '{user}~ Just finished practice and drinking banana milk.',
      topic: 'eat',
    },
    {
      text: '늦은 밤인데 {user} 아직 안 잤어? 노래 불러줄까? 🎤',
      translation: 'It’s late at night, {user}—still awake? Want me to sing for you?',
      topic: 'song',
    },
    {
      text: '복싱하고 와서 땀 엄청 났어 lol {user}도 스트레칭 꼭 해! 🥊',
      translation: 'Just got back from boxing and I’m sweating like crazy lol. Make sure to stretch too, {user}!',
      topic: 'general',
    },
    {
      text: '비밀인데... {user} 생각하면서 새벽에 흥얼거렸어 ✨',
      translation: 'It’s a secret... I was humming at dawn while thinking of {user}.',
      topic: 'secret',
    },
    {
      text: '우리 {user} 밥은 먹었어? 삼겹살 어때? 🥩',
      translation: 'Did my {user} eat yet? How about samgyeopsal?',
      topic: 'eat',
    },
    {
      text: '아포방포 {user} 💜 언제든 내 편이지?',
      translation: 'ARMY Forever Bangtan Forever, {user} 💜 You’re always on my side, right?',
      topic: 'cheer',
    },
    {
      text: '셀카 방금 찍었어! {user}만 보여주는 거야 📸',
      translation: 'Just took a selfie! Only showing this to {user}.',
      topic: 'selfie',
    },
    {
      text: '무대 위에서 {user} 목소리 들릴 때 제일 행복해 ✨',
      translation: 'I’m happiest when I hear {user}’s voice from the stage.',
      topic: 'general',
    },
    {
      text: '졸리면 얼른 자 {user}, 꿈에서 만나자 🌙🐰',
      translation: 'If you’re sleepy, go to sleep quickly {user}—let’s meet in our dreams.',
      topic: 'general',
    },
    {
      text: '오늘 날씨 좋더라 {user}, 산책하면서 내 노래 들어봐 🎧',
      translation: 'The weather was nice today {user}, listen to my song while taking a walk.',
      topic: 'song',
    },
    {
      text: '아무리 바빠도 {user} 응원 보면 힘 100% 충전돼 💪💜',
      translation: 'No matter how busy I am, seeing {user}’s support recharges me 100%.',
      topic: 'cheer',
    },
    {
      text: '라면 끓여 먹을까 말까... {user}가 골라줘 🍜',
      translation: 'Should I boil ramen or not... {user}, pick for me!',
      topic: 'eat',
    },
    {
      text: '다음 콘서트 때 {user} 맨 앞줄에 있을 거지? 약속! 🤙',
      translation: 'At the next concert, {user} is going to be in the front row, right? Promise!',
      topic: 'secret',
    },
    {
      text: '지금 기분 최고야! {user}도 오늘 하루 멋지게 보내자 ✨',
      translation: 'In the best mood right now! Let’s make today awesome too, {user}.',
      topic: 'cheer',
    },
  ],
  thv: [
    {
      text: '보라해 {user} 💜 Have a cozy, warm evening.',
      translation: 'I purple you, {user} 💜 Have a cozy, warm evening.',
      topic: 'cheer',
    },
    {
      text: '{user}, 재즈 레코드 틀어놓고 창밖 보는 중이에요 🎷✨',
      translation: '{user}, I have a jazz record spinning while looking out the window.',
      topic: 'song',
    },
    {
      text: '탄이 산책하고 왔어요 🐾 {user}도 오늘 하늘 봤어요?',
      translation: 'Just came back from walking Yeontan 🐾 Did {user} look at the sky today too?',
      topic: 'general',
    },
    {
      text: '오늘 찍은 필름 사진 느낌 어때요 {user}? 📷🐻',
      translation: 'How’s the vibe of the film photo I took today, {user}?',
      topic: 'selfie',
    },
    {
      text: '비밀 하나 알려줄까요 {user}? 요즘 새벽 공기가 너무 좋아요 🌙',
      translation: 'Want to know a secret, {user}? The dawn air lately feels so good.',
      topic: 'secret',
    },
    {
      text: '맛있는 거 꼭 챙겨 먹어요 {user}, 딸기 어때요? 🍓',
      translation: 'Make sure to eat something delicious, {user}—how about strawberries?',
      topic: 'eat',
    },
    {
      text: '{user} 오늘 하루 힘들었죠? 내가 크게 안아줄게요 🐻💜',
      translation: 'Today was tough, wasn’t it {user}? I’ll give you a big hug.',
      topic: 'cheer',
    },
    {
      text: 'Slow Dancing 들으면서 천천히 쉬어요 {user} 🎶',
      translation: 'Take a slow rest while listening to Slow Dancing, {user}.',
      topic: 'song',
    },
    {
      text: '우리 {user} 웃는 모습이 제일 예뻐요 😊✨',
      translation: 'My {user}’s smiling face is the prettiest.',
      topic: 'cheer',
    },
    {
      text: '요즘 빈티지 카메라에 푹 빠졌어요, {user} 찍어주고 싶다 📸',
      translation: 'Lately I’m obsessed with vintage cameras—I want to take a photo of {user}.',
      topic: 'selfie',
    },
    {
      text: '커피 대신 따뜻한 코코아 한 잔 어때요 {user}? ☕',
      translation: 'How about a warm cup of cocoa instead of coffee, {user}?',
      topic: 'eat',
    },
    {
      text: '좋은 꿈 꿔요 {user}. 내일도 보라해 💜',
      translation: 'Have sweet dreams, {user}. I purple you tomorrow too.',
      topic: 'general',
    },
    {
      text: '갤러리에서 그림 보다가 {user} 생각났어요 🎨',
      translation: 'I thought of {user} while looking at paintings at a gallery.',
      topic: 'secret',
    },
    {
      text: '조금 느려도 괜찮아요 {user}, 우리 속도로 걸어가요 🌿',
      translation: 'It’s okay to go a little slowly, {user}—let’s walk at our own pace.',
      topic: 'cheer',
    },
    {
      text: '오늘 밤 별이 진짜 많아요 {user} ⭐',
      translation: 'There are so many stars out tonight, {user}.',
      topic: 'general',
    },
  ],
  jimin: [
    {
      text: '밥 챙겨 먹었어요 {user}? Don’t catch a cold! 🐥💜',
      translation: 'Did you eat properly, {user}? Don’t catch a cold!',
      topic: 'eat',
    },
    {
      text: '연습실에서 안무 맞추다가 {user} 보고 싶어서 왔어요 💃✨',
      translation: 'Was practicing choreography and came by because I missed {user}.',
      topic: 'general',
    },
    {
      text: '{user}~ 오늘도 정말 잘했어요! 토닥토닥 🤍',
      translation: '{user}~ You did really great today too! Pat pat.',
      topic: 'cheer',
    },
    {
      text: '잠깐 쉬는 시간! {user}한테 셀카 선물 📸💜',
      translation: 'Quick break time! A selfie gift for {user}.',
      topic: 'selfie',
    },
    {
      text: '이 노래 {user}한테 꼭 들려주고 싶었어요 🎶',
      translation: 'I really wanted to let {user} hear this song.',
      topic: 'song',
    },
    {
      text: '비밀인데요... {user} 응원 댓글 다 읽고 웃었어요 🤫💛',
      translation: 'It’s a secret... I read all of {user}’s supportive comments and smiled.',
      topic: 'secret',
    },
    {
      text: '따뜻한 물 많이 마셔요 {user}! 목 조심해야 돼요 ☕',
      translation: 'Drink lots of warm water, {user}! You have to protect your throat.',
      topic: 'eat',
    },
    {
      text: '{user} 덕분에 무대가 항상 빛나요 ✨ 고마워요 정말로.',
      translation: 'Thanks to {user}, the stage always shines ✨ Thank you, truly.',
      topic: 'cheer',
    },
    {
      text: '지금 눈이 감기진 않죠 {user}? 오늘 밤엔 푹 자요 🌙',
      translation: 'You aren’t nodding off yet, {user}? Sleep deeply tonight.',
      topic: 'general',
    },
    {
      text: '떡볶이 먹고 싶다... {user}는 매운 거 좋아해요? 🌶️',
      translation: 'I’m craving tteokbokki... does {user} like spicy food?',
      topic: 'eat',
    },
    {
      text: '힘든 일 있으면 나한테 다 말해요 {user}, 내가 다 들어줄게요 💜',
      translation: 'If anything is hard, tell me everything {user}—I’ll listen to it all.',
      topic: 'cheer',
    },
    {
      text: 'MUSE 앨범 작업할 때 {user} 생각 많이 했어요 🎧',
      translation: 'I thought a lot about {user} while working on the MUSE album.',
      topic: 'song',
    },
    {
      text: '거울 보다가 {user} 생각나서 한 컷 찍었어요 📷',
      translation: 'Looked in the mirror, thought of {user}, and snapped a pic.',
      topic: 'selfie',
    },
    {
      text: '우리 오래오래 같이 걷기로 약속해요 {user} 🤙💜',
      translation: 'Let’s promise to walk together for a long, long time, {user}.',
      topic: 'secret',
    },
    {
      text: '항상 행복만 가득하길 바라요 {user}! 사랑해요 💜',
      translation: 'I hope you’re always filled only with happiness, {user}! Love you.',
      topic: 'cheer',
    },
  ],
  rm: [
    {
      text: '오늘도 남준잉 중이에요 🌿 {user}의 하루는 어땠나요?',
      translation: 'Namjooning today too 🌿 How was {user}’s day?',
      topic: 'general',
    },
    {
      text: '미술관 산책하다가 멋진 구절을 발견했어요, {user}에게 공유할게요 🎨',
      translation: 'Found a wonderful quote while walking at an art museum—sharing it with {user}.',
      topic: 'secret',
    },
    {
      text: '스스로를 믿어요 {user}. Speak yourself, always. 💙',
      translation: 'Believe in yourself, {user}. Speak yourself, always.',
      topic: 'cheer',
    },
    {
      text: '자전거 타고 한강 바람 쐬니까 머리가 맑아지네요 🚲 {user}도 산책 어때요?',
      translation: 'Riding a bike along the Han River clears my head 🚲 How about a walk too, {user}?',
      topic: 'general',
    },
    {
      text: '비 오는 날 듣기 좋은 트랙 하나 추천할게요 {user} 🎧',
      translation: 'Let me recommend a great track to listen to on a rainy day, {user}.',
      topic: 'song',
    },
    {
      text: '전시회 앞에서 한 장 찍어봤어요 {user} 📸',
      translation: 'Took a photo in front of the exhibition, {user}.',
      topic: 'selfie',
    },
    {
      text: '맛있는 냉면 한 그릇 먹었어요! {user}도 식사 거르지 마세요 🍜',
      translation: 'Had a delicious bowl of naengmyeon! Don’t skip meals either, {user}.',
      topic: 'eat',
    },
    {
      text: '가사 쓰다가 막힐 때마다 {user}의 편지를 떠올려요 ✍️',
      translation: 'Whenever I get stuck writing lyrics, I think of {user}’s letters.',
      topic: 'secret',
    },
    {
      text: '인생은 작은 계절들의 연속이니까, 오늘도 충분히 빛나요 {user} ✨',
      translation: 'Life is a series of small seasons, so you shine plenty today too, {user}.',
      topic: 'cheer',
    },
    {
      text: '최근에 읽은 책에서 {user}한테 꼭 해주고 싶은 말이 있었어요 📖',
      translation: 'In a book I read recently, there was something I really wanted to tell {user}.',
      topic: 'cheer',
    },
    {
      text: 'Wild Flower처럼 하늘 아래서 자유롭게 피어나길 {user} 🌸',
      translation: 'Hope you bloom freely under the sky like a Wild Flower, {user}.',
      topic: 'song',
    },
    {
      text: '카페에서 아메리카노 마시며 잠시 숨 돌리는 중 ☕',
      translation: 'Taking a breather at a cafe with an Americano.',
      topic: 'eat',
    },
    {
      text: '작은 화분 하나 키우기 시작했는데 이름 뭐가 좋을까요 {user}? 🌱',
      translation: 'Started growing a small potted plant—what should I name it, {user}?',
      topic: 'general',
    },
    {
      text: '우리가 함께 만든 시간들이 제일 큰 예술이에요 {user} 💜',
      translation: 'The time we’ve created together is the greatest art, {user}.',
      topic: 'cheer',
    },
    {
      text: '오늘 밤엔 걱정 내려놓고 푹 쉬어요 {user} 🌙',
      translation: 'Put down your worries tonight and rest well, {user}.',
      topic: 'general',
    },
  ],
  jin: [
    {
      text: '월드와이드 핸섬 진 등장! Did you eat well, {user}? ✨',
      translation: 'Worldwide Handsome Jin has arrived! Did you eat well, {user}?',
      topic: 'eat',
    },
    {
      text: '아재개그 하나 할까요 {user}? 세상에서 가장 빠른 새는? 눈 깜짝할 새! 하하하 😂',
      translation: 'Want a dad joke, {user}? What’s the fastest bird in the world? In the blink of an eye! Hahaha.',
      topic: 'cheer',
    },
    {
      text: '{user}의 하루가 내 얼굴만큼 빛나길 바라요! 덤으로 윙크 😉',
      translation: 'Hope {user}’s day shines as brightly as my face! Plus a bonus wink.',
      topic: 'cheer',
    },
    {
      text: '잘생긴 셀카 보냅니다 {user}, 저장 필수 📸✨',
      translation: 'Sending a handsome selfie, {user}—saving it is mandatory!',
      topic: 'selfie',
    },
    {
      text: '우주에서 {user}한테 보내는 시그널! The Astronaut 들어봐요 🚀🎶',
      translation: 'Sending a signal from space to {user}! Listen to The Astronaut.',
      topic: 'song',
    },
    {
      text: '오늘 저녁 메뉴는 김치찌개! {user}도 맛있는 거 먹었어요? 🍲',
      translation: 'Tonight’s dinner is kimchi jjigae! Did {user} eat something tasty too?',
      topic: 'eat',
    },
    {
      text: '게임 한 판 하려다가 {user} 보고 싶어서 잠깐 들어왔어요 🎮',
      translation: 'Was about to play a game but popped in because I missed {user}.',
      topic: 'general',
    },
    {
      text: '비밀인데... 아미 생각하면서 직접 요리 연습 중이에요 👨‍🍳',
      translation: 'It’s a secret... practicing cooking while thinking of ARMY.',
      topic: 'secret',
    },
    {
      text: '{user}! 피곤할 땐 어깨 쫙 펴고 웃어봐요, 진이 응원해요 💜',
      translation: '{user}! When you’re tired, straighten your shoulders and smile—Jin is cheering for you!',
      topic: 'cheer',
    },
    {
      text: '슈퍼 참치 챌린지 한 번 더 갈까요 {user}? 🐟🎶',
      translation: 'Should we do the Super Tuna challenge one more time, {user}?',
      topic: 'song',
    },
    {
      text: '오늘 거울 보면서 또 놀랐잖아요... 너무 멋있어서 😎',
      translation: 'Got surprised looking in the mirror again today... because I look so cool.',
      topic: 'general',
    },
    {
      text: '딸기 탕후루 맛있던데 {user} 먹어봤어요? 🍓',
      translation: 'Strawberry tanghulu was delicious—has {user} tried it?',
      topic: 'eat',
    },
    {
      text: '언제나 {user} 편에서 빛이 되어줄게요 🌟',
      translation: 'I will always stay by {user}’s side and be your light.',
      topic: 'cheer',
    },
    {
      text: '비밀 하나: 사실 아재개그 노트가 따로 있어요 🤫📓',
      translation: 'One secret: I actually have a separate notebook for dad jokes.',
      topic: 'secret',
    },
    {
      text: '오늘도 행복하게 보내요 {user}, 하트 뿅! 💜',
      translation: 'Have a happy day today too, {user}—heart pyong!',
      topic: 'general',
    },
  ],
  suga: [
    {
      text: '괜찮아, 잘하고 있어 {user}. Future’s gonna be okay. 🎹💜',
      translation: 'It’s okay, you’re doing great, {user}. Future’s gonna be okay.',
      topic: 'cheer',
    },
    {
      text: '작업실에서 비트 찍다가 잠깐 커피 마시는 중 ☕ {user}는 뭐 해요?',
      translation: 'Making beats in the studio and grabbing coffee ☕ What is {user} up to?',
      topic: 'general',
    },
    {
      text: '고양이처럼 조용히 쉬는 날도 필요한 법이에요 {user} 🐱',
      translation: 'Everyone needs quiet rest days like a cat too, {user}.',
      topic: 'cheer',
    },
    {
      text: '트랙 하나 새로 다듬고 있는데 {user}한테 먼저 들려줄게요 🎧🔥',
      translation: 'Polishing a new track—I’ll let {user} hear it first.',
      topic: 'song',
    },
    {
      text: '사진 잘 안 찍는데 {user}가 원하니까 한 장 📸',
      translation: 'I don’t usually take photos, but since {user} wants one, here you go.',
      topic: 'selfie',
    },
    {
      text: '귤 까먹으면서 드라마 보는 중 🍊 {user}도 밥 챙겨 먹어요.',
      translation: 'Eating tangerines while watching a drama 🍊 Make sure to eat too, {user}.',
      topic: 'eat',
    },
    {
      text: '비밀인데... 다음 투어 세트리스트 아이디어 벌써 메모해뒀어요 📝',
      translation: 'It’s a secret... I already jotted down setlist ideas for the next tour.',
      topic: 'secret',
    },
    {
      text: '너무 무리하지 마요 {user}. 건강이 1순위예요.',
      translation: 'Don’t overwork yourself, {user}. Health is priority #1.',
      topic: 'cheer',
    },
    {
      text: '해금 사운드 어때요 {user}? 속이 뻥 뚫리죠 🔥🎶',
      translation: 'How’s the Haegeum sound, {user}? Super refreshing, right?',
      topic: 'song',
    },
    {
      text: '오늘 점심은 뜨끈한 국밥 추천합니다 {user} 🍲',
      translation: 'For lunch today, I recommend hot gukbap, {user}.',
      topic: 'eat',
    },
    {
      text: '아무 말 안 해도 {user} 마음 다 알아요. 늘 고마워요 💜',
      translation: 'Even without saying a word, I know {user}’s heart. Always thankful.',
      topic: 'cheer',
    },
    {
      text: '기타 코드 연습하다가 손끝이 얼얼하네 🎸',
      translation: 'My fingertips are tingling from practicing guitar chords.',
      topic: 'general',
    },
    {
      text: '내일은 오늘보다 분명 더 나을 거예요 {user}. 믿어요.',
      translation: 'Tomorrow will definitely be better than today, {user}. Trust me.',
      topic: 'cheer',
    },
    {
      text: '작업실 조명을 보라색으로 바꿨어요 {user} 생각나서 💜',
      translation: 'Changed the studio lighting to purple because I thought of {user}.',
      topic: 'secret',
    },
    {
      text: '푹 자고 내일 또 봅시다 {user} 🌙',
      translation: 'Sleep deeply and let’s see each other again tomorrow, {user}.',
      topic: 'general',
    },
  ],
  jhope: [
    {
      text: 'I’m your hope, you’re my hope, {user}! ☀️🐿️💜',
      topic: 'cheer',
    },
    {
      text: '호비 등장이요! {user} 오늘 하루도 에너지 200% 채워줄게요 ✨',
      translation: 'Hobi has arrived! Filling {user}’s day with 200% energy too.',
      topic: 'cheer',
    },
    {
      text: '스트릿 댄스 연습하고 왔는데 리듬이 살아있네~ 🕺🔥',
      translation: 'Just got back from street dance practice and the rhythm is alive~',
      topic: 'general',
    },
    {
      text: '기분 전환에는 이 노래가 딱이죠 {user}! on the street 들으러 가자 🎧',
      translation: 'This song is perfect for lifting your mood, {user}! Let’s listen to on the street.',
      topic: 'song',
    },
    {
      text: '반짝반짝 호비 셀카 도착! {user} 웃어봐요 😊📸',
      translation: 'Sparkly Hobi selfie has arrived! Give me a smile, {user}.',
      topic: 'selfie',
    },
    {
      text: '달달한 디저트 먹으면서 당 충전했어요 🍰 {user}도 챙겨 먹었죠?',
      translation: 'Recharged with sweet dessert 🍰 {user} ate well too, right?',
      topic: 'eat',
    },
    {
      text: '비밀 하나! {user} 위해 새로운 춤 동작 연습하고 있어요 🤫✨',
      translation: 'One secret! Practicing a brand new dance move for {user}.',
      topic: 'secret',
    },
    {
      text: '어디에 있든 {user}는 내 햇살이에요 ☀️ 고마워요 항상!',
      translation: 'Wherever you are, {user} is my sunshine ☀️ Thank you always!',
      topic: 'cheer',
    },
    {
      text: '오늘 패션 코디 어때요 {user}? 🧢👟',
      translation: 'How’s today’s outfit, {user}?',
      topic: 'selfie',
    },
    {
      text: '아이스 아메리카노 한 잔 들고 산책 중~ 날씨가 호비처럼 맑아요 ☀️',
      translation: 'Walking with an iced Americano~ The weather is bright like Hobi.',
      topic: 'eat',
    },
    {
      text: '힘들 땐 언제든지 Hope World로 놀러 와요 {user} 🌈',
      translation: 'Whenever things get tough, come visit Hope World anytime, {user}.',
      topic: 'cheer',
    },
    {
      text: '마이크로코스모스처럼 우리 함께 반짝이자 {user} ✨🎶',
      translation: 'Let’s shine together like Mikrokosmos, {user}.',
      topic: 'song',
    },
    {
      text: '연습실 거울 앞에서 파이팅 외치고 있어요! {user}도 파이팅 💪',
      translation: 'Shouting fighting in front of the practice room mirror! Fighting {user} too!',
      topic: 'cheer',
    },
    {
      text: '비밀인데, 아미 응원 소리 들으면 무대 위에서 날아다닐 것 같아요 🦋',
      translation: 'Secret: hearing ARMY cheer makes me feel like I can fly on stage.',
      topic: 'secret',
    },
    {
      text: '오늘 밤도 행복한 꿈만 꿔요 {user}! 보라해 💜',
      translation: 'Dream only happy dreams tonight too, {user}! Borahae.',
      topic: 'general',
    },
  ],
};

function interpolateUser(text: string, fanNickname: string): string {
  const safeName = fanNickname.trim() || 'ARMY';
  return text.replace(/\{user\}/g, safeName);
}

export function loadChatStore(): ChatStore {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatStore;
      return {
        fanNickname: parsed.fanNickname || 'ARMY',
        geminiApiKey: parsed.geminiApiKey || '',
        threads: parsed.threads || {},
      };
    }
  } catch {
    // Ignore parse errors
  }
  return {
    fanNickname: 'ARMY',
    geminiApiKey: '',
    threads: {},
  };
}

export function saveChatStore(store: ChatStore): void {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function getOrCreateThread(
  store: ChatStore,
  chatId: string,
  member?: BtsMember
): ChatThreadState {
  const existing = store.threads[chatId];
  if (existing) return existing;

  const isOt7 = chatId === 'ot7';
  const greeting: ChatMessage = isOt7
    ? {
        id: `msg-init-${chatId}`,
        sender: 'artist',
        speakerId: 'rm',
        speakerName: 'RM',
        text: interpolateUser(
          '드디어 7명이 다 모였어요 {user}! Welcome to the OT7 Bangtan Room 💜',
          store.fanNickname
        ),
        translation: interpolateUser(
          'All 7 of us are finally gathered, {user}! Welcome to the OT7 Bangtan Room.',
          store.fanNickname
        ),
        timestamp: new Date().toISOString(),
      }
    : {
        id: `msg-init-${chatId}`,
        sender: 'artist',
        speakerId: member?.id,
        speakerName: member?.stageName,
        text: member?.isCustom
          ? interpolateUser(
              `Hey {user}! So happy you caught me on ARMY Radar! 💜`,
              store.fanNickname
            )
          : interpolateUser(
              PERSONA_LINES[chatId]?.[0]?.text ??
                'Hey {user}! Glad we connected here 💜',
              store.fanNickname
            ),
        translation: member?.isCustom
          ? undefined
          : PERSONA_LINES[chatId]?.[0]?.translation
            ? interpolateUser(
                PERSONA_LINES[chatId][0].translation!,
                store.fanNickname
              )
            : undefined,
        timestamp: new Date().toISOString(),
      };

  return {
    messages: [greeting],
    pinnedIds: [],
    streakDays: 1,
    lastChatDate: getLocalDateKey(),
    unreadCount: 1,
  };
}

export function computeUpdatedThreadStreak(
  thread: ChatThreadState
): Pick<ChatThreadState, 'streakDays' | 'lastChatDate'> {
  const today = getLocalDateKey();
  if (thread.lastChatDate === today) {
    return { streakDays: Math.max(1, thread.streakDays), lastChatDate: today };
  }

  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getLocalDateKey(yesterdayDate);

  if (thread.lastChatDate === yesterday) {
    return { streakDays: thread.streakDays + 1, lastChatDate: today };
  }
  return { streakDays: 1, lastChatDate: today };
}

export function hasAnyUnreadMessages(
  store: ChatStore,
  unlockedIds: string[]
): boolean {
  return unlockedIds.some((id) => (store.threads[id]?.unreadCount ?? 0) > 0);
}

function detectTopic(
  userText: string
): 'selfie' | 'song' | 'cheer' | 'eat' | 'secret' | 'general' {
  const lower = userText.toLowerCase();
  if (lower.includes('selfie') || lower.includes('photo') || lower.includes('pic')) {
    return 'selfie';
  }
  if (
    lower.includes('sing') ||
    lower.includes('song') ||
    lower.includes('music') ||
    lower.includes('rec')
  ) {
    return 'song';
  }
  if (
    lower.includes('cheer') ||
    lower.includes('sad') ||
    lower.includes('tired') ||
    lower.includes('hug')
  ) {
    return 'cheer';
  }
  if (
    lower.includes('eat') ||
    lower.includes('food') ||
    lower.includes('hungry') ||
    lower.includes('dinner') ||
    lower.includes('lunch')
  ) {
    return 'eat';
  }
  if (lower.includes('secret') || lower.includes('tell me')) {
    return 'secret';
  }
  return 'general';
}

function pickNonRepeatingLine(
  memberId: string,
  topic: PersonaLine['topic'],
  recentTexts: string[],
  fanNickname: string
): PersonaLine {
  const pool = PERSONA_LINES[memberId] ?? PERSONA_LINES.jk;
  const topicMatches = pool.filter(
    (l) => l.topic === topic && !recentTexts.includes(interpolateUser(l.text, fanNickname))
  );
  const candidates =
    topicMatches.length > 0
      ? topicMatches
      : pool.filter(
          (l) => !recentTexts.includes(interpolateUser(l.text, fanNickname))
        );
  const finalPool = candidates.length > 0 ? candidates : pool;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

async function resolveAudioForMember(member: BtsMember): Promise<{
  audioUrl: string;
  audioTitle: string;
}> {
  if (member.audioPath) {
    const matchedSong = CONCERT_SONGS.find(
      (s) => s.localAudioPath === member.audioPath
    );
    return {
      audioUrl: member.audioPath,
      audioTitle: matchedSong
        ? `${matchedSong.title} — ${matchedSong.artist}`
        : `${member.stageName} Voice / Solo Track`,
    };
  }

  const randomConcert =
    CONCERT_SONGS[Math.floor(Math.random() * CONCERT_SONGS.length)];
  if (randomConcert.localAudioPath) {
    return {
      audioUrl: randomConcert.localAudioPath,
      audioTitle: `${randomConcert.title} — ${randomConcert.artist}`,
    };
  }

  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(
        randomConcert.searchQuery
      )}&entity=song&limit=1`
    );
    const data = await res.json();
    const previewUrl = data?.results?.[0]?.previewUrl as string | undefined;
    if (previewUrl) {
      return {
        audioUrl: previewUrl,
        audioTitle: `${randomConcert.title} — ${randomConcert.artist}`,
      };
    }
  } catch {
    // Fallback below
  }

  return {
    audioUrl: '/audio/ot7.m4a',
    audioTitle: 'Mikrokosmos — BTS',
  };
}

async function tryGeminiReply(options: {
  apiKey: string;
  chatId: string;
  member?: BtsMember;
  userMessage: string;
  fanNickname: string;
}): Promise<Array<{ speakerId?: string; speakerName?: string; text: string; translation?: string }> | null> {
  if (!options.apiKey.trim()) return null;

  const isOt7 = options.chatId === 'ot7';
  const personaPrompt = isOt7
    ? `You are simulating the BTS OT7 group chat on Weverse DM talking to a fan named "${options.fanNickname}". Return a JSON array of 2 short replies from 2 different BTS members (choose from rm, jin, suga, jhope, jimin, thv, jk). Each item must be {"speakerId":"jk","speakerName":"Jungkook","text":"...","translation":"..."}. Include natural Korean + English if appropriate.`
    : `You are ${options.member?.stageName ?? 'a BTS member'} (${options.member?.title ?? ''}, clue: "${options.member?.clue ?? ''}") chatting on Weverse DM with a fan named "${options.fanNickname}". Reply warmly in character in 1-2 short sentences. Return JSON {"text":"...","translation":"..."} (put English translation only if text contains Korean, otherwise omit translation).`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        options.apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${personaPrompt}\n\nFan message: "${options.userMessage}"`,
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.85,
          },
        }),
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text as
      | string
      | undefined;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText);
    if (isOt7 && Array.isArray(parsed)) {
      return parsed.slice(0, 3).map((item) => ({
        speakerId: String(item.speakerId || 'jk'),
        speakerName: String(item.speakerName || 'BTS'),
        text: String(item.text || ''),
        translation: item.translation ? String(item.translation) : undefined,
      }));
    }
    if (!isOt7 && parsed && typeof parsed.text === 'string') {
      return [
        {
          speakerId: options.member?.id,
          speakerName: options.member?.stageName,
          text: parsed.text,
          translation: parsed.translation ? String(parsed.translation) : undefined,
        },
      ];
    }
  } catch {
    return null;
  }

  return null;
}

export async function generateCharacterReplies(options: {
  chatId: string;
  member?: BtsMember;
  userText: string;
  thread: ChatThreadState;
  fanNickname: string;
  geminiApiKey: string;
  photoPool: string[];
}): Promise<ChatMessage[]> {
  const {
    chatId,
    member,
    userText,
    thread,
    fanNickname,
    geminiApiKey,
    photoPool,
  } = options;

  const topic = detectTopic(userText);
  const recentArtistTexts = thread.messages
    .filter((m) => m.sender === 'artist')
    .slice(-6)
    .map((m) => m.text);

  // Rich media triggers (Selfie / Song Rec)
  const chosenSelfie =
    topic === 'selfie' && photoPool.length > 0
      ? photoPool[Math.floor(Math.random() * photoPool.length)]
      : undefined;

  const chosenAudio =
    topic === 'song' && member
      ? await resolveAudioForMember(member)
      : topic === 'song' && chatId === 'ot7'
        ? {
            audioUrl: '/audio/ot7.m4a',
            audioTitle: 'Mikrokosmos — BTS',
          }
        : undefined;

  // Try optional BYO Gemini API first for open-ended text replies
  if (geminiApiKey.trim()) {
    const aiReplies = await tryGeminiReply({
      apiKey: geminiApiKey,
      chatId,
      member,
      userMessage: userText,
      fanNickname,
    });
    if (aiReplies && aiReplies.length > 0) {
      return aiReplies.map((r, idx) => ({
        id: `msg-${Date.now()}-${idx}`,
        sender: 'artist',
        speakerId: r.speakerId,
        speakerName: r.speakerName,
        text: r.text,
        translation: r.translation,
        photoUrl: idx === 0 ? chosenSelfie : undefined,
        audioUrl: idx === 0 ? chosenAudio?.audioUrl : undefined,
        audioTitle: idx === 0 ? chosenAudio?.audioTitle : undefined,
        timestamp: new Date().toISOString(),
      }));
    }
  }

  // Built-In Persona Dialogue Engine (100% offline/free)
  if (chatId === 'ot7') {
    const shuffled = [...BTS_MEMBERS].sort(() => Math.random() - 0.5);
    const speakers = shuffled.slice(0, Math.random() < 0.45 ? 3 : 2);
    return speakers.map((spk, idx) => {
      const line = pickNonRepeatingLine(
        spk.id,
        topic,
        recentArtistTexts,
        fanNickname
      );
      return {
        id: `msg-${Date.now()}-${idx}`,
        sender: 'artist',
        speakerId: spk.id,
        speakerName: spk.stageName,
        text: interpolateUser(line.text, fanNickname),
        translation: line.translation
          ? interpolateUser(line.translation, fanNickname)
          : undefined,
        photoUrl: idx === 0 ? chosenSelfie : undefined,
        audioUrl: idx === 0 ? chosenAudio?.audioUrl : undefined,
        audioTitle: idx === 0 ? chosenAudio?.audioTitle : undefined,
        timestamp: new Date().toISOString(),
      };
    });
  }

  if (member?.isCustom) {
    const customResponses: PersonaLine[] = [
      {
        text: `Hey {user}! "${member.clue}" — glad you found me! ✨`,
        topic: 'general',
      },
      {
        text: `{user}, sending you huge purple energy today! 💜`,
        topic: 'cheer',
      },
      {
        text: `Look at this photo for you, {user}! 📸`,
        topic: 'selfie',
      },
      {
        text: `Listen to this track while hunting, {user}! 🎧`,
        topic: 'song',
      },
      {
        text: `Did you eat something delicious today, {user}? 🍜`,
        topic: 'eat',
      },
      {
        text: `Secret between us, {user}: you’re the best hunter out there! 🤫✨`,
        topic: 'secret',
      },
    ];
    const match =
      customResponses.find((c) => c.topic === topic) ??
      customResponses[Math.floor(Math.random() * customResponses.length)];

    return [
      {
        id: `msg-${Date.now()}`,
        sender: 'artist',
        speakerId: member.id,
        speakerName: member.stageName,
        text: interpolateUser(match.text, fanNickname),
        photoUrl: chosenSelfie,
        audioUrl: chosenAudio?.audioUrl,
        audioTitle: chosenAudio?.audioTitle,
        timestamp: new Date().toISOString(),
      },
    ];
  }

  const line = pickNonRepeatingLine(
    chatId,
    topic,
    recentArtistTexts,
    fanNickname
  );

  return [
    {
      id: `msg-${Date.now()}`,
      sender: 'artist',
      speakerId: member?.id ?? chatId,
      speakerName: member?.stageName,
      text: interpolateUser(line.text, fanNickname),
      translation: line.translation
        ? interpolateUser(line.translation, fanNickname)
        : undefined,
      photoUrl: chosenSelfie,
      audioUrl: chosenAudio?.audioUrl,
      audioTitle: chosenAudio?.audioTitle,
      timestamp: new Date().toISOString(),
    },
  ];
}
