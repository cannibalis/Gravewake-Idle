// ----- Runic Supports -----
// Every Milestone (each MILESTONE_EVERY levels) opens one rune slot; a choice stays until it is respecced for gold.
//   - Slot 1 holds the Core Rune, the engine of your skill. Each skill has its own pool of Core Runes, and the slot
//     offers RUNE_OFFERS of them at random. An open Core offer can be rerolled for gold up to RUNE_REROLL_GOLD.length
//     times. Respeccing the Core Rune opens a free choice from the skill's whole pool (player.runes.coreChoice) instead
//     of a new offer; changing skill removes the Core Rune, and the new skill's first pick is a random offer again.
//     Both reset the reroll count.
//   - Slots 2 to 5 hold Secondary Runes, shared by every skill. They are a free choice from the whole normal pool
//     (each rune held only once). Each one's power is conditional, so the same rune can be the best for one build
//     and nearly useless for another: they are the build-scaling decider, like support gems.
//   - Chase Secondary Runes are never offered: they are found (rollChaseRune) and kept in the character's Rune
//     Collection (player.runes.found), after which they join the choices like any other rune. Each skill's signature
//     Core Rune is found the same way (the equipped skill's, from the same rolls) or picked from a random offer, where
//     it is rarer (RUNE_CHASE_WEIGHT); either way it joins the Collection, and only then can a Core respec choose it.
// Runes level with the character: every number scales from RUNE_MIN_SCALE at the first Milestone up to
// full value at MAX_LEVEL (durations, stack limits and bolt counts never scale).
// A rune's `stats` are read through runeStat(); its `effects` are merged into the skill's effects in
// getSkillStats (see mergeRuneEffects), so on-hit mechanics and the DPS estimate pick them up as they do
// for the skill's own mechanic. `chase` runes are offered RUNE_CHASE_WEIGHT / RUNE_WEIGHT as often.
const RUNE_SLOTS = 6, // the sixth (a Secondary slot) opens only while Haureth's Chain of Office is worn (runeSlot)
    RUNE_OFFERS = 4,
    RUNE_WEIGHT = 100,
    RUNE_CHASE_WEIGHT = 12,
    RUNE_MIN_SCALE = .5,
    RUNE_RESPEC_GOLD = { core: 250000, secondary: 100000 },
    RUNE_REROLL_GOLD = [2500, 5000, 10000], // gold for each successive reroll of a slot's offer
    RUNE_EXPLODE_SHARE = .15, // a runic explosion deals this share of the slain pack's maximum Life to the next pack
    RUNE_FIXED_FIELDS = ["duration", "max", "delay", "rampMax", "bolts", "perStack"], // effect fields that never scale with level (Rend and Wither stacks have fixed effects)
    RUNE_ADD_FIELDS = ["chance", "share", "perSecond"]; // effect fields that add to the skill's own (a rune's burn, poison, bleed or drain adds to the skill's); the rest take the higher value

// Core Rune templates. `physical`: extra effects when the skill deals Physical damage (it converts part of it).
const coreRuneTemplates = {
    kindling: { name: "Rune of Kindling", stats: { fire: .09, dotMore: .06 }, effects: { ignite: { chance: .5, perSecond: .07, duration: 3 } }, physical: { convert: { Fire: .5 } } },
    rime: { name: "Rune of Rime", stats: { cold: .1 }, effects: { chill: { duration: 3 }, freeze: { chance: .2, duration: 1 } }, physical: { convert: { Cold: .5 } } },
    storms: { name: "Rune of Storms", stats: { lightning: .09, shockEffect: .15 }, effects: { shock: { duration: 4 } }, physical: { convert: { Lightning: .5 } } },
    venom: { name: "Rune of Venom", stats: { chaos: .09 }, effects: { poison: { perSecond: .04, duration: 4 } }, physical: { convert: { Chaos: .4 } } },
    echoes: { name: "Rune of Echoes", stats: { more: -.06, repeat: .1, esLeech: .02 } },
    twinBlows: { name: "Rune of Twin Blows", stats: { more: -.06, repeat: .1, lifeLeech: .02 } },
    precision: { name: "Rune of Precision", stats: { crit: 2, critMulti: .12 } },
    haste: { name: "Rune of Haste", stats: { speed: .07 } },
    weight: { name: "Rune of Weight", stats: { more: .1, speed: -.04 } },
    concussion: { name: "Rune of Concussion", stats: { physical: .07 }, effects: { stagger: .20 } },
    withering: { name: "Rune of Withering", stats: { chaos: .04 }, effects: { wither: { perStack: .05, duration: 6, max: 6 } } },
    endings: { name: "Rune of Endings", stats: { damage: .03 }, effects: { execute: .18 } },
    brutality: { name: "Rune of Brutality", stats: { physical: .14 } }
};

