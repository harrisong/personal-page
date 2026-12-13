// A thin browser view over the deterministic, independently testable simulation.
const systemsGame = (() => {
    const { SystemsGame, waves, cost, BUDGET, SLO } = SystemsEngine;
    const byId = id => document.getElementById(`systems${id}`);
    const percent = value => `${(value * 100).toFixed(1)}%`;
    const make = (tag, text) => { const element = document.createElement(tag); if (text !== undefined) element.textContent = text; return element; };
    const svg = (tag, attrs, text) => {
        const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));
        if (text !== undefined) element.textContent = text;
        return element;
    };

    return {
        importVersion: 0,

        init() {
            this.game = new SystemsGame();
            byId('Controls').addEventListener('submit', event => {
                event.preventDefault();
                try {
                    const result = this.game.run(this.configuration());
                    this.render();
                    byId('Status').textContent = `Wave ${this.game.history.length} complete. ${result.onTime} of ${result.offered} requests met the deadline. ${BUDGET - this.game.spent} credits remain.`;
                    if (this.game.finished) byId('Debrief').focus({ preventScroll: true });
                } catch (error) { byId('Status').textContent = error.message; }
            });
            byId('Config').addEventListener('change', () => this.renderPlan());
            byId('New').addEventListener('click', () => {
                try {
                    if (!byId('Seed').value.trim()) throw new Error('Enter a workload seed from 0 to 4294967295.');
                    const game = new SystemsGame(Number(byId('Seed').value));
                    this.importVersion++;
                    this.game = game;
                    this.setConfiguration({ replicas: 2, database: 1, cache: false, queue: false });
                    this.render();
                    byId('Status').textContent = 'New workload ready. The same seed lets you compare a different architecture fairly.';
                } catch (error) { byId('Status').textContent = error.message; }
            });
            byId('Export').addEventListener('click', () => {
                const blob = new Blob([JSON.stringify(this.game.replay(), null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const link = make('a');
                link.href = url;
                link.download = `keep-it-running-${this.game.seed}.json`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                byId('Status').textContent = 'Replay exported. Load this JSON to reproduce the workload, decisions, and results.';
            });
            byId('Import').addEventListener('change', async event => {
                const file = event.target.files[0];
                if (!file) return;
                const version = ++this.importVersion;
                try {
                    if (file.size > 65536) throw new Error('Replay files must be smaller than 64 KB.');
                    const text = await file.text();
                    if (version !== this.importVersion) return;
                    const game = SystemsGame.fromReplay(JSON.parse(text));
                    this.game = game;
                    byId('Seed').value = game.seed;
                    this.setConfiguration(game.history.at(-1)?.config || { replicas: 2, database: 1, cache: false, queue: false });
                    this.render();
                    byId('Status').textContent = `Reproduced ${game.history.length} waves from seed ${game.seed}. Every metric was recalculated from the decisions.`;
                } catch (error) {
                    if (version === this.importVersion) byId('Status').textContent = `Could not load replay: ${error.message}`;
                } finally { event.target.value = ''; }
            });
            this.render();
            if ('ResizeObserver' in window) {
                this.chartObserver = new ResizeObserver(([entry]) => {
                    if (entry.contentRect.width > 0 && Math.abs(entry.contentRect.width - this.chartWidth) > 1) {
                        this.renderChart(this.game.history.at(-1));
                    }
                });
                this.chartObserver.observe(byId('Chart'));
            }
        },

        configuration() {
            return { replicas: Number(byId('Replicas').value), database: Number(byId('Database').value), cache: byId('Cache').checked, queue: byId('Queue').checked };
        },

        setConfiguration(config) {
            byId('Replicas').value = config.replicas;
            byId('Database').value = config.database;
            byId('Cache').checked = config.cache;
            byId('Queue').checked = config.queue;
        },

        renderPlan() {
            const config = this.configuration();
            const next = waves[this.game.history.length];
            byId('Cost').textContent = `${cost(config)} credits`;
            byId('WorkerDetail').textContent = `${config.replicas} replicas · ${config.replicas * 2} slots`;
            byId('DatabaseDetail').textContent = `${config.database * 2} query slots`;
            byId('CacheDetail').textContent = config.cache ? '3-second TTL' : 'Bypassed';
            byId('CacheNode').classList.toggle('is-bypassed', !config.cache);
            byId('QueueDetail').textContent = config.queue ? 'FIFO admission queue · 60 requests maximum · 1.2-second timeout' : 'Admission queue disabled · excess traffic is rejected';
            byId('IngressDetail').textContent = next && !this.game.finished ? `${next.rate} req/s` : 'Run complete';
        },

        render() {
            const game = this.game;
            const summary = game.summary();
            const last = game.history.at(-1);
            const next = waves[game.history.length];
            byId('SeedLabel').textContent = `SEED ${game.seed} · REPRODUCIBLE`;
            byId('Progress').textContent = `${game.history.length} / ${waves.length}`;
            byId('Reliability').textContent = summary.offered ? percent(summary.reliability) : '—';
            byId('Budget').textContent = `${BUDGET - game.spent}`;
            byId('WaveLabel').textContent = game.finished ? 'RUN COMPLETE' : `WAVE ${String(game.history.length + 1).padStart(2, '0')} / 10`;
            byId('WaveTitle').textContent = game.finished ? 'Time to read the results.' : next.name;
            byId('Brief').textContent = game.finished ? 'Use the decision log to find what worked, export a reproducible run, or try the same workload with a different architecture.' : next.brief;
            byId('Forecast').textContent = game.finished ? `${summary.offered} requests simulated · ${game.spent} credits spent` : `${next.rate} requests/second · ${Math.round(next.reads * 100)}% reads · 4-second traffic window`;
            byId('Run').disabled = game.finished;
            byId('Run').textContent = game.finished ? 'Run complete' : `Run wave ${game.history.length + 1} →`;
            byId('Config').disabled = game.finished;
            byId('Export').disabled = !game.history.length;
            byId('P95').textContent = last?.completed ? `${last.p95} ms` : '—';
            byId('Hits').textContent = last?.reads ? percent(last.hits / last.reads) : '—';
            byId('Failures').textContent = last ? `${last.offered - last.completed} / ${last.offered}` : '—';
            byId('Insight').textContent = last ? this.insight(last) : 'Plan capacity, run a wave, then use the measurements to guide your next decision.';
            byId('Debrief').hidden = !game.finished;
            if (game.finished) {
                byId('Result').textContent = `${summary.won ? 'Launch held.' : 'A launch worth learning from.'} ${summary.score} / 1000`;
                byId('ResultDetail').textContent = `${percent(summary.reliability)} met the 500 ms deadline across ${game.history.length} waves. ${summary.offered - summary.completed} failed and ${summary.completed - summary.onTime} arrived late. ${BUDGET - game.spent} credits remain. ${summary.won ? 'You met the launch SLO within budget.' : game.history.length < waves.length ? 'The budget ran out before the launch finished. Try right-sizing earlier waves.' : 'The launch SLO is 95%. Revisit the costly bottlenecks in your decision log and try again.'}`;
            }
            const rows = game.history.map((entry, index) => {
                const row = make('tr');
                [`${index + 1} · ${waves[index].name}`, `${entry.config.replicas} / ${entry.config.database}`, `${entry.config.cache ? 'On' : 'Off'} / ${entry.config.queue ? 'On' : 'Off'}`, entry.price, percent(entry.onTime / entry.offered), entry.completed ? `${entry.p95} ms` : '—'].forEach(text => row.appendChild(make('td', text)));
                return row;
            });
            if (!rows.length) { const row = make('tr'), cell = make('td', 'Your first decision starts the log.'); cell.colSpan = 6; row.appendChild(cell); rows.push(row); }
            byId('History').replaceChildren(...rows);
            this.renderChart(last);
            this.renderPlan();
        },

        insight(result) {
            const observations = [];
            if (result.failures.outage) observations.push(`${result.failures.outage} in-flight requests were lost with the failed replica; spare replicas keep accepting traffic while it is offline.`);
            if (result.databaseUtilization > .8) observations.push(`Database utilization reached ${percent(result.databaseUtilization)}. Workers waiting on queries still occupy their slots; scaling only the API can leave that bottleneck intact.`);
            else if (result.workerUtilization > .8) observations.push(`Workers were occupied ${percent(result.workerUtilization)} of the traffic window. Compare another replica with a cache for repeated reads.`);
            if (result.p95 > SLO) observations.push(`Delivered p95 exceeded the SLO. The queue peaked at ${result.peakQueue}; buffering protects admission, not latency.`);
            if (result.hits) observations.push(`${result.hits} cache hits avoided the API and database.`);
            if (!observations.length) observations.push(`Worker utilization was ${percent(result.workerUtilization)} and database utilization ${percent(result.databaseUtilization)}. Use the next forecast to decide whether to keep this headroom or save credits.`);
            return observations.slice(0, 2).join(' ');
        },

        renderChart(result) {
            const chart = byId('Chart');
            // Use displayed pixels as SVG units so labels stay readable on phones.
            this.chartWidth = chart.clientWidth;
            const width = Math.max(240, this.chartWidth || 600);
            chart.setAttribute('viewBox', `0 0 ${width} 190`);
            chart.replaceChildren();
            if (!result) {
                chart.appendChild(svg('text', { x: width / 2, y: 100, 'text-anchor': 'middle', class: 'systems-chart-label' }, 'Run a wave to see the system respond.'));
                chart.setAttribute('aria-label', 'No wave has run yet.');
                return;
            }
            const peak = Math.max(4, ...result.samples.flatMap(sample => [sample.queued, sample.active, sample.database]));
            const max = Math.ceil(peak / 4) * 4;
            const x = time => 35 + time / 5200 * (width - 52);
            const y = value => 158 - value / max * 140;
            for (let i = 0; i <= 4; i++) {
                const count = max / 4 * i;
                chart.append(svg('line', { x1: 35, x2: width - 17, y1: y(count), y2: y(count), class: 'systems-chart-grid' }), svg('text', { x: 25, y: y(count) + 3, 'text-anchor': 'end', class: 'systems-chart-label' }, count));
            }
            for (const time of [0, 2000, 4000, 5200]) chart.appendChild(svg('text', { x: x(time), y: 179, 'text-anchor': 'middle', class: 'systems-chart-label' }, `${time / 1000}s`));
            chart.appendChild(svg('line', { x1: x(4000), x2: x(4000), y1: 18, y2: 158, stroke: '#6b8175', 'stroke-dasharray': '3 4' }));
            for (const [field, color] of [['active', '#a7d2ba'], ['database', '#92bfe2'], ['queued', '#e8b975']]) {
                chart.appendChild(svg('polyline', { points: result.samples.map(sample => `${x(sample.time)},${y(sample[field])}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
            }
            chart.setAttribute('aria-label', `Last wave: ${result.offered} requests, ${result.completed} delivered, ${result.offered - result.completed} failed. Queue peaked at ${result.peakQueue}. Worker utilization ${percent(result.workerUtilization)}, database utilization ${percent(result.databaseUtilization)}. Arrivals stop at 4 seconds; all requests resolve by 5.2 seconds.`);
        }
    };
})();
