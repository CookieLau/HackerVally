import {
  HAIR_PALETTE,
  HOODIE_PALETTE,
  SKIN_PALETTE,
} from '@/lib/constants';
import type { AvatarAccessory, AvatarConfig } from '@/types';

type Rgb = [number, number, number];

const CANVAS_SIZE = 64;

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function colorDistSq(a: Rgb, b: Rgb): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function nearestPaletteColor(rgb: Rgb, palette: readonly string[]): string {
  let best = palette[0];
  let bestDist = Infinity;
  for (const hex of palette) {
    const dist = colorDistSq(rgb, hexToRgb(hex));
    if (dist < bestDist) {
      bestDist = dist;
      best = hex;
    }
  }
  return best;
}

function getPixelRgb(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number
): Rgb {
  const idx = (y * width + x) * 4;
  return [data[idx], data[idx + 1], data[idx + 2]];
}

function luminance(rgb: Rgb): number {
  return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
}

function sampleRegionRgb(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  minLum = 0,
  maxLum = 255
): Rgb {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  let fallbackR = 0;
  let fallbackG = 0;
  let fallbackB = 0;
  let fallbackCount = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 4;
      const alpha = data[idx + 3];
      if (alpha < 128) continue;

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      fallbackR += r;
      fallbackG += g;
      fallbackB += b;
      fallbackCount++;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum >= minLum && lum <= maxLum) {
        rSum += r;
        gSum += g;
        bSum += b;
        count++;
      }
    }
  }

  if (count > 0) {
    return [
      Math.round(rSum / count),
      Math.round(gSum / count),
      Math.round(bSum / count),
    ];
  }
  if (fallbackCount > 0) {
    return [
      Math.round(fallbackR / fallbackCount),
      Math.round(fallbackG / fallbackCount),
      Math.round(fallbackB / fallbackCount),
    ];
  }
  return [200, 160, 120];
}

function regionEdgeDensity(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  threshold = 28
): number {
  let edges = 0;
  let total = 0;
  for (let y = Math.max(1, y0); y < Math.min(CANVAS_SIZE - 1, y1); y++) {
    for (let x = Math.max(1, x0); x < Math.min(CANVAS_SIZE - 1, x1); x++) {
      const dx = Math.abs(
        luminance(getPixelRgb(data, width, x + 1, y)) -
          luminance(getPixelRgb(data, width, x - 1, y))
      );
      const dy = Math.abs(
        luminance(getPixelRgb(data, width, x, y + 1)) -
          luminance(getPixelRgb(data, width, x, y - 1))
      );
      if (dx + dy > threshold) {
        edges++;
      }
      total++;
    }
  }
  return total > 0 ? edges / total : 0;
}

function regionColorVariance(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  mean: Rgb
): number {
  let sum = 0;
  let count = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      sum += colorDistSq(getPixelRgb(data, width, x, y), mean);
      count++;
    }
  }
  return count > 0 ? Math.sqrt(sum / count) : 0;
}

