// ----- Crafting Bench (Town only) -----
// A gold and currency sink for Rare gear. Every action costs a fixed amount of gold plus currency.
// Bench mods (`crafted`) are BENCH_CRAFT_SCALE of a dropped mod's strength. Fractured mods
// (`fractured`) can't be changed or removed by anything, and mirrored copies keep them.
// An enchantment (item.enchant) is a utility stat beside the mods that only another enchantment replaces.
const BENCH_CRAFT_SCALE = .925, // one fixed strength (was a hidden 90-95% roll), so the bench's ranges equal the Alt ranges
    BENCH_GOLD = { craft: { Lesser: 400, Greater: 1000, Exalted: 2500 }, remove: 5000, target: 1000, abyssal: 25000, fractureRandom: 5000, fractureChosen: 20000, enchant: 3000, augment: 10000 },
    // Currency for crafting a mod of each tier: { type: [cost for the cheapest mods, cost for the most sought-after] }.
    BENCH_TIER_CURRENCY = { Lesser: { transmute: [3, 6], alteration: [1, 2] }, Greater: { chaos: [2, 5] }, Exalted: { exalted: [4, 8] } },
    BENCH_COSTS = {
        remove: { annulment: 6 },
        abyssal: { dominance: 8 },
        target: { chaos: 2 },
        fractureRandom: { divine: 1, twisting: 1 },
        fractureChosen: { divine: 3, twisting: 10 },
        enchant: { transmute: 5, exalted: 1 },
        augment: { exalted: 8 }
    };
// How sought-after each mod is, from 0 (resistances, armour, attributes) to 1 (attack speed,
// physical and spell damage); sets where its price falls inside its tier's range.
const benchModDemand = {
    fireRes: 0, coldRes: 0, lightningRes: 0, armour: 0, evasion: 0, str: 0, dex: 0, int: 0, mana: 0, manaRegen: 0, regen: 0,
    life: .2, chaosRes: .2, elementalRes: .4, energyShield: .4, block: .4, localDefencePct: .4,
    fire: .6, cold: .6, lightning: .6, chaos: .6, attackElemental: .6, crit: .6, castSpeed: .7, damage: .7, spellDamage: .7,
    speed: 1, localSpeed: 1, physical: 1, localPhys: 1, localPhysPct: 1, localSpellPct: 1, spell: 1, critMulti: 1,
    physAsChaos: .4, physAsFire: .4, physAsCold: .4, physAsLightning: .4, chaosAsFire: .6, chaosAsCold: .6, chaosAsLightning: .6, chaosAsPhysical: .6
};
// Targeted Reroll: one choice per mod tag (MOD_TAGS); the re-rolled item is guaranteed one affix carrying that tag.
const benchTargets = Object.fromEntries(Object.entries(MOD_TAGS).map(([tag, name]) => [tag, { name, keys: Object.keys(affixDefs).filter(key => affixDefs[key].tags.includes(tag)) }]));
const benchCurrencyLabels = { transmute: "Sublime", alteration: "Light", chaos: "Havoc", exalted: "Augmentation", twisting: "Twisted", annulment: "Void", divine: "Holy", sacred: "Ascendant", dominance: "Transcendent" };
let benchItemId = null, // the item on the bench
    benchTier = "Lesser"; // which tier the Craft a Modifier list shows

// Why an item can't go on the bench ("" = it can).
function benchBlockedReason(item) {
    if (!item || isMapItem(item) || !equipmentBases[item.slot]) return "Only equipment and accessories fit on the bench";
    if (item.slot === "heirloom") return "Heirlooms can only be modified with currency";
    if (!["Magic", "Rare", "Unique"].includes(item.rarity)) return "Only Magic, Rare and Unique items fit on the bench";
    if (!canModify(item)) return item.unidentified ? "Identify it first" : item.mirrored ? "Mirrored items can't be modified" : "Twisted items can't be modified";
    return ""
}

const benchItem = () => { const item = getItem(benchItemId); return item && !benchBlockedReason(item) ? item : null };

function benchCraftCost(key, tier) {
    const demand = benchModDemand[key] ?? .5;
    return { gold: BENCH_GOLD.craft[tier], ...Object.fromEntries(Object.entries(BENCH_TIER_CURRENCY[tier]).map(([type, [low, high]]) => [type, Math.round(low + (high - low) * demand)])) }
}

const benchCost = action => ({ gold: BENCH_GOLD[action], ...BENCH_COSTS[action] });

// What's missing to pay `cost` ("" = affordable).
function benchShortfall(cost) {
    return Object.entries(cost).filter(([type, amount]) => (type === "gold" ? player.gold : player.currencies[type]) < amount)
        .map(([type, amount]) => type === "gold" ? `${(amount - player.gold).toLocaleString()} more gold` : `${amount - player.currencies[type]} more ${benchCurrencyLabels[type]}`).join(", ")
}

function benchCostText(cost) {
    return Object.entries(cost).filter(([type]) => type !== "gold").map(([type, amount]) => `${amount} ${benchCurrencyLabels[type]}`).concat(cost.gold ? [`${cost.gold.toLocaleString()}g`] : []).join(" + ")
}

// Checks the bench can be used on `id` and that `cost` is affordable, then pays it. Returns the item or null.
// also = the one other rarity this action takes: "Magic" (Targeted Augmentation, Interweaver) or "Unique" (Enchant).
// Every other action needs a Rare (or a craftable Unique).
function benchPay(id, cost, also = "") {
    const item = getItem(id);
    if (player.combatActive) { notice("The Crafting Bench can only be used in Town."); renderAll(); return null }
    const blocked = benchBlockedReason(item) || (!craftsAsRare(item) && item.rarity !== also ? (item.rarity === "Unique" ? "Uniques only take Enchant and Unique Infusion at the bench" : "Only Rare items can be crafted at the bench") : "");
    if (blocked) { notice(`${blocked}.`); renderAll(); return null }
    const missing = benchShortfall(cost);
    if (missing) { notice(`The Crafting Bench needs ${missing}.`); renderAll(); return null }
    Object.entries(cost).forEach(([type, amount]) => type === "gold" ? spendGold(amount) : spendCurrency(type, amount));
    return item
}

function finishBenchCraft(text) {
    invalidateStats();
    normalizeVitals();
    notice(text);
    renderAll()
}

// Bench crafts roll at the item's own level, as every other roll on an item does (values stop growing at VALUE_LEVEL_CAP).
const benchModLevel = item => itemModLevel(item);

// Mods the bench can add to `item`: anything that could roll on it that it doesn't already have
// (a crafted mod's key is allowed, since crafting replaces it), on a side with room once the
// crafted mod it replaces is gone.
const benchCraftableKeys = item => {
    const replaced = benchReplacedMod(item);
    return Object.keys(affixDefs).filter(key => canRollAffix(key, item) && !item.mods.some(mod => mod.key === key && mod !== replaced) && sideHasRoom(item, affixDefs[key].side, replaced))
};

// An item holds one crafted mod, and crafting another replaces it. The "extra crafted modifier" Special Craft
// doesn't count itself and raises the limit to two; at two, one has to be removed before crafting again.
// Items crafted before this rule keep their extra crafted mods, but can't be crafted on again until they fit.
const craftedMods = item => item.mods.filter(mod => mod.crafted && mod.key !== "extraCraft"),
    craftedModLimit = item => item.mods.some(mod => mod.special && mod.key === "extraCraft") ? 2 : 1,
    // The crafted mod a new craft replaces in place (only while the item holds one crafted mod and allows one).
    benchReplacedMod = item => craftedModLimit(item) === 1 && craftedMods(item).length === 1 ? craftedMods(item)[0] : null,
    benchCraftFull = item => craftedMods(item).length >= craftedModLimit(item) && !benchReplacedMod(item);

function makeCraftedMod(key, tier, level) {
    const craftScale = BENCH_CRAFT_SCALE,
        quality = Math.random();
    return { key, value: affixValue(key, quality, level, tier, craftScale), tier, quality, level, craftScale, crafted: true }
}

// "+8–12 Life": the range a bench mod of this tier can land in.
function benchModRange(key, tier, item) {
    const level = benchModLevel(item),
        defence = localDefenceName(item),
        low = formatModPlain({ key, value: affixValue(key, 0, level, tier, BENCH_CRAFT_SCALE), tier, defence }),
        high = formatModPlain({ key, value: affixValue(key, 1, level, tier, BENCH_CRAFT_SCALE), tier, defence }),
        lowNumber = low.match(/\d+(\.\d+)?/)?.[0],
        highNumber = high.match(/\d+(\.\d+)?/)?.[0];
    return lowNumber && highNumber && lowNumber !== highNumber ? high.replace(highNumber, `${lowNumber}–${highNumber}`) : high
}

function benchCraftMod(id, key, tier) {
    const target = getItem(id);
    if (!target || !affixDefs[key] || !BENCH_TIER_CURRENCY[tier] || !benchCraftableKeys(target).includes(key)) return;
    if (benchCraftFull(target)) { notice(`${target.name} already has ${craftedMods(target).length} crafted mods. Remove one to craft again.`); return renderAll() }
    const item = benchPay(id, benchCraftCost(key, tier));
    if (!item) return;
    const [mod] = nameLocalDefence([makeCraftedMod(key, tier, benchModLevel(item))], item),
        index = item.mods.indexOf(benchReplacedMod(item));
    if (index < 0) {
        item.mods.push(mod);
        return finishBenchCraft(`Crafting Bench adds ${formatModPlain(mod)} (${tierName(tier)}) to ${item.name}.`)
    }
    const old = item.mods[index];
    item.mods[index] = mod;
    finishBenchCraft(`Crafting Bench replaces ${formatModPlain(old)} with ${formatModPlain(mod)} (${tierName(tier)}) on ${item.name}.`)
}

// ----- Atan's Slot at the bench (2026-11-23; see modsWithAtan in items.js) -----
// Every action here touches only item.atan, and pays like the bench's other crafts (benchPay, any bench rarity).
const ATAN_ROLL_COST = { gold: 0, chaos: 1 },
    ATAN_UNIQUE_CHASE = .1; // chase mods roll a tenth as often in a Unique's slot
