// ----- Killing Blow Summary (2026-11-22) -----
// Every monster hit (and every evaded or blocked one) is noted for a few seconds: what it was before your
// defences, what each defence took off, and what got through. On death the hits that killed you are summed
// into player.deathRecap (small, saved, so an idle death still shows after a reload) and shown in a window
// that floats over the whole page. It is only dismissed by its ✕ or Dismiss; while it is open, each new
// death refreshes it in place. Auto-Resume carries on underneath.
const RECAP_WINDOW = 10, // combat seconds of hits kept
    RECAP_VERSION = 1,
    RECAP_TYPES = ["physical", "fire", "cold", "lightning", "chaos"],
    RECAP_INFO = "This is the death summary panel. View what killed you, and plan for the future. The left column is the damage you took - each type, its share, and how much you mitigated. The right column is the attacker that killed you - the damage they dealt, what buffs they had, and the debuffs you applied to them.";
let recapHits = [], recapAttackers = new Map(), recapNextId = 1, recapPick = 0;

// ---- Recording (performEnemyAttack) ----
// How one part of a hit (`pre` damage of `type`) was cut down to `pre * mult`, as { defence: amount }.
// Each defence takes its bite from what the one before it left, in the order getHitMultiplier applies them;
// whatever else getHitMultiplier took (damage reduction, Fortify, Brilliance) is "Less Damage taken".
function recapMitigation(type, pre, mult, ignoreArmour = false, unevadable = false) {
    const out = {}, armour = ignoreArmour ? 0 : getArmour();
    let left = pre;
    const take = (label, factor) => { const cut = left * (1 - factor); if (Math.abs(cut) >= .5) out[label] = (out[label] || 0) + cut; left -= cut };
    if (type === "chaos" && hasChaosInoculation()) { take("Chaos Inoculation", 0); return out }
    if (type === "physical") {
        const hit = Math.max(Math.min(1, pre), pre + getGearStats().physTaken);
        take("Physical Damage taken from Hits", pre > 0 ? hit / pre : 1);
        const armourPart = armourAndItemPhysReduction(armour, hit);
        take("Armour", 1 - armourPart);
        take("Less Physical Damage taken", armourPart < 1 ? (1 - physicalArmourReduction(armour, hit)) / (1 - armourPart) : 1);
        take("Endurance Charges", 1 - ENDURANCE_PHYS_REDUCTION / 100 * enduranceCharges())
    } else {
        const res = getResistances(player.zone).effective[type];
        take(`${damageTypeNames[type]} Resistance (${res}%)`, 1 - res / 100);
        const vsElemental = getPassiveStats().armourVsElemental;
        if (type !== "chaos" && vsElemental > 0) take("Armour", 1 - armourReduction(armour, pre) * vsElemental);
        if (type === "chaos" && uniqueStat("chaosTaken")) take("Increased Chaos Damage taken", 1 + uniqueStat("chaosTaken"))
    }
    if (!unevadable) take("Graze", 1 - grazeLess());
    take("Absorb", 1 - absorbLess());
    if (usingArmy() && (1 - getDamageReduction()) * brillianceHitTaken() * fortifyTaken() * armyGuardTaken() > HIT_TAKEN_FLOOR) take("Army Guard", armyGuardTaken());
    const rest = left - pre * mult;
    if (Math.abs(rest) >= .5) out["Less Damage taken"] = (out["Less Damage taken"] || 0) + rest;
    return out
}

function recapAttackerId(foe) {
    foe.recapId ||= recapNextId++;
    recapAttackers.set(foe.recapId, recapAttackerSnapshot(foe));
    return foe.recapId
}

// A hit that never landed: its usual size, all of it kept off by Evasion or Block.
function recordAvoidedHit(kind) {
    if (!enemy) return;
    const type = enemy.damageType || "physical", pre = Math.max(1, Math.round(enemy.damage * enemyDamageDealtMultiplier()));
    pushRecapHit({ t: player.lifetime.combatSeconds, a: recapAttackerId(enemy), avoid: kind, types: { [type]: { pre, taken: 0, es: 0, mana: 0, mit: { [kind === "evade" ? "Evaded" : "Blocked"]: pre } } } })
}

