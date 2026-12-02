// ----- Labyrinth Depths -----
// The endgame after the Tier 10 boss. Completed maps fill Depths Charge; one entry deals a Temple board
// (js/depths-board.js): a 9x9 grid with three boss chambers on its rim and a hand of rooms that can't reach them all.
// Laid rooms run nearest-first from the Entry like a map; a boss is fought once the room on its edge cell is cleared.
// Rooms drop no items and little currency; reward rooms and bosses pay, more the greater the run's Dread.
// player.depths: { charge, board, sleeps: { boss: runs left }, lastKilled, attuned, killed: { boss: kills }, treasures: [[option]],
//   souls: { labIndex: count }, fragments: { boss: count }, keys: { boss: Uber Keys }, ubers: { boss: kills }, pinnacle: points, carry: room | null }
// player.mapRun.depths (while a run is open): { stages: [{ room, cell, monsters, tier, fade } | { boss, kind, ... }],
//   stage, stageKills, rareMods, dread, rarity, board, carry, loot } and, mid-fight only, held (a boss waiting out its Shades) and shadesLeft.
const DEPTHS_ENTRY_COST = 125, // Charge per entry: 25 Tier 10 maps
    DEPTHS_MAX_CHARGE = 250, // two stored entries; more is lost
    DEPTHS_BOSS_KEY_CHARGE = 5, // a Labyrinth boss kill
    DEPTHS_UNIQUE_MAP_CHARGE = 2, // on top of a unique map's tier
    DEPTHS_REROLL_GOLD = 250000, // one redraw of the hand per board
    DEPTHS_PATH_CURRENCY = .25, // room monsters drop this share of a Tier 10 map's currency (Yartern's Still: more)
    DEPTHS_RANK_MULTIPLIER = .01, // boss reward multiplier per Infinite Tier rank
    DEPTHS_BOSS_BUFF = .4, // boss Life and damage per 1.0 Dread
    DEPTHS_SOUL_MORE = .25, // a Soulgrafted boss's Life and damage, kept inside the Dread cap
    DEPTHS_LAST_KILLED_WEIGHT = .5, // the boss killed last has half its weight in the next board
    DEPTHS_HUNT_MODS = 5, // Laak takes at most this many Rare monster mods
    DEPTHS_LAAK_LOGIC = .2, // Laak's chance per reward roll of Laak's Logic
    DEPTHS_SLAM_MORE = 2.5, // a slam's damage over a normal hit
    DEPTHS_ES_SLAM_SECONDS = 4, // an "es" slam stops Energy Shield recharge this long
    DEPTHS_DRAIN = .1, // Drain: a boss heals this share of the damage it deals
    DEPTHS_REFLECT = .15, // Reflect Shell: share of your hit turned back on you...
    DEPTHS_REFLECT_MAX = .05, // ...at most this share of your maximum Life per hit, never lethal
    DEPTHS_ENRAGE_SECONDS = 90, // Enrage starts here (Laak: enrageAt)...
    DEPTHS_ENRAGE_STEP = .1, // ...then 10% more damage every 10 seconds
    DEPTHS_THEFT_MORE = .05, // Laak: more damage per charge he has stolen...
    DEPTHS_THEFT_MAX = 10, // ...up to this many
    DEPTHS_PINNACLE_POINTS = 8, // the Sealed Door opens at this many points: 1 per completed run, 1 per boss slain
    DEPTHS_UBER_FRAGMENTS = 3, // Fragments of one boss form its Uber Key
    DEPTHS_UBER_MORE = 1.3, // Uber Arkea, Qualikan and Laak over their usual Life and damage
    DEPTHS_BOON_CHANCE = .2, // Eriadre drops Boon of the Depths on this share of kills
    DEPTHS_UBER_LEGENDARY = 1 / 700, // an Uber Labyrinth boss's Unique is a Legendary this often
    DEPTHS_ITEM_UNIQUE = .05; // a Depths Rare drop (Gaol, Forge) is a Unique instead this often, more with Item Rarity

// Bosses. life / damage: over a Tier 10 Labyrinth boss. weight: odds in a board (1 if left out); sleep: boards
// skipped after a kill. slam: what its slam ignores (armour, evasion, es = Energy Shield recharge) or "elemental" (50% more, as an element).
// slots: its reward table's slot focus; unique: the Depths Unique it drops; fragment: its kills drop a Fragment.
const depthsBosses = {
    arkea: { name: "Arkea, the Architect", type: "fire", pinnacle: true, fragment: true, weight: .15, sleep: 3, life: 3, damage: 1.4, elements: ["fire", "cold", "lightning"], mechanics: ["enrage", "reflect", "slam"], slam: "armour", unique: "labyrinthsLodestar", slots: ["heirloom", "amulet"] },
    qualikan: { name: "Qualikan, the Shade", type: "chaos", pinnacle: true, fragment: true, weight: .25, sleep: 3, life: 3, damage: 1.4, mechanics: ["shades", "drain", "theft"], unique: "atanhoaCoin", slots: ["ring", "belt"] },
    drinnar: { name: "Drinnar, the Warden", type: "physical", mechanics: ["slam", "cursed", "reflect"], slam: "evasion", unique: "drownedWardensShield", slots: ["weapon", "offhand"] },
    taravan: { name: "Taravan, the Blacksmith", type: "fire", mechanics: ["slam", "cursed", "enrage"], slam: "armour", unique: "anvilShard", slots: ["armor", "weapon"] },
    yartern: { name: "Yartern, the Chemist", type: "chaos", mechanics: ["drain", "slam", "theft"], slam: "elemental", unique: "chaosHarness", slots: ["belt", "boots"] },
    frasik: { name: "Frasik, the Researcher", type: "lightning", mechanics: ["drain", "cursed", "theft"], unique: "reverberationRod", slots: ["weapon", "ring"] },
    klantak: { name: "Klantak, the Skinner", type: "fire", mechanics: ["reflect", "enrage", "slam"], slam: "es", unique: "hordethinner", slots: ["weapon", "offhand", "gloves"] },
    ossik: { name: "Ossik, the Shrinemaker", type: "lightning", mechanics: ["warded", "drain", "theft"], unique: "fatebreaker", slots: ["helmet", "armor"] },
    // Laak appears only once Arkea and Qualikan have both fallen, and no Workshop can call him.
    laak: { name: "Laak, the Sleepless", type: "physical", pinnacle: true, secret: true, fragment: true, weight: .1, sleep: 5, life: 4, damage: 1.25, elements: ["physical", "chaos"], mechanics: ["hunter", "undying", "enrage", "theft", "twice"], enrageAt: 60, slots: ["belt", "boots"] },
    // The Uber Pinnacle behind the Sealed Door. Never in a chamber; Souls can't be set on her.
    // Her Shades come with a ward: it holds until they are slain (see depthsPhaseGate).
    eriadre: { name: "Eriadre, Master of the Depths", type: "cold", uberPinnacle: true, never: true, life: 6.4, damage: 1.4, elements: ["cold", "chaos"], mechanics: ["enrage", "shades", "drain", "theft"], unique: "boonOfTheDepths", slots: ["amulet", "belt"] }
};
// The Uber Labyrinth bosses in Soulgraft Chambers: the ten Labyrinth bosses (labyrinthBosses) with Depths
// mechanics, a little weaker than a Depths boss. A Soul of one lends its element and first mechanic.
const DEPTHS_LAB_UBER = { life: 1.4, damage: 1.08 },
    DEPTHS_LAB_MECHANICS = [["drain", "slam"], ["slam", "enrage"], ["cursed", "drain"], ["warded", "theft"], ["enrage", "reflect"],
        ["cursed", "slam"], ["reflect", "slam"], ["slam", "theft"], ["drain", "theft"], ["warded", "enrage"]],
    DEPTHS_LAB_SLAMS = ["evasion", "armour", null, null, null, "es", "elemental", "es", null, null];