const atanBase = item => ({ ...item, atan: null }); // the item as if its slot were empty, for the duplicate rules
// The exact mods the slot can be crafted into: its side, fits the item, never a stat (or group) the item already has.
const atanCraftKeys = item => item?.atan ? Object.keys(affixDefs).filter(key => affixDefs[key].side === item.atan.side && canRollAffix(key, atanBase(item)) && !item.mods.some(mod => mod.key === key)) : [];
// What Havoc (tag "") or a Targeted Reroll on the slot can roll: [{ key, weight, chase }].
function atanRollPool(item, tag = "") {
    if (!item?.atan) return [];
    const level = itemModLevel(item);
    // Atan's Slot never rolls Abyssal (a 1-Mote reroll of one mod would make it a cheap Abyssal Raise).
    return modRollEntries(atanBase(item), level, { profile: { ...tierForLevel.profile(level), abyssal: null }, chase: true, chaseWeight: item.rarity === "Unique" ? ATAN_UNIQUE_CHASE : 1, bannedTags: [], tag }).filter(entry => entry.side === item.atan.side)
}

function atanPay(id, cost) {
    const item = getItem(id);
    return item?.atan ? benchPay(id, cost, item.rarity) : null
}

function setAtanSide(id, side) {
    const item = getItem(id);
    if (!item?.atan || item.atan.mod || !["prefix", "suffix"].includes(side) || benchBlockedReason(item)) return;
    item.atan.side = side;
    renderBench()
}

function atanCraft(id, key, tier) {
    const target = getItem(id);
    if (!target?.atan || target.atan.origin === "rolled" || !BENCH_TIER_CURRENCY[tier] || !atanCraftKeys(target).includes(key)) return;
    const item = atanPay(id, benchCraftCost(key, tier));
    if (!item) return;
    const [mod] = nameLocalDefence([makeCraftedMod(key, tier, benchModLevel(item))], item);
    item.atan.mod = mod;
    item.atan.origin = "crafted";
    finishBenchCraft(`Atan's Slot on ${item.name} now holds ${formatModPlain(mod)} (${tierName(tier)}).`)
}

function atanRoll(id, tag = "") {
    const target = getItem(id);
    if (!target?.atan || (tag && !MOD_TAGS[tag]) || !atanRollPool(target, tag).length) return;
    const item = atanPay(id, tag ? benchCost("target") : ATAN_ROLL_COST);
    if (!item) return;
    const [pick] = weightedPicks(atanRollPool(item, tag), 1),
        mod = pick.chase ? makeChaseMod(pick.key) : nameLocalDefence([affixAt(pick.key, itemModLevel(item), pickTier(pick.odds))], item)[0];
    item.atan.mod = mod;
    item.atan.origin = "rolled";
    finishBenchCraft(`Atan's Slot on ${item.name} rolls ${isChaseMod(mod) ? `${chaseModDefs[mod.key].name} ` : ""}${formatModPlain(mod)} (${tierName(mod.tier)}).`)
}

// Ascendant (up to Augmented), Transcendent (up to Holy) and Holy work on a Crafted slot only. "" = it can.
function atanMoteReason(item, type) {
    const mod = item?.atan?.mod;
    if (!mod || item.atan.origin !== "crafted") return "Only on a Crafted slot";
    if (type === "divine") return "";
    const at = tierOrder.indexOf(mod.tier), next = tierOrder[at + 1];
    if (type === "sacred" && at >= ASCEND_TOP_TIER) return `Already ${tierName("Exalted")} or higher`;
    if (!next || next === "Abyssal") return `Already ${tierName(mod.tier)}`;
    return tierFitsItem(next, item, mod.key) ? "" : `Item level ${item.itemLevel || 1} is too low for ${tierName(next)}`
}

function atanMote(id, type) {
    const target = getItem(id);
    if (!["sacred", "dominance", "divine"].includes(type) || atanMoteReason(target, type)) return;
    const item = atanPay(id, { gold: 0, [type]: 1 });
    if (!item) return;
    const mod = item.atan.mod, before = formatModPlain(mod);
    if (type === "divine") rerollModValue(mod);
    else setModTier(mod, tierOrder[tierOrder.indexOf(mod.tier) + 1]);
    finishBenchCraft(`${currencyNames[type]} on Atan's Slot: ${before} → ${formatModPlain(mod)}${type === "divine" ? "" : ` (${tierName(mod.tier)})`}.`)
}

function atanVoid(id) {
    const target = getItem(id);
    if (!target?.atan?.mod) return;
    const item = atanPay(id, { gold: 0, annulment: 1 });
    if (!item) return;
    const old = item.atan.mod;
    item.atan.mod = null;
    item.atan.origin = null;
    finishBenchCraft(`A Void Mote empties Atan's Slot on ${item.name} (${formatModPlain(old)}).`)
}

function benchRemoveMod(id, index) {
    const before = getItem(id), mod = before?.mods[index];
    if (!mod || isLockedMod(mod, before)) return;
    const item = benchPay(id, benchCost("remove"));
    if (!item) return;
    item.mods.splice(index, 1);
    finishBenchCraft(`Crafting Bench removes ${formatModPlain(mod)} from ${item.name}.`)
}

// Keys a targeted re-roll of `item` can guarantee for the chosen group: ones that fit beside the fractured and
// locked mods it keeps, and that no "Cannot roll" Special Craft bans.
function benchTargetKeys(item, target) {
    const kept = { ...item, mods: lockedMods(item) },
        banned = bannedModTags(item);
    return benchTargets[target].keys.filter(key => affixDefs[key] && canRollAffix(key, kept) && !kept.mods.some(mod => mod.key === key) && sideHasRoom(kept, affixDefs[key].side) && !hasBannedTag(affixDefs[key].tags, banned))
}

// There has to be a slot left once the fractured and locked mods are kept.
const canBenchTargetReroll = item => lockedMods(item).length < maxMods(item);

function benchTargetReroll(id, target) {
    const before = getItem(id);
    if (!before || !benchTargets[target] || !canBenchTargetReroll(before) || !benchTargetKeys(before, target).length) return;
    const item = benchPay(id, benchCost("target"));
    if (!item) return;
    // A re-roll is like a Havoc Mote: it rolls at the item's level (crafted mods use your level).
    const keys = benchTargetKeys(item, target),
        bannedTags = bannedModTags(item),
        level = itemModLevel(item);
    item.mods = lockedMods(item);
    // The guaranteed mod is weighted like any roll (spawn, then its tier at Mote odds and its tier set).
    const [pick] = weightedPicks(modRollEntries(item, level, { profile: tierForLevel.profile(level), keys, bannedTags }), 1);
    item.mods.push(...nameLocalDefence([affixAt(pick.key, level, pickTier(pick.odds))], item));
    item.mods.push(...rollAffixes(item, Math.max(0, rareModCount(item) - item.mods.length), level, { chase: false, bannedTags }));
    item.name = buildItemName(item);
    finishBenchCraft(`Crafting Bench re-rolls the item around a ${benchTargets[target].name} mod: ${item.name}.`)
}

// An item can have only one fractured mod.
const hasFracturedMod = item => item.mods.some(mod => mod.fractured);

// index = null fractures a random mod; a number fractures that mod (more expensive).
function benchFracture(id, index = null) {
    const before = getItem(id),
        candidates = before ? unfracturedMods(before).filter(mod => !mod.special) : [];
    if (!candidates.length || hasFracturedMod(before) || (index !== null && !candidates.includes(before.mods[index]))) return;
    const item = benchPay(id, benchCost(index === null ? "fractureRandom" : "fractureChosen"));
    if (!item) return;
    const mod = index === null ? candidates[roll(0, candidates.length - 1)] : item.mods[index];
    mod.fractured = true;
    finishBenchCraft(`Crafting Bench fractures ${formatModPlain(mod)} on ${item.name}. It can no longer be changed.`)
}

// ----- Tempering: +1 item level on a Rare for Holy Motes, never past the Ruin item level of your peak rank -----
// Mods already on the item stay as they are; later rolls (Motes, the Bench, Atan's Slot) see the new item level.
const temperShown = () => infiniteUnlocked(),
    temperCap = () => ruinItemLevel(getInfiniteRank()),
    temperCost = item => ({ divine: Math.ceil(TEMPER_COST * TEMPER_GROWTH ** (item?.tempered || 0)) });
function temperBlockedReason(item) {
    if (item?.rarity !== "Rare") return "Only Rare items can be tempered";
    const cap = temperCap();
    return (item.itemLevel || 1) >= cap ? `Item level ${item.itemLevel || 1} is the most Ruin ${getInfiniteRank()} allows (Ruin raises it)` : ""
}
const temperTip = item => `Item level ${item.itemLevel || 1} → ${(item.itemLevel || 1) + 1}. Mods already on it are unchanged.\nRuin ${getInfiniteRank()} allows up to item level ${temperCap()}.`;
function benchTemper(id) {
    const before = getItem(id);
    if (!temperShown() || temperBlockedReason(before)) return;
    const item = benchPay(id, temperCost(before));
    if (!item) return;
    item.itemLevel = (item.itemLevel || 1) + 1;
    item.tempered = (item.tempered || 0) + 1;
    finishBenchCraft(`Tempering raises ${item.name} to item level ${item.itemLevel}.`)
}

// ----- Abyssal Raise: a random Holy mod whose Abyssal tier the item level allows becomes Abyssal, once per item -----
const abyssalRaisable = item => unfracturedMods(item).filter(mod => mod.tier === "Divine" && !mod.crafted && !isChaseMod(mod) && affixDefs[mod.key] && tierFitsItem("Abyssal", item, mod.key));
function abyssalBlockedReason(item) {
    if (item?.rarity !== "Rare") return "Only Rare items can take this craft";
    if (item.abyssalRaised) return "This item has already taken an Abyssal Raise";
    return abyssalRaisable(item).length ? "" : "No Holy mod here can reach Abyssal at this item level";
}
function benchAbyssal(id) {
    const before = getItem(id);
    if (!temperShown() || abyssalBlockedReason(before)) return;
    const item = benchPay(id, benchCost("abyssal"));
    if (!item) return;
    const mods = abyssalRaisable(item), mod = mods[roll(0, mods.length - 1)];
    setModTier(mod, "Abyssal");
    item.abyssalRaised = true;
    finishBenchCraft(`Abyssal Raise on ${item.name}: ${formatModPlain(mod)} (${tierName("Divine")} → ${tierName("Abyssal")}).`)
}

// ----- Special Crafts (SPECIAL_CRAFTS in items.js) -----
const specialCraftsOpen = () => player.labyrinth.bossesDefeated.includes(1),
    specialCraftUnlocked = key => specialCraftsOpen() && uniqueMapsCompleted().includes(SPECIAL_CRAFTS[key].unlock);

// The choices a Special Craft offers on `item`: for a ban, every mod tag; otherwise one plain choice
// (a lock keeps the whole side).
function specialCraftChoices(item, key) {
    if (key === "banTag") return Object.keys(MOD_TAGS);
    return [""]
}

