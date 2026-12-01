let selectedClass = "marauder",
    selectedSkill = "heavyStrike",
    player = null,
    enemy = null,
    loopId = null,
    itemId = 1,
    activeTab = "town",
    lootQueue = []; // items waiting on the full-inventory "keep or discard" decision; [0] is shown
// ----- Resolution scaling: the game is laid out for 1920x1080 and zoomed to fit the window. -----
// uiZoom scales the whole page; --vw/--vh stand in for vw/vh, which a CSS zoom doesn't correct.
// Pointer and getBoundingClientRect values are in screen pixels, so divide by uiZoom before writing them as CSS.
// Smaller windows (1080p and below) may shrink the layout to 1600x860 so text stays near the 1440p size (UI_READ_ZOOM).
let uiZoom = 1;
const UI_BASE_W = 1920, UI_BASE_H = 1080, UI_FIT_W = 1600, UI_FIT_H = 860, UI_READ_ZOOM = 1.2, UI_MIN_ZOOM = 0.62, UI_MAX_ZOOM = 2.5,
    viewW = () => innerWidth / uiZoom,
    viewH = () => innerHeight / uiZoom,
    layoutRect = node => { const r = node.getBoundingClientRect(); return { left: r.left / uiZoom, top: r.top / uiZoom, right: r.right / uiZoom, bottom: r.bottom / uiZoom, width: r.width / uiZoom, height: r.height / uiZoom } };
// The Hero Bar is never touched or overlapped (his rule): floating windows treat its divider line like a
// screen edge (and the strip under it on the right, where they reach it), and one that would still cross it
// (a window too short to hold it) is hidden until it fits. `left`/`width` are the window's span in layout px.
function heroBarFloor(left = 0, width = 0) {
    const bar = document.querySelector("#game:not([hidden]) .hero-bar");
    if (!bar) return 0;
    let floor = layoutRect(bar.querySelector(".hb-row") || bar).bottom;
    for (const part of bar.querySelectorAll(".hb-strip > *")) {
        const r = layoutRect(part);
        if (r.width && left < r.right && left + width > r.left) floor = Math.max(floor, r.bottom)
    }
    return Math.max(0, Math.ceil(floor))
}
// The top a floating window may take at `left`: below the Hero Bar, on screen where it can be.
function floatingTop(box, left, y) {
    const floor = heroBarFloor(left, box.offsetWidth);
    return clamp(y, floor, Math.max(floor, viewH() - 40))
}
// Put a floating window's top-left at (x, y) in layout px, kept on screen and below the Hero Bar.
function placeFloating(box, x, y) {
    const left = clamp(x, 0, Math.max(0, viewW() - 60)), top = floatingTop(box, left, y);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.visibility = top + 40 > viewH() ? "hidden" : ""
}
// Floating windows re-place themselves when the Hero Bar may have moved (resize, scroll).
function onHeroBarMove(place) {
    addEventListener("resize", place);
    addEventListener("scroll", place, { passive: true })
}
// Drag a floating window by a handle (Combat Popout, Killing Blow Summary). `target` gets the pointerdown;
// `selector` (optional) limits it to a handle inside it that may be rebuilt. onMove gets the window's new
// top-left in layout px, kept on screen and below the Hero Bar; onEnd runs on release.
function dragByHandle(target, box, can, onMove, onEnd = () => {}, selector = null) {
    target.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !can() || event.target.closest("button") || (selector && !event.target.closest(selector))) return;
        const r = layoutRect(box), ox = event.clientX / uiZoom - r.left, oy = event.clientY / uiZoom - r.top;
        const move = e => { const x = clamp(e.clientX / uiZoom - ox, 0, Math.max(0, viewW() - 60)); onMove(x, floatingTop(box, x, e.clientY / uiZoom - oy)) };
        const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); onEnd() };
        addEventListener("pointermove", move); addEventListener("pointerup", up); event.preventDefault()
    })
}
function applyUiZoom() {
    const root = document.documentElement;
    const scale = Math.min(innerWidth / UI_BASE_W, innerHeight / UI_BASE_H),
        readable = Math.min(UI_READ_ZOOM, innerWidth / UI_FIT_W, innerHeight / UI_FIT_H);
    uiZoom = Math.max(UI_MIN_ZOOM, Math.min(UI_MAX_ZOOM, Math.max(scale, readable) * setting("uiScale"))); // Settings > UI scale
    root.style.zoom = uiZoom;
    root.style.setProperty("--vw", `${viewW() / 100}px`);
    root.style.setProperty("--vh", `${viewH() / 100}px`);
    // Layout rules key off the zoomed layout, not the window: a short layout (under 900 tall) sets data-short, and
    // --text-floor is 12.5 screen px in layout px, the least size for the small text a player has to read.
    root.toggleAttribute("data-short", viewH() < 900);
    root.style.setProperty("--text-floor", `${(12.5 / uiZoom).toFixed(2)}px`)
}
applyUiZoom();
addEventListener("resize", applyUiZoom);
const el = id => document.getElementById(id),
    roll = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,
    percent = (value, max) => Math.max(0, Math.min(100, value / max * 100));

// Only replaces an element's HTML when it actually changed. The game re-renders every second
// during combat; rebuilding unchanged buttons would swallow clicks and reset open dropdowns.
// While the mouse is held down on something inside an element, or an item is being dragged out
// of it, that element isn't rebuilt either (that would swap the button between press and release,
// or pull the dragged tile out from under the cursor). The press is tracked from pointer and drag
// events rather than CSS :active, which Chrome leaves stuck on a drag source after a drop until the
// next click; the moment the press or drag ends, one catch-up render runs.
const lastHtml = new Map();
const heldInput = { target: null, dragging: false, deferred: false, timer: 0 };
// Windows the game raises on its own (the Roamer, a first drop, a full Inventory...) wait while an item or a Mote is on
// the cursor or a press or drag is under way, and open once the hands are free.
const handsBusy = () => Boolean(heldInput.target || heldItem || heldMote),
    handsFreeQueue = [];
let handsFreeTimer = 0;
function whenHandsFree(fn) {
    if (!handsBusy()) return fn();
    if (!handsFreeQueue.includes(fn)) handsFreeQueue.push(fn);
    handsFreeTimer ||= setTimeout(flushHandsFree, 250)
}
function flushHandsFree() {
    handsFreeTimer = 0;
    if (handsBusy()) return void (handsFreeTimer = setTimeout(flushHandsFree, 250));
    handsFreeQueue.splice(0).forEach(fn => fn())
}
function setHtml(id, html) {
    if (lastHtml.get(id) === html) return;
    const node = el(id), held = heldInput.target;
    if (held && node.contains(held)) { heldInput.deferred = true; return }
    lastHtml.set(id, html);
    node.innerHTML = html
}
function releaseHeldInput(dragOver) {
    if (dragOver) heldInput.dragging = false;
    if (heldInput.dragging) return;
    heldInput.target = null;
    if (!heldInput.deferred || heldInput.timer) return;
    // After the click/drop handlers of this same event have run, so one render covers them all.
    heldInput.timer = setTimeout(() => { heldInput.timer = 0; if (heldInput.deferred) { heldInput.deferred = false; renderAll() } })
}
document.addEventListener("pointerdown", event => { if (event.button === 0) heldInput.target = event.target }, true);
// Bubble phase on window, so it runs after every other dragstart handler: a drag one of them cancelled (a Mote on the
// cursor blocks dragging) never starts, and sends no drop or dragend to end it, so it must not count as one.
window.addEventListener("dragstart", event => { if (!event.defaultPrevented) { heldInput.dragging = true; heldInput.target = event.target } });
// Capture phase: a drop's own handler (equipping, slotting a map) must render straight away.
["drop", "dragend"].forEach(type => document.addEventListener(type, () => releaseHeldInput(true), true));
// pointercancel also fires when a native drag begins, so it only releases a press that isn't dragging.
["pointerup", "pointercancel"].forEach(type => document.addEventListener(type, () => releaseHeldInput(false), true));
// A button released outside the window never sends pointerup.
document.addEventListener("pointermove", event => { if (heldInput.target && !heldInput.dragging && !event.buttons) releaseHeldInput(false) }, { capture: true, passive: true });
window.addEventListener("blur", () => releaseHeldInput(true));
// A click means the press is over and no drag is under way. Capture phase, registered before every other click
// handler, so whatever the click changes (a Mote used on an item, an equip) is drawn at once, never held back.
document.addEventListener("click", () => releaseHeldInput(true), true);

