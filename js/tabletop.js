// Shared-screen tabletop controls. State survives experiment switches.
const tabletopGames = (() => {
    const { ShobuGame, CatanGame, resources } = TabletopEngines;
    const byId = id => document.getElementById(id);
    const names = ['Black', 'White'];
    const colors = ['#aa452a', '#326a9b', '#426c3b', '#825181'];
    const terrainColors = { wood: '#a6b89b', brick: '#d5a48a', wool: '#d3dfa1', grain: '#e8ce83', ore: '#b0bbc3', desert: '#e9dfbd' };
    const make = (tag, className, text) => {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    };
    const svg = (tag, attrs, text) => {
        const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));
        if (text !== undefined) element.textContent = text;
        return element;
    };

    const shobu = {
        init() {
            this.panels = [];
            this.cells = [];
            for (let board = 0; board < 4; board++) {
                const color = board % 2 ? 'light' : 'dark';
                const title = `${board < 2 ? 'White' : 'Black'} home · ${color}`;
                const panel = make('div', 'shobu-board-panel');
                panel.dataset.color = color;
                panel.appendChild(make('h3', '', title));
                const grid = make('div', 'shobu-board');
                grid.setAttribute('role', 'group');
                grid.setAttribute('aria-label', title);
                const cells = Array.from({ length: 16 }, (_, index) => {
                    const button = make('button', 'shobu-cell');
                    button.type = 'button';
                    button.dataset.board = board;
                    button.dataset.index = index;
                    button.tabIndex = index === 0 ? 0 : -1;
                    const stone = make('span', 'shobu-stone');
                    stone.setAttribute('aria-hidden', 'true');
                    button.appendChild(stone);
                    button.addEventListener('click', () => this.select(board, index));
                    button.addEventListener('focus', () => cells.forEach(cell => { cell.tabIndex = cell === button ? 0 : -1; }));
                    button.addEventListener('keydown', event => {
                        if (event.altKey || event.ctrlKey || event.metaKey) return;
                        const direction = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
                        if (!direction) return;
                        event.preventDefault();
                        const row = Math.floor(index / 4) + direction[0], col = index % 4 + direction[1];
                        if (row >= 0 && row < 4 && col >= 0 && col < 4) cells[row * 4 + col].focus();
                    });
                    grid.appendChild(button);
                    return button;
                });
                const count = make('p', 'shobu-board-count');
                panel.append(grid, count);
                byId('shobuBoards').appendChild(panel);
                this.panels.push({ panel, count });
                this.cells.push(cells);
            }
            byId('shobuNew').addEventListener('click', () => this.newGame());
            byId('shobuUndo').addEventListener('click', () => { this.game.undo(); this.selected = null; this.render(); });
            this.newGame();
        },

        newGame() { this.game = new ShobuGame(); this.selected = null; this.render(); },

        select(board, index) {
            if (this.game.winner) return;
            const moves = this.game.moves();
            if (this.selected?.board === board && moves.some(move => move.board === board && move.from === this.selected.index && move.to === index)) {
                this.game.move(board, this.selected.index, index);
                this.selected = null;
            } else if (moves.some(move => move.board === board && move.from === index)) {
                this.selected = this.selected?.board === board && this.selected.index === index ? null : { board, index };
            } else {
                byId('shobuStatus').textContent = this.selected ? 'Choose an outlined destination, or select another highlighted stone.' : 'Choose a highlighted stone that can complete this turn.';
                return;
            }
            this.render();
        },

        render() {
            const game = this.game;
            const moves = game.moves();
            this.cells.forEach((cells, board) => {
                this.panels[board].panel.classList.toggle('is-home', game.isHome(board) && !game.winner);
                this.panels[board].count.textContent = `Black ${game.boards[board].filter(value => value === 1).length} · White ${game.boards[board].filter(value => value === 2).length}`;
                cells.forEach((cell, index) => {
                    const stone = game.boards[board][index];
                    const selected = this.selected?.board === board && this.selected.index === index;
                    const canSelect = moves.some(move => move.board === board && move.from === index);
                    const destination = this.selected?.board === board && moves.some(move => move.board === board && move.from === this.selected.index && move.to === index);
                    cell.firstChild.dataset.stone = stone;
                    cell.classList.toggle('is-selected', selected);
                    cell.classList.toggle('can-select', canSelect);
                    cell.classList.toggle('is-destination', !!destination);
                    cell.setAttribute('aria-pressed', String(selected));
                    cell.setAttribute('aria-label', `Row ${Math.floor(index / 4) + 1}, column ${index % 4 + 1}: ${stone ? `${names[stone - 1]} stone` : 'empty'}${destination ? ', legal destination' : canSelect ? ', can move' : ''}`);
                });
            });
            byId('shobuTurn').textContent = game.winner ? `${names[game.winner - 1]} wins!` : `${names[game.player - 1]} to play`;
            byId('shobuTurnCount').textContent = `Turn ${game.turn}`;
            byId('shobuPassive').classList.toggle('is-active', game.phase === 'passive' && !game.winner);
            byId('shobuAggressive').classList.toggle('is-active', game.phase === 'aggressive' && !game.winner);
            byId('shobuUndo').disabled = game.history.length === 0;
            byId('shobuUndo').textContent = game.phase === 'aggressive' ? 'Undo passive move' : 'Undo turn';
            let message = `Choose a ${names[game.player - 1].toLowerCase()} stone on either ${game.player === 1 ? 'lower' : 'upper'} home board.`;
            if (game.phase === 'aggressive') {
                const { dr, dc, distance, board } = game.vector;
                const direction = `${dr < 0 ? 'up' : dr > 0 ? 'down' : ''}${dr && dc ? '-' : ''}${dc < 0 ? 'left' : dc > 0 ? 'right' : ''}`;
                message = `Match it: ${distance} ${distance === 1 ? 'square' : 'squares'} ${direction} on either ${board % 2 ? 'dark' : 'light'} board. You may push one opposing stone.`;
            }
            if (this.selected) message = `Choose an outlined destination. ${message}`;
            if (game.winner) message = `${names[game.winner - 1]} ${game.winReason} and wins. Play again or undo to explore another line.`;
            byId('shobuStatus').textContent = message;
        }
    };

    const catan = {
        init() {
            byId('catanNew').addEventListener('click', () => this.newGame());
            byId('catanRoll').addEventListener('click', () => this.act(() => this.game.roll()));
            byId('catanEnd').addEventListener('click', () => this.act(() => this.game.endTurn()));
            byId('catanAccept').addEventListener('click', () => this.act(() => this.game.respondTrade(true)));
            byId('catanDecline').addEventListener('click', () => this.act(() => this.game.respondTrade(false)));
            byId('catanPlace').addEventListener('click', () => this.place(Number(byId('catanSite').value)));
            byId('catanSite').addEventListener('change', () => {
                const target = this.activeTargets.find(target => target.id === Number(byId('catanSite').value));
                target?.button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            });
            byId('catanBuild').querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
                this.mode = this.mode === button.dataset.build ? '' : button.dataset.build;
                byId('catanFeedback').textContent = '';
                this.render();
            }));
            resources.forEach(resource => {
                for (const id of ['catanGive', 'catanReceive']) byId(id).add(new Option(resource, resource));
                const label = make('label');
                const text = make('span');
                const input = make('input');
                input.type = 'number';
                input.min = '0';
                input.value = '0';
                input.required = true;
                input.id = `catanDiscard-${resource}`;
                label.append(text, input);
                byId('catanDiscardFields').appendChild(label);
            });
            byId('catanReceive').value = 'brick';
            byId('catanTrade').addEventListener('submit', event => {
                event.preventDefault();
                this.act(() => this.game.trade(Number(byId('catanPartner').value), byId('catanGive').value, Number(byId('catanGiveCount').value), byId('catanReceive').value, Number(byId('catanReceiveCount').value)), 'Check both hands, choose different resources, and use a 4:1 ratio for bank trades.');
            });
            byId('catanDiscard').addEventListener('submit', event => {
                event.preventDefault();
                const cards = Object.fromEntries(resources.map(resource => [resource, Number(byId(`catanDiscard-${resource}`).value)]));
                this.act(() => this.game.discard(cards), 'Select exactly the required number of cards from this player’s hand.');
            });
            this.newGame();
        },

        newGame() {
            this.game = new CatanGame(Number(byId('catanPlayers').value));
            this.mode = '';
            this.partnerPlayer = -1;
            this.discardPlayer = -1;
            byId('catanFeedback').textContent = '';
            this.createMap();
            this.render();
        },

        act(action, error = 'That action is not available in this phase.') {
            if (!action()) { byId('catanFeedback').textContent = error; return; }
            const boardFocus = document.activeElement?.classList.contains('catan-target');
            this.mode = '';
            byId('catanFeedback').textContent = '';
            this.render();
            if (boardFocus) byId('catanStatus').focus({ preventScroll: true });
        },

        place(id) {
            const mode = this.targetMode();
            if (mode === 'robber') this.act(() => this.game.moveRobber(id));
            else if (mode) this.act(() => this.game.build(mode, id));
        },

        targetMode() {
            if (this.game.phase.startsWith('setup-')) return this.game.phase.slice(6);
            if (this.game.phase === 'robber') return 'robber';
            return this.game.phase === 'action' ? this.mode : '';
        },

        siteLabel(mode, id) {
            if (mode === 'robber') {
                const tile = this.game.tiles[id];
                return `Hex ${id + 1}: ${tile.resource}${tile.number ? `, rolls on ${tile.number}` : ''}`;
            }
            if (mode === 'road') {
                const edge = this.game.edges[id];
                return `Road ${id + 1}: between sites ${edge.a + 1} and ${edge.b + 1}`;
            }
            const node = this.game.nodes[id];
            return `Site ${id + 1}: ${node.tiles.map(id => `${this.game.tiles[id].resource} ${this.game.tiles[id].number || ''}`.trim()).join(', ')}`;
        },

        createMap() {
            const map = byId('catanMap');
            map.replaceChildren();
            const drawing = svg('svg', { viewBox: '0 0 600 560', 'aria-hidden': 'true' });
            this.tileViews = this.game.tiles.map(tile => {
                const polygon = svg('polygon', { points: tile.nodes.map(id => `${this.game.nodes[id].x},${this.game.nodes[id].y}`).join(' '), class: 'catan-hex', fill: terrainColors[tile.resource] });
                const label = svg('text', { x: tile.x, y: tile.y - 16, class: 'catan-terrain-label' }, tile.resource.toUpperCase());
                const token = svg('circle', { cx: tile.x, cy: tile.y + 7, r: 15, class: 'catan-number' });
                const number = svg('text', { x: tile.x, y: tile.y + 12, class: `catan-number-text${[6, 8].includes(tile.number) ? ' is-red' : ''}` }, tile.number || '–');
                const robber = svg('text', { x: tile.x, y: tile.y + 34, class: 'catan-robber-label' });
                drawing.append(polygon, label, token, number, robber);
                return { polygon, robber };
            });
            this.edgeViews = this.game.edges.map(edge => {
                const a = this.game.nodes[edge.a], b = this.game.nodes[edge.b];
                const attrs = { x1: a.x, x2: b.x, y1: a.y, y2: b.y };
                const group = svg('g', {});
                const road = svg('line', { ...attrs, class: 'catan-road' });
                group.append(svg('line', { ...attrs, class: 'catan-road-outline' }), road);
                drawing.appendChild(group);
                return { group, road };
            });
            this.nodeViews = this.game.nodes.map(node => {
                const group = svg('g', { transform: `translate(${node.x} ${node.y})` });
                const building = svg('path', { class: 'catan-building' });
                const number = svg('text', { x: 0, y: 4, class: 'catan-piece-number' });
                group.append(building, number);
                drawing.appendChild(group);
                return { group, building, number };
            });
            map.appendChild(drawing);
            this.targets = [];
            const addTarget = (kind, id, x, y) => {
                const button = make('button', 'catan-target', id + 1);
                button.type = 'button';
                button.dataset.kind = kind;
                button.dataset.site = id;
                button.style.left = `${x / 6}%`;
                button.style.top = `${y / 5.6}%`;
                button.addEventListener('click', () => this.place(id));
                button.addEventListener('focus', () => {
                    this.activeTargets.forEach(target => { target.button.tabIndex = target.button === button ? 0 : -1; });
                    byId('catanSite').value = id;
                });
                button.addEventListener('keydown', event => {
                    if (event.altKey || event.ctrlKey || event.metaKey) return;
                    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
                    if (!direction) return;
                    event.preventDefault();
                    const index = this.activeTargets.findIndex(target => target.button === button);
                    this.activeTargets[(index + direction + this.activeTargets.length) % this.activeTargets.length]?.button.focus();
                });
                map.appendChild(button);
                this.targets.push({ kind, id, button });
            };
            this.game.tiles.forEach(tile => addTarget('robber', tile.id, tile.x, tile.y));
            this.game.edges.forEach(edge => {
                const a = this.game.nodes[edge.a], b = this.game.nodes[edge.b];
                addTarget('road', edge.id, (a.x + b.x) / 2, (a.y + b.y) / 2);
            });
            this.game.nodes.forEach(node => addTarget('node', node.id, node.x, node.y));
        },

        render() {
            const game = this.game;
            const name = game.players[game.player].name;
            const mode = this.targetMode();
            let status = `${name}: roll the dice to start your turn.`;
            if (game.phase === 'setup-settlement') status = `${name}: place your ${game.setupStep < game.players.length ? 'first' : 'second'} settlement on an outlined site.`;
            if (game.phase === 'setup-road') status = `${name}: place a road attached to your new settlement.`;
            if (game.phase === 'action') status = mode ? `${name}: choose an outlined site for your ${mode}. Select the build button again to cancel.` : `${name}: trade, build, or end your turn. First to 10 building points wins.`;
            if (game.phase === 'discard') status = `${game.players[game.discards[0].player].name}: choose ${game.discards[0].count} resource cards to discard in the turn panel.`;
            if (game.phase === 'robber') status = `${name}: move the robber to a different hex. Choose an outlined hex or use the site picker.`;
            if (game.phase === 'steal') status = `${name}: choose an adjacent opponent in the turn panel to steal one resource.`;
            if (game.phase === 'trade') status = 'A trade is on the table. The receiving player can accept or decline in the turn panel.';
            if (game.winner >= 0) status = `${game.players[game.winner].name} wins with ${game.points(game.winner)} points! Start a new island to play again.`;
            byId('catanStatus').textContent = status;
            byId('catanTurn').textContent = `${name} · Turn ${game.turn}`;
            byId('catanTurn').style.color = colors[game.player];
            byId('catanDice').textContent = game.dice.length ? `${game.dice[0]} + ${game.dice[1]}` : '—';
            byId('catanDice').setAttribute('aria-label', game.dice.length ? `Dice: ${game.dice.join(' and ')}, total ${game.dice[0] + game.dice[1]}` : 'Dice not rolled');
            byId('catanRoll').disabled = game.phase !== 'roll';
            byId('catanEnd').disabled = game.phase !== 'action';
            byId('catanBuild').querySelectorAll('button').forEach(button => {
                button.disabled = game.phase !== 'action' || !game.legalSites(button.dataset.build).length;
                button.setAttribute('aria-pressed', String(mode === button.dataset.build));
            });
            byId('catanHand').replaceChildren(...resources.map(resource => {
                const card = make('dl', 'catan-resource');
                card.append(make('dt', '', resource), make('dd', '', game.players[game.player].cards[resource]));
                return card;
            }));
            this.renderMap(mode);
            this.renderContext();
            this.renderScores();
            this.renderTextBoard();
            byId('catanLog').replaceChildren(...game.log.map(message => make('li', '', message)));
            byId('catanBank').textContent = `Bank: ${resources.map(resource => `${game.bank[resource]} ${resource}`).join(' · ')}`;
        },

        renderMap(mode) {
            const game = this.game;
            this.tileViews.forEach((view, id) => {
                view.polygon.classList.toggle('is-producing', game.dice.length === 2 && game.dice[0] + game.dice[1] === game.tiles[id].number && id !== game.robber);
                view.robber.textContent = id === game.robber ? '● ROBBER' : '';
            });
            this.edgeViews.forEach((view, id) => {
                const owner = game.edges[id].owner;
                view.group.style.display = owner < 0 ? 'none' : '';
                if (owner >= 0) view.road.setAttribute('stroke', colors[owner]);
            });
            this.nodeViews.forEach((view, id) => {
                const node = game.nodes[id];
                view.group.style.display = node.owner < 0 ? 'none' : '';
                if (node.owner >= 0) {
                    view.building.setAttribute('fill', colors[node.owner]);
                    view.building.setAttribute('d', node.level === 2 ? 'M-12,9 V-9 L-3,-16 L6,-9 V-2 H13 V9 Z' : 'M-9,8 V-4 L0,-12 L9,-4 V8 Z');
                    view.number.textContent = node.owner + 1;
                }
            });
            const legal = new Set(mode === 'robber' ? game.tiles.filter(tile => tile.id !== game.robber).map(tile => tile.id) : mode ? game.legalSites(mode) : []);
            const kind = mode === 'settlement' || mode === 'city' ? 'node' : mode;
            this.activeTargets = this.targets.filter(target => target.kind === kind && legal.has(target.id));
            const focused = this.activeTargets.find(target => target.button === document.activeElement) || this.activeTargets[0];
            this.targets.forEach(target => {
                const available = target.kind === kind && legal.has(target.id);
                target.button.hidden = !available;
                target.button.tabIndex = target === focused ? 0 : -1;
                if (available) target.button.setAttribute('aria-label', `${mode === 'robber' ? 'Move robber to' : `Build ${mode} at`} ${this.siteLabel(mode, target.id)}`);
            });
            const select = byId('catanSite');
            const previous = select.value;
            select.replaceChildren(...this.activeTargets.map(target => new Option(this.siteLabel(mode, target.id), target.id)));
            if (this.activeTargets.some(target => String(target.id) === previous)) select.value = previous;
            byId('catanSiteControls').hidden = this.activeTargets.length === 0;
            byId('catanPlace').textContent = mode === 'robber' ? 'Move robber' : 'Place';
        },

        renderContext() {
            const game = this.game;
            if (this.partnerPlayer !== game.player) {
                byId('catanPartner').replaceChildren(new Option('Bank · 4:1', -1), ...game.players.flatMap((player, id) => id === game.player ? [] : [new Option(player.name, id)]));
                this.partnerPlayer = game.player;
            }
            byId('catanTradeFields').disabled = game.phase !== 'action';
            byId('catanDiscard').hidden = game.phase !== 'discard';
            if (game.phase === 'discard') {
                const { player, count } = game.discards[0];
                byId('catanDiscardTitle').textContent = `${game.players[player].name}: discard ${count} cards`;
                resources.forEach(resource => {
                    const input = byId(`catanDiscard-${resource}`);
                    const available = game.players[player].cards[resource];
                    input.max = available;
                    input.previousSibling.textContent = `${resource} (${available})`;
                    if (this.discardPlayer !== player) input.value = '0';
                });
                this.discardPlayer = player;
            } else this.discardPlayer = -1;
            byId('catanSteal').hidden = game.phase !== 'steal';
            byId('catanVictims').replaceChildren(...game.victims.map(player => {
                const button = make('button', 'secondary', `Steal from ${game.players[player].name}`);
                button.type = 'button';
                button.addEventListener('click', () => this.act(() => this.game.steal(player)));
                return button;
            }));
            byId('catanOffer').hidden = game.phase !== 'trade';
            if (game.pendingTrade) {
                const trade = game.pendingTrade;
                byId('catanOfferText').textContent = `${game.players[trade.partner].name}, ${game.players[game.player].name} offers you ${trade.giveCount} ${trade.give} for ${trade.receiveCount} ${trade.receive}. Do you agree?`;
            }
        },

        renderScores() {
            const game = this.game;
            byId('catanScores').replaceChildren(...game.players.map((player, id) => {
                const card = make('article', `catan-player${game.player === id ? ' is-current' : ''}`);
                card.style.setProperty('--player-color', colors[id]);
                const heading = make('div', 'catan-player-heading');
                heading.append(make('strong', '', `${id + 1} · ${player.name}`), make('span', '', `${game.points(id)} / 10 points`));
                card.append(heading, make('p', '', resources.map(resource => `${player.cards[resource]} ${resource}`).join(' · ')));
                card.appendChild(make('p', '', `${game.edges.filter(edge => edge.owner === id).length}/15 roads · ${game.nodes.filter(node => node.owner === id && node.level === 1).length}/5 settlements · ${game.nodes.filter(node => node.owner === id && node.level === 2).length}/4 cities`));
                return card;
            }));
        },

        renderTextBoard() {
            const game = this.game;
            const table = make('table');
            const header = make('tr');
            ['Hex', 'Terrain / roll', 'Adjacent buildings'].forEach(text => { const th = make('th', '', text); th.scope = 'col'; header.appendChild(th); });
            const head = make('thead');
            head.appendChild(header);
            const body = make('tbody');
            game.tiles.forEach(tile => {
                const row = make('tr');
                const buildings = tile.nodes.filter(id => game.nodes[id].owner >= 0).map(id => {
                    const node = game.nodes[id];
                    return `${game.players[node.owner].name} ${node.level === 2 ? 'city' : 'settlement'} at site ${id + 1}`;
                });
                row.append(make('td', '', `${tile.id + 1}${tile.id === game.robber ? ' · Robber' : ''}`), make('td', '', `${tile.resource} / ${tile.number || '—'}`), make('td', '', buildings.join('; ') || 'None'));
                body.appendChild(row);
            });
            table.append(head, body);
            const roads = game.edges.filter(edge => edge.owner >= 0).map(edge => `${game.players[edge.owner].name}: sites ${edge.a + 1}–${edge.b + 1}`);
            byId('catanTextBoard').replaceChildren(table, make('p', '', `Roads: ${roads.join('; ') || 'none yet'}.`));
        }
    };

    return { init() { shobu.init(); catan.init(); }, shobu, catan };
})();