// Why `key` can't be crafted on `item` right now ("" = it can).
function specialCraftBlocked(item, key) {
    const def = SPECIAL_CRAFTS[key],
        counts = key !== "extraCraft",
        replaced = counts ? benchReplacedMod(item) : null;
    if (!specialCraftUnlocked(key)) return "Not unlocked yet";
    if (item.mods.some(mod => mod.key === key && mod.special && mod !== replaced)) return "This item already has it";
    if (counts && benchCraftFull(item)) return `This item already has ${craftedMods(item).length} crafted mods. Remove one first`;
    if (!sideHasRoom(item, def.side, replaced)) return `Needs an open ${def.side} slot`;
    return ""
}

function benchCraftSpecial(id, key, choice = "") {
    const before = getItem(id), def = SPECIAL_CRAFTS[key];
    if (!before || !def || specialCraftBlocked(before, key) || !specialCraftChoices(before, key).includes(choice)) return;
    const item = benchPay(id, def.cost);
    if (!item) return;
    const mod = { key, value: 0, tier: "Special", crafted: true, special: true, ...(key === "banTag" ? { tag: choice } : {}) },
        replaced = key === "extraCraft" ? null : benchReplacedMod(item),
        index = item.mods.indexOf(replaced);
    if (index < 0) item.mods.push(mod);
    else item.mods[index] = mod;
    finishBenchCraft(`Crafting Bench ${replaced ? `replaces ${formatModPlain(replaced)} with` : "adds"} ${formatModPlain(mod)} on ${item.name}.`)
}

function benchEnchant(id) {
    const item = benchPay(id, benchCost("enchant"), "Unique");
    if (!item) return;
    const previous = item.enchant;
    item.enchant = rollEnchant();
    finishBenchCraft(`Crafting Bench enchants ${item.name}: ${formatModPlain(item.enchant)}${previous ? ` (replaces ${formatModPlain(previous)})` : ""}.`)
}

// ----- Unique Infusion -----
// The bench's crafts for a Unique (besides Enchant; craftable Depths Uniques craft like Rares instead).
// Each keeps the item's enchantment and where it's kept.
//   Borrowed: consumes an identified duplicate from your Inventory (not worn) to re-roll the Unique's
//     ranged effects, biased to the top of their ranges. Free.
//   Unpredictable: re-rolls its random mods into Holy mods from its pool, and corrupts it.
//   Predictable: re-rolls its random mods from its pool, drawn first from the chosen tag (like Targeted Reroll).
//   Destructive Refusion: turns it into a random different Unique of the same slot (and hands, for weapons)
//     its item level allows (any class, any tier, all equally likely), and corrupts it. Each Legendary
//     Unique of that slot is instead REFUSION_LEGENDARY_CHANCE per Refusion (map drops: 1 in 3,636 uniques).
const INFUSION_COSTS = {
    borrowed: { gold: 0 },
    unpredictable: { gold: 50000, exalted: 50, twisting: 50 },
    predictable: { gold: 25000, chaos: 50, exalted: 25 },
    refusion: { gold: 50000, twisting: 50 }
};
const REFUSION_LEGENDARY_CHANCE = 1 / 2000;
const infusable = item => item?.rarity === "Unique" && !craftsAsRare(item),
    infusionModCount = item => uniqueDefs[item.uniqueKey].mods ?? 2,
    infusionDuplicates = item => player.inventory.filter(other => other !== item && other.rarity === "Unique" && other.uniqueKey === item.uniqueKey && !other.unidentified && !equippedSlotForItem(other)),
    infusionTagKeys = (item, tag) => uniqueModPool(uniqueDefs[item.uniqueKey]).filter(key => affixDefs[key]?.tags.includes(tag)),
    refusionKeys = (item, legendary = false) => Object.keys(uniqueDefs).filter(key => { const def = uniqueDefs[key]; return key !== item.uniqueKey && def.slot === item.slot && (def.hands || 1) === (item.hands || 1) && !def.depths && Boolean(def.legendary) === legendary && !def.chase && (def.level ?? 1) <= item.itemLevel });

// Why an Infusion can't be used on `item` ("" = it can).
function infusionBlocked(item, kind) {
    const def = uniqueDefs[item.uniqueKey];
    if (kind === "borrowed") return !rangedUniqueEffects(def).length ? "This Unique's effects have no ranges to re-roll" : infusionDuplicates(item).length ? "" : "Needs an identified duplicate of this Unique in your Inventory (not worn)";
    if (kind === "refusion") return refusionKeys(item).length ? "" : "No other Unique of this slot fits its item level";
    return uniqueModPool(def).length ? "" : "This Unique has no random mods";
}

function benchInfuse(id, kind, choice = "") {
    const before = getItem(id);
    if (!infusable(before) || !INFUSION_COSTS[kind] || infusionBlocked(before, kind)) return;
    const partner = kind === "borrowed" && infusionDuplicates(before).find(other => other.id === Number(choice));
    if (kind === "borrowed" && !partner) return;
    if (kind === "predictable" && !infusionTagKeys(before, choice).length) return;
    const item = benchPay(id, INFUSION_COSTS[kind], "Unique");
    if (!item) return;
    const def = uniqueDefs[item.uniqueKey],
        level = item.itemLevel || 1,
        pool = uniqueModPool(def);
    if (kind === "borrowed") {
        player.inventory = player.inventory.filter(entry => entry !== partner);
        item.uniqueRolls = Object.fromEntries(rangedUniqueEffects(def).map(key => [key, rollUniqueValue(def.effect[key], true)]));
        return finishBenchCraft(`Borrowed Infusion consumes a duplicate ${item.name} and re-rolls its unique effects.`)
    }
    if (kind === "unpredictable") {
        item.mods = uniqueModPicks(item, pool, infusionModCount(item), level, forcedTier("Divine"));
        item.corrupted = true;
        return finishBenchCraft(`Unpredictable Infusion floods ${item.name} with Holy mods and twists it.`)
    }
    if (kind === "predictable") {
        // Tagged mods first (weighted among themselves), then the rest of the pool fills any room left.
        const tagged = infusionTagKeys(item, choice),
            first = uniqueModPicks(item, tagged, infusionModCount(item), level);
        item.mods = [...first, ...uniqueModPicks(item, pool.filter(key => !tagged.includes(key)), infusionModCount(item) - first.length, level)];
        return finishBenchCraft(`Predictable Infusion re-rolls ${item.name} around ${MOD_TAGS[choice]} mods.`)
    }
    const legendaries = refusionKeys(item, true),
        keys = legendaries.length && Math.random() < REFUSION_LEGENDARY_CHANCE * legendaries.length ? legendaries : refusionKeys(item),
        old = item.name,
        fresh = buildUnique(keys[roll(0, keys.length - 1)], level),
        { id: keep, enchant, atan } = item;
    Object.keys(item).forEach(key => delete item[key]);
    Object.assign(item, fresh, { id: keep, corrupted: true }, enchant ? { enchant } : {}, atan ? { atan } : {});
    noteUniqueSeen(item.uniqueKey);
    finishBenchCraft(`Destructive Refusion turns ${old} into ${item.name}, and twists it.`)
}

// Targeted Augmentation: adds one random mod from a chosen tag pool to a Magic item (which becomes Rare, like an
// Augmentation Mote) or to a Rare with an open slot. The mod rolls at Mote odds for the item's level, capped at
// Exalted, and isn't crafted, so it can sit beside a crafted mod. An item holds one at a time.

// An item holds one Targeted Augmentation mod (`augmented`); re-rolling or removing it frees the slot again.
const hasAugmentedMod = item => item.mods.some(mod => mod.augmented);
const canAugment = item => !hasAugmentedMod(item) && (item.rarity === "Magic" ? item.mods.length === 1 : openSides(item).length > 0);
const augmentKeys = item => Object.keys(affixDefs).filter(key => canRollAffix(key, item) && !item.mods.some(mod => mod.key === key || sameAffixGroup(mod.key, key)) && sideHasRoom(item, affixDefs[key].side) && !hasBannedTag(affixDefs[key].tags, bannedModTags(item)));
// The mods a tag pool can add to `item` (MOD_TAGS, as Targeted Reroll). A pool needs AUGMENT_MIN_POOL mods (1 = any tag with a fitting mod works, his call 2026-11-25).
const AUGMENT_MIN_POOL = 1;
const augmentPool = (item, tag) => { const keys = augmentKeys(item).filter(key => affixDefs[key].tags.includes(tag)); return keys.length >= AUGMENT_MIN_POOL ? keys : [] };


function benchAugment(id, tag) {
    const before = getItem(id);
    if (!before || !canAugment(before) || !augmentPool(before, tag).length) return;
    const item = benchPay(id, benchCost("augment"), "Magic");
    if (!item) return;
    // Mote odds for the item's level, capped at Augmented (the Holy weight folds into Augmented).
    const level = item.itemLevel || 1,
        [picked] = weightedPicks(modRollEntries(item, level, { profile: { ...tierForLevel.profile(level), cap: "Exalted" }, keys: augmentPool(item, tag) }), 1),
        [mod] = nameLocalDefence([{ ...affixAt(picked.key, level, pickTier(picked.odds)), augmented: true }], item);
    item.mods.push(mod);
    if (item.rarity === "Magic") { item.rarity = "Rare"; item.name = buildItemName(item) }
    finishBenchCraft(`Targeted Augmentation adds ${formatModPlain(mod)} (${tierName(mod.tier)}) to ${item.name}.`)
}

// ----- The Interweaver -----
// Merges two Magic or Rare items of the same class (PoE 1's Recombinator). One of the two is picked at
// random as the base: the result keeps everything about it (base stats, enchantment, where it's kept)
// except its mods, rarity and item level. Prefixes and suffixes are drawn separately from the two items'
// combined pools, keeping only mods that can exist on the base. INTERWEAVE_COUNT_ODDS[pool size] is the
// chance of each final count (0, 1, 2, 3...), then capped at the gear limit of 2 per side. Fractured
// mods always carry over (only one of the two items may have one); crafted mods never do.
// Item level is (ilvl1 + ilvl2) / 2 + 2, never above the higher of the two. Costs gold only.
// Hidden until the Tier INTERWEAVE_UNLOCK_TIER Labyrinth boss is defeated.
const INTERWEAVE_UNLOCK_TIER = 7;
const interweaveUnlocked = () => player.labyrinth.bossesDefeated.some(tier => tier >= INTERWEAVE_UNLOCK_TIER);
const INTERWEAVE_COUNT_ODDS = { 1: [.41, .59], 2: [0, .67, .33], 3: [0, .39, .52, .09], 4: [0, .11, .58, .31], 5: [0, 0, .43, .57], 6: [0, 0, .28, .72] },
    // Gold per mod in the pools by tier (chase mods are flat), x rare for a Rare's mods, x fractured if
    // either item has a fractured mod, plus a flat fee.
    INTERWEAVE_GOLD = { fee: 1000000, tier: { Lesser: 100000, Greater: 400000, Exalted: 1500000, Divine: 7500000, Abyssal: 30000000 }, chase: 50000000, rare: 1.25, fractured: 1.5 },
    INTERWEAVE_FLAVOR = "Recovered ancient technology from the Labyrinth, this allows you to create powerful gear, requiring copious amounts of molten Gold to operate - it has a crucible for this purpose. Use wisely.";

