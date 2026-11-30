// ----- Prestige: the endless seeded board of Infinite Tier -----
// Unlocks at Infinite rank 1: 1 point, then 1 more every PRESTIGE_RANKS_PER_POINT ranks (points are never stored,
// they come from the rank). The board grows like a tree crown or a leaf's veins (space colonization): seeded "light"
// points, every tip grows one even step toward the light nearest it, branches fork where there is room, and twig ends
// rejoin a neighbour so there are no dead ends. It grows ring by ring (bands), on demand, so it never ends; a band is
// only shown once the next one has grown around it, and nothing that grows later changes a shown band.
// Wings by direction: Wrath (offence) up, Vigil (defence) lower left, Plunder (juice) lower right. Each node's content
// comes from its own seeded roll: small nodes from the wing's small pool, Notables and Omens from the generators below
// (every roll of a kind is worth the same budget, so the seed changes what you get, not how much).
// Saved: player.prestige = { seed, genVersion, alloc: { [nodeId]: snapshot } }; the snapshot keeps an allocated
// node's content, so a later content change never alters what a character already holds.
const PRESTIGE_RANKS_PER_POINT = 2,
    PRESTIGE_REFUND_GOLD = 250000, // one node (PoE rule: only if the rest stays connected)
    PRESTIGE_RESPEC_GOLD = 5000000, // everything, or 250k per allocated node if that is less
    PRESTIGE_REROLL_GOLD = 50000000, // a new seed: a new board, every point back
    PRESTIGE_GEN_VERSION = 2,
    // Silent clamps on the juice (one Shrine of each kind per board already sets the value; these only guard against
    // a later Unique or Keystone stacking the same effect). Depths Charge reaches 100% so Delver isn't cut.
    PRESTIGE_CAPS = { tomeSave: .30, roamerSooner: .40, depthsFill: 1, roamerOffers: 6, depthsEntries: 2 },
    PRESTIGE_VOCATION_GOLD = 5000000, // changing or refunding a Vocation (the Respec All price)
    // Rings by graph steps from Survivor's Mark: Tempo, Sustain, Edge, Doctrine; Vocation sockets from 20 steps.
    PRESTIGE_RING_STEPS = [8, 11, 14, 17], PRESTIGE_VOCATION_STEP = 20, PRESTIGE_SOCKET_EVERY = 6,
    PRESTIGE_SHRINE_STEPS = [3, 5], PRESTIGE_SHRINE_COST = 16, PRESTIGE_SHRINE_OMEN_STEPS = [18, 26], PRESTIGE_OMEN0_STEPS = [6, 7],
    PRESTIGE_HUNTSMAN_BOSS_KILLS = 20; // a Labyrinth or Depths boss kill counts as this many packs toward rank (Huntsman)

// ----- Generator constants (board units; one step is PG.step) -----
const PG = { step: 1.3, gap: 1.08, reach: 4, kill: 1.235, inertia: .35, density: 520 / (Math.PI * 8.5 * 8.5), firstBand: 8.5, bandWidth: 6,
    clearPer: 6 / (Math.PI * 8.5 * 8.5), tipReach: 2.73, veinReach: 2.0, veinGap: 6, veinChance: .55, notableGap: 3.3, keystoneR: 6.2 };
const PG_S3 = Math.sqrt(3) / 2;
// Keystone directions as plain numbers (no trig, so every browser grows the same board): up, lower left, lower right.
const PRESTIGE_WINGS = [
    { key: "wrath", name: "Wrath", dir: [0, -1], keystone: "Uber Qualikan" },
    { key: "vigil", name: "Vigil", dir: [-PG_S3, .5], keystone: "Uber Arkea" },
    { key: "plunder", name: "Plunder", dir: [PG_S3, .5], keystone: "Uber Laak" }];

function pgHash(...parts) {
    let h = 2166136261 >>> 0;
    for (const part of parts) {
        const s = String(part);
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
        h ^= 124; h = Math.imul(h, 16777619) >>> 0
    }
    return h
}
function pgRng(...parts) {
    let a = pgHash(...parts);
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}
const pgDist = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
const pgLen = p => Math.sqrt(p.x * p.x + p.y * p.y);
function pgCross(a, b, c, d) {
    const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
}
const pgBandOf = r => r < PG.firstBand ? 0 : 1 + Math.floor((r - PG.firstBand) / PG.bandWidth);
const pgBandOuter = band => PG.firstBand + band * PG.bandWidth;
function pgWingOf(p) {
    let best = 0, bestDot = -Infinity;
    PRESTIGE_WINGS.forEach((wing, i) => { const dot = p.x * wing.dir[0] + p.y * wing.dir[1]; if (dot > bestDot) { bestDot = dot; best = i } });
    return best
}

// One board: grown lazily, band by band. board.nodes[0] is the start (Survivor's Mark).
function createPrestigeBoard(seed) {
    const board = { seed, nodes: [], grid: new Map(), keystones: [], grown: -1, notables: [], cell: PG.reach };
    const start = { id: 0, x: 0, y: 0, band: 0, adj: [], kids: 0, dir: null, type: "start" };
    board.nodes.push(start);
    pgGridAdd(board, start);
    board.keystones = PRESTIGE_WINGS.map((wing, i) => ({ wing: i, x: wing.dir[0] * PG.keystoneR, y: wing.dir[1] * PG.keystoneR, links: [] }));
    PRESTIGE_WINGS.forEach(wing => pgAddNode(board, 0, { x: wing.dir[0] * PG.step, y: wing.dir[1] * PG.step }, [wing.dir[0], wing.dir[1]]));
    return board
}
function pgGridKey(board, x, y) { return Math.floor(x / board.cell) + "," + Math.floor(y / board.cell) }
function pgGridAdd(board, node) {
    const key = pgGridKey(board, node.x, node.y);
    if (!board.grid.has(key)) board.grid.set(key, []);
    board.grid.get(key).push(node.id)
}
function pgNear(board, x, y, radius) {
    const out = [], c = board.cell, x0 = Math.floor((x - radius) / c), x1 = Math.floor((x + radius) / c), y0 = Math.floor((y - radius) / c), y1 = Math.floor((y + radius) / c);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const ids = board.grid.get(gx + "," + gy);
        if (ids) for (const id of ids) { const n = board.nodes[id]; if ((n.x - x) * (n.x - x) + (n.y - y) * (n.y - y) <= radius * radius) out.push(id) }
    }
    return out
}
function pgAddNode(board, parent, pos, dir) {
    const node = { id: board.nodes.length, x: pos.x, y: pos.y, band: pgBandOf(pgLen(pos)), adj: [], kids: 0, dir, type: "s" };
    board.nodes.push(node);
    pgGridAdd(board, node);
    pgLink(board, parent, node.id);
    board.nodes[parent].kids++;
    return node
}
function pgLink(board, a, b) { board.nodes[a].adj.push(b); board.nodes[b].adj.push(a) }
// True if a link from a to b would cross a link already drawn, or run through a Keystone.
function pgBlocked(board, a, b) {
    const A = board.nodes[a], B = b.id === undefined ? b : board.nodes[b], mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    for (const id of pgNear(board, mid.x, mid.y, 3.2)) {
        const n = board.nodes[id];
        for (const o of n.adj) {
            if (o < id) continue;
            if ([id, o].includes(a) || (b.id === undefined ? false : [id, o].includes(b))) continue;
            if (pgCross(A, B, n, board.nodes[o])) return true
        }
    }
    return board.keystones.some(k => {
        const dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((k.x - A.x) * dx + (k.y - A.y) * dy) / (dx * dx + dy * dy || 1)));
        return pgDist({ x: A.x + t * dx, y: A.y + t * dy }, k) < .7
    })
}

// Grows the board until every band up to `band` is shown (finished).
function prestigeEnsureBand(board, band) {
    while (board.grown < band + 1) {
        const s = ++board.grown;
        pgGrowStage(board, s);
        if (s >= 1) pgFinishBand(board, s - 1)
    }
}
function pgGrowStage(board, s) {
    const rnd = pgRng(board.seed, "stage", s), inner = s === 0 ? 1.2 : pgBandOuter(s - 1), outer = pgBandOuter(s),
        area = Math.PI * (outer * outer - inner * inner),
        sample = () => { for (;;) { const p = { x: (rnd() * 2 - 1) * outer, y: (rnd() * 2 - 1) * outer }, r = pgLen(p); if (r >= inner && r < outer) return p } };
    // Clearings: a few patches where nothing grows (deliberate breathing room).
    const clear = Array.from({ length: Math.round(area * PG.clearPer) }, () => {
        const p = sample();
        return { x: p.x, y: p.y, r: .9 + rnd() * .8 }
    }).filter(c => pgLen(c) > 2.6);
    let light = [];
    for (let i = Math.round(area * PG.density); i > 0; i--) {
        const p = sample();
        if (clear.some(c => pgDist(p, c) < c.r) || board.keystones.some(k => pgDist(p, k) < 1.1)) continue;
        light.push(p)
    }
    light = light.filter(a => !pgNear(board, a.x, a.y, PG.kill).length);
    // Light points in a grid too, so a new node only puts out the light right around it.
    const lightGrid = new Map(), lightKey = (x, y) => Math.floor(x / PG.kill) + "," + Math.floor(y / PG.kill);
    light.forEach((a, i) => { a.i = i; const key = lightKey(a.x, a.y); if (!lightGrid.has(key)) lightGrid.set(key, []); lightGrid.get(key).push(a) });
    const putOut = node => {
        const cx = Math.floor(node.x / PG.kill), cy = Math.floor(node.y / PG.kill);
        for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) (lightGrid.get(gx + "," + gy) || []).forEach(a => { if (pgDist(a, node) < PG.kill) a.out = true })
    };
    for (let it = 0; it < 90 && light.length; it++) {
        const pull = new Map();
        for (const a of light) {
            let best = -1, bd = PG.reach;
            for (const id of pgNear(board, a.x, a.y, PG.reach)) { if (id === 0) continue; const d = pgDist(a, board.nodes[id]); if (d < bd) { bd = d; best = id } }
            if (best < 0) continue;
            const v = pull.get(best) || [0, 0], n = board.nodes[best];
            v[0] += (a.x - n.x) / bd; v[1] += (a.y - n.y) / bd;
            pull.set(best, v)
        }
        if (!pull.size) break;
        let grew = 0;
        for (const id of [...pull.keys()].sort((a, b) => a - b)) {
            const n = board.nodes[id], v = pull.get(id);
            if (n.kids >= 2) continue;
            let dx = v[0], dy = v[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
            dx /= l; dy /= l;
            if (n.dir) { dx = dx * (1 - PG.inertia) + n.dir[0] * PG.inertia; dy = dy * (1 - PG.inertia) + n.dir[1] * PG.inertia; l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l }
            const p = { x: n.x + dx * PG.step, y: n.y + dy * PG.step };
            if (pgLen(p) > outer + .3) continue;
            if (pgNear(board, p.x, p.y, PG.gap).some(o => o !== id)) continue;
            if (board.keystones.some(k => pgDist(k, p) < .85)) continue;
            if (pgBlocked(board, id, p)) continue;
            putOut(pgAddNode(board, id, p, [dx, dy]));
            grew++
        }
        light = light.filter(a => !a.out);
        if (!grew) break
    }
}
function pgGraphDistances(board, from, maxDepth = Infinity) {
    const d = new Map([[from, 0]]), queue = [from];
    while (queue.length) {
        const c = queue.shift(), dc = d.get(c);
        if (dc >= maxDepth) continue;
        for (const o of board.nodes[c].adj) if (!d.has(o)) { d.set(o, dc + 1); queue.push(o) }
    }
    return d
}
// A band is finished once the next band has grown: twig ends rejoin a neighbour, a few cross-veins open loops,
// and its Notables and Omens are placed.
function pgFinishBand(board, band) {
    const rnd = pgRng(board.seed, "finish", band), nodes = board.nodes, inBand = nodes.filter(n => n.id > 0 && n.band === band).map(n => n.id);
    for (let pass = 0; pass < 3; pass++) for (const t of inBand) {
        if (nodes[t].adj.length !== 1) continue;
        const near = pgGraphDistances(board, t, pass < 2 ? 3 : 1),
            cand = pgNear(board, nodes[t].x, nodes[t].y, pass < 2 ? PG.tipReach : PG.tipReach * 1.4).filter(j => j !== t && j > 0 && nodes[j].band <= band + 1 && !near.has(j) && nodes[j].adj.length < 4)
                .sort((a, b) => pgDist(nodes[a], nodes[t]) - pgDist(nodes[b], nodes[t]) || a - b);
        for (const j of cand) if (!pgBlocked(board, t, j)) { pgLink(board, t, j); break }
    }
    for (const i of inBand) for (const j of pgNear(board, nodes[i].x, nodes[i].y, PG.veinReach).sort((a, b) => a - b)) {
        if (j <= 0 || j === i || nodes[j].band > band || (nodes[j].band === band && j < i)) continue;
        const roll = rnd();
        if (nodes[i].adj.length >= 3 || nodes[j].adj.length >= 3 || nodes[i].adj.includes(j)) continue;
        if (pgGraphDistances(board, i, PG.veinGap - 1).has(j)) continue;
        if (roll < PG.veinChance && !pgBlocked(board, i, j)) pgLink(board, i, j)
    }
    if (band === 0) board.keystones.forEach(k => {
        k.links = nodes.filter(n => n.id > 0 && n.band <= 1).sort((a, b) => pgDist(a, k) - pgDist(b, k) || a.id - b.id).slice(0, 2).map(n => n.id)
    });
    // Notables: at forks first, spread evenly (each as far from the others as it can be), 3+ steps from the start.
    const fromStart = pgGraphDistances(board, 0);
    const cand = inBand.filter(id => (fromStart.get(id) ?? 0) >= 3);
    const chosen = [], gap = new Map(), near9 = id => board.notables.filter(o => Math.abs(nodes[o].x - nodes[id].x) < 9 && Math.abs(nodes[o].y - nodes[id].y) < 9);
    for (const id of cand) { let m = 9; for (const o of near9(id)) m = Math.min(m, pgDist(nodes[id], nodes[o])); gap.set(id, m) }
    const jitter = new Map(cand.map(id => [id, rnd() * .4]));
    for (;;) {
        let best = -1, score = -1;
        for (const id of cand) {
            if (nodes[id].type !== "s" || gap.get(id) < PG.notableGap) continue;
            const s = gap.get(id) + nodes[id].adj.length * .6 + jitter.get(id);
            if (s > score) { score = s; best = id }
        }
        if (best < 0) break;
        nodes[best].type = "n";
        board.notables.push(best);
        chosen.push(best);
        for (const id of cand) { const d = pgDist(nodes[id], nodes[best]); if (d < gap.get(id)) gap.set(id, d) }
    }
    inBand.forEach(id => { nodes[id].wing = pgWingOf(nodes[id]); nodes[id].step = fromStart.get(id) ?? 99 });
    // Omens: one power Omen per wing in the first band, 6-7 steps out; further out about one Notable in ten.
    if (band === 0) {
        for (let w = 0; w < 3; w++) {
            const pool = chosen.filter(id => nodes[id].wing === w).sort((a, b) => a - b);
            const fit = lo => pool.filter(id => Math.abs(nodes[id].step - 6.5) <= lo);
            const pick = [.5, 1.5, 2.5, 9].map(fit).find(list => list.length);
            if (pick) nodes[pick[Math.floor(rnd() * pick.length)]].type = "j"
        }
        pgPlaceShrines(board, chosen, rnd)
    } else chosen.forEach(id => { if (rnd() < .1 && !nodes[id].shrine) nodes[id].type = "j" });
    pgPlaceSpecials(board, band, chosen);
    inBand.forEach(id => { nodes[id].shown = true });
    if (band === 0) nodes[0].shown = true;
    board.shownBand = band
}

