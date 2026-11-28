# Gravewake v1.1 Patch 2 notes

Everything since v1.1 patch 1 (shipped 2026-11-09). Live in Patch 2 (2026-11-10).

## Cleaner screens for new players
- **Less on screen until it matters**: the Currency Hoard and the Inventory's currency list show only Motes you've held at least once. The Map Stash tab appears at level 48 (or with your first map). The Runic Supports circle appears at your first Milestone (level 10), and the Heirloom slot appears once you own an Heirloom. Identify All and Sell All Unidentified show only when you carry unidentified gear.
- **World map**: places more than a zone ahead show a small lock instead of their name plate (hover for the name and unlock level).
- **Combat screen**: the right column now holds your Inventory (see below). Inside the Labyrinth, the map's details sit above it. Your Exile shows the essentials only (Est. DPS, Crit, Armour, Effective Life, Block, Evasion, Life Regen, Energy Shield when you have it, one Resists row, and your Buffs); the full sheet is Detailed Stats. The enemy box shows its damage and how much of it you take, and the "Combat is active" box is gone. The class and level appear once, in the hero bar. Hover your skill's name for its description.
- **Battleground**: Settings, Maximize and Minimize sit behind one ⚙ next to Speed Up. Restore and Show Battleground stay beside Speed Up while they apply.
- **Hover for details**: Detailed Stats breakdowns ("+175 from Class…") and the skill cards' rates, tags and requirements on character creation now appear on hover.
- **Inventory has its own page**: open it with **Inventory (I)** in the top bar or the I key, in Town or mid-fight. The same button (now "Back to Town" or "Back to Combat") or I takes you back. The top bar reads Inventory, Passives, Stash, Change Skill, Options. The Inventory ▼ / Battle ▲ button is gone.
- **Hero bar**: Gold moved to the Inventory's currency list, and Pts shows only when you have passive points to spend. The small labels above panel headings ("HERO", "COMBAT"…) are gone.
- **Sell…**: Sell All Normal, Sell All Magic and Sell All now sit in one menu under the bag.
- **Lifetime Stats** moved into Options (with a Close button).

## New title screen, character creation and Tutorials
- **Title screen**: game art behind New Game, Load Game and Tutorials in one row.
- **New Game** walks you through it: pick a mode (each with its description), then a class on a full-window screen with all three heroes side by side and their stats underneath. Clicking a class opens a sidebar with its skills; hover a skill to see it in action. A last screen shows your mode, class and skill with your hero and starting gear: **Go Back** or **Enter Tarefall**.
- **Load Game** lists your characters from every mode in one list, tagged by mode. Loading one switches to its mode.
- **Town screen**: the Expedition Map now fills the screen, and a hero panel beside it shows your Exile (in your current zone, wearing your gear), level and XP, skill, and key stats.
- **Hero bar**: Codex and Tutorials sit in the top row; the Currency Hoard (with its ? Mote Guide) sits at the end of the top buttons.
- **Zone details always on show**: in Zones, the top of the Expedition Map shows a compact card for your current zone (monster level and power, scaling, resistances, dying, an example enemy and loot). Clicking another zone on the open map shows its details there, with Begin Combat. Begin Combat for your current zone hangs right under that card. The Town bar under the map is centred, with bigger, raised buttons. The Well count moved under the XP bar in the hero panel, with its bonus (for example "Well 3/5 [+6% XP]").
- **P opens your Passives**, like I opens the Inventory (the button now reads Passives (P)).
- **Tutorials anywhere**: a Tutorials button sits next to the Codex. It opens over the game without leaving it (Back to Game or Esc closes it), and the welcome message points to it.
- **New fonts**: titles across the game use IM Fell English SC, with Georgia for body text.
- **Tutorials** open on a directory of topics with short summaries. Pick one to read just that topic, and switch with the tab row above it.

