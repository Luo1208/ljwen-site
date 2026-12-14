import { beijingDate } from '../lib/beijing';
export type StationId =
  | 'bench'
  | 'cipher'
  | 'overview'
  | 'monitor'
  | 'books'
  | 'journal'
  | 'folio'
  | 'host'
  | 'runners'
  | 'bib'
  | 'turntable'
  | 'window'
  | 'sticky'
  | 'photo-pb'
  | 'photo-osako'
  | 'photo-messi'
  | 'photo-vingegaard'
  | 'pinboard'
  | 'poster-gta6'
  | 'poster-reverie'
  | 'starry-night'
  | 'wall-clock'
  | 'photo-huashan'
  | 'trophy-alhilm'
  | 'trophy-ballon'
  | 'trophy-bike'
  | 'tomorrow-box';

export type MonitorDisplayMode = 'precision' | 'warm-paper';

export const LEFT_GALLERY_TOUR: readonly StationId[] = [
  'photo-pb',
  'photo-osako',
  'photo-messi',
  'photo-vingegaard',
  'pinboard',
] as const;

export const TROPHY_SHELF_TOUR: readonly StationId[] = [
  'trophy-alhilm',
  'trophy-ballon',
  'trophy-bike',
] as const;

export const RIGHT_GALLERY_TOUR: readonly StationId[] = [
  'photo-huashan',
  'starry-night',
  'wall-clock',
] as const;

export const ARTWORK_INSPECT_STATIONS: ReadonlySet<StationId> = new Set<StationId>([
  'runners',
  'bib',
  'photo-pb',
  'photo-osako',
  'photo-messi',
  'photo-vingegaard',
  'pinboard',
  'poster-gta6',
  'poster-reverie',
  'starry-night',
  'wall-clock',
  'photo-huashan',
  'trophy-alhilm',
  'trophy-ballon',
  'trophy-bike',
  'tomorrow-box',
]);

export const ALL_STATIONS: readonly StationId[] = [
  'overview',
  'bench',
  'cipher',
  'monitor',
  'books',
  'journal',
  'folio',
  'host',
  'runners',
  'bib',
  'turntable',
  'window',
  'sticky',
  'photo-pb',
  'photo-osako',
  'photo-messi',
  'photo-vingegaard',
  'pinboard',
  'poster-gta6',
  'poster-reverie',
  'starry-night',
  'wall-clock',
  'photo-huashan',
  'trophy-alhilm',
  'trophy-ballon',
  'trophy-bike',
  'tomorrow-box',
] as const;

export interface StickyTodoItem {
  id: string;
  text: string;
  done: boolean;
}

export const INITIAL_STICKY_TODOS: readonly StickyTodoItem[] = [
  { id: 'breakfast', text: 'eat breakfast', done: false },
  { id: 'lunch', text: 'eat lunch', done: false },
  { id: 'dinner', text: 'eat dinner', done: false },
];

export interface PinboardNoteSpec {
  id: string;
  meshName: string;
  kicker: string;
  isClue?: boolean;
}

export const PINBOARD_NOTES: readonly PinboardNoteSpec[] = [
  {
    id: 'pin-sub120',
    meshName: 'Pin_Sub120',
    kicker: '配速手卡 · SUB 1:20',
  },
  {
    id: 'pin-radio',
    meshName: 'Pin_Receipt',
    kicker: '对讲机 · 四号台',
    isClue: true,
  },
  {
    id: 'pin-ticket',
    meshName: 'Pin_Ticket',
    kicker: '纪念球票 · LUSAIL 18.12.2022',
  },
  {
    id: 'pin-climb',
    meshName: 'Pin_Todo',
    kicker: '赛段海拔速写 · Col du Galibier',
  },
  {
    id: 'pin-express',
    meshName: 'Pin_StarCard',
    kicker: '跨日邮局回执 · TOMORROW EXPRESS',
    isClue: true,
  },
  {
    id: 'pin-cipher',
    meshName: 'Pin_Quote',
    kicker: '书房密语纸签',
    isClue: true,
  },
];

export const SITE_INFO = {
  domain: 'ljwen.com',
  email: 'me@ljwen.com',
  github: 'https://github.com/Luo1208',
  avatar: '/textures/avatar.webp',
} as const;

export interface BookVolume {
  id: string;
  meshName: string;
  ch: number;
  code: string;
  title: string;
}

