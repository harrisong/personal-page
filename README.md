# Cheuk Ming Ng — personal site

A concise engineering portfolio for [harrisonng.dev](https://harrisonng.dev), built with plain HTML, CSS, and a small progressive-enhancement script. The homepage is fully usable without JavaScript. Recent Builds fetches public repository metadata directly from GitHub in the browser.

## Preview locally

```sh
python3 -m http.server 8080
```

Open <http://localhost:8080>. No install or build step is required.

## Editing

- `index.html` — introduction, selected projects, recent builds, about, and LinkedIn contact link. Project summaries are based on the linked public repositories; the StepMania project is a port of the upstream engine. The Recent Builds cards are also the static fallback, and a `<template>` provides the layout for newly discovered projects.
- `style.css` — responsive portfolio styles and shared playground framing.
- `assets/` — optimized versions of the original `avatar.png`, self-hosted Manrope font and license, favicon, and social preview.
- `js/site.js` — current copyright year and the client-side GitHub feed.
- `playground.html`, `css/playground.css`, `app.js`, and the root experiment scripts — the original interactive games, clocks, and visualizers.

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

Verify desktop and mobile layouts, keyboard navigation, in-page anchors, project links, and the playground selector. The homepage supports reduced-motion preferences and remains usable with JavaScript disabled. The Earth Clock experiment uses Three.js from a CDN and needs WebGL.
