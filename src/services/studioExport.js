import { createZipBlob } from "./zip.js";

export function createStudioExporter({
  state,
  ensureAllFramesGenerated,
  recomputeNormalMap,
  stopPlayback,
  writeBufferToCanvas,
  setComputeStatus,
  showError,
}) {
  async function frameNormalToPngBlob(frame) {
    const canvas = document.createElement("canvas");
    writeBufferToCanvas(frame.normal, canvas);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function exportNormalMaps(mode = "current") {
    if (!state.sprite || state.frames.length === 0) return;

    if (mode === "current") {
      if (!state.normalIsFull) {
        const generated = await recomputeNormalMap({ forceFull: true });
        if (!generated || !state.normalIsFull) return;
      }
      const activeFrame = state.frames[state.activeFrameIndex];
      const blob = await frameNormalToPngBlob(activeFrame);
      if (!blob) {
        showError("Failed to encode normal map PNG.");
        return;
      }

      const suggestedName = `${state.sourceFileName}_normal.png`;
      if (typeof window.showSaveFilePicker === "function") {
        try {
          const pickerOptions = {
            suggestedName,
            types: [{ description: "PNG Image", accept: { "image/png": [".png"] } }],
          };
          if (state.sourceFileHandle) pickerOptions.startIn = state.sourceFileHandle;
          const handle = await window.showSaveFilePicker(pickerOptions);
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          state.sourceFileHandle = handle;
          activeFrame.fileHandle = handle;
          return;
        } catch (error) {
          if (error?.name === "AbortError") return;
        }
      }

      triggerBlobDownload(blob, suggestedName);
      return;
    }

    if (mode !== "all-indexed" && mode !== "all-original") {
      throw new Error(`Unsupported normal-map export mode: ${mode}`);
    }

    if (state.isPlaying) stopPlayback();
    const generated = await ensureAllFramesGenerated();
    if (!generated) return;

    const usedNames = new Set();
    const getUniqueFileName = (frame, index) => {
      const base = mode === "all-indexed" ? `${frame.baseName}_n${index}` : frame.baseName;
      let candidate = `${base}.png`;
      let suffix = 2;
      while (usedNames.has(candidate.toLowerCase())) {
        candidate = `${base}_${suffix}.png`;
        suffix++;
      }
      usedNames.add(candidate.toLowerCase());
      return candidate;
    };

    if (typeof window.showDirectoryPicker === "function") {
      try {
        const directoryOptions = { mode: "readwrite" };
        if (state.sourceDirectoryHandle) {
          directoryOptions.startIn = state.sourceDirectoryHandle;
        } else if (state.sourceFileHandle) {
          directoryOptions.startIn = state.sourceFileHandle;
        }
        const directoryHandle = await window.showDirectoryPicker(directoryOptions);
        state.sourceDirectoryHandle = directoryHandle;

        for (let index = 0; index < state.frames.length; index++) {
          const frame = state.frames[index];
          const blob = await frameNormalToPngBlob(frame);
          if (!blob) continue;
          const fileHandle = await directoryHandle.getFileHandle(getUniqueFileName(frame, index), {
            create: true,
          });
          const writable = await fileHandle.createWritable();
          await writable.write(blob);
          await writable.close();
        }

        setComputeStatus(`Saved ${state.frames.length} PNGs`, "success");
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }

    setComputeStatus(`Packing ${state.frames.length} PNGs into ZIP…`, "pending");
    const zipEntries = [];
    for (let index = 0; index < state.frames.length; index++) {
      const frame = state.frames[index];
      const blob = await frameNormalToPngBlob(frame);
      if (!blob) continue;
      zipEntries.push({
        name: getUniqueFileName(frame, index),
        data: new Uint8Array(await blob.arrayBuffer()),
      });
    }

    if (zipEntries.length === 0) {
      showError("No normal maps were available to export.");
      return;
    }

    const firstBaseName = state.frames[0]?.baseName || "normals";
    const firstStem = firstBaseName.replace(/[_\-\d]+$/, "") || firstBaseName;
    const zipName =
      mode === "all-indexed"
        ? `${firstStem}_normals_indexed.zip`
        : `${firstStem}_normals.zip`;
    triggerBlobDownload(createZipBlob(zipEntries), zipName);
    setComputeStatus(`Exported ${zipEntries.length} PNGs (.zip)`, "success");
  }

  return { exportNormalMaps, triggerBlobDownload };
}
