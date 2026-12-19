import { describe, it, expect, beforeEach } from 'vitest';
import { addSvgElementToScene, SVG_ELEMENTS_CATALOG } from './logic';
import { buildIconifySearchUrl, getIconifySvgUrl } from './iconify';
import { useSceneStore } from '../../core/sceneStore';

describe('Elements & Iconify Feature', () => {
  beforeEach(() => {
    useSceneStore.getState().createNewDocument({
      widthValue: 1080,
      heightValue: 1080,
      unit: 'px',
      dpi: 300,
    });
  });

  it('adds crisp inline SVG element nodes to scene store', () => {
    const id = addSvgElementToScene(SVG_ELEMENTS_CATALOG[0], '#f59e0b');
    const node = useSceneStore.getState().nodes.find((n) => n.id === id);
    expect(node?.type).toBe('element');
    if (node?.type === 'element') {
      expect(node.tintColor).toBe('#f59e0b');
      expect(node.svgMarkup).toContain('<svg');
    }
  });

  it('builds valid Iconify API search and tinted SVG URLs', () => {
    const searchUrl = buildIconifySearchUrl('rocket', 'lucide', 24);
    expect(searchUrl).toBe(
      'https://api.iconify.design/search?query=rocket&limit=24&prefix=lucide'
    );
    const svgUrl = getIconifySvgUrl('lucide:rocket', '#38bdf8');
    expect(svgUrl).toBe(
      'https://api.iconify.design/lucide/rocket.svg?color=%2338bdf8'
    );
  });
});
