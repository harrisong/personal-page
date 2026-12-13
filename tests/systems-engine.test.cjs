const test = require('node:test');
const assert = require('node:assert/strict');
const { SystemsGame, waves, simulate, workload, cost, BUDGET } = require('../js/systems-engine.js');

const balanced = { replicas: 3, database: 2, cache: true, queue: true };

test('the workload is deterministic and independent of architecture', () => {
    const before = workload(2026, 4);
    simulate(2026, 4, balanced);
    assert.deepEqual(workload(2026, 4), before);
    assert.notDeepEqual(workload(2027, 4), before);
    assert.deepEqual(simulate(2026, 4, balanced), simulate(2026, 4, balanced));
});

test('requests are conserved through delivery, overload, timeouts, and outages', () => {
    for (const seed of [0, 1, 2026, 4294967295]) {
        for (let wave = 0; wave < waves.length; wave++) {
            for (const config of [balanced, { replicas: 1, database: 1, cache: false, queue: false }]) {
                const result = simulate(seed, wave, config);
                assert.equal(result.offered, workload(seed, wave).length);
                assert.equal(result.completed + Object.values(result.failures).reduce((a, b) => a + b, 0), result.offered);
                assert.equal(result.completed, result.latencies.length);
                assert.equal(result.onTime, result.latencies.filter(latency => latency <= 500).length);
                assert.ok(result.hits <= result.reads);
                assert.ok(result.peakQueue <= (config.queue ? 60 : 0));
                assert.ok(result.workerUtilization >= 0 && result.workerUtilization <= 1);
                assert.ok(result.databaseUtilization >= 0 && result.databaseUtilization <= 1);
                assert.equal(result.samples.at(-1).queued, 0);
                assert.equal(result.samples.at(-1).active, 0);
                if (result.latencies.length) {
                    const sorted = [...result.latencies].sort((a, b) => a - b);
                    assert.equal(result.p95, sorted[Math.ceil(sorted.length * .95) - 1]);
                }
            }
        }
    }
});

test('a warm read cache bypasses work, while more workers cannot eliminate database contention', () => {
    const uncached = simulate(2026, 8, { replicas: 2, database: 1, cache: false, queue: true });
    const cached = simulate(2026, 8, { replicas: 2, database: 1, cache: true, queue: true });
    assert.ok(cached.hits > 0);
    assert.ok(cached.onTime > uncached.onTime);
    const spareCapacity = { replicas: 5, database: 4, cache: false, queue: true };
    const quiet = simulate(2026, 0, spareCapacity);
    const quietCached = simulate(2026, 0, { ...spareCapacity, cache: true });
    assert.equal(quiet.completed, quietCached.completed);
    assert.ok(quietCached.databaseUtilization < quiet.databaseUtilization);
    const starved = simulate(2026, 7, { replicas: 5, database: 1, cache: false, queue: true });
    const provisioned = simulate(2026, 7, { replicas: 5, database: 4, cache: false, queue: true });
    assert.ok(provisioned.completed > starved.completed);
    assert.ok(provisioned.onTime > starved.onTime);
    assert.ok(starved.databaseUtilization > .85);
});

test('outages fail in-flight work; queues are bounded and can add latency', () => {
    const outage = simulate(2026, 5, balanced);
    assert.ok(outage.failures.outage > 0);
    const config = { replicas: 1, database: 1, cache: false, queue: false };
    const immediate = simulate(2026, 8, config);
    const buffered = simulate(2026, 8, { ...config, queue: true });
    assert.ok(immediate.failures.overload > 0);
    assert.equal(immediate.peakQueue, 0);
    assert.equal(buffered.peakQueue, 60);
    assert.ok(buffered.failures.timeout > 0);
    assert.ok(buffered.p95 > immediate.p95);
});

test('configuration and budget errors do not change the run', () => {
    const game = new SystemsGame();
    assert.throws(() => game.run({ ...balanced, replicas: 0 }));
    assert.throws(() => game.run({ ...balanced, queue: 'true' }));
    assert.equal(game.spent, 0);
    const config = { replicas: 5, database: 4, cache: true, queue: true };
    for (let i = 0; i < 6; i++) game.run(config);
    const before = JSON.stringify(game);
    assert.throws(() => game.run(config), /credits/);
    assert.equal(JSON.stringify(game), before);
    assert.equal(game.spent, cost(config) * 6);
    assert.ok(game.spent <= BUDGET);
});

test('the default challenge has a winning architecture schedule within budget', () => {
    const game = new SystemsGame(2026);
    const schedule = [
        [2, 1, false, false], [2, 1, true, false], [2, 2, true, true], [5, 4, true, true],
        [4, 3, false, true], [3, 2, true, true], [5, 3, true, true], [5, 4, false, false],
        [4, 2, true, true], [2, 1, true, true]
    ];
    schedule.forEach(([replicas, database, cache, queue]) => game.run({ replicas, database, cache, queue }));
    assert.equal(game.finished, true);
    assert.equal(game.summary().won, true);
    assert.ok(game.summary().reliability >= .95);
    assert.ok(game.spent <= BUDGET);
    assert.throws(() => game.run(balanced), /complete/);
    const replay = JSON.parse(JSON.stringify(game.replay()));
    const restored = SystemsGame.fromReplay(replay);
    assert.deepEqual(restored.summary(), game.summary());
    assert.deepEqual(restored.history, game.history);
});

test('partial replays can continue, invalid replays are rejected, and decisions are copied', () => {
    const game = new SystemsGame(42);
    const config = { ...balanced };
    game.run(config);
    config.replicas = 1;
    assert.equal(game.history[0].config.replicas, 3);
    const restored = SystemsGame.fromReplay(game.replay());
    restored.run(balanced);
    game.run(balanced);
    assert.deepEqual(restored.history, game.history);
    for (const data of [null, {}, { version: 2, seed: 1, decisions: [] }, { version: 1, decisions: [] }, { version: 1, seed: -1, decisions: [] }, { version: 1, seed: 1, decisions: Array(11).fill(balanced) }, { version: 1, seed: 1, decisions: [{ ...balanced, database: 8 }] }]) assert.throws(() => SystemsGame.fromReplay(data));
});
