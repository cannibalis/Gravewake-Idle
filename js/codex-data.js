// ----- Lore Codex: entries -----
// Every Codex entry, by id. Add or edit lore here; js/codex.js does the rest.
//   cat:      a key of CODEX_CATEGORIES.
//   title:    the entry's name. Bestiary titles must match the monster's in-game name exactly.
//   text:     the entry. Separate paragraphs with \n\n.
//   unlock:   when it unlocks; any one of these is enough (Legendary Figures unlock from their uniques):
//               "start"            always open
//               "class:witch"      the character playing is that class
//               "unique:<key>"     that Unique has been found
//               "zone:<key>"       the character has reached that zone
//               "labyrinth"        the Endless Labyrinth has been opened
//               "port"             the Port is bought at the Ruins of Yarged (Trade expertise)
//               "voyage:<dest>"    a ship came home from jakaqani / jiiran / tarnoan
//               "window:<id>"      that Town window was opened (vendorModal, merchantModal)
//               "town:<key>"       a rank of that Town upgrade (blacksmith, garden, cult)
//               "mote:<key>"       that Mote has been found
//               "entry:<id>"       another Codex entry is unlocked
//               "boss:<tier>"      that tier's Labyrinth boss was slain (Bestiary bosses)
//               "depths"           the Labyrinth Depths has been entered ("depths:laak": Laak was slain there)
//               "map:<key>"        that unique map has been completed (account-wide, same as Special Crafts)
//             Bestiary entries unlock on their first kill.
//   hint:     shown on the locked entry (each category has a default).
//   uniques:  Legendary Figures: the Uniques tied to them, each a Relic in the entry.
//   revealed: hidden truth, shown once every Relic is found (or revealedWhen is met).
//   revealedWhen: an unlock code for revealed on non-figure entries.
//   zone / boss / damage / studied: Bestiary. studied shows at CODEX_STUDIED kills (CODEX_BOSS_STUDIED for bosses).
const CODEX_STUDIED = 500, CODEX_BOSS_STUDIED = 10;
const CODEX_CATEGORIES = {
    figures: { kicker: "Legendary Figure", name: "Legendary Figures", hint: "Find a Unique tied to this figure." },
    locales: { kicker: "Locale", name: "Locales", hint: "Open the Port at the Ruins of Yarged to chart this place." },
    regions: { kicker: "Region", name: "Regions", hint: "Reach this zone." },
    bestiary: { kicker: "Bestiary", name: "Bestiary", hint: "Slay one." },
    peoples: { kicker: "People & Faction", name: "Peoples & Factions", hint: "Trade with them, or meet one of them." },
    persons: { kicker: "Person of Tarefall", name: "Persons of Tarefall", hint: "Meet them in Tarefall." },
    motes: { kicker: "Mote", name: "Motes", hint: "Find one." }
};
const CODEX = {
    // ----- Legendary Figures -----
    atan: { cat: "figures", title: "Atan", uniques: ["atansEye", "atansTear", "mageblood", "labyrinthEye", "unstableDynamo"],
        text: "The God figure of the world. In depictions, he is the top half of a large disembodied head with a singular eye, with immense tentacles floating underneath him, crowned with a mechanical-yet-antiquated crown. His power is said to be omnipotence, and manipulation of the primal energies of the world. His creations, the Atanhoa, shaped the world and seeds of their power left immense corruption across the lands. It is said the Labyrinth is his own creation." },
    generalTare: { cat: "figures", title: "General Tare", uniques: ["foundingStone", "taresCommandHelm", "taresLostSignet", "rustbucket"],
        text: "A Tarnoan General who defected from Tarno a hundred years ago, and set up Tarefall after witnessing the horrific fate his Empire sent its criminals to. It wasn't called Tarefall before, but no one recalls the old name anymore.\n\nIt became the premier town of Gravewake, and is livable, housing a few hundred castaways and exiles." },
    taerkan: { cat: "figures", title: "Taerkan", uniques: ["taerkansDetermination", "taerkansCrown", "taerkansRimegrasp", "taerkansFall", "veilOfTheFallen", "taerkansEmber", "taerkansRitualFetish"],
        text: "A ritualist shaman from Jiira who found horrific power in Gravewake that granted him power and longevity far beyond his flesh. He spent decades bringing ruin to large swaths of the continent before he was put down by Tarnoan exiles decades ago. \n\nHe left behind many artifacts from his long life, many of which have yet to be claimed." },
    taelaGrimrot: { cat: "figures", title: "Taela Grimrot", uniques: ["shavronnesWrappings", "grimrotMethods", "grimrotsBonecaller", "grimrotsGravewalk", "crackedChalice"],
        text: "An infamous Necromancer from Tarno, she created a massive army of undead that still walks the Gravewake earth unchecked, but she was put down 20 years ago. It is said her phylactery has yet to be found." },
    admiralScowlfoot: { cat: "figures", title: "Admiral Scowlfoot", uniques: ["brigBreaker", "scowlfootsHarpoonQuiver", "redbeak", "scowlfootsTricorne", "bilgePearl"],
        text: "An Infamous Pirate Admiral who sailed the seas between Tarno and Gravewake, wreaking havoc on prison ships for nearly three decades unabated. After his fleet was destroyed in a hurricane, he was no longer seen, but it is said his mast and flag will still sometimes peek above the ocean surface right next to a prison ship, just to sink back down." },
    tanRieuta: { cat: "figures", title: "Tan Rieuta", uniques: ["rieutasLastGaze", "basiliskScale", "gravelTreader", "rieutasStoneVisage"],
        text: "A 'Tan' of the Makoa, Khaulia-approved high-ranking explorers. He was one of the first and only Tan to attempt landfall on Gravewake hundreds of years ago before official settlements began.\n\nHis attempt was legendary to the Makoans, and he was turned to stone by basilisks on the northern shores, where, if you're brave enough, you can find him still, back to the shores, facing his final foe with courage." },
    dran: { cat: "figures", title: "Dran", uniques: ["kaomsHeart", "dransGrasp", "dransEye", "dransHeartstone"],
        text: "No one knows who he is. He has been present on Gravewake for hundreds of years, and many on the continent have various accounts of seeing him in the wilds. No one has gotten close enough to tell the tale.",
        revealed: "Dran is no man. He is an Atanho construct several thousand years old, a hunter driven by magic that does not tire, does not bleed and does not stop. He is Gravewake's true boogeyman: everyone knows he probably exists, and almost no one has ever seen him." },
    laak: { cat: "figures", title: "Laak", uniques: ["headhunter", "laaksEndlessMarch", "laaksSleeplessEye", "laaksHuntingLeathers", "laaksFists", "laaksTallyQuiver"],
        text: "A Jiiran Ranger, known for slaying hundreds to thousands of monsters in a single day, sleeping a few hours, and doing it all over again. Not much else is known about him, and he has not been seen in Gravewake for some years.",
        revealed: "Laak's soul has been bound to the Labyrinth, his constant entries into the Depths causing his essence to be claimed forever by it. He can no longer die, but he can no longer leave. A terrible fate." },
    haureth: { cat: "figures", title: "Emperor Haureth", uniques: ["haurethsChain", "haurethsSeal", "haurethsExecutioner"],
        text: "The Emperor of the Tarnoan Empire. He hasn't been physically seen in nearly two decades, and many believe he is dead, as the Empire has fallen into unchecked corruption and decadence in recent years." },

    // ----- Locales -----
    tarefall: { cat: "locales", title: "Tarefall", unlock: ["start"],
        text: "The only lively urban center of Gravewake, a humble city founded by General Tare a hundred years ago. You are here, aiding this town in its attempt to survive in this hellscape." },
    jakaqani: { cat: "locales", title: "Jakaqani", unlock: ["port"],
        text: "The landing site of the Makoan people, a small, struggling, rudimentary village, dwarfed by Tarefall. The Marauder made landfall here then made his way to Tarefall on an expedition for aid." },
    portLyrel: { cat: "locales", title: "Port Lyrel", unlock: ["port"],
        text: "The first expeditionary landing site and city of the Tarnoans, abandoned 200 years ago after Taerkan laid ruin to the Port. It is now infested with undead, urging many to avoid it entirely." },
    fortJanna: { cat: "locales", title: "Fort Janna", unlock: ["port"],
        text: "Once a Tarnoan security fort for prison ships passing through the bay, it was occupied by pirates, then sacked by Taela Grimrot. It still stands, infested with Grimrot's automatons." },
    ruinsOfYarged: { cat: "locales", title: "Ruins of Yarged", unlock: ["port"],
        text: "Ancient ruins of a city, untouched for centuries, until your Expedition Company settled there and built a bustling village in its remains." },
    // Landmarks on the Expedition Map (WORLD_MAP.landmarks). Placeholder text until Johnathan writes their lore.
    taerkansFall: { cat: "locales", title: "Taerkan's Fall", unlock: ["port"], text: "Where Taerkan was ultimately slain." },
    grimrotsRest: { cat: "locales", title: "Grimrot's Rest", unlock: ["port"], text: "Where Taela Grimrot was ultimately slain." },
    laaksHunt: { cat: "locales", title: "Laak's Hunt", unlock: ["port"], text: "Where Laak typically hunted, away from Tarefall." },
    atanCrater: { cat: "locales", title: "Atan Crater", unlock: ["port"], text: "Where Atan was felled, thousands of years ago." },
    endlessLabyrinth: { cat: "locales", title: "The Endless Labyrinth", unlock: ["labyrinth"], hint: "Open the Endless Labyrinth.",
        text: "The Atanhoa built the Endless Labyrinth as a testing ground and set it down in Gravewake, and its corruption has been seeping into the continent ever since. No two walks through it are the same: its halls take the shape of coast, cavern, marsh, city and waste, as if it learned them from the land it is poisoning. Each tier deeper holds a stronger guardian, and at the bottom beats the Labyrinth Heart.\n\nFew who enter come back. Fewer come back unchanged. Those who do speak of a two-headed stranger who sells power for gold, and of a feeling that the very walls are watching to see what survives. It is easy to become lost here, and once you are, the Labyrinth knows.",
        revealedWhen: "boss:10", revealedHint: "Slay the Labyrinth Heart to learn the truth.",
        revealed: "The Labyrinth is the last remaining mindscape of Atan, split into four parts by ancient heroes. The other fragments were hunted down and destroyed before they could settle into the earth, but Gravewake had already claimed it, as if it belonged there." },
    labyrinthDepths: { cat: "locales", title: "The Labyrinth Depths", unlock: ["depths"], hint: "Enter the Labyrinth Depths.", revealedWhen: "depths:laak",
        text: "Beneath the Endless Labyrinth lies a place the Labyrinth does not show you. You don't walk the Depths so much as build them: every descent hands you a scatter of halls and walkways, and you choose where they lead. At the end wait guardians older than the tiers above, each one a keeper of something the Labyrinth decided was worth keeping.",
        revealed: "The Depths are where the Labyrinth stores what it has claimed. Its guardians were challengers once. They came down too often, stayed too long, and now they are part of the walls. Somewhere down here, the greatest hunter Jiira ever sent is still hunting." },
    mapTarnansFolly: { cat: "locales", title: "Tarnan's Folly", unlock: ["map:tarnansFolly"], hint: "Complete this unique map.",
        text: "Tarnan was a Tarnoan merchant who believed the Labyrinth could be bought. He sailed his treasury into its flooded halls to found a trading port, and the Labyrinth took his ships but kept his greed. Whatever falls here melts down to coin, as if the halls are still settling his accounts." },
    mapDwellersDepths: { cat: "locales", title: "Dweller's Depths", unlock: ["map:dwellersDepths"], hint: "Complete this unique map.",
        text: "A drowned cavern that sinks further than the Labyrinth's other halls should allow. The monsters here are stronger, fattened on whatever leaks up from below. At the bottom waits the Dweller, which challengers have come to call the Eldersquid, and those who return speak little of what it looks like." },
    mapForgottenParadise: { cat: "locales", title: "Forgotten Paradise", unlock: ["map:forgottenParadise"], hint: "Complete this unique map.",
        text: "White sand and clear water, the way every continent is said to have looked before the Atanhoa's power soured it. The Labyrinth keeps this memory at its deepest tier and fills it with treasure. No one knows why it remembers Gravewake this way, or why it lets anyone see it." },
    mapPeregrinesLanding: { cat: "locales", title: "Peregrine's Landing", unlock: ["map:peregrinesLanding"], hint: "Complete this unique map.",
        text: "Named for Peregrine, a Lost One fence who traded in rings and amulets lifted from dead exiles. The Labyrinth copied his landing site in ash and glass, cache and all. Everything found here is a trinket, and none of it is cheap." },
    mapCartographersBog: { cat: "locales", title: "Cartographer's Bog", unlock: ["map:cartographersBog"], hint: "Complete this unique map.",
        text: "A Tarnoan cartographer swore he could map the Labyrinth, and walked into this marsh with a satchel of blank charts. He was never found, but his maps still wash up in the reeds. The longer you hunt here, the more the bog gives up, as if rewarding anyone who stays longer than he did." },
    mapAzinisNightmare: { cat: "locales", title: "Azini's Nightmare", unlock: ["map:azinisNightmare"], hint: "Complete this unique map.",
        text: "Azini was a Tarnoan oracle who dreamt of the Labyrinth every night, until the dreams stopped letting him wake. This city is the last of them, a twisted Tarnoan capital where every street ends in something hungry. Its monsters hit harder and live longer, and Motes are scarce." },
    mapChaoticMaelstrom: { cat: "locales", title: "Chaotic Maelstrom", unlock: ["map:chaoticMaelstrom"], hint: "Complete this unique map.",
        text: "A storm of ash and raw Atanho power that never stops turning. Havoc Motes form in its winds faster than anywhere else in the Labyrinth, and they rarely form alone. The creatures caught in it are warped by the same power, and few stay ordinary for long." },
    mapApexPredatorHideout: { cat: "locales", title: "Apex Predator Hideout", unlock: ["map:apexPredatorHideout"], hint: "Complete this unique map.",
        text: "A den where the Labyrinth keeps only its strongest hunters. Nothing ordinary lives long enough to settle here, and every beast inside is a champion of its kind. Their lairs are littered with the gear of challengers who came before, much of it finely made." },
    mapDeliriousRuins: { cat: "locales", title: "Delirious Ruins", unlock: ["map:deliriousRuins"], hint: "Complete this unique map.",
        text: "The remains of a city the Labyrinth tried to remember and got wrong. Its streets fold back on themselves, and the walls hum with corruption. Everything found here is touched by that madness: powerful, but changed forever." },
    mapFloodedRoyalCemetery: { cat: "locales", title: "Flooded Royal Cemetery", unlock: ["map:floodedRoyalCemetery"], hint: "Complete this unique map.",
        text: "A royal burial ground the marsh swallowed whole when the Labyrinth decided it wanted it. The noble dead do not rest easily, and they hit hard. The keys to the Labyrinth's guardians are said to be buried with them." },

    // ----- Regions -----
    beach: { cat: "regions", title: "The Beach", unlock: ["zone:beach"],
        text: "The prison ships of Tarno do not dock on Gravewake; they drift near, open the brig, and turn for home. Those who cannot swim the last mile come ashore anyway, a little later, with salt in their eyes and no breath in their chests. Tarefall's watch counts the tide by how many come crawling out of it. Most castaways learn to fight on this sand, and most learn it the hard way." },
    caves: { cat: "regions", title: "The Caves", unlock: ["zone:caves"],
        text: "Tarnoan prospectors cut these tunnels into the sea cliffs a century before Tare, chasing silver that was never as rich as the maps promised. When the tunnels flooded, the miners stayed. They are still digging, lanterns lit with something that is not oil, and nobody in Tarefall has worked out what they are digging toward." },
    marsh: { cat: "regions", title: "The Blighted Marsh", unlock: ["zone:marsh"],
        text: "Twenty years ago Taela Grimrot marched her dead into this fen, and when she fell, they simply stopped walking and sank where they stood. The water has been rotting around them since. Breathing the air for a day leaves a castaway weaker against fire, frost and storm alike, and the Marsh never gives that strength back while you remain." },
    keep: { cat: "regions", title: "The Forsaken Keep", unlock: ["zone:keep"],
        text: "A Tarnoan fortress built to watch the prison sea lanes, abandoned when the Empire stopped paying its garrison. The knights inside were never told to stand down. They hold the walls still, long after the flesh gave out, and treat anyone who climbs the hill as an escaped prisoner." },
    wastes: { cat: "regions", title: "The Cinder Wastes", unlock: ["zone:wastes"],
        text: "The ground here was green once, if the Makoan songs are true. Now it is ash and glass, cooked from below by whatever the Labyrinth breathes into the earth. The closer you walk to its heart, the hotter the corruption burns, and the things that live here have long since stopped being anything a scholar could name." },

    // ----- Bestiary: zones -----
    drownedGhoul: { cat: "bestiary", zone: "beach", title: "Drowned Ghoul", text: "A prisoner who never reached the shore alive. It came ashore anyway.", studied: "Ghouls still wear their shackles. Tarefall's smiths melt them down; half the nails in town were once a Tarnoan sentence." },
    saltedSkeleton: { cat: "bestiary", zone: "beach", title: "Salted Skeleton", text: "Bones scoured white by the surf and held together by brine and spite.", studied: "The salt preserves them too well. Crush the skull or they reassemble on the next tide." },
    corpseCrab: { cat: "bestiary", zone: "beach", title: "Corpse Crab", text: "Big as a shield and fat on drowned men.", studied: "Lost One children are taught to flip them with a spear. The meat is edible, if you do not ask what it ate." },
    tideboundWalker: { cat: "bestiary", zone: "beach", title: "Tidebound Walker", text: "It walks out of the sea carrying the sea's cold with it.", studied: "Walkers never stray far from the waterline. Whatever binds them was bound to the tide, not to the land." },
    saltWraith: { cat: "bestiary", zone: "beach", title: "Salt Wraith", text: "A drowned soul that forgot its body somewhere on the seabed.", studied: "Wraiths gather on nights the prison ships pass. Some say they are waiting for someone still aboard." },
    boneLantern: { cat: "bestiary", zone: "caves", title: "Bone Lantern", text: "A skull lit from within, drifting through the dark tunnels.", studied: "The flame is not oil. It burns hotter the deeper it goes, and it goes toward the Labyrinth." },
    caveWight: { cat: "bestiary", zone: "caves", title: "Cave Wight", text: "Something that froze to death underground, where nothing should freeze.", studied: "The cold follows a wight from tunnel to tunnel. Miners used to mark the walls where frost had formed overnight." },
    rottingMiner: { cat: "bestiary", zone: "caves", title: "Rotting Miner", text: "Still swinging its pick, still digging, still dead.", studied: "Their tunnels go deeper every season. No living hand has found where they lead." },
    mossboneBrute: { cat: "bestiary", zone: "caves", title: "Mossbone Brute", text: "Moss and stone grew over this thing until it could no longer tell which it was.", studied: "Brutes sleep for months in the walls. Many a castaway has rested against one by mistake." },
    blindBurrower: { cat: "bestiary", zone: "caves", title: "Blind Burrower", text: "It hunts by the sound of your heartbeat.", studied: "The Burrowers carry the Labyrinth's taint. Their venom does not burn like poison; it unmakes, slowly." },
    bogRevenant: { cat: "bestiary", zone: "marsh", title: "Bog Revenant", text: "One of Grimrot's soldiers, risen from the fen where it sank.", studied: "Revenants still march in rank when they hear a drum. Grimrot drilled them well." },
    plagueToad: { cat: "bestiary", zone: "marsh", title: "Plague Toad", text: "Swollen, warty, and leaking something that eats through leather.", studied: "Lost One healers milk them for a salve that cures rot by being worse than it." },
    marshHag: { cat: "bestiary", zone: "marsh", title: "Marsh Hag", text: "An old woman's shape, wrapped in reeds and crackling with storm.", studied: "Hags were Grimrot's apprentices, they say, left behind when she moved on. They never stopped practicing." },
    fenStalker: { cat: "bestiary", zone: "marsh", title: "Fen Stalker", text: "Long-legged and patient. You will not see it until it moves.", studied: "A stalker can wait in the water for days. Its fang is prized in Tarefall for how long it stays sharp." },
    rottingTreant: { cat: "bestiary", zone: "marsh", title: "Rotting Treant", text: "A tree that drank the Marsh's water for twenty years and learned to walk.", studied: "Cut one open and the rings are black from the year Grimrot came." },
    blackguardShade: { cat: "bestiary", zone: "keep", title: "Blackguard Shade", text: "A Keep officer's shadow, still giving orders no one living hears.", studied: "Shades remember the Keep's old punishments, and carry them out on intruders." },
    cryptKnight: { cat: "bestiary", zone: "keep", title: "Crypt Knight", text: "Full plate, full rot, and loyal to a garrison that is long gone.", studied: "Every knight still carries its last pay order. The Empire never sent the gold." },
    cinderWarlock: { cat: "bestiary", zone: "keep", title: "Cinder Warlock", text: "A Tarnoan exile who found the Keep's fires and fed them with himself.", studied: "Warlocks were the Keep's prisoners once. They burned their way out of the cells and kept on burning." },
    ironWraith: { cat: "bestiary", zone: "keep", title: "Iron Wraith", text: "An empty suit of armor, walking on cold alone.", studied: "Nothing is inside. The cold remembers the shape of the man well enough." },
    hollowCaptain: { cat: "bestiary", zone: "keep", title: "Hollow Captain", text: "The Keep's last commander, crackling with the storm that killed him.", studied: "His logbook ends mid-sentence, the night a storm struck the tower. He is still finishing it." },
    ashboundRevenant: { cat: "bestiary", zone: "wastes", title: "Ashbound Revenant", text: "A body held together by ash and the Labyrinth's will.", studied: "Revenants of the Wastes do not rot; they burn slowly from the inside, and never finish." },
    cinderHound: { cat: "bestiary", zone: "wastes", title: "Cinder Hound", text: "It hunts in packs, and leaves pawprints of glass behind it.", studied: "Hounds circle the Labyrinth in endless loops, as if guarding something, or kept away from it." },
    charredKnight: { cat: "bestiary", zone: "wastes", title: "Charred Knight", text: "Its armor fused to its skin long ago.", studied: "Some still bear Makoan markings. Not every expedition that reached the Wastes came home." },
    emberWraith: { cat: "bestiary", zone: "wastes", title: "Ember Wraith", text: "A spirit made of sparks, drawn to the warmth of the living.", studied: "Ember Wraiths are what is left when the Wastes burn a soul and leave nothing else." },
    smoulderingColossus: { cat: "bestiary", zone: "wastes", title: "Smouldering Colossus", text: "A giant of slag and stone that shakes the ground when it walks.", studied: "Colossi were built, not born. Their joints are Atanho work, worn but still turning." },

    // ----- Bestiary: campaign bosses (gate = their gateBosses key; grouped with their zone) -----
    bloatedFisher: { cat: "bestiary", zone: "beach", gate: "bloatedFisher", title: "The Bloated Fisher", text: "He worked the nets under Tarefall's cliffs until the tide took him. Now he works them from the other side, and his catch is the drowned.", studied: "The bodies in his net were prisoners off Tarno's ships. He never lets one go, and the net never gets fuller." },
    beastbat: { cat: "bestiary", zone: "caves", gate: "beastbat", title: "Malformed Beastbat", text: "Too many eyes, a skull grown crooked and a wing torn to the bone. It still flies, and it is always hungry.", studied: "The miners fed the colony their dead to keep it from the tunnels. The corruption in the bodies fed something else." },
    grimrotsGasp: { cat: "bestiary", zone: "marsh", gate: "grimrotsGasp", title: "Grimrot's Gasp", text: "A wraith the size of a house, its jaw hung open in a scream that never ends. The fen rots wherever it drifts.", studied: "When Taela Grimrot was put down, her army breathed out as one. That breath never left the Marsh." },
    hank: { cat: "bestiary", zone: "keep", gate: "hank", title: "Hank, the Prisoner", text: "The Keep could not kill him, so it chained him. The storms struck his chains so often they never stopped crackling.", studied: "Hank came off a Tarnoan prison ship in irons, and he has worn them ever since. The guards took his face a strip at a time. It did not slow him down." },
    labyrinthSentinel: { cat: "bestiary", zone: "wastes", gate: "labyrinthSentinel", title: "Labyrinth Sentinel", text: "An Atanho made in black stone: one great eye, a crown of brass, stone tentacles and a glaive. Its light turns from fire to frost to storm, and it lets no one by.", studied: "The bodies in its tentacles are not trophies. The Sentinel keeps them as a warning, and replaces them when they fall apart." },

    // ----- Bestiary: Labyrinth bosses (boss = map tier) -----
    drownedMatriarch: { cat: "bestiary", boss: 1, title: "The Drowned Matriarch", text: "She rules the Labyrinth's flooded halls, crowned in kelp.", studied: "Corruption took her from the sea of Jiira. Makoan songs mourn a queen who sailed out and never landed." },
    gorgath: { cat: "bestiary", boss: 2, title: "Gorgath, Tyrant of the Deep", text: "A cavern beast grown vast on the Labyrinth's corruption.", studied: "Gorgath was a burrower once, no larger than those in the Caves. The Labyrinth feeds what it means to test you." },
    rotMother: { cat: "bestiary", boss: 3, title: "The Rot Mother", text: "Every swamp in Gravewake is her child.", studied: "The Plague Toads of the Marsh carry her spawn. Kill her and the Marsh does not get cleaner, only quieter." },
    vellum: { cat: "bestiary", boss: 4, title: "Vellum, the Hollow King", text: "A king of paper and storm, ruling an empty city.", studied: "The Labyrinth built his city from someone's memory of Tarno. Vellum is what it guessed an Emperor looks like." },
    cindermaw: { cat: "bestiary", boss: 5, title: "Cindermaw", text: "A mouth of flame wide enough to swallow a column of knights.", studied: "Cindermaw breathes the same heat that cooked the Wastes. Some scholars think it is the source, not a symptom." },
    boneChoir: { cat: "bestiary", boss: 6, title: "The Bone Choir", text: "A hundred skulls, singing in one voice.", studied: "Each skull is a challenger who reached this tier and failed. The song gains a voice every year." },
    ashenSeraph: { cat: "bestiary", boss: 7, title: "The Ashen Seraph", text: "Wings of ash, and a face like an Atanho carving.", studied: "The closest anyone has come to seeing an Atanho. It is only a shade, and it is still enough to vaporize most." },
    stormboundWarden: { cat: "bestiary", boss: 8, title: "The Stormbound Warden", text: "The Labyrinth's jailer, chained to the storm it keeps.", studied: "The Warden does not guard the way in. It guards the way out, and whatever is meant to stay inside." },
    vorr: { cat: "bestiary", boss: 9, title: "Vorr, Eater of Paths", text: "It devours the corridors behind you as you walk them.", studied: "Vorr is why no map of the Labyrinth stays true. Every path it eats grows back somewhere else." },
    labyrinthHeart: { cat: "bestiary", boss: 10, title: "The Labyrinth Heart", text: "The beating core of the Atanhoa's testing ground.", studied: "It does not die. It only rests, and every time it wakes, the Labyrinth is a little deeper." },
    eldersquid: { cat: "bestiary", boss: "eldersquid", title: "The Eldersquid", hint: "Slain in Dweller's Depths.", text: "An ancient abomination of tentacles that waits at the bottom of the Dweller's Depths.", studied: "Its single eye and crown of shell look too much like the old depictions of Atan for anyone's comfort." },
    // Labyrinth Depths bosses (depths: their key in depthsBosses, js/depths.js).
    depthsArkea: { cat: "bestiary", boss: "depths", depths: "arkea", title: "Arkea, the Architect", hint: "Slain in the Labyrinth Depths.", text: "The one who drew the Labyrinth's halls, and redraws them still.", studied: "Every element answers to her because she built the rooms they burn in. The Depths you lay out are her blueprints. She only lets you choose which ones." },
    depthsQualikan: { cat: "bestiary", boss: "depths", depths: "qualikan", title: "Qualikan, the Shade", hint: "Slain in the Labyrinth Depths.", text: "A shadow that splits when wounded and drinks what it touches.", studied: "Qualikan was a Tarnoan treasurer who came to the Depths for the Atanhoa's gold. He found it. The coin he guards is the last thing he still owns." },
    depthsDrinnar: { cat: "bestiary", boss: "depths", depths: "drinnar", title: "Drinnar, the Warden", hint: "Slain in the Labyrinth Depths.", text: "A drowned jailer who still walks his rounds.", studied: "Drinnar kept the prison hulks of Fort Janna before the Labyrinth took him. He blocks nothing that he can't see, and he sees everything." },
    depthsTaravan: { cat: "bestiary", boss: "depths", depths: "taravan", title: "Taravan, the Blacksmith", hint: "Slain in the Labyrinth Depths.", text: "Hammer, anvil and fire, forever at work.", studied: "Whatever Taravan forges, the Labyrinth melts down by morning. He keeps working anyway. Only the shard of his anvil has ever left the Depths." },
    depthsYartern: { cat: "bestiary", boss: "depths", depths: "yartern", title: "Yartern, the Chemist", hint: "Slain in the Labyrinth Depths.", text: "A brewer of poisons who breathes his own fumes.", studied: "Yartern sought a draught that would let him survive the Labyrinth's corruption. He found one. It is the reason he can't leave." },
    depthsFrasik: { cat: "bestiary", boss: "depths", depths: "frasik", title: "Frasik, the Researcher", hint: "Slain in the Labyrinth Depths.", text: "A scholar who studies everything that comes down to the Depths, including you.", studied: "Frasik's notes fill whole halls. The Labyrinth reads them and changes accordingly. Kill him often enough, and he begins to take notes on that too." },
    depthsKlantak: { cat: "bestiary", boss: "depths", depths: "klantak", title: "Klantak, the Skinner", hint: "Slain in the Labyrinth Depths.", text: "A hunter who wears his trophies.", studied: "Klantak skins what he kills and keeps the hides in the Depths. Some of them are Lost Ones. Some of them are still warm." },
    depthsOssik: { cat: "bestiary", boss: "depths", depths: "ossik", title: "Ossik, the Shrinemaker", hint: "Slain in the Labyrinth Depths.", text: "A builder of shrines who prays to nothing.", studied: "Every Attunement Shrine in the Depths is Ossik's work. He builds them so challengers will return. He has never once been thanked." },
    depthsLaak: { cat: "bestiary", boss: "depths", depths: "laak", title: "Laak, the Lost One", hint: "Slain in the Labyrinth Depths.", text: "A Jiiran hunter who should have died years ago.", studied: "He doesn't speak. He counts. Every kill you made on the way down, he has already added to his tally." },

    // ----- Peoples & Factions -----
    makoans: { cat: "peoples", title: "Makoans", unlock: ["class:marauder", "voyage:jakaqani", "voyage:jiiran"], hint: "Trade with Jakaqani or the Jiiran.",
        text: "The Makoans are a warrior culture & sea-faring people. The continent of Jiira is mostly a collection of loose islands and peninsulas and very pocked land after what many called the \"Original Forming\", mostly free of harmful corruption except in pockets, which allowed them to prosper, much like Tarno.\n\nThey have a High Council (the Khaulia), a Chief Makoan, and a society based around honor and merit. Their chief home on Gravewake is Jakaqani. The Marauder is a Makoan, and made home on Gravewake with many other Makoans to test his mettle." },
    tarnoanEmpire: { cat: "peoples", title: "Tarnoan Empire", unlock: ["class:witch", "voyage:tarnoan"], hint: "Trade with the Tarnoan Empire.",
        text: "An opulent and detached Empire, they have fared the best since the departure of the Atanhoa thousands of years ago. Their continent has virtually no corruption, and so they have used the other continents, mostly Gravewake, as points of banishment for the less savory people of their Empire.\n\nTheir Emperor, Haureth, hasn't been physically seen in nearly two decades, and many believe he is dead, as the Empire has fallen into unchecked corruption and decadence in recent years. The Witch is a Tarnoan, exiled from the mainland for crimes against humanity and corruptive witchcraft." },
    lostOnes: { cat: "peoples", title: "Lost Ones", unlock: ["class:ranger", "unique:trophyBelt", "unique:lostOnesVenomgrips", "unique:lostOnesWhetstone", "unique:gravewalkerTreads"], hint: "Find something a Lost One made.",
        text: "Ones born on Gravewake. They do not belong to the Makoans or Tarnoans, and so they owe their allegiance only to their brethren and neighbors. Their lives are tumultuous, unforgiving and lethal, and those who live to an old age are to be respected.\n\nThe Ranger is a Lost One, born on the continent of Gravewake, who lost their parents quite young to a monster attack. They found their way to Tarefall after their escape attempt went awry." },
    atanhoa: { cat: "peoples", title: "The Atanhoa", unlock: ["entry:atan", "labyrinth"], hint: "Learn of Atan, or open the Endless Labyrinth.",
        text: "Long ago, the land was shaped by beings called the Atanhoa. They made the continents of Gravewake, Jiira and Tarno. At one point each of these continents was a paradise in and of itself, but Atanho power slowly corrupted everything it touched.\n\nNo one has seen an Atanho, but they are depicted as large single-eyed humanoids carrying mechanical staves, with extensive tentacle structures on their backs." },

    // ----- Persons of Tarefall -----
    jessHarlan: { cat: "persons", title: "Jess Harlan", subtitle: "Chief of Tarefall", unlock: ["start"],
        text: "Harlan has led Tarefall for longer than most castaways have lived in it, and she has never once let the town's wall go unmanned. She came off a prison ship like everyone else, and she has never told anyone what she was sentenced for. She swore Tarefall would never fall while she drew breath, and so far she has kept breathing.\n\nUpon meeting you into your entry into Tarefall, she saw a spark of fight in you. She asked you to defend the town and hunt down the corruption haunting this place, as it has worsened severely recently, and you agreed." },
    tarefallCitizens: { cat: "persons", title: "Citizens of Tarefall", unlock: ["start"],
		text: "The citizens of Tarefall are a hardy and robust people. Many young, fewer old, all hardened by the continent of Gravewake. One way or another, they've made their way here, mostly castaways from Tarno, and Lost Ones. Makoans make up the smallest percentage of Tarefall population, but everyone chips in equally.\n\nThe town of Tarefall has existed for nearly 100 years, and if it weren't for people like Jess Harlan and you, Gravewake would have consumed Tarefall long ago." },
	rajanHajhad: { cat: "persons", title: "Rajan Hajhad", subtitle: "Vendor", unlock: ["window:vendorModal"], hint: "Visit the Vendor.",
        text: "Rajan will buy anything, sell anything, and break down anything that neither of you wants. Nobody knows how he gets his stock past the Tarnoan blockade, and Rajan likes it that way. His prices go up when you look desperate, so try not to." },
    jinYuta: { cat: "persons", title: "Jin Yuta", subtitle: "Mote Merchant", unlock: ["window:merchantModal"], hint: "Visit the Mote Merchant.",
        text: "A Makoan who came ashore at Jakaqani with the rest of his people and spent years trying to build a trade there. When he realised his efforts were wasted on a village that could barely feed itself, he packed his stock and settled in Tarefall. He still weighs every Mote by Makoan measures, and he still sends a little of his profit back to Jakaqani." },
    jentGriggs: { cat: "persons", title: "Jent Griggs", subtitle: "Blacksmith", unlock: ["town:blacksmith"], hint: "Buy a rank of the Blacksmith.",
        text: "A gruff and aged Blacksmith who settled in Tarefall and has worked here for about a decade, after the last Blacksmith was slain. He is a Tarnoan, and prides himself on that fact. His weapons are good, but they tend to break upon the more vicious creatures of Gravewake. He grants weapon sharpening services to any who ask and with the funds to pay." },
    cultOfEmbers: { cat: "persons", title: "Cult of Embers", unlock: ["town:cult"], hint: "Buy a rank of the Cult.",
        text: "The Cult settled here soon after the founding of Tarefall, by witches and sorcerers who survived the trip from Tarno. As Makoans largely do not practice magic, most are Tarnoans, with many of the founding members having known General Tare personally. They offer infusions of their power to any who ask and with the funds to pay." },
    theRoamer: { cat: "persons", title: "The Roamer", subtitle: "Labyrinth Wanderer", unlock: ["window:roamerModal"], hint: "Meet them in the Endless Labyrinth.",
        text: "An enigmatic entity with an ever-shifting head known to Labyrinth explorers since the Labyrinth was found, the Roamer offers power for nothing in return.\n\nThey look human, though they are clearly not, as their visage changes upon every meeting, as does the selection of offerings they have.\n\nThey offer little and say even less. Though they are charitable, crossing them is ill-advised." },

    // ----- Motes (mote = its key in currencyNames) -----
    moteTransmute: { cat: "motes", mote: "transmute", text: "The commonest flake of Atanho power, faint as dust. Even this much is enough to wake an ordinary item." },
    moteAlteration: { cat: "motes", mote: "alteration", text: "A Mote that never sits still. Pressed to a Magic item, it shakes its enchantment loose and lets a new one settle." },
    moteBinding: { cat: "motes", mote: "binding", text: "Heavier than it looks, and it pulls things together. Pressed to a plain item, it binds several powers to it at once." },
    moteScouring: { cat: "motes", mote: "scouring", text: "Cold to the touch, and nothing grows near it. It strips an item back to what it was before any power reached it." },
    moteChaos: { cat: "motes", mote: "chaos", text: "It vibrates when you hold it, never at the same frequency. Every use is a gamble Rajan is happy to sell you." },
    moteExalted: { cat: "motes", mote: "exalted", text: "A Mote that only ever adds. The Tarnoans hoard them, and their nobility is said to flaunt nothing else." },
    moteTwisting: { cat: "motes", mote: "twisting", text: "A Mote bent by Gravewake's corruption. What it touches changes forever, and cannot be changed again." },
    moteAnnulment: { cat: "motes", mote: "annulment", text: "A hole in the shape of a Mote. Whatever it is pressed to loses one of its powers into it." },
    moteDivine: { cat: "motes", mote: "divine", text: "Bright enough to read by. It stirs the powers already on an item, stronger or weaker, without changing what they are." },
    moteSacred: { cat: "motes", mote: "sacred", text: "It rises when you let it go. On an item it lifts one power a step higher, never past what a craftsman could manage." },
    moteDominance: { cat: "motes", mote: "dominance", text: "Power that has outgrown its Mote. It raises one enchantment beyond the craftsman's reach and takes what it needs from another." },
    moteMirror: { cat: "motes", mote: "mirror", text: "Perhaps a hundred have ever been found. Hold something to one and its reflection steps out, perfect and unchangeable." }
};
