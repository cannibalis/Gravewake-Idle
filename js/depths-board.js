// ----- Labyrinth Depths: the Temple board (pure rules, no DOM, no player) -----
// A 9x9 grid. The Entry is the bottom-centre cell, the sealed Pinnacle door the top-centre cell. Three boss
// chambers sit outside the left, right or top edge, each touching one seeded edge cell; a boss is reached when a
// room stands on that cell. Rubble cells are solid rock. Bone Altars hold only a Soulgraft Chamber.
// A hidden validator (a Steiner tree over the grid) deals each board in a band: Open (all three bosses reachable,
// at most 1 room to spare), Standard (the cheapest pair plus 3-5 spare rooms) or Tight (the cheapest pair, bare).
const DB_N = 9, DB_ENTRY = (DB_N - 1) * DB_N + 4, DB_DOOR = 4, DB_GEN = 1,
    DB_BANDS = [["open", .12], ["standard", .76], ["tight", .12]],
    DB_HAND = [13, 21], // rooms in a hand, counted in cells (a Long Corridor is two)
    DB_DREAD_CAP = 2.5,
    DB_FADE = .9, DB_FADE_FREE = 3, // the 4th and later copy of a room gives 90% of the one before
    DB_POWER_REACH = 3; // Frasik's Study powers rooms this many steps away
const dbAt = (r, c) => r * DB_N + c, dbRow = v => Math.floor(v / DB_N), dbCol = v => v % DB_N;
const dbNbr = v => { const r = dbRow(v), c = dbCol(v), o = []; if (r > 0) o.push(v - DB_N); if (r < DB_N - 1) o.push(v + DB_N); if (c > 0) o.push(v - 1); if (c < DB_N - 1) o.push(v + 1); return o };
const dbDist = (a, b) => Math.abs(dbRow(a) - dbRow(b)) + Math.abs(dbCol(a) - dbCol(b));
// Edge cells a boss chamber may touch: the left and right columns (rows 0-5) and the top row's far ends, clear of the door.
const DB_EDGE = (() => { const e = []; for (let r = 0; r <= 5; r++) e.push(dbAt(r, 0), dbAt(r, DB_N - 1)); e.push(dbAt(0, 1), dbAt(0, DB_N - 2)); return e })();
const dbSide = v => dbRow(v) === 0 && dbCol(v) > 0 && dbCol(v) < DB_N - 1 ? "top" : dbCol(v) === 0 ? "left" : "right";

