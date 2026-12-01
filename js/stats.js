// ----- Stat cache -----
// Gear and passive totals are read dozens of times per combat tick, so they're cached.
// Anything that changes equipped items, an item's mods, or passive ranks must call invalidateStats().
// (A different player object, e.g. after loading or starting a game, clears the cache automatically.)
let statCache = { owner: null, gear: null, passives: null };

// Steady estimates: your build as it usually stands in a long fight (usual charges and tolls, Fortify when your
// skill keeps it up, full Life, no passing buffs or stolen Rare mods). Est. DPS, Effective Life, Detailed Stats and
// every upgrade verdict are steady, so they agree and an item is never judged on a lucky moment; only the Character
// Panel's two headline figures are live. Inside steadily(), buffStacks reads 0 and charge counts are sustained.
let steadyEstimate = false;
function steadily(fn) {
    if (steadyEstimate) return fn();
    steadyEstimate = true;
    try { return fn() } finally { steadyEstimate = false }
}

function invalidateStats() {
    statCache.gear = null;
    statCache.passives = null
}

function ensureStatCacheOwner() {
    if (statCache.owner !== player) statCache = { owner: player, gear: null, passives: null }
}

function getGearStats() {
    ensureStatCacheOwner();
    return statCache.gear ||= Object.freeze(computeGearStats())
}

function getPassiveStats() {
    ensureStatCacheOwner();
    return statCache.passives ||= Object.freeze(computePassiveStats())
}

// A martial weapon's damage: (base damage + local flat physical) × (1 + local % increased physical).
function weaponDamage(item) {
    let flat = 0, increased = 0;
    [...item.base, ...modsWithAtan(item)].forEach(mod => {
        if (mod.key === "localPhys" || (mod.key === "damage" && mod.tier === "Base")) flat += mod.value;
        if (mod.key === "localPhysPct") increased += mod.value
    });
    // Depths weapon uniques: their own increased Physical Damage (localPhysIncreased).
    if (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localPhysIncreased) increased += uniqueEffectValue(item, "localPhysIncreased");
    return Math.round(flat * (1 + increased))
}

const isMartialWeapon = item => item?.slot === "weapon" && !isCasterItem(item);

// A weapon's own damage after its local mods, for its item card: a martial weapon's Physical damage
// (weaponDamage), a caster weapon's base Spell Damage after its local increase (localDefenceValue).
function weaponDamageLabel(item) {
    if (item?.slot !== "weapon") return "";
    // Shown per hit at its base speed (slow types hit harder), so damage × attack speed compares across types.
    if (isMartialWeapon(item)) return `${Math.round(weaponDamage(item) / weaponTypeSpeed(item))} weapon damage · ${weaponPace(item).toFixed(2)} attack speed`;
    const base = item.base.find(mod => mod.key === "spellDamage" && mod.tier === "Base");
    return base ? `${localDefenceValue(item, base)} spell damage` : ""
}

function computeGearStats() {
    const stats = { damage: 0, spellDamage: 0, spell: 0, life: 0, str: 0, dex: 0, int: 0, fire: 0, lightning: 0, cold: 0, chaos: 0, physical: 0, speed: 0, castSpeed: 0, crit: 0, regen: 0, mana: 0, manaRegen: 0, block: 0, armour: 0, energyShield: 0, evasion: 0, fireRes: 0, coldRes: 0, lightningRes: 0, chaosRes: 0, elementalRes: 0, bodyArmour: 0, physTaken: 0, physReduction: 0, attackDamage: 0, elemental: 0, attackElemental: 0, critMulti: 0, lifePct: 0, esPct: 0, armourPct: 0, evasionPct: 0, strPct: 0, dexPct: 0, intPct: 0, esRecharge: 0, chargeDuration: 0, reservationEff: 0, ...Object.fromEntries(Object.keys(chaseModDefs).flatMap(key => chaseModStats(key).map(([stat]) => [stat, 0]))), ...Object.fromEntries(Object.keys(enchantDefs).map(key => [key, 0])), ...Object.fromEntries(Object.keys(twistedChaseDefs).map(key => [key, 0])) },
        unique = {};
    // Labyrinth Depths uniques: setEffect counts while two or more are worn, and the Lodestar makes their
    // random mods stronger (depthsModBoost).
    const depthsDef = item => item?.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.depths ? uniqueDefs[item.uniqueKey] : null,
        worn = GEAR_SLOTS.map(getEquippedItem),
        depthsWorn = worn.filter(depthsDef).length,
        depthsBoost = 1 + worn.reduce((sum, item) => sum + (depthsDef(item)?.effect.depthsModBoost || 0), 0);
    const addItem = (item, slot) => {
        const martial = isMartialWeapon(item),
            boost = depthsDef(item) ? depthsBoost : 1;
        itemStatMods(item).forEach(raw => {
            // A chase mod adds each of its lines to its own gear stat (chaseModDefs[key].stats).
            if (isChaseMod(raw)) return chaseModStats(raw.key).forEach(([stat, scale], i) => { stats[stat] += (i ? raw.value2 || 0 : raw.value) * scale * boost });
            const mod = boost !== 1 && raw.tier !== "Base" ? { ...raw, value: raw.value * boost } : raw;
            // A martial weapon's own damage and its local mods are combined in weaponDamage(); its speed in weaponLocalSpeed().
            if (martial && (mod.key === "localPhys" || mod.key === "localPhysPct" || mod.key === "localSpeed" || (mod.key === "damage" && mod.tier === "Base"))) return;
            // Local defence is already in the item's base Armour / Evasion / Energy Shield (localDefenceValue).
            if (mod.key === "localDefencePct" || mod.key === "localSpellPct" || isLocalFlatMod(item, mod)) return;
            const { key, value } = modStat({ ...mod, value: localDefenceValue(item, mod, boost) });
            if (key === "allAttributes") ["str", "dex", "int"].forEach(stat => stats[stat] += value);
            else stats[key] = (stats[key] || 0) + value
        });
        if (martial) stats.damage += weaponDamage(item);
        if (slot === "armor") stats.bodyArmour = itemStatMods(item).reduce((sum, mod) => sum + (mod.key === "armour" && !isLocalFlatMod(item, mod) ? localDefenceValue(item, mod, boost) : 0), 0);
        const def = item.rarity === "Unique" && uniqueDefs[item.uniqueKey];
        // A weapon Unique's increased Attack Speed is the weapon's own (weaponLocalSpeed).
        if (def) Object.keys(def.effect).forEach(key => { if (!(martial && key === "attackSpeedIncreased")) addUniqueEffect(key, uniqueEffectValue(item, key, def)) });
        // Abyssal Eye: its lines count once the whole set is known (they read the Auras you hold).
        if (def?.auraLines) auraLineItems.push([item, def]);
        if (def?.setEffect && depthsWorn >= 2) Object.entries(def.setEffect).forEach(([key, value]) => { unique[key] = (unique[key] || 0) + value });
        // Laak's Fists: Physical Damage earned from Rare packs slain while any copy was worn.
        if (def && def.effect.rarePackPhys) unique.flatPhysAttack = (unique.flatPhysAttack || 0) + def.effect.rarePackPhys * (player.uniqueCounters[item.uniqueKey] || 0)
    };
    const mirrorsRing = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.effect.mirrorRing);
    // Energy Shield recharge: slow-downs multiply as "less" (esRechargeLess), speed-ups add up (esRechargeFaster).
    function addUniqueEffect(key, value) {
        if (key === "esRechargeSlow") {
            if (value > 0) unique.esRechargeLess = (unique.esRechargeLess ?? 1) * (1 - value);
            else unique.esRechargeFaster = (unique.esRechargeFaster || 0) - value;
            return
        }
        unique[key] = MULTIPLIER_EFFECTS.includes(key) ? (unique[key] ?? 1) * value : (unique[key] || 0) + value
    }
    const auraLineItems = [];
    GEAR_SLOTS.forEach(slot => {
        const item = getEquippedItem(slot);
        if (!item) return;
        addItem(item, slot);
        // Atan's Eye: the opposite ring's stats and effects count twice (a second Atan's Eye mirrors nothing).
        const opposite = slot === "ring" ? getEquippedItem("ring2") : slot === "ring2" ? getEquippedItem("ring") : null;
        if (mirrorsRing(item) && opposite && !mirrorsRing(opposite)) addItem(opposite, slot)
    });
    // Abyssal Eye: each rolled line works while its Aura is held (Ossuary Mantle's wearer holds no Discipline).
    // (Read from this pass's own totals: uniqueStat would ask for the stats being built.)
    const held = auraLevel() ? [player.aura, unique.secondAura ? player.aura2 : null] : [];
    auraLineItems.forEach(([item, def]) => (item.auraLines || []).forEach(line => {
        const spec = def.auraLines[line.i];
        if (spec && auras[spec.aura] && held.includes(spec.aura) && !(spec.aura === "discipline" && unique.noDiscipline)) addUniqueEffect(spec.key, line.value)
    }));
    stats.unique = Object.freeze(unique);
    // The wielded martial weapons' pace (both averaged when dual wielding): base type speed and own increased speed.
    const weapons = [getEquippedItem("weapon"), getEquippedItem("offhand")].filter(isMartialWeapon),
        average = read => weapons.length ? weapons.reduce((sum, item) => sum + read(item), 0) / weapons.length : 1;
    stats.weaponBaseSpeed = average(weaponTypeSpeed);
    stats.weaponLocalSpeed = average(item => 1 + weaponLocalSpeed(item, depthsDef(item) ? depthsBoost : 1));
    return stats
}

// A martial weapon's base attack speed (WEAPON_TYPE_SPEED); 1 for anything else.
function weaponTypeSpeed(item) {
    const speed = isMartialWeapon(item) ? WEAPON_TYPE_SPEED[item.type] : null;
    return Array.isArray(speed) ? speed[item.hands === 2 ? 1 : 0] : speed ?? 1
}
// A martial weapon's own increased Attack Speed: its local mods and a weapon Unique's line (a fraction).
function weaponLocalSpeed(item, boost = 1) {
    const mods = modsWithAtan(item).reduce((sum, mod) => sum + (mod.key === "localSpeed" ? mod.value * (mod.tier === "Base" ? 1 : boost) : 0), 0) / 100,
        def = item.rarity === "Unique" && uniqueDefs[item.uniqueKey];
    return mods + (def && def.effect.attackSpeedIncreased !== undefined ? uniqueEffectValue(item, "attackSpeedIncreased", def) : 0)
}
// A martial weapon's attacks per second relative to a speed-1 weapon, after its own increased speed (item card).
const weaponPace = item => weaponTypeSpeed(item) * (1 + weaponLocalSpeed(item));

// ----- Passive tree -----

// The Atanhoa Web (js/passive-tree.js) is built once into one shared graph: every node with its position (the centre
// is 0, 0) and the nodes it touches. Each class then sees the same graph from its own start: the other classes'
// starts are cut off. Node keys: a class start is prefix_heart; Notables, Keystones and branch Notables are pt_<key>,
// their loop or approach nodes pt_<key>_<n>; Masteries pm_<key>; travel nodes
// pt_<sector>_r<ring>_<n> numbered within the sector, pt_<sector>_<road><n> (roads) and pt_<sector>_l<row><col> (hybrid lattices).
const passiveWebs = {};
let passiveGraph = null;

