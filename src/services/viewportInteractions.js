export function createViewportInteractions({
  state,
  setZoom,
  renderViewport,
  requestViewportRender,
  scheduleRelightRender,
  scheduleRecompute,
  schedulePersistedStateSave,
}) {
  function onContextMenu(event) {
    event.preventDefault();
  }

  function onWheel(event) {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.25 : 1 / 1.25;
    setZoom(state.zoom * factor, event.clientX, event.clientY);
  }

  function onPointerDown(event) {
    const viewport = event.currentTarget;
    if (event.button === 2) {
      viewport.setPointerCapture(event.pointerId);
      state.isRightDraggingLight = true;
      if (state.sprite && state.relight.enabled) {
        const rect = viewport.getBoundingClientRect();
        const spriteWidth = state.sprite.width * state.zoom;
        const spriteHeight = state.sprite.height * state.zoom;
        const centerX = rect.width / 2 + state.panX;
        const centerY = rect.height / 2 + state.panY;
        const left = centerX - spriteWidth / 2;
        const top = centerY - spriteHeight / 2;
        const pointerX = event.clientX - rect.left;
        const pointerY = event.clientY - rect.top;
        if (
          pointerX >= left &&
          pointerX < left + spriteWidth &&
          pointerY >= top &&
          pointerY < top + spriteHeight
        ) {
          state.relight.pointerPos = {
            x: Math.floor((pointerX - left) / state.zoom),
            y: Math.floor((pointerY - top) / state.zoom),
          };
          scheduleRelightRender();
        }
      }
      return;
    }

    if (event.button !== 0) return;
    viewport.setPointerCapture(event.pointerId);
    state.lastPointerX = event.clientX;
    state.lastPointerY = event.clientY;

    if (state.viewMode === "split" && state.sprite) {
      const rect = viewport.getBoundingClientRect();
      const splitX = rect.width * state.splitRatio;
      const pointerX = event.clientX - rect.left;
      if (Math.abs(pointerX - splitX) <= 16) {
        state.isDraggingSplit = true;
        return;
      }
    }

    state.isPanning = true;
  }

  function onPointerMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (state.sprite) {
      const spriteWidth = state.sprite.width * state.zoom;
      const spriteHeight = state.sprite.height * state.zoom;
      const centerX = rect.width / 2 + state.panX;
      const centerY = rect.height / 2 + state.panY;
      const pointerX = event.clientX - rect.left;
      const pointerY = event.clientY - rect.top;
      let localX = null;
      let localY = null;

      if (state.viewMode === "side-by-side") {
        const gap = 24;
        const totalWidth = spriteWidth * 2 + gap;
        const left = centerX - totalWidth / 2;
        const right = left + spriteWidth + gap;
        const top = centerY - spriteHeight / 2;
        if (pointerY >= top && pointerY < top + spriteHeight) {
          if (pointerX >= left && pointerX < left + spriteWidth) {
            localX = Math.floor((pointerX - left) / state.zoom);
            localY = Math.floor((pointerY - top) / state.zoom);
          } else if (pointerX >= right && pointerX < right + spriteWidth) {
            localX = Math.floor((pointerX - right) / state.zoom);
            localY = Math.floor((pointerY - top) / state.zoom);
          }
        }
      } else {
        const left = centerX - spriteWidth / 2;
        const top = centerY - spriteHeight / 2;
        if (
          pointerX >= left &&
          pointerX < left + spriteWidth &&
          pointerY >= top &&
          pointerY < top + spriteHeight
        ) {
          localX = Math.floor((pointerX - left) / state.zoom);
          localY = Math.floor((pointerY - top) / state.zoom);
        }
      }

      if (localX !== null && localY !== null) {
        state.cursorReadout = `x: ${localX}, y: ${localY}`;
        const rightButtonHeld = state.isRightDraggingLight || (event.buttons & 2) === 2;
        if (state.relight.enabled && rightButtonHeld) {
          state.relight.pointerPos = { x: localX, y: localY };
          scheduleRelightRender();
        }
      } else {
        state.cursorReadout = "x: -, y: -";
      }
    }

    if (state.isRightDraggingLight) return;

    if (state.isDraggingSplit && state.sprite) {
      const ratio = (event.clientX - rect.left) / Math.max(1, rect.width);
      state.splitRatio = Math.max(0.02, Math.min(0.98, ratio));
      renderViewport();
      return;
    }

    if (state.isPanning) {
      state.panX += event.clientX - state.lastPointerX;
      state.panY += event.clientY - state.lastPointerY;
      state.lastPointerX = event.clientX;
      state.lastPointerY = event.clientY;
      requestViewportRender();
    }
  }

  function onPointerEnd(event) {
    const wasPanning = state.isPanning;
    const wasDraggingSplit = state.isDraggingSplit;
    const wasRightDraggingLight = state.isRightDraggingLight;
    if (event.button === 2 || (event.buttons & 2) === 0) {
      state.isRightDraggingLight = false;
    }
    state.isPanning = false;
    state.isDraggingSplit = false;
    const viewport = event.currentTarget;
    if (viewport.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }

    if (wasPanning) {
      if (state.roiMode && !state.normalIsFull) {
        scheduleRecompute(false);
      } else if (state.relight.enabled) {
        scheduleRelightRender();
      }
    }
    if (wasRightDraggingLight) scheduleRelightRender();
    if (wasPanning || wasDraggingSplit || wasRightDraggingLight) {
      schedulePersistedStateSave();
    }
  }

  function onPointerLeave(event) {
    if (
      state.isRightDraggingLight &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      return;
    }
    state.isRightDraggingLight = false;
  }

  return {
    onContextMenu,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerEnd,
    onPointerLeave,
  };
}
