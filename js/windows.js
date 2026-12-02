// ----- Crafting Bench window -----
function openBench() {
    if (player.combatActive) return;
    hideItemTooltip(true);
    if (!benchItem()) benchItemId = null;
    benchResult = "";
    el("benchModal").hidden = false;
    renderBench();
    updateHints()
}

function closeBench() { el("benchModal").hidden = true; updateHints() }

// Town windows (Vendor, Mote Merchant, Change Skill) only open in Town; the Mote Guide opens in combat too.
function openTownWindow(id) {
    if (player.combatActive && id !== "craftingGuideModal") return;
    hideItemTooltip(true);
    closeTownWindows();
    if (id === "vendorModal") { breakdownOpen = false; breakdownPicks.clear(); vendorNote = ""; updateVendorStock() }
    if (id === "merchantModal") merchantNote = "";
    el(id).hidden = false;
    codexFlag(`window:${id}`);
    renderAll()
}

function closeTownWindows() { document.querySelectorAll(".town-window").forEach(win => win.hidden = true) }

// ----- Custom Filter Settings window -----
// Edits a draft of the custom loot filter; nothing changes until Save.
// filterOpen: the drop downs that are open ("uniques", "bases", or "type:Staff" for one base type's bases).
let filterDraft = null, filterDirty = false, filterOpen = new Set();

function openCustomFilter() {
    hideItemTooltip(true);
    filterDraft = normalizeLootFilter(getLootFilter());
    filterDirty = false;
    setFilterStatus("");
    el("customFilterModal").hidden = false;
    renderCustomFilter()
}

function closeCustomFilter(confirmed = false) {
    if (filterDirty && !confirmed) return void confirmPopup({ title: "Discard filter changes?", text: "Your unsaved changes are lost.", ok: "Discard", danger: true })
        .then(yes => { if (yes) closeCustomFilter(true) });
    el("customFilterModal").hidden = true;
    filterDraft = null
}

function setFilterStatus(text, danger = false) {
    const status = el("customFilterStatus");
    status.textContent = text;
    status.classList.toggle("backup-error", danger)
}

// Saves the draft as this character's filter, along with the rest of the character.
function saveCustomFilter() {
    player.customFilter = normalizeLootFilter(filterDraft);
    filterDraft = normalizeLootFilter(player.customFilter); // a fresh copy to keep editing
    filterDirty = false;
    saveGame(true);
    setFilterStatus(`Saved for this character. The custom filter is ${player.customFilter.enabled ? "on" : "off"}.`)
}

// ----- Saved filters: named copies shared by all your characters -----
let filterProfilePick = "";

async function saveFilterProfile() {
    const name = ((await confirmPopup({ title: "Name this filter", text: "For example: Early Game.", ok: "Save", ask: filterProfilePick })) || "").slice(0, 40);
    if (!name || !filterDraft) return;
    const profiles = getFilterProfiles();
    if (profiles[name] && !(await confirmPopup({ title: `Replace "${name}"?`, text: "Your saved filter of that name is overwritten.", ok: "Replace", danger: true }))) return;
    profiles[name] = normalizeLootFilter(filterDraft);
    filterProfilePick = name;
    const stored = writeStoredJson(FILTER_PROFILES_KEY, profiles);
    setFilterStatus(stored ? `Saved to your filters as "${name}".` : "Couldn't save: browser storage is unavailable or full.", !stored);
    renderCustomFilter()
}

// Loads into the draft only, like Import; Save makes it this character's filter.
function loadFilterProfile() {
    const profile = getFilterProfiles()[filterProfilePick];
    if (!profile) return;
    filterDraft = normalizeLootFilter(profile);
    filterDirty = true;
    setFilterStatus(`Loaded "${filterProfilePick}". Click Save to use it on this character.`);
    renderCustomFilter()
}

async function deleteFilterProfile() {
    const profiles = getFilterProfiles();
    if (!profiles[filterProfilePick] || !(await confirmPopup({ title: `Delete "${filterProfilePick}"?`, text: "This saved filter is gone for every character.", ok: "Delete", danger: true }))) return;
    delete profiles[filterProfilePick];
    writeStoredJson(FILTER_PROFILES_KEY, profiles);
    setFilterStatus(`Deleted "${filterProfilePick}".`);
    filterProfilePick = "";
    renderCustomFilter()
}

// Resets the draft only; Save keeps it, Close throws it away.
async function resetCustomFilter() {
    if (!(await confirmPopup({ title: "Reset the filter?", text: "Every rule goes back to its default. Save keeps it.", ok: "Reset", danger: true })) || !filterDraft) return;
    filterDraft = defaultLootFilter();
    filterDirty = true;
    setFilterStatus("Reset to default. Click Save to keep it.");
    renderCustomFilter()
}

function exportCustomFilter() {
    downloadJson(`gravewake-loot-filter-${new Date().toISOString().slice(0, 10)}.json`, { kind: LOOT_FILTER_KIND, format: 1, gameVersion: GAME_VERSION, exportedAt: new Date().toISOString(), filter: normalizeLootFilter(filterDraft) });
    setFilterStatus(filterDirty ? "Exported, including your unsaved changes." : "Exported.")
}

function importCustomFilter(text) {
    let data;
    try { data = JSON.parse(text) } catch {}
    if (data?.kind !== LOOT_FILTER_KIND || !data.filter || typeof data.filter !== "object") return setFilterStatus("That file isn't a Gravewake loot filter.", true);
    filterDraft = normalizeLootFilter(data.filter);
    filterDirty = true;
    setFilterStatus("Filter imported. Click Save to use it.");
    renderCustomFilter()
}

// A filter setting's path in the draft, e.g. ["bases", "Axe", "minIlvl"].
function setFilterValue(path, value) {
    const [section, key] = path;
    if (section === "bases") filterDraft.bases[key] ??= baseFilterRule();
    if (section === "uniques") filterDraft.uniques[key] ??= filterToggle();
    const node = path.slice(0, -1).reduce((parent, part) => parent[part], filterDraft);
    node[path[path.length - 1]] = value;
    filterDirty = true
}