## Crafting Bench: Special Crafts
- **New bench category, Special Crafts** (opens after the Tier 1 Labyrinth boss): meta-crafts that act as a crafted mod with no stats and take a slot on their side. Each unlocks when you complete its unique map:
  - **Prefix Cannot Be Changed** (8 Holy + 20,000g, suffix; Azini's Nightmare): lock your first or second prefix.
  - **Suffix Cannot Be Changed** (8 Holy + 20,000g, prefix; Flooded Royal Cemetery): lock your first or second suffix.
  - **Cannot Roll [Tag] Mods** (2 Holy + 5,000g, suffix; Peregrine's Landing): pick a mod tag that can't roll on the item.
  - **Can Have Up To 1 Extra Crafted Modifier** (6 Holy + 10,000g, suffix; Delirious Ruins): the item holds two crafted mods.
- Locked mods survive Havoc, Null, Void and Twisted Motes, Targeted Re-rolls and the bench's Remove. Havoc Motes and Targeted Re-rolls roll the Special Craft itself away while honouring its lock or ban, so you can re-roll just one side or steer away from a mod type. Augmentation Motes and Twisted re-rolls also honour a ban while it's on the item.
- Unique map completions are now remembered account-wide (every character and mode in your browser shares them, and backups carry them). They're tracked from this patch on, so a unique map finished before it has to be completed once more to unlock its Special Craft.
- UI pass: buttons now come in two styles only, the raised plate from the map's Town bar for game actions (top bar, start screens, Begin Combat, Buy, Return to Town, Training) and a smaller plate for settings and window controls (Close, Codex, Tutorials, Speed Up, Respec and the like). No more uppercase pills.
- UI pass: the small capital labels are gone. Item cards, the zone strip, the Codex and the Training card show the name first with its details under it; section heads use the title font.
- UI pass: drop toasts show the item name first (in the title font) with "Rare Item Drop" under it, and at most 3 stack at once.
- UI pass: the in-game GRAVEWAKE logo matches the title screen. Change Skill, the Mote Guide's Crafting Bench, the combat Your Exile panel and Detailed Stats no longer nest boxes inside boxes (stat colour coding stays).
- UI pass: the combat screen now fills the window below the top bar. Quick stats sit on the left (one per row on tall screens) with Return to Town at the foot, the Battleground grows to fill the middle, and your Inventory runs the full height on the right.
- UI pass: long grey instruction paragraphs were cut (Passive Tree, Crafting Bench, Hoard, Labyrinth, Change Skill); the Tutorials cover the rules.
- UI pass: no more dashed borders on empty slots, cells and tabs. The Brilliance area under the passive tree is purple with a solid frame.
- UI pass: the Labyrinth's Tome and tier rails are plain words with a marker on the picked one (Tome categories are no longer abbreviated). The Mote Merchant lines up counts and buttons in columns, with slightly larger buttons.
- UI pass: Tutorials now use the game's own backdrop and panel, and every topic tile and tab is a raised plate like the rest of the buttons (the open topic is gold).
- Combat: the Battleground keeps one size and position whatever the pack's mods, ailments or bleeds; the box under it grows with its text instead.
- Resolution scaling: the whole game now scales with your window. It is laid out for 1920x1080 and zooms down to fit 1280x720 / 1366x768 screens (nothing falls below the bottom edge any more) and up for 1440p and 4K (text and buttons grow with the screen instead of staying small around a huge map).
- Town: your Gold now shows in the Town bar beside the Tarefall upgrades, in full up to 9,999,999 and as 12.3M / 4.56B beyond that (hover for the exact amount).
- The Endless Labyrinth now fills the screen like the Town map: the Map Device sits in the middle, and the Tome and map lists run down to their footers and scroll inside.
- One name for the world map: the buttons that open it (Town bar and the Labyrinth's corner) now read "See Gravewake Map", so they can't be confused with the Labyrinth's "Open Map".
- Labyrinth: bigger map and Tome slots and a bigger Open Map button. Checkboxes everywhere are now a black box with a golden check.
- UI cleanup: flat fills instead of gradients on panels, buttons, cards, stat rows and bars; the stat rows, enemy box and zone strip lose their inner boxes; removed the "Your Exile" heading in combat, the "Buffs", "Equipment Filter" and "Tier N biomes" labels, and instruction lines that said the obvious.
- Crafting Bench: the Heirloom slot stays hidden until you've met Heirlooms, as in the Inventory.
- "Pack" is now "Inventory" everywhere you read it.
- Combat: floating damage numbers draw under names, life bars and barks. System messages (Codex, runes, Brilliance, Labyrinth tiers and other notices) now pop up bottom left, apart from loot and currency on the right.
- Display text now uses Georgia digits, so 1 no longer reads as I.
- Passive Tree and World Map work in place: drag to move, scroll or +/− to zoom, Reset to return home, and click nodes to allocate passives or zones to pick them, all without maximizing. Maximize (top right of each) spreads either one over the screen at the same view you were looking at; Minimize (or ✕ / Esc) puts it back; the Town bar's map button is gone, since the corner button does the job. Searching the tree centres it on the node instead of maximizing.
- Skill changes: changing your skill in Town is now always free in Zone 1. In every other zone your first change is free, and each change after that in the same zone costs 20,000 gold (click twice to confirm). The Change Skill button shows the price. Changing skill still removes your Core Rune.
- Motes are always picked up: the Currency list in the Inventory no longer has tick boxes for the common Motes, and old saves that had Motes unticked now collect them again. Currency filtering will return with a later Loot Filter update.
- Inventory: worn item cards on the paperdoll now let the carved stone show through and carry their item icon in the corner, as on the Crafting Bench.
- Main menu: About now sits centred under New Game / Load Game / Tutorials, and its note opens below it so it stays inside the window.
- **The Combat Log is gone; your Inventory takes its place in combat.** The right-hand column of the combat screen is now your 24-slot Inventory: each item shows its name, type and icon, hover it for the full card and Motes, double-click to equip, and the ▲ upgrade arrows, locks, Identify All and Sell… work there too. Inside the Labyrinth the map's details sit above it. Detailed Stats and the paperdoll stay on the Inventory page (I). The messages worth reading now pop up bottom left: a death and what it cost, portals left or a lost map, a full Map Stash, a stalemated monster retreating, an underfed army, a Special Craft unlocking, Hoarded Spoils and Echo copies, an Attunement Shrine, and a fall in the Labyrinth Depths. Depths bosses call out their mechanics over their heads (Winding up a slam!, Reflect Shell, Cursed ground, Enraged!, Warded, Splits into Shades, Rises again!, Returns!). Drops already have their own pop-ups, and items your loot filter skips are simply left behind.
- Combat: Equipped Skill now has its own fixed section under your quick stats, so it no longer jumps when buffs and charges come and go (they now list below it). Under the skill name sits your rune setup: the Core Rune and each Secondary Rune as its rune circle with what it does; hover a line for the rune's name and full text.
- Fixed: the Battleground could stay black after minimizing the window or switching tabs until you maximized or minimized it. It now rebuilds its picture every time it comes back into view.
- New Game: class descriptions now stay visible after you click a class, beside the skill list.
- New Game: each class now stands in a carved headstone on a plinth, with its sign cut into the crown (a fist for the Marauder, a brain for the Witch, a winged foot for the Ranger). The stat boxes have their own borders too: riveted iron for the Marauder, a runic inscription for the Witch, and twisted twine for the Ranger.
- Town: your Exile in the hero panel now stands in the same headstone, with your class's sign carved into it.
- Headstones: a class's sign fades to gold while your mouse is over its headstone (New Game and the Town hero panel). The Town hero panel no longer has a class-name heading above the headstone.
- Buttons: every non-gold button is now weathered headstone stone, to match. The gold buttons and the skill list in Change Skill are unchanged.
- Town: the Expedition Map and your hero sidebar no longer sit in boxes. Both stand on the page, split by a thin gold rule, and the Town background is now a warm stone-black that suits the stone buttons. Maximize and the Labyrinth look as before.
- Hero Bar: its text is now in IM Fell like the buttons, and the bar is a lighter stone-black than the page so it stands out. The GRAVEWAKE title above it now uses the same gold as the panel headings.
- The whole game now uses the warm stone-black backdrop from the Town.
- Inventory, Passive Tree and the Endless Labyrinth no longer sit in boxes. They are laid onto the page, split by thin gold rules like the Town. The Passive Tree keeps its own frame. Milestones and Brilliance sit on the page, and your Brilliance Path now has a faint purple glow and drifting motes behind it, a quieter version of the Passive Tree's. Maximized views keep their frames.
- Stash and Change Skill windows use the Hero Bar's stone-black, and the Stash tabs are see-through again. The Options menu is now a plain stone-black list with a gold edge and gold hover. In Tutorials, the topic text sits on the page instead of in a box.
- The Crafting Bench, Vendor, Mote Merchant, Codex, Expedition Company (Settlement) and Lifetime Stats windows now use the same stone-black as Stash and Change Skill, with warmer item cards to match.
- Combat: your stats, the Battlefield and the Inventory no longer sit in boxes. They stand on the page, with a thin gold rule between the Battlefield and the Inventory. Inventory item cards are warmed to match.
- Codex: its text is now set in IM Fell. Entry text uses the regular lowercase cut for easier reading, and Relics keep the item font.
- Fixed: the hero in the Town panel could turn black after minimizing the window or switching tabs. It now redraws its backdrop when the game comes back into view, like the Battleground.
- The Labyrinth now shows your hero panel beside it, just like the Town, divided by the same thin gold line.
- The Labyrinth now has small Vendor, Mote Merchant and Crafting Bench buttons at its top left. The Expedition Company window no longer has its Tarefall services card.
- Fixed: the Expedition Map opened from the Labyrinth ran past the bottom of its window, which hid Tarefall, the Training Grounds, the Settlement and the Town bar. It now fits like the Town map and pans all the way down.
- The maximized Expedition Map window now uses the same stone-black as the other windows.
- Combat: the hero column and the Inventory now keep the window's height, so Return to Town no longer slips below the screen when the pack's details grow. Only the Battlefield can run past the bottom. With Runic Supports set, the quick stats and buffs sit two to a row so everything fits.
- The game now always keeps room for the page scrollbar, so the GRAVEWAKE title and the Hero Bar no longer jump sideways when a screen grows taller than the window.