// Each skill's Core Rune pool: five templates, two runes of its own (`own`) and its chase rune (`signature`).
const coreRunePools = {
    heavyStrike: { templates: ["kindling", "rime", "storms", "brutality", "weight"],
        own: { crushingBlow: { name: "Rune of the Crushing Blow", stats: { physical: .07 }, effects: { stagger: .15, execute: .09 } }, reverberation: { name: "Rune of Reverberation", effects: { aftershock: { share: .09, delay: 2 } } } },
        signature: { name: "Rune of the Titan", stats: { more: .15 }, effects: { stagger: .25 } } },
    boneRend: { templates: ["brutality", "twinBlows", "weight", "precision", "haste"],
        own: { laceration: { name: "Rune of Laceration", stats: { crit: 1 }, effects: { bleed: { perSecond: .07, duration: 3, max: 3 } } }, butcher: { name: "Rune of the Butcher", stats: { lifeLeech: .015 }, effects: { execute: .12 } } },
        signature: { name: "Rune of Flaying", stats: { physical: .15 }, effects: { rend: { duration: 4, max: 8 } } } },
    shieldBash: { templates: ["concussion", "brutality", "weight", "endings", "haste"],
        own: { rampart: { name: "Rune of the Rampart", stats: { armourPct: .15, physical: .04 } }, shieldWall: { name: "Rune of the Shield Wall", effects: { shieldStagger: .15, stance: { duration: 3 } } } },
        signature: { name: "Rune of the Bulwark", stats: { armourPct: .25, physical: .08 }, effects: { shieldStagger: .20 } } },
    moltenStrike: { templates: ["kindling", "weight", "twinBlows", "endings", "precision"],
        own: { magma: { name: "Rune of Magma", stats: { fire: .07, dotMore: .07 } }, eruption: { name: "Rune of Eruption", stats: { fire: .04 }, effects: { explode: .02 } } },
        signature: { name: "Rune of the Caldera", stats: { dotMore: .15 }, effects: { ignite: { perSecond: .2 }, explode: .05 } } },
    sunder: { templates: ["brutality", "concussion", "storms", "haste", "weight"],
        own: { brokenGuard: { name: "Rune of the Broken Guard", stats: { damage: .06 }, effects: { stance: { duration: 5 } } }, tremors: { name: "Rune of Tremors", effects: { aftershock: { share: .07, delay: 2 }, stagger: .10 } } },
        signature: { name: "Rune of Shattered Ground", stats: { damage: .07 }, effects: { aftershock: { share: .17, delay: 2 }, stance: { duration: 4 } } } },
    glacialHammer: { templates: ["rime", "weight", "concussion", "twinBlows", "precision"],
        own: { shatterfrost: { name: "Rune of Shatterfrost", effects: { freeze: { chance: .15 }, explode: .02 } }, avalanche: { name: "Rune of the Avalanche", stats: { cold: .07 }, effects: { chill: { duration: 4 }, stagger: .10 } } },
        signature: { name: "Rune of the Glacier", stats: { cold: .12 }, effects: { freeze: { chance: .25, duration: 2 } } } },
    riposte: { templates: ["brutality", "concussion", "twinBlows", "storms", "endings"],
        own: { counter: { name: "Rune of the Counter", stats: { lifeLeech: .015 }, effects: { retaliate: { share: .10 } } }, parry: { name: "Rune of the Parry", stats: { physical: .06 }, effects: { stance: { duration: 3 } } } },
        signature: { name: "Rune of Vengeance", effects: { retaliate: { share: .25 }, stagger: .15 } } },
    bloodfireSlam: { templates: ["kindling", "weight", "concussion", "endings", "haste"],
        own: { boilingBlood: { name: "Rune of Boiling Blood", stats: { fire: .06 }, effects: { ignite: { chance: .25, perSecond: .10, duration: 3 } } }, immolation: { name: "Rune of Immolation", stats: { fire: .06 }, effects: { explode: .02 } } },
        signature: { name: "Rune of Cinders", effects: { explode: .05, ignite: { chance: 1, perSecond: .12, duration: 3 } } } },
    frostquakeSlam: { templates: ["rime", "weight", "concussion", "haste", "endings"],
        own: { fissures: { name: "Rune of Fissures", stats: { cold: .06 }, effects: { aftershock: { share: .09, delay: 2 } } }, coldSnap: { name: "Rune of the Cold Snap", stats: { cold: .06 }, effects: { freeze: { chance: .15, duration: 1 } } } },
        signature: { name: "Rune of Permafrost", stats: { cold: .1 }, effects: { freeze: { chance: .30, duration: 1 }, explode: .05 } } },

    frenzy: { templates: ["storms", "rime", "precision", "twinBlows", "haste"],
        own: { momentum: { name: "Rune of Momentum", stats: { speed: .04, damage: .03 } }, pack: { name: "Rune of the Pack", stats: { crit: 1 }, effects: { bleed: { perSecond: .06, duration: 3, max: 3 } } } },
        signature: { name: "Rune of the Frenzied Hunt", stats: { repeat: .07, speed: .05 } } },
    rendingSlice: { templates: ["brutality", "precision", "venom", "haste", "storms"],
        own: { ghostEdge: { name: "Rune of the Ghost Edge", stats: { crit: 1 }, effects: { critMore: .08 } }, vitalPoint: { name: "Rune of the Vital Point", effects: { critBonus: 2, bleed: { perSecond: .07, duration: 3, max: 3 } } } },
        signature: { name: "Rune of the Twin Fangs", stats: { repeat: .12, crit: 2 } } },
    arrowhail: { templates: ["brutality", "precision", "haste", "weight", "venom"],
        own: { arterial: { name: "Rune of Arterial Shots", stats: { dotMore: .04 }, effects: { bleed: { perSecond: .06 } } }, barbed: { name: "Rune of Barbed Arrows", stats: { physical: .04 }, effects: { rend: { perStack: .06, duration: 4, max: 5 } } } },
        signature: { name: "Rune of Hemorrhage", stats: { crit: 2.5 }, effects: { bleed: { perSecond: .10, max: 5 } } } },
    viperStrike: { templates: ["venom", "withering", "precision", "haste", "twinBlows"],
        own: { virulence: { name: "Rune of Virulence", stats: { dotMore: .09 } }, fang: { name: "Rune of the Fang", stats: { crit: 1, chaos: .06 }, effects: { execute: .06 } } },
        signature: { name: "Rune of the Serpent", stats: { chaos: .1 }, effects: { poison: { perSecond: .12 } } } },
    lightningArrow: { templates: ["storms", "precision", "haste", "twinBlows", "weight"],
        own: { staticArrows: { name: "Rune of Static Arrows", stats: { lightning: .04, shockEffect: .18 } }, forkedBolts: { name: "Rune of Forked Bolts", stats: { lightning: .06 }, effects: { carryOverkill: true } } },
        signature: { name: "Rune of Thunder", stats: { lightning: .12, shockEffect: .5 } } },
    tornadoShot: { templates: ["storms", "precision", "haste", "weight", "twinBlows"],
        own: { gale: { name: "Rune of the Gale", stats: { speed: .04, physical: .04 } }, squall: { name: "Rune of the Squall", effects: { stagger: .10, chill: { duration: 3 } } } },
        signature: { name: "Rune of the Cyclone", stats: { lightning: .1, shockEffect: .25 }, effects: { shock: { duration: 4 } } } },
    hoarfrostArrow: { templates: ["rime", "precision", "weight", "endings", "twinBlows"],
        own: { killShot: { name: "Rune of the Kill Shot", effects: { execute: .15, critMore: .06 } }, frostArrows: { name: "Rune of Frost Arrows", stats: { cold: .06, crit: 1 } } },
        signature: { name: "Rune of the Marksman", stats: { cold: .06 }, effects: { critBonus: 3, chilledCrit: .3 } } },
    whirlingBlades: { templates: ["haste", "precision", "venom", "brutality", "storms"],
        own: { dervish: { name: "Rune of the Dervish", stats: { speed: .04, evasionPct: .15 } }, thousandCuts: { name: "Rune of the Thousand Cuts", stats: { physical: .06 }, effects: { rend: { perStack: .06, duration: 4, max: 5 } } } },
        signature: { name: "Rune of Razors", stats: { speed: .07, crit: 2 }, effects: { bleed: { perSecond: .15, duration: 3, max: 3 } } } },
    toxicRain: { templates: ["venom", "withering", "haste", "precision", "weight"],
        own: { miasma: { name: "Rune of the Miasma", stats: { dotMore: .07, chaos: .04 } }, spores: { name: "Rune of Spores", stats: { chaos: .04, explodePoisoned: .05 } } },
        signature: { name: "Rune of Blight", stats: { dotMore: .1 }, effects: { poison: { perSecond: .06 }, wither: { perStack: .05, duration: 6, max: 6 } } } },
    iceShot: { templates: ["rime", "precision", "haste", "twinBlows", "weight"],
        own: { frostWall: { name: "Rune of the Frost Wall", stats: { cold: .04 }, effects: { chill: { duration: 5 } } }, shatterShot: { name: "Rune of the Shatter Shot", effects: { freeze: { chance: .10, duration: 1 }, explode: .02 } } },
        signature: { name: "Rune of the Hailstorm", stats: { cold: .1 }, effects: { freeze: { chance: .20, duration: 1 }, chill: { duration: 4 } } } },

    spark: { templates: ["storms", "echoes", "precision", "haste", "weight"],
        own: { arcingBolts: { name: "Rune of Arcing Bolts", stats: { lightning: .07 }, effects: { carryOverkill: true } }, staticStorm: { name: "Rune of the Static Storm", stats: { crit: 1, shockEffect: .15 }, effects: { shock: { duration: 3 } } } },
        signature: { name: "Rune of the Tempest", effects: { bolts: 1, shock: { duration: 3 } } } },
    frostbolt: { templates: ["rime", "echoes", "precision", "haste", "weight"],
        own: { iceLance: { name: "Rune of the Ice Lance", stats: { cold: .06, crit: 1.5 } }, frostWard: { name: "Rune of the Frost Ward", stats: { esPct: .10 } } },
        signature: { name: "Rune of Black Ice", stats: { cold: .1 }, effects: { freeze: { chance: .30, duration: 2 } } } },
    freezeSnap: { templates: ["rime", "echoes", "haste", "precision", "weight"],
        own: { coldSnap: { name: "Rune of the Cold Snap", stats: { cold: .06 }, effects: { freeze: { chance: .15, duration: 1 } } }, frozenHeart: { name: "Rune of the Frozen Heart", stats: { esPct: .10 }, effects: { freeze: { chance: .15 } } } },
        signature: { name: "Rune of the Glacial Cascade", stats: { cold: .08 }, effects: { aftershock: { share: .15, delay: 2 } } } },
    fireball: { templates: ["kindling", "echoes", "precision", "haste", "weight"],
        own: { searing: { name: "Rune of Searing Bolts", stats: { dotMore: .07 }, effects: { ignite: { chance: .30 } } }, fireNova: { name: "Rune of the Fire Nova", stats: { fire: .04 }, effects: { explode: .02 } } },
        signature: { name: "Rune of the Meteor", stats: { fire: .1 }, effects: { ignite: { chance: .65, perSecond: .23 } } } },
    essenceDrain: { templates: ["venom", "withering", "echoes", "haste", "weight"],
        own: { leechMother: { name: "Rune of the Leech-Mother", stats: { chaos: .04 }, effects: { drain: { duration: 5 } } }, despair: { name: "Rune of Despair", stats: { dotMore: .07 } } },
        signature: { name: "Rune of Soul Harvest", stats: { esLeech: .03 }, effects: { drain: { perSecond: .15 } } } },
    firestorm: { templates: ["kindling", "echoes", "precision", "haste", "weight"],
        own: { emberRain: { name: "Rune of Ember Rain", stats: { fire: .06, dotMore: .04 } }, pyroclasm: { name: "Rune of the Pyroclasm", stats: { fire: .04 }, effects: { explode: .02 } } },
        signature: { name: "Rune of the Conflagration", stats: { fire: .1 }, effects: { ignite: { chance: .5 } } } },
    plagueNova: { templates: ["venom", "withering", "echoes", "haste", "weight"],
        own: { pestilence: { name: "Rune of Pestilence", stats: { dotMore: .08 } }, rot: { name: "Rune of Rot", stats: { chaos: .04, explodePoisoned: .06 } } },
        signature: { name: "Rune of the Plague Lord", stats: { dotMore: .12 }, effects: { wither: { perStack: .05, duration: 6, max: 6 } } } },
    stormLance: { templates: ["storms", "echoes", "precision", "haste", "weight"],
        own: { conduit: { name: "Rune of the Conduit", stats: { lightning: .06, esLeech: .015 } }, galvanicLance: { name: "Rune of the Galvanic Lance", stats: { crit: 1, shockEffect: .15 }, effects: { shock: { duration: 3 } } } },
        signature: { name: "Rune of the Thunderlance", stats: { lightning: .1, shockEffect: .3 }, effects: { shock: { duration: 4 } } } },
    // Raise Army: one pool per minion type (`skill` names the skill they belong to; see coreSkillKey).
    armySkeletons: { skill: "raiseArmy", element: "Physical", templates: ["brutality", "echoes", "precision", "haste", "weight"],
        own: { ossuary: { name: "Rune of the Ossuary", stats: { physical: .06 }, effects: { rend: { max: 7 } } }, marrow: { name: "Rune of Marrow", stats: { crit: 1 }, effects: { bleed: { onHit: true, perSecond: .06, duration: 3, max: 10 } } } },
        signature: { name: "Rune of the Gravewake Legion", stats: { physical: .12 }, effects: { rend: { max: 10 } } } },
    armyMages: { skill: "raiseArmy", templates: ["kindling", "rime", "storms", "echoes", "precision"],
        own: { circle: { name: "Rune of the Taerkan Circle", stats: { elemental: .07 } }, overflow: { name: "Rune of Overflow", stats: { elemental: .03 }, effects: { explode: .02 } } },
        signature: { name: "Rune of the Archmagi", stats: { elemental: .1, more: .08 } } },
    armyWraiths: { skill: "raiseArmy", element: "Chaos", templates: ["venom", "withering", "echoes", "haste", "weight"],
        own: { shroud: { name: "Rune of the Grimrot Shroud", stats: { chaos: .04, esLeech: .015 } }, lingering: { name: "Rune of Lingering Rot", stats: { dotMore: .08 } } },
        signature: { name: "Rune of the Grimrot Host", stats: { dotMore: .1 }, effects: { wither: { max: 10 } } } }
};
// The Core Rune pool a skill draws from: Raise Army's depends on the minion type.
const ARMY_POOLS = { skeletons: "armySkeletons", mages: "armyMages", wraiths: "armyWraiths" };
const coreSkillKey = (skillKey, army = player?.minions) => skills[skillKey]?.minion ? ARMY_POOLS[army?.type] || ARMY_POOLS.skeletons : skillKey;

