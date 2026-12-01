// ----- Custom loot filter -----
// Extra pickup rules on top of the Equipment Filter dropdown, set in the Custom Filter Settings window.
// Each character keeps its own filter in its save (player.customFilter); a new character starts at the default.
// Named filters you save are shared by every character under FILTER_PROFILES_KEY (so backups include them).
// LOOT_FILTER_KEY is the old shared filter, only read for saves made before per-character filters.
// A filter can also be exported / imported as a .json file. Uniques you've found are remembered under
// UNIQUES_SEEN_KEY so the window can list them.
const LOOT_FILTER_KEY = "gravewake-loot-filter",
    FILTER_PROFILES_KEY = "gravewake-loot-filter-profiles",
    LOOT_FILTER_KIND = "gravewake-loot-filter",
    UNIQUES_SEEN_KEY = "gravewake-uniques-seen",
    UNIQUE_TIER_GROUPS = { high: { label: "High-tier uniques", tiers: [0, 1, 2] }, mid: { label: "Mid-tier uniques", tiers: [3, 4, 5, 6] }, low: { label: "Low-tier uniques", tiers: [7, 8, 9] } },
    // Item level choices for base-type rules: an item must be above the chosen level (0 = any).
    FILTER_ILVLS = [0, 20, 30, 40, 50, 55, 60, 65, 69, 81, 83, 85, 87, 89],
    filterIlvlLabels = ["Any iLvl", "iLvl 21+", "iLvl 31+", "iLvl 41+", "iLvl 51+", "iLvl 56+", "iLvl 61+", "iLvl 66+", "iLvl 70+", "iLvl 82+", "iLvl 84+", "iLvl 86+", "iLvl 88+", "iLvl 90+"],
    // Every base type (Sword, Wand, Robe...) with its slot and bases.
    BASE_TYPES = Object.entries(equipmentBases).flatMap(([slot, bases]) => [...new Set(bases.map(def => def.type))].map(type => ({ type, slot, defs: bases.filter(def => def.type === type) }))),
    BASE_DEFS = Object.fromEntries(BASE_TYPES.flatMap(entry => entry.defs.map(def => [def.name, def]))),
    // Base properties the filter can rule out for every base type, e.g. any base with Mana on it.
    BASE_PROPS = { life: "Life", mana: "Mana", energyShield: "Energy Shield", armour: "Armour", evasion: "Evasion", block: "Block", crit: "Critical Chance", speed: "Attack Speed", regen: "Life Regeneration", manaRegen: "Mana Regeneration", itemRarity: "Item Rarity" };

const uniqueTierGroup = tier => Object.keys(UNIQUE_TIER_GROUPS).find(group => UNIQUE_TIER_GROUPS[group].tiers.includes(tier));
// A rough guess at a unique's hidden tier, for the filter window.
const uniqueRarityEstimate = tier => tier === 0 ? "Absurd" : tier <= 2 ? "Very Rare" : tier <= 4 ? "Rare" : tier <= 6 ? "Uncommon" : "Common";
const filterToggle = (raw, pickup = true) => ({ pickup: typeof raw?.pickup === "boolean" ? raw.pickup : pickup, notify: raw?.notify === true });
const filterIlvl = value => FILTER_ILVLS.includes(value) ? value : 0;
// A base type's rule: minIlvl applies to all its gear; normal / normalIlvl also pick up its Normal (white) items.
const baseFilterRule = (raw = {}) => ({ ...filterToggle(raw), minIlvl: filterIlvl(raw.minIlvl), normal: raw.normal === true, normalIlvl: filterIlvl(raw.normalIlvl) });

function defaultLootFilter() {
    return { enabled: false, uniqueTiers: Object.fromEntries(Object.keys(UNIQUE_TIER_GROUPS).map(group => [group, filterToggle()])), uniques: {}, upgradesOnly: false, upgradeNotify: false, bases: {}, baseNames: {}, baseProps: {}, baseClasses: {}, mapTiers: Object.fromEntries(Array.from({ length: MAX_MAP_TIER }, (_, i) => [i + 1, true])), toShack: false }
}

function normalizeLootFilter(raw) {
    const filter = defaultLootFilter(),
        src = raw && typeof raw === "object" ? raw : {};
    filter.enabled = src.enabled === true;
    Object.keys(filter.uniqueTiers).forEach(group => filter.uniqueTiers[group] = filterToggle(src.uniqueTiers?.[group]));
    Object.entries(src.uniques || {}).forEach(([key, value]) => { if (uniqueDefs[key]) filter.uniques[key] = filterToggle(value) });
    ["upgradesOnly", "upgradeNotify", "toShack"].forEach(key => filter[key] = src[key] === true);
    Object.entries(src.bases || {}).forEach(([type, value]) => { if (BASE_TYPES.some(entry => entry.type === type)) filter.bases[type] = baseFilterRule(value || {}) });
    // Single bases you unticked (stored as false) and base properties you filtered out (stored as true).
    Object.entries(src.baseNames || {}).forEach(([name, on]) => { if (BASE_DEFS[name] && on === false) filter.baseNames[name] = false });
    Object.keys(BASE_PROPS).forEach(key => { if (src.baseProps?.[key] === true) filter.baseProps[key] = true });
    Object.keys(classes).forEach(key => { if (src.baseClasses?.[key] === true) filter.baseClasses[key] = true });
    Object.keys(filter.mapTiers).forEach(tier => filter.mapTiers[tier] = src.mapTiers?.[tier] !== false);
    return filter
}

function readStoredJson(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function writeStoredJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false } }

let uniquesSeen = null; // read from storage on first use
const getLootFilter = () => player.customFilter ??= defaultLootFilter();
// Saved filters, as { name: filter }.
function getFilterProfiles() {
    const raw = readStoredJson(FILTER_PROFILES_KEY);
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}
}
const getUniquesSeen = () => uniquesSeen ??= new Set([].concat(readStoredJson(UNIQUES_SEEN_KEY) || []).filter(key => uniqueDefs[key]));

function noteUniqueSeen(key) {
    const seen = getUniquesSeen();
    if (!uniqueDefs[key] || seen.has(key)) return;
    seen.add(key);
    writeStoredJson(UNIQUES_SEEN_KEY, [...seen])
}

// Why the filter rules out a whole group of bases: a property you filtered out ("has Mana"), or every class it's for is hidden ("for Witch").
function baseFilterReason(name, filter) {
    const def = BASE_DEFS[name], prop = def && Object.keys(BASE_PROPS).find(key => filter.baseProps[key] && def[key]);
    if (prop) return `has ${BASE_PROPS[prop]}`;
    return def?.classes?.length && def.classes.every(key => filter.baseClasses[key]) ? `for ${def.classes.map(key => classes[key].name).join(" and ")}` : ""
}
// A base the filter never picks up: unticked by name, or ruled out by a property or class.
const baseFilteredOut = (name, filter) => Boolean(BASE_DEFS[name]) && (filter.baseNames[name] === false || Boolean(baseFilterReason(name, filter)));

function passesCustomFilter(item, filter) {
    if (item.rarity === "Unique") {
        const def = uniqueDefs[item.uniqueKey];
        return !def || (filter.uniqueTiers[uniqueTierGroup(def.tier)].pickup && filter.uniques[item.uniqueKey]?.pickup !== false)
    }
    if (baseFilteredOut(item.baseName, filter)) return false;
    const base = filter.bases[item.type];
    if (base && !base.pickup) return false;
    if (base && (item.itemLevel || 1) <= base.minIlvl) return false;
    // Upgrades only: an unidentified Rare can't be judged until it's identified, so it's kept as a maybe.
    return !filter.upgradesOnly || (item.rarity === "Rare" && Boolean(item.unidentified)) || isDefiniteUpgrade(item)
}

function passesLootFilter(item) {
    const filter = getLootFilter();
    // "Pick up as Normal Base" beats every other rule but unticked bases, the dropdown included, for Normal items of that base type above its item level.
    const base = filter.enabled && item.rarity === "Normal" && filter.bases[item.type];
    if (base?.normal && (item.itemLevel || 1) > base.normalIlvl && !baseFilteredOut(item.baseName, filter)) return true;
    const rank = { Normal: 1, Magic: 2, Rare: 3, Unique: 4 } [item.rarity],
        need = { all: 1, magic: 2, rare: 3, unique: 4 } [player.lootFilter];
    return rank >= need && (!filter.enabled || passesCustomFilter(item, filter))
}

// Map tier rules only cover regular maps; unique maps and Boss Keys are always picked up.
function passesMapFilter(item) {
    const filter = getLootFilter();
    return !filter.enabled || item.bossKey || Boolean(item.uniqueMapKey) || filter.mapTiers[item.mapTier] !== false
}

// The "Announce" rule a picked-up item matches, if any: it lands as a grand drop (GRAND_DROPS.filter, js/combat.js).
function lootFilterAlert(item) {
    const filter = getLootFilter();
    if (!filter.enabled) return "";
    if (item.rarity === "Unique") {
        const def = uniqueDefs[item.uniqueKey], group = def && uniqueTierGroup(def.tier);
        if (filter.uniques[item.uniqueKey]?.notify) return "Watched Unique";
        return group && filter.uniqueTiers[group].notify ? UNIQUE_TIER_GROUPS[group].label.replace(/s$/, "") : ""
    }
    if (filter.bases[item.type]?.notify) return `Watched Base · ${item.type}`;
    return filter.upgradeNotify && isDefiniteUpgrade(item) ? "Upgrade" : ""
}

