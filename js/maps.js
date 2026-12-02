// Plain-text mod description.
// ----- Endless Labyrinth: running maps -----
// player.labyrinth: { frontier (highest open tier), completed: { tier: [biome keys] }, bossesDefeated: [tiers],
//   sigils: { tier: Sigils toward its next Boss Key }, lastCleared: tier of the last map completed (0: none yet) }
// player.mapRun: the open map (null outside maps). Map monsters use Zone 5 as their base, so
// player.zone is set to "wastes" while a map is open.
function defaultLabyrinth() { return { frontier: 1, completed: {}, bossesDefeated: [], sigils: {}, lastCleared: 0 } }

// Unique maps completed by any character in this browser (account-wide, every mode): they unlock Special Crafts.
const UNIQUE_MAPS_DONE_KEY = "gravewake-unique-maps-completed",
    uniqueMapsCompleted = () => [].concat(readStoredJson(UNIQUE_MAPS_DONE_KEY) || []).filter(key => uniqueMapDefs[key]);

// Labyrinth memory: the tiers whose boss any character in this browser has beaten (account-wide, every mode).
// Those tiers' Boss Keys cost LAB_MEMORY_SIGILS of the usual Sigils (bossKeySigils).
const LAB_BOSSES_BEATEN_KEY = "gravewake-lab-bosses-beaten",
    labBossesBeatenAnywhere = () => [].concat(readStoredJson(LAB_BOSSES_BEATEN_KEY) || []).map(Number).filter(tier => Number.isInteger(tier) && tier >= 1 && tier <= MAX_MAP_TIER);
function rememberLabBosses(tiers) {
    const known = labBossesBeatenAnywhere(), added = tiers.filter(tier => !known.includes(tier));
    if (added.length) writeStoredJson(LAB_BOSSES_BEATEN_KEY, [...known, ...added].sort((a, b) => a - b))
}
// Shared access: the account's push tier is one past the highest boss any character here has beaten, and every
// character may open maps up to it (or up to its own unlocked tier, if higher). Kills, Brilliance Motes and Infinite
// stay each character's own.
const labAccountPushTier = () => Math.min(MAX_MAP_TIER, Math.max(0, ...labBossesBeatenAnywhere()) + 1),
    labOpenTier = () => Math.max(player.labyrinth.frontier, labAccountPushTier());

function normalizeLabyrinth(saved) {
    const lab = defaultLabyrinth();
    if (!saved || typeof saved !== "object") return lab;
    lab.frontier = clamp(Math.floor(toNumber(saved.frontier, 1)), 1, MAX_MAP_TIER);
    lab.lastCleared = clamp(Math.floor(toNumber(saved.lastCleared, 0)), 0, MAX_MAP_TIER);
    lab.bossesDefeated = [...new Set((Array.isArray(saved.bossesDefeated) ? saved.bossesDefeated : []).map(Number).filter(tier => Number.isInteger(tier) && tier >= 1 && tier <= MAX_MAP_TIER))];
    for (let tier = 1; tier <= MAX_MAP_TIER; tier++) {
        const list = saved.completed?.[tier];
        if (Array.isArray(list)) lab.completed[tier] = [...new Set(list.filter(biome => labyrinthBiomes[biome]))];
        // Sigils over a (now cheaper) key's cost are kept: the key forms on the next gain.
        const sigils = toNumber(saved.sigils?.[tier], 0);
        if (sigils > 0) lab.sigils[tier] = Math.min(sigils, BOSS_KEY_SIGILS[mapBandIndex(tier)])
    }
    // Labyrinth memory: a loaded character's beaten bosses count for every character in this browser.
    rememberLabBosses(lab.bossesDefeated);
    return lab
}

function normalizeMapItem(raw) {
    if (!raw || typeof raw !== "object" || raw.slot !== "map" || !labyrinthBiomes[raw.biome] || !Number.isFinite(Number(raw.id))) return null;
    const item = { ...raw, id: Number(raw.id), base: [], hands: 1 };
    item.bossKey = Boolean(item.bossKey);
    const uniqueMap = !item.bossKey && uniqueMapDefs[item.uniqueMapKey];
    if (uniqueMap) Object.assign(item, { rarity: "Unique", biome: uniqueMap.biome, mapTier: uniqueMap.tier, name: uniqueMap.name, mods: [] });
    else delete item.uniqueMapKey;
    if (item.mindscape && !item.bossKey && !uniqueMap) item.mindscape = true;
    else delete item.mindscape;
    delete item.juice; // Map Juicing is retired
    item.rarity = item.bossKey || item.mindscape ? "Rare" : ["Normal", "Magic", "Rare"].includes(item.rarity) || uniqueMap ? item.rarity : "Normal";
    item.mapTier = item.mindscape ? MAX_MAP_TIER : clamp(Math.floor(toNumber(item.mapTier, 1)), 1, MAX_MAP_TIER);
    item.type = item.bossKey ? "Boss Key" : "Map";
    item.baseName = item.bossKey ? "Labyrinth Boss Key" : `${labyrinthBiomes[item.biome].name} ${item.mindscape ? "Mindscape" : "Map"}`;
    item.name = String(item.name || item.baseName);
    item.mods = (Array.isArray(item.mods) ? item.mods : []).map(normalizeMod).filter(mod => mod && mapModPool(item).includes(mod.key));
    item.corrupted = Boolean(item.corrupted);
    item.mirrored = Boolean(item.mirrored);
    item.itemLevel = mapItemLevel(item.mapTier);
    return item
}

// Totals of each map mod, e.g. { monsterDamage: 25, playerRes: 20 }. A Mindscape mod adds to each effect it names
// (mapModDefs effects), times that effect's scale.
function mapEffects(mods) {
    const totals = {};
    mods.forEach(mod => (mapModDefs[mod.key]?.effects || [[mod.key, 1]]).forEach(([key, scale]) => { totals[key] = (totals[key] || 0) + mod.value * scale }));
    return totals
}

function normalizeMapRun(saved) {
    if (!saved || typeof saved !== "object" || !labyrinthBiomes[saved.biome]) return null;
    const tier = clamp(Math.floor(toNumber(saved.tier, 1)), 1, MAX_MAP_TIER),
        isBoss = Boolean(saved.isBoss),
        mindscape = Boolean(saved.mindscape) && !isBoss && tier === MAX_MAP_TIER,
        uniqueMapKey = uniqueMapDefs[saved.uniqueMapKey] ? saved.uniqueMapKey : undefined,
        runTomes = normalizeRunTomes(saved),
        killsRequired = runKillsRequired(tier, isBoss, uniqueMapKey, mindscape) + runTomes.finale.length,
        mods = (Array.isArray(saved.mods) ? saved.mods : []).map(normalizeMod).filter(mod => mod && mapModDefs[mod.key]);
    return {
        name: uniqueMapKey ? uniqueMapDefs[uniqueMapKey].name : String(saved.name || "Map"), biome: saved.biome, tier, isBoss, uniqueMapKey, mods, effects: mapEffects(mods), ...runTomes,
        quantity: Math.max(0, toNumber(saved.quantity, 0)), rarity: Math.max(0, toNumber(saved.rarity, 0)),
        infinite: Boolean(saved.infinite) && !isBoss && tier === MAX_MAP_TIER,
        mindscape, mindscapeBoss: clamp(Math.floor(toNumber(saved.mindscapeBoss, 0)), 0, labyrinthBosses.length - 1),
        coveted: Boolean(saved.coveted), // The Shade Covets: this map's Coveted monster has come
        counts: saved.counts !== false, // runs saved before the completion rule always count
        killsRequired, kills: clamp(Math.floor(toNumber(saved.kills, 0)), 0, killsRequired - 1),
        portals: clamp(Math.floor(toNumber(saved.portals, MAP_PORTALS)), 1, mindscape ? MINDSCAPE_PORTALS : MAP_PORTALS),
        seconds: Math.max(0, Math.floor(toNumber(saved.seconds, 0)))
    }
}

// A saved Labyrinth Depths run keeps its own stages; its kill count follows them.
function normalizeSavedRun(saved) {
    if (!saved?.depths) return normalizeMapRun(saved);
    const depths = normalizeDepthsRun(saved.depths),
        run = depths && normalizeMapRun({ ...saved, tier: MAX_MAP_TIER, isBoss: false, mods: [], uniqueMapKey: undefined, tomes: [], finale: [], infinite: false });
    if (!run) return null;
    const done = depths.stages.slice(0, depths.stage).reduce((sum, stage) => sum + (stage.boss ? 1 : stage.monsters), 0);
    return { ...run, depths, killsRequired: depths.stages.reduce((sum, stage) => sum + (stage.boss ? 1 : stage.monsters), 0), kills: done + depths.stageKills }
}

// Total of one map mod in the open map (0 outside maps), e.g. 20 for "−20% to all resistances".
// Her Walls, His Mind (Prestige) scales the "player…" effects down.
function mapModTotal(key) { return (player?.mapRun?.effects[key] || 0) * prestigePlayerModScale(key) }

// One effect of the open unique map (undefined outside unique maps), e.g. 1.25 for "monsterPower".
function uniqueMapEffect(key) { return uniqueMapDefs[player?.mapRun?.uniqueMapKey]?.effect[key] }

// A Reliquary Tome's guaranteed unique: that tier, or the nearest rarer tier your class has a unique in.
function makeTierUnique(tier, itemLevel) {
    while (tier > 0 && !Object.values(uniqueDefs).some(def => def.tier === tier && def.classes.includes(player.classKey))) tier--;
    return makeUnique(itemLevel, true, { minTier: tier, maxTier: tier })
}

// Kills to complete a map: Dweller's Depths adds The Eldersquid as its last one; a Mindscape is MINDSCAPE_PACKS, then its boss.
function runKillsRequired(tier, isBoss, uniqueMapKey, mindscape = false) { return isBoss ? 1 : mindscape ? MINDSCAPE_PACKS + 1 : mapKillsRequired(tier) + (uniqueMapDefs[uniqueMapKey]?.effect.eldersquid ? 1 : 0) }

// A run's packs before its Echoes and boss (tomes.js runFinale), its portals, and the Infinite rank its monsters
// scale by (a Mindscape adds MINDSCAPE_RANK_STEP).
const runPacks = run => run.mindscape ? MINDSCAPE_PACKS : mapKillsRequired(run.tier),
    runMaxPortals = run => run?.mindscape ? MINDSCAPE_PORTALS : MAP_PORTALS,
    runInfiniteRank = run => infiniteRunRank() + (run?.mindscape ? MINDSCAPE_RANK_STEP : 0);

