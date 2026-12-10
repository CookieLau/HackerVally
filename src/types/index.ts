export type Language = 'en' | 'zh';

export type EventAccessMode = 'public' | 'participants_only';

export interface HackathonEvent {
  id: string;
  slug: string;
  name: string;
  venue: string;
  dateLabel: string;
  sponsors: string[];
  accessMode: EventAccessMode;
  officialUrl?: string;
  introEn: string;
  introZh: string;
  coverImage?: string;
  accentColor: string;
  eligibleEmails: string[];
  isLive?: boolean;
}

export interface AuthSession {
  mode: 'luma' | 'guest';
  email?: string;
  verifiedAt?: string;
}

export type AvatarAccessory = 'none' | 'glasses' | 'cap' | 'headphones' | 'crown';

export interface AvatarConfig {
  skinColor: string;
  hairColor: string;
  hoodieColor: string;
  accessory: AvatarAccessory;
}

export type BoothThemeId =
  | 'hacker-green'
  | 'fintech-purple'
  | 'cyber-orange'
  | 'neon-pink';

export type VenueThemeId = 'neon-geek' | 'warm-daylight' | 'retro-pastel';

export interface BoothMediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  caption?: string;
}

export interface GuestProfile {
  id: string;
  name: string;
  email?: string;
  socialHandle?: string;
  personalUrl?: string;
  avatar: AvatarConfig;
}

export interface Booth {
  id: string;
  eventId: string;
  slotIndex: number;
  ownerGuestId: string;
  ownerName: string;
  ownerEmail?: string;
  ownerSocial?: string;
  ownerWebsite?: string;
  ownerAvatar: AvatarConfig;
  projectName: string;
  tagline: string;
  tags: string[];
  demoUrl: string;
  websiteUrl?: string;
  githubUrl?: string;
  theme: BoothThemeId;
  likesCount: number;
  isDemo: boolean;
  media?: BoothMediaItem[];
  highlights?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BoothComment {
  id: string;
  boothId: string;
  authorGuestId: string;
  authorName: string;
  authorAvatar: AvatarConfig;
  body: string;
  createdAt: string;
}

export interface OnlinePlayer {
  guestId: string;
  name: string;
  email?: string;
  socialHandle?: string;
  personalUrl?: string;
  avatar: AvatarConfig;
  x: number;
  y: number;
  facing: 'left' | 'right';
  isMoving: boolean;
  lastSeen: number;
}

export type QuickEmoji = '🔥' | '🚀' | '🤯' | '💚' | '👏';

export interface EmojiBurst {
  id: string;
  emoji: QuickEmoji | string;
  x: number;
  y: number;
  boothId?: string;
  senderName: string;
  createdAt: number;
}

export interface BoothInput {
  slotIndex: number;
  projectName: string;
  tagline: string;
  tags: string[];
  demoUrl: string;
  websiteUrl?: string;
  githubUrl?: string;
  theme: BoothThemeId;
  ownerName?: string;
  ownerEmail?: string;
  ownerSocial?: string;
  ownerWebsite?: string;
  media?: BoothMediaItem[];
  highlights?: string[];
}
