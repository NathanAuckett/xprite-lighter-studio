export function getImageSplitRegions(width, height, rows, columns) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 1 ||
    columns < 1 ||
    rows > height ||
    columns > width ||
    rows * columns > 65534
  ) {
    throw new RangeError(
      "Rows and columns must be positive integers within the image dimensions and produce at most 65,534 tiles.",
    );
  }

  const regions = [];
  for (let row = 0; row < rows; row++) {
    const top = Math.floor((row * height) / rows);
    const bottom = Math.floor(((row + 1) * height) / rows);
    for (let column = 0; column < columns; column++) {
      const left = Math.floor((column * width) / columns);
      const right = Math.floor(((column + 1) * width) / columns);
      regions.push({
        row,
        column,
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      });
    }
  }
  return regions;
}

export function getSplitTileFileName(index) {
  if (!Number.isInteger(index) || index < 0 || index >= 65534) {
    throw new RangeError("Split tile index is outside the supported range.");
  }
  return `${String(index + 1).padStart(5, "0")}.png`;
}
