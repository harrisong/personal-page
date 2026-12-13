// Shared board helpers. Keep buttons in place during play to preserve focus.
const puzzleUI = {
    neighbors(index, size) {
        const row = Math.floor(index / size);
        const col = index % size;
        return [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]
            .filter(([r, c]) => r >= 0 && r < size && c >= 0 && c < size)
            .map(([r, c]) => r * size + c);
    },

    shuffle(values) {
        for (let i = values.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [values[i], values[j]] = [values[j], values[i]];
        }
        return values;
    },

    createCells(board, size, activate) {
        board.replaceChildren();
        board.style.setProperty('--puzzle-size', size);
        const cells = Array.from({ length: size * size }, (_, index) => {
            const cell = document.createElement('button');
            cell.type = 'button';
            cell.className = 'puzzle-cell';
            cell.dataset.index = index;
            cell.tabIndex = index === 0 ? 0 : -1;
            cell.addEventListener('click', () => activate(index));
            cell.addEventListener('focus', () => {
                cells.forEach(button => { button.tabIndex = button === cell ? 0 : -1; });
            });
            cell.addEventListener('keydown', event => {
                if (event.altKey || event.ctrlKey || event.metaKey) return;
                const directions = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
                const direction = directions[event.key];
                if (!direction) return;
                event.preventDefault();
                const row = Math.floor(index / size) + direction[0];
                const col = index % size + direction[1];
                if (row >= 0 && row < size && col >= 0 && col < size) {
                    cells[row * size + col].focus();
                }
            });
            board.appendChild(cell);
            return cell;
        });
        return cells;
    },

    bindControls(id, game) {
        document.getElementById(`${id}New`).addEventListener('click', () => game.newPuzzle());
        document.getElementById(`${id}Restart`).addEventListener('click', () => game.restart());
        document.getElementById(`${id}Undo`).addEventListener('click', () => game.undo());
    },

    position(index, size) {
        return `Row ${Math.floor(index / size) + 1}, column ${index % size + 1}`;
    }
};

// ========================================
// SLIDING TILES
// ========================================
const slidingGame = {
    init() {
        this.boardElement = document.getElementById('slidingBoard');
        this.status = document.getElementById('slidingStatus');
        puzzleUI.bindControls('sliding', this);
        document.getElementById('slidingSize').addEventListener('change', () => this.newPuzzle());
        this.newPuzzle();
    },

    newPuzzle() {
        this.size = Number(document.getElementById('slidingSize').value);
        this.board = Array.from({ length: this.size ** 2 }, (_, index) => (index + 1) % (this.size ** 2));
        let blank = this.board.length - 1;
        let previous = -1;
        // Shuffle by legal moves from the goal: every starting board is solvable.
        for (let step = 0; step < this.size ** 2 * 20; step++) {
            const choices = puzzleUI.neighbors(blank, this.size).filter(index => index !== previous);
            const next = choices[Math.floor(Math.random() * choices.length)];
            [this.board[blank], this.board[next]] = [this.board[next], this.board[blank]];
            previous = blank;
            blank = next;
        }
        if (this.isSolved()) {
            const next = puzzleUI.neighbors(blank, this.size)[0];
            [this.board[blank], this.board[next]] = [this.board[next], this.board[blank]];
        }
        this.initial = [...this.board];
        this.cells = puzzleUI.createCells(this.boardElement, this.size, index => this.move(index));
        this.restart();
    },

    restart() {
        this.board = [...this.initial];
        this.history = [];
        this.render();
    },

    isSolved() {
        return this.board.every((value, index) => value === (index + 1) % this.board.length);
    },

    move(index) {
        if (this.isSolved()) return;
        const blank = this.board.indexOf(0);
        if (!puzzleUI.neighbors(blank, this.size).includes(index)) return;
        this.history.push(blank);
        [this.board[blank], this.board[index]] = [this.board[index], this.board[blank]];
        this.render();
        if (this.boardElement.contains(document.activeElement)) this.cells[blank].focus();
    },

    undo() {
        if (!this.history.length) return;
        const previous = this.history.pop();
        const blank = this.board.indexOf(0);
        [this.board[blank], this.board[previous]] = [this.board[previous], this.board[blank]];
        this.render();
    },

    render() {
        const solved = this.isSolved();
        const neighbors = puzzleUI.neighbors(this.board.indexOf(0), this.size);
        this.cells.forEach((cell, index) => {
            const value = this.board[index];
            cell.textContent = value || '';
            cell.classList.toggle('is-empty', value === 0);
            cell.classList.toggle('is-correct', value !== 0 && value === index + 1);
            cell.setAttribute('aria-disabled', String(solved || !neighbors.includes(index)));
            cell.setAttribute('aria-label', `${puzzleUI.position(index, this.size)}: ${value ? `tile ${value}` : 'empty gap'}`);
        });
        const moves = `${this.history.length} ${this.history.length === 1 ? 'move' : 'moves'}`;
        this.status.textContent = solved ? `In order! Solved in ${moves}.` : `${moves} · Put the tiles in numerical order.`;
        document.getElementById('slidingUndo').disabled = this.history.length === 0;
    }
};