// Two-click buttons (Sell, the expensive bench actions): the first click arms one button for a few
// seconds and the second does it. Renders draw the armed button, so a re-render keeps "Confirm?".
let armedButton = null, armedTimer = null;
function confirmTwice(key) {
    clearTimeout(armedTimer);
    if (armedButton === key) { armedButton = null; return true }
    armedButton = key;
    armedTimer = setTimeout(() => { armedButton = null; renderAll() }, 2500);
    renderAll();
    return false
}

// The game's own confirm popup (#confirmPopup), in place of the browser's: a header band, a line or two, Cancel
// and the action. Resolves true (confirmed) or false. danger: the action button wears the red confirming rim.
// type: the action waits until that word is typed. ask: a text box holding `ask`; resolves its text, or null.
// Enter confirms (when it can), Esc or a click outside cancels. A new popup cancels the one before it.
// run: the map run the question is about; it closes (cancelled) once that run is over.
let confirmResolve = null, confirmRun = null;
function confirmPopup({ title, text = "", ok = "Confirm", danger = false, type = "", ask = null, run = null }) {
    closeConfirmPopup(ask === null ? false : null);
    confirmRun = run;
    const input = el("confirmInput"), okButton = el("confirmOk"), typed = Boolean(type) || ask !== null;
    el("confirmTitle").textContent = title;
    el("confirmText").textContent = text;
    el("confirmText").hidden = !text;
    input.hidden = !typed;
    input.value = ask ?? "";
    input.placeholder = type;
    okButton.textContent = ok;
    okButton.classList.toggle("confirming", danger);
    okButton.dataset.type = type;
    okButton.dataset.ask = ask === null ? "" : "1";
    okButton.disabled = Boolean(type);
    el("confirmPopup").hidden = false;
    hideHint();
    (typed ? input : el(danger ? "confirmCancel" : "confirmOk")).focus();
    return new Promise(resolve => confirmResolve = resolve)
}
function closeConfirmPopup(result) {
    const resolve = confirmResolve;
    confirmResolve = null;
    confirmRun = null;
    el("confirmPopup").hidden = true;
    if (resolve) updateHints();
    resolve?.(result)
}
const confirmPopupAnswer = () => el("confirmOk").dataset.ask ? el("confirmInput").value.trim() : true;
const confirmPopupCancel = () => el("confirmOk").dataset.ask ? null : false;
function wireConfirmPopup() {
    const popup = el("confirmPopup"), okButton = el("confirmOk");
    okButton.addEventListener("click", () => { if (!okButton.disabled) closeConfirmPopup(confirmPopupAnswer()) });
    el("confirmCancel").addEventListener("click", () => closeConfirmPopup(confirmPopupCancel()));
    popup.addEventListener("click", event => { if (event.target === popup) closeConfirmPopup(confirmPopupCancel()) });
    el("confirmInput").addEventListener("input", event => {
        if (okButton.dataset.type) okButton.disabled = event.target.value.trim() !== okButton.dataset.type;
        else if (okButton.dataset.ask) okButton.disabled = !event.target.value.trim()
    });
    // First in line for Enter and Esc while it is open, so nothing behind it reacts.
    addEventListener("keydown", event => {
        if (popup.hidden || !["Enter", "Escape"].includes(event.key)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "Escape") closeConfirmPopup(confirmPopupCancel());
        else if (!okButton.disabled) closeConfirmPopup(confirmPopupAnswer())
    }, true)
}

function getXpRequired(level) {
    if (level >= MAX_LEVEL) return 1;
    return Math.max(1, Math.floor(XP_REQUIRED_BASE * Math.pow(1.24, Math.max(0, level - 1))));
}

function migrateXpProgression(target) {
    const oldRequired = Math.max(1, Number(target.xpNext) || getXpRequired(target.level));
    const oldProgress = Math.max(0, Math.min(1, (Number(target.xp) || 0) / oldRequired));
    const newRequired = getXpRequired(target.level);
    if (target.xpCurveVersion !== XP_CURVE_VERSION || target.xpNext !== newRequired) {
        target.xpNext = newRequired;
        target.xp = Math.floor(oldProgress * newRequired);
        target.xpCurveVersion = XP_CURVE_VERSION;
    }
}

