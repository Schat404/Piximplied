import React from 'react';
import { Magnet, Maximize2, Minus, Plus } from 'lucide-react';
import { useSceneStore } from '../core/sceneStore';

export const BottomBar: React.FC = () => {
  const zoom = useSceneStore((s) => s.zoom);
  const setZoom = useSceneStore((s) => s.setZoom);
  const resetView = useSceneStore((s) => s.resetView);
  const snappingEnabled = useSceneStore((s) => s.snappingEnabled);
  const setSnappingEnabled = useSceneStore((s) => s.setSnappingEnabled);
  const nodesCount = useSceneStore((s) => s.nodes.length);

  return (
    <footer className="h-10 shrink-0 bg-[#14171c] border-t border-white/8 px-4 flex items-center justify-between gap-4 z-20">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setSnappingEnabled(!snappingEnabled)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
            snappingEnabled
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
              : 'bg-[#1b1f26] border-white/8 text-zinc-400'
          }`}
          title="Toggle 9-point magnetic snapping"
        >
          <Magnet className="w-3 h-3" />
          9-Pt Snap {snappingEnabled ? 'ON' : 'OFF'}
        </button>

        <span className="hidden sm:inline text-[11px] font-mono text-zinc-500">
          {nodesCount} {nodesCount === 1 ? 'layer' : 'layers'}
        </span>
      </div>

      {/* Zoom Slider Controls */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setZoom(zoom - 0.15)}
          aria-label="Zoom out"
          className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <input
          type="range"
          min={0.1}
          max={4}
          step={0.05}
          value={zoom}
          aria-label="Zoom slider"
          onChange={(e) => setZoom(Number(e.target.value))}
          className="w-32 sm:w-44 studio-slider"
        />

        <button
          type="button"
          onClick={() => setZoom(zoom + 0.15)}
          aria-label="Zoom in"
          className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <span className="w-11 text-right text-[11px] font-mono text-zinc-200">
          {Math.round(zoom * 100)}%
        </span>

        <button
          type="button"
          onClick={resetView}
          className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100"
          title="Fit to Screen (100%)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </footer>
  );
};

