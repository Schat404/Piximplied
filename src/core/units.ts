import { ArtboardConfig, MAX_VIEWPORT_EDGE_PX, PhysicalUnit } from './types';

export const INCHES_PER_FOOT = 12;
export const CM_PER_INCH = 2.54;

/** Convert any supported physical unit to inches (when unit is px, uses dpi). */
export function unitToInches(value: number, unit: PhysicalUnit, dpi: number): number {
  const safeDpi = Math.max(1, dpi);
  switch (unit) {
    case 'in':
      return value;
    case 'ft':
      return value * INCHES_PER_FOOT;
    case 'cm':
      return value / CM_PER_INCH;
    case 'px':
      return value / safeDpi;
  }
}

/** Convert inches to any supported physical unit. */
export function inchesToUnit(inches: number, unit: PhysicalUnit, dpi: number): number {
  const safeDpi = Math.max(1, dpi);
  switch (unit) {
    case 'in':
      return inches;
    case 'ft':
      return inches / INCHES_PER_FOOT;
    case 'cm':
      return inches * CM_PER_INCH;
    case 'px':
      return inches * safeDpi;
  }
}

/** Convert a physical dimension directly into target pixels: pixels = inches * dpi */
export function toPixels(value: number, unit: PhysicalUnit, dpi: number): number {
  if (unit === 'px') {
    return Math.max(1, Math.round(value));
  }
  const inches = unitToInches(value, unit, dpi);
  return Math.max(1, Math.round(inches * Math.max(1, dpi)));
}

/** Convert between any two physical units. */
export function convertUnit(
  value: number,
  from: PhysicalUnit,
  to: PhysicalUnit,
  dpi: number
): number {
  if (from === to) return value;
  const inches = unitToInches(value, from, dpi);
  return inchesToUnit(inches, to, dpi);
}

/**
 * Industry-standard viewing-distance DPI recommendations:
 * - Small prints / social / <= 18 in longest edge: 300 DPI
 * - Standees / banners / 18 in – 72 in (6 ft): 150 DPI
 * - Massive outdoor flex hoardings / > 72 in: 72–100 DPI (default 90, 72 for >144 in)
 */
export function getRecommendedDpi(
  widthValue: number,
  heightValue: number,
  unit: PhysicalUnit
): number {
  if (unit === 'px') return 300;
  const approxDpi = 300;
  const wIn = unitToInches(widthValue, unit, approxDpi);
  const hIn = unitToInches(heightValue, unit, approxDpi);
  const maxInches = Math.max(wIn, hIn);

  if (maxInches <= 18) return 300;
  if (maxInches <= 72) return 150;
  if (maxInches <= 144) return 100;
  return 72;
}

export function getDpiTierLabel(dpi: number): string {
  if (dpi >= 250) return 'Print / Social (300 DPI)';
  if (dpi >= 125) return 'Standee / Banner (150 DPI)';
  return 'Outdoor Flex Hoarding (72–100 DPI)';
}

/**
 * Normalize physical target pixels into Logical World Coordinates so the live
 * WebGL viewport texture NEVER exceeds MAX_VIEWPORT_EDGE_PX (4096px).
 */
export function computeArtboardConfig(params: {
  widthValue: number;
  heightValue: number;
  unit: PhysicalUnit;
  dpi?: number;
  background?: ArtboardConfig['background'];
}): ArtboardConfig {
  const safeW = Math.max(0.01, params.widthValue);
  const safeH = Math.max(0.01, params.heightValue);
  const dpi = Math.max(
    1,
    Math.round(params.dpi ?? getRecommendedDpi(safeW, safeH, params.unit))
  );

  const targetWidthPx = toPixels(safeW, params.unit, dpi);
  const targetHeightPx = toPixels(safeH, params.unit, dpi);
  const longestEdge = Math.max(targetWidthPx, targetHeightPx);

  let worldWidth = targetWidthPx;
  let worldHeight = targetHeightPx;
  let exportScale = 1;

  if (longestEdge > MAX_VIEWPORT_EDGE_PX) {
    const ratio = MAX_VIEWPORT_EDGE_PX / longestEdge;
    worldWidth = Math.max(1, Math.round(targetWidthPx * ratio));
    worldHeight = Math.max(1, Math.round(targetHeightPx * ratio));
    exportScale = targetWidthPx / worldWidth;
  }

  return {
    widthValue: safeW,
    heightValue: safeH,
    unit: params.unit,
    dpi,
    targetWidthPx,
    targetHeightPx,
    worldWidth,
    worldHeight,
    exportScale,
    background: params.background ?? {
      mode: 'solid',
      color: '#ffffff',
      gradientStart: '#1e293b',
      gradientEnd: '#0f172a',
      gradientAngle: 135,
    },
  };
}

export interface CanvasPreset {
  id: string;
  name: string;
  category: 'Social' | 'Print' | 'Large Format';
  width: number;
  height: number;
  unit: PhysicalUnit;
  dpi: number;
  subtitle: string;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  {
    id: 'ig-post',
    name: 'Instagram Post',
    category: 'Social',
    width: 1080,
    height: 1080,
    unit: 'px',
    dpi: 300,
    subtitle: 'Square social graphic',
  },
  {
    id: 'ig-story',
    name: 'Story / Reel Cover',
    category: 'Social',
    width: 1080,
    height: 1920,
    unit: 'px',
    dpi: 300,
    subtitle: 'Vertical 9:16 canvas',
  },
  {
    id: 'yt-thumb',
    name: 'YouTube Thumbnail',
    category: 'Social',
    width: 1280,
    height: 720,
    unit: 'px',
    dpi: 300,
    subtitle: '16:9 widescreen',
  },
  {
    id: 'a4-print',
    name: 'A4 Poster (Print)',
    category: 'Print',
    width: 21,
    height: 29.7,
    unit: 'cm',
    dpi: 300,
    subtitle: '2480 × 3508 px',
  },
  {
    id: 'us-letter',
    name: 'US Letter Flyer',
    category: 'Print',
    width: 8.5,
    height: 11,
    unit: 'in',
    dpi: 300,
    subtitle: '2550 × 3300 px',
  },
  {
    id: 'standee',
    name: 'Roll-Up Standee',
    category: 'Large Format',
    width: 3,
    height: 6,
    unit: 'ft',
    dpi: 150,
    subtitle: '5400 × 10800 px (Tiled Export)',
  },
  {
    id: 'flex-hoarding',
    name: 'Flex Hoarding',
    category: 'Large Format',
    width: 10,
    height: 6,
    unit: 'ft',
    dpi: 72,
    subtitle: '8640 × 5184 px (Tiled Export)',
  },
  {
    id: 'billboard',
    name: 'Outdoor Billboard',
    category: 'Large Format',
    width: 20,
    height: 10,
    unit: 'ft',
    dpi: 72,
    subtitle: '17280 × 8640 px (Tiled Export)',
  },
];

export function formatDimensionBadge(artboard: ArtboardConfig): string {
  const w = Number.isInteger(artboard.widthValue)
    ? artboard.widthValue
    : Number(artboard.widthValue.toFixed(2));
  const h = Number.isInteger(artboard.heightValue)
    ? artboard.heightValue
    : Number(artboard.heightValue.toFixed(2));
  return `${w} × ${h} ${artboard.unit} @ ${artboard.dpi} DPI`;
}

export function requiresTiledExport(artboard: ArtboardConfig): boolean {
  return Math.max(artboard.targetWidthPx, artboard.targetHeightPx) > MAX_VIEWPORT_EDGE_PX;
}

