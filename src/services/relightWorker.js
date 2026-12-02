import {
  createLightMaskGenerator,
  defaultLightMaskOptions,
  prepareNormalMapLighting,
  renderPreparedNormalMapLighting,
} from "@xprite/lighter";

let cached = null;

self.addEventListener("message", ({ data: message }) => {
  if (message.type !== "render") return;

  try {
    if (cached?.key !== message.key) {
      cached = null;
      const sprite = {
        width: message.sprite.width,
        height: message.sprite.height,
        data: new Uint8ClampedArray(message.sprite.data),
      };
      const normal = {
        width: message.normal.width,
        height: message.normal.height,
        data: new Uint8ClampedArray(message.normal.data),
      };
      const mask = createLightMaskGenerator(sprite).generate(defaultLightMaskOptions());
      cached = {
        key: message.key,
        lighting: prepareNormalMapLighting(sprite, normal, mask),
      };
    }

    const lit = renderPreparedNormalMapLighting(cached.lighting, message.options);
    self.postMessage(
      {
        type: "result",
        requestId: message.requestId,
        key: message.key,
        width: lit.width,
        height: lit.height,
        data: lit.data.buffer,
      },
      [lit.data.buffer]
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