// parts: [{ type, pre, mult, ignoreArmour }], every part of the hit before ES; landed: what the hit took from
// Mana, Energy Shield and Life together (after Laak's Armoured and Unflinching); deferred: the part Unflinching
// moved to later (shown as "Unflinching (deferred)", not as mitigation); chaosSkipsEs: Chaos went past ES.
function recordLandedHit(parts, { landed, shielded, drained, critical, deferred = 0, chaosSkipsEs }) {
    if (!enemy || !parts.length) return;
    const types = {}, sum = parts.reduce((total, part) => total + part.pre * part.mult, 0),
        scale = sum > 0 ? landed / sum : 0;
    parts.forEach(part => {
        const entry = types[part.type] ||= { pre: 0, taken: 0, es: 0, mana: 0, mit: {} },
            taken = part.pre * part.mult * scale;
        entry.pre += part.pre;
        entry.taken += taken;
        Object.entries(recapMitigation(part.type, part.pre, part.mult, part.ignoreArmour, part.unevadable)).forEach(([label, amount]) => entry.mit[label] = (entry.mit[label] || 0) + amount);
        // Laak's Armoured stacks and Unflinching cut the whole hit after the types were added up.
        const label = deferred > 0 ? "Unflinching (deferred)" : "Less Damage taken";
        if (part.pre * part.mult - taken >= .5) entry.mit[label] = (entry.mit[label] || 0) + part.pre * part.mult - taken
    });
    // Mind over Matter and Energy Shield soak part of what got through: spread over the types they took it from.
    // With skip, Chaos only counts for the share of it that reaches Energy Shield (1 - CHAOS_ES_BYPASS).
    const share = (amount, key, skip) => {
        const weight = type => skip && type === "chaos" ? 1 - CHAOS_ES_BYPASS : 1,
            pool = Object.entries(types).filter(([type]) => weight(type) > 0), base = pool.reduce((total, [type, entry]) => total + entry.taken * weight(type), 0);
        if (amount > 0 && base > 0) pool.forEach(([type, entry]) => entry[key] += amount * entry.taken * weight(type) / base)
    };
    share(drained, "mana", false);
    share(shielded, "es", chaosSkipsEs);
    pushRecapHit({ t: player.lifetime.combatSeconds, a: recapAttackerId(enemy), crit: critical || undefined, types })
}

// Unflinching's deferred damage that killed you: noted as its own attacker, "Unflinching (deferred)", so the summary
// names it as the killing blow (no defence applies to it).
const RECAP_UNFLINCHING_ID = "unflinching";
function recordDeferredLoss(lost) {
    recapAttackers.set(RECAP_UNFLINCHING_ID, { name: "Unflinching (deferred)", base: "", rarity: "normal", level: player.level,
        buffs: [{ g: "power", name: "Deferred damage", text: `Damage from earlier Hits above ${Math.round(getPassiveStats().unflinching * 100)}% of your maximum Life, taken over ${UNFLINCHING_SECONDS} seconds. No defence applies to it.` }], debuffs: [] });
    pushRecapHit({ t: player.lifetime.combatSeconds, a: RECAP_UNFLINCHING_ID, types: { physical: { pre: lost, taken: lost, es: 0, mana: 0, mit: {} } } })
}

function pushRecapHit(hit) {
    recapHits.push(hit);
    const since = hit.t - RECAP_WINDOW;
    if (recapHits[0].t < since) recapHits = recapHits.filter(old => old.t >= since)
}

// A fresh trip out forgets the hits of the last one.
function clearRecapHits() { recapHits = []; recapAttackers.clear() }

