import React from 'react';
import {
  ArrowRight,
  Circle,
  Hexagon,
  Minus,
  Square,
  Star,
  Triangle,
} from 'lucide-react';
import { ShapeKind } from '../../core/types';
import { addShapeToScene, SHAPE_CATALOG } from './logic';

const ICON_MAP: Record<ShapeKind, React.ReactNode> = {
  rect: <Square className="w-5 h-5" />,
  roundedRect: <Square className="w-5 h-5 rounded-md" />,
  circle: <Circle className="w-5 h-5" />,
  ellipse: <Circle className="w-5 h-5 scale-x-125" />,
  triangle: <Triangle className="w-5 h-5" />,
  star: <Star className="w-5 h-5" />,
  polygon: <Hexagon className="w-5 h-5" />,
  line: <Minus className="w-5 h-5" />,
  arrow: <ArrowRight className="w-5 h-5" />,
};

/**
 * Pure Shape Picker Grid (clubbed under Elements).
 * Color, gradient, corner radius, stroke, border, and shadow live strictly in
 * the dedicated `Modify` tab (double-click any placed shape to open it).
 */
export const ShapePanel: React.FC = () => {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
        Vector Shapes
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {SHAPE_CATALOG.map((item) => (
          <button
            key={item.kind}
            type="button"
            onClick={() => addShapeToScene(item.kind)}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 hover:border-blue-500/50 transition-all text-left group"
          >
            <span className="text-zinc-300 group-hover:text-blue-400 transition-colors">
              {ICON_MAP[item.kind]}
            </span>
            <span className="text-xs font-medium text-zinc-200">{item.label}</span>
          </button>
        ))}
      </div>
      <p className="text-[10px] text-zinc-500 leading-relaxed">
        Double-click any placed shape on the canvas to edit color, gradient, border,
        shadow, or corner radius in <strong className="text-zinc-300">Modify</strong>.
      </p>
    </div>
  );
};
