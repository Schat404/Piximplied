import { MAX_VIEWPORT_EDGE_PX } from '../core/types';
import { getAssetBlob } from '../core/db';

const MAX_CACHED_PROXY_CANVASES = 20;
const proxyCanvasCache = new Map<string, HTMLCanvasElement>();

function touchLRU(key: string, canvas: HTMLCanvasElement) {
  proxyCanvasCache.delete(key);
  proxyCanvasCache.set(key, canvas);
  while (proxyCanvasCache.size > MAX_CACHED_PROXY_CANVASES) {
    const oldestKey = proxyCanvasCache.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const oldCanvas = proxyCanvasCache.get(oldestKey);
    if (oldCanvas) {
      // Setting width/height to 0 immediately releases backing store RAM in Chrome/Safari
      oldCanvas.width = 0;
      oldCanvas.height = 0;
    }
    proxyCanvasCache.delete(oldestKey);
  }
}

/**
 * Loads an image Blob from IndexedDB and produces a live viewport proxy texture
 * capped at `4096px` on its longest edge (and max 2048px when running low-memory
 * proxies are sufficient) with bounded LRU eviction so browser RAM never spikes.
 * Original full-resolution Blobs stay untouched in IndexedDB for print exports.
 */
export async function getViewportProxyCanvas(
  assetId: string
): Promise<HTMLCanvasElement | null> {
  const cached = proxyCanvasCache.get(assetId);
  if (cached && cached.width > 0) {
    touchLRU(assetId, cached);
    return cached;
  }

  const blob = await getAssetBlob(assetId);
  if (!blob) return null;

  let source: CanvasImageSource;
  let naturalW = 0;
  let naturalH = 0;

  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      source = bmp;
      naturalW = bmp.width;
      naturalH = bmp.height;
    } catch {
      const img = await blobToImage(blob);
      source = img;
      naturalW = img.naturalWidth;
      naturalH = img.naturalHeight;
    }
  } else {
    const img = await blobToImage(blob);
    source = img;
    naturalW = img.naturalWidth;
    naturalH = img.naturalHeight;
  }

  const longest = Math.max(naturalW, naturalH, 1);
  // Keep hard contract cap <= 4096px; for huge photos use 2048px live proxy to save VRAM
  const proxyLimit = Math.min(MAX_VIEWPORT_EDGE_PX, 2048);
  const scale = longest > proxyLimit ? proxyLimit / longest : 1;
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(source, 0, 0, w, h);

  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    source.close();
  }

  touchLRU(assetId, canvas);
  return canvas;
}

export function evictProxyTexture(assetId: string) {
  const old = proxyCanvasCache.get(assetId);
  if (old) {
    old.width = 0;
    old.height = 0;
    proxyCanvasCache.delete(assetId);
  }
}

export function clearAllProxyCanvases() {
  for (const canvas of proxyCanvasCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  proxyCanvasCache.clear();
}

function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Rasterizes an inline SVG string at a fixed crisp resolution (512×512 max) so
 * resizing the SVG on the canvas reuses ONE single GPU texture instead of leaking
 * a new texture on every pixel!
 *
 * Ensures explicit xmlns, width, and height attributes so browsers never report
 * 0×0 natural dimensions when decoding viewBox-only SVGs (e.g. Iconify icons).
 */
export function svgToProxyCanvas(
  svgMarkup: string,
  tintColor?: string,
  fixedSize = 512
): Promise<HTMLCanvasElement> {
  const targetSize = Math.min(512, Math.max(128, fixedSize));
  let styled = tintColor
    ? svgMarkup.replace(/currentColor/g, tintColor)
    : svgMarkup;

  if (!styled.includes('xmlns=')) {
    styled = styled.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  // Ensure explicit width/height attributes on root <svg> tag for reliable Image() decode
  styled = styled.replace(/<svg\b([^>]*)>/i, (_match, attrs: string) => {
    let nextAttrs = attrs;
    if (!/\bwidth\s*=/i.test(nextAttrs)) {
      nextAttrs += ` width="${targetSize}"`;
    }
    if (!/\bheight\s*=/i.test(nextAttrs)) {
      nextAttrs += ` height="${targetSize}"`;
    }
    if (!/\bpreserveAspectRatio\s*=/i.test(nextAttrs)) {
      nextAttrs += ' preserveAspectRatio="xMidYMid meet"';
    }
    return `<svg${nextAttrs}>`;
  });

  const blob = new Blob([styled], { type: 'image/svg+xml;charset=utf-8' });

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || targetSize;
      const natH = img.naturalHeight || targetSize;
      const ratio = Math.min(targetSize / natW, targetSize / natH);
      const w = Math.max(1, Math.round(natW * ratio));
      const h = Math.max(1, Math.round(natH * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
