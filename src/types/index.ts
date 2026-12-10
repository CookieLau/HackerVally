export type Language = 'en' | 'zh';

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

export interface GuestProfile {
  id: string;
  name: string;
  email?: string;
  avatar: AvatarConfig;
}

export interface Booth {
  id: string;
  eventId: string;
  slotIndex: number;
  ownerGuestId: string;
  ownerName: string;
  ownerEmail?: string;
  ownerAvatar: AvatarConfig;
  projectName: string;
  tagline: string;
  tags: string[];
  demoUrl: string;
  theme: BoothThemeId;
  likesCount: number;
  isDemo: boolean;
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
  theme: BoothThemeId;
  ownerName?: string;
  ownerEmail?: string;
}
