// ----- The War Chest (the stash) -----
// One stash shared by every character and save of a game mode in this browser. Its tabs:
// - base tabs of CHEST_TAB_SIZE gear: Tab 1 is free, Tabs 2-5 cost CHEST_TAB_COSTS;
// - map tabs of CHEST_TAB_SIZE maps and Boss Keys, shown one tier (or the Unique maps) at a time: Maps 1 is
//   free, Maps 2-3 cost CHEST_MAP_TAB_COSTS;
// - Gold: a purse any character can put gold into or take it out of (setChestGold);
// - Uniques (gear only, no limit, shown one slot at a time), Tomes and Treasures (counts by kind, no limit);
// - Remove-only: what didn't fit when the old per-character Hoard moved in. It shows only while it holds something.
// Bought tabs belong to the War Chest, so every character shares them.
// It lives under its own storage key, apart from the saves and with no version in the key, so new
// characters, deleted saves and game updates never touch it. Robustness rules:
// - Every move re-reads storage first and writes it back straight away (then quick-saves the
//   character), so two open browser tabs can never take out the same item twice.
// - Stored items are written back exactly as stored unless they are moved, so an older game version
//   can't strip fields a newer version added. Entries this version can't read stay in storage
//   untouched (they still use a slot) and come back once a version that understands them loads.
// - Items keep a stable `wbUid`; their `id` is handed out from this save's itemId when read, so it
//   never clashes with the character's own items.
// - The previous good copy is kept under warbandKey("-backup"). If the main copy is ever unreadable,
//   the backup is used and the broken text is kept under warbandKey("-unreadable"), never overwritten blind.
// Format 1 (the Warband Hoard: one gear tab and one map tab) is read as Tab 1 and Maps 1.
// Each game mode has its own War Chest: Standard's keys are unchanged, other modes add "<mode>-".
const warbandKey = (suffix = "", mode = gameMode) => `gravewake-${mode === "standard" ? "" : `${mode}-`}warband-hoard${suffix}`;
const WARBAND_FORMAT = 2,
    CHEST_TAB_SIZE = 100,
    CHEST_TAB_COSTS = [0, 50000, 100000, 250000, 500000],
    CHEST_MAP_TAB_COSTS = [0, 50000, 100000],
    // The Unique tab's slot buttons: slot, icon (icons/NAME.png) and name.
    CHEST_UNIQUE_SLOTS = [["weapon", "sword", "Weapons"], ["offhand", "shield", "Off Hands"], ["armor", "armour", "Body Armours"], ["helmet", "helmet", "Helmets"], ["gloves", "gloves", "Gloves"],
        ["boots", "boots", "Boots"], ["belt", "belt", "Belts"], ["ring", "ring", "Rings"], ["amulet", "amulet", "Amulets"], ["heirloom", "jewel", "Heirlooms"]];
let warband = null; // last read: { record, tabs, mapTabs: [[{ raw, item }]], uniques, removeOnly: [...], tomes, treasures, error }; item is null if unreadable
const warbandIds = new Map(); // wbUid → id given out this session (cleared when a save loads)
// The window: which tab ("tab0"-"tab4", "map0"-"map2", "uniques", "tomes", "treasures", "removeOnly"), the map
// tab's tier (1-10, or "unique"), the Unique tab's slot, and the search text.
let chestTab = "tab0", chestMapTier = 1, chestUniqueSlot = "weapon", chestQuery = "";

const newWarbandUid = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

function readWarbandText(key) {
    try { return localStorage.getItem(key) } catch { return undefined } // undefined: storage unavailable
}

function parseWarbandRecord(text) {
    try {
        const record = JSON.parse(text);
        return record && typeof record === "object" && !Array.isArray(record) ? record : null
    } catch { return null }
}

