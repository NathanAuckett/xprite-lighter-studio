const STORAGE_KEY = "xprite-lighter-studio-state-v1";
const DATABASE_NAME = "xprite-lighter-studio";
const DATABASE_VERSION = 1;

export function createStudioPersistence({
  state,
  getPresetData,
  validatePresetData,
  getPresetDraft,
  onError,
}) {
  let databasePromise = null;
  let saveTimer = null;
  let frameWriteQueue = Promise.resolve();
  let warningShown = false;

  function reportError(action, error) {
    if (warningShown) return;
    warningShown = true;
    onError(`${action}: ${error?.message || error}`);
  }

  function readAppState() {
    const serialized = window.localStorage.getItem(STORAGE_KEY);
    if (!serialized) return null;
    const saved = JSON.parse(serialized);
    if (!saved || typeof saved !== "object" || saved.version !== 1) {
      throw new Error("Saved application settings have an unsupported format.");
    }

    const settings = validatePresetData(saved.settings);
    const viewModes = ["side-by-side", "split", "overlay", "normal", "source"];
    const finite = (value) => typeof value === "number" && Number.isFinite(value);
    if (!Number.isInteger(saved.fps) || saved.fps < 1 || saved.fps > 60) {
      throw new Error("Saved FPS setting is invalid.");
    }
    if (!viewModes.includes(saved.viewMode)) {
      throw new Error("Saved viewport mode is invalid.");
    }
    if (!finite(saved.splitRatio) || saved.splitRatio < 0.02 || saved.splitRatio > 0.98) {
      throw new Error("Saved split position is invalid.");
    }
    if (!finite(saved.zoom) || saved.zoom < 0.05 || saved.zoom > 64) {
      throw new Error("Saved zoom level is invalid.");
    }
    if (!finite(saved.panX) || !finite(saved.panY)) {
      throw new Error("Saved viewport position is invalid.");
    }
    if (typeof saved.roiMode !== "boolean" || typeof saved.showGrid !== "boolean") {
      throw new Error("Saved viewport settings are invalid.");
    }
    if (!Number.isInteger(saved.activeFrameIndex) || saved.activeFrameIndex < 0) {
      throw new Error("Saved animation frame is invalid.");
    }

    let relightPointerPos = null;
    if (saved.relightPointerPos !== null && saved.relightPointerPos !== undefined) {
      const { x, y } = saved.relightPointerPos;
      if (!finite(x) || !finite(y) || x < 0 || y < 0) {
        throw new Error("Saved relight position is invalid.");
      }
      relightPointerPos = { x, y };
    }

    return {
      settings,
      fps: saved.fps,
      viewMode: saved.viewMode,
      splitRatio: saved.splitRatio,
      zoom: saved.zoom,
      panX: saved.panX,
      panY: saved.panY,
      roiMode: saved.roiMode,
      showGrid: saved.showGrid,
      activeFrameIndex: saved.activeFrameIndex,
      relightPointerPos,
      presetDraft: typeof saved.presetDraft === "string" ? saved.presetDraft : null,
    };
  }

  function saveAppState() {
    const saved = {
      version: 1,
      settings: getPresetData(state),
      fps: state.fps,
      viewMode: state.viewMode,
      splitRatio: state.splitRatio,
      zoom: state.zoom,
      panX: state.panX,
      panY: state.panY,
      roiMode: state.roiMode,
      showGrid: state.showGrid,
      activeFrameIndex: state.activeFrameIndex,
      relightPointerPos: state.relight.pointerPos,
      presetDraft: getPresetDraft(),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch (error) {
      reportError("Could not save application settings", error);
    }
  }

  function scheduleAppStateSave() {
    if (saveTimer !== null) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      saveAppState();
    }, 300);
  }

  function openDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("This browser does not support IndexedDB."));
    }
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains("app")) {
            database.createObjectStore("app");
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("Could not open IndexedDB."));
      }).catch((error) => {
        databasePromise = null;
        throw error;
      });
    }
    return databasePromise;
  }

  async function readFrames() {
    const database = await openDatabase();
    const saved = await new Promise((resolve, reject) => {
      const transaction = database.transaction("app", "readonly");
      const request = transaction.objectStore("app").get("frames");
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Could not read saved images."));
    });
    if (!saved) return null;
    if (saved.version !== 1 || !Array.isArray(saved.frames)) {
      throw new Error("Saved images have an unsupported format.");
    }

    return saved.frames.map((frame) => {
      const { width, height, data, baseName } = frame || {};
      const expectedLength = width * height * 4;
      if (
        !Number.isSafeInteger(width) ||
        width <= 0 ||
        !Number.isSafeInteger(height) ||
        height <= 0 ||
        !Number.isSafeInteger(expectedLength) ||
        !ArrayBuffer.isView(data) ||
        data.BYTES_PER_ELEMENT !== 1 ||
        data.length !== expectedLength ||
        typeof baseName !== "string"
      ) {
        throw new Error("A saved image frame is invalid.");
      }
      return {
        sprite: { width, height, data: new Uint8ClampedArray(data) },
        baseName,
        fileHandle: null,
      };
    });
  }

  async function writeFrames(frames) {
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction("app", "readwrite");
      transaction.objectStore("app").put({ version: 1, frames }, "frames");
      transaction.oncomplete = resolve;
      transaction.onerror = () =>
        reject(transaction.error || new Error("Could not save image frames."));
      transaction.onabort = () =>
        reject(transaction.error || new Error("Saving image frames was interrupted."));
    });
  }

  function persistFrames() {
    const frames = state.frames.map((frame) => ({
      width: frame.sprite.width,
      height: frame.sprite.height,
      data: frame.sprite.data,
      baseName: frame.baseName,
    }));
    frameWriteQueue = frameWriteQueue
      .then(() => writeFrames(frames))
      .catch((error) => reportError("Could not save image frames", error));
  }

  function dispose() {
    window.removeEventListener("pagehide", saveAppState);
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveAppState();
  }

  window.addEventListener("pagehide", saveAppState);

  return {
    readAppState,
    saveAppState,
    scheduleAppStateSave,
    readFrames,
    persistFrames,
    reportError,
    dispose,
  };
}