const DEPTHS_MECHANIC_NAMES = { enrage: "Enrage", reflect: "Reflect Shell", slam: "Telegraphed Slam", shades: "Shades at 66% and 33%", drain: "Drain", theft: "Charge Theft", cursed: "Cursed Ground", warded: "Warded at 66% and 33%", hunter: "The Hunter's Logic", undying: "Undying", twice: "Attacks twice" };
const DEPTHS_SLAM_NAMES = { armour: "ignores Armour", evasion: "can't be evaded", es: "stops Energy Shield recharge", elemental: "deals 50% more, as an element" };
// Shades: at each threshold, this many at this share of the boss's Life and damage.
const DEPTHS_SHADE_PHASES = [{ at: .66, count: 2, share: .25 }, { at: .33, count: 3, share: .2 }];
const DEPTHS_WARD_PHASES = [.66, .33];
const LAAK_UNIQUES = ["laaksEndlessMarch", "laaksSleeplessEye", "laaksHuntingLeathers", "laaksFists"];
const DEPTHS_UBERS = ["arkea", "qualikan", "laak"];

// ----- State -----
const depthsUnlocked = () => infiniteUnlocked();
const depthsEntries = () => Math.floor(player.depths.charge / DEPTHS_ENTRY_COST);
// Prestige (Plunder) can store extra entries and make redraws free.
const depthsMaxCharge = () => DEPTHS_MAX_CHARGE + DEPTHS_ENTRY_COST * prestigeJuice("depthsEntries"),
    depthsMaxEntries = () => Math.floor(depthsMaxCharge() / DEPTHS_ENTRY_COST),
    depthsRerollGold = () => prestigeJuice("freeRedraw") ? 0 : DEPTHS_REROLL_GOLD;
const depthsRank = () => infiniteRunRank();
const depthsPinnacleOpen = () => player.depths.pinnacle >= DEPTHS_PINNACLE_POINTS;

function defaultDepths() { return { charge: 0, board: null, sleeps: {}, lastKilled: null, attuned: null, killed: {}, treasures: [], souls: {}, fragments: {}, keys: {}, ubers: {}, pinnacle: 0, carry: null } }

function normalizeDepths(saved) {
    const depths = defaultDepths();
    if (!saved || typeof saved !== "object") return depths;
    const counts = (raw, valid) => Object.fromEntries(Object.entries(raw && typeof raw === "object" ? raw : {}).filter(([key]) => valid(key)).map(([key, value]) => [key, Math.max(0, Math.floor(toNumber(value, 0)))]).filter(([, value]) => value > 0)),
        isBoss = key => Boolean(depthsBosses[key]),
        maxCharge = DEPTHS_MAX_CHARGE + DEPTHS_ENTRY_COST * PRESTIGE_CAPS.depthsEntries;
    depths.charge = clamp(toNumber(saved.charge, 0), 0, maxCharge);
    depths.sleeps = counts(saved.sleeps, isBoss);
    depths.killed = counts(saved.killed, isBoss);
    depths.lastKilled = depthsBosses[saved.lastKilled] ? saved.lastKilled : null;
    depths.attuned = depthsBosses[saved.attuned] ? saved.attuned : null;
    depths.souls = counts(saved.souls, key => labyrinthBosses[key] !== undefined);
    depths.fragments = counts(saved.fragments, key => DEPTHS_UBERS.includes(key));
    depths.keys = counts(saved.keys, key => DEPTHS_UBERS.includes(key));
    // Fragments held from before Uber Keys: every three form a Key.
    DEPTHS_UBERS.forEach(key => { const n = depths.fragments[key] || 0; if (n >= DEPTHS_UBER_FRAGMENTS) { depths.keys[key] = (depths.keys[key] || 0) + Math.floor(n / DEPTHS_UBER_FRAGMENTS); depths.fragments[key] = n % DEPTHS_UBER_FRAGMENTS; if (!depths.fragments[key]) delete depths.fragments[key] } });
    depths.ubers = counts(saved.ubers, key => DEPTHS_UBERS.includes(key));
    depths.pinnacle = clamp(Math.floor(toNumber(saved.pinnacle, 0)), 0, DEPTHS_PINNACLE_POINTS);
    depths.carry = DEPTHS_ROOMS[saved.carry] && !DEPTHS_ROOMS[saved.carry].derived ? saved.carry : null;
    // A board from before the Temple (lanes) is handed back as the entry it cost.
    if (saved.board?.lanes) depths.charge = Math.min(maxCharge, depths.charge + DEPTHS_ENTRY_COST);
    else depths.board = normalizeDepthsBoard(saved.board);
    depths.treasures = (Array.isArray(saved.treasures) ? saved.treasures : []).map(options => (Array.isArray(options) ? options : []).filter(validDepthsReward)).filter(options => options.length);
    return depths
}

// The board's layout (rock, chambers, altars, hand size) rebuilt from its seed.
const depthsLayout = board => dbMakeBoard(board.seed, { altars: board.extraAltars || 0, door: Boolean(board.doorOpen) });

// A saved board: its layout is rebuilt from the seed, its rooms and Souls checked against it.
function normalizeDepthsBoard(saved) {
    if (!saved || saved.gen !== DB_GEN || typeof saved.seed !== "string") return null;
    const extraAltars = Math.max(0, Math.floor(toNumber(saved.extraAltars, 0))),
        layout = depthsLayout({ seed: saved.seed, extraAltars, doorOpen: saved.doorOpen });
    if (!layout) return null;
    const board = { ...layout, extraAltars, doorOpen: Boolean(saved.doorOpen), rerolled: Boolean(saved.rerolled), rooms: {}, grafts: {} };
    board.bosses = (Array.isArray(saved.bosses) ? saved.bosses : []).filter(key => depthsBosses[key] && !depthsBosses[key].never).slice(0, 3);
    if (board.bosses.length < 3) return null;
    board.hand = (Array.isArray(saved.hand) ? saved.hand : []).filter(key => DEPTHS_ROOMS[key] && !DEPTHS_ROOMS[key].derived);
    const open = dbOpen(board);
    Object.entries(saved.rooms && typeof saved.rooms === "object" ? saved.rooms : {}).forEach(([cell, room]) => {
        const v = Number(cell);
        if (!open[v] || v === DB_ENTRY || v === DB_DOOR || !DEPTHS_ROOMS[room?.key] || DEPTHS_ROOMS[room.key].derived) return;
        board.rooms[v] = { key: room.key, ...(Number.isInteger(room.pair) ? { pair: room.pair } : {}), ...(room.part ? { part: 1 } : {}) }
    });
    Object.entries(saved.grafts && typeof saved.grafts === "object" ? saved.grafts : {}).forEach(([index, graft]) => {
        if (!(Number(index) >= 0 && Number(index) < 3)) return;
        if (graft?.soul !== undefined && labyrinthBosses[graft.soul]) board.grafts[index] = { soul: Number(graft.soul) };
        else if (DEPTHS_UBERS.includes(graft?.uber)) board.grafts[index] = { uber: graft.uber }
    });
    return board
}

function validDepthsReward(reward) {
    if (!reward || typeof reward !== "object") return false;
    if (reward.unique) return Boolean(uniqueDefs[reward.unique]);
    if (reward.currency) return Boolean(currencyNames[reward.currency]) && reward.count > 0;
    return reward.holy >= 0 && GEAR_SLOTS.includes(reward.slot)
}

