import {
  BOOTH_COLS,
  BOOTH_THEMES,
  EVENT_CONFIG,
  LOBBY_SPAWN,
  STAGE_RECT,
  VENUE_THEMES,
  WORLD_WIDTH,
  getBoothRect,
  getDynamicBoothCount,
  getWorldHeight,
} from '@/lib/constants';
import type { VenueThemeSpec } from '@/lib/constants';
import { drawQAvatar, pxRect } from '@/lib/pixelSprites';
import type {
  AvatarConfig,
  Booth,
  EmojiBurst,
  GuestProfile,
  Language,
  OnlinePlayer,
  VenueThemeId,
} from '@/types';

export interface RenderWorldParams {
  ctx: CanvasRenderingContext2D;
  viewportWidth: number;
  viewportHeight: number;
  camera: { x: number; y: number };
  now: number;
  epochNow?: number;
  lang: Language;
  venueTheme?: VenueThemeId;
  guest: GuestProfile;
  booths: Booth[];
  onlinePlayers: OnlinePlayer[];
  myPosition: { x: number; y: number; facing: 'left' | 'right'; isMoving: boolean };
  walkPhase: number;
  emojiBursts: EmojiBurst[];
  selectedSlot: number | null;
  hoveredSlot: number | null;
  hoveredMe: boolean;
  hoveredStage?: boolean;
  hoveredAvatarKey?: string | null;
  walkTarget: { x: number; y: number; createdAt: number } | null;
}

const HOST_AVATAR: AvatarConfig = {
  skinColor: '#f1c27d',
  hairColor: '#0f172a',
  hoodieColor: '#22c55e',
  accessory: 'glasses',
};

const HOST_LINES_EN = [
  'Welcome to Lorong AI @ One-North!',
  'Click any dashed booth to claim & ship!',
  'Supabase · Codex · Stripe Builder Day!',
  'Hover any avatar to connect with builders!',
];

const HOST_LINES_ZH = [
  '欢迎来到 Lorong AI @ One-North！',
  '点击任意虚线展位即可认领并展示项目！',
  'Supabase · Codex · Stripe 开发者日！',
  '悬停任意小人即可查看作者联系方式！',
];

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

