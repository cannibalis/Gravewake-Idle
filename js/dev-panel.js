// ----- Dev Panel (playtesting only, 2026-11-23) -----
// Open the game as index.html?dev=1 and press Ctrl+Shift+D. Without ?dev=1 this file does nothing at all.
// It changes the live character through the game's own functions and never touches another file's code:
// combat toggles wrap a few game functions here (performEnemyAttack, checkPlayerDeath, calculateHitDamage,
// landHit, pushRecapHit) and live only in this page, so they are never saved. Snapshots and the panel's place
// are kept under "gwdev-" in browser storage, apart from the game's "gravewake-" entries, so a backup never carries them.
// Dev Characters fold in tools/dev-generator.js (the simulator's bot, tools/build-bot.js, is loaded on first use).
// The Sim section only builds a tools/sim.js command to copy; nothing is simulated in the page.
(() => {
    if (!/[?&]dev=1(?:&|$)/.test(location.search)) return;
    const ID = "devPanel", PREFS = "gwdev-panel", SNAPS = "gwdev-snapshots";
    const esc = text => escapeHtml(String(text ?? "")),
        fmt = n => Math.round(Number(n) || 0).toLocaleString("en"),
        readStore = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } },
        writeStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false } },
        opts = (entries, selected) => entries.map(([value, label]) => `<option value="${esc(value)}"${String(value) === String(selected) ? " selected" : ""}>${esc(label)}</option>`).join(""),
        num = (value, fallback = 0) => Number.isFinite(Number(value)) && value !== "" ? Number(value) : fallback,
        clone = value => JSON.parse(JSON.stringify(value)),
        inTown = () => player && !player.combatActive && !player.mapRun,
        townOnly = "Return to Town first";
    const prefs = { x: null, y: null, open: false, section: "character", ...readStore(PREFS, {}) },
        savePrefs = () => writeStore(PREFS, prefs);
    let section = prefs.section;

    // ----- Combat toggles: wrappers around the game's own functions (function declarations, so calls find them) -----
    const flags = { god: false, freeze: false, oneShot: false, speed: 1 };
    const wrap = (name, make) => { if (typeof window[name] === "function") window[name] = make(window[name]) };
    wrap("performEnemyAttack", original => function (...args) {
        if (flags.freeze) return;
        if (!flags.god || !player) return original.apply(this, args);
        const before = { hp: player.hp, es: player.es, mana: player.mana };
        try { return original.apply(this, args) } finally { if (player) ["hp", "es", "mana"].forEach(key => player[key] = Math.max(player[key], before[key])) }
    });
    wrap("checkPlayerDeath", original => function (...args) {
        if (flags.god && player && player.hp <= 0) player.hp = 1;
        return original.apply(this, args)
    });
    wrap("calculateHitDamage", original => function (skill, mode = "roll", target = enemy) {
        const damage = original.call(this, skill, mode, target);
        return flags.oneShot && mode === "roll" && target ? Math.max(damage, (target.maxHp || 0) * 1000) : damage
    });
    // Game speed above 2X: extra combat ticks each beat (the game runs at most one per beat), drawn once.
    let speedTimer = 0;
    function setSpeed(speed) {
        flags.speed = speed;
        gameSpeed = speed > 1 ? 2 : 1;
        const button = el("speedButton");
        button.setAttribute("aria-pressed", gameSpeed === 2);
        button.textContent = `${speed}X Speed`;
        clearInterval(speedTimer);
        if (speed <= 2) return;
        speedTimer = setInterval(() => {
            if (!player?.combatActive || lootQueue.length) return;
            const draw = window.renderAll;
            window.renderAll = () => {};
            try { for (let i = 0; i < speed / 2 - 1 && player?.combatActive; i++) gameTick() } catch (error) { console.error("Dev Panel: extra tick failed.", error) } finally { window.renderAll = draw }
            renderAll()
        }, 500)
    }

    // ----- Hits log: every monster hit the Killing Blow Summary notes, and every hit you land -----
    const hits = [], HIT_LOG_MAX = 200;
    let hitsPaused = false;
    const logHit = entry => { if (hitsPaused) return; hits.push({ t: player?.lifetime?.combatSeconds || 0, ...entry }); if (hits.length > HIT_LOG_MAX) hits.shift() };
    wrap("pushRecapHit", original => function (hit) {
        original.call(this, hit);
        const types = Object.entries(hit.types || {});
        logHit({ dir: "in", name: recapAttackers.get(hit.a)?.name || "Monster", crit: hit.crit, avoid: hit.avoid,
            parts: types.map(([type, part]) => ({ type, pre: part.pre, taken: part.taken, es: part.es, mana: part.mana })) })
    });
    wrap("landHit", original => function (...args) {
        const foe = enemy, before = foe ? foe.hp : 0, result = original.apply(this, args);
        if (foe) logHit({ dir: "out", name: foe.name, amount: Math.max(0, before - foe.hp), killed: foe.hp <= 0 });
        return result
    });

    // ----- Confirm: a second click within 2.5 s, with the game's red confirming rim meanwhile (an attribute, so the button keeps its plate) -----
    let armed = null, armedTimer = 0;
    function confirmed(button, key) {
        clearTimeout(armedTimer);
        panel.querySelectorAll("[data-armed]").forEach(node => delete node.dataset.armed);
        if (armed === key) { armed = null; return true }
        armed = key;
        button.dataset.armed = "";
        armedTimer = setTimeout(() => { armed = null; delete button.dataset.armed }, 2500);
        return false
    }
    const say = text => { const line = panel.querySelector(".dvp-status"); if (line) line.textContent = text };
    // After changing the character: stats, vitals, autosave and the game's screens.
    function changed(text) {
        invalidateStats();
        runeRevision++;
        if (player) { normalizeVitals(); requestAutosave() }
        renderAll();
        if (text) say(text);
        renderSection()
    }

    // ----- Sandbox: run game code against a copy of a character (Dev Characters, drop tests) -----
    // Swaps the game's character globals for `state` while fn runs, with drawing, saving and pop-ups switched off.
    const QUIET = ["renderAll", "renderPassiveTree", "saveGame", "writeSave", "requestAutosave", "flushAutosave", "notice", "showTreeNotice", "showTab", "addLog", "showToast",
        "showCritical", "bgKill", "bgDrop", "noteFirstDrop", "noteUniqueSeen", "codexKill", "barkOnKill", "barkOnEnemySpawn", "showLevelUpBanner", "showGrandDrop", "offerNextZone"];
    function sandboxed(state, fn, extra = {}) {
        const saved = { player, enemy, itemId, activeTab, lootQueue, selectedClass, selectedSkill },
            names = [...QUIET, ...Object.keys(extra)].filter(name => typeof window[name] === "function"),
            originals = names.map(name => [name, window[name]]);
        names.forEach(name => window[name] = extra[name] || (() => {}));
        try {
            if (state) {
                player = state.player;
                itemId = state.itemId;
                enemy = null;
                lootQueue = [];
                selectedClass = player.classKey;
                selectedSkill = player.skill
            }
            runeRevision++;
            invalidateStats();
            return fn()
        } finally {
            if (state) state.itemId = itemId;
            ({ player, enemy, itemId, activeTab, lootQueue, selectedClass, selectedSkill } = saved);
            originals.forEach(([name, original]) => window[name] = original);
            runeRevision++;
            invalidateStats()
        }
    }

    // ===== Sections =====
    // Each: title, a short line under it in the rail, render() -> html, and actions it handles (data-act).
    const sections = {};
    const actions = {};
    const field = name => panel.querySelector(`[name="${name}"]`),
        value = name => field(name)?.value ?? "",
        checked = name => Boolean(field(name)?.checked);
    const row = (label, controls, tip = "") => `<div class="dvp-row"${tip ? ` data-tip="${esc(tip)}"` : ""}><label>${label}</label>${controls}</div>`,
        input = (name, val, cls = "", type = "number") => `<input type="${type}" name="${name}" value="${esc(val)}"${cls ? ` class="${cls}"` : ""}>`,
        select = (name, entries, selected, cls = "") => `<select name="${name}"${cls ? ` class="${cls}"` : ""}>${opts(entries, selected)}</select>`,
        button = (act, label, { disabled = "", cls = "" } = {}) => `<button type="button" data-act="${act}"${cls ? ` class="${cls}"` : ""}${disabled ? ` disabled data-tip="${esc(disabled)}"` : ""}>${label}</button>`,
        head = (title, note = "") => `<h3>${title}${note ? `<span>${note}</span>` : ""}</h3>`,
        noCharacter = `<p class="dvp-muted">Start or load a character first.</p>`;

    // ----- Dev Characters (tools/dev-generator.js, folded in) -----
    const LUCK = {
        unlucky: { label: "Unlucky: 1 roll per slot, half Magic, no Uniques", rolls: 1, magicChance: .5, uniques: 0 },
        average: { label: "Average: best of 3 Rares, 1-2 random Uniques", rolls: 3, magicChance: 0, uniques: "random" },
        lucky: { label: "Lucky: best of 10 Rares, 1-2 best high-tier Uniques", rolls: 10, magicChance: 0, uniques: "best" }
    };
    const GEN_GOLD = 10000000, GEN_MOTES = 1000, HIGH_TIERS = [0, 1, 2], MID_TIERS = [3, 4, 5],
        // Rolled gear: one entry per paperdoll slot (rings twice; Heirlooms twice once the second Heirloom slot is open).
        GEAR_ROLLS = ["weapon", "offhand", "armor", "helmet", "gloves", "boots", "belt", "ring", "ring", "amulet", "heirloom"],
        PAPERDOLL = { ring: ["ring", "ring2"], heirloom: ["heirloom", "heirloom2"] };
    const gen = { classKey: null, skillKey: null, zoneKey: "keep", luckKey: "average", result: null, busy: false };
    const classSkills = classKey => Object.keys(skills).filter(key => skillClass(skills[key]) === classKey);
    const pickWeighted = (list, weight) => { let pick = Math.random() * list.reduce((sum, entry) => sum + weight(entry), 0); return list.find(entry => (pick -= weight(entry)) < 0) || list[list.length - 1] };
    const isWorn = item => Object.values(player.equipped).includes(item.id);
    const gearRolls = () => heirloomSlotOpen("heirloom2") ? [...GEAR_ROLLS, "heirloom"] : GEAR_ROLLS;
    // Bases of a slot: weapons the skill can use; off-hands the worn weapon allows (a quiver with a bow, nothing with a staff).
    function slotBases(slot, level) {
        const skill = skills[player.skill],
            fits = slot === "weapon" ? def => skill.weapons.includes(def.type)
                : slot === "offhand" ? def => offhandAllowedWith(getEquippedItem("weapon"), { slot, type: def.type }) : () => true;
        return (equipmentBases[slot] || []).filter(def => (def.level ?? 1) <= level && def.classes.includes(player.classKey) && fits(def))
    }
    function rollSlot(bot, slot, bases, luck, level) {
        for (let i = 0; bases.length && i < luck.rolls; i++) {
            const base = pickWeighted(bases, def => def.dropWeight ?? 1),
                item = makeItem(slot, Math.random() < luck.magicChance ? "Magic" : "Rare", level, base.name);
            player.inventory.push(item);
            bot.tryEquip(item)
        }
    }
    function rollGear(bot, luck, level) { gearRolls().forEach(slot => rollSlot(bot, slot, slotBases(slot, level), luck, level)) }
    // After the final tree: every unworn roll is offered again (the tree may now meet attributes the first one didn't),
    // then a slot still empty or in its white starter piece gets rolls of bases wearable now, the last worn even if it
    // scores lower. An empty off-hand beside a two-hander has no bases, so it stays empty.
    function settleGear(bot, luck, level) {
        player.inventory.filter(item => !isWorn(item)).forEach(item => bot.tryEquip(item));
        const open = slot => (PAPERDOLL[slot] || [slot]).filter(heirloomSlotOpen),
            lacking = slot => open(slot).some(name => !getEquippedItem(name) || getEquippedItem(name).rarity === "Normal");
        for (const slot of new Set(gearRolls())) {
            if (!lacking(slot)) continue;
            const bases = slotBases(slot, level), wearable = bases.filter(def => meetsAttributeRequirement({ slot, baseName: def.name, rarity: "Rare" }));
            rollSlot(bot, slot, wearable.length ? wearable : bases, { ...luck, rolls: Math.max(3, luck.rolls) }, level);
            const last = player.inventory[player.inventory.length - 1];
            if (lacking(slot) && last?.slot === slot && !isWorn(last)) bot.tryEquip(last, { force: true })
        }
    }
    // The Aura the simulator picks (tools/sim.js pickAura): the best scoring one that isn't blocked, or none if every
    // aura costs over 10% of the score (Raise Army's reservation can cost half the army).
    function pickAura(bot) {
        if (!auraLevel()) return;
        const measure = key => { player.aura = key; invalidateStats(); return bot.score() },
            none = measure(null), open = Object.keys(auras).filter(key => !auraBlocked(key)),
            best = open.map(key => ({ key, value: measure(key) })).reduce((a, b) => !a || b.value > a.value ? b : a, null);
        measure(null);
        if (best && best.value >= none * .9) setAura(best.key)
    }
    const genUniqueKeys = (classKey, level, tiers) => Object.keys(uniqueDefs).filter(key => {
        const def = uniqueDefs[key];
        return !def.depths && !def.legendary && !def.chase && def.classes.includes(classKey) && tiers.includes(def.tier) && (def.level ?? 1) <= level
            && (def.slot !== "weapon" || skills[player.skill].weapons.includes(def.type))
    });
    function wearUnique(bot, item) {
        const before = { ...player.equipped };
        player.inventory.push(item);
        bot.tryEquip(item, { force: true });
        if (isWorn(item) && getEquippedItem("weapon")) return true;
        player.equipped = before;
        invalidateStats();
        player.inventory.splice(player.inventory.indexOf(item), 1);
        return false
    }
    function randomUniques(bot, level, inMap = false) {
        const want = 1 + Math.floor(Math.random() * 2), used = new Set();
        for (let tries = 0; used.size < want && tries < 40; tries++) {
            const keys = genUniqueKeys(player.classKey, level, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).filter(key => !used.has(uniqueDefs[key].slot));
            if (!keys.length) break;
            const key = pickWeighted(keys, key => uniqueTierWeight(uniqueDefs[key].tier, inMap));
            if (wearUnique(bot, buildUnique(key, level))) used.add(uniqueDefs[key].slot)
        }
    }
    function bestUniques(bot, level) {
        let keys = genUniqueKeys(player.classKey, level, HIGH_TIERS);
        if (keys.length < 2) keys = keys.concat(genUniqueKeys(player.classKey, level, MID_TIERS));
        for (let n = 0; n < 2 && keys.length; n++) {
            let best = null;
            for (const key of keys) {
                const item = buildUnique(key, level), before = { ...player.equipped };
                if (!wearUnique(bot, item)) continue;
                const score = bot.score();
                if (!best || score > best.score) best = { key, item, score };
                player.equipped = before;
                player.inventory.splice(player.inventory.indexOf(item), 1);
                invalidateStats()
            }
            if (!best) break;
            wearUnique(bot, best.item);
            keys = keys.filter(key => uniqueDefs[key].slot !== uniqueDefs[best.key].slot)
        }
    }
    // Labyrinth picks: "lab:1" … "lab:10" (that push tier) and "lab:infinite" (Tier 10 boss down, Infinite open).
    const LAB_PICKS = [...Array.from({ length: MAX_MAP_TIER }, (_, i) => [`lab:${i + 1}`, `Tier ${i + 1} (level ${MAX_LEVEL})`]), ["lab:infinite", `Infinite (level ${MAX_LEVEL})`]];
    const labPick = key => String(key).startsWith("lab:") ? (key === "lab:infinite" ? { tier: MAX_MAP_TIER, infinite: true } : { tier: Number(key.slice(4)), infinite: false }) : null;
    // Where a player reaching this push tier would be: earlier tiers' biomes and bosses done (their Brilliance Motes
    // earned, unspent), nothing toward this one yet, and six maps of it that count for its band (Twisted where asked).
    function setLabyrinthProgress(p, { tier, infinite }) {
        const beaten = Array.from({ length: infinite ? MAX_MAP_TIER : tier - 1 }, (_, i) => i + 1), band = mapBand(tier);
        p.labyrinth = { frontier: tier, completed: Object.fromEntries(beaten.map(t => [t, Object.keys(labyrinthBiomes)])), bossesDefeated: beaten, sigils: {} };
        p.maps = [...Object.keys(labyrinthBiomes), randomBiome()].map(biome => {
            const map = makeMap(tier, band.rarity, biome);
            if (band.corrupted) map.corrupted = true;
            return map
        })
    }
    // The character starts at its zone's entry level with earlier campaign bosses slain and Wells blessed,
    // 1,000 of every Mote but Atan's and 10,000,000 gold; the bot picks passives, Runic Supports and gear.
    // A Labyrinth pick: level 50 in Zone 5, every campaign boss slain, gear at that tier's map item level.
    function buildCharacter({ classKey, skillKey, zoneKey, luckKey }) {
        const lab = labPick(zoneKey), luck = LUCK[luckKey], level = lab ? MAX_LEVEL : zones[zoneKey].min, gearLevel = lab ? mapItemLevel(lab.tier) : level,
            zoneKeys = Object.keys(zones), state = { player: createDefaultPlayer(classKey, skillKey), itemId: 1, where: lab ? `Labyrinth ${lab.infinite ? "Infinite" : `Tier ${lab.tier}`}` : null };
        sandboxed(state, () => {
            const p = player, character = classes[classKey],
                weapon = makeItem("weapon", "Normal", 1, starterWeaponFor(skillKey, classKey)),
                offhand = character.starterOffhand && weapon.hands !== 2 ? makeItem("offhand", "Normal", 1, character.starterOffhand) : null,
                starter = [weapon, offhand, makeItem("armor", "Normal", 1, character.starterArmor), starterRing(), starterRing()].filter(Boolean);
            p.inventory.push(...starter);
            [p.equipped.weapon, p.equipped.offhand] = [weapon.id, offhand?.id ?? null];
            p.equipped.armor = starter.find(item => item.slot === "armor").id;
            [p.equipped.ring, p.equipped.ring2] = starter.filter(item => item.slot === "ring").map(item => item.id);
            p.level = level;
            p.xpNext = getXpRequired(level);
            p.zone = lab ? "wastes" : zoneKey;
            const zoneIndex = lab ? zoneKeys.length : zoneKeys.indexOf(zoneKey);
            p.gateBosses = Object.keys(gateBosses).filter(key => zoneKeys.indexOf(gateBosses[key].zone) < zoneIndex);
            zoneKeys.filter(key => zones[key].min <= level).forEach(key => { p.wellUsed[key] = true; p.transitionRewards[key] = true });
            if (lab) setLabyrinthProgress(p, lab);
            p.gold = GEN_GOLD;
            Object.keys(currencyNames).filter(key => key !== "mirror").forEach(key => p.currencies[key] = GEN_MOTES);
            invalidateStats();
            const bot = createBuildBot({ game: window, run: code => (0, eval)(code), skillKey, ehpWeight: .5 });
            bot.allocatePassives();
            bot.pickRunes();
            rollGear(bot, luck, gearLevel);
            if (luck.uniques === "random") randomUniques(bot, gearLevel, Boolean(lab));
            if (luck.uniques === "best") bestUniques(bot, gearLevel);
            // Re-plan the tree with the final gear, unless that would leave worn gear short of its attributes.
            const levelled = { passives: { ...p.passives }, masteries: { ...p.masteries } };
            p.passives = {}; p.masteries = {};
            bot.forgetPassiveGoal();
            invalidateStats();
            bot.allocatePassives();
            if (!Object.values(p.equipped).map(getItem).filter(Boolean).every(meetsAttributeRequirement)) { Object.assign(p, levelled); invalidateStats() }
            settleGear(bot, luck, gearLevel);
            pickAura(bot);
            p.inventory = p.inventory.filter(isWorn);
            normalizeVitals();
            p.hp = getMaxHp(); p.mana = getMaxMana(); p.es = getMaxEs()
        });
        return state
    }
    function characterSummary(state) {
        return sandboxed(state, () => {
            const p = player, tree = getClassTree(), res = getResistances().effective,
                nodes = Object.keys(p.passives).filter(key => p.passives[key] > 0).map(key => tree.nodes[key]).filter(Boolean),
                named = kind => nodes.filter(node => node.kind === kind).map(node => node.title);
            return {
                title: `${classTitle()} · Level ${p.level}`, zone: state.where || zones[p.zone].name, skill: skills[p.skill].name, mode: GAME_MODES[gameMode]?.name || gameMode,
                stats: [["DPS", fmt(getDpsEstimate())], ["Life", fmt(getMaxHp())], ["Energy Shield", fmt(getMaxEs())], ["Mana", fmt(getMaxMana())],
                    ["Armour", fmt(getArmour())], ["Evasion", `${fmt(getEvasion())} (${getEvadeChance()}%)`], ["Block", `${getBlockChance()}%`],
                    ["Resistances", `${res.fire}% / ${res.cold}% / ${res.lightning}% / ${res.chaos}%`],
                    ["Str / Dex / Int", ["str", "dex", "int"].map(stat => fmt(getAttribute(stat))).join(" / ")], ["Passives", `${getPassivePointsSpent()} of ${getTotalPassivePoints()}`]],
                keystones: named("keystone"), notables: named("notable"), runes: activeRunes().map(rune => rune.name),
                gear: GEAR_SLOTS.map(slot => [slot, getItem(p.equipped[slot])]).filter(([, item]) => item)
                    .map(([slot, item]) => ({ id: item.id, slot: slotLabels[slot], name: item.name, rarity: item.rarity, tier: item.rarity === "Unique" ? uniqueDefs[item.uniqueKey]?.tier : null }))
            }
        })
    }
    function loadBuildBot() {
        if (typeof createBuildBot === "function") return Promise.resolve();
        return new Promise((resolve, reject) => {
            const script = Object.assign(document.createElement("script"), { src: "tools/build-bot.js" });
            script.onload = resolve;
            script.onerror = () => reject(new Error("tools/build-bot.js didn't load. Open the game from its folder (index.html beside tools/)."));
            document.head.append(script)
        })
    }
    sections.character = {
        title: "Characters", hint: "generate a test build",
        render() {
            gen.classKey ||= player?.classKey || "marauder";
            if (!classSkills(gen.classKey).includes(gen.skillKey)) gen.skillKey = player?.classKey === gen.classKey ? player.skill : recommendedSkill[gen.classKey];
            const s = gen.result?.summary, list = (label, items) => items.length ? `<h4>${label}</h4><p>${items.map(esc).join(" · ")}</p>` : "";
            return `${head("Dev Characters", "a brand new save; yours is never touched")}
                ${row("Class", select("genClass", Object.keys(classes).map(key => [key, classes[key].name]), gen.classKey))}
                ${row("Skill", select("genSkill", classSkills(gen.classKey).map(key => [key, skills[key].name]), gen.skillKey))}
                ${row("Zone", `<select name="genZone"><optgroup label="Zones">${opts(Object.keys(zones).map(key => [key, `${zones[key].name} (level ${zones[key].min})`]), gen.zoneKey)}</optgroup><optgroup label="Labyrinth:">${opts(LAB_PICKS, gen.zoneKey)}</optgroup></select>`)}
                <p class="dvp-muted">Generated Labyrinth characters count toward this browser's Labyrinth record.</p>
                ${row("Gear", select("genLuck", Object.keys(LUCK).map(key => [key, LUCK[key].label]), gen.luckKey))}
                <div class="dvp-actions">${button("genBuild", gen.busy ? "Generating…" : "Generate", { disabled: gen.busy ? "The bot is building (about half a minute)" : "" })}${button("genGo", "Play this character", { cls: "primary", disabled: !gen.result ? "Generate a character first" : "" })}</div>
                <p class="dvp-muted">Starts at the zone's entry level with earlier bosses slain, 1,000 of every Mote but Atan's and 10,000,000 gold. The simulator's bot picks the passives, Runic Supports and gear. Hover the gear to read it; nothing is saved until you play it.</p>
                ${s ? `<h4>${esc(s.title)}</h4><p class="dvp-muted">${esc(s.skill)} · ${esc(s.zone)} · saves to ${esc(s.mode)}</p>
                    <dl class="dvp-dl">${s.stats.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
                    <h4>Gear</h4><ul class="dvp-gear">${s.gear.map(g => `<li data-gen-item="${g.id}"><span>${esc(g.slot)}</span><b class="rarity-${g.rarity.toLowerCase()}">${esc(g.name)}</b>${g.tier !== null ? `<i>tier ${g.tier}</i>` : ""}</li>`).join("")}</ul>
                    ${list("Keystones", s.keystones)}${list("Notables", s.notables)}${list("Runic Supports", s.runes)}` : ""}`
        },
        change(name) {
            if (!["genClass", "genSkill", "genZone", "genLuck"].includes(name)) return false;
            gen.classKey = value("genClass"); gen.skillKey = value("genSkill"); gen.zoneKey = value("genZone"); gen.luckKey = value("genLuck");
            gen.result = null; // a new pick makes the preview stale
            return true
        }
    };
    actions.genBuild = async () => {
        if (gen.busy) return;
        gen.busy = true;
        renderSection();
        try {
            await loadBuildBot();
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
            const state = buildCharacter(gen);
            gen.result = { state, summary: characterSummary(state) };
            say("")
        } catch (error) {
            console.error("Dev Panel: generating failed.", error);
            gen.result = null;
            say(`Generating failed: ${error.message} (details in the Console).`)
        }
        gen.busy = false;
        renderSection()
    };
    actions.genGo = () => {
        if (!gen.result) return;
        const state = gen.result.state, record = { state: { player: state.player, enemy: null, itemId: state.itemId, activeTab: "town", lootQueue: [] } };
        delete state.player.saveId;
        gen.result = null;
        loadRecord(record, null, "The generated character")
    };

    // ----- Resources -----
    sections.resources = {
        title: "Resources", hint: "gold, Motes, level",
        render() {
            if (!player) return noCharacter;
            const motes = Object.keys(currencyNames);
            return `${head("Gold and Motes", "sets the live character")}
                ${row("Gold", `${input("gold", player.gold)}${button("setGold", "Set")}${button("addGold", "+1M")}`)}
                <div class="dvp-motes">${motes.map(key => `<label class="dvp-mote" data-tip="${esc(currencyNames[key])}"><img src="icons/motes/${key}.png" alt="">${input(`mote-${key}`, player.currencies[key] || 0)}</label>`).join("")}</div>
                ${row("Every Mote but Atan's", `${input("moteAll", 1000)}${button("setMotesAll", "Set all")}${button("setMotes", "Apply the grid")}`)}
                ${head("Level and Points")}
                ${row("Level", `${input("level", player.level)}${button("setLevel", "Set")}${button("levelUp", "Level up")}`)}
                ${row("Passives, Masteries and Brilliance", button("refundAll", "Refund all", { disabled: player.combatActive ? townOnly : "" }), "Takes back every passive point, Mastery and Brilliance Mote for free")}
                ${head("Treasures and Tomes")}
                ${row("Treasure", `${select("treasure", Object.keys(treasureDefs).map(key => [key, treasureDefs[key].name]), "")}${input("treasureCount", 10, "dvp-short")}${button("addTreasure", "Add")}`)}
                ${row("Labyrinth Tome", `${select("tome", Object.keys(TOME_DEFS).map(key => [key, TOME_DEFS[key].name]), "")}${input("tomeCount", 5, "dvp-short")}${button("addTome", "Add")}`)}`
        }
    };
    actions.setGold = () => { player.gold = Math.max(0, Math.floor(num(value("gold")))); changed(`Gold set to ${fmt(player.gold)}.`) };
    actions.addGold = () => { player.gold += 1000000; changed(`Gold: ${fmt(player.gold)}.`) };
    actions.setMotes = () => { Object.keys(currencyNames).forEach(key => player.currencies[key] = Math.max(0, Math.floor(num(value(`mote-${key}`), player.currencies[key])))); changed("Motes set.") };
    actions.setMotesAll = () => { const n = Math.max(0, Math.floor(num(value("moteAll")))); Object.keys(currencyNames).filter(key => key !== "mirror").forEach(key => player.currencies[key] = n); changed(`Every Mote but Atan's set to ${fmt(n)}.`) };
    function setLevel(level) {
        player.level = clamp(Math.floor(level), 1, MAX_LEVEL);
        player.xp = 0;
        player.xpNext = getXpRequired(player.level);
        invalidateStats();
        enforcePassiveBudget();
        changed(`Level ${player.level}.`)
    }
    actions.setLevel = () => setLevel(num(value("level"), player.level));
    actions.levelUp = () => setLevel(player.level + 1);
    actions.refundAll = () => { player.passives = {}; player.masteries = {}; player.brilliance = {}; changed("Every passive point, Mastery and Brilliance Mote refunded.") };
    actions.addTreasure = () => { const key = value("treasure"), n = Math.max(1, Math.floor(num(value("treasureCount"), 1))); player.treasures[key] = (player.treasures[key] || 0) + n; changed(`${fmt(n)} × ${treasureDefs[key].name} added.`) };
    actions.addTome = () => { const key = value("tome"), n = Math.max(1, Math.floor(num(value("tomeCount"), 1))); player.tomes[key] = (player.tomes[key] || 0) + n; changed(`${fmt(n)} × ${TOME_DEFS[key].name} added.`) };

    // ----- World: jump anywhere, unlock everything -----
    const biomeEntries = () => [["", "Random biome"], ...Object.keys(labyrinthBiomes).map(key => [key, labyrinthBiomes[key].name])];
    sections.world = {
        title: "World", hint: "zones, bosses, maps",
        render() {
            if (!player) return noCharacter;
            const town = inTown() ? "" : townOnly, lab = player.labyrinth;
            return `${head("Jump", `now: ${esc(player.mapRun ? mapRunTitle(player.mapRun) : zones[player.zone].name)}`)}
                ${row("Zone", `${select("zone", Object.keys(zones).map(key => [key, zones[key].name]), player.zone)}${button("travel", "Travel", { disabled: player.mapRun ? "Finish or abandon the map first" : "" })}`, "Ignores level and boss locks; stops combat")}
                ${row("Campaign boss", `${select("gate", Object.keys(gateBosses).map(key => [key, `${gateBosses[key].name} (level ${gateBosses[key].level})`]), "")}${button("fightGate", "Fight", { disabled: town })}`, "Fights it now, whatever your level")}
                ${head("Unlock", "this character")}
                ${row("Campaign bosses", `${button("slayGates", "Slay all")}`, `Slain now: ${player.gateBosses.length} of ${Object.keys(gateBosses).length}`)}
                ${row(`Labyrinth frontier (now Tier ${lab.frontier}, ${lab.bossesDefeated.length} bosses down)`, `${input("frontier", lab.frontier, "dvp-short")}${button("setFrontier", "Set", { disabled: player.mapRun ? "Finish the map first" : "" })}${button("beatLab", "Beat all 10", { disabled: player.mapRun ? "Finish the map first" : "" })}`, "Set: bosses below that tier count as beaten (Brilliance Motes follow). Beat all 10 also opens Infinite")}
                ${row("Town upgrades", button("maxTown", `All to ${TOWN_RANK_CAP}`))}
                ${row("Special Crafts", button("allUniqueMaps", "Complete every unique map"), "Marks every unique map completed for ALL characters in this browser (it is account-wide), unlocking every Special Craft")}
                ${head("Maps", `${mapStashCount()} of ${MAP_STASH_LIMIT} in the stash`)}
                ${row("Map", `${input("mapTier", Math.min(lab.frontier, MAX_MAP_TIER), "dvp-short")}${select("mapRarity", ["Normal", "Magic", "Rare"].map(r => [r, r]), "Rare", "dvp-mid")}${select("mapBiome", biomeEntries(), "", "dvp-mid")}${input("mapCount", 1, "dvp-short")}${button("addMap", "Add")}`, "Tier, rarity, biome, how many")}
                ${row("Boss Key", `${input("keyTier", lab.frontier, "dvp-short")}${button("addKey", "Add")}`)}
                ${row("Unique map", `${select("uniqueMap", Object.keys(uniqueMapDefs).map(key => [key, `${uniqueMapDefs[key].name} (Tier ${uniqueMapDefs[key].tier})`]), "")}${button("addUniqueMap", "Add")}`)}
                ${row("Mindscape", `${select("msBiome", biomeEntries(), "", "dvp-mid")}${input("msCount", 1, "dvp-short")}${button("addMindscape", "Add")}`, "Biome, how many")}
                ${row("Depths entry", button("addDepthsEntry", "Add", { disabled: depthsEntries() >= depthsMaxEntries() ? "Entries are full" : "" }), `${depthsEntries()} of ${depthsMaxEntries()} stored. The Depths open once Infinite is unlocked.`)}`
        }
    };
    actions.travel = () => {
        const key = value("zone");
        if (player.mapRun) return;
        if (player.combatActive) { player.combatActive = false; endTraining() }
        player.zone = key;
        player.expeditionMode = "zones";
        enemy = null;
        showTab("town");
        changed(`Travelled to ${zones[key].name}.`)
    };
    actions.fightGate = () => {
        const key = value("gate"), gate = gateBosses[key];
        if (!inTown()) return;
        closeHoard();
        if (!ensureSkillWeapon()) return changed("Your skill can't be used with the weapon you hold.");
        player.zone = gate.zone;
        player.expeditionMode = "zones";
        enemy = createEnemy(key);
        worldMapOpen = false;
        worldCard = null;
        player.combatActive = true;
        showTab("combat");
        changed(`Fighting ${gate.name}.`)
    };
    actions.slayGates = () => { player.gateBosses = Object.keys(gateBosses); changed("Every campaign boss slain.") };
    function setFrontier(tier) {
        const lab = player.labyrinth, biomes = Object.keys(labyrinthBiomes);
        tier = clamp(Math.floor(tier), 1, MAX_MAP_TIER);
        lab.frontier = tier;
        lab.bossesDefeated = Array.from({ length: tier - 1 }, (_, i) => i + 1);
        lab.completed = {};
        for (let t = 1; t < tier; t++) lab.completed[t] = [...biomes]
    }
    actions.setFrontier = () => { setFrontier(num(value("frontier"), 1)); changed(`Labyrinth frontier: Tier ${player.labyrinth.frontier}.`) };
    actions.beatLab = () => {
        setFrontier(MAX_MAP_TIER);
        player.labyrinth.bossesDefeated.push(MAX_MAP_TIER);
        player.labyrinth.completed[MAX_MAP_TIER] = Object.keys(labyrinthBiomes);
        player.gateBosses = Object.keys(gateBosses);
        changed("Every Labyrinth boss beaten: Infinite is open.")
    };
    actions.maxTown = () => { Object.keys(townUpgrades).forEach(key => player.town[key] = TOWN_RANK_CAP); changed(`Every Town upgrade at ${TOWN_RANK_CAP}.`) };
    actions.allUniqueMaps = event => {
        if (!confirmed(event.target, "allUniqueMaps")) return say("Click again to mark every unique map completed for all characters.");
        writeStoredJson(UNIQUE_MAPS_DONE_KEY, Object.keys(uniqueMapDefs));
        changed("Every unique map counts as completed: every Special Craft is open.")
    };
    const tierField = name => clamp(Math.floor(num(value(name), 1)), 1, MAX_MAP_TIER);
    actions.addMap = () => {
        const n = clamp(Math.floor(num(value("mapCount"), 1)), 1, 50);
        for (let i = 0; i < n; i++) receiveMap(makeMap(tierField("mapTier"), value("mapRarity"), value("mapBiome") || randomBiome()));
        changed(`${n} Tier ${tierField("mapTier")} map${n === 1 ? "" : "s"} added (a full stash leaves some behind).`)
    };
    actions.addKey = () => { receiveMap(makeBossKey(tierField("keyTier"))); changed(`Tier ${tierField("keyTier")} Boss Key added.`) };
    actions.addMindscape = () => {
        const n = clamp(Math.floor(num(value("msCount"), 1)), 1, MAP_STASH_LIMIT);
        for (let i = 0; i < n; i++) receiveMap(makeMindscape(value("msBiome") || randomBiome()));
        changed(`${n} Mindscape${n === 1 ? "" : "s"} added.`)
    };
    actions.addDepthsEntry = () => {
        if (depthsEntries() >= depthsMaxEntries()) return say("Depths entries are full.");
        player.depths.charge = Math.min(depthsMaxCharge(), player.depths.charge + DEPTHS_ENTRY_COST);
        changed(`Depths entry added (${depthsEntries()} of ${depthsMaxEntries()}).`)
    };
    actions.giveAtan = () => {
        const slot = value("atanSlot") || randomGearSlot(GEAR_SLOTS.filter(slot => !slot.startsWith("heirloom"))),
            item = atanTouch(makeItem(slot, "Rare", Math.max(1, Math.floor(num(value("atanLevel"), mapItemLevel(MAX_MAP_TIER)))), null, 1, unidentifiedTier), 1, Number(value("atanCap")) || 6);
        receiveItem(item, true);
        changed(`${item.name} (${item.mods.length} of ${item.modCap} mods) is in your Inventory.`)
    };
    actions.addUniqueMap = () => { receiveMap(makeUniqueMap(value("uniqueMap"))); changed(`${uniqueMapDefs[value("uniqueMap")].name} added.`) };

    // ----- Combat -----
    const SPEEDS = [1, 2, 4, 10, 20];
    sections.combat = {
        title: "Combat", hint: "god mode, speed",
        render() {
            const toggle = (name, label, tip) => `<label class="dvp-toggle" data-tip="${esc(tip)}"><input type="checkbox" name="${name}"${flags[name] ? " checked" : ""}> ${label}</label>`;
            return `${head("Toggles", "this page only, never saved")}
                <div class="dvp-grid2">
                    ${toggle("god", "God mode", "Monster hits take nothing from you and you can't die")}
                    ${toggle("freeze", "Freeze monsters", "Monsters never attack")}
                    ${toggle("oneShot", "One-shot monsters", "Every hit you land kills (DPS figures stay true)")}
                    ${row("Game speed", select("speed", SPEEDS.map(s => [s, `${s}X`]), flags.speed, "dvp-mid"), "Above 2X the extra combat seconds run each beat")}
                </div>
                ${head("Now")}
                ${row("Life, Energy Shield and Mana", button("heal", "Fill", { disabled: player ? "" : "No character" }))}
                ${row("The pack you're fighting", `${button("killPack", "Kill it", { disabled: player?.combatActive && enemy ? "" : "Not in a fight" })}${button("newPack", "New pack", { disabled: player?.combatActive && enemy && !player.mapRun?.isBoss ? "" : "Not in a fight (or a boss)" })}`, "Kill it gives its loot and XP as a real kill")}`
        },
        change(name, target) {
            if (["god", "freeze", "oneShot"].includes(name)) { flags[name] = target.checked; say(`${target.parentElement.textContent.trim()}: ${target.checked ? "on" : "off"}.`); return false }
            if (name === "speed") { setSpeed(num(target.value, 1)); say(`Game speed ${flags.speed}X.`); return false }
            return false
        }
    };
    actions.heal = () => { normalizeVitals(); player.hp = getLifeCap(); player.mana = getMaxMana(); player.es = getMaxEs(); changed("Full Life, Energy Shield and Mana.") };
    actions.killPack = () => { if (!enemy || !player.combatActive) return; enemy.hp = 0; defeatEnemy(); changed("Killed.") };
    actions.newPack = () => { if (!enemy || !player.combatActive) return; enemy = createEnemy(); changed("A new pack.") };

    // ----- Loot: drop testing -----
    const RARITIES = ["Normal", "Magic", "Rare"], dropTest = { result: null };
    const gearSlotEntries = () => [["", "Random slot"], ...GEAR_SLOTS.filter(slot => !slot.endsWith("2")).map(slot => [slot, slotLabels[slot]])];
    sections.loot = {
        title: "Loot", hint: "drop testing",
        render() {
            if (!player) return noCharacter;
            const r = dropTest.result, per = n => r.kills ? fmt(n * 1000 / r.kills) : "0",
                table = (title, rows) => rows.length ? `<h4>${title}</h4><table class="dvp-table"><tr><th></th><th>Total</th><th>Per 1,000 kills</th></tr>${rows.map(([label, n]) => `<tr><td>${label}</td><td>${fmt(n)}</td><td>${per(n)}</td></tr>`).join("")}</table>` : "";
            return `${head("Drop test", "rolls loot on a copy; your character keeps nothing")}
                ${row("Where", `${select("dropWhere", [...Object.keys(zones).map(key => [key, zones[key].name]), ["map", "Labyrinth map"]], player.mapRun ? "map" : player.zone, "dvp-wide")}`)}
                ${row("Map (if a map)", `${input("dropTier", Math.min(player.labyrinth.frontier, MAX_MAP_TIER), "dvp-short")}${select("dropMapRarity", RARITIES.map(x => [x, x]), "Rare", "dvp-mid")}`, "Tier and rarity; a Rare rolls its own mods (Quantity and Rarity)")}
                ${row("Kills", `${select("dropKills", [[1000, "1,000"], [10000, "10,000"], [50000, "50,000"]], 10000, "dvp-mid")}${button("dropTest", "Roll")}`, "Your character's real find bonuses, monster rarities and level. Uniques land in your Inventory only if you give them below")}
                ${r ? `<p class="dvp-muted">${esc(r.where)} · ${fmt(r.kills)} kills · ${fmt(r.ms)} ms · ${fmt(r.gold / r.kills)} gold per kill</p>
                    ${table("Gear", r.items)}${table("Motes", r.motes)}${table("Treasures and Tomes", r.other)}
                    ${r.uniques.length ? `<h4>Uniques (${r.uniques.length})</h4><p>${r.uniques.map(([name, tier]) => `<span class="rarity-unique">${esc(name)}</span> <i class="dvp-muted">t${tier}</i>`).join(" · ")}</p>` : ""}` : ""}
                ${head("Give", "into your Inventory")}
                ${row("Random Unique", `${input("uniqueMin", 0, "dvp-short")}${input("uniqueMax", 9, "dvp-short")}${input("uniqueLevel", player.level, "dvp-short")}<label class="dvp-toggle"><input type="checkbox" name="uniqueAny"> any class</label>${button("giveUnique", "Give")}`, "Tier from, tier to, item level")}
                ${row("Random item", `${select("itemSlot", gearSlotEntries(), "", "dvp-mid")}${select("itemRarity", RARITIES.map(x => [x, x]), "Rare", "dvp-mid")}${input("itemLevel", player.level, "dvp-short")}${button("giveItem", "Give")}`, "Slot, rarity, item level")}
                ${row("Atan-touched item", `${select("atanSlot", gearSlotEntries().filter(([slot]) => slot !== "heirloom"), "", "dvp-mid")}${select("atanCap", [["6", "6 mods"], ["5", "5 mods"]], "6", "dvp-mid")}${input("atanLevel", mapItemLevel(MAX_MAP_TIER), "dvp-short")}${button("giveAtan", "Give")}`, "Slot, mod cap, item level (a Mindscape Rare)")}`
        }
    };
    actions.giveUnique = () => {
        const min = clamp(Math.floor(num(value("uniqueMin"), 0)), 0, 9), max = clamp(Math.floor(num(value("uniqueMax"), 9)), min, 9),
            item = makeUnique(Math.max(1, Math.floor(num(value("uniqueLevel"), player.level))), false, { minTier: min, maxTier: max, anyClass: checked("uniqueAny"), legendary: false });
        receiveItem(item, true);
        changed(`${item.name} (tier ${uniqueDefs[item.uniqueKey]?.tier}) is in your Inventory.`)
    };
    actions.giveItem = () => {
        const slot = value("itemSlot") || randomGearSlot(), item = makeItem(slot, value("itemRarity"), Math.max(1, Math.floor(num(value("itemLevel"), player.level))));
        receiveItem(item, true);
        changed(`${item.name} is in your Inventory.`)
    };
    // Kills `kills` monsters of the zone (or a map of that tier) on a copy of the character and counts the loot.
    actions.dropTest = async () => {
        const where = value("dropWhere"), kills = num(value("dropKills"), 1000), tier = tierField("dropTier"), mapRarity = value("dropMapRarity");
        say("Rolling…");
        await new Promise(requestAnimationFrame);
        const state = { player: clone(player), itemId }, items = [], maps = [];
        state.player.combatActive = true;
        let before, after, ms = performance.now();
        try {
            sandboxed(state, () => {
                const p = player;
                p.mapRun = null;
                if (where === "map") {
                    const map = makeMap(tier, mapRarity, randomBiome()), mods = map.mods.map(mod => ({ ...mod }));
                    p.zone = "wastes";
                    p.mapRun = { name: map.name, biome: map.biome, tier, isBoss: false, infinite: false, counts: false, mods, effects: mapEffects(mods), tomes: [], finale: [],
                        quantity: getMapQuantity(map), rarity: getMapRarity(map), killsRequired: 1e12, kills: 0, portals: MAP_PORTALS }
                } else p.zone = where;
                before = { gold: p.gold, currencies: { ...p.currencies }, treasures: { ...p.treasures }, tomes: { ...p.tomes } };
                for (let i = 0; i < kills; i++) {
                    enemy = createEnemy();
                    enemy.hp = 0;
                    defeatEnemy()
                }
                after = { gold: p.gold, currencies: { ...p.currencies }, treasures: { ...p.treasures }, tomes: { ...p.tomes } }
            }, { receiveItem: item => { items.push(item); return true }, receiveMap: item => { maps.push(item) }, gainExperience: () => {}, sendToShack: () => true, completeMap: () => {}, gainInfiniteKill: () => {} })
        } catch (error) {
            console.error("Dev Panel: drop test failed.", error);
            return say(`Drop test failed: ${error.message} (details in the Console).`)
        }
        ms = performance.now() - ms;
        const diff = (key, k) => (after[key][k] || 0) - (before[key][k] || 0),
            count = test => items.filter(test).length;
        dropTest.result = {
            where: where === "map" ? `Tier ${tier} ${mapRarity} map` : zones[where].name, kills, ms, gold: after.gold - before.gold,
            items: [...RARITIES.map(r => [r, count(item => item.rarity === r)]), ["Unique", count(item => item.rarity === "Unique")],
                ["Maps", maps.filter(map => !map.bossKey && !map.uniqueMapKey).length], ["Boss Keys", maps.filter(map => map.bossKey).length], ["Unique maps", maps.filter(map => map.uniqueMapKey).length]].filter(([, n]) => n),
            motes: Object.keys(currencyNames).map(key => [currencyNames[key], diff("currencies", key)]).filter(([, n]) => n),
            other: [...Object.keys(treasureDefs).map(key => [treasureDefs[key].name, diff("treasures", key)]), ...Object.keys(TOME_DEFS).map(key => [TOME_DEFS[key].name, diff("tomes", key)])].filter(([, n]) => n),
            uniques: items.filter(item => item.rarity === "Unique").map(item => [item.name, uniqueDefs[item.uniqueKey]?.tier ?? "?"])
        };
        say("");
        renderSection()
    };

    // ----- Forge: any Rare, Magic or Unique, Atan's Slot included -----
    const FORGE_SLOTS = GEAR_SLOTS.filter(slot => !slot.endsWith("2"));
    const forge = { slot: "weapon", base: null, rarity: "Rare", level: 50, unique: null, uniqueDraft: null, mods: {}, atan: { on: false, side: "prefix", key: "", tier: "Exalted", quality: 100, origin: "crafted" } };
    const ROWS = { Rare: ["prefix1", "prefix2", "suffix1", "suffix2"], Magic: ["prefix1", "suffix1"], Unique: [] };
    const tierEntries = key => chaseModDefs[key] ? chaseModDefs[key].tiers.map(entry => [entry.tier, entry.tier]) : tierOrder.map(tier => [tier, tierName(tier)]);
    const forgeBase = () => equipmentBases[forge.slot].find(def => def.name === forge.base) || equipmentBases[forge.slot][0];
    // A bare item of the chosen base (no id taken), for which mods it can roll.
    function bareItem() {
        const keep = itemId, item = makeItem(forge.slot, "Normal", forge.level, forgeBase().name);
        itemId = keep;
        item.rarity = forge.rarity === "Magic" ? "Magic" : "Rare";
        return item
    }
    function modChoices(item, side) {
        const normal = Object.keys(affixDefs).filter(key => affixDefs[key].side === side && canRollAffix(key, item)).map(key => [key, `${affixRangeLabel(key)}`]),
            chase = Object.keys(chaseModDefs).filter(key => chaseModDefs[key].side === side && chaseModDefs[key].slots.includes(item.slot)).map(key => [key, `${chaseModDefs[key].name} (chase)`]);
        return [["", "None"], ...normal.sort((a, b) => a[1].localeCompare(b[1])), ...chase]
    }
    const affixRangeLabel = key => formatModPlain({ key, value: affixValue(key, 1, forge.level, "Lesser"), tier: "Lesser", defence: "Defences" }).replace(/[\d.]+/, "#");
    function makeMod(key, tier, quality, crafted = false) {
        if (!key) return null;
        const def = chaseModDefs[key];
        if (def) {
            return chaseModAt(key, tier, quality)
        }
        const level = forge.level, safeTier = tierOrder.includes(tier) ? tier : "Lesser";
        return crafted ? makeCraftedMod(key, safeTier, level) : { key, value: affixValue(key, quality, level, safeTier), tier: safeTier, quality, level }
    }
    // The finished item from the form (a draft without an id until it's made).
    function forgeItem() {
        let item;
        if (forge.rarity === "Unique") {
            if (!forge.uniqueDraft || forge.uniqueDraft.uniqueKey !== forge.unique || forge.uniqueDraft.itemLevel !== forge.level) {
                const keep = itemId;
                forge.uniqueDraft = buildUnique(forge.unique, forge.level);
                itemId = keep
            }
            item = clone(forge.uniqueDraft)
        } else {
            item = bareItem();
            item.mods = nameLocalDefence(ROWS[forge.rarity].map(rowKey => forge.mods[rowKey]).filter(m => m?.key).map(m => makeMod(m.key, m.tier, m.quality / 100)).filter(Boolean), item)
        }
        if (forge.atan.on) {
            const mod = forge.atan.key ? nameLocalDefence([makeMod(forge.atan.key, forge.atan.tier, forge.atan.quality / 100, forge.atan.origin === "crafted" && !chaseModDefs[forge.atan.key])], item)[0] : null;
            item.atan = { side: forge.atan.side, mod, origin: mod ? forge.atan.origin : null }
        }
        if (forge.rarity !== "Unique") item.name = buildItemName(item);
        return item
    }
    sections.forge = {
        title: "Forge", hint: "Rares, Uniques, Atan",
        render() {
            if (!player) return noCharacter;
            const bases = equipmentBases[forge.slot];
            if (!bases.some(def => def.name === forge.base)) forge.base = bases[0].name;
            const uniqueKeys = Object.keys(uniqueDefs).filter(key => uniqueDefs[key].slot === forge.slot);
            if (!uniqueKeys.includes(forge.unique)) { forge.unique = uniqueKeys[0] || null; forge.uniqueDraft = null }
            if (forge.rarity === "Unique" && !forge.unique) forge.rarity = "Rare";
            const item = forge.rarity === "Unique" ? null : bareItem(),
                modRow = rowKey => {
                    const side = rowKey.startsWith("prefix") ? "prefix" : "suffix", m = forge.mods[rowKey] ||= { key: "", tier: "Exalted", quality: 100 };
                    return `<div class="dvp-mod">${select(`mod-${rowKey}`, modChoices(item, side), m.key, "dvp-wide")}${select(`tier-${rowKey}`, tierEntries(m.key), m.tier, "dvp-mid")}${input(`q-${rowKey}`, m.quality, "dvp-short")}</div>`
                },
                a = forge.atan, atanItem = item || bareItem();
            let preview = "";
            try { preview = readOnlyCard(forgeItem()) } catch (error) { preview = `<p class="dvp-muted">Can't build that: ${esc(error.message)}</p>` }
            return `<div class="dvp-forge"><div>
                ${head("Item")}
                ${row("Slot", select("forgeSlot", FORGE_SLOTS.map(slot => [slot, slotLabels[slot]]), forge.slot))}
                ${row("Rarity", select("forgeRarity", [["Rare", "Rare"], ["Magic", "Magic"], ...(uniqueKeys.length ? [["Unique", "Unique"]] : [])], forge.rarity))}
                ${forge.rarity === "Unique" ? row("Unique", `${select("forgeUnique", uniqueKeys.map(key => [key, `${uniqueDefs[key].name} · tier ${uniqueDefs[key].tier}`]), forge.unique)}${button("forgeReroll", "Reroll")}`)
                    : row("Base", select("forgeBase", bases.map(def => [def.name, `${def.name} · ${def.type || slotLabels[forge.slot]}${def.level ? ` · L${def.level}` : ""} · ${def.classes.map(c => classes[c].name).join("/")}`]), forge.base))}
                ${row("Item level", input("forgeLevel", forge.level, "dvp-short"))}
                ${forge.rarity === "Unique" ? "" : `${head("Mods", "mod · tier · quality %")}${ROWS[forge.rarity].map(modRow).join("")}`}
                ${head(`<label class="dvp-toggle"><input type="checkbox" name="atanOn"${a.on ? " checked" : ""}> Atan's Slot</label>`)}
                ${a.on ? `<div class="dvp-mod">${select("atanSide", [["prefix", "Prefix"], ["suffix", "Suffix"]], a.side, "dvp-mid")}${select("atanOrigin", [["crafted", "Crafted"], ["rolled", "Rolled"]], a.origin, "dvp-mid")}</div>
                    <div class="dvp-mod">${select("atanKey", modChoices(atanItem, a.side).map(([k, l]) => [k, k ? l : "Empty"]), a.key, "dvp-wide")}${select("atanTier", tierEntries(a.key), a.tier, "dvp-mid")}${input("atanQ", a.quality, "dvp-short")}</div>` : ""}
                <div class="dvp-actions">${button("forgeMake", "Make it", { cls: "primary" })}</div>
            </div><div class="dvp-preview">${preview}</div></div>`
        },
        change(name, target) {
            const v = target.value;
            if (name === "forgeSlot") { forge.slot = v; forge.mods = {} }
            else if (name === "forgeRarity") forge.rarity = v;
            else if (name === "forgeBase") { forge.base = v; forge.mods = {} }
            else if (name === "forgeUnique") forge.unique = v;
            else if (name === "forgeLevel") forge.level = clamp(Math.floor(num(v, 50)), 1, mapItemLevel(MAX_MAP_TIER));
            else if (name.startsWith("mod-")) { const m = forge.mods[name.slice(4)]; m.key = v; if (!tierEntries(v).some(([t]) => t === m.tier)) m.tier = tierEntries(v).at(-1)[0] }
            else if (name.startsWith("tier-")) forge.mods[name.slice(5)].tier = v;
            else if (name.startsWith("q-")) forge.mods[name.slice(2)].quality = clamp(num(v, 100), 0, 100);
            else if (name === "atanOn") forge.atan.on = target.checked;
            else if (name === "atanSide") { forge.atan.side = v; forge.atan.key = "" }
            else if (name === "atanOrigin") forge.atan.origin = v;
            else if (name === "atanKey") { forge.atan.key = v; if (!tierEntries(v).some(([t]) => t === forge.atan.tier)) forge.atan.tier = tierEntries(v).at(-1)[0] }
            else if (name === "atanTier") forge.atan.tier = v;
            else if (name === "atanQ") forge.atan.quality = clamp(num(v, 100), 0, 100);
            else return false;
            return true
        }
    };
    actions.forgeReroll = () => { forge.uniqueDraft = null; renderSection() };
    actions.forgeMake = () => {
        const item = forgeItem();
        item.id = itemId++;
        receiveItem(item, true);
        if (forge.rarity === "Unique") forge.uniqueDraft = null;
        changed(`${item.name} is in your Inventory.`)
    };
    // The game's item card, read only (its buttons belong to the Inventory).
    function readOnlyCard(item) {
        const box = document.createElement("div");
        box.innerHTML = renderItemCard(item);
        box.querySelectorAll(".item-actions, .craft-rail, button").forEach(node => node.remove());
        return `<div class="item-tooltip dvp-card">${box.innerHTML}</div>`
    }

    // ----- Inspect: live stats and the hits log -----
    const inspect = { filter: "" };
    const statText = v => Number.isInteger(v) ? fmt(v) : Math.abs(v) < 5 ? `${(v * 100).toFixed(1)}%` : v.toFixed(1);
    function safe(fn, fallback = "–") { try { return fn() } catch { return fallback } }
    function inspectSummary() {
        const skill = getSkillStats(player.skill), dps = safe(() => getDpsBreakdown(), {}), res = safe(() => getResistances().effective, {});
        const cells = [["DPS", fmt(dps.total)], ["Hits / DoT", `${fmt(dps.hit)} / ${fmt(dps.dot)}`], ["Uses per second", safe(() => (1000 / getSkillInterval(skill)).toFixed(2))],
            ["Crit", safe(() => `${getCritChance(skill).toFixed(1)}% · ×${getCritMultiplier(false, skill).toFixed(2)}`)], ["Effective Life", safe(() => fmt(getEffectiveHp()))],
            ["Life", `${fmt(player.hp)} / ${fmt(getMaxHp())}`], ["Energy Shield", `${fmt(player.es)} / ${fmt(getMaxEs())}`], ["Mana", `${fmt(player.mana)} / ${fmt(getMaxMana())}`],
            ["Life regen", safe(() => `${getLifeRegen().toFixed(1)}/s`)], ["Armour", safe(() => fmt(getArmour()))], ["Evasion", safe(() => `${fmt(getEvasion())} (${getEvadeChance()}%)`)],
            ["Block", safe(() => `${getBlockChance()}%`)], ["Resistances", `${res.fire}% / ${res.cold}% / ${res.lightning}% / ${res.chaos}%`],
            ["Damage reduction", safe(() => `${Math.round(getDamageReduction() * 100)}%`)], ["Monster", enemy ? `${esc(enemy.name)} · ${fmt(enemy.hp)} / ${fmt(enemy.maxHp)}` : "none"]];
        return `<dl class="dvp-dl dvp-dl3">${cells.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`
    }
    function inspectStats() {
        const gear = safe(() => getGearStats(), {}), passives = safe(() => getPassiveStats(), {}),
            keys = [...new Set([...Object.keys(gear), ...Object.keys(passives)])].filter(key => typeof (gear[key] ?? passives[key]) === "number").sort(),
            f = inspect.filter.toLowerCase(),
            rows = keys.map(key => [key, gear[key] || 0, passives[key] || 0, safe(() => uniqueStat(key), 0) || 0, safe(() => runeStat(key), 0) || 0, safe(() => auraStat(key), 0) || 0])
                .filter(([key, ...values]) => values.some(Boolean) && (!f || key.toLowerCase().includes(f)));
        return `<table class="dvp-table dvp-stats"><tr><th>Stat</th><th>Gear</th><th>Passives</th><th>Uniques</th><th>Runes</th><th>Aura</th></tr>${rows.map(([key, ...values]) => `<tr><td>${esc(key)}</td>${values.map(v => `<td>${v ? statText(v) : ""}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="6" class="dvp-muted">No stat matches.</td></tr>`}</table>`
    }
    function hitsHtml() {
        if (!hits.length) return `<p class="dvp-muted">No hits yet. Fight something.</p>`;
        return `<ol class="dvp-hits">${hits.slice(-60).reverse().map(hit => {
            const time = `<i>${fmt(hit.t)}s</i>`;
            if (hit.dir === "out") return `<li class="out">${time}<b>You → ${esc(hit.name)}</b><span>${fmt(hit.amount)}${hit.killed ? " · killed" : ""}</span></li>`;
            if (hit.avoid) return `<li class="in">${time}<b>${esc(hit.name)} → You</b><span>${hit.avoid === "evade" ? "Evaded" : "Blocked"}</span></li>`;
            const parts = hit.parts.map(part => `<em class="dmg-${part.type}">${fmt(part.taken)}</em> ${damageTypeNames[part.type] || part.type} <i>of ${fmt(part.pre)}${part.es >= 1 ? `, ${fmt(part.es)} to ES` : ""}</i>`).join(" + ");
            return `<li class="in">${time}<b>${esc(hit.name)} → You${hit.crit ? " (crit)" : ""}</b><span>${parts}</span></li>`
        }).join("")}</ol>`
    }
    sections.inspect = {
        title: "Inspect", hint: "stats, hits log", live: true,
        render() {
            if (!player) return noCharacter;
            return `${head("Live", "updates each second")}<div data-live="summary">${inspectSummary()}</div>
                ${head("Hits", `${hits.length} kept · newest first`)}
                <div class="dvp-actions">${button("hitsPause", hitsPaused ? "Resume" : "Pause")}${button("hitsClear", "Clear")}</div>
                <div data-live="hits">${hitsHtml()}</div>
                ${head("Stat sources", "fractions shown as %")}
                ${row("Find a stat", input("statFilter", inspect.filter, "dvp-wide", "search"))}
                <div data-live="stats">${inspectStats()}</div>`
        },
        live() {
            const set = (key, html) => { const box = panel.querySelector(`[data-live="${key}"]`); if (box && box.innerHTML !== html) box.innerHTML = html };
            set("summary", inspectSummary());
            set("hits", hitsHtml());
            set("stats", inspectStats())
        },
        change(name, target) { if (name === "statFilter") { inspect.filter = target.value; sections.inspect.live() } return false }
    };
    actions.hitsPause = () => { hitsPaused = !hitsPaused; renderSection() };
    actions.hitsClear = () => { hits.length = 0; renderSection() };

    // ----- Saves: export / import, snapshots, wiping one system -----
    const readSnaps = () => [].concat(readStore(SNAPS, [])).filter(snap => snap?.record?.state?.player);
    const saveRecord = () => ({ format: SAVE_FORMAT, gameVersion: GAME_VERSION, saveId: player.saveId, savedAt: new Date().toISOString(), label: `${classTitle()} · Level ${player.level}`,
        state: clone({ player, enemy, itemId, activeTab, lootQueue }) });
    // Writes a save record under `saveId` (a new slot when null) in mode `mode` and loads it. The character being played
    // is saved first unless it is the one being replaced (its autosave would overwrite the record).
    function loadRecord(record, saveId, what, mode = gameMode) {
        const id = saveId || `slot-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
            replacing = player?.saveId === id && mode === gameMode;
        if (player && !replacing) flushAutosave();
        const full = { format: SAVE_FORMAT, gameVersion: GAME_VERSION, savedAt: new Date().toISOString(), label: what, ...record, saveId: id };
        full.state.player.saveId = id;
        try { localStorage.setItem(`${savePrefixesFor(mode)[0]}${id}`, JSON.stringify(full)) } catch { return say("Browser storage is full or unavailable.") }
        const kept = player;
        if (replacing) player = null; // its autosave would write over the record
        loadGameFromStorage(id, mode);
        if (player?.saveId === id) return say(`${what} loaded.`), renderSection();
        if (!saveId) try { localStorage.removeItem(`${savePrefixesFor(mode)[0]}${id}`) } catch {}
        if (!player && kept) { player = kept; renderAll() }
        say(`${what} could not be loaded.`)
    }
    const WIPES = {
        inventory: ["Inventory (unequipped items)", p => { p.inventory = p.inventory.filter(item => equippedSlotForItem(item)) }],
        worn: ["Worn gear", p => { const worn = new Set(Object.values(p.equipped)); p.inventory = p.inventory.filter(item => !worn.has(item.id)); GEAR_SLOTS.forEach(slot => p.equipped[slot] = null) }],
        passives: ["Passive tree and Masteries", ["passives", "masteries"]],
        brilliance: ["Brilliance (and its Path)", ["brilliance", "brilliancePath"]],
        runes: ["Runic Supports", ["runes"]],
        aura: ["Aura", ["aura"]],
        motes: ["Motes", ["currencies", "orbsBought"]],
        gold: ["Gold", ["gold"]],
        treasures: ["Treasures and Tomes", ["treasures", "tomes", "tomeSlots", "tomeRefill"]],
        maps: ["Maps and Boss Keys", ["maps", "deviceMapId"]],
        labyrinth: ["Labyrinth progress and Infinite rank", ["labyrinth", "infiniteKills"]],
        depths: ["Labyrinth Depths", ["depths"]],
        town: ["Town upgrades", ["town"]],
        campaign: ["Campaign (bosses, Wells, zone rewards, skill swaps; back to the Beach)", ["gateBosses", "wellUsed", "transitionRewards", "skillSwaps", "zone"]]
    };
    sections.saves = {
        title: "Saves", hint: "snapshot, export, wipe",
        render() {
            const snaps = readSnaps();
            return `${head("Character file", player ? esc(`${classTitle()} · Level ${player.level}`) : "")}
                ${row("This character as a file", button("exportSave", "Export", { disabled: player ? "" : "No character" }))}
                ${row("A character file (as a new character)", `<input type="file" name="importFile" accept=".json,application/json" hidden>${button("importSave", "Import…")}`)}
                ${head("Snapshots", "kept in this browser")}
                ${row("Name", `${input("snapName", "", "dvp-wide", "text")}${button("snapTake", "Take", { disabled: player ? "" : "No character" })}`)}
                ${snaps.length ? `<table class="dvp-table dvp-snaps">${snaps.map(snap => `<tr><td><b>${esc(snap.name)}</b><br><i class="dvp-muted">${esc(snap.record.label)} · ${esc(GAME_MODES[snap.mode]?.name || snap.mode)} · ${esc(new Date(snap.at).toLocaleString())}</i></td>
                    <td>${button(`snapRestore:${snap.id}`, "Restore")}${button(`snapDelete:${snap.id}`, "Delete")}</td></tr>`).join("")}</table>` : `<p class="dvp-muted">No snapshots yet.</p>`}
                ${head("Wipe one system", "this character, back to a new character's")}
                ${row("System", `${select("wipe", Object.keys(WIPES).map(key => [key, WIPES[key][0]]), "", "dvp-wide")}${button("wipe", "Wipe", { disabled: !player ? "No character" : inTown() ? "" : townOnly })}`)}`
        }
    };
    actions.exportSave = () => { downloadJson(`gravewake-${player.classKey}-L${player.level}-${new Date().toISOString().slice(0, 10)}.json`, saveRecord()); say("Exported.") };
    actions.importSave = () => field("importFile").click();
    async function importFile(file) {
        try {
            const data = JSON.parse(await file.text()), state = data?.state || (data?.player ? data : null);
            if (!state?.player) return say("That file holds no character (a game backup is imported from the Load Game window).");
            loadRecord({ state, label: data.label || "Imported character" }, null, "The imported character")
        } catch (error) { say(`That file could not be read: ${error.message}`) }
    }
    actions.snapTake = () => {
        flushAutosave();
        const snaps = readSnaps(), name = value("snapName").trim() || `Snapshot ${snaps.length + 1}`;
        snaps.unshift({ id: `${Date.now()}`, name, at: Date.now(), mode: gameMode, record: saveRecord() });
        if (!writeStore(SNAPS, snaps)) return say("Browser storage is full: delete a snapshot first.");
        say(`Snapshot "${name}" taken.`);
        renderSection()
    };
    actions.snapRestore = (event, id) => {
        const snap = readSnaps().find(entry => entry.id === id);
        if (!snap) return;
        if (!confirmed(event.target, `restore${id}`)) return say(`Click again: ${snap.record.label} goes back to "${snap.name}".`);
        loadRecord(clone(snap.record), snap.record.saveId, `"${snap.name}"`, snap.mode)
    };
    actions.snapDelete = (event, id) => {
        if (!confirmed(event.target, `delete${id}`)) return say("Click again to delete the snapshot.");
        writeStore(SNAPS, readSnaps().filter(entry => entry.id !== id));
        renderSection()
    };
    actions.wipe = event => {
        const key = value("wipe"), [label, how] = WIPES[key];
        if (!inTown()) return;
        if (!confirmed(event.target, `wipe${key}`)) return say(`Click again to wipe: ${label}.`);
        const fresh = createDefaultPlayer(player.classKey, player.skill);
        if (typeof how === "function") how(player, fresh); else how.forEach(part => player[part] = clone(fresh[part] ?? null));
        if (key === "campaign") enemy = null;
        changed(`Wiped: ${label}.`)
    };

    // ----- Sim: build a tools/sim.js command (nothing runs here) -----
    const sim = { classKey: "", skillKey: "", compare: false, seed: 1, runs: 4, hours: "", profile: "average", style: "balanced", maps: "", quit: "", infinite: "", noCi: false, brilliance: "",
        army: "", respec: false, noBench: false, json: false, power: false, deathSeconds: "", lostMapSeconds: "", react: "", paths: false, pathHours: "", onlyPath: "", snap: "", patch: "" };
    const POWER_PATCH = "for (const z of Object.values(zones)) z.deathXpLoss = 0";
    const quote = text => `"${String(text).replace(/(["\\])/g, "\\$1")}"`;
    function simCommand() {
        const s = sim, parts = ["node tools/sim.js"], flag = (name, val) => { if (val !== "" && val !== null && val !== undefined) parts.push(`--${name} ${val}`) };
        if (s.classKey) parts.push(s.classKey);
        if (s.classKey && s.skillKey) parts.push(s.skillKey);
        if (s.compare) { parts.push("--compare"); flag("runs", s.runs > 1 ? s.runs : "") }
        flag("seed", s.seed !== 1 ? s.seed : "");
        flag("hours", s.hours);
        if (s.profile !== "average") flag("profile", s.profile);
        if (s.style !== "balanced") flag("style", s.style);
        flag("react", s.react);
        flag("army", s.army);
        flag("death-seconds", s.deathSeconds);
        if (s.respec) parts.push("--respec");
        if (s.noBench) parts.push("--no-bench");
        if (s.noCi) parts.push("--no-ci");
        flag("maps", s.maps);
        if (s.maps) { flag("quit", s.quit); flag("infinite-hours", s.infinite); flag("brilliance", s.brilliance); flag("lost-map-seconds", s.lostMapSeconds) }
        if (s.paths) { parts.push("--paths"); flag("path-hours", s.pathHours); flag("only-path", s.onlyPath) }
        flag("snap", s.snap ? quote(s.snap) : "");
        const patches = [s.power ? POWER_PATCH : "", s.patch.trim()].filter(Boolean);
        if (patches.length) flag("patch", quote(patches.join("; ")));
        if (s.json) parts.push("--json");
        return parts.join(" ")
    }
    sections.sim = {
        title: "Sim", hint: "build a command",
        render() {
            const s = sim, check = (name, label, tip) => `<label class="dvp-toggle" data-tip="${esc(tip)}"><input type="checkbox" name="sim-${name}"${s[name] ? " checked" : ""}> ${label}</label>`,
                txt = (name, placeholder = "", cls = "dvp-short") => `<input type="text" name="sim-${name}" value="${esc(s[name])}" placeholder="${esc(placeholder)}" class="${cls}">`,
                paths = s.classKey ? (brilliancePaths[s.classKey] || []).map(path => [path.key, path.title]) : Object.values(brilliancePaths).flat().map(path => [path.key, path.title]);
            return `${head("Command", "run it from the game folder (the one holding index.html)")}
                <pre class="dvp-command" data-live="command">${esc(simCommand())}</pre>
                <div class="dvp-actions">${button("simCopy", "Copy", { cls: "primary" })}${button("simReset", "Reset")}</div>
                ${head("Who")}
                ${row("Class", select("sim-classKey", [["", "Every class"], ...Object.keys(classes).map(key => [key, classes[key].name])], s.classKey))}
                ${row("Skill", select("sim-skillKey", [["", s.classKey ? "Starter skill (or every skill with Compare)" : "Each class's starter skill"], ...(s.classKey ? classSkills(s.classKey).map(key => [key, skills[key].name]) : [])], s.skillKey))}
                <div class="dvp-grid2">
                    ${check("compare", "Compare (one line per skill)", "--compare: every skill of the class (or every class), one line each")}
                    ${row("Seeds per line", txt("runs", "1"), "--runs: averages this many seeds per line in Compare")}
                    ${row("Seed", txt("seed", "1"), "--seed: same seed, same result")}
                    ${row("Give up after (h)", txt("hours", "300"), "--hours: game hours before a run gives up")}
                </div>
                ${head("Bot")}
                <div class="dvp-grid2">
                    ${row("Profile", select("sim-profile", ["undergeared", "nouniques", "average", "overgeared"].map(p => [p, p]), s.profile, "dvp-mid"), "--profile")}
                    ${row("Style", select("sim-style", ["offence", "balanced", "defence"].map(p => [p, p]), s.style, "dvp-mid"), "--style")}
                    ${row("React", txt("react", "0"), "--react: defence weight added per death")}
                    ${row("Army", txt("army", "skeletons:max", "dvp-mid"), "--army type[:element]:count, for Raise Army")}
                    ${row("Death (s)", txt("deathSeconds", "5"), "--death-seconds: game time a death costs")}
                    ${check("power", "Power: no death XP loss", "Adds --patch zeroing every zone's death XP loss (judge power apart from deaths)")}
                    ${check("respec", "Respec at 20 and 35", "--respec")}
                    ${check("noBench", "No Crafting Bench", "--no-bench")}
                    ${check("noCi", "Never Chaos Inoculation", "--no-ci")}
                    ${check("json", "JSON output", "--json: one line of JSON per run")}
                </div>
                ${head("Endgame")}
                <div class="dvp-grid2">
                    ${row("Maps (h)", txt("maps", "off"), "--maps: hours of Labyrinth after level 50")}
                    ${row("Quit after lost", txt("quit", "off"), "--quit: end after this many lost maps in a row (with --maps)")}
                    ${row("Infinite (h)", txt("infinite", "off"), "--infinite-hours: end this long after the Tier 10 boss falls (with --maps)")}
                    ${row("Lost map (s)", txt("lostMapSeconds", "60"), "--lost-map-seconds (with --maps)")}
                    ${row("Brilliance Path", select("sim-brilliance", [["", "Bot's choice"], ...paths], s.brilliance, "dvp-mid"), "--brilliance (with --maps)")}
                    ${check("paths", "Brilliance Paths test", "--paths: copies the level 50 run once per Path build")}
                    ${row("Path hours", txt("pathHours", "1"), "--path-hours (with --paths)")}
                    ${row("Only Path", select("sim-onlyPath", [["", "Every Path"], ...paths], s.onlyPath, "dvp-mid"), "--only-path (with --paths)")}
                </div>
                ${head("Extra")}
                ${row("Snapshots to", txt("snap", "folder", "dvp-wide"), "--snap: saves the character at levels 10-50 to this folder")}
                ${row("Patch", txt("patch", "zones.wastes.damage = 120", "dvp-wide"), "--patch: JavaScript run against the game first")}`
        },
        change(name, target) {
            if (!name.startsWith("sim-")) return false;
            const key = name.slice(4);
            sim[key] = target.type === "checkbox" ? target.checked : target.value.trim();
            if (key === "classKey") { sim.skillKey = ""; if (!(brilliancePaths[sim.classKey] || []).some(path => path.key === sim.brilliance)) sim.brilliance = ""; return true }
            const box = panel.querySelector('[data-live="command"]');
            if (box) box.textContent = simCommand();
            return false
        }
    };
    actions.simCopy = async () => {
        const text = simCommand();
        try { await navigator.clipboard.writeText(text); say("Command copied.") }
        catch { const range = document.createRange(); range.selectNodeContents(panel.querySelector(".dvp-command")); getSelection().removeAllRanges(); getSelection().addRange(range); say("Selected: press Ctrl+C.") }
    };
    actions.simReset = () => { Object.assign(sim, { classKey: "", skillKey: "", compare: false, seed: 1, runs: 4, hours: "", profile: "average", style: "balanced", maps: "", quit: "", infinite: "", noCi: false, brilliance: "", army: "", respec: false, noBench: false, json: false, power: false, deathSeconds: "", lostMapSeconds: "", react: "", paths: false, pathHours: "", onlyPath: "", snap: "", patch: "" }); renderSection() };

    // ===== The window =====
    const style = document.createElement("style");
    style.textContent = `
#${ID} { position: fixed; z-index: 68; width: 900px; max-width: calc(100 * var(--vw, 1vw) - 16px); display: grid; grid-template-rows: auto 1fr auto;
  background: rgba(31, 28, 25, 0.97); border: 1px solid #3a332b; outline: 1px solid rgba(200, 169, 106, 0.35); outline-offset: -4px; border-radius: 4px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.7); color: #cfc6b8; font: 400 0.92rem/1.4 Georgia, serif }
#${ID}[hidden] { display: none }
#${ID} .dvp-head { position: relative; padding: 10px 56px 7px; text-align: center; border-bottom: 1px solid rgba(200, 169, 106, 0.28); cursor: var(--cur-grab); user-select: none }
#${ID} .dvp-head h2 { margin: 0; font: 400 1.4rem "IM Fell English SC", Georgia, serif; color: #f4efe4 }
#${ID} .dvp-head p { margin: 0; font: 400 0.95rem "IM Fell English SC", Georgia, serif; color: #cfc6b8 }
#${ID} .dvp-x { position: absolute; top: 12px; right: 12px; width: 26px; height: 26px; padding: 0; border: 0; background: none; box-shadow: none; color: rgba(232, 216, 186, 0.58); font: 1.1rem/1 Georgia, serif; transition: color 0.15s }
#${ID} .dvp-x:hover:not(:disabled) { border: 0; box-shadow: none; color: #ffe7b0 }
#${ID} .dvp-body { display: grid; grid-template-columns: 168px 1fr; min-height: 0 }
#${ID} nav { padding: 8px 0; border-right: 1px solid rgba(200, 169, 106, 0.22); overflow-y: auto }
#${ID} nav button { display: block; width: 100%; margin: 0 0 1px; padding: 5px 14px; border: 0; border-left: 2px solid transparent; border-radius: 0; background: none; box-shadow: none; text-align: left;
  color: #8d8478; font: 400 1.05rem "IM Fell English SC", Georgia, serif; letter-spacing: 0; transition: border-color 0.15s, color 0.15s }
#${ID} nav button:hover:not(:disabled) { border-color: transparent; border-left-color: rgba(200, 169, 106, 0.45); box-shadow: none; color: #cfc6b8 }
#${ID} nav button.on, #${ID} nav button.on:hover:not(:disabled) { border-left-color: var(--gold); color: #f4efe4; background: linear-gradient(90deg, rgba(226, 173, 71, 0.1), transparent) }
#${ID} nav small { display: block; font: 400 0.75rem Georgia, serif; color: #6f675d }
#${ID} .dvp-pane { padding: 2px 18px 14px; overflow-y: auto; min-width: 0 }
#${ID} h3 { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin: 12px 0 6px; padding-bottom: 3px; border-bottom: 1px solid rgba(200, 169, 106, 0.3);
  font: 400 1.08rem "IM Fell English SC", Georgia, serif; color: #e3c27e }
#${ID} h3 span { font: 400 0.82rem Georgia, serif; color: #8d8478; text-align: right }
#${ID} h4 { margin: 10px 0 3px; font: 400 1rem "IM Fell English SC", Georgia, serif; color: #c9a06e }
#${ID} p { margin: 3px 0 }
#${ID} .dvp-muted, #${ID} i.dvp-muted { color: #8d8478; font-style: normal }
#${ID} .dvp-row { display: flex; align-items: center; gap: 6px; margin: 4px 0 }
#${ID} .dvp-row > label { flex: 1; min-width: 0; color: #b9ab95 }
#${ID} input:is([type="number"], [type="text"], [type="search"]) { width: 130px; flex: none; padding: 3px 7px; border: 1px solid #3a332b; border-radius: 3px; background: #161310; color: #ece6da; font: 400 0.92rem Georgia, serif }
#${ID} select { width: 240px; flex: none; padding: 3px 6px; border: 1px solid var(--plate-edge); border-radius: 4px; background: #2a2724; color: #d4c3a2; font: 400 0.9rem Georgia, serif }
#${ID} .dvp-pane :is(input, select).dvp-short { width: 64px } #${ID} .dvp-pane :is(input, select).dvp-mid { width: 128px } #${ID} .dvp-pane :is(input, select).dvp-wide { width: 300px }
#${ID} .dvp-row button, #${ID} .dvp-actions button, #${ID} .dvp-snaps button { padding: 3px 11px; font-size: 0.88rem; white-space: nowrap }
#${ID} .dvp-actions { display: flex; gap: 8px; margin: 8px 0 }
#${ID} .dvp-actions button.primary { padding: 4px 20px }
#${ID} .dvp-toggle { display: flex; align-items: center; gap: 7px; margin: 3px 0; color: #cfc6b8; cursor: var(--cur-point) }
#${ID} h3 .dvp-toggle { margin: 0; font: inherit; color: inherit }
#${ID} .dvp-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px }
#${ID} .dvp-motes { display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px; margin: 6px 0 }
#${ID} .dvp-mote { display: grid; grid-template-columns: 28px 1fr; gap: 3px; align-items: center; padding: 2px 4px; border: 1px solid #2c2620; background: #161310 }
#${ID} .dvp-mote img { width: 28px; height: 28px } #${ID} .dvp-mote input { width: 100%; border: 0; padding: 2px 3px }
#${ID} .dvp-dl { display: grid; grid-template-columns: auto 1fr; gap: 1px 12px; margin: 4px 0 } #${ID} .dvp-dl dt { color: #b9ab95 } #${ID} .dvp-dl dd { margin: 0; text-align: right; color: #ece6da }
#${ID} .dvp-dl3 { grid-template-columns: auto 1fr auto 1fr auto 1fr }
#${ID} .dvp-gear { margin: 0; padding: 0; list-style: none }
#${ID} .dvp-gear li { display: grid; grid-template-columns: 92px 1fr auto; gap: 8px; padding: 1px 2px; cursor: var(--cur-help) }
#${ID} .dvp-gear li:hover { background: rgba(201, 160, 110, 0.12) } #${ID} .dvp-gear span, #${ID} .dvp-gear i { color: #8d8478; font-style: normal } #${ID} .dvp-gear b { font-weight: 400 }
#${ID} .dvp-table { width: 100%; border-collapse: collapse; font-size: 0.88rem } #${ID} .dvp-table th { text-align: right; font: 400 0.9rem "IM Fell English SC", Georgia, serif; color: #c9a06e }
#${ID} .dvp-table td { padding: 1px 4px; text-align: right; border-bottom: 1px solid rgba(200, 169, 106, 0.08) } #${ID} .dvp-table :is(td, th):first-child { text-align: left }
#${ID} .dvp-snaps td { padding: 4px } #${ID} .dvp-snaps td:last-child { white-space: nowrap } #${ID} .dvp-snaps button + button { margin-left: 6px }
#${ID} .dvp-stats td:first-child { font-family: Consolas, monospace; font-size: 0.82rem; color: #b9ab95 }
#${ID} .dvp-hits { max-height: 230px; overflow-y: auto; margin: 0; padding: 0; list-style: none; font-size: 0.86rem }
#${ID} .dvp-hits li { display: grid; grid-template-columns: 46px 220px 1fr; gap: 8px; padding: 1px 2px; border-bottom: 1px solid rgba(200, 169, 106, 0.06) }
#${ID} .dvp-hits i { color: #6f675d; font-style: normal } #${ID} .dvp-hits b { font-weight: 400; color: #ece6da } #${ID} .dvp-hits li.out b { color: #e3c27e } #${ID} .dvp-hits em { font-style: normal }
#${ID} .dvp-forge { display: grid; grid-template-columns: 1fr 330px; gap: 16px } #${ID} .dvp-forge .dvp-row select { width: 250px }
#${ID} .dvp-mod { display: flex; gap: 5px; margin: 4px 0 } #${ID} .dvp-pane .dvp-mod select.dvp-wide { flex: 1; width: 0; min-width: 0 }
#${ID} .dvp-preview { padding-top: 12px } #${ID} .dvp-card { position: static; display: block; max-width: none; pointer-events: auto }
#${ID} .dvp-command { margin: 4px 0; padding: 8px 10px; border: 1px solid #3a332b; background: #12100e; color: #ece6da; font: 0.88rem/1.4 Consolas, monospace; white-space: pre-wrap; word-break: break-all; user-select: all }
#${ID} .dvp-foot { display: flex; justify-content: space-between; gap: 12px; padding: 6px 16px; border-top: 1px solid rgba(200, 169, 106, 0.22); color: #8d8478; font-size: 0.82rem }
#${ID} .dvp-status { color: #e3c27e }
#${ID} button[data-armed], #${ID} button[data-armed]:hover:not(:disabled) { border-color: #d44a4a; color: #ffb3a8; box-shadow: inset 0 0 0 1px rgba(212, 74, 74, 0.5), 0 0 10px rgba(212, 74, 74, 0.35) }
#${ID}Card { z-index: 69; pointer-events: none }`;
    document.head.append(style);

    const panel = document.createElement("section");
    panel.id = ID;
    panel.hidden = true;
    panel.setAttribute("aria-label", "Dev Panel");
    panel.innerHTML = `<div class="dvp-head"><h2>Dev Panel</h2><p class="dvp-who"></p><button type="button" class="dvp-x" data-act="close" aria-label="Close" data-tip="Close (Ctrl+Shift+D)">✕</button></div>
        <div class="dvp-body"><nav>${Object.entries(sections).map(([key, s]) => `<button type="button" data-section="${key}">${s.title}<small>${s.hint}</small></button>`).join("")}</nav><div class="dvp-pane"></div></div>
        <div class="dvp-foot"><span class="dvp-status"></span><span>Ctrl+Shift+D · drag by the title</span></div>`;
    const card = Object.assign(document.createElement("div"), { id: `${ID}Card`, className: "item-tooltip", hidden: true });
    document.body.append(panel, card);
    const pane = panel.querySelector(".dvp-pane");

    function renderSection() {
        if (panel.hidden) return;
        if (!sections[section]) section = "character";
        panel.querySelector(".dvp-who").textContent = player ? `${classTitle()} · Level ${player.level} · ${GAME_MODES[gameMode]?.name || gameMode}` : "No character loaded";
        panel.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.section === section));
        const top = pane.scrollTop;
        pane.innerHTML = sections[section].render();
        pane.scrollTop = top
    }
    // Size and place: below the Hero Bar (it collides like a screen edge), as tall as fits up to 780px.
    function place(x = prefs.x, y = prefs.y) {
        if (panel.hidden) return;
        const left = x ?? Math.max(0, (viewW() - panel.offsetWidth) / 2), top = y ?? 0;
        placeFloating(panel, left, top);
        panel.style.height = `${Math.min(780, Math.max(320, viewH() - parseFloat(panel.style.top) - 8))}px`
    }
    let liveTimer = 0;
    function toggle(open = panel.hidden) {
        panel.hidden = !open;
        prefs.open = open;
        savePrefs();
        clearInterval(liveTimer);
        card.hidden = true;
        if (!open) return;
        renderSection();
        place();
        liveTimer = setInterval(() => { if (sections[section].live && player && !document.hidden) sections[section].live() }, 1000)
    }
    dragByHandle(panel.querySelector(".dvp-head"), panel, () => true, (x, y) => { prefs.x = x; prefs.y = y; place(x, y) }, savePrefs);
    onHeroBarMove(() => place());

    panel.addEventListener("click", event => {
        const nav = event.target.closest("[data-section]");
        if (nav) { section = prefs.section = nav.dataset.section; savePrefs(); card.hidden = true; return renderSection() }
        const target = event.target.closest("[data-act]");
        if (!target || target.disabled) return;
        const [act, arg] = target.dataset.act.split(":");
        if (act === "close") return toggle(false);
        try { actions[act]?.({ target }, arg) } catch (error) { console.error(`Dev Panel: ${act} failed.`, error); say(`${act} failed: ${error.message} (details in the Console).`) }
    });
    // A changed field: the section may redraw (forge preview, picks), else it keeps its value until a button reads it.
    panel.addEventListener("change", event => {
        const target = event.target;
        if (target.name === "importFile") { if (target.files[0]) importFile(target.files[0]); target.value = ""; return }
        if (sections[section].change?.(target.name, target)) renderSection()
    });
    panel.addEventListener("input", event => { if (["statFilter"].includes(event.target.name) || event.target.name?.startsWith("sim-")) sections[section].change?.(event.target.name, event.target) });
    // Dev Characters: the game's item card for the generated gear, in a hover card of our own.
    panel.addEventListener("mouseover", event => {
        const rowEl = event.target.closest("[data-gen-item]");
        if (!rowEl || !gen.result) return;
        card.innerHTML = sandboxed(gen.result.state, () => readOnlyCard(getItem(Number(rowEl.dataset.genItem))));
        card.hidden = false;
        const r = layoutRect(rowEl), pr = layoutRect(panel);
        card.style.left = `${pr.left > card.offsetWidth + 12 ? pr.left - card.offsetWidth - 8 : Math.min(viewW() - card.offsetWidth - 4, pr.right + 8)}px`;
        card.style.top = `${Math.max(4, Math.min(r.top, viewH() - card.offsetHeight - 4))}px`
    });
    panel.addEventListener("mouseout", event => { if (event.target.closest("[data-gen-item]") && !event.relatedTarget?.closest?.("[data-gen-item]")) card.hidden = true });

    addEventListener("keydown", event => {
        if (event.ctrlKey && event.shiftKey && !event.altKey && event.code === "KeyD") { event.preventDefault(); event.stopPropagation(); toggle() }
    }, true);
    // Keys typed into the panel's fields never reach the game's hotkeys.
    panel.addEventListener("keydown", event => { if (event.target.closest("input, select, textarea") && !(event.ctrlKey && event.shiftKey && event.code === "KeyD")) event.stopPropagation() });
    if (prefs.open) toggle(true);
})();