// ========================================
// LIGHTS OUT
// ========================================
const lightsoutGame = {
    init() {
        this.boardElement = document.getElementById('lightsoutBoard');
        this.status = document.getElementById('lightsoutStatus');
        puzzleUI.bindControls('lightsout', this);
        document.getElementById('lightsoutSize').addEventListener('change', () => this.newPuzzle());
        document.getElementById('lightsoutHint').addEventListener('click', () => this.hint());
        this.newPuzzle();
    },

    newPuzzle() {
        this.size = Number(document.getElementById('lightsoutSize').value);
        this.board = Array(this.size ** 2).fill(false);
        const switches = puzzleUI.shuffle(Array.from({ length: this.board.length }, (_, index) => index));
        this.solution = new Set(switches.slice(0, Math.ceil(this.board.length / 2)));
        // Flips commute and cancel in pairs. Replaying these switches solves it.
        this.solution.forEach(index => this.flip(index));
        if (this.isSolved()) {
            this.flip(0);
            this.toggleSolution(0);
        }
        this.initial = [...this.board];
        this.initialSolution = [...this.solution];
        this.cells = puzzleUI.createCells(this.boardElement, this.size, index => this.press(index));
        this.restart();
    },

    restart() {
        this.board = [...this.initial];
        this.solution = new Set(this.initialSolution);
        this.history = [];
        this.hintIndex = -1;
        this.render();
    },

    isSolved() {
        return this.board.every(light => !light);
    },

    flip(index) {
        [index, ...puzzleUI.neighbors(index, this.size)].forEach(cell => {
            this.board[cell] = !this.board[cell];
        });
    },

    toggleSolution(index) {
        if (this.solution.has(index)) this.solution.delete(index);
        else this.solution.add(index);
    },

    press(index) {
        if (this.isSolved()) return;
        this.history.push(index);
        this.flip(index);
        this.toggleSolution(index);
        this.hintIndex = -1;
        this.render();
    },

    undo() {
        if (!this.history.length) return;
        const index = this.history.pop();
        this.flip(index);
        this.toggleSolution(index);
        this.hintIndex = -1;
        this.render();
    },

    hint() {
        if (this.isSolved()) return;
        this.hintIndex = this.solution.values().next().value;
        this.render();
        this.status.textContent = `Try the outlined light: ${puzzleUI.position(this.hintIndex, this.size).toLowerCase()}. It’s one step on a path to all off.`;
    },

    render() {
        const solved = this.isSolved();
        this.cells.forEach((cell, index) => {
            cell.textContent = this.board[index] ? '●' : '○';
            cell.classList.toggle('is-on', this.board[index]);
            cell.classList.toggle('is-hint', index === this.hintIndex);
            cell.setAttribute('aria-pressed', String(this.board[index]));
            cell.setAttribute('aria-disabled', String(solved));
            cell.setAttribute('aria-label', `${puzzleUI.position(index, this.size)}: light ${this.board[index] ? 'on' : 'off'}${index === this.hintIndex ? ', hint' : ''}`);
        });
        const moves = `${this.history.length} ${this.history.length === 1 ? 'move' : 'moves'}`;
        this.status.textContent = solved ? `All off! Solved in ${moves}.` : `${moves} · ${this.board.filter(Boolean).length} lights on.`;
        document.getElementById('lightsoutUndo').disabled = this.history.length === 0;
        document.getElementById('lightsoutHint').disabled = solved;
    }
};

