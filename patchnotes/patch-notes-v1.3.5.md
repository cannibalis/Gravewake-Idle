# Gravewake v1.3.5 - Update

Everything that changed since v1.3.

## New Content

- **The Atanhoa Web is now one shared passive tree for every class.** Six attribute sectors sit around the centre: Intelligence at the top, Dex / Int, Dexterity, Str / Dex, Strength and Str / Int. Each class starts in its own sector and can travel anywhere.
- **Every node has one job.** Roads carry defences and attributes, Notables and Masteries carry the power, and Keystones are trade-offs. Strength is Life, Armour, two-handed weapons and Physical; Dexterity is Bows, Evasion and Critical Strikes; Intelligence is Spells, Energy Shield, Lightning and Cold; Str / Dex is dual wielding, one-handed speed and Leech; Dex / Int is Chaos and damage over time; Str / Int is Block and Fire.
- Every second road node is an attribute node (+10 in a pure sector, +5 / +5 in a hybrid); the others carry the sector's defences. Where a hybrid sector meets a pure one, a short inner-ring **Crossroads** carries the defence that sector lacks. **Beef, Lithe and Learned** give +20 Strength, Dexterity or Intelligence on their own spurs.
- **Masteries.** Each outer cluster has a Mastery crest. Taking any of its Notables opens it: pick one of four effects for free, and change it later for 5,000 gold. Each effect can be held once. Some need a weapon: Bow Mastery a Bow, Attack Mastery a one-handed weapon (without it the effect switches off and you can choose again for free). New Affliction Mastery in Dex / Int: damage over time, Chaos Damage, 15% longer damage over time or Chaos leech. Chaos Mastery's third effect is also 15% longer damage over time.
- **Keystones are trade-offs.** On the rim: Chaos Inoculation, Elemental Overload, Glass Cannon, Void Pact, Acrobatics, Rampage, Deadeye, Tribal Fury, Brute's Covenant, Iron Bulwark and Mind Over Matter. On short spurs: Zealot's Oath, Iron Reflexes, Resolute Technique, Unflinching, Recoup, Perfect Agony and Blood Magic. The old Keystones without a drawback (Echoing Incantation, Barrage, Whirling Death, Folk Hero, Unbreakable, Plaguewind) are now Notables.
- **New Keystones:**
  - Brute's Covenant: 30% more Physical Damage with Melee Attacks; you deal no non-Physical Damage, hits or damage over time.
  - Resolute Technique: 20% more Attack Damage; your hits can't be Critical Strikes.
  - Unflinching: no single Hit takes more than 20% of your maximum Life; 15% less Life Regeneration.
  - Iron Reflexes: your Evasion Rating also counts as Armour; -35% to maximum Evade chance.
  - Elemental Overload: Critical Strikes grant 40% more Fire, Cold and Lightning Damage for 8 seconds; your Critical Strikes deal no extra damage.
  - Zealot's Oath: Life Regeneration applies to Energy Shield instead; you don't regenerate Life.
  - Recoup: 30% of the Life you lose to Hits is recovered over 4 seconds.
  - Perfect Agony: your damage over time is as strong as if every hit were a Critical Strike, with half your Critical Strike Multiplier; your hits deal 10% less damage.
  - Blood Magic: skills cost Life instead of Mana, and you have no Mana, so Raise Army keeps a single minion.
  - Might Unbound, Flowing Form and Mind Ascendant (one step past Beef, Lithe and Learned): 1% increased Damage per 5 of that attribute above 250, with no cap. Might Unbound: Strength grants no Life or Armour. Flowing Form: Dexterity grants no Evasion, and -5% to maximum Evade chance. Mind Ascendant: Intelligence grants no Energy Shield and half the Mana; can't be held with Blood Magic.