// Secondary Runes, shared by every skill. `cat` groups the choice list (RUNE_CATEGORIES). Numbers are full (level 50)
// values. Most stats are read where they apply (runeStat); conditional "more" is one factor per rune (runeMoreFactor).
const RUNE_CATEGORIES = [
    ["hit", "Hit Runes", "Scale how your skill hits."],
    ["ailment", "Ailment Runes", "Scale the ailments and debuffs your skill, Core Rune, tree, Path or items apply."],
    ["stat", "Stat Runes", "Turn something you build into damage."],
    ["clear", "Clear Runes", "Carry your damage from pack to pack."],
    ["utility", "Utility Runes", "Defence, sustain and loot."],
    ["filler", "Minor Runes", "Small, but each one has a build that wants it."],
    ["chase", "Chase Runes", "Found, never offered. See the Rune Collection."]
];
const secondaryRunes = {
    // Hit runes.
    anvil: { name: "Rune of the Anvil", cat: "hit", stats: { physMore: .30, noConvert: 1, noElementalAilments: 1 } },
    elementalFocus: { name: "Rune of Elemental Focus", cat: "hit", stats: { more: .25, noAilments: 1 } },
    multistrike: { name: "Rune of Multistrike", cat: "hit", stats: { strikeRepeat: .25 } },
    fault: { name: "Rune of the Fault", cat: "hit", stats: { aftershockMore: .35, slamAftershock: .20 } },
    recurrence: { name: "Rune of Recurrence", cat: "hit", stats: { spellRepeat: .25 } },
    volleys: { name: "Rune of Volleys", cat: "hit", stats: { extraBolts: 1 } },
    focus: { name: "Rune of Focus", cat: "hit", stats: { singleMore: .25, areaMore: -.10 } },
    wideRuin: { name: "Rune of the Wide Ruin", cat: "hit", stats: { areaMore: .20 } },
    ruin: { name: "Rune of Ruin", cat: "hit", stats: { spellMore: .35, castSpeedLess: .15 } },
    savagery: { name: "Rune of Savagery", cat: "hit", stats: { attackMore: .35, attackSpeedLess: .20 } },
    firstBlood: { name: "Rune of First Blood", cat: "hit", effects: { openingShot: .40 } },
    endings: { name: "Rune of Last Rites", cat: "hit", effects: { execute: .25 } },
    shatterpoint: { name: "Rune of Shatterpoint", cat: "hit", stats: { vsStaggeredMore: .30 } },
    sacrifice: { name: "Rune of Sacrifice", cat: "hit", stats: { sacrificeMore: .25, sacrificeCost: .08 } },
    alloy: { name: "Rune of the Alloy", cat: "hit", stats: { alloyConvert: .40 } },
    // Ailment runes: nothing unless something applies the ailment.
    funeralPyre: { name: "Rune of the Funeral Pyre", cat: "ailment", stats: { igniteMore: .60 } },
    combustion: { name: "Rune of Combustion", cat: "ailment", stats: { vsIgnitedMore: .12 } },
    openVeins: { name: "Rune of Open Veins", cat: "ailment", stats: { bleedMore: .60, bleedMax: 2 } },
    fester: { name: "Rune of the Fester", cat: "ailment", stats: { poisonMore: .60 } },
    hypothermia: { name: "Rune of Hypothermia", cat: "ailment", stats: { vsChilledMore: .25, freezeMore: .50 } },
    static: { name: "Rune of Static", cat: "ailment", stats: { shockEffect: 1 } },
    witheringTouch: { name: "Rune of the Withering Touch", cat: "ailment", stats: { witherTouch: .04, witherMax: 1 } },
    flensing: { name: "Rune of the Flensing", cat: "ailment", stats: { physRend: 1, rendMax: 1 } },
    sundering: { name: "Rune of Sundering", cat: "ailment", effects: { stance: { duration: 3 } } },
    decay: { name: "Rune of Decay", cat: "ailment", stats: { dotMoreAll: .30 } },
    lingeringWounds: { name: "Rune of Lingering Wounds", cat: "ailment", stats: { dotDuration: .50 } },
    // Stat runes: something you build becomes damage.
    heartbeat: { name: "Rune of the Heartbeat", cat: "stat", stats: { lifeAdded: .008 } },
    bastion: { name: "Rune of the Bastion", cat: "stat", stats: { armourAdded: .006 } },
    shadeStep: { name: "Rune of the Shade-Step", cat: "stat", stats: { evasionAdded: .006 } },
    veil: { name: "Rune of the Veil", cat: "stat", stats: { esAdded: .005 } },
    wellspring: { name: "Rune of the Wellspring", cat: "stat", stats: { manaAdded: .03 } },
    galeBlood: { name: "Rune of the Gale-Blood", cat: "stat", stats: { speedMore: .02 } },
    keenEye: { name: "Rune of the Keen Eye", cat: "stat", stats: { critPerChance: .02 } },
    chargedSoul: { name: "Rune of the Charged Soul", cat: "stat", stats: { chargeMore: .04 } },
    retaliation: { name: "Rune of the Shieldbearer", cat: "stat", stats: { blockMore: .005 } },
    desperation: { name: "Rune of Desperation", cat: "stat", stats: { lowLifeMore: .40 } },
    prismatic: { name: "Rune of the Prism", cat: "stat", stats: { maxResMore: .03 } },
    fortune: { name: "Rune of Fortune", cat: "stat", stats: { luckyCrit: 1 } },
    // Clear runes.
    pyre: { name: "Rune of the Pyre", cat: "clear", stats: { explodeIgnited: .08 } },
    shatter: { name: "Rune of Shattering", cat: "clear", stats: { explodeChilled: .08 } },
    overload: { name: "Rune of Overload", cat: "clear", stats: { explodeShocked: .08 } },
    plague: { name: "Rune of Plague", cat: "clear", stats: { explodePoisoned: .08 } },
    gore: { name: "Rune of Gore", cat: "clear", stats: { explodeBleeding: .08 } },
    detonation: { name: "Rune of Detonation", cat: "clear", stats: { explodeCharge: 1 } },
    spillover: { name: "Rune of the Spillover", cat: "clear", effects: { carryOverkill: true } },
    culling: { name: "Rune of Culling", cat: "clear", stats: { cull: .06 } },
    carrier: { name: "Rune of the Carrier", cat: "clear", stats: { spreadAilments: 1 } },
    rout: { name: "Rune of the Rout", cat: "clear", stats: { routMore: .01 } },
    // Utility runes.
    fortitude: { name: "Rune of Fortitude", cat: "utility", stats: { fortifyEffect: .50, fortifyOnHit: .25 } },
    vigour: { name: "Rune of Vigour", cat: "utility", stats: { lifePct: .08 } },
    stone: { name: "Rune of Stone", cat: "utility", stats: { armourPct: .20 } },
    mist: { name: "Rune of Mist", cat: "utility", stats: { evasionPct: .20 } },
    warding: { name: "Rune of Warding", cat: "utility", stats: { esPct: .12 } },
    aegis: { name: "Rune of the Aegis", cat: "utility", stats: { elementalRes: 8 } },
    leeching: { name: "Rune of Leeching", cat: "utility", stats: { lifeLeech: .015 } },
    siphon: { name: "Rune of Siphoning", cat: "utility", stats: { esLeech: .015 } },
    plunder: { name: "Rune of Plunder", cat: "utility", stats: { itemRarity: .25, goldFind: .25, more: -.10 } },
    // Minor runes.
    thrift: { name: "Rune of Thrift", cat: "filler", stats: { manaCost: .20 } },
    hunger: { name: "Rune of Hunger", cat: "filler", stats: { lifeOnKill: .02 } },
    staggering: { name: "Rune of Staggering", cat: "filler", effects: { stagger: .10 } },
    // Chase runes: found in the Act zones (`find: "act"`) or from Boss Key and Labyrinth Depths bosses ("endgame").
    echo: { name: "Rune of the Endless Echo", cat: "chase", chase: true, find: "act", stats: { repeat: .08 } },
    grimrot: { name: "Grimrot's Rune", cat: "chase", chase: true, find: "act", stats: { explodeIgnited: .04, explodeChilled: .04, explodeShocked: .04, explodePoisoned: .04, explodeBleeding: .04, explodeCharge: 1 } },
    tare: { name: "Tare's Rune", cat: "chase", chase: true, find: "act", stats: { blockFlat: 5, evadeFlat: 5, avoidHeal: .02 } },
    trophy: { name: "Rune of the Trophy", cat: "chase", chase: true, find: "act", stats: { trophy: 1 } },
    atanhoa: { name: "Rune of the Atanhoa", cat: "chase", chase: true, find: "endgame", stats: { more: .12 } },
    laak: { name: "Laak's Rune", cat: "chase", chase: true, find: "endgame", stats: { critCharge: 1, chargeMore: .03 } },
    twinCore: { name: "Rune of the Twin Core", cat: "chase", chase: true, find: "endgame", stats: { twinCore: .5 } }
};