export function renderWorld(params: RenderWorldParams): void {
  const {
    ctx,
    viewportWidth,
    viewportHeight,
    camera,
    now,
    epochNow = Date.now(),
    lang,
    venueTheme = 'warm-daylight',
    guest,
    booths,
    onlinePlayers,
    myPosition,
    walkPhase,
    emojiBursts,
    selectedSlot,
    hoveredSlot,
    hoveredMe,
    hoveredStage = false,
    hoveredAvatarKey = null,
    walkTarget,
  } = params;

  const vt = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];
  const totalBooths = getDynamicBoothCount(booths);
  const worldHeight = getWorldHeight(totalBooths);

  // 1. Clear full viewport with venue floor background
  ctx.fillStyle = vt.floorBg;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  ctx.save();
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));

  // 2. Floor grid & world perimeter
  drawFloorGrid(ctx, vt, camera, viewportWidth, viewportHeight, worldHeight);

  // 3. Central Lobby Plaza (open walkable floor area)
  drawLobbyPlaza(ctx, vt, lang, now);

  // 4. North Main Stage
  drawMainStage(ctx, vt, now, lang, hoveredStage);

  // 5. Expo Booth Grid header & dynamic booth boards
  const boothBySlot = new Map<number, Booth>();
  for (const b of booths) {
    if (b.slotIndex >= 0 && b.slotIndex < totalBooths) {
      boothBySlot.set(b.slotIndex, b);
    }
  }

  drawExpoGridHeader(ctx, vt, lang, totalBooths);

  const visibleTop = camera.y - 60;
  const visibleBottom = camera.y + viewportHeight + 60;

  for (let slotIndex = 0; slotIndex < totalBooths; slotIndex++) {
    const rect = getBoothRect(slotIndex);
    if (rect.y + rect.h < visibleTop || rect.y > visibleBottom) continue;
    const booth = boothBySlot.get(slotIndex) ?? null;
    drawBoothSlot(ctx, vt, {
      slotIndex,
      booth,
      lang,
      now,
      isSelected: selectedSlot === slotIndex,
      isHovered: hoveredSlot === slotIndex,
    });
  }

  // 6. Ground walk-target reticle
  if (walkTarget) {
    drawWalkTarget(ctx, vt, walkTarget.x, walkTarget.y, now);
  }

  // 7. Y-sorted Q-version avatars (Host NPC, Booth Owners, Remote Players, Local Player)
  interface CharacterRenderItem {
    y: number;
    draw: () => void;
  }

  const characters: CharacterRenderItem[] = [];

  // Host NPC standing on front-left stage apron so speech bubble sits cleanly below sponsor pills
  const hostX = STAGE_RECT.x + 120;
  const hostY = STAGE_RECT.y + STAGE_RECT.h - 10;
  const hostLines = lang === 'zh' ? HOST_LINES_ZH : HOST_LINES_EN;
  const lineIndex = Math.floor(now / 4500) % hostLines.length;
  const hostPhase = (now / 1000) * 3.2;

  characters.push({
    y: hostY,
    draw: () =>
      drawQAvatar(ctx, {
        avatar: HOST_AVATAR,
        x: hostX,
        y: hostY,
        facing: 'right',
        isMoving: false,
        walkPhase: hostPhase,
        name: lang === 'zh' ? '活动主持 Host' : 'Stage Host',
        isHost: true,
        speechBubble: hostLines[lineIndex],
        speechBubblePlacement: 'right',
      }),
  });

  // Booth owner Q-avatars standing at standX / standY
  for (let slotIndex = 0; slotIndex < totalBooths; slotIndex++) {
    const booth = boothBySlot.get(slotIndex);
    if (!booth) continue;
    const rect = getBoothRect(slotIndex);
    if (rect.standY + 30 < visibleTop || rect.standY - 60 > visibleBottom) continue;

    // Suppress duplicate static copy if local player is standing at their own booth (within 90px)
    const isSelfAtOwnBooth =
      booth.ownerGuestId === guest.id &&
      Math.hypot(myPosition.x - rect.standX, myPosition.y - rect.standY) <= 90;
    if (isSelfAtOwnBooth) continue;

    const ownerPhase = (now / 1000) * 2.4 + slotIndex * 0.7;
    const isHoveredOwner = hoveredAvatarKey === `booth-${booth.id}`;
    characters.push({
      y: rect.standY,
      draw: () =>
        drawQAvatar(ctx, {
          avatar: booth.ownerAvatar,
          x: rect.standX,
          y: rect.standY,
          facing: 'right',
          isMoving: false,
          walkPhase: ownerPhase,
          scale: 0.92,
          name: booth.ownerName,
          isHovered: isHoveredOwner,
        }),
    });
  }

  // Remote online players (exclude self)
  for (const player of onlinePlayers) {
    if (player.guestId === guest.id) continue;
    const pPhase = player.isMoving ? (now / 1000) * 11 : (now / 1000) * 2.5;
    const isHoveredRemote = hoveredAvatarKey === `player-${player.guestId}`;
    characters.push({
      y: player.y,
      draw: () =>
        drawQAvatar(ctx, {
          avatar: player.avatar,
          x: player.x,
          y: player.y,
          facing: player.facing,
          isMoving: player.isMoving,
          walkPhase: pPhase,
          name: player.name,
          isHovered: isHoveredRemote,
        }),
    });
  }

  // Local player
  characters.push({
    y: myPosition.y,
    draw: () =>
      drawQAvatar(ctx, {
        avatar: guest.avatar,
        x: myPosition.x,
        y: myPosition.y,
        facing: myPosition.facing,
        isMoving: myPosition.isMoving,
        walkPhase,
        name: guest.name,
        isMe: true,
        isHovered: hoveredMe,
      }),
  });

  characters.sort((a, b) => a.y - b.y);
  for (const item of characters) {
    item.draw();
  }

  // 8. Floating rising EmojiBurst particles
  drawEmojiBursts(ctx, vt, emojiBursts, now, epochNow);

  ctx.restore();
}

