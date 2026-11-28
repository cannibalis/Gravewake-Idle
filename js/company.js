// ----- The Expedition Company (the settlement at the Ruins of Yarged) -----
// A town shared by every character of a game mode, stored under its own key (companyKey) apart from the saves.
// The character that's playing pays every purchase and collects every return; wages and running costs come from the
// Town Reserves, gold the player sets aside for the town, so it can't spend the character's own gold. The town only works while a character
// is loaded, and swapping characters pauses it. Reopening the same character catches up on the time away, up to
// COMPANY_OFFLINE_HOURS. Town Ranks open once any character of the mode reaches a level (or map tier) and pays.
// Employees are rolled at the Hiring Center, work one building at a time and draw wages only while they work.
// Consistency: whenever the town spends the character's gold or Motes, or moves items between them, the town and
// the character are saved together (saveGame(true)), like the War Chest. Only one browser tab runs the town.
const COMPANY_FORMAT = 1,
    COMPANY_RANKS = [null, { cost: 50000, level: 30 }, { cost: 300000, level: 40 }, { cost: 5000000, tier: MAX_MAP_TIER }],
    COMPANY_MAX_RANK = 3,
    COMPANY_RANK_BOOST = .1, // more speed and quantity per Town Rank above 1
    COMPANY_OFFLINE_HOURS = 12,
    COMPANY_STEP_MS = 60000, // how often the town works (more often while its window is open)
    COMPANY_OPEN_STEP_MS = 5000,
    COMPANY_LOCK_MS = 120000, // another tab's claim on the town expires after this long without a write
    ROSTER_LIMIT = 30,
    HIRE_CHOICES = 5,
    REROLL_COST = 5000,
    HIGH_REROLL_COST = 20000,
    COMPANY_LEDGER_SIZE = 40;
// Expertise: the building it works, the Town Rank and gold that unlock it, and its weight in hiring prices.
const EXPERTISE = {
    mining: { name: "Mining", building: "mine", rank: 1, cost: 0, price: .8 },
    farming: { name: "Farming", building: "farm", rank: 1, cost: 0, price: .7 },
    trade: { name: "Trade", building: "port", rank: 1, cost: 25000, price: 1 },
    disenchanting: { name: "Disenchanting", building: "shack", rank: 2, cost: 50000, price: 1 },
    formation: { name: "Mote Formation", building: "motehouse", rank: 2, cost: 100000, price: 1.25 },
    mapping: { name: "Mapping", building: "device", rank: 3, cost: 1000000, price: 1.5 }
};
const EXPERTISE_RANKS = ["I", "II", "III", "IV"],
    RANK_SPEED = [1, 1.4, 1.9, 2.5],
    RANK_QUANTITY = [1, 1.2, 1.45, 1.75],
    RANK_PRICE = [1, 3, 8, 20],
    WORK_CYCLES_PER_HOUR = 6; // a rank I worker's cycles an hour at Town Rank 1
// Hiring price = HIRE_BASE + HIRE_PER_POINT × Σ (expertise price weight × RANK_PRICE). A III/III/III
// Mapping/Mote Formation/Disenchanting hire costs about 19k. Wages per hour are a share of it that grows with Town Rank.
const HIRE_BASE = 1000, HIRE_PER_POINT = 600, WAGE_RATE = [0, .05, .5, 5];
// Hiring odds by Town Rank: which expertise rolls, and its rank (I-IV). Most hires have one expertise.
const HIRE_WEIGHTS = {
    1: { mining: 30, farming: 30, trade: 20, disenchanting: 14, formation: 4, mapping: 2 },
    2: { mining: 26, farming: 26, trade: 20, disenchanting: 14, formation: 8, mapping: 6 },
    3: { mining: 18, farming: 18, trade: 18, disenchanting: 15, formation: 14, mapping: 17 }
}, HIRE_RANK_WEIGHTS = { 1: [70, 22, 7, 1], 2: [62, 26, 10, 2], 3: [50, 30, 15, 5] }, HIRE_EXPERTISE_COUNT = [55, 33, 12];
const EMPLOYEE_NAMES = ["Orsa Venn", "Taddeo Marl", "Ilsa Brack", "Quell Haran", "Dov Ashcombe", "Mira Tolle", "Behn Kalloway", "Saffi Wren", "Jorun Pike", "Edda Morrow", "Kesh Tarlo", "Vaela Dunn", "Hobb Greystrand", "Nim Corrow", "Ardo Fenk", "Lise Harrowgate", "Pell Okari", "Runa Maddox", "Teo Saltbrook", "Wenna Crale",
    "Garrick Holm", "Yselde Marrow", "Brannock Tule", "Fen Ashgrove", "Odalie Strand", "Corwin Tace", "Maeve Kettle", "Rook Varga", "Sabine Lorre", "Tobias Wake", "Hesper Quill", "Lander Moss", "Anika Shale", "Dorran Fisk", "Ysolt Brine", "Caspar Rell", "Wynn Halloway", "Petra Gorse", "Iver Coldwater", "Mabyn Thrale"];
const COMPANY_BUILDINGS = {
    mine: { name: "The Mine", expertise: "mining", slots: 3 },
    farm: { name: "The Farm", expertise: "farming", slots: 3 },
    shack: { name: "Disenchanters' Shack", expertise: "disenchanting", slots: 3 },
    motehouse: { name: "Motehouse", expertise: "formation", slots: 3 },
    port: { name: "Port", expertise: "trade", slots: 12 },
    device: { name: "Expeditionary Mapping Device", expertise: "mapping", slots: 3 }
};
// Ores (the Mine: gold + Motes) and Crops (the Farm: gold), made per work cycle. `value` is what a trader gets
// for one, in Sublime Motes (the Mote Mutation ladder), at a destination that prefers it.
const COMPANY_GOODS = {
    copper: { name: "Copper", kind: "ore", gold: 500, motes: { transmute: 4, alteration: 2 }, out: 3, value: 4 },
    cobalt: { name: "Cobalt", kind: "ore", gold: 2000, motes: { binding: 4, alteration: 2 }, out: 3, value: 12 },
    silver: { name: "Silver", kind: "ore", gold: 10000, motes: { chaos: 6, scouring: 2 }, out: 3, value: 140 },
    sulphus: { name: "Sulphus", kind: "ore", gold: 30000, motes: { exalted: 6, chaos: 2 }, out: 2, value: 520 },
    trenitite: { name: "Trenitite", kind: "ore", gold: 80000, motes: { twisting: 5 }, out: 2, value: 1200 },
    wheat: { name: "Wheat", kind: "crop", gold: 1500, out: 4, value: 5 },
    corn: { name: "Corn", kind: "crop", gold: 5000, out: 4, value: 15 },
    slimgourd: { name: "Slimgourds", kind: "crop", gold: 15000, out: 3, value: 50 }
};
const ORES = Object.keys(COMPANY_GOODS).filter(key => COMPANY_GOODS[key].kind === "ore"),
    CROPS = Object.keys(COMPANY_GOODS).filter(key => COMPANY_GOODS[key].kind === "crop");
// Disenchanters' Shack: one item per cycle at Rajan's Break Down yield. It pays to identify unidentified items first.
const SHACK_SLOTS = 24, SHACK_GOLD = 200;
// Motehouse: Motes up to Holy can be deposited. Each cycle takes one batch of the next deposited Mote (in turn)
// and rolls one higher Mote. On average it loses value (by how rare each Mote drops), with small chances at the top Motes.
const FORMATION_GOLD = 3000,
    FORMATION = {
        transmute: { batch: 60, out: { chaos: 70, scouring: 25, exalted: 5 } },
        alteration: { batch: 30, out: { chaos: 70, scouring: 25, exalted: 5 } },
        binding: { batch: 14, out: { chaos: 50, scouring: 35, exalted: 15 } },
        chaos: { batch: 18, out: { exalted: 70, twisting: 28, divine: 2 } },
        scouring: { batch: 12, out: { exalted: 50, twisting: 42, annulment: 6, divine: 2 } },
        exalted: { batch: 12, out: { twisting: 70, annulment: 20, divine: 8, sacred: 1.5, dominance: .5 } },
        twisting: { batch: 30, out: { annulment: 72, divine: 20, sacred: 6, dominance: 2 } },
        annulment: { batch: 12, out: { divine: 70, sacred: 25, dominance: 5 } },
        divine: { batch: 6, out: { sacred: 85, dominance: 15 } }
    };
// Port: three ships (berths cost SHIP_BERTH_COST), up to SHIP_CREW traders each. A voyage's danger grows with the
// destination and the cargo's value, and its crew's Trade ranks lower it. Its return is the cargo's value
// (preferred goods count in full, others half) × the destination × crew: mostly Motes, the rest as gear and treasures.
// The hold keeps up to HOLD_ITEMS Rares and every Unique; Normal and Magic gear (and Rares past the limit) is sold.
const SHIP_BERTH_COST = [0, 200000, 1000000], SHIP_CREW = 4, HOLD_ITEMS = 60;
const TRADE_DESTINATIONS = {
    jakaqani: { name: "Jakaqani", hours: 1, fee: 2000, mult: .6, danger: .05, riskScale: 2000, cargo: [0, 60], prefers: ["copper", "cobalt", "wheat", "corn"],
        motes: ["transmute", "alteration", "binding", "chaos"], slots: ["armor", "helmet", "gloves", "boots", "offhand"], rarity: { Normal: 30, Magic: 50, Rare: 20 }, itemValue: 150, unique: .005, treasures: [],
        blurb: "Small markets that take low to medium loads. Equipment and lesser Motes, very few Uniques. Start here." },
    jiiran: { name: "The Jiiran", hours: 2, fee: 10000, mult: .8, danger: .15, riskScale: 20000, cargo: [30, 200], prefers: ["cobalt", "silver", "sulphus", "corn", "slimgourd"],
        motes: ["chaos", "scouring", "exalted", "twisting"], slots: ["weapon", "weapon", "armor", "helmet", "gloves", "boots", "offhand"], rarity: { Magic: 30, Rare: 70 }, itemValue: 600, unique: .03, treasures: ["relicBox"],
        blurb: "Medium to high loads. Weapons, equipment, Motes and Uniques." },
    tarnoan: { name: "Tarnoan Empire", hours: 4, fee: 40000, mult: 1, danger: .3, riskScale: 150000, cargo: [100, 500], prefers: ["silver", "sulphus", "trenitite", "wheat", "slimgourd"],
        motes: ["exalted", "twisting", "annulment", "divine", "sacred"], slots: ["ring", "amulet", "belt", "heirloom"], rarity: { Rare: 100 }, itemValue: 2000, unique: .08, treasures: ["motebag", "motehoard", "preservedRelicCase", "tarnoansCoinbag"],
        blurb: "Takes only high loads, at the most risk. Better Motes, Motebags and Motehoards, jewellery and Heirlooms, the most Uniques and treasures." }
};
const TRADE_MOTE_VALUE = { transmute: 1, alteration: 2, binding: 6, chaos: 30, scouring: 90, exalted: 150, twisting: 450, annulment: 1500, divine: 12000, sacred: 25000 },
    TRADE_TREASURE_VALUE = { relicBox: 400, motebag: 1500, preservedRelicCase: 3000, tarnoansCoinbag: 4000, motehoard: 4000 };
// Expeditionary Mapping Device: up to three mappers run your maps one after another, MAPPER_RUN_MINUTES each. It holds
// DEVICE_SLOTS maps (queued, running, or finished with their own loot hold) and pauses itself when a mapper dies. Their fail chance
// is MAPPER_FAIL × the tier's need over their power (ranks and gear item level), never under 1%. A failure wounds
// mappers (each wound: −5% damage and defences; the third removes them, gear and all) and keeps only part of the loot.
const MAPPER_RUN_MINUTES = 30, DEVICE_SLOTS = 10, MAPPER_FAIL = .12, MAPPER_MIN_FAIL = .01, MAPPER_WOUND = .05, MAPPER_MAX_WOUNDS = 3,
    MAPPER_EXTRA_RARITY = 20, // % Item Rarity for each mapper beyond the first
    MAPPER_LOOT_ITEMS = 60,
    MAPPER_GEAR_SLOTS = ["weapon", "offhand", "armor", "helmet", "gloves", "boots", "belt", "ring", "ring2", "amulet"],
    mapperNeed = tier => 45 + 15 * tier;
// A mapper's small passive tree: three lines of three nodes. Points: Mapping rank + 1 per MAPPER_MAPS_PER_POINT maps.
const MAPPER_TREE = {
    survival: { name: "Survival", text: "+10% mapping power", power: .1 },
    plunder: { name: "Plunder", text: "+10% Item Quantity", quantity: 10 },
    fortune: { name: "Fortune", text: "+15% Item Rarity", rarity: 15 }
}, MAPPER_TREE_DEPTH = 3, MAPPER_MAPS_PER_POINT = 10;

const companyKey = (mode = gameMode) => `gravewake-${mode === "standard" ? "" : `${mode}-`}expedition-company`;
const COMPANY_TAB = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
let companyStorageKey = companyKey("standard"), // the key the live town reads and writes (set per game mode on load)
    company = null, // the live town (null before it's founded or while no character is loaded)
    companyLocked = false, // another browser tab runs the town
    companyBest = { level: 0, tier: 0 }, // best character level and open map tier in this mode
    companyStepAt = 0,
    companyView = "hiring",
    companyAdvice = null, // the Advisor's tips while shown
    companyPick = null; // { kind, ... } a pending choice in the window (mapper gear slot)

