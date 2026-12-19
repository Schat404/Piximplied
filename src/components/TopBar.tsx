import React from 'react';
import {
  Check,
  Download,
  FilePlus2,
  Layers,
  Loader2,
  Redo2,
  Undo2,
} from 'lucide-react';
import { useStore } from 'zustand';
import { useSceneStore } from '../core/sceneStore';
import { MAX_UNDO_HISTORY } from '../core/types';
import { formatDimensionBadge } from '../core/units';

export const TopBar: React.FC = () => {
  const title = useSceneStore((s) => s.title);
  const setTitle = useSceneStore((s) => s.setTitle);
  const artboard = useSceneStore((s) => s.artboard);
  const saveStatus = useSceneStore((s) => s.saveStatus);
  const setShowNewCanvasModal = useSceneStore((s) => s.setShowNewCanvasModal);
  const setShowExportModal = useSceneStore((s) => s.setShowExportModal);

  const pastCount = useStore(useSceneStore.temporal, (s) => s.pastStates.length);
  const futureCount = useStore(useSceneStore.temporal, (s) => s.futureStates.length);

  return (
    <header className="h-13 shrink-0 bg-[#14171c] border-b border-white/8 px-3.5 flex items-center justify-between gap-3 z-20">
      {/* Left: Brand + New Canvas + Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shrink-0">
          <Layers className="w-4 h-4 text-[#0d0f12]" />
        </div>

        <button
          type="button"
          onClick={() => setShowNewCanvasModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1f26] hover:bg-[#252b35] border border-white/8 text-xs font-medium text-zinc-200 transition-colors shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-blue-400" />
          New Canvas
        </button>

        <div className="w-px h-5 bg-white/10" />

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Project title"
          className="bg-transparent hover:bg-white/5 focus:bg-[#0d0f12] border border-transparent focus:border-blue-500/50 rounded-md px-2 py-1 text-xs font-semibold text-zinc-100 outline-none w-36 sm:w-48 truncate"
        />
      </div>

      {/* Center: Artboard Specs Badge + Undo/Redo */}
      <div className="hidden md:flex items-center gap-3">
        <span className="px-2.5 py-1 rounded-md bg-[#0d0f12] border border-white/8 text-[11px] font-mono text-zinc-300">
          {formatDimensionBadge(artboard)}
        </span>

        <div className="flex items-center gap-1 bg-[#0d0f12] rounded-lg p-0.5 border border-white/8">
          <button
            type="button"
            disabled={pastCount === 0}
            onClick={() => useSceneStore.temporal.getState().undo()}
            className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30 text-zinc-300"
            title={`Undo (${pastCount}/${MAX_UNDO_HISTORY})`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono text-zinc-500 px-1">
            {pastCount}/{MAX_UNDO_HISTORY}
          </span>
          <button
            type="button"
            disabled={futureCount === 0}
            onClick={() => useSceneStore.temporal.getState().redo()}
            className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30 text-zinc-300"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Autosave Status + Export */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-zinc-400">
          {saveStatus === 'saving' ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
              <span>Saving JSON…</span>
            </>
          ) : (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span>Autosaved</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowExportModal(true)}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow shadow-blue-600/25 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Export
        </button>
      </div>
    </header>
  );
};