function drawFloorGrid(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  camera: { x: number; y: number },
  viewportWidth: number,
  viewportHeight: number,
  worldHeight: number
): void {
  const startX = Math.max(0, Math.floor(camera.x / 32) * 32);
  const endX = Math.min(WORLD_WIDTH, Math.ceil((camera.x + viewportWidth) / 32) * 32);
  const startY = Math.max(0, Math.floor(camera.y / 32) * 32);
  const endY = Math.min(worldHeight, Math.ceil((camera.y + viewportHeight) / 32) * 32);

  // World interior floor
  ctx.fillStyle = vt.floorBg;
  ctx.fillRect(0, 0, WORLD_WIDTH, worldHeight);

  // Subtle 32px grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = vt.gridColor;
  ctx.beginPath();
  for (let x = startX; x <= endX; x += 32) {
    ctx.moveTo(x + 0.5, startY);
    ctx.lineTo(x + 0.5, endY);
  }
  for (let y = startY; y <= endY; y += 32) {
    ctx.moveTo(startX, y + 0.5);
    ctx.lineTo(endX, y + 0.5);
  }
  ctx.stroke();

  // Major 128px grid lines
  ctx.strokeStyle = vt.plazaBorder;
  ctx.globalAlpha = vt.isLight ? 0.45 : 0.5;
  ctx.beginPath();
  for (let x = Math.ceil(startX / 128) * 128; x <= endX; x += 128) {
    ctx.moveTo(x + 0.5, startY);
    ctx.lineTo(x + 0.5, endY);
  }
  for (let y = Math.ceil(startY / 128) * 128; y <= endY; y += 128) {
    ctx.moveTo(startX, y + 0.5);
    ctx.lineTo(endX, y + 0.5);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // World border frame & pixel corner brackets
  ctx.strokeStyle = vt.plazaBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, WORLD_WIDTH - 2, worldHeight - 2);

  const cornerSize = 20;
  const corners = [
    [0, 0, 1, 1],
    [WORLD_WIDTH, 0, -1, 1],
    [0, worldHeight, 1, -1],
    [WORLD_WIDTH, worldHeight, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    pxRect(ctx, dx > 0 ? cx : cx - cornerSize, cy, cornerSize, 3, vt.stageBorder);
    pxRect(ctx, cx, dy > 0 ? cy : cy - cornerSize, 3, cornerSize, vt.stageBorder);
  }
}

function drawMainStage(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  now: number,
  lang: Language,
  hoveredStage: boolean
): void {
  const { x, y, w, h } = STAGE_RECT;

  // Ambient stage glow
  const pulse = 0.22 + 0.08 * Math.sin(now / 500);
  ctx.save();
  ctx.globalAlpha = vt.isLight ? 0.14 : pulse * 0.35;
  ctx.fillStyle = vt.stageBorder;
  ctx.fillRect(x - 10, y - 6, w + 20, h + 16);
  ctx.restore();

  // Stage platform & stepped edge
  pxRect(ctx, x, y, w, h, vt.stageBg);
  pxRect(
    ctx,
    x,
    y + h - 18,
    w,
    18,
    vt.isLight ? '#fef3c7' : vt.id === 'retro-pastel' ? '#262f52' : '#132030'
  );
  pxRect(ctx, x, y + h - 4, w, 4, vt.stageBorder);

  // Pixel border
  ctx.strokeStyle = vt.stageBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  // Speaker stacks on left & right of stage
  const speakerOffsets = [x + 18, x + w - 58];
  const bassBeat = Math.sin(now / 180) > 0.3 ? 1 : 0;
  const spBody = vt.isLight ? '#292524' : '#090d12';
  const spBorder = vt.isLight ? '#78716c' : '#334155';
  const spCone = vt.isLight ? '#44403c' : '#1e293b';

  for (const sx of speakerOffsets) {
    pxRect(ctx, sx, y + 24, 40, 108, spBody);
    ctx.strokeStyle = spBorder;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx + 0.5, y + 24.5, 39, 107);
    // Top tweeter
    pxRect(ctx, sx + 12, y + 36, 16, 16, spCone);
    pxRect(ctx, sx + 16, y + 40, 8, 8, vt.stageBorder);
    // Bottom woofer pulsing
    pxRect(ctx, sx + 8 - bassBeat, y + 68 - bassBeat, 24 + bassBeat * 2, 24 + bassBeat * 2, spCone);
    pxRect(ctx, sx + 14, y + 74, 12, 12, spBody);
    pxRect(ctx, sx + 17, y + 77, 6, 6, bassBeat ? vt.stageSubtext : vt.stageBorder);
    // LED meter strip
    pxRect(ctx, sx + 6, y + 108, 28, 6, spCone);
    pxRect(ctx, sx + 8, y + 110, 18 + bassBeat * 6, 2, vt.stageBorder);
  }

  // Center backdrop LED screen
  const screenX = x + 76;
  const screenY = y + 14;
  const screenW = w - 152;
  const screenH = 104;
  const screenBg = vt.isLight ? '#fffdf7' : vt.id === 'retro-pastel' ? '#141930' : '#070b10';
  pxRect(ctx, screenX, screenY, screenW, screenH, screenBg);
  ctx.strokeStyle = vt.stageBorder;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(screenX + 0.5, screenY + 0.5, screenW - 1, screenH - 1);

  // Subtle scanline stripes inside LED screen
  ctx.fillStyle = vt.gridColor;
  for (let sy = screenY + 4; sy < screenY + screenH - 2; sy += 6) {
    ctx.fillRect(screenX + 2, sy, screenW - 4, 2);
  }

  // Pixel banner title: 'Supabase Builder Day · Singapore'
  const centerX = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 20px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  if (!vt.isLight) {
    ctx.fillStyle = '#052e16';
    ctx.fillText(EVENT_CONFIG.name, centerX + 2, screenY + 28);
  }
  ctx.fillStyle = vt.isLight ? vt.stageText : vt.id === 'retro-pastel' ? '#e0e7ff' : '#4ade80';
  ctx.fillText(EVENT_CONFIG.name, centerX, screenY + 26);

  // Venue pill: 'Lorong AI @ One-North'
  const venueText = `📍 ${EVENT_CONFIG.venue}`;
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const venueW = Math.ceil(ctx.measureText(venueText).width + 20);
  const venueBg = vt.isLight ? '#fef3c7' : vt.id === 'retro-pastel' ? '#252e54' : '#102418';
  pxRect(ctx, centerX - venueW / 2, screenY + 44, venueW, 20, venueBg);
  ctx.strokeStyle = vt.stageBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(centerX - venueW / 2 + 0.5, screenY + 44.5, venueW - 1, 19);
  ctx.fillStyle = vt.stageSubtext;
  ctx.fillText(venueText, centerX, screenY + 54.5);

  // Sponsor badges: Supabase, Codex, Stripe
  const sponsorStyles: Record<string, { bg: string; border: string; text: string; dot: string }> =
    vt.isLight
      ? {
          Supabase: { bg: '#ecfdf5', border: '#16a34a', text: '#14532d', dot: '#22c55e' },
          Codex: { bg: '#f5f3ff', border: '#9333ea', text: '#581c87', dot: '#a855f7' },
          Stripe: { bg: '#eef2ff', border: '#4f46e5', text: '#312e81', dot: '#6366f1' },
        }
      : {
          Supabase: { bg: '#0b2617', border: '#22c55e', text: '#86efac', dot: '#22c55e' },
          Codex: { bg: '#1e1030', border: '#a855f7', text: '#e9d5ff', dot: '#c084fc' },
          Stripe: { bg: '#111936', border: '#6366f1', text: '#c7d2fe', dot: '#818cf8' },
        };

  const badgeW = 104;
  const badgeH = 22;
  const badgeGap = 14;
  const totalSponsorW =
    EVENT_CONFIG.sponsors.length * badgeW + (EVENT_CONFIG.sponsors.length - 1) * badgeGap;
  let bx = centerX - totalSponsorW / 2;
  const by = screenY + 73;

  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  for (const sponsor of EVENT_CONFIG.sponsors) {
    const st = sponsorStyles[sponsor] ?? sponsorStyles.Supabase;
    pxRect(ctx, bx, by, badgeW, badgeH, st.bg);
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, badgeW - 1, badgeH - 1);
    // Mini pixel emblem dot
    pxRect(ctx, bx + 8, by + 7, 8, 8, st.dot);
    pxRect(ctx, bx + 10, by + 9, 4, 4, '#ffffff');
    ctx.fillStyle = st.text;
    ctx.textAlign = 'left';
    ctx.fillText(sponsor, bx + 22, by + badgeH / 2 + 0.5);
    bx += badgeW + badgeGap;
  }

  // Clickable Event Info & Link pixel pill (bottom-right stage apron, clear of Host bubble & speakers)
  const infoLabel = lang === 'zh' ? 'ℹ 比赛介绍与官网 ↗' : 'ℹ Event Info & Link ↗';
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const infoW = Math.ceil(ctx.measureText(infoLabel).width + 20);
  const infoH = 22;
  const infoX = x + w - infoW - 16;
  const infoY = y + h - 41; // y=171..193: below LED screen (154) & speaker (168), above footlights (202)
  const infoBg = hoveredStage
    ? vt.isLight
      ? '#fde68a'
      : vt.id === 'retro-pastel'
        ? '#312e81'
        : '#14532d'
    : vt.isLight
      ? '#fef3c7'
      : vt.id === 'retro-pastel'
        ? '#252e54'
        : '#0b2617';

  pxRect(ctx, infoX + 2, infoY + 2, infoW, infoH, 'rgba(0, 0, 0, 0.35)');
  pxRect(ctx, infoX, infoY, infoW, infoH, infoBg);
  ctx.strokeStyle = hoveredStage ? (vt.isLight ? '#92400e' : '#86efac') : vt.stageBorder;
  ctx.lineWidth = hoveredStage ? 1.5 : 1;
  ctx.strokeRect(infoX + 0.5, infoY + 0.5, infoW - 1, infoH - 1);
  ctx.fillStyle = vt.isLight ? '#78350f' : vt.stageSubtext;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(infoLabel, infoX + infoW / 2, infoY + infoH / 2 + 0.5);

  // Animated stage front footlights
  const lightCount = 14;
  const lightStep = (w - 40) / (lightCount - 1);
  for (let i = 0; i < lightCount; i++) {
    const lx = x + 20 + i * lightStep;
    const active = Math.floor(now / 220 + i) % 3 === 0;
    const offColor = vt.isLight ? '#fde68a' : vt.id === 'retro-pastel' ? '#312e81' : '#14532d';
    pxRect(ctx, lx - 3, y + h - 10, 6, 4, active ? vt.stageSubtext : offColor);
  }
}

