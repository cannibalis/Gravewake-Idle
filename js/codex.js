// ----- Lore Codex -----
// A reading window (the Codex button under the Currency Hoard, in Town and in combat) whose entries (js/codex-data.js)
// unlock as you play. One Codex for the whole account, every character and game mode, under CODEX_KEY
// (backups carry it, and an import merges it). Unlocks are read from what the game already keeps (uniques
// seen, zones reached, Town ranks, the Company's Port, Labyrinth bosses), checked once a second by
// codexHeartbeat, so older saves fill in on their own. Only per-monster kills (codexKill) and a few
// one-off events (codexFlag: Town windows opened, ships come home) are recorded here.
// An entry is unread while it shows more parts (Relics, Studied, Revealed) than when it was last opened.
const CODEX_KEY = "gravewake-codex";
const CODEX_IDS = Object.keys(CODEX),
    CODEX_TITLES = new Set(CODEX_IDS.filter(id => CODEX[id].cat === "bestiary").map(id => CODEX[id].title));
let codexState = null, codexKillsDirty = false, codexCheckedAt = 0, codexSavedAt = 0, codexCat = "figures", codexEntryId = null;

function normalizeCodex(raw) {
    const src = raw && typeof raw === "object" ? raw : {},
        obj = value => value && typeof value === "object" && !Array.isArray(value) ? value : {},
        list = value => Array.isArray(value) ? value.filter(v => typeof v === "string") : [];
    return { createdAt: Number(src.createdAt) || Date.now(), unlocked: obj(src.unlocked), parts: obj(src.parts), read: obj(src.read), kills: obj(src.kills), flags: list(src.flags), backfilled: list(src.backfilled) }
}
const getCodex = () => codexState ??= normalizeCodex(readStoredJson(CODEX_KEY));
function saveCodex() {
    codexKillsDirty = false;
    codexSavedAt = Date.now();
    writeStoredJson(CODEX_KEY, getCodex())
}

// Backup import: keep the union of both Codexes.
function mergeCodex(currentText, theirText) {
    let a = {}, b = {};
    try { a = JSON.parse(currentText) || {} } catch {}
    try { b = JSON.parse(theirText) || {} } catch {}
    const mine = normalizeCodex(a), theirs = normalizeCodex(b),
        merge = (x, y, pick) => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map(key => [key, pick(Number(x[key]) || 0, Number(y[key]) || 0, key in x, key in y)]));
    return JSON.stringify({
        createdAt: Math.min(mine.createdAt, theirs.createdAt),
        unlocked: merge(mine.unlocked, theirs.unlocked, (x, y, hasX, hasY) => hasX && hasY ? Math.min(x, y) : hasX ? x : y),
        parts: merge(mine.parts, theirs.parts, Math.max), read: merge(mine.read, theirs.read, Math.max), kills: merge(mine.kills, theirs.kills, Math.max),
        flags: [...new Set([...mine.flags, ...theirs.flags])], backfilled: [...new Set([...mine.backfilled, ...theirs.backfilled])]
    })
}

const codexTitle = entry => entry.mote ? currencyNames[entry.mote] : entry.title;
const codexStudiedAt = entry => entry.boss || entry.gate ? CODEX_BOSS_STUDIED : CODEX_STUDIED;
function codexKills(entry) {
    const kills = Number(getCodex().kills[entry.title]) || 0;
    return typeof entry.boss === "number" && player?.labyrinth?.bossesDefeated?.includes(entry.boss) ? Math.max(1, kills) : kills
}
const codexRelicsFound = entry => entry.uniques.filter(key => getUniquesSeen().has(key)).length;

