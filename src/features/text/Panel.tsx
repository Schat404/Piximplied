import React from 'react';
import { AlignCenter, AlignLeft, AlignRight, Italic } from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import { TextLayerNode } from '../../core/types';
import { FONT_FAMILIES, addTextPresetToScene } from './logic';

export const TextPanel: React.FC = () => {
  const nodes = useSceneStore((s) => s.nodes);
  const selectedIds = useSceneStore((s) => s.selectedIds);
  const updateNodeProps = useSceneStore((s) => s.updateNodeProps);

  const selectedText =
    selectedIds.length === 1
      ? (nodes.find((n) => n.id === selectedIds[0] && n.type === 'text') as
          | TextLayerNode
          | undefined)
      : undefined;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
          Add Typography
        </h3>
        <button
          type="button"
          onClick={() => addTextPresetToScene('heading')}
          className="w-full text-left px-3 py-3 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-lg font-bold text-zinc-100 transition-colors"
        >
          Add a Heading
        </button>
        <button
          type="button"
          onClick={() => addTextPresetToScene('subheading')}
          className="w-full text-left px-3 py-2.5 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-sm font-semibold font-serif text-zinc-200 transition-colors"
        >
          Add a subheading
        </button>
        <button
          type="button"
          onClick={() => addTextPresetToScene('body')}
          className="w-full text-left px-3 py-2 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-xs text-zinc-300 transition-colors"
        >
          Add a little bit of body text
        </button>
        <button
          type="button"
          onClick={() => addTextPresetToScene('badge')}
          className="w-full text-left px-3 py-2 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-xs font-mono font-bold tracking-widest text-cyan-400 transition-colors"
        >
          NEW RELEASE
        </button>
      </div>

      {selectedText && (
        <div className="pt-4 border-t border-white/8 space-y-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Text Inspector
          </h3>

          <textarea
            rows={3}
            value={selectedText.text}
            onChange={(e) =>
              updateNodeProps<TextLayerNode>(selectedText.id, { text: e.target.value })
            }
            className="w-full px-2.5 py-2 rounded-lg bg-[#0d0f12] border border-white/10 text-xs text-zinc-100 focus:border-blue-500 outline-none resize-none"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedText.fontFamily}
              onChange={(e) =>
                updateNodeProps<TextLayerNode>(selectedText.id, {
                  fontFamily: e.target.value,
                })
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
              value={selectedText.fontSize}
              onChange={(e) =>
                updateNodeProps<TextLayerNode>(selectedText.id, {
                  fontSize: Math.max(8, Number(e.target.value)),
                })
              }
              className="px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs font-mono text-zinc-200"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="color"
              value={selectedText.color}
              onChange={(e) =>
                updateNodeProps<TextLayerNode>(selectedText.id, { color: e.target.value })
              }
              className="w-8 h-8 rounded border border-white/15 bg-transparent cursor-pointer"
            />

            <select
              value={selectedText.fontWeight}
              onChange={(e) =>
                updateNodeProps<TextLayerNode>(selectedText.id, {
                  fontWeight: e.target.value as TextLayerNode['fontWeight'],
                })
              }
              className="flex-1 px-2 py-1.5 rounded bg-[#0d0f12] border border-white/10 text-xs text-zinc-200"
            >
              <option value="400">Regular</option>
              <option value="500">Medium</option>
              <option value="600">Semibold</option>
              <option value="700">Bold</option>
            </select>

            <button
              type="button"
              onClick={() =>
                updateNodeProps<TextLayerNode>(selectedText.id, {
                  fontStyle: selectedText.fontStyle === 'italic' ? 'normal' : 'italic',
                })
              }
              className={`p-1.5 rounded border ${
                selectedText.fontStyle === 'italic'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#0d0f12] border-white/10 text-zinc-400'
              }`}
              title="Italic"
            >
              <Italic className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 bg-[#0d0f12] p-1 rounded-lg border border-white/10">
            {(
              [
                { k: 'left', icon: <AlignLeft className="w-4 h-4" /> },
                { k: 'center', icon: <AlignCenter className="w-4 h-4" /> },
                { k: 'right', icon: <AlignRight className="w-4 h-4" /> },
              ] as const
            ).map(({ k, icon }) => (
              <button
                key={k}
                type="button"
                onClick={() =>
                  updateNodeProps<TextLayerNode>(selectedText.id, { align: k })
                }
                className={`flex justify-center py-1 rounded ${
                  selectedText.align === k
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {icon}
              </button>
            ))}
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
              <span>Letter Spacing</span>
              <span className="font-mono">{selectedText.letterSpacing}px</span>
            </div>
            <input
              type="range"
              min={-4}
              max={24}
              value={selectedText.letterSpacing}
              onChange={(e) =>
                updateNodeProps<TextLayerNode>(selectedText.id, {
                  letterSpacing: Number(e.target.value),
                })
              }
              className="w-full studio-slider"
            />
          </div>
        </div>
      )}
    </div>
  );
};