// A Mindscape's "for each pack slain" damage (never its boss) and its Rare monsters' damage as they lose Life.
function mindscapeDamageMore(foe = enemy) {
    const run = player?.mapRun;
    if (!run?.mindscape || !foe) return 1;
    const slain = foe.boss ? 0 : Math.min(MINDSCAPE_ESCALATION_CAP, mapModTotal("monsterEscalation") * run.kills),
        rare = foe.rarity === "Rare" ? mapModTotal("rareEnrage") * (1 - enemyLifeShare(foe)) : 0;
    return (1 + slain / 100) * (1 + rare / 100)
}
// A Mindscape's odds of an Atan-touched Rare: ATAN_TOUCHED_CHANCE, raised by its mods.
const mindscapeAtanChance = run => ATAN_TOUCHED_CHANCE * (1 + run.mods.reduce((sum, mod) => sum + mapModYield(mod, "atan"), 0) / 100);
// Unique tier weights in a Mindscape: Tier 3-0 MINDSCAPE_HIGH_UNIQUE_MORE times likelier (undefined elsewhere: the usual weights).
const mindscapeUniqueWeight = run => run?.mindscape ? tier => uniqueTierWeight(tier, true) * (tier <= 3 ? MINDSCAPE_HIGH_UNIQUE_MORE : 1) : undefined;
// An Infinite map (a Mindscape far less often) turns a map it gives into a Mindscape.
const rollMindscape = (run, biome) => run?.infinite && !run.depths && Math.random() < (run.mindscape ? MINDSCAPE_SELF_SHARE : MINDSCAPE_SHARE) ? makeMindscape(biome) : null;

// A map run's Item Quantity / Rarity (%), with Cartographer's Bog's bonus for every kill so far.
// Infinite maps add INFINITE_RANK_YIELD per Infinite Tier rank.
function runQuantity(run) { return run.quantity + (tomeEffect("escalation", run) || 0) * run.kills + (uniqueMapDefs[run.uniqueMapKey]?.effect.yieldPerKill || 0) * run.kills + (run.infinite ? INFINITE_RANK_YIELD * infiniteRunRank() : 0) }

function runRarity(run) { return run.rarity + (uniqueMapDefs[run.uniqueMapKey]?.effect.yieldPerKill || 0) * run.kills + (run.infinite ? INFINITE_RANK_YIELD * infiniteRunRank() : 0) }

function missingBiomes(tier) {
    const done = player.labyrinth.completed[tier] || [];
    return Object.keys(labyrinthBiomes).filter(biome => !done.includes(biome))
}

// Biome completion: a map counts if it meets its tier band's rarity, and is corrupted where the band asks. Unique maps always count.
const mapBand = tier => MAP_TIER_BANDS.find(band => tier <= band.maxTier);
const mapRarityRank = rarity => ["Normal", "Magic", "Rare", "Unique"].indexOf(rarity);
function countsForBiome(item) {
    if (item.uniqueMapKey) return true;
    const band = mapBand(item.mapTier);
    return mapRarityRank(item.rarity) >= mapRarityRank(band.rarity) && (!band.corrupted || Boolean(item.corrupted))
}
const mapBandRule = tier => `${mapBand(tier).rarity}${mapBand(tier).corrupted ? " Twisted" : ""} maps or better`;

// Why the item in the device can't be opened right now ("" if it can).
function mapOpenBlockedReason(item) {
    const lab = player.labyrinth;
    if (!labyrinthOpen()) return `The Endless Labyrinth is shut: ${zoneLockText("labyrinth")}.`;
    if (player.mapRun) return "Finish or abandon your current map first.";
    if (!item) return "Place a map or Boss Key in the device.";
    if (lootQueue.length) return "Deal with your full inventory first.";
    if (overburdened()) return OVERBURDENED_BLOCK;
    if (item.mapTier > labOpenTier()) return `Tier ${item.mapTier} is sealed. Defeat the Tier ${labOpenTier()} boss to go deeper.`;
    // Tiers a character in this browser has beaten need no biomes first (Labyrinth memory).
    if (item.bossKey && !lab.bossesDefeated.includes(item.mapTier) && !labTierRemembered(item.mapTier)) {
        const missing = missingBiomes(item.mapTier);
        if (missing.length) return `Complete a Tier ${item.mapTier} ${missing.map(biome => labyrinthBiomes[biome].name).join(", ")} map (${mapBandRule(item.mapTier)}) before facing this boss.`
    }
    return ""
}

function slotMap(id, switchTab = false) {
    const item = getItem(id);
    if (!isMapItem(item) || !player.maps.includes(item)) return;
    player.deviceMapId = id;
    if (switchTab) showLabyrinth();
    renderAll()
}

function unslotMap() {
    player.deviceMapId = null;
    renderAll()
}

// Once the Tier 10 boss is down, every Tier 10 map (not Boss Keys) opens as an Infinite map.
const opensInfinite = item => Boolean(item) && infiniteUnlocked() && !item.bossKey && item.mapTier === MAX_MAP_TIER;

function openMap() {
    const item = getItem(player.deviceMapId),
        reason = mapOpenBlockedReason(item);
    if (reason) {
        notice(reason);
        renderAll();
        return
    }
    if (!ensureSkillWeapon()) return renderAll();
    player.maps = player.maps.filter(entry => entry.id !== item.id);
    player.deviceMapId = null;
    refreshMindscapeMods(item);
    const mods = item.mods.map(mod => ({ ...mod }));
    player.mapRun = {
        name: item.name, biome: item.biome, tier: item.mapTier, isBoss: Boolean(item.bossKey), infinite: opensInfinite(item), counts: countsForBiome(item), uniqueMapKey: item.uniqueMapKey, mods, effects: mapEffects(mods),
        mindscape: Boolean(item.mindscape), mindscapeBoss: roll(0, labyrinthBosses.length - 1),
        quantity: getMapQuantity(item), rarity: getMapRarity(item),
        killsRequired: runKillsRequired(item.mapTier, Boolean(item.bossKey), item.uniqueMapKey, Boolean(item.mindscape)), kills: 0, portals: item.mindscape ? MINDSCAPE_PORTALS : MAP_PORTALS,
        itemRarity: item.rarity // the card shown in the device while the map is open
    };
    applyRunTomes(player.mapRun, item);
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    player.zone = "wastes";
    player.attackMeter = 0;
    freshForRun(); // after the run is set, so map mods that lower maximum Life, Mana or Energy Shield count
    logProgressOnOpen(player.mapRun);
    enemy = createEnemy();
    player.combatActive = true;
    showStage();
    renderAll()
}

function abandonMap(confirmed = false) {
    const run = player.mapRun;
    if (!run) return;
    if (!confirmed) return void confirmPopup(run.depths ? { title: "Abandon the Depths?", text: "The run is lost, along with every boss left in it.", ok: "Abandon", danger: true, run }
        : { title: "Abandon this map?", text: "It is lost, along with anything left inside.", ok: "Abandon", danger: true, run }).then(yes => { if (yes && player?.mapRun === run) abandonMap(true) });
    track("mapsFailed");
    labyrinthSession.failed++;
    refundBossAttempt(player.mapRun);
    player.mapRun = null;
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    player.combatActive = false;
    enemy = null;
    renderAll()
}

// A death inside a map (or leaving it for Town) spends one of its portals; with none left the map is lost.
function useMapPortal() {
    const run = player.mapRun;
    if (run.depths) return depthsDeath();
    run.portals--;
    if (run.portals > 0) {
        notice(`${run.portals} portal${run.portals === 1 ? "" : "s"} left into ${run.name}.`);
        return
    }
    track("mapsFailed");
    labyrinthSession.failed++;
    showToast(`<span class="toast-label">Map failed</span><b>${escapeHtml(run.name)}</b><small>No portals left</small>`, "failed");
    refundBossAttempt(run);
    player.mapRun = null;
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    enemy = null
}

// How much harder the open map's monsters hit than a level-50 Zone 5 monster.
function mapMonsterDamage(run) { return MAP_BASE_DAMAGE * mapMonsterPower(run.tier, "damage") *(uniqueMapEffect("monsterPower") || 1) * (1 + mapModTotal("monsterDamage") / 100) * (uniqueMapEffect("monsterDamage") || 1) * (run.infinite ? infiniteEnemyDamageMore(runInfiniteRank(run)) : 1) * tomeGrowth(run) }
// How much more Life the open map's monsters have than a level-50 Zone 5 monster.
function mapMonsterLife(run) { return MAP_BASE_LIFE * mapMonsterPower(run.tier) * (uniqueMapEffect("monsterPower") || 1) * (1 + mapModTotal("monsterLife") / 100) * (uniqueMapEffect("monsterLife") || 1) * (run.infinite ? infiniteEnemyMore(runInfiniteRank(run)) : 1) * tomeGrowth(run) }
// The one figure the game shows for the open map's monster power: everything above (tier, map base, map mods,
// unique map, Infinite rank, Tomes), as "+N%" over a level-50 Zone 5 monster. Depths paths are Tier 10 by your rank.
function mapRunPowerPercent(run, kind = "life") {
    const more = run.depths ? depthsMonsterPower(MAX_MAP_TIER, kind) * (kind === "damage" ? infiniteEnemyDamageMore : infiniteEnemyMore)(depthsRank()) : kind === "damage" ? mapMonsterDamage(run) : mapMonsterLife(run);
    return Math.round((more - 1) * 100)
}

// A level-50 Zone 5 monster's Life: the base every map monster scales from.
const mapBaseMonsterLife = () => zones.wastes.hp * ZONE_MONSTER_LIFE * (1 + (zones.wastes.max - zones.wastes.min) * .12);

// ----- Labyrinth boss trial -----
// The boss's Life over its enrage time: the damage per second that kills it before it enrages ("DPS needed").
// For a Boss Key in hand this counts the key's own mods (Tomes placed at the device can add more).
const labEnrageSeconds = tier => LAB_ENRAGE_SECONDS[mapBandIndex(tier)];
function bossKeyDpsNeeded(item) {
    const lifeMore = 1 + item.mods.filter(mod => mod.key === "monsterLife").reduce((sum, mod) => sum + mod.value, 0) / 100,
        life = mapBaseMonsterLife() * MAP_BASE_LIFE * mapMonsterPower(item.mapTier) * lifeMore * BOSS_LIFE * MAP_BOSS_LIFE_MORE;
    return Math.round(life / labEnrageSeconds(item.mapTier))
}

// Once per second of a Labyrinth boss fight (gameTick): wind up the Boss Slam, call the enrage.
// The fight clock (fightSeconds) runs across every portal of the attempt: the boss keeps its wounds until the map ends.
function labBossTick() {
    const seconds = enemy.fightSeconds || 0;
    const every = enemy.labTrial.slamEvery || LAB_SLAM_EVERY;
    if (seconds % every === every - 2) {
        enemy.slamReady = true;
        bossCall("Winding up a slam!")
    }
    if (seconds === enemy.labTrial.enrageAt) bossCall("Enraged!")
}

// A Labyrinth boss trial's clock: a Mindscape's mods bring the enrage sooner and the slams oftener.
function labTrialFor(run) {
    const sooner = mapModTotal("bossEnrageSooner"), oftener = mapModTotal("bossSlamMore");
    return { enrageAt: Math.max(15, labEnrageSeconds(run.tier) - sooner) + prestigeEnrageDelay(), ...(oftener ? { slamEvery: Math.max(4, Math.round(LAB_SLAM_EVERY / (1 + oftener / 100))) } : {}) }
}

