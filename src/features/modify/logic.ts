import { useSceneStore } from '../../core/sceneStore';
import {
  DEFAULT_LAYER_BORDER,
  GROUP_EFFECT_TOAST_MESSAGE,
  LayerBorder,
  LayerGradientFill,
} from '../../core/types';

export const QUICK_GRADIENTS: Array<{
  name: string;
  start: string;
  end: string;
  angle: number;
}> = [
  { name: 'Electric', start: '#3b82f6', end: '#22d3ee', angle: 135 },
  { name: 'Sunset', start: '#f97316', end: '#ec4899', angle: 120 },
  { name: 'Neon', start: '#a855f7', end: '#06b6d4', angle: 135 },
  { name: 'Gold', start: '#f59e0b', end: '#fde047', angle: 135 },
  { name: 'Mint', start: '#10b981', end: '#38bdf8', angle: 135 },
  { name: 'Berry', start: '#e11d48', end: '#7c3aed', angle: 135 },
];

export const QUICK_COLORS = [
  '#ffffff',
  '#0f172a',
  '#3b82f6',
  '#22d3ee',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#a855f7',
];

export function updateLayerBorder(
  id: string,
  patch: Partial<LayerBorder>
): boolean {
  const store = useSceneStore.getState();
  const node = store.nodes.find((n) => n.id === id);
  if (!node) return false;
  if (node.type === 'group') {
    store.pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
    return false;
  }
  const current = node.border ?? DEFAULT_LAYER_BORDER;
  store.updateNodeProps(id, {
    border: { ...current, ...patch },
  });
  return true;
}

export function updateLayerGradientFill(
  id: string,
  patch: Partial<LayerGradientFill>
): boolean {
  const store = useSceneStore.getState();
  const node = store.nodes.find((n) => n.id === id);
  if (!node) return false;
  if (node.type === 'group') {
    store.pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
    return false;
  }
  const current: LayerGradientFill = node.gradientFill ?? {
    mode: 'solid',
    start: '#3b82f6',
    end: '#22d3ee',
    angle: 135,
  };
  store.updateNodeProps(id, {
    gradientFill: { ...current, ...patch },
  });
  return true;
}

export function alignLayerToArtboard(
  id: string,
  axis: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'
) {
  const { artboard, nodes, updateNodeTransform } = useSceneStore.getState();
  const node = nodes.find((n) => n.id === id);
  if (!node || node.locked) return;

  switch (axis) {
    case 'left':
      updateNodeTransform(id, { x: 0 });
      break;
    case 'centerX':
      updateNodeTransform(id, { x: (artboard.worldWidth - node.width) / 2 });
      break;
    case 'right':
      updateNodeTransform(id, { x: artboard.worldWidth - node.width });
      break;
    case 'top':
      updateNodeTransform(id, { y: 0 });
      break;
    case 'centerY':
      updateNodeTransform(id, { y: (artboard.worldHeight - node.height) / 2 });
      break;
    case 'bottom':
      updateNodeTransform(id, { y: artboard.worldHeight - node.height });
      break;
  }
}