export const BOOK_VOLUMES: readonly BookVolume[] = [
  {
    id: 'book-01-profile',
    meshName: 'Hero_StackBook_3',
    ch: 1,
    code: '01',
    title: '档案',
  },
  {
    id: 'book-02-projects',
    meshName: 'Hero_StackBook_2',
    ch: 2,
    code: '02',
    title: '造物',
  },
  {
    id: 'book-03-notes',
    meshName: 'Hero_StackBook_1',
    ch: 3,
    code: '03',
    title: '手记',
  },
  {
    id: 'book-04-curation',
    meshName: 'Hero_StackBook_0',
    ch: 4,
    code: '04',
    title: '藏录',
  },
];

export const ABOUT_PROFILE = {
  greeting: 'Hi，我叫罗竣文',
  alias: '你也可以叫我空想先生。',
} as const;

export const COLOPHON_PALETTE = [
  { name: '暖棉纸底', hex: '#F3EFE6', token: '--paper-ground' },
  { name: '深炭墨字', hex: '#18191F', token: '--ink-primary' },
  { name: '朱砂赭石', hex: '#9C351E', token: '--accent-terracotta' },
  { name: '古铜细线', hex: '#7B5520', token: '--accent-brass' },
  { name: '普鲁士夜', hex: '#0C111A', token: '--night-ground' },
] as const;

export interface JournalSpread {
  index: number;
  folio: string;
  leftTitle: string;
  leftSub: string;
  leftBody: string[];
  rightTitle: string;
  rightMeta: string;
  rightBody: string[];
  isNowSlip?: boolean;
}

export const JOURNAL_SPREADS: readonly JournalSpread[] = [
  {
    index: 0,
    folio: 'NO. 042 · 桌边实验',
    leftTitle: '一首歌转几圈？',
    leftSub: '唱机旁的草稿',
    leftBody: [
      '点一下唱机的旋钮。等唱片转稳，盯着圆标上那个大写字母。',
      '字母转到正前方，按下秒表。再经过这里十次，刚好十八秒。',
      '一首三分钟的歌放完，它会转到哪儿？',
    ],
    rightTitle: '少听九秒',
    rightMeta: '33⅓ RPM',
    rightBody: [
      '三分钟，一百圈。字母又转回了正前方。',
      '换一首两分五十一秒的歌，从同一个位置开始，放完竟然也在正前方。',
      '两首歌差九秒，刚好差五圈。',
    ],
    isNowSlip: true,
  },
  {
    index: 1,
    folio: 'NO. 041 · 半程马拉松',
    leftTitle: '还差八十秒',
    leftSub: '从 1:21:19 到 1:19:59',
    leftBody: [
      '左墙上那张半马照片，成绩是 1:21:19。离跑进八十分钟，还差八十秒。',
      '想象一下，旁边有个跑 1:19:59 的人。两个人同时出发，一路匀速。',
      '过五公里，两人只差十九秒。等快的那个冲线，另一个人跑到哪儿了？',
    ],
    rightTitle: '还剩三百多米',
    rightMeta: 'BIB A1832',
    rightBody: [
      '按 1:21:19 的配速，八十秒能跑 346 米。',
      '要是终点设在操场上，一个人撞线时，另一个人才刚跑进最后一圈。',
    ],
  },
  {
    index: 2,
    folio: 'NO. 040 · 看球笔记',
    leftTitle: '这次别看球',
    leftSub: '角球回放',
    leftBody: [
      '角球开出来，前点一蹭，后点有人包抄，头球进了。回放里，门前两米，没人盯他。',
      '倒回去，停在角球开出前。进球的人旁边，站着几号？',
      '再放一遍，只看那个后卫。他是哪一步把人跟丢的？',
    ],
    rightTitle: '还有一种可能',
    rightMeta: 'REPLAY',
    rightBody: [
      '也许他守的是前点。',
      '把镜头拉远。要是人往后点跑，几个后卫却各自守着一块地方，那就得看他们怎么交接。',
      '他跑出第一个人的防区时，第二个人在看谁？',
    ],
  },
  {
    index: 3,
    folio: 'NO. 039 · 照片背面',
    leftTitle: '华山，日出前',
    leftSub: '边几上的相框',
    leftBody: [
      '拍日出有个麻烦。太阳没出来的时候，画面里最有意思的是等日出的人。等太阳一出来，镜头就全对着太阳了。',
      '相框里这张，留的是背影。',
    ],
    rightTitle: '如果多拍一张',
    rightMeta: 'CONTACT SHEET',
    rightBody: [
      '相机留在原地，等看日出的人转过身来，准备下山，再按一次快门。',
      '两张照片并排放。背影变成了正脸，阳光落在了人身上。',
    ],
  },
];

