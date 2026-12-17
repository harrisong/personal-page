# Cheuk Ming Ng — personal site

A concise engineering portfolio for [harrisonng.dev](https://harrisonng.dev), built with plain HTML, CSS, and a small progressive-enhancement script. The homepage is fully usable without JavaScript. Recent Builds fetches public repository metadata directly from GitHub in the browser.

## Preview locally

```sh
python3 -m http.server 8080
```

Open <http://localhost:8080>. No install or build step is required.

## Editing

- `index.html` — introduction, selected projects, recent builds, about, and LinkedIn contact link. Project summaries are based on the linked public repositories; the StepMania project is a port of the upstream engine. The Recent Builds cards are also the static fallback, and a `<template>` provides the layout for newly discovered projects.
- **PeerPhotos** leads Selected Work at `#peer-photos`, with its official indigo-and-mint logo and links to [the web app](https://harrisong.github.io/peer-photos/), [Android development builds](https://github.com/harrisong/peer-photos/releases), [source](https://github.com/harrisong/peer-photos), [changelog](https://github.com/harrisong/peer-photos/blob/main/CHANGELOG.md), and [sync deep dive](https://harrisong.github.io/notes/posts/peerphotos-deep-dive/). Highlights cover browsing phone photos without importing, on-device People, GPS-based Places albums, and Trystero/WebRTC sync. Background windows are best-effort and OS-scheduled; a peer holding each original must be online. Its `data-repository` excludes duplicate cards from both cached and live Recent Builds.
- **Incident Graph** is featured at `#incident-graph`, with links to [the public source](https://github.com/harrisong/incident-graph), [browser laboratory](https://harrisong.github.io/incident-graph/lab/), and [benchmark dashboard](https://harrisong.github.io/incident-graph/). The feature covers real PostgreSQL replication/restore experiments and the browser PostgreSQL/WebAssembly lab's 12 fault families, SQL/evidence workbench, and verified recovery. Browser SQL runs in real PostgreSQL engines while replication delivery and fault scheduling are local models. Its `data-repository` excludes it from the automatic Recent Builds feed.
- **OpenTax** is featured at `#open-tax`, with links to [the public source](https://github.com/harrisong/open-tax) and the [one-click private browser workspace](https://harrisong.github.io/open-tax/). The 2025 federal MVP runs file imports, RSU/ESPP basis reconciliation, IRS PDF generation and revision-bound human approval on the user's device, with encrypted backup downloads and offline/PWA support. No account or tax-data uploads are required; IRS submission remains a local simulation. Its `data-repository` keeps it out of the automatic Recent Builds feed.
- **Cog in a Corp** is featured at `#cog-in-a-corp`, with links to [the playable game](https://harrisong.github.io/cog-in-a-corp/) and [the source](https://github.com/harrisong/cog-in-a-corp). The Three.js sandbox includes office/WFH environments, coding-agent supervision, code-review consequences, standups, teammate memories, and persistent career/work-life systems. Brew Bisect and an in-world Playground cabinet provide arcade breaks. `assets/cog-in-a-corp.webp` is an optimized crop of an actual gameplay screenshot. Its `data-repository` keeps the game out of the automatic Recent Builds feed so it appears only once.
- **Engineering Notes** has a curated Recent Builds card linking to [the writing site](https://harrisong.github.io/notes/) and [its generator source](https://github.com/harrisong/notes). Its original notebook, bookmark, systems-diagram, and pencil icon lives in `assets/project-icons/notes.svg`. The summary and engineering note remain useful when GitHub supplies no description; the verified **Read notes** link also works with older cached repository metadata.
- **Crary Bear** retains its portfolio icon in Recent Builds. Its curated engineering note covers seven fighters, five maps, and 28 character-specific techniques with keyboard, controller, and touch support; this note survives GitHub metadata refreshes.
- `style.css` — responsive portfolio styles and shared page framing.
- `assets/` — optimized versions of the original `avatar.png`, self-hosted Manrope font and license, favicon, and social preview.
- `assets/project-icons/` — self-contained SVG icons for Recent Builds and featured projects. Incident Graph, Cog in a Corp, Nurse Handover, and StepMania use the same original illustrations as the [GitHub profile](https://github.com/harrisong/harrisong). Featured title icons are decorative, with the adjacent heading supplying their accessible name. For a new Recent Builds icon, match the lowercase repository name and add it to `projectIcons` in `js/site.js`; unrecognized projects use the generic code icon.
- **Official app icons:** PeerPhotos and OpenTax reference their upstream SVGs directly, matching the GitHub profile and following future logo changes. Sources: [PeerPhotos SVG master](https://github.com/harrisong/peer-photos/blob/main/assets/peerphotos-icon.svg) (Apache-2.0 upstream) and [OpenTax app icon](https://github.com/harrisong/open-tax/blob/main/public/icon.svg) (AGPL-3.0-only upstream).
- `js/site.js` — current copyright year and the client-side GitHub feed.
- `js/canvas-surface.js` — high-density 2D canvas rendering, resize redraws, and logical pointer coordinates for the playground. Games use `surface.width` / `surface.height` for their coordinate system; the canvas bitmap dimensions are physical screen pixels.
- `js/puzzle-engines.js`, `js/extra-games.js` — 2048 and Snake rules, rendering, keyboard/swipe controls, and optional local best scores. 2048 supports undo and continued play past 2048; Snake has three speeds and pauses when the page is hidden or another experiment is selected. Direct links: `playground.html#merge` and `#snake`.
- `playground.html`, `css/playground.css`, `app.js`, and the root experiment scripts — the original interactive games, clocks, and visualizers.
- `puzzles.js` — Sliding Tiles (3 × 3 / 4 × 4), Lights Out (3 × 3 / 5 × 5), and six 5 × 5 Nonograms. All three use DOM buttons with arrow-key navigation, Enter/Space activation, undo, and restart. Sliding Tiles and Lights Out generate solvable boards; Lights Out also offers hints. Nonogram has a touch-friendly fill/mark-empty tool and optional right-click marking. Direct links: `playground.html#sliding`, `#lightsout`, and `#nonogram`.
- `js/tabletop-engines.js`, `js/tabletop.js`, `css/tabletop.css` — local Shobu and compact Catan. Shobu enforces both move phases, legal pushes, and complete-turn undo. Catan supports 3–4 players, snake-order setup, a randomized 19-hex island, dice/production, finite resource banks, roads/settlements/cities, the robber/discards/stealing, 4:1 bank trades, and accepted/declined player trades. This compact edition scores buildings to 10 points and omits development cards, ports, and bonus awards. Direct links: `playground.html#shobu` and `#catan`.
- `js/systems-engine.js`, `js/systems-game.js`, `css/systems.css` — **Keep It Running**, the portfolio’s playable engineering showcase at `playground.html#systems`. Its homepage feature links visitors directly to the challenge.

## Keep It Running: engineering showcase

Visitors configure an API tier, database capacity, a read-through cache, and a bounded queue for ten forecast traffic waves. The goal is to deliver 95% of requests within 500 ms while spending at most 320 credits. Workloads include traffic spikes, a slow database, write-heavy demand, cold cache keys, and a worker outage. The default seed is `2026`; a regression test verifies that it can be won within budget.

The pure engine generates each seeded request trace before simulating an architecture. It advances in 50 ms ticks through four seconds of arrivals and a drain period, tracks requests through worker and database slots, expires queued/in-flight requests after 1.2 seconds, and explicitly accounts for overload and outage failures. A worker waiting for the database still occupies its slot. Read-cache hits take 25 ms; database reads populate a three-second TTL, and writes invalidate the key.

Graphs, delivered-request p95, cache hit rate, utilization, SLO attainment, and the decision log all come from that model. The SLO denominator includes failed requests. Versioned JSON replay files contain only the seed and decisions; importing a replay recalculates all outcomes and supports continuing partial runs. The UI has no background game loop, uses standard keyboard/touch controls, and preserves the run across experiment switches. The in-game **Under the hood** panel links to the engine and tests.

The primary contact button and footer link to [Cheuk Ming Ng’s LinkedIn profile](https://www.linkedin.com/in/cheuk-ming-ng-85958542/). To add a résumé, place the document in the repository and link to it from the contact section.

## Automatic GitHub projects

The Recent Builds grid uses the username in its `data-github-user` attribute. As soon as a visitor opens the page, the browser requests the 100 most recently pushed repositories from GitHub’s public API and displays the first six eligible projects. Clicking **Load more projects** below the grid reveals the next six, until all eligible projects from that response are visible. New public projects appear automatically on the next visit or reload, or by clicking **Refresh projects**.

- Forks, archived/disabled repositories, this site, and projects already in the featured grid are excluded. Featured cards identify their repository with `data-repository`.
- Repository descriptions, language/topics, source links, and last-push dates populate the cards. Existing fallback cards retain their custom titles, illustrations, and engineering notes when their repository is selected. A missing or blank API description keeps the curated summary; uncurated projects use the generic source-code prompt.
- **Play now** opens the known games directly in a new tab: StepMania, Crary Bear, Better Together, Ignition, and Connect Four. **Read notes** opens the Engineering Notes site. These labels and known Pages fallbacks live in `projectLaunchLabels` in `js/site.js`. Ignition’s static demo supports solo races and local split-screen co-op. Future repositories get a **Launch project** link from a valid HTTP(S) repository homepage or their GitHub Pages URL when `has_pages` is enabled. Source links remain separate. Set the repository’s Website field on GitHub to use a custom demo domain.
- The first batch loads automatically on page load. Additional batches load only when the keyboard-accessible **Load more projects** button is activated. It moves focus to the first new project and disappears when the list is complete.
- The full eligible list is cached in the visitor’s browser for immediate display, then revalidated with GitHub on every visit or reload. **Refresh projects** also checks for updates without reloading the page. Saved results remain visible while refreshing, including any batches already revealed. Each refresh makes one API request with an eight-second timeout and HTTP cache revalidation; revealing additional batches uses the same response.
- Offline visits, API rate limits, invalid responses, or blocked browser storage are handled gracefully. The last cached results or original HTML cards remain available, with a visible failure message and a refresh button to retry.

The site deploys directly to GitHub Pages as static files. The API request is unauthenticated and requires no backend, build job, or GitHub token. Adjust `batchSize` or the exclusions in `js/site.js` to change the feed.

## Publishing

GitHub Pages serves the root of `master`. Push updates to `master` to publish at [harrisonng.dev](https://harrisonng.dev/). `.nojekyll` keeps deployment as plain static files, and `CNAME` sets the custom domain. All local asset paths are relative, so a project-path preview also works.

## Browser checks

Run the dependency-free game-rule and deterministic simulation checks with Node.js 18 or newer:

```sh
node --test tests/*.test.cjs
```

Verify desktop and mobile layouts, keyboard navigation, in-page anchors, project links, and the playground selector. The homepage supports reduced-motion preferences and remains usable with JavaScript disabled. The Earth Clock experiment uses Three.js from a CDN and needs WebGL.

Playground canvases redraw at the displayed size multiplied by `devicePixelRatio`, including after resizing or switching monitors. The Earth Clock sets its WebGL pixel ratio separately. Wide trie and Minesweeper boards scroll within their panels to keep text and cells legible; clock tiles use flat, high-contrast styling. When changing rendering code, check standard/Retina pixel densities, resized board hit targets, and that game state and pixel-art previews survive a resize.

The Earth Clock uses a lossless 4096 × 2048 land mask and about 35,000 vector coastline points derived from Natural Earth v5.1.2’s 1:50m geography (see `assets/earth-map-LICENSE.txt`). The mask shader keeps land edges crisp, a separate 3D coastline layer retains detail at high pixel densities, and the latitude/longitude grid is drawn procedurally. Regenerate the assets with `python3 scripts/build-earth-assets.py /path/to/ne_50m_land.geojson` (requires Pillow); the source URL is in the script and license file.

Two raised, offset great-circle lanes connect Seattle and Hong Kong: amber toward Hong Kong and cyan toward Seattle, with moving pulses and endpoint rings. The **Pacific view** frames both cities. **Energy flow** and **Auto-rotate** are independent controls; the initial view holds the globe still while energy flows. Reduced-motion preferences start both effects paused. GPU animation and the sidebar’s stream indicators pause when the experiment or browser tab is hidden. Geography loads only when Earth Clock is selected, and city clocks stay usable if WebGL or map assets fail.

City times use IANA time zones with daylight-saving support; a UTC solar-position approximation drives geographic day/night lighting. The displayed city-time difference updates from 16 hours in Seattle’s winter to 15 in summer. The connection length is the approximately 10,414 km great-circle distance; energy lanes are a visual effect. Check both flow directions, independent motion controls, mouse/touch/keyboard rotation, city locating, standard/Retina displays, reduced motion, and map/WebGL fallbacks when editing the clock.