// A full bag in combat sends the hero to Tarefall at the next tick, once the kill has played out (returnOverburdened, combat.js); the drop is lost.
// Out of combat (e.g. Hoarded Spoils released) it's discarded under a critical message that stays until room is made.
// Rewards (force) still wait in the Keep or Discard window.

function receiveItem(item, force = false) {
    if (item.rarity === "Unique") noteUniqueSeen(item.uniqueKey);
    if (!force && !passesLootFilter(item)) {
        if (getLootFilter().toShack) sendToShack(item);
        return false
    }
    if (!force && packCount() >= INVENTORY_LIMIT && getLootFilter().toShack && sendToShack(item)) {
        return false
    }
    if (!force && packCount() >= INVENTORY_LIMIT) {
        if (player.combatActive) overburdenPending = true;
        else showCritical("bagfull", "Inventory full", "New drops are discarded until you make room");
        return false
    }
    if (lootQueue.length || packCount() >= INVENTORY_LIMIT) {
        // Queue it; several items can arrive in one kill (e.g. a level-up reward plus a drop).
        lootQueue.push(item);
        player.combatActive = false;
        updateLootModal();
        return false
    }
    player.inventory.push(item);
    const drop = { item, alert: force ? "" : lootFilterAlert(item) }, grand = grandDropKind(drop);
    bgDrop(drop);
    track("itemsLooted");
    if (grand) showGrandDrop(grand, item.name, drop);
    else if (item.rarity === "Rare") showToast(`<span class="toast-label">Rare Item Drop</span><b>${escapeHtml(item.name)}</b>`, "rare", true);
    else if (item.rarity === "Unique") showToast(`<span class="toast-label">${isLegendary(item) ? "Legendary" : "Unique"} Found!</span><b>${escapeHtml(item.name)}</b>`, "unique", true);
    if (item.rarity === "Unique") track("uniquesFound");
    noteFirstDrop("item");
    if (item.rarity === "Unique") noteFirstDrop("unique");
    barkOnFind(item);
    return true
}

// A drop handed over like a reward (a boss's Rares): it must pass the loot filter (else the Shack, if set),
// but once kept it waits in the Keep or Discard window on a full bag instead of being lost.
function receiveFilteredReward(item) {
    if (passesLootFilter(item)) return receiveItem(item, true);
    if (getLootFilter().toShack) sendToShack(item);
    return false
}

// ----- Item identification -----
// Magic, Rare and Unique gear dropped by monsters and map bosses arrives unidentified: its mods are
// rolled (on unidentifiedTier) and kept in item.unidentified, with its real name, until it's identified
// for gold. Until then it shows only its base, and can't be equipped, crafted on or used with currency.
// Normal items, maps and rewards handed to you are never unidentified.
const IDENTIFY_GOLD = { min: 25, max: 1500 };

function unidentify(item) {
    // Scryer's Seeing Monocle: drops arrive identified.
    if (item.rarity === "Normal" || isMapItem(item) || uniqueStat("autoIdentify")) return item;
    item.unidentified = { mods: item.mods, name: item.name };
    item.mods = [];
    item.name = item.baseName;
    return item
}

// 25g for a level 1 character and item, rising to 1,500g at level 50 (the average of character level
// and item level, capped at 50, so map gear costs no more than level 50 gear).
function identifyCost(item) {
    const level = (player.level + Math.min(item.itemLevel || 1, MAX_LEVEL)) / 2,
        t = clamp((level - 1) / (MAX_LEVEL - 1), 0, 1);
    return Math.round(IDENTIFY_GOLD.min * (IDENTIFY_GOLD.max / IDENTIFY_GOLD.min) ** t / 5) * 5
}

function identifyItem(id) {
    const item = getItem(id);
    if (!item?.unidentified) return;
    const cost = identifyCost(item);
    if (player.gold < cost) {
        notice(`You need ${cost.toLocaleString()} gold to identify ${item.name}.`);
        renderAll();
        return
    }
    spendGold(cost);
    revealItem(item);
    renderAll()
}

function revealItem(item) {
    item.mods = item.unidentified.mods;
    item.name = item.unidentified.name;
    delete item.unidentified;
    upgradeCache.results.delete(item.id)
}

// The Inventory's "Identify All" and "Sell All Unidentified" buttons work on carried items only.
const unidentifiedPackItems = () => player.inventory.filter(item => item.unidentified && !equippedSlotForItem(item));
const identifyAllCost = () => unidentifiedPackItems().reduce((sum, item) => sum + identifyCost(item), 0);

function identifyAll() {
    const items = unidentifiedPackItems(),
        cost = identifyAllCost();
    if (!items.length) return;
    if (player.gold < cost) {
        notice(`You need ${cost.toLocaleString()} gold to identify all ${items.length} items.`);
        renderAll();
        return
    }
    spendGold(cost);
    items.forEach(revealItem);
    renderAll()
}

function sellAllUnidentified() {
    sellItems(unidentifiedPackItems())
}

// Bulk selling: carried, unlocked items only. kind: "all", "Normal" or "Magic".
const sellablePackItems = (kind = "all") => player.inventory.filter(item => !item.locked && !equippedSlotForItem(item) && (kind === "all" || item.rarity === kind));
// Map Stash bulk sells: maps of one rarity, or "key" for Boss Keys. The map in the device is kept.
const sellableMaps = kind => player.maps.filter(map => map.id !== player.deviceMapId && (kind === "key" ? map.bossKey : !map.bossKey && map.rarity === kind));

function sellItems(items) {
    const sellable = items.filter(item => !item.locked && !equippedSlotForItem(item));
    if (!sellable.length) return;
    const gold = sellable.reduce((sum, item) => sum + sellItem(item.id, false), 0);
    notice(`Sold ${sellable.length} item${sellable.length === 1 ? "" : "s"} for ${gold.toLocaleString()} gold.`);
    renderAll()
}

// A locked item is kept by every bulk sell and can't be sold until it's unlocked.
function toggleItemLock(id) {
    const item = getItem(id);
    if (!item || isMapItem(item)) return;
    item.locked = !item.locked || undefined;
    renderAll()
}

// How many drops a chance gives: every full 100% is a guaranteed drop, and the rest is a roll for one
// more (so Item Quantity keeps paying off once a drop chance passes 100%).
function rollDropCount(chance) { return Math.floor(chance) + (Math.random() < chance % 1 ? 1 : 0) }

// Apex Predator Hideout and Delirious Ruins reshape the gear that drops inside them.
function applyUniqueMapLoot(item) {
    const minTier = uniqueMapEffect("rareMinTier"),
        divineChance = uniqueMapEffect("divineChance");
    if (minTier && item.rarity === "Rare") item.mods.forEach(mod => {
        if (tierOrder.indexOf(mod.tier) < tierOrder.indexOf(minTier)) setModTier(mod, minTier);
        if (tierOrder.indexOf(mod.tier) < tierOrder.indexOf("Divine") && Math.random() < divineChance * tierRaiseChance(mod, "Divine")) setModTier(mod, "Divine")
    });
    if (!uniqueMapEffect("corruptedExalted")) return;
    if (item.rarity === "Rare") {
        item.mods.push(...rollAffixes(item, maxMods(item) - item.mods.length, item.itemLevel));
        item.mods.forEach(mod => { if (tierOrder.indexOf(mod.tier) < tierOrder.indexOf("Exalted")) setModTier(mod, "Exalted") })
    }
    item.corrupted = true
}
// Map Rares: Tier 10 can roll a 4th mod, and Item Rarity can raise each mod one tier. Never adds drops.
function upgradeMapRare(item, run, rarity) {
    if (!run || item.rarity !== "Rare") return;
    if (run.tier >= MAX_MAP_TIER && item.mods.length < maxMods(item) && Math.random() < .10) item.mods.push(...rollAffixes(item, 1, item.itemLevel, { chase: false, tierFor: unidentifiedTier }));
    const bump = Math.min(.25, rarity * .05); // 200% Rarity = 10% per mod, capped at 25%
    // Rarity never lifts a mod to Abyssal: that tier comes only from its own roll and the Transcendent Mote.
    item.mods.forEach(mod => { const next = tierOrder[tierOrder.indexOf(mod.tier) + 1]; if (next !== "Abyssal" && canRaiseTierOn(mod, item) && Math.random() < bump * tierRaiseChance(mod, next)) setModTier(mod, next) })
}