export interface VinylTrackManifestItem {
  id: string;
  side: string;
  title: string;
  zhTitle?: string;
  duration?: string;
  channels?: 1 | 2;
  trimDb?: number;
  rideDb?: readonly [seconds: number, db: number][];
  labelColor: string;
  labelAccent: string;
  synthStyle?: 'classical-piano' | 'lofi-jazz' | 'dark-synth-80s';
  audioUrl: string | null;
}

declare const __VINYL_TRACKS__: readonly VinylTrackManifestItem[];
export const DEFAULT_VINYL_TRACKS = __VINYL_TRACKS__;

/**
 * One Tomorrow Express note per calendar day in Beijing time.
 */
export const TOMORROW_FORTUNES: readonly string[] = [
  '明早去买面包，挑靠窗的那一排。你到的时候，那盘刚出炉。',
  '图书馆来信：你排了很久的那本书，明天下午就能借到了。',
  '明天坐公交，记得往左边看。街角那家店换招牌了，猫还在原来的位置。',
  '明天有个老朋友找你，开头是：“你还记不记得咱俩以前去过一家店……”',
  '明天傍晚，雨会停一刻钟。够去楼下买点好吃的。回来的时候大概得跑。',
  '明天骑车出门是顺风。难得的是，回来的时候风向也变了。',
  '明早楼下有只橘猫。它要是翻了个身，肚皮朝上，也先别伸手。',
  '明晚散步可以绕到河边。桥上的灯修好了。',
  '明天你赶到站台时，车门刚好打开。后排靠窗还有个空位。',
  '明早洗头的时候，你会想到昨晚那道题的另一种解法。',
  '明天下午三点，记得给阳台上晒的被子翻个面。傍晚收的时候，两面都是暖的。',
  '明天拆快递的时候，先别扔纸箱。里面还有个很小的信封。',
  '明天你会忽然想起一首很久没听的老歌，第一句旋律刚响起，雨就停了。',
  '明晚看球，中场休息时早点回来。下半场第一脚射门就进了。',
  '明天的晚霞来得早。吃饭时记得挑个靠西窗的位置。',
  '明早出门前，记得翻一翻上衣口袋。你找了好几天的那张车票就在里面。',
];

export function formatTodayKey(now = Date.now()): string {
  return beijingDate(now).toISOString().slice(0, 10);
}

export function getDailyTomorrowParcel(): {
  todayKey: string;
  tomorrow: { iso: string; display: string; weekday: string };
  parcelNo: string;
  message: string;
} {
  // A single clock sample keeps the key and waybill together across midnight.
  const now = Date.now();
  const todayKey = formatTodayKey(now);
  const tomorrow = formatTomorrowDate(now);
  let h = 2166136261;
  for (let i = 0; i < todayKey.length; i++) {
    h ^= todayKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = (h >>> 0) % TOMORROW_FORTUNES.length;
  return {
    todayKey,
    tomorrow,
    parcelNo: `TMW-${tomorrow.iso.replaceAll('-', '')}-LJWEN`,
    message: TOMORROW_FORTUNES[idx],
  };
}

const TOMORROW_SIGNED_PREFIX = 'ljwen.v2.tomorrow.signed.';

export function isTomorrowSignedToday(day = formatTodayKey()): boolean {
  try {
    return localStorage.getItem(TOMORROW_SIGNED_PREFIX + day) === '1';
  } catch {
    return false;
  }
}

export function markTomorrowSignedToday(day: string): void {
  try {
    localStorage.setItem(TOMORROW_SIGNED_PREFIX + day, '1');
  } catch {
    // ignore private-mode storage quota
  }
}

export function formatTomorrowDate(now = Date.now()): { iso: string; display: string; weekday: string } {
  const d = beijingDate(now);
  d.setUTCDate(d.getUTCDate() + 1);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const weeks = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  return {
    iso: `${y}-${m}-${day}`,
    display: `${y}.${m}.${day}`,
    weekday: weeks[d.getUTCDay()],
  };
}
