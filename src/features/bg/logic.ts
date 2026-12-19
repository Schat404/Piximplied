import { ArtboardBackground } from '../../core/types';
import { useSceneStore } from '../../core/sceneStore';

export const GRADIENT_PRESETS: Array<{
  name: string;
  start: string;
  end: string;
  angle: number;
}> = [
  { name: 'Midnight', start: '#0f172a', end: '#1e3a8a', angle: 135 },
  { name: 'Sunset', start: '#f97316', end: '#ec4899', angle: 120 },
  { name: 'Aurora', start: '#06b6d4', end: '#8b5cf6', angle: 135 },
  { name: 'Emerald', start: '#064e3b', end: '#10b981', angle: 145 },
  { name: 'Obsidian', start: '#18181b', end: '#3f3f46', angle: 180 },
  { name: 'Soft Cloud', start: '#f8fafc', end: '#cbd5e1', angle: 135 },
];

export const SOLID_PRESETS = [
  '#ffffff',
  '#f8fafc',
  '#fef3c7',
  '#dbeafe',
  '#0f172a',
  '#111827',
  '#18181b',
  '#1e1b4b',
];

export function setArtboardBackground(bg: Partial<ArtboardBackground>) {
  useSceneStore.getState().updateArtboardBackground(bg);
}