const weightedPick = weights => {
    const entries = Array.isArray(weights) ? weights.map((w, i) => [i, w]) : Object.entries(weights),
        total = entries.reduce((sum, [, w]) => sum + w, 0);
    let pick = Math.random() * total;
    return (entries.find(([, w]) => (pick -= w) < 0) || entries[entries.length - 1])[0]
};
const companyBoost = () => 1 + COMPANY_RANK_BOOST * Math.max(0, (company?.rank || 1) - 1);
const employeeRank = (employee, type) => employee?.expertise.find(entry => entry.type === type)?.rank ?? -1;
const workersAt = building => company ? company.employees.filter(employee => employee.job === building) : [];
const expertiseOpen = type => Boolean(company?.unlocked.includes(type));
const buildingOpen = key => expertiseOpen(COMPANY_BUILDINGS[key].expertise) && (key !== "device" || companyBest.tier >= MAX_MAP_TIER);
const hirePrice = employee => Math.round((HIRE_BASE + HIRE_PER_POINT * employee.expertise.reduce((sum, entry) => sum + EXPERTISE[entry.type].price * RANK_PRICE[entry.rank], 0)) / 100) * 100;
const wagePerHour = employee => Math.round(hirePrice(employee) * WAGE_RATE[company?.rank || 1]);
const cyclesPerHour = rank => WORK_CYCLES_PER_HOUR * RANK_SPEED[rank] * companyBoost();
const isMapper = employee => employeeRank(employee, "mapping") >= 0;

// ----- Storage -----
function defaultCompany() {
    return {
        format: COMPANY_FORMAT, rank: 1, unlocked: ["mining", "farming"], employees: [], candidates: [], nextUid: 1,
        buildings: Object.fromEntries(Object.keys(COMPANY_BUILDINGS).map(key => [key, { on: true }])),
        goods: Object.fromEntries(Object.keys(COMPANY_GOODS).map(key => [key, 0])),
        mine: { good: "copper" }, farm: { good: "wheat" },
        shack: { items: [], out: {} },
        motehouse: { stock: {}, out: {}, turn: 0 },
        ships: [{ open: true }, { open: false }, { open: false }].map(ship => ({ ...ship, dest: "jakaqani", cargo: {}, voyage: null })),
        hold: { items: [], motes: {}, treasures: {}, gold: 0 },
        device: { queue: [], run: null, loots: [], paused: false },
        reserve: 0, ledger: [], best: { level: 0, tier: 0 }, saveId: null, lastTick: Date.now(), owner: null
    }
}

function readCompanyRecord() {
    try {
        const text = localStorage.getItem(companyStorageKey);
        if (text === null) return null;
        const record = JSON.parse(text);
        return record && typeof record === "object" && !Array.isArray(record) ? record : undefined
    } catch { return undefined } // undefined: unreadable or no storage
}

// Item ids are handed out from this save's itemId each time the town loads, so they never clash.
function companyItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw.slot === "map" ? normalizeMapItem({ ...raw, id: 0 }) : normalizeItem({ ...raw, id: 0 }, toNumber(raw.itemLevel, 1));
    if (item) item.id = itemId++;
    return item
}
const companyItems = list => (Array.isArray(list) ? list : []).map(companyItem).filter(Boolean);
// Uniques never count against a hold's item limit and are never sold for room.
const unsoldCount = items => items.filter(item => item.rarity !== "Unique").length;
const capItems = (items, cap) => { let room = cap; return items.filter(item => item.rarity === "Unique" || room-- > 0) };
const countMap = (raw, keys) => Object.fromEntries(keys.map(key => [key, Math.max(0, toNumber(raw?.[key], 0))]).filter(([, n]) => n > 0));

function normalizeEmployee(raw, seen) {
    if (!raw || typeof raw !== "object") return null;
    const expertise = (Array.isArray(raw.expertise) ? raw.expertise : []).filter(entry => EXPERTISE[entry?.type] && !seen.has(entry.type) && seen.add(entry.type))
        .map(entry => ({ type: entry.type, rank: clamp(Math.floor(toNumber(entry.rank, 0)), 0, EXPERTISE_RANKS.length - 1) })).slice(0, 3);
    seen.clear();
    if (!expertise.length) return null;
    const employee = { uid: Math.floor(toNumber(raw.uid, 0)), name: String(raw.name || "Settler").slice(0, 40), expertise, job: COMPANY_BUILDINGS[raw.job] ? raw.job : null, progress: clamp(toNumber(raw.progress, 0), 0, 1) };
    if (employee.job && employeeRank(employee, COMPANY_BUILDINGS[employee.job].expertise) < 0) employee.job = null;
    if (employee.job === "port") employee.ship = clamp(Math.floor(toNumber(raw.ship, 0)), 0, 2);
    if (isMapper(employee)) {
        const m = raw.mapper && typeof raw.mapper === "object" ? raw.mapper : {};
        employee.mapper = {
            classKey: classes[m.classKey] ? m.classKey : "marauder", skill: skills[m.skill] ? m.skill : null,
            tree: Object.fromEntries(Object.keys(MAPPER_TREE).map(key => [key, clamp(Math.floor(toNumber(m.tree?.[key], 0)), 0, MAPPER_TREE_DEPTH)])),
            gear: Object.fromEntries(MAPPER_GEAR_SLOTS.map(slot => [slot, companyItem(m.gear?.[slot])]).filter(([slot, item]) => item && !isMapItem(item) && slotFits(item, slot))),
            maps: Math.max(0, Math.floor(toNumber(m.maps, 0))), wounds: clamp(Math.floor(toNumber(m.wounds, 0)), 0, MAPPER_MAX_WOUNDS - 1)
        };
        if (!employee.mapper.skill) employee.mapper.skill = randomClassSkill(employee.mapper.classKey);
        trimMapperTree(employee)
    }
    return employee
}

function normalizeCompany(raw) {
    const c = defaultCompany(), seen = new Set();
    c.rank = clamp(Math.floor(toNumber(raw.rank, 1)), 1, COMPANY_MAX_RANK);
    c.unlocked = [...new Set(["mining", "farming", ...(Array.isArray(raw.unlocked) ? raw.unlocked : []).filter(type => EXPERTISE[type])])];
    c.employees = (Array.isArray(raw.employees) ? raw.employees : []).map(entry => normalizeEmployee(entry, seen)).filter(Boolean).slice(0, ROSTER_LIMIT);
    c.candidates = (Array.isArray(raw.candidates) ? raw.candidates : []).map(entry => normalizeEmployee({ ...entry, job: null }, seen)).filter(Boolean).slice(0, HIRE_CHOICES);
    c.nextUid = Math.max(1, Math.floor(toNumber(raw.nextUid, 1)), ...c.employees.map(e => e.uid + 1), ...c.candidates.map(e => e.uid + 1));
    [...c.employees, ...c.candidates].forEach(e => { if (!e.uid) e.uid = c.nextUid++ });
    Object.keys(c.buildings).forEach(key => c.buildings[key].on = raw.buildings?.[key]?.on !== false);
    c.goods = { ...c.goods, ...countMap(raw.goods, Object.keys(COMPANY_GOODS)) };
    if (ORES.includes(raw.mine?.good)) c.mine.good = raw.mine.good;
    if (CROPS.includes(raw.farm?.good)) c.farm.good = raw.farm.good;
    c.shack = { items: companyItems(raw.shack?.items).filter(item => !isMapItem(item)).slice(0, SHACK_SLOTS), out: countMap(raw.shack?.out, [...CURRENCY_KEYS, "relicShard"]) };
    c.motehouse = { stock: countMap(raw.motehouse?.stock, Object.keys(FORMATION)), out: countMap(raw.motehouse?.out, CURRENCY_KEYS), turn: Math.max(0, Math.floor(toNumber(raw.motehouse?.turn, 0))) };
    c.ships = c.ships.map((ship, i) => {
        const saved = raw.ships?.[i] || {}, voyage = saved.voyage;
        return {
            open: i === 0 || saved.open === true, dest: TRADE_DESTINATIONS[saved.dest] ? saved.dest : "jakaqani", cargo: countMap(saved.cargo, Object.keys(COMPANY_GOODS)),
            voyage: voyage && TRADE_DESTINATIONS[voyage.dest] ? { dest: voyage.dest, cargo: countMap(voyage.cargo, Object.keys(COMPANY_GOODS)), left: Math.max(0, toNumber(voyage.left, 0)), crew: Math.max(1, Math.floor(toNumber(voyage.crew, 1))), crewIds: (Array.isArray(voyage.crewIds) ? voyage.crewIds : []).map(Number) } : null
        }
    });
    c.hold = { items: capItems(companyItems(raw.hold?.items), HOLD_ITEMS), motes: countMap(raw.hold?.motes, CURRENCY_KEYS), treasures: countMap(raw.hold?.treasures, Object.keys(treasureDefs)), gold: Math.max(0, Math.floor(toNumber(raw.hold?.gold, 0))) };
    const run = raw.device?.run,
        normalizeLoot = loot => loot && typeof loot === "object" ? { name: String(loot.name || "Map"), failed: Boolean(loot.failed), items: capItems(companyItems(loot.items), MAPPER_LOOT_ITEMS), motes: countMap(loot.motes, CURRENCY_KEYS), gold: Math.max(0, Math.floor(toNumber(loot.gold, 0))) } : null;
    c.device = {
        queue: companyItems(raw.device?.queue).filter(isMapItem),
        run: run && run.map ? { map: companyItem(run.map), left: Math.max(0, toNumber(run.left, 0)), mappers: (Array.isArray(run.mappers) ? run.mappers : []).map(Number) } : null,
        loots: [...(Array.isArray(raw.device?.loots) ? raw.device.loots : []), raw.device?.loot].map(normalizeLoot).filter(Boolean), // .loot: saves before the queue
        paused: raw.device?.paused === true
    };
    if (c.device.run && !c.device.run.map) c.device.run = null;
    c.device.queue = c.device.queue.slice(0, Math.max(0, DEVICE_SLOTS - c.device.loots.length - (c.device.run ? 1 : 0)));
    c.reserve = Math.max(0, Math.floor(toNumber(raw.reserve, 0)));
    c.name = typeof raw.name === "string" ? raw.name.trim().slice(0, SETTLEMENT_NAME_MAX) : ""; // saves before renaming have none
    c.ledger = (Array.isArray(raw.ledger) ? raw.ledger : []).filter(entry => typeof entry?.text === "string").slice(0, COMPANY_LEDGER_SIZE);
    c.best = { level: Math.max(0, toNumber(raw.best?.level, 0)), tier: Math.max(0, toNumber(raw.best?.tier, 0)) };
    c.saveId = typeof raw.saveId === "string" ? raw.saveId : null;
    c.lastTick = toNumber(raw.lastTick, Date.now());
    c.owner = raw.owner && typeof raw.owner === "object" ? raw.owner : null;
    return c
}

// Writes the town (never while another tab runs it). saveCharacter also quick-saves the character, so what the
// town spent or handed over can't be undone by reloading an older save.
function writeCompany(saveCharacter = false) {
    if (!company || companyLocked) return false;
    company.owner = { tab: COMPANY_TAB, at: Date.now() };
    try {
        localStorage.setItem(companyStorageKey, JSON.stringify({ ...company, gameVersion: GAME_VERSION, savedAt: new Date().toISOString() }))
    } catch {
        notice("The Expedition Company couldn't be saved: browser storage is unavailable or full.");
        return false
    }
    if (saveCharacter && player) saveGame(true);
    return true
}

// Stamps the time and frees the town for another tab (the town stays loaded here).
function releaseCompany() {
    if (!company || companyLocked) return;
    company.lastTick = Date.now();
    if (!writeCompany()) return;
    try {
        const raw = JSON.parse(localStorage.getItem(companyStorageKey));
        raw.owner = null;
        localStorage.setItem(companyStorageKey, JSON.stringify(raw))
    } catch {}
}

// The best level and map tier any character of this mode has reached (scans the saves once per load).
function refreshCompanyBest() {
    companyBest = { level: player?.level || 0, tier: player?.labyrinth.frontier > 1 || player?.labyrinth.bossesDefeated.length ? player.labyrinth.frontier : 0 };
    listSavedGames().forEach(record => {
        const p = record.state.player;
        companyBest.level = Math.max(companyBest.level, toNumber(p.level, 0));
        const lab = p.labyrinth;
        if (lab && (toNumber(lab.frontier, 1) > 1 || lab.bossesDefeated?.length)) companyBest.tier = Math.max(companyBest.tier, toNumber(lab.frontier, 0))
    });
    if (company) companyBest = { level: Math.max(companyBest.level, company.best.level), tier: Math.max(companyBest.tier, company.best.tier) }
}

function noteCompanyBest() {
    if (!player) return;
    companyBest.level = Math.max(companyBest.level, player.level);
    if (player.labyrinth.frontier > 1 || player.labyrinth.bossesDefeated.length) companyBest.tier = Math.max(companyBest.tier, player.labyrinth.frontier);
    if (company) company.best = { ...companyBest }
}

// A character was loaded or started: read the town, take it over unless another tab runs it, and catch up.
// Only the character the town last ran for gets the time away (up to COMPANY_OFFLINE_HOURS); a swap pauses it.
function resumeCompany() {
    releaseCompany(); // the town of the character loaded before (maybe another game mode's)
    companyStorageKey = companyKey();
    company = null;
    companyLocked = false;
    companyAdvice = null;
    companyPick = null;
    player.saveId ||= `slot-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const record = readCompanyRecord();
    refreshCompanyBest();
    if (!record) return;
    company = normalizeCompany(record);
    refreshCompanyBest();
    if (company.owner && company.owner.tab !== COMPANY_TAB && Date.now() - toNumber(company.owner.at, 0) < COMPANY_LOCK_MS) {
        companyLocked = true;
        return
    }
    const away = Math.max(0, Date.now() - company.lastTick),
        credit = company.saveId === player.saveId ? Math.min(away, COMPANY_OFFLINE_HOURS * 3600000) : 0;
    company.saveId = player.saveId;
    company.lastTick = Date.now();
    noteCompanyBest();
    if (credit >= 60000) {
        const summary = runCompany(credit);
        if (summary) notice(`While you were away (${formatDuration(credit)}), the Expedition Company ${summary}.`)
    }
    companyStepAt = Date.now();
    writeCompany(credit >= 60000)
}

// Leaving the character (main menu, Hardcore death): stamp the time and let another tab or character take over.
function pauseCompany() {
    releaseCompany();
    company = null;
    companyLocked = false
}

function formatDuration(ms) {
    const minutes = Math.round(ms / 60000), h = Math.floor(minutes / 60), m = minutes % 60;
    return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`
}

