# Gravewake v1.3.6 - Update

Everything that changed since v1.3.5.

## New Content

- Auras: from level 10, hold one defensive aura at a time to patch a gap in your build. Each aura has five levels, I to V: it gains one at each Milestone (character level 10, 20, 30, 40 and 50), so it starts near half strength and reaches full strength at level 50. Each reserves part of your maximum Mana (Life with Blood Magic), the same at every level, shares the reservation budget with Raise Army, and can be changed or released for free at any time. Values at level I / V:
  - Determination: 15% / 30% increased Armour. Reserves 50%.
  - Grace: 15% / 30% increased Evasion Rating. Reserves 50%.
  - Discipline: 7% / 10% more maximum Energy Shield, and Energy Shield recharges 11% / 15% faster. Reserves 50%.
  - Purity of Elements: +10% / +20% to all Elemental Resistances. Reserves 35%.
  - Temperance: +10% / +20% to Chaos Resistance. Reserves 35%.
  - Stoneward: 10% / 20% of Physical Damage from Hits taken as Cold Damage. Reserves 40%.
  - Vitality: Regenerate 0.5% / 1% of maximum Life per second. Reserves 35%.
  - Blooddrinker: Leech 0.19% / 0.25% of Damage dealt as Life. Reserves 25%.

- 29 new Uniques, each built around a build that had no Unique of its own:
  - Witch: Ossuary Mantle (Armour from Energy Shield, no Discipline), Veil of the Hollow Choir (Physical taken as Cold), Bone-Lattice Wraps (Energy Shield Recoup), Breathless Grasp (Chaos Inoculation: Physical taken as Chaos), Mire-Mother's Waders (Life Regeneration from Energy Shield tripled), Jiiran Smoke-Censer (Chaos Resistance becomes Physical Damage Reduction, one Power Charge), Circlet of the Quiet Grave (Chaos bypasses half as much Energy Shield), Rimewake Wand (Spell Hits Chill), Staff of the Long Vigil (Spell Damage and Block), Novice's Vestments and Hedge-Mage's Coat (early twinks).
  - Ranger: Mistwalker's Hood (an Evade lowers enemy Accuracy), The Winding Shroud (Lucky Evade, no Graze), Spent Fletching (spend a Frenzy Charge to blunt a big hit), Laak's Ghoststeps (Lucky Evade against Physical and Chaos hits), Poacher's Hide and Fen-Hunter's Cowl (early twinks).
  - Marauder: The Unbent Oath (Critical Strike Chance becomes more Damage, no crits), Tidewall of Tare (Block powers shield skills, no Fortify), Headsman's Reckoning (Armour becomes more Attack Damage), The Long Swing (increased Attack Speed becomes more Attack Damage, up to 200%), Khaulia War-Sash (Attack Speed on kill), Tarefall Siegemail (Fortify becomes more Attack Damage), Ironhide Pavise, Bilge-Plate Hauberk (Endurance Charge per Rare kill), Tarefall Bastion Girdle (Armour against Chaos hits).
  - Every class: Choir-Bound Pendant (hold a second Aura, both 20% weaker), Abyssal Eye (an Heirloom with two of sixteen Aura lines, each working while you hold its Aura), Runewright's Cord (Core Rune 50% stronger, Secondary Runes 15% weaker).
  - The Unbent Oath, The Long Swing and The Founding Stone are Mainhand only. The Abyssal Eye, Laak's Sleepless Eye and Atan's Tear can be worn only once.

- 8 Ring bases with Resistance implicits: Sapphire Ring (+20-30% Cold Resistance, level 12), Topaz Ring (+20-30% Lightning Resistance, level 14), Ruby Ring (+20-30% Fire Resistance, level 16), Amethyst Ring (+13-19% Chaos Resistance, level 30), Prismatic Ring (+8-10% to all Elemental Resistances, level 34). Two-stone Rings, level 24, +12-16% to each of two Resistances: Ruby-Sapphire Ring (Fire and Cold), Ruby-Topaz Ring (Fire and Lightning), Sapphire-Topaz Ring (Cold and Lightning). The old Mana Sapphire Ring is now the Lapis Ring; existing ones are renamed.

## Gameplay & Balance

