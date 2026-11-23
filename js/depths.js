// ----- Labyrinth Depths -----
// The endgame after the Tier 10 boss. Completed maps fill Depths Charge; one entry deals a board of
// three lanes, one boss at the end of each, and a hand of tiles that can't fill every slot. Built lanes
// run one after another like a map (each tile's monsters, then the lane's boss). Paths drop no items and
// little currency; each boss pays from its own fixed table, more often the greedier its lane was.
// player.depths: { charge, board, sleeps: { boss: runs left }, lastKilled, attuned, killed: { boss: kills }, treasures: [[option]] }
// player.mapRun.depths (while a run is open): { stages: [{ lane, tile, monsters } | { lane, boss, multiplier, buff }],
//   stage, stageKills, rareMods } and, mid-fight only, held (a boss waiting out its Shades) and shadesLeft.
const DEPTHS_ENTRY_COST = 125, // Charge per entry: 25 Tier 10 maps
    DEPTHS_MAX_CHARGE = 250, // two stored entries; more is lost
    DEPTHS_BOSS_KEY_CHARGE = 5, // a Labyrinth boss kill
    DEPTHS_UNIQUE_MAP_CHARGE = 2, // on top of a unique map's tier
    DEPTHS_REROLL_GOLD = 250000, // one redraw of the hand per board
    DEPTHS_PATH_CURRENCY = .25, // path monsters drop this share of a Tier 10 map's currency
    DEPTHS_RANK_MULTIPLIER = .01, // boss reward multiplier per Infinite Tier rank
    DEPTHS_BOSS_BUFF = .4, // boss Life and damage per 1.0 of tile reward multiplier in its lane (+10% per 0.25)
    DEPTHS_LAST_KILLED_WEIGHT = .5, // the boss killed last has half its weight in the next board
    DEPTHS_HUNT_MODS = 5, // Laak takes at most this many Rare monster mods
    DEPTHS_LAAK_LOGIC = .2, // Laak's chance per reward roll of Laak's Logic
    DEPTHS_SLAM_MORE = 2.5, // a slam's damage over a normal hit
    DEPTHS_DRAIN = .1, // Drain: a boss heals this share of the damage it deals
    DEPTHS_REFLECT = .15, // Reflect Shell: share of your hit turned back on you...
    DEPTHS_REFLECT_MAX = .05, // ...at most this share of your maximum Life per hit, never lethal
    DEPTHS_ENRAGE_SECONDS = 90, // Enrage starts here (Laak: enrageAt)...
    DEPTHS_ENRAGE_STEP = .1, // ...then 10% more damage every 10 seconds
    DEPTHS_THEFT_MORE = .05, // Laak: more damage per charge he has stolen...
    DEPTHS_THEFT_MAX = 10; // ...up to this many

// Tiles. rarity sets how many monsters a tile holds; multiplier adds to its lane boss's reward rolls (and its
// strength). A Long Walkway fills two slots. weight: how often the hand deals each one.
const depthsTiles = {
    walkway: { name: "Walkway", rarity: "Normal", slots: 1, monsters: [10, 15], weight: 35, text: "Cheap filler" },
    longWalkway: { name: "Long Walkway", rarity: "Normal", slots: 2, monsters: [20, 25], weight: 15, text: "Fills two slots" },
    chamber: { name: "Chamber", rarity: "Magic", slots: 1, monsters: [20, 30], weight: 25, multiplier: .25, text: "+0.25 boss reward multiplier" },
    vault: { name: "Vault", rarity: "Rare", slots: 1, monsters: [35, 50], weight: 10, multiplier: .5, vault: true, text: "+0.5 boss reward multiplier; its last monster is Rare and drops a Rare item" },
    treasure: { name: "Treasure Room", rarity: "Rare", slots: 1, monsters: [5, 10], weight: 8, treasure: true, text: "Pick 1 of 3 rewards from this lane's boss" },
    shrine: { name: "Attunement Shrine", rarity: "Rare", slots: 1, monsters: [15, 20], weight: 7, shrine: true, text: "This lane's boss is in your next board" }
};