// One unlock code (see js/codex-data.js), for the character playing.
function codexCode(code) {
    const [kind, arg] = code.split(":");
    switch (kind) {
        case "start": return true;
        case "class": return player.classKey === arg;
        case "unique": return getUniquesSeen().has(arg);
        case "zone": return Boolean(zones[arg]) && zoneOpen(arg);
        case "labyrinth": return Boolean(player.mapRun) || (labyrinthOpen() && player.expeditionMode === "labyrinth");
        case "port": return expertiseOpen("trade");
        case "town": return (player.town?.[arg] || 0) > 0;
        case "map": return uniqueMapsCompleted().includes(arg);
        case "mote": return (player.lifetime.currencyFound?.[arg] || 0) > 0;
        case "entry": return Boolean(getCodex().unlocked[arg]);
        case "boss": return Boolean(player.labyrinth?.bossesDefeated?.includes(Number(arg))) || (arg === "eldersquid" && codexKills(CODEX.eldersquid) > 0);
        default: return getCodex().flags.includes(code)
    }
}
function codexEntryOpen(entry) {
    if (entry.cat === "figures") return codexRelicsFound(entry) > 0;
    if (entry.cat === "bestiary") return codexKills(entry) > 0;
    if (entry.mote) return codexCode(`mote:${entry.mote}`);
    return entry.unlock.some(codexCode)
}
// Whether the hidden part shows: every Relic found, Studied reached, or revealedWhen met.
function codexRevealed(entry) {
    if (entry.cat === "figures") return Boolean(entry.revealed) && codexRelicsFound(entry) === entry.uniques.length;
    if (entry.cat === "bestiary") return Boolean(entry.studied) && codexKills(entry) >= codexStudiedAt(entry);
    return Boolean(entry.revealed && entry.revealedWhen && codexCode(entry.revealedWhen))
}
// A Bestiary entry can also hold a Revealed part behind revealedWhen (Eriadre: Boon of the Depths).
const codexBestiaryRevealed = entry => entry.cat === "bestiary" && Boolean(entry.revealed && entry.revealedWhen && codexCode(entry.revealedWhen));
const codexParts = entry => 1 + (entry.uniques ? codexRelicsFound(entry) : 0) + (codexRevealed(entry) ? 1 : 0) + (codexBestiaryRevealed(entry) ? 1 : 0);
const codexUnread = id => getCodex().unlocked[id] && (getCodex().parts[id] || 0) > (getCodex().read[id] || 0);

// Characters made before the Codex existed get the first-kill entries of every zone they have reached.
function codexBackfill(codex) {
    if (!player.saveId || codex.backfilled.includes(player.saveId)) return false;
    codex.backfilled.push(player.saveId);
    if (player.lifetime.kills > 0 && (player.lifetime.createdAt || 0) < codex.createdAt) Object.values(zones).forEach(zone => {
        if (player.level >= zone.min) zone.enemies.forEach(foe => codex.kills[foe.name] = Math.max(1, Number(codex.kills[foe.name]) || 0))
    });
    return true
}

function syncCodex() {
    if (!player) return;
    const codex = getCodex(), fresh = [], updated = [];
    let changed = codexBackfill(codex);
    CODEX_IDS.forEach(id => {
        const entry = CODEX[id];
        if (!codex.unlocked[id]) {
            if (!codexEntryOpen(entry)) return;
            codex.unlocked[id] = Date.now();
            fresh.push(id)
        }
        const parts = codexParts(entry);
        if (parts <= (codex.parts[id] || 0)) return;
        if (!fresh.includes(id)) updated.push(id);
        codex.parts[id] = parts;
        changed = true
    });
    const say = (ids, one, many) => ids.length && notice(ids.length === 1 ? `${one}: ${codexTitle(CODEX[ids[0]])}` : `${ids.length} ${many}`);
    say(fresh, "Codex entry unlocked", "Codex entries unlocked");
    say(updated, "Codex entry updated", "Codex entries updated");
    if (changed || fresh.length) saveCodex();
    if (fresh.length || updated.length) renderCodexButton()
}

