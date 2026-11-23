// The name a mod gives an item (see affixNames): its tier's entry, or the last one for tiers past the list.
function affixName(mod) {
    const own = affixNames[mod?.key],
        names = typeof own === "string" ? affixNames[own] : own;
    return names?.[clamp(tierOrder.indexOf(mod.tier), 0, names.length - 1)]
}

function buildItemName(item) {
    if (item.rarity === "Normal") return item.baseName;
    if (item.rarity === "Unique") return uniqueDefs[item.uniqueKey]?.name || item.name;
    if (item.rarity !== "Magic" && item.rarity !== "Rare") return item.name || item.baseName;
    // Each side is named by its chase mod, else its highest-tier mod (the first rolled wins a tie).
    const rank = mod => (mod.chase ? tierOrder.length : 0) + tierOrder.indexOf(mod.tier),
        namer = side => item.mods.filter(mod => modSide(mod) === side && affixName(mod)).reduce((best, mod) => !best || rank(mod) > rank(best) ? mod : best, null),
        pick = pool => pool[roll(0, pool.length - 1)],
        prefix = namer("prefix"), suffix = namer("suffix");
    // Magic: "Prefix Base of Suffix", either part only when that side has a named mod. Rare: both, from the fallback pools if needed.
    if (item.rarity === "Magic") return prefix || suffix ? [prefix && affixName(prefix), item.baseName, suffix && `of ${affixName(suffix)}`].filter(Boolean).join(" ") : `${pick(prefixes)} ${item.baseName}`;
    return `${prefix ? affixName(prefix) : pick(rarePrefixes)} ${item.baseName} of ${suffix ? affixName(suffix) : pick(rareSuffixes)}`
}

function affix(key, value, tier) { return { key, value, tier } }
const tierOrder = ["Lesser", "Greater", "Exalted", "Divine"];
// Player-facing tier names (saves and code keep the internal ones above).
const tierLabels = { Exalted: "Augmented", Divine: "Holy" },
    tierName = tier => tierLabels[tier] || tier;
// The bench's Ascend Tiers and the Ascendant Mote stop at Exalted: they never make a mod Divine.
// Map and chase mods have no Divine tier.
const ASCEND_TOP_TIER = tierOrder.indexOf("Exalted");