// Weapons and off-hands weave only with their own kind (two-handed Axes with two-handed Axes); other gear by slot.
const interweaveClass = item => ["weapon", "offhand"].includes(item.slot) ? `${item.slot}:${item.type}:${item.hands || 1}` : item.slot;
const interweaveMods = item => item.mods.filter(mod => !mod.crafted && modSide(mod));

// Items the Interweaver takes: bench items, but never a Unique (craftable Depths Uniques can't be interwoven).
// An item whose Atan's Slot holds a mod never goes in (an empty slot carries over to the result).
const weaveable = item => !benchBlockedReason(item) && item.rarity !== "Unique" && !item.atan?.mod;

// Other items that could go into the crucible with `item`.
const interweavePartners = item => benchCandidates().filter(other => other.id !== item.id && weaveable(other) && interweaveClass(other) === interweaveClass(item));

function interweaveBlocked(a, b) {
    if (!interweaveMods(a).length && !interweaveMods(b).length) return "Neither item has a modifier to give";
    if (hasFracturedMod(a) && hasFracturedMod(b)) return "Only one of the two items may carry a fractured mod";
    return ""
}

function interweaveCost(a, b) {
    const fractured = hasFracturedMod(a) || hasFracturedMod(b),
        value = [a, b].reduce((sum, item) => sum + interweaveMods(item).reduce((total, mod) => total + (isChaseMod(mod) ? INTERWEAVE_GOLD.chase : INTERWEAVE_GOLD.tier[mod.tier] || 0), 0) * (item.rarity === "Rare" ? INTERWEAVE_GOLD.rare : 1), 0);
    return { gold: Math.round((INTERWEAVE_GOLD.fee + value) * (fractured ? INTERWEAVE_GOLD.fractured : 1) / 10000) * 10000 }
}

function interweaveCount(poolSize) {
    if (!poolSize) return 0;
    const odds = INTERWEAVE_COUNT_ODDS[Math.min(poolSize, 6)];
    let pick = Math.random();
    const count = odds.findIndex(chance => (pick -= chance) < 0);
    return count < 0 ? odds.length - 1 : count
}

// Fractured mods first, then random others from the pool (never two of the same stat) up to the rolled count.
function interweaveSide(pool, room) {
    const picks = pool.filter(mod => mod.fractured),
        count = Math.max(picks.length, Math.min(room, interweaveCount(pool.length)));
    shuffle(pool.filter(mod => !mod.fractured)).forEach(mod => { if (picks.length < count && !picks.some(pick => sameAffixGroup(pick.key, mod.key))) picks.push(mod) });
    return picks
}

// The mods of both items that could carry over onto `base`.
const interweaveFits = (mod, base) => isChaseMod(mod) ? chaseModDefs[mod.key].slots.includes(base.slot) : canRollAffix(mod.key, base);
const interweavePool = (first, second, base) => [...interweaveMods(first), ...interweaveMods(second)].filter(mod => interweaveFits(mod, base));

// One roll of the crucible, without changing either item: the base it picked and the (original) mods it keeps.
function interweaveRoll(first, second) {
    const [base, other] = Math.random() < .5 ? [first, second] : [second, first],
        pool = interweavePool(first, second, base),
        mods = ["prefix", "suffix"].flatMap(side => interweaveSide(pool.filter(mod => modSide(mod) === side), maxSideMods(base)));
    // The crucible never comes back empty while something could carry over.
    if (!mods.length && pool.length) mods.push(pool[roll(0, pool.length - 1)]);
    return { base, other, mods }
}

const permutations = list => list.length < 2 ? [list] : list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]));

// Every way interweaveSide can come out: [{ mods, chance }].
function interweaveSideOutcomes(pool, room) {
    if (!pool.length) return [{ mods: [], chance: 1 }];
    const fractured = pool.filter(mod => mod.fractured),
        orders = permutations(pool.filter(mod => !mod.fractured)),
        outcomes = [];
    INTERWEAVE_COUNT_ODDS[Math.min(pool.length, 6)].forEach((odds, rolled) => {
        if (!odds) return;
        const count = Math.max(fractured.length, Math.min(room, rolled));
        orders.forEach(order => {
            const picks = [...fractured];
            order.forEach(mod => { if (picks.length < count && !picks.some(pick => sameAffixGroup(pick.key, mod.key))) picks.push(mod) });
            outcomes.push({ mods: picks, chance: odds / orders.length })
        })
    });
    return outcomes
}

// Exact odds of an interweave keeping every mod in `wanted` (mods of the two items): overall, and for each
// item winning the base, plus how likely each prefix and suffix count is. Mirrors interweaveRoll.
function interweaveOdds(first, second, wanted) {
    const odds = { chance: 0, byBase: [], counts: { prefix: [], suffix: [] } };
    [first, second].forEach(base => {
        const pool = interweavePool(first, second, base),
            [prefixes, suffixes] = ["prefix", "suffix"].map(side => interweaveSideOutcomes(pool.filter(mod => modSide(mod) === side), maxSideMods(base)));
        let hit = 0;
        prefixes.forEach(pre => suffixes.forEach(suf => {
            const chance = pre.chance * suf.chance,
                mods = [...pre.mods, ...suf.mods],
                results = !mods.length && pool.length ? pool.map(mod => [[mod], chance / pool.length]) : [[mods, chance]];
            results.forEach(([result, p]) => {
                if (wanted.every(mod => result.includes(mod))) hit += p;
                ["prefix", "suffix"].forEach(side => {
                    const n = result.filter(mod => modSide(mod) === side).length;
                    odds.counts[side][n] = (odds.counts[side][n] || 0) + p / 2
                })
            })
        }));
        odds.byBase.push(hit);
        odds.chance += hit / 2
    });
    return odds
}

function benchInterweave(id, partnerId) {
    const first = getItem(id),
        second = getItem(partnerId);
    if (!interweaveUnlocked() || !first || !second || !weaveable(first) || !interweavePartners(first).includes(second) || interweaveBlocked(first, second)) return;
    if (!benchPay(id, interweaveCost(first, second), "Magic")) return;
    const { base, other, mods } = interweaveRoll(first, second),
        consumed = [first.name, second.name];
    if (!base.atan && (first.atan || second.atan)) base.atan = { side: (first.atan || second.atan).side, mod: null, origin: null };
    base.mods = nameLocalDefence(mods.map(({ augmented, ...mod }) => mod), base);
    base.itemLevel = Math.min(Math.floor(((first.itemLevel || 1) + (second.itemLevel || 1)) / 2) + 2, Math.max(first.itemLevel || 1, second.itemLevel || 1));
    base.mods.forEach(mod => { if (mod.tier === "Abyssal" && !tierFitsItem("Abyssal", base, mod.key)) setModTier(mod, "Divine") });
    // Abyssal Raise and Tempering follow both items, so weaving can't reset either.
    base.abyssalRaised = Boolean(first.abyssalRaised || second.abyssalRaised) || undefined;
    base.tempered = Math.max(first.tempered || 0, second.tempered || 0) || undefined;
    base.rarity = base.mods.length > 1 ? "Rare" : "Magic";
    base.name = buildItemName(base);
    Object.keys(player.equipped).forEach(slot => { if (player.equipped[slot] === other.id) player.equipped[slot] = null });
    player.inventory = player.inventory.filter(entry => entry !== other);
    benchItemId = base.id;
    finishBenchCraft(`The Interweaver melts ${consumed.join(" and ")} together. ${base.name} (iLvl ${base.itemLevel}) rises from the crucible.`)
}

function sellValue(item) { const base = { Normal: 6, Magic: 18, Rare: 48, Unique: 130 } [item.rarity]; const tierValue = { Lesser: 2, Greater: 5, Exalted: 10, Divine: 18, Abyssal: 30, Base: 0 }; const affixValue = item.mods.reduce((sum, mod) => sum + (tierValue[mod.tier] || 0) + (isChaseMod(mod) ? 250 : 0), 0); return Math.floor((base + affixValue) * (item.rarity === "Unique" ? 2.5 : 1) * ({ 5: 2, 6: 4 }[item.modCap] || 1) * GOLD_GAIN_RATE) }

// Returns the gold it sold for (0 if it wasn't sold). render: false for bulk sells, which render once.
function sellItem(id, render = true, equippedOk = false) {
    const item = getItem(id);
    if (!item) return 0;
    if (item.locked) {
        notice(`${item.name} is locked. Unlock it to sell it.`);
        if (render) renderAll();
        return 0
    }
    if (equippedSlotForItem(item) && !equippedOk) {
        confirmPopup({ title: `Sell ${item.name}?`, text: "It is equipped.", ok: "Sell", danger: true }).then(yes => { if (yes && getItem(id)) sellItem(id, render, true) });
        return 0
    }
    const value = sellValue(item);
    Object.keys(player.equipped).forEach(slot => { if (player.equipped[slot] === id) player.equipped[slot] = null });
    player.inventory = player.inventory.filter(entry => entry.id !== id);
    player.maps = player.maps.filter(entry => entry.id !== id);
    if (player.deviceMapId === id) player.deviceMapId = null;
    invalidateStats();
    player.gold += value;
    track("goldEarned", value);
    track("itemsSold");
    normalizeVitals();
    if (render) renderAll();
    return value
}

