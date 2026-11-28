// ---------------------------------------------------------------------------------------------
// The Atanhoa Web: one passive tree shared by every class (2026-11-18 rework).
//
// Shape (built by buildPassiveWeb in js/stats.js; positions are computed, never typed in):
//   - Six sectors around the centre, by attribute: Intelligence at the top, then clockwise Dex / Int,
//     Dexterity, Str / Dex, Strength, Str / Int. Each class starts in its own pure sector; the three
//     hybrid sectors keep room at the centre for a future class's start (`reserved` names it; nothing is drawn yet).
//   - Three rings of travel nodes join the sectors. Every second travel node is an attribute node; the
//     rest carry the sector's home defences (`travel`). Crossing a hybrid on the inner ring takes more steps
//     than crossing a pure sector, so each class is pulled toward home first.
//   - Node jobs (2026-11-21 restructure): travel gives defences and attributes, Notables and Masteries give
//     power (a defence loop's give defence), Keystones are trade-offs.
//   - Pure sectors: two early loops (one Notable each, no Mastery) between the inner and middle ring,
//     two outer loops (one Notable and a Mastery each) between the middle and outer ring, a centre road
//     out to the Keystone, and two long branches on the rim (one with maximum resistance).
//   - Hybrid sectors: a woven lattice on the middle band (two rows, five columns), entered and left at
//     three points each, with two Notables (each with its own Mastery) and an optional centre Notable.
//     Two crossroads (short roads from the inner ring to the middle ring) hold the defence each nearby
//     pure sector lacks. Str / Dex also has two rim branches (Fervour, Whirling Death).
//   - Keystones sit on the rim, past the outer ring: two per sector (one in Dexterity). Lone Keystones stand on their
//     own near the middle ring: two in Strength, one in every other sector. Old Keystones without a drawback
//     (Echoing Incantation, Barrage, Whirling Death, Folk Hero, Unbreakable, Plaguewind) are Notables.
//   - A loop, lattice cluster or branch can hold extra Notables (`more`) on its other nodes.
//   - Masteries: a crest in the middle of a cluster. Taking any of the cluster's Notables opens it;
//     choosing one of its effects is free, changing it costs MASTERY_CHANGE_GOLD. Each effect of a
//     Mastery type can be held once on the whole tree (two Fire Masteries can't both take the same one).
//   - Every node costs 1 point and must touch your start or a node you hold. No level gates, no Keystone cap.
//   - New sectors, rings or classes are added here; later content grows outward from the rim.
//
// `stats` use the stat names in passiveStatLabels (js/data.js).
// ---------------------------------------------------------------------------------------------
// MASTERY_SWAPS: Masteries whose type changed, by the save version that changed them; a save from before loses
// those picks (choosing again is free). 1 (2026-11-26): Twin Fury's and Bloodlust's swapped (Leech / Attack).
const MASTERY_VERSION = 1, MASTERY_SWAPS = { 1: ["pm_twinFury", "pm_bloodlust"] };
const PASSIVE_TREE_VERSION = 2; // raised when the tree is rebuilt: saves from an older version get every point refunded once
const PASSIVE_LAYOUT = {
    scale: 4.8, // web units per layout unit below (spacing between nodes)
    loopScale: 4.06, // the same for a loop's size, kept apart so spreading the tree out doesn't grow its loops
    sky: 1.13, // the Astrolabe backdrop's rim, as a share of the outermost node's reach (open sky past the Keystones)
    start: 58, // radius of each class start
    rings: [120, 280, 440], // inner, middle and outer ring
    middle: [160, 200, 240], // the inner road from the inner ring to the middle ring
    outerRoad: [320, 360, 400], // a pure sector's centre road from the middle ring to the outer ring
    border: [333, 387], // the road on each sector border, middle ring to outer ring
    lattice: [330, 390], // a hybrid lattice's two rows
    keystone: [485, 525, 570], // two approach nodes, then the Keystone
    branch: [480, 515, 550, 590], // three approach nodes, then the branch's Notable
    crossroads: [165, 200, 235], // a hybrid's crossroads, inner ring to middle ring
    lone: [310, 345], // a pure sector's lone Keystone: approach node, then the Keystone (off the middle ring)
    loneHybrid: 228, // a hybrid's lone Keystone, off the inner road
    stacker: [305, 5], // a pure sector's attribute Notable: radius and degrees off the centre, one step past the middle ring
    stackerKeystone: [340, 3] // its attribute-stacking Keystone, one step further out
};
const MASTERY_CHANGE_GOLD = 5000;
const ATTRIBUTE_NODE = { single: 10, hybrid: 5 }; // an attribute travel node: +10 of a pure sector's attribute, +5 / +5 in a hybrid

