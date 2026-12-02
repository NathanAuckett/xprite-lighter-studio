export function createNormalMapWorkerClient() {
  let worker = null;
  let requestId = 0;
  let cachedKey = null;
  let pending = null;

  function terminate() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
    cachedKey = null;
    if (pending) {
      const error = new Error("Normal map generation was cancelled.");
      error.name = "AbortError";
      pending.reject(error);
      pending = null;
    }
  }

  function cancelPending() {
    if (pending) terminate();
  }

  function ensureWorker() {
    if (worker) return worker;

    worker = new Worker(new URL("./normalMapWorker.js", import.meta.url), {
      type: "module",
    });
    worker.addEventListener("message", ({ data }) => {
      if (!pending || data.requestId !== pending.requestId) return;

      if (data.type === "preview") {
        try {
          pending.onPreview?.(data);
        } catch (error) {
          const current = pending;
          pending = null;
          terminate();
          current.reject(error);
        }
        return;
      }

      const current = pending;
      pending = null;
      if (data.type === "error") {
        cachedKey = null;
        current.reject(new Error(data.message));
        return;
      }

      cachedKey = data.cached ? data.cacheKey : null;
      current.resolve({
        width: data.width,
        height: data.height,
        data: new Uint8ClampedArray(data.data),
      });
    });
    worker.addEventListener("error", (event) => {
      const current = pending;
      pending = null;
      terminate();
      current?.reject(new Error(event.message || "Normal map worker failed."));
    });
    return worker;
  }

  function generate(input, options, key, { onPreview, transferInput = true } = {}) {
    if (pending) terminate();
    const activeWorker = ensureWorker();
    const id = ++requestId;
    const includeInput = key !== cachedKey;
    const data = includeInput
      ? transferInput
        ? input.data
        : input.data.slice()
      : null;

    return new Promise((resolve, reject) => {
      pending = { requestId: id, resolve, reject, onPreview };
      try {
        activeWorker.postMessage(
          {
            type: "generate",
            requestId: id,
            cacheKey: key,
            input: includeInput
              ? { width: input.width, height: input.height, data: data.buffer }
              : null,
            options,
          },
          includeInput ? [data.buffer] : []
        );
      } catch (error) {
        pending = null;
        terminate();
        reject(error);
      }
    });
  }

  return { generate, terminate, cancelPending };
}
