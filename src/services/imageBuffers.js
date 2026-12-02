/**
 * Extract a sub-rectangle { x, y, width, height } from a { width, height, data } sprite.
 */
export function extractSubImage(src, region) {
  const x = Math.max(0, Math.min(src.width - 1, Math.floor(region.x)));
  const y = Math.max(0, Math.min(src.height - 1, Math.floor(region.y)));
  const width = Math.max(1, Math.min(src.width - x, Math.floor(region.width)));
  const height = Math.max(1, Math.min(src.height - y, Math.floor(region.height)));
  const out = new Uint8ClampedArray(width * height * 4);
  const srcStride = src.width * 4;
  const dstStride = width * 4;
  const srcData = src.data;
  for (let row = 0; row < height; row++) {
    const srcOffset = (y + row) * srcStride + x * 4;
    out.set(srcData.subarray(srcOffset, srcOffset + dstStride), row * dstStride);
  }
  return { width, height, data: out };
}

export function resizePixelBuffer(src, maxDimension) {
  const scale = Math.min(1, maxDimension / Math.max(src.width, src.height));
  if (scale === 1) return src;

  const width = Math.max(1, Math.round(src.width * scale));
  const height = Math.max(1, Math.round(src.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sourceY = Math.min(src.height - 1, Math.floor(y / scale));
    for (let x = 0; x < width; x++) {
      const sourceX = Math.min(src.width - 1, Math.floor(x / scale));
      const sourceOffset = (sourceY * src.width + sourceX) * 4;
      const targetOffset = (y * width + x) * 4;
      data[targetOffset] = src.data[sourceOffset];
      data[targetOffset + 1] = src.data[sourceOffset + 1];
      data[targetOffset + 2] = src.data[sourceOffset + 2];
      data[targetOffset + 3] = src.data[sourceOffset + 3];
    }
  }
  return { width, height, data };
}