- **New Notables:** Emberweaver (was Elemental Attunement, 25% increased Fire Damage), Stormweaver (25% Lightning, 15% Shock effect) and Frostweaver (25% Cold); Blightweaver (was Arcane Torrent, 25% Chaos); Malediction and Entropy (Chaos and damage over time); Firestarter and Pyromancer (Str / Int); Vigour (Strength); Fervour (Str / Dex); Frost Fletching (22% Cold, 6% bow damage) and Rimeblood (20% Cold) give Ranger and Marauder an early Cold home. Elemental Mastery, Brute Force and Entropy Barrier are gone. New stat: increased Damage over Time.
- **Skill rework.** 37 skills become 28: Marauder 9, Ranger 10, Witch 9. Every skill is single target or area, and each damage type a class uses has one of each. A Strike is single target, faster and good against bosses; a Slam is area, slower and good for clear. Characters on a removed skill move to its closest replacement, and that skill's runes are refunded.
  - Marauder (Physical, Fire, Cold): Heavy Strike, Sundering Slam (was Sunder), Molten Strike, Blazing Slam (was Bloodfire Slam), Glacial Hammer, **Frostquake Slam (new)**, Retaliate (was Riposte), Shield Crash (was Shield Bash), Rending Strike (was Bone Rend).
  - Ranger (Physical, Lightning, Cold, Chaos): Frenzy, **Rending Slice (new)**, **Arrowhail (new)**, Whirling Blades, Lightning Arrow, Tornado Shot, **Hoarfrost Arrow (new)**, Ice Shot, Viper Strike, Toxic Rain.
  - Witch (every element): Spark (now the starting skill), Storm Lance, Frostbolt, **Freeze Snap (new)**, Firebolt (was Fireball), Firestorm, Essence Drain, Death Contagion (was Plague Nova), Raise Army.
  - Removed: Earthshatter, Infernal Blow and Lacerate (to Sundering Slam, Blazing Slam and Rending Strike), Bonecrusher (to Glacial Hammer), Puncturing Shot and Barrage (to Arrowhail), Snipe (to Hoarfrost Arrow), Heavy Shot (to Frenzy), Phantom Lash (to Rending Slice), Arc (to Spark), Void Blast (to Essence Drain), Glacial Spike (to Frostbolt), Incinerate (to Firebolt), Rime Nova (to Freeze Snap).
- New skills:
  - Frostquake Slam (Marauder, Cold area): Chills, with a 10% chance to Freeze for 1 second.
  - Rending Slice (Ranger, Dagger / Claw, Physical single target): strikes twice per attack, each strike dealing 55% damage and rolling its own critical strike.
  - Arrowhail (Ranger, Bow, Physical area): 3 arrows, each dealing 35% damage and causing Bleeding (15% of the hit each second for 3 seconds, up to 3 bleeds).
  - Hoarfrost Arrow (Ranger, Bow, Cold single target): Chills, +5% Critical Strike Chance, and 50% increased Critical Strike Chance against Chilled enemies.
  - Freeze Snap (Witch, Cold area): Chills, with a 15% chance to Freeze for 1 second.
- Six attribute-stacking Uniques, each needing a lot of its attribute: Kilnheart (T4 Marauder two-handed axe, 300 Strength: Fire Attacks gain 1 to 3-4 added Fire Damage per 10 Strength), Stormquill (T4 Witch wand, 300 Intelligence: Lightning Spells), Thunderstring (T3 Ranger bow, 325 Dexterity: Lightning Attacks), Stormbreaker Grips (T2 Marauder gloves, 350 Strength: 30% of Physical converted to Lightning, Lightning Attacks), Rimefletch Quiver (T2 Ranger quiver, 350 Dexterity: Cold Attacks) and The Pyre Sermon (T1 Witch staff, 400 Intelligence: Fire Spells). The added damage only counts for the part of a skill's damage that is that element. Minions gain nothing from them.
- New prefix, **increased Elemental Damage with Attack Skills** (Fire, Cold and Lightning): on rings, amulets, belts and martial gloves (6-15%), and on jewels (8-20%).
- New Secondary Rune, **Rune of Fortitude** (Utility): 50% increased effect of Fortify, and Melee hits have a 25% chance to Fortify you.
- **Motes on the cursor.** Left- or right-click a Mote under Loot in your Inventory to hold it, then left-click an item to use it, as in PoE. Hold Shift to keep using it; a right-click, a click off gear, or Esc puts it back. Over an item, the Mote says why it can't be used there. Reflected, and Twisted on a worn item or a Unique, still ask for a second click.
- **Killing Blow Summary.** When you die, a window explains why: the damage you took and over how long, split by damage type, with a breakdown of what each of your defences kept off (hover a type to see it). It also shows the monsters that hit you (the killer marked ✝) and their Buffs and your Debuffs on them. It can be dragged and pinned, stays in your save until you dismiss it, and refreshes with each new death while Auto-Resume is on.

## Gameplay & Balance