function detectAccessory(
  data: Uint8ClampedArray,
  width: number,
  skinRgb: Rgb,
  hairRgb: Rgb
): AvatarAccessory {
  // 1. Ear bands heuristic -> headphones
  const leftEarRgb = sampleRegionRgb(data, width, 5, 18, 15, 38);
  const rightEarRgb = sampleRegionRgb(data, width, 49, 18, 59, 38);
  const topBandRgb = sampleRegionRgb(data, width, 20, 2, 44, 7);

  const earSymmetryDist = Math.sqrt(colorDistSq(leftEarRgb, rightEarRgb));
  const earVsSkinDist =
    (Math.sqrt(colorDistSq(leftEarRgb, skinRgb)) +
      Math.sqrt(colorDistSq(rightEarRgb, skinRgb))) /
    2;
  const earEdgeDensity =
    (regionEdgeDensity(data, width, 5, 18, 15, 38, 24) +
      regionEdgeDensity(data, width, 49, 18, 59, 38, 24)) /
    2;
  const topMatchesEar = Math.sqrt(colorDistSq(topBandRgb, leftEarRgb)) < 65;

  const headphonesScore =
    (earSymmetryDist < 34 && earVsSkinDist > 55 && earEdgeDensity > 0.22 ? 0.5 : 0) +
    (topMatchesEar ? 0.3 : 0) +
    Math.min(0.3, Math.max(0, (earVsSkinDist - 50) / 200));

  // 2. Eye band + bridge heuristic -> glasses
  const leftEyeEdges = regionEdgeDensity(data, width, 18, 22, 29, 31, 30);
  const rightEyeEdges = regionEdgeDensity(data, width, 35, 22, 46, 31, 30);
  const bridgeRgb = sampleRegionRgb(data, width, 29, 24, 35, 28);
  const foreheadRgb = sampleRegionRgb(data, width, 26, 16, 38, 21);
  const bridgeContrast = Math.sqrt(colorDistSq(bridgeRgb, foreheadRgb));
  const cheekEdges = regionEdgeDensity(data, width, 22, 33, 42, 39, 30);

  const glassesScore =
    (leftEyeEdges > 0.34 && rightEyeEdges > 0.34 ? 0.45 : 0) +
    (bridgeContrast > 36 && leftEyeEdges - cheekEdges > 0.16 ? 0.35 : 0) +
    (Math.abs(leftEyeEdges - rightEyeEdges) < 0.14 ? 0.15 : 0);

  // 3. Top band / visor heuristic -> cap
  const crownRgb = sampleRegionRgb(data, width, 18, 4, 46, 12);
  const crownVariance = regionColorVariance(data, width, 18, 4, 46, 12, crownRgb);
  const brimEdgeDensity = regionEdgeDensity(data, width, 16, 12, 48, 19, 32);
  const crownVsSkinDist = Math.sqrt(colorDistSq(crownRgb, skinRgb));
  const crownVsHairDist = Math.sqrt(colorDistSq(crownRgb, hairRgb));

  const capScore =
    (crownVariance < 32 && brimEdgeDensity > 0.32 ? 0.45 : 0) +
    (crownVsSkinDist > 50 && crownVsHairDist > 26 ? 0.3 : 0) +
    (luminance(crownRgb) > 45 && brimEdgeDensity > 0.38 ? 0.2 : 0);

  const candidates: Array<{ type: AvatarAccessory; score: number }> = [
    { type: 'headphones', score: headphonesScore },
    { type: 'glasses', score: glassesScore },
    { type: 'cap', score: capScore },
  ];
  candidates.sort((a, b) => b.score - a.score);

  return candidates[0].score >= 0.72 ? candidates[0].type : 'none';
}

function getSourceDimensions(
  source: HTMLImageElement | HTMLVideoElement
): { width: number; height: number } {
  if ('videoWidth' in source) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  return {
    width: source.naturalWidth || source.width,
    height: source.naturalHeight || source.height,
  };
}

/**
 * Pure client-side HTML5 Canvas image feature extractor.
 * Crops/scales the image onto a temporary 64x64 offscreen canvas in memory,
 * samples face/hair/torso regions, maps them to the nearest palette colors,
 * and applies simple contrast heuristics for accessories.
 * Never uploads, persists, or shares the raw image.
 */
export function extractAvatarFromImage(
  source: HTMLImageElement | HTMLVideoElement
): AvatarConfig {
  const defaultConfig: AvatarConfig = {
    skinColor: SKIN_PALETTE[1],
    hairColor: HAIR_PALETTE[0],
    hoodieColor: HOODIE_PALETTE[0],
    accessory: 'none',
  };

  if (typeof document === 'undefined') {
    return defaultConfig;
  }

  const { width: sw, height: sh } = getSourceDimensions(source);
  if (sw <= 0 || sh <= 0) {
    return defaultConfig;
  }

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return defaultConfig;
  }

  // Center-square crop so portraits of any aspect ratio align with sampling boxes.
  const cropSide = Math.min(sw, sh);
  const sx = (sw - cropSide) / 2;
  const sy = (sh - cropSide) / 2;
  ctx.drawImage(source, sx, sy, cropSide, cropSide, 0, 0, CANVAS_SIZE, CANVAS_SIZE);

  const imageData = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  const data = imageData.data;

  // Sample face (center), upper head (hair), and lower torso (hoodie).
  const skinRgb = sampleRegionRgb(data, CANVAS_SIZE, 22, 22, 42, 38, 40, 246);
  const hairRgb = sampleRegionRgb(data, CANVAS_SIZE, 18, 6, 46, 18);
  const hoodieRgb = sampleRegionRgb(data, CANVAS_SIZE, 16, 46, 48, 62);

  return {
    skinColor: nearestPaletteColor(skinRgb, SKIN_PALETTE),
    hairColor: nearestPaletteColor(hairRgb, HAIR_PALETTE),
    hoodieColor: nearestPaletteColor(hoodieRgb, HOODIE_PALETTE),
    accessory: detectAccessory(data, CANVAS_SIZE, skinRgb, hairRgb),
  };
}
