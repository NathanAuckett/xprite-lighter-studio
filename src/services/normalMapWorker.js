import { createNormalMapGenerator } from "@xprite/lighter";
import { resizePixelBuffer } from "./imageBuffers.js";

const PREVIEW_MAX_DIMENSION = 512;
const CACHE_MAX_PIXELS = 1_000_000;

let cached = null;

function createPreview(source, options) {
  const previewSource = resizePixelBuffer(source, PREVIEW_MAX_DIMENSION);
  if (previewSource === source) return null;
  const preview = createNormalMapGenerator(previewSource).generate(options);
  copySourceAlpha(preview, previewSource);
  return { width: preview.width, height: preview.height, data: preview.data };
}

function copySourceAlpha(normal, source) {
  for (let index = 3; index < normal.data.length; index += 4) {
    normal.data[index] = source.data[index];
  }
}

self.addEventListener("message", ({ data: message }) => {
  if (message.type !== "generate") return;

  try {
    let source = cached?.cacheKey === message.cacheKey ? cached.source : null;
    if (cached?.cacheKey !== message.cacheKey) cached = null;
    if (!source && message.input) {
      source = {
        width: message.input.width,
        height: message.input.height,
        data: new Uint8ClampedArray(message.input.data),
      };
    }
    if (!source) {
      throw new Error("Normal map worker is missing the source image.");
    }

    const preview = createPreview(source, message.options);
    if (preview) {
      self.postMessage(
        {
          type: "preview",
          requestId: message.requestId,
          width: preview.width,
          height: preview.height,
          data: preview.data.buffer,
        },
        [preview.data.buffer]
      );
    }

    const cacheable = source.width * source.height <= CACHE_MAX_PIXELS;
    const generator =
      cached?.cacheKey === message.cacheKey
        ? cached.generator
        : createNormalMapGenerator(source);
    const normal = generator.generate(message.options);
    copySourceAlpha(normal, source);

    cached = cacheable ? { cacheKey: message.cacheKey, source, generator } : null;
    self.postMessage(
      {
        type: "result",
        requestId: message.requestId,
        cacheKey: message.cacheKey,
        cached: cacheable,
        width: normal.width,
        height: normal.height,
        data: normal.data.buffer,
      },
      [normal.data.buffer]
    );
  } catch (error) {
    cached = null;
    self.postMessage({
      type: "error",
      requestId: message.requestId,
      message: error?.message || String(error),
    });
  }
});