// Rollable affixes. Every tier has its own roll range, and the ranges never overlap (see affixTierRanges).
// min / max set the mod's size; kind decides its unit and how it grows with item level:
//   flat    — whole number, grows by floor(level / 8), or by level × growth if growth is set
//   percent — whole percent (6 → 0.06), doesn't grow
//   decimal — one decimal place (regen per second), grows by level × growth
// `on` limits where an affix can roll: "attack" = attack weapons and rings,
// "spellFlat" = caster weapons, foci, Witch ES shields and rings, "caster" = caster weapons, foci and Witch ES shields,
// "defence" = body armour, helmets, gloves, boots, belts and shields, "es" = items with base Energy Shield,
// "shield" = shields only, "martial" = non-caster weapons, "attackGear" = rings, amulets, quivers and
// martial gloves, "nonWeapon" = anything but a weapon, "evasion" = items with base Evasion, plus accessories that drop for a Ranger,
// "damageGear" = weapons, rings, amulets, gloves, quivers, foci and Witch ES shields,
// "attackAccessory" = rings, amulets, belts and martial gloves,
// "critMultiGear" = weapons, amulets and quivers, "casterWeapon" = wands, staves and scepters,
// "heavyArmour" = Heavy Armor body armours, "localDefence" = body armour, helmets, gloves, boots and shields
// with a base Armour, Evasion or Energy Shield.
// side: "prefix" or "suffix". Gear holds up to 2 of each, maps up to 3 (see maxSideMods).
// `tiers` gives a mod fixed [low, high] values per tier (display units) instead of growing from min–max,
// and `minLevel` is the lowest item level it rolls on.
// tags: the mod's tags (keys of MOD_TAGS), shown in the Alt view; the Crafting Bench's Targeted Reroll guarantees a mod of a tag.
// Chase, Twisted chase and enchantment mods carry tags the same way.
const MOD_TAGS = { life: "Life", physical: "Physical", fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos", speed: "Speed", attack: "Attack", caster: "Caster", critical: "Critical", defence: "Defence", resistance: "Resistance", attribute: "Attribute" };
// Special Crafts (the Crafting Bench's meta-crafts): crafted mods (`special: true`, tier "Special") with no stats,
// which take a slot on their side like any mod. A lock keeps one chosen prefix or suffix (`mod.lock` = its key)
// through re-rolls and removals; a ban (`mod.tag`) stops mods with that tag rolling. Havoc Motes and Targeted
// Re-rolls roll the Special Craft itself away along with the rest. extraCraft doesn't count as the item's crafted mod.
// The category opens with the Tier 1 Labyrinth boss; each craft also needs its unique map (`unlock`) completed.
const SPECIAL_CRAFTS = {
    lockPrefix: { name: "Prefix Cannot Be Changed", side: "suffix", locks: "prefix", unlock: "azinisNightmare", cost: { gold: 20000, divine: 8 }, text: mod => `${filterModLabel(mod.lock)} prefix cannot be changed` },
    lockSuffix: { name: "Suffix Cannot Be Changed", side: "prefix", locks: "suffix", unlock: "floodedRoyalCemetery", cost: { gold: 20000, divine: 8 }, text: mod => `${filterModLabel(mod.lock)} suffix cannot be changed` },
    banTag: { name: "Cannot Roll [Tag] Mods", side: "suffix", unlock: "peregrinesLanding", cost: { gold: 5000, divine: 2 }, text: mod => `Cannot roll ${MOD_TAGS[mod.tag] || mod.tag} mods` },
    extraCraft: { name: "Can Have Up To 1 Extra Crafted Modifier", side: "suffix", unlock: "deliriousRuins", cost: { gold: 10000, divine: 6 }, text: () => "Can have up to 1 extra Crafted Modifier" }
};
const specialCraftDef = mod => mod?.special ? SPECIAL_CRAFTS[mod.key] : null,
    bannedModTags = item => item.mods.filter(mod => mod.special && mod.tag).map(mod => mod.tag),
    hasBannedTag = (tags, banned) => (tags || []).some(tag => banned.includes(tag));
const CONVERT_GLOVE_TIERS = { Lesser: [15, 15], Greater: [20, 20], Exalted: [30, 30], Divine: [50, 50] },
    CONVERT_JEWEL_TIERS = { Lesser: [5, 8], Greater: [9, 11], Exalted: [12, 15], Divine: [15, 20] };
const affixDefs = {
    damage: { tags: ["physical", "attack"], side: "prefix", min: 2, max: 5, kind: "flat", on: "attackGear" }, // "Adds X Physical Damage to Attacks" (weapons use localPhys instead)
    physical: { tags: ["physical", "attack"], side: "suffix", min: 4, max: 9, kind: "percent", on: "nonWeapon" }, // global increased Physical Damage
    spellDamage: { tags: ["caster"], side: "prefix", min: 2, max: 5, kind: "flat", on: "spellFlat" },
    spell: { tags: ["caster"], side: "prefix", min: 6, max: 14, kind: "percent", on: "caster" },
    castSpeed: { tags: ["speed", "caster"], side: "suffix", min: 2, max: 5, kind: "flat", on: "spellFlat" },
    armour: { tags: ["defence"], side: "prefix", min: 10, max: 25, kind: "flat", growth: 4, on: "armour" },
    fireRes: { tags: ["fire", "resistance"], side: "suffix", min: 6, max: 12, kind: "flat" },
    coldRes: { tags: ["cold", "resistance"], side: "suffix", min: 6, max: 12, kind: "flat" },
    lightningRes: { tags: ["lightning", "resistance"], side: "suffix", min: 6, max: 12, kind: "flat" },
    chaosRes: { tags: ["chaos", "resistance"], side: "suffix", min: 4, max: 9, kind: "flat" },
    elementalRes: { tags: ["fire", "cold", "lightning", "resistance"], side: "suffix", min: 3, max: 6, kind: "flat" },
    life: { tags: ["life", "defence"], side: "prefix", min: 8, max: 16, kind: "flat", growth: 3.5 },
    str: { tags: ["attribute"], side: "suffix", min: 2, max: 5, kind: "flat" },
    dex: { tags: ["attribute"], side: "suffix", min: 2, max: 5, kind: "flat" },
    int: { tags: ["attribute"], side: "suffix", min: 2, max: 5, kind: "flat" },
    fire: { tags: ["fire"], side: "prefix", min: 6, max: 12, kind: "percent", on: "damageGear" },
    // Increased Fire, Cold and Lightning Damage for attacks only (see elementIncreased).
    attackElemental: { tags: ["fire", "cold", "lightning", "attack"], side: "prefix", min: 6, max: 12, kind: "percent", on: "attackAccessory" },
    lightning: { tags: ["lightning"], side: "prefix", min: 6, max: 12, kind: "percent", on: "damageGear" },
    cold: { tags: ["cold"], side: "prefix", min: 6, max: 12, kind: "percent", on: "damageGear" },
    chaos: { tags: ["chaos"], side: "prefix", min: 6, max: 12, kind: "percent", on: "damageGear" },
    speed: { tags: ["speed", "attack"], side: "suffix", min: 2, max: 5, kind: "flat", on: "attack" },
    crit: { tags: ["critical"], side: "suffix", min: 2, max: 6, kind: "flat", growth: 0, on: "crit" },
    critMulti: { tags: ["critical"], side: "suffix", min: 6, max: 12, kind: "percent", on: "critMultiGear", rareOnly: true },
    regen: { tags: ["life"], side: "suffix", min: 3, max: 7, kind: "decimal", growth: .35 },
    mana: { tags: ["caster"], side: "prefix", min: 8, max: 18, kind: "flat", filler: true },
    block: { tags: ["defence"], side: "prefix", min: 2, max: 5, kind: "flat", on: "shield" },
    manaRegen: { tags: ["caster"], side: "suffix", min: .5, max: 1.5, kind: "decimal", growth: .04, filler: true },
    energyShield: { tags: ["defence"], side: "prefix", min: 6, max: 14, kind: "flat", growth: 3, on: "es" },
    evasion: { tags: ["defence"], side: "prefix", min: 10, max: 25, kind: "flat", growth: 4, on: "evasion" },
    physReduction: { tags: ["physical", "defence"], side: "suffix", min: 6, max: 12, kind: "percent", on: "heavyArmour" }, // raises the Physical reduction Armour gives
    // Local to the weapon they roll on: they raise that weapon's own damage (see weaponDamage).
    localPhys: { tags: ["physical", "attack"], side: "prefix", min: 3, max: 7, kind: "flat", growth: .6, on: "martial" },
    localPhysPct: { tags: ["physical", "attack"], side: "prefix", min: 25, max: 70, kind: "percent", on: "martial" },
    // Raises a wand's, staff's or scepter's own base Spell Damage (see localDefenceValue).
    localSpellPct: { tags: ["caster"], side: "prefix", min: 12, max: 30, kind: "percent", on: "casterWeapon" },
    // Raises the Armour, Evasion or Energy Shield this item has as a base stat (see localDefenceValue).
    localDefencePct: { tags: ["defence"], side: "prefix", min: 15, max: 40, kind: "percent", on: "localDefence" },
    // Damage taken as another type (see damageTakenAs). Rare items only (`rareOnly`), and an item holds one
    // mod of each `group`; each element counts a quarter of an ordinary mod's weight (`weight`), so a group
    // rolls about as often as one mod.
    physAsChaos: { tags: ["physical", "chaos", "defence"], side: "suffix", min: 4, max: 8, kind: "percent", on: "defence", rareOnly: true, group: "physTakenAs", weight: .25 },
    physAsFire: { tags: ["physical", "fire", "defence"], side: "suffix", min: 4, max: 8, kind: "percent", on: "defence", rareOnly: true, group: "physTakenAs", weight: .25 },
    physAsCold: { tags: ["physical", "cold", "defence"], side: "suffix", min: 4, max: 8, kind: "percent", on: "defence", rareOnly: true, group: "physTakenAs", weight: .25 },
    physAsLightning: { tags: ["physical", "lightning", "defence"], side: "suffix", min: 4, max: 8, kind: "percent", on: "defence", rareOnly: true, group: "physTakenAs", weight: .25 },
    chaosAsFire: { tags: ["chaos", "fire", "defence"], side: "suffix", min: 8, max: 16, kind: "percent", on: "defence", rareOnly: true, group: "chaosTakenAs", weight: .25 },
    chaosAsCold: { tags: ["chaos", "cold", "defence"], side: "suffix", min: 8, max: 16, kind: "percent", on: "defence", rareOnly: true, group: "chaosTakenAs", weight: .25 },
    chaosAsLightning: { tags: ["chaos", "lightning", "defence"], side: "suffix", min: 8, max: 16, kind: "percent", on: "defence", rareOnly: true, group: "chaosTakenAs", weight: .25 },
    chaosAsPhysical: { tags: ["chaos", "physical", "defence"], side: "suffix", min: 8, max: 16, kind: "percent", on: "defence", rareOnly: true, group: "chaosTakenAs", weight: .25 },
    // Physical damage converted to another type (see damageSplit). Gloves only, Rare only, from item level 30;
    // one per item, like the groups above. Jewels have their own smaller versions (jPhysTo*).
    physToChaos: { tags: ["physical", "chaos"], side: "prefix", min: 15, max: 50, kind: "percent", on: "gloves", rareOnly: true, minLevel: 30, group: "physConvert", weight: .25, tiers: CONVERT_GLOVE_TIERS },
    physToFire: { tags: ["physical", "fire"], side: "prefix", min: 15, max: 50, kind: "percent", on: "gloves", rareOnly: true, minLevel: 30, group: "physConvert", weight: .25, tiers: CONVERT_GLOVE_TIERS },
    physToCold: { tags: ["physical", "cold"], side: "prefix", min: 15, max: 50, kind: "percent", on: "gloves", rareOnly: true, minLevel: 30, group: "physConvert", weight: .25, tiers: CONVERT_GLOVE_TIERS },
    physToLightning: { tags: ["physical", "lightning"], side: "prefix", min: 15, max: 50, kind: "percent", on: "gloves", rareOnly: true, minLevel: 30, group: "physConvert", weight: .25, tiers: CONVERT_GLOVE_TIERS },
    // Raise Army: Mana Reservation Efficiency (see minionCap). Witch only, Rare amulets and Rare Heirlooms only
    // (on: "reservation"), fixed tier ranges that jewel power doesn't change.
    reservationEff: { tags: ["caster"], side: "prefix", min: 9, max: 28, kind: "percent", on: "reservation", rareOnly: true, tiers: { Lesser: [9, 13], Greater: [14, 18], Exalted: [19, 23], Divine: [24, 28] } },
    // Jewel mods (`on: "jewel"`): they roll only on jewels, and jewels roll nothing else. Each one adds to an
    // ordinary stat (`stat`; `negate` subtracts, for less Physical Damage taken). See modStat.
    // power: how much stronger than its min–max the mod rolls on a jewel (the Heirloom slot is a power slot):
    // ×1.6 for damage and speed, ×1.7 for Life and Energy Shield, ×2 for the rest. Twisted mods ignore it.
    jPhysical: { tags: ["physical", "attack"], side: "prefix", min: 4, max: 8, kind: "percent", on: "jewel", stat: "physical", power: 1.6 },
    jAttackDamage: { tags: ["attack"], side: "prefix", min: 4, max: 8, kind: "percent", on: "jewel", stat: "attackDamage", power: 1.6 },
    jSpell: { tags: ["caster"], side: "prefix", min: 4, max: 8, kind: "percent", on: "jewel", stat: "spell", power: 1.6 },
    jElemental: { tags: ["fire", "cold", "lightning"], side: "prefix", min: 4, max: 8, kind: "percent", on: "jewel", stat: "elemental", power: 1.6 },
    jAttackElemental: { tags: ["fire", "cold", "lightning", "attack"], side: "prefix", min: 5, max: 10, kind: "percent", on: "jewel", stat: "attackElemental", power: 1.6 },
    jLifePct: { tags: ["life", "defence"], side: "prefix", min: 3, max: 6, kind: "percent", on: "jewel", stat: "lifePct", power: 1.7 },
    jEsPct: { tags: ["defence"], side: "prefix", min: 4, max: 8, kind: "percent", on: "jewel", stat: "esPct", power: 1.7 },
    jArmourPct: { tags: ["defence"], side: "prefix", min: 6, max: 12, kind: "percent", on: "jewel", stat: "armourPct", power: 2 },
    jEvasionPct: { tags: ["defence"], side: "prefix", min: 6, max: 12, kind: "percent", on: "jewel", stat: "evasionPct", power: 2 },
    jPhysTaken: { tags: ["physical", "defence"], side: "prefix", min: 2, max: 4, kind: "flat", on: "jewel", stat: "physTaken", negate: true, power: 2 },
    jEsRecharge: { tags: ["defence"], side: "prefix", min: 8, max: 15, kind: "percent", on: "jewel", stat: "esRecharge" },
    jItemRarity: { tags: [], side: "prefix", min: 6, max: 12, kind: "percent", on: "jewel", stat: "itemRarity" },
    jLifeOnKill: { tags: ["life"], side: "prefix", min: 1, max: 2, kind: "percent", on: "jewel", stat: "lifeOnKill" },
    jSpeed: { tags: ["speed", "attack"], side: "suffix", min: 2, max: 5, kind: "flat", growth: 0, on: "jewel", stat: "speed", power: 1.6 },
    jCastSpeed: { tags: ["speed", "caster"], side: "suffix", min: 2, max: 5, kind: "flat", growth: 0, on: "jewel", stat: "castSpeed", power: 1.6 },
    jCrit: { tags: ["critical"], side: "suffix", min: 1, max: 2, kind: "flat", growth: 0, on: "jewel", stat: "crit", power: 1.6 },
    jCritMulti: { tags: ["critical"], side: "suffix", min: 6, max: 12, kind: "percent", on: "jewel", stat: "critMulti", power: 1.6 },
    jStr: { tags: ["attribute"], side: "suffix", min: 3, max: 6, kind: "flat", growth: .06, on: "jewel", stat: "str", power: 2 },
    jDex: { tags: ["attribute"], side: "suffix", min: 3, max: 6, kind: "flat", growth: .06, on: "jewel", stat: "dex", power: 2 },
    jInt: { tags: ["attribute"], side: "suffix", min: 3, max: 6, kind: "flat", growth: .06, on: "jewel", stat: "int", power: 2 },
    jStrPct: { tags: ["attribute"], side: "suffix", min: 3, max: 6, kind: "percent", on: "jewel", stat: "strPct", power: 2 },
    jDexPct: { tags: ["attribute"], side: "suffix", min: 3, max: 6, kind: "percent", on: "jewel", stat: "dexPct", power: 2 },
    jIntPct: { tags: ["attribute"], side: "suffix", min: 3, max: 6, kind: "percent", on: "jewel", stat: "intPct", power: 2 },
    jResAll: { tags: ["fire", "cold", "lightning", "resistance"], side: "suffix", min: 3, max: 6, kind: "flat", growth: 0, on: "jewel", stat: "elementalRes", power: 2 },
    jChaosRes: { tags: ["chaos", "resistance"], side: "suffix", min: 6, max: 12, kind: "flat", growth: 0, on: "jewel", stat: "chaosRes" },
    jManaCost: { tags: ["caster"], side: "suffix", min: 4, max: 8, kind: "percent", on: "jewel", stat: "manaCostReduction" },
    jChargeDuration: { tags: [], side: "suffix", min: 10, max: 20, kind: "percent", on: "jewel", stat: "chargeDuration" },
    jPhysToChaos: { tags: ["physical", "chaos"], side: "prefix", min: 5, max: 20, kind: "percent", on: "jewel", stat: "physToChaos", group: "physConvert", weight: .25, tiers: CONVERT_JEWEL_TIERS },
    jPhysToFire: { tags: ["physical", "fire"], side: "prefix", min: 5, max: 20, kind: "percent", on: "jewel", stat: "physToFire", group: "physConvert", weight: .25, tiers: CONVERT_JEWEL_TIERS },
    jPhysToCold: { tags: ["physical", "cold"], side: "prefix", min: 5, max: 20, kind: "percent", on: "jewel", stat: "physToCold", group: "physConvert", weight: .25, tiers: CONVERT_JEWEL_TIERS },
    jPhysToLightning: { tags: ["physical", "lightning"], side: "prefix", min: 5, max: 20, kind: "percent", on: "jewel", stat: "physToLightning", group: "physConvert", weight: .25, tiers: CONVERT_JEWEL_TIERS }
};
// A jewel's base rolls the mods it favours this many times as often.
const JEWEL_FAVOURED_WEIGHT = 3;

// Jewel mods are recalculated from their quality on load, so saved jewels follow changes to their ranges.
function refreshJewelMod(mod) {
    if (affixDefs[mod.key]?.on === "jewel" && tierOrder.includes(mod.tier) && Number.isFinite(mod.quality) && Number.isFinite(mod.level)) mod.value = affixValue(mod.key, mod.quality, mod.level, mod.tier, mod.craftScale || 1)
}

// The stat a mod adds to: its own key, or a jewel mod's `stat` (negated for `negate` mods).
function modStat(mod) {
    const def = affixDefs[mod.key];
    return def?.stat ? { ...mod, key: def.stat, value: def.negate ? -mod.value : mod.value } : mod
}
// Filler mods (`filler: true`: Mana, Mana Regen) barely matter early, so they're rare on
// low item levels and grow to full weight by FILLER_FULL_LEVEL: early Rares roll useful stats, while
// endgame Rares have more chaff to roll past.
const FILLER_MIN_WEIGHT = .15,
    FILLER_FULL_LEVEL = 50;

function fillerWeight(level) { return clamp(FILLER_MIN_WEIGHT + (1 - FILLER_MIN_WEIGHT) * (level - 1) / (FILLER_FULL_LEVEL - 1), FILLER_MIN_WEIGHT, 1) }

// Chance weight of a normal affix (1 = an ordinary mod); a jewel's or Witch shield's base favours some of its mods.
function affixWeight(key, level, item) {
    const favoured = equipmentBases[item?.slot]?.find(def => def.name === item.baseName)?.favours?.includes(key);
    return (affixDefs[key].filler ? fillerWeight(level) : 1) * (favoured ? JEWEL_FAVOURED_WEIGHT : 1) * (affixDefs[key].weight ?? 1)
}

// ----- Chase mods -----
// Rare-only mods worth chasing: dropped Rares, Havoc, Augmentation, Bound and Light Motes (on Magic items) can roll them; the Crafting
// Bench never crafts or re-rolls into them, and their tier can never be raised (bench or Twisted Mote).
// They ignore item level, so one found early stays strong into the endgame.
// weight: chance next to an ordinary mod (weight 1). tiers: each tier's own odds and value range;
// values are whole numbers (percent where the text says so). slots: where they can roll.
// side: they take a prefix or suffix slot like any other mod.
const ACCESSORY_SLOTS = ["ring", "amulet", "belt"];
const chaseModDefs = {
    playerLevel: { tags: [], side: "prefix", name: "The Atanhoa's", tagline: "Ascension asks no one's permission.", slots: ["amulet"], weight: .0008,
        tiers: [{ tier: "Lesser", weight: 80, min: 1, max: 1 }, { tier: "Greater", weight: 17, min: 3, max: 3 }, { tier: "Exalted", weight: 3, min: 5, max: 5 }],
        text: v => `+${v} to Player Level` },
    globalDefences: { tags: ["defence"], side: "prefix", name: "The Wall's", tagline: "Nothing gets through. Nothing.", slots: ["amulet"], weight: .004,
        tiers: [{ tier: "Lesser", weight: 60, min: 15, max: 15 }, { tier: "Greater", weight: 30, min: 20, max: 20 }, { tier: "Exalted", weight: 10, min: 30, max: 30 }],
        text: v => `${v}% increased Global Defences (Armour, Evasion and Energy Shield)` },
    globalAttributes: { tags: ["attribute"], side: "suffix", name: "The Polymath's", tagline: "Master of everything, servant of nothing.", slots: ["amulet"], weight: .0035,
        tiers: [{ tier: "Lesser", weight: 60, min: 15, max: 15 }, { tier: "Greater", weight: 30, min: 20, max: 20 }, { tier: "Exalted", weight: 10, min: 30, max: 30 }],
        text: v => `${v}% increased Strength, Dexterity and Intelligence` },
    globalDamage: { tags: [], side: "prefix", name: "The Warbringer's", tagline: "Peace was never on the table.", slots: ["armor"], weight: .004,
        tiers: [{ tier: "Lesser", weight: 60, min: 15, max: 15 }, { tier: "Greater", weight: 30, min: 20, max: 20 }, { tier: "Exalted", weight: 10, min: 30, max: 30 }],
        text: v => `${v}% increased Global Damage` },
    surgeon: { tags: ["critical"], side: "suffix", name: "The Surgeon's", tagline: "Every cut finds an artery.", slots: [...ACCESSORY_SLOTS, "gloves"], weight: .01,
        tiers: [{ tier: "Lesser", weight: 55, min: 16, max: 24 }, { tier: "Greater", weight: 33, min: 25, max: 29 }, { tier: "Exalted", weight: 12, min: 30, max: 43 }],
        text: v => `+${v}% to Critical Strike Chance and +${v}% Critical Damage` },
    actionSpeed: { tags: ["speed", "attack", "caster"], side: "suffix", name: "The Runner's", tagline: "Gone before the echo lands.", slots: ["ring", "gloves"], weight: .01,
        tiers: [{ tier: "Lesser", weight: 65, min: 8, max: 15 }, { tier: "Greater", weight: 35, min: 15, max: 25 }],
        text: v => `${v}% increased Attack and Cast Speed` },
    explode: { tags: [], side: "suffix", name: "The Executioner's", tagline: "Death is contagious.", slots: ACCESSORY_SLOTS, weight: .03,
        tiers: [{ tier: "Lesser", weight: 55, min: 20, max: 20 }, { tier: "Greater", weight: 33, min: 25, max: 25 }, { tier: "Exalted", weight: 12, min: 30, max: 30 }],
        text: v => `Your Skills have a ${v}% chance to Explode on a kill, carrying the overkill damage plus 10% of the victim's maximum Life into the next enemy` }
};
const EXECUTIONER_EXPLOSION = .10;

// ----- Twisted mods -----
// A Twisted Mote can add one Twisted mod to an item's base section (item.base, flagged `twisted`). Most are
// jewel stats at Greater tier values; each kind of base (weapon, jewellery, other equipment) favours a few of
// them (TWISTED_MOD_BIAS, weight 2 instead of 1). Each kind also has one Twisted-only chase mod, rolled
// TWISTED_CHASE_CHANCE of the time. Chase mod stats are read straight from getGearStats() by key.
const TWISTED_JEWELLERY_SLOTS = ["ring", "amulet", "belt", "heirloom"],
    twistedBaseKind = item => item.slot === "weapon" ? "weapon" : TWISTED_JEWELLERY_SLOTS.includes(item.slot) ? "jewellery" : "equipment",
    TWISTED_MOD_BIAS = {
        weapon: ["jPhysical", "jAttackDamage", "jSpell", "jElemental", "jSpeed", "jCastSpeed"],
        jewellery: ["jCrit", "jCritMulti", "jResAll", "jElemental"],
        equipment: ["jLifePct", "jResAll", "jPhysTaken"]
    },
    TWISTED_MODS = ["jPhysical", "jAttackDamage", "jSpell", "jElemental", "jSpeed", "jCastSpeed", "jCrit", "jCritMulti", "jLifePct", "jResAll", "jPhysTaken"],
    TWISTED_CHASE_CHANCE = .05;
const twistedChaseDefs = {
    twistedCharges: { tags: [], kind: "jewellery", value: 1, text: v => `+${v} to maximum Charge Count (Endurance, Frenzy and Power Charges)` },
    twistedMaxRes: { tags: ["fire", "cold", "lightning", "resistance"], kind: "equipment", value: 2, text: v => `+${v}% to Maximum All Elemental Resistances` },
    twistedDamageMore: { tags: [], kind: "weapon", value: 6, text: v => `${v}% more Damage` }
};

function rollTwistedMod(item) {
    const kind = twistedBaseKind(item),
        chase = Object.keys(twistedChaseDefs).find(key => twistedChaseDefs[key].kind === kind);
    if (chase && Math.random() < TWISTED_CHASE_CHANCE) return { key: chase, value: twistedChaseDefs[chase].value, tier: "Base", twisted: true };
    const [{ key }] = weightedPicks(TWISTED_MODS.map(key => ({ key, weight: TWISTED_MOD_BIAS[kind].includes(key) ? 2 : 1 })), 1);
    return { key, value: affixValue(key, Math.random(), item.itemLevel || player.level, "Greater", 1 / (affixDefs[key].power ?? 1)), tier: "Base", twisted: true }
}

const isChaseMod = mod => Boolean(mod?.chase && chaseModDefs[mod.key]);

function chaseTierRange(key, tier) { return chaseModDefs[key].tiers.find(entry => entry.tier === tier) }

function makeChaseMod(key) {
    const def = chaseModDefs[key];
    let pick = Math.random() * def.tiers.reduce((sum, entry) => sum + entry.weight, 0);
    const { tier, min, max } = def.tiers.find(entry => (pick -= entry.weight) < 0) || def.tiers[0],
        rollFraction = Math.random();
    return { key, tier, roll: rollFraction, value: Math.round(min + rollFraction * (max - min)), chase: true }
}

// Picks `count` different entries ({ key, weight }) without replacement, weighted.
function weightedPicks(entries, count) {
    const pool = [...entries], picks = [];
    while (picks.length < count && pool.length) {
        let pick = Math.random() * pool.reduce((sum, entry) => sum + entry.weight, 0);
        const index = pool.findIndex(entry => (pick -= entry.weight) < 0);
        picks.push(pool.splice(index === -1 ? pool.length - 1 : index, 1)[0])
    }
    return picks
}

// Stats stored as fractions (0.18 = 18%) or with one decimal, for mods that aren't in affixDefs (unique mods).
const percentStats = ["fire", "lightning", "cold", "chaos", "physical", "spell", "localPhysPct", "localSpellPct", "physReduction", "localDefencePct", "attackDamage", "elemental", "attackElemental", "critMulti", "lifePct", "esPct", "armourPct", "evasionPct", "strPct", "dexPct", "intPct", "esRecharge", "chargeDuration", "reservationEff", "itemRarity", "lifeOnKill", "manaCostReduction", "physAsChaos", "physAsFire", "physAsCold", "physAsLightning", "chaosAsFire", "chaosAsCold", "chaosAsLightning", "chaosAsPhysical"],
    decimalStats = ["regen", "manaRegen"];

// Crafting Bench enchantments: one utility stat per item, kept apart from its mods (item.enchant).
// Values are stored as fractions (0.12 = 12%). Only another enchantment replaces one.
const enchantDefs = {
    goldFind: { tags: [], min: 8, max: 15, text: pct => `${pct}% increased Gold found` },
    xpGain: { tags: [], min: 3, max: 6, text: pct => `${pct}% increased Experience gained` },
    itemRarity: { tags: [], min: 8, max: 15, text: pct => `${pct}% increased Rarity of Items found` },
    itemDrop: { tags: [], min: 4, max: 8, text: pct => `${pct}% increased chance to find Items` },
    currencyFind: { tags: [], min: 5, max: 10, text: pct => `${pct}% increased chance to find Currency` },
    manaCostReduction: { tags: ["caster"], min: 4, max: 8, text: pct => `${pct}% reduced Mana Costs` },
    lifeOnKill: { tags: ["life"], min: 1, max: 3, text: pct => `Recover ${pct}% of maximum Life on kill` },
    manaOnKill: { tags: ["caster"], min: 2, max: 4, text: pct => `Recover ${pct}% of maximum Mana on kill` }
};

function rollEnchant() {
    const keys = Object.keys(enchantDefs),
        key = keys[roll(0, keys.length - 1)];
    return { key, value: roll(enchantDefs[key].min, enchantDefs[key].max) / 100, tier: "Enchant", enchant: true }
}

// A mod's tag names, e.g. ["Fire", "Resistance"].
function modTagNames(mod) {
    const def = mod.enchant ? enchantDefs[mod.key] : mod.chase ? chaseModDefs[mod.key] : twistedChaseDefs[mod.key] || affixDefs[mod.key];
    return (def?.tags || []).map(tag => MOD_TAGS[tag])
}

// Every stat line an item gives: base stats, mods, then its enchantment.
const itemStatMods = item => [...item.base, ...item.mods.filter(mod => !mod.special), ...(item.enchant ? [item.enchant] : [])];

function tierForLevel(level, rollValue = Math.random()) { if (level > 51 && rollValue < .05) return "Divine"; if (level >= 38 && rollValue < .20) return "Exalted"; if (level >= 16 && rollValue < .62) return "Greater"; return "Lesser" }

// The hidden tier table for mods on unidentified drops: the higher the item level, the likelier the
// higher tiers, so high-level drops rarely carry several Lesser mods. Divine opens up at item level 50
// (5% past 51, as before). Below item level 16 every mod is Lesser, as with tierForLevel.
function unidentifiedTier(level, rollValue = Math.random()) {
        const over = Math.max(0, level - 52), // map item levels: Tier 1 = 0 ... Tier 10 = 18
        divine = level > 51 ? .05 + .004 * over : level >= 50 ? .03 : 0,
        exalted = level >= 38 ? .20 + .20 * clamp((level - 38) / 12, 0, 1) + .008 * over : 0,
        lesser = level >= 16 ? Math.max(0, .38 - .30 * clamp((level - 16) / 34, 0, 1) - .003 * over) : 1;
    if (rollValue < divine) return "Divine";
    if (rollValue < divine + exalted) return "Exalted";
    return rollValue < 1 - lesser ? "Greater" : "Lesser"
}

// The lowest item level each tier can exist on, the same floors drops use: Greater from 16, Augmented from 38,
// Holy from 50. Motes roll mods at the item's level, and nothing raises a mod past what its item level allows.
const ITEM_TIER_FLOORS = { Lesser: 1, Greater: 16, Exalted: 38, Divine: 50 },
    tierFitsItem = (tier, item) => (item?.itemLevel || 1) >= ITEM_TIER_FLOORS[tier],
    canRaiseTierOn = (mod, item) => tierOrder.indexOf(mod.tier) < tierOrder.length - 1 && tierFitsItem(tierOrder[tierOrder.indexOf(mod.tier) + 1], item),
    itemModLevel = item => Math.max(1, item.itemLevel || 1);

function tierMultiplier(tier) { return tier === "Divine" ? 1.55 : tier === "Exalted" ? 1.25 : tier === "Greater" ? 1 : .8 }

// Each tier's share of a mod's typical value (the middle of min–max at that item level). The bands
// average 0.8 / 1 / 1.25 (Divine 1.55), so tiers are as strong as before on average, but never overlap.
const AFFIX_TIER_BANDS = { Lesser: [.7, .9], Greater: [.9, 1.1], Exalted: [1.1, 1.4], Divine: [1.4, 1.7] };

// Display units per stored unit: percent mods are stored as fractions, decimal mods have one decimal.
const affixUnits = key => affixDefs[key].kind === "percent" ? 100 : affixDefs[key].kind === "decimal" ? 10 : 1;

// Every tier's [low, high] range for a mod at an item level, in display units (whole numbers, whole
// percent, or tenths). Each tier starts above the one below it.
function affixTierRanges(key, level, craftScale = 1) {
    const def = affixDefs[key];
    if (def.tiers) return Object.fromEntries(tierOrder.map(tier => [tier, def.tiers[tier].map(value => Math.max(1, Math.round(value * craftScale)))]));
    const mid = (def.min + def.max) / 2,
        growth = def.kind === "percent" ? 0 : def.growth !== undefined ? level * def.growth : Math.floor(level / 8),
        typical = (mid + growth) * (def.kind === "decimal" ? 10 : 1) * (def.power ?? 1) * craftScale,
        ranges = {};
    let previousHigh = 0;
    tierOrder.forEach(tier => {
        const [from, to] = AFFIX_TIER_BANDS[tier],
            low = Math.max(1, Math.round(typical * from), previousHigh + 1),
            high = Math.max(low, Math.round(typical * to));
        ranges[tier] = [low, high];
        previousHigh = high
    });
    return ranges
}

// A mod's range as text in its own units, e.g. "13–16" or "1.2–1.6".
function affixRangeText(key, level, tier, craftScale = 1) {
    const [low, high] = affixTierRanges(key, level, craftScale)[tier],
        units = affixUnits(key),
        show = value => units === 10 ? (value / 10).toFixed(1) : String(value);
    return low === high ? show(low) : `${show(low)}–${show(high)}`
}

function roundStat(key, value) {
    if (percentStats.includes(key) || affixDefs[key]?.kind === "percent") return Number(value.toFixed(2));
    if (decimalStats.includes(key)) return Number(value.toFixed(1));
    return Math.max(1, Math.round(value))
}

// A mod's value: `quality` (0 = bottom of its tier's range, 1 = top) inside that tier's range.
// craftScale < 1 for mods added at the Crafting Bench (they're a little weaker than dropped ones).
function affixValue(key, quality, level, tier, craftScale = 1) {
    const [low, high] = affixTierRanges(key, level, craftScale)[tier] || affixTierRanges(key, level, craftScale).Lesser;
    return roundStat(key, Math.round(low + clamp(quality, 0, 1) * (high - low)) / affixUnits(key))
}

function scaledAffix(key, level, tierFor = tierForLevel) {
    const tier = tierFor(level),
        quality = Math.random();
    // quality and level are kept so the value can be recalculated (Twisted Mote, Holy Mote, bench upgrades).
    return { key, value: affixValue(key, quality, level, tier), tier, quality, level }
}

// Mods from before tier ranges stored a raw `roll` between min and max: keep where they sat in that
// range as their quality and recalculate them in their tier's range.
function migrateAffixRoll(mod) {
    const def = affixDefs[mod.key];
    if (!def || !tierOrder.includes(mod.tier) || !Number.isFinite(mod.level) || Number.isFinite(mod.quality) || Array.isArray(mod.range)) return;
    mod.quality = Number.isFinite(mod.roll) && def.max > def.min ? clamp((mod.roll - def.min) / (def.max - def.min), 0, 1) : .5;
    delete mod.roll;
    mod.value = affixValue(mod.key, mod.quality, mod.level, mod.tier, mod.craftScale || 1)
}

// Moves a mod to a new tier and recalculates its value for that tier.
function setModTier(mod, tier) {
    if (mod.tier === tier || !tierOrder.includes(tier) || isChaseMod(mod)) return;
    if (mapModDefs[mod.key]) mod.value = mapModValue(mod.key, tier, Number.isFinite(mod.roll) ? mod.roll : .5);
    else if (affixDefs[mod.key] && Number.isFinite(mod.quality) && Number.isFinite(mod.level)) mod.value = affixValue(mod.key, mod.quality, mod.level, tier, mod.craftScale || 1);
    else mod.value = roundStat(mod.key, mod.value * tierMultiplier(tier) / tierMultiplier(mod.tier));
    mod.tier = tier
}

function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = roll(0, i);
        [copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

// Wands, staves, scepters and foci are caster gear: they carry Spell Damage instead of weapon damage.
const casterTypes = ["Wand", "Staff", "Scepter", "Focus"];

function isCasterItem(item) { return casterTypes.includes(item.type) }

// Class affinity: these stats only roll on bases made for one of the listed classes, so Intelligence
// skips maces and Strength skips wands. Bases every class uses (rings, amulets, belts) can roll all of
// them. Mana and Mana Regen can still roll on any weapon, but not on Marauder-only armour or shields.
// Armour skips Witch-only gear (robes, circlets, wraps, slippers, wands, foci...).
const affixClasses = { str: ["marauder"], dex: ["ranger"], int: ["witch"], physical: ["marauder", "ranger"], mana: ["witch", "ranger"], manaRegen: ["witch", "ranger"], armour: ["marauder", "ranger"] };

function fitsClassAffinity(key, item) {
    const classes = affixClasses[key],
        baseClasses = equipmentBases[item.slot]?.find(def => def.name === item.baseName)?.classes;
    if (!classes || !baseClasses) return true;
    if ((key === "mana" || key === "manaRegen") && item.slot === "weapon") return true;
    return baseClasses.some(classKey => classes.includes(classKey))
}

// The same mod, or two mods of one affix `group` (an item holds one of each group).
const sameAffixGroup = (a, b) => a === b || Boolean(affixDefs[a]?.group && affixDefs[a].group === affixDefs[b]?.group);

// Witch Energy Shield shields roll spell mods like foci.
const hasCasterMods = item => Boolean(equipmentBases[item.slot]?.find(def => def.name === item.baseName)?.casterMods);

function canRollAffix(key, item) {
    const { on, rareOnly, group, minLevel } = affixDefs[key];
    if (rareOnly && !craftsAsRare(item)) return false;
    if (minLevel && (item.itemLevel || 0) < minLevel) return false;
    if (group && item.mods.some(mod => mod.key !== key && affixDefs[mod.key]?.group === group)) return false;
    if (on === "reservation") return ["amulet", "heirloom"].includes(item.slot) && player?.classKey === "witch";
    if ((item.slot === "heirloom") !== (on === "jewel")) return false;
    if (!fitsClassAffinity(key, item)) return false;
    if (on === "attack") return ["ring", "amulet"].includes(item.slot) || item.type === "Quiver" || (item.slot === "gloves" && item.type !== "Wraps") || (item.slot === "weapon" && !isCasterItem(item));
    if (on === "spellFlat") return ["ring", "amulet"].includes(item.slot) || isCasterItem(item) || hasCasterMods(item);
    if (on === "caster") return isCasterItem(item) || hasCasterMods(item);
    if (on === "defence") return ["armor", "helmet", "gloves", "boots", "belt"].includes(item.slot) || item.type === "Shield";
    if (on === "es") return item.base.some(mod => mod.key === "energyShield") || (ACCESSORY_SLOTS.includes(item.slot) && player?.classKey === "witch");
    if (on === "crit") return ["weapon", "offhand", "helmet", "gloves", "ring", "amulet"].includes(item.slot);
    if (on === "shield") return item.type === "Shield";
    if (on === "gloves") return item.slot === "gloves";
    if (on === "damageGear") return ["weapon", "ring", "amulet", "gloves"].includes(item.slot) || ["Quiver", "Focus"].includes(item.type) || hasCasterMods(item);
    if (on === "critMultiGear") return ["weapon", "amulet"].includes(item.slot) || item.type === "Quiver";
    if (on === "casterWeapon") return item.slot === "weapon" && isCasterItem(item);
    if (on === "heavyArmour") return item.slot === "armor" && item.type === "Heavy Armor";
    if (on === "attackGear") return ["ring", "amulet"].includes(item.slot) || item.type === "Quiver" || (item.slot === "gloves" && item.type !== "Wraps");
    if (on === "attackAccessory") return ["ring", "amulet", "belt"].includes(item.slot) || (item.slot === "gloves" && item.type !== "Wraps");
    if (on === "nonWeapon") return item.slot !== "weapon";
    if (on === "martial") return item.slot === "weapon" && !isCasterItem(item);
    if (on === "localDefence") return (["armor", "helmet", "gloves", "boots"].includes(item.slot) || item.type === "Shield") && item.base.some(mod => LOCAL_DEFENCE_KEYS.includes(mod.key));
    if (on === "armour") return item.base.some(mod => mod.key === "armour") || item.slot === "belt";
    if (on === "evasion") return item.base.some(mod => mod.key === "evasion") || (["ring", "amulet", "belt"].includes(item.slot) && player?.classKey === "ranger");
    return true
}

// Rolls `count` different affixes that can appear on `item`, skipping stats the item already has and
// keeping its prefix/suffix limits (it may roll fewer than `count` when a side is full).
// Chase mods join the pool on Rares (or `chase: true`, for an Augmentation Mote turning a Magic item Rare, or a Light Mote);
// the Crafting Bench passes `chase: false`.
// bannedTags: mod tags that can't roll (a Special Craft's ban; re-rolls pass the one they just rolled away).
function rollAffixes(item, count, zoneLevel, { chase = item.rarity === "Rare", chaseWeight = 1, tierFor = tierForLevel, bannedTags = bannedModTags(item) } = {}) {
    if (isMapItem(item)) return rollMapMods(item, count);
    const existing = item.mods.map(mod => mod.key),
        normal = Object.keys(affixDefs).filter(key => !existing.includes(key) && canRollAffix(key, item) && !hasBannedTag(affixDefs[key].tags, bannedTags)).map(key => ({ key, weight: affixWeight(key, zoneLevel, item), side: affixDefs[key].side, group: affixDefs[key].group })),
        rare = chase ? Object.entries(chaseModDefs).filter(([key, def]) => !existing.includes(key) && def.slots.includes(item.slot) && !hasBannedTag(def.tags, bannedTags)).map(([key, def]) => ({ key, weight: def.weight * chaseWeight, side: def.side, chase: true })) : [];
    return nameLocalDefence(sidedPicks(item, [...normal, ...rare], count).map(entry => entry.chase ? makeChaseMod(entry.key) : scaledAffix(entry.key, zoneLevel, tierFor)), item)
}

// ----- Prefixes and suffixes -----
// Every gear, chase and map mod is a prefix or a suffix (its def's `side`). Gear holds up to 2 of each,
// maps up to 3. Base stats and enchantments are neither. Items made before this rule keep their mods,
// even past a limit, but can't gain another mod on a full side.
const maxSideMods = item => isMapItem(item) ? 3 : 2;

function modSide(mod) {
    if (specialCraftDef(mod)) return specialCraftDef(mod).side;
    if (!mod || !tierOrder.includes(mod.tier)) return null;
    return (mapModDefs[mod.key] || chaseModDefs[mod.key] || affixDefs[mod.key])?.side || null
}

// `ignore`: a mod that's about to be replaced (the bench's crafted mod), so its slot counts as open.
function sideHasRoom(item, side, ignore = null) {
    const mods = item.mods.filter(mod => mod !== ignore);
    return mods.length < maxMods(item) && mods.filter(mod => modSide(mod) === side).length < maxSideMods(item)
}

const openSides = item => ["prefix", "suffix"].filter(side => sideHasRoom(item, side));

// Picks up to `count` different entries ({ key, weight, side }) for `item`. Each pick first chooses a side
// (50/50 while both have room and something left to roll), then a mod on that side by weight.
function sidedPicks(item, entries, count) {
    const room = Object.fromEntries(["prefix", "suffix"].map(side => [side, maxSideMods(item) - item.mods.filter(mod => modSide(mod) === side).length])),
        pool = [...entries],
        picks = [];
    let slots = maxMods(item) - item.mods.length;
    while (picks.length < count && slots > 0) {
        const sides = ["prefix", "suffix"].filter(side => room[side] > 0 && pool.some(entry => entry.side === side));
        if (!sides.length) break;
        const side = sides[roll(0, sides.length - 1)],
            [pick] = weightedPicks(pool.filter(entry => entry.side === side), 1);
        pool.splice(pool.indexOf(pick), 1);
        // One mod per group (e.g. Chaos Damage taken as ...).
        if (pick.group) pool.splice(0, pool.length, ...pool.filter(entry => entry.group !== pick.group));
        picks.push(pick);
        room[side] -= 1;
        slots -= 1
    }
    return picks
}

// Prefixes first, then suffixes, then anything without a side; the mods keep their order otherwise.
const sideOrder = mod => ({ prefix: 0, suffix: 1 })[modSide(mod)] ?? 2;
const modsBySide = mods => mods.map((mod, index) => ({ mod, index })).sort((a, b) => sideOrder(a.mod) - sideOrder(b.mod) || a.index - b.index);

// ----- Local defence -----
// "X% increased Armour / Evasion Rating / Energy Shield" raises only the defence this item has as a base stat.
const LOCAL_DEFENCE_KEYS = ["armour", "evasion", "energyShield"],
    localDefenceNames = { armour: "Armour", evasion: "Evasion Rating", energyShield: "Energy Shield" };

// Witch shield uniques add their own increased Energy Shield (localEsIncreased).
const localDefenceIncrease = item => item.mods.reduce((sum, mod) => sum + (mod.key === "localDefencePct" ? mod.value : 0), 0) + (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localEsIncreased ? uniqueEffectValue(item, "localEsIncreased") : 0) + (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localDefenceIncreased ? uniqueEffectValue(item, "localDefenceIncreased") : 0);

// Local Spell Damage: a caster weapon's "% increased Spell Damage on this weapon" mods added up.
const localSpellIncrease = item => item.slot === "weapon" ? item.mods.reduce((sum, mod) => sum + (mod.key === "localSpellPct" ? mod.value : 0), 0) : 0;

// Flat Armour / Evasion / Energy Shield mods on an item with that defence as a base stat are local: they add to
// that base before its increases.
const isLocalFlatMod = (item, mod) => mod.tier !== "Base" && LOCAL_DEFENCE_KEYS.includes(mod.key) && item.base.some(base => base.key === mod.key);

// A base stat's value after the item's local flat mods and local defence (or a caster weapon's local Spell Damage)
// increase. `boost` scales the local flat mods (Depths set bonus).
function localDefenceValue(item, mod, boost = 1) {
    if (mod.tier !== "Base") return mod.value;
    const flat = LOCAL_DEFENCE_KEYS.includes(mod.key) ? item.mods.reduce((sum, other) => sum + (other.key === mod.key ? other.value * boost : 0), 0) : 0,
        increase = LOCAL_DEFENCE_KEYS.includes(mod.key) ? localDefenceIncrease(item) : mod.key === "spellDamage" ? localSpellIncrease(item) : 0;
    return flat || increase ? Math.round((mod.value + flat) * (1 + increase)) : mod.value
}

// The defence named on a local defence mod, e.g. "Energy Shield" on a robe.
// Hybrid bases (Light Armor) name both of their defences.
const localDefenceName = item => item.base.filter(mod => LOCAL_DEFENCE_KEYS.includes(mod.key)).map(mod => localDefenceNames[mod.key]).join(" and ") || "Defences";

// Records which defence a new local defence mod raises, for its text.
function nameLocalDefence(mods, item) {
    mods.forEach(mod => { if (mod.key === "localDefencePct") mod.defence = localDefenceName(item) });
    return mods
}

// Base Armour grows 37% of its starting value per item level (Evasion grows 40%; pass `growth`).
function baseArmourAtLevel(armour, zoneLevel, growth = .37) { return Math.round(armour * (1 + growth * zoneLevel)) }

// Bases for the player's class drop normally; other classes' bases drop OFF_CLASS_DROP_WEIGHT as often.
// A base's own dropWeight (default 1) scales that further (Rangers find daggers and claws less often).
const OFF_CLASS_DROP_WEIGHT = .1;

function pickBase(slot, zoneLevel) {
    const bases = equipmentBases[slot].filter(def => (def.level ?? 1) <= zoneLevel),
        weights = bases.map(def => (def.dropWeight ?? 1) * (!player || def.classes.includes(player.classKey) ? 1 : OFF_CLASS_DROP_WEIGHT));
    let pick = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
    return bases.find((def, i) => (pick -= weights[i]) < 0) || bases[bases.length - 1]
}

// A base stat given as [min, max] rolls within that range; percentages (Item Rarity) roll in whole percents.
function rollBaseValue(key, value) {
    if (!Array.isArray(value)) return value;
    return enchantDefs[key] ? roll(Math.round(value[0] * 100), Math.round(value[1] * 100)) / 100 : roll(value[0], value[1])
}

// Base Armour / Evasion / Energy Shield roll up to BASE_DEFENCE_SPREAD either side of the base's listed value.
const BASE_DEFENCE_SPREAD = .2;

// One base stat at an item level. A stat with a range records where it rolled in it (`percentile`, 0–100);
// an item's defences share one roll (`defenceRoll`).
function rollBaseStat(key, value, level, hands, unique = false, defenceRoll = Math.random()) {
    let rolled = value, percentile = null;
    if (Array.isArray(value)) {
        rolled = rollBaseValue(key, value);
        percentile = value[1] > value[0] ? (rolled - value[0]) / (value[1] - value[0]) : 1
    } else if (LOCAL_DEFENCE_KEYS.includes(key) && value > 0) {
        rolled = value * (1 + BASE_DEFENCE_SPREAD * (2 * defenceRoll - 1));
        percentile = defenceRoll
    }
    const mod = affix(key, scaleBaseStat(key, rolled, level, hands, unique), "Base");
    if (percentile !== null) mod.percentile = Math.round(percentile * 100);
    return mod
}

function makeItem(slot, rarity = "Normal", zoneLevel = 1, forcedBaseName = null, chaseWeight = 1, tierFor = tierForLevel) {
    const definition = (forcedBaseName && equipmentBases[slot].find(def => def.name === forcedBaseName)) || pickBase(slot, zoneLevel);
    
    const base = [], defenceRoll = Math.random();
    for (let key in definition) {
        if (definition.hasOwnProperty(key) && !["name", "type", "classes", "hands", "dropWeight", "level", "favours", "casterMods", "requires"].includes(key)) {
            const mod = rollBaseStat(key, definition[key], zoneLevel, definition.hands, false, defenceRoll);

            if (mod.value !== undefined) {
                base.push(mod);
            }
        }
    }

    // Jewels always grant something: they drop Magic at least.
    if (slot === "heirloom" && rarity === "Normal") rarity = "Magic";
    const item = { 
        id: itemId++, 
        slot, 
        rarity, 
        baseName: definition.name, 
        type: definition.type || "Item", 
        hands: definition.hands || 1, 
        base, 
        mods: [], 
        corrupted: false,
        itemLevel: zoneLevel
    };

    if (rarity === "Magic") item.mods = rollAffixes(item, 1, zoneLevel, { tierFor });
    if (rarity === "Rare") item.mods = rollAffixes(item, roll(3, 4), zoneLevel, { chaseWeight, tierFor });
    
    item.name = buildItemName(item);
    return item;
}

function randomGearSlot(slots = GEAR_SLOTS) {
    const total = slots.reduce((sum, slot) => sum + gearSlotWeights[slot], 0);
    let pick = Math.random() * total;
    return slots.find(slot => (pick -= gearSlotWeights[slot]) < 0) || slots[0]
}

// A base stat's value on an item of this level (normal and unique bases grow the same way).
// Normal weapon bases grow WEAPON_BASE_GROWTH of their base damage per item level, so a higher-level
// base keeps its lead at every item level. Uniques keep their own flat growth (`unique`).
const WEAPON_BASE_GROWTH = .1;

// Base Life grows this much per item level. Most Life comes from the Life mod instead (its `growth`).
const BASE_LIFE_PER_LEVEL = 1.5;

function scaleBaseStat(key, value, zoneLevel, hands = 1, unique = false) {
    if ((key === "damage" || key === "spellDamage") && !unique) return Math.round(value * (1 + WEAPON_BASE_GROWTH * zoneLevel));
    if (key === "damage") return value + zoneLevel * (hands === 2 ? 2 : 1);
    if (key === "spellDamage") return value + Math.round(zoneLevel * 1.5 * (hands === 2 ? 2 : 1));
    if (key === "life") return value + Math.round(zoneLevel * BASE_LIFE_PER_LEVEL);
    if (key === "mana") return value + Math.floor(zoneLevel / 3);
    if (key === "crit") return value + Math.floor(zoneLevel / 25);
    if (key === "block") return value + Math.floor(zoneLevel / 8);
    if (key === "armour") return baseArmourAtLevel(value, zoneLevel);
    if (key === "energyShield") return Math.round(value * (1 + .4 * zoneLevel));
    if (key === "evasion") return baseArmourAtLevel(value, zoneLevel, .4);
    if (key === "regen") return roundStat(key, value + zoneLevel * .05);
    if (key === "manaRegen") return roundStat(key, value + zoneLevel * .02);
    return value
}

// Picks a unique for the current class (any class with anyClass) by tier weight (tier 0 is very rare outside maps),
// among those whose level the item level reaches. minTier / maxTier limit its tier; slots limits it to those item slots;
// weight(tier) overrides the tier odds; slotWeight(slot) multiplies a slot's odds. Unique jewels are HEIRLOOM_UNIQUE_WEIGHT as likely as other uniques, chase Heirlooms CHASE_HEIRLOOM_WEIGHT.
// Map uniques (legendary: inMap) can instead be a Legendary Unique, LEGENDARY_UNIQUE_CHANCE each; nothing else rolls them.
function makeUnique(itemLevel = player.level, inMap = Boolean(player?.mapRun), { minTier = 0, maxTier = 9, slots = null, tierFor = tierForLevel, weight = tier => uniqueTierWeight(tier, inMap), anyClass = false, slotWeight = () => 1, legendary = inMap } = {}) {
    const legendaries = legendary ? Object.keys(uniqueDefs).filter(key => uniqueDefs[key].legendary && (!slots || slots.includes(uniqueDefs[key].slot))) : [];
    if (legendaries.length && Math.random() < LEGENDARY_UNIQUE_CHANCE * legendaries.length) return buildUnique(legendaries[roll(0, legendaries.length - 1)], itemLevel, tierFor);
    const choices = Object.entries(uniqueDefs).filter(([, def]) => !def.depths && !def.legendary && (anyClass || def.classes.includes(player.classKey)) && def.tier >= minTier && def.tier <= maxTier && (def.level ?? 1) <= itemLevel && (!slots || slots.includes(def.slot))),
        uniqueWeight = def => weight(def.tier) * slotWeight(def.slot) * (def.chase ? CHASE_HEIRLOOM_WEIGHT : def.slot === "heirloom" ? HEIRLOOM_UNIQUE_WEIGHT : 1),
        total = choices.reduce((sum, [, def]) => sum + uniqueWeight(def), 0);
    let pick = Math.random() * total;
    const [key] = choices.find(([, entry]) => (pick -= uniqueWeight(entry)) < 0) || choices[choices.length - 1];
    return buildUnique(key, itemLevel, tierFor)
}

// One copy of the unique `key`. Craftable uniques (Labyrinth Depths) roll their random mods like a Rare's.
function buildUnique(key, itemLevel = player.level, tierFor = tierForLevel) {
    const def = uniqueDefs[key],
        level = clamp(itemLevel, 1, mapItemLevel(MAX_MAP_TIER)),
        item = { id: itemId++, slot: def.slot, rarity: "Unique", uniqueKey: key, name: def.name, baseName: def.baseName, type: def.type, hands: def.hands || 1, corrupted: false, flavor: def.flavor, itemLevel: level };
    item.base = rollUniqueBase(def, level, item.hands);
    item.mods = [];
    item.mods = def.craftable ? rollAffixes(item, rareModCount(item), level, { chase: false, tierFor }) : shuffle(uniqueModPool(def)).slice(0, def.mods ?? 2).map(stat => scaledAffix(stat, level, tierFor));
    if (!def.craftable && def.mods !== 0) item.mods.push(...shuffle(uniqueDefenceStats(def, item.mods)).slice(0, UNIQUE_DEFENCE_MODS[def.tier] || 0).map(stat => scaledAffix(stat, level, tierFor)));
    rollUniqueEffects(item, def);
    return item
}

// Uniques of the weaker tiers also roll defence mods from their pool (Life, Energy Shield, Armour, Evasion,
// resistances, Block), so their defences stand next to a Rare's. Weapons and Heirlooms have none in their pools.
const UNIQUE_DEFENCE_MODS = { 5: 1, 6: 1, 7: 2, 8: 2, 9: 2 },
    UNIQUE_DEFENCE_STATS = ["life", "energyShield", "armour", "evasion", "block", "fireRes", "coldRes", "lightningRes", "chaosRes", "elementalRes"];
const uniqueDefenceStats = (def, rolled) => def.slot === "weapon" ? [] : uniqueModPool(def).filter(stat => UNIQUE_DEFENCE_STATS.includes(stat) && !rolled.some(mod => mod.key === stat));

// Craftable uniques take a Rare's crafting (their unique effect never changes).
const craftsAsRare = item => item?.rarity === "Rare" || (item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.craftable));

// The stats a unique's random mods roll from. Heavy Armour uniques can also roll increased Physical
// Damage Reduction (unless noPhysReduction); poolExclude leaves stats out.
const uniqueModPool = def => def.pool ? [...uniquePools[def.pool], ...(def.type === "Heavy Armor" && !def.noPhysReduction ? ["physReduction"] : [])].filter(stat => !def.poolExclude?.includes(stat)) : [];

// A unique's base stats (its base type's implicit for jewellery); [min, max] values roll like normal bases.
// It also gets its named base's Life, Physical Damage taken and weapon implicit when its own base leaves them out.
const UNIQUE_INHERITED_BASE_STATS = ["life", "physTaken"],
    UNIQUE_INHERITED_WEAPON_STATS = ["crit", "speed", "physical", "lifeOnKill", "spell", "castSpeed", "elemental"];

function uniqueBaseStats(def) {
    const named = equipmentBases[def.slot]?.find(base => base.name === def.baseName),
        inherited = [...UNIQUE_INHERITED_BASE_STATS, ...(def.slot === "weapon" ? UNIQUE_INHERITED_WEAPON_STATS : [])];
    return { ...Object.fromEntries(inherited.filter(stat => named && stat in named).map(stat => [stat, named[stat]])), ...def.base }
}

function rollUniqueBase(def, level, hands) {
    const defenceRoll = Math.random();
    return Object.entries(uniqueBaseStats(def)).map(([stat, value]) => rollBaseStat(stat, value, level, hands, true, defenceRoll))
}

// ----- Unique effect rolls -----
// A [min, max] effect rolls once per item and is stored in item.uniqueRolls. Whole-number ranges roll
// whole numbers; fractions roll in steps of 0.01 (1%), or 0.001 when the range needs it (1.5%).
const rangedUniqueEffects = def => Object.keys(def.effect).filter(key => Array.isArray(def.effect[key]));

function uniqueRollStep([min, max]) {
    const decimals = value => (String(value).split(".")[1] || "").length;
    if (Number.isInteger(min) && Number.isInteger(max)) return 1;
    return Math.max(decimals(min), decimals(max)) > 2 ? .001 : .01
}

// high = biased to the top of the range (the better of two rolls), for Borrowed Infusion.
function rollUniqueValue(range, high = false) {
    const [min, max] = range,
        step = uniqueRollStep(range),
        luck = high ? Math.max(Math.random(), Math.random()) : Math.random();
    return Number((min + Math.round(luck * (max - min) / step) * step).toFixed(3))
}

function rollUniqueEffects(item, def = uniqueDefs[item.uniqueKey]) {
    const keys = rangedUniqueEffects(def);
    if (keys.length) item.uniqueRolls = Object.fromEntries(keys.map(key => [key, rollUniqueValue(def.effect[key])]));
    else delete item.uniqueRolls
}

// One effect's value on this item: its roll (kept inside the range), or the fixed value.
function uniqueEffectValue(item, key, def = uniqueDefs[item.uniqueKey]) {
    const value = def.effect[key];
    if (!Array.isArray(value)) return value;
    const rolled = Number(item.uniqueRolls?.[key]);
    return Number.isFinite(rolled) ? clamp(rolled, value[0], value[1]) : value[1]
}

// A unique's effect lines for this item, with each rolled value followed by its range: "+72(60–80)%".
function uniqueEffectLines(item) {
    const def = item.rarity === "Unique" && uniqueDefs[item.uniqueKey];
    if (!def) return [];
    const show = (value, mode) => {
        const shown = mode === "%" ? value * 100 : mode === "%more" ? (value - 1) * 100 : mode === "%less" ? (1 - value) * 100 : value;
        return String(Number(shown.toFixed(1)))
    };
    return [...def.text, ...(def.setText || []).map(line => `With another Depths Unique: ${line}`)].map(line => line.replace(/\{(\w+)(%more|%less|%)?\}/g, (match, key, mode) => {
        const range = def.effect[key];
        if (range === undefined) return match;
        const value = show(uniqueEffectValue(item, key, def), mode);
        if (!Array.isArray(range)) return value;
        const [low, high] = range.map(end => Number(show(end, mode))).sort((a, b) => a - b);
        return low === high ? value : `${value}(${low}–${high})`
    }))
}

// The "(min–max)" range on a Unique's effect line shows only while Alt is held.
const altRanges = html => html.replace(/\((-?[\d.]+–-?[\d.]+)\)/g, `<span class="alt-show">($1)</span>`);

// Total of one unique effect across worn gear (1 for multiplier effects when none is worn).
function uniqueStat(key) {
    const value = getGearStats().unique[key];
    return value ?? (MULTIPLIER_EFFECTS.includes(key) ? 1 : 0)
}

// Elemental Skills deal only Fire, Cold and Lightning damage (a fully converted Physical skill counts).
const isElementalSkill = skill => Object.keys(damageSplit(skill)).every(element => ["Fire", "Cold", "Lightning"].includes(element));

// ----- Timed buffs -----
// player.buffs: [{ key, remaining (seconds of combat) }]. Laak's Logic stacks are separate entries
// keyed "hh:<monster mod>"; other buffs refresh instead of stacking.
function addBuff(key, seconds, stack = false) {
    const existing = !stack && player.buffs.find(buff => buff.key === key);
    if (existing) existing.remaining = Math.max(existing.remaining, seconds);
    else player.buffs.push({ key, remaining: seconds })
}

function buffStacks(key) {
    let count = 0;
    for (const buff of player.buffs) if (buff.key === key) count++;
    return count
}

const hhStacks = key => buffStacks(`hh:${key}`);

function tickBuffs() {
    if (!player.buffs.length) return;
    player.buffs.forEach(buff => buff.remaining--);
    player.buffs = player.buffs.filter(buff => buff.remaining > 0)
}

// Laak's Logic: "more" damage from stolen Brutal / elemental mods.
function hhDamageMore() {
    if (!player.buffs.length) return 1;
    return 1.2 ** hhStacks("brutal") * 1.08 ** (hhStacks("fireborn") + hhStacks("frostborn") + hhStacks("stormborn"))
}

// ----- Energy Shield -----
// A second pool in front of Life. Chaos damage skips it. It recharges ENERGY_SHIELD_RECHARGE of its
// maximum each second, or ENERGY_SHIELD_FAST_RECHARGE after a second without being hit.
const ENERGY_SHIELD_RECHARGE = .08,
    ENERGY_SHIELD_FAST_RECHARGE = .15,
    CI_ES_RECHARGE_MORE = 1.5; // Chaos Inoculation: 50% faster recharge while being hit

function esRechargeWhileHit() { return ENERGY_SHIELD_RECHARGE * (hasChaosInoculation() ? CI_ES_RECHARGE_MORE : 1) }

// Grimrot Methods: flat Life from the passive tree becomes flat Energy Shield, and its % increased Life
// becomes faster Energy Shield recharge (esRechargeFaster).
const treeLifeToEs = () => uniqueStat("treeLifeToEs") > 0;

function esRechargeFaster() { return (treeLifeToEs() ? getPassiveStats().lifePct : 0) + getGearStats().esRecharge + auraStat("esRecharge") }

// Share of maximum Energy Shield recovered per second (gameTick): recharge plus the Cult's
// regeneration. Drowned Warden's Shield reads it unhit and adds esRegenIncreased (with another Depths Unique).
function esRecoveryRate(hit = false) {
    // Void Shell: no recharge (the Cult's regeneration still works).
    // Raise Army reserving from Energy Shield (Eldritch Battery) makes it recharge half as fast.
    const recharge = getReservation().es > 0 ? MINION_ES_RESERVED_RECHARGE : 1;
    return ((hit ? esRechargeWhileHit() : ENERGY_SHIELD_FAST_RECHARGE) * recharge * (brillianceRank("brl_eldritchBattery") ? 1.2 : 1) * (1 + esRechargeFaster()) * (1 - uniqueStat("esRechargeSlow")) * (1 - mapModTotal("playerEsRecharge") / 100) + player.town.cult * townUpgrades.cult.esRegenPct) * (1 + uniqueStat("esRegenIncreased"))
}

// Energy Shield: gear + passives, increased by 1% for every INT_PER_ES_PERCENT Intelligence.
const INT_PER_ES_PERCENT = 5;
// Mind Ascendant: Intelligence grants no Energy Shield.
const intelligenceEsPct = () => getPassiveStats().mindAscendant ? 0 : Math.floor(getAttribute("int") / INT_PER_ES_PERCENT) / 100;

// Passives and Milestones add to the increase. Brilliance: Undying Vessel adds unreserved Mana as flat Energy
// Shield; Void Shell and Eternal Ward are more; Phantom Edge ignores gear Energy Shield; Glass Cannon is less.
// Maximum Energy Shield before Raise Army's reservation (getMaxEs is what's left).
function getTotalEs() {
    const gearEs = getGearStats().energyShield,
        // Undying Vessel reads Mana minus what Raise Army and your aura reserve, so it never loops through Eldritch Battery.
        vessel = brillianceRank("brl_undyingVessel") ? Math.floor(getTotalMana() * Math.max(0, 1 - minionReservePct() - auraManaPct()) * brillianceValue("brl_undyingVessel", "share")) : 0,
        more = (1 + brillianceValue("brl_voidShell", "more")) * (1 + brillianceValue("brl_eternalWard", "more")) * (1 - getPassiveStats().lessLifeEs);
    const increased = intelligenceEsPct() - brillianceValue("brl_boneCommander", "es") + getGearStats().globalDefences / 100 + getGearStats().esPct + uniqueStat("esIncreased") + getPassiveStats().energyShieldPct + milestoneBonus() + runeStat("esPct");
    return Math.max(0, Math.floor((gearEs + getPassiveStats().energyShield + uniqueStat("esFlat") + (treeLifeToEs() ? getPassiveStats().life : 0)) * (1 + increased) * uniqueStat("esMore") * (1 + auraStat("esMore")) * more * (1 - mapModTotal("playerEs") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()) + vessel)
}

function getMaxEs() { return Math.max(0, getTotalEs() - getReservation().es) }

// Most Life you can heal to (Glutton's Maw caps it; with Blood Magic your aura reserves part of it).
function getLifeCap() { return Math.max(1, Math.floor(getMaxHp() * (uniqueStat("lifeCap") || 1) * (1 - auraLifePct()))) }

// ----- Magic and Rare monsters -----
function rareMonsterName() { return `${rareNameStarts[roll(0, rareNameStarts.length - 1)]}${rareNameEnds[roll(0, rareNameEnds.length - 1)]}` }

function rollMonsterRarity() {
    if (uniqueMapEffect("allRare")) return "Rare";
    const run = player.mapRun,
        boost = uniqueMapEffect("monsterRarity") || 1,
        rare = player.level < RARE_MONSTER_MIN_LEVEL ? 0 : (run ? MONSTER_RARITY_CHANCE.mapRare + MONSTER_RARITY_CHANCE.mapRarePerTier * run.tier : MONSTER_RARITY_CHANCE.rare) * boost * (tomeEffect("rareMonsters") || 1),
        magic = (run ? MONSTER_RARITY_CHANCE.mapMagic : MONSTER_RARITY_CHANCE.magic) * boost,
        chance = Math.random();
    return chance < rare ? "Rare" : chance < rare + magic ? "Magic" : "Normal"
}

// Gives a new monster its rarity and mods, then applies enemy bonuses from your uniques.
function finishEnemy(foe) {
    foe.rarity = "Normal";
    // Labyrinth Depths: Laak brings preset mods; a Vault's last monster is always Rare (forceRarity).
    foe.mods = foe.presetMods || [];
    foe.status = {};
    foe.dots = [];
    if (!foe.boss && !foe.echo) {
        const rarity = foe.forceRarity || rollMonsterRarity();
        if (rarity !== "Normal") {
            const reward = monsterRarityRewards[rarity],
                mods = shuffle(Object.keys(monsterModDefs)).slice(0, rarity === "Magic" ? roll(1, 2) : roll(3, 4) + (foe.herald ? 2 : 0));
            let life = reward.life,
                damage = reward.damage;
            mods.forEach(key => {
                life *= 1 + (monsterModDefs[key].life || 0);
                damage *= 1 + (monsterModDefs[key].damage || 0);
                foe.crit += monsterModDefs[key].crit || 0
            });
            foe.maxHp = Math.floor(foe.maxHp * life);
            foe.damage = Math.floor(foe.damage * damage);
            foe.rarity = rarity;
            foe.mods = mods;
            foe.baseName = foe.name;
            foe.name = rarity === "Magic" ? `${monsterModDefs[mods[0]].name} ${foe.name}` : `${foe.herald ? "Herald " : foe.ambush ? "Treasure Guard " : ""}${rareMonsterName()}`
        }
    }
    foe.maxHp = Math.floor(foe.maxHp * (1 + uniqueStat("enemyLife")) * tormentMonsterPower(foe.level));
    foe.damage = Math.floor(foe.damage * (1 + uniqueStat("enemyDamage")) * tormentMonsterPower(foe.level));
    foe.hp = foe.maxHp;
    // The pack size comes from its Life, not a new random roll, so seeded sim runs stay the same.
    if (!foe.boss && !foe.echo) {
        foe.packSize = PACK_MIN + foe.maxHp % (PACK_MAX - PACK_MIN + 1);
        foe.name = foe.rarity === "Rare" ? `${foe.name}'s Pack` : `${foe.name} Pack`
    }
    return foe
}

// Life of each pack member: damage lands on the front member and spills into the next.
// This decides how many members are standing for Area and Chain hits (packTargets).
function packMemberLife(foe) {
    const size = foe.packSize || 1,
        share = foe.maxHp / size,
        lost = foe.maxHp - foe.hp;
    return Array.from({ length: size }, (_, i) => clamp(share - (lost - i * share), 0, share))
}

// The pack's bars as shown (display only). Area and Chain hits spread over the members they strike
// (spreadPackHit stores them in foe.packBars); every other change to the pack's Life (single-target hits,
// damage over time, regeneration) lands front-first, so the bars always add up to its Life.
function packBarLife(foe) {
    const size = foe.packSize || 1,
        share = foe.maxHp / size;
    if (!Array.isArray(foe.packBars) || foe.packBars.length !== size) return packMemberLife(foe);
    const bars = [...foe.packBars];
    let diff = bars.reduce((sum, life) => sum + life, 0) - foe.hp;
    // Healing tops up standing members before it brings back a slain one.
    const order = bars.map((life, i) => i).sort((a, b) => diff < 0 ? (bars[a] <= 0) - (bars[b] <= 0) || a - b : a - b);
    for (const i of order) {
        if (Math.abs(diff) <= 1e-6) break;
        const change = diff > 0 ? Math.min(diff, bars[i]) : Math.max(diff, bars[i] - share);
        bars[i] -= change;
        diff -= change
    }
    return bars
}

// An Area or Chain hit on the bars: the front standing member takes `main`, the next `struck - 1`
// standing members take `splash` each, and damage past a member's Life spills into the next one.
function spreadPackHit(foe, main, splash, struck) {
    const bars = packBarLife(foe);
    let carry = 0;
    bars.map((life, i) => i).filter(i => bars[i] > 0).forEach((i, n) => {
        const dealt = carry + (n === 0 ? main : n < struck ? splash : 0);
        carry = Math.max(0, dealt - bars[i]);
        bars[i] = Math.max(0, bars[i] - dealt)
    });
    foe.packBars = bars
}

const enemyHasMod = key => Boolean(enemy?.mods?.includes(key));

// Extra elemental damage from Fireborn / Frostborn / Stormborn monsters (25% of the hit each).
// recapParts (optional): each extra part is added for the Killing Blow Summary.
function monsterExtraElementalDamage(raw, recapParts = null) {
    return (enemy?.mods || []).filter(key => monsterModDefs[key].element).reduce((sum, key) => {
        const extra = raw * .25, type = monsterModDefs[key].element, mult = getHitMultiplier(type, extra);
        recapParts?.push({ type, pre: extra, mult });
        return sum + Math.round(extra * mult)
    }, 0)
}

function buffSummary() {
    const counts = {};
    player.buffs.forEach(buff => { counts[buff.key] = counts[buff.key] || { stacks: 0, remaining: 0 }; counts[buff.key].stacks++; counts[buff.key].remaining = Math.max(counts[buff.key].remaining, buff.remaining) });
    const heartstone = (player.heartstone || []).reduce((sum, part) => sum + part.perSecond * part.seconds, 0);
    const names = { adrenaline: "Adrenaline", brokenFaith: "Broken Faith", frenzy: "Frenzy charges", endurance: "Endurance charges", power: "Power charges", knell: "Tolls", shockedKills: "Shocked kills", overloadShock: "Shocked", felineGrace: "Feline Grace", bloodImmune: "Blood Immunity", fortify: "Fortify", elementalOverload: "Elemental Overload", momentum: "Momentum" };
    return Object.entries(counts).map(([key, info]) => {
        const name = key.startsWith("hh:") ? `${monsterModDefs[key.slice(3)].name} (stolen)` : names[key] || key;
        return { text: `${name}${info.stacks > 1 ? ` ×${info.stacks}` : ""} ${Math.ceil(info.remaining)}s`, title: buffTooltip(key) }
    }).concat(heartstone >= 1 ? [{ text: `Heartstone ${formatBig(Math.round(heartstone))} Life`, title: "Damage from Hits still to be taken (Dran's Heartstone). Kills remove part of it." }] : [])
}

// Hover text for every entry in the Buffs list. Any new buff needs a line here.
function buffTooltip(key) {
    if (key.startsWith("hh:")) return `Stolen from a Rare monster (Laak's Logic): ${monsterModDefs[key.slice(3)].hh}.`;
    return {
        adrenaline: "Adrenaline: 20% increased Attack Speed, 5% increased Life Regeneration.",
        brokenFaith: `Broken Faith: ${Math.round(uniqueStat("brokenFaith") * 100)}% increased Chaos Damage.`,
        knell: `Each Toll: ${Math.round(KNELL_SPEED * 100)}% increased Attack and Cast Speed (up to ${KNELL_MAX}).`,
        shockedKills: `Each Shocked kill: adds 1 to 15 Lightning Damage (up to ${SHOCKED_KILL_MAX}).`,
        overloadShock: `You are Shocked: you take ${Math.round(SHOCK_EFFECT * 100)}% more Damage from Hits.`,
        felineGrace: "Feline Grace: 100% increased Evasion Rating.",
        bloodImmune: "Blood Immunity: immune to monster attacks.",
        fortify: `Fortify: ${Math.round(Math.min(FORTIFY_LESS_CAP, FORTIFY_LESS * fortifyEffect()))}% less Damage taken from Hits. Marauder Melee hits without a shield grant it for ${FORTIFY_DURATION} seconds; with a shield, his Blocks do.`,
        momentum: `Momentum: ${Math.round((skills.whirlingBlades.effects.momentum.speed) * 100)}% increased Attack Speed with Whirling Blades. Each kill grants it for ${skills.whirlingBlades.effects.momentum.duration} seconds.`,
        elementalOverload: `Elemental Overload: ${Math.round(getPassiveStats().elementalOverload * 100)}% more Fire, Cold and Lightning Damage. Your Critical Strikes grant it for ${OVERLOAD_SECONDS} seconds.`
    }[key] || chargeTooltip(key)
}

// Hover text for a charge: what each one gives (and the Brilliance node that keeps it at maximum).
function chargeTooltip(key) {
    const base = {
        endurance: `${ENDURANCE_PHYS_REDUCTION}% less Physical Damage taken from Hits, +${ENDURANCE_RES}% to all Elemental Resistances`,
        frenzy: `${FRENZY_SPEED}% increased Attack Speed, ${FRENZY_EVASION}% increased Evasion Rating`,
        power: `${POWER_SPEED}% increased Cast Speed, +${POWER_CRIT}% Critical Strike Chance`
    }[key];
    if (!base) return "";
    const name = key[0].toUpperCase() + key.slice(1),
        node = { endurance: "brl_chargemaster", frenzy: "brl_frenzied", power: "brl_inklingsOfPower" }[key];
    return `Each ${name} Charge: ${base}, ${CHARGE_DAMAGE}% increased Damage.${brillianceRank(node) ? ` ${getBrillianceNodes()[node].title}: you always have the maximum.` : ""}`
}

// Hover text for the ailments your hits inflict (Shock, Ignite, Poison...), as named on item cards.
function ailmentTooltip(key) {
    return {
        shock: `Shocked: takes ${Math.round(shockEffect() * 100)}% more damage.`,
        chill: `Chilled: deals ${Math.round(CHILL_EFFECT * 100)}% less damage.`,
        freeze: "Frozen: can't attack until it thaws.",
        petrify: "Petrified: turned to stone, it can't attack until it wears off.",
        stun: `Stunned: can't attack. It can't be Stunned again for ${STUN_IMMUNITY}s afterwards (bosses ${BOSS_STUN_IMMUNITY}s, and Stuns on them last half as long).`,
        stagger: "Staggered: loses its next attack.",
        ignite: "Ignited (Burning): takes Fire damage over time. Only the strongest Ignite burns unless your Ignites stack.",
        poison: "Poisoned: takes Chaos damage over time. Poisons stack without limit.",
        bleed: "Bleeding: takes Physical damage over time. Bleeds stack up to a limit.",
        drain: "Drained: takes Chaos damage over time.",
        wither: "Withered: takes 5% more damage per stack.",
        rend: "Rended: takes 6% more Physical damage per stack.",
        aftershock: "Aftershock: part of the hit erupts again as Physical damage a few seconds later."
    }[key] || ""
}

// Effect names in item text get a dotted underline and their hover text: buffs say what buffTooltip says in the
// Buffs list, ailments what ailmentTooltip says. A new effect needs its words here and a line in one of the two.
const EFFECT_TERMS = {
    shock: "Shock(?:s|ed)?", chill: "Chill(?:s|ed)?", freeze: "Freez(?:e|es)|Frozen", petrify: "Petrify", stun: "Stun(?:s|ned)?", stagger: "Stagger(?:s|ed)?",
    ignite: "Ignite(?:s|d)?|Burning", poison: "Poison(?:s|ed)?", bleed: "Bleed(?:s|ing)?", drain: "Drain(?:s|ed)?", wither: "Wither(?:s|ed)?", rend: "Rend(?:s|ed)?", aftershock: "Aftershocks?",
    adrenaline: "Adrenaline", knell: "Tolls?", frenzy: "Frenzy Charges?", endurance: "Endurance Charges?", power: "Power Charges?", felineGrace: "Feline Grace", bloodImmune: "Blood Immunity", fortify: "Fortify", elementalOverload: "Elemental Overload"
};
// Capitalised words only, and not inside a longer name (Aftershock's "shock", Essence Drain, Bone Rend).
const EFFECT_PATTERN = new RegExp(`(?<![\\w'-]|Essence |Bone )(?:${Object.entries(EFFECT_TERMS).map(([key, words]) => `(?<${key}>${words})`).join("|")})\\b`, "g");
const effectTooltip = key => ailmentTooltip(key) || buffTooltip(key);
// Takes escaped text (or keywordMarkup's output), never raw HTML with attributes that could hold these words.
const effectMarkup = html => html.replace(EFFECT_PATTERN, (word, ...args) => {
    const groups = args.at(-1), tip = effectTooltip(Object.keys(groups).find(key => groups[key]));
    return tip ? `<span class="fx-term" data-tip="${escapeHtml(tip)}">${word}</span>` : word
});

// ----- Map items -----
// Maps are items with slot "map" kept in player.maps (the Map Stash), separate from the gear
// inventory. Their mods are mapModDefs keys; `roll` is where the value sits in its tier's range
// (0–1), so Holy Motes and Twisted Motes can recalculate it.
const isMapItem = item => item?.slot === "map";
// Maps in the stash (Boss Keys don't count toward MAP_STASH_LIMIT).
const mapStashCount = () => player.maps.filter(item => !item.bossKey).length;
const randomBiome = () => Object.keys(labyrinthBiomes)[roll(0, Object.keys(labyrinthBiomes).length - 1)];

// Gear rares carry 3–4 mods (Exalt up to 4); rare maps carry 4–6 (Exalt up to 6).
function maxMods(item) { return isMapItem(item) ? 6 : 4 }

function rareModCount(item) { return isMapItem(item) ? roll(4, 6) : roll(3, 4) }

function mapKillsRequired(tier) { return 45 + 5 * tier }

// Map monsters' Life multiplier for a tier; pass "damage" for their damage multiplier.
function mapMonsterPower(tier, kind = "life") { return 1 + (kind === "damage" ? MAP_TIER_DAMAGE : MAP_TIER_POWER) * (tier - 1) }

function mapItemLevel(tier) { return MAX_LEVEL + 2 * tier }

// Higher map tiers roll Greater and Exalted map mods more often.
function mapModTier(mapTier) {
    const rollValue = Math.random(),
        exalted = .03 + .02 * mapTier;
    if (rollValue < exalted) return "Exalted";
    if (rollValue < exalted + .40) return "Greater";
    return "Lesser"
}

function mapModValue(key, tier, rollFraction) {
    const [min, max] = mapModDefs[key].tiers[Math.max(0, tierOrder.indexOf(tier))];
    return Math.round(min + rollFraction * (max - min))
}

function makeMapMod(key, mapTier) {
    const tier = mapModTier(mapTier),
        rollFraction = Math.random(),
        mod = { key, tier, roll: rollFraction, value: mapModValue(key, tier, rollFraction) };
    if (key === "monsterElemental") mod.element = ["fire", "cold", "lightning"][roll(0, 2)];
    return mod
}

// Rolls `count` different map mods that `item` doesn't already have, keeping its prefix/suffix limits.
function rollMapMods(item, count) {
    const existing = item.mods.map(mod => mod.key),
        entries = Object.keys(mapModDefs).filter(key => !existing.includes(key)).map(key => ({ key, weight: 1, side: mapModDefs[key].side }));
    return sidedPicks(item, entries, count).map(entry => makeMapMod(entry.key, item.mapTier))
}

function rollMapItemRarity() { const chance = Math.random(); return chance < .55 ? "Normal" : chance < .85 ? "Magic" : "Rare" }

function makeMap(tier, rarity = rollMapItemRarity(), biome = randomBiome()) {
    const item = { id: itemId++, slot: "map", type: "Map", itemLevel: mapItemLevel(tier), rarity, biome, mapTier: tier, baseName: `${labyrinthBiomes[biome].name} Map`, base: [], mods: [], hands: 1, corrupted: false };
    if (rarity === "Magic") item.mods = rollMapMods(item, 1);
    if (rarity === "Rare") item.mods = rollMapMods(item, rareModCount(item));
    item.name = buildItemName(item);
    return item
}

// Boss Keys are Rare map items whose mods can never be changed.
function makeBossKey(tier, minMods = 3) {
    const item = { id: itemId++, slot: "map", type: "Boss Key", itemLevel: mapItemLevel(tier), bossKey: true, rarity: "Rare", biome: randomBiome(), mapTier: tier, baseName: "Labyrinth Boss Key", base: [], mods: [], hands: 1, corrupted: false };
    item.mods = rollMapMods(item, roll(minMods, 6));
    item.name = `Key to ${labyrinthBosses[tier - 1].name}`;
    return item
}

// A random unique map. It keeps its own tier whatever tier it dropped in.
function makeUniqueMap(key = Object.keys(uniqueMapDefs)[roll(0, Object.keys(uniqueMapDefs).length - 1)]) {
    const def = uniqueMapDefs[key];
    return { id: itemId++, slot: "map", type: "Map", itemLevel: mapItemLevel(def.tier), rarity: "Unique", uniqueMapKey: key, biome: def.biome, mapTier: def.tier, baseName: `${labyrinthBiomes[def.biome].name} Map`, name: def.name, base: [], mods: [], hands: 1, corrupted: false }
}

// A map's (or open map run's) unique-map effect lines, and an open run's Labyrinth Tomes.
const mapEffectText = item => [...(uniqueMapDefs[item?.uniqueMapKey]?.text || []), ...(item?.tomes || []).map(key => `${TOME_DEFS[key].name}: ${TOME_DEFS[key].text}`)];

function mapModYield(mod, field) {
    const def = mapModDefs[mod.key];
    return def ? def[field][Math.max(0, tierOrder.indexOf(mod.tier))] : 0
}

// Item Quantity / Item Rarity (%) a map gives: a base from its tier plus every mod's share.
function getMapQuantity(item) { return item.uniqueMapKey ? UNIQUE_MAP_QUANTITY : MAP_TIER_QUANTITY * item.mapTier + item.mods.reduce((sum, mod) => sum + mapModYield(mod, "quantity"), 0) }

function getMapRarity(item) { return item.uniqueMapKey ? UNIQUE_MAP_RARITY : MAP_TIER_RARITY * item.mapTier + item.mods.reduce((sum, mod) => sum + mapModYield(mod, "rarity"), 0) }

// Every gear drop is a cascade, like PoE: it rolls for Unique first (UNIQUE_DROP_CHANCE, see defeatEnemy),
// then for Rare, then for Magic, and is Normal if every roll fails. In zones the Rare and Magic chances climb
// with item level, so low zones drop mostly Normal and Magic gear: Rare 4% -> 37% and Magic 40% -> 80% from
// item level 1 to 50. In maps the Rare chance starts at 82% (Tier 1) and climbs .75% per item level, and Normals
// never drop. Item Rarity multiplies the odds of the Rare roll (half of it for Magic), so it never passes 100%.
const UNIQUE_DROP_CHANCE = .015, EARLY_UNIQUE_MORE = 3; // Zones 1-2 roll uniques 3x as often (4.5%)

const rarityOdds = (chance, bonus) => chance * (1 + bonus) / (1 + chance * bonus);

function rollLootRarity(itemLevel, rarityBonus, inZone = true) {
    const t = clamp((itemLevel - 1) / (MAX_LEVEL - 1), 0, 1),
        rareChance = rarityOdds(rarityOdds(inZone ? .04 + .33 * t : .80 + .0075 * (itemLevel - MAX_LEVEL), rarityBonus), tormentScale(TORMENT_RARE) - 1),
        magicChance = inZone ? rarityOdds(.40 + .40 * t, rarityBonus * .5) : 1;
    return Math.random() < rareChance ? "Rare" : Math.random() < magicChance ? "Magic" : "Normal"
}

// Items in the pack (worn gear doesn't take pack space).
function packCount() { return player.inventory.filter(item => !equippedSlotForItem(item)).length }

function getItem(id) { return player.inventory.find(item => item.id === id) || player.maps.find(item => item.id === id) }

// Also finds items in the War Chest, for display only (getItem leaves them out so nothing can
// craft or sell them in place).
function findItem(id) { return getItem(id) || warbandEntryById(id)?.item || companyItemById(id) || roamerItemById(id) }

function getEquippedItem(slot) { return getItem(player.equipped[slot]) }

// Heirloom slots: the second one opens with the Infinite Tier (the Tier 10 boss).
// Chase Heirlooms are Unique-Equipped: two different ones can be worn, never two of the same.
const HEIRLOOM_SLOTS = ["heirloom", "heirloom2"],
    heirloomSlotOpen = slot => slot !== "heirloom2" || infiniteUnlocked(),
    isChaseHeirloom = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.chase),
    // The worn Heirloom that blocks off-hands (Gravewake Ichor), if any.
    ichorItem = () => HEIRLOOM_SLOTS.map(getEquippedItem).find(item => item?.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.noOffhand);

// Legendary Uniques: only one can be worn at a time. legendaryWornElsewhere gives the Legendary worn in another slot, if any.
const isLegendary = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.legendary),
    legendaryWornElsewhere = (item, slot) => isLegendary(item) ? Object.keys(player.equipped).filter(other => other !== slot).map(getEquippedItem).find(worn => isLegendary(worn) && worn !== item) : undefined;

// True if the other Heirloom slot already holds this same chase Heirloom.
function chaseHeirloomWorn(item, slot) {
    const other = getEquippedItem(slot === "heirloom" ? "heirloom2" : "heirloom");
    return isChaseHeirloom(item) && other?.uniqueKey === item.uniqueKey && other !== item
}

