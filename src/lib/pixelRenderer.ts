import {
  BOOTH_THEMES,
  EVENT_CONFIG,
  LOBBY_SPAWN,
  STAGE_RECT,
  TOTAL_BOOTHS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  getBoothRect,
} from '@/lib/constants';
import { drawQAvatar, pxRect } from '@/lib/pixelSprites';
import type {
  AvatarConfig,
  Booth,
  EmojiBurst,
  GuestProfile,
  Language,
  OnlinePlayer,
} from '@/types';

export interface RenderWorldParams {
  ctx: CanvasRenderingContext2D;
  viewportWidth: number;
  viewportHeight: number;
  camera: { x: number; y: number };
  now: number;
  epochNow?: number;
  lang: Language;
  guest: GuestProfile;
  booths: Booth[];
  onlinePlayers: OnlinePlayer[];
  myPosition: { x: number; y: number; facing: 'left' | 'right'; isMoving: boolean };
  walkPhase: number;
  emojiBursts: EmojiBurst[];
  selectedSlot: number | null;
  hoveredSlot: number | null;
  hoveredMe: boolean;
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
  'Tap a booth to test demos & drop emojis!',
];

const HOST_LINES_ZH = [
  '欢迎来到 Lorong AI @ One-North！',
  '点击任意虚线展位即可认领并展示项目！',
  'Supabase · Codex · Stripe 开发者日！',
  '点击展位试玩 Demo，发送表情雨互动！',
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
    guest,
    booths,
    onlinePlayers,
    myPosition,
    walkPhase,
    emojiBursts,
    selectedSlot,
    hoveredSlot,
    hoveredMe,
    walkTarget,
  } = params;

  // 1. Clear full viewport with deep obsidian ground
  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  ctx.save();
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));

  // 2. Obsidian ground grid & world perimeter
  drawObsidianGrid(ctx, camera, viewportWidth, viewportHeight);

  // 3. Central Lobby Plaza (open walkable floor area)
  drawLobbyPlaza(ctx, lang, now);

  // 4. North Main Stage (without Host NPC yet — Host renders with characters or on stage)
  drawMainStage(ctx, now);

  // 5. Expo Booth Grid header & 24 booth boards
  const boothBySlot = new Map<number, Booth>();
  for (const b of booths) {
    if (b.slotIndex >= 0 && b.slotIndex < TOTAL_BOOTHS) {
      boothBySlot.set(b.slotIndex, b);
    }
  }

  drawExpoGridHeader(ctx, lang);

  for (let slotIndex = 0; slotIndex < TOTAL_BOOTHS; slotIndex++) {
    const booth = boothBySlot.get(slotIndex) ?? null;
    drawBoothSlot(ctx, {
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
    drawWalkTarget(ctx, walkTarget.x, walkTarget.y, now);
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
  for (let slotIndex = 0; slotIndex < TOTAL_BOOTHS; slotIndex++) {
    const booth = boothBySlot.get(slotIndex);
    if (!booth) continue;
    const rect = getBoothRect(slotIndex);
    const ownerPhase = (now / 1000) * 2.4 + slotIndex * 0.7;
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
        }),
    });
  }

  // Remote online players (exclude self)
  for (const player of onlinePlayers) {
    if (player.guestId === guest.id) continue;
    const pPhase = player.isMoving ? (now / 1000) * 11 : (now / 1000) * 2.5;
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
  drawEmojiBursts(ctx, emojiBursts, now, epochNow);

  ctx.restore();
}

function drawObsidianGrid(
  ctx: CanvasRenderingContext2D,
  camera: { x: number; y: number },
  viewportWidth: number,
  viewportHeight: number
): void {
  const startX = Math.max(0, Math.floor(camera.x / 32) * 32);
  const endX = Math.min(WORLD_WIDTH, Math.ceil((camera.x + viewportWidth) / 32) * 32);
  const startY = Math.max(0, Math.floor(camera.y / 32) * 32);
  const endY = Math.min(WORLD_HEIGHT, Math.ceil((camera.y + viewportHeight) / 32) * 32);

  // World interior floor slightly distinct from out-of-bounds
  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle 32px geek-green grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.055)';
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

  // Major 128px grid lines + pixel crosshairs
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.11)';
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

  // World border frame & pixel corner brackets
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, WORLD_WIDTH - 2, WORLD_HEIGHT - 2);

  const cornerSize = 20;
  const corners = [
    [0, 0, 1, 1],
    [WORLD_WIDTH, 0, -1, 1],
    [0, WORLD_HEIGHT, 1, -1],
    [WORLD_WIDTH, WORLD_HEIGHT, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    pxRect(ctx, dx > 0 ? cx : cx - cornerSize, cy, cornerSize, 3, '#22c55e');
    pxRect(ctx, cx, dy > 0 ? cy : cy - cornerSize, 3, cornerSize, '#22c55e');
  }
}

