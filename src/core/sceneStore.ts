import { create } from 'zustand';
import { temporal } from 'zundo';
import {
  ActiveAITransaction,
  ArtboardBackground,
  ArtboardConfig,
  BlendModeType,
  DEFAULT_LAYER_EFFECTS,
  GROUP_EFFECT_TOAST_MESSAGE,
  GroupLayerNode,
  ImageLayerNode,
  LayerEffects,
  MAX_UNDO_HISTORY,
  PhysicalUnit,
  SceneDocument,
  SceneNode,
  SnapGuide,
  ToastMessage,
  ToolId,
} from './types';
import { computeArtboardConfig } from './units';

export interface TrackedSceneState {
  projectId: string;
  title: string;
  artboard: ArtboardConfig;
  nodes: SceneNode[];
}

export interface MergeRasterizerResult {
  assetId: string;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
}

export type SceneNodeInput = SceneNode extends infer U
  ? U extends SceneNode
    ? Omit<U, 'zIndex'> & { zIndex?: number }
    : never
  : never;

export interface SceneStore extends TrackedSceneState {
  // UI / Transient State (excluded from Undo/Redo snapshots via partialize)
  selectedIds: string[];
  activeTool: ToolId;
  zoom: number;
  panX: number;
  panY: number;
  snappingEnabled: boolean;
  activeGuides: SnapGuide[];
  toasts: ToastMessage[];
  activeAI: ActiveAITransaction | null;
  showNewCanvasModal: boolean;
  showExportModal: boolean;
  saveStatus: 'saved' | 'saving' | 'dirty';
  lastSavedAt: number | null;
  /** Brush tool active state */
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  brushEraser: boolean;

  // Document & Artboard Mutations
  createNewDocument: (params: {
    title?: string;
    widthValue: number;
    heightValue: number;
    unit: PhysicalUnit;
    dpi?: number;
    background?: ArtboardBackground;
    initialNodes?: SceneNode[];
  }) => void;
  loadDocument: (doc: SceneDocument) => void;
  setTitle: (title: string) => void;
  updateArtboardBackground: (bg: Partial<ArtboardBackground>) => void;
  resizeArtboard: (params: {
    widthValue: number;
    heightValue: number;
    unit: PhysicalUnit;
    dpi?: number;
  }) => void;

  // Node CRUD
  addNode: (node: SceneNodeInput) => string;
  updateNodeTransform: (
    id: string,
    patch: Partial<
      Pick<SceneNode, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'flipX' | 'flipY'>
    >
  ) => void;
  /** Batch transform update (used during drag-end or resize-end for 1 atomic undo step) */
  batchUpdateTransforms: (
    updates: Array<{
      id: string;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      rotation?: number;
    }>
  ) => void;
  updateNodeProps: <T extends SceneNode>(id: string, patch: Partial<T>) => void;
  removeNodes: (ids: string[]) => void;
  duplicateNodes: (ids: string[]) => string[];
  reorderNode: (id: string, direction: 'front' | 'back' | 'forward' | 'backward') => void;
  setNodeOrder: (orderedIds: string[]) => void;

  // PS Touch Effects (strictly blocked on Group nodes with contract toast)
  applyLayerEffects: (id: string, patch: Partial<LayerEffects>) => boolean;
  resetLayerEffects: (id: string) => boolean;
  setLayerBlendMode: (id: string, blendMode: BlendModeType) => boolean;
  setLayerOpacity: (id: string, opacity: number) => boolean;

  // Group & Merge Rules
  groupLayers: (ids: string[], name?: string) => string | null;
  ungroupLayer: (groupId: string) => string[];
  mergeLayers: (
    ids: string[],
    rasterized?: MergeRasterizerResult
  ) => string | null;

  // Transactional AI Layer Modifier Apply
  openAITransaction: (tx: ActiveAITransaction) => void;
  closeAITransaction: () => void;
  applyAITransactionResult: (params: {
    layerId: string;
    newAssetId: string;
    mimeType?: string;
    originalWidth?: number;
    originalHeight?: number;
  }) => boolean;

