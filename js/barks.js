// ----- Combat barks -----
// Now and then your hero or the monster you fight says something in a speech bubble: your hero's sits by
// your Level (the Hero card in combat, the hero bar elsewhere), the monster's by its name. A bubble stays
// BARK_SECONDS of real time, whatever the game speed.
// Ambient barks come every BARK_GAP_SECONDS of real time, either your hero on a kill or a monster as it
// appears (a monster without lines hands the turn to your hero). Setting out (a new character's first fight, or
// the first Begin Combat after loading one), dying, finding a Tier 0-1 Unique and a Reflected Mote always get a line. Purely visual: nothing here runs without a real page (the balance simulator).
const BARK_SECONDS = 5, BARK_GAP_SECONDS = [60, 120];
const classBarks = {
    marauder: {
        start: ["I go forth."],
        setOut: ["My shield is polished enough.", "I thirst for blood.", "No more rest.", "I venture forth...", "Into the wastes..."],
        mirror: ["I have never laid eyes on such a treasure..."],
        kill: ["Taste fury!", "Die!", "You are weak!", "Fall to me!", "Another head on my belt...", "My fury is endless...", "You die well!", "Blood will run!", "Harder, faster!", "Fall upon me!", "Turaumakua!", "For the Khaulia!"],
        death: ["Impossible!", "I... broke..?", "No, not yet!", "I cannot... die!", "How!?"],
        find: ["A worthy relic.", "This will strengthen me.", "A good find."]
    },
    witch: {
        start: ["Finally, a playground..."],
        setOut: ["More power to accumulate...", "More souls to fetch...", "More dead to collect...", "Another journey."],
        mirror: ["Atan's tentacles, it actually exists..."],
        kill: ["Such fun!", "Perish!", "Taste my magics!", "You'll become my pawn.", "Powerless!", "Your soul is mine.", "Your spirit is brittle!", "I'll extract your essence!", "Feel the weight of power.", "For the Cult!"],
        death: ["Aiiieee!", "Ack!", "Help me!", "My power!", "I won't let it end here!"],
        find: ["My, what's this?", "Beautiful artifact...", "This emanates... power."]
    },
    ranger: {
        start: ["My time to shine."],
        setOut: ["All suited up.", "Let's go!", "Ready for anything!", "Let's do this."],
        mirror: ["By Laak, thought I'd never see one of these..."],
        kill: ["I strike true!", "Another kill!", "No sweat.", "Easy!", "Try harder next time.", "I can go all day!", "Who's next?", "I get faster!", "Tally another!", "Too slow!", "For Gravewake!"],
        death: ["Well, that hurt.", "Ouch.", "I'll have to bandage that.", "Not again...", "I've felt worse."],
        find: ["Who'd just leave this lying around?", "That's a good pull.", "This'd fetch a pretty penny...", "Uh, wow."]
    }
};
const monsterBarks = {
    undead: ["Brains...", "Must... feed...", "Urrgggh....", "Fresh... meat...", "Rotting...", "Join... us..."],
    skeleton: ["*Clack clack clack*", "Dust to dust...", "Break...", "No heart to pierce...", "*Rattle*", "Yield... marrow..."],
    wraith: ["Sufferrrrr....", "Cold... so cold...", "Your soul is mine!", "Join the void...", "I hear your heartbeat...", "Freeze in horror!"],
    pyromancer: ["Burn to ash!", "Feel the char!", "Purified by flame!", "Cinder consumes all!", "Smolder!", "Welcome the inferno!"],
    knight: ["Die.", "Pain!", "Kneel, weakling!", "My blade hungers.", "No mercy.", "Fall!", "A worthless strike."],
    fiend: ["Bleed for me!", "I'll turn you into a coat!", "Is that all?", "I'll rip you apart!", "Your trip ends here!", "Another corpse for the pile..."]
};
// Which lines each monster (zone, map and boss names, before "Pack" or a Magic/Rare name) uses. Unlisted ones stay quiet.
const monsterBarkKinds = {
    "Drowned Ghoul": "undead", "Tidebound Walker": "undead", "Rotting Miner": "undead", "Bog Revenant": "undead", "Ashbound Revenant": "undead", "The Drowned Matriarch": "undead",
    "Salted Skeleton": "skeleton", "Bone Lantern": "skeleton", "Mossbone Brute": "skeleton", "The Bone Choir": "skeleton",
    "Salt Wraith": "wraith", "Cave Wight": "wraith", "Blackguard Shade": "wraith", "Iron Wraith": "wraith", "Ember Wraith": "wraith",
    "Cinder Warlock": "pyromancer",
    "Crypt Knight": "knight", "Charred Knight": "knight", "Hollow Captain": "knight", "Vellum, the Hollow King": "knight",
    "Fen Stalker": "fiend"
};
let nextBarkAt = 0, nextBarker = "hero", setOutBarked = null; // the character that has had its setting-out line this session
const barkTimers = {};

const barkDue = () => { if (!nextBarkAt) scheduleBark(); return Date.now() >= nextBarkAt };
const pickLine = lines => lines[Math.floor(Math.random() * lines.length)];
const monsterBarkLines = foe => foe && monsterBarks[monsterBarkKinds[foe.baseName || foe.name.replace(/ Pack$/, "")]];

function showBark(id, lines) {
    if (!setting("barks")) return;
    if (bgBark(id, lines)) return;
    const bubble = el(id);
    bubble.textContent = pickLine(lines);
    bubble.hidden = false;
    bubble.classList.remove("speaking");
    void bubble.offsetWidth; // restart the animation when a new line replaces one still showing
    bubble.classList.add("speaking");
    clearTimeout(barkTimers[id]);
    barkTimers[id] = setTimeout(() => bubble.hidden = true, BARK_SECONDS * 1000)
}

function heroBark(situation) {
    const lines = classBarks[player?.classKey]?.[situation];
    if (hasRealPage() && lines) showBark(el("combatView").hidden ? "heroBarBark" : "heroBark", lines)
}

function scheduleBark() {
    nextBarkAt = Date.now() + (BARK_GAP_SECONDS[0] + Math.random() * (BARK_GAP_SECONDS[1] - BARK_GAP_SECONDS[0])) * 1000;
    nextBarker = Math.random() < .5 ? "hero" : "monster"
}

// Setting out from Town: once per session, the first-combat line for a character with no kills yet, otherwise a
// session line. The ambient clock starts over every time.
function barkOnCombatStart() {
    if (!hasRealPage()) return;
    scheduleBark();
    if (setOutBarked === player) return;
    setOutBarked = player;
    heroBark(player.lifetime.kills ? "setOut" : "start")
}

function barkOnKill() {
    if (!hasRealPage() || !barkDue() || nextBarker !== "hero") return;
    scheduleBark();
    heroBark("kill")
}

// A new monster in combat speaks on its turn; one without lines passes the turn to your hero's next kill.
function barkOnEnemySpawn(foe) {
    if (!hasRealPage() || !player?.combatActive || !barkDue() || nextBarker !== "monster") return;
    const lines = monsterBarkLines(foe);
    if (!lines) return nextBarker = "hero";
    scheduleBark();
    showBark("enemyBark", lines)
}

function barkOnFind(item) {
    if (item.rarity === "Unique" && (uniqueDefs[item.uniqueKey]?.tier ?? 9) <= 1) heroBark("find")
}