- **Passive points:** 1 per level, plus 2 / 4 / 2 / 4 / 4 extra at levels 10 / 20 / 30 / 40 / 50 (65 at level 50). No more level gates: Keystones, Dual Wield Training and maximum resistance nodes can be taken at any level, and there's no Keystone limit.
- Attribute requirements now apply to every class base (weapons, quivers, foci and shields included), using the same numbers as armour.
- **Attributes defend too.** Every 2 Strength gives +1 maximum Life and every 5 Strength 1% increased Armour. Every 2 Intelligence gives +1 maximum Mana and each point 0.15 Mana regenerated per second. Dexterity (Evasion) and Intelligence (Energy Shield) work as before.
- **Life per level depends on your class:** Marauder 18, Ranger 12, Witch 10 (was 13 for everyone). Life also moved onto the tree's roads: a typical level 50 Marauder ends with about 80-90% increased Life from the tree, a Ranger 50-60%, a Witch 10-20%.
- **Marauder:** regenerates 3% of maximum Life per second, and deals 17% more damage (was 20%). Melee hits without a shield grant Fortify (20% less damage taken from Hits for 4 seconds); with a shield, Blocks grant it.
- **Ranger:** leeches 1% of damage dealt as Life, damage over time included (every other leech counts hits only).
- **Chaos and Energy Shield:** 40% of a Chaos hit now lands on Energy Shield; the other 60% still skips it (it all skipped before). Chaos Inoculation still ignores Chaos; Taerkan's Determination still stops the skip.
- **Notables:**
  - Most Notables lost a little power (for example Echoing Incantation 15% (was 25%), Crushing Blows 24% Physical and 16% two-handed (was 30% and 20%), Killer Instinct +3% Critical Strike Chance (was 4%), Whirling Death 25% and 12% (was 30% and 15%)). Defensive Notables give % Life, % Armour or % Energy Shield instead of flat values. Thick Skin: 15% increased maximum Life (was 6% and 4% Elemental Resistance).
  - Barrage: Bow Attacks have a 15% chance to hit a second time. Folk Hero: Melee only, 15% chance to hit a second time and 8% increased Physical Damage.
  - Deep Well: 8% increased Spell Damage, 10% increased maximum Mana and 8% reduced Mana Cost. Toxic Tips: 16% increased Chaos Damage and 10% increased Damage over Time.
  - Ranger Life: the small nodes around Archery, Killer Instinct and Piercing Shots also give 2% increased maximum Life.
  - Storm Arrows is now **Storm Fletching**: 22% increased Lightning Damage, 6% increased Damage with bows, 15% increased Effect of Shock.
  - Archery: 20% increased Damage with bows and 4% increased Attack Speed. Piercing Shots: 18% and 10% increased Physical Damage. Steady Aim is now **Keen Edge**: 20% increased Physical Damage and 3% increased Attack Speed, any weapon. Their Leech is gone.
  - Sharpened Tips is now **Envenomed Tips**: +5 Physical Damage to Attacks and 18% increased Chaos Damage (was +6 Physical and +4 Dexterity).
  - Endless Fury is now **Afflicted Blade**: 6% increased Attack Speed while Dual Wielding, 12% increased Chaos Damage and 1% of Chaos Damage leeched as Life (was 7% Attack Speed and 4 Life Regeneration).
  - Twin Fury, Afflicted Blade and Dual Wield Training give dual wield speed rather than general Attack Speed. Titan's Grip adds 0.4% Leech. Titan's Grip and Crushing Blows' two-handed damage counts only with two-handed melee weapons, not bows.
  - Bone Breaker is now **Brutality**: 18% increased Physical Damage and +10% to Critical Strike Multiplier (was +3% Critical Strike Chance and +20% Multiplier).
  - Burning Blood: 22% increased Fire Damage (was 15%). Glacial Core: 22% increased Cold Damage (was 15% and 8% Elemental).
  - Warpaint: 8% increased maximum Life, +1 maximum Endurance Charge and 15% increased effect of Fortify.
  - Survivalist no longer gives +1% maximum resistance. Purity of Elements: +1% maximum resistance and +8% elemental resistance (was +2% and +5%).
  - Rampage: -15% Armour and -15% Evasion (was -25% Armour).
  - Glass Cannon: 50% more Critical Strike Chance with Spells; 20% less maximum Life and Energy Shield.
  - Deadeye: your Critical Strikes deal 30% more damage and non-critical hits 20% less.
  - Acrobatics: +10% to maximum chance to Evade and +5% chance to Evade; you have no Armour.
  - Mind Over Matter: 40% of damage taken is drained from Mana before Life.
  - Atanhoa Clasp no longer doubles anything on a Keystone.