function buildPassiveGraph() {
    const L = PASSIVE_LAYOUT, nodes = {}, adjacent = {}, degrees = {},
        span = 360 / passiveSectors.length,
        wrap = (n, m) => ((n % m) + m) % m,
        at = (radius, degree) => ({ x: Math.round(radius * L.scale * Math.cos(degree * Math.PI / 180)), y: Math.round(radius * L.scale * Math.sin(degree * Math.PI / 180)) }),
        sectorAt = degree => passiveSectors[wrap(Math.round((degree - passiveSectors[0].angle) / span + 1e-6), passiveSectors.length)],
        attributeStats = sector => Object.fromEntries(sector.attrs.map(attr => [attr, sector.attrs.length > 1 ? ATTRIBUTE_NODE.hybrid : ATTRIBUTE_NODE.single]));
    const add = (key, node, degree) => {
        nodes[key] = { kind: "minor", maxRank: 1, stats: {}, ...node };
        adjacent[key] = [];
        if (degree !== undefined) degrees[key] = degree;
        return key
    };
    const link = (a, b) => { if (a !== b && !adjacent[a].includes(b)) { adjacent[a].push(b); adjacent[b].push(a) } };
    // A travel node, numbered from 0 within its own ring or road and sector (`local`): every second one is an attribute
    // node, the rest take the sector's travel stats in turn (`group` staggers where each ring or road starts). Only local
    // numbers are used, so adding nodes elsewhere never reshuffles a sector's stats or keys.
    const travel = (key, radius, degree, local, group) => {
        const sector = sectorAt(degree), attribute = local % 2 === 0,
            stats = attribute ? attributeStats(sector) : sector.travel[(Math.floor(local / 2) + group) % sector.travel.length];
        return add(key, { region: sector.key, attribute: attribute || undefined, stats: { ...stats }, ...at(radius, degree) }, degree)
    };
    const angleGap = (a, b) => Math.abs(wrap(a - b + 180, 360) - 180);
    const onRing = (ring, degree) => ring.reduce((best, key) => angleGap(degrees[key], degree) < angleGap(degrees[best], degree) ? key : best);
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const closest = (keys, target, skip = []) => keys.filter(key => !skip.includes(key)).reduce((best, key) => distance(nodes[key], target) < distance(nodes[best], target) ? key : best);
    const road = (prefix, from, to, radii, degree) => {
        let previous = from;
        // A border road starts on a ring's attribute node, so its own numbering starts one later to keep alternating.
        const group = ["_in", "_out", "_border"].findIndex(road => prefix.endsWith(road)) + 3, first = prefix.endsWith("_border") ? 1 : 0;
        radii.forEach((radius, i) => { const key = travel(`${prefix}${i + 1}`, radius, degree, i + first, group); link(previous, key); previous = key });
        link(previous, to)
    };
    const mastery = (spec, radius, degree, sector, notables) => add(`pm_${spec.key}`, { kind: "mastery", title: passiveMasteries[spec.mastery].title, mastery: spec.mastery, region: sector.key, notables, ...at(radius, degree) });
    const notable = (spec, sector, place) => add(`pt_${spec.key}`, { kind: "notable", title: spec.title, region: sector.key, stats: spec.stats, ...place });
    // A loop of `count` nodes around (radius, degree): its first node (furthest out) is the Notable. The node nearest
    // each target ring is its entry; `spec.more` Notables then take other small nodes of the loop.
    const loop = (sector, spec, radius, degree, size, count, targets) => {
        const centre = at(radius, degree),
            places = Array.from({ length: count }, (_, i) => { const turn = (degree + i * 360 / count) * Math.PI / 180; return { x: Math.round(centre.x + size * L.loopScale * Math.cos(turn)), y: Math.round(centre.y + size * L.loopScale * Math.sin(turn)) } }),
            entries = [];
        targets.forEach(target => entries.push(places.map((place, i) => i).filter(i => i && !entries.includes(i)).reduce((best, i) => distance(places[i], nodes[target]) < distance(places[best], nodes[target]) ? i : best)));
        const extras = [2, count - 2, 1, count - 1, 3].filter((i, j, list) => !entries.includes(i) && list.indexOf(i) === j).slice(0, (spec.more || []).length),
            keys = places.map((place, i) => !i ? notable(spec, sector, place)
                : extras.includes(i) ? notable(spec.more[extras.indexOf(i)], sector, place)
                : add(`pt_${spec.key}_${i}`, { region: sector.key, stats: { ...spec.small }, ...place }));
        keys.forEach((key, i) => link(key, keys[(i + 1) % count]));
        if (spec.mastery) mastery(spec, radius, degree, sector, [keys[0], ...extras.map(i => keys[i])]);
        return { keys, entries: entries.map(i => keys[i]) }
    };

    // Rings: the inner one takes three nodes in a pure sector and seven in a hybrid, so a hybrid costs more to cross.
    const rings = [
        passiveSectors.flatMap(sector => (sector.reserved ? [-24, -16, -8, 0, 8, 16, 24] : [-15, 0, 15]).map(d => sector.angle + d)),
        Array.from({ length: 36 }, (_, k) => passiveSectors[0].angle + k * 10),
        Array.from({ length: 48 }, (_, k) => passiveSectors[0].angle + k * 7.5)
    ].map((angles, r) => {
        // Each node is numbered by its place in its sector, counted from the sector's lower border.
        const step = r ? angles[1] - angles[0] : 0,
            keys = angles.map((degree, k) => {
                const sector = sectorAt(degree),
                    local = r ? Math.round(wrap(degree - sector.angle + span / 2, 360) / step) : k - angles.findIndex(d => sectorAt(d) === sector);
                return travel(`pt_${sector.key}_r${r + 1}_${local}`, L.rings[r], degree, local, r)
            });
        keys.forEach((key, k) => link(key, keys[(k + 1) % keys.length]));
        return keys
    });
    const [inner, middle, outer] = rings;

    Object.values(passiveStarts).forEach(start => {
        const sector = passiveSectors.find(s => s.key === start.sector), key = `${start.prefix}_heart`;
        add(key, { kind: "heart", title: start.title, region: sector.key, ...at(L.start, sector.angle) });
        [-15, 0, 15].forEach(d => link(key, onRing(inner, sector.angle + d)))
    });
    passiveSectors.forEach(sector => {
        const c = sector.angle;
        road(`pt_${sector.key}_in`, onRing(inner, c), onRing(middle, c), L.middle, c);
        if (!sector.lattice) {
            // Early loops (no Mastery): entered from the inner ring and the middle ring.
            sector.early.forEach((spec, i) => {
                const side = i ? 1 : -1, { entries } = loop(sector, spec, 200, c + 20 * side, 32, 5, [onRing(inner, c + 20 * side), onRing(middle, c + 20 * side)]);
                link(entries[0], onRing(inner, c + 15 * side));
                link(entries[1], onRing(middle, c + 20 * side))
            });
            // Outer loops (with a Mastery): entered from the middle ring and the outer ring.
            sector.outer.forEach((spec, i) => {
                const side = i ? 1 : -1, { entries } = loop(sector, spec, 360, c + 13 * side, 36, 6, [onRing(middle, c + 13 * side), onRing(outer, c + 13 * side)]);
                link(entries[0], onRing(middle, c + 10 * side));
                link(entries[1], onRing(outer, c + 15 * side))
            });
            road(`pt_${sector.key}_out`, onRing(middle, c), onRing(outer, c), L.outerRoad, c)
        } else {
            // The woven lattice: two rows, five columns, Notables on the outer row's ends (and centre).
            const cols = [-20, -10, 0, 10, 20], grid = L.lattice.map(() => []),
                specs = sector.lattice.clusters, notables = specs.map(() => []);
            L.lattice.forEach((radius, row) => cols.forEach((d, col) => {
                // A cluster's extra Notables (`more`) sit in the column next to its end Notable, outer row first.
                const end = row === 1 && Math.abs(d) === 20, centre = row === 1 && d === 0 && sector.lattice.centre,
                    side = d < 0 ? 0 : 1, extra = Math.abs(d) === 10 && specs[side].more?.[1 - row],
                    spec = end ? specs[side] : centre || extra || null;
                const key = spec ? notable(spec, sector, at(radius, c + d))
                    : add(`pt_${sector.key}_l${row}${col}`, { region: sector.key, stats: { ...sector.lattice.small }, ...at(radius, c + d) });
                // The centre Notable belongs to neither Mastery, so each cluster keeps at most 3 Notables.
                if (spec && !centre) notables[side].push(key);
                grid[row][col] = key
            }));
            specs.forEach((spec, i) => mastery(spec, 360, c + (i ? 15 : -15), sector, notables[i]));
            grid.forEach(row => row.forEach((key, col) => col && link(row[col - 1], key)));
            cols.forEach((d, col) => { if (Math.abs(d) !== 10) link(grid[0][col], grid[1][col]) });
            [-20, 0, 20].forEach(d => link(onRing(middle, c + d), grid[0][cols.indexOf(d)]));
            [[-20, -22.5], [0, 0], [20, 22.5]].forEach(([d, to]) => link(grid[1][cols.indexOf(d)], onRing(outer, c + to)))
        }
        road(`pt_${sector.key}_border`, onRing(middle, c + span / 2), onRing(outer, c + span / 2), L.border, c + span / 2);
        // Crossroads (hybrids): a short road on each side, inner ring to middle ring, carrying its own defences.
        (sector.crossroads || []).forEach((list, i) => {
            const degree = c + (i ? 16 : -16);
            let previous = onRing(inner, degree);
            list.forEach((stats, j) => {
                const key = add(`pt_${sector.key}_x${i}${j}`, { region: sector.key, stats: { ...stats }, ...at(L.crossroads[j], degree) }, degree);
                link(previous, key);
                previous = key
            });
            link(previous, onRing(middle, c + (i ? 20 : -20)))
        });
        // Keystones on the rim, two steps past the outer ring (`depth` adds more), two side by side where a sector has two.
        sector.keystones.forEach((spec, i) => {
            const degree = sector.keystones.length === 1 ? c : c + (i ? 8 : -8),
                steps = Array.from({ length: 2 + (spec.depth || 0) }, (_, j) => L.keystone[0] + j * (L.keystone[1] - L.keystone[0]));
            let previous = onRing(outer, degree);
            steps.forEach((radius, j) => {
                const key = add(`pt_${spec.key}_${j + 1}`, { region: sector.key, attribute: j % 2 === 0 || undefined, stats: j % 2 === 0 ? attributeStats(sector) : { ...sector.travel[0] }, ...at(radius, degree) });
                link(previous, key);
                previous = key
            });
            add(`pt_${spec.key}`, { kind: "keystone", title: spec.title, region: sector.key, stats: spec.stats, ...at(steps.at(-1) + L.keystone[2] - L.keystone[1], degree) });
            link(previous, `pt_${spec.key}`)
        });
        // Lone Keystones: in a pure sector one approach node off the middle ring, between an outer loop and the border;
        // in a hybrid straight off the inner road, between it and a crossroads.
        (sector.lone || []).forEach(spec => {
            const key = `pt_${spec.key}`;
            if (sector.lattice) {
                add(key, { kind: "keystone", title: spec.title, region: sector.key, stats: spec.stats, ...at(L.loneHybrid, c + spec.side * 8) });
                link(`pt_${sector.key}_in2`, key)
            } else {
                const approach = add(`${key}_1`, { region: sector.key, stats: { ...sector.travel[0] }, ...at(L.lone[0], c + spec.side * 23) });
                add(key, { kind: "keystone", title: spec.title, region: sector.key, stats: spec.stats, ...at(L.lone[1], c + spec.side * 25) });
                link(onRing(middle, c + spec.side * 20), approach);
                link(approach, key)
            }
        });
        // The attribute stacker's Notable (pure sectors): one step past the middle ring, beside the outer road.
        if (sector.stacker) {
            notable(sector.stacker, sector, at(L.stacker[0], c + sector.stacker.side * L.stacker[1]));
            link(onRing(middle, c), `pt_${sector.stacker.key}`);
            const keystone = sector.stacker.keystone;
            if (keystone) {
                add(`pt_${keystone.key}`, { kind: "keystone", title: keystone.title, region: sector.key, stats: keystone.stats, ...at(L.stackerKeystone[0], c + sector.stacker.side * L.stackerKeystone[1]) });
                link(`pt_${sector.stacker.key}`, `pt_${keystone.key}`)
            }
        }
        // Long branches on the rim (pure sectors): three approach nodes, then a Notable.
        (sector.branches || []).forEach((spec, i) => {
            const degree = c + (i ? 22.5 : -22.5);
            let previous = onRing(outer, degree);
            L.branch.slice(0, -1).forEach((radius, j) => {
                // A branch's extra Notables (`more`) take its last approach node, then its first.
                const extra = spec.more?.[j === 2 ? 0 : j === 0 ? 1 : -1],
                    key = extra ? notable(extra, sector, at(radius, degree))
                    : add(`pt_${spec.key}_${j + 1}`, { region: sector.key, attribute: j === 1 || undefined, stats: j === 1 ? attributeStats(sector) : { ...sector.travel[j % sector.travel.length] }, ...at(radius, degree) });
                link(previous, key);
                previous = key
            });
            notable(spec, sector, at(L.branch.at(-1), degree));
            link(previous, `pt_${spec.key}`)
        })
    });
    const regions = passiveSectors.map(sector => ({ key: sector.key, title: sector.title, text: sector.text, glow: sector.glow, tip: at(L.keystone[2] + 30, sector.angle), keys: Object.keys(nodes).filter(key => nodes[key].region === sector.key) }));
    return { nodes, adjacent, regions }
}

// A class's view of the shared web: the same nodes, entered from its own start; the other classes' starts
// are shown but can't be walked through.
function buildPassiveWeb(classKey) {
    const graph = passiveGraph ||= buildPassiveGraph(),
        heart = `${passiveStarts[classKey].prefix}_heart`,
        others = new Set(Object.values(passiveStarts).map(start => `${start.prefix}_heart`).filter(key => key !== heart)),
        nodes = {}, adjacent = {};
    Object.entries(graph.nodes).forEach(([key, node]) => {
        nodes[key] = others.has(key) ? { ...node, kind: "reserved", otherStart: true } : node;
        adjacent[key] = others.has(key) ? [] : graph.adjacent[key].filter(other => !others.has(other))
    });
    return { heart, nodes, adjacent, regions: graph.regions }
}

function getClassTree(classKey = player.classKey) { return passiveWebs[classKey] ||= buildPassiveWeb(classKey) }

function getPassiveRank(key) { return player.passives[key] || 0 }

// Passive stats where a bigger value hurts you (Deadeye's non-crit penalty); Atanhoa Clasp leaves them alone.
const PASSIVE_PENALTY_STATS = ["nonCritPenalty", "lessLifeEs", "lessLife", "perfectAgony", "unflinching"];

// ----- Masteries -----
// A Mastery is open while you hold one of its cluster's Notables. player.masteries maps a Mastery's key to the
// index of the effect chosen there. Each effect of a type is held at most once on the tree.
function masteryOpen(key, allocation = player.passives, tree = getClassTree()) {
    const node = tree.nodes[key];
    return node?.kind === "mastery" && node.notables.some(notable => allocation[notable] > 0)
}
// A Mastery whose required weapon isn't equipped is switched off: no effect, and choosing again is free.
function masteryChoice(key) { const needs = masteryRequirement(key); return masteryOpen(key) && (!needs || needs.met()) ? player.masteries?.[key] : undefined }
// The Mastery already holding effect `index` of a type, other than `except` (or null).
function masteryEffectHolder(type, index, except = null, masteries = player.masteries, tree = getClassTree()) {
    return Object.keys(masteries || {}).find(key => key !== except && tree.nodes[key]?.mastery === type && masteries[key] === index) || null
}
// Weapon a Mastery type `requires` before its effect can be chosen or changed, and to keep it switched on.
const MASTERY_REQUIREMENTS = {
    bow: { text: "Requires Bow", met: () => usingBow() },
    twoHand: { text: "Requires a Two-Handed Weapon", met: () => getEquippedItem("weapon")?.hands === 2 },
    oneHand: { text: "Requires a One-Handed Weapon", met: () => getEquippedItem("weapon")?.hands === 1 }
};
const masteryRequirement = key => MASTERY_REQUIREMENTS[passiveMasteries[getClassTree().nodes[key]?.mastery]?.requires] || null;
// Keeps only real, open Mastery choices, each effect once.
function sanitizeMasteries(saved, allocation, classKey) {
    const tree = getClassTree(classKey), kept = {};
    Object.entries(saved && typeof saved === "object" ? saved : {}).forEach(([key, index]) => {
        const node = tree.nodes[key];
        if (!masteryOpen(key, allocation, tree) || !Number.isInteger(index) || !passiveMasteries[node.mastery].effects[index]) return;
        if (!masteryEffectHolder(node.mastery, index, key, kept, tree)) kept[key] = index
    });
    return kept
}
// Drops the choices of Masteries that closed (their Notables were refunded).
function pruneMasteries() { player.masteries = sanitizeMasteries(player.masteries, player.passives, player.classKey) }

// Totals of every allocated passive rank and chosen Mastery effect. Every stat in passiveStatLabels is present (0 if unused).
function computePassiveStats() {
    const stats = Object.fromEntries(Object.keys(passiveStatLabels).map(key => [key, 0])),
        nodes = getClassTree().nodes,
        // Atanhoa Clasp doubles every numeric passive bonus, Keystones included, but not the downsides (negative values,
        // or a penalty stat) or on/off flags (Chaos Inoculation, Blood Magic).
        passiveMore = 1 + uniqueStat("passiveMore"),
        isUpside = (stat, value) => value > 0 && !PASSIVE_PENALTY_STATS.includes(stat) && passiveStatLabels[stat]?.kind !== "flag";
    Object.entries(player.passives).forEach(([key, rank]) => {
        const node = nodes[key];
        if (!node || !(rank > 0)) return;
        Object.entries(node.stats).forEach(([stat, value]) => stats[stat] = (stats[stat] || 0) + value * rank * (isUpside(stat, value) ? passiveMore : 1))
    });
    Object.keys(player.masteries || {}).forEach(key => {
        const index = masteryChoice(key), effect = index !== undefined && passiveMasteries[nodes[key].mastery].effects[index];
        if (effect) Object.entries(effect).forEach(([stat, value]) => stats[stat] = (stats[stat] || 0) + value * (isUpside(stat, value) ? passiveMore : 1))
    });
    // Engine caps still hold after the Clasp: Recoup is at most RECOUP_MAX.
    stats.recoup = Math.min(stats.recoup, RECOUP_MAX);
    // Brilliance home and pathing nodes add their small stats here (Atanhoa Clasp doesn't double them).
    Object.keys(player.brilliance || {}).forEach(key => {
        const node = getBrillianceNodes()[key];
        if (node?.stats && player.brilliance[key] > 0) Object.entries(node.stats).forEach(([stat, value]) => stats[stat] = (stats[stat] || 0) + value)
    });
    // Prestige nodes merge the same way (the Atanhoa Clasp doesn't double them either).
    Object.entries(prestigeStats()).forEach(([stat, value]) => stats[stat] = (stats[stat] || 0) + value);
    // Experience / item find / gold find have no passive sources at the moment. stats.loot is
    // increased chance to find Items (0.10 = 10%), and also applies to currency drops.
    stats.xp = 0;
    stats.loot = 0;
    stats.gold = 0;
    return stats
}

// The Atanhoa's: Player Level from gear counts as real levels for Life, Mana, regeneration, Armour,
// Evasion, spell base damage and passive points (the only way past level 50's points).
function getBonusLevels() { return Math.max(0, Math.round(getGearStats().playerLevel)) }

function getEffectiveLevel() { return player.level + getBonusLevels() }

// Milestones: every MILESTONE_EVERY character levels grants MILESTONE_BONUS increased maximum Life,
// maximum Energy Shield and Damage (shown as a bar at the top of the Passive Tree).
function getMilestones() { return Math.floor(player.level / MILESTONE_EVERY) }

function milestoneBonus() { return getMilestones() * MILESTONE_BONUS }

// Infinite Tier: unlocked by the Tier 10 boss. Every INFINITE_KILLS_PER_RANK kills in Infinite maps is a rank;
// infiniteMore() multiplies Life, ES, Armour, Evasion and Damage everywhere, infiniteEnemyMore() Infinite monsters.
function infiniteUnlocked() { return Boolean(player?.labyrinth?.bossesDefeated.includes(MAX_MAP_TIER)) }
function getInfiniteRank() { return Math.floor((player?.infiniteKills || 0) / INFINITE_KILLS_PER_RANK) }
// The rank Infinite maps, Mindscapes and the Depths run at: your peak (getInfiniteRank), or lower while held there
// (player.infiniteHold). Your own bonus, Prestige points and rank rewards always follow the peak; packs only count at it.
function infiniteRunRank() { const peak = getInfiniteRank(), hold = player?.infiniteHold; return Number.isInteger(hold) ? Math.min(hold, peak) : peak }
function infiniteAtPeak() { return infiniteRunRank() === getInfiniteRank() }
// rank: another rank than yours (a Mindscape's monsters scale as rank + MINDSCAPE_RANK_STEP).
function infiniteMore(rank = getInfiniteRank()) { return 1 + INFINITE_RANK_MORE * rank }
function infiniteEnemyMore(rank = getInfiniteRank()) { return infiniteMore(rank) ** INFINITE_ENEMY_EXPONENT * INFINITE_ENEMY_GROWTH ** rank }
// Infinite map monsters' damage: grows slower than their Life (infiniteEnemyMore).
function infiniteEnemyDamageMore(rank = getInfiniteRank()) { return infiniteMore(rank) ** INFINITE_ENEMY_DAMAGE_EXPONENT * INFINITE_ENEMY_DAMAGE_GROWTH ** rank }

// One point per level (Player Level from gear counts) plus each reached Milestone's MILESTONE_POINTS (character level only).
function milestonePoints(index) { return MILESTONE_POINTS[Math.min(index, MILESTONE_POINTS.length - 1)] }
function passivePointsAt(level, bonusLevels = 0) {
    let bonus = 0;
    for (let i = 0; i < Math.floor(level / MILESTONE_EVERY); i++) bonus += milestonePoints(i);
    return Math.max(0, level + bonusLevels - 1) + bonus
}

function getTotalPassivePoints() { return passivePointsAt(player.level, getBonusLevels()) }

// Losing Player Level (taking off or re-rolling The Atanhoa's) takes back the extra passive points for
// free, starting from the nodes furthest from the Heart.
function enforcePassiveBudget() {
    const spent = getPassivePointsSpent();
    if (spent <= getTotalPassivePoints()) return;
    keepVitalsProportional(() => { player.passives = sanitizePassiveAllocation(player.passives, player.classKey, getTotalPassivePoints()); pruneMasteries() });
    const refunded = spent - getPassivePointsSpent();
    notice(`Your Player Level dropped: ${refunded} passive point${refunded === 1 ? " was" : "s were"} refunded for free.`);
    validateEquipment().forEach(name => notice(`${name} was unequipped (dual wielding is no longer unlocked).`))
}