// Reads the War Chest from storage into `warband` and returns it.
function refreshWarband() {
    const usedIds = new Set(),
        empty = { format: WARBAND_FORMAT, tabs: [[]], mapTabs: [[]] };
    let text = readWarbandText(warbandKey()),
        record = text === null ? empty : parseWarbandRecord(text),
        error = text === undefined ? "Browser storage is unavailable, so the War Chest can't be used." : "";
    if (text && !record) {
        // Corrupted main copy: fall back to the backup and keep the broken text for recovery.
        const backup = parseWarbandRecord(readWarbandText(warbandKey("-backup")));
        try { if (readWarbandText(warbandKey("-unreadable")) === null) localStorage.setItem(warbandKey("-unreadable"), text) } catch {}
        record = backup;
        if (!record) error = "The War Chest couldn't be read, so it's locked to keep it safe.";
    }
    const list = value => Array.isArray(value) ? value : [],
        tabList = (key, old) => { const tabs = Array.isArray(record?.[key]) ? record[key].map(list) : [list(record?.[old])]; return tabs.length ? tabs : [[]] },
        counts = value => Object.fromEntries(Object.entries(value && typeof value === "object" ? value : {}).map(([key, n]) => [key, Math.floor(toNumber(n, 0))]).filter(([, n]) => n > 0)),
        entries = raws => raws.map(raw => {
            if (raw && typeof raw === "object" && typeof raw.wbUid !== "string") raw.wbUid = newWarbandUid();
            const copy = raw && typeof raw === "object" && Number.isFinite(Number(raw.id)) ? JSON.parse(JSON.stringify(raw)) : null,
                item = copy && (isMapItem(copy) ? normalizeMapItem(copy) : normalizeItem(copy, toNumber(copy.itemLevel, 1)));
            if (item) {
                let id = warbandIds.get(raw.wbUid);
                if (id === undefined || usedIds.has(id) || getItem(id)) id = itemId++;
                warbandIds.set(raw.wbUid, id);
                usedIds.add(id);
                item.id = id;
                item.wbUid = raw.wbUid
            }
            return { raw, item }
        });
    warband = {
        record: record || empty,
        tabs: tabList("tabs", "gear").map(entries),
        mapTabs: tabList("mapTabs", "maps").map(entries),
        uniques: entries(list(record?.uniques)),
        removeOnly: entries(list(record?.removeOnly)),
        tomes: counts(record?.tomes),
        treasures: counts(record?.treasures),
        gold: Math.max(0, Math.floor(toNumber(record?.gold, 0))),
        error,
        locked: Boolean(error)
    };
    return warband
}

// War Chest item ids come from the current save's itemId, so they're re-issued when a save loads.
function resetWarbandCache() {
    warband = null;
    warbandIds.clear()
}

const warbandState = () => warband || refreshWarband();
// A tab's entry list by its key ("tab1", "map0", "uniques", "removeOnly").
const chestList = (state, where) => where.startsWith("tab") ? state.tabs[where.slice(3)] : where.startsWith("map") ? state.mapTabs[where.slice(3)] : state[where];
const chestWheres = state => [...state.tabs.map((_, i) => `tab${i}`), ...state.mapTabs.map((_, i) => `map${i}`), "uniques", "removeOnly"];
const chestEntries = state => chestWheres(state).flatMap(where => chestList(state, where));
const chestItems = (state, where) => chestList(state, where).map(entry => entry.item).filter(Boolean);
const chestMaps = () => warbandState().mapTabs.flat().map(entry => entry.item).filter(Boolean);
const warbandEntryById = id => warband && chestEntries(warband).find(entry => entry.item?.id === id);
const isInWarband = item => Boolean(item?.wbUid) && Boolean(warbandEntryById(item.id));
const chestRoom = (state, where) => where === "uniques" ? Infinity : where === "removeOnly" ? 0 : CHEST_TAB_SIZE - chestList(state, where).length;
const isChestUnique = item => item.rarity === "Unique" && !isMapItem(item);

