'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  EVENT_CONFIG,
  LOBBY_SPAWN,
  SEED_DEMO_BOOTHS,
  getBoothRect,
  getDynamicBoothCount,
} from '@/lib/constants';
import { DEFAULT_AVATAR, getOrCreateGuest, saveGuest } from '@/lib/guest';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { sanitizeDemoUrl } from '@/lib/url';
import type {
  AvatarConfig,
  Booth,
  BoothComment,
  BoothInput,
  BoothMediaItem,
  BoothThemeId,
  EmojiBurst,
  GuestProfile,
  OnlinePlayer,
  QuickEmoji,
  VenueThemeId,
} from '@/types';

const BOOTHS_STORAGE_KEY = 'hv_booths';
const LIKED_STORAGE_KEY = 'hv_liked';
const COMMENTS_STORAGE_KEY = 'hv_comments';
const VENUE_THEME_STORAGE_KEY = 'hv_venue_theme';
const BROADCAST_CHANNEL_NAME = 'hackervally-venue';
const PRESENCE_STALE_MS = 15_000;
const EMOJI_TTL_MS = 3_000;

export interface PlayerPosition {
  x: number;
  y: number;
  facing: 'left' | 'right';
  isMoving: boolean;
}

export interface VenueContextValue {
  activeEventId: string;
  setActiveEventId: (eventId: string) => void;
  guest: GuestProfile;
  updateGuest: (partial: Partial<GuestProfile>) => void;
  venueTheme: VenueThemeId;
  setVenueTheme: (theme: VenueThemeId) => void;
  booths: Booth[];
  onlinePlayers: OnlinePlayer[];
  onlineCount: number;
  myPosition: PlayerPosition;
  setMyPosition: (
    x: number,
    y: number,
    facing: 'left' | 'right',
    isMoving: boolean
  ) => void;
  emojiBursts: EmojiBurst[];
  sendEmoji: (
    emoji: QuickEmoji | string,
    opts?: { boothId?: string; x?: number; y?: number }
  ) => void;
  likedBoothIds: string[];
  hasLikedBooth: (boothId: string) => boolean;
  getMyBooth: () => Booth | undefined;
  getFirstEmptySlot: () => number | null;
  claimOrUpdateBooth: (
    input: BoothInput
  ) => Promise<{ booth?: Booth; error?: string }>;
  commentsByBooth: Record<string, BoothComment[]>;
  loadComments: (boothId: string) => Promise<void>;
  addComment: (
    boothId: string,
    body: string
  ) => Promise<{ ok: boolean; reason?: string }>;
  getBoothById: (id: string) => Promise<Booth | null>;
}

type DbOwnerAvatar = AvatarConfig & {
  socialHandle?: string;
  ownerWebsite?: string;
  websiteUrl?: string;
  githubUrl?: string;
  highlights?: string[];
  media?: BoothMediaItem[];
};

