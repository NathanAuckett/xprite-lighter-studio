export const DEFAULT_BACKGROUND_COLOR = "#2b7ca7";

export function detectBackgroundColor(sprite) {
  if (!sprite?.width || !sprite?.height || !sprite.data) return null;

  const counts = new Map();
  const take = (x, y) => {
    const index = (y * sprite.width + x) * 4;
    if (sprite.data[index + 3] !== 255) return;
    const key = `${sprite.data[index]},${sprite.data[index + 1]},${sprite.data[index + 2]}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  };

  for (let x = 0; x < sprite.width; x++) {
    take(x, 0);
    if (sprite.height > 1) take(x, sprite.height - 1);
  }
  for (let y = 1; y < sprite.height - 1; y++) {
    take(0, y);
    if (sprite.width > 1) take(sprite.width - 1, y);
  }

  if (counts.size === 0) return null;
  const [rgb] = [...counts].sort((a, b) => b[1] - a[1])[0];
  return `#${rgb
    .split(",")
    .map((channel) => Number(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function applyBackgroundKey(sprite, background) {
  if (!background?.hide) return sprite;
  if (!/^#[0-9a-f]{6}$/i.test(background.color)) {
    throw new Error("Background color must be a valid six-digit hex color.");
  }

  const [red, green, blue] = background.color
    .slice(1)
    .match(/.{2}/g)
    .map((channel) => Number.parseInt(channel, 16));
  const data = new Uint8ClampedArray(sprite.data);
  for (let index = 0; index < data.length; index += 4) {
    if (
      data[index] === red &&
      data[index + 1] === green &&
      data[index + 2] === blue
    ) {
      data[index + 3] = 0;
    }
  }
  return { ...sprite, data };
}