// A saved run: the stages and progress (a boss fight in progress starts over).
function normalizeDepthsRun(saved) {
    const stages = (Array.isArray(saved?.stages) ? saved.stages : []).filter(stage => stage && (stage.boss ? depthsBosses[stage.boss] || (stage.kind === "uberLab" && labyrinthBosses[stage.lab]) : DEPTHS_ROOMS[stage.room] && stage.monsters > 0));
    if (!stages.length) return null;
    const stage = clamp(Math.floor(toNumber(saved.stage, 0)), 0, stages.length - 1),
        current = stages[stage];
    return {
        stages, stage, stageKills: current.boss ? 0 : clamp(Math.floor(toNumber(saved.stageKills, 0)), 0, current.monsters - 1),
        rareMods: (Array.isArray(saved.rareMods) ? saved.rareMods : []).filter(key => monsterModDefs[key]).slice(0, DEPTHS_HUNT_MODS),
        dread: clamp(toNumber(saved.dread, 0), 0, DB_DREAD_CAP), rarity: Math.max(0, toNumber(saved.rarity, 0)),
        board: saved.board && typeof saved.board === "object" && typeof saved.board.seed === "string" ? saved.board : null, carry: DEPTHS_ROOMS[saved.carry] ? saved.carry : null,
        loot: (Array.isArray(saved.loot) ? saved.loot : []).filter(line => typeof line === "string").slice(-12)
    }
}

// ----- Charge -----
// Every completed map adds Charge once the Tier 10 boss is down: half its tier, more for unique maps and bosses.
function mapDepthsCharge(run) { return run.isBoss ? DEPTHS_BOSS_KEY_CHARGE : run.tier / 2 + (run.uniqueMapKey ? DEPTHS_UNIQUE_MAP_CHARGE : 0) }

function addDepthsCharge(amount) {
    if (!depthsUnlocked() || !(amount > 0)) return;
    const before = depthsEntries();
    player.depths.charge = Math.min(Math.max(depthsMaxCharge(), player.depths.charge), player.depths.charge + amount);
    if (depthsEntries() > before) showToast(`<span class="toast-label">Labyrinth Depths</span><b>An entry is ready</b><small>${depthsEntries()} stored · open it from the Labyrinth</small>`, "tier")
}

// An Uber Fragment (Prestige's Laak's Obsession grants them too).
function depthsGrantFragment(boss, count = 1) {
    if (!DEPTHS_UBERS.includes(boss) || !(count > 0)) return;
    const depths = player.depths, name = escapeHtml(depthsBosses[boss].name.split(",")[0]);
    let held = (depths.fragments[boss] || 0) + count, formed = 0;
    while (held >= DEPTHS_UBER_FRAGMENTS) { held -= DEPTHS_UBER_FRAGMENTS; formed++ }
    if (held) depths.fragments[boss] = held; else delete depths.fragments[boss];
    if (formed) depths.keys[boss] = (depths.keys[boss] || 0) + formed;
    showToast(formed
        ? `<span class="toast-label">Labyrinth Depths</span><b>Uber Key of ${name}</b><small>Set it into a reached chamber to call the Uber</small>`
        : `<span class="toast-label">Labyrinth Depths</span><b>Fragment of ${name}</b><small>${held} of ${DEPTHS_UBER_FRAGMENTS} to form an Uber Key</small>`, "unique")
}

// ----- The board -----
const pickWeighted = (entries, weightOf) => {
    const total = entries.reduce((sum, entry) => sum + weightOf(entry), 0);
    let pick = Math.random() * total;
    return entries.find(entry => (pick -= weightOf(entry)) < 0) || entries[entries.length - 1]
};

function depthsBossWeight(key) {
    const def = depthsBosses[key],
        depths = player.depths;
    if (def.never || (depths.sleeps[key] || 0) > 0) return 0;
    if (def.secret && !(depths.killed.arkea && depths.killed.qualikan)) return 0;
    return (def.weight ?? 1) * (depths.lastKilled === key ? DEPTHS_LAST_KILLED_WEIGHT : 1)
}

// Three different bosses; an attuned boss (Ossik's Workshop) comes first if it's awake.
function drawDepthsBosses() {
    const depths = player.depths,
        picks = [];
    if (depths.attuned && !depthsBosses[depths.attuned].secret && depthsBossWeight(depths.attuned) > 0) picks.push(depths.attuned);
    depths.attuned = null;
    while (picks.length < 3) {
        const left = Object.keys(depthsBosses).filter(key => !picks.includes(key) && depthsBossWeight(key) > 0);
        if (!left.length) break;
        picks.push(pickWeighted(left, depthsBossWeight))
    }
    // Sleeping bosses wake one board at a time.
    Object.keys(depths.sleeps).forEach(key => { if (depths.sleeps[key] > 0) depths.sleeps[key]-- });
    return picks
}