interface DbBoothRow {
  id: string;
  event_id: string;
  slot_index: number;
  owner_guest_id: string;
  owner_name: string;
  owner_email: string | null;
  owner_avatar: DbOwnerAvatar;
  project_name: string;
  tagline: string;
  tags: string[] | null;
  demo_url: string;
  theme: BoothThemeId;
  likes_count: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

interface DbCommentRow {
  id: string;
  booth_id: string;
  author_guest_id: string;
  author_name: string;
  author_avatar: AvatarConfig;
  body: string;
  created_at: string;
}

type VenueBroadcastMessage =
  | { type: 'presence'; tabId: string; eventId?: string; player: OnlinePlayer }
  | { type: 'leave'; tabId: string }
  | { type: 'emoji'; tabId: string; eventId?: string; burst: EmojiBurst }
  | { type: 'booth-upsert'; tabId: string; booth: Booth }
  | { type: 'booth-like'; tabId: string; boothId: string; likesCount: number }
  | { type: 'comment-add'; tabId: string; comment: BoothComment };

const INITIAL_GUEST: GuestProfile = {
  id: 'guest-ssr',
  name: 'Builder#000',
  avatar: DEFAULT_AVATAR,
};

const INITIAL_POSITION: PlayerPosition = {
  x: LOBBY_SPAWN.x,
  y: LOBBY_SPAWN.y,
  facing: 'right',
  isMoving: false,
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return slug || 'project';
}

function isValidVenueTheme(value: unknown): value is VenueThemeId {
  return (
    value === 'neon-geek' ||
    value === 'warm-daylight' ||
    value === 'retro-pastel'
  );
}

function getScatterSpawn(guestId: string): PlayerPosition {
  let hash = 2166136261;
  for (let i = 0; i < guestId.length; i += 1) {
    hash ^= guestId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normX = ((hash >>> 0) % 1000) / 1000;
  const normY = (((hash >>> 10) ^ hash) >>> 0) % 1000 / 1000;
  const offsetX = Math.round((normX * 2 - 1) * 130);
  const offsetY = Math.round((normY * 2 - 1) * 36);
  return {
    x: LOBBY_SPAWN.x + offsetX,
    y: LOBBY_SPAWN.y + offsetY,
    facing: offsetX < 0 ? 'left' : 'right',
    isMoving: false,
  };
}

const MAX_DB_MEDIA_JSON_BYTES = 120_000;
const MAX_DB_SINGLE_DATA_URL_LEN = 80_000;

function sanitizeHighlights(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeMediaItems(raw: unknown): BoothMediaItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: BoothMediaItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<BoothMediaItem>;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    const type = rec.type === 'video' ? 'video' : rec.type === 'image' ? 'image' : null;
    if (!url || !type) continue;
    const caption =
      typeof rec.caption === 'string' && rec.caption.trim()
        ? rec.caption.trim()
        : undefined;
    cleaned.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : makeId('media'),
      type,
      url,
      caption,
    });
    if (cleaned.length >= 6) break;
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function packMediaForCompactStorage(
  media: BoothMediaItem[] | undefined,
  maxSingleDataUrlLen: number,
  maxTotalJsonBytes: number
): BoothMediaItem[] | undefined {
  if (!media || media.length === 0) return undefined;
  const filtered = media.filter(
    (m) => !m.url.startsWith('data:') || m.url.length <= maxSingleDataUrlLen
  );
  if (filtered.length === 0) return undefined;
  const kept: BoothMediaItem[] = [];
  for (const item of filtered) {
    const candidate = [...kept, item];
    if (JSON.stringify(candidate).length <= maxTotalJsonBytes) {
      kept.push(item);
    }
  }
  return kept.length > 0 ? kept : undefined;
}

interface DbAvatarMetadata {
  socialHandle?: string;
  ownerWebsite?: string;
  websiteUrl?: string;
  githubUrl?: string;
  highlights?: string[];
  media?: BoothMediaItem[];
}

function packDbAvatar(
  avatar: AvatarConfig,
  meta: DbAvatarMetadata
): DbOwnerAvatar {
  const packed: DbOwnerAvatar = {
    skinColor: avatar.skinColor,
    hairColor: avatar.hairColor,
    hoodieColor: avatar.hoodieColor,
    accessory: avatar.accessory,
  };
  const trimmedSocial = meta.socialHandle?.trim();
  if (trimmedSocial) {
    packed.socialHandle = trimmedSocial;
  }
  const trimmedOwnerWebsite = meta.ownerWebsite?.trim();
  if (trimmedOwnerWebsite) {
    packed.ownerWebsite = trimmedOwnerWebsite;
  }
  const trimmedWebsiteUrl = meta.websiteUrl?.trim();
  if (trimmedWebsiteUrl) {
    packed.websiteUrl = trimmedWebsiteUrl;
  }
  const trimmedGithubUrl = meta.githubUrl?.trim();
  if (trimmedGithubUrl) {
    packed.githubUrl = trimmedGithubUrl;
  }
  const cleanHighlights = sanitizeHighlights(meta.highlights);
  if (cleanHighlights) {
    packed.highlights = cleanHighlights;
  }
  const compactMedia = packMediaForCompactStorage(
    meta.media,
    MAX_DB_SINGLE_DATA_URL_LEN,
    MAX_DB_MEDIA_JSON_BYTES
  );
  if (compactMedia) {
    packed.media = compactMedia;
  }
  return packed;
}

function unpackDbAvatar(raw: DbOwnerAvatar | null | undefined): {
  avatar: AvatarConfig;
  socialHandle?: string;
  ownerWebsite?: string;
  websiteUrl?: string;
  githubUrl?: string;
  highlights?: string[];
  media?: BoothMediaItem[];
} {
  if (!raw) {
    return { avatar: DEFAULT_AVATAR };
  }
  const avatar: AvatarConfig = {
    skinColor: raw.skinColor ?? DEFAULT_AVATAR.skinColor,
    hairColor: raw.hairColor ?? DEFAULT_AVATAR.hairColor,
    hoodieColor: raw.hoodieColor ?? DEFAULT_AVATAR.hoodieColor,
    accessory: raw.accessory ?? DEFAULT_AVATAR.accessory,
  };
  const cleanStr = (val: unknown) =>
    typeof val === 'string' && val.trim() ? val.trim() : undefined;
  return {
    avatar,
    socialHandle: cleanStr(raw.socialHandle),
    ownerWebsite: cleanStr(raw.ownerWebsite),
    websiteUrl: cleanStr(raw.websiteUrl),
    githubUrl: cleanStr(raw.githubUrl),
    highlights: sanitizeHighlights(raw.highlights),
    media: sanitizeMediaItems(raw.media),
  };
}

function mapDbBooth(row: DbBoothRow): Booth {
  const seedFallback = SEED_DEMO_BOOTHS.find((s) => s.id === row.id);
  const unpacked = unpackDbAvatar(row.owner_avatar);
  const useSeedContent = Boolean(
    seedFallback &&
      (Date.parse(row.updated_at) || 0) <=
        (Date.parse(seedFallback.updatedAt) || 0)
  );
  return {
    id: row.id,
    eventId: row.event_id,
    slotIndex: row.slot_index,
    ownerGuestId: row.owner_guest_id,
    ownerName: useSeedContent && seedFallback ? seedFallback.ownerName : row.owner_name,
    ownerEmail: row.owner_email ?? seedFallback?.ownerEmail ?? undefined,
    ownerSocial: unpacked.socialHandle ?? seedFallback?.ownerSocial ?? undefined,
    ownerWebsite: unpacked.ownerWebsite ?? seedFallback?.ownerWebsite ?? undefined,
    ownerAvatar: unpacked.avatar,
    projectName: useSeedContent && seedFallback ? seedFallback.projectName : row.project_name,
    tagline:
      useSeedContent && seedFallback
        ? seedFallback.tagline
        : row.tagline ?? seedFallback?.tagline ?? '',
    tags:
      useSeedContent && seedFallback
        ? seedFallback.tags
        : Array.isArray(row.tags)
          ? row.tags
          : seedFallback?.tags ?? [],
    demoUrl:
      useSeedContent && seedFallback
        ? seedFallback.demoUrl
        : row.demo_url ?? seedFallback?.demoUrl ?? '',
    websiteUrl: unpacked.websiteUrl ?? seedFallback?.websiteUrl ?? undefined,
    githubUrl: unpacked.githubUrl ?? seedFallback?.githubUrl ?? undefined,
    theme: row.theme ?? seedFallback?.theme ?? 'hacker-green',
    likesCount: typeof row.likes_count === 'number' ? row.likes_count : 0,
    isDemo: Boolean(row.is_demo),
    highlights: unpacked.highlights ?? seedFallback?.highlights,
    media: unpacked.media ?? seedFallback?.media,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbBooth(booth: Booth): DbBoothRow {
  return {
    id: booth.id,
    event_id: booth.eventId,
    slot_index: booth.slotIndex,
    owner_guest_id: booth.ownerGuestId,
    owner_name: booth.ownerName,
    owner_email: booth.ownerEmail ?? null,
    owner_avatar: packDbAvatar(booth.ownerAvatar, {
      socialHandle: booth.ownerSocial,
      ownerWebsite: booth.ownerWebsite,
      websiteUrl: booth.websiteUrl,
      githubUrl: booth.githubUrl,
      highlights: booth.highlights,
      media: booth.media,
    }),
    project_name: booth.projectName,
    tagline: booth.tagline,
    tags: booth.tags,
    demo_url: booth.demoUrl,
    theme: booth.theme,
    likes_count: booth.likesCount,
    is_demo: booth.isDemo,
    created_at: booth.createdAt,
    updated_at: booth.updatedAt,
  };
}

function mapDbComment(row: DbCommentRow): BoothComment {
  return {
    id: row.id,
    boothId: row.booth_id,
    authorGuestId: row.author_guest_id,
    authorName: row.author_name,
    authorAvatar: row.author_avatar ?? DEFAULT_AVATAR,
    body: row.body,
    createdAt: row.created_at,
  };
}

const RETIRED_BOOTH_IDS = new Set<string>([
  'demo-hackervally',
  'demo-supapulse',
  'demo-codex-pilot',
  'demo-stripe-split',
]);

function readStoredBooths(): Booth[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOTHS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as Booth[]).filter((b) => b && !RETIRED_BOOTH_IDS.has(b.id))
      : [];
  } catch {
    return [];
  }
}

function writeStoredBooths(booths: Booth[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOTHS_STORAGE_KEY, JSON.stringify(booths));
  } catch {
    // On QuotaExceededError (e.g. large uploaded video data URLs), retry storing compact media only.
    try {
      const compactBooths = booths.map((b) => ({
        ...b,
        media: packMediaForCompactStorage(b.media, 120_000, 300_000),
      }));
      window.localStorage.setItem(
        BOOTHS_STORAGE_KEY,
        JSON.stringify(compactBooths)
      );
    } catch {
      // Ignore storage quota errors cleanly.
    }
  }
}

