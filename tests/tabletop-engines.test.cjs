const test = require('node:test');
const assert = require('node:assert/strict');
const { ShobuGame, CatanGame, resources } = require('../js/tabletop-engines.js');

function setup(game) {
    const order = [];
    while (game.phase.startsWith('setup-')) {
        const type = game.phase.slice(6);
        if (type === 'settlement') order.push(game.player);
        assert.equal(game.build(type, game.legalSites(type)[0]), true);
    }
    return order;
}
function fund(game, player, amounts) {
    for (const [resource, count] of Object.entries(amounts)) {
        game.players[player].cards[resource] += count;
        game.bank[resource] -= count;
    }
}
function conserved(game) {
    resources.forEach(resource => {
        assert.equal(game.bank[resource] + game.players.reduce((sum, player) => sum + player.cards[resource], 0), 19);
        assert.ok(game.bank[resource] >= 0);
        assert.ok(game.players.every(player => player.cards[resource] >= 0));
    });
}

test('Shobu enforces home boards, matching opposite-color moves, and complete-turn undo', () => {
    const game = new ShobuGame();
    const initial = structuredClone(game.boards);
    assert.equal(game.move(0, 12, 8), false);
    assert.equal(game.move(2, 12, 0), false);
    assert.equal(game.move(2, 12, 8), true);
    assert.equal(game.phase, 'aggressive');
    assert.equal(game.move(0, 12, 8), false);
    assert.equal(game.move(3, 12, 4), false);
    assert.equal(game.move(3, 12, 8), true);
    assert.equal(game.player, 2);
    assert.ok(game.moves().every(move => move.board < 2));
    game.undo();
    assert.equal(game.player, 1);
    assert.deepEqual(game.boards, initial);
    game.move(2, 12, 8);
    game.undo();
    assert.deepEqual(game.boards, initial);
});

test('Shobu rejects blocked pushes, jumps, and passive moves without a follow-up', () => {
    const game = new ShobuGame();
    game.boards[3] = Array(16).fill(0);
    game.boards[3][8] = 1;
    game.boards[3][4] = 2;
    game.boards[3][0] = 2;
    assert.equal(game.simulate(3, 8, -1, 0, 2, true), null);
    assert.equal(game.simulate(3, 8, -1, 0, 1, false), null);
    game.boards[3][0] = 1;
    assert.equal(game.simulate(3, 8, -1, 0, 1, true), null);
    game.boards[1] = game.boards[3] = [1, ...Array(15).fill(2)];
    assert.equal(game.move(2, 12, 8), false);
});

test('Shobu can push one stone two spaces, win by clearing any board, and undo a win', () => {
    const game = new ShobuGame();
    game.boards[3] = Array(16).fill(0);
    game.boards[3][8] = 1;
    game.boards[3][4] = 2;
    const pushed = game.simulate(3, 8, -1, 0, 2, true);
    assert.equal(pushed.cells[0], 1);
    assert.equal(pushed.cells.includes(2), false);
    assert.equal(game.move(2, 12, 4), true);
    assert.equal(game.move(3, 8, 0), true);
    assert.equal(game.winner, 1);
    assert.deepEqual(game.moves(), []);
    assert.equal(game.undo(), true);
    assert.equal(game.winner, 0);
    assert.equal(game.boards[3][4], 2);
});

