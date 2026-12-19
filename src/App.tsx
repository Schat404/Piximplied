import React from 'react';
import { useAutosave } from './core/autosave';
import { useSceneStore } from './core/sceneStore';
import { FEATURE_REGISTRY, getFeatureById } from './features/registry';
import { CanvasViewport } from './engine/CanvasViewport';
import { TopBar } from './components/TopBar';
import { BottomBar } from './components/BottomBar';
import { NewCanvasModal } from './components/NewCanvasModal';
import { ExportModal } from './components/ExportModal';
import { ToastHost } from './components/ToastHost';
import { AITransactionModal } from './features/ai-tools/AITransactionModal';

export const App: React.FC = () => {
  // 1.5s debounced lightweight JSON autosave
  useAutosave();

  const activeTool = useSceneStore((s) => s.activeTool);
  const setActiveTool = useSceneStore((s) => s.setActiveTool);
  const activeFeature = getFeatureById(activeTool);
  const ActivePanel = activeFeature.Panel;

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0d0f12] text-[#e6e8ec] overflow-hidden">
      <TopBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Feature Rail (dynamically rendered from src/features/registry.ts) */}
        <aside className="w-[72px] shrink-0 bg-[#14171c] border-r border-white/8 flex flex-col items-center py-2.5 gap-1 overflow-y-auto">
          {FEATURE_REGISTRY.map((tool) => {
            const Icon = tool.icon;
            const isActive = tool.id === activeTool;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                title={tool.description}
                className={`w-14 py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition-all ${
                  isActive
                    ? 'bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/40'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium leading-none truncate max-w-full px-1">
                  {tool.label}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Center Reactive PixiJS Viewport */}
        <CanvasViewport />

        {/* Right Contextual Inspector Panel (isolated feature UI) */}
        <aside className="w-[290px] shrink-0 bg-[#14171c] border-l border-white/8 flex flex-col min-h-0">
          <div className="px-4 py-3 border-b border-white/8 shrink-0">
            <h2 className="text-xs font-semibold text-zinc-100">
              {activeFeature.label}
            </h2>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {activeFeature.description}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <ActivePanel />
          </div>
        </aside>
      </div>

      <BottomBar />

      {/* Modals & Notifications */}
      <NewCanvasModal />
      <ExportModal />
      <AITransactionModal />
      <ToastHost />
    </div>
  );
};

export default App;

