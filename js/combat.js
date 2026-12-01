// ----- Combat feedback -----
// Floating damage numbers over the life bars, and toast popups for rare currency drops.
// Purely visual: skipped when there's no real page (the balance simulator) or nobody is looking.
const hasRealPage = () => typeof document.createElement === "function";
// Chrome can drop a canvas's drawing context while the window is minimized or hidden, and if its own retries fail
// meanwhile the canvas stays black until it is resized. reviveCanvas sizes a canvas to nothing and back: the same
// fresh start maximizing the window gave it.
const canvasLost = canvas => Boolean(canvas?.getContext("2d").isContextLost?.());
function reviveCanvas(canvas) {
    const { width, height } = canvas;
    canvas.width = canvas.height = 0;
    canvas.width = width;
    canvas.height = height
}
const floatTextNext = {};

// Your damage, colour-coded by type: dmgTag marks a number in float text, damageMarkup colours it
// (Physical keeps the default colour). A hit with several damage types joins one tag per part.
// The same tags also colour item names by rarity ({rare:Name}) and motes by type ({cur-chaos:Havoc Mote}).
const DAMAGE_TAG = /\{(physical|fire|cold|lightning|chaos|normal|magic|rare|unique|cur-[a-z]+):([^{}]+)\}/g,
    DOT_ELEMENTS = { ignite: "Fire", poison: "Chaos", drain: "Chaos", bleed: "Physical", bloodedBleed: "Physical" };
const dmgTag = (text, element) => `{${element.toLowerCase()}:${text}}`;
const tagClass = type => type === "physical" ? "hit-physical" : type.startsWith("cur-") ? `${type} cur-text` : ["normal", "magic", "rare", "unique"].includes(type) ? `rarity-${type}` : `dmg-${type}`;
const damageMarkup = text => escapeHtml(text).replace(DAMAGE_TAG, (_, type, part) => `<span class="${tagClass(type)}">${part}</span>`);
// Mod and stat text, colour-coded: damage types, Life/Mana/Energy Shield, defences and attributes each take their colour.
const KEYWORDS = /\b(Energy Shield|Fire|Cold|Lightning|Chaos|Elemental|Physical|Life|Mana|Armour|Evasion|Strength|Dexterity|Intelligence)\b/g;
const keywordMarkup = html => html.replace(KEYWORDS, word => `<span class="kw-${word.split(" ")[0].toLowerCase()}">${word}</span>`);

// Settings > Damage numbers: Big hits keeps critical strikes (dealt or taken); Off drops every damage number.
// Words (Evade, Block, Immune), heals and gold always show.
const damageNumberShown = kind => setting("damageNumbers") === "all" || !["", "hit", "crit", "dot", "taken", "taken crit", "takenCrit"].includes(kind)
    || (setting("damageNumbers") === "big" && /crit/i.test(kind));
function showFloatText(layerId, text, kind = "") {
    if (!hasRealPage() || document.hidden || el("combatView").hidden) return;
    // The battleground always hears the hit (it plays the cast and the monster's lunge); bgText hides the number.
    if (bgOn()) return bgFloat(layerId, text, kind);
    if (!damageNumberShown(kind)) return;
    const layer = el(layerId),
        now = performance.now(),
        // Up to four hits land in one tick; stagger them so the numbers don't stack on each other.
        delay = Math.min(600, Math.max(0, (floatTextNext[layerId] || 0) - now));
    floatTextNext[layerId] = now + delay + 150;
    while (layer.childElementCount >= 8) layer.firstElementChild.remove();
    const span = document.createElement("span");
    span.className = `float-text ${kind}`;
    span.innerHTML = damageMarkup(text);
    span.style.left = `${30 + Math.random() * 40}%`;
    span.style.animationDelay = `${delay}ms`;
    span.addEventListener("animationend", () => span.remove());
    layer.appendChild(span)
}

// System messages (Codex, runes, Brilliance, Labyrinth tiers, errors, critical ones) stack on the left; loot and currency
// on the right. Both sit under an open window's dimming (see "Notification lane" in styles.css). A message already
// showing counts up ("×2") and restarts its timer instead of stacking again; `key` names what counts as the same message.
// Loot toasts (loot = true) stay quiet while the Inventory is open, so they don't cover its buttons.
const SYSTEM_TOASTS = ["notice", "brilliance", "tier"];
function showToast(html, kind = "", loot = false, key = `${kind}|${html}`) {
    if (!hasRealPage() || (loot && activeTab === "inventory")) return;
    const stack = el(SYSTEM_TOASTS.includes(kind) ? "systemToastStack" : "toastStack"),
        same = [...stack.querySelectorAll(".toast:not(.critical):not(.leaving)")].find(toast => toast.dataset.key === key);
    if (same) {
        same.dataset.count = Number(same.dataset.count || 1) + 1;
        same.innerHTML = `${html}<i class="toast-count">×${same.dataset.count}</i>`;
        return toastTimer(same, kind)
    }
    while (stack.querySelectorAll(".toast:not(.critical)").length >= 3) stack.querySelector(".toast:not(.critical)").remove();
    const toast = document.createElement("div");
    toast.className = `toast ${kind}${loot ? " loot" : ""}`;
    toast.dataset.key = key;
    toast.innerHTML = html;
    stack.appendChild(toast);
    toastTimer(toast, kind)
}
function toastTimer(toast, kind) {
    clearTimeout(toast.leaveTimer);
    toast.leaveTimer = setTimeout(() => {
        toast.classList.add("leaving");
        toast.addEventListener("animationend", () => toast.remove())
    }, kind === "mirror" || kind === "brilliance" ? 9000 : kind === "divine" || kind === "unique" || kind === "treasure" ? 6000 : 4000)
}

// Critical messages (a death, a full Inventory) stay at the top of the system stack until clicked, one of each at most.
function showCritical(key, label, text) {
    if (!hasRealPage()) return;
    const stack = el("systemToastStack");
    let toast = stack.querySelector(`.toast.critical[data-key="${key}"]`);
    if (!toast) {
        toast = document.createElement("div");
        toast.className = "toast critical";
        toast.dataset.key = key;
        toast.dataset.tip = "Click to dismiss";
        toast.addEventListener("click", () => toast.remove());
        stack.prepend(toast)
    }
    toast.innerHTML = `<b>${escapeHtml(label)}</b><small>${escapeHtml(text)}</small><span class="toast-dismiss">Click to dismiss</span>`
}
function clearCritical(key) { document.querySelector(`#systemToastStack .toast.critical[data-key="${key}"]`)?.remove() }

// Messages worth reading (errors, crafting results, deaths, lost portals) pop up as a toast.
function notice(text) {
    if (hasRealPage() && !el("benchModal").hidden) { benchResult = text; return } // shown under the Bench's item card
    if (hasRealPage() && !el("vendorModal").hidden) { vendorNote = escapeHtml(text); return } // the Vendor's footer
    if (hasRealPage() && !el("merchantModal").hidden) { merchantNote = escapeHtml(text); return } // the Merchant's footer
    showToast(`<small>${escapeHtml(text)}</small>`, "notice")
}

// Large glowing "Level Up!" banner at the bottom of the screen.
let levelUpTimer = null;
function showLevelUpBanner(level) {
    if (!hasRealPage()) return;
    bgLevelUp();
    if (!setting("levelUpBanner")) return;
    const banner = el("levelUpBanner");
    el("levelUpLevel").textContent = `Level ${level}`;
    // In combat the banner rises over the Battleground stage instead of the bottom of the window.
    const stage = el("bgStage"), onStage = !el("combatView").hidden && bgOn();
    if (onStage && banner.parentElement !== stage) stage.appendChild(banner);
    else if (!onStage && banner.parentElement === stage) el("toastStack").before(banner);
    banner.hidden = false;
    banner.classList.remove("showing");
    void banner.offsetWidth; // restart the animation when levels come back to back
    banner.classList.add("showing");
    clearTimeout(levelUpTimer);
    levelUpTimer = setTimeout(() => { banner.hidden = true; banner.classList.remove("showing") }, 3800)
}

// Grand drops: chase Uniques (Tier 0 and chase Heirlooms), Legendaries, Reflected Motes and drops a custom Loot Filter
// "Announce" rule marks (drop.alert, from lootFilterAlert; coloured by rarity) get no toast. A drop the
// Battleground shows lands under a pillar of light while the stage darkens round it (bgAddDrop, bgArt.drop); anywhere
// else a big banner at the top of the screen pulses slowly, then fades away. `edge`: the stage's edge glows too.
const GRAND_DROPS = {
    chase: { top: "The Atanhoa bless you...", label: "Chase Unique" },
    legendary: { top: "The Labyrinth yields a Legendary...", label: "Legendary Unique", edge: true },
    mirror: { top: "The Atanhoa bless you...", label: "Absurdly Rare", edge: true },
    filter: { top: "Hunted Loot Drops!", label: "Hunted Loot" }
};
// Which grand drop a drop ({ item } or { currency }) is, or "".
const grandDropKind = drop => drop.currency === "mirror" ? "mirror" : isLegendary(drop.item) ? "legendary"
    : drop.item?.rarity === "Unique" && (uniqueDefs[drop.item.uniqueKey]?.tier === 0 || isChaseHeirloom(drop.item)) ? "chase"
    : drop.item && drop.alert ? "filter" : "";
// What a grand drop says it is: a Loot Filter drop names the rule it matched.
const grandDropLabel = drop => drop.grand === "filter" ? `${GRAND_DROPS.filter.label} · ${drop.alert}` : GRAND_DROPS[drop.grand].label;

// Off the Battleground a Loot Filter banner reads "Hunted Loot Drops!" over its name, then the rule it matched.
function showGrandDrop(kind, name, drop = {}) {
    if (!hasRealPage() || (bg.collecting && !el("combatView").hidden)) return; // the Battleground shows it in the world
    const def = GRAND_DROPS[kind], banner = document.createElement("div");
    banner.className = `grand-banner grand-${kind}${drop.item ? ` grand-${drop.item.rarity.toLowerCase()}` : ""}`;
    banner.setAttribute("aria-live", "polite");
    banner.innerHTML = `<span>${def.top}</span><b>${escapeHtml(name)}</b><small>${escapeHtml(kind === "filter" ? `Loot Filter · ${drop.alert}` : def.label)}</small>`;
    banner.addEventListener("animationend", event => { if (event.animationName === "grand-banner-out") banner.remove() });
    el("levelUpBanner").after(banner)
}

// Adds one currency drop to the player, plus a toast for anything rarer than Sublime and Light Motes.
function dropCurrency(type) {
    player.currencies[type] += 1;
    player.lifetime.currencyFound[type]++;
    bgDrop({ currency: type });
    const name = currencyNames[type],
        label = type === "mirror" ? "Extremely rare drop" : ["divine", "sacred", "dominance"].includes(type) ? "Very rare drop" : "Currency drop";
    if (type === "mirror") showGrandDrop("mirror", `${withArticle(currencyNames.mirror)} has been found.`);
    // No toast while you watch the Battleground: the Mote's label on the ground already says it.
    else if (!["transmute", "alteration"].includes(type) && !(bgOn() && !el("combatView").hidden)) showToast(`<span class="toast-label">${label}</span><b>${name}</b><small>You have ${player.currencies[type].toLocaleString()}</small>`, type, true, `currency|${type}`);
    if (type === "mirror") heroBark("mirror")
}

// Adds one Treasure (see treasureDefs) to the player, with its own toast.
function dropTreasure(key) {
    const def = treasureDefs[key];
    player.treasures[key] = (player.treasures[key] || 0) + 1;
    bgDrop({ treasure: key });
    showToast(`<span class="toast-label">Treasure Found!</span><b>${escapeHtml(def.name)}</b><small>Right-click to open it, click to see your Treasures</small>`, "treasure", true, `treasure|${key}`);
    noteFirstDrop("treasure")
}

// One-time pop-ups for a character's first gear, Unique, Treasure and Map found in combat (saved per character).
const FIRST_DROP_POPUPS = {
    item: ["First item!", "Identify it, then weigh it against what you wear.\nEquip it, craft on it, sell it, or break it down for Motes at the Vendor."],
    unique: ["Unique Found!", "Uniques bend a build around them.\nWear it if it fits, or break it down at the Vendor."],
    treasure: ["Treasure Found!", "Treasures hold Gold, Motes or even a Unique.\nRight-click it under Loot in your Inventory to open it."],
    map: ["Map Found!", "Maps are zones of their own in the Endless Labyrinth, Tiers 1 to 10.\nCraft on them like gear. They hold far more loot than the open zones."]
};
let firstDropQueue = [];
function noteFirstDrop(key) {
    if (!player.combatActive || player.firstDrops[key]) return;
    player.firstDrops[key] = true;
    firstDropQueue.push(key);
    showFirstDrop()
}
// Shows the next waiting pop-up once the last one is closed.
function showFirstDrop() {
    if (!hasRealPage() || !firstDropQueue.length || !el("firstDropModal").hidden) return;
    if (handsBusy()) return whenHandsFree(showFirstDrop);
    const [title, text] = FIRST_DROP_POPUPS[firstDropQueue.shift()];
    el("firstDropTitle").textContent = title;
    el("firstDropText").textContent = text;
    el("firstDropModal").hidden = false
}

function normalizeVitals() {
    player.hp = Math.min(player.hp, getLifeCap());
    player.mana = Math.min(player.mana, getMaxMana());
    player.es = Math.min(player.es, getMaxEs())
}

// Opening a map, Boss Key or the Labyrinth Depths starts you fresh: full Life, Mana and Energy Shield, and no
// damage still owed (Dran's Heartstone, Unflinching), and Leech Vessel's save ready. Returning through a portal
// into the same run does not.
function freshForRun() {
    player.hp = getLifeCap();
    player.mana = getMaxMana();
    player.es = getMaxEs();
    player.heartstone = [];
    player.unflinchingDefer = [];
    player.bloodSaveReadyAt = 0
}

// Every class starts with two Coral Rings whose regeneration carries a fresh character through
// level 1's chip damage; the first dropped rings with a Life Regen mod replace them.
const STARTER_RING_REGEN = 3;
function starterRing() {
    const ring = makeItem("ring", "Normal", 1, "Coral Ring"),
        regen = ring.base.find(stat => stat.key === "regen");
    if (regen) regen.value = STARTER_RING_REGEN;
    return ring
}

// The Welcome window shows once, after the first character ever made on this browser.
const WELCOME_KEY = "gravewake-welcomed";

function startGame() {
    const character = classes[selectedClass];
    let firstCharacter = false;
    try { firstCharacter = !localStorage.getItem(WELCOME_KEY) && !listSavedGames().length; localStorage.setItem(WELCOME_KEY, "1") } catch {}
    player = createDefaultPlayer(selectedClass, selectedSkill);
    itemId = 1;
    lootQueue = [];
    firstDropQueue = [];
    resetWarbandCache();
    const weapon = makeItem("weapon", "Normal", 1, starterWeaponFor(selectedSkill, selectedClass)),
        offhand = character.starterOffhand && weapon.hands !== 2 ? makeItem("offhand", "Normal", 1, character.starterOffhand) : null,
        armor = makeItem("armor", "Normal", 1, character.starterArmor),
        ring = starterRing(),
        ring2 = starterRing();
    player.inventory.push(...[weapon, offhand, armor, ring, ring2].filter(Boolean));
    player.equipped.weapon = weapon.id;
    player.equipped.offhand = offhand ? offhand.id : null;
    player.equipped.armor = armor.id;
    player.equipped.ring = ring.id;
    player.equipped.ring2 = ring2.id;
    invalidateStats();
    player.hp = getMaxHp();
    player.mana = getMaxMana();
    player.es = getMaxEs();
    enemy = null;
    showStartPanel(null);
    el("game").hidden = false;
    restoreUiMemory();
    showTab("town");
    resumeCompany();
    renderAll();
    if (!loopId) loopId = setInterval(heartbeat, 500);
    if (firstCharacter) el("welcomeModal").hidden = false
}

