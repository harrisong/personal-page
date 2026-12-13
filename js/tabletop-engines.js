// Tabletop rules are independent of rendering so complete turns can be tested in Node.
(() => {
    class ShobuGame {
        constructor() {
            this.boards = Array.from({ length: 4 }, () => [2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
            this.player = 1;
            this.phase = 'passive';
            this.vector = null;
            this.winner = 0;
            this.turn = 1;
            this.history = [];
        }

        isHome(board) { return this.player === 1 ? board >= 2 : board < 2; }

        simulate(board, from, dr, dc, distance, push) {
            const cells = this.boards[board]?.slice();
            if (!cells || cells[from] !== this.player || ![1, 2].includes(distance) ||
                ![-1, 0, 1].includes(dr) || ![-1, 0, 1].includes(dc) || (!dr && !dc)) return null;
            let current = from;
            let pushedPosition = null;
            for (let step = 0; step < distance; step++) {
                const row = Math.floor(current / 4) + dr;
                const col = current % 4 + dc;
                if (row < 0 || row > 3 || col < 0 || col > 3) return null;
                const next = row * 4 + col;
                if (cells[next] === this.player) return null;
                if (cells[next]) {
                    if (!push || (pushedPosition !== null && pushedPosition !== next)) return null;
                    const pr = row + dr, pc = col + dc;
                    const inside = pr >= 0 && pr < 4 && pc >= 0 && pc < 4;
                    const beyond = pr * 4 + pc;
                    if (inside && cells[beyond]) return null;
                    if (inside) cells[beyond] = cells[next];
                    pushedPosition = inside ? beyond : -1;
                }
                cells[next] = this.player;
                cells[current] = 0;
                current = next;
            }
            return { cells, to: current };
        }

        aggressiveMoves(vector = this.vector) {
            const moves = [];
            if (!vector) return moves;
            for (let board = 0; board < 4; board++) {
                if (board % 2 === vector.board % 2) continue;
                for (let from = 0; from < 16; from++) {
                    const result = this.simulate(board, from, vector.dr, vector.dc, vector.distance, true);
                    if (result) moves.push({ board, from, to: result.to, dr: vector.dr, dc: vector.dc, distance: vector.distance });
                }
            }
            return moves;
        }

        moves() {
            if (this.winner) return [];
            if (this.phase === 'aggressive') return this.aggressiveMoves();
            const moves = [];
            for (let board = 0; board < 4; board++) {
                if (!this.isHome(board)) continue;
                for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
                    if (!dr && !dc) continue;
                    for (let distance = 1; distance <= 2; distance++) {
                        const vector = { board, dr, dc, distance };
                        // The other board has the opposite color, so this check is independent of the passive move.
                        if (!this.aggressiveMoves(vector).length) continue;
                        for (let from = 0; from < 16; from++) {
                            const result = this.simulate(board, from, dr, dc, distance, false);
                            if (result) moves.push({ ...vector, from, to: result.to });
                        }
                    }
                }
            }
            return moves;
        }

        move(board, from, to) {
            const move = this.moves().find(candidate => candidate.board === board && candidate.from === from && candidate.to === to);
            if (!move) return false;
            if (this.phase === 'passive') {
                this.history.push({ boards: this.boards.map(cells => cells.slice()), player: this.player, turn: this.turn });
                this.boards[board] = this.simulate(board, from, move.dr, move.dc, move.distance, false).cells;
                this.vector = move;
                this.phase = 'aggressive';
            } else {
                this.boards[board] = this.simulate(board, from, move.dr, move.dc, move.distance, true).cells;
                this.phase = 'passive';
                this.vector = null;
                if (this.boards.some(cells => !cells.includes(3 - this.player))) {
                    this.winner = this.player;
                    this.winReason = 'cleared a board';
                } else {
                    this.player = 3 - this.player;
                    this.turn++;
                    if (!this.moves().length) {
                        this.winner = 3 - this.player;
                        this.winReason = 'left no legal turn';
                    }
                }
            }
            return true;
        }

        undo() {
            if (!this.history.length) return false;
            Object.assign(this, this.history.pop());
            this.phase = 'passive';
            this.vector = null;
            this.winner = 0;
            this.winReason = '';
            return true;
        }
    }

    const resources = ['wood', 'brick', 'wool', 'grain', 'ore'];
    const costs = { road: { wood: 1, brick: 1 }, settlement: { wood: 1, brick: 1, wool: 1, grain: 1 }, city: { grain: 2, ore: 3 } };
    const hand = amount => Object.fromEntries(resources.map(resource => [resource, amount]));
    const total = cards => resources.reduce((sum, resource) => sum + cards[resource], 0);
    const shuffle = (values, random) => {
        for (let i = values.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [values[i], values[j]] = [values[j], values[i]];
        }
        return values;
    };

    class CatanGame {
        constructor(count = 3, random = Math.random) {
            this.random = random;
            this.players = ['Red', 'Blue', 'Green', 'Purple'].slice(0, count === 4 ? 4 : 3).map(name => ({ name, cards: hand(0) }));
            this.bank = hand(19);
            this.player = 0;
            this.turn = 1;
            this.phase = 'setup-settlement';
            this.setupOrder = [...this.players.keys(), ...Array.from(this.players.keys()).reverse()];
            this.setupStep = 0;
            this.setupAnchor = -1;
            this.dice = [];
            this.winner = -1;
            this.discards = [];
            this.victims = [];
            this.pendingTrade = null;
            this.log = ['Place two settlements and roads each, in forward then reverse order.'];
            this.createIsland();
        }

        createIsland() {
            this.tiles = [];
            this.nodes = [];
            this.edges = [];
            const nodeMap = new Map(), edgeMap = new Map();
            const terrain = shuffle(['wood', 'wood', 'wood', 'wood', 'brick', 'brick', 'brick', 'wool', 'wool', 'wool', 'wool', 'grain', 'grain', 'grain', 'grain', 'ore', 'ore', 'ore', 'desert'], this.random);
            for (let r = -2; r <= 2; r++) {
                for (let q = Math.max(-2, -r - 2); q <= Math.min(2, -r + 2); q++) {
                    const id = this.tiles.length;
                    const x = 300 + 56 * Math.sqrt(3) * (q + r / 2), y = 280 + 84 * r;
                    const tile = { id, q, r, x, y, resource: terrain[id], number: 0, nodes: [] };
                    for (let corner = 0; corner < 6; corner++) {
                        const angle = (60 * corner - 30) * Math.PI / 180;
                        const nx = x + 56 * Math.cos(angle), ny = y + 56 * Math.sin(angle);
                        const key = `${nx.toFixed(3)},${ny.toFixed(3)}`;
                        if (!nodeMap.has(key)) {
                            nodeMap.set(key, this.nodes.length);
                            this.nodes.push({ id: this.nodes.length, x: nx, y: ny, tiles: [], edges: [], neighbors: [], owner: -1, level: 0 });
                        }
                        const node = nodeMap.get(key);
                        tile.nodes.push(node);
                        this.nodes[node].tiles.push(id);
                    }
                    for (let side = 0; side < 6; side++) {
                        const a = tile.nodes[side], b = tile.nodes[(side + 1) % 6];
                        const key = [a, b].sort((a, b) => a - b).join(',');
                        if (!edgeMap.has(key)) {
                            const edge = this.edges.length;
                            edgeMap.set(key, edge);
                            this.edges.push({ id: edge, a, b, owner: -1 });
                            this.nodes[a].edges.push(edge);
                            this.nodes[b].edges.push(edge);
                            this.nodes[a].neighbors.push(b);
                            this.nodes[b].neighbors.push(a);
                        }
                    }
                    this.tiles.push(tile);
                }
            }
            this.robber = this.tiles.findIndex(tile => tile.resource === 'desert');
            const land = shuffle(this.tiles.filter(tile => tile.resource !== 'desert'), this.random);
            const adjacent = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r)) === 1;
            // A tiny bounded search keeps 6s and 8s apart, even with a deterministic RNG.
            const pickRed = (chosen, start) => {
                if (chosen.length === 4) return chosen;
                for (let i = start; i < land.length; i++) {
                    if (chosen.every(tile => !adjacent(tile, land[i]))) {
                        const result = pickRed([...chosen, land[i]], i + 1);
                        if (result) return result;
                    }
                }
                return null;
            };
            pickRed([], 0).forEach((tile, index) => { tile.number = index < 2 ? 6 : 8; });
            const numbers = shuffle([2, 3, 3, 4, 4, 5, 5, 9, 9, 10, 10, 11, 11, 12], this.random);
            land.filter(tile => !tile.number).forEach(tile => { tile.number = numbers.pop(); });
        }

        note(message) { this.log.unshift(message); this.log.length = Math.min(this.log.length, 12); }
        points(player) { return this.nodes.reduce((sum, node) => sum + (node.owner === player ? node.level : 0), 0); }
        hasCost(cost, player = this.player) { return Object.entries(cost).every(([resource, count]) => this.players[player].cards[resource] >= count); }
        pay(cost, player = this.player) {
            Object.entries(cost).forEach(([resource, count]) => { this.players[player].cards[resource] -= count; this.bank[resource] += count; });
        }

        canBuild(type, id) {
            if (this.winner >= 0 || !costs[type]) return false;
            const setup = this.phase === `setup-${type}`;
            if (!setup && (this.phase !== 'action' || !this.hasCost(costs[type]))) return false;
            if (type === 'road') {
                const edge = this.edges[id];
                if (!edge || edge.owner >= 0 || this.edges.filter(edge => edge.owner === this.player).length >= 15) return false;
                if (setup) return edge.a === this.setupAnchor || edge.b === this.setupAnchor;
                return [edge.a, edge.b].some(id => {
                    const node = this.nodes[id];
                    return node.owner === this.player || (node.owner === -1 && node.edges.some(edge => this.edges[edge].owner === this.player));
                });
            }
            const node = this.nodes[id];
            if (!node) return false;
            if (type === 'city') return node.owner === this.player && node.level === 1 && this.nodes.filter(node => node.owner === this.player && node.level === 2).length < 4;
            if (this.nodes.filter(node => node.owner === this.player && node.level === 1).length >= 5 || node.owner >= 0 || node.neighbors.some(id => this.nodes[id].owner >= 0)) return false;
            return setup || node.edges.some(id => this.edges[id].owner === this.player);
        }

        legalSites(type) {
            return (type === 'road' ? this.edges : this.nodes).filter(site => this.canBuild(type, site.id)).map(site => site.id);
        }

        build(type, id) {
            if (!this.canBuild(type, id)) return false;
            const setup = this.phase.startsWith('setup-');
            if (!setup) this.pay(costs[type]);
            if (type === 'road') this.edges[id].owner = this.player;
            else {
                this.nodes[id].owner = this.player;
                this.nodes[id].level = type === 'city' ? 2 : 1;
            }
            this.note(`${this.players[this.player].name} built a ${type}.`);
            if (setup && type === 'settlement') {
                this.setupAnchor = id;
                if (this.setupStep >= this.players.length) {
                    this.nodes[id].tiles.forEach(tile => {
                        const resource = this.tiles[tile].resource;
                        if (resource !== 'desert' && this.bank[resource] > 0) {
                            this.bank[resource]--;
                            this.players[this.player].cards[resource]++;
                        }
                    });
                }
                this.phase = 'setup-road';
            } else if (setup) {
                this.setupStep++;
                this.setupAnchor = -1;
                if (this.setupStep === this.setupOrder.length) {
                    this.player = 0;
                    this.phase = 'roll';
                    this.note('The island is settled. Red rolls first.');
                } else {
                    this.player = this.setupOrder[this.setupStep];
                    this.phase = 'setup-settlement';
                }
            } else if (this.points(this.player) >= 10) {
                this.winner = this.player;
                this.phase = 'finished';
                this.note(`${this.players[this.player].name} wins with ${this.points(this.player)} points!`);
            }
            return true;
        }

        roll() {
            if (this.phase !== 'roll') return false;
            this.dice = [1 + Math.floor(this.random() * 6), 1 + Math.floor(this.random() * 6)];
            const number = this.dice[0] + this.dice[1];
            this.note(`${this.players[this.player].name} rolled ${number}.`);
            if (number === 7) {
                this.discards = this.players.map((player, id) => ({ player: id, count: Math.floor(total(player.cards) / 2) })).filter(entry => total(this.players[entry.player].cards) > 7);
                this.phase = this.discards.length ? 'discard' : 'robber';
            } else {
                this.produce(number);
                this.phase = 'action';
            }
            return true;
        }

        produce(number) {
            const owed = this.players.map(() => hand(0));
            this.tiles.filter(tile => tile.number === number && tile.id !== this.robber).forEach(tile => {
                tile.nodes.forEach(id => {
                    const node = this.nodes[id];
                    if (node.owner >= 0) owed[node.owner][tile.resource] += node.level;
                });
            });
            resources.forEach(resource => {
                const recipients = owed.map((cards, id) => ({ id, count: cards[resource] })).filter(entry => entry.count > 0);
                const needed = recipients.reduce((sum, entry) => sum + entry.count, 0);
                if (needed > this.bank[resource] && recipients.length > 1) {
                    this.note(`The bank has too little ${resource}; nobody receives that resource this roll.`);
                    return;
                }
                recipients.forEach(({ id, count }) => {
                    const amount = Math.min(count, this.bank[resource]);
                    this.bank[resource] -= amount;
                    this.players[id].cards[resource] += amount;
                });
            });
        }

        discard(cards) {
            if (this.phase !== 'discard') return false;
            const { player, count } = this.discards[0];
            if (!resources.every(resource => Number.isInteger(cards[resource]) && cards[resource] >= 0) || total(cards) !== count || !this.hasCost(cards, player)) return false;
            this.pay(cards, player);
            this.note(`${this.players[player].name} discarded ${count} resources.`);
            this.discards.shift();
            if (!this.discards.length) this.phase = 'robber';
            return true;
        }

        moveRobber(tile) {
            if (this.phase !== 'robber' || !this.tiles[tile] || tile === this.robber) return false;
            this.robber = tile;
            this.victims = [...new Set(this.tiles[tile].nodes.map(id => this.nodes[id].owner))]
                .filter(id => id >= 0 && id !== this.player && total(this.players[id].cards) > 0);
            this.note(`${this.players[this.player].name} moved the robber to hex ${tile + 1}.`);
            this.phase = this.victims.length ? 'steal' : 'action';
            return true;
        }

        steal(victim) {
            if (this.phase !== 'steal' || !this.victims.includes(victim)) return false;
            const cards = this.players[victim].cards;
            let pick = Math.floor(this.random() * total(cards));
            const resource = resources.find(resource => { pick -= cards[resource]; return pick < 0; });
            cards[resource]--;
            this.players[this.player].cards[resource]++;
            this.note(`${this.players[this.player].name} took one resource from ${this.players[victim].name}.`);
            this.victims = [];
            this.phase = 'action';
            return true;
        }

        validTrade(partner, give, giveCount, receive, receiveCount) {
            if (!resources.includes(give) || !resources.includes(receive) || give === receive ||
                !Number.isInteger(giveCount) || !Number.isInteger(receiveCount) || giveCount < 1 || receiveCount < 1 ||
                this.players[this.player].cards[give] < giveCount) return false;
            if (partner === -1) return giveCount === 4 * receiveCount && this.bank[receive] >= receiveCount;
            return partner !== this.player && !!this.players[partner] && this.players[partner].cards[receive] >= receiveCount;
        }

        trade(partner, give, giveCount, receive, receiveCount) {
            if (this.phase !== 'action' || !this.validTrade(partner, give, giveCount, receive, receiveCount)) return false;
            this.pendingTrade = { partner, give, giveCount, receive, receiveCount };
            this.phase = 'trade';
            if (partner === -1) this.respondTrade(true);
            return true;
        }

        respondTrade(accept) {
            if (this.phase !== 'trade' || !this.pendingTrade) return false;
            const { partner, give, giveCount, receive, receiveCount } = this.pendingTrade;
            if (accept && !this.validTrade(partner, give, giveCount, receive, receiveCount)) return false;
            if (accept) {
                const theirs = partner === -1 ? this.bank : this.players[partner].cards;
                const mine = this.players[this.player].cards;
                mine[give] -= giveCount;
                theirs[give] += giveCount;
                theirs[receive] -= receiveCount;
                mine[receive] += receiveCount;
                this.note(`${this.players[this.player].name} traded ${giveCount} ${give} for ${receiveCount} ${receive} with ${partner === -1 ? 'the bank' : this.players[partner].name}.`);
            } else this.note('Trade declined.');
            this.pendingTrade = null;
            this.phase = 'action';
            return true;
        }

        endTurn() {
            if (this.phase !== 'action') return false;
            this.player = (this.player + 1) % this.players.length;
            this.turn++;
            this.dice = [];
            this.phase = 'roll';
            return true;
        }
    }

    const engines = { ShobuGame, CatanGame, resources, costs };
    if (typeof module !== 'undefined' && module.exports) module.exports = engines;
    else window.TabletopEngines = engines;
})();