// Bosses. life / damage: over a Tier 10 Labyrinth boss. weight: odds in a board (1 if left out); sleep: boards
// skipped after a kill. slam: what its slam ignores (armour, evasion, es) or "elemental" (50% more, as an element).
// slots: its reward table's slot focus; unique: the Depths Unique it drops.
const depthsBosses = {
    arkea: { name: "Arkea, the Architect", type: "fire", pinnacle: true, weight: .15, sleep: 3, life: 3, damage: 1.4, elements: ["fire", "cold", "lightning"], mechanics: ["enrage", "reflect", "slam"], slam: "armour", unique: "labyrinthsLodestar", slots: ["heirloom", "amulet"] },
    qualikan: { name: "Qualikan, the Shade", type: "chaos", pinnacle: true, weight: .25, sleep: 3, life: 3, damage: 1.4, mechanics: ["shades", "drain", "theft"], unique: "atanhoaCoin", slots: ["ring", "belt"] },
    drinnar: { name: "Drinnar, the Warden", type: "physical", mechanics: ["slam", "cursed", "reflect"], slam: "evasion", unique: "drownedWardensShield", slots: ["weapon", "offhand"] },
    taravan: { name: "Taravan, the Blacksmith", type: "fire", mechanics: ["slam", "cursed", "enrage"], slam: "armour", unique: "anvilShard", slots: ["armor", "weapon"] },
    yartern: { name: "Yartern, the Chemist", type: "chaos", mechanics: ["drain", "slam", "theft"], slam: "elemental", unique: "chaosHarness", slots: ["belt", "boots"] },
    frasik: { name: "Frasik, the Researcher", type: "lightning", mechanics: ["drain", "cursed", "theft"], unique: "reverberationRod", slots: ["weapon", "ring"] },
    klantak: { name: "Klantak, the Skinner", type: "fire", mechanics: ["reflect", "enrage", "slam"], slam: "es", unique: "hordethinner", slots: ["weapon", "offhand", "gloves"] },
    ossik: { name: "Ossik, the Shrinemaker", type: "lightning", mechanics: ["warded", "drain", "theft"], unique: "fatebreaker", slots: ["helmet", "armor"] },
    // Laak appears only once Arkea and Qualikan have both fallen, and no Shrine can call him.
    laak: { name: "Laak, the Lost One", type: "physical", pinnacle: true, secret: true, weight: .1, sleep: 5, life: 4, damage: 1.25, elements: ["physical", "chaos"], mechanics: ["hunter", "undying", "enrage", "theft", "twice"], enrageAt: 60, slots: ["belt", "boots"] }
};
const DEPTHS_MECHANIC_NAMES = { enrage: "Enrage", reflect: "Reflect Shell", slam: "Telegraphed Slam", shades: "Shades at 66% and 33%", drain: "Drain", theft: "Charge Theft", cursed: "Cursed Ground", warded: "Warded at 66% and 33%", hunter: "The Hunter's Logic", undying: "Undying", twice: "Attacks twice" };
const DEPTHS_SLAM_NAMES = { armour: "ignores Armour", evasion: "can't be evaded", es: "bypasses Energy Shield", elemental: "deals 50% more, as an element" };
// Qualikan's Shades: at each threshold, this many at this share of his Life and damage.
const DEPTHS_SHADE_PHASES = [{ at: .66, count: 2, share: .25 }, { at: .33, count: 3, share: .2 }];
const DEPTHS_WARD_PHASES = [.66, .33];
const LAAK_UNIQUES = ["laaksEndlessMarch", "laaksSleeplessEye", "laaksHuntingLeathers", "laaksFists"];

// ----- State -----
const depthsUnlocked = () => infiniteUnlocked();
const depthsEntries = () => Math.floor(player.depths.charge / DEPTHS_ENTRY_COST);
const depthsRank = () => getInfiniteRank();

function defaultDepths() { return { charge: 0, board: null, sleeps: {}, lastKilled: null, attuned: null, killed: {}, treasures: [] } }

function normalizeDepths(saved) {
    const depths = defaultDepths();
    if (!saved || typeof saved !== "object") return depths;
    const bossCounts = raw => Object.fromEntries(Object.entries(raw && typeof raw === "object" ? raw : {}).filter(([key]) => depthsBosses[key]).map(([key, value]) => [key, Math.max(0, Math.floor(toNumber(value, 0)))]));
    depths.charge = clamp(toNumber(saved.charge, 0), 0, DEPTHS_MAX_CHARGE);
    depths.sleeps = bossCounts(saved.sleeps);
    depths.killed = bossCounts(saved.killed);
    depths.lastKilled = depthsBosses[saved.lastKilled] ? saved.lastKilled : null;
    depths.attuned = depthsBosses[saved.attuned] ? saved.attuned : null;
    depths.board = normalizeDepthsBoard(saved.board);
    depths.treasures = (Array.isArray(saved.treasures) ? saved.treasures : []).map(options => (Array.isArray(options) ? options : []).filter(validDepthsReward)).filter(options => options.length);
    return depths
}

function normalizeDepthsBoard(board) {
    if (!board || !Array.isArray(board.lanes) || !Array.isArray(board.hand)) return null;
    const lanes = board.lanes.filter(lane => depthsBosses[lane?.boss] && Array.isArray(lane.tiles)).map(lane => ({ boss: lane.boss, tiles: lane.tiles.slice(0, 5).map(tile => depthsTiles[tile] || tile === "+" ? tile : null) }));
    if (!lanes.length) return null;
    return { lanes, hand: board.hand.filter(tile => depthsTiles[tile]), rerolled: Boolean(board.rerolled) }
}