// Hardcore: one life. The dead character's save is deleted; the mode's War Chest and Expedition Company stay,
// so the next character can pick up what this one stored. Back to the main menu.
function hardcoreDeath() {
    const name = `${classTitle()} (Level ${player.level})`;
    pauseCompany();
    try {
        if (player.saveId) deleteSave(player.saveId);
    } catch (error) {
        console.warn("Unable to delete the Hardcore save.", error)
    }
    player = enemy = null;
    lootQueue = [];
    resetWarbandCache();
    hideItemTooltip(true);
    document.querySelectorAll(".modal").forEach(modal => modal.hidden = true);
    el("game").hidden = true;
    showStartPanel();
    showCritical("hardcore", "Fallen for good", `Your ${name} has died. In ${modeInfo().name} you only get one life: this character is gone for good. Your War Chest remains.`)
}

// Options > Main Menu: saves this character and leaves it for the main menu.
function returnToMainMenu() {
    confirmPopup({ title: "Return to the main menu?", text: "Your character is saved first.", ok: "Main Menu" }).then(yes => {
        if (!yes || !player) return;
        flushAutosave();
        leaveGame()
    })
}

// Closes the running game for the main menu without saving (callers save first when they should).
function leaveGame() {
    clearTimeout(autosaveTimer);
    training = null;
    autosaveTimer = 0;
    pauseCompany();
    clearInterval(loopId);
    loopId = null;
    lastPlayBeat = tickClock = 0; // the next game's first beat doesn't count the time spent in the menu
    player = enemy = null;
    lootQueue = [];
    firstDropQueue = [];
    worldMapOpen = false;
    resetWarbandCache();
    hideItemTooltip(true);
    document.querySelectorAll(".modal").forEach(modal => modal.hidden = true);
    el("game").hidden = true;
    showStartPanel()
}

// Options > Exit: saves, then leaves. Embedded (itch.io runs the game in an iframe) it sends the whole
// tab back to the game's page, which also drops fullscreen and keeps the page's "Run game" button.
// Played from a file it closes the tab. If the browser refuses either, it falls back to the main menu.
function exitGame() {
    confirmPopup({ title: "Exit Gravewake?", text: "Your character is saved first.", ok: "Exit" }).then(yes => {
        if (!yes || !player) return;
        flushAutosave();
        const embedded = window.top !== window, page = embedded && hostPageUrl();
        try { page ? window.top.location.href = page : window.close() } catch (e) { /* blocked */ }
        setTimeout(leaveGame, embedded ? 1500 : 300)
    })
}

// The game's itch.io page. Browsers usually tell an embedded game only the host's site, not the page.
const ITCH_PAGE_URL = "https://threnodyes.itch.io/gravewake";

// The page hosting the game: the referrer when it carries the full path, else the itch page, else the host's site.
function hostPageUrl() {
    const ref = document.referrer;
    if (ref && new URL(ref).pathname.length > 1) return ref;
    return ITCH_PAGE_URL || ref || window.location.ancestorOrigins?.[0] || ""
}

function beginCombat() {
    if (player.combatActive) return;
    if (overburdened()) return notice(OVERBURDENED_BLOCK);
    player.rout = 0; // Rune of the Rout: every trip out starts again
    clearRecapHits();
    endTraining();
    closeHoard();
    if (!ensureSkillWeapon()) return renderAll();
    blessWells();
    if (player.mapRun) {
        if (!enemy?.mapEnemy) enemy = createEnemy();
        player.combatActive = true;
        showStage();
        renderAll();
        barkOnCombatStart();
        return
    }
    const zone = zones[player.zone];
    if (!zoneOpen(player.zone)) {
        notice(`${zone.name} is shut: ${zoneLockText(player.zone)}.`);
        renderAll();
        return
    }
    if (!enemy || enemy.zoneKey !== player.zone || enemy.mapEnemy || enemy.gate) enemy = createEnemy();
    player.combatActive = true;
    showStage();
    renderAll();
    barkOnCombatStart()
}

// Leaving a map for Town spends one of its portals, like a death does.
// The Labyrinth Depths has no portals: leaving keeps your place, but a boss fight starts over.
function returnToTown() {
    const run = player.combatActive && player.mapRun;
    if (!(run && !run.depths && run.portals <= 1)) return leaveForTown();
    confirmPopup({ title: "Leave on your last portal?", text: "Leaving now loses the map.", ok: "Leave", danger: true, run })
        .then(yes => { if (yes && player?.combatActive && player.mapRun === run) leaveForTown() })
}
function leaveForTown() {
    setCombatPaused(false);
    const leavingMap = player.mapRun && player.combatActive,
        depths = Boolean(player.mapRun?.depths);
    player.combatActive = false;
    player.attackMeter = 0;
    endTraining();
    if (leavingMap && depths) leaveDepthsFight();
    else if (leavingMap) useMapPortal();
    showTab("town");
    renderAll()
}

// A drop the full Inventory can't hold sends the hero to Tarefall (a portal spent, as leaving is) instead of
// being thrown away, and no fight starts again until there's room. With the Disenchanters' Shack taking
// overflow, drops still have somewhere to go.
const OVERBURDENED_BLOCK = "Clear your inventory to return to Combat.";
const overburdened = () => packCount() >= INVENTORY_LIMIT && !getLootFilter().toShack;
let overburdenPending = false; // a drop found no room this tick (receiveItem)
function returnOverburdened() {
    if (!player.combatActive) return;
    leaveForTown();
    showOverburdened()
}
function showOverburdened() { if (hasRealPage()) whenHandsFree(openOverburdened) }
function openOverburdened() { el("overburdenedModal").hidden = false }

// ----- Campaign bosses (gateBosses: a node between two zones on the Expedition Map) -----
// The boss still guarding a zone or the Labyrinth ("labyrinth"), or null.
const gateGuarding = key => Object.keys(gateBosses).find(gate => gateBosses[gate].next === key && !player.gateBosses.includes(gate)) || null;
const zoneOpen = key => player.level >= zones[key].min && !gateGuarding(key);
const labyrinthOpen = () => player.level >= MAP_UNLOCK_LEVEL && !gateGuarding("labyrinth");
// Why a zone (or the Labyrinth) is shut, for its node and buttons.
function zoneLockText(key) {
    const level = key === "labyrinth" ? MAP_UNLOCK_LEVEL : zones[key].min;
    return player.level < level ? `Unlocks at level ${level}` : `Slay ${gateBosses[gateGuarding(key)].name}`
}

// Fight a campaign boss: you set out from its zone; leaving or dying resets it. Slain ones can be fought again.
function beginGateFight(key) {
    const gate = gateBosses[key];
    if (!gate || player.combatActive || player.mapRun) return;
    if (overburdened()) return notice(OVERBURDENED_BLOCK);
    if (!zoneOpen(gate.zone) || player.level < gate.level) return notice(`${gate.name} can be challenged once ${zones[gate.zone].name.split(": ")[1]} is open and you are level ${gate.level}.`);
    endTraining();
    closeHoard();
    if (!ensureSkillWeapon()) return renderAll();
    player.zone = gate.zone;
    player.expeditionMode = "zones";
    blessWells();
    enemy = createEnemy(key);
    worldMapOpen = false;
    worldCard = null;
    player.combatActive = true;
    showTab("combat");
    renderAll();
    barkOnCombatStart()
}

function createGateEnemy(key) {
    const gate = gateBosses[key], zone = zones[gate.zone],
        hp = Math.floor(zone.hp * ZONE_MONSTER_LIFE * (1 + (zone.max - zone.min) * .12) * BOSS_LIFE * GATE_LIFE_MORE * (gate.lifeMore || 1));
    return { name: gate.name, damageType: gate.elements?.[0] || gate.type, zoneKey: gate.zone, level: gate.level, hp, maxHp: hp, damage: Math.floor(enemyHitAt(gate.zone, zone.max) * BOSS_DAMAGE * GATE_DAMAGE_MORE * (gate.damageMore || 1)), crit: 10, boss: true, gate: key }
}

// Hank swaps damage type before each attack; the Labyrinth Sentinel turns element every switchSeconds (gameTick).
function gateBossTurn(attacking) {
    const gate = gateBosses[enemy?.gate], seconds = enemy?.fightSeconds || 0;
    if (!gate?.elements || (attacking ? gate.switchSeconds : !gate.switchSeconds || !seconds || seconds % gate.switchSeconds)) return;
    enemy.damageType = gate.elements[(gate.elements.indexOf(enemy.damageType) + 1) % gate.elements.length];
    if (gate.switchSeconds) bossCall(`Turns to ${damageTypeNames[enemy.damageType]}!`)
}

// After its loot: the first kill opens the next zone (or the Labyrinth) and pays its bounty. You return to Tarefall.
function gateBossSlain(foe) {
    const gate = gateBosses[foe.gate], first = !player.gateBosses.includes(foe.gate),
        next = gate.next === "labyrinth" ? "The Labyrinth" : zones[gate.next].name.split(": ")[1];
    if (first) {
        player.gateBosses.push(foe.gate);
        payGateBounty(gate)
    }
    track("bossKills");
    rollChaseRune("act", CHASE_FIND_CHANCE.gateBoss);
    player.combatActive = false;
    player.attackMeter = 0;
    enemy = null;
    showToast(`<span class="toast-label">Boss defeated</span><b>${escapeHtml(gate.name)}</b><small>${first ? `${next} is open` : `${next} stays open`}</small>`, "tier");
    requestAutosave();
    showTab("town")
}

// A campaign boss's first-kill bounty: an unidentified Unique of your class at its level, then its Motes and Treasures.
function payGateBounty(gate) {
    receiveItem(unidentify(makeUnique(gate.level, false, { tierFor: unidentifiedTier })), true);
    Object.entries(gate.bounty || {}).forEach(([key, count]) => { for (let i = 0; i < count; i++) treasureDefs[key] ? dropTreasure(key) : dropCurrency(key) })
}

// ----- Training Grounds (the World Map, beside Tarefall) -----
// Your current zone's monsters at your level, as a Normal, Magic or Rare pack or a boss, one after another.
// No experience, gold, loot or death: kills only do what a kill does in combat (applyKillEffects), and a lethal
// hit restores you and counts as a fall. The enemy card shows measured DPS, average time to kill and falls.
const TRAINING_KINDS = ["Normal", "Magic", "Rare", "Boss"];
let training = null; // { kind, damage, seconds, kills, killSeconds, falls } while training

function beginTraining(kind) {
    if (player.combatActive || player.mapRun || !TRAINING_KINDS.includes(kind)) return;
    if (!ensureSkillWeapon()) return renderAll();
    closeHoard();
    training = { kind, damage: player.lifetime.damageDealt, seconds: player.lifetime.combatSeconds, kills: 0, killSeconds: 0, falls: 0 };
    enemy = createEnemy();
    worldMapOpen = false;
    worldCard = null;
    player.combatActive = true;
    showTab("combat");
    renderAll();
    barkOnCombatStart()
}

// A Training Grounds monster: the zone's own, forced to the chosen rarity; a Boss has map-boss Life and damage.
function createTrainingEnemy(kind) {
    const foe = createZoneEnemy();
    if (kind === "Boss") {
        const hp = Math.floor(foe.hp * BOSS_LIFE);
        Object.assign(foe, { name: `${foe.name} Champion`, level: foe.level + 2, hp, maxHp: hp, damage: Math.floor(foe.damage * BOSS_DAMAGE), crit: foe.crit + 5, boss: true })
    } else foe.forceRarity = kind;
    foe.training = kind;
    return foe
}

function trainingKill() {
    const defeated = enemy;
    training.kills += 1;
    training.killSeconds += defeated.fightSeconds || 0;
    applyKillEffects(defeated);
    bgKill(defeated, 0);
    enemy = createEnemy()
}

// Leaving training (Town, or any other fight) clears its monster.
function endTraining() {
    if (enemy?.training) enemy = null;
    training = null
}

// ----- Skill mechanics -----
// Enemy debuffs live in enemy.status ({ key: { stacks, remaining } }), damage over time in
// enemy.dots, and both tick once per second in tickEnemyEffects().
const MONSTER_REGEN_DELAY = 2, // seconds without taking damage before a monster regenerates
    STALEMATE_SECONDS = 120, // a non-boss fight this long ends with the monster retreating
    SHOCK_EFFECT = .15, // Shocked enemies take 15% more damage
    CHILL_EFFECT = .20, // Chilled enemies deal 20% less damage
    STANCE_DAMAGE_TAKEN = .10, // Broken stance: takes 10% more...
    STANCE_DAMAGE_DEALT = .20, // ...and deals 20% less
    SHOCKED_KILL_MAX = 5, // Makoan Mirror: Shocked kills counted "recently"...
    SHOCKED_KILL_SECONDS = 4, // ...for this long
    OVERLOAD_SHOCK_SECONDS = 4; // Imperial Refractor: you are Shocked this long on reaching maximum Power Charges

function statusStacks(key) {
    const status = enemy?.status?.[key];
    return status && status.remaining > 0 ? status.stacks : 0
}

function applyStatus(key, seconds, maxStacks = 1) {
    // Withering Presence raises the Wither cap.
    if (key === "wither") maxStacks = Math.max(maxStacks, brillianceValue("brl_witheringPresence", "max", false)) + runeStat("witherMax");
    const status = enemy.status[key] ||= { stacks: 0, remaining: 0 };
    status.stacks = status.remaining > 0 ? Math.min(maxStacks, status.stacks + 1) : 1;
    // A full-duration application is your own again: Taerkan's Undying Ember resets it to this when the pack dies.
    if (seconds >= status.remaining) Object.assign(status, { duration: seconds, carried: false });
    status.remaining = Math.max(status.remaining, seconds)
}

// How much more damage the current enemy takes from your hits and damage over time.
function enemyDamageTakenMultiplier(element) {
    return (1 + (statusStacks("shock") ? shockEffect() : 0) + (statusStacks("stance") ? STANCE_DAMAGE_TAKEN : 0) + .05 * statusStacks("wither"))
        * (element === "Physical" ? 1 + .06 * statusStacks("rend") : 1)
        * (enemyHasMod("armoured") ? .7 : 1)
        * (uniqueStat("staggerTakenMore") && isStaggered() ? 1 + uniqueStat("staggerTakenMore") : 1)
}
const RIMEWAKE_CHILL_SECONDS = 2;

// How much of its damage the current enemy still deals (Chill, broken stance, Depths and Labyrinth boss enrage).
// Windcleaver: Cleaved enemies deal less damage per stack.
// A pack hits for its living share: each slain member takes its part of the pack's damage away (bosses and Echoes have no pack).
const packLivingShare = foe => foe && !foe.boss && foe.packSize > 1 ? standingMembers(foe) / foe.packSize : 1;
function enemyDamageDealtMultiplier() {
    return packLivingShare(enemy) * (1 - uniqueStat("cleaveWeaken") * (enemy?.cleaved || 0)) * (1 - (statusStacks("chill") ? CHILL_EFFECT : 0)) * (1 - (statusStacks("stance") ? STANCE_DAMAGE_DEALT : 0)) * depthsBossDamageMore() * labBossDamageMore() * mindscapeDamageMore()
}