// Spends one entry on a new board; a room Ossik's Workshop kept joins its hand.
function prepareDepths() {
    if (!depthsUnlocked() || player.depths.board || depthsEntries() < 1) return;
    const depths = player.depths,
        seed = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`,
        extraAltars = Math.floor(uniqueStat("depthsAltars")),
        doorOpen = depthsPinnacleOpen(),
        layout = depthsLayout({ seed, extraAltars, doorOpen });
    if (!layout) return notice("The Depths shift. Try again.");
    depths.charge -= DEPTHS_ENTRY_COST;
    const board = { ...layout, extraAltars, doorOpen, rerolled: false, rooms: {}, grafts: {}, bosses: drawDepthsBosses() };
    board.hand = dbDealHand(dbRng(seed, "hand", 0), layout.hand, layout.cost, layout.altars.length);
    if (depths.carry) { board.hand.push(depths.carry); depths.carry = null }
    depths.board = board;
    Object.assign(depthsUi, { selected: null, anchor: null, picking: null, open: true });
    renderAll()
}

function rerollDepthsHand() {
    const board = player.depths.board;
    if (!board || board.rerolled) return;
    if (player.gold < depthsRerollGold()) return notice(`Redrawing the hand costs ${depthsRerollGold().toLocaleString()} gold.`);
    spendGold(depthsRerollGold());
    const layout = depthsLayout(board);
    board.rooms = {};
    board.hand = dbDealHand(dbRng(board.seed, "hand", 1), layout.hand, layout.cost, layout.altars.length);
    board.rerolled = true;
    Object.assign(depthsUi, { selected: null, anchor: null, picking: null });
    renderAll()
}

// What the window is doing: the picked hand room, a Long Corridor's first cell, the chamber whose Soul is being chosen.
const depthsUi = { open: false, selected: null, anchor: null, picking: null, sig: "" };

function selectDepthsRoom(index) {
    depthsUi.selected = depthsUi.selected === index ? null : index;
    depthsUi.anchor = null;
    depthsUi.picking = null;
    renderAll()
}

// Left-click a cell: place the picked room there (a Long Corridor takes a second click when it could go two ways).
function clickDepthsCell(v) {
    const board = player.depths.board;
    if (!board || player.mapRun?.depths) return;
    const key = board.hand[depthsUi.selected];
    if (!key) return;
    const legal = dbLegal(board, board.rooms, key);
    if (DEPTHS_ROOMS[key].cells === 2) {
        if (depthsUi.anchor !== null && depthsUi.anchor !== v) {
            const pair = legal.find(p => p.includes(v) && p.includes(depthsUi.anchor));
            if (pair) return placeDepthsRoom(key, pair[0], pair[1]);
        }
        const pairs = legal.filter(pair => pair.includes(v));
        if (pairs.length === 1) return placeDepthsRoom(key, pairs[0][0], pairs[0][1]);
        depthsUi.anchor = pairs.length && depthsUi.anchor !== v ? v : null;
        return renderAll()
    }
    if (legal.includes(v)) placeDepthsRoom(key, v)
}

function placeDepthsRoom(key, v, w = null) {
    const board = player.depths.board;
    board.rooms[v] = { key, ...(w !== null ? { pair: w } : {}) };
    if (w !== null) board.rooms[w] = { key, pair: v, part: 1 };
    board.hand.splice(depthsUi.selected, 1);
    // Keep the same kind picked while copies of it are left, for laying several Corridors in a row.
    const next = board.hand.indexOf(key);
    depthsUi.selected = next >= 0 ? next : null;
    depthsUi.anchor = null;
    renderAll()
}

// Right-click a laid room: back into the hand, as long as every other room stays joined to the Entry.
function pickUpDepthsRoom(v) {
    const board = player.depths.board,
        room = board?.rooms[v];
    if (!room || player.mapRun?.depths) return;
    const rest = { ...board.rooms };
    delete rest[v];
    if (room.pair !== undefined) delete rest[room.pair];
    if (!dbAllJoined(rest)) return notice("Pick up the rooms beyond it first.");
    board.rooms = rest;
    board.hand.push(room.key);
    const order = Object.keys(DEPTHS_ROOMS);
    board.hand.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    Object.assign(depthsUi, { selected: null, anchor: null });
    renderAll()
}

// Souls and Uber Keys you hold, less those already set on this board.
function depthsSoulsFree(board = player.depths.board) {
    const used = {};
    Object.values(board?.grafts || {}).forEach(graft => { const k = graft.soul !== undefined ? `s${graft.soul}` : `u${graft.uber}`; used[k] = (used[k] || 0) + 1 });
    return {
        souls: Object.fromEntries(Object.entries(player.depths.souls).map(([i, n]) => [i, n - (used[`s${i}`] || 0)])),
        keys: Object.fromEntries(Object.entries(player.depths.keys).map(([k, n]) => [k, n - (used[`u${k}`] || 0)]))
    }
}

function setDepthsGraft(chamber, graft) {
    const board = player.depths.board;
    if (!board || player.mapRun?.depths) return;
    if (!graft) delete board.grafts[chamber];
    else {
        const free = depthsSoulsFree(),
            same = board.grafts[chamber] && JSON.stringify(board.grafts[chamber]) === JSON.stringify(graft);
        if (!same && (graft.soul !== undefined ? !(free.souls[graft.soul] > 0) : !(free.keys[graft.uber] > 0))) return;
        board.grafts[chamber] = graft
    }
    depthsUi.picking = null;
    renderAll()
}

function depthsDescendBlockedReason() {
    const board = player.depths.board;
    if (!board) return "Prepare a board first.";
    if (player.mapRun) return "Finish or abandon your current map first.";
    if (lootQueue.length) return "Deal with your full inventory first.";
    if (overburdened()) return OVERBURDENED_BLOCK;
    if (!Object.keys(board.rooms).length) return "Lay at least one room.";
    return ""
}

// A boss stage's fight: its definition (mechanics, element, strength) after any Soul or Uber Key.
function depthsStageDef(stage) {
    if (stage.kind === "uberLab") {
        const lab = labyrinthBosses[stage.lab];
        return { name: lab.name, type: lab.type, mechanics: DEPTHS_LAB_MECHANICS[stage.lab], slam: DEPTHS_LAB_SLAMS[stage.lab] || "elemental", life: DEPTHS_LAB_UBER.life, damage: DEPTHS_LAB_UBER.damage, slots: GEAR_SLOTS.filter(slot => slot !== "heirloom"), uberLab: true }
    }
    const base = depthsBosses[stage.boss],
        def = { ...base, mechanics: base.mechanics.slice() };
    if (stage.uber) {
        def.name = `Uber ${base.name}`;
        def.life = (base.life ?? 1.5) * DEPTHS_UBER_MORE;
        def.damage = (base.damage ?? 1.15) * DEPTHS_UBER_MORE
    }
    if (stage.soul !== undefined) {
        const lab = labyrinthBosses[stage.soul], mechanic = DEPTHS_LAB_MECHANICS[stage.soul][0];
        def.elements = null;
        def.type = lab.type;
        if (!def.mechanics.includes(mechanic)) def.mechanics.push(mechanic);
        if (mechanic === "slam" && !def.slam) def.slam = DEPTHS_LAB_SLAMS[stage.soul] || "elemental";
        def.soulName = lab.name
    }
    return def
}
// A boss's strength from the run's Dread; a Soul adds 25% more, never past what full Dread gives.
const depthsBossPower = (dread, soul) => Math.min(1 + DEPTHS_BOSS_BUFF * DB_DREAD_CAP, (1 + DEPTHS_BOSS_BUFF * dread) * (soul ? 1 + DEPTHS_SOUL_MORE : 1));
const depthsRewardMultiplier = dread => 1 + dread + DEPTHS_RANK_MULTIPLIER * depthsRank();

// The run a laid board makes: rooms nearest-first, each chamber's boss right after the room on its edge cell,
// a Soulgraft Chamber's Uber after its packs, and Eriadre last when the open door is reached.
function depthsPlanStages(board) {
    const plan = dbSummary(board, board.rooms),
        stages = [],
        chamberOf = cell => board.chambers.findIndex((c, i) => plan.reached[i] && plan.cellsOf(cell).includes(c)),
        labs = shuffle(labyrinthBosses.map((b, i) => i));
    plan.list.forEach(entry => {
        const def = DEPTHS_ROOMS[entry.key],
            packs = roll(...def.packs) * (entry.key === "barracks" ? 1.5 : 1);
        stages.push({ room: entry.key, cell: entry.cell, tier: entry.tier, fade: Number(entry.fade.toFixed(3)), ...(entry.powered ? { powered: true } : {}), monsters: Math.max(1, Math.round(packs)) });
        if (entry.key === "soulgraft") stages.push({ boss: "lab", kind: "uberLab", lab: labs.pop(), cell: entry.cell, ...(entry.tier > 1 ? { powered: true } : {}) });
        const chamber = chamberOf(entry.cell);
        if (chamber >= 0) {
            const graft = board.grafts[chamber] || {};
            stages.push({ boss: graft.uber || board.bosses[chamber], kind: graft.uber ? "uber" : "chamber", chamber, ...(graft.uber ? { uber: true } : {}), ...(graft.soul !== undefined ? { soul: graft.soul } : {}) })
        }
    });
    if (board.doorOpen && plan.door) stages.push({ boss: "eriadre", kind: "eriadre" });
    return { stages, plan }
}

function descendDepths() {
    const depths = player.depths,
        board = depths.board,
        reason = depthsDescendBlockedReason();
    if (reason) return notice(reason);
    if (!ensureSkillWeapon()) return renderAll();
    const { stages, plan } = depthsPlanStages(board);
    if (!stages.length) return notice("Lay rooms joined to the Entry.");
    // Souls and Uber Keys set on reached chambers are spent; the others stay yours.
    stages.forEach(stage => {
        if (stage.soul !== undefined) depths.souls[stage.soul]--;
        if (stage.uber) depths.keys[stage.boss]--
    });
    ["souls", "keys"].forEach(kind => Object.keys(depths[kind]).forEach(key => { if (!(depths[kind][key] > 0)) delete depths[kind][key] }));
    // An attempt at the open door resets the count.
    if (stages.some(stage => stage.kind === "eriadre")) depths.pinnacle = 0;
    // A Tier II Ossik's Workshop carries the rarest room you left unplaced.
    const workshop = plan.list.find(entry => entry.key === "workshop" && entry.tier > 1),
        rarityOrder = ["Normal", "Magic", "Rare", "Unique"],
        carry = workshop && board.hand.length ? board.hand.slice().sort((a, b) => rarityOrder.indexOf(DEPTHS_ROOMS[b].rarity) - rarityOrder.indexOf(DEPTHS_ROOMS[a].rarity))[0] : null;
    const yieldPct = INFINITE_RANK_YIELD * depthsRank();
    player.mapRun = {
        name: "Labyrinth Depths", biome: "wastes", tier: MAX_MAP_TIER, isBoss: false, infinite: false, mods: [], effects: {}, quantity: yieldPct, rarity: yieldPct,
        killsRequired: stages.reduce((sum, stage) => sum + (stage.boss ? 1 : stage.monsters), 0), kills: 0, portals: MAP_PORTALS, seconds: 0,
        depths: {
            stages, stage: 0, stageKills: 0, rareMods: [], dread: Number(plan.dread.toFixed(3)), rarity: Number(plan.rarity.toFixed(3)), carry, loot: [],
            // What the window draws mid-run.
            board: { seed: board.seed, gen: board.gen, extraAltars: board.extraAltars, doorOpen: board.doorOpen, bosses: board.bosses, rooms: board.rooms, grafts: board.grafts }
        }
    };
    depths.board = null;
    Object.assign(depthsUi, { selected: null, anchor: null, picking: null, open: false });
    codexFlag("depths");
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    player.zone = "wastes";
    player.attackMeter = 0;
    freshForRun();
    enemy = createEnemy();
    player.combatActive = true;
    showStage();
    renderAll()
}

// ----- Monsters and bosses -----
const depthsStage = run => run.depths.stages[run.depths.stage];

// Room monsters are Tier 10 monsters on the Depths' own linear curve (depthsMonsterPower), scaled with your Infinite Tier rank:
// Life on the Infinite Life curve, damage on the slower Infinite damage curve, as in Infinite maps.
function depthsMonsterBase() {
    const wastes = zones.wastes,
        rank = depthsRank();
    return {
        hp: wastes.hp * ZONE_MONSTER_LIFE * (1 + (wastes.max - wastes.min) * .12) * depthsMonsterPower(MAX_MAP_TIER) * infiniteEnemyMore(rank),
        hit: enemyHitAt("wastes", MAX_LEVEL) * depthsMonsterPower(MAX_MAP_TIER, "damage") * infiniteEnemyDamageMore(rank),
        level: MAX_LEVEL + MAX_MAP_TIER
    }
}

function createDepthsEnemy(run) {
    const stage = depthsStage(run),
        base = depthsMonsterBase();
    if (stage.boss) return createDepthsBoss(run, stage, base);
    const biome = labyrinthBiomes[randomBiome()],
        pool = zones[biome.zone].enemies,
        foe = pool[roll(0, pool.length - 1)],
        hp = Math.floor(base.hp * (zones.wastes.packLife || 1) * (.90 + Math.random() * .20)),
        // Drinnar's Gaol: its last 1 to 3 monsters are Rares, each dropping a Rare item.
        rares = stage.room === "gaol" ? DEPTHS_ROOMS.gaol.rares[stage.tier - 1] : 0,
        jailed = run.depths.stageKills >= stage.monsters - rares;
    return { name: foe.name, damageType: foe.type, zoneKey: "wastes", level: base.level, hp, maxHp: hp, damage: Math.floor(base.hit * (zones.wastes.packDamage || 1)), crit: 5, mapEnemy: true, ...(jailed ? { forceRarity: "Rare", vaultRare: true } : {}) }
}

function createDepthsBoss(run, stage, base) {
    const def = depthsStageDef(stage),
        power = depthsBossPower(run.depths.dread, stage.soul !== undefined);
    let life = BOSS_LIFE * (def.life ?? 1.5) * power,
        damage = BOSS_DAMAGE * (def.damage ?? 1.15) * power,
        crit = 10;
    // The Hunter's Logic: Laak takes the mods of the Rare monsters you slew on the way down.
    const mods = def.mechanics.includes("hunter") ? run.depths.rareMods.slice(0, DEPTHS_HUNT_MODS) : [];
    mods.forEach(key => {
        life *= 1 + (monsterModDefs[key].life || 0);
        damage *= 1 + (monsterModDefs[key].damage || 0);
        crit += monsterModDefs[key].crit || 0
    });
    const hp = Math.floor(base.hp * life);
    return { name: def.name, damageType: def.elements?.[0] || def.type, zoneKey: "wastes", level: base.level + 2, hp, maxHp: hp, damage: Math.floor(base.hit * damage), crit, mapEnemy: true, boss: true, depthsBoss: stage.boss, depthsDef: def, presetMods: mods, attacksTwice: def.mechanics.includes("twice"), phase: 0 }
}

function makeDepthsShade(boss, share) {
    const hp = Math.floor(boss.maxHp * share);
    return finishEnemy({ name: `Shade of ${boss.name.replace(/^Uber /, "").split(",")[0]}`, damageType: "chaos", zoneKey: "wastes", level: boss.level, hp, maxHp: hp, damage: Math.floor(boss.damage * share), crit: boss.crit, mapEnemy: true, boss: true, shade: true })
}

// ----- Boss mechanics -----
const bossHas = (foe, mechanic) => Boolean(foe?.depthsDef?.mechanics.includes(mechanic));
const depthsCursed = () => Boolean(enemy?.cursed);

// Depths bosses call out their mechanics over the pack, like Stagger or Evade.
const bossCall = text => showFloatText("enemyFloatText", text, "miss");

// Once per second of a boss fight (gameTick): element shifts, slams, shells, cursed ground, phases.
function depthsBossTick() {
    const def = enemy.depthsDef,
        seconds = enemy.fightSeconds || 0;
    if (!def) return;
    if (enemy.immune > 0) {
        enemy.immune--;
        if (enemy.healing > 0) {
            enemy.healing--;
            enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.round(enemy.maxHp * .125))
        }
    }
    // Arkea (and Eriadre) change element every 3 seconds.
    if (def.elements && !bossHas(enemy, "twice") && seconds > 0 && seconds % 3 === 0) {
        enemy.damageType = def.elements[(def.elements.indexOf(enemy.damageType) + 1) % def.elements.length];
    }
    if (bossHas(enemy, "slam") && seconds % 8 === 6) {
        enemy.slamReady = true;
        bossCall("Winding up a slam!")
    }
    if (bossHas(enemy, "reflect")) {
        const up = seconds % 12 >= 8;
        if (up && !enemy.shell) bossCall("Reflect Shell");
        enemy.shell = up
    }
    if (bossHas(enemy, "cursed")) {
        const cursed = seconds >= 10 && seconds % 20 >= 10;
        if (cursed && !enemy.cursed) bossCall("Cursed ground: no Regen or Leech");
        enemy.cursed = cursed
    }
    if (bossHas(enemy, "enrage") && seconds === (def.enrageAt ?? DEPTHS_ENRAGE_SECONDS) + prestigeEnrageDelay()) bossCall("Enraged!");
    depthsPhaseGate()
}

// Enrage and stolen charges make a boss hit harder.
function depthsBossDamageMore() {
    if (!enemy?.depthsDef) return 1;
    const start = (enemy.depthsDef.enrageAt ?? DEPTHS_ENRAGE_SECONDS) + prestigeEnrageDelay(),
        seconds = enemy.fightSeconds || 0,
        enrage = bossHas(enemy, "enrage") && seconds >= start ? DEPTHS_ENRAGE_STEP * (Math.floor((seconds - start) / 10) + 1) : 0;
    return (1 + enrage) * (1 + DEPTHS_THEFT_MORE * (enemy.stolen || 0))
}

// Before each boss attack: Laak swaps damage type, and a wound-up slam is spent ("" = no slam).
// A Labyrinth boss's Boss Slam is "labyrinth": its own damage type, ignoring no defence (labBossTick winds it up).
function depthsBossSlam() {
    if (enemy?.labTrial && enemy.slamReady) {
        enemy.slamReady = false;
        return "labyrinth"
    }
    const def = enemy?.depthsDef;
    if (!def) return "";
    if (bossHas(enemy, "twice") && def.elements) enemy.damageType = def.elements[(def.elements.indexOf(enemy.damageType) + 1) % def.elements.length];
    if (!enemy.slamReady) return "";
    enemy.slamReady = false;
    return def.slam || "elemental"
}

const depthsSlamMore = slam => !slam ? 1 : slam === "labyrinth" ? LAB_SLAM_MORE : DEPTHS_SLAM_MORE * (slam === "elemental" ? 1.5 : 1);

// After a boss's hit: Drain heals it, Charge Theft takes one of your charges.
function depthsAfterBossHit(dealt) {
    if (!(dealt > 0)) return;
    if (bossHas(enemy, "drain")) enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.round(dealt * DEPTHS_DRAIN));
    if (bossHas(enemy, "theft")) {
        const types = [classCharge(), "frenzy", "endurance", "power"],
            index = types.map(type => player.buffs.findIndex(buff => buff.key === type)).find(i => i >= 0);
        if (index === undefined) return;
        player.buffs.splice(index, 1);
        if (bossHas(enemy, "twice")) enemy.stolen = Math.min(DEPTHS_THEFT_MAX, (enemy.stolen || 0) + 1);
    }
}

// Reflect Shell: part of your hit comes back, capped, and never kills you.
function depthsReflect(dealt) {
    const back = Math.round(Math.min(dealt * DEPTHS_REFLECT, getMaxHp() * DEPTHS_REFLECT_MAX));
    if (!(back > 0)) return;
    player.hp = Math.max(1, player.hp - back);
    showFloatText("playerFloatText", dmgTag(formatBig(back), "physical"), "taken")
}

// Phase gates: a boss with Shades splits into them, and a warded boss wards itself, as it passes 66% and 33% of
// its Life. A hit can't carry it past a gate. Eriadre wards herself as she splits; the ward holds until her Shades die.
// Returns true if a gate held it.
function depthsPhaseGate() {
    const shades = bossHas(enemy, "shades"),
        warded = bossHas(enemy, "warded");
    if (!shades && !warded) return false;
    const gates = shades ? DEPTHS_SHADE_PHASES.map(phase => phase.at) : DEPTHS_WARD_PHASES,
        at = gates[enemy.phase];
    if (at === undefined || enemy.hp > enemy.maxHp * at) return false;
    enemy.hp = Math.max(1, Math.floor(enemy.maxHp * at));
    const phase = enemy.phase++;
    if (!shades) {
        enemy.immune = 2;
        // The ward heals only the first time (25% of Life over 2 seconds).
        if (!phase) enemy.healing = 2;
        bossCall(phase ? "Warded" : "Warded and healing");
        return true
    }
    const { count, share } = DEPTHS_SHADE_PHASES[phase],
        dr = player.mapRun.depths;
    dr.held = enemy;
    dr.shadesLeft = count;
    dr.shadeShare = share;
    bossCall(enemy.depthsDef.uberPinnacle ? `Wards herself: ${count} Shades` : `Splits into ${count} Shades`);
    enemy = makeDepthsShade(dr.held, share);
    return true
}

// Called before a Depths boss dies: a phase gate or Laak's Undying can keep it standing.
function depthsBossEndures() {
    if (depthsPhaseGate()) return true;
    if (bossHas(enemy, "undying") && !enemy.rose) {
        enemy.rose = true;
        enemy.hp = Math.floor(enemy.maxHp * .5);
        enemy.immune = 2;
        bossCall("Rises again!");
        return true
    }
    return false
}

// Leaving for Town mid-fight: the boss (and any Shades) start over when you come back.
function leaveDepthsFight() {
    const dr = player.mapRun.depths;
    if (enemy?.boss) enemy = null;
    dr.held = null;
    dr.shadesLeft = 0
}

// ----- Kills, stages and death -----
function depthsMonsterSlain(defeated) {
    const run = player.mapRun,
        dr = run.depths,
        stage = depthsStage(run);
    if (defeated.rarity === "Rare") dr.rareMods = [...new Set([...dr.rareMods, ...defeated.mods])].slice(0, DEPTHS_HUNT_MODS);
    if (defeated.vaultRare) depthsLog(depthsRareDrop());
    if (defeated.shade) {
        dr.shadesLeft--;
        if (dr.shadesLeft > 0) enemy = makeDepthsShade(dr.held, dr.shadeShare);
        else {
            enemy = dr.held;
            dr.held = null;
            bossCall(enemy.depthsDef?.uberPinnacle ? "The ward breaks!" : "Returns!")
        }
        return
    }
    run.kills++;
    if (stage.boss) depthsBossDefeated(stage);
    else {
        gainInfiniteKill(); // room packs count toward Infinite Tier rank like Infinite map packs
        dr.stageKills++;
        if (dr.stageKills < stage.monsters) {
            enemy = createEnemy();
            return
        }
        depthsRoomCleared(run, stage)
    }
    dr.stage++;
    dr.stageKills = 0;
    if (dr.stage >= dr.stages.length) return completeDepths(run);
    enemy = createEnemy()
}

// A line for the window's "This run" list.
function depthsLog(text) {
    const dr = player.mapRun?.depths;
    if (dr && text) dr.loot = [...(dr.loot || []), text].slice(-12)
}

// The boss a Treasure Room or Workshop answers to: the nearest chamber the run reaches.
function depthsNearestBoss(run, cell) {
    const bosses = run.depths.stages.filter(stage => stage.kind === "chamber" || stage.kind === "uber"),
        layout = run.depths.board && depthsLayout(run.depths.board);
    if (!bosses.length || !layout) return null;
    return bosses.slice().sort((a, b) => dbDist(layout.chambers[a.chamber], cell) - dbDist(layout.chambers[b.chamber], cell))[0].boss
}

function depthsRoomCleared(run, stage) {
    const itemLevel = runItemLevel({ depths: true }, 2);
    if (stage.room === "forge") {
        const holy = DEPTHS_ROOMS.forge.holy[stage.tier - 1],
            item = depthsUniqueRoll(run) ? makeUnique(itemLevel, true) : holy ? makeHolyRare(itemLevel, holy) : makeItem(randomGearSlot(), "Rare", itemLevel, null, 1, unidentifiedTier);
        receiveItem(item, true);
        depthsLog(item.name)
    }
    if (stage.room === "treasure") {
        const boss = depthsNearestBoss(run, stage.cell);
        player.depths.treasures.push([0, 1, 2].map(() => boss ? rollDepthsReward(boss) : rollDepthsGeneralReward()));
        showToast(`<span class="toast-label">Treasure Room</span><b>Choose 1 of 3</b><small>Pick it in the Labyrinth Depths panel</small>`, "unique")
    }
    if (stage.room === "reliquary") {
        if (stage.tier > 1) {
            player.depths.treasures.push([0, 1, 2].map(() => ({ unique: pickReliquaryUnique(itemLevel) })));
            showToast(`<span class="toast-label">Reliquary</span><b>Choose 1 of 3 Uniques</b><small>Pick it in the Labyrinth Depths panel</small>`, "unique")
        } else depthsLog(grantDepthsReward({ unique: pickReliquaryUnique(itemLevel) }))
    }
    if (stage.room === "workshop") {
        const boss = depthsNearestBoss(run, stage.cell);
        if (boss && !depthsBosses[boss].secret) {
            player.depths.attuned = boss;
            notice(`Ossik's Workshop binds ${depthsBosses[boss].name} to your next board.`)
        }
        if (run.depths.carry) {
            player.depths.carry = run.depths.carry;
            notice(`Ossik's Workshop keeps a ${DEPTHS_ROOMS[run.depths.carry].name} for your next hand.`)
        }
    }
}

