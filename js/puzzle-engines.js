// Pure game rules, shared by the playground and dependency-free Node tests.
(() => {
    const directions = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
    const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };

    class MergeGame {
        constructor(random = Math.random) {
            this.random = random;
            this.reset();
        }

        reset() {
            this.board = Array(16).fill(0);
            this.score = 0;
            this.previous = null;
            this.spawn();
            this.spawn();
        }

        spawn() {
            const empty = this.board.map((value, index) => value === 0 ? index : -1).filter(index => index >= 0);
            if (!empty.length) return;
            this.board[empty[Math.floor(this.random() * empty.length)]] = this.random() < 0.9 ? 2 : 4;
        }

        move(direction) {
            if (!directions[direction] || this.over) return false;
            const next = [...this.board];
            let points = 0;
            for (let line = 0; line < 4; line++) {
                const indices = Array.from({ length: 4 }, (_, step) => {
                    if (direction === 'left') return line * 4 + step;
                    if (direction === 'right') return line * 4 + 3 - step;
                    if (direction === 'up') return step * 4 + line;
                    return (3 - step) * 4 + line;
                });
                const values = indices.map(index => this.board[index]).filter(Boolean);
                const merged = [];
                for (let i = 0; i < values.length; i++) {
                    if (values[i] === values[i + 1]) {
                        merged.push(values[i] * 2);
                        points += values[i] * 2;
                        i++;
                    } else merged.push(values[i]);
                }
                indices.forEach((index, i) => { next[index] = merged[i] || 0; });
            }
            if (next.every((value, index) => value === this.board[index])) return false;
            this.previous = { board: [...this.board], score: this.score };
            this.board = next;
            this.score += points;
            this.spawn();
            return true;
        }

        undo() {
            if (!this.previous) return false;
            this.board = this.previous.board;
            this.score = this.previous.score;
            this.previous = null;
            return true;
        }

        get won() { return this.board.some(value => value >= 2048); }

        get over() {
            if (this.board.includes(0)) return false;
            return this.board.every((value, index) =>
                (index % 4 === 3 || value !== this.board[index + 1]) &&
                (index >= 12 || value !== this.board[index + 4]));
        }
    }

    class SnakeGame {
        constructor(size = 20, random = Math.random) {
            this.size = size;
            this.random = random;
            this.reset();
        }

        reset() {
            const head = Math.floor(this.size / 2) * this.size + Math.floor(this.size / 2);
            this.body = [head, head - 1, head - 2];
            this.direction = 'right';
            this.queue = [];
            this.score = 0;
            this.over = false;
            this.won = false;
            this.spawnFood();
        }

        spawnFood() {
            const occupied = new Set(this.body);
            const free = Array.from({ length: this.size ** 2 }, (_, index) => index).filter(index => !occupied.has(index));
            this.food = free.length ? free[Math.floor(this.random() * free.length)] : null;
        }

        turn(direction) {
            const previous = this.queue[this.queue.length - 1] || this.direction;
            if (!directions[direction] || this.over || this.queue.length >= 2 || direction === previous || direction === opposite[previous]) return false;
            this.queue.push(direction);
            return true;
        }

        tick() {
            if (this.over) return;
            this.direction = this.queue.shift() || this.direction;
            const [dx, dy] = directions[this.direction];
            const x = this.body[0] % this.size + dx;
            const y = Math.floor(this.body[0] / this.size) + dy;
            const next = y * this.size + x;
            const eating = next === this.food;
            const obstacles = eating ? this.body : this.body.slice(0, -1);
            if (x < 0 || x >= this.size || y < 0 || y >= this.size || obstacles.includes(next)) {
                this.over = true;
                return;
            }
            this.body.unshift(next);
            if (eating) {
                this.score += 10;
                this.spawnFood();
                this.won = this.food === null;
                this.over = this.won;
            } else this.body.pop();
        }
    }

    const engines = { MergeGame, SnakeGame };
    if (typeof module !== 'undefined' && module.exports) module.exports = engines;
    else window.PlaygroundEngines = engines;
})();