// Brilliance "more" damage for your damage over time of one kind (Pyre Lord, Bloodletter, Plague Coil, Ancestral Ward).
// Runes: Decay (every kind), the Funeral Pyre (Ignite), Open Veins (Bleeding), the Fester (Poison). Passives: increased Damage over Time.
// Path of Corruption keeps every ailment: its Bleeds and Ignites deal Chaos Damage (tickEnemyEffects).
function dotMore(kind) {
    // Brute's Covenant: Ignites, Poisons and Drains (and Path of Corruption's Chaos Bleeds) deal nothing.
    if (dealsOnlyPhysical() && (DOT_ELEMENTS[kind] !== "Physical" || uniqueStat("chaosOnly"))) return 0;
    return (kind === "ignite" ? 1 + brillianceValue("brl_pyreLord", "more") : kind === "bleed" ? 1 + brillianceValue("brl_bloodletter", "more") : kind === "poison" ? 1 + brillianceValue("brl_plagueCoil", "more") : 1) * brillianceStacker("brl_ancestralWard")
        * (1 + getPassiveStats().dotDamage + uniqueStat("dexDotIncreased") * Math.floor(getAttribute("dex") / ATTR_ADDED_PER)) * (1 + runeStat("dotMoreAll")) * (1 + (kind === "ignite" ? runeStat("igniteMore") : kind === "bleed" ? runeStat("bleedMore") : kind === "poison" ? runeStat("poisonMore") : 0))
}
// Rune of Lingering Wounds and the Chaos / Affliction Masteries: damage over time lasts longer.
// Vanity: longer per ATTR_ADDED_PER Intelligence.
const dotDurationMore = () => 1 + runeStat("dotDuration") + getPassiveStats().dotDuration + uniqueStat("intDotDuration") * Math.floor(getAttribute("int") / ATTR_ADDED_PER);

// Ignite: only the strongest burn applies (Pyre Lord: stacks up to its max). Poison: stacks without limit.
// Bleed: up to `max` stacks (Bloodletter raises it).
let hitStruck = 1;
function addDot(kind, perSecond, duration, max = Infinity) {
    perSecond *= dotMore(kind);
    if (perSecond <= 0) return;
    duration = Math.round(duration * dotDurationMore());
    // Rune of Open Veins: more Bleeds at once.
    if (kind === "bleed" && max !== Infinity) max += runeStat("bleedMax");
    if (kind === "ignite" && brillianceRank("brl_pyreLord")) max = brillianceValue("brl_pyreLord", "max", false);
    else if (kind === "bleed" && brillianceRank("brl_bloodletter")) max = Math.max(max === Infinity ? 0 : max, brillianceValue("brl_bloodletter", "max", false) + runeStat("bleedMax"));
    if (kind === "ignite" && !brillianceRank("brl_pyreLord")) {
        const current = enemy.dots.find(dot => dot.kind === "ignite");
        if (current) {
            if (perSecond >= current.perSecond) Object.assign(current, { perSecond, remaining: duration, duration, struck: hitStruck, carried: false });
            return
        }
    }
    const same = enemy.dots.filter(dot => dot.kind === kind);
    if (same.length >= max) enemy.dots.splice(enemy.dots.indexOf(same.reduce((low, dot) => dot.perSecond < low.perSecond ? dot : low)), 1);
    enemy.dots.push({ kind, perSecond, remaining: duration, duration, struck: hitStruck })
}

// Taerkan's Undying Ember: when a pack dies (defeatEnemy), every debuff on it (damage over time, every status
// such as Wither, Rend or Stun, and Cleaved) is queued for the next one with its full duration again, every
// time, so its stacks snowball through a map. Ancestral Rites passes only ailments (damage over time, Shock,
// Chill and Freeze) and resets them once: an ailment it already carried keeps the time it has left, so every
// stack runs out within two durations. applyPendingCarry puts them on it.
const SPREAD_STATUSES = ["shock", "chill", "freeze"];

// kinds: spread only these damage over time kinds and no statuses (Essence Drain's spread).
// reset false: each keeps the time it had left (Rune of the Carrier). once: reset only ailments not carried before.
// every: pass every debuff, not only ailments.
// Drains always keep the time they had left and carry only DRAIN_SPREAD_SHARE of their damage, so a spread stack levels off.
const DRAIN_SPREAD_SHARE = .5;
function queueAilments(foe, kinds = null, reset = true, { once = true, every = false } = {}) {
    const dots = (foe.dots || []).filter(dot => dot.remaining > 0 && (!kinds || kinds.includes(dot.kind))).map(dot => dot.kind === "drain"
        ? { ...dot, perSecond: dot.perSecond * DRAIN_SPREAD_SHARE }
        : { ...dot, remaining: reset && !(once && dot.carried) ? dot.duration || EXPLODE_BURN_SECONDS : dot.remaining, carried: dot.carried || reset }),
        status = kinds ? [] : (every ? Object.keys(foe.status || {}) : SPREAD_STATUSES).filter(key => foe.status?.[key]?.remaining > 0).map(key => [key, { ...foe.status[key], remaining: reset && !(once && foe.status[key].carried) ? foe.status[key].duration || foe.status[key].remaining : foe.status[key].remaining, carried: foe.status[key].carried || reset }]);
    const aftershocks = player.pendingAilments?.aftershocks, cleaved = every && !kinds ? foe.cleaved || 0 : 0;
    player.pendingAilments = dots.length || status.length || aftershocks || cleaved ? { dots, status, aftershocks, cleaved } : null
}
// The colour keyword of a monster's next Aftershock: its hit's main damage type.
function aftershockKw(foe = enemy) {
    const next = foe?.aftershocks?.length && foe.aftershocks.reduce((soonest, shock) => shock.delay < soonest.delay ? shock : soonest);
    return next ? Object.entries(next.split || { Physical: 1 }).reduce((main, part) => part[1] > main[1] ? part : main)[0].toLowerCase() : "physical"
}
// A pack that dies before its Aftershocks land passes them to the next pack, timers kept (applyPendingCarry).
function queueAftershocks(foe) {
    if (!foe.aftershocks?.length) return;
    player.pendingAilments = { dots: [], status: [], ...player.pendingAilments, aftershocks: foe.aftershocks.map(shock => ({ ...shock })) }
}

// The Twisted mod "+1 to maximum Charge Count" raises all three.
// Brilliance: Frenzied Hunt / Immovable / Archmage add one and keep you at the maximum; Twin Arrows and
// Blood Price stop you gaining Frenzy / Endurance Charges at all.
const maxFrenzyCharges = () => CHARGE_MAX + brillianceValue("brl_frenzied", "max", false) + uniqueStat("maxFrenzy") + getGearStats().twistedCharges,
    maxEnduranceCharges = () => CHARGE_MAX + brillianceValue("brl_chargemaster", "max", false) + uniqueStat("maxEndurance") + getPassiveStats().maxEndurance + getGearStats().twistedCharges,
    // Jiiran Smoke-Censer: Maximum Power Charges is 1.
    maxPowerCharges = () => uniqueStat("singlePowerCharge") ? 1 : CHARGE_MAX + brillianceValue("brl_inklingsOfPower", "max", false) + uniqueStat("maxPower") + getGearStats().twistedCharges,
    // Passives and uniques add increased Charge Duration.
    chargeDuration = () => CHARGE_DURATION * (1 + getPassiveStats().chargeDuration + getGearStats().chargeDuration + uniqueStat("chargeDuration"));

// Charges you have now, or (sustained, for estimates) what you'd hold on average in a long fight (sustainedCharges).
// Spent Fletching: no Frenzy Charges at all for a moment after one is spent (even with Frenzied Hunt).
function frenzyCharges(skill = getSkillStats(player.skill), sustained = false) {
    sustained ||= steadyEstimate;
    if (!sustained && buffStacks("fletchSpent")) return 0;
    if (brillianceRank("brl_frenzied")) return maxFrenzyCharges();
    return sustained ? sustainedCharges("frenzy", skill) : Math.min(buffStacks("frenzy"), maxFrenzyCharges())
}

function enduranceCharges(sustained = false) { sustained ||= steadyEstimate; return brillianceRank("brl_chargemaster") ? maxEnduranceCharges() : sustained ? sustainedCharges("endurance") : Math.min(buffStacks("endurance"), maxEnduranceCharges()) }

function powerCharges(sustained = false) {
    sustained ||= steadyEstimate;
    if (brillianceRank("brl_inklingsOfPower")) return maxPowerCharges();
    return sustained ? sustainedCharges("power") : Math.min(buffStacks("power"), maxPowerCharges())
}

const chargeCount = (skill, sustained = false) => enduranceCharges(sustained) + frenzyCharges(skill, sustained) + powerCharges(sustained);

// Charges of one type refresh together.
function gainCharge(key, max, duration) {
    if (max < 1 || (key === "frenzy" && buffStacks("fletchSpent"))) return;
    const below = buffStacks(key) < max;
    if (below) player.buffs.push({ key, remaining: duration });
    player.buffs.forEach(buff => { if (buff.key === key) buff.remaining = duration });
    // Imperial Refractor: reaching maximum Power Charges Shocks you.
    if (below && key === "power" && uniqueStat("powerOverload") && buffStacks("power") >= max) {
        addBuff("overloadShock", OVERLOAD_SHOCK_SECONDS);
    }
}

// Eye of the Labyrinth: gaining any of these charges grants one of each type.
const chargeTypeMax = { frenzy: () => maxFrenzyCharges(), endurance: () => maxEnduranceCharges(), power: () => maxPowerCharges() };

function gainTypedCharge(key) { (uniqueStat("linkedCharges") ? Object.keys(chargeTypeMax) : [key]).forEach(type => gainCharge(type, chargeTypeMax[type](), chargeDuration())) }

function gainFrenzyCharge() { gainTypedCharge("frenzy") }

function gainEnduranceCharge() { gainTypedCharge("endurance") }

function gainPowerCharge() { gainTypedCharge("power") }

// Each class's own charge type (classes[key].charge, js/data.js).
const classCharge = (classKey = player?.classKey) => classes[classKey]?.charge || null;
function gainClassCharge() { if (classCharge()) gainTypedCharge(classCharge()) }

// Your class's charge: a small chance on every kill, and a chance on its own trigger that rises with
// the stat it scales from, up to CHARGE_TRIGGER_MAX at the cap (charges' own bonuses don't count).
function rollClassCharge(chance) { if (Math.random() < chance) gainClassCharge() }

const blockChargeChance = () => CHARGE_TRIGGER_MAX * Math.min(1, getBlockChance() / getMaxBlock()),
    castChargeChance = () => CHARGE_TRIGGER_MAX * clamp(castSpeedIncrease(), 0, 1),
    critChargeChance = skill => CHARGE_TRIGGER_MAX * getCritChance(skill) / 100;

// Gravewake's Knell: every kill adds a Toll (more damage, more speed) and refreshes them all.
const KNELL_MAX = 10,
    KNELL_DURATION = 5,
    KNELL_DAMAGE = .03,
    KNELL_SPEED = .02;

// Tolls you have now, or (sustained, for estimates) a typical count mid-clear.
function knellTolls(sustained = false) {
    sustained ||= steadyEstimate;
    if (!uniqueStat("knell")) return 0;
    return sustained ? Math.round(KNELL_MAX * .6) : Math.min(buffStacks("knell"), KNELL_MAX)
}

function blockedRecently() { return player.lastBlockAt !== null && player.lifetime.combatSeconds - player.lastBlockAt < BLOCKED_RECENTLY }

// Twin Arrows only fires from bows.
function twinArrowChance() { return getEquippedItem("weapon")?.type === "Bow" ? brillianceValue("brl_twinArrows", "chance") + uniqueStat("twinArrow") : 0 }

// Poisebreaker: Stuns can't be refreshed while one is running, and leave the enemy immune for a while;
// bosses resist them more.
function tryPoisebreakerStun() {
    const chance = brillianceValue("brl_poisebreaker", "chance");
    if (!chance) return;
    const now = enemy.fightSeconds || 0;
    if (statusStacks("stun") || now < (enemy.stunImmuneUntil || 0) || Math.random() >= chance) return;
    const seconds = brillianceValue("brl_poisebreaker", "seconds", false),
        duration = enemy.boss ? Math.max(1, Math.round(seconds / 2)) : seconds;
    applyStatus("stun", duration);
    enemy.stunImmuneUntil = now + duration + (enemy.boss ? BOSS_STUN_IMMUNITY : STUN_IMMUNITY);
}

// Damage queued for the next monster (Infernal Blow's explosion). burn: Burning damage per
// second it also starts on that monster for EXPLODE_BURN_SECONDS (Taerkan's Fall).
const EXPLODE_BURN_SECONDS = 8;

function queueCarry(damage, source, burn = 0) {
    if (dealsOnlyPhysical()) burn = 0; // Brute's Covenant: no Burning
    if (damage <= 0) return;
    player.pendingCarry = { damage: (player.pendingCarry?.damage || 0) + damage, source, burn: (player.pendingCarry?.burn || 0) + burn }
}

// Stacks without a cap (Poison, Drains) that end together and strike alike are carried as one instance holding
// their summed damage and stack count: the same damage, but an endless Undying Ember snowball stays a short list.
const MERGED_DOTS = ["poison", "drain"],
    dotStacks = dot => dot.stacks || 1,
    sameDotTimer = (a, b) => a.kind === b.kind && a.remaining === b.remaining && a.duration === b.duration && a.struck === b.struck && Boolean(a.carried) === Boolean(b.carried);
function applyPendingCarry(foe) {
    const ailments = player.pendingAilments;
    player.pendingAilments = null;
    if (ailments?.aftershocks && !foe.immune) foe.aftershocks = ailments.aftershocks;
    if (ailments && !foe.immune) {
        ailments.dots.forEach(dot => {
            const ignite = dot.kind === "ignite" && foe.dots.find(other => other.kind === "ignite"),
                twin = !ignite && MERGED_DOTS.includes(dot.kind) && foe.dots.find(other => sameDotTimer(other, dot));
            if (twin) Object.assign(twin, { perSecond: twin.perSecond + dot.perSecond, stacks: dotStacks(twin) + dotStacks(dot) });
            else if (!ignite) foe.dots.push(dot);
            else if (dot.perSecond > ignite.perSecond) Object.assign(ignite, dot)
        });
        ailments.status.forEach(([key, status]) => {
            // A spread Freeze follows the boss Freeze rule (tryFreeze).
            if (key === "freeze" && foe.boss) {
                const now = foe.fightSeconds || 0;
                if (now < (foe.freezeImmuneUntil || 0) || Math.random() >= .5) return;
                status = { ...status, remaining: Math.max(1, Math.round(status.remaining / 2)) };
                foe.freezeImmuneUntil = now + status.remaining + BOSS_FREEZE_IMMUNITY
            }
            // A spread Stun follows the Stun rule (tryPoisebreakerStun): half as long on bosses, then immunity.
            if (key === "stun") {
                const now = foe.fightSeconds || 0;
                if (now < (foe.stunImmuneUntil || 0)) return;
                if (foe.boss) status = { ...status, remaining: Math.max(1, Math.round(status.remaining / 2)) };
                foe.stunImmuneUntil = now + status.remaining + (foe.boss ? BOSS_STUN_IMMUNITY : STUN_IMMUNITY)
            }
            foe.status[key] = status
        });
        if (ailments.cleaved) foe.cleaved = Math.max(foe.cleaved || 0, ailments.cleaved)
    }
    const carry = player.pendingCarry;
    player.pendingCarry = null;
    if (!carry) return;
    if (carry.burn > 0) foe.dots.push({ kind: "ignite", perSecond: carry.burn, remaining: EXPLODE_BURN_SECONDS });
    const dealt = Math.min(Math.floor(carry.damage), foe.maxHp - 1);
    if (dealt <= 0) return;
    foe.hp -= dealt;
    foe.carried = dealt; // carried damage doesn't count against an enemy's Life share (enemyLifeShare)
}