function drawLobbyPlaza(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  lang: Language,
  now: number
): void {
  const plazaW = 680;
  const plazaH = 114;
  const px = Math.round(LOBBY_SPAWN.x - plazaW / 2);
  const py = Math.round(LOBBY_SPAWN.y - plazaH / 2);

  // Plaza floor pad
  ctx.fillStyle = vt.plazaBg;
  ctx.fillRect(px, py, plazaW, plazaH);

  ctx.strokeStyle = vt.plazaBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, plazaW - 1, plazaH - 1);

  // Corner pixel brackets
  const corners = [
    [px, py, 1, 1],
    [px + plazaW, py, -1, 1],
    [px, py + plazaH, 1, -1],
    [px + plazaW, py + plazaH, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    pxRect(ctx, dx > 0 ? cx : cx - 10, cy, 10, 2, vt.stageBorder);
    pxRect(ctx, cx, dy > 0 ? cy : cy - 10, 2, 10, vt.stageBorder);
  }

  // Center spawn medallion ring
  const pulse = 0.3 + 0.14 * Math.sin(now / 600);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = vt.stageBorder;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(LOBBY_SPAWN.x - 42, LOBBY_SPAWN.y - 24, 84, 48);
  ctx.restore();

  // Floor stencil labels
  ctx.save();
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = vt.isLight ? 0.72 : 0.52;
  ctx.fillStyle = vt.stageSubtext;
  ctx.fillText(
    lang === 'zh' ? '▲ 主舞台 MAIN STAGE' : '▲ MAIN STAGE',
    LOBBY_SPAWN.x,
    py + 16
  );
  ctx.fillText(
    lang === 'zh' ? '中央广场 · CENTRAL PLAZA' : 'CENTRAL PLAZA · SPAWN',
    LOBBY_SPAWN.x,
    LOBBY_SPAWN.y
  );
  ctx.fillText(
    lang === 'zh' ? '▼ 下方黑客松展区（滚轮可自由浏览）' : '▼ EXPO BOOTHS BELOW (SCROLL TO EXPLORE)',
    LOBBY_SPAWN.x,
    py + plazaH - 15
  );
  ctx.restore();
}

