// ----- Labyrinth Tomes: map currency (like Path of Exile's Scarabs) -----
// Ten categories with three tiers each (Tattered, Prime, Exquisite). Tomes drop from map packs, taking over
// half of the low Motes' share there (MAP_LOW_MOTE_SHARE). player.tomes holds uses left per Tome key
// (TOME_USES per Tome, so a part-used Tome keeps its uses); player.tomeSlots holds the Map Device's
// TOME_SLOTS slots ({ key, uses } or null), one Tome per category. Opening a map (never a Boss Key) spends
// one use of each slotted Tome and copies their keys to run.tomes, read with tomeEffect / tomeTotal.
// player.tomeRefill: per slot, the Tome that ran out there, for Tome Auto-Fill (Auto-Run refills it before each map).
const TOME_USES = 3,
    TOME_SLOTS = 4,
    TOME_DROP_CHANCE = .003, // per map pack slain, × item quantity (about 1 Tome every 2 Rare Tier 10 maps)
    MAP_LOW_MOTE_SHARE = .5, // Sublime, Light, Bound, Havoc and Null Motes drop at this rate inside maps
    TOME_TIERS = ["Tattered", "Prime", "Exquisite"],
    // Cascading tier roll by map tier band: roll Exquisite, failing that roll Prime, else Tattered.
    TOME_TIER_ODDS = { "Entry Maps": { exquisite: .04, prime: .22 }, "Middle Maps": { exquisite: .08, prime: .3 }, "Deep Maps": { exquisite: .12, prime: .36 } },
    LOW_MOTES = ["transmute", "alteration", "binding", "chaos", "scouring"],
    HIGH_MOTES = ["exalted", "twisting", "annulment", "divine", "sacred", "dominance"],
    MOTE_LADDER = [...LOW_MOTES, ...HIGH_MOTES]; // commonest to rarest (Reflected Motes are never made)

const tomeCategories = {
    scryer: { short: "Scryer", name: "Scryer's Tome", tiers: [
        { text: "100% more Maps found", effect: { mapFind: 2 } },
        { text: "150% more Sigils toward Boss Keys, and Boss Keys formed roll 5 to 6 mods", effect: { bossKeyChance: 2.5, bossKeyMinMods: 5 } },
        { text: "Maps found are Twisted Rares with 6 mods", effect: { corruptSixMaps: true } }] },
    reliquary: { short: "Relic", name: "Reliquary Tome", tiers: [3, 2, 1].map(tier => ({ text: `The map's last monster drops a Tier ${tier} Unique`, effect: { lastUniqueTier: tier } })) },
    horde: { short: "Horde", name: "Horde Tome", tiers: [[25, 15], [50, 30], [100, 50]].map(([rare, quantity]) => ({ text: `${rare}% more Rare Monsters, +${quantity}% Item Quantity`, effect: { rareMonsters: 1 + rare / 100, quantity } })) },
    moteweaver: { short: "Motes", name: "Moteweaver's Tome", tiers: [25, 50, 100].map(more => ({ text: `${more}% more Augmentation to Transcendent Motes found`, effect: { highMotes: more / 100 } })) },
    treasurer: { short: "Treasure", name: "Treasurer's Tome", tiers: [50, 100, 200].map(more => ({ text: `${more}% more Treasures found`, effect: { treasureFind: more / 100 } })) },
    armourer: { short: "Armour", name: "Armourer's Tome", tiers: [
        { text: "+100% Item Rarity", effect: { rarity: 100 } },
        { text: "Gear drops only as Rares", effect: { allRareGear: true } },
        { text: "Only rings, amulets and belts drop, all of them Rare", effect: { rareAccessories: true } }] },
    chronicler: { short: "Chronicle", name: "Chronicler's Tome", tiers: [
        { text: "Escalation: each pack slain gives monsters +1% Life and Damage and the map +1% Item Quantity", effect: { escalation: 1 } },
        { text: "Hoarded Spoils: +50% Item Quantity, but gear is held until the map is completed and lost with the map", effect: { quantity: 50, hoardSpoils: true } },
        { text: "Echo: once completed, the map returns as a Twisted copy", effect: { echoMap: true } }] },
    alchemist: { short: "Alchemy", name: "Alchemist's Tome", tiers: [
        { text: "Each Mote found has a 15% chance to drop as the next rarer Mote", effect: { moteUpgrade: .15 } },
        { text: "Rare gear drops already Twisted", effect: { twistRares: true } },
        { text: "No Sublime, Light, Bound, Havoc or Null Motes drop: every 25 of them become one Augmentation-or-rarer Mote", effect: { distilMotes: 25 } }] },
    herald: { short: "Herald", name: "Herald's Tome", tiers: [
        { text: "Every 10th pack is a Herald: a Rare monster with 2 extra mods that always drops a Rare item", effect: { herald: 10 } },
        { text: "Ambush: halfway through, a Rare Treasure Guard appears that always drops a Treasure", effect: { ambush: true } },
        { text: "Legendary Echo: after the last pack, an Echo of a Legendary Figure appears and drops one of their Uniques", effect: { figureEcho: true } }] },
    warden: { short: "Warden", name: "Warden's Tome", tiers: [
        { text: "Completing the map gives 3x Labyrinth Depths Charge", effect: { depthsCharge: 3 } },
        { text: "Packs slain in Ruin maps count double toward your Ruin rank", effect: { infiniteDouble: true } },
        { text: "After the last pack, an Echo of this tier's Labyrinth boss appears and drops a Boss Key of its tier", effect: { bossEcho: true } }] }
};
// Every Tome by key ("scryer2" = Exquisite Scryer's Tome).
const TOME_DEFS = Object.fromEntries(Object.entries(tomeCategories).flatMap(([category, cat]) => cat.tiers.map((def, tier) =>
    [category + tier, { key: category + tier, category, tier, name: `${TOME_TIERS[tier]} ${cat.name}`, ...def }])));