// Where each class starts (its pure sector) and the key prefix of its start node.
const passiveStarts = {
    witch: { prefix: "wit", sector: "int", title: "Witch's Heart" },
    ranger: { prefix: "ran", sector: "dex", title: "Ranger's Heart" },
    marauder: { prefix: "mar", sector: "str", title: "Marauder's Heart" }
};

// Clockwise from the top. angle: the sector's centre (degrees, -90 = straight up). Node rules (2026-11-21 restructure):
//   - travel: the sector's home defences, used in turn by every travel node that isn't an attribute node (rings, roads,
//     Keystone and branch approaches). No damage on travel.
//   - early / outer: loops (key, title, small = the loop's small node stats, stats = the Notable, mastery = type key,
//     more = extra Notables that take other nodes of the loop and share its Mastery). Notables carry the loop's power;
//     a loop holds at most 3 Notables. Branches and lattice clusters take `more` too.
//   - lattice: hybrids only; clusters are its two end Notables (first = the side at the lower angle), centre an
//     optional Notable that joins cluster 0.
//   - crossroads (hybrids): two short roads from the inner ring to the middle ring, one on each side of the sector,
//     each holding the defence its nearby pure sector lacks (first = the side at the lower angle).
//   - keystones: on the rim (depth: extra approach nodes). lone: a Keystone on its own, one step off the middle
//     ring in a pure sector or off the inner road in a hybrid (side -1 = the lower angle, 1 = the higher).
//   - stacker (pure sectors): a lone Notable of +20 to the sector's attribute, one step past the middle ring; its
//     `keystone` (the attribute-stacking Keystone) sits one step further out.
const passiveSectors = [
    { key: "int", angle: -90, attrs: ["int"], title: "Intelligence", text: "Spells, Energy Shield, Lightning and Cold", glow: ["es", "spell"],
        travel: [{ energyShieldPct: .06 }, { lifePct: .06 }, { energyShield: 25, physDr: .03 }, { lifePct: .05 }, { elementalRes: 6 }],
        early: [
            { key: "arcanePotency", title: "Arcane Potency", small: { spell: .04 }, stats: { spell: .16, spellDamage: 4 },
                more: [{ key: "archmagesWill", title: "Archmage's Will", stats: { spell: .12, castSpeed: .04, manaOnKillPct: .02 } }, { key: "arcaneTorrent", title: "Blightweaver", stats: { chaos: .25 } }] },
            { key: "elementalAttunement", title: "Emberweaver", small: { elemental: .04 }, stats: { fire: .25 },
                more: [{ key: "stormweaver", title: "Stormweaver", stats: { lightning: .25, shockEffect: .15 } }, { key: "frostweaver", title: "Frostweaver", stats: { cold: .25 } }] }],
        outer: [
            { key: "archonsAegis", title: "Archon's Aegis", small: { energyShieldPct: 0.1 }, stats: { energyShieldPct: 0.32, energyShield: 80, physDr: .12 }, mastery: "energyShield",
                more: [{ key: "wardingSigils", title: "Warding Sigils", stats: { energyShield: 120, elementalRes: 8, physDr: .08 } }, { key: "etherealBarrier", title: "Ethereal Barrier", stats: { energyShieldPct: 0.2, chaosRes: 10, physDr: .08 } }] },
            { key: "resonance", title: "Resonance", small: { spellCrit: 1 }, stats: { spellCrit: 3, critMulti: .25 }, mastery: "spell",
                more: [{ key: "searingInsight", title: "Searing Insight", stats: { spellCrit: 4, spell: .06 } }, { key: "channeling", title: "Channeling", stats: { castSpeed: .08, critMulti: .10 } }] }],
        keystones: [
            { key: "chaosInoculation", title: "Chaos Inoculation", stats: { chaosInoculation: 1 }, depth: 1 },
            { key: "elementalOverload", title: "Elemental Overload", stats: { elementalOverload: .40 } }],
        lone: [{ key: "zealotsOath", title: "Zealot's Oath", stats: { zealotsOath: 1 }, side: -1 }],
        stacker: { key: "learned", title: "Learned", stats: { int: 20 }, side: 1, keystone: { key: "mindAscendant", title: "Mind Ascendant", stats: { mindAscendant: 1 } } },
        branches: [
            { key: "purityOfElements", title: "Purity of Elements", stats: { maxRes: 1, elementalRes: 8 },
                more: [{ key: "astralFortitude", title: "Astral Fortitude", stats: { lifePct: .06, chaosRes: 8 } }] },
            { key: "echoingIncantation", title: "Echoing Incantation", stats: { doubleCast: .15 },
                more: [{ key: "deepWell", title: "Deep Well", stats: { spell: .08, manaPct: .10, manaCostReduction: .08 } }] }] },
    { key: "dexInt", angle: -30, attrs: ["dex", "int"], title: "Dex / Int", text: "Chaos, Poison and damage over time", glow: ["chaos", "crit"], reserved: "Assassin",
        travel: [{ evasionPct: .05, energyShieldPct: .04 }, { lifePct: .05 }, { chaosRes: 8 }, { lifePct: .04 }],
        crossroads: [
            [{ evasionPct: .10 }, { chaosRes: 10 }, { evasionPct: .08, lifePct: .02 }], // the Intelligence side: Evasion for the Witch
            [{ energyShield: 25 }, { chaosRes: 10 }, { energyShieldPct: .08 }]], // the Dexterity side: Energy Shield for the Ranger
        lattice: { small: { chaos: .05 }, clusters: [
            // The spell cluster sits on the Witch's side, the attack cluster on the Ranger's.
            { key: "malediction", title: "Malediction", stats: { chaos: .14, dotDamage: .12 }, mastery: "chaos",
                more: [{ key: "voidSiphon", title: "Void Siphon", stats: { chaos: .12, esLeech: .004 } }, { key: "entropy", title: "Entropy", stats: { dotDamage: .18 } }] },
            { key: "venomCraft", title: "Venom Craft", stats: { chaos: .20, dotDamage: .06 }, mastery: "affliction",
                more: [{ key: "toxicTips", title: "Toxic Tips", stats: { chaos: .16, dotDamage: .10 } }, { key: "witheringTouch", title: "Withering Touch", stats: { dotDamage: .14, attackSpeed: .03 } }] }],
            centre: { key: "plaguewind", title: "Plaguewind", stats: { chaos: .20, lightning: .20, physical: -.15 } } },
        keystones: [
            { key: "glassCannon", title: "Glass Cannon", stats: { spellCritMore: .50, lessLifeEs: .20 } },
            { key: "voidPact", title: "Void Pact", stats: { chaos: .25, esLeech: .01, lifePct: -.10 } }],
        lone: [{ key: "perfectAgony", title: "Perfect Agony", stats: { perfectAgony: .10 }, side: 1 }] },
    { key: "dex", angle: 30, attrs: ["dex"], title: "Dexterity", text: "Bows, Evasion and Critical Strikes", glow: ["evasion", "crit"],
        travel: [{ evasionPct: .08 }, { lifePct: .07 }, { evasion: 40 }, { lifePct: .07 }, { elementalRes: 6 }],
        early: [
            { key: "archery", title: "Archery", small: { physical: .04, lifePct: .02 }, stats: { bowDamage: .20, attackSpeed: .04 },
                more: [{ key: "steadyAim", title: "Keen Edge", stats: { physical: .20, attackSpeed: .03 } }, { key: "envenomedTips", title: "Envenomed Tips", stats: { damage: 5, chaos: .18 } }] },
            { key: "fleetFoot", title: "Fleet Foot", small: { evasionPct: .05, lifePct: .02 }, stats: { evasionPct: .18, lifePct: .04 },
                more: [{ key: "phantom", title: "Phantom", stats: { evasionPct: .10, regenPct: .003 } }, { key: "untouchable", title: "Untouchable", stats: { evasionPct: .10, lifePct: .04 } }] }],
        outer: [
            { key: "killerInstinct", title: "Killer Instinct", small: { crit: 1, lifePct: .02 }, stats: { crit: 3, critMulti: .20 }, mastery: "critical",
                more: [{ key: "precision", title: "Precision", stats: { crit: 3, attackSpeed: .03 } }, { key: "assassinsMark", title: "Assassin's Mark", stats: { critMulti: .25 } }] },
            { key: "piercingShots", title: "Piercing Shots", small: { bowDamage: .05, lifePct: .02 }, stats: { bowDamage: .18, physical: .10 }, mastery: "bow",
                more: [{ key: "hailOfArrows", title: "Storm Fletching", stats: { lightning: .22, bowDamage: .06, shockEffect: .15 } }, { key: "frostFletching", title: "Frost Fletching", stats: { cold: .22, bowDamage: .06 } }] }],
        keystones: [{ key: "acrobatics", title: "Acrobatics", stats: { maxEvade: 10, evadeFlat: 5, noArmour: 1 } }],
        lone: [{ key: "ironReflexes", title: "Iron Reflexes", stats: { ironReflexes: 1, maxEvade: -35 }, side: 1 }],
        stacker: { key: "lithe", title: "Lithe", stats: { dex: 20 }, side: -1, keystone: { key: "flowingForm", title: "Flowing Form", stats: { flowingForm: 1, maxEvade: -5 } } },
        branches: [
            { key: "tempered", title: "Tempered", stats: { maxRes: 1, lifePct: .05, elementalRes: 5 },
                more: [{ key: "survivalist", title: "Survivalist", stats: { lifePct: .05, chaosRes: 8 } }] },
            { key: "eagleEye", title: "Eagle Eye", stats: { critMulti: .25, crit: 2 },
                more: [{ key: "barrage", title: "Barrage", stats: { bowDoubleStrike: .15 } }] }] },
    { key: "strDex", angle: 90, attrs: ["str", "dex"], title: "Str / Dex", text: "Dual wielding, one-handed speed and Leech", glow: ["speed", "life"], reserved: "Duelist",
        travel: [{ lifePct: .06 }, { armourPct: .05, evasionPct: .05 }, { elementalRes: 6 }],
        crossroads: [
            [{ armourPct: .12 }, { elementalRes: 8 }, { lifePct: .05 }], // the Dexterity side: Armour and Life for the Ranger
            [{ evasionPct: .12 }, { elementalRes: 8 }, { regenPct: .004 }]], // the Strength side: Evasion and Life Regeneration for the Marauder
        lattice: { small: { oneHandDamage: .05 }, clusters: [
            { key: "twinFury", title: "Twin Fury", stats: { dualWieldSpeed: .10, oneHandDamage: .10 }, mastery: "leech",
                more: [{ key: "afflictedBlade", title: "Afflicted Blade", stats: { dualWieldSpeed: .06, chaos: .12, chaosLeech: .01 } }, { key: "flurry", title: "Flurry", stats: { dualWieldSpeed: .10, oneHandDamage: .10, leech: .005 } }] },
            { key: "bloodlust", title: "Bloodlust", stats: { leech: .006, oneHandDamage: .16, lifeOnKillPct: .01 }, mastery: "attack",
                more: [{ key: "adrenalineRush", title: "Adrenaline Rush", stats: { attackSpeed: .07, lifeOnKillPct: .01 } }, { key: "bladeDancer", title: "Blade Dancer", stats: { oneHandDamage: .14, attackSpeed: .03 } }] }],
            centre: { key: "dualWieldTraining", title: "Dual Wield Training", stats: { dualWield: 1, dualWieldSpeed: .05 } } },
        keystones: [
            { key: "rampage", title: "Rampage", stats: { attackSpeedMore: .10, armourPct: -.15, evasionPct: -.15 } },
            { key: "deadeye", title: "Deadeye", stats: { critMore: .30, nonCritPenalty: .20 } }],
        lone: [{ key: "recoup", title: "Recoup", stats: { recoup: .30 }, side: 1 }],
        branches: [ // Fervour on the Dex side, Whirling Death on the Str side
            { key: "fervour", title: "Fervour", stats: { attackSpeed: .08, dualWieldSpeed: .06 } },
            { key: "whirlingDeath", title: "Whirling Death", stats: { oneHandDamage: .25, dualWieldSpeed: .12 } }] },
    { key: "str", angle: 150, attrs: ["str"], title: "Strength", text: "Life, Armour, two-handed and Physical", glow: ["life", "fire"],
        travel: [{ lifePct: .06 }, { armourPct: .10 }, { lifePct: .05 }, { chaosRes: 10 }, { lifePct: .06 }, { elementalRes: 6 }],
        early: [
            { key: "thickSkin", title: "Thick Skin", small: { lifePct: .06 }, stats: { lifePct: .15 },
                more: [{ key: "warpaint", title: "Warpaint", stats: { lifePct: .08, maxEndurance: 1, fortifyEffect: .15 } }, { key: "vigour", title: "Vigour", stats: { lifePct: .06, regenPct: .004 } }] },
            { key: "brutality", title: "Brutality", small: { physical: .04 }, stats: { physical: .18, critMulti: .10 },
                more: [{ key: "titansGrip", title: "Titan's Grip", stats: { twoHandMeleeDamage: .20, physical: .06, leech: .004 } }, { key: "hoarfrost", title: "Rimeblood", stats: { cold: .20 } }] }],
        outer: [
            { key: "graniteFlesh", title: "Granite Flesh", small: { armourPct: .08 }, stats: { armourPct: .25 }, mastery: "armour",
                more: [{ key: "stoneSkin", title: "Stone Skin", stats: { damageReduction: .08, chaosRes: 20 } }, { key: "bulwark", title: "Bulwark", stats: { armourPct: .12, regenPct: .003 } }] },
            { key: "burningBlood", title: "Burning Blood", small: { fire: .05 }, stats: { fire: .22 }, mastery: "fire",
                more: [{ key: "glacialCore", title: "Glacial Core", stats: { cold: .22 } }, { key: "executioner", title: "Executioner", stats: { executeDamage: .18, elemental: .06 } }] }],
        keystones: [
            { key: "tribalFury", title: "Tribal Fury", stats: { tribalFury: .20, lifePct: -.10 } },
            { key: "brutesCovenant", title: "Brute's Covenant", stats: { brutesCovenant: .30 } }],
        lone: [
            { key: "resoluteTechnique", title: "Resolute Technique", stats: { resoluteTechnique: .20 }, side: -1 },
            { key: "unflinching", title: "Unflinching", stats: { unflinching: .20 }, side: 1 }],
        stacker: { key: "beef", title: "Beef", stats: { str: 20 }, side: 1, keystone: { key: "mightUnbound", title: "Might Unbound", stats: { mightUnbound: 1 } } },
        branches: [
            { key: "purityOfIron", title: "Purity of Iron", stats: { maxRes: 1, chaosRes: 8 },
                more: [{ key: "unbreakable", title: "Unbreakable", stats: { armourVsElemental: .40 } }] },
            { key: "crushingBlows", title: "Crushing Blows", stats: { physical: .24, twoHandMeleeDamage: .16 },
                more: [{ key: "folkHero", title: "Folk Hero", stats: { meleeDoubleStrike: .15, physical: .08 } }] }] },
    { key: "strInt", angle: 210, attrs: ["str", "int"], title: "Str / Int", text: "Shields, Block and Fire spells", glow: ["armour", "fire"], reserved: "Templar",
        travel: [{ lifePct: .05 }, { armourPct: .05, energyShieldPct: .04 }, { elementalRes: 6 }],
        crossroads: [
            [{ energyShield: 30 }, { elementalRes: 8 }, { block: 3 }], // the Strength side: Energy Shield and Block for the Marauder
            [{ lifePct: .05 }, { elementalRes: 8 }, { block: 3 }]], // the Intelligence side: Life and Block for the Witch
        lattice: { small: { block: 2 }, clusters: [
            { key: "shieldMastery", title: "Shield Mastery", stats: { block: 6, armourPct: .10 }, mastery: "block",
                more: [{ key: "shieldTraining", title: "Shield Training", stats: { block: 5, oneHandDamage: .10 } }, { key: "shieldWall", title: "Shield Wall", stats: { block: 4, regenPct: .003 } }] },
            { key: "kindling", title: "Kindling", stats: { fire: .16, castSpeed: .03 }, mastery: "fire",
                more: [{ key: "pyromancer", title: "Pyromancer", stats: { fire: .12, spell: .08 } }, { key: "firestarter", title: "Firestarter", stats: { fire: .10, dotDamage: .12 } }] }] },
        keystones: [
            { key: "ironBulwark", title: "Iron Bulwark", stats: { blockToArmour: 100 } }, // first = the Strength side
            { key: "mindOverMatter", title: "Mind Over Matter", stats: { manaShield: .40 } }],
        lone: [{ key: "bloodMagic", title: "Blood Magic", stats: { bloodMagic: 1 }, side: -1 }] }
];

