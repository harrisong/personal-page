// The portfolio is fully readable and navigable without JavaScript.
document.querySelectorAll('[data-year]').forEach(element => {
    element.textContent = new Date().getFullYear();
});

// GitHub Pages serves this file as-is. The public API is fetched in the browser.
(() => {
    const grid = document.querySelector('[data-github-user]');
    const template = document.getElementById('github-project-template');
    const status = document.getElementById('github-project-status');
    const controls = document.getElementById('github-project-controls');
    const progress = document.getElementById('github-project-progress');
    const moreButton = document.getElementById('github-project-more');
    const refreshButton = document.getElementById('github-project-refresh');
    if (!grid || !template || !status || !controls || !progress || !moreButton || !refreshButton) return;

    const user = grid.dataset.githubUser;
    const batchSize = 6;
    // Version 2 caches the full eligible list, rather than one display batch.
    const cacheKey = `github-projects:v2:${user}`;
    const excluded = new Set(['personal-page', ...Array.from(
        document.querySelectorAll('.project-grid [data-repository]'),
        card => card.dataset.repository.toLowerCase()
    )]);
    const curatedCards = new Map(Array.from(grid.children, card => [
        card.dataset.repository.toLowerCase(), card.cloneNode(true)
    ]));
    const projectIcons = new Set([
        'threads-followers', 'ignition-clone', 'crary-bear', 'line-dog-game',
        'stepmania-songs-importer', 'learngo', 'tldr-whatsapp-photos-articles',
        'connect-four', 'crispapple', 'notes'
    ]);
    // Verified sites also work with repository metadata cached before deployment.
    const projectLaunchLabels = new Map([
        ['stepmania-browser', 'Play now'],
        ['crary-bear', 'Play now'],
        ['line-dog-game', 'Play now'],
        ['ignition-clone', 'Play now'],
        ['connect-four', 'Play now'],
        ['notes', 'Read notes']
    ]);
    const dateFormatter = new Intl.DateTimeFormat('en', {
        month: 'short', year: 'numeric', timeZone: 'UTC'
    });
    let projects = [];
    let visibleCount = 0;
    let isLoading = false;
    let refreshFailed = false;

    function selectProjects(repositories) {
        if (!Array.isArray(repositories)) return [];
        const seen = new Set();
        return repositories.filter(repo => {
            if (!repo || typeof repo.name !== 'string' ||
                !/^(?!\.{1,2}$)[\w.-]{1,100}$/.test(repo.name) ||
                typeof repo.owner?.login !== 'string' ||
                repo.owner.login.toLowerCase() !== user.toLowerCase() ||
                repo.private !== false || repo.fork !== false ||
                repo.archived !== false || repo.disabled === true ||
                !Number.isFinite(Date.parse(repo.pushed_at))) return false;

            const name = repo.name.toLowerCase();
            if (excluded.has(name) || seen.has(name)) return false;
            seen.add(name);
            return true;
        }).sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at));
    }

    function projectLaunchUrl(repo) {
        if (repo.name.toLowerCase() === 'notes') return 'https://notes.harrisonng.dev/';
        if (typeof repo.homepage === 'string' && repo.homepage.trim()) {
            try {
                const url = new URL(repo.homepage);
                if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
                    !['github.com', 'www.github.com', 'api.github.com'].includes(url.hostname)) {
                    return url.href;
                }
            } catch {
                // Invalid homepage metadata can still fall back to a GitHub Pages demo.
            }
        }
        if (repo.has_pages === true || projectLaunchLabels.has(repo.name.toLowerCase())) {
            const site = `${user.toLowerCase()}.github.io`;
            const path = repo.name.toLowerCase() === site ? '' : `${encodeURIComponent(repo.name)}/`;
            return `https://${site}/${path}`;
        }
        return null;
    }

    function createCard(repo) {
        const curated = curatedCards.get(repo.name.toLowerCase());
        const card = (curated || template.content.firstElementChild).cloneNode(true);
        const title = card.querySelector('h3');
        const link = card.querySelector('[data-project-source]');
        card.dataset.repository = repo.name;
        if (!curated) title.textContent = repo.name;

        if (projectIcons.has(repo.name.toLowerCase())) {
            const icon = card.querySelector('.recent-icon');
            const image = document.createElement('img');
            image.src = `assets/project-icons/${repo.name.toLowerCase()}.svg`;
            image.alt = '';
            image.width = 80;
            image.height = 86;
            image.loading = 'lazy';
            image.decoding = 'async';
            icon.className = 'recent-icon';
            icon.replaceChildren(image);
        }

        // API content is always text; repository links use a fixed GitHub origin.
        const descriptionElement = card.querySelector('[data-project-description]');
        const description = typeof repo.description === 'string' && repo.description.trim()
            ? repo.description.trim()
            : descriptionElement.textContent.trim() || 'Explore the source code and project documentation on GitHub.';
        descriptionElement.textContent = description.length > 240
            ? `${description.slice(0, 237).trimEnd()}…` : description;
        link.href = `https://github.com/${encodeURIComponent(user)}/${encodeURIComponent(repo.name)}`;
        link.setAttribute('aria-label', `View ${title.textContent} source`);

        const launchUrl = projectLaunchUrl(repo);
        if (launchUrl) {
            const launch = card.querySelector('[data-project-launch]') || document.createElement('a');
            const label = projectLaunchLabels.get(repo.name.toLowerCase()) || 'Launch project';
            launch.dataset.projectLaunch = '';
            launch.className = 'project-launch';
            launch.href = launchUrl;
            launch.target = '_blank';
            launch.rel = 'noopener noreferrer';
            launch.textContent = `${label} `;
            launch.setAttribute('aria-label', `${label}: ${title.textContent} (opens in a new tab)`);
            const arrow = document.createElement('span');
            arrow.textContent = '↗\uFE0E';
            arrow.setAttribute('aria-hidden', 'true');
            launch.append(arrow);
            link.after(launch);

            if (repo.name.toLowerCase() === 'ignition-clone') {
                const note = document.createElement('p');
                note.className = 'recent-detail';
                note.textContent = 'Browser demo: solo races and local split-screen co-op.';
                card.querySelector('[data-project-description]').after(note);
            }
        }

        if (!curated) {
            const tags = card.querySelector('.tags');
            const topics = Array.isArray(repo.topics) ? repo.topics : [];
            const labels = [...new Set([repo.language, ...topics].filter(
                label => typeof label === 'string' && label.trim()
            ))].slice(0, 3);
            labels.forEach(label => {
                const tag = document.createElement('li');
                tag.textContent = label;
                tags.append(tag);
            });
            if (!labels.length) tags.remove();
        }

        const updated = document.createElement('time');
        updated.dateTime = new Date(repo.pushed_at).toISOString();
        updated.textContent = `Updated ${dateFormatter.format(new Date(repo.pushed_at))}`;
        card.querySelector('.project-note').replaceChildren(updated);
        return card;
    }

    function updateFeedControls() {
        const hasMore = visibleCount < projects.length;
        controls.hidden = false;
        moreButton.hidden = !hasMore;
        refreshButton.disabled = isLoading;
        progress.textContent = !projects.length ? '' : hasMore
            ? `${projects.length - visibleCount} more projects to explore.`
            : 'All recent projects loaded.';
        if (isLoading) {
            status.textContent = 'Checking GitHub for the latest projects…';
        } else if (refreshFailed) {
            status.textContent = projects.length
                ? 'Couldn’t refresh GitHub. Showing saved projects. Try refreshing again.'
                : 'Couldn’t load GitHub. Showing selected projects. Try refreshing again.';
        } else {
            const activity = grid.dataset.feedState === 'live' ? 'Latest' : 'Saved';
            status.textContent = `${activity} GitHub activity · ${visibleCount} of ${projects.length} projects`;
        }
    }

    function appendProjects(count = batchSize, moveFocus = false) {
        if (visibleCount >= projects.length) return;
        const fragment = document.createDocumentFragment();
        const nextCount = Math.min(visibleCount + count, projects.length);
        projects.slice(visibleCount, nextCount).forEach(repo => {
            fragment.append(createCard(repo));
        });
        const firstNewCard = fragment.firstElementChild;
        grid.append(fragment);
        visibleCount = nextCount;

        updateFeedControls();
        if (moveFocus) firstNewCard.querySelector('a').focus({ preventScroll: true });
    }

    function renderProjects(repositories, source) {
        const selected = selectProjects(repositories);
        if (!selected.length) return false;

        // A background cache refresh keeps the reader's expanded list and focus.
        const focusedRepository = grid.contains(document.activeElement)
            ? document.activeElement.closest('[data-repository]')?.dataset.repository : null;
        const focusedAction = document.activeElement.matches('[data-project-launch]')
            ? '[data-project-launch]' : '[data-project-source]';
        const count = Math.max(visibleCount, batchSize);
        projects = selected;
        visibleCount = 0;
        grid.replaceChildren();
        grid.dataset.feedState = source;
        appendProjects(count);
        if (focusedRepository) {
            Array.from(grid.children).find(card => card.dataset.repository === focusedRepository)
                ?.querySelector(focusedAction)?.focus({ preventScroll: true });
        }
        return true;
    }

    async function loadProjects() {
        if (isLoading) return;
        isLoading = true;
        refreshFailed = false;

        // Cached cards make the feed immediate, but never skip the live check.
        if (!projects.length) {
            try {
                const cached = JSON.parse(localStorage.getItem(cacheKey));
                if (cached && Number.isFinite(cached.savedAt)) {
                    renderProjects(cached.repositories, 'cached');
                }
            } catch {
                // Storage may be disabled or contain outdated data; fetching still works.
            }
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        if (!projects.length) grid.dataset.feedState = 'loading';
        updateFeedControls();

        try {
            const response = await fetch(
                `https://api.github.com/users/${encodeURIComponent(user)}/repos?type=owner&sort=pushed&direction=desc&per_page=100`,
                {
                    headers: { Accept: 'application/vnd.github+json' },
                    credentials: 'omit',
                    cache: 'no-cache',
                    signal: controller.signal
                }
            );
            if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
            const repositories = selectProjects(await response.json());
            if (!renderProjects(repositories, 'live')) throw new Error('No eligible repositories');

            try {
                localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), repositories }));
            } catch {
                // A full or unavailable cache should not interrupt the live feed.
            }
        } catch {
            // Rate limits, offline visits, and timeouts retain useful project cards.
            grid.dataset.feedState = projects.length ? 'cached' : 'fallback';
            refreshFailed = true;
        } finally {
            clearTimeout(timeout);
            isLoading = false;
            updateFeedControls();
        }
    }

    moreButton.addEventListener('click', () => appendProjects(batchSize, true));
    refreshButton.addEventListener('click', loadProjects);

    // Refresh on every visit so the latest projects are ready before scrolling.
    loadProjects();
})();
