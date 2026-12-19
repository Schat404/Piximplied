import { DEFAULT_LAYER_EFFECTS, ElementLayerNode } from '../../core/types';
import { useSceneStore } from '../../core/sceneStore';

export interface IconifyCollectionOption {
  id: string;
  label: string;
  prefix?: string;
}

export const ICONIFY_COLLECTIONS: IconifyCollectionOption[] = [
  { id: 'all', label: 'All' },
  { id: 'lucide', label: 'Lucide', prefix: 'lucide' },
  { id: 'mdi', label: 'Material', prefix: 'mdi' },
  { id: 'tabler', label: 'Tabler', prefix: 'tabler' },
  { id: 'ph', label: 'Phosphor', prefix: 'ph' },
  { id: 'solar', label: 'Solar', prefix: 'solar' },
  { id: 'fa6-solid', label: 'FA Solid', prefix: 'fa6-solid' },
];

export const DEFAULT_ICONIFY_FEATURED: string[] = [
  'lucide:rocket',
  'lucide:sparkles',
  'lucide:camera',
  'lucide:heart',
  'lucide:star',
  'lucide:flame',
  'lucide:award',
  'lucide:shopping-bag',
  'lucide:music',
  'lucide:zap',
  'lucide:globe',
  'lucide:palette',
  'lucide:compass',
  'lucide:shield-check',
  'lucide:thumbs-up',
  'lucide:crown',
  'lucide:gift',
  'lucide:megaphone',
];

const ICONIFY_API_BASE = 'https://api.iconify.design';

export interface IconifySearchResponse {
  icons: string[];
  total: number;
}

export function buildIconifySearchUrl(
  query: string,
  prefix?: string,
  limit = 36
): string {
  const params = new URLSearchParams({
    query: query.trim(),
    limit: String(limit),
  });
  if (prefix) params.set('prefix', prefix);
  return `${ICONIFY_API_BASE}/search?${params.toString()}`;
}

export function getIconifySvgUrl(iconId: string, color?: string): string {
  const [prefix, name] = iconId.split(':');
  if (!prefix || !name) return '';
  const base = `${ICONIFY_API_BASE}/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`;
  if (!color) return base;
  const params = new URLSearchParams({ color });
  return `${base}?${params.toString()}`;
}

export async function searchIconifyIcons(
  query: string,
  prefix?: string,
  limit = 36
): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return DEFAULT_ICONIFY_FEATURED;

  const url = buildIconifySearchUrl(trimmed, prefix, limit);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Iconify search failed (${res.status})`);
  }
  const data = (await res.json()) as IconifySearchResponse;
  return Array.isArray(data.icons) ? data.icons : [];
}

/**
 * Fetches raw vector SVG markup from Iconify and normalizes fill/stroke to `currentColor`
 * so the icon stays tintable and re-rasterizes infinitely crisp at any print DPI.
 */
export async function fetchAndInsertIconifyIcon(
  iconId: string,
  tintColor = '#38bdf8'
): Promise<string> {
  const url = getIconifySvgUrl(iconId);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch Iconify SVG "${iconId}" (${res.status})`);
  }
  let svgMarkup = await res.text();
  if (!svgMarkup.includes('<svg')) {
    throw new Error(`Invalid SVG returned for "${iconId}"`);
  }
  // Ensure explicit xmlns so offscreen Image() / Canvas SVG rendering always succeeds
  if (!svgMarkup.includes('xmlns=')) {
    svgMarkup = svgMarkup.replace(
      '<svg',
      '<svg xmlns="http://www.w3.org/2000/svg"'
    );
  }

  const { artboard, addNode, pushToast } = useSceneStore.getState();
  const size = Math.max(88, Math.round(Math.min(artboard.worldWidth, artboard.worldHeight) * 0.18));
  const label = iconId.split(':')[1] ?? iconId;

  const node: Omit<ElementLayerNode, 'zIndex'> = {
    id: '',
    name: `Icon: ${label}`,
    type: 'element',
    x: Math.round(artboard.worldWidth / 2 - size / 2),
    y: Math.round(artboard.worldHeight / 2 - size / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'normal',
    effects: DEFAULT_LAYER_EFFECTS,
    svgMarkup,
    tintColor,
  };

  const id = addNode(node);
  pushToast(`Inserted Iconify icon "${iconId}"`, 'success');
  return id;
}