function getPassivePointsSpent(allocation = player.passives) { return Object.values(allocation).reduce((sum, rank) => sum + (rank > 0 ? rank : 0), 0) }

function getPassivePointsAvailable() { return Math.max(0, getTotalPassivePoints() - getPassivePointsSpent()) }

// Keystones held in an allocation.
function keystoneCount(allocation, tree = getClassTree()) { return Object.keys(allocation).filter(key => allocation[key] > 0 && tree.nodes[key]?.kind === "keystone").length }

// Whether a node touches the Heart or a node held in the allocation.
function isConnected(key, allocation = player.passives, tree = getClassTree()) { return tree.adjacent[key].some(other => other === tree.heart || allocation[other] > 0) }

// Whether a node could be taken next: it touches what you hold. Ignores points.
function nodeRequirementsMet(key, allocation = player.passives, tree = getClassTree()) {
    return Boolean(tree.nodes[key]) && key !== tree.heart && isConnected(key, allocation, tree)
}

// The held nodes joined to the Heart through other held nodes.
function reachableFromHeart(allocation, tree = getClassTree()) {
    const seen = new Set(), queue = [tree.heart];
    while (queue.length) tree.adjacent[queue.shift()].forEach(next => {
        if (allocation[next] > 0 && !seen.has(next)) { seen.add(next); queue.push(next) }
    });
    return seen
}

// Every held node is a real node of this web and joined to the Heart (used to check refunds).
function isAllocationValid(allocation, tree = getClassTree()) {
    const held = Object.keys(allocation).filter(key => allocation[key] > 0);
    if (held.some(key => !tree.nodes[key] || key === tree.heart || allocation[key] > 1)) return false;
    return reachableFromHeart(allocation, tree).size === held.length
}

// The shortest way from what you hold to a node: the nodes you'd still have to take, nearest first.
// [] if it's held already, null if it can't be reached.
function passivePath(key, allocation = player.passives, tree = getClassTree()) {
    if (allocation[key] > 0) return [];
    if (!tree.nodes[key] || key === tree.heart) return null;
    const owned = key => key === tree.heart || allocation[key] > 0,
        from = {},
        queue = [tree.heart, ...Object.keys(allocation).filter(owned)],
        seen = new Set(queue);
    while (queue.length) {
        const at = queue.shift();
        for (const next of tree.adjacent[at]) {
            if (seen.has(next)) continue;
            seen.add(next);
            from[next] = at;
            if (next !== key) { queue.push(next); continue }
            const path = [];
            for (let step = key; !owned(step); step = from[step]) path.unshift(step);
            return path
        }
    }
    return null
}

function canAllocatePassive(key) {
    return getPassivePointsAvailable() > 0 && !getPassiveRank(key) && nodeRequirementsMet(key)
}

// Why the path to a node can't be taken, or "" if it can.
// Keystones that can't be held together.
function passiveConflict(key) {
    const stats = getClassTree().nodes[key]?.stats || {}, held = stat => getPassiveStats()[stat] > 0;
    // Mind Ascendant halves Mana, which Blood Magic has none of.
    if ((stats.bloodMagic && held("mindAscendant")) || (stats.mindAscendant && held("bloodMagic"))) return "Blood Magic and Mind Ascendant can't be held together.";
    // Unflinching defers Life damage, and Chaos Inoculation leaves 1 Life.
    if ((stats.unflinching && held("chaosInoculation")) || (stats.chaosInoculation && held("unflinching"))) return "Unflinching and Chaos Inoculation can't be held together.";
    return ""
}

function passiveBlockedReason(key) {
    const node = getClassTree().nodes[key],
        path = passivePath(key);
    if (node?.kind === "reserved") return "Another class starts here.";
    if (node?.kind === "mastery") {
        const needs = masteryRequirement(key);
        return !masteryOpen(key) ? "Take a Notable in this cluster to open its Mastery." : needs && !needs.met() ? `${needs.text}.` : ""
    }
    if (!path) return "This node can't be reached.";
    if (passiveConflict(key)) return passiveConflict(key);
    if (!path.length) return "Allocated.";
    const available = getPassivePointsAvailable();
    if (available < path.length) return path.length === 1 ? "No passive points available." : `The path here costs ${path.length} points; you have ${available}.`;
    return ""
}

// The held nodes on the shortest way from the Heart to a held node, the node first (Respec: keeping a marked node).
function heldPathFromHeart(key, allocation = player.passives, tree = getClassTree()) {
    const from = { [tree.heart]: null }, queue = [tree.heart];
    while (queue.length && !(key in from)) {
        const at = queue.shift();
        tree.adjacent[at].forEach(next => { if (allocation[next] > 0 && !(next in from)) { from[next] = at; queue.push(next) } })
    }
    const path = [];
    for (let step = key; step in from && step !== tree.heart; step = from[step]) path.push(step);
    return path
}

// What refunding a node takes back (Respec mode): the node and every held node that only reaches the Heart through it.
function passiveRefundSet(key, allocation = player.passives, tree = getClassTree()) {
    if (!(allocation[key] > 0)) return [];
    const kept = reachableFromHeart({ ...allocation, [key]: 0 }, tree);
    return Object.keys(allocation).filter(held => allocation[held] > 0 && !kept.has(held))
}

// Gold to refund one rank: free below level 10, then RESPEC_GOLD_PER_LEVEL × level.
const RESPEC_GOLD_PER_LEVEL = 10;
function respecCostPerPoint() { return player.level < 10 ? 0 : player.level * RESPEC_GOLD_PER_LEVEL }

// Turns a saved allocation into a valid one for this class: unknown nodes dropped, nodes cut off from
// the Heart removed, and never more nodes than the character has points (the ones nearest the Heart are kept).
function sanitizePassiveAllocation(saved, classKey, points) {
    const tree = getClassTree(classKey),
        allocation = {},
        queue = [tree.heart],
        seen = new Set(queue);
    let budget = points;
    while (queue.length && budget > 0) {
        for (const next of tree.adjacent[queue.shift()]) {
            if (seen.has(next) || !(saved?.[next] === true || toNumber(saved?.[next], 0) >= 1) || budget < 1) continue;
            // Never load Keystones that can't be held together (Blood Magic with Mind Ascendant).
            const stats = tree.nodes[next]?.stats || {}, holds = stat => Object.keys(allocation).some(key => tree.nodes[key]?.stats?.[stat]);
            if ((stats.bloodMagic && holds("mindAscendant")) || (stats.mindAscendant && holds("bloodMagic"))) continue;
            seen.add(next);
            allocation[next] = 1;
            budget -= 1;
            queue.push(next)
        }
    }
    return allocation
}

// ----- Brilliance Paths (see brilliancePaths) -----

// Every node of a class's Paths, flattened: key → { key, kind: "home" | "path" | "end", pathKey, avenue (index),
// title, stats (home/pathing), text/downside/values/stacker (end), after (the node it's reached through), maxRank 1 }.
const brillianceIndex = {};
function getBrillianceNodes(classKey = player.classKey) {
    if (brillianceIndex[classKey]) return brillianceIndex[classKey];
    const nodes = {};
    (brilliancePaths[classKey] || []).forEach(path => {
        const home = `brl_${path.key}`;
        nodes[home] = { key: home, kind: "home", pathKey: path.key, avenue: -1, title: `Path of the ${path.title}`, stats: path.home, maxRank: 1 };
        path.avenues.forEach((avenue, index) => {
            let after = home;
            avenue.path.forEach((stats, step) => {
                const key = `brl_${path.key}_${avenue.key}${step + 1}`;
                nodes[key] = { key, kind: "path", pathKey: path.key, avenue: index, title: avenue.title, stats, after, maxRank: 1 };
                after = key
            });
            nodes[avenue.end.key] = { ...avenue.end, kind: "end", pathKey: path.key, avenue: index, title: avenue.title, after, maxRank: 1 }
        })
    });
    return brillianceIndex[classKey] = nodes
}

// The class name shown for a character: its Brilliance Path in front once one is chosen ("Marksman Ranger").
function classTitle(p = player) {
    const path = getBrilliancePath(p.classKey, p.brilliancePath);
    return path ? `${path.title} ${classes[p.classKey].name}` : classes[p.classKey].name
}

function getBrilliancePath(classKey = player.classKey, pathKey = player.brilliancePath) { return (brilliancePaths[classKey] || []).find(path => path.key === pathKey) || null }

function brillianceRank(key) { return player.brilliance?.[key] || 0 }

// An end node's number, as a fraction for percentages (Ritual Focus "more" 40 → 0.4). 0 when the node isn't held.
function brillianceValue(key, name, asPercent = true) {
    const rank = brillianceRank(key),
        node = getBrillianceNodes()[key];
    if (!rank || !node?.values?.[name]) return 0;
    const value = node.values[name][rank - 1];
    return asPercent ? value / 100 : value
}

// Soft-scaling stackers: k% more × √(stat ÷ unit). Returns the multiplier (1 when the node isn't held).
// `stat` overrides the live stat (estimates pass their own).
function brillianceStacker(key, stat) {
    if (!brillianceRank(key)) return 1;
    const value = Math.max(0, stat ?? brillianceStackerStat(getBrillianceNodes()[key].stacker));
    return 1 + brillianceValue(key, "k") * Math.sqrt(value / brillianceValue(key, "unit", false))
}

// The stat each stacker reads.
function brillianceStackerStat(kind) {
    switch (kind) {
        case "life": return getMaxHp();
        case "str": return getAttribute("str");
        case "dex": return getAttribute("dex");
        case "int": return getAttribute("int");
        case "evasion": return getEvasion();
        case "es": return getMaxEs();
        case "mana": return getMaxMana();
        case "physInc": return Math.max(0, physicalIncreased() * 100);
        case "overcap": { const res = getResistances(); return Math.max(0, res.raw.fire - res.max.fire) + Math.max(0, res.raw.cold - res.max.cold) }
        default: return 0
    }
}

// Path-wide rules several end nodes share.
const cannotLeech = () => getPassiveStats().noLeech > 0;
const noLifeRegenFromPath = () => false;
// Resolute Technique: your hits never crit.
const cannotCrit = () => getPassiveStats().resoluteTechnique > 0;

// ----- Keystones of the 2026-11-21 restructure (labels in passiveStatLabels) -----
const UNFLINCHING_REGEN_LESS = .10, // Unflinching: less Life Regeneration
    UNFLINCHING_SECONDS = 4, // Unflinching: a hit's Life damage above the cap is taken over this many seconds
    UNFLINCHING_EHP_CREDIT = .25, // Unflinching in Effective Life: at most this share of maximum Life (see rawDamageToDeath)
    OVERLOAD_SECONDS = 8, // Elemental Overload: how long its buff lasts after a Critical Strike
    RECOUP_SECONDS = 4, // Recoup: Life lost to a hit comes back over this many seconds
    RECOUP_EHP_SHARE = .5; // Recoup in Effective Life: about half of what comes back lands before a death
const usingBloodMagic = () => getPassiveStats().bloodMagic > 0;
const usingIronReflexes = () => getPassiveStats().ironReflexes > 0;
// Elemental Overload's share of the time: in a fight, whether its buff is up; in estimates, the chance to have
// crit within the last OVERLOAD_SECONDS.
function overloadUptime(skill, average) {
    if (!getPassiveStats().elementalOverload) return 0;
    if (!average) return buffStacks("elementalOverload") ? 1 : 0;
    const chance = getCritChance(skill, true) / 100;
    return chance > 0 ? 1 - (1 - chance) ** (OVERLOAD_SECONDS * estimateUsesPerSecond(skill)) : 0
}
// Brute's Covenant: you deal no non-Physical Damage, on hits (keystoneHitMore) and over time (dotMore, js/combat.js).
const dealsOnlyPhysical = () => getPassiveStats().brutesCovenant > 0;
// Keystone multipliers on a hit (calculateHitDamage): Brute's Covenant (more Physical with Melee, nothing else), Resolute Technique, Elemental Overload
// and Perfect Agony (its damage over time undoes the less, see perfectAgonyDot).
function keystoneHitMore(skill, split, average) {
    const passives = getPassiveStats(),
        attack = skill.type !== "spell",
        physical = split.Physical || 0;
    let more = 1;
    if (passives.brutesCovenant) more *= physical * (attack && skill.tags?.includes("Melee") ? 1 + passives.brutesCovenant : 1);
    if (passives.resoluteTechnique && attack) more *= 1 + passives.resoluteTechnique;
    if (passives.elementalOverload) more *= 1 + passives.elementalOverload * ((split.Fire || 0) + (split.Cold || 0) + (split.Lightning || 0)) * overloadUptime(skill, average);
    if (passives.perfectAgony) more *= 1 - passives.perfectAgony;
    return more
}
// Perfect Agony: the damage a hit's damage over time is based on, as if the hit had crit, before the Keystone's less.
// Perfect Agony's damage over time counts half of the critical strike multiplier above 1.
const PERFECT_AGONY_MULTI_SHARE = .5;
const agonyMultiplier = multi => 1 + (multi - 1) * PERFECT_AGONY_MULTI_SHARE;

function perfectAgonyDot(damage, critical, skill) {
    const agony = getPassiveStats().perfectAgony;
    if (!agony) return damage;
    // Resolute Technique hits never crit, so Perfect Agony only undoes its own less damage there.
    return damage / (1 - agony) * (critical || cannotCrit() ? 1 : agonyMultiplier(getCritMultiplier(false, skill)) / nonCritFactor(skill))
}
// Unflinching: the most Life one hit can take.
const unflinchingCap = lost => getPassiveStats().unflinching > 0 ? Math.min(lost, Math.ceil(getMaxHp() * getPassiveStats().unflinching)) : lost;
const usingBow = () => getEquippedItem("weapon")?.type === "Bow";
function hasChaosInoculation() { return getPassiveStats().chaosInoculation > 0 }
// Life states, shared by every "while at Full Life" / "while on Low Life" effect. Full Life: Life is at its cap
// (reserved Life excluded). Low Life: LOW_LIFE of maximum Life or less, reserved Life counting as missing.
// Chaos Inoculation (1 Life) is always at Full Life and never on Low Life.
const LOW_LIFE = .5;
// Life now, or full (a Life cap from reservation) for steady estimates.
const currentLife = () => steadyEstimate ? getLifeCap() : player.hp;
const atFullLife = () => currentLife() >= getLifeCap();
const onLowLife = () => currentLife() <= getMaxHp() * LOW_LIFE;

// Multiplier on skill costs from Path downsides.
function brillianceCostMore() { return (1) * (1 + brillianceValue("brl_ancientLeylines", "cost")) * (1 + brillianceValue("brl_entropicBloom", "cost")) }

// Multiplier on maximum Life from Path downsides (Afterimage, Undying Vessel, Archmage).
function brillianceLifeMore() { return (1 - brillianceValue("brl_afterimage", "less")) * (1 - brillianceValue("brl_undyingVessel", "less")) * (1 - brillianceValue("brl_inklingsOfPower", "less")) }

// Every Labyrinth boss you've defeated (first kill of each tier) is worth one Mote.
function getBrillianceMotes() { return player.labyrinth.bossesDefeated.length }

// Brilliance opens with the first Labyrinth boss kill.
function brillianceOpen() { return getBrillianceMotes() > 0 }

function getBrilliancePointsSpent(allocation = player.brilliance) { return Object.values(allocation).reduce((sum, rank) => sum + (rank > 0 ? rank : 0), 0) }

function getBrillianceMotesAvailable() { return Math.max(0, getBrillianceMotes() - getBrilliancePointsSpent()) }

// Why a Brilliance node can't be taken, or "" if it can.
function brillianceBlockedReason(key) {
    const node = getBrillianceNodes()[key];
    if (!node) return "Unknown node.";
    if (!brillianceOpen()) return "Brilliance opens with your first Labyrinth boss kill.";
    if (!player.brilliancePath) return "Choose a Path first.";
    if (node.pathKey !== player.brilliancePath) return `This node belongs to the Path of the ${getBrilliancePath(player.classKey, node.pathKey).title}.`;
    if (brillianceRank(key) >= node.maxRank) return "Allocated.";
    if (key === "brl_heaveTheEarth" && !isDualWieldUnlocked()) return "Requires Dual Wield Training.";
    if (node.after && !brillianceRank(node.after)) return `Path to it first: take ${getBrillianceNodes()[node.after].kind === "home" ? "the Path's home node" : "the node before it"}.`;
    if (getBrillianceMotesAvailable() < 1) return getBrillianceMotes() < MAX_MAP_TIER ? "No Brilliance Motes left. Defeat a new Labyrinth boss to earn one." : "No Brilliance Motes left.";
    return ""
}

// A Brilliance node can be refunded unless a node you hold is reached through it.
function brillianceRefundBlocker(key) {
    const nodes = getBrillianceNodes();
    return Object.keys(player.brilliance).find(other => nodes[other]?.after === key && brillianceRank(other) > 0) || ""
}

