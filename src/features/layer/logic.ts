import { useSceneStore } from '../../core/sceneStore';
import { rasterizeLayersToIndexedDB } from '../../core/exportPipeline';

/**
 * Merges selected layers into a single tight-bounded transparent PNG Blob stored
 * in IndexedDB and replaces them with one standard Image layer node supporting all effects.
 */
export async function performMergeLayers(ids: string[]): Promise<string | null> {
  if (ids.length < 1) return null;

  const state = useSceneStore.getState();
  const idSet = new Set(ids);
  for (const n of state.nodes) {
    if (n.type === 'group' && idSet.has(n.id)) {
      for (const cid of n.childIds) idSet.add(cid);
    }
  }
  const targetNodes = state.nodes.filter((n) => idSet.has(n.id) && n.type !== 'group');
  if (targetNodes.length === 0) return null;

  const raster = await rasterizeLayersToIndexedDB(targetNodes);
  const mergedId = useSceneStore.getState().mergeLayers(ids, raster);
  if (mergedId) {
    useSceneStore
      .getState()
      .pushToast(
        `Merged ${targetNodes.length} layers into a single transparent raster layer.`,
        'success'
      );
  }
  return mergedId;
}

export function performGroupLayers(ids: string[]): string | null {
  const id = useSceneStore.getState().groupLayers(ids);
  if (id) {
    useSceneStore
      .getState()
      .pushToast('Layers grouped for moving & resizing.', 'info');
  }
  return id;
}