// ----- Placed nodes: Shrines, Shrine Omens, Plunder's Wrath Notables, Vocation sockets -----
// Shrine Notables: one each in Wrath and Vigil, two in Plunder, 3-5 steps out, chosen so the cheapest connected set
// that holds all four costs PRESTIGE_SHRINE_COST points (within 1) on every seed: seeds change the route, not the price.
const PRESTIGE_SHRINE_WINGS = [0, 1, 2, 2];
function pgSetCost(board, targets) {
    // Greedy Steiner: grow from the start to the nearest remaining target each time (nodes counted, start excluded).
    const held = new Set([0]), left = new Set(targets);
    while (left.size) {
        const from = new Map(), queue = [...held];
        held.forEach(id => from.set(id, null));
        let hit = null;
        while (queue.length && hit === null) {
            const c = queue.shift();
            for (const o of board.nodes[c].adj) if (!from.has(o)) { from.set(o, c); if (left.has(o)) { hit = o; break } queue.push(o) }
        }
        if (hit === null) return Infinity;
        for (let n = hit; n !== null && !held.has(n); n = from.get(n)) held.add(n);
        left.delete(hit)
    }
    return held.size - 1
}
// The exact cheapest connected set from the start holding every target (Dreyfus-Wagner over the first band; unit
// steps, so the tree's edge count is the points it costs).
function pgSteinerCost(board, targets) {
    const nodes = board.nodes.filter(n => n.band === 0), idx = new Map(nodes.map((n, i) => [n.id, i])), N = nodes.length, BIG = 1e9;
    const dist = nodes.map((_, i) => { const d = new Array(N).fill(BIG), q = [i]; d[i] = 0; while (q.length) { const c = q.shift(); for (const o of nodes[c].adj) { const j = idx.get(o); if (j !== undefined && d[j] > d[c] + 1) { d[j] = d[c] + 1; q.push(j) } } } return d });
    const T = targets.map(t => idx.get(t)), k = T.length, F = 1 << k, dp = [];
    if (T.some(t => t === undefined)) return Infinity;
    for (let S = 0; S < F; S++) dp.push(new Array(N).fill(BIG));
    for (let i = 0; i < k; i++) for (let v = 0; v < N; v++) dp[1 << i][v] = dist[T[i]][v];
    for (let S = 1; S < F; S++) {
        if (!(S & (S - 1))) continue;
        const row = dp[S];
        for (let v = 0; v < N; v++) for (let sub = (S - 1) & S; sub > 0; sub = (sub - 1) & S) row[v] = Math.min(row[v], dp[sub][v] + dp[S ^ sub][v]);
        const base = row.slice();
        for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) row[v] = Math.min(row[v], base[u] + dist[u][v])
    }
    return dp[F - 1][idx.get(0)]
}
function pgPlaceShrines(board, chosen, rnd) {
    const nodes = board.nodes, [lo, hi] = PRESTIGE_SHRINE_STEPS,
        cand = w => nodes.filter(n => n.id > 0 && n.band === 0 && n.wing === w && n.type !== "j" && n.step >= lo && n.step <= hi + (w === 2 ? 1 : 0)).map(n => n.id).sort((a, b) => a - b);
    const lists = [cand(0), cand(1), cand(2)];
    let best = null, bestScore = Infinity;
    for (let tries = 0; tries < 160; tries++) {
        const a = pgPick(rnd, lists[0]), b = pgPick(rnd, lists[1]), c = pgPick(rnd, lists[2]), d = pgPick(rnd, lists[2].filter(id => id !== c && !nodes[id].adj.includes(c)));
        if ([a, b, c, d].some(id => id === undefined)) continue;
        // The greedy cost screens; the exact cost decides (it can be lower than the greedy one).
        if (Math.abs(pgSetCost(board, [a, b, c, d]) - PRESTIGE_SHRINE_COST) > 1) continue;
        const score = Math.abs(pgSteinerCost(board, [a, b, c, d]) - PRESTIGE_SHRINE_COST);
        if (score < bestScore) { bestScore = score; best = [a, b, c, d] }
        if (score === 0) break
    }
    board.shrineCost = best ? pgSteinerCost(board, best) : null;
    (best || []).forEach((id, i) => { nodes[id].type = "n"; nodes[id].shrine = i; if (!board.notables.includes(id)) board.notables.push(id) })
}
const pgRingOf = step => step < PRESTIGE_RING_STEPS[0] ? 0 : step < PRESTIGE_VOCATION_STEP ? 1 + PRESTIGE_RING_STEPS.filter(s => step >= s).length - 1 : 1 + Math.floor((step - PRESTIGE_VOCATION_STEP) / 3) % 4;
// Per finished band: Shrine Omens (Plunder, 18-26 steps, spread out), one Wrath Notable per Plunder ring (its nearest
// Plunder Notable), and Vocation sockets (the nearest Notable of each wing in every PRESTIGE_SOCKET_EVERY steps from 20).
function pgPlaceSpecials(board, band, chosen) {
    const nodes = board.nodes, sp = board.specials ||= { shrineOmens: [], plunderWrath: {}, sockets: {}, leads: {} },
        mine = chosen.filter(id => !nodes[id].shrine && nodes[id].shrine !== 0).sort((a, b) => nodes[a].step - nodes[b].step || a - b);
    for (const id of mine) {
        const n = nodes[id];
        if (n.step >= PRESTIGE_VOCATION_STEP) {
            const slot = `${n.wing}:${Math.floor((n.step - PRESTIGE_VOCATION_STEP) / PRESTIGE_SOCKET_EVERY)}`;
            if (!sp.sockets[slot]) { sp.sockets[slot] = id; n.type = "n"; n.socket = true; continue }
        }
        const [lo, hi] = PRESTIGE_SHRINE_OMEN_STEPS;
        const k = sp.shrineOmens.length, wlo = lo + k * 3, whi = k < 2 ? wlo + 2 : hi; // one Shrine Omen in each of 18-20, 21-23, 24-26 steps
        if (n.wing === 2 && k < 3 && n.step >= wlo && n.step <= whi) {
            n.type = "j"; n.shrine = 4 + sp.shrineOmens.length; sp.shrineOmens.push(id); continue
        }
        const ringKey = n.step < PRESTIGE_RING_STEPS[0] ? null : n.step < PRESTIGE_VOCATION_STEP ? `r${pgRingOf(n.step)}` : `x${Math.floor((n.step - PRESTIGE_VOCATION_STEP) / 3)}`;
        if (ringKey && n.wing === 2 && !sp.plunderWrath[ringKey] && n.type === "n") { sp.plunderWrath[ringKey] = id; n.plunderWrath = true; continue }
        // Each wing's nearest Notable in a ring is that ring's own family, so every ring shows its new kind early.
        if (ringKey && !sp.leads[`${n.wing}:${ringKey}`]) { sp.leads[`${n.wing}:${ringKey}`] = id; n.ringLead = true }
    }
}

// ----- Content: small pools, and the Notable and Omen generators -----
// Every line is an "atom" priced in budget units: a small node is 4, a Notable 12, an Omen 24. An atom's numbers are
// its units times its per-unit values, so any mix of atoms that adds up to the budget is worth the same.
// Signed lines: a negative value reads "reduced" (or "increased Damage taken" for damageReduction).
const pgSigned = (v, noun, digits = 1) => `${Math.abs(pgPct(v, digits))}% ${v < 0 ? "reduced" : "increased"} ${noun}`;
const PRESTIGE_ATOMS = {
    // Wrath
    damage: { wing: 0, stats: { damageIncreased: .01 }, text: v => pgSigned(v.damageIncreased, "Damage") },
    speed: { wing: 0, stats: { attackSpeed: .005, castSpeed: .005 }, text: v => pgSigned(v.attackSpeed, "Attack and Cast Speed") },
    execute: { wing: 0, stats: { executeDamage: .02 }, text: v => `${pgPct(v.executeDamage)}% increased Damage against enemies on Low Life` },
    leech: { wing: 0, family: true, stats: { leech: .0005, esLeech: .0005 }, text: v => `${pgPct(v.leech, 2)}% of Hit Damage Leeched as Life and as Energy Shield` },
    carrion: { wing: 0, family: true, stats: { lifeOnKillPct: .0017, esOnKillPct: .0017 }, round: 3, text: v => `Recover ${pgPct(v.lifeOnKillPct)}% of maximum Life and Energy Shield on Kill` },
    repeat: { wing: 0, family: true, stats: { doubleStrike: .005, doubleCast: .005 }, text: v => `Attacks and Spells have ${pgPct(v.doubleStrike)}% chance to repeat` },
    rot: { wing: 0, family: true, stats: { dotDamage: .01 }, text: v => pgSigned(v.dotDamage, "Damage over Time") },
    rotTime: { wing: 0, family: true, stats: { dotDuration: .02 }, text: v => pgSigned(v.dotDuration, "Damage over Time duration") },
    // Vigil
    vitality: { wing: 1, stats: { lifePct: .01, energyShieldPct: .01 }, text: v => pgSigned(v.lifePct, "maximum Life and Energy Shield") },
    resist: { wing: 1, stats: { elementalRes: .8333 }, round: 0, text: v => `+${v.elementalRes}% to all Elemental Resistances` },
    bone: { wing: 1, stats: { physDr: .005 }, text: v => `${pgPct(v.physDr)}% less Physical Damage taken from Hits` },
    lungs: { wing: 1, stats: { chaosRes: 1.25 }, round: 0, text: v => `${v.chaosRes < 0 ? "" : "+"}${v.chaosRes}% to Chaos Resistance` },
    ward: { wing: 1, notableOnly: true, stats: { damageReduction: .00334 }, text: v => v.damageReduction < 0 ? `${Math.abs(pgPct(v.damageReduction))}% increased Damage taken` : `${pgPct(v.damageReduction)}% reduced Damage taken` },
    // Plunder: hybrid power (juice lives on the Shrines alone)
    hybrid: { wing: 2, stats: { damageIncreased: .005, lifePct: .005, energyShieldPct: .005 }, text: v => `${pgPct(v.damageIncreased)}% increased Damage\n${pgPct(v.lifePct)}% increased maximum Life and Energy Shield` },
    pDamage: { wing: 2, notableOnly: true, stats: { damageIncreased: .01 }, text: v => pgSigned(v.damageIncreased, "Damage") },
    pVital: { wing: 2, notableOnly: true, stats: { lifePct: .01, energyShieldPct: .01 }, text: v => pgSigned(v.lifePct, "maximum Life and Energy Shield") },
    pSpeed: { wing: 2, family: true, stats: { attackSpeed: .005, castSpeed: .005 }, text: v => pgSigned(v.attackSpeed, "Attack and Cast Speed") },
    pLeech: { wing: 2, family: true, stats: { leech: .0005, esLeech: .0005 }, text: v => `${pgPct(v.leech, 2)}% of Hit Damage Leeched as Life and as Energy Shield` },
    // Shrine juice (fixed values, one Shrine of each per board)
    ledger: { wing: 2, shrine: true, juice: { tomeSave: 1 }, text: v => `Slotted Tomes have ${pgPct(v.tomeSave)}% chance not to spend a use` },
    undertow: { wing: 2, shrine: true, juice: { depthsFill: 1 }, text: v => `Labyrinth Depths Charge fills ${pgPct(v.depthsFill)}% faster` },
    wayfarer: { wing: 2, shrine: true, juice: { roamerSooner: 1 }, text: v => `The Roamer appears ${pgPct(v.roamerSooner)}% sooner` },
    favour: { wing: 2, shrine: true, juice: { roamerOffers: 1 }, round: 0, text: v => `The Roamer offers ${v.roamerOffers} extra Unique${v.roamerOffers === 1 ? "" : "s"}` },
    pockets: { wing: 2, shrine: true, juice: { depthsEntries: 1 }, round: 0, text: () => "Labyrinth Depths store 1 extra entry" },
    tithe: { wing: 2, shrine: true, juice: { freeRedraw: 1 }, round: 0, text: () => "Labyrinth Depths hand redraws cost no Gold" },
    // Omen-only lines (band 0-1 Omens always carry one; Shrine Omens are these lines alone)
    omenCrit: { wing: 0, omenOnly: true, stats: { critMulti: .02, crit: .1 }, units: [10], text: v => `+${pgPct(v.critMulti)}% to Critical Damage\n+${+v.crit.toFixed(1)}% to Critical Chance` },
    omenHoly: { wing: 2, shrine: true, juice: { rewardHoly: 1 }, round: 0, text: () => "Holy Rares from Ruin rewards roll 1 extra Holy mod" },
    omenUnique: { wing: 2, shrine: true, juice: { rewardUniqueTier: 1 }, round: 0, text: () => "Uniques from Ruin rewards are Tier 0 to 2" },
    omenTreasure: { wing: 2, shrine: true, juice: { rewardTreasure: 1 }, round: 0, text: () => "Treasure from Ruin rewards drops 1 extra Treasure" },
    // Vocations (activity damage: Maps, Labyrinth and Depths bosses, the Depths)
    vMaps: { wing: 0, vocation: true, stats: { mapDamage: .01 }, text: v => pgSigned(v.mapDamage, "Damage in Maps") },
    vBoss: { wing: 0, vocation: true, stats: { bossDamage: .01 }, text: v => pgSigned(v.bossDamage, "Damage against Labyrinth and Depths bosses") },
    vDepths: { wing: 0, vocation: true, stats: { depthsDamage: .01 }, text: v => pgSigned(v.depthsDamage, "Damage in the Labyrinth Depths") },
    vEnrage: { wing: 0, vocation: true, stats: { bossEnrageDelay: 1 }, round: 0, text: v => `Labyrinth and Depths bosses enrage ${v.bossEnrageDelay} seconds later` },
    vBossRank: { wing: 0, vocation: true, stats: { bossRankKills: 1 }, round: 0, text: v => `Depths and Mindscape boss kills count as ${v.bossRankKills} packs toward Ruin rank` },
    vFill: { wing: 2, vocation: true, juice: { depthsFill: 1 }, text: v => `Labyrinth Depths Charge fills ${pgPct(v.depthsFill)}% faster` }
};
const PRESTIGE_JUICE_KEYS = ["tomeSave", "depthsFill", "roamerSooner", "roamerOffers", "depthsEntries", "freeRedraw", "rewardHoly", "rewardUniqueTier", "rewardTreasure"];
const pgPct = (v, digits = 1) => +(v * 100).toFixed(digits);

const PRESTIGE_NAMES = [
    { adj: ["Butcher's", "Red", "Gallows", "Carrion", "Iron", "Grave", "Cinder", "Thorn", "Pyre", "Marrow", "Widow's", "Black", "Rust", "Blood", "Ember", "Wolf's", "Hangman's", "Reaver's", "Sallow", "Flayer's"],
        noun: ["Due", "Harvest", "Rite", "Toll", "Liturgy", "Hunger", "Oath", "Feast", "Edge", "Sermon", "Fang", "Verdict", "Reckoning", "Tithe", "Maw", "Cleaver", "Psalm", "Brand", "Chorus", "Hook"] },
    { adj: ["Stoic", "Ashen", "Hollow", "Bone", "Tallow", "Salt", "Grey", "Barrow", "Mourning", "Pale", "Shroud", "Ossuary", "Warden's", "Cairn", "Stone", "Lich", "Cold", "Sexton's", "Candle", "Moss"],
        noun: ["Hide", "Bulwark", "Ward", "Gate", "Lungs", "Calm", "Wall", "Mantle", "Lamp", "Cloister", "Bell", "Keep", "Wake", "Watch", "Pall", "Rampart", "Vigil", "Ribs", "Shell", "Hearth"] },
    { adj: ["Bound", "Deep", "Wayfarer's", "Gravelord's", "Smuggler's", "Ferryman's", "Cutpurse's", "Pilgrim's", "Grave-robber's", "Miser's", "Peddler's", "Drowned", "Moth-eaten", "Chandler's", "Tinker's", "Beggar's", "Lamplighter's", "Tarnoan"],
        noun: ["Ledger", "Pockets", "Debt", "Tithe", "Favour", "Purse", "Toll", "Cache", "Lantern", "Satchel", "Coin", "Bargain", "Errand", "Road", "Undertow", "Ferry", "Key", "Scales", "Lot", "Map"] }];