test('Catan generates a connected 19-hex island and nonadjacent 6/8 tokens', () => {
    for (const rng of [() => 0, () => .5, () => .999, Math.random]) {
        const game = new CatanGame(4, rng);
        assert.equal(game.tiles.length, 19);
        assert.equal(game.nodes.length, 54);
        assert.equal(game.edges.length, 72);
        assert.deepEqual(game.tiles.filter(tile => tile.number).map(tile => tile.number).sort((a, b) => a - b), [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
        const red = game.tiles.filter(tile => [6, 8].includes(tile.number));
        red.forEach(a => red.filter(b => b.id !== a.id).forEach(b => assert.ok(!a.nodes.some(node => b.nodes.includes(node)))));
        assert.deepEqual(setup(game), [0, 1, 2, 3, 3, 2, 1, 0]);
        assert.equal(game.phase, 'roll');
        game.players.forEach((_, id) => assert.equal(game.points(id), 2));
        assert.equal(game.edges.filter(edge => edge.owner >= 0).length, 8);
        conserved(game);
    }
});

test('Catan building obeys phase, distance, cost, city upgrade, and blocked roads', () => {
    const game = new CatanGame();
    assert.equal(game.endTurn(), false);
    const site = game.legalSites('settlement')[0];
    assert.equal(game.build('settlement', site), true);
    assert.equal(game.build('road', game.edges.find(edge => edge.a !== site && edge.b !== site).id), false);
    game.build('road', game.legalSites('road')[0]);
    assert.ok(game.nodes[site].neighbors.every(id => !game.canBuild('settlement', id)));
    setup(game);
    assert.equal(game.build('city', site), false);
    game.random = () => .2;
    game.roll();
    assert.equal(game.roll(), false);
    fund(game, 0, { ore: 3, grain: 2 });
    assert.equal(game.build('city', site), true);
    assert.equal(game.nodes[site].level, 2);
    assert.equal(game.points(0), 3);
    assert.equal(game.build('city', site), false);
    conserved(game);
    const blank = new CatanGame();
    blank.phase = 'action';
    fund(blank, 0, { wood: 3, brick: 3 });
    const edge = blank.edges[0];
    blank.edges[0].owner = 0;
    blank.nodes[edge.b].owner = 1;
    blank.nodes[edge.b].level = 1;
    const through = blank.nodes[edge.b].edges.find(id => id !== 0);
    assert.equal(blank.canBuild('road', through), false);
});

test('Catan production pays cities twice, respects the robber, and handles bank shortages', () => {
    const game = new CatanGame();
    const tile = game.tiles.find(tile => tile.resource !== 'desert');
    game.nodes[tile.nodes[0]].owner = 0;
    game.nodes[tile.nodes[0]].level = 2;
    game.produce(tile.number);
    assert.equal(game.players[0].cards[tile.resource], 2);
    game.robber = tile.id;
    game.produce(tile.number);
    assert.equal(game.players[0].cards[tile.resource], 2);
    game.robber = game.tiles.findIndex(tile => tile.resource === 'desert');
    game.nodes[tile.nodes[2]].owner = 1;
    game.nodes[tile.nodes[2]].level = 1;
    fund(game, 2, { [tile.resource]: game.bank[tile.resource] - 1 });
    game.produce(tile.number);
    assert.equal(game.players[0].cards[tile.resource], 2);
    assert.equal(game.players[1].cards[tile.resource], 0);
    conserved(game);
});

test('Catan seven requires exact discards, then robber movement and a valid victim', () => {
    const game = new CatanGame();
    game.phase = 'roll';
    fund(game, 0, { wood: 9 });
    fund(game, 1, { ore: 2 });
    let die = 0;
    game.random = () => die++ % 2 ? .51 : .34;
    game.roll();
    assert.deepEqual(game.dice, [3, 4]);
    assert.equal(game.phase, 'discard');
    assert.equal(game.moveRobber(0), false);
    const discard = Object.fromEntries(resources.map(resource => [resource, 0]));
    assert.equal(game.discard({ ...discard, wood: 5 }), false);
    assert.equal(game.discard({ ...discard, wood: 4 }), true);
    assert.equal(game.phase, 'robber');
    assert.equal(game.moveRobber(game.robber), false);
    const tile = game.tiles.find(tile => tile.id !== game.robber);
    game.nodes[tile.nodes[0]].owner = 1;
    game.nodes[tile.nodes[0]].level = 1;
    assert.equal(game.moveRobber(tile.id), true);
    assert.equal(game.endTurn(), false);
    assert.equal(game.steal(2), false);
    assert.equal(game.steal(1), true);
    assert.equal(game.players[0].cards.ore, 1);
    assert.equal(game.phase, 'action');
    conserved(game);
});

test('Catan bank trades and consensual player trades conserve resources and reject invalid quantities', () => {
    const game = new CatanGame();
    game.phase = 'action';
    fund(game, 0, { wood: 10 });
    fund(game, 1, { ore: 2 });
    assert.equal(game.trade(-1, 'wood', 3, 'grain', 1), false);
    assert.equal(game.trade(-1, 'wood', 4, 'grain', 1), true);
    assert.equal(game.players[0].cards.grain, 1);
    assert.equal(game.trade(1, 'wood', -1, 'ore', 1), false);
    assert.equal(game.trade(1, 'wood', 1.5, 'ore', 1), false);
    assert.equal(game.trade(0, 'wood', 1, 'ore', 1), false);
    assert.equal(game.trade(1, 'wood', 2, 'ore', 1), true);
    assert.equal(game.players[0].cards.ore, 0);
    assert.equal(game.endTurn(), false);
    game.respondTrade(false);
    assert.equal(game.players[0].cards.wood, 6);
    game.trade(1, 'wood', 2, 'ore', 1);
    game.respondTrade(true);
    assert.equal(game.players[0].cards.ore, 1);
    assert.equal(game.players[1].cards.wood, 2);
    assert.equal(game.endTurn(), true);
    assert.equal(game.player, 1);
    conserved(game);
});

test('Catan wins at ten building points and locks further actions', () => {
    const game = new CatanGame();
    game.phase = 'action';
    [0, 1, 2, 3, 4, 5].forEach((id, index) => { game.nodes[id].owner = 0; game.nodes[id].level = index < 3 ? 2 : 1; });
    assert.equal(game.points(0), 9);
    fund(game, 0, { ore: 3, grain: 2 });
    assert.equal(game.build('city', 3), true);
    assert.equal(game.winner, 0);
    assert.equal(game.phase, 'finished');
    assert.equal(game.endTurn(), false);
    assert.equal(game.roll(), false);
    assert.equal(game.trade(-1, 'ore', 4, 'wood', 1), false);
});
