import type {
  AvatarAccessory,
  Booth,
  BoothThemeId,
  QuickEmoji,
  VenueThemeId,
} from '@/types';

export const EVENT_CONFIG = {
  id: 'supabase-builder-day-sg',
  slug: 'supabase-builder-day-sg',
  name: 'Supabase Builder Day · Singapore',
  venue: 'Lorong AI @ One-North',
  sponsors: ['Supabase', 'Codex', 'Stripe'] as const,
  accessMode: 'open' as const,
  officialUrl: 'https://supabase.com/builderday/city/singapore',
  introEn:
    'A high-energy AI & Postgres builder sprint in Singapore at Lorong AI @ One-North, co-hosted with Supabase, Codex, and Stripe. Ship a live prototype, claim your pixel expo booth, gather cheers, and keep your project card forever.',
  introZh:
    '在新加坡 Lorong AI @ One-North 举办的高能 AI × Postgres 黑客松专场（Supabase、Codex 与 Stripe 联合支持）。现场打造可用原型、认领像素展台展示作品、收获点赞互动，并永久留存你的数字展台名片。',
};

export const WORLD_WIDTH = 1440;
export const WORLD_HEIGHT = 1120;

export const STAGE_RECT = {
  x: 340,
  y: 36,
  w: 760,
  h: 176,
};

export const LOBBY_SPAWN = {
  x: WORLD_WIDTH / 2,
  y: 310,
};

export const BOOTH_ROWS = 4;
export const MIN_BOOTH_ROWS = 4;
export const BOOTH_COLS = 6;
export const TOTAL_BOOTHS = BOOTH_ROWS * BOOTH_COLS;

const GRID_START_X = 110;
const GRID_START_Y = 390;
const BOOTH_W = 186;
const BOOTH_H = 136;
const BOOTH_GAP_X = 24;
const BOOTH_GAP_Y = 34;

/**
 * Dynamically expands the expo grid in full rows of 6 so there is always
 * at least one open row available — supports 100+ projects seamlessly.
 */
export function getDynamicBoothCount(booths: Pick<Booth, 'slotIndex'>[]): number {
  const maxSlot = booths.reduce((max, b) => Math.max(max, b.slotIndex), -1);
  const highestIndex = Math.max(maxSlot, booths.length - 1);
  // Keep at least 1 extra row (6 open slots) beyond the highest occupied/counted slot
  const rowsNeeded = Math.max(
    MIN_BOOTH_ROWS,
    Math.floor(highestIndex / BOOTH_COLS) + 2
  );
  return rowsNeeded * BOOTH_COLS;
}

export function getWorldHeight(totalBooths: number): number {
  const rows = Math.max(MIN_BOOTH_ROWS, Math.ceil(totalBooths / BOOTH_COLS));
  return Math.max(
    WORLD_HEIGHT,
    GRID_START_Y + rows * (BOOTH_H + BOOTH_GAP_Y) + 140
  );
}

export interface BoothRect {
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
  standX: number;
  standY: number;
}

export function getBoothRect(slotIndex: number): BoothRect {
  const safeIndex = Math.max(0, slotIndex);
  const row = Math.floor(safeIndex / BOOTH_COLS);
  const col = safeIndex % BOOTH_COLS;
  const x = GRID_START_X + col * (BOOTH_W + BOOTH_GAP_X);
  const y = GRID_START_Y + row * (BOOTH_H + BOOTH_GAP_Y);
  return {
    x,
    y,
    w: BOOTH_W,
    h: BOOTH_H,
    centerX: x + BOOTH_W / 2,
    centerY: y + BOOTH_H / 2,
    standX: x + 28,
    standY: y + BOOTH_H + 14,
  };
}

export interface BoothThemePalette {
  id: BoothThemeId;
  labelEn: string;
  labelZh: string;
  primary: string;
  secondary: string;
  bg: string;
  border: string;
  glow: string;
}

export interface VenueThemeSpec {
  id: VenueThemeId;
  labelEn: string;
  labelZh: string;
  isLight: boolean;
  swatch: string;
  floorBg: string;
  gridColor: string;
  plazaBg: string;
  plazaBorder: string;
  stageBg: string;
  stageBorder: string;
  stageText: string;
  stageSubtext: string;
  boothCardBg: string;
  boothTitleColor: string;
  boothSubColor: string;
  emptySlotBg: string;
  emptySlotBorder: string;
  emptySlotText: string;
}

