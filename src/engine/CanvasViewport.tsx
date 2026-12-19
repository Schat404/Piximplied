import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  TrackedSceneState,
  commitHistorySnapshot,
  useSceneStore,
} from '../core/sceneStore';
import { calculateSnap } from '../core/snapping';
import { BrushStroke, DEFAULT_LAYER_EFFECTS, SceneNode } from '../core/types';
import { PixiStage } from './PixiStage';
import { SelectionQuickBar } from '../components/SelectionQuickBar';

type HandleKind =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate';

interface DragSession {
  kind: HandleKind;
  nodeId: string;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  origRot: number;
  didMutate: boolean;
  preDragSnapshot: TrackedSceneState;
}

export const CanvasViewport: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const artboard = useSceneStore((s) => s.artboard);
  const nodes = useSceneStore((s) => s.nodes);
  const selectedIds = useSceneStore((s) => s.selectedIds);
  const zoom = useSceneStore((s) => s.zoom);
  const panX = useSceneStore((s) => s.panX);
  const panY = useSceneStore((s) => s.panY);
  const activeGuides = useSceneStore((s) => s.activeGuides);
  const snappingEnabled = useSceneStore((s) => s.snappingEnabled);
  const activeTool = useSceneStore((s) => s.activeTool);
  const brushColor = useSceneStore((s) => s.brushColor);
  const brushSize = useSceneStore((s) => s.brushSize);
  const brushOpacity = useSceneStore((s) => s.brushOpacity);
  const brushEraser = useSceneStore((s) => s.brushEraser);

  const [fitScale, setFitScale] = useState(0.5);
  const [liveStroke, setLiveStroke] = useState<number[] | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const strokeRef = useRef<number[]>([]);
  const isPanningRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number } | null>(null);

  // Compute responsive Fit Scale so the entire artboard sits comfortably inside viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateFit = () => {
      const pad = 96;
      const availW = Math.max(120, el.clientWidth - pad);
      const availH = Math.max(120, el.clientHeight - pad);
      const sx = availW / artboard.worldWidth;
      const sy = availH / artboard.worldHeight;
      setFitScale(Math.max(0.05, Math.min(sx, sy)));
    };

    updateFit();
    const ro = new ResizeObserver(updateFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [artboard.worldWidth, artboard.worldHeight]);

  const effectiveScale = fitScale * zoom;
  const displayW = artboard.worldWidth * effectiveScale;
  const displayH = artboard.worldHeight * effectiveScale;

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const el = viewportRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2 + panX;
      const centerY = rect.top + rect.height / 2 + panY;
      const worldX = (clientX - centerX) / effectiveScale + artboard.worldWidth / 2;
      const worldY = (clientY - centerY) / effectiveScale + artboard.worldHeight / 2;
      return { x: worldX, y: worldY };
    },
    [effectiveScale, panX, panY, artboard.worldWidth, artboard.worldHeight]
  );

  // Keyboard shortcuts: Undo/Redo, Delete, Escape, Arrow nudges
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const store = useSceneStore.getState();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) useSceneStore.temporal.getState().redo();
        else useSceneStore.temporal.getState().undo();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedIds.length > 0) {
          e.preventDefault();
          store.removeNodes(store.selectedIds);
        }
        return;
      }
      if (e.key === 'Escape') {
        store.clearSelection();
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        if (store.selectedIds.length === 1) {
          const node = store.nodes.find((n) => n.id === store.selectedIds[0]);
          if (node) {
            e.preventDefault();
            store.updateNodeTransform(node.id, {
              x:
                node.x +
                (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
              y:
                node.y +
                (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0),
            });
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mouse wheel zoom with Ctrl/Cmd or Alt
  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = -e.deltaY * 0.002;
      useSceneStore.getState().setZoom(zoom + delta);
    } else if (Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) > 0) {
      useSceneStore.getState().setPan(panX - e.deltaX * 0.7, panY - e.deltaY * 0.7);
    }
  };

  // Global pointer move / up for smooth dragging, resizing, rotating, snapping & brushing
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (isPanningRef.current) {
        const p = isPanningRef.current;
        useSceneStore
          .getState()
          .setPan(p.origPanX + (e.clientX - p.startX), p.origPanY + (e.clientY - p.startY));
        return;
      }

      if (strokeRef.current.length > 0 && activeTool === 'draw') {
        const pt = clientToWorld(e.clientX, e.clientY);
        strokeRef.current.push(pt.x, pt.y);
        setLiveStroke([...strokeRef.current]);
        return;
      }

      const drag = dragRef.current;
      if (!drag) return;
      drag.didMutate = true;

      const store = useSceneStore.getState();
      const dx = (e.clientX - drag.startClientX) / effectiveScale;
      const dy = (e.clientY - drag.startClientY) / effectiveScale;

      if (drag.kind === 'move') {
        const rawX = drag.origX + dx;
        const rawY = drag.origY + dy;

        if (snappingEnabled) {
          const target = store.nodes.find((n) => n.id === drag.nodeId);
          const exclude = [drag.nodeId];
          if (target?.type === 'group') {
            exclude.push(...target.childIds);
          }
          const snap = calculateSnap({
            moving: { x: rawX, y: rawY, width: drag.origW, height: drag.origH },
            artboardWidth: artboard.worldWidth,
            artboardHeight: artboard.worldHeight,
            siblings: store.nodes,
            excludeIds: exclude,
            threshold: Math.max(6, 10 / effectiveScale),
          });
          store.updateNodeTransform(drag.nodeId, { x: snap.x, y: snap.y });
          store.setActiveGuides(snap.guides);
        } else {
          store.updateNodeTransform(drag.nodeId, { x: rawX, y: rawY });
          store.setActiveGuides([]);
        }
      } else if (drag.kind === 'rotate') {
        const worldPt = clientToWorld(e.clientX, e.clientY);
        const cx = drag.origX + drag.origW / 2;
        const cy = drag.origY + drag.origH / 2;
        const angleRad = Math.atan2(worldPt.y - cy, worldPt.x - cx);
        let deg = (angleRad * 180) / Math.PI + 90;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        store.updateNodeTransform(drag.nodeId, { rotation: Math.round(deg) });
      } else {
        const target = store.nodes.find((n) => n.id === drag.nodeId);
        // Aspect ratio is locked by default unless explicitly unlocked (Shift temporarily inverts)
        const baseLocked = target?.lockAspectRatio !== false;
        const keepRatio = e.shiftKey ? !baseLocked : baseLocked;
        const aspect = drag.origH > 0 ? drag.origW / drag.origH : 1;

        let nextX = drag.origX;
        let nextY = drag.origY;
        let nextW = drag.origW;
        let nextH = drag.origH;

        const hasE = drag.kind.includes('e');
        const hasW = drag.kind.includes('w');
        const hasS = drag.kind.includes('s');
        const hasN = drag.kind.includes('n');

        if (keepRatio) {
          if (hasE || hasW) {
            const rawW = Math.max(12, hasE ? drag.origW + dx : drag.origW - dx);
            const rawH = Math.max(12, rawW / aspect);
            if (hasW) nextX = drag.origX + (drag.origW - rawW);
            if (hasN) nextY = drag.origY + (drag.origH - rawH);
            else if (!hasS) nextY = drag.origY + (drag.origH - rawH) / 2;
            nextW = rawW;
            nextH = rawH;
          } else {
            const rawH = Math.max(12, hasS ? drag.origH + dy : drag.origH - dy);
            const rawW = Math.max(12, rawH * aspect);
            if (hasN) nextY = drag.origY + (drag.origH - rawH);
            nextX = drag.origX + (drag.origW - rawW) / 2;
            nextW = rawW;
            nextH = rawH;
          }
        } else {
          if (hasE) nextW = Math.max(12, drag.origW + dx);
          if (hasS) nextH = Math.max(12, drag.origH + dy);
          if (hasW) {
            const w = Math.max(12, drag.origW - dx);
            nextX = drag.origX + (drag.origW - w);
            nextW = w;
          }
          if (hasN) {
            const h = Math.max(12, drag.origH - dy);
            nextY = drag.origY + (drag.origH - h);
            nextH = h;
          }
        }

        store.updateNodeTransform(drag.nodeId, {
          x: nextX,
          y: nextY,
          width: nextW,
          height: nextH,
        });
      }
    };

    const onPointerUp = () => {
      if (isPanningRef.current) {
        isPanningRef.current = null;
      }

      if (strokeRef.current.length >= 4 && activeTool === 'draw') {
        const pts = strokeRef.current;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          minX = Math.min(minX, pts[i]);
          minY = Math.min(minY, pts[i + 1]);
          maxX = Math.max(maxX, pts[i]);
          maxY = Math.max(maxY, pts[i + 1]);
        }
        const pad = Math.max(8, brushSize);
        const bx = minX - pad;
        const by = minY - pad;
        const bw = Math.max(24, maxX - minX + pad * 2);
        const bh = Math.max(24, maxY - minY + pad * 2);
        const localPoints = pts.map((v, idx) => (idx % 2 === 0 ? v - bx : v - by));

        const stroke: BrushStroke = {
          id: `stroke_${crypto.randomUUID()}`,
          points: localPoints,
          color: brushColor,
          size: brushSize,
          opacity: brushOpacity,
          isEraser: brushEraser,
        };

        useSceneStore.getState().addNode({
          id: '',
          name: brushEraser ? 'Eraser Stroke' : 'Brush Stroke',
          type: 'brush',
          x: bx,
          y: by,
          width: bw,
          height: bh,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'normal',
          effects: DEFAULT_LAYER_EFFECTS,
          strokes: [stroke],
        });
        strokeRef.current = [];
        setLiveStroke(null);
      }

      if (dragRef.current) {
        const finished = dragRef.current;
        dragRef.current = null;
        useSceneStore.temporal.getState().resume();
        if (finished.didMutate) {
          commitHistorySnapshot(finished.preDragSnapshot);
        }
        useSceneStore.getState().setActiveGuides([]);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    effectiveScale,
    snappingEnabled,
    artboard.worldWidth,
    artboard.worldHeight,
    activeTool,
    brushColor,
    brushSize,
    brushOpacity,
    brushEraser,
    clientToWorld,
  ]);

  const startDrag = (e: React.PointerEvent, node: SceneNode, kind: HandleKind) => {
    e.stopPropagation();
    if (node.locked) return;
    if (e.shiftKey) {
      useSceneStore.getState().toggleSelectNode(node.id);
      return;
    }
    if (!selectedIds.includes(node.id)) {
      useSceneStore.getState().selectNodes([node.id]);
    }
    const state = useSceneStore.getState();
    const preDragSnapshot: TrackedSceneState = {
      projectId: state.projectId,
      title: state.title,
      artboard: state.artboard,
      nodes: state.nodes,
    };
    useSceneStore.temporal.getState().pause();

    dragRef.current = {
      kind,
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      origW: node.width,
      origH: node.height,
      origRot: node.rotation,
      didMutate: false,
      preDragSnapshot,
    };
  };

  const onArtboardPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1) {
      isPanningRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origPanX: panX,
        origPanY: panY,
      };
      return;
    }
    if (activeTool === 'draw') {
      e.stopPropagation();
      const pt = clientToWorld(e.clientX, e.clientY);
      strokeRef.current = [pt.x, pt.y];
      setLiveStroke([pt.x, pt.y]);
      return;
    }
    useSceneStore.getState().clearSelection();
  };

  const onArtboardDoubleClick = (e: React.MouseEvent) => {
    // Only navigate to Background tab when double-clicking empty artboard space
    if (e.target === e.currentTarget) {
      useSceneStore.getState().clearSelection();
      useSceneStore.getState().setActiveTool('bg');
    }
  };

  const bg = artboard.background;
  const artboardBgStyle: React.CSSProperties =
    bg.mode === 'solid'
      ? { backgroundColor: bg.color }
      : bg.mode === 'gradient'
      ? {
          backgroundImage: `linear-gradient(${bg.gradientAngle}deg, ${bg.gradientStart}, ${bg.gradientEnd})`,
        }
      : {};

  const selectedNode =
    selectedIds.length === 1
      ? nodes.find((n) => n.id === selectedIds[0])
      : undefined;

  // Ordered interactive hit-targets (groups on top so users can drag grouped bounds cleanly)
  const sortedHitNodes = [...nodes]
    .filter((n) => n.visible)
    .sort((a, b) => {
      if (a.type === 'group' && b.type !== 'group') return 1;
      if (b.type === 'group' && a.type !== 'group') return -1;
      return a.zIndex - b.zIndex;
    });

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={(e) => {
        if (e.target === viewportRef.current) {
          if (e.button === 1) {
            isPanningRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origPanX: panX,
              origPanY: panY,
            };
          } else {
            useSceneStore.getState().clearSelection();
          }
        }
      }}
      className="relative flex-1 overflow-hidden bg-[#0a0c10] flex items-center justify-center"
      style={{
        backgroundImage:
          'radial-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      {/* Floating Canva-style Contextual Quick Bar for selected image/element/shape/text */}
      <SelectionQuickBar />

      {/* Centered scaled Artboard Frame (pure CSS background = 0 WebGL VRAM!) */}
      <div
        id="artboard-stage-frame"
        onPointerDown={onArtboardPointerDown}
        onDoubleClick={onArtboardDoubleClick}
        className={`relative shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-white/15 ${
          artboard.background.mode === 'transparent' ? 'checkerboard-light' : ''
        } ${activeTool === 'draw' ? 'cursor-crosshair' : 'cursor-default'}`}
        style={{
          width: displayW,
          height: displayH,
          transform: `translate(${panX}px, ${panY}px)`,
          transition: dragRef.current ? 'none' : undefined,
          ...artboardBgStyle,
        }}
      >
        {/* Reactive PixiJS v8 WebGL Stage */}
        <PixiStage width={artboard.worldWidth} height={artboard.worldHeight} />

        {/* Live Brush Preview SVG Overlay */}
        {liveStroke && liveStroke.length >= 4 && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox={`0 0 ${artboard.worldWidth} ${artboard.worldHeight}`}
          >
            <polyline
              points={liveStroke
                .reduce<string[]>((acc, val, idx, arr) => {
                  if (idx % 2 === 0 && idx + 1 < arr.length) {
                    acc.push(`${val},${arr[idx + 1]}`);
                  }
                  return acc;
                }, [])
                .join(' ')}
              fill="none"
              stroke={brushEraser ? '#ffffff' : brushColor}
              strokeWidth={brushSize}
              strokeOpacity={brushOpacity}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}

        {/* Transparent Interactive Hit-Boxes (Dispatch strictly to Zustand store) */}
        {activeTool !== 'draw' &&
          sortedHitNodes.map((node) => {
            const isSelected = selectedIds.includes(node.id);
            return (
              <div
                key={node.id}
                data-layer-id={node.id}
                onPointerDown={(e) => startDrag(e, node, 'move')}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  const store = useSceneStore.getState();
                  store.selectNodes([node.id]);
                  store.setActiveTool('modify');
                }}
                style={{
                  position: 'absolute',
                  left: node.x * effectiveScale,
                  top: node.y * effectiveScale,
                  width: node.width * effectiveScale,
                  height: node.height * effectiveScale,
                  transform: `rotate(${node.rotation}deg)`,
                  transformOrigin: 'center center',
                  cursor: node.locked ? 'not-allowed' : 'move',
                }}
                className={`${
                  isSelected
                    ? node.type === 'group'
                      ? 'ring-2 ring-amber-400/90'
                      : 'ring-2 ring-blue-500'
                    : 'hover:ring-1 hover:ring-blue-400/60'
                }`}
              />
            );
          })}

        {/* Single-selection Transform Handles (8 resize points + Rotate) */}
        {activeTool !== 'draw' && selectedNode && !selectedNode.locked && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: selectedNode.x * effectiveScale,
              top: selectedNode.y * effectiveScale,
              width: selectedNode.width * effectiveScale,
              height: selectedNode.height * effectiveScale,
              transform: `rotate(${selectedNode.rotation}deg)`,
              transformOrigin: 'center center',
            }}
          >
            {/* Group Badge */}
            {selectedNode.type === 'group' && (
              <div className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-amber-500 text-[#0d0f12] text-[10px] font-semibold tracking-wide whitespace-nowrap">
                GROUP (Move &amp; Resize Only)
              </div>
            )}

            {/* Rotation Handle */}
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-auto">
              <button
                type="button"
                aria-label="Rotate layer"
                onPointerDown={(e) => startDrag(e, selectedNode, 'rotate')}
                className="w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-500 shadow cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
              />
              <div className="w-px h-3.5 bg-blue-500" />
            </div>

            {(
              [
                { k: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                { k: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                { k: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                { k: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
                { k: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                { k: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                { k: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                { k: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
              ] as const
            ).map(({ k, cls }) => (
              <div
                key={k}
                onPointerDown={(e) => startDrag(e, selectedNode, k)}
                className={`absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-[2px] shadow pointer-events-auto hover:scale-125 transition-transform ${cls}`}
              />
            ))}
          </div>
        )}

        {/* 9-Point Magnetic Snapping Guide Lines */}
        {activeGuides.map((g, i) =>
          g.axis === 'x' ? (
            <div
              key={`gx-${i}`}
              className="absolute top-0 bottom-0 pointer-events-none z-30"
              style={{
                left: g.position * effectiveScale,
                width: 1,
                backgroundColor: g.kind === 'artboard' ? '#22d3ee' : '#f472b6',
                boxShadow:
                  g.kind === 'artboard'
                    ? '0 0 6px rgba(34,211,238,0.85)'
                    : '0 0 6px rgba(244,114,182,0.85)',
              }}
            />
          ) : (
            <div
              key={`gy-${i}`}
              className="absolute left-0 right-0 pointer-events-none z-30"
              style={{
                top: g.position * effectiveScale,
                height: 1,
                backgroundColor: g.kind === 'artboard' ? '#22d3ee' : '#f472b6',
                boxShadow:
                  g.kind === 'artboard'
                    ? '0 0 6px rgba(34,211,238,0.85)'
                    : '0 0 6px rgba(244,114,182,0.85)',
              }}
            />
          )
        )}

        {/* Subtle Dimension Label Below Artboard */}
        <div className="absolute -bottom-7 left-0 right-0 flex justify-center pointer-events-none">
          <span className="text-[11px] font-mono text-zinc-400 bg-[#0a0c10]/80 px-2 py-0.5 rounded border border-white/5">
            {artboard.targetWidthPx} × {artboard.targetHeightPx} px
            {artboard.exportScale > 1.001
              ? ` (Live proxy ${artboard.worldWidth}×${artboard.worldHeight}px)`
              : ''}
          </span>
        </div>
      </div>
    </div>
  );
};