// What every kill does for you, rewards aside (also used by the Training Grounds): spread ailments, Dran's Heartstone,
// Life, Mana and Energy Shield on kill, runic explosions, charges and buffs on kill, Laak's Logic.
function applyKillEffects(defeated) {
    queueAftershocks(defeated);
    // Taerkan's Undying Ember passes every debuff and resets it every time; Ancestral Rites only ailments, once (queueAilments).
    if (uniqueStat("ailmentSpread")) queueAilments(defeated, null, true, { once: false, every: true });
    else if (brillianceRank("brl_ancestralRites")) queueAilments(defeated);
    else if (Math.random() < (getSkillStats(player.skill).effects?.drain?.spread || 0)) queueAilments(defeated, ["drain"]);
    // Dran's Heartstone: a kill removes part of the damage still to be taken.
    if (player.heartstone?.length && uniqueStat("heartstone")) player.heartstone.forEach(part => part.perSecond *= 1 - uniqueStat("heartstone"));
    player.hp = Math.min(getLifeCap(), player.hp + getMaxHp() * getLifeOnKill());
    const manaOnKill = getPassiveStats().manaOnKillPct + getGearStats().manaOnKill + uniqueStat("manaOnKill");
    if (manaOnKill > 0) player.mana = Math.min(getMaxMana(), player.mana + getMaxMana() * manaOnKill);
    // Uniques and the skill itself (Essence Drain) can restore Energy Shield on kill.
    const esOnKill = uniqueStat("esOnKill") + getPassiveStats().esOnKillPct + (getSkillStats(player.skill)?.esOnKill || 0);
    if (esOnKill > 0) player.es = Math.min(getMaxEs(), player.es + getMaxEs() * esOnKill);
    runeKillEffects(defeated);
    if (uniqueStat("adrenaline")) addBuff("adrenaline", 5);
    if (uniqueStat("frenzyOnKill")) gainFrenzyCharge();
    // Khaulia War-Sash: a stack of Attack Speed per kill. Bilge-Plate Hauberk: an Endurance Charge per Rare.
    if (uniqueStat("killSpeedStacks")) {
        addBuff("warSash", WAR_SASH_SECONDS, true);
        const stacks = player.buffs.filter(buff => buff.key === "warSash");
        if (stacks.length > WAR_SASH_STACKS) player.buffs.splice(player.buffs.indexOf(stacks.reduce((low, buff) => buff.remaining < low.remaining ? buff : low)), 1)
    }
    if (uniqueStat("rareKillEndurance") && defeated.rarity === "Rare") gainEnduranceCharge();
    if (uniqueStat("powerOnKill")) gainPowerCharge();
    if (uniqueStat("shockedKillLightning") && defeated.status?.shock?.remaining > 0) gainCharge("shockedKills", SHOCKED_KILL_MAX, SHOCKED_KILL_SECONDS);
    if (uniqueStat("knell")) gainCharge("knell", KNELL_MAX, KNELL_DURATION);
    rollClassCharge(CHARGE_ON_KILL);
    if (defeated.rarity === "Rare" && uniqueStat("headhunter")) {
        defeated.mods.forEach(key => addBuff(`hh:${key}`, 20, true));
    }
}
// Gear chance per Normal pack (Magic x1.5, Rare x3). Item Quantity and find bonuses never add gear.
// Maps slide from 20% at Tier 1 to 12% at Tier 10, flat after (Infinite maps are Tier 10), times MAP_GEAR_SCALE.
// The Labyrinth Depths drop no gear (defeatEnemy).
const ZONE_GEAR_CHANCE = { beach: .06, caves: .04, marsh: .04, keep: .07, wastes: .12 };
// Extra Mote chance per zone: a bit more early, fading out by Zone 5 (maps use the Zone 5 rates).
const ZONE_MOTE_MORE = { beach: 1.5, caves: 1.35, marsh: 1.2, keep: 1.1, wastes: 1 };
// Inside maps Augmentation Motes drop at this share, so they stay rarer than Havoc Motes there.
const MAP_AUG_SHARE = .2;
function gearChance(run) { return run ? MAP_GEAR_SCALE * Math.max(.12, .20 - .009 * (run.tier - 1)) * (run.mindscape ? MINDSCAPE_GEAR_MORE : 1) : ZONE_GEAR_CHANCE[player.zone] }
function defeatEnemy() {
    // A Depths boss can refuse to die: a phase gate holds it at its threshold, or Laak rises once.
    if (enemy?.depthsBoss && depthsBossEndures()) return;
    if (enemy?.training) return trainingKill();
    requestAutosave();
    // Inside a map, monsters use Zone 5's loot tables: Item Quantity scales every drop chance
    // (not gold), Item Rarity improves item rarity, Unique chance and the chance of rarer orbs.
    // Labyrinth Depths paths drop no items or Treasures, and a quarter of the currency (depthsLootScale).
    const defeated = enemy,
        run = player.mapRun,
        zone = zones[defeated.zoneKey],
        passives = getPassiveStats(),
        gear = getGearStats(),
        // Magic and Rare monsters give more XP, gold and loot, and better item rarity.
        reward = monsterRarityRewards[defeated.gate ? "Rare" : defeated.rarity] || monsterRarityRewards.Normal,
        currencyScale = (run ? (1 + runQuantity(run) / 100) * MAP_CURRENCY_MORE * (1 + MAP_TIER_YIELD * run.tier) : 1) * reward.loot,
        rarity = (run ? runRarity(run) / 100 : 0) + uniqueStat("itemRarity") + runeStat("itemRarity") + gear.itemRarity + reward.rarity + (run?.depths ? uniqueStat("depthsPathRarity") : 0),
        gold = Math.floor(roll(zone.goldMin, zone.goldMax) * GOLD_GAIN_RATE * (1 + passives.gold + uniqueStat("goldFind") + runeStat("goldFind") + gear.goldFind) * reward.loot * (run ? (1 + .10 * run.tier) * MAP_CURRENCY_MORE : 1) * prestigeGoldMore(defeated));
    player.gold += gold;
    bgKill(defeated, gold);
    track("goldEarned", gold);
    track("kills");
    codexKill(defeated);
    prestigeOnKill(defeated);
    if (defeated.rarity === "Magic") track("magicKills");
    if (defeated.rarity === "Rare") {
        track("rareKills");
        // Laak's Fists: a permanent per-character count of Rare packs slain while one is worn.
        GEAR_SLOTS.forEach(slot => {
            const item = getEquippedItem(slot);
            if (item?.rarity !== "Unique" || !uniqueDefs[item.uniqueKey]?.effect.rarePackPhys) return;
            player.uniqueCounters[item.uniqueKey] = (player.uniqueCounters[item.uniqueKey] || 0) + 1;
            invalidateStats()
        })
    }
    gainExperience((zone.xp + defeated.level * 5) * reward.xp);
    barkOnKill();
    // Increased chance to find Items (passives and gear) raises item and currency drops alike.
    const findBonus = passives.loot + gear.itemDrop + uniqueStat("itemFind"),
        itemChance = gearChance(run) * (run?.depths ? 0 : 1) * reward.loot * (1 + uniqueStat("itemQuantity")) * tormentScale(TORMENT_DROPS);
	// Each item drop first rolls to be a unique (the same chance everywhere, EARLY_UNIQUE_MORE times it in
    // Zones 1-2 for twink uniques); failing that, rollLootRarity rolls Rare, then Magic, then Normal.
    // More drops (Quantity) means more uniques.
    const uniqueChance = UNIQUE_DROP_CHANCE * (!run && ["beach", "caves"].includes(player.zone) ? EARLY_UNIQUE_MORE : 1) * (1 + rarity) * (uniqueMapEffect("uniqueChance") || 1),
        itemLevel = run ? runItemLevel(run) : defeated.level,
        accessories = uniqueMapEffect("rareAccessories") || tomeEffect("rareAccessories");
    for (let i = rollDropCount(itemChance); i > 0; i--) {
        const item = Math.random() < uniqueChance ? makeUnique(itemLevel, Boolean(run), { slots: accessories ? ACCESSORY_SLOTS : null, tierFor: unidentifiedTier, weight: mindscapeUniqueWeight(run) }) :
            makeItem(randomGearSlot(accessories ? ACCESSORY_SLOTS : GEAR_SLOTS), accessories || uniqueMapEffect("corruptedExalted") || tomeEffect("allRareGear") ? "Rare" : rollLootRarity(itemLevel, rarity, !run), itemLevel, null, uniqueMapEffect("chaseWeight") || 1, unidentifiedTier);
        applyUniqueMapLoot(item); 
		        upgradeMapRare(item, run, rarity);
        if (run?.mindscape) atanTouch(item, mindscapeAtanChance(run));
        if (item.rarity === "Rare" && tomeEffect("twistRares")) twistOutcome(item);
        if (uniqueMapEffect("itemsToGold")) {
            const value = sellValue(item);
            player.gold += value;
            track("goldEarned", value);
        } else tomeReceive(unidentify(item))
    }
    // Increased chance to find Currency adds to the Items bonus. Item Rarity makes the rarer orbs likelier:
    // Inside maps the low Motes drop at MAP_LOW_MOTE_SHARE (Labyrinth Tomes take the rest of their share).
    // all of its value for Exalted, Twisting and Annulment Orbs, half of it for Divine, Sacred and Dominance Orbs and Reflected Motes.
    const currencyQuantity = depthsLootScale(run) * currencyScale * (1 + findBonus + gear.currencyFind) * (uniqueMapEffect("currencyFind") || 1) * tormentScale(TORMENT_DROPS) * (ZONE_MOTE_MORE[player.zone] || 1),
        lowCurrency = currencyQuantity * (1 + uniqueStat("lowCurrencyFind")) * (run && !run.depths ? MAP_LOW_MOTE_SHARE : 1),
        highMotes = 1 + (tomeEffect("highMotes") || 0),
        // Augmentation, Twisted and Void Motes drop at MAP_HIGH_MOTE_SCALE inside maps (not the Depths).
        mapHighMote = type => run && !run.depths && ["exalted", "twisting", "annulment"].includes(type) ? MAP_HIGH_MOTE_SCALE : 1,
        // Maps use the maps column of currencyDropRates; zones use their own campaign column.
        rates = run ? "maps" : player.zone,
        // Atan's Motes ignore Ruin's Quantity and Rarity, so pushing deeper ranks doesn't outrun their rarity.
        ruin = run?.infinite ? INFINITE_RANK_YIELD * infiniteRunRank() / 100 : 0,
        atanQuantity = ruin ? 1 - ruin / (1 + runQuantity(run) / 100) : 1,
        orbRarity = { exalted: 1 + rarity, twisting: 1 + rarity, annulment: 1 + rarity, divine: 1 + rarity / 2, sacred: 1 + rarity / 2, dominance: 1 + rarity / 2, mirror: (1 + (rarity - ruin) / 2) * atanQuantity };
    const dropOrbs = (type, chance) => { for (let i = rollDropCount(chance) * (type === "chaos" && uniqueMapEffect("doubleChaos") ? 2 : 1); i > 0; i--) dropRunMote(type) };
    ["transmute", "alteration", "binding", "chaos", "scouring"].forEach(type => dropOrbs(type, currencyDropRates[type][rates] * lowCurrency));
    ["exalted", "twisting", "annulment", "divine", "sacred", "dominance", "mirror"].forEach(type => dropOrbs(type, currencyDropRates[type][rates] * currencyQuantity * orbRarity[type] * (type === "mirror" ? 1 : highMotes) * (type === "exalted" && run && !run.depths ? MAP_AUG_SHARE : 1) * mapHighMote(type)));
    // Treasures use the item drop rules: Item Quantity and find bonuses, plus Item Rarity (half of it for the rarest).
    const treasureQuantity = (run?.depths ? 0 : 1) * currencyScale * (1 + findBonus) * tormentScale(TORMENT_DROPS) * TREASURE_ZONE_SCALE[player.zone] * (1 + (tomeEffect("treasureFind") || 0));
    Object.entries(treasureDefs).forEach(([key, def]) => { if (def.zones && !def.zones.includes(player.zone) || def.maps && !run) return; for (let i = rollDropCount(def.rate * treasureQuantity * (1 + rarity * (def.rarity ?? 1))); i > 0; i--) dropTreasure(key) });
    applyKillEffects(defeated);
    rollMapDrops();
    if (run) return mapMonsterSlain(defeated);
    if (defeated.gate) return gateBossSlain(defeated);
    enemy = createEnemy()
}