export const VENUE_THEMES: Record<VenueThemeId, VenueThemeSpec> = {
  'neon-geek': {
    id: 'neon-geek',
    labelEn: 'Neon Geek',
    labelZh: '极客霓虹',
    isLight: false,
    swatch: '#22c55e',
    floorBg: '#090d12',
    gridColor: 'rgba(34, 197, 94, 0.08)',
    plazaBg: 'rgba(15, 23, 42, 0.55)',
    plazaBorder: 'rgba(34, 197, 94, 0.25)',
    stageBg: '#0b1320',
    stageBorder: '#22c55e',
    stageText: '#f8fafc',
    stageSubtext: '#86efac',
    boothCardBg: '#0f172a',
    boothTitleColor: '#f8fafc',
    boothSubColor: '#94a3b8',
    emptySlotBg: 'rgba(15, 23, 42, 0.45)',
    emptySlotBorder: 'rgba(34, 197, 94, 0.45)',
    emptySlotText: '#86efac',
  },
  'warm-daylight': {
    id: 'warm-daylight',
    labelEn: 'Warm Daylight',
    labelZh: '暖阳展厅',
    isLight: true,
    swatch: '#f59e0b',
    floorBg: '#f4efe6',
    gridColor: 'rgba(120, 102, 82, 0.12)',
    plazaBg: 'rgba(255, 250, 240, 0.85)',
    plazaBorder: 'rgba(180, 145, 100, 0.45)',
    stageBg: '#fffaf0',
    stageBorder: '#d97706',
    stageText: '#1c1917',
    stageSubtext: '#b45309',
    boothCardBg: '#ffffff',
    boothTitleColor: '#1c1917',
    boothSubColor: '#57534e',
    emptySlotBg: 'rgba(255, 255, 255, 0.72)',
    emptySlotBorder: 'rgba(180, 145, 100, 0.65)',
    emptySlotText: '#92400e',
  },
  'retro-pastel': {
    id: 'retro-pastel',
    labelEn: 'Cozy Dusk',
    labelZh: '柔和暮色',
    isLight: false,
    swatch: '#818cf8',
    floorBg: '#161b2e',
    gridColor: 'rgba(148, 163, 224, 0.1)',
    plazaBg: 'rgba(30, 38, 66, 0.65)',
    plazaBorder: 'rgba(129, 140, 248, 0.35)',
    stageBg: '#1e2542',
    stageBorder: '#818cf8',
    stageText: '#f1f5f9',
    stageSubtext: '#c7d2fe',
    boothCardBg: '#1e2640',
    boothTitleColor: '#f8fafc',
    boothSubColor: '#cbd5e1',
    emptySlotBg: 'rgba(30, 38, 66, 0.55)',
    emptySlotBorder: 'rgba(129, 140, 248, 0.5)',
    emptySlotText: '#c7d2fe',
  },
};

export const BOOTH_THEMES: Record<BoothThemeId, BoothThemePalette> = {
  'hacker-green': {
    id: 'hacker-green',
    labelEn: 'Hacker Green',
    labelZh: '黑客绿',
    primary: '#22c55e',
    secondary: '#86efac',
    bg: '#091f14',
    border: '#22c55e',
    glow: 'rgba(34, 197, 94, 0.35)',
  },
  'fintech-purple': {
    id: 'fintech-purple',
    labelEn: 'Fintech Purple',
    labelZh: '金融紫',
    primary: '#a855f7',
    secondary: '#d8b4fe',
    bg: '#190d29',
    border: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.35)',
  },
  'cyber-orange': {
    id: 'cyber-orange',
    labelEn: 'Cyber Orange',
    labelZh: '赛博橙',
    primary: '#f97316',
    secondary: '#fdba74',
    bg: '#241206',
    border: '#f97316',
    glow: 'rgba(249, 115, 22, 0.35)',
  },
  'neon-pink': {
    id: 'neon-pink',
    labelEn: 'Neon Pink',
    labelZh: '霓虹粉',
    primary: '#ec4899',
    secondary: '#f9a8d4',
    bg: '#260b1b',
    border: '#ec4899',
    glow: 'rgba(236, 72, 153, 0.35)',
  },
};

