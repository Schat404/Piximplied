import React, { useEffect, useRef, useState } from 'react';
import {
  TrackedSceneState,
  commitHistorySnapshot,
  useSceneStore,
} from '../core/sceneStore';

interface SafeColorInputProps {
  value: string;
  onChange: (hex: string) => void;
  className?: string;
  title?: string;
  ariaLabel?: string;
}

/**
 * Safari-safe Color Picker.
 *
 * macOS Safari's native color panel fires `onChange` dozens of times per second
 * while dragging the color wheel. This wrapper:
 * 1. Coalesces updates through `requestAnimationFrame` (max 60 FPS).
 * 2. Pauses `zundo` undo tracking while scrubbing and commits ONE clean undo
 *    snapshot when finished (instead of flooding all 40 history slots!).
 */
export const SafeColorInput: React.FC<SafeColorInputProps> = ({
  value,
  onChange,
  className = 'w-8 h-8 rounded border border-white/15 bg-transparent cursor-pointer',
  title,
  ariaLabel,
}) => {
  const [localColor, setLocalColor] = useState(value);
  const rafRef = useRef<number | null>(null);
  const latestRef = useRef(value);
  const preDragRef = useRef<TrackedSceneState | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalColor(value);
    latestRef.current = value;
  }, [value]);

  const flushCommit = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (preDragRef.current) {
      const snap = preDragRef.current;
      preDragRef.current = null;
      useSceneStore.temporal.getState().resume();
      commitHistorySnapshot(snap);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      flushCommit();
    };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setLocalColor(next);
    latestRef.current = next;

    // Begin atomic undo transaction on first drag event
    if (!preDragRef.current) {
      const s = useSceneStore.getState();
      preDragRef.current = {
        projectId: s.projectId,
        title: s.title,
        artboard: s.artboard,
        nodes: s.nodes,
      };
      useSceneStore.temporal.getState().pause();
    }

    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(flushCommit, 450);

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        onChange(latestRef.current);
      });
    }
  };

  return (
    <input
      type="color"
      value={/^#[0-9a-fA-F]{6}$/.test(localColor) ? localColor : '#38bdf8'}
      onChange={handleChange}
      onBlur={flushCommit}
      title={title}
      aria-label={ariaLabel}
      className={className}
    />
  );
};

