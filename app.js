// ========================================
// MAIN APPLICATION LOGIC
// ========================================

// Keep experiments linkable, including browser back/forward navigation.
function showSection(sectionId, updateHistory = true) {
    let selected = document.getElementById(sectionId);
    if (!selected || !selected.classList.contains('section')) {
        selected = document.getElementById('maze');
    }

    document.querySelectorAll('.section').forEach(section => {
        section.classList.toggle('active', section === selected);
    });
    document.getElementById('experiment-select').value = selected.id;
    document.title = `${selected.querySelector('h2').textContent} — Cheuk Ming Ng’s Playground`;
    CanvasSurface.refreshAll();
    earthClock.setActive(selected.id === 'earth');
    extraGames.setActive(selected.id);
    if (selected.id !== 'pop-the-lock') popTheLock.pause();

    if (selected.id !== 'pong') {
        pongGame.isPlaying = false;
        pongGame.keys = {};
    }

    if (updateHistory && location.hash !== `#${selected.id}`) {
        history.pushState(null, '', `#${selected.id}`);
    }
}

// ========================================
// PONG GAME FUNCTIONS
// ========================================
function startPong() {
    pongGame.start();
}

function resetPong() {
    pongGame.reset();
}

// ========================================
// MAZE GAME FUNCTIONS
// ========================================
function generateMaze() {
    mazeGame.generateMaze();
}

function solveMaze() {
    mazeGame.solveMaze();
}

function resetMaze() {
    mazeGame.resetMaze();
}

// ========================================
// SUDOKU GAME FUNCTIONS
// ========================================
function generateSudoku() {
    sudokuGame.generatePuzzle();
}

function solveSudoku() {
    sudokuGame.solveSudoku();
}

function resetSudoku() {
    sudokuGame.resetSudoku();
}

// ========================================
// TRIE SEARCH FUNCTIONS
// ========================================
function searchTrie() {
    const searchInput = document.getElementById('searchInput');
    trieGame.searchTerm = searchInput.value;
    trieGame.search();
}

function addWord() {
    trieGame.addWord();
}

// ========================================
// BINARY SEARCH GAME FUNCTIONS
// ========================================
function makeGuess() {
    binaryGame.makeGuess();
}

function startNewGame() {
    binaryGame.startNewGame();
}

// ========================================
// CONNECT 4 GAME FUNCTIONS
// ========================================
function resetConnect4() {
    connect4Game.resetGame();
}

// ========================================
// INITIALIZATION
// ========================================
document.addEventListener('DOMContentLoaded', () => {
    // Initialize games
    pongGame.init();
    mazeGame.init();
    sudokuGame.init();
    trieGame.init();
    binaryGame.init();
    connect4Game.init();
    pixelArtGame.init();
    slidingGame.init();
    lightsoutGame.init();
    nonogramGame.init();
    extraGames.init();
    tabletopGames.init();
    systemsGame.init();
    document.getElementById('experiment-count').textContent = document.getElementById('experiment-select').options.length;

    // A direct link opens its experiment; unknown fragments use the maze.
    showSection(location.hash.slice(1), false);
    window.addEventListener('hashchange', () => showSection(location.hash.slice(1), false));
});