// An enemy's Life as a share of its maximum, damage carried in from the last kill not counted (so an overkill never
// spoils "full Life" effects). Full Life: the whole of it. Low Life: LOW_LIFE or less, the player's own line.
const enemyLifeShare = (foe = enemy) => foe ? Math.min(1, (foe.hp + (foe.carried || 0)) / foe.maxHp) : 0,
    enemyAtFullLife = (foe = enemy) => enemyLifeShare(foe) >= 1,
    enemyOnLowLife = (foe = enemy) => Boolean(foe) && foe.hp <= foe.maxHp * LOW_LIFE;

// A hit's chance to Stagger: the skill's, a Shield's, Axes' implicit and Uniques'. Attacks scale it against the
// weapon's base speed (weaponHitChanceScale), so slow weapons Stagger as often each second.
function staggerChanceOnHit(skill) {
    const fx = skill.effects || {}, attack = skill.type === "attack";
    return Math.min(1, ((fx.stagger || 0) + (fx.shieldStagger && hasShield() ? fx.shieldStagger : 0) + (attack ? uniqueStat("staggerChance") + (getGearStats().stagger || 0) / 100 : 0)) * weaponHitChanceScale(skill) + (uniqueStat("slamStagger") && skill.tags?.includes("Slam") ? 1 : 0))
}

// Stagger: the monster loses its next attack. Afterwards it can't be Staggered for STAGGER_IMMUNITY seconds
// (bosses BOSS_STAGGER_IMMUNITY); "Staggered" effects count from the Stagger until that window ends.
function tryStagger(chance) {
    const now = enemy.fightSeconds || 0;
    if (enemy.staggered || now < (enemy.staggerImmuneUntil || 0) || Math.random() >= chance) return;
    enemy.staggered = true
}
const staggerWindow = (foe = enemy) => Boolean(foe && (foe.staggered || (foe.fightSeconds || 0) < (foe.staggerImmuneUntil || 0)));
// The one test for "Staggered" effects (runes, uniques): Staggered until the immunity ends, or Frozen or Stunned.
const isStaggered = (foe = enemy) => Boolean(foe) && (staggerWindow(foe) || foe.status?.freeze?.remaining > 0 || foe.status?.stun?.remaining > 0);

// A skill's on-hit mechanic, after the hit has landed.
function applyOnHitEffects(skill, hitDamage, critical) {
    const fx = skill.effects || {},
        split = damageSplit(skill),
        // Damage over time below starts from this (Perfect Agony makes it as strong as a crit's); the Aftershock from the hit.
        damage = perfectAgonyDot(hitDamage, critical, skill);
    tryStagger(staggerChanceOnHit(skill));
    if (uniqueStat("powerOnHit") && Math.random() < uniqueStat("powerOnHit")) gainPowerCharge();
    // Archmage's Clutch: Spell crits grant a Power Charge.
    if (uniqueStat("spellCritPower") && critical && skill.type === "spell") gainPowerCharge();
    // Every hit queues its own Aftershock with its own timer and the hit's damage types (tickEnemyEffects lands it).
    if (fx.aftershock) (enemy.aftershocks ||= []).push({ damage: hitDamage * fx.aftershock.share, delay: fx.aftershock.delay, struck: hitStruck, split });
    // Rimewake Wand: Spell Hits Chill.
    if (uniqueStat("spellChill") && skill.type === "spell" && !runeStat("noAilments")) applyStatus("chill", RIMEWAKE_CHILL_SECONDS);
    // Rune of Elemental Focus: no ailments or debuffs from any source.
    if (runeStat("noAilments")) return;
    // Rune of the Flensing: Physical hits Rend, and every Rend stacks higher.
    if (fx.rend || (runeStat("physRend") && split.Physical)) applyStatus("rend", fx.rend?.duration || 4, (fx.rend?.max || RUNE_REND_MAX) + runeStat("rendMax"));
    // Rune of the Withering Touch: Chaos hits Wither, other hits sometimes.
    if (runeStat("witherTouch") && (split.Chaos || Math.random() < runeStat("witherTouch"))) applyStatus("wither", 6, RUNE_WITHER_MAX);
    if (fx.stance) applyStatus("stance", fx.stance.duration);
    if (fx.shock) applyStatus("shock", fx.shock.duration);
    if (fx.chill) applyStatus("chill", fx.chill.duration);
    if (fx.freeze) tryFreeze(fx.freeze.chance * freezeChanceMore(), fx.freeze.duration);
    if (fx.wither) applyStatus("wither", fx.wither.duration, fx.wither.max);
    if (fx.ignite && Math.random() < fx.ignite.chance) addDot("ignite", damage * fx.ignite.perSecond, fx.ignite.duration);
    if (fx.poison) addDot("poison", damage * fx.poison.perSecond * (1 + uniqueStat("poisonMore")), fx.poison.duration);
    if (fx.drain) addDot("drain", damage * fx.drain.perSecond, fx.drain.duration);
    const canBleed = true;
    if (canBleed && fx.bleed && (critical || fx.bleed.onHit)) addDot("bleed", damage * fx.bleed.perSecond, fx.bleed.duration, fx.bleed.max);
    applyPathAilments(skill, damage, split, canBleed);
    // Unique on-hit effects: Stormcaller's Gaze, Embercore, Thousand Cuts.
    if (uniqueStat("lightningShock") && split.Lightning) applyStatus("shock", 3);
    // Makoan Mirror and Imperial Refractor.
    if (uniqueStat("shockPerPower") && Math.random() < uniqueStat("shockPerPower") * powerCharges()) applyStatus("shock", 3);
    if (uniqueStat("fireIgnite") && split.Fire) addDot("ignite", damage * split.Fire * uniqueStat("fireIgnite"), 4);
    if (canBleed && uniqueStat("critBleed") && critical) addDot("bleed", damage * uniqueStat("critBleed"), 3, 5);
    // Vanity: a chance to Bleed on any hit.
    if (canBleed && uniqueStat("bleedOnHit") && Math.random() < uniqueStat("bleedOnHit")) addDot("bleed", damage * BLEED_ON_HIT_PER_SECOND, BLEED_ON_HIT_SECONDS, BLEED_ON_HIT_MAX);
    if (uniqueStat("chaosWither") && split.Chaos) applyStatus("wither", 6, 6);
    // Taerkan's Rimegrasp: Cold hits Chill and sometimes Freeze. Tarefall Bellringer: Attacks sometimes Stagger.
    if (uniqueStat("coldChill") && split.Cold) applyStatus("chill", 2);
    if (uniqueStat("coldFreeze") && split.Cold) tryFreeze(uniqueStat("coldFreeze") * freezeChanceMore(), 1);
    // Rieuta's Last Gaze: a small chance to Petrify (Freeze) for 1 second (halved against bosses, like every Freeze).
    if (uniqueStat("petrifyChance")) tryFreeze(uniqueStat("petrifyChance"), 1);
}

// Vanity's Bleed: this share of the hit per second over BLEED_ON_HIT_SECONDS, up to BLEED_ON_HIT_MAX at once (as Thousand Cuts).
const BLEED_ON_HIT_PER_SECOND = .2, BLEED_ON_HIT_SECONDS = 3, BLEED_ON_HIT_MAX = 5;

// Boss Freeze rule (like Poisebreaker's Stun): against a boss every Freeze has half its chance and lasts half as long
// (at least 1 second); a Frozen boss can't be Frozen again, and is immune for BOSS_FREEZE_IMMUNITY seconds after.
// Other monsters are Frozen as usual.
const BOSS_FREEZE_IMMUNITY = BOSS_STUN_IMMUNITY;
function tryFreeze(chance, duration) {
    if (!enemy.boss) {
        if (Math.random() < chance) applyStatus("freeze", duration);
        return
    }
    const now = enemy.fightSeconds || 0;
    if (statusStacks("freeze") || now < (enemy.freezeImmuneUntil || 0) || Math.random() >= chance / 2) return;
    const seconds = Math.max(1, Math.round(duration / 2));
    applyStatus("freeze", seconds);
    enemy.freezeImmuneUntil = now + seconds + BOSS_FREEZE_IMMUNITY
}

// Frostborn doubles your Freeze chances; the Rune of Hypothermia raises them too.
const freezeChanceMore = () => 1 + runeStat("freezeMore");
const TRIBAL_FURY_IGNITE = .20, TRIBAL_FURY_SECONDS = 3, PATH_WITHER_SECONDS = 6;

// Ailments from the Tribal Fury keystone and Brilliance end nodes, after a hit lands.
function applyPathAilments(skill, damage, split, canBleed) {
    const fx = skill.effects || {},
        fury = getPassiveStats().tribalFury;
    if (fury && Math.random() < fury) addDot("ignite", damage * TRIBAL_FURY_IGNITE, TRIBAL_FURY_SECONDS);
    if (fury && Math.random() < fury) applyStatus("chill", 2);
    // Bloodletter: every Physical hit Bleeds.
    if (canBleed && split.Physical && brillianceRank("brl_bloodletter")) addDot("bleed", damage * split.Physical * brillianceValue("brl_bloodletter", "bleed"), 3, brillianceValue("brl_bloodletter", "max", false));
    // Withering Presence: Chaos hits Wither. Entropic Bloom: Drains and Poisons Wither.
    if (split.Chaos && brillianceRank("brl_witheringPresence")) applyStatus("wither", PATH_WITHER_SECONDS);
    if ((fx.drain || fx.poison) && brillianceRank("brl_entropicBloom")) applyStatus("wither", PATH_WITHER_SECONDS, 6)
}

// Once per second: debuff timers count down, damage over time and Aftershocks land.
function tickEnemyEffects() {
    if (!enemy?.status) return;
    Object.values(enemy.status).forEach(status => { if (status.remaining > 0) status.remaining-- });
    let total = 0;
    const parts = {}; // damage per type, for the float text
    const addPart = (element, amount) => {
        total += amount;
        parts[element] = (parts[element] || 0) + amount
    };
    // Taerkan's Undying Ember: damage over time deals its damage faster (each second spends more of its duration).
    // Ancestral Rites: faster too, but less against bosses.
    const rate = 1 + uniqueStat("dotFaster") + brillianceValue("brl_ancestralRites", "faster"),
        bossLess = enemy.boss ? 1 - brillianceValue("brl_ancestralRites", "boss") : 1,
        standing = standingMembers(enemy), spreads = [];
    // An ailment from an Area hit burns every member that hit struck (still standing): the front one takes its
    // full damage, the others AOE_SPLASH of it each, like the hit.
    const areaPart = (element, main, struck) => {
        const n = Math.min(struck || 1, standing);
        if (n > 1) spreads.push([main, n]);
        addPart(element, main * (1 + AOE_SPLASH * (n - 1)))
    };
    enemy.dots = enemy.dots.filter(dot => {
        const seconds = Math.min(rate, dot.remaining);
        areaPart(uniqueStat("chaosOnly") ? "Chaos" : DOT_ELEMENTS[dot.kind] || "Physical", dot.perSecond * seconds * bossLess, dot.struck);
        return (dot.remaining -= seconds) > 0
    });
    // Each Aftershock is an echo of its hit, in the hit's own damage types.
    if (enemy.aftershocks?.length) enemy.aftershocks = enemy.aftershocks.filter(shock => {
        if (--shock.delay > 0) return true;
        Object.entries(shock.split || { Physical: 1 }).forEach(([element, share]) => areaPart(element, shock.damage * share, shock.struck));
        return false
    });
    if (total <= 0 || enemy.immune > 0) return;
    if (spreads.length) enemy.packBars = spreads.reduce((bars, [main, n]) => spreadOnBars(bars, main, main * AOE_SPLASH, n), packBarLife(enemy));
    const dealt = Math.max(1, Math.floor(total));
    // Only the Ranger's own leech also counts damage over time; every other leech counts hits only.
    if (classes[player.classKey].leech) addLeech("life", Math.min(dealt, enemy.hp) * classes[player.classKey].leech);
    track("damageDealt", Math.min(dealt, enemy.hp));
    enemy.hp = Math.max(0, enemy.hp - dealt);
    enemy.lastHitAt = enemy.fightSeconds || 0;
    showFloatText("enemyFloatText", Object.entries(parts).map(([element, amount]) => dmgTag(formatBig(Math.max(1, Math.floor(amount))), element)).join(" "), "dot");
    if (enemy.hp <= 0) {
        defeatEnemy()
    }
}

// ----- DPS estimate -----
// Like Path of Building: a long fight against one monster that never dies. Each debuff, stack and damage over
// time is worked out at the level such a fight settles at, from how often your hits apply it, how long it lasts
// (combat ticks once a second, so "d seconds" means d ticks) and its cap. Effects that need a kill (Opening Shot,
// explosions, carried damage, charges from kills) are left out; Execute is averaged over one kill.
// tools/dps-check.js checks this against the real combat code on a training dummy.
const MONSTER_ATTACKS_PER_SECOND = 1;

// How many of n tries (n may be fractional) succeed with chance p each, counting at most max:
// the expected value of min(Binomial(n, p), max).
function cappedSuccesses(n, p, max = Infinity) {
    p = Math.min(1, p);
    if (n <= 0 || p <= 0 || max <= 0) return 0;
    if (max >= Math.ceil(n)) return n * p;
    const whole = tries => {
        if (p === 1) return Math.min(tries, max);
        let total = 0, chance = (1 - p) ** tries;
        if (!chance) return Math.min(max, tries * p);
        for (let k = 0; k <= tries; k++) {
            total += Math.min(k, max) * chance;
            chance *= (tries - k) / (k + 1) * p / (1 - p)
        }
        return total
    };
    const low = Math.floor(n);
    return whole(low) + (n - low) * (whole(low + 1) - whole(low))
}

// Average stacks of something that is up `up` of the time, gains a stack each time it's applied while up, and is
// re-applied before it lapses with chance `keep` (so the stack count runs 1, 2, … up to max, then starts over).
const averageStacks = (up, keep, max) => keep >= 1 ? up * max : up * (1 - keep ** max) / (1 - keep);

// A debuff from hits every `gap` seconds; sources are [chance per hit, duration] and all refresh the same debuff.
function debuffStacks(sources, gap, max = 1) {
    let miss = 1, lapse = 1;
    sources.forEach(([chance, duration]) => {
        const up = cappedSuccesses(duration / gap, chance, 1);
        miss *= 1 - up;
        if (duration >= gap) lapse *= 1 - up
    });
    return averageStacks(1 - miss, 1 - lapse, max)
}

