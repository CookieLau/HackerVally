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
  TOTAL_BOOTHS,
  getBoothRect,
} from '@/lib/constants';
import { DEFAULT_AVATAR, getOrCreateGuest, saveGuest } from '@/lib/guest';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { sanitizeDemoUrl } from '@/lib/url';
import type {
  AvatarConfig,
  Booth,
  BoothComment,
  BoothInput,
  BoothThemeId,
  EmojiBurst,
  GuestProfile,
  OnlinePlayer,
  QuickEmoji,
} from '@/types';

const BOOTHS_STORAGE_KEY = 'hv_booths';
const LIKED_STORAGE_KEY = 'hv_liked';
const COMMENTS_STORAGE_KEY = 'hv_comments';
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
  guest: GuestProfile;
  updateGuest: (partial: Partial<GuestProfile>) => void;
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

interface DbBoothRow {
  id: string;
  event_id: string;
  slot_index: number;
  owner_guest_id: string;
  owner_name: string;
  owner_email: string | null;
  owner_avatar: AvatarConfig;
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
  | { type: 'presence'; tabId: string; player: OnlinePlayer }
  | { type: 'leave'; tabId: string }
  | { type: 'emoji'; tabId: string; burst: EmojiBurst }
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

function mapDbBooth(row: DbBoothRow): Booth {
  return {
    id: row.id,
    eventId: row.event_id,
    slotIndex: row.slot_index,
    ownerGuestId: row.owner_guest_id,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email ?? undefined,
    ownerAvatar: row.owner_avatar ?? DEFAULT_AVATAR,
    projectName: row.project_name,
    tagline: row.tagline ?? '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    demoUrl: row.demo_url ?? '',
    theme: row.theme ?? 'hacker-green',
    likesCount: typeof row.likes_count === 'number' ? row.likes_count : 0,
    isDemo: Boolean(row.is_demo),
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
    owner_avatar: booth.ownerAvatar,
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

function readStoredBooths(): Booth[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOTHS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Booth[]) : [];
  } catch {
    return [];
  }
}

function writeStoredBooths(booths: Booth[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOTHS_STORAGE_KEY, JSON.stringify(booths));
  } catch {
    // Ignore storage quota errors.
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
  const bySlot = new Map<number, Booth>();
  for (const list of sources) {
    for (const booth of list) {
      if (
        typeof booth?.slotIndex !== 'number' ||
        booth.slotIndex < 0 ||
        booth.slotIndex >= TOTAL_BOOTHS
      ) {
        continue;
      }
      const existing = bySlot.get(booth.slotIndex);
      if (!existing) {
        bySlot.set(booth.slotIndex, booth);
        continue;
      }
      // Prefer real booths over seed demo booths in the same slot; otherwise pick newer/higher likes.
      if (existing.isDemo && !booth.isDemo) {
        bySlot.set(booth.slotIndex, booth);
      } else if (!existing.isDemo && booth.isDemo) {
        continue;
      } else {
        const existingTs = Date.parse(existing.updatedAt || '') || 0;
        const incomingTs = Date.parse(booth.updatedAt || '') || 0;
        const mergedLikes =
          existing.id === booth.id
            ? Math.max(existing.likesCount, booth.likesCount)
            : booth.likesCount;
        if (incomingTs >= existingTs) {
          bySlot.set(booth.slotIndex, { ...booth, likesCount: mergedLikes });
        } else {
          bySlot.set(booth.slotIndex, { ...existing, likesCount: mergedLikes });
        }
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
  const [guest, setGuest] = useState<GuestProfile>(INITIAL_GUEST);
  const [booths, setBooths] = useState<Booth[]>(SEED_DEMO_BOOTHS);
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

  const guestRef = useRef<GuestProfile>(guest);
  guestRef.current = guest;

  const boothsRef = useRef<Booth[]>(booths);
  boothsRef.current = booths;

  const myPositionRef = useRef<PlayerPosition>(myPosition);
  myPositionRef.current = myPosition;

  const likedRef = useRef<Set<string>>(new Set());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const supabaseChannelRef = useRef<ReturnType<
    NonNullable<typeof supabase>['channel']
  > | null>(null);
  const remotePlayersRef = useRef<Map<string, OnlinePlayer>>(new Map());
  const lastBroadcastPosAtRef = useRef<number>(0);
  const hydratedRef = useRef<boolean>(false);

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

  const pushEmojiBurst = useCallback((burst: EmojiBurst) => {
    setEmojiBursts((prev) => [...prev.slice(-40), burst]);
  }, []);

  // Hydrate guest, localStorage caches, Supabase initial data, and Realtime/BroadcastChannel sync.
  useEffect(() => {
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
    setBooths(initialMerged);
    writeStoredBooths(initialMerged);
    hydratedRef.current = true;

    let isMounted = true;

    // Fetch shared booths & likes from Supabase when configured.
    if (isSupabaseConfigured && supabase) {
      void (async () => {
        try {
          const { data: dbBooths, error: boothsErr } = await supabase
            .from('booths')
            .select('*')
            .eq('event_id', EVENT_CONFIG.id)
            .order('slot_index', { ascending: true });

          if (!boothsErr && Array.isArray(dbBooths) && isMounted) {
            const mapped = (dbBooths as DbBoothRow[]).map(mapDbBooth);
            const merged = mergeBoothLists(
              SEED_DEMO_BOOTHS,
              readStoredBooths(),
              mapped
            );
            boothsRef.current = merged;
            setBooths(merged);
            writeStoredBooths(merged);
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

      const buildSelfPlayer = (): OnlinePlayer => ({
        guestId: guestRef.current.id,
        name: guestRef.current.name,
        avatar: guestRef.current.avatar,
        x: myPositionRef.current.x,
        y: myPositionRef.current.y,
        facing: myPositionRef.current.facing,
        isMoving: myPositionRef.current.isMoving,
        lastSeen: Date.now(),
      });

      bc.onmessage = (event: MessageEvent<VenueBroadcastMessage>) => {
        const msg = event.data;
        if (!msg || msg.tabId === tabIdRef.current) return;

        if (msg.type === 'presence') {
          remotePlayersRef.current.set(msg.tabId, {
            ...msg.player,
            lastSeen: Date.now(),
          });
          syncOnlinePlayersState();
        } else if (msg.type === 'leave') {
          remotePlayersRef.current.delete(msg.tabId);
          syncOnlinePlayersState();
        } else if (msg.type === 'emoji') {
          pushEmojiBurst(msg.burst);
        } else if (msg.type === 'booth-upsert') {
          setBooths((prev) => {
            const next = mergeBoothLists(prev, [msg.booth]);
            boothsRef.current = next;
            writeStoredBooths(next);
            return next;
          });
        } else if (msg.type === 'booth-like') {
          setBooths((prev) => {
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
        player: buildSelfPlayer(),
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
          const state = channel.presenceState<OnlinePlayer>();
          for (const [key, presences] of Object.entries(state)) {
            if (key === tabIdRef.current) continue;
            const latest = presences[presences.length - 1];
            if (latest) {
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
          const data = payload as { tabId?: string; player?: OnlinePlayer };
          if (!data?.tabId || data.tabId === tabIdRef.current || !data.player) {
            return;
          }
          remotePlayersRef.current.set(data.tabId, {
            ...data.player,
            lastSeen: Date.now(),
          });
          syncOnlinePlayersState();
        })
        .on('broadcast', { event: 'emoji-burst' }, ({ payload }) => {
          const data = payload as { tabId?: string; burst?: EmojiBurst };
          if (!data?.burst || data.tabId === tabIdRef.current) return;
          pushEmojiBurst(data.burst);
        })
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'booths',
            filter: `event_id=eq.${EVENT_CONFIG.id}`,
          },
          (payload) => {
            const row = payload.new as DbBoothRow | undefined;
            if (!row?.id) return;
            const incoming = mapDbBooth(row);
            setBooths((prev) => {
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
              guestId: guestRef.current.id,
              name: guestRef.current.name,
              avatar: guestRef.current.avatar,
              x: myPositionRef.current.x,
              y: myPositionRef.current.y,
              facing: myPositionRef.current.facing,
              isMoving: myPositionRef.current.isMoving,
              lastSeen: Date.now(),
            });
          }
        });
    }

    const heartbeatTimer = window.setInterval(() => {
      const player: OnlinePlayer = {
        guestId: guestRef.current.id,
        name: guestRef.current.name,
        avatar: guestRef.current.avatar,
        x: myPositionRef.current.x,
        y: myPositionRef.current.y,
        facing: myPositionRef.current.facing,
        isMoving: myPositionRef.current.isMoving,
        lastSeen: Date.now(),
      };
      postBroadcast({
        type: 'presence',
        tabId: tabIdRef.current,
        player,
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
  }, [postBroadcast, pushEmojiBurst, syncOnlinePlayersState]);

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
                ownerAvatar: next.avatar,
                updatedAt: nowIso,
              }
            : b
        );
        boothsRef.current = updatedBooths;
        setBooths(updatedBooths);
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
                      owner_avatar: b.ownerAvatar,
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

      const player: OnlinePlayer = {
        guestId: next.id,
        name: next.name,
        avatar: next.avatar,
        x: myPositionRef.current.x,
        y: myPositionRef.current.y,
        facing: myPositionRef.current.facing,
        isMoving: myPositionRef.current.isMoving,
        lastSeen: Date.now(),
      };
      postBroadcast({ type: 'presence', tabId: tabIdRef.current, player });
      if (supabaseChannelRef.current) {
        void supabaseChannelRef.current.track(player);
      }
    },
    [postBroadcast]
  );

  const setMyPosition = useCallback(
    (
      x: number,
      y: number,
      facing: 'left' | 'right',
      isMoving: boolean
    ) => {
      const next: PlayerPosition = { x, y, facing, isMoving };
      myPositionRef.current = next;
      setMyPositionState(next);

      const now = Date.now();
      if (!isMoving || now - lastBroadcastPosAtRef.current >= 65) {
        lastBroadcastPosAtRef.current = now;
        const player: OnlinePlayer = {
          guestId: guestRef.current.id,
          name: guestRef.current.name,
          avatar: guestRef.current.avatar,
          x,
          y,
          facing,
          isMoving,
          lastSeen: now,
        };
        postBroadcast({ type: 'presence', tabId: tabIdRef.current, player });
        if (supabaseChannelRef.current) {
          void supabaseChannelRef.current.send({
            type: 'broadcast',
            event: 'player-move',
            payload: { tabId: tabIdRef.current, player },
          });
        }
      }
    },
    [postBroadcast]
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
      postBroadcast({ type: 'emoji', tabId: tabIdRef.current, burst });
      if (supabaseChannelRef.current) {
        void supabaseChannelRef.current.send({
          type: 'broadcast',
          event: 'emoji-burst',
          payload: { tabId: tabIdRef.current, burst },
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
        setBooths((prev) => {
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
    for (let i = 0; i < TOTAL_BOOTHS; i += 1) {
      if (!occupied.has(i)) return i;
    }
    return null;
  }, [booths]);

  const claimOrUpdateBooth = useCallback(
    async (input: BoothInput): Promise<{ booth?: Booth; error?: string }> => {
      const projectName = (input.projectName ?? '').trim();
      if (!projectName) {
        return { error: 'Project name is required' };
      }

      if (
        typeof input.slotIndex !== 'number' ||
        input.slotIndex < 0 ||
        input.slotIndex >= TOTAL_BOOTHS
      ) {
        return { error: 'Invalid booth slot selected' };
      }

      const sanitized = sanitizeDemoUrl(input.demoUrl);
      if (!sanitized.valid) {
        return { error: sanitized.error || 'Please enter a valid demo URL' };
      }

      const currentGuest = guestRef.current;
      const occupant = boothsRef.current.find(
        (b) => b.slotIndex === input.slotIndex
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

      // Sync optional builder name/email back to guest profile.
      if (
        ownerName !== currentGuest.name ||
        ownerEmail !== currentGuest.email
      ) {
        const updatedGuest: GuestProfile = {
          ...currentGuest,
          name: ownerName,
          email: ownerEmail,
        };
        guestRef.current = updatedGuest;
        setGuest(updatedGuest);
        saveGuest(updatedGuest);
      }

      const isUpdatingExisting = Boolean(
        occupant && !occupant.isDemo && occupant.ownerGuestId === currentGuest.id
      );

      const booth: Booth = {
        id: isUpdatingExisting && occupant
          ? occupant.id
          : `booth-${slugify(projectName)}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: EVENT_CONFIG.id,
        slotIndex: input.slotIndex,
        ownerGuestId: currentGuest.id,
        ownerName,
        ownerEmail,
        ownerAvatar: guestRef.current.avatar,
        projectName,
        tagline: (input.tagline ?? '').trim(),
        tags: cleanedTags,
        demoUrl: sanitized.url,
        theme: input.theme || 'hacker-green',
        likesCount: isUpdatingExisting && occupant ? occupant.likesCount : 0,
        isDemo: false,
        createdAt: isUpdatingExisting && occupant ? occupant.createdAt : nowIso,
        updatedAt: nowIso,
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
            const saved = mapDbBooth(data as DbBoothRow);
            setBooths((prev) => {
              const next = mergeBoothLists(prev, [saved]);
              boothsRef.current = next;
              writeStoredBooths(next);
              return next;
            });
            postBroadcast({
              type: 'booth-upsert',
              tabId: tabIdRef.current,
              booth: saved,
            });
            return { booth: saved };
          }
        } catch {
          // Fall through to localStorage + BroadcastChannel on network/client failure.
        }
      }

      setBooths((prev) => {
        const next = mergeBoothLists(prev, [booth]);
        boothsRef.current = next;
        writeStoredBooths(next);
        return next;
      });
      postBroadcast({
        type: 'booth-upsert',
        tabId: tabIdRef.current,
        booth,
      });
      return { booth };
    },
    [postBroadcast]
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
      if (!id) return null;

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('booths')
            .select('*')
            .eq('id', id)
            .maybeSingle();

          if (!error && data) {
            const remoteBooth = mapDbBooth(data as DbBoothRow);
            if (hydratedRef.current) {
              setBooths((prev) => {
                const next = mergeBoothLists(prev, [remoteBooth]);
                boothsRef.current = next;
                writeStoredBooths(next);
                return next;
              });
            }
            return remoteBooth;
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
      guest,
      updateGuest,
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
      guest,
      updateGuest,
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
