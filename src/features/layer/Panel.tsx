import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Combine,
  Copy,
  Eye,
  EyeOff,
  Folder,
  Image as ImageIcon,
  Layers,
  Lock,
  Paintbrush,
  Shapes,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Ungroup,
  Unlock,
} from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import { SceneNode } from '../../core/types';
import { performGroupLayers, performMergeLayers } from './logic';

function nodeIcon(node: SceneNode) {
  switch (node.type) {
    case 'shape':
      return <Shapes className="w-3.5 h-3.5 text-blue-400" />;
    case 'text':
      return <Type className="w-3.5 h-3.5 text-emerald-400" />;
    case 'element':
      return <Sparkles className="w-3.5 h-3.5 text-cyan-400" />;
    case 'image':
      return <ImageIcon className="w-3.5 h-3.5 text-purple-400" />;
    case 'brush':
      return <Paintbrush className="w-3.5 h-3.5 text-pink-400" />;
    case 'group':
      return <Folder className="w-3.5 h-3.5 text-amber-400" />;
  }
}

/**
 * Clean Layer Hierarchy Panel.
 * Shadow, Border, Gradient, Blend Mode & FX toggles live strictly in the
 * dedicated `Modify` tab (double-click any layer to open it).
 */
export const LayerPanel: React.FC = () => {
  const nodes = useSceneStore((s) => s.nodes);
  const selectedIds = useSceneStore((s) => s.selectedIds);
  const selectNodes = useSceneStore((s) => s.selectNodes);
  const toggleSelectNode = useSceneStore((s) => s.toggleSelectNode);
  const updateNodeProps = useSceneStore((s) => s.updateNodeProps);
  const reorderNode = useSceneStore((s) => s.reorderNode);
  const removeNodes = useSceneStore((s) => s.removeNodes);
  const duplicateNodes = useSceneStore((s) => s.duplicateNodes);
  const ungroupLayer = useSceneStore((s) => s.ungroupLayer);
  const setActiveTool = useSceneStore((s) => s.setActiveTool);

  const ordered = [...nodes].sort((a, b) => b.zIndex - a.zIndex);
  const primary =
    selectedIds.length === 1
      ? nodes.find((n) => n.id === selectedIds[0])
      : undefined;

  const canGroup =
    selectedIds.length >= 2 &&
    selectedIds.every((id) => nodes.find((n) => n.id === id)?.type !== 'group');
  const canMerge = selectedIds.length >= 2 || primary?.type === 'group';

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            Layers ({nodes.length})
          </h3>
          {selectedIds.length > 0 && (
            <span className="text-[10px] font-mono text-blue-400">
              {selectedIds.length} selected
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {primary?.type === 'group' ? (
            <button
              type="button"
              onClick={() => ungroupLayer(primary.id)}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-medium"
            >
              <Ungroup className="w-3.5 h-3.5" />
              Ungroup
            </button>
          ) : (
            <button
              type="button"
              disabled={!canGroup}
              onClick={() => performGroupLayers(selectedIds)}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#1b1f26] hover:bg-[#242a34] disabled:opacity-35 border border-white/8 text-zinc-200 text-[11px] font-medium"
              title="Shift+Click multiple layers to group"
            >
              <Folder className="w-3.5 h-3.5 text-amber-400" />
              Group
            </button>
          )}

          <button
            type="button"
            disabled={!canMerge}
            onClick={() => performMergeLayers(selectedIds)}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#1b1f26] hover:bg-[#242a34] disabled:opacity-35 border border-white/8 text-zinc-200 text-[11px] font-medium"
            title="Rasterize selected layers into one transparent layer supporting all effects"
          >
            <Combine className="w-3.5 h-3.5 text-cyan-400" />
            Merge
          </button>
        </div>
      </div>

      {/* Layer Stack */}
      <div className="space-y-1 max-h-[380px] overflow-y-auto pr-0.5">
        {ordered.length === 0 ? (
          <div className="text-center py-8 px-3 rounded-lg border border-dashed border-white/10 text-[11px] text-zinc-500">
            No layers yet. Add a shape, Iconify icon, text, photo, or brush stroke.
          </div>
        ) : (
          ordered.map((node) => {
            const isSelected = selectedIds.includes(node.id);
            return (
              <div
                key={node.id}
                onClick={(e) => {
                  if (e.shiftKey || e.metaKey || e.ctrlKey) toggleSelectNode(node.id);
                  else selectNodes([node.id]);
                }}
                onDoubleClick={() => {
                  selectNodes([node.id]);
                  setActiveTool('modify');
                }}
                className={`flex items-center gap-2 px-2 py-2 rounded-lg border cursor-pointer transition-colors ${
                  isSelected
                    ? node.type === 'group'
                      ? 'bg-amber-500/12 border-amber-500/50 text-zinc-100'
                      : 'bg-blue-600/15 border-blue-500/50 text-zinc-100'
                    : 'bg-[#1b1f26] border-white/5 hover:border-white/15 text-zinc-300'
                }`}
              >
                {nodeIcon(node)}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{node.name}</div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {Math.round(node.width)}×{Math.round(node.height)}
                    {node.type === 'group' ? ' • group' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderNode(node.id, 'forward');
                  }}
                  className="p-1 rounded hover:bg-white/10 text-zinc-400"
                  title="Bring Forward"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderNode(node.id, 'backward');
                  }}
                  className="p-1 rounded hover:bg-white/10 text-zinc-400"
                  title="Send Backward"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNodeProps(node.id, { visible: !node.visible });
                  }}
                  className="p-1 rounded hover:bg-white/10 text-zinc-400"
                  title={node.visible ? 'Hide' : 'Show'}
                >
                  {node.visible ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-zinc-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNodeProps(node.id, { locked: !node.locked });
                  }}
                  className="p-1 rounded hover:bg-white/10 text-zinc-400"
                  title={node.locked ? 'Unlock' : 'Lock'}
                >
                  {node.locked ? (
                    <Lock className="w-3 h-3 text-amber-400" />
                  ) : (
                    <Unlock className="w-3 h-3" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/8">
          {primary && (
            <button
              type="button"
              onClick={() => setActiveTool('modify')}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-xs font-semibold text-blue-300"
            >
              <Sliders className="w-3.5 h-3.5" />
              Modify Layer (Color, Shadow, Border)
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => duplicateNodes(selectedIds)}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-[11px] text-zinc-300"
            >
              <Copy className="w-3 h-3" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => removeNodes(selectedIds)}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-[11px] text-red-300"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>
      )}

      <p className="text-[11px] text-zinc-500 leading-relaxed">
        Tip: <strong>Shift+Click</strong> multiple layers to Group or Merge.{' '}
        <strong>Double-click</strong> any layer to open the <strong>Modify</strong> tab.
      </p>
    </div>
  );
};