// Opens one Treasure: gold, a stack of one random Mote (never Reflected), or a unique of its tiers (legendaryChance: now and then a Legendary instead).
// Uniques come from every class's pool, slightly favour jewellery and Heirlooms (TREASURE_FAVOURED_UNIQUE_WEIGHT),
// and are handed over identified, at your level; they need a free pack slot.
function openTreasure(key, quiet = false) {
    const def = treasureDefs[key];
    if (!def || !(player.treasures[key] > 0)) return;
    if (def.uniqueTiers && (lootQueue.length || packCount() >= INVENTORY_LIMIT)) return notice(`Make room in your Inventory before opening the ${def.name}.`);
    player.treasures[key]--;
    if (def.gold) {
        const gold = roll(def.gold[0], def.gold[1]);
        player.gold += gold;
        track("goldEarned", gold);
        if (!quiet) notice(`You open the ${def.name}: ${gold.toLocaleString()} gold.`)
    } else if (def.motes) {
        const types = CURRENCY_KEYS.filter(type => type !== "mirror"),
            type = types[roll(0, types.length - 1)];
        player.currencies[type] += def.motes;
        player.lifetime.currencyFound[type] += def.motes;
        if (!quiet) notice(`You open the ${def.name}: ${def.motes} ${currencyNames[type]}s.`)
    } else if (def.tomes) {
        const [count, exquisite, prime] = def.tomes, categories = Object.keys(tomeCategories);
        if (!quiet) notice(`You open the ${def.name}.`);
        for (let i = 0; i < count; i++) gainTome(categories[roll(0, categories.length - 1)] + (Math.random() < exquisite ? 2 : Math.random() < prime ? 1 : 0))
    } else if (def.chero) {
        if (!quiet) notice(`You open the ${def.name}.`);
        receiveItem(cheroUnique(def), true)
    } else {
        const [minTier, maxTier] = def.uniqueTiers,
            item = makeUnique(player.level, Boolean(def.tierWeights), { legendary: def.legendaryChance || false, minTier, maxTier, weight: def.tierWeights ? tier => def.tierWeights[tier] || 0 : undefined,
                anyClass: true, slotWeight: slot => [...ACCESSORY_SLOTS, "heirloom"].includes(slot) ? TREASURE_FAVOURED_UNIQUE_WEIGHT : 1 });
        if (!quiet) notice(`You open the ${def.name}.`);
        receiveItem(item, true)
    }
    if (!player.treasures[key]) delete player.treasures[key];
    if (!quiet) renderAll()
}

// A Chero Treasure's Unique (see CHERO_OFFERS): Legendary by legendaryChance, else a tier by tierOdds, then a Unique of
// your class or all classes in that tier, prized and unfound ones likelier. A tier with nothing you can roll falls to the box's others.
function cheroUnique(def) {
    const seen = getUniquesSeen(),
        // Legendaries: only ones your class can wear until you have found all of those, then any.
        wearable = key => uniqueDefs[key].classes.includes(player.classKey),
        allWearableFound = Object.keys(uniqueDefs).every(key => !uniqueDefs[key].legendary || !wearable(key) || seen.has(key)),
        keyWeight = key => (wearable(key) || allWearableFound ? 1 : 0) * (def.prized && uniqueDefs[key].prized ? CHERO_PRIZED_WEIGHT : 1) * (def.unfound && !seen.has(key) ? CHERO_UNFOUND_WEIGHT : 1),
        rollable = tier => Object.values(uniqueDefs).some(u => u.tier === tier && !u.depths && !u.legendary && u.classes.includes(player.classKey) && (u.level ?? 1) <= player.level);
    if (def.legendaryChance && Math.random() < def.legendaryChance) return makeUnique(player.level, false, { legendary: 1, keyWeight });
    const tiers = Object.keys(def.tierOdds).map(Number).filter(rollable);
    if (!tiers.length) tiers.push(def.uniqueTiers[1]);
    let pick = Math.random() * tiers.reduce((sum, t) => sum + (def.tierOdds[t] || 1), 0);
    const tier = tiers[Math.max(0, tiers.findIndex(t => (pick -= def.tierOdds[t] || 1) < 0))];
    return makeUnique(player.level, false, { minTier: tier, maxTier: tier, weight: () => 1, legendary: false, keyWeight })
}

// Shift-right-click opens every Treasure of a kind, stopping when a Unique needs a free slot, with one summary.
function openAllTreasures(key) {
    const def = treasureDefs[key],
        roomless = () => def.uniqueTiers && (lootQueue.length || packCount() >= INVENTORY_LIMIT);
    if (!def || !(player.treasures[key] > 0) || roomless()) return openTreasure(key);
    const gold = player.gold, motes = { ...player.currencies };
    let opened = 0;
    while (player.treasures[key] > 0 && !roomless()) { openTreasure(key, true); opened++ }
    const gained = CURRENCY_KEYS.filter(type => player.currencies[type] > motes[type]).map(type => `${(player.currencies[type] - motes[type]).toLocaleString()} ${currencyNames[type]}`),
        parts = [player.gold > gold ? `${(player.gold - gold).toLocaleString()} gold` : "", ...gained].filter(Boolean);
    notice(`You open ${opened} × ${def.name}${parts.length ? `: ${parts.join(", ")}` : ""}.${player.treasures[key] ? ` Make room in your Inventory to open the other ${player.treasures[key]}.` : ""}`);
    renderAll()
}

// Game time: each 500ms heartbeat banks the real time since the last beat (x2 on Speed Up) and runs one gameTick per
// second banked, so toggling never restarts the timer or drops a tick. A browser slows a hidden tab's timers (to one
// beat a second, then about one a minute), so a late beat runs the ticks it missed, drawing the screen once after them.
// A gap longer than MAX_BEAT_GAP_MS (a sleeping PC, the tab frozen) counts as that long, so it never floods ticks.
let gameSpeed = 1, tickClock = 0;
const MAX_BEAT_GAP_MS = 120000;
// Playtime counts every second the character is open, in Town or AFK too, by the same capped real time.
let lastPlayBeat = 0;
// Esc pauses combat (setCombatPaused): its ticks stop, while the Company, autosave and playtime keep going.
let combatPaused = false;
function setCombatPaused(on) {
    combatPaused = Boolean(on);
    el("bgStage")?.classList.toggle("paused", combatPaused);
    el("returnTownButton")?.closest(".combat-controls")?.classList.toggle("paused", combatPaused)
}
function heartbeat() {
    const now = Date.now(), gap = lastPlayBeat ? Math.min(MAX_BEAT_GAP_MS, Math.max(0, now - lastPlayBeat)) : 500;
    if (player && lastPlayBeat) player.lifetime.playSeconds += gap / 1000;
    lastPlayBeat = now;
    if (Date.now() - lastSaveAt >= AUTOSAVE_IDLE_MS) requestAutosave();
    companyHeartbeat();
    codexHeartbeat();
    decayOrbPrices();
    if (combatPaused && !player?.combatActive) setCombatPaused(false); // left combat some other way (death, a lost map)
    if (combatPaused) return;
    tickClock += gap * gameSpeed;
    const ticks = Math.floor(tickClock / 1000);
    tickClock -= ticks * 1000;
    if (ticks === 1) gameTick();
    else if (ticks > 1) holdRenders(() => { for (let i = 0; i < ticks; i++) gameTick() })
}