// Rooms. conn: rooms it links to ("*" = every room but Frasik's Study). dread: per tier. packs: per room.
// The Entry links like a Corridor. A Reliquary is a Treasure Room touching the Sealed Vault.
const DEPTHS_ROOMS = {
    corridor: { name: "Corridor", rarity: "Normal", weight: 34, packs: [9, 13], conn: "*", glyph: "corridor" },
    longCorridor: { name: "Long Corridor", rarity: "Normal", weight: 12, packs: [16, 22], conn: "*", cells: 2, glyph: "longCorridor" },
    barracks: { name: "Barracks", rarity: "Magic", weight: 9, packs: [18, 24], conn: ["corridor", "gaol", "forge", "tannery"], dread: [.15, .25, .35], glyph: "barracks" },
    gaol: { name: "Drinnar's Gaol", rarity: "Magic", weight: 7, packs: [10, 14], conn: ["corridor", "barracks"], dread: [.1, .15, .2], rares: [1, 2, 3], glyph: "gaol" },
    forge: { name: "Taravan's Forge", rarity: "Rare", weight: 5, packs: [12, 16], conn: ["corridor", "barracks", "tannery"], dread: [.2, .3, .4], holy: [0, 1, 2], powerable: true, glyph: "forge" },
    tannery: { name: "Klantak's Tannery", rarity: "Magic", weight: 6, packs: [10, 14], conn: ["corridor", "forge", "barracks"], dread: [.1], itemRarity: .1, glyph: "tannery" },
    still: { name: "Yartern's Still", rarity: "Magic", weight: 6, packs: [12, 16], conn: ["corridor", "study", "workshop"], dread: [.15, .2, .25], currency: [.5, .75, 1], powerable: true, glyph: "still" },
    study: { name: "Frasik's Study", rarity: "Rare", weight: 4, packs: [8, 12], conn: ["still", "workshop"], dread: [.1], glyph: "study" },
    workshop: { name: "Ossik's Workshop", rarity: "Rare", weight: 3, perBoard: 1, packs: [10, 14], conn: ["corridor", "still", "study"], glyph: "workshop" },
    treasure: { name: "Treasure Room", rarity: "Rare", weight: 5, packs: [5, 8], conn: ["corridor", "vault"], dread: [.1], glyph: "treasure" },
    reliquary: { name: "Reliquary", rarity: "Unique", packs: [6, 10], conn: ["corridor", "vault"], dread: [.25, .25], powerable: true, derived: true, glyph: "reliquary" },
    vault: { name: "Sealed Vault", rarity: "Rare", weight: 3, perBoard: 1, packs: [14, 18], conn: ["corridor", "treasure", "reliquary"], dread: [.5], runRarity: .25, glyph: "vault" },
    soulgraft: { name: "Soulgraft Chamber", rarity: "Unique", weight: 3, altar: true, packs: [6, 10], conn: "*", dread: [.25, .25], powerable: true, glyph: "soulgraft" }
};
// What each room does, in the game's voice (tooltips); tier lines read the room's own tier.
const DEPTHS_ROOM_TEXT = {
    corridor: () => ["Links to every room but Frasik's Study."],
    longCorridor: () => ["Fills two cells in a straight line.", "Links to every room but Frasik's Study."],
    barracks: t => [`50% more packs. Adds ${dbFmt(DEPTHS_ROOMS.barracks.dread[t - 1])} Dread.`, "Tier II beside Drinnar's Gaol. Tier III beside a Gaol and Taravan's Forge."],
    gaol: t => [`${DEPTHS_ROOMS.gaol.rares[t - 1]} Rare monster${t > 1 ? "s" : ""}, each dropping a Rare item.`, "Tier II beside two Barracks. Tier III beside three."],
    forge: t => [t === 1 ? "A Rare item waits at its end." : `A Rare item with ${DEPTHS_ROOMS.forge.holy[t - 1]} Holy mod${t > 2 ? "s" : ""} waits at its end.`, "Rises a tier per Klantak's Tannery beside it, and when powered."],
    tannery: () => ["10% more Item Rarity for the whole descent.", "Raises a Taravan's Forge beside it."],
    still: t => [`Its monsters drop ${Math.round(DEPTHS_ROOMS.still.currency[t - 1] * 100)}% of a Tier 10 map's Currency.`, "Rises a tier beside Ossik's Workshop, and when powered."],
    study: () => [`Powers every Forge, Still, Reliquary and Soulgraft Chamber within ${DB_POWER_REACH} cells.`, "Links only to Yartern's Still and Ossik's Workshop."],
    workshop: t => ["Attunes the nearest reached boss to your next board.", t > 1 ? "Carries one unplaced room into your next hand." : "Beside Frasik's Study: also carries one unplaced room into your next hand."],
    treasure: () => ["Choose 1 of 3 rewards from the nearest reached boss.", "Beside the Sealed Vault it becomes a Reliquary."],
    reliquary: t => [t > 1 ? "Choose 1 of 3 Uniques." : "A Unique waits at its end.", "Any class, chase Uniques included. Never a Legendary."],
    vault: () => ["25% more Item Rarity for the whole descent.", "Turns a Treasure Room beside it into a Reliquary."],
    soulgraft: t => ["An Uber Labyrinth boss waits within. It drops its Soul, a Unique and Holy Rares.", t > 1 ? "Powered: one more Holy Rare." : "Only on a Bone Altar."]
};
const dbIsCorr = key => key === "corridor" || key === "longCorridor" || key === "entry";
const dbFmt = n => Number(n.toFixed(2)).toString();

// ----- Seeded random (the Prestige board's hash and stream, pgHash / pgRng) -----
const dbRng = (...parts) => pgRng(...parts);

