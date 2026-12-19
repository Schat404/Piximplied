import { describe, it, expect, beforeEach } from 'vitest';
import {
  alignLayerToArtboard,
  updateLayerBorder,
  updateLayerGradientFill,
} from './logic';
import { useSceneStore } from '../../core/sceneStore';
import {
  DEFAULT_LAYER_EFFECTS,
  GROUP_EFFECT_TOAST_MESSAGE,
} from '../../core/types';

describe('Modify Feature (Figma/Canva Inspector)', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1000,
      heightValue: 800,
      unit: 'px',
      dpi: 300,
    });
  });

  it('toggles border, gradient fill, and aligns standard layers cleanly', () => {
    const id = useSceneStore.getState().addNode({
      id: '',
      name: 'Icon',
      type: 'element',
      svgMarkup: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>',
      tintColor: '#38bdf8',
      x: 10,
      y: 20,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });

    expect(
      updateLayerBorder(id, { enabled: true, color: '#f59e0b', width: 6, style: 'dashed' })
    ).toBe(true);
    expect(
      updateLayerGradientFill(id, { mode: 'gradient', start: '#f97316', end: '#ec4899' })
    ).toBe(true);
    alignLayerToArtboard(id, 'centerX');

    const node = useSceneStore.getState().nodes[0];
    expect(node.lockAspectRatio).toBe(true);
    expect(node.border?.enabled).toBe(true);
    expect(node.border?.style).toBe('dashed');
    expect(node.gradientFill?.mode).toBe('gradient');
    expect(node.x).toBe(450); // (1000 - 100) / 2

    useSceneStore.getState().updateNodeProps(id, { lockAspectRatio: false });
    expect(useSceneStore.getState().nodes[0].lockAspectRatio).toBe(false);
  });

  it('blocks border and gradient toggles on groups with the contract toast', () => {
    const store = useSceneStore.getState();
    const a = store.addNode({
      id: '',
      name: 'A',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#111',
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
    const b = store.addNode({
      id: '',
      name: 'B',
      type: 'shape',
      shapeKind: 'circle',
      fill: '#222',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 60,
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

    const gid = store.groupLayers([a, b])!;
    expect(updateLayerBorder(gid, { enabled: true })).toBe(false);
    expect(useSceneStore.getState().toasts.at(-1)?.message).toBe(
      GROUP_EFFECT_TOAST_MESSAGE
    );
    expect(updateLayerGradientFill(gid, { mode: 'gradient' })).toBe(false);
  });
});