// ---- What the attacker had on it ----
const RECAP_GLYPH = {
    physical: "M7 14V8.5a1.5 1.5 0 0 1 3 0V7a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v1.5a1.5 1.5 0 0 1 3 0V15c0 4-2.5 6-6 6s-6-2-6-5.5L5.5 13a1.4 1.4 0 0 1 2-1.8",
    fire: "M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2.5-5 .3 2 1 3 2 3.5C11 9 11 6 12 3zM12 21a2.2 2.2 0 0 1-2.2-2.2c0-1.4 1.2-2 2.2-3.8 1 1.8 2.2 2.4 2.2 3.8A2.2 2.2 0 0 1 12 21z",
    cold: "M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5",
    lightning: "M13.5 2 5 13.5h6L9.5 22 19 10h-6.2z",
    chaos: "M12 12.5a1.2 1.2 0 1 1 1.4-1.2c0 2-2.2 3-3.8 2.2-2.2-1.2-2-4.4.2-5.4 3-1.4 6.2.8 6 4-.2 4-4.6 5.8-8 4C3.5 14 4 8.3 7.6 6.3 12 4 17.5 6 18.6 10.6",
    power: "M4 20 12 4l8 16zM8.5 13h7",
    damage: "M5 19 19 5M14 5h5v5M5 14l5 5",
    life: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
    speed: "M4 7h10M2 12h12M5 17h9M14 5l6 7-6 7",
    crit: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 2v4M12 18v4M2 12h4M18 12h4",
    guard: "M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z",
    regen: "M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4",
    leech: "M12 3c3 5 6 8 6 11.5a6 6 0 0 1-12 0C6 11 9 8 12 3z",
    stop: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM6.5 6.5l11 11",
    wound: "M6 18 18 6M9 18l9-9M6 15l9-9"
};
const RECAP_MOD_LOOK = { hulking: ["life", ""], brutal: ["damage", ""], hasty: ["speed", ""], deadeye: ["crit", ""], armoured: ["guard", ""], regenerating: ["regen", ""], vampiric: ["leech", "fire"], fireborn: ["fire", "fire"], frostborn: ["cold", "cold"], stormborn: ["lightning", "lightning"] };

function recapAttackerSnapshot(foe) {
    const run = foe.mapEnemy ? player.mapRun : null, buffs = [], debuffs = [];
    if (run) buffs.push({ g: "power", name: "Monster Power", text: `+${mapRunPowerPercent(run).toLocaleString()}% Life, +${mapRunPowerPercent(run, "damage").toLocaleString()}% Damage, from the map's tier, modifiers, Ruin and Tomes.` });
    else {
        const zone = zones[foe.zoneKey] || {}, torment = tormentMonsterPower(foe.level),
            life = Math.round(((zone.packLife || 1) * torment - 1) * 100), damage = Math.round(((zone.packDamage || 1) * torment - 1) * 100);
        if (life > 0 || damage > 0) buffs.push({ g: "power", name: "Monster Power", text: `+${life}% Life, +${damage}% Damage, from ${torment > 1 ? "Tormented mode" : "the zone"}.` })
    }
    if (foe.boss) buffs.push({ g: "power", name: "Boss", text: "A boss: far more Life and Damage than its pack kin." });
    (foe.mods || []).forEach(key => { const def = monsterModDefs[key], look = RECAP_MOD_LOOK[key] || ["power", ""]; if (def) buffs.push({ g: look[0], c: look[1], r: foe.rarity === "Rare" ? "rare" : "magic", name: def.name, text: def.text }) });
    if (run) (run.mods || []).filter(mod => ["monsterCrit", "monsterElemental", "monsterRegen"].includes(mod.key)).forEach(mod => {
        const def = mapModDefs[mod.key];
        buffs.push({ g: mod.key === "monsterCrit" ? "crit" : mod.key === "monsterRegen" ? "regen" : mod.element || "fire", c: mod.key === "monsterElemental" ? mod.element || "fire" : "", name: "Map Modifier", text: def.text(mod) })
    });
    // The debuffs you had on it, as the Combat screen lists them.
    const dots = kind => (foe.dots || []).filter(dot => dot.kind === kind),
        stacks = key => { const status = foe.status?.[key]; return status && status.remaining > 0 ? status.stacks : 0 },
        add = (key, g, c, name) => debuffs.push({ g, c, name, text: ailmentTooltip(key) || name });
    if (foe.staggered) add("stagger", "stop", "", "Staggered");
    if (stacks("freeze")) add("freeze", "cold", "cold", "Frozen");
    if (stacks("stun")) add("stun", "stop", "", "Stunned");
    if (stacks("chill")) add("chill", "cold", "cold", "Chilled");
    if (stacks("shock")) add("shock", "lightning", "lightning", "Shocked");
    if (stacks("stance")) debuffs.push({ g: "guard", c: "", name: "Stance Broken", text: `Stance broken: takes ${Math.round(STANCE_DAMAGE_TAKEN * 100)}% more damage and deals ${Math.round(STANCE_DAMAGE_DEALT * 100)}% less.` });
    if (stacks("rend")) add("rend", "wound", "", `Rend ×${stacks("rend")}`);
    if (stacks("wither")) add("wither", "chaos", "chaos", `Wither ×${stacks("wither")}`);
    [["ignite", "fire", "Burning"], ["poison", "chaos", "Poison"], ["drain", "chaos", "Drained"], ["bleed", "wound", "Bleeding"]].forEach(([kind, g, name]) => {
        const count = dots(kind).reduce((sum, dot) => sum + dotStacks(dot), 0);
        if (count) add(kind, g, g === "wound" ? "physical" : g, `${name}${count > 1 ? ` ×${count}` : ""}`)
    });
    const shockKw = aftershockKw(foe);
    if (foe.aftershocks?.length) add("aftershock", shockKw === "physical" ? "wound" : shockKw, shockKw === "physical" ? "" : shockKw, `Aftershock${foe.aftershocks.length > 1 ? ` ×${foe.aftershocks.length}` : ""}`);
    return { name: foe.name, base: foe.rarity === "Rare" ? foe.baseName || "" : "", rarity: (foe.rarity || "Normal").toLowerCase(), level: foe.level, buffs, debuffs }
}