// What each ailment explosion checks on the slain pack.
const dotOn = (foe, kinds) => (foe.dots || []).some(dot => kinds.includes(dot.kind)),
    statusOn = (foe, keys) => keys.some(key => foe.status?.[key]?.remaining > 0);
const RUNE_EXPLOSIONS = {
    explodeIgnited: { test: foe => dotOn(foe, ["ignite"]) },
    explodeChilled: { test: foe => statusOn(foe, ["chill", "freeze"]) },
    explodeShocked: { test: foe => statusOn(foe, ["shock"]) },
    explodePoisoned: { test: foe => dotOn(foe, ["poison", "drain"]) || statusOn(foe, ["wither"]) },
    explodeBleeding: { test: foe => dotOn(foe, ["bleed", "bloodedBleed"]) || statusOn(foe, ["rend"]) }
};
// Stats that never scale with level: flags, counts and the Twin Core's own strength.
const RUNE_FLAG_STATS = ["explodeCharge", "cull", "noConvert", "noElementalAilments", "noAilments", "critHalved", "extraBolts", "bleedMax", "witherMax", "physRend", "rendMax", "spreadAilments", "luckyCrit", "sacrificeCost", "trophy", "twinCore", "critCharge"];
const RUNE_AILMENTS = ["ignite", "chill", "freeze", "shock", "bleed", "poison", "drain", "rend", "wither", "stance"],
    RUNE_ELEMENTAL_AILMENTS = ["ignite", "chill", "freeze", "shock"]; // Rune of the Anvil
// Chase Rune finds (rollChaseRune): Act zone Rare packs and campaign bosses find the "act" ones; Boss Key and Labyrinth
// Depths bosses the "endgame" ones; the equipped skill's signature Core Rune can turn up from either. Only runes this
// character hasn't found yet can turn up.
const CHASE_FIND_CHANCE = { actRare: .005, gateBoss: .10, bossKey: .15, depthsBoss: .20 },
    KINDLED_BEAM_MAX = 5, ROUT_MAX = 20,
    RUNE_REND_MAX = 2, RUNE_WITHER_MAX = 3, // the Flensing's and the Withering Touch's own stack caps (before their +maximum)
    CHASE_FIND_TEXT = { act: "Found in the Act zones: Rare packs and the bosses between zones.", endgame: "Found from Labyrinth Boss Key bosses and Labyrinth Depths bosses." };

// ----- State -----
// player.runes: { slots: [runeKey | null] × RUNE_SLOTS, offers: [[runeKey] | null] × RUNE_SLOTS (only the Core slot's is used),
// rerolls: [count] × RUNE_SLOTS (Core only), found: [chase rune keys] (the Rune Collection),
// coreChoice: the empty Core slot chooses from its whole pool (set by a Core respec) }.
// Slot 0 is the Core slot, 1 to 4 the Secondary slots, 5 the Chain's Secondary slot (SEAL_RUNE_SLOT).
const SEAL_RUNE_SLOT = 5;
const defaultRunes = () => ({ slots: Array(RUNE_SLOTS).fill(null), offers: Array(RUNE_SLOTS).fill(null), rerolls: Array(RUNE_SLOTS).fill(0), found: [], coreChoice: false, version: RUNE_POOL_VERSION });
const runeSlotLevel = index => MILESTONE_EVERY * (index + 1);
const runeSlotOpen = index => index === SEAL_RUNE_SLOT ? uniqueStat("runeSlot") > 0 : player.level >= runeSlotLevel(index);
// Haureth's Chain of Office: Runic Supports are (1 + runeMore) times as effective.
const runeEffectiveness = () => 1 + uniqueStat("runeMore");
const runeScale = (level = player.level) => clamp(RUNE_MIN_SCALE + (1 - RUNE_MIN_SCALE) * (level - MILESTONE_EVERY) / (MAX_LEVEL - MILESTONE_EVERY), RUNE_MIN_SCALE, 1);

// Rune keys: "<skillKey>:<template, own rune or signature>" for Core Runes, the secondaryRunes key otherwise.
function coreRuneDef(key) {
    const [skillKey, part] = String(key).split(":"),
        pool = coreRunePools[skillKey],
        skill = skills[pool?.skill || skillKey];
    if (!pool || !skill) return null;
    if (part === "signature") return { ...pool.signature, chase: true, core: true, skill: skillKey };
    if (pool.own[part]) return { stats: {}, effects: {}, ...pool.own[part], core: true, skill: skillKey };
    const def = pool.templates.includes(part) && coreRuneTemplates[part];
    if (!def) return null;
    return { name: def.name, stats: def.stats || {}, effects: { ...(def.effects || {}), ...((pool.skill ? pool.element : skill.element) === "Physical" ? def.physical : {}) }, core: true, skill: skillKey }
}

const runeDef = key => String(key).includes(":") ? coreRuneDef(key) : secondaryRunes[key] ? { ...secondaryRunes[key], core: false } : null;
const coreRuneKeys = skillKey => coreRunePools[skillKey] ? [...coreRunePools[skillKey].templates, ...Object.keys(coreRunePools[skillKey].own), "signature"].map(part => `${skillKey}:${part}`) : [];
// The keys slot `index` can hold: the current skill's Core Runes, or any Secondary Rune.
const runeSlotKeys = index => index ? Object.keys(secondaryRunes) : coreRuneKeys(coreSkillKey(player.skill));
const chaseRuneKeys = () => Object.keys(secondaryRunes).filter(key => secondaryRunes[key].chase);
const signatureRuneKeys = () => Object.keys(coreRunePools).map(skillKey => `${skillKey}:signature`);
const isSignatureRune = key => String(key).endsWith(":signature");
const runeFound = key => Boolean(player?.runes?.found?.includes(key));
// A Secondary slot's choices: every normal rune and every chase rune you've found, except runes already held.
const runeChoices = index => Object.keys(secondaryRunes).filter(key => (!secondaryRunes[key].chase || runeFound(key)) && !player.runes.slots.some((held, i) => held === key && i !== index));

// Recommended Runes for an empty Secondary slot: each choice is socketed for a moment and the damage estimate
// compared. "skill" holds the runes that raise your skill's damage on their own; "core" holds the runes your
// Core Rune makes better (each rune sits in only one list). Explosion runes are recommended when the skill or
// Core Rune applies their ailment, since the estimate can't see kills. Gains are this build's, gear and tree included.
const RUNE_RECOMMEND_GAIN = .03,
    RUNE_EXPLODE_AILMENTS = { explodeIgnited: ["ignite"], explodeChilled: ["chill", "freeze"], explodeShocked: ["shock"], explodePoisoned: ["poison"], explodeBleeding: ["bleed"] };
// Kill value: the share of DPS the on-kill runes add that getDpsEstimate can't see (explosions when the skill applies
// their ailment, damage carried past a kill, ailments spread on a kill). The recommendations and the sim's bot add
// it to DPS; a new clear rune needs only its line in runeKillValue.
const RUNE_OVERKILL_VALUE = .10, // Spillover's carried damage, about this share of DPS
    RUNE_SPREAD_VALUE = .5; // the Carrier: this share of the damage over time keeps working on the next pack