const OMEN_NAMES = {
    noun: ["Crown", "Eclipse", "Star", "Mark", "Vow", "Well", "Tide", "Bell", "Lantern", "Throne", "Requiem", "Comet", "Moon", "Pyre", "Shroud", "Choir"],
    of: ["Ruin", "Tarefall", "the Drowned", "Ash", "Hollow Kings", "the Last Rank", "Black Water", "the Unburied", "Dead Saints", "Ten Thousand", "the Deep", "the Wake"],
    adj: ["Drowned", "Hollow", "Bleeding", "Blind", "Starless", "Undying", "Bottomless", "Weeping", "Crowned", "Seventh", "Sunken", "Ashen"]
};
const PRESTIGE_SMALL_POOLS = [["damage", "speed", "execute"], ["vitality", "resist", "bone", "lungs"], ["hybrid"]];
// A line at a fixed value (Shrines, families, Vocations): the atom's per-unit numbers are ignored.
function pgFixed(key, values, units = 0) {
    const atom = PRESTIGE_ATOMS[key], out = {};
    Object.keys(atom.stats || atom.juice).forEach((stat, i) => out[stat] = Array.isArray(values) ? values[i] : values);
    return { key, units, stats: atom.stats ? out : {}, juice: atom.juice ? out : {}, text: atom.text(out) }
}
// Shrines: 0-3 Notables (Undertow in Wrath, Wayfarer's Debt in Vigil, Bound Ledger and Deep Pockets in Plunder),
// 4-6 Omens (Plunder).
const PRESTIGE_SHRINES = [
    { name: "Undertow", lines: () => [pgFixed("undertow", .4)] },
    { name: "Wayfarer's Debt", lines: () => [pgFixed("wayfarer", .35), pgFixed("favour", 2)] },
    { name: "Bound Ledger", lines: () => [pgFixed("ledger", .25)] },
    { name: "Deep Pockets", lines: () => [pgFixed("pockets", 1), pgFixed("tithe", 1)] },
    { name: "Omen of the Hoard", lines: () => [pgFixed("omenHoly", 1)] },
    { name: "Omen of the Reliquary", lines: () => [pgFixed("omenUnique", 1)] },
    { name: "Omen of the Spoils", lines: () => [pgFixed("omenTreasure", 1)] }];
// Ring families (index 1-4: Tempo, Sustain, Edge, Doctrine), per wing; each member nets 12 units. Plunder's
// Wrath Notable in each ring draws from the Wrath column.
const PRESTIGE_RINGS = ["", "Tempo", "Sustain", "Edge", "Doctrine"];
const PRESTIGE_FAMILIES = {
    1: [[{ name: "Haste", lines: [["speed", .10], ["damage", -.08]] }, { name: "Heft", lines: [["damage", .24], ["speed", -.06]] }],
        [{ name: "Bulwark", lines: [["ward", .06], ["vitality", -.06]] }, { name: "Vessel", lines: [["vitality", .18], ["ward", -.02]] }],
        [{ name: "Wanderer", lines: [["pDamage", .08], ["pVital", .08], ["pSpeed", -.02]] }]],
    2: [[{ name: "Bloodthirst", lines: [["leech", .008], ["damage", -.04]] }, { name: "Carrion", lines: [["carrion", .025], ["damage", -.03]] }],
        [{ name: "Mortar", lines: [["bone", .08], ["vitality", -.04]] }, { name: "Lantern", lines: [["resist", 20], ["vitality", -.12]] }],
        [{ name: "Scavenger", lines: [["pLeech", .004], ["pVital", .04]] }]],
    3: [[{ name: "Executioner", lines: [["execute", .40], ["damage", -.08]] }, { name: "Echo", lines: [["repeat", .06], ["damage", -.08]] }],
        [{ name: "Warden", lines: [["resist", 14], ["vitality", -.05]] }, { name: "Ossuary", lines: [["bone", .12], ["vitality", -.12]] }],
        [{ name: "Wanderer", lines: [["pDamage", .08], ["pVital", .08], ["pSpeed", -.02]] }]],
    4: [[{ name: "Rot", lines: [["rot", .10], ["speed", -.06]] }, { name: "Gravity", lines: [["damage", .18], ["vitality", -.06]] }],
        [{ name: "Stillness", lines: [["ward", .08], ["speed", -.06]] }, { name: "Abandon", lines: [["speed", .09], ["ward", -.02]] }],
        [{ name: "Scavenger", lines: [["pLeech", .004], ["pVital", .04]] }]]
};
// The atom lines of a family member, times a scale (2 for a ring Omen).
function pgFamilyLines(member, scale = 1) {
    return member.lines.map(([key, value]) => {
        const atom = PRESTIGE_ATOMS[key], keys = Object.keys(atom.stats || atom.juice), per = (atom.stats || atom.juice)[keys[0]];
        const vals = keys.map(k => +(value * scale * (atom.stats || atom.juice)[k] / per).toFixed(4));
        return pgFixed(key, vals, Math.round(value * scale / per))
    })
}
// Vocations: one per character, chosen on a socket; the other sockets become Callings of it.
const PRESTIGE_VOCATIONS = {
    reaper: { name: "Reaper", what: "Maps", lines: () => [pgFixed("vMaps", .24), pgFixed("vBoss", -.12), pgFixed("vDepths", -.12)], calling: () => [pgFixed("vMaps", .12)] },
    huntsman: { name: "Huntsman", what: "Bosses", lines: () => [pgFixed("vBoss", .20), pgFixed("vEnrage", 10), pgFixed("vBossRank", PRESTIGE_HUNTSMAN_BOSS_KILLS), pgFixed("vMaps", -.12), pgFixed("vDepths", -.12)], calling: () => [pgFixed("vBoss", .12)] },
    delver: { name: "Delver", what: "Depths", lines: () => [pgFixed("vFill", .25), pgFixed("vDepths", .16), pgFixed("vMaps", -.12), pgFixed("vBoss", -.12)], calling: () => [pgFixed("vDepths", .12)] }
};
// Which family member a Notable is (or null for a plain one): half of each ring's Notables are its new family,
// the rest plain or an inner family. Pure function of the seed, the node and its step.
function pgFamilyOf(board, node) {
    if (node.step == null || node.step < PRESTIGE_RING_STEPS[0] || node.shrine != null || node.socket) return null;
    const ring = pgRingOf(node.step), rnd = pgRng(board.seed, "family", node.id), fresh = rnd() < .42 || node.ringLead || node.plunderWrath;
    const r = fresh ? ring : Math.floor(rnd() * ring);
    if (!r && !node.plunderWrath) return null;
    const useRing = r || ring, from = node.plunderWrath ? 0 : node.wing, list = PRESTIGE_FAMILIES[useRing][from];
    return { ring: useRing, from, member: list[Math.floor(rnd() * list.length)] }
}

function pgAtomValues(key, units) {
    const atom = PRESTIGE_ATOMS[key], digits = atom.round ?? 4, out = {};
    Object.entries(atom.stats || atom.juice).forEach(([stat, per]) => out[stat] = +(per * units).toFixed(digits));
    return out
}
function pgLine(key, units) {
    const atom = PRESTIGE_ATOMS[key], values = pgAtomValues(key, units);
    return { key, units, stats: atom.stats ? values : {}, juice: atom.juice ? values : {}, text: atom.text(values) }
}
const pgFits = (key, units) => !PRESTIGE_ATOMS[key].units || PRESTIGE_ATOMS[key].units.includes(units);
function pgPick(rnd, list) { return list[Math.floor(rnd() * list.length)] }

// Splits a budget into lines of the wing's atoms: one big line, two even lines, or a big and a small one.
function pgCompose(rnd, wing, budget, { omen = false } = {}) {
    const atoms = Object.keys(PRESTIGE_ATOMS).filter(key => { const a = PRESTIGE_ATOMS[key]; return a.wing === wing && !a.omenOnly && !a.family && !a.shrine && !a.vocation && !(wing === 2 && key === "hybrid") }),
        lines = [];
    let left = budget;
    if (omen) {
        const special = Object.keys(PRESTIGE_ATOMS).filter(key => PRESTIGE_ATOMS[key].wing === wing && PRESTIGE_ATOMS[key].omenOnly);
        if (special.length) { const key = pgPick(rnd, special), units = PRESTIGE_ATOMS[key].units[0]; lines.push(pgLine(key, units)); left -= units }
    }
    const shapes = wing === 2 ? (left === 24 ? [[12, 12]] : [[left / 2, left / 2]]) : left === 12 ? [[12], [6, 6], [8, 4], [6, 6], [8, 4]] : left === 24 ? [[12, 12], [16, 8], [12, 6, 6]] : left === 16 ? [[8, 8], [10, 6], [12, 4]] : left === 14 ? [[8, 6], [10, 4], [14]] : [[left]];
    for (let tries = 0; tries < 40; tries++) {
        const shape = pgPick(rnd, shapes), used = new Set(lines.map(line => line.key)), picked = [];
        let ok = true;
        for (const units of shape) {
            const fit = atoms.filter(key => !used.has(key) && pgFits(key, units));
            if (!fit.length) { ok = false; break }
            const key = pgPick(rnd, fit);
            used.add(key);
            picked.push(pgLine(key, units))
        }
        if (ok) return lines.concat(picked)
    }
    return lines.concat([pgLine(atoms[0], left)])
}
function pgName(rnd, wing, type) {
    if (type === "j") return rnd() < .5 ? `${pgPick(rnd, OMEN_NAMES.noun)} of ${pgPick(rnd, OMEN_NAMES.of)}` : `The ${pgPick(rnd, OMEN_NAMES.adj)} ${pgPick(rnd, OMEN_NAMES.noun)}`;
    const names = PRESTIGE_NAMES[wing];
    return rnd() < .78 ? `${pgPick(rnd, names.adj)} ${pgPick(rnd, names.noun)}` : `${pgPick(rnd, names.noun)} of ${pgPick(rnd, ["Bone", "Ash", "Salt", "Iron", "the Pit", "the Wake", "Tarefall", "Rot", "Embers", "the Drowned"])}`
}
// A node's content, from the seed and its id alone.
function prestigeNodeContent(board, id) {
    const node = board.nodes[id];
    if (!node || node.type === "start") return null;
    const rnd = pgRng(board.seed, "node", id), wing = node.wing ?? pgWingOf(node);
    if (node.type === "s") {
        const key = pgPick(rnd, PRESTIGE_SMALL_POOLS[wing]);
        return { type: "s", wing, name: `${PRESTIGE_WINGS[wing].name}`, lines: [pgLine(key, 4)] }
    }
    const omen = node.type === "j";
    if (node.shrine != null) { const sh = PRESTIGE_SHRINES[node.shrine]; return { type: node.type, wing, name: sh.name, shrine: node.shrine, lines: sh.lines() } }
    if (node.socket) {
        const voc = prestigeVocation();
        return voc ? { type: "n", wing, name: "Calling", calling: true, voc, lines: PRESTIGE_VOCATIONS[voc].calling() } : { type: "n", wing, name: "Vocation", socket: true, lines: [] }
    }
    const fam = pgFamilyOf(board, node);
    if (fam) {
        const name = fam.member.name, ring = PRESTIGE_RINGS[fam.ring];
        return { type: node.type, wing, name: omen ? `Omen of ${name}` : name, family: fam.ring, from: fam.from, lines: pgFamilyLines(fam.member, omen ? 2 : 1) }
    }
    return { type: node.type, wing, name: pgName(rnd, wing, node.type), lines: pgCompose(rnd, wing, omen ? 24 : 12, { omen }) }
}
// Vocation damage for the fight at hand: Labyrinth and Depths bosses, the Depths, or Maps.
function prestigeActivityDamage(target, passives) {
    const run = typeof player !== "undefined" ? player?.mapRun : null, foe = target || (typeof enemy !== "undefined" ? enemy : null);
    if (!run) return 0;
    if (foe?.depthsBoss) return Math.max(passives.bossDamage || 0, passives.depthsDamage || 0);
    if (foe?.labTrial) return passives.bossDamage || 0;
    return run.depths ? passives.depthsDamage || 0 : passives.mapDamage || 0
}
// Huntsman: a Depths or Mindscape boss kill counts toward Infinite rank (Boss Key arenas don't scale with rank, so no).
function prestigeBossKill() { const kills = getPassiveStats().bossRankKills || 0; if (kills && infiniteUnlocked()) gainInfiniteKill(kills) }
const prestigeEnrageDelay = () => getPassiveStats().bossEnrageDelay || 0;
// The Vocation this character follows (held, or pending in the draft), or null.
function prestigeVocation() {
    const alloc = typeof player !== "undefined" && player?.prestige?.alloc || {}, d = typeof prestigeDraft !== "undefined" && prestigeDraft;
    if (d?.vocation) return d.vocation;
    const held = Object.entries(alloc).find(([id, snap]) => snap.vocation && !(d && d.refund.has(Number(id))));
    return held ? held[1].vocation : null
}

if (typeof module !== "undefined" && typeof window === "undefined") module.exports = { createPrestigeBoard, prestigeEnsureBand, prestigeNodeContent, PRESTIGE_WINGS, PG };

// ----- Character state -----
function defaultPrestige() { return { seed: 1 + Math.floor(Math.random() * 2147483646), genVersion: PRESTIGE_GEN_VERSION, alloc: {} } }
const PRESTIGE_LINE_KEYS = new Set(Object.keys(PRESTIGE_ATOMS));
function sanitizePrestigeLine(raw) {
    if (!raw || !PRESTIGE_LINE_KEYS.has(raw.key)) return null;
    const nums = obj => Object.fromEntries(Object.entries(obj && typeof obj === "object" ? obj : {}).filter(([, v]) => Number.isFinite(v)));
    return { key: raw.key, units: toNumber(raw.units, 0), stats: nums(raw.stats), juice: nums(raw.juice), text: String(raw.text || "") }
}
// Loads a saved board. A save from another generator version gets every point back (with a note), as its node ids
// may point at other places now.
function sanitizePrestige(saved, notes) {
    const p = defaultPrestige();
    if (!saved || typeof saved !== "object") return p;
    // Uber Keystones and Laak's Obsession belong to the character, not the board: they survive regrowth and rerolls.
    p.ubers = Object.fromEntries(Object.keys(PRESTIGE_UBERS).filter(key => saved.ubers?.[key] === true).map(key => [key, true]));
    p.obsession = clamp(Math.floor(toNumber(saved.obsession, 0)), 0, PRESTIGE_OBSESSION_AT);
    const seed = Math.floor(toNumber(saved.seed, 0));
    if (seed > 0) p.seed = seed;
    const alloc = saved.alloc && typeof saved.alloc === "object" ? saved.alloc : {};
    if (saved.genVersion !== PRESTIGE_GEN_VERSION) {
        if (Object.keys(alloc).length) { notes?.push("The Prestige board was regrown with Shrines, ring families and Vocations: every Prestige point was refunded. Auto-Run Maps is paused until you spend them."); p.regrown = true }
        return p
    }
    Object.entries(alloc).forEach(([id, snap]) => {
        const n = Math.floor(toNumber(id, -1)), lines = (Array.isArray(snap?.lines) ? snap.lines : []).map(sanitizePrestigeLine).filter(Boolean);
        const vocation = PRESTIGE_VOCATIONS[snap?.vocation] ? snap.vocation : null, calling = snap?.calling === true;
        if (n > 0 && (lines.length || calling)) p.alloc[n] = { type: ["s", "n", "j"].includes(snap.type) ? snap.type : "s", wing: clamp(Math.floor(toNumber(snap.wing, 0)), 0, 2), name: String(snap.name || "Prestige"), lines, ...(vocation ? { vocation } : {}), ...(calling ? { calling } : {}) }
    });
    return p
}