// Keeps only nodes of the chosen Path, each reached through a held node, and never more than the Motes earned.
// Saves from before the Paths (version < BRILLIANCE_VERSION) are refunded in full.
function sanitizeBrilliance(saved, classKey, pathKey, motes, version) {
    const allocation = {};
    if (version !== BRILLIANCE_VERSION || !pathKey || !saved || typeof saved !== "object") return allocation;
    const nodes = getBrillianceNodes(classKey);
    let budget = motes, changed = true;
    // Walk outward from the home node so every kept node stays connected.
    while (changed && budget > 0) {
        changed = false;
        Object.values(nodes).forEach(node => {
            if (budget < 1 || allocation[node.key] || node.pathKey !== pathKey || !(toNumber(saved[node.key], 0) >= 1)) return;
            if (node.after && !allocation[node.after]) return;
            allocation[node.key] = 1;
            budget--;
            changed = true
        })
    }
    return allocation
}

// ----- Character stats -----

// Attributes' defensive side (as in PoE): Strength gives Life and Armour, Dexterity Evasion, Intelligence
// Energy Shield and Mana. DEX_PER_EVASION_PCT and INT_PER_ES_PERCENT sit with Evasion and Energy Shield.
const STR_PER_LIFE = 2, // +1 maximum Life per 2 Strength
    STR_PER_ARMOUR_PCT = 5, // +1% increased Armour per 5 Strength
    INT_PER_MANA = 2, // +1 maximum Mana per 2 Intelligence
    INT_MANA_REGEN = .15, // Mana Regeneration per second per Intelligence
    LIFE_PER_LEVEL = 13; // a class without its own lifePerLevel
// Might Unbound: Strength grants no Life or Armour. Flowing Form: Dexterity grants no Evasion. Mind Ascendant: Intelligence
// grants no Energy Shield and half the Mana.
const strengthLife = () => getPassiveStats().mightUnbound ? 0 : Math.floor(getAttribute("str") / STR_PER_LIFE),
    strengthArmourPct = () => getPassiveStats().mightUnbound ? 0 : Math.floor(getAttribute("str") / STR_PER_ARMOUR_PCT) / 100,
    intelligenceMana = () => Math.floor(getAttribute("int") / INT_PER_MANA * (getPassiveStats().mindAscendant ? .5 : 1)),
    dexterityEvasionPct = () => getPassiveStats().flowingForm ? 0 : Math.floor(getAttribute("dex") / DEX_PER_EVASION_PCT) / 100,
    lifePerLevel = () => classes[player.classKey].lifePerLevel ?? LIFE_PER_LEVEL;

// Boon of the Depths: increases to Attack or Spell Damage (the higher) also apply to maximum Life or Energy Shield
// (the higher pool) at 20% of their value. The pools are compared without it (boonGuard), refreshed every 250 ms.
let boonGuard = false, boonCache = { at: 0, pool: null };
function boonDamageIncrease() {
    const share = uniqueStat("boonConvert");
    if (!share) return 0;
    const gear = getGearStats(), passives = getPassiveStats(),
        any = passives.damageIncreased + runeStat("damage") + uniqueStat("damageIncreased") + gear.globalDamage / 100 + uniqueStat("globalDamage");
    return share * Math.max(0, any + gear.attackDamage, any + gear.spell + passives.spell + uniqueStat("spellIncreased"))
}
function boonPool() {
    if (boonGuard || !uniqueStat("boonConvert")) return null;
    const now = Date.now();
    if (boonCache.pool && now - boonCache.at < 250) return boonCache.pool;
    boonGuard = true;
    try { boonCache = { at: now, pool: getTotalEs() > getMaxHp() ? "es" : "life" } } finally { boonGuard = false }
    return boonCache.pool
}
const boonLifeIncrease = () => boonPool() === "life" ? boonDamageIncrease() : 0,
    boonEsIncrease = () => boonPool() === "es" ? boonDamageIncrease() : 0;

