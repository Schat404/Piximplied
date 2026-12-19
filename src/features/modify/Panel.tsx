import React from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Italic,
  Lock,
  Maximize2,
  RotateCcw,
  RotateCw,
  Sliders,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import {
  BlendModeType,
  DEFAULT_LAYER_BORDER,
  ElementLayerNode,
  ImageLayerNode,
  ShapeLayerNode,
  TextLayerNode,
} from '../../core/types';
import { SafeColorInput } from '../../components/SafeColorInput';
import { FONT_FAMILIES } from '../text/logic';
import { triggerAITool } from '../ai-tools/logic';
import {
  QUICK_COLORS,
  QUICK_GRADIENTS,
  alignLayerToArtboard,
  updateLayerBorder,
  updateLayerGradientFill,
} from './logic';

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative w-9 h-5 rounded-full transition-colors ${
      checked ? 'bg-blue-600' : 'bg-white/12'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-4' : 'translate-x-0'
      }`}
    />
  </button>
);

export const ModifyPanel: React.FC = () => {
  const nodes = useSceneStore((s) => s.nodes);
  const selectedIds = useSceneStore((s) => s.selectedIds);
  const updateNodeTransform = useSceneStore((s) => s.updateNodeTransform);
  const updateNodeProps = useSceneStore((s) => s.updateNodeProps);
  const applyLayerEffects = useSceneStore((s) => s.applyLayerEffects);
  const resetLayerEffects = useSceneStore((s) => s.resetLayerEffects);
  const setLayerBlendMode = useSceneStore((s) => s.setLayerBlendMode);
  const setLayerOpacity = useSceneStore((s) => s.setLayerOpacity);
  const duplicateNodes = useSceneStore((s) => s.duplicateNodes);
  const removeNodes = useSceneStore((s) => s.removeNodes);
  const ungroupLayer = useSceneStore((s) => s.ungroupLayer);
  const setActiveTool = useSceneStore((s) => s.setActiveTool);

  const node =
    selectedIds.length === 1
      ? nodes.find((n) => n.id === selectedIds[0])
      : undefined;

  if (!node) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center space-y-3">
        <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
          <Sliders className="w-5 h-5 text-zinc-500" />
        </div>
        <div>
          <p className="text-xs font-semibold text-zinc-200">No Layer Selected</p>
          <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
            Double-click any shape, icon, image, or text on the canvas to open its full
            modification controls here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTool('bg')}
          className="px-3 py-1.5 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/10 text-[11px] font-medium text-zinc-300"
        >
          Edit Canvas Background →
        </button>
      </div>
    );
  }

  const isGroup = node.type === 'group';
  const isShape = node.type === 'shape';
  const isElement = node.type === 'element';
  const isText = node.type === 'text';
  const isImage = node.type === 'image';
  const canFill = isShape || isElement || isText;

  const currentFillColor = isShape
    ? (node as ShapeLayerNode).fill === 'transparent'
      ? '#3b82f6'
      : (node as ShapeLayerNode).fill
    : isElement
    ? (node as ElementLayerNode).tintColor ?? '#38bdf8'
    : isText
    ? (node as TextLayerNode).color
    : '#3b82f6';

  const setSolidColor = (hex: string) => {
    if (isShape) {
      updateNodeProps<ShapeLayerNode>(node.id, {
        fill: hex,
        gradientFill: {
          ...(node.gradientFill ?? { start: hex, end: '#22d3ee', angle: 135 }),
          mode: 'solid',
        },
      });
    } else if (isElement) {
      updateNodeProps<ElementLayerNode>(node.id, {
        tintColor: hex,
        gradientFill: {
          ...(node.gradientFill ?? { start: hex, end: '#22d3ee', angle: 135 }),
          mode: 'solid',
        },
      });
    } else if (isText) {
      updateNodeProps<TextLayerNode>(node.id, {
        color: hex,
        gradientFill: {
          ...(node.gradientFill ?? { start: hex, end: '#22d3ee', angle: 135 }),
          mode: 'solid',
        },
      });
    }
  };

  const border = node.border ?? DEFAULT_LAYER_BORDER;
  const ds = node.effects.dropShadow;
  const fillMode = node.gradientFill?.mode ?? 'solid';

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/8">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
            {node.type === 'element' ? 'Iconify / SVG' : node.type}
          </div>
          <div className="text-xs font-semibold text-zinc-100 truncate">
            {node.name}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => duplicateNodes([node.id])}
            className="p-1.5 rounded-lg bg-[#1b1f26] hover:bg-[#252c37] border border-white/8 text-zinc-300"
            title="Duplicate"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => removeNodes([node.id])}
            className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isGroup && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-[11px] text-amber-200">
          <p className="leading-snug">
            Groups support <strong>moving, resizing &amp; rotating</strong> only. Use{' '}
            <strong>Merge</strong> in Layers to apply shadows, borders, or FX across
            multiple layers.
          </p>
          <button
            type="button"
            onClick={() => ungroupLayer(node.id)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium"
          >
            <Ungroup className="w-3.5 h-3.5" />
            Ungroup Layers
          </button>
        </div>
      )}

      {/* 1. TRANSFORM & ALIGN */}
      <section className="space-y-2.5 pb-3 border-b border-white/8">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Transform &amp; Align
          </h3>
          <button
            type="button"
            onClick={() =>
              updateNodeProps(node.id, {
                lockAspectRatio: node.lockAspectRatio === false ? true : false,
              })
            }
            className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
              node.lockAspectRatio !== false
                ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                : 'bg-[#1b1f26] border-white/10 text-zinc-400'
            }`}
            title="Lock or unlock aspect ratio when resizing (Shift temporarily flips)"
          >
            {node.lockAspectRatio !== false ? (
              <>
                <Lock className="w-3 h-3" />
                Ratio Locked
              </>
            ) : (
              <>
                <Unlock className="w-3 h-3" />
                Free Resize
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { label: 'X', val: node.x, key: 'x' },
              { label: 'Y', val: node.y, key: 'y' },
              { label: 'W', val: node.width, key: 'width' },
              { label: 'H', val: node.height, key: 'height' },
            ] as const
          ).map((f) => (
            <label
              key={f.key}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#0d0f12] border border-white/10"
            >
              <span className="text-[10px] font-mono text-zinc-500 w-3">{f.label}</span>
              <input
                type="number"
                value={Math.round(f.val)}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  const locked = node.lockAspectRatio !== false;
                  const ratio = node.height > 0 ? node.width / node.height : 1;
                  if (locked && f.key === 'width' && v > 0) {
                    updateNodeTransform(node.id, {
                      width: v,
                      height: Math.max(4, Math.round(v / ratio)),
                    });
                  } else if (locked && f.key === 'height' && v > 0) {
                    updateNodeTransform(node.id, {
                      height: v,
                      width: Math.max(4, Math.round(v * ratio)),
                    });
                  } else {
                    updateNodeTransform(node.id, { [f.key]: v });
                  }
                }}
                className="w-full bg-transparent text-xs font-mono text-zinc-100 outline-none"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => updateNodeTransform(node.id, { flipX: !node.flipX })}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg border text-[10px] ${
              node.flipX
                ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                : 'bg-[#1b1f26] border-white/8 text-zinc-300'
            }`}
            title="Flip Horizontal"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateNodeTransform(node.id, { flipY: !node.flipY })}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg border text-[10px] ${
              node.flipY
                ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                : 'bg-[#1b1f26] border-white/8 text-zinc-300'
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
            className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-zinc-300 text-[10px]"
            title="Rotate 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center px-1.5 rounded-lg bg-[#0d0f12] border border-white/10">
            <input
              type="number"
              value={Math.round(node.rotation)}
              onChange={(e) =>
                updateNodeTransform(node.id, { rotation: Number(e.target.value) })
              }
              className="w-full bg-transparent text-[11px] font-mono text-zinc-200 text-center outline-none"
              title="Rotation degrees"
            />
            <span className="text-[10px] text-zinc-500">°</span>
          </div>
        </div>

        {/* Quick 6-point Artboard Alignment */}
        <div className="grid grid-cols-6 gap-1">
          {(
            [
              { k: 'left', icon: <AlignStartVertical className="w-3.5 h-3.5" />, title: 'Align Left' },
              { k: 'centerX', icon: <AlignCenterVertical className="w-3.5 h-3.5" />, title: 'Center Horizontal' },
              { k: 'right', icon: <AlignEndVertical className="w-3.5 h-3.5" />, title: 'Align Right' },
              { k: 'top', icon: <AlignStartHorizontal className="w-3.5 h-3.5" />, title: 'Align Top' },
              { k: 'centerY', icon: <AlignCenterHorizontal className="w-3.5 h-3.5" />, title: 'Center Vertical' },
              { k: 'bottom', icon: <AlignEndHorizontal className="w-3.5 h-3.5" />, title: 'Align Bottom' },
            ] as const
          ).map((a) => (
            <button
              key={a.k}
              type="button"
              onClick={() => alignLayerToArtboard(node.id, a.k)}
              title={a.title}
              className="flex items-center justify-center py-1.5 rounded bg-[#1b1f26] hover:bg-[#252c37] border border-white/8 text-zinc-300"
            >
              {a.icon}
            </button>
          ))}
        </div>
      </section>

      {/* 2. COLOR & GRADIENT FILL (Shapes, Iconify/SVG Icons, Text) */}
      {canFill && (
        <section className="space-y-3 pb-3 border-b border-white/8">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Color &amp; Gradient
            </h3>
            <div className="flex bg-[#0d0f12] p-0.5 rounded-lg border border-white/8">
              {(['solid', 'gradient'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateLayerGradientFill(node.id, { mode: m })}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize ${
                    fillMode === m ? 'bg-blue-600 text-white' : 'text-zinc-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {fillMode === 'solid' ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <SafeColorInput
                  value={currentFillColor}
                  onChange={setSolidColor}
                  title="Pick solid color"
                />
                <input
                  type="text"
                  value={currentFillColor}
                  onChange={(e) => setSolidColor(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSolidColor(c)}
                    className={`w-6 h-6 rounded border transition-transform hover:scale-110 ${
                      currentFillColor.toLowerCase() === c
                        ? 'border-white ring-2 ring-blue-500'
                        : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] text-zinc-500">Start Color</span>
                  <SafeColorInput
                    value={node.gradientFill?.start ?? '#3b82f6'}
                    onChange={(hex) =>
                      updateLayerGradientFill(node.id, { mode: 'gradient', start: hex })
                    }
                    className="w-full h-8 rounded border border-white/15 bg-transparent cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-zinc-500">End Color</span>
                  <SafeColorInput
                    value={node.gradientFill?.end ?? '#22d3ee'}
                    onChange={(hex) =>
                      updateLayerGradientFill(node.id, { mode: 'gradient', end: hex })
                    }
                    className="w-full h-8 rounded border border-white/15 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                  <span>Gradient Angle</span>
                  <span className="font-mono">{node.gradientFill?.angle ?? 135}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={node.gradientFill?.angle ?? 135}
                  onChange={(e) =>
                    updateLayerGradientFill(node.id, {
                      mode: 'gradient',
                      angle: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_GRADIENTS.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() =>
                      updateLayerGradientFill(node.id, {
                        mode: 'gradient',
                        start: g.start,
                        end: g.end,
                        angle: g.angle,
                      })
                    }
                    className="h-7 rounded-md border border-white/15 hover:scale-105 transition-transform"
                    style={{
                      background: `linear-gradient(${g.angle}deg, ${g.start}, ${g.end})`,
                    }}
                    title={g.name}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. TEXT TYPOGRAPHY (Text layers only) */}
      {isText && (() => {
        const t = node as TextLayerNode;
        return (
          <section className="space-y-2.5 pb-3 border-b border-white/8">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Typography
            </h3>
            <textarea
              rows={2}
              value={t.text}
              onChange={(e) =>
                updateNodeProps<TextLayerNode>(t.id, { text: e.target.value })
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0d0f12] border border-white/10 text-xs text-zinc-100 resize-none outline-none focus:border-blue-500"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={t.fontFamily}
                onChange={(e) =>
                  updateNodeProps<TextLayerNode>(t.id, { fontFamily: e.target.value })
                }
                className="px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs text-zinc-200"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={8}
                max={400}
                value={t.fontSize}
                onChange={(e) =>
                  updateNodeProps<TextLayerNode>(t.id, {
                    fontSize: Math.max(8, Number(e.target.value)),
                  })
                }
                className="px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={t.fontWeight}
                onChange={(e) =>
                  updateNodeProps<TextLayerNode>(t.id, {
                    fontWeight: e.target.value as TextLayerNode['fontWeight'],
                  })
                }
                className="flex-1 px-2 py-1 rounded bg-[#0d0f12] border border-white/10 text-xs text-zinc-200"
              >
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">Semibold</option>
                <option value="700">Bold</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  updateNodeProps<TextLayerNode>(t.id, {
                    fontStyle: t.fontStyle === 'italic' ? 'normal' : 'italic',
                  })
                }
                className={`p-1.5 rounded border ${
                  t.fontStyle === 'italic'
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#0d0f12] border-white/10 text-zinc-400'
                }`}
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              {(['left', 'center', 'right'] as const).map((al) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => updateNodeProps<TextLayerNode>(t.id, { align: al })}
                  className={`p-1.5 rounded border ${
                    t.align === al
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#0d0f12] border-white/10 text-zinc-400'
                  }`}
                >
                  {al === 'left' ? (
                    <AlignLeft className="w-3.5 h-3.5" />
                  ) : al === 'center' ? (
                    <AlignCenter className="w-3.5 h-3.5" />
                  ) : (
                    <AlignRight className="w-3.5 h-3.5" />
                  )}
                </button>
              ))}
            </div>
          </section>
        );
      })()}

      {/* 3b. SHAPE CORNER RADIUS (Rect / Rounded Rect shapes) */}
      {isShape &&
        ((node as ShapeLayerNode).shapeKind === 'rect' ||
          (node as ShapeLayerNode).shapeKind === 'roundedRect') && (
          <section className="space-y-2 pb-3 border-b border-white/8">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span className="font-semibold uppercase tracking-wider">Corner Radius</span>
              <span className="font-mono">{(node as ShapeLayerNode).cornerRadius}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              value={(node as ShapeLayerNode).cornerRadius}
              onChange={(e) =>
                updateNodeProps<ShapeLayerNode>(node.id, {
                  cornerRadius: Number(e.target.value),
                })
              }
              className="w-full studio-slider"
            />
          </section>
        )}

      {/* 4. IMAGE AI & CORNER RADIUS (Images only) */}
      {isImage && (
        <section className="space-y-2.5 pb-3 border-b border-white/8">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Image Tools
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => triggerAITool('remove-bg')}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-[11px] font-semibold text-cyan-300"
            >
              <Eraser className="w-3.5 h-3.5" />
              Remove BG
            </button>
            <button
              type="button"
              onClick={() => triggerAITool('upscale')}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-[11px] font-semibold text-purple-300"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              2× Upscale
            </button>
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
              <span>Corner Radius</span>
              <span className="font-mono">
                {(node as ImageLayerNode).cornerRadius ?? 0}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              value={(node as ImageLayerNode).cornerRadius ?? 0}
              onChange={(e) =>
                updateNodeProps<ImageLayerNode>(node.id, {
                  cornerRadius: Number(e.target.value),
                })
              }
              className="w-full studio-slider"
            />
          </div>
        </section>
      )}

      {/* 5. BORDER / OUTLINE TOGGLE */}
      <section className="space-y-2.5 pb-3 border-b border-white/8">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Border / Outline
          </h3>
          <ToggleSwitch
            label="Toggle Border"
            checked={border.enabled}
            onChange={(enabled) => updateLayerBorder(node.id, { enabled })}
          />
        </div>

        {border.enabled && !isGroup && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-2">
              <SafeColorInput
                value={border.color}
                onChange={(color) => updateLayerBorder(node.id, { color })}
              />
              <div className="flex-1 grid grid-cols-3 gap-1 bg-[#0d0f12] p-0.5 rounded-lg border border-white/10">
                {(['solid', 'dashed', 'dotted'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateLayerBorder(node.id, { style: st })}
                    className={`py-1 rounded text-[10px] capitalize ${
                      border.style === st
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                <span>Thickness</span>
                <span className="font-mono">{border.width}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={32}
                value={border.width}
                onChange={(e) =>
                  updateLayerBorder(node.id, { width: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                <span>Border Radius</span>
                <span className="font-mono">{border.radius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={160}
                value={border.radius}
                onChange={(e) =>
                  updateLayerBorder(node.id, { radius: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </section>

      {/* 6. DROP SHADOW TOGGLE */}
      <section className="space-y-2.5 pb-3 border-b border-white/8">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Drop Shadow
          </h3>
          <ToggleSwitch
            label="Toggle Drop Shadow"
            checked={ds.enabled}
            onChange={(enabled) =>
              applyLayerEffects(node.id, {
                dropShadow: { ...ds, enabled },
              })
            }
          />
        </div>

        {ds.enabled && !isGroup && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <SafeColorInput
                value={ds.color}
                onChange={(color) =>
                  applyLayerEffects(node.id, { dropShadow: { ...ds, color } })
                }
              />
              <div className="flex-1">
                <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                  <span>Opacity</span>
                  <span className="font-mono">{Math.round(ds.alpha * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={ds.alpha}
                  onChange={(e) =>
                    applyLayerEffects(node.id, {
                      dropShadow: { ...ds, alpha: Number(e.target.value) },
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                  <span>Offset X</span>
                  <span className="font-mono">{ds.offsetX}px</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={ds.offsetX}
                  onChange={(e) =>
                    applyLayerEffects(node.id, {
                      dropShadow: { ...ds, offsetX: Number(e.target.value) },
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                  <span>Offset Y</span>
                  <span className="font-mono">{ds.offsetY}px</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={ds.offsetY}
                  onChange={(e) =>
                    applyLayerEffects(node.id, {
                      dropShadow: { ...ds, offsetY: Number(e.target.value) },
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                <span>Blur</span>
                <span className="font-mono">{ds.blur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={ds.blur}
                onChange={(e) =>
                  applyLayerEffects(node.id, {
                    dropShadow: { ...ds, blur: Number(e.target.value) },
                  })
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </section>

      {/* 7. BLEND, OPACITY & FILTERS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Opacity, Blend &amp; FX
          </h3>
          <button
            type="button"
            onClick={() => {
              resetLayerEffects(node.id);
              setLayerOpacity(node.id, 1);
            }}
            className="flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Blend Mode</label>
            <select
              value={node.blendMode}
              onChange={(e) =>
                setLayerBlendMode(node.id, e.target.value as BlendModeType)
              }
              className="w-full px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs text-zinc-200"
            >
              <option value="normal">Normal</option>
              <option value="multiply">Multiply</option>
              <option value="screen">Screen</option>
              <option value="overlay">Overlay</option>
              <option value="darken">Darken</option>
              <option value="lighten">Lighten</option>
            </select>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
              <span>Opacity</span>
              <span className="font-mono">{Math.round(node.opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={node.opacity}
              onChange={(e) => setLayerOpacity(node.id, Number(e.target.value))}
              className="w-full studio-slider mt-2"
            />
          </div>
        </div>

        <div className="space-y-2">
          {(
            [
              { label: 'Brightness', key: 'brightness', min: 0.2, max: 2, step: 0.05, val: node.effects.brightness, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Contrast', key: 'contrast', min: 0.2, max: 2, step: 0.05, val: node.effects.contrast, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Saturation', key: 'saturation', min: 0, max: 2, step: 0.05, val: node.effects.saturation, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Hue Shift', key: 'hue', min: -180, max: 180, step: 5, val: node.effects.hue, fmt: (v: number) => `${v}°` },
              { label: 'Blur', key: 'blur', min: 0, max: 30, step: 1, val: node.effects.blur, fmt: (v: number) => `${v}px` },
            ] as const
          ).map((fx) => (
            <div key={fx.key}>
              <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                <span>{fx.label}</span>
                <span className="font-mono">{fx.fmt(fx.val)}</span>
              </div>
              <input
                type="range"
                min={fx.min}
                max={fx.max}
                step={fx.step}
                value={fx.val}
                onChange={(e) =>
                  applyLayerEffects(node.id, { [fx.key]: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              applyLayerEffects(node.id, { grayscale: !node.effects.grayscale })
            }
            className={`py-1.5 rounded text-[11px] font-medium border ${
              node.effects.grayscale
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#1b1f26] border-white/8 text-zinc-300'
            }`}
          >
            Grayscale
          </button>
          <button
            type="button"
            onClick={() =>
              applyLayerEffects(node.id, { invert: !node.effects.invert })
            }
            className={`py-1.5 rounded text-[11px] font-medium border ${
              node.effects.invert
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#1b1f26] border-white/8 text-zinc-300'
            }`}
          >
            Invert
          </button>
        </div>
      </section>
    </div>
  );
};