// Called every heartbeat: the town works every COMPANY_STEP_MS (more often while its window is open).
function companyHeartbeat() {
    if (!player) return;
    if (!company && !companyLocked) return;
    const open = !el("companyModal").hidden, now = Date.now();
    if (now - companyStepAt < (open ? COMPANY_OPEN_STEP_MS : COMPANY_STEP_MS)) return;
    companyStepAt = now;
    if (companyLocked) {
        const record = readCompanyRecord();
        if (record && !(record.owner && record.owner.tab !== COMPANY_TAB && now - toNumber(record.owner.at, 0) < COMPANY_LOCK_MS)) resumeCompany();
        return renderCompany()
    }
    stepCompany()
}

// Runs the town up to now and saves it (with the character if it spent or gave anything).
function stepCompany() {
    if (!company || companyLocked) return;
    const now = Date.now(), elapsed = Math.max(0, Math.min(now - company.lastTick, COMPANY_OFFLINE_HOURS * 3600000));
    company.lastTick = now;
    noteCompanyBest();
    const before = player.gold + CURRENCY_KEYS.reduce((sum, key) => sum + player.currencies[key], 0);
    runCompany(elapsed);
    writeCompany(before !== player.gold + CURRENCY_KEYS.reduce((sum, key) => sum + player.currencies[key], 0));
    renderCompany()
}

function companyLog(text) {
    company.ledger.unshift({ text, at: Date.now() });
    company.ledger.length = Math.min(company.ledger.length, COMPANY_LEDGER_SIZE)
}

// ----- Work -----
// Runs `ms` of town time. Returns a short summary of what happened ("" if nothing), for the catch-up notice.
function runCompany(ms) {
    const hours = ms / 3600000, tally = { gold: 0, made: {}, broken: 0, formed: 0, ships: 0, maps: 0 };
    if (hours <= 0) return "";
    const goldBefore = company.reserve;
    // Mine and Farm: each worker's cycles turn the building's recipe into goods.
    [["mine", "mining"], ["farm", "farming"]].forEach(([key, type]) => {
        const good = COMPANY_GOODS[company[key].good];
        workCycles(key, type, hours, (employee, rank) => {
            if (!canAffordCycle(employee, good.gold, good.motes)) return false;
            payCycle(employee, good.gold, good.motes);
            const n = good.out * RANK_QUANTITY[rank] * companyBoost();
            company.goods[company[key].good] += n;
            tally.made[company[key].good] = (tally.made[company[key].good] || 0) + n;
            return true
        })
    });
    // Disenchanters' Shack: one item a cycle, identified first if need be, broken down like Rajan does.
    workCycles("shack", "disenchanting", hours, employee => {
        const item = company.shack.items[0];
        if (!item) return false;
        const gold = shackCost(item);
        if (!canAffordCycle(employee, gold)) return false;
        payCycle(employee, gold);
        company.shack.items.shift();
        if (item.unidentified) { item.mods = item.unidentified.mods; delete item.unidentified }
        Object.entries(breakdownYield(item)).forEach(([key, n]) => company.shack.out[key] = (company.shack.out[key] || 0) + n);
        tally.broken++;
        return true
    });
    // Motehouse: the deposited Motes take turns, one batch a cycle.
    workCycles("motehouse", "formation", hours, employee => {
        const order = Object.keys(FORMATION).filter(key => (company.motehouse.stock[key] || 0) >= FORMATION[key].batch);
        if (!order.length || !canAffordCycle(employee, FORMATION_GOLD)) return false;
        const type = order[company.motehouse.turn++ % order.length], recipe = FORMATION[type];
        payCycle(employee, FORMATION_GOLD);
        company.motehouse.stock[type] -= recipe.batch;
        if (!company.motehouse.stock[type]) delete company.motehouse.stock[type];
        const made = weightedPick(recipe.out);
        company.motehouse.out[made] = (company.motehouse.out[made] || 0) + 1;
        if (["divine", "sacred", "dominance"].includes(made)) companyLog(`The Motehouse formed ${withArticle(currencyNames[made])}!`);
        tally.formed++;
        return true
    });
    // Ships at sea and the mappers' map count down; arrivals are settled now.
    company.ships.forEach((ship, i) => {
        if (!ship.voyage) return;
        ship.voyage.left -= ms;
        if (ship.voyage.left <= 0) { landShip(i); tally.ships++ }
    });
    tally.maps = runDevice(ms);
    tally.gold = goldBefore - company.reserve;
    const madeText = Object.entries(tally.made).filter(([, n]) => n >= 1).map(([key, n]) => `${Math.floor(n)} ${COMPANY_GOODS[key].name}`),
        parts = [tally.gold > 0 && `spent ${tally.gold.toLocaleString()} gold of its reserves`, madeText.length && `made ${madeText.join(", ")}`, tally.broken && `broke down ${tally.broken} item${tally.broken === 1 ? "" : "s"}`,
            tally.formed && `formed ${tally.formed} Mote${tally.formed === 1 ? "" : "s"}`, tally.ships && `brought ${tally.ships} ship${tally.ships === 1 ? "" : "s"} home`, tally.maps && `finished ${tally.maps === 1 ? "a map" : `${tally.maps} maps`}`].filter(Boolean);
    if (parts.length && hours >= 1 / 60) companyLog(`${formatDuration(ms)} of work: ${parts.join(", ")}.`);
    return parts.join(", ")
}

// Each worker of an active building banks cycles for the time passed and works them while `cycle` succeeds.
// A worker that can't work (nothing to do, no gold in the Town Reserves, or no Motes) waits, unpaid.
function workCycles(key, type, hours, cycle) {
    if (!buildingOpen(key) || !company.buildings[key].on) return;
    workersAt(key).forEach(employee => {
        const rank = employeeRank(employee, type);
        employee.progress += hours * cyclesPerHour(rank);
        while (employee.progress >= 1) {
            if (!cycle(employee, rank)) { employee.progress = Math.min(employee.progress, 1); return }
            employee.progress -= 1
        }
    })
}

// A cycle costs its gold (from the Town Reserves) and Motes (from the character) plus the worker's wage for it.
const cycleWage = employee => wagePerHour(employee) / cyclesPerHour(employeeRank(employee, COMPANY_BUILDINGS[employee.job].expertise));
const canAffordCycle = (employee, gold, motes = {}) => company.reserve >= gold + cycleWage(employee) && Object.entries(motes).every(([key, n]) => player.currencies[key] >= n);
const spendReserve = gold => company.reserve = Math.max(0, company.reserve - Math.round(gold));
function payCycle(employee, gold, motes = {}) {
    spendReserve(gold + cycleWage(employee));
    Object.entries(motes).forEach(([key, n]) => spendCurrency(key, n))
}
const shackCost = item => SHACK_GOLD + (item.unidentified ? identifyCost(item) : 0);
// Wages per hour of a building's staff while it works (Port: crews of ships at sea; Device: during a map).
const buildingWages = key => workersAt(key).reduce((sum, employee) => sum + wagePerHour(employee), 0);

// ----- Settlement name -----
// "Ruins of Yarged" until it's settled, then "Ruins Settlement" or the name the player gave it.
const SETTLEMENT_NAME_MAX = 24;
const settlementName = () => !company ? "Ruins of Yarged" : company.name || "Ruins Settlement";

function renameSettlement() {
    if (!company || companyLocked) return;
    const typed = String(companyInputs.name ?? "").trim().slice(0, SETTLEMENT_NAME_MAX);
    delete companyInputs.name;
    if (typed === company.name) return renderCompany();
    company.name = typed;
    writeCompany();
    renderAll() // the Expedition Map shows the name too
}

// ----- Town Reserves -----
// Sets the reserves to the typed amount: gold moves from the character (as much as it has) or back to it.
function setReserve() {
    const typed = String(companyInputs.reserve ?? "").replace(/[^0-9]/g, "");
    delete companyInputs.reserve;
    if (!typed) return renderCompany();
    stepCompany(); // settle the work done so far at the old reserves
    const want = Number(typed), target = Math.min(want, company.reserve + player.gold), change = target - company.reserve;
    if (want > target) notice(`You have only ${player.gold.toLocaleString()} gold to add, so the reserves hold ${target.toLocaleString()}.`);
    if (!change) return renderCompany();
    if (change > 0) spendGold(change); else player.gold -= change;
    company.reserve += change;
    companyLog(`The Town Reserves ${change > 0 ? `receive ${change.toLocaleString()}` : `return ${(-change).toLocaleString()}`} gold (now ${company.reserve.toLocaleString()}).`);
    writeCompany(true);
    renderAll()
}
// Wages an hour of the staff working now (the reserves' time estimate; the buildings' gold comes on top).
const townCostPerHour = () => company.employees.filter(e => e.job && company.buildings[e.job].on && buildingOpen(e.job)).reduce((sum, e) => sum + wagePerHour(e), 0);

// ----- Founding, Town Rank and expertise -----
const rankRequirementMet = rank => COMPANY_RANKS[rank].level ? companyBest.level >= COMPANY_RANKS[rank].level : companyBest.tier >= COMPANY_RANKS[rank].tier;
const rankRequirementText = rank => COMPANY_RANKS[rank].level ? `a level ${COMPANY_RANKS[rank].level} character` : `Tier ${COMPANY_RANKS[rank].tier} maps open`;

function foundCompany() {
    if (company || companyLocked || !rankRequirementMet(1)) return;
    if (readCompanyRecord() !== null) { resumeCompany(); return renderCompany() } // another tab founded it meanwhile
    if (player.gold < COMPANY_RANKS[1].cost) return notice(`You need ${(COMPANY_RANKS[1].cost - player.gold).toLocaleString()} more gold to found the Expedition Company.`);
    spendGold(COMPANY_RANKS[1].cost);
    company = defaultCompany();
    company.saveId = player.saveId;
    noteCompanyBest();
    fillCandidates();
    companyLog("The Expedition Company raises its banner over the Ruins of Yarged.");
    companyStepAt = Date.now();
    writeCompany(true);
    renderAll()
}

function raiseTownRank() {
    const next = company.rank + 1;
    if (next > COMPANY_MAX_RANK || !rankRequirementMet(next)) return;
    if (player.gold < COMPANY_RANKS[next].cost) return notice(`You need ${(COMPANY_RANKS[next].cost - player.gold).toLocaleString()} more gold for Town Rank ${next}.`);
    stepCompany(); // work done so far is paid at the old rank
    spendGold(COMPANY_RANKS[next].cost);
    company.rank = next;
    companyLog(`The Expedition Company reaches Town Rank ${next}.`);
    writeCompany(true);
    renderAll()
}

function unlockExpertise(type) {
    const def = EXPERTISE[type];
    if (!def || expertiseOpen(type) || company.rank < def.rank) return;
    if (player.gold < def.cost) return notice(`You need ${(def.cost - player.gold).toLocaleString()} more gold to unlock ${def.name}.`);
    spendGold(def.cost);
    company.unlocked.push(type);
    companyLog(`${def.name} is unlocked: the ${COMPANY_BUILDINGS[def.building].name} opens${type === "mapping" && companyBest.tier < MAX_MAP_TIER ? ` once Tier ${MAX_MAP_TIER} maps open` : ""}.`);
    writeCompany(true);
    renderAll()
}

// ----- Hiring Center -----
const randomClassSkill = classKey => {
    const list = Object.keys(skills).filter(key => skillClass(skills[key]) === classKey);
    return list[roll(0, list.length - 1)]
};
const mapperPoints = employee => Math.min(MAPPER_TREE_DEPTH * 3, employeeRank(employee, "mapping") + 1 + Math.floor(employee.mapper.maps / MAPPER_MAPS_PER_POINT));
const mapperSpent = employee => Object.values(employee.mapper.tree).reduce((sum, n) => sum + n, 0);
function trimMapperTree(employee) {
    const keys = Object.keys(MAPPER_TREE).reverse();
    while (mapperSpent(employee) > mapperPoints(employee)) employee.mapper.tree[keys.find(key => employee.mapper.tree[key] > 0)]--
}

function rollEmployee() {
    const weights = { ...HIRE_WEIGHTS[company.rank] }, count = Number(weightedPick(HIRE_EXPERTISE_COUNT)) + 1, expertise = [];
    for (let i = 0; i < count; i++) {
        const type = weightedPick(weights);
        delete weights[type];
        expertise.push({ type, rank: Number(weightedPick(HIRE_RANK_WEIGHTS[company.rank])) })
    }
    expertise.sort((a, b) => b.rank - a.rank);
    const taken = new Set([...company.employees, ...company.candidates].map(e => e.name)),
        names = EMPLOYEE_NAMES.filter(name => !taken.has(name)),
        employee = { uid: company.nextUid++, name: (names.length ? names : EMPLOYEE_NAMES)[roll(0, (names.length ? names : EMPLOYEE_NAMES).length - 1)], expertise, job: null, progress: 0 };
    if (isMapper(employee)) {
        const classKey = Object.keys(classes)[roll(0, Object.keys(classes).length - 1)];
        employee.mapper = { classKey, skill: randomClassSkill(classKey), tree: { survival: 0, plunder: 0, fortune: 0 }, gear: {}, maps: 0, wounds: 0 }
    }
    return employee
}