function defaultTomeSlots() { return Array(TOME_SLOTS).fill(null) }

// A Tome key of the given category, or null.
const tomeOfCategory = (key, category) => TOME_DEFS[key] && (!category || TOME_DEFS[key].category === category) ? key : null;

function normalizeTomeState(p, saved) {
    p.tomes = {};
    Object.keys(TOME_DEFS).forEach(key => { const uses = Math.floor(toNumber(saved.tomes?.[key], 0)); if (uses > 0) p.tomes[key] = uses });
    p.tomeSlots = defaultTomeSlots();
    (Array.isArray(saved.tomeSlots) ? saved.tomeSlots : []).slice(0, TOME_SLOTS).forEach((slot, i) => {
        const def = TOME_DEFS[slot?.key], uses = clamp(Math.floor(toNumber(slot?.uses, 0)), 0, TOME_USES);
        if (!def || !uses) return;
        if (p.tomeSlots.some(other => other && TOME_DEFS[other.key].category === def.category)) p.tomes[def.key] = (p.tomes[def.key] || 0) + uses;
        else p.tomeSlots[i] = { key: def.key, uses, ...(tomeOfCategory(slot.refill, def.category) ? { refill: slot.refill } : {}) }
    });
    p.tomeRefill = defaultTomeSlots().map((none, i) => !p.tomeSlots[i] && tomeOfCategory(saved.tomeRefill?.[i]) || null)
}

// A map run's Tome state, from a save.
function normalizeRunTomes(saved) {
    const figure = entry => typeof entry === "string" && (entry === "boss" || CODEX[entry.slice(7)]?.cat === "figures");
    return {
        tomes: (Array.isArray(saved.tomes) ? saved.tomes : []).filter(key => TOME_DEFS[key]).slice(0, TOME_SLOTS),
        finale: (Array.isArray(saved.finale) ? saved.finale : []).filter(figure),
        spoils: Array.isArray(saved.spoils) ? saved.spoils.map(raw => normalizeItem(raw, MAX_LEVEL)).filter(Boolean) : undefined,
        echo: saved.echo ? normalizeMapItem(saved.echo) || undefined : undefined,
        distil: Math.max(0, Math.floor(toNumber(saved.distil, 0)))
    }
}

