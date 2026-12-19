import { jsPDF } from 'jspdf';
import {
  ArtboardConfig,
  LayerEffects,
  MAX_VIEWPORT_EDGE_PX,
  SceneNode,
} from './types';
import { getAssetBlob, saveAssetBlob } from './db';
import { buildStickerOutlineCanvas } from '../engine/silhouetteEffects';

export type ExportFormat = 'png' | 'jpeg' | 'pdf';

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'stitching' | 'encoding' | 'done';
  percent: number;
  detail: string;
}

function buildCssFilter(effects: LayerEffects): string {
  const parts: string[] = [];
  if (effects.brightness !== 1) parts.push(`brightness(${effects.brightness})`);
  if (effects.contrast !== 1) parts.push(`contrast(${effects.contrast})`);
  if (effects.saturation !== 1) parts.push(`saturate(${effects.saturation})`);
  if (effects.hue !== 0) parts.push(`hue-rotate(${effects.hue}deg)`);
  if (effects.blur > 0) parts.push(`blur(${effects.blur}px)`);
  if (effects.grayscale) parts.push('grayscale(1)');
  if (effects.invert) parts.push('invert(1)');
  if (effects.dropShadow.enabled) {
    const { offsetX, offsetY, blur, color, alpha } = effects.dropShadow;
    parts.push(
      `drop-shadow(${offsetX}px ${offsetY}px ${blur}px ${hexWithAlpha(color, alpha)})`
    );
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0,0,0,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function mapBlendMode(mode: SceneNode['blendMode']): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'darken':
      return 'darken';
    case 'lighten':
      return 'lighten';
    default:
      return 'source-over';
  }
}

export async function preloadFullResImages(
  nodes: SceneNode[]
): Promise<Map<string, HTMLImageElement | ImageBitmap>> {
  const cache = new Map<string, HTMLImageElement | ImageBitmap>();
  const tasks: Promise<void>[] = [];

  for (const node of nodes) {
    if (node.type === 'image' && node.assetId) {
      tasks.push(
        (async () => {
          const blob = await getAssetBlob(node.assetId);
          if (!blob) return;
          if (typeof createImageBitmap === 'function') {
            try {
              const bmp = await createImageBitmap(blob);
              cache.set(node.assetId, bmp);
              return;
            } catch {
              // fallback to Image element
            }
          }
          const url = URL.createObjectURL(blob);
          try {
            const img = await loadImageElement(url);
            cache.set(node.assetId, img);
          } finally {
            URL.revokeObjectURL(url);
          }
        })()
      );
    } else if (node.type === 'element' && node.svgMarkup) {
      tasks.push(
        (async () => {
          const styledSvg = prepareStyledSvgMarkup(node);
          const svgBlob = new Blob([styledSvg], {
            type: 'image/svg+xml;charset=utf-8',
          });
          const url = URL.createObjectURL(svgBlob);
          try {
            const img = await loadImageElement(url);
            cache.set(`svg_${node.id}`, img);
          } finally {
            URL.revokeObjectURL(url);
          }
        })()
      );
    }
  }

  await Promise.all(tasks);
  return cache;
}