function fillCandidates() { while (company.candidates.length < HIRE_CHOICES) company.candidates.push(rollEmployee()) }

// High Tier: at least one candidate has an expertise at rank II or better.
function rerollCandidates(high) {
    const cost = high ? HIGH_REROLL_COST : REROLL_COST;
    if (player.gold < cost) return notice(`You need ${(cost - player.gold).toLocaleString()} more gold to reroll the candidates.`);
    spendGold(cost);
    company.candidates = [];
    fillCandidates();
    if (high && !company.candidates.some(e => e.expertise.some(entry => entry.rank >= 1))) company.candidates[roll(0, HIRE_CHOICES - 1)].expertise[0].rank = 1 + Number(weightedPick(HIRE_RANK_WEIGHTS[company.rank].slice(1)));
    writeCompany(true);
    renderCompany()
}

function hireCandidate(uid) {
    const employee = company.candidates.find(e => e.uid === uid);
    if (!employee) return;
    if (company.employees.length >= ROSTER_LIMIT) return notice(`Your roster is full (${ROSTER_LIMIT}). Dismiss someone first.`);
    if (player.gold < hirePrice(employee)) return notice(`You need ${(hirePrice(employee) - player.gold).toLocaleString()} more gold to hire ${employee.name}.`);
    spendGold(hirePrice(employee));
    company.candidates = company.candidates.filter(e => e !== employee);
    company.employees.push(employee);
    companyLog(`${employee.name} joins the company (${expertiseText(employee)}).`);
    writeCompany(true);
    renderAll()
}

// Busy: at sea, or mapping. Their job can't change until they're back.
const employeeBusy = employee => (employee.job === "port" && company.ships[employee.ship]?.voyage?.crewIds.includes(employee.uid)) || (employee.job === "device" && company.device.run?.mappers.includes(employee.uid));

function dismissEmployee(uid) {
    const employee = company.employees.find(e => e.uid === uid);
    if (!employee || employeeBusy(employee)) return;
    const gear = Object.values(employee.mapper?.gear || {});
    if (gear.length && packCount() + gear.length > INVENTORY_LIMIT) return notice(`Make room for ${employee.name}'s ${gear.length} piece${gear.length === 1 ? "" : "s"} of gear in your Inventory first.`);
    if (!confirmTwice(`dismiss-${uid}`)) return;
    player.inventory.push(...gear);
    company.employees = company.employees.filter(e => e !== employee);
    companyLog(`${employee.name} leaves the company.`);
    writeCompany(true);
    renderAll()
}

// Where an employee can work: Idle, or a building of one of their expertises with a free slot ("port:N" for ship N).
function jobOptions(employee) {
    const options = [["", "Idle"]];
    Object.entries(COMPANY_BUILDINGS).forEach(([key, def]) => {
        if (employeeRank(employee, def.expertise) < 0 || !buildingOpen(key)) return;
        const rank = EXPERTISE_RANKS[employeeRank(employee, def.expertise)];
        if (key === "port") company.ships.forEach((ship, i) => {
            const crew = workersAt("port").filter(e => e.ship === i);
            if (ship.open && !ship.voyage && (crew.length < SHIP_CREW || crew.includes(employee))) options.push([`port:${i}`, `Port · Ship ${i + 1} (Trade ${rank})`])
        });
        else if (workersAt(key).length < def.slots || employee.job === key) options.push([key, `${def.name} (${EXPERTISE[def.expertise].name} ${rank})`])
    });
    return options
}

function assignJob(uid, value) {
    const employee = company.employees.find(e => e.uid === uid);
    if (!employee || employeeBusy(employee)) return renderCompany();
    const [job, ship] = value.split(":");
    if (value && !jobOptions(employee).some(([key]) => key === value)) return renderCompany();
    stepCompany(); // settle the work done at the old job first
    employee.job = job || null;
    employee.progress = 0;
    if (job === "port") employee.ship = Number(ship); else delete employee.ship;
    writeCompany();
    renderCompany()
}

function toggleBuilding(key) {
    if (!company.buildings[key]) return;
    stepCompany();
    company.buildings[key].on = !company.buildings[key].on;
    writeCompany();
    renderCompany()
}

function enableAllBuildings() {
    stepCompany();
    Object.values(company.buildings).forEach(building => building.on = true);
    writeCompany();
    renderCompany()
}

function setRecipe(key, good) {
    if (!["mine", "farm"].includes(key) || COMPANY_GOODS[good]?.kind !== (key === "mine" ? "ore" : "crop") || company.rank < goodRank(good)) return;
    stepCompany();
    company[key].good = good;
    writeCompany();
    renderCompany()
}
// Richer ores and crops open with Town Rank: the first two of each at Rank 1, then one or two a rank.
const goodRank = good => ({ copper: 1, cobalt: 1, silver: 2, sulphus: 2, trenitite: 3, wheat: 1, corn: 1, slimgourd: 2 })[good];

// ----- Shared helpers for collected Motes, Relic Shards and treasures -----
function giveMotes(counts) {
    Object.entries(counts).forEach(([key, n]) => {
        if (key === "relicShard") return;
        player.currencies[key] += n;
        player.lifetime.currencyFound[key] += n
    });
    if (counts.relicShard) {
        player.relicShards += counts.relicShard;
        const cases = Math.floor(player.relicShards / RELIC_SHARDS_PER_CASE);
        player.relicShards %= RELIC_SHARDS_PER_CASE;
        if (cases) {
            player.treasures.mendedRelicCase = (player.treasures.mendedRelicCase || 0) + cases;
            notice(`Your Relic Shards fuse into ${cases === 1 ? "a Mended Relic Case" : `${cases} Mended Relic Cases`}. Right-click it in your Inventory to open.`)
        }
    }
}
const countsText = counts => Object.entries(counts).filter(([, n]) => n > 0).map(([key, n]) => `${formatCount(n)} ${key === "relicShard" ? "Relic Shard" : currencyNames[key] || treasureDefs[key]?.name}${n === 1 ? "" : "s"}`).join(", ");

// ----- Disenchanters' Shack -----
// The loot filter's "Send ignored drops to the Disenchanters' Shack" option (and bag-full drops) land here.
function sendToShack(item) {
    if (!company || companyLocked || isMapItem(item) || !buildingOpen("shack") || company.shack.items.length >= SHACK_SLOTS) return false;
    company.shack.items.push(item);
    return true
}

function depositToShack(ids) {
    if (!buildingOpen("shack")) return;
    const items = ids.map(id => player.inventory.find(item => item.id === id)).filter(item => item && !item.locked && !equippedSlotForItem(item)),
        room = SHACK_SLOTS - company.shack.items.length;
    if (!room) return notice(`The Disenchanters' Shack is full (${SHACK_SLOTS}).`);
    const moved = items.slice(0, room);
    player.inventory = player.inventory.filter(item => !moved.includes(item));
    company.shack.items.push(...moved);
    if (items.length > room) notice(`The Disenchanters' Shack had room for ${room} of them.`);
    invalidateStats();
    writeCompany(true);
    renderAll()
}

function takeFromShack(id) {
    const item = company.shack.items.find(entry => entry.id === id);
    if (!item) return;
    if (packCount() >= INVENTORY_LIMIT) return notice("Your Inventory is full.");
    company.shack.items = company.shack.items.filter(entry => entry !== item);
    player.inventory.push(item);
    writeCompany(true);
    renderAll()
}

function collectOutput(key) {
    const box = company[key];
    if (!Object.keys(box.out).length) return;
    notice(`You collect ${countsText(box.out)} from the ${COMPANY_BUILDINGS[key].name}.`);
    giveMotes(box.out);
    box.out = {};
    writeCompany(true);
    renderAll()
}

// ----- Motehouse -----
const companyInputs = {}; // typed amounts (Motehouse deposits, ship cargo), kept across redraws

function depositMotes(type) {
    const n = Math.floor(toNumber(companyInputs[`mote:${type}`], 0));
    if (!FORMATION[type] || n <= 0) return;
    if (player.currencies[type] < n) return notice(`You have only ${formatCount(player.currencies[type])} ${currencyNames[type]}s.`);
    spendCurrency(type, n);
    company.motehouse.stock[type] = (company.motehouse.stock[type] || 0) + n;
    delete companyInputs[`mote:${type}`];
    writeCompany(true);
    renderAll()
}

function withdrawMotes(type) {
    const n = company.motehouse.stock[type];
    if (!n) return;
    player.currencies[type] += n;
    player.lifetime.currencyUsed[type] -= n; // never formed, so never used
    delete company.motehouse.stock[type];
    writeCompany(true);
    renderAll()
}

// ----- Port -----
const shipCrew = i => workersAt("port").filter(e => e.ship === i);
const crewRankAverage = crew => crew.length ? crew.reduce((sum, e) => sum + Math.max(0, employeeRank(e, "trade")), 0) / crew.length : 0;
const cargoUnits = cargo => Object.values(cargo).reduce((sum, n) => sum + n, 0);
const cargoValue = (cargo, dest) => Object.entries(cargo).reduce((sum, [key, n]) => sum + n * COMPANY_GOODS[key].value * (TRADE_DESTINATIONS[dest].prefers.includes(key) ? 1 : .5), 0);
// The cargo typed for ship i (whole units, at most what's in stock).
function shipCargo(i) {
    return Object.fromEntries(Object.keys(COMPANY_GOODS).map(key => [key, clamp(Math.floor(toNumber(companyInputs[`cargo:${i}:${key}`], 0)), 0, Math.floor(company.goods[key]))]).filter(([, n]) => n > 0))
}
// Danger: the destination's, plus the cargo's value against what that market is used to, minus the crew's skill.
function voyageDanger(dest, cargo, crew) {
    const def = TRADE_DESTINATIONS[dest], value = cargoValue(cargo, dest);
    return clamp(def.danger + .3 * value / (value + def.riskScale) - .1 * crewRankAverage(crew) - .03 * Math.max(0, crew.length - 1), .01, .9)
}
const voyageReturn = (dest, cargo, crew) => cargoValue(cargo, dest) * TRADE_DESTINATIONS[dest].mult * (1 + .1 * crewRankAverage(crew)) * companyBoost();
const voyageWages = (dest, crew) => crew.reduce((sum, e) => sum + wagePerHour(e), 0) * TRADE_DESTINATIONS[dest].hours;

function buyBerth(i) {
    const ship = company.ships[i];
    if (!ship || ship.open || !buildingOpen("port")) return;
    if (player.gold < SHIP_BERTH_COST[i]) return notice(`You need ${(SHIP_BERTH_COST[i] - player.gold).toLocaleString()} more gold for the berth.`);
    spendGold(SHIP_BERTH_COST[i]);
    ship.open = true;
    companyLog(`A ship is moored at Berth ${i + 1}.`);
    writeCompany(true);
    renderAll()
}

function setDestination(i, dest) {
    if (!TRADE_DESTINATIONS[dest] || company.ships[i]?.voyage) return;
    company.ships[i].dest = dest;
    writeCompany();
    renderCompany()
}

// Why ship i can't sail now ("" if it can).
function sailBlockedReason(i) {
    const ship = company.ships[i], def = TRADE_DESTINATIONS[ship.dest], crew = shipCrew(i), cargo = shipCargo(i), units = cargoUnits(cargo);
    if (!company.buildings.port.on) return "The Port is turned off";
    if (!crew.length) return "Assign traders to this ship in the Hiring Center";
    if (units < Math.max(1, def.cargo[0]) || units > def.cargo[1]) return `${def.name} takes ${def.cargo[0] ? `${def.cargo[0]}–` : "up to "}${def.cargo[1]} goods`;
    if (company.reserve < def.fee + voyageWages(ship.dest, crew)) return "Not enough gold in the Town Reserves for the harbour fee and wages";
    return ""
}

function sailShip(i) {
    const ship = company.ships[i];
    if (!ship?.open || ship.voyage || sailBlockedReason(i)) return;
    const crew = shipCrew(i), cargo = shipCargo(i), def = TRADE_DESTINATIONS[ship.dest];
    spendReserve(def.fee + voyageWages(ship.dest, crew));
    Object.entries(cargo).forEach(([key, n]) => company.goods[key] -= n);
    ship.voyage = { dest: ship.dest, cargo, left: def.hours * 3600000, crew: crew.length, crewIds: crew.map(e => e.uid) };
    Object.keys(COMPANY_GOODS).forEach(key => delete companyInputs[`cargo:${i}:${key}`]);
    companyLog(`Ship ${i + 1} sails for ${def.name} with ${cargoUnits(cargo)} goods.`);
    writeCompany(true);
    renderAll()
}

// A ship comes home: roll its fate, then fill the hold with Motes, gear and treasures worth its return.
function landShip(i) {
    const ship = company.ships[i], voyage = ship.voyage, def = TRADE_DESTINATIONS[voyage.dest],
        crew = company.employees.filter(e => voyage.crewIds.includes(e.uid)),
        danger = voyageDanger(voyage.dest, voyage.cargo, crew);
    ship.voyage = null;
    if (Math.random() < Math.max(0, danger - .35) * .12) {
        company.employees = company.employees.filter(e => !crew.includes(e));
        ship.open = i === 0; // the first berth is free; the others must be bought again
        companyLog(`Ship ${i + 1} was lost on the way back from ${def.name}, with all ${crew.length} aboard and its cargo.${i ? " Its berth must be bought again." : ""}`);
        return notice(`Ship ${i + 1} was lost at sea with its crew.`)
    }
    codexFlag(`voyage:${voyage.dest}`);
    const notes = [];
    if (Math.random() < danger * .3) {
        const lost = [...crew].sort(() => Math.random() - .5).slice(0, Math.min(crew.length, roll(1, 2)));
        company.employees = company.employees.filter(e => !lost.includes(e));
        notes.push(`${lost.map(e => e.name).join(" and ")} died on the voyage`)
    }
    let value = voyageReturn(voyage.dest, voyage.cargo, crew);
    if (Math.random() < danger * .5) { value *= .35 + Math.random() * .45; notes.push("raiders took part of the payout") }
    else if (Math.random() < .05) { value *= 2; notes.push("the traders struck a lucky deal: double the payout") }
    const got = fillHold(def, value);
    companyLog(`Ship ${i + 1} is back from ${def.name}${got ? `: ${got}` : " empty-handed"}.${notes.length ? ` ${notes.join("; ")}.` : ""}`)
}