function drawExpoGridHeader(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  lang: Language,
  totalBooths: number
): void {
  const rows = Math.ceil(totalBooths / BOOTH_COLS);
  ctx.save();
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = vt.boothSubColor;
  const label =
    lang === 'zh'
      ? `━━  黑客松展区 · ${rows}×6 = ${totalBooths} 个展位（随提交自动扩容）  ━━`
      : `━━  EXPO BOOTHS · ${rows}×6 = ${totalBooths} SLOTS (AUTO-EXPANDS 100+)  ━━`;
  ctx.fillText(label, WORLD_WIDTH / 2, 375);
  ctx.restore();
}

function drawBoothSlot(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  opts: {
    slotIndex: number;
    booth: Booth | null;
    lang: Language;
    now: number;
    isSelected: boolean;
    isHovered: boolean;
  }
): void {
  const { slotIndex, booth, lang, now, isSelected, isHovered } = opts;
  const rect = getBoothRect(slotIndex);
  const slotLabel = `#${String(slotIndex + 1).padStart(2, '0')}`;

  if (!booth) {
    // --- UNCLAIMED SLOT ---
    ctx.save();
    ctx.fillStyle = isHovered || isSelected ? vt.plazaBg : vt.emptySlotBg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    const pulse = 0.55 + 0.25 * Math.sin(now / 550 + slotIndex * 0.4);
    ctx.globalAlpha = isSelected || isHovered ? 1 : pulse;
    ctx.strokeStyle = isSelected || isHovered ? vt.stageBorder : vt.emptySlotBorder;
    ctx.lineWidth = isSelected || isHovered ? 2 : 1.5;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Top-left slot number
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = vt.boothSubColor;
    ctx.fillText(slotLabel, rect.x + 10, rect.y + 9);

    // Center '+ Claim Booth' / '+ 认领展位'
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = vt.emptySlotText;
    ctx.fillText(
      lang === 'zh' ? '+ 认领展位' : '+ Claim Booth',
      rect.centerX,
      rect.centerY - 4
    );

    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = vt.boothSubColor;
    ctx.fillText(
      lang === 'zh' ? '点击入驻你的项目' : 'Click to claim slot',
      rect.centerX,
      rect.centerY + 15
    );
    ctx.restore();
    return;
  }

  // --- CLAIMED SLOT ---
  const theme = BOOTH_THEMES[booth.theme] ?? BOOTH_THEMES['hacker-green'];

  ctx.save();

  // Outer glow on hover / selection
  if (isSelected || isHovered) {
    ctx.fillStyle = theme.glow;
    ctx.fillRect(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8);
  }

  // Main booth body using venueTheme boothCardBg (or rich themed card in neon-geek)
  const cardBg = vt.id === 'neon-geek' ? theme.bg : vt.boothCardBg;
  pxRect(ctx, rect.x, rect.y, rect.w, rect.h, cardBg);

  // Subtle top tint inside light/dusk card
  if (vt.id !== 'neon-geek') {
    ctx.save();
    ctx.globalAlpha = vt.isLight ? 0.08 : 0.16;
    pxRect(ctx, rect.x, rect.y, rect.w, rect.h, theme.primary);
    ctx.restore();
  }

  // Top pixel awning stripes
  const awningH = 12;
  const stripeW = 14;
  for (let sx = 0; sx < rect.w; sx += stripeW) {
    const sw = Math.min(stripeW, rect.w - sx);
    const isAlt = Math.floor(sx / stripeW) % 2 === 0;
    pxRect(ctx, rect.x + sx, rect.y, sw, awningH, isAlt ? theme.primary : theme.secondary);
  }
  pxRect(ctx, rect.x, rect.y + awningH, rect.w, 2, vt.isLight ? theme.border : '#090d12');

  // Front counter rail at bottom of booth
  pxRect(
    ctx,
    rect.x,
    rect.y + rect.h - 24,
    rect.w,
    24,
    vt.isLight ? 'rgba(245, 240, 232, 0.92)' : 'rgba(9, 13, 18, 0.72)'
  );
  pxRect(ctx, rect.x, rect.y + rect.h - 25, rect.w, 2, theme.border);

  // Crisp pixel border
  ctx.strokeStyle = isSelected
    ? vt.isLight
      ? '#1c1917'
      : '#ffffff'
    : isHovered
      ? vt.isLight
        ? theme.primary
        : theme.secondary
      : theme.border;
  ctx.lineWidth = isSelected ? 2.5 : 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);

  // Top-left slot number badge
  const badgeBg = vt.isLight ? '#fafaf9' : 'rgba(9, 13, 18, 0.85)';
  const slotBadgeW = Math.max(30, slotLabel.length * 7 + 8);
  pxRect(ctx, rect.x + 8, rect.y + 18, slotBadgeW, 16, badgeBg);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 8.5, rect.y + 18.5, slotBadgeW - 1, 15);
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = vt.isLight ? vt.boothTitleColor : theme.secondary;
  ctx.fillText(slotLabel, rect.x + 8 + slotBadgeW / 2, rect.y + 26.5);

  // Top-right corner: unmistakable high-contrast DEMO badge when booth.isDemo === true
  if (booth.isDemo) {
    const demoW = 46;
    const demoH = 18;
    const demoX = rect.x + rect.w - demoW - 7;
    const demoY = rect.y + 17;
    pxRect(ctx, demoX - 1, demoY - 1, demoW + 2, demoH + 2, '#090d12');
    pxRect(ctx, demoX, demoY, demoW, demoH, '#facc15');
    ctx.strokeStyle = vt.isLight ? '#a16207' : '#fef08a';
    ctx.lineWidth = 1;
    ctx.strokeRect(demoX + 0.5, demoY + 0.5, demoW - 1, demoH - 1);
    ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090d12';
    ctx.fillText('DEMO', demoX + demoW / 2, demoY + demoH / 2 + 0.5);
  } else {
    // Subtle LIVE indicator for real builder booths
    const liveW = 38;
    const liveH = 16;
    const liveX = rect.x + rect.w - liveW - 8;
    const liveY = rect.y + 18;
    pxRect(ctx, liveX, liveY, liveW, liveH, vt.isLight ? '#dcfce7' : 'rgba(6, 40, 20, 0.9)');
    ctx.strokeStyle = vt.isLight ? '#16a34a' : '#22c55e';
    ctx.lineWidth = 1;
    ctx.strokeRect(liveX + 0.5, liveY + 0.5, liveW - 1, liveH - 1);
    pxRect(ctx, liveX + 5, liveY + 6, 4, 4, vt.isLight ? '#16a34a' : '#4ade80');
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = vt.isLight ? '#14532d' : '#86efac';
    ctx.fillText('LIVE', liveX + 12, liveY + liveH / 2 + 0.5);
  }

  // Project Name
  ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = vt.boothTitleColor;
  const title = truncateText(ctx, booth.projectName, rect.w - 20);
  ctx.fillText(title, rect.x + 10, rect.y + 52);

  // Up to 2 tags
  const visibleTags = (booth.tags || []).slice(0, 2);
  let tagX = rect.x + 10;
  const tagY = rect.y + 71;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  for (const rawTag of visibleTags) {
    const tag = truncateText(ctx, rawTag, 76);
    const tagW = Math.ceil(ctx.measureText(tag).width + 12);
    if (tagX + tagW > rect.x + rect.w - 8) break;
    pxRect(
      ctx,
      tagX,
      tagY,
      tagW,
      17,
      vt.isLight ? '#f5f5f4' : 'rgba(15, 23, 42, 0.85)'
    );
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX + 0.5, tagY + 0.5, tagW - 1, 16);
    ctx.fillStyle = vt.isLight ? '#292524' : theme.secondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, tagX + 6, tagY + 9);
    tagX += tagW + 6;
  }

  // Bottom counter row: owner hint (shifted right of standX avatar) + Likes badge
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = vt.boothSubColor;
  const byLabel = truncateText(ctx, booth.ownerName, rect.w - 110);
  ctx.fillText(byLabel, rect.x + 54, rect.y + rect.h - 12);

  // Likes badge at bottom-right
  const likesText = `♥ ${booth.likesCount}`;
  const likesW = Math.ceil(ctx.measureText(likesText).width + 12);
  const likesX = rect.x + rect.w - likesW - 8;
  const likesY = rect.y + rect.h - 20;
  pxRect(ctx, likesX, likesY, likesW, 16, vt.isLight ? '#fff1f2' : 'rgba(15, 23, 42, 0.92)');
  ctx.strokeStyle = vt.isLight ? '#e11d48' : '#fb7185';
  ctx.lineWidth = 1;
  ctx.strokeRect(likesX + 0.5, likesY + 0.5, likesW - 1, 15);
  ctx.fillStyle = vt.isLight ? '#be123c' : '#fda4af';
  ctx.textAlign = 'center';
  ctx.fillText(likesText, likesX + likesW / 2, likesY + 8.5);

  ctx.restore();
}