function codexHeartbeat() {
    const now = Date.now();
    if (now - codexCheckedAt >= 1000) { codexCheckedAt = now; syncCodex() }
    if (codexKillsDirty && now - codexSavedAt >= 10000) saveCodex()
}
// A pack or boss slain: count it under its monster's name (rare and magic packs keep it as baseName).
function codexKill(foe) {
    const name = foe.boss ? foe.name : foe.baseName || foe.name.replace(/ Pack$/, "");
    if (!CODEX_TITLES.has(name)) return;
    const kills = getCodex().kills;
    kills[name] = (Number(kills[name]) || 0) + 1;
    codexKillsDirty = true;
    if (kills[name] === 1 || kills[name] === CODEX_BOSS_STUDIED || kills[name] === CODEX_STUDIED) codexCheckedAt = 0 // check right away
}
function codexFlag(flag) {
    const codex = getCodex();
    if (codex.flags.includes(flag)) return;
    codex.flags.push(flag);
    saveCodex();
    codexCheckedAt = 0
}

// ----- Codex window -----
const codexIdsIn = cat => CODEX_IDS.filter(id => CODEX[id].cat === cat);
const codexParas = text => String(text).split("\n\n").map(p => `<p>${escapeHtml(p)}</p>`).join("");
function codexGroup(entry) {
    if (entry.cat !== "bestiary") return "";
    return entry.depths ? "The Labyrinth Depths" : entry.boss ? "The Endless Labyrinth" : zones[entry.zone].name.replace(/^Zone \d+: /, "")
}
function codexDamage(entry) {
    if (entry.depths) return depthsBosses[entry.depths].elements?.[0] || depthsBosses[entry.depths].type;
    if (entry.gate) return gateBosses[entry.gate].elements?.[0] || gateBosses[entry.gate].type;
    if (entry.boss === "eldersquid") return uniqueMapDefs.dwellersDepths.effect.eldersquid.type;
    if (entry.boss) return labyrinthBosses[entry.boss - 1].type;
    return zones[entry.zone].enemies.find(foe => foe.name === entry.title)?.type || "physical"
}

function renderCodexButton() {
    const button = el("codexButton");
    if (!button || !player) return;
    const open = CODEX_IDS.filter(id => getCodex().unlocked[id]).length;
    button.classList.toggle("has-unread", CODEX_IDS.some(codexUnread));
    setHtml("codexCount", `${open}/${CODEX_IDS.length}`)
}

function openCodex() {
    if (!getCodex().unlocked[codexEntryId]) codexEntryId = null;
    const unread = CODEX_IDS.find(codexUnread);
    if (unread) { codexCat = CODEX[unread].cat; codexEntryId = unread }
    // Unlike the Town windows, the Codex opens in combat too.
    hideItemTooltip(true);
    closeTownWindows();
    el("codexModal").hidden = false;
    renderCodex()
}

function codexEntryHtml(id) {
    const entry = CODEX[id], codex = getCodex();
    if (!entry || !codex.unlocked[id]) return `<p class="codex-empty">Nothing discovered here yet.</p>`;
    const cat = CODEX_CATEGORIES[entry.cat],
        group = codexGroup(entry),
        kicker = [entry.subtitle || cat.kicker || cat.name, group].filter(Boolean).join(" · "),
        title = entry.mote ? `<span class="cur-text cur-${entry.mote}">${escapeHtml(codexTitle(entry))}</span>` : escapeHtml(entry.title),
        hidden = (label, text) => `<div class="codex-revealed"><span class="tile-kicker">${label}</span>${codexParas(text)}</div>`;
    let html = `<h3>${title}</h3><span class="tile-kicker">${escapeHtml(kicker)}</span>`;
    if (entry.cat === "bestiary") {
        const kills = codexKills(entry), need = codexStudiedAt(entry), type = codexDamage(entry);
        html += `<div class="codex-meta"><span class="kw-${type}">${damageTypeNames[type]} damage</span> · Slain ${kills.toLocaleString()}</div>${codexParas(entry.text)}`
            + (!entry.studied ? "" : kills >= need ? hidden("Studied", entry.studied) : `<p class="codex-locked-line">Studied after ${need.toLocaleString()} kills (${Math.min(kills, need).toLocaleString()}/${need.toLocaleString()}).</p>`)
    } else html += codexParas(entry.text);
    if (entry.uniques) {
        const seen = getUniquesSeen();
        html += `<h4 class="codex-sub">Relics <small>${codexRelicsFound(entry)}/${entry.uniques.length}</small></h4><ul class="codex-relics">`
            + entry.uniques.map(key => seen.has(key) ? `<li${uniqueDefs[key].legendary ? ' class="legendary"' : ""}><b class="rarity-unique">${escapeHtml(uniqueDefs[key].name)}</b><i>${escapeHtml(uniqueDefs[key].flavor || "")}</i></li>` : `<li class="lost">Undiscovered Relic</li>`).join("") + `</ul>`
    }
    if (entry.revealed && (entry.cat !== "bestiary" || entry.revealedWhen)) html += (entry.cat === "bestiary" ? codexBestiaryRevealed(entry) : codexRevealed(entry)) ? hidden("Revealed", entry.revealed)
        : `<p class="codex-locked-line">${escapeHtml(entry.revealedHint || "Find all of their Relics to learn the truth.")}</p>`;
    return html
}