// The trial's extra boss damage: LAB_ENRAGE_STEP more every LAB_ENRAGE_EVERY seconds once enraged.
function labBossDamageMore() {
    const trial = enemy?.labTrial, seconds = enemy?.fightSeconds || 0;
    return trial && seconds >= trial.enrageAt ? 1 + LAB_ENRAGE_STEP * (Math.floor((seconds - trial.enrageAt) / LAB_ENRAGE_EVERY) + 1) : 1
}

// ----- Sigils (Boss Keys are earned) -----
// player.labyrinth.sigils: { tier: Sigils toward that tier's next Boss Key }. A key forms whenever a tier's total
// reaches its band's BOSS_KEY_SIGILS (LAB_MEMORY_SIGILS of it, rounded up, once any character in this browser has
// beaten that tier's boss); the rest carries. minMods: the formed key's least mod count.
const labTierRemembered = tier => labBossesBeatenAnywhere().includes(tier),
    bossKeySigils = tier => labTierRemembered(tier) ? Math.ceil(BOSS_KEY_SIGILS[mapBandIndex(tier)] * LAB_MEMORY_SIGILS) : BOSS_KEY_SIGILS[mapBandIndex(tier)];
function gainSigils(tier, amount, minMods) {
    const sigils = player.labyrinth.sigils;
    sigils[tier] = (sigils[tier] || 0) + amount;
    while (sigils[tier] >= bossKeySigils(tier)) {
        sigils[tier] -= bossKeySigils(tier);
        receiveMap(makeBossKey(tier, minMods || undefined))
    }
}

// A Boss Key attempt that ends without the kill (out of portals, or abandoned) gives half a key's Sigils back.
function refundBossAttempt(run) {
    if (!run?.isBoss || run.depths || player.labyrinth.bossesDefeated.includes(run.tier)) return;
    gainSigils(run.tier, bossKeySigils(run.tier) / 2);
    notice(`The Tier ${run.tier} boss stands. Half a key's Sigils (${formatNumber(bossKeySigils(run.tier) / 2)}) return to you.`)
}

function createMapEnemy(run) {
    if (run.depths) return createDepthsEnemy(run);
    const wastes = zones.wastes,
        life = mapMonsterLife(run),
        damage = mapMonsterDamage(run),
        crit = 5 + mapModTotal("monsterCrit"),
        baseHp = mapBaseMonsterLife(),
        baseHit = enemyHitAt("wastes", MAX_LEVEL),
        level = MAX_LEVEL + run.tier;
    // The Eldersquid (Dweller's Depths) is the map's last kill, built like a Labyrinth boss.
    const eldersquid = !run.isBoss && run.kills === run.killsRequired - 1 && uniqueMapEffect("eldersquid"),
        // A Mindscape ends with a Labyrinth boss (picked when it opened), after any Echoes.
        mindscapeBoss = run.mindscape && run.kills === run.killsRequired - 1 && labyrinthBosses[run.mindscapeBoss || 0],
        finale = runFinale(run);
    // Labyrinth Tome Echoes come after the map's packs.
    if (finale) return echoEnemy(finale, run, { hp: Math.floor(baseHp * life * BOSS_LIFE), damage: Math.floor(baseHit * damage * BOSS_DAMAGE), crit: crit + 5, level: level + 2 });
    if (run.isBoss || eldersquid || mindscapeBoss) {
        const boss = eldersquid || mindscapeBoss || labyrinthBosses[run.tier - 1],
            hp = Math.floor(baseHp * life * BOSS_LIFE * MAP_BOSS_LIFE_MORE * (mindscapeBoss ? 1 + mapModTotal("bossLife") / 100 : 1));
        return { name: boss.name, damageType: boss.type, zoneKey: "wastes", level: level + 2, hp, maxHp: hp, damage: Math.floor(baseHit * damage * BOSS_DAMAGE * MAP_BOSS_DAMAGE_MORE), crit: crit + 5, mapEnemy: true, boss: true, eldersquid: Boolean(eldersquid), mindscapeBoss: Boolean(mindscapeBoss),
            labTrial: run.isBoss || mindscapeBoss ? labTrialFor(run) : undefined }
    }
    const pool = zones[labyrinthBiomes[run.biome].zone].enemies,
        foe = pool[roll(0, pool.length - 1)],
        hp = Math.floor(baseHp * life * (wastes.packLife || 1) * (.90 + Math.random() * .20));
    return markTomePack(run, { name: foe.name, damageType: foe.type, zoneKey: "wastes", level, hp, maxHp: hp, damage: Math.floor(baseHit * damage * (wastes.packDamage || 1)), crit, mapEnemy: true })
}

// Extra elemental damage from "Monsters deal X% of their damage as extra <element>" map mods.
// recapParts (optional): each extra part is added for the Killing Blow Summary.
function mapExtraElementalDamage(raw, recapParts = null) {
    return (player.mapRun?.mods || []).filter(mod => (mapModDefs[mod.key]?.effects?.[0]?.[0] || mod.key) === "monsterElemental").reduce((sum, mod) => {
        const extra = raw * mod.value / 100, type = mod.element || "fire", mult = getHitMultiplier(type, extra);
        recapParts?.push({ type, pre: extra, mult });
        return sum + Math.round(extra * mult)
    }, 0)
}

// With the Map Stash full, the lowest-tier plain Normal map that `item` beats (higher tier, or same tier
// and not Normal), so it can be discarded to make room. Never a corrupted, mirrored or slotted map.
function mapToReplace(item) {
    const worst = player.maps.filter(map => !map.bossKey && map.rarity === "Normal" && !map.corrupted && !map.mirrored && map.id !== player.deviceMapId)
        .reduce((low, map) => !low || map.mapTier < low.mapTier ? map : low, null);
    return worst && (item.mapTier > worst.mapTier || (item.mapTier === worst.mapTier && item.rarity !== "Normal")) ? worst : null
}

// dropped = a map that fell from a monster, so the loot filter applies; rewards skip it.
function receiveMap(item, dropped = false) {
    if (dropped && !passesMapFilter(item)) return;
    let toWarband = false;
    const replaced = !item.bossKey && mapStashCount() >= MAP_STASH_LIMIT && mapToReplace(item);
    if (replaced) {
        player.maps = player.maps.filter(map => map !== replaced);
        notice(`Your Map Stash is full: Tier ${replaced.mapTier} Normal map ${replaced.name} is discarded to make room.`)
    }
    if (!item.bossKey && mapStashCount() >= MAP_STASH_LIMIT) {
        // A Unique map that doesn't fit goes to the War Chest's map tabs instead, if one has room.
        if (!item.uniqueMapKey || !stashMapInWarband(item)) {
            notice(`Your Map Stash is full (${MAP_STASH_LIMIT})${item.uniqueMapKey ? " and the War Chest's map tabs are full" : ""}. ${item.name} is left behind.`);
            return
        }
        toWarband = true
    } else player.maps.push(item);
    bgDrop({ map: item });
    track("mapsFound");
    if (!item.bossKey) noteFirstDrop("map");
    if (!item.bossKey && item.rarity === "Rare") showToast(`<span class="toast-label">Rare Item Drop</span><b>${escapeHtml(item.name)}</b><small>Tier ${item.mapTier} map</small>`, "rare", true);
    if (item.uniqueMapKey) showToast(`<span class="toast-label">Unique Map Found!</span><b>${escapeHtml(item.name)}</b><small>Tier ${item.mapTier} ${labyrinthBiomes[item.biome].name} map${toWarband ? " · sent to the War Chest" : ""}</small>`, "unique", true);
    if (item.bossKey) showToast(`<span class="toast-label">Boss Key · Tier ${item.mapTier}</span><b>${escapeHtml(item.name)}</b><small>Open it in the Endless Labyrinth</small>`, "bosskey", true)
}

// Maps dropped inside a map: 70% same tier, 20% one higher, 10% one lower.
function rollDroppedMapTier(tier) {
    const chance = Math.random();
    return clamp(chance < .20 ? tier + 1 : chance < .30 ? tier - 1 : tier, 1, MAX_MAP_TIER)
}

function rollMapDrops() {
    const run = player.mapRun;
    if (run?.depths) return;
    if (run && !run.isBoss) {
        const quantity = 1 + runQuantity(run) / 100;
        if (Math.random() < MAP_DROP_CHANCE * quantity * (uniqueMapEffect("mapFind") || 1) * (tomeEffect("mapFind") || 1)) receiveMap(Math.random() < UNIQUE_MAP_CHANCE ? makeUniqueMap() : tomeMap(rollMindscape(run) || makeMap(rollDroppedMapTier(run.tier))), true);
        rollTomeDrop(run, quantity)
    } else if (!run && player.zone === "wastes" && player.level >= MAP_DROP_LEVEL && Math.random() < OPEN_WORLD_MAP_CHANCE * (labyrinthOpen() ? 1 : PRE_LAB_MAP_MORE)) receiveMap(makeMap(1), true)
}

// A boss drops a Unique, a few Rares (BOSS_RARES, the first with BOSS_HOLY_MODS Holy mods), currency, and two maps of the next tier.
// The Unique is a reward; the Rares are drops and pass the loot filter (receiveFilteredReward).
// A Mindscape's boss: Uniques lean to Tier 3-0, MINDSCAPE_BOSS_RARES Rares that can be Atan-touched (MINDSCAPE_BOSS_ATAN), no maps.
function dropBossLoot(run) {
    const quantity = 1 + runQuantity(run) / 100,
        itemLevel = runItemLevel(run, 2),
        rares = run.mindscape ? MINDSCAPE_BOSS_RARES : BOSS_RARES,
        nextTier = Math.min(MAX_MAP_TIER, run.tier + 1);
    receiveItem(unidentify(makeUnique(itemLevel, true, { tierFor: unidentifiedTier, weight: mindscapeUniqueWeight(run) })), true);
    for (let i = 0; i < rares; i++) {
        const rare = i === 0 ? makeHolyRare(itemLevel, BOSS_HOLY_MODS) : makeItem(randomGearSlot(), "Rare", itemLevel, null, 1, unidentifiedTier);
        receiveFilteredReward(unidentify(run.mindscape ? atanTouch(rare, MINDSCAPE_BOSS_ATAN) : rare))
    }
    ["chaos", "chaos", "exalted"].forEach(dropCurrency);
    if (Math.random() < .25 * quantity) dropCurrency("divine");
    // A Mindscape's boss gives no maps: its completion map follows.
    if (run.mindscape) return;
    receiveMap(makeMap(nextTier));
    receiveMap(makeMap(nextTier))
}

