import { useSceneStore } from '../../core/sceneStore';

export const BRUSH_COLORS = [
  '#3b82f6',
  '#22d3ee',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#a855f7',
  '#ffffff',
  '#0f172a',
];

export function configureBrush(patch: {
  color?: string;
  size?: number;
  opacity?: number;
  eraser?: boolean;
}) {
  useSceneStore.getState().setBrushSettings(patch);
}