// ---- On death (checkPlayerDeath) ----
// The hits that killed you: from the killing blow back until they add up to your Life and Energy Shield
// (no further than RECAP_WINDOW seconds), plus any evaded or blocked in that time.
function recapOnDeath() {
    try {
        const now = player.lifetime.combatSeconds, pool = getMaxHp() + getMaxEs(), landed = recapHits.filter(hit => !hit.avoid);
        if (!landed.length) return;
        let start = landed.length - 1, sum = 0;
        for (; start >= 0; start--) {
            sum += Object.values(landed[start].types).reduce((total, entry) => total + entry.taken, 0);
            if (sum >= pool) break
        }
        const from = landed[Math.max(0, start)].t, hits = recapHits.filter(hit => hit.t >= from),
            killerId = landed[landed.length - 1].a, types = {}, attackers = new Map(),
            round = n => Math.round(n);
        hits.forEach(hit => {
            const who = attackers.get(hit.a) || { ...recapAttackers.get(hit.a), hits: 0, dmg: {} };
            if (!hit.avoid) who.hits += 1;
            attackers.set(hit.a, who);
            Object.entries(hit.types).forEach(([type, entry]) => {
                const total = types[type] ||= { pre: 0, taken: 0, es: 0, mana: 0, mit: {} };
                ["pre", "taken", "es", "mana"].forEach(key => total[key] += entry[key]);
                Object.entries(entry.mit).forEach(([label, amount]) => total.mit[label] = (total.mit[label] || 0) + amount);
                if (entry.taken) who.dmg[type] = (who.dmg[type] || 0) + entry.taken
            })
        });
        // Whole numbers that still add up: rounding's leftover goes to the biggest defence.
        Object.values(types).forEach(entry => {
            ["pre", "taken", "es", "mana"].forEach(key => entry[key] = round(entry[key]));
            Object.keys(entry.mit).forEach(label => entry.mit[label] = round(entry.mit[label]));
            const labels = Object.keys(entry.mit), left = entry.pre - entry.taken - labels.reduce((s, label) => s + entry.mit[label], 0);
            if (left && labels.length) { const top = labels.reduce((a, b) => Math.abs(entry.mit[b]) > Math.abs(entry.mit[a]) ? b : a); entry.mit[top] += left }
            else if (left) entry.mit["Less Damage taken"] = left;
            labels.forEach(label => { if (!entry.mit[label]) delete entry.mit[label] })
        });
        const list = [...attackers.entries()].map(([id, who]) => ({ ...who, killer: id === killerId || undefined, dmg: Object.fromEntries(Object.entries(who.dmg).map(([type, n]) => [type, round(n)])) }))
            .sort((a, b) => (b.killer ? 1 : 0) - (a.killer ? 1 : 0) || Object.values(b.dmg).reduce((s, n) => s + n, 0) - Object.values(a.dmg).reduce((s, n) => s + n, 0)).slice(0, 4);
        player.deathRecap = {
            v: RECAP_VERSION, at: Date.now(), seconds: now - from, hits: landed.length - Math.max(0, start),
            evaded: hits.filter(hit => hit.avoid === "evade").length, blocked: hits.filter(hit => hit.avoid === "block").length,
            types, attackers: list
        };
        recapPick = 0;
        showDeathRecap()
    } catch (error) { console.warn("Killing Blow Summary failed.", error) }
    finally { clearRecapHits() }
}

