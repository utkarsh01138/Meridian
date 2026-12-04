# Contributing to Meridian

Thank you for your interest in contributing to Meridian!

## Two-Layer Licensing Hygiene

- **Code:** All code contributions are licensed under the **MIT License**.
- **Datasets & Assets:** Bundled maps, route polylines, airport coordinates, and SVG icons must be strictly **CC0 / Public Domain / MIT**. Do not submit proprietary, CC-BY-NC, or scraped copyrighted datasets.

## Project Structure

Pure TypeScript engine, math, audio, and storage logic lives outside `.svelte` components so it can be unit-tested independently:

- `data/` — Static TopoJSON maps and route JSON files (PRs adding curated routes are very welcome!)
- `src/engine/` — State machine, Web Worker timer, path math, crash recovery
- `src/modes/` — Declarative `ModeConfig` definitions
- `src/renderers/` — 2D HTML5 `<canvas>` Earth and Space renderers
- `src/audio/` — Procedural Web Audio soundscapes
- `src/db/` — Dexie.js IndexedDB schema and CSV/JSON exporters
- `src/platform/` — `PlatformAdapter` (`WebAdapter` / future `TauriAdapter`)
- `src/lib/` — Svelte 5 UI components and rune stores

## Running Checks

```bash
npm run check
npm run build
```