function toggleSpeed() {
    gameSpeed = gameSpeed === 1 ? 2 : 1;
    const button = el("speedButton");
    button.setAttribute("aria-pressed", gameSpeed === 2);
    button.textContent = `${gameSpeed}X Speed`;
    settingsStore.speed = gameSpeed; // started at again next session while Settings > Remember game speed is on
    saveSettings()
}

// Frenzied Hunt, Immovable and Archmage: you always have maximum charges (kept topped up so the Buffs pane shows them).
function keepPathCharges() {
    [["brl_frenzied", "frenzy"], ["brl_chargemaster", "endurance"], ["brl_inklingsOfPower", "power"]].forEach(([node, key]) => {
        if (!brillianceRank(node)) return;
        const max = chargeTypeMax[key]();
        while (buffStacks(key) < max) gainCharge(key, max, chargeDuration());
        player.buffs.forEach(buff => { if (buff.key === key) buff.remaining = chargeDuration() })
    })
}

function gameTick() {
    if (overburdenPending) {
        overburdenPending = false;
        return returnOverburdened()
    }
    if (!player || !player.combatActive || lootQueue.length) return;
    track("combatSeconds");
    if (player.mapRun) player.mapRun.seconds = (player.mapRun.seconds || 0) + 1;
    if (enemy?.depthsBoss) depthsBossTick();
    if (enemy?.labTrial) labBossTick();
    if (enemy?.gate) gateBossTurn(false);
    tickBuffs();
    keepPathCharges();
    player.hp = Math.min(getLifeCap(), player.hp + getLifeRegen());
    tickRecoup();
    if (tickHeartstone() || tickUnflinching()) return renderAll();
    tickLeech();
    player.mana = Math.min(getMaxMana(), player.mana + getManaRegen());
    const maxEs = getMaxEs();
    if (maxEs > 0) player.es = Math.min(maxEs, player.es + maxEs * esRecoveryRate(player.esHit, player.esShatter > 0) + getOathEsRegen());
    if (player.esShatter > 0) player.esShatter--;
    // Wellspring Ward: Mana Regeneration also regenerates Energy Shield.
    if (maxEs > 0 && brillianceRank("brl_wellspringWard")) player.es = Math.min(maxEs, player.es + getManaRegen());
    // Raise Army: this second's upkeep decides how many minions strike.
    payArmyUpkeep();
    player.esHit = false;
    if (enemy) {
        // Monsters regenerate only after MONSTER_REGEN_DELAY seconds without taking damage.
        enemy.fightSeconds = (enemy.fightSeconds || 0) + 1;
        const resting = enemy.fightSeconds - (enemy.lastHitAt ?? -Infinity) >= MONSTER_REGEN_DELAY,
            regen = (enemyHasMod("regenerating") ? .03 : 0) + mapModTotal("monsterRegen") / 100 + (enemy.boss ? 0 : mapModTotal("packRegen") / 100);
        if (resting && regen) enemy.hp = Math.min(enemy.maxHp, Math.round(enemy.hp + enemy.maxHp * regen));
        // Safety net for idle play: a fight that drags on forever ends with the monster retreating.
        if (!enemy.boss && enemy.fightSeconds >= STALEMATE_SECONDS) {
            notice(`${enemy.name} retreats into the gloom after a long stalemate. A new foe approaches.`);
            enemy = createEnemy();
            renderAll();
            return
        }
    }
    const engaged = enemy; // the monster you faced as this second began
    tickEnemyEffects();
    const skill = getSkillStats(player.skill),
        actionPoints = getActionPointsPerTick(skill),
        // Shifting Stopwatch: each attack costs half or double the usual Action Points.
        nextCost = () => ACTION_COST * (player.nextAttackScale || 1),
        // The walk takes the same time with any weapon: a weapon's base speed gains Action Points faster, so it pays more.
        stride = Math.round(PACK_STRIDE * (skill.type === "spell" ? 1 : getGearStats().weaponBaseSpeed)),
        rollScale = () => { player.nextAttackScale = uniqueStat("warped") ? (Math.random() < .5 ? .5 : 2) : 1 };
    let attacks = 0, current = enemy;
    player.attackMeter += actionPoints;
    const run = player.mapRun, stage = run?.depths?.stage;
    while (enemy === current && player.attackMeter >= nextCost() && attacks < MAX_ATTACKS_PER_TICK) {
        player.attackMeter -= nextCost();
        rollScale();
        const result = performPlayerAttack();
        if (result === "empty") { player.attackMeter = 0; break }
        attacks += 1;
        // Leftover swings carry into the next pack, after PACK_STRIDE to reach it.
        if (result !== "killed") continue;
        if (attacks >= MAX_ATTACKS_PER_TICK || player.attackMeter < stride + nextCost() || !carriesInto(enemy, run, stage)) break;
        player.attackMeter -= stride;
        current = enemy
    }
    // Don't bank unlimited attacks when the per-tick cap is hit.
    player.attackMeter = Math.min(player.attackMeter, nextCost());
    // You strike first: only a monster you faced all second, still standing, answers once at its end. One that
    // arrived this second (after a damage-over-time kill or a carried-over swing) waits for the next.
    if (player?.combatActive && enemy && enemy === engaged && enemy === current && enemy.hp > 0) performEnemyAttack();
    renderAll()
}

// A kill's leftover swings only carry into an ordinary pack of the same fight: never a boss, gate, Echo,
// training dummy, a new map or Depths tile, or past a full Inventory.
function carriesInto(foe, run, stage) {
    return Boolean(foe) && !foe.boss && !foe.gate && !foe.echo && !foe.depthsBoss && !training && !lootQueue.length
        && player.combatActive && player.mapRun === run && player.mapRun?.depths?.stage === stage
}

function selectZone(key) {
    const zone = zones[key];
    if (player.mapRun) {
        notice("You're inside a map. Finish or abandon it in the Endless Labyrinth first.");
        renderAll();
        return
    }
    if (player.combatActive) {
        notice("Return to town before changing zones.");
        renderAll();
        return
    }
    if (!zoneOpen(key)) {
        notice(player.level < zone.min ? `${zone.name} unlocks at level ${zone.min}; clear your current ten-level expedition first.` : `${zone.name} is shut: ${zoneLockText(key)} first.`);
        renderAll();
        return
    }
    player.zone = key;
    dropStolenMods();
    player.pendingAilments = null; // carried ailments never follow you out
    enemy = null;
    renderAll()
}

function getSkillSwapState() { return player.skillSwaps }

// Changing skill is always free in Zone 1. In other zones the first change is free (player.skillSwaps marks it used)
// and every later change in that zone costs SKILL_SWAP_GOLD.
const SKILL_SWAP_GOLD = 20000;
function skillSwapCost() { return player.zone !== "beach" && getSkillSwapState()[player.zone] ? SKILL_SWAP_GOLD : 0 }

function swapSkillInTown(nextSkill) {
    const swaps = getSkillSwapState(), cost = skillSwapCost();
    if (player.combatActive) {
        notice("Return to town before changing your active skill.");
        renderAll();
        return
    }
    if (nextSkill === player.skill) {
        notice(`${skills[nextSkill].name} is already equipped.`);
        renderAll();
        return
    }
    if (player.gold < cost) {
        notice(`Changing your skill again in ${zones[player.zone].name} costs ${cost.toLocaleString()} gold.`);
        renderAll();
        return
    }
    if (!skillWeaponReady(nextSkill)) {
        notice(`${skills[nextSkill].name} needs a ${skillWeaponLabel(skills[nextSkill])} in your main hand. Equip one first.`);
        renderAll();
        return
    }
    // Each skill has its own Core Runes: changing skill removes the Core Rune, after a second click to confirm.
    // Raise Army's other minion types keep their Core Runes aside (player.minions.cores); those go too.
    const coreSet = player.runes.slots[0] || Object.values(player.minions?.cores || {}).some(core => core?.rune);
    if ((coreSet || cost) && !confirmTwice(`skillSwap:${nextSkill}`)) return;
    if (coreSet) clearCoreRune();
    player.gold -= cost;
    player.skill = nextSkill;
    swaps[player.zone] = true;
    player.attackMeter = 0;
    enemy = null;
    renderAll()
}

function isDualWieldUnlocked() { return getPassiveStats().dualWield > 0 }

// Heave the Earth (Marauder keystone) lets two-handed weapons be dual wielded. It needs Dual Wield Training,
// and does nothing (no penalty either) while that passive is refunded.
function hasHeaveTheEarth() { return brillianceRank("brl_heaveTheEarth") > 0 && isDualWieldUnlocked() }

function equippedSlotForItem(item) { return Object.keys(player.equipped).find(slot => player.equipped[slot] === item.id) }

