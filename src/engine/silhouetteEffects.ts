import { LayerBorder } from '../core/types';

/**
 * Produces a compact alpha-preserving silhouette canvas filled with `color`.
 * Used for true-silhouette drop shadows on transparent PNGs, Iconify SVGs, and brush layers.
 */
export function buildSilhouetteCanvas(
  source: CanvasImageSource,
  targetW: number,
  targetH: number,
  color: string,
  maxEdge = 512
): HTMLCanvasElement {
  const ratio = Math.min(maxEdge / Math.max(targetW, 1), maxEdge / Math.max(targetH, 1), 1);
  const w = Math.max(2, Math.round(targetW * ratio));
  const h = Math.max(2, Math.round(targetH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

/**
 * Produces a true alpha-contour "sticker outline" canvas around any transparent
 * image, Iconify SVG, or brush layer by stamping its colored silhouette in a
 * smooth radial ring at radius `border.width`.
 *
 * Returns `{ canvas, padX, padY }` so callers position the outline centered
 * behind the original element without clipping.
 */
export function buildStickerOutlineCanvas(
  source: CanvasImageSource,
  targetW: number,
  targetH: number,
  border: LayerBorder,
  maxEdge = 512
): { canvas: HTMLCanvasElement; padLogical: number } {
  const strokeW = Math.max(1, border.width);
  const totalW = targetW + strokeW * 2;
  const totalH = targetH + strokeW * 2;
  const ratio = Math.min(maxEdge / Math.max(totalW, 1), maxEdge / Math.max(totalH, 1), 1);

  const scaledPad = strokeW * ratio;
  const cw = Math.max(4, Math.ceil(totalW * ratio));
  const ch = Math.max(4, Math.ceil(totalH * ratio));
  const iw = Math.max(2, Math.round(targetW * ratio));
  const ih = Math.max(2, Math.round(targetH * ratio));

  // Pre-bake solid colored silhouette of the source once
  const sil = document.createElement('canvas');
  sil.width = iw;
  sil.height = ih;
  const sctx = sil.getContext('2d')!;
  sctx.drawImage(source, 0, 0, iw, ih);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = border.color;
  sctx.fillRect(0, 0, iw, ih);

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const ctx = out.getContext('2d')!;

  // Smooth radial ring (more steps for thicker outlines)
  const steps = border.style === 'dotted' ? 12 : border.style === 'dashed' ? 16 : 24;
  for (let i = 0; i < steps; i++) {
    const angle = (i * Math.PI * 2) / steps;
    const ox = scaledPad + Math.cos(angle) * scaledPad;
    const oy = scaledPad + Math.sin(angle) * scaledPad;
    ctx.drawImage(sil, ox, oy, iw, ih);
  }
  // Punch out the interior for solid/transparent elements when dashed/dotted? Keep full contour behind source.
  if (border.style === 'solid') {
    // Second inner ring seals tiny gaps on sharp corners (e.g. star tips)
    const innerR = scaledPad * 0.55;
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI * 2) / 16;
      ctx.drawImage(sil, scaledPad + Math.cos(angle) * innerR, scaledPad + Math.sin(angle) * innerR, iw, ih);
    }
  }

  // Release temporary silhouette buffer immediately
  sil.width = 0;
  sil.height = 0;

  return { canvas: out, padLogical: strokeW };
}