// Item Rarity on a Depths item drop: the run's Sealed Vault and Tanneries, your gear, and the Atanhoa Coin.
const depthsItemRarity = run => runRarity(run) / 100 + (run?.depths?.rarity || 0) + uniqueStat("depthsPathRarity") + uniqueStat("itemRarity") + getGearStats().itemRarity;
const depthsUniqueRoll = run => Math.random() < DEPTHS_ITEM_UNIQUE * (1 + depthsItemRarity(run));

// A Gaol Rare's drop: one Rare item (sometimes a Unique; Item Rarity helps). Returns what it was.
function depthsRareDrop() {
    const itemLevel = runItemLevel({ depths: true }),
        item = depthsUniqueRoll(player.mapRun) ? makeUnique(itemLevel, true, { tierFor: unidentifiedTier }) : makeItem(randomGearSlot(), "Rare", itemLevel, null, 1, unidentifiedTier);
    receiveItem(unidentify(item), true);
    return item.rarity === "Unique" ? "A Unique" : "A Rare"
}
const depthsVaultDrop = depthsRareDrop;

// Room monsters drop a share of a Tier 10 map's currency: a quarter, or Yartern's Still's own share.
function depthsLootScale(run) {
    if (!run?.depths) return 1;
    const stage = depthsStage(run),
        share = stage?.room === "still" ? DEPTHS_ROOMS.still.currency[stage.tier - 1] * (stage.fade || 1) : DEPTHS_PATH_CURRENCY;
    return share * (1 + uniqueStat("depthsPathCurrency"))
}