// A one-handed weapon can go in the off-hand once dual wielding is unlocked.
// Two-handed weapons leave the off-hand empty, except a Bow, which can carry a Quiver.
// A Quiver only works alongside a Bow.
function offhandAllowedWith(weapon, offhand) {
    if (!offhand) return true;
    if (offhand.type === "Quiver") return weapon?.type === "Bow";
    return !weapon || weapon.hands !== 2 || (offhand.slot === "weapon" && hasHeaveTheEarth())
}

// Gear needs character level (item level - 3) to wear, capped at the level cap. Uniques can be worn at any level.
function requiredLevel(item) { return item.rarity === "Unique" ? 1 : clamp((item.itemLevel || 1) - 3, 1, MAX_LEVEL) }

// Class bases (every slot, weapons included) also need their class's attribute,
// as in PoE: 20 on the lowest bases, rising with the base's level to 46 on level 48 bases. Bases shared by
// several classes need none. Uniques follow their base, or their class when their base isn't a regular one.
const CLASS_ATTRIBUTE = { marauder: "str", ranger: "dex", witch: "int" },
    ATTRIBUTE_LABELS = { str: "Str", dex: "Dex", int: "Int" },
    ATTRIBUTE_REQ_MIN = 20, ATTRIBUTE_REQ_MAX = 46, ATTRIBUTE_REQ_TOP_BASE = 48,
    ATTRIBUTE_REQ_START = 17; // level 1 bases: every class starts with 17 of its attribute

function attributeRequirement(item) {
    const base = equipmentBases[item.slot]?.find(def => def.name === item.baseName),
        classes = base?.classes || (item.rarity === "Unique" ? uniqueDefs[item.uniqueKey]?.classes : null);
    // A base can set its own requirements instead (Champion Kite Shield: Str and Int), and so can a unique (attribute stackers).
    const own = item.rarity === "Unique" ? uniqueDefs[item.uniqueKey]?.requires : null;
    if (own) return Object.entries(own).map(([stat, value]) => ({ stat, value }));
    if (base?.requires) return Object.entries(base.requires).map(([stat, value]) => ({ stat, value }));
    if (!classes || classes.length !== 1) return null;
    const level = clamp(base?.level ?? 1, 1, ATTRIBUTE_REQ_TOP_BASE);
    return [{ stat: CLASS_ATTRIBUTE[classes[0]], value: level === 1 ? ATTRIBUTE_REQ_START : Math.round(ATTRIBUTE_REQ_MIN + (ATTRIBUTE_REQ_MAX - ATTRIBUTE_REQ_MIN) * (level - 1) / (ATTRIBUTE_REQ_TOP_BASE - 1)) }]
}

const meetsAttributeRequirement = item => (attributeRequirement(item) || []).every(req => getAttribute(req.stat) >= req.value);
const attributeRequirementText = item => (attributeRequirement(item) || []).map(req => `${req.value} ${ATTRIBUTE_LABELS[req.stat]}`).join(", ");

// Mainhand-only Uniques (The Unbent Oath, The Long Swing, The Founding Stone) never go in the off-hand.
function canGoInOffhand(item) { return item.slot === "offhand" || (item.slot === "weapon" && (item.hands === 1 || hasHeaveTheEarth()) && isDualWieldUnlocked() && !(item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.mainhandOnly)) }

// A taken-off item goes to the end of the pack (the first empty cell), so the grid never reshuffles.
function unequipSlot(slot, reason) {
    const item = getEquippedItem(slot);
    player.equipped[slot] = null;
    invalidateStats();
    if (!item) return;
    const index = player.inventory.indexOf(item);
    if (index >= 0) player.inventory.push(...player.inventory.splice(index, 1));
    if (reason) notice(`${item.name} ${reason}.`)
}

// Equips an item, or unequips it if already worn.
// targetSlot: "weapon" (main hand) or "offhand" for weapons; ignored for armour/rings.
function equipItem(id, targetSlot = null) {
    const item = getItem(id);
    if (!item || isMapItem(item) || !player.inventory.includes(item)) return; // stashed items must be taken out first

    const currentSlot = equippedSlotForItem(item);
    if (currentSlot) {
        unequipSlot(currentSlot, "unequipped");
        normalizeVitals();
        renderAll();
        return
    }
    if (item.unidentified) {
        notice(`Identify ${item.name} before equipping it.`);
        renderAll();
        return
    }
    if (player.level < requiredLevel(item)) {
        notice(`${item.name} requires level ${requiredLevel(item)}.`);
        renderAll();
        return
    }
    if (!meetsAttributeRequirement(item)) {
        notice(`${item.name} requires ${attributeRequirementText(item)}.`);
        renderAll();
        return
    }

    // Rings go where asked, else into an empty ring slot, else replace the ring it improves on most.
    const ringSlot = () => ["ring", "ring2"].includes(targetSlot) ? targetSlot : player.equipped.ring === null ? "ring" : player.equipped.ring2 === null ? "ring2" : bestRingSlot(item);
    // Heirlooms: where asked, else the slot holding the same chase Heirloom (a swap), else an empty open slot, else the first.
    const heirloomSlot = () => HEIRLOOM_SLOTS.includes(targetSlot) && heirloomSlotOpen(targetSlot) ? targetSlot :
        HEIRLOOM_SLOTS.find(slot => chaseHeirloomWorn(item, slot === "heirloom" ? "heirloom2" : "heirloom")) || HEIRLOOM_SLOTS.find(slot => heirloomSlotOpen(slot) && player.equipped[slot] === null) || "heirloom";
    const slot = item.slot === "weapon" ? (targetSlot === "offhand" ? "offhand" : "weapon") : item.slot === "ring" ? ringSlot() : item.slot === "heirloom" ? heirloomSlot() : item.slot;
    if (chaseHeirloomWorn(item, slot)) {
        notice(`You're already wearing ${item.name}. It is Unique-Equipped.`);
        renderAll();
        return
    }
    const legendaryWorn = legendaryWornElsewhere(item, slot);
    if (legendaryWorn) {
        notice(`You're already wearing ${legendaryWorn.name}. Only one Legendary can be equipped at a time.`);
        renderAll();
        return
    }
    if (slot === "offhand" && !canGoInOffhand(item)) return renderAll();
    // Gravewake Ichor: no off-hand and no two-handed weapon while it's worn.
    if (uniqueStat("noOffhand") && !HEIRLOOM_SLOTS.includes(slot) && (slot === "offhand" || item.hands === 2)) {
        notice(`You can't wield ${slot === "offhand" ? "an off-hand" : "a two-handed weapon"} while wearing ${ichorItem().name}.`);
        renderAll();
        return
    }
    if (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.noOffhand && (getEquippedItem("offhand") || getEquippedItem("weapon")?.hands === 2)) {
        notice(`${item.name} can't be worn with an off-hand or a two-handed weapon. Take them off first.`);
        renderAll();
        return
    }

    if (slot === "offhand" && item.type === "Quiver" && getEquippedItem("weapon")?.type !== "Bow") {
        notice(`${item.name} needs a Bow in your main hand.`);
        renderAll();
        return
    }
    if (slot === "weapon" && !offhandAllowedWith(item, getEquippedItem("offhand"))) unequipSlot("offhand", item.hands === 2 ? "unequipped for a two-handed weapon" : "unequipped (quivers need a bow)");
    if (slot === "offhand" && !offhandAllowedWith(getEquippedItem("weapon"), item)) unequipSlot("weapon", "unequipped to make room for an off-hand");
    const replaced = getEquippedItem(slot);
    if (player.equipped[slot] !== null) unequipSlot(slot, `replaced by ${item.name}`);
    // A swap: the item taken off takes the cell the new one left.
    if (replaced) {
        const from = player.inventory.indexOf(item), to = player.inventory.indexOf(replaced);
        if (from >= 0 && to >= 0) [player.inventory[from], player.inventory[to]] = [replaced, item]
    }
    player.equipped[slot] = id;
    player.weaponWarned = false;
    invalidateStats();

    normalizeVitals();
    renderAll();
}

// Removes gear that can't legally be worn (used after loading a save). Returns the names removed.
function validateEquipment() {
    const removed = [];
    Object.keys(player.equipped).forEach(slot => {
        const item = getEquippedItem(slot);
        const fits = item && (slot === "offhand" ? canGoInOffhand(item) : slot === "ring2" ? item.slot === "ring" : slot === "heirloom2" ? item.slot === "heirloom" && heirloomSlotOpen(slot) && !chaseHeirloomWorn(item, slot) : item.slot === slot);
        if (player.equipped[slot] !== null && !fits) {
            if (item) removed.push(item.name);
            player.equipped[slot] = null;
            invalidateStats()
        }
    });
    if (player.equipped.offhand !== null && !offhandAllowedWith(getEquippedItem("weapon"), getEquippedItem("offhand"))) {
        removed.push(getEquippedItem("offhand").name);
        player.equipped.offhand = null;
        invalidateStats()
    }
    // Only one Legendary Unique: any after the first worn are taken off.
    Object.keys(player.equipped).filter(slot => isLegendary(getEquippedItem(slot))).slice(1).forEach(slot => {
        removed.push(getEquippedItem(slot).name);
        player.equipped[slot] = null;
        invalidateStats()
    });
    // Gravewake Ichor can't be worn with an off-hand or a two-handed weapon.
    if (uniqueStat("noOffhand") && (getEquippedItem("offhand") || getEquippedItem("weapon")?.hands === 2)) {
        const ichor = ichorItem();
        removed.push(ichor.name);
        player.equipped[equippedSlotForItem(ichor)] = null;
        invalidateStats()
    }
    return removed
}