// Node-weighted Steiner tree (Dreyfus-Wagner): rooms needed to join the Entry to every terminal (the Entry is free).
function dbSteiner(open, terms) {
    const T = [DB_ENTRY, ...terms], k = T.length, INF = 1e9, NN = DB_N * DB_N, cost = v => v === DB_ENTRY ? 0 : 1,
        full = (1 << k) - 1, dp = Array.from({ length: full + 1 }, () => new Array(NN).fill(INF));
    const relax = S => {
        const d = dp[S]; let changed = true;
        while (changed) { changed = false; for (let v = 0; v < NN; v++) { if (!open[v] || d[v] >= INF) continue; for (const u of dbNbr(v)) { if (!open[u]) continue; const nd = d[v] + cost(u); if (nd < d[u]) { d[u] = nd; changed = true } } } }
    };
    T.forEach((t, i) => { dp[1 << i][t] = cost(t); relax(1 << i) });
    for (let S = 1; S <= full; S++) {
        if ((S & (S - 1)) === 0) continue;
        for (let A = (S - 1) & S; A > 0; A = (A - 1) & S) { if (A < (S ^ A)) continue; const B = S ^ A; for (let v = 0; v < NN; v++) { if (!open[v]) continue; const x = dp[A][v] + dp[B][v] - cost(v); if (x < dp[S][v]) dp[S][v] = x } }
        relax(S)
    }
    return dp[full][DB_ENTRY]
}

// One board from a seed: rock, chambers, altars and the hand size. altars: extra Bone Altars (Lodestar);
// door: the Pinnacle door is open, so the board is dealt to reach it.
function dbMakeBoard(seed, { altars = 0, door = false } = {}) {
    const bandRoll = dbRng(seed, "band")();
    let acc = 0, band = "tight";
    for (const [b, w] of DB_BANDS) { acc += w; if (bandRoll < acc) { band = b; break } }
    for (let tries = 0; tries < 600; tries++) {
        const r = dbRng(seed, "board", tries), open = new Array(DB_N * DB_N).fill(true);
        const shuffled = DB_EDGE.slice().sort(() => r() - .5), chambers = [];
        for (const e of shuffled) { if (chambers.every(b => dbDist(b, e) >= 4)) chambers.push(e); if (chambers.length === 3) break }
        if (chambers.length < 3) continue;
        const rubble = 12 + Math.floor(r() * 7);
        let placed = 0, guard = 0;
        while (placed < rubble && guard++ < 500) { const v = Math.floor(r() * DB_N * DB_N); if (!open[v] || v === DB_ENTRY || v === DB_DOOR || chambers.includes(v) || dbDist(v, DB_ENTRY) < 2 || dbDist(v, DB_DOOR) < 1) continue; open[v] = false; placed++ }
        // Bone Altars: off the edges and away from the Entry; they hold only a Soulgraft Chamber, so routes go round them.
        const altarCount = Math.min(3, (r() < .3 ? 0 : r() < .6 ? 1 : 2) + altars), altarCells = [];
        guard = 0;
        while (altarCells.length < altarCount && guard++ < 300) { const v = Math.floor(r() * DB_N * DB_N), rr = dbRow(v), cc = dbCol(v); if (!open[v] || rr === 0 || rr === DB_N - 1 || cc === 0 || cc === DB_N - 1 || dbDist(v, DB_ENTRY) < 3 || altarCells.some(a => dbDist(a, v) < 3)) continue; altarCells.push(v) }
        const route = open.slice(); altarCells.forEach(v => route[v] = false); route[DB_DOOR] = false;
        const pairs = [[0, 1], [0, 2], [1, 2]].map(([a, b]) => dbSteiner(route, [chambers[a], chambers[b]])), pair = Math.min(...pairs), all3 = dbSteiner(route, chambers);
        if (pair >= 1e9 || all3 >= 1e9) continue;
        let hand;
        if (band === "open") hand = all3 + Math.floor(r() * 2);
        else if (band === "standard") { hand = pair + 3 + Math.floor(r() * 3); if (hand >= all3) continue }
        else { hand = pair; if (hand >= all3) continue }
        if (hand < DB_HAND[0] || hand > DB_HAND[1]) continue;
        let doorCost = 0;
        if (door) {
            const withDoor = route.slice(); withDoor[DB_DOOR] = true;
            doorCost = Math.min(...chambers.map(b => dbSteiner(withDoor, [DB_DOOR, b]))) - 1;
            if (doorCost >= 1e9) continue;
            hand = Math.max(hand, doorCost + 2)
        }
        return { seed, gen: DB_GEN, band, open: open.map(Number).join(""), chambers, altars: altarCells, hand, cost: band === "open" ? all3 : pair, doorCost }
    }
    return null
}
const dbOpen = board => Array.from(board.open, ch => ch === "1");