// Damage over time of one kind, per second, as a multiple of the base hit. Sources are
// { chance, strength (damage per second of one instance), duration }; at most `max` burn at once.
// One Ignite (no Pyre Lord) keeps the strongest. A full stack (Bleed, Pyre Lord's Ignites) drops its weakest for
// each new one, so the newest always burns and the strongest fill the other places.
// "Faster" damage over time deals the same damage in less time, which only helps where the cap binds.
function ailmentDps(sources, gap, max, faster, keepsNewest = max > 1) {
    sources = sources.filter(source => source.chance > 0 && source.strength > 0).sort((a, b) => b.strength - a.strength);
    const counts = sources.map(source => source.duration / faster / gap * source.chance),
        all = counts.reduce((sum, count) => sum + count, 0),
        newest = keepsNewest && all > max ? sources.reduce((sum, source, i) => sum + counts[i] * source.strength, 0) / all : 0;
    let room = newest ? max - 1 : max, total = newest * faster;
    sources.forEach(source => {
        const active = cappedSuccesses(source.duration / faster / gap, source.chance, room);
        room -= active;
        total += active * source.strength * faster
    });
    return total
}

// Your charges in that fight: every gain refreshes all charges of the type, and they expire together
// chargeDuration() after the last one.
let estimatingCharges = false;
// Which bolt of the current cast is landing (0 = the first). Spark, Barrage and other multi-bolt skills
// hit once per bolt; the Battleground swings the hero only on the first one (see bgStrike).
let castBolt = 0;

function sustainedCharges(type, skill = getSkillStats(player.skill)) {
    const max = chargeTypeMax[type]();
    // Gains are counted at your speed and crit without sustained charges (they'd depend on each other).
    if (max < 1 || estimatingCharges) return 0;
    estimatingCharges = true;
    try {
        const duration = chargeDuration();
        let miss = 1;
        (uniqueStat("linkedCharges") ? Object.keys(chargeTypeMax) : [type]).forEach(key => chargeGains(key, skill).forEach(([perSecond, chance]) => miss *= 1 - cappedSuccesses(perSecond * duration, chance, 1)));
        return averageStacks(1 - miss, 1 - miss, max)
    } finally { estimatingCharges = false }
}

// Chances per second to gain a charge of this type: [tries per second, chance each].
function chargeGains(type, skill) {
    const fx = skill.effects || {},
        own = classCharge() === type,
        casts = estimateUsesPerSecond(skill) * (1 + extraHitChance(skill)),
        attacks = MONSTER_ATTACKS_PER_SECOND * (1 - getEvadeChance() / 100),
        block = getBlockChance() / 100,
        crit = getCritChance(skill, true) / 100,
        gains = [];
    if (type === "frenzy" && fx.frenzy) gains.push([casts, 1]);
    if (type === "frenzy" && own) gains.push([casts * estimateBolts(skill), crit * CHARGE_TRIGGER_MAX * crit]);
    if (type === "power" && own && skill.type === "spell") gains.push([casts, castChargeChance()]);
    if (type === "endurance" && own) gains.push([attacks, block * blockChargeChance()]);
    if (own && runeStat("critCharge")) gains.push([casts * estimateBolts(skill), crit]); // Laak's Rune
    if (type === "endurance" && uniqueStat("blockEndurance")) gains.push([attacks, block]);
    if (type === "power" && uniqueStat("spellCritPower") && skill.type === "spell") gains.push([casts * estimateBolts(skill), crit]);
    if (type === "frenzy" && uniqueStat("evadeFrenzy")) gains.push([MONSTER_ATTACKS_PER_SECOND, getEvadeChance() / 100]);
    if (type === "endurance" && uniqueStat("enduranceWhenHit")) gains.push([attacks, (1 - block) * uniqueStat("enduranceWhenHit")]);
    return gains
}

const estimateUsesPerSecond = skill => Math.min(1000 / getSkillInterval(skill, true), MAX_ATTACKS_PER_TICK);
// Raise Army: the minions your upkeep can keep fighting (see armySustained).
// Essence Drain is counted like Execute, over a pack kill rather than a long fight: a pack dies within about a second,
// so only a Drain's first second lands, unless it spreads to the next pack when it dies (then all of it does).
const drainLanded = (drain, lasts = 1) => { const seconds = Math.max(1, drain.duration * lasts); return (1 + (seconds - 1) * (drain.spread || 0)) / seconds };
const estimateBolts = skill => skill.minion ? armySustained() : (skill.effects?.bolts || 1);

// Expected damage per second, split into hits and damage over time (ignores Mana running dry).
function getDpsBreakdown() {
    if (!skillWeaponReady() || !skillShieldReady()) return { hit: 0, dot: 0, total: 0 };
    const skill = getSkillStats(player.skill),
        fx = skill.effects || {},
        isSpell = skill.type === "spell",
        split = damageSplit(skill),
        passives = getPassiveStats(),
        fury = passives.tribalFury,
        canBleed = true,
        repeats = extraHitChance(skill),
        nova = isSpell ? uniqueStat("novaChance") : 0,
        hitsPerSecond = estimateUsesPerSecond(skill) * (1 + repeats + nova) * estimateBolts(skill),
        gap = 1 / hitsPerSecond,
        // Crits: Snipe's crits hit harder, Windcleaver's grow to 10 Cleaved stacks, the Novastaff's repeat always
        // crits for triple. critShare/critHit: how many hits crit, and how hard they hit on average.
        // Whiteleaf: its twin arrows (their share of hits) never crit.
        crit = getCritChance(skill, true) / 100 * (!isSpell && uniqueStat("twinNoCrit") ? 1 - twinArrowChance() / (1 + repeats) : 1),
        multi = getCritMultiplier(true, skill),
        normal = (1 + repeats) / (1 + repeats + nova),
        critMulti = multi * (1 + (fx.critMore || 0)) * (!isSpell && uniqueStat("cleave") ? 1 + CLEAVE_PER_STACK * CLEAVE_MAX : 1),
        critShare = normal * crit + 1 - normal,
        critHit = critShare ? (normal * crit * critMulti + (1 - normal) * multi * 3) / critShare : 0,
        avgHit = critShare * critHit + normal * (1 - crit) * nonCritFactor(skill),
        // Retaliate: one strike per Block, at most one per its cooldown (monsters attack once a second, after evasion).
        blocksPerSecond = MONSTER_ATTACKS_PER_SECOND * (1 - getEvadeChance() / 100) * getBlockChance() / 100,
        retaliations = fx.retaliate && blocksPerSecond > 0 ? 1 / (fx.retaliate.cooldown + 1 / blocksPerSecond - .5) : 0,
        retaliateShare = fx.retaliate ? retaliations * retaliateHit(fx.retaliate) / Math.max(1e-9, hitsPerSecond) : 0,
        // One hit before crits: bolts, a ramp's full stack, Execute over a whole kill (Life falling from full to
        // none, faster as it rises: e ÷ ln(1 + e)) and Retaliate's extra strikes.
        base = calculateHitDamage(skill, "average") * (fx.bolts ? fx.boltDamage : 1) * (fx.ramp ? 1 + fx.ramp * (fx.rampMax - 1) : 1)
            * (fx.execute ? fx.execute / Math.log(1 + fx.execute) : 1) * (1 + retaliateShare) + (fx.esFlat ? getMaxEs() * fx.esFlat / Math.max(1e-9, avgHit) : 0);
    // Debuffs on the monster (enemyDamageTakenMultiplier). The Rune of Elemental Focus stops them all (applyOnHitEffects).
    const ailing = !runeStat("noAilments"),
        shock = ailing ? debuffStacks([fx.shock && [1, fx.shock.duration], uniqueStat("lightningShock") && split.Lightning && [1, 3],
            uniqueStat("dynamo") && [1 / DYNAMO_EVERY, 3], uniqueStat("shockPerPower") && [uniqueStat("shockPerPower") * powerCharges(true), 3]].filter(Boolean), gap) : 0,
        stance = ailing && fx.stance ? debuffStacks([[1, fx.stance.duration]], gap) : 0,
        freezeSources = [fx.freeze && [fx.freeze.chance * freezeChanceMore(), fx.freeze.duration], uniqueStat("coldFreeze") && split.Cold && [uniqueStat("coldFreeze") * freezeChanceMore(), 1], uniqueStat("petrifyChance") && [uniqueStat("petrifyChance"), 1]].filter(Boolean),
        frozen = ailing ? debuffStacks(freezeSources, gap) : 0,
        chillSources = [fx.chill && [1, fx.chill.duration], uniqueStat("coldChill") && split.Cold && [1, 2], fury && [fury, 2], uniqueStat("spellChill") && isSpell && [1, RIMEWAKE_CHILL_SECONDS]].filter(Boolean),
        chilled = ailing ? debuffStacks(chillSources, gap) : 0,
        witherSources = ailing ? [fx.wither && [1, fx.wither.duration, fx.wither.max], uniqueStat("chaosWither") && split.Chaos && [1, 6, 6],
            brillianceRank("brl_witheringPresence") && split.Chaos && [1, PATH_WITHER_SECONDS, 1], brillianceRank("brl_entropicBloom") && (fx.drain || fx.poison) && [1, PATH_WITHER_SECONDS, 6],
            runeStat("witherTouch") && [split.Chaos ? 1 : runeStat("witherTouch"), 6, RUNE_WITHER_MAX]].filter(Boolean) : [],
        wither = witherSources.length ? debuffStacks(witherSources, gap, Math.max(...witherSources.map(source => source[2]), brillianceValue("brl_witheringPresence", "max", false)) + runeStat("witherMax")) : 0,
        rendOn = ailing && (fx.rend || (runeStat("physRend") && split.Physical)),
        rend = rendOn ? debuffStacks([[1, fx.rend?.duration || 4]], gap, (fx.rend?.max || RUNE_REND_MAX) + runeStat("rendMax")) : 0,
        // Runes against Ignited, Chilled or Frozen, and Staggered, Stunned or Frozen monsters (runeTargetMore):
        // each condition's share of the fight. A Stagger lasts until the monster's next attack (one a second).
        igniteSources = ailing ? [fx.ignite && [fx.ignite.chance, fx.ignite.duration * dotDurationMore()], uniqueStat("fireIgnite") && split.Fire && [1, 4 * dotDurationMore()], fury && [fury, TRIBAL_FURY_SECONDS * dotDurationMore()]].filter(Boolean) : [],
        staggerChance = staggerChanceOnHit(skill),
        // A Stagger costs the monster one attack, then STAGGER_IMMUNITY seconds of immunity: at most 1 in (1 + immunity) attacks.
        staggerShare = Math.min(cappedSuccesses(hitsPerSecond / MONSTER_ATTACKS_PER_SECOND / 2, staggerChance, 1), 1 / (1 + STAGGER_IMMUNITY * MONSTER_ATTACKS_PER_SECOND)),
        // Staggered (isStaggered): from the Stagger until its immunity ends, or Frozen.
        staggered = 1 - (1 - (staggerChance > 0 ? Math.min(1, staggerShare * (1 + STAGGER_IMMUNITY * MONSTER_ATTACKS_PER_SECOND)) : 0)) * (1 - frozen),
        runeTaken = (1 + runeStat("vsIgnitedMore") * (igniteSources.length ? debuffStacks(igniteSources, gap) : 0)) * (1 + runeStat("vsChilledMore") * (1 - (1 - chilled) * (1 - frozen)))
            // The Kindled Beam is counted like Execute: packs die before a full beam, bosses and Rares don't.
            * (1 + runeStat("vsStaggeredMore") * staggered) * (1 + runeStat("beamMore") * KINDLED_BEAM_MAX * EXECUTE_SHARE),
        taken = (1 + shock * shockEffect() + stance * STANCE_DAMAGE_TAKEN + .05 * wither) * (1 + .06 * rend * (split.Physical || 0)) * runeTaken * (1 + uniqueStat("staggerTakenMore") * staggered);
    // Damage over time, as instances per hit (addDot, applyOnHitEffects, applyPathAilments). Where only the strongest
    // instances stay, crits' instances win, so each source is split into its crit and non-crit instances.
    const faster = 1 + uniqueStat("dotFaster") + brillianceValue("brl_ancestralRites", "faster"),
        // Perfect Agony: non-crits' damage over time is as strong as a crit's, and the Keystone's less doesn't touch it.
        // With Resolute Technique nothing crits, so Perfect Agony only makes up its own less damage.
        agony = passives.perfectAgony,
        agonyMulti = cannotCrit() ? nonCritFactor(skill) : agonyMultiplier(multi),
        nonCrit = agony ? agonyMulti : nonCritFactor(skill),
        dotHit = agony ? critShare * critHit + normal * (1 - crit) * agonyMulti : avgHit,
        lasts = dotDurationMore(),
        byCrit = (chance, perSecond, duration, critOnly = false) => ailing ? [{ chance: chance * critShare, strength: critHit * perSecond, duration: duration * lasts },
            { chance: critOnly ? 0 : chance * (1 - critShare), strength: nonCrit * perSecond, duration: duration * lasts }] : [],
        ignites = [...(fx.ignite ? byCrit(fx.ignite.chance, fx.ignite.perSecond, fx.ignite.duration) : []),
            ...(uniqueStat("fireIgnite") && split.Fire ? byCrit(1, split.Fire * uniqueStat("fireIgnite"), 4) : []),
            ...(fury ? byCrit(fury, TRIBAL_FURY_IGNITE, TRIBAL_FURY_SECONDS) : [])],
        bloodletter = brillianceRank("brl_bloodletter") ? brillianceValue("brl_bloodletter", "max", false) : 0,
        bleeds = canBleed ? [...(fx.bleed ? byCrit(1, fx.bleed.perSecond, fx.bleed.duration, !fx.bleed.onHit) : []),
            ...(uniqueStat("critBleed") ? byCrit(1, uniqueStat("critBleed"), 3, true) : []),
            ...(uniqueStat("bleedOnHit") ? byCrit(uniqueStat("bleedOnHit"), BLEED_ON_HIT_PER_SECOND, BLEED_ON_HIT_SECONDS) : []),
            ...(bloodletter && split.Physical ? byCrit(1, split.Physical * brillianceValue("brl_bloodletter", "bleed"), 3) : [])] : [],
        // Bleeds share one cap: the highest any of them allows (Bloodletter raises them all).
        bleedMax = canBleed ? Math.max(fx.bleed?.max || 0, uniqueStat("critBleed") ? 5 : 0, uniqueStat("bleedOnHit") ? BLEED_ON_HIT_MAX : 0, bloodletter) + runeStat("bleedMax") : 0;
    let dot = ailmentDps(ignites, gap, brillianceRank("brl_pyreLord") ? brillianceValue("brl_pyreLord", "max", false) : 1, faster) * dotMore("ignite")
        + ailmentDps(bleeds, gap, bleedMax, faster) * dotMore("bleed")
        + (ailing && fx.poison ? dotHit * fx.poison.perSecond * (1 + uniqueStat("poisonMore")) * fx.poison.duration * lasts * hitsPerSecond * dotMore("poison") : 0)
        + (ailing && fx.drain ? dotHit * fx.drain.perSecond * fx.drain.duration * lasts * hitsPerSecond * dotMore("drain") * drainLanded(fx.drain, lasts) : 0);
    // Aftershocks land later as one Physical hit; Unstable Dynamo adds a flat hit every DYNAMO_EVERY hits.
    const dynamo = uniqueStat("dynamo") ? (getEquippedItem("weapon")?.base.find(mod => mod.tier === "Base" && (mod.key === "damage" || mod.key === "spellDamage"))?.value || 0) * uniqueStat("dynamo") * hitsPerSecond / DYNAMO_EVERY : 0,
        // Culling Strike kills at that share of Life, so the rest needn't be dealt.
        // Each hit is rounded down to whole damage (about half a point lost), and its ailments start from that.
        landed = base * avgHit * taken,
        scale = taken / (1 - cullShare()) * (landed > 0 ? Math.max(1, landed - .5) / landed : 1),
        hit = base * avgHit * hitsPerSecond * (1 + (fx.aftershock?.share || 0)) * scale + dynamo * taken / (1 - cullShare());
    dot *= base * scale / (1 - agony);
    // Rune of Sacrifice: its Mana cost is part of the estimate. Uses your Mana Regeneration can't pay for are lost,
    // unless Life can pay its share (not with Chaos Inoculation).
    if (runeStat("sacrificeCost") && hasChaosInoculation()) {
        const perSecond = getManaCost(skill) * estimateUsesPerSecond(skill),
            paid = perSecond > 0 ? Math.min(1, getManaRegen() / perSecond) : 1;
        return { hit: hit * paid, dot: dot * paid, total: (hit + dot) * paid }
    }
    return { hit, dot, total: hit + dot }
}

