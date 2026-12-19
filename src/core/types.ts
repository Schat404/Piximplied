export type PhysicalUnit = 'px' | 'in' | 'cm' | 'ft';

export type ShapeKind =
  | 'rect'
  | 'roundedRect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'polygon'
  | 'line'
  | 'arrow';

export type BlendModeType =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten';

export interface LayerEffects {
  brightness: number; // 0 to 2 (1 default)
  contrast: number; // 0 to 2 (1 default)
  saturation: number; // 0 to 2 (1 default)
  blur: number; // 0 to 40 px
  hue: number; // -180 to 180 deg
  grayscale: boolean;
  invert: boolean;
  dropShadow: {
    enabled: boolean;
    color: string;
    blur: number;
    offsetX: number;
    offsetY: number;
    alpha: number;
  };
}

export const DEFAULT_LAYER_EFFECTS: LayerEffects = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  blur: 0,
  hue: 0,
  grayscale: false,
  invert: false,
  dropShadow: {
    enabled: false,
    color: '#000000',
    blur: 12,
    offsetX: 0,
    offsetY: 6,
    alpha: 0.45,
  },
};

export type LayerNodeType =
  | 'shape'
  | 'text'
  | 'element'
  | 'image'
  | 'brush'
  | 'group';

export interface LayerBorder {
  enabled: boolean;
  color: string;
  width: number;
  radius: number;
  style: 'solid' | 'dashed' | 'dotted';
}

export const DEFAULT_LAYER_BORDER: LayerBorder = {
  enabled: false,
  color: '#ffffff',
  width: 4,
  radius: 0,
  style: 'solid',
};

export interface LayerGradientFill {
  mode: 'solid' | 'gradient';
  start: string;
  end: string;
  angle: number; // degrees
}

export interface BaseLayerNode {
  id: string;
  name: string;
  type: LayerNodeType;
  /** Position in Normalized Logical World Coordinates */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Rotation in degrees */
  rotation: number;
  flipX?: boolean;
  flipY?: boolean;
  /** Lock proportional aspect ratio during resizing (defaults to true) */
  lockAspectRatio?: boolean;
  opacity: number; // 0 to 1
  visible: boolean;
  locked: boolean;
  zIndex: number;
  blendMode: BlendModeType;
  effects: LayerEffects;
  /** Optional border / outline around the element bounding box */
  border?: LayerBorder;
  /** Optional solid/gradient fill override (shapes, Iconify icons, text) */
  gradientFill?: LayerGradientFill;
}

export interface ShapeLayerNode extends BaseLayerNode {
  type: 'shape';
  shapeKind: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  cornerRadius: number;
}

export interface TextLayerNode extends BaseLayerNode {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: '400' | '500' | '600' | '700';
  fontStyle: 'normal' | 'italic';
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  lineHeight: number;
}

export interface ElementLayerNode extends BaseLayerNode {
  type: 'element';
  /** SVG markup string for crisp vector re-rasterization at any export DPI */
  svgMarkup: string;
  tintColor?: string;
}

export interface ImageLayerNode extends BaseLayerNode {
  type: 'image';
  /** Reference to immutable raw Blob in IndexedDB (Dexie.js) */
  assetId: string;
  originalWidth: number;
  originalHeight: number;
  mimeType: string;
  isAnimatedGif?: boolean;
  /** Optional rounded mask radius (px in logical world coords) */
  cornerRadius?: number;
}

export interface BrushStroke {
  id: string;
  points: number[]; // flat [x0, y0, x1, y1, ...] local to brush layer origin
  color: string;
  size: number;
  opacity: number;
  isEraser?: boolean;
}

export interface BrushLayerNode extends BaseLayerNode {
  type: 'brush';
  strokes: BrushStroke[];
  /** Optional flattened assetId when merged or baked */
  assetId?: string;
}

/**
 * Group nodes strictly support ONLY x, y, width, height, and rotation transforms.
 * Applying effects/filters to a group MUST show the contract toast and refuse.
 */
export interface GroupLayerNode extends BaseLayerNode {
  type: 'group';
  childIds: string[];
}

export type SceneNode =
  | ShapeLayerNode
  | TextLayerNode
  | ElementLayerNode
  | ImageLayerNode
  | BrushLayerNode
  | GroupLayerNode;

export interface ArtboardBackground {
  mode: 'transparent' | 'solid' | 'gradient';
  color: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number; // degrees
}

export interface ArtboardConfig {
  /** User-facing physical dimensions */
  widthValue: number;
  heightValue: number;
  unit: PhysicalUnit;
  dpi: number;
  /** Exact target print pixels: inches * dpi */
  targetWidthPx: number;
  targetHeightPx: number;
  /** Normalized Logical World Coordinates (longest edge <= 4096px) */
  worldWidth: number;
  worldHeight: number;
  /** Ratio targetPx / worldPx (>= 1) */
  exportScale: number;
  background: ArtboardBackground;
}

export interface SceneDocument {
  projectId: string;
  title: string;
  artboard: ArtboardConfig;
  nodes: SceneNode[];
  updatedAt: number;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  /** Position in Logical World Coordinates */
  position: number;
  kind: 'artboard' | 'sibling';
  label?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'info' | 'warning' | 'success' | 'error';
  createdAt: number;
}

export type ToolId =
  | 'shape'
  | 'elmt'
  | 'bg'
  | 'layer'
  | 'modify'
  | 'text'
  | 'draw'
  | 'ai-tools';

export interface ActiveAITransaction {
  tool: 'remove-bg' | 'upscale';
  layerId: string;
  sourceAssetId: string;
}

export const GROUP_EFFECT_TOAST_MESSAGE =
  'Grouping can only be used for moving and resizing. To apply effects across multiple layers, use Merge.';

export const MAX_VIEWPORT_EDGE_PX = 4096;
export const MAX_UNDO_HISTORY = 40;
export const AUTOSAVE_DEBOUNCE_MS = 1500;

