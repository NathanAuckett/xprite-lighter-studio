import {
  defaultNormalMapLightOptions,
  NORMAL_LIGHT_LIMITS,
  renderPreparedNormalMapLighting,
} from "@xprite/lighter";
import {
  DEFAULT_RELIGHT_RADIUS,
  MAX_RELIGHT_RADIUS,
  MIN_RELIGHT_RADIUS,
} from "../constants/relight.js";

const UINT8_MAX = 255;
const PERCENT = 100;
const MIN_DISTANCE = 0.000001;
const SRGB_DECODE_LIMIT = 0.04045;
const SRGB_ENCODE_LIMIT = 0.0031308;
const SRGB_LINEAR_FACTOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;

const linear = (value) => {
  const channel = value / UINT8_MAX;
  return channel <= SRGB_DECODE_LIMIT
    ? channel / SRGB_LINEAR_FACTOR
    : ((channel + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA;
};

const encoded = (value) => Math.round(
  UINT8_MAX *
    Math.max(
      0,
      Math.min(
        1,
        value <= SRGB_ENCODE_LIMIT
          ? value * SRGB_LINEAR_FACTOR
          : SRGB_SCALE * value ** (1 / SRGB_GAMMA) - SRGB_OFFSET
      )
    )
);

function limit(value, max, fallback) {
  return Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : fallback;
}

export function renderPreparedNormalMapLightingWithRadius(
  source,
  options,
  radius = DEFAULT_RELIGHT_RADIUS
) {
  if (!Number.isFinite(radius) || radius < MIN_RELIGHT_RADIUS || radius > MAX_RELIGHT_RADIUS) {
    throw new RangeError(
      `Light radius must be between ${MIN_RELIGHT_RADIUS} and ${MAX_RELIGHT_RADIUS} pixels.`
    );
  }
  if (radius === DEFAULT_RELIGHT_RADIUS) {
    return renderPreparedNormalMapLighting(source, options);
  }

  const defaults = defaultNormalMapLightOptions(source.width, source.height);
  const height = Math.max(
    MIN_DISTANCE,
    limit(options.height, NORMAL_LIGHT_LIMITS.height, defaults.height)
  );
  const power = limit(options.brightness, NORMAL_LIGHT_LIMITS.brightness, defaults.brightness) / PERCENT;
  const ambient = limit(options.ambient, NORMAL_LIGHT_LIMITS.ambient, defaults.ambient) / PERCENT;
  const maskStrength =
    limit(options.maskStrength, NORMAL_LIGHT_LIMITS.maskStrength, defaults.maskStrength) / PERCENT;
  const light = (options.color || defaults.color).map(linear);
  const position = options.position || defaults.position;
  const x = Number.isFinite(position.x) ? position.x : source.width / 2;
  const y = Number.isFinite(position.y) ? position.y : source.height / 2;
  const ySign = options.invertY ? -1 : 1;
  const falloffDistanceSquared = radius * radius;
  const data = new Uint8ClampedArray(source.width * source.height * 4);

  for (let i = 0; i < source.alpha.length; i++) {
    const at = i * 4;
    const vector = i * 3;
    data[at + 3] = source.alpha[i];
    if (!source.alpha[i]) continue;

    const dx = x - (i % source.width);
    const dy = Math.floor(i / source.width) - y;
    const distanceSquared = dx * dx + dy * dy + height * height;
    const diffuse = Math.max(
      0,
      (source.directions[vector] * dx +
        source.directions[vector + 1] * dy * ySign +
        source.directions[vector + 2] * height) /
        Math.sqrt(distanceSquared)
    );
    const reception = source.mask
      ? 1 - maskStrength * (1 - source.mask[i])
      : 1;
    const direct =
      (power * diffuse * reception) / (1 + distanceSquared / falloffDistanceSquared);

    for (let channel = 0; channel < 3; channel++) {
      data[at + channel] = encoded(
        source.colors[vector + channel] * (ambient + direct * light[channel])
      );
    }
  }

  return { width: source.width, height: source.height, data };
}
