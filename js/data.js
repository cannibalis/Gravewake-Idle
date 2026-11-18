const GAME_VERSION = "1.2",
    MAX_LEVEL = 50,
    INVENTORY_LIMIT = 24, // carried items; worn gear doesn't count (see packCount)
    MAX_ATTACKS_PER_TICK = 4,
    ACTION_COST = 1000, // Action Points (AP) every skill use costs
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
const classes = {
    marauder: { name: "Marauder", description: "A brutal survivor of physical blows and deep life reserves, who deals 20% more damage.", str: 17, dex: 5, int: 3, life: 175, damageMore: .2, mana: 35, minDamage: 5, maxDamage: 10, crit: 5, armour: 10, armourPerLevel: 5, evasion: 0, evasionPerLevel: 0, starterWeapon: "Spiked Mace", starterArmor: "Chain Vest", starterOffhand: "Kite Shield" },
    witch: { name: "Witch", description: "A caster who turns Intelligence, Mana, and elemental power into ruin.", str: 3, dex: 5, int: 17, life: 100, mana: 100, minDamage: 2, maxDamage: 5, crit: 6, armour: 0, armourPerLevel: 1, evasion: 0, evasionPerLevel: 0, starterWeapon: "Ashen Wand", starterArmor: "Scholar Robe", starterOffhand: "Bone Focus" },
    ranger: { name: "Ranger", description: "A swift hunter with Dexterity, critical strikes, and rapid attacks, who regenerates 2% of maximum Life per second.", str: 5, dex: 17, int: 5, life: 110, lifeRegenPct: .02, mana: 55, minDamage: 4, maxDamage: 8, crit: 12, armour: 5, armourPerLevel: 3, evasion: 25, evasionPerLevel: 5, starterWeapon: "Hunter Bow", starterArmor: "Leather Jerkin", starterOffhand: "Buckler" }
};
// Weapon types each skill can be used with (the main-hand weapon's type).
const STRENGTH_MELEE = ["Sword", "Mace", "Axe", "Maul"],
    BOWS = ["Bow"],
    SHORT_BLADES = ["Dagger", "Claw"],
    SPELL_FOCI = ["Wand", "Staff", "Scepter"];