// Debuffs and damage over time on the current enemy, for its panel.
function enemyStatusSummary() {
    if (!enemy?.status) return [];
    const parts = [],
        dotTotal = kind => formatBig(enemy.dots.filter(dot => dot.kind === kind).reduce((sum, dot) => sum + dot.perSecond, 0)),
        dotCount = kind => enemy.dots.reduce((sum, dot) => sum + (dot.kind === kind ? dotStacks(dot) : 0), 0);
    if (enemy.staggered) parts.push("Staggered");
    if (statusStacks("freeze")) parts.push(`Frozen ${enemy.status.freeze.remaining}s`);
    if (statusStacks("stun")) parts.push(`Stunned ${enemy.status.stun.remaining}s`);
    if (statusStacks("chill")) parts.push("Chilled");
    if (statusStacks("shock")) parts.push("Shocked");
    if (statusStacks("stance")) parts.push("Stance broken");
    if (statusStacks("rend")) parts.push(`Rend ×${statusStacks("rend")}`);
    if (statusStacks("wither")) parts.push(`Wither ×${statusStacks("wither")}`);
    if (dotCount("ignite")) parts.push(`Burning ${dotTotal("ignite")} damage/s`);
    if (dotCount("poison")) parts.push(`Poison ×${dotCount("poison")}, ${dotTotal("poison")} damage/s`);
    if (dotCount("drain")) parts.push(`Drained ×${dotCount("drain")}, ${dotTotal("drain")} damage/s`);
    if (dotCount("bleed")) parts.push(`Bleeding ×${dotCount("bleed")}, ${dotTotal("bleed")} damage/s`);
    if (enemy.aftershocks?.length) parts.push(`Aftershock${enemy.aftershocks.length > 1 ? ` ×${enemy.aftershocks.length}, next` : ""} in ${Math.max(1, Math.min(...enemy.aftershocks.map(shock => shock.delay)))}s`);
    return parts
}

function performPlayerAttack() {
    if (!enemy) return "none";
    const skill = getSkillStats(player.skill),
        isSpell = skill.type === "spell",
        fx = skill.effects || {};
    let cost = getManaCost(skill), lifeShare = 0;
    if (!skillWeaponReady()) {
        if (!player.weaponWarned) notice(`${skill.name} needs a ${skillWeaponLabel(skill)} in your main hand.`);
        player.weaponWarned = true;
        return "empty"
    }
    if (!skillShieldReady()) {
        if (!player.weaponWarned) notice(`${skill.name} needs a shield in your off hand.`);
        player.weaponWarned = true;
        return "empty"
    }
    // Raise Army: only minions whose upkeep was paid this second strike (see payArmyUpkeep).
    const bolts = skill.minion ? armyFighting() : (fx.bolts || 1);
    if (!bolts) return "empty";
    // Rune of Sacrifice: without the Mana for its share, pay that part with Life (never the last of it).
    if (getSkillResource() < cost && runeStat("sacrificeCost") && getSkillResource() >= cost - sacrificeManaCost() && canPayLifeCost(runeStat("sacrificeCost") * SACRIFICE_LIFE_SHARE)) {
        cost -= sacrificeManaCost();
        lifeShare = runeStat("sacrificeCost") * SACRIFICE_LIFE_SHARE
    }
    if (getSkillResource() < cost) return "empty";
    paySkillCost(cost);
    if (lifeShare) payLifeCost(lifeShare);
    // Taerkan's Hunger burns part of the Mana left after each cast.
    if (uniqueStat("manaBurn")) player.mana -= player.mana * uniqueStat("manaBurn");
    // Bone Commander: the army's volley can strike twice.
    const extraChance = repeatChance(skill),
        casts = [{ repeat: false }];
    // Idol of the Fox: a spell's repeat targets a random monster of the pack.
    if (Math.random() < extraChance && payNovaRepeat(isSpell)) casts.push({ repeat: true, random: isSpell && uniqueStat("foxEcho") > 0 });
    // Archmage's Clutch: at maximum Power Charges a Spell repeats once more.
    if (clutchRepeat(skill)) casts.push({ repeat: true });
    // Twin Arrows: a bow attack can loose a free second arrow.
    if (!isSpell && Math.random() < twinArrowChance()) casts.push({ repeat: true, twin: true });
    // The Novastaff: a spell can be cast again; the repeat always crits, that crit is increased by 200%, and it costs double Mana.
    if (isSpell && uniqueStat("novaChance") && Math.random() < uniqueStat("novaChance") && getSkillResource() >= cost * 2) {
        paySkillCost(cost * 2);
        casts.push({ repeat: true, nova: true })
    }
    for (const cast of casts) {
        // Witch: casting a Spell can grant a Power Charge.
        if (isSpell && player.classKey === "witch") rollClassCharge(castChargeChance());
        // Incinerate's beam builds on the same enemy.
        if (fx.ramp) enemy.beam = Math.min(fx.rampMax, (enemy.beam || 0) + 1);
        // Raise Army: a volley's hits add up to one log line and one floating number (see landHit).
        if (skill.minion) cast.volley = { hits: 0, crits: 0, parts: {} };
        // Grimrot's Mindgraft: every Minion's attack costs a share of maximum Energy Shield.
        if (skill.minion && uniqueStat("minionAttackEsLoss")) player.es = Math.max(0, player.es - getMaxEs() * uniqueStat("minionAttackEsLoss") * bolts);
        for (let bolt = 0; bolt < bolts; bolt++) {
            cast.lastBolt = bolt === bolts - 1;
            castBolt = bolt;
            if (landHit(skill, cast)) {
                // Raise Army: minions that hadn't struck yet turn on the next pack.
                if (skill.minion && !cast.lastBolt) queueCarry(calculateHitDamage(skill, "average") * fx.boltDamage * (bolts - 1 - bolt), "Your army");
                return "killed"
            }
        }
        castBolt = 0;
        if (fx.frenzy) gainFrenzyCharge()
    }
    return "hit"
}

// The Novastaff: each spell repeat costs part of maximum Life (Energy Shield with Chaos Inoculation), never the last
// point of it; without enough, the repeat doesn't happen. True if the repeat goes ahead.
function payNovaRepeat(isSpell) {
    const share = isSpell ? uniqueStat("novaLifeCost") : 0;
    return !share || payLifeCost(share)
}

// Unstable Dynamo: every DYNAMO_EVERY hits Shock the enemy and add Lightning Damage equal to
// uniqueStat("dynamo") × your weapon's Base Damage (Base Spell Damage for caster weapons).
const DYNAMO_EVERY = 3,
    FELINE_COOLDOWN = 15, // Idol of the Feline
    FELINE_SECONDS = 3,
    BLOOD_RESERVE_MAX = .5, // Leech Vessel: the Blood Reserve holds up to 50% of maximum Life
    BLOOD_IMMUNE_SECONDS = 2,
    BLOOD_SAVE_COOLDOWN = 60; // Leech Vessel: seconds of combat before the Blood Reserve can save you again

// Leech Vessel: seconds of combat until the Blood Reserve can save you again (0 when ready).
const bloodSaveCooldown = () => Math.max(0, (player.bloodSaveReadyAt || 0) - player.lifetime.combatSeconds);
// The Blood Reserve's size, and whether it is full. A reserve under 1 Life (Chaos Inoculation) is never full.
const bloodReserveMax = () => getMaxHp() * BLOOD_RESERVE_MAX,
    bloodReserveFull = () => bloodReserveMax() >= 1 && (player.bloodReserve || 0) >= bloodReserveMax() - 1;

function dynamoHit() {
    if (!uniqueStat("dynamo") || (player.dynamoHits = (player.dynamoHits || 0) + 1) % DYNAMO_EVERY) return;
    applyStatus("shock", 3);
    const baseMod = getEquippedItem("weapon")?.base.find(mod => mod.tier === "Base" && (mod.key === "damage" || mod.key === "spellDamage")),
        dealt = Math.floor((baseMod?.value || 0) * uniqueStat("dynamo") * enemyDamageTakenMultiplier("Lightning"));
    if (dealt > 0) enemy.hp = Math.max(0, enemy.hp - dealt);
}

// Leech (PoE 1 style): a hit that leeches creates an instance worth damage × leech %, up to
// LEECH_INSTANCE_MAX of the pool's maximum. Each instance recovers LEECH_RATE of the maximum per second
// until it runs dry, and all instances together recover at most the pool's rate cap per second.
// Leech stops (and its instances end) when the pool is full. Fists of Flurry makes leech instant.
// "Increased Leech" raises every kind of leech: Life and Energy Shield.
const LEECH_RATE = .02,
    LEECH_INSTANCE_MAX = .1,
    LEECH_MAX_INSTANCES = 40, // safety limit on queued instances
    LEECH_RATE_CAP = { life: .2, es: .1 };

const leechIncreased = () => getPassiveStats().leechIncreased + (getGearStats().leechIncreased || 0) + uniqueStat("leechIncreased");
// Unique lifeLeech / esLeech (Bloodgorger, Tithe-Taker's Helm, Marshfang, Soulsipper) join passive and gear leech.
// Some Brilliance end nodes stop Leech; Crimson Pact doubles Life Leech, Void Shell ES Leech.
const getLifeLeech = () => cannotLeech() ? 0 : ((classes[player.classKey]?.leech || 0) + getPassiveStats().leech + (getGearStats().lifeLeech || 0) + uniqueStat("lifeLeech") + runeStat("lifeLeech") + auraStat("lifeLeech")) * (1 + leechIncreased()) * (1 + brillianceValue("brl_crimsonPact", "more"));
// Afflicted Blade: a share of the hit's Chaos part is leeched as Life too (same increases and stops as Life Leech).
const getChaosLeech = () => cannotLeech() ? 0 : getPassiveStats().chaosLeech * (1 + leechIncreased()) * (1 + brillianceValue("brl_crimsonPact", "more"));
const getEsLeech = () => cannotLeech() ? 0 : (getPassiveStats().esLeech + (getGearStats().esLeech || 0) + uniqueStat("esLeech") + runeStat("esLeech")) * (1 + leechIncreased()) * (brillianceRank("brl_voidShell") ? 2 : 1);
// Fists of Flurry makes all Leech instant; Crimson Pact only Life Leech.
const leechIsInstant = pool => brillianceRank("brl_fistsOfFlurry") > 0 || (pool === "life" && brillianceRank("brl_crimsonPact") > 0);
const leechPoolMax = pool => pool === "es" ? getMaxEs() : getMaxHp();
const leechPoolFull = pool => pool === "es" ? player.es >= getMaxEs() : player.hp >= getLifeCap();

function recoverLeech(pool, amount) {
    amount *= 1 - mapModTotal("playerLeech") / 100; // Mindscape "less Recovery"
    if (pool === "es") player.es = Math.min(getMaxEs(), player.es + amount);
    else player.hp = Math.min(getLifeCap(), player.hp + amount)
}

function addLeech(pool, amount) {
    amount = Math.min(amount, leechPoolMax(pool) * LEECH_INSTANCE_MAX);
    // A Depths boss's Cursed Ground stops leech.
    if (!(amount > 0) || leechPoolFull(pool) || depthsCursed()) return;
    if (leechIsInstant(pool)) return recoverLeech(pool, amount);
    const instances = (player.leech ||= { life: [], es: [] })[pool];
    if (instances.length < LEECH_MAX_INSTANCES) instances.push(amount)
}

// Once per second (gameTick): every instance recovers its share, oldest first, within the rate cap.
function tickLeech() {
    if (!player.leech) return;
    for (const pool of ["life", "es"]) {
        const instances = player.leech[pool] || [];
        if (!instances.length) continue;
        const max = leechPoolMax(pool),
            budget = max * LEECH_RATE_CAP[pool];
        let total = 0;
        if (!leechPoolFull(pool)) instances.forEach((left, i) => {
            const take = Math.min(left, max * LEECH_RATE, budget - total);
            if (take <= 0) return;
            instances[i] -= take;
            total += take
        });
        recoverLeech(pool, total);
        player.leech[pool] = leechPoolFull(pool) ? [] : instances.filter(left => left > 0)
    }
}

// How many pack members a hit of this skill strikes, and the share of the hit each extra member takes.
function packTargets(skill) {
    // Counted from the pack's bars: Area splash wounds every member it strikes, so they stay standing together.
    return skill.target === "aoe" ? standingMembers(enemy) : 1
}
const packSplash = skill => skill.target === "aoe" ? AOE_SPLASH : 0;

// Raise Army: adds a minion's hit to its volley, and on the volley's last hit (or the kill) shows the whole volley.
function showVolley(cast, split, total, critical) {
    const volley = cast.volley;
    volley.hits++;
    if (critical) volley.crits++;
    Object.entries(split).forEach(([element, share]) => volley.parts[element] = (volley.parts[element] || 0) + total * share);
    if (enemy.hp > 0 && !cast.lastBolt) return;
    const parts = Object.entries(volley.parts).map(([element, amount]) => [element, formatBig(Math.max(1, Math.floor(amount)))]);
    showFloatText("enemyFloatText", parts.map(([element, amount]) => dmgTag(amount, element)).join(" ") + (volley.crits ? "!" : ""), volley.crits ? "crit" : "");
    // The army's figures flare as the volley lands.
    const row = el("armyRow");
    row.classList.remove("army-strike");
    void row.offsetWidth;
    row.classList.add("army-strike");
}

// Army Guard: one minion figure flinches as the army takes part of a hit for you (visual only; figures take turns).
let armyFlinchIndex = 0;
function armyGuardFlinch() {
    const figures = el("armyRow")?.querySelectorAll?.(".army-figure");
    if (!figures?.length) return;
    const figure = figures[armyFlinchIndex++ % figures.length];
    figure.classList.remove("army-flinch");
    void figure.offsetWidth;
    figure.classList.add("army-flinch")
}

