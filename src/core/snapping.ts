import { SceneNode, SnapGuide } from './types';

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SnapResult {
  x: number;
  y: number;
  snappedX: boolean;
  snappedY: boolean;
  guides: SnapGuide[];
}

interface Anchor {
  value: number;
  label: string;
}

interface TargetLine {
  position: number;
  kind: 'artboard' | 'sibling';
  label: string;
}

/**
 * 9-point magnetic snapping math:
 * Compares the moving object's Left, Center, Right (X) and Top, Middle, Bottom (Y)
 * against the artboard's edges/center AND every visible sibling's edges/center.
 * That produces 3x3 = 9 exact snap anchor points per target!
 */
export function calculateSnap(params: {
  moving: RectBounds;
  artboardWidth: number;
  artboardHeight: number;
  siblings: Array<Pick<SceneNode, 'id' | 'x' | 'y' | 'width' | 'height' | 'visible'>>;
  excludeIds?: string[];
  threshold?: number;
}): SnapResult {
  const { moving, artboardWidth, artboardHeight, siblings } = params;
  const exclude = new Set(params.excludeIds ?? []);
  const threshold = params.threshold ?? 8;

  const xAnchors: Anchor[] = [
    { value: moving.x, label: 'left' },
    { value: moving.x + moving.width / 2, label: 'centerX' },
    { value: moving.x + moving.width, label: 'right' },
  ];

  const yAnchors: Anchor[] = [
    { value: moving.y, label: 'top' },
    { value: moving.y + moving.height / 2, label: 'centerY' },
    { value: moving.y + moving.height, label: 'bottom' },
  ];

  const xTargets: TargetLine[] = [
    { position: 0, kind: 'artboard', label: 'Left Edge' },
    { position: artboardWidth / 2, kind: 'artboard', label: 'Center X' },
    { position: artboardWidth, kind: 'artboard', label: 'Right Edge' },
  ];

  const yTargets: TargetLine[] = [
    { position: 0, kind: 'artboard', label: 'Top Edge' },
    { position: artboardHeight / 2, kind: 'artboard', label: 'Center Y' },
    { position: artboardHeight, kind: 'artboard', label: 'Bottom Edge' },
  ];

  for (const s of siblings) {
    if (!s.visible || exclude.has(s.id)) continue;
    xTargets.push(
      { position: s.x, kind: 'sibling', label: 'Sibling Left' },
      { position: s.x + s.width / 2, kind: 'sibling', label: 'Sibling Center' },
      { position: s.x + s.width, kind: 'sibling', label: 'Sibling Right' }
    );
    yTargets.push(
      { position: s.y, kind: 'sibling', label: 'Sibling Top' },
      { position: s.y + s.height / 2, kind: 'sibling', label: 'Sibling Middle' },
      { position: s.y + s.height, kind: 'sibling', label: 'Sibling Bottom' }
    );
  }

  let bestXDelta: number | null = null;
  let bestXDist = threshold + 0.0001;
  let bestXTarget: TargetLine | null = null;

  for (const anchor of xAnchors) {
    for (const target of xTargets) {
      const dist = Math.abs(target.position - anchor.value);
      if (dist <= threshold && dist < bestXDist) {
        bestXDist = dist;
        bestXDelta = target.position - anchor.value;
        bestXTarget = target;
      }
    }
  }

  let bestYDelta: number | null = null;
  let bestYDist = threshold + 0.0001;
  let bestYTarget: TargetLine | null = null;

  for (const anchor of yAnchors) {
    for (const target of yTargets) {
      const dist = Math.abs(target.position - anchor.value);
      if (dist <= threshold && dist < bestYDist) {
        bestYDist = dist;
        bestYDelta = target.position - anchor.value;
        bestYTarget = target;
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (bestXTarget !== null) {
    guides.push({
      axis: 'x',
      position: bestXTarget.position,
      kind: bestXTarget.kind,
      label: bestXTarget.label,
    });
  }
  if (bestYTarget !== null) {
    guides.push({
      axis: 'y',
      position: bestYTarget.position,
      kind: bestYTarget.kind,
      label: bestYTarget.label,
    });
  }

  return {
    x: bestXDelta !== null ? moving.x + bestXDelta : moving.x,
    y: bestYDelta !== null ? moving.y + bestYDelta : moving.y,
    snappedX: bestXDelta !== null,
    snappedY: bestYDelta !== null,
    guides,
  };
}

/**
 * Returns the 9 snap anchor points (3x3 grid) of a rectangle.
 * Useful for overlay handles and unit tests.
 */
export function getNineSnapPoints(bounds: RectBounds): Array<{ x: number; y: number }> {
  const xs = [bounds.x, bounds.x + bounds.width / 2, bounds.x + bounds.width];
  const ys = [bounds.y, bounds.y + bounds.height / 2, bounds.y + bounds.height];
  const pts: Array<{ x: number; y: number }> = [];
  for (const y of ys) {
    for (const x of xs) {
      pts.push({ x, y });
    }
  }
  return pts;
}