export const SKIN_PALETTE = [
  '#ffdbac',
  '#f1c27d',
  '#e0ac69',
  '#c68642',
  '#8d5524',
  '#5c3824',
];

export const HAIR_PALETTE = [
  '#0f172a',
  '#3b2314',
  '#78350f',
  '#facc15',
  '#f97316',
  '#ec4899',
  '#38bdf8',
  '#e2e8f0',
];

export const HOODIE_PALETTE = [
  '#22c55e',
  '#0ea5e9',
  '#a855f7',
  '#f97316',
  '#ec4899',
  '#ef4444',
  '#eab308',
  '#334155',
];

export const ACCESSORIES: { id: AvatarAccessory; labelEn: string; labelZh: string }[] = [
  { id: 'none', labelEn: 'None', labelZh: '无配饰' },
  { id: 'glasses', labelEn: 'Geek Glasses', labelZh: '极客眼镜' },
  { id: 'cap', labelEn: 'Hacker Cap', labelZh: '鸭舌帽' },
  { id: 'headphones', labelEn: 'Headphones', labelZh: '头戴耳机' },
  { id: 'crown', labelEn: 'Pixel Crown', labelZh: '像素皇冠' },
];

export const QUICK_EMOJIS: QuickEmoji[] = ['🔥', '🚀', '🤯', '💚', '👏'];

const NOW_ISO = '2026-12-10T11:00:00.000Z';

