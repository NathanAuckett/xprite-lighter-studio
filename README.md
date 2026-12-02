# Xprite Lighter Studio

A browser-based pixel-art normal-map studio powered by `@xprite/lighter`.

## Development

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The app uses browser ES modules and should be
served over HTTP rather than opened directly with `file://`.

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