// Whether a tab takes this item: base tabs take gear, map tabs take maps and Boss Keys, Uniques take Unique gear.
function chestAccepts(where, item) {
    if (!item || where === "removeOnly" || where === "tomes" || where === "treasures") return false;
    if (where.startsWith("map")) return isMapItem(item);
    return !isMapItem(item) && (where !== "uniques" || isChestUnique(item))
}

// Where an item goes when it's sent to the War Chest without picking a tab: Unique gear to Uniques,
// the rest to the first base or map tab with room. Null when there's no room.
function chestSpotFor(state, item) {
    if (isChestUnique(item)) return "uniques";
    const map = isMapItem(item), index = (map ? state.mapTabs : state.tabs).findIndex(tab => tab.length < CHEST_TAB_SIZE);
    return index < 0 ? null : `${map ? "map" : "tab"}${index}`
}

const chestPut = (state, where, item) => chestList(state, where).push({ raw: { ...JSON.parse(JSON.stringify(item)), wbUid: newWarbandUid() }, item: null });

// Writes `state` back to storage, keeping fields a newer version may have added. False if it failed.
function writeWarband(state) {
    const previous = readWarbandText(warbandKey()),
        raws = list => list.map(entry => entry.raw),
        { gear, maps, ...kept } = state.record, // format 1's lists live on as tabs[0] and mapTabs[0]
        record = {
            ...kept,
            format: Math.max(WARBAND_FORMAT, Math.floor(toNumber(state.record.format, WARBAND_FORMAT))),
            gameVersion: GAME_VERSION,
            savedAt: new Date().toISOString(),
            tabs: state.tabs.map(raws),
            mapTabs: state.mapTabs.map(raws),
            uniques: raws(state.uniques),
            removeOnly: raws(state.removeOnly),
            tomes: state.tomes,
            treasures: state.treasures,
            gold: state.gold
        };
    try {
        if (previous && parseWarbandRecord(previous)) {
            try { localStorage.setItem(warbandKey("-backup"), previous) } catch {}
        }
        localStorage.setItem(warbandKey(), JSON.stringify(record));
        return true
    } catch {
        return false
    }
}

// Re-reads storage before a move. Returns the fresh state, or null (with a notice) if it can't be used.
function freshWarband() {
    const state = refreshWarband();
    if (state.locked) {
        notice(state.error);
        renderAll();
        return null
    }
    return state
}

// Writes a move. If it fails nothing has moved: the notice says so and the War Chest is read again.
function saveChest(state) {
    if (writeWarband(state)) return true;
    notice("The War Chest couldn't be saved: browser storage is unavailable or full. Nothing was moved.");
    refreshWarband();
    renderAll();
    return false
}