function readStoredLikes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeStoredLikes(likedIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(likedIds));
  } catch {
    // Ignore storage errors.
  }
}

function readStoredComments(): Record<string, BoothComment[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COMMENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, BoothComment[]>)
      : {};
  } catch {
    return {};
  }
}

function writeStoredComments(map: Record<string, BoothComment[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMMENTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors.
  }
}

function mergeBoothLists(...sources: Booth[][]): Booth[] {
  const bySlot = new Map<string, Booth>();
  const slotById = new Map<string, string>();

  const makeSlotKey = (eventId: string, slot: number) => `${eventId}::${slot}`;

  const setBoothAtSlot = (slotKey: string, booth: Booth) => {
    const prevSlotKey = slotById.get(booth.id);
    if (prevSlotKey !== undefined && prevSlotKey !== slotKey) {
      bySlot.delete(prevSlotKey);
    }
    bySlot.set(slotKey, booth);
    slotById.set(booth.id, slotKey);
  };

  for (const list of sources) {
    for (const booth of list) {
      if (
        !booth ||
        RETIRED_BOOTH_IDS.has(booth.id) ||
        typeof booth.slotIndex !== 'number' ||
        !Number.isInteger(booth.slotIndex) ||
        booth.slotIndex < 0
      ) {
        continue;
      }

      const normalizedBooth: Booth = booth.eventId
        ? booth
        : { ...booth, eventId: EVENT_CONFIG.id };
      const slotKey = makeSlotKey(
        normalizedBooth.eventId,
        normalizedBooth.slotIndex
      );

      // If this booth ID already exists at another slot (e.g. a seed booth moved slots),
      // keep the newer one (or the first/seed one on equal timestamps).
      const prevSlotKeyForId = slotById.get(normalizedBooth.id);
      if (prevSlotKeyForId !== undefined && prevSlotKeyForId !== slotKey) {
        const prevSameId = bySlot.get(prevSlotKeyForId);
        const prevTs = Date.parse(prevSameId?.updatedAt || '') || 0;
        const incomingTs = Date.parse(normalizedBooth.updatedAt || '') || 0;
        if (incomingTs <= prevTs) {
          continue;
        }
      }

      const existing = bySlot.get(slotKey);
      if (!existing) {
        setBoothAtSlot(slotKey, normalizedBooth);
        continue;
      }
      // Slot 0 (#01 HackerVally) in the primary SG event is reserved for quqi-hackervally.
      if (
        normalizedBooth.eventId === EVENT_CONFIG.id &&
        normalizedBooth.slotIndex === 0
      ) {
        if (
          existing.id === 'quqi-hackervally' &&
          normalizedBooth.id !== 'quqi-hackervally'
        ) {
          continue;
        }
        if (
          normalizedBooth.id === 'quqi-hackervally' &&
          existing.id !== 'quqi-hackervally'
        ) {
          setBoothAtSlot(slotKey, normalizedBooth);
          continue;
        }
      }
      // Prefer real booths over seed demo booths in the same slot; otherwise pick newer/higher likes.
      if (existing.isDemo && !normalizedBooth.isDemo) {
        setBoothAtSlot(slotKey, normalizedBooth);
      } else if (!existing.isDemo && normalizedBooth.isDemo) {
        continue;
      } else {
        const existingTs = Date.parse(existing.updatedAt || '') || 0;
        const incomingTs = Date.parse(normalizedBooth.updatedAt || '') || 0;
        const mergedLikes =
          existing.id === normalizedBooth.id
            ? Math.max(existing.likesCount, normalizedBooth.likesCount)
            : normalizedBooth.likesCount;
        const primary = incomingTs > existingTs ? normalizedBooth : existing;
        const secondary = incomingTs > existingTs ? existing : normalizedBooth;
        const mergedMedia = primary.isDemo
          ? primary.media && primary.media.length > 0
            ? primary.media
            : secondary.media
          : existingTs === incomingTs
            ? (primary.media?.length ?? 0) >= (secondary.media?.length ?? 0)
              ? primary.media
              : secondary.media
            : primary.media !== undefined
              ? primary.media
              : secondary.media;
        const mergedHighlights = primary.isDemo
          ? primary.highlights && primary.highlights.length > 0
            ? primary.highlights
            : secondary.highlights
          : primary.highlights !== undefined
            ? primary.highlights
            : secondary.highlights;
        setBoothAtSlot(slotKey, {
          ...primary,
          ownerEmail: primary.ownerEmail ?? secondary.ownerEmail,
          ownerSocial: primary.ownerSocial ?? secondary.ownerSocial,
          ownerWebsite: primary.ownerWebsite ?? secondary.ownerWebsite,
          websiteUrl: primary.websiteUrl ?? secondary.websiteUrl,
          githubUrl: primary.githubUrl ?? secondary.githubUrl,
          media: mergedMedia,
          highlights: mergedHighlights,
          likesCount: mergedLikes,
        });
      }
    }
  }
  return Array.from(bySlot.values()).sort((a, b) => a.slotIndex - b.slotIndex);
}