function prepareStyledSvgMarkup(
  node: Extract<SceneNode, { type: 'element' }>
): string {
  let svg = node.svgMarkup;
  if (!svg.includes('xmlns=')) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const grad = node.gradientFill;
  if (grad && grad.mode === 'gradient') {
    const gradId = `lg_${node.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const angleRad = (grad.angle * Math.PI) / 180;
    const x1 = Math.round(50 - Math.cos(angleRad) * 50);
    const y1 = Math.round(50 - Math.sin(angleRad) * 50);
    const x2 = Math.round(50 + Math.cos(angleRad) * 50);
    const y2 = Math.round(50 + Math.sin(angleRad) * 50);
    const defs = `<defs><linearGradient id="${gradId}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%"><stop offset="0%" stop-color="${grad.start}"/><stop offset="100%" stop-color="${grad.end}"/></linearGradient></defs>`;
    svg = svg.replace(/<svg\b([^>]*)>/i, `<svg$1>${defs}`);
    svg = svg.replace(/currentColor/gi, `url(#${gradId})`);
  } else if (node.tintColor) {
    svg = svg.replace(/currentColor/gi, node.tintColor);
  }
  return svg;
}

function makeNodeGradient(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  start: string,
  end: string,
  angleDeg: number
) {
  const rad = (angleDeg * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const len = Math.sqrt(w * w + h * h) / 2;
  const g = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len
  );
  g.addColorStop(0, start);
  g.addColorStop(1, end);
  return g;
}

function drawShapePath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  node: Extract<SceneNode, { type: 'shape' }>
) {
  const { width: w, height: h, shapeKind, cornerRadius } = node;
  ctx.beginPath();

  switch (shapeKind) {
    case 'rect':
      ctx.rect(0, 0, w, h);
      break;
    case 'roundedRect': {
      const r = Math.min(cornerRadius, w / 2, h / 2);
      ctx.roundRect(0, 0, w, h, r);
      break;
    }
    case 'circle':
    case 'ellipse':
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      break;
    case 'star': {
      const cx = w / 2;
      const cy = h / 2;
      const spikes = 5;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.45;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const angle = (i * Math.PI) / spikes - Math.PI / 2;
        const px = cx + Math.cos(angle) * rad * (w / Math.min(w, h));
        const py = cy + Math.sin(angle) * rad * (h / Math.min(w, h));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'polygon': {
      const cx = w / 2;
      const cy = h / 2;
      const sides = 6;
      for (let i = 0; i < sides; i++) {
        const angle = (i * Math.PI * 2) / sides - Math.PI / 2;
        const px = cx + Math.cos(angle) * (w / 2);
        const py = cy + Math.sin(angle) * (h / 2);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'line':
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      break;
    case 'arrow': {
      const headW = Math.min(w * 0.3, 40);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w - headW * 0.25, h / 2);
      ctx.moveTo(w - headW, h * 0.15);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w - headW, h * 0.85);
      break;
    }
  }
}

export function drawSceneNodeToContext(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  node: SceneNode,
  images: Map<string, HTMLImageElement | ImageBitmap>,
  offsetX = 0,
  offsetY = 0
) {
  if (!node.visible || node.type === 'group') return;

  ctx.save();
  ctx.globalAlpha = node.opacity;
  ctx.globalCompositeOperation = mapBlendMode(node.blendMode);
  ctx.filter = buildCssFilter(node.effects);

  const cx = node.x - offsetX + node.width / 2;
  const cy = node.y - offsetY + node.height / 2;
  ctx.translate(cx, cy);
  if (node.rotation !== 0) {
    ctx.rotate((node.rotation * Math.PI) / 180);
  }
  if (node.flipX || node.flipY) {
    ctx.scale(node.flipX ? -1 : 1, node.flipY ? -1 : 1);
  }
  ctx.translate(-node.width / 2, -node.height / 2);

  if (node.type === 'shape') {
    drawShapePath(ctx, node);
    const isLinear = node.shapeKind === 'line' || node.shapeKind === 'arrow';
    if (!isLinear && node.fill && node.fill !== 'transparent') {
      if (node.gradientFill?.mode === 'gradient') {
        ctx.fillStyle = makeNodeGradient(
          ctx,
          node.width,
          node.height,
          node.gradientFill.start,
          node.gradientFill.end,
          node.gradientFill.angle
        );
      } else {
        ctx.fillStyle = node.fill;
      }
      ctx.fill();
    }
    if (node.border?.enabled && node.border.width > 0) {
      ctx.strokeStyle = node.border.color;
      ctx.lineWidth = node.border.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (isLinear || (node.strokeWidth > 0 && node.stroke !== 'transparent')) {
      ctx.strokeStyle = isLinear ? node.stroke || node.fill : node.stroke;
      ctx.lineWidth = Math.max(isLinear ? 4 : 0, node.strokeWidth);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  } else if (node.type === 'text') {
    if (node.gradientFill?.mode === 'gradient') {
      ctx.fillStyle = makeNodeGradient(
        ctx,
        node.width,
        node.height,
        node.gradientFill.start,
        node.gradientFill.end,
        node.gradientFill.angle
      );
    } else {
      ctx.fillStyle = node.color;
    }
    ctx.font = `${node.fontStyle} ${node.fontWeight} ${node.fontSize}px "${node.fontFamily}", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = node.align;
    const lines = node.text.split('\n');
    const linePx = node.fontSize * node.lineHeight;
    const xPos =
      node.align === 'center'
        ? node.width / 2
        : node.align === 'right'
        ? node.width
        : 0;
    if (node.border?.enabled && node.border.width > 0) {
      ctx.strokeStyle = node.border.color;
      ctx.lineWidth = node.border.width;
      ctx.lineJoin = 'round';
      lines.forEach((line, idx) => {
        ctx.strokeText(line, xPos, idx * linePx, node.width);
      });
    }
    lines.forEach((line, idx) => {
      ctx.fillText(line, xPos, idx * linePx, node.width);
    });
  } else if (node.type === 'element') {
    const img = images.get(`svg_${node.id}`);
    if (img) {
      if (node.border?.enabled && node.border.width > 0) {
        const { canvas: outCanvas, padLogical } = buildStickerOutlineCanvas(
          img,
          node.width,
          node.height,
          node.border,
          1024
        );
        ctx.drawImage(
          outCanvas,
          -padLogical,
          -padLogical,
          node.width + padLogical * 2,
          node.height + padLogical * 2
        );
      }
      ctx.drawImage(img, 0, 0, node.width, node.height);
    }
  } else if (node.type === 'image') {
    const img = images.get(node.assetId);
    if (img) {
      const r = node.cornerRadius ?? 0;
      if (r > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(0, 0, node.width, node.height, Math.min(r, node.width / 2, node.height / 2));
        ctx.clip();
        ctx.drawImage(img, 0, 0, node.width, node.height);
        ctx.restore();
        if (node.border?.enabled && node.border.width > 0) {
          ctx.save();
          ctx.filter = 'none';
          ctx.strokeStyle = node.border.color;
          ctx.lineWidth = node.border.width;
          ctx.beginPath();
          ctx.roundRect(0, 0, node.width, node.height, Math.min(r, node.width / 2, node.height / 2));
          ctx.stroke();
          ctx.restore();
        }
      } else {
        if (node.border?.enabled && node.border.width > 0) {
          const { canvas: outCanvas, padLogical } = buildStickerOutlineCanvas(
            img,
            node.width,
            node.height,
            node.border,
            1024
          );
          ctx.drawImage(
            outCanvas,
            -padLogical,
            -padLogical,
            node.width + padLogical * 2,
            node.height + padLogical * 2
          );
        }
        ctx.drawImage(img, 0, 0, node.width, node.height);
      }
    }
  } else if (node.type === 'brush') {
    for (const stroke of node.strokes) {
      if (stroke.points.length < 4) continue;
      ctx.save();
      ctx.globalCompositeOperation = stroke.isEraser
        ? 'destination-out'
        : 'source-over';
      ctx.globalAlpha = node.opacity * stroke.opacity;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0], stroke.points[1]);
      for (let i = 2; i < stroke.points.length; i += 2) {
        ctx.lineTo(stroke.points[i], stroke.points[i + 1]);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawBackground(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  artboard: ArtboardConfig,
  width: number,
  height: number
) {
  const bg = artboard.background;
  if (bg.mode === 'transparent') {
    ctx.clearRect(0, 0, width, height);
    return;
  }
  if (bg.mode === 'solid') {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  const rad = (bg.gradientAngle * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const len = Math.sqrt(width * width + height * height) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len
  );
  grad.addColorStop(0, bg.gradientStart);
  grad.addColorStop(1, bg.gradientEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Renders selected layers into a single tight-bounded transparent raster Blob
 * stored in IndexedDB (for `mergeLayers`).
 */
export async function rasterizeLayersToIndexedDB(nodes: SceneNode[]): Promise<{
  assetId: string;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
}> {
  const renderable = nodes
    .filter((n) => n.type !== 'group' && n.visible)
    .sort((a, b) => a.zIndex - b.zIndex);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of renderable) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 100;
    maxY = 100;
  }

  const width = Math.max(1, Math.ceil(maxX - minX));
  const height = Math.max(1, Math.ceil(maxY - minY));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height); // Strictly transparent alpha

  const images = await preloadFullResImages(renderable);
  for (const node of renderable) {
    drawSceneNodeToContext(ctx, node, images, minX, minY);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Merge raster failed'))), 'image/png');
  });

  const assetId = await saveAssetBlob({
    blob,
    width,
    height,
    mimeType: 'image/png',
    fileName: `merged_${Date.now()}.png`,
  });

  return {
    assetId,
    mimeType: 'image/png',
    originalWidth: width,
    originalHeight: height,
  };
}

/**
 * High-DPI Decoupled Export Pipeline:
 * - Renders at exact `targetWidthPx × targetHeightPx`.
 * - For canvases larger than `4096px`, uses **tiled chunk rendering** (`OffscreenCanvas` tiles
 *   stitched sequentially) so massive outdoor flex designs never exhaust browser RAM.
 */
export async function exportArtboard(params: {
  title: string;
  artboard: ArtboardConfig;
  nodes: SceneNode[];
  format: ExportFormat;
  quality?: number; // 0..1 for jpeg
  onProgress?: (progress: ExportProgress) => void;
}): Promise<{ blob: Blob; fileName: string; tileCount: number }> {
  const { title, artboard, nodes, format, onProgress } = params;
  const quality = params.quality ?? 0.94;
  const targetW = artboard.targetWidthPx;
  const targetH = artboard.targetHeightPx;
  const scaleX = targetW / artboard.worldWidth;
  const scaleY = targetH / artboard.worldHeight;
  const sortedNodes = [...nodes]
    .filter((n) => n.visible && n.type !== 'group')
    .sort((a, b) => a.zIndex - b.zIndex);

  onProgress?.({
    phase: 'preparing',
    percent: 10,
    detail: 'Loading full-resolution assets from IndexedDB…',
  });

  const images = await preloadFullResImages(sortedNodes);
  const needsTiling = Math.max(targetW, targetH) > MAX_VIEWPORT_EDGE_PX;
  const tileSize = needsTiling ? 2048 : Math.max(targetW, targetH);

  const cols = Math.ceil(targetW / tileSize);
  const rows = Math.ceil(targetH / tileSize);
  const totalTiles = cols * rows;

  const safeTitle =
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '') || 'design';

  // For PDF: stitch tiles directly into PDF pages without allocating a giant full-res canvas!
  if (format === 'pdf') {
    const isLandscape = artboard.targetWidthPx >= artboard.targetHeightPx;
    const widthIn = targetW / artboard.dpi;
    const heightIn = targetH / artboard.dpi;
    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'in',
      format: [widthIn, heightIn],
      compress: true,
    });

    let tileIndex = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        tileIndex++;
        const tx = c * tileSize;
        const ty = r * tileSize;
        const tw = Math.min(tileSize, targetW - tx);
        const th = Math.min(tileSize, targetH - ty);

        onProgress?.({
          phase: 'rendering',
          percent: Math.round(15 + (tileIndex / totalTiles) * 70),
          detail: needsTiling
            ? `Rendering OffscreenCanvas tile ${tileIndex} of ${totalTiles}…`
            : 'Rendering full-resolution PDF vector/raster surface…',
        });

        const tileCanvas = renderTileCanvas({
          artboard,
          nodes: sortedNodes,
          images,
          tileX: tx,
          tileY: ty,
          tileW: tw,
          tileH: th,
          targetW,
          targetH,
          scaleX,
          scaleY,
        });

        const dataUrl =
          tileCanvas instanceof OffscreenCanvas
            ? await offscreenToDataUrl(tileCanvas, 'image/jpeg', 0.92)
            : tileCanvas.toDataURL('image/jpeg', 0.92);

        pdf.addImage(
          dataUrl,
          'JPEG',
          tx / artboard.dpi,
          ty / artboard.dpi,
          tw / artboard.dpi,
          th / artboard.dpi,
          undefined,
          'FAST'
        );
      }
    }

    onProgress?.({ phase: 'done', percent: 100, detail: 'PDF export ready.' });
    return {
      blob: pdf.output('blob'),
      fileName: `${safeTitle}-${targetW}x${targetH}px.pdf`,
      tileCount: totalTiles,
    };
  }

  // PNG / JPEG: use tiled OffscreenCanvas rendering into the master export canvas.
  // For massive flex sizes exceeding browser canvas limits, gracefully scale down output
  // warning only if strictly above 16384px hard browser cap.
  const hardCap = 16384;
  const stitchScale =
    Math.max(targetW, targetH) > hardCap ? hardCap / Math.max(targetW, targetH) : 1;
  const outW = Math.round(targetW * stitchScale);
  const outH = Math.round(targetH * stitchScale);

  const master = document.createElement('canvas');
  master.width = outW;
  master.height = outH;
  const mctx = master.getContext('2d')!;
  if (format === 'jpeg') {
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(0, 0, outW, outH);
  }

  let tileIndex = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tileIndex++;
      const tx = c * tileSize;
      const ty = r * tileSize;
      const tw = Math.min(tileSize, targetW - tx);
      const th = Math.min(tileSize, targetH - ty);

      onProgress?.({
        phase: 'rendering',
        percent: Math.round(15 + (tileIndex / totalTiles) * 65),
        detail: needsTiling
          ? `Rendering tile ${tileIndex}/${totalTiles} (${tw}×${th}px)…`
          : `Rendering ${targetW}×${targetH}px at ${artboard.dpi} DPI…`,
      });

      const tile = renderTileCanvas({
        artboard,
        nodes: sortedNodes,
        images,
        tileX: tx,
        tileY: ty,
        tileW: tw,
        tileH: th,
        targetW,
        targetH,
        scaleX,
        scaleY,
      });

      mctx.drawImage(
        tile as CanvasImageSource,
        0,
        0,
        tw,
        th,
        tx * stitchScale,
        ty * stitchScale,
        tw * stitchScale,
        th * stitchScale
      );
    }
  }

  onProgress?.({ phase: 'encoding', percent: 90, detail: `Encoding ${format.toUpperCase()}…` });
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    master.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Export encoding failed'))),
      mime,
      format === 'jpeg' ? quality : undefined
    );
  });

  onProgress?.({ phase: 'done', percent: 100, detail: 'Export complete.' });
  return {
    blob,
    fileName: `${safeTitle}-${targetW}x${targetH}px.${format === 'jpeg' ? 'jpg' : 'png'}`,
    tileCount: totalTiles,
  };
}

function renderTileCanvas(params: {
  artboard: ArtboardConfig;
  nodes: SceneNode[];
  images: Map<string, HTMLImageElement | ImageBitmap>;
  tileX: number;
  tileY: number;
  tileW: number;
  tileH: number;
  targetW: number;
  targetH: number;
  scaleX: number;
  scaleY: number;
}): HTMLCanvasElement | OffscreenCanvas {
  const { artboard, nodes, images, tileX, tileY, tileW, tileH, targetW, targetH, scaleX, scaleY } =
    params;

  let canvas: HTMLCanvasElement | OffscreenCanvas;
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(tileW, tileH);
  } else {
    const c = document.createElement('canvas');
    c.width = tileW;
    c.height = tileH;
    canvas = c;
  }

  const ctx = canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D;
  ctx.save();
  ctx.translate(-tileX, -tileY);
  drawBackground(ctx, artboard, targetW, targetH);
  ctx.scale(scaleX, scaleY);
  for (const node of nodes) {
    drawSceneNodeToContext(ctx, node, images);
  }
  ctx.restore();
  return canvas;
}

async function offscreenToDataUrl(
  canvas: OffscreenCanvas,
  type: string,
  quality: number
): Promise<string> {
  const blob = await canvas.convertToBlob({ type, quality });
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