// ----- Break Down (Rajan's second tab) -----
// Rajan breaks carried gear down into Motes. Each mod is worth points by tier: rarer mods (spawn weight
// under 1) up to 50% more, fractured mods 50% more, crafted mods a fifth, chase mods a fixed amount.
// Item rarity adds base points, Magic items count half, and item level scales it all (ilvl 50 = x1).
// The points buy as many of the best Mote they reach as they can (values follow the Mote Mutation
// ladder, in Sublime Motes), then the best Mote the rest reaches; anything left is Rajan's cut.
// Corrupted items add a Twisted Mote. Uniques give only a Relic Shard (see RELIC_SHARDS_PER_CASE).
// Unidentified items count as if they had no mods, like selling.
const BREAKDOWN_MOTE_VALUE = { exalted: 150, chaos: 30, binding: 6, alteration: 2, transmute: 1 },
    BREAKDOWN_TIER_POINTS = { Lesser: 9, Greater: 41, Exalted: 115, Divine: 400, Abyssal: 400 }, // Abyssal breaks down as Holy, so it's never a Mote faucet
    BREAKDOWN_CHASE_POINTS = { Lesser: 150, Greater: 300, Exalted: 600, Divine: 1200 },
    BREAKDOWN_BASE_POINTS = { Normal: 2, Magic: 2, Rare: 6 },
    BREAKDOWN_RARITY_SCALE = { Normal: 1, Magic: .5, Rare: 1 },
    BREAKDOWN_CRAFTED = .2,
    BREAKDOWN_FRACTURED = 1.5;
// Display order of a breakdown's results, best first.
const BREAKDOWN_ORDER = ["relicShard", "twisting", "exalted", "chaos", "binding", "alteration", "transmute"];

// A mod's Break Down points (Rajan also prices his Rares by them, see vendorRarePrice).
const breakdownModPoints = (mod, item) => isChaseMod(mod) ? BREAKDOWN_CHASE_POINTS[mod.tier] || 0 :
    (BREAKDOWN_TIER_POINTS[mod.tier] || 0) * (1.5 - Math.min(1, affixSpawnWeight(mod.key, item)) / 2) * (mod.crafted ? BREAKDOWN_CRAFTED : 1) * (mod.fractured ? BREAKDOWN_FRACTURED : 1);

// What breaking `item` down gives: { moteKey: count, relicShard: count }.
function breakdownYield(item) {
    if (item.rarity === "Unique") return { relicShard: 1 };
    let points = Math.max(1, item.mods.reduce((sum, mod) => sum + breakdownModPoints(mod, item), BREAKDOWN_BASE_POINTS[item.rarity] || 0) * BREAKDOWN_RARITY_SCALE[item.rarity] * (.5 + Math.min(item.itemLevel || 1, VALUE_LEVEL_CAP) / 100));
    const result = {};
    for (let step = 0; step < 2; step++) {
        const type = Object.keys(BREAKDOWN_MOTE_VALUE).find(key => BREAKDOWN_MOTE_VALUE[key] <= points);
        if (!type) break;
        result[type] = Math.floor(points / BREAKDOWN_MOTE_VALUE[type]);
        points -= result[type] * BREAKDOWN_MOTE_VALUE[type]
    }
    if (item.corrupted) result.twisting = 1;
    return result
}

// "2 Augmentation Motes, 1 Relic Shard" (html: coloured chips instead).
function breakdownText(result, html = false) {
    return BREAKDOWN_ORDER.filter(key => result[key]).map(key => {
        const name = key === "relicShard" ? "Relic Shard" : currencyNames[key];
        if (html) return `<b class="${key === "relicShard" ? "relic-chip" : `cur-${key}`}" data-tip="${result[key]} ${name}${result[key] === 1 ? "" : "s"}">${result[key]} ${name.replace(" Mote", "")}</b>`;
        return `${result[key]} ${name}${result[key] === 1 ? "" : "s"}`
    }).join(html ? "" : ", ")
}

// Carried, unlocked, unworn items only. Every RELIC_SHARDS_PER_CASE shards fuse into a Mended Relic Case.
function breakDownItems(items) {
    const targets = items.filter(item => item && !item.locked && !equippedSlotForItem(item) && player.inventory.includes(item));
    if (!targets.length) return;
    const gained = {};
    targets.forEach(item => Object.entries(breakdownYield(item)).forEach(([key, n]) => gained[key] = (gained[key] || 0) + n));
    player.inventory = player.inventory.filter(item => !targets.includes(item));
    Object.keys(gained).forEach(key => { if (key !== "relicShard") player.currencies[key] += gained[key] });
    player.relicShards += gained.relicShard || 0;
    const cases = Math.floor(player.relicShards / RELIC_SHARDS_PER_CASE);
    player.relicShards %= RELIC_SHARDS_PER_CASE;
    notice(`Rajan breaks down ${targets.length === 1 ? targets[0].name : `${targets.length} items`}: ${breakdownText(gained)}.`);
    if (cases) {
        player.treasures.mendedRelicCase = (player.treasures.mendedRelicCase || 0) + cases;
        showToast(`<span class="toast-label">Relic Shards fused</span><b>${cases === 1 ? "Mended Relic Case" : `${cases} Mended Relic Cases`}</b><small>Right-click it in your Inventory to open</small>`, "treasure")
    }
    renderAll()
}

// ----- Rajan's stock -----
// One Unique, VENDOR_RARES identified 4-mod Rares (one always a weapon) and, from VENDOR_CHASE_LEVEL, Magic items
// with a chase mod, each a different one. The stock refreshes every VENDOR_REFRESH_LEVELS levels; at level 50, each time a map
// tier's boss falls for the first time. Once every tier is cleared it only refreshes for VENDOR_GOLD_REFRESH gold.
const VENDOR_REFRESH_LEVELS = 5,
    VENDOR_RARES = 4,
    VENDOR_CHASE_MAGICS = 2,
    VENDOR_CHASE_LEVEL = 41,
    VENDOR_CHASE_PRICE = 1500000,
    VENDOR_GOLD_REFRESH = 2000000,
    // By character level: [below this level, lowest Unique tier, highest Unique tier].
    vendorBands = [[20, 6, 9], [40, 3, 5], [Infinity, 1, 3]],
    // A Unique's tier premium: the rarer the tier, the more it costs (relative to the lowest tier he stocks at your level).
    vendorUniquePrices = { 9: 37500, 8: 56000, 7: 82500, 6: 120000, 5: 225000, 4: 412500, 3: 750000, 2: 2250000, 1: 3750000 },
    // Gold earned per hour of play by item level, [item level, gold] (R4 baseline sim 2026-11-26, rising geometrically
    // between them): Zone 1 15k, Zone 2 36k, Zone 3 117k, Zone 4 370k, Zone 5 1.55m, maps 4.4m (not yet split by tier).
    VENDOR_GOLD_PER_HOUR = [[1, 15000], [5, 15000], [15, 36000], [25, 117000], [35, 370000], [45, 1550000], [52, 4400000], [70, 4400000]],
    // What an offer costs, in minutes of that income, by [item level, minutes] (rising evenly between them):
    // steady through Zone 3, then harsher, harshest at Tier 10. Rares: a typical one for its item level; Uniques: the lowest tier he stocks.
    VENDOR_PRICE_MINUTES = {
        rare: [[1, 3], [30, 3], [50, 6], [52, 6], [70, 20]],
        unique: [[1, 20], [30, 20], [50, 40], [52, 40], [70, 60]]
    },
    // A Rare's price follows its worth (its mods' Break Down points) next to a typical Vendor Rare's, within these bounds,
    // and is never under VENDOR_BREAKDOWN_MARGIN times what its Break Down would cost at the Mote Merchant.
    VENDOR_WORTH_RANGE = [.5, 3],
    VENDOR_BREAKDOWN_MARGIN = 2,
    // The rarity curve: the higher his stock's item level (0 at 1, 1 at Tier 10), the more his mods lean toward
    // higher tiers (each tier up weighs (1 + VENDOR_TIER_LEAN) times more) and lower-weight mods (VENDOR_RARER flattens weights).
    VENDOR_TIER_LEAN = .2,
    VENDOR_RARER = .15,
    // Saved stock older than this is repriced on load (v2 2026-11-08 Rares 10% cheaper; v3 2026-11-11 level-scaled Uniques;
    // v4 2026-11-27 income-tied prices, Rares by worth).
    VENDOR_PRICE_VERSION = 4;

// A value from [x, y] points at x: geometric between points, or linear with `linear`.
function curveAt(points, x, linear = false) {
    const i = points.findIndex(([at]) => at >= x);
    if (i <= 0) return points[i === 0 ? 0 : points.length - 1][1];
    const [[a, low], [b, high]] = [points[i - 1], points[i]], t = (x - a) / (b - a);
    return linear ? low + (high - low) * t : low * (high / low) ** t
}

// Three significant figures, so prices read like a merchant's (1,240 / 58,300 / 1,470,000).
const roundPrice = gold => { const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, gold))) - 2); return Math.round(gold / step) * step };

// Gold for `kind` ("rare", "unique") at an item level, before worth or tier.
const vendorBasePrice = (kind, itemLevel) => curveAt(VENDOR_GOLD_PER_HOUR, itemLevel) * curveAt(VENDOR_PRICE_MINUTES[kind], itemLevel, true) / 60;

// How far along the rarity curve his stock is at this item level (0 at item level 1, 1 at Tier 10).
const vendorLean = itemLevel => clamp((itemLevel - 1) / (mapItemLevel(MAX_MAP_TIER) - 1), 0, 1);

// The drop tier table at this item level, each tier above Lesser weighted (1 + lean x VENDOR_TIER_LEAN) times more than the one below.
function vendorTierProfile(itemLevel) {
    const profile = dropTierProfile(itemLevel), step = 1 + VENDOR_TIER_LEAN * vendorLean(itemLevel),
        leaned = Object.fromEntries(tierOrder.map((tier, rank) => [tier, (profile[tier] || 0) * step ** rank])),
        total = tierOrder.reduce((sum, tier) => sum + leaned[tier], 0);
    tierOrder.forEach(tier => leaned[tier] /= total);
    return leaned
}

// The best tier a Vendor Rare's one guaranteed mod reaches at this item level.
const vendorTopTier = itemLevel => tierOrder.indexOf(itemLevel >= 38 ? "Exalted" : itemLevel >= 16 ? "Greater" : "Lesser");

// A typical Vendor Rare's worth at this item level: three mods off his tier table and one at least his top tier.
function vendorTypicalWorth(itemLevel) {
    const profile = vendorTierProfile(itemLevel), top = vendorTopTier(itemLevel),
        points = rank => BREAKDOWN_TIER_POINTS[tierOrder[rank]];
    return tierOrder.reduce((sum, tier, rank) => sum + profile[tier] * (3 * points(rank) + points(Math.max(top, rank))), BREAKDOWN_BASE_POINTS.Rare)
}