// `tags`: the skill tags its mechanics use, in this order: Attack, AoE, Chaining, Duration, Curse, Physical, Fire,
// Lightning, Cold, Chaos, Critical, Charge, Strike, Slam, Spell, Melee, Minion.
// Skills. Hit damage = (base + stat × coefficient + flat) × skill speed scale (see getSkillDamageScale).
// `weapons`: the main hand must hold one of these types to use the skill.
// `effects` gives each skill its mechanic (see "Skill mechanics"); `mastered` replaces values from level 40.
const skills = {
    // Marauder / Strength (Physical, Fire)
    heavyStrike: { name: "Heavy Strike", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: 1.42, flat: 7, cooldown: 1000, mana: 0, element: "Physical", weapons: STRENGTH_MELEE, effects: { stagger: .25 },
        description: "A crushing blow (weapon damage + 1.42 × Strength + 7) with a 25% chance to Stagger: the enemy loses its next attack. Costs no Mana.", mastered: { coefficient: 2.51, flat: 19, cooldown: 850 } },
    boneRend: { name: "Bone Rend", tags: ["Attack", "Duration", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: .86, flat: 4, cooldown: 700, mana: 2, element: "Physical", weapons: STRENGTH_MELEE, effects: { rend: { perStack: .06, max: 5, duration: 4 } },
        description: "A swift, jagged gash. Each hit adds a Rend stack (up to 5, 4 seconds): the enemy takes 6% more Physical damage per stack.", mastered: { coefficient: 1.47, flat: 12, cooldown: 550, mana: 2 } },
    shieldBash: { name: "Shield Bash", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: .89, flat: 7, cooldown: 1100, mana: 3, element: "Physical", weapons: STRENGTH_MELEE, effects: { armourDamage: .02, shieldMore: .25, shieldStagger: .20 },
        description: "Adds 2% of your Armour as damage. With a shield equipped it deals 25% more damage and has a 20% chance to Stagger.", mastered: { coefficient: 1.39, flat: 16, cooldown: 950, mana: 3 } },
    moltenStrike: { name: "Molten Strike", tags: ["Attack", "Chaining", "Duration", "Fire", "Strike", "Melee"], type: "attack", stat: "str", coefficient: 1.7, flat: 8, cooldown: 950, mana: 5, target: "chain", element: "Fire", weapons: STRENGTH_MELEE, effects: { ignite: { chance: 1, perSecond: .25, duration: 3 } },
        description: "A fiery smash that always Ignites the first monster it hits: the enemy burns for 25% of the hit each second for 3 seconds (only the strongest burn applies).", mastered: { coefficient: 3.2, flat: 19, cooldown: 800, mana: 4 } },
    sunder: { name: "Sunder", tags: ["Attack", "AoE", "Duration", "Physical", "Slam", "Melee"], type: "attack", stat: "str", coefficient: 1.02, flat: 6, cooldown: 1200, mana: 5, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, effects: { stance: { duration: 3 } },
        description: "A shockwave into the enemy's stance. Broken stance (3 seconds): the enemy deals 20% less damage and takes 10% more.", mastered: { coefficient: 1.61, flat: 13, cooldown: 1000, mana: 4 } },
    earthshatter: { name: "Earthshatter", tags: ["Attack", "AoE", "Duration", "Physical", "Slam", "Melee"], type: "attack", stat: "str", coefficient: 1.16, flat: 9, cooldown: 1400, mana: 7, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, effects: { aftershock: { share: .40, delay: 2 } },
        description: "A slow fissure strike. Two seconds later an Aftershock erupts for 40% of the hit's damage.", mastered: { coefficient: 1.83, flat: 16, cooldown: 1200, mana: 6 } },
    infernalBlow: { name: "Infernal Blow", tags: ["Attack", "Fire", "Strike", "Melee"], type: "attack", stat: "str", coefficient: 1.88, flat: 17, cooldown: 1700, mana: 10, element: "Fire", weapons: STRENGTH_MELEE, effects: { execute: 1, explode: .10 },
        description: "An execute: deals up to 100% more damage the lower the enemy's Life. Packs it kills explode for 10% of their maximum Life into the next pack.", mastered: { coefficient: 3.36, flat: 35, cooldown: 1450, mana: 9 } },
    glacialHammer: { name: "Glacial Hammer", tags: ["Attack", "Duration", "Cold", "Strike", "Melee"], type: "attack", stat: "str", coefficient: 2.6, flat: 19, cooldown: 1300, mana: 6, element: "Cold", weapons: STRENGTH_MELEE, effects: { chill: { duration: 3 }, freeze: { chance: .15, duration: 1 } },
        description: "A slow, frost-laden blow that Chills (the enemy deals 20% less damage for 3 seconds), with a 15% chance to Freeze it for 1 second (it can't attack).", mastered: { coefficient: 4.3, flat: 37, cooldown: 1100, mana: 5 } },
    riposte: { name: "Riposte", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: 1.01, flat: 6, cooldown: 1000, mana: 3, element: "Physical", weapons: STRENGTH_MELEE, effects: { riposte: .6 },
        description: "A punishing counter: deals 60% more damage if you've Blocked in the last 4 seconds (Blocking needs a shield).", mastered: { coefficient: 1.59, flat: 14, cooldown: 850, mana: 3 } },
    lacerate: { name: "Lacerate", tags: ["Attack", "AoE", "Duration", "Physical", "Melee"], type: "attack", stat: "str", coefficient: .80, flat: 5, cooldown: 1100, mana: 5, target: "aoe", element: "Physical", weapons: STRENGTH_MELEE, effects: { bleed: { perSecond: .15, duration: 3, max: 3, onHit: true } },
        description: "A wide, ragged sweep through the pack. Every hit causes Bleeding, no critical strike needed: 15% of the hit each second for 3 seconds (up to 3 bleeds).", mastered: { coefficient: 1.30, flat: 11, cooldown: 950, mana: 4 } },
    bloodfireSlam: { name: "Bloodfire Slam", tags: ["Attack", "AoE", "Fire", "Slam", "Melee"], type: "attack", stat: "str", coefficient: 1.20, flat: 6, cooldown: 1250, mana: 6, target: "aoe", element: "Fire", weapons: STRENGTH_MELEE, effects: { lifeDamage: .025 },
        description: "A slam that sets your own blood alight across the pack: adds 2.5% of your maximum Life as damage.", mastered: { coefficient: 1.95, flat: 13, cooldown: 1050, mana: 5 } },
    bonecrusher: { name: "Bonecrusher", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "str", coefficient: .85, flat: 6, cooldown: 1000, mana: 4, element: "Physical", weapons: STRENGTH_MELEE, effects: { statMore: .03 },
        description: "A Strength stacker: a blow that grows with your might, dealing 3% more damage per 10 Strength.", mastered: { coefficient: 1.55, flat: 15, cooldown: 850, mana: 4 } },

    // Ranger / Dexterity (Physical, Lightning, Chaos)
    frenzy: { name: "Frenzy", tags: ["Attack", "Physical", "Charge"], type: "attack", stat: "dex", coefficient: .99, flat: 5, cooldown: 550, mana: 2, element: "Physical", weapons: BOWS, effects: { frenzy: true },
        description: "Rapid arrows: every hit gains a Frenzy Charge (hover a charge under Buffs to see what it does).", mastered: { coefficient: 1.27, flat: 10, cooldown: 420, mana: 2 } },
    puncturingShot: { name: "Puncturing Shot", tags: ["Attack", "Duration", "Physical", "Critical"], type: "attack", stat: "dex", coefficient: .96, flat: 5, cooldown: 800, mana: 4, element: "Physical", weapons: BOWS, effects: { bleed: { perSecond: .30, duration: 3, max: 3 } },
        description: "A cruel arrow. Critical strikes cause Bleeding: 30% of the hit each second for 3 seconds (up to 3 bleeds).", mastered: { coefficient: 1.18, flat: 9, cooldown: 680, mana: 3 } },
    viperStrike: { name: "Viper Strike", tags: ["Attack", "Duration", "Chaos", "Strike", "Melee"], type: "attack", stat: "dex", coefficient: 1.64, flat: 6, cooldown: 750, mana: 5, element: "Chaos", weapons: SHORT_BLADES, effects: { poison: { perSecond: .15, duration: 4 } },
        description: "Strikes with a venom-coated weapon. Every hit adds a Poison stack: 15% of the hit each second for 4 seconds. Stacks without limit.", mastered: { coefficient: 2.09, flat: 9, cooldown: 600, mana: 4 } },
    lightningArrow: { name: "Lightning Arrow", tags: ["Attack", "AoE", "Duration", "Lightning"], type: "attack", stat: "dex", coefficient: 1.04, flat: 4, cooldown: 820, mana: 5, target: "aoe", element: "Lightning", weapons: BOWS, effects: { shock: { duration: 4 } },
        description: "A charged arrow that Shocks: the enemy takes 15% more damage for 4 seconds.", mastered: { coefficient: 1.26, flat: 7, cooldown: 700, mana: 4 } },
    tornadoShot: { name: "Tornado Shot", tags: ["Attack", "AoE", "Physical", "Lightning"], type: "attack", stat: "dex", coefficient: .85, flat: 5, cooldown: 500, mana: 3, target: "aoe", element: "Physical", weapons: BOWS, effects: { convert: { Lightning: .5 } },
        description: "A fast, light volley that tears through the whole pack. 50% of its Physical damage is converted to Lightning. Leans on attack speed and your bow's base damage; Physical-to-element conversion on gloves and jewels can convert the rest.", mastered: { coefficient: 1.06, flat: 9, cooldown: 400, mana: 3 } },
    snipe: { name: "Snipe", tags: ["Attack", "Physical", "Critical"], type: "attack", stat: "dex", coefficient: .73, flat: 5, cooldown: 1000, mana: 3, element: "Physical", weapons: BOWS, effects: { critBonus: 15, critMore: .5 },
        description: "A precise shot into the vitals: +15% Critical Strike Chance, and its critical strikes deal 50% more damage.", mastered: { coefficient: .88, flat: 9, cooldown: 850, mana: 3 } },
    heavyShot: { name: "Heavy Shot", tags: ["Attack", "Physical"], type: "attack", stat: "dex", coefficient: 1.26, flat: 12, cooldown: 1350, mana: 8, element: "Physical", weapons: BOWS, effects: { openingShot: .6, stagger: .20 },
        description: "A heavy drawback arrow: 60% more damage against enemies at full Life, and a 20% chance to knock the enemy back so it loses its next attack.", mastered: { coefficient: 1.51, flat: 18, cooldown: 1150, mana: 7 } },
    whirlingBlades: { name: "Whirling Blades", tags: ["Attack", "AoE", "Physical", "Melee"], type: "attack", stat: "dex", coefficient: 1.43, flat: 6, cooldown: 500, mana: 2, target: "aoe", element: "Physical", weapons: SHORT_BLADES, effects: {},
        description: "A fast, spinning flurry of blades that cuts through the whole pack.", mastered: { coefficient: 1.77, flat: 11, cooldown: 400, mana: 2 } },
    toxicRain: { name: "Toxic Rain", tags: ["Attack", "AoE", "Duration", "Chaos"], type: "attack", stat: "dex", coefficient: .80, flat: 4, cooldown: 1000, mana: 6, target: "aoe", element: "Chaos", weapons: BOWS, effects: { bolts: 3, boltDamage: .35, poison: { perSecond: .15, duration: 4 } },
        description: "Fires 3 venomous arrows, each dealing 35% damage, rolling its own critical strike and adding a Poison stack: 15% of the hit each second for 4 seconds. Stacks without limit.", mastered: { coefficient: .99, flat: 7, cooldown: 850, mana: 5 } },
    iceShot: { name: "Ice Shot", tags: ["Attack", "AoE", "Duration", "Cold"], type: "attack", stat: "dex", coefficient: 1.30, flat: 5, cooldown: 820, mana: 5, target: "aoe", element: "Cold", weapons: BOWS, effects: { chill: { duration: 3 } },
        description: "A frost-tipped arrow that bursts over the pack and Chills: the enemy deals 20% less damage for 3 seconds.", mastered: { coefficient: 1.58, flat: 8, cooldown: 700, mana: 4 } },
    phantomLash: { name: "Phantom Lash", tags: ["Attack", "Physical", "Strike", "Melee"], type: "attack", stat: "dex", coefficient: 1.40, flat: 6, cooldown: 700, mana: 4, element: "Physical", weapons: SHORT_BLADES, effects: { evasionDamage: .016 },
        description: "A strike from where you no longer stand: adds 1.6% of your Evasion Rating as damage.", mastered: { coefficient: 1.72, flat: 10, cooldown: 580, mana: 3 } },
    barrage: { name: "Barrage", tags: ["Attack", "Physical"], type: "attack", stat: "dex", coefficient: .50, flat: 4, cooldown: 900, mana: 5, element: "Physical", weapons: BOWS, effects: { bolts: 4, boltDamage: .30, statMore: .03 },
        description: "A Dexterity stacker: looses 4 arrows in a burst, each dealing 30% damage and rolling its own critical strike, and deals 3% more damage per 10 Dexterity.", mastered: { coefficient: .62, flat: 7, cooldown: 760, mana: 4 } },

    // Witch / Intelligence (Fire, Cold, Lightning, Chaos)
    spark: { name: "Spark", tags: ["AoE", "Lightning", "Spell"], type: "spell", stat: "int", coefficient: .34, flat: 1, cooldown: 500, mana: 3, target: "aoe", element: "Lightning", weapons: SPELL_FOCI, effects: { bolts: 3, boltDamage: .40 },
        description: "Fires 3 errant bolts, each dealing 40% damage and rolling its own critical strike.", mastered: { coefficient: .72, flat: 5, cooldown: 400, mana: 3 } },
    frostbolt: { name: "Frostbolt", tags: ["Duration", "Cold", "Spell"], type: "spell", stat: "int", coefficient: .94, flat: 3, cooldown: 850, mana: 5, element: "Cold", weapons: SPELL_FOCI, effects: { chill: { duration: 3 } },
        description: "A chilling orb of ice. Chilled enemies deal 20% less damage for 3 seconds.", mastered: { coefficient: 2.00, flat: 8, cooldown: 700, mana: 4 } },
    arc: { name: "Arc", tags: ["Chaining", "Lightning", "Spell"], type: "spell", stat: "int", coefficient: .57, flat: 4, cooldown: 900, mana: 8, target: "chain", element: "Lightning", weapons: SPELL_FOCI, effects: { carryOverkill: true },
        description: "Lightning that chains on: damage left over from a killing blow arcs into the next pack.", mastered: { coefficient: 1.18, flat: 10, cooldown: 750, mana: 7 } },
    fireball: { name: "Fireball", tags: ["Duration", "Fire", "Spell"], type: "spell", stat: "int", coefficient: 1.00, flat: 3, cooldown: 1000, mana: 6, element: "Fire", weapons: SPELL_FOCI, effects: { ignite: { chance: .35, perSecond: .30, duration: 3 } },
        description: "A burning orb with a 35% chance to Ignite: the enemy burns for 30% of the hit each second for 3 seconds (only the strongest burn applies).", mastered: { coefficient: 2.15, flat: 10, cooldown: 850, mana: 5 } },
    voidBlast: { name: "Void Blast", tags: ["Duration", "Chaos", "Spell"], type: "spell", stat: "int", coefficient: 1.50, flat: 4, cooldown: 1100, mana: 10, element: "Chaos", weapons: SPELL_FOCI, effects: { wither: { perStack: .05, max: 6, duration: 6 } },
        description: "A burst of raw chaos that Withers (up to 6 stacks, 6 seconds): the enemy takes 5% more damage per stack.", mastered: { coefficient: 3.25, flat: 12, cooldown: 950, mana: 8 } },
    glacialSpike: { name: "Glacial Spike", tags: ["Duration", "Cold", "Spell"], type: "spell", stat: "int", coefficient: 1.6, flat: 6, cooldown: 1400, mana: 12, element: "Cold", weapons: SPELL_FOCI, effects: { freeze: { chance: .30, duration: 2 }, chill: { duration: 3 } },
        description: "A spear of ice that Chills, with a 30% chance to Freeze the enemy solid for 2 seconds (it can't attack).", mastered: { coefficient: 3.25, flat: 15, cooldown: 1200, mana: 10 } },
    incinerate: { name: "Incinerate", tags: ["Chaining", "Fire", "Spell"], type: "spell", stat: "int", coefficient: .94, flat: 5, cooldown: 1750, mana: 16, target: "chain", element: "Fire", weapons: SPELL_FOCI, effects: { ramp: .25, rampMax: 5 },
        description: "A focused beam of fire that intensifies: each consecutive cast on the same enemy deals 25% more damage, up to 100% more.", mastered: { coefficient: 2.20, flat: 14, cooldown: 1500, mana: 14 } },
    essenceDrain: { name: "Essence Drain", tags: ["Duration", "Chaos", "Spell"], type: "spell", stat: "int", coefficient: .36, flat: 1, cooldown: 900, mana: 7, element: "Chaos", weapons: SPELL_FOCI, effects: { drain: { perSecond: .5, duration: 4, spread: .4 } },
        description: "A weak bolt of chaos that Drains the enemy: 50% of the hit each second for 4 seconds. Drains stack without limit. When a Drained enemy dies, there is a 40% chance its Drains spread to the next pack.", mastered: { coefficient: .76, flat: 5, cooldown: 750, mana: 6 } },
    rimeNova: { name: "Rime Nova", tags: ["AoE", "Cold", "Spell"], type: "spell", stat: "int", coefficient: .74, flat: 5, cooldown: 1100, mana: 9, target: "aoe", element: "Cold", weapons: SPELL_FOCI, effects: { esDamage: .01 },
        description: "A ring of frost drawn from your ward: adds 1% of your maximum Energy Shield as damage.", mastered: { coefficient: 1.56, flat: 15, cooldown: 950, mana: 8 } },
    firestorm: { name: "Firestorm", tags: ["AoE", "Duration", "Fire", "Spell"], type: "spell", stat: "int", coefficient: .70, flat: 4, cooldown: 1000, mana: 8, target: "aoe", element: "Fire", weapons: SPELL_FOCI, effects: { ignite: { chance: .5, perSecond: .20, duration: 3 } },
        description: "Flaming bolts rain down on the whole pack, with a 50% chance to Ignite: the enemy burns for 20% of the hit each second for 3 seconds (only the strongest burn applies).", mastered: { coefficient: 1.50, flat: 12, cooldown: 850, mana: 7 } },
    plagueNova: { name: "Plague Nova", tags: ["AoE", "Duration", "Chaos", "Spell"], type: "spell", stat: "int", coefficient: .75, flat: 3, cooldown: 1000, mana: 8, target: "aoe", element: "Chaos", weapons: SPELL_FOCI, effects: { poison: { perSecond: .15, duration: 4 } },
        description: "A wave of rot that Poisons the whole pack: every hit adds a Poison stack, 15% of the hit each second for 4 seconds. Stacks without limit.", mastered: { coefficient: 1.55, flat: 10, cooldown: 850, mana: 7 } },
    stormLance: { name: "Storm Lance", tags: ["Lightning", "Spell"], type: "spell", stat: "int", coefficient: .70, flat: 3, cooldown: 850, mana: 6, element: "Lightning", weapons: SPELL_FOCI, effects: { statMore: .03 },
        description: "An Intelligence stacker: a lance of lightning that grows with your mind, dealing 3% more damage per 10 Intelligence.", mastered: { coefficient: 1.55, flat: 8, cooldown: 700, mana: 5 } },
    // Raise Army: its element, targeting, numbers and mechanic come from the chosen minion type (minionTypes, see armySkill).
    raiseArmy: { name: "Raise Army", tags: ["Attack", "Spell", "Minion"], type: "spell", stat: "int", minion: true, coefficient: .80, flat: 3, cooldown: 1000, mana: 0, element: "Physical", weapons: SPELL_FOCI, effects: {},
        description: "Raise an undying army: Gravewake Skeletons, Taerkan Mages or Grimrot Wraiths. Each volley, every minion strikes with its own full hit, so more minions deal more damage. Minions reserve Mana and cost Mana upkeep each second while you fight. All your Spell Damage and other bonuses apply to them.", mastered: { cooldown: 850 } }
};
// ----- Raise Army (Witch minions) -----
// One skill, three kinds of minion, chosen in Town on the Minion Management panel (by the Inventory paperdoll).
// Every use is one volley: one full hit per fighting minion (`bolts`), each dealing MINION_HIT_SHARE of the skill's hit,
// so more minions deal more damage. Minions are immortal and never take hits.
// Reservation: MINION_RESERVE_BASE of maximum Mana plus MINION_RESERVE_EACH per minion, divided by
// (1 + Mana Reservation Efficiency); mastery (level 40) adds MINION_MASTERED_EFFICIENCY. It can never pass 100%, so the
// army you can hold is 10 + 20 × efficiency (see minionCap). With Eldritch Battery the reservation is taken from Energy
// Shield first (it still counts as a share of Mana) and Energy Shield then recharges MINION_ES_RESERVED_RECHARGE as fast.
// Upkeep: each minion costs MINION_UPKEEP Mana every second while you fight (Energy Shield first with Eldritch Battery).
// Minions you can't pay for that second don't strike (see payArmyUpkeep).
// Each minion's hit also adds flat damage equal to its type's manaDamage share of your total maximum Mana; hitMore scales
// that type's hits (more damage).
const MINION_RESERVE_BASE = .50,
    MINION_RESERVE_EACH = .05,
    MINION_MASTERED_EFFICIENCY = .10,
    MINION_ES_RESERVED_RECHARGE = .5,
    MINION_UPKEEP = 2,
    MINION_HIT_SHARE = .1,
    MINION_SHOWN = 12, // most minion figures drawn (the count is still shown in full)
    MINION_ELEMENTS = ["Fire", "Cold", "Lightning"];
const minionTypes = {
    skeletons: { name: "Gravewake Skeletons", short: "Skeletons", element: "Physical", manaDamage: .15, hitMore: 1.15, coefficient: .70, flat: 3, mastered: { coefficient: 1.50, flat: 9 }, effects: { rend: { perStack: .06, max: 5, duration: 4 } },
        text: "Single target: each Skeleton's hit adds a Rend stack (up to 5, 4 seconds): the enemy takes 6% more Physical damage per stack. Each hit adds Physical Damage equal to 15% of your maximum Mana." },
    mages: { name: "Taerkan Mages", short: "Mages", target: "aoe", manaDamage: .10, hitMore: 1.08, coefficient: .64, flat: 3, mastered: { coefficient: 1.36, flat: 9 }, effects: { carryOverkill: true },
        elementEffects: { Fire: { ignite: { chance: .35, perSecond: .30, duration: 3 } }, Cold: { chill: { duration: 3 }, freeze: { chance: .04, duration: 1 } }, Lightning: { shock: { duration: 4 } } },
        text: "Area: bolts of your chosen element strike the whole pack, and damage left over from a killing blow carries into the next pack. Fire Ignites (35% chance, 30% of the hit each second for 3 seconds), Cold Chills and has a 4% chance per Mage to Freeze for 1 second, Lightning Shocks. Each hit adds damage equal to 10% of your maximum Mana." },
    wraiths: { name: "Grimrot Wraiths", short: "Wraiths", element: "Chaos", target: "chain", manaDamage: .10, coefficient: .53, flat: 3, mastered: { coefficient: 1.14, flat: 8 }, effects: { poison: { perSecond: .15, duration: 4 }, wither: { perStack: .05, max: 6, duration: 6 } },
        text: "Chain: each Wraith's hit Poisons (15% of the hit each second for 4 seconds, stacking without limit) and Withers (up to 6 stacks, 6 seconds): the enemy takes 5% more damage per stack. Each hit adds damage equal to 10% of your maximum Mana." }
};
const defaultMinions = () => ({ type: "skeletons", element: "Fire", count: 5, cores: {} });
// The class whose stat a skill uses: its skills are listed first and in its colour.
const skillClass = skill => ({ str: "marauder", dex: "ranger", int: "witch" })[skill.stat];
const recommendedSkill = { marauder: "heavyStrike", witch: "fireball", ranger: "frenzy" };
// Each enemy deals one damage type: physical (reduced by Armour) or fire / cold / lightning / chaos
// (reduced by that Resistance). resPenalty lowers your elemental resistances while fighting in the zone,
// chaosPenalty your Chaos Resistance (maps count as the Wastes, plus their own mods).
// deathXpLoss: dying there (or in a map, which counts as the Wastes) costs that share of the level's experience.
// Zone monsters have ZONE_MONSTER_LIFE times their zone's hp, so fights last a few rounds and stronger
// characters level faster (map monsters too: they start from a level-50 Zone 5 monster). xpRate scales each zone's
// experience (tuned for about 8 hours to level 50); dropRate scales its item drops per kill. Like PoE's acts, zones drop
// gear sparingly, so crafting carries a build through the campaign, and maps are where loot pours (about 3.5x a Wastes
// pack). Drops still rise zone by zone; motes and treasures rise by zone in their own tables.
// Per map kill, MAP_LOOT_MORE raises item drops and MAP_CURRENCY_MORE raises motes, Treasures and gold.
const ZONE_MONSTER_LIFE = 5, MAP_LOOT_MORE = 3, MAP_CURRENCY_MORE = 2.1, MAP_TIER_YIELD = .03;
const zones = {
    beach: { name: "Zone 1: The Beach", min: 1, max: 10, hp: 52, damage: 8, xp: 27, xpRate: .143, dropRate: .05, goldMin: 7, goldMax: 14, resPenalty: 0, enemies: [{ name: "Drowned Ghoul", type: "physical" }, { name: "Salted Skeleton", type: "physical" }, { name: "Corpse Crab", type: "physical" }, { name: "Tidebound Walker", type: "cold" }, { name: "Salt Wraith", type: "cold" }] },
    caves: { name: "Zone 2: The Caves", min: 11, max: 20, hp: 267, damage: 29, xp: 101, xpRate: .354, dropRate: .095, goldMin: 25, goldMax: 48, resPenalty: 0, enemies: [{ name: "Bone Lantern", type: "fire" }, { name: "Cave Wight", type: "cold" }, { name: "Rotting Miner", type: "physical" }, { name: "Mossbone Brute", type: "physical" }, { name: "Blind Burrower", type: "chaos" }] },
    marsh: { name: "Zone 3: The Blighted Marsh", min: 21, max: 30, hp: 518, damage: 78, xp: 255, xpRate: .696, dropRate: .145, goldMin: 58, goldMax: 96, resPenalty: 10, chaosPenalty: 5, deathXpLoss: .05, enemies: [{ name: "Bog Revenant", type: "physical" }, { name: "Plague Toad", type: "chaos" }, { name: "Marsh Hag", type: "lightning" }, { name: "Fen Stalker", type: "physical" }, { name: "Rotting Treant", type: "chaos" }] },
    keep: { name: "Zone 4: The Forsaken Keep", min: 31, max: 40, hp: 1154, damage: 255, xp: 616, xpRate: 1.7, dropRate: .65, goldMin: 144, goldMax: 228, resPenalty: 20, chaosPenalty: 10, deathXpLoss: .05, enemies: [{ name: "Blackguard Shade", type: "chaos" }, { name: "Crypt Knight", type: "physical" }, { name: "Cinder Warlock", type: "fire" }, { name: "Iron Wraith", type: "cold" }, { name: "Hollow Captain", type: "lightning" }] },
    wastes: { name: "Zone 5: The Cinder Wastes", min: 41, max: 50, hp: 2565, damage: 560, xp: 2100, xpRate: 2.58, dropRate: .8, goldMin: 420, goldMax: 648, resPenalty: 25, chaosPenalty: 15, deathXpLoss: .05, enemies: [{ name: "Ashbound Revenant", type: "chaos" }, { name: "Cinder Hound", type: "fire" }, { name: "Charred Knight", type: "physical" }, { name: "Ember Wraith", type: "fire" }, { name: "Smouldering Colossus", type: "physical" }] }
};
// Expedition Map zone cards: a short description of each zone, the loot it's known for, and an enemy to show.
const zoneInfo = {
    beach: { blurb: "The wreck-strewn shore below Tarefall, where the drowned prisoners of Tarno's ships crawl back out of the surf.", loot: "Normal and Magic gear, your first Rares and Uniques, Sublime Motes", enemy: "Drowned Ghoul" },
    caves: { blurb: "Flooded mine tunnels under the cliffs. Something down here keeps the dead miners digging.", loot: "Mostly Rare gear, more Uniques, level 18 bases, Havoc and Augmentation Motes", enemy: "Rotting Miner" },
    marsh: { blurb: "A rotting fen where Taela Grimrot's undead army still wanders. The air itself wears down your resistances.", loot: "Mostly Rare gear, level 28 bases, Twisted Motes", enemy: "Plague Toad" },
    keep: { blurb: "A fallen Tarnoan fortress, held by knights who never stopped standing guard after they died.", loot: "Rare gear, level 40 bases, Uniques of rarer tiers", enemy: "Crypt Knight" },
    wastes: { blurb: "Scorched plains near the Labyrinth's heart, where the Atanhoa's corruption burns hottest.", loot: "Rares that can roll Holy mods, top defence bases, Tier 1 maps from level 48", enemy: "Smouldering Colossus" }
};
// Campaign bosses: each guards the way from its zone to the next (the last one, the Labyrinth) from its own node
// on the Expedition Map, and must be slain before that zone opens. One fights at its level with its zone's
// top-level monster's Life and damage, times BOSS_LIFE and BOSS_DAMAGE (and GATE_LIFE_MORE, GATE_DAMAGE_MORE), and pays out like a Rare pack.
// elements: the damage types it turns between, before every attack or every switchSeconds. lifeMore, damageMore: its own Life and damage multipliers.
const gateBosses = {
    bloatedFisher: { name: "The Bloated Fisher", zone: "beach", next: "caves", level: 11, type: "physical",
        blurb: "A drowned net-man swollen to thrice his size, dragging his catch of corpses up the tideline on rusted hooks." },
    beastbat: { name: "Malformed Beastbat", zone: "caves", next: "marsh", level: 21, type: "cold",
        blurb: "Something in the deep tunnels bred wrong. It hangs from the ceiling of the last mine shaft, frost on its torn wings." },
    grimrotsGasp: { name: "Grimrot's Gasp", zone: "marsh", next: "keep", level: 31, type: "chaos", lifeMore: .7, damageMore: .75,
        blurb: "The last breath of Taela Grimrot's army, grown into a wraith the size of a house. The fen dies wherever it drifts." },
    hank: { name: "Hank, the Prisoner", zone: "keep", next: "wastes", level: 41, type: "physical", elements: ["physical", "lightning"],
        blurb: "A giant convict the Keep could never kill, so it chained him. He swings a burning axe, and storms crackle in his chains." },
    labyrinthSentinel: { name: "Labyrinth Sentinel", zone: "wastes", next: "labyrinth", level: 50, type: "fire", elements: ["fire", "cold", "lightning"], switchSeconds: 3,
        blurb: "An Atanho carved in black stone at the Labyrinth's gate, one great eye and a glaive. Its light turns from fire to frost to storm." }
};
// The Expedition Map (Town): icons/world-map.webp in 3600×2400 units. Points are where each label sits; its dot
// is drawn just above. pulses are the corruption sources: x, y, radius, colour, seconds per pulse, delay.
const WORLD_MAP = {
    width: 3600, height: 2400, image: "icons/world-map.webp",
    zones: { beach: [1900, 1322], caves: [2277, 1214], marsh: [2552, 1389], keep: [2850, 1160], wastes: [2660, 836] },
    labyrinth: [2781, 560], tarefall: [2133, 1502], yarged: [1271, 1549], training: [2290, 1630],
    // Campaign boss skulls (their centre) where halfway along the road would sit under a label; the road bends through them.
    gates: { bloatedFisher: [2035, 1135], beastbat: [2470, 1112], grimrotsGasp: [2575, 1207] },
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
const skillRenames = { lightningSpear: "tornadoShot" };
// About 1 Reflected Mote per this many Sublime Motes, in every zone.
const TRANSMUTES_PER_MIRROR = 28019.52;
const currencyDropRates = {
    // Motes are scarce in the first two zones and grow more common zone by zone.
    transmute: { beach: .00945659, caves: .01681171, marsh: .03432391, keep: .11207808, wastes: .12608784 },
    chaos: { beach: .00262683, caves: .00630439, marsh: .0159361, keep: .05954148, wastes: .0700488 },
    exalted: { beach: .00105073, caves: .00280195, marsh: .0067422, keep: .02801952, wastes: .0350244 },
    twisting: { beach: .00078805, caves: .00210146, marsh: .00551634, keep: .02101464, wastes: .0262683 },
    // Rarer than Twisting, commoner than Divine: 15% of the Twisting rate (about 1 in 265 kills in Zone 5). Not in the Beach.
    annulment: { beach: 0, caves: .00030208, marsh: .00079297, keep: .00302085, wastes: .00377607 },
    // Very rare, from the Marsh on: about 1 in 1,860 kills in the Keep and Wastes.
    divine: { beach: 0, caves: 0, marsh: .00018797, keep: .00053704, wastes: .00053704 },
    // As rare as a Holy Mote.
    sacred: { beach: 0, caves: 0, marsh: .00018797, keep: .00053704, wastes: .00053704 },
    // A little rarer than a Holy Mote: about 1 in 2,380 kills in the Keep and Wastes.
    dominance: { beach: 0, caves: 0, marsh: .00014685, keep: .00041957, wastes: .00041957 }
};
// Light and Bound Motes sit between Sublime (the commonest) and Havoc; Null sits between Havoc and Augmentation.
const zoneRates = (from, share) => Object.fromEntries(Object.entries(from).map(([zone, rate]) => [zone, rate * share]));
currencyDropRates.alteration = zoneRates(currencyDropRates.transmute, .8);
currencyDropRates.binding = zoneRates(currencyDropRates.transmute, .65);
currencyDropRates.scouring = zoneRates(currencyDropRates.chaos, .7);
// Extremely rare: 1 per TRANSMUTES_PER_MIRROR transmutes, about 1 in 222,000 kills in Zone 5 (before Quantity, find and Rarity bonuses).
currencyDropRates.mirror = zoneRates(currencyDropRates.transmute, 1 / TRANSMUTES_PER_MIRROR);
const currencyNames = { transmute: "Sublime Mote", alteration: "Light Mote", binding: "Bound Mote", scouring: "Null Mote", chaos: "Havoc Mote", exalted: "Augmentation Mote", twisting: "Twisted Mote", annulment: "Void Mote", divine: "Holy Mote", sacred: "Ascendant Mote", dominance: "Transcendent Mote", mirror: "Reflected Mote" };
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
    preservedRelicCase: { name: "Preserved Relic Case", flavor: "A box specially made to handle precious cargo. Grants a random uncommon Unique.", rate: .000048, uniqueTiers: [3, 6], tierWeights: { 6: 8, 5: 10, 4: 11, 3: 10 } },
    wealthyTarnoansCoinbag: { name: "Wealthy Tarnoan's Coinbag", flavor: "A very fat coinbag.", rate: .00006, gold: [750000, 1000000] },
    nobleTarnoansPurse: { name: "Noble Tarnoan's Purse", flavor: "A shoulderbag for coin. Lucky you.", rate: .00002, rarity: .5, gold: [1500000, 2000000] },
    motehoard: { name: "Motehoard", flavor: "Grants 10 of a random Mote.", rate: .00001, rarity: .5, motes: 10 },
    spoiledDelversHoard: { name: "Spoiled Delver's Hoard", flavor: "A rotted satchel of Labyrinth Tomes. Grants 2 random Tomes, mostly Tattered.", rate: .000057, maps: true, tomes: [2, .02, .15] },
    intactDelversHoard: { name: "Intact Delver's Hoard", flavor: "A delver's satchel, still dry. Grants 4 random Tomes, often Prime.", rate: .000038, maps: true, tomes: [4, .08, .4] },
    immaculateDelversHoard: { name: "Immaculate Delver's Hoard", flavor: "A sealed scholar's chest. Grants 8 random Tomes, never Tattered.", rate: .000019, maps: true, tomes: [8, .25, 1] },
    masterpieceLockbox: { name: "Masterpiece Lockbox", flavor: "A beautifully crafted lockbox that has somehow survived the Gravewake wastes. Grants a random rare Unique.", rate: .000008, rarity: .5, uniqueTiers: [0, 2], tierWeights: { 2: 2.5, 1: 3, 0: 2.5 } },
    // Never drops (rate 0): RELIC_SHARDS_PER_CASE Relic Shards, from Uniques Rajan breaks down, fuse into one.
    mendedRelicCase: { name: "Mended Relic Case", flavor: "Relic Shards fused back into a case. Grants a random Unique of Tier 2 or better.", rate: 0, uniqueTiers: [0, 2], tierWeights: { 2: 6, 1: 3, 0: 1 } }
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
    MAP_TIER_POWER = .15, // monsters get +15% life per tier above 1 (Tier 1 = a level-50 Zone 5 monster)
    MAP_TIER_DAMAGE = .07, // ...and +7% damage per tier above 1
    MAP_TIER_QUANTITY = 4, // base Item Quantity % per map tier, before map mods
    MAP_TIER_RARITY = 6, // base Item Rarity % per map tier, before map mods
    MAP_DROP_CHANCE = .006, // per kill inside a map, × item quantity (plus one reward map per completed map)
    OPEN_WORLD_MAP_CHANCE = .012, // per kill in Zone 5 from MAP_DROP_LEVEL (always Tier 1)
    BOSS_KEY_CHANCE = .004, // per kill inside a map (1 in 250, between Exalted and Divine), × item quantity
    BOSS_LIFE = 7.8, // every boss: map, Depths, unique map finales, campaign gates and the Training Grounds
    BOSS_DAMAGE = 1.32,
    MAP_BASE_LIFE = 1.5, // every map monster, Tier 1 up: the Labyrinth's entry gear check
    MAP_BASE_DAMAGE = 1.15,
    MAP_BOSS_LIFE_MORE = 2, // Labyrinth bosses on top of BOSS_LIFE: a gear check before each new tier
    MAP_BOSS_DAMAGE_MORE = 1.25,
    GATE_LIFE_MORE = 3, // campaign gate bosses (gateBosses) on top of BOSS_LIFE: a gear check before each new zone.
    // The Labyrinth Sentinel comes out at a Tier 1 Labyrinth boss's Life and about three quarters of its damage.
    GATE_DAMAGE_MORE = 1.2,
    UNIQUE_MAP_CHANCE = .03, // chance that a map dropped by a map monster is a unique map instead
    UNIQUE_MAP_QUANTITY = 50, // every unique map's Item Quantity %, in place of the tier base and mods
    UNIQUE_MAP_RARITY = 100, // every unique map's Item Rarity %
    ELDERSQUID_MAX_UNIQUE_TIER = 6; // The Eldersquid's uniques skip the commonest tiers (7–9)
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
// side: prefix or suffix (a map holds up to 3 of each). tiers: value range for Lesser / Greater / Exalted.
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
    playerSpeed: { side: "suffix", text: mod => `Players have ${mod.value}% less Attack and Cast Speed`, tiers: [[5, 8], [10, 13], [15, 20]], quantity: [5, 8, 12], rarity: [7, 12, 18] }
};
// Unique maps: a fixed name, biome and tier, no random mods (so no crafting), UNIQUE_MAP_QUANTITY and
// UNIQUE_MAP_RARITY, and an effect read with uniqueMapEffect(). text: the lines shown on the map.
const uniqueMapDefs = {
    tarnansFolly: { name: "Tarnan's Folly", biome: "coast", tier: 5, effect: { itemsToGold: true },
        text: ["All item drops are converted to Gold"] },
    dwellersDepths: { name: "Dweller's Depths", biome: "caverns", tier: 4, effect: { monsterPower: 1.25, eldersquid: { name: "The Eldersquid", type: "chaos" } },
        text: ["Ends with The Eldersquid, a more powerful boss dealing Chaos damage who drops 2 Uniques of higher rarity", "Monsters are 25% more powerful"] },
    forgottenParadise: { name: "Forgotten Paradise", biome: "coast", tier: 10, effect: { uniqueChance: 3, tier0Weight: 1.5 },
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
        text: ["All items found are Corrupted, but roll with at least 4 Augmented mods"] },
    floodedRoyalCemetery: { name: "Flooded Royal Cemetery", biome: "marsh", tier: 7, effect: { bossKeyChance: 2, bossKeyMinMods: 5, currencyFind: .5, monsterDamage: 1.5, monsterLife: 1.25 },
        text: ["Difficult Boss Keys are more likely, and have at least 5 mods", "Currency found is 100% rarer", "Monsters deal 50% more damage", "Monsters have 25% increased Maximum Life"] }
};
// Carlisle and Genevieve's Map Juicing is retired (Labyrinth Tomes replace it): saves with juiced maps get their gold back.
const RETIRED_JUICE_GOLD = { rareMonsters: 750000, uniqueTier3: 1000000, uniqueTier2: 1500000, uniqueTier1: 2000000, goldForUniques: 500000, currency: 750000, rarity: 750000, bossKeys: 1000000 };
// ---------------------------------------------------------------------------------------------
// Passive webs (the Atanhoa Web): one per class.
//
// Layout:
//   - You start at your class's Heart in the middle. A node can be taken only if it touches the Heart
//     or a node you already hold, so the web is walked outward one point at a time. Every node costs 1.
//   - Five regions fan out from the Heart, one build profile each. A region is a road of 11 nodes:
//     small nodes, named Notables, and a Keystone at the far end. A short spur branches off the
//     region's first Notable.
//   - Roads link neighbouring regions three times (near the Heart, in the middle, and near the edge).
//     They carry the class's defences, so every build can pick some up on the way.
//   - You can hold at most MAX_KEYSTONES Keystones; they open one at a time at KEYSTONE_LEVELS (see keystoneLimit).
//   - Power spikes stay dormant until a character level (PASSIVE_STAT_LEVELS): the node can be taken
//     earlier (it may sit on the way to others), but that stat counts only from that level on.
//   - `stats` use the stat names in passiveStatLabels below. A node without a `title` is named after
//     its first stat. Node keys are built from the class prefix, region key and position
//     (see buildPassiveWeb in js/stats.js), except Notables and Keystones, which have their own.
// ---------------------------------------------------------------------------------------------
const MAX_KEYSTONES = 3,
    KEYSTONE_LEVELS = [30, 40, 50], // character level that opens the 1st, 2nd and 3rd Keystone
    PASSIVE_STAT_LEVELS = { dualWield: { marauder: 13, witch: 13, ranger: 8 }, maxRes: { marauder: 30, witch: 30, ranger: 30 } },
    MILESTONE_EVERY = 10, // character levels per Milestone...
    MILESTONE_BONUS = .10, // ...each giving 10% increased maximum Life, maximum Energy Shield and Damage...
    MILESTONE_POINTS = 2, // ...and this many extra passive points
    // Infinite Tier (after the Tier 10 boss): Tier 10 maps opened with it on count packs slain toward ranks.
    INFINITE_KILLS_PER_RANK = 500, // about 5 Tier 10 maps
    INFINITE_RANK_MORE = .05, // each rank: 5% more Life, ES, Armour, Evasion and Damage (additive across ranks)
    INFINITE_RANK_YIELD = 1, // ...and +1% Item Quantity and Rarity in Infinite maps
    INFINITE_REWARD_EVERY = 10, // ranks per Infinite reward (see grantInfiniteReward)
    INFINITE_REWARD_MAPS = 5, // Tier 10 maps in every Infinite reward
    INFINITE_ENEMY_EXPONENT = .7; // Infinite monsters get your rank multiplier to this power, so they fall further behind
// regions: listed clockwise from the top. path: the region's 11 nodes from the Heart outward.
// spur: 2 nodes branching off the path's first Notable. glow: the stat colours (WEB_FAMILY_COLOURS) of the
// region's shimmer on the web's backdrop. roads: the stats on the links between
// neighbouring regions; inner (1 node, alternating between the two entries), middle and outer (2 nodes each).
const passiveTrees = {
    marauder: {
        prefix: "mar", heart: "Marauder's Heart",
        roads: { inner: [{ str: 5 }, { life: 20, armour: 25 }], middle: [{ life: 40 }, { armourPct: .06 }], outer: [{ lifePct: .06 }, { elementalRes: 6 }] },
        regions: [
            { key: "ravager", title: "Ravager", text: "Two-handed Physical hits", glow: ["physical"], path: [
                { stats: { physical: .10 } }, { stats: { str: 4 } },
                { key: "mar_titansGrip", title: "Titan's Grip", stats: { twoHandDamage: .20, physical: .10, crit: 1, leech: .006 } },
                { stats: { physical: .10 } }, { stats: { twoHandDamage: .08 } },
                { key: "mar_boneBreaker", title: "Bone Breaker", stats: { crit: 3, critMulti: .20 } },
                { stats: { str: 4 } }, { stats: { physical: .10 } },
                { key: "mar_crushingBlows", title: "Crushing Blows", stats: { physical: .30, twoHandDamage: .20 } },
                { stats: { twoHandDamage: .08 } },
                { key: "mar_juggernaut", title: "Folk Hero", keystone: true, stats: { physical: .10, damageReduction: .12, doubleStrike: .50 } }],
              spur: [{ stats: { life: 25 } }, { key: "mar_bruteForce", title: "Brute Force", stats: { str: 6, life: 40 } }] },
            { key: "berserker", title: "Berserker", text: "Dual wielding, speed and Leech", glow: ["speed", "life"], path: [
                { stats: { oneHandDamage: .08 } },
                { key: "mar_dualWield", title: "Dual Wield Training", stats: { dualWield: 1 } },
                { stats: { dualWieldSpeed: .04 } }, { stats: { physical: .06 } },
                { key: "mar_twinFury", title: "Twin Fury", stats: { dualWieldSpeed: .10, oneHandDamage: .10 } },
                { stats: { leech: .004 } }, { stats: { dualWieldSpeed: .04 } },
                { key: "mar_bloodlust", title: "Bloodlust", stats: { leech: .006, oneHandDamage: .18, lifeOnKillPct: .01 } },
                { stats: { physical: .06 } }, { stats: { attackSpeed: .04 } },
                { key: "mar_rampage", title: "Rampage", keystone: true, stats: { attackSpeedMore: .10, armourPct: -.25 } }],
              spur: [{ stats: { attackSpeed: .03 } }, { key: "mar_endlessFury", title: "Endless Fury", stats: { attackSpeed: .07, regen: 4 } }] },
            { key: "tribalist", title: "Tribalist", text: "Fire and Cold melee", glow: ["fire", "cold"], path: [
                { stats: { elemental: .06 } }, { stats: { fire: .08 } },
                { key: "mar_burningBlood", title: "Burning Blood", stats: { fire: .15, regen: 6 } },
                { stats: { cold: .08 } }, { stats: { elemental: .06 } },
                { key: "mar_glacialCore", title: "Glacial Core", stats: { cold: .15, elemental: .08 } },
                { stats: { str: 4 } }, { stats: { elemental: .06 } },
                { key: "mar_executioner", title: "Executioner", stats: { elemental: .18, executeDamage: .15 } },
                { stats: { elemental: .06 } },
                { key: "mar_tribalFury", title: "Tribal Fury", keystone: true, stats: { tribalFury: .20, lifePct: -.10 } }],
              spur: [{ stats: { life: 25 } }, { key: "mar_warpaint", title: "Warpaint", stats: { life: 40, elementalRes: 6, chargeDuration: .10 } }] },
            { key: "bastion", title: "Bastion", text: "Shield, Block and one-handed weapons", glow: ["armour"], path: [
                { stats: { block: 2 } }, { stats: { oneHandDamage: .08 } },
                { key: "mar_shieldTraining", title: "Shield Training", stats: { block: 6, chargeDuration: .10 } },
                { stats: { armourPct: .06 } }, { stats: { oneHandDamage: .08 } },
                { key: "mar_shieldWall", title: "Shield Wall", stats: { block: 6, armourPct: .12 } },
                { stats: { life: 30 } }, { stats: { physical: .12 } },
                { key: "mar_shieldMastery", title: "Shield Mastery", stats: { block: 7, regenPct: .004, oneHandDamage: .10 } },
                { stats: { block: 2 } },
                { key: "mar_ironBulwark", title: "Iron Bulwark", keystone: true, stats: { blockToArmour: 100 } }],
              spur: [{ stats: { armourPct: .06 } }, { key: "mar_bulwark", title: "Bulwark", stats: { armourPct: .10, regenPct: .002 } }] },
            { key: "juggernaut", title: "Juggernaut", text: "Life, Armour and Resistances", glow: ["life", "armour"], path: [
                { stats: { life: 30 } }, { stats: { armourPct: .06 } },
                { key: "mar_thickSkin", title: "Thick Skin", stats: { lifePct: .06, elementalRes: 4 } },
                { stats: { life: 35 } }, { stats: { armourPct: .06 } },
                { key: "mar_graniteFlesh", title: "Granite Flesh", stats: { life: 80, armourPct: .12 } },
                { stats: { lifePct: .03 } }, { stats: { chaosRes: 6 } },
                { key: "mar_stoneSkin", title: "Stone Skin", stats: { damageReduction: .12, regenPct: .002, chargeDuration: .10 } },
                { stats: { armourPct: .06 } },
                { key: "mar_unbreakable", title: "Unbreakable", keystone: true, stats: { armourVsElemental: .40 } }],
              spur: [{ stats: { chaosRes: 6 } }, { key: "mar_purityOfIron", title: "Purity of Iron", stats: { maxRes: 1, chaosRes: 8 } }] }
        ]
    },
    ranger: {
        prefix: "ran", heart: "Ranger's Heart",
        roads: { inner: [{ dex: 5 }, { life: 15, evasion: 40 }], middle: [{ life: 30 }, { evasionPct: .06 }], outer: [{ lifePct: .05 }, { elementalRes: 8 }] },
        regions: [
            { key: "sharpshooter", title: "Sharpshooter", text: "Bows", glow: ["physical", "speed"], path: [
                { stats: { bowDamage: .08 } }, { stats: { dex: 4 } },
                { key: "ran_archery", title: "Archery", stats: { bowDamage: .18, attackSpeed: .05, leech: .005 } },
                { stats: { physical: .10 } }, { stats: { bowDamage: .08 } },
                { key: "ran_steadyAim", title: "Steady Aim", stats: { bowDamage: .12, crit: 1, leech: .005 } },
                { stats: { attackSpeed: .05 } }, { stats: { bowDamage: .08 } },
                { key: "ran_piercingShots", title: "Piercing Shots", stats: { bowDamage: .18, physical: .15 } },
                { stats: { attackSpeed: .05 } },
                { key: "ran_barrage", title: "Barrage", keystone: true, stats: { doubleStrike: .25 } }],
              spur: [{ stats: { damage: 3 } }, { key: "ran_sharpenedTips", title: "Sharpened Tips", stats: { damage: 6, dex: 4 } }] },
            { key: "assassin", title: "Assassin", text: "Critical strikes", glow: ["crit"], path: [
                { stats: { crit: 2 } }, { stats: { critMulti: .10 } },
                { key: "ran_eagleEye", title: "Eagle Eye", stats: { critMulti: .25, crit: 2 } },
                { stats: { dex: 4 } }, { stats: { crit: 2 } },
                { key: "ran_precision", title: "Precision", stats: { crit: 4, chargeDuration: .10 } },
                { stats: { critMulti: .10 } }, { stats: { physical: .10 } },
                { key: "ran_killerInstinct", title: "Killer Instinct", stats: { crit: 4, critMulti: .20 } },
                { stats: { crit: 2 } },
                { key: "ran_deadeye", title: "Deadeye", keystone: true, stats: { luckyCrit: 1, noLeech: 1 } }],
              spur: [{ stats: { leech: .004 } }, { key: "ran_assassinsMark", title: "Assassin's Mark", stats: { critMulti: .10, leechIncreased: .10, chargeDuration: .10 } }] },
            { key: "stormfang", title: "Stormfang", text: "Lightning and Chaos (Poison)", glow: ["lightning", "chaos"], path: [
                { stats: { lightning: .08 } }, { stats: { chaos: .08 } },
                { key: "ran_stormArrows", title: "Storm Arrows", stats: { lightning: .22 } },
                { stats: { dex: 4 } }, { stats: { chaos: .08 } },
                { key: "ran_venomCraft", title: "Venom Craft", stats: { chaos: .25, chaosRes: 8 } },
                { stats: { lightning: .08 } }, { stats: { attackSpeed: .05 } },
                { key: "ran_toxicTips", title: "Toxic Tips", stats: { lightning: .18, chaos: .18 } },
                { stats: { chaos: .08 } },
                { key: "ran_plaguewind", title: "Plaguewind", keystone: true, stats: { lightning: .20, chaos: .20, physical: -.15 } }],
              spur: [{ stats: { chaosRes: 6 } }, { key: "ran_survivalist", title: "Survivalist", stats: { life: 35, chaosRes: 8, leechIncreased: .06, maxRes: 1 } }] },
            { key: "shadow", title: "Shadow", text: "Evasion", glow: ["evasion"], path: [
                { stats: { evasionPct: .06 } }, { stats: { evasion: 40 } },
                { key: "ran_evasion", title: "Fleet Foot", stats: { evasionPct: .15, life: 20 } },
                { stats: { evasionPct: .06 } }, { stats: { life: 25 } },
                { key: "ran_phantom", title: "Phantom", stats: { evasionPct: .18, regen: 4 } },
                { stats: { evasionPct: .06 } }, { stats: { lifePct: .03 } },
                { key: "ran_untouchable", title: "Untouchable", stats: { evasionPct: .15, life: 50 } },
                { stats: { evasionPct: .06 } },
                { key: "ran_acrobatics", title: "Acrobatics", keystone: true, stats: { maxEvade: 10, noArmour: 1 } }],
              spur: [{ stats: { life: 25 } }, { key: "ran_tempered", title: "Tempered", stats: { lifePct: .05, elementalRes: 5, maxRes: 1 } }] },
            { key: "bladeDancer", title: "Blade Dancer", text: "Dual wielding one-handed weapons", glow: ["speed", "physical"], path: [
                { stats: { oneHandDamage: .08 } },
                { key: "ran_adrenalineRush", title: "Adrenaline Rush", stats: { attackSpeed: .08, lifeOnKillPct: .01 } },
                { stats: { dualWieldSpeed: .04 } }, { stats: { oneHandDamage: .08 } },
                { key: "ran_flurry", title: "Flurry", stats: { dualWieldSpeed: .10, oneHandDamage: .10, leech: .005 } },
                { stats: { leech: .004 } }, { stats: { oneHandDamage: .08 } },
                { key: "ran_bladeDancer", title: "Blade Dancer", stats: { oneHandDamage: .12, evasionPct: .08, block: 3 } },
                { stats: { dualWieldSpeed: .04 } }, { stats: { crit: 1 } },
                { key: "ran_momentum", title: "Whirling Death", keystone: true, stats: { oneHandDamage: .30, dualWieldSpeed: .15 } }],
              spur: [{ stats: { attackSpeed: .05 } }, { key: "ran_twinBlades", title: "Twin Blades", stats: { dualWield: 1 } }] }
        ]
    },
    witch: {
        prefix: "wit", heart: "Witch's Heart",
        roads: { inner: [{ int: 5 }, { energyShield: 25, chaosRes: 2 }], middle: [{ life: 30 }, { energyShield: 40, chaosRes: 3 }], outer: [{ energyShieldPct: .04 }, { elementalRes: 8 }] },
        regions: [
            { key: "elementalist", title: "Elementalist", text: "Fire, Cold and Lightning spells", glow: ["fire", "cold", "lightning"], path: [
                { stats: { elemental: .06 } }, { stats: { spellDamage: 2 } },
                { key: "wit_attunement", title: "Elemental Attunement", stats: { elemental: .12, spellDamage: 2 } },
                { stats: { fire: .08, cold: .08, lightning: .08 } }, { stats: { elemental: .06 } },
                { key: "wit_elementalMastery", title: "Elemental Mastery", stats: { elemental: .18 } },
                { stats: { spellDamage: 3 } }, { stats: { elemental: .06 } },
                { key: "wit_elementalOverload", title: "Elemental Overload", stats: { elemental: .12, spellCrit: 3, critMulti: .10 } },
                { stats: { spell: .08 } },
                { key: "wit_glassCannon", title: "Glass Cannon", keystone: true, stats: { spellCritDouble: 1, lessLifeEs: .15 } }],
              spur: [{ stats: { fire: .08 } }, { key: "wit_kindling", title: "Kindling", stats: { fire: .12, cold: .12, castSpeed: .02 } }] },
            { key: "arcanist", title: "Arcanist", text: "Spell critical strikes and Cast Speed", glow: ["crit", "spell"], path: [
                { stats: { spellCrit: 2 } }, { stats: { castSpeed: .05 } },
                { key: "wit_searingInsight", title: "Searing Insight", stats: { spellCrit: 4, spell: .05 } },
                { stats: { critMulti: .12 } }, { stats: { spellDamage: 3 } },
                { key: "wit_channeling", title: "Channeling", stats: { castSpeed: .08, int: 6, chargeDuration: .10 } },
                { stats: { spellCrit: 2 } }, { stats: { spell: .08 } },
                { key: "wit_resonance", title: "Resonance", stats: { spellCrit: 4, critMulti: .25 } },
                { stats: { castSpeed: .05 } },
                { key: "wit_echoing", title: "Echoing Incantation", keystone: true, stats: { doubleCast: .25 } }],
              spur: [{ stats: { spellDamage: 2 } }, { key: "wit_twinConduits", title: "Twin Conduits", stats: { dualWield: 1, castSpeed: .03 } }] },
            { key: "wellspring", title: "Wellspring", text: "Mana and raw Spell Damage", glow: ["mana", "spell"], path: [
                { stats: { manaPct: .05 } }, { stats: { spell: .05 } },
                { key: "wit_arcanePotency", title: "Arcane Potency", stats: { spellDamage: 7, int: 4 } },
                { stats: { manaRegen: 1, castSpeed: .03 } }, { stats: { spell: .05 } },
                { key: "wit_archmagesWill", title: "Archmage's Will", stats: { spell: .15 } },
                { stats: { manaPct: .05 } }, { stats: { spellDamage: 3 } },
                { key: "wit_deepWell", title: "Deep Well", stats: { manaPct: .10, spell: .10, chargeDuration: .10 } },
                { stats: { manaPct: .05 } },
                { key: "wit_mindOverMatter", title: "Mind Over Matter", keystone: true, stats: { manaShield: .40, manaPct: .20 } }],
              spur: [{ stats: { mana: 15 } }, { key: "wit_arcaneTorrent", title: "Arcane Torrent", stats: { spellDamage: 6, manaOnKillPct: .02 } }] },
            { key: "aegis", title: "Aegis", text: "Energy Shield", glow: ["es"], path: [
                { stats: { energyShield: 40 } }, { stats: { energyShieldPct: .05 } },
                { key: "wit_wardingSigils", title: "Warding Sigils", stats: { energyShield: 80, elementalRes: 6, life: 15, chaosRes: 6 } },
                { stats: { energyShield: 50 } }, { stats: { energyShieldPct: .05 } },
                { key: "wit_etherealBarrier", title: "Ethereal Barrier", stats: { energyShieldPct: .12, life: 25, chaosRes: 5 } },
                { stats: { energyShield: 60 } }, { stats: { energyShieldPct: .05 } },
                { key: "wit_archonsAegis", title: "Archon's Aegis", stats: { energyShield: 100, energyShieldPct: .10, chaosRes: 8 } },
                { stats: { energyShieldPct: .05 } },
                { key: "wit_chaosInoculation", title: "Chaos Inoculation", keystone: true, stats: { chaosInoculation: 1 } }],
              spur: [{ stats: { life: 10 } }, { key: "wit_astralFortitude", title: "Astral Fortitude", stats: { lifePct: .06, chaosRes: 8 } }] },
            { key: "occultist", title: "Occultist", text: "Chaos spells and Energy Shield Leech", glow: ["chaos", "es"], path: [
                { stats: { chaos: .08 } }, { stats: { chaosRes: 5 } },
                { key: "wit_witheringTouch", title: "Withering Touch", stats: { chaos: .18, chaosRes: 6 } },
                { stats: { spellDamage: 3 } }, { stats: { chaos: .08 } },
                { key: "wit_soulSiphon", title: "Void Siphon", stats: { chaos: .12, manaOnKillPct: .02, esLeech: .005 } },
                { stats: { chaosAsRandom: .05 } }, { stats: { chaos: .08 } },
                { key: "wit_clarity", title: "Entropy Barrier", stats: { chaosAsRandom: .15, elementalRes: 6 } },
                { stats: { spell: .08 } },
                { key: "wit_voidPact", title: "Void Pact", keystone: true, stats: { chaos: .25, esLeech: .01, lifePct: -.10 } }],
              spur: [{ stats: { energyShield: 40 } }, { key: "wit_purityOfElements", title: "Purity of Elements", stats: { maxRes: 2, elementalRes: 5 } }] }
        ]
    }
};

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
    damageReduction: { kind: "pct", label: "Take {u}% less damage" },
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
    oneHandDamage: { kind: "pct", label: "{v}% Damage with one-handed weapons" },
    bowDamage: { kind: "pct", label: "{v}% Damage with bows" },
    executeDamage: { kind: "pct", label: "{v}% Damage against enemies below 35% life" },
    lowLifeDamage: { kind: "pct", label: "{v}% Damage while you are below 50% life" },
    lifeOnKillPct: { kind: "pct", label: "Recover {u}% of maximum Life on kill" },
    regenPct: { kind: "pct", label: "{v}% of maximum Life regenerated per second" },
    manaOnKillPct: { kind: "pct", label: "Recover {u}% of maximum Mana on kill" },
    leech: { kind: "pct", label: "{u}% of hit damage leeched as Life" },
    esLeech: { kind: "pct", label: "{u}% of hit damage leeched as Energy Shield" },
    leechIncreased: { kind: "pct", label: "{v}% increased Leech (Life and Energy Shield)" },
    manaCostReduction: { kind: "pct", label: "{u}% reduced Mana costs" },
    armourVsElemental: { kind: "pct", label: "Armour also reduces Fire, Cold & Lightning hits at {u}% effectiveness" },
    blockToArmour: { kind: "num", label: "You can no longer block; gain {u} Armour per 1% Block Chance you have" },
    doubleCast: { kind: "pct", label: "Spells have a {u}% chance to cast a second time for free" },
    doubleStrike: { kind: "pct", label: "Attacks have a {u}% chance to hit a second time" },
    manaShield: { kind: "pct", label: "{u}% of damage taken is drained from Mana before Life" },
    nonCritPenalty: { kind: "pct", label: "Non-critical hits deal {u}% less damage" },
    // Keystone rules (2026-11-04 rework): broad power for every build of the class, with a real cost.
    attackSpeedMore: { kind: "pct", label: "{u}% more Attack Speed" },
    tribalFury: { kind: "pct", label: "Hits have a {u}% chance to Ignite (20% of the hit per second for 3 seconds) and a {u}% chance to Chill" },
    luckyCrit: { kind: "flag", label: "Your Critical Strike Chance is Lucky (rolled twice, the better result kept)" },
    noLeech: { kind: "flag", label: "You can't Leech" },
    maxEvade: { kind: "num", label: "{v}% to maximum chance to Evade" },
    noArmour: { kind: "flag", label: "You have no Armour" },
    spellCritDouble: { kind: "flag", label: "Your Critical Strike Chance with Spells is doubled" },
    lessLifeEs: { kind: "pct", label: "{u}% less maximum Life and Energy Shield" },
    chaosInoculation: { kind: "flag", label: "Maximum Life becomes 1. You are immune to Chaos damage, and your Energy Shield recharge isn't stopped by Chaos hits" }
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
    STUN_IMMUNITY = 6, // seconds after a Stun wears off before the enemy can be Stunned again
    BOSS_STUN_IMMUNITY = 10; // bosses also shrug off Stuns in half the time
// Each Path: home stats, then avenues in screen order (left to right). Node keys: home brl_<path>, pathing
// brl_<path>_<avenue>1/2, end node its own key (some keep an older Brilliance key the code already reads).
const brilliancePaths = {
    marauder: [
        { key: "slayer", title: "Slayer", text: "Attack speed brutality and Leech, at the cost of endgame defensive layers.", home: { attackSpeed: .03, leech: .002 }, avenues: [
            { key: "crimsonPact", title: "Crimson Pact", path: [{ leech: .002, physical: .02 }, { leech: .002, attackSpeed: .02 }], end: { key: "brl_crimsonPact", text: "Life Leech is instant. Life Leech from Hits is {more}% more.", downside: "You have no Life Regeneration.", values: { more: [100] } } },
            { key: "headlong", title: "Headlong", path: [{ attackSpeed: .02, physical: .02 }, { attackSpeed: .02, dualWieldSpeed: .02 }], end: { key: "brl_headlong", text: "Increases to Attack Speed also apply to Physical Damage at {share}% of their value.", downside: "Armour from your gear is halved.", values: { share: [50] } } },
            { key: "heaveTheEarth", title: "Heave the Earth", path: [{ twoHandDamage: .02, str: 5 }, { dualWieldSpeed: .02, physical: .02 }], end: { key: "brl_heaveTheEarth", text: "You can dual wield Two-Handed weapons (needs Dual Wield Training).", downside: "{speed}% reduced Attack Speed.", values: { speed: [15] } } },
            { key: "bloodbath", title: "Bloodbath", path: [{ physical: .02, lifeOnKillPct: .005 }, { attackSpeed: .02, executeDamage: .02 }], end: { key: "brl_bloodbath", text: "Overkill damage from your Attacks carries into the next pack.", downside: "You cannot Block.", values: {} } },
            { key: "bloodPrice", title: "Blood Price", path: [{ lifePct: .01, physical: .02 }, { lifePct: .01, attackSpeed: .02 }], end: { key: "brl_bloodPrice", stacker: "life", text: "Attacks deal more damage the more maximum Life you have: {k}% more × √(maximum Life ÷ {unit}).", downside: "You can't gain Endurance Charges.", values: { k: [25], unit: [4000] } } }] },
        { key: "titan", title: "Titan", text: "An unmovable wall, at the cost of core endgame damage scaling.", home: { armourPct: .05, lifePct: .03 }, avenues: [
            { key: "bedrock", title: "Bedrock", path: [{ armourPct: .03, lifePct: .01 }, { armourPct: .03, chaosRes: 2 }], end: { key: "brl_unbreakable", text: "Armour from your Body Armour is doubled. You take {less}% less damage from Hits.", downside: "Your Critical Strike Chance is halved.", values: { less: [10] } } },
            { key: "poisebreaker", title: "Poisebreaker", path: [{ armourPct: .02, lifePct: .02 }, { lifePct: .02, physical: .02 }], end: { key: "brl_poisebreaker", text: `Hits have a {chance}% chance to Stun for {seconds} seconds: the enemy can't attack. Enemies are immune to Stun for ${STUN_IMMUNITY}s after one ends; bosses for ${BOSS_STUN_IMMUNITY}s, and Stuns on them last half as long.`, downside: "{slow}% less Attack Speed.", values: { chance: [50], seconds: [2], slow: [10] } } },
            { key: "livingFortress", title: "Living Fortress", path: [{ block: 1, armourPct: .02 }, { block: 1, regenPct: .001 }], end: { key: "brl_livingFortress", text: "+{max}% to maximum Block Chance. Each 1% Block Chance also grants {armour}% increased Armour.", downside: "Increases to Physical Damage are {cut}% less effective.", values: { max: [5], armour: [2], cut: [25] } } },
            { key: "immovable", title: "Immovable", path: [{ armourPct: .02, lifePct: .02 }, { elementalRes: 1, armourPct: .02 }], end: { key: "brl_chargemaster", text: "You always have maximum Endurance Charges. +{max} maximum Endurance Charge.", downside: "Strength adds {less}% less to Skill damage.", values: { max: [1], less: [15] } } },
            { key: "titansMight", title: "Titan's Might", path: [{ str: 5, lifePct: .01 }, { str: 5, armourPct: .02 }], end: { key: "brl_titansMight", stacker: "str", text: "You take less damage from Hits the more Strength you have: {k}% less × √(Strength ÷ {unit}).", downside: "You can't Leech.", values: { k: [12], unit: [100] } } }] },
        { key: "chieftain", title: "Chieftain", text: "Physical, Fire and Cold ailment engines and proliferation, keeping your defences.", home: { fire: .06, cold: .06, physical: .04, elementalRes: 2 }, avenues: [
            { key: "pyreLord", title: "Pyre Lord", path: [{ fire: .02, elementalRes: 1 }, { fire: .02, life: 10 }], end: { key: "brl_pyreLord", text: "Ignites stack (up to {max}) instead of only the strongest applying. Ignites deal {more}% more damage.", downside: "Your Hits can't be Critical Strikes.", values: { max: [3], more: [60] } } },
            { key: "frostborn", title: "Frostborn", path: [{ cold: .02, elementalRes: 1 }, { cold: .02, armourPct: .02 }], end: { key: "brl_frostborn", text: "Chilled enemies also take {taken}% increased damage from all sources. Your Freeze chances are doubled (still halved against bosses).", downside: "You can't Leech.", values: { taken: [20] } } },
            { key: "bloodletter", title: "Bloodletter", path: [{ physical: .02, armourPct: .02 }, { physical: .02, life: 10 }], end: { key: "brl_bloodletter", text: "All Physical Hits cause Bleeding ({bleed}% of the hit per second for 3 seconds), not only crits. Bleeds stack up to {max} and deal {more}% more damage.", downside: "{slow}% less Attack Speed.", values: { bleed: [20], max: [5], more: [60], slow: [10] } } },
            { key: "ancestralRites", title: "Ancestral Rites", path: [{ elemental: .02, elementalRes: 1 }, { physical: .02, armourPct: .02 }], end: { key: "brl_ancestralRites", text: "When a pack dies, your ailments on it (damage over time, Chill, Shock and Freeze) spread to the next pack at full duration. Your damage over time deals its damage {faster}% faster.", downside: "Your damage over time deals {boss}% less damage to bosses.", values: { faster: [35], boss: [20] } } },
            { key: "ancestralWard", title: "Ancestral Ward", path: [{ elementalRes: 2, elemental: .02 }, { elementalRes: 2, life: 10 }], end: { key: "brl_ancestralWard", stacker: "overcap", text: "Your damage over time deals more damage the more your Fire and Cold Resistances go over their cap: {k}% more × √(overcapped Fire + Cold Resistance ÷ {unit}).", downside: "Your maximum Elemental Resistances can't go above 75%.", values: { k: [40], unit: [40] } } }] }
    ],
    ranger: [
        { key: "marksman", title: "Marksman", text: "Single-target Bow destruction, trading attack speed for damage. Every node needs a Bow.", home: { bowDamage: .04, attackSpeed: .02 }, avenues: [
            { key: "deliberateDraw", title: "Deliberate Draw", path: [{ bowDamage: .02, crit: 1 }, { bowDamage: .02, critMulti: .02 }], end: { key: "brl_deliberateDraw", text: "Bow Attacks deal {more}% more damage.", downside: "Bow Attacks have {slow}% less Attack Speed.", values: { more: [60], slow: [30] } } },
            { key: "calledShot", title: "Called Shot", path: [{ bowDamage: .02, physical: .02 }, { bowDamage: .02, physical: .02 }], end: { key: "brl_calledShot", text: "Single-target Bow skills deal {more}% more damage.", downside: "Bow skills that hit an area or chain deal {less}% less damage.", values: { more: [35], less: [30] } } },
            { key: "twinArrows", title: "Twin Arrows", path: [{ attackSpeed: .02, bowDamage: .02 }, { attackSpeed: .02, crit: 1 }], end: { key: "brl_twinArrows", text: "Bow Attacks have a {chance}% chance to fire another arrow instantly, at no cost.", downside: "You can't gain Frenzy Charges.", values: { chance: [40] } } },
            { key: "huntersMark", title: "Hunter's Mark", path: [{ crit: 1, critMulti: .02 }, { crit: 1, critMulti: .02 }], end: { key: "brl_huntersMark", text: "Bow Critical Strike Chance above {cap}% is converted to Critical Damage: +{rate}% Critical Damage for each 1%.", downside: "Bow Hits that don't crit deal {less}% less damage.", values: { cap: [50], rate: [3], less: [25] } } },
            { key: "eaglesPatience", title: "Eagle's Patience", path: [{ dex: 5, bowDamage: .02 }, { dex: 5, crit: 1 }], end: { key: "brl_eaglesPatience", stacker: "dex", text: "Bow Attacks deal more damage the more Dexterity you have: {k}% more × √(Dexterity ÷ {unit}).", downside: "{less}% less Evasion Rating.", values: { k: [25], unit: [100], less: [25] } } }] },
        { key: "viper", title: "Viper", text: "Melee and Chaos: Physical damage scaled with Chaos and Lightning. Storm Fangs and Fists of Flurry need a Dagger or Claw.", home: { physical: .03, chaos: .03 }, avenues: [
            { key: "serpentsFang", title: "Serpent's Fang", path: [{ physical: .02, chaos: .02 }, { physical: .02, chaos: .02 }], end: { key: "brl_serpentsFang", text: "Hits gain {gain}% of their Physical damage as extra Chaos damage.", downside: "-{res}% Chaos Resistance.", values: { gain: [30], res: [20] } } },
            { key: "stormFangs", title: "Storm Fangs", path: [{ lightning: .02, oneHandDamage: .02 }, { lightning: .02, attackSpeed: .02 }], end: { key: "brl_stormFangs", melee: true, text: "Dagger and Claw Hits gain {gain}% of their Physical damage as extra Lightning damage (Physical increases still apply to it).", downside: "Bow Attacks deal {less}% less damage.", values: { gain: [30], less: [50] } } },
            { key: "fistsOfFlurry", title: "Fists of Flurry", path: [{ oneHandDamage: .02, leech: .002 }, { attackSpeed: .02, leech: .002 }], end: { key: "brl_fistsOfFlurry", melee: true, text: "Leech is instant. With a Dagger or Claw: {speed}% more Attack Speed.", downside: "Bow Attacks deal {less}% less damage.", values: { speed: [25], less: [50] } } },
            { key: "plagueCoil", title: "Plague Coil", path: [{ chaos: .02, chaosRes: 2 }, { chaos: .02, chaosRes: 2 }], end: { key: "brl_plagueCoil", text: "Poisons deal {more}% more damage.", downside: "Your Critical Strikes deal {cut}% less extra damage (Critical Damage above 100% is halved).", values: { more: [60], cut: [50] } } },
            { key: "venomblood", title: "Venomblood", path: [{ physical: .02, chaos: .02 }, { physical: .02, chaos: .02 }], end: { key: "brl_venomblood", stacker: "physInc", text: "Chaos damage deals more damage the more increased Physical Damage you have: {k}% more × √(increased Physical Damage % ÷ {unit}).", downside: "Your Physical damage can't cause Bleeding.", values: { k: [25], unit: [100] } } }] },
        { key: "stalker", title: "Stalker", text: "Evasion that becomes damage and attack speed, for bows and blades alike.", home: { evasionPct: .05, attackSpeed: .02 }, avenues: [
            { key: "windDancer", title: "Wind Dancer", path: [{ evasionPct: .03, dex: 2 }, { evasionPct: .03, lifePct: .01 }], end: { key: "brl_windDancer", text: "+50 Dexterity. 100% increased Evasion Rating.", downside: "You cannot Block.", values: {} } },
            { key: "phantomEdge", title: "Phantom Edge", path: [{ evasionPct: .03, physical: .02 }, { evasionPct: .03, physical: .02 }], end: { key: "brl_phantomEdge", stacker: "evasion", text: "Attacks deal more damage the more Evasion Rating you have: {k}% more × √(Evasion Rating ÷ {unit}).", downside: "Armour and Energy Shield from your gear count as 0.", values: { k: [25], unit: [7500] } } },
            { key: "afterimage", title: "Afterimage", path: [{ attackSpeed: .02, evasionPct: .02 }, { attackSpeed: .02, evasionPct: .02 }], end: { key: "brl_afterimage", text: "Increases to Evasion Rating also apply to Attack Speed at {share}% of their value.", downside: "{less}% less maximum Life.", values: { share: [10], less: [15] } } },
            { key: "frenziedHunt", title: "Frenzied Hunt", path: [{ attackSpeed: .02, evasionPct: .02 }, { evasionPct: .02, crit: 1 }], end: { key: "brl_frenzied", text: "You always have maximum Frenzy Charges. +{max} maximum Frenzy Charge.", downside: "-{res}% to all maximum Elemental Resistances.", values: { max: [1], res: [5] } } },
            { key: "shadowstep", title: "Shadowstep", path: [{ evasionPct: .03, lifePct: .01 }, { evasionPct: .03, attackSpeed: .02 }], end: { key: "brl_shadowstep", text: "Your chance to Evade is Lucky: rolled twice, the better result kept (still up to your maximum).", downside: "You can't Leech.", values: {} } }] }
    ],
    witch: [
        { key: "lich", title: "Lich", text: "Mana, reservation and minions, with options for defence.", home: { manaPct: .04, energyShieldPct: .03 }, avenues: [
            { key: "eldritchBattery", title: "Eldritch Battery", path: [{ energyShieldPct: .02, manaPct: .02 }, { energyShieldPct: .02, manaRegen: 1 }], end: { key: "brl_eldritchBattery", text: "Skill costs are paid from Energy Shield before Mana, and Mana Reservation is taken from Energy Shield first. 20% faster Energy Shield recharge.", downside: "Skills cost 20% more.", values: {} } },
            { key: "ancientLeylines", title: "Ancient Leylines", path: [{ manaPct: .02, spell: .02 }, { manaPct: .02, manaRegen: 1 }], end: { key: "brl_ancientLeylines", stacker: "mana", text: "Spells deal more damage the more unreserved maximum Mana you have: {k}% more × √(maximum Mana ÷ {unit}).", downside: "Skills cost {cost}% more Mana.", values: { k: [30], unit: [400], cost: [30] } } },
            { key: "boneCommander", title: "Bone Commander", path: [{ spell: .02, manaRegen: 1 }, { spell: .02, manaPct: .02 }], end: { key: "brl_boneCommander", text: "Gain {dr}% Global Damage Reduction for every {per} active minions (Raise Army). Minion kills have a {explode}% chance to Explode, dealing the overkill damage plus 10% of the slain enemy's Life to the next enemy. Your minions have a {chance}% chance to attack twice.", downside: "{es}% reduced maximum Energy Shield.", values: { dr: [1], per: [5], explode: [5], chance: [5], es: [20] } } },
            { key: "undyingVessel", title: "Undying Vessel", path: [{ energyShieldPct: .02, manaPct: .02 }, { energyShieldPct: .02, lifePct: .01 }], end: { key: "brl_undyingVessel", text: "Gain {share}% of your unreserved maximum Mana as extra maximum Energy Shield.", downside: "{less}% less maximum Life.", values: { share: [25], less: [15] } } },
            { key: "wellspringWard", title: "Wellspring Ward", path: [{ manaPct: .02, manaRegen: 1 }, { energyShieldPct: .02, manaRegen: 1 }], end: { key: "brl_wellspringWard", text: "Mana Regeneration also regenerates the same amount of Energy Shield.", downside: "You can't Leech.", values: {} } }] },
        { key: "netherist", title: "Netherist", text: "Chaos, Energy Shield scaling, heavy Wither and explosions.", home: { chaos: .04, energyShieldPct: .03 }, avenues: [
            { key: "witheringPresence", title: "Withering Presence", path: [{ chaos: .02, chaosRes: 2 }, { chaos: .02, energyShieldPct: .02 }], end: { key: "brl_witheringPresence", text: "Your Chaos Hits always Wither (6 seconds). Wither stacks up to {max} (from 6).", downside: "Your Elemental damage is {less}% less.", values: { max: [12], less: [50] } } },
            { key: "corpseDetonation", title: "Corpse Detonation", path: [{ chaos: .02, energyShieldPct: .02 }, { chaos: .02, spell: .02 }], end: { key: "brl_corpseDetonation", text: "Packs you kill while they're Withered explode into the next pack for {share}% of their maximum Life.", downside: "You deal {less}% less damage to bosses.", values: { share: [8], less: [15] } } },
            { key: "voidShell", title: "Void Shell", path: [{ energyShieldPct: .03, esLeech: .002 }, { energyShieldPct: .03, esLeech: .002 }], end: { key: "brl_voidShell", text: "{more}% more maximum Energy Shield. Energy Shield Leech is doubled.", downside: "Your Energy Shield doesn't recharge (Leech and regeneration still refill it).", values: { more: [40] } } },
            { key: "netherbound", title: "Netherbound", path: [{ chaos: .02, energyShieldPct: .02 }, { chaos: .02, energyShieldPct: .02 }], end: { key: "brl_netherbound", stacker: "es", text: "Chaos damage deals more damage the more maximum Energy Shield you have: {k}% more × √(maximum Energy Shield ÷ {unit}).", downside: "{less}% less Life Regeneration.", values: { k: [25], unit: [5000], less: [50] } } },
            { key: "entropicBloom", title: "Entropic Bloom", path: [{ chaos: .02, spell: .02 }, { chaos: .02, manaRegen: 1 }], end: { key: "brl_entropicBloom", text: "Your Drains and Poisons also Wither the enemy.", downside: "Skills cost {cost}% more.", values: { cost: [25] } } }] },
        { key: "invoker", title: "Invoker", text: "Elemental damage, maximum Resistance scaling and Energy Shield.", home: { elemental: .04, energyShieldPct: .03 }, avenues: [
            { key: "elementalSovereignty", title: "Elemental Sovereignty", path: [{ elemental: .02, elementalRes: 1 }, { elemental: .02, elementalRes: 1 }], end: { key: "brl_elementalSovereignty", text: "+{max}% to all maximum Elemental Resistances. Spells deal {per}% more Elemental damage for each 1% your maximum Elemental Resistances are above 75%.", downside: "-{res}% to all Elemental Resistances.", values: { max: [3], per: [3], res: [30] } } },
            { key: "ritualFocus", title: "Ritual Focus", path: [{ spell: .02, castSpeed: .02 }, { spell: .02, castSpeed: .02 }], end: { key: "brl_ritualFocus", text: "Spells deal {more}% more damage.", downside: "{slow}% less Cast Speed.", values: { more: [40], slow: [25] } } },
            { key: "eternalWard", title: "Eternal Ward", path: [{ energyShieldPct: .02, castSpeed: .02 }, { energyShieldPct: .03, elementalRes: 1 }], end: { key: "brl_eternalWard", text: "{more}% more maximum Energy Shield.", downside: "{mana}% reduced maximum Mana.", values: { more: [40], mana: [20] } } },
            { key: "archmage", title: "Archmage", path: [{ castSpeed: .02, spellCrit: 1 }, { spellCrit: 1, critMulti: .02 }], end: { key: "brl_inklingsOfPower", text: "You always have maximum Power Charges. +{max} maximum Power Charge.", downside: "{less}% less maximum Life.", values: { max: [1], less: [20] } } },
            { key: "arcaneConduit", title: "Arcane Conduit", path: [{ int: 5, elemental: .02 }, { int: 5, energyShieldPct: .02 }], end: { key: "brl_arcaneConduit", stacker: "int", text: "Elemental damage deals more damage the more Intelligence you have: {k}% more × √(Intelligence ÷ {unit}).", downside: "Your Chaos damage is {less}% less.", values: { k: [25], unit: [100], less: [50] } } }] }
    ]
};
// Old constellation saves (version 2 and before) are refunded in full and asked to pick a Path.
const BRILLIANCE_VERSION = 3;
// level: the lowest item level a base can drop at (default 1), so later bases with better stats show up as you progress.
const equipmentBases = {
    // Each weapon type has one small implicit: Swords and Daggers Critical Chance, Axes Attack Speed, Maces and
    // Mauls increased Physical Damage, Claws Life on kill, Wands Spell Damage, Staves Cast Speed, Scepters
    // Elemental Damage. Bows have none (their quivers fill that role).
    weapon: [
        { name: "Iron Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 6.7, crit: 2 }, { name: "Spiked Mace", type: "Mace", classes: ["marauder"], hands: 1, damage: 6.9, physical: .1 }, { name: "War Axe", type: "Axe", classes: ["marauder"], hands: 1, damage: 6.9, speed: 4 }, { name: "Executioner Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 13.5, speed: 4 }, { name: "Great Maul", type: "Maul", classes: ["marauder"], hands: 2, damage: 13.6, physical: .15 }, { name: "Claymore", type: "Sword", classes: ["marauder"], hands: 2, damage: 13.5, crit: 2 }
        , { name: "Ashen Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 9.6, spell: .08 }, { name: "Ivory Wand", type: "Wand", classes: ["witch"], hands: 1, spellDamage: 9.8, spell: .08 }, { name: "Ritual Staff", type: "Staff", classes: ["witch"], hands: 2, spellDamage: 19.2, castSpeed: 4 }, { name: "Scepter of Embers", type: "Scepter", classes: ["witch"], hands: 1, spellDamage: 9.9, elemental: .08 }
        , { name: "Skinning Dagger", type: "Dagger", classes: ["ranger"], hands: 1, damage: 6.7, crit: 3, dropWeight: .35 }, { name: "Talon Claw", type: "Claw", classes: ["ranger"], hands: 1, damage: 6.7, lifeOnKill: .01, dropWeight: .35 }, { name: "Hunter Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 13.2 }, { name: "Recurve Bow", type: "Bow", classes: ["ranger"], hands: 2, damage: 13.3 }
        , { name: "Broad Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 7.7, crit: 2, level: 8 }, { name: "Knight's Blade", type: "Sword", classes: ["marauder"], hands: 1, damage: 8.6, crit: 2, level: 18 }, { name: "Legion Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 9.4, crit: 2, level: 28 }, { name: "Eternal Sword", type: "Sword", classes: ["marauder"], hands: 1, damage: 10.4, crit: 2, level: 40 }
        , { name: "Bastard Sword", type: "Sword", classes: ["marauder"], hands: 2, damage: 15.2, crit: 2, level: 8 }, { name: "Zweihander", type: "Sword", classes: ["marauder"], hands: 2, damage: 16.9, crit: 2, level: 18 }, { name: "Highland Blade", type: "Sword", classes: ["marauder"], hands: 2, damage: 18.4, crit: 2, level: 28 }, { name: "Reaver Greatsword", type: "Sword", classes: ["marauder"], hands: 2, damage: 20.2, crit: 2, level: 40 }
        , { name: "Flanged Mace", type: "Mace", classes: ["marauder"], hands: 1, damage: 7.8, physical: .1, level: 8 }, { name: "Morning Star", type: "Mace", classes: ["marauder"], hands: 1, damage: 8.8, physical: .1, level: 18 }, { name: "Warhammer", type: "Mace", classes: ["marauder"], hands: 1, damage: 9.6, physical: .1, level: 28 }, { name: "Dragon Mace", type: "Mace", classes: ["marauder"], hands: 1, damage: 10.6, physical: .1, level: 40 }
        , { name: "Bearded Axe", type: "Axe", classes: ["marauder"], hands: 1, damage: 7.8, speed: 4, level: 8 }, { name: "Cleaver", type: "Axe", classes: ["marauder"], hands: 1, damage: 8.8, speed: 4, level: 18 }, { name: "Siege Axe", type: "Axe", classes: ["marauder"], hands: 1, damage: 9.6, speed: 4, level: 28 }, { name: "Runic Hatchet", type: "Axe", classes: ["marauder"], hands: 1, damage: 10.6, speed: 4, level: 40 }
        , { name: "Double Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 15.2, speed: 4, level: 8 }, { name: "Headsman Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 16.9, speed: 4, level: 18 }, { name: "Poleaxe", type: "Axe", classes: ["marauder"], hands: 2, damage: 18.4, speed: 4, level: 28 }, { name: "Despot Axe", type: "Axe", classes: ["marauder"], hands: 2, damage: 20.2, speed: 4, level: 40 }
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
        , { name: "Iron Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 6, crit: 1, level: 8 }, { name: "Sapphire Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], mana: 8, manaRegen: .2, level: 18 }, { name: "Garnet Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 9, regen: 1, level: 28 }, { name: "Opal Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], life: 8, crit: 2, level: 40 }, { name: "Gold Ring", type: "Ring", classes: ["marauder", "witch", "ranger"], itemRarity: [.15, .2], level: 16 }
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
    early: { 9: 30, 8: 26, 7: 22, 6: 8, 5: 7, 4: 6, 3: 5, 2: .6, 1: .4, 0: .03 }, // Zones 1–2
    mid: { 9: 26, 8: 22, 7: 20, 6: 10, 5: 9, 4: 8, 3: 6, 2: 1.2, 1: .9, 0: .06 }, // Zones 3–4
    late: { 9: 22, 8: 20, 7: 18, 6: 11, 5: 10, 4: 9, 3: 7, 2: 2, 1: 1.6, 0: .1 }, // Zone 5
    maps: { 9: 18, 8: 16, 7: 16, 6: 12, 5: 11, 4: 10, 3: 8, 2: 3, 1: 2.5, 0: .6 } // Endless Labyrinth
};

function uniqueTierWeight(tier, inMap) {
    if (inMap) return (UNIQUE_TIER_WEIGHTS.maps[tier] || 0) * (tier <= 2 ? 1 + .08 * (player.mapRun?.tier || 1) : 1) * (tier === 0 ? uniqueMapEffect("tier0Weight") || 1 : 1);
    const band = ["beach", "caves"].includes(player.zone) ? "early" : ["marsh", "keep"].includes(player.zone) ? "mid" : "late";
    return UNIQUE_TIER_WEIGHTS[band][tier] || 0
}
const uniquePools = {
    attack: ["localPhys", "localPhysPct", "crit", "speed", "str", "dex", "life"],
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
// Legendary Uniques: each is this share of the uniques that drop in maps (about 1 in 4,000), never anywhere else.
const LEGENDARY_UNIQUE_CHANCE = 1 / 4000;
// Dran's Heartstone: the Life part of a hit is lost evenly over this many seconds.
const HEARTSTONE_SECONDS = 4;
// Effects that multiply together when several uniques have them (the rest add up).
const MULTIPLIER_EFFECTS = ["damageMore", "lifeMore", "manaMore", "esMore"];
const uniqueDefs = {
    // Twink items: leveling and speedrun powerhouses (T3–T5)
    goldrimsEdge: { name: "Goldrim's Edge", tier: 4, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Composite Bow", hands: 2, base: { damage: 6 }, pool: "attack",
        effect: { attackSpeedMore: 2, damageMore: .5 }, text: ["+200% base Attack Speed", "Deals 50% less Damage"], flavor: "A flash of brass, a shower of fletching, and the room falls silent." },
    quillAndScroll: { name: "The Quill & Scroll", tier: 4, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Gnarled Staff", hands: 2, base: { spellDamage: 7 }, pool: "caster",
        effect: { spellCostLess: .5, spellIncreased: [.3, .4], castSpeedIncreased: [.4, .5] }, text: ["50% reduced Mana Cost of Spells", "+{spellIncreased%}% increased Spell Damage", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "Knowledge costs nothing when the ink is freshly drawn from your enemies." },
    brawnhideMaul: { name: "Brawnhide Maul", tier: 4, classes: ["marauder"], slot: "weapon", type: "Maul", baseName: "Sledgehammer", hands: 2, base: { damage: 9 }, pool: "attack",
        effect: { physPerArmour: [.04, .05] }, text: ["Attacks gain Physical Damage equal to {physPerArmour%}% of your Armour"], flavor: "Heavy enough to crack paving stones; light enough for a child with terrible intent." },
    tabulaRasa: { name: "Tabula Rasa", tier: 5, classes: ["marauder", "witch", "ranger"], slot: "armor", type: "Body Armour", baseName: "Simple Robe", base: {}, pool: null, mods: 0,
        effect: { damageIncreased: .4 }, text: ["Has no defences or attributes", "+40% increased Damage"], flavor: "A clean slate, waiting to be stained with blood." },
    screamingEagle: { name: "Screaming Eagle Buckler", tier: 5, classes: ["ranger"], slot: "offhand", type: "Shield", baseName: "Crescent Buckler", base: { block: 8, armour: 4, evasion: 6 }, pool: "shield",
        effect: { adrenaline: 1 }, text: ["Killing an enemy grants Adrenaline for 5 seconds", "Adrenaline: +20% increased Attack Speed and +5% increased Life Regeneration"], flavor: "It screech-sings in the wind as you rush from corpse to corpse." },
    briskwrap: { name: "Briskwrap", tier: 5, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Sun Leather", base: { evasion: 14 }, pool: "evasion",
        effect: { attackSpeedIncreased: [.2, .3], critFlat: [20, 25], lifeMore: .75 }, text: ["+{attackSpeedIncreased%}% increased Attack Speed", "+{critFlat}% Critical Strike Chance", "25% less Maximum Life"], flavor: "Protection is a crutch for those who fail to hit first." },
    karuiWard: { name: "Makoan Ward", tier: 4, classes: ["marauder", "ranger"], slot: "amulet", type: "Amulet", baseName: "Coral Amulet", base: { life: 8 }, pool: "accessory",
        effect: { flatPhysAttack: [20, 30], intToStr: 1 }, text: ["Adds +{flatPhysAttack} Physical Damage to Attacks", "All Intelligence is converted to Strength"], flavor: "Bound with Jiiran cord and whalebone, it throbs with the rhythm of the tide that carried the Makoans here." },
    perandusSignet: { name: "Tarnoan Treasury Signet", tier: 5, classes: ["witch", "ranger"], slot: "ring", type: "Ring", baseName: "Gold Ring", base: { itemRarity: [.15, .2] }, pool: "accessory",
        effect: { goldFind: [1, 1.5], lowCurrencyFind: [1, 1.5], enemyLife: .25 }, text: ["+{goldFind%}% Gold found", "+{lowCurrencyFind%}% Sublime Mote and Havoc Mote drop chance", "Enemies have 25% more Life"], flavor: "Stamped with the Empire's seal. Even on Gravewake, Tarnoan gold still does the talking." },
    wanderlust: { name: "Castaway's Sandals", tier: 5, classes: ["marauder", "witch", "ranger"], slot: "boots", type: "Boots", baseName: "Wanderer's Sandals", base: { evasion: 6 }, pool: "evasion",
        effect: { attackSpeedIncreased: [.08, .12], castSpeedIncreased: [.08, .12], xpIncreased: [.06, .1] }, text: ["+{attackSpeedIncreased%}% increased Attack Speed", "+{castSpeedIncreased%}% increased Cast Speed", "+{xpIncreased%}% increased Experience gained"], flavor: "You washed up in Tarefall with nothing but these. They have been walking ever since." },
    lifesprig: { name: "Lifesprig", tier: 4, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Crystal Wand", hands: 1, base: { spellDamage: 4 }, pool: "caster",
        effect: { spellBaseFlat: [7, 10], regenFlat: [2, 4] }, text: ["Spells gain +{spellBaseFlat} base Damage", "+{regenFlat} Life Regeneration per second"], flavor: "Green and stubborn, it blooms in the ashes of the fallen." },
    redbeak: { name: "Scowlfoot's Cutlass", tier: 5, classes: ["marauder"], slot: "weapon", type: "Sword", baseName: "Broad Sword", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { flatPhysAttack: [8, 12], lifeOnKill: [.04, .06] }, text: ["Adds +{flatPhysAttack} Physical Damage to Attacks", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy"], flavor: "Every prison ship on the Tarnoan run checked the waterline for his mast. Few saw it in time." },
    silverbranch: { name: "Silverbranch", tier: 4, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Recurve Bow", hands: 2, base: { damage: 6 }, pool: "attack",
        effect: { twinArrow: .4, damageMore: .85 }, text: ["Bow attacks have a 40% chance to fire a twin arrow", "Deals 15% less Damage"], flavor: "Cut from the one tree in the forest that the wolves will not go near." },
    watchmansGrips: { name: "Tarefall Watchman's Grips", tier: 4, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Steel Gauntlets", base: { armour: 8 }, pool: "armour",
        effect: { blockFlat: [4, 6], blockEndurance: 1 }, text: ["+{blockFlat}% Block Chance", "Gain an Endurance Charge when you block"], flavor: "Issued to every castaway who stands a night on Tarefall's wall. Most hand them back in the morning." },
    ashgraspWraps: { name: "Ashgrasp Wraps", tier: 5, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Wool Wraps", base: { energyShield: 5 }, pool: "es",
        effect: { spellIncreased: .35, castSpeedIncreased: -.1 }, text: ["+35% increased Spell Damage", "-10% Cast Speed"], flavor: "The hands remember every fire they have started." },

    // Niche, memey or vendor bait (T6–T9)
    veilOfTheFallen: { name: "Taerkan's Hunger", tier: 8, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Ashen Wand", hands: 1, base: { spellDamage: 4 }, pool: "caster",
        effect: { spellIncreased: [.6, .8], manaBurn: .1 }, text: ["+{spellIncreased%}% increased Spell Damage", "Each cast burns 10% of your current Mana"], flavor: "Taerkan fed it half of Gravewake. It is still hungry." },
    rustbucket: { name: "Tare's Last Stand", tier: 9, classes: ["marauder"], slot: "offhand", type: "Shield", baseName: "Kite Shield", base: { armour: 16 }, pool: "shield",
        effect: { blockFlat: [40, 50], damageMore: .4 }, text: ["+{blockFlat}% Block Chance", "Deals 60% less Damage"], flavor: "He marched for Tarno until he saw where its ships were going. Then he planted his shield and never marched again." },
    splinteredLongbow: { name: "Splintered Longbow", tier: 7, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Longbow", hands: 2, base: { damage: 7 }, pool: "attack",
        effect: { critFlat: [40, 50], critRecoil: .05 }, text: ["+{critFlat}% Critical Strike Chance", "When an enemy critically strikes you, lose 5% of your Maximum Life"], flavor: "Watch for splinters. They bite back." },
    gravelTreader: { name: "Rieuta's Petrified Stride", tier: 7, classes: ["marauder"], slot: "boots", type: "Boots", baseName: "Iron Greaves", base: { armour: 14 }, pool: "armour",
        effect: { fullLifeArmour: [.06, .1] }, text: ["+{fullLifeArmour%}% increased Armour while at full Life", "Lose the bonus as soon as you take damage"], flavor: "Tan Rieuta still stands on the northern shore, one foot raised toward Gravewake." },
    crownOfThorns: { name: "Crown of Thorns", tier: 6, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Thorned Circlet", base: {}, pool: "es",
        effect: { reflect: [.6, .8], lifeMore: .7 }, text: ["Reflects {reflect%}% of damage taken back to the attacker", "30% less Maximum Life"], flavor: "Pain is an excellent teacher, though its tuition is paid in blood." },
    gluttonsMaw: { name: "Glutton's Maw", tier: 7, classes: ["marauder"], slot: "belt", type: "Belt", baseName: "Studded Belt", base: { life: 12, str: [10, 15] }, pool: "accessory",
        effect: { regenToArmour: [8, 10], lifeCap: .8 }, text: ["Life Regeneration is converted to Armour: {regenToArmour} Armour per 1 Life per second", "You cannot heal above 80% of Maximum Life"], flavor: "An empty stomach is a fierce armor." },
    warpedTimepiece: { name: "Warped Timepiece", tier: 7, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Amber Amulet", base: { str: [10, 15] }, pool: "accessory",
        effect: { warped: 1 }, text: ["Each attack or cast has a 50% chance to come twice as fast", "and a 50% chance to take twice as long"], flavor: "Tick... tick... tock... wait." },
    greedsEmbrace: { name: "Greed's Embrace", tier: 5, classes: ["marauder"], slot: "armor", type: "Body Armour", baseName: "Bronze Plate", base: { armour: 20 }, pool: "armour",
        effect: { itemRarity: [.35, .5], enemyDamage: .3, enemyLife: .3 }, text: ["+{itemRarity%}% Item Rarity", "Enemies deal 30% more Damage", "Enemies have 30% more Life"], flavor: "Heavy are the pockets of the dead." },
    brokenFaith: { name: "The Broken Faith", tier: 6, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Tarnoan Templar Shield", base: { block: 6, energyShield: 10 }, pool: "es",
        effect: { brokenFaith: [.7, 1] }, text: ["When your Life drops below 30%, gain +{brokenFaith%}% increased Chaos Damage for 4 seconds"], flavor: "When prayers fail, violence remains." },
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
        effect: { esMore: [1.2, 1.3], esRechargeSlow: .5 }, text: ["{esMore%more}% more Maximum Energy Shield", "Energy Shield recharges 50% slower"], flavor: "Empty, so that something else may fill it." },
    embercore: { name: "Embercore", tier: 6, classes: ["witch"], slot: "weapon", type: "Scepter", baseName: "Scepter of Embers", hands: 1, base: { spellDamage: 6 }, pool: "caster",
        effect: { fireIgnite: [.2, .3], castSpeedIncreased: -.1 }, text: ["Your Fire hits always Ignite for {fireIgnite%}% of their damage per second over 4 seconds", "-10% Cast Speed"], flavor: "Its heart has been smouldering since before the keep was built." },
    rotgrips: { name: "Gravewake Rotgrips", tier: 6, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Goathide Gloves", base: { evasion: 8 }, pool: "evasion",
        effect: { chaosWither: 1 }, text: ["Your Chaos hits Wither the enemy for 6 seconds (5% increased damage taken per stack, up to 6)"], flavor: "Whatever they were dipped in, it has not finished eating them." },
    scowlfootsTricorne: { name: "Scowlfoot's Drowned Tricorne", tier: 8, classes: ["ranger"], slot: "helmet", type: "Helmet", baseName: "Tricorne", base: { evasion: 6 }, pool: "armour",
        effect: { goldFind: [.4, .6], itemRarity: [.08, .12], elementalResFlat: -15 }, text: ["+{goldFind%}% Gold found", "+{itemRarity%}% Item Rarity", "-15% to All Elemental Resistances"], flavor: "Pulled from the surf beside a sinking prison ship. The water inside it never drains." },
    huntmastersQuiver: { name: "Huntmaster's Quiver", tier: 6, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Sharktooth Quiver", base: { life: 8, evasion: 6 }, pool: "evasion",
        effect: { maxFrenzy: 2, frenzyOnKill: 1 }, text: ["+2 Maximum Frenzy Charges", "Gain a Frenzy Charge when you kill an enemy"], flavor: "One arrow for the stag. The rest for whatever comes to the smell of blood." },

    // Early-game uniques, one set per class (2026-10-26, T4–T9): utility worth wearing over early Rares.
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
        effect: { esRechargeSlow: -.25, intFlat: [10, 15] }, text: ["Energy Shield recharges 25% faster", "+{intFlat} to Intelligence"], flavor: "Knotted from marsh-reed by someone who was here before the exiles. Every knot is a word." },
    scribesWraps: { name: "Scribe's Inkstained Wraps", tier: 9, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Silk Gloves", base: { energyShield: 5 }, pool: "es",
        effect: { manaOnKill: [.05, .08], castSpeedIncreased: [.04, .06] }, text: ["Recover {manaOnKill%}% of Maximum Mana when you kill an enemy", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "She copied the sentence of every exile on her ship. The last one she copied was her own." },
    gravewalkerTreads: { name: "Gravewalker Treads", tier: 4, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Deerskin Boots", base: { evasion: 8 }, pool: "evasion",
        effect: { evasionIncreased: [.2, .3], attackSpeedIncreased: [.06, .1] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Lost One children learn to walk on graves. The graves learn not to grab." },
    marshfang: { name: "Marshfang", tier: 5, classes: ["ranger"], slot: "weapon", type: "Claw", baseName: "Fright Claw", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { lifeLeech: [.015, .02], attackSpeedIncreased: [.05, .08] }, text: ["Leech {lifeLeech%}% of Damage dealt as Life", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Pulled from the jaw of something in the marsh that fed on whatever fed on it." },
    rotwaterQuiver: { name: "Rotwater Quiver", tier: 6, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Two-Point Quiver", base: { life: 8, evasion: 6 }, pool: "evasion",
        effect: { physToChaos: [.3, .4], chaosResFlat: [8, 12] }, text: ["Converts {physToChaos%}% of Physical Damage to Chaos Damage", "+{chaosResFlat}% to Chaos Resistance"], flavor: "Soak the arrowheads overnight in marsh water. By morning they have opinions." },
    trophyBelt: { name: "Lost One's Trophy Belt", tier: 7, classes: ["ranger"], slot: "belt", type: "Belt", baseName: "Leather Belt", base: { life: 10 }, pool: "accessory",
        effect: { lifeOnKill: [.02, .03], critFlat: [2, 3] }, text: ["Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "+{critFlat}% Critical Strike Chance"], flavor: "A tooth from every kill that mattered. It rattles louder every year." },
    sharktoothNecklace: { name: "Sharktooth Necklace", tier: 8, classes: ["ranger"], slot: "amulet", type: "Amulet", baseName: "Jade Amulet", base: { dex: [10, 15] }, pool: "accessory",
        effect: { critMulti: [.15, .25], lifeMore: .9 }, text: ["+{critMulti%}% to Critical Strike Multiplier", "10% less Maximum Life"], flavor: "Whoever wore it last went in after the shark. The necklace came back." },
    driftwoodBuckler: { name: "Driftwood Buckler", tier: 9, classes: ["ranger"], slot: "offhand", type: "Shield", baseName: "Buckler", base: { block: 7, evasion: 6 }, pool: "shield",
        effect: { evasionIncreased: [.1, .15], blockFlat: [2, 3] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{blockFlat}% Block Chance"], flavor: "Lashed together from a prison ship's hull. It floated; that was the main thing." },

    // Strong all the way through (T2–T3)
    stormcallersGaze: { name: "Stormcaller's Gaze", tier: 3, classes: ["ranger"], slot: "helmet", type: "Helmet", baseName: "Hunter's Hood", base: { energyShield: 6, evasion: 6 }, pool: "armour",
        effect: { lightningShock: 1, critFlat: 5 }, text: ["Your Lightning hits Shock the enemy for 3 seconds", "+5% Critical Strike Chance"], flavor: "Look upon the storm long enough and it will look back." },
    thousandCuts: { name: "Thousand Cuts", tier: 2, classes: ["ranger"], slot: "weapon", type: "Dagger", baseName: "Ambusher", hands: 1, base: { damage: 6, crit: 2 }, pool: "attack",
        effect: { critBleed: [.3, .4], critFlat: [5, 8] }, text: ["Critical strikes cause Bleeding for {critBleed%}% of the hit's damage per second over 3 seconds, up to 5 stacks", "+{critFlat}% Critical Strike Chance"], flavor: "No single cut is fatal. That is rather the point." },
    ironbarkBulwark: { name: "Ironbark Bulwark", tier: 3, classes: ["marauder"], slot: "offhand", type: "Shield", baseName: "Ezomyte Tower Shield", base: { block: 10, armour: 18 }, pool: "shield",
        effect: { maxEndurance: [2, 3], blockEndurance: 1 }, text: ["+{maxEndurance} Maximum Endurance Charges", "Gain an Endurance Charge when you block"], flavor: "The oak learned to stand. The iron learned to stay." },
    bloodgorger: { name: "Bloodgorger", tier: 2, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Runic Hatchet", hands: 1, base: { damage: 7 }, pool: "attack",
        effect: { lifeLeech: .04, noRegen: 1 }, text: ["Leech 4% of Damage dealt as Life", "You have no Life Regeneration"], flavor: "It drinks first. You drink what it leaves." },
    brigBreaker: { name: "Brig-Breaker", tier: 2, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Siege Axe", hands: 1, base: { damage: 6 }, pool: "attack",
        effect: { dualWieldSpeed: [.15, .2], flatPhysAttack: [8, 12], lifeOnKill: [.02, .03], lifeMore: .95 }, text: ["+{dualWieldSpeed%}% increased Attack Speed while Dual Wielding", "Adds +{flatPhysAttack} Physical Damage to Attacks", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "5% less Maximum Life"], flavor: "Scowlfoot's crews used it on prison ship locks. What came out of the brig joined the crew or went over the side." },
    restlessDeadSash: { name: "Sash of the Restless Dead", tier: 2, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Wisp Sash", base: { energyShield: 10 }, pool: "es",
        effect: { esMore: [1.15, 1.2], esRechargeSlow: -.3 }, text: ["{esMore%more}% more Maximum Energy Shield", "Energy Shield recharges 30% faster"], flavor: "Knotted from grave-cloth. The dead it belonged to are still looking for it." },
    rieutasLastGaze: { name: "Rieuta's Last Gaze", tier: 3, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Garnet Ring", base: { life: 9, regen: 1 }, pool: "accessory",
        effect: { petrifyChance: [.03, .05], elementalResFlat: [10, 15] }, text: ["Hits have a {petrifyChance%}% chance to Petrify the enemy for 1 second (it can't attack; half as often against bosses)", "+{elementalResFlat}% to All Elemental Resistances"], flavor: "The last thing Tan Rieuta saw, set in silver. It has not stopped staring." },
    grimrotsBonecaller: { name: "Grimrot's Bonecaller", tier: 3, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Opal Wand", hands: 1, base: { spellDamage: 5 }, pool: "caster",
        effect: { killExplode: [.08, .12], lifeOnKill: [.03, .05], spellIncreased: [.1, .15] }, text: ["Enemies you kill explode, dealing {killExplode%}% of their Maximum Life to the next enemy", "Recover {lifeOnKill%}% of Maximum Life when you kill an enemy", "+{spellIncreased%}% increased Spell Damage"], flavor: "Her army never needed orders. It only needed the dead." },

    // Endgame chase items (T1 drop anywhere; T0 very rare outside maps)
    novastaff: { name: "The Novastaff", tier: 1, classes: ["witch"], slot: "weapon", type: "Staff", baseName: "Eclipse Staff", hands: 2, base: { spellDamage: 11 }, pool: "caster",
        effect: { novaChance: .05 }, text: ["Spells have a 5% chance to be cast twice", "The repeat always critically strikes, deals 200% increased damage on top, and costs 100% more Mana"], flavor: "Even the stars themselves will bow to one with the power to command them." },
    windcleaver: { name: "Windcleaver", tier: 1, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Spine Bow", hands: 2, base: { damage: 11 }, pool: "attack",
        effect: { cleave: 1, attackSpeedIncreased: [.12, .15] }, text: ["Critical strikes apply Cleaved to the enemy: it takes 10% more critical strike damage per stack, up to 10", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Just keep shooting 'em. They'll fall over eventually." },
    kaomsHeart: { name: "Heart of Dran", tier: 1, classes: ["marauder"], slot: "armor", type: "Heavy Armor", baseName: "Glorious Plate", base: { armour: 52 }, pool: "armour", noPhysReduction: true,
        effect: { lifeFlat: [650, 800], noBlock: 1 }, text: ["+{lifeFlat} Maximum Life", "You cannot block"], flavor: "It does not dodge. It does not bleed. For four hundred and twenty years, it has not stopped." },
    shavronnesWrappings: { name: "Grimrot's Wrappings", tier: 1, classes: ["witch"], slot: "armor", type: "Robe", baseName: "Atanhoa Regalia", base: { energyShield: 24 }, pool: "es",
        effect: { chaosNoBypass: 1, lowLifeDamage: 1 }, text: ["Chaos Damage does not bypass Energy Shield", "+100% increased Damage while below 35% Life"], flavor: "Taela Grimrot wove these from the burial shrouds of her own army. Death has never found a way in." },
    aegisAurora: { name: "Aegis Aurora", tier: 1, classes: ["marauder", "witch"], slot: "offhand", type: "Shield", baseName: "Champion Kite Shield", base: { block: 14, armour: 34 }, pool: "shield",
        effect: { blockHeal: .15 }, text: ["When you block, recover Life and Energy Shield equal to {blockHeal%}% of your Armour"], flavor: "A pristine mirror reflecting every storm back into the sea." },
    // Witch Energy Shield shields (bases in equipmentBases.offhand; `level` matches the base's).
    makoanMirror: { name: "Makoan Mirror", tier: 4, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Jiiran Ritual Shield", base: { block: 11, energyShield: 15, elementalRes: 4 }, pool: "es", level: 30,
        effect: { intFlat: [10, 20], localEsIncreased: [.6, .9], shockedKillLightning: 1, shockPerPower: .05 }, text: ["+{intFlat} to Intelligence", "{localEsIncreased%}% increased Energy Shield", "Adds 1 to 15 Lightning Damage for each Shocked enemy you've killed recently, up to 5", "5% chance to Shock per Power Charge"], flavor: "The Makoan priests read the storm in its face before the storm ever reached the shore." },
    imperialRefractor: { name: "Imperial Refractor", tier: 2, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Tarnoan Templar Shield", base: { block: 12, energyShield: 19, elementalRes: 6 }, pool: "es", level: 41,
        effect: { localEsIncreased: [2.2, 2.6], powerOnHit: .2, spellPerPower: [.12, .16], chargeDuration: -.5, powerOverload: 1 }, text: ["{localEsIncreased%}% increased Energy Shield", "20% chance to gain a Power Charge when you deal damage", "{spellPerPower%}% increased Spell Damage per Power Charge", "50% reduced Charge Duration", "You are Shocked when you reach maximum Power Charges"], flavor: "Tarnoan glass drinks the light until it can hold no more." },
    taerkansDetermination: { name: "Taerkan's Determination", tier: 1, classes: ["witch"], slot: "offhand", type: "Shield", baseName: "Grave-Warded Shield", base: { block: 13, energyShield: 24, elementalRes: 8 }, pool: "es", level: 49,
        effect: { localEsIncreased: [1, 1.4], chaosResFlat: [18, 23], chaosNoBypassLow: 1, spellPerEs: .01 }, text: ["{localEsIncreased%}% increased Energy Shield", "+{chaosResFlat}% to Chaos Resistance", "Chaos Damage does not bypass Energy Shield while on Low Life (below 50% Life)", "1% increased Spell Damage per 400 maximum Energy Shield"], flavor: "Taerkan starved, rotted and refused. The shield remembers only the refusing." },
    gravewakesKnell: { name: "Gravewake's Knell", tier: 1, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Prismatic Amulet", base: { str: [10, 15], dex: [10, 15], int: [10, 15] }, pool: "accessory",
        effect: { knell: 1 }, text: ["Each kill tolls the bell: gain a Toll for 5 seconds, up to 10 (every kill refreshes them all)", "Each Toll grants 3% more Damage and +2% increased Attack and Cast Speed"], flavor: "Every soul in the Gravewake hears it. Only the living mistake it for a warning." },
    gravecallersTalon: { name: "Gravecaller's Talon", tier: 1, classes: ["ranger"], slot: "weapon", type: "Claw", baseName: "Imperial Claw", hands: 1, base: { damage: 9, crit: 3 }, pool: "attack",
        effect: { openingCrit: 1, killExplode: [.15, .2], critFlat: [3, 5] }, text: ["Hits against enemies at 90% Life or more always critically strike", "Enemies you kill with a hit explode, dealing {killExplode%}% of their Maximum Life to the next enemy", "+{critFlat}% Critical Strike Chance"], flavor: "The first wound is a question. The corpse is the answer." },
    foundingStone: { name: "The Founding Stone", tier: 1, classes: ["marauder"], slot: "weapon", type: "Maul", baseName: "Coronal Maul", hands: 2, base: { damage: 11 }, pool: "attack",
        effect: { maxEndurance: 1, enduranceWhenHit: .3, enduranceDamageMore: [.04, .06] }, text: ["+1 Maximum Endurance Charges", "When you are hit, 30% chance to gain an Endurance Charge", "Deals {enduranceDamageMore%}% more Damage per Endurance Charge"], flavor: "General Tare pried the first stone of Tarefall from a Tarnoan prison hulk. Then he put a handle on it." },
    taerkansCrown: { name: "Taerkan's Restless Crown", tier: 1, classes: ["witch"], slot: "helmet", type: "Circlet", baseName: "Hubris Circlet", base: { energyShield: 14 }, pool: "es",
        effect: { maxPower: 1, powerOnKill: 1, esOnKill: [.04, .06] }, text: ["+1 Maximum Power Charges", "Gain a Power Charge when you kill an enemy", "Recover {esOnKill%}% of Maximum Energy Shield when you kill an enemy"], flavor: "The exiles who put Taerkan down buried his crown apart from his body. It found its way back to the living anyway." },
    laaksEndlessMarch: { name: "Laak's Endless March", tier: 1, classes: ["ranger"], slot: "boots", type: "Boots", baseName: "Slink Boots", base: { evasion: 12 }, pool: "evasion",
        effect: { maxFrenzy: 1, chargeDuration: [.5, .8], frenzyDamageMore: [.03, .04] }, text: ["+1 Maximum Frenzy Charges", "+{chargeDuration%}% increased Charge Duration", "Deals {frenzyDamageMore%}% more Damage per Frenzy Charge"], flavor: "A thousand kills by nightfall, a few hours' sleep, and the boots were already laced." },
    headhunter: { name: "Laak's Logic", tier: 0, classes: ["marauder", "witch", "ranger"], slot: "belt", type: "Belt", baseName: "Leather Belt", base: { life: 10 }, pool: "accessory",
        effect: { headhunter: 1 }, text: ["When you kill a Rare monster, gain its modifiers for 20 seconds", "Stacks without limit"], flavor: "Once you have their head, you have their soul." },
    mageblood: { name: "Atanhoa Clasp", tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "belt", type: "Belt", baseName: "Heavy Belt", base: { str: [10, 15] }, pool: "accessory",
        effect: { elementalResFlat: 50, passiveMore: 1 }, text: ["+50% to All Elemental Resistances", "Passive tree bonuses are doubled"], flavor: "The power that was theirs is now your own." },
    cosmicPendant: { name: "Cosmic Pendant", tier: 0, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Onyx Amulet", base: { allAttributes: [15, 25] }, pool: "accessory",
        effect: { elementalFree: 1, elementalMore: .5, elementalSpeed: .15 }, text: ["Elemental Skills have no Mana cost", "Elemental Skills deal 50% more Damage", "Elemental Skills have 15% increased Attack and Cast Speed"], flavor: "Forged in the heart of a star, it burns eternal." },
    labyrinthEye: { name: "Eye of the Labyrinth", tier: 0, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Moonstone Ring", base: { mana: 7 }, pool: "accessory",
        effect: { maxEndurance: 1, maxFrenzy: 1, maxPower: 1, linkedCharges: 1 }, text: ["+1 Maximum Endurance, Frenzy and Power Charges", "When you gain an Endurance, Frenzy or Power Charge, gain one of each type"], flavor: "The Atanhoa built the Labyrinth to watch what survived it. This is how they watched." },
    atansEye: { name: "Atan's Eye", tier: 0, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Ring", base: {},
        effect: { mirrorRing: 1 }, text: ["Mirrors the effects of the opposite Ring"], flavor: "Slipping on this ring brings about a phantom sensation on the other hand. Peculiar." },
    // Legendary Uniques (`legendary: true`): only one can be worn at a time, and they never roll from the tier odds;
    // each drops from LEGENDARY_UNIQUE_CHANCE of map uniques instead (see makeUnique). Atanhoa Clasp is one too.
    dransHeartstone: { name: "Dran's Heartstone", tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { heartstone: .5 }, text: [`Damage from Hits that reaches your Life is taken over ${HEARTSTONE_SECONDS} seconds instead`, "Killing an enemy removes {heartstone%}% of the Damage still to be taken"], flavor: "For four hundred and twenty years it has kept beating. Nothing on Gravewake has made it stop." },
    taerkansEmber: { name: "Taerkan's Undying Ember", tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Agate Amulet", base: { str: [10, 15], int: [10, 15] }, pool: "accessory",
        effect: { dotFaster: 1, ailmentSpread: 1 }, text: ["All damage-over-time effects deal their damage 100% faster", "When a pack dies, every ailment on it passes to the next pack, resetting the duration"], flavor: "They burned his body and scattered the ash. Every fire on Gravewake has whispered his name since, and none of them have ever truly gone out." },
    haurethsChain: { name: "Haureth's Chain of Office", tier: 0, legendary: true, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Prismatic Amulet", base: { str: [10, 15], dex: [10, 15], int: [10, 15] }, pool: "accessory",
        effect: { runeMore: 1, runeSlot: 1 }, text: ["Runic Supports are twice as effective", "+1 Secondary Rune slot"], flavor: "The Emperor has not been seen in decades. His chain of office still opens every door in Tarno." },

    // Filling the slot and mechanic gaps (2026-10-27, T2–T4): gloves for each class, a Marauder helmet, Ranger
    // body armour and quiver, Marauder and Witch boots, a one-handed Mace, a two-handed Sword, and Poison, Freeze and
    // Stagger items. Tuned to sit inside their tier's range against well-rolled Rares.
    dransGrasp: { name: "Dran's Grasp", tier: 2, level: 28, classes: ["marauder"], slot: "gloves", type: "Gloves", baseName: "Ancient Gauntlets", base: { armour: 18 }, pool: "armour",
        effect: { lifeLeech: [.01, .015], flatPhysAttack: [12, 20] }, text: ["Leech {lifeLeech%}% of Damage dealt as Life", "Adds +{flatPhysAttack} Physical Damage to Attacks"], flavor: "Whatever it grips, it keeps." },
    lostOnesVenomgrips: { name: "Lost One's Venomgrips", tier: 2, level: 28, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Eelskin Gloves", base: { evasion: 15, crit: 1 }, pool: "evasion",
        effect: { poisonMore: [.35, .5], chaosResFlat: [10, 15] }, text: ["Your Poisons deal {poisonMore%}% more Damage", "+{chaosResFlat}% to Chaos Resistance"], flavor: "Lost One children are taught which frogs to lick, and which to milk." },
    taerkansRimegrasp: { name: "Taerkan's Rimegrasp", tier: 2, level: 28, classes: ["witch"], slot: "gloves", type: "Wraps", baseName: "Sorcerer Wraps", base: { mana: 7, energyShield: 12 }, pool: "es",
        effect: { coldChill: 1, coldFreeze: [.08, .12], castSpeedIncreased: [.06, .1] }, text: ["Your Cold hits Chill the enemy for 2 seconds", "Your Cold hits have a {coldFreeze%}% chance to Freeze for 1 second (half as often against bosses)", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "He froze the Jiiran shallows to walk to Gravewake. The ice never fully thawed." },
    laaksFists: { name: "Laak's Fists", tier: 3, classes: ["ranger"], slot: "gloves", type: "Gloves", baseName: "Archer's Gloves", base: { evasion: 7, crit: 1 }, pool: "evasion",
        effect: { critMulti: [.1, .15], attackSpeedIncreased: [.04, .06], elementalResFlat: [10, 15], rarePackPhys: 1 }, text: ["+{critMulti%}% to Critical Strike Multiplier", "+{attackSpeedIncreased%}% increased Attack Speed", "+{elementalResFlat}% to All Elemental Resistances", "+1 Physical Damage added to Attacks permanently for every Rare Pack Killed"], flavor: "These ornate gloves are marred with the blood of a thousand hunts." },
    taresCommandHelm: { name: "Tare's Command Helm", tier: 3, level: 28, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Close Helmet", base: { armour: 25 }, pool: "armour",
        effect: { maxEndurance: 1, lifeIncreased: [.06, .1] }, text: ["+1 Maximum Endurance Charges", "+{lifeIncreased%}% increased Maximum Life"], flavor: "The General wore it the day he turned his ship around." },
    laaksHuntingLeathers: { name: "Laak's Hunting Leathers", tier: 2, level: 28, classes: ["ranger"], slot: "armor", type: "Leather Armor", baseName: "Thief's Garb", base: { evasion: 36 }, pool: "evasion",
        effect: { evasionIncreased: [.4, .6], attackSpeedIncreased: [.08, .12] }, text: ["+{evasionIncreased%}% increased Evasion Rating", "+{attackSpeedIncreased%}% increased Attack Speed"], flavor: "Patched a thousand times. Every patch a different monster." },
    scowlfootsHarpoonQuiver: { name: "Scowlfoot's Harpoon Quiver", tier: 3, level: 28, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Penetrating Quiver", base: { speed: 4, evasion: 6 }, pool: "evasion",
        effect: { critMulti: [.25, .35], physIncreased: [.2, .3], lifeFlat: [50, 80] }, text: ["+{critMulti%}% to Critical Strike Multiplier", "+{physIncreased%}% increased Physical Damage", "+{lifeFlat} to Maximum Life"], flavor: "Made for whales. Used on prison guards." },
    makoanTideWalkers: { name: "Makoan Tide-Walkers", tier: 4, level: 28, classes: ["marauder"], slot: "boots", type: "Boots", baseName: "Antique Greaves", base: { armour: 18 }, pool: "armour",
        effect: { enduranceWhenHit: [.1, .15], lifeIncreased: [.05, .08] }, text: ["When you are hit, {enduranceWhenHit%}% chance to gain an Endurance Charge", "+{lifeIncreased%}% increased Maximum Life"], flavor: "Makoans walk the reef at low tide. The reef has learned to hold still." },
    grimrotsGravewalk: { name: "Grimrot's Gravewalk", tier: 4, level: 28, classes: ["witch"], slot: "boots", type: "Slippers", baseName: "Satin Slippers", base: { energyShield: 12 }, pool: "es",
        effect: { esIncreased: [.12, .18], castSpeedIncreased: [.06, .1] }, text: ["+{esIncreased%}% increased Maximum Energy Shield", "+{castSpeedIncreased%}% increased Cast Speed"], flavor: "She paced the battlefield after every fight. Wherever she stepped, something stood back up." },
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
    taerkansRitualFetish: { name: "Taerkan's Ritual Fetish", tier: 3, level: 28, classes: ["witch"], slot: "amulet", type: "Amulet", baseName: "Citrine Amulet", base: { int: [10, 15] }, pool: "accessory",
        effect: { maxPower: 1, spellPerPower: [.05, .07], esIncreased: [.1, .15] }, text: ["+1 Maximum Power Charges", "+{spellPerPower%}% increased Spell Damage per Power Charge", "+{esIncreased%}% increased Maximum Energy Shield"], flavor: "Jiiran bone, Gravewake blood, and one of Taerkan's teeth. The tooth is the part that hums." },
    laaksTallyQuiver: { name: "Laak's Tally Quiver", tier: 1, level: 40, classes: ["ranger"], slot: "offhand", type: "Quiver", baseName: "Ornate Quiver", base: { evasion: 8 }, pool: "evasion",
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
    dransEye: { name: "Dran's Eye", tier: 2, level: 48, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { critMulti: .2, itemFind: .15, chaosTaken: .15 }, text: ["+20% to Critical Strike Multiplier", "+15% increased chance to find Items", "You take 15% increased Chaos Damage"], flavor: "Four hundred and twenty years of watching, pried from the socket of an Atanho construct. It has not stopped watching." },
    taerkansFall: { name: "Taerkan's Fall", tier: 2, level: 37, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Crimson Jewel", base: {}, pool: "jewel",
        effect: { killExplode: .15, explodeBurn: .03, noBlock: 1 }, text: ["Enemies you kill explode, dealing 15% of their Maximum Life to the next enemy", "The explosion also Burns that enemy for 8 seconds, dealing 3% of the explosion's damage per second", "You cannot Block"], flavor: "When the exiles finally put Taerkan down, his ritual fire went everywhere at once." },
    grimrotMethods: { name: "Grimrot Methods", tier: 1, level: 48, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Cobalt Jewel", base: {}, pool: "jewel",
        effect: { esIncreased: .1, treeLifeToEs: 1 }, text: ["+10% increased Maximum Energy Shield", "Flat Life from your Passive Tree grants that much Energy Shield instead", "% increased Life from your Passive Tree makes Energy Shield recharge that much faster instead"], flavor: "Taela Grimrot never trusted flesh. Her notes on replacing it run to nine volumes." },
    laaksSleeplessEye: { name: "Laak's Sleepless Eye", tier: 1, level: 42, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { maxFrenzy: 1, chargeDuration: [.2, .3] }, text: ["+1 Maximum Frenzy Charges", "+{chargeDuration%}% increased Charge Duration"], flavor: "A few hours of sleep a night, and even then one eye stayed open." },
    atansTear: { name: "Atan's Tear", tier: 0, level: 45, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Jewel", baseName: "Viridian Jewel", base: {}, pool: "jewel",
        effect: { damageMore: [1.25, 1.45], lifeMore: [1.25, 1.45], esMore: [1.25, 1.45] }, text: ["Deals {damageMore%more}% more Damage", "{lifeMore%more}% more Maximum Life", "{esMore%more}% more Maximum Energy Shield"], flavor: "Atan has one eye, and it has wept exactly once. Gravewake is what grew where the tear fell." },
    // Chase Heirlooms: not jewels, no random mods; fixed stats and one unique effect. CHASE_HEIRLOOM_WEIGHT sets their odds.
    idolOfTheFeline: { name: "Idol of the Feline", tier: 1, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Idol", baseName: "Ancient Idol", base: {}, mods: 0,
        effect: { attackSpeedIncreased: .2, evasionIncreased: .2, maxResAll: 2, felineCrit: 1 }, text: ["+20% increased Attack Speed", "+20% increased Evasion Rating", "+2% to all Maximum Elemental Resistances", "Taking a Critical Hit grants your class's maximum Charges and 100% increased Evasion Rating for 3 seconds (15 second cooldown)"], flavor: "It sleeps in the sun all day, and still it is never caught." },
    idolOfTheCanine: { name: "Idol of the Canine", tier: 1, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Idol", baseName: "Ancient Idol", base: {}, mods: 0,
        effect: { physIncreased: .4, attackSpeedIncreased: .1, lifeIncreased: .2, missingLifePhys: 1 }, text: ["+40% increased Physical Damage", "+10% increased Attack Speed", "+20% increased Maximum Life", "1% increased Physical Damage for every 1% of your Life missing"], flavor: "The pack bites hardest when it bleeds." },
    idolOfTheFox: { name: "Idol of the Fox", tier: 1, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Idol", baseName: "Ancient Idol", base: {}, mods: 0,
        effect: { castSpeedIncreased: .25, esIncreased: .3, maxResAll: 2, foxEcho: .2 }, text: ["+25% increased Cast Speed", "+30% increased Maximum Energy Shield", "+2% to all Maximum Elemental Resistances", "Spells have +20% chance to be cast twice; that repeat targets a random monster"], flavor: "Two tracks in the snow, and neither one leads to it." },
    unstableDynamo: { name: "Unstable Dynamo", tier: 2, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { actionSpeedIncreased: [.12, .15], dynamo: 1.5 }, text: ["+{actionSpeedIncreased%}% increased Attack and Cast Speed", "Every 3rd hit Shocks the enemy and deals Lightning Damage equal to 150% of your weapon's Base Damage"], flavor: "Atanho engineers built it to power a city. It has been trying to get out ever since." },
    leechVessel: { name: "Leech Vessel", tier: 2, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { lifeIncreased: [.1, .15], bloodReserve: .02 }, text: ["+{lifeIncreased%}% increased Maximum Life", "2% of Damage you deal is stored as Blood Reserve, up to 50% of your Maximum Life", "Taking lethal damage with a full Blood Reserve consumes it: you survive at 1 Life and are immune to damage for 2 seconds"], flavor: "Something inside it is still drinking." },
    scryersMonocle: { name: "Scryer's Seeing Monocle", tier: 2, level: 40, chase: true, classes: ["marauder", "witch", "ranger"], slot: "heirloom", type: "Relic", baseName: "Heirloom Relic", base: {}, mods: 0,
        effect: { attributesFlat: [10, 20], itemQuantity: -.1, autoIdentify: 1 }, text: ["+{attributesFlat} to All Attributes", "10% reduced Quantity of Items found", "Items dropped by monsters arrive identified, at no cost"], flavor: "The lens shows what a thing is. It does not show you less of it." },
    // ----- Labyrinth Depths uniques (`depths`) -----
    // They drop only from Depths bosses (see js/depths.js), never from monsters, Treasures or Rajan.
    // setEffect / setText: extra effects while another Depths Unique is also equipped.
    // craftable: random mods roll and craft like a Rare's (bench, Havoc, Augmentation, Void, Holy, Ascendant,
    // Transcendent); the unique effect can never change, and it can't be interwoven or mirrored.
    labyrinthsLodestar: { name: "Labyrinth's Lodestar", tier: 1, depths: true, craftable: true, classes: ["marauder", "witch", "ranger"], slot: "amulet", type: "Amulet", baseName: "Onyx Amulet", base: { allAttributes: [15, 25] }, pool: "accessory",
        effect: { depthsShrines: 1, depthsModBoost: .5 }, text: ["Your Labyrinth Depths hand has +1 Attunement Shrine", "Random modifiers on your equipped Depths Uniques are 50% stronger"], flavor: "Arkea drew every hall. This is the needle she drew them with." },
    atanhoaCoin: { name: "Atanhoa Coin", tier: 1, depths: true, craftable: true, classes: ["marauder", "witch", "ranger"], slot: "ring", type: "Ring", baseName: "Gold Ring", base: { itemRarity: [.15, .2] }, pool: "accessory",
        effect: { depthsPathCurrency: 1, depthsPathRarity: .5 }, text: ["Monsters on Labyrinth Depths paths drop 100% more Currency", "+50% Item Rarity on Labyrinth Depths paths"], flavor: "Qualikan came for the Atanhoa's gold. He found it, and it found him." },
    drownedWardensShield: { name: "Drowned Warden's Shield", tier: 1, depths: true, classes: ["marauder", "witch"], slot: "offhand", type: "Shield", baseName: "Champion Kite Shield", base: { block: 10, armour: 22, energyShield: 10 }, pool: "shield",
        effect: { localDefenceIncreased: [.7, 1], blockPerEsRegen: 1 }, setEffect: { esRegenIncreased: .25 },
        text: ["{localDefenceIncreased%}% increased Armour and Energy Shield", "+1% Chance to Block per 1.5% of maximum Energy Shield regenerated per second, up to 12%"], setText: ["25% increased Energy Shield regeneration rate"], flavor: "Drinnar still walks his rounds. Nothing passes that he can see." },
    anvilShard: { name: "Anvil Shard", tier: 2, depths: true, classes: ["marauder"], slot: "weapon", type: "Axe", baseName: "Despot Axe", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"],
        effect: { localPhysIncreased: [.9, 1.3], physToFire: .15 }, setEffect: { depthsExplode: .15 },
        text: ["{localPhysIncreased%}% increased Physical Damage", "15% of Physical Damage converted to Fire Damage"], setText: ["Enemies you kill have a 15% chance to explode, carrying the overkill and 5% of their Life into the next enemy as Fire Damage"], flavor: "Whatever Taravan forges, the Labyrinth melts down by morning. Except this." },
    chaosHarness: { name: "Chaos Harness", tier: 1, depths: true, classes: ["witch"], slot: "belt", type: "Belt", baseName: "Crystal Belt", base: { energyShield: 12 }, pool: "es",
        effect: { esFlat: [40, 70], chaosIncreased: [.15, .2], esOnKill: [.03, .04] }, setEffect: { esIncreased: .2 },
        text: ["+{esFlat} to maximum Energy Shield", "{chaosIncreased%}% increased Chaos Damage", "Recover {esOnKill%}% of Maximum Energy Shield when you kill an enemy"], setText: ["20% increased maximum Energy Shield"], flavor: "Yartern's draught let him survive the Labyrinth. It is also why he can't leave." },
    reverberationRod: { name: "Reverberation Rod", tier: 1, depths: true, classes: ["witch"], slot: "weapon", type: "Wand", baseName: "Prophecy Wand", hands: 1, base: { spellDamage: 9 }, pool: "caster",
        effect: { spellIncreased: [.3, .5], castSpeedIncreased: [.12, .16], esMore: .9 }, setEffect: { spellPerPackMember: .05 },
        text: ["{spellIncreased%}% increased Spell Damage", "{castSpeedIncreased%}% increased Cast Speed", "{esMore%less}% less maximum Energy Shield"], setText: ["5% increased Spell Damage per living member of the pack you're fighting"], flavor: "Frasik's notes hum when you hold it. The Labyrinth is listening." },
    hordethinner: { name: "Hordethinner", tier: 1, depths: true, classes: ["ranger"], slot: "weapon", type: "Bow", baseName: "Spine Bow", hands: 2, base: { damage: 11 }, pool: "attack", poolExclude: ["localPhysPct"],
        effect: { localPhysIncreased: [1.4, 1.6], adrenalineOnCrit: 1 }, setEffect: { physIncreased: .25 },
        text: ["{localPhysIncreased%}% increased Physical Damage", "Critical Strikes grant Adrenaline for 5 seconds"], setText: ["25% increased Physical Damage"], flavor: "Klantak strung it with something he skinned. It still twitches." },
    fatebreaker: { name: "Fatebreaker", tier: 1, depths: true, classes: ["marauder"], slot: "helmet", type: "Helmet", baseName: "Eternal Burgonet", base: { armour: 30 }, pool: "armour",
        effect: { localDefenceIncreased: [1, 1.2], physDrFlat: .1, regenIncreased: .1 }, setEffect: { regenIncreased: .4 },
        text: ["{localDefenceIncreased%}% increased Armour", "+10% Physical Damage Reduction", "10% increased Life Regeneration rate"], setText: ["40% increased Life Regeneration rate"], flavor: "Ossik built it as a shrine for one. He never said who." },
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
// with the same total Life, damage, XP and loot as before. On-kill effects trigger once per pack.
const PACK_MIN = 3, PACK_MAX = 5,
    // Skill `target`: "aoe" also hits every other standing pack member for AOE_SPLASH of the hit;
    // "chain" also hits up to CHAIN_TARGETS more members for CHAIN_SPLASH each. No target = single target,
    // which deals SINGLE_TARGET_MORE more damage instead.
    AOE_SPLASH = .4,
    CHAIN_SPLASH = .5,
    CHAIN_TARGETS = 2,
    SINGLE_TARGET_MORE = .4,
    // Stat stackers (effects.statMore): that much more damage per STAT_STACK_POINTS of the skill's attribute.
    STAT_STACK_POINTS = 10;
// Rare packs only appear from this character level, once you have the damage and defences to answer them.
const RARE_MONSTER_MIN_LEVEL = 4;
const MONSTER_RARITY_CHANCE = { magic: .08, rare: .015, mapMagic: .12, mapRare: .03, mapRarePerTier: .004 },
    monsterRarityRewards = {
        Normal: { life: 1, damage: 1, xp: 1, loot: 1, rarity: 0 },
        Magic: { life: 1.5, damage: 1.1, xp: 1.5, loot: 1.5, rarity: .25 },
        Rare: { life: 2.5, damage: 1.25, xp: 2.5, loot: 3, rarity: .75 }
    },
    rareNameStarts = ["Grave", "Gloom", "Rot", "Ash", "Bone", "Blight", "Dread", "Hollow", "Grim", "Vile", "Storm", "Murk"],
    rareNameEnds = ["reaver", "maw", "fang", "shade", "ripper", "howl", "gore", "spawn", "wail", "thorn", "grasp", "brood"];