function validDepthsReward(reward) {
    if (!reward || typeof reward !== "object") return false;
    if (reward.unique) return Boolean(uniqueDefs[reward.unique]);
    if (reward.currency) return Boolean(currencyNames[reward.currency]) && reward.count > 0;
    return reward.holy > 0 && GEAR_SLOTS.includes(reward.slot)
}

// A saved run: the stages and progress (a boss fight in progress starts over).
function normalizeDepthsRun(saved) {
    const stages = (Array.isArray(saved?.stages) ? saved.stages : []).filter(stage => stage && (depthsBosses[stage.boss] || depthsTiles[stage.tile]));
    if (!stages.length) return null;
    const stage = clamp(Math.floor(toNumber(saved.stage, 0)), 0, stages.length - 1),
        current = stages[stage];
    return { stages, stage, stageKills: current.boss ? 0 : clamp(Math.floor(toNumber(saved.stageKills, 0)), 0, current.monsters - 1), rareMods: (Array.isArray(saved.rareMods) ? saved.rareMods : []).filter(key => monsterModDefs[key]).slice(0, DEPTHS_HUNT_MODS) }
}

// ----- Charge -----
// Every completed map adds Charge once the Tier 10 boss is down: half its tier, more for unique maps and bosses.
function mapDepthsCharge(run) { return run.isBoss ? DEPTHS_BOSS_KEY_CHARGE : run.tier / 2 + (run.uniqueMapKey ? DEPTHS_UNIQUE_MAP_CHARGE : 0) }

function addDepthsCharge(amount) {
    if (!depthsUnlocked() || !(amount > 0)) return;
    const before = depthsEntries();
    player.depths.charge = Math.min(DEPTHS_MAX_CHARGE, player.depths.charge + amount);
    if (depthsEntries() > before) showToast(`<span class="toast-label">Labyrinth Depths</span><b>An entry is ready</b><small>${depthsEntries()} stored · open it from the Labyrinth</small>`, "tier")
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
    if ((depths.sleeps[key] || 0) > 0) return 0;
    if (def.secret && !(depths.killed.arkea && depths.killed.qualikan)) return 0;
    return (def.weight ?? 1) * (depths.lastKilled === key ? DEPTHS_LAST_KILLED_WEIGHT : 1)
}

// Three different bosses; an attuned boss (Attunement Shrine) comes first if it's awake.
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

function dealDepthsHand() {
    const keys = Object.keys(depthsTiles),
        hand = Array.from({ length: roll(9, 11) }, () => pickWeighted(keys, key => depthsTiles[key].weight));
    for (let i = 0; i < uniqueStat("depthsShrines"); i++) hand.push("shrine");
    return hand
}

// Spends one entry on a new board.
function prepareDepths() {
    if (!depthsUnlocked() || player.depths.board || depthsEntries() < 1) return;
    player.depths.charge -= DEPTHS_ENTRY_COST;
    player.depths.board = { lanes: drawDepthsBosses().map(boss => ({ boss, tiles: Array(roll(3, 5)).fill(null) })), hand: dealDepthsHand(), rerolled: false };
    depthsSelected = null;
    depthsBoardShown = true;
    renderAll()
}

function rerollDepthsHand() {
    const board = player.depths.board;
    if (!board || board.rerolled) return;
    if (player.gold < DEPTHS_REROLL_GOLD) return notice(`Redrawing the hand costs ${DEPTHS_REROLL_GOLD.toLocaleString()} gold.`);
    spendGold(DEPTHS_REROLL_GOLD);
    board.lanes.forEach(lane => lane.tiles.fill(null));
    board.hand = dealDepthsHand();
    board.rerolled = true;
    depthsSelected = null;
    renderAll()
}

let depthsSelected = null; // index in the hand of the tile picked to place
// A dealt board swaps in where the Map Device and your maps sit; "Back to Maps" swaps them back until "Show the Board".
let depthsBoardShown = true;

function selectDepthsTile(index) {
    depthsSelected = depthsSelected === index ? null : index;
    renderAll()
}

// Clicking a slot places the picked tile there, or takes a placed tile back into the hand.
function clickDepthsSlot(laneIndex, slot) {
    const board = player.depths.board,
        lane = board?.lanes[laneIndex];
    if (!lane || slot < 0 || slot >= lane.tiles.length) return;
    let at = slot;
    if (lane.tiles[at] === "+") at--;
    if (lane.tiles[at]) {
        board.hand.push(lane.tiles[at]);
        lane.tiles[at] = null;
        if (lane.tiles[at + 1] === "+") lane.tiles[at + 1] = null
    } else if (depthsSelected !== null && board.hand[depthsSelected]) {
        const key = board.hand[depthsSelected];
        if (depthsTiles[key].slots === 2 && lane.tiles[at + 1] !== null) return notice("A Long Walkway needs two empty slots side by side.");
        lane.tiles[at] = key;
        if (depthsTiles[key].slots === 2) lane.tiles[at + 1] = "+";
        board.hand.splice(depthsSelected, 1);
        depthsSelected = null
    }
    renderAll()
}