// What the Motes from breaking `item` down would cost at the Mote Merchant.
const breakdownGold = item => Object.entries(breakdownYield(item)).reduce((sum, [key, count]) => sum + (orbShop[key]?.basePrice || 0) * count, 0);

// A Rare: its item level's price times its worth next to a typical Vendor Rare's (rarer, higher-tier mods cost more).
function vendorRarePrice(item) {
    const level = item.itemLevel || 1,
        worth = item.mods.reduce((sum, mod) => sum + breakdownModPoints(mod, item), BREAKDOWN_BASE_POINTS.Rare);
    return roundPrice(Math.max(vendorBasePrice("rare", level) * clamp(worth / vendorTypicalWorth(level), ...VENDOR_WORTH_RANGE), VENDOR_BREAKDOWN_MARGIN * breakdownGold(item)))
}

// A Unique: the lowest tier he stocks at its item level, times its tier premium.
function vendorUniquePrice(tier, itemLevel = vendorItemLevel()) {
    const [, , lowest] = vendorBands.find(([below]) => Math.min(itemLevel, MAX_LEVEL) < below);
    return roundPrice(vendorBasePrice("unique", itemLevel) * vendorUniquePrices[tier] / vendorUniquePrices[lowest])
}

// An old saved offer's price today: Uniques and Rares take the current price; chase Magics keep theirs.
function vendorRepriced(item) {
    return item.rarity === "Unique" ? vendorUniquePrice(uniqueDefs[item.uniqueKey]?.tier ?? 9, item.itemLevel || 1) : item.rarity === "Rare" ? vendorRarePrice(item) : null
}

const vendorStockKey = () => player.level < MAX_LEVEL ? Math.floor(player.level / VENDOR_REFRESH_LEVELS) : MAX_LEVEL / VENDOR_REFRESH_LEVELS + player.labyrinth.bossesDefeated.length;
const vendorRefreshesForGold = () => player.level >= MAX_LEVEL && player.labyrinth.bossesDefeated.length >= MAX_MAP_TIER;
const vendorBand = () => vendorBands.find(([below]) => player.level < below);

// Your level, or at level 50 the item level of the highest map tier you've cleared.
function vendorItemLevel() {
    const cleared = Math.max(0, ...player.labyrinth.bossesDefeated);
    return player.level >= MAX_LEVEL && cleared ? mapItemLevel(cleared) : player.level
}

// Slots whose bases are side-by-side stat families (a Ruby Ring is not an older Opal Ring) rather than one ladder.
const VENDOR_FAMILY_SLOTS = ["ring"];

// A family base is current until a newer base of its type carries every one of its base stats at least as high
// (Opal Ring retires Iron Ring; a Ruby-Sapphire Ring's smaller Fire Resistance does not retire the Ruby Ring).
const baseStatTop = value => Array.isArray(value) ? value[1] : value;
const vendorBaseCurrent = (def, bases) => !bases.some(other => other.type === def.type && (other.level ?? 1) > (def.level ?? 1)
    && baseStatKeys(def).every(key => key in other && baseStatTop(other[key]) >= baseStatTop(def[key])));

// One of your class's newest bases for this slot at this item level (null if your class has none);
// in a family slot, any of its current bases.
function vendorBase(slot, itemLevel) {
    const bases = (equipmentBases[slot] || []).filter(def => (def.level ?? 1) <= itemLevel && def.classes.includes(player.classKey)),
        newest = Math.max(...bases.map(def => def.level ?? 1)),
        best = VENDOR_FAMILY_SLOTS.includes(slot) ? bases.filter(def => vendorBaseCurrent(def, bases)) : bases.filter(def => (def.level ?? 1) === newest);
    return best.length ? best[roll(0, best.length - 1)].name : null
}

// Always four mods, rolled on his rarity curve (vendorTierProfile, VENDOR_RARER). One is very good (at least the best tier
// the item level reaches below Holy, high in its range); the rest are OK (as rolled, mid-range). No chase mods.
function makeVendorRare(slot, itemLevel) {
    const item = makeItem(slot, "Normal", itemLevel, vendorBase(slot, itemLevel)),
        profile = vendorTierProfile(itemLevel),
        tierFor = Object.assign(() => "Lesser", { profile: () => profile }),
        top = vendorTopTier(itemLevel);
    item.rarity = "Rare";
    // A jewel's narrow pool can run a side dry; roll the set again until it holds four (he only sells full Rares).
    for (let tries = 0; tries < 20 && item.mods.length < maxMods(item); tries++)
        item.mods = rollAffixes({ ...item, mods: [] }, maxMods(item), itemLevel, { chase: false, tierFor, rarer: VENDOR_RARER * vendorLean(itemLevel) });
    const good = roll(0, item.mods.length - 1);
    item.mods.forEach((mod, i) => {
        const veryGood = i === good;
        if (veryGood) mod.tier = tierOrder[Math.max(top, tierOrder.indexOf(mod.tier))];
        mod.quality = veryGood ? .75 + .25 * Math.random() : .3 + .4 * Math.random();
        mod.value = affixValue(mod.key, mod.quality, mod.level, mod.tier)
    });
    item.name = buildItemName(item);
    return item
}

// A chase mod already in his stock (taken) is never offered twice.
function makeVendorChaseMagic(itemLevel, taken = new Set()) {
    const entries = Object.entries(chaseModDefs).filter(([key, def]) => !taken.has(key) && def.slots.some(slot => vendorBase(slot, itemLevel))).map(([key, def]) => ({ key, weight: def.weight }));
    if (!entries.length) return null;
    const [{ key }] = weightedPicks(entries, 1),
        slots = chaseModDefs[key].slots.filter(slot => vendorBase(slot, itemLevel)),
        slot = slots[roll(0, slots.length - 1)],
        item = makeItem(slot, "Normal", itemLevel, vendorBase(slot, itemLevel));
    item.rarity = "Magic";
    item.mods = [makeChaseMod(key)];
    item.name = buildItemName(item);
    return item
}

// Higher chase tiers and rarer chase mods cost more.
function vendorChasePrice(mod) { return VENDOR_CHASE_PRICE * ({ Greater: 1.5, Exalted: 2.5, Divine: 4 }[mod.tier] || 1) * clamp(.01 / chaseModDefs[mod.key].weight, 1, 4) }

function restockVendor() {
    const level = vendorItemLevel(),
        [, minTier, maxTier] = vendorBand(),
        stock = [],
        offer = (item, price) => stock.push({ item, price: Math.round(price) });
    if (Object.values(uniqueDefs).some(def => def.classes.includes(player.classKey) && def.tier >= minTier && def.tier <= maxTier)) {
        const unique = makeUnique(level, false, { minTier, maxTier });
        offer(unique, vendorUniquePrice(uniqueDefs[unique.uniqueKey].tier, unique.itemLevel))
    }
    for (let i = 0; i < VENDOR_RARES; i++) {
        const itemLevel = Math.max(1, roll(level - 5, level)),
            slot = i === 0 ? "weapon" : randomGearSlot(GEAR_SLOTS.filter(slot => vendorBase(slot, itemLevel)));
        const rare = makeVendorRare(slot, itemLevel);
        offer(rare, vendorRarePrice(rare))
    }
    if (player.level >= VENDOR_CHASE_LEVEL) for (let i = 0, taken = new Set(); i < VENDOR_CHASE_MAGICS; i++) {
        const item = makeVendorChaseMagic(level, taken);
        if (!item) break;
        taken.add(item.mods[0].key);
        offer(item, vendorChasePrice(item.mods[0]))
    }
    player.vendor = { key: vendorStockKey(), stock, priceVersion: VENDOR_PRICE_VERSION }
}

// Called when the Vendor opens: restocks if a refresh came due since his stock was made.
function updateVendorStock() { if (player.vendor.key !== vendorStockKey()) restockVendor() }

function buyVendorItem(id) {
    const entry = player.vendor.stock.find(offer => offer.item.id === id);
    if (!entry || player.combatActive) return;
    if (player.gold < entry.price) return notice("Not enough gold.");
    spendGold(entry.price);
    player.vendor.stock = player.vendor.stock.filter(offer => offer !== entry);
    receiveItem(entry.item, true);
    renderAll()
}

function buyVendorRefresh() {
    if (!vendorRefreshesForGold() || player.combatActive) return;
    if (player.gold < VENDOR_GOLD_REFRESH) return notice("Not enough gold.");
    spendGold(VENDOR_GOLD_REFRESH);
    restockVendor();
    renderAll()
}

// Life and Mana keep their share of what you can fill (Life up to its cap after reservation) when a change moves it:
// passives, Auras. Energy Shield only shrinks to fit.
function keepVitalsProportional(change) {
    const lifeShare = player.hp / getLifeCap(),
        manaShare = getMaxMana() > 0 ? player.mana / getMaxMana() : 1;
    change();
    invalidateStats();
    player.hp = Math.max(1, Math.min(getLifeCap(), Math.round(getLifeCap() * lifeShare)));
    player.mana = Math.min(getMaxMana(), Math.round(getMaxMana() * manaShare));
    player.es = Math.min(player.es, getMaxEs())
}

// Tree errors (a blocked node, a refund that can't be made, not enough gold) show as a brief toast inside the
// window they came from, so an open or maximized tree never hides them: the passive web, the Brilliance tree or
// the Path picker. One toast at a time; a new one replaces it.
const TREE_TOAST_MS = 3000,
    TREE_TOAST_HOSTS = {
        web: () => el("webFrame"),
        brilliance: () => el("passiveTree")?.querySelector(".brilliance"),
        path: () => el("pathPickerModal")?.querySelector(".modal-card")
    };
function showTreeNotice(text, where = "web") {
    const host = TREE_TOAST_HOSTS[where]?.();
    if (!host) return notice(text);
    let lane = host.querySelector(":scope > .tree-toasts");
    if (!lane) {
        lane = document.createElement("div");
        lane.className = "tree-toasts";
        lane.setAttribute("aria-live", "polite");
        host.append(lane)
    }
    const toast = document.createElement("div");
    toast.className = "toast notice";
    toast.innerHTML = `<small>${escapeHtml(text)}</small>`;
    lane.replaceChildren(toast);
    setTimeout(() => {
        toast.classList.add("leaving");
        toast.addEventListener("animationend", () => toast.remove())
    }, TREE_TOAST_MS)
}