// A loaded save keeps its summary only if it still has the shape this version draws.
function sanitizeDeathRecap(saved) {
    const num = n => Number.isFinite(n) ? n : 0, text = s => typeof s === "string" ? s.slice(0, 200) : "";
    if (!saved || saved.v !== RECAP_VERSION || typeof saved.types !== "object" || !Array.isArray(saved.attackers)) return undefined;
    const types = {};
    RECAP_TYPES.forEach(type => {
        const entry = saved.types[type];
        if (entry && typeof entry === "object") types[type] = { pre: num(entry.pre), taken: num(entry.taken), es: num(entry.es), mana: num(entry.mana), mit: Object.fromEntries(Object.entries(entry.mit || {}).map(([label, n]) => [text(label), num(n)])) }
    });
    const effects = list => (Array.isArray(list) ? list : []).slice(0, 20).map(fx => ({ g: RECAP_GLYPH[fx?.g] ? fx.g : "power", c: RECAP_TYPES.includes(fx?.c) ? fx.c : "", r: ["magic", "rare"].includes(fx?.r) ? fx.r : undefined, name: text(fx?.name), text: text(fx?.text) }));
    return {
        v: RECAP_VERSION, at: num(saved.at), seconds: num(saved.seconds), hits: num(saved.hits), evaded: num(saved.evaded), blocked: num(saved.blocked), types,
        attackers: saved.attackers.slice(0, 4).map(who => ({ name: text(who?.name), base: text(who?.base), rarity: ["normal", "magic", "rare", "unique"].includes(who?.rarity) ? who.rarity : "normal", level: num(who?.level), hits: num(who?.hits), killer: who?.killer ? true : undefined,
            dmg: Object.fromEntries(RECAP_TYPES.filter(type => num(who?.dmg?.[type]) > 0).map(type => [type, num(who.dmg[type])])), buffs: effects(who?.buffs), debuffs: effects(who?.debuffs) }))
    }
}

