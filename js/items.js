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
// Abyssal sits above Holy: only items of a high item level (Ruin drops, Tempering) can hold it (abyssalFloor).
const tierOrder = ["Lesser", "Greater", "Exalted", "Divine", "Abyssal"];
// Player-facing tier names (saves and code keep the internal ones above).
const tierLabels = { Exalted: "Augmented", Divine: "Holy" },
    tierName = tier => tierLabels[tier] || tier;
// The Ascendant Mote stops at Exalted: it never makes a mod Divine.
// Map mods have no Divine tier.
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
// which take a slot on their side like any mod. A lock keeps every prefix (or every suffix) on the item
// through re-rolls and removals; a ban (`mod.tag`) stops mods with that tag rolling. Havoc Motes and Targeted
// Re-rolls roll the Special Craft itself away along with the rest. extraCraft doesn't count as the item's crafted mod.
// The category opens with the Tier 1 Labyrinth boss; each craft also needs its unique map (`unlock`) completed.
const SPECIAL_CRAFTS = {
    lockPrefix: { name: "Prefixes Cannot Be Changed", side: "suffix", locks: "prefix", unlock: "azinisNightmare", cost: { gold: 20000, divine: 8 }, text: () => "Prefixes cannot be changed" },
    lockSuffix: { name: "Suffixes Cannot Be Changed", side: "prefix", locks: "suffix", unlock: "floodedRoyalCemetery", cost: { gold: 20000, divine: 8 }, text: () => "Suffixes cannot be changed" },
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
    elementalRes: { tags: ["fire", "cold", "lightning", "resistance"], side: "suffix", min: 3, max: 6, kind: "flat", on: "resAll" }, // rings, amulets and shields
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
    speed: { tags: ["speed", "attack"], side: "suffix", min: 2, max: 5, kind: "flat", on: "attackGear" },
    // A martial weapon's own increased Attack Speed (PoE local): it raises that weapon's speed (weaponLocalSpeed).
    localSpeed: { tags: ["speed", "attack"], side: "suffix", min: 3, max: 7, kind: "flat", on: "martial" },
    crit: { tags: ["critical"], side: "suffix", min: 2, max: 6, kind: "flat", growth: 0, on: "crit" },
    critMulti: { tags: ["critical"], side: "suffix", min: 6, max: 12, kind: "percent", on: "critMultiGear", rareOnly: true },
    regen: { tags: ["life"], side: "suffix", min: 3, max: 7, kind: "decimal", growth: .35 },
    mana: { tags: ["caster"], side: "prefix", min: 8, max: 18, kind: "flat", filler: true },
    block: { tags: ["defence"], side: "prefix", min: 2, max: 5, kind: "flat", on: "shield" },
    manaRegen: { tags: ["caster"], side: "suffix", min: .5, max: 1.5, kind: "decimal", growth: .04, filler: true },
    energyShield: { tags: ["defence"], side: "prefix", min: 6, max: 14, kind: "flat", growth: 3, on: "es" },
    evasion: { tags: ["defence"], side: "prefix", min: 10, max: 25, kind: "flat", growth: 4, on: "evasion" },
    physReduction: { tags: ["physical", "defence"], side: "suffix", min: 6, max: 12, kind: "percent", on: "heavyArmour" }, // raises the Physical reduction Armour gives
    // Utility prefixes on Equipment (`on: "defence"`), so Life / Energy Shield + % local defence isn't automatic.
    // Each adds to an existing stat (`stat`, like jewel mods).
    eqLifeOnKill: { tags: ["life"], side: "prefix", min: 1, max: 2, kind: "percent", on: "defence", stat: "lifeOnKill" },
    eqManaCost: { tags: ["caster"], side: "prefix", min: 4, max: 8, kind: "percent", on: "defence", stat: "manaCostReduction" },
    eqEsRecharge: { tags: ["defence"], side: "prefix", min: 10, max: 20, kind: "percent", on: "defence", stat: "esRecharge" },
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

// ----- Mod weights (PoE-style, 2026-11-25) -----
// spawn: how often a mod rolls next to an ordinary mod (1) on an item, by its slot (`other`: every other slot).
// Damage-taken-as and conversion mods keep their own `weight` (a quarter each) on top. Unlisted mods: 1.
const AFFIX_SPAWN = {
    chaosRes: .5, physical: .5, attackElemental: .5, reservationEff: .5,
    fire: { weapon: 1, other: .5 }, cold: { weapon: 1, other: .5 }, lightning: { weapon: 1, other: .5 }, chaos: { weapon: 1, other: .5 },
    speed: { gloves: .75, other: .5 },
    castSpeed: { weapon: 1, other: .5 }, // only caster weapons roll it among weapons; foci and Witch shields are off-hand
    // Flat defences on jewellery roll half as often as on armour pieces.
    armour: { ring: .5, amulet: .5, other: 1 }, evasion: { ring: .5, amulet: .5, belt: .5, other: 1 }, energyShield: { ring: .5, amulet: .5, belt: .5, other: 1 },
    eqEsRecharge: { ring: .5, amulet: .5, other: 1 }
};
const affixSpawn = (key, item) => { const spawn = AFFIX_SPAWN[key]; return typeof spawn === "number" ? spawn : spawn ? spawn[item?.slot] ?? spawn.other : 1 };
// A mod's spawn with its own `weight` (no filler or favoured), 1 for anything that isn't a normal mod (Rajan's breakdown).
const affixSpawnWeight = (key, item) => affixDefs[key] ? affixSpawn(key, item) * (affixDefs[key].weight ?? 1) : 1;
// Tier sets: a tier's weight next to an ordinary mod's (1). Only the listed tiers differ: these mods roll Holy less often.
const AFFIX_TIER_SETS = { localPhysPct: { Divine: .55 }, localSpellPct: { Divine: .55 }, critMulti: { Divine: .6 }, reservationEff: { Divine: .6 } };
const tierSetWeight = (key, tier) => AFFIX_TIER_SETS[key]?.[tier] ?? 1;

// The Abyssal tier opens at this item level, later for the mods builds chase (as PoE gates its best tiers by item level).
// Mods with their own tier table (`tiers`) have no Abyssal tier unless the table lists one; jewel mods have none.
const ABYSSAL_FLOOR = 82,
    ABYSSAL_FLOORS = {
        life: 84, energyShield: 84, armour: 84, evasion: 84, fireRes: 84, coldRes: 84, lightningRes: 84, chaosRes: 84, elementalRes: 84, str: 84, dex: 84, int: 84,
        fire: 86, cold: 86, lightning: 86, chaos: 86, attackElemental: 86, physical: 86, spell: 86, speed: 86, localSpeed: 86, castSpeed: 86, crit: 86,
        localPhys: 88, damage: 88, spellDamage: 88,
        localPhysPct: 90, localSpellPct: 90, critMulti: 90
    },
    // A mod's Abyssal odds per roll at its floor, and how much each item level past the floor adds (drops, then Motes and the Bench).
    ABYSSAL_ODDS = { drop: [.004, .0005], mote: [.002, .0002] };
const abyssalFloor = key => !affixDefs[key] || affixDefs[key].on === "jewel" ? Infinity : affixDefs[key].tiers ? (affixDefs[key].tiers.Abyssal ? ABYSSAL_FLOOR : Infinity) : ABYSSAL_FLOORS[key] ?? ABYSSAL_FLOOR;
function abyssalShare(source, level, key) {
    const odds = ABYSSAL_ODDS[source], over = Math.min(level, ITEM_LEVEL_CAP) - abyssalFloor(key);
    return odds && over >= 0 ? odds[0] + odds[1] * over : 0
}

// Chance weight of a normal affix (1 = an ordinary mod); a jewel's or Witch shield's base favours some of its mods.
// spawn: false gives the weight before mod weights (for the chase mods' share, see modRollEntries).
function affixWeight(key, level, item, { spawn = true } = {}) {
    const favoured = equipmentBases[item?.slot]?.find(def => def.name === item.baseName)?.favours?.includes(key);
    return (affixDefs[key].filler ? fillerWeight(level) : 1) * (favoured ? JEWEL_FAVOURED_WEIGHT : 1) * (affixDefs[key].weight ?? 1) * (spawn ? affixSpawn(key, item) : 1)
}

// ----- Chase mods -----
// Rare-only mods worth chasing: dropped Rares, Havoc, Augmentation, Bound and Light Motes (on Magic items) can roll them; the Crafting
// Bench never crafts or re-rolls into them, and their tier can never be raised (bench or Twisted Mote).
// They ignore item level, so one found early stays strong into the endgame.
// weight: chance next to an ordinary mod (weight 1). tiers: each tier's own odds and value range;
// values are whole numbers (percent where the text says so). slots: where they can roll.
// side: they take a prefix or suffix slot like any other mod. A two-line mod's tiers also carry min2/max2, rolled with
// the same roll into value2. stats: the gear stats each line adds to, with a scale ([[key, 1]] when left out).
const ACCESSORY_SLOTS = ["ring", "amulet", "belt"];
const chaseModDefs = {
    playerLevel: { tags: [], side: "prefix", name: "The Atanhoa's", tagline: "Ascension asks no one's permission.", slots: ["amulet"], weight: .0008,
        tiers: [{ tier: "Lesser", weight: 70, min: 1, max: 1 }, { tier: "Greater", weight: 20, min: 2, max: 2 }, { tier: "Exalted", weight: 8, min: 3, max: 3 }, { tier: "Divine", weight: 2, min: 5, max: 5 }],
        text: v => `+${v} to Player Level` },
    globalDefences: { tags: ["defence"], side: "prefix", name: "The Wall's", tagline: "Nothing gets through. Nothing.", slots: ["amulet", "armor"], weight: .004,
        tiers: [{ tier: "Lesser", weight: 50, min: 12, max: 15 }, { tier: "Greater", weight: 30, min: 16, max: 20 }, { tier: "Exalted", weight: 15, min: 21, max: 25 }, { tier: "Divine", weight: 5, min: 26, max: 30 }],
        text: v => `${v}% increased Global Defences (Armour, Evasion and Energy Shield)` },
    globalAttributes: { tags: ["attribute"], side: "suffix", name: "The Polymath's", tagline: "Master of everything, servant of nothing.", slots: ["amulet", "belt"], weight: .0035,
        tiers: [{ tier: "Lesser", weight: 50, min: 12, max: 15 }, { tier: "Greater", weight: 30, min: 16, max: 20 }, { tier: "Exalted", weight: 15, min: 21, max: 25 }, { tier: "Divine", weight: 5, min: 26, max: 30 }],
        text: v => `${v}% increased Strength, Dexterity and Intelligence` },
    globalDamage: { tags: [], side: "prefix", name: "The Warbringer's", tagline: "Peace was never on the table.", slots: ["armor", "ring"], weight: .004,
        tiers: [{ tier: "Lesser", weight: 50, min: 12, max: 15 }, { tier: "Greater", weight: 30, min: 16, max: 20 }, { tier: "Exalted", weight: 15, min: 21, max: 25 }, { tier: "Divine", weight: 5, min: 26, max: 30 }],
        text: v => `${v}% increased Global Damage` },
    surgeon: { tags: ["critical"], side: "suffix", name: "The Surgeon's", tagline: "Every cut finds an artery.", slots: ACCESSORY_SLOTS, weight: .01,
        tiers: [{ tier: "Lesser", weight: 45, min: 5, max: 8, min2: 8, max2: 12 }, { tier: "Greater", weight: 35, min: 9, max: 11, min2: 13, max2: 17 }, { tier: "Exalted", weight: 15, min: 12, max: 15, min2: 18, max2: 20 }, { tier: "Divine", weight: 5, min: 16, max: 20, min2: 21, max2: 28 }],
        stats: [["surgeon", 1], ["surgeonCritDamage", 1]],
        text: (v, v2) => `+${v}% to Critical Strike Chance and +${v2}% Critical Damage` },
    runner: { tags: ["speed", "attack"], side: "suffix", name: "The Runner's", tagline: "Gone before the echo lands.", slots: ["ring", "gloves", "belt", "boots"], weight: .01,
        tiers: [{ tier: "Lesser", weight: 55, min: 10, max: 13, min2: 12, max2: 15 }, { tier: "Greater", weight: 25, min: 14, max: 18, min2: 16, max2: 20 }, { tier: "Exalted", weight: 15, min: 19, max: 24, min2: 21, max2: 25 }, { tier: "Divine", weight: 5, min: 30, max: 30, min2: 26, max2: 30 }],
        stats: [["speed", 1], ["attackDamage", .01]],
        text: (v, v2) => `${v}% increased Attack Speed and ${v2}% increased Attack Damage` },
    thaumaturge: { tags: ["speed", "caster"], side: "suffix", name: "The Thaumaturge's", tagline: "The spell is cast before the thought is finished.", slots: ["ring", "gloves", "belt", "boots"], weight: .01,
        tiers: [{ tier: "Lesser", weight: 55, min: 10, max: 13, min2: 12, max2: 15 }, { tier: "Greater", weight: 25, min: 14, max: 18, min2: 16, max2: 20 }, { tier: "Exalted", weight: 15, min: 19, max: 24, min2: 21, max2: 25 }, { tier: "Divine", weight: 5, min: 30, max: 30, min2: 26, max2: 30 }],
        stats: [["castSpeed", 1], ["spell", .01]],
        text: (v, v2) => `${v}% increased Cast Speed and ${v2}% increased Spell Damage` },
    explode: { tags: [], side: "suffix", name: "The Executioner's", tagline: "Death is contagious.", slots: ["belt", "helmet", "armor"], weight: .03,
        tiers: [{ tier: "Lesser", weight: 50, min: 20, max: 20 }, { tier: "Greater", weight: 30, min: 25, max: 25 }, { tier: "Exalted", weight: 15, min: 30, max: 30 }, { tier: "Divine", weight: 5, min: 40, max: 40 }],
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

const chaseModStats = key => chaseModDefs[key].stats || [[key, 1]];

// Sets a chase mod's value (and value2) from its tier and roll, so changed tier numbers refit old mods on load.
function setChaseValues(mod) {
    const range = chaseTierRange(mod.key, mod.tier) || chaseModDefs[mod.key].tiers[0],
        at = (min, max) => Math.round(min + mod.roll * (max - min));
    mod.tier = range.tier;
    mod.value = at(range.min, range.max);
    if (Number.isFinite(range.min2)) mod.value2 = at(range.min2, range.max2);
    else delete mod.value2;
    return mod
}

const chaseModAt = (key, tier, roll) => setChaseValues({ key, tier, roll, chase: true });

function makeChaseMod(key) {
    const def = chaseModDefs[key];
    let pick = Math.random() * def.tiers.reduce((sum, entry) => sum + entry.weight, 0);
    const { tier } = def.tiers.find(entry => (pick -= entry.weight) < 0) || def.tiers[0];
    return chaseModAt(key, tier, Math.random())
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
const itemStatMods = item => [...item.base, ...modsWithAtan(item).filter(mod => !mod.special), ...(item.enchant ? [item.enchant] : [])];

// Tier profiles: each tier's odds ({ Lesser, Greater, Exalted, Divine }) for a roll source at a mod level. A mod's own
// odds are its profile times its tier set (affixTierOdds). A profile's `cap` folds every higher tier's weight into that tier.
// Mote and bench tier odds by mod level. Past level 51 Holy is the rare prize (HOLY_MOTE_CHANCE); the Holy share it gave up goes to Lesser.
const HOLY_MOTE_CHANCE = .02;
function moteTierProfile(level) {
    const holy = level > 51 ? HOLY_MOTE_CHANCE : 0, shift = level > 51 ? .05 - HOLY_MOTE_CHANCE : 0,
        upToExalted = level >= 38 ? .20 - shift : holy,
        upToGreater = level >= 16 ? .62 - shift : upToExalted;
    return { Divine: holy, Exalted: upToExalted - holy, Greater: upToGreater - upToExalted, Lesser: 1 - upToGreater, level, abyssal: "mote" }
}

// The hidden tier table for mods on unidentified drops: the higher the item level, the likelier the
// higher tiers, so high-level drops rarely carry several Lesser mods. Divine opens up at item level 50
// (5% past 51, as before). Below item level 16 every mod is Lesser, as with tierForLevel.
function dropTierProfile(level) {
    const over = Math.max(0, Math.min(level, VALUE_LEVEL_CAP) - 52), // map item levels: Tier 1 = 0 ... Tier 10 = 18 (frozen past VALUE_LEVEL_CAP)
        divine = level > 51 ? .015 + .0015 * over : level >= 50 ? .01 : 0,
        exalted = level >= 38 ? .20 + .20 * clamp((level - 38) / 12, 0, 1) + .008 * over : 0,
        lesser = level >= 16 ? Math.max(0, .38 - .30 * clamp((level - 16) / 34, 0, 1) - .003 * over) : 1;
    return { Divine: divine, Exalted: exalted, Greater: 1 - lesser - divine - exalted, Lesser: lesser, level, abyssal: "drop" }
}

// A tier from a profile, highest tier first.
function tierFromProfile(profile, rollValue = Math.random()) {
    let cumulative = 0;
    return ["Divine", "Exalted", "Greater"].find(tier => rollValue < (cumulative += profile[tier] || 0)) || "Lesser"
}
function tierForLevel(level, rollValue) { return tierFromProfile(moteTierProfile(level), rollValue) }
function unidentifiedTier(level, rollValue) { return tierFromProfile(dropTierProfile(level), rollValue) }
// Rolls that take a `tierFor` read its `profile` (level, the item so far) when it has one.
tierForLevel.profile = moteTierProfile;
unidentifiedTier.profile = dropTierProfile;

// A mod's tier odds: its source's profile times the mod's tier set, then the profile's cap. A profile that names an
// `abyssal` source gives the mod its Abyssal odds at the profile's level, taken from Greater.
function affixTierOdds(key, profile) {
    const odds = Object.fromEntries(tierOrder.map(tier => [tier, (profile[tier] || 0) * tierSetWeight(key, tier)]));
    if (profile.abyssal) {
        const abyssal = Math.min(odds.Greater, abyssalShare(profile.abyssal, profile.level, key));
        odds.Greater -= abyssal;
        odds.Abyssal = abyssal * tierSetWeight(key, "Abyssal")
    }
    if (profile.cap) tierOrder.slice(tierOrder.indexOf(profile.cap) + 1).forEach(tier => { odds[profile.cap] += odds[tier]; odds[tier] = 0 });
    return odds
}
const oddsTotal = odds => tierOrder.reduce((sum, tier) => sum + odds[tier], 0);
function pickTier(odds) {
    const tiers = tierOrder.filter(tier => odds[tier] > 0);
    let pick = Math.random() * oddsTotal(odds);
    return tiers.find(tier => (pick -= odds[tier]) < 0) || tiers[tiers.length - 1] || "Lesser"
}
// A later raise to `tier` (map Rarity, Apex Predator Hideout) succeeds this often, so it respects the mod's tier set.
const tierRaiseChance = (mod, tier) => isChaseMod(mod) || !affixDefs[mod.key] ? 1 : Math.min(1, tierSetWeight(mod.key, tier) / tierSetWeight(mod.key, mod.tier));

// The lowest item level each tier can exist on, the same floors drops use: Greater from 16, Augmented from 38,
// Holy from 50, Abyssal from the mod's own floor (abyssalFloor). Motes roll mods at the item's level, and nothing raises
// a mod past what its item level allows.
const ITEM_TIER_FLOORS = { Lesser: 1, Greater: 16, Exalted: 38, Divine: 50 },
    tierFitsItem = (tier, item, key) => (item?.itemLevel || 1) >= (tier === "Abyssal" ? abyssalFloor(key) : ITEM_TIER_FLOORS[tier]),
    canRaiseTierOn = (mod, item) => tierOrder.indexOf(mod.tier) < tierOrder.length - 1 && tierFitsItem(tierOrder[tierOrder.indexOf(mod.tier) + 1], item, mod.key),
    itemModLevel = item => Math.max(1, item.itemLevel || 1);

function tierMultiplier(tier) { return tier === "Abyssal" ? 1.85 : tier === "Divine" ? 1.55 : tier === "Exalted" ? 1.25 : tier === "Greater" ? 1 : .8 }

// Each tier's share of a mod's typical value (the middle of min–max at that item level). The bands
// average 0.8 / 1 / 1.25 (Divine 1.55, Abyssal 1.85), so tiers are as strong as before on average, but never overlap.
const AFFIX_TIER_BANDS = { Lesser: [.7, .9], Greater: [.9, 1.1], Exalted: [1.1, 1.4], Divine: [1.4, 1.7], Abyssal: [1.7, 2] };

// Display units per stored unit: percent mods are stored as fractions, decimal mods have one decimal.
const affixUnits = key => affixDefs[key].kind === "percent" ? 100 : affixDefs[key].kind === "decimal" ? 10 : 1;

// Every tier's [low, high] range for a mod at an item level, in display units (whole numbers, whole
// percent, or tenths). Each tier starts above the one below it. Values stop growing at VALUE_LEVEL_CAP.
function affixTierRanges(key, level, craftScale = 1) {
    const def = affixDefs[key];
    if (def.tiers) return Object.fromEntries(tierOrder.filter(tier => def.tiers[tier]).map(tier => [tier, def.tiers[tier].map(value => Math.max(1, Math.round(value * craftScale)))]));
    level = Math.min(level, VALUE_LEVEL_CAP);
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
    return affixAt(key, level, tierFor.profile ? pickTier(affixTierOdds(key, tierFor.profile(level, { mods: [] }))) : tierFor(level))
}
// quality and level are kept so the value can be recalculated (Twisted Mote, Holy Mote, bench upgrades).
function affixAt(key, level, tier) {
    const quality = Math.random();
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

// The same mod, or two mods of one affix `group` (an item holds one of each group).
const sameAffixGroup = (a, b) => a === b || Boolean(affixDefs[a]?.group && affixDefs[a].group === affixDefs[b]?.group);

// Witch Energy Shield shields roll spell mods like foci.
// What a mod can roll on is decided by the item alone (slot, type, base stats), never by the character holding it, as in PoE.
// Jewellery (rings, amulets, belts) rolls every defensive prefix.
const hasCasterMods = item => Boolean(equipmentBases[item.slot]?.find(def => def.name === item.baseName)?.casterMods);

function canRollAffix(key, item) {
    const { on, rareOnly, group, minLevel } = affixDefs[key];
    if (item.atan?.mod?.key === key) return false; // never the stat Atan's Slot holds
    if (rareOnly && !craftsAsRare(item)) return false;
    if (minLevel && (item.itemLevel || 0) < minLevel) return false;
    if (group && modsWithAtan(item).some(mod => mod.key !== key && affixDefs[mod.key]?.group === group)) return false;
    if (on === "reservation") return ["amulet", "heirloom"].includes(item.slot);
    if ((item.slot === "heirloom") !== (on === "jewel")) return false;
    if (on === "attack") return ["ring", "amulet"].includes(item.slot) || item.type === "Quiver" || (item.slot === "gloves" && item.type !== "Wraps") || (item.slot === "weapon" && !isCasterItem(item));
    if (on === "spellFlat") return ["ring", "amulet"].includes(item.slot) || isCasterItem(item) || hasCasterMods(item);
    if (on === "caster") return isCasterItem(item) || hasCasterMods(item);
    if (on === "defence") return ["armor", "helmet", "gloves", "boots", "belt"].includes(item.slot) || item.type === "Shield" || (["ring", "amulet"].includes(item.slot) && affixDefs[key].side === "prefix" && affixDefs[key].tags.includes("defence"));
    if (on === "es") return item.base.some(mod => mod.key === "energyShield") || ACCESSORY_SLOTS.includes(item.slot);
    if (on === "crit") return ["weapon", "offhand", "helmet", "gloves", "ring", "amulet"].includes(item.slot);
    if (on === "shield") return item.type === "Shield";
    if (on === "resAll") return ["ring", "amulet"].includes(item.slot) || item.type === "Shield";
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
    if (on === "armour") return item.base.some(mod => mod.key === "armour") || ACCESSORY_SLOTS.includes(item.slot);
    if (on === "evasion") return item.base.some(mod => mod.key === "evasion") || ACCESSORY_SLOTS.includes(item.slot);
    return true
}

// The weighted pool one roll draws from: each mod that can roll on `item`, weighted by affixWeight (spawn, filler,
// favoured) times the total of its tier odds for `profile` (odds kept on the entry for its tier). With `chase`, the
// chase mods that fit join it, each at the share of its side it had before mod weights (its weight scales with that
// side's total). Entries without weight are left out. keys/tag narrow the normal mods (tag also the chase mods).
// No profile: weight without tier odds (the roll's own tierFor picks the tier).
// rarer (0-1) flattens mod weights toward 1, so lower-weight mods come up more often (Rajan's stock).
function modRollEntries(item, level, { profile = null, chase = false, chaseWeight = 1, bannedTags = bannedModTags(item), keys = Object.keys(affixDefs), tag = "", rarer = 0 } = {}) {
    const existing = modsWithAtan(item).map(mod => mod.key),
        normal = keys.filter(key => !existing.includes(key) && canRollAffix(key, item) && !hasBannedTag(affixDefs[key].tags, bannedTags) && (!tag || affixDefs[key].tags.includes(tag))).map(key => {
            const odds = profile ? affixTierOdds(key, profile) : null, before = affixWeight(key, level, item, { spawn: false });
            return { key, side: affixDefs[key].side, group: affixDefs[key].group, odds, weight: before * affixSpawn(key, item) * (odds ? oddsTotal(odds) : 1) * (rarer ? affixSpawnWeight(key, item) ** -rarer : 1), before }
        }).filter(entry => entry.weight > 0),
        sideTotal = (side, field) => normal.reduce((sum, entry) => sum + (entry.side === side ? entry[field] : 0), 0),
        sideScale = side => sideTotal(side, "before") > 0 ? sideTotal(side, "weight") / sideTotal(side, "before") : 1,
        rare = chase ? Object.entries(chaseModDefs).filter(([key, def]) => !existing.includes(key) && def.slots.includes(item.slot) && !hasBannedTag(def.tags, bannedTags) && (!tag || def.tags.includes(tag)))
            .map(([key, def]) => ({ key, weight: def.weight * chaseWeight * sideScale(def.side), side: def.side, chase: true })).filter(entry => entry.weight > 0) : [];
    return [...normal, ...rare]
}

// Rolls `count` different affixes that can appear on `item`, skipping stats the item already has and
// keeping its prefix/suffix limits (it may roll fewer than `count` when a side is full). One pick at a time from
// modRollEntries, so each pick (mod and tier together) sees the mods picked before it.
// Chase mods join the pool on Rares (or `chase: true`, for an Augmentation Mote turning a Magic item Rare, or a Light Mote);
// the Crafting Bench passes `chase: false`.
// bannedTags: mod tags that can't roll (a Special Craft's ban; re-rolls pass the one they just rolled away).
function rollAffixes(item, count, zoneLevel, { chase = item.rarity === "Rare", chaseWeight = 1, tierFor = tierForLevel, bannedTags = bannedModTags(item), rarer = 0 } = {}) {
    if (isMapItem(item)) return rollMapMods(item, count);
    const mods = [],
        keys = Object.keys(affixDefs).filter(key => canRollAffix(key, item)); // picks only ever narrow this
    for (let i = 0; i < count; i++) {
        const current = { ...item, mods: [...item.mods, ...mods] },
            profile = tierFor.profile ? tierFor.profile(zoneLevel, current) : null,
            [pick] = sidedPicks(current, modRollEntries(current, zoneLevel, { profile, chase, chaseWeight, bannedTags, keys, rarer }), 1);
        if (!pick) break;
        mods.push(pick.chase ? makeChaseMod(pick.key) : pick.odds ? affixAt(pick.key, zoneLevel, pickTier(pick.odds)) : scaledAffix(pick.key, zoneLevel, tierFor))
    }
    return nameLocalDefence(mods, item)
}

// ----- Prefixes and suffixes -----
// Every gear, chase and map mod is a prefix or a suffix (its def's `side`). Gear holds up to 2 of each,
// maps up to 3. Base stats, enchantments and Atan's Slot (item.atan, apart from the mods) are neither. Items made before this rule keep their mods,
// even past a limit, but can't gain another mod on a full side.
const maxSideMods = item => isMapItem(item) || item?.modCap ? 3 : 2;

function modSide(mod) {
    if (specialCraftDef(mod)) return specialCraftDef(mod).side;
    if (!mod || !tierOrder.includes(mod.tier)) return null;
    return (mapModDefs[mod.key] || chaseModDefs[mod.key] || affixDefs[mod.key])?.side || null
}

// `ignore`: a mod that's about to be replaced (the bench's crafted mod), so its slot counts as open.
function sideHasRoom(item, side, ignore = null) {
    const mods = item.mods.filter(mod => mod !== ignore);
    return mods.length < maxMods(item) && mods.filter(mod => modSide(mod) === side).length < maxSideMods(item, side)
}

const openSides = item => ["prefix", "suffix"].filter(side => sideHasRoom(item, side));

// Picks up to `count` different entries ({ key, weight, side }) for `item`. Each pick first chooses a side
// (50/50 while both have room and something left to roll), then a mod on that side by weight.
function sidedPicks(item, entries, count) {
    const room = Object.fromEntries(["prefix", "suffix"].map(side => [side, maxSideMods(item, side) - item.mods.filter(mod => modSide(mod) === side).length])),
        pool = [...entries],
        picks = [];
    let slots = maxMods(item) - item.mods.length;
    while (picks.length < count && slots > 0) {
        const sides = ["prefix", "suffix"].filter(side => room[side] > 0 && pool.some(entry => entry.side === side && entry.weight > 0));
        if (!sides.length) break;
        const side = sides[roll(0, sides.length - 1)],
            [pick] = weightedPicks(pool.filter(entry => entry.side === side && entry.weight > 0), 1);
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
const localDefenceIncrease = item => modsWithAtan(item).reduce((sum, mod) => sum + (mod.key === "localDefencePct" ? mod.value : 0), 0) + (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localEsIncreased ? uniqueEffectValue(item, "localEsIncreased") : 0) + (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localDefenceIncreased ? uniqueEffectValue(item, "localDefenceIncreased") : 0);

// Local Spell Damage: a caster weapon's "% increased Weapon Spell Damage" mods added up.
const localSpellIncrease = item => item.slot === "weapon" ? modsWithAtan(item).reduce((sum, mod) => sum + (mod.key === "localSpellPct" ? mod.value : 0), 0) + (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localSpellIncreased ? uniqueEffectValue(item, "localSpellIncreased") : 0) : 0;

// Flat Armour / Evasion / Energy Shield mods on an item with that defence as a base stat are local: they add to
// that base before its increases.
const isLocalFlatMod = (item, mod) => mod.tier !== "Base" && LOCAL_DEFENCE_KEYS.includes(mod.key) && item.base.some(base => base.key === mod.key);

// A base stat's value after the item's local flat mods and local defence (or a caster weapon's local Spell Damage)
// increase. `boost` scales the local flat mods (Depths set bonus).
function localDefenceValue(item, mod, boost = 1) {
    if (mod.tier !== "Base") return mod.value;
    const flat = LOCAL_DEFENCE_KEYS.includes(mod.key) ? modsWithAtan(item).reduce((sum, other) => sum + (other.key === mod.key ? other.value * boost : 0), 0) : 0,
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
function rollBaseStat(key, value, level, hands, unique = false, defenceRoll = Math.random(), top = false) {
    let rolled = value, percentile = null;
    if (Array.isArray(value)) {
        rolled = rollBaseValue(key, value);
        // top: rerolled until it lands in the top quarter of its range.
        for (let tries = 0; top && rolled < value[0] + (value[1] - value[0]) * .75; tries++) rolled = tries < 60 ? rollBaseValue(key, value) : value[1];
        percentile = value[1] > value[0] ? (rolled - value[0]) / (value[1] - value[0]) : 1
    } else if (LOCAL_DEFENCE_KEYS.includes(key) && value > 0) {
        rolled = value * (1 + BASE_DEFENCE_SPREAD * (2 * defenceRoll - 1));
        percentile = defenceRoll
    }
    const mod = affix(key, scaleBaseStat(key, rolled, level, hands, unique), "Base");
    if (percentile !== null) mod.percentile = Math.round(percentile * 100);
    return mod
}

// Base definition keys that describe the base rather than roll as a base stat.
const BASE_META_KEYS = ["name", "type", "classes", "hands", "dropWeight", "level", "favours", "casterMods", "requires"];
const baseStatKeys = def => Object.keys(def).filter(key => !BASE_META_KEYS.includes(key));

function makeItem(slot, rarity = "Normal", zoneLevel = 1, forcedBaseName = null, chaseWeight = 1, tierFor = tierForLevel) {
    const definition = (forcedBaseName && equipmentBases[slot].find(def => def.name === forcedBaseName)) || pickBase(slot, zoneLevel);
    
    const base = [], defenceRoll = Math.random();
    for (let key in definition) {
        if (definition.hasOwnProperty(key) && !BASE_META_KEYS.includes(key)) {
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
    zoneLevel = Math.min(zoneLevel, VALUE_LEVEL_CAP);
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
// Map uniques (legendary: inMap) can instead be a Legendary Unique, LEGENDARY_UNIQUE_CHANCE each; a number for legendary is
// the chance of any Legendary instead (a Treasure's legendaryChance). keyWeight(key) multiplies one Unique's odds within its tier, Legendaries too (Chero's Treasures).
function makeUnique(itemLevel = player.level, inMap = Boolean(player?.mapRun), { minTier = 0, maxTier = 9, slots = null, tierFor = tierForLevel, weight = tier => uniqueTierWeight(tier, inMap), anyClass = false, slotWeight = () => 1, legendary = inMap, keyWeight = () => 1 } = {}) {
    const legendaries = legendary ? Object.keys(uniqueDefs).filter(key => uniqueDefs[key].legendary && (!slots || slots.includes(uniqueDefs[key].slot))) : [];
    if (legendaries.length && Math.random() < (typeof legendary === "number" ? legendary : LEGENDARY_UNIQUE_CHANCE * legendaries.length)) {
        let pick = Math.random() * legendaries.reduce((sum, key) => sum + keyWeight(key), 0);
        return buildUnique(legendaries.find(key => (pick -= keyWeight(key)) < 0) || legendaries[legendaries.length - 1], itemLevel, tierFor)
    }
    const choices = Object.entries(uniqueDefs).filter(([, def]) => !def.depths && !def.legendary && (anyClass || def.classes.includes(player.classKey)) && def.tier >= minTier && def.tier <= maxTier && (def.level ?? 1) <= itemLevel && (!slots || slots.includes(def.slot))),
        uniqueWeight = (key, def) => weight(def.tier) * slotWeight(def.slot) * keyWeight(key) * (def.chase ? CHASE_HEIRLOOM_WEIGHT : def.slot === "heirloom" ? HEIRLOOM_UNIQUE_WEIGHT : 1),
        total = choices.reduce((sum, [key, def]) => sum + uniqueWeight(key, def), 0);
    let pick = Math.random() * total;
    const [key] = choices.find(([key, entry]) => (pick -= uniqueWeight(key, entry)) < 0) || choices[choices.length - 1];
    return buildUnique(key, itemLevel, tierFor)
}

// One copy of the unique `key`. Craftable uniques (Labyrinth Depths) roll their random mods like a Rare's.
// top: every ranged line (base and effect) rolls in the top quarter of its range (a Soulgrafted Depths boss's drop).
function buildUnique(key, itemLevel = player.level, tierFor = tierForLevel, { top = false } = {}) {
    const def = uniqueDefs[key],
        level = clamp(itemLevel, 1, mapItemLevel(MAX_MAP_TIER)),
        item = { id: itemId++, slot: def.slot, rarity: "Unique", uniqueKey: key, name: def.name, baseName: def.baseName, type: def.type, hands: def.hands || 1, corrupted: false, flavor: def.flavor, itemLevel: level };
    item.base = rollUniqueBase(def, level, item.hands, top);
    item.mods = [];
    item.mods = def.craftable ? rollAffixes(item, rareModCount(item), level, { chase: false, tierFor }) : uniqueModPicks(item, uniqueModPool(def), def.mods ?? 2, level, tierFor);
    rollUniqueEffects(item, def, top);
    if (def.auraLines) item.auraLines = rollAuraLines(def);
    return item
}

// Abyssal Eye: two different lines from its table, each with its own roll.
function rollAuraLines(def, count = 2) {
    return shuffle(def.auraLines.map((line, i) => i)).slice(0, count).map(i => ({ i, value: def.auraLines[i].range[0] === def.auraLines[i].range[1] ? def.auraLines[i].range[0] : rollUniqueValue(def.auraLines[i].range) }))
}

// Every Unique rolls only its 2 random mods (25 November 2026): weaker tiers no longer add defence mods, so an OK Rare
// beats them, and Atan's Slot is the way to a third line. Uniques found before keep theirs.
const UNIQUE_DEFENCE_MODS = {},
    UNIQUE_DEFENCE_STATS = ["life", "energyShield", "armour", "evasion", "block", "fireRes", "coldRes", "lightningRes", "chaosRes", "elementalRes"];
const uniqueDefenceStats = (def, rolled) => def.slot === "weapon" ? [] : uniqueModPool(def).filter(stat => UNIQUE_DEFENCE_STATS.includes(stat) && !rolled.some(mod => mod.key === stat));

// Craftable uniques take a Rare's crafting (their unique effect never changes).
const craftsAsRare = item => item?.rarity === "Rare" || (item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.craftable));

// The stats a unique's random mods roll from. Heavy Armour uniques can also roll increased Physical
// Damage Reduction (unless noPhysReduction); every non-weapon, non-jewel unique can roll every Resistance
// (26 November 2026: a Unique's price is never its res); poolExclude leaves stats out.
const UNIQUE_RES_STATS = ["fireRes", "coldRes", "lightningRes", "chaosRes", "elementalRes"];
const uniqueModPool = def => def.pool ? [...new Set([...uniquePools[def.pool].map(stat => stat === "speed" && def.slot === "weapon" ? "localSpeed" : stat), ...(def.type === "Heavy Armor" && !def.noPhysReduction ? ["physReduction"] : []), ...(def.slot !== "weapon" && def.pool !== "jewel" ? UNIQUE_RES_STATS : [])])].filter(stat => !def.poolExclude?.includes(stat)) : [];

// `count` different mods from a unique's pool `keys`, weighted like any roll: affixWeight (spawn) times the total of
// the mod's tier odds, then its tier from those odds.
function uniqueModPicks(item, keys, count, level, tierFor = tierForLevel) {
    const profile = tierFor.profile ? tierFor.profile(level, { mods: [] }) : null,
        entries = keys.filter(key => affixDefs[key]).map(key => {
            const odds = profile ? affixTierOdds(key, profile) : null;
            return { key, odds, weight: affixWeight(key, level, item) * (odds ? oddsTotal(odds) : 1) }
        }).filter(entry => entry.weight > 0);
    return weightedPicks(entries, count).map(entry => entry.odds ? affixAt(entry.key, level, pickTier(entry.odds)) : scaledAffix(entry.key, level, tierFor))
}
const forcedTier = tier => Object.assign(() => tier, { profile: () => ({ [tier]: 1 }) });

// A unique's base stats (its base type's implicit for jewellery); [min, max] values roll like normal bases.
// It also gets its named base's Life, Physical Damage taken and weapon implicit when its own base leaves them out.
const UNIQUE_INHERITED_BASE_STATS = ["life", "physTaken"],
    UNIQUE_INHERITED_WEAPON_STATS = ["crit", "stagger", "physical", "lifeOnKill", "spell", "castSpeed", "elemental"];

function uniqueBaseStats(def) {
    const named = equipmentBases[def.slot]?.find(base => base.name === def.baseName),
        inherited = [...UNIQUE_INHERITED_BASE_STATS, ...(def.slot === "weapon" ? UNIQUE_INHERITED_WEAPON_STATS : [])];
    return { ...Object.fromEntries(inherited.filter(stat => named && stat in named).map(stat => [stat, named[stat]])), ...def.base }
}

function rollUniqueBase(def, level, hands, top = false) {
    const defenceRoll = top ? .75 + .25 * Math.random() : Math.random();
    return Object.entries(uniqueBaseStats(def)).map(([stat, value]) => rollBaseStat(stat, value, level, hands, true, defenceRoll, top))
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
// top = in the top quarter of the range.
function rollUniqueValue(range, high = false, top = false) {
    const [min, max] = range,
        step = uniqueRollStep(range),
        luck = top ? .75 + .25 * Math.random() : high ? Math.max(Math.random(), Math.random()) : Math.random();
    return Number((min + Math.round(luck * (max - min) / step) * step).toFixed(3))
}

function rollUniqueEffects(item, def = uniqueDefs[item.uniqueKey], top = false) {
    const keys = rangedUniqueEffects(def);
    if (keys.length) item.uniqueRolls = Object.fromEntries(keys.map(key => [key, rollUniqueValue(def.effect[key], false, top)]));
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
        return String(Number(shown.toFixed(Math.abs(shown) < 1 && shown ? 2 : 1))) // two decimals for tiny shares (0.03%)
    };
    // Abyssal Eye: its rolled lines, each named by the Aura it needs.
    const auraLines = def.auraLines ? (item.auraLines || []).map(line => {
        const spec = def.auraLines[line.i];
        if (!spec) return "";
        const [low, high] = spec.range.map(end => Math.abs(end)).sort((a, b) => a - b);
        return `While you hold ${auras[spec.aura].name}: ` + spec.text.replace(/\{v(%)?\}/g, (match, pct) => {
            const value = show(Math.abs(line.value), pct ? "%" : ""), lo = show(low, pct ? "%" : ""), hi = show(high, pct ? "%" : "");
            return lo === hi ? value : `${value}(${lo}–${hi})`
        })
    }).filter(Boolean) : [];
    return [...def.text, ...(def.setText || []).map(line => `With another Depths Unique: ${line}`)].map(line => line.replace(/\{(\w+)(%more|%less|%)?\}/g, (match, key, mode) => {
        const range = def.effect[key];
        if (range === undefined) return match;
        const value = show(uniqueEffectValue(item, key, def), mode);
        if (!Array.isArray(range)) return value;
        const [low, high] = range.map(end => Number(show(end, mode))).sort((a, b) => a - b);
        return low === high ? value : `${value}(${low}–${high})`
    })).concat(auraLines)
}

// Tracked uniques: an effect that grows with a per-character counter (player.uniqueCounters, kept by
// unique key). Holding Alt on the card shows the running total after the line that names the effect.
// A new tracked effect only needs an entry here: total(per-count value, count) → the bonus, text(total) → its label.
const UNIQUE_TRACKERS = {
    rarePackPhys: { total: (per, count) => per * count, text: total => `Total: +${fmtNum(total)} Physical Damage` },
    // Leech Vessel: the Reserve's fill and whether the save is ready.
    bloodReserve: { total: () => player?.bloodReserve || 0, text: stored => `Blood Reserve: ${fmtNum(Math.floor(stored))} of ${fmtNum(Math.floor(bloodReserveMax()))}, ${bloodSaveCooldown() ? `recovering ${Math.ceil(bloodSaveCooldown())}s` : "ready"}` }
};

// Alt readouts for a unique's effect lines, aligned with uniqueEffectLines ("" where a line has no tracker).
function uniqueTrackerNotes(item) {
    const def = item.rarity === "Unique" && uniqueDefs[item.uniqueKey];
    if (!def) return [];
    const count = player?.uniqueCounters?.[item.uniqueKey] || 0;
    return [...def.text, ...(def.setText || [])].map(line => {
        const key = Object.keys(UNIQUE_TRACKERS).find(key => def.effect[key] !== undefined && line.includes(`{${key}`));
        return key ? UNIQUE_TRACKERS[key].text(UNIQUE_TRACKERS[key].total(uniqueEffectValue(item, key, def), count)) : ""
    })
}
const trackerHtml = note => note ? ` <span class="alt-show unique-tracker">(${escapeHtml(note)})</span>` : "";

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
    if (steadyEstimate) return 0;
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

// Stolen mods (Laak's Logic, Rune of the Trophy) belong to the area they were taken in: dropped whenever
// a map ends or opens and on changing zones, so they never follow you into the next one.
function dropStolenMods() { player.buffs = player.buffs.filter(buff => !buff.key.startsWith("hh:")) }

// Laak's Logic: "more" damage from stolen Brutal / elemental mods.
function hhDamageMore() {
    if (!player.buffs.length) return 1;
    return 1.2 ** hhStacks("brutal") * 1.08 ** (hhStacks("fireborn") + hhStacks("frostborn") + hhStacks("stormborn"))
}

// ----- Energy Shield -----
// A second pool in front of Life. Chaos damage skips it. It recharges ENERGY_SHIELD_RECHARGE of its
// maximum each second, or ENERGY_SHIELD_FAST_RECHARGE after a second without being hit.
const ENERGY_SHIELD_RECHARGE = .03,
    ENERGY_SHIELD_FAST_RECHARGE = .15,
    CI_ES_RECHARGE_MORE = 1.5; // Chaos Inoculation: 50% faster recharge while being hit

function esRechargeWhileHit() { return ENERGY_SHIELD_RECHARGE * (hasChaosInoculation() ? CI_ES_RECHARGE_MORE : 1) }

// Grimrot Methods: flat Life from the passive tree becomes flat Energy Shield, and its % increased Life
// becomes faster Energy Shield recharge (esRechargeFaster).
const treeLifeToEs = () => uniqueStat("treeLifeToEs") > 0;

function esRechargeFaster() { return (treeLifeToEs() ? getPassiveStats().lifePct : 0) + getGearStats().esRecharge + auraStat("esRecharge") }

// Share of maximum Energy Shield recovered per second (gameTick): recharge plus the Cult's
// regeneration. Drowned Warden's Shield reads it unhit and adds esRegenIncreased (with another Depths Unique).
function esRecoveryRate(hit = false, shattered = false) {
    // Void Shell: no recharge (the Cult's regeneration still works).
    // Raise Army reserving from Energy Shield (Eldritch Battery) makes it recharge half as fast.
    const recharge = getReservation().es > 0 ? MINION_ES_RESERVED_RECHARGE : 1;
    // Item slow-downs multiply as "less", so recharge never goes below zero (Bone-Lattice Wraps: less while being Hit).
    // A shattering Depths slam stops the recharge part for a few seconds.
    return ((shattered ? 0 : 1) * (hit ? esRechargeWhileHit() * uniqueStat("esRechargeHitLess") : ENERGY_SHIELD_FAST_RECHARGE) * recharge * (brillianceRank("brl_eldritchBattery") ? 1.2 : 1) * (1 + esRechargeFaster() + uniqueStat("esRechargeFaster")) * uniqueStat("esRechargeLess") * (1 - mapModTotal("playerEsRecharge") / 100) + player.town.cult * townUpgrades.cult.esRegenPct) * (1 + uniqueStat("esRegenIncreased"))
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
    const increased = intelligenceEsPct() - brillianceValue("brl_boneCommander", "es") + getGearStats().globalDefences / 100 + uniqueStat("globalDefences") + boonEsIncrease() + getGearStats().esPct + uniqueStat("esIncreased") + getPassiveStats().energyShieldPct + milestoneBonus() + runeStat("esPct");
    return Math.max(0, Math.floor((gearEs + getPassiveStats().energyShield + uniqueStat("esFlat") + (treeLifeToEs() ? getPassiveStats().life : 0)) * (1 + increased) * uniqueStat("esMore") * (1 + auraStat("esMore")) * more * (1 - mapModTotal("playerEs") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()) + vessel)
}

function getMaxEs() { return Math.max(0, getTotalEs() - getReservation().es) }

// Most Life you can heal to (Glutton's Maw caps it; with Blood Magic your aura reserves part of it).
function getLifeCap() { return Math.max(1, Math.floor(getMaxHp() * (uniqueStat("lifeCap") || 1) * (1 - auraLifePct()))) }

// ----- Magic and Rare monsters -----
function rareMonsterName() { return `${rareNameStarts[roll(0, rareNameStarts.length - 1)]}${rareNameEnds[roll(0, rareNameEnds.length - 1)]}` }

// A map pack's chance to be Rare: the map's expected Rares (MAP_RARES_*) spread over its packs. The Labyrinth Depths keep the per-tier chance.
function mapRareChance(run) { return run.mindscape ? MINDSCAPE_RARES * (1 + mapModTotal("rarePacks") / 100) / MINDSCAPE_PACKS : run.depths ? MONSTER_RARITY_CHANCE.mapRare + MONSTER_RARITY_CHANCE.mapRarePerTier * run.tier : Math.min(MAP_RARES_MAX, MAP_RARES_BASE + MAP_RARES_PER_TIER * run.tier) / mapKillsRequired(run.tier) }

function rollMonsterRarity() {
    if (uniqueMapEffect("allRare")) return "Rare";
    const run = player.mapRun,
        boost = uniqueMapEffect("monsterRarity") || 1,
        rare = player.level < RARE_MONSTER_MIN_LEVEL ? 0 : (run ? mapRareChance(run) : MONSTER_RARITY_CHANCE.rare) * boost * (tomeEffect("rareMonsters") || 1),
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
                mods = shuffle(Object.keys(monsterModDefs)).slice(0, rarity === "Magic" ? roll(1, 2) : roll(3, 4) + (foe.herald ? 2 : 0) + mapModTotal("rareExtraMods"));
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
    prestigeCovet(foe);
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
// This decides how many members are standing for Area hits (packTargets).
function packMemberLife(foe) {
    const size = foe.packSize || 1,
        share = foe.maxHp / size,
        lost = foe.maxHp - foe.hp;
    return Array.from({ length: size }, (_, i) => clamp(share - (lost - i * share), 0, share))
}

// The pack's bars as shown (display only). Area hits spread over the members they strike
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

// An Area hit on the bars: the front standing member takes `main`, the next `struck - 1`
// standing members take `splash` each, and damage past a member's Life spills into the next one.
function spreadPackHit(foe, main, splash, struck) {
    foe.packBars = spreadOnBars(packBarLife(foe), main, splash, struck)
}
function spreadOnBars(bars, main, splash, struck) {
    let carry = 0;
    bars.map((life, i) => i).filter(i => bars[i] > 0).forEach((i, n) => {
        const dealt = carry + (n === 0 ? main : n < struck ? splash : 0);
        carry = Math.max(0, dealt - bars[i]);
        bars[i] = Math.max(0, bars[i] - dealt)
    });
    return bars
}
// Members still standing (bars at 1 Life or more), for Area hits and their ailments.
const standingMembers = foe => Math.max(1, packBarLife(foe).filter(life => life >= 1).length);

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
    const names = { adrenaline: "Adrenaline", brokenFaith: "Apostate's Ward", frenzy: "Frenzy charges", endurance: "Endurance charges", power: "Power charges", knell: "Tolls", shockedKills: "Shocked kills", overloadShock: "Shocked", felineGrace: "Feline Grace", bloodImmune: "Blood Immunity", fortify: "Fortify", elementalOverload: "Elemental Overload", momentum: "Momentum", mistwalk: "Mistwalk", evadeHaste: "Hastened Gait", warSash: "War-Sash", fletchSpent: "Spent Fletching", avarice: "Avarice" };
    return Object.entries(counts).map(([key, info]) => {
        const name = key.startsWith("hh:") ? `${monsterModDefs[key.slice(3)].name} (stolen)` : names[key] || key;
        return { text: `${name}${info.stacks > 1 ? ` ×${info.stacks}` : ""} ${Math.ceil(info.remaining)}s`, title: buffTooltip(key) }
    }).concat(uniqueStat("bloodReserve") && bloodSaveCooldown() ? [{ text: `Vessel recovering ${Math.ceil(bloodSaveCooldown())}s`, title: `Leech Vessel: your Blood Reserve can't save you again for ${Math.ceil(bloodSaveCooldown())} seconds.` }] : [])
      .concat(prestigeBuffRows())
      .concat(heartstone >= 1 ? [{ text: `Heartstone ${formatBig(Math.round(heartstone))} Life`, title: "Damage from Hits still to be taken (Dran's Heartstone). Kills remove part of it." }] : [])
}

// Hover text for every entry in the Buffs list. Any new buff needs a line here.
function buffTooltip(key) {
    if (key.startsWith("hh:")) return `Stolen from a Rare monster (Laak's Logic): ${monsterModDefs[key.slice(3)].hh}.`;
    return {
        adrenaline: "Adrenaline: 20% increased Attack Speed, 5% increased Life Regeneration.",
        avarice: `Avarice: ${Math.round(PRESTIGE_AVARICE_MORE * 100)}% more Damage. Slaying a Coveted monster grants it for ${PRESTIGE_AVARICE_SECONDS} seconds (The Shade Covets).`,
        brokenFaith: `Apostate's Ward: ${Math.round(uniqueStat("brokenFaith") * 100)}% increased Chaos Damage.`,
        knell: `Each Toll: ${Math.round(KNELL_SPEED * 100)}% increased Attack and Cast Speed (up to ${KNELL_MAX}).`,
        shockedKills: `Each Shocked kill: adds 1 to 15 Lightning Damage (up to ${SHOCKED_KILL_MAX}).`,
        overloadShock: `You are Shocked: you take ${Math.round(SHOCK_EFFECT * 100)}% more Damage from Hits.`,
        felineGrace: "Feline Grace: 100% increased Evasion Rating.",
        bloodImmune: "Blood Immunity: immune to monster attacks. The save also cleared all damage still to be taken.",
        fortify: `Fortify: ${Math.round(Math.min(FORTIFY_LESS_CAP, FORTIFY_LESS * fortifyEffect()) * uniqueStat("fortifyEffectMore"))}% less Damage taken from Hits. Marauder Melee hits without a shield grant it for ${FORTIFY_DURATION} seconds; with a shield, his Blocks do.`,
        momentum: `Momentum: ${Math.round((skills.whirlingBlades.effects.momentum.speed) * 100)}% increased Attack Speed with Whirling Blades. Each kill grants it for ${skills.whirlingBlades.effects.momentum.duration} seconds.`,
        mistwalk: `Mistwalk: enemies have ${Math.round(uniqueStat("mistwalk") * 100)}% less Accuracy (half against bosses). Evading a Hit grants it for ${MISTWALK_SECONDS} seconds.`,
        evadeHaste: `Hastened Gait: ${Math.round(uniqueStat("evadeHaste") * 100)}% increased Attack Speed. Evading a Hit grants it for ${EVADE_HASTE_SECONDS} seconds.`,
        warSash: `Each stack: ${Math.round(uniqueStat("killSpeedStacks") * 100)}% increased Attack Speed (up to ${WAR_SASH_STACKS}). Each kill grants one for ${WAR_SASH_SECONDS} seconds.`,
        fletchSpent: `Spent Fletching: no Frenzy Charges, and none can be gained. Spending one to blunt a big Hit locks them for ${FLETCH_SECONDS} seconds.`,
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
        aftershock: "Aftershock: part of the hit erupts again a few seconds later, as the same damage."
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

// Gear rares carry 3–4 mods (Exalt up to 4); rare maps carry 4–6 (Exalt up to 6). Atan-touched gear holds its own cap.
function maxMods(item) { return isMapItem(item) ? 6 : item?.modCap || 4 }

// ----- Atan-touched items (Mindscape drops) -----
// A Rare gear or jewel drop that comes out Atan-touched gets a mod cap of 5 or 6 (item.modCap, 1 in ATAN_SIX_SHARE
// six) and drops with that many mods. The cap stays whatever is done to the item: every Mote, the Crafting Bench and
// the Interweaver (it keeps its base's) read maxMods and maxSideMods. Never on Uniques. cap: force 5 or 6.
function atanTouch(item, chance, cap = null) {
    if (item?.rarity !== "Rare" || isMapItem(item) || item.slot === "heirloom" || Math.random() >= chance) return item;
    item.modCap = cap || (Math.random() < ATAN_SIX_SHARE ? 6 : 5);
    while (item.mods.length < item.modCap) {
        const added = rollAffixes(item, item.modCap - item.mods.length, itemModLevel(item), { tierFor: unidentifiedTier });
        if (!added.length) break;
        item.mods.push(...added)
    }
    item.name = buildItemName(item);
    return item
}
// ----- Search text: the lines an item's card shows, for every item search (War Chest, Labyrinth maps) -----
// Name, base and type, tags (Twisted, Mirrored, Atan-touched, Atan's Slot), enchantment, base stats, mods, Atan's
// Slot and a Unique's effect lines; maps add biome and tier. Unidentified items give only what their card shows.
function itemSearchLines(item) {
    const map = isMapItem(item), shown = !item.unidentified,
        base = (item.base || []).map(mod => mod.key === "spellDamage" || map ? mod : { ...mod, value: localDefenceValue(item, mod) });
    return [
        item.name, item.baseName, item.type, item.rarity, map ? (item.bossKey ? "Boss Key" : labyrinthBiomes[item.biome]?.name) : slotLabels[item.slot],
        ...(map ? (item.mindscape ? ["Mindscape XI"] : [`Tier ${item.mapTier}`, `T${item.mapTier}`]) : []),
        !shown && "Unidentified", item.corrupted && "Twisted", item.mirrored && "Mirrored", item.modCap && "Atan-touched", item.atan && "Atan's Slot",
        ...[item.enchant, ...base, ...(item.mods || []), item.atan?.mod].filter(Boolean).map(formatModPlain),
        ...(shown ? uniqueEffectLines(item).map(line => line.replace(/\(-?[\d.]+–-?[\d.]+\)/g, "")) : []) // ranges show only on Alt
    ].filter(Boolean)
}

// The thin eye mark beside an Atan-touched item's name.
const atanTouchedMark = item => item?.modCap ? `<img class="atan-touched" src="icons/motes/mirror.png" alt="" data-tip="Atan-touched: holds up to ${item.modCap} modifiers">` : "";

// ----- Atan's Slot (Atan's Mote, 2026-11-23) -----
// item.atan = { side: "prefix" | "suffix", mod: null | mod, origin: null | "crafted" | "rolled" }: a fifth line apart from
// the item's mods. Only the bench's Atan's Slot actions (town.js) change it; stats, local defences and the duplicate
// rules read it through modsWithAtan, so neither the slot nor the mods can repeat a stat or its group.
//   Crafted: the exact mod chosen at the bench; Ascendant raises it to Augmented, Transcendent to Holy, Holy rerolls it.
//   Rolled: Havoc or Targeted Reroll on the slot alone, chase mods included (a tenth as likely on a Unique). It changes
//   only by rolling again; only a Void Mote empties it, and the bench can't craft over it.
const modsWithAtan = item => item.atan?.mod ? [...item.mods, item.atan.mod] : item.mods;
const ATAN_SLOT_TIP = "Atan's Slot: its own slot, apart from the item's mods. Only the Crafting Bench's Atan's Slot actions change it: Havoc, Null, the bench's other crafts and every other Mote leave it alone.\nCrafted: a mod you choose. Ascendant raises it to Augmented, Transcendent to Holy, and Holy rerolls its values.\nRolled: Havoc or Targeted Reroll on the slot alone, chase mods included. Only a Void Mote empties it.\nItems with a filled slot can't be interwoven.";
// The slot's line on item cards and the bench (pick = the bench's clickable line that focuses it).
function atanLineHtml(item, pick = false) {
    if (!item.atan) return "";
    const { side, mod, origin } = item.atan;
    return `<div class="atan-line${mod ? "" : " empty"}${pick ? " atan-pick" : ""}"${pick ? ` data-atan-focus data-tip="Click to work on Atan's Slot alone"` : ` data-tip="${escapeHtml(ATAN_SLOT_TIP)}"`}><img class="atan-eye" src="icons/motes/mirror.png" alt="">${mod ?
        `<span class="atan-mod">${formatMod({ ...mod, crafted: false })}</span><span class="atan-label">Atan's Slot · ${origin === "rolled" ? "Rolled" : "Crafted"}</span>` :
        `<span class="atan-mod"><i class="mod-side">(${side === "prefix" ? "p" : "s"})</i> Atan's Slot: empty</span><span class="atan-label">Craft or roll it at the Bench</span>`}</div>`
}

// An Atan-touched item re-rolls one short of its own cap, or full, as other gear does.
function rareModCount(item) { return isMapItem(item) ? roll(4, 6) : item?.modCap ? roll(item.modCap - 1, item.modCap) : roll(3, 4) }

function mapKillsRequired(tier) { return 45 + 5 * tier }

// Map monsters' Life (or, with kind "damage", damage) multiplier for a tier.
function mapMonsterPower(tier, kind = "life") { return (kind === "damage" ? MAP_TIER_DAMAGE_GROWTH : MAP_TIER_GROWTH) ** (tier - 1) }

// The Labyrinth Depths keep the older linear curve: Life multiplier for a tier; pass "damage" for damage.
function depthsMonsterPower(tier, kind = "life") { return 1 + (kind === "damage" ? MAP_TIER_DAMAGE : MAP_TIER_POWER) * (tier - 1) }

// Which tier band (0 Entry, 1 Middle, 2 Deep) a map tier is in; indexes the BOSS_KEY_SIGILS and LAB_ENRAGE_SECONDS lists.
const mapBandIndex = tier => MAP_TIER_BANDS.findIndex(band => tier <= band.maxTier);

function mapItemLevel(tier) { return MAX_LEVEL + 2 * tier }
// The item level of drops at a Ruin rank: Tier 10's at rank 0, fast early (RUIN_ITEM_LEVEL_FAST), then slower, up to ITEM_LEVEL_CAP.
function ruinItemLevel(rank) {
    const [fastRanks, fast] = RUIN_ITEM_LEVEL_FAST, r = Math.max(0, rank);
    return Math.min(ITEM_LEVEL_CAP, Math.floor(mapItemLevel(MAX_MAP_TIER) + fast * Math.min(r, fastRanks) + RUIN_ITEM_LEVEL_SLOW * Math.max(0, r - fastRanks) + 1e-9))
}
// A run's drop item level: Ruin maps, Mindscapes and the Depths go by their Ruin rank, other maps by their tier.
// bonus: bosses and rewards add 2, never past ITEM_LEVEL_CAP.
function runItemLevel(run, bonus = 0) {
    const level = run && (run.infinite || run.mindscape || run.depths) ? ruinItemLevel(runInfiniteRank(run)) : mapItemLevel(run?.tier || MAX_MAP_TIER);
    return Math.min(ITEM_LEVEL_CAP, level + bonus)
}

// Higher map tiers roll Greater and Exalted map mods more often.
function mapModTier(mapTier, mindscape = false) {
    const rollValue = Math.random(),
        exalted = .03 + .02 * mapTier;
    // Mindscape mods reach the Abyssal tier ("Divine" internally).
    if (mindscape) return rollValue < .08 ? "Divine" : rollValue < .30 ? "Exalted" : rollValue < .65 ? "Greater" : "Lesser";
    if (rollValue < exalted) return "Exalted";
    if (rollValue < exalted + .40) return "Greater";
    return "Lesser"
}

// Mindscape mods grow MINDSCAPE_MOD_GROWTH per Infinite rank, up to the mod's ceiling (open-ended mods have none).
function mapModValue(key, tier, rollFraction) {
    const def = mapModDefs[key],
        [min, max] = def.tiers[clamp(tierOrder.indexOf(tier), 0, def.tiers.length - 1)],
        value = (min + rollFraction * (max - min)) * (def.mindscape ? 1 + MINDSCAPE_MOD_GROWTH * infiniteRunRank() : 1);
    return Math.round(Math.min(value, def.ceiling ?? Infinity))
}
// A Mindscape's mods at the Infinite rank you run at now.
function refreshMindscapeMods(item) {
    if (item?.mindscape) item.mods.forEach(mod => { if (mapModDefs[mod.key] && Number.isFinite(mod.roll)) mod.value = mapModValue(mod.key, mod.tier, mod.roll) })
}
// The map mods an item can roll: Mindscapes roll only Mindscape mods, every other map only the rest.
const mapModPool = item => Object.keys(mapModDefs).filter(key => Boolean(mapModDefs[key].mindscape) === Boolean(item?.mindscape));

function makeMapMod(key, mapTier) {
    const tier = mapModTier(mapTier, mapModDefs[key].mindscape),
        rollFraction = Math.random(),
        mod = { key, tier, roll: rollFraction, value: mapModValue(key, tier, rollFraction) };
    if (key === "monsterElemental") mod.element = ["fire", "cold", "lightning"][roll(0, 2)];
    else if (mapModDefs[key].element) mod.element = mapModDefs[key].element;
    return mod
}

// Rolls `count` different map mods that `item` doesn't already have, keeping its prefix/suffix limits.
function rollMapMods(item, count) {
    const existing = item.mods.map(mod => mod.key),
        entries = mapModPool(item).filter(key => !existing.includes(key)).map(key => ({ key, weight: 1, side: mapModDefs[key].side }));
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

// A Mindscape: always Rare, Tier 10, Mindscape mods only (see MINDSCAPE_SHARE).
function makeMindscape(biome = randomBiome()) {
    const item = { ...makeMap(MAX_MAP_TIER, "Normal", biome), mindscape: true, rarity: "Rare", baseName: `${labyrinthBiomes[biome].name} Mindscape` };
    item.mods = rollMapMods(item, rareModCount(item));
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
// A Boss Key also shows the damage per second that kills its boss before the enrage.
const mapEffectText = item => [...(item?.bossKey ? [`DPS needed: ${formatBig(bossKeyDpsNeeded(item))} (boss Life ÷ its ${labEnrageSeconds(item.mapTier)}s enrage)`] : []), ...(uniqueMapDefs[item?.uniqueMapKey]?.text || []), ...(item?.tomes || []).map(key => `${TOME_DEFS[key].name}: ${TOME_DEFS[key].text}`)];

function mapModYield(mod, field) {
    return mapModDefs[mod.key]?.[field]?.[Math.max(0, tierOrder.indexOf(mod.tier))] || 0
}

// Item Quantity / Item Rarity (%) a map gives: a base from its tier plus every mod's share.
function getMapQuantity(item) { return item.uniqueMapKey ? UNIQUE_MAP_QUANTITY : MAP_TIER_QUANTITY * item.mapTier + item.mods.reduce((sum, mod) => sum + mapModYield(mod, "quantity"), 0) }

function getMapRarity(item) { return item.uniqueMapKey ? UNIQUE_MAP_RARITY : MAP_TIER_RARITY * item.mapTier + item.mods.reduce((sum, mod) => sum + mapModYield(mod, "rarity"), 0) + (item.mindscape ? MINDSCAPE_RARITY : 0) }

// Every gear drop is a cascade, like PoE: it rolls for Unique first (UNIQUE_DROP_CHANCE, see defeatEnemy),
// then for Rare, then for Magic, and is Normal if every roll fails. In zones the Rare and Magic chances climb
// with item level, so low zones drop mostly Normal and Magic gear: Rare 4% -> 37% and Magic 40% -> 80% from
// item level 1 to 50. In maps the Rare chance is MAP_RARE_BASE plus MAP_RARE_PER_ILVL per item level over 50 (Tier 1
// 70.5%, Tier 10 93%), at most MAP_RARE_CAP; the rest is Magic and Normals never drop. Item Rarity multiplies the odds
// of the Rare roll (half of it for Magic), so it never passes 100%.
const UNIQUE_DROP_CHANCE = .015, EARLY_UNIQUE_MORE = 3; // Zones 1-2 roll uniques 3x as often (4.5%)

const rarityOdds = (chance, bonus) => chance * (1 + bonus) / (1 + chance * bonus);

function rollLootRarity(itemLevel, rarityBonus, inZone = true) {
    const t = clamp((itemLevel - 1) / (MAX_LEVEL - 1), 0, 1),
        rareChance = rarityOdds(rarityOdds(inZone ? .04 + .33 * t : Math.min(MAP_RARE_CAP, MAP_RARE_BASE + MAP_RARE_PER_ILVL * (itemLevel - MAX_LEVEL)), rarityBonus), tormentScale(TORMENT_RARE) - 1),
        magicChance = inZone ? rarityOdds(.40 + .40 * t, rarityBonus * .5) : 1;
    return Math.random() < rareChance ? "Rare" : Math.random() < magicChance ? "Magic" : "Normal"
}

// Items in the pack (worn gear doesn't take pack space).
function packCount() { return player.inventory.filter(item => !equippedSlotForItem(item)).length }

function getItem(id) { return player.inventory.find(item => item.id === id) || player.maps.find(item => item.id === id) }

// Also finds items in the War Chest, for display only (getItem leaves them out so nothing can
// craft or sell them in place).
function findItem(id) { return getItem(id) || warbandEntryById(id)?.item || companyItemById(id) || roamerItemById(id) || vendorItemById(id) }

function getEquippedItem(slot) { return getItem(player.equipped[slot]) }

// Heirloom slots: the second one opens with the Infinite Tier (the Tier 10 boss).
// Chase Heirlooms are Unique-Equipped: two different ones can be worn, never two of the same.
const HEIRLOOM_SLOTS = ["heirloom", "heirloom2"],
    heirloomSlotOpen = slot => slot !== "heirloom2" || infiniteUnlocked(),
    isChaseHeirloom = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.chase),
    // One copy only: chase Heirlooms and Uniques marked oneCopy (the Abyssal Eye, Laak's Sleepless Eye, Atan's Tear).
    isOneCopyUnique = item => isChaseHeirloom(item) || Boolean(item?.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.oneCopy),
    // The worn Heirloom that blocks off-hands (Gravewake Ichor), if any.
    ichorItem = () => HEIRLOOM_SLOTS.map(getEquippedItem).find(item => item?.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.noOffhand);

// Legendary Uniques: only one can be worn at a time. legendaryWornElsewhere gives the Legendary worn in another slot, if any.
const isLegendary = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.legendary),
    legendaryWornElsewhere = (item, slot) => isLegendary(item) ? Object.keys(player.equipped).filter(other => other !== slot).map(getEquippedItem).find(worn => isLegendary(worn) && worn !== item) : undefined;

// True if the other Heirloom slot already holds this same chase Heirloom.
function chaseHeirloomWorn(item, slot) {
    const other = getEquippedItem(slot === "heirloom" ? "heirloom2" : "heirloom");
    return isOneCopyUnique(item) && other?.uniqueKey === item.uniqueKey && other !== item
}