- Ranger: new class trait, Graze. Hits that aren't Evaded deal less damage, by 50% of the chance to Evade, counting Evade up to 60% (at most 30% less). Hits that can't be Evaded ignore it.
- Witch: regenerates Life equal to 1% of her maximum Energy Shield per second, at most 10% of her maximum Life. It is Life Regeneration only: Zealot's Oath and Glutton's Maw don't convert it, and Chaos Inoculation Witches get nothing from it.
- Crafting is harder to finish. Targeted Augmentation no longer lets you pick the mod: you pick a tag (Fire, Life, Resistance and so on) and it adds a random mod of that tag at a random tier, up to Augmented. Any tag with at least one mod that fits the item can be used, and an item holds one Targeted Augmentation mod at a time. It now costs 8 Augmentation Motes and 10,000 gold.
- Special Crafts: "Prefixes Cannot Be Changed" and "Suffixes Cannot Be Changed" now keep every prefix (or every suffix) on the item, not one chosen mod. Items that already carry one lock their whole side.
- The Crafting Bench's Ascend Tiers is gone. Ascendant and Transcendent Motes no longer raise or lower crafted mods.
- Holy tier mods are much rarer: 2% of Mote and bench rolls past level 51 (was 5%), and fewer on dropped items (about 4% at Tier 10 maps, was about 12%).
- Augmentation Motes drop at about an eighth of their old rate inside maps, so they are rarer there than Havoc Motes. Mote Mutation now takes 10 Havoc Motes per Augmentation Mote (was 5).
- Removing a chosen mod at the Crafting Bench costs 6 Void Motes (was 2).
- Crafted mods now always roll at 92.5% of a dropped mod's strength (was a hidden roll between 90% and 95%), so the Bench's tier ranges match the mod's Alt range exactly. Mods crafted before keep their values.
- Chase mods reworked. Each now has a Holy tier (5% of rolls; 2% for The Atanhoa's), and chase mods you already own take the new numbers, keeping their tier and where they rolled in it. Lesser / Greater / Augmented / Holy:
  - The Atanhoa's: +1 / +2 / +3 / +5 Player Level (was +1 / +3 / +5).
  - The Wall's (now also Body Armour), The Warbringer's (now also Rings) and The Polymath's (now also Belts): 12-15 / 16-20 / 21-25 / 26-30% (was 15 / 20 / 30%).
  - The Surgeon's: rings, amulets and belts only (no longer gloves). Its two lines now differ: +5-8 / 9-11 / 12-15 / 16-20% Critical Strike Chance and +8-12 / 13-17 / 18-20 / 21-28% Critical Damage (was one 16-43 value for both).
  - The Runner's is split in two, on rings, gloves, belts and boots. The Runner's: 10-13 / 14-18 / 19-24 / 30% increased Attack Speed and 12-15 / 16-20 / 21-25 / 26-30% increased Attack Damage. New, The Thaumaturge's: the same numbers for Cast Speed and Spell Damage. Old Runner's mods become the new Runner's.
  - The Executioner's: belts, helmets and body armours only (no longer rings or amulets), 20 / 25 / 30 / 40% chance to explode (was 20 / 25 / 30%).
- Mote Merchant prices now ease back down. Each purchase still raises that Mote's price by 6%, but while you run maps the extra price fades: a quarter of it each hour for most Motes, a tenth of it each hour for Augmentation and Twisted Motes. Time in Town, in the campaign or with the game closed doesn't count.
- Body armours, helmets, gloves, boots, belts and shields can roll three new prefixes: Life gained on kill (1-2%), reduced Mana cost of skills (4-8%) and faster Energy Shield recharge (10-20%). Life gained on kill from gear and jewels together is capped at 8%.
- The Reflected Mote is now Atan's Mote. Still the rarest Mote in the game, it no longer makes mirrored copies: it gives a piece of gear Atan's Slot for good, a fifth line kept apart from the item's mods. Pick its side (prefix or suffix) while it is empty, then fill it at the Crafting Bench one of two ways. Craft it: choose the exact mod, then raise it with Ascendant Motes (up to Augmented) and Transcendent Motes (up to Holy) as the item's level allows, or reroll its values with a Holy Mote. Roll it: Havoc the slot (1 Havoc Mote) or Targeted Reroll it by tag, and chase mods can land there (a tenth as often on a Unique). A rolled slot changes only by rolling again, and only a Void Mote empties either kind. Nothing else touches the slot, and it never repeats a stat already on the item. Uniques can hold it too. It works once per item, never on maps, Heirlooms, Twisted or Mirrored items, and items with a filled slot can't be interwoven (an empty one carries over). Click the slot at the Bench to work on it alone (the item's Mote Rail steps aside until you leave it). Mirrored items you already have stay as they are.
- Ranger: Rending Slice is now Dual Slice. It never applied Rend; it works the same as before.
- Witch: Raise Army's Grimrot Wraiths no longer chain. They are now single target, so they deal 40% more damage to the monster they strike but no longer hit the rest of the pack. No skill chains any more, and the Rune that gave "more damage with Area and Chaining skills" now reads "more damage with Area skills".
- Witch: Death Contagion's description now opens with "Infect everything around you".
- Witch: Raise Army's upkeep now scales. Each minion costs 1% of your maximum Mana per second while you fight (was a flat 2 Mana), so a level 1 Witch can keep her whole starting army fighting. Mana Regeneration decides how many minions you can keep fighting. Without Eldritch Battery, your unreserved Mana must still cover one second of upkeep. With Blood Magic, Raise Army keeps a single minion.
- Labyrinth monsters now grow stronger per tier, compounding: 20% more Life and 12% more damage per tier, so Tier 10 monsters have 5.16 times the Life and 2.77 times the damage (was +35% Life and +15% damage per tier). Tier 1 is unchanged. The Labyrinth Depths keep their current strength.
- Labyrinth maps now have a set number of Rare packs: about 1 at Tier 1, rising to 4 at Tier 10 and in Infinite, before Tomes (was a chance per pack that grew with tier, about 7 per map at Tier 10). The Labyrinth Depths are unchanged.
- Infinite Tier monsters' damage now grows more slowly than their Life with each rank: 1.99 times the damage at rank 16 and 3.32 times at rank 30 (was 3.49 and 9.0, the same as their Life). Their Life is unchanged.
- 25% of a Chaos hit now skips Energy Shield and goes straight to Life (was 60%). The rest hits Energy Shield first.
- Boss Keys no longer drop. Earn Sigils by completing maps at your push tier; maps with more Item Quantity earn more. The Boss Key forms at 12 / 22 / 34 Sigils (Tiers 1-4 / 5-8 / 9-10). Keys you already own still work.
- Labyrinth memory: once any character in this browser has beaten a tier's Labyrinth boss, every character can open maps up to one tier past it. Those tiers need no biomes cleared before their boss, and their Boss Keys cost a quarter of the Sigils: 3 / 6 / 9 instead of 12 / 22 / 34. Boss kills, Brilliance Motes and Infinite stay each character's own: to reach Infinite, a character must beat the Tier 10 boss itself.
- A Boss Key attempt that ends without the kill (out of portals, or abandoned) gives half a Key's Sigils back.
- Labyrinth bosses enrage at 90 / 75 / 75 seconds (Tiers 1-4 / 5-8 / 9-10), then deal 25% more damage every 5 seconds. They also wind up a Boss Slam every 8 seconds that hits for 2.5 times a normal hit of their own damage type; every defence applies. A boss keeps its wounds and its enrage clock across all portals of one attempt.
- Unflinching reworked: "Damage from a single Hit above 20% of your maximum Life is taken over the next 4 seconds instead. 10% less Life Regeneration." The delayed part comes off Life only, isn't Recouped, isn't removed by kills, and can kill you. It can no longer be held with Chaos Inoculation.
- Leech Vessel's save now has a 60 second cooldown ("This effect can occur once every 60 seconds"), which resets when you die or open a map, Boss Key or the Labyrinth Depths. The Blood Reserve still fills while it recovers. The save now also removes all damage still to be taken (Dran's Heartstone, Unflinching), so delayed damage can no longer kill you right after it saves you.
- Scryer's Tome (tier 2) and Flooded Royal Cemetery now give more Sigils (150% / 100% more) instead of more Boss Key drops.

