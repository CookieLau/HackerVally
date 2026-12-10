import type { AvatarAccessory, AvatarConfig } from '@/types';

/**
 * Adjust a hex color's brightness by a percentage (-100 to 100).
 */
export function shadeColor(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return hex;

  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + Math.round((255 * percent) / 100)));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + Math.round((255 * percent) / 100)));
  const b = Math.max(0, Math.min(255, (num & 0xff) + Math.round((255 * percent) / 100)));

  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Draw a crisp pixel-snapped rectangle.
 */
export function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export interface DrawQAvatarOptions {
  avatar: AvatarConfig;
  x: number;
  y: number;
  facing: 'left' | 'right';
  isMoving?: boolean;
  walkPhase?: number;
  scale?: number;
  name?: string;
  isMe?: boolean;
  isHovered?: boolean;
  isHost?: boolean;
  speechBubble?: string;
  speechBubblePlacement?: 'top' | 'right';
}

/**
 * Renders a Q-version blocky Minecraft-like character anchored at bottom-center (x, y).
 * Dimensions at scale=1: ~26px wide, ~42px tall (plus optional accessory/crown & name pill below).
 */
export function drawQAvatar(ctx: CanvasRenderingContext2D, opts: DrawQAvatarOptions): void {
  const {
    avatar,
    x,
    y,
    facing,
    isMoving = false,
    walkPhase = 0,
    scale = 1,
    name,
    isMe = false,
    isHovered = false,
    isHost = false,
    speechBubble,
    speechBubblePlacement = 'top',
  } = opts;

  const p = 2 * scale; // 1 sprite pixel = 2px world unit at scale 1
  const cx = Math.round(x);
  const cy = Math.round(y);

  // Leg bounce & idle breath
  const stepA = isMoving ? Math.sin(walkPhase) : 0;
  const stepB = isMoving ? Math.sin(walkPhase + Math.PI) : 0;
  const leftLegLift = Math.max(0, stepA) * 2 * scale;
  const rightLegLift = Math.max(0, stepB) * 2 * scale;
  const bodyBob = isMoving
    ? -Math.abs(Math.sin(walkPhase)) * 1.5 * scale
    : Math.sin(walkPhase * 0.35) * 0.6 * scale;

  const dir = facing === 'right' ? 1 : -1;

  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(cx - 6 * p, cy - 1 * p, 12 * p, 2 * p);

  // Highlight ring under local player or hovered character
  if (isMe || isHovered) {
    ctx.strokeStyle = isMe ? '#22c55e' : '#86efac';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 7 * p, cy - 1.5 * p, 14 * p, 3 * p);
  }

  const baseY = Math.round(cy + bodyBob);

  // --- LEGS (height 4p, width 2.5p each) ---
  const pantsColor = '#1e293b';
  const shoeColor = '#0f172a';
  const legW = Math.round(2.5 * p);
  const legH = 4 * p;

  // Left leg
  const leftLegY = baseY - legH - leftLegLift;
  pxRect(ctx, cx - 3 * p, leftLegY, legW, legH - p, pantsColor);
  pxRect(ctx, cx - 3 * p, leftLegY + legH - p, legW, p, shoeColor);

  // Right leg
  const rightLegY = baseY - legH - rightLegLift;
  pxRect(ctx, cx + 0.5 * p, rightLegY, legW, legH - p, pantsColor);
  pxRect(ctx, cx + 0.5 * p, rightLegY + legH - p, legW, p, shoeColor);

  // --- HOODIE TORSO (width 9p, height 6p) ---
  const torsoW = 9 * p;
  const torsoH = 6 * p;
  const torsoX = cx - torsoW / 2;
  const torsoY = baseY - legH - torsoH;
  const hoodie = avatar.hoodieColor || '#22c55e';
  const hoodieDark = shadeColor(hoodie, -18);
  const hoodieLight = shadeColor(hoodie, 12);

  // Arms swinging gently opposite legs
  const armW = 2 * p;
  const armH = 5 * p;
  const leftArmOffset = isMoving ? stepB * 1.5 * scale : 0;
  const rightArmOffset = isMoving ? stepA * 1.5 * scale : 0;

  // Left arm
  pxRect(ctx, torsoX - armW, torsoY + leftArmOffset, armW, armH - p, hoodieDark);
  pxRect(ctx, torsoX - armW, torsoY + armH - p + leftArmOffset, armW, p, avatar.skinColor);

  // Right arm
  pxRect(ctx, torsoX + torsoW, torsoY + rightArmOffset, armW, armH - p, hoodieDark);
  pxRect(ctx, torsoX + torsoW, torsoY + armH - p + rightArmOffset, armW, p, avatar.skinColor);

  // Main hoodie body + pocket + drawstring detail
  pxRect(ctx, torsoX, torsoY, torsoW, torsoH, hoodie);
  pxRect(ctx, torsoX, torsoY, p, torsoH, hoodieDark);
  pxRect(ctx, torsoX + torsoW - p, torsoY, p, torsoH, hoodieDark);
  pxRect(ctx, torsoX + p, torsoY, torsoW - 2 * p, p, hoodieLight);
  // Kangaroo pocket
  pxRect(ctx, cx - 2.5 * p, torsoY + 3.5 * p, 5 * p, 2 * p, hoodieDark);
  // Hood strings
  pxRect(ctx, cx - 1.5 * p, torsoY + p, 0.75 * p, 2 * p, '#e2e8f0');
  pxRect(ctx, cx + 0.75 * p, torsoY + p, 0.75 * p, 2 * p, '#e2e8f0');

  if (isHost) {
    // Tiny glowing badge on host lapel
    pxRect(ctx, torsoX + torsoW - 2.5 * p, torsoY + 1.5 * p, 1.5 * p, 1.5 * p, '#facc15');
  }

  // --- Q-VERSION BIG HEAD (width 11p, height 9p) ---
  const headW = 11 * p;
  const headH = 9 * p;
  const headX = cx - headW / 2;
  const headY = torsoY - headH;
  const skin = avatar.skinColor || '#f1c27d';
  const skinShadow = shadeColor(skin, -12);

  // Dark pixel outline behind head for crispness against dark background
  pxRect(ctx, headX - 1, headY - 1, headW + 2, headH + 2, '#05080c');
  pxRect(ctx, headX, headY, headW, headH, skin);
  // Subtle chin shadow
  pxRect(ctx, headX, headY + headH - p, headW, p, skinShadow);

  // --- HAIR ---
  const hair = avatar.hairColor || '#0f172a';
  const hairHighlight = shadeColor(hair, 16);
  const hairShadow = shadeColor(hair, -16);

  // Top hair block + sideburns
  pxRect(ctx, headX - 0.5 * p, headY - p, headW + p, 3 * p, hair);
  pxRect(ctx, headX, headY - p, headW, p, hairHighlight);
  // Side locks (thicker on the back side of facing)
  const leftSideH = facing === 'right' ? 5 * p : 3 * p;
  const rightSideH = facing === 'left' ? 5 * p : 3 * p;
  pxRect(ctx, headX - 0.5 * p, headY + 2 * p, 1.5 * p, leftSideH, hairShadow);
  pxRect(ctx, headX + headW - p, headY + 2 * p, 1.5 * p, rightSideH, hairShadow);
  // Front fringe notches
  pxRect(ctx, headX + 2 * p + dir * 0.5 * p, headY + 2 * p, 2 * p, p, hair);
  pxRect(ctx, headX + 6 * p + dir * 0.5 * p, headY + 2 * p, 2 * p, p, hair);

  // --- EYES & CHEEKS ---
  const eyeY = headY + 4.5 * p;
  const leftEyeX = cx - 3 * p + dir * 0.75 * p;
  const rightEyeX = cx + 1.5 * p + dir * 0.75 * p;

  // Rosy Q-style pixel cheeks
  pxRect(ctx, leftEyeX - 0.75 * p, eyeY + 2 * p, 1.5 * p, p, 'rgba(244, 114, 182, 0.45)');
  pxRect(ctx, rightEyeX + 0.75 * p, eyeY + 2 * p, 1.5 * p, p, 'rgba(244, 114, 182, 0.45)');

  // Expressive pixel eyes
  pxRect(ctx, leftEyeX, eyeY, 1.5 * p, 2 * p, '#0f172a');
  pxRect(ctx, rightEyeX, eyeY, 1.5 * p, 2 * p, '#0f172a');
  // Eye sparkle
  pxRect(ctx, leftEyeX + (dir > 0 ? 0.5 * p : 0), eyeY, 0.7 * p, 0.7 * p, '#ffffff');
  pxRect(ctx, rightEyeX + (dir > 0 ? 0.5 * p : 0), eyeY, 0.7 * p, 0.7 * p, '#ffffff');

  // --- ACCESSORY ---
  drawAccessory(ctx, avatar.accessory, {
    p,
    cx,
    headX,
    headY,
    headW,
    eyeY,
    leftEyeX,
    rightEyeX,
    dir,
  });

  // --- "YOU" INDICATOR ABOVE HEAD ---
  if (isMe) {
    const bobArrow = Math.sin(walkPhase * 0.6) * 1.5;
    const arrowY = headY - (avatar.accessory === 'crown' || avatar.accessory === 'cap' ? 6 : 4) * p + bobArrow;
    pxRect(ctx, cx - 2 * p, arrowY - 2 * p, 4 * p, p, '#22c55e');
    pxRect(ctx, cx - p, arrowY - p, 2 * p, p, '#86efac');
    pxRect(ctx, cx - 0.5 * p, arrowY, p, 0.8 * p, '#ffffff');
  }

  // --- NAME TAG PILL BELOW ---
  if (name) {
    ctx.font = `600 ${Math.round(10 * Math.max(0.9, scale))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textWidth = ctx.measureText(name).width;
    const pillW = Math.ceil(textWidth + 12);
    const pillH = 16;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(cy + 4);

    ctx.fillStyle = isMe ? 'rgba(6, 36, 20, 0.92)' : 'rgba(9, 13, 18, 0.88)';
    ctx.fillRect(pillX, pillY, pillW, pillH);

    ctx.strokeStyle = isMe ? '#22c55e' : isHost ? '#facc15' : '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

    ctx.fillStyle = isMe ? '#86efac' : isHost ? '#fde047' : '#e2e8f0';
    ctx.fillText(name, cx, pillY + pillH / 2 + 0.5);
  }

  // --- SPEECH BUBBLE (HOST NPC) ---
  if (speechBubble) {
    if (speechBubblePlacement === 'right') {
      drawSpeechBubble(ctx, headX + headW + 4, headY + 4.5 * p, speechBubble, '#22c55e', 'right');
    } else {
      drawSpeechBubble(ctx, cx, headY - 5 * p, speechBubble, '#22c55e', 'top');
    }
  }

  ctx.restore();
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  accessory: AvatarAccessory,
  m: {
    p: number;
    cx: number;
    headX: number;
    headY: number;
    headW: number;
    eyeY: number;
    leftEyeX: number;
    rightEyeX: number;
    dir: number;
  }
): void {
  const { p, cx, headX, headY, headW, eyeY, leftEyeX, rightEyeX, dir } = m;

  switch (accessory) {
    case 'glasses': {
      const frame = '#38bdf8';
      const lens = 'rgba(56, 189, 248, 0.25)';
      // Left lens & frame
      pxRect(ctx, leftEyeX - 0.75 * p, eyeY - 0.5 * p, 3 * p, 2.75 * p, lens);
      ctx.strokeStyle = frame;
      ctx.lineWidth = Math.max(1.5, p * 0.6);
      ctx.strokeRect(
        Math.round(leftEyeX - 0.75 * p),
        Math.round(eyeY - 0.5 * p),
        Math.round(3 * p),
        Math.round(2.75 * p)
      );
      // Right lens & frame
      pxRect(ctx, rightEyeX - 0.75 * p, eyeY - 0.5 * p, 3 * p, 2.75 * p, lens);
      ctx.strokeRect(
        Math.round(rightEyeX - 0.75 * p),
        Math.round(eyeY - 0.5 * p),
        Math.round(3 * p),
        Math.round(2.75 * p)
      );
      // Bridge
      pxRect(ctx, leftEyeX + 2.25 * p, eyeY + 0.25 * p, rightEyeX - leftEyeX - 3 * p, 0.8 * p, frame);
      break;
    }
    case 'cap': {
      const capMain = '#22c55e';
      const capDark = '#15803d';
      const capBrim = '#4ade80';
      // Crown of cap
      pxRect(ctx, headX - 0.5 * p, headY - 2.5 * p, headW + p, 3 * p, capMain);
      pxRect(ctx, headX, headY - 3 * p, headW, p, capBrim);
      // Brim extending in facing direction
      const brimX = dir > 0 ? headX + 2 * p : headX - 3 * p;
      pxRect(ctx, brimX, headY - 0.25 * p, headW + p, 1.25 * p, capDark);
      // Front pixel emblem
      pxRect(ctx, cx - p + dir * p, headY - 1.75 * p, 2 * p, p, '#052e16');
      break;
    }
    case 'headphones': {
      const band = '#94a3b8';
      const cup = '#0f172a';
      const led = '#22c55e';
      // Headband over top
      pxRect(ctx, headX - p, headY - 2.25 * p, headW + 2 * p, 1.25 * p, band);
      pxRect(ctx, headX - 1.5 * p, headY - p, 1.25 * p, 4 * p, band);
      pxRect(ctx, headX + headW + 0.25 * p, headY - p, 1.25 * p, 4 * p, band);
      // Ear cups
      pxRect(ctx, headX - 2 * p, eyeY - 1.25 * p, 2 * p, 4 * p, cup);
      pxRect(ctx, headX + headW, eyeY - 1.25 * p, 2 * p, 4 * p, cup);
      // Glowing neon strips on cups
      pxRect(ctx, headX - 1.75 * p, eyeY - 0.5 * p, 0.75 * p, 2.5 * p, led);
      pxRect(ctx, headX + headW + p, eyeY - 0.5 * p, 0.75 * p, 2.5 * p, led);
      break;
    }
    case 'crown': {
      const gold = '#facc15';
      const goldDark = '#ca8a04';
      // Crown base
      pxRect(ctx, headX + p, headY - 2.5 * p, headW - 2 * p, 1.75 * p, goldDark);
      pxRect(ctx, headX + p, headY - 3 * p, headW - 2 * p, p, gold);
      // 3 pixel peaks
      pxRect(ctx, headX + 1.5 * p, headY - 4.75 * p, 1.75 * p, 2 * p, gold);
      pxRect(ctx, cx - p, headY - 5.25 * p, 2 * p, 2.5 * p, gold);
      pxRect(ctx, headX + headW - 3.25 * p, headY - 4.75 * p, 1.75 * p, 2 * p, gold);
      // Center jewel
      pxRect(ctx, cx - 0.5 * p, headY - 3.5 * p, p, p, '#ef4444');
      break;
    }
    case 'none':
    default:
      break;
  }
}

/**
 * Draws a crisp pixel-art speech bubble above an anchor point.
 */
export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  text: string,
  accentColor = '#22c55e',
  placement: 'top' | 'right' = 'top'
): void {
  ctx.save();
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const metrics = ctx.measureText(text);
  const padX = 10;
  const bubbleW = Math.min(340, Math.ceil(metrics.width + padX * 2));
  const bubbleH = 24;
  const bx =
    placement === 'right'
      ? Math.round(anchorX + 10)
      : Math.round(anchorX - bubbleW / 2);
  const by =
    placement === 'right'
      ? Math.round(anchorY - bubbleH / 2)
      : Math.round(anchorY - bubbleH - 8);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(bx + 2, by + 2, bubbleW, bubbleH);

  // Bubble body
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx, by, bubbleW, bubbleH);

  // Crisp pixel border
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx + 0.5, by + 0.5, bubbleW - 1, bubbleH - 1);

  // Pixel pointer tail
  if (placement === 'right') {
    const py = Math.round(anchorY);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx - 4, py - 4, 5, 8);
    ctx.fillStyle = accentColor;
    ctx.fillRect(bx - 3, py - 5, 3, 2);
    ctx.fillRect(bx - 3, py + 3, 3, 2);
    ctx.fillRect(bx - 6, py - 3, 2, 6);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(Math.round(anchorX - 4), by + bubbleH - 1, 8, 4);
    ctx.fillStyle = accentColor;
    ctx.fillRect(Math.round(anchorX - 5), by + bubbleH, 2, 3);
    ctx.fillRect(Math.round(anchorX + 3), by + bubbleH, 2, 3);
    ctx.fillRect(Math.round(anchorX - 3), by + bubbleH + 3, 6, 2);
  }

  // Text
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + bubbleW / 2, by + bubbleH / 2 + 0.5, bubbleW - padX * 2);
  ctx.restore();
}
