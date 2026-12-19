import { useEffect } from 'react';
import { AUTOSAVE_DEBOUNCE_MS } from './types';
import { saveSceneProject } from './db';
import { useSceneStore } from './sceneStore';

/**
 * 1.5s debounced lightweight JSON autosave hook.
 * NEVER writes binary image/GIF Blobs — only assetId references, coordinates, and effect params.
 */
export function useAutosave() {
  useEffect(() => {
    let timer: number | undefined;

    const unsubscribe = useSceneStore.subscribe((state, prev) => {
      const sceneChanged =
        state.nodes !== prev.nodes ||
        state.artboard !== prev.artboard ||
        state.title !== prev.title;

      if (!sceneChanged) return;

      if (timer) window.clearTimeout(timer);
      useSceneStore.getState().setSaveStatus('saving');

      timer = window.setTimeout(async () => {
        const doc = useSceneStore.getState().getSceneDocument();
        await saveSceneProject(doc);
        useSceneStore.getState().setSaveStatus('saved', Date.now());
      }, AUTOSAVE_DEBOUNCE_MS);
    });

    return () => {
      if (timer) window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);
}