- Maps drop about half as much gear, and every drop matters more: Rares are now 70% of map gear at Tier 1, rising to 93% at Tier 10. Twisted and Void Motes drop less often inside maps. Gold, Treasures, other Motes, map drops and Labyrinth boss rewards are unchanged. The Company's mappers bring back half as much gear and fewer Augmentation, Twisted and Void Motes.

- Uniques roll only their two random mods. Lower-tier Uniques no longer add extra defence mods; Uniques you already own keep theirs.
- Unique reworks: The Novastaff (80-100% increased Spell Damage, spells have a 20-25% chance to repeat, each repeat costs 2% of maximum Life), The Founding Stone (Slams Stagger, Staggered enemies take 20% more Damage), Heart of Dran (15-20% more maximum Life, no random mods, can't hold Atan's Slot), Windcleaver (Cleaved enemies deal 2% less Damage per stack), Silverbranch (twin arrows can't crit), Laak's Sleepless Eye (now Tier 4, +2% chance to Evade per Frenzy Charge up to 10%), Makoan Tide-Walkers (4% increased Attack Speed per Endurance Charge, up to 20%), Grimrot's Gravewalk (Energy Shield on kill in place of Cast Speed), Hastened Gait (Attack Speed for 3 seconds after an Evade). Gravewalker Treads and Rieuta's Last Gaze move to Tier 8. Reworked Uniques you own roll their new lines fresh.
- Stagger: a Staggered monster can't be Staggered again for 2 seconds after it ends (4 for bosses).
- Caps: Physical Damage taken as other types caps at 50% in all; Physical Damage Reduction from Endurance Charges caps at 20%; flat Physical Damage Reduction from Uniques caps at 20%; Recoup from all sources caps at 50%.
- Resolute Technique: while it stops you critting, your Critical Strike Chance counts as 0 for everything that reads it.
- Item slow-downs to Energy Shield recharge now stack as "less", so recharge can never stop.
- Mod weights. Mods no longer all roll equally often:
  - Chaos Resistance rolls half as often as other mods.
  - All Elemental Resistances now rolls only on rings, amulets and shields. Items that already have it keep it.
  - Half as often: global increased Physical Damage, increased Elemental Damage with Attacks and Mana Reservation Efficiency, plus increased Fire, Cold, Lightning and Chaos Damage, Attack Speed and Cast Speed on anything but a weapon. Attack Speed on gloves rolls three quarters as often.
  - Holy is rarer on a few power mods: a weapon's increased Physical Damage and increased Spell Damage (about half as often), Critical Strike Multiplier and Mana Reservation Efficiency (40% less often).
  - Other mods fill the space they leave. Chase mods keep their odds.
  - This covers drops, Motes, the Crafting Bench, Atan's Slot and Uniques' random mods (including Infusions). Targeted Reroll's guaranteed mod now follows these weights (was even). Map Rarity's tier raises and Apex Predator Hideout's Holy raises respect the rarer Holy tiers.
  - Breaking down an item gives a little more for its rarer mods.
- Mods stolen by Laak's Logic and the Rune of the Trophy now end when a map is completed, failed or abandoned, and when you change zones. They no longer carry into the next map or zone.
- Opening a map, Boss Key or the Labyrinth Depths now restores your Life, Mana and Energy Shield and clears any damage still owed (Dran's Heartstone, Unflinching). Returning through a portal into the same map does not.

## Quality of Life

- Press C in combat to slide out the Character Panel. Press it again to hide it.
- Globes: right-click the Mana globe and choose Hide Reservation to hide the reserved part, so the globe fills to the Mana you can actually use. It is saved per character.

## UI

### General

- Items touched by a Twisted Mote are now called Twisted everywhere (item cards, tiles, maps, Tomes, tutorials and the Crafting Bench), matching the Twisted Mote that makes them, in place of "Corrupted". They now wear the Twisted Mote's violet instead of red too: a violet frame and a violet "Twisted" tag, while the name keeps its rarity colour so a Twisted item never reads as a Legendary.
- New Game: the Marauder's card now reads "Heavy weapons, a step slower than the other two, and no Evasion: every hit lands."
- Numbers across the game show at most one decimal and never trail off into long strings of digits (Crit Chance could read 20.762999999999998%). Crit Multi now reads ×2.1 rather than ×2.05. Small values under 1 keep a second decimal only where rounding would misstate them, such as 0.25% leech.
- Passive tree: in a Mastery's choice menu, the chosen effect now has a soft white tracer running slowly around its border, like the one on the Mastery itself.

### Inventory and Items

- The paperdoll's bottom-right corner is now the aura socket, in place of the average item level. It shows your aura's gem, its name and level (Temperance I to V) and what it reserves; hover it to see the next level, click it to open the Auras window and pick or release an aura. Below level 10 it reads "Opens at level 10".
- Detailed Stats shows your aura and what it reserves, and lists it in the Armour, Evasion, Resistance and Life Regeneration breakdowns.
- With the Choir-Bound Pendant on, the aura socket splits in two halves with a thin divider. Click either half to pick the Aura it holds. Detailed Stats and the quick stats list both Auras.

- Equipped items no longer show their item icon on the paperdoll. Icons still show while items are in your Inventory.
- Empty paperdoll slots now pulse a soft gold, so you can see where an item goes. The second Heirloom slot pulses too once it opens.
- Every Treasure on the Loot panel now has its own small icon (coin purses, relic boxes and cases, Motebags, Delver's Hoards and the rest), so they stand out next to the Motes.
- The item comparison is redesigned as your worn item's own card read as a diff. Est. DPS and Effective Life sit as two big figures in its header, gained lines show in green, lost lines in red and struck through, and a verdict sits above the Equip button.
- Holding Alt over a Unique that grows as you play now shows its running total. Laak's Fists reads "Total: +N Physical Damage" beside its per-Rare-Pack line, on the item card and the Inventory tile.
- Holding Alt over Leech Vessel shows your Blood Reserve ("Blood Reserve: N of M, ready" or "recovering Ns"), and the Buffs list shows "Vessel recovering Ns" while its save is on cooldown.
- Item cards take the comparison's look: a muted rarity rim, a rarity-tinted header, and a fading rule under the base stats.
- Item cards and the comparison keep a small invisible margin around their edges, so moving the mouse around to read mods no longer drops the card or swaps it for the item underneath.
- The item comparison now opens after 2 seconds of hovering, down from 4 (Shift still opens it at once).
- Item frames are softer everywhere (cards, Inventory, paperdoll): rarity borders are drawn as a gentle tint, not a hard line.
- While a Mote is held, every item it can be used on (Inventory and paperdoll) gets a light glow around its border, and the rest are lightly greyed out.

- Loot Filter: Upgrades Only now keeps unidentified Rares, since they can't be judged until identified. Before, it discarded them unseen.

### Labyrinth, Maps and Combat

- The Labyrinth's tier rail beside your map list now starts on the tier of the last map that character completed (or your push tier if it hasn't run one), including after a reload or a character switch.
- The Character Panel shows your aura in its own section under Resistances: its gem, name and level.
- The speed button now sits just under Return to Town · Pause and says what it does: "1X Speed", then "2X Speed" when clicked.
- The Battleground's side tab now reads "Character Panel (C)" on hover (and "Hide Panel (C)" once it is open), in place of "Show Panel".
- The Killing Blow Summary and the Effective HP breakdown show Graze as its own line, and the Life Regeneration breakdown lists the Witch's Energy Shield part.
- The Labyrinth shows your Sigil progress as a gauge under the biomes: violet light fills it toward the Boss Key and burns brighter as the Key nears. Hover it for how Sigils are earned. Map-complete notices show the Sigils earned.
- Boss Key tooltips show "DPS needed": the damage per second it takes to kill the boss before it enrages.
- The Killing Blow Summary names delayed Unflinching damage "Unflinching (deferred)", and Effective HP counts Unflinching only for the recovery you make while its damage is delayed.

### Crafting Bench

- The Crafting Bench is redesigned in two screens. Prep shows your paperdoll and Inventory as full item tiles (hover one to see "Put on Worktable"; Inventory items show their card and comparison). Click an item to put it on the Worktable.
- Worktable: your Motes run in a row across the top, every one you own, greyed where it can't be used on the item. The item card sits in the middle in the item card style, with each mod's affix name on the right.
- Enchant has its own box right of the item, level with the bottom of the item card, with the current enchantment under it. Remove, Fracture (Pick) and Fracture (Random) sit left of the item, centred beside it, each with its cost underneath. Remove is now a mode, like Fracture (Pick): each mod shows its own Remove button, which takes a second click to confirm.
- Crafts sit under the item in Craft, Augment, Reroll and Special tabs. Craft lists each mod once with a button per tier (Lesser, Greater, Augmented) showing its range. Click one to pick it and double-click it to craft it. The cost shows under the tabs for the picked craft, or for any craft you hover. Costly crafts (Augmented tier, replacing a mod) take a second double-click to confirm. Special Crafts and Atan's Slot crafts work the same way. Augment and Reroll list every tag with how many mods it can roll.
- Craft lists are grouped into collapsible sections (Life, Defences, Resistances, Damage, Speed, Critical, Attributes, Mana, Other), each showing how many mods it holds. Every section starts closed; click a heading to open it. This includes Atan's Slot crafts.
- Open slots on the Worktable card read Open prefix or Open suffix and sit on their own side. Greyed Augment tags say why they can't be used.
- The Worktable's item card always shows each mod's Alt view: its tier, range and tags.
- A Unique's four Infusions sit side by side. Atan's Slot opens its own panel in place of the crafts.
- Mod search in the window's header: type a mod, an affix name such as "Tyrannical", a tag or a number. Regular expressions work too, e.g. "life|resist". Matching lines light up and the rest dim; on Prep, matching items light up and the rest grey out. The search works in the Interweaver too.
- After a craft or Mote, the lines that changed are boxed for a few seconds. When a changed line matches your search, every roll at the Bench (its buttons, the Mote row and a held Mote) locks for 2 seconds, shown by a small padlock, so you can't roll past it.
- A new chase mod shows a Chase Modifier banner across the top of the window.
- Bench results now show under the item card, and other system messages stay hidden while the Bench is open.
- The currency summary and the "Possible enchantments" line are gone.
- You can use a held Mote directly on the Worktable's item card.

### Notifications
- Chase drops now land in the world: a Tier 0 Unique, chase Heirloom, Legendary or Atan's Mote falls on the Battleground under a pillar of light in its colour (orange for chase drops, purple for Legendaries, deep violet for Atan's Mote), with a large label naming it, while the stage darkens around it for a few seconds; Legendaries and Atan's Motes also make the stage's edge glow. With the Battleground off or out of view, a large banner at the top of the screen announces it instead (a Legendary's carries a faint foil sheen). These drops no longer show the small "Unique Found!" toast.
- Custom Loot Filter: "See Popup" is now "Announce". A matching drop lands on the Battleground the same way, under a pillar of light in its rarity's colour with a large "Hunted Loot" label naming the rule it matched; with the Battleground off or out of view, a "Hunted Loot Drops!" banner at the top of the screen announces it instead of the small toast.

## Visuals & Art
- Atan's Mote has new art: a brooding purple eye ringed by corruption, the only living Mote. Its tendrils sway slowly and its eye follows your cursor; pick the Mote up and it turns to watch your Inventory.
- The paperdoll's off-hand recess no longer repeats the Labyrinth Sentinel. A Colossus now peers in from behind its outer wall, its great eye and gear crown rising from the dark, seen best while a two-handed weapon leaves the slot empty.
- New Buff bar icons for Mistwalk, Spent Fletching and the Attack Speed buffs from Hastened Gait and the Khaulia War-Sash.
- Passive tree: planned nodes you haven't applied yet now pulse more slowly inside a ring of four bars that turns slowly around them: curved around round nodes, and straight along the sides of Keystone diamonds and Mastery hexagons, turning sharply at their corners. On Apply, each node's bars close into one ring that shrinks onto the node and locks it in with a flash, in place of the old outward ring.

## Bug Fixes

- Tabs (Inventory, Map Stash, Loot, Detailed Stats, Crafting Bench, Labyrinth lists, War Chest) no longer nudge what sits below them by a pixel or two when hovered or clicked.
- Closing a window mid-fight no longer makes the current monster replay its walk-in on the Battleground. Each pack now walks in once, when it appears.
- Your Survivor on the Town hero panel no longer shows cut in half after the game has been tabbed out or left idle for a while.