function renderCodex() {
    if (!player || el("codexModal").hidden) return;
    // Within each group (Bestiary: its zone), discovered entries come first.
    const codex = getCodex(), all = codexIdsIn(codexCat), groups = [...new Set(all.map(id => codexGroup(CODEX[id])))],
        ids = all.sort((a, b) => groups.indexOf(codexGroup(CODEX[a])) - groups.indexOf(codexGroup(CODEX[b])) || !codex.unlocked[a] - !codex.unlocked[b]);
    if (!codex.unlocked[codexEntryId] || CODEX[codexEntryId].cat !== codexCat) codexEntryId = ids.find(codexUnread) || ids.find(id => codex.unlocked[id]) || null;
    // Opening an entry reads it up to what it shows now.
    const entryHtml = codexEntryHtml(codexEntryId), total = CODEX_IDS.filter(id => codex.unlocked[id]).length;
    if (codexEntryId && codex.read[codexEntryId] !== codex.parts[codexEntryId]) { codex.read[codexEntryId] = codex.parts[codexEntryId]; saveCodex() }
    setHtml("codexSummary", `${total} of ${CODEX_IDS.length} entries discovered`);
    setHtml("codexCats", Object.entries(CODEX_CATEGORIES).map(([key, cat]) => {
        const all = codexIdsIn(key), open = all.filter(id => codex.unlocked[id]).length;
        return `<button type="button" class="codex-cat${key === codexCat ? " active" : ""}${all.some(codexUnread) ? " unread" : ""}" data-codex-cat="${key}">${cat.name}<small>${open}/${all.length}</small></button>`
    }).join(""));
    let lastGroup = "";
    setHtml("codexList", ids.map(id => {
        const entry = CODEX[id], group = codexGroup(entry),
            head = group !== lastGroup ? `<div class="codex-group">${escapeHtml(lastGroup = group)}</div>` : "";
        if (!codex.unlocked[id]) return `${head}<div class="codex-item locked"><b>???</b><small>${escapeHtml(entry.hint || CODEX_CATEGORIES[entry.cat].hint)}</small></div>`;
        return `${head}<button type="button" class="codex-item${id === codexEntryId ? " active" : ""}${codexUnread(id) ? " unread" : ""}" data-codex-entry="${id}"><b>${escapeHtml(codexTitle(entry))}</b>${entry.subtitle ? `<small>${escapeHtml(entry.subtitle)}</small>` : ""}</button>`
    }).join(""));
    setHtml("codexEntry", entryHtml);
    renderCodexButton()
}

function wireCodexEvents() {
    el("codexButton").addEventListener("click", openCodex);
    el("codexModal").addEventListener("click", event => {
        const cat = event.target.closest("[data-codex-cat]"), entry = event.target.closest("[data-codex-entry]");
        if (cat) { codexCat = cat.dataset.codexCat; codexEntryId = null }
        else if (entry) codexEntryId = entry.dataset.codexEntry;
        else return;
        renderCodex();
        el("codexEntry").scrollTop = 0
    });
    window.addEventListener("pagehide", () => codexKillsDirty && saveCodex())
}