let prestigeBoardCache = null;
function getPrestigeBoard() {
    const seed = player.prestige.seed;
    if (prestigeBoardCache?.seed !== seed) { prestigeBoardCache = createPrestigeBoard(seed); prestigeEnsureBand(prestigeBoardCache, 2) }
    return prestigeBoardCache
}
const prestigeUnlocked = () => infiniteUnlocked() && getInfiniteRank() >= 1;
function prestigePointsTotal() { const rank = getInfiniteRank(); return infiniteUnlocked() && rank >= 1 ? 1 + Math.floor(rank / PRESTIGE_RANKS_PER_POINT) : 0 }
const prestigeAllocIds = () => Object.keys(player.prestige.alloc).map(Number);
const prestigePointsSpent = () => prestigeAllocIds().length;
const prestigePointsFree = () => Math.max(0, prestigePointsTotal() - prestigePointsSpent());
const prestigeRespecCost = () => Math.min(PRESTIGE_RESPEC_GOLD, PRESTIGE_REFUND_GOLD * prestigePointsSpent());
function prestigeNextPointRank() { const rank = getInfiniteRank(); return rank < 1 ? 1 : (Math.floor(rank / PRESTIGE_RANKS_PER_POINT) + 1) * PRESTIGE_RANKS_PER_POINT }

// Character stats from held nodes (merged in computePassiveStats, like Brilliance: the Atanhoa Clasp doesn't double them).
function prestigeStats() {
    const out = {};
    prestigeLines().forEach(line => Object.entries(line.stats).forEach(([k, v]) => out[k] = (out[k] || 0) + v));
    return out
}
// Every held line; a Calling takes its lines from the Vocation held now.
function prestigeLines() {
    const alloc = player?.prestige?.alloc || {}, voc = Object.values(alloc).find(snap => snap.vocation)?.vocation;
    return Object.values(alloc).flatMap(snap => snap.calling ? (voc ? PRESTIGE_VOCATIONS[voc].calling() : []) : snap.vocation ? PRESTIGE_VOCATIONS[snap.vocation].lines() : snap.lines)
}
// A juice total from held nodes, capped board-wide (PRESTIGE_CAPS).
function prestigeJuice(key) {
    let total = 0;
    prestigeLines().forEach(line => total += line.juice[key] || 0);
    return Math.min(total, PRESTIGE_CAPS[key] ?? Infinity)
}

// ----- Allocate, refund, respec, reroll -----
const prestigeLocked = () => player.mapRun ? "Town only: finish or abandon your map first" : "";
function prestigeCanTake(id, eff = prestigeEffective()) {
    const node = getPrestigeBoard().nodes[id];
    return Boolean(node?.shown) && id > 0 && !eff.has(id) && node.adj.some(o => prestigeOn(eff, o))
}
function prestigeSnapshot(id) {
    const d = prestigeDraft;
    if (d?.vocation && d.vocationNode === id) { const v = PRESTIGE_VOCATIONS[d.vocation]; return { type: "n", wing: getPrestigeBoard().nodes[id].wing, name: v.name, vocation: d.vocation, lines: v.lines() } }
    const c = prestigeNodeContent(getPrestigeBoard(), id);
    if (c.calling) return { type: "n", wing: c.wing, name: "Calling", calling: true, lines: [] };
    return { type: c.type, wing: c.wing, name: c.name, lines: c.lines.map(line => ({ ...line })) }
}
const prestigeIsSocket = id => Boolean(getPrestigeBoard().nodes[id]?.socket);
const prestigeHeldVocationId = () => prestigeAllocIds().find(id => player.prestige.alloc[id].vocation);
// ----- The draft (PoE style): clicks queue changes, Apply commits them, Discard drops them -----
// add: nodes taken but not applied. refund: held nodes marked in Respec mode (250k gold each on Apply).
let prestigeDraft = null, prestigeRespecMode = false;
function prestigeDraftLive() {
    if (prestigeDraft && prestigeDraft.alloc !== player.prestige.alloc) prestigeDraft = null;
    return prestigeDraft || (prestigeDraft = { alloc: player.prestige.alloc, add: new Set(), refund: new Set(), vocation: null, vocationNode: null })
}
function prestigeDraftChanges() { const d = prestigeDraft && prestigeDraftLive(); return d ? d.add.size + d.refund.size + (d.vocationSwap ? 1 : 0) : 0 }
// What you would hold after Apply.
function prestigeEffective() {
    const d = prestigeDraftLive(), out = new Set(prestigeAllocIds().filter(id => !d.refund.has(id)));
    d.add.forEach(id => out.add(id));
    return out
}
const prestigeOn = (eff, id) => id === 0 || eff.has(id);
function prestigeReached(eff) {
    const board = getPrestigeBoard(), seen = new Set([0]), queue = [0];
    while (queue.length) for (const o of board.nodes[queue.shift()].adj) if (eff.has(o) && !seen.has(o)) { seen.add(o); queue.push(o) }
    return seen
}
// After any change: pending nodes cut off from the start drop out, and held nodes cut off get marked for refund.
function prestigeNormalize() {
    const d = prestigeDraftLive();
    if (d.vocationNode != null && !d.add.has(d.vocationNode)) { d.vocation = null; d.vocationNode = null }
    // Callings need a Vocation: without one (none held, none pending) they go too, before reach is checked.
    if (!prestigeVocation()) {
        [...d.add].forEach(id => { if (prestigeIsSocket(id)) d.add.delete(id) });
        prestigeAllocIds().forEach(id => { if (player.prestige.alloc[id].calling) d.refund.add(id) })
    }
    const reached = prestigeReached(prestigeEffective());
    [...d.add].forEach(id => { if (!reached.has(id)) d.add.delete(id) });
    prestigeAllocIds().forEach(id => { if (!d.refund.has(id) && !reached.has(id)) d.refund.add(id) });
    if (d.vocationNode != null && !d.add.has(d.vocationNode)) { d.vocation = null; d.vocationNode = null }
}
// The shortest path from what you would hold to a node (the node included), over grown nodes.
// avoidSockets: never pass through a Vocation socket (they are taken only by choosing a Vocation).
function prestigePathTo(id, avoidSockets = false) {
    const board = getPrestigeBoard(), eff = prestigeEffective(), from = new Map(), queue = [];
    [0, ...eff].forEach(s => { from.set(s, null); queue.push(s) });
    while (queue.length) {
        const c = queue.shift();
        if (c === id) { const path = []; for (let n = id; n !== null && !prestigeOn(eff, n); n = from.get(n)) path.push(n); return path }
        for (const o of board.nodes[c].adj) if (!from.has(o) && board.nodes[o].shown && !(avoidSockets && o !== id && board.nodes[o].socket && !prestigeOn(eff, o))) { from.set(o, c); queue.push(o) }
    }
    return null
}
const prestigeDraftFree = () => prestigePointsTotal() - prestigeEffective().size;
// A click on the board. Takes a node and the path to it; a pending node goes back; in Respec mode a held node
// (and whatever hangs off it) is marked for refund. Ctrl+click applies at once.
function prestigeClickNode(id) {
    if (prestigeLocked()) return notice(prestigeLocked());
    const board = getPrestigeBoard(), d = prestigeDraftLive(), held = Boolean(player.prestige.alloc[id]);
    if (!board.nodes[id]?.shown || id <= 0) return;
    if (d.add.has(id)) { d.add.delete(id); prestigeNormalize(); return renderPrestige() }
    if (held && !d.refund.has(id)) {
        if (!prestigeRespecMode) return notice("Press Respec to mark nodes you hold for refund.");
        if (player.prestige.alloc[id].vocation) { prestigeVocPick = id; return renderPrestige() }
        d.refund.add(id); prestigeNormalize(); return renderPrestige()
    }
    if (prestigeIsSocket(id) && !prestigeVocation()) { prestigeVocPick = id; return renderPrestige() }
    // Without a Vocation, paths go around sockets; if the only way is through one, choose a Vocation there first.
    const noVoc = !prestigeVocation(), path = prestigePathTo(id, noVoc);
    if (!path) {
        const through = noVoc && prestigePathTo(id)?.findLast(n => prestigeIsSocket(n));
        if (through != null && through !== false) { prestigeVocPick = through; return renderPrestige() }
        return
    }
    if (path.length > prestigeDraftFree()) return notice(prestigeDraftFree() > 0 ? `That path needs ${path.length} points; you have ${prestigeDraftFree()}.` : `No Prestige points left. The next comes at Ruin ${prestigeNextPointRank()}.`);
    path.forEach(n => player.prestige.alloc[n] ? d.refund.delete(n) : d.add.add(n));
    renderPrestige()
}
// Refunds cost 250k each, never more than Respec All would; refunding or changing a Vocation costs PRESTIGE_VOCATION_GOLD.
function prestigeDraftGold() {
    if (!prestigeDraft) return 0;
    const d = prestigeDraftLive(), vocId = prestigeHeldVocationId(), vocGone = vocId != null && d.refund.has(vocId);
    return Math.min((d.refund.size - (vocGone ? 1 : 0)) * PRESTIGE_REFUND_GOLD, prestigeRespecCost()) + (vocGone || d.vocationSwap ? PRESTIGE_VOCATION_GOLD : 0)
}
// The Vocation chooser (a socket clicked with no Vocation, or your Vocation clicked in Respec mode to change it).
let prestigeVocPick = null;
function prestigeChooseVocation(key) {
    const id = prestigeVocPick, d = prestigeDraftLive();
    prestigeVocPick = null;
    if (!PRESTIGE_VOCATIONS[key] || id == null) return renderPrestige();
    const held = player.prestige.alloc[id];
    if (held?.vocation) { d.vocationSwap = held.vocation === key ? null : key; return renderPrestige() }
    const path = prestigePathTo(id, true);
    if (!path) return renderPrestige();
    if (path.length > prestigeDraftFree()) { notice(`That path needs ${path.length} points; you have ${prestigeDraftFree()}.`); return renderPrestige() }
    d.vocation = key; d.vocationNode = id;
    path.forEach(n => player.prestige.alloc[n] ? d.refund.delete(n) : d.add.add(n));
    renderPrestige()
}
function prestigeApply() {
    if (!prestigeDraftChanges()) return;
    if (prestigeLocked()) return notice(prestigeLocked());
    const d = prestigeDraftLive(), gold = prestigeDraftGold();
    if (prestigeEffective().size > prestigePointsTotal()) return notice("Not enough Prestige points for these changes.");
    if (player.gold < gold) return notice(`These refunds cost ${gold.toLocaleString()} gold.`);
    if (gold) spendGold(gold);
    d.refund.forEach(id => delete player.prestige.alloc[id]);
    d.add.forEach(id => player.prestige.alloc[id] = prestigeSnapshot(id));
    if (d.vocationSwap) { const vid = prestigeHeldVocationId(), v = PRESTIGE_VOCATIONS[d.vocationSwap]; if (vid != null) player.prestige.alloc[vid] = { ...player.prestige.alloc[vid], name: v.name, vocation: d.vocationSwap, lines: v.lines() } }
    prestigeDraft = null;
    prestigeRespecMode = false;
    afterPrestigeChange()
}
function prestigeDiscard() { prestigeDraft = null; renderPrestige() }
// PoE rule (used by the hover card): a node can be refunded alone only if the rest stays connected.
function prestigeRefundable(id) {
    const eff = prestigeEffective();
    eff.delete(id);
    const reached = prestigeReached(eff);
    return [...eff].every(h => reached.has(h))
}
async function prestigeRespec() {
    const cost = prestigeRespecCost();
    if (prestigeLocked()) return notice(prestigeLocked());
    if (!prestigePointsSpent()) return;
    if (player.gold < cost) return notice(`Respec costs ${cost.toLocaleString()} gold.`);
    if (!await confirmPopup({ title: "Respec Prestige", text: `Refund all ${prestigePointsSpent()} Prestige points for ${cost.toLocaleString()} gold. The board stays the same.`, ok: "Respec", danger: true })) return;
    if (player.gold < cost) return;
    spendGold(cost);
    player.prestige.alloc = {};
    prestigeDraft = null;
    prestigeRespecMode = false;
    afterPrestigeChange()
}
async function prestigeReroll() {
    if (prestigeLocked()) return notice(prestigeLocked());
    if (player.gold < PRESTIGE_REROLL_GOLD) return notice(`Rerolling the board costs ${PRESTIGE_REROLL_GOLD.toLocaleString()} gold.`);
    if (!await confirmPopup({ title: "Reroll the Prestige board", text: `Grow a new board for ${PRESTIGE_REROLL_GOLD.toLocaleString()} gold. Every Notable and Omen changes, and all your Prestige points come back.`, ok: "Reroll", danger: true, type: "REROLL" })) return;
    if (player.gold < PRESTIGE_REROLL_GOLD) return;
    spendGold(PRESTIGE_REROLL_GOLD);
    const seed = player.prestige.seed, ubers = player.prestige.ubers, obsession = player.prestige.obsession;
    player.prestige = { ...defaultPrestige(), ubers, obsession };
    if (player.prestige.seed === seed) player.prestige.seed = seed % 2147483646 + 1;
    prestigeView = null;
    prestigeDraft = null;
    prestigeRespecMode = false;
    afterPrestigeChange()
}
function afterPrestigeChange() {
    invalidateStats();
    requestAutosave();
    renderAll()
}