// One effect of the run's Tomes (undefined if none has it); tomeTotal adds up a number several can give.
function tomeEffect(key, run = player?.mapRun) {
    for (const tome of run?.tomes || []) { const value = TOME_DEFS[tome].effect[key]; if (value !== undefined) return value }
}
const tomeTotal = (key, run = player?.mapRun) => (run?.tomes || []).reduce((sum, tome) => sum + (TOME_DEFS[tome].effect[key] || 0), 0);

// ----- The Map Device's Tome slots -----
function tomeSlotBlockedReason(key) {
    const def = TOME_DEFS[key];
    if (!def || !(player.tomes[key] > 0)) return "You have none of these Tomes.";
    if (player.tomeSlots.some(slot => slot && TOME_DEFS[slot.key].category === def.category)) return `A ${tomeCategories[def.category].name} is already in the device (one per category).`;
    if (!player.tomeSlots.includes(null)) return `All ${TOME_SLOTS} Tome slots are full.`;
    return ""
}

function returnTome(index) {
    const slot = player.tomeSlots[index];
    if (!slot) return;
    player.tomes[slot.key] = (player.tomes[slot.key] || 0) + slot.uses;
    player.tomeSlots[index] = null;
    player.tomeRefill[index] = null
}

// Moves one Tome from storage into slot `index` (a part-used one first); Auto-Fill stops waiting on its category.
// refill: the Tome Auto-Fill stands this one in for, remembered for when it runs out.
function takeTome(key, index, refill = null) {
    const def = TOME_DEFS[key], uses = player.tomes[key] % TOME_USES || TOME_USES;
    player.tomes[key] -= uses;
    if (!player.tomes[key]) delete player.tomes[key];
    player.tomeSlots[index] = { key, uses, ...(refill && refill !== key ? { refill } : {}) };
    player.tomeRefill = player.tomeRefill.map(other => other && TOME_DEFS[other].category === def.category ? null : other)
}

// Puts a Tome in the device (in slot `index` if given, replacing what's there); a part-used one goes in first.
function slotTome(key, index = null) {
    if (player.mapRun) return notice("Finish or abandon your current map first.");
    const swapped = index !== null && player.tomeSlots[index];
    if (swapped) returnTome(index);
    const why = tomeSlotBlockedReason(key);
    if (why) {
        if (swapped) slotTome(swapped.key, index);
        notice(why);
        return renderAll()
    }
    takeTome(key, index !== null && !player.tomeSlots[index] ? index : player.tomeSlots.indexOf(null));
    renderAll()
}

function unslotTome(index) {
    if (player.mapRun) return;
    returnTome(index);
    renderAll()
}

// Opening a map spends one use of every slotted Tome; a Tome with none left is gone (its slot remembers it for Auto-Fill).
function spendTomes() {
    const keys = [];
    player.tomeSlots.forEach((slot, i) => {
        if (!slot) return;
        keys.push(slot.key);
        // Prestige (Plunder): a chance the Tome keeps its use.
        if (Math.random() < prestigeJuice("tomeSave")) return;
        if (--slot.uses > 0) return;
        player.tomeSlots[i] = null;
        player.tomeRefill[i] = slot.refill || slot.key
    });
    return keys
}

// ----- Tome Auto-Fill: Auto-Run refills emptied slots before each map -----
// The same Tome if you have one, else the next lower tier of its category, down to Tattered. A Tome with nothing
// left of its tier or below is listed in a window that stays up (adding each new one) until dismissed, and
// is tried again before every map until then; dismissing stops Auto-Fill waiting on those Tomes.
let tomeRefillMissing = [];

function refillTomes() {
    const missing = [];
    player.tomeRefill.forEach((want, i) => {
        if (!want || player.tomeSlots[i]) return;
        const def = TOME_DEFS[want],
            pick = [2, 1, 0].filter(tier => tier <= def.tier).map(tier => def.category + tier).find(key => !tomeSlotBlockedReason(key));
        if (!pick) return missing.push(want);
        takeTome(pick, i, want);
        tomeRefillMissing = tomeRefillMissing.filter(key => key !== want)
    });
    tomeRefillMissing.push(...missing.filter(key => !tomeRefillMissing.includes(key)));
    renderTomeRefillWindow()
}