function runeKillValue(def, ailments, dotShare) {
    const stats = def.stats || {};
    let value = Object.entries(RUNE_EXPLODE_AILMENTS).reduce((sum, [stat, kinds]) => sum + (stats[stat] && kinds.some(kind => ailments.includes(kind)) ? stats[stat] * RUNE_EXPLODE_SHARE * strikeExplodeScale() : 0), 0);
    if (def.effects?.carryOverkill) value += RUNE_OVERKILL_VALUE;
    if (stats.spreadAilments) value += dotShare * RUNE_SPREAD_VALUE;
    return value
}
// The kill value of every rune working now, for the equipped skill (a skill that already carries overkill gains nothing more).
function activeRuneKillValue() {
    const skill = getSkillStats(player.skill),
        own = skill.effects || {},
        ailments = Object.keys(own),
        dps = steadily(getDpsBreakdown),
        dotShare = dps.total > 0 ? dps.dot / dps.total : 0;
    let carried = Boolean(skills[player.skill]?.effects?.carryOverkill);
    return activeRunes().reduce((sum, rune) => {
        const value = runeKillValue(carried && rune.effects?.carryOverkill ? { ...rune, effects: {} } : rune, ailments, dotShare);
        if (rune.effects?.carryOverkill) carried = true;
        return sum + value
    }, 0)
}
let runeRecommendCache = { key: null, value: null };
function runeRecommendations(index) {
    const slots = player.runes.slots, core = slots[0],
        cacheKey = [index, runeRevision, player.skill, player.level, slots.join(",")].join("|");
    if (runeRecommendCache.key === cacheKey) return runeRecommendCache.value;
    const measure = () => { runeRevision++; invalidateStats(); return Math.max(1, getDpsEstimate() * (1 + activeRuneKillValue())) },
        ailments = () => Object.keys(getSkillStats(player.skill).effects || {}),
        choices = runeChoices(index), rows = [];
    try {
        slots[0] = null;
        const skillBase = measure(), skillAilments = ailments(), skillGain = {};
        choices.forEach(key => { slots[index] = key; skillGain[key] = measure() / skillBase; slots[index] = null });
        slots[0] = core;
        const coreBase = measure(), coreAilments = ailments();
        choices.forEach(key => {
            slots[index] = key;
            const gain = core ? measure() / coreBase : skillGain[key];
            slots[index] = null;
            const explode = Object.entries(RUNE_EXPLODE_AILMENTS).find(([stat]) => secondaryRunes[key].stats?.[stat]),
                fitsSkill = explode && explode[1].some(kind => skillAilments.includes(kind)),
                fitsCore = explode && !fitsSkill && explode[1].some(kind => coreAilments.includes(kind));
            if (core && (gain >= skillGain[key] + RUNE_RECOMMEND_GAIN || fitsCore)) rows.push({ key, list: "core", gain, explode: fitsCore });
            else if (skillGain[key] >= 1 + RUNE_RECOMMEND_GAIN || fitsSkill) rows.push({ key, list: "skill", gain, explode: fitsSkill });
        })
    } finally {
        slots[0] = core;
        slots[index] = null;
        runeRevision++;
        invalidateStats()
    }
    const sorted = list => rows.filter(row => row.list === list).sort((a, b) => b.gain - a.gain);
    runeRecommendCache = { key: [index, runeRevision, player.skill, player.level, slots.join(",")].join("|"), value: { skill: sorted("skill"), core: sorted("core") } };
    return runeRecommendCache.value
}
// Rune of the Twin Core: the Core Rune is this much stronger.
// Runewright's Cord: the Core Rune is stronger and Secondary Runes weaker (the Twin Core's boost counts as a Secondary's).
const runewrightScale = def => def?.core ? 1 + uniqueStat("coreRuneMore") : 1 - uniqueStat("secondaryRuneLess");
const twinCoreScale = def => def?.core && player?.runes?.slots.includes("twinCore") ? 1 + secondaryRunes.twinCore.stats.twinCore * (1 - uniqueStat("secondaryRuneLess")) : 1;

// A rune's numbers at a character level.
function scaleRune(def, scale) {
    const round = value => Math.round(value * 1000) / 1000,
        scaleEffect = (value, field) => typeof value === "number" && !RUNE_FIXED_FIELDS.includes(field) ? round(value * scale) : value;
    return {
        ...def,
        stats: Object.fromEntries(Object.entries(def.stats || {}).map(([key, value]) => [key, RUNE_FLAG_STATS.includes(key) ? value : round(value * scale)])),
        effects: Object.fromEntries(Object.entries(def.effects || {}).map(([key, value]) => [key, value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([field, v]) => [field, scaleEffect(v, field)])) : scaleEffect(value, key)]))
    }
}

// The runes working right now (the current skill's Core Rune and every Secondary Rune), at your level.
let runeRevision = 0, runeCache = { key: null, list: [] };
function activeRunes(skillKey = player?.skill) {
    if (!player?.runes) return [];
    const key = [player.level, coreSkillKey(skillKey), runeRevision, runeEffectiveness(), runeSlotOpen(SEAL_RUNE_SLOT), uniqueStat("coreRuneMore"), uniqueStat("secondaryRuneLess")].join("|");
    if (runeCache.key === key && runeCache.player === player) return runeCache.list;
    // The Core Rune works only for the skill it belongs to (other skills' previews leave it out).
    const list = player.runes.slots.map((rune, i) => rune && runeSlotOpen(i) ? runeDef(rune) : null).filter(def => def && (!def.core || def.skill === coreSkillKey(skillKey))).map(def => scaleRune(def, runeScale() * runeEffectiveness() * twinCoreScale(def) * runewrightScale(def)));
    runeCache = { key, player, list };
    return list
}

function runeStat(key) { return activeRunes().reduce((sum, rune) => sum + (rune.stats[key] || 0), 0) }

// Rune effects joined onto a skill's own: numbers and RUNE_ADD_FIELDS add up (chances cap at 100%),
// conversion shares add up, other fields (perSecond, duration, max) take the higher value.
function mergeRuneEffects(into, add) {
    Object.entries(add).forEach(([key, value]) => {
        const have = into[key];
        if (typeof value === "number") into[key] = (have || 0) + value;
        else if (typeof value === "boolean") into[key] = have || value;
        else {
            const merged = { ...(have || {}) };
            Object.entries(value).forEach(([field, v]) => merged[field] = merged[field] === undefined ? v : RUNE_ADD_FIELDS.includes(field) || key === "convert" ? merged[field] + v : Math.max(merged[field], v));
            if (merged.chance > 1) merged.chance = 1;
            into[key] = merged
        }
    })
}

// Called by getSkillStats: the skill with its runes' effects, and "more Damage over Time" on its damage over time.
// Secondary Runes that change the skill itself: the Fault (Slams gain an Aftershock, all Aftershocks are stronger),
// Volleys (one more bolt), Elemental Focus (no ailments or debuffs) and the Anvil (no elemental ailments).
function applyRunes(skill, skillKey) {
    const runes = activeRunes(skillKey),
        sum = key => runes.reduce((total, rune) => total + (rune.stats[key] || 0), 0),
        dotMore = sum("dotMore"),
        slam = skill.tags?.includes("Slam") ? sum("slamAftershock") : 0,
        aftershockMore = sum("aftershockMore"),
        extraBolts = skill.effects?.bolts ? sum("extraBolts") : 0,
        noAilments = sum("noAilments") > 0,
        noElemental = sum("noElementalAilments") > 0;
    if (!runes.some(rune => Object.keys(rune.effects).length) && !dotMore && !slam && !aftershockMore && !extraBolts && !noAilments && !noElemental) return skill;
    const effects = { ...(skill.effects || {}) };
    runes.forEach(rune => mergeRuneEffects(effects, rune.effects));
    if (slam) mergeRuneEffects(effects, { aftershock: { share: slam, delay: 2 } });
    if (aftershockMore && effects.aftershock) effects.aftershock = { ...effects.aftershock, share: effects.aftershock.share * (1 + aftershockMore) };
    if (extraBolts) effects.bolts += extraBolts;
    if (dotMore) ["ignite", "poison", "bleed", "drain"].forEach(kind => { if (effects[kind]) effects[kind] = { ...effects[kind], perSecond: effects[kind].perSecond * (1 + dotMore) } });
    if (noAilments) RUNE_AILMENTS.forEach(kind => delete effects[kind]);
    if (noElemental) RUNE_ELEMENTAL_AILMENTS.forEach(kind => delete effects[kind]);
    return { ...skill, effects }
}