// ----- The view: fills the Labyrinth panel (or the screen when maximized) -----
let prestigeOpen = false, prestigeMax = false, prestigeView = null, prestigeSearch = "", prestigeHover = null, prestigeSearchIndex = 0;
const PV_SPAN = 6.0; // board units from the centre to the top edge at the furthest zoom-out (it never shows the whole board)
const PV_HOME_Y = -1.3; // the home view sits a little above Survivor's Mark so the top Keystone stays on screen
const PV_ZOOM_STEPS = [1, 1.3, 1.7, 2.2];
function setPrestigeOpen(open) {
    if (open && !prestigeUnlocked()) return notice(infiniteUnlocked() ? "Prestige opens at Ruin 1." : "Prestige opens with Ruin, after the Tier 10 boss.");
    prestigeOpen = open;
    if (open && !expeditionShowsLabyrinth()) showLabyrinth();
    if (!open) { prestigeMax = false; prestigeHover = null; prestigeDraft = null; prestigeRespecMode = false }
    renderAll()
}
function prestigeLinkHtml() {
    if (!infiniteUnlocked()) return "";
    const free = prestigePointsFree(), open = prestigeUnlocked();
    return `<button class="service-link prestige-link${prestigeOpen ? " active" : ""}" data-prestige="toggle" aria-keyshortcuts="${hotkeyLabel("prestige")}" ${open ? "" : `aria-disabled="true" data-tip="Reach Ruin 1."`}>${townGlyph("prestige")}Prestige${free ? `<span class="prestige-badge">${free}</span>` : ""}<kbd>(${hotkeyLabel("prestige")})</kbd></button>`
}
// How far the view may pan: a little past your furthest held node (at least the first ring).
function prestigeReach() {
    const board = getPrestigeBoard();
    let far = 0;
    prestigeAllocIds().forEach(id => { const n = board.nodes[id]; if (n) far = Math.max(far, pgLen(n)) });
    return Math.max(PG.firstBand + 2, far + PG.step * 6)
}
function prestigeEnsureView(board, w, h) {
    const minZoom = h / 2 / PV_SPAN;
    if (!prestigeView) prestigeView = { x: 0, y: PV_HOME_Y, zoom: minZoom, step: 0 };
    prestigeView.zoom = minZoom * PV_ZOOM_STEPS[prestigeView.step];
    const reach = prestigeReach(), r = Math.sqrt(prestigeView.x ** 2 + prestigeView.y ** 2);
    if (r > reach) { prestigeView.x *= reach / r; prestigeView.y *= reach / r }
    const corner = Math.sqrt((w / 2 / prestigeView.zoom + PV_OVERSCAN) ** 2 + (h / 2 / prestigeView.zoom + PV_OVERSCAN) ** 2) + Math.max(Math.abs(prestigeView.x), Math.abs(prestigeView.y)) + 2;
    prestigeEnsureBand(board, pgBandOf(corner) + 1);
    return prestigeView
}
// A capped juice line shows its board-wide cap ("adds up to 30%"), added at display so held snapshots show it too.
// Whole-count atoms (round: 0) show a count, the rest a percent.
function prestigeLineText(line) { return line.text }
function prestigeLineHtml(lines) { return lines.map(line => escapeHtml(prestigeLineText(line)).replaceAll("\n", "<br>")).join("<br>") }
function prestigeCardHtml(id) {
    const board = getPrestigeBoard();
    if (typeof id === "string" && id.startsWith("k")) {
        const wing = PRESTIGE_WINGS[Number(id.slice(1))];
        const uber = prestigeUberOfWing(Number(id.slice(1))), def = PRESTIGE_UBERS[uber];
        if (prestigeUber(uber)) return `<h4>${def.title}</h4><div class="tag">Keystone · ${wing.name} · ${wing.keystone}</div><p class="voc">${def.lines.map(escapeHtml).join("<br>")}</p><div class="f">Awakened when you slew ${wing.keystone}.</div>`;
        return `<h4>${def.title}</h4><div class="tag">Keystone · ${wing.name}</div><p class="voc">${def.lines.map(escapeHtml).join("<br>")}</p><div class="f">Sealed. Slay ${wing.keystone} in the Labyrinth Depths to awaken it.</div>`
    }
    if (id === 0) return `<h4>Survivor's Mark</h4><div class="tag">Prestige</div><p>Every Prestige path starts here.</p><div class="f">${prestigePointsTotal()} points from Ruin ${getInfiniteRank()}.</div>`;
    const d = prestigeDraftLive(), heldSnap = player.prestige.alloc[id],
        pendVoc = d.vocationNode === id && d.vocation ? prestigeSnapshot(id) : null, content = prestigeNodeContent(board, id),
        held = pendVoc || (heldSnap?.calling ? { ...heldSnap, lines: content.lines, voc: content.voc } : heldSnap), c = held || content, wing = PRESTIGE_WINGS[c.wing].name,
        node = board.nodes[id], fam = c.type !== "s" ? pgFamilyOf(board, node) : null,
        tag = node.shrine != null ? `Shrine · ${wing}` : c.vocation ? `Vocation · ${PRESTIGE_VOCATIONS[c.vocation].what}` : c.calling ? `Calling · ${PRESTIGE_VOCATIONS[c.voc || prestigeVocation()]?.name || ""}`
            : c.socket ? "Vocation · choose one" : fam ? `${PRESTIGE_RINGS[fam.ring]} ${c.type === "j" ? "Omen" : "Notable"} · ${PRESTIGE_WINGS[fam.from].name}${fam.from !== node.wing ? " (in Plunder)" : ""}`
            : c.type === "j" ? `Omen Notable · ${wing}` : c.type === "n" ? `Notable · ${wing}` : wing,
        free = prestigeDraftFree(),
        foot = d.add.has(id) ? "Pending. Apply to allocate. Click to take it back."
            : d.refund.has(id) ? `Marked for refund: ${formatCount(PRESTIGE_REFUND_GOLD)} gold on Apply. Click to keep it.`
            : held ? (prestigeRespecMode ? `Allocated. Click to mark for refund: ${formatCount(PRESTIGE_REFUND_GOLD)} gold${prestigeRefundable(id) ? "" : ", with the nodes beyond it"}.` : "Allocated. Press Respec to refund.")
            : prestigeCanTake(id) ? (free > 0 ? "Click to allocate." : `Requires a point. Next at Ruin ${prestigeNextPointRank()}.`)
            : free > 0 ? "Click to take the path to it." : "Not connected yet.";
    const body = c.socket ? Object.values(PRESTIGE_VOCATIONS).map(v => `<p class="voc"><b>${v.name} · ${v.what}</b><br>${prestigeLineHtml(v.lines())}</p>`).join("") + `<p class="note">One per Survivor. The other sockets become Callings of it.</p>`
        : `<p>${prestigeLineHtml(c.lines)}</p>${node.shrine != null ? `<p class="note">One per board.</p>` : c.vocation ? `<p class="note">Changing Vocation costs ${formatCount(PRESTIGE_VOCATION_GOLD)} gold.</p>` : ""}`;
    return `<h4>${c.type === "s" ? "" : escapeHtml(c.socket ? "Vocation" : c.name)}</h4>`.replace("<h4></h4>", "") + `<div class="tag${c.type === "s" ? " solo" : ""}">${tag}</div>${body}<div class="f">${foot}</div>`
}
function prestigeSearchHay(board, id) {
    const c = player.prestige.alloc[id]?.calling ? prestigeNodeContent(board, id) : player.prestige.alloc[id] || prestigeNodeContent(board, id), n = board.nodes[id], fam = pgFamilyOf(board, n);
    return `${c.name} | ${c.lines.map(prestigeLineText).join(" | ")}${n.shrine != null ? " | Shrine" : ""}${n.socket ? " | Vocation | Calling" : ""}${fam ? ` | ${PRESTIGE_RINGS[fam.ring]}` : ""}`
}
function renderPrestige() {
    const lab = el("expeditionLabyrinth");
    if (!lab) return;
    let view = el("prestigeView");
    const show = prestigeOpen && prestigeUnlocked() && expeditionShowsLabyrinth();
    if (!show && prestigeOpen && !prestigeUnlocked()) prestigeOpen = false;
    lab.classList.toggle("prestige-shown", show);
    el("prestigeBackdrop") && (el("prestigeBackdrop").hidden = !(show && prestigeMax));
    if (!show) { prestigeDraft = null; prestigeRespecMode = false; if (view) view.hidden = true; return }
    if (!view) {
        lab.insertAdjacentHTML("beforeend", `<div id="prestigeView" class="prestige-view">`
            + // The Passive Tree's bar: progress and points left, search in the middle, actions and Close right.
            `<div class="pv-bar"><div class="pv-bar-side"><strong>Prestige</strong><span id="prestigeRank"></span><span id="prestigeNext" class="pv-next"></span><span id="prestigePoints" class="pv-points"></span></div>`
            + `<div class="pv-bar-mid"><div class="pv-search"><input id="prestigeSearch" type="search" placeholder="Search nodes" spellcheck="false" autocomplete="off" aria-label="Search Prestige nodes" data-tip="Regex, or plain text. A leading ! keeps what doesn't match. Enter jumps to the next match."><span id="prestigeSearchCount"></span></div></div>`
            + `<div class="pv-bar-side pv-bar-end"><button type="button" data-prestige="mode" id="prestigeModeButton" class="web-respec" aria-pressed="false">Respec</button><button type="button" data-prestige="respec" id="prestigeRespecButton"></button><button type="button" data-prestige="reroll" id="prestigeRerollButton"></button>`
            + `<button type="button" class="pv-close" data-prestige="close" aria-keyshortcuts="Escape"><span aria-hidden="true">✕</span>Close <kbd>(Esc)</kbd></button></div></div>`
            + `<div class="pv-stage" id="prestigeStage"><svg id="prestigeSvg" class="pboard" role="img" aria-label="Prestige board"></svg>`
            + `<div class="world-map-zoom pv-zoom"><button type="button" data-prestige-zoom="in" aria-label="Zoom in">+</button><button type="button" data-prestige-zoom="out" aria-label="Zoom out">−</button><button type="button" data-prestige-zoom="reset" data-tip="Back to Survivor's Mark">Center</button><button type="button" data-prestige-zoom="max" id="prestigeMaxButton"></button></div>`
            + `<div id="prestigePending" class="pv-pending" hidden><button type="button" data-prestige="apply" id="prestigeApplyButton" class="primary">Apply</button><button type="button" data-prestige="discard" id="prestigeDiscardButton">Discard</button></div><div id="prestigeTip" class="ptip" hidden></div><div id="prestigeVocPick" class="ptip pv-voc" hidden></div></div></div>`);
        document.body.insertAdjacentHTML("beforeend", `<div id="prestigeBackdrop" class="world-map-backdrop prestige-backdrop" data-prestige="unmax" hidden></div>`);
        el("prestigeBackdrop").addEventListener("click", () => { prestigeMax = false; renderPrestige() });
        view = el("prestigeView");
        if (prestigePixiOn()) {
            el("prestigeSvg").style.display = "none";
            el("prestigeStage").prepend(prestigePixiStage().canvas);
            prestigePixiStage().canvas.insertAdjacentHTML("afterend", `<div id="prestigeFade" class="pv-fade-layer"></div>`)
        }
        el("prestigeSearch").value = prestigeSearch;
        bindPrestigeStage()
    }
    view.hidden = false;
    view.classList.toggle("pv-max", prestigeMax);
    el("prestigeBackdrop").hidden = !prestigeMax;
    if (prestigeMax) view.style.setProperty("--pv-top", `${Math.max(16, layoutRect(el("game").querySelector(".hero-bar")).bottom + 8)}px`);
    const total = prestigePointsTotal(), spent = prestigeEffective().size, free = Math.max(0, total - spent), respec = prestigeRespecCost(), locked = prestigeLocked(), changes = prestigeDraftChanges();
    el("prestigeRank").textContent = `Ruin ${getInfiniteRank()}`;
    el("prestigePoints").innerHTML = `<b>${spent}</b> / ${total} points${free ? ` · <span class="unspent">${free} unspent</span>` : ""}${changes ? ` · <span class="pend">${changes} pending</span>` : ""}`;
    const mode = el("prestigeModeButton");
    mode.setAttribute("aria-pressed", prestigeRespecMode);
    mode.dataset.tip = `Respec: click nodes you hold to mark them, and every node that depends on them, for refund, then Apply. ${formatCount(PRESTIGE_REFUND_GOLD)} gold per node.`;
    el("prestigePending").hidden = !changes;
    if (changes) {
        const gold = prestigeDraftGold(), short = player.gold < gold, d = prestigeDraftLive(), apply = el("prestigeApplyButton");
        apply.textContent = gold ? `Apply (${gold.toLocaleString()} gold)` : "Apply";
        apply.disabled = short;
        apply.dataset.tip = short ? `These refunds cost ${gold.toLocaleString()} gold; you have ${Math.floor(player.gold).toLocaleString()}.`
            : `Apply (Enter): take ${d.add.size} node${d.add.size === 1 ? "" : "s"}${d.refund.size ? `, refund ${d.refund.size}` : ""}.`;
        const discard = el("prestigeDiscardButton"), armed = armedButton === "prestige-discard";
        discard.textContent = armed ? "Confirm discard?" : "Discard";
        discard.classList.toggle("confirming", armed);
        discard.dataset.tip = "Drop every change you haven't applied. Click twice, or press Backspace twice."
    }
    // Next point: a short track over the Ruin ranks since the last point, the rank it lands at, the packs left in its tip.
    const next = prestigeNextPointRank(), from = Math.max(0, next - PRESTIGE_RANKS_PER_POINT), kills = player.infiniteKills || 0,
        fill = Math.min(1, Math.max(0, (kills / INFINITE_KILLS_PER_RANK - from) / (next - from))), packs = Math.max(0, next * INFINITE_KILLS_PER_RANK - kills);
    el("prestigeNext").innerHTML = `<span class="pv-track"><span style="width:${(fill * 100).toFixed(1)}%"></span></span>rank <b>${next}</b>`;
    el("prestigeNext").dataset.tip = `Next Prestige point at Ruin ${next}: ${packs.toLocaleString()} more packs at your peak.`;
    const rb = el("prestigeRespecButton");
    rb.innerHTML = `Respec All <b>${formatCount(respec)} gold</b>`;
    rb.disabled = !prestigePointsSpent() || player.gold < respec || Boolean(locked);
    rb.dataset.tip = locked || (!prestigePointsSpent() ? "Nothing to refund." : `Refunds every Prestige point: ${respec.toLocaleString()} gold (${formatCount(PRESTIGE_REFUND_GOLD)} per node, at most ${formatCount(PRESTIGE_RESPEC_GOLD)}).${player.gold < respec ? ` You need ${(respec - Math.floor(player.gold)).toLocaleString()} more.` : ""}`);
    const xb = el("prestigeRerollButton");
    xb.innerHTML = `Reroll Board <b>${formatCount(PRESTIGE_REROLL_GOLD)} gold</b>`;
    xb.disabled = player.gold < PRESTIGE_REROLL_GOLD || Boolean(locked);
    xb.dataset.tip = locked || `Grows a new board: every Notable and Omen changes and all points come back. ${PRESTIGE_REROLL_GOLD.toLocaleString()} gold.${player.gold < PRESTIGE_REROLL_GOLD ? ` You need ${(PRESTIGE_REROLL_GOLD - Math.floor(player.gold)).toLocaleString()} more.` : ""}`;
    el("prestigeMaxButton").textContent = prestigeMax ? "Minimize" : "Maximize";
    renderPrestigeVocPick();
    drawPrestigeBoard(false)
}
// Chooser glyphs, one per Vocation (16-unit box, gold via CSS): scythe, arrow, pick.
const PRESTIGE_VOC_GLYPH = {
    reaper: '<path class="s" d="M1.6 7.6Q4.2 0 3.2-6.8"/><path class="s" d="M3.3 .6.2 1.8" style="stroke-width:1.4"/><path d="M3.8-7.2C-1-7.8-5.8-5.6-7.8-1.2-4.6-3.8-.8-4.8 3.2-4.4Z"/>',
    huntsman: '<path d="M0-7.8 4-2.2 1.3-2.2 1.3 3.8 3.6 7 1.4 7 0 5.4-1.4 7-3.6 7-1.3 3.8-1.3-2.2-4-2.2Z"/>',
    delver: '<path d="M-7-2.6C-3.6-6.4 3.6-6.4 7-2.6 3.4-4.4-3.4-4.4-7-2.6Z"/><path class="s" d="M0-4.6 0 7.2" style="stroke-width:2"/>'
};
// ----- Uber Keystones: the first kill of each Uber awakens its wing's Keystone, for good. Pure reward, no points. -----
const PRESTIGE_OBSESSION_AT = 10, PRESTIGE_COVETED_LIFE = .4, PRESTIGE_COVETED_GOLD = 5, PRESTIGE_AVARICE_SECONDS = 15, PRESTIGE_AVARICE_MORE = .25, PRESTIGE_PLAYER_MOD_SCALE = .5;
const PRESTIGE_UBERS = {
    qualikan: { wing: 0, title: "The Shade Covets", lines: [
        "One Rare monster in each Map is Coveted",
        `Coveted monsters have ${Math.round(PRESTIGE_COVETED_LIFE * 100)}% more Life and drop ${PRESTIGE_COVETED_GOLD} times as much Gold`,
        `Slaying a Coveted monster grants Avarice for ${PRESTIGE_AVARICE_SECONDS} seconds`,
        `Avarice: ${Math.round(PRESTIGE_AVARICE_MORE * 100)}% more Damage`] },
    arkea: { wing: 1, title: "Her Walls, His Mind", lines: [
        `Penalties that affect you on Maps, Mindscapes and the Labyrinth Depths have ${Math.round(PRESTIGE_PLAYER_MOD_SCALE * 100)}% reduced effect`] },
    laak: { wing: 2, title: "Laak's Obsession", lines: [
        `Slaying a Map, Labyrinth, Mindscape or Labyrinth Depths boss adds a Descent, up to ${PRESTIGE_OBSESSION_AT}`,
        `At ${PRESTIGE_OBSESSION_AT} Descents, your next boss is Hunted`,
        "Hunted Bosses drop a valuable Unique and a random Uber Fragment"] }
};
// Awakened Keystone glyphs (his picks 2026-11-28): Grasping Hand, Needle and Walls, Arrow Into the Deep. 20-unit box.
const PRESTIGE_UBER_GLYPH = {
    qualikan: '<circle cy="3.6" r="4.2" fill="none" stroke="#ffcf6b" stroke-width="1.5"/><circle cy="3.6" r="1.4" fill="#ffcf6b"/><path d="M-6.8 2.8C-7.4-1-6.4-5.2-3.8-7.6M-3.2 1.2C-3.4-2.6-2.6-6.2-1-8.4M0 .2C0-3.6.6-6.6 1.8-8.4M3.2 1.2C3.6-2.4 4.6-5.4 6-7M6.8 3C7.6.4 7.8-1.6 7.6-3.2" stroke="#ffcf6b" stroke-width="1.5" stroke-linecap="round" fill="none"/>',
    arkea: '<path d="M-7-7H7V7H-7V-3H3V3H-3V0" fill="none" stroke="#ffcf6b" stroke-width="1.4"/><path d="M-9.4 9.4 7.6-7.6" stroke="#ffcf6b" stroke-width="1.2"/><path d="M7.6-7.6 9.2-9.2" stroke="#ffcf6b" stroke-width=".7"/><ellipse cx="-7.4" cy="7.4" rx="1.6" ry=".8" transform="rotate(-45 -7.4 7.4)" fill="none" stroke="#ffcf6b" stroke-width=".8"/>',
    laak: '<ellipse cy="5.6" rx="8.2" ry="2.6" fill="none" stroke="#ffcf6b" stroke-width="1"/><ellipse cy="5.6" rx="5" ry="1.5" fill="none" stroke="#ffcf6b" stroke-width="1"/><path d="M0-9.4V4" stroke="#ffcf6b" stroke-width="1.4"/><path d="M0 6.6-2.2 2.6H2.2Z" fill="#ffcf6b"/><path d="M0-9.4-2.2-7V-4.6L0-6.6 2.2-4.6V-7Z" fill="#ffcf6b"/>'
};
const prestigeUberOfWing = wing => Object.keys(PRESTIGE_UBERS).find(key => PRESTIGE_UBERS[key].wing === wing);
const prestigeUber = key => player?.prestige?.ubers?.[key] === true;
// Called by the Labyrinth Depths on every Uber kill; only the first awakens the Keystone.
function prestigeUberKill(key) {
    const def = PRESTIGE_UBERS[key];
    if (!def || prestigeUber(key)) return;
    (player.prestige.ubers ||= {})[key] = true;
    showToast(`<span class="toast-label">Prestige Keystone</span><b>${escapeHtml(def.title)}</b><small>${escapeHtml(def.lines[0])}</small>`, "unique", true);
    if (prestigeOpen) renderPrestige()
}
// Her Walls, His Mind: map modifiers that affect the player (every "player…" effect) are scaled down.
const prestigePlayerModScale = key => key.startsWith("player") && prestigeUber("arkea") ? PRESTIGE_PLAYER_MOD_SCALE : 1;
// The Shade Covets: the first Rare of each map (not the Labyrinth Depths) is Coveted.
function prestigeCovet(foe) {
    const run = player.mapRun;
    // Laak's Obsession: at full Descents the next boss is Hunted (marked on the Battleground).
    if (prestigeObsessionBoss(foe) && (player.prestige.obsession || 0) >= PRESTIGE_OBSESSION_AT) foe.hunted = true;
    if (!prestigeUber("qualikan") || !run || run.depths || run.coveted || foe.rarity !== "Rare") return;
    run.coveted = true;
    foe.coveted = true;
    foe.maxHp = Math.floor(foe.maxHp * (1 + PRESTIGE_COVETED_LIFE));
    foe.name = `Coveted ${foe.name}`
}
// A boss that counts for Laak's Obsession: a real boss in a Map, the Labyrinth, a Mindscape or the Depths (not an Echo or a Shade).
const prestigeObsessionBoss = foe => prestigeUber("laak") && foe.boss && !foe.echo && !foe.shade && Boolean(player.mapRun);
const prestigeGoldMore = foe => foe?.coveted ? PRESTIGE_COVETED_GOLD : 1;
const prestigeDamageMore = () => buffStacks("avarice") ? 1 + PRESTIGE_AVARICE_MORE : 1;
// Every kill: Avarice from a Coveted monster; Descents from bosses in Maps, the Labyrinth, Mindscapes and the Depths.
// A Hunted boss's Unique cascades from the top: a Legendary first, then Tier 0 down to Tier 9, each roll that fails falls a step.
const PRESTIGE_HUNTED_LEGENDARY = 1 / 1000,
    PRESTIGE_HUNTED_CASCADE = [.05, .15, .25, .35, .5, .5, .5, .5, .5, 1]; // chance to stop at Tier 0..9
