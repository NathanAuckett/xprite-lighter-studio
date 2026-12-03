# Xprite Lighter Studio

A browser-based pixel-art normal-map studio powered by `@xprite/lighter`.

## Development

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The app uses browser ES modules and should be
served over HTTP rather than opened directly with `file://`.

## Large images

Normal maps and relight previews are rendered in Web Workers so large images
do not block viewport interaction. For large normal-map regions, a
reduced-resolution preview is shown only in areas without a current
full-resolution result, then replaced with the exact result when ready.
Generated regions remain cached until settings change. Relighting caches its
prepared lighting for the current region and coalesces rapid, full-resolution
light updates in a Web Worker. The relight preview includes an adjustable
falloff radius in sprite pixels (default 32 px), and marks the active light
position within the preview window. The preview also supports colored light and
the normal-map generator uses the painted-light direction and influence settings
to guide the exported normals.
Normal-map generation is kept region-based; splitting each region into
independent tiles can change the library's image-wide segmentation and create
visible seams. The split export generates the complete normal map first, then
crops it into tiles so the exported pieces match the full image. Its ZIP
contains the full normal PNG and numbered row-major tiles; uneven dimensions
are distributed across tile edges so every pixel is preserved. Tile names use
five-digit, one-based numbering (for example, `00001.png`).

## Production build

```sh
npm run build
npm run preview
```

Vite writes a static site to `dist/`. The relative asset base is configured for
deployment at either a domain root or a GitHub Pages project path; publish the
contents of `dist/` as the Pages artifact.

## Tests

```sh
npm test
```

## Project layout

- `src/components/` contains the app shell, viewport, timeline, settings, and reusable controls.
- `src/services/` contains focused browser services for persistence, exports, frame management,
  normal-map generation, rendering, viewport interactions, and control bindings.
- `src/stores/` defines the reactive studio state and its defaults.
- `tests/` contains focused Node.js regression tests for pure data and ZIP helpers.
- `src/styles.css` and `tailwind.config.cjs` provide the local Tailwind build and pixel-art styles.