function renderTomeRefillWindow() {
    if (!hasRealPage()) return;
    const sorted = [...tomeRefillMissing].sort((a, b) => TOME_DEFS[b].tier - TOME_DEFS[a].tier || a.localeCompare(b));
    setHtml("tomeRefillList", sorted.map(key => `<li class="tier-${TOME_DEFS[key].tier}">${escapeHtml(TOME_DEFS[key].name)}</li>`).join(""));
    if (sorted.length && el("tomeRefillModal").hidden && handsBusy()) return whenHandsFree(renderTomeRefillWindow);
    el("tomeRefillModal").hidden = !sorted.length
}

function dismissTomeRefill() {
    player.tomeRefill = player.tomeRefill.map(key => tomeRefillMissing.includes(key) ? null : key);
    tomeRefillMissing = [];
    renderTomeRefillWindow();
    renderAll()
}

// Sets up a new map run's Tomes: yields, the Echo kills after the last pack, Hoarded Spoils and the map's Echo copy.
function applyRunTomes(run, item) {
    run.tomes = item.bossKey ? [] : spendTomes();
    run.quantity += tomeTotal("quantity", run);
    run.rarity += tomeTotal("rarity", run);
    run.finale = [tomeEffect("bossEcho", run) && "boss", tomeEffect("figureEcho", run) && `figure:${randomFigureKey()}`].filter(Boolean);
    run.killsRequired += run.finale.length;
    if (tomeEffect("hoardSpoils", run)) run.spoils = [];
    if (tomeEffect("echoMap", run)) run.echo = JSON.parse(JSON.stringify(item));
    run.distil = 0
}

// ----- Drops -----
function gainTome(key) {
    const def = TOME_DEFS[key];
    player.tomes[key] = (player.tomes[key] || 0) + TOME_USES;
    showToast(`<span class="toast-label">Labyrinth Tome</span><b>${escapeHtml(def.name)}</b><small>${escapeHtml(def.text)}</small>`, def.tier === 2 ? "treasure" : "map", true)
}

// Cascading: a random category, then Exquisite, failing that Prime, else Tattered (odds by the map's tier band).
function rollTomeDrop(run, quantity) {
    if (Math.random() >= TOME_DROP_CHANCE * quantity) return;
    const categories = Object.keys(tomeCategories),
        odds = TOME_TIER_ODDS[mapBand(run.tier).name],
        tier = Math.random() < odds.exquisite ? 2 : Math.random() < odds.prime ? 1 : 0;
    gainTome(categories[roll(0, categories.length - 1)] + tier)
}

// Exquisite Scryer's Tome: a dropped map becomes a corrupted 6-mod Rare (Unique maps stay as they are).
function tomeMap(item, run = player.mapRun) {
    if (!tomeEffect("corruptSixMaps", run) || item.rarity === "Unique") return item;
    // In an Infinite map it can come out a Mindscape (MINDSCAPE_SCRYER_CHANCE).
    if (!item.mindscape && run?.infinite && Math.random() < MINDSCAPE_SCRYER_CHANCE) item = makeMindscape(item.biome);
    item.rarity = "Rare";
    item.mods.push(...rollMapMods(item, 6 - item.mods.length));
    item.corrupted = true;
    item.name = buildItemName(item);
    return item
}

// Hoarded Spoils keep gear until the map is completed.
function tomeReceive(item) {
    if (player.mapRun?.spoils) player.mapRun.spoils.push(item);
    else receiveItem(item)
}

// Alchemist's Tomes change the Motes a map pack drops.
function dropRunMote(type) {
    const run = player.mapRun, every = tomeEffect("distilMotes");
    if (every && LOW_MOTES.includes(type)) {
        run.distil = (run.distil || 0) + 1;
        if (run.distil < every) return;
        run.distil = 0;
        type = pickWeighted(HIGH_MOTES, key => currencyDropRates[key].maps)
    }
    const rank = MOTE_LADDER.indexOf(type);
    if (rank >= 0 && rank < MOTE_LADDER.length - 1 && Math.random() < (tomeEffect("moteUpgrade") || 0)) type = MOTE_LADDER[rank + 1];
    dropCurrency(type)
}

