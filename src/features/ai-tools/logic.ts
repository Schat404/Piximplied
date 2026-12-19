import { useSceneStore } from '../../core/sceneStore';
import { getAssetBlob, saveAssetBlob } from '../../core/db';

export interface AITransactionCommit {
  layerId: string;
  resultBlob: Blob;
  width: number;
  height: number;
  tool: 'remove-bg' | 'upscale';
}

export function triggerAITool(tool: 'remove-bg' | 'upscale'): boolean {
  const { selectedIds, nodes, openAITransaction, pushToast } =
    useSceneStore.getState();

  if (selectedIds.length !== 1) {
    pushToast('Select a single image layer to run AI tools.', 'warning');
    return false;
  }

  const node = nodes.find((n) => n.id === selectedIds[0]);
  if (!node || node.type !== 'image') {
    pushToast(
      'AI Remove BG & Upscale work on image layers. Use Merge on vectors/groups first.',
      'warning'
    );
    return false;
  }

  openAITransaction({
    tool,
    layerId: node.id,
    sourceAssetId: node.assetId,
  });
  return true;
}

/**
 * Atomic "Apply" step of the transactional AI lifecycle:
 * 1. Saves new transparent/upscaled Blob to IndexedDB.
 * 2. Updates ONLY the selected layer's `assetId` (preserving exact x, y, width, height,
 *    rotation, effects, and zIndex on the artboard) in ONE undo step.
 */
export async function commitAITransaction(params: AITransactionCommit): Promise<string> {
  const newAssetId = await saveAssetBlob({
    blob: params.resultBlob,
    width: params.width,
    height: params.height,
    mimeType: 'image/png',
    fileName: `${params.tool}_${Date.now()}.png`,
  });

  useSceneStore.getState().applyAITransactionResult({
    layerId: params.layerId,
    newAssetId,
    mimeType: 'image/png',
    originalWidth: params.width,
    originalHeight: params.height,
  });

  useSceneStore
    .getState()
    .pushToast(
      params.tool === 'remove-bg'
        ? 'Background removed — layer transform & effects preserved.'
        : `Upscaled to ${params.width}×${params.height}px — layer transform preserved.`,
      'success'
    );

  return newAssetId;
}

export async function loadSourceAssetBlob(assetId: string): Promise<Blob | undefined> {
  return getAssetBlob(assetId);
}

