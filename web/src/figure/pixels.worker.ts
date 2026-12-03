/// <reference lib="webworker" />
/**
 * Decodes and cleans icons off the main thread, so taps stay instant while a
 * new outfit loads. The page fetches (Safari won't let a worker fetch some
 * URLs); the worker only decodes and cleans, and returns the pixels.
 */
import { cleanPixels, type Cleaned } from "./pixels";

export interface CleanRequest {
  id: number;
  blob: Blob;
}

export type CleanResponse =
  | ({ id: number; W: number; H: number; buffer: ArrayBuffer } & Cleaned)
  | { id: number; error: string };

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = async (event: MessageEvent<CleanRequest>) => {
  const { id, blob } = event.data;
  try {
    const bitmap = await createImageBitmap(blob);
    const W = bitmap.width;
    const H = bitmap.height;
    const ctx = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No 2D context in worker");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const data = ctx.getImageData(0, 0, W, H);
    const cleaned = cleanPixels(data.data, W, H);
    const response: CleanResponse = { id, W, H, ...cleaned, buffer: data.data.buffer as ArrayBuffer };
    self.postMessage(response, [response.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String((error as Error)?.message ?? error) } satisfies CleanResponse);
  }
};
