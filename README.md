# Cheuk Ming Ng — personal site

A concise engineering portfolio for [harrisonng.dev](https://harrisonng.dev), built with plain HTML, CSS, and a small progressive-enhancement script. The homepage is fully usable without JavaScript. Recent Builds fetches public repository metadata directly from GitHub in the browser.

## Preview locally

```sh
python3 -m http.server 8080
```

Open <http://localhost:8080>. No install or build step is required.

## Editing

- `index.html` — introduction, selected projects, recent builds, about, and LinkedIn contact link. Project summaries are based on the linked public repositories; the StepMania project is a port of the upstream engine. The Recent Builds cards are also the static fallback, and a `<template>` provides the layout for newly discovered projects.
- `style.css` — responsive portfolio styles and shared page framing.
- `assets/` — optimized versions of the original `avatar.png`, self-hosted Manrope font and license, favicon, and social preview.
- `js/site.js` — current copyright year and the client-side GitHub feed.
- `js/canvas-surface.js` — high-density 2D canvas rendering, resize redraws, and logical pointer coordinates for the playground. Games use `surface.width` / `surface.height` for their coordinate system; the canvas bitmap dimensions are physical screen pixels.
- `js/puzzle-engines.js`, `js/extra-games.js` — 2048 and Snake rules, rendering, keyboard/swipe controls, and optional local best scores. 2048 supports undo and continued play past 2048; Snake has three speeds and pauses when the page is hidden or another experiment is selected. Direct links: `playground.html#merge` and `#snake`.
- `playground.html`, `css/playground.css`, `app.js`, and the root experiment scripts — the original interactive games, clocks, and visualizers.
- `puzzles.js` — Sliding Tiles (3 × 3 / 4 × 4), Lights Out (3 × 3 / 5 × 5), and six 5 × 5 Nonograms. All three use DOM buttons with arrow-key navigation, Enter/Space activation, undo, and restart. Sliding Tiles and Lights Out generate solvable boards; Lights Out also offers hints. Nonogram has a touch-friendly fill/mark-empty tool and optional right-click marking. Direct links: `playground.html#sliding`, `#lightsout`, and `#nonogram`.

The primary contact button and footer link to [Cheuk Ming Ng’s LinkedIn profile](https://www.linkedin.com/in/cheuk-ming-ng-85958542/). To add a résumé, place the document in the repository and link to it from the contact section.

## Automatic GitHub projects

The Recent Builds grid uses the username in its `data-github-user` attribute. As the reader approaches it, the browser requests the 100 most recently pushed repositories from GitHub’s public API and displays the first six eligible projects. Clicking **Load more projects** below the grid reveals the next six, until all eligible projects from that response are visible. New public projects appear automatically after a cache refresh.

- Forks, archived/disabled repositories, this site, and projects already in the featured grid are excluded. Featured cards identify their repository with `data-repository`.
- Repository descriptions, language/topics, source links, and last-push dates populate the cards. Existing fallback cards retain their custom titles, illustrations, and engineering notes when their repository is selected.
- The first load uses `IntersectionObserver` with a 400-pixel look-ahead. Additional batches load only when the keyboard-accessible **Load more projects** button is activated. It moves focus to the first new project and disappears when the list is complete. Browsers without observer support fetch the initial batch immediately.
- The full eligible list is cached in the visitor’s browser for 15 minutes and refreshed when the feed is approached on the next visit or reload after expiry. Expired results remain visible while refreshing, including any batches already revealed. An uncached feed makes one API request with an eight-second timeout; revealing additional batches uses the same response.
- Offline visits, API rate limits, invalid responses, or blocked browser storage are handled gracefully. The last cached results or original HTML cards remain available.

The site deploys directly to GitHub Pages as static files. The API request is unauthenticated and requires no backend, build job, or GitHub token. Adjust `batchSize`, `cacheDuration`, the initial observer’s `rootMargin`, or the exclusions in `js/site.js` to change the feed.

## Publishing

GitHub Pages serves the root of `master`. Push updates to `master` to publish at [harrisonng.dev](https://harrisonng.dev/). `.nojekyll` keeps deployment as plain static files, and `CNAME` sets the custom domain. All local asset paths are relative, so a project-path preview also works.

## Browser checks

Run the dependency-free 2048 and Snake rule checks with Node.js 18 or newer:

```sh
node --test tests/puzzle-engines.test.cjs
```

Verify desktop and mobile layouts, keyboard navigation, in-page anchors, project links, and the playground selector. The homepage supports reduced-motion preferences and remains usable with JavaScript disabled. The Earth Clock experiment uses Three.js from a CDN and needs WebGL.

Playground canvases redraw at the displayed size multiplied by `devicePixelRatio`, including after resizing or switching monitors. The Earth Clock sets its WebGL pixel ratio separately. Wide trie and Minesweeper boards scroll within their panels to keep text and cells legible; clock tiles use flat, high-contrast styling. When changing rendering code, check standard/Retina pixel densities, resized board hit targets, and that game state and pixel-art previews survive a resize.

The Earth Clock uses a self-hosted 2048 × 1024 map derived from public-domain Natural Earth data (see `assets/earth-map-LICENSE.txt`). Its city cards use IANA time zones with daylight-saving support; a UTC solar-position approximation drives geographic day/night lighting. The globe supports pointer/touch dragging, arrow keys, city-locate buttons, and a rotation toggle. It initializes only when selected, pauses animation when hidden, and respects reduced-motion preferences. City times remain available if WebGL cannot initialize.