function makeDemoPosterSvg(
  title: string,
  subtitle: string,
  accent: string,
  bg: string,
  badge: string
): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg}"/><stop offset="100%" stop-color="#05080f"/></linearGradient></defs><rect width="960" height="540" fill="url(#g)"/><rect x="32" y="32" width="896" height="476" rx="22" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="3"/><rect x="64" y="68" width="176" height="34" rx="17" fill="${accent}" fill-opacity="0.18" stroke="${accent}"/><text x="152" y="90" text-anchor="middle" font-family="monospace" font-size="16" font-weight="bold" fill="${accent}">${esc(badge)}</text><text x="64" y="196" font-family="system-ui, sans-serif" font-size="48" font-weight="800" fill="#f8fafc">${esc(title)}</text><text x="64" y="256" font-family="system-ui, sans-serif" font-size="24" fill="#cbd5e1">${esc(subtitle)}</text><rect x="64" y="320" width="260" height="130" rx="14" fill="#0f172a" stroke="${accent}" stroke-opacity="0.5"/><rect x="350" y="320" width="260" height="130" rx="14" fill="#0f172a" stroke="${accent}" stroke-opacity="0.35"/><rect x="636" y="320" width="260" height="130" rx="14" fill="#0f172a" stroke="${accent}" stroke-opacity="0.35"/><circle cx="106" cy="366" r="18" fill="${accent}"/><rect x="138" y="354" width="150" height="12" rx="6" fill="#e2e8f0" fill-opacity="0.8"/><rect x="138" y="376" width="110" height="10" rx="5" fill="#94a3b8" fill-opacity="0.6"/><rect x="90" y="408" width="206" height="18" rx="6" fill="${accent}" fill-opacity="0.22"/><circle cx="392" cy="366" r="18" fill="#38bdf8"/><rect x="424" y="354" width="150" height="12" rx="6" fill="#e2e8f0" fill-opacity="0.8"/><rect x="424" y="376" width="110" height="10" rx="5" fill="#94a3b8" fill-opacity="0.6"/><rect x="376" y="408" width="206" height="18" rx="6" fill="#38bdf8" fill-opacity="0.22"/><circle cx="678" cy="366" r="18" fill="#facc15"/><rect x="710" y="354" width="150" height="12" rx="6" fill="#e2e8f0" fill-opacity="0.8"/><rect x="710" y="376" width="110" height="10" rx="5" fill="#94a3b8" fill-opacity="0.6"/><rect x="662" y="408" width="206" height="18" rx="6" fill="#facc15" fill-opacity="0.22"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SEED_DEMO_BOOTHS: Booth[] = [
  {
    id: 'demo-hackervally',
    eventId: EVENT_CONFIG.id,
    slotIndex: 0,
    ownerGuestId: 'demo-host-1',
    ownerName: 'Lorong Host',
    ownerEmail: 'host@lorong.ai',
    ownerSocial: '@lorong_ai',
    ownerWebsite: 'https://lorong.ai',
    ownerAvatar: {
      skinColor: '#f1c27d',
      hairColor: '#0f172a',
      hoodieColor: '#22c55e',
      accessory: 'glasses',
    },
    projectName: 'Lorong AI Welcome',
    tagline:
      'Welcome guide booth for Supabase Builder Day Singapore @ Lorong AI.',
    tags: ['Guide', 'Lorong AI', 'Singapore'],
    demoUrl: 'https://supabase.com/builderday/city/singapore',
    websiteUrl: 'https://lorong.ai',
    theme: 'hacker-green',
    likesCount: 18,
    isDemo: true,
    highlights: [
      'Multiplayer 2D pixel expo hall with instant Supabase Realtime sync',
      'Camera photo-to-pixel avatar generator with on-device privacy',
      'Permanent shareable project showcase cards for every team',
    ],
    media: [
      {
        id: 'hv-m1',
        type: 'image',
        url: makeDemoPosterSvg(
          'HackerVally Pixel Expo',
          'Walk around, meet builders, and explore 100+ live demos',
          '#22c55e',
          '#091f14',
          'LIVE VENUE'
        ),
        caption: 'Interactive 2D Hackathon Floor & Main Stage',
      },
      {
        id: 'hv-m2',
        type: 'image',
        url: makeDemoPosterSvg(
          'Photo-to-Pixel Avatar',
          'Snap a selfie or customize your blocky builder persona in 3 seconds',
          '#38bdf8',
          '#0f172a',
          'AVATAR STUDIO'
        ),
        caption: 'On-Device Camera & Manual Avatar Builder',
      },
    ],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'demo-supapulse',
    eventId: EVENT_CONFIG.id,
    slotIndex: 1,
    ownerGuestId: 'demo-host-2',
    ownerName: 'SupaBot#01',
    ownerEmail: 'builders@supabase.io',
    ownerSocial: '@supabase',
    ownerAvatar: {
      skinColor: '#ffdbac',
      hairColor: '#f97316',
      hoodieColor: '#0ea5e9',
      accessory: 'headphones',
    },
    projectName: 'SupaPulse Realtime',
    tagline:
      'Sub-50ms Postgres change-data-capture telemetry for distributed edge apps.',
    tags: ['Supabase', 'Realtime', 'Postgres'],
    demoUrl: 'https://supabase.com/realtime',
    theme: 'cyber-orange',
    likesCount: 14,
    isDemo: true,
    highlights: [
      'Sub-50ms global WebSocket fanout from Postgres WAL',
      'Presence & ephemeral broadcast channels with zero setup',
      'Live latency heatmap across Singapore & ASEAN regions',
    ],
    media: [
      {
        id: 'sp-m1',
        type: 'image',
        url: makeDemoPosterSvg(
          'SupaPulse Telemetry',
          'Real-time Postgres CDC stream & edge presence inspector',
          '#f97316',
          '#241206',
          'REALTIME CDC'
        ),
        caption: 'Live Channel & Latency Stream',
      },
      {
        id: 'sp-m2',
        type: 'image',
        url: makeDemoPosterSvg(
          'Zero-Config RLS Guard',
          'Inspect row-level security policies & active WebSocket peers',
          '#facc15',
          '#1c1306',
          'EDGE MONITOR'
        ),
        caption: 'Security & Peer Health Overview',
      },
    ],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'demo-codex-pilot',
    eventId: EVENT_CONFIG.id,
    slotIndex: 2,
    ownerGuestId: 'demo-host-3',
    ownerName: 'CodexRunner',
    ownerEmail: 'codex-sg@openai.com',
    ownerSocial: '@OpenAIDevs',
    ownerAvatar: {
      skinColor: '#c68642',
      hairColor: '#0f172a',
      hoodieColor: '#a855f7',
      accessory: 'cap',
    },
    projectName: 'Codex Pair Pilot',
    tagline:
      'Autonomous spec-to-PR coding agent tuned for 90-minute hackathon sprints.',
    tags: ['Codex', 'Agents', 'DevTools'],
    demoUrl: 'https://openai.com/codex',
    theme: 'fintech-purple',
    likesCount: 11,
    isDemo: true,
    highlights: [
      'Parallel sub-agent execution with strict file ownership',
      'Automated TypeScript & build guardrails before every push',
      'Interactive PR diff & spec traceability in seconds',
    ],
    media: [
      {
        id: 'cp-m1',
        type: 'image',
        url: makeDemoPosterSvg(
          'Codex Pair Pilot',
          'Spec-to-PR multi-agent sprint runner for builders',
          '#a855f7',
          '#190d29',
          'AI AGENT'
        ),
        caption: 'Multi-Agent Sprint Orchestrator',
      },
    ],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'demo-stripe-split',
    eventId: EVENT_CONFIG.id,
    slotIndex: 3,
    ownerGuestId: 'demo-host-4',
    ownerName: 'PayCraft#88',
    ownerEmail: 'devrel-sg@stripe.com',
    ownerSocial: '@StripeDev',
    ownerAvatar: {
      skinColor: '#8d5524',
      hairColor: '#facc15',
      hoodieColor: '#ec4899',
      accessory: 'crown',
    },
    projectName: 'Stripe Tap Split',
    tagline:
      'One-tap prize & API credit splitting for hackathon teams across ASEAN.',
    tags: ['Stripe', 'Fintech', 'Payments'],
    demoUrl: 'https://stripe.com',
    theme: 'neon-pink',
    likesCount: 9,
    isDemo: true,
    highlights: [
      'Instant multi-recipient payout splits via Stripe Connect',
      'PayNow & card checkout ready in under 3 minutes',
      'Automatic receipt & team ledger export',
    ],
    media: [
      {
        id: 'ss-m1',
        type: 'image',
        url: makeDemoPosterSvg(
          'Stripe Tap Split',
          'Instant team prize & API bill splitting in SGD & USD',
          '#ec4899',
          '#260b1b',
          'FINTECH'
        ),
        caption: 'One-Tap Team Payout Split Flow',
      },
    ],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'quqi-hackervally',
    eventId: EVENT_CONFIG.id,
    slotIndex: 4,
    ownerGuestId: 'builder-quqi-liu',
    ownerName: 'Quqi Liu',
    ownerEmail: 'cookielau677@gmail.com',
    ownerSocial: '@CookieLau',
    ownerWebsite: 'https://github.com/CookieLau',
    ownerAvatar: {
      skinColor: '#ffdbac',
      hairColor: '#0f172a',
      hoodieColor: '#22c55e',
      accessory: 'headphones',
    },
    projectName: 'HackerVally',
    tagline:
      'Multiplayer 2D pixel hackathon venue & App Store-style project archive built live at Lorong AI.',
    tags: ['Next.js', 'Supabase', 'Pixel World'],
    demoUrl: 'https://github.com/CookieLau/HackerVally',
    websiteUrl: 'https://supabase.com/builderday/city/singapore',
    githubUrl: 'https://github.com/CookieLau/HackerVally',
    theme: 'hacker-green',
    likesCount: 24,
    isDemo: false,
    highlights: [
      'Auto-expanding 100+ booth pixel hall with 3 switchable venue themes & smooth wheel scroll',
      'Camera photo-to-pixel avatar studio + builder social contact cards on hover',
      'App Store-style showcase popup with multi-image/video gallery, AI booth polish & moderated guestbook',
    ],
    media: [
      {
        id: 'quqi-hv-1',
        type: 'image',
        url: '/showcase/venue-neon.png',
        caption: 'Neon Geek Expo Hall — North Main Stage & Live 2D Pixel Grid',
      },
      {
        id: 'quqi-hv-2',
        type: 'image',
        url: '/showcase/venue-daylight.png',
        caption: 'Warm Daylight Theme — High-Contrast Light Expo Mode',
      },
      {
        id: 'quqi-hv-3',
        type: 'image',
        url: '/showcase/showcase-modal.png',
        caption: 'App Store-Style Central Project Showcase Popup & Gallery',
      },
    ],
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
];
