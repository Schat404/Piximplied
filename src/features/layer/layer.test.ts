import { describe, it, expect, beforeEach } from 'vitest';
import { performGroupLayers } from './logic';
import { useSceneStore } from '../../core/sceneStore';
import { DEFAULT_LAYER_EFFECTS, GROUP_EFFECT_TOAST_MESSAGE } from '../../core/types';

describe('Layer Feature (Group / Merge / FX Guard)', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
  });

  it('groups layers and enforces toast guardrail when applying FX', () => {
    const store = useSceneStore.getState();
    const id1 = store.addNode({
      id: '',
      name: 'One',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#111',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 10,
      y: 10,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });
    const id2 = store.addNode({
      id: '',
      name: 'Two',
      type: 'shape',
      shapeKind: 'circle',
      fill: '#222',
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

    const gid = performGroupLayers([id1, id2]);
    expect(gid).toBeTruthy();

    const ok = useSceneStore.getState().applyLayerEffects(gid!, { grayscale: true });
    expect(ok).toBe(false);
    expect(useSceneStore.getState().toasts.at(-1)?.message).toBe(
      GROUP_EFFECT_TOAST_MESSAGE
    );
  });
});