// Every rune's "more" is its own factor (PoE-style), on the rune's condition: Attack or Spell, single target or area,
// the Physical or Elemental share of the hit, charges, speed, Block, low Life, maximum resistances, the Rout's kills.
// average: estimates (Desperation counts a third of its bonus, the Rout half its kills).
function runeMoreFactor(skill, average = false, split = damageSplit(skill)) {
    const isSpell = skill.type === "spell";
    let total = 1;
    for (const rune of activeRunes()) {
        const s = rune.stats;
        let more = 1 + (s.more || 0);
        if (s.attackMore && !isSpell) more *= 1 + s.attackMore;
        if (s.spellMore && isSpell) more *= 1 + s.spellMore;
        if (s.singleMore && !skill.target) more *= 1 + s.singleMore;
        if (s.areaMore && skill.target) more *= 1 + s.areaMore;
        if (s.physMore) more *= 1 + s.physMore * (split.Physical || 0);
        if (s.chargeMore) more *= 1 + s.chargeMore * chargeCount(skill, average);
        if (s.speedMore) more *= 1 + s.speedMore * 10 * Math.max(0, isSpell ? castSpeedIncrease(average) : attackSpeedIncrease(skill, average));
        if (s.blockMore) more *= 1 + s.blockMore * getBlockChance();
        if (s.sacrificeMore) more *= 1 + s.sacrificeMore;
        if (s.lowLifeMore) more *= 1 + s.lowLifeMore * (average ? 1 / 3 : clamp((1 - player.hp / getMaxHp()) / (1 - LOW_LIFE), 0, 1));
        if (s.routMore) more *= 1 + s.routMore * (average ? ROUT_MAX / 2 : Math.min(ROUT_MAX, player.rout || 0));
        if (s.maxResMore) {
            const max = getResistances().max, over = Math.max(0, Math.min(max.fire, max.cold, max.lightning) - BASE_MAX_RES),
                elemental = (split.Fire || 0) + (split.Cold || 0) + (split.Lightning || 0);
            more *= 1 + s.maxResMore * over * elemental
        }
        total *= more
    }
    return total
}

// Hits against an Ignited, Chilled (or Frozen) or Staggered (isStaggered) enemy, and the Kindled Beam's stacks.
function runeTargetMore(target) {
    if (!target) return 1;
    const ignited = (target.dots || []).some(dot => dot.kind === "ignite"),
        on = key => target.status?.[key]?.remaining > 0;
    return (ignited ? 1 + runeStat("vsIgnitedMore") : 1) * (on("chill") || on("freeze") ? 1 + runeStat("vsChilledMore") : 1) * (isStaggered(target) ? 1 + runeStat("vsStaggeredMore") : 1)
}

// Stat runes: a share of your Life, Armour, Evasion, Energy Shield and Mana added to every hit's base damage.
function runeAddedDamage() {
    if (!activeRunes().length) return 0;
    const add = (stat, value) => runeStat(stat) ? runeStat(stat) * value() : 0;
    return add("lifeAdded", getMaxHp) + add("armourAdded", getArmour) + add("evasionAdded", getEvasion) + add("esAdded", getMaxEs) + add("manaAdded", getMaxMana)
}

// Repeat chances from runes: every skill, Strike skills (Multistrike), Spells (Recurrence).
const runeRepeat = skill => runeStat("repeat") + (skill.tags?.includes("Strike") ? runeStat("strikeRepeat") : 0) + (skill.type === "spell" ? runeStat("spellRepeat") : 0);

const shockEffect = () => SHOCK_EFFECT * (1 + runeStat("shockEffect") + getPassiveStats().shockEffect);

// ----- Explosions -----
// Any explosion into the next pack (runes, Infernal Blow, uniques); Rune of Detonation gains your class's charge.
// Strikes halve every chance to make a pack explode (STRIKE_EXPLODE_SCALE, data.js).
const strikeExplodeScale = (skillKey = player?.skill) => skills[skillKey]?.tags?.includes("Strike") ? STRIKE_EXPLODE_SCALE : 1;
function explodeInto(damage, source, burn = 0) {
    queueCarry(damage, source, burn);
    if (damage > 0 && runeStat("explodeCharge")) gainClassCharge()
}

// On a kill (applyKillEffects): the Carrier spreads the pack's ailments, the Trophy takes one of a Rare's mods,
// the Rout counts the kill, and Act zone Rares can hold a chase rune.
function runeKillEffects(foe) {
    // The Carrier keeps each ailment's time left (Taerkan's Undying Ember and Ancestral Rites reset it).
    if (runeStat("spreadAilments") && !uniqueStat("ailmentSpread") && !brillianceRank("brl_ancestralRites")) queueAilments(foe, null, false);
    if (runeStat("trophy") && foe.rarity === "Rare" && foe.mods?.length) addBuff(`hh:${foe.mods[roll(0, foe.mods.length - 1)]}`, 10, true);
    player.rout = Math.min(ROUT_MAX, (player.rout || 0) + 1);
    if (foe.rarity === "Rare" && !player.mapRun && !foe.gate && !foe.training) rollChaseRune("act", CHASE_FIND_CHANCE.actRare);
    runeKillExplosion(foe)
}

// A chance to find a chase rune of a kind ("act" or "endgame") this character hasn't found yet.
function rollChaseRune(kind, chance) {
    if (!player?.runes || Math.random() >= chance) return null;
    const signature = `${coreSkillKey(player.skill)}:signature`,
        left = [...chaseRuneKeys().filter(key => secondaryRunes[key].find === kind), ...(runeDef(signature) ? [signature] : [])].filter(key => !runeFound(key));
    if (!left.length) return null;
    const key = left[roll(0, left.length - 1)], core = key === signature;
    player.runes.found.push(key);
    showToast(`<span class="toast-label">${core ? "Signature Rune found" : "Chase Rune found"}</span><b>${escapeHtml(runeDef(key).name)}</b><small>Added to your Rune Collection: ${core ? "a Core respec can now choose it" : "socket it in any Secondary slot"}</small>`, "unique", true);
    requestAutosave();
    return key
}

// On a kill: the chances from every ailment the pack had add up to one roll.
function runeKillExplosion(foe) {
    const chance = Object.entries(RUNE_EXPLOSIONS).reduce((sum, [stat, rule]) => sum + (runeStat(stat) && rule.test(foe) ? runeStat(stat) : 0), 0);
    if (chance > 0 && Math.random() < chance * strikeExplodeScale()) explodeInto(foe.maxHp * RUNE_EXPLODE_SHARE, `${foe.name}'s runic explosion`)
}

// Culling Strike (landHit): a hit that leaves a pack below this share of its maximum Life kills it.
const cullShare = () => Math.min(.5, runeStat("cull"));

// ----- Offers, picks and respecs -----
// Draws RUNE_OFFERS different runes, chase runes less often.
function rollRuneOffer(keys) {
    const pool = keys.map(key => ({ key, weight: runeDef(key).chase ? RUNE_CHASE_WEIGHT : RUNE_WEIGHT })),
        offer = [];
    while (offer.length < RUNE_OFFERS && pool.length) {
        let pick = Math.random() * pool.reduce((sum, entry) => sum + entry.weight, 0);
        const index = Math.max(0, pool.findIndex(entry => (pick -= entry.weight) < 0));
        offer.push(pool.splice(index, 1)[0].key)
    }
    return offer
}

// An open, empty Core slot gets an offer (once; it's saved, so reloading doesn't reroll it); a Core offer for another
// skill is replaced. Secondary slots have no offers: they choose from runeChoices.
function ensureRuneOffers() {
    if (!player?.runes) return;
    const offer = player.runes.offers[0];
    if (!runeSlotOpen(0) || player.runes.slots[0] || player.runes.coreChoice || (offer?.length && offer.every(key => runeSlotKeys(0).includes(key)))) return;
    player.runes.offers[0] = rollRuneOffer(runeSlotKeys(0))
}

// The runes the empty Core slot can take: its random offer, or the skill's whole pool after a Core respec.
// The free choice takes the signature only once it's in the Rune Collection.
const coreRuneChoices = () => player.runes.coreChoice ? runeSlotKeys(0).filter(key => !isSignatureRune(key) || runeFound(key)) : player.runes.offers[0] || [];

// Each choice's damage against an empty Core slot ({ key: gain }), like the Secondary Recommended Runes.
let coreGainCache = { key: null, value: null };
function coreRuneGains(keys) {
    const slots = player.runes.slots,
        cacheKey = [runeRevision, player.skill, player.level, slots.join(","), keys.join(",")].join("|");
    if (slots[0]) return {};
    if (coreGainCache.key === cacheKey) return coreGainCache.value;
    const measure = () => { runeRevision++; invalidateStats(); return Math.max(1, getDpsEstimate() * (1 + activeRuneKillValue())) },
        gains = {};
    try {
        const base = measure();
        keys.forEach(key => { slots[0] = key; gains[key] = measure() / base });
    } finally {
        slots[0] = null;
        runeRevision++;
        invalidateStats()
    }
    coreGainCache = { key: [runeRevision, player.skill, player.level, slots.join(","), keys.join(",")].join("|"), value: gains };
    return gains
}

const pendingRuneSlots = () => (ensureRuneOffers(), player.runes.slots.map((rune, i) => i).filter(i => runeSlotOpen(i) && !player.runes.slots[i]));