function drawMainStage(ctx: CanvasRenderingContext2D, now: number): void {
  const { x, y, w, h } = STAGE_RECT;

  // Ambient neon stage glow
  const pulse = 0.22 + 0.08 * Math.sin(now / 500);
  ctx.fillStyle = `rgba(34, 197, 94, ${pulse * 0.35})`;
  ctx.fillRect(x - 10, y - 6, w + 20, h + 16);

  // Stage platform & stepped edge
  pxRect(ctx, x, y, w, h, '#0d1520');
  pxRect(ctx, x, y + h - 18, w, 18, '#132030');
  pxRect(ctx, x, y + h - 4, w, 4, '#22c55e');

  // Pixel border
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  // Speaker stacks on left & right of stage
  const speakerOffsets = [x + 18, x + w - 58];
  const bassBeat = Math.sin(now / 180) > 0.3 ? 1 : 0;
  for (const sx of speakerOffsets) {
    pxRect(ctx, sx, y + 24, 40, 108, '#090d12');
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx + 0.5, y + 24.5, 39, 107);
    // Top tweeter
    pxRect(ctx, sx + 12, y + 36, 16, 16, '#1e293b');
    pxRect(ctx, sx + 16, y + 40, 8, 8, '#22c55e');
    // Bottom woofer pulsing
    pxRect(ctx, sx + 8 - bassBeat, y + 68 - bassBeat, 24 + bassBeat * 2, 24 + bassBeat * 2, '#1e293b');
    pxRect(ctx, sx + 14, y + 74, 12, 12, '#0f172a');
    pxRect(ctx, sx + 17, y + 77, 6, 6, bassBeat ? '#4ade80' : '#16a34a');
    // LED meter strip
    pxRect(ctx, sx + 6, y + 108, 28, 6, '#1e293b');
    pxRect(ctx, sx + 8, y + 110, 18 + bassBeat * 6, 2, '#22c55e');
  }

  // Center backdrop LED screen
  const screenX = x + 76;
  const screenY = y + 14;
  const screenW = w - 152;
  const screenH = 104;
  pxRect(ctx, screenX, screenY, screenW, screenH, '#070b10');
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(screenX + 0.5, screenY + 0.5, screenW - 1, screenH - 1);

  // Subtle scanline stripes inside LED screen
  ctx.fillStyle = 'rgba(34, 197, 94, 0.04)';
  for (let sy = screenY + 4; sy < screenY + screenH - 2; sy += 6) {
    ctx.fillRect(screenX + 2, sy, screenW - 4, 2);
  }

  // Pixel banner title: 'Supabase Builder Day · Singapore'
  const centerX = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 20px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#052e16';
  ctx.fillText(EVENT_CONFIG.name, centerX + 2, screenY + 28);
  ctx.fillStyle = '#4ade80';
  ctx.fillText(EVENT_CONFIG.name, centerX, screenY + 26);

  // Venue pill: 'Lorong AI @ One-North'
  const venueText = `📍 ${EVENT_CONFIG.venue}`;
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const venueW = Math.ceil(ctx.measureText(venueText).width + 20);
  pxRect(ctx, centerX - venueW / 2, screenY + 44, venueW, 20, '#102418');
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 1;
  ctx.strokeRect(centerX - venueW / 2 + 0.5, screenY + 44.5, venueW - 1, 19);
  ctx.fillStyle = '#bbf7d0';
  ctx.fillText(venueText, centerX, screenY + 54.5);

  // Sponsor badges: Supabase, Codex, Stripe
  const sponsorStyles: Record<string, { bg: string; border: string; text: string; dot: string }> = {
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

  // Animated stage front footlights
  const lightCount = 14;
  const lightStep = (w - 40) / (lightCount - 1);
  for (let i = 0; i < lightCount; i++) {
    const lx = x + 20 + i * lightStep;
    const active = Math.floor(now / 220 + i) % 3 === 0;
    pxRect(ctx, lx - 3, y + h - 10, 6, 4, active ? '#86efac' : '#14532d');
  }
}

