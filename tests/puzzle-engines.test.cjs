const test = require('node:test');
const assert = require('node:assert/strict');
const { MergeGame, SnakeGame } = require('../js/puzzle-engines.js');

test('2048 merges each tile once and counts every resulting value', () => {
    const game = new MergeGame(() => 0);
    game.board = [2, 2, 2, 2, ...Array(12).fill(0)];
    assert.equal(game.move('left'), true);
    assert.deepEqual(game.board.slice(0, 4), [4, 4, 2, 0]);
    assert.equal(game.score, 8);
    game.board = [2, 2, 4, 0, ...Array(12).fill(0)];
    game.score = 0;
    game.move('left');
    assert.deepEqual(game.board.slice(0, 4), [4, 4, 2, 0]);
    assert.equal(game.score, 4, 'A freshly merged 4 must not merge again');
});

test('2048 handles direction ordering in rows and columns', () => {
    for (const [direction, indices, expected] of [
        ['left', [0, 1, 2, 3], [4, 8, 2, 0]],
        ['right', [3, 2, 1, 0], [4, 8, 0, 2]],
        ['up', [0, 4, 8, 12], [4, 8, 0, 0]],
        ['down', [12, 8, 4, 0], [4, 8, 0, 2]]
    ]) {
        const game = new MergeGame(() => 0);
        game.board.fill(0);
        indices.forEach((index, i) => { game.board[index] = [2, 2, 4, 4][i]; });
        game.move(direction);
        assert.deepEqual(indices.map(index => game.board[index]), expected, direction);
        assert.equal(game.score, 12);
        assert.equal(game.board.reduce((a, b) => a + b, 0), 14, 'Exactly one new 2 spawns after a move');
    }
});

test('2048 invalid/no-op moves preserve the board and undo snapshot', () => {
    const game = new MergeGame(() => 0);
    game.board = [2, 4, 0, 0, ...Array(12).fill(0)];
    const board = [...game.board];
    const previous = { board: Array(16).fill(0), score: 0 };
    game.previous = previous;
    assert.equal(game.move('left'), false);
    assert.equal(game.move('invalid'), false);
    assert.deepEqual(game.board, board);
    assert.equal(game.previous, previous);
});

test('2048 undo restores the pre-spawn board and score exactly once', () => {
    const game = new MergeGame(() => 0);
    game.board = [2, 2, 0, 0, ...Array(12).fill(0)];
    const board = [...game.board];
    game.score = 20;
    game.move('right');
    assert.equal(game.score, 24);
    assert.equal(game.undo(), true);
    assert.deepEqual(game.board, board);
    assert.equal(game.score, 20);
    assert.equal(game.undo(), false);
});

test('2048 recognizes game over and allows play after reaching 2048', () => {
    const game = new MergeGame(() => 0);
    game.board = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
    assert.equal(game.over, true);
    assert.equal(game.move('up'), false);
    game.board[14] = 2;
    assert.equal(game.over, false);
    game.board = [1024, 1024, ...Array(14).fill(0)];
    game.move('left');
    assert.equal(game.won, true);
    assert.equal(game.over, false);
    assert.equal(game.move('down'), true);
    game.reset();
    assert.equal(game.won, false);
    assert.equal(game.score, 0);
    assert.equal(game.board.filter(Boolean).length, 2);
});

test('Snake buffers two turns and prevents instantaneous reversals', () => {
    const game = new SnakeGame(4, () => 0);
    assert.equal(game.turn('left'), false);
    assert.equal(game.turn('up'), true);
    assert.equal(game.turn('down'), false);
    assert.equal(game.turn('left'), true);
    assert.equal(game.turn('down'), false, 'The two-turn queue is full');
    game.tick();
    assert.equal(game.body[0], 6);
    game.tick();
    assert.equal(game.body[0], 5);
    assert.equal(game.over, false);
});

test('Snake grows when eating and keeps food off its body', () => {
    const game = new SnakeGame(4, () => 0);
    game.food = 11;
    game.tick();
    assert.equal(game.body.length, 4);
    assert.equal(game.score, 10);
    assert.equal(game.body.includes(game.food), false);
});

test('Snake hits walls rather than wrapping and detects body collisions', () => {
    const game = new SnakeGame(4, () => 0);
    game.body = [7, 6, 5];
    game.tick();
    assert.equal(game.over, true);
    assert.equal(game.body[0], 7);
    game.reset();
    game.body = [5, 6, 10, 9, 8, 4];
    game.tick();
    assert.equal(game.over, true);
});

test('Snake may enter the space vacated by its tail', () => {
    const game = new SnakeGame(4, () => 0);
    game.body = [5, 6, 10, 9];
    game.direction = 'down';
    game.food = 0;
    game.tick();
    assert.equal(game.over, false);
    assert.deepEqual(game.body, [9, 5, 6, 10]);
});

test('Snake completes a full grid and resets its state cleanly', () => {
    const game = new SnakeGame(4, () => 0);
    game.body = [0, 4, 5, 6, 2, 3, 7, 11, 10, 9, 8, 12, 13, 14, 15];
    game.food = 1;
    game.tick();
    assert.equal(game.won, true);
    assert.equal(game.over, true);
    assert.equal(game.food, null);
    assert.equal(game.body.length, 16);
    game.reset();
    assert.equal(game.body.length, 3);
    assert.equal(game.score, 0);
    assert.equal(game.over, false);
    assert.equal(game.won, false);
    assert.deepEqual(game.queue, []);
});
