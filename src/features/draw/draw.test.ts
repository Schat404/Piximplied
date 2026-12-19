import { describe, it, expect } from 'vitest';
import { configureBrush } from './logic';
import { useSceneStore } from '../../core/sceneStore';

describe('Draw Feature', () => {
  it('updates brush settings in scene store cleanly', () => {
    configureBrush({ color: '#ec4899', size: 22, opacity: 0.75, eraser: true });
    const s = useSceneStore.getState();
    expect(s.brushColor).toBe('#ec4899');
    expect(s.brushSize).toBe(22);
    expect(s.brushOpacity).toBe(0.75);
    expect(s.brushEraser).toBe(true);
  });
});

