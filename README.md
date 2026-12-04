# Meridian

> An offline-first, cross-platform FOSS multi-modal travel focus timer that frames deep-work blocks as journeys across **Flight, Space/Orbital, Train, Ship, and Car** routes.

## Why Meridian?

Plain Pomodoro timers have zero ceremony to start and zero friction to quit. Meridian frames each focus block as a trip—matching task mood and duration to distinct travel rituals, live vector map telemetry, procedural Web Audio soundscapes, and a local-first Living Atlas & Passport.

- **100% Offline-First & Local-First:** Built with Vite + Svelte 5 + TypeScript + IndexedDB (Dexie.js). Zero accounts, zero paywalls, zero telemetry.
- **Multi-Modal Journeys:** Phase 1 MVP ships **Flight** (Great Circle `slerp` arcs) and **Space** (Hohmann orbital transfers), expanding in Phase 2 to **Train, Ship, and Car** polylines.
- **Tauri v2 Ready:** Clean `PlatformAdapter` boundary for native Linux / macOS / Windows desktop packaging.

## Development

```bash
npm install
npm run dev
```

### Scripts

- `npm run dev` — Start Vite dev server
- `npm run build` — Production build to `dist/`
- `npm run check` — Run `svelte-check` and TypeScript typechecking

## License

- **Code:** [MIT License](LICENSE)
- **Bundled Datasets & Icons:** Strictly CC0 / Public Domain / MIT (Natural Earth, OurAirports, Lucide)
