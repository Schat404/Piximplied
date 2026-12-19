import React, { useEffect, useRef } from 'react';
import {
  Application,
  BlurFilter,
  ColorMatrixFilter,
  Container,
  Filter,
  Graphics,
  Matrix,
  Sprite,
  Text,
  TextStyle,
  Texture,
} from 'pixi.js';
import 'pixi.js/advanced-blend-modes';
import { useSceneStore } from '../core/sceneStore';
import {
  BrushLayerNode,
  ElementLayerNode,
  ImageLayerNode,
  LayerBorder,
  LayerEffects,
  LayerGradientFill,
  SceneNode,
  ShapeLayerNode,
  TextLayerNode,
} from '../core/types';
import {
  clearAllProxyCanvases,
  getViewportProxyCanvas,
  svgToProxyCanvas,
} from './textureProxy';
import {
  buildSilhouetteCanvas,
  buildStickerOutlineCanvas,
} from './silhouetteEffects';

/**
 * Reactive PixiJS v8 Stage — True-Silhouette Shadows/Borders + Advanced Blend Modes.
 *
 * Key Guarantees:
 * - Imports `pixi.js/advanced-blend-modes` + `useBackBuffer: true` so `overlay`,
 *   `darken`, and `lighten` blend accurately against layers AND solid backgrounds.
 * - Drop shadows and borders follow the TRUE vector path (shapes), letter glyphs (text),
 *   and alpha silhouette (Iconify SVGs, transparent PNGs, brush strokes) — NEVER a box.
 * - Deferred texture/filter GC guarantees zero Safari destroyed-texture crashes.
 */
interface PixiStageProps {
  width: number;
  height: number;
}

interface CachedNodeEntry {
  nodeType: SceneNode['type'];
  wrapper: Container;
  /** Layer behind content (holds silhouette shadow & sticker outline) */
  underlay: Container;
  content: Container;
  maskGraphic?: Graphics;
  shapeSignature?: string;
  shapeFillTex?: Texture;
  textSignature?: string;
  imageAssetId?: string;
  imageSourceCanvas?: HTMLCanvasElement;
  svgSignature?: string;
  svgSourceCanvas?: HTMLCanvasElement;
  brushSignature?: string;
  brushTexture?: Texture;
  brushSourceCanvas?: HTMLCanvasElement;
  shadowSignature?: string;
  shadowTexture?: Texture;
  shadowFilters?: Filter[];
  outlineSignature?: string;
  outlineTexture?: Texture;
  borderSignature?: string;
  borderGraphic?: Graphics;
  filterSignature?: string;
  filters?: Filter[];
}

function parseHex(hex: string): number {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    const r = clean[0] + clean[0];
    const g = clean[1] + clean[1];
    const b = clean[2] + clean[2];
    return parseInt(r + g + b, 16) || 0;
  }
  return parseInt(clean.slice(0, 6), 16) || 0;
}

function getFilterSignature(effects: LayerEffects): string {
  return `${effects.brightness}|${effects.contrast}|${effects.saturation}|${effects.hue}|${effects.blur}|${effects.grayscale ? 1 : 0}|${effects.invert ? 1 : 0}`;
}

function buildPixiFilters(effects: LayerEffects): Filter[] {
  const filters: Filter[] = [];

  const needsColorMatrix =
    effects.brightness !== 1 ||
    effects.contrast !== 1 ||
    effects.saturation !== 1 ||
    effects.hue !== 0 ||
    effects.grayscale ||
    effects.invert;

  if (needsColorMatrix) {
    const cm = new ColorMatrixFilter();
    if (effects.brightness !== 1) cm.brightness(effects.brightness, true);
    if (effects.contrast !== 1) cm.contrast(effects.contrast - 1, true);
    if (effects.saturation !== 1) cm.saturate(effects.saturation - 1, true);
    if (effects.hue !== 0) cm.hue(effects.hue, true);
    if (effects.grayscale) cm.desaturate();
    if (effects.invert) cm.negative(true);
    filters.push(cm);
  }

  if (effects.blur > 0) {
    filters.push(new BlurFilter({ strength: effects.blur, quality: 2 }));
  }

  return filters;
}

function mapPixiBlendMode(
  mode: SceneNode['blendMode']
): 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' {
  switch (mode) {
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'darken':
    case 'lighten':
      return mode;
    default:
      return 'normal';
  }
}

