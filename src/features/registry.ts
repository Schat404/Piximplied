import React from 'react';
import {
  Layers,
  Paintbrush,
  Palette,
  Sliders,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import { ToolId } from '../core/types';
import { ElementsPanel } from './elmt/Panel';
import { BackgroundPanel } from './bg/Panel';
import { LayerPanel } from './layer/Panel';
import { TextPanel } from './text/Panel';
import { DrawPanel } from './draw/Panel';
import { ModifyPanel } from './modify/Panel';
import { AIToolsPanel } from './ai-tools/Panel';

export interface FeatureToolDefinition {
  id: ToolId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  Panel: React.FC;
}

/**
 * Single Feature Isolation Registry.
 * Adding a new tool ONLY requires creating its folder in `src/features/<name>/`
 * and registering it here — never rewriting core canvas or store logic.
 */
export const FEATURE_REGISTRY: FeatureToolDefinition[] = [
  {
    id: 'elmt',
    label: 'Elements',
    description: 'Shapes, Iconify icons, photos & badges',
    icon: Sparkles,
    Panel: ElementsPanel,
  },
  {
    id: 'text',
    label: 'Text',
    description: 'Crisp vector typography',
    icon: Type,
    Panel: TextPanel,
  },
  {
    id: 'draw',
    label: 'Draw',
    description: 'Transparent brush & eraser layers',
    icon: Paintbrush,
    Panel: DrawPanel,
  },
  {
    id: 'modify',
    label: 'Modify',
    description: 'Color, gradient, border, shadow & FX',
    icon: Sliders,
    Panel: ModifyPanel,
  },
  {
    id: 'bg',
    label: 'Canvas BG',
    description: 'Artboard surface & print dimensions',
    icon: Palette,
    Panel: BackgroundPanel,
  },
  {
    id: 'layer',
    label: 'Layers',
    description: 'Stack order, group, merge & PS Touch FX',
    icon: Layers,
    Panel: LayerPanel,
  },
  {
    id: 'ai-tools',
    label: 'AI Tools',
    description: 'Worker-isolated BG Remover & Upscaler',
    icon: Wand2,
    Panel: AIToolsPanel,
  },
];

export function getFeatureById(id: ToolId): FeatureToolDefinition {
  return FEATURE_REGISTRY.find((f) => f.id === id) ?? FEATURE_REGISTRY[0];
}

