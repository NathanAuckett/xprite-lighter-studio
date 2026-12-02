export function createRelightWorkerClient() {
  let worker = null;
  let requestId = 0;
  let cachedKey = null;
  let active = null;
  let queued = null;

  function ensureWorker() {
    if (worker) return worker;

    worker = new Worker(new URL("./relightWorker.js", import.meta.url), {
      type: "module",
    });
    worker.addEventListener("message", ({ data }) => {
      if (!active || data.requestId !== active.requestId) return;

      const completed = active;
      active = null;
      if (data.type === "error") {
        cachedKey = null;
        if (!queued) completed.onError?.(new Error(data.message));
      } else {
        cachedKey = data.key;
        completed.onResult?.(data);
      }

      if (queued) {
        const latest = queued;
        queued = null;
        send(latest);
      }
    });
    worker.addEventListener("error", (event) => {
      const failed = active;
      active = null;
      cachedKey = null;
      worker?.terminate();
      worker = null;
      if (queued) {
        const latest = queued;
        queued = null;
        send(latest);
      } else {
        failed?.onError?.(new Error(event.message || "Relight worker failed."));
      }
    });
    return worker;
  }

  function send(job) {
    const currentWorker = ensureWorker();
    const id = ++requestId;
    try {
      const input = job.key === cachedKey ? null : job.getInput();
      const transfer = input ? [input.sprite.data.buffer, input.normal.data.buffer] : [];
      active = { ...job, requestId: id };
      currentWorker.postMessage(
        {
          type: "render",
          requestId: id,
          key: job.key,
          sprite: input
            ? {
                width: input.sprite.width,
                height: input.sprite.height,
                data: input.sprite.data.buffer,
              }
            : null,
          normal: input
            ? {
                width: input.normal.width,
                height: input.normal.height,
                data: input.normal.data.buffer,
              }
            : null,
          options: job.options,
        },
        transfer
      );
    } catch (error) {
      active = null;
      cachedKey = null;
      job.onError?.(error);
    }
  }

  function render(job) {
    if (active) {
      queued = job;
      return;
    }
    send(job);
  }

  function terminate() {
    worker?.terminate();
    worker = null;
    cachedKey = null;
    active = null;
    queued = null;
  }

  return { render, terminate };
}
