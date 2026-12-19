import { describe, it, expect, beforeEach } from 'vitest';
import {
  CM_PER_INCH,
  INCHES_PER_FOOT,
  computeArtboardConfig,
  convertUnit,
  getRecommendedDpi,
  requiresTiledExport,
  toPixels,
} from './units';
import { calculateSnap, getNineSnapPoints } from './snapping';
import { useSceneStore } from './sceneStore';
import {
  DEFAULT_LAYER_EFFECTS,
  GROUP_EFFECT_TOAST_MESSAGE,
  MAX_UNDO_HISTORY,
  MAX_VIEWPORT_EDGE_PX,
} from './types';

function resetStore() {
  useSceneStore.getState().createNewDocument({
    title: 'Test Doc',
    widthValue: 1080,
    heightValue: 1080,
    unit: 'px',
    dpi: 300,
  });
}

describe('Multi-Unit & Print Engine (units.ts)', () => {
  it('converts physical units using exact print formulas', () => {
    expect(INCHES_PER_FOOT).toBe(12);
    expect(CM_PER_INCH).toBe(2.54);
    expect(toPixels(10, 'in', 300)).toBe(3000);
    expect(toPixels(1, 'ft', 150)).toBe(1800); // 12 * 150
    expect(toPixels(2.54, 'cm', 300)).toBe(300); // 1 in * 300
    expect(toPixels(1080, 'px', 72)).toBe(1080);

    expect(convertUnit(1, 'ft', 'in', 300)).toBeCloseTo(12, 4);
    expect(convertUnit(1, 'in', 'cm', 300)).toBeCloseTo(2.54, 4);
    expect(convertUnit(25.4, 'cm', 'in', 300)).toBeCloseTo(10, 4);
  });

  it('recommends DPI by physical scale', () => {
    expect(getRecommendedDpi(8.5, 11, 'in')).toBe(300);
    expect(getRecommendedDpi(1080, 1080, 'px')).toBe(300);
    expect(getRecommendedDpi(3, 6, 'ft')).toBe(150);
    expect(getRecommendedDpi(10, 6, 'ft')).toBe(100);
    expect(getRecommendedDpi(20, 10, 'ft')).toBe(72);
  });

  it('caps live viewport Logical World Coordinates at 4096px while preserving print px', () => {
    const flex = computeArtboardConfig({
      widthValue: 10,
      heightValue: 6,
      unit: 'ft',
      dpi: 72,
    });
    expect(flex.targetWidthPx).toBe(8640); // 120 in * 72
    expect(flex.targetHeightPx).toBe(5184); // 72 in * 72
    expect(Math.max(flex.worldWidth, flex.worldHeight)).toBe(MAX_VIEWPORT_EDGE_PX);
    expect(flex.exportScale).toBeCloseTo(8640 / 4096, 4);
    expect(requiresTiledExport(flex)).toBe(true);

    const ig = computeArtboardConfig({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
    expect(ig.worldWidth).toBe(1080);
    expect(ig.worldHeight).toBe(1080);
    expect(ig.exportScale).toBe(1);
    expect(requiresTiledExport(ig)).toBe(false);
  });
});

describe('9-Point Magnetic Snapping Math (snapping.ts)', () => {
  it('computes 9 exact anchor points (3x3 grid)', () => {
    const pts = getNineSnapPoints({ x: 100, y: 200, width: 100, height: 60 });
    expect(pts).toHaveLength(9);
    expect(pts).toContainEqual({ x: 100, y: 200 }); // top-left
    expect(pts).toContainEqual({ x: 150, y: 230 }); // center-center
    expect(pts).toContainEqual({ x: 200, y: 260 }); // bottom-right
  });

  it('snaps moving object center to artboard center within threshold', () => {
    const result = calculateSnap({
      moving: { x: 494, y: 493, width: 100, height: 100 }, // center at (544, 543) vs (540, 540)
      artboardWidth: 1080,
      artboardHeight: 1080,
      siblings: [],
      threshold: 8,
    });
    expect(result.snappedX).toBe(true);
    expect(result.snappedY).toBe(true);
    expect(result.x).toBe(490);
    expect(result.y).toBe(490);
    expect(result.guides).toHaveLength(2);
    expect(result.guides.every((g) => g.kind === 'artboard')).toBe(true);
  });

  it('snaps moving object edges to visible sibling nodes and ignores hidden/excluded', () => {
    const result = calculateSnap({
      moving: { x: 305, y: 120, width: 80, height: 80 },
      artboardWidth: 1080,
      artboardHeight: 1080,
      siblings: [
        { id: 's1', x: 100, y: 120, width: 200, height: 80, visible: true }, // right edge at 300
        { id: 's2', x: 304, y: 122, width: 100, height: 80, visible: false }, // hidden
      ],
      threshold: 8,
    });
    expect(result.snappedX).toBe(true);
    expect(result.x).toBe(300);
    expect(result.guides.some((g) => g.axis === 'x' && g.kind === 'sibling')).toBe(true);
  });
});

describe('Scene Store, Group/Merge Rules & Undo Cap (sceneStore.ts)', () => {
  beforeEach(() => {
    resetStore();
  });

  it('creates, transforms, duplicates, and removes transparent layers', () => {
    const store = useSceneStore.getState();
    const id = store.addNode({
      id: '',
      name: 'Box',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#3b82f6',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 8,
      x: 100,
      y: 100,
      width: 200,
      height: 150,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });

    expect(useSceneStore.getState().nodes).toHaveLength(1);
    store.updateNodeTransform(id, { x: 240, y: 180, width: 260 });
    expect(useSceneStore.getState().nodes[0].x).toBe(240);
    expect(useSceneStore.getState().nodes[0].width).toBe(260);

    const dupIds = store.duplicateNodes([id]);
    expect(dupIds).toHaveLength(1);
    expect(useSceneStore.getState().nodes).toHaveLength(2);

    store.removeNodes([dupIds[0]]);
    expect(useSceneStore.getState().nodes).toHaveLength(1);
  });

  it('blocks PS Touch effects on group nodes and triggers exact contract toast', () => {
    const store = useSceneStore.getState();
    const a = store.addNode({
      id: '',
      name: 'A',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#ff0000',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });
    const b = store.addNode({
      id: '',
      name: 'B',
      type: 'shape',
      shapeKind: 'circle',
      fill: '#00ff00',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 200,
      y: 100,
      width: 80,
      height: 80,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });

    const groupId = store.groupLayers([a, b]);
    expect(groupId).toBeTruthy();

    // Moving a group propagates to children
    const groupBefore = useSceneStore.getState().nodes.find((n) => n.id === groupId)!;
    expect(groupBefore.width).toBe(230); // (200+80)-50
    store.updateNodeTransform(groupId!, { x: 100, y: 100 });
    const childA = useSceneStore.getState().nodes.find((n) => n.id === a)!;
    expect(childA.x).toBe(100);
    expect(childA.y).toBe(100);

    // Attempting to apply effects/blur/blendMode/opacity MUST fail & push exact toast
    const applied = store.applyLayerEffects(groupId!, { blur: 10 });
    expect(applied).toBe(false);
    expect(store.setLayerBlendMode(groupId!, 'multiply')).toBe(false);
    expect(store.setLayerOpacity(groupId!, 0.5)).toBe(false);

    const groupAfter = useSceneStore.getState().nodes.find((n) => n.id === groupId)!;
    expect(groupAfter.effects.blur).toBe(0);
    expect(groupAfter.blendMode).toBe('normal');
    expect(groupAfter.opacity).toBe(1);

    const latestToast = useSceneStore.getState().toasts.at(-1);
    expect(latestToast?.message).toBe(GROUP_EFFECT_TOAST_MESSAGE);
  });

  it('merges selected layers into a single tight-bounded standard image layer supporting effects', () => {
    const store = useSceneStore.getState();
    const a = store.addNode({
      id: '',
      name: 'A',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#ef4444',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 40,
      y: 60,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });
    const b = store.addNode({
      id: '',
      name: 'B',
      type: 'shape',
      shapeKind: 'circle',
      fill: '#3b82f6',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 200,
      y: 120,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });

    const mergedId = store.mergeLayers([a, b], {
      assetId: 'asset_merged_1',
      mimeType: 'image/png',
      originalWidth: 260,
      originalHeight: 160,
    });

    expect(mergedId).toBeTruthy();
    const nodes = useSceneStore.getState().nodes;
    expect(nodes).toHaveLength(1);
    expect(nodes[0].type).toBe('image');
    expect(nodes[0].x).toBe(40);
    expect(nodes[0].y).toBe(60);
    expect(nodes[0].width).toBe(260);
    expect(nodes[0].height).toBe(160);

    // Merged layer supports all PS Touch effects!
    const ok = store.applyLayerEffects(mergedId!, { brightness: 1.4, blur: 3 });
    expect(ok).toBe(true);
    expect(useSceneStore.getState().nodes[0].effects.brightness).toBe(1.4);
  });

  it('caps zundo undo/redo history at 40 snapshots and evicts oldest edits', () => {
    const store = useSceneStore.getState();
    const id = store.addNode({
      id: '',
      name: 'UndoTarget',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#22c55e',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 0,
      y: 0,
      width: 50,
      height: 50,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });

    for (let i = 1; i <= 65; i++) {
      store.updateNodeTransform(id, { x: i * 5 });
    }

    const past = useSceneStore.temporal.getState().pastStates;
    expect(MAX_UNDO_HISTORY).toBe(40);
    expect(past.length).toBe(MAX_UNDO_HISTORY);
    // Oldest snapshot (initial empty nodes / x=0) must have been evicted
    const oldest = past[0];
    expect(oldest?.nodes?.[0]?.x).toBe(25 * 5);
    // Confirm flipX/flipY updates cleanly
    store.updateNodeTransform(id, { flipX: true, flipY: false });
    expect(useSceneStore.getState().nodes.find((n) => n.id === id)?.flipX).toBe(true);
  });

  it('applyAITransactionResult swaps ONLY assetId while preserving all geometry & effects', () => {
    const store = useSceneStore.getState();
    const id = store.addNode({
      id: '',
      name: 'Photo',
      type: 'image',
      assetId: 'asset_original',
      originalWidth: 800,
      originalHeight: 600,
      mimeType: 'image/png',
      x: 120,
      y: 140,
      width: 400,
      height: 300,
      rotation: 15,
      opacity: 0.9,
      visible: true,
      locked: false,
      blendMode: 'multiply',
      effects: { ...DEFAULT_LAYER_EFFECTS, contrast: 1.3 },
    });

    const ok = store.applyAITransactionResult({
      layerId: id,
      newAssetId: 'asset_nobg',
      originalWidth: 800,
      originalHeight: 600,
    });

    expect(ok).toBe(true);
    const updated = useSceneStore.getState().nodes[0];
    expect(updated.type).toBe('image');
    if (updated.type === 'image') {
      expect(updated.assetId).toBe('asset_nobg');
    }
    expect(updated.x).toBe(120);
    expect(updated.y).toBe(140);
    expect(updated.width).toBe(400);
    expect(updated.height).toBe(300);
    expect(updated.rotation).toBe(15);
    expect(updated.opacity).toBe(0.9);
    expect(updated.blendMode).toBe('multiply');
    expect(updated.effects.contrast).toBe(1.3);
    expect(updated.zIndex).toBe(0);
  });
});

