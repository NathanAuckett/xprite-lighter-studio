# Xprite Lighter Studio

This is a vibe coded web UI to wrap [@xprite/lighter](https://github.com/rhinoc/xprite-lighter), by @rhinoc, which is itself based on [Pixel Art Lighter](https://www.moonfell-rpg.com), by Red Hat Sprite (MIT).

I like the normal maps those tools can produce but needed something more performant, that could handle animations and large images without excessive lag.
The normal map generation directly uses the Xprite Lighter npm library but this UI implements multiple tricks to increase browser performance when the sprite is large.

This app is able to load up large images and cuts down on render time by only rendering whats visible in the preview.
Its also able to save out the final normal map in a few different useful ways.

The Background controls can detect the most common opaque edge color, set a color manually, or sample one from the screen in supported browsers. Enable Hide Background to remove exact color matches from the albedo preview and generated normal map.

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

Vite writes a static site to `dist/`. Local builds use `/` as the asset base,
so `npm run preview` works at the local root. Builds in GitHub Actions use
`/xprite-lighter-studio/`, the project path on GitHub Pages.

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