// Mastery types: four effects each (stat bundles). The same type can sit in more than one sector. Masteries on a power
// loop give power; the ones on a defence loop (Energy Shield, Armour, Block) give defence.
// `requires`: a weapon the Mastery's effect can only be chosen with (see MASTERY_REQUIREMENTS in js/stats.js).
const passiveMasteries = {
    energyShield: { title: "Energy Shield Mastery", effects: [{ energyShieldPct: .15 }, { energyShield: 60, chaosRes: 10 }, { esLeech: .004 }, { lifePct: .06, energyShieldPct: .06 }] },
    spell: { title: "Spell Mastery", effects: [{ spell: .15 }, { castSpeed: .06 }, { doubleCast: .05 }, { critMulti: .20 }] },
    critical: { title: "Critical Mastery", effects: [{ critMulti: .25 }, { crit: 3 }, { attackSpeed: .05 }, { crit: 1, critMulti: .12 }] },
    bow: { title: "Bow Mastery", requires: "bow", effects: [{ bowDamage: .25 }, { attackSpeed: .06 }, { doubleStrike: .06 }, { bowDamage: .10, leech: .004 }] },
    armour: { title: "Armour Mastery", effects: [{ armourPct: .20 }, { damageReduction: .04 }, { lifePct: .06 }, { armourVsElemental: .10 }] },
    fire: { title: "Fire Mastery", effects: [{ fire: .20 }, { elemental: .10 }, { dotDamage: .15 }, { executeDamage: .14 }] },
    attack: { title: "Attack Mastery", requires: "oneHand", effects: [{ dualWieldSpeed: .08 }, { oneHandDamage: .20 }, { attackSpeed: .05 }, { doubleStrike: .06 }] },
    leech: { title: "Leech Mastery", effects: [{ leech: .006 }, { leechIncreased: .25 }, { lifeOnKillPct: .02 }, { regenPct: .004 }] },
    chaos: { title: "Chaos Mastery", effects: [{ chaos: .20 }, { dotDamage: .15 }, { dotDuration: .15 }, { esLeech: .004 }] },
    affliction: { title: "Affliction Mastery", effects: [{ dotDamage: .20 }, { chaos: .15 }, { dotDuration: .15 }, { chaosLeech: .006 }] },
    block: { title: "Block Mastery", effects: [{ block: 5 }, { regenPct: .003 }, { armourPct: .15 }, { lifePct: .05 }] }
};