// ----- Packs and Echoes -----
const randomFigureKey = () => { const keys = Object.keys(CODEX).filter(key => CODEX[key].cat === "figures" && figureUniques(key).length); return keys[roll(0, keys.length - 1)] };
const figureUniques = key => (CODEX[key]?.uniques || []).filter(unique => uniqueDefs[unique] && !uniqueDefs[unique].legendary);

// Monsters grow with Escalation.
const tomeGrowth = run => 1 + (tomeEffect("escalation", run) || 0) * run.kills / 100;

// Heralds (every 10th pack) and the Ambush's Treasure Guard (the middle pack) are Rare.
function markTomePack(run, foe) {
    const pack = run.kills + 1, every = tomeEffect("herald", run);
    if (every && pack % every === 0) Object.assign(foe, { forceRarity: "Rare", herald: true });
    if (tomeEffect("ambush", run) && pack === Math.ceil(mapKillsRequired(run.tier) / 2)) Object.assign(foe, { forceRarity: "Rare", ambush: true });
    return foe
}

// The Echo due as this kill, if any: they come after the map's packs, in run.finale order.
const runFinale = run => !run.isBoss && run.finale?.[run.kills - runPacks(run)];

// An Echo is built like this tier's Labyrinth boss; a Legendary Figure's Echo hits with Chaos.
function echoEnemy(finale, run, stats) {
    const figure = finale.startsWith("figure:") && CODEX[finale.slice(7)],
        boss = labyrinthBosses[run.tier - 1];
    return { ...stats, maxHp: stats.hp, name: `Echo of ${figure ? figure.title : boss.name}`, baseName: figure ? undefined : boss.name, damageType: figure ? "chaos" : boss.type, zoneKey: "wastes", mapEnemy: true, echo: finale }
}

function tomeMonsterSlain(foe, run) {
    const itemLevel = mapItemLevel(run.tier);
    if (foe.herald) tomeReceive(unidentify(makeItem(randomGearSlot(), "Rare", itemLevel, null, 1, unidentifiedTier)));
    if (foe.ambush) dropTreasure(pickWeighted(Object.keys(treasureDefs).filter(key => treasureDefs[key].rate > 0 && !treasureDefs[key].zones), key => treasureDefs[key].rate));
    if (foe.echo === "boss") receiveMap(makeBossKey(run.tier));
    else if (foe.echo) {
        const pool = figureUniques(foe.echo.slice(7));
        receiveItem(pool.length ? buildUnique(pool[roll(0, pool.length - 1)], itemLevel + 2) : makeUnique(itemLevel + 2, true), true)
    }
    if (run.infinite && tomeEffect("infiniteDouble", run)) gainInfiniteKill(run.mindscape ? MINDSCAPE_KILL_WEIGHT : 1)
}

// On completion: Hoarded Spoils are handed over (through the loot filter) and the Echo copy returns.
function tomeMapComplete(run) {
    if (run.spoils?.length) notice(`Hoarded Spoils: ${run.spoils.length} item${run.spoils.length === 1 ? "" : "s"} from ${run.name} are released.`);
    (run.spoils || []).forEach(item => { item.id = itemId++; receiveItem(item) });
    if (run.echo) {
        notice(`${run.name} echoes back as a Twisted copy.`);
        receiveMap({ ...run.echo, id: itemId++, corrupted: true })
    }
}