// Most of the value as Motes, the rest as gear (and treasures where they're sold). Gear arrives unidentified, at
// your item level; Uniques are always kept, Rares while the hold has room, and the rest is sold. Returns what was added, as text.
function fillHold(def, value) {
    const hold = company.hold, motes = {}, treasures = {};
    let items = 0;
    const share = def.treasures.length ? [.6, .3, .1] : [.7, .3, 0];
    def.motes.forEach(key => {
        const n = rollDropCount(value * share[0] / def.motes.length / TRADE_MOTE_VALUE[key]);
        if (n) motes[key] = n
    });
    for (let budget = value * share[2]; def.treasures.length && budget > 0;) {
        const key = def.treasures[roll(0, def.treasures.length - 1)], cost = TRADE_TREASURE_VALUE[key];
        if (Math.random() < budget / cost) treasures[key] = (treasures[key] || 0) + 1;
        budget -= cost
    }
    const level = vendorItemLevel();
    for (let n = rollDropCount(value * share[1] / def.itemValue); n > 0; n--) {
        const item = unidentify(Math.random() < def.unique ? makeUnique(level, false, { slots: [...new Set(def.slots)], tierFor: unidentifiedTier }) :
            makeItem(def.slots[roll(0, def.slots.length - 1)], weightedPick(def.rarity), level, null, 1, unidentifiedTier));
        if (item.rarity === "Unique" || (item.rarity === "Rare" && unsoldCount(hold.items) < HOLD_ITEMS)) hold.items.push(item);
        else hold.gold += sellValue(item);
        items++
    }
    Object.entries(motes).forEach(([key, n]) => hold.motes[key] = (hold.motes[key] || 0) + n);
    Object.entries(treasures).forEach(([key, n]) => hold.treasures[key] = (hold.treasures[key] || 0) + n);
    return [countsText({ ...motes, ...treasures }), items && `${items} item${items === 1 ? "" : "s"}`].filter(Boolean).join(", ")
}

// ----- Collecting a hold or a map's loot -----
// box: { items, motes, treasures?, gold }. Motes, treasures and gold always come along; the items go
// where `to` says: "pack", "warband" (Hoard), "shack" (Disenchanters' Shack), "sell" or "leave" (discarded).
function collectBox(box, to) {
    const parts = [];
    if (Object.keys(box.motes).length) { parts.push(countsText(box.motes)); giveMotes(box.motes); box.motes = {} }
    if (box.treasures && Object.keys(box.treasures).length) {
        parts.push(countsText(box.treasures));
        Object.entries(box.treasures).forEach(([key, n]) => player.treasures[key] = (player.treasures[key] || 0) + n);
        box.treasures = {}
    }
    let gold = box.gold;
    box.gold = 0;
    const gear = box.items.filter(item => !isMapItem(item)), maps = box.items.filter(isMapItem);
    let moved = [];
    if (to === "pack") {
        let room = INVENTORY_LIMIT - packCount(), mapRoom = MAP_STASH_LIMIT - mapStashCount();
        moved = box.items.filter(item => isMapItem(item) ? mapRoom-- > 0 : room-- > 0);
        moved.forEach(item => (isMapItem(item) ? player.maps : player.inventory).push(item))
    } else if (to === "warband") {
        const state = freshWarband();
        if (state) {
            moved = box.items.filter(item => { const where = chestSpotFor(state, item); if (where) chestPut(state, where, item); return where });
            if (moved.length && !writeWarband(state)) { moved = []; notice("The War Chest couldn't be saved: browser storage is unavailable or full. Nothing was moved.") }
            refreshWarband()
        }
    } else if (to === "shack") {
        moved = gear.slice(0, buildingOpen("shack") ? SHACK_SLOTS - company.shack.items.length : 0);
        company.shack.items.push(...moved)
    } else if (to === "sell") {
        moved = gear;
        gold += gear.reduce((sum, item) => sum + sellValue(item), 0)
    } else if (to === "leave") moved = box.items;
    box.items = box.items.filter(item => !moved.includes(item));
    if (gold) { player.gold += gold; track("goldEarned", gold); parts.push(`${gold.toLocaleString()} gold`) }
    const verb = { pack: "taken to your Inventory", warband: "stored in the War Chest", shack: "sent to the Disenchanters' Shack", sell: "sold", leave: "left behind" }[to];
    if (moved.length) parts.push(`${moved.length} item${moved.length === 1 ? "" : "s"} ${verb}`);
    if (box.items.length && to !== "leave") parts.push(`${box.items.length} left (${to === "sell" || to === "shack" ? (maps.length && to === "sell" ? "maps can't be sold" : "no room") : "no room"})`);
    if (parts.length) notice(`Collected: ${parts.join(", ")}.`);
    writeCompany(true);
    renderAll()
}

function collectHold(to) { collectBox(company.hold, to) }
// arg "index:to": the finished map's hold (by its place in the device) and where its items go.
function collectMapLoot(arg) {
    const [i, to] = arg.split(":"), loot = company.device.loots[Number(i)];
    if (!loot) return;
    if (to === "leave" && loot.items.length && !confirmTwice(`leave-map-loot-${i}`)) return;
    collectBox(loot, to);
    if (!loot.items.length) {
        company.device.loots = company.device.loots.filter(entry => entry !== loot);
        writeCompany();
        renderAll()
    }
}

// ----- Expeditionary Mapping Device -----
let deviceMapPick = null; // the map chosen for the next run (an id in your Map Stash)
const deviceMappers = () => workersAt("device");
const mapperGearLevel = employee => MAPPER_GEAR_SLOTS.reduce((sum, slot) => sum + (employee.mapper.gear[slot]?.itemLevel || 0), 0) / MAPPER_GEAR_SLOTS.length;
const mapperPower = employee => ((employeeRank(employee, "mapping") + 1) * 15 + mapperGearLevel(employee)) * (1 - MAPPER_WOUND * employee.mapper.wounds) * (1 + MAPPER_TREE.survival.power * employee.mapper.tree.survival);
const mapperFailChance = (mappers, tier) => { const power = mappers.reduce((sum, e) => sum + mapperPower(e), 0); return power ? clamp(MAPPER_FAIL * mapperNeed(tier) / power, MAPPER_MIN_FAIL, .95) : .95 };
const mappersBonus = (mappers, key) => mappers.reduce((sum, e) => sum + (MAPPER_TREE[key][key === "plunder" ? "quantity" : "rarity"] || 0) * e.mapper.tree[key], 0);
const deviceMaps = () => sortedMaps().filter(map => !map.bossKey);
const slotFits = (item, slot) => slot === "ring2" ? item.slot === "ring" : slot === "offhand" ? item.slot === "offhand" || (item.slot === "weapon" && item.hands === 1) : item.slot === slot;

const deviceSlotsUsed = () => company.device.queue.length + (company.device.run ? 1 : 0) + company.device.loots.length;
const deviceWages = () => deviceMappers().reduce((sum, e) => sum + wagePerHour(e), 0) * MAPPER_RUN_MINUTES / 60;
function deviceAddBlockedReason() {
    if (deviceSlotsUsed() >= DEVICE_SLOTS) return `The device holds ${DEVICE_SLOTS} maps. Collect a finished map's loot to free a slot`;
    if (!player.maps.some(item => item.id === deviceMapPick && !item.bossKey)) return "Choose a map from your Map Stash";
    return ""
}
// Why the next queued map can't start now ("" if it can).
function deviceStartBlockedReason() {
    if (company.device.run) return "The mappers are out";
    if (!company.device.queue.length) return "No maps are queued";
    if (company.device.paused) return "The device is paused";
    if (!company.buildings.device.on || !buildingOpen("device")) return "The device is turned off";
    if (!deviceMappers().length) return "Assign mappers in the Hiring Center";
    if (company.reserve < deviceWages()) return "Not enough gold in the Town Reserves for the mappers' wages";
    return ""
}

// Pack → the device's queue (the mappers set out at once if they're free).
function queueDeviceMap() {
    if (deviceAddBlockedReason()) return;
    stepCompany();
    const map = player.maps.find(item => item.id === deviceMapPick);
    player.maps = player.maps.filter(item => item !== map);
    if (player.deviceMapId === map.id) player.deviceMapId = null;
    deviceMapPick = null;
    company.device.queue.push(map);
    startNextDeviceMap();
    writeCompany(true);
    renderAll()
}

function unqueueDeviceMap(id) {
    const map = company.device.queue.find(item => item.id === id);
    if (!map) return;
    if (mapStashCount() >= MAP_STASH_LIMIT) return notice("Your Map Stash is full.");
    company.device.queue = company.device.queue.filter(item => item !== map);
    player.maps.push(map);
    writeCompany(true);
    renderAll()
}

// Pausing lets the current map finish but starts no new one (to change the mappers' gear, tree or job).
function toggleDevicePause() {
    stepCompany();
    company.device.paused = !company.device.paused;
    if (!company.device.paused) startNextDeviceMap();
    writeCompany(true);
    renderAll()
}

// Sends the mappers into the next queued map if they can go; returns whether they did.
function startNextDeviceMap() {
    if (deviceStartBlockedReason()) return false;
    const map = company.device.queue.shift();
    spendReserve(deviceWages());
    company.device.run = { map, left: MAPPER_RUN_MINUTES * 60000, mappers: deviceMappers().map(e => e.uid) };
    companyLog(`The mappers set out into ${map.name} (Tier ${map.mapTier}).`);
    return true
}

// Runs `ms` of device time, map after map. Returns how many maps were finished.
function runDevice(ms) {
    let done = 0;
    for (let left = ms; ;) {
        if (!company.device.run && !startNextDeviceMap()) return done;
        const run = company.device.run;
        if (run.left > left) { run.left -= left; return done }
        left -= Math.max(0, run.left);
        finishMapperRun();
        done++
    }
}

// The run's timer is up: roll success or failure (and wounds), then roll its loot, as kills of that map.
function finishMapperRun() {
    const run = company.device.run, map = run.map, tier = map.mapTier,
        mappers = company.employees.filter(e => run.mappers.includes(e.uid) && e.mapper);
    company.device.run = null;
    const failed = Math.random() < mapperFailChance(mappers, tier), notes = [];
    if (failed) {
        const hurt = mappers.filter(() => Math.random() < .5);
        if (!hurt.length && mappers.length) hurt.push(mappers[roll(0, mappers.length - 1)]);
        hurt.forEach(e => {
            e.mapper.wounds++;
            if (e.mapper.wounds >= MAPPER_MAX_WOUNDS) {
                company.employees = company.employees.filter(entry => entry !== e);
                company.device.paused = true;
                notes.push(`${e.name} did not come back, and their gear is lost. The device is paused`)
            } else notes.push(`${e.name} is wounded (${e.mapper.wounds}/${MAPPER_MAX_WOUNDS - 1})`)
        })
    } else mappers.forEach(e => e.mapper.maps++);
    const quantity = getMapQuantity(map) + mappersBonus(mappers, "plunder"),
        rarity = (getMapRarity(map) + MAPPER_EXTRA_RARITY * Math.max(0, mappers.length - 1) + mappersBonus(mappers, "fortune")) / 100,
        share = failed ? .2 + Math.random() * .5 : 1,
        kills = runKillsRequired(tier, false, map.uniqueMapKey) * share,
        lootScale = (1 + quantity / 100) * MAP_LOOT_MORE * 1.2, // 1.2: Magic and Rare packs' extra loot, on average
        currencyScale = lootScale / MAP_LOOT_MORE * MAP_CURRENCY_MORE,
        itemLevel = mapItemLevel(tier),
        loot = { name: map.name, failed, items: [], motes: {}, gold: 0 };
    // Same map loot cut as your own map runs: MAP_GEAR_SCALE on gear, MAP_HIGH_MOTE_SCALE on Augmentation, Twisted and Void Motes.
    for (let n = rollDropCount(kills * .094875 * lootScale * MAP_GEAR_SCALE); n > 0; n--) {
        const item = unidentify(Math.random() < UNIQUE_DROP_CHANCE * (1 + rarity) ? makeUnique(itemLevel, true, { tierFor: unidentifiedTier }) :
            makeItem(randomGearSlot(), rollLootRarity(itemLevel, rarity, false), itemLevel, null, 1, unidentifiedTier));
        if (item.rarity === "Unique" || unsoldCount(loot.items) < MAPPER_LOOT_ITEMS) loot.items.push(item); else loot.gold += sellValue(item)
    }
    for (let n = rollDropCount(kills * MAP_DROP_CHANCE * (1 + quantity / 100)); n > 0; n--) loot.items.push(makeMap(rollDroppedMapTier(tier)));
    const orbRarity = { exalted: 1 + rarity, twisting: 1 + rarity, annulment: 1 + rarity, divine: 1 + rarity / 2, sacred: 1 + rarity / 2, dominance: 1 + rarity / 2, mirror: 1 + rarity / 2 };
    CURRENCY_KEYS.forEach(key => {
        const n = rollDropCount((currencyDropRates[key]?.wastes || 0) * kills * currencyScale * (orbRarity[key] || 1) * (["exalted", "twisting", "annulment"].includes(key) ? MAP_HIGH_MOTE_SCALE : 1));
        if (n) loot.motes[key] = n
    });
    loot.gold += Math.floor(kills * (zones.wastes.goldMin + zones.wastes.goldMax) / 2 * GOLD_GAIN_RATE * (1 + .05 * tier) * MAP_CURRENCY_MORE * 1.2);
    company.device.loots.push(loot);
    companyLog(`The mappers ${failed ? "failed" : "cleared"} ${map.name}: ${loot.items.length} items, ${loot.gold.toLocaleString()} gold${Object.keys(loot.motes).length ? `, ${countsText(loot.motes)}` : ""}.${notes.length ? ` ${notes.join("; ")}.` : ""}`);
    notice(`The mappers ${failed ? "failed" : "cleared"} ${map.name}. Their loot waits in its own hold at the Expeditionary Mapping Device.`)
}