function makeGradientCanvas(
  w: number,
  h: number,
  grad: LayerGradientFill
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.min(256, Math.round(w)));
  canvas.height = Math.max(4, Math.min(256, Math.round(h)));
  const ctx = canvas.getContext('2d')!;
  const rad = (grad.angle * Math.PI) / 180;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const len = Math.sqrt(canvas.width ** 2 + canvas.height ** 2) / 2;
  const lg = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len
  );
  lg.addColorStop(0, grad.start);
  lg.addColorStop(1, grad.end);
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Shared exact vector path tracer for Shapes (used for fill, shadow, AND border!). */
function traceShapePath(g: Graphics, node: ShapeLayerNode, overrideRadius?: number) {
  const { width: w, height: h, shapeKind } = node;
  const cornerRadius = overrideRadius ?? node.cornerRadius;

  if (shapeKind === 'rect') {
    if (cornerRadius > 0) g.roundRect(0, 0, w, h, Math.min(cornerRadius, w / 2, h / 2));
    else g.rect(0, 0, w, h);
  } else if (shapeKind === 'roundedRect') {
    g.roundRect(0, 0, w, h, Math.min(Math.max(0, cornerRadius), w / 2, h / 2));
  } else if (shapeKind === 'circle' || shapeKind === 'ellipse') {
    g.ellipse(w / 2, h / 2, w / 2, h / 2);
  } else if (shapeKind === 'triangle') {
    g.poly([w / 2, 0, w, h, 0, h], true);
  } else if (shapeKind === 'star') {
    const cx = w / 2;
    const cy = h / 2;
    const minDim = Math.min(w, h);
    const outerR = minDim / 2;
    const innerR = outerR * 0.45;
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      pts.push(cx + Math.cos(a) * r * (w / minDim));
      pts.push(cy + Math.sin(a) * r * (h / minDim));
    }
    g.poly(pts, true);
  } else if (shapeKind === 'polygon') {
    const pts: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 - Math.PI / 2;
      pts.push(w / 2 + Math.cos(a) * (w / 2));
      pts.push(h / 2 + Math.sin(a) * (h / 2));
    }
    g.poly(pts, true);
  } else if (shapeKind === 'line') {
    g.moveTo(0, h / 2).lineTo(w, h / 2);
  } else if (shapeKind === 'arrow') {
    const headW = Math.min(w * 0.3, 40);
    g.moveTo(0, h / 2)
      .lineTo(w - headW * 0.25, h / 2)
      .moveTo(w - headW, h * 0.15)
      .lineTo(w, h / 2)
      .lineTo(w - headW, h * 0.85);
  }
}

function drawShapeGraphics(
  g: Graphics,
  node: ShapeLayerNode,
  gradTexture?: Texture
) {
  g.clear();
  const { width: w, height: h, shapeKind, fill, stroke, strokeWidth, border } = node;
  const effectiveRadius =
    shapeKind === 'roundedRect' || shapeKind === 'rect'
      ? border?.enabled && border.radius > 0
        ? border.radius
        : node.cornerRadius
      : 0;

  traceShapePath(g, node, effectiveRadius);

  const hasFill = fill && fill !== 'transparent';
  const isLinear = shapeKind === 'line' || shapeKind === 'arrow';

  if (!isLinear && hasFill) {
    if (gradTexture) {
      const m = new Matrix().scale(
        Math.max(1, w) / Math.max(1, gradTexture.width),
        Math.max(1, h) / Math.max(1, gradTexture.height)
      );
      g.fill({ texture: gradTexture, matrix: m });
    } else {
      g.fill({ color: parseHex(fill) });
    }
  }

  // Border / Outline toggle hugs the TRUE vector shape path!
  if (border?.enabled && border.width > 0) {
    g.stroke({
      color: parseHex(border.color),
      width: Math.max(1, border.width),
      cap: 'round',
      join: 'round',
    });
  } else if (isLinear || (strokeWidth > 0 && stroke && stroke !== 'transparent')) {
    g.stroke({
      color: parseHex(isLinear ? stroke || fill : stroke),
      width: Math.max(isLinear ? 4 : 0, strokeWidth),
      cap: 'round',
      join: 'round',
    });
  }
}

function drawDashedImageRoundedBorder(
  g: Graphics,
  w: number,
  h: number,
  border: LayerBorder,
  imageCornerRadius = 0
) {
  g.clear();
  const r = Math.min(Math.max(border.radius ?? 0, imageCornerRadius), w / 2, h / 2);
  const strokeOpts = {
    color: parseHex(border.color),
    width: Math.max(1, border.width),
    cap: 'round' as const,
    join: 'round' as const,
  };
  if (border.style === 'solid') {
    if (r > 0) g.roundRect(0, 0, w, h, r);
    else g.rect(0, 0, w, h);
    g.stroke(strokeOpts);
    return;
  }
  const dash = border.style === 'dotted' ? Math.max(2, border.width * 0.6) : border.width * 3;
  const gap = border.style === 'dotted' ? border.width * 2.2 : border.width * 2;
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 1) return;
    const ux = (x2 - x1) / dist;
    const uy = (y2 - y1) / dist;
    for (let t = 0; t < dist; t += dash + gap) {
      const end = Math.min(dist, t + dash);
      g.moveTo(x1 + ux * t, y1 + uy * t).lineTo(x1 + ux * end, y1 + uy * end);
    }
  };
  seg(r, 0, w - r, 0);
  seg(w, r, w, h - r);
  seg(w - r, h, r, h);
  seg(0, h - r, 0, r);
  g.stroke(strokeOpts);
}

