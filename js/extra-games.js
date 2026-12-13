// Browser controls and rendering for the additional playground games.
const extraGames = (() => {
    const { MergeGame, SnakeGame } = PlaygroundEngines;
    const byId = id => document.getElementById(id);
    const text = (id, value) => {
        const element = byId(id);
        if (element.textContent !== String(value)) element.textContent = value;
    };

    function bestScore(name) {
        const key = `playground:${name}:best`;
        let best = 0;
        try {
            const saved = Number(localStorage.getItem(key));
            if (Number.isFinite(saved) && saved >= 0) best = saved;
        } catch { /* Scores work for this visit if storage is unavailable. */ }
        return score => {
            if (score > best) {
                best = score;
                try { localStorage.setItem(key, String(best)); } catch { /* Optional storage. */ }
            }
            return best;
        };
    }

    function directionControls(board, section, move, { swipe = true, pause } = {}) {
        const keys = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left' };
        board.addEventListener('keydown', event => {
            const direction = keys[event.key] || keys[event.key.toLowerCase()];
            if (direction) { event.preventDefault(); move(direction); }
            if (event.code === 'Space' && pause) {
                event.preventDefault();
                if (!event.repeat) pause();
            }
        });
        section.querySelectorAll('[data-direction]').forEach(button => {
            const activate = () => {
                move(button.dataset.direction);
                board.focus({ preventScroll: true });
            };
            let touchHandled = false;
            button.addEventListener('pointerdown', () => { touchHandled = false; });
            button.addEventListener('pointerup', event => {
                if (!event.isPrimary || !['touch', 'pen'].includes(event.pointerType)) return;
                const rect = button.getBoundingClientRect();
                if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
                // Touch browsers can suppress a synthetic click after a swipe.
                event.preventDefault();
                touchHandled = true;
                activate();
            });
            button.addEventListener('click', event => {
                if (touchHandled && event.detail !== 0) { touchHandled = false; return; }
                touchHandled = false;
                activate();
            });
        });
        if (!swipe) return;
        let start = null;
        board.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0) return;
            start = { x: event.clientX, y: event.clientY };
            board.setPointerCapture(event.pointerId);
            board.focus({ preventScroll: true });
        });
        board.addEventListener('pointerup', event => {
            if (!start) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            start = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
            move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        });
        board.addEventListener('pointercancel', () => { start = null; });
        board.addEventListener('lostpointercapture', () => { start = null; });
    }

    const merge = {
        init() {
            this.game = new MergeGame();
            this.best = bestScore('2048');
            this.board = byId('mergeBoard');
            this.cells = Array.from({ length: 16 }, (_, index) => {
                const cell = document.createElement('div');
                cell.className = 'merge-tile';
                const coordinate = document.createElement('span');
                coordinate.className = 'sr-only';
                coordinate.textContent = `Row ${Math.floor(index / 4) + 1}, column ${index % 4 + 1}: `;
                const value = document.createElement('span');
                cell.append(coordinate, value);
                this.board.append(cell);
                return { cell, value };
            });
            directionControls(this.board, byId('merge'), direction => {
                if (this.game.move(direction)) this.render();
            });
            byId('mergeNew').addEventListener('click', () => { this.game.reset(); this.render(); this.board.focus({ preventScroll: true }); });
            byId('mergeUndo').addEventListener('click', () => { this.game.undo(); this.render(); this.board.focus({ preventScroll: true }); });
            this.render();
        },

        render() {
            this.cells.forEach(({ cell, value }, index) => {
                const number = this.game.board[index];
                cell.dataset.value = number > 2048 ? 'high' : number;
                cell.classList.toggle('long-number', number >= 1024);
                value.textContent = number || 'Empty';
                value.className = number ? '' : 'sr-only';
            });
            text('mergeScore', this.game.score);
            text('mergeBest', this.best(this.game.score));
            byId('mergeUndo').disabled = !this.game.previous;
            text('mergeStatus', this.game.over ? 'No moves left. Undo your last move or start a new game.'
                : this.game.won ? '2048 reached! Keep going for a bigger tile.'
                : `Combine matching tiles. ${this.game.board.filter(value => !value).length} empty spaces left.`);
        }
    };

    const snake = {
        timer: null,
        state: 'ready',

        init() {
            this.game = new SnakeGame();
            this.best = bestScore('snake');
            this.canvas = byId('snakeCanvas');
            this.surface = new CanvasSurface(this.canvas, () => this.draw());
            this.ctx = this.surface.ctx;
            directionControls(this.canvas, byId('snake'), direction => {
                if (this.state === 'paused' || this.game.over) return;
                this.game.turn(direction);
                if (this.state === 'ready') this.start();
            }, { pause: () => this.toggle() });
            byId('snakeToggle').addEventListener('click', () => this.toggle());
            byId('snakeNew').addEventListener('click', () => this.reset());
            byId('snakeSpeed').addEventListener('change', () => {
                if (this.state === 'playing') { this.stopTimer(); this.startTimer(); }
            });
            document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
            this.render();
        },

        stopTimer() {
            clearInterval(this.timer);
            this.timer = null;
        },

        startTimer() {
            const speeds = { relaxed: 180, normal: 125, fast: 85 };
            this.timer = setInterval(() => {
                this.game.tick();
                if (this.game.over) { this.stopTimer(); this.state = 'over'; }
                this.render();
            }, speeds[byId('snakeSpeed').value] || speeds.normal);
        },

        start() {
            if (this.state === 'playing') return;
            if (this.game.over) this.game.reset();
            this.state = 'playing';
            this.canvas.focus({ preventScroll: true });
            this.startTimer();
            this.render();
        },

        pause() {
            if (this.state !== 'playing') return;
            this.stopTimer();
            this.state = 'paused';
            this.render();
        },

        toggle() { if (this.state === 'playing') this.pause(); else this.start(); },

        reset() {
            this.stopTimer();
            this.game.reset();
            this.state = 'ready';
            this.render();
        },

        render() {
            text('snakeScore', this.game.score);
            text('snakeBest', this.best(this.game.score));
            text('snakeToggle', this.state === 'playing' ? 'Pause' : this.state === 'paused' ? 'Resume' : this.state === 'over' ? 'Play again' : 'Start game');
            text('snakeStatus', this.game.won ? 'Every square filled. You win!'
                : this.state === 'over' ? `Game over. Final score: ${this.game.score}.`
                : this.state === 'paused' ? 'Paused. Resume when you’re ready.'
                : this.state === 'ready' ? 'Press Start game or a direction to begin.' : 'Collect the orange dots. Avoid the walls and your tail.');
            this.draw();
        },

        draw() {
            const ctx = this.ctx;
            const cell = this.surface.width / this.game.size;
            ctx.fillStyle = '#183b3a';
            ctx.fillRect(0, 0, this.surface.width, this.surface.height);
            ctx.strokeStyle = '#274e47';
            ctx.lineWidth = 1;
            for (let i = 1; i < this.game.size; i++) {
                ctx.beginPath();
                ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, this.surface.height);
                ctx.moveTo(0, i * cell); ctx.lineTo(this.surface.width, i * cell);
                ctx.stroke();
            }
            if (this.game.food !== null) {
                ctx.fillStyle = '#efb56e';
                ctx.beginPath();
                ctx.arc((this.game.food % this.game.size + 0.5) * cell, (Math.floor(this.game.food / this.game.size) + 0.5) * cell, cell * 0.3, 0, Math.PI * 2);
                ctx.fill();
            }
            this.game.body.forEach((position, index) => {
                ctx.fillStyle = index === 0 ? '#f1f0d9' : '#8fbea4';
                ctx.fillRect(position % this.game.size * cell + 2, Math.floor(position / this.game.size) * cell + 2, cell - 4, cell - 4);
            });
            const head = this.game.body[0];
            const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[this.game.direction];
            ctx.fillStyle = '#183b3a';
            for (const side of [-1, 1]) {
                ctx.beginPath();
                ctx.arc((head % this.game.size + 0.5) * cell + dx * 4 - dy * side * 4, (Math.floor(head / this.game.size) + 0.5) * cell + dy * 4 + dx * side * 4, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
            if (this.state !== 'playing') {
                ctx.fillStyle = '#183b3aeb';
                ctx.fillRect(30, this.surface.height / 2 - 42, this.surface.width - 60, 84);
                ctx.fillStyle = '#f4f3e5';
                ctx.font = '600 23px Manrope, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const message = this.state === 'ready' ? 'Ready when you are.' : this.state === 'paused' ? 'Take a breather.' : this.game.won ? 'Grid complete!' : 'One more round?';
                ctx.fillText(message, this.surface.width / 2, this.surface.height / 2);
            }
        }
    };

    return {
        init() { merge.init(); snake.init(); },
        setActive(id) { if (id !== 'snake') snake.pause(); }
    };
})();