- **Elemental and Chaos attacks scale with Physical too.** Molten Strike and Blazing Slam convert all their Physical damage to Fire, Glacial Hammer, Ice Shot and Frostquake Slam to Cold, Lightning Arrow and Tornado Shot (was 50%) to Lightning, and Viper Strike and Toxic Rain to Chaos. They keep Physical increases as well as their own type's. Rune of the Anvil and Path of Corruption turn the damage back into Physical (or Chaos) but keep the skill's own type's increases. A skill's own conversion comes before a rune's, so Rune of Kindling on Ice Shot stays Cold.
- **Skills scale less with their attribute,** since the tree gives far more attributes: Strength skills 30% lower and Dexterity skills 25% lower (Frenzy instead lost most of its Attack Speed from the tree). Intelligence skills are unchanged unless listed below.
- **Skill changes** (final values):
  - Heavy Strike: each Endurance Charge grants 4% increased Attack Speed with it.
  - Molten Strike: single target (no longer chains), every hit Ignites. Strength scaling 0.73 (was 1.70), mastered 1.38 (was 3.20).
  - Blazing Slam: no longer adds Life as damage; 50% chance to Ignite (20% of the hit each second for 3 seconds). Strength scaling 0.80 (was 1.20), mastered 1.30 (was 1.95).
  - Glacial Hammer: Strength scaling 1.06 (was 2.60), mastered 1.74 (was 4.30).
  - Retaliate: when you Block, you instantly strike back for 50% of the hit plus 1% per 1% chance to Block, at most once every 2 seconds. Its "more damage after a Block" is gone.
  - Shield Crash: now an area Slam that needs a shield, dealing 1% more damage per 1% chance to Block, with a 20% chance to Stagger. No longer adds Armour as damage.
  - Whirling Blades: each kill grants Momentum, 10% increased Attack Speed for 3 seconds.
  - Lightning Arrow: single target; Dexterity scaling 0.77, mastered 0.94.
  - Tornado Shot: Dexterity scaling 0.80 (was 0.85), mastered 1.00 (was 1.06).
  - Ice Shot: Dexterity scaling 0.94 (was 1.30), mastered 1.14 (was 1.58).
  - Viper Strike: Dexterity scaling 0.89 (was 1.64), mastered 1.12 (was 2.09).
  - Toxic Rain: Dexterity scaling 0.49 (was 0.80), mastered 0.61 (was 0.99).
  - Spark: each Power Charge grants 4% increased Cast Speed with it.
  - Storm Lance: no longer gains more damage per Intelligence; it Shocks instead. Intelligence scaling 1.05, mastered 2.33.
  - Frostbolt: Intelligence scaling 1.22 (was 0.94), mastered 2.60 (was 2.00); its hit adds 5% of your maximum Energy Shield as damage, which damage increases don't scale.
  - Firebolt: Intelligence scaling 1.45 (was 1.00), mastered 3.10 (was 2.15).
  - Firestorm: Intelligence scaling 1.01 (was 0.70), mastered 2.16 (was 1.50).
  - Essence Drain: Drains deal 22% of the hit each second (was 50%), and spread to the next pack 25% of the time (was 40%). Spread Drains keep the time they had left and carry half their damage instead of restarting the whole stack, so stacks level off (also for Drains spread by Taerkan's Undying Ember, Ancestral Rites and Rune of the Carrier). Intelligence scaling 0.34 (was 0.36), mastered 0.72 (was 0.76). Rune of Soul Harvest adds 15% Drain per second (was 35%).
  - Raise Army: Skeletons deal 16% less damage, Wraiths 29% less, Mages 15% more, so the three level at a similar pace.
- Strikes have half the chance to make a slain pack explode (Rune explosions, The Executioner's, skill explosions).
- **Boss Freeze rule,** like the Stun rule: against bosses every Freeze has half its chance and lasts half as long (at least 1 second), and a Frozen boss can't be Frozen again for 10 seconds after. Taerkan's Rimegrasp and Rieuta's Last Gaze follow the same rule.
- **Extra hit chance is capped at 75%** (Folk Hero, Barrage, Echoing Incantation, Storm Fletching, repeat runes and the rest together). Twin Arrows still adds on top.
- **Clear speed is no longer capped at one pack a second.** Swings left over after a kill carry on into the next pack after a short walk. Fast, hard-hitting builds can clear two to three packs a second. The chain stops at bosses, Echoes, the end of a map or Depths tile, and a full Inventory.
- **You always strike first:** a new pack no longer gets a free hit before your first swing.
- **The campaign hits harder:** monster damage Zone 1 10 (was 8), Zone 2 47 (was 29), Zone 3 137 (was 78), Zone 4 260 (was 255). Zone 3 and 4 packs deal 15% more damage. Zone 5, map and Labyrinth Depths packs have 30% more Life and deal 15% more damage (bosses unchanged). The Marsh's Fen Stalker deals Cold damage.
- **Map pressure:** Labyrinth monsters gain 30% more Life per tier above 1 (was 15%) and 12% more damage (was 7%); Labyrinth bosses have 4 times the extra Life (was 2). The Depths get tougher too. Monster Accuracy rises 10% per tier above 1 and keeps growing in Infinite Tier and the Depths. Infinite monsters also grow 2% more per rank, compounding.
- **Runes:**
  - **Choose your Core Rune after the first pick.** Your first Core Rune is still picked from a random offer of 4. Respeccing it in Town (same gold) now lets you choose any of your skill's Core Runes instead of rolling a new offer. Changing skill makes the new skill's first pick random again. Your skill's signature rune must be found first: it turns up wherever Chase Runes do, or you can pick it from a random offer, where it stays rare. Either way it joins your Rune Collection, which now shows it.
  - Core Rune pools follow the new skills, with new pools for the five new skills. Ranger pools carry no Rune of Kindling, Marauder pools no Rune of Venom. Runes that turned an attribute, Life, Evasion or Energy Shield into damage are gone from Core pools. Reworked: Rune of the Cyclone and Rune of the Thunderlance (Lightning and Shock effect), Rune of the Bulwark and Rampart (no Armour as damage), Rune of the Frost Ward (Energy Shield only). New: Rune of the Twin Fangs, Rune of the Frost Wall, Rune of the Leech-Mother (longer Drains, replaces Contagion). Frostbolt's signature is now Rune of Black Ice.
  - Rune of Aptitude and Rune of the Kindled Beam are removed (a socketed one frees its slot). Rune of Retaliation is now Rune of the Shieldbearer.
  - Rune of the Anvil: your skill can no longer Ignite, Chill, Freeze or Shock.
  - Rune of Ruin: 15% less Cast Speed (was halved critical strike chance).
  - Rune of Sacrifice: when you lack the Mana, it takes 8% of maximum Life instead, never your last Life.
  - Rune of Blight: Poison deals 6% per second (was 12%).
  - Rune of the Carrier: spread ailments keep the time they have left instead of starting over, so Damage over Time no longer stacks without limit across packs.
  - Rune of the Trophy: the stolen Rare monster mod lasts 10 seconds (was 20).
- **Uniques brought into their tier's range:**
  - Path of Corruption: 1 to 10 Chaos Damage per 10 Strength (was 1 to 30). Its Ignites and Bleeds now deal Chaos damage instead of nothing.
  - Windcleaver: Cleaved adds 3% more critical strike damage per stack (was 10%).
  - Splintered Longbow: +10 to 14% Critical Strike Chance (was 40 to 50%).
  - Thousand Cuts: Bleeding for 20 to 25% of the hit (was 30 to 40%), +4 to 6% Critical Strike Chance (was 5 to 8%).
  - The Quill & Scroll: 15 to 20% increased Spell Damage (was 30 to 40%), 15 to 20% increased Cast Speed (was 40 to 50%).
  - Brawnhide Maul: 3 to 4% of Armour as Physical Damage (was 4 to 5%).
  - Hedgewitch's Cord: +8 to 12 Intelligence (was 10 to 15).
  - Heart of Dran: 25 to 30% increased maximum Life and -25% Block Chance (was +650 to 800 Life and "You cannot block").
  - Bloodgorger: 50% reduced Life Regeneration (was no Life Regeneration).
  - Tare's Last Stand: deals 30% less damage (was 60% less).
  - Embercore: -5% Cast Speed (was -10%).
  - Aegis Aurora: recover 25% of Armour on block (was 15%).
  - Lifesprig: Spells gain +9 to 13 base damage (was 7 to 10).
  - Hastened Gait: +10 to 15% to Chaos Resistance (was 2% of Life recovered on kill). Boots that already dropped roll the top value.
  - Tier 5 and 6 uniques roll one extra defence mod (Life, Energy Shield, Armour, Evasion, Block or a resistance), Tier 7 to 9 two. Weapons don't.
- **Herb Garden and Cult of Embers swapped their second bonus.** The Herb Garden regenerates 0.03% of maximum Life and 0.48 Mana per second per rank; the Cult gives +1.2 Spell Damage and 0.05% of maximum Energy Shield regenerated per second per rank. Your ranks are kept.
- **A full Inventory sends you home.** A drop with no room no longer gets thrown away while you fight on: your hero returns to Tarefall (in a map this spends a portal) and a window says why. Combat, maps and the Depths stay shut until you make room, and Auto-Run stops. With the Disenchanters' Shack taking overflow, drops go there as before.

## Quality of Life

- **Apply and Discard on the passive tree, as in PoE.** Clicking nodes only plans your changes: planned nodes pulse, and nothing changes your character until you click **Apply** under Passives Available (or press Enter). Hover Apply to see what all your changes do for your DPS and Effective Life. **Discard** (or Backspace) drops them, and so does leaving the tree. Click a planned node to take it back. Mastery picks and Brilliance nodes wait for Apply too. Hold **Ctrl** while clicking to take a node, or the whole path to it, and apply at once. Newly applied nodes click into place with a flash.
- **Respec mode on the passive tree.** A Respec button sits beside Reset Tree (hover it for the refund cost); nodes can only be refunded while it's on. Click a node you hold to mark it and everything that depends on it (click it again to keep it), then Apply, which shows the gold cost.
- **Auto-Fill Tomes.** A new tick under Auto-Run in the Map Device. While it and Auto-Run are on, the Map Device refills any Tome that ran out before the next map: the same Tome if you have one, else the next lower tier of that kind. If you have none left, a window lists it and Auto-Run keeps going.
- **Auto-Resume Combat.** A new Options tick, off by default. A few seconds after a death lands you in Tarefall, you head back out to the same zone or map on your own (the death still costs as before). It stays off for Hardcore and once a map runs out of portals, and opening anything in Town in those seconds keeps you there.
- **Tutorials search.** Type in the box at the top of the Tutorials to show every topic that mentions a word, with each match lit in gold.
- Item cards no longer carry a Mote rail, so brushing past items can't put a Mote on the wrong one. The Crafting Bench and Map Device keep theirs, now showing each Mote's icon with its count.

## UI

### General

- Passive tree: Mastery crests are hexagons that glow purple once chosen; clicking an open one shows each effect's DPS / Effective Life change, and its hover card shows only your pick and what changing it costs. Other classes' starts aren't drawn. The tree opens a little out from your class's start, on your first loops; search also finds Mastery effects, and Maximize now fills the whole screen. Zoomed out, each sector shows its title and what it's about past its Keystones; Keystone names appear from a fifth of full zoom, always in clear space beside their Keystone (never over a node, link or other name, moving aside when zooming out needs it) and Notable names from 40%, and names never shrink below a readable size. Borders and attribute letters show close up. A Notable or Keystone's hover card shows what it gives on its own, apart from the whole path to it.
- Passive tree page: the header row and the Milestones bar are gone, so the tree starts right under the Codex row and stands taller. A slim see-through bar along the tree's top holds your Infinite Tier progress (left corner, faint until hovered), the search (centre), your spent points and Brilliance Motes (right of it), and Respec and Reset Tree (right corner), with the zoom controls just below them. "Passives Available" shows under the search, in gold, only when you have points to spend. The Back button is gone: the Passives button on the Hero Bar leaves the tree.
- Brilliance now lives in your Heart: once it opens, your Heart in the passive tree wears a violet crest, and clicking it swaps the centre of the tree for your Path's tree on a dark disc with drifting violet smoke. Take and refund nodes there as before. Return brings the tree back, and Other Paths opens the Path picker. Your Heart's name hides while the disc is open. Searching for a Brilliance node opens the disc. The Brilliance section under the passive tree is gone; before Brilliance opens, your Heart's card says how to open it.
- Effect names on item cards (Shock, Chill, Freeze, Ignite, Poison, Bleed, Drain, Stun, Charges and more) are underlined with dots: hover one to see what it does.
- New buff tooltips for Fortify and Momentum.
- Detailed Stats shows the Life and Armour your Strength gives, the Mana and Mana Regeneration your Intelligence gives, and the 75% cap on extra hit chance.
- The New Game screen shows every class the same way: a Signature, a Strength and a Weakness.
- Tutorials updated for the shared tree, Masteries, Effects, Fortify, attributes and defences, Strikes, the boss Freeze rule, leech, the combat globes, using Motes and Infinite scaling.

### Hero Bar, Town and Change Skill

- Offence, Defence and Resistances on the Town hero card and the combat stats are underlined with dots. Click to open Inventory on the Detailed Stats tab.
- The Passives button icon is now a six-spoke web.
- The Town Upgrades panel is open by default, and each character remembers whether you hid it.
- Nothing covers the Hero Bar: floating windows stop at its divider line as they would at the screen edge.

### Inventory and Items

- Item icons sit in the bottom-left corner of tiles and worn item cards, clear of the padlock, and are smaller in the combat Inventory panel. Worn item cards on the paperdoll are 70% opaque.
- Magic and Rare items, maps and jewels are named after their mods, as in PoE: the strongest prefix names the front and the strongest suffix the back, and each name shows the mod's tier (a Holy flat Physical axe is Tyrannical, a Holy Strength item is of the Titan).
- Motes have their own section in the Loot column, below Gold: a grid of icons with counts and short names. Hover one for its full name and what it does.
- The Map Stash shows one tier at a time, as in PoE, with tabs for 1 to 10, Unique and Keys showing how many maps you hold of each. Map cards stay full size and the stash scrolls. Sell All still sells across every tier.
- Core Rune choices show "About +N% damage for your build", like Recommended Runes do for Secondary Runes.
- Wands, staves and scepters now show their total Spell Damage (local mods included) at the top of the item card, like martial weapons show their weapon damage. The base Spell Damage line below now shows the base value before local mods.

### Labyrinth, Maps and Combat

- **Combat globes.** With the Battleground on, your Life and Mana are two glass globes in its lower corners, with Energy Shield as a blue layer over Life (with Chaos Inoculation, the Life globe holds your Energy Shield) and reserved Mana as stone at the top of Mana. A 10-segment XP bar sits between them; hover it for XP per hour (or packs and Ranks per hour in Infinite Tier). Right-click a globe for Detailed Stats, Show / Hide Value and Scale. The Life, Mana and Energy Shield bars under your character are gone.
- The Battleground now reaches the left edge. Your stats move into a panel opened from the arrow at its top-left, which can pop out, be dragged anywhere and locked; Est. DPS and Effective Life can pop out on their own. Speed Up, the Battleground menu and Return to Town · Pause move onto the Battleground. With it minimized or off, the combat screen is laid out as before.
- The packs remaining meter has a new look: carved small capitals and a slim bronze bar marked in tenths.
- Essence Drain's Est. DPS now counts its Drains as they land against packs, so it no longer reads three times too high.

### Notifications

- Passive tree, Brilliance and Path errors now show as a brief toast inside the window you clicked in, instead of a bar above the tree.
- Treasure toasts can be clicked: right-click to open that Treasure, click to open the Loot column in your Inventory.

## Visuals & Art

- New passive tree backdrop, the Astrolabe: a hairline star chart with twinkling stars, drifting dust and the odd shooting star, replacing the old glows and motes. Reduce Motion freezes it; Reduce Effects hides the particles. Attribute nodes share one stone colour, damage over time nodes take Chaos's purple, and Keystones wear a gold rim and glow gold once held.
- Chosen Masteries pulse with a bright tracer, and search results beat with a ripple, so both are easy to spot even zoomed out. Unallocated connector lines are a muted gold.
- New icons for all twelve Motes, growing grander with rarity.
- Battleground screen shake no longer moves its text, Life bars, labels or banners.

## Performance & Saves

- Every character gets every passive point refunded once, with a note that the tree was rebuilt. Brilliance is untouched.

## Bug Fixes

- Raise Army with Rune of Sacrifice and a large army could stop casting for good, because the army's upkeep spent the Mana the cast needed.
- Dragging an item onto the paperdoll or back into the Inventory could leave it showing in both places, and the screen could wait for a click to catch up after any drag (gear, maps, Tomes, War Chest items) or after letting go outside the window.
- The enemy panel could keep saying "Combat paused" after you resumed the same fight.
