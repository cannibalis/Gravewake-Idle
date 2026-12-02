const GAME_VERSION = "1.4.3",
    MAX_LEVEL = 50,
    INVENTORY_LIMIT = 24, // carried items; worn gear doesn't count (see packCount)
    MAX_ATTACKS_PER_TICK = 4,
    ACTION_COST = 1000, // Action Points (AP) every skill use costs
    // After a kill, Action Points left that second carry into the next pack, less PACK_STRIDE (the walk to it).
    // A pack waiting at the start of a second costs nothing, so builds at one pack a second or slower play as before.
    PACK_STRIDE = 500,
    XP_CURVE_VERSION = 2,
    // Global pacing knobs: every kill's experience and every gold gain (kills and selling) is scaled by these.
    XP_GAIN_RATE = .49,
    GOLD_GAIN_RATE = .95,
    // Saves are stored under SAVE_KEY_PREFIX + saveId. Saves under an older prefix still show up and
    // load; saving one moves it to the current prefix. Bump SAVE_FORMAT and extend
    // normalizeLoadedState() when the save shape changes.
    SAVE_KEY_PREFIX = "gravewake-save-v1.0-",
    LEGACY_SAVE_KEY_PREFIXES = ["gravewake-save-v0.1-"],
    SAVE_FORMAT = 3;
// Game modes, picked on the main menu. Standard keeps the original storage keys; every other mode keeps
// its own saves and Warband Hoard under "gravewake-<mode>-..." keys, so modes never see each other's data.
// Hardcore: one life (see hardcoreDeath). Tormented: see the TORMENT_ rules below.
const GAME_MODES = {
    standard: { name: "Standard" },
    hardcore: { name: "Hardcore", hardcore: true },
    tormented: { name: "Tormented", tormented: true },
    "hardcore-tormented": { name: "Hardcore Tormented", hardcore: true, tormented: true }
};
let gameMode = "standard";
const modeInfo = () => GAME_MODES[gameMode];
const savePrefixesFor = mode => mode === "standard" ? [SAVE_KEY_PREFIX, ...LEGACY_SAVE_KEY_PREFIXES] : [SAVE_KEY_PREFIX.replace("gravewake-", `gravewake-${mode}-`)];
const savePrefixes = () => savePrefixesFor(gameMode);
// Tormented: drops per kill (items and currency) and the Rare share of gear drops are scaled, player
// Life, Energy Shield, Armour, Evasion, attributes and hit damage are scaled, and monsters gain power
// (Life and damage) from TORMENT_MONSTER_START at level 1 up to TORMENT_MONSTER_END at the Labyrinth.
const TORMENT_DROPS = .5,
    TORMENT_RARE = .5,
    TORMENT_PLAYER_POWER = .9,
    TORMENT_MONSTER_START = .15,
    TORMENT_MONSTER_END = .40;
const tormentScale = value => modeInfo().tormented ? value : 1;
const tormentMonsterPower = level => modeInfo().tormented ? 1 + TORMENT_MONSTER_START + (TORMENT_MONSTER_END - TORMENT_MONSTER_START) * (Math.min(Math.max(level, 1), MAX_LEVEL + 1) - 1) / MAX_LEVEL : 1;
// Class intrinsics.
// RANGER_GRAZE: a hit the Ranger fails to Evade still deals less damage, RANGER_GRAZE x the chance to Evade, counting
// Evade only up to GRAZE_EVADE_CAP (at .5 and 60: at most 30% less). Hits that can't be Evaded ignore it.
// WITCH_ES_LIFE_REGEN: the Witch regenerates this share of her maximum Energy Shield as Life per second, at most
// WITCH_ES_REGEN_MAX of her maximum Life. Only real Life regeneration: Zealot's Oath and Glutton's Maw never see it.
// WITCH_ABSORB: Witch hits taken deal WITCH_ABSORB less x WITCH_ABSORB_POOL / (WITCH_ABSORB_POOL + max Life + ES before
// reservation): about 22% at level 1, 10% for a level 50 Life Witch, nothing for CI. Adding Life or ES always helps.
const RANGER_GRAZE = .5,
    GRAZE_EVADE_CAP = 60,
    WITCH_ES_LIFE_REGEN = .01,
    WITCH_ES_REGEN_MAX = .10,
    WITCH_ABSORB = .25,
    WITCH_ABSORB_POOL = 1000;
const classes = {
    marauder: { name: "Marauder", charge: "endurance", card: { signature: "Deals 17% more damage, regenerates 3% of maximum Life per second, and gains Fortify from Melee hits without a shield, or from Blocks with one.", strength: "The most Life and Armour of the three, built to stand in the press and take the blows.", weakness: "Heavy weapons, a step slower than the other two, and no Evasion: every hit lands." }, str: 17, dex: 5, int: 3, life: 175, lifePerLevel: 18, lifeRegenPct: .03, damageMore: .17, mana: 35, minDamage: 5, maxDamage: 10, crit: 5, armour: 10, armourPerLevel: 5, evasion: 0, evasionPerLevel: 0, starterWeapon: "Spiked Mace", starterArmor: "Chain Vest", starterOffhand: "Kite Shield" },
    witch: { name: "Witch", charge: "power", card: { signature: `Her robes, foci and shields carry Energy Shield, a second pool over Life, she regenerates Life equal to ${+(WITCH_ES_LIFE_REGEN * 100).toFixed(2)}% of her maximum Energy Shield per second (at most ${+(WITCH_ES_REGEN_MAX * 100).toFixed(1)}% of her maximum Life), and she starts with the deepest Mana. Absorb: Hits deal less damage to her, an effect that fades as her Life and Energy Shield grow.`, strength: "The widest choice of all: Fire, Cold, Lightning, Chaos and Minion spells, each a different build.", weakness: "The least Life of the three, fragile early until Energy Shield and passives catch up." }, str: 3, dex: 5, int: 17, life: 100, lifePerLevel: 10, esLifeRegen: WITCH_ES_LIFE_REGEN, absorb: WITCH_ABSORB, mana: 100, minDamage: 2, maxDamage: 5, crit: 6, armour: 0, armourPerLevel: 1, evasion: 0, evasionPerLevel: 0, starterWeapon: "Ashen Wand", starterArmor: "Scholar Robe", starterOffhand: "Bone Focus" },
    ranger: { name: "Ranger", charge: "frenzy", card: { signature: `Regenerates 2% of maximum Life per second and leeches 1% of damage dealt as Life, damage over time included. Graze: Hits that aren't Evaded deal less damage, by ${+(RANGER_GRAZE * 100).toFixed(1)}% of the chance to Evade (counting up to ${GRAZE_EVADE_CAP}%).`, strength: "The fastest attacks and the highest Critical Strike Chance, with Evasion to slip blows.", weakness: "Less Life and Armour than a Marauder; a hit that is not dodged is felt." }, str: 5, dex: 17, int: 5, life: 110, lifePerLevel: 12, lifeRegenPct: .02, leech: .01, graze: RANGER_GRAZE, mana: 55, minDamage: 4, maxDamage: 8, crit: 12, armour: 5, armourPerLevel: 3, evasion: 25, evasionPerLevel: 5, starterWeapon: "Hunter Bow", starterArmor: "Leather Jerkin", starterOffhand: "Buckler" }
};
// Weapon types each skill can be used with (the main-hand weapon's type).
const STRENGTH_MELEE = ["Sword", "Mace", "Axe", "Maul"],
    BOWS = ["Bow"],
    SHORT_BLADES = ["Dagger", "Claw"],
    SPELL_FOCI = ["Wand", "Staff", "Scepter"];

