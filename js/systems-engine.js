// Deterministic request simulation. No DOM, wall clock, or network dependencies.
(() => {
    const VERSION = 1;
    const BUDGET = 320;
    const SLO = 500;
    const TIMEOUT = 1200;
    const waves = [
        { name: 'A quiet launch', rate: 14, reads: .8, brief: 'A small, read-heavy service. Establish a baseline before you scale.' },
        { name: 'Word gets around', rate: 24, reads: .85, brief: 'Most visitors ask for the same content. Repeated reads are an opportunity.' },
        { name: 'The first traffic spike', rate: 42, reads: .9, brief: 'Traffic almost doubles. Find the bottleneck before adding capacity.' },
        { name: 'The database slows', rate: 32, reads: .75, event: 'slow-db', brief: 'Database work takes 4× longer from seconds 1–3. Protect it from unnecessary reads.' },
        { name: 'Checkout rush', rate: 38, reads: .25, brief: 'Three quarters of requests are writes. A read cache cannot absorb them.' },
        { name: 'One worker goes offline', rate: 44, reads: .85, event: 'worker-outage', brief: 'One replica fails from seconds 0.8–2.8. Its in-flight requests fail too.' },
        { name: 'A cold, long tail', rate: 64, reads: .9, event: 'cold-cache', brief: 'Visitors request unfamiliar content across 256 keys. Cache hit rate will fall.' },
        { name: 'The write-heavy peak', rate: 50, reads: .2, brief: 'The busiest write workload of the launch. Both application and database capacity matter.' },
        { name: 'Front-page traffic', rate: 90, reads: .95, brief: 'The largest wave is mostly popular reads. More traffic need not mean more infrastructure.' },
        { name: 'A steady landing', rate: 28, reads: .75, brief: 'Demand settles. Right-size the service and finish within budget.' }
    ];
    const cost = config => config.replicas * 4 + config.database * 6 + (config.cache ? 3 : 0) + (config.queue ? 2 : 0);
    const validConfig = config => config && Number.isInteger(config.replicas) && config.replicas >= 1 && config.replicas <= 5 &&
        Number.isInteger(config.database) && config.database >= 1 && config.database <= 4 && typeof config.cache === 'boolean' && typeof config.queue === 'boolean';
    const percentile = (values, fraction) => {
        if (!values.length) return 0;
        const sorted = values.slice().sort((a, b) => a - b);
        return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
    };
    function randomSource(seed) {
        let state = seed >>> 0;
        return () => {
            state += 0x6D2B79F5;
            let value = state;
            value = Math.imul(value ^ value >>> 15, value | 1);
            value ^= value + Math.imul(value ^ value >>> 7, value | 61);
            return ((value ^ value >>> 14) >>> 0) / 4294967296;
        };
    }

    function workload(seed, index) {
        const wave = waves[index];
        const random = randomSource(seed + index * 104729);
        const requests = [];
        for (let time = 0; time < 4000; time += 50) {
            const expected = wave.rate / 20;
            const count = Math.floor(expected) + Number(random() < expected % 1);
            for (let i = 0; i < count; i++) {
                const read = random() < wave.reads;
                const key = wave.event === 'cold-cache' ? `cold-${Math.floor(random() * 256)}` : `page-${Math.floor(random() * (random() < .8 ? 8 : 32))}`;
                requests.push({ id: requests.length, arrival: time, read, key, cpu: 40 + Math.floor(random() * 40), db: (read ? 60 : 100) + Math.floor(random() * 40) });
            }
        }
        return requests;
    }

    function simulate(seed, index, config, existingCache = [], clock = 0) {
        if (!validConfig(config) || !waves[index]) throw new Error('Invalid simulation configuration.');
        const wave = waves[index];
        // The trace is generated before executing it: topology changes cannot change the workload.
        const trace = workload(seed, index);
        const cache = new Map(config.cache ? existingCache : []);
        const slots = Array(config.replicas * 2).fill(null);
        const queue = [];
        const outcomes = [];
        const samples = [];
        let cursor = 0, hits = 0, peakQueue = 0, workerBusy = 0, databaseBusy = 0, workerCapacity = 0;
        const finish = (request, at, reason = '') => {
            outcomes.push({ id: request.id, latency: at - request.arrival, reason, onTime: !reason && at - request.arrival <= SLO });
            if (!reason && config.cache) {
                if (request.read) cache.set(request.key, clock + at + 3000);
                else cache.delete(request.key); // Writes invalidate cached reads of that key.
            }
        };
        for (let time = 0; time <= 5200; time += 50) {
            const outage = wave.event === 'worker-outage' && time >= 800 && time < 2800;
            const capacity = Math.max(0, slots.length - (outage ? 2 : 0));
            slots.forEach((request, slot) => {
                if (!request) return;
                if (slot >= capacity) { finish(request, time, 'outage'); slots[slot] = null; }
                else if (time - request.arrival >= TIMEOUT) { finish(request, time, 'timeout'); slots[slot] = null; }
                else if (request.stage === 'database' && request.ready <= time) { finish(request, time); slots[slot] = null; }
            });
            for (let i = queue.length - 1; i >= 0; i--) {
                if (time - queue[i].arrival >= TIMEOUT) finish(queue.splice(i, 1)[0], time, 'timeout');
            }
            let databaseCount = slots.filter(request => request?.stage === 'database').length;
            slots.filter(request => request?.stage === 'cpu' && request.ready <= time).sort((a, b) => a.arrival - b.arrival || a.id - b.id).forEach(request => {
                if (databaseCount >= config.database * 2) return;
                request.stage = 'database';
                request.ready = time + request.db * (wave.event === 'slow-db' && time >= 1000 && time < 3000 ? 4 : 1);
                databaseCount++;
            });
            const admit = request => {
                const slot = slots.findIndex((value, index) => value === null && index < capacity);
                if (slot < 0) return false;
                slots[slot] = { ...request, stage: 'cpu', ready: time + request.cpu };
                return true;
            };
            while (queue.length && admit(queue[0])) queue.shift();
            while (cursor < trace.length && trace[cursor].arrival <= time) {
                const request = trace[cursor++];
                if (config.cache && request.read && (cache.get(request.key) || 0) > clock + time) {
                    // Cache hits do not extend TTL; only a database read refreshes it.
                    hits++;
                    outcomes.push({ id: request.id, latency: 25, reason: '', onTime: true });
                } else if (!admit(request)) {
                    if (config.queue && queue.length < 60) queue.push(request);
                    else finish(request, time, 'overload');
                }
            }
            peakQueue = Math.max(peakQueue, queue.length);
            if (time < 4000) {
                workerBusy += slots.filter(Boolean).length;
                workerCapacity += capacity;
                databaseBusy += slots.filter(request => request?.stage === 'database').length;
            }
            if (time % 200 === 0) samples.push({ time, queued: queue.length, active: slots.filter(Boolean).length, database: slots.filter(request => request?.stage === 'database').length, completed: outcomes.filter(result => !result.reason).length, failed: outcomes.filter(result => result.reason).length });
        }
        if (outcomes.length !== trace.length || queue.length || slots.some(Boolean)) throw new Error('Request accounting failed.');
        const latencies = outcomes.filter(result => !result.reason).map(result => result.latency);
        const failures = { overload: 0, timeout: 0, outage: 0 };
        outcomes.forEach(result => { if (result.reason) failures[result.reason]++; });
        return {
            offered: trace.length, completed: latencies.length, onTime: outcomes.filter(result => result.onTime).length,
            p95: percentile(latencies, .95), latencies, hits, reads: trace.filter(request => request.read).length,
            failures, peakQueue, samples, workerUtilization: workerCapacity ? workerBusy / workerCapacity : 0,
            databaseUtilization: databaseBusy / (80 * config.database * 2),
            cache: [...cache].filter(([, expires]) => expires > clock + 5250), clock: clock + 5250
        };
    }

    class SystemsGame {
        constructor(seed = 2026) {
            if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Seed must be a 32-bit unsigned integer.');
            this.seed = seed;
            this.history = [];
            this.spent = 0;
            this.cache = [];
            this.clock = 0;
        }

        get finished() { return this.history.length === waves.length || BUDGET - this.spent < 10; }

        run(config) {
            if (this.finished) throw new Error('This run is complete. Start a new run to try another architecture.');
            if (!validConfig(config)) throw new Error('Choose a valid service configuration.');
            const price = cost(config);
            if (this.spent + price > BUDGET) throw new Error(`This wave costs ${price} credits; you have ${BUDGET - this.spent}. Reduce capacity before running it.`);
            const result = simulate(this.seed, this.history.length, config, this.cache, this.clock);
            this.spent += price;
            this.cache = result.cache;
            this.clock = result.clock;
            const entry = { config: { replicas: config.replicas, database: config.database, cache: config.cache, queue: config.queue }, price, ...result };
            this.history.push(entry);
            return entry;
        }

        summary() {
            const offered = this.history.reduce((sum, wave) => sum + wave.offered, 0);
            const onTime = this.history.reduce((sum, wave) => sum + wave.onTime, 0);
            const completed = this.history.reduce((sum, wave) => sum + wave.completed, 0);
            const reliability = offered ? onTime / offered : 0;
            return { offered, onTime, completed, reliability, p95: percentile(this.history.flatMap(wave => wave.latencies), .95),
                won: this.history.length === waves.length && reliability >= .95,
                score: Math.round(850 * reliability + 150 * (BUDGET - this.spent) / BUDGET) };
        }

        replay() { return { version: VERSION, seed: this.seed, decisions: this.history.map(entry => ({ ...entry.config })) }; }

        static fromReplay(data) {
            if (!data || data.version !== VERSION || !Number.isInteger(data.seed) || !Array.isArray(data.decisions) || data.decisions.length > waves.length || !data.decisions.every(validConfig)) throw new Error('Use a version 1 replay with a numeric seed and up to 10 valid decisions.');
            const game = new SystemsGame(data.seed);
            data.decisions.forEach(config => game.run(config));
            return game;
        }
    }

    const engine = { SystemsGame, waves, cost, simulate, workload, BUDGET, SLO, TIMEOUT, VERSION };
    if (typeof module !== 'undefined' && module.exports) module.exports = engine;
    else window.SystemsEngine = engine;
})();
