import React from 'react';
import { Eraser, Maximize2, ShieldCheck, Sparkles } from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import { triggerAITool } from './logic';

export const AIToolsPanel: React.FC = () => {
  const nodes = useSceneStore((s) => s.nodes);
  const selectedIds = useSceneStore((s) => s.selectedIds);

  const selectedImage =
    selectedIds.length === 1
      ? nodes.find((n) => n.id === selectedIds[0] && n.type === 'image')
      : undefined;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          Transactional AI Tools
        </h3>
        <p className="text-[11px] text-zinc-500 leading-relaxed mb-4">
          Models execute inside a dedicated Web Worker (WebGPU with WASM q8 fallback).
          Your live canvas stays untouched until you click <strong>Apply</strong>.
        </p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => triggerAITool('remove-bg')}
            className="w-full p-3.5 rounded-xl bg-[#1b1f26] hover:bg-[#232934] border border-white/10 hover:border-cyan-400/50 text-left transition-all group"
          >
            <div className="flex items-center gap-2.5 mb-1">
              <span className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-400">
                <Eraser className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-zinc-100">
                Remove Background
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 pl-9">
              Model: <code className="text-cyan-300">briaai/RMBG-1.4</code>
            </p>
          </button>

          <button
            type="button"
            onClick={() => triggerAITool('upscale')}
            className="w-full p-3.5 rounded-xl bg-[#1b1f26] hover:bg-[#232934] border border-white/10 hover:border-purple-400/50 text-left transition-all group"
          >
            <div className="flex items-center gap-2.5 mb-1">
              <span className="p-1.5 rounded-lg bg-purple-500/15 text-purple-400">
                <Maximize2 className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-zinc-100">
                AI 2× Upscaler
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 pl-9">
              Model:{' '}
              <code className="text-purple-300">Xenova/swin2SR-classical-sr-x2-64</code>
            </p>
          </button>
        </div>
      </div>

      <div className="p-3 rounded-lg bg-[#0d0f12] border border-white/8 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          Target Layer Status
        </div>
        {selectedImage && selectedImage.type === 'image' ? (
          <div className="text-[11px] text-emerald-300 font-mono">
            Ready: {selectedImage.name} ({selectedImage.originalWidth}×
            {selectedImage.originalHeight}px)
          </div>
        ) : (
          <div className="text-[11px] text-zinc-500">
            Select an image layer (or insert the Sample Photo in Elements) to launch an
            AI preview modal.
          </div>
        )}
      </div>
    </div>
  );
};