// ========================================
// NONOGRAM
// ========================================
const nonogramGame = {
    size: 5,
    puzzleIndex: -1,
    patterns: [
        { name: 'Heart', rows: ['01010', '11111', '11111', '01110', '00100'] },
        { name: 'Diamond', rows: ['00100', '01110', '11111', '01110', '00100'] },
        { name: 'Sailboat', rows: ['00100', '00110', '00111', '11111', '01100'] },
        { name: 'Mug', rows: ['11110', '10011', '10011', '11110', '00000'] },
        { name: 'Tree', rows: ['00100', '01110', '11111', '00100', '01110'] },
        { name: 'Arrow', rows: ['00100', '01110', '11111', '00100', '00100'] }
    ],

    init() {
        this.boardElement = document.getElementById('nonogramBoard');
        this.status = document.getElementById('nonogramStatus');
        puzzleUI.bindControls('nonogram', this);
        document.getElementById('nonogramFill').addEventListener('click', () => this.setTool(1));
        document.getElementById('nonogramCross').addEventListener('click', () => this.setTool(2));
        this.boardElement.addEventListener('contextmenu', event => {
            const cell = event.target.closest('.puzzle-cell');
            if (!cell) return;
            event.preventDefault();
            this.mark(Number(cell.dataset.index), 2);
        });
        this.newPuzzle();
    },

    clues(line) {
        const runs = [];
        let count = 0;
        [...line, 0].forEach(value => {
            if (value === 1) count++;
            else if (count) {
                runs.push(count);
                count = 0;
            }
        });
        return runs.length ? runs : [0];
    },

    line(board, index, column = false) {
        return Array.from({ length: this.size }, (_, offset) => board[column ? offset * this.size + index : index * this.size + offset]);
    },

    newPuzzle() {
        this.puzzleIndex = (this.puzzleIndex + 1) % this.patterns.length;
        const picture = this.patterns[this.puzzleIndex].rows.join('').split('').map(Number);
        this.rowClues = Array.from({ length: this.size }, (_, index) => this.clues(this.line(picture, index)));
        this.colClues = Array.from({ length: this.size }, (_, index) => this.clues(this.line(picture, index, true)));
        this.cells = puzzleUI.createCells(this.boardElement, this.size, index => this.mark(index, this.tool));
        this.cells.forEach((cell, index) => {
            const row = Math.floor(index / this.size);
            const col = index % this.size;
            cell.style.gridRow = row + 2;
            cell.style.gridColumn = col + 2;
            cell.setAttribute('aria-describedby', `nonogramRow${row} nonogramCol${col}`);
        });
        const corner = document.createElement('span');
        corner.className = 'nonogram-corner';
        corner.textContent = '5 × 5';
        corner.style.gridArea = '1 / 1';
        this.boardElement.appendChild(corner);
        this.rowLabels = this.rowClues.map((clue, index) => this.createClue(clue, index, false));
        this.colLabels = this.colClues.map((clue, index) => this.createClue(clue, index, true));
        this.restart();
    },

    createClue(clue, index, column) {
        const label = document.createElement('span');
        label.className = `nonogram-clue ${column ? 'column' : 'row'}-clue`;
        label.id = `nonogram${column ? 'Col' : 'Row'}${index}`;
        label.setAttribute('aria-label', `${column ? 'Column' : 'Row'} ${index + 1} clues: ${clue.join(', ')}`);
        label.style.gridRow = column ? 1 : index + 2;
        label.style.gridColumn = column ? index + 2 : 1;
        clue.forEach(number => {
            const value = document.createElement('span');
            value.textContent = number;
            label.appendChild(value);
        });
        this.boardElement.appendChild(label);
        return label;
    },

    restart() {
        this.board = Array(this.size ** 2).fill(0); // 0: unknown, 1: filled, 2: marked empty.
        this.history = [];
        this.setTool(1);
        this.render();
    },

    setTool(tool) {
        this.tool = tool;
        document.getElementById('nonogramFill').setAttribute('aria-pressed', String(tool === 1));
        document.getElementById('nonogramCross').setAttribute('aria-pressed', String(tool === 2));
    },

    mark(index, tool) {
        if (this.solved) return;
        this.history.push({ index, value: this.board[index] });
        this.board[index] = this.board[index] === tool ? 0 : tool;
        this.render();
    },

    undo() {
        if (!this.history.length) return;
        const { index, value } = this.history.pop();
        this.board[index] = value;
        this.render();
    },

    render() {
        let matchingLines = 0;
        for (let index = 0; index < this.size; index++) {
            const rowMatches = this.clues(this.line(this.board, index)).join(',') === this.rowClues[index].join(',');
            const colMatches = this.clues(this.line(this.board, index, true)).join(',') === this.colClues[index].join(',');
            this.rowLabels[index].classList.toggle('is-complete', rowMatches);
            this.colLabels[index].classList.toggle('is-complete', colMatches);
            matchingLines += Number(rowMatches) + Number(colMatches);
        }
        // Judge the clues themselves; crosses are optional working notes.
        this.solved = matchingLines === this.size * 2;
        this.cells.forEach((cell, index) => {
            const value = this.board[index];
            cell.textContent = value === 2 ? '×' : '';
            cell.classList.toggle('is-filled', value === 1);
            cell.classList.toggle('is-crossed', value === 2);
            cell.setAttribute('aria-disabled', String(this.solved));
            cell.setAttribute('aria-label', `${puzzleUI.position(index, this.size)}: ${['unknown', 'filled', 'marked empty'][value]}`);
        });
        const progress = `Puzzle ${this.puzzleIndex + 1} of ${this.patterns.length}`;
        this.status.textContent = this.solved
            ? `${progress} · Picture found: ${this.patterns[this.puzzleIndex].name}!`
            : `${progress} · ${matchingLines} of ${this.size * 2} lines match.`;
        document.getElementById('nonogramUndo').disabled = this.history.length === 0;
    }
};