function prestigeHuntedUnique(itemLevel) {
    const legendaries = Object.keys(uniqueDefs).filter(key => uniqueDefs[key].legendary);
    if (legendaries.length && Math.random() < PRESTIGE_HUNTED_LEGENDARY) return buildUnique(legendaries[roll(0, legendaries.length - 1)], itemLevel);
    const tiers = PRESTIGE_HUNTED_CASCADE.map((chance, tier) => tier).filter(tier => Object.values(uniqueDefs).some(def => !def.depths && !def.legendary && def.classes.includes(player.classKey) && def.tier === tier && (def.level ?? 1) <= itemLevel));
    const tier = tiers.find((t, i) => i === tiers.length - 1 || Math.random() < PRESTIGE_HUNTED_CASCADE[t]);
    return makeUnique(itemLevel, true, { minTier: tier ?? 0, maxTier: tier ?? 9, legendary: false })
}
function prestigeOnKill(foe) {
    if (foe.coveted) addBuff("avarice", PRESTIGE_AVARICE_SECONDS);
    if (!prestigeObsessionBoss(foe)) return;
    const p = player.prestige;
    if ((p.obsession || 0) < PRESTIGE_OBSESSION_AT) { p.obsession = (p.obsession || 0) + 1; return }
    p.obsession = 0;
    receiveItem(prestigeHuntedUnique(mapItemLevel(player.mapRun.tier || MAX_MAP_TIER)), true);
    if (typeof depthsGrantFragment === "function") depthsGrantFragment(["arkea", "qualikan", "laak"][roll(0, 2)]);
    notice(`${foe.name} was Hunted (Laak's Obsession).`)
}
// Laak's Obsession shows as a counter in the Buffs list.
function prestigeBuffRows() {
    if (!prestigeUber("laak")) return [];
    const n = player.prestige.obsession || 0, hunted = n >= PRESTIGE_OBSESSION_AT;
    return [{ text: hunted ? "Obsession: next boss Hunted" : `Obsession ${n}/${PRESTIGE_OBSESSION_AT}`, title: `Laak's Obsession: each boss slain in a Map, the Labyrinth, a Mindscape or the Labyrinth Depths adds a Descent. At ${PRESTIGE_OBSESSION_AT}, your next boss is Hunted and drops a valuable Unique and a random Uber Fragment.` }]
}
// The Vocation a socket shows: a pending change, else the chosen (or drafted) one; null shows the crown.
function prestigeShownVocation(d) { return d?.vocationSwap || prestigeVocation() }
// The same glyphs for Pixi (s = pixels per glyph unit).
function pxVocGlyph(N, x, y, s, voc, color, alpha) {
    const X = q => x + q * s, Y = q => y + q * s, line = w => ({ width: w * s, color, alpha, cap: "round" });
    if (voc === "reaper") {
        N.moveTo(X(1.6), Y(7.6)).quadraticCurveTo(X(4.2), Y(0), X(3.2), Y(-6.8)).stroke(line(1.6));
        N.moveTo(X(3.3), Y(.6)).lineTo(X(.2), Y(1.8)).stroke(line(1.4));
        N.moveTo(X(3.8), Y(-7.2)).bezierCurveTo(X(-1), Y(-7.8), X(-5.8), Y(-5.6), X(-7.8), Y(-1.2)).bezierCurveTo(X(-4.6), Y(-3.8), X(-.8), Y(-4.8), X(3.2), Y(-4.4)).closePath().fill({ color, alpha })
    } else if (voc === "huntsman") {
        N.poly([0, -7.8, 4, -2.2, 1.3, -2.2, 1.3, 3.8, 3.6, 7, 1.4, 7, 0, 5.4, -1.4, 7, -3.6, 7, -1.3, 3.8, -1.3, -2.2, -4, -2.2].map((q, i) => i % 2 ? Y(q) : X(q))).fill({ color, alpha })
    } else if (voc === "delver") {
        N.moveTo(X(-7), Y(-2.6)).bezierCurveTo(X(-3.6), Y(-6.4), X(3.6), Y(-6.4), X(7), Y(-2.6)).bezierCurveTo(X(3.4), Y(-4.4), X(-3.4), Y(-4.4), X(-7), Y(-2.6)).closePath().fill({ color, alpha });
        N.moveTo(X(0), Y(-4.6)).lineTo(X(0), Y(7.2)).stroke(line(2))
    }
}
// The Vocation chooser: three Vocations (and Cancel), over the board.
function renderPrestigeVocPick() {
    const box = el("prestigeVocPick");
    if (!box) return;
    box.hidden = prestigeVocPick == null;
    if (box.hidden) return;
    const current = player.prestige.alloc[prestigeVocPick]?.vocation;
    box.innerHTML = `<h4>${current ? "Change Vocation" : "Choose a Vocation"}</h4><div class="tag">${current ? `${formatCount(PRESTIGE_VOCATION_GOLD)} gold on Apply` : "One per Survivor"}</div>`
        + Object.entries(PRESTIGE_VOCATIONS).map(([key, v]) => `<button type="button" class="pv-plaque" data-prestige-voc="${key}"${key === current ? " disabled" : ""}><span class="sock"><svg width="22" height="22" viewBox="-8 -8 16 16">${PRESTIGE_VOC_GLYPH[key] || ""}</svg></span><b>${v.name} · ${v.what}</b><small>${prestigeLineHtml(v.lines())}</small></button>`).join("")
        + `<div class="f"><button type="button" class="pv-plain" data-prestige-voc="cancel">Cancel</button></div>`
}
// Panning only slides the drawn board (one transform); the board is drawn with PV_OVERSCAN units to spare on every
// side and redrawn when the view nears the edge of what was drawn, or when anything else changes.
const PV_OVERSCAN = 3;
let prestigeDrawKey = "", prestigeAnchor = null, prestigeFrame = 0;
function schedulePrestigeDraw() { if (!prestigeFrame) prestigeFrame = requestAnimationFrame(() => { prestigeFrame = 0; drawPrestigeBoard(false) }) }
function slidePrestigeBoard(v, z) {
    const a = prestigeAnchor, world = el("pvWorld"), sky = el("pvSky");
    if (!a || !world) return;
    world.setAttribute("transform", `translate(${((a.x - v.x) * z).toFixed(1)},${((a.y - v.y) * z).toFixed(1)})`);
    sky.setAttribute("transform", `translate(${((a.x - v.x) * z * .5).toFixed(1)},${((a.y - v.y) * z * .5).toFixed(1)})`)
}
function drawPrestigeBoard(force = true) {
    if (prestigePixiOn()) return drawPrestigePixi();
    const stage = el("prestigeStage"), svg = el("prestigeSvg");
    if (!stage || !svg) return;
    const rect = stage.getBoundingClientRect(), w = Math.max(200, rect.width / (typeof uiZoom !== "undefined" && uiZoom || 1)), h = Math.max(200, rect.height / (typeof uiZoom !== "undefined" && uiZoom || 1));
    const board = getPrestigeBoard(), v = prestigeEnsureView(board, w, h), z = v.zoom;
    const dr = prestigeDraftLive(), key = [player.prestige.seed, board.nodes.length, prestigeAllocIds().join("."), [...dr.add].join("."), [...dr.refund].join("."), dr.vocation, dr.vocationSwap, prestigeRespecMode, prestigePointsTotal(), Object.keys(player.prestige.ubers || {}).join("."), v.step, prestigeSearch, w, h].join("|"),
        anchor = prestigeAnchor, margin = PV_OVERSCAN - 1;
    if (!force && key === prestigeDrawKey && anchor && Math.abs(v.x - anchor.x) < margin && Math.abs(v.y - anchor.y) < margin) return slidePrestigeBoard(v, z);
    prestigeDrawKey = key;
    prestigeAnchor = { x: v.x, y: v.y };
    const
        X = n => (n.x - v.x) * z + w / 2, Y = n => (n.y - v.y) * z + h / 2,
        hw = w / 2 / z + 1.5 + PV_OVERSCAN, hh = h / 2 / z + 1.5 + PV_OVERSCAN,
        inView = n => n.shown && Math.abs(n.x - v.x) < hw && Math.abs(n.y - v.y) < hh,
        onScreen = n => Math.abs(n.x - v.x) < w / 2 / z && Math.abs(n.y - v.y) < h / 2 / z;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const sockVoc = prestigeShownVocation(dr);
    const held = new Set(prestigeAllocIds()), eff = prestigeEffective(), on = id => prestigeOn(eff, id), pend = id => dr.add.has(id),
        turn = -((performance.now() / 1000) % 9).toFixed(2), pulse = -((performance.now() / 1000) % 3).toFixed(2), free = prestigePointsTotal() - eff.size;
    // Fog: how many steps each node is from what you hold (or would hold).
    const fog = new Map(), queue = [0, ...eff];
    queue.forEach(id => fog.set(id, 0));
    while (queue.length) { const c = queue.shift(), d = fog.get(c); if (d >= 6) continue; for (const o of board.nodes[c].adj) if (!fog.has(o)) { fog.set(o, d + 1); queue.push(o) } }
    const alpha = id => { const d = fog.get(id) ?? 99; return d <= 2 ? 1 : d <= 5 ? .5 : .22 };
    const re = labSearchRe(prestigeSearch), hits = [];
    let lines = "", nodesHtml = "", labels = "";
    const visible = board.nodes.filter(inView);
    for (const n of visible) for (const o of n.adj) {
        const m = board.nodes[o];
        if (!m.shown || (inView(m) && o < n.id)) continue;
        lines += `<line x1="${X(n).toFixed(1)}" y1="${Y(n).toFixed(1)}" x2="${X(m).toFixed(1)}" y2="${Y(m).toFixed(1)}" class="pl${on(n.id) && on(o) ? (pend(n.id) || pend(o) ? " lit pend" : " lit") : ""}" opacity="${Math.min(alpha(n.id), alpha(o))}"/>`
    }
    board.keystones.forEach((k, i) => k.links.forEach(id => { const m = board.nodes[id]; lines += `<line x1="${X(k).toFixed(1)}" y1="${Y(k).toFixed(1)}" x2="${X(m).toFixed(1)}" y2="${Y(m).toFixed(1)}" class="pl ksl"/>` }));
    for (const n of visible) {
        if (n.id === 0) continue;
        const c = held.has(n.id) ? player.prestige.alloc[n.id] : { type: n.type, name: null }, type = c.type, can = free > 0 && prestigeCanTake(n.id, eff),
            refund = dr.refund.has(n.id), state = pend(n.id) ? " alloc pend" : refund ? " refund" : held.has(n.id) ? " alloc" : "",
            hit = re && prestigeSearchHit(re, board, n.id), r = type === "s" ? 7 : type === "n" ? 12 : 14, x = X(n).toFixed(1), y = Y(n).toFixed(1),
            op = type === "s" ? alpha(n.id) : Math.max(alpha(n.id), .6);
        if (hit && onScreen(n)) hits.push(n.id);
        const mark = prestigeMark(board, n),
            glyph = mark?.kind === "shrine" ? '<rect x="-12" y="-12" width="24" height="24" transform="rotate(45)" class="shr"/><path d="M0-6 4-1 3 3 0 6-3 3-4-1Z" class="fl"/>'
                : mark?.kind === "socket" ? `<circle r="21" class="vring"/><circle r="16" class="voc"/>${sockVoc ? `<g class="vg" transform="scale(.95)">${PRESTIGE_VOC_GLYPH[sockVoc]}</g>` : '<path d="M-7 4-7-4-3.5 0 0-6 3.5 0 7-4 7 4Z" class="fl"/>'}`
                : `<circle r="${r}"/>${mark?.kind === "ring" && type === "n" ? `<text y="4.5" class="pnum">${mark.numeral}</text>` : ""}`;
        nodesHtml += `<g class="pn ${type}${state}${can ? " can" : ""}${hit ? " hit" : ""}${prestigeHover === n.id ? " hover" : ""}${mark ? ` m-${mark.kind}` : ""}" data-pn="${n.id}" transform="translate(${x},${y})" opacity="${mark?.kind === "shrine" ? Math.max(op, .85) : op}" style="--pd:${pulse}s">`
            + `${type === "j" ? '<circle r="24" class="jglow"/>' : ""}${glyph}${state === " alloc pend" || refund ? `<circle r="${r + 6}" class="pring" pathLength="100" style="animation-delay:${turn}s"/>` : ""}${type === "j" ? '<path d="M0-7 2-2 7-2 3 1.5 4.5 7 0 4 -4.5 7 -3 1.5 -7-2 -2-2Z" class="star"/>' : ""}${hit ? `<circle r="${r + 6}" class="ring"/>` : ""}<circle r="${Math.max(r, 12) + 4}" class="hitbox"/></g>`;
        if (type !== "s" && ((fog.get(n.id) ?? 99) <= 5 || mark?.kind === "shrine")) labels += `<text x="${x}" y="${(+y + (type === "j" ? 32 : mark?.kind === "socket" ? 30 : mark?.kind === "shrine" ? 29 : 26)).toFixed(1)}" class="plab ${type}${mark?.kind === "shrine" || mark?.kind === "socket" ? " gold" : ""}">${escapeHtml(c.calling ? "Calling" : c.name || prestigeNodeContent(board, n.id).name)}</text>`
    }
    board.keystones.forEach((k, i) => {
        const x = X(k), y = Y(k), uber = prestigeUberOfWing(i), awake = prestigeUber(uber);
        nodesHtml += `<g class="pk${awake ? " awake" : ""}" data-pn="k${i}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><rect x="-18" y="-18" width="36" height="36" transform="rotate(45)"/>${awake ? `<g transform="scale(1.5)">${PRESTIGE_UBER_GLYPH[uber]}</g>` : '<rect x="-6" y="-2" width="12" height="9" class="lockb"/><path d="M-4-2v-4a4 4 0 0 1 8 0v4" class="lock"/>'}<circle r="26" class="hitbox"/></g>`;
        labels += `<text x="${x.toFixed(1)}" y="${(y - 30).toFixed(1)}" class="plab k${awake ? " gold" : ""}">${awake ? PRESTIGE_UBERS[uber].title : PRESTIGE_WINGS[i].keystone}</text>`
    });
    const s = { x: X(board.nodes[0]), y: Y(board.nodes[0]) };
    nodesHtml += `<g class="pstart" data-pn="0" transform="translate(${s.x.toFixed(1)},${s.y.toFixed(1)})"><circle r="18"/><circle r="10" class="in"/><circle r="22" class="hitbox"/></g>`;
    labels += `<text x="${s.x.toFixed(1)}" y="${(s.y + 38).toFixed(1)}" class="plab st">Survivor's Mark</text>`;
    // The sky: faint fixed stars per board cell, drifting at half the pan speed.
    let sky = "";
    const P = .5, sx = v.x * P, sy = v.y * P, cell = 1.5, shw = hw * 1.2, shh = hh * 1.2;
    for (let gx = Math.floor((sx - shw) / cell); gx <= Math.floor((sx + shw) / cell); gx++) for (let gy = Math.floor((sy - shh) / cell); gy <= Math.floor((sy + shh) / cell); gy++) {
        const rnd = pgRng("sky", gx, gy), count = rnd() < .35 ? 2 : 1;
        for (let i = 0; i < count; i++) {
            const px = (gx + rnd()) * cell, py = (gy + rnd()) * cell, size = rnd(), bright = rnd() < .08;
            sky += `<circle cx="${((px - sx) * z + w / 2).toFixed(1)}" cy="${((py - sy) * z + h / 2).toFixed(1)}" r="${(bright ? 1.4 + size * .6 : .3 + size * 1).toFixed(2)}" class="psky${bright ? " b" : ""}"/>`
        }
    }
    const cx = w / 2, cy = h / 2;
    // Edge fade: a vignette laid over the board (cheap to slide under, unlike a mask).
    svg.innerHTML = `<defs><radialGradient id="pvFade" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${Math.max(w, h) * .62}" gradientTransform="translate(${cx} ${cy}) scale(1 ${(h / Math.max(w, h) * 1.2).toFixed(3)}) translate(${-cx} ${-cy})"><stop offset=".6" stop-color="#08070d" stop-opacity="0"/><stop offset="1" stop-color="#08070d"/></radialGradient></defs>`
        + `<g class="psky-layer"><g id="pvSky">${sky}</g></g><g id="pvWorld">${lines}${nodesHtml}${labels}</g><rect class="pv-fade" width="${w}" height="${h}" fill="url(#pvFade)"/>`;
    el("prestigeSearchCount").textContent = re ? `${hits.length} in view` : "";
    prestigeLastHits = hits
}
let prestigeLastHits = [];
const prestigeSearchHit = (re, board, id) => labSearchHit(re, prestigeSearchHay(board, id));
// Enter in the search box: centre on the next matching node you have explored (shown nodes, nearest first).
function prestigeJumpToMatch() {
    const re = labSearchRe(prestigeSearch);
    if (!re) return;
    const board = getPrestigeBoard(), reach = prestigeReach(),
        matches = board.nodes.filter(n => n.shown && n.id > 0 && pgLen(n) <= reach && prestigeSearchHit(re, board, n.id)).sort((a, b) => pgLen(a) - pgLen(b) || a.id - b.id);
    if (!matches.length) return notice("No Prestige node within reach matches.");
    const n = matches[prestigeSearchIndex++ % matches.length];
    prestigeView.x = n.x; prestigeView.y = n.y;
    prestigeHover = n.id;
    drawPrestigeBoard()
}
function prestigeZoom(dir, at) {
    if (!prestigeView) return;
    const old = prestigeView.step, next = clamp(old + dir, 0, PV_ZOOM_STEPS.length - 1);
    if (next === old) return;
    if (at) { const k = 1 - PV_ZOOM_STEPS[old] / PV_ZOOM_STEPS[next]; prestigeView.x += at.x * k; prestigeView.y += at.y * k }
    prestigeView.step = next;
    drawPrestigeBoard()
}
function showPrestigeTip(id, event) {
    const tip = el("prestigeTip"), stage = el("prestigeStage");
    if (id === null || id === undefined) { tip.hidden = true; return }
    tip.innerHTML = prestigeCardHtml(id);
    tip.hidden = false;
    const r = stage.getBoundingClientRect(), z = typeof uiZoom !== "undefined" && uiZoom || 1,
        x = (event.clientX - r.left) / z, y = (event.clientY - r.top) / z, w = r.width / z, h = r.height / z;
    tip.style.left = `${Math.min(w - tip.offsetWidth - 8, x + 18)}px`;
    tip.style.top = `${Math.min(h - tip.offsetHeight - 8, Math.max(8, y - 20))}px`
}
function bindPrestigeStage() {
    const stage = el("prestigeStage"), pixi = prestigePixiOn(), svg = pixi ? prestigePixiStage().canvas : el("prestigeSvg");
    let drag = null;
    const idOf = event => { if (pixi) return prestigePixiHit(event); const g = event.target.closest?.("[data-pn]"); if (!g) return null; const v = g.dataset.pn; return v.startsWith("k") ? v : Number(v) };
    svg.addEventListener("pointerdown", event => { if (event.button !== 0 || !prestigeView) return; drag = { x: event.clientX, y: event.clientY, vx: prestigeView.x, vy: prestigeView.y, moved: false, id: idOf(event) }; svg.setPointerCapture(event.pointerId) });
    svg.addEventListener("pointermove", event => {
        if (drag) {
            const z = (typeof uiZoom !== "undefined" && uiZoom || 1) * prestigeView.zoom, dx = event.clientX - drag.x, dy = event.clientY - drag.y;
            if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; stage.classList.add("dragging"); showPrestigeTip(null) }
            if (drag.moved) { prestigeView.x = drag.vx - dx / z; prestigeView.y = drag.vy - dy / z; schedulePrestigeDraw() }
            return
        }
        const id = idOf(event);
        const hover = typeof id === "number" ? id : null;
        if (hover !== prestigeHover && pixi) prestigeHover = hover;
        else if (hover !== prestigeHover) {
            svg.querySelector(".pn.hover")?.classList.remove("hover");
            if (hover !== null) svg.querySelector(`.pn[data-pn="${hover}"]`)?.classList.add("hover");
            prestigeHover = hover
        }
        showPrestigeTip(id, event)
    });
    svg.addEventListener("pointerup", event => {
        const d = drag;
        drag = null;
        stage.classList.remove("dragging");
        if (!d || d.moved || typeof d.id !== "number" || d.id === 0) return;
        prestigeClickNode(d.id);
        if (event.ctrlKey || event.metaKey) prestigeApply();
        const id = d.id;
        requestAnimationFrame(() => { if (pixi || svg.querySelector(`[data-pn="${id}"]`)) showPrestigeTip(id, event) })
    });
    svg.addEventListener("pointerleave", () => { if (!drag) { prestigeHover = null; if (!pixi) svg.querySelector(".pn.hover")?.classList.remove("hover"); showPrestigeTip(null) } });
    svg.addEventListener("wheel", event => {
        event.preventDefault();
        const r = stage.getBoundingClientRect(), z = (typeof uiZoom !== "undefined" && uiZoom || 1);
        const at = { x: ((event.clientX - r.left) / z - r.width / z / 2) / prestigeView.zoom, y: ((event.clientY - r.top) / z - r.height / z / 2) / prestigeView.zoom };
        prestigeZoom(event.deltaY < 0 ? 1 : -1, at)
    }, { passive: false });
    el("prestigeSearch").addEventListener("input", event => { prestigeSearch = event.target.value; prestigeSearchIndex = 0; drawPrestigeBoard() });
    el("prestigeSearch").addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); prestigeJumpToMatch() } });
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (prestigeOpen) drawPrestigeBoard() }).observe(stage)
}
// Clicks on the Prestige link, bar buttons, zoom controls and the backdrop.
function handlePrestigeClick(target) {
    const act = target.closest("[data-prestige]")?.dataset.prestige, zoom = target.closest("[data-prestige-zoom]")?.dataset.prestigeZoom;
    const voc = target.closest("[data-prestige-voc]")?.dataset.prestigeVoc;
    if (voc) { if (voc === "cancel") { prestigeVocPick = null; renderPrestige() } else prestigeChooseVocation(voc); return true }
    if (act === "toggle") { setPrestigeOpen(!prestigeOpen); return true }
    if (act === "close") { setPrestigeOpen(false); return true }
    if (act === "respec") { prestigeRespec(); return true }
    if (act === "mode") { prestigeRespecMode = !prestigeRespecMode; renderPrestige(); return true }
    if (act === "apply") { prestigeApply(); return true }
    if (act === "discard") { if (confirmTwice("prestige-discard")) prestigeDiscard(); return true }
    if (act === "reroll") { prestigeReroll(); return true }
    if (act === "unmax") { prestigeMax = false; renderPrestige(); return true }
    if (zoom === "in" || zoom === "out") { prestigeZoom(zoom === "in" ? 1 : -1); return true }
    if (zoom === "reset") { prestigeView = { ...(prestigeView || {}), x: 0, y: PV_HOME_Y, step: 0 }; drawPrestigeBoard(); return true }
    if (zoom === "max") { prestigeMax = !prestigeMax; renderPrestige(); return true }
    return false
}