// Corrupted and mirrored items, and Boss Keys, can't be crafted on.
function canModify(item) { return Boolean(item) && !item.corrupted && !item.mirrored && !item.bossKey && !item.unidentified }

// Fractured mods (Crafting Bench) are locked: no currency or bench action changes or removes them.
const unfracturedMods = item => item.mods.filter(mod => !mod.fractured);
// Fractured mods and the prefix or suffix a Special Craft locks: re-rolls and removals leave these alone.
const isLockedMod = (mod, item) => mod.fractured || (!mod.special && item.mods.some(craft => craft.special && SPECIAL_CRAFTS[craft.key]?.locks && SPECIAL_CRAFTS[craft.key].locks === modSide(mod))),
    lockedMods = item => item.mods.filter(mod => isLockedMod(mod, item)),
    changeableMods = item => item.mods.filter(mod => !isLockedMod(mod, item));

function transmuteItem(id) {
    const item = getItem(id);
    if (!canModify(item) || item.rarity !== "Normal") return;
    if (player.currencies.transmute < 1) {
        notice("You need a Sublime Mote.");
        renderAll();
        return
    }
    spendCurrency("transmute");
    item.rarity = "Magic";
    item.mods = rollAffixes(item, 1, itemModLevel(item));
    invalidateStats();
    item.name = buildItemName(item);
    normalizeVitals();
    renderAll()
}

function rerollItem(id) {
    const item = getItem(id);
    if (!canModify(item) || !craftsAsRare(item)) return;
    if (player.currencies.chaos < 1) {
        notice("You need a Havoc Mote.");
        renderAll();
        return
    }
    spendCurrency("chaos");
    // Fractured and locked mods stay put; the rest (Special Crafts too) are rolled again around them,
    // honouring any "Cannot roll" ban that was on the item.
    const bannedTags = bannedModTags(item);
    item.mods = lockedMods(item);
    item.mods.push(...rollAffixes(item, Math.max(0, rareModCount(item) - item.mods.length), itemModLevel(item), { bannedTags }));
    invalidateStats();
    item.name = buildItemName(item);
    normalizeVitals();
    renderAll()
}

// Light Mote (Orb of Alteration): re-rolls a Magic item into a new single random mod; chase mods can roll.
const canAlter = item => canModify(item) && item.rarity === "Magic" && !item.mods.some(mod => mod.fractured);

function alterItem(id) {
    const item = getItem(id);
    if (!canAlter(item)) return;
    if (player.currencies.alteration < 1) {
        notice("You need a Light Mote.");
        renderAll();
        return
    }
    spendCurrency("alteration");
    item.mods = [];
    item.mods = rollAffixes(item, 1, itemModLevel(item), { chase: true });
    invalidateStats();
    item.name = buildItemName(item);
    normalizeVitals();
    renderAll()
}

// Bound Mote (Orb of Binding): Normal → Rare, with at least BOUND_GREATER_MODS mods of Greater tier or higher.
const BOUND_GREATER_MODS = 2;

function bindItem(id) {
    const item = getItem(id);
    if (!canModify(item) || item.rarity !== "Normal") return;
    if (player.currencies.binding < 1) {
        notice("You need a Bound Mote.");
        renderAll();
        return
    }
    spendCurrency("binding");
    item.rarity = "Rare";
    item.mods = rollAffixes(item, rareModCount(item), itemModLevel(item));
    const greater = item.mods.filter(mod => tierOrder.indexOf(mod.tier) >= 1).length;
    shuffle(item.mods.filter(mod => mod.tier === "Lesser" && !isChaseMod(mod))).slice(0, Math.max(0, BOUND_GREATER_MODS - greater)).forEach(mod => setModTier(mod, "Greater"));
    invalidateStats();
    item.name = buildItemName(item);
    normalizeVitals();
    renderAll()
}

// Null Mote (Orb of Scouring): strips every mod from a Magic or Rare item and returns it to Normal.
// Fractured mods stay, and an item that keeps one keeps its rarity. An enchantment stays too.
const canScour = item => canModify(item) && ["Magic", "Rare"].includes(item.rarity) && changeableMods(item).length > 0;

function scourItem(id) {
    const item = getItem(id);
    if (!canScour(item)) return;
    if (player.currencies.scouring < 1) {
        notice("You need a Null Mote.");
        renderAll();
        return
    }
    spendCurrency("scouring");
    item.mods = lockedMods(item);
    if (!item.mods.length) item.rarity = "Normal";
    invalidateStats();
    item.name = buildItemName(item);
    normalizeVitals();
    renderAll()
}

function exaltedItem(id) {
    const item = getItem(id);
    const canPromoteMagic = item && item.rarity === "Magic" && item.mods.length === 1;
    const canAddRareModifier = craftsAsRare(item) && openSides(item).length > 0;
    if (!canModify(item) || (!canPromoteMagic && !canAddRareModifier)) return;

    if (player.currencies.exalted < 1) {
        notice("You need an Augmentation Mote.");
        renderAll();
        return
    }
    spendCurrency("exalted");
    // Promote first, so the new mod can be a Rare-only one.
    if (canPromoteMagic) item.rarity = "Rare";
    item.mods.push(...rollAffixes(item, 1, itemModLevel(item), { chase: true }));
    invalidateStats();
    item.name = buildItemName(item);
    normalizeVitals();
    renderAll()
}

// Holy Mote (Path of Exile rules): on a Magic, Rare or Unique item, re-rolls the value of every
// explicit mod that has a range, within that mod's current tier. Base (implicit) stats and fixed
// values never change.
//   - Rolled affixes re-roll their `roll` between affixDefs min and max (skipped if min === max).
//   - Unique mods are fixed unless they carry `range: [min, max]`; those re-roll inside that range.
//   - A unique's own ranged effects (item.uniqueRolls) re-roll too.
const affixHasRange = mod => { const range = affixTierRanges(mod.key, mod.level, mod.craftScale || 1)[mod.tier]; return Boolean(range) && range[0] !== range[1] };

function isDivinableMod(mod) {
    if (mod.fractured) return false;
    if (mapModDefs[mod.key]) return Number.isFinite(mod.roll);
    if (isChaseMod(mod)) { const range = chaseTierRange(mod.key, mod.tier); return Boolean(range) && (range.min !== range.max || range.min2 !== range.max2) }
    if (Array.isArray(mod.range)) return mod.range[0] !== mod.range[1];
    return Boolean(affixDefs[mod.key]) && Number.isFinite(mod.quality) && Number.isFinite(mod.level) && affixHasRange(mod)
}

function rerollModValue(mod) {
    if (isChaseMod(mod)) {
        mod.roll = Math.random();
        setChaseValues(mod);
        return
    }
    if (mapModDefs[mod.key]) {
        mod.roll = Math.random();
        mod.value = mapModValue(mod.key, mod.tier, mod.roll);
        return
    }
    if (Array.isArray(mod.range)) {
        const [min, max] = mod.range;
        mod.value = roundStat(mod.key, min + Math.random() * (max - min));
        return
    }
    mod.quality = Math.random();
    mod.value = affixValue(mod.key, mod.quality, mod.level, mod.tier, mod.craftScale || 1)
}

const hasUniqueRolls = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]) && rangedUniqueEffects(uniqueDefs[item.uniqueKey]).some(key => { const [min, max] = uniqueDefs[item.uniqueKey].effect[key]; return min !== max });

function canDivine(item) { return canModify(item) && ["Magic", "Rare", "Unique"].includes(item.rarity) && (item.mods.some(isDivinableMod) || hasUniqueRolls(item)) }

function divineItem(id) {
    const item = getItem(id);
    if (!canDivine(item)) return;
    if (player.currencies.divine < 1) {
        notice("You need a Holy Mote.");
        renderAll();
        return
    }
    spendCurrency("divine");
    const changes = item.mods.filter(isDivinableMod).map(mod => {
        const before = formatModPlain(mod);
        rerollModValue(mod);
        return `${before} → ${formatModPlain(mod)}`
    });
    if (hasUniqueRolls(item)) {
        const before = uniqueEffectLines(item);
        rollUniqueEffects(item);
        uniqueEffectLines(item).forEach((line, i) => { if (line !== before[i]) changes.push(`${before[i]} → ${line}`) })
    }
    invalidateStats();
    notice(`Holy Mote re-rolls ${item.name}: ${changes.join("; ")}.`);
    normalizeVitals();
    renderAll()
}

// Mirrored copies (retired 2026-11-23, kept for a possible return, e.g. mirrored maps): mirrorItem makes a mirrored copy of
// any non-Unique, non-corrupted, non-mirrored item. The original is untouched; the copy is identical but flagged
// `mirrored`, which blocks every kind of crafting on it (see canModify). Nothing calls it now: the Reflected Mote
// uses reflectItem below. Mirrored items already in saves keep working as before.
function canMirror(item) { return canModify(item) && item.rarity !== "Unique" }

