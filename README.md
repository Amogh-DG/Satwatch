# Satwatch

Real-time 3D satellite tracker. A slowly rotating wireframe Earth with country borders, and 10 real satellites moving along their current orbits.

![Default globe](design/Default-globe.png)

## Features

- **Live positions.** Each satellite is propagated with SGP4 from current orbital elements (TLEs) from [CelesTrak](https://celestrak.org). No canned paths.
- **Draggable globe.** Drag to spin, scroll to zoom.
- **Click to focus.** Click a satellite on the globe or in the list. The camera centers on it, follows it, and keeps the whole Earth in frame. Click it again, or empty space, to deselect.
- **Orbit trail and altitude line.** The selected satellite shows the path it has traveled, and a line to the ground below it labeled with altitude and Earth radii (R⊕).
- **Telemetry card.** Status, altitude, speed, orbit type (LEO/MEO/GEO/HEO), position, launch year, international designator.
- **Control panel.** Search by name, designator or NORAD ID. Filter by Weather, Navigation, Active, and country.
- **Bookmarks.** Star satellites to pin them under "Saved". Stored in `localStorage`.
- **Works offline.** If CelesTrak is unreachable, the last real data is used, then bundled baseline orbits. Unknown values show as `—`, never a made-up value.

## Tracked satellites

| Country | Satellites |
|---|---|
| India | INSAT-3D, Cartosat-2A, GSAT-30, RISAT-2B, RESOURCESAT-2 |
| Russia | GLONASS-M, Meridian, Elektro-L, Resurs-P 4 |
| International | ISS |

## Quick start

Needs Node.js 20+.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>.

```bash
npm run build     # type-check and production build into dist/
npm run preview   # serve the production build
```

## How it works

| Area | File |
|---|---|
| Fetch TLEs and SATCAT status, cache, retry | `src/services/celestrak.ts`, `src/services/storage.ts` |
| SGP4 propagation, orbit classification | `src/services/propagator.ts` |
| App state (selection, filters, bookmarks) | `src/store/useTrackerStore.ts` |
| Three.js scene and input | `src/components/Globe/GlobeCanvas.tsx` |
| Camera follow and framing | `src/components/Globe/CameraController.ts` |
| Panel, list, filters, telemetry card | `src/components/Panel/`, `src/components/HUD/` |
| Bundled fallback orbits | `src/assets/baseline-satellites.json` |

Data handling:

- TLEs are refreshed at most every 2 hours and SATCAT status every 24 hours, because CelesTrak blocks clients that download more often. Requests run two satellites at a time.
- Operational status comes only from SATCAT. It is never hardcoded.
- Position updates bypass React state, so the globe renders smoothly without re-rendering the UI.

## Stack

TypeScript, React 18, Vite, Tailwind CSS, Three.js, satellite.js, topojson-client with Natural Earth data (`world-atlas`, bundled, no CDN).

## Design rules

Mission-control look: charcoal `#15171A` background, panel `#181B1D`, amber `#E8A33D` accent, off-white `#E8E4D8` text, hairline borders `#3A3E40`. Square corners only, no glow or gradients. IBM Plex Mono for data, Schibsted Grotesk for labels. References are in [`design/`](design/).

## Project docs

Built with [Spec Kit](https://github.com/github/spec-kit). Feature list: [`docs/features.md`](docs/features.md). Spec, plan and tasks: [`specs/001-core-satellite-tracking/`](specs/001-core-satellite-tracking/). Principles: [`.specify/memory/constitution.md`](.specify/memory/constitution.md).

## Status

Phase 1 is complete: globe, panel, search, filters, bookmarks, click-to-focus, orbit trail.

Not built yet:

- **Phase 2: AI search** ("Describe what to track"). The link is a placeholder.
- Mobile layout. Desktop only for now.

## Data source

Orbital data and satellite status from [CelesTrak](https://celestrak.org).