// ----- Pixi renderer (js/web-pixi.js stage): the same board, drawn on the GPU. The SVG drawing above stays as the
// fallback without WebGL. Sizes are the SVG's CSS pixels times uiZoom (the canvas works in screen pixels).
// The board is built once around an anchor with PV_OVERSCAN to spare; panning only moves it.
// Waymarks: Shrines are gold diamonds with a flame, Vocation sockets crowned, ring Notables carry their ring numeral.
const PRESTIGE_NUMERALS = ["", "II", "III", "IV", "V"];
function prestigeMark(board, n) {
    if (n.shrine != null) return { kind: "shrine" };
    if (n.socket) return { kind: "socket" };
    if (n.type === "s") return null;
    const fam = pgFamilyOf(board, n);
    return fam ? { kind: "ring", numeral: PRESTIGE_NUMERALS[fam.ring] } : null
}
const PX_LOOK = {
    edge: 0x3a3a5a, lit: 0xd9e2ff, litGlow: 0x9fb4ff, ksLink: 0x5d4a6e, pendLine: 0xffd98a, pendGlow: 0xc58a2e,
    small: 0x5a5f80, notFill: 0x2a2d48, notRim: 0x8f9ad0, omenFill: 0x3b2410, omenRim: 0xffb347, omenGlow: 0xffaa3c, star: 0xffcf6b,
    held: 0xeef2ff, heldRim: 0xffffff, heldHalo: 0xb8c8ff, omenHeld: 0xffd27a, starHeld: 0x5a3410, can: 0xd9e2ff, hover: 0xffe7b0, hit: 0xffc061,
    refundFill: 0x3a1d1d, refund: 0xe0604a, pend: 0xffc061, ksFill: 0x1e1a24, ksRim: 0x6e5a86, lock: 0x9c8ab5, startFill: 0x2a1f33, startRim: 0xb48ad6,
    label: 0xc9cfe8, labelOmen: 0xffc061, labelKs: 0x9c8ab5, labelStart: 0xb48ad6, ink: 0x08070d, sky: 0xffffff, skyBright: 0xdce4ff,
    font: '"IM Fell English", Georgia, serif'
};
const prestigeScene = { stage: null, world: null, sky: null, fx: null, items: new Map(), key: "", anchor: null, texts: new Map(), textUse: {}, seed: null, z: 0, u: 1 };
const prestigePixiOn = () => typeof pixiSupported === "function" && pixiSupported();
function prestigePixiStage() {
    return prestigeScene.stage ||= pixiStage("prestige", { className: "pv-canvas", onReady: () => drawPrestigeBoard(), onResize: () => drawPrestigeBoard(), onTick: prestigeTick })
}
function prestigeText(text, size, fill) {
    // Each use in a build gets its own Text (the same name can show on many nodes).
    const use = (prestigeScene.textUse[`${text}|${size}|${fill}`] = (prestigeScene.textUse[`${text}|${size}|${fill}`] || 0) + 1),
        key = `${text}|${size}|${fill}|${use}`;
    let label = prestigeScene.texts.get(key);
    if (!label) {
        label = new PIXI.Text({ text, style: { fontFamily: PX_LOOK.font, fontSize: size, fill, stroke: { color: PX_LOOK.ink, width: 5 * size / 15, join: "round" } } });
        label.anchor.set(.5, 0);
        label.toBaseline = PIXI.CanvasTextMetrics.measureFont(PIXI.fontStringFromTextStyle(label.style)).ascent + 2;
        prestigeScene.texts.set(key, label)
    }
    return label
}
// A dashed circle: n dashes, each `on` of its share (like stroke-dasharray on the SVG rings).
function pxDashedCircle(g, x, y, r, n, on, turn = 0) {
    for (let i = 0; i < n; i++) { const a0 = (turn + i / n) * Math.PI * 2, a1 = a0 + on / n * Math.PI * 2; g.moveTo(x + r * Math.cos(a0), y + r * Math.sin(a0)).arc(x, y, r, a0, a1) }
    return g
}
function pxDash(g, a, b, dash, gap) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) return g;
    const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
    for (let d = 0; d < length; d += dash + gap) { const e = Math.min(length, d + dash); g.moveTo(a.x + ux * d, a.y + uy * d).lineTo(a.x + ux * e, a.y + uy * e) }
    return g
}
function buildPrestigePixi(stage, board, v, Z, U, w, h) {
    const app = stage.app, S = prestigeScene;
    if (S.seed !== player.prestige.seed) { S.texts.forEach(t => t.destroy()); S.texts.clear(); S.seed = player.prestige.seed }
    if (!S.world) {
        S.sky = new PIXI.Graphics(); S.world = new PIXI.Container();
        S.edges = new PIXI.Graphics(); S.halos = new PIXI.Graphics(); S.nodes = new PIXI.Graphics(); S.fx = new PIXI.Graphics(); S.labels = new PIXI.Container();
        S.world.addChild(S.edges, S.halos, S.nodes, S.fx, S.labels);
        app.stage.addChild(S.sky, S.world)
    }
    S.labels.removeChildren();
    S.textUse = {};
    [S.sky, S.edges, S.halos, S.nodes].forEach(g => g.clear());
    S.items.clear();
    S.anchor = { x: v.x, y: v.y }; S.z = Z; S.u = U;
    const dr = prestigeDraftLive(), held = new Set(prestigeAllocIds()), eff = prestigeEffective(), on = id => prestigeOn(eff, id), pend = id => dr.add.has(id),
        free = prestigePointsTotal() - eff.size, zc = Z / U, hw = w / 2 / zc + 1.5 + PV_OVERSCAN, hh = h / 2 / zc + 1.5 + PV_OVERSCAN,
        inView = n => n.shown && Math.abs(n.x - v.x) < hw && Math.abs(n.y - v.y) < hh, P = n => ({ x: n.x * Z, y: n.y * Z });
    const fog = new Map(), queue = [0, ...eff];
    queue.forEach(id => fog.set(id, 0));
    while (queue.length) { const c = queue.shift(), d = fog.get(c); if (d >= 6) continue; for (const o of board.nodes[c].adj) if (!fog.has(o)) { fog.set(o, d + 1); queue.push(o) } }
    const alpha = id => { const d = fog.get(id) ?? 99; return d <= 2 ? 1 : d <= 5 ? .5 : .22 };
    const re = labSearchRe(prestigeSearch), hits = [];
    // Edges: plain, lit (with a soft glow under it), pending (dashed gold), and the dashed Keystone links.
    const E = S.edges, visible = board.nodes.filter(inView);
    for (const n of visible) for (const o of n.adj) {
        const m = board.nodes[o];
        if (!m.shown || (inView(m) && o < n.id)) continue;
        const a = P(n), b = P(m), op = Math.min(alpha(n.id), alpha(o));
        if (on(n.id) && on(o)) {
            const p = pend(n.id) || pend(o);
            E.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 8 * U, color: p ? PX_LOOK.pendGlow : PX_LOOK.litGlow, alpha: .18 * op, cap: "round" });
            (p ? pxDash(E, a, b, 5 * U, 4 * U) : E.moveTo(a.x, a.y).lineTo(b.x, b.y)).stroke({ width: 2.5 * U, color: p ? PX_LOOK.pendLine : PX_LOOK.lit, alpha: op })
        } else E.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 1.5 * U, color: PX_LOOK.edge, alpha: op })
    }
    board.keystones.forEach(k => k.links.forEach(id => pxDash(E, P(k), P(board.nodes[id]), 6 * U, 6 * U).stroke({ width: 1.5 * U, color: PX_LOOK.ksLink })));
    // Nodes.
    const N = S.nodes, H = S.halos;
    const sockVoc = prestigeShownVocation(prestigeDraftLive());
    for (const n of visible) {
        if (n.id === 0) continue;
        const c = held.has(n.id) ? player.prestige.alloc[n.id] : { type: n.type, name: null }, type = c.type, can = free > 0 && prestigeCanTake(n.id, eff),
            refund = dr.refund.has(n.id), isPend = pend(n.id), alloc = isPend || (held.has(n.id) && !refund), hit = re && prestigeSearchHit(re, board, n.id),
            r = (type === "s" ? 7 : type === "n" ? 12 : 14) * U, { x, y } = P(n), op = type === "s" ? alpha(n.id) : Math.max(alpha(n.id), .6);
        if (hit && Math.abs(n.x - v.x) < w / 2 / zc && Math.abs(n.y - v.y) < h / 2 / zc) hits.push(n.id);
        const big = n.shrine != null || n.socket;
        S.items.set(n.id, { x, y, r: big ? 17 * U : r, type, pend: isPend, refund, op: big ? Math.max(op, .85) : op });
        if (type === "j") N.circle(x, y, 24 * U).fill({ color: PX_LOOK.omenGlow, alpha: .16 * op });
        if (alloc && !refund) for (let i = 3; i >= 1; i--) H.circle(x, y, r + i * 2.6 * U).fill({ color: PX_LOOK.heldHalo, alpha: .1 * op });
        let fill, rim = null, width = 0;
        if (refund) { fill = PX_LOOK.refundFill; rim = PX_LOOK.refund; width = 2 }
        else if (alloc) { fill = type === "j" ? PX_LOOK.omenHeld : PX_LOOK.held; rim = PX_LOOK.heldRim; width = type === "j" ? 3 : type === "n" ? 2 : 1 }
        else if (type === "j") { fill = PX_LOOK.omenFill; rim = PX_LOOK.omenRim; width = 3 }
        else if (type === "n") { fill = PX_LOOK.notFill; rim = PX_LOOK.notRim; width = 2 }
        else fill = PX_LOOK.small;
        const mark = prestigeMark(board, n), lit = alloc && !refund;
        if (mark?.kind === "shrine") {
            const q = 17 * U, sop = Math.max(op, .85);
            N.poly([x, y - q, x + q, y, x, y + q, x - q, y]).fill({ color: refund ? PX_LOOK.refundFill : lit ? PX_LOOK.omenHeld : PX_LOOK.omenFill, alpha: sop })
                .stroke({ width: 2.5 * U, color: refund ? PX_LOOK.refund : can ? PX_LOOK.can : PX_LOOK.omenRim, alpha: sop });
            const f = [0, -6, 4, -1, 3, 3, 0, 6, -3, 3, -4, -1].map((q2, i) => (i % 2 ? y : x) + q2 * U);
            N.poly(f).fill({ color: lit ? PX_LOOK.starHeld : PX_LOOK.star, alpha: sop })
        } else if (mark?.kind === "socket") {
            N.circle(x, y, 21 * U).stroke({ width: 1.5 * U, color: PX_LOOK.pendGlow, alpha: op });
            N.circle(x, y, 16 * U).fill({ color: refund ? PX_LOOK.refundFill : lit ? PX_LOOK.omenHeld : 0x2a1a08, alpha: op });
            if (can) pxDashedCircle(N, x, y, 16 * U, 12, .5).stroke({ width: 2.5 * U, color: PX_LOOK.can, alpha: op });
            else N.circle(x, y, 16 * U).stroke({ width: 3 * U, color: refund ? PX_LOOK.refund : PX_LOOK.omenRim, alpha: op });
            const gc = lit ? PX_LOOK.starHeld : PX_LOOK.star;
            if (sockVoc) pxVocGlyph(N, x, y, .95 * U, sockVoc, gc, op);
            else N.poly([-7, 4, -7, -4, -3.5, 0, 0, -6, 3.5, 0, 7, -4, 7, 4].map((q2, i) => (i % 2 ? y : x) + q2 * U)).fill({ color: gc, alpha: op })
        } else {
        N.circle(x, y, r).fill({ color: fill, alpha: op });
        if (can) pxDashedCircle(N, x, y, r, Math.max(4, Math.round(2 * Math.PI * r / (6 * U))), .5).stroke({ width: 2 * U, color: PX_LOOK.can, alpha: op });
        else if (rim !== null && width) N.circle(x, y, r).stroke({ width: width * U, color: rim, alpha: op });
        }
        if (mark?.kind === "ring" && type === "n") {
            const t = prestigeText(mark.numeral, 11 * U, lit ? 0x2a2d48 : PX_LOOK.label);
            t.anchor.set(.5, .5); t.position.set(x, y + U); t.alpha = op;
            S.labels.addChild(t)
        }
        if (type === "j" && mark?.kind !== "shrine") {
            const pts = [0, -7, 2, -2, 7, -2, 3, 1.5, 4.5, 7, 0, 4, -4.5, 7, -3, 1.5, -7, -2, -2, -2].map((q, i) => (i % 2 ? y : x) + q * U);
            N.poly(pts).fill({ color: alloc && !refund ? PX_LOOK.starHeld : PX_LOOK.star, alpha: op })
        }
        if (hit) N.circle(x, y, r + 6 * U).stroke({ width: 2 * U, color: PX_LOOK.hit, alpha: op });
        if (type !== "s" && ((fog.get(n.id) ?? 99) <= 5 || mark?.kind === "shrine")) {
            const gold = type === "j" || mark?.kind === "shrine" || mark?.kind === "socket",
                label = prestigeText(c.calling ? "Calling" : c.name || prestigeNodeContent(board, n.id).name, 15 * U, gold ? PX_LOOK.labelOmen : PX_LOOK.label);
            label.anchor.set(.5, 0);
            label.position.set(x, y + (type === "j" ? 32 : mark?.kind === "socket" ? 30 : mark?.kind === "shrine" ? 29 : 26) * U - label.toBaseline);
            S.labels.addChild(label)
        }
    }
    // Keystones (sealed) and Survivor's Mark.
    board.keystones.forEach((k, i) => {
        const { x, y } = P(k), s = 18 * U * Math.SQRT2, uber = prestigeUberOfWing(i), awake = prestigeUber(uber);
        N.poly([x, y - s, x + s, y, x, y + s, x - s, y]).fill(awake ? 0x2a1a08 : PX_LOOK.ksFill).stroke({ width: 3 * U, color: awake ? PX_LOOK.omenRim : PX_LOOK.ksRim });
        if (awake) { const g = new PIXI.Graphics().svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 20 20">${PRESTIGE_UBER_GLYPH[uber]}</svg>`); g.position.set(x, y); g.scale.set(1.5 * U); S.labels.addChild(g) }
        else {
            N.rect(x - 6 * U, y - 2 * U, 12 * U, 9 * U).fill(PX_LOOK.lock);
            N.moveTo(x - 4 * U, y - 2 * U).lineTo(x - 4 * U, y - 6 * U).arc(x, y - 6 * U, 4 * U, Math.PI, 0).lineTo(x + 4 * U, y - 2 * U).stroke({ width: 2 * U, color: PX_LOOK.lock })
        }
        S.items.set(`k${i}`, { x, y, r: 26 * U, type: "k" });
        const label = prestigeText(awake ? PRESTIGE_UBERS[uber].title : PRESTIGE_WINGS[i].keystone, 13 * U, awake ? PX_LOOK.labelOmen : PX_LOOK.labelKs);
        label.position.set(x, y - 30 * U - label.toBaseline);
        S.labels.addChild(label)
    });
    const st = P(board.nodes[0]);
    N.circle(st.x, st.y, 18 * U).fill(PX_LOOK.startFill).stroke({ width: 3 * U, color: PX_LOOK.startRim }).circle(st.x, st.y, 10 * U).fill(PX_LOOK.startRim);
    S.items.set(0, { x: st.x, y: st.y, r: 22 * U, type: "start" });
    const sl = prestigeText("Survivor's Mark", 13 * U, PX_LOOK.labelStart);
    sl.position.set(st.x, st.y + 38 * U - sl.toBaseline);
    S.labels.addChild(sl);
    // The sky: the same seeded stars as the SVG, at half the pan speed.
    const SK = .5, sx = v.x * SK, sy = v.y * SK, cell = 1.5, shw = hw * 1.2, shh = hh * 1.2;
    for (let gx = Math.floor((sx - shw) / cell); gx <= Math.floor((sx + shw) / cell); gx++) for (let gy = Math.floor((sy - shh) / cell); gy <= Math.floor((sy + shh) / cell); gy++) {
        const rnd = pgRng("sky", gx, gy), count = rnd() < .35 ? 2 : 1;
        for (let i = 0; i < count; i++) {
            const px = (gx + rnd()) * cell, py = (gy + rnd()) * cell, size = rnd(), bright = rnd() < .08;
            S.sky.circle(px * Z, py * Z, (bright ? 1.4 + size * .6 : .3 + size * 1) * U).fill(bright ? { color: PX_LOOK.skyBright, alpha: .6 } : { color: PX_LOOK.sky, alpha: .33 })
        }
    }
    el("prestigeSearchCount").textContent = re ? `${hits.length} in view` : "";
    prestigeLastHits = hits
}
function drawPrestigePixi() {
    const stage = prestigePixiStage();
    if (!stage.app || !el("prestigeStage")) return;
    pixiFit(stage);
    if (!stage.w || !stage.h) return;
    const S = prestigeScene, U = typeof uiZoom !== "undefined" && uiZoom || 1, w = stage.w / U, h = stage.h / U,
        board = getPrestigeBoard(), v = prestigeEnsureView(board, w, h), Z = v.zoom * U, dr = prestigeDraftLive(),
        key = [player.prestige.seed, board.nodes.length, prestigeAllocIds().join("."), [...dr.add].join("."), [...dr.refund].join("."), dr.vocation, dr.vocationSwap, prestigeRespecMode, prestigePointsTotal(), Object.keys(player.prestige.ubers || {}).join("."), v.step, prestigeSearch, stage.w, stage.h, U].join("|");
    if (key !== S.key || !S.anchor || Math.abs(v.x - S.anchor.x) > PV_OVERSCAN - 1 || Math.abs(v.y - S.anchor.y) > PV_OVERSCAN - 1) { S.key = key; buildPrestigePixi(stage, board, v, Z, U, w, h) }
    const fade = el("prestigeFade");
    if (fade) { const big = Math.max(w, h); fade.style.background = `radial-gradient(${(big * .62).toFixed(0)}px ${(big * .62 * h / big * 1.2).toFixed(0)}px at 50% 50%, rgba(8, 7, 13, 0) 60%, #08070d 100%)` }
    S.world.position.set(stage.w / 2 - v.x * Z, stage.h / 2 - v.y * Z);
    S.sky.position.set(stage.w / 2 - v.x * Z * .5, stage.h / 2 - v.y * Z * .5)
}
// Each frame: the hover rim, and pending / refund rings that turn (9 s a lap) with pending nodes breathing (3 s).
function prestigeTick() {
    const S = prestigeScene, g = S.fx;
    if (!g) return;
    g.clear();
    const U = S.u, t = performance.now() / 1000, still = typeof pixiStill === "function" && pixiStill(),
        turn = still ? 0 : (t % 9) / 9, pulse = still ? 0 : .5 - .5 * Math.cos(t * Math.PI * 2 / 3);
    const hover = prestigeHover !== null ? S.items.get(prestigeHover) : null;
    if (hover && hover.type !== "start" && hover.type !== "k" && !hover.refund) g.circle(hover.x, hover.y, hover.r).stroke({ width: 2.5 * U, color: PX_LOOK.hover, alpha: hover.op });
    S.items.forEach(item => {
        if (!item.pend && !item.refund) return;
        if (item.pend) g.circle(item.x, item.y, item.r + U).fill({ color: PX_LOOK.ink, alpha: .45 * pulse });
        pxDashedCircle(g, item.x, item.y, item.r + 6 * U, 4, .64, turn).stroke({ width: 2 * U, color: item.refund ? PX_LOOK.refund : PX_LOOK.pend, cap: "round" })
    })
}
// The node under a pointer (client pixels): its id, "k0".."k2", or null.
function prestigePixiHit(event) {
    const S = prestigeScene, stage = S.stage;
    if (!stage?.app || !S.world) return null;
    const box = stage.canvas.getBoundingClientRect(), x = event.clientX - box.left - S.world.x, y = event.clientY - box.top - S.world.y;
    let best = null, bestD = Infinity;
    S.items.forEach((item, id) => {
        const d = Math.hypot(item.x - x, item.y - y), reach = item.type === "k" || item.type === "start" ? item.r : Math.max(item.r, 12 * S.u) + 4 * S.u;
        if (d <= reach && d < bestD) { best = id; bestD = d }
    });
    return best
}