function mirrorItem(id) {
    const item = getItem(id);
    if (!canMirror(item)) return;
    if (player.currencies.mirror < 1) {
        notice("You need a Reflected Mote.");
        renderAll();
        return
    }
    const storage = isMapItem(item) ? player.maps : player.inventory;
    if (isMapItem(item) ? !item.bossKey && mapStashCount() >= MAP_STASH_LIMIT : packCount() >= INVENTORY_LIMIT) {
        notice(`Your ${isMapItem(item) ? "map stash" : "inventory"} is full. Make room for the copy first.`);
        renderAll();
        return
    }
    spendCurrency("mirror");
    storage.push({ ...JSON.parse(JSON.stringify(item)), id: itemId++, mirrored: true });
    notice(`The Reflected Mote reflects ${item.name}. A mirrored copy is now in your inventory; it can't be modified.`);
    renderAll()
}

// Atan's Mote (2026-11-23, key "mirror"), the rarest Mote: gives one uncorrupted, non-mirrored piece of gear (never a map,
// nor an Heirloom, which the bench can't take) Atan's Slot for good (item.atan; see modsWithAtan in items.js). It opens
// empty, as a prefix; the bench's Atan's Slot actions (town.js) set its side and fill it. Once per item.
function reflectReason(item) {
    if (!canModify(item)) return "Can't be modified";
    if (isMapItem(item)) return "Only on gear";
    if (item.slot === "heirloom") return "Heirlooms can't hold Atan's Slot";
    if (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.noAtan) return "Can't hold Atan's Slot";
    return item.atan ? "Already holds Atan's Slot" : ""
}

function reflectItem(id) {
    const item = getItem(id);
    if (!item || reflectReason(item)) return;
    if (player.currencies.mirror < 1) {
        notice(`You need ${withArticle(currencyNames.mirror)}.`);
        renderAll();
        return
    }
    spendCurrency("mirror");
    item.atan = { side: "prefix", mod: null, origin: null };
    notice(`${item.name} gains Atan's Slot. Craft or roll it at the Crafting Bench.`);
    renderAll()
}

// Twisted Mote (like Path of Exile's Vaal Orb, without the outcomes that ruin an item): on any uncorrupted
// equipment or map, one of three things happens at random, then the item is corrupted for good:
//   - up to half its mods (at least one) are re-rolled: 1–2 on gear, 1–3 on maps; fractured mods stay,
//     and a unique re-rolls from its own mod pool,
//   - nothing changes,
//   - gear gains one Twisted mod in its base section (rollTwistedMod); a map gains one extra random
//     map mod, even past its usual mod limits (a Normal map becomes Magic).
const canTwist = item => canModify(item);

function rerollTwistedMods(item) {
    const choices = changeableMods(item);
    if (!choices.length) return 0;
    const picked = shuffle(choices).slice(0, roll(1, Math.max(1, Math.floor(item.mods.length / 2))));
    item.mods = item.mods.filter(mod => !picked.includes(mod));
    if (item.rarity === "Unique" && !isMapItem(item)) {
        const pool = uniqueModPool(uniqueDefs[item.uniqueKey]).filter(key => !item.mods.some(mod => mod.key === key));
        item.mods.push(...uniqueModPicks(item, pool, picked.length, item.itemLevel))
    } else item.mods.push(...rollAffixes(item, picked.length, itemModLevel(item)));
    return picked.length
}

function addTwistedMapMod(item) {
    const keys = mapModPool(item).filter(key => !item.mods.some(mod => mod.key === key));
    if (!keys.length) return null;
    const mod = makeMapMod(keys[roll(0, keys.length - 1)], item.mapTier);
    item.mods.push(mod);
    if (item.rarity === "Normal") item.rarity = "Magic";
    item.name = buildItemName(item);
    return mod
}

function twistingItem(id) {
    const item = getItem(id);
    if (!canTwist(item)) return;
    if (player.currencies.twisting < 1) {
        notice("You need a Twisted Mote.");
        renderAll();
        return
    }
    spendCurrency("twisting");
    const result = twistOutcome(item);
    invalidateStats();
    notice(`The Twisted Mote twists ${item.name}: ${result}.`);
    normalizeVitals();
    renderAll()
}

// One of the Twisted Mote's three outcomes, then the item is corrupted. Returns what happened.
function twistOutcome(item) {
    const outcome = roll(0, 2);
    let result = "nothing else changes";
    if (outcome === 0) {
        const count = rerollTwistedMods(item);
        if (count) result = `${count} of its mods ${count === 1 ? "is" : "are"} re-rolled`
    }
    if (outcome === 1 && isMapItem(item)) {
        const mod = addTwistedMapMod(item);
        if (mod) result = `it gains an extra mod: ${formatModPlain(mod)}`
    } else if (outcome === 1) {
        const mod = rollTwistedMod(item);
        item.base.push(mod);
        result = `it gains a Twisted mod: ${formatModPlain(mod)}`
    }
    item.corrupted = true;
    return result
}

// Void Mote, Ascendant Mote and Transcendent Mote: Magic or Rare gear (and craftable Depths Uniques) only, and never a fractured mod.
const canTierOrb = item => canModify(item) && !isMapItem(item) && (item.rarity === "Magic" || craftsAsRare(item));
const canAnnul = item => canTierOrb(item) && changeableMods(item).length > 0;
// Raisable mods: not fractured, not chase, below Divine, and the next tier fits the item level (ITEM_TIER_FLOORS).
// The Transcendent Mote can lift them to Divine; only the Bench's Abyssal Raise reaches Abyssal (benchAbyssal).
// Crafted mods are left alone, so the bench's crafted mod can't be lifted to Holy.
const tierOrbRaisableMods = item => unfracturedMods(item).filter(mod => !mod.crafted && !isChaseMod(mod) && tierOrder.indexOf(mod.tier) >= 0 && tierOrder.indexOf(mod.tier) < tierOrder.indexOf("Divine") && canRaiseTierOn(mod, item));
// The Ascendant Mote stops at Exalted; only drops and the Transcendent Mote reach Divine.
const sacredRaisableMods = item => tierOrbRaisableMods(item).filter(mod => tierOrder.indexOf(mod.tier) < ASCEND_TOP_TIER);
const canSacred = item => canTierOrb(item) && sacredRaisableMods(item).length > 0;
// Dominance raises one mod a tier and lowers a different one (like an Orb of Conflict); nothing is destroyed.
// Abyssal mods are never lowered.
const tierOrbLowerableMods = item => unfracturedMods(item).filter(mod => !mod.crafted && !isChaseMod(mod) && tierOrder.includes(mod.tier) && mod.tier !== tierOrder[0] && mod.tier !== "Abyssal");
const dominanceRaisers = item => { const lowerable = tierOrbLowerableMods(item); return tierOrbRaisableMods(item).filter(mod => lowerable.some(other => other !== mod)) };
const canDominate = item => canTierOrb(item) && dominanceRaisers(item).length > 0;

const raiseModTier = mod => { const from = mod.tier; setModTier(mod, tierOrder[tierOrder.indexOf(from) + 1]); return `${formatModPlain(mod)} (${tierName(from)} → ${tierName(mod.tier)})` };

function annulItem(id) {
    const item = getItem(id);
    if (!canAnnul(item)) return;
    if (player.currencies.annulment < 1) {
        notice("You need a Void Mote.");
        renderAll();
        return
    }
    spendCurrency("annulment");
    const mods = changeableMods(item),
        mod = mods[roll(0, mods.length - 1)];
    item.mods.splice(item.mods.indexOf(mod), 1);
    // A Magic item left with no mods goes back to Normal, so it can be transmuted again.
    if (item.rarity === "Magic" && !item.mods.length) {
        item.rarity = "Normal";
        item.name = buildItemName(item)
    }
    invalidateStats();
    notice(`Void Mote removes ${formatModPlain(mod)} from ${item.name}.`);
    normalizeVitals();
    renderAll()
}

function sacredItem(id) {
    const item = getItem(id);
    if (!canSacred(item)) return;
    if (player.currencies.sacred < 1) {
        notice("You need an Ascendant Mote.");
        renderAll();
        return
    }
    spendCurrency("sacred");
    const mods = sacredRaisableMods(item),
        change = raiseModTier(mods[roll(0, mods.length - 1)]);
    invalidateStats();
    notice(`Ascendant Mote raises a mod on ${item.name}: ${change}.`);
    normalizeVitals();
    renderAll()
}

function dominanceItem(id) {
    const item = getItem(id);
    if (!canDominate(item)) return;
    if (player.currencies.dominance < 1) {
        notice("You need a Transcendent Mote.");
        renderAll();
        return
    }
    spendCurrency("dominance");
    const raisers = dominanceRaisers(item),
        up = raisers[roll(0, raisers.length - 1)],
        lowerable = tierOrbLowerableMods(item).filter(mod => mod !== up),
        down = lowerable[roll(0, lowerable.length - 1)],
        from = down.tier,
        raised = raiseModTier(up);
    setModTier(down, tierOrder[tierOrder.indexOf(from) - 1]);
    invalidateStats();
    notice(`Transcendent Mote on ${item.name} raises ${raised} and lowers ${formatModPlain(down)} (${tierName(from)} → ${tierName(down.tier)}).`);
    normalizeVitals();
    renderAll()
}