// Pending changes (as in PoE): clicks on the tree change a draft of your passives, Mastery picks and Brilliance;
// nothing reaches your character until Apply (under Passives Available, or Enter). Discard (Backspace), or leaving
// the tree, drops the draft; Ctrl+click applies at once. The tree's drawing, cards and clicks run inside
// withTreeDraft, which lends the draft to `player` for that moment, so every tree helper reads it while combat and
// saves only ever see the applied tree. Respec mode lets a click on a node you hold mark it, and every node that
// depends on it, for refund in the same draft; Apply pays the refunds' gold. The draft is never saved.
let passiveRespecMode = false, treeDraft = null, treeDraftDepth = 0;
const TREE_DRAFT_PARTS = ["passives", "masteries", "brilliance"];
// The draft, dropped once it no longer sits on this character's applied tree (another character, a Reset,
// a Path change or lost Player Level).
function liveTreeDraft() {
    if (treeDraft && !treeDraftDepth && (treeDraft.owner !== player || TREE_DRAFT_PARTS.some(part => treeDraft.base[part] !== player[part]))) treeDraft = null;
    return treeDraft
}
// Runs `view` with the draft standing in for the applied tree (just runs it without a draft, or when already inside).
function withTreeDraft(view) {
    const draft = !treeDraftDepth && liveTreeDraft();
    if (!draft) return view();
    TREE_DRAFT_PARTS.forEach(part => player[part] = draft[part]);
    treeDraftDepth++;
    invalidateStats();
    try { return view() }
    finally {
        treeDraftDepth--;
        TREE_DRAFT_PARTS.forEach(part => { draft[part] = player[part]; player[part] = draft.base[part] });
        invalidateStats()
    }
}
// Makes one change to the draft (started on first use): `edit` runs inside it and returns true if it changed
// something. A draft back where it started is dropped. Returns whether it changed.
function editTreeDraft(edit) {
    if (treeDraftDepth) return Boolean(edit());
    if (!liveTreeDraft()) treeDraft = { owner: player, base: Object.fromEntries(TREE_DRAFT_PARTS.map(part => [part, player[part]])), passives: { ...player.passives }, masteries: { ...(player.masteries || {}) }, brilliance: { ...(player.brilliance || {}) } };
    const changed = Boolean(withTreeDraft(edit));
    if (!treeDraftChanges()) treeDraft = null;
    else if (changed) treeDraft.impact = null; // Apply's card works it out again
    renderPassiveTree();
    return changed
}
// How a node stands in the draft: "add" (taken, not applied yet), "refund" (held, marked for refund) or "".
function treeChange(part, key) {
    const draft = liveTreeDraft();
    if (!draft) return "";
    const now = (treeDraftDepth ? player : draft)[part]?.[key] > 0, was = draft.base[part]?.[key] > 0;
    return now === was ? "" : now ? "add" : "refund"
}
// Whether a Mastery's pick in the draft isn't applied yet.
function masteryPending(key) {
    const draft = liveTreeDraft(), now = (treeDraftDepth ? player : draft)?.masteries?.[key];
    return Boolean(draft) && now !== undefined && draft.base.masteries?.[key] !== now
}
// What the draft changes ({ count, refunds, gold, added }), or null without changes. Refunds cost the usual respec
// gold per point; changing a Mastery's earlier pick costs MASTERY_CHANGE_GOLD (a first pick, or one switched off
// by its weapon, is free). `added`: the nodes and Masteries Apply would light up.
function treeDraftChanges(draft = liveTreeDraft()) {
    if (!draft) return null;
    const now = treeDraftDepth ? player : draft, base = draft.base,
        held = (part, from) => Object.keys(from[part] || {}).filter(key => from[part][key] > 0),
        added = part => held(part, now).filter(key => !(base[part]?.[key] > 0)),
        refunded = part => held(part, base).filter(key => !(now[part]?.[key] > 0)).length,
        masteries = [...new Set([...Object.keys(base.masteries || {}), ...Object.keys(now.masteries || {})])].filter(key => base.masteries?.[key] !== now.masteries?.[key]),
        repicked = masteries.filter(key => { const needs = masteryRequirement(key); return base.masteries?.[key] !== undefined && now.masteries?.[key] !== undefined && (!needs || needs.met()) }).length,
        lit = [...added("passives"), ...added("brilliance"), ...masteries.filter(key => now.masteries?.[key] !== undefined)],
        refunds = refunded("passives") + refunded("brilliance"),
        count = added("passives").length + added("brilliance").length + refunds + masteries.length;
    return count ? { count, refunds, gold: respecCost(refunds) + repicked * MASTERY_CHANGE_GOLD, added: lit } : null
}
const respecCost = count => count * respecCostPerPoint();
// Apply: pays the draft's gold and makes it your tree (each new node clicks into place). Ends Respec mode.
function applyTreeDraft() {
    const draft = liveTreeDraft(), changes = treeDraftChanges(draft);
    if (!changes) return;
    if (player.gold < changes.gold) return showTreeNotice(`These changes cost ${changes.gold.toLocaleString()} gold; you have ${player.gold.toLocaleString()}.`);
    if (changes.gold) spendGold(changes.gold);
    treeDraft = null;
    passiveRespecMode = false;
    keepVitalsProportional(() => {
        TREE_DRAFT_PARTS.forEach(part => player[part] = draft[part]);
        pruneMasteries()
    });
    validateEquipment().forEach(name => notice(`${name} was unequipped (it needs a passive you refunded).`));
    renderAll();
    renderPassiveTree();
    playApplyBurst(changes.added)
}
// Discard (and leaving the tree): drops the draft and ends Respec mode.
function discardTreeDraft() {
    treeDraft = null;
    passiveRespecMode = false
}
// The Respec button: Respec mode on or off. Marks already made stay in the draft.
function pressRespec() {
    passiveRespecMode = !passiveRespecMode;
    renderPassiveTree()
}

// Clicking a node takes it and every node on the shortest path to it; clicking a node you hold takes it back
// (markPassiveRefund). Clicking a Mastery opens its choice of effects. Returns whether the draft changed.
function allocatePassive(key) {
    const node = getClassTree().nodes[key];
    if (!node || key === getClassTree().heart || node.kind === "reserved") return false;
    return editTreeDraft(() => {
        const reason = passiveBlockedReason(key);
        if (node.kind === "mastery") return reason ? showTreeNotice(reason) : openMasteryPicker(key), false;
        if (getPassiveRank(key)) return markPassiveRefund(key);
        if (reason) return showTreeNotice(reason), false;
        passivePath(key).forEach(step => player.passives[step] = 1);
        return true
    })
}
// Inside the draft: takes back a node and every node that only reaches the Heart through it. A pending node goes
// back for free; one you had applied needs Respec mode and is marked for refund (click it again to keep it).
function markPassiveRefund(key) {
    if (!passiveRespecMode && treeChange("passives", key) !== "add") return showTreeNotice("Turn on Respec in the tree to refund passives."), false;
    passiveRefundSet(key).forEach(step => delete player.passives[step]);
    pruneMasteries();
    return true
}
// Right-click: the same take-back.
const refundPassive = key => getClassTree().nodes[key] ? editTreeDraft(() => getPassiveRank(key) > 0 && markPassiveRefund(key)) : false;

// Chooses effect `index` of a Mastery in the draft: free the first time, MASTERY_CHANGE_GOLD on Apply to change an
// earlier pick. Each effect of a Mastery type can be held by only one Mastery on the tree.
function chooseMastery(key, index) {
    const node = getClassTree().nodes[key];
    if (node?.kind !== "mastery" || !passiveMasteries[node.mastery].effects[index]) return false;
    return editTreeDraft(() => {
        if (passiveBlockedReason(key)) return showTreeNotice(passiveBlockedReason(key)), false;
        if (masteryChoice(key) === index) return closeMasteryPicker(), false;
        if (masteryEffectHolder(node.mastery, index, key)) return showTreeNotice(`Another ${node.title} already holds that effect.`), false;
        player.masteries[key] = index;
        closeMasteryPicker();
        return true
    })
}

function resetPassives(confirmed = false) {
    const spent = getPassivePointsSpent(),
        cost = spent * respecCostPerPoint();
    if (!spent) return;
    if (player.gold < cost) return showTreeNotice(`Resetting the passive tree costs ${cost} gold; you have ${player.gold}.`);
    if (!confirmed) return void confirmPopup({ title: "Reset the passive tree?", text: `Refunds all ${spent} passive points${cost ? ` for ${cost.toLocaleString()} gold` : ""}.`, ok: "Reset Tree", danger: true })
        .then(yes => { if (yes && player) resetPassives(true) });
    spendGold(cost);
    keepVitalsProportional(() => { player.passives = {}; player.masteries = {} });
    validateEquipment().forEach(name => notice(`${name} was unequipped (dual wielding is no longer unlocked).`));
    renderAll();
    renderPassiveTree()
}

// Brilliance Paths (in the same draft as the web). Clicking a node takes it and the nodes before it on its avenue
// (and the home node); clicking a node you hold takes it back with every node reached through it.
function allocateBrilliance(key) {
    const nodes = getBrillianceNodes();
    if (!nodes[key]) return false;
    return editTreeDraft(() => {
        if (brillianceRank(key)) return markBrillianceRefund(key);
        const steps = [], before = { ...player.brilliance };
        for (let step = key; step && !brillianceRank(step); step = nodes[step].after) steps.unshift(step);
        let reason = "";
        for (const step of steps) {
            if ((reason = brillianceBlockedReason(step))) break;
            player.brilliance[step] = 1
        }
        if (reason) return player.brilliance = before, showTreeNotice(reason, "brilliance"), false;
        return true
    })
}

// Every held node reached through `key` (itself included), outermost first.
function brillianceBranch(key) {
    const nodes = getBrillianceNodes(),
        held = Object.keys(player.brilliance).filter(other => brillianceRank(other) > 0),
        branch = [key];
    for (let i = 0; i < branch.length; i++) held.forEach(other => { if (nodes[other]?.after === branch[i] && !branch.includes(other)) branch.push(other) });
    return branch.reverse()
}

// Inside the draft: takes back a Brilliance node and everything beyond it (free if pending; otherwise Respec mode
// marks it for refund, and clicking it again keeps it).
function markBrillianceRefund(key) {
    if (!passiveRespecMode && treeChange("brilliance", key) !== "add") return showTreeNotice("Turn on Respec in the tree to refund Brilliance nodes.", "brilliance"), false;
    brillianceBranch(key).forEach(step => delete player.brilliance[step]);
    return true
}
// Right-click: the same take-back.
const refundBrillianceFrom = key => editTreeDraft(() => brillianceRank(key) > 0 && markBrillianceRefund(key));