const depthsLaneBuilt = lane => lane.tiles.every(Boolean);
const depthsLaneTiles = lane => lane.tiles.filter(tile => depthsTiles[tile]);
const depthsLaneMultiplier = lane => depthsLaneTiles(lane).reduce((sum, tile) => sum + (depthsTiles[tile].multiplier || 0), 0);

function depthsDescendBlockedReason() {
    const board = player.depths.board;
    if (!board) return "Prepare a board first.";
    if (player.mapRun) return "Finish or abandon your current map first.";
    if (lootQueue.length) return "Deal with your full inventory first.";
    if (overburdened()) return OVERBURDENED_BLOCK;
    if (!board.lanes.some(depthsLaneBuilt)) return "Fill every slot of at least one lane.";
    return ""
}

// Runs every fully built lane, top to bottom: its tiles, then its boss.
function descendDepths() {
    const board = player.depths.board,
        reason = depthsDescendBlockedReason();
    if (reason) return notice(reason);
    if (!ensureSkillWeapon()) return renderAll();
    const stages = [];
    board.lanes.forEach((lane, index) => {
        if (!depthsLaneBuilt(lane)) return;
        depthsLaneTiles(lane).forEach(tile => stages.push({ lane: index, tile, monsters: roll(...depthsTiles[tile].monsters) }));
        const buff = depthsLaneMultiplier(lane);
        stages.push({ lane: index, boss: lane.boss, buff, multiplier: 1 + buff + DEPTHS_RANK_MULTIPLIER * depthsRank() })
    });
    const yieldPct = INFINITE_RANK_YIELD * depthsRank();
    player.mapRun = {
        name: "Labyrinth Depths", biome: "wastes", tier: MAX_MAP_TIER, isBoss: false, infinite: false, mods: [], effects: {}, quantity: yieldPct, rarity: yieldPct,
        killsRequired: stages.reduce((sum, stage) => sum + (stage.boss ? 1 : stage.monsters), 0), kills: 0, portals: MAP_PORTALS, seconds: 0,
        depths: { stages, stage: 0, stageKills: 0, rareMods: [] }
    };
    player.depths.board = null;
    depthsSelected = null;
    codexFlag("depths");
    player.zone = "wastes";
    player.attackMeter = 0;
    normalizeVitals();
    enemy = createEnemy();
    player.combatActive = true;
    showTab("combat");
    renderAll()
}

// ----- Monsters and bosses -----
const depthsStage = run => run.depths.stages[run.depths.stage];

// Path monsters are Tier 10 map monsters, scaled with your Infinite Tier rank.
function depthsMonsterBase() {
    const wastes = zones.wastes,
        rank = infiniteEnemyMore();
    return {
        hp: wastes.hp * ZONE_MONSTER_LIFE * (1 + (wastes.max - wastes.min) * .12) * mapMonsterPower(MAX_MAP_TIER) * rank,
        hit: enemyHitAt("wastes", MAX_LEVEL) * mapMonsterPower(MAX_MAP_TIER, "damage") * rank,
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
        last = run.depths.stageKills === stage.monsters - 1;
    return { name: foe.name, damageType: foe.type, zoneKey: "wastes", level: base.level, hp, maxHp: hp, damage: Math.floor(base.hit * (zones.wastes.packDamage || 1)), crit: 5, mapEnemy: true, ...(last && depthsTiles[stage.tile].vault ? { forceRarity: "Rare", vaultRare: true } : {}) }
}

function createDepthsBoss(run, stage, base) {
    const def = depthsBosses[stage.boss],
        power = 1 + DEPTHS_BOSS_BUFF * stage.buff;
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
    return { name: def.name, damageType: def.elements?.[0] || def.type, zoneKey: "wastes", level: base.level + 2, hp, maxHp: hp, damage: Math.floor(base.hit * damage), crit, mapEnemy: true, boss: true, depthsBoss: stage.boss, presetMods: mods, attacksTwice: def.mechanics.includes("twice"), phase: 0 }
}

function makeDepthsShade(boss, share) {
    const hp = Math.floor(boss.maxHp * share);
    return finishEnemy({ name: "Shade of Qualikan", damageType: "chaos", zoneKey: "wastes", level: boss.level, hp, maxHp: hp, damage: Math.floor(boss.damage * share), crit: boss.crit, mapEnemy: true, boss: true, shade: true })
}

// ----- Boss mechanics -----
const bossHas = (foe, mechanic) => Boolean(foe?.depthsBoss) && depthsBosses[foe.depthsBoss].mechanics.includes(mechanic);
const depthsCursed = () => Boolean(enemy?.cursed);

// Depths bosses call out their mechanics over the pack, like Stagger or Evade.
const bossCall = text => showFloatText("enemyFloatText", text, "miss");

// Once per second of a boss fight (gameTick): element shifts, slams, shells, cursed ground, phases.
function depthsBossTick() {
    const def = depthsBosses[enemy.depthsBoss],
        seconds = enemy.fightSeconds || 0;
    if (enemy.immune > 0) {
        enemy.immune--;
        if (enemy.healing > 0) {
            enemy.healing--;
            enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.round(enemy.maxHp * .125))
        }
    }
    // Arkea changes element every 3 seconds.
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
    if (bossHas(enemy, "enrage") && seconds === (def.enrageAt ?? DEPTHS_ENRAGE_SECONDS)) bossCall("Enraged!");
    depthsPhaseGate()
}

