// Plain-text mod description.
// ----- Endless Labyrinth: running maps -----
// player.labyrinth: { frontier (highest open tier), completed: { tier: [biome keys] }, bossesDefeated: [tiers] }
// player.mapRun: the open map (null outside maps). Map monsters use Zone 5 as their base, so
// player.zone is set to "wastes" while a map is open.
function defaultLabyrinth() { return { frontier: 1, completed: {}, bossesDefeated: [] } }

// Unique maps completed by any character in this browser (account-wide, every mode): they unlock Special Crafts.
const UNIQUE_MAPS_DONE_KEY = "gravewake-unique-maps-completed",
    uniqueMapsCompleted = () => [].concat(readStoredJson(UNIQUE_MAPS_DONE_KEY) || []).filter(key => uniqueMapDefs[key]);

function normalizeLabyrinth(saved) {
    const lab = defaultLabyrinth();
    if (!saved || typeof saved !== "object") return lab;
    lab.frontier = clamp(Math.floor(toNumber(saved.frontier, 1)), 1, MAX_MAP_TIER);
    lab.bossesDefeated = [...new Set((Array.isArray(saved.bossesDefeated) ? saved.bossesDefeated : []).map(Number).filter(tier => Number.isInteger(tier) && tier >= 1 && tier <= MAX_MAP_TIER))];
    for (let tier = 1; tier <= MAX_MAP_TIER; tier++) {
        const list = saved.completed?.[tier];
        if (Array.isArray(list)) lab.completed[tier] = [...new Set(list.filter(biome => labyrinthBiomes[biome]))]
    }
    return lab
}

function normalizeMapItem(raw) {
    if (!raw || typeof raw !== "object" || raw.slot !== "map" || !labyrinthBiomes[raw.biome] || !Number.isFinite(Number(raw.id))) return null;
    const item = { ...raw, id: Number(raw.id), base: [], hands: 1 };
    item.bossKey = Boolean(item.bossKey);
    const uniqueMap = !item.bossKey && uniqueMapDefs[item.uniqueMapKey];
    if (uniqueMap) Object.assign(item, { rarity: "Unique", biome: uniqueMap.biome, mapTier: uniqueMap.tier, name: uniqueMap.name, mods: [] });
    else delete item.uniqueMapKey;
    delete item.juice; // Map Juicing is retired
    item.rarity = item.bossKey ? "Rare" : ["Normal", "Magic", "Rare"].includes(item.rarity) || uniqueMap ? item.rarity : "Normal";
    item.mapTier = clamp(Math.floor(toNumber(item.mapTier, 1)), 1, MAX_MAP_TIER);
    item.type = item.bossKey ? "Boss Key" : "Map";
    item.baseName = item.bossKey ? "Labyrinth Boss Key" : `${labyrinthBiomes[item.biome].name} Map`;
    item.name = String(item.name || item.baseName);
    item.mods = (Array.isArray(item.mods) ? item.mods : []).map(normalizeMod).filter(mod => mod && mapModDefs[mod.key]);
    item.corrupted = Boolean(item.corrupted);
    item.mirrored = Boolean(item.mirrored);
    item.itemLevel = mapItemLevel(item.mapTier);
    return item
}

// Totals of each map mod, e.g. { monsterDamage: 25, playerRes: 20 }.
function mapEffects(mods) {
    const totals = {};
    mods.forEach(mod => { totals[mod.key] = (totals[mod.key] || 0) + mod.value });
    return totals
}