// A Reliquary's Unique: any class, chase Uniques included; never a Depths Unique or a Legendary.
function pickReliquaryUnique(itemLevel) {
    const choices = Object.keys(uniqueDefs).filter(id => !uniqueDefs[id].depths && !uniqueDefs[id].legendary && (uniqueDefs[id].level ?? 1) <= itemLevel);
    return pickWeighted(choices, id => uniqueTierWeight(uniqueDefs[id].tier, true) * (uniqueDefs[id].chase ? CHASE_HEIRLOOM_WEIGHT : uniqueDefs[id].slot === "heirloom" ? HEIRLOOM_UNIQUE_WEIGHT : 1))
}

// An Uber Labyrinth boss's Unique: any tier, leaning to Tier 4 and better on a gently falling curve; now and then a Legendary.
const DEPTHS_UBER_TIER_WEIGHTS = { 9: 3, 8: 4, 7: 5, 6: 7, 5: 9, 4: 12, 3: 11, 2: 9, 1: 7, 0: 4 };
function uberLabUnique(itemLevel) {
    const legendaries = Object.keys(uniqueDefs).filter(id => uniqueDefs[id].legendary);
    if (legendaries.length && Math.random() < DEPTHS_UBER_LEGENDARY) return buildUnique(legendaries[roll(0, legendaries.length - 1)], itemLevel);
    return makeUnique(itemLevel, true, { weight: tier => DEPTHS_UBER_TIER_WEIGHTS[tier] || 0, legendary: false })
}