function getMaxHp() {
    if (hasChaosInoculation()) return 1;
    const base = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats();
    // Grimrot Methods turns the passive tree's Life into Energy Shield (see getMaxEs).
    const treeLife = treeLifeToEs() ? 0 : passives.life,
        treeLifePct = treeLifeToEs() ? 0 : passives.lifePct;
    return Math.max(1, Math.floor((base.life + getEffectiveLevel() * lifePerLevel() + strengthLife() + gear.life + treeLife + uniqueStat("lifeFlat")) * (1 + treeLifePct + gear.lifePct + uniqueStat("lifeIncreased") + milestoneBonus() + runeStat("lifePct") + boonLifeIncrease()) * uniqueStat("lifeMore") * brillianceLifeMore() * (1 - passives.lessLifeEs) * (1 - passives.lessLife) * 1.15 ** hhStacks("hulking") * (1 - mapModTotal("playerLife") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()))
}

// Maximum Mana before Raise Army's reservation (getMaxMana is what's left to use).
function getTotalMana() {
    if (usingBloodMagic()) return 0;
    const base = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats();
    return Math.max(0, Math.floor((base.mana + getEffectiveLevel() * 4 + intelligenceMana() + gear.mana + passives.mana) * (1 + passives.manaPct - brillianceValue("brl_eternalWard", "mana")) * uniqueStat("manaMore") * (1 - mapModTotal("playerMana") / 100)))
}

// ----- Raise Army: minions and reservation (see minionTypes) -----
const armyState = () => player?.minions || defaultMinions();
const usingArmy = () => Boolean(player && skills[player.skill]?.minion);
const minionWord = (count, type = armyState().type) => count === 1 ? minionTypes[type].short.replace(/s$/, "") : minionTypes[type].short;
const armyElement = () => minionTypes[armyState().type].element || armyState().element;

// The skill shaped by the chosen minion type and army size: one full hit (bolt) per minion.
// bolts is the army you hold; a volley strikes with only the minions whose upkeep was paid (armyFighting).
function armySkill(skill, mastered) {
    const army = armyState(),
        type = minionTypes[army.type],
        element = armyElement();
    return { ...skill, coefficient: type.coefficient, flat: type.flat, ...(mastered ? type.mastered : {}), element, target: type.target, minionType: army.type, minionCount: armyCount(),
        effects: { ...type.effects, ...(type.elementEffects?.[element] || {}), bolts: armyCount(), boltDamage: MINION_HIT_SHARE * (type.hitMore || 1) } }
}

// Raise Army's Mana Reservation Efficiency: gear (amulets and Heirlooms) plus Raise Army's mastery at level 40 (only while
// Raise Army is your skill; auras use gear efficiency alone, see auraReservePct).
function reservationEfficiency() { return Math.max(0, (getGearStats().reservationEff || 0) + (usingArmy() && skillsMastered() ? MINION_MASTERED_EFFICIENCY : 0)) }

// Share of maximum Mana an army of `count` reserves (never more than 100%).
// Grimrot's Mindgraft: minions reserve nothing and cost no upkeep, and you can raise MINDGRAFT_MINIONS of them.
const MINDGRAFT_MINIONS = 20;
const armyReservePct = (count, efficiency = reservationEfficiency()) => uniqueStat("minionFree") ? 0 : (MINION_RESERVE_BASE + MINION_RESERVE_EACH * count) / (1 + efficiency);
// Minions fighting right now (0 without Raise Army): Grimrot's Mindgraft's Spell Damage and Cast Speed count them.
const activeMinions = () => usingArmy() ? armyFighting() : 0;

// The most minions you can actually use: the reservation (with your aura's) stays within 100% of maximum Mana and, without
// Eldritch Battery, leaves enough Mana to pay one second of their upkeep plus one cast (Rune of Sacrifice's cost). Always at least 1.
function minionCap() {
    if (uniqueStat("minionFree")) return MINDGRAFT_MINIONS; // Grimrot's Mindgraft: a flat cap, no Mana needed
    if (getTotalMana() <= 0) return 1; // no Mana (Blood Magic): a single minion
    const efficiency = reservationEfficiency(),
        total = getTotalMana(),
        battery = brillianceRank("brl_eldritchBattery"),
        upkeep = armyUpkeepEach(),
        sacrifice = runeStat("sacrificeCost");
    let count = 1;
    while (count < 1000) {
        const next = count + 1, pct = armyReservePct(next, efficiency) + auraManaPct(), unreserved = total * (1 - pct);
        if (pct > 1 + 1e-9 || (!battery && unreserved - Math.round(unreserved * sacrifice) < next * upkeep)) break;
        count = next
    }
    return count
}

// The army in use: your chosen size, clamped to what you can use right now.
const armyCount = () => clamp(Math.floor(armyState().count) || 1, 1, minionCap());

// Mana each minion costs per second while you fight: MINION_UPKEEP_PCT of total maximum Mana (Mana cost reductions and cost increases apply).
function armyUpkeepEach() {
    if (uniqueStat("minionFree")) return 0;
    return MINION_UPKEEP_PCT * getTotalMana() * (1 - Math.min(.5, getPassiveStats().manaCostReduction + getGearStats().manaCostReduction + runeStat("manaCost"))) * brillianceCostMore()
}

// Minions that strike this second: those whose upkeep was paid (all of them until the first payment).
const armyFighting = () => clamp(player.armyFed ?? armyCount(), 0, armyCount());

// Army Guard: the undying army takes ARMY_GUARD_EACH of the Damage from Hits for you per fighting minion, up to ARMY_GUARD_MAX.
// Its own "less" factor beside Damage Reduction (not under its cap); hits only, never damage over time.
const armyGuardTaken = () => usingArmy() ? 1 - Math.min(ARMY_GUARD_MAX, ARMY_GUARD_EACH * armyFighting()) : 1;

// Minions your upkeep keeps fighting over time (for estimates): all of them with Eldritch Battery, otherwise as many
// as your Mana Regeneration pays for after the casts themselves (never fewer than 1).
function armySustained() {
    const count = armyCount(), each = armyUpkeepEach();
    if (brillianceRank("brl_eldritchBattery") || each <= 0) return count;
    const casts = getManaCost() * estimateUsesPerSecond(getSkillStats(player.skill));
    return clamp((getManaRegen() - casts) / each, 1, count)
}

// Each combat second: pay upkeep for as many minions as you can (Energy Shield first with Eldritch Battery),
// keeping back what the next cast costs, so a large army can never starve the volley itself.
function payArmyUpkeep() {
    if (!usingArmy()) { player.armyFed = undefined; return }
    const each = armyUpkeepEach(), count = armyCount(),
        fed = each > 0 ? Math.min(count, Math.floor(Math.max(0, getSkillResource() - getManaCost()) / each + 1e-9)) : count;
    paySkillCost(fed * each);
    if (fed < count && !player.armyStarved) notice(`Not enough ${brillianceRank("brl_eldritchBattery") ? "Energy Shield or Mana" : "Mana"} to keep your whole army fighting: ${fed} of ${count} ${minionWord(count)} strike.`);
    player.armyStarved = fed < count;
    player.armyFed = fed
}

// Share of maximum Mana Raise Army reserves (0 with any other skill).
function minionReservePct() {
    if (!usingArmy()) return 0;
    return Math.min(1, armyReservePct(armyCount()))
}

// ----- Auras (see auras in js/data.js): one at a time, or none -----
const AURA_MAX_LEVEL = MAX_LEVEL / MILESTONE_EVERY,
    AURA_POINT_STATS = ["elementalRes", "chaosRes"], // shown and rounded as whole points; the rest are shares shown as %
    AURA_STEP = { regenPct: .001, lifeLeech: .0001 }; // rounding steps finer than 1%
// Aura level: one per Milestone reached by character level (0 = auras not open yet, under level 10).
const auraLevel = () => Math.min(AURA_MAX_LEVEL, Math.floor((player?.level || 0) / MILESTONE_EVERY));
// An aura's stat at an aura level: from its floor at level 1 to the full stat at AURA_MAX_LEVEL, rounded to a clean step.
// Choir-Bound Pendant: both Auras have CHOIR_AURA_LESS less effect.
function auraValue(key, stat, level = auraLevel()) {
    const aura = auras[key], full = aura?.stats[stat] || 0;
    if (!full || level < 1) return 0;
    const floor = aura.floor ?? AURA_FLOOR, step = AURA_STEP[stat] ?? (AURA_POINT_STATS.includes(stat) ? 1 : .01),
        effect = player && uniqueStat("secondAura") ? 1 - CHOIR_AURA_LESS : 1;
    return Math.round(full * (floor + (1 - floor) * (level - 1) / (AURA_MAX_LEVEL - 1)) * effect / step) * step
}
// An aura's text lines at an aura level.
const auraText = (key, level = auraLevel()) => auras[key].text.map(line => line.replace(/\{(\w+)\}/g, (_, stat) =>
    fmtNum(auraValue(key, stat, level) * (AURA_POINT_STATS.includes(stat) ? 1 : 100))));
const AURA_NUMERALS = ["", "I", "II", "III", "IV", "V"];
// An aura's name with its level as a numeral ("Temperance III").
const auraTitle = (key, level = auraLevel()) => `${auras[key].name} ${AURA_NUMERALS[level] || ""}`.trim();
const auraDef = () => auraLevel() ? auras[player?.aura] || null : null;
// Choir-Bound Pendant: a second Aura socket (player.aura2), working only while the Pendant is worn.
const secondAuraOpen = () => auraLevel() > 0 && uniqueStat("secondAura") > 0;
const heldAuras = () => auraLevel() ? [player?.aura, secondAuraOpen() ? player.aura2 : null].filter((key, i, list) => auras[key] && list.indexOf(key) === i) : [];
const auraHeld = key => heldAuras().includes(key);
// Ossuary Mantle: Discipline has no effect on its wearer.
const auraStat = key => heldAuras().reduce((sum, aura) => sum + (aura === "discipline" && uniqueStat("noDiscipline") ? 0 : auraValue(aura, key)), 0);
// Share an aura reserves after gear Mana Reservation Efficiency (Raise Army's level 40 mastery is for minions only).
// Blood Magic: Life is reserved at the aura's full share, since Mana Reservation Efficiency never touches Life (PoE).
// With no key: every Aura you hold together.
const auraReservePct = key => key === undefined ? heldAuras().reduce((sum, aura) => sum + auraReservePct(aura), 0) : auras[key] ? Math.min(1, auras[key].reserve / (1 + (usingBloodMagic() ? 0 : Math.max(0, getGearStats().reservationEff || 0)))) : 0;
// Blood Magic reserves Life instead of Mana (see getLifeCap).
const auraManaPct = () => usingBloodMagic() ? 0 : auraReservePct();
const auraLifePct = () => usingBloodMagic() ? auraReservePct() : 0;

// Why an aura can't be chosen right now ("" if it can): beside Raise Army's smallest army it must stay within 100% of
// maximum Mana and leave enough for one use of your skill (and one minion's upkeep).
// slot 1 is the Choir-Bound Pendant's socket: the other socket's Aura counts too. Under Blood Magic two Auras may
// reserve at most BLOOD_AURA_MAX of Life.
const BLOOD_AURA_MAX = .9;
function auraBlocked(key, slot = 0) {
    if (!auras[key]) return "";
    const other = slot ? (auraDef() ? player.aura : null) : secondAuraOpen() ? player.aura2 : null;
    if (other === key) return "Held in your other socket";
    const otherPct = auras[other] ? auraReservePct(other) : 0;
    if (usingBloodMagic()) return otherPct + auraReservePct(key) > BLOOD_AURA_MAX + 1e-9 ? "Not enough unreserved Life" : "";
    const army = usingArmy() ? armyReservePct(1) : 0, pct = army + auraReservePct(key) + otherPct,
        need = getManaCost() + (usingArmy() ? armyUpkeepEach() : 0);
    return pct > 1 + 1e-9 || getTotalMana() * (1 - pct) < need ? "Not enough unreserved Mana" : ""
}

function setAura(key, slot = 0) {
    if (key && (!auras[key] || !auraLevel() || auraBlocked(key, slot))) return;
    // Mana (and Life under Blood Magic) keeps its share of the unreserved maximum, so reserving or releasing an aura
    // never costs or refunds it. The cache is cleared too: Abyssal Eye lines follow the Auras you hold.
    keepVitalsProportional(() => { if (slot) player.aura2 = key || null; else player.aura = key || null });
    renderAll()
}

// Reserved amounts: shares of maximum Mana. Raise Army's is taken from Energy Shield first with Eldritch Battery;
// an aura always reserves Mana.
function getReservation() {
    const army = minionReservePct(), aura = auraManaPct();
    if (!army && !aura) return { pct: 0, total: 0, mana: 0, es: 0 };
    const totalMana = getTotalMana(),
        armyTotal = Math.ceil(totalMana * army),
        auraTotal = Math.max(0, Math.min(totalMana - armyTotal, Math.ceil(totalMana * aura))),
        es = brillianceRank("brl_eldritchBattery") ? Math.min(getTotalEs(), armyTotal) : 0;
    return { pct: Math.min(1, army + aura), total: armyTotal + auraTotal, mana: armyTotal - es + auraTotal, es }
}

function getMaxMana() { return Math.max(0, getTotalMana() - getReservation().mana) }

// Every kill lets you catch your breath: recover this share of maximum life (plus passive bonuses).
// Without it, life only drains between fights and idle characters die over and over.
// Life on kill: none by default (only passives could grant it). Regeneration is the main recovery.
const KILL_LIFE_RECOVERY = 0;

// Gear and jewels together give at most GEAR_LIFE_ON_KILL_CAP of Life on kill.
const GEAR_LIFE_ON_KILL_CAP = .08;
function getLifeOnKill() { return (KILL_LIFE_RECOVERY + getPassiveStats().lifeOnKillPct + Math.min(GEAR_LIFE_ON_KILL_CAP, getGearStats().lifeOnKill) + uniqueStat("lifeOnKill") + runeStat("lifeOnKill")) * (1 - mapModTotal("playerLifeOnKill") / 100) }

// Per-second regeneration while combat is active.
// Life regeneration per second: a flat part (grows with level; gear and passives add to it) plus a
// share of maximum Life (Herb Garden and the Marauder's defensive passives).
const REGEN_PER_LEVEL = .4;

function getRawLifeRegen() {
    const flat = 1 + getEffectiveLevel() * REGEN_PER_LEVEL + getGearStats().regen + getPassiveStats().regen + uniqueStat("regenFlat"),
        percent = player.town.garden * townUpgrades.garden.regenPct + getPassiveStats().regenPct + uniqueStat("regenPct") + auraStat("regenPct") + (classes[player.classKey].lifeRegenPct || 0);
    // Zealot's Oath regenerates Energy Shield, so its % regeneration is a share of maximum Energy Shield.
    return (flat + (getPassiveStats().zealotsOath ? getMaxEs() : getMaxHp()) * percent) * (1 - mapModTotal("playerRegen") / 100)
}

// Glutton's Maw turns all regeneration into Armour and Bloodgorger removes it; Adrenaline and stolen Regenerating stacks add to it.
function getLifeRegen() {
    // A Depths boss's Cursed Ground stops all Life Regeneration.
    if (uniqueStat("regenToArmour") || uniqueStat("noRegen") || depthsCursed() || noLifeRegenFromPath() || getPassiveStats().zealotsOath) return 0;
    return lifeRegenBeforeOath() + esLifeRegen()
}

// Witch: Life regeneration from her maximum Energy Shield, at most WITCH_ES_REGEN_MAX of maximum Life per second.
// Only real Life regeneration: Zealot's Oath and Glutton's Maw never see it, and a CI Witch (1 Life) gets nothing.
const esLifeRegen = () => Math.min(getMaxEs() * (classes[player.classKey].esLifeRegen || 0) * (uniqueStat("esLifeRegenMore") || 1), getMaxHp() * WITCH_ES_REGEN_MAX) * (1 - mapModTotal("playerRegen") / 100);

// Zealot's Oath: the Life Regeneration you would have goes to Energy Shield instead.
function getOathEsRegen() {
    if (!getPassiveStats().zealotsOath || uniqueStat("regenToArmour") || uniqueStat("noRegen") || depthsCursed()) return 0;
    return lifeRegenBeforeOath()
}

function lifeRegenBeforeOath() {
    return getRawLifeRegen() * (getPassiveStats().unflinching > 0 ? 1 - UNFLINCHING_REGEN_LESS : 1) * (1 - brillianceValue("brl_netherbound", "less")) * (buffStacks("adrenaline") ? 1.05 : 1) * (1 + uniqueStat("regenIncreased")) + getMaxHp() * .01 * hhStacks("regenerating")
}

function getManaRegen() { return (3 + getAttribute("int") * INT_MANA_REGEN + player.town.garden * townUpgrades.garden.manaRegen + getGearStats().manaRegen + getPassiveStats().manaRegen) * (1 - mapModTotal("playerManaRegen") / 100) }

function isDualWielding() { return getEquippedItem("offhand")?.slot === "weapon" }

function hasShield() { return getEquippedItem("offhand")?.type === "Shield" }

// How much faster than its base cooldown a skill is used.
// Cosmic Pendant: increased Attack and Cast Speed for Fire, Cold and Lightning skills.
const elementalSpeed = skill => isElementalSkill(skill) ? uniqueStat("elementalSpeed") : 0;

// Attacks: the weapon's base speed × its own increased speed × Attack Speed (gear "speed" + passives, + dual-wield
// bonus). Spells: Cast Speed.
// sustained: count stacking combat bonuses (charges) at their usual full value,
// for estimates; otherwise only what you have right now.
function getSpeedMultiplier(skill = getSkillStats(player.skill), sustained = false) {
    const multiplier = skill.type === "spell" ?
        (1 + castSpeedIncrease(sustained) + elementalSpeed(skill) + POWER_SPEED / 100 * powerCharges(sustained) + (skill.effects?.powerSpeed || 0) * powerCharges(sustained)) * (1 - brillianceValue("brl_ritualFocus", "slow")) * (1 - runeStat("castSpeedLess")) :
        getGearStats().weaponBaseSpeed * (uniqueStat("longSwing") ? 1 : getGearStats().weaponLocalSpeed * (1 + attackSpeedIncrease(skill, sustained))) * (1 + uniqueStat("attackSpeedMore")) * attackSpeedMore() * (1 - runeStat("attackSpeedLess"));
    return Math.max(.25, multiplier * (1 - mapModTotal("playerSpeed") / 100))
}

// Increased Attack Speed added together (Headlong turns half of it into Physical Damage).
function attackSpeedIncrease(skill = getSkillStats(player.skill), sustained = false) {
    const gear = getGearStats(),
        passives = getPassiveStats();
    return gear.speed / 100 + passives.attackSpeed + runeStat("speed") + (isDualWielding() ? passives.dualWieldSpeed + uniqueStat("dualWieldSpeed") : 0) - (hasHeaveTheEarth() ? brillianceValue("brl_heaveTheEarth", "speed") : 0) + uniqueStat("attackSpeedIncreased") + uniqueStat("actionSpeedIncreased") + elementalSpeed(skill) + KNELL_SPEED * knellTolls(sustained) + FRENZY_SPEED / 100 * frenzyCharges(skill, sustained) + (skill.effects?.enduranceSpeed || 0) * enduranceCharges(sustained) + (skill.effects?.momentum && !sustained && buffStacks("momentum") ? skill.effects.momentum.speed : 0) + (buffStacks("adrenaline") ? .2 : 0) + .15 * hhStacks("hasty") + brillianceValue("brl_afterimage", "share") * evasionIncrease()
        // Khaulia War-Sash (stacks on kill), Hastened Gait (after an Evade), Makoan Tide-Walkers (per Endurance Charge).
        + uniqueStat("killSpeedStacks") * Math.min(WAR_SASH_STACKS, buffStacks("warSash")) + (buffStacks("evadeHaste") ? uniqueStat("evadeHaste") : 0) + Math.min(TIDE_WALKER_SPEED_MAX, uniqueStat("enduranceSpeed") * enduranceCharges(sustained))
}
const WAR_SASH_STACKS = 5, WAR_SASH_SECONDS = 6, EVADE_HASTE_SECONDS = 3, TIDE_WALKER_SPEED_MAX = .2;

// "More" Attack Speed from the Rampage keystone and Brilliance end nodes (and their downsides).
function attackSpeedMore() {
    return (1 + getPassiveStats().attackSpeedMore) * (usingShortBlade() ? 1 + brillianceValue("brl_fistsOfFlurry", "speed") : 1) * (1 - brillianceValue("brl_poisebreaker", "slow")) * (1 - brillianceValue("brl_bloodletter", "slow")) * (usingBow() ? 1 - brillianceValue("brl_deliberateDraw", "slow") : 1)
}

// Increased Cast Speed, without Power Charges (the Witch's Power Charge chance scales from this).
function castSpeedIncrease(sustained = false) {
    const gear = getGearStats();
    return gear.castSpeed / 100 + getPassiveStats().castSpeed + uniqueStat("castSpeedIncreased") + uniqueStat("actionSpeedIncreased") + KNELL_SPEED * knellTolls(sustained) + .15 * hhStacks("hasty") + runeStat("speed") + uniqueStat("minionSpellSpeed") * activeMinions()
}

function getSkillInterval(skill = getSkillStats(player.skill), sustained = false) { return skill.cooldown / getSpeedMultiplier(skill, sustained) }

// Weapon base speed is paid back per hit: an attack's hit (and Mana cost) scales by the uses per second a speed-1
// weapon would make over the uses this weapon makes, both under the MAX_ATTACKS_PER_TICK cap, so damage per second
// stays put and a capped build loses nothing. Own increased speed (local mods) is never paid back.
function weaponPaceScale(skill = getSkillStats(player.skill), sustained = false) {
    const base = getGearStats().weaponBaseSpeed;
    if (skill.type === "spell" || base === 1) return 1;
    const uses = 1000 / getSkillInterval(skill, sustained);
    return Math.min(MAX_ATTACKS_PER_TICK, uses / base) / Math.min(MAX_ATTACKS_PER_TICK, uses)
}
// Per-hit chances (Stagger) scale against the base speed, so slow weapons Stagger as often each second.
const weaponHitChanceScale = skill => skill.type === "spell" ? 1 : 1 / getGearStats().weaponBaseSpeed;

// Action Points gained each 1000ms combat tick: ACTION_COST × the skill's base uses per second
// (1000 / cooldown) × attack/cast speed. Whole numbers, so the pool never drifts from float error.
function getActionPointsPerTick(skill = getSkillStats(player.skill), sustained = false) {
    return Math.round(ACTION_COST * 1000 / getSkillInterval(skill, sustained))
}

// Rune of Sacrifice adds a share of maximum Mana to every use (even a free one); without the Mana, it takes
// the same share of maximum Life instead (SACRIFICE_LIFE_SHARE, performPlayerAttack).
const SACRIFICE_LIFE_SHARE = 1;
const sacrificeManaCost = () => Math.round(getMaxMana() * runeStat("sacrificeCost"));

// Costs paid with Life (Rune of Sacrifice, The Novastaff): a share of maximum Life, or of maximum Energy Shield
// with Chaos Inoculation, and never the last point of it.
const lifeCostPool = () => hasChaosInoculation() ? "es" : "hp",
    lifeCostOf = share => Math.ceil((hasChaosInoculation() ? getMaxEs() : getMaxHp()) * share),
    canPayLifeCost = share => player[lifeCostPool()] - lifeCostOf(share) >= 1;
function payLifeCost(share) {
    if (!canPayLifeCost(share)) return false;
    player[lifeCostPool()] -= lifeCostOf(share);
    return true
}
function getManaCost(skill = getSkillStats(player.skill)) {
    const sacrifice = sacrificeManaCost();
    if (uniqueStat("elementalFree") && isElementalSkill(skill)) return sacrifice;
    return sacrifice + Math.max(0, Math.round(skill.mana * weaponPaceScale(skill) * (1 - Math.min(.5, getPassiveStats().manaCostReduction + getGearStats().manaCostReduction + runeStat("manaCost"))) * (skill.type === "spell" ? 1 - uniqueStat("spellCostLess") : 1) * brillianceCostMore()))
}

// What you can spend on skills: Mana, plus Energy Shield with Eldritch Battery.
// Blood Magic: Life instead, never your last point of it.
function getSkillResource() { return usingBloodMagic() ? Math.max(0, player.hp - 1) : player.mana + (brillianceRank("brl_eldritchBattery") ? player.es : 0) }

// Pays a skill cost: Eldritch Battery takes it from Energy Shield first.
function paySkillCost(cost) {
    if (usingBloodMagic()) { player.hp -= cost; return }
    if (brillianceRank("brl_eldritchBattery")) {
        const fromEs = Math.min(player.es, cost);
        player.es -= fromEs;
        cost -= fromEs
    }
    player.mana -= cost
}

// Damage effectiveness: each hit is scaled by the skill's base (unmastered) cooldown in seconds,
// so a 0.5s skill hits for half as much as a 1s skill. Using a skill more often therefore doesn't
// raise damage per second by itself; coefficient, flat damage, mana cost and element do.
// Faster cooldowns from mastery and attack/cast speed still raise damage per second.
// Slower skills hit harder per hit, but not fully in proportion to their cooldown (exponent < 1),
// so a slow skill's bigger coefficient isn't a free damage-per-second gain.
const SKILL_SPEED_SCALE_EXPONENT = .85;

function getSkillDamageScale(skill) {
    return ((skill.baseCooldown ?? skill.cooldown) / 1000) ** SKILL_SPEED_SCALE_EXPONENT * (skill.effectiveness ?? 1)
}

// Total STR / DEX / INT from class, gear and passives.
function getAttribute(stat) {
    // The Polymath's raises every attribute by a percentage.
    // Jewels add % increased Strength, Dexterity or Intelligence on top (Path of Corruption: Strength too).
    const total = key => Math.floor((classes[player.classKey][key] + (getGearStats()[key] || 0) + (getPassiveStats()[key] || 0) + (key === "int" ? uniqueStat("intFlat") : 0) + uniqueStat("attributesFlat") + (key === "dex" && brillianceRank("brl_windDancer") ? 50 : 0)) * (1 + getGearStats().globalAttributes / 100 + getGearStats()[`${key}Pct`] + (key === "str" ? uniqueStat("strIncreased") : 0)) * tormentScale(TORMENT_PLAYER_POWER));
    // Makoan Ward converts all Intelligence into Strength.
    if (uniqueStat("intToStr")) {
        if (stat === "int") return 0;
        if (stat === "str") return total("str") + total("int")
    }
    return total(stat)
}

// Critical Strike Chance before Hunter's Mark's cap and Lucky rolls. A Keystone that stops crits (Resolute
// Technique) makes it 0 for everything that reads it, so a "can't crit" cost is never paid twice.
function rawCritChance(skill = getSkillStats(player.skill), sustained = false) {
    if (cannotCrit()) return 0;
    const passives = getPassiveStats(),
        spellMore = skill.type === "spell" ? 1 + passives.spellCritMore : 1; // Glass Cannon
    return clamp((classes[player.classKey].crit + getGearStats().crit + getGearStats().surgeon + passives.crit + (skill.type === "spell" ? passives.spellCrit : 0) + uniqueStat("critFlat") + runeStat("crit") + 10 * hhStacks("deadeye") + (skill.effects?.critBonus || 0) + POWER_CRIT * powerCharges(sustained)) * spellMore * (1 + uniqueStat("critIncreased")), 0, 100)
}

// Hunter's Mark: Bow Attack crit chance above the cap becomes Critical Damage.
const huntersMarkActive = skill => brillianceRank("brl_huntersMark") > 0 && skill.type !== "spell" && usingBow();

function getCritChance(skill = getSkillStats(player.skill), sustained = false) {
    if (uniqueStat("noCrit") || cannotCrit()) return 0;
    let chance = rawCritChance(skill, sustained);
    if (huntersMarkActive(skill)) chance = Math.min(chance, brillianceValue("brl_huntersMark", "cap", false));
    // Hoarfrost Arrow: increased Critical Strike Chance against Chilled enemies (it Chills its own target, so estimates count it).
    if (skill.effects?.chilledCrit && (sustained || statusStacks("chill"))) chance = Math.min(100, chance * (1 + skill.effects.chilledCrit));
    // Rune of Ruin halves it.
    if (runeStat("critHalved")) chance /= 2;
    // The Rune of Fortune: Lucky (rolled twice, the better kept).
    // Hunter's Vigil: Lucky while at maximum Frenzy Charges.
    if (getPassiveStats().luckyCrit || runeStat("luckyCrit") || (uniqueStat("frenzyLuckyCrit") && atMaxCharges(frenzyCharges(skill, sustained), maxFrenzyCharges(), sustained))) chance = Math.round(1000 * (1 - (1 - chance / 100) ** 2)) / 10;
    return chance
}

const CRIT_MULTIPLIER = 1.7;

// Plague Coil: the part above 100% is cut.
function getCritMultiplier(sustained = false, skill = getSkillStats(player.skill)) {
    // Elemental Overload: Critical Strikes deal no extra damage.
    if (getPassiveStats().elementalOverload) return 1;
    const multi = CRIT_MULTIPLIER + runeStat("critMulti") + runeStat("critPerChance") * Math.max(0, rawCritChance(skill, sustained) - 25) + getPassiveStats().critMulti + getGearStats().critMulti + uniqueStat("critMulti") + getGearStats().surgeonCritDamage / 100 + huntersMarkMulti(skill, sustained);
    // Deadeye: Critical Strikes deal more damage (after Plague Coil's cut).
    return (1 + (multi - 1) * (1 - brillianceValue("brl_plagueCoil", "cut"))) * (1 + getPassiveStats().critMore)
}

// Hunter's Mark: Critical Damage from the crit chance over its cap.
function huntersMarkMulti(skill, sustained = false) { return huntersMarkActive(skill) ? brillianceValue("brl_huntersMark", "rate") * Math.max(0, rawCritChance(skill, sustained) - brillianceValue("brl_huntersMark", "cap", false)) : 0 }

// Damage of hits that don't crit: Deadeye's old penalty stat and Hunter's Mark.
function nonCritFactor(skill = getSkillStats(player.skill)) { return (1 - getPassiveStats().nonCritPenalty) * (huntersMarkActive(skill) ? 1 - brillianceValue("brl_huntersMark", "less") : 1) }

const usingShortBlade = () => SHORT_BLADES.includes(getEquippedItem("weapon")?.type);

// Base damage a spell starts from before Spell Damage from gear, passives and the Cult.
function getSpellBase() { return 4 + Math.floor(getEffectiveLevel() / 2) + uniqueStat("spellBaseFlat") }

// ----- Damage conversion -----
// A Physical skill can convert part of its damage to other types: first its own `convert` shares, then
// Physical-to-X conversion from gloves and jewels. Conversion stops at 100%: if gear asks for more than the
// Physical damage left, its shares shrink to fit, so going over gives nothing. Like PoE 1, converted damage
// is still scaled by Physical increases as well as its new type's (see calculateHitDamage); its on-hit
// effects and the colour it shows in are the new type's.
const CONVERT_ELEMENTS = ["Lightning", "Fire", "Cold", "Chaos"];

// Each damage type's share of a skill's hits, e.g. { Physical: .5, Lightning: .5 }.
// Path of Corruption (chaosOnly): every hit is all Chaos, keeping its own type's increases (calculateHitDamage).
function damageSplit(skill) {
    if (uniqueStat("chaosOnly")) return { Chaos: 1 };
    if (skill.element !== "Physical") return { [skill.element]: 1 };
    // Rune of the Anvil: no conversion and no gain at all.
    if (runeStat("noConvert")) return { Physical: 1 };
    const gear = getGearStats(),
        split = { Physical: 1 },
        convert = (element, share) => {
            if (share <= 0) return;
            split[element] = (split[element] || 0) + share;
            split.Physical -= share
        };
    // The skill's own conversion goes first, so a rune's can't take its share (Rune of Kindling on Ice Shot stays Cold).
    const own = skill.ownConvert || {};
    CONVERT_ELEMENTS.forEach(element => convert(element, Math.min(own[element] || 0, split.Physical)));
    CONVERT_ELEMENTS.forEach(element => convert(element, Math.min((skill.effects?.convert?.[element] || 0) - (own[element] || 0), split.Physical)));
    // Rune of the Alloy: to the element with the most increased damage (Fire wins a tie, then Cold).
    if (runeStat("alloyConvert")) {
        const passives = getPassiveStats(), best = ["Fire", "Cold", "Lightning"].reduce((top, element) => elementIncreased(element, gear, passives) > elementIncreased(top, gear, passives) + 1e-9 ? element : top);
        convert(best, Math.min(runeStat("alloyConvert"), split.Physical))
    }
    // Unique conversion (physToX effects) counts as gear conversion.
    const gearConvert = element => (gear[`physTo${element}`] || 0) + uniqueStat(`physTo${element}`),
        fromGear = CONVERT_ELEMENTS.reduce((sum, element) => sum + gearConvert(element), 0),
        fit = fromGear > split.Physical ? split.Physical / fromGear : 1;
    CONVERT_ELEMENTS.forEach(element => convert(element, gearConvert(element) * fit));
    // Serpent's Fang / Storm Fangs: gain a share of the Physical left as extra Chaos / Lightning (shares stay
    // normalised; physicalGain() is the extra damage on top).
    const gains = physicalGains(split.Physical);
    if (gains.total > 0) {
        Object.entries(gains.types).forEach(([element, share]) => split[element] = (split[element] || 0) + share);
        Object.keys(split).forEach(element => split[element] /= 1 + gains.total)
    }
    if (split.Physical < 1e-9) delete split.Physical;
    return split
}

// Extra damage gained as other types from a Physical share (Brilliance: Serpent's Fang, Storm Fangs).
function physicalGains(physical) {
    const types = {};
    if (physical > 0 && brillianceRank("brl_serpentsFang")) types.Chaos = physical * brillianceValue("brl_serpentsFang", "gain");
    if (physical > 0 && brillianceRank("brl_stormFangs") && usingShortBlade()) types.Lightning = physical * brillianceValue("brl_stormFangs", "gain");
    return { types, total: Object.values(types).reduce((sum, share) => sum + share, 0) }
}

// The extra damage a Physical skill gains as other types: 0.3 → its hits deal 30% more in total.
// damageSplit divided its shares by (1 + P × rate), P the Physical left; this recovers P × rate.
function physicalGain(skill) {
    const rate = physicalGains(1).total;
    if (skill.element !== "Physical" || rate <= 0 || runeStat("noConvert")) return 0;
    const shown = damageSplit(skill).Physical || 0;
    return shown * rate / Math.max(1e-9, 1 - shown * rate)
}


// The type a skill's hits mostly deal (Physical wins a tie), for log text and colour.
const mainElement = skill => Object.entries(damageSplit(skill)).reduce((best, entry) => entry[1] > best[1] + 1e-9 ? entry : best)[0];

// Increased damage that applies to one damage type (attack: also Elemental Damage with Attack Skills).
function elementIncreased(element, gear, passives, attack = false) {
    // Idol of the Canine: 1% increased Physical Damage per 1% of Life missing.
    if (element === "Physical") return physicalIncreased(gear, passives);
    const key = element.toLowerCase();
    return (gear[key] || 0) + (passives[key] || 0) + runeStat(key) + (element === "Chaos" ? uniqueStat("chaosIncreased") : 0) + (element !== "Chaos" ? passives.elemental + gear.elemental + runeStat("elemental") + (attack ? gear.attackElemental : 0) : 0)
}

// Increased Physical Damage. Headlong adds a share of increased Attack Speed.
function physicalIncreased(gear = getGearStats(), passives = getPassiveStats()) {
    const own = gear.physical + passives.physical + runeStat("physical") + uniqueStat("physIncreased") + (uniqueStat("missingLifePhys") ? uniqueStat("missingLifePhys") * clamp(1 - currentLife() / getMaxHp(), 0, 1) : 0)
        + (brillianceRank("brl_headlong") ? brillianceValue("brl_headlong", "share") * Math.max(0, attackSpeedIncrease(getSkillStats(player.skill), true)) : 0);
    return own
}

// Path of Corruption: Attacks gain STR_CHAOS_MIN to STR_CHAOS_MAX added Chaos Damage per STR_CHAOS_PER Strength.
const STR_CHAOS_PER = 10, STR_CHAOS_MIN = 1, STR_CHAOS_MAX = 10;
function strChaosDamage(average = false) {
    const steps = uniqueStat("strChaos") ? Math.floor(getAttribute("str") / STR_CHAOS_PER) : 0;
    if (!steps) return 0;
    return average ? steps * (STR_CHAOS_MIN + STR_CHAOS_MAX) / 2 : roll(steps * STR_CHAOS_MIN, steps * STR_CHAOS_MAX)
}

// Attribute-stacking Keystones (Might Unbound, Flowing Form, Mind Ascendant): ATTR_KEYSTONE_RATE increased Damage per
// ATTR_KEYSTONE_PER of their attribute above ATTR_KEYSTONE_FLOOR, with no cap (stacking grows without limit).
const ATTR_KEYSTONES = { mightUnbound: "str", flowingForm: "dex", mindAscendant: "int" },
    ATTR_KEYSTONE_FLOOR = 250, ATTR_KEYSTONE_PER = 5, ATTR_KEYSTONE_RATE = .01;
function attributeKeystoneDamage() {
    const passives = getPassiveStats();
    return Object.entries(ATTR_KEYSTONES).reduce((sum, [key, stat]) => sum + (passives[key] ? Math.floor(Math.max(0, getAttribute(stat) - ATTR_KEYSTONE_FLOOR) / ATTR_KEYSTONE_PER) * ATTR_KEYSTONE_RATE : 0), 0)
}

// Attribute-stacking Uniques: "<Element> Attacks / Spells gain 1 to N added <Element> Damage per ATTR_ADDED_PER <attribute>",
// counted by the hit's share of that element (a skill that deals none of it gains nothing). Minions gain nothing.
const ATTR_ADDED = { strFireAttack: ["str", "Fire", "attack"], strLightningAttack: ["str", "Lightning", "attack"], dexLightningAttack: ["dex", "Lightning", "attack"],
        dexColdAttack: ["dex", "Cold", "attack"], intLightningSpell: ["int", "Lightning", "spell"], intFireSpell: ["int", "Fire", "spell"] },
    ATTR_ADDED_PER = 10;
function attributeAddedDamage(skill, split, average = false) {
    if (skill.minion) return 0;
    return Object.entries(ATTR_ADDED).reduce((sum, [key, [stat, element, type]]) => {
        const max = uniqueStat(key);
        if (!max || !split[element] || (skill.type === "spell") !== (type === "spell")) return sum;
        const steps = Math.floor(getAttribute(stat) / ATTR_ADDED_PER);
        return sum + split[element] * (average ? steps * (1 + max) / 2 : roll(steps, steps * max))
    }, 0)
}

// War-God's Morningstar: Attacks gain STR_PHYS_ADDED Physical Damage per ATTR_ADDED_PER Strength. Minions gain nothing.
const STR_PHYS_ADDED = [5, 10];
function strPhysAttackDamage(average = false) {
    if (!uniqueStat("strPhysAttack") || skills[player.skill]?.minion) return 0;
    const steps = Math.floor(getAttribute("str") / ATTR_ADDED_PER) * uniqueStat("strPhysAttack");
    return average ? steps * (STR_PHYS_ADDED[0] + STR_PHYS_ADDED[1]) / 2 : roll(steps * STR_PHYS_ADDED[0], steps * STR_PHYS_ADDED[1])
}
// Will of the Cosmos: overcapMore more Damage per OVERCAP_STEP% of Fire, Cold, Lightning and Chaos Resistance over their caps.
const OVERCAP_STEP = 3;
function overcapMore() {
    if (!uniqueStat("overcapMore")) return 1;
    const res = getResistances(), over = ["fire", "cold", "lightning", "chaos"].reduce((sum, type) => sum + Math.max(0, res.raw[type] - res.max[type]), 0);
    return 1 + uniqueStat("overcapMore") * Math.floor(over / OVERCAP_STEP)
}
// A charge count at its maximum. Estimates hold average charges, so they count from half a charge short.
const atMaxCharges = (count, max, sustained = false) => max > 0 && count >= max - (sustained ? .5 : 1e-9);

// Rune of the Kindled Beam's full beam counts for roughly this share of damage in averaged estimates.
const EXECUTE_SHARE = .35;

// The one place player hit damage is calculated, used by both combat and the stat preview.
//   mode "roll"    — random weapon roll and ±14% variance (real attacks), conditions checked against `target`
//   mode "average" — expected value of those rolls (preview / DPS / simulation)
// Critical strikes are applied separately (see landHit and getDpsBreakdown).
//
// Attacks: class weapon roll + Physical Damage to Attacks (your weapon's damage, gear, passives, Blacksmith).
// Spells:  spell base (grows with level) + Spell Damage (gear, passives, Cult). Attack damage never applies.
// Then: × (stat × coefficient + flat) scaling, × (1 + all "increased" % bonuses added together).
// Single-target skills (no `target`) deal SINGLE_TARGET_MORE more damage, since they never hit the rest of a pack.
function calculateHitDamage(skill, mode = "roll", target = enemy) {
    const base = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats(),
        average = mode === "average",
        isSpell = skill.type === "spell",
        weapon = getEquippedItem("weapon"),
        addedChaos = isSpell ? 0 : strChaosDamage(average),
        // Immovable: Strength adds less to skill damage.
        statValue = getAttribute(skill.stat) * (skill.stat === "str" ? 1 - brillianceValue("brl_chargemaster", "less") : 1) * (1 + runeStat("attributeMore"));
    const weaponRoll = average ? (base.minDamage + base.maxDamage) / 2 : roll(base.minDamage, base.maxDamage),
        hitBase = isSpell ?
            getSpellBase() + gear.spellDamage + passives.spellDamage + player.town.cult * townUpgrades.cult.damage + shockedKillDamage(average) + (skill.minionType ? getTotalMana() * minionTypes[skill.minionType].manaDamage : 0) + (skill.effects?.esDamage ? getMaxEs() * skill.effects.esDamage : 0) + runeAddedDamage() :
            weaponRoll + gear.damage + passives.damage + player.town.blacksmith * townUpgrades.blacksmith.damage + uniqueStat("flatPhysAttack") + strPhysAttackDamage(average) + shockedKillDamage(average) + (uniqueStat("physPerArmour") ? Math.floor(getArmour() * uniqueStat("physPerArmour")) : 0) + (skill.effects?.armourDamage ? getArmour() * skill.effects.armourDamage : 0) + defenceDamage(skill) + runeAddedDamage() + addedChaos;
    const split = damageSplit(skill);
    let damage = (hitBase + attributeAddedDamage(skill, split, average) + statValue * skill.coefficient + skill.flat) * getSkillDamageScale(skill);
    if (!average) damage *= .86 + Math.random() * .28;
    // Echortiat (with another Depths Unique): more Spell Damage per living member of the pack.
    const packMembers = target && !target.boss ? packBarLife(target).filter(life => life >= 1).length : 0;
    let increased = (isSpell ? gear.spell + passives.spell + uniqueStat("spellIncreased") + uniqueStat("spellPerPackMember") * packMembers + uniqueStat("spellPerPower") * powerCharges(average) + uniqueStat("spellPerEs") * Math.floor(getMaxEs() / 400) + uniqueStat("minionSpellSpeed") * activeMinions() : 0) + milestoneBonus() + passives.damageIncreased + runeStat("damage") + uniqueStat("damageIncreased") + gear.globalDamage / 100 + uniqueStat("globalDamage") + CHARGE_DAMAGE / 100 * chargeCount(skill, average);
    if (!isSpell) increased += gear.attackDamage;
    increased += attributeKeystoneDamage();
    // Damage converted from Physical keeps Physical increases and adds its new type's (PoE 1 style).
    if (skill.element === "Physical") increased += elementIncreased("Physical", gear, passives);
    // Path of Corruption: an elemental skill's hits turn to Chaos the same way, keeping their element's increases.
    else if (skill.element !== "Chaos" && uniqueStat("chaosOnly")) increased += elementIncreased(skill.element, gear, passives, !isSpell);
    increased += Object.entries(split).reduce((sum, [element, share]) => element === "Physical" ? sum : sum + share * elementIncreased(element, gear, passives, !isSpell), 0);
    // A skill's own conversion (not gear's or a rune's) keeps its type's increases even when Rune of the Anvil
    // or Path of Corruption stops that conversion: an Anvil Molten Strike adds Fire and Physical increases.
    Object.entries(skill.ownConvert || {}).forEach(([element, share]) => { if (!split[element]) increased += share * elementIncreased(element, gear, passives, !isSpell) });
    if (!isSpell && weapon?.hands === 2) increased += passives.twoHandDamage + (weapon.type !== "Bow" ? passives.twoHandMeleeDamage : 0);
    if (!isSpell && weapon?.hands === 1) increased += passives.oneHandDamage;
    if (!isSpell && weapon?.type === "Bow") increased += passives.bowDamage;
    increased += prestigeActivityDamage(target, passives);
    if (average) increased += passives.executeDamage * LOW_LIFE;
    else {
        if (enemyOnLowLife(target)) increased += passives.executeDamage;
        if (onLowLife()) increased += passives.lowLifeDamage + uniqueStat("lowLifeDamage");
        if (split.Chaos && buffStacks("brokenFaith")) increased += uniqueStat("brokenFaith") * split.Chaos;
    }
    return damage * Math.max(0, 1 + increased) * uniqueHitMore(skill, average) * keystoneHitMore(skill, split, average) * (1 + (classes[player.classKey].damageMore || 0)) * (1 - mapModTotal("playerDamage") / 100) * uniqueStat("damageMore") * (1 + gear.twistedDamageMore / 100) * (isElementalSkill(skill) ? 1 + uniqueStat("elementalMore") : 1) * hhDamageMore() * (1 + KNELL_DAMAGE * knellTolls(average)) * (1 + uniqueStat("enduranceDamageMore") * enduranceCharges(average)) * (skill.tags?.includes("Melee") ? 1 + uniqueStat("meleeEnduranceMore") * enduranceCharges(average) : 1) * overcapMore() * (1 + uniqueStat("frenzyDamageMore") * frenzyCharges(skill, average)) * (skill.effects?.shieldMore && hasShield() ? 1 + skill.effects.shieldMore : 1) * (skill.effects?.blockMore ? 1 + skill.effects.blockMore * getBlockChance() : 1) * (skill.target ? 1 : 1 + SINGLE_TARGET_MORE) * statStackMore(skill) * (1 + physicalGain(skill)) * brillianceDamageMore(skill, split, target, average) * runeMoreFactor(skill, average, split) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore() * prestigeDamageMore() * weaponPaceScale(skill, average)
}

// Unique "more" damage on hits (New Uniques, 25 November 2026). Each reads one item, so copies never stack:
// the Unbent Oath (crit chance becomes more Damage), Tidewall of Tare (Block, for skills that need a shield),
// Headsman's Reckoning (Armour), The Long Swing (increased Attack Speed) and Tarefall Siegemail (Fortify).
const LONG_SWING_MORE_MIN = .25, LONG_SWING_MORE_MAX = 3, OATH_MORE_MAX = .75, HEADSMAN_MORE_MAX = .4;
function uniqueHitMore(skill, average = false) {
    const attack = skill.type !== "spell";
    let more = 1;
    if (uniqueStat("critToMore")) more *= 1 + Math.min(OATH_MORE_MAX, uniqueStat("critToMore") * rawCritChance(skill, average) / 100);
    if (uniqueStat("shieldSkillBlockMore") && skills[player.skill]?.needsShield) more *= 1 + uniqueStat("shieldSkillBlockMore") * getBlockChance() / 100;
    if (!attack) return more;
    if (uniqueStat("armourAttackMore")) more *= 1 + Math.min(HEADSMAN_MORE_MAX, getArmour() / uniqueStat("armourAttackMore") / 100);
    if (uniqueStat("longSwing")) more *= clamp(1 + uniqueStat("longSwing") * (attackSpeedIncrease(skill, average) + getGearStats().weaponLocalSpeed - 1), LONG_SWING_MORE_MIN, LONG_SWING_MORE_MAX);
    if (uniqueStat("fortifyAttackMore") && (buffStacks("fortify") || (average && canFortify(skill)))) more *= 1 + uniqueStat("fortifyAttackMore") * (1 - fortifyTaken(true));
    return more
}

// Brilliance "more" damage on hits: weapon/skill-type multipliers, then each damage type's share of its own.
function brillianceDamageMore(skill, split = damageSplit(skill), target = null, average = false) {
    if (!player.brilliancePath) return 1;
    const isSpell = skill.type === "spell",
        bow = !isSpell && usingBow();
    let more = 1;
    if (!isSpell) more *= brillianceStacker("brl_bloodPrice") * brillianceStacker("brl_phantomEdge") * mountainsWeightMore();
    if (bow) more *= (1 + brillianceValue("brl_deliberateDraw", "more")) * (skill.target ? 1 - brillianceValue("brl_calledShot", "less") : 1 + brillianceValue("brl_calledShot", "more")) * brillianceStacker("brl_eaglesPatience") * (1 - brillianceValue("brl_stormFangs", "less")) * (1 - brillianceValue("brl_fistsOfFlurry", "less"));
    if (isSpell) more *= Math.min(1 + brillianceValue("brl_ancientLeylines", "max"), brillianceStacker("brl_ancientLeylines")) * (1 + brillianceValue("brl_ritualFocus", "more"));
    if (!average && target?.boss) more *= 1 - brillianceValue("brl_corpseDetonation", "less");
    // Per damage type: Elemental (Fire, Cold, Lightning) and Chaos.
    const sovereign = isSpell && brillianceRank("brl_elementalSovereignty") ? 1 + brillianceValue("brl_elementalSovereignty", "per") * Math.max(0, Math.min(...["fire", "cold", "lightning"].map(type => getResistances().max[type])) - BASE_MAX_RES) : 1,
        elemental = sovereign * (1 - brillianceValue("brl_witheringPresence", "less")) * brillianceStacker("brl_arcaneConduit"),
        chaos = (1 - brillianceValue("brl_arcaneConduit", "less")) * brillianceStacker("brl_netherbound") * brillianceStacker("brl_venomblood");
    // Warchief's Rage: Melee Hits deal more Fire and Cold damage.
    const rage = skill.tags?.includes("Melee") ? 1 + brillianceValue("brl_warchiefsRage", "more") : 1;
    return more * Object.entries(split).reduce((sum, [element, share]) => sum + share * (element === "Chaos" ? chaos : element === "Physical" ? 1 : elemental * (element === "Fire" || element === "Cold" ? rage : 1)), 0)
}

// Mountain's Weight: more Attack damage per 10 Strength, up to its cap.
function mountainsWeightMore() {
    if (!brillianceRank("brl_mountainsWeight")) return 1;
    return 1 + Math.min(brillianceValue("brl_mountainsWeight", "max"), brillianceValue("brl_mountainsWeight", "per") * Math.floor(getAttribute("str") / 10))
}

// Bloodfire Slam and Phantom Lash add a share of your maximum Life or Evasion Rating to the attack's base damage.
const defenceDamage = skill => (skill.effects?.lifeDamage ? getMaxHp() * skill.effects.lifeDamage : 0) + (skill.effects?.evasionDamage ? getEvasion() * skill.effects.evasionDamage : 0) + (skill.effects?.evasionRootDamage ? Math.sqrt(getEvasion()) * skill.effects.evasionRootDamage : 0);
// Stat stackers: statMore more damage per STAT_STACK_POINTS of the skill's own attribute.
const statStackMore = skill => 1 + (skill.effects?.statMore || 0) * Math.floor(getAttribute(skill.stat) / STAT_STACK_POINTS);

// Makoan Mirror: 1 to 15 added Lightning Damage per Shocked kill recently (SHOCKED_KILL_MAX at most;
// estimates use 60% of the maximum).
function shockedKillDamage(average = false) {
    if (!uniqueStat("shockedKillLightning")) return 0;
    const stacks = average ? Math.round(SHOCKED_KILL_MAX * .6) : Math.min(buffStacks("shockedKills"), SHOCKED_KILL_MAX);
    let total = 0;
    for (let i = 0; i < stacks; i++) total += average ? 8 : roll(1, 15);
    return total
}


function getDamagePreview() { return Math.floor(calculateHitDamage(getSkillStats(player.skill), "average")) }

// Expected damage per second (see getDpsBreakdown).
// Steady unless `live` (the Character Panel's figure: charges and buffs you hold right now).
function getDpsEstimate(live = false) { return Math.floor((live ? getDpsBreakdown() : steadily(getDpsBreakdown)).total) }

// Chance a skill use repeats: Double Cast / Strike, the Idol of the Fox, runes, Bone Commander (together at most
// MAX_REPEAT_CHANCE), plus Twin Arrows' own roll.
const MAX_REPEAT_CHANCE = .75;
function repeatChance(skill) {
    const passives = getPassiveStats();
    return Math.min(MAX_REPEAT_CHANCE, (skill.type === "spell" ? passives.doubleCast + uniqueStat("foxEcho") + uniqueStat("novaRepeat") : passives.doubleStrike + (getEquippedItem("weapon")?.type === "Bow" ? passives.bowDoubleStrike : 0) + (skill.tags?.includes("Melee") ? passives.meleeDoubleStrike : 0)) + runeRepeat(skill) + (skill.minion ? brillianceValue("brl_boneCommander", "chance") : 0))
}
function extraHitChance(skill, sustained = true) { return repeatChance(skill) + (skill.type === "spell" ? clutchRepeat(skill, sustained) : twinArrowChance()) }
// Archmage's Clutch: at maximum Power Charges every Spell repeats once more (outside MAX_REPEAT_CHANCE).
const clutchRepeat = (skill, sustained = false) => skill.type === "spell" && uniqueStat("maxPowerRepeat") && atMaxCharges(powerCharges(sustained), maxPowerCharges(), sustained) ? 1 : 0;

// ----- Defences -----

// Armour reduces a hit by armour / (armour + C × hit). C falls with the attacker's level, from 7.5
// against level-1 monsters to 2.5 against the top map tier, so Armour matters more as hits grow.
const ARMOUR_C_START = 7.5,
    ARMOUR_C_END = 2.5,
    MAX_ARMOUR_REDUCTION = .75,
    BASE_MAX_RES = 75,
    MIN_RES = -100, // below 0%, resistances add damage taken (as in PoE)
    MAX_BLOCK = 75,
    MAX_DAMAGE_REDUCTION = .5,
    HIT_TAKEN_FLOOR = .30;

// Block before the cap: shields give block; passive block only counts while holding a shield.
// Drowned Warden's Shield: +1% per DEPTHS_BLOCK_PER_ES_REGEN% of maximum Energy Shield regenerated per second.
const DEPTHS_BLOCK_PER_ES_REGEN = 1.5, DEPTHS_ES_REGEN_BLOCK_MAX = 12;
const esRegenBlock = () => uniqueStat("blockPerEsRegen") && getMaxEs() > 0 ? Math.min(DEPTHS_ES_REGEN_BLOCK_MAX, Math.floor(esRecoveryRate() * 100 / DEPTHS_BLOCK_PER_ES_REGEN)) : 0;

function getRawBlock() { return getGearStats().block + (hasShield() ? getPassiveStats().block : 0) + uniqueStat("blockFlat") + runeStat("blockFlat") + esRegenBlock() }

// The Block cap.
function getMaxBlock() { return MAX_BLOCK }

function getBlockChance() { return getPassiveStats().blockToArmour > 0 || uniqueStat("noBlock") ? 0 : Math.round(Math.min(getMaxBlock(), getRawBlock()) * (1 - mapModTotal("playerBlock") / 100)) }

function getArmour() {
    const base = classes[player.classKey],
        passives = getPassiveStats(),
        converted = passives.blockToArmour > 0 ? getRawBlock() * passives.blockToArmour : 0,
        gear = getGearStats(),
        // Bedrock counts your Body Armour's Armour twice. Headlong halves gear Armour; Phantom Edge ignores it. || Ignore, retired.
        gearScale =  1,
        flat = base.armour + getEffectiveLevel() * base.armourPerLevel + (gear.armour + (brillianceRank("brl_unbreakable") ? gear.bodyArmour : 0)) * gearScale + passives.armour + converted;
    // Acrobatics: no Armour at all.
    if (passives.noArmour) return 0;
    // Rieuta's Petrified Stride: more Armour at full Life. Glutton's Maw: Life Regeneration becomes Armour.
    const fullLife = uniqueStat("fullLifeArmour") && atFullLife() ? uniqueStat("fullLifeArmour") : 0,
        gluttony = uniqueStat("regenToArmour") * getRawLifeRegen();
    // Iron Reflexes: your Evasion Rating counts as Armour too.
    return (usingIronReflexes() ? getEvasion() : 0) + Math.max(0, Math.round((flat + gluttony) * (1 + strengthArmourPct() + passives.armourPct + gear.armourPct + runeStat("armourPct") + auraStat("armourPct") + fullLife + gear.globalDefences / 100 + uniqueStat("globalDefences") + uniqueStat("armourIncreased")) * (1 - mapModTotal("playerArmour") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()))
}

// Resistances as totals (raw), after the zone penalty and cap (effective), and their caps.
// penalty is the elemental one, chaosPenalty the Chaos one.
function getResistances(zoneKey = player.zone) {
    const gear = getGearStats(),
        passives = getPassiveStats(),
        penalty = (zones[zoneKey]?.resPenalty || 0) + mapModTotal("playerRes"),
        chaosPenalty = (zones[zoneKey]?.chaosPenalty || 0) + mapModTotal("playerRes"),
        // Elemental Sovereignty and Frenzied Hunt move the cap; Ancestral Ward holds it at 75%.
        uncapped = BASE_MAX_RES + passives.maxRes + gear.twistedMaxRes + uniqueStat("maxResAll") + brillianceValue("brl_elementalSovereignty", "max", false) - brillianceValue("brl_frenzied", "res", false),
        elementalCap = uncapped;
    const bonus = uniqueStat("elementalResFlat") - uniqueStat("elementalResLoss") + runeStat("elementalRes") + auraStat("elementalRes") + ENDURANCE_RES * enduranceCharges() - brillianceValue("brl_elementalSovereignty", "res", false),
        raw = {
        fire: gear.fireRes + gear.elementalRes + passives.elementalRes + bonus,
        cold: gear.coldRes + gear.elementalRes + passives.elementalRes + bonus,
        lightning: gear.lightningRes + gear.elementalRes + passives.elementalRes + bonus,
        chaos: gear.chaosRes + passives.chaosRes + uniqueStat("chaosResFlat") + auraStat("chaosRes") - brillianceValue("brl_serpentsFang", "res", false)
    };
    const max = { fire: elementalCap, cold: elementalCap + uniqueStat("maxColdRes"), lightning: elementalCap, chaos: BASE_MAX_RES };
    // Mindscape penetration lowers them after the cap.
    const effective = Object.fromEntries(Object.keys(raw).map(type => [type, Math.max(MIN_RES, clamp(raw[type] - (type === "chaos" ? chaosPenalty : penalty), MIN_RES, max[type]) - mapModTotal("monsterPen"))]));
    return { raw, effective, max, penalty, chaosPenalty }
}

// ----- Evasion -----
// Evasion Rating avoids whole hits: evade chance = evasion ÷ (evasion + monster accuracy), up to MAX_EVADE %.
// Monster accuracy (monsterAccuracy) is EVASION_PER_MONSTER_LEVEL × monster level, and in the Labyrinth it
// also grows MAP_TIER_ACCURACY per tier above 1 (like monster damage) and with Infinite rank, so the same
// rating evades less against higher-level monsters and higher map tiers.
const EVASION_PER_MONSTER_LEVEL = 80,
    MAX_EVADE = 75,
    DEX_PER_EVASION_PCT = 5; // every 5 Dexterity gives 1% increased Evasion Rating

function getEvasion() {
    const base = classes[player.classKey],
        passives = getPassiveStats(),
        flat = base.evasion + getEffectiveLevel() * base.evasionPerLevel + getGearStats().evasion + passives.evasion;
    // Eagle's Patience: less.
    return Math.max(0, Math.round(flat * (1 + evasionIncrease()) * (1 - brillianceValue("brl_eaglesPatience", "less")) * (1 - mapModTotal("playerDodge") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()))
}

// Increased Evasion Rating added together (Afterimage turns a share of it into Attack Speed).
// Idol of the Feline: its own increase, and 100% more while its crit buff lasts.
function evasionIncrease() {
    const passives = getPassiveStats();
    return getGearStats().globalDefences / 100 + uniqueStat("globalDefences") + passives.evasionPct + getGearStats().evasionPct + runeStat("evasionPct") + auraStat("evasionPct") + uniqueStat("evasionIncreased") + (buffStacks("felineGrace") ? 1 : 0) + dexterityEvasionPct() + (brillianceRank("brl_windDancer") ? 1 : 0) + FRENZY_EVASION / 100 * frenzyCharges()
}

// The level of the monster you're fighting (or would fight here next).
function currentMonsterLevel() {
    if (enemy) return enemy.level;
    if (player.mapRun) return MAX_LEVEL + player.mapRun.tier;
    const zone = zones[player.zone];
    return clamp(player.level, zone.min, zone.max)
}

// Accuracy of a monster of this level. Map monsters are level MAX_LEVEL + tier (Depths: the top tier), so the
// tier comes from the level. Infinite and the Depths add the square root of their monster power, so Evasion
// falls behind more slowly than Life and damage. "monsterAccuracy" map mods add their percentage.
function monsterAccuracy(monsterLevel) {
    const tier = Math.min(MAX_MAP_TIER, Math.max(0, monsterLevel - MAX_LEVEL)),
        run = player?.mapRun,
        endless = run && (run.infinite || run.depths) ? infiniteEnemyMore(runInfiniteRank(run)) ** .5 : 1;
    // Mistwalker's Hood: less Accuracy while Mistwalk lasts (half against bosses).
    const mist = buffStacks("mistwalk") ? uniqueStat("mistwalk") * (enemy?.boss ? .5 : 1) : 0;
    return EVASION_PER_MONSTER_LEVEL * monsterLevel * (1 + MAP_TIER_ACCURACY * Math.max(0, tier - 1)) * endless * (1 + mapModTotal("monsterAccuracy") / 100) * (1 - mist)
}

// Acrobatics raises the cap (and adds a flat chance, getEvadeChance); Shadowstep makes the roll Lucky (still up to the cap).
function getMaxEvade() { return MAX_EVADE + getPassiveStats().maxEvade }

// lucky: Laak's Ghoststeps against a Physical or Chaos hit. Lucky is one flag however many sources give it.
// Laak's Sleepless Eye adds a flat chance per Frenzy Charge (up to SLEEPLESS_EVADE_MAX).
const SLEEPLESS_EVADE_MAX = 10;
function getEvadeChance(monsterLevel = currentMonsterLevel(), lucky = false) {
    const evasion = getEvasion(),
        flat = runeStat("evadeFlat") + getPassiveStats().evadeFlat + Math.min(SLEEPLESS_EVADE_MAX, uniqueStat("frenzyEvade") * frenzyCharges()); // Tare's Rune, Acrobatics
    if (evasion <= 0) return Math.round(Math.min(getMaxEvade(), flat));
    let chance = evasion / (evasion + monsterAccuracy(monsterLevel));
    if (lucky || brillianceRank("brl_shadowstep") || uniqueStat("luckyEvade")) chance = 1 - (1 - chance) ** 2;
    return Math.round(Math.min(getMaxEvade(), 100 * chance + flat))
}

// Bone Commander: more Damage Reduction per active minion (still under the cap).
function getDamageReduction() { return Math.min(MAX_DAMAGE_REDUCTION, getPassiveStats().damageReduction + (usingArmy() ? brillianceValue("brl_boneCommander", "dr") * Math.floor(armyFighting() / (brillianceValue("brl_boneCommander", "per", false) || 1)) : 0)) }

function armourHitFactor(monsterLevel) {
    const top = MAX_LEVEL + MAX_MAP_TIER;
    return ARMOUR_C_START + (ARMOUR_C_END - ARMOUR_C_START) * (clamp(monsterLevel, 1, top) - 1) / (top - 1)
}

function armourReduction(armour, hit, monsterLevel = currentMonsterLevel()) { return hit > 0 ? Math.min(MAX_ARMOUR_REDUCTION, armour / (armour + armourHitFactor(monsterLevel) * hit)) : 0 }

// Armour's reduction of a Physical hit, raised by increased Physical Damage Reduction (still capped).
// Fatebreaker: physDrFlat adds to it, still under the cap.
// Headsman's Reckoning caps the Armour part; flat reduction from items (physDrFlat, the Smoke-Censer) caps at ITEM_PHYS_DR_CAP.
function armourAndItemPhysReduction(armour, hit) { return Math.min(MAX_ARMOUR_REDUCTION, Math.min(uniqueStat("armourReductionCap") || MAX_ARMOUR_REDUCTION, armourReduction(armour, hit) * (1 + getGearStats().physReduction)) + itemPhysDr()) }
// Passives' "less Physical Damage taken from Hits" (physDr) multiplies what Armour and items leave, under the same cap.
function physicalArmourReduction(armour, hit) { return Math.min(MAX_ARMOUR_REDUCTION, 1 - (1 - armourAndItemPhysReduction(armour, hit)) * (1 - (getPassiveStats().physDr || 0))) }
const itemPhysDr = () => Math.min(ITEM_PHYS_DR_CAP, uniqueStat("physDrFlat") + uniqueStat("chaosResPhysDr") * Math.max(0, getResistances().effective.chaos) / 100);
// Ossuary Mantle: extra Armour from maximum Energy Shield, against Physical Hits only (never raised by increased Armour).
const ossuaryArmour = () => uniqueStat("armourFromEs") ? Math.floor(getMaxEs() * uniqueStat("armourFromEs")) : 0;

// Fraction of an incoming hit that gets through Armour / Resistances / damage reduction.
// ignoreArmour: a Depths boss's slam that Armour doesn't reduce.
function getHitMultiplier(type, rawHit, zoneKey = player.zone, ignoreArmour = false, unevadable = false) {
    const passives = getPassiveStats(),
        armour = ignoreArmour ? 0 : getArmour();
    if (type === "chaos" && hasChaosInoculation()) return 0;
    let taken;
    // Physical: flat "Physical Damage taken from Hits" comes off first, then Armour reduces what's left.
    if (type === "physical") {
        const hit = Math.max(Math.min(1, rawHit), rawHit + getGearStats().physTaken); // a hit still deals at least 1
        taken = rawHit > 0 ? hit / rawHit * (1 - physicalArmourReduction(armour + (ignoreArmour ? 0 : ossuaryArmour()), hit)) * (1 - Math.min(ENDURANCE_PHYS_REDUCTION_CAP, ENDURANCE_PHYS_REDUCTION * enduranceCharges()) / 100) : 0
    }
    else {
        taken = 1 - getResistances(zoneKey).effective[type] / 100;
        // The Unbroken: all of your Armour.
        const vsElemental = Math.min(1, passives.armourVsElemental + uniqueStat("armourVsElemental"));
        if (type !== "chaos" && vsElemental > 0) taken *= 1 - armourReduction(armour, rawHit) * vsElemental;
        // Dran's Eye: increased Chaos Damage taken. Tarefall Bastion Girdle: Armour at half value (its own path, no physical reduction).
        if (type === "chaos") taken *= (1 + uniqueStat("chaosTaken")) * (1 - armourReduction(armour, rawHit) * uniqueStat("chaosArmour"))
    }
    // Damage Reduction, Brilliance, Fortify and Army Guard together leave at least HIT_TAKEN_FLOOR of a hit.
    return Math.max(0, taken) * Math.max(HIT_TAKEN_FLOOR, (1 - getDamageReduction()) * brillianceHitTaken() * fortifyTaken() * armyGuardTaken()) * (unevadable ? 1 : 1 - grazeLess()) * (1 - absorbLess())
}

// Ranger: a hit that isn't evaded still deals less damage, by RANGER_GRAZE of the chance to Evade (counted up to GRAZE_EVADE_CAP).
const grazeLess = () => uniqueStat("noGraze") ? 0 : (classes[player.classKey]?.graze || 0) * Math.min(getEvadeChance(), GRAZE_EVADE_CAP) / 100;
// Witch: Absorb, less damage from every hit, fading as her whole pool (max Life + ES before reservation) grows.
const absorbLess = () => { const absorb = classes[player.classKey]?.absorb || 0; return absorb && absorb * WITCH_ABSORB_POOL / (WITCH_ABSORB_POOL + getMaxHp() + getTotalEs()) };

// Fortify: Marauder Melee hits without a shield grant it (with a shield, his Blocks do), for less damage taken from Hits.
// The Rune of Fortitude gives any class a chance on Melee hits; it and Warpaint raise its effect.
const canFortify = (skill = getSkillStats(player.skill)) => player.classKey === "marauder" && Boolean(skill.tags?.includes("Melee")) && !hasShield() && !uniqueStat("noFortify");
// Tarefall Siegemail: Fortify has less effect (after the cap). fortifyTaken(true): as if Fortified (for its damage line).
const fortifyEffect = () => 1 + (getPassiveStats().fortifyEffect || 0) + runeStat("fortifyEffect");
// Steady estimates count Fortify when it's usually up: your Melee hits keep it (canFortify, or a Rune of Fortitude),
// or a shield Marauder's Blocks do.
const usuallyFortified = () => !uniqueStat("noFortify") && (canFortify() || (runeStat("fortifyOnHit") > 0 && Boolean(getSkillStats(player.skill).tags?.includes("Melee"))) || (player.classKey === "marauder" && hasShield() && getBlockChance() > 0));
const fortifyTaken = (assume = false) => assume || (steadyEstimate ? usuallyFortified() : buffStacks("fortify")) ? 1 - Math.min(FORTIFY_LESS_CAP, FORTIFY_LESS * fortifyEffect()) * uniqueStat("fortifyEffectMore") / 100 : 1;

// Less damage taken from hits: Bedrock (flat) and Titan's Might (Strength stacker, at most 50% less).
function brillianceHitTaken() {
    const might = brillianceRank("brl_titansMight") ? Math.min(.5, brillianceStacker("brl_titansMight") - 1) : 0;
    return (1 - brillianceValue("brl_unbreakable", "less")) * (1 - might)
}

// "Physical / Chaos Damage taken as X": how a hit of `type` splits, as { type: share } adding up to 1.
// Gear mods name their type; Entropy Barrier (chaosAsRandom) sends Chaos to `randomElement`, or a third
// to each element when estimating. Past 100% in all, the shares are scaled down to fit.
const TAKEN_AS_KEYS = {
    physical: { chaos: "physAsChaos", fire: "physAsFire", cold: "physAsCold", lightning: "physAsLightning" },
    chaos: { fire: "chaosAsFire", cold: "chaosAsCold", lightning: "chaosAsLightning", physical: "chaosAsPhysical" }
};

function damageTakenAs(type, randomElement = null) {
    const keys = TAKEN_AS_KEYS[type];
    if (!keys) return { [type]: 1 };
    const gear = getGearStats(),
        shares = {};
    Object.entries(keys).forEach(([to, key]) => {
        const share = (gear[key] || 0) + uniqueStat(key) + auraStat(key) + (key === "physAsChaos" && hasChaosInoculation() ? uniqueStat("ciPhysAsChaos") : 0);
        if (share > 0) shares[to] = share
    });
    const random = type === "chaos" ? getPassiveStats().chaosAsRandom || 0 : 0;
    if (random > 0) (randomElement ? [randomElement] : ["fire", "cold", "lightning"]).forEach((element, _, list) => shares[element] = (shares[element] || 0) + random / list.length);
    // Physical Damage taken as other types caps at PHYS_TAKEN_AS_CAP in all; past it (or past 100%) the shares scale down.
    const total = Object.values(shares).reduce((sum, share) => sum + share, 0),
        cap = type === "physical" ? PHYS_TAKEN_AS_CAP : 1,
        scale = total > cap ? cap / total : 1;
    Object.keys(shares).forEach(to => shares[to] *= scale);
    shares[type] = Math.max(0, 1 - total * scale);
    return shares
}

// getHitMultiplier for a whole hit of `type`, after the parts it's taken as.
function getTakenMultiplier(type, rawHit, zoneKey = player.zone) {
    return Object.entries(damageTakenAs(type)).reduce((sum, [to, share]) => sum + (share > 0 ? share * getHitMultiplier(to, rawHit * share, zoneKey) : 0), 0)
}

// Typical enemy hit in a zone at a given character level.
function enemyHitAt(zoneKey, playerLevel) {
    const zone = zones[zoneKey],
        level = clamp(playerLevel, zone.min, zone.max);
    return Math.floor(zone.damage * (1 + (level - zone.min) * .08))
}

// Campaign packs' extra hit damage (ZONE_PACK_DAMAGE_MORE), eased in over a zone's first ZONE_ENTRY_LEVELS levels.
function zonePackDamageMore(zoneKey, playerLevel) {
    const zone = zones[zoneKey],
        ramp = Math.min(1, Math.max(0, (clamp(playerLevel, zone.min, zone.max) - zone.min) / ZONE_ENTRY_LEVELS));
    return 1 + (ZONE_PACK_DAMAGE_MORE - 1) * ramp
}

// The monsters Effective Life is measured against: the open map's (its biome's monsters, hit size, crit
// chance and extra elemental damage mods) or the zone's at your level, with uniques' and Tormented scaling.
function ehpEnemies(zoneKey = player.zone) {
    const run = player.mapRun,
        zone = zones[run ? labyrinthBiomes[run.biome].zone : zoneKey],
        level = run ? MAX_LEVEL + run.tier : clamp(player.level, zone.min, zone.max),
        hit = run ? Math.floor(enemyHitAt("wastes", MAX_LEVEL) * mapMonsterDamage(run)) : Math.floor(enemyHitAt(zoneKey, player.level) * zonePackDamageMore(zoneKey, player.level));
    return {
        name: run ? run.name : zone.name.split(": ").pop(),
        types: zone.enemies.map(foe => foe.type),
        hit: Math.floor(hit * ((run ? zones.wastes : zones[zoneKey]).packDamage || 1) * (1 + uniqueStat("enemyDamage")) * tormentMonsterPower(level)),
        crit: 5 + mapModTotal("monsterCrit"),
        extra: (run?.mods || []).filter(mod => mod.key === "monsterElemental").map(mod => ({ element: mod.element || "fire", share: mod.value / 100 }))
    }
}

// The share of a hit's damage that gets through all your mitigation (Laak's Logic's stolen Armoured stacks included).
const ehpTaken = (type, hit) => getHitMultiplier(type, hit) * .9 ** hhStacks("armoured");

// Share of enemy hits that land (not evaded or blocked).
const ehpLanded = () => Math.max(.01, (1 - getEvadeChance() / 100) * (1 - getBlockChance() / 100));

// Raw damage of landed hits (before your defences) until Life runs out, with `taken(type, hit)` as the
// share of each damage type that gets through, following performEnemyAttack: parts taken as other types,
// extra elemental damage, then Mind Over Matter drains its share from Mana, Energy Shield takes the rest
// except part of Chaos (CHAOS_ES_BYPASS skips it, unless a unique stops the bypass; Taerkan's on Low Life still lets ES take all of it),
// and enemy crits cost Life with the Splintered Longbow. Returns the raw damage and each pool spent.
function rawDamageToDeath(foes, taken) {
    const perHit = 1 + foes.extra.reduce((sum, part) => sum + part.share, 0);
    let chaos = 0,
        other = 0;
    foes.types.forEach(type => Object.entries(damageTakenAs(type)).forEach(([to, share]) => {
        if (!(share > 0)) return;
        const part = share * taken(to, foes.hit * share) / foes.types.length / perHit;
        if (to === "chaos") chaos += part; else other += part
    }));
    foes.extra.forEach(part => other += part.share * taken(part.element, foes.hit * part.share) / perHit);
    if (uniqueStat("chaosNoBypass") || uniqueStat("chaosNoBypassLow")) [other, chaos] = [other + chaos, 0];
    else [other, chaos] = [other + chaos * (1 - CHAOS_ES_BYPASS), chaos * CHAOS_ES_BYPASS];
    other = Math.max(other, .01 - chaos);
    const manaShield = getPassiveStats().manaShield,
        recoil = uniqueStat("critRecoil") * getMaxHp() * foes.crit / 100 / (foes.hit * perHit * (1 + foes.crit / 200)),
        // Recoup: part of what hits take comes back before you die.
        // Unflinching only delays a big hit's excess, so it adds no Life of its own: at most the recovery that lands
        // while the excess is still to come (half of UNFLINCHING_SECONDS of regeneration and Recoup on the capped part),
        // never more than UNFLINCHING_EHP_CREDIT of maximum Life.
        lifePerHit = foes.hit * perHit * (chaos + other),
        cap = getPassiveStats().unflinching > 0 && !hasChaosInoculation() ? Math.ceil(getMaxHp() * getPassiveStats().unflinching) : Infinity,
        unflinchingCredit = lifePerHit > cap ? Math.min(UNFLINCHING_EHP_CREDIT * getMaxHp(), .5 * UNFLINCHING_SECONDS * (getLifeRegen() + getPassiveStats().recoup * cap)) : 0,
        // Bone-Lattice Wraps: part of everything taken (Life and Energy Shield) comes back as Energy Shield, counted the
        // same way; all Recoup together is at most RECOUP_MAX, as in combat.
        esRecoup = Math.min(uniqueStat("esRecoup"), Math.max(0, RECOUP_MAX - getPassiveStats().recoup)) * RECOUP_EHP_SHARE,
        lifePool = getLifeCap() * (1 + getPassiveStats().recoup * RECOUP_EHP_SHARE) + unflinchingCredit,
        full = { mana: manaShield > 0 ? getMaxMana() : 0, es: getMaxEs() + esRecoup * (getMaxEs() + lifePool), life: lifePool },
        left = { ...full };
    let raw = 0;
    // Each step runs until one pool is empty, so it ends within three.
    while (left.life > 0) {
        const mom = left.mana > 0 ? manaShield : 0,
            rate = { mana: mom * (chaos + other), es: left.es > 0 ? (1 - mom) * other : 0 };
        rate.life = (1 - mom) * (chaos + other) - rate.es + recoil;
        const first = Object.keys(rate).filter(key => left[key] > 0 && rate[key] > 0).reduce((low, key) => !low || left[key] / rate[key] < left[low] / rate[low] ? key : low, null),
            step = first ? left[first] / rate[first] : 0;
        if (!first) break;
        raw += step;
        Object.keys(left).forEach(key => left[key] = key === first ? 0 : Math.max(0, left[key] - rate[key] * step))
    }
    return { raw, spent: Object.fromEntries(Object.keys(full).map(key => [key, full[key] - left[key]])) }
}

// How much raw enemy damage you can take before dying, against the current zone's (or map's) enemy mix.
// Steady unless `live` (see getDpsEstimate).
function getEffectiveHp(zoneKey = player.zone, live = false) {
    const ehp = () => Math.round(rawDamageToDeath(ehpEnemies(zoneKey), ehpTaken).raw / ehpLanded());
    return live ? ehp() : steadily(ehp)
}

// gate: a campaign boss's key (beginGateFight).
function createEnemy(gate) {
    const foe = finishEnemy(gate ? createGateEnemy(gate) : player.mapRun ? createMapEnemy(player.mapRun) : training ? createTrainingEnemy(training.kind) : createZoneEnemy());
    applyPendingCarry(foe);
    barkOnEnemySpawn(foe);
    return foe
}

function createZoneEnemy() {
    const zone = zones[player.zone],
        level = Math.max(zone.min, Math.min(player.level, zone.max)),
        scale = 1 + (level - zone.min) * .12,
        variance = .90 + Math.random() * .20,
        hp = Math.floor(zone.hp * ZONE_MONSTER_LIFE * (zone.packLife || 1) * scale * variance),
        foe = zone.enemies[roll(0, zone.enemies.length - 1)];
    return { name: foe.name, damageType: foe.type, zoneKey: player.zone, level, hp, maxHp: hp, damage: Math.floor(enemyHitAt(player.zone, player.level) * zonePackDamageMore(player.zone, player.level) * (zone.packDamage || 1)), crit: 5 }
}

// Damage type for an enemy name (used for saved enemies from before damage types existed).
function enemyDamageType(name) {
    for (const zone of Object.values(zones)) {
        const foe = zone.enemies.find(entry => entry.name === name);
        if (foe) return foe.type
    }
    return "physical"
}