// Enrage and stolen charges make a boss hit harder.
function depthsBossDamageMore() {
    if (!enemy?.depthsBoss) return 1;
    const start = depthsBosses[enemy.depthsBoss].enrageAt ?? DEPTHS_ENRAGE_SECONDS,
        seconds = enemy.fightSeconds || 0,
        enrage = bossHas(enemy, "enrage") && seconds >= start ? DEPTHS_ENRAGE_STEP * (Math.floor((seconds - start) / 10) + 1) : 0;
    return (1 + enrage) * (1 + DEPTHS_THEFT_MORE * (enemy.stolen || 0))
}

// Before each boss attack: Laak swaps damage type, and a wound-up slam is spent ("" = no slam).
function depthsBossSlam() {
    if (!enemy?.depthsBoss) return "";
    const def = depthsBosses[enemy.depthsBoss];
    if (bossHas(enemy, "twice")) enemy.damageType = def.elements[(def.elements.indexOf(enemy.damageType) + 1) % def.elements.length];
    if (!enemy.slamReady) return "";
    enemy.slamReady = false;
    return def.slam
}

const depthsSlamMore = slam => !slam ? 1 : DEPTHS_SLAM_MORE * (slam === "elemental" ? 1.5 : 1);

// After a boss's hit: Drain heals it, Charge Theft takes one of your charges.
function depthsAfterBossHit(dealt) {
    if (!(dealt > 0)) return;
    if (bossHas(enemy, "drain")) enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.round(dealt * DEPTHS_DRAIN));
    if (bossHas(enemy, "theft")) {
        const order = { marauder: "endurance", witch: "power", ranger: "frenzy" },
            types = [order[player.classKey], "frenzy", "endurance", "power"],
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

// Phase gates: Qualikan splits into Shades and Ossik wards himself as he passes 66% and 33% of his Life.
// A hit can't carry him past a gate. Returns true if a gate held him.
function depthsPhaseGate() {
    const shades = bossHas(enemy, "shades"),
        warded = bossHas(enemy, "warded");
    if (!shades && !warded) return false;
    const gates = shades ? DEPTHS_SHADE_PHASES.map(phase => phase.at) : DEPTHS_WARD_PHASES,
        at = gates[enemy.phase];
    if (at === undefined || enemy.hp > enemy.maxHp * at) return false;
    enemy.hp = Math.max(1, Math.floor(enemy.maxHp * at));
    const phase = enemy.phase++;
    if (warded) {
        enemy.immune = 2;
        // Ossik's ward heals him only the first time (25% of his Life over 2 seconds).
        if (!phase) enemy.healing = 2;
        bossCall(phase ? "Warded" : "Warded and healing");
        return true
    }
    const { count, share } = DEPTHS_SHADE_PHASES[phase],
        dr = player.mapRun.depths;
    dr.held = enemy;
    dr.shadesLeft = count;
    dr.shadeShare = share;
    bossCall(`Splits into ${count} Shades`);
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
    if (defeated.vaultRare) depthsVaultDrop();
    if (defeated.shade) {
        dr.shadesLeft--;
        if (dr.shadesLeft > 0) enemy = makeDepthsShade(dr.held, dr.shadeShare);
        else {
            enemy = dr.held;
            dr.held = null;
            bossCall("Returns!")
        }
        return
    }
    run.kills++;
    if (stage.boss) depthsBossDefeated(stage);
    else {
        gainInfiniteKill(); // path packs count toward Infinite Tier rank like Infinite map packs
        dr.stageKills++;
        if (dr.stageKills < stage.monsters) {
            enemy = createEnemy();
            return
        }
        depthsTileCleared(run, stage)
    }
    dr.stage++;
    dr.stageKills = 0;
    if (dr.stage >= dr.stages.length) return completeDepths(run);
    enemy = createEnemy()
}

function depthsTileCleared(run, stage) {
    const tile = depthsTiles[stage.tile],
        boss = run.depths.stages.find(entry => entry.boss && entry.lane === stage.lane).boss;
    if (tile.treasure) {
        player.depths.treasures.push([0, 1, 2].map(() => rollDepthsReward(boss)));
        showToast(`<span class="toast-label">Treasure Room</span><b>Choose 1 of 3</b><small>Pick it in the Labyrinth Depths panel</small>`, "unique")
    }
    if (tile.shrine && !depthsBosses[boss].secret) {
        player.depths.attuned = boss;
        notice(`The Attunement Shrine binds ${depthsBosses[boss].name} to your next board.`)
    }
}

// A Vault's Rare monster: one Rare item (5% a Unique; Item Rarity helps).
function depthsVaultDrop() {
    const itemLevel = mapItemLevel(MAX_MAP_TIER),
        rarity = runRarity(player.mapRun) / 100 + uniqueStat("depthsPathRarity") + uniqueStat("itemRarity") + getGearStats().itemRarity,
        item = Math.random() < .05 * (1 + rarity) ? makeUnique(itemLevel, true, { tierFor: unidentifiedTier }) : makeItem(randomGearSlot(), "Rare", itemLevel, null, 1, unidentifiedTier);
    receiveItem(unidentify(item), true)
}

const depthsLootScale = run => run?.depths ? DEPTHS_PATH_CURRENCY * (1 + uniqueStat("depthsPathCurrency")) : 1;

// A boss pays one roll, plus its stage multiplier as extra rolls (1.75 = 1, and 75% for a second).
function depthsBossDefeated(stage) {
    const key = stage.boss,
        def = depthsBosses[key],
        depths = player.depths;
    depths.killed[key] = (depths.killed[key] || 0) + 1;
    depths.lastKilled = key;
    if (def.sleep) depths.sleeps[key] = def.sleep;
    if (key === "laak") codexFlag("depths:laak");
    track("bossKills");
    rollChaseRune("endgame", CHASE_FIND_CHANCE.depthsBoss);
    const got = Array.from({ length: rollDropCount(stage.multiplier) }, () => grantDepthsReward(rollDepthsReward(key)));
    showToast(`<span class="toast-label">Labyrinth Depths · ${escapeHtml(def.name)}</span><b>${escapeHtml(got.join(", "))}</b><small>×${formatNumber(stage.multiplier)} reward multiplier</small>`, "unique", true)
}

// One roll of a boss's table, as a description (granted later for Treasure Room picks).
function rollDepthsReward(key) {
    const def = depthsBosses[key],
        pick = list => list[roll(0, list.length - 1)],
        r = Math.random();
    if (key === "laak") return { unique: Math.random() < DEPTHS_LAAK_LOGIC ? "headhunter" : pick(LAAK_UNIQUES) };
    if (r < .40) return { holy: roll(1, 2), slot: pick(def.slots) };
    if (r < .65) return Math.random() < .5 ? { currency: "divine", count: roll(3, 5) } : { currency: "sacred", count: 1 };
    if (r < .85) return { unique: def.unique };
    if (r < .95) return { unique: pick(Object.keys(uniqueDefs).filter(id => uniqueDefs[id].chase)) };
    // Signature: a Tier 0 or 1 unique your class can use.
    return { unique: pick(Object.keys(uniqueDefs).filter(id => uniqueDefs[id].tier <= 1 && !uniqueDefs[id].depths && !uniqueDefs[id].chase && !uniqueDefs[id].legendary && uniqueDefs[id].classes.includes(player.classKey))) }
}

function depthsRewardLabel(reward) {
    if (reward.unique) return uniqueDefs[reward.unique].name;
    if (reward.currency) return `${reward.count} ${currencyNames[reward.currency]}${reward.count > 1 ? "s" : ""}`;
    return `Rare ${slotLabels[reward.slot]} with ${reward.holy} Holy mod${reward.holy > 1 ? "s" : ""}`
}

// Hands the reward over (identified, past the loot filter) and returns what it was.
function grantDepthsReward(reward) {
    const itemLevel = mapItemLevel(MAX_MAP_TIER) + 2;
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
    player.combatActive = false;
    player.attackMeter = 0;
    enemy = null;
    track("mapsCompleted");
    showToast(`<span class="toast-label">Labyrinth Depths</span><b>Cleared</b><small>${run.depths.stages.filter(stage => stage.boss).length} boss${run.depths.stages.filter(stage => stage.boss).length === 1 ? "" : "es"} slain</small>`, "map");
    showLabyrinth()
}

// Death in the Depths (from useMapPortal): no portals. The tile or boss you fell on starts over; layout and
// cleared tiles stay. Hardcore characters survive, but the whole run is lost.
function depthsDeath() {
    const run = player.mapRun,
        dr = run.depths;
    enemy = null;
    dr.held = null;
    dr.shadesLeft = 0;
    if (modeInfo().hardcore) {
        showToast(`<span class="toast-label">Labyrinth Depths</span><b>Run lost</b><small>Hardcore: the Depths take the run, not your life</small>`, "failed");
        player.mapRun = null;
        return
    }
    run.kills -= dr.stageKills;
    dr.stageKills = 0;
    notice(`You fall in the Labyrinth Depths. ${depthsStageName(depthsStage(run))} starts over; your cleared tiles are kept.`)
}

// ----- Rendering -----
const depthsStageName = stage => stage.boss ? depthsBosses[stage.boss].name : depthsTiles[stage.tile].name;

function depthsBannerHtml(run) {
    const dr = run.depths,
        stage = depthsStage(run),
        lanes = [...new Set(dr.stages.map(entry => entry.lane))],
        main = stage.boss ? `<div class="map-banner-count">Defeat <b>${escapeHtml(depthsBosses[stage.boss].name)}</b></div>` :
            `<div class="map-banner-count"><b>${stage.monsters - dr.stageKills}</b> pack${stage.monsters - dr.stageKills === 1 ? "" : "s"} left in the ${escapeHtml(depthsTiles[stage.tile].name)}</div><div class="bar map-progress"><span style="width:${percent(dr.stageKills, stage.monsters)}%"></span></div>`;
    return `<div class="map-banner-biome">Labyrinth Depths · Lane ${lanes.indexOf(stage.lane) + 1}/${lanes.length}</div><div class="map-banner-name">${escapeHtml(depthsStageName(stage))}</div>${main}<div class="map-banner-meta"><span>Stage ${dr.stage + 1}/${dr.stages.length}</span><span>Rank ${depthsRank()}</span></div>`
}

function depthsActiveHtml(run) {
    const dr = run.depths,
        stage = depthsStage(run);
    return `<div class="map-active depths-active" data-biome="boss"><strong>${escapeHtml(depthsStageName(stage))}</strong><span class="item-rarity">Labyrinth Depths open</span><span class="tiny">Stage ${dr.stage + 1} of ${dr.stages.length}${stage.boss ? "" : ` · ${dr.stageKills}/${stage.monsters} packs`}</span>
        <div class="map-device-actions"><button id="resumeMapButton" class="primary" ${player.combatActive ? "disabled" : ""}>${player.combatActive ? "In Combat" : "Resume Depths"}</button><button id="abandonMapButton">Abandon Depths</button></div></div>`
}

function depthsBossCard(key, laneIndex, lane) {
    const def = depthsBosses[key],
        built = lane && depthsLaneBuilt(lane),
        buff = lane ? depthsLaneMultiplier(lane) : 0;
    return `<div class="depths-boss${def.pinnacle ? " pinnacle" : ""}"><b>${escapeHtml(def.name)}</b>${def.pinnacle ? `<span class="depths-tag">Pinnacle</span>` : ""}
        <span class="tiny">${(def.elements || [def.type]).map(type => `<span class="${tagClass(type)}">${damageTypeNames[type]}</span>`).join(" / ")} · ${def.mechanics.map(m => m === "slam" ? `Slam (${DEPTHS_SLAM_NAMES[def.slam]})` : DEPTHS_MECHANIC_NAMES[m]).join(", ")}</span>
        <span class="tiny">Drops: ${escapeHtml(def.unique ? uniqueDefs[def.unique].name : "Laak's Logic (20%) or Laak's other Uniques")} · Holy Rares: ${def.slots.map(slot => slotLabels[slot]).join(", ")}</span>
        ${lane ? `<span class="tiny">${built ? "Ready" : "Unfinished: this lane is skipped"} · rewards ×${formatNumber(1 + buff + DEPTHS_RANK_MULTIPLIER * depthsRank())}${buff ? ` · +${Math.round(DEPTHS_BOSS_BUFF * buff * 100)}% Life and damage` : ""}</span>` : ""}</div>`
}

function renderDepthsPanel() {
    const box = el("depthsPanel");
    if (!box) return;
    box.hidden = !depthsUnlocked() || !labyrinthOpen();
    const depths = player.depths,
        board = depths.board,
        run = player.mapRun?.depths,
        boardView = !box.hidden && !!board && !run && depthsBoardShown;
    el("expeditionLabyrinth").classList.toggle("depths-view", boardView);
    if (box.hidden) return;
    const entries = depthsEntries(),
        pct = percent(depths.charge % DEPTHS_ENTRY_COST, DEPTHS_ENTRY_COST);
    let html = `<div class="depths-charge"><div class="bar-label"><span>Depths Charge</span><span>${entries >= 2 ? "Full: 2 entries stored" : `${entries} entr${entries === 1 ? "y" : "ies"} · ${formatNumber(depths.charge % DEPTHS_ENTRY_COST)}/${DEPTHS_ENTRY_COST}`}</span></div><div class="bar depths-charge-bar"><span class="depths-charge-fill" style="width:${entries >= 2 ? 100 : pct}%"></span></div>
        <p class="tiny">Completed maps fill it. Stores up to 2 entries.</p></div>`;
    depths.treasures.forEach((options, index) => {
        html += `<div class="depths-treasure"><span class="item-rarity">Treasure Room · choose 1</span>${options.map((reward, choice) => `<button data-depths="treasure" data-index="${index}" data-choice="${choice}">${escapeHtml(depthsRewardLabel(reward))}</button>`).join("")}</div>`
    });
    if (run) html += `<p class="tiny">A run is open. Resume it from the Map Device.</p>`;
    else if (!board) html += `<button data-depths="prepare" ${entries < 1 ? "disabled" : ""}>Open the Labyrinth Depths</button>${entries < 1 ? `<p class="tiny">Complete more maps to fill an entry.</p>` : ""}`;
    else if (!boardView) html += `<button data-depths="view">Show the Board</button>`;
    else {
        const reason = depthsDescendBlockedReason();
        html += `<p class="tiny">Place tiles from your hand. Only finished lanes are run.</p>
            <div class="depths-lanes">${board.lanes.map((lane, laneIndex) => `<div class="depths-lane"><div class="depths-slots">${lane.tiles.map((tile, slot) => tile === "+" ? `<button class="depths-slot filled long" data-depths="slot" data-lane="${laneIndex}" data-slot="${slot}" data-tip="Long Walkway">⋯</button>` :
                tile ? `<button class="depths-slot filled ${depthsTiles[tile].rarity.toLowerCase()}" data-depths="slot" data-lane="${laneIndex}" data-slot="${slot}" data-tip="${escapeHtml(depthsTiles[tile].text)}">${escapeHtml(depthsTiles[tile].name)}</button>` :
                `<button class="depths-slot" data-depths="slot" data-lane="${laneIndex}" data-slot="${slot}">Empty</button>`).join("")}</div>${depthsBossCard(lane.boss, laneIndex, lane)}</div>`).join("")}</div>
            <div class="depths-hand"><span class="tiny">Your hand (${board.hand.length})</span><div class="depths-hand-tiles">${board.hand.map((tile, index) => `<button class="depths-tile ${depthsTiles[tile].rarity.toLowerCase()} ${depthsSelected === index ? "selected" : ""}" data-depths="hand" data-index="${index}" data-tip="${escapeHtml(depthsTiles[tile].text)}">${escapeHtml(depthsTiles[tile].name)}<small>${depthsTiles[tile].monsters.join("–")} packs</small></button>`).join("") || `<span class="tiny">Every tile is placed.</span>`}</div></div>
            <div class="map-device-actions"><button data-depths="descend" class="primary" ${reason ? `disabled data-tip="${escapeHtml(reason)}"` : ""}>Descend</button><button data-depths="reroll" class="${armedButton === "depths:reroll" ? "confirming" : ""}" ${board.rerolled ? `disabled data-tip="Already redrawn"` : `data-tip="Click twice: returns every placed tile and deals a new hand"`}>${armedButton === "depths:reroll" ? "Confirm?" : "Redraw hand"} <b>${formatCount(DEPTHS_REROLL_GOLD)}g</b></button></div>`
    }
    const sleeping = Object.entries(depths.sleeps).filter(([, runs]) => runs > 0);
    if (sleeping.length || depths.attuned) html += `<p class="tiny">${depths.attuned ? `Attuned: ${escapeHtml(depthsBosses[depths.attuned].name)} is in your next board. ` : ""}${sleeping.map(([key, runs]) => `${escapeHtml(depthsBosses[key].name)} sleeps for ${runs} more board${runs === 1 ? "" : "s"}.`).join(" ")}</p>`;
    setHtml("depthsPanel", `<h4>Labyrinth Depths</h4>${boardView ? `<button type="button" data-depths="view" class="depths-back">Back to Maps</button>` : ""}${html}`)
}

// Clicks inside the Depths panel (wired in events.js).
function handleDepthsClick(event) {
    const button = event.target.closest("[data-depths]");
    if (!button || button.disabled) return;
    const { depths: action, index, lane, slot, choice } = button.dataset;
    if (action === "prepare") prepareDepths();
    else if (action === "reroll") { if (confirmTwice("depths:reroll")) rerollDepthsHand() }
    else if (action === "descend") descendDepths();
    else if (action === "hand") selectDepthsTile(Number(index));
    else if (action === "slot") clickDepthsSlot(Number(lane), Number(slot));
    else if (action === "treasure") takeDepthsTreasure(Number(index), Number(choice))
    else if (action === "view") { depthsBoardShown = !depthsBoardShown; renderAll() }
}
