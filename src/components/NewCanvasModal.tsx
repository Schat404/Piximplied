import React, { useState } from 'react';
import { Layers, Plus, Sparkles, X } from 'lucide-react';
import { useSceneStore } from '../core/sceneStore';
import { PhysicalUnit } from '../core/types';
import {
  CANVAS_PRESETS,
  computeArtboardConfig,
  getDpiTierLabel,
  getRecommendedDpi,
  requiresTiledExport,
} from '../core/units';

export const NewCanvasModal: React.FC = () => {
  const show = useSceneStore((s) => s.showNewCanvasModal);
  const setShow = useSceneStore((s) => s.setShowNewCanvasModal);
  const createNewDocument = useSceneStore((s) => s.createNewDocument);
  const existingNodesCount = useSceneStore((s) => s.nodes.length);

  const [title, setTitle] = useState('Untitled Design');
  const [widthVal, setWidthVal] = useState(1080);
  const [heightVal, setHeightVal] = useState(1080);
  const [unit, setUnit] = useState<PhysicalUnit>('px');
  const [dpi, setDpi] = useState(300);
  const [bgMode, setBgMode] = useState<'solid' | 'transparent'>('solid');

  if (!show) return null;

  const previewConfig = computeArtboardConfig({
    widthValue: widthVal,
    heightValue: heightVal,
    unit,
    dpi,
  });

  const handleUnitChange = (next: PhysicalUnit) => {
    setUnit(next);
    setDpi(getRecommendedDpi(widthVal, heightVal, next));
  };

  const handleCreateBlank = () => {
    createNewDocument({
      title,
      widthValue: widthVal,
      heightValue: heightVal,
      unit,
      dpi,
      background: {
        mode: bgMode,
        color: '#ffffff',
        gradientStart: '#0f172a',
        gradientEnd: '#1e3a8a',
        gradientAngle: 135,
      },
    });
  };

  const handleCreateFromPreset = (preset: (typeof CANVAS_PRESETS)[number]) => {
    createNewDocument({
      title: preset.name,
      widthValue: preset.width,
      heightValue: preset.height,
      unit: preset.unit,
      dpi: preset.dpi,
      background: {
        mode: bgMode,
        color: '#ffffff',
        gradientStart: '#0f172a',
        gradientEnd: '#1e3a8a',
        gradientAngle: 135,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl rounded-2xl bg-[#14171c] border border-white/12 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left: Presets */}
        <div className="md:col-span-7 p-6 border-b md:border-b-0 md:border-r border-white/8 space-y-5 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-lg">
                <Layers className="w-4 h-4 text-[#0d0f12]" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white leading-tight">
                  LayerForge Studio
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Vector stage &amp; large-format print engine
                </p>
              </div>
            </div>
            {existingNodesCount > 0 && (
              <button
                type="button"
                onClick={() => setShow(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {(['Social', 'Print', 'Large Format'] as const).map((category) => (
            <div key={category} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {category}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CANVAS_PRESETS.filter((p) => p.category === category).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleCreateFromPreset(preset)}
                    className="p-3 rounded-xl bg-[#1b1f26] hover:bg-[#232934] border border-white/8 hover:border-blue-500/60 text-left transition-all group"
                  >
                    <div className="text-xs font-semibold text-zinc-100 group-hover:text-blue-400 transition-colors">
                      {preset.name}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400 mt-1">
                      {preset.width}×{preset.height} {preset.unit}
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">
                      {preset.dpi} DPI
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Right: Custom Blank Canvas Form */}
        <div className="md:col-span-5 p-6 bg-[#101318] flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-400" />
              Create Custom Blank Canvas
            </h3>

            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Design Name</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#1b1f26] border border-white/10 text-xs text-white focus:border-blue-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Width</label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={widthVal}
                  onChange={(e) => {
                    const v = Math.max(0.1, Number(e.target.value));
                    setWidthVal(v);
                    if (unit !== 'px') setDpi(getRecommendedDpi(v, heightVal, unit));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#1b1f26] border border-white/10 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Height</label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={heightVal}
                  onChange={(e) => {
                    const v = Math.max(0.1, Number(e.target.value));
                    setHeightVal(v);
                    if (unit !== 'px') setDpi(getRecommendedDpi(widthVal, v, unit));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#1b1f26] border border-white/10 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Unit</label>
                <select
                  value={unit}
                  onChange={(e) => handleUnitChange(e.target.value as PhysicalUnit)}
                  className="w-full px-2 py-2 rounded-lg bg-[#1b1f26] border border-white/10 text-xs text-white"
                >
                  <option value="px">px</option>
                  <option value="in">in</option>
                  <option value="cm">cm</option>
                  <option value="ft">ft</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Print DPI</label>
                <input
                  type="number"
                  min={36}
                  max={600}
                  value={dpi}
                  onChange={(e) => setDpi(Math.max(36, Number(e.target.value)))}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#1b1f26] border border-white/10 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Background</label>
                <select
                  value={bgMode}
                  onChange={(e) => setBgMode(e.target.value as 'solid' | 'transparent')}
                  className="w-full px-2 py-2 rounded-lg bg-[#1b1f26] border border-white/10 text-xs text-white"
                >
                  <option value="solid">White Solid</option>
                  <option value="transparent">Transparent Alpha</option>
                </select>
              </div>
            </div>

            {/* Live engine preview readout */}
            <div className="p-3 rounded-xl bg-[#181c23] border border-white/8 space-y-1.5 text-[11px]">
              <div className="flex justify-between text-zinc-400">
                <span>Export Resolution</span>
                <span className="font-mono text-zinc-100">
                  {previewConfig.targetWidthPx} × {previewConfig.targetHeightPx} px
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Live Stage Proxy</span>
                <span className="font-mono text-cyan-300">
                  {previewConfig.worldWidth} × {previewConfig.worldHeight} px
                </span>
              </div>
              <div className="text-[10px] text-zinc-500 pt-1">
                {getDpiTierLabel(dpi)}
              </div>
              {requiresTiledExport(previewConfig) && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-md px-2 py-1">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>&gt;4096px: Tiled OffscreenCanvas export enabled automatically.</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCreateBlank}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold shadow-lg shadow-blue-600/25 transition-colors flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Create Blank Canvas
          </button>
        </div>
      </div>
    </div>
  );
};

