import { describe, it, expect, beforeEach } from 'vitest';
import { triggerAITool } from './logic';
import { useSceneStore } from '../../core/sceneStore';
import { DEFAULT_LAYER_EFFECTS } from '../../core/types';

describe('AI Tools Feature (Transactional Lifecycle)', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
  });

  it('refuses non-image layers and opens isolated transaction for image layers', () => {
    const store = useSceneStore.getState();
    const shapeId = store.addNode({
      id: '',
      name: 'Rect',
      type: 'shape',
      shapeKind: 'rect',
      fill: '#3b82f6',
      stroke: 'transparent',
      strokeWidth: 0,
      cornerRadius: 0,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });
    store.selectNodes([shapeId]);
    expect(triggerAITool('remove-bg')).toBe(false);
    expect(useSceneStore.getState().activeAI).toBeNull();

    const imgId = store.addNode({
      id: '',
      name: 'Photo',
      type: 'image',
      assetId: 'asset_src',
      originalWidth: 640,
      originalHeight: 480,
      mimeType: 'image/png',
      x: 10,
      y: 20,
      width: 320,
      height: 240,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'normal',
      effects: DEFAULT_LAYER_EFFECTS,
    });
    store.selectNodes([imgId]);
    expect(triggerAITool('upscale')).toBe(true);
    expect(useSceneStore.getState().activeAI).toEqual({
      tool: 'upscale',
      layerId: imgId,
      sourceAssetId: 'asset_src',
    });

    // Cancel discards transaction without mutating layer
    useSceneStore.getState().closeAITransaction();
    expect(useSceneStore.getState().activeAI).toBeNull();
    const node = useSceneStore.getState().nodes.find((n) => n.id === imgId);
    if (node?.type === 'image') {
      expect(node.assetId).toBe('asset_src');
    }
  });
});