// One hit (or one Spark bolt) of the current skill. Returns true if it killed the enemy.
function landHit(skill, cast) {
    const passives = getPassiveStats(),
        fx = skill.effects || {},
        isSpell = skill.type === "spell";
    let damage = calculateHitDamage(skill) * (fx.bolts ? fx.boltDamage : 1) * (cast.retaliate || 1);
    // Gravecaller's Talon: hits on a (nearly) unhurt enemy always crit; damage carried in from the last kill doesn't count.
    // Whiteleaf: twin arrows can't crit.
    const critical = !(cast.twin && uniqueStat("twinNoCrit")) && (cast.nova || (uniqueStat("openingCrit") && !uniqueStat("noCrit") && enemyLifeShare() >= .9) || Math.random() * 100 < getCritChance(skill));
    damage *= cast.nova ? getCritMultiplier(false, skill) * 3 : critical ? getCritMultiplier(false, skill) * (1 + (fx.critMore || 0)) : nonCritFactor(skill);
    // Windcleaver: crits hit harder per Cleaved stack (CLEAVE_PER_STACK, data.js), then add a stack.
    if (critical && !isSpell && uniqueStat("cleave")) {
        damage *= 1 + CLEAVE_PER_STACK * (enemy.cleaved || 0);
        enemy.cleaved = Math.min(CLEAVE_MAX, (enemy.cleaved || 0) + 1)
    }
    if (fx.ramp) damage *= 1 + fx.ramp * ((enemy.beam || 1) - 1);
    if (fx.openingShot && enemyAtFullLife()) damage *= 1 + fx.openingShot;
    if (fx.execute) damage *= 1 + fx.execute * (1 - enemy.hp / enemy.maxHp);
    // Runes against an Ignited, Chilled or Staggered enemy; the Kindled Beam builds on the same pack.
    damage *= runeTargetMore(enemy);
    if (runeStat("beamMore")) {
        damage *= 1 + runeStat("beamMore") * Math.min(KINDLED_BEAM_MAX, enemy.kindled || 0);
        enemy.kindled = (enemy.kindled || 0) + 1
    }
    // Frostbolt: a share of maximum Energy Shield that damage increases don't scale.
    if (fx.esFlat) damage += getMaxEs() * fx.esFlat;
    // The Gambler's Coin: double or nothing.
    if (uniqueStat("coinflip")) damage *= Math.random() < .5 ? 2 : 0;
    // Each damage type of a converted hit takes the enemy's multiplier for that type (Rend only adds to Physical).
    const split = damageSplit(skill);
    damage = Math.max(1, Math.floor(damage * Object.entries(split).reduce((sum, [element, share]) => sum + share * enemyDamageTakenMultiplier(element), 0)));
    // A Depths boss in a phase change takes no damage.
    if (enemy.immune > 0) {
        showFloatText("enemyFloatText", "Immune", "miss");
        return false
    }
    // Area skills also hit other pack members; on-hit effects and leech use the main hit only.
    const struck = packTargets(skill),
        total = Math.floor(damage * (1 + packSplash(skill) * (struck - 1))),
        lifeBefore = enemy.hp;
    if (struck > 1) spreadPackHit(enemy, damage, damage * packSplash(skill), struck);
    enemy.hp = Math.max(0, enemy.hp - total);
    enemy.lastHitAt = enemy.fightSeconds || 0;
    track("damageDealt", Math.min(total, lifeBefore));
    // Culling Strike (Rune of Culling).
    if (enemy.hp > 0 && enemy.hp < enemy.maxHp * cullShare()) {
        enemy.hp = 0;
    }
    // Leech Vessel: part of the damage dealt fills the Blood Reserve.
    if (uniqueStat("bloodReserve")) player.bloodReserve = Math.min(bloodReserveMax(), (player.bloodReserve || 0) + Math.min(total, lifeBefore) * uniqueStat("bloodReserve"));
    if (critical) track("crits");
    // Hordethinner: Critical Strikes grant Adrenaline.
    if (critical && uniqueStat("adrenalineOnCrit")) addBuff("adrenaline", 5);
    // A Depths boss's Reflect Shell turns part of the hit back on you.
    if (enemy.shell) depthsReflect(Math.min(total, lifeBefore));
    // Marauder: Melee hits without a shield grant Fortify. Rune of Fortitude: any class's Melee hits sometimes do.
    if (canFortify(skill) || (skill.tags?.includes("Melee") && Math.random() < runeStat("fortifyOnHit"))) addBuff("fortify", FORTIFY_DURATION);
    // Elemental Overload: a Critical Strike grants it.
    if (critical && getPassiveStats().elementalOverload) addBuff("elementalOverload", OVERLOAD_SECONDS);
    // Ranger: a Critical Strike can grant a Frenzy Charge.
    if (critical && player.classKey === "ranger") rollClassCharge(critChargeChance(skill));
    // Laak's Rune: every Critical Strike grants your class's charge.
    if (critical && runeStat("critCharge")) gainClassCharge();
    if (total > player.lifetime.highestHit) player.lifetime.highestHit = total;
    addLeech("life", damage * (getLifeLeech() + (split.Chaos || 0) * getChaosLeech()));
    addLeech("es", damage * getEsLeech());
    if (hhStacks("vampiric")) player.hp = Math.min(getLifeCap(), player.hp + damage * .02 * hhStacks("vampiric"));
    // A converted hit shows each damage type's part in its own colour.
    if (cast.volley) showVolley(cast, split, total, critical);
    else {
        const parts = Object.entries(split).map(([element, share]) => [element, formatBig(Math.max(1, Math.floor(total * share)))]);
        showFloatText("enemyFloatText", parts.map(([element, amount]) => dmgTag(amount, element)).join(" ") + (critical ? "!" : ""), critical ? "crit" : "");
    }
    // Ailments from an Area hit afflict every member it struck (hitStruck, read by addDot and Aftershock).
    hitStruck = struck;
    applyOnHitEffects(skill, damage, critical);
    hitStruck = 1;
    dynamoHit();
    if (enemy.hp > 0) {
        tryPoisebreakerStun();
        return false
    }
    // Bloodbath: an Attack's overkill carries into the next pack.
    if (fx.carryOverkill || (!isSpell && brillianceRank("brl_bloodbath"))) queueCarry(total - lifeBefore, skill.name);
    // Corpse Detonation: a Withered kill explodes into the next pack.
    if (brillianceRank("brl_corpseDetonation") && statusStacks("wither")) explodeInto(enemy.maxHp * brillianceValue("brl_corpseDetonation", "share"), `${enemy.name}'s withered corpse`);
    // The Executioner's: a chance to explode the kill into the next monster.
    if (Math.random() * 100 < getGearStats().explode * strikeExplodeScale()) explodeInto(total - lifeBefore + enemy.maxHp * EXECUTIONER_EXPLOSION, `${enemy.name}'s execution`);
    // Bone Commander: a minion kill can explode like The Executioner's.
    if (skill.minion && Math.random() < brillianceValue("brl_boneCommander", "explode")) explodeInto(total - lifeBefore + enemy.maxHp * EXECUTIONER_EXPLOSION, `${enemy.name}'s shattered bones`);
    if (fx.explode && Math.random() < strikeExplodeScale()) explodeInto(enemy.maxHp * fx.explode, `${enemy.name}'s explosion`);
    // Whirling Blades: each kill grants (refreshes) Momentum.
    if (fx.momentum) addBuff("momentum", fx.momentum.duration);
    // Anvil Shard (with another Depths Unique): the overkill and 5% of the kill's Life, as Fire.
    if (Math.random() < uniqueStat("depthsExplode")) explodeInto(total - lifeBefore + enemy.maxHp * .05, `${enemy.name}'s molten burst`);
    if (uniqueStat("killExplode")) {
        const burst = enemy.maxHp * uniqueStat("killExplode");
        explodeInto(burst, `${enemy.name}'s bursting corpse`, burst * uniqueStat("explodeBurn"))
    }
    defeatEnemy();
    return true
}

// Retaliate: a Block makes an instant strike (retaliateHit of the skill's hit), at most once per its cooldown.
const retaliateHit = ret => ret.share + ret.perBlock * getBlockChance();
function retaliate() {
    const skill = getSkillStats(player.skill),
        ret = skill.effects?.retaliate,
        now = player.lifetime.combatSeconds;
    if (!ret || !skillWeaponReady() || !enemy || enemy.hp <= 0 || now < (player.retaliateAt ?? -Infinity)) return;
    player.retaliateAt = now + ret.cooldown;
    landHit(skill, { retaliate: retaliateHit(ret) })
}

// Tare's Rune: blocking or evading a hit recovers Life.
function runeAvoidHeal() { if (runeStat("avoidHeal")) player.hp = Math.min(getLifeCap(), player.hp + getMaxHp() * runeStat("avoidHeal")) }

function performEnemyAttack(followUp = false) {
    if (!enemy) return;
    // Leech Vessel: immune to damage for a moment after the Blood Reserve saves you.
    if (buffStacks("bloodImmune")) {
        showFloatText("playerFloatText", "Immune", "miss");
        return
    }
    // Staggered (Heavy Strike, Shield Crash), Frozen (Glacial Hammer, Freeze Snap) or Stunned (Poisebreaker) enemies lose the attack.
    if (enemy.staggered || statusStacks("freeze") || statusStacks("stun")) {
        const state = enemy.staggered ? "Staggered" : statusStacks("freeze") ? "Frozen" : "Stunned";
        showFloatText("playerFloatText", state === "Staggered" ? "Stagger" : state, "miss");
        if (enemy.staggered) enemy.staggerImmuneUntil = (enemy.fightSeconds || 0) + (enemy.boss ? BOSS_STAGGER_IMMUNITY : STAGGER_IMMUNITY);
        enemy.staggered = false;
        return
    }
    // A Depths boss may be ready to slam (its kind says what the slam ignores), and Laak and Hank alternate damage types.
    const slam = depthsBossSlam();
    gateBossTurn(true);
    // The hit's type is known before the evade roll (Laak's Ghoststeps: Lucky against Physical and Chaos hits).
    const type = slam === "elemental" ? ["fire", "cold", "lightning"][roll(0, 2)] : enemy.damageType || "physical",
        ghost = uniqueStat("ghostSteps") > 0,
        elementalHit = ["fire", "cold", "lightning"].includes(type);
    // Order: evade → block → armour / resistance → damage reduction → Mind Over Matter → Energy Shield → life.
    if (slam !== "evasion" && Math.random() * 100 < getEvadeChance(enemy.level, ghost && !elementalHit)) {
        track("hitsEvaded");
        recordAvoidedHit("evade");
        showFloatText("playerFloatText", "Evade", "miss");
        runeAvoidHeal();
        // Mistwalker's Hood and Hastened Gait: an Evade grants their buff.
        if (uniqueStat("mistwalk")) addBuff("mistwalk", MISTWALK_SECONDS);
        if (uniqueStat("evadeHaste")) addBuff("evadeHaste", EVADE_HASTE_SECONDS);
        // Hunter's Vigil: an Evade grants a Frenzy Charge.
        if (uniqueStat("evadeFrenzy")) gainFrenzyCharge();
        return
    }
    if (Math.random() * 100 < getBlockChance()) {
        track("hitsBlocked");
        recordAvoidedHit("block");
        player.lastBlockAt = player.lifetime.combatSeconds;
        showFloatText("playerFloatText", "Block", "miss");
        runeAvoidHeal();
        // Wall of Radiance: blocking recovers Life and Energy Shield equal to part of your Armour.
        if (uniqueStat("blockHeal")) {
            const recovered = getArmour() * uniqueStat("blockHeal");
            player.hp = Math.min(getLifeCap(), player.hp + recovered);
            player.es = Math.min(getMaxEs(), player.es + recovered)
        }
        // Ironbark Bulwark: blocking builds Endurance.
        if (uniqueStat("blockEndurance")) gainEnduranceCharge();
        // Marauder: blocking can grant an Endurance Charge, and with a shield it Fortifies him.
        if (player.classKey === "marauder") rollClassCharge(blockChargeChance());
        if (player.classKey === "marauder" && hasShield() && !uniqueStat("noFortify")) addBuff("fortify", FORTIFY_DURATION);
        retaliate();
        return
    }
    const critical = Math.random() * 100 < enemy.crit;
    let raw = Math.max(1, Math.round(roll(Math.max(1, enemy.damage - 4), enemy.damage + 4) * enemyDamageDealtMultiplier() * (buffStacks("overloadShock") ? 1 + SHOCK_EFFECT : 1) * depthsSlamMore(slam)));
    if (critical) raw = Math.floor(raw * (1.5 + mapModTotal("monsterCritMulti") / 100));
    // Parts of the hit can be taken as other damage types (damageTakenAs); each part is mitigated as its own type.
    // Chaos Inoculation makes Chaos hits (and parts taken as Chaos) deal nothing at all.
    const takenAs = damageTakenAs(type, type === "chaos" ? ["fire", "cold", "lightning"][roll(0, 2)] : null);
    let hitDamage = 0,
        chaosDamage = 0,
        harmed = false;
    const recapParts = []; // each part of the hit for the Killing Blow Summary (js/death-recap.js)
    Object.entries(takenAs).forEach(([to, share]) => {
        if (!(share > 0)) return;
        // Laak's Ghoststeps: Elemental hits can't be Grazed.
        const ungrazed = slam === "evasion" || (ghost && elementalHit),
            partMultiplier = getHitMultiplier(to, raw * share, player.zone, slam === "armour", ungrazed);
        recapParts.push({ type: to, pre: raw * share, mult: partMultiplier, ignoreArmour: slam === "armour", unevadable: ungrazed });
        if (partMultiplier > 0) harmed = true;
        hitDamage += raw * share * partMultiplier;
        if (to === "chaos") chaosDamage += raw * share * partMultiplier
    });
    const multiplier = harmed ? hitDamage / raw : 0;
    let damage = harmed ? Math.max(1, Math.round(hitDamage)) : 0;
    if (damage > 0 && armyGuardTaken() < 1) armyGuardFlinch();
    const extra = mapExtraElementalDamage(raw, recapParts) + monsterExtraElementalDamage(raw, recapParts);
    damage += extra;
    // Laak's Logic: stolen Armoured stacks reduce damage taken.
    if (hhStacks("armoured") && damage > 0) damage = Math.max(1, Math.round(damage * .9 ** hhStacks("armoured")));
    // Spent Fletching: a big hit spends a Frenzy Charge to deal less (at most once every FLETCH_SECONDS).
    if (uniqueStat("spentFletching") && damage > getMaxHp() * FLETCH_HIT_SHARE && !buffStacks("fletchSpent") && frenzyCharges() > 0) {
        const index = player.buffs.findIndex(buff => buff.key === "frenzy");
        if (index >= 0) player.buffs.splice(index, 1);
        addBuff("fletchSpent", FLETCH_SECONDS);
        damage = Math.max(1, Math.round(damage * (1 - uniqueStat("spentFletching"))))
    }
    const manaShield = getPassiveStats().manaShield;
    let drained = 0,
        shielded = 0;
    if (manaShield > 0) {
        drained = Math.min(Math.floor(player.mana), Math.round(damage * manaShield));
        player.mana -= drained;
        damage -= drained
    }
    // Part of a Chaos hit (CHAOS_ES_BYPASS) skips Energy Shield, but the extra elemental part of a hit and the parts taken as other types don't.
    // Taerkan's Determination: only while on Low Life.
    const lowLife = onLowLife(),
        // Circlet of the Quiet Grave: half the usual share bypasses it.
        shieldable = !chaosDamage || uniqueStat("chaosNoBypass") || (uniqueStat("chaosNoBypassLow") && lowLife) ? damage : Math.min(damage, Math.max(0, Math.round(hitDamage - chaosDamage * CHAOS_ES_BYPASS * (uniqueStat("chaosBypassHalf") ? .5 : 1))) + extra);
    if (player.es > 0 && shieldable > 0) {
        shielded = Math.min(Math.floor(player.es), shieldable);
        player.es -= shielded;
        damage -= shielded
    }
    player.esHit = true;
    // A Depths slam that shatters Energy Shield: no recharge for DEPTHS_ES_SLAM_SECONDS (gameTick).
    if (slam === "es") player.esShatter = DEPTHS_ES_SLAM_SECONDS;
    // Unflinching: a hit takes at most its share of maximum Life now; the rest is taken over UNFLINCHING_SECONDS
    // (tickUnflinching). Everything below (Recoup, Heartstone, on-hit-taken effects) sees only the part taken now.
    const uncapped = damage;
    damage = unflinchingCap(damage);
    const unflinchingLater = uncapped - damage;
    if (unflinchingLater > 0) (player.unflinchingDefer ||= []).push({ perSecond: unflinchingLater / UNFLINCHING_SECONDS, seconds: UNFLINCHING_SECONDS });
    recordLandedHit(recapParts, { landed: damage + shielded + drained, shielded, drained, critical, deferred: unflinchingLater, chaosSkipsEs: Boolean(chaosDamage) && !uniqueStat("chaosNoBypass") && !(uniqueStat("chaosNoBypassLow") && lowLife) });
    // Recoup: part of the Life a hit takes comes back over the next few seconds (tickRecoup).
    if (getPassiveStats().recoup > 0 && damage > 0) (player.recoup ||= []).push({ perSecond: damage * getPassiveStats().recoup / RECOUP_SECONDS, seconds: RECOUP_SECONDS });
    // Bone-Lattice Wraps: part of all damage taken comes back as Energy Shield; all Recoup together is at most RECOUP_MAX.
    const esRecoup = Math.min(uniqueStat("esRecoup"), Math.max(0, RECOUP_MAX - getPassiveStats().recoup));
    if (esRecoup > 0 && damage + shielded > 0) (player.esRecoup ||= []).push({ perSecond: (damage + shielded) * esRecoup / RECOUP_SECONDS, seconds: RECOUP_SECONDS });
    // Splintered Longbow: enemy crits cost you extra Life.
    const recoil = critical && uniqueStat("critRecoil") ? Math.round(getMaxHp() * uniqueStat("critRecoil")) : 0;
    // Dran's Heartstone: the Life part of the hit is lost over HEARTSTONE_SECONDS instead (tickHeartstone).
    const deferred = uniqueStat("heartstone") && damage > 0 ? damage : 0;
    if (deferred) (player.heartstone ||= []).push({ perSecond: deferred / HEARTSTONE_SECONDS, seconds: HEARTSTONE_SECONDS });
    player.hp = Math.max(0, player.hp - (damage - deferred) - recoil);
    track("damageTaken", damage + shielded + recoil);
    if (multiplier === 0 && damage + shielded + drained === 0) showFloatText("playerFloatText", "Immune", "miss");
    else showFloatText("playerFloatText", dmgTag(formatBig(damage + shielded), type) + (critical ? "!" : ""), `taken${critical ? " crit" : ""}`);
    if (enemyHasMod("vampiric")) enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.round((damage + shielded) * .15));
    if (enemy.depthsBoss) depthsAfterBossHit(damage + shielded);
    // Idol of the Feline: a Critical Hit taken grants your class's maximum Charges and Evasion, then cools down.
    if (critical && uniqueStat("felineCrit") && player.lifetime.combatSeconds >= (player.felineReadyAt || 0)) {
        player.felineReadyAt = player.lifetime.combatSeconds + FELINE_COOLDOWN;
        const type = classCharge();
        for (let i = 0; i < chargeTypeMax[type](); i++) gainTypedCharge(type);
        addBuff("felineGrace", FELINE_SECONDS);
    }
    if (checkPlayerDeath()) return;
    // Apostate's Ward: being hit while on Low Life empowers Chaos damage.
    if (uniqueStat("brokenFaith") && onLowLife()) addBuff("brokenFaith", 4);
    // The Founding Stone: being hit can grant an Endurance Charge.
    if (uniqueStat("enduranceWhenHit") && damage + shielded > 0 && Math.random() < uniqueStat("enduranceWhenHit")) gainEnduranceCharge();
    // Crown of Thorns: reflect part of the damage taken back at the attacker. Bramblewrap: a flat amount.
    const thorns = damage + shielded > 0 ? uniqueStat("thornsFlat") : 0;
    if (uniqueStat("reflect") || thorns) {
        const reflected = Math.round((damage + shielded) * uniqueStat("reflect") + thorns);
        enemy.hp = Math.max(0, enemy.hp - reflected);
        if (enemy.hp <= 0) return defeatEnemy()
    }
    // Hasty monsters sometimes attack twice; Laak always does.
    if (!followUp && ((enemyHasMod("hasty") && Math.random() < .4) || enemy.attacksTwice || Math.random() * 100 < mapModTotal("monsterSpeed"))) performEnemyAttack(true)
}

