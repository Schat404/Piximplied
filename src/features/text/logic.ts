import { DEFAULT_LAYER_EFFECTS, TextLayerNode } from '../../core/types';
import { useSceneStore } from '../../core/sceneStore';

export type TextPresetKind = 'heading' | 'subheading' | 'body' | 'badge';

export const FONT_FAMILIES = [
  'Inter',
  'Playfair Display',
  'JetBrains Mono',
  'Georgia',
  'Arial',
];

export function addTextPresetToScene(preset: TextPresetKind): string {
  const { artboard, addNode } = useSceneStore.getState();
  const baseScale = Math.min(artboard.worldWidth, artboard.worldHeight) / 1080;

  const configs: Record<
    TextPresetKind,
    { text: string; size: number; weight: TextLayerNode['fontWeight']; font: string; color: string }
  > = {
    heading: {
      text: 'Add a Heading',
      size: Math.max(24, Math.round(72 * baseScale)),
      weight: '700',
      font: 'Inter',
      color: artboard.background.mode === 'solid' && artboard.background.color.toLowerCase() === '#ffffff' ? '#0f172a' : '#f8fafc',
    },
    subheading: {
      text: 'Add a subheading',
      size: Math.max(18, Math.round(42 * baseScale)),
      weight: '600',
      font: 'Playfair Display',
      color: artboard.background.mode === 'solid' && artboard.background.color.toLowerCase() === '#ffffff' ? '#334155' : '#e2e8f0',
    },
    body: {
      text: 'Tap to edit clean vector typography that scales infinitely at any print DPI.',
      size: Math.max(14, Math.round(28 * baseScale)),
      weight: '400',
      font: 'Inter',
      color: artboard.background.mode === 'solid' && artboard.background.color.toLowerCase() === '#ffffff' ? '#475569' : '#cbd5e1',
    },
    badge: {
      text: 'NEW RELEASE',
      size: Math.max(14, Math.round(24 * baseScale)),
      weight: '700',
      font: 'JetBrains Mono',
      color: '#38bdf8',
    },
  };

  const c = configs[preset];
  const width = Math.round(artboard.worldWidth * 0.65);
  const height = Math.max(48, Math.round(c.size * (preset === 'body' ? 3.2 : 1.5)));

  const node: Omit<TextLayerNode, 'zIndex'> = {
    id: '',
    name: preset.charAt(0).toUpperCase() + preset.slice(1),
    type: 'text',
    x: Math.round(artboard.worldWidth / 2 - width / 2),
    y: Math.round(artboard.worldHeight / 2 - height / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'normal',
    effects: DEFAULT_LAYER_EFFECTS,
    text: c.text,
    fontFamily: c.font,
    fontSize: c.size,
    fontWeight: c.weight,
    fontStyle: 'normal',
    color: c.color,
    align: 'center',
    letterSpacing: preset === 'badge' ? 3 : 0,
    lineHeight: 1.25,
  };

  return addNode(node);
}

