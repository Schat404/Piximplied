import { DEFAULT_LAYER_EFFECTS, ElementLayerNode, ImageLayerNode } from '../../core/types';
import { saveAssetBlob } from '../../core/db';
import { useSceneStore } from '../../core/sceneStore';

export interface SvgPresetElement {
  id: string;
  label: string;
  category: 'Badges' | 'Icons' | 'Stickers';
  svgMarkup: string;
}

export const SVG_ELEMENTS_CATALOG: SvgPresetElement[] = [
  {
    id: 'sparkle',
    label: 'Sparkle',
    category: 'Icons',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path fill="currentColor" d="M64 8l12 40 40 16-40 16-12 40-12-40-40-16 40-16z"/></svg>`,
  },
  {
    id: 'bolt',
    label: 'Lightning',
    category: 'Icons',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path fill="currentColor" d="M74 8L22 72h38l-6 48 52-64H68z"/></svg>`,
  },
  {
    id: 'heart',
    label: 'Heart',
    category: 'Icons',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path fill="currentColor" d="M64 112S14 82 14 44c0-17 13-30 29-30 10 0 18 5 21 13 3-8 11-13 21-13 16 0 29 13 29 30 0 38-50 68-50 68z"/></svg>`,
  },
  {
    id: 'badge-burst',
    label: 'Promo Burst',
    category: 'Badges',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path fill="currentColor" d="M64 4l12 18 21-6 3 21 21 6-9 19 14 16-17 12 4 21-21-2-7 19-21-11-21 11-7-19-21 2 4-21-17-12 14-16-9-19 21-6 3-21 21 6z"/></svg>`,
  },
  {
    id: 'crown',
    label: 'Crown',
    category: 'Badges',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path fill="currentColor" d="M12 96L22 34l28 24 14-34 14 34 28-24 10 62H12zm4 8h96v10H16z"/></svg>`,
  },
  {
    id: 'ribbon',
    label: 'Check Seal',
    category: 'Stickers',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><circle cx="64" cy="64" r="54" fill="currentColor"/><path fill="none" stroke="#ffffff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" d="M40 66l16 16 32-34"/></svg>`,
  },
];

export function addSvgElementToScene(item: SvgPresetElement, tintColor = '#38bdf8'): string {
  const { artboard, addNode } = useSceneStore.getState();
  const size = Math.max(80, Math.round(Math.min(artboard.worldWidth, artboard.worldHeight) * 0.2));
  const node: Omit<ElementLayerNode, 'zIndex'> = {
    id: '',
    name: item.label,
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
    svgMarkup: item.svgMarkup,
    tintColor,
  };
  return addNode(node);
}

/**
 * Stores raw uploaded raster/GIF Blob once in IndexedDB (`Dexie.js`) and adds
 * a lightweight ImageLayerNode referencing only `assetId`.
 */
export async function importImageFileToScene(file: File): Promise<string> {
  const dims = await measureImageFile(file);
  const assetId = await saveAssetBlob({
    blob: file,
    width: dims.width,
    height: dims.height,
    mimeType: file.type || 'image/png',
    fileName: file.name,
  });

  const { artboard, addNode, pushToast } = useSceneStore.getState();
  const maxW = artboard.worldWidth * 0.65;
  const maxH = artboard.worldHeight * 0.65;
  const ratio = Math.min(maxW / dims.width, maxH / dims.height, 1);
  const w = Math.max(40, Math.round(dims.width * ratio));
  const h = Math.max(40, Math.round(dims.height * ratio));

  const node: Omit<ImageLayerNode, 'zIndex'> = {
    id: '',
    name: file.name.replace(/\.[^.]+$/, '') || 'Image Layer',
    type: 'image',
    assetId,
    originalWidth: dims.width,
    originalHeight: dims.height,
    mimeType: file.type || 'image/png',
    isAnimatedGif: file.type === 'image/gif',
    x: Math.round(artboard.worldWidth / 2 - w / 2),
    y: Math.round(artboard.worldHeight / 2 - h / 2),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'normal',
    effects: DEFAULT_LAYER_EFFECTS,
  };

  const id = addNode(node);
  pushToast(`Stored "${file.name}" (${dims.width}×${dims.height}px) in IndexedDB`, 'success');
  return id;
}

function measureImageFile(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 512;
      const h = img.naturalHeight || 512;
      URL.revokeObjectURL(url);
      resolve({ width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 512, height: 512 });
    };
    img.src = url;
  });
}

/**
 * Generates a crisp sample transparent studio PNG directly in IndexedDB so users
 * can immediately test PS Touch effects and the AI Remove BG / Upscale modal
 * even without hunting for a local photo file!
 */
export async function insertSamplePhotoLayer(): Promise<string> {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#312e81');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative glow
  const rad = ctx.createRadialGradient(256, 230, 30, 256, 256, 210);
  rad.addColorStop(0, '#38bdf8');
  rad.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Central foreground subject (great for testing BG removal preview)
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(256, 225, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.roundRect(148, 305, 216, 130, 50);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SAMPLE', 256, 235);

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const file = new File([blob], 'sample-subject.png', { type: 'image/png' });
  return importImageFileToScene(file);
}

