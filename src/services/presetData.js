const PRESETS = new Set(["object", "character", "architecture", "terrain"]);

const RANGES = {
  shapeStrength: [0, 100, 1],
  normalStrength: [0, 100, 1],
  smoothing: [0, 6, 1],
  facets: [0, 100, 1],
  paintedLightAngle: [-180, 180, 1],
  paintedLightInfluence: [0, 100, 1],
  "relight.angle": [-180, 180, 1],
  "relight.height": [1, 200, 1],
  "relight.brightness": [50, 1000, 10],
  "relight.ambient": [0, 255, 1],
  overlayOpacity: [0, 100, 1],
};

function validateNumber(value, name) {
  const [min, max, step] = RANGES[name];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number.`);
  }
  const stepPosition = (value - min) / step;
  if (
    value < min ||
    value > max ||
    Math.abs(stepPosition - Math.round(stepPosition)) > 1e-8
  ) {
    throw new Error(`${name} must be between ${min} and ${max} in steps of ${step}.`);
  }
  return value;
}

function validateBoolean(value, name) {
  if (typeof value !== "boolean") {
    throw new Error(`${name} must be true or false.`);
  }
  return value;
}

export function getPresetData(state) {
  return {
    format: "xprite-lighter-preset",
    version: 1,
    options: { ...state.options },
    relight: {
      enabled: state.relight.enabled,
      angle: state.relight.angle,
      height: state.relight.height,
      brightness: state.relight.brightness,
      ambient: state.relight.ambient,
    },
    overlayOpacity: Math.round(state.overlayOpacity * 100),
  };
}

export function validatePresetData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Preset must be a JSON object.");
  }
  if (data.format !== "xprite-lighter-preset" || data.version !== 1) {
    throw new Error("Unsupported preset format or version.");
  }

  const options = data.options;
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new Error("Preset options are missing or invalid.");
  }
  if (!PRESETS.has(options.preset)) {
    throw new Error(`Unknown surface preset: ${options.preset}`);
  }

  const validatedOptions = {
    preset: options.preset,
    shapeStrength: validateNumber(options.shapeStrength, "shapeStrength"),
    normalStrength: validateNumber(options.normalStrength, "normalStrength"),
    smoothing: validateNumber(options.smoothing, "smoothing"),
    facets: validateNumber(options.facets, "facets"),
    paintedLightAngle: validateNumber(options.paintedLightAngle, "paintedLightAngle"),
    paintedLightInfluence: validateNumber(options.paintedLightInfluence, "paintedLightInfluence"),
    mergeOutlines: validateBoolean(options.mergeOutlines, "mergeOutlines"),
    invertY: validateBoolean(options.invertY, "invertY"),
  };

  const relight = data.relight;
  if (!relight || typeof relight !== "object" || Array.isArray(relight)) {
    throw new Error("Preset relight settings are missing or invalid.");
  }
  const validatedRelight = {
    enabled: validateBoolean(relight.enabled, "relight.enabled"),
    angle: validateNumber(relight.angle, "relight.angle"),
    height: validateNumber(relight.height, "relight.height"),
    brightness: validateNumber(relight.brightness, "relight.brightness"),
    ambient: validateNumber(relight.ambient, "relight.ambient"),
  };
  const overlayOpacity = validateNumber(data.overlayOpacity, "overlayOpacity");

  return { options: validatedOptions, relight: validatedRelight, overlayOpacity };
}