// A hand of rooms worth `cells` cells, from a seeded stream. Every room in it can carry a route, and at least half
// the route (plus one) is Corridor, so every dealt hand can reach what its band promises. Frasik's Study and the
// Soulgraft Chamber carry no route, so they come on top of the hand: a Study on 30% of hands, a Soulgraft Chamber
// for each Bone Altar on half of them. One Workshop and one Sealed Vault at most.
const DB_EXTRA = { study: .3, soulgraft: .5 };
function dbDealHand(r, cells, cost, altars) {
    const keys = Object.keys(DEPTHS_ROOMS).filter(key => DEPTHS_ROOMS[key].weight && !DB_EXTRA[key]), hand = [];
    let left = cells, corrCells = 0;
    const needCorr = Math.ceil(cost / 2) + 1;
    while (left > 0) {
        const can = keys.filter(key => {
            const def = DEPTHS_ROOMS[key];
            if ((def.cells || 1) > left) return false;
            if (def.perBoard && hand.filter(h => h === key).length >= def.perBoard) return false;
            if (left - (def.cells || 1) < needCorr - corrCells && !dbIsCorr(key)) return false;
            return true
        });
        const total = can.reduce((s, key) => s + DEPTHS_ROOMS[key].weight, 0);
        let pick = r() * total, key = can[can.length - 1];
        for (const k of can) { if ((pick -= DEPTHS_ROOMS[k].weight) < 0) { key = k; break } }
        hand.push(key);
        left -= DEPTHS_ROOMS[key].cells || 1;
        if (dbIsCorr(key)) corrCells += DEPTHS_ROOMS[key].cells || 1
    }
    if (r() < DB_EXTRA.study) hand.push("study");
    for (let i = 0; i < altars; i++) if (r() < DB_EXTRA.soulgraft) hand.push("soulgraft");
    // Rooms of a kind sit together in the hand, Corridors first.
    const order = Object.keys(DEPTHS_ROOMS);
    return hand.sort((a, b) => order.indexOf(a) - order.indexOf(b))
}

// ----- Reading a laid board -----
// rooms: { cell: { key, part } } (a Long Corridor sits on two cells, part 0 and 1, and `pair` names the other).
function dbConn(key) { return key === "entry" ? "*" : DEPTHS_ROOMS[key]?.conn }
// Two side-by-side rooms are joined when either one links to the other; Frasik's Study joins only a Still or a Workshop.
function dbLinked(a, b) {
    if (a === "study" || b === "study") { const other = a === "study" ? b : a; return other === "still" || other === "workshop" }
    const ok = (x, y) => { const c = dbConn(x); return c === "*" || (Array.isArray(c) && c.includes(y === "longCorridor" || y === "entry" ? "corridor" : y)) };
    return ok(a, b) || ok(b, a)
}
// The room's key as it plays: a Treasure Room touching the Sealed Vault is a Reliquary.
function dbRoomKey(rooms, v) {
    const room = rooms[v];
    if (!room) return null;
    if (room.key === "treasure" && dbNbr(v).some(u => rooms[u]?.key === "vault")) return "reliquary";
    return room.key
}
const dbKeyAt = (rooms, v) => v === DB_ENTRY ? "entry" : dbRoomKey(rooms, v);
// Rooms joined to the Entry, breadth first: { cell: steps }.
function dbReach(rooms) {
    const dist = { [DB_ENTRY]: 0 }, q = [DB_ENTRY];
    while (q.length) {
        const v = q.shift(), kv = dbKeyAt(rooms, v);
        const next = dbNbr(v).filter(u => rooms[u] && dist[u] === undefined && (rooms[v]?.pair === u || dbLinked(kv, dbKeyAt(rooms, u))));
        if (rooms[v]?.pair !== undefined && dist[rooms[v].pair] === undefined) next.push(rooms[v].pair);
        next.forEach(u => { if (dist[u] === undefined) { dist[u] = dist[v] + (rooms[v]?.pair === u ? 0 : 1); q.push(u) } })
    }
    return dist
}
const dbAllJoined = rooms => { const d = dbReach(rooms); return Object.keys(rooms).every(v => d[v] !== undefined) };