// Label for a mod in the filter window, e.g. "Fire Resistance" or "Adds # Physical Damage to Attacks".
const filterModLabel = key => formatModPlain({ key, value: 1, tier: "Lesser" }).replace(/\d+/, "#").replace(/^\+#%? (to )?/, "").replace(/^./, c => c.toUpperCase());

function renderCustomFilter() {
    if (el("customFilterModal").hidden || !filterDraft) return;
    const f = filterDraft,
        attr = path => `data-filter-path="${escapeHtml(JSON.stringify(path))}"`,
        check = (path, on, label) => `<label class="filter-check"><input type="checkbox" ${attr(path)} ${on ? "checked" : ""}><span>${label}</span></label>`,
        select = (path, value, labels, values = labels.map((_, i) => i)) => `<select ${attr(path)}>${labels.map((label, i) => `<option value="${values[i]}" ${values[i] === value ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>`,
        drop = (key, label, cls = "filter-drop") => `<button${cls ? ` class="${cls}"` : ""} data-filter-drop="${escapeHtml(key)}">${label} ${filterOpen.has(key) ? "▴" : "▾"}</button>`,
        pair = (path, setting) => `${check([...path, "pickup"], setting.pickup, "Pick up")}${check([...path, "notify"], setting.notify, "Announce")}`,
        profileNames = Object.keys(getFilterProfiles()).sort((a, b) => a.localeCompare(b)),
        pick = profileNames.includes(filterProfilePick) ? filterProfilePick : (filterProfilePick = profileNames[0] || ""),
        seen = [...new Set([...getUniquesSeen(), ...Object.keys(f.uniques)])].filter(key => uniqueDefs[key])
            .sort((a, b) => uniqueDefs[a].tier - uniqueDefs[b].tier || uniqueDefs[a].name.localeCompare(uniqueDefs[b].name)),
        uniqueRows = seen.map(key => {
            const def = uniqueDefs[key];
            return `<div class="filter-row"><div><b class="filter-unique">${escapeHtml(def.name)}</b> <span class="tiny">${escapeHtml(def.type)} · Rarity - ${uniqueRarityEstimate(def.tier)}</span></div><div class="filter-controls">${pair(["uniques", key], f.uniques[key] || filterToggle())}</div></div>`
        }).join(""),
        // One tickbox per base, lowest drop level first; a base ruled out by a property shows greyed with the reason.
        baseList = entry => `<div class="filter-bases">${[...entry.defs].sort((a, b) => (a.level || 1) - (b.level || 1)).map(def => {
            const prop = baseFilterReason(def.name, f),
                props = Object.keys(BASE_PROPS).filter(key => def[key]).map(key => BASE_PROPS[key]).join(", ");
            return `<label class="filter-check${prop ? " off" : ""}" ${prop ? `data-tip="Filtered out: ${prop}"` : ""}><input type="checkbox" ${attr(["baseNames", def.name])} ${!prop && f.baseNames[def.name] !== false ? "checked" : ""} ${prop ? "disabled" : ""}><span>${escapeHtml(def.name)} <span class="tiny">iLvl ${def.level || 1}+${props ? ` · ${props}` : ""}</span></span></label>`
        }).join("")}</div>`,
        baseRows = BASE_TYPES.map(entry => {
            const rule = f.bases[entry.type] || baseFilterRule(),
                path = ["bases", entry.type],
                key = `type:${entry.type}`,
                shown = entry.defs.filter(def => !baseFilteredOut(def.name, f)).length;
            return `<div class="filter-row"><div><b>${escapeHtml(entry.type)}</b>${drop(key, `${shown}/${entry.defs.length}`, "")} <span class="tiny">${slotLabels[entry.slot]}</span>${select([...path, "minIlvl"], rule.minIlvl, filterIlvlLabels, FILTER_ILVLS)}</div><div class="filter-controls">${check([...path, "pickup"], rule.pickup, "Pick up")}<span class="filter-normal">${check([...path, "normal"], rule.normal, "Pick up as Normal Base")}${select([...path, "normalIlvl"], rule.normalIlvl, filterIlvlLabels, FILTER_ILVLS)}</span>${check([...path, "notify"], rule.notify, "Announce")}</div></div>${filterOpen.has(key) ? baseList(entry) : ""}`
        }).join("");
    setHtml("customFilterBody", `
        <div class="filter-row filter-profiles"><div>Saved filters <span class="tiny">(shared by all your characters)</span></div><div class="filter-controls">${profileNames.length ? `<select data-filter-profile>${profileNames.map(name => `<option value="${escapeHtml(name)}" ${name === pick ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select><button data-filter-profile-load>Load</button><button data-filter-profile-delete>Delete</button>` : `<span class="tiny">None yet</span>`}<button data-filter-profile-save>Save As...</button></div></div>
        <div class="filter-master">${check(["enabled"], f.enabled, "<b>Use the custom filter</b>")}</div>
        <section class="filter-section"><h3>Item Rules</h3>
            <div class="filter-row"><div>Filter to: Upgrades Only <span class="tiny">(gear marked ▲: more DPS or Effective Life; unidentified Rares are kept)</span></div><div class="filter-controls">${check(["upgradesOnly"], f.upgradesOnly, "On")}${check(["upgradeNotify"], f.upgradeNotify, "Announce")}</div></div>
            <div class="filter-row"><div>Send ignored drops to the Disenchanters' Shack <span class="tiny">(skipped drops, while the Shack has room)</span></div><div class="filter-controls">${check(["toShack"], f.toShack, "On")}</div></div>
        </section>
        <section class="filter-section"><h3>Maps</h3>
            <div class="filter-row"><div>Show:</div><div class="filter-controls">${Object.keys(f.mapTiers).map(tier => check(["mapTiers", tier], f.mapTiers[tier], `T${tier}`)).join("")}</div></div>
            <span class="tiny">Unique maps and Boss Keys are always kept.</span>
        </section>
        <section class="filter-section"><h3>Uniques</h3>
            ${Object.entries(UNIQUE_TIER_GROUPS).map(([group, { label }]) => `<div class="filter-row"><div>${label}</div><div class="filter-controls">${pair(["uniqueTiers", group], f.uniqueTiers[group])}</div></div>`).join("")}
            ${drop("uniques", `Uniques you've found <span class="tiny">(${seen.length})</span>`, "filter-drop filter-sub-drop")}
            <p class="tiny filter-hint">Filter Uniques you've already found or don't want to see anymore.</p>
            ${filterOpen.has("uniques") ? uniqueRows || `<p class="tiny">Every unique you find shows up here.</p>` : ""}
        </section>
        <section class="filter-section">${drop("bases", "Base Types")}
            ${filterOpen.has("bases") ? `<p class="tiny filter-hint">Open a base type's arrow to untick single bases. Uniques ignore base rules.</p>
            <div class="filter-row"><div>Never pick up bases with:</div><div class="filter-controls">${Object.entries(BASE_PROPS).map(([key, label]) => check(["baseProps", key], f.baseProps[key], label)).join("")}</div></div>
            <div class="filter-row"><div>Never pick up bases for: <span class="tiny">(bases shared with a class you keep stay)</span></div><div class="filter-controls">${Object.entries(classes).map(([key, def]) => check(["baseClasses", key], f.baseClasses[key], def.name)).join("")}</div></div>
            ${baseRows}` : ""}
        </section>`)
}

function benchCostHtml(cost) {
    return Object.entries(cost).filter(([type]) => type !== "gold").map(([type, amount]) => `<b class="cur-${type}">${amount} ${benchCurrencyLabels[type]}</b>`).concat(cost.gold ? [`<b class="bench-gold">${cost.gold.toLocaleString()}g</b>`] : []).join(" + ")
}

// A bench button: disabled (with the reason as its tooltip) when `blocked` is set or the cost can't be paid.
// confirm = needs a second click, for the expensive actions. While the search lock holds (benchLocked), every
// Bench action shows a padlock and ignores clicks.
function benchButton(attrs, label, cost, blocked = "", confirm = false, extra = "") {
    const reason = blocked || benchShortfall(cost),
        armed = confirm && armedButton === `bench:${benchItemId}:${attrs}`,
        locked = !reason && benchLocked();
    return `<button class="bench-btn${armed ? " confirming" : ""}${locked ? " locked" : ""}${extra ? ` ${extra}` : ""}" ${attrs}${confirm ? ` data-bench-confirm="${escapeHtml(attrs)}"` : ""} ${reason ? `disabled data-tip="${escapeHtml(reason)}"` : `data-tip="${escapeHtml(benchCostText(cost))}"`}><span class="bench-btn-label"${confirm ? ` data-alt="${armed ? label : "Confirm?"}"` : ""}>${armed ? "Confirm?" : label}</span><small>${benchCostHtml(cost)}</small>${locked ? BENCH_LOCK : ""}</button>`
}

// Magic and Rare gear you could put on the bench or in the Interweaver: worn first, then the pack.
// War Chest items have to be taken to the pack first.
function benchCandidates() {
    return player.inventory.filter(item => (item.rarity === "Magic" || craftsAsRare(item)) && !isMapItem(item)).sort((a, b) => !equippedSlotForItem(a) - !equippedSlotForItem(b))
}

// Bench window state (2026-11-25 redesign): Prep (paperdoll + Inventory) until an item is picked, then the Worktable.
let benchTab = "bench",
    benchDrop = "craft",        // the Worktable's category tab: craft | augment | target | special
    benchFracturePick = false,  // Fracture (Pick) mode: each mod shows a Fracture button
    benchRemoveMode = false,    // Remove mode: each mod shows a Remove button
    benchListKey = "",
    benchAtanFocus = false,     // Atan's Slot clicked: its panel replaces the crafts (renderAtanBench)
    atanTab = "craft",          // its Craft it / Roll it tab
    benchSearch = "",           // the header's mod search: a regex, or plain text when it doesn't parse
    benchResult = "",           // the last Bench message, shown under the item card
    benchChanged = null,        // { id, keys, at }: the lines the last action changed, boxed for a few seconds
    benchSelect = "",           // the picked craft, "craft|key|tier", "atan|key|tier" or "special|key|choice": a double click makes it
    benchLastPick = 0,          // when the picked craft was last clicked, for the double click
    benchLockUntil = 0;         // rolls are held until then after the search finds a match on a changed line
const BENCH_LOCK = `<i class="bw-lock">${LOCK_ICON.locked}</i>`,
    BENCH_LOCK_MS = 2000,
    BENCH_CHANGED_MS = 3500;
const benchLocked = () => Date.now() < benchLockUntil;

// ----- Mod search: mod text, affix name ("Tyrannical"), tags and chase names -----
const benchSearchRe = () => searchRegex(benchSearch);
const benchModHay = mod => [formatModPlain(mod), affixName(mod) || "", ...modTagNames(mod), isChaseMod(mod) ? chaseModDefs[mod.key].name : ""].join(" | ");
const benchLineMods = item => [...(item.enchant ? [item.enchant] : []), ...item.mods, ...(item.atan?.mod ? [item.atan.mod] : [])];
const benchSearchHit = (mod, re = benchSearchRe()) => Boolean(re && re.test(benchModHay(mod)));
const benchHits = (item, re = benchSearchRe()) => re ? benchLineMods(item).filter(mod => benchSearchHit(mod, re)) : [];
// "" (no search), " bw-lit" (a line matches) or " bw-grey" (nothing matches).
const benchSearchClass = item => !benchSearchRe() ? "" : benchHits(item).length ? " bw-lit" : " bw-grey";

// ----- After each Bench action: box the changed lines, hold rolls on a search match, banner a chase mod -----
const benchLineKey = mod => `${mod.key}|${formatModPlain(mod)}|${mod.fractured ? 1 : 0}`;
const benchIsChanged = (item, mod) => benchChanged?.id === item.id && benchChanged.keys.has(benchLineKey(mod)) && Date.now() - benchChanged.at < BENCH_CHANGED_MS;
const benchChangedStyle = () => ` style="animation-delay:-${Date.now() - benchChanged.at}ms"`;
function benchWatch(run) {
    const item = benchItem(),
        before = item && new Set(benchLineMods(item).map(benchLineKey));
    run();
    const after = item && benchItem();
    if (!after || after.id !== item.id) return renderBench();
    const fresh = benchLineMods(after).filter(mod => !before.has(benchLineKey(mod)));
    if (fresh.length) {
        benchChanged = { id: after.id, keys: new Set(fresh.map(benchLineKey)), at: Date.now() };
        if (fresh.some(mod => benchSearchHit(mod))) {
            benchLockUntil = Date.now() + BENCH_LOCK_MS;
            setTimeout(renderBench, BENCH_LOCK_MS + 30)
        }
        const chase = fresh.find(isChaseMod);
        if (chase) showBenchBanner(chase)
    }
    renderBench()
}
// A new chase mod: a plaque across the window's header, never over the item.
function showBenchBanner(mod) {
    const card = el("benchModal").querySelector(".bench-card");
    card.querySelector(".bw-banner")?.remove();
    const banner = document.createElement("div");
    banner.className = "bw-banner";
    banner.setAttribute("aria-live", "polite");
    banner.innerHTML = `<span>Chase Modifier</span><b>${escapeHtml(chaseModDefs[mod.key].name)}</b><small>${escapeHtml(formatModPlain(mod))}</small>`;
    banner.addEventListener("animationend", event => { if (event.animationName === "grand-banner-out") banner.remove() });
    card.append(banner)
}

// ----- The item card on the Worktable: the item card frame, affix names on the right -----
function benchCard(item, actions = true) {
    const re = benchSearchRe(),
        rare = actions && craftsAsRare(item),
        line = (mod, inner, extra = "") => `<div class="bw-mod${mod.fractured ? " fractured" : ""}${isChaseMod(mod) ? " chase" : ""}${re ? benchSearchHit(mod, re) ? " hit" : " dim" : ""}${benchIsChanged(item, mod) ? " changed" : ""}${extra}"${benchIsChanged(item, mod) ? benchChangedStyle() : ""}>${inner}</div>`,
        sorted = modsBySide(item.mods),
        rows = sorted.map(({ mod, index: i }) => {
            const name = isChaseMod(mod) ? "" : affixName(mod),
                act = !rare || mod.fractured ? "" : benchRemoveMode && !isLockedMod(mod, item) ? benchButton(`data-bench="remove" data-index="${i}"`, "Remove", benchCost("remove"), "", true)
                    : benchFracturePick && !mod.special ? benchButton(`data-bench="fracture-chosen" data-index="${i}"`, "Fracture", benchCost("fractureChosen"), "", true) : "";
            return line(mod, `<span class="bw-mod-text">${formatMod(mod)}</span>${name ? `<i class="bw-affix">${escapeHtml(name)}</i>` : ""}${act}`, act ? " act" : "")
        }),
        open = craftsAsRare(item) ? Math.max(0, maxMods(item) - item.mods.length) : 0,
        // Open slots sit on their own side: open prefixes after the prefixes, open suffixes at the end.
        openOn = side => Math.min(open, Math.max(0, maxSideMods(item, side) - item.mods.filter(mod => modSide(mod) === side).length)),
        openPre = openOn("prefix"), openSuf = Math.min(open - openPre, openOn("suffix")),
        openLine = side => `<div class="bw-mod open"><span>Open ${side}</span></div>`,
        preCount = sorted.filter(({ mod }) => modSide(mod) === "prefix").length,
        slot = equippedSlotForItem(item),
        atan = item.atan ? atanLineHtml(item, actions) : "",
        atanBoxed = item.atan?.mod && benchIsChanged(item, item.atan.mod) ? atan.replace(`class="atan-line`, `${benchChangedStyle()} class="atan-line changed`) : atan;
    return `<article class="bw-card ${item.rarity.toLowerCase()}${re ? benchHits(item, re).length ? " lit" : " grey" : ""}${benchAtanFocus && actions && item.atan ? " atan-focused" : ""}" data-item-tile="${item.id}">
        <header><strong>${escapeHtml(item.name)}</strong><span>${item.rarity === "Unique" && item.baseName ? `${escapeHtml(item.baseName)} · ` : ""}${escapeHtml(item.type || slotLabels[item.slot])} · ${atanTouchedMark(item)}iLvl ${item.itemLevel || 1}${slot ? ` · <em>${escapeHtml(slotLabels[slot])}</em>` : ""}${basePercentileTag(item)}</span></header>
        <div class="bw-body">
            ${item.enchant ? line(item.enchant, `<span>${formatModLine(item.enchant)}</span>`, " ench") : ""}
            ${item.base.length ? `<div class="bw-base">${formatBaseMods(item).join("<br>")}</div>` : ""}
            <div class="bw-mods">${rows.slice(0, preCount).join("")}${openLine("prefix").repeat(openPre)}${rows.slice(preCount).join("")}${openLine("suffix").repeat(openSuf)}${atanBoxed}</div>
            ${item.rarity === "Unique" ? uniqueEffectHtml(item) : ""}
        </div>
        ${actions && benchResult ? `<footer class="bw-result">${escapeHtml(benchResult)}</footer>` : ""}
    </article>`
}
// Older callers (the Interweaver's result) keep this name.
const benchItemText = (item, actions = true) => benchCard(item, actions);

// ----- Worktable pieces -----
// Every Mote you own, in a row; the ones that can't go on this item are greyed with the reason.
const BENCH_MOTE_ORDER = ["transmute", "alteration", "binding", "exalted", "chaos", "scouring", "divine", "annulment", "sacred", "dominance", "twisting", "mirror"];
function benchMoteBar(item) {
    const options = Object.fromEntries(craftOptions(item).map(([type, label, reason]) => [type, { label, reason }]));
    return `<div class="bw-motes">${BENCH_MOTE_ORDER.filter(type => player.currencies[type] > 0).map(type => {
        const option = options[type], reason = option ? option.reason : "Can't be used on this",
            twice = type === "mirror" || (type === "twisting" && twistNeedsConfirm(item)),
            armed = twice && armedButton === `${type}:${item.id}`,
            locked = !reason && benchLocked(),
            tip = reason ? `${currencyNames[type]}: ${reason}` : `${currencyNames[type]}: ${MOTE_BLURBS[type]}${twice ? ". Click twice to use" : ""}`;
        return `<button class="bw-mote cur-${type}${reason ? " off" : ""}${armed ? " confirming" : ""}${locked ? " locked" : ""}" ${reason ? "disabled" : `data-action="${type}" data-id="${item.id}"`} data-tip="${escapeHtml(tip)}">${moteIconHtml(type, "bw-mote-icon")}<b>${armed ? "Confirm?" : formatCount(player.currencies[type])}</b>${locked ? BENCH_LOCK : ""}</button>`
    }).join("")}</div>`
}

// A small action button with its cost under it (Remove, Fracture (Pick), Fracture (Random), Temper).
function benchSmall(attrs, label, cost, blocked, { active = false, confirm = false, tip = "" } = {}) {
    const reason = blocked || (active ? "" : benchShortfall(cost)),
        armed = confirm && armedButton === `bench:${benchItemId}:${attrs}`,
        locked = confirm && !reason && benchLocked();
    return `<div class="bw-act"><button class="bench-btn bw-small${active ? " active" : ""}${armed ? " confirming" : ""}${locked ? " locked" : ""}" ${attrs}${confirm ? ` data-bench-confirm="${escapeHtml(attrs)}"` : ""} ${reason ? `disabled data-tip="${escapeHtml(reason)}"` : tip ? `data-tip="${escapeHtml(tip)}"` : ""}><span class="bench-btn-label"${confirm ? ` data-alt="${armed ? label : "Confirm?"}"` : ""}>${armed ? "Confirm?" : label}</span>${locked ? BENCH_LOCK : ""}</button><small>${benchCostHtml(cost)}</small></div>`
}

// Left of the card: Remove, the two Fractures, then Temper and Abyssal Raise once Ruin is open. Right of the card: Enchant in its own box, level with the card's bottom.
function benchActions(item) {
    const rare = craftsAsRare(item),
        unique = infusable(item),
        rareOnly = rare ? "" : "Only Rare items can take this craft",
        fractureBlocked = rareOnly || (hasFracturedMod(item) ? "This item already has a fractured mod (only one allowed)" : item.mods.length ? "" : "No mods to fracture");
    return `${unique ? "" : `<aside class="bw-actions bw-left"><section class="bw-small-stack">
            ${benchSmall(`data-bench-remove-mode`, benchRemoveMode ? "Cancel Remove" : "Remove", benchCost("remove"), rareOnly || (item.mods.some(mod => !mod.fractured && !isLockedMod(mod, item)) ? "" : "No mod can be removed"), { active: benchRemoveMode })}
            ${benchSmall(`data-bench-fracture-pick`, benchFracturePick ? "Cancel Pick" : "Fracture (Pick)", benchCost("fractureChosen"), fractureBlocked, { active: benchFracturePick })}
            ${benchSmall(`data-bench="fracture-random"`, "Fracture (Random)", benchCost("fractureRandom"), fractureBlocked, { confirm: true })}
            ${temperShown() ? benchSmall(`data-bench="temper"`, "Temper", temperCost(item), temperBlockedReason(item), { confirm: true, tip: temperTip(item) })
                + benchSmall(`data-bench="abyssal"`, "Abyssal Raise", benchCost("abyssal"), abyssalBlockedReason(item), { confirm: true, tip: "A random Holy mod the item level allows becomes Abyssal. Once per item." }) : ""}</section></aside>`}
    <aside class="bw-actions bw-right">
        <section class="bw-ench-box">${benchButton(`data-bench="enchant"`, item.enchant ? "Re-enchant" : "Enchant", benchCost("enchant"), unique ? "" : rareOnly)}
            <span class="bw-ench-now${item.enchant ? "" : " none"}">${item.enchant ? formatModLine(item.enchant) : "No enchantment"}</span></section>
    </aside>`
}

// Tier columns: one row per mod, a button per tier with its range. Click picks it; double click crafts it.
const BENCH_NUMBER = /\d+(\.\d+)?(–\d+(\.\d+)?)?/g;
function benchTierColumns(item, keys, kind) {
    const tiers = Object.keys(BENCH_TIER_CURRENCY);
    return `<div class="bw-tier-head"><span></span>${tiers.map(tier => `<b>${tierName(tier)}</b>`).join("")}</div>
        <div class="bench-craft-list bw-list">${benchGroups(keys).map(([group, groupKeys]) => `<button class="bw-group${benchOpenGroups.has(group) ? " open" : ""}" data-bench-group="${group}" aria-expanded="${benchOpenGroups.has(group)}"><i>${benchOpenGroups.has(group) ? "▾" : "▸"}</i>${group}<small>${groupKeys.length}</small></button>` + (benchOpenGroups.has(group) ? groupKeys : []).map(key => `<div class="bw-row"><span class="bw-row-name">${modSideTag({ key, tier: "Lesser" })}${escapeHtml(benchModRange(key, tiers[tiers.length - 1], item).replace(BENCH_NUMBER, "#"))}${benchTagsHtml(key)}</span>${tiers.map(tier => {
            const range = benchModRange(key, tier, item), pick = `${kind}|${key}|${tier}`;
            return `<button class="bench-btn bw-tier-btn${benchSelect === pick ? " active" : ""}" data-bench-select="${pick}" data-bench-cost="${escapeHtml(benchCostHtml(benchCraftCost(key, tier)))}" data-tip="${escapeHtml(range)}"><span class="bench-btn-label">${(range.match(BENCH_NUMBER) || [""]).join(" / ")}</span></button>`
        }).join("")}</div>`).join("")).join("")}</div>`
}

// Craft lists group each mod under a general heading, in this order.
const benchOpenGroups = new Set(); // groups opened on this item; every group starts closed
const BENCH_GROUPS = ["Life", "Defences", "Resistances", "Damage", "Speed", "Critical", "Attributes", "Mana", "Other"];
function benchGroupOf(key) {
    const tags = affixDefs[key]?.tags || [], has = tag => tags.includes(tag);
    if (has("resistance")) return "Resistances";
    if (has("life")) return "Life";
    if (has("defence")) return "Defences";
    if (has("critical")) return "Critical";
    if (has("speed")) return "Speed";
    if (has("attribute")) return "Attributes";
    if (/Mana/.test(formatModPlain({ key, value: 1, tier: "Lesser" }))) return "Mana";
    if (["physical", "fire", "cold", "lightning", "chaos", "attack", "caster"].some(has)) return "Damage";
    return "Other"
}
const benchGroups = keys => BENCH_GROUPS.map(group => [group, keys.filter(key => benchGroupOf(key) === group)]).filter(([, groupKeys]) => groupKeys.length);

// The cost strip: the picked craft's cost (or why it can't be made). The hidden button crafts it; a double click presses it.
function benchApplyBar(item, kind) {
    const [pickKind, key, arg] = benchSelect.split("|");
    let attrs = "", cost = null, blocked = "Pick a mod", confirm = false;
    if (pickKind === kind && kind === "craft" && BENCH_TIER_CURRENCY[arg] && benchCraftableKeys(item).includes(key) && !benchCraftFull(item)) {
        attrs = `data-bench="craft" data-key="${key}" data-tier="${arg}"`; cost = benchCraftCost(key, arg); blocked = ""; confirm = arg === "Exalted"
    }
    if (pickKind === kind && kind === "atan" && BENCH_TIER_CURRENCY[arg] && atanCraftKeys(item).includes(key)) {
        attrs = `data-atan="craft" data-key="${key}" data-tier="${arg}"`; cost = benchCraftCost(key, arg); blocked = ""; confirm = arg === "Exalted" || Boolean(item.atan?.mod)
    }
    if (pickKind === kind && kind === "special" && SPECIAL_CRAFTS[key]) {
        attrs = `data-bench="special" data-key="${key}" data-choice="${arg || ""}"`; cost = SPECIAL_CRAFTS[key].cost; blocked = specialCraftBlocked(item, key); confirm = true
    }
    const reason = blocked || benchShortfall(cost),
        armed = confirm && armedButton === `bench:${benchItemId}:${attrs}`,
        locked = !reason && benchLocked();
    const shown = `${armed ? `<em class="bw-apply-confirm">Double-click again to confirm</em>` : ""}${cost ? benchCostHtml(cost) : ""}${reason && reason !== "Pick a mod" ? `<em class="bw-apply-why">${escapeHtml(reason)}</em>` : ""}${locked ? BENCH_LOCK : ""}`;
    return `<div class="bw-apply"><button class="bw-apply-btn" hidden ${attrs}${confirm ? ` data-bench-confirm="${escapeHtml(attrs)}"` : ""} ${reason ? "disabled" : ""}></button><span class="bw-apply-cost" data-picked="${escapeHtml(shown)}">${shown}</span></div>`
}
// Hovering a craft shows its cost in the strip; leaving it shows the picked craft's again.
document.addEventListener("mouseover", event => {
    const strip = document.querySelector("#benchModal .bw-apply-cost");
    if (!strip) return;
    const hovered = event.target.closest?.("#benchModal [data-bench-cost]");
    const html = hovered && hovered.dataset.benchSelect !== benchSelect ? hovered.dataset.benchCost : strip.dataset.picked;
    if (strip.innerHTML !== html) strip.innerHTML = html
})

// A craftable mod's tags under its line in the bench lists.
const benchTagsHtml = key => { const tags = modTagNames({ key }); return tags.length ? `<small class="bench-mod-tags">${tags.map(escapeHtml).join(" · ")}</small>` : "" };

// Tag pools as ledger rows: a glyph, the tag, how many mods it can roll.
const BENCH_GLYPHS = {
    life: '<path d="M8 14 2.5 8.6A3.2 3.2 0 0 1 8 4.4a3.2 3.2 0 0 1 5.5 4.2Z"/>',
    physical: '<path d="M3 13 11 5M5 3l8 8M10.5 2.5l3 3M2.5 10.5l3 3" stroke-width="1.6" fill="none"/>',
    fire: '<path d="M8 1.5c1 3 4 4.2 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 1.5.6 2.4 1.4 2.4C8.6 6 7 4 8 1.5Z"/>',
    cold: '<path d="M8 1.5v13M2.4 4.8l11.2 6.4M2.4 11.2l11.2-6.4M6.3 2.6 8 4.2l1.7-1.6M6.3 13.4 8 11.8l1.7 1.6" stroke-width="1.3" fill="none"/>',
    lightning: '<path d="M9.5 1 3.5 9h4L6 15l6.5-8.5h-4Z"/>',
    chaos: '<path d="M8 3.2c2.8 0 4.6 2 4.6 4.3S10.8 12 8.4 12 5 10.4 5 8.6 6.4 6 8.1 6s2.3 1.1 2.3 2.2-.8 1.6-1.6 1.6" stroke-width="1.4" fill="none"/>',
    speed: '<path d="M2.5 3.5 7 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" stroke-width="1.7" fill="none"/>',
    attack: '<path d="M13.5 2.5 6 10l-1.5-.2-.3-1.5 7.5-7.5h1.8ZM3 10.5l2.5 2.5M2 13.5l1.6-1.6" stroke-width="1.3" stroke-linejoin="round" fill="none"/>',
    caster: '<path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6Z"/>',
    critical: '<circle cx="8" cy="8" r="4.6" stroke-width="1.3" fill="none"/><path d="M8 1v4M8 11v4M1 8h4M11 8h4" stroke-width="1.3"/>',
    defence: '<path d="M8 1.5 13.5 3.5V8c0 3.2-2.4 5.4-5.5 6.5C4.9 13.4 2.5 11.2 2.5 8V3.5Z"/>',
    resistance: '<circle cx="8" cy="8" r="6" stroke-width="1.2" fill="none"/><circle cx="8" cy="8" r="3.2" stroke-width="1.2" fill="none"/><circle cx="8" cy="8" r="1"/>',
    attribute: '<path d="M8 2 14 13H2Z" stroke-width="1.4" stroke-linejoin="round" fill="none"/><circle cx="8" cy="9.5" r="1.3"/>'
};
const benchGlyph = tag => `<svg class="bw-glyph" viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" aria-hidden="true">${BENCH_GLYPHS[tag] || ""}</svg>`;
// rows: [{ tag, attrs, count, blocked, tip }]
function benchLedger(rows) {
    return `<div class="bw-ledger">${rows.map(({ tag, attrs, count, blocked, tip, selected }) => {
        const locked = !blocked && selected === undefined && benchLocked();
        return `<button class="bw-tag tag-${tag}${locked ? " locked" : ""}${selected ? " active" : ""}" ${attrs} ${blocked ? `disabled data-tip="${escapeHtml(blocked)}"` : `data-tip="${escapeHtml(tip)}"`}>${benchGlyph(tag)}<span>${MOD_TAGS[tag]}</span><small>${count ? `${count} mod${count === 1 ? "" : "s"}` : "None"}</small>${locked ? BENCH_LOCK : ""}</button>`
    }).join("")}</div>`
}

function benchCategoryBody(item, cat) {
    if (cat === "augment") {
        const cost = benchCost("augment"),
            blocked = hasAugmentedMod(item) ? "This item already has a Targeted Augmentation mod" : canAugment(item) ? benchShortfall(cost) : "No open prefix or suffix slots";
        return `<div class="bw-cost-line">Each ${benchCostHtml(cost)}</div>` + benchLedger(Object.keys(MOD_TAGS).map(tag => {
            const pool = augmentPool(item, tag);
            const fits = augmentKeys(item).filter(key => affixDefs[key].tags.includes(tag)).length;
            return { tag, attrs: `data-bench="augment" data-key="${tag}"`, count: pool.length, blocked: pool.length ? blocked : fits ? `Too few mods fit (${fits} of ${AUGMENT_MIN_POOL})` : "No mod of this tag fits", tip: pool.map(filterModLabel).join(" · ") }
        }))
    }
    if (cat === "target") {
        const cost = benchCost("target"),
            blocked = canBenchTargetReroll(item) ? benchShortfall(cost) : "Every mod is fractured";
        return `<div class="bw-cost-line">Each ${benchCostHtml(cost)}</div>` + benchLedger(Object.keys(MOD_TAGS).map(tag => {
            const count = benchTargetKeys(item, tag).length;
            return { tag, attrs: `data-bench="target" data-target="${tag}"`, count, blocked: count ? blocked : `No ${MOD_TAGS[tag]}-tagged mods can roll on this item`, tip: `Reroll every non-fractured mod, with at least one ${MOD_TAGS[tag]} mod` }
        }))
    }
    if (cat === "special") return benchSpecialBody(item);
    const open = maxMods(item) - item.mods.length,
        keys = benchCraftableKeys(item),
        replaced = benchReplacedMod(item);
    if (benchCraftFull(item)) return `<p class="bw-empty">Remove a crafted mod to craft again</p>`;
    if (!open && !replaced) return `<p class="bw-empty">No open modifier slot</p>`;
    if (!keys.length) return `<p class="bw-empty">Every mod that fits is already on it</p>`;
    return (replaced ? `<div class="bw-cost-line">Replaces ${escapeHtml(formatModPlain(replaced))}</div>` : "") + benchTierColumns(item, keys, "craft")
}

// Special Crafts: the unlocked meta-crafts, each with its choices (which prefix or suffix to lock, which tag to ban).
function benchSpecialBody(item) {
    const unlocked = Object.keys(SPECIAL_CRAFTS).filter(specialCraftUnlocked),
        replaced = benchReplacedMod(item),
        pickButton = (pick, label, blocked) => `<button class="bench-btn bw-pick${benchSelect === pick ? " active" : ""}" data-bench-select="${pick}" data-bench-cost="${escapeHtml(benchCostHtml(SPECIAL_CRAFTS[pick.split("|")[1]].cost))}" ${blocked ? `disabled data-tip="${escapeHtml(blocked)}"` : ""}><span class="bench-btn-label">${label}</span></button>`;
    const rows = unlocked.map(key => {
        const def = SPECIAL_CRAFTS[key],
            blocked = specialCraftBlocked(item, key),
            label = key !== "extraCraft" && replaced ? "Replace" : "Craft",
            head = `<span>${modSideTag({ key, special: true })}${escapeHtml(def.name)}</span>`;
        if (key === "banTag") return `<div class="bw-row one">${head}</div>` + benchLedger(Object.keys(MOD_TAGS).map(tag => ({
            tag, attrs: `data-bench-select="special|${key}|${tag}" data-bench-cost="${escapeHtml(benchCostHtml(def.cost))}"`, count: 1, blocked, tip: `Cannot roll ${MOD_TAGS[tag]} mods`, selected: benchSelect === `special|${key}|${tag}`
        }))).replace(/<small>1 mod<\/small>/g, "");
        return `<div class="bw-row one">${head}${pickButton(`special|${key}|`, label, blocked)}</div>`
    }).join("");
    return `<div class="bench-craft-list bw-list">${rows || `<p class="bw-empty">No Special Crafts yet</p>`}</div>`
}

// Under the card: Craft | Augment | Reroll | Special tabs. A Magic item takes only Targeted Augmentation.
const BENCH_CATS = { craft: "Craft", augment: "Augment", target: "Reroll", special: "Special" };
function benchCrafts(item) {
    const rare = craftsAsRare(item),
        cats = Object.entries(BENCH_CATS).filter(([cat]) => cat !== "special" || specialCraftsOpen()),
        cat = rare ? (cats.some(([key]) => key === benchDrop) ? benchDrop : "craft") : "augment";
    return `<section class="bw-crafts"><nav class="bag-tabs bw-cats">${cats.map(([key, label]) => `<button data-bench-drop="${key}" class="${key === cat ? "active" : ""}" ${!rare && key !== "augment" ? `disabled data-tip="Rare items only"` : ""}>${label}</button>`).join("")}</nav>
        ${cat === "craft" || cat === "special" ? benchApplyBar(item, cat) : ""}<div class="bw-cat-body">${benchCategoryBody(item, cat)}</div></section>`
}

// A Unique: the four Infusions side by side.
function renderUniqueBench(item) {
    const duplicates = infusionDuplicates(item),
        borrowedBlocked = infusionBlocked(item, "borrowed"),
        predictableBlocked = infusionBlocked(item, "predictable"),
        predictableCost = INFUSION_COSTS.predictable,
        card = (kind, name, text, body) => `<div class="bw-inf ${kind}"><b>${name}</b><p>${text}</p>${body}</div>`,
        borrowed = borrowedBlocked ? `<button class="bench-btn" disabled data-tip="${escapeHtml(borrowedBlocked)}"><span class="bench-btn-label">Infuse</span><small>Free</small></button>`
            : `<div class="bw-inf-list">${duplicates.map(other => { const armed = armedButton === `bench:${benchItemId}:borrowed:${other.id}`, locked = benchLocked(); return `<button class="bench-btn${armed ? " confirming" : ""}${locked ? " locked" : ""}" data-bench="infuse" data-key="borrowed" data-choice="${other.id}" data-bench-confirm="borrowed:${other.id}" data-tip="Consume this copy (item level ${other.itemLevel})"><span class="bench-btn-label">${armed ? "Confirm?" : `Consume iLvl ${other.itemLevel}`}</span><small>Free</small>${locked ? BENCH_LOCK : ""}</button>` }).join("")}</div>`,
        predictable = `<div class="bw-cost-line">Each ${benchCostHtml(predictableCost)}</div>` + benchLedger(Object.keys(MOD_TAGS).map(tag => {
            const count = infusionTagKeys(item, tag).length;
            return { tag, attrs: `data-bench="infuse" data-key="predictable" data-choice="${tag}"`, count, blocked: predictableBlocked || (count ? "" : `This Unique can't roll ${MOD_TAGS[tag]} mods`) || benchShortfall(predictableCost), tip: `Reroll its mods from its ${MOD_TAGS[tag]} mods · ${benchCostText(predictableCost)}` }
        }));
    return `<section class="bw-crafts bw-infuse"><h3 class="bw-sub">Unique Infusion</h3><div class="bw-inf-row">
        ${card("borrowed", "Borrowed", "Consume a duplicate. Reroll its unique effects, favouring high rolls.", borrowed)}
        ${card("unpredictable", "Unpredictable", "Reroll its random mods into Holy mods. Twists the Unique.", benchButton(`data-bench="infuse" data-key="unpredictable"`, "Infuse", INFUSION_COSTS.unpredictable, infusionBlocked(item, "unpredictable"), true))}
        ${card("predictable", "Predictable", "Reroll its random mods from the tag you choose.", predictable)}
        ${card("refusion", "Refusion", "Become another Unique of this slot. Twists the Unique.", benchButton(`data-bench="infuse" data-key="refusion"`, "Infuse", INFUSION_COSTS.refusion, infusionBlocked(item, "refusion"), true))}
    </div></section>`
}

// Atan's Slot clicked: its panel replaces the crafts, and the item's other lines dim.
function renderAtanBench(item) {
    const { side, mod, origin } = item.atan,
        rolled = origin === "rolled",
        tab = rolled ? "roll" : atanTab,
        sides = ["prefix", "suffix"].map(s => `<button class="${side === s ? "active" : ""}" data-atan-side="${s}" ${mod && side !== s ? `disabled data-tip="Empty the slot with a Void Mote to change its side"` : ""}>${s === "prefix" ? "Prefix" : "Suffix"}</button>`).join(""),
        tabs = [["craft", "Craft it"], ["roll", "Roll it"]].map(([t, label]) => `<button class="${tab === t ? "active" : ""}" data-atan-tab="${t}" ${t === "craft" && rolled ? `disabled data-tip="A Rolled slot can't be crafted over: only a Void Mote empties it"` : ""}>${label}</button>`).join("");
    let body;
    if (tab === "craft") {
        const keys = atanCraftKeys(item);
        body = keys.length ? benchApplyBar(item, "atan") + benchTierColumns(item, keys, "atan") : `<p class="bw-empty">No other ${side} fits this item</p>`
    } else {
        const targetCost = benchCost("target"), reason = benchShortfall(targetCost);
        body = `<div class="bw-atan-roll">${benchButton(`data-atan="roll" data-key=""`, "Havoc the slot", ATAN_ROLL_COST, "", Boolean(mod) && !rolled)}<span class="bw-cost-line">Targeted: each ${benchCostHtml(targetCost)}</span></div>` +
            benchLedger(Object.keys(MOD_TAGS).map(tag => {
                const count = atanRollPool(item, tag).length;
                return { tag, attrs: `data-atan="roll" data-key="${tag}"`, count, blocked: count ? reason : `No ${MOD_TAGS[tag]} ${side} fits this item`, tip: `Reroll the slot into a ${MOD_TAGS[tag]} ${side} · ${benchCostText(targetCost)}` }
            }))
    }
    const motes = mod ? `${rolled ? "" : ["sacred", "dominance", "divine"].map(type => benchButton(`data-atan="mote" data-key="${type}"`, `${benchCurrencyLabels[type]} Mote`, { gold: 0, [type]: 1 }, atanMoteReason(item, type))).join("")}${benchButton(`data-atan="void" data-key=""`, "Void the slot", { gold: 0, annulment: 1 }, "", true)}` : "";
    return `<section class="bw-crafts bw-atan"><div class="bw-atan-head"><h3 class="bw-sub">${moteIconHtml("mirror", "bw-atan-eye")}Atan's Slot</h3>
            <nav class="bag-tabs bw-cats">${sides}</nav><nav class="bag-tabs bw-cats">${tabs}</nav></div>
        <div class="bw-cat-body">${body}</div>
        <div class="bw-atan-foot">${motes}<button class="bw-back" data-atan-back>Whole item</button></div>
    </section>`
}

// An item tile on the Prep screen. Items the bench can't take are dimmed, with the reason as a tooltip.
function benchTile(item, attr, blocked = benchBlockedReason(item)) {
    return `<div class="bench-tile${blocked ? " blocked" : ""}${benchSearchClass(item)}" ${blocked ? `data-tip="${escapeHtml(blocked)}"` : `${attr}`}>${renderItemTile(item, true)}${blocked ? "" : `<span class="bw-put">Put on Worktable</span>`}</div>`
}

// Prep: your paperdoll beside your Inventory (4 wide), as real item tiles.
function renderBenchBrowse() {
    const carried = player.inventory.filter(item => !equippedSlotForItem(item)),
        pick = item => `data-bench-pick="${item.id}"`,
        doll = GEAR_SLOTS.filter(slot => heirloomSlotOpen(slot) && (!slot.startsWith("heirloom") || moteSeen("heirloom"))).map(slot => {
            const item = getEquippedItem(slot);
            return `<div class="doll-slot doll-${slot} ${item ? "filled" : ""}">${item ? benchTile(item, pick(item)) : `<span class="doll-empty">${slotLabels[slot]}</span>`}</div>`
        }).join("");
    return `<div class="bw-prep"><div class="paperdoll bench-doll">${doll}</div>
        <section class="bw-inv"><h3>Inventory <span class="tiny">${carried.length}/${INVENTORY_LIMIT}</span></h3><div class="bag-grid">${carried.map(item => benchTile(item, pick(item))).join("") + `<div class="bag-cell"></div>`.repeat(Math.max(0, INVENTORY_LIMIT - carried.length))}</div></section></div>`
}

// The Worktable: the Mote row, the item card centred with its actions on the right, the crafts under it.
function renderBenchWork(item) {
    if (!item) return renderBenchBrowse();
    const atan = benchAtanFocus && item.atan,
        slot = equippedSlotForItem(item),
        crafts = atan ? renderAtanBench(item) : infusable(item) ? renderUniqueBench(item) : benchCrafts(item);
    return `<div class="bw-top"><button class="bw-back" data-bench-back>← Prep</button><span class="bw-where">${escapeHtml(slot ? slotLabels[slot] : "Inventory")}</span>${atan ? "" : benchMoteBar(item)}</div>
        <div class="bw-stage">${benchCard(item)}${benchActions(item)}</div>${crafts}`
}

// ----- Interweaver tab -----
// Its layout and flow (two item panels around a chance panel: tick the mods you want, see the chance split by
// which base wins, the affix count odds, a breakdown and a 1,000-roll test) are adapted from Resimbinator
// (github.com/Maliffic/Resimbulator, MIT License, (c) 2026 Nicholas), using Gravewake's own Interweaver rules.
let weaveIds = [null, null], weaveWanted = new Set(), weaveBreakdown = false, weaveSim = null, weaveResult = null;

function weaveItems() {
    const usable = id => { const item = getItem(id); return item && player.inventory.includes(item) && weaveable(item) ? item : null };
    let [first, second] = weaveIds.map(usable);
    if (!first || (second && !interweavePartners(first).includes(second))) second = null;
    weaveIds = [first?.id ?? null, second?.id ?? null];
    return [first, second]
}

// "itemId:modIndex" for every ticked mod that still exists.
const weaveWantedMods = items => items.filter(Boolean).flatMap(item => interweaveMods(item).filter(mod => weaveWanted.has(`${item.id}:${item.mods.indexOf(mod)}`)));
const weavePercent = chance => `${(chance * 100).toFixed(chance > 0 && chance < .001 ? 3 : 1)}%`;

function weavePanel(item, slot, other) {
    const label = `Item ${slot + 1}`;
    if (!item) {
        const choices = slot === 0 ? benchCandidates().filter(weaveable) : other ? interweavePartners(other) : [];
        return `<section class="weave-panel"><h3>${label}</h3>${slot === 1 && !other ? `<p class="tiny">Choose Item 1 first.</p>` :
            choices.length ? `<p class="tiny">${slot === 0 ? "Choose a Magic or Rare item from your gear or Inventory." : "Choose a second item of the same kind."}</p><div class="weave-choices">${choices.map(entry => benchTile(entry, `data-weave-pick="${slot}:${entry.id}"`, "")).join("")}</div>` :
            `<p class="tiny">${slot === 0 ? "You have no Magic or Rare gear the Interweaver can take." : "The crucible waits for a second item of the same kind."}</p>`}</section>`
    }
    const pool = interweaveMods(item),
        rows = modsBySide(item.mods).map(({ mod, index }) => {
            if (!pool.includes(mod)) return `<div class="weave-mod lost" data-tip="Crafted mods never carry over">${formatMod(mod)}</div>`;
            const key = `${item.id}:${index}`,
                note = mod.fractured ? "Always carries over" : other && !interweaveFits(mod, other) ? "Only kept if this item is the base: it can't roll on the other one" : "";
            return `<button class="weave-mod${weaveWanted.has(key) ? " wanted" : ""}${benchSearchRe() ? benchSearchHit(mod) ? " hit" : " dim" : ""}" data-weave-mod="${key}" aria-pressed="${weaveWanted.has(key)}"><span class="weave-check">${weaveWanted.has(key) ? "✓" : ""}</span><span>${formatMod(mod)}${note ? `<small>${escapeHtml(note)}</small>` : ""}</span></button>`
        }).join("");
    return `<section class="weave-panel"><div class="weave-panel-head"><h3>${label}</h3><button data-weave-clear="${slot}">Change</button></div>
        <div class="bench-item item ${item.rarity.toLowerCase()}">
            <strong class="item-name">${escapeHtml(item.name)}</strong>
            <span class="item-rarity">${item.rarity} · ${atanTouchedMark(item)}iLvl ${item.itemLevel || 1}${equippedSlotForItem(item) ? " · Equipped" : ""}</span>
            <span class="item-slot">${escapeHtml(slotLabels[item.slot])}${item.type ? ` · ${escapeHtml(item.type)}` : ""}${basePercentileTag(item)}</span>
            <div class="mods">${item.base.length ? `<div class="base-mods">${formatBaseMods(item).join("<br>")}</div>` : ""}${rows || `<p class="tiny">No mods.</p>`}</div>
        </div><p class="tiny">Tick the mods you want to keep.</p></section>`
}

// Chance of each final prefix or suffix count, e.g. 0p 1p 2p.
function weaveCounts(counts, tag) {
    return `<div class="weave-counts">${[0, 1, 2].map(n => `<div class="${counts[n] ? "" : "none"}"><small>${n}${tag}</small><b>${Math.round((counts[n] || 0) * 100)}%</b></div>`).join("")}</div>`
}

function weaveBreakdownHtml(first, second, wanted) {
    return [first, second].map(base => {
        const pool = interweavePool(first, second, base),
            mods = [...interweaveMods(first), ...interweaveMods(second)],
            sides = ["prefix", "suffix"].map(side => {
                const size = pool.filter(mod => modSide(mod) === side).length,
                    kept = [];
                (size ? INTERWEAVE_COUNT_ODDS[Math.min(size, 6)] : [1]).forEach((chance, n) => { const k = Math.min(n, maxSideMods(base)); kept[k] = (kept[k] || 0) + chance });
                return `${side === "prefix" ? "Prefixes" : "Suffixes"}: ${size} in the pool → ${kept.map((chance, n) => `${n}: ${Math.round(chance * 100)}%`).join(", ")}`
            });
        return `<div class="weave-break"><h4>If ${escapeHtml(base.name)} is the base (50%)</h4>
            <ul>${mods.map(mod => `<li class="${pool.includes(mod) ? "ok" : "no"}">${pool.includes(mod) ? "✓" : "✗"} ${escapeHtml(formatModPlain(mod))}${wanted.includes(mod) ? " <b>(wanted)</b>" : ""}${pool.includes(mod) ? "" : ` <small>can't roll on this base</small>`}</li>`).join("")}</ul>
            <p class="tiny">${sides.join("<br>")}</p></div>`
    }).join("") + `<p class="tiny">Fractured mods carry over, crafted mods never do. Item level: ${Math.min(Math.floor(((first.itemLevel || 1) + (second.itemLevel || 1)) / 2) + 2, Math.max(first.itemLevel || 1, second.itemLevel || 1))}.</p>`
}

function weaveStats(first, second) {
    const result = weaveResult && getItem(weaveResult.id),
        resultHtml = result ? `<div class="weave-result"><h4>From the crucible ${weaveResult.wanted ? `<span class="${weaveResult.hit ? "weave-hit" : "weave-miss"}">${weaveResult.hit ? "Every wanted mod kept" : "Missed a wanted mod"}</span>` : ""}</h4>${benchItemText(result, false)}</div>` : "";
    if (!first || !second) return `<section class="weave-stats"><p class="interweave-flavor tiny">${escapeHtml(INTERWEAVE_FLAVOR)}</p><p class="tiny">Choose two Magic or Rare items of the same kind to see the odds. One of them is picked at random as the base and the other is destroyed.</p>${resultHtml}</section>`;
    const blocked = interweaveBlocked(first, second);
    if (blocked) return `<section class="weave-stats"><div class="weave-warning"><b>Can't interweave</b><p class="tiny">${escapeHtml(blocked)}.</p></div>${resultHtml}</section>`;
    const wanted = weaveWantedMods([first, second]),
        odds = interweaveOdds(first, second, wanted),
        cost = interweaveCost(first, second);
    return `<section class="weave-stats">
        <span class="tile-kicker">Chance</span>
        <div class="weave-chance">${weavePercent(odds.chance)}</div>
        <p class="tiny">${wanted.length ? `${wanted.length} wanted mod${wanted.length === 1 ? "" : "s"}` : "No mods ticked yet"} · <button class="link-button" data-weave-breakdown>${weaveBreakdown ? "hide breakdown" : "show breakdown"}</button></p>
        ${wanted.length ? `<div class="weave-split">${[first, second].map((base, i) => `<div><small>Base ← Item ${i + 1}</small><b>${weavePercent(odds.byBase[i])}</b></div>`).join("")}</div>` : ""}
        <div class="weave-cost"><span>Cost per try</span><b class="bench-gold">${cost.gold.toLocaleString()}g</b>${wanted.length && odds.chance > 0 ? `<span>Expected</span><b class="bench-gold">~${formatCount(Math.round(cost.gold / odds.chance))}g</b>` : ""}</div>
        ${first.atan || second.atan ? `<p class="tiny">${first.atan && second.atan ? "Both items hold an empty Atan's Slot: the result keeps one, and the other is lost." : "The result keeps the empty Atan's Slot."}</p>` : ""}
        <h4>Expected affix counts</h4>
        ${weaveCounts(odds.counts.prefix, "p")}${weaveCounts(odds.counts.suffix, "s")}
        ${weaveBreakdown ? `<div class="weave-breakdown">${weaveBreakdownHtml(first, second, wanted)}</div>` : ""}
        <div class="weave-buttons">
            ${benchButton(`data-bench="interweave" data-first="${first.id}" data-partner="${second.id}"`, "Interweave", cost, "", true)}
            <button data-weave-sim>Test 1,000 rolls</button>
        </div>
        ${weaveSim ? `<div class="weave-sim"><h4>1,000 test rolls <small class="tiny">(nothing spent)</small></h4>${wanted.length ? `<p>Kept every wanted mod <b>${weaveSim.hits}</b> times (${weavePercent(weaveSim.hits / weaveSim.total)})${weaveSim.hits ? `, about 1 in ${Math.round(weaveSim.total / weaveSim.hits)}` : ""}.</p>` : ""}${weaveCounts(weaveSim.prefix.map(n => n / weaveSim.total), "p")}${weaveCounts(weaveSim.suffix.map(n => n / weaveSim.total), "s")}</div>` : ""}
        ${resultHtml}
    </section>`
}

function renderWeaver() {
    const [first, second] = weaveItems();
    return `<div class="weave-layout">${weavePanel(first, 0, second)}${weaveStats(first, second)}${weavePanel(second, 1, first)}</div>`
}

// Dry runs of the crucible on the two chosen items: nothing is paid or changed.
function testInterweave() {
    const [first, second] = weaveItems();
    if (!first || !second || interweaveBlocked(first, second)) return;
    const wanted = weaveWantedMods([first, second]),
        sim = { total: 1000, hits: 0, prefix: [0, 0, 0], suffix: [0, 0, 0] };
    for (let i = 0; i < sim.total; i++) {
        const { mods } = interweaveRoll(first, second);
        if (wanted.every(mod => mods.includes(mod))) sim.hits++;
        ["prefix", "suffix"].forEach(side => sim[side][Math.min(2, mods.filter(mod => modSide(mod) === side).length)]++)
    }
    weaveSim = sim;
    renderBench()
}

// Interweaves the two chosen items, then keeps the result in Item 1 so it can go straight back in.
function commitInterweave(firstId, secondId) {
    const [first, second] = [getItem(firstId), getItem(secondId)],
        wanted = first && second ? weaveWantedMods([first, second]).map(mod => mod.key) : [];
    benchInterweave(firstId, secondId);
    const survivors = [first, second].filter(item => item && getItem(item.id));
    if (survivors.length !== 1) return; // nothing was woven
    const [result] = survivors;
    weaveResult = { id: result.id, wanted: wanted.length, hit: wanted.every(key => result.mods.some(mod => mod.key === key)) };
    weaveIds = [result.id, null];
    weaveWanted.clear();
    weaveSim = null;
    renderBench()
}

function renderBench() {
    if (el("benchModal").hidden) return;
    const item = benchItem(),
        weaver = interweaveUnlocked();
    if (!item) { benchItemId = null; benchFracturePick = benchRemoveMode = benchAtanFocus = false }
    if (!weaver) benchTab = "bench";
    setHtml("benchTabs", weaver ? ["bench", "weaver"].map(tab => `<button data-bench-tab="${tab}" class="${benchTab === tab ? "active" : ""}">${tab === "bench" ? "Crafting Bench" : "Interweaver"}</button>`).join("") : "");
    el("benchTabs").hidden = !weaver;
    el("benchSearch").closest(".bw-search").classList.toggle("has", Boolean(benchSearch.trim()));
    // Rebuilding the window resets a scrolled Craft list to the top, which would pull the button
    // you just clicked out from under the cursor, so the same list keeps its scroll.
    const list = el("benchWork").querySelector(".bench-craft-list"),
        listKey = `${benchTab}:${benchItemId}:${benchDrop}:${benchAtanFocus}:${atanTab}`,
        listScroll = list && listKey === benchListKey ? list.scrollTop : 0;
    setHtml("benchWork", benchTab === "weaver" ? renderWeaver() : renderBenchWork(item));
    const rebuilt = el("benchWork").querySelector(".bench-craft-list");
    if (rebuilt) rebuilt.scrollTop = listScroll;
    benchListKey = listKey
}

// Identified uniques show their base type under the name, as in PoE.
const uniqueBaseLine = item => item.rarity === "Unique" && !item.unidentified && item.baseName ? `<span class="item-base">${escapeHtml(item.baseName)}</span>` : "";

function renderItemCard(item) {
    if (isMapItem(item)) return renderMapCard(item);
    const equipped = equippedSlotForItem(item) !== undefined,
        mods = itemModsHtml(item),
        isCorrupted = item.corrupted,
        equippedSlot = equippedSlotForItem(item),
        slotLabel = item.slot === "weapon" ? `${escapeHtml(item.type)} (${item.hands === 2 ? "2H" : "1H"})${weaponDamageLabel(item) ? ` · <b class="weapon-damage">${weaponDamageLabel(item)}</b>` : ""}` : `${slotLabels[item.slot] || item.slot}${item.type && !["Ring", "Amulet", "Belt", "Boots", "Gloves", "Helmet"].includes(item.type) ? ` · ${escapeHtml(item.type)}` : ""}`,
        showOffhandButton = !equipped && item.slot === "weapon" && canGoInOffhand(item),
        levelLock = item.unidentified ? `disabled data-tip="Identify it first"` : !equipped && player.level < requiredLevel(item) ? `disabled data-tip="Requires level ${requiredLevel(item)}"` : !equipped && !meetsAttributeRequirement(item) ? `disabled data-tip="Requires ${attributeRequirementText(item)}"` : "",
        identify = item.unidentified && !isInWarband(item) && !isReadOnlyItem(item) ? `<button class="identify-button" data-action="identify" data-id="${item.id}" ${player.gold < identifyCost(item) ? `disabled data-tip="Not enough gold"` : ""}>Identify [${identifyCost(item).toLocaleString()}g]</button>` : "";
    const legendary = isLegendary(item) && !item.unidentified;
    return `<div class="item-card"><article class="item ${item.rarity.toLowerCase()}${legendary ? " legendary" : ""} ${equipped?"equipped":""} ${isCorrupted?"corrupted":""} ${item.mirrored?"mirrored":""} ${item.atan?"reflected":""} ${item.unidentified?"unidentified":""}">
            ${itemTopBar(item)}
            <strong class="item-name">${escapeHtml(item.name)}</strong>${uniqueBaseLine(item)}
            <span class="item-rarity">${legendary ? "Legendary Unique" : item.rarity}${item.unidentified?` • <span class="unidentified-tag">Unidentified</span>`:""}${isCorrupted?` • <span class="twisted-tag">Twisted</span>`:""}${item.mirrored?` • <span class="mirrored-tag" data-tip="Mirrored: an exact copy that can't be modified in any way">Mirrored</span>`:""}${equipped?` • Equipped${equippedSlot === "offhand" && item.slot === "weapon" ? " (Off-hand)" : ""}`:""}</span>
            <span class="item-slot">${slotLabel}${basePercentileTag(item)}</span>
            <div class="mods">${item.unidentified ? `${mods}${identify}` : `${mods}${uniqueEffectHtml(item)}${item.flavor?`<span class="tiny unique-flavor">${escapeHtml(item.flavor)}</span>`:""}`}</div>
            <div class="item-actions">${isReadOnlyItem(item) ? "" : isInWarband(item) ? `<button data-action="withdraw" data-id="${item.id}">Take to Inventory</button>` : `
                <button data-action="equip" data-id="${item.id}" ${levelLock}>${equipped?"Unequip":showOffhandButton?"Main Hand":"Equip"}</button>
                ${showOffhandButton?`<button data-action="equip-offhand" data-id="${item.id}" ${levelLock}>Off-hand</button>`:""}
                ${!equipped && !el("hoardModal").hidden && chestAccepts(chestTab, item) ? `<button data-action="deposit" data-id="${item.id}">Store in War Chest</button>` : ""}`}
            </div>
        </article></div>`
}

function renderInventory() {
    const carried = player.inventory.filter(item => !equippedSlotForItem(item));
    el("inventoryCount").textContent = `${carried.length}/${INVENTORY_LIMIT}`;
    // Near full turns the count ember, full turns the tab red: a glance says whether loot is being lost.
    const full = carried.length >= INVENTORY_LIMIT;
    el("inventoryCount").classList.toggle("near-full", !full && carried.length >= INVENTORY_LIMIT - 4);
    el("inventoryCount").parentElement.classList.toggle("bag-full", full);
    el("inventoryCount").parentElement.dataset.tip = full ? `Your Inventory is full: ${OVERBURDENED_BLOCK.toLowerCase()}` : "";
    if (!full) clearCritical("bagfull");
    const unidentified = unidentifiedPackItems().length,
        identifyTotal = identifyAllCost();
    el("identifyAllButton").textContent = unidentified ? `Identify All [${identifyTotal.toLocaleString()}g]` : "Identify All";
    el("identifyAllButton").disabled = !unidentified || player.gold < identifyTotal;
    el("identifyAllButton").dataset.tip = unidentified && player.gold < identifyTotal ? "Not enough gold" : "";
    el("sellUnidentifiedButton").textContent = armedButton === "sellUnidentified" ? `Confirm sell ${unidentified}?` : "Sell All Unidentified";
    el("sellUnidentifiedButton").classList.toggle("confirming", armedButton === "sellUnidentified");
    el("sellUnidentifiedButton").disabled = !unidentified;
    [["sellNormalButton", "sellNormal", "Normal", "Sell All Normal"], ["sellMagicButton", "sellMagic", "Magic", "Sell All Magic"], ["sellAllButton", "sellAll", "all", "Sell All"]].forEach(([id, key, kind, label]) => {
        const count = sellablePackItems(kind).length, armed = armedButton === key;
        el(id).textContent = armed ? `Confirm sell ${count}?` : label;
        el(id).classList.toggle("confirming", armed);
        el(id).disabled = !count
    });
    [["sellMapNormalButton", "sellMapNormal", "Normal", "Sell All Normal"], ["sellMapMagicButton", "sellMapMagic", "Magic", "Sell All Magic"], ["sellMapRareButton", "sellMapRare", "Rare", "Sell All Rare"], ["sellMapKeysButton", "sellMapKeys", "key", "Sell All Keys"]].forEach(([id, key, kind, label]) => {
        const count = sellableMaps(kind).length, armed = armedButton === key;
        el(id).textContent = armed ? `Confirm sell ${count}?` : label;
        el(id).classList.toggle("confirming", armed);
        el(id).disabled = !count
    });
    el("lootFilterList").querySelectorAll("[data-loot-filter]").forEach(option => {
        const on = option.dataset.lootFilter === player.lootFilter;
        option.classList.toggle("active", on);
        if (on) el("lootFilterButton").textContent = option.textContent
    });
    el("customFilterState").textContent = getLootFilter().enabled ? "On" : "Off";
    setHtml("paperdoll", renderAuraSlot() + GEAR_SLOTS.filter(slot => heirloomSlotOpen(slot) && (!slot.startsWith("heirloom") || moteSeen("heirloom"))).map(renderPaperdollSlot).join("") + (runeSlotOpen(0) ? renderRunePanel() : ""));
    renderMinionPanel();
    // Worn items count toward the pack limit, so the grid shows that many fewer empty cells.
    setHtml("inventoryGrid", carried.map(item => renderItemTile(item, true, true)).join("") + `<div class="bag-cell"></div>`.repeat(Math.max(0, INVENTORY_LIMIT - carried.length)));
    renderMapStash();
    showBag(inventoryBag);
    setHtml("currencyList", `<div class="loot-row loot-gold"><span>Gold</span><b>${player.gold.toLocaleString()}</b></div>` + renderMoteGrid());
    const treasures = Object.keys(treasureDefs).filter(key => player.treasures[key] > 0);
    setHtml("treasureList", !treasures.length ? `<p class="loot-hint">None yet. Monsters rarely drop coin purses, Motebags and relic boxes.</p>` :
        treasures.map(key => `<div class="loot-row loot-treasure${treasureDefs[key].chero ? ` ${key}` : ""}" data-treasure="${key}" data-tip="${escapeHtml(`${treasureDefs[key].flavor}\nRight-click to open.`)}"><span>${treasureIcon(key)}${escapeHtml(treasureDefs[key].name)}</span><b>${formatCount(player.treasures[key])}</b></div>`).join("") +
        `<p class="loot-hint">Right-click a Treasure to open it, Shift-right-click to open them all.</p>`);
    renderItemTooltip()
}

// ----- Runic Supports: the paperdoll rune table and its window -----
const runeSlotName = i => i === SEAL_RUNE_SLOT ? "Imperial Rune" : i ? `Secondary Rune ${i}` : "Core Rune";
let runeWindow = { slot: null, collection: false, view: "all", search: "" };

const runeTitle = (key, heading) => `${heading}\n${runeDef(key).name}${runeDef(key).chase ? " (chase)" : ""}\n${runeLines(key).join("\n")}`;
const runeIconState = (key, i) => runeDef(key).chase ? "chase" : i === SEAL_RUNE_SLOT ? "seal" : "set";
// The combat column's rune setup under Equipped Skill: each working rune's circle and what it does.
function skillRunesHtml() {
    return activeRunes().length ? player.runes.slots.map((rune, i) => {
        const def = rune && runeSlotOpen(i) && runeDef(rune);
        if (!def || (def.core && def.skill !== coreSkillKey(player.skill))) return "";
        const title = runeTitle(rune, runeSlotName(i));
        return `<p data-tip="${escapeHtml(title)}"><em>${i ? "" : "Core:"}</em><span class="skill-rune${i ? "" : " skill-rune-core"}">${runeIconSvg(rune, runeIconState(rune, i))}</span><span>- ${escapeHtml(runeLines(rune).join("; "))}</span></p>`
    }).join("") : ""
}

// The rune table in the paperdoll: the skill's name, then one row per slot (Core first; the Imperial Rune's row only
// while Haureth's Chain of Office is worn): the rune's circle, its name, and ↻ to respec that slot (click twice, Town
// only). Collection is docked to the table's floor and rises out of it while the pointer is on the table (styles.css).
const RUNE_RESPEC_ICON = `<svg viewBox="-8 -8 16 16" aria-hidden="true"><path d="M5.2 -3.1A6 6 0 1 0 6 1.2M6.6 -6.4L5.6 -2.6L1.9 -3.6"/></svg>`;
// The paperdoll's aura socket (bottom right): the gem of the aura you hold, its name and what it reserves. A click
// opens the Auras window over the paperdoll (open while auraPickerOpen): every aura's gem, effect and reservation.
let auraPickerOpen = false;
const auraReserveText = key => `Reserves ${Math.round(auraReservePct(key) * 100)}% ${usingBloodMagic() ? "Life" : "Mana"}`;

// What an aura does at its level, and at the next Milestone's (for its tooltip).
function auraLevelTip(key) {
    const level = auraLevel();
    return `${auraTitle(key)}: ${auraText(key).join(", ")}`
        + (level < AURA_MAX_LEVEL ? `\n${auraTitle(key, level + 1)} at level ${(level + 1) * MILESTONE_EVERY}: ${auraText(key, level + 1).join(", ")}` : "\nFull strength.")
}

// Choir-Bound Pendant: the socket splits in two halves (auraPickerSlot: the half whose Auras window is open).
let auraPickerSlot = 0;
const socketAura = slot => slot ? (secondAuraOpen() && auras[player.aura2] ? player.aura2 : null) : auraDef() ? player.aura : null;
function renderAuraSlot() {
    if (!auraLevel()) return `<div class="doll-aura locked" data-tip="Auras open at level ${MILESTONE_EVERY} and grow stronger at each Milestone.">${auraGem(null)}<b class="aura-name none">Opens at level ${MILESTONE_EVERY}</b></div>`;
    const split = secondAuraOpen();
    if (!split) auraPickerSlot = 0;
    const key = socketAura(auraPickerSlot),
        half = (k, attrs, cls) => `<div class="${cls}${k ? " on" : ""}" style="${auraLookVars(k)}" ${attrs} data-tip="${escapeHtml(k ? `${auraLevelTip(k)}\nClick to change your aura.` : "Click to hold an aura.")}">${auraGem(k)}`
            + `<b class="aura-name${k ? "" : " none"}">${k ? escapeHtml(auraTitle(k)) : "Empty Socket"}</b>${k ? `<span class="aura-reserve">${auraReserveText(k)}</span>` : ""}</div>`,
        slot = split ? `<div class="doll-aura split${auraPickerOpen ? " open" : ""}">${[0, 1].map(i => half(socketAura(i), `data-aura-slot="${i}"`, `aura-half${auraPickerOpen && auraPickerSlot === i ? " open" : ""}`)).join("")}</div>`
            : half(key, "data-aura-slot", `doll-aura${auraPickerOpen ? " open" : ""}`);
    if (!auraPickerOpen) return slot;
    const option = k => {
        const blocked = auraBlocked(k, auraPickerSlot), held = k === key;
        return `<button type="button" class="aura-option${held ? " on" : ""}${blocked ? " blocked" : ""}" style="${auraLookVars(k)}" data-aura-pick="${k}"${blocked ? ` aria-disabled="true"` : ""} data-tip="${escapeHtml(`${blocked ? `${blocked}\n` : ""}${auraLevelTip(k)}`)}">`
            + `${auraGem(k)}<b>${escapeHtml(auraTitle(k))}</b><span class="aura-effect">${auraText(k).map(line => keywordMarkup(escapeHtml(line))).join("<br>")}</span><small>${auraReserveText(k)}</small></button>`
    };
    return slot + `<div class="aura-veil" data-aura-close></div><div class="aura-window" role="dialog" aria-label="Auras"><div class="aura-head"><h2>Auras</h2><p>${split ? "Hold one in each socket" : "Hold one at a time"} · Each Milestone raises them a level, up to V at level 50</p>`
        + `<button type="button" class="aura-x" data-aura-close aria-label="Close">✕</button></div><div class="aura-grid">${Object.keys(auras).map(option).join("")}</div>`
        + `<div class="aura-foot"><button type="button" class="aura-release" data-aura-pick=""${key ? "" : " disabled"}>Release Aura</button></div></div>`
}

function setAuraPickerOpen(open, slot = auraPickerSlot) {
    if (auraPickerOpen === open && auraPickerSlot === slot) return;
    auraPickerOpen = open;
    auraPickerSlot = slot;
    renderAll()
}

function renderRunePanel() {
    ensureRuneOffers();
    const skill = skills[player.skill], name = getSkillStats(player.skill).name,
        skillTip = `${name}\n${skill.tags.join(" · ")}\n${fmtNum(1000 / skill.cooldown)} uses/sec · ${skill.mana} Mana · ${skillWeaponLabel(skill)}`,
        rows = player.runes.slots.map((rune, i) => {
            if (i === SEAL_RUNE_SLOT && !runeSlotOpen(i)) return "";
            const open = runeSlotOpen(i),
                heading = `${runeSlotName(i)} · ${i === SEAL_RUNE_SLOT ? "Haureth's Chain of Office" : `Milestone level ${runeSlotLevel(i)}`}`,
                state = !open ? "locked" : rune ? runeIconState(rune, i) : "pending",
                title = !open ? `${heading}\nRequires Level ${runeSlotLevel(i)}.` : rune ? runeTitle(rune, heading) : `${heading}\nClick to choose a rune.`,
                label = rune ? runeDef(rune).name.replace(/^Rune of (the )?/, "") : open ? "Choose a rune" : `Requires Level ${runeSlotLevel(i)}`;
            let respec = `<span></span>`;
            if (rune) {
                const cost = runeRespecCost(i), armed = armedButton === `rune:${i}`,
                    blocked = player.combatActive ? "Town only" : player.gold < cost ? `Not enough gold (${cost.toLocaleString()})` : "",
                    tip = `Respec ${runeSlotName(i)} · ${cost.toLocaleString()} gold\n${blocked || (armed ? "Click again to respec." : i ? "Click twice: empties the slot to choose again." : "Click twice: empties the slot to choose any of your skill's Core Runes (its signature once found).")}`;
                respec = `<button type="button" class="rune-row-respec${armed ? " confirming" : ""}" data-rune-respec-slot="${i}" data-tip="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}" ${blocked ? "disabled" : ""}>${RUNE_RESPEC_ICON}</button>`
            }
            return `<div class="rune-row rune-row-${state}" data-rune-slot="${i}" data-tip="${escapeHtml(title)}"><span class="rune-row-icon">${runeIconSvg(rune, state)}</span><span class="rune-row-name">${escapeHtml(label)}</span>${respec}</div>`
        }).join(""),
        info = `Runic Supports: your skill's six-link.\nEach Milestone (every ${MILESTONE_EVERY} levels) opens a row.\nThe Core Rune (top row) is the engine of your skill: your first pick is from ${RUNE_OFFERS} of your skill's Core Runes at random (reroll the offer for ${RUNE_REROLL_GOLD.map(cost => cost.toLocaleString()).join(", then ")} gold). Respec it to choose any of them (its signature rune once found). Changing skill removes it, and the new skill's first pick is random again.\nSecondary Runes (the rows below) are your free choice from every rune, and work with any skill. Each one's power depends on your build: what your skill, Core Rune, tree, Path and items do.\nChase Runes are never offered: you find them, and they join your Rune Collection.\nRunes level up with you: their numbers grow from ${Math.round(RUNE_MIN_SCALE * 100)}% at level ${MILESTONE_EVERY} to full at level ${MAX_LEVEL}.\nRunic explosions hit the next pack for ${Math.round(RUNE_EXPLODE_SHARE * 100)}% of the slain pack's maximum Life.\nRespec a row with its ↻ (Town only): ${RUNE_RESPEC_GOLD.core.toLocaleString()} gold for the Core Rune, ${RUNE_RESPEC_GOLD.secondary.toLocaleString()} gold for each Secondary Rune.`;
    return `<div class="doll-runes"><div class="rune-head"><b data-tip="${escapeHtml(skillTip)}" tabindex="0">${escapeHtml(name)}</b><span class="rune-info" data-tip="${escapeHtml(info)}" aria-label="${escapeHtml(info)}" tabindex="0">i</span></div>`
        + `<div class="rune-rows">${rows}</div>`
        + `<div class="rune-dock"><button type="button" class="rune-collection" data-rune-collection data-tip="Rune Collection: your chase runes, found and still to find">Collection</button></div></div>`
}

function openRuneWindow(slot = null, collection = false) {
    hideItemTooltip(true);
    runeWindow = { slot, collection, view: runeWindow.view, search: "" };
    el("runeModal").hidden = false;
    renderRuneWindow()
}

function closeRuneWindow() { el("runeModal").hidden = true }

const runeCard = (key, action = "", extraClass = "", attrs = "") => `<article class="rune-card${runeDef(key).chase ? " chase" : ""}${extraClass}"${attrs}><h3>${escapeHtml(runeDef(key).name)}${runeDef(key).chase ? ` <span class="rune-tag">Chase</span>` : ""}</h3><ul>${runeLines(key).map(line => `<li>${keywordMarkup(escapeHtml(line))}</li>`).join("")}</ul>${action}</article>`;

// The Rune Collection: every chase rune, found or not, by where it is found.
function runeCollectionHtml() {
    const found = chaseRuneKeys().filter(runeFound).length;
    return `<p class="tiny">Chase Runes are never offered: you find them. Each find stays in this character's collection and can be socketed in any Secondary slot. ${found} of ${chaseRuneKeys().length} found.</p>`
        + signatureCollectionHtml()
        + Object.entries(CHASE_FIND_TEXT).map(([kind, text]) => `<h3 class="rune-cat">${kind === "act" ? "The Act Zones" : "Boss Keys and the Labyrinth Depths"}</h3><p class="tiny">${text}</p><div class="rune-offers">${chaseRuneKeys().filter(key => secondaryRunes[key].find === kind).map(key => runeCard(key, runeFound(key) ? `<p class="rune-found">Found${player.runes.slots.includes(key) ? " · socketed" : ""}</p>` : `<p class="rune-found">Not found yet</p>`, runeFound(key) ? "" : " rune-unfound")).join("")}</div>`).join("")
}

// The equipped skill's signature Core Rune, found or not.
function signatureCollectionHtml() {
    const key = `${coreSkillKey(player.skill)}:signature`;
    if (!runeDef(key)) return "";
    const found = runeFound(key);
    return `<h3 class="rune-cat">Signature Rune · ${escapeHtml(getSkillStats(player.skill).name)}</h3><p class="tiny">Your skill's own Core Rune. Find it wherever Chase Runes turn up, or pick it from a random Core offer, where it is rare. Once found, respeccing your Core Rune can choose it.</p>`
        + `<div class="rune-offers">${runeCard(key, `<p class="rune-found">${found ? `Found${player.runes.slots[0] === key ? " · socketed" : ""}` : "Not found yet"}</p>`, found ? "" : " rune-unfound")}</div>`
}

function renderRuneWindow() {
    if (!player || el("runeModal").hidden || (!runeWindow.collection && runeWindow.slot === null)) return;
    const slots = player.runes.slots,
        slotName = i => i ? runeSlotName(i) : `Core Rune · ${getSkillStats(player.skill).name}`;
    let title, body;
    if (runeWindow.collection) {
        title = "Rune Collection";
        body = runeCollectionHtml()
    } else {
        const i = runeWindow.slot,
            rune = slots[i];
        title = slotName(i);
        ensureRuneOffers();
        const cost = runeRerollCost(i), left = RUNE_REROLL_GOLD.length - player.runes.rerolls[i], armed = armedButton === `rune-reroll:${i}`,
            blocked = cost === undefined ? "Respec this rune later to reset rerolls" : player.gold < cost ? "Not enough gold" : "",
            reroll = `<div class="rune-reroll"><span class="tiny">${left ? `${left} of ${RUNE_REROLL_GOLD.length} rerolls left` : "No rerolls left"}</span><button type="button" data-rune-reroll="${i}" class="${armed ? "confirming" : ""}" ${blocked ? `disabled data-tip="${blocked}"` : `data-tip="Click twice: replaces this offer with ${RUNE_OFFERS} new runes"`}>${cost === undefined ? "Reroll" : armed ? "Confirm reroll?" : `Reroll · ${cost.toLocaleString()}g`}</button></div>`;
        const coreKeys = !i && !rune ? coreRuneChoices() : [], gains = coreKeys.length ? coreRuneGains(coreKeys) : {},
            gainNote = key => gains[key] >= 1 + RUNE_RECOMMEND_GAIN ? `<p class="rune-found">About +${Math.round((gains[key] - 1) * 100)}% damage for your build</p>` : "",
            choose = key => runeCard(key, `${gainNote(key)}<button type="button" data-rune-pick="${key}" data-rune-pick-slot="${i}">Choose</button>`),
            choices = i ? runeChoices(i) : [];
        body = rune ? runeCard(rune) + `<p class="tiny">To change it, click its ↻ on the rune table twice (in Town).</p>` :
            i ? runeChoiceHtml(i, choices) :
            `<p class="tiny">${player.runes.coreChoice ? "Choose any of your skill's Core Runes." : "Choose one."} It stays until you respec it or change skill.</p><div class="rune-offers">${coreKeys.map(choose).join("")}</div>${player.runes.coreChoice ? "" : reroll}`
    }
    el("runeModalTitle").textContent = title;
    setHtml("runeWindowBody", body);
    filterRuneChoices()
}

// A Secondary slot's choices: the search bar, the All Runes / Recommended Runes buttons on the window's side,
// and the runes by category (All) or by what your skill and Core Rune do with them (Recommended).
function runeChoiceHtml(i, choices) {
    const recommended = runeWindow.view === "recommended",
        searchText = key => [runeDef(key).name, ...runeLines(key), RUNE_CATEGORIES.find(([cat]) => cat === secondaryRunes[key].cat)?.[1] || ""].join(" ").toLowerCase(),
        card = (key, note = "") => runeCard(key, `${note}<button type="button" data-rune-pick="${key}" data-rune-pick-slot="${i}">Choose</button>`, "", ` data-rune-search="${escapeHtml(searchText(key))}"`),
        group = (label, note, cards) => cards.length ? `<section class="rune-group"><h3 class="rune-cat">${label}</h3><p class="tiny">${note}</p><div class="rune-offers">${cards.join("")}</div></section>` : "",
        side = `<div class="rune-side" role="tablist" aria-label="Rune list">${[["all", "All Runes"], ["recommended", "Recommended Runes"]].map(([view, label]) =>
            `<button type="button" role="tab" data-rune-view="${view}" class="${runeWindow.view === view ? "active" : ""}" aria-selected="${runeWindow.view === view}">${label}</button>`).join("")}</div>`,
        search = `<div class="rune-search"><input id="runeSearch" type="search" placeholder="Search runes, stats, ailments…" value="${escapeHtml(runeWindow.search)}" autocomplete="off" spellcheck="false" aria-label="Search runes"></div>`;
    let list;
    if (recommended) {
        const recs = runeRecommendations(i), coreKey = player.runes.slots[0],
            gainNote = row => `<p class="rune-found">${row.gain >= 1 + RUNE_RECOMMEND_GAIN ? `About +${Math.round((row.gain - 1) * 100)}% damage for your build` : "Explodes packs your skill afflicts"}</p>`,
            skillName = escapeHtml(getSkillStats(player.skill).name);
        list = group(`For ${skillName}`, "Runes that raise your skill's damage, with your current gear and tree.", recs.skill.map(row => card(row.key, gainNote(row))))
            + (coreKey ? group(`For ${skillName} with ${escapeHtml(runeDef(coreKey).name)}`, "Runes your Core Rune makes stronger.", recs.core.map(row => card(row.key, gainNote(row)))) : "")
            || `<p class="tiny">No rune stands out for this skill yet. All Runes lists every choice.</p>`
    } else list = RUNE_CATEGORIES.map(([cat, label, note]) => group(label, note, choices.filter(key => secondaryRunes[key].cat === cat).map(key => card(key)))).join("");
    return side + search + `<p class="tiny">${recommended ? "Recommended picks for your skill, then for your skill with its Core Rune. Every rune still works with any setup." : "Choose any rune. Every one works with any skill and Core Rune, but how much it does depends on your build. It stays until you respec it."}</p>`
        + list + `<p class="tiny rune-none" hidden>No rune matches your search.</p>`
}

// Hides the choices that don't match the search (name, stats, ailment or category), and empty groups.
function filterRuneChoices() {
    const re = searchRegex(runeWindow.search),
        body = el("runeWindowBody");
    if (!body) return;
    let shown = 0;
    body.querySelectorAll("[data-rune-search]").forEach(cardEl => {
        const match = !re || re.test(cardEl.dataset.runeSearch);
        cardEl.hidden = !match;
        if (match) shown++
    });
    body.querySelectorAll(".rune-group").forEach(groupEl => { groupEl.hidden = !groupEl.querySelector("[data-rune-search]:not([hidden])") });
    const none = body.querySelector(".rune-none");
    if (none) none.hidden = shown > 0 || !body.querySelector("[data-rune-search]")
}

// ----- Raise Army: the Minion Management panel under the paperdoll, and its See stats window -----
// The panel folds up to its title plaque (the arrow on the plaque); remembered on this browser.
let minionPanelFolded = false;
try { minionPanelFolded = localStorage.getItem("gravewake-minion-panel-folded") === "1" } catch {}
function toggleMinionPanel() {
    minionPanelFolded = !minionPanelFolded;
    try { localStorage.setItem("gravewake-minion-panel-folded", minionPanelFolded ? "1" : "0") } catch {}
    renderMinionPanel()
}

function renderMinionPanel() {
    const panel = el("minionPanel");
    panel.hidden = !usingArmy();
    if (panel.hidden) return;
    panel.classList.toggle("folded", minionPanelFolded);
    const plaque = `<button type="button" class="army-plaque" data-army-fold aria-expanded="${!minionPanelFolded}" data-tip="${minionPanelFolded ? "Show" : "Hide"} Minion Management"><span>Minion Management</span><i class="army-fold-arrow" aria-hidden="true"></i></button>`;
    if (minionPanelFolded) return setHtml("minionPanel", plaque);
    const army = player.minions,
        reserved = getReservation(),
        lock = player.combatActive ? ` disabled data-tip="Town only"` : "",
        stepper = (step, edge) => `<button type="button" data-army-count="${step}" aria-label="${step < 0 ? "One minion fewer" : "One minion more"}"${edge ? " disabled" : lock}>${step < 0 ? "−" : "+"}</button>`;
    setHtml("minionPanel", plaque
        + `<div class="army-medals" role="group" aria-label="Minion type">${Object.entries(minionTypes).map(([key, type]) => `<div class="army-medal${army.type === key ? " active" : ""}">`
            + `<button type="button" data-army-type="${key}" aria-pressed="${army.type === key}" aria-label="${type.name}"${lock}>${armyPortrait(key, army.element)}</button><span class="army-medal-name">${type.name}</span>`
            + (key === "mages" ? `<span class="army-elements" role="group" aria-label="Mage element">${MINION_ELEMENTS.map(element => `<button type="button" data-army-element="${element}" class="army-${element.toLowerCase()}${army.element === element ? " active" : ""}" aria-pressed="${army.element === element}" data-tip="${element}" aria-label="${element}"${lock}></button>`).join("")}</span>` : `<span class="army-medal-sub">${type.element}</span>`)
            + `</div>`).join("")}</div>`
        + `<div class="army-count">${stepper(-1, armyCount() <= 1)}<span class="army-skulls" data-tip="${armyCount()} of ${minionCap()} ${minionWord(2)} raised">${Array.from({ length: minionCap() }, (_, i) => `<i class="${i < armyCount() ? "up" : ""}">${ARMY_SKULL}</i>`).join("")}</span>${stepper(1, armyCount() >= minionCap())}</div>`
        + `<div class="army-foot"><span>${armyCount()} of ${minionCap()} ${minionWord(armyCount())} raised · Reserving <b>${Math.round(reserved.pct * 100)}%</b> of maximum Mana${reserved.es ? ", from Energy Shield first" : ""}${player.combatActive ? " · changes in Town only" : ""}</span><button type="button" class="army-see-stats" data-army-stats>See stats</button></div>`)
}

function openArmyStats() {
    hideItemTooltip(true);
    el("armyModal").hidden = false;
    renderArmyStats()
}

function closeArmyStats() { el("armyModal").hidden = true }

function renderArmyStats() {
    if (!player || el("armyModal").hidden) return;
    if (!usingArmy()) return closeArmyStats();
    setHtml("armyWindowBody", armyStatsHtml())
}

// Vendor window (Rajan Hajhad), top down: his Unique on its plinth, the chase Magics (from VENDOR_CHASE_LEVEL), then
// the Rares. A bought slot shows "Sold" until he restocks. Break Down docks to its right and picks from your Inventory.
// Results show in vendorNote (notice() writes there while the window is open), never as toasts.
let vendorNote = "", breakdownOpen = false, breakdownSweep = null; // breakdownSweep: true picks, false unpicks (Shift-drag)
const breakdownPicks = new Set();
const goldIcon = () => `<i class="gold-ico"></i>`;
const vendorItemById = id => player?.vendor?.stock.find(offer => offer.item.id === id)?.item;
// Uniques, and anything over a tenth of your gold, take two clicks.
const vendorNeedsConfirm = ({ item, price }) => item.rarity === "Unique" || price > player.gold * .1;

// When his next free restock comes: beside his name until the Labyrinth opens, then on the Refresh Stock tooltip
// until he only restocks for gold.
function vendorRestockText() {
    if (vendorRefreshesForGold()) return "";
    if (player.level >= MAX_LEVEL) return "Rajan restocks his inventory when you fully clear a map tier.";
    return `Rajan restocks his inventory when you reach level ${(Math.floor(player.level / VENDOR_REFRESH_LEVELS) + 1) * VENDOR_REFRESH_LEVELS}.`
}

function vendorBuyButton({ item, price }, cls) {
    const armed = armedButton === `buy:${item.id}`;
    return `<button class="${cls}${armed ? " confirming" : ""}" data-vendor-buy="${item.id}" ${player.gold < price ? `disabled data-tip="Need ${(price - player.gold).toLocaleString()} more gold"` : ""}>${armed ? "Confirm purchase?" : "Purchase"}</button>`
}

function vendorSlot(offer) {
    if (!offer) return `<div class="vd-slot sold"><span>Sold</span></div>`;
    const { item, price } = offer;
    return `<div class="vd-slot ${item.rarity.toLowerCase()}">${renderItemTile(item)}<i class="vd-shade"></i><span class="vd-price${player.gold < price ? " poor" : ""}" data-tip="${price.toLocaleString()} gold">${tileIcon(item)}${goldIcon()}<b>${formatCount(price)}</b></span>${vendorBuyButton(offer, "vd-buy")}</div>`
}

function renderVendor() {
    if (el("vendorModal").hidden) return;
    const stock = player.vendor.stock,
        unique = stock.find(offer => offer.item.rarity === "Unique"),
        pad = (offers, count) => Array.from({ length: Math.max(count, offers.length) }, (_, i) => vendorSlot(offers[i])).join(""),
        chaseOn = player.level >= VENDOR_CHASE_LEVEL,
        poor = unique && player.gold < unique.price;
    setHtml("vendorRestock", labyrinthOpen() ? "" : vendorRestockText());
    setHtml("vendorInfo", `<span class="vd-line"></span><span>Gold <b class="gold-amt">${goldIcon()}${player.gold.toLocaleString()}</b></span><span class="vd-line"></span>`);
    setHtml("vendorStock", `<div class="vd-show${chaseOn ? "" : " hug"}">${unique ? `<div class="vd-uslot">${renderItemTile(unique.item)}</div><div class="vd-deal${poor ? " poor" : ""}"><span class="vd-dealprice">${tileIcon(unique.item)}${goldIcon()}${unique.price.toLocaleString()}</span>${vendorBuyButton(unique, "vd-dealbuy")}</div>` : `<div class="vd-uslot sold"><span>Sold</span></div>`}</div>`
        + `<div class="vd-body${chaseOn ? "" : " hug"}">${chaseOn ? `<div class="vd-grid">${pad(stock.filter(offer => offer.item.rarity === "Magic"), VENDOR_CHASE_MAGICS)}</div><div class="vd-rule"><i></i></div>` : ""}`
        + `<div class="vd-grid">${pad(stock.filter(offer => offer.item.rarity === "Rare"), VENDOR_RARES)}</div></div>`);
    const forGold = vendorRefreshesForGold(), armed = armedButton === "vendorRefresh",
        why = !labyrinthOpen() ? "Rajan doesn't trust you enough yet." : !forGold ? vendorRestockText() : player.gold < VENDOR_GOLD_REFRESH ? `Need ${(VENDOR_GOLD_REFRESH - player.gold).toLocaleString()} more gold` : "",
        refreshLabel = armed ? "Confirm refresh?" : `Refresh Stock<span class="vd-cost">${goldIcon()}${formatCount(VENDOR_GOLD_REFRESH)}</span>`;
    setHtml("vendorFoot", `<span class="vd-note">${vendorNote}</span><button id="vendorRefreshButton" class="vd-plate${armed ? " confirming" : ""}" ${why ? `disabled data-tip="${why}"` : ""}>${refreshLabel}</button><button id="vendorBreakToggle" class="vd-plate${breakdownOpen ? " on" : ""}" aria-pressed="${breakdownOpen}">Break Down</button>`);
    renderBreakdown()
}

// ----- Break Down (docked beside the Vendor) -----
// Your carried, unworn gear. Click picks an item, Shift-drag sweeps; the bulk buttons only pick. One button breaks
// the picks down. Locked items show greyed and can't be picked.
const breakdownPool = () => player.inventory.filter(item => !equippedSlotForItem(item));
const breakdownBulkPool = kind => breakdownPool().filter(item => !item.locked && (kind === "all" ? !(item.rarity === "Rare" && item.mods.some(isChaseMod)) : item.rarity === kind));

// All Normal / All Magic / Everything (which skips Rares with a chase mod). Pressed again, it unpicks them.
function breakdownBulk(kind) {
    const pool = breakdownBulkPool(kind), all = pool.every(item => breakdownPicks.has(item.id));
    pool.forEach(item => all ? breakdownPicks.delete(item.id) : breakdownPicks.add(item.id))
}

function breakdownTotal(items) {
    const total = {};
    items.forEach(item => Object.entries(breakdownYield(item)).forEach(([key, n]) => total[key] = (total[key] || 0) + n));
    return total
}

const breakdownYieldHtml = result => BREAKDOWN_ORDER.filter(key => result[key]).map(key => {
    const name = key === "relicShard" ? "Relic Shard" : currencyNames[key];
    return `<span class="bd-yi" data-tip="${result[key]} ${name}${result[key] === 1 ? "" : "s"}">${key === "relicShard" ? `<i class="bd-shard"></i>` : moteIconHtml(key, "bd-mote")}<b>×${result[key]}</b></span>`
}).join("");

function renderBreakdown() {
    el("breakdownPanel").hidden = !breakdownOpen;
    if (!breakdownOpen) return;
    const pool = breakdownPool();
    breakdownPicks.forEach(id => { const item = getItem(id); if (!item || item.locked || !pool.includes(item)) breakdownPicks.delete(id) });
    const picked = pool.filter(item => breakdownPicks.has(item.id)), n = picked.length, armed = armedButton === "breakdownCommit",
        pips = Array.from({ length: RELIC_SHARDS_PER_CASE }, (_, i) => `<i${i < player.relicShards ? ` class="on"` : ""}></i>`).join(""),
        bulk = [["Normal", "All Normal"], ["Magic", "All Magic"], ["all", "Everything"]].map(([kind, label]) =>
            `<button data-breakdown-bulk="${kind}" ${breakdownBulkPool(kind).length ? "" : "disabled"}${kind === "all" ? ` data-tip="Everything but Rares with a chase mod"` : ""}>${label}</button>`).join(""),
        cells = pool.map(item => `<div class="bd-pick${breakdownPicks.has(item.id) ? " sel" : ""}${item.locked ? " locked" : ""}" data-breakdown-pick="${item.id}">${renderItemTile(item, true)}</div>`).join("")
            + `<div class="bd-cell"></div>`.repeat(Math.max(0, INVENTORY_LIMIT - pool.length));
    setHtml("breakdownBody", `<div class="bd-shards" data-tip="A Unique breaks down into a Relic Shard. ${RELIC_SHARDS_PER_CASE} fuse into a Mended Relic Case."><span>Relic Shards</span><span class="shard-pips">${pips}</span><b>${player.relicShards} / ${RELIC_SHARDS_PER_CASE}</b></div>`
        + `<div class="bd-bulk">${bulk}</div><div id="breakdownGrid" class="bd-grid">${cells}</div>`
        + `<div class="bd-foot"><div class="bd-yield">${n ? `<span class="lab">Yield</span>${breakdownYieldHtml(breakdownTotal(picked))}` : `<span class="lab">Select items to break down.</span>`}</div>`
        + `<button id="breakdownCommit" class="bd-go${armed ? " confirming" : ""}" ${n ? "" : "disabled"}>${armed ? "Confirm?" : n ? `Break Down ${n} item${n === 1 ? "" : "s"}` : "Break Down"}</button></div>`)
}

// Picks or unpicks one item (a Shift-drag uses breakdownSweep for every item it passes).
function breakdownMark(id, on = !breakdownPicks.has(id)) {
    const item = getItem(id);
    if (!item || item.locked || equippedSlotForItem(item) || breakdownPicks.has(id) === on) return;
    if (on) breakdownPicks.add(id); else breakdownPicks.delete(id);
    renderBreakdown()
}

// A Rare or Unique among the picks takes two clicks.
function commitBreakdown() {
    const picked = breakdownPool().filter(item => breakdownPicks.has(item.id) && !item.locked);
    if (!picked.length) return;
    if (picked.some(item => item.rarity === "Rare" || item.rarity === "Unique") && !confirmTwice("breakdownCommit")) return;
    hideItemTooltip(true);
    breakdownPicks.clear();
    breakDownItems(picked)
}

// ----- Mote Merchant (Chero Rindi) -----
// One row per Mote: buy (the seven he sells) and mutate side by side. The ×1 / ×10 / ×100 toggle sets how many
// each click buys or makes; buying stops when the gold runs out. Results show in merchantNote.
const MERCHANT_ORDER = ["transmute", "alteration", "binding", "chaos", "scouring", "exalted", "twisting", "annulment", "divine", "sacred", "dominance"],
    MERCHANT_QTY = [1, 10, 100];
let merchantQty = 1, merchantNote = "";

// How many of `times` your gold buys at the rising prices, and what they cost.
function merchantBuyPlan(type, times) {
    let n = 0, cost = 0, bought = player.orbsBought[type];
    while (n < times) {
        const price = Math.round(orbShop[type].basePrice * ORB_PRICE_GROWTH ** bought);
        if (cost + price > player.gold) break;
        cost += price; n++; bought++
    }
    return { n, cost }
}
const merchantMakeable = type => Math.min(...Object.entries(moteMutations[type]).map(([cost, n]) => Math.floor(player.currencies[cost] / n)));

function renderMerchant() {
    if (el("merchantModal").hidden) return;
    setHtml("merchantBar", `<span>Gold <b class="gold-amt">${goldIcon()}${player.gold.toLocaleString()}</b></span><span class="mm-qty" role="group" aria-label="How many">${MERCHANT_QTY.map(n => `<button data-merchant-qty="${n}" class="${n === merchantQty ? "on" : ""}" aria-pressed="${n === merchantQty}">×${n}</button>`).join("")}</span>`);
    setHtml("orbShopList", MERCHANT_ORDER.filter(type => orbShop[type] || moteMutations[type]).map(type => {
        const shop = orbShop[type], recipe = moteMutations[type];
        let buy = `<div class="mm-cell none">Not sold</div>`, mutate = `<div class="mm-cell none">—</div>`;
        if (shop) {
            const price = orbPrice(type), rise = Math.round((price / shop.basePrice - 1) * 100), plan = merchantBuyPlan(type, merchantQty);
            buy = `<div class="mm-cell"><span class="mm-price" data-tip="${price.toLocaleString()} gold each">${goldIcon()}${formatCount(price)}${rise >= 1 ? `<i class="mm-up" data-tip="+${rise}% over base. Eases back while you run maps.">▲</i>` : ""}</span>`
                + `<button data-buy-orb="${type}" ${plan.n ? `data-tip="${plan.n} for ${plan.cost.toLocaleString()} gold"` : `disabled data-tip="Need ${(price - player.gold).toLocaleString()} more gold"`}>${plan.n && merchantQty > 1 ? `Buy ${plan.n} · ${formatCount(plan.cost)}` : "Buy"}</button></div>`
        }
        if (recipe) {
            const can = merchantMakeable(type);
            mutate = `<div class="mm-cell${can ? "" : " off"}"><span class="mm-recipe">${Object.entries(recipe).map(([cost, n]) => `<span data-tip="${n} ${currencyNames[cost]}${n === 1 ? "" : "s"} each">${n}${moteIconHtml(cost, "mm-ico s")}</span>`).join("<i>+</i>")}</span>`
                + `<button data-mutate-mote="${type}" ${can ? `data-tip="You can make ${can.toLocaleString()}"` : `disabled data-tip="Not enough Motes"`}>${can && merchantQty > 1 ? `Mutate ${Math.min(can, merchantQty)}` : "Mutate"}</button></div>`
        }
        return `<div class="mm-row">${moteIconHtml(type, "mm-ico")}<span class="mm-who" data-tip="${escapeHtml(MOTE_BLURBS[type] || "")}"><span class="mm-name cur-${type} cur-text">${currencyNames[type]}</span><span class="mm-held">${formatCount(player.currencies[type])} held</span></span>${buy}${mutate}</div>`
    }).join(""));
    setHtml("merchantNote", merchantNote);
    renderChero()
}

// Under the Table: Chero's three Treasures beside the Merchant, from Ruin 1. Each cost reads held / cost, held in red when short.
// The rarity line's tooltip gives the odds; the Gold cost's tells Collection and Prize follow Ruin rank.
function renderChero() {
    const panel = el("cheroPanel"), open = cheroOpen();
    panel.hidden = !open;
    el("merchantModal").querySelector(".mm-card").classList.toggle("joined", open);
    if (!open) return;
    setHtml("cheroRank", `Ruin ${getInfiniteRank()}`);
    const short = n => n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : n.toLocaleString();
    setHtml("cheroList", Object.entries(CHERO_OFFERS).map(([key, offer]) => {
        const def = treasureDefs[key], price = cheroPrice(key), can = cheroAffordable(key), armed = armedButton === `chero:${key}`,
            odds = offer.odds.map(([word, tier]) => `${word} ${+(tier === "legendary" ? def.legendaryChance * 100 : def.tierOdds[tier]).toFixed(1)}%`).join("\n"),
            costs = Object.entries(price).map(([type, n]) => {
                const held = cheroHeld(type), tip = type === "gold" ? `${n.toLocaleString()} gold${offer.scales ? "\nCost scales with Ruin rank." : ""}` : `${n.toLocaleString()} ${currencyNames[type]}s`;
                return `<span class="utt-chip" data-tip="${tip}">${type === "gold" ? goldIcon() : moteIconHtml(type, "mm-ico s")}<em><span class="${held >= n ? "ok" : "lack"}">${short(held)}</span><i>/</i>${short(n)}</em></span>`
            }).join("");
        return `<div class="utt-sec ${key}"><div class="utt-main"><div class="utt-sock">${treasureIcon(key, "utt-glyph")}</div><div class="utt-name">${def.name}</div>`
            + `<div class="utt-gives" data-tip="${odds}">${offer.rarity}</div>`
            + `<button class="vd-buy${armed ? " confirming" : ""}" data-buy-chero="${key}" ${can ? "" : "disabled"}>${armed ? "Confirm?" : "Purchase"}</button></div><div class="utt-cost">${costs}</div></div>`
    }).join(""))
}

function renderTown() {
    renderExpedition();
    setHtml("townBar", townBarHtml());
    renderMerchant();
    renderVendor();
    renderNpcTalk()
}

// ----- Expedition Map -----
// The world map in the Expedition tile: drag to pan, wheel or +/− to zoom, Reset for the home view, click a zone
// to pick it. Maximize lifts it over the screen below the hero bar, keeping the same view.
// Units are WORLD_MAP's 3600×2400; a node's dot sits WORLD_DOT above its label point. The image and the
// corruption are drawn once; the nodes are redrawn only when what they show changes.
const WORLD_ZOOM = [1, 4], WORLD_DOT = 62;
// The home view (Johnathan's framing, Port Lyrel to the Labyrinth): this area in map units always fits the box.
const WORLD_HOME = { x: 1917, y: 1020, width: 1800, height: 1368 };
let worldView = { x: 0, y: 0, zoom: 1, home: true },
    worldMapOpen = false,
    worldCard = null, // the zone whose card is showing on the open map
    worldNodesKey = "",
    worldLabelsFit = false;

const worldPoint = key => WORLD_MAP.zones[key] || WORLD_MAP[key];

// The parts that never change: image, pulsing corruption, region and place names.
function worldMapBase() {
    const { width, height, image, pulses, places } = WORLD_MAP,
        glow = (id, inner, outer, a) => `<radialGradient id="wm-${id}"><stop offset="0" stop-color="${inner}" stop-opacity="${a}"/><stop offset="1" stop-color="${outer}" stop-opacity="0"/></radialGradient>`;
    return `<defs>${glow("blight", "#d04ae0", "#2a0530", .7)}${glow("core", "#ffb3ff", "#40054a", .8)}${glow("ember", "#ff8a3a", "#5a1000", .6)}${glow("rot", "#9ccf4a", "#203000", .45)}</defs>`
        + `<image href="${image}" width="${width}" height="${height}"/>`
        + `<g class="wm-pulses">${pulses.map(([x, y, r, kind, time, delay]) => `<circle class="wm-pulse" cx="${x}" cy="${y}" r="${r}" fill="url(#wm-${kind})" style="--t:${time}s;--d:${delay}s"/>`).join("")}</g>`
        + `<text class="wm-realm" x="1899" y="1050">GRAVEWAKE</text><text class="wm-sea" x="140" y="2030">The Faeth Sea</text>`
        + places.map(([name, x, y, anchor = "middle"]) => `<text class="wm-place"${WORLD_LORE[name] ? ` data-world-lore="${name}"` : ""} x="${x}" y="${y}" text-anchor="${anchor}">${name}</text>`).join("")
        + `<g id="worldNodes"></g>`
}

// The route from Tarefall through the zones to the Labyrinth, and a labelled node for each stop.
// A campaign boss sits halfway along the road it guards, as a skull. Only the next living boss shows ahead (grey until it can be fought).
function worldNodesHtml() {
    const labOpen = labyrinthOpen(),
        stops = ["tarefall", ...Object.keys(zones), "labyrinth"],
        dot = key => { const [x, y] = worldPoint(key); return [x, y - WORLD_DOT] },
        gates = [],
        road = ([ax, ay], [bx, by], lit) => `<path class="wm-route${lit ? " lit" : ""}" d="M${ax} ${ay} Q${(ax + bx) / 2 + 40} ${(ay + by) / 2 + 30} ${bx} ${by}"/>`,
        route = stops.slice(1).map((key, i) => {
            const a = dot(stops[i]), b = dot(key), lit = key === "labyrinth" ? labOpen : zoneOpen(key),
                gate = Object.keys(gateBosses).find(gate => gateBosses[gate].next === key), at = WORLD_MAP.gates[gate];
            if (!gate) return road(a, b, lit);
            if (gateShown(gate)) gates.push(worldGateNode(gate, ...(at || [(a[0] + b[0]) / 2 + 20, (a[1] + b[1]) / 2 + 15])));
            return at ? road(a, at, gateReady(gate)) + road(at, b, lit) : road(a, b, lit)
        }).join(""),
        node = (key, title, sub, cls, lore = title, far = false) => {
            const [x, y] = worldPoint(key), click = key !== "tarefall";
            title = escapeHtml(title);
            if (far) return `<g class="wm-node wm-far ${cls}" data-world-node="${key}" tabindex="0" role="button" aria-label="${title}: ${sub}"><title>${title} · ${sub}</title>`
                + `<path class="wm-lock-shackle" d="M${x - 13} ${y - WORLD_DOT - 2}v-12a13 13 0 0 1 26 0v12"/><rect class="wm-lock-body" x="${x - 22}" y="${y - WORLD_DOT - 4}" width="44" height="34" rx="6"/></g>`;
            return `<g class="wm-node ${cls}"${click ? ` data-world-node="${key}" tabindex="0" role="button"` : ""}${WORLD_LORE[lore] ? ` data-world-lore="${lore}"` : ""} aria-label="${title}">`
                + `<rect class="wm-plate" x="${x - 200}" y="${y - 34}" width="400" height="${sub ? 100 : 66}" rx="14"/>`
                + (cls.includes("current") ? `<circle class="wm-ring" cx="${x}" cy="${y - WORLD_DOT}" r="34"/>` : "")
                + `<circle class="wm-dot" cx="${x}" cy="${y - WORLD_DOT}" r="22"/><text x="${x}" y="${y}">${title}</text>`
                + (sub ? `<text class="wm-sub" x="${x}" y="${y + 40}">${sub}</text>` : "") + `</g>`
        };
    const [tx, ty] = dot("tarefall"), [gx, gy] = dot("training");
    return worldLandmarksHtml() + route + `<path class="wm-route lit" d="M${tx} ${ty} L${gx} ${gy}"/>` + gates.join("") + Object.entries(zones).map(([key, zone]) => {
        const locked = !zoneOpen(key);
        return node(key, zone.name.split(": ")[1], locked ? zoneLockText(key) : `Levels ${zone.min}–${zone.max}`, `${locked ? "locked" : ""}${key === player.zone ? " current" : ""}`, undefined, zone.min > player.level + 10)
    }).join("")
        + node("labyrinth", "The Labyrinth", labOpen ? "Endgame maps" : zoneLockText("labyrinth"), `labyrinth${labOpen ? "" : " locked"}`, undefined, !labOpen && MAP_UNLOCK_LEVEL > player.level + 10)
        + node("tarefall", "Tarefall", "", "tarefall")
        + node("training", "Training Grounds", "", "training")
        + node("yarged", settlementName(), company ? `Expedition Company · Rank ${company.rank}` : rankRequirementMet(1) ? "Found the Expedition Company" : `Unlocks at level ${COMPANY_RANKS[1].level}`, `yarged${company || rankRequirementMet(1) ? "" : " locked"}`, "Ruins of Yarged", !company && COMPANY_RANKS[1].level > player.level + 10)
}

// Lore landmarks: an ink mark where Johnathan placed it, named below, lore on hover. Hidden until its Codex entry unlocks.
const WORLD_GLYPHS = {
    cairn: "M-22 22h44M-16 22c0-9 6-12 16-12s16 3 16 12M-11 10c0-8 4-11 11-11s11 3 11 11M-6-1c0-7 2-10 6-10s6 3 6 10",
    grave: "M-26 22h52M-13 22v-24a13 13 0 0 1 26 0v24M0-14v18M-7-7h14",
    arrows: "M-20 20L20-20M20 20L-20-20M20-20l-11 1M20-20l-1 11M-20-20l11 1M-20-20l1 11M-20 20l4-9M-20 20l9-4M20 20l-4-9M20 20l-9-4"
};
const worldLandmarksShown = () => WORLD_MAP.landmarks.filter(([id]) => getCodex().unlocked[id]);
function worldLandmarksHtml() {
    return worldLandmarksShown().map(([id, x, y, glyph, dy]) => {
        const title = escapeHtml(CODEX[id].title);
        return `<g class="wm-landmark" data-world-lore="${title}" aria-label="${title}"><path d="${WORLD_GLYPHS[glyph]}" transform="translate(${x} ${y}) scale(1.5)"/>`
            + `<text class="wm-place" x="${x}" y="${y + dy}" text-anchor="middle">${title}</text></g>`
    }).join("")
}

// A campaign boss's skull on the route: red while it can be fought and still lives, grey until then, bone once slain.
function worldGateNode(key, x, y) {
    const gate = gateBosses[key], slain = player.gateBosses.includes(key), ready = gateReady(key),
        sub = slain ? "Slain" : ready ? `Boss · Level ${gate.level}` : gateLockText(key);
    return `<g class="wm-node wm-gate${slain ? " slain" : ready ? " ready" : " locked"}" data-world-node="${key}" tabindex="0" role="button" aria-label="${escapeHtml(gate.name)}: ${sub}"><title>${escapeHtml(gate.name)} · ${sub}</title>`
        + (ready && !slain ? `<circle class="wm-ring" cx="${x}" cy="${y}" r="30"/>` : "")
        + `<circle class="wm-gate-dot" cx="${x}" cy="${y}" r="27"/>`
        + `<path class="wm-skull" d="M${x - 13} ${y + 3}a13 13 0 1 1 26 0v5h-4v6h-18v-6h-4z"/>`
        + `<circle class="wm-skull-eye" cx="${x - 5.5}" cy="${y - 1}" r="4"/><circle class="wm-skull-eye" cx="${x + 5.5}" cy="${y - 1}" r="4"/>`
        + `<path class="wm-skull-eye" d="M${x} ${y + 4}l-2.5 4h5z"/></g>`
}
const gateShown = key => player.gateBosses.includes(key) || key === Object.keys(gateBosses).find(gate => !player.gateBosses.includes(gate));
const gateReady = key => zoneOpen(gateBosses[key].zone) && player.level >= gateBosses[key].level;
const gateLockText = key => !zoneOpen(gateBosses[key].zone) ? `Open ${zones[gateBosses[key].zone].name.split(": ")[1]} first` : `Requires level ${gateBosses[key].level}`;

// A campaign boss's facts, shared by its strip (in Zones) and its card (over the Labyrinth).
// A campaign boss's facts as [label, value, hover text], shared by the boss bar over the map and the boss card.
function gateFacts(key) {
    const gate = gateBosses[key], foe = createGateEnemy(key), zone = zones[gate.zone],
        next = gate.next === "labyrinth" ? "The Labyrinth" : zones[gate.next].name.split(": ")[1],
        types = gate.elements || [gate.type], slain = player.gateBosses.includes(key),
        loss = zone.deathXpLoss ? `−${Math.round(zone.deathXpLoss * 100)}% XP · −8% Gold` : "−8% Gold";
    return [
        ["Boss Life", foe.maxHp.toLocaleString("en-US"), ""],
        ["Boss Damage", `${foe.damage.toLocaleString("en-US")}<span class="zone-pips">${types.map(type => `<i class="dmg-${type}" data-tip="${damageTypeNames[type]} damage"></i>`).join("")}</span>`,
            gate.switchSeconds ? `Turns between ${types.map(type => damageTypeNames[type]).join(", ")} every ${gate.switchSeconds} seconds.` : gate.elements ? "Alternates its damage type each attack." : ""],
        ["Guards", next, `Slay it to open ${next}.`],
        ["Death", loss, "Lose what you would in its zone. The boss heals to full."],
        ["Reward", slain ? "Rare pack" : "Unique + Motes", slain ? "Pays out like a Rare pack." : `First kill: ${gateBountyText(gate)}. Later kills pay out like a Rare pack.`],
        ["Status", slain ? "Slain" : "Alive", slain ? "Can be fought again." : ""]
    ]
}
// "an unidentified Unique, a Holy Mote and a Spoiled Delver's Hoard": a campaign boss's first-kill bounty in words.
function gateBountyText(gate) {
    const parts = ["an unidentified Unique", ...Object.entries(gate.bounty || {}).map(([key, count]) => {
        const name = treasureDefs[key]?.name || currencyNames[key];
        return count > 1 ? `${count} ${name}s` : withArticle(name)
    })];
    return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]
}
function worldGateFactsHtml(key) {
    return gateFacts(key).map(([label, value, tip]) => `<div class="zone-fact"${tip ? ` data-tip="${tip}"` : ""}><span>${label}</span><b>${value}</b></div>`).join("")
}
const gateAction = (key, cls) => !gateReady(key) ? `<button class="${cls}" disabled>${gateLockText(key)}</button>`
    : `<button class="primary ${cls}" data-fight-gate="${key}">${player.gateBosses.includes(key) ? "Fight Again" : "Fight"}</button>`;
const worldGateKicker = key => `Boss · ${zones[gateBosses[key].zone].name.split(": ")[1]}`;
const zoneBarFactsHtml = facts => facts.map(([label, value, tip]) => `<div class="zone-bar-fact"${tip ? ` data-tip="${tip}"` : ""}><span>${label}</span><b>${value}</b></div>`).join("");

// A zone's facts as [label, value, hover text], shared by the zone bar over the map and the zone card.
// Monster Life and damage are at the level they fight you at; Drops lists its rarest Motes (the ones first found here glow)
// and the bases for your class that start dropping here.
function zoneFacts(key) {
    const zone = zones[key], keys = Object.keys(zones), prev = keys[keys.indexOf(key) - 1],
        level = clamp(player.level, zone.min, zone.max), above = level - zone.min,
        life = Math.floor(zone.hp * ZONE_MONSTER_LIFE * (zone.packLife || 1) * (1 + above * .12)),
        damage = Math.floor(zone.damage * (zone.packDamage || 1) * (1 + above * .08)),
        types = damageTypes.filter(type => zone.enemies.some(foe => foe.type === type)),
        motes = Object.keys(currencyDropRates).filter(c => c !== "mirror" && currencyDropRates[c][key] > 0).sort((a, b) => currencyDropRates[a][key] - currencyDropRates[b][key]),
        bases = Object.values(equipmentBases).flat().filter(def => (def.level ?? 1) >= zone.min && (def.level ?? 1) <= zone.max && def.classes.includes(player.classKey)),
        xp = zone.max < MAX_LEVEL ? outleveledXpScale(key) : 1,
        bad = text => `<span class="zone-bad">${text}</span>`,
        mote = c => `<img class="zone-mote${prev && !(currencyDropRates[c][prev] > 0) ? " new" : ""}" src="icons/motes/${c}.png" alt="" data-tip="${currencyNames[c]}">`;
    return [
        ["Monster Life", life.toLocaleString("en-US"), `Monsters match your level, from ${zone.min} to ${zone.max}.\nTheir Life rises 12% for each level above ${zone.min}.`],
        ["Monster Damage", `${damage.toLocaleString("en-US")}<span class="zone-pips">${types.map(type => `<i class="dmg-${type}" data-tip="${damageTypeNames[type]} damage"></i>`).join("")}</span>`, `Their damage rises 8% for each level above ${zone.min}.`],
        ["Resistances", zone.resPenalty ? `${bad(`−${zone.resPenalty}%`)} Elemental${zone.chaosPenalty ? ` · ${bad(`−${zone.chaosPenalty}%`)} Chaos` : ""}` : "No penalty", zone.resPenalty ? "Your resistances are lowered while you fight here." : ""],
        ["Experience", xp < 1 ? bad(`${Math.round(xp * 100)}%`) : "100%", zone.max < MAX_LEVEL ? `Full until level ${zone.max + OUTLEVELED_XP_GRACE}, then falls sharply.` : ""],
        ["Death", zone.deathXpLoss ? `−${Math.round(zone.deathXpLoss * 100)}% XP · −8% Gold` : "−8% Gold", `Lose ${zone.deathXpLoss ? `${Math.round(zone.deathXpLoss * 100)}% of a level's experience and ` : ""}8% of your gold.`],
        [`Drops · Item Level ${level}`, motes.slice(0, 5).map(mote).join("") + (bases.length ? `<span class="zone-bases" data-tip="${bases.map(def => def.name).join(", ")}">${bases.length} ${prev ? "new " : ""}bases</span>` : ""), motes.map(c => currencyNames[c]).join(", ")]
    ]
}
function worldZoneFactsHtml(key) {
    return zoneFacts(key).map(([label, value, tip]) => `<div class="zone-fact"${tip ? ` data-tip="${tip}"` : ""}><span>${label}</span><b>${value}</b></div>`).join("")
}
const worldZoneKicker = key => `Zone ${Object.keys(zones).indexOf(key) + 1} · Levels ${zones[key].min}–${zones[key].max}`;
const worldZoneBarKicker = key => `Zone ${Object.keys(zones).indexOf(key) + 1} · Monster Level ${clamp(player.level, zones[key].min, zones[key].max)}`;

// In Zones, the map always shows a small version of the zone card on top: your current zone, or the zone you clicked.
// Begin Combat (any zone, or its lock text) and a boss's Fight always hang under the strip, in one place.
function worldZoneStripHtml(key) {
    if (gateBosses[key]) return `<div class="zone-strip zone-bar gate-strip" data-zone-theme="${gateBosses[key].zone}"><div class="zone-strip-name"><h3>${escapeHtml(gateBosses[key].name)}</h3><span class="zone-bar-kicker">${worldGateKicker(key)} · Level ${gateBosses[key].level}</span></div>`
        + `<div class="zone-bar-facts">${zoneBarFactsHtml(gateFacts(key))}</div>${gateAction(key, "zone-strip-go")}<button class="zone-strip-close" data-world-card-close aria-label="Back to your current zone" data-tip="Back to your current zone">✕</button></div>`;
    const zone = zones[key], locked = !zoneOpen(key),
        action = locked ? `<button class="zone-strip-go" disabled>${zoneLockText(key)}</button>` : `<button class="primary zone-strip-go" data-begin-zone="${key}">Begin Combat</button>`;
    return `<div class="zone-strip zone-bar" data-zone-theme="${key}"><div class="zone-strip-name"><h3>${zone.name.split(": ")[1]}</h3><span class="zone-bar-kicker">${worldZoneBarKicker(key)}</span></div>`
        + `<div class="zone-bar-facts">${zoneBarFactsHtml(zoneFacts(key))}</div>${action}${worldCard === key ? `<button class="zone-strip-close" data-world-card-close aria-label="Back to your current zone" data-tip="Back to your current zone">✕</button>` : ""}</div>`
}

function worldZoneCardHtml(key) {
    if (gateBosses[key]) return `<div class="zone-detail" data-zone-theme="${gateBosses[key].zone}"><button class="wm-card-close" data-world-card-close aria-label="Close">✕</button>
        <div class="zone-banner"><h3>${escapeHtml(gateBosses[key].name)}</h3><span class="tile-kicker">${worldGateKicker(key)}</span><p>${gateBosses[key].blurb}</p></div>
        <div class="zone-facts">${worldGateFactsHtml(key)}</div>${gateAction(key, "begin-button")}</div>`;
    const zone = zones[key],
        info = zoneInfo[key],
        locked = !zoneOpen(key);
    return `<div class="zone-detail" data-zone-theme="${key}"><button class="wm-card-close" data-world-card-close aria-label="Close">✕</button>
        <div class="zone-banner"><h3>${zone.name.split(": ")[1]}</h3><span class="tile-kicker">${worldZoneKicker(key)}</span><p>${info.blurb}</p></div>
        <div class="zone-facts">${worldZoneFactsHtml(key)}</div>
        ${locked ? `<button class="begin-button" disabled>${zoneLockText(key)}</button>` : `<button class="primary begin-button" data-begin-zone="${key}">${player.expeditionMode === "labyrinth" ? "Leave the Labyrinth · Begin Combat" : "Begin Combat"}</button>`}
    </div>`
}

// The Training Grounds card: pick what to fight (see beginTraining).
function worldTrainingCardHtml() {
    const zone = zones[player.zone],
        fact = (label, value) => `<div class="zone-fact"><span>${label}</span><b>${value}</b></div>`;
    return `<div class="zone-detail" data-zone-theme="training"><button class="wm-card-close" data-world-card-close aria-label="Close">✕</button>
        <div class="zone-banner"><h3>Training Grounds</h3><span class="tile-kicker">Tarefall · No rewards, no death</span><p>Straw, steel and a few caged horrors on the edge of town. Try your build on the monsters of your current zone and see how it holds up.</p></div>
        <div class="zone-facts">
            ${fact("Monsters", `${zone.name.split(": ")[1]}, level ${Math.max(zone.min, Math.min(player.level, zone.max))}`)}
            ${fact("Boss", `${BOSS_LIFE}× Life and ${BOSS_DAMAGE}× damage, like a map boss`)}
            ${fact("Rewards", "No experience, gold or loot. On-kill effects still work")}
            ${fact("Dying", "You can't: a lethal hit restores you and counts as a fall")}
            ${fact("Results", "Measured DPS, average kill time and falls, on the enemy card")}
        </div>
        <div class="training-picks">${TRAINING_KINDS.map(kind => `<button class="begin-button training-${kind.toLowerCase()}" data-train="${kind}">${kind}</button>`).join("")}</div>
    </div>`
}

// The Town bar under the map: Tarefall and your gold, then the Town Upgrades (glyph, what your ranks give now, rank, cost).
// A click buys a rank. The one you've put the most ranks into lights once your gold buys more than TOWN_FLASH_RANKS more ranks of it.
const TOWN_FLASH_RANKS = 10;
// Your gold beside Tarefall: in full up to 9,999,999, then 12.3M / 4.56B (exact amount on hover).
function townGoldHtml() {
    const gold = Math.floor(player.gold), text = gold < 1e7 ? gold.toLocaleString("en-US") : formatBig(gold);
    return `<span class="town-gold" data-tip="${gold.toLocaleString("en-US")} gold"><b>${text}</b> gold</span>`
}
// Small gold marks for the Town Upgrade rows and the Tarefall service links (Town bar + Labyrinth).
const TOWN_GLYPHS = {
    blacksmith: '<path d="M2 7h15c2.5 0 4.5 1 5 3h-6c-1.4 0-2.4 1-2.6 2.2L13 15h2.5v2h-9v-2H9l-.5-2.5C6 12 3.6 10.4 2 7z"/><path d="M5 19h14v2H5z"/>',
    garden: '<path d="M12 22V9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 13c-4.5 0-7-2.5-7.5-6.5 4.2 0 7 2 7.5 6.5zM12 10.5c3.6 0 6-2 6.6-5.8-3.8.1-6.2 2-6.6 5.8zM12 17c3.2 0 5.4-1.6 6-4.6-3.3 0-5.5 1.6-6 4.6z"/>',
    cult: '<path d="M12 2c2.4 3 2.6 5.2.9 6.8-.5.5-1.3.5-1.8 0C9.4 7.2 9.6 5 12 2z"/><path d="M8.5 10h7v10h-7z"/><path d="M5 20h14v2H5z"/>',
    vendor: '<path d="M12 3v17M5 7h14" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 7l-3 7h6zM19 7l-3 7h6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M1.8 14.2c.6 1.8 1.8 2.6 3.2 2.6s2.6-.8 3.2-2.6zM15.8 14.2c.6 1.8 1.8 2.6 3.2 2.6s2.6-.8 3.2-2.6zM8 20h8v1.6H8z"/>',
    merchant: '<circle cx="11" cy="13" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.6 10.4a3.4 3.4 0 0 1 3-1.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M19 2l.9 2.1L22 5l-2.1.9L19 8l-.9-2.1L16 5l2.1-.9z"/>',
    prestige: '<circle cx="12" cy="18" r="2.6"/><circle cx="5.5" cy="7" r="2"/><circle cx="18.5" cy="7" r="2"/><circle cx="12" cy="4" r="1.6"/><path d="M12 15.5V5.5M12 15.6L6.4 8.6M12 15.6l5.6-7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    bench: '<path d="M4.5 9.5l5-5 3.2 3.2-1.4 1.4 1.4 1.4-2.1 2.1-1.4-1.4-1.6 1.6z"/><path d="M10.8 11.8l8.6 8.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M2 21h9v1.4H2z"/>'
};
const townGlyph = key => `<svg class="town-glyph" viewBox="0 0 24 24" aria-hidden="true">${TOWN_GLYPHS[key]}</svg>`;
// Vendor / Mote Merchant / Crafting Bench as baked gold links, in the service band over the Zone map and the Labyrinth.
function serviceLinksHtml() {
    return [["vendor", 'data-open-window="vendorModal"', "Vendor"], ["merchant", 'data-open-window="merchantModal"', "Mote Merchant"], ["bench", "data-open-bench", "Crafting Bench"]]
        .map(([key, open, name]) => `<button class="service-link" ${open} aria-keyshortcuts="${hotkeyLabel(key)}">${townGlyph(key)}${name}<kbd>(${hotkeyLabel(key)})</kbd></button>`).join("")
}
// What each Town Upgrade grants at a number of ranks: the bar shows value(), the tooltip lines().
const TOWN_UPGRADE_GRANTS = {
    blacksmith: { value: rank => `+${formatNumber(townUpgrades.blacksmith.damage * rank)}`, lines: rank => [`+${formatNumber(townUpgrades.blacksmith.damage * rank)} Physical Damage to Attacks`] },
    garden: { value: rank => `${formatNumber(townUpgrades.garden.regenPct * 100 * rank)}%`, lines: rank => [`Regenerate ${formatNumber(townUpgrades.garden.regenPct * 100 * rank)}% of maximum Life per second`, `Regenerate ${formatNumber(townUpgrades.garden.manaRegen * rank)} Mana per second`] },
    cult: { value: rank => `+${formatNumber(townUpgrades.cult.damage * rank)}`, lines: rank => [`+${formatNumber(townUpgrades.cult.damage * rank)} Spell Damage`, `Regenerate ${formatNumber(townUpgrades.cult.esRegenPct * 100 * rank)}% of maximum Energy Shield per second`] }
};
// A Town Upgrade's hover card: name, rank, what your ranks give now, what each rank adds, and the next rank's price.
function townUpgradeTipHtml(key) {
    const rank = player.town[key], maxed = isUpgradeMaxed(key), cost = upgradeCost(key), short = Math.max(0, cost - Math.floor(player.gold)),
        lines = list => list.map(line => `<span class="tc-mod">${line}</span>`).join("");
    return `<b class="tc-name">${townUpgrades[key].name}</b><span class="tc-sub">Rank ${rank} / ${TOWN_RANK_CAP}</span>`
        + (rank ? lines(TOWN_UPGRADE_GRANTS[key].lines(rank)) : `<span class="tc-mod off">No ranks yet</span>`)
        + (maxed ? "" : `<span class="tc-sep"></span><span class="tc-note">Each rank</span>${lines(TOWN_UPGRADE_GRANTS[key].lines(1))}`)
        + `<span class="tc-sep"></span><span class="tc-cost${short && !maxed ? " poor" : ""}">${maxed ? "Max rank" : `<i class="gold-ico"></i>${cost.toLocaleString("en-US")}${short ? ` · need ${short.toLocaleString("en-US")} more` : ""}`}</span>`
}
function townBarHtml() {
    const top = Math.max(...Object.keys(townUpgrades).map(key => player.town[key])),
        upgrade = key => {
            const rank = player.town[key], maxed = isUpgradeMaxed(key), cost = upgradeCost(key), poor = !maxed && player.gold < cost,
                flash = !maxed && rank === top && upgradeRanksAffordable(key) > TOWN_FLASH_RANKS;
            return `<button class="town-up${flash ? " flash" : ""}${maxed ? " maxed" : ""}" data-upgrade="${key}" ${maxed || poor ? "disabled" : ""} aria-label="${townUpgrades[key].name}" data-tip-html="${escapeHtml(townUpgradeTipHtml(key))}">${townGlyph(key)}`
                + `<span class="town-up-value">${TOWN_UPGRADE_GRANTS[key].value(rank)}</span><span class="town-up-rank">${rank}<small>/${TOWN_RANK_CAP}</small></span>`
                + `<span class="town-up-cost">${maxed ? "Max" : `<i class="gold-ico"></i>${cost.toLocaleString("en-US")}`}</span></button>`
        };
    return `<div class="town-bar-group"><span class="town-name">Tarefall</span>${townGoldHtml()}</div><div class="town-ups">${Object.keys(townUpgrades).map(upgrade).join("")}</div>`
}

function renderExpedition() {
    const labShown = expeditionShowsLabyrinth();
    // The service band adds Prestige (T) once Infinite Tier is open; redrawn when its badge or state changes.
    const linksKey = [infiniteUnlocked(), prestigeUnlocked(), prestigePointsFree(), prestigeOpen].join();
    if (el("svcLinks").dataset.key !== linksKey) { el("svcLinks").innerHTML = serviceLinksHtml() + prestigeLinkHtml(); el("svcLinks").dataset.key = linksKey }
    el("seeWorldMapButton").hidden = !labShown;
    el("seeWorldMapButton").disabled = Boolean(player.mapRun);
    el("seeWorldMapButton").dataset.tip = player.mapRun ? "Finish or abandon your map first" : "";
    if (labShown) worldMapOpen = false;
    const svg = el("worldMapSvg");
    if (!svg.childElementCount) svg.innerHTML = worldMapBase();
    const key = [player.zone, player.level, player.gateBosses.join(), company?.rank, settlementName(), rankRequirementMet(1), worldLandmarksShown().length].join();
    if (key !== worldNodesKey) { worldNodesKey = key; el("worldNodes").innerHTML = worldNodesHtml(); worldLabelsFit = false }
    el("townExpedition").classList.toggle("map-open", worldMapOpen);
    el("worldMapBackdrop").hidden = !worldMapOpen;
    if (labShown) worldCard = null;
    const inZones = player.expeditionMode !== "labyrinth", stripZone = inZones ? (worldCard && worldCard !== "training" ? worldCard : player.zone) : null,
        cardShown = worldCard && (!inZones || worldCard === "training"); // in Zones a clicked zone fills the strip instead of a card
    setHtml("worldZoneStrip", stripZone ? worldZoneStripHtml(stripZone) : "");
    el("worldZoneStrip").hidden = !stripZone;
    setHtml("worldZoneCard", !cardShown ? "" : worldCard === "training" ? worldTrainingCardHtml() : worldZoneCardHtml(worldCard));
    el("worldZoneCard").hidden = !cardShown;
    applyWorldView()
}

function setWorldMapOpen(open) {
    worldMapOpen = open;
    if (open) el("townExpedition").style.setProperty("--map-top", `${Math.max(16, layoutRect(el("game").querySelector(".hero-bar")).bottom + 8)}px`);
    renderAll();
    applyWorldView() // again once the map is on screen: opened from the Labyrinth, it was still hidden above
}

// Fits the viewBox to the box: zoom 1 shows the whole map; the home view (until you pan or zoom) frames WORLD_HOME.
function applyWorldView() {
    const svg = el("worldMapSvg"), box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return;
    if (!worldLabelsFit) fitWorldLabels();
    const { width, height } = WORLD_MAP;
    if (worldView.home) worldView = { x: WORLD_HOME.x, y: WORLD_HOME.y, home: true,
        zoom: clamp(Math.min(box.width / WORLD_HOME.width, box.height / WORLD_HOME.height) / Math.min(box.width / width, box.height / height), ...WORLD_ZOOM) };
    const scale = Math.min(box.width / width, box.height / height) * worldView.zoom, w = box.width / scale, h = box.height / scale;
    worldView.x = clamp(worldView.x, Math.min(w / 2, width / 2), Math.max(width - w / 2, width / 2));
    worldView.y = clamp(worldView.y, Math.min(h / 2, height / 2), Math.max(height - h / 2, height / 2));
    svg.setAttribute("viewBox", `${Math.round(worldView.x - w / 2)} ${Math.round(worldView.y - h / 2)} ${Math.round(w)} ${Math.round(h)}`)
}

// Map units per screen pixel at the current zoom.
function worldUnitsPerPixel() {
    const box = el("worldMapSvg").getBoundingClientRect();
    return 1 / (Math.min(box.width / WORLD_MAP.width, box.height / WORLD_MAP.height) * worldView.zoom)
}

// Each label's box takes the width of its longest line (measured once the map is on screen).
function fitWorldLabels() {
    el("worldNodes").querySelectorAll(".wm-node:not(.wm-far, .wm-gate)").forEach(node => {
        const plate = node.querySelector(".wm-plate"), texts = [...node.querySelectorAll("text")],
            width = Math.max(...texts.map(text => text.getComputedTextLength())) + 70;
        plate.setAttribute("x", Number(texts[0].getAttribute("x")) - width / 2);
        plate.setAttribute("width", width)
    });
    worldLabelsFit = true
}

// Every shown number: at most one decimal, no float noise. Under 1, a second decimal stays only when one would misstate
// the value (0.25 stays 0.25, 0.30 shows 0.3).
function fmtNum(value) {
    const one = Math.round(value * 10) / 10;
    return String(Math.abs(value) < 1 && Math.abs(value - one) > 1e-9 ? Number(value.toFixed(2)) : one)
}
function formatNumber(value) { return Number.isInteger(value) ? String(value) : fmtNum(value) }

// Describes one passive stat, e.g. formatPassiveStat("lifePct", .04) → "+4% Maximum Life".
function formatPassiveStat(stat, value) {
    const def = passiveStatLabels[stat];
    if (!def) return `${value > 0 ? "+" : ""}${formatNumber(value)} ${stat}`;
    if (def.kind === "flag") return def.label;
    const shown = def.kind === "pct" ? value * 100 : value;
    return def.label.replace("{v}", `${shown >= 0 ? "+" : "−"}${formatNumber(Math.abs(shown))}`).replace("{u}", formatNumber(Math.abs(shown)))
}

function describePassiveStats(stats, rank = 1) {
    return Object.entries(stats).map(([stat, value]) => formatPassiveStat(stat, value * rank))
}

// A web node's name: Notables, Keystones and the Heart have titles; small nodes are named after their stat.
function passiveNodeTitle(node) { return node.title || formatPassiveStat(...Object.entries(node.stats)[0]) }

// held → allocated (or the Heart, or a chosen Mastery); available → touches what you hold and can be taken now
// (or an open Mastery); reachable → touches what you hold, but no points; locked → not connected yet (or reserved).
function passiveNodeState(key) {
    const node = getClassTree().nodes[key];
    if (node?.kind === "mastery") return masteryChoice(key) !== undefined ? "held" : masteryOpen(key) && !passiveBlockedReason(key) ? "available" : "locked";
    if (node?.kind === "reserved") return "locked";
    if (key === getClassTree().heart || getPassiveRank(key)) return "held";
    if (canAllocatePassive(key)) return "available";
    return nodeRequirementsMet(key) ? "reachable" : "locked"
}

// What a change to your allocation does for your build: DPS and Effective Life with `apply` done, against
// with it undone (falls back to regen / mana / Energy Shield). `adding`: apply is the gain (else it's the loss).
function allocationImpact(apply, undo, adding = true) {
    const snapshot = () => ({ dps: getDpsEstimate(), ehp: getEffectiveHp(), regen: getLifeRegen(), mana: getManaRegen(), es: getMaxEs() }),
        current = snapshot();
    apply();
    invalidateStats();
    const changed = snapshot();
    undo();
    invalidateStats();
    const [without, withIt] = adding ? [current, changed] : [changed, current],
        percent = (a, b) => a > 0 ? (b - a) / a * 100 : (b > 0 ? 100 : 0),
        dps = percent(without.dps, withIt.dps),
        ehp = percent(without.ehp, withIt.ehp),
        parts = [],
        add = (value, text) => parts.push({ text: `${value > 0 ? "+" : ""}${text}`, good: value > 0 });
    if (Math.abs(dps) >= .1) add(dps, `${dps.toFixed(1)}% DPS`);
    if (Math.abs(ehp) >= .1) add(ehp, `${ehp.toFixed(1)}% Effective Life`);
    if (!parts.length) {
        const regen = withIt.regen - without.regen, mana = withIt.mana - without.mana, es = withIt.es - without.es;
        if (Math.abs(regen) >= .1) add(regen, `${regen.toFixed(1)} Life Regen/s`);
        if (Math.abs(mana) >= .1) add(mana, `${mana.toFixed(1)} Mana Regen/s`);
        if (Math.abs(es) >= 1) add(es, `${Math.round(es)} Energy Shield`)
    }
    return { text: parts.length ? parts.map(part => part.text).join(" · ") : "no effect on your current build", parts, gain: adding ? Math.max(dps, ehp) : 0, label: dps >= ehp ? "DPS" : "Life" }
}

// What Apply would do for your build: the whole draft against the applied tree (called outside withTreeDraft).
function treeDraftImpact() {
    const draft = liveTreeDraft();
    return draft && allocationImpact(() => TREE_DRAFT_PARTS.forEach(part => player[part] = draft[part]), () => TREE_DRAFT_PARTS.forEach(part => player[part] = draft.base[part]))
}

// What a web node does on its own, at the end of its path: the path without it against the path with it.
function webNodeOwnImpact(key) {
    const before = (passivePath(key) || []).filter(step => step !== key);
    before.forEach(step => player.passives[step] = 1);
    invalidateStats();
    const impact = allocationImpact(() => player.passives[key] = 1, () => delete player.passives[key]);
    before.forEach(step => delete player.passives[step]);
    invalidateStats();
    return impact
}

// What taking the path to a web node (or, for a node you hold, losing it) does for your build.
function webNodeImpact(key) {
    if (getPassiveRank(key)) return { ...allocationImpact(() => delete player.passives[key], () => player.passives[key] = 1, false), held: true };
    const path = passivePath(key) || [];
    return allocationImpact(() => path.forEach(step => player.passives[step] = 1), () => path.forEach(step => delete player.passives[step]))
}

// The passive web is drawn by PixiJS (js/web-pixi.js) in the page: drag to pan, wheel or +/− to zoom, Reset for the home view (your own sector).
// Maximize lifts it over the screen below the hero bar, keeping the same view. webView is the view:
// its centre (x, y) in web units and its zoom, where 1 fits the whole web in the box. webHover is the node
// under the pointer: its path is lit and the hover card describes it.
const WEB_ZOOM = [1, 9.15], // 9.15: the closest zoom keeps its old size after the tree and its Astrolabe were spread out
    WEB_READABLE = .8, // screen pixels per web unit a search jump zooms in to, at least
    WEB_HOME_HEIGHT = 860, // web units the home view shows from top to bottom
    WEB_HOME_REACH = 800, // the home view's centre: this many web units out from the middle, along your Heart's angle (your own sector)
    WEB_NODE_SIZE = { heart: 30, reserved: 26, keystone: 32, notable: 18, mastery: 32, minor: 11 }, // Masteries stay the size of Keystones
    WEB_LABEL_SIZE = { heart: 20, reserved: 18, notable: 18, keystone: 22 },
    WEB_KEYSTONE_GROWS = [1, 1.5, 2, 2.5, 3, 3.5]; // sizes a Keystone name is checked at: fitWebText grows it up to ~3x zoomed out
let webView = { x: 0, y: 0, zoom: 1, home: true },
    webOpen = false,
    webHover = null;

// Node colours follow the game's stat colours: a node takes the colour of its first stat (Fire, Cold and
// Lightning together count as Elemental). Attribute nodes are a neutral parchment (their S / D / I letter says which),
// so red stays Life; Keystones take no colour (a gold rim instead, webNodeLook). Region glows use the same colours.
const WEB_FAMILY_COLOURS = {
    physical: "#d8cfc6", fire: "var(--c-fire)", cold: "var(--c-cold)", lightning: "var(--c-lightning)", chaos: "var(--c-chaos)",
    elemental: "var(--c-elemental)", spell: "var(--c-int)", crit: "#ffd372", speed: "var(--c-dex)", life: "var(--c-life)",
    mana: "var(--c-mana)", es: "var(--c-es)", armour: "var(--c-armour)", evasion: "var(--c-evasion)",
    attribute: "#bfb39b"
};
const WEB_STAT_FAMILY = Object.fromEntries(Object.entries({
    physical: ["physical", "damage", "twoHandDamage", "twoHandMeleeDamage", "oneHandDamage", "bowDamage", "executeDamage", "lowLifeDamage"],
    fire: ["fire"], cold: ["cold"], lightning: ["lightning"], chaos: ["chaos", "chaosAsRandom", "chaosRes", "dotDamage", "dotDuration"],
    elemental: ["elemental", "elementalRes", "maxRes"], spell: ["spell", "spellDamage", "castSpeed", "doubleCast"],
    crit: ["crit", "spellCrit", "critMulti", "critMore", "spellCritMore"], speed: ["attackSpeed", "dualWieldSpeed", "dualWield", "doubleStrike", "bowDoubleStrike", "meleeDoubleStrike"],
    life: ["life", "lifePct", "regen", "regenPct", "leech", "leechIncreased", "lifeOnKillPct"],
    mana: ["mana", "manaPct", "manaRegen", "manaOnKillPct", "manaShield", "manaCostReduction"],
    es: ["energyShield", "energyShieldPct", "esLeech"],
    armour: ["armour", "armourPct", "block", "damageReduction", "armourVsElemental", "blockToArmour"],
    evasion: ["evasion", "evasionPct", "evadeFlat"], attribute: ["str", "dex", "int"]
}).flatMap(([family, stats]) => stats.map(stat => [stat, family])));

function webNodeFamily(node) {
    if (node.kind === "keystone") return "";
    const stats = Object.keys(node.stats).filter(stat => node.stats[stat] > 0);
    if (["fire", "cold", "lightning"].filter(stat => stats.includes(stat)).length > 1) return "elemental";
    return stats.map(stat => WEB_STAT_FAMILY[stat]).find(Boolean) || ""
}

// Where every Notable and Keystone name and each region's title sits, worked out once per class. A region's
// title goes past its Keystone. Each name tries 24 directions around its node at three distances and keeps the
// one that covers no node, link or other name, preferring the sides across its region's line. Text widths are
// estimated, so the layout is the same on every screen.
const webLayouts = {};
function webLayout(tree = getClassTree()) { return webLayouts[tree.heart] ||= layoutWeb(tree) }
function layoutWeb(tree) {
    const nodes = Object.entries(tree.nodes).filter(([, node]) => node.kind !== "reserved").map(([key, node]) => Object.assign(Object.create(node), { key })), // other Hearts aren't drawn
        edges = Object.entries(tree.adjacent).flatMap(([a, list]) => list.filter(b => a < b).map(b => [tree.nodes[a], tree.nodes[b]])),
        boxes = [],
        labels = {},
        pad = 5,
        width = (text, size, bold) => text.length * size * (bold ? .6 : .55),
        unit = (x, y) => { const length = Math.hypot(x, y) || 1; return { x: x / length, y: y / length } };
    // Does the box come within `pad` of the node? Keystones are diamonds (squares turned 45°), the rest circles.
    const hitsNode = (box, node) => {
        const dx = Math.abs(node.x - clamp(node.x, box.x0, box.x1)), dy = Math.abs(node.y - clamp(node.y, box.y0, box.y1));
        return node.kind === "keystone" ? dx + dy < (WEB_NODE_SIZE.keystone + pad) * Math.SQRT2 : Math.hypot(dx, dy) < WEB_NODE_SIZE[node.kind] + pad
    };
    const hitsEdge = (box, [a, b]) => { // Liang–Barsky: does the segment a→b cross the box?
        let t0 = 0, t1 = 1;
        const dx = b.x - a.x, dy = b.y - a.y;
        for (const [p, q] of [[-dx, a.x - box.x0], [dx, box.x1 - a.x], [-dy, a.y - box.y0], [dy, box.y1 - a.y]]) {
            if (!p) { if (q < 0) return false; continue }
            const t = q / p;
            if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
            if (t0 > t1) return false
        }
        return true
    };
    const overlaps = (a, b) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
    // A w×h box whose near edge sits d units from node in direction u.
    const boxAt = (node, u, d, w, h) => {
        const reach = Math.min(Math.abs(u.x) > 1e-6 ? w / 2 / Math.abs(u.x) : Infinity, Math.abs(u.y) > 1e-6 ? h / 2 / Math.abs(u.y) : Infinity),
            cx = node.x + u.x * (d + reach), cy = node.y + u.y * (d + reach);
        return { cx, cy, x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 }
    };
    const clashes = box => nodes.filter(node => hitsNode(box, node)).length + edges.filter(edge => hitsEdge(box, edge)).length + boxes.filter(other => overlaps(box, other)).length;
    const titles = tree.regions.map(region => {
        const tip = region.tip || tree.nodes[region.keys.at(-1)],
            box = boxAt(tip, unit(tip.x, tip.y), WEB_NODE_SIZE.keystone + 26, Math.max(width(region.title, 30, true), width(region.text, 16)), 58);
        boxes.push(box);
        return { title: region.title, text: region.text, x: Math.round(box.cx), y: Math.round(box.y0 + 26), tip: { x: tip.x, y: tip.y } }
    });
    // Notable and Heart names: the clearest of 72 spots near the node (they're placed first; Keystone names keep clear of them).
    const nameSpots = [];
    Object.entries(tree.nodes).filter(([, node]) => WEB_LABEL_SIZE[node.kind] && node.kind !== "keystone" && node.kind !== "reserved").forEach(([key, node]) => {
        const size = WEB_LABEL_SIZE[node.kind], w = width(passiveNodeTitle(node), size, false), h = size * 1.15,
            axis = unit(node.x, node.y);
        let best = null;
        [2, 18, 36].forEach(gap => {
            const d = WEB_NODE_SIZE[node.kind] + pad + gap;
            for (let i = 0; i < 24; i++) {
                const u = { x: Math.cos(i * Math.PI / 12), y: Math.sin(i * Math.PI / 12) },
                    box = boxAt(node, u, d, w, h),
                    cost = 1000 * clashes(box) + 40 * Math.abs(u.x * axis.x + u.y * axis.y) + d;
                if (!best || cost < best.cost) best = { ...box, cost }
            }
        });
        boxes.push(best);
        nameSpots.push({ node, x: best.cx - node.x, y: best.cy - node.y, w, h, ink: h });
        labels[key] = { x: Math.round(best.cx), y: Math.round(best.cy + size * .35), clash: best.cost >= 1000 }
    });
    // Keystone names. Each tries spots around its diamond (just clear of it, then further out), on one line or two, and
    // keeps those clear of every node, connector and other name at each size fitWebText grows it to when zoomed out
    // (WEB_KEYSTONE_GROWS; Notable names only show at the first two). labels[key].options: best first, each clear up to
    // its `grow`; fitWebText shows the first that fits the zoom, so a name that can't stay put moves into clear space.
    const growBox = (o, g) => { // the name's box at size g, grown away from its node as fitWebText does
        const length = Math.hypot(o.x, o.y) || 1, reach = (g - 1) * (Math.abs(o.x) * o.w + Math.abs(o.y) * o.h) / 2 / length,
            cx = o.node.x + o.x * (1 + reach / length), cy = o.node.y + o.y * (1 + reach / length);
        return { x0: cx - g * o.w / 2, x1: cx + g * o.w / 2, y0: cy - g * o.ink / 2, y1: cy + g * o.ink / 2 }
    };
    const segmentGap = (p, [a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) },
        clearOf = (box, near, others) => !near.nodes.some(node => hitsNode(box, node)) && !near.edges.some(edge => hitsEdge(box, edge)) && !others.some(other => overlaps(box, other)),
        top = WEB_KEYSTONE_GROWS.at(-1),
        // Names to keep clear of at each size: other Keystones' (added as they're placed) and, while they show, Notables' (they grow ~13% more).
        grownNames = WEB_KEYSTONE_GROWS.map(g => g <= 1.5 ? nameSpots.map(o => growBox(o, g * 1.13)) : []);
    nodes.filter(node => node.kind === "keystone").forEach(node => {
        const key = node.key, words = passiveNodeTitle(node).split(" "), texts = [words.join(" ")], axis = unit(node.x, node.y), candidates = [];
        if (words.length > 1) { // two lines, split nearest the middle
            const middle = i => Math.abs(words.slice(0, i).join(" ").length * 2 - words.join(" ").length),
                at = words.slice(1).reduce((best, _, i) => middle(i + 1) < middle(best) ? i + 1 : best, 1);
            texts.push(`${words.slice(0, at).join(" ")}\n${words.slice(at).join(" ")}`)
        }
        const near = { nodes: nodes.filter(other => Math.hypot(other.x - node.x, other.y - node.y) < 1400), edges: edges.filter(edge => segmentGap(node, edge) < 1400) };
        texts.forEach((text, lines) => {
            const { w, h } = measureWebLabel(text), ink = h * .82;
            for (let i = 0; i < 24; i++) {
                const u = { x: Math.cos(i * Math.PI / 12), y: Math.sin(i * Math.PI / 12) };
                let d = WEB_NODE_SIZE.keystone * .7; // just clear of its own diamond
                while (hitsNode(boxAt(node, u, d, w, ink), node)) d++;
                [0, 12, 28, 48, 80, 120].forEach(gap => {
                    const at = boxAt(node, u, d + gap, w, ink),
                        o = { text, node, x: at.cx - node.x, y: at.cy - node.y, w, h, ink, cost: 40 * Math.abs(u.x * axis.x + u.y * axis.y) + 2 * gap + 30 * lines },
                        // Each size's box holds the smaller ones, so only what the biggest touches needs checking.
                        big = growBox(o, top), reach = { x0: big.x0 - 60, x1: big.x1 + 60, y0: big.y0 - 60, y1: big.y1 + 60 },
                        local = { nodes: near.nodes.filter(other => other.x > reach.x0 && other.x < reach.x1 && other.y > reach.y0 && other.y < reach.y1), edges: near.edges.filter(edge => hitsEdge(reach, edge)) };
                    let grow = 0;
                    for (const [level, g] of WEB_KEYSTONE_GROWS.entries()) { if (!clearOf(growBox(o, g), local, grownNames[level])) break; grow = g }
                    if (grow) candidates.push({ ...o, grow, score: o.cost - (grow >= top ? 60 : 0) })
                })
            }
        });
        // Best first; a later spot is kept only if it stays clear to a bigger size. Nothing clear: straight out from the centre.
        const options = [];
        candidates.sort((p, q) => p.score - q.score).forEach(o => { if (!options.length || o.grow > options.at(-1).grow) options.push(o) });
        if (!options.length) { const { w, h } = measureWebLabel(texts[0]), at = boxAt(node, axis, WEB_NODE_SIZE.keystone * Math.SQRT2 + pad + 12, w, h * .82); options.push({ text: texts[0], node, x: at.cx - node.x, y: at.cy - node.y, w, h, ink: h * .82, grow: top }) }
        const shown = g => options.find(o => o.grow >= g - 1e-6) || options.at(-1);
        WEB_KEYSTONE_GROWS.forEach((g, level) => grownNames[level].push(growBox(shown(g), g)));
        boxes.push(growBox(shown(1), 1));
        labels[key] = { options: options.map(o => ({ text: o.text, x: Math.round(o.x), y: Math.round(o.y), w: o.w, h: o.h, grow: o.grow })), clash: !candidates.length }
    });
    const sky = astrolabeRim(nodes) + 150, // the Astrolabe's rim and sector stars (web-pixi.js)
        xs = [...nodes.map(node => node.x), ...boxes.flatMap(box => [box.x0, box.x1]), -sky, sky],
        ys = [...nodes.map(node => node.y), ...boxes.flatMap(box => [box.y0, box.y1]), -sky, sky],
        margin = 30,
        bounds = { x: Math.min(...xs) - margin, y: Math.min(...ys) - margin };
    bounds.width = Math.max(...xs) + margin - bounds.x;
    bounds.height = Math.max(...ys) + margin - bounds.y;
    return { labels, titles, bounds }
}

// The impact lines of a node tooltip: gains in green, losses in red.
function impactHtml(impact, heading) {
    const parts = impact.parts.length ? impact.parts.map(part => `<span class="${part.good ? "tip-gain" : "tip-loss"}">${escapeHtml(part.text)}</span>`).join(" · ") : `<span class="tiny">no effect on your current build</span>`;
    return `<p class="tip-impact">${heading ? `<span class="tiny">${heading}:</span> ` : ""}${parts}</p>`
}

// The hover card of a web node: name, kind and region, what it does, its DPS / Life impact and what a click does.
function webTipHtml(key) {
    const tree = getClassTree(),
        node = tree.nodes[key];
    if (!node) return "";
    const region = tree.regions.find(r => r.key === node.region),
        kind = { heart: "Start", reserved: "Start", keystone: "Keystone", notable: "Notable", mastery: "Mastery" }[node.kind] || (node.attribute ? "Attribute node" : "Small node"),
        lines = Object.entries(node.stats).map(([stat, value]) => `<li>${escapeHtml(formatPassiveStat(stat, value))}</li>`).join(""),
        head = `<h3 class="tip-title kind-${node.kind}">${escapeHtml(passiveNodeTitle(node))}</h3><span class="tiny">${kind}${region ? ` · ${escapeHtml(region.title)}` : ""}</span>${lines ? `<ul>${lines}</ul>` : ""}`;
    if (node.kind === "heart") return head + `<p class="tiny">Your start. Every path begins here. ${brillianceOpen() ? `Click it to open ${player.brilliancePath ? "your Brilliance Path" : "Brilliance and choose a Path"}.` : "Brilliance opens here with your first Labyrinth boss kill."}</p>`;
    if (node.kind === "reserved") return head + `<p class="tiny">Another class starts here.</p>`;
    if (node.kind === "mastery") return head + masteryEffectsHtml(key, false);
    const impact = webNodeImpact(key),
        path = passivePath(key) || [],
        reason = passiveBlockedReason(key);
    if (impact.held) {
        const refund = passiveRefundSet(key), paid = respecCost(refund.filter(step => treeChange("passives", step) !== "add").length),
            beyond = refund.length > 1 ? ` and the ${refund.length - 1} node${refund.length === 2 ? "" : "s"} beyond it` : "";
        return head + impactHtml(impact, "It gives you") + `<p class="tiny">${treeChange("passives", key) === "add" ? `Not applied yet. Click to take it back${beyond}.` : !passiveRespecMode ? "Allocated. Turn on Respec to refund it." : `Click to mark it${beyond} for refund${paid ? ` (${paid.toLocaleString()} gold)` : ""}.`}</p>`
    }
    // A node at the end of a longer path: what it gives on its own first, then the whole path.
    return head + (path.length > 1 ? impactHtml(webNodeOwnImpact(key), "On its own") : "") + impactHtml(impact, path.length > 1 ? `Path of ${path.length} points` : "Taking it")
        + `<p class="tiny">${treeChange("passives", key) === "refund" ? "Marked for refund. " : ""}${reason ? `<span class="web-blocked">${escapeHtml(reason)}</span>` : `Click to take ${path.length > 1 ? `all ${path.length} points` : "it"}.`}</p>`
}

// The chosen picker row's running border tracer (.mastery-trace, styles.css): stacked faint dashes make a streak with a smooth tail.
// Its lap is phased to the clock, so it doesn't jump back to the start when the picker re-renders.
const MASTERY_PICKER_LAP_S = 5;
const masteryTraceSvg = () => `<svg class="mastery-trace" aria-hidden="true" style="animation-delay:-${(performance.now() / 1000 % MASTERY_PICKER_LAP_S).toFixed(2)}s">${'<rect pathLength="100"/>'.repeat(12)}</svg>`;

function masteryEffectsHtml(key, buttons) {
    const node = getClassTree().nodes[key], open = masteryOpen(key), chosen = masteryChoice(key);
    const rows = passiveMasteries[node.mastery].effects.map((effect, i) => {
        const holder = masteryEffectHolder(node.mastery, i, key), text = escapeHtml(describePassiveStats(effect).join(", ")),
            note = holder ? "Held by another Mastery" : chosen === i ? "Chosen" : "";
        if (!buttons) return `<li class="${chosen === i ? "mastery-chosen" : holder ? "mastery-taken" : ""}">${text}${note ? ` <span class="tiny">(${note.toLowerCase()})</span>` : ""}</li>`;
        return `<button type="button" class="mastery-option${chosen === i ? " chosen" : ""}" data-mastery-choose="${key}:${i}"${holder ? " disabled" : ""}><span class="mastery-text">${text}</span>${note ? `<span class="tiny">${note}</span>` : impactHtml(masteryImpact(key, i))}${chosen === i ? masteryTraceSvg() : ""}</button>`
    });
    if (buttons) return rows.join("");
    // "Requires Bow": red while the weapon isn't equipped.
    const needs = masteryRequirement(key), requires = needs ? `<p class="tiny${needs.met() ? "" : " web-blocked"}">${needs.text}</p>` : "";
    if (chosen !== undefined) return requires + `<ul><li class="mastery-chosen">${escapeHtml(describePassiveStats(passiveMasteries[node.mastery].effects[chosen]).join(", "))}</li></ul><p class="tiny">Click to change it (${MASTERY_CHANGE_GOLD.toLocaleString()} gold).</p>`;
    const foot = !open ? "Take a Notable in this cluster to open it." : needs && !needs.met() ? `Equip a ${needs.text.replace(/^Requires (a )?/, "")} to choose one.` : "Click to choose one effect (free).";
    return requires + `<ul>${rows.join("")}</ul><p class="tiny">${foot} Each effect can be held once on the tree.</p>`
}
function masteryImpact(key, index) {
    const before = player.masteries[key];
    return allocationImpact(() => player.masteries[key] = index, () => { if (before === undefined) delete player.masteries[key]; else player.masteries[key] = before })
}

// The Mastery picker: a small panel beside the Mastery's crest (placed like the hover card).
function openMasteryPicker(key) {
    if (!treeDraftDepth && liveTreeDraft()) return withTreeDraft(() => openMasteryPicker(key));
    const node = getClassTree().nodes[key], at = webNodeScreen(key);
    if (!node || !at) return;
    hideWebTip();
    let picker = el("masteryPicker");
    if (!picker) {
        picker = document.createElement("div");
        picker.id = "masteryPicker";
        picker.className = "web-tip mastery-picker";
        picker.setAttribute("role", "dialog");
        document.body.appendChild(picker)
    }
    const chosen = masteryChoice(key);
    picker.dataset.key = key;
    picker.setAttribute("aria-label", node.title);
    picker.innerHTML = `<div class="mastery-head"><h3>${escapeHtml(node.title)}</h3><button type="button" class="mastery-close" data-mastery-close aria-label="Close">✕</button></div>`
        + `<p class="tiny">${chosen === undefined ? "Choose one effect. The first choice is free." : `Changing it costs ${MASTERY_CHANGE_GOLD.toLocaleString()} gold.`} Each effect can be held once on the tree.</p><div class="mastery-options">${masteryEffectsHtml(key, true)}</div>`;
    picker.hidden = false;
    const width = picker.offsetWidth, height = picker.offsetHeight, x = at.x / uiZoom, y = at.y / uiZoom;
    picker.style.left = `${clamp(x - width / 2, 8, viewW() - width - 8)}px`;
    picker.style.top = `${Math.max(8, y + 12 + height > viewH() - 8 ? y - 40 - height : y + 12)}px`
}
function closeMasteryPicker() {
    const picker = el("masteryPicker");
    if (picker) picker.hidden = true
}

// Node hover card: appears WEB_TIP_DELAY ms after the pointer settles on a node, just below the pointer,
// and follows it. Once one is showing, moving to the next node swaps the card at once (no second wait).
const WEB_TIP_DELAY = 120,
    WEB_TIP_WARM = 400; // ms after a card hides during which the next one shows at once
let webTip = { key: null, timer: 0, shownAt: 0, hiddenAt: 0, x: 0, y: 0 };

function webTipElement() {
    let tip = document.getElementById("webTip");
    if (!tip) {
        tip = document.createElement("div");
        tip.id = "webTip";
        tip.className = "web-tip";
        tip.setAttribute("role", "tooltip");
        tip.hidden = true;
        document.body.appendChild(tip)
    }
    return tip
}

// key: "web:<node>" or "brl:<node>". at: {x, y} in client pixels (the pointer, or under the node on touch).
function scheduleWebTip(key, at, now = false) {
    clearTimeout(webTip.timer);
    Object.assign(webTip, { x: at.x, y: at.y });
    webTip.key = key;
    const warm = !webTipElement().hidden || performance.now() - webTip.hiddenAt < WEB_TIP_WARM;
    if (now || warm) showWebTip();
    else webTip.timer = setTimeout(showWebTip, WEB_TIP_DELAY)
}

function showWebTip() {
    if (!treeDraftDepth && liveTreeDraft()) return withTreeDraft(showWebTip);
    const tip = webTipElement(),
        [kind, key] = (webTip.key || "").split(":"),
        html = kind === "web" ? webTipHtml(key) : kind === "brl" ? brillianceTipHtml(key) : "";
    if (!html) return hideWebTip();
    tip.innerHTML = html;
    tip.hidden = false;
    placeWebTip()
}

// Below and slightly right of the pointer; flipped above it, or nudged left, when it would leave the window.
function placeWebTip(at) {
    const tip = webTipElement();
    if (at) Object.assign(webTip, { x: at.x, y: at.y });
    if (tip.hidden) return;
    const gap = 18,
        width = tip.offsetWidth,
        height = tip.offsetHeight,
        x = webTip.x / uiZoom, y = webTip.y / uiZoom, // webTip holds screen pixels
        left = clamp(x + 8, 8, viewW() - width - 8),
        top = y + gap + height > viewH() - 8 ? y - gap - height : y + gap;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, top)}px`
}

function hideWebTip() {
    clearTimeout(webTip.timer);
    const tip = document.getElementById("webTip");
    if (tip && !tip.hidden) { tip.hidden = true; webTip.hiddenAt = performance.now() }
    webTip.key = null
}

// Lights the path to a node.
function setWebHover(key) {
    if (key === webHover) return;
    webHover = key;
    drawWeb()
}

// The tree page, drawn with the pending draft in place (js/town.js). Apply's card (what all the changes do) is worked
// out against the applied tree once per change, outside the draft.
function renderPassiveTree() {
    if (!player) return;
    const changes = treeDraftChanges();
    if (changes) liveTreeDraft().impact ||= treeDraftImpact();
    withTreeDraft(() => drawPassiveTree(changes))
}
function drawPassiveTree(changes) {
    const available = getPassivePointsAvailable(),
        spent = getPassivePointsSpent(),
        applied = getPassivePointsSpent((liveTreeDraft()?.base || player).passives), // Reset Tree works on the applied tree
        refundCost = respecCostPerPoint();
    // The host bar over the web: Infinite progress on the left, the search in the centre with spent points (and Brilliance
    // Motes) right of it, Respec and Reset Tree in the right corner.
    el("passiveSummary").innerHTML = `${spent} / ${getTotalPassivePoints()} spent${brillianceOpen() ? ` · <b class="brilliance-count">${getBrillianceMotesAvailable()}</b> Brilliance Mote${getBrillianceMotesAvailable() === 1 ? "" : "s"}` : ""}`;
    el("resetPassivesButton").disabled = !applied || player.gold < applied * refundCost;
    el("resetPassivesButton").textContent = applied && refundCost ? `Reset Tree (${(applied * refundCost).toLocaleString()}g)` : "Reset Tree";
    // The web's frame is built once; PixiJS draws the web into its canvas (or a notice shows, without WebGL).
    if (!el("webFrame")) {
        el("passiveTree").innerHTML = `<div id="webFrame" class="web-frame">${pixiSupported() ? "" : PIXI_NO_WEBGL}<div id="passiveAvailable" class="web-points" hidden></div><div id="passivePending" class="web-pending" hidden><button type="button" id="passiveApplyButton" class="primary">Apply</button><button type="button" id="passiveDiscardButton">Discard</button></div><div id="webControls" class="web-zoom"></div></div><div id="passiveBottom"></div>`;
        el("webFrame").append(el("passiveHost"))
    }
    el("passiveAvailable").hidden = !available && !changes;
    el("passiveAvailable").innerHTML = `Passives Available: <b>${available}</b>`;
    // Apply / Discard under it while the tree holds unapplied changes. Apply's card: what they do, and their gold.
    el("passivePending").hidden = !changes;
    if (changes) {
        const apply = el("passiveApplyButton"), short = player.gold < changes.gold, impact = liveTreeDraft().impact;
        apply.textContent = changes.gold ? `Apply (${changes.gold.toLocaleString()} gold)` : "Apply";
        apply.disabled = short;
        apply.dataset.tip = short ? `These changes cost ${changes.gold.toLocaleString()} gold; you have ${player.gold.toLocaleString()}.`
            : `Apply ${changes.count} change${changes.count === 1 ? "" : "s"} (Enter): ${impact?.text || "no effect on your current build"}.${changes.refunds ? ` Refunds ${changes.refunds} point${changes.refunds === 1 ? "" : "s"}.` : ""}`;
        const discard = el("passiveDiscardButton"), armed = armedButton === "tree-discard";
        discard.textContent = armed ? "Confirm discard?" : "Discard";
        discard.classList.toggle("confirming", armed);
        discard.dataset.tip = "Drop every change you haven't applied. Click twice, or press Backspace twice."
    }
    el("passiveInfinite").hidden = !infiniteUnlocked();
    if (infiniteUnlocked()) setHtml("passiveInfinite", renderInfiniteBar());
    if (pixiSupported()) {
        const stage = webStage();
        if (!stage.canvas.isConnected) { stage.canvas.setAttribute("role", "img"); stage.canvas.setAttribute("aria-label", "Passive web"); el("webFrame").prepend(stage.canvas) }
    }

    const bonuses = Object.entries(getPassiveStats()).filter(([stat, value]) => value && passiveStatLabels[stat]).map(([stat, value]) => `<li>${escapeHtml(formatPassiveStat(stat, value))}</li>`).join("");
    // Respec: pressed while Respec mode is on (the gold shows on Apply).
    const respecButton = el("passiveRespecButton");
    respecButton.setAttribute("aria-pressed", passiveRespecMode);
    respecButton.dataset.tip = `Respec: refunds ${refundCost ? `cost ${refundCost.toLocaleString()} gold per point` : "are free until level 10"}. Click passive or Brilliance nodes you hold to mark them, and every node that depends on them, for refund, then Apply.`;
    setHtml("webControls", `<button type="button" data-web-zoom="in" aria-label="Zoom in">+</button><button type="button" data-web-zoom="out" aria-label="Zoom out">−</button><button type="button" data-web-zoom="reset" data-tip="Back to the home view, centred on the Heart">Center</button>`
        + (webOpen ? `<button type="button" data-web-zoom="close">Minimize</button>` : `<button type="button" data-web-zoom="open">Maximize</button>`));
    setHtml("passiveBottom", `<details class="tree-bonuses"><summary>Total bonuses from your passive tree</summary>${bonuses ? `<ul>${bonuses}</ul>` : `<p class="tiny">No points allocated yet.</p>`}</details>`);
    el("passiveView").querySelector(".content-panel").classList.toggle("web-open", webOpen);
    el("passiveBackdrop").hidden = !webOpen;
    drawWeb();
    drawBrilliance();
    applyPassiveSearch();
    applyWebView();
    const picker = el("masteryPicker");
    if (picker && !picker.hidden) { if (masteryOpen(picker.dataset.key)) openMasteryPicker(picker.dataset.key); else closeMasteryPicker() }
    if (webTip.key && !webTipElement().hidden) showWebTip()
}

// Screen pixels per web unit when the whole web fits the box (zoom 1).
function webFitScale() {
    const box = el("passiveTree").querySelector(".web-svg")?.getBoundingClientRect(), bounds = webLayout().bounds;
    return box?.width && box.height ? Math.min(box.width / bounds.width, box.height / bounds.height) : 0
}
const webUnitsPerPixel = () => 1 / (webFitScale() * webView.zoom);

// Fits the view to the box: the home view is centred out in your own sector (WEB_HOME_REACH); otherwise it pans and zooms inside the web's bounds.
function applyWebView() {
    const canvas = el("passiveTree").querySelector(".web-svg"), fit = webFitScale();
    if (!fit) return;
    const box = canvas.getBoundingClientRect(), bounds = webLayout().bounds;
    if (webView.home) {
        const heart = getClassTree().nodes[getClassTree().heart], angle = Math.atan2(heart.y, heart.x),
            centre = { x: WEB_HOME_REACH * Math.cos(angle), y: WEB_HOME_REACH * Math.sin(angle) };
        webView = { ...centre, zoom: webHomeZoom(box, fit, centre), home: true }
    }
    else {
        webView.zoom = clamp(webView.zoom, ...WEB_ZOOM);
        const w = box.width / (fit * webView.zoom), h = box.height / (fit * webView.zoom),
            middle = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
        webView.x = clamp(webView.x, Math.min(bounds.x + w / 2, middle.x), Math.max(bounds.x + bounds.width - w / 2, middle.x));
        webView.y = clamp(webView.y, Math.min(bounds.y + h / 2, middle.y), Math.max(bounds.y + bounds.height - h / 2, middle.y))
    }
    placeWeb(webView.x, webView.y, fit * webView.zoom)
}

// The home view shows about WEB_HOME_HEIGHT web units around its centre (a tall frame, like Maximize, keeps the
// same scale and so shows more, not less). It eases out a little (at most 30%) until no region title is cut by the
// frame's edge: each title is either fully in view or fully out.
function webHomeZoom(box, fit, centre = { x: 0, y: 0 }) {
    const base = Math.min(box.height, box.width / 3) / WEB_HOME_HEIGHT / fit, titles = webLayout().titles || [];
    for (let step = 0; step <= 15; step++) {
        const zoom = base * (1 - step * .02), halfW = box.width / (fit * zoom) / 2, halfH = box.height / (fit * zoom) / 2,
            cut = titles.some(t => {
                const w = Math.max(t.title.length * 17, (t.text || "").length * 8) / 2, x0 = t.x - centre.x - w, x1 = t.x - centre.x + w, y0 = t.y - centre.y - 26, y1 = t.y - centre.y + 36;
                const inX = x1 > -halfW && x0 < halfW, inY = y1 > -halfH && y0 < halfH;
                return inX && inY && (x0 < -halfW || x1 > halfW || y0 < -halfH || y1 > halfH)
            });
        if (!cut) return zoom
    }
    return base
}

// Moves or zooms the web without rebuilding it ({ home: true } returns to the home view).
function setWebView(view) {
    webView = { ...webView, home: false, ...view };
    applyWebView()
}

// Brilliance in the Heart: open, the centre of the web shows your Path's tree (js/web-pixi.js), framed in view.
let brillianceView = false;
function setBrillianceView(open) {
    brillianceView = open;
    hideWebTip();
    drawBrilliance();
    const box = el("passiveTree").querySelector(".web-svg")?.getBoundingClientRect(), fit = webFitScale();
    if (open && box?.width && fit) setWebView({ x: 0, y: 0, zoom: Math.min(box.width, box.height) / (heartDiscRadius() * 2 + 120) / fit })
}

// Maximizes the web over the page (or puts it back), keeping the same view.
function setWebOpen(open) {
    webOpen = open;
    hideWebTip();
    closeMasteryPicker();
    renderPassiveTree()
}

// After the Tier 10 boss: progress to the next Infinite rank, faint in the host bar's left corner (clear on hover).
function renderInfiniteBar() {
    const rank = getInfiniteRank(),
        into = player.infiniteKills % INFINITE_KILLS_PER_RANK,
        tip = `×${formatNumber(infiniteMore())} more Life, Energy Shield, Armour, Evasion and Damage · +${INFINITE_RANK_YIELD * rank}% Quantity and Rarity in Ruin maps · Next reward at Ruin ${(Math.floor(rank / INFINITE_REWARD_EVERY) + 1) * INFINITE_REWARD_EVERY} · Level Milestones +${Math.round(milestoneBonus() * 100)}%\nEach rank: +${Math.round(INFINITE_RANK_MORE * 100)}% more Life, Energy Shield, Armour, Evasion and Damage, and +${INFINITE_RANK_YIELD}% Item Quantity and Rarity in Ruin maps. Every ${INFINITE_REWARD_EVERY} ranks: a reward. Ruin monsters scale too, but slower.`;
    return `<div class="web-infinite-body" data-tip="${escapeHtml(tip)}"><b>Ruin ${rank}</b>`
        + `<span class="web-infinite-track"><span style="width:${(into / INFINITE_KILLS_PER_RANK * 100).toFixed(1)}%"></span></span>`
        + `<span>${infiniteAtPeak() ? `${(INFINITE_KILLS_PER_RANK - into).toLocaleString()} packs to Ruin ${rank + 1}` : `Held at Ruin ${infiniteRunRank()}`}</span></div>`
}

// Passive search: outlines every web and Brilliance node whose name or text contains the query (any case).
// Returns the matches, name matches first. Runs again after every re-render so the outline stays put.
let passiveSearchFlash = null, // { key, at }: the node last jumped to (it flashes, js/web-pixi.js)
    passiveSearchHits = new Set();
const PASSIVE_SEARCH_FLASH_MS = 1500;
function passiveSearchEntries() {
    const web = Object.entries(getClassTree().nodes).filter(([, node]) => node.kind !== "heart" && node.kind !== "reserved").map(([key, node]) => {
        const title = passiveNodeTitle(node),
            effects = node.kind === "mastery" ? passiveMasteries[node.mastery].effects.map(effect => describePassiveStats(effect).join(" ")).join(" ") : "";
        return { key, title, text: `${title} ${describePassiveStats(node.stats).join(" ")} ${effects}` }
    });
    if (!brillianceOpen() || !player.brilliancePath) return web;
    return web.concat(Object.values(getBrillianceNodes()).filter(node => node.pathKey === player.brilliancePath).map(node => ({
        key: node.key,
        title: node.kind === "path" ? `${node.title} (path)` : node.title,
        text: `${node.title} ${node.kind === "end" ? `${brillianceText(node)} ${brillianceText(node, "downside")}` : brillianceStatsText(node)}`
    })))
}
function applyPassiveSearch() {
    const re = searchRegex(el("passiveSearch").value),
        matches = re ? passiveSearchEntries().filter(entry => re.test(entry.text)).map(entry => ({ key: entry.key, title: entry.title, named: re.test(entry.title) })) : [],
        hits = new Set(matches.map(match => match.key));
    if (hits.size !== passiveSearchHits.size || matches.some(match => !passiveSearchHits.has(match.key))) {
        passiveSearchHits = hits;
        drawWeb();
        drawBrilliance()
    }
    return matches.sort((a, b) => b.named - a.named)
}
function showPassiveSearchList(matches) {
    el("passiveSearchList").innerHTML = matches.length
        ? matches.map(match => `<li><button type="button" data-search-node="${match.key}">${escapeHtml(match.title)}</button></li>`).join("")
        : `<li class="tiny">No nodes found</li>`;
    el("passiveSearchList").hidden = false
}
// Centres the web on a node, zoomed in enough to read (or opens the Heart's Brilliance disc), and flashes it.
function jumpToPassiveNode(key) {
    const node = getClassTree().nodes[key], fit = webFitScale();
    if (!node && !getBrillianceNodes()[key]) return;
    passiveSearchFlash = { key, at: Date.now() };
    applyPassiveSearch();
    if (node) setWebView({ x: node.x, y: node.y, zoom: Math.max(webView.zoom, fit ? WEB_READABLE / fit : 1) });
    else setBrillianceView(true)
}

// A Brilliance end node's text (or downside) with its numbers filled in.
function brillianceText(node, field = "text") { return (node[field] || "").replace(/\{(\w+)\}/g, (_, name) => node.values?.[name]?.join("/") ?? name) }

// A home or pathing node's small stats, e.g. "+3% Attack Speed, 0.2% of hit damage leeched as Life".
const brillianceStatsText = node => describePassiveStats(node.stats || {}).join(", ");

// Stackers: the live bonus a soft-scaling end node gives (or would give) your character now.
function brillianceStackerText(node) {
    if (!node.stacker) return "";
    const stat = brillianceStackerStat(node.stacker),
        bonus = node.values.k[0] / 100 * Math.sqrt(Math.max(0, stat) / node.values.unit[0]);
    return `With your current ${formatBig(Math.round(stat))}: ${Math.round(bonus * 100)}% more.`
}

// One Path's tree, drawn by PixiJS (js/web-pixi.js): your Path live under the web (own), or a still preview in the Path picker.
function renderBrillianceTree(pathKey, own) {
    if (!pixiSupported()) return PIXI_NO_WEBGL;
    const label = `aria-label="Path of the ${escapeHtml(getBrilliancePath(player.classKey, pathKey).title)}" style="aspect-ratio:${brillianceAspect(pathKey)}"`;
    return own ? `<div class="brilliance-stage" role="img" ${label}></div>` : `<canvas class="brl-preview" data-path="${pathKey}" role="img" ${label}></canvas>`
}

// What taking a Brilliance node (and the nodes before it) or losing it (and the nodes beyond it) does for your build.
function brillianceImpact(key) {
    const nodes = getBrillianceNodes();
    if (brillianceRank(key)) {
        const branch = brillianceBranch(key), saved = { ...player.brilliance };
        return { ...allocationImpact(() => branch.forEach(step => delete player.brilliance[step]), () => player.brilliance = saved, false), held: true, count: branch.length }
    }
    const steps = [];
    for (let step = key; step && !brillianceRank(step); step = nodes[step].after) steps.push(step);
    return { ...allocationImpact(() => steps.forEach(step => player.brilliance[step] = 1), () => steps.forEach(step => delete player.brilliance[step])), count: steps.length }
}

// The hover card of a Brilliance node (`own`: on your chosen Path, so it shows the impact and what a click does).
function brillianceTipHtml(key) {
    const node = getBrillianceNodes()[key];
    if (!node) return "";
    const path = getBrilliancePath(player.classKey, node.pathKey),
        own = player.brilliancePath === node.pathKey,
        kind = node.kind === "home" ? "Home node · take it first" : node.kind === "end" ? `End node · ${escapeHtml(node.title)} avenue` : `Pathing node · ${escapeHtml(node.title)} avenue`,
        body = node.kind === "end"
            ? `<p class="tip-text">${escapeHtml(brillianceText(node))}</p><p class="tip-loss">${escapeHtml(brillianceText(node, "downside"))}</p>${node.stacker ? `<p class="tiny">${escapeHtml(brillianceStackerText(node))}</p>` : ""}`
            : `<ul>${describePassiveStats(node.stats).map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`,
        head = `<h3 class="tip-title kind-${node.kind === "end" ? "keystone" : "notable"}">${escapeHtml(node.kind === "home" ? `Path of the ${path.title}` : node.title)}</h3><span class="tiny">${kind}</span>${body}`;
    if (!own) return head + `<p class="tiny">${player.brilliancePath ? "Another Path's node." : "Preview: choose this Path to take its nodes."}</p>`;
    const held = brillianceRank(key) > 0,
        reason = held ? "" : brillianceBlockedReason(key),
        impact = brillianceOpen() ? brillianceImpact(key) : null,
        refund = respecCostPerPoint();
    if (held) return head + (impact ? impactHtml(impact, impact.count > 1 ? `It and the ${impact.count - 1} node${impact.count === 2 ? "" : "s"} beyond it give you` : "It gives you") : "") + `<p class="tiny">${treeChange("brilliance", key) === "add" ? `Not applied yet. Click to take it back${impact?.count > 1 ? " with the nodes beyond it" : ""}.` : !passiveRespecMode ? "Allocated. Turn on Respec to refund it." : `Click to mark it${impact?.count > 1 ? ` and the nodes beyond it` : ""} for refund${refund ? ` (${(refund * (impact?.count || 1)).toLocaleString()} gold)` : ""}.`}</p>`;
    const blocked = reason && !reason.startsWith("Path to it first");
    return head + (impact ? impactHtml(impact, impact.count > 1 ? `Path of ${impact.count} Motes` : "Taking it") : "")
        + `<p class="tiny">${treeChange("brilliance", key) === "refund" ? "Marked for refund. " : ""}${blocked ? `<span class="web-blocked">${escapeHtml(reason)}</span>` : `Click to take ${impact?.count > 1 ? `all ${impact.count} nodes` : "it"} (one Brilliance Mote each).`}</p>`
}

// The Path picker: all three Paths side by side with hoverable trees (like PoE's Ascendancy choice).
function openPathPicker(unlocked) {
    if (!player || !brillianceOpen()) return;
    el("pathPickerTitle").textContent = unlocked === true ? "Choose a Path" : "Paths of Brilliance";
    el("pathPickerText").textContent = player.brilliancePath ? `You walk the Path of the ${getBrilliancePath().title}. Changing it costs ${formatBig(BRILLIANCE_PATH_CHANGE_GOLD)} gold and refunds every Brilliance Mote.` : `Hover the nodes to see what each Path offers. Choosing is free, but changing your Path later costs ${formatBig(BRILLIANCE_PATH_CHANGE_GOLD)} gold.`;
    el("pathPickerList").innerHTML = brilliancePaths[player.classKey].map(path => {
        const current = player.brilliancePath === path.key;
        return `<article class="path-card${current ? " current" : ""}"><h3>Path of the ${escapeHtml(path.title)}</h3><p class="tiny">${escapeHtml(path.text)}</p>${renderBrillianceTree(path.key, false)}`
            + `<button type="button" data-path-choose="${path.key}"${current ? " disabled" : ""}>${current ? "Your Path" : player.brilliancePath ? `Change to the ${escapeHtml(path.title)} (${formatBig(BRILLIANCE_PATH_CHANGE_GOLD)} gold)` : `Choose Path of the ${escapeHtml(path.title)}`}</button></article>`
    }).join("");
    el("pathPickerModal").hidden = false;
    if (pixiSupported()) drawBrilliancePreviews()
}

function closePathPicker() {
    el("pathPickerModal").hidden = true;
    hideWebTip()
}

// Shows the "keep or discard" modal for the first queued item, or hides it when the queue is empty.
function updateLootModal() {
    const incoming = lootQueue[0];
    if (incoming && el("fullInventoryModal").hidden && handsBusy()) return whenHandsFree(updateLootModal);
    el("fullInventoryModal").hidden = !incoming;
    if (!incoming) return;
    const waiting = lootQueue.length - 1, armed = armedButton === "discard:incoming";
    el("discardIncomingButton").classList.toggle("confirming", armed);
    el("discardIncomingButton").textContent = armed ? "Confirm discard?" : "Discard Incoming Item";
    el("pendingItem").innerHTML = `<strong>Incoming ${incoming.rarity}: ${escapeHtml(incoming.name)}</strong><br><span class="tiny">${[...formatBaseMods(incoming), ...modsBySide(incoming.mods).map(({ mod }) => formatMod(mod))].join(" · ")}</span>${uniqueEffectHtml(incoming)}${waiting ? `<br><span class="tiny">${waiting} more item${waiting === 1 ? "" : "s"} waiting after this one.</span>` : ""}`;
    // Worn and locked items are never offered (as with bulk sells); a tile is discarded on its second click.
    const discardable = sellablePackItems();
    el("fullInventoryList").innerHTML = discardable.length ?
        discardable.map(item => `<div class="bench-tile roamer-tile discard-tile${armedButton === `discard:${item.id}` ? " armed" : ""}" data-discard-existing="${item.id}">${renderItemTile(item, true)}</div>`).join("") :
        `<p class="discard-none">Everything you carry is locked. Unlock an item in your Inventory, or discard the incoming one.</p>`
}

// A skill pick's estimate line; other skills show how their pack damage compares with your current skill's.
function skillPreviewText(key) {
    const preview = skillPreview(key);
    if (!preview) return "";
    const current = skillPreview(player.skill),
        change = key !== player.skill && current?.pack ? Math.round((preview.pack / current.pack - 1) * 100) : null,
        delta = change === null ? "" : ` <b class="${change > 0 ? "up" : change < 0 ? "down" : "same"}">${change > 0 ? "+" : ""}${change}%</b>`;
    return `<span class="skill-est" data-tip="Estimated with your current gear and passives. Packs average ${(PACK_MIN + PACK_MAX) / 2} monsters; Area skills also hit the others.">≈ ${preview.dps.toLocaleString()} DPS single target · ${preview.pack.toLocaleString()} vs a pack${delta}</span>`
}

function renderSkillTraining() {
    const cost = skillSwapCost(),
        costText = cost ? `${cost.toLocaleString()} gold` : "free",
        // A swap waiting for its confirm click (it would remove the Core Rune) keeps its skill picked.
        picked = armedButton?.startsWith("skillSwap:") ? armedButton.slice(10) : player.skill,
        core = player.runes.slots[0];
    setHtml("townSkillTraining", `<article class="town-upgrade">${core ? `<p class="tiny rune-swap-warning">Changing skill removes your Core Rune (${escapeHtml(runeDef(core).name)}). The new skill offers its own Core Runes for free.</p>` : ""}<input type="hidden" id="townSkillSelect" value="${picked}"><div class="skill-picks">${skillsForClass(player.classKey).map(([key,skill])=>`<button class="skill-pick ${picked===key?"selected":""}" data-pick-skill="${key}" data-class="${skillClass(skill)}" data-tip="${escapeHtml(`${skillTargetText(skill)}.`)}" ${player.skill!==key && !skillWeaponReady(key)?`aria-disabled="true"`:""}>${skill.name} <small>${skill.tags.join(", ")}${skillWeaponReady(key) ? "" : ` (needs ${skillWeaponLabel(skill)})`}</small><span class="skill-desc">${escapeHtml(skill.description)}</span>${skillPreviewText(key)}</button>`).join("")}</div><button id="townSkillSwapButton" style="width:100%;margin-top:10px" ${player.gold<cost||player.combatActive?"disabled":""}>${picked!==player.skill?`Confirm: change skill${cost?` for ${costText}`:""}${core?` and remove ${escapeHtml(runeDef(core).name)}`:""}`:`Change Skill (${costText}${cost&&player.gold<cost?", not enough gold":""})`}</button></article>`)
}

// Currency counts: 999 stays as is, 1,234 shows as 1.2k, 1,250,000 as 1.3m.
function formatCount(value) {
    if (value < 1000) return String(value);
    if (value < 1e6) return `${Number((value / 1000).toFixed(value < 1e4 ? 1 : 0))}k`;
    return `${Number((value / 1e6).toFixed(1))}m`
}

// Big combat numbers: up to 99,999 shown in full, then 452k, 1.23M, 4.5B.
function formatBig(value) {
    value = Math.floor(value);
    if (Math.abs(value) < 1e5) return value.toLocaleString();
    const [div, unit] = Math.abs(value) < 1e6 ? [1e3, "k"] : Math.abs(value) < 1e9 ? [1e6, "M"] : [1e9, "B"];
    return `${Number((value / div).toPrecision(3))}${unit}`
}

// Seconds as "1h 5m" or "4m 12s" (company.js has its own formatDuration for milliseconds).
function formatSeconds(seconds) {
    const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60);
    return h ? `${h}h ${m}m` : `${m}m ${Math.floor(seconds % 60)}s`
}

function renderGlobalStats() {
    const panel = el("globalStatsPanel");
    if (panel.hidden) return;
    const life = player.lifetime,
        n = value => Math.round(value).toLocaleString(),
        row = (label, value, cls = "") => `<div class="gstat-row ${cls}"><span>${label}</span><b>${value}</b></div>`,
        section = (title, rows) => `<section><h4>${title}</h4>${rows.join("")}</section>`;
    setHtml("globalStatsBody", [
        section("Character", [row("Class", classTitle()), row("Level", player.level), row("Playtime", formatSeconds(life.playSeconds)), row("Time in combat", formatSeconds(life.combatSeconds)), row("Created", new Date(life.createdAt).toLocaleDateString())]),
        section("Combat", [row("Packs slain", n(life.kills)), row("Magic packs slain", n(life.magicKills)), row("Rare packs slain", n(life.rareKills)), row("Labyrinth bosses slain", n(life.bossKills)), row("Deaths", n(life.deaths)), row("Damage dealt", n(life.damageDealt)), row("Highest hit", n(life.highestHit)), row("Critical strikes", n(life.crits)), row("Damage taken", n(life.damageTaken)), row("Hits evaded", n(life.hitsEvaded)), row("Hits blocked", n(life.hitsBlocked))]),
        section("Loot", [row("Items looted", n(life.itemsLooted)), row("Uniques found", n(life.uniquesFound)), row("Maps found", n(life.mapsFound)), row("Items sold", n(life.itemsSold)), row("Gold earned", n(life.goldEarned)), row("Gold spent", n(life.goldSpent)), row("Gold lost to death", n(life.goldLost))]),
        section("Currency (found / used)", CURRENCY_KEYS.map(type => row(currencyNames[type], `${n(life.currencyFound[type])} / ${n(life.currencyUsed[type])}`, `cur-${type}`))),
        section("Endless Labyrinth", [row("Maps completed", n(life.mapsCompleted)), row("Maps failed", n(life.mapsFailed)), row("Highest tier reached", player.level >= MAP_UNLOCK_LEVEL || life.mapsCompleted ? `Tier ${player.labyrinth.frontier}` : "—"), row("Bosses defeated", `${player.labyrinth.bossesDefeated.length} / ${MAX_MAP_TIER}`)])
    ].join(""))
}

// Nothing is drawn while the tab is hidden or a late heartbeat runs its missed ticks (holdRenders): the screen is
// drawn once when the tab shows again or the ticks are done.
let renderHolds = 0, renderOwed = false;
function holdRenders(fn) {
    renderHolds++;
    try { fn() } finally { if (!--renderHolds && renderOwed) renderAll() }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && renderOwed) renderAll() });

function renderAll() {
    if (!player) return;
    if (renderHolds || document.hidden) { renderOwed = true; return }
    renderOwed = false;
    enforcePassiveBudget();
    ["stashButton", "changeSkillButton"].forEach(id => {
        el(id).disabled = player.combatActive;
        el(id).dataset.tip = player.combatActive ? "Town only: Return to Town first" : ""
    });
    el("equippedSkillName").textContent = getSkillStats(player.skill).name;
    renderPlayer();
    renderDetailedStats();
    renderEnemy();
    renderExpeditionPanel();
    renderInventory();
    renderSkillTraining();
    renderTown();
    renderMapBanner();
    renderLabyrinth();
    renderPrestige();
    renderGlobalStats();
    renderHoard();
    renderBench();
    renderCustomFilter();
    renderRuneWindow();
    renderArmyStats();
    renderCompany();
    renderCodexButton();
    renderCodex();
    if (confirmRun && player.mapRun !== confirmRun) closeConfirmPopup(false); // a map's own question goes when the map does
    if (!el("passiveView").hidden) renderPassiveTree();
    updateHints();
    updateLabIntro()
}