function normalizeMapRun(saved) {
    if (!saved || typeof saved !== "object" || !labyrinthBiomes[saved.biome]) return null;
    const tier = clamp(Math.floor(toNumber(saved.tier, 1)), 1, MAX_MAP_TIER),
        isBoss = Boolean(saved.isBoss),
        uniqueMapKey = uniqueMapDefs[saved.uniqueMapKey] ? saved.uniqueMapKey : undefined,
        runTomes = normalizeRunTomes(saved),
        killsRequired = runKillsRequired(tier, isBoss, uniqueMapKey) + runTomes.finale.length,
        mods = (Array.isArray(saved.mods) ? saved.mods : []).map(normalizeMod).filter(mod => mod && mapModDefs[mod.key]);
    return {
        name: String(saved.name || "Map"), biome: saved.biome, tier, isBoss, uniqueMapKey, mods, effects: mapEffects(mods), ...runTomes,
        quantity: Math.max(0, toNumber(saved.quantity, 0)), rarity: Math.max(0, toNumber(saved.rarity, 0)),
        infinite: Boolean(saved.infinite) && !isBoss && tier === MAX_MAP_TIER,
        counts: saved.counts !== false, // runs saved before the completion rule always count
        killsRequired, kills: clamp(Math.floor(toNumber(saved.kills, 0)), 0, killsRequired - 1),
        portals: clamp(Math.floor(toNumber(saved.portals, MAP_PORTALS)), 1, MAP_PORTALS),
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
function mapModTotal(key) { return player?.mapRun?.effects[key] || 0 }

// One effect of the open unique map (undefined outside unique maps), e.g. 1.25 for "monsterPower".
function uniqueMapEffect(key) { return uniqueMapDefs[player?.mapRun?.uniqueMapKey]?.effect[key] }

// A Reliquary Tome's guaranteed unique: that tier, or the nearest rarer tier your class has a unique in.
function makeTierUnique(tier, itemLevel) {
    while (tier > 0 && !Object.values(uniqueDefs).some(def => def.tier === tier && def.classes.includes(player.classKey))) tier--;
    return makeUnique(itemLevel, true, { minTier: tier, maxTier: tier })
}

// Kills to complete a map: Dweller's Depths adds The Eldersquid as its last one.
function runKillsRequired(tier, isBoss, uniqueMapKey) { return isBoss ? 1 : mapKillsRequired(tier) + (uniqueMapDefs[uniqueMapKey]?.effect.eldersquid ? 1 : 0) }

// A map run's Item Quantity / Rarity (%), with Cartographer's Bog's bonus for every kill so far.
// Infinite maps add INFINITE_RANK_YIELD per Infinite Tier rank.
function runQuantity(run) { return run.quantity + (tomeEffect("escalation", run) || 0) * run.kills + (uniqueMapDefs[run.uniqueMapKey]?.effect.yieldPerKill || 0) * run.kills + (run.infinite ? INFINITE_RANK_YIELD * getInfiniteRank() : 0) }

function runRarity(run) { return run.rarity + (uniqueMapDefs[run.uniqueMapKey]?.effect.yieldPerKill || 0) * run.kills + (run.infinite ? INFINITE_RANK_YIELD * getInfiniteRank() : 0) }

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
const mapBandRule = tier => `${mapBand(tier).rarity}${mapBand(tier).corrupted ? " Corrupted" : ""} maps or better`;

// Why the item in the device can't be opened right now ("" if it can).
function mapOpenBlockedReason(item) {
    const lab = player.labyrinth;
    if (!labyrinthOpen()) return `The Endless Labyrinth is shut: ${zoneLockText("labyrinth")}.`;
    if (player.mapRun) return "Finish or abandon your current map first.";
    if (!item) return "Place a map or Boss Key in the device.";
    if (lootQueue.length) return "Deal with your full inventory first.";
    if (overburdened()) return OVERBURDENED_BLOCK;
    if (item.mapTier > lab.frontier) return `Tier ${item.mapTier} is sealed. Defeat the Tier ${lab.frontier} boss to go deeper.`;
    if (item.bossKey && !lab.bossesDefeated.includes(item.mapTier)) {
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
    const mods = item.mods.map(mod => ({ ...mod }));
    player.mapRun = {
        name: item.name, biome: item.biome, tier: item.mapTier, isBoss: Boolean(item.bossKey), infinite: opensInfinite(item), counts: countsForBiome(item), uniqueMapKey: item.uniqueMapKey, mods, effects: mapEffects(mods),
        quantity: getMapQuantity(item), rarity: getMapRarity(item),
        killsRequired: runKillsRequired(item.mapTier, Boolean(item.bossKey), item.uniqueMapKey), kills: 0, portals: MAP_PORTALS
    };
    applyRunTomes(player.mapRun, item);
    player.zone = "wastes";
    player.attackMeter = 0;
    // Map mods can lower maximum Life, Mana and Energy Shield.
    normalizeVitals();
    enemy = createEnemy();
    player.combatActive = true;
    showTab("combat");
    renderAll()
}

function abandonMap() {
    if (!player.mapRun || !window.confirm(player.mapRun.depths ? "Abandon the Labyrinth Depths? The run is lost, along with every boss left in it." : "Abandon this map? It is lost, along with anything left inside.")) return;
    track("mapsFailed");
    labyrinthSession.failed++;
    player.mapRun = null;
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
    player.mapRun = null;
    enemy = null
}

// How much harder the open map's monsters hit than a level-50 Zone 5 monster.
function mapMonsterDamage(run) { return MAP_BASE_DAMAGE * mapMonsterPower(run.tier, "damage") * (uniqueMapEffect("monsterPower") || 1) * (1 + mapModTotal("monsterDamage") / 100) * (uniqueMapEffect("monsterDamage") || 1) * (run.infinite ? infiniteEnemyMore() : 1) * tomeGrowth(run) }
// How much more Life the open map's monsters have than a level-50 Zone 5 monster.
function mapMonsterLife(run) { return MAP_BASE_LIFE * mapMonsterPower(run.tier) * (uniqueMapEffect("monsterPower") || 1) * (1 + mapModTotal("monsterLife") / 100) * (uniqueMapEffect("monsterLife") || 1) * (run.infinite ? infiniteEnemyMore() : 1) * tomeGrowth(run) }
// The one figure the game shows for the open map's monster power: everything above (tier, map base, map mods,
// unique map, Infinite rank, Tomes), as "+N%" over a level-50 Zone 5 monster. Depths paths are Tier 10 by your rank.
function mapRunPowerPercent(run, kind = "life") {
    const more = run.depths ? mapMonsterPower(MAX_MAP_TIER, kind) * infiniteEnemyMore() : kind === "damage" ? mapMonsterDamage(run) : mapMonsterLife(run);
    return Math.round((more - 1) * 100)
}

function createMapEnemy(run) {
    if (run.depths) return createDepthsEnemy(run);
    const wastes = zones.wastes,
        life = mapMonsterLife(run),
        damage = mapMonsterDamage(run),
        crit = 5 + mapModTotal("monsterCrit"),
        baseHp = wastes.hp * ZONE_MONSTER_LIFE * (1 + (wastes.max - wastes.min) * .12), // a level-50 Zone 5 monster
        baseHit = enemyHitAt("wastes", MAX_LEVEL),
        level = MAX_LEVEL + run.tier;
    // The Eldersquid (Dweller's Depths) is the map's last kill, built like a Labyrinth boss.
    const eldersquid = !run.isBoss && run.kills === run.killsRequired - 1 && uniqueMapEffect("eldersquid"),
        finale = runFinale(run);
    // Labyrinth Tome Echoes come after the map's packs.
    if (finale) return echoEnemy(finale, run, { hp: Math.floor(baseHp * life * BOSS_LIFE), damage: Math.floor(baseHit * damage * BOSS_DAMAGE), crit: crit + 5, level: level + 2 });
    if (run.isBoss || eldersquid) {
        const boss = eldersquid || labyrinthBosses[run.tier - 1],
            hp = Math.floor(baseHp * life * BOSS_LIFE * MAP_BOSS_LIFE_MORE);
        return { name: boss.name, damageType: boss.type, zoneKey: "wastes", level: level + 2, hp, maxHp: hp, damage: Math.floor(baseHit * damage * BOSS_DAMAGE * MAP_BOSS_DAMAGE_MORE), crit: crit + 5, mapEnemy: true, boss: true, eldersquid: Boolean(eldersquid) }
    }
    const pool = zones[labyrinthBiomes[run.biome].zone].enemies,
        foe = pool[roll(0, pool.length - 1)],
        hp = Math.floor(baseHp * life * (wastes.packLife || 1) * (.90 + Math.random() * .20));
    return markTomePack(run, { name: foe.name, damageType: foe.type, zoneKey: "wastes", level, hp, maxHp: hp, damage: Math.floor(baseHit * damage * (wastes.packDamage || 1)), crit, mapEnemy: true })
}

// Extra elemental damage from "Monsters deal X% of their damage as extra <element>" map mods.
// recapParts (optional): each extra part is added for the Killing Blow Summary.
function mapExtraElementalDamage(raw, recapParts = null) {
    return (player.mapRun?.mods || []).filter(mod => mod.key === "monsterElemental").reduce((sum, mod) => {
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
        if (Math.random() < MAP_DROP_CHANCE * quantity * (uniqueMapEffect("mapFind") || 1) * (tomeEffect("mapFind") || 1)) receiveMap(Math.random() < UNIQUE_MAP_CHANCE ? makeUniqueMap() : tomeMap(makeMap(rollDroppedMapTier(run.tier))), true);
        if (Math.random() < BOSS_KEY_CHANCE * quantity * (uniqueMapEffect("bossKeyChance") || 1) * (tomeEffect("bossKeyChance") || 1)) receiveMap(makeBossKey(run.tier, tomeEffect("bossKeyMinMods") || uniqueMapEffect("bossKeyMinMods")));
        rollTomeDrop(run, quantity)
    } else if (!run && player.zone === "wastes" && player.level >= MAP_DROP_LEVEL && Math.random() < OPEN_WORLD_MAP_CHANCE) receiveMap(makeMap(1), true)
}

// A boss drops a Unique, several Rares (more with Item Quantity), currency, and two maps of the next tier.
function dropBossLoot(run) {
    const quantity = 1 + runQuantity(run) / 100,
        itemLevel = mapItemLevel(run.tier) + 2,
        rares = Math.round(roll(3, 5) * quantity),
        nextTier = Math.min(MAX_MAP_TIER, run.tier + 1);
    receiveItem(unidentify(makeUnique(itemLevel, true, { tierFor: unidentifiedTier })), true);
    for (let i = 0; i < rares; i++) receiveItem(unidentify(makeItem(randomGearSlot(), "Rare", itemLevel, null, 1, unidentifiedTier)), true);
    ["chaos", "chaos", "exalted"].forEach(dropCurrency);
    if (Math.random() < .25 * quantity) dropCurrency("divine");
    receiveMap(makeMap(nextTier));
    receiveMap(makeMap(nextTier))
}

function mapMonsterSlain(defeated) {
    const run = player.mapRun;
    if (run.depths) return depthsMonsterSlain(defeated);
    if (defeated.eldersquid) for (let i = 0; i < 2; i++) receiveItem(makeUnique(mapItemLevel(run.tier) + 2, true, { maxTier: ELDERSQUID_MAX_UNIQUE_TIER }), true);
    else if (defeated.boss) {
        dropBossLoot(run);
        return completeMap(run)
    }
    tomeMonsterSlain(defeated, run);
    run.kills++;
    if (run.infinite) gainInfiniteKill();
    if (run.kills >= run.killsRequired) {
        // A Reliquary Tome's guaranteed unique comes from the map's last monster.
        if (tomeEffect("lastUniqueTier")) receiveItem(makeTierUnique(tomeEffect("lastUniqueTier"), mapItemLevel(run.tier)), true);
        return completeMap(run)
    }
    enemy = createEnemy()
}

function gainInfiniteKill() {
    const before = getInfiniteRank();
    player.infiniteKills++;
    if (getInfiniteRank() > before) {
        showToast(`<span class="toast-label">Infinite Tier</span><b>Rank ${getInfiniteRank()}</b><small>×${formatNumber(infiniteMore())} more Life, ES, Armour, Evasion and Damage</small>`, "tier");
        if (getInfiniteRank() % INFINITE_REWARD_EVERY === 0) grantInfiniteReward(getInfiniteRank())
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
        // Other mods roll as unidentified drops do, but never Holy, so the count stays exact.
        const tierFor = level => { if (left-- > 0) return "Divine"; const tier = unidentifiedTier(level); return tier === "Divine" ? "Exalted" : tier },
            count = () => item.mods.filter(mod => mod.tier === "Divine").length;
        item = makeItem(slot, "Rare", itemLevel, null, 1, tierFor);
        while (count() < holy && item.mods.length < maxMods(item)) {
            const added = rollAffixes(item, 1, itemLevel, { chase: false, tierFor: () => "Divine" });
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
    const itemLevel = mapItemLevel(MAX_MAP_TIER) + 2,
        kind = roll(0, 2);
    let what;
    if (kind === 0) {
        const holy = Math.random() < .10 ? 4 : roll(2, 3),
            item = makeHolyRare(itemLevel, holy);
        receiveItem(item, true);
        what = `${item.name} (${item.mods.filter(mod => mod.tier === "Divine").length} Holy mods)`
    } else if (kind === 1) {
        const item = makeUnique(itemLevel, true, { minTier: 0, maxTier: 3 });
        receiveItem(item, true);
        what = item.name
    } else {
        const keys = Array.from({ length: roll(1, 2) }, () => INFINITE_REWARD_TREASURES[roll(0, INFINITE_REWARD_TREASURES.length - 1)]);
        keys.forEach(dropTreasure);
        what = keys.map(key => treasureDefs[key].name).join(" and ")
    }
    for (let i = 0; i < INFINITE_REWARD_MAPS; i++) receiveMap(makeMap(MAX_MAP_TIER));
    showToast(`<span class="toast-label">Infinite Tier · Rank ${rank} reward</span><b>${escapeHtml(what)}</b><small>+ ${INFINITE_REWARD_MAPS} Tier ${MAX_MAP_TIER} maps</small>`, "unique")
}

function completeMap(run) {
    const lab = player.labyrinth;
    player.mapRun = null;
    player.combatActive = false;
    player.attackMeter = 0;
    enemy = null;
    let roamer = false;
    addDepthsCharge(mapDepthsCharge(run) * (tomeEffect("depthsCharge", run) || 1));
    if (run.isBoss) {
        const boss = labyrinthBosses[run.tier - 1],
            firstKill = !lab.bossesDefeated.includes(run.tier);
        if (firstKill) {
            lab.bossesDefeated.push(run.tier);
            showToast(`<span class="toast-label">${escapeHtml(boss.name)} · Tier ${run.tier}</span><b>Brilliance Mote Earned!</b><small>${getBrillianceMotesAvailable()} unspent · ${getBrillianceMotes()} / ${MAX_MAP_TIER} earned</small>`, "brilliance");
            // The first Labyrinth boss opens Brilliance: offer the Path choice.
            if (!player.brilliancePath) openPathPicker(run.tier === 1)
        }
        track("bossKills");
        labyrinthSession.bosses++;
        rollChaseRune("endgame", CHASE_FIND_CHANCE.bossKey);
        if (run.tier === lab.frontier && lab.frontier < MAX_MAP_TIER) {
            lab.frontier++;
            showToast(`<span class="toast-label">${escapeHtml(boss.name)} defeated</span><b>Tier ${lab.frontier} unlocked</b><small>Complete every biome, then find a Tier ${lab.frontier} Boss Key</small>`, "tier")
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
        if (run.uniqueMapKey && !uniqueMapsCompleted().includes(run.uniqueMapKey)) {
            writeStoredJson(UNIQUE_MAPS_DONE_KEY, [...uniqueMapsCompleted(), run.uniqueMapKey]);
            Object.values(SPECIAL_CRAFTS).filter(def => def.unlock === run.uniqueMapKey).forEach(def => notice(`Special Craft unlocked at the Crafting Bench: ${def.name}.`))
        }
        const missing = missingBiomes(run.tier),
            left = missing.length;
        // Completion reward: a map of the same tier, of a biome still needed at that tier if any.
        receiveMap(tomeMap(makeMap(run.tier, rollMapItemRarity(), left ? missing[roll(0, left - 1)] : randomBiome()), run));
        tomeMapComplete(run);
        roamer = roamerMapComplete(run);
        showToast(`<span class="toast-label">Map complete · Tier ${run.tier}</span><b>${escapeHtml(run.name)}</b><small>${!run.counts && missing.includes(run.biome) ? `Didn't count: Tier ${run.tier} needs ${mapBandRule(run.tier)}` : left ? `${5 - left}/5 biomes cleared this tier` : "All biomes cleared: find a Boss Key"}</small>`, "map")
    }
    // The Roamer's offer waits for your choice before Auto-Run goes on (see closeRoamer).
    if (player.autoRunMaps && !run.isBoss && !roamer && autoRunNextMap(run.tier, run.infinite)) return;
    showLabyrinth()
}

// Auto-Run never runs during or after a Boss Arena, and can't be switched on while one is open.
const autoRunLockedByBoss = () => Boolean(player.mapRun?.isBoss);

// Auto-Run: after a clear, open the next map of the same or a lower tier (never a Boss Key).
// After an Infinite map only maps that open as Infinite maps count.
// Prefers the map in the device, then the cleared tier, then biomes still needed, then quantity.
function nextAutoRunMap(maxTier, infinite = false) {
    const usable = player.maps.filter(item => !item.bossKey && item.mapTier <= maxTier && (!infinite || opensInfinite(item)) && !mapOpenBlockedReason(item));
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
        notice(infinite ? `Auto-Run stopped: no Tier ${MAX_MAP_TIER} maps left for the Infinite Tier.` : `Auto-Run stopped: no Tier ${maxTier} or lower maps left.`);
        return false
    }
    player.deviceMapId = next.id;
    if (player.tomeAutoFill) refillTomes();
    openMap();
    return Boolean(player.mapRun)
}

// ----- Endless Labyrinth: rendering -----
function mapRunTitle(run) { return run.depths ? `Labyrinth Depths · Rank ${getInfiniteRank()}` : run.isBoss ? `Boss Arena · Tier ${run.tier}` : `${labyrinthBiomes[run.biome].name} · ${run.infinite ? `Infinite Tier (rank ${getInfiniteRank()})` : `Tier ${run.tier}`}` }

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
        item.bossKey ? "Boss Key" : `Tier ${item.mapTier} Map`,
        item.corrupted && "Corrupted",
        item.mirrored && `<span class="mirrored-tag" data-tip="Mirrored: an exact copy that can't be modified in any way">Mirrored</span>`,
        item.bossKey && `<span data-tip="Boss Key mods can never be changed">Unmodifiable</span>`,
        !inDevice && player.deviceMapId === item.id && "In Device"
    ].filter(Boolean).join(" • ")
}

function renderMapCard(item, inDevice = false) {
    const detail = item.bossKey ? `Tier ${item.mapTier} boss: ${escapeHtml(labyrinthBosses[item.mapTier - 1].name)}` : `${labyrinthBiomes[item.biome].name} · ${runKillsRequired(item.mapTier, false, item.uniqueMapKey)} monsters`,
        mods = [...mapEffectText(item).map(line => `<span class="unique-effect">${escapeHtml(line)}</span>`), ...item.mods.map(formatMod)].join("<br>") || `<span class="tiny">No modifiers</span>`,
        inWarband = isInWarband(item),
        slotButton = isCompanyItem(item) ? "" : inWarband ? `<button data-action="withdraw" data-id="${item.id}">Take to Map Stash</button>` :
            inDevice ? `<button data-action="unslot-map" data-id="${item.id}">Remove</button>` :
            `<button data-action="slot-map" data-id="${item.id}" ${player.deviceMapId === item.id ? "disabled" : ""}>${player.deviceMapId === item.id ? "In Device" : "Place in Device"}</button>` +
            (!el("hoardModal").hidden && chestAccepts(chestTab, item) ? `<button data-action="deposit" data-id="${item.id}">Store in War Chest</button>` : "");
    return `<div class="item-card"><article class="item map-item ${item.rarity.toLowerCase()} ${item.corrupted ? "corrupted" : ""} ${item.mirrored ? "mirrored" : ""} ${item.bossKey ? "boss-key" : ""}" data-biome="${item.biome}" draggable="true" data-map-drag="${item.id}">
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

// Labyrinth list state (not saved): the tier filter (0 = all; set to your current tier each time the
// Labyrinth comes into view), the Maps / Boss Keys tab, and Hide Warband (leaves out War Chest maps).
let labTier = 0, labListTab = "maps", labHideHoard = false, labWasShown = false;

// The Labyrinth's list: your Map Stash plus the War Chest's maps.
function labMaps() {
    const hoard = !labHideHoard ? chestMaps() : [];
    return [...player.maps, ...hoard].sort(mapOrder)
}

// Click or drop a map from the list: a Hoard map moves to your Map Stash first (if it has room).
function pickLabMap(id) {
    if (warbandEntryById(id)) withdrawItem(id);
    if (player.maps.some(item => item.id === id)) slotMap(id)
}


// Opens the Town on the Endless Labyrinth side of the Expedition tile.
function showLabyrinth() {
    player.expeditionMode = "labyrinth";
    showTab("town")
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
    if (inView && !labWasShown) labTier = player.labyrinth.frontier;
    labWasShown = inView;
    el("townExpedition").classList.toggle("lab-shown", lab);
    el("worldMap").hidden = lab;
    el("expeditionLabyrinth").hidden = !lab
}

function renderLabyrinth() {
    renderExpeditionMode();
    const unlocked = labyrinthOpen();
    const lab = player.labyrinth,
        run = player.mapRun,
        item = getItem(player.deviceMapId),
        reason = mapOpenBlockedReason(item),
        frontier = lab.frontier;

    const power = stat => Math.round(((stat === "damage" ? MAP_BASE_DAMAGE : MAP_BASE_LIFE) * mapMonsterPower(frontier, stat) - 1) * 100);
    setHtml("labTierLine", unlocked ? `<strong>${lab.bossesDefeated.includes(MAX_MAP_TIER) ? "Conquered" : "Current tier"} · Tier ${frontier}</strong><span>Monsters <b>+${power()}% life</b>, <b>+${power("damage")}% damage</b></span><span><b>${mapKillsRequired(frontier)}</b> packs per map</span><span>Base quantity <b>+${MAP_TIER_QUANTITY * frontier}%</b> / rarity <b>+${MAP_TIER_RARITY * frontier}%</b></span>${infiniteUnlocked() ? `<span data-tip="Every Tier ${MAX_MAP_TIER} map you open is an Infinite map: each pack slain counts toward a rank (${INFINITE_KILLS_PER_RANK.toLocaleString()} packs each). Monsters there grow with your rank, a little faster each rank, until only better gear lets you climb.">Infinite rank <b>${getInfiniteRank()}</b></span>` : ""}` : "");

    let device;
    if (!unlocked) device = `<p class="map-locked">The Labyrinth's gate stays shut until you ${player.level < MAP_UNLOCK_LEVEL ? `reach level ${MAP_UNLOCK_LEVEL}` : `slay the ${gateBosses.labyrinthSentinel.name}`}. Maps you find from level ${MAP_DROP_LEVEL} wait in your Map Stash.</p>`;
    else if (run?.depths) device = depthsActiveHtml(run);
    else if (run) device = `<div class="map-active" data-biome="${run.isBoss ? "boss" : run.biome}"><strong>${escapeHtml(run.name)}</strong><span class="item-rarity">Map open</span><span class="tiny">${mapRunTitle(run)}</span>
            <div class="map-banner-meta">${run.isBoss ? `<span>Boss: ${escapeHtml(labyrinthBosses[run.tier - 1].name)}</span>` : `<span>Packs slain ${run.kills}/${run.killsRequired}</span>`}<span>Quantity +${runQuantity(run)}%</span><span>Rarity +${runRarity(run)}%</span><span>Portals ${run.portals}/${MAP_PORTALS}</span></div>
            <div class="mods">${[...mapEffectText(run).map(line => `<span class="unique-effect">${escapeHtml(line)}</span>`), ...run.mods.map(formatMod)].join("<br>") || `<span class="tiny">No modifiers</span>`}</div>
            <div class="map-device-actions"><button id="resumeMapButton" class="primary" ${player.combatActive ? "disabled" : ""}>${player.combatActive ? "In Combat" : "Resume Map"}</button><button id="abandonMapButton">Abandon Map</button></div></div>`;
    else {
        // A map that won't complete its biome says so before you open it.
        const noCount = item && !item.bossKey && !countsForBiome(item) && missingBiomes(item.mapTier).includes(item.biome);
        device = `<div id="mapDeviceSlot" class="map-slot ${item ? "filled" : ""}">${item ? renderMapCard(item, true) : `<span class="map-slot-empty">Map slot</span>`}</div>
            ${tomeSlotsHtml(item)}
                        <button id="openMapButton" class="primary map-open-button" ${reason ? "disabled" : ""}>${item?.bossKey ? "Open Boss Arena" : opensInfinite(item) ? "Open Infinite Map" : "Traverse"}</button>
            ${reason && item ? `<p class="tiny map-blocked">${escapeHtml(reason)}</p>` : noCount ? `<p class="tiny map-blocked">Won't complete the Tier ${item.mapTier} ${labyrinthBiomes[item.biome].name}: ${mapBand(item.mapTier).name} need ${mapBandRule(item.mapTier)}.</p>` : ""}`;
    }
    if (unlocked) device += `<label class="auto-run" data-tip="When a map is cleared, open your next map of the same or a lower tier automatically (Boss Keys are never used)"><input type="checkbox" id="autoRunToggle" ${player.autoRunMaps && !autoRunLockedByBoss() ? "checked" : ""} ${autoRunLockedByBoss() ? `disabled data-tip="Auto-Run is unavailable in a Boss Arena"` : ""}> Auto-Run Next Map</label>`;
    // Auto-Fill Tomes: shown with a Tome in the device (or, while ticked, one waiting to be refilled);
    // it can be switched on any time, but not off inside a map.
    if (unlocked && (player.tomeSlots.some(Boolean) || player.tomeAutoFill && player.tomeRefill.some(Boolean))) device += `<label class="auto-run" data-tip="${player.tomeAutoFill && run ? "Auto-Fill Tomes can't be turned off inside a map" : "While Auto-Run is on, refill each Tome that runs out before the next map: the same Tome, else a lower tier of its kind"}"><input type="checkbox" id="tomeAutoFillToggle" ${player.tomeAutoFill ? "checked" : ""} ${player.tomeAutoFill && run ? "disabled" : ""}> Auto-Fill Tomes</label>`;
    setHtml("mapDevice", device);

    // Tier rail, Maps / Boss Keys tabs and the list: Map Stash plus War Chest maps (unless hidden).
    const all = labMaps(),
        inTier = all.filter(map => !labTier || map.mapTier === labTier),
        shown = inTier.filter(map => Boolean(map.bossKey) === (labListTab === "keys")),
        keyCount = inTier.filter(map => map.bossKey).length;
    setHtml("labTierRail", Array.from({ length: MAX_MAP_TIER }, (_, i) => {
        const tier = i + 1,
            state = lab.bossesDefeated.includes(tier) || tier < frontier ? "cleared" : tier === frontier ? "current" : "sealed",
            held = all.filter(map => map.mapTier === tier).length,
            status = state === "cleared" ? "Boss defeated" : state === "sealed" ? "Sealed" : `${(lab.completed[tier] || []).length}/5 biomes`;
        return `<button class="${state} ${labTier === tier ? "active" : ""}" data-lab-tier="${tier}" data-tip="Tier ${tier} · ${status}\n${mapBand(tier).name}: ${mapBandRule(tier)} complete a biome">${ROMAN[tier]}${held ? `<sup>${held}</sup>` : ""}</button>`
    }).join("") + `<button class="lab-tier-all ${labTier ? "" : "active"}" data-lab-tier="0">All</button>`);
    setHtml("labListTabs", `<button data-lab-list="maps" class="${labListTab === "maps" ? "active" : ""}">Maps <span class="tiny">${inTier.length - keyCount}</span></button><button data-lab-list="keys" class="${labListTab === "keys" ? "active" : ""}">Boss Keys <span class="tiny">${keyCount}</span></button>`);
    setHtml("mapMiniList", shown.length ? shown.map(map => {
        const hoard = isInWarband(map);
        return `<button class="map-chip ${map.rarity.toLowerCase()} ${map.bossKey ? "boss-key" : ""} ${player.deviceMapId === map.id ? "selected" : ""}" data-biome="${map.biome}" draggable="true" data-map-drag="${map.id}" data-lab-map="${map.id}" ${hoard ? `data-tip="In your War Chest: click to move it to your Map Stash and into the device"` : ""}><span class="map-chip-tier">T${map.mapTier}</span><span class="map-chip-name">${escapeHtml(map.name)}<small>${hoard ? `<span class="map-chip-hoard">War Chest</span>` : ""}${map.bossKey ? "Boss Key" : `${labyrinthBiomes[map.biome].name} · ${map.rarity}`}${map.corrupted ? " · Corrupted" : ""}${map.mirrored ? " · Mirrored" : ""}</small></span><span class="map-chip-yield">Q +${getMapQuantity(map)}%<br>R +${getMapRarity(map)}%</span></button>`
    }).join("") : `<p class="tiny lab-list-empty">${all.length ? `No ${labListTab === "keys" ? "Boss Keys" : "maps"}${labTier ? ` of Tier ${labTier}` : ""}.` : `No maps yet. They drop in Zone 5 from level ${MAP_DROP_LEVEL}, and from monsters inside the Labyrinth.`}</p>`);
    setHtml("labListFoot", `<span>Map Stash ${mapStashCount()} / ${MAP_STASH_LIMIT} · War Chest ${chestMaps().length}</span><label data-tip="Leave War Chest maps out of the list"><input type="checkbox" id="labHideHoard" ${labHideHoard ? "checked" : ""}> Hide Warband</label>`);

    const done = lab.completed[frontier] || [],
        boss = labyrinthBosses[frontier - 1],
        bossStatus = lab.bossesDefeated.includes(frontier) ? "Defeated" : done.length >= 5 ? "Ready: use a Boss Key" : `Clear ${5 - done.length} more biome${5 - done.length === 1 ? "" : "s"}, then use a Boss Key`;
    setHtml("labyrinthProgress", `<div class="lab-progress-head"><span class="tiny">${mapBand(frontier).name}: only <b>${mapBandRule(frontier)}</b> count</span></div>
        <div class="lab-biomes">${Object.entries(labyrinthBiomes).map(([key, biome]) => `<span class="lab-biome ${done.includes(key) ? "done" : ""}">${done.includes(key) ? "✓ " : ""}${biome.name}</span>`).join("")}</div>
        <div class="lab-boss"><span>Boss: <b>${escapeHtml(boss.name)}</b> · <span class="tiny">${bossStatus}</span></span><span class="tiny">${MAP_PORTALS} portals per map</span></div>`);
    renderTomeWindow();
    renderDepthsPanel()
}

function formatModPlain(mod) {
    if (specialCraftDef(mod)) return specialCraftDef(mod).text(mod);
    if (mapModDefs[mod.key]) return mapModDefs[mod.key].text(mod);
    if (chaseModDefs[mod.key]) return chaseModDefs[mod.key].text(mod.value);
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
        localPhys: `${mod.value} added Physical Damage (local)`,
        localPhysPct: `+${Math.round(mod.value * 100)}% increased Physical Damage on this weapon`,
        localSpellPct: `+${Math.round(mod.value * 100)}% increased Spell Damage on this weapon`,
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

// HTML mod description; its tier and roll range show only while Alt is held (alt-show).
// The range of a mod's tier, e.g. "13–16" (empty for stats without tiers).
function modTierRange(mod) {
    if (!tierOrder.includes(mod.tier)) return "";
    if (chaseModDefs[mod.key] && mod.chase) {
        const range = chaseTierRange(mod.key, mod.tier);
        return range ? (range.min === range.max ? String(range.min) : `${range.min}–${range.max}`) : ""
    }
    if (mapModDefs[mod.key]) {
        const [min, max] = mapModDefs[mod.key].tiers[tierOrder.indexOf(mod.tier)];
        return min === max ? String(min) : `${min}–${max}`
    }
    if (affixDefs[mod.key] && Number.isFinite(mod.level)) return affixRangeText(mod.key, mod.level, mod.tier, mod.craftScale || 1);
    return ""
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

function formatModLine(mod) {
    const range = modTierRange(mod),
        text = `${effectMarkup(keywordMarkup(escapeHtml(formatModPlain(mod))))}${mod.tier && !["Base", "Enchant", "Special"].includes(mod.tier) ? `<span class="tiny alt-show" data-tip="${range ? `${escapeHtml(tierName(mod.tier))} rolls ${range}` : ""}"> (${escapeHtml(tierName(mod.tier))}${range ? ` ${range}` : ""})</span>` : ""}${modTagsHtml(mod)}`;
    if (isChaseMod(mod)) {
        const def = chaseModDefs[mod.key],
            chase = `<span class="mod-chase" data-tip="Chase mod: its tier can never be raised"><b class="mod-chase-name">${escapeHtml(def.name)}</b> ${text}</span><span class="mod-tagline">“${escapeHtml(def.tagline)}”</span>`;
        return mod.fractured ? `<span class="mod-fractured" data-tip="Fractured: can't be changed or removed by anything">${chase} <span class="mod-tag">Fractured</span></span>` : chase
    }
    if (mod.twisted) return `<span class="mod-twisted" data-tip="Twisted: added by a Twisted Mote">${text} <span class="mod-tag">Twisted</span></span>`;
    if (mod.fractured) return `<span class="mod-fractured" data-tip="Fractured: can't be changed or removed by anything">${text} <span class="mod-tag">Fractured</span></span>`;
    if (mod.crafted) return `<span class="mod-crafted" data-tip="Added at the Crafting Bench">${text} <span class="mod-tag">Crafted</span></span>`;
    return text
}

