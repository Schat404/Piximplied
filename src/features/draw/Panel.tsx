import React from 'react';
import { Eraser, Paintbrush } from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import { BRUSH_COLORS, configureBrush } from './logic';

export const DrawPanel: React.FC = () => {
  const brushColor = useSceneStore((s) => s.brushColor);
  const brushSize = useSceneStore((s) => s.brushSize);
  const brushOpacity = useSceneStore((s) => s.brushOpacity);
  const brushEraser = useSceneStore((s) => s.brushEraser);

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
          Freehand Brush Tool
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => configureBrush({ eraser: false })}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
              !brushEraser
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#1b1f26] border-white/8 text-zinc-300 hover:bg-[#242a34]'
            }`}
          >
            <Paintbrush className="w-4 h-4" />
            Brush
          </button>
          <button
            type="button"
            onClick={() => configureBrush({ eraser: true })}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
              brushEraser
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#1b1f26] border-white/8 text-zinc-300 hover:bg-[#242a34]'
            }`}
          >
            <Eraser className="w-4 h-4" />
            Eraser
          </button>
        </div>
      </div>

      {!brushEraser && (
        <div>
          <label className="text-[11px] text-zinc-400 block mb-2">Ink Color</label>
          <div className="flex items-center gap-2 mb-2">
            <input
              type="color"
              value={brushColor}
              onChange={(e) => configureBrush({ color: e.target.value })}
              className="w-8 h-8 rounded border border-white/15 bg-transparent cursor-pointer"
            />
            <span className="text-xs font-mono text-zinc-300">{brushColor}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BRUSH_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => configureBrush({ color: c })}
                className={`w-6 h-6 rounded border hover:scale-110 transition-transform ${
                  brushColor === c ? 'border-white ring-2 ring-blue-500' : 'border-white/15'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div>
          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
            <span>Brush Size</span>
            <span className="font-mono">{brushSize}px</span>
          </div>
          <input
            type="range"
            min={2}
            max={96}
            value={brushSize}
            onChange={(e) => configureBrush({ size: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
            <span>Opacity</span>
            <span className="font-mono">{Math.round(brushOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={brushOpacity}
            onChange={(e) => configureBrush({ opacity: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      </div>

      <div className="p-3 rounded-lg bg-[#1b1f26] border border-white/8 text-[11px] text-zinc-400 leading-relaxed">
        Drag directly on the artboard. Each stroke commits as an independent tight-bounded
        transparent layer in <code className="text-cyan-300">useSceneStore</code>.
      </div>
    </div>
  );
};