function mergeCommentLists(
  existing: BoothComment[],
  incoming: BoothComment[]
): BoothComment[] {
  const byId = new Map<string, BoothComment>();
  for (const c of existing) {
    byId.set(c.id, c);
  }
  for (const c of incoming) {
    byId.set(c.id, c);
  }
  return Array.from(byId.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
}

const VenueContext = createContext<VenueContextValue | null>(null);

export function VenueProvider({ children }: { children: React.ReactNode }) {
  const [activeEventId, setActiveEventIdState] = useState<string>(
    EVENT_CONFIG.id
  );
  const [guest, setGuest] = useState<GuestProfile>(INITIAL_GUEST);
  const [venueTheme, setVenueThemeState] = useState<VenueThemeId>('warm-daylight');
  const [allBooths, setAllBooths] = useState<Booth[]>(SEED_DEMO_BOOTHS);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayer[]>([]);
  const [myPosition, setMyPositionState] =
    useState<PlayerPosition>(INITIAL_POSITION);
  const [emojiBursts, setEmojiBursts] = useState<EmojiBurst[]>([]);
  const [likedBoothIds, setLikedBoothIds] = useState<string[]>([]);
  const [commentsByBooth, setCommentsByBooth] = useState<
    Record<string, BoothComment[]>
  >({});

  const tabIdRef = useRef<string>('');
  if (!tabIdRef.current) {
    tabIdRef.current = makeId('tab');
  }

  const activeEventIdRef = useRef<string>(activeEventId);
  activeEventIdRef.current = activeEventId;

  const guestRef = useRef<GuestProfile>(guest);
  guestRef.current = guest;

  const boothsRef = useRef<Booth[]>(allBooths);
  boothsRef.current = allBooths;

  const myPositionRef = useRef<PlayerPosition>(myPosition);
  myPositionRef.current = myPosition;

  const hasMovedManuallyRef = useRef<boolean>(false);
  const likedRef = useRef<Set<string>>(new Set());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const supabaseChannelRef = useRef<ReturnType<
    NonNullable<typeof supabase>['channel']
  > | null>(null);
  const remotePlayersRef = useRef<Map<string, OnlinePlayer>>(new Map());
  const lastBroadcastPosAtRef = useRef<number>(0);
  const hydratedRef = useRef<boolean>(false);

  const booths = useMemo(
    () => allBooths.filter((b) => b.eventId === activeEventId),
    [allBooths, activeEventId]
  );

  const buildOnlinePlayer = useCallback(
    (overridePos?: PlayerPosition): OnlinePlayer => {
      const g = guestRef.current;
      const pos = overridePos ?? myPositionRef.current;
      return {
        guestId: g.id,
        name: g.name,
        email: g.email,
        socialHandle: g.socialHandle,
        personalUrl: g.personalUrl,
        avatar: g.avatar,
        x: pos.x,
        y: pos.y,
        facing: pos.facing,
        isMoving: pos.isMoving,
        lastSeen: Date.now(),
      };
    },
    []
  );

  const setVenueTheme = useCallback((theme: VenueThemeId) => {
    setVenueThemeState(theme);
    try {
      window.localStorage.setItem(VENUE_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const syncOnlinePlayersState = useCallback(() => {
    const now = Date.now();
    const active: OnlinePlayer[] = [];
    for (const [key, player] of remotePlayersRef.current.entries()) {
      if (now - player.lastSeen > PRESENCE_STALE_MS) {
        remotePlayersRef.current.delete(key);
        continue;
      }
      // Disambiguate when two tabs in the same browser share guest.id.
      const disambiguatedId =
        player.guestId === guestRef.current.id
          ? `${player.guestId}#${key.slice(-4)}`
          : player.guestId;
      active.push({
        ...player,
        guestId: disambiguatedId,
      });
    }
    setOnlinePlayers(active);
  }, []);

  const postBroadcast = useCallback((msg: VenueBroadcastMessage) => {
    try {
      channelRef.current?.postMessage(msg);
    } catch {
      // Ignore closed channel errors.
    }
  }, []);

  const setActiveEventId = useCallback(
    (nextEventId: string) => {
      const normalized = (nextEventId ?? '').trim() || EVENT_CONFIG.id;
      if (normalized === activeEventIdRef.current) return;

      activeEventIdRef.current = normalized;
      setActiveEventIdState(normalized);
      hasMovedManuallyRef.current = false;

      remotePlayersRef.current.clear();
      setOnlinePlayers([]);
      setEmojiBursts([]);

      const ownBooth = boothsRef.current.find(
        (b) =>
          b.eventId === normalized &&
          !b.isDemo &&
          b.ownerGuestId === guestRef.current.id
      );
      const nextPos: PlayerPosition = ownBooth
        ? {
            x: getBoothRect(ownBooth.slotIndex).standX,
            y: getBoothRect(ownBooth.slotIndex).standY,
            facing: 'right',
            isMoving: false,
          }
        : getScatterSpawn(guestRef.current.id);
      myPositionRef.current = nextPos;
      setMyPositionState(nextPos);

      const player = buildOnlinePlayer(nextPos);
      postBroadcast({
        type: 'presence',
        tabId: tabIdRef.current,
        eventId: normalized,
        player,
      });
      if (supabaseChannelRef.current) {
        void supabaseChannelRef.current.track({
          ...player,
          eventId: normalized,
        });
      }
    },
    [buildOnlinePlayer, postBroadcast]
  );

  const pushEmojiBurst = useCallback((burst: EmojiBurst) => {
    setEmojiBursts((prev) => [...prev.slice(-40), burst]);
  }, []);

  // Hydrate guest, venue theme, localStorage caches, Supabase initial data, and Realtime/BroadcastChannel sync.
  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(VENUE_THEME_STORAGE_KEY);
      if (isValidVenueTheme(savedTheme)) {
        setVenueThemeState(savedTheme);
      }
    } catch {
      // Ignore storage errors.
    }

    const localGuest = getOrCreateGuest();
    guestRef.current = localGuest;
    setGuest(localGuest);

    const storedLikes = readStoredLikes();
    likedRef.current = new Set(storedLikes);
    setLikedBoothIds(storedLikes);

    const storedComments = readStoredComments();
    if (Object.keys(storedComments).length > 0) {
      setCommentsByBooth(storedComments);
    }

    const storedBooths = readStoredBooths();
    const initialMerged = mergeBoothLists(SEED_DEMO_BOOTHS, storedBooths);
    boothsRef.current = initialMerged;
    setAllBooths(initialMerged);
    writeStoredBooths(initialMerged);

    const initialOwnBooth = initialMerged.find(
      (b) =>
        b.eventId === activeEventIdRef.current &&
        !b.isDemo &&
        b.ownerGuestId === localGuest.id
    );
    const spawnPos: PlayerPosition = initialOwnBooth
      ? {
          x: getBoothRect(initialOwnBooth.slotIndex).standX,
          y: getBoothRect(initialOwnBooth.slotIndex).standY,
          facing: 'right',
          isMoving: false,
        }
      : getScatterSpawn(localGuest.id);
    myPositionRef.current = spawnPos;
    setMyPositionState(spawnPos);
    hydratedRef.current = true;

    let isMounted = true;

    // Fetch shared booths & likes from Supabase when configured.
    if (isSupabaseConfigured && supabase) {
      void (async () => {
        try {
          const { data: dbBooths, error: boothsErr } = await supabase
            .from('booths')
            .select('*')
            .order('slot_index', { ascending: true });

          if (!boothsErr && Array.isArray(dbBooths) && isMounted) {
            const mapped = (dbBooths as DbBoothRow[]).map(mapDbBooth);
            const merged = mergeBoothLists(
              SEED_DEMO_BOOTHS,
              readStoredBooths(),
              mapped
            );
            boothsRef.current = merged;
            setAllBooths(merged);
            writeStoredBooths(merged);

            if (!hasMovedManuallyRef.current) {
              const dbOwnBooth = merged.find(
                (b) =>
                  b.eventId === activeEventIdRef.current &&
                  !b.isDemo &&
                  b.ownerGuestId === localGuest.id
              );
              if (dbOwnBooth) {
                const rect = getBoothRect(dbOwnBooth.slotIndex);
                const homePos: PlayerPosition = {
                  x: rect.standX,
                  y: rect.standY,
                  facing: 'right',
                  isMoving: false,
                };
                myPositionRef.current = homePos;
                setMyPositionState(homePos);
                const player = buildOnlinePlayer(homePos);
                postBroadcast({
                  type: 'presence',
                  tabId: tabIdRef.current,
                  eventId: activeEventIdRef.current,
                  player,
                });
                if (supabaseChannelRef.current) {
                  void supabaseChannelRef.current.track({
                    ...player,
                    eventId: activeEventIdRef.current,
                  });
                }
              }
            }
          }

          const { data: dbLikes, error: likesErr } = await supabase
            .from('booth_likes')
            .select('booth_id')
            .eq('guest_id', localGuest.id);

          if (!likesErr && Array.isArray(dbLikes) && isMounted) {
            const mergedLikes = Array.from(
              new Set([
                ...likedRef.current,
                ...dbLikes.map((row: { booth_id: string }) => row.booth_id),
              ])
            );
            likedRef.current = new Set(mergedLikes);
            setLikedBoothIds(mergedLikes);
            writeStoredLikes(mergedLikes);
          }
        } catch {
          // Gracefully remain on local + BroadcastChannel mode.
        }
      })();
    }

    // BroadcastChannel for instant multi-tab local testing.
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = bc;

      bc.onmessage = (event: MessageEvent<VenueBroadcastMessage>) => {
        const msg = event.data;
        if (!msg || msg.tabId === tabIdRef.current) return;

        if (msg.type === 'presence') {
          if (msg.eventId && msg.eventId !== activeEventIdRef.current) return;
          remotePlayersRef.current.set(msg.tabId, {
            ...msg.player,
            lastSeen: Date.now(),
          });
          syncOnlinePlayersState();
        } else if (msg.type === 'leave') {
          remotePlayersRef.current.delete(msg.tabId);
          syncOnlinePlayersState();
        } else if (msg.type === 'emoji') {
          if (msg.eventId && msg.eventId !== activeEventIdRef.current) return;
          pushEmojiBurst(msg.burst);
        } else if (msg.type === 'booth-upsert') {
          setAllBooths((prev) => {
            const next = mergeBoothLists(prev, [msg.booth]);
            boothsRef.current = next;
            writeStoredBooths(next);
            return next;
          });
        } else if (msg.type === 'booth-like') {
          setAllBooths((prev) => {
            const next = prev.map((b) =>
              b.id === msg.boothId
                ? { ...b, likesCount: Math.max(b.likesCount, msg.likesCount) }
                : b
            );
            boothsRef.current = next;
            writeStoredBooths(next);
            return next;
          });
        } else if (msg.type === 'comment-add') {
          setCommentsByBooth((prev) => {
            const current = prev[msg.comment.boothId] ?? [];
            const nextForBooth = mergeCommentLists(current, [msg.comment]);
            const next = { ...prev, [msg.comment.boothId]: nextForBooth };
            writeStoredComments(next);
            return next;
          });
        }
      };

      // Announce presence immediately and periodically so other tabs discover us.
      bc.postMessage({
        type: 'presence',
        tabId: tabIdRef.current,
        eventId: activeEventIdRef.current,
        player: buildOnlinePlayer(),
      } satisfies VenueBroadcastMessage);
    }

    // Supabase Realtime channel (Presence + Broadcast + Postgres Changes).
    if (isSupabaseConfigured && supabase) {
      const channel = supabase.channel(`venue:${EVENT_CONFIG.id}`, {
        config: {
          presence: { key: tabIdRef.current },
        },
      });
      supabaseChannelRef.current = channel;

      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState<OnlinePlayer & { eventId?: string }>();
          for (const [key, presences] of Object.entries(state)) {
            if (key === tabIdRef.current) continue;
            const latest = presences[presences.length - 1];
            if (latest) {
              if (latest.eventId && latest.eventId !== activeEventIdRef.current) {
                remotePlayersRef.current.delete(key);
                continue;
              }
              remotePlayersRef.current.set(key, {
                ...latest,
                lastSeen: Date.now(),
              });
            }
          }
          syncOnlinePlayersState();
        })
        .on('presence', { event: 'leave' }, ({ key }) => {
          if (key && key !== tabIdRef.current) {
            remotePlayersRef.current.delete(key);
            syncOnlinePlayersState();
          }
        })
        .on('broadcast', { event: 'player-move' }, ({ payload }) => {
          const data = payload as {
            tabId?: string;
            eventId?: string;
            player?: OnlinePlayer;
          };
          if (!data?.tabId || data.tabId === tabIdRef.current || !data.player) {
            return;
          }
          if (data.eventId && data.eventId !== activeEventIdRef.current) return;
          remotePlayersRef.current.set(data.tabId, {
            ...data.player,
            lastSeen: Date.now(),
          });
          syncOnlinePlayersState();
        })
        .on('broadcast', { event: 'emoji-burst' }, ({ payload }) => {
          const data = payload as {
            tabId?: string;
            eventId?: string;
            burst?: EmojiBurst;
          };
          if (!data?.burst || data.tabId === tabIdRef.current) return;
          if (data.eventId && data.eventId !== activeEventIdRef.current) return;
          pushEmojiBurst(data.burst);
        })
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'booths',
          },
          (payload) => {
            const row = payload.new as DbBoothRow | undefined;
            if (!row?.id || RETIRED_BOOTH_IDS.has(row.id)) return;
            const incoming = mapDbBooth(row);
            setAllBooths((prev) => {
              const next = mergeBoothLists(prev, [incoming]);
              boothsRef.current = next;
              writeStoredBooths(next);
              return next;
            });
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'comments',
          },
          (payload) => {
            const row = payload.new as DbCommentRow | undefined;
            if (!row?.id) return;
            const incoming = mapDbComment(row);
            setCommentsByBooth((prev) => {
              const existing = prev[incoming.boothId] ?? [];
              const next = {
                ...prev,
                [incoming.boothId]: mergeCommentLists(existing, [incoming]),
              };
              writeStoredComments(next);
              return next;
            });
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void channel.track({
              ...buildOnlinePlayer(),
              eventId: activeEventIdRef.current,
            });
          }
        });
    }

    const heartbeatTimer = window.setInterval(() => {
      postBroadcast({
        type: 'presence',
        tabId: tabIdRef.current,
        eventId: activeEventIdRef.current,
        player: buildOnlinePlayer(),
      });
      syncOnlinePlayersState();
    }, 4_000);

    const handleBeforeUnload = () => {
      postBroadcast({ type: 'leave', tabId: tabIdRef.current });
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      isMounted = false;
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      postBroadcast({ type: 'leave', tabId: tabIdRef.current });
      channelRef.current?.close();
      channelRef.current = null;
      if (supabaseChannelRef.current && supabase) {
        void supabase.removeChannel(supabaseChannelRef.current);
        supabaseChannelRef.current = null;
      }
    };
  }, [buildOnlinePlayer, postBroadcast, pushEmojiBurst, syncOnlinePlayersState]);

  // Periodically expire finished emoji bursts.
  useEffect(() => {
    if (emojiBursts.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - EMOJI_TTL_MS;
      setEmojiBursts((prev) => prev.filter((b) => b.createdAt >= cutoff));
    }, 600);
    return () => window.clearInterval(timer);
  }, [emojiBursts.length]);

  const updateGuest = useCallback(
    (partial: Partial<GuestProfile>) => {
      const current = guestRef.current;
      const next: GuestProfile = {
        ...current,
        ...partial,
        name:
          partial.name !== undefined
            ? partial.name.trim() || current.name
            : current.name,
        email:
          partial.email !== undefined
            ? partial.email.trim() || undefined
            : current.email,
        socialHandle:
          partial.socialHandle !== undefined
            ? partial.socialHandle.trim() || undefined
            : current.socialHandle,
        personalUrl:
          partial.personalUrl !== undefined
            ? partial.personalUrl.trim() || undefined
            : current.personalUrl,
        avatar: partial.avatar ? { ...partial.avatar } : current.avatar,
      };
      guestRef.current = next;
      setGuest(next);
      saveGuest(next);

      // Keep any non-demo booth owned by this guest in sync with updated profile.
      const owned = boothsRef.current.filter(
        (b) => !b.isDemo && b.ownerGuestId === next.id
      );
      if (owned.length > 0) {
        const nowIso = new Date().toISOString();
        const updatedBooths = boothsRef.current.map((b) =>
          !b.isDemo && b.ownerGuestId === next.id
            ? {
                ...b,
                ownerName: next.name,
                ownerEmail: next.email,
                ownerSocial: next.socialHandle,
                ownerWebsite: next.personalUrl,
                ownerAvatar: next.avatar,
                updatedAt: nowIso,
              }
            : b
        );
        boothsRef.current = updatedBooths;
        setAllBooths(updatedBooths);
        writeStoredBooths(updatedBooths);

        for (const b of updatedBooths) {
          if (!b.isDemo && b.ownerGuestId === next.id) {
            postBroadcast({
              type: 'booth-upsert',
              tabId: tabIdRef.current,
              booth: b,
            });
            if (isSupabaseConfigured && supabase) {
              void (async () => {
                try {
                  await supabase
                    .from('booths')
                    .update({
                      owner_name: b.ownerName,
                      owner_email: b.ownerEmail ?? null,
                      owner_avatar: packDbAvatar(b.ownerAvatar, {
                        socialHandle: b.ownerSocial,
                        ownerWebsite: b.ownerWebsite,
                        websiteUrl: b.websiteUrl,
                        githubUrl: b.githubUrl,
                        highlights: b.highlights,
                        media: b.media,
                      }),
                      updated_at: b.updatedAt,
                    })
                    .eq('id', b.id);
                } catch {
                  // Ignore remote sync error when schema is unavailable.
                }
              })();
            }
          }
        }
      }

      const player = buildOnlinePlayer();
      postBroadcast({
        type: 'presence',
        tabId: tabIdRef.current,
        eventId: activeEventIdRef.current,
        player,
      });
      if (supabaseChannelRef.current) {
        void supabaseChannelRef.current.track({
          ...player,
          eventId: activeEventIdRef.current,
        });
      }
    },
    [buildOnlinePlayer, postBroadcast]
  );

  const setMyPosition = useCallback(
    (
      x: number,
      y: number,
      facing: 'left' | 'right',
      isMoving: boolean
    ) => {
      hasMovedManuallyRef.current = true;
      const next: PlayerPosition = { x, y, facing, isMoving };
      myPositionRef.current = next;
      setMyPositionState(next);

      const now = Date.now();
      if (!isMoving || now - lastBroadcastPosAtRef.current >= 65) {
        lastBroadcastPosAtRef.current = now;
        const player = buildOnlinePlayer(next);
        postBroadcast({
          type: 'presence',
          tabId: tabIdRef.current,
          eventId: activeEventIdRef.current,
          player,
        });
        if (supabaseChannelRef.current) {
          void supabaseChannelRef.current.send({
            type: 'broadcast',
            event: 'player-move',
            payload: {
              tabId: tabIdRef.current,
              eventId: activeEventIdRef.current,
              player,
            },
          });
        }
      }
    },
    [buildOnlinePlayer, postBroadcast]
  );

  const hasLikedBooth = useCallback(
    (boothId: string) => likedBoothIds.includes(boothId),
    [likedBoothIds]
  );

  const sendEmoji = useCallback(
    (
      emoji: QuickEmoji | string,
      opts?: { boothId?: string; x?: number; y?: number }
    ) => {
      let targetX = opts?.x;
      let targetY = opts?.y;

      const booth = opts?.boothId
        ? boothsRef.current.find((b) => b.id === opts.boothId)
        : undefined;

      if (targetX === undefined || targetY === undefined) {
        if (booth) {
          const rect = getBoothRect(booth.slotIndex);
          targetX = rect.centerX + (Math.random() - 0.5) * 32;
          targetY = rect.centerY - 12;
        } else {
          targetX = myPositionRef.current.x + (Math.random() - 0.5) * 20;
          targetY = myPositionRef.current.y - 36;
        }
      }

      const burst: EmojiBurst = {
        id: makeId('emoji'),
        emoji,
        x: targetX,
        y: targetY,
        boothId: opts?.boothId,
        senderName: guestRef.current.name,
        createdAt: Date.now(),
      };

      pushEmojiBurst(burst);
      postBroadcast({
        type: 'emoji',
        tabId: tabIdRef.current,
        eventId: activeEventIdRef.current,
        burst,
      });
      if (supabaseChannelRef.current) {
        void supabaseChannelRef.current.send({
          type: 'broadcast',
          event: 'emoji-burst',
          payload: {
            tabId: tabIdRef.current,
            eventId: activeEventIdRef.current,
            burst,
          },
        });
      }

      // Enforce at most 1 persistent counted like per booth per guest session.
      if (opts?.boothId && !likedRef.current.has(opts.boothId)) {
        const boothId = opts.boothId;
        likedRef.current.add(boothId);
        const nextLiked = Array.from(likedRef.current);
        setLikedBoothIds(nextLiked);
        writeStoredLikes(nextLiked);

        let nextLikesCount = (booth?.likesCount ?? 0) + 1;
        setAllBooths((prev) => {
          const updated = prev.map((b) => {
            if (b.id !== boothId) return b;
            nextLikesCount = b.likesCount + 1;
            return { ...b, likesCount: nextLikesCount };
          });
          boothsRef.current = updated;
          writeStoredBooths(updated);
          return updated;
        });

        postBroadcast({
          type: 'booth-like',
          tabId: tabIdRef.current,
          boothId,
          likesCount: nextLikesCount,
        });

        if (isSupabaseConfigured && supabase) {
          void (async () => {
            try {
              const { error: likeErr } = await supabase
                .from('booth_likes')
                .insert({ booth_id: boothId, guest_id: guestRef.current.id });

              if (!likeErr) {
                await supabase
                  .from('booths')
                  .update({ likes_count: nextLikesCount })
                  .eq('id', boothId);
              }
            } catch {
              // Ignore remote like sync error; local state already persisted.
            }
          })();
        }
      }
    },
    [postBroadcast, pushEmojiBurst]
  );

  const getMyBooth = useCallback(
    () =>
      booths.find(
        (b) => !b.isDemo && b.ownerGuestId === guest.id
      ),
    [booths, guest.id]
  );

  const getFirstEmptySlot = useCallback((): number | null => {
    const occupied = new Set(booths.map((b) => b.slotIndex));
    const limit = getDynamicBoothCount(booths);
    for (let i = 0; i < limit; i += 1) {
      if (!occupied.has(i)) return i;
    }
    let next = limit;
    while (occupied.has(next)) {
      next += 1;
    }
    return next;
  }, [booths]);

  const claimOrUpdateBooth = useCallback(
    async (input: BoothInput): Promise<{ booth?: Booth; error?: string }> => {
      const projectName = (input.projectName ?? '').trim();
      if (!projectName) {
        return { error: 'Project name is required' };
      }

      if (
        typeof input.slotIndex !== 'number' ||
        !Number.isInteger(input.slotIndex) ||
        input.slotIndex < 0
      ) {
        return { error: 'Invalid booth slot selected' };
      }

      const sanitized = sanitizeDemoUrl(input.demoUrl);
      if (!sanitized.valid) {
        return { error: sanitized.error || 'Please enter a valid demo URL' };
      }

      const sanitizeOptional = (
        raw: string | undefined,
        fallbackError: string
      ): { valid: boolean; url?: string; error?: string } => {
        const trimmed = (raw ?? '').trim();
        if (!trimmed) return { valid: true, url: undefined };
        const res = sanitizeDemoUrl(trimmed);
        return res.valid
          ? { valid: true, url: res.url }
          : { valid: false, error: res.error || fallbackError };
      };

      const websiteCheck = sanitizeOptional(
        input.websiteUrl,
        'Please enter a valid project website URL'
      );
      if (!websiteCheck.valid) {
        return { error: websiteCheck.error };
      }

      const githubCheck = sanitizeOptional(
        input.githubUrl,
        'Please enter a valid GitHub URL'
      );
      if (!githubCheck.valid) {
        return { error: githubCheck.error };
      }

      const currentGuest = guestRef.current;
      const rawOwnerWebsite =
        input.ownerWebsite !== undefined
          ? input.ownerWebsite
          : currentGuest.personalUrl;
      const ownerWebsiteCheck = sanitizeOptional(
        rawOwnerWebsite,
        'Please enter a valid personal website URL'
      );
      if (!ownerWebsiteCheck.valid) {
        return { error: ownerWebsiteCheck.error };
      }

      const targetEventId = activeEventIdRef.current;
      const occupant = boothsRef.current.find(
        (b) => b.eventId === targetEventId && b.slotIndex === input.slotIndex
      );
      if (
        occupant &&
        (occupant.isDemo || occupant.ownerGuestId !== currentGuest.id)
      ) {
        return { error: 'This booth slot is already occupied' };
      }

      const nowIso = new Date().toISOString();
      const cleanedTags = (input.tags ?? [])
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 3);

      const ownerName =
        (input.ownerName ?? currentGuest.name).trim() || currentGuest.name;
      const ownerEmail =
        (input.ownerEmail ?? currentGuest.email)?.trim() || undefined;
      const ownerSocial =
        (input.ownerSocial ?? currentGuest.socialHandle)?.trim() || undefined;
      const ownerWebsite = ownerWebsiteCheck.url;

      // Sync optional builder name/email/social/personalUrl back to guest profile.
      if (
        ownerName !== currentGuest.name ||
        ownerEmail !== currentGuest.email ||
        ownerSocial !== currentGuest.socialHandle ||
        ownerWebsite !== currentGuest.personalUrl
      ) {
        const updatedGuest: GuestProfile = {
          ...currentGuest,
          name: ownerName,
          email: ownerEmail,
          socialHandle: ownerSocial,
          personalUrl: ownerWebsite,
        };
        guestRef.current = updatedGuest;
        setGuest(updatedGuest);
        saveGuest(updatedGuest);
      }

      const isUpdatingExisting = Boolean(
        occupant && !occupant.isDemo && occupant.ownerGuestId === currentGuest.id
      );

      const cleanedMedia = sanitizeMediaItems(input.media) ?? [];
      const cleanedHighlights = sanitizeHighlights(input.highlights) ?? [];

      const booth: Booth = {
        id: isUpdatingExisting && occupant
          ? occupant.id
          : `booth-${slugify(projectName)}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: targetEventId,
        slotIndex: input.slotIndex,
        ownerGuestId: currentGuest.id,
        ownerName,
        ownerEmail,
        ownerSocial,
        ownerWebsite,
        ownerAvatar: guestRef.current.avatar,
        projectName,
        tagline: (input.tagline ?? '').trim(),
        tags: cleanedTags,
        demoUrl: sanitized.url,
        websiteUrl: websiteCheck.url,
        githubUrl: githubCheck.url,
        theme: input.theme || 'hacker-green',
        likesCount: isUpdatingExisting && occupant ? occupant.likesCount : 0,
        isDemo: false,
        media: cleanedMedia,
        highlights: cleanedHighlights,
        createdAt: isUpdatingExisting && occupant ? occupant.createdAt : nowIso,
        updatedAt: nowIso,
      };

      const finishBoothSave = (savedBooth: Booth): { booth: Booth } => {
        setAllBooths((prev) => {
          const next = mergeBoothLists(prev, [savedBooth]);
          boothsRef.current = next;
          writeStoredBooths(next);
          return next;
        });
        postBroadcast({
          type: 'booth-upsert',
          tabId: tabIdRef.current,
          booth: savedBooth,
        });
        const rect = getBoothRect(savedBooth.slotIndex);
        setMyPosition(rect.standX, rect.standY, 'right', false);
        return { booth: savedBooth };
      };

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('booths')
            .upsert(toDbBooth(booth), { onConflict: 'id' })
            .select()
            .single();

          if (error) {
            if (error.code === '23505') {
              return { error: 'This booth slot was just claimed by someone else' };
            }
            // Fall through to localStorage + BroadcastChannel if table/schema or network is unavailable.
          } else if (data) {
            const remoteSaved = mapDbBooth(data as DbBoothRow);
            return finishBoothSave({
              ...remoteSaved,
              websiteUrl: websiteCheck.url,
              githubUrl: githubCheck.url,
              ownerWebsite,
              media: cleanedMedia,
              highlights: cleanedHighlights,
            });
          }
        } catch {
          // Fall through to localStorage + BroadcastChannel on network/client failure.
        }
      }

      return finishBoothSave(booth);
    },
    [postBroadcast, setMyPosition]
  );

  const loadComments = useCallback(async (boothId: string): Promise<void> => {
    const localMap = readStoredComments();
    const localList = localMap[boothId] ?? [];

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('comments')
          .select('*')
          .eq('booth_id', boothId)
          .order('created_at', { ascending: true });

        if (!error && Array.isArray(data)) {
          const dbList = (data as DbCommentRow[]).map(mapDbComment);
          const merged = mergeCommentLists(localList, dbList);
          setCommentsByBooth((prev) => {
            const next = {
              ...prev,
              [boothId]: mergeCommentLists(prev[boothId] ?? [], merged),
            };
            writeStoredComments(next);
            return next;
          });
          return;
        }
      } catch {
        // Fall through to local comments.
      }
    }

    if (localList.length > 0) {
      setCommentsByBooth((prev) => ({
        ...prev,
        [boothId]: mergeCommentLists(prev[boothId] ?? [], localList),
      }));
    }
  }, []);

  const addComment = useCallback(
    async (
      boothId: string,
      body: string
    ): Promise<{ ok: boolean; reason?: string }> => {
      const trimmed = (body ?? '').trim();
      if (!trimmed) {
        return { ok: false, reason: 'empty' };
      }

      try {
        const res = await fetch('/api/ai/moderate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: trimmed }),
        });

        if (!res.ok) {
          return { ok: false, reason: 'moderation_failed' };
        }

        const mod = (await res.json()) as {
          allowed?: boolean;
          reason?: string;
        };
        if (!mod.allowed) {
          return { ok: false, reason: mod.reason || 'rejected' };
        }
      } catch {
        return { ok: false, reason: 'moderation_failed' };
      }

      const currentGuest = guestRef.current;
      let comment: BoothComment = {
        id: makeId('comment'),
        boothId,
        authorGuestId: currentGuest.id,
        authorName: currentGuest.name,
        authorAvatar: currentGuest.avatar,
        body: trimmed,
        createdAt: new Date().toISOString(),
      };

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('comments')
            .insert({
              booth_id: boothId,
              author_guest_id: currentGuest.id,
              author_name: currentGuest.name,
              author_avatar: currentGuest.avatar,
              body: trimmed,
            })
            .select()
            .single();

          if (!error && data) {
            comment = mapDbComment(data as DbCommentRow);
          }
        } catch {
          // Keep optimistic local comment if remote insert fails.
        }
      }

      setCommentsByBooth((prev) => {
        const nextList = mergeCommentLists(prev[boothId] ?? [], [comment]);
        const next = { ...prev, [boothId]: nextList };
        writeStoredComments(next);
        return next;
      });
      postBroadcast({
        type: 'comment-add',
        tabId: tabIdRef.current,
        comment,
      });

      return { ok: true };
    },
    [postBroadcast]
  );

  const getBoothById = useCallback(
    async (id: string): Promise<Booth | null> => {
      if (!id || RETIRED_BOOTH_IDS.has(id)) return null;

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('booths')
            .select('*')
            .eq('id', id)
            .maybeSingle();

          if (!error && data) {
            const remoteBooth = mapDbBooth(data as DbBoothRow);
            const localMatch =
              boothsRef.current.find((b) => b.id === id) ??
              readStoredBooths().find((b) => b.id === id);
            const enriched: Booth =
              localMatch && localMatch.updatedAt === remoteBooth.updatedAt
                ? {
                    ...remoteBooth,
                    media:
                      (remoteBooth.media?.length ?? 0) >=
                      (localMatch.media?.length ?? 0)
                        ? remoteBooth.media
                        : localMatch.media,
                    highlights:
                      remoteBooth.highlights ?? localMatch.highlights,
                  }
                : remoteBooth;
            if (hydratedRef.current) {
              setAllBooths((prev) => {
                const next = mergeBoothLists(prev, [enriched]);
                boothsRef.current = next;
                writeStoredBooths(next);
                return next;
              });
            }
            return enriched;
          }
        } catch {
          // Fall back to local caches.
        }
      }

      const inState = boothsRef.current.find((b) => b.id === id);
      if (inState) return inState;

      const inStorage = readStoredBooths().find((b) => b.id === id);
      if (inStorage) return inStorage;

      const inSeed = SEED_DEMO_BOOTHS.find((b) => b.id === id);
      return inSeed ?? null;
    },
    []
  );

  const onlineCount = Math.max(1, 1 + onlinePlayers.length);

  const value = useMemo<VenueContextValue>(
    () => ({
      activeEventId,
      setActiveEventId,
      guest,
      updateGuest,
      venueTheme,
      setVenueTheme,
      booths,
      onlinePlayers,
      onlineCount,
      myPosition,
      setMyPosition,
      emojiBursts,
      sendEmoji,
      likedBoothIds,
      hasLikedBooth,
      getMyBooth,
      getFirstEmptySlot,
      claimOrUpdateBooth,
      commentsByBooth,
      loadComments,
      addComment,
      getBoothById,
    }),
    [
      activeEventId,
      setActiveEventId,
      guest,
      updateGuest,
      venueTheme,
      setVenueTheme,
      booths,
      onlinePlayers,
      onlineCount,
      myPosition,
      setMyPosition,
      emojiBursts,
      sendEmoji,
      likedBoothIds,
      hasLikedBooth,
      getMyBooth,
      getFirstEmptySlot,
      claimOrUpdateBooth,
      commentsByBooth,
      loadComments,
      addComment,
      getBoothById,
    ]
  );

  return (
    <VenueContext.Provider value={value}>{children}</VenueContext.Provider>
  );
}

export function useVenue(): VenueContextValue {
  const ctx = useContext(VenueContext);
  if (!ctx) {
    throw new Error('useVenue must be used within a VenueProvider');
  }
  return ctx;
}
