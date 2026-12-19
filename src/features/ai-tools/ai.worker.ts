import { env, AutoModel, AutoProcessor, RawImage, pipeline } from '@huggingface/transformers';

// Always load models from Hugging Face Hub in browser; do not look for local filesystem models
env.allowLocalModels = false;
env.useBrowserCache = true;

interface WorkerRequest {
  id: string;
  task: 'remove-bg' | 'upscale';
  imageBlob: Blob;
}

interface WorkerProgress {
  id: string;
  type: 'progress';
  percent: number;
  message: string;
}

interface WorkerSuccess {
  id: string;
  type: 'done';
  resultBlob: Blob;
  width: number;
  height: number;
  backend: 'webgpu' | 'wasm';
  modelId: string;
}

interface WorkerError {
  id: string;
  type: 'error';
  message: string;
}

let cachedBgBackend: 'webgpu' | 'wasm' | null = null;
let cachedBgModel: unknown = null;
let cachedBgProcessor: unknown = null;

async function detectPreferredDevice(): Promise<'webgpu' | 'wasm'> {
  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      const adapter = await (
        navigator as Navigator & { gpu: { requestAdapter: () => Promise<unknown | null> } }
      ).gpu.requestAdapter();
      if (adapter) return 'webgpu';
    } catch {
      // fall through to WASM q8
    }
  }
  return 'wasm';
}

function emitProgress(id: string, percent: number, message: string) {
  const payload: WorkerProgress = { id, type: 'progress', percent, message };
  self.postMessage(payload);
}

async function runRemoveBackground(id: string, blob: Blob): Promise<WorkerSuccess> {
  const modelId = 'briaai/RMBG-1.4';
  const device = cachedBgBackend ?? (await detectPreferredDevice());
  emitProgress(id, 10, `Initializing ${modelId} (${device === 'webgpu' ? 'WebGPU' : 'WASM q8'})…`);

  // Attempt preferred device first; automatically fall back to WASM q8 if WebGPU fails
  let activeDevice: 'webgpu' | 'wasm' = device;
  if (!cachedBgModel || !cachedBgProcessor) {
    try {
      cachedBgModel = await AutoModel.from_pretrained(modelId, {
        device: activeDevice,
        dtype: activeDevice === 'wasm' ? 'q8' : 'fp32',
        progress_callback: (p: { progress?: number; status?: string }) => {
          if (typeof p.progress === 'number') {
            emitProgress(
              id,
              Math.min(60, Math.round(10 + p.progress * 0.5)),
              `Loading model weights (${Math.round(p.progress)}%)…`
            );
          }
        },
      });
      cachedBgProcessor = await AutoProcessor.from_pretrained(modelId);
      cachedBgBackend = activeDevice;
    } catch (err) {
      if (activeDevice === 'webgpu') {
        activeDevice = 'wasm';
        emitProgress(id, 15, 'WebGPU unavailable — falling back to WASM q8…');
        cachedBgModel = await AutoModel.from_pretrained(modelId, {
          device: 'wasm',
          dtype: 'q8',
        });
        cachedBgProcessor = await AutoProcessor.from_pretrained(modelId);
        cachedBgBackend = 'wasm';
      } else {
        throw err;
      }
    }
  }

  emitProgress(id, 70, 'Running foreground segmentation…');
  const url = URL.createObjectURL(blob);
  const image = await RawImage.fromURL(url);
  URL.revokeObjectURL(url);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const processor = cachedBgProcessor as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const model = cachedBgModel as any;

  const { pixel_values } = await processor(image);
  const { output } = await model({ input: pixel_values });

  emitProgress(id, 88, 'Applying transparent alpha mask…');
  const mask = await RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(
    image.width,
    image.height
  );

  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d')!;
  const srcRgba = image.rgba();
  const imgData = new ImageData(
    new Uint8ClampedArray(srcRgba.data),
    image.width,
    image.height
  );

  for (let i = 0; i < mask.data.length; i++) {
    imgData.data[i * 4 + 3] = mask.data[i];
  }
  ctx.putImageData(imgData, 0, 0);

  const resultBlob = await canvas.convertToBlob({ type: 'image/png' });
  return {
    id,
    type: 'done',
    resultBlob,
    width: image.width,
    height: image.height,
    backend: activeDevice,
    modelId,
  };
}

async function runUpscale(id: string, blob: Blob): Promise<WorkerSuccess> {
  const modelId = 'Xenova/swin2SR-classical-sr-x2-64';
  let activeDevice: 'webgpu' | 'wasm' = await detectPreferredDevice();
  emitProgress(id, 12, `Initializing ${modelId} (${activeDevice === 'webgpu' ? 'WebGPU' : 'WASM q8'})…`);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let upscaler: any;
  try {
    upscaler = await pipeline('image-to-image', modelId, {
      device: activeDevice,
      dtype: activeDevice === 'wasm' ? 'q8' : 'fp32',
    });
  } catch (err) {
    if (activeDevice === 'webgpu') {
      activeDevice = 'wasm';
      emitProgress(id, 20, 'WebGPU unavailable — falling back to WASM q8…');
      upscaler = await pipeline('image-to-image', modelId, {
        device: 'wasm',
        dtype: 'q8',
      });
    } else {
      throw err;
    }
  }

  emitProgress(id, 62, 'Running 2× super-resolution inference…');
  const url = URL.createObjectURL(blob);
  const inputImage = await RawImage.fromURL(url);
  URL.revokeObjectURL(url);

  const output = (await upscaler(inputImage)) as RawImage;

  emitProgress(id, 90, 'Encoding upscaled transparent PNG…');
  const canvas = new OffscreenCanvas(output.width, output.height);
  const ctx = canvas.getContext('2d')!;
  const rgba = output.rgba();
  const imgData = new ImageData(
    new Uint8ClampedArray(rgba.data),
    output.width,
    output.height
  );
  ctx.putImageData(imgData, 0, 0);

  const resultBlob = await canvas.convertToBlob({ type: 'image/png' });
  return {
    id,
    type: 'done',
    resultBlob,
    width: output.width,
    height: output.height,
    backend: activeDevice,
    modelId,
  };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, task, imageBlob } = event.data;
  try {
    const result =
      task === 'remove-bg'
        ? await runRemoveBackground(id, imageBlob)
        : await runUpscale(id, imageBlob);
    self.postMessage(result);
  } catch (err) {
    const payload: WorkerError = {
      id,
      type: 'error',
      message: err instanceof Error ? err.message : 'AI inference worker failed.',
    };
    self.postMessage(payload);
  }
};

