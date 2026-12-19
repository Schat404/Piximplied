import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import { commitAITransaction, loadSourceAssetBlob } from './logic';

/**
 * Isolated Transactional AI Overlay Modal.
 * - Live canvas underneath remains 100% untouched until user clicks "Apply".
 * - Before/After interactive checkerboard slider compares original vs processed Blob.
 * - On "Cancel / Close": terminates the Web Worker and discards all worker buffers.
 */
export const AITransactionModal: React.FC = () => {
  const activeAI = useSceneStore((s) => s.activeAI);
  const closeAITransaction = useSceneStore((s) => s.closeAITransaction);

  const workerRef = useRef<Worker | null>(null);
  const [status, setStatus] = useState<'idle' | 'running' | 'ready' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('Starting isolated Web Worker…');
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);
  const [afterUrl, setAfterUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultDims, setResultDims] = useState<{ width: number; height: number } | null>(
    null
  );
  const [sliderPos, setSliderPos] = useState(50);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backendUsed, setBackendUsed] = useState<'webgpu' | 'wasm' | null>(null);

  useEffect(() => {
    if (!activeAI) return;

    let cancelled = false;
    let localBeforeUrl: string | null = null;
    let localAfterUrl: string | null = null;

    setStatus('running');
    setProgress(5);
    setErrorMsg(null);
    setResultBlob(null);
    setAfterUrl(null);
    setSliderPos(50);
    setBackendUsed(null);
    setStatusMsg('Loading source asset from IndexedDB…');

    (async () => {
      const sourceBlob = await loadSourceAssetBlob(activeAI.sourceAssetId);
      if (cancelled) return;
      if (!sourceBlob) {
        setStatus('error');
        setErrorMsg('Source asset Blob not found in IndexedDB.');
        return;
      }

      localBeforeUrl = URL.createObjectURL(sourceBlob);
      setBeforeUrl(localBeforeUrl);

      const worker = new Worker(new URL('./ai.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      const reqId = `ai_${Date.now()}`;
      worker.onmessage = (event) => {
        if (cancelled) return;
        const msg = event.data;
        if (msg.id !== reqId) return;

        if (msg.type === 'progress') {
          setProgress(msg.percent);
          setStatusMsg(msg.message);
        } else if (msg.type === 'done') {
          const blob = msg.resultBlob as Blob;
          localAfterUrl = URL.createObjectURL(blob);
          setAfterUrl(localAfterUrl);
          setResultBlob(blob);
          setResultDims({ width: msg.width, height: msg.height });
          setBackendUsed(msg.backend);
          setProgress(100);
          setStatusMsg(`Ready (${msg.width}×${msg.height}px via ${msg.backend})`);
          setStatus('ready');
        } else if (msg.type === 'error') {
          setStatus('error');
          setErrorMsg(msg.message || 'Model inference failed.');
        }
      };

      worker.onerror = (err) => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg(err.message || 'Web Worker crashed during inference.');
      };

      worker.postMessage({
        id: reqId,
        task: activeAI.tool,
        imageBlob: sourceBlob,
      });
    })();

    return () => {
      cancelled = true;
      workerRef.current?.terminate();
      workerRef.current = null;
      if (localBeforeUrl) URL.revokeObjectURL(localBeforeUrl);
      if (localAfterUrl) URL.revokeObjectURL(localAfterUrl);
    };
  }, [activeAI]);

  if (!activeAI) return null;

  const handleCancel = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    closeAITransaction();
  };

  const handleApply = async () => {
    if (!resultBlob || !resultDims) return;
    await commitAITransaction({
      layerId: activeAI.layerId,
      resultBlob,
      width: resultDims.width,
      height: resultDims.height,
      tool: activeAI.tool,
    });
    workerRef.current?.terminate();
    workerRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
      <div className="w-full max-w-3xl rounded-2xl bg-[#14171c] border border-white/12 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/8">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              {activeAI.tool === 'remove-bg'
                ? 'AI Background Remover (briaai/RMBG-1.4)'
                : 'AI 2× Upscaler (swin2SR-classical-sr-x2-64)'}
            </h2>
            {backendUsed && (
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {backendUsed === 'webgpu' ? 'WebGPU' : 'WASM q8'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
            aria-label="Close AI modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Before / After Checkerboard Comparison Viewport */}
        <div className="relative h-[420px] checkerboard-bg flex items-center justify-center overflow-hidden p-6">
          {beforeUrl && (
            <div className="relative w-full h-full max-w-[600px] max-h-[360px] flex items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-transparent">
              {/* After layer (full) */}
              {afterUrl ? (
                <img
                  src={afterUrl}
                  alt="AI processed preview"
                  className="absolute inset-0 w-full h-full object-contain checkerboard-light"
                />
              ) : (
                <img
                  src={beforeUrl}
                  alt="Original preview"
                  className="absolute inset-0 w-full h-full object-contain opacity-65"
                />
              )}

              {/* Before layer clipped by slider */}
              {afterUrl && (
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src={beforeUrl}
                    alt="Original before AI"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}

              {/* Divider handle */}
              {afterUrl && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.9)] pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#0d0f12] border-2 border-cyan-400 flex items-center justify-center shadow-xl">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
                  </div>
                </div>
              )}

              {/* Corner labels */}
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold uppercase tracking-wide text-zinc-200">
                Before
              </span>
              {afterUrl && (
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-cyan-500/90 text-[10px] font-semibold uppercase tracking-wide text-[#0d0f12]">
                  After
                </span>
              )}

              {/* Running overlay */}
              {status === 'running' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px] gap-3 p-6 text-center">
                  <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                  <div className="text-xs font-medium text-zinc-100">{statusMsg}</div>
                  <div className="w-64 h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-zinc-400 max-w-sm">
                    Live canvas remains untouched while running in the isolated worker.
                  </p>
                </div>
              )}

              {/* Error overlay */}
              {status === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 gap-3 p-6 text-center">
                  <AlertCircle className="w-8 h-8 text-red-400" />
                  <div className="text-xs font-semibold text-red-200">
                    Worker could not complete AI model inference
                  </div>
                  <p className="text-[11px] text-zinc-400 max-w-md">{errorMsg}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Comparison Slider Control */}
        {status === 'ready' && afterUrl && (
          <div className="px-6 py-3 bg-[#0f1216] border-t border-white/8 flex items-center gap-3">
            <span className="text-[11px] text-zinc-400 w-12">Before</span>
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              className="flex-1 studio-slider"
            />
            <span className="text-[11px] text-cyan-400 w-12 text-right">After</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-white/8 bg-[#14171c]">
          <span className="text-[11px] text-zinc-500">
            Applying updates only <code className="text-zinc-300">assetId</code> in 1
            undo step.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-lg bg-[#1b1f26] hover:bg-[#252b35] border border-white/10 text-xs font-medium text-zinc-200"
            >
              Cancel / Close
            </button>
            <button
              type="button"
              disabled={status !== 'ready'}
              onClick={handleApply}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-35 text-[#0a0c10] text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Apply to Layer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

