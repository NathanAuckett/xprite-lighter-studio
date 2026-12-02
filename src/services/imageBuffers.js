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