function spendMapperPoint(uid, key, delta) {
    const e = company.employees.find(entry => entry.uid === uid);
    if (!e?.mapper || !MAPPER_TREE[key]) return;
    const next = e.mapper.tree[key] + delta;
    if (next < 0 || next > MAPPER_TREE_DEPTH || (delta > 0 && mapperSpent(e) >= mapperPoints(e))) return;
    e.mapper.tree[key] = next;
    writeCompany();
    renderCompany()
}

// Pack → a mapper's gear slot (the item it replaces goes back to the pack), or a slot → the pack.
function equipMapper(uid, slot, id) {
    const e = company.employees.find(entry => entry.uid === uid);
    if (!e?.mapper || employeeBusy(e) || !MAPPER_GEAR_SLOTS.includes(slot)) return;
    const old = e.mapper.gear[slot];
    if (id === null) {
        if (!old) return;
        if (packCount() >= INVENTORY_LIMIT) return notice("Your Inventory is full.");
        delete e.mapper.gear[slot];
        player.inventory.push(old)
    } else {
        const item = player.inventory.find(entry => entry.id === id);
        if (!item || equippedSlotForItem(item) || item.unidentified || !slotFits(item, slot)) return;
        player.inventory = player.inventory.filter(entry => entry !== item);
        if (old) player.inventory.push(old);
        e.mapper.gear[slot] = item
    }
    companyPick = null;
    writeCompany(true);
    renderAll()
}

// Item cards for the company's items show no actions (they're moved with the company's own buttons).
function companyItemById(id) {
    if (!company) return null;
    const lists = [company.shack.items, company.hold.items, company.device.queue, ...company.device.loots.map(loot => loot.items), company.device.run ? [company.device.run.map] : [], ...company.employees.map(e => Object.values(e.mapper?.gear || {}))];
    for (const list of lists) { const item = list.find(entry => entry.id === id); if (item) return item }
    return null
}
const isCompanyItem = item => Boolean(item) && companyItemById(item.id) === item;

// ----- The Advisor ("What next?") -----
// Rules in order of urgency; the window shows the first three that apply. Each points at a view.
function companyTips() {
    if (companyLocked) return [["The Expedition Company is running in another tab of this game. Close that tab (or wait two minutes) to run it here.", "town"]];
    if (!company) return [[rankRequirementMet(1) ? `Found the Expedition Company for ${COMPANY_RANKS[1].cost.toLocaleString()} gold.` : `Reach level ${COMPANY_RANKS[1].level} with any character to found the Expedition Company.`, "town"]];
    const tips = [], idle = company.employees.filter(e => !e.job), next = company.rank + 1,
        waiting = key => workersAt(key).some(e => e.progress >= 1);
    if (company.device.loots.length >= DEVICE_SLOTS - 1) tips.push([`${company.device.loots.length} maps' loot fill the Mapping Device. Collect it so the mappers can keep going.`, "device"]);
    if (company.device.paused && buildingOpen("device")) tips.push(["The Mapping Device is paused. Resume it to run the next queued map.", "device"]);
    if (company.hold.items.length || Object.keys(company.hold.motes).length || Object.keys(company.hold.treasures).length) tips.push(["A ship unloaded in the Port. Collect the hold.", "port"]);
    ["shack", "motehouse"].forEach(key => { if (Object.keys(company[key].out).length) tips.push([`Collect the Motes waiting at the ${COMPANY_BUILDINGS[key].name}.`, key]) });
    if (!company.employees.length) tips.push(["Hire your first employees at the Hiring Center. Miners and farmers get the town going.", "hiring"]);
    const cost = townCostPerHour();
    if (cost && company.reserve < cost) tips.push([`The Town Reserves hold less than an hour of wages (${companyGold(cost)}/h). Add gold in the Town view.`, "town"]);
    Object.entries(company.buildings).forEach(([key, b]) => { if (!b.on && buildingOpen(key) && workersAt(key).length) tips.push([`The ${COMPANY_BUILDINGS[key].name} is turned off, so its staff are idle.`, "town"]) });
    const workable = idle.filter(e => Object.keys(COMPANY_BUILDINGS).some(key => buildingOpen(key) && employeeRank(e, COMPANY_BUILDINGS[key].expertise) >= 0));
    if (workable.length) tips.push([`${workable.length === 1 ? `${workable[0].name} is` : `${workable.length} employees are`} idle. Give them a job in the Hiring Center.`, "hiring"]);
    if (waiting("mine")) tips.push([`The Mine is waiting for Town Reserves gold or Motes for ${COMPANY_GOODS[company.mine.good].name}. Pick a cheaper ore or bring more.`, "mine"]);
    if (waiting("farm")) tips.push(["The Farm is waiting for gold in the Town Reserves.", "farm"]);
    if (waiting("shack") || (workersAt("shack").length && !company.shack.items.length)) tips.push(["The Disenchanters' Shack has nothing to break down. Send it items, or turn on its loot filter option.", "shack"]);
    if (workersAt("motehouse").length && !Object.keys(FORMATION).some(key => (company.motehouse.stock[key] || 0) >= FORMATION[key].batch)) tips.push(["The Motehouse needs Motes. Deposit a stack you have plenty of.", "motehouse"]);
    company.ships.forEach((ship, i) => {
        if (!ship.open || ship.voyage || !buildingOpen("port")) return;
        if (!shipCrew(i).length) { if (cargoUnits(company.goods) >= 10) tips.push([`Ship ${i + 1} has no crew. Assign traders to it and send your goods to market.`, "port"]) }
        else if (cargoUnits(company.goods) >= Math.max(1, TRADE_DESTINATIONS[ship.dest].cargo[0])) tips.push([`Ship ${i + 1} is ready: load it and set sail.`, "port"])
    });
    if (next <= COMPANY_MAX_RANK && rankRequirementMet(next)) tips.push([player.gold >= COMPANY_RANKS[next].cost ? `Raise the company to Town Rank ${next}: faster, better staff and more expertises.` : `Save ${COMPANY_RANKS[next].cost.toLocaleString()} gold for Town Rank ${next}.`, "town"]);
    Object.entries(EXPERTISE).forEach(([type, def]) => { if (!expertiseOpen(type) && company.rank >= def.rank && player.gold >= def.cost) tips.push([`Unlock ${def.name} (${def.cost.toLocaleString()} gold) to open the ${COMPANY_BUILDINGS[def.building].name}.`, "town"]) });
    deviceMappers().forEach(e => { if (mapperSpent(e) < mapperPoints(e)) tips.push([`${e.name} has an unspent passive point.`, "device"]) });
    if (buildingOpen("device") && !company.device.run && !company.device.queue.length && !company.device.paused && deviceSlotsUsed() < DEVICE_SLOTS && deviceMappers().length && deviceMaps().length) tips.push(["The Mapping Device is idle. Queue maps for the mappers.", "device"]);
    if (company.employees.length < 6 && company.candidates.length) tips.push(["Hire more staff: every building has room for more.", "hiring"]);
    if (!tips.length) tips.push(["Everything is running. Come back when the next ship or map is in.", "town"]);
    return tips.slice(0, 3)
}

// ----- Window -----
function openCompany() {
    if (player.combatActive) return;
    if (!rankRequirementMet(1) && !company) return notice(`The Ruins of Yarged open to a character of level ${COMPANY_RANKS[1].level}.`);
    openTownWindow("companyModal");
    if (company) stepCompany();
    renderCompany()
}

const companyGold = n => `${Math.round(n).toLocaleString()}g`;
const expertiseText = e => e.expertise.map(entry => `${EXPERTISE[entry.type].name} ${EXPERTISE_RANKS[entry.rank]}`).join(", ");
const expertiseChips = e => e.expertise.map(entry => `<span class="co-chip co-${entry.type}${expertiseOpen(entry.type) ? "" : " shut"}" data-tip="${expertiseOpen(entry.type) ? "" : "Not unlocked yet"}">${EXPERTISE[entry.type].name} ${EXPERTISE_RANKS[entry.rank]}</span>`).join("");
const coButton = (action, label, { arg = "", disabled = "", primary = false, confirm = "" } = {}) =>
    `<button class="${primary ? "primary" : ""}${confirm && armedButton === confirm ? " confirming" : ""}" data-co="${action}" data-arg="${escapeHtml(String(arg))}" ${disabled ? `disabled data-tip="${escapeHtml(disabled)}"` : ""}>${confirm && armedButton === confirm ? "Confirm?" : label}</button>`;
const progressBar = fraction => `<span class="co-progress"><span style="width:${Math.round(clamp(fraction, 0, 1) * 100)}%"></span></span>`;
const timeLeft = ms => formatDuration(Math.max(60000, ms));

function companyViews() {
    const views = [["town", "Town"], ["hiring", "Hiring Center"]];
    Object.entries(COMPANY_BUILDINGS).forEach(([key, def]) => views.push([key, def.name, buildingOpen(key) ? "" : key === "device" && expertiseOpen("mapping") ? `Opens once Tier ${MAX_MAP_TIER} maps open` : `Unlock ${EXPERTISE[def.expertise].name} first`]));
    return views
}

function renderCompany() {
    if (!player || el("companyModal").hidden) return;
    const working = company ? company.employees.filter(e => e.job && company.buildings[e.job].on && buildingOpen(e.job)) : [];
    setHtml("companySummary", !company ? "The ruins wait for a banner." : companyLocked ? "Running in another tab" :
        `${escapeHtml(settlementName())} · Town Rank ${company.rank} · ${company.employees.length}/${ROSTER_LIMIT} employees · Wages ${companyGold(working.reduce((sum, e) => sum + wagePerHour(e), 0))}/h while they work · Reserves ${company.reserve.toLocaleString()} · Gold ${player.gold.toLocaleString()}`);
    el("companyAdvisorButton").hidden = !company && !rankRequirementMet(1);
    el("companyEnableAll").hidden = !company || companyLocked;
    if (!company || companyLocked) companyView = "town";
    if (companyView !== "town" && companyView !== "hiring" && !buildingOpen(companyView)) companyView = "town";
    setHtml("companyTabs", company && !companyLocked ? companyViews().map(([key, label, shut]) => `<button data-co-view="${key}" class="${companyView === key ? "active" : ""}" ${shut ? `disabled data-tip="${escapeHtml(shut)}"` : ""}>${label}</button>`).join("") : "");
    el("companyAdvisor").hidden = !companyAdvice;
    if (companyAdvice) setHtml("companyAdvisor", `<span class="tile-kicker">The Advisor</span>${companyTips().map(([text, view]) => `<button class="co-tip" data-co-view="${view}">${escapeHtml(text)}</button>`).join("")}`);
    const focused = document.activeElement;
    if (focused?.closest?.("#companyBody") && focused.matches("input")) return; // don't redraw under typing
    setHtml("companyBody", !company ? companyFoundHtml() : companyLocked ? `<p class="co-empty">${companyTips()[0][0]}</p>` : ({ town: companyTownHtml, hiring: companyHiringHtml, mine: () => goodsBuildingHtml("mine"), farm: () => goodsBuildingHtml("farm"), shack: companyShackHtml, motehouse: companyMotehouseHtml, port: companyPortHtml, device: companyDeviceHtml })[companyView]())
}

function companyFoundHtml() {
    const ready = rankRequirementMet(1);
    return `<div class="co-found"><h3>Found the Expedition Company</h3><span class="tile-kicker">Ruins of Yarged</span>
        <p>A settlement every character of this game mode shares. Hire employees, put them to work in a Mine, a Farm, a Disenchanters' Shack, a Motehouse and a Port, and later send mappers into your maps. The character you play pays for hires and upgrades, keeps the town's gold in its Town Reserves, and collects what the town makes. It works while you play and catches up on up to ${COMPANY_OFFLINE_HOURS} hours away, but switching characters pauses it.</p>
        ${coButton("found", `Found it · ${companyGold(COMPANY_RANKS[1].cost)}`, { primary: true, disabled: !ready ? `Needs ${rankRequirementText(1)}` : player.gold < COMPANY_RANKS[1].cost ? "Not enough gold" : "" })}</div>`
}

