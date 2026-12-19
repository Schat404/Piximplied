import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Search, Sparkles, Upload } from 'lucide-react';
import { useSceneStore } from '../../core/sceneStore';
import { SafeColorInput } from '../../components/SafeColorInput';
import { ShapePanel } from '../shape/Panel';
import {
  SVG_ELEMENTS_CATALOG,
  addSvgElementToScene,
  importImageFileToScene,
  insertSamplePhotoLayer,
} from './logic';
import {
  DEFAULT_ICONIFY_FEATURED,
  ICONIFY_COLLECTIONS,
  fetchAndInsertIconifyIcon,
  getIconifySvgUrl,
  searchIconifyIcons,
} from './iconify';

/**
 * Pure Elements & Asset Browser.
 * Modifying an already-inserted icon/image (color, gradient, border, shadow, FX)
 * happens exclusively in the dedicated `Modify` tab (double-click any layer!).
 */
export const ElementsPanel: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultInsertColor, setDefaultInsertColor] = useState('#38bdf8');
  const [activeTab, setActiveTab] = useState<'iconify' | 'shapes' | 'media' | 'starter'>('iconify');

  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState<string>('all');
  const [icons, setIcons] = useState<string[]>(DEFAULT_ICONIFY_FEATURED);
  const [searching, setSearching] = useState(false);
  const [insertingId, setInsertingId] = useState<string | null>(null);
  const [iconifyError, setIconifyError] = useState<string | null>(null);

  const pushToast = useSceneStore((s) => s.pushToast);

  useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();

    if (!trimmed) {
      setIcons(DEFAULT_ICONIFY_FEATURED);
      setIconifyError(null);
      setSearching(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      setIconifyError(null);
      try {
        const prefix = ICONIFY_COLLECTIONS.find((c) => c.id === collection)?.prefix;
        const results = await searchIconifyIcons(trimmed, prefix, 36);
        if (!cancelled) setIcons(results);
      } catch (err) {
        if (!cancelled) {
          setIconifyError(
            err instanceof Error
              ? err.message
              : 'Could not reach Iconify API. Showing offline starter badges.'
          );
          setIcons([]);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, collection]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      await importImageFileToScene(file);
    }
    e.target.value = '';
  };

  const handleInsertIconify = async (iconId: string) => {
    setInsertingId(iconId);
    try {
      await fetchAndInsertIconifyIcon(iconId, defaultInsertColor);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : `Could not insert "${iconId}"`,
        'error'
      );
    } finally {
      setInsertingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1 bg-[#0d0f12] p-1 rounded-lg border border-white/8">
        {(
          [
            { id: 'iconify', label: 'Iconify' },
            { id: 'shapes', label: 'Shapes' },
            { id: 'media', label: 'Photos' },
            { id: 'starter', label: 'Badges' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-1.5 rounded-md text-[10px] font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'shapes' && <ShapePanel />}

      {activeTab === 'iconify' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 200k+ Iconify icons…"
                className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#0d0f12] border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-500 outline-none"
              />
            </div>
            <SafeColorInput
              value={defaultInsertColor}
              onChange={setDefaultInsertColor}
              title="Default color for newly inserted icons"
              className="w-8 h-8 rounded border border-white/15 bg-transparent cursor-pointer shrink-0"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {ICONIFY_COLLECTIONS.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => setCollection(col.id)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                  collection === col.id
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                    : 'bg-[#1b1f26] border-white/8 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {col.label}
              </button>
            ))}
          </div>

          {searching && (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
              Searching Iconify…
            </div>
          )}

          {iconifyError && !searching && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
              {iconifyError}
            </div>
          )}

          {!searching && (
            <div className="grid grid-cols-4 gap-1.5 max-h-[420px] overflow-y-auto pr-0.5">
              {icons.map((iconId) => {
                const shortName = iconId.split(':')[1] ?? iconId;
                const isLoading = insertingId === iconId;
                return (
                  <button
                    key={iconId}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleInsertIconify(iconId)}
                    title={`Insert ${iconId}`}
                    className="flex flex-col items-center justify-center gap-1 p-2 rounded-lg bg-[#1b1f26] hover:bg-[#252c37] border border-white/8 hover:border-cyan-400/50 transition-all aspect-square"
                  >
                    {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                    ) : (
                      <img
                        src={getIconifySvgUrl(iconId, defaultInsertColor)}
                        alt={shortName}
                        loading="lazy"
                        className="w-6 h-6 object-contain"
                      />
                    )}
                    <span className="text-[9px] text-zinc-400 truncate w-full text-center">
                      {shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <p className="text-[10px] text-zinc-500 leading-relaxed">
            Double-click any placed icon on the canvas to open its dedicated{' '}
            <strong className="text-zinc-300">Modify</strong> inspector (color,
            gradient, border &amp; shadow).
          </p>
        </div>
      )}

      {activeTab === 'media' && (
        <div className="space-y-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 py-3 px-3 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 border border-dashed border-blue-500/50 text-blue-300 text-xs font-medium transition-colors"
          >
            <Upload className="w-4 h-4" />
            Upload PNG, JPG, WebP, or GIF
          </button>
          <button
            type="button"
            onClick={() => insertSamplePhotoLayer()}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 text-zinc-200 text-xs font-medium transition-colors"
          >
            <ImagePlus className="w-4 h-4 text-cyan-400" />
            Insert Sample Photo Layer
          </button>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Double-click any photo on the canvas to open the{' '}
            <strong className="text-zinc-300">Modify</strong> tab for Flip, Border,
            Shadow, Corner Radius, FX &amp; AI tools.
          </p>
        </div>
      )}

      {activeTab === 'starter' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Offline Starter Badges
            </h3>
            <SafeColorInput
              value={defaultInsertColor}
              onChange={setDefaultInsertColor}
              title="Default color for newly inserted badges"
              className="w-6 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SVG_ELEMENTS_CATALOG.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addSvgElementToScene(item, defaultInsertColor)}
                className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg bg-[#1b1f26] hover:bg-[#242a34] border border-white/8 hover:border-cyan-400/50 transition-all"
              >
                <div
                  className="w-8 h-8"
                  style={{ color: defaultInsertColor }}
                  dangerouslySetInnerHTML={{ __html: item.svgMarkup }}
                />
                <span className="text-[10px] text-zinc-300 truncate w-full text-center">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