function pickRune(index, key) {
    if (!runeSlotOpen(index) || player.runes.slots[index] || !(index ? runeChoices(index) : coreRuneChoices()).includes(key)) return;
    player.runes.slots[index] = key;
    player.runes.offers[index] = null;
    if (!index) player.runes.coreChoice = false;
    if (isSignatureRune(key) && !runeFound(key)) player.runes.found.push(key);
    runeRevision++;
    invalidateStats();
    saveGame(true);
    renderAll()
}

// The gold for a slot's next reroll, or undefined once its rerolls are spent.
const runeRerollCost = index => RUNE_REROLL_GOLD[player.runes.rerolls[index]];

// Replaces the open Core slot's offer with a fresh one for gold.
function rerollRune(index) {
    if (index || !runeSlotOpen(index) || player.runes.slots[index] || player.runes.coreChoice || !player.runes.offers[index]) return;
    const cost = runeRerollCost(index);
    if (cost === undefined) return notice("No rerolls left for this slot. Choose a rune; respeccing it later resets the rerolls.");
    if (player.gold < cost) return notice(`Rerolling this offer costs ${cost.toLocaleString()} gold.`);
    spendGold(cost);
    player.runes.rerolls[index]++;
    player.runes.offers[index] = rollRuneOffer(runeSlotKeys(index));
    saveGame(true);
    renderAll()
}

const runeRespecCost = index => index ? RUNE_RESPEC_GOLD.secondary : RUNE_RESPEC_GOLD.core;

// Town only: clears a slot for gold, and the slot chooses again (the Core slot from its skill's whole pool).
function respecRune(index) {
    if (!player.runes.slots[index]) return;
    if (player.combatActive) return notice("Runes can only be respecced in Town.");
    const cost = runeRespecCost(index);
    if (player.gold < cost) return notice(`Respeccing this rune costs ${cost.toLocaleString()} gold.`);
    player.gold -= cost;
    player.runes.slots[index] = null;
    player.runes.offers[index] = null;
    player.runes.rerolls[index] = 0;
    if (!index) player.runes.coreChoice = true;
    runeRevision++;
    invalidateStats();
    ensureRuneOffers();
    saveGame(true);
    renderAll()
}

// Changing skill (swapSkillInTown) removes the Core Rune for free; the new skill's first pick is a random offer, rolled when shown.
function clearCoreRune() {
    if (player.minions) player.minions.cores = {};
    player.runes.slots[0] = null;
    player.runes.offers[0] = null;
    player.runes.rerolls[0] = 0;
    player.runes.coreChoice = false;
    runeRevision++;
    invalidateStats()
}

// Saved runes: only known runes in slots that can hold them are kept (a Core Rune only for the saved skill).
// RUNE_POOL_VERSION 2 (the build-decider pool): every Secondary slot is emptied once, so it can choose again for free
// (socketed chase runes stay in the Rune Collection).
const RUNE_POOL_VERSION = 2;
function sanitizeRunes(saved, skillKey) {
    const runes = defaultRunes(),
        slotKeys = index => index ? Object.keys(secondaryRunes) : coreRuneKeys(skillKey);
    if (!saved || typeof saved !== "object") return runes;
    (Array.isArray(saved.slots) ? saved.slots : []).slice(0, RUNE_SLOTS).forEach((key, i) => { if (slotKeys(i).includes(key) && !runes.slots.includes(key)) runes.slots[i] = key });
    if (saved.version !== RUNE_POOL_VERSION) runes.slots = runes.slots.map((key, i) => i ? null : key);
    runes.version = RUNE_POOL_VERSION;
    // Only the Core slot keeps an offer (Secondary slots are a free choice).
    const coreOffer = Array.isArray(saved.offers) ? saved.offers[0] : null;
    if (Array.isArray(coreOffer) && coreOffer.length && coreOffer.every(key => slotKeys(0).includes(key))) runes.offers[0] = coreOffer.slice(0, RUNE_OFFERS);
    // The Rune Collection; a chase rune socketed before it existed counts as found. Secondary Runes that left the pool
    // (or were never found) are dropped above, so their slot chooses again for free.
    const chase = [...chaseRuneKeys(), ...signatureRuneKeys()];
    runes.coreChoice = saved.coreChoice === true;
    runes.found = [...new Set([...(Array.isArray(saved.found) ? saved.found : []), ...(Array.isArray(saved.slots) ? saved.slots : [])])].filter(key => chase.includes(key));
    // Saves from before rune rerolls have none spent.
    (Array.isArray(saved.rerolls) ? saved.rerolls : []).slice(0, RUNE_SLOTS).forEach((count, i) => { runes.rerolls[i] = clamp(Math.floor(Number(count)) || 0, 0, RUNE_REROLL_GOLD.length) });
    return runes
}

// A notice when a level-up opens a slot.
function announceRuneSlot(level) {
    const index = level / MILESTONE_EVERY - 1;
    if (Number.isInteger(index) && index >= 0 && index < RUNE_SLOTS) notice(`Runic Supports: a ${index ? "Secondary" : "Core"} Rune slot opened. Choose your rune on the Inventory paperdoll.`)
}