// The old per-character Hoard (player.hoard) moves into the War Chest when its save loads: Uniques to the
// Unique tab, the rest to the first base tab with room, anything left over to Remove-only. If the War Chest
// can't be written, the items stay in the save and it tries again next load.
function migrateHoard() {
    const items = player.hoard || [];
    if (!items.length) return delete player.hoard;
    const state = refreshWarband();
    if (state.locked) return;
    items.forEach(item => chestPut(state, chestSpotFor(state, item) || "removeOnly", item));
    if (!writeWarband(state)) return refreshWarband();
    delete player.hoard;
    refreshWarband();
    notice(`Your Hoard is now the War Chest, shared by all your characters: its ${items.length} item${items.length === 1 ? " has" : "s have"} moved in${state.removeOnly.length ? `. What didn't fit is in its Remove-only tab` : ""}.`)
}

function buyChestTab(map) {
    const state = freshWarband();
    if (!state) return;
    const tabs = map ? state.mapTabs : state.tabs,
        cost = (map ? CHEST_MAP_TAB_COSTS : CHEST_TAB_COSTS)[tabs.length];
    if (cost === undefined) return;
    if (player.gold < cost) {
        notice(`You need ${(cost - player.gold).toLocaleString()} more gold for another ${map ? "map " : ""}tab.`);
        return renderAll()
    }
    if (!confirmTwice(`chest-buy-${map}`)) return;
    tabs.push([]);
    if (!saveChest(state)) return;
    spendGold(cost);
    chestTab = `${map ? "map" : "tab"}${tabs.length - 1}`;
    refreshWarband();
    saveGame(true)
}

// Shows a tab's item in the window: a map tab switches to its tier, the Unique tab to its slot.
function chestShowItem(item) {
    if (isMapItem(item)) chestMapTier = item.uniqueMapKey ? "unique" : item.mindscape ? "mindscape" : item.mapTier;
    else if (chestTab === "uniques") chestUniqueSlot = item.slot
}

// Inventory (or the Map Stash, on a map tab) → the tab shown.
function depositItem(id) {
    const map = chestTab.startsWith("map"),
        item = (map ? player.maps : player.inventory).find(entry => entry.id === id);
    if (!item || equippedSlotForItem(item)) return;
    if (!chestAccepts(chestTab, item)) {
        notice(chestTab === "uniques" ? "Only Unique gear goes in the Unique tab." : chestTab === "removeOnly" ? "Nothing can be put in the Remove-only tab." : "That doesn't go in this tab.");
        return renderAll()
    }
    const state = freshWarband();
    if (!state) return;
    if (chestRoom(state, chestTab) <= 0) {
        notice(`${chestTabName(chestTab)} is full (${CHEST_TAB_SIZE}).`);
        return renderAll()
    }
    chestPut(state, chestTab, item);
    if (!saveChest(state)) return;
    if (map) {
        player.maps = player.maps.filter(entry => entry !== item);
        if (player.deviceMapId === id) player.deviceMapId = null
    } else player.inventory = player.inventory.filter(entry => entry !== item);
    chestShowItem(item);
    refreshWarband();
    saveGame(true)
}

// A dropped Unique map that doesn't fit the full Map Stash → the first map tab with room (receiveMap).
// True if it was stored; false when locked or full, or if saving fails.
function stashMapInWarband(item) {
    const state = refreshWarband(),
        where = !state.locked && chestSpotFor(state, item);
    if (!where) return false;
    chestPut(state, where, item);
    const saved = writeWarband(state);
    refreshWarband();
    return saved
}

// War Chest → Inventory, or → Map Stash for maps and Boss Keys.
function withdrawItem(id) {
    const uid = warbandEntryById(id)?.raw.wbUid,
        state = uid && freshWarband();
    if (!state) return;
    const tab = chestWheres(state).map(where => chestList(state, where)).find(list => list.some(entry => entry.raw.wbUid === uid)),
        entry = tab?.find(candidate => candidate.raw.wbUid === uid);
    if (!entry?.item) {
        notice("That item has already left the War Chest.");
        return renderAll()
    }
    const item = entry.item, map = isMapItem(item);
    if (map ? !item.bossKey && mapStashCount() >= MAP_STASH_LIMIT : packCount() >= INVENTORY_LIMIT) {
        notice(map ? `Your Map Stash is full (${MAP_STASH_LIMIT}).` : "Your Inventory is full.");
        return renderAll()
    }
    tab.splice(tab.indexOf(entry), 1);
    if (!saveChest(state)) return;
    delete item.wbUid;
    warbandIds.delete(uid);
    (map ? player.maps : player.inventory).push(item);
    refreshWarband();
    saveGame(true)
}

// Tomes and Treasures are counts (Tomes count uses). A click moves one (one Tome: its part-used one first);
// Shift-click moves all of that kind, as Shift means "more of it" everywhere.
function moveChestCount(kind, key, toChest, one) {
    const state = freshWarband();
    if (!state) return;
    const chestHas = state[kind][key] || 0, playerHas = player[kind][key] || 0, have = toChest ? playerHas : chestHas,
        n = one ? Math.min(have, kind === "tomes" ? have % TOME_USES || TOME_USES : 1) : have,
        set = (counts, value) => { if (value > 0) counts[key] = value; else delete counts[key] };
    if (!n) return renderAll();
    set(state[kind], chestHas + (toChest ? n : -n));
    if (!saveChest(state)) return;
    set(player[kind], playerHas + (toChest ? -n : n));
    refreshWarband();
    saveGame(true)
}

// War Chest Gold, like the Settlement's Town Reserves: the typed amount is what it should hold, and the
// difference moves from the character (as much as it has) or back to it.
function setChestGold() {
    const input = el("chestGoldInput"), typed = input.value.replace(/[^0-9]/g, "");
    input.value = "";
    if (!typed) return;
    const state = freshWarband();
    if (!state) return;
    const want = Number(typed), target = Math.min(want, state.gold + player.gold), change = target - state.gold;
    if (want > target) notice(`You have only ${player.gold.toLocaleString()} gold to add, so the War Chest holds ${target.toLocaleString()}.`);
    if (!change) return renderAll();
    state.gold = target;
    if (!saveChest(state)) return;
    if (change > 0) spendGold(change); else player.gold -= change;
    refreshWarband();
    saveGame(true)
}

function openHoard() {
    if (player.combatActive) return;
    refreshWarband();
    el("hoardModal").hidden = false;
    renderHoard()
}

function closeHoard() {
    el("hoardModal").hidden = true;
    hideItemTooltip(true)
}

// ----- Search: every tab at once -----
const chestItemText = item => itemSearchLines(item).join("\n");

// Matches: [{ where, item } or { where, key, name }], in tab order.
function chestMatches(state) {
    const re = searchRegex(chestQuery);
    if (!re) return [];
    const items = chestWheres(state).flatMap(where => chestItems(state, where).filter(item => re.test(chestItemText(item))).map(item => ({ where, item }))),
        counts = (kind, defs, name) => Object.keys(state[kind]).filter(key => defs[key] && re.test(name(key))).map(key => ({ where: kind, key, name: name(key) }));
    return [...items, ...counts("tomes", TOME_DEFS, key => TOME_DEFS[key].name), ...counts("treasures", treasureDefs, key => treasureDefs[key].name)]
}

// Opens the tab (and tier or slot) holding a search match and points at it.
let chestFoundId = null;
function chestJump(match) {
    chestTab = match.where;
    if (match.item) chestShowItem(match.item);
    el("chestSearch").blur();
    chestFoundId = match.item ? `item:${match.item.id}` : `${match.where}:${match.key}`;
    hideItemTooltip(true);
    renderHoard();
    const found = el("hoardGrid").querySelector(".search-found");
    found?.scrollIntoView({ block: "nearest" })
}

// ----- The window -----
const chestTabName = where => where.startsWith("tab") ? `Tab ${Number(where.slice(3)) + 1}` : where.startsWith("map") ? `Maps ${Number(where.slice(3)) + 1}` :
    { uniques: "Uniques", tomes: "Tomes", treasures: "Treasures", removeOnly: "Remove-only" }[where];
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

// A count tile (a Tome or Treasure kind): `data` is its data attributes, n the count shown.
const countTile = (name, n, data, title, extra = "") => `<button type="button" class="chest-count ${n ? "" : "empty"} ${extra}" ${data} data-tip="${escapeHtml(title)}"><span>${escapeHtml(name)}</span><b>${n ? formatCount(n) : ""}</b></button>`;

function renderHoard() {
    if (el("hoardModal").hidden) return;
    const state = warbandState();
    if (!chestWheres(state).includes(chestTab) && chestTab !== "tomes" && chestTab !== "treasures" || chestTab === "removeOnly" && !state.removeOnly.length) chestTab = "tab0";
    const matches = chestMatches(state),
        hits = where => matches.filter(match => match.where === where).length,
        tabButton = (where, label, title = label) => `<button data-hoard-tab="${where}" class="${where === chestTab ? "active" : ""} ${hits(where) ? "has-hit" : ""}" data-tip="${title}">${label}${hits(where) ? `<i class="chest-hit-count" data-tip="${hits(where)} search match${hits(where) === 1 ? "" : "es"}">${hits(where)}</i>` : ""}</button>`,
        buyButton = map => {
            const tabs = map ? state.mapTabs : state.tabs, cost = (map ? CHEST_MAP_TAB_COSTS : CHEST_TAB_COSTS)[tabs.length];
            if (cost === undefined) return "";
            const armed = armedButton === `chest-buy-${map}`;
            return `<button data-chest-buy="${map ? "map" : "tab"}" class="hoard-buy" ${player.gold < cost ? "disabled" : ""} data-tip="Unlock ${map ? "Maps" : "Tab"} ${tabs.length + 1} for every character: ${cost.toLocaleString()} gold">${armed ? "Confirm?" : `+ ${map ? "Maps" : "Tab"} ${tabs.length + 1} <span class="tiny">${cost / 1000}k</span>`}</button>`
        },
        gap = `<span class="hoard-tab-gap"></span>`,
        held = counts => Object.values(counts).reduce((sum, n) => sum + n, 0);
    setHtml("hoardTabs",
        state.tabs.map((tab, i) => tabButton(`tab${i}`, `Tab ${i + 1}`, `Tab ${i + 1}: ${tab.length}/${CHEST_TAB_SIZE}`)).join("") + buyButton(false) + gap +
        state.mapTabs.map((tab, i) => tabButton(`map${i}`, `Maps ${i + 1}`, `Maps ${i + 1}: ${tab.length}/${CHEST_TAB_SIZE}`)).join("") + buyButton(true) + gap +
        tabButton("uniques", "Uniques", `Uniques: ${state.uniques.length}`) + tabButton("tomes", "Tomes") + tabButton("treasures", "Treasures") +
        (state.removeOnly.length ? tabButton("removeOnly", "Remove-only", `Remove-only: ${state.removeOnly.length} left. Take them out; nothing can go in.`) : ""));

    // The tab's filter row (map tiers, Unique slots), its grid, and the side it trades with.
    const mapTab = chestTab.startsWith("map"), countTab = chestTab === "tomes" || chestTab === "treasures";
    let filters = "", shown = [], cells = 0;
    if (mapTab) {
        const maps = chestItems(state, chestTab),
            inTier = tier => maps.filter(item => tier === "unique" ? item.uniqueMapKey : tier === "mindscape" ? item.mindscape : !item.uniqueMapKey && !item.mindscape && item.mapTier === tier),
            hitIn = tier => matches.some(match => match.where === chestTab && inTier(tier).includes(match.item));
        filters = `<div class="chest-tiers">${Array.from({ length: MAX_MAP_TIER }, (_, i) => i + 1).map(tier =>
            `<button data-chest-tier="${tier}" class="chest-tier ${mapBand(tier).name.split(" ")[0].toLowerCase()} ${chestMapTier === tier ? "active" : ""} ${hitIn(tier) ? "has-hit" : ""}" data-tip="Tier ${tier} maps and Boss Keys"><small>${inTier(tier).length}</small>${ROMAN[tier]}</button>`).join("")}` +
            `<span class="chest-tier-gap"></span><button data-chest-tier="unique" class="chest-tier unique ${chestMapTier === "unique" ? "active" : ""} ${hitIn("unique") ? "has-hit" : ""}" data-tip="Unique maps"><small>${inTier("unique").length}</small>Uniques</button><button data-chest-tier="mindscape" class="chest-tier mindscape ${chestMapTier === "mindscape" ? "active" : ""} ${hitIn("mindscape") ? "has-hit" : ""}" data-tip="Mindscapes"><small>${inTier("mindscape").length}</small>Mindscapes</button></div>`;
        shown = inTier(chestMapTier).sort(mapOrder);
        cells = Math.max(30, Math.ceil(shown.length / 10) * 10)
    } else if (chestTab === "uniques") {
        const ofSlot = slot => chestItems(state, "uniques").filter(item => item.slot === slot),
            hitIn = slot => matches.some(match => match.where === "uniques" && match.item.slot === slot);
        filters = `<div class="chest-slots">${CHEST_UNIQUE_SLOTS.map(([slot, icon, name]) =>
            `<button data-chest-slot="${slot}" class="chest-slot ${chestUniqueSlot === slot ? "active" : ""} ${hitIn(slot) ? "has-hit" : ""}" data-tip="${name}"><img src="icons/${icon}.png" alt="${name}"><small>${ofSlot(slot).length}</small></button>`).join("")}</div>`;
        shown = ofSlot(chestUniqueSlot).sort((a, b) => a.name.localeCompare(b.name));
        cells = Math.max(30, Math.ceil(shown.length / 10) * 10)
    } else if (!countTab) {
        shown = chestItems(state, chestTab);
        cells = chestTab === "removeOnly" ? shown.length : CHEST_TAB_SIZE - (chestList(state, chestTab).length - shown.length)
    }
    setHtml("chestFilters", filters);
    el("hoardGrid").className = `bag-grid hoard-grid ${countTab ? `chest-${chestTab}` : ""}`;
    if (chestTab === "tomes") setHtml("hoardGrid", Object.entries(tomeCategories).map(([category, cat]) =>
        `<div class="chest-tome-row"><span class="chest-row-name">${escapeHtml(cat.name.replace(/ Tome$/, ""))}</span>${cat.tiers.map((def, tier) => {
            const key = category + tier, uses = state.tomes[key] || 0;
            return countTile(TOME_TIERS[tier], Math.ceil(uses / TOME_USES), `data-chest-take="tomes:${key}"`, `${TOME_DEFS[key].name}: ${def.text}${uses ? `\n${uses} use${uses === 1 ? "" : "s"} stored. Click to take one, Shift-click to take all.` : ""}`, `tier-${tier} ${chestFoundId === `tomes:${key}` ? "search-found" : ""}`)
        }).join("")}</div>`).join(""));
    else if (chestTab === "treasures") setHtml("hoardGrid", Object.entries(treasureDefs).map(([key, def]) =>
        countTile(def.name, state.treasures[key] || 0, `data-chest-take="treasures:${key}"`, `${def.flavor}${state.treasures[key] ? "\nClick to take one, Shift-click to take all." : ""}`, chestFoundId === `treasures:${key}` ? "search-found" : "")).join(""));
    else setHtml("hoardGrid", shown.map(item => renderItemTile(item)).join("") + `<div class="bag-cell"></div>`.repeat(Math.max(0, cells - shown.length)));

    // Search: matches glow, the rest dim; the one jumped to is outlined.
    const query = chestQuery.trim(), hitIds = new Set(matches.map(match => match.item?.id ?? `${match.where}:${match.key}`));
    el("hoardGrid").classList.toggle("searching", Boolean(query));
    el("hoardGrid").querySelectorAll("[data-item-tile], [data-chest-take]").forEach(tile => {
        const id = tile.dataset.itemTile ? Number(tile.dataset.itemTile) : tile.dataset.chestTake;
        tile.classList.toggle("search-hit", hitIds.has(id));
        if (tile.dataset.itemTile && chestFoundId === `item:${id}`) tile.classList.add("search-found")
    });
    setHtml("chestResults", query && document.activeElement === el("chestSearch") ? (matches.length ? matches.slice(0, 8).map((match, i) =>
        `<button type="button" data-chest-result="${i}"><span class="${match.item ? (match.item.rarity || "").toLowerCase() : ""}">${escapeHtml(match.item ? match.item.name : match.name)}</span><small>${escapeHtml(chestTabName(match.where))}${match.item && isMapItem(match.item) ? (match.item.uniqueMapKey ? " · Unique maps" : ` · Tier ${match.item.mapTier}`) : ""}${match.where === "uniques" ? ` · ${CHEST_UNIQUE_SLOTS.find(([slot]) => slot === match.item.slot)?.[2] || ""}` : ""}</small></button>`).join("") +
        (matches.length > 8 ? `<p class="tiny">${matches.length - 8} more: keep typing to narrow it down.</p>` : "") : `<p class="tiny">Nothing in the War Chest matches.</p>`) : "");
    el("chestResults").hidden = !el("chestResults").innerHTML;

    // The side: your Tomes or Treasures, the Map Stash on a map tab, else your Inventory.
    if (countTab) {
        const own = Object.keys(chestTab === "tomes" ? TOME_DEFS : treasureDefs).filter(key => player[chestTab][key] > 0);
        el("hoardSideTitle").textContent = chestTab === "tomes" ? "Your Tomes" : "Your Treasures";
        el("hoardPackCount").textContent = "";
        el("hoardPackGrid").className = "bag-grid hoard-pack-grid chest-side-counts";
        setHtml("hoardPackGrid", own.length ? own.map(key => chestTab === "tomes" ?
            countTile(TOME_DEFS[key].name, Math.ceil(player.tomes[key] / TOME_USES), `data-chest-store="tomes:${key}"`, `${TOME_DEFS[key].text}\nClick to store one, Shift-click to store all.`, `tier-${TOME_DEFS[key].tier}`) :
            countTile(treasureDefs[key].name, player.treasures[key], `data-chest-store="treasures:${key}"`, `${treasureDefs[key].flavor}\nClick to store one, Shift-click to store all.`)).join("") :
            `<p class="tiny bag-empty">${chestTab === "tomes" ? "You hold no Labyrinth Tomes." : "You hold no Treasures."}</p>`)
    } else {
        const side = mapTab ? sortedMaps() : player.inventory.filter(item => !equippedSlotForItem(item)),
            size = mapTab ? MAP_STASH_LIMIT : INVENTORY_LIMIT, count = mapTab ? mapStashCount() : side.length;
        el("hoardSideTitle").textContent = mapTab ? "Map Stash" : "Inventory";
        el("hoardPackCount").textContent = `${count}/${size}`;
        el("hoardPackGrid").className = "bag-grid hoard-pack-grid";
        setHtml("hoardPackGrid", side.map(item => renderItemTile(item)).join("") + `<div class="bag-cell"></div>`.repeat(Math.max(0, size - count)));
        if (chestTab === "uniques") el("hoardPackGrid").querySelectorAll("[data-item-tile]").forEach(tile => tile.classList.toggle("chest-refuse", !isChestUnique(findItem(Number(tile.dataset.itemTile)))))
    }
    el("chestGoldValue").textContent = state.gold.toLocaleString();
    el("chestGoldInput").placeholder = state.gold;
    const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`,
        fill = chestTab.startsWith("tab") || mapTab ? `${chestList(state, chestTab).length}/${CHEST_TAB_SIZE}` : chestTab === "tomes" ? plural(Math.ceil(held(state.tomes) / TOME_USES), "Tome") :
            chestTab === "treasures" ? plural(held(state.treasures), "Treasure") : plural(chestList(state, chestTab).length, "item");
    setHtml("hoardSummary", `${chestTabName(chestTab)}: ${fill} · shared by every character in this mode${state.error ? ` · <b style="color:#e07a6a">${escapeHtml(state.error)}</b>` : ""}`);
    renderItemTooltip()
}

// Another browser tab changed the War Chest: show the new contents.
window.addEventListener("storage", event => {
    if (event.key !== warbandKey() || !player) return;
    refreshWarband();
    renderHoard()
});