// ----- Rendering -----
function tomeSlotsHtml(item) {
    const idle = Boolean(item?.bossKey);
    return `<div class="tome-slots ${idle ? "idle" : ""}" ${idle ? `data-tip="Tomes don't work on Boss Keys and aren't spent on them"` : ""}>${player.tomeSlots.map((slot, i) => {
        const def = slot && TOME_DEFS[slot.key];
        return def ? `<button class="tome-slot filled tier-${def.tier}" data-tome-slot="${i}" data-tip="${escapeHtml(`${def.name}\n${def.text}\nClick to take it out (it keeps its uses).`)}"><span class="tome-slot-name">${escapeHtml(tomeCategories[def.category].name.replace(/ Tome$/, ""))}</span><span class="tome-slot-uses">${TOME_TIERS[def.tier]} · ${slot.uses}/${TOME_USES}</span></button>` :
            `<span class="tome-slot" data-tome-slot="${i}">Tome</span>`
    }).join("")}</div>`
}

// The Tome window, left of the Map Device: a category rail (like the map tier rail) and the Tomes held.
// labTomeCat: the category shown (null = all); not saved.
let labTomeCat = null;
const ownedTomes = (category = null) => Object.keys(TOME_DEFS).filter(key => player.tomes[key] > 0 && (!category || TOME_DEFS[key].category === category));
const tomesHeld = keys => keys.reduce((sum, key) => sum + Math.ceil(player.tomes[key] / TOME_USES), 0);

// A Tome matches on its name, kind, tier and effect.
const tomeHay = key => { const def = TOME_DEFS[key]; return [def.name, tomeCategories[def.category].name, TOME_TIERS[def.tier], def.text].join(" | ") };

function renderTomeWindow() {
    const all = ownedTomes(), inCat = ownedTomes(labTomeCat),
        re = labSearchRe(labTomeSearch),
        shown = re ? inCat.filter(key => labSearchHit(re, tomeHay(key))) : inCat;
    setHtml("labTomeHead", `<button class="active" disabled>${labTomeCat ? escapeHtml(tomeCategories[labTomeCat].name.replace(/ Tome$/, "")) + " Tomes" : "Labyrinth Tomes"} <span class="tiny">${labSearchCount(tomesHeld(shown), tomesHeld(inCat), re)}</span></button>`);
    setHtml("labTomeRail", Object.entries(tomeCategories).map(([key, cat]) => {
        const held = tomesHeld(ownedTomes(key));
        return `<button class="${held ? "current" : ""} ${labTomeCat === key ? "active" : ""}" data-tome-cat="${key}" data-tip="${escapeHtml(cat.name)}${held ? ` · ${held} held` : " · none held"}">${cat.short}${held ? `<sup>${held}</sup>` : ""}</button>`
    }).join("") + `<button class="lab-tier-all ${labTomeCat ? "" : "active"}" data-tome-cat="">All</button>`);
    setHtml("tomeMiniList", tomeListHtml(shown, all.length));
    setHtml("labTomeFoot", `<span>${tomesHeld(all)} Tome${tomesHeld(all) === 1 ? "" : "s"} held</span><span>Slots ${player.tomeSlots.filter(Boolean).length} / ${TOME_SLOTS}</span>`)
}

function tomeListHtml(keys, anyHeld) {
    const owned = [...keys].sort((a, b) => TOME_DEFS[b].tier - TOME_DEFS[a].tier || a.localeCompare(b));
    if (!owned.length) return `<p class="tiny lab-list-empty">${anyHeld && labSearchRe(labTomeSearch) ? "No Tomes match your search." : anyHeld ? `No ${escapeHtml(tomeCategories[labTomeCat].name)}s.` : "No Labyrinth Tomes yet. They drop from monsters inside maps."}</p>`;
    return owned.map(key => {
        const def = TOME_DEFS[key], uses = player.tomes[key], part = uses % TOME_USES, why = tomeSlotBlockedReason(key);
        return `<button class="map-chip tome-chip tier-${def.tier} ${why ? "blocked" : ""}" data-tome-drag="${key}" data-tome-pick="${key}" data-tip="${escapeHtml(why || "Click or drag it onto a Tome slot")}"><span class="map-chip-tier">${TOME_TIERS[def.tier]}</span><span class="map-chip-name">${escapeHtml(tomeCategories[def.category].name)}<small>${escapeHtml(def.text)}</small></span><span class="map-chip-yield">×${Math.ceil(uses / TOME_USES)}${part ? `<br>one at ${part}/${TOME_USES}` : ""}</span></button>`
    }).join("")
}