function drawLobbyPlaza(ctx: CanvasRenderingContext2D, lang: Language, now: number): void {
  const plazaW = 680;
  const plazaH = 114;
  const px = Math.round(LOBBY_SPAWN.x - plazaW / 2);
  const py = Math.round(LOBBY_SPAWN.y - plazaH / 2);

  // Subtle dark slate plaza floor pad
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(px, py, plazaW, plazaH);

  ctx.strokeStyle = 'rgba(34, 197, 94, 0.18)';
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
    pxRect(ctx, dx > 0 ? cx : cx - 10, cy, 10, 2, 'rgba(34, 197, 94, 0.45)');
    pxRect(ctx, cx, dy > 0 ? cy : cy - 10, 2, 10, 'rgba(34, 197, 94, 0.45)');
  }

  // Center spawn medallion ring
  const pulse = 0.25 + 0.1 * Math.sin(now / 600);
  ctx.strokeStyle = `rgba(34, 197, 94, ${pulse})`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(LOBBY_SPAWN.x - 42, LOBBY_SPAWN.y - 24, 84, 48);

  // Floor stencil labels
  ctx.save();
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(134, 239, 172, 0.42)';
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
    lang === 'zh' ? '▼ 下方 24 个黑客松展位' : '▼ 24 EXPO BOOTHS BELOW',
    LOBBY_SPAWN.x,
    py + plazaH - 15
  );
  ctx.restore();
}

function drawExpoGridHeader(ctx: CanvasRenderingContext2D, lang: Language): void {
  ctx.save();
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  const label =
    lang === 'zh'
      ? '━━  黑客松展区 · 4×6 = 24 个展位  ━━'
      : '━━  EXPO HALL · 4×6 = 24 BUILDER BOOTHS  ━━';
  ctx.fillText(label, WORLD_WIDTH / 2, 375);
  ctx.restore();
}

function drawBoothSlot(
  ctx: CanvasRenderingContext2D,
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
    ctx.fillStyle = isHovered || isSelected ? 'rgba(16, 40, 26, 0.72)' : 'rgba(13, 19, 28, 0.65)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    const pulse = 0.45 + 0.2 * Math.sin(now / 550 + slotIndex * 0.4);
    ctx.strokeStyle =
      isSelected
        ? '#86efac'
        : isHovered
          ? '#4ade80'
          : `rgba(34, 197, 94, ${pulse})`;
    ctx.lineWidth = isSelected || isHovered ? 2 : 1.5;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    ctx.setLineDash([]);

    // Top-left slot number
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(134, 239, 172, 0.55)';
    ctx.fillText(slotLabel, rect.x + 10, rect.y + 9);

    // Center '+ Claim Booth' / '+ 认领展位'
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = isHovered || isSelected ? '#86efac' : '#4ade80';
    ctx.fillText(
      lang === 'zh' ? '+ 认领展位' : '+ Claim Booth',
      rect.centerX,
      rect.centerY - 4
    );

    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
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

  // Outer glow on hover / selection / ambient
  if (isSelected || isHovered) {
    ctx.fillStyle = theme.glow;
    ctx.fillRect(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8);
  }

  // Main booth body
  pxRect(ctx, rect.x, rect.y, rect.w, rect.h, theme.bg);

  // Top pixel awning stripes
  const awningH = 12;
  const stripeW = 14;
  for (let sx = 0; sx < rect.w; sx += stripeW) {
    const sw = Math.min(stripeW, rect.w - sx);
    const isAlt = Math.floor(sx / stripeW) % 2 === 0;
    pxRect(ctx, rect.x + sx, rect.y, sw, awningH, isAlt ? theme.primary : theme.secondary);
  }
  pxRect(ctx, rect.x, rect.y + awningH, rect.w, 2, '#090d12');

  // Front counter rail at bottom of booth
  pxRect(ctx, rect.x, rect.y + rect.h - 24, rect.w, 24, 'rgba(9, 13, 18, 0.72)');
  pxRect(ctx, rect.x, rect.y + rect.h - 25, rect.w, 2, theme.border);

  // Crisp pixel border
  ctx.strokeStyle = isSelected ? '#ffffff' : isHovered ? theme.secondary : theme.border;
  ctx.lineWidth = isSelected ? 2.5 : 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);

  // Top-left slot number badge
  pxRect(ctx, rect.x + 8, rect.y + 18, 30, 16, 'rgba(9, 13, 18, 0.85)');
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 8.5, rect.y + 18.5, 29, 15);
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.secondary;
  ctx.fillText(slotLabel, rect.x + 23, rect.y + 26.5);

  // Top-right corner: unmistakable high-contrast DEMO badge when booth.isDemo === true
  if (booth.isDemo) {
    const demoW = 46;
    const demoH = 18;
    const demoX = rect.x + rect.w - demoW - 7;
    const demoY = rect.y + 17;
    pxRect(ctx, demoX - 1, demoY - 1, demoW + 2, demoH + 2, '#090d12');
    pxRect(ctx, demoX, demoY, demoW, demoH, '#facc15');
    ctx.strokeStyle = '#fef08a';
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
    pxRect(ctx, liveX, liveY, liveW, liveH, 'rgba(6, 40, 20, 0.9)');
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1;
    ctx.strokeRect(liveX + 0.5, liveY + 0.5, liveW - 1, liveH - 1);
    pxRect(ctx, liveX + 5, liveY + 6, 4, 4, '#4ade80');
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#86efac';
    ctx.fillText('LIVE', liveX + 12, liveY + liveH / 2 + 0.5);
  }

  // Project Name
  ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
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
    pxRect(ctx, tagX, tagY, tagW, 17, 'rgba(15, 23, 42, 0.85)');
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX + 0.5, tagY + 0.5, tagW - 1, 16);
    ctx.fillStyle = theme.secondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, tagX + 6, tagY + 9);
    tagX += tagW + 6;
  }

  // Bottom counter row: owner hint (shifted right of standX avatar) + Likes badge
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  const byLabel = truncateText(ctx, booth.ownerName, rect.w - 110);
  ctx.fillText(byLabel, rect.x + 54, rect.y + rect.h - 12);

  // Likes badge at bottom-right
  const likesText = `♥ ${booth.likesCount}`;
  const likesW = Math.ceil(ctx.measureText(likesText).width + 12);
  const likesX = rect.x + rect.w - likesW - 8;
  const likesY = rect.y + rect.h - 20;
  pxRect(ctx, likesX, likesY, likesW, 16, 'rgba(15, 23, 42, 0.92)');
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 1;
  ctx.strokeRect(likesX + 0.5, likesY + 0.5, likesW - 1, 15);
  ctx.fillStyle = '#fda4af';
  ctx.textAlign = 'center';
  ctx.fillText(likesText, likesX + likesW / 2, likesY + 8.5);

  ctx.restore();
}