// Every search bar: the text is a case-insensitive regex when it parses as one, else plain text. Null when empty.
// A leading "!" keeps only what does NOT match: the result's test() is inverted and it carries neg: true (callers
// that mark hits skip marking then).
function searchRegex(query) {
    const q = String(query ?? "").trim(), neg = q.startsWith("!"), body = neg ? q.slice(1).trim() : q;
    if (!body) return null;
    let re;
    try { re = new RegExp(body, "i") } catch { re = new RegExp(body.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }
    return neg ? { neg: true, source: re.source, test: text => !re.test(text) } : re
}
// Esc in any search bar with text clears it first (and only that), wherever it sits.
addEventListener("keydown", event => {
    const box = event.key === "Escape" && event.target.matches?.('input[type="search"]') ? event.target : null;
    if (!box?.value) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    box.value = "";
    box.dispatchEvent(new Event("input", { bubbles: true }))
}, true);

function escapeHtml(text) { return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;") }

const zoneFlags = value => Object.fromEntries(Object.keys(zones).map(key => [key, value])),
    toNumber = (value, fallback) => Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : fallback,
    clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// ----- Lifetime stats (Lifetime Stats panel) -----
// Motes (and Heirlooms) stay out of the UI until the player first holds one; then they stay for good.
const moteSeen = key => {
    const seen = player.seen ||= {};
    if (!seen[key] && (key === "heirloom" ? [...player.inventory, ...GEAR_SLOTS.map(getEquippedItem)].some(item => item?.slot === "heirloom") : player.currencies[key] > 0)) seen[key] = true;
    return Boolean(seen[key])
};
const CURRENCY_KEYS = ["transmute", "alteration", "binding", "chaos", "scouring", "exalted", "twisting", "annulment", "divine", "sacred", "dominance", "mirror"];

function defaultLifetime() {
    return {
        createdAt: Date.now(), playSeconds: 0, combatSeconds: 0, kills: 0, magicKills: 0, rareKills: 0, bossKills: 0, deaths: 0,
        damageDealt: 0, highestHit: 0, crits: 0, damageTaken: 0, hitsEvaded: 0, hitsBlocked: 0,
        goldEarned: 0, goldSpent: 0, goldLost: 0, itemsLooted: 0, uniquesFound: 0, mapsFound: 0, itemsSold: 0,
        mapsCompleted: 0, mapsFailed: 0,
        currencyFound: Object.fromEntries(CURRENCY_KEYS.map(key => [key, 0])),
        currencyUsed: Object.fromEntries(CURRENCY_KEYS.map(key => [key, 0]))
    }
}

function normalizeLifetime(saved) {
    const life = defaultLifetime();
    if (!saved || typeof saved !== "object") return life;
    Object.keys(life).forEach(key => {
        if (typeof life[key] === "object") CURRENCY_KEYS.forEach(type => life[key][type] = Math.max(0, toNumber(saved[key]?.[type], 0)));
        else life[key] = Math.max(0, toNumber(saved[key], life[key]))
    });
    return life
}

const track = (key, amount = 1) => { player.lifetime[key] += amount };

function spendCurrency(type, amount = 1) {
    player.currencies[type] -= amount;
    player.lifetime.currencyUsed[type] += amount
}

function spendGold(amount) {
    player.gold -= amount;
    track("goldSpent", amount)
}

function createDefaultPlayer(classKey, skillKey) {
    return { classKey, skill: skillKey, level: 1, xp: 0, xpNext: getXpRequired(1), xpCurveVersion: XP_CURVE_VERSION, gold: 35, currencies: { transmute: 1, alteration: 0, binding: 0, chaos: 1, scouring: 0, exalted: 0, twisting: 0, annulment: 0, divine: 0, sacred: 0, dominance: 0, mirror: 0 }, treasures: {}, tomes: {}, tomeSlots: defaultTomeSlots(), tomeRefill: defaultTomeSlots(), relicShards: 0, inventory: [], equipped: Object.fromEntries(GEAR_SLOTS.map(slot => [slot, null])), passives: {}, masteries: {}, passiveVersion: PASSIVE_TREE_VERSION, masteryVersion: MASTERY_VERSION, town: { blacksmith: 0, garden: 0, cult: 0 }, townVersion: TOWN_VERSION, orbsBought: { transmute: 0, alteration: 0, binding: 0, chaos: 0, scouring: 0, exalted: 0, twisting: 0 }, zone: "beach", wellUsed: zoneFlags(false), lootFilter: "all", customFilter: defaultLootFilter(), transitionRewards: zoneFlags(false), skillSwaps: zoneFlags(false), brilliance: {}, brilliancePath: null, brillianceVersion: BRILLIANCE_VERSION, runes: defaultRunes(), lastBlockAt: null, hp: 1, mana: 1, attackMeter: 0, combatActive: false, maps: [], deviceMapId: null, labyrinth: defaultLabyrinth(), depths: defaultDepths(), mapRun: null, autoRunMaps: false, tomeAutoFill: false, infiniteKills: 0, infiniteHold: null, uniqueCounters: {}, expeditionMode: "zones", lifetime: defaultLifetime(), vendor: { key: null, stock: [] }, roamer: defaultRoamer(), es: 0, esHit: false, buffs: [], nextAttackScale: 1, minions: defaultMinions(), aura: null, gateBosses: [], firstDrops: {}, hints: {}, progressLog: defaultProgressLog(), prestige: defaultPrestige(), npcHeard: {} }
}

// Copies known per-zone flags from a save, following zone renames and dropping unknown zones.
function normalizeZoneFlags(saved, defaults) {
    const source = { ...(saved && typeof saved === "object" ? saved : {}) };
    Object.entries(zoneRenames).forEach(([oldKey, newKey]) => { if (oldKey in source) source[newKey] = source[newKey] || source[oldKey] });
    return Object.fromEntries(Object.keys(defaults).map(key => [key, Boolean(source[key])]))
}

function normalizeMod(raw) {
    if (!raw || typeof raw !== "object" || typeof raw.key !== "string") return null;
    const value = toNumber(raw.value, null);
    if (value === null) return null;
    const mod = { ...raw, value };
    if (typeof mod.tier !== "string") mod.tier = "Lesser";
    // Chase mods refit to the current tier numbers from their roll; The Runner's attack-and-cast mod (actionSpeed) became
    // The Runner's (attack) and The Thaumaturge's (cast) on 2026-11-24, and old ones are The Runner's.
    if (mod.chase) {
        if (mod.key === "actionSpeed") mod.key = "runner";
        if (chaseModDefs[mod.key]) {
            mod.roll = Number.isFinite(mod.roll) ? clamp(mod.roll, 0, 1) : .5;
            setChaseValues(mod)
        }
    }
    return mod
}

// fallbackLevel is used to estimate an old item's level when it can't be worked out from the item.
function normalizeItem(raw, fallbackLevel = 1) {
    if (!raw || typeof raw !== "object" || !equipmentBases[raw.slot] || !Number.isFinite(Number(raw.id))) return null;
    const rarities = ["Normal", "Magic", "Rare", "Unique"],
        item = { ...raw, id: Number(raw.id) };
    item.rarity = rarities.includes(item.rarity) ? item.rarity : "Normal";
    // Uniques were rebuilt from scratch; ones from before that are dropped.
    if (item.rarity === "Unique" && !uniqueDefs[item.uniqueKey]) return null;
    item.baseName = String(item.baseName || item.name || "Unknown Item");
    item.name = String(item.name || item.baseName);
    item.base = (Array.isArray(item.base) ? item.base : []).map(normalizeMod).filter(Boolean);
    // The Mana Sapphire Ring became the Lapis Ring (2026-11-26); Sapphire Ring is now the Cold Resistance base.
    if (item.slot === "ring" && item.baseName === "Sapphire Ring" && !item.base.some(mod => mod.key === "coldRes")) {
        const rename = name => String(name).replace("Sapphire Ring", "Lapis Ring");
        item.baseName = "Lapis Ring";
        item.name = rename(item.name);
        if (item.unidentified?.name) item.unidentified.name = rename(item.unidentified.name)
    }
    item.mods = (Array.isArray(item.mods) ? item.mods : []).map(normalizeMod).filter(Boolean);
    item.corrupted = Boolean(item.corrupted);
    item.mirrored = Boolean(item.mirrored);
    // Atan-touched (Mindscape drops): a mod cap of 5 or 6, kept for good. Never on Uniques or Jewels: Atan-touched Jewels
    // (possible before 2026-11-27) are deleted.
    if (item.slot === "heirloom" && item.modCap) return null;
    if ([5, 6].includes(Number(item.modCap)) && item.rarity !== "Unique") item.modCap = Number(item.modCap);
    else delete item.modCap;
    // Atan's Slot (item.atan). Atan's Mote's first builds (2026-11-23) only flagged the item: that becomes an empty slot.
    if (item.reflectedSide || item.atanSlot === true) item.atan ||= { side: "prefix", mod: null, origin: null };
    delete item.reflectedSide;
    delete item.atanSlot;
    if (item.atan && typeof item.atan === "object") {
        const mod = normalizeMod(item.atan.mod);
        item.atan = { side: item.atan.side === "suffix" ? "suffix" : "prefix", mod, origin: mod ? (item.atan.origin === "rolled" ? "rolled" : "crafted") : null }
    } else delete item.atan;
    item.mods.forEach(migrateAffixRoll);
    item.mods.forEach(refreshJewelMod);
    // Unidentified gear keeps its rolled mods and real name hidden until it's identified.
    if (item.unidentified) {
        const hidden = item.unidentified;
        if (Array.isArray(hidden.mods)) item.unidentified = { mods: hidden.mods.map(normalizeMod).filter(Boolean), name: String(hidden.name || item.name) };
        else delete item.unidentified;
        item.unidentified?.mods.forEach(refreshJewelMod)
    }
    const enchant = normalizeMod(item.enchant);
    if (enchant && enchantDefs[enchant.key]) item.enchant = { ...enchant, tier: "Enchant", enchant: true };
    else delete item.enchant;
    // Older versions rolled Life/Mana Regen affixes as tiny percentages (0.01-0.04); scale them up.
    item.mods.forEach(mod => { if ((mod.key === "regen" || mod.key === "manaRegen") && mod.value < .1) mod.value = Number((mod.value * 100).toFixed(1)) });
    // Hands come from the current item definitions so old saves pick up fixes (e.g. two-handed uniques).
    const definition = item.rarity === "Unique" ? uniqueDefs[item.uniqueKey] : equipmentBases[item.slot].find(def => def.name === item.baseName);
    item.hands = definition?.hands || (item.slot === "weapon" ? Number(item.hands) || 1 : 1);
    if (definition?.type) item.type = definition.type;
    item.type ||= "Item";
    // Weapons used to roll global "Weapon Damage"; it's now the weapon's own (local) added Physical Damage.
    if (item.slot === "weapon" && !isCasterItem(item)) item.mods.forEach(mod => { if (mod.key === "damage") mod.key = "localPhys" });
    // Weapon base speed (2026-11-30): a weapon's Attack Speed mods became its own (local), on the wider local range;
    // Axes' +4% Attack Speed implicit became 5% chance to Stagger on Hit.
    if (item.slot === "weapon" && !isCasterItem(item)) {
        [...item.mods, item.atan?.mod, ...(item.unidentified?.mods || [])].forEach(mod => {
            if (mod?.key !== "speed") return;
            mod.key = "localSpeed";
            if (tierOrder.includes(mod.tier) && Number.isFinite(mod.quality) && Number.isFinite(mod.level)) mod.value = affixValue("localSpeed", mod.quality, mod.level, mod.tier, mod.craftScale || 1)
        });
        item.base.forEach(mod => { if (mod.key === "speed" && mod.tier === "Base" && item.type === "Axe") Object.assign(mod, { key: "stagger", value: 5 }) })
    }
    // Caster gear used to carry Weapon Damage; it now carries Spell Damage instead.
    if (isCasterItem(item)) [...item.base, ...item.mods].forEach(mod => { if (mod.key === "damage") mod.key = "spellDamage" });
    // Body armour and shields from before Armour existed get the base Armour they'd have now.
    if (item.rarity !== "Unique" && definition?.armour && !item.base.some(mod => mod.key === "armour")) {
        item.base.push(affix("armour", baseArmourAtLevel(definition.armour, estimateItemLevel(item, definition, fallbackLevel)), "Base"))
    }
    // Witch gear from before Energy Shield existed gets the base Energy Shield it'd have now.
    if (item.rarity !== "Unique" && definition?.energyShield && !item.base.some(mod => mod.key === "energyShield")) {
        item.base.push(affix("energyShield", scaleBaseStat("energyShield", definition.energyShield, estimateItemLevel(item, definition, fallbackLevel)), "Base"))
    }
    // Ranger gear from before Evasion existed gets the base Evasion it'd have now.
    if (item.rarity !== "Unique" && definition?.evasion && !item.base.some(mod => mod.key === "evasion")) {
        item.base.push(affix("evasion", scaleBaseStat("evasion", definition.evasion, estimateItemLevel(item, definition, fallbackLevel)), "Base"))
    }
    // Robes no longer carry base Armour.
    if (item.type === "Robe") item.base = item.base.filter(mod => mod.key !== "armour");
    // Critical Chance mods were toned down: rolled ones are recalculated in their tier's current range.
    item.mods.forEach(mod => { if (mod.key === "crit" && tierOrder.includes(mod.tier) && Number.isFinite(mod.quality) && Number.isFinite(mod.level)) mod.value = affixValue("crit", mod.quality, mod.level, mod.tier, mod.craftScale || 1) });
    // Unique names, bases and flavor come from the current definitions, so renames reach old saves.
    if (item.rarity === "Unique") {
        item.baseName = definition.baseName;
        if (item.unidentified) { item.unidentified.name = definition.name; item.name = definition.baseName }
        else item.name = definition.name;
        item.flavor = definition.flavor
    }
    // Unique effect rolls: kept inside the current ranges. Uniques from before rolls existed keep the
    // value they always had (the top of the range).
    if (item.rarity === "Unique") {
        const keys = rangedUniqueEffects(definition);
        // A reworked Unique (rerollMissing) rolls its new ranged lines fresh instead of loading at the top of the range.
        const stored = raw.uniqueRolls && typeof raw.uniqueRolls === "object" ? raw.uniqueRolls : {};
        if (keys.length) item.uniqueRolls = Object.fromEntries(keys.map(key => [key, definition.rerollMissing && !Number.isFinite(Number(stored[key])) ? rollUniqueValue(definition.effect[key]) : uniqueEffectValue({ uniqueRolls: stored }, key, definition)]));
        else delete item.uniqueRolls;
        // Abyssal Eye: its two rolled lines, kept inside their current ranges.
        if (definition.auraLines) {
            const lines = (Array.isArray(raw.auraLines) ? raw.auraLines : []).filter(line => definition.auraLines[line?.i] && Number.isFinite(Number(line.value)))
                .map(line => ({ i: line.i, value: clamp(Number(line.value), ...definition.auraLines[line.i].range) }));
            item.auraLines = lines.length ? lines : rollAuraLines(definition)
        } else delete item.auraLines
    }
    // Items from before item levels were stored get an estimate.
    item.itemLevel = clamp(Math.floor(toNumber(raw.itemLevel, definition && item.rarity !== "Unique" ? estimateItemLevel(item, definition, fallbackLevel) : Math.max(fallbackLevel, ...item.mods.map(mod => mod.level).filter(Number.isFinite)))), 1, ITEM_LEVEL_CAP);
    // A unique whose base stats changed (e.g. moved onto a real base's implicit) rerolls them.
    // A Twisted mod is kept apart from that check and stays.
    const twisted = item.base.filter(mod => mod.twisted);
    if (item.rarity === "Unique" && item.base.filter(mod => !mod.twisted).map(mod => mod.key).sort().join() !== Object.keys(uniqueBaseStats(definition)).sort().join()) item.base = [...rollUniqueBase(definition, item.itemLevel, item.hands), ...twisted];
    // Base Life and Life mods follow the current growth (Life moved from bases into the Life mod).
    const baseLife = definition?.life ?? (item.rarity === "Unique" ? uniqueBaseStats(definition).life : undefined);
    item.base.forEach(mod => { if (mod.key === "life" && !mod.twisted && Number.isFinite(baseLife)) mod.value = scaleBaseStat("life", baseLife, item.itemLevel) });
    // Armour and shield bases no longer have Life.
    if (definition && item.rarity !== "Unique" && !Number.isFinite(baseLife)) item.base = item.base.filter(mod => mod.key !== "life" || mod.twisted);
    item.mods.forEach(mod => { if (mod.key === "life" && tierOrder.includes(mod.tier) && Number.isFinite(mod.quality) && Number.isFinite(mod.level)) mod.value = affixValue("life", mod.quality, mod.level, mod.tier, mod.craftScale || 1) });
    return item
}

// Works out the level an item dropped at from its base Life (items this old grew Life 3 per level), its affix
// levels, or falls back to the given level.
function estimateItemLevel(item, definition, fallbackLevel) {
    const life = item.base.find(mod => mod.key === "life");
    if (life && definition.life) return clamp(Math.round((life.value - definition.life) / 3), 1, MAX_LEVEL);
    const affixLevels = item.mods.map(mod => mod.level).filter(Number.isFinite);
    return clamp(affixLevels.length ? Math.max(...affixLevels) : fallbackLevel, 1, MAX_LEVEL)
}

// Raise Army's saved choices; each type's stashed Core Rune (and offer) is kept only if it's from that type's pool.
function normalizeMinions(saved) {
    const army = defaultMinions();
    if (!saved || typeof saved !== "object") return army;
    if (minionTypes[saved.type]) army.type = saved.type;
    if (MINION_ELEMENTS.includes(saved.element)) army.element = saved.element;
    army.count = clamp(Math.floor(toNumber(saved.count, army.count)), 1, 1000);
    Object.entries(saved.cores && typeof saved.cores === "object" ? saved.cores : {}).forEach(([type, core]) => {
        const keys = minionTypes[type] ? coreRuneKeys(ARMY_POOLS[type]) : [];
        if (!keys.length || !core) return;
        army.cores[type] = { rune: keys.includes(core.rune) ? core.rune : null, offer: Array.isArray(core.offer) && core.offer.length && core.offer.every(key => keys.includes(key)) ? core.offer.slice(0, RUNE_OFFERS) : null, choice: core.choice === true }
    });
    return army
}

// Turns any saved state (old or current format) into a complete, consistent state object.
// Throws if the save has no usable character.
function normalizeLoadedState(state) {
    const saved = state?.player;
    if (!saved || !classes[saved.classKey]) throw new Error("Save has no valid character");
    const savedSkill = skillRenames[saved.skill] || saved.skill,
        p = createDefaultPlayer(saved.classKey, skills[savedSkill] ? savedSkill : recommendedSkill[saved.classKey]),
        notes = [];
    p.saveId = saved.saveId;
    p.level = clamp(Math.floor(toNumber(saved.level, 1)), 1, MAX_LEVEL);
    p.xp = Math.max(0, toNumber(saved.xp, 0));
    p.xpNext = toNumber(saved.xpNext, getXpRequired(p.level));
    p.xpCurveVersion = saved.xpCurveVersion;
    migrateXpProgression(p);
    p.gold = Math.max(0, Math.floor(toNumber(saved.gold, 0)));
    Object.keys(p.currencies).forEach(key => p.currencies[key] = Math.max(0, Math.floor(toNumber(saved.currencies?.[key], 0))));
    p.relicShards = clamp(Math.floor(toNumber(saved.relicShards, 0)), 0, RELIC_SHARDS_PER_CASE - 1);
    Object.keys(treasureDefs).forEach(key => { const count = Math.floor(toNumber(saved.treasures?.[key], 0)); if (count > 0) p.treasures[key] = count });
    // Saves from before the 50-rank town are reset to rank 0 with every rank they bought refunded
    // (old ranks cost costStep × rank, and had no cap at first).
    let townRefund = 0;
    Object.keys(p.town).forEach(key => {
        const ranks = Math.max(0, Math.floor(toNumber(saved.town?.[key], 0)));
        if (saved.townVersion === TOWN_VERSION) { p.town[key] = Math.min(ranks, TOWN_RANK_CAP); return }
        townRefund += townUpgrades[key].costStep * ranks * (ranks + 1) / 2
    });
    if (townRefund) {
        p.gold += townRefund;
        notes.push(`The town has been rebuilt with ${TOWN_RANK_CAP} ranks per building: your upgrades were reset and ${townRefund} gold refunded.`)
    }
    Object.keys(p.orbsBought).forEach(key => p.orbsBought[key] = Math.max(0, Math.round(toNumber(saved.orbsBought?.[key], 0) * 1000) / 1000));
    p.zone = zoneRenames[saved.zone] || saved.zone;
    if (!zones[p.zone] || p.level < zones[p.zone].min) p.zone = "beach";
    // Campaign bosses slain. Characters from before they existed count every boss they have outlevelled as slain.
    p.gateBosses = Array.isArray(saved.gateBosses) ? saved.gateBosses.filter(key => gateBosses[key]) : Object.keys(gateBosses).filter(key => p.level >= gateBosses[key].level);
    // First-drop pop-ups already shown. Characters from before they existed count them all as seen.
    p.ui = saved.ui && typeof saved.ui === "object" && !Array.isArray(saved.ui) ? saved.ui : {};
    p.hints = saved.hints && typeof saved.hints === "object" && !Array.isArray(saved.hints) ? saved.hints : null; // null: legacyHints on first use
    if (typeof normalizeNpcHeard === "function") p.npcHeard = normalizeNpcHeard(saved.npcHeard); // Town NPC questions heard (npc-chat.js)
    if (saved.globes && typeof normalizeGlobePrefs === "function") p.globes = normalizeGlobePrefs(saved.globes); // the Character panel's popout (combat-globes.js)
    p.firstDrops = Object.fromEntries(Object.keys(FIRST_DROP_POPUPS).map(key => [key, saved.firstDrops ? Boolean(saved.firstDrops[key]) : true]));
    p.wellUsed = normalizeZoneFlags(saved.wellUsed, p.wellUsed);
    p.transitionRewards = normalizeZoneFlags(saved.transitionRewards, p.transitionRewards);
    p.skillSwaps = normalizeZoneFlags(saved.skillSwaps, p.skillSwaps);
    p.lootFilter = ["all", "magic", "rare", "unique"].includes(saved.lootFilter) ? saved.lootFilter : "all";
    // Saves from before per-character filters take the old shared filter.
    p.customFilter = normalizeLootFilter(saved.customFilter ?? readStoredJson(LOOT_FILTER_KEY));
    // saved.currencyFilter (the old "untick to leave a Mote on the ground" setting) is dropped: Motes are always picked up.
    p.hp = toNumber(saved.hp, null);
    p.mana = toNumber(saved.mana, null);
    p.attackMeter = Math.min(2 * ACTION_COST, Math.max(0, Math.round(toNumber(saved.attackMeter, 0))));
    p.combatActive = Boolean(saved.combatActive);

    // Passive points are always passivePointsAt(level); only ranks that are valid in this class's tree are kept,
    // so anything removed or no longer reachable is effectively refunded.
    // Passive points from Player Level (The Atanhoa's) on worn gear count too.
    const wornIds = new Set(Object.values(saved.equipped || {})),
        savedBonusLevels = (Array.isArray(saved.inventory) ? saved.inventory : []).filter(raw => wornIds.has(raw?.id)).flatMap(raw => Array.isArray(raw.mods) ? raw.mods : []).reduce((sum, mod) => sum + (mod?.chase && mod.key === "playerLevel" ? Math.max(0, toNumber(mod.value, 0)) : 0), 0);
    // A rebuilt tree (PASSIVE_TREE_VERSION) refunds every point and Mastery once, for free.
    const oldTree = saved.passiveVersion !== PASSIVE_TREE_VERSION;
    p.passiveVersion = PASSIVE_TREE_VERSION;
    p.passives = oldTree ? {} : sanitizePassiveAllocation(saved.passives, p.classKey, passivePointsAt(p.level, savedBonusLevels));
    const savedMasteryVersion = Number.isInteger(saved.masteryVersion) ? saved.masteryVersion : 0,
        swapped = Object.entries(MASTERY_SWAPS).filter(([version]) => +version > savedMasteryVersion).flatMap(([, keys]) => keys),
        masteries = Object.fromEntries(Object.entries(saved.masteries && typeof saved.masteries === "object" ? saved.masteries : {}).filter(([key]) => !swapped.includes(key)));
    p.masteryVersion = MASTERY_VERSION;
    p.masteries = oldTree ? {} : sanitizeMasteries(masteries, p.passives, p.classKey);
    const savedRanks = Object.values(saved.passives || {}).reduce((sum, rank) => sum + (rank === true ? 1 : Math.max(0, Math.floor(toNumber(rank, 0)))), 0),
        keptRanks = getPassivePointsSpent(p.passives);
    if (savedRanks > keptRanks) notes.push(savedRanks && !keptRanks ?
        `The passive tree has been rebuilt for Gravewake ${GAME_VERSION}: all your passive points have been refunded. Open the Passive Tree to spend them.` :
        `${savedRanks - keptRanks} passive point${savedRanks - keptRanks === 1 ? "" : "s"} refunded from nodes that no longer exist, or can't be reached.`);

    const seenIds = new Set();
    p.inventory = (Array.isArray(saved.inventory) ? saved.inventory : []).map(raw => normalizeItem(raw, p.level)).filter(item => item && !seenIds.has(item.id) && seenIds.add(item.id));
    const oldUniques = (Array.isArray(saved.inventory) ? saved.inventory : []).filter(raw => raw?.rarity === "Unique" && !uniqueDefs[raw.uniqueKey]).length;
    if (oldUniques) notes.push(`Uniques have been rebuilt from scratch: ${oldUniques} old unique item${oldUniques === 1 ? " was" : "s were"} removed.`);
    p.es = Math.max(0, toNumber(saved.es, 0));
    p.buffs = (Array.isArray(saved.buffs) ? saved.buffs : []).filter(buff => buff && typeof buff.key === "string" && toNumber(buff.remaining, 0) > 0).map(buff => ({ key: buff.key, remaining: Math.floor(toNumber(buff.remaining, 0)) }));
    Object.keys(p.equipped).forEach(slot => { const id = saved.equipped?.[slot]; if (seenIds.has(id)) p.equipped[slot] = id });
    p.maps = (Array.isArray(saved.maps) ? saved.maps : []).map(normalizeMapItem).filter(item => item && !seenIds.has(item.id) && seenIds.add(item.id));
    // The old per-character Hoard: its items wait here until migrateHoard moves them into the War Chest.
    const hoard = (Array.isArray(saved.hoard?.tabs) ? saved.hoard.tabs : []).flatMap(tab => Array.isArray(tab) ? tab : []).map(raw => normalizeItem(raw, p.level)).filter(item => item && !seenIds.has(item.id) && seenIds.add(item.id));
    if (hoard.length) p.hoard = hoard;
    p.deviceMapId = p.maps.some(item => item.id === saved.deviceMapId) ? saved.deviceMapId : null;
    p.labyrinth = normalizeLabyrinth(saved.labyrinth);
    // Motes come from first boss kills, so older saves with bosses down already have theirs to spend.
    // Brilliance Paths (version 3): older constellation saves are refunded in full and pick a Path.
    p.brilliancePath = saved.brillianceVersion === BRILLIANCE_VERSION && brilliancePaths[p.classKey]?.some(path => path.key === saved.brilliancePath) ? saved.brilliancePath : null;
    p.brilliance = sanitizeBrilliance(saved.brilliance, p.classKey, p.brilliancePath, p.labyrinth.bossesDefeated.length, saved.brillianceVersion);
    p.prestige = sanitizePrestige(saved.prestige, notes);
    const droppedMotes = Object.values(saved.brilliance || {}).reduce((sum, rank) => sum + Math.max(0, Math.floor(toNumber(rank, 0))), 0) - Object.values(p.brilliance).reduce((sum, rank) => sum + rank, 0);
    if (droppedMotes > 0) notes.push(saved.brillianceVersion !== BRILLIANCE_VERSION ? `Brilliance is now a Path tree: all ${droppedMotes} of your Brilliance Mote${droppedMotes === 1 ? " was" : "s were"} refunded. Open the Passive Tree to choose your Path.` : `${droppedMotes} Brilliance Mote${droppedMotes === 1 ? "" : "s"} refunded from nodes that can no longer be reached.`);
    // Runic Supports: older saves start empty, so every slot their Milestones opened offers a choice.
    p.minions = normalizeMinions(saved.minions);
    p.runes = sanitizeRunes(saved.runes, coreSkillKey(p.skill, p.minions));
    p.mapRun = normalizeSavedRun(saved.mapRun);
    normalizeTomeState(p, saved);
    const juiceRefund = [...(Array.isArray(saved.maps) ? saved.maps : []), saved.mapRun].reduce((sum, map) => sum + (RETIRED_JUICE_GOLD[map?.juice] || 0), 0);
    if (juiceRefund) {
        p.gold += juiceRefund;
        notes.push(`Carlisle and Genevieve have left the Labyrinth (Labyrinth Tomes replace Map Juicing): their enchantments are gone and ${juiceRefund.toLocaleString()} gold was refunded.`)
    }
    p.depths = normalizeDepths(saved.depths);
    p.autoRunMaps = Boolean(saved.autoRunMaps) && !p.prestige.regrown; // a regrown Prestige board pauses Auto-Run until the points are spent
    delete p.prestige.regrown;
    p.tomeAutoFill = Boolean(saved.tomeAutoFill);
    p.aura = Object.hasOwn(auras, saved.aura) ? saved.aura : null;
    p.aura2 = Object.hasOwn(auras, saved.aura2) && saved.aura2 !== p.aura ? saved.aura2 : null; // Choir-Bound Pendant's socket
    // Killing Blow Summary: the last death until it is dismissed, and where its window sits.
    p.deathRecap = sanitizeDeathRecap(saved.deathRecap);
    if (saved.recapWindow && typeof saved.recapWindow === "object") p.recapWindow = { x: Number.isFinite(saved.recapWindow.x) ? saved.recapWindow.x : null, y: Number.isFinite(saved.recapWindow.y) ? saved.recapWindow.y : null, pinned: saved.recapWindow.pinned === true };
    p.infiniteKills = Math.max(0, Math.round(toNumber(saved.infiniteKills, 0) * 2) / 2); // Mindscape packs count 1.5
    p.infiniteHold = Number.isInteger(saved.infiniteHold) && saved.infiniteHold >= 0 ? saved.infiniteHold : null; // null: run at your peak
    // Per-character counters kept by a unique's key (Laak's Fists: Rare packs slain), shared by every copy of it.
    p.uniqueCounters = Object.fromEntries(Object.entries(saved.uniqueCounters && typeof saved.uniqueCounters === "object" ? saved.uniqueCounters : {}).map(([key, count]) => [key, Math.max(0, Math.floor(toNumber(count, 0)))]));
    p.lifetime = normalizeLifetime(saved.lifetime);
    p.progressLog = normalizeProgressLog(saved.progressLog); // older saves start an empty log (js/progress-log.js)
    p.expeditionMode = saved.expeditionMode === "labyrinth" ? "labyrinth" : "zones";
    // Rajan's stock: kept as saved (repriced if it predates VENDOR_PRICE_VERSION); a stale key just restocks him the next time the Vendor opens.
    p.vendor = {
        key: Number.isFinite(saved.vendor?.key) ? saved.vendor.key : null,
        stock: (Array.isArray(saved.vendor?.stock) ? saved.vendor.stock : []).map(offer => {
            const item = normalizeItem(offer?.item, p.level), price = toNumber(offer?.price, 0);
            return { item, price: Math.round(saved.vendor.priceVersion === VENDOR_PRICE_VERSION || !item ? price : vendorRepriced(item) ?? price) }
        }).filter(offer => offer.item && offer.price > 0 && !seenIds.has(offer.item.id) && seenIds.add(offer.item.id)),
        priceVersion: VENDOR_PRICE_VERSION
    };
    // The Roamer: maps until they next appear, and an offer still waiting for your choice.
    p.roamer = {
        mapsLeft: clamp(Math.floor(toNumber(saved.roamer?.mapsLeft, roll(...ROAMER_MAPS))), 1, ROAMER_MAPS[1]),
        offer: (Array.isArray(saved.roamer?.offer) ? saved.roamer.offer : []).map(raw => normalizeItem(raw, p.level)).filter(item => item?.rarity === "Unique" && !seenIds.has(item.id) && seenIds.add(item.id))
    };

    const savedQueue = Array.isArray(state.lootQueue) ? state.lootQueue : state.pendingLoot ? [state.pendingLoot] : [],
        queue = savedQueue.map(raw => normalizeItem(raw, p.level)).filter(item => item && !seenIds.has(item.id) && seenIds.add(item.id)),
        highestId = Math.max(0, ...seenIds);

    let savedEnemy = state.enemy && typeof state.enemy === "object" ? { ...state.enemy } : null;
    if (savedEnemy) {
        savedEnemy.zoneKey = zoneRenames[savedEnemy.zoneKey] || savedEnemy.zoneKey;
        // A Training Grounds or campaign boss fight isn't resumed: you load in Town.
        if (savedEnemy.training || savedEnemy.gate) p.combatActive = false;
        const valid = !savedEnemy.training && !savedEnemy.gate && savedEnemy.zoneKey === p.zone && (!savedEnemy.mapEnemy || p.mapRun) && ["hp", "maxHp", "damage", "crit", "level"].every(key => Number.isFinite(Number(savedEnemy[key])));
        if (!valid) savedEnemy = null;
        else if (!damageTypes.includes(savedEnemy.damageType)) savedEnemy.damageType = enemyDamageType(savedEnemy.name);
        if (savedEnemy) {
            savedEnemy.status = savedEnemy.status && typeof savedEnemy.status === "object" ? savedEnemy.status : {};
            savedEnemy.dots = Array.isArray(savedEnemy.dots) ? savedEnemy.dots : []
        }
    }

    return {
        player: p,
        enemy: savedEnemy,
        itemId: Math.max(Math.floor(toNumber(state.itemId, 1)), highestId + 1),
        activeTab: ["town", "combat", "inventory", "passive"].includes(state.activeTab) ? state.activeTab : "town",
        lootQueue: queue,
        notes
    }
}

// Every storage key a save might live under (current prefix first).
const saveKeysFor = (saveId, mode = gameMode) => savePrefixesFor(mode).map(prefix => `${prefix}${saveId}`);

function readSaveRecord(saveId, mode = gameMode) {
    for (const key of saveKeysFor(saveId, mode)) {
        const raw = localStorage.getItem(key);
        if (raw) return JSON.parse(raw)
    }
    return null
}

// Deleted characters are remembered (saveId: when it was deleted), so Import Backup can't bring back a copy
// saved before the deletion: deleting and re-importing would otherwise roll a character back.
const DELETED_SAVES_KEY = "gravewake-deleted-saves";
const readDeletedSaves = () => { try { return JSON.parse(localStorage.getItem(DELETED_SAVES_KEY)) || {} } catch { return {} } };

function deleteSave(saveId, mode = gameMode) {
    saveKeysFor(saveId, mode).forEach(key => localStorage.removeItem(key));
    try { localStorage.setItem(DELETED_SAVES_KEY, JSON.stringify({ ...readDeletedSaves(), [saveId]: Date.now() })) } catch {}
}

function listSavedGames(mode = gameMode) {
    const saves = [];
    let keys = [];
    try {
        keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(key => key && savePrefixesFor(mode).some(prefix => key.startsWith(prefix)))
    } catch (error) {
        console.warn("Unable to read Gravewake saves.", error)
    }
    keys.forEach(key => {
        try {
            const record = JSON.parse(localStorage.getItem(key));
            if (record?.state?.player && record.saveId && !saves.some(entry => entry.saveId === record.saveId)) saves.push(record)
        } catch (error) {
            console.warn(`Skipping unreadable save ${key}.`, error)
        }
    });
    return saves.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt))
}