// `tags`: the skill tags its mechanics use, in this order: Attack, AoE, Duration, Curse, Physical, Fire,
// Lightning, Cold, Chaos, Critical, Charge, Strike, Slam, Spell, Melee, Minion.
// Skills. Hit damage = (base + stat × coefficient + flat) × skill speed scale (see getSkillDamageScale).
// `weapons`: the main hand must hold one of these types to use the skill.
// `effects` gives each skill its mechanic (see "Skill mechanics"); `mastered` replaces values from SKILL_MASTERY_LEVEL.
const SKILL_MASTERY_LEVEL = 40;
const skillsMastered = () => Boolean(player) && player.level >= SKILL_MASTERY_LEVEL;
const skills = {
    // Marauder / Strength (Physical, Fire, Cold)
    heavyStrike: { name: "Heavy Strike", tags: ["Attack", "Physical", "Strike", "Charge", "Melee"], type: "attack", stat: "str", coefficient: .99, flat: 7, cooldown: 1000, mana: 0, element: "Physical", weapons: STRENGTH_MELEE, effects: { stagger: .25, enduranceSpeed: .04 },
        description: "A crushing blow with a 25% chance to Stagger [the enemy loses its next attack]. Each Endurance Charge grants 4% increased Attack Speed with it. Costs 0 Mana.", mastered: { effectiveness: 1.14, coefficient: 1.76, flat: 19, cooldown: 850 } },
    boneRend: { name: "Rending Strike", tags: ["Attack", "Duration", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: .6, flat: 4, cooldown: 700, mana: 2, element: "Physical", weapons: STRENGTH_MELEE, effects: { rend: { perStack: .06, max: 5, duration: 4 } },
        description: "A swift, rending strike. Each hit adds a stack of Rend [enemy takes 6% more Physical damage per stack], (up to 5, 4 seconds).", mastered: { coefficient: 1.03, flat: 12, cooldown: 550, mana: 2 } },
    shieldBash: { name: "Shield Crash", tags: ["Attack", "AoE", "Physical", "Slam", "Melee"], type: "attack", stat: "str", coefficient: .62, flat: 7, cooldown: 1200, mana: 5, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, needsShield: true, effects: { stagger: .20, blockMore: .01 },
        description: "Drive your shield through the pack. Needs a shield. Deals 1% more damage per 1% chance to Block, and has a 20% chance to Stagger [the enemy loses its next attack].", mastered: { effectiveness: 1.2, coefficient: .98, flat: 14, cooldown: 1000, mana: 4 } },
    moltenStrike: { name: "Molten Strike", tags: ["Attack", "Duration", "Physical", "Fire", "Strike", "Melee"], type: "attack", stat: "str", coefficient: .73, flat: 4, cooldown: 950, mana: 5, element: "Physical", weapons: STRENGTH_MELEE, effects: { convert: { Fire: 1 }, ignite: { chance: 1, perSecond: .25, duration: 3 } },
        description: "A fiery strike: all of its Physical damage is converted to Fire (it keeps Physical increases). Every hit Ignites [the enemy burns for 25% of the hit each second for 3 seconds (only the strongest burn applies)].", mastered: { effectiveness: 1.28, coefficient: 1.38, flat: 10, cooldown: 800, mana: 4 } },
    sunder: { name: "Sundering Slam", tags: ["Attack", "AoE", "Duration", "Physical", "Slam", "Melee"], type: "attack", stat: "str", coefficient: .71, flat: 6, cooldown: 1200, mana: 5, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, effects: { stance: { duration: 3 } },
        description: "A shockwave into the enemy's stance. Broken stance [the enemy deals 20% less damage and takes 10% more] (3 seconds).", mastered: { coefficient: 1.13, flat: 13, cooldown: 1000, mana: 4 } },
    glacialHammer: { name: "Glacial Hammer", tags: ["Attack", "Duration", "Physical", "Cold", "Strike", "Melee"], type: "attack", stat: "str", coefficient: 1.06, flat: 11, cooldown: 1300, mana: 6, element: "Physical", weapons: STRENGTH_MELEE, effects: { convert: { Cold: 1 }, chill: { duration: 3 }, freeze: { chance: .15, duration: 1 } },
        description: "A slow, frost-laden blow: all of its Physical damage is converted to Cold (it keeps Physical increases). It Chills [enemy deals 20% less damage for 3 seconds], with a 15% chance to Freeze [enemy cannot attack] for 1 second.", mastered: { coefficient: 1.74, flat: 21, cooldown: 1100, mana: 5 } },
    riposte: { name: "Retaliate", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: .85, flat: 6, cooldown: 1000, mana: 3, element: "Physical", weapons: STRENGTH_MELEE, effects: { retaliate: { share: .5, perBlock: .01, cooldown: 2 } },
        description: "A punishing counter. When you Block, you instantly strike back for 50% of its hit plus 1% per 1% chance to Block, at most once every 2 seconds.", mastered: { coefficient: 1.33, flat: 14, cooldown: 850, mana: 3 } },
    bloodfireSlam: { name: "Blazing Slam", tags: ["Attack", "AoE", "Duration", "Physical", "Fire", "Slam", "Melee"], type: "attack", stat: "str", coefficient: .80, flat: 5, cooldown: 1250, mana: 6, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, effects: { convert: { Fire: 1 }, ignite: { chance: .5, perSecond: .20, duration: 3 } },
        description: "A fiery slam across the pack: all of its Physical damage is converted to Fire (it keeps Physical increases). It has a 50% chance to Ignite [the enemy burns for 20% of the hit each second for 3 seconds (only the strongest burn applies)].", mastered: { coefficient: 1.30, flat: 10, cooldown: 1050, mana: 5 } },
    frostquakeSlam: { name: "Frostquake Slam", tags: ["Attack", "AoE", "Duration", "Physical", "Cold", "Slam", "Melee"], type: "attack", stat: "str", coefficient: .71, flat: 6, cooldown: 1200, mana: 5, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, effects: { convert: { Cold: 1 }, chill: { duration: 3 }, freeze: { chance: .10, duration: 1 } },
        description: "Shatter the ground into ice: all of its Physical damage is converted to Cold (it keeps Physical increases). It Chills [enemy deals 20% less damage for 3 seconds], with a 10% chance to Freeze [enemy cannot attack] for 1 second.", mastered: { coefficient: 1.13, flat: 13, cooldown: 1000, mana: 4 } },

    // Ranger / Dexterity (Physical, Lightning, Cold, Chaos)
    frenzy: { name: "Frenzy", tags: ["Attack", "Physical", "Charge"], type: "attack", stat: "dex", coefficient: .99, flat: 5, cooldown: 550, mana: 2, element: "Physical", weapons: BOWS, effects: { frenzy: true },
        description: "Rapid frenzied arrows. Every hit gains a Frenzy Charge.", mastered: { coefficient: 1.27, flat: 10, cooldown: 420, mana: 2 } },
    rendingSlice: { name: "Dual Slice", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "dex", coefficient: .95, flat: 6, cooldown: 700, mana: 4, element: "Physical", weapons: SHORT_BLADES, effects: { bolts: 2, boltDamage: .55 },
        description: "Two swift slices, each dealing 55% damage and rolling its own critical strike.", mastered: { coefficient: 1.17, flat: 10, cooldown: 580, mana: 3 } },
    arrowhail: { name: "Arrowhail", tags: ["Attack", "AoE", "Duration", "Physical"], type: "attack", stat: "dex", coefficient: .64, flat: 3, cooldown: 1000, mana: 6, target: "aoe", element: "Physical", weapons: BOWS, effects: { bolts: 3, boltDamage: .35, bleed: { perSecond: .15, duration: 3, max: 3, onHit: true } },
        description: "Let your quiver blot out the sun: fires 3 arrows over the pack, each dealing 35% damage, rolling its own critical strike and causing Bleeding [15% of the hit each second for 3 seconds] (up to 3 bleeds).", mastered: { coefficient: .79, flat: 6, cooldown: 850, mana: 5 } },
    hoarfrostArrow: { name: "Hoarfrost Arrow", tags: ["Attack", "Duration", "Physical", "Cold", "Critical"], type: "attack", stat: "dex", coefficient: .95, flat: 5, cooldown: 900, mana: 4, element: "Physical", weapons: BOWS, effects: { convert: { Cold: 1 }, chill: { duration: 3 }, critBonus: 5, chilledCrit: .5 },
        description: "An arrow of black ice: all of its Physical damage is converted to Cold (it keeps Physical increases). It Chills [enemy deals 20% less damage for 3 seconds], has +5% Critical Strike Chance, and 50% increased Critical Strike Chance against Chilled enemies.", mastered: { coefficient: 1.18, flat: 9, cooldown: 760, mana: 3 } },
    viperStrike: { name: "Viper Strike", tags: ["Attack", "Duration", "Physical", "Chaos", "Strike", "Melee"], type: "attack", stat: "dex", coefficient: .89, flat: 4, cooldown: 750, mana: 5, element: "Physical", weapons: SHORT_BLADES, effects: { convert: { Chaos: 1 }, poison: { perSecond: .15, duration: 4 } },
        description: "Strikes with a venom-coated weapon: all of its Physical damage is converted to Chaos (it keeps Physical increases). Every hit adds a Poison stack: 15% of the hit each second for 4 seconds. Stacks without limit.", mastered: { coefficient: 1.12, flat: 6, cooldown: 600, mana: 4 } },
    lightningArrow: { name: "Lightning Arrow", tags: ["Attack", "Duration", "Physical", "Lightning"], type: "attack", stat: "dex", coefficient: .77, flat: 4, cooldown: 820, mana: 5, element: "Physical", weapons: BOWS, effects: { convert: { Lightning: 1 }, shock: { duration: 4 } },
        description: "A charged arrow: all of its Physical damage is converted to Lightning (it keeps Physical increases). It Shocks [enemy takes 15% more damage for 4 seconds].", mastered: { coefficient: .94, flat: 7, cooldown: 700, mana: 4 } },
    tornadoShot: { name: "Tornado Shot", tags: ["Attack", "AoE", "Physical", "Lightning"], type: "attack", stat: "dex", coefficient: .80, flat: 5, cooldown: 500, mana: 3, target: "aoe", element: "Physical", weapons: BOWS, effects: { convert: { Lightning: 1 } },
        description: "Arrows loosed in cyclonic fury, tearing through the whole pack: all of its Physical damage is converted to Lightning (it keeps Physical increases).", mastered: { coefficient: 1.00, flat: 9, cooldown: 400, mana: 3 } },
    whirlingBlades: { name: "Whirling Blades", tags: ["Attack", "AoE", "Physical", "Melee"], type: "attack", stat: "dex", coefficient: 1.07, flat: 6, cooldown: 500, mana: 2, target: "aoe", element: "Physical", weapons: SHORT_BLADES, effects: { momentum: { speed: .10, duration: 3 } },
        description: "A fast, spinning flurry of blades that cuts through the whole pack. Each kill grants Momentum: 10% increased Attack Speed for 3 seconds (a new kill refreshes it).", mastered: { coefficient: 1.33, flat: 11, cooldown: 400, mana: 2 } },
    toxicRain: { name: "Toxic Rain", tags: ["Attack", "AoE", "Duration", "Physical", "Chaos"], type: "attack", stat: "dex", coefficient: .49, flat: 3, cooldown: 1000, mana: 6, target: "aoe", element: "Physical", weapons: BOWS, effects: { convert: { Chaos: 1 }, bolts: 3, boltDamage: .35, poison: { perSecond: .15, duration: 4 } },
        description: "Fires 3 venomous arrows, each dealing 35% damage (all of its Physical damage is converted to Chaos; it keeps Physical increases), rolling its own critical strike and adding a Poison stack: 15% of the hit each second for 4 seconds. Stacks without limit.", mastered: { coefficient: .61, flat: 6, cooldown: 850, mana: 5 } },
    iceShot: { name: "Ice Shot", tags: ["Attack", "AoE", "Duration", "Physical", "Cold"], type: "attack", stat: "dex", coefficient: .94, flat: 5, cooldown: 820, mana: 5, target: "aoe", element: "Physical", weapons: BOWS, effects: { convert: { Cold: 1 }, chill: { duration: 3 } },
        description: "A frost-tipped arrow that bursts over the pack: all of its Physical damage is converted to Cold (it keeps Physical increases). It Chills: the enemy deals 20% less damage for 3 seconds.", mastered: { coefficient: 1.14, flat: 8, cooldown: 700, mana: 4 } },

    // Witch / Intelligence (Fire, Cold, Lightning, Chaos)
    spark: { name: "Spark", tags: ["AoE", "Lightning", "Spell"], type: "spell", stat: "int", coefficient: .34, flat: 1, cooldown: 500, mana: 3, target: "aoe", element: "Lightning", weapons: SPELL_FOCI, effects: { bolts: 3, boltDamage: .40, powerSpeed: .04 },
        description: "Fires 3 errant bolts, each dealing 40% damage and rolling its own critical strike. Each Power Charge grants 4% increased Cast Speed with it.", mastered: { coefficient: .72, flat: 5, cooldown: 400, mana: 3 } },
    frostbolt: { name: "Frostbolt", tags: ["Duration", "Cold", "Spell"], type: "spell", stat: "int", coefficient: 1.22, flat: 3, cooldown: 850, mana: 5, element: "Cold", weapons: SPELL_FOCI, effects: { chill: { duration: 3 }, esFlat: .05 },
        description: "A piercing bolt of cold that Chills [enemy deals 20% less damage for 3 seconds]. Its hit adds 5% of your maximum Energy Shield as damage, which damage increases don't scale.", mastered: { coefficient: 2.60, flat: 8, cooldown: 700, mana: 4 } },
    fireball: { name: "Firebolt", tags: ["Duration", "Fire", "Spell"], type: "spell", stat: "int", coefficient: 1.45, flat: 3, cooldown: 1000, mana: 6, element: "Fire", weapons: SPELL_FOCI, effects: { ignite: { chance: .35, perSecond: .30, duration: 3 } },
        description: "A bolt of flame with a 35% chance to Ignite: the enemy burns for 30% of the hit each second for 3 seconds (only the strongest burn applies).", mastered: { coefficient: 3.1, flat: 10, cooldown: 850, mana: 5 } },
    essenceDrain: { name: "Essence Drain", tags: ["Duration", "Chaos", "Spell"], type: "spell", stat: "int", coefficient: .34, flat: 1, cooldown: 900, mana: 7, element: "Chaos", weapons: SPELL_FOCI, effects: { drain: { perSecond: .22, duration: 4, spread: .25 } }, esOnKill: .03,
        description: "A weak bolt of chaos that Drains the enemy: 22% of the hit each second for 4 seconds. Drains stack without limit. When a Drained enemy dies, there is a 25% chance its Drains spread to the next pack, keeping their time left at half their damage. Recover 3% of maximum Energy Shield on kill.", mastered: { coefficient: .72, flat: 5, cooldown: 750, mana: 6 } },
    freezeSnap: { name: "Freeze Snap", tags: ["AoE", "Duration", "Cold", "Spell"], type: "spell", stat: "int", coefficient: 1.08, flat: 5, cooldown: 1100, mana: 9, target: "aoe", element: "Cold", weapons: SPELL_FOCI, effects: { chill: { duration: 3 }, freeze: { chance: .15, duration: 1 } },
        description: "Freeze everything around you: a burst of cold over the pack that Chills [enemy deals 20% less damage for 3 seconds], with a 15% chance to Freeze [enemy cannot attack] for 1 second.", mastered: { coefficient: 2.27, flat: 15, cooldown: 950, mana: 8 } },
    firestorm: { name: "Firestorm", tags: ["AoE", "Duration", "Fire", "Spell"], type: "spell", stat: "int", coefficient: 1.01, flat: 4, cooldown: 1000, mana: 8, target: "aoe", element: "Fire", weapons: SPELL_FOCI, effects: { ignite: { chance: .5, perSecond: .20, duration: 3 } },
        description: "Flaming bolts rain down on the whole pack, with a 50% chance to Ignite: the enemy burns for 20% of the hit each second for 3 seconds (only the strongest burn applies).", mastered: { coefficient: 2.16, flat: 12, cooldown: 850, mana: 7 } },
    plagueNova: { name: "Death Contagion", tags: ["AoE", "Duration", "Chaos", "Spell"], type: "spell", stat: "int", coefficient: .75, flat: 3, cooldown: 1000, mana: 8, target: "aoe", element: "Chaos", weapons: SPELL_FOCI, effects: { poison: { perSecond: .15, duration: 4 } },
        description: "Infect everything around you: a wave of rot that Poisons the whole pack. Every hit adds a Poison stack, 15% of the hit each second for 4 seconds. Stacks without limit.", mastered: { coefficient: 1.55, flat: 10, cooldown: 850, mana: 7 } },
    stormLance: { name: "Storm Lance", tags: ["Duration", "Lightning", "Spell"], type: "spell", stat: "int", coefficient: 1.05, flat: 3, cooldown: 850, mana: 6, element: "Lightning", weapons: SPELL_FOCI, effects: { shock: { duration: 4 } },
        description: "Call upon the power of the storm: a lance of lightning that Shocks [enemy takes 15% more damage for 4 seconds].", mastered: { coefficient: 2.33, flat: 8, cooldown: 700, mana: 5 } },
    // Raise Army: its element, targeting, numbers and mechanic come from the chosen minion type (minionTypes, see armySkill).
    raiseArmy: { name: "Raise Army", tags: ["Attack", "Spell", "Minion"], type: "spell", stat: "int", minion: true, coefficient: .80, flat: 3, cooldown: 1000, mana: 0, element: "Physical", weapons: SPELL_FOCI, effects: {},
        description: "Raise an undying army: Gravewake Skeletons, Taerkan Mages or Grimrot Wraiths. Each volley, every minion strikes with its own full hit, so more minions deal more damage. Minions reserve Mana and cost Mana upkeep each second while you fight. All your Spell Damage and other bonuses apply to them. Each fighting minion takes 2% of the Damage from Hits for you, up to 20%.", mastered: { cooldown: 850 } }
};
// Strikes: every chance to make a pack explode is halved (strikeExplodeScale); the skill text says so.
const STRIKE_EXPLODE_SCALE = .5;
Object.values(skills).forEach(skill => { if (skill.tags.includes("Strike")) skill.description += " As a Strike, its chances to make a pack explode are halved." });
// ----- Raise Army (Witch minions) -----
// One skill, three kinds of minion, chosen in Town on the Minion Management panel (by the Inventory paperdoll).
// Every use is one volley: one full hit per fighting minion (`bolts`), each dealing MINION_HIT_SHARE of the skill's hit,
// so more minions deal more damage. Minions are immortal and never take hits.
// Reservation: MINION_RESERVE_BASE of maximum Mana plus MINION_RESERVE_EACH per minion, divided by
// (1 + Mana Reservation Efficiency); mastery (level 40) adds MINION_MASTERED_EFFICIENCY. It can never pass 100%, so the
// army you can hold is at most 10 + 20 × efficiency; without Eldritch Battery the unreserved Mana must also pay one second
// of upkeep (see minionCap). With Eldritch Battery the reservation is taken from Energy
// Shield first (it still counts as a share of Mana) and Energy Shield then recharges MINION_ES_RESERVED_RECHARGE as fast.
// Upkeep: each minion costs MINION_UPKEEP_PCT of your total maximum Mana every second while you fight (Energy Shield first
// with Eldritch Battery).
// Minions you can't pay for that second don't strike (see payArmyUpkeep).
// Each minion's hit also adds flat damage equal to its type's manaDamage share of your total maximum Mana; hitMore scales
// that type's hits (more damage).
const MINION_RESERVE_BASE = .50,
    MINION_RESERVE_EACH = .05,
    MINION_MASTERED_EFFICIENCY = .10,
    MINION_ES_RESERVED_RECHARGE = .5,
    MINION_UPKEEP_PCT = .01,
    MINION_HIT_SHARE = .1,
    ARMY_GUARD_EACH = .02, // Army Guard: each fighting minion takes 2% of the Damage from Hits for you...
    ARMY_GUARD_MAX = .2, // ...up to 20% (10 minions)
    MINION_SHOWN = 12, // most minion figures drawn (the count is still shown in full)
    MINION_ELEMENTS = ["Fire", "Cold", "Lightning"];
// Auras: one at a time (or none), chosen in the paperdoll's aura socket and changed freely. Defences only.
// `reserve` is the share of maximum Mana it reserves (Life with Blood Magic), divided by (1 + Mana Reservation
// Efficiency from gear). `stats` are read through auraStat (js/stats.js); `text` is what the socket and picker show.
// The order here is the picker's order.
// Aura levels: auras open at the first Milestone (character level 10) and gain a level at each Milestone (character
// level only, never Player Level from gear). Level 1 has `floor` (AURA_FLOOR unless set) of the full `stats`, rising
// evenly to the full stats at level 5 (character level 50). Reservation is the same at every level. In `text`, {stat}
// shows that stat at the aura's level (see auraValue / auraText).
const AURA_FLOOR = .5;
const auras = {
    determination: { name: "Determination", reserve: .5, stats: { armourPct: .3 }, text: ["{armourPct}% increased Armour"] },
    grace: { name: "Grace", reserve: .5, stats: { evasionPct: .3 }, text: ["{evasionPct}% increased Evasion Rating"] },
    discipline: { name: "Discipline", reserve: .5, floor: .7, stats: { esMore: .1, esRecharge: .15 }, text: ["{esMore}% more maximum Energy Shield", "Energy Shield recharges {esRecharge}% faster"] },
    purityOfElements: { name: "Purity of Elements", reserve: .35, stats: { elementalRes: 20 }, text: ["+{elementalRes}% to all Elemental Resistances"] },
    temperance: { name: "Temperance", reserve: .35, stats: { chaosRes: 20 }, text: ["+{chaosRes}% to Chaos Resistance"] },
    stoneward: { name: "Stoneward", reserve: .4, stats: { physAsCold: .2 }, text: ["{physAsCold}% of Physical Damage from Hits taken as Cold Damage"] },
    vitality: { name: "Vitality", reserve: .35, stats: { regenPct: .01 }, text: ["Regenerate {regenPct}% of maximum Life per second"] },
    blooddrinker: { name: "Blooddrinker", reserve: .25, floor: .75, stats: { lifeLeech: .0025 }, text: ["Leech {lifeLeech}% of Damage dealt as Life"] }
};

// Share of a Chaos hit that skips Energy Shield and goes straight to Life (the rest hits Energy Shield first).
const CHAOS_ES_BYPASS = .25;
function chaosEsBypass() { return CHAOS_ES_BYPASS }
const minionTypes = {
    skeletons: { name: "Gravewake Skeletons", short: "Skeletons", element: "Physical", manaDamage: .15, hitMore: .97, coefficient: .70, flat: 3, mastered: { coefficient: 1.50, flat: 9 }, effects: { rend: { perStack: .06, max: 5, duration: 4 } },
        text: "Single target: each Skeleton's hit adds a Rend [enemy takes 6% more Physical damage per stack] stack (up to 5, 4 seconds). Each hit adds Physical Damage equal to 15% of your maximum Mana." },
    mages: { name: "Taerkan Mages", short: "Mages", target: "aoe", manaDamage: .10, hitMore: 1.24, coefficient: .64, flat: 3, mastered: { coefficient: 1.36, flat: 9 }, effects: { carryOverkill: true },
        elementEffects: { Fire: { ignite: { chance: .35, perSecond: .30, duration: 3 } }, Cold: { chill: { duration: 3 }, freeze: { chance: .04, duration: 1 } }, Lightning: { shock: { duration: 4 } } },
        text: "Area: bolts of your chosen element strike the whole pack, and damage left over from a killing blow carries into the next pack. Fire Ignites (35% chance, 30% of the hit each second for 3 seconds), Cold Chills and has a 4% chance per Mage to Freeze for 1 second, Lightning Shocks. Each hit adds damage equal to 10% of your maximum Mana." },
    wraiths: { name: "Grimrot Wraiths", short: "Wraiths", element: "Chaos", manaDamage: .10, hitMore: .71, coefficient: .53, flat: 3, mastered: { coefficient: 1.14, flat: 8 }, effects: { poison: { perSecond: .15, duration: 4 }, wither: { perStack: .05, max: 6, duration: 6 } },
        text: "Single target: each Wraith's hit Poisons (15% of the hit each second for 4 seconds, stacking without limit) and Withers (up to 6 stacks, 6 seconds): the enemy takes 5% more damage per stack. Each hit adds damage equal to 10% of your maximum Mana." }
};
const defaultMinions = () => ({ type: "skeletons", element: "Fire", count: 5, cores: {} });
// The class whose stat a skill uses: its skills are listed first and in its colour.
const skillClass = skill => ({ str: "marauder", dex: "ranger", int: "witch" })[skill.stat];
const recommendedSkill = { marauder: "heavyStrike", witch: "spark", ranger: "frenzy" };
// Each enemy deals one damage type: physical (reduced by Armour) or fire / cold / lightning / chaos
// (reduced by that Resistance). resPenalty lowers your elemental resistances while fighting in the zone,
// chaosPenalty your Chaos Resistance (maps count as the Wastes, plus their own mods).
// deathXpLoss: dying there (or in a map, which counts as the Wastes) costs that share of the level's experience.
// Zone monsters have ZONE_MONSTER_LIFE times their zone's hp, so fights last a few rounds and stronger
// characters level faster (map monsters too: they start from a level-50 Zone 5 monster). xpRate scales each zone's
// experience (tuned for about 8 hours to level 50); dropRate scales its item drops per kill. Like PoE's acts, zones drop
// gear sparingly, so crafting carries a build through the campaign, and maps are a high-quality pour: about a Wastes
// pack's gear per pack at base juice, but mostly Rare. Drops still rise zone by zone; motes and treasures rise by zone in their own tables.
// Per map kill, MAP_LOOT_MORE raises item drops and MAP_CURRENCY_MORE raises motes, Treasures and gold.
// packLife / packDamage: more Life / damage for that zone's packs only (never bosses); Zone 5's also apply to map and Depths packs.
const ZONE_MONSTER_LIFE = 5, MAP_LOOT_MORE = 3, MAP_CURRENCY_MORE = 2.1, MAP_TIER_YIELD = .03;
// Map loot (not the Labyrinth Depths): MAP_GEAR_SCALE of the map gear chance; Rare share MAP_RARE_BASE + MAP_RARE_PER_ILVL
// per item level over 50, up to MAP_RARE_CAP (the rest Magic); Augmentation, Twisted and Void Motes at MAP_HIGH_MOTE_SCALE.
const MAP_GEAR_SCALE = .25, MAP_RARE_BASE = .68, MAP_RARE_PER_ILVL = .0125, MAP_RARE_CAP = .95, MAP_HIGH_MOTE_SCALE = .6;
const zones = {
    beach: { name: "Zone 1: The Beach", min: 1, max: 10, hp: 52, damage: 10, xp: 27, xpRate: .143, dropRate: .05, goldMin: 7, goldMax: 14, resPenalty: 0, enemies: [{ name: "Drowned Ghoul", type: "physical" }, { name: "Salted Skeleton", type: "physical" }, { name: "Corpse Crab", type: "physical" }, { name: "Tidebound Walker", type: "cold" }, { name: "Salt Wraith", type: "cold" }] },
    caves: { name: "Zone 2: The Caves", min: 11, max: 20, hp: 267, damage: 47, xp: 101, xpRate: .354, dropRate: .095, goldMin: 25, goldMax: 48, resPenalty: 0, enemies: [{ name: "Bone Lantern", type: "fire" }, { name: "Cave Wight", type: "cold" }, { name: "Rotting Miner", type: "physical" }, { name: "Mossbone Brute", type: "physical" }, { name: "Blind Burrower", type: "chaos" }] },
    marsh: { name: "Zone 3: The Blighted Marsh", min: 21, max: 30, hp: 518, packDamage: 1.15, damage: 110, xp: 255, xpRate: .696, dropRate: .145, goldMin: 58, goldMax: 96, resPenalty: 10, chaosPenalty: 5, deathXpLoss: .05, enemies: [{ name: "Bog Revenant", type: "physical" }, { name: "Plague Toad", type: "chaos" }, { name: "Marsh Hag", type: "lightning" }, { name: "Fen Stalker", type: "cold" }, { name: "Rotting Treant", type: "chaos" }] },
    keep: { name: "Zone 4: The Forsaken Keep", min: 31, max: 40, hp: 1154, packDamage: 1.15, damage: 260, xp: 616, xpRate: 1.7, dropRate: .65, goldMin: 144, goldMax: 228, resPenalty: 20, chaosPenalty: 10, deathXpLoss: .05, enemies: [{ name: "Blackguard Shade", type: "chaos" }, { name: "Crypt Knight", type: "physical" }, { name: "Cinder Warlock", type: "fire" }, { name: "Iron Wraith", type: "cold" }, { name: "Hollow Captain", type: "lightning" }] },
    wastes: { name: "Zone 5: The Cinder Wastes", min: 41, max: 50, hp: 2565, packLife: 1.3, packDamage: 1.15, damage: 560, xp: 2100, xpRate: 2.58, dropRate: .8, goldMin: 420, goldMax: 648, resPenalty: 25, chaosPenalty: 15, deathXpLoss: .05, enemies: [{ name: "Ashbound Revenant", type: "chaos" }, { name: "Cinder Hound", type: "fire" }, { name: "Charred Knight", type: "physical" }, { name: "Ember Wraith", type: "fire" }, { name: "Smouldering Colossus", type: "physical" }] }
};
// Expedition Map zone cards: a short description of each zone.
const zoneInfo = {
    beach: { blurb: "The wreck-strewn shore below Tarefall, where the drowned prisoners of Tarno's ships crawl back out of the surf." },
    caves: { blurb: "Flooded mine tunnels under the cliffs. Something down here keeps the dead miners digging." },
    marsh: { blurb: "A rotting fen where Taela Grimrot's undead army still wanders. The air itself wears down your resistances." },
    keep: { blurb: "A fallen Tarnoan fortress, held by knights who never stopped standing guard after they died." },
    wastes: { blurb: "Scorched plains near the Labyrinth's heart, where the Atanhoa's corruption burns hottest." }
};
// Campaign bosses: each guards the way from its zone to the next (the last one, the Labyrinth) from its own node
// on the Expedition Map, and must be slain before that zone opens. One fights at its level with its zone's
// top-level monster's Life and damage, times BOSS_LIFE and BOSS_DAMAGE (and GATE_LIFE_MORE, GATE_DAMAGE_MORE), and pays out like a Rare pack.
// Its first kill also grants an unidentified Unique and its bounty: Motes (currency keys) and Treasures (treasureDefs keys), by count.
// elements: the damage types it turns between, before every attack or every switchSeconds. lifeMore, damageMore: its own Life and damage multipliers.
const gateBosses = {
    bloatedFisher: { name: "The Bloated Fisher", zone: "beach", next: "caves", level: 11, type: "physical", bounty: { chaos: 2 },
        blurb: "A drowned net-man swollen to thrice his size, dragging his catch of corpses up the tideline on rusted hooks." },
    beastbat: { name: "Malformed Beastbat", zone: "caves", next: "marsh", level: 21, type: "cold", bounty: { chaos: 3 },
        blurb: "Something in the deep tunnels bred wrong. It hangs from the ceiling of the last mine shaft, frost on its torn wings." },
    grimrotsGasp: { name: "Grimrot's Gasp", zone: "marsh", next: "keep", level: 31, type: "chaos", lifeMore: .7, damageMore: .75, bounty: { exalted: 1 },
        blurb: "A wraith the size of a brigship's mast, its jaw hung open in a tormented scream that never ends. It emerges from Grimrot's resting place to feed upon any living matter it can find." },
    hank: { name: "Hank, the Prisoner", zone: "keep", next: "wastes", level: 41, type: "physical", elements: ["physical", "lightning"], bounty: { exalted: 2, annulment: 1 },
        blurb: "A giant convict the Keep could never kill, so it chained him. He swings a burning axe, and storms crackle in his chains." },
    labyrinthSentinel: { name: "Labyrinth Sentinel", zone: "wastes", next: "labyrinth", level: 50, type: "fire", elements: ["fire", "cold", "lightning"], switchSeconds: 3, bounty: { divine: 1, spoiledDelversHoard: 1 },
        blurb: "An Atanho carved in black stone at the Labyrinth's gate, one great eye and a glaive. Its light turns from fire to frost to storm." }
};
// The Expedition Map (Town): icons/world-map.webp in 3600×2400 units. Points are where each label sits; its dot
// is drawn just above. pulses are the corruption sources: x, y, radius, colour, seconds per pulse, delay.
const WORLD_MAP = {
    width: 3600, height: 2400, image: "icons/world-map.webp",
    zones: { beach: [1900, 1322], caves: [2277, 1214], marsh: [2552, 1389], keep: [2850, 1160], wastes: [2660, 836] },
    labyrinth: [2781, 560], tarefall: [2133, 1502], yarged: [1271, 1549], training: [2290, 1630],
    // Campaign boss skulls (their centre) where halfway along the road would sit under a label; the road bends through them.
    gates: { bloatedFisher: [2035, 1135], beastbat: [2470, 1112], grimrotsGasp: [2850, 1378] },
    places: [["Jakaqani", 1975, 440], ["Port Lyrel", 1530, 1165, "end"], ["Fort Janna", 1710, 1850]],
    // Lore landmarks (Johnathan's spots), shown once their Codex entry unlocks with the Port: Codex id, x, y, glyph, name offset (y).
    landmarks: [["taerkansFall", 1387, 743, "cairn", 58], ["grimrotsRest", 2709, 1488, "grave", 58], ["laaksHunt", 2279, 801, "arrows", -54]],
    pulses: [[2781, 470, 420, "blight", 3.6, 0], [2760, 480, 220, "core", 2.2, .4], [2700, 774, 260, "ember", 4.4, 1.1], [3020, 1000, 170, "blight", 5.2, 2],
        [2552, 1327, 190, "rot", 4.8, .6], [2330, 900, 150, "blight", 5.6, 1.7], [3150, 560, 190, "blight", 4.2, 2.6], [2300, 420, 160, "blight", 6, .9],
        [1500, 600, 140, "blight", 6.4, 3], [3000, 1700, 150, "blight", 5.8, 1.3]]
};
// Hover text for places on the open Expedition Map, by the name shown on the map (Johnathan's lore).
const WORLD_LORE = {
    "Tarefall": () => "The only lively urban center of Gravewake, it is a humble city founded by General Tare. You are here, aiding this town in its attempt to survive in this hellscape.",
    "Jakaqani": () => "The landing site of the Makoan people, it is a small, struggling rudimentary village, dwarfed even by Tarefall."
        + (player.classKey === "marauder" ? " You landed here, and made your way to Tarefall on an expedition for aid." : ""),
    "Port Lyrel": () => "The first expeditionary landing site & city by Tarnoans, abandoned 200 years ago after Taerkan laid ruin to the Port. It is now infested with undead, urging many to avoid it entirely.",
    "Fort Janna": () => "Once a Tarnoan security fort for prison ships passing through the bay, it was occupied by pirates, then was sacked by Taela Grimrot. It still stands, infested with Grimrot's automatons.",
    "Taerkan's Fall": () => CODEX.taerkansFall.text,
    "Grimrot's Rest": () => CODEX.grimrotsRest.text,
    "Laak's Hunt": () => CODEX.laaksHunt.text,
    "Ruins of Yarged": () => company ? "Your bustling village built in the remains of ancient ruins." : "Ancient ruins of a city. Hasn't been touched in centuries."
};
const damageTypes = ["physical", "fire", "cold", "lightning", "chaos"],
    damageTypeNames = { physical: "Physical", fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos" };
// Old saves may reference zones that no longer exist.
const zoneRenames = { arena: "wastes" };
// Saved characters using a skill that was reworked into another one.
// Old skill keys and the skill a saved character moves to (the 2026-11-22 skill rework removed or merged these).
const skillRenames = { lightningSpear: "tornadoShot", earthshatter: "sunder", infernalBlow: "bloodfireSlam", lacerate: "boneRend", bonecrusher: "glacialHammer",
    puncturingShot: "arrowhail", snipe: "hoarfrostArrow", heavyShot: "frenzy", phantomLash: "rendingSlice", barrage: "arrowhail",
    arc: "spark", voidBlast: "essenceDrain", glacialSpike: "frostbolt", incinerate: "fireball", rimeNova: "freezeSnap" };
// About 1 Atan's Mote per this many Sublime Motes (2026-11-29: ~90 h of mapping per Atan's Mote, was 31,132.8).
// Ruin's Quantity and Rarity don't apply to Atan's Motes (loot.js defeatEnemy), so deep Ruin ranks don't outrun it.
const TRANSMUTES_PER_MIRROR = 850000;
// Mote chance per kill. The zone columns are the campaign; `maps` is every map, the Depths, Company mappers and Tomes.
// Campaign rates (2026-11-29) are set for a campaign that takes 45% more kills: by level 40 about 4-5 Void,
// 1 Holy, 1 Ascendant and no Transcendent; by level 50 about 12-15 Void, 4-5 Holy, 3-4 Ascendant, 2 Transcendent.
const currencyDropRates = {
    // Motes are scarce in the first two zones and grow more common zone by zone.
    transmute: { beach: .00614678, caves: .0109276, marsh: .0223105, keep: .0728508, wastes: .0819571, maps: .12608784 },
    chaos: { beach: .00170744, caves: .00409785, marsh: .0103585, keep: .038702, wastes: .0455317, maps: .0700488 },
    exalted: { beach: .000788048, caves: .00210146, marsh: .00505665, keep: .0210146, wastes: .0262683, maps: .0350244 },
    twisting: { beach: .000591037, caves: .0015761, marsh: .00413725, keep: .015761, wastes: .0197012, maps: .0262683 },
    // From the Caves on; about 1 in 265 kills in maps.
    annulment: { beach: 0, caves: .0000815616, marsh: .000214102, keep: .000815629, wastes: .0010573, maps: .00377607 },
    // Very rare, from the Marsh on, picking up in the Cinder Wastes: about 1 in 1,860 kills in maps.
    divine: { beach: 0, caves: 0, marsh: .0000601504, keep: .000171853, wastes: .000413521, maps: .00053704 },
    // As rare as a Holy Mote in maps; a little rarer in the Cinder Wastes.
    sacred: { beach: 0, caves: 0, marsh: .0000601504, keep: .000171853, wastes: .000295372, maps: .00053704 },
    // From the Cinder Wastes on: about 1 in 2,380 kills in maps.
    dominance: { beach: 0, caves: 0, marsh: 0, keep: 0, wastes: .000234959, maps: .00041957 }
};
// Light and Bound Motes sit between Sublime (the commonest) and Havoc; Null sits between Havoc and Augmentation.
const zoneRates = (from, share) => Object.fromEntries(Object.entries(from).map(([zone, rate]) => [zone, rate * share]));
currencyDropRates.alteration = zoneRates(currencyDropRates.transmute, .8);
currencyDropRates.binding = zoneRates(currencyDropRates.transmute, .65);
currencyDropRates.scouring = zoneRates(currencyDropRates.chaos, .7);
// Extremely rare: 1 per TRANSMUTES_PER_MIRROR transmutes, about 1 in 6.7 million kills in maps (before Quantity, find and Rarity bonuses).
currencyDropRates.mirror = zoneRates(currencyDropRates.transmute, 1 / TRANSMUTES_PER_MIRROR);
const currencyNames = { transmute: "Sublime Mote", alteration: "Light Mote", binding: "Bound Mote", scouring: "Null Mote", chaos: "Havoc Mote", exalted: "Augmentation Mote", twisting: "Twisted Mote", annulment: "Void Mote", divine: "Holy Mote", sacred: "Ascendant Mote", dominance: "Transcendent Mote", mirror: "Atan's Mote" };
// ----- Treasures -----
// Rare finds that aren't currency. They drop from kills like motes (Item Quantity, find bonuses and
// Item Rarity raise the chance), stack, and open with a right-click in the Inventory.
// rate: chance per kill in the Cinder Wastes and maps; earlier zones get TREASURE_ZONE_SCALE of it.
// rarity: share of Item Rarity that applies (default all of it). Contents: gold [min, max],
// motes (that many of one random Mote, never Reflected), or a unique of uniqueTiers [min, max]
// (tierWeights replaces the usual per-tier odds; the unique boxes lean to their rarer tiers).
// zones: only drops in these zones (maps count as the Wastes); the bigger coinbags take over after.
// maps: only drops inside maps. tomes: [count, Exquisite chance, Prime chance] Labyrinth Tomes (cascading, like map drops).
// Treasure uniques come from every class; jewellery and Heirloom uniques are this much likelier.
const TREASURE_FAVOURED_UNIQUE_WEIGHT = 1.25;
const TREASURE_ZONE_SCALE = { beach: .03, caves: .08, marsh: .21, keep: .8, wastes: 1 };
const treasureDefs = {
    beggarsPurse: { name: "Beggar's Purse", flavor: "A modest coinbag.", rate: .0015, gold: [1000, 5000], zones: ["beach", "caves"] },
    relicBox: { name: "Relic Box", flavor: "A musty estate box. Grants a random common Unique.", rate: .00064, uniqueTiers: [7, 9], tierWeights: { 9: 15, 8: 19, 7: 23 } },
    tarnoansCoinbag: { name: "Tarnoan's Coinbag", flavor: "A fat coinbag.", rate: .00012, gold: [250000, 500000] },
    motebag: { name: "Motebag", flavor: "Grants 5 of a random Mote.", rate: .00006, motes: 5 },
    preservedRelicCase: { name: "Preserved Relic Case", flavor: "A box specially made to handle precious cargo. Grants a random uncommon Unique. Rarely, a Legendary.", rate: .000048, uniqueTiers: [3, 6], legendaryChance: 1 / 1000, tierWeights: { 6: 8, 5: 10, 4: 11, 3: 10 } },
    wealthyTarnoansCoinbag: { name: "Wealthy Tarnoan's Coinbag", flavor: "A very fat coinbag.", rate: .00006, gold: [750000, 1000000] },
    nobleTarnoansPurse: { name: "Noble Tarnoan's Purse", flavor: "A shoulderbag for coin. Lucky you.", rate: .00002, rarity: .5, gold: [1500000, 2000000] },
    motehoard: { name: "Motehoard", flavor: "Grants 10 of a random Mote.", rate: .00001, rarity: .5, motes: 10 },
    spoiledDelversHoard: { name: "Spoiled Delver's Hoard", flavor: "A rotted satchel of Labyrinth Tomes. Grants 2 random Tomes, mostly Tattered.", rate: .000057, maps: true, tomes: [2, .02, .15] },
    intactDelversHoard: { name: "Intact Delver's Hoard", flavor: "A delver's satchel, still dry. Grants 4 random Tomes, often Prime.", rate: .000038, maps: true, tomes: [4, .08, .4] },
    immaculateDelversHoard: { name: "Immaculate Delver's Hoard", flavor: "A sealed scholar's chest. Grants 8 random Tomes, never Tattered.", rate: .000019, maps: true, tomes: [8, .25, 1] },
    masterpieceLockbox: { name: "Masterpiece Lockbox", flavor: "A beautifully crafted lockbox that has somehow survived the Gravewake wastes. Grants a random rare Unique.", rate: .000008, rarity: .5, uniqueTiers: [0, 2], tierWeights: { 2: 2.5, 1: 3, 0: 2.75 } },
    // Never drops (rate 0): RELIC_SHARDS_PER_CASE Relic Shards, from Uniques Rajan breaks down, fuse into one.
    mendedRelicCase: { name: "Mended Relic Case", flavor: "Relic Shards fused back into a case. Grants a random Unique of Tier 2 or better. Rarely, a Legendary.", rate: 0, uniqueTiers: [0, 2], legendaryChance: 1 / 500, tierWeights: { 2: 6, 1: 3, 0: 1.1 } },
    // Never drop (rate 0): sold Under the Table by Chero Rindi (CHERO_OFFERS). See cheroUnique (loot.js).
    cherosBackstock: { name: "Chero's Backstock", flavor: "Odds and ends from under Chero's counter. Grants a random Unique.", rate: 0, chero: true, uniqueTiers: [1, 3], tierOdds: { 3: 55, 2: 33, 1: 12 } },
    cherosCollection: { name: "Chero's Collection", flavor: "Pieces Chero keeps back for the right buyer. Grants a random Unique.", rate: 0, chero: true, uniqueTiers: [0, 2], tierOdds: { 2: 60, 1: 32, 0: 8 }, prized: true },
    cherosPrize: { name: "Chero's Prize", flavor: "Chero's own. Not for sale, officially. Grants a Chase or Legendary Unique.", rate: 0, chero: true, uniqueTiers: [0, 0], tierOdds: { 0: 50 }, legendaryChance: .5, prized: true, unfound: true }
};
// ----- Under the Table (Chero Rindi's side panel, opens at Ruin 1) -----
// Each Chero Treasure rolls Legendary by legendaryChance, else a tier by tierOdds (percent of all opens, the odds its tooltip shows), then a Unique
// of your class or all classes within it (never Depths-only). prized: Uniques tagged prized are CHERO_PRIZED_WEIGHT as
// likely within their tier. unfound: Uniques you have never found (getUniquesSeen, the loot filter's list) are
// CHERO_UNFOUND_WEIGHT as likely, Legendaries too. Neither ever changes the tier or Legendary odds.
// Prices: cost as at Ruin CHERO_PRICE_RANK. scales: follows your highest Ruin like your drops do (INFINITE_RANK_YIELD per rank).
const CHERO_PRIZED_WEIGHT = 4, CHERO_UNFOUND_WEIGHT = 4, CHERO_PRICE_RANK = 69;
const CHERO_OFFERS = {
    cherosBackstock: { rarity: "Common to Rare Unique", odds: [["Common", 3], ["Uncommon", 2], ["Rare", 1]], cost: { gold: 2500000, transmute: 400, alteration: 300, binding: 250, chaos: 150 } },
    cherosCollection: { rarity: "Uncommon to Chase Unique", odds: [["Uncommon", 2], ["Rare", 1], ["Chase", 0]], scales: true, cost: { gold: 16000000, scouring: 480, exalted: 400, twisting: 480, annulment: 48 } },
    cherosPrize: { rarity: "Chase or Legendary Unique", odds: [["Chase", 0], ["Legendary", "legendary"]], scales: true, cost: { gold: 60000000, divine: 200, sacred: 200, dominance: 120 } }
};
const RELIC_SHARDS_PER_CASE = 10;
const withArticle = name => `${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}`;

// ----- Endless Labyrinth (endgame maps) -----
// Maps unlock at MAP_UNLOCK_LEVEL and start dropping in Zone 5 at MAP_DROP_LEVEL. Each map tier
// needs one completed map of every biome, then a Boss Key of that tier to fight its boss and
// unlock the next tier.
const MAP_UNLOCK_LEVEL = 50,
    MAP_DROP_LEVEL = 48,
    MAX_MAP_TIER = 10,
    MAP_STASH_LIMIT = 40, // maps only; Boss Keys always fit
    MAP_PORTALS = 6, // deaths allowed inside one map
    MAP_TIER_GROWTH = 1.20, // map monsters get 20% more Life per tier above 1, compounding (Tier 10: ×5.16; Tier 1 = a level-50 Zone 5 monster)
    MAP_TIER_DAMAGE_GROWTH = 1.12, // ...and 12% more damage per tier, compounding (Tier 10: ×2.77)
    MAP_TIER_POWER = .35, // Labyrinth Depths only: +35% life per tier above 1 (linear)
    MAP_TIER_DAMAGE = .15, // ...and +15% damage per tier above 1
    MAP_TIER_ACCURACY = .10, // ...and +10% accuracy per tier above 1 (see monsterAccuracy)
    MAP_TIER_QUANTITY = 4, // base Item Quantity % per map tier, before map mods
    MAP_TIER_RARITY = 6, // base Item Rarity % per map tier, before map mods
    MAP_DROP_CHANCE = .006, // per kill inside a map, × item quantity (plus one reward map per completed map)
    OPEN_WORLD_MAP_CHANCE = .012, // per kill in Zone 5 from MAP_DROP_LEVEL (always Tier 1)
    PRE_LAB_MAP_MORE = .25, // ...× this until the Labyrinth opens, so players arrive with a handful of maps to sustain from
    // Boss Keys are earned, not dropped: each completed frontier map that counts for its band gives 1 + Item Quantity/100
    // Sigils for its tier (fractions carry), and BOSS_KEY_SIGILS of them form that tier's Boss Key.
    // A Boss Key attempt that ends without the kill gives half a key's Sigils back.
    BOSS_KEY_SIGILS = [12, 22, 34], // Entry (Tiers 1-4) / Middle (5-8) / Deep (9-10)
    LAB_MEMORY_SIGILS = .25, // Labyrinth memory: a tier's Boss Key costs this share (rounded up) once any character in this browser has beaten its boss
    // Labyrinth boss trial: the boss enrages at LAB_ENRAGE_SECONDS (by band), then deals LAB_ENRAGE_STEP more damage
    // every LAB_ENRAGE_EVERY seconds; every LAB_SLAM_EVERY seconds (wound up at second 6) it slams for LAB_SLAM_MORE
    // times a normal hit of its own damage type, every defence applying. One attempt (one Boss Key map) runs one clock.
    LAB_ENRAGE_SECONDS = [90, 75, 75],
    LAB_ENRAGE_STEP = .25,
    LAB_ENRAGE_EVERY = 5,
    LAB_SLAM_EVERY = 8,
    LAB_SLAM_MORE = 2.5,
    BOSS_LIFE = 8, // every boss: map, Depths, unique map finales, campaign gates and the Training Grounds
    BOSS_DAMAGE = 1.32,
    MAP_BASE_LIFE = 1.5, // every map monster, Tier 1 up: the Labyrinth's entry gear check
    MAP_BASE_DAMAGE = 1.44,
    MAP_BOSS_LIFE_MORE = 5, // Labyrinth bosses on top of BOSS_LIFE: a gear check before each new tier
    BOSS_RARES = 2, // Rares a Labyrinth boss drops, one with a Holy mod (BOSS_HOLY_MODS); Item Quantity doesn't add more
    BOSS_HOLY_MODS = 1,
    MAP_BOSS_DAMAGE_MORE = 1.3,
    GATE_LIFE_MORE = 3, // campaign gate bosses (gateBosses) on top of BOSS_LIFE: a gear check before each new zone.
    // The Labyrinth Sentinel comes out at a Tier 1 Labyrinth boss's Life and about half of its damage.
    GATE_DAMAGE_MORE = 1.2,
    // Outleveled campaign zones: past a zone's top level plus OUTLEVELED_XP_GRACE (the level its next zone opens at),
    // each further level multiplies its experience by OUTLEVELED_XP_MORE, down to OUTLEVELED_XP_FLOOR.
    OUTLEVELED_XP_GRACE = 1,
    OUTLEVELED_XP_MORE = .3,
    OUTLEVELED_XP_FLOOR = .01,
    ZONE_PACK_DAMAGE_MORE = 2, // campaign zone packs only (not gate bosses, maps or Lab bosses, which share the Wastes base hit)
    ZONE_ENTRY_LEVELS = 5, // ...reached over a zone's first levels: normal hits at its lowest level, full at lowest + this (zonePackDamageMore)
    XP_REQUIRED_BASE = 145, // XP for level 2; each level needs 24% more (campaign ~8 h at 1x)
    UNIQUE_MAP_CHANCE = .04, // chance that a map dropped by a map monster is a unique map instead
    UNIQUE_MAP_QUANTITY = 50, // every unique map's Item Quantity %, in place of the tier base and mods
    UNIQUE_MAP_RARITY = 100, // every unique map's Item Rarity %
    ELDERSQUID_MAX_UNIQUE_TIER = 6; // The Eldersquid's uniques skip the commonest tiers (7–9)
// ----- Mindscapes: the frontiers of Atan's dead mind, which the Labyrinth builds as it delves deeper -----
// Rare Tier 10 maps that drop only in Infinite maps. They open as Infinite maps at your rank + MINDSCAPE_RANK_STEP,
// hold MINDSCAPE_PACKS packs and end with a random Labyrinth boss (no Brilliance), roll only Mindscape mods
// (mapModDefs with mindscape: true, up to the Abyssal tier) and take only Havoc and Twisted Motes. Their Rare gear and
// jewels can drop Atan-touched: 5 or 6 mods, a cap the item keeps for good (item.modCap, read by maxMods).
const MINDSCAPE_SHARE = .05, // of the maps an Infinite map gives (drops and the completion map)
    MINDSCAPE_SELF_SHARE = .005, // ...when that map is itself a Mindscape
    MINDSCAPE_SCRYER_CHANCE = .02, // an Exquisite Scryer's Tome map in an Infinite map comes out a Mindscape
    MINDSCAPE_RANK_STEP = 10, // monsters scale as your Infinite rank + this
    MINDSCAPE_PACKS = 60, // then the boss
    MINDSCAPE_PORTALS = 3,
    MINDSCAPE_KILL_WEIGHT = 1.5, // Infinite kills per pack (60 packs = 90, about a Tier 10 map's 95)
    MINDSCAPE_RARES = 8, // Rare packs per Mindscape before mods (Tier 10 maps: MAP_RARES_MAX)
    MINDSCAPE_RARITY = 50, // base Item Rarity % on top of the tier's
    MINDSCAPE_GEAR_MORE = .6, // gear drops per pack against Tier 10: fewer, juicier
    MINDSCAPE_HIGH_UNIQUE_MORE = 2, // Tier 3-0 Uniques this much likelier
    MINDSCAPE_MOD_GROWTH = .02, // Mindscape mod values grow this much per Infinite rank, up to each mod's ceiling
    MINDSCAPE_ESCALATION_CAP = 50, // most the "for each pack slain" mod adds up to (%)
    ATAN_TOUCHED_CHANCE = .175, // of a Mindscape's Rare gear and jewels, before map mods
    ATAN_SIX_SHARE = 5 / 17.5, // of those, six-mod (the rest five)
    MINDSCAPE_BOSS_ATAN = .75, // each Rare the Mindscape boss drops
    MINDSCAPE_BOSS_RARES = 3; // Rares its boss drops (one with a Holy mod; Item Quantity doesn't add more)
// Which maps complete a biome, by tier band (like Path of Exile's map completion). Higher rarities count too.
const MAP_TIER_BANDS = [
    { name: "Entry Maps", maxTier: 4, rarity: "Magic", corrupted: false },
    { name: "Middle Maps", maxTier: 8, rarity: "Rare", corrupted: false },
    { name: "Deep Maps", maxTier: 10, rarity: "Rare", corrupted: true }
];
const labyrinthBiomes = {
    coast: { name: "Coast", zone: "beach" },
    caverns: { name: "Caverns", zone: "caves" },
    marsh: { name: "Marsh", zone: "marsh" },
    city: { name: "City", zone: "keep" },
    wastes: { name: "Wastes", zone: "wastes" }
};
// One boss per map tier.
const labyrinthBosses = [
    { name: "The Drowned Matriarch", type: "cold" },
    { name: "Gorgath, Tyrant of the Deep", type: "physical" },
    { name: "The Rot Mother", type: "chaos" },
    { name: "Vellum, the Hollow King", type: "lightning" },
    { name: "Cindermaw", type: "fire" },
    { name: "The Bone Choir", type: "cold" },
    { name: "The Ashen Seraph", type: "fire" },
    { name: "The Stormbound Warden", type: "lightning" },
    { name: "Vorr, Eater of Paths", type: "chaos" },
    { name: "The Labyrinth Heart", type: "physical" }
];
// Map modifiers make a map harder; in exchange each one adds Item Quantity and Item Rarity.
// side: prefix or suffix (a map holds up to 3 of each). tiers: value range for Lesser / Greater / Augmented (code key "Exalted").
// quantity / rarity: what each tier adds (%).
// Mods that only hurt some builds (block, evasion, mana) pay little; ones that hurt everyone pay most.
const mapModDefs = {
    monsterDamage: { side: "suffix", text: mod => `Monsters deal ${mod.value}% more damage`, tiers: [[12, 18], [20, 28], [30, 40]], quantity: [5, 8, 12], rarity: [7, 12, 18] },
    monsterLife: { side: "prefix", text: mod => `Monsters have ${mod.value}% more life`, tiers: [[15, 22], [25, 35], [40, 50]], quantity: [4, 7, 10], rarity: [6, 10, 15] },
    monsterCrit: { side: "suffix", text: mod => `Monsters have +${mod.value}% critical strike chance`, tiers: [[4, 6], [8, 11], [14, 18]], quantity: [2, 4, 6], rarity: [3, 6, 9] },
    monsterElemental: { side: "suffix", text: mod => `Monsters deal ${mod.value}% of their damage as extra ${damageTypeNames[mod.element] || "Fire"}`, tiers: [[4, 6], [9, 11], [14, 16]], quantity: [3, 6, 9], rarity: [5, 9, 13] },
    playerRes: { side: "prefix", text: mod => `Players have −${mod.value}% to all resistances`, tiers: [[8, 12], [14, 18], [20, 24]], quantity: [5, 8, 12], rarity: [7, 12, 18] },
    playerDamage: { side: "prefix", text: mod => `Players deal ${mod.value}% less damage`, tiers: [[6, 9], [11, 15], [17, 22]], quantity: [5, 8, 12], rarity: [7, 12, 18] },
    playerArmour: { side: "prefix", text: mod => `Players have ${mod.value}% less armour`, tiers: [[15, 20], [25, 35], [40, 50]], quantity: [3, 5, 8], rarity: [4, 8, 12] },
    playerBlock: { side: "suffix", text: mod => `Players have ${mod.value}% less chance to block`, tiers: [[10, 15], [18, 24], [28, 35]], quantity: [2, 3, 5], rarity: [3, 5, 8] },
    playerDodge: { side: "prefix", text: mod => `Players have ${mod.value}% less Evasion Rating`, tiers: [[10, 15], [18, 24], [28, 35]], quantity: [2, 3, 5], rarity: [3, 5, 8] },
    playerRegen: { side: "suffix", text: mod => `Players have ${mod.value}% less life regeneration`, tiers: [[25, 35], [45, 55], [70, 80]], quantity: [2, 4, 6], rarity: [3, 6, 9] },
    playerManaRegen: { side: "suffix", text: mod => `Players have ${mod.value}% less mana regeneration`, tiers: [[20, 25], [30, 40], [45, 55]], quantity: [2, 4, 6], rarity: [3, 6, 9] },
    monsterRegen: { side: "suffix", text: mod => `Monsters regenerate ${mod.value}% of their Life per second`, tiers: [[1, 2], [2, 3], [3, 5]], quantity: [2, 4, 6], rarity: [3, 6, 9] },
    playerEs: { side: "prefix", text: mod => `Players have ${mod.value}% less maximum Energy Shield`, tiers: [[12, 16], [17, 24], [25, 32]], quantity: [3, 5, 8], rarity: [4, 8, 12] },
    playerLife: { side: "prefix", text: mod => `Players have ${mod.value}% less maximum Life`, tiers: [[6, 9], [11, 15], [17, 22]], quantity: [5, 8, 12], rarity: [7, 12, 18] },
    playerMana: { side: "prefix", text: mod => `Players have ${mod.value}% less maximum Mana`, tiers: [[15, 20], [25, 35], [36, 40]], quantity: [2, 3, 5], rarity: [3, 5, 8] },
    playerEsRecharge: { side: "suffix", text: mod => `Players have ${mod.value}% less Energy Shield Recharge`, tiers: [[25, 35], [45, 55], [56, 62]], quantity: [2, 4, 6], rarity: [3, 6, 9] },
    playerSpeed: { side: "suffix", text: mod => `Players have ${mod.value}% less Attack and Cast Speed`, tiers: [[5, 8], [10, 13], [15, 20]], quantity: [5, 8, 12], rarity: [7, 12, 18] },
    // Mindscape mods (mindscape: true): only on Mindscapes, which roll nothing else. Four tiers, the last Abyssal.
    // Values grow MINDSCAPE_MOD_GROWTH per Infinite rank up to `ceiling` (mods without one are open-ended: Life only,
    // never damage). effects: [[mapModTotal key, scale]]. Every monster-offence mod is a prefix, so a map has 3 at most.
    // They pay Item Rarity and Atan-touched chance (`atan`, % more), never Item Quantity.
    msDamage: { side: "prefix", mindscape: true, text: mod => `Monsters deal ${mod.value}% more Damage`, tiers: [[18, 24], [26, 32], [34, 40], [40, 50]], ceiling: 80, effects: [["monsterDamage", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msPenetration: { side: "prefix", mindscape: true, text: mod => `Monster Hits Penetrate ${mod.value}% of your Resistances`, tiers: [[4, 5], [6, 7], [8, 9], [10, 12]], ceiling: 15, effects: [["monsterPen", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msChaos: { side: "prefix", mindscape: true, element: "chaos", text: mod => `Monsters deal ${mod.value}% of their Damage as extra Chaos`, tiers: [[5, 7], [8, 9], [10, 11], [12, 15]], ceiling: 20, effects: [["monsterElemental", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msCrit: { side: "prefix", mindscape: true, text: mod => `Monsters have +${mod.value}% Critical Strike Chance and +${mod.value * 2}% Critical Strike Multiplier`, tiers: [[8, 10], [11, 13], [14, 17], [18, 22]], ceiling: 30, effects: [["monsterCrit", 1], ["monsterCritMulti", 2]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msSpeed: { side: "prefix", mindscape: true, text: mod => `Monsters attack ${mod.value}% more often`, tiers: [[6, 8], [9, 11], [12, 14], [15, 18]], ceiling: 25, effects: [["monsterSpeed", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msEscalation: { side: "prefix", mindscape: true, text: mod => `Monsters deal ${mod.value / 10}% more Damage for each pack slain, up to ${MINDSCAPE_ESCALATION_CAP}% (not the boss)`, tiers: [[3, 4], [4, 5], [5, 6], [6, 8]], ceiling: 10, effects: [["monsterEscalation", .1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] },
    msRareEnrage: { side: "prefix", mindscape: true, text: mod => `Rare monsters deal up to ${mod.value}% more Damage as they lose Life`, tiers: [[15, 20], [22, 27], [28, 34], [35, 40]], ceiling: 60, effects: [["rareEnrage", 1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] },
    msLife: { side: "suffix", mindscape: true, text: mod => `Monsters have ${mod.value}% more Life`, tiers: [[30, 38], [40, 48], [50, 58], [60, 75]], effects: [["monsterLife", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msRarePacks: { side: "suffix", mindscape: true, text: mod => `${mod.value}% more Rare packs`, tiers: [[25, 35], [36, 45], [46, 58], [60, 80]], effects: [["rarePacks", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msBossLife: { side: "suffix", mindscape: true, text: mod => `The boss has ${mod.value}% more Life`, tiers: [[35, 45], [46, 58], [60, 75], [80, 100]], effects: [["bossLife", 1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] },
    msRareMods: { side: "suffix", mindscape: true, text: mod => `Rare monsters have ${mod.value} extra Modifier${mod.value === 1 ? "" : "s"}`, tiers: [[1, 1], [1, 1], [1, 1], [1, 1]], ceiling: 2, effects: [["rareExtraMods", 1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] },
    msPools: { side: "suffix", mindscape: true, text: mod => `Players have ${mod.value}% less maximum Life and Energy Shield`, tiers: [[6, 8], [8, 10], [10, 12], [12, 15]], ceiling: 20, effects: [["playerLife", 1], ["playerEs", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msRecovery: { side: "suffix", mindscape: true, text: mod => `Players have ${mod.value}% less Recovery from Regeneration, Leech, Life on Kill and Energy Shield Recharge`, tiers: [[20, 26], [27, 33], [34, 40], [40, 50]], ceiling: 60, effects: [["playerRegen", 1], ["playerLifeOnKill", 1], ["playerEsRecharge", 1], ["playerLeech", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msLessDamage: { side: "suffix", mindscape: true, text: mod => `Players deal ${mod.value}% less Damage`, tiers: [[7, 9], [9, 11], [12, 14], [15, 18]], ceiling: 25, effects: [["playerDamage", 1]], quantity: [0, 0, 0, 0], rarity: [6, 9, 13, 18], atan: [3, 5, 7, 10] },
    msRegen: { side: "suffix", mindscape: true, text: mod => `Monsters regenerate ${mod.value / 10}% of their Life per second (not the boss)`, tiers: [[5, 7], [8, 10], [11, 14], [15, 20]], ceiling: 30, effects: [["packRegen", .1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] },
    msBossEnrage: { side: "suffix", mindscape: true, text: mod => `The boss enrages ${mod.value} seconds sooner`, tiers: [[4, 5], [6, 7], [8, 9], [10, 12]], ceiling: 20, effects: [["bossEnrageSooner", 1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] },
    msBossSlam: { side: "suffix", mindscape: true, text: mod => `The boss slams ${mod.value}% more often`, tiers: [[6, 8], [9, 11], [12, 14], [15, 20]], ceiling: 30, effects: [["bossSlamMore", 1]], quantity: [0, 0, 0, 0], rarity: [5, 8, 11, 15], atan: [2, 4, 6, 8] }
};
// Unique maps: a fixed name, biome and tier, no random mods (so no crafting), UNIQUE_MAP_QUANTITY and
// UNIQUE_MAP_RARITY, and an effect read with uniqueMapEffect(). text: the lines shown on the map.
const uniqueMapDefs = {
    tarnansFolly: { name: "Motley's Folly", biome: "coast", tier: 5, effect: { itemsToGold: true },
        text: ["All item drops are converted to Gold"] },
    dwellersDepths: { name: "Dweller's Depths", biome: "caverns", tier: 4, effect: { monsterPower: 1.25, eldersquid: { name: "The Eldersquid", type: "chaos" } },
        text: ["Ends with The Eldersquid, a more powerful boss dealing Chaos damage who drops 2 Uniques of higher rarity", "Monsters are 25% more powerful"] },
    forgottenParadise: { name: "Forgotten Paradise", biome: "coast", tier: 10, effect: { uniqueChance: 3, tier0Weight: 1.65 },
        text: ["200% increased chance to find Uniques", "Tier 0 Uniques are slightly more likely"] },
    peregrinesLanding: { name: "Peregrine's Landing", biome: "wastes", tier: 2, effect: { rareAccessories: true },
        text: ["All items found are Accessories, and are at least Rare"] },
    cartographersBog: { name: "Cartographer's Bog", biome: "marsh", tier: 3, effect: { yieldPerKill: 10, mapFind: 1.5 },
        text: ["Item Rarity and Quantity are increased by 10% for every pack slain inside this map", "Find 50% more Maps"] },
    azinisNightmare: { name: "Azini's Nightmare", biome: "city", tier: 8, effect: { currencyFind: .5, monsterDamage: 1.5, monsterLife: 1.25 },
        text: ["Currency found is 100% rarer", "Monsters deal 50% more damage", "Monsters have 25% increased Maximum Life"] },
    chaoticMaelstrom: { name: "Chaotic Maelstrom", biome: "wastes", tier: 1, effect: { doubleChaos: true, monsterRarity: 3 },
        text: ["Find an extra Havoc Mote whenever you find a Havoc Mote", "Monsters have a much higher chance to be Magic or Rare"] },
    // chaseWeight is hidden: it isn't on the map's text.
    apexPredatorHideout: { name: "Apex Predator Hideout", biome: "caverns", tier: 9, effect: { allRare: true, rareMinTier: "Greater", divineChance: .05, chaseWeight: 3 },
        text: ["All monsters are Rare", "Rare items found have at least Greater mods, and are more likely to roll Holy mods"] },
    deliriousRuins: { name: "Delirious Ruins", biome: "city", tier: 6, effect: { corruptedExalted: true },
        text: ["All items found are Twisted, but roll with at least 4 Augmented mods"] },
    floodedRoyalCemetery: { name: "Flooded Royal Cemetery", biome: "marsh", tier: 7, effect: { bossKeyChance: 2, bossKeyMinMods: 5, currencyFind: .5, monsterDamage: 1.5, monsterLife: 1.25 },
        text: ["100% more Sigils toward Boss Keys, and Boss Keys formed have at least 5 mods","Currency found is 100% rarer", "Monsters deal 50% more damage", "Monsters have 25% increased Maximum Life"] }
};
// Carlisle and Genevieve's Map Juicing is retired (Labyrinth Tomes replace it): saves with juiced maps get their gold back.
const RETIRED_JUICE_GOLD = { rareMonsters: 750000, uniqueTier3: 1000000, uniqueTier2: 1500000, uniqueTier1: 2000000, goldForUniques: 500000, currency: 750000, rarity: 750000, bossKeys: 1000000 };
// The passive tree itself (the Atanhoa Web, shared by every class) lives in js/passive-tree.js.
const MILESTONE_EVERY = 10, // character levels per Milestone...
    MILESTONE_BONUS = .10, // ...each giving 10% increased maximum Life, maximum Energy Shield and Damage...
    MILESTONE_POINTS = [2, 4, 2, 4, 4], // ...and this many extra passive points (levels 10, 20, 30, 40 and 50): 65 points at level 50
    // Infinite Tier (after the Tier 10 boss): Tier 10 maps opened with it on count packs slain toward ranks.
    INFINITE_KILLS_PER_RANK = 500, // about 5 Tier 10 maps
    INFINITE_RANK_MORE = .05, // each rank: 5% more Life, ES, Armour, Evasion and Damage (additive across ranks)
    INFINITE_RANK_YIELD = 1, // ...and +1% Item Quantity and Rarity in Infinite maps
    INFINITE_REWARD_EVERY = 10, // ranks per Infinite reward (see grantInfiniteReward)
    INFINITE_REWARD_MAPS = 5, // Tier 10 maps in every Infinite reward
    INFINITE_ENEMY_EXPONENT = .8, // Infinite monsters get your rank multiplier to this power...
    INFINITE_ENEMY_GROWTH = 1.05, // ...times this per rank, compounding: early ranks are easy, deep ranks become a wall only gear pushes back
    INFINITE_ENEMY_DAMAGE_EXPONENT = .5, // Infinite map monsters' damage grows slower than their Life: your rank multiplier to this power...
    INFINITE_ENEMY_DAMAGE_GROWTH = 1.025, // ...times this per rank, compounding (rank 16: ×1.99 damage, ×3.49 Life; rank 30: ×3.32 damage, ×9.0 Life)
    // Ruin item level: Ruin maps, Mindscapes and the Depths drop items of a higher item level the deeper the rank they run at
    // (see ruinItemLevel). Past VALUE_LEVEL_CAP item level only opens the Abyssal tier; values stop growing.
    RUIN_ITEM_LEVEL_FAST = [25, .6], // up to this rank, +0.6 item level per rank (Ruin 25: 85)...
    RUIN_ITEM_LEVEL_SLOW = .2, // ...then +0.2 per rank...
    ITEM_LEVEL_CAP = 100, // ...up to this (Ruin 100)
    VALUE_LEVEL_CAP = 72, // mod values, base stats and drop tier odds stop growing here (the old top: Tier 10 boss drops, whose mods keep level 72)
    // Tempering (Crafting Bench): +1 item level for Holy Motes, TEMPER_COST × TEMPER_GROWTH^(times tempered), never past
    // the Ruin item level of your peak rank.
    TEMPER_COST = 5,
    TEMPER_GROWTH = 1.2;
// How each passive stat is described. kind: "pct" = stored as a fraction (0.06 → 6%),
// "num" = stored as shown (3 → +3, or 6 → +6% when the label has a %).
const passiveStatLabels = {
    life: { kind: "num", label: "{v} Life" },
    lifePct: { kind: "pct", label: "{v}% Maximum Life" },
    mana: { kind: "num", label: "{v} Mana" },
    manaPct: { kind: "pct", label: "{v}% Maximum Mana" },
    regen: { kind: "num", label: "{v} Life Regen / sec" },
    manaRegen: { kind: "num", label: "{v} Mana Regen / sec" },
    armour: { kind: "num", label: "{v} Armour" },
    armourPct: { kind: "pct", label: "{v}% Armour" },
    energyShield: { kind: "num", label: "{v} Energy Shield" },
    energyShieldPct: { kind: "pct", label: "{v}% increased maximum Energy Shield" },
    elementalRes: { kind: "num", label: "{v}% to All Elemental Resistances" },
    chaosRes: { kind: "num", label: "{v}% Chaos Resistance" },
    chaosAsRandom: { kind: "pct", label: "{v}% Chaos Damage taken as a Random Element" },
    maxRes: { kind: "num", label: "{v}% to Maximum All Elemental Resistances" },
    block: { kind: "num", label: "{v}% Block Chance (needs a shield)" },
    evasion: { kind: "num", label: "{v} Evasion Rating" },
    evasionPct: { kind: "pct", label: "{v}% increased Evasion Rating" },
    damageReduction: { kind: "pct", label: "{u}% reduced Damage taken" },
    physDr: { kind: "pct", label: "{u}% less Physical Damage taken from Hits" },
    str: { kind: "num", label: "{v} Strength" },
    dex: { kind: "num", label: "{v} Dexterity" },
    int: { kind: "num", label: "{v} Intelligence" },
    damage: { kind: "num", label: "{v} Physical Damage to Attacks" },
    spellDamage: { kind: "num", label: "{v} Spell Damage" },
    spell: { kind: "pct", label: "{v}% Spell Damage" },
    physical: { kind: "pct", label: "{v}% Physical Damage" },
    fire: { kind: "pct", label: "{v}% Fire Damage" },
    cold: { kind: "pct", label: "{v}% Cold Damage" },
    lightning: { kind: "pct", label: "{v}% Lightning Damage" },
    chaos: { kind: "pct", label: "{v}% Chaos Damage" },
    elemental: { kind: "pct", label: "{v}% Fire, Cold & Lightning Damage" },
    attackSpeed: { kind: "pct", label: "{v}% Attack Speed" },
    castSpeed: { kind: "pct", label: "{v}% Cast Speed" },
    chargeDuration: { kind: "pct", label: "{v}% Charge Duration" },
    crit: { kind: "num", label: "{v}% Critical Chance" },
    spellCrit: { kind: "num", label: "{v}% Critical Chance with spells" },
    critMulti: { kind: "pct", label: "{v}% Critical Damage" },
    dualWield: { kind: "flag", label: "Can wield a one-handed weapon in the off-hand" },
    dualWieldSpeed: { kind: "pct", label: "{v}% Attack Speed while dual wielding" },
    twoHandDamage: { kind: "pct", label: "{v}% Damage with two-handed weapons" },
    twoHandMeleeDamage: { kind: "pct", label: "{v}% Damage with two-handed melee weapons" }, // not bows (ranged)
    oneHandDamage: { kind: "pct", label: "{v}% Damage with one-handed weapons" },
    bowDamage: { kind: "pct", label: "{v}% Damage with bows" },
    executeDamage: { kind: "pct", label: "{v}% Damage against enemies on Low Life" },
    damageIncreased: { kind: "pct", label: "{v}% increased Damage" }, // Prestige only (js/prestige.js)
    lowLifeDamage: { kind: "pct", label: "{v}% Damage while on Low Life" },
    lifeOnKillPct: { kind: "pct", label: "Recover {u}% of maximum Life on kill" },
    esOnKillPct: { kind: "pct", label: "Recover {u}% of maximum Energy Shield on kill" },
    regenPct: { kind: "pct", label: "{v}% of maximum Life regenerated per second" },
    manaOnKillPct: { kind: "pct", label: "Recover {u}% of maximum Mana on kill" },
    leech: { kind: "pct", label: "{u}% of hit damage leeched as Life" },
    chaosLeech: { kind: "pct", label: "{u}% of Chaos Damage leeched as Life" },
    esLeech: { kind: "pct", label: "{u}% of hit damage leeched as Energy Shield" },
    leechIncreased: { kind: "pct", label: "{v}% increased Leech (Life and Energy Shield)" },
    manaCostReduction: { kind: "pct", label: "{u}% reduced Mana costs" },
    armourVsElemental: { kind: "pct", label: "Armour also reduces Fire, Cold & Lightning hits at {u}% effectiveness" },
    blockToArmour: { kind: "num", label: "You can no longer block; gain {u} Armour per 1% Block Chance you have" },
    doubleCast: { kind: "pct", label: "Spells have a {u}% chance to cast a second time for free" },
    doubleStrike: { kind: "pct", label: "Attacks have a {u}% chance to hit a second time" },
    bowDoubleStrike: { kind: "pct", label: "Bow Attacks have a {u}% chance to hit a second time" },
    meleeDoubleStrike: { kind: "pct", label: "Melee Attacks have a {u}% chance to hit a second time" },
    manaShield: { kind: "pct", label: "{u}% of damage taken is drained from Mana before Life" },
    nonCritPenalty: { kind: "pct", label: "Non-critical hits deal {u}% less damage" },
    // Keystone rules (2026-11-04 rework): broad power for every build of the class, with a real cost.
    attackSpeedMore: { kind: "pct", label: "{u}% more Attack Speed" },
    tribalFury: { kind: "pct", label: "Hits have a {u}% chance to Ignite (20% of the hit per second for 3 seconds) and a {u}% chance to Chill" },
    luckyCrit: { kind: "flag", label: "Your Critical Strike Chance is Lucky (rolled twice, the better result kept)" },
    noLeech: { kind: "flag", label: "You can't Leech" },
    maxEvade: { kind: "num", label: "{v}% to maximum chance to Evade" },
    noArmour: { kind: "flag", label: "You have no Armour" },
    spellCritMore: { kind: "pct", label: "{u}% more Critical Strike Chance with Spells" },
    critMore: { kind: "pct", label: "Your Critical Strikes deal {u}% more Damage" },
    evadeFlat: { kind: "num", label: "{v}% chance to Evade" },
    dotDuration: { kind: "pct", label: "Your damage over time lasts {u}% longer" },
    lessLifeEs: { kind: "pct", label: "{u}% less maximum Life and Energy Shield" },
    chaosInoculation: { kind: "flag", label: "Maximum Life becomes 1. You are immune to Chaos damage, and your Energy Shield recharge isn't stopped by Chaos hits" },
    dotDamage: { kind: "pct", label: "{v}% increased Damage over Time" },
    lessLife: { kind: "pct", label: "{u}% less maximum Life" },
    // Keystones of the 2026-11-21 restructure (see the KEYSTONE_ constants in js/stats.js for how they work).
    brutesCovenant: { kind: "pct", label: "{u}% more Physical Damage with Melee Attacks. Deal no non-Physical Damage" },
    resoluteTechnique: { kind: "pct", label: "{u}% more Attack Damage. Your hits can't be Critical Strikes" },
    unflinching: { kind: "pct", label: "Damage from a single Hit above {u}% of your maximum Life is taken over the next 4 seconds instead. 10% less Life Regeneration. Can't be held with Chaos Inoculation" },
    ironReflexes: { kind: "flag", label: "Your Evasion Rating also counts as Armour" },
    elementalOverload: { kind: "pct", label: "Critical Strikes grant Elemental Overload for 8 seconds: {u}% more Fire, Cold and Lightning Damage. Your Critical Strikes deal no extra damage" },
    zealotsOath: { kind: "flag", label: "Life Regeneration applies to Energy Shield instead. You don't regenerate Life" },
    recoup: { kind: "pct", label: "{u}% of the Life you lose to Hits is recovered over 4 seconds" },
    perfectAgony: { kind: "pct", label: "Your damage over time is as strong as if every hit were a Critical Strike, with half of your Critical Strike Multiplier. Your hits deal {u}% less damage" },
    bloodMagic: { kind: "flag", label: "Your skills cost Life instead of Mana. You have no Mana, so Raise Army keeps a single minion" },
    // Attribute-stacking Keystones and the 2026-11-22 type Notables (see ATTR_KEYSTONES in js/stats.js).
    mightUnbound: { kind: "flag", label: "1% increased Damage per 5 Strength above 250. Strength grants no Life or Armour" },
    flowingForm: { kind: "flag", label: "1% increased Damage per 5 Dexterity above 250. Dexterity grants no Evasion" },
    mindAscendant: { kind: "flag", label: "1% increased Damage per 5 Intelligence above 250. Intelligence grants no Energy Shield and half the Mana. Can't be held with Blood Magic" },
    shockEffect: { kind: "pct", label: "{v}% increased Effect of Shock" },
    maxEndurance: { kind: "num", label: "{v} to maximum Endurance Charges" },
    fortifyEffect: { kind: "pct", label: "{v}% increased Effect of Fortify" }
};

// ---------------------------------------------------------------------------------------------
// Brilliance Paths: an endgame subclass tree below each class's passive web (like PoE's Ascendancy).
// The first Labyrinth boss kill opens it: you pick one of your class's three Paths (free), then spend
// Brilliance Motes (one per first kill of each Labyrinth boss, MAX_MAP_TIER in all). The Path's home node
// costs the first Mote; each avenue is two small pathing nodes and a build-defining end node with a downside.
// 1 home + 9 Motes = three full avenues. Changing Path costs BRILLIANCE_PATH_CHANGE_GOLD and refunds every Mote.
// End nodes are static (no buffs, stacks or "recently"): their effects are read by the game code through
// brillianceRank() / brillianceValue(). `values` holds the numbers for each {placeholder} in text/downside.
// Stackers (soft scaling): bonus = k% × √(stat ÷ unit); unit is about a typical level 50 character's stat
// (measured with tools/sim.js --paths, 2026-11-04), so a typical character gets about k%.
const BLOCKED_RECENTLY = 4, // seconds a block counts as "recent" (Riposte)
    BRILLIANCE_PATH_CHANGE_GOLD = 2000000,
    // Charges: each class gains its own (Marauder Endurance, Witch Power, Ranger Frenzy). Values are % per charge.
    CHARGE_MAX = 3, // base maximum of each charge type
    CHARGE_DURATION = 4, // seconds; passives add increased Charge Duration
    CHARGE_ON_KILL = .05, // chance per kill to gain your class's charge
    CHARGE_TRIGGER_MAX = .5, // chance at the cap: per Block (Marauder), per Spell cast (Witch), per Crit (Ranger)
    CHARGE_DAMAGE = 2, // every charge: % increased Damage
    ENDURANCE_PHYS_REDUCTION = 4, // % less Physical Damage taken from hits
    ENDURANCE_RES = 4, // +% to all Elemental Resistances
    FRENZY_SPEED = 4, // % increased Attack Speed
    FRENZY_EVASION = 4, // % increased Evasion Rating
    POWER_SPEED = 4, // % increased Cast Speed
    POWER_CRIT = 4, // +% Critical Strike Chance
    CLEAVE_PER_STACK = .03, // Windcleaver: more critical strike damage per Cleaved stack, up to CLEAVE_MAX stacks
    CLEAVE_MAX = 10,
    FORTIFY_LESS = 20, // Fortify (Marauder Melee hits without a shield): % less damage taken from Hits
    FORTIFY_DURATION = 4, // seconds
    FORTIFY_LESS_CAP = 40, // most % less that increased Fortify effect can reach
    STUN_IMMUNITY = 6, // seconds after a Stun wears off before the enemy can be Stunned again
    BOSS_STUN_IMMUNITY = 10; // bosses also shrug off Stuns in half the time
// Each Path: home stats, then avenues in screen order (left to right). Node keys: home brl_<path>, pathing
// brl_<path>_<avenue>1/2, end node its own key (some keep an older Brilliance key the code already reads).
const brilliancePaths = {
    marauder: [
        { key: "slayer", title: "Slayer", text: "Become a bringer of death.", home: { attackSpeed: .03, leech: .002 }, avenues: [
            { key: "crimsonPact", title: "Crimson Pact", path: [{ leech: .002, physical: .02 }, { leech: .002, attackSpeed: .02 }], end: { key: "brl_crimsonPact", text: "Life Leech is instant. Leech {more}% more Life from Hits.", downside: "", values: { more: [100] } } },
            { key: "headlong", title: "Headlong", path: [{ attackSpeed: .02, physical: .02 }, { attackSpeed: .02, dualWieldSpeed: .02 }], end: { key: "brl_headlong", text: "Increases to Attack Speed also apply to Physical Damage at {share}% of their value.", downside: "", values: { share: [50] } } },
            { key: "heaveTheEarth", title: "Heave the Earth", path: [{ twoHandDamage: .02, str: 5 }, { dualWieldSpeed: .02, physical: .02 }], end: { key: "brl_heaveTheEarth", text: "You can dual wield Two-Handed weapons (requires Dual Wield Training).", downside: "", values: { speed: [0] } } },
            { key: "bloodbath", title: "Bloodbath", path: [{ physical: .02, lifeOnKillPct: .005 }, { attackSpeed: .02, executeDamage: .015 }], end: { key: "brl_bloodbath", text: "Overkill damage from your Attacks carries into the next pack.", downside: "", values: {} } },
            { key: "bloodPrice", title: "Blood Price", path: [{ lifePct: .01, physical: .02 }, { lifePct: .01, attackSpeed: .02 }], end: { key: "brl_bloodPrice", stacker: "life", text: "Attacks deal more damage based upon your Maximum Life: {k}% more × √(maximum Life ÷ {unit}).", downside: "", values: { k: [40], unit: [4000] } } }] },
        { key: "titan", title: "Titan", text: "Be the wall.", home: { armourPct: .05, lifePct: .03 }, avenues: [
            { key: "bedrock", title: "Bedrock", path: [{ armourPct: .03, lifePct: .01 }, { armourPct: .03, chaosRes: 2 }], end: { key: "brl_unbreakable", text: "Armour from your equipped Body Armour is doubled. You take {less}% less damage from Hits.", downside: "", values: { less: [28] } } },
            { key: "poisebreaker", title: "Poisebreaker", path: [{ armourPct: .02, lifePct: .02 }, { lifePct: .02, physical: .02 }], end: { key: "brl_poisebreaker", text: `Hits have a {chance}% chance to Stun for {seconds} seconds: the enemy can't attack. Enemies are immune to Stun for ${STUN_IMMUNITY}s after one ends; bosses for ${BOSS_STUN_IMMUNITY}s, and Stuns on them last half as long.`, downside: "", values: { chance: [50], seconds: [2], slow: [0] } } },
            { key: "mountainsWeight", title: "Mountain's Weight", path: [{ str: 5, physical: .02 }, { str: 5, physical: .02 }], end: { key: "brl_mountainsWeight", text: "Attacks deal {per}% more damage for every 10 Strength, up to {max}%.", downside: "", values: { per: [1.5], max: [60] } } },
            { key: "immovable", title: "Immovable", path: [{ armourPct: .02, lifePct: .02 }, { elementalRes: 1, armourPct: .02 }], end: { key: "brl_chargemaster", text: "You always have maximum Endurance Charges. +{max} maximum Endurance Charges.", downside: "", values: { max: [1], less: [0] } } },
            { key: "titansMight", title: "Titan's Might", path: [{ str: 5, lifePct: .01 }, { str: 5, armourPct: .02 }], end: { key: "brl_titansMight", stacker: "str", text: "You take less damage from Hits the more Strength you have: {k}% less × √(Strength ÷ {unit}).", downside: "", values: { k: [18], unit: [100] } } }] },
        { key: "chieftain", title: "Chieftain", text: "The walking avatar of the elements.", home: { fire: .06, cold: .06, physical: .04, elementalRes: 2 }, avenues: [
            { key: "pyreLord", title: "Pyre Lord", path: [{ fire: .02, elementalRes: 1 }, { fire: .02, life: 10 }], end: { key: "brl_pyreLord", text: "Ignites stack (up to {max}) instead of only the strongest applying. Ignites deal {more}% more damage.", downside: "", values: { max: [3], more: [105] } } },
            { key: "warchiefsRage", title: "Warchief's Rage", path: [{ fire: .02, cold: .02 }, { elemental: .02, physical: .02 }], end: { key: "brl_warchiefsRage", melee: true, text: "Melee Hits deal {more}% more Fire and Cold damage.", downside: "", values: { more: [50] } } },
            { key: "bloodletter", title: "Bloodletter", path: [{ physical: .02, armourPct: .02 }, { physical: .02, life: 10 }], end: { key: "brl_bloodletter", text: "All Physical Hits cause Bleeding ({bleed}% of the hit per second for 3 seconds), not only crits. Bleeds stack up to {max} and deal {more}% more damage.", downside: "", values: { bleed: [20], max: [5], more: [60], slow: [0] } } },
            { key: "ancestralRites", title: "Ancestral Rites", path: [{ elemental: .02, elementalRes: 1 }, { physical: .02, armourPct: .02 }], end: { key: "brl_ancestralRites", text: "When a pack dies, your ailments on it (damage over time, Chill, Shock and Freeze) spread to the next pack at full duration. Your damage over time deals its damage {faster}% faster.", downside: "", values: { faster: [35], boss: [0] } } },
            { key: "ancestralWard", title: "Ancestral Ward", path: [{ elementalRes: 2, elemental: .02 }, { elementalRes: 2, life: 10 }], end: { key: "brl_ancestralWard", stacker: "overcap", text: "Your damage over time deals more damage based on the total sum of your full Fire and Cold Resistances: {k}% more × √(overcapped Fire + Cold Resistance ÷ {unit}).", downside: "", values: { k: [40], unit: [40] } } }] }
    ],
    ranger: [
        { key: "marksman", title: "Marksman", text: "You never miss.", home: { bowDamage: .04, attackSpeed: .02 }, avenues: [
            { key: "deliberateDraw", title: "Deliberate Draw", path: [{ bowDamage: .02, crit: 1 }, { bowDamage: .02, critMulti: .02 }], end: { key: "brl_deliberateDraw", text: "Bow Attacks deal {more}% more damage.", downside: "", values: { more: [60], slow: [0] } } },
            { key: "calledShot", title: "Called Shot", path: [{ bowDamage: .02, physical: .02 }, { bowDamage: .02, physical: .02 }], end: { key: "brl_calledShot", text: "Single-target Bow skills deal {more}% more damage.", downside: "", values: { more: [35], less: [0] } } },
            { key: "twinArrows", title: "Twin Arrows", path: [{ attackSpeed: .02, bowDamage: .02 }, { attackSpeed: .02, crit: 1 }], end: { key: "brl_twinArrows", text: "Bow Attacks have a {chance}% chance to fire another arrow instantly at no cost.", downside: "", values: { chance: [40] } } },
            { key: "huntersMark", title: "Hunter's Mark", path: [{ crit: 1, critMulti: .02 }, { crit: 1, critMulti: .02 }], end: { key: "brl_huntersMark", text: "Bow Critical Strike Chance above {cap}% is converted to Critical Damage: +{rate}% Critical Damage for each 1%.", downside: "", values: { cap: [50], rate: [3], less: [0] } } },
            { key: "eaglesPatience", title: "Eagle's Patience", path: [{ dex: 5, bowDamage: .02 }, { dex: 5, crit: 1 }], end: { key: "brl_eaglesPatience", stacker: "dex", text: "Bow Attacks gain bonus damage based on your Dexterity: {k}% more × √(Dexterity ÷ {unit}).", downside: "", values: { k: [25], unit: [100], less: [0] } } }] },
        { key: "viper", title: "Viper", text: "Become one with the fang.", home: { physical: .03, chaos: .03 }, avenues: [
            { key: "serpentsFang", title: "Serpent's Fang", path: [{ physical: .02, chaos: .02 }, { physical: .02, chaos: .02 }], end: { key: "brl_serpentsFang", text: "Hits gain {gain}% of their Physical damage as extra Chaos damage.", downside: "", values: { gain: [30], res: [0] } } },
            { key: "stormFangs", title: "Storm Fangs", path: [{ lightning: .02, oneHandDamage: .02 }, { lightning: .02, attackSpeed: .02 }], end: { key: "brl_stormFangs", melee: true, text: "Dagger and Claw Hits gain {gain}% of their Physical damage as extra Lightning damage (Physical increases still apply to it).", downside: "", values: { gain: [30], less: [0] } } },
            { key: "fistsOfFlurry", title: "Fists of Flurry", path: [{ oneHandDamage: .02, leech: .002 }, { attackSpeed: .02, leech: .002 }], end: { key: "brl_fistsOfFlurry", melee: true, text: "Leech is instant. With a Dagger or Claw, {speed}% more Attack Speed.", downside: "", values: { speed: [25], less: [0] } } },
            { key: "plagueCoil", title: "Plague Coil", path: [{ chaos: .02, chaosRes: 2 }, { chaos: .02, chaosRes: 2 }], end: { key: "brl_plagueCoil", text: "Poisons deal {more}% more damage.", downside: "", values: { more: [60], cut: [0] } } },
            { key: "venomblood", title: "Venomblood", path: [{ physical: .02, chaos: .02 }, { physical: .02, chaos: .02 }], end: { key: "brl_venomblood", stacker: "physInc", text: "Chaos damage deals more damage the more increased Physical Damage you have: {k}% more × √(increased Physical Damage % ÷ {unit}).", downside: "", values: { k: [25], unit: [100] } } }] },
        { key: "stalker", title: "Stalker", text: "No one can spot your shadow.", home: { evasionPct: .05, attackSpeed: .02 }, avenues: [
            { key: "windDancer", title: "Wind Dancer", path: [{ evasionPct: .03, dex: 2 }, { evasionPct: .03, lifePct: .01 }], end: { key: "brl_windDancer", text: "+50 Dexterity. 100% increased Evasion Rating.", downside: "", values: {} } },
            { key: "phantomEdge", title: "Phantom Edge", path: [{ evasionPct: .03, physical: .02 }, { evasionPct: .03, physical: .02 }], end: { key: "brl_phantomEdge", stacker: "evasion", text: "Attacks deal more damage the more Evasion Rating you have: {k}% more × √(Evasion Rating ÷ {unit}).", downside: "", values: { k: [25], unit: [7500] } } },
            { key: "afterimage", title: "Afterimage", path: [{ attackSpeed: .02, evasionPct: .02 }, { attackSpeed: .02, evasionPct: .02 }], end: { key: "brl_afterimage", text: "Increases to Evasion Rating also apply to Attack Speed at {share}% of their value.", downside: "", values: { share: [10], less: [0] } } },
            { key: "frenziedHunt", title: "Frenzied Hunt", path: [{ attackSpeed: .02, evasionPct: .02 }, { evasionPct: .02, crit: 1 }], end: { key: "brl_frenzied", text: "You always have maximum Frenzy Charges. +{max} maximum Frenzy Charges.", downside: "", values: { max: [1], res: [0] } } },
            { key: "shadowstep", title: "Shadowstep", path: [{ evasionPct: .03, lifePct: .01 }, { evasionPct: .03, attackSpeed: .02 }], end: { key: "brl_shadowstep", text: "Your chance to Evade is Lucky: rolled twice, the better result kept (up to your maximum).", downside: "", values: {} } }] }
    ],
    witch: [
        { key: "lich", title: "Lich", text: "Bathe yourself in undeath.", home: { manaPct: .04, energyShieldPct: .03 }, avenues: [
            { key: "eldritchBattery", title: "Eldritch Battery", path: [{ energyShieldPct: .02, manaPct: .02 }, { energyShieldPct: .02, manaRegen: 1 }], end: { key: "brl_eldritchBattery", text: "Skill costs are paid from Energy Shield before Mana, and Mana Reservation is taken from Energy Shield first. 20% faster Energy Shield recharge.", downside: "", values: {} } },
            { key: "ancientLeylines", title: "Ancient Leylines", path: [{ manaPct: .02, spell: .02 }, { manaPct: .02, manaRegen: 1 }], end: { key: "brl_ancientLeylines", stacker: "mana", text: "Spells deal more damage based on your Maximum Unreserved Mana: {k}% more × √(maximum Mana ÷ {unit}), up to {max}%.", downside: "", values: { k: [45], unit: [400], max: [100], cost: [0] } } },
            { key: "boneCommander", title: "Bone Commander", path: [{ spell: .02, manaRegen: 1 }, { spell: .02, manaPct: .02 }], end: { key: "brl_boneCommander", text: "Gain {dr}% Global Damage Reduction for every {per} active minions (Raise Army). Minion kills have a {explode}% chance to Explode, dealing the overkill damage plus 10% of the slain enemy's Life to the next enemy. Your minions have a {chance}% chance to attack twice.", downside: "", values: { dr: [1], per: [5], explode: [5], chance: [5], es: [0] } } },
            { key: "undyingVessel", title: "Undying Vessel", path: [{ energyShieldPct: .02, manaPct: .02 }, { energyShieldPct: .02, lifePct: .01 }], end: { key: "brl_undyingVessel", text: "Gain {share}% of your unreserved maximum Mana as extra maximum Energy Shield.", downside: "", values: { share: [25], less: [0] } } },
            { key: "wellspringWard", title: "Wellspring Ward", path: [{ manaPct: .02, manaRegen: 1 }, { energyShieldPct: .02, manaRegen: 1 }], end: { key: "brl_wellspringWard", text: "Mana Regeneration also regenerates the same amount of Energy Shield.", downside: "", values: {} } }] },
        { key: "netherist", title: "Netherist", text: "Rot the world away.", home: { chaos: .04, energyShieldPct: .03 }, avenues: [
            { key: "witheringPresence", title: "Withering Presence", path: [{ chaos: .02, chaosRes: 2 }, { chaos: .02, energyShieldPct: .02 }], end: { key: "brl_witheringPresence", text: "Your Chaos Hits always Wither (6 seconds). Wither stacks up to {max} (from 6).", downside: "", values: { max: [15], less: [0] } } },
            { key: "corpseDetonation", title: "Corpse Detonation", path: [{ chaos: .02, energyShieldPct: .02 }, { chaos: .02, spell: .02 }], end: { key: "brl_corpseDetonation", text: "Packs you kill while they're Withered explode into the next pack for {share}% of their maximum Life.", downside: "", values: { share: [8], less: [0] } } },
            { key: "voidShell", title: "Void Shell", path: [{ energyShieldPct: .03, esLeech: .002 }, { energyShieldPct: .03, esLeech: .002 }], end: { key: "brl_voidShell", text: "{more}% more maximum Energy Shield. Energy Shield Leech is doubled.", downside: "", values: { more: [50] } } },
            { key: "netherbound", title: "Netherbound", path: [{ chaos: .02, energyShieldPct: .02 }, { chaos: .02, energyShieldPct: .02 }], end: { key: "brl_netherbound", stacker: "es", text: "Chaos damage deals more damage based on your Maximum Energy Shield: {k}% more × √(maximum Energy Shield ÷ {unit}).", downside: "", values: { k: [35], unit: [5000], less: [0] } } },
            { key: "entropicBloom", title: "Entropic Bloom", path: [{ chaos: .02, spell: .02 }, { chaos: .02, manaRegen: 1 }], end: { key: "brl_entropicBloom", text: "Your Drains and Poisons also Wither the enemy.", downside: "", values: { cost: [0] } } }] },
        { key: "invoker", title: "Invoker", text: "Call upon the power of the cosmos.", home: { elemental: .04, energyShieldPct: .03 }, avenues: [
            { key: "elementalSovereignty", title: "Elemental Sovereignty", path: [{ elemental: .02, elementalRes: 1 }, { elemental: .02, elementalRes: 1 }], end: { key: "brl_elementalSovereignty", text: "+{max}% to all maximum Elemental Resistances. Spells deal {per}% more Elemental damage for each 1% your maximum Elemental Resistances are above 75%.", downside: "", values: { max: [3], per: [3], res: [0] } } },
            { key: "ritualFocus", title: "Ritual Focus", path: [{ spell: .02, castSpeed: .02 }, { spell: .02, castSpeed: .02 }], end: { key: "brl_ritualFocus", text: "Spells deal {more}% more damage.", downside: "", values: { more: [48], slow: [0] } } },
            { key: "eternalWard", title: "Eternal Ward", path: [{ energyShieldPct: .02, castSpeed: .02 }, { energyShieldPct: .03, elementalRes: 1 }], end: { key: "brl_eternalWard", text: "{more}% more maximum Energy Shield.", downside: "", values: { more: [50], mana: [0] } } },
            { key: "archmage", title: "Archmage", path: [{ castSpeed: .02, spellCrit: 1 }, { spellCrit: 1, critMulti: .02 }], end: { key: "brl_inklingsOfPower", text: "You always have maximum Power Charges. +{max} maximum Power Charges.", downside: "", values: { max: [1], less: [0] } } },
            { key: "arcaneConduit", title: "Arcane Conduit", path: [{ int: 5, elemental: .02 }, { int: 5, energyShieldPct: .02 }], end: { key: "brl_arcaneConduit", stacker: "int", text: "Elemental damage deals more damage based on your Intelligence: {k}% more × √(Intelligence ÷ {unit}).", downside: "", values: { k: [25], unit: [100], less: [0] } } }] }
    ]
};
// Old constellation saves (version 2 and before) are refunded in full and asked to pick a Path.
const BRILLIANCE_VERSION = 3;
// level: the lowest item level a base can drop at (default 1), so later bases with better stats show up as you progress.
// Base attack speed of each martial weapon type, [one-handed, two-handed] where they differ: a multiplier on the
// Action Points an attack gains each second. Hits scale back by the same share (weaponPaceScale, stats.js), so the
// type sets how damage arrives, not how much: slow weapons hit harder, fast ones land more hits.
const WEAPON_TYPE_SPEED = { Claw: 1.15, Axe: [1.10, 1.04], Dagger: 1.05, Sword: [1, .9], Bow: 1, Mace: .9, Maul: .8 };
const equipmentBases = {
    // Each weapon type has one small implicit: Swords and Daggers Critical Chance, Axes Stagger chance, Maces and
    // Mauls increased Physical Damage, Claws Life on kill, Wands Spell Damage, Staves Cast Speed, Scepters
    // Elemental Damage. Bows have none (their quivers fill that role). Each martial type also swings at its own
    // base speed (WEAPON_TYPE_SPEED).
    weapon: [
        { name: "Iron Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 6.7, crit: 2 }, { name: "Spiked Mace", type: "Mace", classes: ["marauder"], hands: 1, damage: 6.9, physical: .1 }, { name: "War Axe", type: "Axe", classes: ["marauder"], hands: 1, damage: 6.9, stagger: 5 }, { name: "Executioner Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 13.5, stagger: 5 }, { name: "Great Maul", type: "Maul", classes: ["marauder"], hands: 2, damage: 13.6, physical: .15 }, { name: "Claymore", type: "Sword", classes: ["marauder"], hands: 2, damage: 13.5, crit: 2 }
        , { name: "Ashen Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 9.6, spell: .08 }, { name: "Ivory Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 9.8, spell: .08 }, { name: "Ritual Staff", type: "Staff", classes: ["witch"], hands: 2, spellDamage: 19.2, castSpeed: 4 }, { name: "Scepter of Embers", type: "Scepter", classes: ["witch"], hands: 1, spellDamage: 9.9, elemental: .08 }
        , { name: "Skinning Dagger", type: "Dagger", classes: ["ranger"], hands: 1, damage: 6.7, crit: 3, dropWeight: .35 }, { name: "Talon Claw", type: "Claw", classes: ["ranger"], hands: 1, damage: 6.7, lifeOnKill: .01, dropWeight: .35 }, { name: "Hunter Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 13.2 }, { name: "Recurve Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 13.3 }
        , { name: "Broad Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 7.7, crit: 2, level: 8 }, { name: "Knight's Blade", type: "Sword", classes: ["marauder"], hands: 1, damage: 8.6, crit: 2, level: 18 }, { name: "Legion Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 9.4, crit: 2, level: 28 }, { name: "Eternal Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 10.4, crit: 2, level: 40 }
        , { name: "Bastard Sword", type: "Sword", classes: ["marauder"], hands: 2, damage: 15.2, crit: 2, level: 8 }, { name: "Zweihander", type: "Sword", classes: ["marauder"], hands: 2, damage: 16.9, crit: 2, level: 18 }, { name: "Highland Blade", type: "Sword", classes: ["marauder"], hands: 2, damage: 18.4, crit: 2, level: 28 }, { name: "Reaver Greatsword", type: "Sword", classes: ["marauder"], hands: 2, damage: 20.2, crit: 2, level: 40 }
        , { name: "Flanged Mace", type: "Mace", classes: ["marauder"], hands: 1, damage: 7.8, physical: .1, level: 8 }, { name: "Morning Star", type: "Mace", classes: ["marauder"], hands: 1, damage: 8.8, physical: .1, level: 18 }, { name: "Warhammer", type: "Mace", classes: ["marauder"], hands: 1, damage: 9.6, physical: .1, level: 28 }, { name: "Dragon Mace", type: "Mace", classes: ["marauder"], hands: 1, damage: 10.6, physical: .1, level: 40 }
        , { name: "Bearded Axe", type: "Axe", classes: ["marauder"], hands: 1, damage: 7.8, stagger: 5, level: 8 }, { name: "Cleaver", type: "Axe", classes: ["marauder"], hands: 1, damage: 8.8, stagger: 5, level: 18 }, { name: "Siege Axe", type: "Axe", classes: ["marauder"], hands: 1, damage: 9.6, stagger: 5, level: 28 }, { name: "Runic Hatchet", type: "Axe", classes: ["marauder"], hands: 1, damage: 10.6, stagger: 5, level: 40 }
        , { name: "Double Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 15.2, stagger: 5, level: 8 }, { name: "Headsman Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 16.9, stagger: 5, level: 18 }, { name: "Poleaxe", type: "Axe", classes: ["marauder"], hands: 2, damage: 18.4, stagger: 5, level: 28 }, { name: "Despot Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 20.2, stagger: 5, level: 40 }
        , { name: "Sledgehammer", type: "Maul", classes: ["marauder"], hands: 2, damage: 15.4, physical: .15, level: 8 }, { name: "Steelhead Maul", type: "Maul", classes: ["marauder"], hands: 2, damage: 17, physical: .15, level: 18 }, { name: "Colossus Mallet", type: "Maul", classes: ["marauder"], hands: 2, damage: 18.5, physical: .15, level: 28 }, { name: "Coronal Maul", type: "Maul", classes: ["marauder"], hands: 2, damage: 20.4, physical: .15, level: 40 }
        , { name: "Crystal Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 11.1, spell: .08, level: 8 }, { name: "Serpent Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 12.3, spell: .08, level: 18 }, { name: "Opal Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 13.5, spell: .08, level: 28 }, { name: "Prophecy Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 14.7, spell: .08, level: 40 }
        , { name: "Gnarled Staff", type: "Staff", classes: ["witch"], hands: 2, spellDamage: 21.7, castSpeed: 4, level: 8 }, { name: "Serpentine Staff", type: "Staff", classes: ["witch"], hands: 2, spellDamage: 24, castSpeed: 4, level: 18 }, { name: "Highborn Staff", type: "Staff", classes: ["witch"], hands: 2, spellDamage: 26, castSpeed: 4, level: 28 }, { name: "Eclipse Staff", type: "Staff", classes: ["witch"], hands: 2, spellDamage: 28.5, castSpeed: 4, level: 40 }
        , { name: "Gilded Scepter", type: "Scepter", classes: ["witch"], hands: 1, spellDamage: 11.2, elemental: .08, level: 8 }, { name: "Blood Scepter", type: "Scepter", classes: ["witch"], hands: 1, spellDamage: 12.5, elemental: .08, level: 18 }, { name: "Sigil Scepter", type: "Scepter", classes: ["witch"], hands: 1, spellDamage: 13.6, elemental: .08, level: 28 }, { name: "Tyrant's Sekhem", type: "Scepter", classes: ["witch"], hands: 1, spellDamage: 14.9, elemental: .08, level: 40 }
        , { name: "Stiletto", type: "Dagger", classes: ["ranger"], hands: 1, damage: 7.7, crit: 3, dropWeight: .35, level: 8 }, { name: "Kris", type: "Dagger", classes: ["ranger"], hands: 1, damage: 8.6, crit: 3, dropWeight: .35, level: 18 }, { name: "Ambusher", type: "Dagger", classes: ["ranger"], hands: 1, damage: 9.4, crit: 3, dropWeight: .35, level: 28 }, { name: "Demon Dagger", type: "Dagger", classes: ["ranger"], hands: 1, damage: 10.4, crit: 3, dropWeight: .35, level: 40 }
        , { name: "Fright Claw", type: "Claw", classes: ["ranger"], hands: 1, damage: 7.7, lifeOnKill: .01, dropWeight: .35, level: 8 }, { name: "Blinder", type: "Claw", classes: ["ranger"], hands: 1, damage: 8.6, lifeOnKill: .01, dropWeight: .35, level: 18 }, { name: "Gemini Claw", type: "Claw", classes: ["ranger"], hands: 1, damage: 9.4, lifeOnKill: .01, dropWeight: .35, level: 28 }, { name: "Imperial Claw", type: "Claw", classes: ["ranger"], hands: 1, damage: 10.4, lifeOnKill: .01, dropWeight: .35, level: 40 }
        , { name: "Composite Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 15.1, level: 8 }, { name: "Longbow", type: "Bow", classes: ["ranger"], hands: 2, damage: 16.7, level: 18 }, { name: "Thicket Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 18.2, level: 28 }, { name: "Spine Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 20, level: 40 }
    ],
    offhand: [
        { name: "Kite Shield", type: "Shield", classes: ["marauder", "ranger"], hands: 1, block: 8, armour: 12 }, { name: "Tower Shield", type: "Shield", classes: ["marauder"], hands: 1, block: 12, armour: 16 }, { name: "Buckler", type: "Shield", classes: ["ranger"], hands: 1, block: 7, crit: 2, evasion: 9 }, { name: "Feathered Quiver", type: "Quiver", classes: ["ranger"], hands: 1, life: 8, evasion: 6 }, { name: "Serrated Quiver", type: "Quiver", classes: ["ranger"], hands: 1, crit: 2, evasion: 4 }, { name: "Broadhead Quiver", type: "Quiver", classes: ["ranger"], hands: 1, speed: 3 }, { name: "Bone Focus", type: "Focus", classes: ["witch"], hands: 1, mana: 16, manaRegen: .3, energyShield: 5 }, { name: "Void Focus", type: "Focus", classes: ["witch"], hands: 1, mana: 12, chaos: .04, energyShield: 5 }
        , { name: "Bronze Shield", type: "Shield", classes: ["marauder"], hands: 1, block: 12, armour: 19, level: 8 }, { name: "Girded Tower Shield", type: "Shield", classes: ["marauder"], hands: 1, block: 13, armour: 23, level: 18 }, { name: "Ezomyte Tower Shield", type: "Shield", classes: ["marauder"], hands: 1, block: 13, armour: 28, physTaken: -15, level: 28 }, { name: "Colossal Tower Shield", type: "Shield", classes: ["marauder"], hands: 1, block: 14, armour: 34, physTaken: -15, level: 40 }, { name: "Pinnacle Tower Shield", type: "Shield", classes: ["marauder"], hands: 1, block: 15, armour: 50, physTaken: -15, level: 48 }
        , { name: "Hammered Buckler", type: "Shield", classes: ["ranger"], hands: 1, block: 7, crit: 2, evasion: 11, level: 8 }, { name: "Crescent Buckler", type: "Shield", classes: ["ranger"], hands: 1, block: 8, crit: 2, evasion: 14, level: 18 }, { name: "Lacquered Buckler", type: "Shield", classes: ["ranger"], hands: 1, block: 8, crit: 3, evasion: 17, level: 28 }, { name: "Imperial Buckler", type: "Shield", classes: ["ranger"], hands: 1, block: 9, crit: 3, evasion: 21, level: 40 }
        // Witch Energy Shield shields: a little less Block than Armour shields, but lots of Energy Shield and an
        // All Elemental Resistances implicit; they can roll spell mods (casterMods) and favour ES, resistance and caster mods.
        , { name: "Champion Kite Shield", type: "Shield", classes: ["marauder", "witch"], hands: 1, block: 14, armour: 28, energyShield: 14, requires: { str: 23, int: 23 }, level: 48 }
        , { name: "Jiiran Ritual Shield", type: "Shield", classes: ["witch"], hands: 1, block: 11, energyShield: 15, elementalRes: 4, casterMods: true, favours: ["energyShield", "localDefencePct", "fireRes", "coldRes", "lightningRes", "elementalRes", "spellDamage", "spell", "castSpeed"], level: 30 }
        , { name: "Tarnoan Templar Shield", type: "Shield", classes: ["witch"], hands: 1, block: 12, energyShield: 19, elementalRes: 6, casterMods: true, favours: ["energyShield", "localDefencePct", "fireRes", "coldRes", "lightningRes", "elementalRes", "spellDamage", "spell", "castSpeed"], level: 41 }
        , { name: "Grave-Warded Shield", type: "Shield", classes: ["witch"], hands: 1, block: 13, energyShield: 24, elementalRes: 8, casterMods: true, favours: ["energyShield", "localDefencePct", "fireRes", "coldRes", "lightningRes", "elementalRes", "spellDamage", "spell", "castSpeed"], level: 49 }
        , { name: "Two-Point Quiver", type: "Quiver", classes: ["ranger"], hands: 1, life: 10, evasion: 8, level: 8 }, { name: "Sharktooth Quiver", type: "Quiver", classes: ["ranger"], hands: 1, life: 6, crit: 2, evasion: 7, level: 18 }, { name: "Penetrating Quiver", type: "Quiver", classes: ["ranger"], hands: 1, speed: 4, evasion: 6, level: 28 }, { name: "Ornate Quiver", type: "Quiver", classes: ["ranger"], hands: 1, life: 12, crit: 2, speed: 3, evasion: 8, level: 40 }
        , { name: "Runed Focus", type: "Focus", classes: ["witch"], hands: 1, mana: 18, manaRegen: .3, energyShield: 7, level: 8 }, { name: "Spirit Focus", type: "Focus", classes: ["witch"], hands: 1, mana: 16, chaos: .05, energyShield: 8, level: 18 }, { name: "Seer's Focus", type: "Focus", classes: ["witch"], hands: 1, mana: 22, manaRegen: .4, energyShield: 10, level: 28 }, { name: "Abyssal Focus", type: "Focus", classes: ["witch"], hands: 1, mana: 20, manaRegen: .3, chaos: .06, energyShield: 12, level: 40 }
    ],
    // Light Armor is the Marauder/Ranger Armour/Evasion hybrid: less of each than a pure Heavy Armor or Leather Armor of its level, and it needs both Str and Dex
    // (about 60%), in exchange for having both.
    armor: [{ name: "Hide Vest", type: "Light Armor", classes: ["marauder", "ranger"], requires: { str: 10, dex: 10 }, armour: 17, evasion: 12 }, { name: "Chain Vest", type: "Heavy Armor", classes: ["marauder"], armour: 24 }, { name: "Scholar Robe", type: "Robe", classes: ["witch"], mana: 8, energyShield: 8 }, { name: "Silk Mantle", type: "Robe", classes: ["witch"], mana: 12, energyShield: 11 }, { name: "Leather Jerkin", type: "Leather Armor", classes: ["ranger"], evasion: 16 }, { name: "Brigandine", type: "Leather Armor", classes: ["ranger"], evasion: 20 }
        , { name: "Studded Vest", type: "Light Armor", classes: ["marauder", "ranger"], requires: { str: 12, dex: 12 }, armour: 22, evasion: 17, level: 8 }, { name: "Scale Vest", type: "Light Armor", classes: ["marauder", "ranger"], requires: { str: 15, dex: 15 }, armour: 28, evasion: 22, level: 18 }, { name: "Battle Lamellar", type: "Light Armor", classes: ["marauder", "ranger"], requires: { str: 18, dex: 18 }, armour: 34, evasion: 26, physTaken: -15, level: 28 }, { name: "Wyrmscale Vest", type: "Light Armor", classes: ["marauder", "ranger"], requires: { str: 21, dex: 21 }, armour: 41, evasion: 31, physTaken: -15, level: 40 }
        , { name: "Plate Vest", type: "Heavy Armor", classes: ["marauder"], armour: 30, level: 8 }, { name: "Bronze Plate", type: "Heavy Armor", classes: ["marauder"], armour: 37, level: 18 }, { name: "Full Plate", type: "Heavy Armor", classes: ["marauder"], armour: 44, physTaken: -15, level: 28 }, { name: "Glorious Plate", type: "Heavy Armor", classes: ["marauder"], armour: 52, physTaken: -15, level: 40 }, { name: "Astral Plate", type: "Heavy Armor", classes: ["marauder"], armour: 75, physTaken: -15, level: 48 }
        , { name: "Sage's Robe", type: "Robe", classes: ["witch"], mana: 12, energyShield: 13, level: 8 }, { name: "Necromancer Silks", type: "Robe", classes: ["witch"], mana: 14, energyShield: 15, level: 18 }, { name: "Destiny Robe", type: "Robe", classes: ["witch"], mana: 16, energyShield: 18, level: 28 }, { name: "Atanhoa Regalia", type: "Robe", classes: ["witch"], mana: 18, energyShield: 23, level: 40 }, { name: "Arcane Vestment", type: "Robe", classes: ["witch"], energyShield: 33, level: 48 }
        , { name: "Buckskin Tunic", type: "Leather Armor", classes: ["ranger"], evasion: 24, level: 8 }, { name: "Sun Leather", type: "Leather Armor", classes: ["ranger"], evasion: 30, level: 18 }, { name: "Thief's Garb", type: "Leather Armor", classes: ["ranger"], evasion: 36, level: 28 }, { name: "Assassin's Garb", type: "Leather Armor", classes: ["ranger"], evasion: 44, level: 40 }, { name: "Zodiac Leather", type: "Leather Armor", classes: ["ranger"], evasion: 64, level: 48 }
    ],
    ring: [{ name: "Copper Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], crit: 1 }, { name: "Onyx Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 7 }, { name: "Moonstone Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], mana: 7 }, { name: "Coral Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], regen: 1 }
        , { name: "Iron Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 6, crit: 1, level: 8 }, { name: "Lapis Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], mana: 8, manaRegen: .2, level: 18 }, { name: "Garnet Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 9, regen: 1, level: 28 }, { name: "Opal Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 8, crit: 2, level: 40 }, { name: "Gold Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], itemRarity: [.15, .2], level: 16 }
        , { name: "Sapphire Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], coldRes: [20, 30], level: 12 }, { name: "Topaz Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], lightningRes: [20, 30], level: 14 }, { name: "Ruby Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], fireRes: [20, 30], level: 16 }, { name: "Amethyst Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], chaosRes: [13, 19], level: 30 }, { name: "Prismatic Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], elementalRes: [8, 10], level: 34 }
        , { name: "Ruby-Sapphire Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], fireRes: [12, 16], coldRes: [12, 16], level: 24 }, { name: "Ruby-Topaz Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], fireRes: [12, 16], lightningRes: [12, 16], level: 24 }, { name: "Sapphire-Topaz Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], coldRes: [12, 16], lightningRes: [12, 16], level: 24 }
    ],
    helmet: [{ name: "Iron Hat", type: "Helmet", classes: ["marauder"], armour: 10 }, { name: "Visored Helm", type: "Helmet", classes: ["marauder"], armour: 14 }, { name: "Leather Cap", type: "Helmet", classes: ["ranger"], evasion: 9 }, { name: "Hunter's Hood", type: "Helmet", classes: ["ranger"], evasion: 8, crit: 1 }, { name: "Silk Hood", type: "Circlet", classes: ["witch"], energyShield: 8 }, { name: "Occultist Circlet", type: "Circlet", classes: ["witch"], mana: 6, energyShield: 10 }
        , { name: "Cone Helmet", type: "Helmet", classes: ["marauder"], armour: 17, level: 8 }, { name: "Barbute Helmet", type: "Helmet", classes: ["marauder"], armour: 21, level: 18 }, { name: "Close Helmet", type: "Helmet", classes: ["marauder"], armour: 25, physTaken: -15, level: 28 }, { name: "Royal Burgonet", type: "Helmet", classes: ["marauder"], armour: 30, physTaken: -15, level: 40 }, { name: "Eternal Burgonet", type: "Helmet", classes: ["marauder"], armour: 44, physTaken: -15, level: 48 }
        , { name: "Tricorne", type: "Helmet", classes: ["ranger"], evasion: 12, level: 8 }, { name: "Wolf Pelt", type: "Helmet", classes: ["ranger"], evasion: 15, crit: 1, level: 18 }, { name: "Noble Tricorne", type: "Helmet", classes: ["ranger"], evasion: 19, crit: 1, level: 28 }, { name: "Lion Pelt", type: "Helmet", classes: ["ranger"], evasion: 23, crit: 1, level: 40 }, { name: "Sinner Tricorne", type: "Helmet", classes: ["ranger"], evasion: 33, level: 48 }
        , { name: "Iron Circlet", type: "Circlet", classes: ["witch"], mana: 4, energyShield: 11, level: 8 }, { name: "Lunaris Circlet", type: "Circlet", classes: ["witch"], mana: 6, energyShield: 13, level: 18 }, { name: "Steel Circlet", type: "Circlet", classes: ["witch"], mana: 7, energyShield: 15, level: 28 }, { name: "Hubris Circlet", type: "Circlet", classes: ["witch"], mana: 8, energyShield: 19, level: 40 }, { name: "Mind Cage", type: "Circlet", classes: ["witch"], energyShield: 27, level: 48 }
    ],
    gloves: [{ name: "Iron Gauntlets", type: "Gloves", classes: ["marauder"], armour: 8 }, { name: "Plated Gauntlets", type: "Gloves", classes: ["marauder"], armour: 10 }, { name: "Leather Gloves", type: "Gloves", classes: ["ranger"], evasion: 8 }, { name: "Archer's Gloves", type: "Gloves", classes: ["ranger"], evasion: 7, crit: 1 }, { name: "Silk Gloves", type: "Wraps", classes: ["witch"], energyShield: 6 }, { name: "Conjurer Wraps", type: "Wraps", classes: ["witch"], mana: 5, energyShield: 7 }
        , { name: "Bronze Gauntlets", type: "Gloves", classes: ["marauder"], armour: 12, level: 8 }, { name: "Steel Gauntlets", type: "Gloves", classes: ["marauder"], armour: 15, level: 18 }, { name: "Ancient Gauntlets", type: "Gloves", classes: ["marauder"], armour: 18, physTaken: -15, level: 28 }, { name: "Titan Gauntlets", type: "Gloves", classes: ["marauder"], armour: 22, physTaken: -15, level: 40 }, { name: "Atanhoa Gauntlets", type: "Gloves", classes: ["marauder"], armour: 32, physTaken: -15, level: 48 }
        , { name: "Goathide Gloves", type: "Gloves", classes: ["ranger"], evasion: 10, level: 8 }, { name: "Deerskin Gloves", type: "Gloves", classes: ["ranger"], evasion: 12, crit: 1, level: 18 }, { name: "Eelskin Gloves", type: "Gloves", classes: ["ranger"], evasion: 15, crit: 1, level: 28 }, { name: "Slink Gloves", type: "Gloves", classes: ["ranger"], evasion: 19, crit: 1, level: 40 }, { name: "Sinistral Gloves", type: "Gloves", classes: ["ranger"], evasion: 28, level: 48 }
        , { name: "Wool Wraps", type: "Wraps", classes: ["witch"], mana: 5, energyShield: 9, level: 8 }, { name: "Velvet Wraps", type: "Wraps", classes: ["witch"], mana: 6, energyShield: 10, level: 18 }, { name: "Sorcerer Wraps", type: "Wraps", classes: ["witch"], mana: 7, energyShield: 12, level: 28 }, { name: "Spellweaver Wraps", type: "Wraps", classes: ["witch"], mana: 8, energyShield: 15, level: 40 }, { name: "Archon Wraps", type: "Wraps", classes: ["witch"], energyShield: 22, level: 48 }
    ],
    boots: [{ name: "Iron Greaves", type: "Boots", classes: ["marauder"], armour: 8 }, { name: "Plated Greaves", type: "Boots", classes: ["marauder"], armour: 10 }, { name: "Leather Boots", type: "Boots", classes: ["ranger"], evasion: 8 }, { name: "Strider Boots", type: "Boots", classes: ["ranger"], evasion: 8, regen: 1 }, { name: "Silk Slippers", type: "Slippers", classes: ["witch"], energyShield: 6 }, { name: "Arcanist Slippers", type: "Slippers", classes: ["witch"], energyShield: 8 }
        , { name: "Bronzeplate Greaves", type: "Boots", classes: ["marauder"], armour: 12, level: 8 }, { name: "Steel Greaves", type: "Boots", classes: ["marauder"], armour: 15, level: 18 }, { name: "Antique Greaves", type: "Boots", classes: ["marauder"], armour: 18, physTaken: -15, level: 28 }, { name: "Titan Greaves", type: "Boots", classes: ["marauder"], armour: 22, physTaken: -15, level: 40 }, { name: "Atanhoa Greaves", type: "Boots", classes: ["marauder"], armour: 32, physTaken: -15, level: 48 }
        , { name: "Deerskin Boots", type: "Boots", classes: ["ranger"], evasion: 10, level: 8 }, { name: "Nubuck Boots", type: "Boots", classes: ["ranger"], evasion: 12, regen: 1, level: 18 }, { name: "Sharkskin Boots", type: "Boots", classes: ["ranger"], evasion: 15, regen: 1, level: 28 }, { name: "Slink Boots", type: "Boots", classes: ["ranger"], evasion: 19, regen: 1, level: 40 }, { name: "Stealth Boots", type: "Boots", classes: ["ranger"], evasion: 28, level: 48 }
        , { name: "Wool Slippers", type: "Slippers", classes: ["witch"], energyShield: 9, level: 8 }, { name: "Velvet Slippers", type: "Slippers", classes: ["witch"], energyShield: 10, level: 18 }, { name: "Satin Slippers", type: "Slippers", classes: ["witch"], energyShield: 12, level: 28 }, { name: "Sorcerer Slippers", type: "Slippers", classes: ["witch"], energyShield: 15, level: 40 }, { name: "Mystic Slippers", type: "Slippers", classes: ["witch"], energyShield: 22, level: 48 }
    ],
    belt: [{ name: "Leather Belt", type: "Belt", classes: ["marauder", "witch", "ranger"], life: 10 }, { name: "Heavy Belt", type: "Belt", classes: ["marauder", "witch", "ranger"], str: [10, 15] }, { name: "Cloth Sash", type: "Belt", classes: ["marauder", "witch", "ranger"], mana: 8 }
        , { name: "Studded Belt", type: "Belt", classes: ["marauder", "witch", "ranger"], life: 12, str: [10, 15], level: 8 }, { name: "Silk Sash", type: "Belt", classes: ["marauder", "witch", "ranger"], life: 6, mana: 10, level: 18 }, { name: "Plated Belt", type: "Belt", classes: ["marauder", "witch", "ranger"], life: 15, str: [10, 15], level: 28 }, { name: "Stygian Belt", type: "Belt", classes: ["marauder", "witch", "ranger"], life: 18, mana: 6, regen: 1, level: 40 }
        // Energy Shield belts (Witch bases): their ES grows with item level like other ES bases.
        , { name: "Chain Belt", type: "Belt", classes: ["witch"], energyShield: 6 }, { name: "Wisp Sash", type: "Belt", classes: ["witch"], energyShield: 10, level: 18 }, { name: "Crystal Belt", type: "Belt", classes: ["witch"], energyShield: 16, level: 48 }
    ],
    amulet: [{ name: "Amber Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], str: [10, 15] }, { name: "Jade Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], dex: [10, 15] }, { name: "Lapis Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], int: [10, 15] }, { name: "Coral Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], life: 8 }
        , { name: "Agate Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], str: [10, 15], int: [10, 15], level: 8 }, { name: "Turquoise Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], dex: [10, 15], int: [10, 15], level: 18 }, { name: "Citrine Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], str: [10, 15], dex: [10, 15], level: 28 }, { name: "Prismatic Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], allAttributes: [5, 10], level: 25 }, { name: "Gold Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], itemRarity: [.15, .2], level: 16 }, { name: "Onyx Amulet", type: "Amulet", classes: ["marauder", "witch", "ranger"], allAttributes: [10, 15], level: 40 }
    ],
    // Heirloom slot: jewels have no base stats and roll only jewel mods; `favours` lists the mods their base rolls more often.
    heirloom: [
        { name: "Crimson Jewel", type: "Jewel", classes: ["marauder", "witch", "ranger"], favours: ["jStr", "jStrPct", "jLifePct", "jArmourPct", "jPhysTaken", "jAttackDamage", "jPhysical", "jSpeed", "jLifeOnKill"] },
        { name: "Cobalt Jewel", type: "Jewel", classes: ["marauder", "witch", "ranger"], favours: ["jInt", "jIntPct", "jEsPct", "jCrit", "jCritMulti", "jResAll", "jSpell", "jCastSpeed", "jElemental", "jEsRecharge", "jManaCost"] },
        { name: "Viridian Jewel", type: "Jewel", classes: ["marauder", "witch", "ranger"], favours: ["jDex", "jDexPct", "jEvasionPct", "jCrit", "jCritMulti", "jAttackDamage", "jPhysical", "jSpeed", "jChargeDuration"] }
    ]
};
const prefixes = ["Gleaming", "Ember", "Storm", "Grim", "Vicious", "Sable"],
    rarePrefixes = ["Doom", "Soul", "Raven", "Wraith", "Blood", "Night"],
    rareSuffixes = ["the Fallen", "Ash", "the Deep", "Malice", "the Hunt", "Dusk"];
// Item names from mods, PoE style (see buildItemName). A prefix mod names the front of an item ("Tyrannical Axe"),
// a suffix mod the back ("Axe of the Titan"). Each entry is the mod's name at each tier, in tierOrder (Lesser, Greater,
// Augmented, Holy; map mods stop at Augmented), and each name belongs to one mod only. A string borrows another
// mod's names (the same stat on a jewel). Chase mods have one name for every tier. A mod missing here falls back
// to the generic pools above, so give every new mod a line.
const affixNames = {
    // --- Gear prefixes ---
    damage: ["Serrated", "Rending", "Crushing", "Brutal"],
    localPhys: ["Jagged", "Honed", "Razor", "Tyrannical"],
    localPhysPct: ["Heavy", "Wicked", "Cruel", "Merciless"],
    spellDamage: ["Channeled", "Enchanter's", "Magister's", "Esoteric"],
    spell: ["Mystic", "Occult", "Glyphic", "Runic"],
    localSpellPct: ["Spellbound", "Arcane", "Archmage's", "Highborn"],
    mana: ["Mindful", "Astral", "Aether", "Fathomless"],
    armour: ["Ironclad", "Fortified", "Bulwark", "Bastion"],
    evasion: ["Agile", "Fleet", "Elusive", "Ghostly"],
    energyShield: ["Lucent", "Shrouded", "Crystalline", "Ethereal"],
    localDefencePct: ["Reinforced", "Resolute", "Stalwart", "Impenetrable"],
    life: ["Hale", "Sanguine", "Robust", "Vigorous"],
    block: ["Parrying", "Deflecting", "Guardian's", "Aegis"],
    fire: ["Smoldering", "Searing", "Blazing", "Volcanic"],
    cold: ["Biting", "Frigid", "Hoarfrost", "Permafrost"],
    lightning: ["Crackling", "Arcing", "Shocking", "Voltaic"],
    chaos: ["Vile", "Noxious", "Malignant", "Abyssal"],
    attackElemental: ["Catalysing", "Empowering", "Unleashed", "Overpowering"],
    physToChaos: ["Withering", "Corrupted", "Eldritch", "Profane"],
    physToFire: ["Kindled", "Ashen", "Scorched", "Pyreborn"],
    physToCold: ["Frost", "Rime", "Shivering", "Boreal"],
    physToLightning: ["Static", "Charged", "Galvanic", "Electrocuting"],
    reservationEff: ["Commanding", "Dominion", "Regal", "Sovereign"],

    // --- Gear suffixes ---
    physical: ["Steel", "Force", "Might", "Ruin"],
    castSpeed: ["Tempo", "Momentum", "Incantations", "Quickening"],
    speed: ["Haste", "Swiftness", "Alacrity", "Velocity"],
    localSpeed: ["Haste", "Swiftness", "Alacrity", "Velocity"],
    crit: ["the Viper", "the Eagle", "the Assassin", "the Deadeye"],
    critMulti: ["Ire", "Precision", "Doom", "Devastation"],
    fireRes: ["Cinders", "the Hearth", "the Furnace", "the Sun"],
    coldRes: ["Chill", "Winter", "the North", "the Glacier"],
    lightningRes: ["Sparks", "Insulation", "the Storm", "the Tempest"],
    chaosRes: ["Refuge", "Purity", "Hallowing", "the Beacon"],
    elementalRes: ["Shelter", "Harmony", "the Ward", "the Prism"],
    regen: ["Mending", "Renewal", "Recovery", "Longevity"],
    manaRegen: ["the Brook", "the Spring", "the Tide", "Solace"],
    physReduction: ["the Stone", "the Anvil", "Defiance", "the Mountain"],
    physAsChaos: ["the Shadow", "Twilight", "the Veil", "the Void"],
    physAsFire: ["Embers", "the Forge", "Wildfire", "the Inferno"],
    physAsCold: ["Hail", "Ice", "the Tundra", "the Polar Night"],
    physAsLightning: ["Thunder", "the Squall", "the Sky", "the Heavens"],
    chaosAsFire: ["Brimstone", "Incineration", "the Kiln", "the Phoenix"],
    chaosAsCold: ["the Thaw", "Snowfall", "Sleet", "Blizzards"],
    chaosAsLightning: ["the Ground", "the Gale", "the Cloud", "the Lodestone"],
    chaosAsPhysical: ["Sanctuary", "Absolution", "the Sentinel", "the Rampart"],
    str: ["the Wrestler", "the Bear", "the Colossus", "the Titan"],
    dex: ["the Lynx", "the Fox", "the Phantom", "the Wind"],
    int: ["Insight", "the Seer", "the Sage", "the Oracle"],

    // --- Jewel prefixes ---
    jPhysical: ["Barbed", "Tempered", "Flayed", "Relentless"],
    jAttackDamage: ["Striker's", "Savage", "Vicious", "Bloodthirsty"],
    jSpell: "spell",
    jElemental: ["Elemental", "Primal", "Radiant", "Iridescent"],
    jLifePct: ["Stout", "Hearty", "Vital", "Thriving"],
    jEsPct: ["Protective", "Strong-Willed", "Dauntless", "Indomitable"],
    jArmourPct: ["Layered", "Buttressed", "Thickened", "Girded"],
    jEvasionPct: ["Surefooted", "Nimble", "Slippery", "Evasive"],
    jPhysTaken: ["Steadfast", "Unyielding", "Adamant", "Unbreakable"],
    jEsRecharge: ["Flowing", "Pulsing", "Restorative", "Serene"],
    jItemRarity: ["Treasure-Seeker's", "Lustrous", "Opulent", "Crowned"],
    jLifeOnKill: ["Thirsting", "Ravenous", "Reaping", "Harvesting"],
    jPhysToChaos: "physToChaos",
    jPhysToFire: "physToFire",
    jPhysToCold: "physToCold",
    jPhysToLightning: "physToLightning",

    // --- Jewel suffixes ---
    jSpeed: "speed",
    jAttackElemental: "attackElemental",
    jCastSpeed: "castSpeed",
    jCrit: "crit",
    jCritMulti: "critMulti",
    jStr: "str",
    jDex: "dex",
    jInt: "int",
    jStrPct: ["Strength", "Power", "the Giant", "the Gods"],
    jDexPct: ["Dexterity", "Grace", "Finesse", "the Acrobat"],
    jIntPct: ["Intelligence", "Wisdom", "Brilliance", "Genius"],
    jResAll: "elementalRes",
    jChaosRes: "chaosRes",
    jManaCost: ["Conjuring", "Economy", "Sorcery", "the Magus"],
    jChargeDuration: ["the Anchor", "Continuity", "Destiny", "Permanence"],

    // --- Map prefixes, then suffixes ---
    monsterLife: ["Hulking", "Towering", "Gargantuan"],
    playerRes: ["Vulnerable", "Exposed", "Sundered"],
    playerDamage: ["Dulled", "Weakened", "Feeble"],
    playerArmour: ["Worn", "Corroded", "Crumbling"],
    playerDodge: ["Clumsy", "Hobbled", "Crippled"],
    playerEs: ["Frayed", "Torn", "Unwoven"],
    playerLife: ["Frail", "Marked", "Mortal"],
    playerMana: ["Pinched", "Choked", "Suffocating"],
    monsterDamage: ["Ferocity", "Violence", "Carnage"],
    monsterCrit: ["the Stalker", "the Ambush", "Annihilation"],
    monsterElemental: ["Overcharge", "the Maelstrom", "the Cataclysm"],
    monsterRegen: ["Resurgence", "the Hydra", "Immortality"],
    playerBlock: ["the Gap", "the Breach", "the Opening"],
    playerRegen: ["Sapping", "Atrophy", "Famine"],
    playerManaRegen: ["the Drain", "Depletion", "the Dry Well"],
    playerEsRecharge: ["Delay", "Interruption", "Severance"],
    playerSpeed: ["Drag", "Lethargy", "Torpor"],

    // --- Chase mods ---
    playerLevel: ["The Atanhoa's"],
    globalDefences: ["The Wall's"],
    globalDamage: ["The Warbringer's"],
    globalAttributes: ["the Polymath"],
    surgeon: ["the Surgeon"],
    runner: ["the Runner"],
    thaumaturge: ["the Thaumaturge"],
    explode: ["the Executioner"]
};
// Every gear slot, in display order.
const GEAR_SLOTS = ["weapon", "offhand", "armor", "helmet", "gloves", "boots", "belt", "ring", "ring2", "amulet", "heirloom", "heirloom2"],
    slotLabels = { weapon: "Weapon", offhand: "Off Hand", armor: "Body Armour", helmet: "Helmet", gloves: "Gloves", boots: "Boots", belt: "Belt", ring: "Ring", ring2: "Ring", amulet: "Amulet", heirloom: "Heirloom", heirloom2: "Heirloom" },
    // How often each item slot is picked for a random drop (rings fill both ring slots). Jewels (Heirloom) are
    // about 1 gear drop in 80.
    gearSlotWeights = { weapon: 2, offhand: 1, armor: 1.5, helmet: 1, gloves: 1, boots: 1, belt: 1, ring: 1.5, ring2: 0, amulet: 1, heirloom: .135, heirloom2: 0 };

// ----- Uniques -----
// tier: hidden rarity, 0 (rarest; very rare outside maps) to 9 (most common); UNIQUE_TIER_WEIGHTS sets the odds
// once a unique drops. base: base stats, scaled to the drop's item level like normal bases.
// pool / mods: the unique also rolls `mods` affixes from that pool. effect: unique stats read
// by the game code (see uniqueStat); a [min, max] effect is rolled per item (see rollUniqueEffects).
// text: how its card describes them; {key} shows an effect's value ({key%} as a percentage,
// {key%more} / {key%less} for a "more" / "less" multiplier). level: the lowest item level it can drop at (default 1).
// Odds of each tier once a unique drops, by where it drops. Early zones favour low tiers; tier 0 is very
// rare outside maps, and maps' higher tiers grow with map tier (see uniqueTierWeight).
const UNIQUE_TIER_WEIGHTS = {
    early: { 9: 30, 8: 26, 7: 22, 6: 8, 5: 7, 4: 6, 3: 5, 2: .6, 1: .4, 0: .033 }, // Zones 1–2
    mid: { 9: 26, 8: 22, 7: 20, 6: 10, 5: 9, 4: 8, 3: 6, 2: 1.2, 1: .9, 0: .066 }, // Zones 3–4
    late: { 9: 22, 8: 20, 7: 18, 6: 11, 5: 10, 4: 9, 3: 7, 2: 2, 1: 1.6, 0: .11 }, // Zone 5
    maps: { 9: 18, 8: 16, 7: 16, 6: 12, 5: 11, 4: 10, 3: 8, 2: 3, 1: 2.5, 0: .66 } // Endless Labyrinth
};

function uniqueTierWeight(tier, inMap) {
    if (inMap) return (UNIQUE_TIER_WEIGHTS.maps[tier] || 0) * (tier <= 2 ? 1 + .08 * (player.mapRun?.tier || 1) : 1) * (tier === 0 ? uniqueMapEffect("tier0Weight") || 1 : 1);
    const band = ["beach", "caves"].includes(player.zone) ? "early" : ["marsh", "keep"].includes(player.zone) ? "mid" : "late";
    return UNIQUE_TIER_WEIGHTS[band][tier] || 0
}
const uniquePools = {
    attack: ["localPhys", "localPhysPct", "crit", "speed", "str", "dex", "life"], // weapons roll localSpeed instead of speed
    caster: ["spellDamage", "spell", "castSpeed", "int", "mana", "manaRegen"],
    armour: ["life", "armour", "fireRes", "coldRes", "lightningRes", "regen"],
    shield: ["life", "armour", "block", "fireRes", "coldRes", "lightningRes"],
    es: ["life", "energyShield", "fireRes", "coldRes", "lightningRes", "mana"],
    evasion: ["life", "evasion", "dex", "fireRes", "coldRes", "lightningRes"],
    accessory: ["life", "str", "dex", "int", "fireRes", "coldRes", "lightningRes", "chaosRes", "elementalRes"],
    jewel: ["jPhysical", "jAttackDamage", "jSpell", "jElemental", "jLifePct", "jEsPct", "jArmourPct", "jEvasionPct", "jPhysTaken", "jSpeed", "jCastSpeed", "jCrit", "jCritMulti", "jStr", "jDex", "jInt", "jStrPct", "jDexPct", "jIntPct", "jResAll", "jEsRecharge", "jItemRarity", "jLifeOnKill", "jChaosRes", "jManaCost", "jChargeDuration"]
};
// Unique jewels drop this much as often as other uniques of their tier.
const HEIRLOOM_UNIQUE_WEIGHT = .25;
// Chase Heirlooms (`chase: true`) drop this much as often as other uniques of their tier: a Tier 1 chase
// Heirloom is rarer than a normal Tier 1 unique, a Tier 2 one rarer than a normal Tier 1, and both are
// commoner than a Tier 0. Only one of each can be worn (see equipItem).
const CHASE_HEIRLOOM_WEIGHT = .5;
// Legendary Uniques: each is this share of the uniques that drop in maps (about 1 in 3,636), never anywhere else.
const LEGENDARY_UNIQUE_CHANCE = 1 / 3636;
// Dran's Heartstone: the Life part of a hit is lost evenly over this many seconds.
const HEARTSTONE_SECONDS = 4;
// Effects that multiply together when several uniques have them (the rest add up).
const MULTIPLIER_EFFECTS = ["damageMore", "lifeMore", "manaMore", "esMore", "esRechargeLess", "esRechargeHitLess", "fortifyEffectMore"];
// Engine caps (New Uniques brief, 25 November 2026): Physical Damage taken as other types (all sources together),
// Physical Damage Reduction from Endurance Charges, and flat Physical Damage Reduction from items (physDrFlat).
const PHYS_TAKEN_AS_CAP = .5,
    ENDURANCE_PHYS_REDUCTION_CAP = 20,
    ITEM_PHYS_DR_CAP = .2,
    // A Staggered monster can't be Staggered again for this long after the Stagger ends (bosses longer).
    STAGGER_IMMUNITY = 2,
    BOSS_STAGGER_IMMUNITY = 4,
    // Choir-Bound Pendant: both Auras have this much less effect.
    CHOIR_AURA_LESS = .2;
// Abyssal Eye: two of these lines roll on each Eye; a line works only while its Aura is held.
const ABYSSAL_EYE_LINES = [
    { aura: "determination", key: "physDrFlat", range: [.04, .06], text: "{v%}% additional Physical Damage Reduction" },
    { aura: "determination", key: "maxEndurance", range: [1, 1], text: "+1 to Maximum Endurance Charges" },
    { aura: "grace", key: "evasionIncreased", range: [.4, .5], text: "+{v%}% increased Evasion Rating" },
    { aura: "grace", key: "maxFrenzy", range: [1, 1], text: "+1 to Maximum Frenzy Charges" },
    { aura: "discipline", key: "esIncreased", range: [.25, .3], text: "+{v%}% increased Maximum Energy Shield" },
    { aura: "discipline", key: "esRechargeSlow", range: [-.4, -.3], text: "Energy Shield recharges {v%}% faster" },
    { aura: "purityOfElements", key: "elementalResFlat", range: [25, 30], text: "+{v}% to All Elemental Resistances" },
    { aura: "purityOfElements", key: "maxResAll", range: [1, 1], text: "+1% to all maximum Elemental Resistances" },
    { aura: "temperance", key: "chaosResFlat", range: [25, 30], text: "+{v}% to Chaos Resistance" },
    { aura: "temperance", key: "chaosTaken", range: [-.1, -.1], text: "10% less Chaos Damage taken" },
    { aura: "stoneward", key: "physDrFlat", range: [.02, .04], text: "{v%}% additional Physical Damage Reduction" },
    { aura: "stoneward", key: "elementalResFlat", range: [15, 20], text: "+{v}% to All Elemental Resistances" },
    { aura: "vitality", key: "regenPct", range: [.005, .005], text: "Regenerate 0.5% of Maximum Life per second" },
    { aura: "vitality", key: "lifeIncreased", range: [.15, .2], text: "+{v%}% increased Maximum Life" },
    { aura: "blooddrinker", key: "lifeLeech", range: [.008, .01], text: "{v%}% of Damage Leeched as Life" },
    { aura: "blooddrinker", key: "leechIncreased", range: [.25, .3], text: "+{v%}% increased Leech" }
];
const uniqueDefs = {
    // Twink items: leveling and speedrun powerhouses (T3–T5)
    goldrimsEdge: { name: "Tare's Cavalry Bow", tier: 4, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Composite Bow", hands: 2, base: { damage: 6 }, pool: "attack",
        effect: { attackSpeedMore: 2, damageMore: .5 }, text: ["+200% Attack Speed", "Deals 50% less Damage"], flavor: "Bows issued to every man in Tare's cavalry. They laid them down when the walls went up." },
    quillAndScroll: { name: "The Quill & Scroll", tier: 4, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Gnarled Staff", hands: 2, base: { spellDamage: 7 }, pool: "caster",
        effect: { spellCostLess: .5, spellIncreased: [.15, .2], castSpeedIncreased: [.15, .2] }, text: ["50% reduced Mana Cost of Spells", "+{spellIncreased%}% increased Spell Damage", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "Knowledge costs nothing when the ink is freshly drawn from your enemies." },
    brawnhideMaul: { name: "Brawnhide Maul", tier: 4, classes: ["marauder"], slot: "weapon", type: "Maul", baseName: "Sledgehammer", hands: 2, base: { damage: 9 }, pool: "attack",
        effect: { physPerArmour: [.03, .04] }, text: ["Attacks gain Physical Damage equal to {physPerArmour%}% of your Armour"], flavor: "Heavy enough to crack paving stones; light enough for a child with terrible intent." },
    tabulaRasa: { name: "Who Has Nothing", tier: 5, classes: ["marauder", "witch", "ranger"], slot: "armor", type: "Body Armour", baseName: "Simple Robe", base: {}, pool: null, mods: 0,
        effect: { damageIncreased: .4 }, text: ["Has no defences or attributes", "+40% increased Damage"], flavor: "Start with nothing. Finish with everything." },
    screamingEagle: { name: "Ravenous Hawk Buckler", tier: 5, classes: ["ranger"], slot: "offhand", type: "Shield", baseName: "Crescent Buckler", base: { block: 8, armour: 4, evasion: 6 }, pool: "shield",
        effect: { adrenaline: 1 }, text: ["Killing an enemy grants Adrenaline for 5 seconds", "Adrenaline: +20% increased Attack Speed and +5% increased Life Regeneration"], flavor: "It screech-sings in the wind as you rush from corpse to corpse." },
    briskwrap: { name: "Swiftskin", tier: 5, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Sun Leather", base: { evasion: 14 }, pool: "evasion",
        effect: { attackSpeedIncreased: [.2, .3], critFlat: [20, 25], lifeMore: .75 }, text: ["+{attackSpeedIncreased%}% increased Attack Speed", "+{critFlat}% Critical Strike Chance", "25% less Maximum Life"], flavor: "Protection is a crutch for those who fail to hit first." },
    karuiWard: { name: "Makoan Ward", tier: 4, classes: ["marauder", "ranger"], slot: "amulet", type: "Amulet", baseName: "Coral Amulet", base: { life: 8 }, pool: "accessory",
        effect: { flatPhysAttack: [20, 30], intToStr: 1 }, text: ["Adds +{flatPhysAttack} Physical Damage to Attacks", "All Intelligence is converted to Strength"], flavor: "Bound with Jiiran cord and whalebone, it throbs with the rhythm of the tide that carried the Makoans here." },
    perandusSignet: { name: "Tarnoan Treasury Signet", tier: 5, classes: ["witch", "ranger"], slot: "ring", type: "Ring", baseName: "Gold Ring", base: { itemRarity: [.15, .2] }, pool: "accessory",
        effect: { goldFind: [1, 1.5], lowCurrencyFind: [1, 1.5], enemyLife: .25 }, text: ["+{goldFind%}% Gold found", "+{lowCurrencyFind%}% Sublime Mote and Havoc Mote drop chance", "Enemies have 25% more Life"], flavor: "Stamped with the Empire's seal. Even on Gravewake, Tarnoan gold still does the talking." },
    wanderlust: { name: "Castaway's Sandals", tier: 5, classes: ["marauder", "witch", "ranger"], slot: "boots", type: "Boots", baseName: "Wanderer's Sandals", base: { evasion: 6 }, pool: "evasion",
        effect: { attackSpeedIncreased: [.08, .12], castSpeedIncreased: [.08, .12], xpIncreased: [.06, .1] }, text: ["+{attackSpeedIncreased%}% increased Attack Speed", "+{castSpeedIncreased%}% increased Cast Speed", "+{xpIncreased%}% increased Experience gained"], flavor: "You washed up in Tarefall with nothing but these. They have been walking ever since." },
    lifesprig: { name: "Effervescence", tier: 4, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Crystal Wand", hands: 1, base: { spellDamage: 4 }, pool: "caster",
        effect: { spellBaseFlat: [9, 13], regenFlat: [2, 4] }, text: ["Spells gain +{spellBaseFlat} base Damage", "+{regenFlat} Life Regeneration per second"], flavor: "Green and stubborn, it blooms in the ashes of the fallen." },
    redbeak: { name: "Scowlfoot's Cutlass", tier: 5, classes: ["marauder"], slot: "weapon", type: "Sword", baseName: "Broad Sword", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { flatPhysAttack: [8, 12], lifeOnKill: [.04, .06] }, text: ["Adds +{flatPhysAttack} Physical Damage to Attacks", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy"], flavor: "Every prison ship on the Tarnoan run checked the waterline for his mast. Few saw it in time." },
    silverbranch: { name: "Whiteleaf", tier: 4, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Recurve Bow", hands: 2, base: { damage: 6 }, pool: "attack",
        effect: { twinArrow: .4, twinNoCrit: 1, damageMore: .85 }, text: ["Bow attacks have a 40% chance to fire a twin arrow", "Twin arrows can't Critically Strike", "Deals 15% less Damage"], flavor: "A branch plucked from the one tree in the forest that the wolves will not go near." },
    watchmansGrips: { name: "Tarefall Watchman's Grips", tier: 4, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Steel Gauntlets", base: { armour: 8 }, pool: "armour",
        effect: { blockFlat: [4, 6], blockEndurance: 1 }, text: ["+{blockFlat}% Block Chance", "Gain an Endurance Charge when you block"], flavor: "Issued to every castaway who stands a night on Tarefall's wall. Most hand them back in the morning." },
    ashgraspWraps: { name: "Ashgrasp Wraps", tier: 5, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Wool Wraps", base: { energyShield: 5 }, pool: "es",
        effect: { spellIncreased: .35, castSpeedIncreased: -.1 }, text: ["+35% increased Spell Damage", "-10% Cast Speed"], flavor: "The hands remember every fire they have started." },

    // Niche, memey or vendor bait (T6–T9)
    rustbucket: { name: "Tare's Last Stand", tier: 9, classes: ["marauder"], slot: "offhand", type: "Shield", baseName: "Kite Shield", base: { armour: 16 }, pool: "shield",
        effect: { blockFlat: [40, 50], damageMore: .7 }, text: ["+{blockFlat}% Block Chance", "Deals 30% less Damage"], flavor: "He marched for Tarno until he saw where its ships were going. Then he planted his shield and never marched again." },
    splinteredLongbow: { name: "Splintered Longbow", tier: 7, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Longbow", hands: 2, base: { damage: 7 }, pool: "attack",
        effect: { critFlat: [10, 14], critRecoil: .05 }, text: ["+{critFlat}% Critical Strike Chance", "When an enemy critically strikes you, lose 5% of your Maximum Life"], flavor: "Watch for splinters. They bite back." },
    gravelTreader: { name: "Rieuta's Petrified Stride", tier: 7, classes: ["marauder"], slot: "boots", type: "Boots", baseName: "Iron Greaves", base: { armour: 14 }, pool: "armour",
        effect: { fullLifeArmour: [.06, .1] }, text: ["+{fullLifeArmour%}% increased Armour while at full Life", "Lose the bonus as soon as you take damage"], flavor: "Tan Rieuta still stands on the northern shore, one foot raised toward Gravewake." },
    crownOfThorns: { name: "Crown of Thorns", tier: 6, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Thorned Circlet", base: {}, pool: "es",
        effect: { reflect: [.6, .8], lifeMore: .7 }, text: ["Reflects {reflect%}% of damage taken back to the attacker", "30% less Maximum Life"], flavor: "Pain is an excellent teacher, though its tuition is paid in blood." },
    gluttonsMaw: { name: "Glutton's Maw", tier: 7, classes: ["marauder"], slot: "belt", type: "Belt", baseName: "Studded Belt", base: { life: 12, str: [10, 15] }, pool: "accessory",
        effect: { regenToArmour: [8, 10], lifeCap: .8 }, text: ["Life Regeneration is converted to Armour: {regenToArmour} Armour per 1 Life per second", "You cannot heal above 80% of Maximum Life"], flavor: "An empty stomach is a fierce armor." },
    warpedTimepiece: { name: "Shifting Stopwatch", tier: 7, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Amber Amulet", base: { str: [10, 15] }, pool: "accessory",
        effect: { warped: 1 }, text: ["Each attack or cast has a 50% chance to come twice as fast", "and a 50% chance to take twice as long"], flavor: "Tick... tock... tick... tick... wait." },
    greedsEmbrace: { name: "The Gilded Burden", tier: 5, classes: ["marauder"], slot: "armor", type: "Body Armour", baseName: "Bronze Plate", base: { armour: 20 }, pool: "armour",
        effect: { itemRarity: [.35, .5], enemyDamage: .3, enemyLife: .3 }, text: ["+{itemRarity%}% Item Rarity", "Enemies deal 30% more Damage", "Enemies have 30% more Life"], flavor: "Heavy are the pockets of the dead." },
    brokenFaith: { name: "Apostate's Ward", tier: 6, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Tarnoan Templar Shield", base: { block: 6, energyShield: 10 }, pool: "es",
        effect: { brokenFaith: [.7, 1] }, text: ["When Hit while on Low Life, gain +{brokenFaith%}% increased Chaos Damage for 4 seconds"], flavor: "When prayers fail, violence remains." },
    wanderersLantern: { name: "Wanderer's Lantern", tier: 9, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Jade Amulet", base: { dex: [10, 15] }, pool: "accessory",
        effect: { xpIncreased: [.06, .1], enemyDamage: .1 }, text: ["+{xpIncreased%}% increased Experience gained", "Enemies deal 10% more Damage"], flavor: "It lights the way forward. It also lights you up for everything in the dark." },
    bramblewrap: { name: "Bramblewrap", tier: 9, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Leather Gloves", base: { armour: 6, evasion: 6 }, pool: "armour",
        effect: { thornsFlat: [12, 20], regenFlat: [1, 2] }, text: ["When hit, deal {thornsFlat} Physical Damage back to the attacker", "+{regenFlat} Life Regeneration per second"], flavor: "The gardener's revenge, worn on the gardener's hands." },
    scrappersKnuckles: { name: "Scrapper's Knuckles", tier: 9, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Iron Gauntlets", base: { armour: 8 }, pool: "attack",
        effect: { flatPhysAttack: [6, 10], attackSpeedIncreased: -.1 }, text: ["Adds +{flatPhysAttack} Physical Damage to Attacks", "-10% Attack Speed"], flavor: "Subtle as a dropped anvil, twice as polite." },
    mudstride: { name: "Mudstride", tier: 8, classes: ["marauder"], slot: "boots", type: "Boots", baseName: "Plated Greaves", base: { armour: 4 }, pool: "armour",
        effect: { regenPct: [.01, .015], elementalResFlat: -10 }, text: ["Regenerate {regenPct%}% of Maximum Life per second", "-10% to All Elemental Resistances"], flavor: "The marsh mends what it touches. It also never lets go." },
    crackedChalice: { name: "Grimrot's Cracked Phylactery", tier: 8, classes: ["witch"], slot: "offhand", type: "Focus", baseName: "Bone Focus", base: { mana: 10, energyShield: 4 }, pool: "caster",
        effect: { manaOnKill: [.1, .15], manaMore: .75 }, text: ["Recover {manaOnKill%}% of Maximum Mana when you kill an enemy", "25% less Maximum Mana"], flavor: "Twenty years of searching, and it turns up in a dead man's pack. It still remembers how to drink." },
    gamblersCoin: { name: "The Gambler's Coin", tier: 7, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Gold Ring", base: { itemRarity: [.15, .2] }, pool: "accessory",
        effect: { coinflip: 1 }, text: ["Each hit has a 50% chance to deal double Damage", "and a 50% chance to deal no Damage"], flavor: "Heads, they die. Tails, you explain yourself." },
    hollowCrown: { name: "Hollow Crown", tier: 7, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Iron Circlet", base: { energyShield: 12 }, pool: "es",
        effect: { esMore: [1.2, 1.3], esRechargeSlow: .5 }, text: ["{esMore%more}% more Maximum Energy Shield", "Energy Shield recharges 50% slower"], flavor: "Empty, so that your soul may fill it." },
    embercore: { name: "Embercore", tier: 6, classes: ["witch"], slot: "weapon", type: "Scepter", baseName: "Scepter of Embers", hands: 1, base: { spellDamage: 6 }, pool: "caster",
        effect: { fireIgnite: [.2, .3], castSpeedIncreased: -.05 }, text: ["Your Fire hits always Ignite for {fireIgnite%}% of their damage per second over 4 seconds", "-5% Cast Speed"], flavor: "Its heart has been smouldering since before the keep was built." },
    rotgrips: { name: "Gravewake Rotgrips", tier: 6, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Goathide Gloves", base: { evasion: 8 }, pool: "evasion",
        effect: { lifeLeech: [.01, .02], chaosWither: 1 }, text: ["Leech {lifeLeech%}% of Damage dealt as Life", "Your Chaos hits Wither the enemy for 6 seconds (5% increased damage taken per stack, up to 6)"], flavor: "Whatever they were dipped in, it has not finished eating them." },
    scowlfootsTricorne: { name: "Scowlfoot's Drowned Tricorne", tier: 8, classes: ["ranger"], slot: "helmet", type: "Helmet", baseName: "Tricorne", base: { evasion: 6 }, pool: "armour",
        effect: { goldFind: [.4, .6], itemRarity: [.08, .12], elementalResFlat: -15 }, text: ["+{goldFind%}% Gold found", "+{itemRarity%}% Item Rarity", "-15% to All Elemental Resistances"], flavor: "Pulled from the surf beside a sinking prison ship. The water inside it never drains." },
    huntmastersQuiver: { name: "Huntmaster's Quiver", tier: 6, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Sharktooth Quiver", base: { life: 8, evasion: 6 }, pool: "evasion",
        effect: { maxFrenzy: 2, frenzyOnKill: 1 }, text: ["+2 Maximum Frenzy Charges", "Gain a Frenzy Charge when you kill an enemy"], flavor: "One arrow for the stag. The rest for whatever comes to the smell of blood." },

    // Early to mid-game uniques, one set per class (2026-10-26, T4–T9): utility worth wearing over early or shitty Rares.
    wavebreaker: { name: "Wavebreaker", tier: 4, classes: ["marauder"], slot: "weapon", type: "Maul", baseName: "Sledgehammer", hands: 2, base: { damage: 8 }, pool: "attack",
        effect: { physIncreased: [.15, .25], blockFlat: [5, 8] }, text: ["+{physIncreased%}% increased Physical Damage", "+{blockFlat}% Block Chance"], flavor: "Makoan shore-guards hold the beach against the tide with these. The tide has learned to wait." },
    khauliasBrand: { name: "The Khaulia's Brand", tier: 5, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Bearded Axe", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { physToFire: .5, flatPhysAttack: [5, 8] }, text: ["Converts 50% of Physical Damage to Fire Damage", "Adds +{flatPhysAttack} Physical Damage to Attacks"], flavor: "The High Council brands every Makoan who earns a ship. The iron was never allowed to cool." },
    rimeshoreGauntlets: { name: "Rimeshore Gauntlets", tier: 6, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Bronze Gauntlets", base: { armour: 8 }, pool: "armour",
        effect: { physToCold: [.3, .4], physAsCold: .1 }, text: ["Converts {physToCold%}% of Physical Damage to Cold Damage", "10% of Physical Damage from Hits is taken as Cold Damage"], flavor: "Salvaged from the northern shore, where the surf freezes mid-break and nothing rots." },
    tithetakersHelm: { name: "The Tithe-Taker's Helm", tier: 7, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Iron Hat", base: { armour: 8 }, pool: "armour",
        effect: { lifeLeech: [.01, .015] }, text: ["Leech {lifeLeech%}% of Damage dealt as Life"], flavor: "Tarno taxes even its exiles. The collector who came for Tarefall's share left his helmet behind." },
    makoanAnchorChain: { name: "Makoan Anchor-Chain", tier: 8, classes: ["marauder"], slot: "belt", type: "Belt", baseName: "Heavy Belt", base: { str: [10, 15] }, pool: "accessory",
        effect: { enduranceWhenHit: [.1, .15], attackSpeedIncreased: -.05 }, text: ["When you are hit, {enduranceWhenHit%}% chance to gain an Endurance Charge", "-5% Attack Speed"], flavor: "A Makoan ship that loses its anchor goes home. Its crew does not." },
    convictsShackle: { name: "Convict's Shackle", tier: 9, classes: ["marauder"], slot: "ring", type: "Ring", baseName: "Iron Ring", base: { life: 6, crit: 1 }, pool: "accessory",
        effect: { maxEndurance: 1, attackSpeedIncreased: -.12 }, text: ["+1 Maximum Endurance Charges", "-12% Attack Speed"], flavor: "Struck off at the Tarefall docks. Most castaways keep one ring of it, to remember the weight." },
    exilesShroud: { name: "The Exile's Shroud", tier: 4, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Sage's Robe", base: { energyShield: 12 }, pool: "es",
        effect: { esIncreased: [.2, .3], esOnKill: [.02, .03] }, text: ["+{esIncreased%}% increased Maximum Energy Shield", "Recover {esOnKill%}% of Maximum Energy Shield when you kill an enemy"], flavor: "Tarno wraps its witches in grey before it puts them on the ship. Some of them learned to like the colour." },
    soulsipper: { name: "Soulsipper", tier: 5, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Ashen Wand", hands: 1, base: { spellDamage: 4 }, pool: "caster",
        effect: { esLeech: [.02, .03], spellIncreased: [.05, .08] }, text: ["Leech {esLeech%}% of Damage dealt as Energy Shield", "+{spellIncreased%}% increased Spell Damage"], flavor: "It drinks the spark out of whatever it touches, and gives a little of it back." },
    courtiersSlippers: { name: "Tarnoan Courtier's Slippers", tier: 6, classes: ["witch"], slot: "boots", type: "Slippers", baseName: "Wool Slippers", base: { energyShield: 8 }, pool: "es",
        effect: { castSpeedIncreased: [.08, .12], chaosResFlat: [15, 20] }, text: ["+{castSpeedIncreased%}% increased Cast Speed", "+{chaosResFlat}% to Chaos Resistance"], flavor: "Made for dancing on poisoned palace floors. Gravewake's mud is almost a relief." },
    jiiranTideCharm: { name: "Jiiran Tide-Charm", tier: 7, classes: ["witch"], slot: "amulet", type: "Amulet", baseName: "Lapis Amulet", base: { int: [10, 15] }, pool: "accessory",
        effect: { chaosAsCold: [.15, .2] }, text: ["{chaosAsCold%}% of Chaos Damage from Hits is taken as Cold Damage"], flavor: "Jiiran shamans hang them over sickbeds. The rot comes in, meets the cold sea, and goes no further." },
    hedgewitchsCord: { name: "Hedgewitch's Cord", tier: 8, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Chain Belt", base: { energyShield: 6 }, pool: "es",
        effect: { esRechargeSlow: -.25, intFlat: [8, 12] }, text: ["Energy Shield recharges 25% faster", "+{intFlat} to Intelligence"], flavor: "Knotted from marsh-reed by someone who was here before the exiles. Every knot is a word." },
    scribesWraps: { name: "Scribe's Inkstained Wraps", tier: 9, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Silk Gloves", base: { energyShield: 5 }, pool: "es",
        effect: { manaOnKill: [.05, .08], castSpeedIncreased: [.04, .06] }, text: ["Recover {manaOnKill%}% of Maximum Mana when you kill an enemy", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "She copied the sentence of every exile on her ship. The last one she copied was her own." },
    gravewalkerTreads: { name: "Gravewalker Treads", tier: 8, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Deerskin Boots", base: { evasion: 8 }, pool: "evasion",
        effect: { evasionIncreased: [.2, .3], attackSpeedIncreased: [.06, .1] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Lost One children learn to walk on graves. The graves learn not to grab." },
    marshfang: { name: "Marshfang", tier: 5, classes: ["ranger"], slot: "weapon", type: "Claw", baseName: "Fright Claw", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { lifeLeech: [.015, .02], attackSpeedIncreased: [.05, .08] }, text: ["Leech {lifeLeech%}% of Damage dealt as Life", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Pulled from the jaw of something in the marsh that fed on whatever fed on it." },
    rotwaterQuiver: { name: "Rotwater Quiver", tier: 6, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Two-Point Quiver", base: { life: 8, evasion: 6 }, pool: "evasion",
        effect: { physToChaos: [.3, .4], chaosResFlat: [8, 12] }, text: ["Converts {physToChaos%}% of Physical Damage to Chaos Damage", "+{chaosResFlat}% to Chaos Resistance"], flavor: "Soak the arrowheads overnight in marsh water. By morning they have opinions." },
    trophyBelt: { name: "Lost One's Trophy Belt", tier: 7, classes: ["ranger"], slot: "belt", type: "Belt", baseName: "Leather Belt", base: { life: 10 }, pool: "accessory",
        effect: { lifeOnKill: [.01, .02], critFlat: [2, 3] }, text: ["Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "+{critFlat}% Critical Strike Chance"], flavor: "A tooth from every kill that mattered. It rattles louder every year." },
    sharktoothNecklace: { name: "Sharktooth Necklace", tier: 8, classes: ["ranger"], slot: "amulet", type: "Amulet", baseName: "Jade Amulet", base: { dex: [10, 15] }, pool: "accessory",
        effect: { critMulti: [.15, .25], lifeMore: .9 }, text: ["+{critMulti%}% to Critical Strike Multiplier", "10% less Maximum Life"], flavor: "Whoever wore it last went in after the shark. The necklace came back." },
    driftwoodBuckler: { name: "Driftwood Buckler", tier: 9, classes: ["ranger"], slot: "offhand", type: "Shield", baseName: "Buckler", base: { block: 7, evasion: 6 }, pool: "shield",
        effect: { evasionIncreased: [.1, .15], blockFlat: [2, 3] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{blockFlat}% Block Chance"], flavor: "Lashed together from a prison ship's hull. It floated; that was the main thing." },
    hastenedGait: { name: "Hastened Gait", tier: 4, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Stealth Boots", base: { evasion: 30 }, pool: "evasion",
        effect: { evasionIncreased: [.3, .4], evadeHaste: .1, chaosResFlat: [10, 15] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "Evading a Hit grants 10% increased Attack Speed for 3 seconds", "+{chaosResFlat}% to Chaos Resistance"], flavor: "A well-worn pair of sleek boots for the brisk walker - or expeditious killer." },

    // Strong all the way through (T2–T3)
    veilOfTheFallen: { name: "Taerkan's Hunger", prized: true, tier: 3, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Ashen Wand", hands: 1, base: { spellDamage: 4 }, pool: "caster",
        effect: { spellIncreased: [.6, .8], manaBurn: .1 }, text: ["+{spellIncreased%}% increased Spell Damage", "Each cast burns 10% of your current Mana"], flavor: "Taerkan fed it half of Gravewake. It is still hungry." },
    stormcallersGaze: { name: "Stormcaller's Gaze", tier: 3, classes: ["ranger"], slot: "helmet", type: "Helmet", baseName: "Hunter's Hood", base: { energyShield: 6, evasion: 6 }, pool: "armour",
        effect: { lightningShock: 1, critFlat: 5 }, text: ["Your Lightning hits Shock the enemy for 3 seconds", "+5% Critical Strike Chance"], flavor: "Look upon the storm long enough and it will look back." },
    thousandCuts: { name: "Thousand Cuts", tier: 2, classes: ["ranger"], slot: "weapon", type: "Dagger", baseName: "Ambusher", hands: 1, base: { damage: 6, crit: 2 }, pool: "attack",
        effect: { critBleed: [.2, .25], critFlat: [4, 6] }, text: ["Critical strikes cause Bleeding for {critBleed%}% of the hit's damage per second over 3 seconds, up to 5 stacks", "+{critFlat}% Critical Strike Chance"], flavor: "No single cut is fatal. That is rather the point." },
    ironbarkBulwark: { name: "Ironbark Bulwark", tier: 3, classes: ["marauder"], slot: "offhand", type: "Shield", baseName: "Ezomyte Tower Shield", base: { block: 10, armour: 18 }, pool: "shield",
        effect: { maxEndurance: [2, 3], blockEndurance: 1 }, text: ["+{maxEndurance} Maximum Endurance Charges", "Gain an Endurance Charge when you block"], flavor: "The oak learned to stand. The iron learned to stay." },
    bloodgorger: { name: "Bloodgorger", tier: 2, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Runic Hatchet", hands: 1, base: { damage: 7 }, pool: "attack",
        effect: { lifeLeech: .04, regenIncreased: -.5 }, text: ["Leech 4% of Damage dealt as Life", "50% reduced Life Regeneration"], flavor: "It drinks first. You drink what it leaves." },
    brigBreaker: { name: "Brig-Breaker", tier: 2, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Siege Axe", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { dualWieldSpeed: [.15, .2], flatPhysAttack: [8, 12], lifeOnKill: [.02, .03], lifeMore: .95 }, text: ["+{dualWieldSpeed%}% increased Attack Speed while Dual Wielding", "Adds +{flatPhysAttack} Physical Damage to Attacks", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "5% less Maximum Life"], flavor: "Scowlfoot's crews used it on prison ship locks. What came out of the brig joined the crew or went over the side." },
    restlessDeadSash: { name: "Sash of the Restless Dead", prized: true, tier: 2, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Wisp Sash", base: { energyShield: 10 }, pool: "es",
        effect: { esMore: [1.15, 1.2], esRechargeSlow: -.3 }, text: ["{esMore%more}% more Maximum Energy Shield", "Energy Shield recharges 30% faster"], flavor: "Knotted from grave-cloth. The dead it belonged to are still looking for it." },
    rieutasLastGaze: { name: "Rieuta's Last Gaze", tier: 8, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Garnet Ring", base: { life: 9, regen: 1 }, pool: "accessory",
        effect: { petrifyChance: [.03, .05], elementalResFlat: [10, 15] }, text: ["Hits have a {petrifyChance%}% chance to Petrify the enemy for 1 second (it can't attack; half as often against bosses)", "+{elementalResFlat}% to All Elemental Resistances"], flavor: "The last thing Tan Rieuta saw, set in silver. It has not stopped staring." },
    grimrotsBonecaller: { name: "Grimrot's Bonecaller", tier: 3, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Opal Wand", hands: 1, base: { spellDamage: 5 }, pool: "caster",
        effect: { killExplode: [.08, .12], lifeOnKill: [.03, .05], spellIncreased: [.1, .15] }, text: ["Enemies you kill explode, dealing {killExplode%}% of their Maximum Life to the next enemy", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "+{spellIncreased%}% increased Spell Damage"], flavor: "Her army never needed orders. It only needed the dead." },

    // Endgame chase items (T1 drop anywhere; T0 very rare outside maps)
    novastaff: { name: "The Novastaff", prized: true, tier: 1, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Eclipse Staff", hands: 2, base: { spellDamage: 11 }, pool: "caster", poolExclude: ["spell"], rerollMissing: true,
        effect: { localSpellIncreased: [.8, 1], novaRepeat: [.2, .25], novaLifeCost: .02 }, text: ["{localSpellIncreased%}% increased Weapon Spell Damage", "Spells have a {novaRepeat%}% chance to repeat", "Each repeat costs 2% of Maximum Life (Energy Shield with Chaos Inoculation)"], flavor: "Even the stars themselves will bow to one with the power to command them." },
    windcleaver: { name: "Windcleaver", prized: true, tier: 1, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Spine Bow", hands: 2, base: { damage: 11 }, pool: "attack",
        effect: { cleave: 1, cleaveWeaken: .02, attackSpeedIncreased: [.12, .15] }, text: ["Critical strikes apply Cleaved to the enemy: it takes 3% more critical strike damage per stack, up to 10", "Cleaved enemies deal 2% less Damage per stack", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Just keep shooting 'em. They'll fall over eventually." },
    kaomsHeart: { name: "Heart of Dran", prized: true, tier: 1, classes: ["marauder"], slot: "armor", type: "Heavy Armor", baseName: "Glorious Plate", base: { armour: 52 }, pool: "armour", noPhysReduction: true, mods: 0, noAtan: true, rerollMissing: true,
        effect: { lifeMore: [1.15, 1.2], blockFlat: -25 }, text: ["{lifeMore%more}% more Maximum Life", "-25% Block Chance", "Has no random mods and can't hold Atan's Slot"], flavor: "It does not dodge. It does not bleed. For four hundred and twenty years, it has not stopped." },
    shavronnesWrappings: { name: "Grimrot's Adornment", prized: true, tier: 1, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Atanhoa Regalia", base: { energyShield: 24 }, pool: "es",
        effect: { chaosNoBypass: 1, lowLifeDamage: 1 }, text: ["Chaos Damage does not bypass Energy Shield", "+100% increased Damage while on Low Life"], flavor: "Taela Grimrot wove this from the burial shrouds of her own army. Death has never found a way in." },
    aegisAurora: { name: "Wall of Radiance", prized: true, tier: 1, classes: ["marauder", "witch"], slot: "offhand", type: "Shield", baseName: "Champion Kite Shield", base: { block: 14, armour: 34 }, pool: "shield",
        effect: { blockHeal: .25 }, text: ["When you block, recover Life and Energy Shield equal to {blockHeal%}% of your Armour"], flavor: "A pristine mirror reflecting every storm back into the sea." },
    // Witch Energy Shield shields (bases in equipmentBases.offhand; `level` matches the base's).
    makoanMirror: { name: "Makoan Mirror", prized: true, tier: 4, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Jiiran Ritual Shield", base: { block: 11, energyShield: 15, elementalRes: 4 }, pool: "es", level: 30,
        effect: { intFlat: [10, 20], localEsIncreased: [.6, .9], shockedKillLightning: 1, shockPerPower: .05 }, text: ["+{intFlat} to Intelligence", "{localEsIncreased%}% increased Energy Shield", "Adds 1 to 15 Lightning Damage for each Shocked enemy you've killed recently, up to 5", "5% chance to Shock per Power Charge"], flavor: "The Makoan priests read the storm in its face before the storm ever reached the shore." },
    imperialRefractor: { name: "Imperial Refractor", prized: true, tier: 2, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Tarnoan Templar Shield", base: { block: 12, energyShield: 19, elementalRes: 6 }, pool: "es", level: 41,
        effect: { localEsIncreased: [2.2, 2.6], powerOnHit: .2, spellPerPower: [.12, .16], chargeDuration: -.5, powerOverload: 1 }, text: ["{localEsIncreased%}% increased Energy Shield", "20% chance to gain a Power Charge when you deal damage", "{spellPerPower%}% increased Spell Damage per Power Charge", "50% reduced Charge Duration", "You are Shocked when you reach maximum Power Charges"], flavor: "Tarnoan glass drinks the light until it can hold no more." },
    taerkansDetermination: { name: "Taerkan's Determination", prized: true, tier: 1, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Grave-Warded Shield", base: { block: 13, energyShield: 24, elementalRes: 8 }, pool: "es", level: 49,
        effect: { localEsIncreased: [1, 1.4], chaosResFlat: [18, 23], chaosNoBypassLow: 1, spellPerEs: .01 }, text: ["{localEsIncreased%}% increased Energy Shield", "+{chaosResFlat}% to Chaos Resistance", "Chaos Damage does not bypass Energy Shield while on Low Life", "1% increased Spell Damage per 400 maximum Energy Shield"], flavor: "Taerkan starved, rotted and refused. The shield remembers only the refusing." },
    gravewakesKnell: { name: "Gravewake's Knell", prized: true, tier: 1, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Prismatic Amulet", base: { allAttributes: [5, 10] }, pool: "accessory",
        effect: { knell: 1 }, text: ["Each kill tolls the bell: gain a Toll for 5 seconds, up to 10 (every kill refreshes them all)", "Each Toll grants 3% more Damage and +2% increased Attack and Cast Speed"], flavor: "Every soul in the Gravewake hears it. Only the living mistake it for a warning." },
    gravecallersTalon: { name: "Gravecaller's Talon", tier: 1, classes: ["ranger"], slot: "weapon", type: "Claw", baseName: "Imperial Claw", hands: 1, base: { damage: 9, crit: 3 }, pool: "attack",
        effect: { openingCrit: 1, killExplode: [.15, .2], critFlat: [3, 5] }, text: ["Hits against enemies at 90% Life or more always critically strike", "Enemies you kill with a hit explode, dealing {killExplode%}% of their Maximum Life to the next enemy", "+{critFlat}% Critical Strike Chance"], flavor: "The first wound is a question. The corpse is the answer." },
    foundingStone: { name: "The Founding Stone", tier: 1, classes: ["marauder"], slot: "weapon", type: "Maul", baseName: "Coronal Maul", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"], mainhandOnly: true, rerollMissing: true,
        effect: { localPhysIncreased: [.9, 1.2], slamStagger: 1, staggerTakenMore: .2 }, text: ["{localPhysIncreased%}% increased Weapon Physical Damage", "Slams Stagger", "Staggered enemies take 20% more Damage", "Mainhand only"], flavor: "General Tare pried the first stone of Tarefall from a Tarnoan prison hulk. Then he put a handle on it." },
    taerkansCrown: { name: "Taerkan's Restless Crown", prized: true, tier: 1, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Hubris Circlet", base: { energyShield: 14 }, pool: "es",
        effect: { maxPower: 1, powerOnKill: 1, esOnKill: [.04, .06] }, text: ["+1 Maximum Power Charges", "Gain a Power Charge when you kill an enemy", "Recover {esOnKill%}% of Maximum Energy Shield when you kill an enemy"], flavor: "The exiles who put Taerkan down buried his crown apart from his body. It found its way back to the living anyway." },
    laaksEndlessMarch: { name: "Laak's Endless March", prized: true, tier: 1, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Slink Boots", base: { evasion: 12 }, pool: "evasion",
        effect: { maxFrenzy: 1, chargeDuration: [.5, .8], frenzyDamageMore: [.03, .04] }, text: ["+1 Maximum Frenzy Charges", "+{chargeDuration%}% increased Charge Duration", "Deals {frenzyDamageMore%}% more Damage per Frenzy Charge"], flavor: "A thousand kills by nightfall, a few hours' sleep, and the boots were already laced." },
    // Strength stacking for 2-Handed Marauders: all damage is Chaos (added per STR_CHAOS_PER Strength, see strChaosDamage), no Block.
    corruptionPath: { name: "Path of Corruption", prized: true, tier: 1, classes: ["marauder"], slot: "boots", type: "Boots", baseName: "Atanhoa Greaves", base: { armour: 24 }, pool: "armour",
        effect: { strIncreased: [.15, .2], lifeLeech: .03, chaosResFlat: [12, 20], attackSpeedIncreased: [.15, .2], strChaos: 1, chaosOnly: 1, noBlock: 1 },
        text: ["{strIncreased%}% increased Strength", "Leech {lifeLeech%}% of Damage dealt as Life", "+{chaosResFlat}% to Chaos Resistance", "+{attackSpeedIncreased%}% increased Attack Speed", "Adds 1 to 10 Chaos Damage to Attacks per 10 Strength", "All your Damage is Chaos Damage, ailments included", "You cannot Block"],
        flavor: "These boots have been worn to carve a destructive path by many a disgraced Makoan. They always find another." },
    // Attribute stackers (2026-11-22): each needs a lot of its attribute to equip (`requires`) and adds damage of one
    // element per 10 of it, only to skills that deal that element (see ATTR_ADDED in js/stats.js). Minions gain nothing.
    kilnheart: { name: "Kilnheart", tier: 4, level: 28, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Poleaxe", hands: 2, base: { damage: 10 }, pool: "attack", requires: { str: 300 },
        effect: { strFireAttack: [3, 4], lifeIncreased: [.06, .08] }, text: ["Fire Attacks gain 1 to {strFireAttack} added Fire Damage per 10 Strength", "+{lifeIncreased%}% increased Maximum Life"], flavor: "The smiths of Tarefall quench nothing in water. They wait for the axe to cool on its own, and it never quite does." },
    stormquill: { name: "Stormquill", tier: 4, level: 28, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Opal Wand", hands: 1, base: { spellDamage: 4 }, pool: "caster", requires: { int: 300 },
        effect: { intLightningSpell: [3, 4], elementalResFlat: [8, 12] }, text: ["Lightning Spells gain 1 to {intLightningSpell} added Lightning Damage per 10 Intelligence", "+{elementalResFlat}% to all Elemental Resistances"], flavor: "It writes one word, over and over, and the word is always louder than the last." },
    thunderstring: { name: "Thunderstring", prized: true, tier: 3, level: 28, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Thicket Bow", hands: 2, base: { damage: 7 }, pool: "attack", requires: { dex: 325 },
        effect: { dexLightningAttack: [4, 5], lifeIncreased: [.06, .08] }, text: ["Lightning Attacks gain 1 to {dexLightningAttack} added Lightning Damage per 10 Dexterity", "+{lifeIncreased%}% increased Maximum Life"], flavor: "Strung with the gut of something that lived in the storm. It still hums when the sky turns." },
    stormbreakerGrips: { name: "Stormbreaker Grips", prized: true, tier: 2, level: 40, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Titan Gauntlets", base: { armour: 22 }, pool: "armour", requires: { str: 350 },
        effect: { physToLightning: .3, strLightningAttack: [5, 6] }, text: ["30% of Physical Damage converted to Lightning", "Lightning Attacks gain 1 to {strLightningAttack} added Lightning Damage per 10 Strength"], flavor: "The Makoans say a strong enough arm can catch lightning. They don't say what it does to the arm." },
    rimefletchQuiver: { name: "Rimefletch Quiver", prized: true, tier: 2, level: 40, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Ornate Quiver", base: { evasion: 8 }, pool: "evasion", requires: { dex: 350 },
        effect: { dexColdAttack: [5, 6], elementalResFlat: [8, 12] }, text: ["Cold Attacks gain 1 to {dexColdAttack} added Cold Damage per 10 Dexterity", "+{elementalResFlat}% to all Elemental Resistances"], flavor: "Every arrow comes out rimed, however long it sat in the sun." },
    pyreSermon: { name: "The Pyre Sermon", prized: true, tier: 1, level: 40, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Highborn Staff", hands: 2, base: { spellDamage: 9 }, pool: "caster", requires: { int: 400 },
        effect: { intFireSpell: [7, 8], castSpeedIncreased: [.08, .12] }, text: ["Fire Spells gain 1 to {intFireSpell} added Fire Damage per 10 Intelligence", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "The sermon is short. The congregation never stays for the end of it." },
    // T0s. Chase uniques, generally good for everyone.
    headhunter: { name: "Laak's Logic", prized: true, tier: 0, classes: ["marauder", "witch", "ranger"], slot: "belt", type: "Belt", baseName: "Leather Belt", base: { life: 10 }, pool: "accessory",
        effect: { headhunter: 1 }, text: ["When you kill a Rare monster, gain its modifiers for 20 seconds", "Stacks without limit"], flavor: "Once you have their head, you have their soul." },
    mageblood: { name: "Atanhoa Clasp", prized: true, tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "belt", type: "Belt", baseName: "Heavy Belt", base: { str: [10, 15] }, pool: "accessory",
        effect: { elementalResFlat: 50, passiveMore: 1 }, text: ["+50% to All Elemental Resistances", "Passive tree bonuses are doubled, including Keystones"], flavor: "The power that was theirs is now your own." },
    cosmicPendant: { name: "Cosmic Pendant", prized: true, tier: 0, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Onyx Amulet", base: { allAttributes: [15, 25] }, pool: "accessory",
        effect: { elementalFree: 1, elementalMore: .5, elementalSpeed: .15 }, text: ["Elemental Skills have no Mana cost", "Elemental Skills deal 50% more Damage", "Elemental Skills have 15% increased Attack and Cast Speed"], flavor: "Forged in the heart of a star, it burns eternal." },
    labyrinthEye: { name: "Eye of the Labyrinth", prized: true, tier: 0, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Moonstone Ring", base: { mana: 7 }, pool: "accessory",
        effect: { maxEndurance: 1, maxFrenzy: 1, maxPower: 1, linkedCharges: 1 }, text: ["+1 Maximum Endurance, Frenzy and Power Charges", "When you gain an Endurance, Frenzy or Power Charge, gain one of each type"], flavor: "The Atanhoa shaped the Labyrinth to see what survived its span. This is how they watched." },
    atansEye: { name: "Atan's Eye", prized: true, tier: 0, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Ring", base: {},
        effect: { mirrorRing: 1 }, text: ["Mirrors the effects of the opposite Ring"], flavor: "An ephemeral ring adorned with a visage of Atan's eye, thrumming with energy, gaze permanently locked to your other hand." },
    // Legendary Uniques (`legendary: true`): only one can be worn at a time, and they never roll from the tier odds;
    // each drops from LEGENDARY_UNIQUE_CHANCE of map uniques instead (see makeUnique), or a Treasure's legendaryChance. Atanhoa Clasp is one too.
    dransHeartstone: { name: "Dran's Heartstone", prized: true, tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { heartstone: .5 }, text: [`Damage from Hits that reaches your Life is taken over ${HEARTSTONE_SECONDS} seconds instead`, "Killing an enemy removes {heartstone%}% of the Damage still to be taken"], flavor: "For four hundred and twenty years it has kept beating. Nothing on Gravewake has made it stop." },
    taerkansEmber: { name: "Taerkan's Undying Ember", prized: true, tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Agate Amulet", base: { str: [10, 15], int: [10, 15] }, pool: "accessory",
        effect: { dotFaster: 1, ailmentSpread: 1 }, text: ["All damage-over-time effects deal their damage 100% faster", "When a pack dies, it passes every debuff to the next pack, resetting the duration"], flavor: "They burned his body and scattered the ash. Every fire on Gravewake has whispered his name since, and none of them have ever truly gone out." },
    haurethsChain: { name: "Haureth's Chain of Office", prized: true, tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Prismatic Amulet", base: { allAttributes: [5, 10] }, pool: "accessory",
        effect: { runeMore: 1, runeSlot: 1 }, text: ["Runic Supports are twice as effective", "+1 Secondary Rune slot"], flavor: "The Emperor has not been seen in decades. His chain of office still opens every door in Tarno." },
    // Chero's Uniques (2026-11-29): two Legendaries and a Chase weapon and armour piece per class, all prized.
    grimrotsMindgraft: { name: "Grimrot's Mindgraft", prized: true, tier: 0, legendary: true, level: 48, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Arcane Vestment", base: { energyShield: 24 }, pool: "es",
        effect: { minionFree: 1, minionSpellSpeed: .03, minionAttackEsLoss: .0003 }, text: ["Minions have 0 Reservation or Upkeep", "Summon up to 20 Minions", "Gain 3% Spell Damage and 3% Cast Speed for every active Minion", "Lose {minionAttackEsLoss%}% maximum Energy Shield every time a Minion attacks"], flavor: "Her army's attempt to revive her failed. This is the husk, and you already met the soul." },
    willOfTheCosmos: { name: "Will of the Cosmos", prized: true, tier: 0, legendary: true, level: 30, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Amethyst Ring", base: { chaosRes: [13, 19] }, pool: "accessory",
        effect: { attributesFlat: 30, globalDamage: [.15, .25], elementalResLoss: [15, 30], overcapMore: .02 }, text: ["+30 to All Attributes", "+{globalDamage%}% increased Global Damage", "-{elementalResLoss}% to all Elemental Resistances", "Skills deal +2% more Damage per 3% all Overcapped Resistances"], flavor: "The stars do not burn for you. Wear this, and they might." },
    vanity: { name: "Vanity", prized: true, tier: 0, level: 40, classes: ["ranger"], slot: "weapon", type: "Claw", baseName: "Imperial Claw", hands: 1, base: { damage: 9 }, pool: "attack", poolExclude: ["localPhysPct"],
        effect: { localPhysIncreased: .6, bleedOnHit: .2, dexDotIncreased: .02, intDotDuration: .02 }, text: ["60% increased Weapon Physical Damage", "20% chance to cause Bleeding on Hit", "2% increased Damage over Time per 10 Dexterity", "2% increased Damage over Time duration per 10 Intelligence"], flavor: "It was made to be admired. The wounds it leaves are admired longer." },
    fabrica: { name: "Fabrica", prized: true, tier: 0, level: 40, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Prophecy Wand", hands: 1, base: { spellDamage: 9 }, pool: "caster",
        effect: { castSpeedIncreased: [.1, .2], critIncreased: [.1, .15], maxPower: 1, spellPerPower: [.08, .1] }, text: ["+{castSpeedIncreased%}% increased Cast Speed", "+{critIncreased%}% increased Critical Strike Chance", "+1 to Maximum Power Charges", "{spellPerPower%}% increased Spell Damage per Power Charge"], flavor: "It weaves every spell anew from the energies around you, forming new elaborate fractal patterns with each cast." },
    warGodsMorningstar: { name: "War-God's Morningstar", prized: true, tier: 0, level: 40, classes: ["marauder"], slot: "weapon", type: "Mace", baseName: "Morning Star", hands: 1, base: { damage: 8 }, pool: "attack", poolExclude: ["localPhysPct"],
        effect: { localPhysIncreased: .4, critIncreased: [.1, .15], armourIncreased: -.15, strPhysAttack: 1 }, text: ["40% increased Weapon Physical Damage", "+{critIncreased%}% increased Critical Strike Chance", "-15% reduced Armour", "Adds 5 to 10 Physical Damage to Attacks per 10 Strength"], flavor: "The war-god left no temple. Only this, and the dents it made." },
    archmagesClutch: { name: "Archmage's Clutch", prized: true, tier: 0, level: 48, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Archon Wraps", base: { energyShield: 14 }, pool: "es",
        effect: { localDefenceIncreased: [.8, 1], spellCritPower: 1, maxPowerRepeat: 1 }, text: ["{localDefenceIncreased%}% increased Energy Shield", "Gain a Power Charge when your Spells deal a Critical Strike", "While at maximum Power Charges, your Spells Repeat an additional time"], flavor: "The hands remember the words after the mouth forgets them." },
    huntersVigil: { name: "Hunter's Vigil", prized: true, tier: 0, level: 48, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Zodiac Leather", base: { evasion: 40 }, pool: "evasion",
        effect: { localDefenceIncreased: [2.5, 3], maxFrenzy: 1, evadeFrenzy: 1, frenzyLuckyCrit: 1 }, text: ["{localDefenceIncreased%}% increased Evasion Rating", "+1 to Maximum Frenzy Charges", "Gain a Frenzy Charge when you Evade a Hit", "Your Critical Strike Chance is Lucky while at maximum Frenzy Charges"], flavor: "Sleep is for the hunted." },
    theUnbroken: { name: "The Unbroken", prized: true, tier: 0, level: 48, classes: ["marauder"], slot: "armor", type: "Heavy Armor", baseName: "Astral Plate", base: { armour: 52 }, pool: "armour",
        effect: { localDefenceIncreased: [2, 2.5], maxEndurance: 1, armourVsElemental: 1, meleeEnduranceMore: [.03, .04] }, text: ["{localDefenceIncreased%}% increased Armour", "+1 to Maximum Endurance Charges", "Armour also applies to Elemental Damage from Hits", "{meleeEnduranceMore%}% more Melee Damage per Endurance Charge"], flavor: "Fire, frost and storm have all tried. The plate is still here." },

    // Filling the slot and mechanic gaps (2026-10-27, T2–T4): gloves for each class, a Marauder helmet, Ranger
    // body armour and quiver, Marauder and Witch boots, a one-handed Mace, a two-handed Sword, and Poison, Freeze and
    // Stagger items. Tuned to sit inside their tier's range against well-rolled Rares.
    dransGrasp: { name: "Dran's Grasp", tier: 2, level: 28, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Ancient Gauntlets", base: { armour: 18 }, pool: "armour",
        effect: { lifeLeech: [.01, .015], flatPhysAttack: [12, 20] }, text: ["Leech {lifeLeech%}% of Damage dealt as Life", "Adds +{flatPhysAttack} Physical Damage to Attacks"], flavor: "Whatever it grips, it keeps." },
    lostOnesVenomgrips: { name: "Lost One's Venomgrips", prized: true, tier: 2, level: 28, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Eelskin Gloves", base: { evasion: 15, crit: 1 }, pool: "evasion",
        effect: { poisonMore: [.35, .5], chaosResFlat: [10, 15] }, text: ["Your Poisons deal {poisonMore%}% more Damage", "+{chaosResFlat}% to Chaos Resistance"], flavor: "Lost One children are taught which frogs to lick, and which to milk." },
    taerkansRimegrasp: { name: "Taerkan's Rimegrasp", prized: true, tier: 2, level: 28, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Sorcerer Wraps", base: { mana: 7, energyShield: 12 }, pool: "es",
        effect: { coldChill: 1, coldFreeze: [.08, .12], castSpeedIncreased: [.06, .1] }, text: ["Your Cold hits Chill the enemy for 2 seconds", "Your Cold hits have a {coldFreeze%}% chance to Freeze for 1 second (half as often against bosses)", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "He froze the Jiiran shallows to walk to Gravewake. The ice never fully thawed." },
    laaksFists: { name: "Laak's Fists", prized: true, tier: 3, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Archer's Gloves", base: { evasion: 7, crit: 1 }, pool: "evasion",
        effect: { critMulti: [.1, .15], attackSpeedIncreased: [.04, .06], elementalResFlat: [10, 15], rarePackPhys: 1 }, text: ["+{critMulti%}% to Critical Strike Multiplier", "+{attackSpeedIncreased%}% increased Attack Speed", "+{elementalResFlat}% to All Elemental Resistances", "+{rarePackPhys} Physical Damage added to Attacks permanently for every Rare Pack Killed"], flavor: "These ornate gloves are marred with the blood of a thousand hunts." },
    taresCommandHelm: { name: "Tare's Command Helm", tier: 3, level: 28, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Close Helmet", base: { armour: 25 }, pool: "armour",
        effect: { maxEndurance: 1, lifeIncreased: [.06, .1] }, text: ["+1 Maximum Endurance Charges", "+{lifeIncreased%}% increased Maximum Life"], flavor: "The General wore it the day he turned his ship around." },
    laaksHuntingLeathers: { name: "Laak's Hunting Leathers", tier: 2, level: 28, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Thief's Garb", base: { evasion: 36 }, pool: "evasion",
        effect: { evasionIncreased: [.4, .6], attackSpeedIncreased: [.08, .12] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Patched a thousand times. Every patch a different monster." },
    scowlfootsHarpoonQuiver: { name: "Scowlfoot's Harpoon Quiver", prized: true, tier: 3, level: 28, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Penetrating Quiver", base: { speed: 4, evasion: 6 }, pool: "evasion",
        effect: { critMulti: [.25, .35], physIncreased: [.2, .3], lifeFlat: [50, 80] }, text: ["+{critMulti%}% to Critical Strike Multiplier", "+{physIncreased%}% increased Physical Damage", "+{lifeFlat} to Maximum Life"], flavor: "Made for whales. Used on prison guards." },
    makoanTideWalkers: { name: "Makoan Tide-Walkers", tier: 4, level: 28, classes: ["marauder"], slot: "boots", type: "Boots", baseName: "Antique Greaves", base: { armour: 18 }, pool: "armour",
        effect: { enduranceSpeed: .04, lifeIncreased: [.05, .08] }, text: ["4% increased Attack Speed per Endurance Charge, up to 20%", "+{lifeIncreased%}% increased Maximum Life"], flavor: "Makoans walk the reef at low tide. The reef has learned to hold still." },
    grimrotsGravewalk: { name: "Grimrot's Gravewalk", tier: 4, level: 28, classes: ["witch"], slot: "boots", type: "Slippers", baseName: "Satin Slippers", base: { energyShield: 12 }, pool: "es",
        effect: { esIncreased: [.12, .18], esOnKill: .02 }, text: ["+{esIncreased%}% increased Maximum Energy Shield", "Recover 2% of Maximum Energy Shield when you kill an enemy"], flavor: "She paced the battlefield after every fight. Wherever she stepped, something stood back up." },
    tarefallBellringer: { name: "Tarefall Bellringer", tier: 3, level: 28, classes: ["marauder"], slot: "weapon", type: "Mace", baseName: "Warhammer", hands: 1, base: { damage: 8 }, pool: "attack",
        effect: { staggerChance: [.15, .2], physIncreased: [.15, .25] }, text: ["Your Attacks have a {staggerChance%}% chance to Stagger the enemy (it loses its next attack)", "+{physIncreased%}% increased Physical Damage"], flavor: "It rang the alarm for forty years. Then someone noticed it worked better on skulls." },
    haurethsExecutioner: { name: "Haureth's Executioner", tier: 3, level: 28, classes: ["marauder"], slot: "weapon", type: "Sword", baseName: "Highland Blade", hands: 2, base: { damage: 10 }, pool: "attack",
        effect: { critFlat: [5, 8], critMulti: [.15, .25] }, text: ["+{critFlat}% Critical Strike Chance", "+{critMulti%}% to Critical Strike Multiplier"], flavor: "The Emperor signed every sentence himself, back when he still held a pen." },
    fenStalkersFang: { name: "Fen Stalker's Fang", tier: 4, level: 28, classes: ["ranger"], slot: "weapon", type: "Dagger", baseName: "Ambusher", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { poisonMore: [.2, .3], attackSpeedIncreased: [.06, .1] }, text: ["Your Poisons deal {poisonMore%}% more Damage", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Pulled from the jaw of the thing that ate the last expedition." },
    // Drop variety (2026-11-03): three all-class levelling twinks (T5–T6), filler for each class (T6–T9), and three
    // stronger pieces (T1–T3). Only existing effect keys; tuned to sit inside their tier's range against L50 Rares.
    harlansSpareHood: { name: "Harlan's Spare Hood", tier: 5, classes: ["marauder", "witch", "ranger"], slot: "helmet", type: "Helmet", baseName: "Leather Cap", base: {}, pool: null, mods: 0,
        effect: { elementalResFlat: [20, 25], lifeFlat: [25, 40] }, text: ["+{elementalResFlat}% to All Elemental Resistances", "+{lifeFlat} to Maximum Life"], flavor: "Jess Harlan keeps a crate of these by the gate for new castaways. Nobody has ever brought one back." },
    recruitsBand: { name: "Tarefall Recruit's Band", tier: 6, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Iron Ring", base: { life: 6 }, pool: "accessory",
        effect: { damageIncreased: [.2, .3], regenFlat: [2, 3] }, text: ["+{damageIncreased%}% increased Damage", "+{regenFlat} Life Regeneration per second"], flavor: "Stamped on the day you first stood a watch. Worn until the day you stop needing luck." },
    rajansHandMeDowns: { name: "Rajan's Hand-Me-Downs", tier: 6, classes: ["marauder", "witch", "ranger"], slot: "gloves", type: "Gloves", baseName: "Leather Gloves", base: {}, pool: null, mods: 0,
        effect: { attackSpeedIncreased: [.1, .14], castSpeedIncreased: [.1, .14], lifeOnKill: [.02, .03] }, text: ["+{attackSpeedIncreased%}% increased Attack Speed", "+{castSpeedIncreased%}% increased Cast Speed", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy"], flavor: "Rajan swears they belonged to a hero. He swears that about everything he sells." },
    khauliaTuskNecklace: { name: "Khaulia Tusk Necklace", tier: 6, classes: ["marauder"], slot: "amulet", type: "Amulet", baseName: "Coral Amulet", base: { str: [10, 15] }, pool: "accessory",
        effect: { enduranceDamageMore: [.02, .03], lifeIncreased: [.04, .06] }, text: ["Deals {enduranceDamageMore%}% more Damage per Endurance Charge", "+{lifeIncreased%}% increased Maximum Life"], flavor: "One tusk for every year a Makoan serves the High Council. This one stopped counting at nine." },
    jakaqaniDriftclub: { name: "Jakaqani Driftclub", tier: 7, classes: ["marauder"], slot: "weapon", type: "Mace", baseName: "Spiked Mace", hands: 1, base: { damage: 5 }, pool: "attack",
        effect: { staggerChance: [.06, .1], flatPhysAttack: [2, 4] }, text: ["Your Attacks have a {staggerChance%}% chance to Stagger the enemy (it loses its next attack)", "Adds +{flatPhysAttack} Physical Damage to Attacks"], flavor: "Jakaqani has more driftwood than iron. The beasts have not noticed the difference." },
    wreckDiversHelm: { name: "Wreck-Diver's Helm", tier: 8, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Visored Helm", base: { armour: 10 }, pool: "armour",
        effect: { chaosResFlat: [15, 20], regenFlat: [2, 4] }, text: ["+{chaosResFlat}% to Chaos Resistance", "+{regenFlat} Life Regeneration per second"], flavor: "Made for picking prison-ship wrecks clean. The diver who made it is still down there." },
    prisonersTinBand: { name: "Prisoner's Tin Band", tier: 9, classes: ["witch"], slot: "ring", type: "Ring", baseName: "Copper Ring", base: { life: 6 }, pool: "accessory",
        effect: { esFlat: [15, 25], chaosResFlat: -10 }, text: ["+{esFlat} to Maximum Energy Shield", "-10% to Chaos Resistance"], flavor: "Tarno shackles its witches with tin, to spite them. Some file the shackle down into something they can bear." },
    lyrelLamplighter: { name: "Lyrel Lamplighter's Staff", tier: 7, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Ritual Staff", hands: 2, base: { spellDamage: 7 }, pool: "caster",
        effect: { spellIncreased: [.25, .35], manaOnKill: [.03, .05] }, text: ["+{spellIncreased%}% increased Spell Damage", "Recover {manaOnKill%}% of Maximum Mana when you kill an enemy"], flavor: "Someone in Port Lyrel still lights the harbour lamps every night. Nobody living has seen who." },
    emberCultWraps: { name: "Ember-Cult Footwraps", tier: 8, classes: ["witch"], slot: "boots", type: "Slippers", baseName: "Silk Slippers", base: { energyShield: 6 }, pool: "es",
        effect: { esRechargeSlow: -.15, castSpeedIncreased: [.04, .06] }, text: ["Energy Shield recharges 15% faster", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "The Cult of Embers walks barefoot over coals once a year. The rest of the year, it wears these." },
    gutStringShortbow: { name: "Gut-String Shortbow", tier: 9, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Hunter Bow", hands: 2, base: { damage: 5 }, pool: "attack",
        effect: { attackSpeedIncreased: [.14, .18], damageMore: .9 }, text: ["+{attackSpeedIncreased%}% increased Attack Speed", "Deals 10% less Damage"], flavor: "Every Lost One child strings their first bow with whatever they caught. It shows." },
    mudlarkBoots: { name: "Mudlark Boots", tier: 8, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Leather Boots", base: { evasion: 6 }, pool: "evasion",
        effect: { evasionIncreased: [.15, .2], chaosResFlat: [10, 15] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{chaosResFlat}% to Chaos Resistance"], flavor: "Lost One scavengers wade the rot-marsh for anything worth selling. Their boots are the first thing that was." },
    snareCordBelt: { name: "Snare-Cord Belt", tier: 6, classes: ["ranger"], slot: "belt", type: "Belt", baseName: "Leather Belt", base: { life: 10 }, pool: "accessory",
        effect: { lifeLeech: [.01, .015], evasionIncreased: [.12, .18] }, text: ["Leech {lifeLeech%}% of Damage dealt as Life", "+{evasionIncreased%}% increased Evasion Rating"], flavor: "Braided from old snare-line. It still tightens when something walks too close." },
    rieutasStoneVisage: { name: "Rieuta's Stone Visage", tier: 2, level: 28, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Close Helmet", base: { armour: 25 }, pool: "armour",
        effect: { physDrFlat: [.04, .06], lifeIncreased: [.1, .14], petrifyChance: [.03, .04] }, text: ["{physDrFlat%}% additional Physical Damage Reduction", "+{lifeIncreased%}% increased Maximum Life", "Hits have a {petrifyChance%}% chance to Petrify the enemy for 1 second (it can't attack; half as often against bosses)"], flavor: "The basilisks took his body, but not his face. It still glares north, daring them to finish the job." },
    taerkansRitualFetish: { name: "Taerkan's Ritual Fetish", prized: true, tier: 3, level: 28, classes: ["witch"], slot: "amulet", type: "Amulet", baseName: "Citrine Amulet", base: { int: [10, 15] }, pool: "accessory",
        effect: { maxPower: 1, spellPerPower: [.05, .07], esIncreased: [.1, .15] }, text: ["+1 Maximum Power Charges", "+{spellPerPower%}% increased Spell Damage per Power Charge", "+{esIncreased%}% increased Maximum Energy Shield"], flavor: "Jiiran bone, Gravewake blood, and one of Taerkan's teeth. The tooth is the part that hums." },
    laaksTallyQuiver: { name: "Laak's Tally Quiver", prized: true, tier: 1, level: 40, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Ornate Quiver", base: { evasion: 8 }, pool: "evasion",
        effect: { maxFrenzy: 1, frenzyDamageMore: [.04, .05], lifeOnKill: [.02, .03] }, text: ["+1 Maximum Frenzy Charges", "Deals {frenzyDamageMore%}% more Damage per Frenzy Charge", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy"], flavor: "A notch on the strap for every hundred kills. The strap has been replaced four times." },

    // Unique jewels (Heirloom slot): two jewel mods each, and they drop HEIRLOOM_UNIQUE_WEIGHT as often as other uniques of their tier.
    militiaToken: { name: "Tarefall Militia Token", tier: 9, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Crimson Jewel", base: {}, pool: "jewel",
        effect: { lifeFlat: [10, 20], regenFlat: [1, 2] }, text: ["+{lifeFlat} Maximum Life", "+{regenFlat} Life Regeneration per second"], flavor: "Every castaway who stands a night on the wall gets one. Most are still wearing them when they are buried." },
    castawaysDriftglass: { name: "Castaway's Driftglass", tier: 9, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { xpIncreased: [.04, .06], attackSpeedIncreased: [.02, .04] }, text: ["+{xpIncreased%}% increased Experience gained", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Green glass, worn smooth by the surf that carried you to Gravewake." },
    gravewakeIchor: { name: "Gravewake Ichor", tier: 8, level: 15, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel",
        effect: { elementalResFlat: 30, castSpeedIncreased: .15, noOffhand: 1 }, text: ["+30% to All Elemental Resistances", "+15% increased Cast Speed", "You can't wield an Off-hand or a Two-Handed Weapon"], flavor: "It seeps up through the soil wherever the Labyrinth is near. Hold it, and something else holds you back." },
    bilgePearl: { name: "Scowlfoot's Bilge Pearl", tier: 8, level: 8, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel",
        effect: { goldFind: [.15, .25], itemRarity: [.04, .06], elementalResFlat: -5 }, text: ["+{goldFind%}% Gold found", "+{itemRarity%}% Item Rarity", "-5% to All Elemental Resistances"], flavor: "Prised from an oyster in the flooded hold of a prison hulk. The Admiral wants it back." },
    makoanTideStone: { name: "Makoan Tide-Stone", tier: 7, level: 12, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Crimson Jewel", base: {}, pool: "jewel",
        effect: { thornsFlat: [8, 14], enduranceWhenHit: .1 }, text: ["When hit, deal {thornsFlat} Physical Damage back to the attacker", "When you are hit, 10% chance to gain an Endurance Charge"], flavor: "Makoan children carry one into their first fight. The sea does not forgive cowards, and neither does the stone." },
    jiiranSpiritKnot: { name: "Jiiran Spirit Knot", tier: 7, level: 15, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel",
        effect: { castSpeedIncreased: [.05, .08], esOnKill: [.02, .03] }, text: ["+{castSpeedIncreased%}% increased Cast Speed", "Recover {esOnKill%}% of Maximum Energy Shield when you kill an enemy"], flavor: "Tied by a Jiiran shaman to hold a spirit in. It is still in there, and it is restless." },
    basiliskScale: { name: "Rieuta's Basilisk Scale", tier: 6, level: 22, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { petrifyChance: [.015, .025], critFlat: [1, 2] }, text: ["Hits have a {petrifyChance%}% chance to Petrify the enemy for 1 second (it can't attack; half as often against bosses)", "+{critFlat}% Critical Strike Chance"], flavor: "Cut from the beast that turned Tan Rieuta to stone. It still remembers how." },
    taresLostSignet: { name: "Tare's Lost Signet", tier: 5, level: 23, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Crimson Jewel", base: {}, pool: "jewel",
        effect: { goldFind: .3, deathGoldLess: .5 }, text: ["+30% increased Gold found", "When you die, you lose 50% less Gold"], flavor: "The General threw his Tarnoan seal into the sea the day he founded Tarefall. The sea gave it back." },
    haurethsSeal: { name: "Haureth's Forgotten Seal", tier: 5, level: 26, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel",
        effect: { itemRarity: [.12, .18], enemyLife: .15 }, text: ["+{itemRarity%}% Item Rarity", "Enemies have 15% more Life"], flavor: "The Emperor has not been seen in decades. His seal still opens every vault in Tarno." },
    lostOnesWhetstone: { name: "Lost One's Whetstone", tier: 4, level: 30, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { flatPhysAttack: [4, 7], attackSpeedIncreased: [.04, .06] }, text: ["Adds +{flatPhysAttack} Physical Damage to Attacks", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Born on Gravewake, raised on Gravewake. Every blade they own is sharpened on its bones." },
    harlansOath: { name: "Harlan's Oath", tier: 3, level: 34, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Crimson Jewel", base: {}, pool: "jewel",
        effect: { lifeOnKill: [.015, .025], elementalResFlat: [8, 12] }, text: ["Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "+{elementalResFlat}% to All Elemental Resistances"], flavor: "Jess Harlan swore Tarefall would never fall while she drew breath. She has not stopped breathing yet." },
    dransEye: { name: "Dran's Eye", prized: true, tier: 2, level: 48, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { critMulti: .2, itemFind: .15, chaosTaken: .15 }, text: ["+20% to Critical Strike Multiplier", "+15% increased chance to find Items", "You take 15% increased Chaos Damage"], flavor: "Four hundred and twenty years of watching, pried from the socket of an Atanho construct. It has not stopped watching." },
    taerkansFall: { name: "Taerkan's Fall", prized: true, tier: 2, level: 37, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Crimson Jewel", base: {}, pool: "jewel",
        effect: { killExplode: .15, explodeBurn: .03, noBlock: 1 }, text: ["Enemies you kill explode, dealing 15% of their Maximum Life to the next enemy", "The explosion also Burns that enemy for 8 seconds, dealing 3% of the explosion's damage per second", "You cannot Block"], flavor: "When the exiles finally put Taerkan down, his ritual fire went everywhere at once." },
    grimrotMethods: { name: "Grimrot Methods", prized: true, tier: 1, level: 48, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel",
        effect: { esIncreased: .1, treeLifeToEs: 1 }, text: ["+10% increased Maximum Energy Shield", "Flat Life from your Passive Tree grants that much Energy Shield instead", "% increased Life from your Passive Tree makes Energy Shield recharge that much faster instead"], flavor: "Taela Grimrot never trusted flesh. Her notes on replacing it run to nine volumes." },
    laaksSleeplessEye: { name: "Laak's Sleepless Eye", tier: 4, level: 42, oneCopy: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { maxFrenzy: 1, chargeDuration: [.2, .3], frenzyEvade: 2 }, text: ["+1 Maximum Frenzy Charges", "+{chargeDuration%}% increased Charge Duration", "+2% chance to Evade per Frenzy Charge, up to 10%"], flavor: "A few hours of sleep a night, and even then one eye stayed open." },
    atansTear: { name: "Atan's Tear", prized: true, tier: 0, level: 45, oneCopy: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { damageMore: [1.25, 1.45], lifeMore: [1.25, 1.45], esMore: [1.25, 1.45] }, text: ["Deals {damageMore%more}% more Damage", "{lifeMore%more}% more Maximum Life", "{esMore%more}% more Maximum Energy Shield"], flavor: "Atan has one eye, and it has wept exactly once. That tear formed Gravewake." },
    // Chase Heirlooms: not jewels, no random mods; fixed stats and one unique effect. CHASE_HEIRLOOM_WEIGHT sets their odds.
    idolOfTheFeline: { name: "Idol of the Feline", prized: true, tier: 1, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Idol", baseName: "Ancient Idol", base: {}, mods: 0,
        effect: { attackSpeedIncreased: .2, evasionIncreased: .2, maxResAll: 2, felineCrit: 1 }, text: ["+20% increased Attack Speed", "+20% increased Evasion Rating", "+2% to all Maximum Elemental Resistances", "Taking a Critical Hit grants your class's maximum Charges and 100% increased Evasion Rating for 3 seconds (15 second cooldown)"], flavor: "It sleeps in the sun all day, and still it is never caught." },
    idolOfTheCanine: { name: "Idol of the Canine", prized: true, tier: 1, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Idol", baseName: "Ancient Idol", base: {}, mods: 0,
        effect: { physIncreased: .4, attackSpeedIncreased: .1, lifeIncreased: .2, missingLifePhys: 1 }, text: ["+40% increased Physical Damage", "+10% increased Attack Speed", "+20% increased Maximum Life", "1% increased Physical Damage for every 1% of your Life missing"], flavor: "The pack bites hardest when it bleeds." },
    idolOfTheFox: { name: "Idol of the Fox", prized: true, tier: 1, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Idol", baseName: "Ancient Idol", base: {}, mods: 0,
        effect: { castSpeedIncreased: .25, esIncreased: .3, maxResAll: 2, foxEcho: .2 }, text: ["+25% increased Cast Speed", "+30% increased Maximum Energy Shield", "+2% to all Maximum Elemental Resistances", "Spells have +20% chance to be cast twice; that repeat targets a random monster"], flavor: "Two tracks in the snow, and neither one leads to it." },
    unstableDynamo: { name: "Unstable Dynamo", prized: true, tier: 2, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { actionSpeedIncreased: [.12, .15], dynamo: 1.5 }, text: ["+{actionSpeedIncreased%}% increased Attack and Cast Speed", "Every 3rd hit Shocks the enemy and deals Lightning Damage equal to 150% of your weapon's Base Damage"], flavor: "Atanho engineers built it to power a city. It has been trying to get out ever since." },
    leechVessel: { name: "Leech Vessel", prized: true, tier: 2, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { lifeIncreased: [.1, .15], bloodReserve: .02 }, text: ["+{lifeIncreased%}% increased Maximum Life", "{bloodReserve%}% of Damage you deal is stored as Blood Reserve, up to 50% of your Maximum Life", "Taking lethal damage with a full Blood Reserve consumes it: you survive at 1 Life, Damage still to be taken is removed, and you are immune to damage for 2 seconds", "This effect can occur once every 60 seconds"], flavor: "Something inside it is still drinking." },
    scryersMonocle: { name: "Scryer's Seeing Monocle", tier: 2, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { attributesFlat: [10, 20], itemQuantity: -.1, autoIdentify: 1 }, text: ["+{attributesFlat} to All Attributes", "10% reduced Quantity of Items found", "Items dropped by monsters arrive identified, at no cost"], flavor: "The lens shows what a thing is. It does not show you less of it." },
    // ----- Labyrinth Depths uniques (`depths`) -----
    // They drop only from Depths bosses (see js/depths.js), never from monsters, Treasures or Rajan.
    // setEffect / setText: extra effects while another Depths Unique is also equipped.
    // craftable: random mods roll and craft like a Rare's (bench, Havoc, Augmentation, Void, Holy, Ascendant,
    // Transcendent); the unique effect can never change, and it can't be interwoven; Atan's Mote gives it Atan's Slot like any gear.
    labyrinthsLodestar: { name: "Labyrinth's Lodestar", tier: 1, depths: true, craftable: true, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Onyx Amulet", base: { allAttributes: [15, 25] }, pool: "accessory",
        effect: { depthsAltars: 1, depthsExtraSoul: 1, depthsModBoost: .5 }, text: ["+1 Bone Altar on your Labyrinth Depths boards", "Uber Labyrinth bosses drop an extra Soul", "Random modifiers on your equipped Depths Uniques are 50% stronger"], flavor: "Arkea drew every hall. This is the needle she drew them with." },
    atanhoaCoin: { name: "Atanhoa Coin", tier: 1, depths: true, craftable: true, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Gold Ring", base: { itemRarity: [.15, .2] }, pool: "accessory",
        effect: { depthsPathCurrency: 1, depthsPathRarity: .5 }, text: ["Monsters in Labyrinth Depths rooms drop 100% more Currency", "+50% Item Rarity in Labyrinth Depths rooms"], flavor: "Qualikan came for the Atanhoa's gold. He found it, and it found him." },
    drownedWardensShield: { name: "Drowned Warden's Shield", tier: 1, depths: true, classes: ["marauder", "witch"], slot: "offhand", type: "Shield", baseName: "Champion Kite Shield", base: { block: 10, armour: 22, energyShield: 10 }, pool: "shield",
        effect: { localDefenceIncreased: [.7, 1], blockPerEsRegen: 1 }, setEffect: { esRegenIncreased: .25 },
        text: ["{localDefenceIncreased%}% increased Armour and Energy Shield", "+1% Chance to Block per 1.5% of maximum Energy Shield regenerated per second, up to 12%"], setText: ["25% increased Energy Shield regeneration rate"], flavor: "Drinnar still walks his rounds. Nothing passes that he can see." },
    anvilShard: { name: "Anvil Shard", tier: 2, depths: true, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Despot Axe", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"],
        effect: { localPhysIncreased: [.9, 1.3], physToFire: .15 }, setEffect: { depthsExplode: .15 },
        text: ["{localPhysIncreased%}% increased Weapon Physical Damage", "15% of Physical Damage converted to Fire Damage"], setText: ["Enemies you kill have a 15% chance to explode, carrying the overkill and 5% of their Life into the next enemy as Fire Damage"], flavor: "Whatever Taravan forges, the Labyrinth melts down by morning. Except this." },
    chaosHarness: { name: "Chaos Harness", tier: 1, depths: true, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Crystal Belt", base: { energyShield: 12 }, pool: "es",
        effect: { esFlat: [40, 70], chaosIncreased: [.15, .2], esOnKill: [.03, .04] }, setEffect: { esIncreased: .2 },
        text: ["+{esFlat} to maximum Energy Shield", "{chaosIncreased%}% increased Chaos Damage", "Recover {esOnKill%}% of Maximum Energy Shield when you kill an enemy"], setText: ["20% increased maximum Energy Shield"], flavor: "Yartern's draught let him survive the Labyrinth. It is also why he can't leave." },
    reverberationRod: { name: "Echortiat", tier: 1, depths: true, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Prophecy Wand", hands: 1, base: { spellDamage: 9 }, pool: "caster",
        effect: { spellIncreased: [.3, .5], castSpeedIncreased: [.12, .16], esMore: .9 }, setEffect: { spellPerPackMember: .05 },
        text: ["{spellIncreased%}% increased Spell Damage", "{castSpeedIncreased%}% increased Cast Speed", "{esMore%less}% less maximum Energy Shield"], setText: ["5% increased Spell Damage per living member of the pack you're fighting"], flavor: "Frasik's notes hum when you hold it. The Labyrinth is listening." },
    hordethinner: { name: "Hordethinner", tier: 1, depths: true, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Spine Bow", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"],
        effect: { localPhysIncreased: [1.4, 1.6], adrenalineOnCrit: 1 }, setEffect: { physIncreased: .25 },
        text: ["{localPhysIncreased%}% increased Weapon Physical Damage", "Critical Strikes grant Adrenaline for 5 seconds"], setText: ["25% increased Physical Damage"], flavor: "Klantak strung it with something he skinned. It still twitches." },
    fatebreaker: { name: "Fatebreaker", tier: 1, depths: true, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Eternal Burgonet", base: { armour: 30 }, pool: "armour",
        effect: { localDefenceIncreased: [1, 1.2], physDrFlat: .1, regenIncreased: .1 }, setEffect: { regenIncreased: .4 },
        text: ["{localDefenceIncreased%}% increased Armour", "+10% Physical Damage Reduction", "10% increased Life Regeneration rate"], setText: ["40% increased Life Regeneration rate"], flavor: "Ossik built it as a shrine for one. He never said who." },
    // Eriadre's drop, about 1 kill in 5 (DEPTHS_BOON_CHANCE). Its text is his, word for word.
    boonOfTheDepths: { name: "Boon of the Depths", tier: 1, depths: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel", mods: 2,
        effect: { globalDefences: [.2, .35], globalDamage: [.2, .35], boonConvert: .2 }, text: ["{globalDefences%}% increased Global Defences", "{globalDamage%}% increased Global Damage", "Increases to Attack or Spell Damage also apply to Maximum Life or Energy shield at 20% of their value, whichever is higher."], flavor: "She gave the Depths everything. The Depths gave this back." },

    // ----- New Uniques (25 November 2026, the New Uniques brief) -----
    // Witch
    ossuaryMantle: { name: "Ossuary Mantle", prized: true, tier: 3, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Atanhoa Regalia", base: { energyShield: 23 }, pool: "es",
        effect: { armourFromEs: [.4, .5], esRechargeSlow: .3, noDiscipline: 1 }, text: ["Gain Armour equal to {armourFromEs%}% of maximum Energy Shield against Physical Hits (not raised by increased Armour)", "Energy Shield recharges 30% slower", "Discipline has no effect on you"], flavor: "Taela Grimrot sewed it from the ribs of her first army. They still close around her heirs." },
    veilOfTheHollowChoir: { name: "Veil of the Hollow Choir", tier: 5, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Lunaris Circlet", base: { energyShield: 13 }, pool: "es",
        effect: { physAsCold: [.2, .25], maxColdRes: -5 }, text: ["{physAsCold%}% of Physical Damage from Hits taken as Cold Damage", "-5% to maximum Cold Resistance"], flavor: "The choir of Port Lyrel sang on as Taerkan's frost took the harbour. Their voices froze in the veil." },
    boneLatticeWraps: { name: "Bone-Lattice Wraps", tier: 4, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Sorcerer Wraps", base: { energyShield: 12 }, pool: "es",
        effect: { esRecoup: [.2, .25], esRechargeHitLess: .5 }, text: ["{esRecoup%}% of Damage taken Recouped as Energy Shield over 4 seconds", "Energy Shield recharges 50% slower while being Hit"], flavor: "Finger bones, wired joint to joint. Grimrot's apprentices learned the craft on their own hands." },
    breathlessGrasp: { name: "Breathless Grasp", prized: true, tier: 2, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Wisp Sash", base: { energyShield: 10 }, pool: "es",
        effect: { ciPhysAsChaos: [.25, .3], esMore: .9 }, text: ["With Chaos Inoculation, {ciPhysAsChaos%}% of Physical Damage from Hits taken as Chaos Damage", "10% less maximum Energy Shield"], flavor: "Those who wear it stop breathing. Those who notice stop wearing it." },
    mireMothersWaders: { name: "Mire-Mother's Waders", tier: 4, classes: ["witch"], slot: "boots", type: "Slippers", baseName: "Satin Slippers", base: { energyShield: 12 }, pool: "es",
        effect: { esLifeRegenMore: 3, esRechargeSlow: .3 }, text: ["Life Regeneration from Energy Shield is tripled", "Energy Shield recharges 30% slower"], flavor: "The marsh gives back what it takes. Slowly." },
    jiiranSmokeCenser: { name: "Jiiran Smoke-Censer", prized: true, tier: 3, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Wisp Sash", base: { energyShield: 10 }, pool: "es",
        effect: { chaosResPhysDr: 1 / 3, singlePowerCharge: 1 }, text: ["Physical Damage Reduction equal to a third of your Chaos Resistance", "Maximum Power Charges is 1"], flavor: "Jiiran shamans breathe the smoke to harden the skin. Taerkan breathed too much." },
    circletOfTheQuietGrave: { name: "Circlet of the Quiet Grave", tier: 3, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Hubris Circlet", base: { energyShield: 14 }, pool: "es",
        effect: { chaosBypassHalf: 1, physDrFlat: [.08, .12], maxResAll: -5 }, text: ["Chaos Damage bypasses half as much Energy Shield", "{physDrFlat%}% additional Physical Damage Reduction", "-5% to all maximum Elemental Resistances"], flavor: "Worn by the gravekeepers of Port Lyrel, who outlived the city by not making a sound." },
    rimewakeWand: { name: "Rimewake Wand", tier: 4, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Serpent Wand", hands: 1, base: { spellDamage: 5 }, pool: "caster",
        effect: { localSpellIncreased: [.35, .5], spellChill: 1, damageMore: .9 }, text: ["{localSpellIncreased%}% increased Weapon Spell Damage", "Your Spell Hits Chill", "Deals 10% less Damage"], flavor: "Carved from a mast that sailed into the winter Taerkan brought to Port Lyrel." },
    staffOfTheLongVigil: { name: "Staff of the Long Vigil", tier: 4, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Serpentine Staff", hands: 2, base: { spellDamage: 8 }, pool: "caster",
        effect: { localSpellIncreased: [.3, .45], blockFlat: [15, 20] }, text: ["{localSpellIncreased%}% increased Weapon Spell Damage", "+{blockFlat}% Chance to Block"], flavor: "Tarefall's first watchwoman held the gate with it for a night and a day. It held her up for the rest." },
    novicesVestments: { name: "Novice's Vestments", tier: 8, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Scholar Robe", base: { energyShield: 8 }, pool: "es",
        effect: { intFlat: [15, 25], manaMore: .9 }, text: ["+{intFlat} to Intelligence", "10% less maximum Mana"], flavor: "Issued to every Tarnoan apprentice. Most were exiled in them." },
    hedgeMagesCoat: { name: "Hedge-Mage's Coat", tier: 7, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Silk Mantle", base: { energyShield: 11 }, pool: "es",
        effect: { lifeFlat: [30, 50], esFlat: [30, 50], castSpeedIncreased: -.05 }, text: ["+{lifeFlat} to maximum Life", "+{esFlat} to maximum Energy Shield", "-5% Cast Speed"], flavor: "Patched with whatever the marsh offered. It offered a lot." },
    // Ranger
    mistwalkersHood: { name: "Mistwalker's Hood", tier: 5, classes: ["ranger"], slot: "helmet", type: "Helmet", baseName: "Noble Tricorne", base: { evasion: 15 }, pool: "evasion", poolExclude: ["life", "fireRes", "coldRes", "lightningRes", "chaosRes", "elementalRes"],
        effect: { mistwalk: [.25, .3] }, text: ["Evading a Hit grants Mistwalk for 4 seconds: monsters have {mistwalk%}% less Accuracy against you, half against bosses"], flavor: "Lost One children learn to vanish into the fog before they learn to talk." },
    windingShroud: { name: "The Winding Shroud", tier: 7, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Buckskin Tunic", base: { evasion: 20 }, pool: "evasion",
        effect: { luckyEvade: 1, noGraze: 1 }, text: ["Your Evasion is Lucky", "You cannot Graze"], flavor: "Wrapped the way the Lost Ones wrap their dead, so the dead can't find the way back." },
    spentFletching: { name: "Spent Fletching", tier: 6, classes: ["ranger"], slot: "belt", type: "Belt", baseName: "Leather Belt", base: { life: 10 }, pool: "accessory",
        effect: { spentFletching: .4 }, text: ["When Hit for more than 20% of maximum Life, lose a Frenzy Charge to take 40% less Damage from that Hit, at most once every 2 seconds", "No Frenzy Charges for 2 seconds after one is spent"], flavor: "Laak tied his broken arrows to his belt. He said they had one more use." },
    laaksGhoststeps: { name: "Laak's Ghoststeps", prized: true, tier: 3, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Sharkskin Boots", base: { evasion: 15 }, pool: "evasion",
        effect: { ghostSteps: 1 }, text: ["Your Evasion is Lucky against Physical and Chaos Hits", "Elemental Hits can't be Grazed"], flavor: "Monsters that tracked Laak by his footprints found only their own." },
    poachersHide: { name: "Poacher's Hide", tier: 8, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Leather Jerkin", base: { evasion: 14, dex: [15, 25] }, pool: "evasion",
        effect: { chaosResFlat: -10 }, text: ["-10% to Chaos Resistance"], flavor: "Taken from a beast that took it from someone else." },
    fenHuntersCowl: { name: "Fen-Hunter's Cowl", tier: 8, classes: ["ranger"], slot: "helmet", type: "Helmet", baseName: "Leather Cap", base: { evasion: 9 }, pool: "evasion",
        effect: { chargeDuration: [.15, .25], lifeFlat: [20, 35], evasionIncreased: -.1 }, text: ["+{chargeDuration%}% increased Charge Duration", "+{lifeFlat} to maximum Life", "10% reduced Evasion Rating"], flavor: "Smells of the fen. So does everything else out there." },
    // Marauder
    unbentOath: { name: "The Unbent Oath", prized: true, tier: 2, classes: ["marauder"], slot: "weapon", type: "Sword", baseName: "Reaver Greatsword", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"], mainhandOnly: true,
        effect: { localPhysIncreased: [.6, .8], critToMore: 2, noCrit: 1 }, text: ["{localPhysIncreased%}% increased Weapon Physical Damage", "Each 1% Critical Strike Chance grants 2% more Damage, up to 75%", "Your Hits can't Critically Strike", "Mainhand only"], flavor: "General Tare swore never to strike a lucky blow. Every blow would be earned." },
    tidewallOfTare: { name: "Tidewall of Tare", prized: true, tier: 3, classes: ["marauder"], slot: "offhand", type: "Shield", baseName: "Girded Tower Shield", base: { block: 12, armour: 20 }, pool: "shield",
        effect: { shieldSkillBlockMore: .5, noFortify: 1 }, text: ["Skills that require a Shield deal 1% more Damage per 2% Chance to Block", "You cannot Fortify"], flavor: "The first wall of Tarefall was a line of shields. This one never moved." },
    headsmansReckoning: { name: "Headsman's Reckoning", prized: true, tier: 3, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Ancient Gauntlets", base: { armour: 18 }, pool: "armour",
        effect: { armourAttackMore: 400, armourReductionCap: .5 }, text: ["1% more Attack Damage per 400 Armour, up to 40%", "Armour reduces at most 50% of a Hit's Damage"], flavor: "Fort Janna's headsman wore iron to the elbow. It was never his blood on it." },
    longSwing: { name: "The Long Swing", prized: true, tier: 2, classes: ["marauder"], slot: "weapon", type: "Maul", baseName: "Coronal Maul", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"], mainhandOnly: true,
        effect: { localPhysIncreased: [.6, .8], longSwing: 1.25, staggerChance: 1 }, text: ["{localPhysIncreased%}% increased Weapon Physical Damage", "Increased Attack Speed has no effect on your speed: each 1% grants 1.25% more Attack Damage instead, up to 200%", "Hits Stagger", "Mainhand only"], flavor: "Makoan warriors judge a swing by what is left standing. Usually nothing." },
    khauliaWarSash: { name: "Khaulia War-Sash", tier: 5, classes: ["marauder"], slot: "belt", type: "Belt", baseName: "Heavy Belt", base: { str: [10, 15] }, pool: "accessory",
        effect: { killSpeedStacks: .03, maxEndurance: -1 }, text: ["Kills grant 3% increased Attack Speed for 6 seconds, up to 5 times", "-1 to Maximum Endurance Charges"], flavor: "The High Council ties one on every warrior sent to Gravewake. Few bring it home." },
    tarefallSiegemail: { name: "Tarefall Siegemail", tier: 5, classes: ["marauder"], slot: "armor", type: "Heavy Armor", baseName: "Bronze Plate", base: { armour: 30 }, pool: "armour",
        effect: { fortifyAttackMore: 1, fortifyEffectMore: .75 }, text: ["1% more Attack Damage per 1% less Damage taken from Fortify", "Fortify has 25% less effect"], flavor: "Worn on the walls during the long siege. The dents are a history of Tarefall." },
    ironhidePavise: { name: "Ironhide Pavise", tier: 7, classes: ["marauder"], slot: "offhand", type: "Shield", baseName: "Kite Shield", base: { block: 8, armour: 16 }, pool: "shield",
        effect: { localDefenceIncreased: [.3, .5], lifeFlat: [30, 50], blockFlat: [4, 6], attackSpeedIncreased: -.04 }, text: ["{localDefenceIncreased%}% increased Armour", "+{lifeFlat} to maximum Life", "+{blockFlat}% Chance to Block", "-4% Attack Speed"], flavor: "Heavy enough to stop a bolt, a boar or a bad idea." },
    bilgePlateHauberk: { name: "Bilge-Plate Hauberk", tier: 8, classes: ["marauder"], slot: "armor", type: "Heavy Armor", baseName: "Chain Vest", base: { armour: 20 }, pool: "armour",
        effect: { rareKillEndurance: 1, attackSpeedIncreased: -.05 }, text: ["Gain an Endurance Charge when you kill a Rare monster", "-5% Attack Speed"], flavor: "Riveted from the hull of a prison ship. It still smells of the hold." },
    tarefallBastionGirdle: { name: "Tarefall Bastion Girdle", prized: true, tier: 3, classes: ["marauder"], slot: "belt", type: "Belt", baseName: "Plated Belt", base: { life: 15 }, pool: "accessory",
        effect: { chaosArmour: .5, physDrFlat: [.05, .08], maxResAll: -5 }, text: ["Armour also applies to Chaos Damage from Hits at half value", "{physDrFlat%}% additional Physical Damage Reduction", "-5% to all maximum Elemental Resistances"], flavor: "Forged when the marsh rot first came over the walls. Nothing has come over since." },
    // Every class
    choirBoundPendant: { name: "Choir-Bound Pendant", prized: true, tier: 1, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Prismatic Amulet", base: { allAttributes: [5, 10] }, pool: "accessory",
        effect: { secondAura: 1 }, text: ["You can hold a second Aura", "Your Auras have 20% less effect"], flavor: "Two voices, one throat. The choir of Port Lyrel never stopped singing." },
    abyssalEye: { name: "Abyssal Eye", prized: true, tier: 1, level: 40, oneCopy: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: {}, auraLines: ABYSSAL_EYE_LINES, text: [], flavor: "It watches the Labyrinth's light, and drinks whatever you hold up to it." },
    runewrightsCord: { name: "Runewright's Cord", tier: 4, classes: ["marauder", "witch", "ranger"], slot: "belt", type: "Belt", baseName: "Cloth Sash", base: { mana: 8 }, pool: "accessory",
        effect: { coreRuneMore: .5, secondaryRuneLess: .15 }, text: ["Your Core Rune is 50% stronger", "Your Secondary Runes are 15% weaker"], flavor: "Knotted with every rune its maker ever carved. Only the first knot was tied tight." },
};

// ----- Magic and Rare monsters -----
// Magic monsters roll 1–2 of these mods, Rares 3–4. `hh` is what Laak's Logic steals per stack.
const monsterModDefs = {
    hulking: { name: "Hulking", text: "+60% Life", life: .6, hh: "+15% more Maximum Life" },
    brutal: { name: "Brutal", text: "+30% Damage", damage: .3, hh: "+20% more Damage" },
    hasty: { name: "Hasty", text: "40% chance to attack twice", hh: "+15% increased Attack and Cast Speed" },
    deadeye: { name: "Deadeye", text: "+20% Critical Strike Chance", crit: 20, hh: "+10% Critical Strike Chance" },
    armoured: { name: "Armoured", text: "Takes 30% less Damage", hh: "Take 10% less Damage" },
    regenerating: { name: "Regenerating", text: "Regenerates 3% Life per second", hh: "Regenerate 1% of Maximum Life per second" },
    vampiric: { name: "Vampiric", text: "Heals for 15% of damage dealt", hh: "Recover 2% of damage dealt as Life" },
    fireborn: { name: "Fireborn", text: "+25% of Damage as extra Fire", element: "fire", hh: "+8% more Damage" },
    frostborn: { name: "Frostborn", text: "+25% of Damage as extra Cold", element: "cold", hh: "+8% more Damage" },
    stormborn: { name: "Stormborn", text: "+25% of Damage as extra Lightning", element: "lightning", hh: "+8% more Damage" }
};
// Spawn chances, and what each rarity gives: life / damage multipliers, XP and loot multipliers, bonus Item Rarity.
// Packs: every non-boss enemy is one monster's Life split across PACK_MIN to PACK_MAX members that attack as one,
// with the same total Life, damage, XP and loot as before. Each slain member takes its share of the pack's damage
// away (packLivingShare, combat.js). On-kill effects trigger once per pack.
const PACK_MIN = 3, PACK_MAX = 5,
    // Skill `target`: "aoe" also hits every other standing pack member for AOE_SPLASH of the hit.
    // No target = single target, which deals SINGLE_TARGET_MORE more damage instead.
    AOE_SPLASH = .4,
    SINGLE_TARGET_MORE = .4,
    // Stat stackers (effects.statMore): that much more damage per STAT_STACK_POINTS of the skill's attribute.
    STAT_STACK_POINTS = 10;
// Rare packs only appear from this character level, once you have the damage and defences to answer them.
const RARE_MONSTER_MIN_LEVEL = 4;
// Labyrinth maps set their Rare packs by count: about 1 + 0.3 per tier each map (1.3 at Tier 1, 4 from Tier 10 and in Infinite), before Tomes.
const MAP_RARES_BASE = 1, MAP_RARES_PER_TIER = .3, MAP_RARES_MAX = 4;
const MONSTER_RARITY_CHANCE = { magic: .08, rare: .015, mapMagic: .12, mapRare: .03, mapRarePerTier: .004 },
    monsterRarityRewards = {
        Normal: { life: 1, damage: 1, xp: 1, loot: 1, rarity: 0 },
        Magic: { life: 1.5, damage: 1.1, xp: 1.5, loot: 1.5, rarity: .25 },
        Rare: { life: 2.5, damage: 1.25, xp: 2.5, loot: 3, rarity: .75 }
    },
    rareNameStarts = ["Grave", "Gloom", "Rot", "Ash", "Bone", "Blight", "Dread", "Hollow", "Grim", "Vile", "Storm", "Murk"],
    rareNameEnds = ["reaver", "maw", "fang", "shade", "ripper", "howl", "gore", "spawn", "wail", "thorn", "grasp", "brood"];
