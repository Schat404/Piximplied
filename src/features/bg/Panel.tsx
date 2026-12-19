import React from 'react';
import { useSceneStore } from '../../core/sceneStore';
import { PhysicalUnit } from '../../core/types';
import { getRecommendedDpi } from '../../core/units';
import { GRADIENT_PRESETS, SOLID_PRESETS, setArtboardBackground } from './logic';
import { SafeColorInput } from '../../components/SafeColorInput';

export const BackgroundPanel: React.FC = () => {
  const artboard = useSceneStore((s) => s.artboard);
  const resizeArtboard = useSceneStore((s) => s.resizeArtboard);
  const bg = artboard.background;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
          Artboard Surface
        </h3>
        <div className="grid grid-cols-3 gap-1.5 bg-[#0d0f12] p-1 rounded-lg border border-white/8">
          {(['transparent', 'solid', 'gradient'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setArtboardBackground({ mode })}
              className={`py-1.5 text-[11px] font-medium rounded-md capitalize transition-colors ${
                bg.mode === mode
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {bg.mode === 'transparent' && (
        <div className="p-3 rounded-lg bg-[#1b1f26] border border-white/8 text-[11px] text-zinc-400 leading-relaxed">
          Artboard exports with a true transparent alpha channel (ideal for stickers,
          logos, and PNG overlays).
        </div>
      )}

      {bg.mode === 'solid' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <SafeColorInput
              value={bg.color}
              onChange={(color) => setArtboardBackground({ color })}
              className="w-9 h-9 rounded border border-white/15 bg-transparent cursor-pointer"
            />
            <input
              type="text"
              value={bg.color}
              onChange={(e) => setArtboardBackground({ color: e.target.value })}
              className="flex-1 px-2.5 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {SOLID_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setArtboardBackground({ color: c })}
                className={`h-8 rounded-md border transition-transform hover:scale-105 ${
                  bg.color === c ? 'border-blue-500 ring-2 ring-blue-500/40' : 'border-white/15'
                }`}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
          </div>
        </div>
      )}

      {bg.mode === 'gradient' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Start</label>
              <SafeColorInput
                value={bg.gradientStart}
                onChange={(gradientStart) => setArtboardBackground({ gradientStart })}
                className="w-full h-8 rounded border border-white/15 bg-transparent cursor-pointer"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">End</label>
              <SafeColorInput
                value={bg.gradientEnd}
                onChange={(gradientEnd) => setArtboardBackground({ gradientEnd })}
                className="w-full h-8 rounded border border-white/15 bg-transparent cursor-pointer"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
              <span>Angle</span>
              <span className="font-mono">{bg.gradientAngle}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={bg.gradientAngle}
              onChange={(e) =>
                setArtboardBackground({ gradientAngle: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {GRADIENT_PRESETS.map((g) => (
              <button
                key={g.name}
                type="button"
                onClick={() =>
                  setArtboardBackground({
                    mode: 'gradient',
                    gradientStart: g.start,
                    gradientEnd: g.end,
                    gradientAngle: g.angle,
                  })
                }
                className="h-12 rounded-lg border border-white/10 overflow-hidden flex items-end p-1.5 hover:border-blue-400/60 transition-colors"
                style={{
                  background: `linear-gradient(${g.angle}deg, ${g.start}, ${g.end})`,
                }}
              >
                <span className="text-[10px] font-medium text-white drop-shadow">
                  {g.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Quick Physical Artboard Resizer */}
      <div className="pt-4 border-t border-white/8 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Artboard Print Size
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Width</label>
            <input
              type="number"
              min={1}
              step="any"
              value={artboard.widthValue}
              onChange={(e) =>
                resizeArtboard({
                  widthValue: Math.max(0.1, Number(e.target.value)),
                  heightValue: artboard.heightValue,
                  unit: artboard.unit,
                  dpi: artboard.dpi,
                })
              }
              className="w-full px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
            />
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Height</label>
            <input
              type="number"
              min={1}
              step="any"
              value={artboard.heightValue}
              onChange={(e) =>
                resizeArtboard({
                  widthValue: artboard.widthValue,
                  heightValue: Math.max(0.1, Number(e.target.value)),
                  unit: artboard.unit,
                  dpi: artboard.dpi,
                })
              }
              className="w-full px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Unit</label>
            <select
              value={artboard.unit}
              onChange={(e) => {
                const nextUnit = e.target.value as PhysicalUnit;
                resizeArtboard({
                  widthValue: artboard.widthValue,
                  heightValue: artboard.heightValue,
                  unit: nextUnit,
                  dpi: getRecommendedDpi(
                    artboard.widthValue,
                    artboard.heightValue,
                    nextUnit
                  ),
                });
              }}
              className="w-full px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs text-zinc-200"
            >
              <option value="px">px</option>
              <option value="in">in</option>
              <option value="cm">cm</option>
              <option value="ft">ft</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">DPI</label>
            <input
              type="number"
              min={36}
              max={600}
              value={artboard.dpi}
              onChange={(e) =>
                resizeArtboard({
                  widthValue: artboard.widthValue,
                  heightValue: artboard.heightValue,
                  unit: artboard.unit,
                  dpi: Math.max(36, Number(e.target.value)),
                })
              }
              className="w-full px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
            />
          </div>
        </div>
        <div className="text-[11px] font-mono text-zinc-400 bg-[#0d0f12] rounded p-2 border border-white/5">
          Export: {artboard.targetWidthPx} × {artboard.targetHeightPx} px
          <br />
          Live proxy: {artboard.worldWidth} × {artboard.worldHeight} px
        </div>
      </div>
    </div>
  );
};