function depthsBossDefeated(stage) {
    const depths = player.depths,
        run = player.mapRun,
        def = depthsStageDef(stage),
        itemLevel = runItemLevel({ depths: true }, 2),
        multiplier = depthsRewardMultiplier(run.depths.dread),
        got = [];
    track("bossKills");
    prestigeBossKill();
    rollChaseRune("endgame", CHASE_FIND_CHANCE.depthsBoss);
    if (stage.kind === "uberLab") {
        // Its Soul (two with Labyrinth's Lodestar), one Unique and Holy Rares.
        const souls = 1 + Math.floor(uniqueStat("depthsExtraSoul"));
        depths.souls[stage.lab] = (depths.souls[stage.lab] || 0) + souls;
        got.push(`${souls > 1 ? `${souls} Souls` : "Soul"} of ${labyrinthBosses[stage.lab].name}`);
        const unique = uberLabUnique(itemLevel);
        receiveItem(unique, true);
        got.push(unique.name);
        for (let i = 0, n = roll(1, 2) + (stage.powered ? 1 : 0); i < n; i++) got.push(grantDepthsReward({ holy: roll(1, 2), slot: randomGearSlot(def.slots) }));
        codexFlag("depths:uberLab")
    } else {
        const key = stage.boss,
            base = depthsBosses[key];
        depths.killed[key] = (depths.killed[key] || 0) + 1;
        if (stage.kind === "chamber") {
            depths.lastKilled = key;
            if (base.sleep) depths.sleeps[key] = base.sleep;
            if (base.fragment) { depthsGrantFragment(key); got.push(`Fragment of ${base.name.split(",")[0]}`) }
        }
        if (stage.kind !== "eriadre") depths.pinnacle = Math.min(DEPTHS_PINNACLE_POINTS, depths.pinnacle + 1);
        if (key === "laak") codexFlag("depths:laak");
        if (key === "eriadre") {
            codexFlag("depths:eriadre");
            if (Math.random() < DEPTHS_BOON_CHANCE) got.push(grantDepthsReward({ unique: "boonOfTheDepths" }))
        }
        // A Soulgrafted boss or an Uber drops its own Depths Unique, every range in its top quarter.
        if (stage.soul !== undefined || stage.uber) {
            const own = key === "laak" ? (Math.random() < DEPTHS_LAAK_LOGIC ? "headhunter" : LAAK_UNIQUES[roll(0, LAAK_UNIQUES.length - 1)]) : base.unique,
                item = buildUnique(own, itemLevel, undefined, { top: true });
            receiveItem(item, true);
            got.push(item.name)
        }
        if (stage.uber) {
            got.push(grantDepthsReward({ holy: roll(1, 2), slot: randomGearSlot(base.slots) }));
            depths.ubers[key] = (depths.ubers[key] || 0) + 1;
            if (typeof prestigeUberKill === "function") prestigeUberKill(key)
        }
        for (let i = 0, n = rollDropCount(multiplier); i < n; i++) got.push(grantDepthsReward(rollDepthsReward(key)));
    }
    got.forEach(depthsLog);
    showToast(`<span class="toast-label">Labyrinth Depths · ${escapeHtml(def.name)}</span><b>${escapeHtml(got.join(", "))}</b><small>${stage.kind === "uberLab" ? "Uber Labyrinth boss" : `×${formatNumber(multiplier)} reward multiplier`}</small>`, "unique", true)
}

// One roll of a boss's table, as a description (granted later for Treasure Room picks).
function rollDepthsReward(key) {
    const def = depthsBosses[key],
        pick = list => list[roll(0, list.length - 1)],
        r = Math.random();
    if (key === "laak") return { unique: Math.random() < DEPTHS_LAAK_LOGIC ? "headhunter" : pick(LAAK_UNIQUES) };
    if (r < .40) return { holy: roll(1, 2), slot: pick(def.slots) };
    if (r < .65) return Math.random() < .5 ? { currency: "divine", count: roll(3, 5) } : { currency: "sacred", count: 1 };
    // Eriadre's own Unique, Boon of the Depths, drops on its own roll; her table gives a chase Unique instead.
    if (r < .85 && key !== "eriadre") return { unique: def.unique };
    if (r < .95 || key === "eriadre") return { unique: pick(Object.keys(uniqueDefs).filter(id => uniqueDefs[id].chase)) };
    return depthsSignature()
}
// Signature: a Tier 0 or 1 unique your class can use.
function depthsSignature() {
    const list = Object.keys(uniqueDefs).filter(id => uniqueDefs[id].tier <= 1 && !uniqueDefs[id].depths && !uniqueDefs[id].chase && !uniqueDefs[id].legendary && uniqueDefs[id].classes.includes(player.classKey));
    return { unique: list[roll(0, list.length - 1)] }
}
// A Treasure Room with no boss reached: Holy Rares, Holy or Ascendant Orbs, or a signature Unique.
function rollDepthsGeneralReward() {
    const r = Math.random();
    if (r < .5) return { holy: roll(1, 2), slot: randomGearSlot() };
    if (r < .85) return Math.random() < .5 ? { currency: "divine", count: roll(3, 5) } : { currency: "sacred", count: 1 };
    return depthsSignature()
}

function depthsRewardLabel(reward) {
    if (reward.unique) return uniqueDefs[reward.unique].name;
    if (reward.currency) return `${reward.count} ${currencyNames[reward.currency]}${reward.count > 1 ? "s" : ""}`;
    return `Rare ${slotLabels[reward.slot]} with ${reward.holy} Holy mod${reward.holy > 1 ? "s" : ""}`
}

