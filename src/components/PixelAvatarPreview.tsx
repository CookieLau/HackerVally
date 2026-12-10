'use client';

import type { AvatarConfig } from '@/types';

export interface PixelAvatarPreviewProps {
  avatar: AvatarConfig;
  size?: number;
  className?: string;
}

function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((num >> 16) & 255) + delta);
  const g = clamp(((num >> 8) & 255) + delta);
  const b = clamp((num & 255) + delta);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Renders a crisp Q-version pixel blocky character matching the HackerVally venue canvas aesthetic.
 */
export function PixelAvatarPreview({
  avatar,
  size = 64,
  className = '',
}: PixelAvatarPreviewProps) {
  const skinShadow = shadeHex(avatar.skinColor, -22);
  const hairHighlight = shadeHex(avatar.hairColor, 20);
  const hoodieShadow = shadeHex(avatar.hoodieColor, -28);
  const hoodieHighlight = shadeHex(avatar.hoodieColor, 22);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      shapeRendering="crispEdges"
      aria-label="Pixel avatar preview"
      className={`inline-block shrink-0 select-none ${className}`}
    >
      {/* Subtle dark outline halo around head & body */}
      <rect x="4" y="2" width="12" height="10" fill="#090d12" fillOpacity="0.45" />

      {/* Head base (skin) */}
      <rect x="5" y="4" width="10" height="8" fill={avatar.skinColor} />
      {/* Chin / jaw subtle shadow */}
      <rect x="5" y="11" width="10" height="1" fill={skinShadow} />

      {/* Hair top & bangs */}
      <rect x="5" y="2" width="10" height="2" fill={avatar.hairColor} />
      <rect x="6" y="2" width="6" height="1" fill={hairHighlight} />
      <rect x="5" y="4" width="2" height="2" fill={avatar.hairColor} />
      <rect x="13" y="4" width="2" height="2" fill={avatar.hairColor} />
      <rect x="7" y="4" width="2" height="1" fill={avatar.hairColor} />
      <rect x="11" y="4" width="1" height="1" fill={avatar.hairColor} />
      <rect x="5" y="6" width="1" height="1" fill={avatar.hairColor} />
      <rect x="14" y="6" width="1" height="1" fill={avatar.hairColor} />

      {/* Eyes */}
      <rect x="7" y="7" width="1" height="2" fill="#0f172a" />
      <rect x="12" y="7" width="1" height="2" fill="#0f172a" />
      <rect x="7" y="7" width="1" height="1" fill="#f8fafc" fillOpacity="0.65" />
      <rect x="12" y="7" width="1" height="1" fill="#f8fafc" fillOpacity="0.65" />

      {/* Subtle cheek blush & mouth pixel */}
      <rect x="6" y="9" width="1" height="1" fill="#fb7185" fillOpacity="0.4" />
      <rect x="13" y="9" width="1" height="1" fill="#fb7185" fillOpacity="0.4" />
      <rect x="9" y="10" width="2" height="1" fill={skinShadow} />

      {/* Hoodie torso & collar */}
      <rect x="5" y="12" width="10" height="1" fill={hoodieShadow} />
      <rect x="6" y="12" width="8" height="5" fill={avatar.hoodieColor} />
      <rect x="6" y="12" width="8" height="1" fill={hoodieHighlight} />
      {/* Hoodie drawstrings & kangaroo pocket */}
      <rect x="8" y="13" width="1" height="2" fill="#e2e8f0" />
      <rect x="11" y="13" width="1" height="2" fill="#e2e8f0" />
      <rect x="7" y="15" width="6" height="2" fill={hoodieShadow} />

      {/* Hoodie sleeves & pixel hands */}
      <rect x="4" y="12" width="2" height="3" fill={avatar.hoodieColor} />
      <rect x="14" y="12" width="2" height="3" fill={avatar.hoodieColor} />
      <rect x="4" y="15" width="2" height="1" fill={avatar.skinColor} />
      <rect x="14" y="15" width="2" height="1" fill={avatar.skinColor} />

      {/* Pants & sneakers */}
      <rect x="6" y="17" width="3" height="2" fill="#1e293b" />
      <rect x="11" y="17" width="3" height="2" fill="#1e293b" />
      <rect x="6" y="19" width="3" height="1" fill="#0f172a" />
      <rect x="11" y="19" width="3" height="1" fill="#0f172a" />
      <rect x="7" y="19" width="1" height="1" fill="#64748b" />
      <rect x="12" y="19" width="1" height="1" fill="#64748b" />

      {/* Accessory overlays */}
      {avatar.accessory === 'glasses' && (
        <g>
          {/* Left frame */}
          <rect x="6" y="6" width="3" height="1" fill="#0f172a" />
          <rect x="6" y="9" width="3" height="1" fill="#0f172a" />
          <rect x="6" y="7" width="1" height="2" fill="#0f172a" />
          <rect x="8" y="7" width="1" height="2" fill="#0f172a" />
          {/* Right frame */}
          <rect x="11" y="6" width="3" height="1" fill="#0f172a" />
          <rect x="11" y="9" width="3" height="1" fill="#0f172a" />
          <rect x="11" y="7" width="1" height="2" fill="#0f172a" />
          <rect x="13" y="7" width="1" height="2" fill="#0f172a" />
          {/* Bridge & temples */}
          <rect x="9" y="7" width="2" height="1" fill="#0f172a" />
          <rect x="5" y="7" width="1" height="1" fill="#0f172a" />
          <rect x="14" y="7" width="1" height="1" fill="#0f172a" />
          {/* Geek cyan glass sheen */}
          <rect x="7" y="7" width="1" height="1" fill="#38bdf8" fillOpacity="0.45" />
          <rect x="12" y="7" width="1" height="1" fill="#38bdf8" fillOpacity="0.45" />
        </g>
      )}

      {avatar.accessory === 'cap' && (
        <g>
          {/* Cap dome */}
          <rect x="5" y="1" width="10" height="2" fill="#1e293b" />
          <rect x="6" y="1" width="8" height="1" fill="#334155" />
          {/* Neon green emblem */}
          <rect x="9" y="2" width="2" height="1" fill="#22c55e" />
          {/* Visor / brim */}
          <rect x="5" y="3" width="12" height="1" fill="#0f172a" />
          <rect x="14" y="4" width="3" height="1" fill="#0f172a" />
        </g>
      )}

      {avatar.accessory === 'headphones' && (
        <g>
          {/* Headband */}
          <rect x="5" y="1" width="10" height="1" fill="#334155" />
          <rect x="4" y="2" width="1" height="4" fill="#334155" />
          <rect x="15" y="2" width="1" height="4" fill="#334155" />
          {/* Earcups */}
          <rect x="3" y="6" width="2" height="4" fill="#0f172a" />
          <rect x="15" y="6" width="2" height="4" fill="#0f172a" />
          {/* Neon LED accent on earcups */}
          <rect x="3" y="7" width="1" height="2" fill="#22c55e" />
          <rect x="16" y="7" width="1" height="2" fill="#22c55e" />
        </g>
      )}

      {avatar.accessory === 'crown' && (
        <g>
          {/* Crown spikes */}
          <rect x="6" y="0" width="1" height="1" fill="#fde047" />
          <rect x="9" y="0" width="2" height="1" fill="#fde047" />
          <rect x="13" y="0" width="1" height="1" fill="#fde047" />
          {/* Crown body */}
          <rect x="6" y="1" width="8" height="2" fill="#facc15" />
          <rect x="6" y="2" width="8" height="1" fill="#ca8a04" />
          {/* Gems */}
          <rect x="7" y="1" width="1" height="1" fill="#ef4444" />
          <rect x="10" y="1" width="1" height="1" fill="#38bdf8" />
          <rect x="12" y="1" width="1" height="1" fill="#22c55e" />
        </g>
      )}
    </svg>
  );
}

export default PixelAvatarPreview;