  // Selection & Viewport Actions
  selectNodes: (ids: string[]) => void;
  toggleSelectNode: (id: string) => void;
  clearSelection: () => void;
  setActiveTool: (tool: ToolId) => void;
  setZoom: (zoom: number) => void;
  setPan: (panX: number, panY: number) => void;
  resetView: () => void;
  setSnappingEnabled: (enabled: boolean) => void;
  setActiveGuides: (guides: SnapGuide[]) => void;
  setShowNewCanvasModal: (open: boolean) => void;
  setShowExportModal: (open: boolean) => void;
  setSaveStatus: (status: 'saved' | 'saving' | 'dirty', timestamp?: number) => void;
  setBrushSettings: (patch: {
    color?: string;
    size?: number;
    opacity?: number;
    eraser?: boolean;
  }) => void;

  // Toast Actions
  pushToast: (message: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;

  // Snapshot Export
  getSceneDocument: () => SceneDocument;
}

function makeDefaultArtboard(): ArtboardConfig {
  return computeArtboardConfig({
    widthValue: 1080,
    heightValue: 1080,
    unit: 'px',
    dpi: 300,
    background: {
      mode: 'solid',
      color: '#ffffff',
      gradientStart: '#1e293b',
      gradientEnd: '#0f172a',
      gradientAngle: 135,
    },
  });
}

function normalizeZIndices(nodes: SceneNode[]): SceneNode[] {
  return nodes.map((n, idx) => ({ ...n, zIndex: idx }));
}

function getBoundingBox(nodes: SceneNode[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  if (!Number.isFinite(minX)) {
    return { x: 0, y: 0, width: 100, height: 100 };
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function cloneEffects(effects?: Partial<LayerEffects>): LayerEffects {
  return {
    ...DEFAULT_LAYER_EFFECTS,
    ...effects,
    dropShadow: {
      ...DEFAULT_LAYER_EFFECTS.dropShadow,
      ...(effects?.dropShadow ?? {}),
    },
  };
}

function isGroupNode(node: SceneNode | undefined): node is GroupLayerNode {
  return node?.type === 'group';
}

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export const useSceneStore = create<SceneStore>()(
  temporal(
    (set, get) => ({
      projectId: createId('proj'),
      title: 'Untitled Design',
      artboard: makeDefaultArtboard(),
      nodes: [],

      // Transient UI state
      selectedIds: [],
      activeTool: 'elmt',
      zoom: 1,
      panX: 0,
      panY: 0,
      snappingEnabled: true,
      activeGuides: [],
      toasts: [],
      activeAI: null,
      showNewCanvasModal: true,
      showExportModal: false,
      saveStatus: 'saved',
      lastSavedAt: null,
      brushColor: '#3b82f6',
      brushSize: 10,
      brushOpacity: 1,
      brushEraser: false,

      createNewDocument: ({
        title,
        widthValue,
        heightValue,
        unit,
        dpi,
        background,
        initialNodes,
      }) => {
        const artboard = computeArtboardConfig({
          widthValue,
          heightValue,
          unit,
          dpi,
          background,
        });
        set({
          projectId: createId('proj'),
          title: title?.trim() || 'Untitled Design',
          artboard,
          nodes: normalizeZIndices(initialNodes ?? []),
          selectedIds: [],
          activeGuides: [],
          activeAI: null,
          showNewCanvasModal: false,
          panX: 0,
          panY: 0,
          saveStatus: 'dirty',
        });
        // Clear undo stack for the fresh document
        useSceneStore.temporal.getState().clear();
      },

      loadDocument: (doc) => {
        set({
          projectId: doc.projectId,
          title: doc.title,
          artboard: doc.artboard,
          nodes: normalizeZIndices(doc.nodes),
          selectedIds: [],
          activeGuides: [],
          activeAI: null,
          showNewCanvasModal: false,
          saveStatus: 'saved',
          lastSavedAt: doc.updatedAt,
        });
        useSceneStore.temporal.getState().clear();
      },

      setTitle: (title) => set({ title, saveStatus: 'dirty' }),

      updateArtboardBackground: (bg) =>
        set((state) => ({
          artboard: {
            ...state.artboard,
            background: { ...state.artboard.background, ...bg },
          },
          saveStatus: 'dirty',
        })),

      resizeArtboard: ({ widthValue, heightValue, unit, dpi }) =>
        set((state) => ({
          artboard: computeArtboardConfig({
            widthValue,
            heightValue,
            unit,
            dpi: dpi ?? state.artboard.dpi,
            background: state.artboard.background,
          }),
          saveStatus: 'dirty',
        })),

      addNode: (nodeInput) => {
        const id = nodeInput.id || createId(nodeInput.type);
        set((state) => {
          const nextZ = nodeInput.zIndex ?? state.nodes.length;
          const nextNode = {
            ...nodeInput,
            id,
            zIndex: nextZ,
            lockAspectRatio: nodeInput.lockAspectRatio ?? true,
            effects: cloneEffects(nodeInput.effects),
          } as SceneNode;
          const sorted = [...state.nodes, nextNode].sort((a, b) => a.zIndex - b.zIndex);
          return {
            nodes: normalizeZIndices(sorted),
            selectedIds: [id],
            saveStatus: 'dirty',
          };
        });
        return id;
      },

      updateNodeTransform: (id, patch) => {
        set((state) => {
          const target = state.nodes.find((n) => n.id === id);
          if (!target || target.locked) return state;

          // If moving or resizing a Group, propagate transform proportionally to children!
          if (target.type === 'group') {
            const scaleX =
              patch.width !== undefined && target.width > 0
                ? patch.width / target.width
                : 1;
            const scaleY =
              patch.height !== undefined && target.height > 0
                ? patch.height / target.height
                : 1;
            const dRot = (patch.rotation ?? target.rotation) - target.rotation;
            const childSet = new Set(target.childIds);

            return {
              nodes: state.nodes.map((n) => {
                if (n.id === id) {
                  return {
                    ...n,
                    x: patch.x ?? n.x,
                    y: patch.y ?? n.y,
                    width: Math.max(4, patch.width ?? n.width),
                    height: Math.max(4, patch.height ?? n.height),
                    rotation: patch.rotation ?? n.rotation,
                    flipX: patch.flipX ?? n.flipX,
                    flipY: patch.flipY ?? n.flipY,
                  };
                }
                if (childSet.has(n.id)) {
                  const relX = n.x - target.x;
                  const relY = n.y - target.y;
                  return {
                    ...n,
                    x: (patch.x ?? target.x) + relX * scaleX,
                    y: (patch.y ?? target.y) + relY * scaleY,
                    width: Math.max(4, n.width * scaleX),
                    height: Math.max(4, n.height * scaleY),
                    rotation: n.rotation + dRot,
                  };
                }
                return n;
              }),
              saveStatus: 'dirty',
            };
          }

          return {
            nodes: state.nodes.map((n) =>
              n.id === id
                ? {
                    ...n,
                    ...patch,
                    width: Math.max(4, patch.width ?? n.width),
                    height: Math.max(4, patch.height ?? n.height),
                  }
                : n
            ),
            saveStatus: 'dirty',
          };
        });
      },

      batchUpdateTransforms: (updates) => {
        if (updates.length === 0) return;
        const map = new Map(updates.map((u) => [u.id, u]));
        set((state) => ({
          nodes: state.nodes.map((n) => {
            const u = map.get(n.id);
            if (!u || n.locked) return n;
            return {
              ...n,
              x: u.x ?? n.x,
              y: u.y ?? n.y,
              width: Math.max(4, u.width ?? n.width),
              height: Math.max(4, u.height ?? n.height),
              rotation: u.rotation ?? n.rotation,
            };
          }),
          saveStatus: 'dirty',
        }));
      },

      updateNodeProps: (id, patch) => {
        const current = get().nodes.find((n) => n.id === id);
        if (!current) return;

        // Hard guard: never let updateNodeProps smuggle effects/styles onto a Group!
        if (
          current.type === 'group' &&
          ('effects' in patch ||
            'blendMode' in patch ||
            'opacity' in patch ||
            'border' in patch ||
            'gradientFill' in patch)
        ) {
          get().pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
          return;
        }

        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? ({ ...n, ...patch } as SceneNode) : n
          ),
          saveStatus: 'dirty',
        }));
      },

      removeNodes: (ids) => {
        const idSet = new Set(ids);
        set((state) => {
          // Also remove children if deleting a group
          for (const n of state.nodes) {
            if (n.type === 'group' && idSet.has(n.id)) {
              for (const cid of n.childIds) idSet.add(cid);
            }
          }
          const remaining = state.nodes.filter((n) => !idSet.has(n.id));
          return {
            nodes: normalizeZIndices(remaining),
            selectedIds: state.selectedIds.filter((id) => !idSet.has(id)),
            saveStatus: 'dirty',
          };
        });
      },

      duplicateNodes: (ids) => {
        const createdIds: string[] = [];
        set((state) => {
          const idSet = new Set(ids);
          const toClone = state.nodes.filter((n) => idSet.has(n.id));
          const clones: SceneNode[] = [];
          for (const n of toClone) {
            if (n.type === 'group') continue;
            const newId = createId(n.type);
            createdIds.push(newId);
            clones.push({
              ...n,
              id: newId,
              name: `${n.name} Copy`,
              x: n.x + 24,
              y: n.y + 24,
              effects: cloneEffects(n.effects),
            });
          }
          if (clones.length === 0) return state;
          return {
            nodes: normalizeZIndices([...state.nodes, ...clones]),
            selectedIds: createdIds,
            saveStatus: 'dirty',
          };
        });
        return createdIds;
      },

      reorderNode: (id, direction) => {
        set((state) => {
          const idx = state.nodes.findIndex((n) => n.id === id);
          if (idx === -1) return state;
          const next = [...state.nodes];
          const [item] = next.splice(idx, 1);

          if (direction === 'front') next.push(item);
          else if (direction === 'back') next.unshift(item);
          else if (direction === 'forward')
            next.splice(Math.min(next.length, idx + 1), 0, item);
          else next.splice(Math.max(0, idx - 1), 0, item);

          return {
            nodes: normalizeZIndices(next),
            saveStatus: 'dirty',
          };
        });
      },

      setNodeOrder: (orderedIds) => {
        set((state) => {
          const byId = new Map(state.nodes.map((n) => [n.id, n]));
          const reordered: SceneNode[] = [];
          for (const id of orderedIds) {
            const node = byId.get(id);
            if (node) {
              reordered.push(node);
              byId.delete(id);
            }
          }
          for (const leftover of byId.values()) {
            reordered.push(leftover);
          }
          return {
            nodes: normalizeZIndices(reordered),
            saveStatus: 'dirty',
          };
        });
      },

      applyLayerEffects: (id, patch) => {
        const node = get().nodes.find((n) => n.id === id);
        if (!node) return false;

        if (isGroupNode(node)) {
          get().pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
          return false;
        }

        set((state) => ({
          nodes: state.nodes.map((n) => {
            if (n.id !== id) return n;
            return {
              ...n,
              effects: {
                ...n.effects,
                ...patch,
                dropShadow: patch.dropShadow
                  ? { ...n.effects.dropShadow, ...patch.dropShadow }
                  : n.effects.dropShadow,
              },
            };
          }),
          saveStatus: 'dirty',
        }));
        return true;
      },

      resetLayerEffects: (id) => {
        const node = get().nodes.find((n) => n.id === id);
        if (!node) return false;

        if (isGroupNode(node)) {
          get().pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
          return false;
        }

        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? { ...n, effects: cloneEffects() } : n
          ),
          saveStatus: 'dirty',
        }));
        return true;
      },

      setLayerBlendMode: (id, blendMode) => {
        const node = get().nodes.find((n) => n.id === id);
        if (!node) return false;

        if (isGroupNode(node)) {
          get().pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
          return false;
        }

        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? { ...n, blendMode } : n
          ),
          saveStatus: 'dirty',
        }));
        return true;
      },

      setLayerOpacity: (id, opacity) => {
        const node = get().nodes.find((n) => n.id === id);
        if (!node) return false;

        if (isGroupNode(node)) {
          get().pushToast(GROUP_EFFECT_TOAST_MESSAGE, 'warning');
          return false;
        }

        const clamped = Math.max(0, Math.min(1, opacity));
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? { ...n, opacity: clamped } : n
          ),
          saveStatus: 'dirty',
        }));
        return true;
      },

      groupLayers: (ids, name) => {
        const unique = Array.from(new Set(ids));
        if (unique.length < 2) return null;

        const state = get();
        const selected = state.nodes.filter(
          (n) => unique.includes(n.id) && n.type !== 'group'
        );
        if (selected.length < 2) return null;

        const bounds = getBoundingBox(selected);
        const groupId = createId('group');
        const groupNode: GroupLayerNode = {
          id: groupId,
          name: name ?? `Group (${selected.length})`,
          type: 'group',
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: Math.max(...selected.map((s) => s.zIndex)),
          blendMode: 'normal',
          effects: cloneEffects(),
          childIds: selected.map((s) => s.id),
        };

        set((prev) => ({
          nodes: normalizeZIndices([...prev.nodes, groupNode]),
          selectedIds: [groupId],
          saveStatus: 'dirty',
        }));
        return groupId;
      },

      ungroupLayer: (groupId) => {
        const node = get().nodes.find((n) => n.id === groupId);
        if (!node || node.type !== 'group') return [];
        const childIds = [...node.childIds];
        set((state) => ({
          nodes: normalizeZIndices(state.nodes.filter((n) => n.id !== groupId)),
          selectedIds: childIds,
          saveStatus: 'dirty',
        }));
        return childIds;
      },

      mergeLayers: (ids, rasterized) => {
        const unique = Array.from(new Set(ids));
        if (unique.length < 1) return null;

        const state = get();
        const idSet = new Set(unique);

        // Expand any selected groups so merged raster includes all their children
        for (const n of state.nodes) {
          if (n.type === 'group' && idSet.has(n.id)) {
            for (const cid of n.childIds) idSet.add(cid);
          }
        }

        const targetNodes = state.nodes.filter((n) => idSet.has(n.id));
        const renderable = targetNodes.filter((n) => n.type !== 'group');
        if (renderable.length === 0) return null;

        const bounds = getBoundingBox(renderable);
        const maxZ = Math.max(...targetNodes.map((n) => n.zIndex));
        const mergedId = createId('image');

        const mergedNode: ImageLayerNode = {
          id: mergedId,
          name:
            renderable.length === 1
              ? `${renderable[0].name} (Raster)`
              : `Merged Layer (${renderable.length})`,
          type: 'image',
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: maxZ,
          blendMode: 'normal',
          effects: cloneEffects(),
          assetId: rasterized?.assetId ?? `asset_merged_${crypto.randomUUID()}`,
          mimeType: rasterized?.mimeType ?? 'image/png',
          originalWidth: rasterized?.originalWidth ?? Math.round(bounds.width),
          originalHeight: rasterized?.originalHeight ?? Math.round(bounds.height),
        };

        const remaining = state.nodes.filter((n) => !idSet.has(n.id));
        const inserted = [...remaining, mergedNode].sort((a, b) => a.zIndex - b.zIndex);

        set({
          nodes: normalizeZIndices(inserted),
          selectedIds: [mergedId],
          saveStatus: 'dirty',
        });
        return mergedId;
      },

      openAITransaction: (tx) => set({ activeAI: tx }),
      closeAITransaction: () => set({ activeAI: null }),

      applyAITransactionResult: ({
        layerId,
        newAssetId,
        mimeType,
        originalWidth,
        originalHeight,
      }) => {
        const target = get().nodes.find((n) => n.id === layerId);
        if (!target || target.type !== 'image') return false;

        // Strictly update ONLY assetId (plus metadata dims if upscaled), preserving exact
        // x, y, width, height, rotation, effects, opacity, blendMode, and zIndex!
        set((state) => ({
          nodes: state.nodes.map((n) => {
            if (n.id !== layerId || n.type !== 'image') return n;
            return {
              ...n,
              assetId: newAssetId,
              mimeType: mimeType ?? n.mimeType,
              originalWidth: originalWidth ?? n.originalWidth,
              originalHeight: originalHeight ?? n.originalHeight,
            };
          }),
          activeAI: null,
          saveStatus: 'dirty',
        }));
        return true;
      },

      selectNodes: (ids) => set({ selectedIds: ids }),
      toggleSelectNode: (id) =>
        set((state) => {
          const exists = state.selectedIds.includes(id);
          return {
            selectedIds: exists
              ? state.selectedIds.filter((i) => i !== id)
              : [...state.selectedIds, id],
          };
        }),
      clearSelection: () => set({ selectedIds: [] }),
      setActiveTool: (activeTool) => set({ activeTool }),
      setZoom: (zoom) =>
        set({ zoom: Math.max(0.1, Math.min(4, Number(zoom.toFixed(3)))) }),
      setPan: (panX, panY) => set({ panX, panY }),
      resetView: () => set({ zoom: 1, panX: 0, panY: 0 }),
      setSnappingEnabled: (snappingEnabled) => set({ snappingEnabled }),
      setActiveGuides: (activeGuides) => set({ activeGuides }),
      setShowNewCanvasModal: (showNewCanvasModal) => set({ showNewCanvasModal }),
      setShowExportModal: (showExportModal) => set({ showExportModal }),
      setSaveStatus: (saveStatus, timestamp) =>
        set((s) => ({
          saveStatus,
          lastSavedAt: timestamp ?? s.lastSavedAt,
        })),
      setBrushSettings: (patch) =>
        set((s) => ({
          brushColor: patch.color ?? s.brushColor,
          brushSize: patch.size ?? s.brushSize,
          brushOpacity: patch.opacity ?? s.brushOpacity,
          brushEraser: patch.eraser ?? s.brushEraser,
        })),

      pushToast: (message, variant = 'info') => {
        const id = createId('toast');
        set((state) => ({
          toasts: [
            ...state.toasts.slice(-3),
            { id, message, variant, createdAt: Date.now() },
          ],
        }));
        // Auto-dismiss after 4.5s (non-blocking)
        if (typeof window !== 'undefined') {
          window.setTimeout(() => {
            get().dismissToast(id);
          }, 4500);
        }
      },

      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),

      getSceneDocument: () => {
        const s = get();
        return {
          projectId: s.projectId,
          title: s.title,
          artboard: s.artboard,
          nodes: s.nodes,
          updatedAt: Date.now(),
        };
      },
    }),
    {
      limit: MAX_UNDO_HISTORY, // Strictly capped at 40 snapshots; oldest versions evicted automatically
      partialize: (state): TrackedSceneState => ({
        projectId: state.projectId,
        title: state.title,
        artboard: state.artboard,
        nodes: state.nodes,
      }),
      handleSet: (handleSet) => (pastState, replace) => {
        handleSet(pastState, replace);
        // Hard guardrail: ensure pastStates & futureStates can NEVER exceed MAX_UNDO_HISTORY
        const tState = useSceneStore.temporal.getState();
        if (tState.pastStates.length > MAX_UNDO_HISTORY) {
          useSceneStore.temporal.setState({
            pastStates: tState.pastStates.slice(-MAX_UNDO_HISTORY),
          });
        }
        if (tState.futureStates.length > MAX_UNDO_HISTORY) {
          useSceneStore.temporal.setState({
            futureStates: tState.futureStates.slice(-MAX_UNDO_HISTORY),
          });
        }
      },
      equality: (past, current) =>
        past.nodes === current.nodes &&
        past.artboard === current.artboard &&
        past.title === current.title &&
        past.projectId === current.projectId,
    }
  )
);

/**
 * Records a single atomic undo snapshot while enforcing the strict 40-step cap
 * (evicting oldest entries) and clearing redo futureStates on a new edit.
 */
export function commitHistorySnapshot(prev: TrackedSceneState): void {
  const tState = useSceneStore.temporal.getState();
  const nextPast = [...tState.pastStates, prev];
  useSceneStore.temporal.setState({
    pastStates:
      nextPast.length > MAX_UNDO_HISTORY
        ? nextPast.slice(-MAX_UNDO_HISTORY)
        : nextPast,
    futureStates: [],
  });
}