// Hands the reward over (identified, past the loot filter) and returns what it was.
function grantDepthsReward(reward) {
    const itemLevel = runItemLevel({ depths: true }, 2);
    if (reward.currency) {
        player.currencies[reward.currency] += reward.count;
        player.lifetime.currencyFound[reward.currency] += reward.count;
        return depthsRewardLabel(reward)
    }
    const item = reward.unique ? buildUnique(reward.unique, itemLevel) : makeHolyRare(itemLevel, reward.holy, [reward.slot]);
    receiveItem(item, true);
    return item.name
}

function takeDepthsTreasure(index, choice) {
    const options = player.depths.treasures[index];
    if (!options?.[choice]) return;
    if (lootQueue.length) return notice("Deal with your full inventory first.");
    player.depths.treasures.splice(index, 1);
    notice(`Treasure Room: ${grantDepthsReward(options[choice])}`);
    renderAll()
}

function completeDepths(run) {
    player.mapRun = null;
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    player.combatActive = false;
    player.attackMeter = 0;
    enemy = null;
    player.depths.pinnacle = Math.min(DEPTHS_PINNACLE_POINTS, player.depths.pinnacle + 1);
    track("mapsCompleted");
    const bosses = run.depths.stages.filter(stage => stage.boss).length;
    showToast(`<span class="toast-label">Labyrinth Depths</span><b>Cleared</b><small>${bosses} boss${bosses === 1 ? "" : "es"} slain · the Sealed Door ${depthsPinnacleOpen() ? "is open" : `${player.depths.pinnacle} of ${DEPTHS_PINNACLE_POINTS}`}</small>`, "map");
    showLabyrinth()
}

// Death in the Depths (from useMapPortal): no portals. The room or boss you fell on starts over; layout and
// cleared rooms stay. Hardcore characters survive, but the whole run is lost.
function depthsDeath() {
    const run = player.mapRun,
        dr = run.depths;
    enemy = null;
    dr.held = null;
    dr.shadesLeft = 0;
    if (modeInfo().hardcore) {
        showToast(`<span class="toast-label">Labyrinth Depths</span><b>Run lost</b><small>Hardcore: the Depths take the run, not your life</small>`, "failed");
        player.mapRun = null;
        dropStolenMods();
        player.pendingAilments = null; // carried ailments never follow you out
        return
    }
    run.kills -= dr.stageKills;
    dr.stageKills = 0;
    notice(`You fall in the Labyrinth Depths. ${depthsStageName(depthsStage(run))} starts over; your cleared rooms are kept.`)
}

// ----- Rendering: banner, Map Device and the Lab panel (the window is in js/depths-window.js) -----
const depthsStageName = stage => stage.boss ? depthsStageDef(stage).name : DEPTHS_ROOMS[stage.room].name;
const depthsRoomCount = dr => dr.stages.filter(stage => !stage.boss).length,
    depthsRoomIndex = dr => Math.max(1, dr.stages.slice(0, dr.stage + 1).filter(stage => !stage.boss).length);

function depthsBannerHtml(run) {
    const dr = run.depths,
        stage = depthsStage(run),
        main = stage.boss ? `<div class="map-banner-count">Defeat <b>${escapeHtml(depthsStageDef(stage).name)}</b></div>` :
            `<div class="map-banner-count"><b>${stage.monsters - dr.stageKills}</b> pack${stage.monsters - dr.stageKills === 1 ? "" : "s"} left in the ${escapeHtml(DEPTHS_ROOMS[stage.room].name)}</div><div class="bar map-progress"><span style="width:${percent(dr.stageKills, stage.monsters)}%"></span></div>`;
    return `<div class="map-banner-biome">Labyrinth Depths · Room ${depthsRoomIndex(dr)} of ${depthsRoomCount(dr)}</div><div class="map-banner-name">${escapeHtml(depthsStageName(stage))}</div>${main}<div class="map-banner-meta"><span>Dread ${formatNumber(dr.dread)}</span><span>Rank ${depthsRank()}</span></div>`
}

function depthsActiveHtml(run) {
    const dr = run.depths,
        stage = depthsStage(run);
    return `<div class="map-active depths-active" data-biome="boss"><strong>${escapeHtml(depthsStageName(stage))}</strong><span class="item-rarity">Labyrinth Depths open</span><span class="tiny">Room ${depthsRoomIndex(dr)} of ${depthsRoomCount(dr)}${stage.boss ? "" : ` · ${dr.stageKills}/${stage.monsters} packs`}</span>
        <div class="map-device-actions"><button id="resumeMapButton" class="primary" ${player.combatActive ? "disabled" : ""}>${player.combatActive ? "In Combat" : "Resume Depths"}</button><button data-depths="open">Show the Board</button><button id="abandonMapButton">Abandon Depths</button></div></div>`
}

function renderDepthsPanel() {
    const box = el("depthsPanel");
    if (!box) return;
    box.hidden = !depthsUnlocked() || !labyrinthOpen();
    if (!box.hidden) {
        const depths = player.depths,
            entries = depthsEntries(),
            pct = percent(depths.charge % DEPTHS_ENTRY_COST, DEPTHS_ENTRY_COST);
        let html = `<div class="depths-charge"><div class="bar-label"><span>Depths Charge</span><span>${entries >= depthsMaxEntries() ? `Full: ${depthsMaxEntries()} entries stored` : `${entries} entr${entries === 1 ? "y" : "ies"} · ${formatNumber(depths.charge % DEPTHS_ENTRY_COST)}/${DEPTHS_ENTRY_COST}`}</span></div><div class="bar depths-charge-bar"><span class="depths-charge-fill" style="width:${entries >= depthsMaxEntries() ? 100 : pct}%"></span></div>
            <p class="tiny">Completed maps fill it. Stores up to ${depthsMaxEntries()} entries. The Sealed Door: ${depthsPinnacleOpen() ? "open" : `${depths.pinnacle} of ${DEPTHS_PINNACLE_POINTS}`}.</p></div>`;
        depths.treasures.forEach((options, index) => {
            html += `<div class="depths-treasure"><span class="item-rarity">Choose 1</span>${options.map((reward, choice) => `<button data-depths="treasure" data-index="${index}" data-choice="${choice}">${escapeHtml(depthsRewardLabel(reward))}</button>`).join("")}</div>`
        });
        if (player.mapRun?.depths) html += `<button data-depths="open">Show the Board</button><p class="tiny">A run is open. Resume it from the Map Device.</p>`;
        else if (!depths.board) html += `<button data-depths="prepare" ${entries < 1 ? "disabled" : ""}>Open the Labyrinth Depths</button>${entries < 1 ? `<p class="tiny">Complete more maps to fill an entry.</p>` : ""}`;
        else html += `<button data-depths="open" class="primary">Show the Board</button>`;
        setHtml("depthsPanel", `<h4>Labyrinth Depths</h4>${html}`)
    }
    renderDepthsWindow()
}

// Clicks inside the Depths panel and window (wired in events.js).
function handleDepthsClick(event) {
    const button = event.target.closest("[data-depths]");
    if (!button || button.disabled) return;
    const { depths: action, index, choice, cell, chamber, soul, uber } = button.dataset;
    if (action === "prepare") prepareDepths();
    else if (action === "open") { depthsUi.open = true; renderAll() }
    else if (action === "close") { Object.assign(depthsUi, { open: false, picking: null, anchor: null }); renderAll() }
    else if (action === "reroll") { if (confirmTwice("depths:reroll")) rerollDepthsHand() }
    else if (action === "descend") descendDepths();
    else if (action === "hand") selectDepthsRoom(Number(index));
    else if (action === "cell") clickDepthsCell(Number(cell));
    else if (action === "chamber") { depthsUi.picking = depthsUi.picking === Number(chamber) ? null : Number(chamber); depthsUi.selected = null; renderAll() }
    else if (action === "graft") setDepthsGraft(Number(chamber), soul !== undefined ? { soul: Number(soul) } : uber ? { uber } : null);
    else if (action === "treasure") takeDepthsTreasure(Number(index), Number(choice))
}