// Dran's Heartstone (gameTick): lose this second's share of every deferred hit. True if it killed you.
function tickHeartstone() {
    if (!player.heartstone?.length) return false;
    const lost = player.heartstone.reduce((sum, part) => sum + part.perSecond, 0);
    player.heartstone = player.heartstone.filter(part => --part.seconds > 0);
    player.hp = Math.max(0, player.hp - lost);
    return checkPlayerDeath()
}

// Unflinching (gameTick): lose this second's share of every hit's excess. It is not a Hit: it comes off Life only
// (Energy Shield took its share at impact), is not mitigated again or Recouped, and kills never remove it.
// True if it killed you.
function tickUnflinching() {
    if (!player.unflinchingDefer?.length) return false;
    const lost = player.unflinchingDefer.reduce((sum, part) => sum + part.perSecond, 0);
    player.unflinchingDefer = player.unflinchingDefer.filter(part => --part.seconds > 0);
    player.hp = Math.max(0, player.hp - lost);
    if (player.hp <= 0) recordDeferredLoss(lost);
    return checkPlayerDeath()
}

// Recoup (gameTick): this second's share of every hit's returning Life (and Energy Shield, Bone-Lattice Wraps).
const RECOUP_MAX = .5, MISTWALK_SECONDS = 4, FLETCH_HIT_SHARE = .2, FLETCH_SECONDS = 2;
function tickRecoup() {
    if (player.esRecoup?.length) {
        const es = player.esRecoup.reduce((sum, part) => sum + part.perSecond, 0);
        player.esRecoup = player.esRecoup.filter(part => --part.seconds > 0);
        player.es = Math.min(getMaxEs(), player.es + es)
    }
    if (!player.recoup?.length) return;
    const back = player.recoup.reduce((sum, part) => sum + part.perSecond, 0);
    player.recoup = player.recoup.filter(part => --part.seconds > 0);
    player.hp = Math.min(getLifeCap(), player.hp + back)
}

// Settings > Auto-Resume Combat (off by default): a moment after a death lands you in Town, Begin Combat is pressed
// for you in the same zone or map. Doing anything else in Town meanwhile (a window, another view, a full Inventory) leaves you there.
const AUTO_RESUME_DELAY = 3000;
let autoResumeTimer = 0;
const autoResumeOn = () => Boolean(setting("autoResume"));
// From any screen (the fight comes back beneath it). While something waits on you (a window, the Tutorials, a full
// Inventory, an item or Mote on the cursor, the Prestige board in Town) it tries again each second.
function queueAutoResume() {
    const who = player, run = player.mapRun;
    clearTimeout(autoResumeTimer);
    const attempt = () => {
        if (player !== who || player.combatActive || player.mapRun !== run || !autoResumeOn()) return;
        if (lootQueue.length || document.querySelector(".modal:not([hidden])") || !el("tutorials").hidden || handsBusy() || (activeTab === "town" && prestigeOpen))
            return void (autoResumeTimer = setTimeout(attempt, 1000));
        beginCombat()
    };
    autoResumeTimer = setTimeout(attempt, AUTO_RESUME_DELAY)
}

// After Life is lost: Leech Vessel may save you, otherwise at 0 Life you die. True if you died.
function checkPlayerDeath() {
    // Leech Vessel: a full Blood Reserve is spent to survive a lethal hit, once per BLOOD_SAVE_COOLDOWN.
    if (player.hp <= 0 && uniqueStat("bloodReserve") && bloodReserveFull() && !bloodSaveCooldown()) {
        player.bloodReserve = 0;
        player.bloodSaveReadyAt = player.lifetime.combatSeconds + BLOOD_SAVE_COOLDOWN;
        // As death would: damage still to be taken (Dran's Heartstone, Unflinching) is cleared.
        player.heartstone = [];
        player.unflinchingDefer = [];
        player.hp = 1;
        addBuff("bloodImmune", BLOOD_IMMUNE_SECONDS);
    }
    // Training Grounds: nobody dies; the fall is counted and the fight goes on.
    if (player.hp <= 0 && training && enemy?.training) {
        training.falls += 1;
        player.hp = getLifeCap();
        player.mana = getMaxMana();
        player.es = getMaxEs();
        player.heartstone = [];
        player.unflinchingDefer = [];
        notice("You would have fallen. The trainers haul you up and the fight goes on.");
        return true
    }
    if (player.hp <= 0) {
        recapOnDeath(); // the Killing Blow Summary, before anything is reset
        // Hardcore dies for good, except in the Labyrinth Depths, where only the run is lost (useMapPortal).
        if (modeInfo().hardcore && !player.mapRun?.depths) { hardcoreDeath(); return true }
        // Tare's Lost Signet: lose less gold.
        const lostGold = Math.min(player.gold, Math.floor(player.gold * .08 * (1 - Math.min(1, uniqueStat("deathGoldLess")))));
        player.gold -= lostGold;
        track("goldLost", lostGold);
        // From Zone 3 on, dying also costs part of the level's experience (as in PoE). It never costs a level.
        const lostXp = player.level < MAX_LEVEL ? Math.min(player.xp, Math.floor(player.xpNext * (zones[player.zone]?.deathXpLoss || 0))) : 0;
        player.xp -= lostXp;
        track("deaths");
        requestAutosave();
        player.hp = getLifeCap();
        player.mana = getMaxMana();
        player.es = getMaxEs();
        player.buffs = [];
        player.heartstone = [];
        player.unflinchingDefer = [];
        player.pendingAilments = null; // carried ailments are lost with the fight
        player.bloodSaveReadyAt = 0; // Leech Vessel's save is ready again
        player.attackMeter = 0;
        player.rout = 0;
        player.combatActive = false;
        if (!enemy?.boss || enemy.gate) enemy = null; // a map boss keeps its wounds between portals; a campaign boss heals
        showCritical("death", "You died", `The world fades to black... you awake in Tarefall. ${lostGold.toLocaleString()} gold${lostXp ? ` and ${formatBig(lostXp)} experience are` : " is"} lost.`);
        const inMap = Boolean(player.mapRun);
        if (inMap) useMapPortal();
        // Auto-Resume goes back only where you fell: never after the map is lost, never for a Hardcore character.
        const resume = autoResumeOn() && !modeInfo().hardcore && inMap === Boolean(player.mapRun);
        // The Battleground plays the death out before Town.
        bgDeath(() => { showStage(); heroBark("death"); if (resume) queueAutoResume() });
        return true
    }
    return false
}

// A level-range reward Rare: a random slot and base your class can use, weighted like normal drops.
function makeClassRare(itemLevel) {
    const classBases = slot => (equipmentBases[slot] || []).filter(def => (def.level ?? 1) <= itemLevel && def.classes.includes(player.classKey)),
        slot = randomGearSlot(GEAR_SLOTS.filter(slot => classBases(slot).length)),
        bases = classBases(slot);
    let pick = Math.random() * bases.reduce((sum, def) => sum + (def.dropWeight ?? 1), 0);
    const base = bases.find(def => (pick -= def.dropWeight ?? 1) < 0) || bases[bases.length - 1];
    return makeItem(slot, "Rare", itemLevel, base.name)
}

function applyLevelRewards() {
    if (player.level >= zones.caves.min && !player.transitionRewards.caves) {
        player.transitionRewards.caves = true;
        const reward = makeClassRare(11);
        receiveItem(reward, true)
    }
    if (player.level >= zones.marsh.min && !player.transitionRewards.marsh) {
        player.transitionRewards.marsh = true;
        const reward = makeClassRare(21);
        receiveItem(reward, true)
    }
    if (player.level >= zones.keep.min && !player.transitionRewards.keep) {
        player.transitionRewards.keep = true;
        const reward = makeUnique(31, false);
        receiveItem(reward, true)
    }
    if (player.level >= zones.wastes.min && !player.transitionRewards.wastes) {
        player.transitionRewards.wastes = true;
        const reward = makeUnique(41, false);
        receiveItem(reward, true)
    }
}

// The share of experience a zone still gives once you have outleveled it (maps run in the Wastes, which tops out at
// MAX_LEVEL, so they never lose any).
function outleveledXpScale(key) {
    const zone = zones[key];
    if (!zone) return 1;
    const over = player.level - zone.max - OUTLEVELED_XP_GRACE;
    return over > 0 ? Math.max(OUTLEVELED_XP_FLOOR, Math.pow(OUTLEVELED_XP_MORE, over)) : 1
}

function gainExperience(baseAmount) {
    const passives = getPassiveStats(),
        wellBonus = Object.values(player.wellUsed).filter(Boolean).length * .02;
    // Each zone scales its experience (xpRate) to set how long its 10 levels take.
    const amount = Math.floor(baseAmount * XP_GAIN_RATE * (zones[player.zone]?.xpRate ?? 1) * outleveledXpScale(player.zone) * (1 + wellBonus + passives.xp + getGearStats().xpGain + uniqueStat("xpIncreased")));
    player.xp += amount;
    const levelBefore = player.level;
    while (player.level < MAX_LEVEL && player.xp >= player.xpNext) {
        player.xp -= player.xpNext;
        player.level += 1;
        player.xpNext = getXpRequired(player.level);
        player.xpCurveVersion = XP_CURVE_VERSION;
        invalidateStats(); // level-based stats (passive points, Milestones, Aura level) change before the refill
        player.hp = getLifeCap();
        player.mana = getMaxMana();
        player.es = getMaxEs();
        applyLevelRewards();
        announceRuneSlot(player.level);
        showLevelUpBanner(player.level)
    }
    if (player.level === MAX_LEVEL) player.xp = Math.min(player.xp, player.xpNext);
    if (player.level > levelBefore) offerNextZone(levelBefore)
}

// Reaching the next zone's level while in the zone before it asks whether to go back to Town;
// Yes also picks that zone for the next expedition.
let zoneUnlockKey = null;

function offerNextZone(levelBefore) {
    if (!hasRealPage() || player.mapRun) return;
    const keys = Object.keys(zones),
        next = keys[keys.indexOf(player.zone) + 1];
    if (!next || zones[next].min <= levelBefore || zones[next].min > player.level) return;
    zoneUnlockKey = next;
    // Still guarded by its gate boss: say so, and Yes points the map at that boss instead of the shut zone.
    const gate = gateGuarding(next), zoneNo = zones[next].name.split(": ")[0];
    el("zoneUnlockText").textContent = gate ? `${zoneNo} has unlocked. Slay the Zone's boss to proceed onwards.` : `${zones[next].name} is now open. Back to Town?`;
    el("zoneUnlockYes").textContent = gate ? "Back to Town" : "Yes";
    el("zoneUnlockNo").textContent = gate ? "Keep Fighting" : "No";
    el("zoneUnlockModal").hidden = false
}

function answerZoneUnlock(yes) {
    const key = zoneUnlockKey;
    zoneUnlockKey = null;
    el("zoneUnlockModal").hidden = true;
    if (!yes || !key || player.mapRun) return;
    returnToTown();
    const gate = gateGuarding(key);
    if (!gate) return selectZone(key);
    worldCard = gate;
    renderAll()
}

