// ========================================
// TRIE SEARCH
// ========================================
let trieGame = {
    canvas: null,
    ctx: null,
    trie: { children: {}, isEndOfWord: false },
    searchTerm: '',
    newWord: '',
    searchResults: [],
    words: ['apple', 'application', 'app', 'applet', 'bat', 'battle', 'cat', 'catalog', 'catch'],

    init() {
        this.canvas = document.getElementById('trieCanvas');
        this.surface = new CanvasSurface(this.canvas, () => this.drawTrie(this.searchTerm));
        this.ctx = this.surface.ctx;
        this.initializeTrie();
        this.drawTrie();
    },

    initializeTrie() {
        this.words.forEach(word => this.insert(word));
    },

    insert(word) {
        let node = this.trie;
        for (let char of word) {
            if (!node.children[char]) {
                node.children[char] = { children: {}, isEndOfWord: false };
            }
            node = node.children[char];
        }
        node.isEndOfWord = true;
    },

    search() {
        if (this.searchTerm === '') {
            this.searchResults = [];
            this.updateResults();
            this.drawTrie();
            return;
        }

        this.searchResults = this.findWordsWithPrefix(this.searchTerm);
        this.updateResults();
        this.drawTrie(this.searchTerm);
    },

    findWordsWithPrefix(prefix) {
        let node = this.trie;
        for (let char of prefix) {
            if (!node.children[char]) {
                return [];
            }
            node = node.children[char];
        }

        const results = [];
        this.collectWords(node, prefix, results);
        return results;
    },

    collectWords(node, currentWord, results) {
        if (node.isEndOfWord) {
            results.push(currentWord);
        }

        for (let char in node.children) {
            this.collectWords(node.children[char], currentWord + char, results);
        }
    },

    addWord() {
        const newWordInput = document.getElementById('newWordInput');
        const word = newWordInput.value.trim();

        if (word && !this.words.includes(word)) {
            this.words.push(word);
            this.insert(word);
            newWordInput.value = '';
            this.drawTrie(this.searchTerm);
        }
    },

    updateResults() {
        const resultsElement = document.getElementById('searchResults');
        if (this.searchResults.length > 0) {
            resultsElement.textContent = 'Results: ' + this.searchResults.join(', ');
        } else if (this.searchTerm) {
            resultsElement.textContent = 'No results found';
        } else {
            resultsElement.textContent = '';
        }
    },

    drawTrie(highlightPrefix = '') {
        const height = Math.max(400, 100 + Math.max(...this.words.map(word => word.length)) * 60);
        if (this.surface.height !== height) this.surface.setSize(800, height);
        this.ctx.clearRect(0, 0, this.surface.width, this.surface.height);

        const startX = this.surface.width / 2; // Center horizontally
        const startY = 50;
        const levelHeight = 60; // Reduced height for more levels
        const nodeRadius = 18; // Slightly smaller nodes

        this.drawNode(this.trie, startX, startY, levelHeight, nodeRadius, '', highlightPrefix, 0);
    },

    drawNode(node, x, y, levelHeight, nodeRadius, currentPrefix, highlightPrefix, depth) {
        // Draw node
        const isHighlighted = highlightPrefix.startsWith(currentPrefix) && currentPrefix.length <= highlightPrefix.length;
        this.ctx.fillStyle = isHighlighted ? '#dce9df' : '#fffefa';
        this.ctx.strokeStyle = '#183b3a';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(x, y, nodeRadius, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.stroke();

        // Draw character
        this.ctx.fillStyle = '#183b3a';
        this.ctx.font = '600 16px Manrope, sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        const char = currentPrefix[currentPrefix.length - 1] || 'root';
        this.ctx.fillText(char === 'root' ? '∅' : char, x, y);

        // Draw end of word marker
        if (node.isEndOfWord) {
            this.ctx.fillStyle = '#ad4b2a';
            this.ctx.beginPath();
            this.ctx.arc(x + nodeRadius - 5, y - nodeRadius + 5, 4, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Draw children
        const children = Object.keys(node.children);
        const minSpacing = 80; // Minimum space between nodes
        const totalWidth = Math.max(minSpacing * children.length, 200);
        const childSpacing = totalWidth / Math.max(1, children.length);

        children.forEach((char, index) => {
            const childX = x - (children.length - 1) * childSpacing / 2 + index * childSpacing;
            const childY = y + levelHeight;

            // Draw line to child
            this.ctx.strokeStyle = isHighlighted && highlightPrefix.startsWith(currentPrefix + char) ? '#568a78' : '#a0afa3';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(x, y + nodeRadius);
            this.ctx.lineTo(childX, childY - nodeRadius);
            this.ctx.stroke();

            this.drawNode(node.children[char], childX, childY, levelHeight, nodeRadius, currentPrefix + char, highlightPrefix, depth + 1);
        });
    }
};
