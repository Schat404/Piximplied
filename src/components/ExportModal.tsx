import React, { useState } from 'react';
import { Download, Loader2, Sparkles, X } from 'lucide-react';
import { useSceneStore } from '../core/sceneStore';
import {
  ExportFormat,
  ExportProgress,
  exportArtboard,
  triggerBlobDownload,
} from '../core/exportPipeline';
import { requiresTiledExport } from '../core/units';

export const ExportModal: React.FC = () => {
  const show = useSceneStore((s) => s.showExportModal);
  const setShow = useSceneStore((s) => s.setShowExportModal);
  const title = useSceneStore((s) => s.title);
  const artboard = useSceneStore((s) => s.artboard);
  const nodes = useSceneStore((s) => s.nodes);
  const pushToast = useSceneStore((s) => s.pushToast);

  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState(0.94);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);

  if (!show) return null;

  const tiled = requiresTiledExport(artboard);

  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await exportArtboard({
        title,
        artboard,
        nodes,
        format,
        quality,
        onProgress: setProgress,
      });
      triggerBlobDownload(result.blob, result.fileName);
      pushToast(
        `Exported ${result.fileName}${result.tileCount > 1 ? ` (${result.tileCount} tiled chunks)` : ''}`,
        'success'
      );
      setShow(false);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Export failed.',
        'error'
      );
    } finally {
      setExporting(false);
      setProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#14171c] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/8">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Download className="w-4 h-4 text-blue-400" />
            High-DPI Print Export
          </h2>
          <button
            type="button"
            disabled={exporting}
            onClick={() => setShow(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-[#0d0f12] border border-white/8 text-[11px] space-y-1">
            <div className="flex justify-between">
              <span className="text-zinc-400">Physical Size</span>
              <span className="font-mono text-zinc-200">
                {artboard.widthValue} × {artboard.heightValue} {artboard.unit} @{' '}
                {artboard.dpi} DPI
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Exact Target Pixels</span>
              <span className="font-mono text-cyan-300">
                {artboard.targetWidthPx} × {artboard.targetHeightPx} px
              </span>
            </div>
          </div>

          {tiled && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Tiled Chunk Rendering Active</strong>
                <p className="text-amber-200/80 mt-0.5">
                  Canvas exceeds 4096px. Rendering off-screen in 2048px{' '}
                  <code>OffscreenCanvas</code> tiles stitched sequentially for zero RAM
                  spikes.
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] text-zinc-400 block mb-2">File Format</label>
            <div className="grid grid-cols-3 gap-2">
              {(['png', 'jpeg', 'pdf'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`py-2.5 rounded-lg border text-xs font-semibold uppercase transition-colors ${
                    format === fmt
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#1b1f26] border-white/10 text-zinc-300 hover:bg-[#242a34]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          {format === 'jpeg' && (
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>JPEG Quality</span>
                <span className="font-mono">{Math.round(quality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1}
                step={0.02}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          )}

          {progress && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] text-zinc-300">
                <span>{progress.detail}</span>
                <span className="font-mono">{progress.percent}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all duration-200"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/8 bg-[#101318] flex justify-end gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => setShow(false)}
            className="px-4 py-2 rounded-lg bg-[#1b1f26] hover:bg-[#252b35] border border-white/10 text-xs font-medium text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {exporting ? 'Rendering…' : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
};