function mapMonsterSlain(defeated) {
    const run = player.mapRun;
    if (run.depths) return depthsMonsterSlain(defeated);
    if (defeated.eldersquid) for (let i = 0; i < 2; i++) receiveItem(makeUnique(runItemLevel(run, 2), true, { maxTier: ELDERSQUID_MAX_UNIQUE_TIER }), true);
    else if (defeated.mindscapeBoss) dropBossLoot(run);
    else if (defeated.boss) {
        dropBossLoot(run);
        return completeMap(run)
    }
    tomeMonsterSlain(defeated, run);
    run.kills++;
    if (run.infinite) gainInfiniteKill(run.mindscape ? MINDSCAPE_KILL_WEIGHT : 1);
    if (run.kills >= run.killsRequired) {
        // A Reliquary Tome's guaranteed unique comes from the map's last monster.
        if (tomeEffect("lastUniqueTier")) receiveItem(makeTierUnique(tomeEffect("lastUniqueTier"), runItemLevel(run)), true);
        return completeMap(run)
    }
    enemy = createEnemy()
}

function gainInfiniteKill(weight = 1) {
    if (!infiniteAtPeak()) return; // held below your peak: no rank progress
    const before = getInfiniteRank();
    player.infiniteKills += weight;
    if (getInfiniteRank() > before) {
        player.maps.forEach(refreshMindscapeMods);
        const point = getInfiniteRank() === 1 || getInfiniteRank() % PRESTIGE_RANKS_PER_POINT === 0;
        showToast(`<span class="toast-label">Ruin</span><b>Ruin ${getInfiniteRank()}</b><small>×${formatNumber(infiniteMore())} more Life, ES, Armour, Evasion and Damage${point ? " · Prestige point gained" : ""}</small>`, "tier");
        if (getInfiniteRank() % INFINITE_REWARD_EVERY === 0) grantInfiniteReward(getInfiniteRank());
        logInfiniteRank(getInfiniteRank())
    }
}

// The rarer Treasures an Infinite reward can give.
const INFINITE_REWARD_TREASURES = ["motebag", "preservedRelicCase", "wealthyTarnoansCoinbag", "nobleTarnoansPurse", "motehoard", "masterpieceLockbox"];

// A Rare (or, 1 in 4, a Heirloom jewel) with `holy` Holy mods: the first `holy` regular mods roll Holy,
// topped up if chase mods took their place. Tries a few times to fit them all.
// slots: only these gear slots (Labyrinth Depths bosses' slot focus).
function makeHolyRare(itemLevel, holy, slots = null) {
    let item;
    for (let tries = 0; tries < 10; tries++) {
        const slot = slots ? randomGearSlot(slots) : Math.random() < .25 ? "heirloom" : randomGearSlot(GEAR_SLOTS.filter(slot => slot !== "heirloom"));
        let left = holy;
        // Other mods roll as unidentified drops do, but never Holy (their Holy weight folds into Augmented), so the count stays exact.
        // Each pick reads the profile: Holy only (mods weighted by their Holy tier) until `holy` regular mods are Holy.
        const holyMods = mods => mods.filter(mod => mod.tier === "Divine" && !isChaseMod(mod)).length,
            tierFor = Object.assign(() => "Divine", { profile: (level, current) => holyMods(current.mods) < holy ? { Divine: 1 } : { ...unidentifiedTier.profile(level), cap: "Exalted" } }),
            count = () => item.mods.filter(mod => mod.tier === "Divine").length;
        item = makeItem(slot, "Rare", itemLevel, null, 1, tierFor);
        while (count() < holy && item.mods.length < maxMods(item)) {
            const added = rollAffixes(item, 1, itemLevel, { chase: false, tierFor });
            if (!added.length) break;
            item.mods.push(...added)
        }
        item.name = buildItemName(item);
        if (count() >= holy) break
    }
    return item
}

// Every INFINITE_REWARD_EVERY ranks: one of a Holy Rare/Heirloom (2-3 Holy mods, 10% chance of 4),
// a Tier 3-0 Unique, or 1-2 rare Treasures; always INFINITE_REWARD_MAPS Tier 10 maps too.
function grantInfiniteReward(rank) {
    const itemLevel = Math.min(ITEM_LEVEL_CAP, ruinItemLevel(rank) + 2),
        kind = roll(0, 2);
    let what;
    if (kind === 0) {
        // Prestige Omens can add a Holy mod, a better Unique band and an extra Treasure.
        const holy = Math.min(4, (Math.random() < .10 ? 4 : roll(2, 3)) + (prestigeJuice("rewardHoly") ? 1 : 0)),
            item = makeHolyRare(itemLevel, holy);
        receiveItem(item, true);
        what = `${item.name} (${item.mods.filter(mod => mod.tier === "Divine").length} Holy mods)`
    } else if (kind === 1) {
        const item = makeUnique(itemLevel, true, { minTier: 0, maxTier: prestigeJuice("rewardUniqueTier") ? 2 : 3 });
        receiveItem(item, true);
        what = item.name
    } else {
        const keys = Array.from({ length: roll(1, 2) + (prestigeJuice("rewardTreasure") ? 1 : 0) }, () => INFINITE_REWARD_TREASURES[roll(0, INFINITE_REWARD_TREASURES.length - 1)]);
        keys.forEach(dropTreasure);
        what = keys.map(key => treasureDefs[key].name).join(" and ")
    }
    for (let i = 0; i < INFINITE_REWARD_MAPS; i++) receiveMap(makeMap(MAX_MAP_TIER));
    showToast(`<span class="toast-label">Ruin ${rank} reward</span><b>${escapeHtml(what)}</b><small>+ ${INFINITE_REWARD_MAPS} Tier ${MAX_MAP_TIER} maps</small>`, "unique")
}