// Writes the character to storage (no render). True if it was saved.
function writeSave() {
    if (!player) return false;
    const saveId = player.saveId || `slot-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    player.saveId = saveId;
    const record = {
        format: SAVE_FORMAT,
        gameVersion: GAME_VERSION,
        saveId,
        savedAt: new Date().toISOString(),
        label: `${classTitle()} · Level ${player.level}`,
        state: (captureUiMemory(), { player, enemy, itemId, activeTab, lootQueue })
    };
    try {
        const [prefix, ...legacy] = savePrefixes();
        localStorage.setItem(`${prefix}${saveId}`, JSON.stringify(record));
        legacy.forEach(old => localStorage.removeItem(`${old}${saveId}`));
        lastSaveAt = Date.now();
        saveFailed = false;
        return true
    } catch (error) {
        if (!saveFailed) notice("Save failed: browser storage is unavailable or full.");
        saveFailed = true;
        return false
    }
}

// quiet: no "Game saved." line (used for automatic saves, e.g. after a War Chest move).
function saveGame(quiet = false) {
    if (writeSave() && !quiet) notice("Game saved.");
    renderAll()
}

// ----- Autosave (always on; there is no way to turn it off) -----
// Every player action, monster kill and death asks for one, and so does a minute without a save.
// Requests made together (one click, one combat tick) are written once, right after the code that made them,
// so an RNG result is on disk before the player could reload to undo it. Hiding or closing the tab saves at once.
let autosaveTimer = 0, lastSaveAt = 0, saveFailed = false;
const AUTOSAVE_IDLE_MS = 60000;

function requestAutosave() {
    if (!autosaveTimer) autosaveTimer = setTimeout(flushAutosave) // the save itself skips when no game is running
}

function flushAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = 0;
    writeSave()
}

// Another tab saved (or replaced) the character this tab is playing: this tab is now out of date,
// so it leaves for the main menu without saving rather than overwrite the newer save later.
function onSaveChangedElsewhere(event) {
    if (!player?.saveId || !saveKeysFor(player.saveId).includes(event.key)) return;
    leaveGame();
    window.alert("This character was opened or changed in another tab, so this tab has returned to the main menu.")
}

function openSaveLoadModal() {
    el("closeSaveLoadButton").textContent = player ? "Close" : "Return to Main Menu";
    saveModeFilter = null;
    renderSaveLoadList();
    setBackupStatus("");
    el("saveLoadModal").hidden = false
}

function closeSaveLoadModal() { el("saveLoadModal").hidden = true }

// Load Game lists the characters of every mode, newest first, each tagged with its mode; with characters in 2+ modes, a drop down shows one mode (or All Modes),
// opening on the mode of the last played character.
let saveModeFilter = null;
function renderSaveLoadList() {
    const allSaves = Object.keys(GAME_MODES).flatMap(mode => listSavedGames(mode).map(record => ({ ...record, mode }))).sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt)),
        modes = Object.keys(GAME_MODES).filter(mode => allSaves.some(record => record.mode === mode));
    if (saveModeFilter !== "all" && !modes.includes(saveModeFilter)) saveModeFilter = allSaves[0]?.mode;
    const saves = modes.length < 2 || saveModeFilter === "all" ? allSaves : allSaves.filter(record => record.mode === saveModeFilter);
    el("saveModeButton").textContent = saveModeFilter === "all" ? "All Modes" : GAME_MODES[saveModeFilter]?.name || "";
    el("saveModeButton").closest(".save-mode-menu").hidden = modes.length < 2;
    el("saveModeList").innerHTML = ["all", ...modes].map(mode => `<button data-save-mode-pick="${mode}"${mode === saveModeFilter ? ' class="active"' : ""}>${mode === "all" ? "All Modes" : GAME_MODES[mode].name}</button>`).join("");
    el("saveLoadList").innerHTML = saves.length ? saves.map(record => {
        const savedPlayer = record.state.player,
            savedZone = zoneRenames[savedPlayer.zone] || savedPlayer.zone,
            zoneName = zones[savedZone]?.name || savedZone,
            savedAt = new Date(record.savedAt).toLocaleString(),
            infiniteRank = Math.floor((Number(savedPlayer.infiniteKills) || 0) / INFINITE_KILLS_PER_RANK),
            skillName = (skills[skillRenames[savedPlayer.skill] || savedPlayer.skill] || skills[recommendedSkill[savedPlayer.classKey]])?.name || classes[savedPlayer.classKey]?.name || "Unknown skill";
        return `<article class="save-card"><div><strong>${escapeHtml(record.label)}${infiniteRank > 0 ? ` · Ruin ${infiniteRank}` : ""}</strong><small>${GAME_MODES[record.mode].name} · ${escapeHtml(skillName)} · ${escapeHtml(zoneName)} · ${escapeHtml(savedAt)}</small></div><div class="save-actions"><button data-save-load="${escapeHtml(record.saveId)}" data-save-mode="${record.mode}">Load</button><button data-save-delete="${escapeHtml(record.saveId)}" data-save-mode="${record.mode}">Delete</button></div></article>`
    }).join("") : `<p class="tiny">No Gravewake saves are available in this browser.</p>`
}

// Loading a character switches the game to that character's mode.
function loadGameFromStorage(saveId, mode = gameMode) {
    if (player) flushAutosave(); // what this character just did can't be undone by loading its own save
    // Keep the current game so a bad save can't leave things half-loaded.
    const previous = { player, enemy, itemId, activeTab, lootQueue }, previousMode = gameMode;
    try {
        gameMode = mode;
        const record = readSaveRecord(saveId);
        if (!record) throw new Error("Save not found");
        const state = normalizeLoadedState(record.state);
        ({ player, enemy, itemId, activeTab, lootQueue } = state);
        player.saveId = record.saveId;
        resetWarbandCache();
        validateEquipment().forEach(name => state.notes.push(`${name} was unequipped (it no longer fits that slot).`));
        player.hp = clamp(player.hp ?? getMaxHp(), 1, getMaxHp());
        player.mana = clamp(player.mana ?? getMaxMana(), 0, getMaxMana());
        player.es = clamp(player.es ?? getMaxEs(), 0, getMaxEs());
        if (lootQueue.length) player.combatActive = false;
        selectedClass = player.classKey;
        selectedSkill = player.skill;
        state.notes.forEach(note => notice(note));
        migrateHoard();
        writeSave(); // claims the character, so another tab still playing it stands down
        showStartPanel(null);
        el("game").hidden = false;
        if (!loopId) loopId = setInterval(heartbeat, 500);
        resumeCompany();
        closeSaveLoadModal();
        restoreUiMemory();
        showTab(activeTab);
        renderAll();
        updateLootModal();
        updateRoamerModal();
        clearRecapHits();
        showDeathRecap() // an undismissed Killing Blow Summary comes back; another character's closes
    } catch (error) {
        console.warn("Failed to load save.", error);
        ({ player, enemy, itemId, activeTab, lootQueue } = previous);
        gameMode = previousMode;
        if (player) {
            notice("That save could not be loaded.");
            renderAll()
        } else window.alert("That save could not be loaded.");
        renderSaveLoadList()
    }
}

// ----- Backups (Export / Import in the Load Game window) -----
// A backup file holds every "gravewake-" entry in browser storage exactly as stored: all saves,
// the War Chest and anything later versions add, so nothing needs updating when new data appears.
// Import: a save is added if it's missing, or replaces the one here if the backup's copy is newer.
// A character deleted here (or in the backup's browser) only comes back from a copy saved after the deletion.
// The War Chest is replaced only after a confirm (the current one is kept as its backup copy).
// Saved loot filters are merged: the backup's filters are added unless one with that name is already here.
// Other entries are only added when missing.
const BACKUP_KIND = "gravewake-backup",
    BACKUP_FORMAT = 1,
    STORAGE_PREFIX = "gravewake-",
    // When this browser last exported a backup. Written before the export, so the file carries its own date
    // (Import only adds it where missing, so a new browser starts from the file's date).
    LAST_BACKUP_KEY = "gravewake-last-backup",
    BACKUP_REMIND_MS = 3 * 864e5;

function exportBackup() {
    let entries = {};
    try { localStorage.setItem(LAST_BACKUP_KEY, String(Date.now())) } catch {}
    try {
        entries = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(key => key?.startsWith(STORAGE_PREFIX)).map(key => [key, localStorage.getItem(key)]))
    } catch {
        return setBackupStatus("Browser storage is unavailable, so there's nothing to export.", true)
    }
    const saves = Object.keys(entries).filter(isSaveKey).length,
        backup = { kind: BACKUP_KIND, format: BACKUP_FORMAT, gameVersion: GAME_VERSION, exportedAt: new Date().toISOString(), entries };
    downloadJson(`gravewake-backup-${new Date().toISOString().slice(0, 10)}.json`, backup);
    setBackupStatus(`Exported ${saves} character${saves === 1 ? "" : "s"}${Object.keys(entries).some(isWarbandKey) ? " and your War Chest" : ""}. Keep the file somewhere safe.`);
    renderBackupReminder()
}

// Main menu: a reminder to export, shown while a character has been played since the last backup and that backup
// is over BACKUP_REMIND_MS old (or there never was one). Browser storage can be lost, a backup file can't.
function renderBackupReminder() {
    let last = 0, newest = 0;
    try { last = Number(localStorage.getItem(LAST_BACKUP_KEY)) || 0 } catch {}
    Object.keys(GAME_MODES).forEach(mode => listSavedGames(mode).forEach(record => newest = Math.max(newest, new Date(record.savedAt).getTime() || 0)));
    const due = newest > last && Date.now() - last > BACKUP_REMIND_MS, days = Math.floor((Date.now() - last) / 864e5);
    el("backupReminder").hidden = !due;
    if (due) el("backupReminderText").textContent = `Your characters are kept only in this browser, which can lose them. Last backup: ${last ? `${days} days ago` : "never"}.`
}

function downloadJson(fileName, data) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })),
        link = Object.assign(document.createElement("a"), { href: url, download: fileName });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const isSaveKey = key => Object.keys(GAME_MODES).flatMap(savePrefixesFor).some(prefix => key.startsWith(prefix));
const isWarbandKey = key => Object.keys(GAME_MODES).some(mode => key === warbandKey("", mode));

function setBackupStatus(text, danger = false) {
    const status = el("backupStatus");
    status.textContent = text;
    status.classList.toggle("backup-error", danger)
}

function warbandItemCount(text) {
    const record = parseWarbandRecord(text);
    const count = value => Array.isArray(value) ? value.reduce((sum, entry) => sum + (Array.isArray(entry) ? entry.length : 1), 0) : 0;
    return record ? ["gear", "maps", "tabs", "mapTabs", "uniques", "removeOnly"].reduce((sum, key) => sum + count(record[key]), 0) : 0
}

async function importBackup(text) {
    let backup;
    try { backup = JSON.parse(text) } catch {}
    if (backup?.kind !== BACKUP_KIND || !backup.entries || typeof backup.entries !== "object") return setBackupStatus("That file isn't a Gravewake backup.", true);
    const entries = Object.entries(backup.entries).filter(([key, value]) => key.startsWith(STORAGE_PREFIX) && typeof value === "string"),
        savedAt = value => { try { return new Date(JSON.parse(value).savedAt).getTime() || 0 } catch { return 0 } },
        replacedIds = [], keepChests = new Set();
    // A backup's War Chest replaces yours only if you say so (asked before anything is written).
    for (const [key, value] of entries) {
        if (!isWarbandKey(key)) continue;
        let current = null;
        try { current = localStorage.getItem(key) } catch {}
        const have = warbandItemCount(current), theirs = warbandItemCount(value);
        if (current && current !== value && have && !(await confirmPopup({ title: "Replace your War Chest?", text: `Yours holds ${have} item${have === 1 ? "" : "s"}; the backup's holds ${theirs}.`, ok: "Replace", danger: true }))) keepChests.add(key)
    }
    let added = 0, updated = 0, filtersAdded = 0, warbandRestored = false, refused = 0, deleted;
    try {
        // Deletions from both copies count (latest time per character), before any save is checked against them.
        const theirDeleted = (() => { try { return JSON.parse(backup.entries[DELETED_SAVES_KEY]) || {} } catch { return {} } })();
        deleted = readDeletedSaves();
        Object.entries(theirDeleted).forEach(([id, at]) => { if (Number(at) > (deleted[id] || 0)) deleted[id] = Number(at) });
        if (Object.keys(deleted).length) localStorage.setItem(DELETED_SAVES_KEY, JSON.stringify(deleted));
        entries.forEach(([key, value]) => {
            const current = localStorage.getItem(key);
            if (current === value || key === DELETED_SAVES_KEY) return;
            if (isWarbandKey(key)) {
                if (keepChests.has(key)) return;
                if (current) localStorage.setItem(`${key}-backup`, current);
                localStorage.setItem(key, value);
                warbandRestored = true;
                return
            }
            if (isSaveKey(key)) {
                if (current && savedAt(value) <= savedAt(current)) return;
                let id;
                try { id = JSON.parse(value).saveId } catch {}
                if (deleted[id] && savedAt(value) <= deleted[id]) { refused++; return }
                localStorage.setItem(key, value);
                current ? updated++ : added++;
                try { replacedIds.push(JSON.parse(value).saveId) } catch {}
                return
            }
            // Saved filters: add the backup's filters whose names aren't here yet.
            if (key === FILTER_PROFILES_KEY) {
                let have = {}, theirs = {};
                try { have = JSON.parse(current) || {} } catch {}
                try { theirs = JSON.parse(value) || {} } catch {}
                const fresh = Object.keys(theirs).filter(name => !(name in have));
                if (fresh.length) localStorage.setItem(key, JSON.stringify({ ...have, ...Object.fromEntries(fresh.map(name => [name, theirs[name]])) }));
                filtersAdded += fresh.length;
                return
            }
            // The Codex: keep everything either copy has discovered.
            if (key === CODEX_KEY) { localStorage.setItem(key, mergeCodex(current, value)); return }
            // Unique maps completed and Labyrinth bosses beaten (Labyrinth memory): keep everything either copy has done.
            if (key === UNIQUE_MAPS_DONE_KEY || key === LAB_BOSSES_BEATEN_KEY) { try{ localStorage.setItem(key, JSON.stringify([...new Set([...(JSON.parse(current) || []), ...JSON.parse(value)])])) } catch {} return }
            if (current === null) localStorage.setItem(key, value)
        })
    } catch {
        return setBackupStatus("Import stopped: browser storage is unavailable or full.", true)
    }
    resetWarbandCache();
    uniquesSeen = null; // re-read: the backup may have added found uniques
    codexState = null;
    renderSaveLoadList();
    // The character you're playing was replaced by a newer copy: load that, so it isn't saved over.
    if (player && replacedIds.includes(player.saveId)) loadGameFromStorage(player.saveId);
    else if (player) renderAll();
    const parts = [added && `${added} character${added === 1 ? "" : "s"} added`, updated && `${updated} updated to the backup's newer copy`, filtersAdded && `${filtersAdded} saved filter${filtersAdded === 1 ? "" : "s"} added`, warbandRestored && "War Chest restored", refused && `${refused} deleted character${refused === 1 ? "" : "s"} not restored (the backup's copy is older than the deletion)`].filter(Boolean);
    setBackupStatus(parts.length ? `Imported: ${parts.join(", ")}.` : "Nothing to import: everything in that backup is already here (or older).")
}

