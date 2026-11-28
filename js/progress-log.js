// Progress log: balance data kept in the save itself (player.progressLog), with no server.
// One snapshot the first time a character opens a map of each Labyrinth tier ("T1".."T10"), the first Infinite map ("I0"),
// and every INFINITE_REWARD_EVERY Infinite ranks ("I10", "I20", ...). Backups export saves as stored, so a sent backup carries it.
// Pools and defences are read clean: the tier's own monsters with the map's mods and Tomes left out, nothing equipped changed.
// Effective HP is the mean (and lowest) over every biome's monster mix, so entries compare whatever map opened them.
// Read it headless: loadGame().run(...) then game.get("player").progressLog, or straight from the save JSON (state.player.progressLog).
const PROGRESS_LOG_VERSION = 1,
    PROGRESS_LOG_MAX = 40; // Tier entries are always kept; past this, the oldest Infinite entries go first

const defaultProgressLog = () => ({ v: PROGRESS_LOG_VERSION, entries: [] });

function normalizeProgressLog(saved) {
    const log = defaultProgressLog();
    if (!saved || typeof saved !== "object" || !Array.isArray(saved.entries)) return log;
    const seen = new Set();
    log.entries = saved.entries.filter(entry => entry && typeof entry.key === "string" && !seen.has(entry.key) && seen.add(entry.key)).slice(-PROGRESS_LOG_MAX * 2);
    return log
}

const round1 = value => Math.round((Number(value) || 0) * 10) / 10;

// Equipped gear in short form: [mod key, value, tier] per mod, so tools can read it without the game's text.
function progressLogGear() {
    const mod = m => [m.key, Math.round(m.value * 1000) / 1000, m.chase ? "Chase" : m.crafted ? "Crafted" : m.tier];
    return Object.fromEntries(GEAR_SLOTS.map(slot => [slot, getEquippedItem(slot)]).filter(([, item]) => item).map(([slot, item]) => [slot, {
        base: item.baseName, rarity: item.rarity, ilvl: item.itemLevel, ...(item.uniqueKey && { unique: item.uniqueKey }),
        ...(item.corrupted && { twisted: true }), mods: [...item.mods, ...(item.atan?.mod ? [item.atan.mod] : [])].map(mod)
    }]))
}

function progressLogPassives() {
    const nodes = getClassTree().nodes, picked = Object.keys(player.passives).filter(key => player.passives[key] > 0),
        bySector = {};
    picked.forEach(key => { const region = nodes[key]?.region || "start"; bySector[region] = (bySector[region] || 0) + player.passives[key] });
    return { spent: getPassivePointsSpent(), bySector, notables: picked.filter(key => ["notable", "keystone"].includes(nodes[key]?.kind)), masteries: { ...player.masteries } }
}

function progressLogSnapshot(key, run) {
    const life = player.lifetime, entries = player.progressLog.entries, last = entries.at(-1),
        hours = life.playSeconds / 3600, deathsSince = life.deaths - (last?.deaths ?? 0), hoursSince = hours - (last?.hours ?? 0),
        held = { mapRun: player.mapRun, enemy, zone: player.zone };
    // Read against this tier's plain monsters: no map mods, Tomes or lingering zone enemy.
    player.mapRun = { ...run, mods: [], effects: {}, tomes: [] };
    player.zone = "wastes";
    enemy = null;
    try {
        const res = getResistances("wastes"),
            ehp = Object.keys(labyrinthBiomes).map(biome => (player.mapRun.biome = biome, getEffectiveHp("wastes")));
        return {
            key, at: new Date().toISOString(), version: GAME_VERSION, tier: run.tier, infiniteRank: getInfiniteRank(),
            classKey: player.classKey, skill: player.skill, level: player.level, effectiveLevel: getEffectiveLevel(),
            path: player.brilliancePath, brilliance: { ...player.brilliance }, motes: getBrillianceMotes(), aura: player.aura, aura2: player.aura2 || null,
            runes: (player.runes?.slots || []).filter(Boolean), minions: usingArmy() ? { ...player.minions } : null,
            hours: Math.round(hours * 100) / 100, combatHours: Math.round(life.combatSeconds / 36) / 100,
            deaths: life.deaths, deathsSince, hoursSince: Math.round(hoursSince * 100) / 100, deathsPerHour: hoursSince > 0 ? round1(deathsSince / hoursSince) : null,
            maps: { completed: life.mapsCompleted, failed: life.mapsFailed },
            life: Math.round(getMaxHp()), es: Math.round(getMaxEs()), mana: Math.round(getMaxMana()),
            str: Math.round(getAttribute("str")), dex: Math.round(getAttribute("dex")), int: Math.round(getAttribute("int")),
            armour: Math.round(getArmour()), evasion: Math.round(getEvasion()), evade: round1(getEvadeChance()), block: getBlockChance(), dr: Math.round(getDamageReduction() * 1000) / 1000,
            res: Object.fromEntries(Object.entries(res.effective).map(([type, value]) => [type, Math.round(value)])),
            resRaw: Object.fromEntries(Object.entries(res.raw).map(([type, value]) => [type, Math.round(value)])),
            resMax: { ...res.max }, ehp: Math.round(ehp.reduce((sum, value) => sum + value, 0) / ehp.length), ehpMin: Math.min(...ehp), dps: getDpsEstimate(),
            passives: progressLogPassives(), gear: progressLogGear()
        }
    } finally {
        ({ mapRun: player.mapRun, enemy, zone: player.zone } = held)
    }
}

// key: "T<tier>" or "I<rank>". Logged once per character; a failure here never stops play.
function logProgress(key, run = player?.mapRun) {
    if (!player || !run || run.depths) return;
    const log = player.progressLog ||= defaultProgressLog();
    if (log.entries.some(entry => entry.key === key)) return;
    try {
        log.entries.push(progressLogSnapshot(key, run));
        while (log.entries.length > PROGRESS_LOG_MAX) {
            const oldest = log.entries.findIndex(entry => entry.key[0] === "I");
            log.entries.splice(oldest < 0 ? 0 : oldest, 1)
        }
    } catch (error) { console.warn("Progress log snapshot failed.", error) }
}

// A map just opened: the first map of a tier, and the first Infinite map.
function logProgressOnOpen(run) { logProgress(run.infinite ? "I0" : `T${run.tier}`, run) }

// An Infinite rank just went up.
function logInfiniteRank(rank) { if (rank % INFINITE_REWARD_EVERY === 0) logProgress(`I${rank}`) }
