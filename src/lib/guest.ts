import {
  ACCESSORIES,
  HAIR_PALETTE,
  HOODIE_PALETTE,
  SKIN_PALETTE,
} from '@/lib/constants';
import type { AvatarAccessory, AvatarConfig, GuestProfile } from '@/types';

const GUEST_STORAGE_KEY = 'hv_guest';

const GEEK_PREFIXES = [
  'Builder',
  'Hacker',
  'Shipper',
  'Maker',
  'Coder',
  'Runner',
  'Craft',
  'Pixel',
];

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function generateGuestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `guest-${crypto.randomUUID()}`;
  }
  return `guest-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
}

function generateGeekHandle(): string {
  const prefix = pickRandom(GEEK_PREFIXES);
  const num = Math.floor(100 + Math.random() * 900);
  return `${prefix}#${num}`;
}

export function randomAvatar(): AvatarConfig {
  return {
    skinColor: pickRandom(SKIN_PALETTE),
    hairColor: pickRandom(HAIR_PALETTE),
    hoodieColor: pickRandom(HOODIE_PALETTE),
    accessory: pickRandom(ACCESSORIES).id,
  };
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skinColor: SKIN_PALETTE[1],
  hairColor: HAIR_PALETTE[0],
  hoodieColor: HOODIE_PALETTE[0],
  accessory: 'glasses',
};

function isValidAccessory(value: unknown): value is AvatarAccessory {
  return (
    value === 'none' ||
    value === 'glasses' ||
    value === 'cap' ||
    value === 'headphones' ||
    value === 'crown'
  );
}

function parseStoredGuest(raw: string | null): GuestProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GuestProfile>;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      !parsed.id.trim() ||
      typeof parsed.name !== 'string' ||
      !parsed.name.trim() ||
      !parsed.avatar ||
      typeof parsed.avatar.skinColor !== 'string' ||
      typeof parsed.avatar.hairColor !== 'string' ||
      typeof parsed.avatar.hoodieColor !== 'string' ||
      !isValidAccessory(parsed.avatar.accessory)
    ) {
      return null;
    }
    return {
      id: parsed.id,
      name: parsed.name,
      email:
        typeof parsed.email === 'string' && parsed.email.trim()
          ? parsed.email.trim()
          : undefined,
      socialHandle:
        typeof parsed.socialHandle === 'string' && parsed.socialHandle.trim()
          ? parsed.socialHandle.trim()
          : undefined,
      personalUrl:
        typeof parsed.personalUrl === 'string' && parsed.personalUrl.trim()
          ? parsed.personalUrl.trim()
          : undefined,
      avatar: parsed.avatar,
    };
  } catch {
    return null;
  }
}

export function saveGuest(profile: GuestProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage access failures.
  }
}

export function getOrCreateGuest(): GuestProfile {
  if (typeof window === 'undefined') {
    return {
      id: 'guest-ssr',
      name: 'Builder#000',
      avatar: DEFAULT_AVATAR,
    };
  }

  try {
    const existing = parseStoredGuest(window.localStorage.getItem(GUEST_STORAGE_KEY));
    if (existing) {
      return existing;
    }
  } catch {
    // Fall through to create a fresh guest profile.
  }

  const created: GuestProfile = {
    id: generateGuestId(),
    name: generateGeekHandle(),
    avatar: randomAvatar(),
  };
  saveGuest(created);
  return created;
}