// Picking your first Path is free; changing it costs BRILLIANCE_PATH_CHANGE_GOLD and refunds every Mote.
function chooseBrilliancePath(pathKey, confirmed = false) {
    const path = getBrilliancePath(player.classKey, pathKey);
    if (!path || !brillianceOpen() || player.brilliancePath === pathKey) return;
    if (player.brilliancePath) {
        if (player.gold < BRILLIANCE_PATH_CHANGE_GOLD) return showTreeNotice(`Changing your Path costs ${formatBig(BRILLIANCE_PATH_CHANGE_GOLD)} gold; you have ${formatBig(player.gold)}.`, "path");
        if (!confirmed) return void confirmPopup({ title: `Change to the Path of the ${path.title}?`, text: `Costs ${formatBig(BRILLIANCE_PATH_CHANGE_GOLD)} gold. Every Brilliance Mote is refunded.`, ok: "Change Path" })
            .then(yes => { if (yes && player) chooseBrilliancePath(pathKey, true) });
        spendGold(BRILLIANCE_PATH_CHANGE_GOLD)
    }
    else if (!confirmed) return void confirmPopup({ title: `Walk the Path of the ${path.title}?`, text: `Choosing is free. Changing it later costs ${formatBig(BRILLIANCE_PATH_CHANGE_GOLD)} gold.`, ok: "Walk the Path" })
        .then(yes => { if (yes && player) chooseBrilliancePath(pathKey, true) });
    keepVitalsProportional(() => {
        player.brilliancePath = pathKey;
        player.brilliance = {}
    });
    validateEquipment().forEach(name => notice(`${name} was unequipped.`));
    closePathPicker();
    renderAll();
    renderPassiveTree()
}

// Rank n costs costStep × n × (1 + n / 10), so later ranks get steeply more expensive
// (rank 1 ≈ 1.1 × costStep, rank 30 = 120 ×, rank 50 = 300 ×). Bonuses are per rank;
// a maxed building gives the same total as the old 30-rank town.
const TOWN_RANK_CAP = 50,
    TOWN_VERSION = 2;
const townUpgrades = {
    blacksmith: { name: "Blacksmith", costStep: 35, damage: 1.2 },
    garden: { name: "Herb Garden", costStep: 28, regenPct: .0003, manaRegen: .48 }, // 0.03% of maximum Life and 0.48 Mana per second per rank
    cult: { name: "Cult", costStep: 32, damage: 1.2, esRegenPct: .0005 } // 0.05% of maximum Energy Shield per second per rank
};

function upgradeCost(type, ranks = player.town[type]) { const n = ranks + 1; return Math.round(townUpgrades[type].costStep * n * (1 + n / 10)) }

// How many ranks in a row your gold buys of one Town Upgrade.
function upgradeRanksAffordable(type) {
    let gold = player.gold, ranks = player.town[type], count = 0;
    while (ranks < TOWN_RANK_CAP && upgradeCost(type, ranks) <= gold) { gold -= upgradeCost(type, ranks++); count++ }
    return count
}

function isUpgradeMaxed(type) { return player.town[type] >= TOWN_RANK_CAP }

function upgradeButton(type) {
    if (isUpgradeMaxed(type)) return `<button data-upgrade="${type}" disabled>Max Rank</button>`;
    return `<button data-upgrade="${type}" ${player.gold<upgradeCost(type)?"disabled":""}>Upgrade for ${upgradeCost(type)} Gold</button>`
}

function buyUpgrade(type) {
    if (!townUpgrades[type] || isUpgradeMaxed(type)) return;
    const cost = upgradeCost(type);
    if (player.gold < cost) {
        notice(`You need ${cost-player.gold} more gold.`);
        renderAll();
        return
    }
    spendGold(cost);
    player.town[type]++;
    renderAll()
}

// Orb merchant: each purchase of an orb raises that orb's price by ORB_PRICE_GROWTH. Prices ease back down (2026-11-23):
// every hour a map runs, each Mote's purchase count (player.orbsBought, kept fractional) shrinks by its ORB_PRICE_DECAY
// share, a little on every heartbeat (decayOrbPrices). Town, the campaign and time with the game closed don't count.
const ORB_PRICE_GROWTH = 1.06,
    ORB_PRICE_DECAY = { exalted: .1, twisting: .1 }, ORB_PRICE_DECAY_BASE = .25; // share of the count lost per map hour
let orbDecayAt = 0;
function decayOrbPrices() {
    const now = Date.now(), running = Boolean(player?.orbsBought && player.combatActive && player.mapRun),
        elapsed = running && orbDecayAt ? Math.min(2000, Math.max(0, now - orbDecayAt)) : 0;
    orbDecayAt = running ? now : 0;
    if (!elapsed) return;
    Object.keys(player.orbsBought).forEach(key => {
        const left = player.orbsBought[key] * (1 - (ORB_PRICE_DECAY[key] ?? ORB_PRICE_DECAY_BASE)) ** (elapsed / 3600000);
        player.orbsBought[key] = left < .01 ? 0 : left
    })
}
const orbShop = {
    transmute: { name: "Sublime Mote", basePrice: 36 },
    alteration: { name: "Light Mote", basePrice: 54 },
    binding: { name: "Bound Mote", basePrice: 135 },
    chaos: { name: "Havoc Mote", basePrice: 225 },
    scouring: { name: "Null Mote", basePrice: 450 },
    exalted: { name: "Augmentation Mote", basePrice: 1080 },
    twisting: { name: "Twisted Mote", basePrice: 1800 }
};

function orbPrice(type) { return Math.round(orbShop[type].basePrice * ORB_PRICE_GROWTH ** player.orbsBought[type]) }

// Shift-click buys up to 10 (each at its own rising price), stopping when the gold runs out.
function buyOrb(type, times = 1) {
    if (!orbShop[type]) return;
    let bought = 0;
    while (bought < times && player.gold >= orbPrice(type)) {
        spendGold(orbPrice(type));
        player.currencies[type]++;
        player.orbsBought[type]++;
        bought++
    }
    if (!bought) notice(`You need ${(orbPrice(type) - player.gold).toLocaleString()} more gold for ${withArticle(orbShop[type].name)}.`);
    renderAll()
}

// Under the Table (CHERO_OFFERS): Chero's three Treasures, from Ruin 1. Purchase takes two clicks.
const cheroOpen = () => getInfiniteRank() >= 1;
function cheroPrice(key) {
    const offer = CHERO_OFFERS[key],
        scale = offer.scales ? (1 + INFINITE_RANK_YIELD * getInfiniteRank() / 100) / (1 + INFINITE_RANK_YIELD * CHERO_PRICE_RANK / 100) : 1;
    return Object.fromEntries(Object.entries(offer.cost).map(([type, n]) => [type, type === "gold" ? Math.round(n * scale / 1e5) * 1e5 : Math.max(1, Math.round(n * scale))]))
}
const cheroHeld = type => type === "gold" ? player.gold : player.currencies[type] || 0;
const cheroAffordable = key => Object.entries(cheroPrice(key)).every(([type, n]) => cheroHeld(type) >= n);
function buyChero(key) {
    if (!cheroOpen() || !CHERO_OFFERS[key]) return;
    const price = cheroPrice(key), name = treasureDefs[key].name;
    if (!cheroAffordable(key)) return notice(`Not enough for ${name}.`);
    if (!confirmTwice(`chero:${key}`)) return;
    Object.entries(price).forEach(([type, n]) => type === "gold" ? spendGold(n) : spendCurrency(type, n));
    player.treasures[key] = (player.treasures[key] || 0) + 1;
    notice(`Bought ${name}.`);
    renderAll()
}

// Mote Mutation: trade lower motes for one higher mote at the Mote Merchant.
const moteMutations = {
    alteration: { transmute: 2 },
    binding: { alteration: 3 },
    chaos: { binding: 5 },
    scouring: { chaos: 3 },
    exalted: { chaos: 10 },
    twisting: { exalted: 3 },
    annulment: { twisting: 30 },
    divine: { exalted: 80 },
    sacred: { divine: 2, annulment: 5 },
    dominance: { divine: 5, sacred: 1 }
};

function canMutateMote(type) { return Object.entries(moteMutations[type]).every(([cost, n]) => player.currencies[cost] >= n) }

// Shift-click makes up to 10, stopping when the Motes run out.
function mutateMote(type, times = 1) {
    if (!moteMutations[type]) return;
    let made = 0;
    while (made < times && canMutateMote(type)) {
        for (const [cost, n] of Object.entries(moteMutations[type])) spendCurrency(cost, n);
        player.currencies[type]++;
        made++
    }
    if (!made) notice(`You don't have enough motes to make ${withArticle(currencyNames[type])}.`);
    renderAll()
}

// Each zone's Well blesses you on its own: starting combat blesses every zone your level has reached.
function blessWells() {
    const fresh = Object.keys(zones).filter(key => player.level >= zones[key].min && !player.wellUsed[key]);
    fresh.forEach(key => player.wellUsed[key] = true);
    if (fresh.length) notice(`The Well blesses you: +${fresh.length * 2}% experience gained, for good.`)
}

// ----- Raise Army: Minion Management (Town only) -----
// Changing minion type or element is free and isn't a skill change. Each type has its own Core Runes: the one in
// the slot is set aside for the old type, and the new type's (if any) comes back.
function armyTownOnly() {
    if (!player.combatActive) return true;
    notice("Return to town to manage your minions.");
    return false
}

function armyChanged() {
    runeRevision++;
    invalidateStats();
    player.mana = Math.min(player.mana, getMaxMana());
    player.es = Math.min(player.es, getMaxEs());
    saveGame(true);
    renderAll()
}

function setArmyType(type) {
    const army = player.minions;
    if (!minionTypes[type] || type === army.type || !armyTownOnly()) return;
    army.cores[army.type] = { rune: player.runes.slots[0], offer: player.runes.offers[0], choice: player.runes.coreChoice };
    const core = army.cores[type] || {};
    player.runes.slots[0] = core.rune || null;
    player.runes.offers[0] = core.offer || null;
    player.runes.coreChoice = !core.rune && core.choice === true;
    delete army.cores[type];
    army.type = type;
    armyChanged()
}

function setArmyElement(element) {
    if (!MINION_ELEMENTS.includes(element) || element === player.minions.element || !armyTownOnly()) return;
    player.minions.element = element;
    armyChanged()
}

function changeArmyCount(step) {
    // Steps from the army you can use now (your chosen size clamped to minionCap).
    const count = clamp(armyCount() + step, 1, minionCap());
    if (count === armyCount() || !armyTownOnly()) return;
    player.minions.count = count;
    armyChanged()
}
