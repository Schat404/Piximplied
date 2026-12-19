import React from 'react';
import {
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  Maximize2,
  RotateCw,
  Sliders,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useSceneStore } from '../core/sceneStore';
import { triggerAITool } from '../features/ai-tools/logic';

/**
 * Minimal Figma/Canva-style floating bar above the canvas.
 * Full color, gradient, border, shadow & FX controls live strictly inside the
 * dedicated `Modify` tab on the left rail (double-click any layer to open it).
 */
export const SelectionQuickBar: React.FC = () => {
  const nodes = useSceneStore((s) => s.nodes);
  const selectedIds = useSceneStore((s) => s.selectedIds);
  const updateNodeTransform = useSceneStore((s) => s.updateNodeTransform);
  const updateNodeProps = useSceneStore((s) => s.updateNodeProps);
  const duplicateNodes = useSceneStore((s) => s.duplicateNodes);
  const removeNodes = useSceneStore((s) => s.removeNodes);
  const activeTool = useSceneStore((s) => s.activeTool);
  const setActiveTool = useSceneStore((s) => s.setActiveTool);

  if (selectedIds.length !== 1) return null;
  const node = nodes.find((n) => n.id === selectedIds[0]);
  if (!node) return null;

  const isImage = node.type === 'image';

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#181c23]/95 backdrop-blur-md border border-white/12 shadow-[0_12px_36px_rgba(0,0,0,0.55)]"
    >
      <span className="px-2 py-0.5 mr-0.5 rounded-md bg-white/6 text-[10px] font-semibold uppercase tracking-wider text-zinc-300 max-w-[110px] truncate">
        {node.type === 'element' ? 'Icon / SVG' : node.type}
      </span>

      <button
        type="button"
        onClick={() => updateNodeTransform(node.id, { flipX: !node.flipX })}
        className={`p-1.5 rounded-lg hover:bg-white/10 transition-colors ${
          node.flipX ? 'text-blue-400 bg-blue-500/15' : 'text-zinc-300'
        }`}
        title="Flip Horizontal"
      >
        <FlipHorizontal2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => updateNodeTransform(node.id, { flipY: !node.flipY })}
        className={`p-1.5 rounded-lg hover:bg-white/10 transition-colors ${
          node.flipY ? 'text-blue-400 bg-blue-500/15' : 'text-zinc-300'
        }`}
        title="Flip Vertical"
      >
        <FlipVertical2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() =>
          updateNodeTransform(node.id, { rotation: (node.rotation + 90) % 360 })
        }
        className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300"
        title="Rotate 90°"
      >
        <RotateCw className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() =>
          updateNodeProps(node.id, {
            lockAspectRatio: node.lockAspectRatio === false ? true : false,
          })
        }
        className={`p-1.5 rounded-lg hover:bg-white/10 transition-colors ${
          node.lockAspectRatio !== false
            ? 'text-blue-400 bg-blue-500/15'
            : 'text-zinc-400'
        }`}
        title={
          node.lockAspectRatio !== false
            ? 'Aspect ratio locked (click to unlock)'
            : 'Free resize (click to lock aspect ratio)'
        }
      >
        {node.lockAspectRatio !== false ? (
          <Lock className="w-3.5 h-3.5" />
        ) : (
          <Unlock className="w-3.5 h-3.5" />
        )}
      </button>

      <div className="w-px h-4 bg-white/10 mx-0.5" />

      <button
        type="button"
        onClick={() => setActiveTool('modify')}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
          activeTool === 'modify'
            ? 'bg-blue-600 text-white'
            : 'bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 border border-blue-500/30'
        }`}
        title="Open full Modify inspector (or double-click layer)"
      >
        <Sliders className="w-3.5 h-3.5" />
        Modify
      </button>

      {isImage && (
        <>
          <button
            type="button"
            onClick={() => triggerAITool('remove-bg')}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[11px] font-medium text-cyan-300"
            title="Remove background (briaai/RMBG-1.4)"
          >
            <Eraser className="w-3 h-3" />
            BG
          </button>
          <button
            type="button"
            onClick={() => triggerAITool('upscale')}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-[11px] font-medium text-purple-300"
            title="AI 2× Upscale"
          >
            <Maximize2 className="w-3 h-3" />
            2×
          </button>
        </>
      )}

      <div className="w-px h-4 bg-white/10 mx-0.5" />

      <button
        type="button"
        onClick={() => duplicateNodes([node.id])}
        className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300"
        title="Duplicate layer"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => removeNodes([node.id])}
        className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-300 hover:text-red-300"
        title="Delete layer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
