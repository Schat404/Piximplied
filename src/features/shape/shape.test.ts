import { describe, it, expect, beforeEach } from 'vitest';
import { addShapeToScene, createShapeNode } from './logic';
import { useSceneStore } from '../../core/sceneStore';

describe('Shape Feature', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
  });

  it('creates transparent vector shape nodes sized to artboard', () => {
    const node = createShapeNode('star', 1000, 1000);
    expect(node.type).toBe('shape');
    expect(node.shapeKind).toBe('star');
    expect(node.width).toBe(240);
    expect(node.height).toBe(240);
  });

  it('adds shape directly to Zustand store and selects it', () => {
    const id = addShapeToScene('roundedRect');
    const state = useSceneStore.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.nodes[0].id).toBe(id);
    expect(state.selectedIds).toEqual([id]);
  });
});

