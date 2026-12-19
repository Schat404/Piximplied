import { describe, it, expect, beforeEach } from 'vitest';
import { addTextPresetToScene } from './logic';
import { useSceneStore } from '../../core/sceneStore';

describe('Text Feature', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
  });

  it('adds vector typography preset scaled to artboard dimensions', () => {
    const id = addTextPresetToScene('heading');
    const node = useSceneStore.getState().nodes.find((n) => n.id === id);
    expect(node?.type).toBe('text');
    if (node?.type === 'text') {
      expect(node.fontWeight).toBe('700');
      expect(node.fontSize).toBe(72);
    }
  });
});