function drawWalkTarget(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  x: number,
  y: number,
  now: number
): void {
  const pulse = 8 + Math.sin(now / 120) * 2;
  ctx.save();
  ctx.strokeStyle = vt.stageBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(
    Math.round(x - pulse),
    Math.round(y - pulse * 0.5),
    Math.round(pulse * 2),
    Math.round(pulse)
  );
  pxRect(ctx, x - 2, y - 2, 4, 4, vt.stageBorder);
  ctx.restore();
}

function drawEmojiBursts(
  ctx: CanvasRenderingContext2D,
  vt: VenueThemeSpec,
  emojiBursts: EmojiBurst[],
  animNow: number,
  epochNow: number
): void {
  const LIFETIME_MS = 2600;
  ctx.save();
  for (const burst of emojiBursts) {
    const refNow = burst.createdAt < 1e11 ? animNow : epochNow;
    const elapsed = refNow - burst.createdAt;
    if (elapsed < 0 || elapsed > LIFETIME_MS) continue;
    const t = elapsed / LIFETIME_MS;
    const alpha = t < 0.15 ? t / 0.15 : t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
    const sway = Math.sin(t * Math.PI * 3 + burst.x * 0.05) * 12;
    const rise = t * 68;
    const scale = t < 0.12 ? 0.6 + (t / 0.12) * 0.5 : 1.1 - t * 0.15;

    const bx = burst.x + sway;
    const by = burst.y - 36 - rise;

    ctx.globalAlpha = alpha;
    ctx.font = `${Math.round(22 * scale)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(burst.emoji, bx, by);

    if (burst.senderName && t < 0.75) {
      ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.fillStyle = vt.isLight ? 'rgba(28, 25, 23, 0.85)' : 'rgba(226, 232, 240, 0.85)';
      ctx.fillText(burst.senderName, bx, by + 16);
    }
  }
  ctx.restore();
}

export interface HoveredAvatarTarget {
  key: string;
  name: string;
  avatar: AvatarConfig;
  email?: string;
  socialHandle?: string;
  website?: string;
  boothBadge?: string;
  worldX: number;
  worldY: number;
}

/**
 * Hit-test claimed booth owner avatars (standX, standY) and remote onlinePlayers avatars.
 */
export function hitTestAvatar(
  worldX: number,
  worldY: number,
  guest: GuestProfile,
  booths: Booth[],
  onlinePlayers: OnlinePlayer[]
): HoveredAvatarTarget | null {
  const boothByOwner = new Map<string, Booth>();
  const boothBySlot = new Map<number, Booth>();
  for (const b of booths) {
    boothBySlot.set(b.slotIndex, b);
    if (!b.isDemo && b.ownerGuestId) {
      boothByOwner.set(b.ownerGuestId, b);
    }
  }

  // 1. Check remote online players
  for (const player of onlinePlayers) {
    if (player.guestId === guest.id) continue;
    if (
      Math.abs(worldX - player.x) <= 28 &&
      worldY >= player.y - 54 &&
      worldY <= player.y + 18
    ) {
      const ownedBooth = boothByOwner.get(player.guestId);
      const slotStr = ownedBooth
        ? `#${String(ownedBooth.slotIndex + 1).padStart(2, '0')} · ${ownedBooth.projectName}`
        : undefined;
      return {
        key: `player-${player.guestId}`,
        name: player.name,
        avatar: player.avatar,
        email: player.email || ownedBooth?.ownerEmail,
        socialHandle: player.socialHandle || ownedBooth?.ownerSocial,
        website: player.personalUrl || ownedBooth?.ownerWebsite,
        boothBadge: slotStr,
        worldX: player.x,
        worldY: player.y,
      };
    }
  }

  // 2. Check claimed booth owner avatars at standX, standY
  const totalBooths = getDynamicBoothCount(booths);
  for (let slotIndex = 0; slotIndex < totalBooths; slotIndex++) {
    const booth = boothBySlot.get(slotIndex);
    if (!booth) continue;
    const rect = getBoothRect(slotIndex);
    if (
      Math.abs(worldX - rect.standX) <= 28 &&
      worldY >= rect.standY - 54 &&
      worldY <= rect.standY + 18
    ) {
      const isMe = booth.ownerGuestId === guest.id;
      return {
        key: `booth-${booth.id}`,
        name: isMe ? guest.name || booth.ownerName : booth.ownerName,
        avatar: isMe ? guest.avatar : booth.ownerAvatar,
        email: isMe ? guest.email || booth.ownerEmail : booth.ownerEmail,
        socialHandle: isMe ? guest.socialHandle || booth.ownerSocial : booth.ownerSocial,
        website: isMe ? guest.personalUrl || booth.ownerWebsite : booth.ownerWebsite,
        boothBadge: `#${String(booth.slotIndex + 1).padStart(2, '0')} · ${booth.projectName}`,
        worldX: rect.standX,
        worldY: rect.standY,
      };
    }
  }

  return null;
}

