import Dexie, { type Table } from 'dexie';
import { SceneDocument } from './types';

export interface StoredAsset {
  assetId: string;
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  fileName: string;
  createdAt: number;
}

export interface StoredProject {
  projectId: string;
  title: string;
  document: SceneDocument;
  updatedAt: number;
}

class LayerForgeDB extends Dexie {
  assets!: Table<StoredAsset, string>;
  projects!: Table<StoredProject, string>;

  constructor() {
    super('layerforge-studio-db');
    this.version(1).stores({
      assets: 'assetId, mimeType, createdAt',
      projects: 'projectId, updatedAt',
    });
  }
}

export const db = new LayerForgeDB();

/**
 * Store a raw full-resolution Blob once in IndexedDB.
 * Scene JSON ONLY ever references the returned assetId.
 */
export async function saveAssetBlob(params: {
  blob: Blob;
  width: number;
  height: number;
  mimeType?: string;
  fileName?: string;
  assetId?: string;
}): Promise<string> {
  const assetId = params.assetId ?? `asset_${crypto.randomUUID()}`;
  const entry: StoredAsset = {
    assetId,
    blob: params.blob,
    mimeType: params.mimeType ?? (params.blob.type || 'image/png'),
    width: params.width,
    height: params.height,
    fileName: params.fileName ?? `${assetId}.png`,
    createdAt: Date.now(),
  };

  try {
    await db.assets.put(entry);
  } catch (err) {
    // Graceful fallback in environments without IndexedDB (e.g. restricted tests)
    console.warn('IndexedDB unavailable, falling back to in-memory asset cache:', err);
    memoryFallbackAssets.set(assetId, entry);
  }
  return assetId;
}

const memoryFallbackAssets = new Map<string, StoredAsset>();
const objectUrlCache = new Map<string, string>();

export async function getAssetRecord(assetId: string): Promise<StoredAsset | undefined> {
  try {
    const rec = await db.assets.get(assetId);
    if (rec) return rec;
  } catch {
    // fall through
  }
  return memoryFallbackAssets.get(assetId);
}

export async function getAssetBlob(assetId: string): Promise<Blob | undefined> {
  const rec = await getAssetRecord(assetId);
  return rec?.blob;
}

export async function getAssetObjectURL(assetId: string): Promise<string | undefined> {
  const cached = objectUrlCache.get(assetId);
  if (cached) return cached;
  const blob = await getAssetBlob(assetId);
  if (!blob) return undefined;
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(assetId, url);
  return url;
}

export async function deleteAssetBlob(assetId: string): Promise<void> {
  const cached = objectUrlCache.get(assetId);
  if (cached) {
    URL.revokeObjectURL(cached);
    objectUrlCache.delete(assetId);
  }
  memoryFallbackAssets.delete(assetId);
  try {
    await db.assets.delete(assetId);
  } catch {
    // ignore
  }
}

export async function saveSceneProject(doc: SceneDocument): Promise<void> {
  try {
    await db.projects.put({
      projectId: doc.projectId,
      title: doc.title,
      document: doc,
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.warn('IndexedDB project autosave failed:', err);
  }
}

export async function loadLatestProject(): Promise<StoredProject | undefined> {
  try {
    const list = await db.projects.orderBy('updatedAt').reverse().limit(1).toArray();
    return list[0];
  } catch {
    return undefined;
  }
}

export async function listProjects(): Promise<StoredProject[]> {
  try {
    return await db.projects.orderBy('updatedAt').reverse().limit(10).toArray();
  } catch {
    return [];
  }
}

