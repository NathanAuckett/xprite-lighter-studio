/**
 * Decode an image File (from file picker or drag-and-drop) into straight-alpha RGBA.
 */
export async function decodeImageFile(file, fileHandle = null) {
  const bitmap = await createImageBitmap(file, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });

  const off = document.createElement("canvas");
  off.width = bitmap.width;
  off.height = bitmap.height;
  const ctx = off.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const imgData = ctx.getImageData(0, 0, off.width, off.height);
  const rawName = file.name || fileHandle?.name || "sprite";
  const baseName = rawName.replace(/\.[^/.]+$/, "") || "sprite";

  return {
    sprite: {
      width: off.width,
      height: off.height,
      data: imgData.data,
    },
    baseName,
    fileHandle,
  };
}
