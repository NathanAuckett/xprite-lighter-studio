export function shouldShowRelightPreview(state) {
  return Boolean(
    state.relight.enabled && (state.preparedLighting || state.relightDrawnRegion)
  );
}

export function createStudioRenderer({
  state,
  els,
  mainCtx,
  drawCheckerboard,
  getRelightPreviewViewportRect,
}) {
function drawPixelGrid(ctx, x, y, drawW, drawH, imgW, imgH, zoom, cw, ch) {
  if (!state.showGrid || zoom < 8) return;

  const stepX = drawW / imgW;
  const stepY = drawH / imgH;

  const startCol = Math.max(1, Math.floor((0 - x) / stepX));
  const endCol = Math.min(imgW - 1, Math.ceil((cw - x) / stepX));
  const startRow = Math.max(1, Math.floor((0 - y) / stepY));
  const endRow = Math.min(imgH - 1, Math.ceil((ch - y) / stepY));

  const visTop = Math.max(0, y);
  const visBottom = Math.min(ch, y + drawH);
  const visLeft = Math.max(0, x);
  const visRight = Math.min(cw, x + drawW);

  if (visBottom <= visTop || visRight <= visLeft) return;

  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  ctx.beginPath();

  for (let i = startCol; i <= endCol; i++) {
    const gx = Math.round(x + i * stepX) + 0.5;
    ctx.moveTo(gx, visTop);
    ctx.lineTo(gx, visBottom);
  }
  for (let j = startRow; j <= endRow; j++) {
    const gy = Math.round(y + j * stepY) + 0.5;
    ctx.moveTo(visLeft, gy);
    ctx.lineTo(visRight, gy);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Blit only the visible sub-rectangle of an offscreen image canvas to avoid rasterizing millions of off-screen pixels.
 */
function drawCulledImage(ctx, imgCanvas, destX, destY, destW, destH, cw, ch) {
  if (!imgCanvas || imgCanvas.width === 0 || destW <= 0 || destH <= 0) return;

  const visLeft = Math.max(0, destX);
  const visTop = Math.max(0, destY);
  const visRight = Math.min(cw, destX + destW);
  const visBottom = Math.min(ch, destY + destH);

  if (visRight <= visLeft || visBottom <= visTop) return;

  const scaleX = imgCanvas.width / destW;
  const scaleY = imgCanvas.height / destH;

  const sx = Math.max(0, Math.floor((visLeft - destX) * scaleX));
  const sy = Math.max(0, Math.floor((visTop - destY) * scaleY));
  const sx2 = Math.min(imgCanvas.width, Math.ceil((visRight - destX) * scaleX));
  const sy2 = Math.min(imgCanvas.height, Math.ceil((visBottom - destY) * scaleY));

  const sw = sx2 - sx;
  const sh = sy2 - sy;
  if (sw <= 0 || sh <= 0) return;

  const dx = destX + sx / scaleX;
  const dy = destY + sy / scaleY;
  const dw = sw / scaleX;
  const dh = sh / scaleY;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(imgCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
}

/**
 * Main viewport rendering routine (nearest-neighbor + viewport culling at high magnification).
 */
function renderViewport() {
  const rect = els.viewportContainer.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const cw = Math.max(1, Math.floor(rect.width * dpr));
  const ch = Math.max(1, Math.floor(rect.height * dpr));

  if (els.mainCanvas.width !== cw) els.mainCanvas.width = cw;
  if (els.mainCanvas.height !== ch) els.mainCanvas.height = ch;

  mainCtx.save();
  mainCtx.clearRect(0, 0, cw, ch);
  mainCtx.imageSmoothingEnabled = false;

  if (!state.sprite) {
    mainCtx.restore();
    return;
  }

  const sw = state.sprite.width * state.zoom * dpr;
  const sh = state.sprite.height * state.zoom * dpr;
  const centerX = cw / 2 + state.panX * dpr;
  const centerY = ch / 2 + state.panY * dpr;

  const isRelightPreviewVisible = shouldShowRelightPreview(state);
  const rightCanvas = isRelightPreviewVisible ? state.relightCanvas : state.normalCanvas;
  const rightLabel = isRelightPreviewVisible ? "RELIGHT PREVIEW" : "NORMAL MAP";
  const activeRelightRegion = isRelightPreviewVisible
    ? state.preparedRegion || state.relightDrawnRegion
    : null;

  state.splitHandleVisible = false;

  const getRegionScreenRect = (region, x, y, w, h) => {
    if (!region || !state.sprite) return null;
    const scaleX = w / state.sprite.width;
    const scaleY = h / state.sprite.height;
    return {
      x: x + region.x * scaleX,
      y: y + region.y * scaleY,
      w: region.width * scaleX,
      h: region.height * scaleY,
    };
  };

  const getRelightWindowRect = (region, x, y, w, h) => {
    const regionRect = getRegionScreenRect(region, x, y, w, h);
    if (!regionRect) return null;

    const previewRect = getRelightPreviewViewportRect(rect.width, rect.height);
    const previewX = previewRect.x * dpr;
    const previewY = previewRect.y * dpr;
    const previewW = previewRect.width * dpr;
    const previewH = previewRect.height * dpr;
    return {
      ...regionRect,
      x: previewX + (previewW - regionRect.w) / 2,
      y: previewY + (previewH - regionRect.h) / 2,
    };
  };

  const drawRelightLightIndicator = (x, y, w, h, windowRect, splitClipX = null) => {
    const lightPosition = state.relightLightPosition;
    if (!isRelightPreviewVisible || !lightPosition || !windowRect) return;

    const lightX = x + (lightPosition.x / state.sprite.width) * w;
    const lightY = y + (lightPosition.y / state.sprite.height) * h;
    if (
      lightX < windowRect.x ||
      lightX > windowRect.x + windowRect.w ||
      lightY < windowRect.y ||
      lightY > windowRect.y + windowRect.h
    ) {
      return;
    }

    const radius = 4 * dpr;
    mainCtx.save();
    mainCtx.beginPath();
    mainCtx.rect(windowRect.x, windowRect.y, windowRect.w, windowRect.h);
    mainCtx.clip();
    if (splitClipX !== null) {
      mainCtx.beginPath();
      mainCtx.rect(splitClipX, 0, cw - splitClipX, ch);
      mainCtx.clip();
    }
    mainCtx.beginPath();
    mainCtx.arc(lightX, lightY, radius, 0, Math.PI * 2);
    mainCtx.fillStyle = "rgba(15, 23, 42, 0.28)";
    mainCtx.fill();
    mainCtx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    mainCtx.lineWidth = Math.max(1, dpr);
    mainCtx.stroke();
    mainCtx.beginPath();
    mainCtx.arc(lightX, lightY, Math.max(1, dpr), 0, Math.PI * 2);
    mainCtx.fillStyle = "rgba(255, 255, 255, 0.85)";
    mainCtx.fill();
    mainCtx.restore();
  };

  const drawFramedSprite = (imgCanvas, x, y, w, h, label, regionRect = null) => {
    const visX = Math.max(0, x);
    const visY = Math.max(0, y);
    const visW = Math.min(cw, x + w) - visX;
    const visH = Math.min(ch, y + h) - visY;
    const clipRect = regionRect;

    if (visW > 0 && visH > 0) {
      if (clipRect) {
        const rVisX = Math.max(visX, clipRect.x);
        const rVisY = Math.max(visY, clipRect.y);
        const rVisW = Math.min(visX + visW, clipRect.x + clipRect.w) - rVisX;
        const rVisH = Math.min(visY + visH, clipRect.y + clipRect.h) - rVisY;

        if (rVisW > 0 && rVisH > 0) {
          drawCheckerboard(mainCtx, rVisX, rVisY, rVisW, rVisH, dpr);
          mainCtx.save();
          mainCtx.beginPath();
          mainCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
          mainCtx.clip();
          drawCulledImage(mainCtx, imgCanvas, x, y, w, h, cw, ch);
          mainCtx.restore();
        }
      } else {
        drawCheckerboard(mainCtx, visX, visY, visW, visH, dpr);
        drawCulledImage(mainCtx, imgCanvas, x, y, w, h, cw, ch);
      }

      if (clipRect) {
        mainCtx.save();
        mainCtx.beginPath();
        mainCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
        mainCtx.clip();
        drawPixelGrid(mainCtx, x, y, w, h, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
        mainCtx.restore();
      } else {
        drawPixelGrid(mainCtx, x, y, w, h, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
      }
    }

    // Crisp 1px frame border
    mainCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    mainCtx.lineWidth = Math.max(1, dpr);
    mainCtx.strokeRect(x, y, w, h);

    // White border marks the generated region shown in this preview.
    const borderRect = regionRect;
    if (borderRect) {
      mainCtx.save();
      mainCtx.strokeStyle = "#ffffff";
      mainCtx.lineWidth = Math.max(1.5, 1.5 * dpr);
      mainCtx.strokeRect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
      mainCtx.restore();
    }

    // Corner label pill
    if (label) {
      const padX = 6 * dpr;
      const padY = 3 * dpr;
      mainCtx.font = `${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
      const textW = mainCtx.measureText(label).width;
      const tagH = 18 * dpr;
      const tagX = Math.max(6 * dpr, x + 6 * dpr);
      const tagY = Math.max(6 * dpr, y + 6 * dpr);
      if (tagX < x + w - 12 * dpr && tagY < y + h - 12 * dpr) {
        mainCtx.fillStyle = "rgba(15, 18, 26, 0.82)";
        mainCtx.fillRect(tagX, tagY, textW + padX * 2, tagH);
        mainCtx.fillStyle = "#cbd5e1";
        mainCtx.fillText(label, tagX + padX, tagY + tagH - padY - 2 * dpr);
      }
    }
  };

  if (state.viewMode === "side-by-side") {
    const gap = Math.round(24 * dpr);
    const totalW = sw * 2 + gap;
    const leftX = Math.round(centerX - totalW / 2);
    const rightX = leftX + sw + gap;
    const topY = Math.round(centerY - sh / 2);
    const rightRegionRect = isRelightPreviewVisible
      ? getRelightWindowRect(activeRelightRegion, rightX, topY, sw, sh)
      : null;

    drawFramedSprite(state.sourceCanvas, leftX, topY, sw, sh, "ALBEDO");
    drawFramedSprite(
      state.normal ? rightCanvas : null,
      rightX,
      topY,
      sw,
      sh,
      rightLabel,
      rightRegionRect
    );
    drawRelightLightIndicator(rightX, topY, sw, sh, rightRegionRect);
  } else if (state.viewMode === "split") {
    const x = Math.round(centerX - sw / 2);
    const y = Math.round(centerY - sh / 2);
    const visX = Math.max(0, x);
    const visY = Math.max(0, y);
    const visW = Math.min(cw, x + sw) - visX;
    const visH = Math.min(ch, y + sh) - visY;
    const regionRect = getRelightWindowRect(activeRelightRegion, x, y, sw, sh);
    const borderRect = regionRect;

    if (visW > 0 && visH > 0) {
      if (borderRect) {
        const rVisX = Math.max(visX, borderRect.x);
        const rVisY = Math.max(visY, borderRect.y);
        const rVisW = Math.min(visX + visW, borderRect.x + borderRect.w) - rVisX;
        const rVisH = Math.min(visY + visH, borderRect.y + borderRect.h) - rVisY;
        if (rVisW > 0 && rVisH > 0) {
          drawCheckerboard(mainCtx, rVisX, rVisY, rVisW, rVisH, dpr);
        }
      } else {
        drawCheckerboard(mainCtx, visX, visY, visW, visH, dpr);
      }
    }

    const splitX = Math.round(cw * state.splitRatio);

    // Left side of viewport: Source Albedo
    mainCtx.save();
    mainCtx.beginPath();
    mainCtx.rect(0, 0, splitX, ch);
    mainCtx.clip();
    drawCulledImage(mainCtx, state.sourceCanvas, x, y, sw, sh, cw, ch);
    mainCtx.restore();

    // Right side of viewport: Normal or Relight
    if (state.normal && rightCanvas.width > 0) {
      mainCtx.save();
      mainCtx.beginPath();
      mainCtx.rect(splitX, 0, cw - splitX, ch);
      if (borderRect) {
        mainCtx.clip();
        mainCtx.beginPath();
        mainCtx.rect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
        mainCtx.clip();
      } else {
        mainCtx.clip();
      }
      drawCulledImage(mainCtx, rightCanvas, x, y, sw, sh, cw, ch);
      mainCtx.restore();
    }

    drawPixelGrid(mainCtx, x, y, sw, sh, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
    mainCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    mainCtx.lineWidth = Math.max(1, dpr);
    mainCtx.strokeRect(x, y, sw, sh);

    if (borderRect) {
      mainCtx.save();
      mainCtx.strokeStyle = "#ffffff";
      mainCtx.lineWidth = Math.max(1.5, 1.5 * dpr);
      mainCtx.strokeRect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
      mainCtx.restore();
    }
    drawRelightLightIndicator(x, y, sw, sh, borderRect, splitX);

    // Position DOM split handle overlay relative to the viewport
    const cssX = splitX / dpr;
    state.splitHandleLeft = `${cssX}px`;
    state.splitHandleVisible = true;
  } else if (state.viewMode === "overlay") {
    const x = Math.round(centerX - sw / 2);
    const y = Math.round(centerY - sh / 2);
    const visX = Math.max(0, x);
    const visY = Math.max(0, y);
    const visW = Math.min(cw, x + sw) - visX;
    const visH = Math.min(ch, y + sh) - visY;
    const regionRect = getRelightWindowRect(activeRelightRegion, x, y, sw, sh);
    const borderRect = regionRect;

    if (visW > 0 && visH > 0) {
      drawCheckerboard(mainCtx, visX, visY, visW, visH, dpr);
    }

    // Draw Albedo base at full opacity (viewport-culled)
    drawCulledImage(mainCtx, state.sourceCanvas, x, y, sw, sh, cw, ch);

    // Blend Normal (or Relight) over Albedo at user-controlled opacity
    if (state.normal && state.overlayOpacity > 0) {
      mainCtx.save();
      mainCtx.globalAlpha = Math.max(0, Math.min(1, state.overlayOpacity));
      if (borderRect) {
        mainCtx.beginPath();
        mainCtx.rect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
        mainCtx.clip();
      }
      drawCulledImage(mainCtx, rightCanvas, x, y, sw, sh, cw, ch);
      mainCtx.restore();
    }

    drawPixelGrid(mainCtx, x, y, sw, sh, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
    mainCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    mainCtx.lineWidth = Math.max(1, dpr);
    mainCtx.strokeRect(x, y, sw, sh);

    if (borderRect) {
      mainCtx.save();
      mainCtx.strokeStyle = "#ffffff";
      mainCtx.lineWidth = Math.max(1.5, 1.5 * dpr);
      mainCtx.strokeRect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
      mainCtx.restore();
    }
    drawRelightLightIndicator(x, y, sw, sh, borderRect);

    // Corner status badge showing current blend percentage
    const pct = Math.round(state.overlayOpacity * 100);
    const labelText = `OVERLAY (${pct}% ${rightLabel})`;
    const padX = 6 * dpr;
    const padY = 3 * dpr;
    mainCtx.font = `${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
    const textW = mainCtx.measureText(labelText).width;
    const tagH = 18 * dpr;
    const tagX = Math.max(6 * dpr, x + 6 * dpr);
    const tagY = Math.max(6 * dpr, y + 6 * dpr);
    if (tagX < x + sw - 12 * dpr && tagY < y + sh - 12 * dpr) {
      mainCtx.fillStyle = "rgba(15, 18, 26, 0.82)";
      mainCtx.fillRect(tagX, tagY, textW + padX * 2, tagH);
      mainCtx.fillStyle = "#cbd5e1";
      mainCtx.fillText(labelText, tagX + padX, tagY + tagH - padY - 2 * dpr);
    }
  } else if (state.viewMode === "normal") {
    const x = Math.round(centerX - sw / 2);
    const y = Math.round(centerY - sh / 2);
    const regionRect = isRelightPreviewVisible
      ? getRelightWindowRect(activeRelightRegion, x, y, sw, sh)
      : null;
    drawFramedSprite(
      state.normal ? rightCanvas : null,
      x,
      y,
      sw,
      sh,
      rightLabel,
      regionRect
    );
    drawRelightLightIndicator(x, y, sw, sh, regionRect);
  } else if (state.viewMode === "source") {
    const x = Math.round(centerX - sw / 2);
    const y = Math.round(centerY - sh / 2);
    drawFramedSprite(state.sourceCanvas, x, y, sw, sh, "ALBEDO");
  }

  mainCtx.restore();
}

/**
 * Coalesce canvas viewport redraws onto requestAnimationFrame.
 */
function requestViewportRender() {
  if (state.renderQueued) return;
  state.renderQueued = true;
  requestAnimationFrame(() => {
    state.renderQueued = false;
    renderViewport();
  });
}

  return { renderViewport, requestViewportRender };
}
