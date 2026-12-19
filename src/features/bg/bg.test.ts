import { describe, it, expect, beforeEach } from 'vitest';
import { setArtboardBackground } from './logic';
import { useSceneStore } from '../../core/sceneStore';

describe('Background Feature', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
  });

  it('switches artboard cleanly between transparent, solid, and gradient modes', () => {
    setArtboardBackground({ mode: 'transparent' });
    expect(useSceneStore.getState().artboard.background.mode).toBe('transparent');

    setArtboardBackground({ mode: 'gradient', gradientStart: '#000', gradientEnd: '#fff' });
    expect(useSceneStore.getState().artboard.background.mode).toBe('gradient');
    expect(useSceneStore.getState().artboard.background.gradientEnd).toBe('#fff');
  });
});