function completeMap(run) {
    const lab = player.labyrinth;
    player.mapRun = null;
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    player.combatActive = false;
    player.attackMeter = 0;
    enemy = null;
    lab.lastCleared = run.tier;
    let roamer = false;
    addDepthsCharge(mapDepthsCharge(run) * (tomeEffect("depthsCharge", run) || 1) * (1 + prestigeJuice("depthsFill")));
    if (run.mindscape && !run.failed) prestigeBossKill(); // a Mindscape ends on its boss
    if (run.isBoss) {
        const boss = labyrinthBosses[run.tier - 1],
            firstKill = !lab.bossesDefeated.includes(run.tier);
        if (firstKill) {
            lab.bossesDefeated.push(run.tier);
            rememberLabBosses([run.tier]);
            showToast(`<span class="toast-label">${escapeHtml(boss.name)} · Tier ${run.tier}</span><b>Brilliance Mote Earned!</b><small>${getBrillianceMotesAvailable()} unspent · ${getBrillianceMotes()} / ${MAX_MAP_TIER} earned</small>`, "brilliance");
            // The first Labyrinth boss opens Brilliance: offer the Path choice.
            if (!player.brilliancePath) openPathPicker(run.tier === 1)
        }
        track("bossKills");
        labyrinthSession.bosses++;
        rollChaseRune("endgame", CHASE_FIND_CHANCE.bossKey);
        // A boss beaten at or past this character's own unlocked tier (shared access lets it skip ahead) opens the next one.
        if (run.tier >= lab.frontier && run.tier < MAX_MAP_TIER) {
            lab.frontier = run.tier + 1;
            showToast(`<span class="toast-label">${escapeHtml(boss.name)} defeated</span><b>Tier ${lab.frontier} unlocked</b><small>${labTierRemembered(lab.frontier) ? "Earn" : "Complete every biome, and earn"} a Tier ${lab.frontier} Boss Key from Sigils</small>`, "tier")
        } else if (run.tier === MAX_MAP_TIER && firstKill) {
            showToast(`<span class="toast-label">${escapeHtml(boss.name)} defeated</span><b>The Labyrinth is conquered</b><small>Tier 10 stays open for farming</small>`, "tier")
        } else showToast(`<span class="toast-label">Boss defeated</span><b>${escapeHtml(boss.name)}</b><small>Tier ${run.tier}</small>`, "tier")
    } else {
        track("mapsCompleted");
        labyrinthSession.completed++;
        labyrinthSession.lastClear = run.seconds || 0;
        labyrinthSession.clearSeconds += run.seconds || 0;
        const done = lab.completed[run.tier] ||= [],
            newBiome = !done.includes(run.biome) && run.counts;
        if (newBiome) done.push(run.biome);
        // Sigils: a counted map at an open tier whose boss this character hasn't beaten earns 1 + Item Quantity/100
        // toward that tier's Boss Key (more where a unique map or Scryer's Tome favours Boss Keys).
        const sigilsEarned = run.counts && !run.infinite && run.tier <= labOpenTier() && !lab.bossesDefeated.includes(run.tier) ?
            (1 + Math.max(0, runQuantity(run)) / 100) * (uniqueMapDefs[run.uniqueMapKey]?.effect.bossKeyChance || 1) * (tomeEffect("bossKeyChance", run) || 1) : 0;
        if (sigilsEarned) gainSigils(run.tier, sigilsEarned, tomeEffect("bossKeyMinMods", run) || uniqueMapDefs[run.uniqueMapKey]?.effect.bossKeyMinMods);
        if (run.uniqueMapKey && !uniqueMapsCompleted().includes(run.uniqueMapKey)) {
            writeStoredJson(UNIQUE_MAPS_DONE_KEY, [...uniqueMapsCompleted(), run.uniqueMapKey]);
            Object.values(SPECIAL_CRAFTS).filter(def => def.unlock === run.uniqueMapKey).forEach(def => notice(`Special Craft unlocked at the Crafting Bench: ${def.name}.`))
        }
        const missing = missingBiomes(run.tier),
            left = missing.length,
            biome = left ? missing[roll(0, left - 1)] : randomBiome();
        // Completion reward: a map of the same tier, of a biome still needed at that tier if any (in Infinite maps, at times a Mindscape).
        receiveMap(tomeMap(rollMindscape(run, biome) || makeMap(run.tier, rollMapItemRarity(), biome), run));
        tomeMapComplete(run);
        roamer = roamerMapComplete(run);
        showToast(`<span class="toast-label">Map complete · Tier ${run.tier}</span><b>${escapeHtml(run.name)}</b><small>${!run.counts && missing.includes(run.biome) ? `Didn't count: Tier ${run.tier} needs ${mapBandRule(run.tier)}` : left ? `${5 - left}/5 biomes cleared this tier` : "All biomes cleared"}${sigilsEarned ? ` · +${formatNumber(sigilsEarned)} Sigils` : ""}</small>`, "map")
    }
    // The Roamer's offer waits for your choice before Auto-Run goes on (see closeRoamer).
    if (player.autoRunMaps && !run.isBoss && !roamer && autoRunNextMap(run.tier, run.infinite)) return;
    showLabyrinth()
}

// Auto-Run never runs during or after a Boss Arena, and can't be switched on while one is open.
const autoRunLockedByBoss = () => Boolean(player.mapRun?.isBoss);

// Auto-Run: after a clear, open the next map of the same or a lower tier (never a Boss Key).
// After an Infinite map only maps that open as Infinite maps count.
// Prefers the map in the device, then the cleared tier, then biomes still needed, then quantity. Never the map on the cursor.
function nextAutoRunMap(maxTier, infinite = false) {
    const usable = player.maps.filter(item => !(heldItem?.kind === "map" && heldItem.id === item.id) && !item.bossKey && !item.mindscape && item.mapTier <= maxTier && (!infinite || opensInfinite(item)) && !mapOpenBlockedReason(item));
    if (!usable.length) return null;
    const missing = tier => missingBiomes(tier),
        score = item => (item.id === player.deviceMapId ? 1e6 : 0) + item.mapTier * 1e4 + (missing(item.mapTier).includes(item.biome) && countsForBiome(item) ? 1e3 : 0) + getMapQuantity(item);
    return usable.reduce((best, item) => score(item) > score(best) ? item : best)
}

function autoRunNextMap(maxTier, infinite = false) {
    if (lootQueue.length) {
        notice("Auto-Run paused: your inventory is full.");
        return false
    }
    if (overburdened()) {
        showOverburdened();
        return false
    }
    const next = nextAutoRunMap(maxTier, infinite);
    if (!next) {
        notice(infinite ? `Auto-Run stopped: no Tier ${MAX_MAP_TIER} maps left for Ruin.` : `Auto-Run stopped: no Tier ${maxTier} or lower maps left.`);
        return false
    }
    player.deviceMapId = next.id;
    if (player.tomeAutoFill) refillTomes();
    openMap();
    return Boolean(player.mapRun)
}

// ----- Endless Labyrinth: rendering -----
function mapRunTitle(run) { return run.depths ? `Labyrinth Depths · Ruin ${depthsRank()}` : run.isBoss ? `Boss Arena · Tier ${run.tier}` : `${labyrinthBiomes[run.biome].name} · ${run.mindscape ? `Mindscape · Ruin ${runInfiniteRank(run)}` : run.infinite ? `Ruin ${runInfiniteRank(run)}` : `Tier ${run.tier}`}` }

function renderMapBanner() {
    const run = player.mapRun,
        banner = el("mapBanner");
    banner.hidden = !run;
    if (!run) return;
    banner.classList.toggle("one-row", !run.depths);
    if (run.depths) {
        banner.dataset.biome = "boss";
        return setHtml("mapBanner", depthsBannerHtml(run))
    }
    const remaining = run.killsRequired - run.kills,
        main = run.isBoss ? `<div class="map-banner-count">Defeat <b>${escapeHtml(labyrinthBosses[run.tier - 1].name)}</b></div>` :
            `<div class="map-banner-count"><b>${remaining}</b> pack${remaining === 1 ? "" : "s"} remaining</div><div class="bar map-progress"><span style="width:${percent(run.kills, run.killsRequired)}%"></span></div>`;
    banner.dataset.biome = run.isBoss ? "boss" : run.biome;
    // One row: progress only (the map's name, Quantity, Rarity and Portals live in the Labyrinth panel).
    setHtml("mapBanner", `<div class="map-banner-row">${main}</div>`)
}

function mapCardTags(item, inDevice) {
    return [
        item.bossKey ? "Boss Key" : item.mindscape ? `<span class="mindscape-tag" data-tip="Ruin +${MINDSCAPE_RANK_STEP}. ${MINDSCAPE_PORTALS} portals. Ends with a Labyrinth boss. Havoc and Twisted Motes only.">Mindscape</span>` : `Tier ${item.mapTier} Map`,
        item.corrupted && `<span class="twisted-tag">Twisted</span>`,
        item.mirrored && `<span class="mirrored-tag" data-tip="Mirrored: an exact copy that can't be modified in any way">Mirrored</span>`,
        item.bossKey && `<span data-tip="Boss Key mods can never be changed">Unmodifiable</span>`,
        !inDevice && player.deviceMapId === item.id && "In Device"
    ].filter(Boolean).join(" • ")
}

function renderMapCard(item, inDevice = false) {
    refreshMindscapeMods(item);
    const detail = item.bossKey ? `Tier ${item.mapTier} boss: ${escapeHtml(labyrinthBosses[item.mapTier - 1].name)}` : item.mindscape ? `${labyrinthBiomes[item.biome].name} · ${MINDSCAPE_PACKS} packs, then a Labyrinth boss` : `${labyrinthBiomes[item.biome].name} · ${runKillsRequired(item.mapTier, false, item.uniqueMapKey)} monsters`,
        mods = [...mapEffectText(item).map(line => `<span class="unique-effect">${escapeHtml(line)}</span>`), ...item.mods.map(formatMod)].join("<br>") || `<span class="tiny">No modifiers</span>`,
        inWarband = isInWarband(item),
        slotButton = isCompanyItem(item) ? "" : inWarband ? `<button data-action="withdraw" data-id="${item.id}">Take to Map Stash</button>` :
            inDevice ? `<button data-action="unslot-map" data-id="${item.id}">Remove</button>` :
            `<button data-action="slot-map" data-id="${item.id}" ${player.deviceMapId === item.id ? "disabled" : ""}>${player.deviceMapId === item.id ? "In Device" : "Place in Device"}</button>` +
            (!el("hoardModal").hidden && chestAccepts(chestTab, item) ? `<button data-action="deposit" data-id="${item.id}">Store in War Chest</button>` : "");
    return `<div class="item-card"><article class="item map-item ${item.rarity.toLowerCase()} ${item.corrupted ? "corrupted" : ""} ${item.mirrored ? "mirrored" : ""} ${item.bossKey ? "boss-key" : ""} ${item.mindscape ? "mindscape" : ""}" data-biome="${item.biome}" data-map-drag="${item.id}">
            ${itemTopBar(item)}
            <strong class="item-name">${escapeHtml(item.name)}</strong>
            <span class="item-rarity">${item.rarity} • ${mapCardTags(item, inDevice)}</span>
            <span class="item-slot">${detail}</span>
            <div class="map-yield"><span>Item Quantity <b>+${getMapQuantity(item)}%</b></span><span>Item Rarity <b>+${getMapRarity(item)}%</b></span></div>
            <div class="mods">${mods}</div>
            <div class="item-actions">${slotButton}</div>
        </article>${inDevice ? craftRail(item) : ""}</div>`
}

const mapOrder = (a, b) => Number(b.bossKey) - Number(a.bossKey) || b.mapTier - a.mapTier || a.biome.localeCompare(b.biome);
function sortedMaps() { return [...player.maps].sort(mapOrder) }

// Labyrinth list state (not saved): the tier filter (0 = all; set each time the Labyrinth comes into view, and for
// each character loaded, to labStartTier), the Maps / Boss Keys tab, and Hide Warband (leaves out War Chest maps).
let labTier = 0, labListTab = "maps", labHideHoard = false, labShownFor = null;
// The rail's Mindscape box (shown only while you hold a Mindscape) filters to Mindscapes; Tier 10 leaves them out.
const MINDSCAPE_RAIL = MAX_MAP_TIER + 1,
    labTierHolds = (tier, map) => tier === MINDSCAPE_RAIL ? Boolean(map.mindscape) : map.mapTier === tier && !map.mindscape;
// The Maps and Tomes search tabs (kept while you play, not saved): a regex, or plain text when it doesn't parse.
let labMapSearch = "", labTomeSearch = "";
// A leading "!" inverts it, as in PoE map regexes: "!regen|resist" keeps only what does NOT match (re.neg).
function labSearchRe(query) {
    const q = String(query ?? "").trim(), neg = q.startsWith("!"),
        re = searchRegex(neg ? q.slice(1) : q);
    if (re) re.neg = neg;
    return re
}
const labSearchHit = (re, hay) => re.test(hay) !== re.neg;
// A map matches on every line its card shows (itemSearchLines, items.js).
const labMapHay = map => itemSearchLines(map).join(" | ");
// "15 (32)" while a search is on: matches, then all.
const labSearchCount = (found, total, re) => re ? `${found} (${total})` : `${total}`;
// Under a matching map's name: the mod lines the search hit, the hit underlined.
const labMapHits = (map, re) => re && !re.neg ? map.mods.map(formatModPlain).filter(line => re.test(line)).map(line => `<em class="map-chip-hit">${escapeHtml(line).replace(new RegExp(re.source, "gi"), hit => hit ? `<mark>${hit}</mark>` : hit)}</em>`).join("") : "";
// The tier the Labyrinth opens on: the character's last cleared map tier (if still open to it), else its push tier.
const labStartTier = () => Math.min(player.labyrinth.lastCleared || Infinity, labOpenTier());

// The Labyrinth's list: your Map Stash plus the War Chest's maps.
function labMaps() {
    const hoard = !labHideHoard ? chestMaps() : [];
    return [...player.maps, ...hoard].sort(mapOrder)
}

// A tier's boss, as the Labyrinth shows it: beaten; biomes still to clear; Sigils still to gather (no Boss Key for it
// in the Map Stash, device or War Chest); or a key in hand.
const holdsBossKey = tier => [...player.maps, ...chestMaps()].some(item => item.bossKey && item.mapTier === tier);
function labBossStatus(tier) {
    const lab = player.labyrinth, left = 5 - (lab.completed[tier] || []).length;
    if (lab.bossesDefeated.includes(tier)) return "Defeated";
    if (left > 0 && !labTierRemembered(tier)) return `Clear ${left} more biome${left === 1 ? "" : "s"}, then use a Boss Key`;
    return holdsBossKey(tier) ? "Ready: use a Boss Key" : "Get Sigils"
}

// Click or drop a map from the list: a Hoard map moves to your Map Stash first (if it has room).
function pickLabMap(id) {
    if (warbandEntryById(id)) withdrawItem(id);
    if (player.maps.some(item => item.id === id)) slotMap(id)
}


// Opens the Town on the Endless Labyrinth side of the Expedition tile.
function showLabyrinth() {
    player.expeditionMode = "labyrinth";
    showStage()
}

// The Expedition tile shows the world map or the Labyrinth. An open map always shows the Labyrinth;
// otherwise the world map opened from the Labyrinth shows over it until closed.
function expeditionShowsLabyrinth() {
    return Boolean(player.mapRun) || (labyrinthOpen() && player.expeditionMode === "labyrinth" && !worldMapOpen)
}

// Begin Combat on a zone's map card: picks the zone and sets out in one click.
function beginZone(key) {
    selectZone(key);
    if (player.zone !== key) return;
    player.expeditionMode = "zones";
    worldMapOpen = false;
    beginCombat()
}

// The Labyrinth's node on the open map switches the tile to the Labyrinth.
function pickExpeditionLabyrinth() {
    if (!labyrinthOpen()) return notice(`The Labyrinth is shut: ${zoneLockText("labyrinth")}.`);
    player.expeditionMode = "labyrinth";
    setWorldMapOpen(false)
}

// Open World Map, in the Labyrinth's corner: views the world map without leaving the Labyrinth (closing it
// returns there; only Begin Combat on a zone leaves). Not while a map is open.
function seeWorldMap() {
    if (player.mapRun) return;
    setWorldMapOpen(true)
}

function renderExpeditionMode() {
    const lab = expeditionShowsLabyrinth(),
        inView = lab && activeTab === "town";
    if (inView && labShownFor !== player) labTier = labStartTier();
    labShownFor = inView ? player : null;
    el("townExpedition").classList.toggle("lab-shown", lab);
    if (typeof syncPageState === "function") syncPageState(); // events.js
    el("worldMap").hidden = lab;
    el("expeditionLabyrinth").hidden = !lab
}

// The Map Device while a map is open: the map's card in the slot, its Tomes greyed under a lock, Resume and Abandon below.
// The card leaves out the Tome lines (the Tome slots show them on hover; the combat panel still lists them).
const MAP_RUN_LOCK = `<svg class="map-run-lock" viewBox="0 0 48 56" aria-hidden="true"><path d="M13 25V17a11 11 0 0 1 22 0v8" fill="none" stroke="#0b0a09" stroke-width="8"/><path d="M13 25V17a11 11 0 0 1 22 0v8" fill="none" stroke="#a8874e" stroke-width="4.5"/><rect x="5" y="24" width="38" height="29" rx="3" fill="#2c2620" stroke="#0b0a09" stroke-width="2"/><rect x="7.5" y="26.5" width="33" height="24" rx="2" fill="none" stroke="#b8914f" stroke-width="1.4"/><circle cx="24" cy="36" r="4" fill="#0b0a09"/><path d="M22 38h4l1.4 8h-6.8z" fill="#0b0a09"/><circle cx="11" cy="30" r="1.3" fill="#e0bb72"/><circle cx="37" cy="30" r="1.3" fill="#e0bb72"/><circle cx="11" cy="47" r="1.3" fill="#e0bb72"/><circle cx="37" cy="47" r="1.3" fill="#e0bb72"/></svg>`;
// A run opened before itemRarity was stored reads its rarity back from what it carries.
const openMapRarity = run => run.itemRarity || (run.uniqueMapKey ? "Unique" : run.isBoss || run.mindscape || run.mods.length > 2 ? "Rare" : run.mods.length ? "Magic" : "Normal");
function openMapDeviceHtml(run) {
    const rarity = openMapRarity(run),
        progress = run.isBoss ? `Boss: ${escapeHtml(labyrinthBosses[run.tier - 1].name)}` : `Packs Slain <b>${run.kills} / ${run.killsRequired}</b>`,
        mods = [...mapEffectText({ ...run, tomes: [] }).map(line => `<span class="unique-effect">${escapeHtml(line)}</span>`), ...run.mods.map(formatMod)].join("<br>") || `<span class="tiny">No modifiers</span>`,
        tomes = Array.from({ length: player.tomeSlots.length }, (_, i) => {
            const def = TOME_DEFS[(run.tomes || [])[i]];
            return def ? `<span class="tome-slot filled tier-${def.tier}" data-tip="${escapeHtml(`${def.name}\n${def.text}\nAt work in this map.`)}"><span class="tome-slot-name">${escapeHtml(tomeCategories[def.category].name.replace(/ Tome$/, ""))}</span><span class="tome-slot-uses">${TOME_TIERS[def.tier]} · in this map</span></span>` : `<span class="tome-slot">Tome</span>`
        }).join("");
    return `<div id="mapDeviceSlot" class="map-slot filled map-run-slot"><div class="item-card"><article class="item map-item ${rarity.toLowerCase()} ${run.isBoss ? "boss-key" : ""} ${run.mindscape ? "mindscape" : ""}" data-biome="${run.biome}">
            <strong class="item-name">${escapeHtml(run.name)}</strong>
            <span class="item-rarity">${rarity} • Map open</span>
            <span class="item-slot">${mapRunTitle(run)}<br><span class="map-run-line">${progress} · Portals <b>${run.portals} / ${runMaxPortals(run)}</b></span></span>
            <div class="map-yield"><span>Item Quantity <b>+${runQuantity(run)}%</b></span><span>Item Rarity <b>+${runRarity(run)}%</b></span></div>
            <div class="mods">${mods}</div>
        </article></div></div>
        <div class="tome-slots map-run-tomes">${tomes}${MAP_RUN_LOCK}</div>
        <div class="map-run-actions"><button id="resumeMapButton" class="primary map-open-button" ${player.combatActive ? "disabled" : ""}>${player.combatActive ? "In Combat" : "Resume Map"}</button><button id="abandonMapButton" class="map-open-button map-run-abandon">Abandon Map</button></div>`
}

function renderLabyrinth() {
    renderExpeditionMode();
    const unlocked = labyrinthOpen();
    const lab = player.labyrinth,
        run = player.mapRun,
        item = getItem(player.deviceMapId),
        reason = mapOpenBlockedReason(item),
        openTier = labOpenTier(),
        // The tier shown below the rail: the selected open tier, else the push tier.
        frontier = labTier && labTier <= openTier ? labTier : openTier;

    const power = stat => Math.round(((stat === "damage" ? MAP_BASE_DAMAGE : MAP_BASE_LIFE) * mapMonsterPower(frontier, stat) - 1) * 100);
    setHtml("labTierLine", unlocked && labTier === MINDSCAPE_RAIL ? labTierBlock(mindscapeTierLine()) : unlocked ? labTierBlock(`<strong>${lab.bossesDefeated.includes(MAX_MAP_TIER) ? "Conquered" : frontier === openTier ? "Current tier" : "Viewing"} · Tier ${frontier}</strong><span>Monsters <b>+${power()}% life</b>, <b>+${power("damage")}% damage</b></span><span><b>${mapKillsRequired(frontier)}</b> packs per map</span><span>Base quantity <b>+${MAP_TIER_QUANTITY * frontier}%</b> / rarity <b>+${MAP_TIER_RARITY * frontier}%</b></span>`) : "");

    let device;
    if (!unlocked) device = `<p class="map-locked">The Labyrinth's gate stays shut until you ${player.level < MAP_UNLOCK_LEVEL ? `reach level ${MAP_UNLOCK_LEVEL}` : `slay the ${gateBosses.labyrinthSentinel.name}`}. Maps you find from level ${MAP_DROP_LEVEL} wait in your Map Stash.</p>`;
    else if (run?.depths) device = depthsActiveHtml(run);
    else if (run) device = openMapDeviceHtml(run);
    else {
        // A map that won't complete its biome says so before you open it.
        const noCount = item && !item.bossKey && !countsForBiome(item) && missingBiomes(item.mapTier).includes(item.biome);
        device = `<div id="mapDeviceSlot" class="map-slot ${item ? "filled" : ""}">${item ? renderMapCard(item, true) : `<span class="map-slot-empty">Map slot</span>`}</div>
            ${tomeSlotsHtml(item)}
                        <button id="openMapButton" class="primary map-open-button" ${reason ? `disabled data-tip="${escapeHtml(reason)}"` : ""}>${item?.bossKey ? "Open Boss Arena" : item?.mindscape ? "Enter Mindscape" : opensInfinite(item) ? "Open Ruin Map" : "Traverse"}</button>
            ${reason && item ? `<p class="tiny map-blocked">${escapeHtml(reason)}</p>` : noCount ? `<p class="tiny map-blocked">Won't complete the Tier ${item.mapTier} ${labyrinthBiomes[item.biome].name}: ${mapBand(item.mapTier).name} need ${mapBandRule(item.mapTier)}.</p>` : ""}`;
    }
    if (unlocked) device += `<label class="auto-run" data-tip="When a map is cleared, open your next map of the same or a lower tier automatically (Boss Keys are never used)"><input type="checkbox" id="autoRunToggle" ${player.autoRunMaps && !autoRunLockedByBoss() ? "checked" : ""} ${autoRunLockedByBoss() ? `disabled data-tip="Auto-Run is unavailable in a Boss Arena"` : ""}> Auto-Run Next Map</label>`;
    // Auto-Fill Tomes: shown with a Tome in the device (or, while ticked, one waiting to be refilled);
    // it can be switched on any time, but not off inside a map.
    if (unlocked && (player.tomeSlots.some(Boolean) || player.tomeAutoFill && player.tomeRefill.some(Boolean))) device += `<label class="auto-run" data-tip="${player.tomeAutoFill && run ? "Auto-Fill Tomes can't be turned off inside a map" : "While Auto-Run is on, refill each Tome that runs out before the next map: the same Tome, else a lower tier of its kind"}"><input type="checkbox" id="tomeAutoFillToggle" ${player.tomeAutoFill ? "checked" : ""} ${player.tomeAutoFill && run ? "disabled" : ""}> Auto-Fill Tomes</label>`;
    setHtml("mapDevice", device);

    // Tier rail, Maps / Boss Keys tabs and the list: Map Stash plus War Chest maps (unless hidden).
    const all = labMaps();
    if (labTier === MINDSCAPE_RAIL && !all.some(map => map.mindscape)) labTier = 0;
    const inTier = all.filter(map => !labTier || labTierHolds(labTier, map)),
        mapRe = labSearchRe(labMapSearch),
        found = mapRe ? inTier.filter(map => labSearchHit(mapRe, labMapHay(map))) : inTier,
        shown = found.filter(map => Boolean(map.bossKey) === (labListTab === "keys")),
        keyCount = inTier.filter(map => map.bossKey).length,
        foundKeys = found.filter(map => map.bossKey).length;
    setHtml("labTierRail", Array.from({ length: MAX_MAP_TIER }, (_, i) => {
        const tier = i + 1,
            state = lab.bossesDefeated.includes(tier) ? "cleared" : tier <= openTier ? "current" : "sealed",
            held = all.filter(map => labTierHolds(tier, map)).length,
            biomes = (lab.completed[tier] || []).length,
            status = state === "cleared" ? "Boss defeated" : state === "sealed" ? "Sealed" : labTierRemembered(tier) ? `No biomes needed · ${labBossStatus(tier)}` : biomes >= 5 ? labBossStatus(tier) : `${biomes}/5 biomes`;
        return `<button class="${state} ${labTier === tier ? "active" : ""}" data-lab-tier="${tier}" data-tip="Tier ${tier} · ${status}\n${mapBand(tier).name}: ${mapBandRule(tier)} complete a biome">${ROMAN[tier]}${held ? `<sup>${held}</sup>` : ""}</button>`
    }).join("") + labMindscapeButton(all) + `<button class="lab-tier-all ${labTier ? "" : "active"}" data-lab-tier="0">All</button>`);
    setHtml("labListTabs", `<button data-lab-list="maps" class="${labListTab === "maps" ? "active" : ""}">Maps <span class="tiny">${labSearchCount(found.length - foundKeys, inTier.length - keyCount, mapRe)}</span></button><button data-lab-list="keys" class="${labListTab === "keys" ? "active" : ""}">Boss Keys <span class="tiny">${labSearchCount(foundKeys, keyCount, mapRe)}</span></button>`);
    setHtml("mapMiniList", shown.length ? shown.map(map => {
        const hoard = isInWarband(map);
        return `<button class="map-chip ${map.rarity.toLowerCase()} ${map.bossKey ? "boss-key" : ""} ${map.mindscape ? "mindscape" : ""} ${player.deviceMapId === map.id ? "selected" : ""}" data-biome="${map.biome}" data-map-drag="${map.id}" data-lab-map="${map.id}" ${hoard ? `data-tip="In your War Chest: click to move it to your Map Stash and into the device"` : ""}><span class="map-chip-tier">${map.mindscape ? "XI" : `T${map.mapTier}`}</span><span class="map-chip-name">${escapeHtml(map.name)}<small>${hoard ? `<span class="map-chip-hoard">War Chest</span>` : ""}${map.bossKey ? "Boss Key" : `${labyrinthBiomes[map.biome].name} · ${map.mindscape ? "Mindscape" : map.rarity}`}${map.corrupted ? " · Twisted" : ""}${map.mirrored ? " · Mirrored" : ""}</small>${labMapHits(map, mapRe)}</span><span class="map-chip-yield">Q +${getMapQuantity(map)}%<br>R +${getMapRarity(map)}%</span></button>`
    }).join("") : `<p class="tiny lab-list-empty">${mapRe && all.length ? `No ${labListTab === "keys" ? "Boss Keys" : "maps"} match your search.` : all.length ? `No ${labListTab === "keys" ? "Boss Keys" : "maps"}${labTier ? ` of Tier ${labTier}` : ""}.` : `No maps yet. They drop in Zone 5 from level ${MAP_DROP_LEVEL}, and from monsters inside the Labyrinth.`}</p>`);
    setHtml("labListFoot", `<span>Map Stash ${mapStashCount()} / ${MAP_STASH_LIMIT} · War Chest ${chestMaps().length}</span><label data-tip="Leave War Chest maps out of the list"><input type="checkbox" id="labHideHoard" ${labHideHoard ? "checked" : ""}> Hide Warband</label>`);

    const done = lab.completed[frontier] || [],
        boss = labyrinthBosses[frontier - 1],
        beaten = lab.bossesDefeated.includes(frontier),
        remembered = labTierRemembered(frontier),
        bossStatus = labBossStatus(frontier),
        keySigils = bossKeySigils(frontier), heldSigils = Math.floor((lab.sigils[frontier] || 0) * 10) / 10,
        sigils = beaten ? "" : `<div class="sigil-gauge" data-fill="${heldSigils / keySigils}" data-notches="${keySigils}" data-tip="Earn Sigils by completing at least ${mapBand(frontier).rarity}${mapBand(frontier).corrupted ? " Twisted" : ""} maps at your current tier. Earn more Sigils based on the map's Item Quantity.

Fill the Sigil bar to access the Tier Boss. Beat them to ascend to the next Labyrinth tier. You keep half your progress on Tier Boss failure.${labTierRemembered(frontier) ? "\nA character in this browser has already beaten this boss, so this key costs a quarter of the usual Sigils." : ""}"><canvas aria-hidden="true"></canvas><span>Sigils ${formatNumber(heldSigils)} of ${keySigils}</span></div>`;
    setHtml("labyrinthProgress", `<div class="lab-progress-head"><span class="tiny">${mapBand(frontier).name}: only <b>${mapBandRule(frontier)}</b> count</span></div>
        ${remembered && !beaten ? `<p class="tiny">A character in this browser has beaten this boss: no biomes are needed before facing it.</p>` : `<div class="lab-biomes">${Object.entries(labyrinthBiomes).map(([key, biome]) => `<span class="lab-biome ${done.includes(key) ? "done" : ""}">${done.includes(key) ? "✓ " : ""}${biome.name}</span>`).join("")}</div>`}${sigils}
        <div class="lab-boss"><span>Boss: <b>${escapeHtml(boss.name)}</b> · <span class="tiny">${bossStatus}</span></span><span class="tiny">${MAP_PORTALS} portals per map</span></div>`);
    if (!beaten) window.sigilGaugeWake?.();
    renderTomeWindow();
    renderDepthsPanel()
}

// The rail's Mindscape box, only while a Mindscape is held (Map Stash or War Chest).
function labMindscapeButton(all) {
    const held = all.filter(map => map.mindscape).length;
    return held ? `<button class="mindscape ${labTier === MINDSCAPE_RAIL ? "active" : ""}" data-lab-tier="${MINDSCAPE_RAIL}" data-tip="Mindscapes · Ruin ${runInfiniteRank({ mindscape: true })}\n${MINDSCAPE_PORTALS} portals. Ends with a Labyrinth boss.">XI<sup>${held}</sup></button>` : ""
}
// A Tier 10 monster's power at an Infinite rank, as "+N%" (the tier line's measure).
const infinitePowerPct = (rank, stat = "life") => Math.round(((stat === "damage" ? MAP_BASE_DAMAGE * infiniteEnemyDamageMore(rank) : MAP_BASE_LIFE * infiniteEnemyMore(rank)) * mapMonsterPower(MAX_MAP_TIER, stat) - 1) * 100);

// The tier line: the tier's (or the Mindscapes') figures on one quiet line, then the Ruin row once Ruin opens.
// CSS centres the block on the Map Device column.
function labTierBlock(info) {
    const ruin = infiniteUnlocked() ? ruinLive(infiniteRunRank(), getInfiniteRank()) : null;
    return `<div class="lab-line"><div class="lab-line-info">${info}${ruin ? `<span class="ruin-yield">${ruin.yield}</span>` : ""}</div>${infiniteRankPicker()}</div>`
}

// The Ruin gauge's verdict: the share of your peak's Ruin monster scaling a rank carries. On a log scale, so the bands
// spread along the slider instead of piling up near your peak; each band has its colour (--ruin-1..5 in styles.css).
const RUIN_VERDICTS = [[.9, "Slightly eased", 4], [.7, "Eased", 3], [.4, "Comfortable", 2], [-Infinity, "Trivial", 1]];
const ruinShare = (rank, peak) => peak > 0 ? Math.log(infiniteEnemyMore(rank)) / Math.log(infiniteEnemyMore(peak)) : 1;
function ruinVerdict(rank, peak) {
    if (rank >= peak) return ["At your peak", 5];
    const share = ruinShare(rank, peak);
    return RUIN_VERDICTS.find(([cut]) => share >= cut).slice(1)
}
// The gauge's track: its colour stops sit where the verdict changes, so the colour under the thumb is the verdict's.
function ruinTrack(peak) {
    const at = cut => { for (let r = 0; r <= peak; r++) if (ruinShare(r, peak) >= cut) return r / Math.max(1, peak) * 100; return 100 },
        [a, b, c] = [.4, .7, .9].map(at), stop = (pct, band) => `var(--ruin-${band}) ${pct.toFixed(1)}%`;
    return `linear-gradient(90deg, ${[stop(0, 1), stop(a - 3, 1), stop(a + 3, 2), stop(b - 3, 2), stop(b + 3, 3), stop(c - 3, 3), stop(c + 3, 4), stop(86, 4), stop(98, 5)].join(", ")})`
}
// A monster multiplier from a "+N%" figure: ×8.3, ×47, ×4,267, ×123k.
const ruinTimes = pct => { const v = 1 + pct / 100; return v >= 100 ? formatBig(v) : v.toFixed(v >= 10 ? 0 : 1) };
// The parts of the Ruin row that follow the slider while it is dragged (setInfiniteHold).
function ruinLive(rank, peak) {
    const [word, band] = ruinVerdict(rank, peak), held = rank < peak;
    return {
        band, fraction: peak ? (rank / peak).toFixed(4) : 1,
        verdict: `${word}${held ? " <i>· held</i>" : ""}`,
        tip: held ? `Held ${peak - rank} below your peak: packs give no Ruin progress.` : `At your peak: each pack slain counts toward Ruin ${peak + 1} (${INFINITE_KILLS_PER_RANK.toLocaleString()} packs each).`,
        them: `<b>×${ruinTimes(infinitePowerPct(rank))}</b> Life · <b>×${ruinTimes(infinitePowerPct(rank, "damage"))}</b> Damage <span class="ruin-cap">Monsters</span>`,
        yield: `Ruin rewards <b>+${INFINITE_RANK_YIELD * rank}%</b> Quantity and Rarity`
    }
}
// The Ruin row, once Ruin opens: your power, the rank slider (0 to your peak), and the monsters at that rank.
function infiniteRankPicker() {
    if (!infiniteUnlocked()) return "";
    const peak = getInfiniteRank(), rank = infiniteRunRank(), live = ruinLive(rank, peak),
        ticks = Array.from({ length: Math.floor((peak - 1) / INFINITE_REWARD_EVERY) }, (_, i) => `<i style="left:${((i + 1) * INFINITE_REWARD_EVERY / peak * 100).toFixed(2)}%"></i>`).join("");
    return `<div class="ruin-row"><span class="ruin-you" data-tip="Your peak Ruin rank grants more Life, Energy Shield, Armour, Evasion and Damage."><span class="ruin-cap">You</span> <b>×${infiniteMore(peak).toFixed(2)}</b></span>`
        + `<span class="ruin-core"><span class="ruin-name">Ruin <b class="infinite-rank-n">${rank}</b></span>`
        + `<span class="infinite-slider ruin-gauge ruin-v${live.band}" style="--track:${ruinTrack(peak)};--f:${live.fraction}" data-tip="Ruin maps, Mindscapes and the Depths run at this rank."><span class="infinite-slider-ticks">${ticks}</span><input type="range" id="infiniteHoldSlider" min="0" max="${peak}" step="1" value="${rank}" aria-label="Ruin rank" ${peak && !player.mapRun ? "" : "disabled"}><span class="ruin-unused"></span><span class="ruin-verdict" data-tip="${live.tip}">${live.verdict}</span></span>`
        + `<span class="infinite-slider-peak">of <b>${peak}</b></span></span><span class="ruin-them">${live.them}</span></div>`
}
// The slider moved: hold that rank (your peak follows it again). Never inside a run.
// Dragging (input) only moves the Ruin row; the rest of the game redraws once, on release (change).
function setInfiniteHold(value, commit = true) {
    if (player.mapRun || !infiniteUnlocked()) return;
    const peak = getInfiniteRank(), next = Math.max(0, Math.min(peak, Math.round(Number(value) || 0))),
        hold = next >= peak ? null : next;
    if (!commit && hold === player.infiniteHold) return;
    player.infiniteHold = hold;
    // While the slider is held the tier line waits (setHtml), so the Ruin row follows here.
    const line = el("labTierLine"), gauge = line.querySelector(".ruin-gauge");
    if (gauge) {
        const live = ruinLive(next, peak), verdict = line.querySelector(".ruin-verdict"), yieldLine = line.querySelector(".ruin-yield");
        line.querySelector(".infinite-rank-n").textContent = next;
        gauge.className = `infinite-slider ruin-gauge ruin-v${live.band}`;
        gauge.style.setProperty("--f", live.fraction);
        verdict.innerHTML = live.verdict;
        verdict.dataset.tip = live.tip;
        line.querySelector(".ruin-them").innerHTML = live.them;
        if (yieldLine) yieldLine.innerHTML = live.yield
    }
    if (!commit) return;
    player.maps.forEach(refreshMindscapeMods);
    const focused = document.activeElement?.id === "infiniteHoldSlider";
    renderAll();
    if (focused) el("infiniteHoldSlider")?.focus()
}

// The tier line while the Mindscape box is picked.
function mindscapeTierLine() {
    const rank = runInfiniteRank({ mindscape: true }),
        power = stat => infinitePowerPct(rank, stat);
    return `<strong>Mindscapes · Ruin ${rank}</strong><span>Monsters <b>+${formatBig(power())}% life</b>, <b>+${formatBig(power("damage"))}% damage</b></span><span><b>${MINDSCAPE_PACKS}</b> packs, then a Labyrinth boss</span><span><b>${MINDSCAPE_PORTALS}</b> portals</span>`
}

function formatModPlain(mod) {
    if (specialCraftDef(mod)) return specialCraftDef(mod).text(mod);
    if (mapModDefs[mod.key]) return mapModDefs[mod.key].text(mod);
    if (chaseModDefs[mod.key]) return chaseModDefs[mod.key].text(mod.value, mod.value2);
    if (twistedChaseDefs[mod.key]) return twistedChaseDefs[mod.key].text(mod.value);
    if (enchantDefs[mod.key]) return enchantDefs[mod.key].text(Math.round(mod.value * 100));
    // Jewel mods read as the stat they add to.
    if (affixDefs[mod.key]?.stat) return formatModPlain(modStat(mod));
    const labels = {
        damage: mod.tier === "Base" ? `${mod.value} Base Physical Damage` : `${mod.value} added Physical Damage`,
        spellDamage: `+${mod.value} Spell Damage`,
        spell: `+${Math.round(mod.value*100)}% Spell Damage`,
        str: `+${mod.value} Strength`,
        dex: `+${mod.value} Dexterity`,
        int: `+${mod.value} Intelligence`,
        allAttributes: `+${mod.value} to All Attributes`,
        life: `+${mod.value} Life`, 
        fire: `+${Math.round(mod.value*100)}% Fire Damage`, 
        lightning: `+${Math.round(mod.value*100)}% Lightning Damage`, 
        cold: `+${Math.round(mod.value*100)}% Cold Damage`, 
        chaos: `+${Math.round(mod.value*100)}% Chaos Damage`, 
        physical: `+${Math.round(mod.value*100)}% increased Physical Damage`, 
        speed: `+${mod.value}% Attack Speed`, 
        localSpeed: `+${mod.value}% increased Weapon Attack Speed`,
        stagger: `${mod.value}% chance to Stagger on Hit`,
        crit: `+${mod.value}% Critical Chance`, 
        regen: `+${mod.value} Life Regen / sec`,
        mana: `+${mod.value} Mana`,
        manaRegen: `+${mod.value} Mana Regen / sec`,
        block: `+${mod.value}% Block Chance`,
        castSpeed: `+${mod.value}% Cast Speed`,
        reservationEff: `${Math.round(mod.value * 100)}% increased Mana Reservation Efficiency`,
        armour: `+${mod.value} Armour`,
        physTaken: `${mod.value} Physical Damage taken from Hits`,
        physReduction: `+${Math.round(mod.value * 100)}% increased Physical Damage Reduction`,
        fireRes: `+${mod.value}% Fire Resistance`,
        coldRes: `+${mod.value}% Cold Resistance`,
        lightningRes: `+${mod.value}% Lightning Resistance`,
        chaosRes: `+${mod.value}% Chaos Resistance`,
        elementalRes: `+${mod.value}% to All Elemental Resistances`,
        physAsChaos: `${Math.round(mod.value * 100)}% of Physical Damage taken as Chaos Damage`,
        physAsFire: `${Math.round(mod.value * 100)}% of Physical Damage taken as Fire Damage`,
        physAsCold: `${Math.round(mod.value * 100)}% of Physical Damage taken as Cold Damage`,
        physAsLightning: `${Math.round(mod.value * 100)}% of Physical Damage taken as Lightning Damage`,
        chaosAsFire: `${Math.round(mod.value * 100)}% of Chaos Damage taken as Fire Damage`,
        chaosAsCold: `${Math.round(mod.value * 100)}% of Chaos Damage taken as Cold Damage`,
        chaosAsLightning: `${Math.round(mod.value * 100)}% of Chaos Damage taken as Lightning Damage`,
        chaosAsPhysical: `${Math.round(mod.value * 100)}% of Chaos Damage taken as Physical Damage`,
        physToChaos: `Converts ${Math.round(mod.value * 100)}% of Physical Damage to Chaos Damage`,
        physToFire: `Converts ${Math.round(mod.value * 100)}% of Physical Damage to Fire Damage`,
        physToCold: `Converts ${Math.round(mod.value * 100)}% of Physical Damage to Cold Damage`,
        physToLightning: `Converts ${Math.round(mod.value * 100)}% of Physical Damage to Lightning Damage`,
        energyShield: `+${mod.value} Energy Shield`,
        evasion: `+${mod.value} Evasion Rating`,
        localPhys: `${mod.value} added Weapon Physical Damage`,
        localPhysPct: `+${Math.round(mod.value * 100)}% increased Weapon Physical Damage`,
        localSpellPct: `+${Math.round(mod.value * 100)}% increased Weapon Spell Damage`,
        lifeOnKill: `Recover ${Math.round(mod.value * 100)}% of maximum Life on kill`,
        localDefencePct: `+${Math.round(mod.value * 100)}% increased ${mod.defence || "Armour, Evasion or Energy Shield"}`,
        attackDamage: `+${Math.round(mod.value * 100)}% increased Attack Damage`,
        elemental: `+${Math.round(mod.value * 100)}% increased Elemental Damage`,
        attackElemental: `+${Math.round(mod.value * 100)}% increased Elemental Damage with Attack Skills`,
        critMulti: `+${Math.round(mod.value * 100)}% to Critical Strike Multiplier`,
        lifePct: `+${Math.round(mod.value * 100)}% increased Maximum Life`,
        esPct: `+${Math.round(mod.value * 100)}% increased Maximum Energy Shield`,
        armourPct: `+${Math.round(mod.value * 100)}% increased Armour`,
        evasionPct: `+${Math.round(mod.value * 100)}% increased Evasion Rating`,
        strPct: `+${Math.round(mod.value * 100)}% increased Strength`,
        dexPct: `+${Math.round(mod.value * 100)}% increased Dexterity`,
        intPct: `+${Math.round(mod.value * 100)}% increased Intelligence`,
        esRecharge: `+${Math.round(mod.value * 100)}% faster Energy Shield Recharge`,
        chargeDuration: `+${Math.round(mod.value * 100)}% increased Charge Duration`
    };

    // Fallback: If the key isn't in our labels, show the raw value and key name
    return labels[mod.key] || `+${mod.value} ${mod.key}`
}

// A small italic (p) or (s) before every prefix and suffix.
function modSideTag(mod) {
    const side = modSide(mod);
    return side ? `<i class="mod-side" data-tip="${side === "prefix" ? "Prefix" : "Suffix"}">(${side[0]})</i> ` : ""
}

// The mod's tags, shown only while Alt is held (base stats have none; Twisted mods do).
function modTagsHtml(mod) {
    const tags = mod.tier === "Base" && !mod.twisted ? [] : modTagNames(mod);
    return tags.length ? `<span class="tiny alt-show mod-tags" data-tip="Mod tags"> ${tags.map(escapeHtml).join(" · ")}</span>` : ""
}

function formatMod(mod) { return modSideTag(mod) + formatModLine(mod) }

// A mod's tier name; a Mindscape mod's top tier is Abyssal.
const modTierName = mod => mapModDefs[mod.key]?.mindscape && mod.tier === "Divine" ? "Abyssal" : tierName(mod.tier);

// The roll range of each number in a mod's text, as display strings by the number's place in the text
// ([] for stats without tiers; null where a number doesn't roll). Map and chase mods read theirs straight
// from their text at the tier's low and high ends, so any value shown scaled or derived still lines up.
const MOD_NUMBER = /\d+(?:\.\d+)?/g;
function modValueRanges(mod) {
    if (!tierOrder.includes(mod.tier)) return [];
    const ends = (low, high) => {
        const lows = low.match(MOD_NUMBER) || [], highs = high.match(MOD_NUMBER) || [];
        return lows.map((value, i) => highs[i] !== undefined && highs[i] !== value ? `${value}–${highs[i]}` : null)
    };
    if (isChaseMod(mod)) {
        const def = chaseModDefs[mod.key], range = chaseTierRange(mod.key, mod.tier);
        return range ? ends(def.text(range.min, range.min2), def.text(range.max, range.max2)) : []
    }
    if (mapModDefs[mod.key]) {
        const [min, max] = mapModDefs[mod.key].tiers[tierOrder.indexOf(mod.tier)] || [];
        return min === undefined ? [] : ends(mapModDefs[mod.key].text({ ...mod, value: min }), mapModDefs[mod.key].text({ ...mod, value: max }))
    }
    if (affixDefs[mod.key] && Number.isFinite(mod.level)) {
        const range = affixRangeText(mod.key, mod.level, mod.tier, mod.craftScale || 1);
        return [range.includes("–") ? range : null]
    }
    return []
}

// HTML mod text. While Alt is held (alt-show), each rolled number shows its range beside it, PoE-style
// ("+166 (150–180) Life"), and the line ends with its tier (a chase mod's name before it).
const RANGE_MARK = "\uE000";
function formatModLine(mod) {
    const ranges = modValueRanges(mod),
        chaseDef = isChaseMod(mod) ? chaseModDefs[mod.key] : null;
    let place = 0;
    const marked = formatModPlain(mod).replace(MOD_NUMBER, number => ranges[place++] ? `${number}${RANGE_MARK}${place - 1}${RANGE_MARK}` : number),
        body = effectMarkup(keywordMarkup(escapeHtml(marked))).replace(new RegExp(`${RANGE_MARK}(\\d+)${RANGE_MARK}`, "g"), (_, i) => `<span class="alt-show mod-range"> (${ranges[i]})</span>`),
        tier = mod.tier && !["Base", "Enchant", "Special"].includes(mod.tier) ? (chaseDef ? `${chaseDef.name}, ` : "") + modTierName(mod) : "",
        text = `${body}${chaseDef ? ` <span class="mod-flavor">“${escapeHtml(chaseDef.tagline)}”</span>` : ""}${tier ? `<span class="tiny alt-show mod-tier"> (${escapeHtml(tier)})</span>` : ""}${modTagsHtml(mod)}`;
    if (chaseDef) {
        const chase = `<span class="mod-chase" data-tip="Chase mod: its tier can never be raised">${text}</span>`;
        return mod.fractured ? `<span class="mod-fractured" data-tip="Fractured: can't be changed or removed by anything">${chase} <span class="mod-tag">Fractured</span></span>` : chase
    }
    if (mod.twisted) return `<span class="mod-twisted" data-tip="Twisted: added by a Twisted Mote">${text} <span class="mod-tag">Twisted</span></span>`;
    if (mod.fractured) return `<span class="mod-fractured" data-tip="Fractured: can't be changed or removed by anything">${text} <span class="mod-tag">Fractured</span></span>`;
    if (mod.crafted) return `<span class="mod-crafted" data-tip="Added at the Crafting Bench">${text} <span class="mod-tag">Crafted</span></span>`;
    return text
}