// ----- Text -----
const runePct = value => `${Number((value * 100).toFixed(1))}%`;
const classChargeName = () => { const type = classCharge(); return type ? type[0].toUpperCase() + type.slice(1) : "" };
const runeStatText = {
    damage: v => `${runePct(v)} increased Damage`,
    more: v => v >= 0 ? `${runePct(v)} more Damage` : `${runePct(-v)} less Damage`,
    fire: v => `${runePct(v)} increased Fire Damage`,
    cold: v => `${runePct(v)} increased Cold Damage`,
    lightning: v => `${runePct(v)} increased Lightning Damage`,
    chaos: v => `${runePct(v)} increased Chaos Damage`,
    physical: v => `${runePct(v)} increased Physical Damage`,
    elemental: v => `${runePct(v)} increased Elemental Damage`,
    crit: v => `+${Number(v.toFixed(1))}% to Critical Strike Chance`,
    critMulti: v => `+${runePct(v)} to Critical Strike Multiplier`,
    speed: v => v >= 0 ? `${runePct(v)} increased Attack and Cast Speed` : `${runePct(-v)} reduced Attack and Cast Speed`,
    repeat: v => `${runePct(v)} chance to use your skill twice (Double Cast or Strike Again)`,
    lifeLeech: v => `${runePct(v)} of hit damage Leeched as Life`,
    esLeech: v => `${runePct(v)} of hit damage Leeched as Energy Shield`,
    lifePct: v => `${runePct(v)} increased maximum Life`,
    esPct: v => `${runePct(v)} increased maximum Energy Shield`,
    armourPct: v => `${runePct(v)} increased Armour`,
    evasionPct: v => `${runePct(v)} increased Evasion Rating`,
    elementalRes: v => `+${Number(v.toFixed(1))}% to all Elemental Resistances`,
    lifeOnKill: v => `Recover ${runePct(v)} of maximum Life on kill`,
    manaCost: v => `${runePct(v)} reduced Mana Cost`,
    dotMore: v => `${runePct(v)} more Burning, Poison, Bleeding and Drain damage`,
    physMore: v => `${runePct(v)} more Physical Damage`,
    noConvert: () => "Your Physical Damage can't be converted to or gained as other damage types (a skill that converts its own damage still adds that type's increases)",
    noElementalAilments: () => "Your skill can't Ignite, Chill, Freeze or Shock",
    castSpeedLess: v => `${runePct(v)} less Cast Speed`,
    noAilments: () => "Your hits can't apply ailments or debuffs (Ignite, Chill, Freeze, Shock, Bleed, Poison, Drain, Rend, Wither, broken stance)",
    strikeRepeat: v => `Strike skills have a ${runePct(v)} chance to strike again`,
    slamAftershock: v => `Slam skills cause an Aftershock 2s later for ${runePct(v)} of the hit`,
    aftershockMore: v => `Aftershocks deal ${runePct(v)} more damage`,
    spellRepeat: v => `Spells have a ${runePct(v)} chance to cast twice`,
    extraBolts: v => `Skills that fire bolts fire ${v} more`,
    singleMore: v => `${runePct(v)} more damage with single-target skills`,
    areaMore: v => v >= 0 ? `${runePct(v)} more damage with Area skills` : `${runePct(-v)} less damage with Area skills`,
    spellMore: v => `${runePct(v)} more Spell Damage`,
    attackMore: v => `${runePct(v)} more Attack Damage`,
    attackSpeedLess: v => `${runePct(v)} less Attack Speed`,
    critHalved: () => "Your Critical Strike Chance is halved",
    beamMore: v => `Each hit on the same pack deals ${runePct(v)} more damage, up to ${KINDLED_BEAM_MAX} times`,
    vsStaggeredMore: v => `Hits against Staggered, Stunned or Frozen enemies deal ${runePct(v)} more damage`,
    sacrificeMore: v => `${runePct(v)} more Damage`,
    sacrificeCost: v => `Each use costs an extra ${runePct(v)} of your maximum Mana, or ${runePct(v * SACRIFICE_LIFE_SHARE)} of your maximum Life (Energy Shield with Chaos Inoculation) when you lack the Mana (never your last point)`,
    alloyConvert: v => `${runePct(v)} of Physical Damage converted to the element (Fire, Cold or Lightning) you have the most increased damage of`,
    igniteMore: v => `Ignites deal ${runePct(v)} more damage`,
    vsIgnitedMore: v => `Hits against Ignited enemies deal ${runePct(v)} more damage`,
    bleedMore: v => `Bleeding deals ${runePct(v)} more damage`,
    bleedMax: v => `+${v} to maximum Bleeds on an enemy`,
    poisonMore: v => `Poisons deal ${runePct(v)} more damage`,
    vsChilledMore: v => `Hits against Chilled or Frozen enemies deal ${runePct(v)} more damage`,
    freezeMore: v => `${runePct(v)} more chance to Freeze`,
    witherTouch: v => `Hits with Chaos Damage Wither the enemy (5% more damage taken per stack, 6s, up to ${RUNE_WITHER_MAX}); other hits have a ${runePct(v)} chance to`,
    witherMax: v => `+${v} to maximum Wither stacks from any source`,
    physRend: () => `Hits with Physical Damage Rend the enemy (6% more Physical damage taken per stack, 4s, up to ${RUNE_REND_MAX})`,
    rendMax: v => `+${v} to maximum Rend stacks from any source`,
    dotMoreAll: v => `${runePct(v)} more damage over time (Burning, Bleeding, Poison, Drain)`,
    dotDuration: v => `Your damage over time lasts ${runePct(v)} longer`,
    lifeAdded: v => `Hits gain ${runePct(v)} of your maximum Life as added damage`,
    armourAdded: v => `Hits gain ${runePct(v)} of your Armour as added damage`,
    evasionAdded: v => `Hits gain ${runePct(v)} of your Evasion Rating as added damage`,
    esAdded: v => `Hits gain ${runePct(v)} of your maximum Energy Shield as added damage`,
    manaAdded: v => `Hits gain ${runePct(v)} of your maximum Mana as added damage`,
    speedMore: v => `${runePct(v)} more damage per 10% increased Attack or Cast Speed`,
    critPerChance: v => `+${runePct(v)} to Critical Strike Multiplier per 1% Critical Strike Chance above 25%`,
    attributeMore: v => `Your skill's attribute adds ${runePct(v)} more to its damage`,
    chargeMore: v => `${runePct(v)} more damage per Charge you have`,
    blockMore: v => `${runePct(v)} more damage per 1% chance to Block`,
    fortifyEffect: v => `${runePct(v)} increased effect of Fortify`,
    fortifyOnHit: v => `Melee hits have a ${runePct(v)} chance to Fortify you`,
    lowLifeMore: v => `Up to ${runePct(v)} more damage the lower your Life (full on Low Life)`,
    maxResMore: v => `Elemental Damage: ${runePct(v)} more per 1% maximum Fire, Cold and Lightning Resistance above ${BASE_MAX_RES}% (the lowest counts)`,
    luckyCrit: () => "Your Critical Strike Chance is Lucky (rolled twice, the better kept)",
    spreadAilments: () => "When a pack dies, its ailments spread to the next pack with the time they have left",
    routMore: v => `Each pack you kill without leaving or dying grants ${runePct(v)} more damage, up to ${ROUT_MAX} packs`,
    itemRarity: v => `${runePct(v)} increased Item Rarity`,
    goldFind: v => `${runePct(v)} increased Gold found`,
    blockFlat: v => `+${Number(v.toFixed(1))}% chance to Block`,
    evadeFlat: v => `+${Number(v.toFixed(1))}% chance to Evade`,
    avoidHeal: v => `Blocking or Evading a hit recovers ${runePct(v)} of your maximum Life`,
    trophy: () => "Killing a Rare monster takes one of its mods for 10 seconds (as Laak's Logic does)",
    critCharge: () => `Critical Strikes grant ${player ? `a ${classChargeName()}` : "your class's"} Charge`,
    twinCore: v => `Your Core Rune is ${runePct(v)} stronger`,
    shockEffect: v => `${runePct(v)} increased effect of Shock`,
    explodeIgnited: v => `Packs slain while Burning have a ${runePct(v)} chance to explode`,
    explodeChilled: v => `Packs slain while Chilled or Frozen have a ${runePct(v)} chance to explode`,
    explodeShocked: v => `Packs slain while Shocked have a ${runePct(v)} chance to explode`,
    explodePoisoned: v => `Packs slain while Poisoned, Drained or Withered have a ${runePct(v)} chance to explode`,
    explodeBleeding: v => `Packs slain while Bleeding or Rended have a ${runePct(v)} chance to explode`,
    cull: v => `Culling Strike: hits kill packs left below ${runePct(v)} of their maximum Life`,
    explodeCharge: () => `When a pack explodes, gain ${player ? `a ${classChargeName()}` : "your class's"} Charge`
};
const runeEffectText = {
    ignite: e => `${e.chance ? `${runePct(e.chance)} chance to Ignite` : "Ignites"}${e.perSecond ? `: burns for ${runePct(e.perSecond)} of the hit each second` : ""}${e.duration ? ` for ${e.duration}s` : ""}`,
    freeze: e => `${runePct(e.chance)} chance to Freeze${e.duration ? ` for ${e.duration}s` : ""}`,
    chill: e => `Hits Chill (20% less damage dealt) for ${e.duration}s`,
    shock: e => `Hits Shock for ${e.duration}s`,
    poison: e => `Hits Poison for ${runePct(e.perSecond)} of the hit each second${e.duration ? ` for ${e.duration}s` : ""}, stacking without limit`,
    bleed: e => e.perSecond ? `${e.onHit ? "Hits" : "Critical strikes"} cause Bleeding for ${runePct(e.perSecond)} of the hit each second${e.max ? ` (up to ${e.max} bleeds)` : ""}` : `Up to ${e.max} bleeds at once`,
    drain: e => `Drains for ${runePct(e.perSecond)} of the hit each second`,
    wither: e => `Hits Wither (5% more damage taken per stack, up to ${e.max})`,
    rend: e => `Rend stacks up to ${e.max} times`,
    convert: e => Object.entries(e).map(([element, share]) => `${runePct(share)} of Physical Damage converted to ${element}`).join(", "),
    stagger: v => `${runePct(v)} chance to Stagger (the enemy loses its next attack)`,
    shieldStagger: v => `${runePct(v)} chance to Stagger with a shield`,
    execute: v => `Up to ${runePct(v)} more damage the lower the enemy's Life`,
    explode: v => `Packs it kills explode for ${runePct(v)} of their maximum Life`,
    carryOverkill: () => "Damage left over from a killing blow carries into the next pack",
    critBonus: v => `+${Number(v.toFixed(1))}% Critical Strike Chance with this skill`,
    critMore: v => `Critical strikes deal ${runePct(v)} more damage`,
    openingShot: v => `${runePct(v)} more damage against enemies at full Life`,
    aftershock: e => `An Aftershock erupts${e.delay ? ` ${e.delay}s later` : ""} for ${runePct(e.share)} more of the hit`,
    stance: e => `Breaks the enemy's stance for ${e.duration}s`,
    retaliate: e => `Retaliation strikes deal ${runePct(e.share)} more of the hit`,
    chilledCrit: v => `${runePct(v)} increased Critical Strike Chance against Chilled enemies`,
    ramp: v => `Each consecutive cast on the same enemy deals ${runePct(v)} more damage`,
    armourDamage: v => `Adds ${runePct(v)} of your Armour as damage`,
    esDamage: v => `Adds ${runePct(v)} of your maximum Energy Shield as damage`,
    lifeDamage: v => `Adds ${runePct(v)} of your maximum Life as damage`,
    evasionDamage: v => `Adds ${runePct(v)} of your Evasion Rating as damage`,
    statMore: v => `${runePct(v)} more damage per ${STAT_STACK_POINTS} of the skill's attribute`,
    bolts: v => `Fires ${v} more bolt${v === 1 ? "" : "s"}`
};

// One line per stat and effect of a rune at `level` (default: yours).
function runeLines(key, level = player.level) {
    const def = runeDef(key);
    if (!def) return [];
    const rune = scaleRune(def, runeScale(level) * runeEffectiveness() * runewrightScale(def));
    const explodes = Object.keys(RUNE_EXPLOSIONS).map(stat => rune.stats[stat]),
        everyAilment = explodes.every(value => value && value === explodes[0]),
        statLines = Object.entries(rune.stats).filter(([k]) => !(everyAilment && RUNE_EXPLOSIONS[k])).map(([k, v]) => runeStatText[k]?.(v));
    return [...Object.entries(rune.effects).map(([k, v]) => runeEffectText[k]?.(v)), ...(everyAilment ? [`Packs slain while Burning, Chilled, Shocked, Poisoned or Bleeding have a ${runePct(explodes[0])} chance to explode`] : []), ...statLines].filter(Boolean)
}
