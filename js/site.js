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
    if (!grid || !template || !status || !controls || !progress || !moreButton) return;

    const user = grid.dataset.githubUser;
    const batchSize = 6;
    const cacheDuration = 15 * 60 * 1000;
    // Version 2 caches the full eligible list, rather than one display batch.
    const cacheKey = `github-projects:v2:${user}`;
    const excluded = new Set(['personal-page', ...Array.from(
        document.querySelectorAll('.project-grid [data-repository]'),
        card => card.dataset.repository.toLowerCase()
    )]);
    const curatedCards = new Map(Array.from(grid.children, card => [
        card.dataset.repository.toLowerCase(), card.cloneNode(true)
    ]));
    const dateFormatter = new Intl.DateTimeFormat('en', {
        month: 'short', year: 'numeric', timeZone: 'UTC'
    });
    let projects = [];
    let visibleCount = 0;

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

    function createCard(repo) {
        const curated = curatedCards.get(repo.name.toLowerCase());
        const card = (curated || template.content.firstElementChild).cloneNode(true);
        const title = card.querySelector('h3');
        const link = card.querySelector('.project-links a');
        card.dataset.repository = repo.name;
        if (!curated) title.textContent = repo.name;

        // API content is always text; repository links use a fixed GitHub origin.
        const description = typeof repo.description === 'string' && repo.description.trim()
            ? repo.description.trim()
            : 'Explore the source code and project documentation on GitHub.';
        card.querySelector('[data-project-description]').textContent = description.length > 240
            ? `${description.slice(0, 237).trimEnd()}…` : description;
        link.href = `https://github.com/${encodeURIComponent(user)}/${encodeURIComponent(repo.name)}`;
        link.setAttribute('aria-label', `View ${title.textContent} source`);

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

        const hasMore = visibleCount < projects.length;
        controls.hidden = false;
        moreButton.hidden = !hasMore;
        progress.textContent = hasMore
            ? `${projects.length - visibleCount} more projects to explore.`
            : 'All recent projects loaded.';
        const activity = grid.dataset.feedState === 'live' ? 'Latest' : 'Recent';
        status.textContent = `${activity} GitHub activity · ${visibleCount} of ${projects.length} projects`;
        if (moveFocus) firstNewCard.querySelector('a').focus({ preventScroll: true });
    }

    function renderProjects(repositories, source) {
        const selected = selectProjects(repositories);
        if (!selected.length) return false;

        // A background cache refresh keeps the reader's expanded list and focus.
        const focusedRepository = grid.contains(document.activeElement)
            ? document.activeElement.closest('[data-repository]')?.dataset.repository : null;
        const count = Math.max(visibleCount, batchSize);
        projects = selected;
        visibleCount = 0;
        grid.replaceChildren();
        grid.dataset.feedState = source;
        appendProjects(count);
        if (focusedRepository) {
            Array.from(grid.children).find(card => card.dataset.repository === focusedRepository)
                ?.querySelector('a').focus({ preventScroll: true });
        }
        return true;
    }

    async function loadProjects() {
        let hasCache = false;
        try {
            const cached = JSON.parse(localStorage.getItem(cacheKey));
            if (cached && Number.isFinite(cached.savedAt)) {
                hasCache = renderProjects(cached.repositories, 'cached');
                const age = Date.now() - cached.savedAt;
                if (hasCache && age >= 0 && age < cacheDuration) return;
            }
        } catch {
            // Storage may be disabled or contain outdated data; fetching still works.
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        if (!hasCache) grid.dataset.feedState = 'loading';

        try {
            const response = await fetch(
                `https://api.github.com/users/${encodeURIComponent(user)}/repos?type=owner&sort=pushed&direction=desc&per_page=100`,
                {
                    headers: { Accept: 'application/vnd.github+json' },
                    credentials: 'omit',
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
            grid.dataset.feedState = hasCache ? 'cached' : 'fallback';
        } finally {
            clearTimeout(timeout);
        }
    }

    moreButton.addEventListener('click', () => appendProjects(batchSize, true));

    // Fetch only when the reader approaches the feed. Older browsers can use
    // the same load-more button after an immediate initial fetch.
    if ('IntersectionObserver' in window) {
        const startObserver = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return;
            startObserver.disconnect();
            loadProjects();
        }, { rootMargin: '0px 0px 400px 0px' });
        startObserver.observe(grid);
    } else {
        loadProjects();
    }
})();