// ---- The window ----
const recapPrefs = () => player.recapWindow ||= { x: null, y: null, pinned: false };
const recapSvg = (d, cls = "") => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ""}><path d="${d}"/></svg>`;
const recapNum = n => Math.round(n).toLocaleString();

function recapWindowElement() {
    let box = el("deathRecap");
    if (box) return box;
    box = document.createElement("section");
    box.id = "deathRecap";
    box.className = "kb-window";
    box.hidden = true;
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Killing Blow Summary");
    document.body.append(box);
    box.addEventListener("click", event => {
        if (event.target.closest("[data-kb-close]")) return dismissDeathRecap();
        if (event.target.closest("[data-kb-pin]")) { recapPrefs().pinned = !recapPrefs().pinned; requestAutosave(); return renderDeathRecap() }
        const pick = event.target.closest("[data-kb-attacker]");
        if (pick) { recapPick = Number(pick.dataset.kbAttacker) || 0; renderDeathRecap() }
    });
    dragByHandle(box, box, () => !recapPrefs().pinned, (x, y) => { Object.assign(recapPrefs(), { x, y }); placeDeathRecap() }, requestAutosave, "[data-kb-drag]");
    // The breakdown card for a damage type, drawn by this window (the shared tooltip is plain text).
    box.addEventListener("pointermove", event => recapTip(event));
    box.addEventListener("pointerleave", () => recapTip(null));
    return box
}

function showDeathRecap() {
    if (!hasRealPage()) return;
    if (!player?.deathRecap) { const open = el("deathRecap"); if (open) open.hidden = true; return }
    const box = recapWindowElement(), opening = box.hidden;
    box.hidden = false;
    renderDeathRecap();
    if (opening) placeDeathRecap()
}

function dismissDeathRecap() {
    const box = el("deathRecap");
    if (box) box.hidden = true;
    recapTip(null);
    if (player) { delete player.deathRecap; requestAutosave() }
}

// Where you last left it, kept on screen; centred the first time.
function placeDeathRecap() {
    const box = el("deathRecap");
    if (!box || box.hidden) return;
    const p = recapPrefs(), w = box.offsetWidth, h = box.offsetHeight,
        x = p.x ?? (viewW() - w) / 2, y = p.y ?? Math.max(20, (viewH() - h) / 2);
    placeFloating(box, x, y)
}
onHeroBarMove(placeDeathRecap);

function recapPie(dmg, size) {
    const parts = RECAP_TYPES.filter(type => dmg[type] > 0).map(type => [type, dmg[type]]), sum = parts.reduce((s, [, v]) => s + v, 0),
        c = size / 2, r = c - 2;
    let a = -Math.PI / 2, slices = "";
    parts.forEach(([type, v]) => {
        const b = a + v / sum * Math.PI * 2, pt = t => `${(c + r * Math.cos(t)).toFixed(2)} ${(c + r * Math.sin(t)).toFixed(2)}`;
        slices += parts.length === 1 ? `<circle cx="${c}" cy="${c}" r="${r}" class="kb-fill-${type}"/>`
            : `<path d="M${c} ${c}L${pt(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b)}Z" class="kb-fill-${type}"/>`;
        a = b
    });
    return `<svg class="kb-pie" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${slices || `<circle cx="${c}" cy="${c}" r="${r}" class="kb-pie-empty"/>`}<circle cx="${c}" cy="${c}" r="${r}" class="kb-pie-rim"/><circle cx="${c}" cy="${c}" r="${(r * .46).toFixed(1)}" class="kb-pie-hole"/><text x="${c}" y="${c + 5}" text-anchor="middle">${formatBig(sum)}</text></svg>`
}

function recapEffects(list) {
    if (!list.length) return `<p class="kb-none">None</p>`;
    return list.map(fx => `<div class="kb-fx${fx.r ? ` ${fx.r}` : ""}" data-tip="${escapeHtml(fx.text)}"><span class="kb-ico${fx.c ? ` dmg-${fx.c}` : ""}${fx.r ? ` ${fx.r}` : ""}">${recapSvg(RECAP_GLYPH[fx.g] || RECAP_GLYPH.power)}</span><div><b>${escapeHtml(fx.name)}</b><span>${escapeHtml(fx.text)}</span></div></div>`).join("")
}

function renderDeathRecap() {
    const box = el("deathRecap"), recap = player?.deathRecap;
    if (!box || box.hidden || !recap) return;
    const types = recap.types, total = RECAP_TYPES.reduce((s, type) => s + (types[type]?.taken || 0), 0),
        scale = Math.max(1, total, ...RECAP_TYPES.map(type => types[type]?.pre || 0)),
        attackers = recap.attackers, pick = attackers[recapPick] ? recapPick : 0, who = attackers[pick] || { buffs: [], debuffs: [] },
        pinned = recapPrefs().pinned, all = Object.fromEntries(RECAP_TYPES.map(type => [type, types[type]?.taken || 0])),
        seconds = recap.seconds;
    box.classList.toggle("pinned", pinned);
    recapTip(null);
    box.innerHTML = `<header class="kb-head" data-kb-drag>
        <span class="kb-ctl kb-info" data-tip="${escapeHtml(RECAP_INFO)}">i</span>
        <h2>Killing Blow Summary</h2>
        <p>Taken <b>${recapNum(total)}</b> Damage in <b>${seconds}</b> Second${seconds === 1 ? "" : "s"}</p>
        <button type="button" class="kb-ctl kb-pin${pinned ? " on" : ""}" data-kb-pin data-tip="${pinned ? "Unpin: it can be dragged again." : "Pin in place."}">${recapSvg("M9 3h6l-1 6 3 3H7l3-3zM12 12v9")}</button>
        <button type="button" class="kb-ctl kb-x" data-kb-close aria-label="Close">${recapSvg("M6 6l12 12M18 6 6 18")}</button>
      </header>
      <div class="kb-body">
        <div class="kb-col"><h3>Damage Taken</h3>${RECAP_TYPES.map(type => {
            const entry = types[type] || { pre: 0, taken: 0 }, mit = Math.max(0, entry.pre - entry.taken), fill = entry.taken / scale * 100;
            return `<div class="kb-type${entry.pre ? "" : " zero"}" data-kb-type="${type}"><span class="kb-ico dmg-${type}">${recapSvg(RECAP_GLYPH[type])}</span>
              <div><div class="kb-line"><span><b class="dmg-${type}">${recapNum(entry.taken)}</b> ${damageTypeNames[type]}</span><span>${total ? Math.round(entry.taken / total * 100) : 0}%</span></div>
              <div class="kb-bar"><i class="kb-fill-${type}" style="width:${fill.toFixed(2)}%"></i>${mit ? `<i class="kb-mit" style="left:${fill.toFixed(2)}%;width:${(mit / scale * 100).toFixed(2)}%"></i>` : ""}</div></div></div>`
        }).join("")}</div>
        <div class="kb-col"><h3>${attackers.length > 1 ? "Attackers" : "Attacker"}<span>${recap.hits} hit${recap.hits === 1 ? "" : "s"}</span></h3>
          <div class="kb-attack">${recapPie(all, 124)}<div class="kb-who-list">${attackers.map((foe, i) => `<button type="button" class="kb-who${i === pick ? " on" : ""}" data-kb-attacker="${i}"${attackers.length > 1 ? ` data-tip="Show this attacker's buffs and debuffs"` : ""}>
              <b class="${foe.rarity}">${escapeHtml(foe.name)}${foe.killer ? ` <span class="kb-killer" data-tip="Landed the killing blow">✝</span>` : ""}</b>
              <span>${foe.base ? `${escapeHtml(foe.base)} · ` : ""}Level ${foe.level} · Hits <em>${foe.hits}</em>${Object.keys(foe.dmg).length ? " · " : ""}${Object.entries(foe.dmg).map(([type, n]) => `<em class="dmg-${type}">${recapNum(n)}</em>`).join(" + ")}</span></button>`).join("")}</div></div>
          <div class="kb-effects"><div><h4>Buffs</h4>${recapEffects(who.buffs)}</div><div><h4>Debuffs</h4>${recapEffects(who.debuffs)}</div></div>
        </div>
      </div>
      <footer class="kb-foot"><button type="button" class="kb-dismiss" data-kb-close>Dismiss</button></footer>`
}

// The breakdown card: before defences, each defence's share, what got through and what Energy Shield / Mana soaked.
function recapTip(event) {
    let tip = el("kbTip");
    const row = event?.target.closest?.("[data-kb-type]"), entry = row && player?.deathRecap?.types[row.dataset.kbType];
    if (!row) { if (tip) { tip.hidden = true; tip.dataset.type = "" } return }
    if (!tip) { tip = document.createElement("div"); tip.id = "kbTip"; tip.className = "kb-tip"; tip.setAttribute("role", "tooltip"); document.body.append(tip) }
    const type = row.dataset.kbType, name = damageTypeNames[type];
    if (row.dataset.kbType !== tip.dataset.type) {
        tip.dataset.type = type;
        if (!entry?.pre) tip.innerHTML = `<h4>${name} Damage</h4><p>None taken.</p>`;
        else {
            const mit = entry.pre - entry.taken, lines = Object.entries(entry.mit).sort((a, b) => b[1] - a[1]);
            tip.innerHTML = `<h4 class="dmg-${type}">${name} Damage</h4>
              <div class="kb-row"><span>Before defences</span><b>${recapNum(entry.pre)}</b></div>
              <h5>Mitigated</h5>${lines.length ? lines.map(([label, n]) => `<div class="kb-row${n < 0 ? " worse" : ""}"><span>${escapeHtml(label)}</span><b>${n < 0 ? "+" : "−"}${recapNum(Math.abs(n))}</b></div>`).join("") : `<div class="kb-row worse"><span>Nothing</span><b>0</b></div>`}
              <div class="kb-row kb-sum"><span>Mitigated</span><b>${recapNum(mit)} (${Math.round(mit / entry.pre * 100)}%)</b></div>
              <div class="kb-row"><span>Taken</span><b>${recapNum(entry.taken)}</b></div>
              ${entry.es ? `<div class="kb-row"><span>of which Energy Shield took</span><b>${recapNum(entry.es)}</b></div>` : ""}
              ${entry.mana ? `<div class="kb-row"><span>of which Mana took</span><b>${recapNum(entry.mana)}</b></div>` : ""}`
        }
    }
    tip.hidden = false;
    const x = event.clientX / uiZoom, y = event.clientY / uiZoom, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${clamp(x + 16, 8, viewW() - w - 8)}px`;
    tip.style.top = `${y + 18 + h > viewH() - 8 ? Math.max(8, y - 12 - h) : y + 18}px`
}
