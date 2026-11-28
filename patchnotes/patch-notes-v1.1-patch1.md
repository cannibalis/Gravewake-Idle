# Gravewake v1.1 patch 1 notes (shipped 2026-11-09)

## New
- **Training Grounds**: a new stop on the Expedition Map, just south of Tarefall. Test your build on your current zone's monsters at your level as Normal, Magic or Rare packs, or a Boss (6× Life, 1.2× damage). No experience, gold or loot, and no dying: a lethal hit restores you and counts as a fall. The enemy card shows your measured DPS, average kill time and falls. Return to Town to stop.
- **Name your settlement**: the Ruins of Yarged become the "Ruins Settlement" once you found the Expedition Company, and you can rename it anything you like (up to 24 characters) from the Town tab. The name shows on the Expedition Map and the company window, and is shared by every character of that mode.

## Changes
- **Keystones now unlock one at a time**: your first at level 30, a second at level 40 and a third at level 50. Characters holding more Keystones than their level allows get those points refunded.
- **Vendors are cheaper**: Rajan's Rares and the Mote Merchant's Motes cost 10% less, and Rajan's Uniques cost 25% less. Chase-mod items keep their price. Stock Rajan already has on offer is repriced too.
- **No more scroll snapping in combat**: the page no longer snaps between the Battlefield and the Inventory as you scroll; it scrolls freely. The Inventory ▼ / Battle ▲ button still jumps between them.
- **Upgrade estimates on NPC offers**: every item in Rajan's stock and in the Roamer's selection now shows the same verdict as the item comparison (for example "20% Upgrade (DPS)", "Trade-off: +8% DPS, -5% EHP" or "Can't equip yet"), for the slot where it would help most. Hover it to see which item it was compared against.

## Balance
- **Molten Strike** damage raised: damage scaling 1.45 → 1.7 (mastered 2.75 → 3.2), about 17% more damage. It was the slowest Marauder skill to level 50 by over an hour.
- **Glacial Spike** damage raised: damage scaling 1.36 → 1.6 (mastered 2.82 → 3.25), about 16% more damage. It levelled about 45 minutes slower than other Witch spells.
- **Endless Labyrinth is now a gear check**: every map monster has 1.5× Life and 1.3× damage from Tier 1 up, and Labyrinth bosses have a further 2× Life and 1.25× damage, so each boss tests your gear before the next tier opens.
- **Map loot is fewer and juicier**: map kills now give 3× the items of a Wastes kill (was 5×), and 2.5× the Motes, Treasures and gold (was 5×). Expedition Company mapping follows the same rates.
- **Titan's Grip** now also grants 0.6% of hit damage leeched as Life.
- **Ranger** now regenerates 2% of maximum Life per second (was 1%).

## Fixes
- **Crafting Bench no longer jumps on confirm**: clicking a two-click craft (such as an Augmented craft or a Targeted Augmentation) partway down a scrolled mod list threw the list back to the top, so "Confirm?" landed somewhere else and your second click missed. The list now stays exactly where you scrolled it through confirms, crafts and the confirm timing out, and a button switching to "Confirm?" no longer changes width or pushes the rows around it.
- **Time in combat** (Global Stats) always showed 0m. It now shows your real time in combat.
- **Roamer comparisons**: hovering a Roamer Unique worked out the swap as if that slot were left empty, so the Est. DPS and Effective Life figures were wrong. They're now correct, and its Upgrade ▲ marker shows.