function renderBrushCanvas(node: BrushLayerNode): HTMLCanvasElement {
  const w = Math.max(1, Math.min(2048, Math.ceil(node.width)));
  const h = Math.max(1, Math.min(2048, Math.ceil(node.height)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  for (const stroke of node.strokes) {
    if (stroke.points.length < 4) continue;
    ctx.save();
    ctx.globalCompositeOperation = stroke.isEraser ? 'destination-out' : 'source-over';
    ctx.globalAlpha = stroke.opacity;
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
  return canvas;
}

function injectSvgGradient(node: ElementLayerNode): string {
  const grad = node.gradientFill;
  if (!grad || grad.mode !== 'gradient') return node.svgMarkup;
  let svg = node.svgMarkup;
  if (!svg.includes('xmlns=')) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const gradId = `lg_${node.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const angleRad = (grad.angle * Math.PI) / 180;
  const x1 = Math.round(50 - Math.cos(angleRad) * 50);
  const y1 = Math.round(50 - Math.sin(angleRad) * 50);
  const x2 = Math.round(50 + Math.cos(angleRad) * 50);
  const y2 = Math.round(50 + Math.sin(angleRad) * 50);
  const defs = `<defs><linearGradient id="${gradId}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%"><stop offset="0%" stop-color="${grad.start}"/><stop offset="100%" stop-color="${grad.end}"/></linearGradient></defs>`;
  svg = svg.replace(/<svg\b([^>]*)>/i, `<svg$1>${defs}`);
  svg = svg.replace(/currentColor/gi, `url(#${gradId})`);
  return svg;
}

/** Detect whether an image canvas actually has any transparent pixels (cut-out PNG). */
function canvasHasTransparency(canvas: HTMLCanvasElement): boolean {
  try {
    const sample = document.createElement('canvas');
    sample.width = 32;
    sample.height = 32;
    const ctx = sample.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    sample.width = 0;
    sample.height = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 240) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export const PixiStage: React.FC<PixiStageProps> = ({ width, height }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);

  useEffect(() => {
    let destroyed = false;
    let rafId: number | null = null;
    let gcTimer: number | null = null;
    const host = hostRef.current;
    if (!host) return;

    const app = new Application();
    const bgSolidGraphic = new Graphics();
    const layersContainer = new Container();

    const entries = new Map<string, CachedNodeEntry>();
    const imageTextureCache = new Map<string, Texture>();
    const imageCanvasCache = new Map<string, HTMLCanvasElement>();
    const svgTextureCache = new Map<string, Texture>();
    const svgCanvasCache = new Map<string, HTMLCanvasElement>();
    const retiredTextures: Texture[] = [];
    const retiredFilters: Filter[] = [];
    const loadingKeys = new Set<string>();

    let lastSolidBgKey = '';

    const retireTexture = (tex?: Texture) => {
      if (!tex || tex === Texture.EMPTY) return;
      retiredTextures.push(tex);
    };

    const retireFilters = (filters?: Filter[]) => {
      if (!filters) return;
      for (const f of filters) retiredFilters.push(f);
    };

    const flushRetired = () => {
      if (destroyed) return;
      const bound = new Set<Texture>();
      for (const e of entries.values()) {
        for (const child of e.content.children) {
          if (child instanceof Sprite && child.texture) bound.add(child.texture);
        }
        for (const child of e.underlay.children) {
          if (child instanceof Sprite && child.texture) bound.add(child.texture);
        }
        if (e.shapeFillTex) bound.add(e.shapeFillTex);
        if (e.brushTexture) bound.add(e.brushTexture);
        if (e.shadowTexture) bound.add(e.shadowTexture);
        if (e.outlineTexture) bound.add(e.outlineTexture);
      }

      const keep: Texture[] = [];
      for (const tex of retiredTextures) {
        if (bound.has(tex)) keep.push(tex);
        else {
          try {
            tex.destroy(true);
          } catch {
            // already destroyed
          }
        }
      }
      retiredTextures.length = 0;
      retiredTextures.push(...keep);

      for (const f of retiredFilters) {
        try {
          f.destroy();
        } catch {
          // ignore
        }
      }
      retiredFilters.length = 0;
    };

    const scheduleGC = () => {
      if (gcTimer !== null) return;
      gcTimer = window.setTimeout(() => {
        gcTimer = null;
        flushRetired();
      }, 650);
    };

    const scheduleSync = () => {
      if (destroyed || rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncFromStore();
      });
    };

    const clearUnderlay = (entry: CachedNodeEntry) => {
      retireFilters(entry.shadowFilters);
      entry.shadowFilters = undefined;
      const removed = entry.underlay.removeChildren();
      for (const child of removed) child.destroy();
      retireTexture(entry.shadowTexture);
      retireTexture(entry.outlineTexture);
      entry.shadowTexture = undefined;
      entry.outlineTexture = undefined;
      entry.shadowSignature = undefined;
      entry.outlineSignature = undefined;
    };

    const destroyEntry = (entry: CachedNodeEntry) => {
      entry.wrapper.filters = null;
      retireFilters(entry.filters);
      entry.filters = undefined;
      clearUnderlay(entry);
      if (entry.maskGraphic) {
        entry.maskGraphic.destroy();
        entry.maskGraphic = undefined;
      }
      if (entry.borderGraphic) {
        entry.borderGraphic.destroy();
        entry.borderGraphic = undefined;
      }
      entry.wrapper.destroy({ children: true, texture: false });
      retireTexture(entry.brushTexture);
      retireTexture(entry.shapeFillTex);
      entry.brushTexture = undefined;
      entry.shapeFillTex = undefined;
      scheduleGC();
    };

    const syncFromStore = () => {
      if (destroyed || !appRef.current) return;
      const state = useSceneStore.getState();
      const { artboard, nodes } = state;

      const targetW = Math.max(1, artboard.worldWidth);
      const targetH = Math.max(1, artboard.worldHeight);
      if (app.renderer.width !== targetW || app.renderer.height !== targetH) {
        app.renderer.resize(targetW, targetH);
      }

      // Draw zero-VRAM solid/gradient artboard background inside PixiJS so
      // `overlay`, `darken`, `lighten`, `multiply`, and `screen` blend directly
      // against the real artboard background!
      const bg = artboard.background;
      const solidBgKey = `${bg.mode}|${bg.color}|${targetW}x${targetH}`;
      if (solidBgKey !== lastSolidBgKey) {
        lastSolidBgKey = solidBgKey;
        bgSolidGraphic.clear();
        if (bg.mode === 'solid') {
          bgSolidGraphic.rect(0, 0, targetW, targetH).fill({ color: parseHex(bg.color) });
          bgSolidGraphic.visible = true;
        } else {
          bgSolidGraphic.visible = false;
        }
      }

      const ordered = [...nodes]
        .filter((n) => n.visible && n.type !== 'group')
        .sort((a, b) => a.zIndex - b.zIndex);

      const liveIds = new Set(ordered.map((n) => n.id));
      const liveAssetIds = new Set<string>();
      const liveSvgKeys = new Set<string>();

      for (const [id, entry] of entries.entries()) {
        if (!liveIds.has(id)) {
          if (entry.wrapper.parent) layersContainer.removeChild(entry.wrapper);
          destroyEntry(entry);
          entries.delete(id);
        }
      }

      for (let idx = 0; idx < ordered.length; idx++) {
        const node = ordered[idx];
        try {
          let entry = entries.get(node.id);
          if (entry && entry.nodeType !== node.type) {
            if (entry.wrapper.parent) layersContainer.removeChild(entry.wrapper);
            destroyEntry(entry);
            entries.delete(node.id);
            entry = undefined;
          }

          if (!entry) {
            const wrapper = new Container();
            const underlay = new Container();
            const content = new Container();
            wrapper.addChild(underlay);
            wrapper.addChild(content);
            entry = { nodeType: node.type, wrapper, underlay, content };
            entries.set(node.id, entry);
            layersContainer.addChild(wrapper);
          }

          const { wrapper, underlay, content } = entry;

          // Position & rotation around center
          wrapper.position.set(node.x + node.width / 2, node.y + node.height / 2);
          wrapper.pivot.set(node.width / 2, node.height / 2);
          wrapper.rotation = (node.rotation * Math.PI) / 180;
          wrapper.alpha = node.opacity;
          wrapper.blendMode = mapPixiBlendMode(node.blendMode);

          // Mirror flip applies to both content AND its true-silhouette underlay!
          const sx = node.flipX ? -1 : 1;
          const sy = node.flipY ? -1 : 1;
          content.position.set(node.width / 2, node.height / 2);
          content.pivot.set(node.width / 2, node.height / 2);
          content.scale.set(sx, sy);

          underlay.position.set(node.width / 2, node.height / 2);
          underlay.pivot.set(node.width / 2, node.height / 2);
          underlay.scale.set(sx, sy);

          if (layersContainer.children[idx] !== wrapper) {
            layersContainer.setChildIndex(wrapper, idx);
          }

          // Filters (color matrix + blur) applied to main content
          const fSig = getFilterSignature(node.effects);
          if (fSig !== entry.filterSignature) {
            entry.filterSignature = fSig;
            const prevFilters = entry.filters;
            const nextFilters = buildPixiFilters(node.effects);
            entry.filters = nextFilters;
            content.filters = nextFilters.length > 0 ? nextFilters : null;
            retireFilters(prevFilters);
            scheduleGC();
          }

          // Determine source canvas for alpha-silhouette shadows & sticker outlines
          let alphaSource: HTMLCanvasElement | undefined;
          let outlineHandledNatively = false;
          let shadowHandledNatively = false;

          if (node.type === 'shape') {
            outlineHandledNatively = true;
            shadowHandledNatively = true;
            const sNode = node as ShapeLayerNode;
            const gf = sNode.gradientFill;
            const gradSig =
              gf?.mode === 'gradient'
                ? `g:${gf.start}:${gf.end}:${gf.angle}`
                : 'solid';
            const bSig = sNode.border?.enabled
              ? `b:${sNode.border.color}:${sNode.border.width}:${sNode.border.radius}:${sNode.border.style}`
              : 'nb';
            const sig = `${sNode.shapeKind}|${sNode.fill}|${gradSig}|${sNode.stroke}|${sNode.strokeWidth}|${sNode.cornerRadius}|${bSig}|${Math.round(sNode.width)}x${Math.round(sNode.height)}`;
            if (sig !== entry.shapeSignature) {
              entry.shapeSignature = sig;
              let g = content.children[0] as Graphics | undefined;
              if (!g) {
                g = new Graphics();
                content.addChild(g);
              }
              const prevGrad = entry.shapeFillTex;
              let nextGrad: Texture | undefined;
              if (gf?.mode === 'gradient') {
                nextGrad = Texture.from(makeGradientCanvas(sNode.width, sNode.height, gf));
              }
              entry.shapeFillTex = nextGrad;
              drawShapeGraphics(g, sNode, nextGrad);
              if (prevGrad) {
                retireTexture(prevGrad);
                scheduleGC();
              }
            }
          } else if (node.type === 'text') {
            outlineHandledNatively = true;
            shadowHandledNatively = true;
            const tNode = node as TextLayerNode;
            const gf = tNode.gradientFill;
            const ds = tNode.effects.dropShadow;
            const bd = tNode.border;
            const gradSig =
              gf?.mode === 'gradient'
                ? `g:${gf.start}:${gf.end}:${gf.angle}`
                : 'solid';
            const sig = `${tNode.text}|${tNode.fontFamily}|${tNode.fontSize}|${tNode.fontWeight}|${tNode.fontStyle}|${tNode.color}|${gradSig}|${tNode.align}|${tNode.letterSpacing}|${tNode.lineHeight}|${Math.round(tNode.width)}|ds:${ds.enabled}:${ds.color}:${ds.blur}:${ds.offsetX}:${ds.offsetY}:${ds.alpha}|bd:${bd?.enabled}:${bd?.color}:${bd?.width}`;
            if (sig !== entry.textSignature) {
              entry.textSignature = sig;
              const style = new TextStyle({
                fontFamily: tNode.fontFamily,
                fontSize: tNode.fontSize,
                fontWeight: tNode.fontWeight,
                fontStyle: tNode.fontStyle,
                fill: gf?.mode === 'gradient' ? gf.start : tNode.color,
                align: tNode.align,
                letterSpacing: tNode.letterSpacing,
                lineHeight: tNode.fontSize * tNode.lineHeight,
                wordWrap: true,
                wordWrapWidth: Math.max(10, tNode.width),
                stroke:
                  bd?.enabled && bd.width > 0
                    ? { color: bd.color, width: bd.width, join: 'round' }
                    : undefined,
                dropShadow: ds.enabled
                  ? {
                      color: ds.color,
                      alpha: ds.alpha,
                      blur: ds.blur,
                      distance: Math.hypot(ds.offsetX, ds.offsetY),
                      angle: Math.atan2(ds.offsetY, ds.offsetX),
                    }
                  : false,
              });
              let textObj = content.children[0] as Text | undefined;
              if (!textObj) {
                textObj = new Text({ text: tNode.text, style });
                content.addChild(textObj);
              } else {
                textObj.text = tNode.text;
                textObj.style = style;
              }
              if (tNode.align === 'center') {
                textObj.x = Math.max(0, (tNode.width - textObj.width) / 2);
              } else if (tNode.align === 'right') {
                textObj.x = Math.max(0, tNode.width - textObj.width);
              } else {
                textObj.x = 0;
              }
            }
          } else if (node.type === 'image') {
            const imgNode = node as ImageLayerNode;
            liveAssetIds.add(imgNode.assetId);
            if (entry.imageAssetId) liveAssetIds.add(entry.imageAssetId);
            const cached = imageTextureCache.get(imgNode.assetId);
            alphaSource = imageCanvasCache.get(imgNode.assetId);

            if (cached) {
              let spr = content.children[0] as Sprite | undefined;
              if (!spr) {
                spr = new Sprite(cached);
                content.addChild(spr);
              } else if (spr.texture !== cached) {
                spr.texture = cached;
              }
              spr.width = imgNode.width;
              spr.height = imgNode.height;
              entry.imageAssetId = imgNode.assetId;
              entry.imageSourceCanvas = alphaSource;

              const r = imgNode.cornerRadius ?? 0;
              if (r > 0) {
                if (!entry.maskGraphic) {
                  entry.maskGraphic = new Graphics();
                  content.addChild(entry.maskGraphic);
                }
                entry.maskGraphic.clear();
                entry.maskGraphic.roundRect(
                  0,
                  0,
                  imgNode.width,
                  imgNode.height,
                  Math.min(r, imgNode.width / 2, imgNode.height / 2)
                );
                entry.maskGraphic.fill({ color: 0xffffff });
                spr.mask = entry.maskGraphic;
              } else if (entry.maskGraphic) {
                spr.mask = null;
                content.removeChild(entry.maskGraphic);
                entry.maskGraphic.destroy();
                entry.maskGraphic = undefined;
              }
            } else if (!loadingKeys.has(imgNode.assetId)) {
              loadingKeys.add(imgNode.assetId);
              getViewportProxyCanvas(imgNode.assetId)
                .then((canvas) => {
                  loadingKeys.delete(imgNode.assetId);
                  if (!canvas || destroyed) return;
                  imageCanvasCache.set(imgNode.assetId, canvas);
                  imageTextureCache.set(imgNode.assetId, Texture.from(canvas));
                  scheduleSync();
                })
                .catch(() => {
                  loadingKeys.delete(imgNode.assetId);
                });
            }
          } else if (node.type === 'element') {
            const elNode = node as ElementLayerNode;
            const usesCurrentColor = /currentColor/i.test(elNode.svgMarkup);
            const isGradient = elNode.gradientFill?.mode === 'gradient';

            const svgKey = isGradient
              ? `svg_${elNode.id}_g_${elNode.gradientFill!.start}_${elNode.gradientFill!.end}_${elNode.gradientFill!.angle}`
              : usesCurrentColor
              ? `svg_${elNode.id}_mask`
              : `svg_${elNode.id}_${elNode.tintColor ?? 'none'}`;

            liveSvgKeys.add(svgKey);
            if (entry.svgSignature) liveSvgKeys.add(entry.svgSignature);
            const cached = svgTextureCache.get(svgKey);
            alphaSource = svgCanvasCache.get(svgKey);

            if (cached) {
              let spr = content.children[0] as Sprite | undefined;
              if (!spr) {
                spr = new Sprite(cached);
                content.addChild(spr);
              } else if (spr.texture !== cached) {
                spr.texture = cached;
              }
              spr.width = elNode.width;
              spr.height = elNode.height;
              spr.tint =
                !isGradient && usesCurrentColor && elNode.tintColor
                  ? parseHex(elNode.tintColor)
                  : 0xffffff;
              entry.svgSignature = svgKey;
              entry.svgSourceCanvas = alphaSource;
            } else if (!loadingKeys.has(svgKey)) {
              loadingKeys.add(svgKey);
              const markup = isGradient ? injectSvgGradient(elNode) : elNode.svgMarkup;
              const rasterTint = isGradient
                ? undefined
                : usesCurrentColor
                ? '#ffffff'
                : elNode.tintColor;

              svgToProxyCanvas(markup, rasterTint, 512)
                .then((canvas) => {
                  loadingKeys.delete(svgKey);
                  if (destroyed) return;
                  svgCanvasCache.set(svgKey, canvas);
                  svgTextureCache.set(svgKey, Texture.from(canvas));
                  scheduleSync();
                })
                .catch((err) => {
                  loadingKeys.delete(svgKey);
                  console.warn('SVG rasterization failed:', elNode.id, err);
                });
            }
          } else if (node.type === 'brush') {
            const bNode = node as BrushLayerNode;
            const sig = `${bNode.strokes.length}|${Math.round(bNode.width)}x${Math.round(bNode.height)}`;
            if (sig !== entry.brushSignature) {
              entry.brushSignature = sig;
              const prevTex = entry.brushTexture;
              const canvas = renderBrushCanvas(bNode);
              entry.brushSourceCanvas = canvas;
              const nextTex = Texture.from(canvas);
              entry.brushTexture = nextTex;
              let spr = content.children[0] as Sprite | undefined;
              if (!spr) {
                spr = new Sprite(nextTex);
                content.addChild(spr);
              } else {
                spr.texture = nextTex;
              }
              retireTexture(prevTex);
              scheduleGC();
            }
            alphaSource = entry.brushSourceCanvas;
            const spr = content.children[0] as Sprite | undefined;
            if (spr) {
              spr.width = bNode.width;
              spr.height = bNode.height;
            }
          }

          // =========================================================================
          // TRUE-SILHOUETTE DROP SHADOW (NEVER a rectangular box!)
          // =========================================================================
          const ds = node.effects.dropShadow;
          const border = node.border;

          if (shadowHandledNatively && node.type === 'shape') {
            const sNode = node as ShapeLayerNode;
            const sSig = ds.enabled
              ? `shape|${sNode.shapeKind}|${sNode.cornerRadius}|${border?.radius ?? 0}|${ds.color}|${ds.alpha}|${ds.blur}|${ds.offsetX}|${ds.offsetY}|${Math.round(sNode.width)}x${Math.round(sNode.height)}`
              : 'off';
            if (sSig !== entry.shadowSignature) {
              entry.shadowSignature = sSig;
              // Remove old shadow child if any (tag index 0)
              const existing = underlay.getChildByLabel('shadow') as Graphics | null;
              if (existing) {
                existing.filters = null;
                underlay.removeChild(existing);
                existing.destroy();
              }
              retireFilters(entry.shadowFilters);
              entry.shadowFilters = undefined;

              if (ds.enabled) {
                const sg = new Graphics();
                sg.label = 'shadow';
                const effR =
                  sNode.shapeKind === 'roundedRect' || sNode.shapeKind === 'rect'
                    ? border?.enabled && border.radius > 0
                      ? border.radius
                      : sNode.cornerRadius
                    : 0;
                traceShapePath(sg, sNode, effR);
                const isLinear =
                  sNode.shapeKind === 'line' || sNode.shapeKind === 'arrow';
                if (isLinear) {
                  sg.stroke({
                    color: parseHex(ds.color),
                    width: Math.max(4, sNode.strokeWidth),
                    alpha: ds.alpha,
                    cap: 'round',
                  });
                } else {
                  sg.fill({ color: parseHex(ds.color), alpha: ds.alpha });
                }
                sg.position.set(ds.offsetX, ds.offsetY);
                if (ds.blur > 0) {
                  const bf = new BlurFilter({ strength: ds.blur * 0.7, quality: 2 });
                  entry.shadowFilters = [bf];
                  sg.filters = [bf];
                }
                underlay.addChildAt(sg, 0);
              }
              scheduleGC();
            }
          } else if (!shadowHandledNatively && alphaSource) {
            const sSig = ds.enabled
              ? `sil|${node.type}|${entry.imageAssetId ?? entry.svgSignature ?? entry.brushSignature}|${ds.color}|${ds.alpha}|${ds.blur}|${ds.offsetX}|${ds.offsetY}|${Math.round(node.width)}x${Math.round(node.height)}`
              : 'off';
            if (sSig !== entry.shadowSignature) {
              entry.shadowSignature = sSig;
              const existing = underlay.getChildByLabel('shadow') as Sprite | null;
              if (existing) {
                existing.filters = null;
                underlay.removeChild(existing);
                existing.destroy();
              }
              retireTexture(entry.shadowTexture);
              retireFilters(entry.shadowFilters);
              entry.shadowTexture = undefined;
              entry.shadowFilters = undefined;

              if (ds.enabled) {
                const silCanvas = buildSilhouetteCanvas(
                  alphaSource,
                  node.width,
                  node.height,
                  ds.color,
                  512
                );
                const silTex = Texture.from(silCanvas);
                entry.shadowTexture = silTex;
                const sp = new Sprite(silTex);
                sp.label = 'shadow';
                sp.width = node.width;
                sp.height = node.height;
                sp.position.set(ds.offsetX, ds.offsetY);
                sp.alpha = ds.alpha;
                if (ds.blur > 0) {
                  const bf = new BlurFilter({ strength: ds.blur * 0.7, quality: 2 });
                  entry.shadowFilters = [bf];
                  sp.filters = [bf];
                }
                underlay.addChildAt(sp, 0);
              }
              scheduleGC();
            }
          }

          // =========================================================================
          // TRUE-SILHOUETTE BORDER / STICKER OUTLINE (NEVER a box on transparent elements!)
          // =========================================================================
          if (!outlineHandledNatively) {
            const isOpaqueImage =
              node.type === 'image' &&
              alphaSource &&
              !canvasHasTransparency(alphaSource);

            if (isOpaqueImage) {
              // For solid opaque rectangular photos, draw clean rounded border matching cornerRadius
              const bSig = border?.enabled
                ? `img|${border.color}|${border.width}|${border.radius}|${border.style}|${(node as ImageLayerNode).cornerRadius ?? 0}|${Math.round(node.width)}x${Math.round(node.height)}`
                : 'off';
              if (bSig !== entry.borderSignature) {
                entry.borderSignature = bSig;
                if (border?.enabled && border.width > 0) {
                  if (!entry.borderGraphic) {
                    entry.borderGraphic = new Graphics();
                    content.addChild(entry.borderGraphic);
                  }
                  drawDashedImageRoundedBorder(
                    entry.borderGraphic,
                    node.width,
                    node.height,
                    border,
                    (node as ImageLayerNode).cornerRadius ?? 0
                  );
                } else if (entry.borderGraphic) {
                  content.removeChild(entry.borderGraphic);
                  entry.borderGraphic.destroy();
                  entry.borderGraphic = undefined;
                }
              }
              // Remove any sticker outline if switching from transparent to opaque
              const existingOut = underlay.getChildByLabel('outline');
              if (existingOut) {
                underlay.removeChild(existingOut);
                existingOut.destroy();
                retireTexture(entry.outlineTexture);
                entry.outlineTexture = undefined;
                entry.outlineSignature = undefined;
              }
            } else if (alphaSource) {
              // Remove box border graphic if present
              if (entry.borderGraphic) {
                content.removeChild(entry.borderGraphic);
                entry.borderGraphic.destroy();
                entry.borderGraphic = undefined;
                entry.borderSignature = undefined;
              }
              const oSig = border?.enabled
                ? `out|${entry.imageAssetId ?? entry.svgSignature ?? entry.brushSignature}|${border.color}|${border.width}|${border.style}|${Math.round(node.width)}x${Math.round(node.height)}`
                : 'off';
              if (oSig !== entry.outlineSignature) {
                entry.outlineSignature = oSig;
                const existing = underlay.getChildByLabel('outline') as Sprite | null;
                if (existing) {
                  underlay.removeChild(existing);
                  existing.destroy();
                }
                retireTexture(entry.outlineTexture);
                entry.outlineTexture = undefined;

                if (border?.enabled && border.width > 0) {
                  const { canvas: outCanvas, padLogical } = buildStickerOutlineCanvas(
                    alphaSource,
                    node.width,
                    node.height,
                    border,
                    512
                  );
                  const outTex = Texture.from(outCanvas);
                  entry.outlineTexture = outTex;
                  const sp = new Sprite(outTex);
                  sp.label = 'outline';
                  sp.position.set(-padLogical, -padLogical);
                  sp.width = node.width + padLogical * 2;
                  sp.height = node.height + padLogical * 2;
                  underlay.addChild(sp);
                }
                scheduleGC();
              }
            }
          }
        } catch (err) {
          console.warn('PixiStage node sync skipped:', node.id, err);
        }
      }

      // Queue unused cached textures for deferred GC
      for (const [assetId, tex] of imageTextureCache.entries()) {
        if (!liveAssetIds.has(assetId)) {
          imageTextureCache.delete(assetId);
          imageCanvasCache.delete(assetId);
          retireTexture(tex);
          scheduleGC();
        }
      }
      for (const [svgKey, tex] of svgTextureCache.entries()) {
        if (!liveSvgKeys.has(svgKey)) {
          svgTextureCache.delete(svgKey);
          svgCanvasCache.delete(svgKey);
          retireTexture(tex);
          scheduleGC();
        }
      }
    };

    let unsubscribe: (() => void) | undefined;
    let contextLostHandler: ((e: Event) => void) | undefined;

    (async () => {
      try {
        await app.init({
          width: Math.max(1, width),
          height: Math.max(1, height),
          backgroundAlpha: 0,
          antialias: Math.max(width, height) <= 2048,
          resolution: 1,
          autoDensity: false,
          preference: 'webgl',
          preserveDrawingBuffer: true,
          useBackBuffer: true, // REQUIRED for PixiJS v8 overlay, darken & lighten blend modes!
        });

        if (destroyed) {
          app.destroy(true);
          return;
        }

        appRef.current = app;
        app.stage.addChild(bgSolidGraphic);
        app.stage.addChild(layersContainer);

        const canvas = app.canvas as HTMLCanvasElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        canvas.style.pointerEvents = 'none';

        contextLostHandler = (e: Event) => {
          e.preventDefault();
          console.warn('WebGL context lost — awaiting restore.');
        };
        canvas.addEventListener('webglcontextlost', contextLostHandler, false);

        host.innerHTML = '';
        host.appendChild(canvas);

        syncFromStore();

        unsubscribe = useSceneStore.subscribe((state, prev) => {
          if (state.nodes !== prev.nodes || state.artboard !== prev.artboard) {
            scheduleSync();
          }
        });
      } catch (err) {
        console.error('PixiJS WebGL initialization error:', err);
      }
    })();

    return () => {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (gcTimer !== null) window.clearTimeout(gcTimer);
      unsubscribe?.();
      if (appRef.current?.canvas && contextLostHandler) {
        appRef.current.canvas.removeEventListener(
          'webglcontextlost',
          contextLostHandler
        );
      }
      for (const entry of entries.values()) {
        destroyEntry(entry);
      }
      entries.clear();
      flushRetired();
      for (const tex of imageTextureCache.values()) {
        try {
          tex.destroy(true);
        } catch {
          // ignore
        }
      }
      imageTextureCache.clear();
      imageCanvasCache.clear();
      for (const tex of svgTextureCache.values()) {
        try {
          tex.destroy(true);
        } catch {
          // ignore
        }
      }
      svgTextureCache.clear();
      svgCanvasCache.clear();
      clearAllProxyCanvases();
      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
    };
  }, []);

  return <div ref={hostRef} className="w-full h-full pointer-events-none" />;
};