// Cells where `key` may go now (for a Long Corridor: [cell, second cell] pairs).
function dbLegal(board, rooms, key, used = {}) {
    const def = DEPTHS_ROOMS[key], open = dbOpen(board), out = [];
    if (def.perBoard && Object.values(rooms).filter(r => r.key === key && !r.part).length >= def.perBoard) return out;
    const free = v => open[v] && !rooms[v] && v !== DB_ENTRY && v !== DB_DOOR && (def.altar ? board.altars.includes(v) : !board.altars.includes(v));
    const joins = (v, as) => dbNbr(v).some(u => (rooms[u] || u === DB_ENTRY) && dbLinked(as, dbKeyAt(rooms, u)));
    for (let v = 0; v < DB_N * DB_N; v++) {
        if (!free(v)) continue;
        if (def.cells === 2) {
            for (const w of dbNbr(v)) if (free(w) && w > v && (joins(v, "corridor") || joins(w, "corridor"))) out.push([v, w]);
        } else if (joins(v, key)) out.push(v)
    }
    return out
}

// Tiers and power for every room. Returns { cell: { key, tier, powered } } for the first cell of each room.
function dbTiers(rooms) {
    const out = {}, cells = Object.keys(rooms).map(Number).filter(v => !rooms[v].part);
    const studies = cells.filter(v => rooms[v].key === "study");
    for (const v of cells) {
        const key = dbRoomKey(rooms, v), def = DEPTHS_ROOMS[key], beside = dbNbr(v).map(u => dbRoomKey(rooms, u)).filter(Boolean);
        const count = k => beside.filter(b => b === k).length, powered = Boolean(def.powerable) && studies.some(s => dbDist(s, v) <= DB_POWER_REACH);
        let tier = 1;
        if (key === "barracks") tier = count("gaol") ? (count("forge") ? 3 : 2) : 1;
        else if (key === "gaol") tier = count("barracks") >= 3 ? 3 : count("barracks") >= 2 ? 2 : 1;
        else if (key === "forge") tier = Math.min(3, 1 + Math.min(2, count("tannery")) + (powered ? 1 : 0));
        else if (key === "still") tier = Math.min(3, 1 + (count("workshop") ? 1 : 0) + (powered ? 1 : 0));
        else if (key === "workshop") tier = count("study") ? 2 : 1;
        else if (key === "reliquary" || key === "soulgraft") tier = powered ? 2 : 1;
        out[v] = { key, tier, powered }
    }
    return out
}

// The laid board as it will run: rooms nearest-first from the Entry, each with its tier and fade, the run's Dread,
// which chambers are reached and whether the Pinnacle door is.
function dbSummary(board, rooms) {
    const dist = dbReach(rooms), tiers = dbTiers(rooms);
    const order = Object.keys(tiers).map(Number).filter(v => dist[v] !== undefined).sort((a, b) => dist[a] - dist[b] || a - b);
    const seen = {};
    let dread = 0, rarity = 0;
    const list = order.map(v => {
        const t = tiers[v], def = DEPTHS_ROOMS[t.key], n = seen[t.key] = (seen[t.key] || 0) + 1, fade = n > DB_FADE_FREE ? DB_FADE ** (n - DB_FADE_FREE) : 1;
        dread += (def.dread ? def.dread[Math.min(def.dread.length, t.tier) - 1] : 0) * fade;
        rarity += ((def.itemRarity || 0) + (def.runRarity || 0)) * fade;
        return { cell: v, key: t.key, tier: t.tier, powered: t.powered, fade, steps: dist[v] }
    });
    const cellsOf = v => rooms[v]?.pair !== undefined ? [v, rooms[v].pair] : [v];
    const reached = board.chambers.map(c => rooms[c] && dist[c] !== undefined);
    const doorRoom = board.doorOpen ? list.find(entry => cellsOf(entry.cell).some(v => dbNbr(v).includes(DB_DOOR) && dbLinked(entry.key, "corridor"))) : null;
    return { list, dread: Math.min(DB_DREAD_CAP, dread), dreadRaw: dread, rarity, reached, door: Boolean(doorRoom), doorCell: doorRoom?.cell ?? null, cellsOf, dist }
}