export type WorldHitResult =
  | { type: 'me'; kind: 'me' }
  | { type: 'booth'; kind: 'booth'; slotIndex: number; booth: Booth | null }
  | { type: 'stage'; kind: 'stage' }
  | { type: 'ground'; kind: 'ground'; x: number; y: number };

/**
 * Hit-test a world coordinate against own avatar, booth slots (including owner avatar), stage, or ground.
 */
export function hitTestWorld(
  worldX: number,
  worldY: number,
  myPosition: { x: number; y: number },
  booths: Booth[]
): WorldHitResult {
  // 1. Check own avatar first (clicking your own avatar opens Avatar Studio)
  if (
    Math.abs(worldX - myPosition.x) <= 22 &&
    worldY >= myPosition.y - 46 &&
    worldY <= myPosition.y + 18
  ) {
    return { type: 'me', kind: 'me' };
  }

  const boothBySlot = new Map<number, Booth>();
  for (const b of booths) {
    boothBySlot.set(b.slotIndex, b);
  }

  const totalBooths = getDynamicBoothCount(booths);
  const worldHeight = getWorldHeight(totalBooths);

  // 2. Check all dynamic booth slots (board rect or owner avatar standing in front)
  for (let slotIndex = 0; slotIndex < totalBooths; slotIndex++) {
    const rect = getBoothRect(slotIndex);
    const booth = boothBySlot.get(slotIndex) ?? null;

    const insideBoard =
      worldX >= rect.x &&
      worldX <= rect.x + rect.w &&
      worldY >= rect.y &&
      worldY <= rect.y + rect.h;

    const insideOwner =
      booth !== null &&
      Math.abs(worldX - rect.standX) <= 18 &&
      worldY >= rect.standY - 40 &&
      worldY <= rect.standY + 14;

    if (insideBoard || insideOwner) {
      return { type: 'booth', kind: 'booth', slotIndex, booth };
    }
  }

  // 3. Check North Main Stage (opens Event Info & Official Link modal)
  if (
    worldX >= STAGE_RECT.x &&
    worldX <= STAGE_RECT.x + STAGE_RECT.w &&
    worldY >= STAGE_RECT.y &&
    worldY <= STAGE_RECT.y + STAGE_RECT.h
  ) {
    return { type: 'stage', kind: 'stage' };
  }

  // 4. Open ground
  return {
    type: 'ground',
    kind: 'ground',
    x: Math.max(24, Math.min(WORLD_WIDTH - 24, worldX)),
    y: Math.max(40, Math.min(worldHeight - 40, worldY)),
  };
}

/**
 * Check whether a player foot position (x, y) collides with solid booth/stage structures.
 */
export function isPositionBlocked(
  x: number,
  y: number,
  booths: Pick<Booth, 'slotIndex'>[] = []
): boolean {
  const totalBooths = getDynamicBoothCount(booths);
  const worldHeight = getWorldHeight(totalBooths);

  if (x < 22 || x > WORLD_WIDTH - 22 || y < 28 || y > worldHeight - 24) {
    return true;
  }

  // Stage backdrop (allow walking onto front apron of stage, block upper LED screen & speakers)
  if (
    x >= STAGE_RECT.x + 8 &&
    x <= STAGE_RECT.x + STAGE_RECT.w - 8 &&
    y >= STAGE_RECT.y + 10 &&
    y <= STAGE_RECT.y + STAGE_RECT.h - 24
  ) {
    return true;
  }

  // Booth boards (inset slightly so all aisles remain comfortably walkable)
  for (let i = 0; i < totalBooths; i++) {
    const r = getBoothRect(i);
    if (x >= r.x + 8 && x <= r.x + r.w - 8 && y >= r.y + 18 && y <= r.y + r.h - 2) {
      return true;
    }
  }

  return false;
}