function drawWalkTarget(ctx: CanvasRenderingContext2D, x: number, y: number, now: number): void {
  const pulse = 8 + Math.sin(now / 120) * 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(Math.round(x - pulse), Math.round(y - pulse * 0.5), Math.round(pulse * 2), Math.round(pulse));
  pxRect(ctx, x - 2, y - 2, 4, 4, '#22c55e');
  ctx.restore();
}

function drawEmojiBursts(
  ctx: CanvasRenderingContext2D,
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
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.fillText(burst.senderName, bx, by + 16);
    }
  }
  ctx.restore();
}

export type WorldHitResult =
  | { type: 'me' }
  | { type: 'booth'; slotIndex: number; booth: Booth | null }
  | { type: 'ground'; x: number; y: number };

/**
 * Hit-test a world coordinate against own avatar, booth slots (including owner avatar), or ground.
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
    return { type: 'me' };
  }

  const boothBySlot = new Map<number, Booth>();
  for (const b of booths) {
    boothBySlot.set(b.slotIndex, b);
  }

  // 2. Check all 24 booth slots (board rect or owner avatar standing in front)
  for (let slotIndex = 0; slotIndex < TOTAL_BOOTHS; slotIndex++) {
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
      return { type: 'booth', slotIndex, booth };
    }
  }

  // 3. Open ground
  return {
    type: 'ground',
    x: Math.max(24, Math.min(WORLD_WIDTH - 24, worldX)),
    y: Math.max(28, Math.min(WORLD_HEIGHT - 28, worldY)),
  };
}

/**
 * Check whether a player foot position (x, y) collides with solid booth/stage structures.
 */
export function isPositionBlocked(x: number, y: number): boolean {
  if (x < 22 || x > WORLD_WIDTH - 22 || y < 28 || y > WORLD_HEIGHT - 24) {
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

  // Booth boards (inset slightly so all 24 aisles remain comfortably walkable)
  for (let i = 0; i < TOTAL_BOOTHS; i++) {
    const r = getBoothRect(i);
    if (x >= r.x + 8 && x <= r.x + r.w - 8 && y >= r.y + 18 && y <= r.y + r.h - 2) {
      return true;
    }
  }

  return false;
}
