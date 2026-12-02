/**
 * Build a procedural 32x32 cel-shaded pixel-art gem/shield sprite as a built-in sample.
 */
export function createSampleSprite() {
  const w = 32;
  const h = 32;
  const data = new Uint8ClampedArray(w * h * 4);
  const cx = 15.5;
  const cy = 15.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const idx = (y * w + x) * 4;

      if (dist > 13.2) {
        data[idx + 3] = 0;
        continue;
      }

      if (dist > 11.6) {
        // Dark pixel outline
        data[idx] = 28;
        data[idx + 1] = 32;
        data[idx + 2] = 48;
        data[idx + 3] = 255;
        continue;
      }

      // Cel-shaded dome lit from upper-left (-0.6, -0.6)
      const nx = dx / 11.6;
      const ny = dy / 11.6;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const ndotl = -0.55 * nx - 0.55 * ny + 0.63 * nz;

      let r = 64;
      let g = 112;
      let b = 214;

      if (ndotl > 0.68) {
        r = 186;
        g = 224;
        b = 255;
      } else if (ndotl > 0.35) {
        r = 104;
        g = 162;
        b = 248;
      } else if (ndotl < 0.05) {
        r = 42;
        g = 68;
        b = 148;
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  return { width: w, height: h, data };
}

/**
 * Build a procedural 6-frame pulsing/orbiting crystal animation sample.
 */
export function createSampleAnimationFrames() {
  const frameCount = 6;
  const w = 32;
  const h = 32;
  const frames = [];

  for (let f = 0; f < frameCount; f++) {
    const phase = (f / frameCount) * Math.PI * 2;
    const bobY = Math.sin(phase) * 1.6;
    const pulseR = 11.2 + Math.cos(phase) * 0.7;
    const data = new Uint8ClampedArray(w * h * 4);
    const cx = 15.5;
    const cy = 15.5 + bobY;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        // Diamond / octagonal gem distance metric
        const dist = Math.max(Math.abs(dx) * 0.85 + Math.abs(dy) * 0.85, Math.hypot(dx, dy) * 0.92);
        const idx = (y * w + x) * 4;

        if (dist > pulseR + 1.5) {
          data[idx + 3] = 0;
          continue;
        }

        if (dist > pulseR) {
          data[idx] = 24;
          data[idx + 1] = 28;
          data[idx + 2] = 44;
          data[idx + 3] = 255;
          continue;
        }

        const nx = dx / pulseR;
        const ny = dy / pulseR;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const ndotl = -0.55 * nx - 0.55 * ny + 0.63 * nz;

        let r = 72;
        let g = 98;
        let b = 216;

        if (ndotl > 0.66) {
          r = 210;
          g = 232;
          b = 255;
        } else if (ndotl > 0.32) {
          r = 118;
          g = 154;
          b = 248;
        } else if (ndotl < 0.05) {
          r = 46;
          g = 62;
          b = 144;
        }

        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    frames.push({
      sprite: { width: w, height: h, data },
      baseName: `crystal_idle_${f}`,
      fileHandle: null,
    });
  }

  return frames;
}
