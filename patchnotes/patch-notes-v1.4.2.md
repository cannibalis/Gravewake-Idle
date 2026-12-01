# Gravewake v1.4.2 - Update

Everything that changed since v1.4.1.

## New Content
- Ruin raises item level. Ruin maps, Mindscapes and the Depths drop items of a higher item level the deeper the Ruin rank you run at: item level 70 at the start, 82 at Ruin 20, 85 at Ruin 25, then rising slowly to item level 100 at Ruin 100.
- New mod tier above Holy: Abyssal. Abyssal mods only roll on items of item level 82 or higher, and the mods builds chase need more: 84 for Life, defences, resistances and attributes, 86 for elemental damage, speed and critical chance, 88 for flat weapon damage, and 90 for local Physical and Spell damage and Critical Strike Multiplier. The higher the item level past that, the likelier Abyssal becomes.
- Tempering (Crafting Bench, opens with Ruin): raises a Rare's item level by 1 for Holy Motes, costing more each time, up to the item level your highest Ruin rank drops. Mods already on the item are unchanged.
- Abyssal Raise (Crafting Bench, opens with Ruin): turns a random Holy mod into Abyssal, if the item level allows it. 8 Transcendent Motes, once per item.
- Weapons have their own attack speed. Claws 1.15, one-handed Axes 1.10, two-handed Axes 1.04, Daggers 1.05, Swords and Bows 1.00, Claymores and Maces 0.90, Mauls 0.80. Slower weapons hit harder per hit, so damage over time stays the same; the choice is in how it lands. Big slow hits Ignite harder; fast weapons build Rend, Frenzy Charges and on-hit effects faster. Each hit's Mana cost follows its size. Dual wielding uses the average of both weapons. Spells are unaffected.
- Rajan and Chero now talk. Click the speech bubble beside their name to ask them who they are and what they offer.

## Gameplay & Balance
- Past item level 72, item level no longer makes mod values or base stats larger; it only opens the Abyssal tier.
- Crafting Bench mods now roll at the item's level, not your character's, like every other roll on an item. A crafted mod on a high item level base is as strong as that tier's drops (less the Bench's usual small cut).
- The Transcendent Mote now raises mods up to Holy and never lowers an Abyssal mod. Map Item Rarity, the Apex Predator Hideout and Atan's Slot never make a mod Abyssal.
- Map monsters deal 25% less damage (all tiers, Labyrinth bosses and Ruin). The Depths are unchanged.
- Maps drop half as much equipment (your own runs and your Company's map runs). Gold, Motes and Treasures are unchanged.
- Rajan never stocks two items with the same chase modifier at once.
- Attack Speed rolled on a weapon now speeds up only that weapon (local, as in Path of Exile) and rolls higher than before. Weapons you own already have theirs converted. Attack Speed from other gear still applies to everything.
- Axes lose their +4% Attack Speed implicit and gain 5% chance to Stagger on Hit.
- Slower weapons get a higher chance to Stagger on each hit, so they Stagger as often each second as faster ones.
- Campaign bosses now grant a first-kill bounty: an unidentified Unique at the boss's level, plus Havoc Motes (Bloated Fisher, Malformed Beastbat), Augmentation Motes (Grimrot's Gasp, Hank), a Void Mote (Hank), or a Holy Mote and a Spoiled Delver's Hoard (Labyrinth Sentinel). Later kills still pay out like a Rare pack.
- Effective Life now counts Energy Shield Recoup (Bone-Lattice Wraps).

## UI

### General
- Right-clicking the game no longer opens the browser menu, and dragging no longer highlights page text. Text fields still allow selecting, copying and pasting.
- System messages (Codex, runes, Brilliance, Labyrinth tiers) now appear at the bottom center of the screen instead of the bottom left.
- The Vendor shows when Rajan next restocks beside his name until you reach the Labyrinth, then on the Refresh Stock button's tooltip. Before that, the button's tooltip reads "Rajan doesn't trust you enough yet."
- Town Upgrades moved out of the map's corner into a bar under the map, beside Tarefall and your gold. Each shows what your ranks give, your rank and the next rank's cost. Hover for the full bonus and what each rank adds.
- The zone bar over the map was reworked: Monster Life and Damage at your level with the zone's damage types, Resistances, Experience, Death and Drops. Drops shows the zone's item level, its rarest Motes (Motes first found there glow) and the bases for your class that start dropping there. Campaign bosses use the same bar: Life, Damage, what they guard, Death, Reward and Status.

### Inventory and Items
- Weapon cards show damage per hit and attack speed, so damage times speed compares across weapon types.
- The loot filter's item level choices now go up to item level 90.
- Mods and Uniques that raise only their weapon's own damage now say so: "increased Weapon Physical Damage", "increased Weapon Spell Damage" and "added Weapon Physical Damage". Lines that apply to your whole character keep the plain wording.
- The comparison card now lists Unique effect lines: the new item's in green, the ones you'd lose struck in red.
- Est. DPS and Effective Life in Detailed Stats, upgrade verdicts and every other estimate now measure your build as it usually stands in a fight (usual charges, no passing buffs or stolen Rare mods), so they match everywhere and no longer shift with what you hold at the moment. The Character Panel's two figures stay live and show what you have right now.
- Twelve Uniques have new names: Tabula Rasa is now Who Has Nothing, Briskwrap is now Swiftskin, Greed's Embrace is now The Gilded Burden, Lifesprig is now Effervescence, Silverbranch is now Whiteleaf, Warped Timepiece is now Shifting Stopwatch, Aegis Aurora is now Wall of Radiance, Reverberation Rod is now Echortiat, The Broken Faith is now Apostate's Ward, Screaming Eagle Buckler is now Ravenous Hawk Buckler, Grimrot's Wrappings is now Grimrot's Adornment and Goldrim's Edge is now Tare's Cavalry Bow. Items you already own take the new name.

## Performance & Saves
- Combat keeps full speed in a background tab. Browsers slow a hidden tab down, so the game now catches up on the seconds it missed (up to 2 minutes at a time), and stops redrawing the screen until you look again.

## Bug Fixes
- With Damage numbers set to Big hits or Off, the Battleground now still shows every attack, cast and monster strike; only the numbers are hidden.
- A map with many modifiers no longer pushes the Labyrinth progress and Depths out of reach: the Map Device grows to fit and the Labyrinth scrolls. Scrolling the Tome or Map list never scrolls the Labyrinth.
- The popped-out Character panel and Est. DPS box now stay popped out where you left them after reloading or loading your character.
- Buttons no longer jump when pressed. The Vendor's Purchase button sprang to the right on click, and the Rune Collection tab dropped out of view; every pressed button now only dips in place.
- A few buttons had kept the old stone look: the Loot Filter's Reset, Import, Export and Save, the Roamer's Ignore Selection, the Company's What next? and Enable All Buildings, the rune panel's All Runes, Recommended Runes and Reroll, and the War Chest's filter tiles.