function companyTownHtml() {
    const next = company.rank + 1,
        rank = next > COMPANY_MAX_RANK ? `<p>The company is at its highest Town Rank.</p>` :
            `<p>Town Rank ${next}: ${Math.round(COMPANY_RANK_BOOST * 100 * (next - 1))}% faster, more productive staff, better and more varied hires, and higher wages. Needs ${rankRequirementText(next)}.</p>${coButton("rank", `Raise to Rank ${next} · ${companyGold(COMPANY_RANKS[next].cost)}`, { primary: true, disabled: !rankRequirementMet(next) ? `Needs ${rankRequirementText(next)}` : player.gold < COMPANY_RANKS[next].cost ? "Not enough gold" : "" })}`,
        expertise = Object.entries(EXPERTISE).map(([type, def]) => `<div class="co-row"><span><b>${def.name}</b><small>${COMPANY_BUILDINGS[def.building].name} · Town Rank ${def.rank}</small></span>${expertiseOpen(type) ? `<span class="co-ok">Unlocked</span>` : coButton("unlock", def.cost ? companyGold(def.cost) : "Free", { arg: type, disabled: company.rank < def.rank ? `Needs Town Rank ${def.rank}` : player.gold < def.cost ? "Not enough gold" : "" })}</div>`).join(""),
        buildings = Object.entries(COMPANY_BUILDINGS).filter(([key]) => buildingOpen(key)).map(([key, def]) => {
            const staff = workersAt(key), on = company.buildings[key].on;
            return `<div class="co-row"><span><b>${def.name}</b><small>${staff.length}/${def.slots} staff${on && staff.length ? ` · Wages ${companyGold(buildingWages(key))}/h${key === "port" || key === "device" ? " (paid when they set out)" : ""}` : ""}</small></span>${coButton("toggle", on ? "On" : "Off", { arg: key })}</div>`
        }).join("") || `<p class="co-empty">Unlock an expertise to open its building.</p>`;
    return `<div class="co-grid">
        <section class="co-card"><span class="tile-kicker">Town Rank ${company.rank}</span>${rank}</section>
        <section class="co-card"><span class="tile-kicker">Settlement Name</span><p>Your settlement is known as <b>${escapeHtml(settlementName())}</b>.</p>
        <div class="co-row co-reserve"><input type="text" maxlength="${SETTLEMENT_NAME_MAX}" data-co-input="name" value="${escapeHtml(String(companyInputs.name ?? ""))}" placeholder="${escapeHtml(settlementName())}" aria-label="Settlement name">${coButton("rename", "Rename")}</div>
        <p class="tiny">Leave it empty to go back to "Ruins Settlement".</p></section>
        ${reserveHtml()}
        <section class="co-card"><span class="tile-kicker">Buildings</span>${buildings}</section>
        <section class="co-card"><span class="tile-kicker">Expertise</span>${expertise}</section>
        <section class="co-card co-wide"><span class="tile-kicker">Ledger</span>${company.ledger.length ? company.ledger.slice(0, 12).map(entry => `<p class="co-ledger"><time>${new Date(entry.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time>${escapeHtml(entry.text)}</p>`).join("") : `<p class="co-empty">Nothing yet.</p>`}</section></div>`
}

function reserveHtml() {
    const cost = townCostPerHour();
    return `<section class="co-card"><span class="tile-kicker">Town Reserves</span><p><b class="co-stock">${companyGold(company.reserve)}</b> set aside${cost ? `, about ${formatDuration(company.reserve / cost * 3600000)} of wages at ${companyGold(cost)}/h` : ""}. Wages, harbour fees and the buildings' gold come from here, never from your own gold.</p>
        <div class="co-row co-reserve"><input type="number" min="0" step="1000" inputmode="numeric" data-co-input="reserve" value="${escapeHtml(String(companyInputs.reserve ?? ""))}" placeholder="${company.reserve}" aria-label="Town Reserves in gold">${coButton("reserve-set", "Set Reserves", { primary: true })}</div>
        <p class="tiny">You carry ${player.gold.toLocaleString()} gold.</p></section>`
}

function employeeHtml(e, candidate) {
    const busy = !candidate && employeeBusy(e),
        job = candidate ? coButton("hire", `Hire · ${companyGold(hirePrice(e))}`, { arg: e.uid, primary: true, disabled: company.employees.length >= ROSTER_LIMIT ? "Your roster is full" : player.gold < hirePrice(e) ? "Not enough gold" : "" }) :
            `<select data-co-job="${e.uid}" ${busy ? `disabled data-tip="${e.job === "port" ? "At sea" : "Mapping"}"` : ""}>${jobOptions(e).map(([value, label]) => `<option value="${value}" ${value === (e.job === "port" ? `port:${e.ship}` : e.job || "") ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>${coButton("dismiss", "Dismiss", { arg: e.uid, confirm: `dismiss-${e.uid}`, disabled: busy ? "Not while they're away" : "" })}`;
    return `<div class="co-person"><span class="co-name"><b>${escapeHtml(e.name)}</b>${e.mapper ? `<small>${classes[e.mapper.classKey].name} · ${skills[e.mapper.skill].name}</small>` : ""}</span><span class="co-chips">${expertiseChips(e)}</span><span class="co-wage">${companyGold(wagePerHour(e))}/h</span><span class="co-actions">${job}</span></div>`
}

function companyHiringHtml() {
    return `<section class="co-card"><span class="tile-kicker">Candidates</span>
        ${company.candidates.map(e => employeeHtml(e, true)).join("") || `<p class="co-empty">No one is waiting. Reroll for new candidates.</p>`}
        <div class="co-actions">${coButton("reroll", `Reroll · ${companyGold(REROLL_COST)}`, { disabled: player.gold < REROLL_COST ? "Not enough gold" : "" })}${coButton("reroll-high", `High Tier Reroll · ${companyGold(HIGH_REROLL_COST)}`, { disabled: player.gold < HIGH_REROLL_COST ? "Not enough gold" : "" })}<span class="tiny">High Tier: at least one candidate with rank II or better.</span></div></section>
        <section class="co-card"><span class="tile-kicker">Roster · ${company.employees.length}/${ROSTER_LIMIT}</span>${company.employees.map(e => employeeHtml(e, false)).join("") || `<p class="co-empty">No employees yet.</p>`}</section>`
}

function workersHtml(key) {
    const def = COMPANY_BUILDINGS[key], staff = workersAt(key);
    return `<div class="co-workers">${staff.map(e => `<div class="co-row"><span><b>${escapeHtml(e.name)}</b><small>${EXPERTISE[def.expertise].name} ${EXPERTISE_RANKS[employeeRank(e, def.expertise)]} · ${(cyclesPerHour(employeeRank(e, def.expertise))).toFixed(1)} cycles/h · ${companyGold(wagePerHour(e))}/h${e.progress >= 1 ? " · <em class=\"co-warn\">Waiting</em>" : ""}</small></span>${progressBar(e.progress)}</div>`).join("") || `<p class="co-empty">No staff. Assign ${EXPERTISE[def.expertise].name} employees in the Hiring Center.</p>`}</div>`
}

const buildingHead = key => `<div class="co-head"><div><h3>${COMPANY_BUILDINGS[key].name}</h3><small>${workersAt(key).length}/${COMPANY_BUILDINGS[key].slots} staff${company.buildings[key].on ? "" : " · Turned off"}</small></div>${coButton("toggle", company.buildings[key].on ? "On" : "Off", { arg: key })}</div>`;

function goodsBuildingHtml(key) {
    const goods = key === "mine" ? ORES : CROPS;
    return `${buildingHead(key)}<section class="co-card"><span class="tile-kicker">${key === "mine" ? "Ore" : "Crop"} · per work cycle</span>${goods.map(good => {
        const def = COMPANY_GOODS[good], shut = company.rank < goodRank(good);
        return `<label class="co-row co-pick${company[key].good === good ? " active" : ""}${shut ? " shut" : ""}"><input type="radio" name="co-${key}" data-co-recipe="${key}" value="${good}" ${company[key].good === good ? "checked" : ""} ${shut ? "disabled" : ""}><span><b>${def.name}</b><small>${companyGold(def.gold)}${def.motes ? ` + ${countsText(def.motes)}` : ""} → ${def.out} ${def.name}${shut ? ` · Town Rank ${goodRank(good)}` : ""}</small></span><span class="co-stock">${formatCount(Math.floor(company.goods[good]))} in store</span></label>`
    }).join("")}</section>
        <section class="co-card"><span class="tile-kicker">Staff</span>${workersHtml(key)}</section>`
}

const outputHtml = key => `<div class="co-output"><span>${Object.keys(company[key].out).length ? countsText(company[key].out) : "Nothing made yet"}</span>${coButton("collect", "Collect", { arg: key, disabled: Object.keys(company[key].out).length ? "" : "Nothing to collect" })}</div>`;

function companyShackHtml() {
    const sendable = player.inventory.filter(item => !item.locked && !equippedSlotForItem(item)),
        unidentified = sendable.filter(item => item.unidentified);
    return `${buildingHead("shack")}<section class="co-card"><span class="tile-kicker">Output</span>${outputHtml("shack")}<p class="tiny">Breaks down one item per cycle for ${companyGold(SHACK_GOLD)}.</p></section>
        <section class="co-card"><span class="tile-kicker">Waiting · ${company.shack.items.length}/${SHACK_SLOTS}</span><div class="co-items">${company.shack.items.map(item => `<div class="co-item">${renderItemTile(item, true)}${coButton("shack-take", "Take", { arg: item.id })}</div>`).join("") || `<p class="co-empty">Empty. Send items from your Inventory, or turn on "Send ignored drops to the Disenchanters' Shack" in your Custom Filter Settings.</p>`}</div></section>
        <section class="co-card"><span class="tile-kicker">Your Inventory</span><div class="co-actions">${coButton("shack-send-unid", `Send all unidentified (${unidentified.length})`, { disabled: unidentified.length ? "" : "None in your Inventory" })}</div><div class="co-items">${sendable.map(item => `<div class="co-item">${renderItemTile(item, true)}${coButton("shack-send", "Send", { arg: item.id, disabled: company.shack.items.length >= SHACK_SLOTS ? "The Shack is full" : "" })}</div>`).join("") || `<p class="co-empty">No unlocked, unequipped items in your Inventory.</p>`}</div></section>
        <section class="co-card"><span class="tile-kicker">Staff</span>${workersHtml("shack")}</section>`
}

function companyMotehouseHtml() {
    const rows = Object.entries(FORMATION).map(([type, recipe]) => {
        const stock = company.motehouse.stock[type] || 0;
        return `<div class="co-row co-mote cur-${type}"><span><b>${currencyNames[type]}</b><small>${recipe.batch} → one of ${Object.keys(recipe.out).map(key => currencyNames[key].replace(" Mote", "")).join(", ")} · You have ${formatCount(player.currencies[type])}</small></span><span class="co-stock">${formatCount(stock)} inside</span><input type="number" min="0" step="1" inputmode="numeric" data-co-input="mote:${type}" value="${escapeHtml(String(companyInputs[`mote:${type}`] ?? ""))}" placeholder="0" aria-label="${currencyNames[type]}s to deposit">${coButton("mote-deposit", "Deposit", { arg: type })}${coButton("mote-take", "Take back", { arg: type, disabled: stock ? "" : "None inside" })}</div>`
    }).join("");
    return `${buildingHead("motehouse")}<section class="co-card"><span class="tile-kicker">Output</span>${outputHtml("motehouse")}<p class="tiny">Turns deposited Motes into higher ones for ${companyGold(FORMATION_GOLD)} a cycle.</p></section>
        <section class="co-card"><span class="tile-kicker">Deposit Motes</span>${rows}</section>
        <section class="co-card"><span class="tile-kicker">Staff</span>${workersHtml("motehouse")}</section>`
}

function shipHtml(ship, i) {
    if (!ship.open) return `<section class="co-card co-ship"><span class="tile-kicker">Berth ${i + 1}</span><p>An empty berth.</p>${coButton("berth", `Buy a ship · ${companyGold(SHIP_BERTH_COST[i])}`, { arg: i, primary: true, disabled: player.gold < SHIP_BERTH_COST[i] ? "Not enough gold" : "" })}</section>`;
    const crewNames = list => list.map(e => escapeHtml(e.name)).join(", ");
    if (ship.voyage) {
        const v = ship.voyage, def = TRADE_DESTINATIONS[v.dest], total = def.hours * 3600000;
        return `<section class="co-card co-ship"><span class="tile-kicker">Ship ${i + 1} · At sea</span><p>Bound for <b>${def.name}</b> with ${cargoUnits(v.cargo)} goods (${Object.entries(v.cargo).map(([key, n]) => `${n} ${COMPANY_GOODS[key].name}`).join(", ")}). Back in ${timeLeft(v.left)}.</p>${progressBar(1 - v.left / total)}<p class="tiny">Crew: ${crewNames(company.employees.filter(e => v.crewIds.includes(e.uid))) || "none"}</p></section>`
    }
    const def = TRADE_DESTINATIONS[ship.dest], crew = shipCrew(i);
    return `<section class="co-card co-ship"><span class="tile-kicker">Ship ${i + 1} · Docked</span>
        <div class="co-dests">${Object.entries(TRADE_DESTINATIONS).map(([key, d]) => `<label class="co-pick${ship.dest === key ? " active" : ""}"><input type="radio" name="co-dest-${i}" data-co-dest="${i}" value="${key}" ${ship.dest === key ? "checked" : ""}><span><b>${d.name}</b><small>${d.hours}h · ${d.cargo[0] ? `${d.cargo[0]}–` : "up to "}${d.cargo[1]} goods · fee ${companyGold(d.fee)}</small></span></label>`).join("")}</div>
        <p class="tiny">${def.blurb} Prefers ${def.prefers.map(key => COMPANY_GOODS[key].name).join(", ")} (other goods fetch half).</p>
        <div class="co-cargo">${Object.keys(COMPANY_GOODS).filter(key => company.goods[key] >= 1).map(key => {
            const id = `cargo:${i}:${key}`, max = Math.min(Math.floor(company.goods[key]), def.cargo[1]), n = clamp(Math.floor(toNumber(companyInputs[id], 0)), 0, max);
            return `<label><span>${COMPANY_GOODS[key].name}${def.prefers.includes(key) ? " ★" : ""}<small>${formatCount(Math.floor(company.goods[key]))} in store</small></span><input type="range" min="0" max="${max}" step="1" value="${n}" data-co-input="${id}" aria-label="${COMPANY_GOODS[key].name} to load"><b data-co-amount="${id}">${n}</b></label>`
        }).join("") || `<p class="co-empty">No goods in store. The Mine and Farm make them.</p>`}</div>
        <p class="tiny">Crew (${crew.length}/${SHIP_CREW}): ${crewNames(crew) || "none. Assign traders in the Hiring Center."}</p>
        <div class="co-voyage-box" data-co-voyage="${i}">${voyageSummaryHtml(i)}</div></section>`
}

// The cargo's danger, return and costs, and Set sail: redrawn live while a cargo slider moves.
function voyageSummaryHtml(i) {
    const ship = company.ships[i], def = TRADE_DESTINATIONS[ship.dest], crew = shipCrew(i), cargo = shipCargo(i), danger = voyageDanger(ship.dest, cargo, crew);
    return `<p class="co-voyage">Cargo <b>${cargoUnits(cargo)}</b> / ${def.cargo[0] ? `${def.cargo[0]}–` : ""}${def.cargo[1]} · Danger <b class="${danger >= .3 ? "co-warn" : ""}">${Math.round(danger * 100)}%</b> · Expected return ≈ ${formatCount(Math.round(voyageReturn(ship.dest, cargo, crew)))} Sublime Motes' worth · Fee + wages ${companyGold(def.fee + voyageWages(ship.dest, crew))}</p>
        ${coButton("sail", "Set sail", { arg: i, primary: true, disabled: sailBlockedReason(i) })}`
}

function boxHtml(box, kind, index = 0) {
    const has = box.items.length || Object.keys(box.motes).length || Object.keys(box.treasures || {}).length || box.gold;
    if (!has) return `<p class="co-empty">${kind === "hold" ? "The hold is empty." : "Nothing collected."}</p>`;
    const rest = [countsText({ ...box.motes, ...(box.treasures || {}) }), box.gold && `${box.gold.toLocaleString()} gold`].filter(Boolean).join(", "),
        act = kind === "hold" ? "hold" : "loot", to = where => kind === "hold" ? where : `${index}:${where}`;
    return `${rest ? `<p>${rest}</p>` : ""}
        <div class="co-actions">${coButton(act, box.items.length ? "Take to Inventory" : "Collect", { arg: to("pack"), primary: true })}${kind === "loot" && box.items.length ? coButton(act, "To War Chest", { arg: to("warband") }) : ""}${box.items.length ? coButton(act, "Disenchant All", { arg: to("shack"), disabled: buildingOpen("shack") ? "" : "Unlock Disenchanting first" }) + coButton(act, "Sell All", { arg: to("sell") }) : ""}${kind === "loot" && box.items.length ? coButton(act, "Leave Items in Map", { arg: to("leave"), confirm: `leave-map-loot-${index}` }) : ""}</div>
        <div class="co-items">${box.items.map(item => `<div class="co-item">${renderItemTile(item, true)}</div>`).join("")}</div>`
}

function companyPortHtml() {
    return `${buildingHead("port")}<section class="co-card"><span class="tile-kicker">Hold</span>${boxHtml(company.hold, "hold")}</section>
        <div class="co-grid">${company.ships.map(shipHtml).join("")}</div>
        <p class="tiny">Farther ports and richer cargo are riskier; skilled, larger crews are safer.</p>`
}

function mapperHtml(e) {
    const m = e.mapper, busy = employeeBusy(e), points = mapperPoints(e) - mapperSpent(e),
        picking = companyPick?.uid === e.uid ? companyPick.slot : null;
    const slots = MAPPER_GEAR_SLOTS.map(slot => {
        const item = m.gear[slot];
        return `<button class="co-gear${item ? ` ${item.rarity.toLowerCase()}` : ""}${picking === slot ? " active" : ""}" data-co="gear-slot" data-arg="${e.uid}:${slot}" ${busy ? `disabled data-tip="Not while they're away"` : ""} ${item ? `data-item-tile="${item.id}"` : ""}><small>${compareSlotLabel(slot)}</small>${item ? `${escapeHtml(item.name)} <em>iLvl ${item.itemLevel}</em>` : "Empty"}</button>`
    }).join("");
    const options = picking ? player.inventory.filter(item => !equippedSlotForItem(item) && !item.unidentified && slotFits(item, picking)) : [];
    return `<section class="co-card co-mapper"><div class="co-head"><div><h3>${escapeHtml(e.name)}</h3><small>${classes[m.classKey].name} · ${skills[m.skill].name} · Mapping ${EXPERTISE_RANKS[employeeRank(e, "mapping")]} · ${m.maps} map${m.maps === 1 ? "" : "s"} · Power ${Math.round(mapperPower(e))}${m.wounds ? ` · <em class="co-warn">${m.wounds} wound${m.wounds === 1 ? "" : "s"} (−${m.wounds * MAPPER_WOUND * 100}%)</em>` : ""}</small></div></div>
        <div class="co-tree">${Object.entries(MAPPER_TREE).map(([key, node]) => `<div class="co-node"><b>${node.name}</b><small>${node.text} per point</small><span>${coButton("tree", "−", { arg: `${e.uid}:${key}:-1`, disabled: m.tree[key] ? "" : "None spent" })}<b>${m.tree[key]}/${MAPPER_TREE_DEPTH}</b>${coButton("tree", "+", { arg: `${e.uid}:${key}:1`, disabled: points <= 0 ? "No points left" : m.tree[key] >= MAPPER_TREE_DEPTH ? "Maxed" : "" })}</span></div>`).join("")}<small class="tiny">${points} point${points === 1 ? "" : "s"} to spend · one more per ${MAPPER_MAPS_PER_POINT} maps</small></div>
        <div class="co-gearset">${slots}</div>
        ${picking ? `<div class="co-pickgear"><span class="tiny">Wear in ${compareSlotLabel(picking)}: identified items from your Inventory (no level or attribute requirements).</span><div class="co-items">${options.map(item => `<div class="co-item">${renderItemTile(item, true)}${coButton("gear-equip", "Wear", { arg: `${e.uid}:${picking}:${item.id}` })}</div>`).join("") || `<p class="co-empty">Nothing in your Inventory fits.</p>`}</div><div class="co-actions">${m.gear[picking] ? coButton("gear-remove", "Take off", { arg: `${e.uid}:${picking}` }) : ""}${coButton("gear-cancel", "Done")}</div></div>` : ""}</section>`
}

function companyDeviceHtml() {
    const d = company.device, mappers = deviceMappers(), maps = deviceMaps(), pick = maps.find(map => map.id === deviceMapPick),
        blocked = deviceStartBlockedReason(),
        fail = map => { const chance = mapperFailChance(mappers, map.mapTier); return `<b class="${chance >= .25 ? "co-warn" : ""}">${Math.round(chance * 1000) / 10}%</b> fail` };
    const status = d.run ? `<p>The mappers are in <b>${escapeHtml(d.run.map.name)}</b> (Tier ${d.run.map.mapTier}). Back in ${timeLeft(d.run.left)}.</p>${progressBar(1 - d.run.left / (MAPPER_RUN_MINUTES * 60000))}` :
            `<p class="co-empty">${d.queue.length ? `Waiting: ${blocked}.` : d.paused ? "The device is paused." : "The mappers are idle. Queue maps below."}</p>`,
        queue = d.queue.map(map => `<div class="co-row"><span><b>T${map.mapTier} ${escapeHtml(map.name)}</b><small>${map.rarity} · ${mappers.length ? fail(map) : "no mappers"}</small></span>${coButton("device-unqueue", "Take back", { arg: map.id })}</div>`).join(""),
        picker = `<div class="co-maps">${maps.map(map => `<label class="co-pick${map.id === deviceMapPick ? " active" : ""}"><input type="radio" name="co-map" data-co-map="${map.id}" ${map.id === deviceMapPick ? "checked" : ""}><span><b>T${map.mapTier} ${escapeHtml(map.name)}</b><small>${map.rarity} · Q +${getMapQuantity(map)}% · R +${getMapRarity(map)}%</small></span></label>`).join("") || `<p class="co-empty">No maps in your Map Stash.</p>`}</div>
        <p class="co-voyage">${pick && mappers.length ? `${fail(pick)} · ` : ""}${mappers.length} mapper${mappers.length === 1 ? "" : "s"} (+${MAPPER_EXTRA_RARITY * Math.max(0, mappers.length - 1)}% Item Rarity) · ${MAPPER_RUN_MINUTES} minutes a map · Wages ${companyGold(deviceWages())} a map from the Town Reserves</p>
        ${coButton("device-start", "Add to the queue", { primary: true, disabled: deviceAddBlockedReason() })}`,
        holds = d.loots.map((loot, i) => `<section class="co-card"><span class="tile-kicker">Map hold ${i + 1}</span><p><b>${escapeHtml(loot.name)}</b>: ${loot.failed ? `<em class="co-warn">failed</em>. The map is used up, but the mappers kept what they found.` : "cleared."}</p>${boxHtml(loot, "loot", i)}</section>`).join("");
    return `${buildingHead("device")}<section class="co-card"><div class="co-head"><span class="tile-kicker">The Device · ${deviceSlotsUsed()}/${DEVICE_SLOTS} maps</span>${coButton("device-pause", d.paused ? "Resume" : "Pause", { primary: d.paused })}</div>${status}${queue}
        <p class="tiny">A failed run wounds the mappers, and too many wounds kill them, gear and all. Pause the device to change their gear.</p></section>
        <section class="co-card"><span class="tile-kicker">Queue a map</span>${picker}</section>
        ${holds}
        ${mappers.map(mapperHtml).join("") || `<section class="co-card"><p class="co-empty">No mappers. Assign Mapping employees in the Hiring Center (up to ${COMPANY_BUILDINGS.device.slots}).</p></section>`}`
}

// ----- Events (wired once from events.js) -----
function wireCompanyEvents() {
    const modal = el("companyModal");
    el("companyAdvisorButton").addEventListener("click", () => { companyAdvice = !companyAdvice; renderCompany() });
    el("companyEnableAll").addEventListener("click", enableAllBuildings);
    modal.addEventListener("click", event => {
        const view = event.target.closest("[data-co-view]"), button = event.target.closest("[data-co]");
        if (view && !view.disabled) { companyView = view.dataset.coView; companyPick = null; if (view.classList.contains("co-tip")) companyAdvice = false; return renderCompany() }
        if (!button || button.disabled) return;
        const arg = button.dataset.arg, [a, b, c] = arg.split(":"), n = Number(arg);
        if (button.dataset.co !== "found" && (!company || companyLocked)) return;
        ({
            found: foundCompany, rank: raiseTownRank, unlock: () => unlockExpertise(arg), toggle: () => toggleBuilding(arg),
            reroll: () => rerollCandidates(false), "reroll-high": () => rerollCandidates(true), hire: () => hireCandidate(n), dismiss: () => dismissEmployee(n),
            collect: () => collectOutput(arg), "shack-send": () => depositToShack([n]), "shack-send-unid": () => depositToShack(player.inventory.filter(item => item.unidentified).map(item => item.id)), "shack-take": () => takeFromShack(n),
            "mote-deposit": () => depositMotes(arg), "mote-take": () => withdrawMotes(arg),
            berth: () => buyBerth(n), sail: () => sailShip(n), hold: () => collectHold(arg), loot: () => collectMapLoot(arg),
            "device-start": queueDeviceMap, "device-pause": toggleDevicePause, "device-unqueue": () => unqueueDeviceMap(n), "reserve-set": setReserve, rename: renameSettlement, tree: () => spendMapperPoint(Number(a), b, Number(c)),
            "gear-slot": () => { companyPick = companyPick?.uid === Number(a) && companyPick.slot === b ? null : { uid: Number(a), slot: b }; renderCompany() },
            "gear-equip": () => equipMapper(Number(a), b, Number(c)), "gear-remove": () => equipMapper(Number(a), b, null), "gear-cancel": () => { companyPick = null; renderCompany() }
        })[button.dataset.co]?.()
    });
    modal.addEventListener("change", event => {
        const t = event.target;
        if (!company || companyLocked) return;
        if (t.dataset.coJob) assignJob(Number(t.dataset.coJob), t.value);
        else if (t.dataset.coRecipe) setRecipe(t.dataset.coRecipe, t.value);
        else if (t.dataset.coDest) setDestination(Number(t.dataset.coDest), t.value);
        else if (t.dataset.coMap) { deviceMapPick = Number(t.dataset.coMap); renderCompany() }
    });
    modal.addEventListener("input", event => {
        const key = event.target.dataset.coInput;
        if (!key || !company) return;
        companyInputs[key] = event.target.value;
        if (key.startsWith("cargo:")) {
            const ship = key.split(":")[1], amount = modal.querySelector(`[data-co-amount="${key}"]`), summary = modal.querySelector(`[data-co-voyage="${ship}"]`);
            if (amount) amount.textContent = event.target.value;
            if (summary) summary.innerHTML = voyageSummaryHtml(Number(ship))
        }
    });
    // Typed amounts: Enter deposits (or sets the Town Reserves); leaving the box redraws (cargo totals, danger).
    modal.addEventListener("keydown", event => {
        const key = event.target.dataset?.coInput;
        if (event.key === "Enter" && key?.startsWith("mote:")) depositMotes(key.slice(5));
        if (event.key === "Enter" && key === "reserve") setReserve();
        if (event.key === "Enter" && key === "name") renameSettlement()
    });
    modal.addEventListener("focusout", event => { if (event.target.dataset?.coInput) setTimeout(renderCompany) });
    modal.addEventListener("mouseover", event => {
        const tile = event.target.closest("[data-item-tile]");
        if (!tile) return;
        const id = Number(tile.dataset.itemTile);
        if (tooltipItemId !== id || el("itemTooltip").hidden) hoverItemTile(id, tile);
        else clearTimeout(tooltipHideTimer)
    });
    modal.addEventListener("mouseout", event => {
        const tile = event.target.closest("[data-item-tile]");
        if (!tile || tile.contains(event.relatedTarget) || event.relatedTarget?.closest?.("#itemTooltip")) return;
        hideItemTooltip()
    });
    // Closing the tab hands the town back at once, instead of after COMPANY_LOCK_MS.
    window.addEventListener("pagehide", releaseCompany)
}
