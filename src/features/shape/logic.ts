import { DEFAULT_LAYER_EFFECTS, ShapeKind, ShapeLayerNode } from '../../core/types';
import { useSceneStore } from '../../core/sceneStore';

export interface ShapeCatalogItem {
  kind: ShapeKind;
  label: string;
  defaultFill: string;
  defaultStroke?: string;
  defaultStrokeWidth?: number;
  widthFactor?: number;
  heightFactor?: number;
}

export const SHAPE_CATALOG: ShapeCatalogItem[] = [
  { kind: 'rect', label: 'Rectangle', defaultFill: '#3b82f6' },
  { kind: 'roundedRect', label: 'Rounded', defaultFill: '#6366f1' },
  { kind: 'circle', label: 'Circle', defaultFill: '#06b6d4' },
  { kind: 'triangle', label: 'Triangle', defaultFill: '#f59e0b' },
  { kind: 'star', label: 'Star', defaultFill: '#eab308' },
  { kind: 'polygon', label: 'Hexagon', defaultFill: '#10b981' },
  {
    kind: 'line',
    label: 'Line',
    defaultFill: 'transparent',
    defaultStroke: '#e2e8f0',
    defaultStrokeWidth: 6,
    heightFactor: 0.16,
  },
  {
    kind: 'arrow',
    label: 'Arrow',
    defaultFill: 'transparent',
    defaultStroke: '#38bdf8',
    defaultStrokeWidth: 6,
    heightFactor: 0.35,
  },
];

export function createShapeNode(
  kind: ShapeKind,
  artboardWidth: number,
  artboardHeight: number
): Omit<ShapeLayerNode, 'zIndex'> {
  const meta = SHAPE_CATALOG.find((s) => s.kind === kind) ?? SHAPE_CATALOG[0];
  const base = Math.max(80, Math.round(Math.min(artboardWidth, artboardHeight) * 0.24));
  const width = Math.round(base * (meta.widthFactor ?? 1));
  const height = Math.round(base * (meta.heightFactor ?? 1));

  // Offset slightly from exact center if other shapes already exist so new shapes are visible
  const existing = useSceneStore.getState().nodes.length;
  const jitter = (existing % 5) * 20;

  return {
    id: '',
    name: meta.label,
    type: 'shape',
    shapeKind: kind,
    x: Math.round(artboardWidth / 2 - width / 2 + jitter),
    y: Math.round(artboardHeight / 2 - height / 2 + jitter),
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'normal',
    effects: DEFAULT_LAYER_EFFECTS,
    fill: meta.defaultFill,
    stroke: meta.defaultStroke ?? 'transparent',
    strokeWidth: meta.defaultStrokeWidth ?? 0,
    cornerRadius: kind === 'roundedRect' ? 24 : 0,
  };
}

export function addShapeToScene(kind: ShapeKind): string {
  const { artboard, addNode } = useSceneStore.getState();
  return addNode(createShapeNode(kind, artboard.worldWidth, artboard.worldHeight));
}

