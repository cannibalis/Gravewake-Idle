// ----- Stat cache -----
// Gear and passive totals are read dozens of times per combat tick, so they're cached.
// Anything that changes equipped items, an item's mods, or passive ranks must call invalidateStats().
// (A different player object, e.g. after loading or starting a game, clears the cache automatically.)
let statCache = { owner: null, gear: null, passives: null };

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
    [...item.base, ...item.mods].forEach(mod => {
        if (mod.key === "localPhys" || (mod.key === "damage" && mod.tier === "Base")) flat += mod.value;
        if (mod.key === "localPhysPct") increased += mod.value
    });
    // Depths weapon uniques: their own increased Physical Damage (localPhysIncreased).
    if (item.rarity === "Unique" && uniqueDefs[item.uniqueKey]?.effect.localPhysIncreased) increased += uniqueEffectValue(item, "localPhysIncreased");
    return Math.round(flat * (1 + increased))
}

const isMartialWeapon = item => item?.slot === "weapon" && !isCasterItem(item);

function computeGearStats() {
    const stats = { damage: 0, spellDamage: 0, spell: 0, life: 0, str: 0, dex: 0, int: 0, fire: 0, lightning: 0, cold: 0, chaos: 0, physical: 0, speed: 0, castSpeed: 0, crit: 0, regen: 0, mana: 0, manaRegen: 0, block: 0, armour: 0, energyShield: 0, evasion: 0, fireRes: 0, coldRes: 0, lightningRes: 0, chaosRes: 0, elementalRes: 0, bodyArmour: 0, physTaken: 0, physReduction: 0, attackDamage: 0, elemental: 0, critMulti: 0, lifePct: 0, esPct: 0, armourPct: 0, evasionPct: 0, strPct: 0, dexPct: 0, intPct: 0, esRecharge: 0, chargeDuration: 0, reservationEff: 0, ...Object.fromEntries(Object.keys(chaseModDefs).map(key => [key, 0])), ...Object.fromEntries(Object.keys(enchantDefs).map(key => [key, 0])), ...Object.fromEntries(Object.keys(twistedChaseDefs).map(key => [key, 0])) },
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
            const mod = boost !== 1 && raw.tier !== "Base" ? { ...raw, value: raw.value * boost } : raw;
            // A martial weapon's own damage and its local mods are combined in weaponDamage().
            if (martial && (mod.key === "localPhys" || mod.key === "localPhysPct" || (mod.key === "damage" && mod.tier === "Base"))) return;
            // Local defence is already in the item's base Armour / Evasion / Energy Shield (localDefenceValue).
            if (mod.key === "localDefencePct" || mod.key === "localSpellPct" || isLocalFlatMod(item, mod)) return;
            const { key, value } = modStat({ ...mod, value: localDefenceValue(item, mod, boost) });
            if (key === "allAttributes") ["str", "dex", "int"].forEach(stat => stats[stat] += value);
            else stats[key] = (stats[key] || 0) + value
        });
        if (martial) stats.damage += weaponDamage(item);
        if (slot === "armor") stats.bodyArmour = itemStatMods(item).reduce((sum, mod) => sum + (mod.key === "armour" && !isLocalFlatMod(item, mod) ? localDefenceValue(item, mod, boost) : 0), 0);
        const def = item.rarity === "Unique" && uniqueDefs[item.uniqueKey];
        if (def) Object.keys(def.effect).forEach(key => {
            const value = uniqueEffectValue(item, key, def);
            unique[key] = MULTIPLIER_EFFECTS.includes(key) ? (unique[key] ?? 1) * value : (unique[key] || 0) + value
        });
        if (def?.setEffect && depthsWorn >= 2) Object.entries(def.setEffect).forEach(([key, value]) => { unique[key] = (unique[key] || 0) + value });
        // Laak's Fists: Physical Damage earned from Rare packs slain while any copy was worn.
        if (def && def.effect.rarePackPhys) unique.flatPhysAttack = (unique.flatPhysAttack || 0) + def.effect.rarePackPhys * (player.uniqueCounters[item.uniqueKey] || 0)
    };
    const mirrorsRing = item => item?.rarity === "Unique" && Boolean(uniqueDefs[item.uniqueKey]?.effect.mirrorRing);
    GEAR_SLOTS.forEach(slot => {
        const item = getEquippedItem(slot);
        if (!item) return;
        addItem(item, slot);
        // Atan's Eye: the opposite ring's stats and effects count twice (a second Atan's Eye mirrors nothing).
        const opposite = slot === "ring" ? getEquippedItem("ring2") : slot === "ring2" ? getEquippedItem("ring") : null;
        if (mirrorsRing(item) && opposite && !mirrorsRing(opposite)) addItem(opposite, slot)
    });
    stats.unique = Object.freeze(unique);
    return stats
}

// ----- Passive tree -----

// The Atanhoa Web: each class's web is built once from passiveTrees (js/data.js): every node with its
// position (the Heart sits at 0, 0) and the nodes it touches. Node keys: Notables and Keystones keep
// their own; small nodes are prefix_regionDepth (mar_ravager1), prefix_regionS1/S2 on the spur, and
// prefix_roadI0 / roadM0a / roadO0b on the roads (I near the Heart, M middle, O outer; 0 = after region 0).
const WEB_FIRST_RADIUS = 180, // distance from the Heart to each region's first node
    WEB_STEP = 80, // distance between nodes along a region
    WEB_ROAD_DEPTHS = { I: 1, M: 5, O: 8 }; // the region nodes (counted from the Heart) each road joins
const passiveWebs = {};

function buildPassiveWeb(classKey) {
    const def = passiveTrees[classKey],
        heart = `${def.prefix}_heart`,
        nodes = { [heart]: { kind: "heart", title: def.heart, stats: {}, maxRank: 1, x: 0, y: 0 } },
        adjacent = { [heart]: [] },
        at = (radius, degrees) => ({ x: Math.round(radius * Math.cos(degrees * Math.PI / 180)), y: Math.round(radius * Math.sin(degrees * Math.PI / 180)) }),
        radius = depth => WEB_FIRST_RADIUS + (depth - 1) * WEB_STEP,
        step = 360 / def.regions.length;
    const add = (key, node, from) => {
        nodes[key] = { kind: node.keystone ? "keystone" : node.title ? "notable" : "minor", maxRank: 1, ...node };
        adjacent[key] = [];
        if (from) link(key, from)
    };
    const link = (a, b) => { adjacent[a].push(b); adjacent[b].push(a) };
    const regions = def.regions.map((region, index) => {
        const angle = -90 + index * step,
            keys = [];
        region.path.forEach((entry, i) => {
            const key = entry.key || `${def.prefix}_${region.key}${i + 1}`;
            add(key, { title: entry.title, stats: entry.stats, keystone: entry.keystone, region: region.key, ...at(radius(i + 1), angle) }, keys[i - 1] || heart);
            keys.push(key)
        });
        // The spur branches off the region's first Notable, a step or two to its clockwise side.
        const anchor = region.path.findIndex(entry => entry.title),
            spurAt = i => { const r = radius(anchor + 1) + WEB_STEP * (.3 + i * .55); return at(r, angle + WEB_STEP * (1 + i * .9) / r * 180 / Math.PI) };
        region.spur.forEach((entry, i) => add(entry.key || `${def.prefix}_${region.key}S${i + 1}`,
            { title: entry.title, stats: entry.stats, region: region.key, ...spurAt(i) },
            i ? `${def.prefix}_${region.key}S${i}` : keys[anchor]));
        return { key: region.key, title: region.title, text: region.text, glow: region.glow, angle, keys }
    });
    // Roads between each region and the next one clockwise.
    regions.forEach((region, index) => {
        const next = regions[(index + 1) % regions.length],
            mid = region.angle + step / 2;
        add(`${def.prefix}_roadI${index}`, { stats: def.roads.inner[index % def.roads.inner.length], ...at(radius(WEB_ROAD_DEPTHS.I) + WEB_STEP * .4, mid) }, region.keys[WEB_ROAD_DEPTHS.I - 1]);
        link(`${def.prefix}_roadI${index}`, next.keys[WEB_ROAD_DEPTHS.I - 1]);
        ["M", "O"].forEach(ring => {
            const depth = WEB_ROAD_DEPTHS[ring],
                stats = def.roads[ring === "M" ? "middle" : "outer"],
                [a, b] = [`${def.prefix}_road${ring}${index}a`, `${def.prefix}_road${ring}${index}b`];
            add(a, { stats: stats[0], ...at(radius(depth) + WEB_STEP * .15, region.angle + step / 3) }, region.keys[depth - 1]);
            add(b, { stats: stats[1], ...at(radius(depth) + WEB_STEP * .15, region.angle + step * 2 / 3) }, a);
            link(b, next.keys[depth - 1])
        })
    });
    return { heart, nodes, adjacent, regions }
}

function getClassTree(classKey = player.classKey) { return passiveWebs[classKey] ||= buildPassiveWeb(classKey) }

function getPassiveRank(key) { return player.passives[key] || 0 }

// Passive stats where a bigger value hurts you (Deadeye's non-crit penalty); Atanhoa Clasp leaves them alone.
const PASSIVE_PENALTY_STATS = ["nonCritPenalty", "lessLifeEs"];

// Totals of every allocated passive rank. Every stat in passiveStatLabels is present (0 if unused).
// The level a passive stat starts counting at for this class (PASSIVE_STAT_LEVELS), or 0 if it always counts.
function passiveStatLevel(stat, classKey = player.classKey) { return PASSIVE_STAT_LEVELS[stat]?.[classKey] || 0 }
function passiveStatActive(stat) { return player.level >= passiveStatLevel(stat) }

function computePassiveStats() {
    const stats = Object.fromEntries(Object.keys(passiveStatLabels).map(key => [key, 0])),
        nodes = getClassTree().nodes,
        // Atanhoa Clasp doubles every passive bonus, but not the downsides (negative values, or a penalty stat).
        passiveMore = 1 + uniqueStat("passiveMore"),
        isUpside = (stat, value) => value > 0 && !PASSIVE_PENALTY_STATS.includes(stat);
    Object.entries(player.passives).forEach(([key, rank]) => {
        const node = nodes[key];
        if (!node || !(rank > 0)) return;
        Object.entries(node.stats).forEach(([stat, value]) => {
            if (!passiveStatActive(stat)) return;
            stats[stat] = (stats[stat] || 0) + value * rank * (isUpside(stat, value) ? passiveMore : 1)
        })
    });
    // Brilliance home and pathing nodes add their small stats here (Atanhoa Clasp doesn't double them).
    Object.keys(player.brilliance || {}).forEach(key => {
        const node = getBrillianceNodes()[key];
        if (node?.stats && player.brilliance[key] > 0) Object.entries(node.stats).forEach(([stat, value]) => stats[stat] = (stats[stat] || 0) + value)
    });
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
function infiniteMore() { return 1 + INFINITE_RANK_MORE * getInfiniteRank() }
function infiniteEnemyMore() { return infiniteMore() ** INFINITE_ENEMY_EXPONENT }

// One point per level (Player Level from gear counts) plus MILESTONE_POINTS per Milestone (character level only).
function passivePointsAt(level, bonusLevels = 0) { return Math.max(0, level + bonusLevels - 1) + MILESTONE_POINTS * Math.floor(level / MILESTONE_EVERY) }

function getTotalPassivePoints() { return passivePointsAt(player.level, getBonusLevels()) }

// Losing Player Level (taking off or re-rolling The Atanhoa's) takes back the extra passive points for
// free, starting from the nodes furthest from the Heart.
function enforcePassiveBudget() {
    const spent = getPassivePointsSpent();
    if (spent <= getTotalPassivePoints()) return;
    keepVitalsProportional(() => player.passives = sanitizePassiveAllocation(player.passives, player.classKey, getTotalPassivePoints(), player.level));
    const refunded = spent - getPassivePointsSpent();
    notice(`Your Player Level dropped: ${refunded} passive point${refunded === 1 ? " was" : "s were"} refunded for free.`);
    validateEquipment().forEach(name => notice(`${name} was unequipped (dual wielding is no longer unlocked).`))
}

function getPassivePointsSpent(allocation = player.passives) { return Object.values(allocation).reduce((sum, rank) => sum + (rank > 0 ? rank : 0), 0) }

function getPassivePointsAvailable() { return Math.max(0, getTotalPassivePoints() - getPassivePointsSpent()) }

// Keystones held in an allocation.
function keystoneCount(allocation, tree = getClassTree()) { return Object.keys(allocation).filter(key => allocation[key] > 0 && tree.nodes[key]?.keystone).length }

// How many Keystones a character of this level may hold (one more at each of KEYSTONE_LEVELS).
function keystoneLimit(level = player.level) { return KEYSTONE_LEVELS.filter(at => level >= at).length }

// Whether a node touches the Heart or a node held in the allocation.
function isConnected(key, allocation = player.passives, tree = getClassTree()) { return tree.adjacent[key].some(other => other === tree.heart || allocation[other] > 0) }

// Whether a node could be taken next: it touches what you hold, and a Keystone stays within keystoneLimit. Ignores points.
function nodeRequirementsMet(key, allocation = player.passives, tree = getClassTree()) {
    const node = tree.nodes[key];
    if (!node || key === tree.heart || !isConnected(key, allocation, tree)) return false;
    return !node.keystone || allocation[key] > 0 || keystoneCount(allocation, tree) < keystoneLimit()
}

// The held nodes joined to the Heart through other held nodes.
function reachableFromHeart(allocation, tree = getClassTree()) {
    const seen = new Set(), queue = [tree.heart];
    while (queue.length) tree.adjacent[queue.shift()].forEach(next => {
        if (allocation[next] > 0 && !seen.has(next)) { seen.add(next); queue.push(next) }
    });
    return seen
}

// Every held node is a real node of this web, joined to the Heart, and no more than MAX_KEYSTONES Keystones (used to check refunds).
function isAllocationValid(allocation, tree = getClassTree()) {
    const held = Object.keys(allocation).filter(key => allocation[key] > 0);
    if (held.some(key => !tree.nodes[key] || key === tree.heart || allocation[key] > 1) || keystoneCount(allocation, tree) > MAX_KEYSTONES) return false;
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
function passiveBlockedReason(key) {
    const tree = getClassTree(),
        path = passivePath(key);
    if (!path) return "This node can't be reached.";
    if (!path.length) return "Allocated.";
    const keystones = path.filter(step => tree.nodes[step].keystone).length;
    const keystoneTotal = keystoneCount(player.passives) + keystones, limit = keystoneLimit();
    if (keystones && keystoneTotal > limit) return keystoneTotal <= MAX_KEYSTONES ?
        `Your ${["first", "second", "third"][keystoneTotal - 1]} Keystone unlocks at level ${KEYSTONE_LEVELS[keystoneTotal - 1]}.` :
        `You can hold at most ${MAX_KEYSTONES} Keystones. Refund one first.`;
    const available = getPassivePointsAvailable();
    if (available < path.length) return path.length === 1 ? "No passive points available." : `The path here costs ${path.length} points; you have ${available}.`;
    return ""
}

function canRefundPassive(key) {
    return getPassiveRank(key) > 0 && isAllocationValid({ ...player.passives, [key]: 0 })
}

// Gold to refund one rank: free below level 10, then RESPEC_GOLD_PER_LEVEL × level.
const RESPEC_GOLD_PER_LEVEL = 10;
function respecCostPerPoint() { return player.level < 10 ? 0 : player.level * RESPEC_GOLD_PER_LEVEL }

// Turns a saved allocation into a valid one for this class: unknown nodes dropped, nodes cut off from
// the Heart removed, no more Keystones than the level allows (keystoneLimit), and never more nodes than the character has points
// (the ones nearest the Heart are kept).
function sanitizePassiveAllocation(saved, classKey, points, level) {
    const tree = getClassTree(classKey),
        allocation = {},
        queue = [tree.heart],
        seen = new Set(queue);
    let budget = points;
    while (queue.length && budget > 0) {
        for (const next of tree.adjacent[queue.shift()]) {
            if (seen.has(next) || !(saved?.[next] === true || toNumber(saved?.[next], 0) >= 1) || budget < 1) continue;
            seen.add(next);
            if (tree.nodes[next].keystone && keystoneCount(allocation, tree) >= keystoneLimit(level)) continue;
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
const cannotLeech = () => getPassiveStats().noLeech > 0 || ["brl_titansMight", "brl_frostborn", "brl_shadowstep", "brl_wellspringWard"].some(brillianceRank);
const noLifeRegenFromPath = () => brillianceRank("brl_crimsonPact") > 0;
const cannotCrit = () => brillianceRank("brl_pyreLord") > 0;
const usingBow = () => getEquippedItem("weapon")?.type === "Bow";
function hasChaosInoculation() { return getPassiveStats().chaosInoculation > 0 }

// Multiplier on skill costs from Path downsides.
function brillianceCostMore() { return (brillianceRank("brl_eldritchBattery") ? 1.2 : 1) * (1 + brillianceValue("brl_ancientLeylines", "cost")) * (1 + brillianceValue("brl_entropicBloom", "cost")) }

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

function getMaxHp() {
    if (hasChaosInoculation()) return 1;
    const base = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats();
    // Grimrot Methods turns the passive tree's Life into Energy Shield (see getMaxEs).
    const treeLife = treeLifeToEs() ? 0 : passives.life,
        treeLifePct = treeLifeToEs() ? 0 : passives.lifePct;
    return Math.max(1, Math.floor((base.life + getEffectiveLevel() * 13 + gear.life + treeLife + uniqueStat("lifeFlat")) * (1 + treeLifePct + gear.lifePct + uniqueStat("lifeIncreased") + milestoneBonus() + runeStat("lifePct")) * uniqueStat("lifeMore") * brillianceLifeMore() * (1 - passives.lessLifeEs) * 1.15 ** hhStacks("hulking") * (1 - mapModTotal("playerLife") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()))
}

// Maximum Mana before Raise Army's reservation (getMaxMana is what's left to use).
function getTotalMana() {
    const base = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats();
    return Math.max(0, Math.floor((base.mana + getEffectiveLevel() * 4 + gear.mana + passives.mana) * (1 + passives.manaPct - brillianceValue("brl_eternalWard", "mana")) * uniqueStat("manaMore") * (1 - mapModTotal("playerMana") / 100)))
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

// Mana Reservation Efficiency: gear (amulets and Heirlooms) plus mastery at level 40.
function reservationEfficiency() { return Math.max(0, (getGearStats().reservationEff || 0) + (player?.level >= 40 ? MINION_MASTERED_EFFICIENCY : 0)) }

// Share of maximum Mana an army of `count` reserves (never more than 100%).
const armyReservePct = (count, efficiency = reservationEfficiency()) => (MINION_RESERVE_BASE + MINION_RESERVE_EACH * count) / (1 + efficiency);

// The most minions you can actually use: the reservation stays within 100% of maximum Mana and, without Eldritch
// Battery, leaves enough Mana to pay one second of their upkeep. Always at least 1.
function minionCap() {
    const efficiency = reservationEfficiency(),
        total = getTotalMana(),
        battery = brillianceRank("brl_eldritchBattery"),
        upkeep = armyUpkeepEach();
    let count = 1;
    while (count < 1000) {
        const next = count + 1, pct = armyReservePct(next, efficiency);
        if (pct > 1 + 1e-9 || (!battery && total * (1 - pct) < next * upkeep)) break;
        count = next
    }
    return count
}

// The army in use: your chosen size, clamped to what you can use right now.
const armyCount = () => clamp(Math.floor(armyState().count) || 1, 1, minionCap());

// Mana each minion costs per second while you fight (Mana cost reductions and cost increases apply).
function armyUpkeepEach() {
    return MINION_UPKEEP * (1 - Math.min(.5, getPassiveStats().manaCostReduction + getGearStats().manaCostReduction + runeStat("manaCost"))) * brillianceCostMore()
}

// Minions that strike this second: those whose upkeep was paid (all of them until the first payment).
const armyFighting = () => clamp(player.armyFed ?? armyCount(), 0, armyCount());

// Minions your upkeep keeps fighting over time (for estimates): all of them with Eldritch Battery, otherwise as many
// as your Mana Regeneration pays for (never fewer than 1).
function armySustained() {
    const count = armyCount(), each = armyUpkeepEach();
    if (brillianceRank("brl_eldritchBattery") || each <= 0) return count;
    return clamp(getManaRegen() / each, 1, count)
}

// Each combat second: pay upkeep for as many minions as you can (Energy Shield first with Eldritch Battery).
function payArmyUpkeep() {
    if (!usingArmy()) { player.armyFed = undefined; return }
    const each = armyUpkeepEach(), count = armyCount(),
        fed = each > 0 ? Math.min(count, Math.floor(getSkillResource() / each + 1e-9)) : count;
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

// Reserved amounts: a share of maximum Mana, taken from Energy Shield first with Eldritch Battery.
function getReservation() {
    const pct = minionReservePct();
    if (!pct) return { pct: 0, total: 0, mana: 0, es: 0 };
    const total = Math.ceil(getTotalMana() * pct),
        es = brillianceRank("brl_eldritchBattery") ? Math.min(getTotalEs(), total) : 0;
    return { pct, total, mana: total - es, es }
}

function getMaxMana() { return Math.max(0, getTotalMana() - getReservation().mana) }

// Every kill lets you catch your breath: recover this share of maximum life (plus passive bonuses).
// Without it, life only drains between fights and idle characters die over and over.
// Life on kill: none by default (only passives could grant it). Regeneration is the main recovery.
const KILL_LIFE_RECOVERY = 0;

function getLifeOnKill() { return (KILL_LIFE_RECOVERY + getPassiveStats().lifeOnKillPct + getGearStats().lifeOnKill + uniqueStat("lifeOnKill") + runeStat("lifeOnKill")) * (1 - mapModTotal("playerLifeOnKill") / 100) }

// Per-second regeneration while combat is active.
// Life regeneration per second: a flat part (grows with level; gear and passives add to it) plus a
// share of maximum Life (Herb Garden and the Marauder's defensive passives).
const REGEN_PER_LEVEL = .4;

function getRawLifeRegen() {
    const flat = 1 + getEffectiveLevel() * REGEN_PER_LEVEL + getGearStats().regen + getPassiveStats().regen + uniqueStat("regenFlat"),
        percent = player.town.garden * townUpgrades.garden.regenPct + getPassiveStats().regenPct + uniqueStat("regenPct") + (classes[player.classKey].lifeRegenPct || 0);
    return (flat + getMaxHp() * percent) * (1 - mapModTotal("playerRegen") / 100)
}

// Glutton's Maw turns all regeneration into Armour and Bloodgorger removes it; Adrenaline and stolen Regenerating stacks add to it.
function getLifeRegen() {
    // A Depths boss's Cursed Ground stops all Life Regeneration.
    if (uniqueStat("regenToArmour") || uniqueStat("noRegen") || depthsCursed() || noLifeRegenFromPath()) return 0;
    return getRawLifeRegen() * (1 - brillianceValue("brl_netherbound", "less")) * (buffStacks("adrenaline") ? 1.05 : 1) * (1 + uniqueStat("regenIncreased")) + getMaxHp() * .01 * hhStacks("regenerating")
}

function getManaRegen() { return (3 + getAttribute("int") * .10 + player.town.cult * townUpgrades.cult.manaRegen + getGearStats().manaRegen + getPassiveStats().manaRegen) * (1 - mapModTotal("playerManaRegen") / 100) }

function isDualWielding() { return getEquippedItem("offhand")?.slot === "weapon" }

function hasShield() { return getEquippedItem("offhand")?.type === "Shield" }

// How much faster than its base cooldown a skill is used.
// Cosmic Pendant: increased Attack and Cast Speed for Fire, Cold and Lightning skills.
const elementalSpeed = skill => isElementalSkill(skill) ? uniqueStat("elementalSpeed") : 0;

// Attacks: Attack Speed (gear "speed" + passives, + dual-wield bonus). Spells: Cast Speed.
// sustained: count stacking combat bonuses (charges) at their usual full value,
// for estimates; otherwise only what you have right now.
function getSpeedMultiplier(skill = getSkillStats(player.skill), sustained = false) {
    const multiplier = skill.type === "spell" ?
        (1 + castSpeedIncrease(sustained) + elementalSpeed(skill) + POWER_SPEED / 100 * powerCharges(sustained)) * (1 - brillianceValue("brl_ritualFocus", "slow")) :
        (1 + attackSpeedIncrease(skill, sustained)) * (1 + uniqueStat("attackSpeedMore")) * attackSpeedMore() * (1 - runeStat("attackSpeedLess"));
    return Math.max(.25, multiplier * (1 - mapModTotal("playerSpeed") / 100))
}

// Increased Attack Speed added together (Headlong turns half of it into Physical Damage).
function attackSpeedIncrease(skill = getSkillStats(player.skill), sustained = false) {
    const gear = getGearStats(),
        passives = getPassiveStats();
    return gear.speed / 100 + gear.actionSpeed / 100 + passives.attackSpeed + runeStat("speed") + (isDualWielding() ? passives.dualWieldSpeed + uniqueStat("dualWieldSpeed") : 0) - (hasHeaveTheEarth() ? brillianceValue("brl_heaveTheEarth", "speed") : 0) + uniqueStat("attackSpeedIncreased") + uniqueStat("actionSpeedIncreased") + elementalSpeed(skill) + KNELL_SPEED * knellTolls(sustained) + FRENZY_SPEED / 100 * frenzyCharges(skill, sustained) + (buffStacks("adrenaline") ? .2 : 0) + .15 * hhStacks("hasty") + brillianceValue("brl_afterimage", "share") * evasionIncrease()
}

// "More" Attack Speed from the Rampage keystone and Brilliance end nodes (and their downsides).
function attackSpeedMore() {
    return (1 + getPassiveStats().attackSpeedMore) * (usingShortBlade() ? 1 + brillianceValue("brl_fistsOfFlurry", "speed") : 1) * (1 - brillianceValue("brl_poisebreaker", "slow")) * (1 - brillianceValue("brl_bloodletter", "slow")) * (usingBow() ? 1 - brillianceValue("brl_deliberateDraw", "slow") : 1)
}

// Increased Cast Speed, without Power Charges (the Witch's Power Charge chance scales from this).
function castSpeedIncrease(sustained = false) {
    const gear = getGearStats();
    return gear.castSpeed / 100 + gear.actionSpeed / 100 + getPassiveStats().castSpeed + uniqueStat("castSpeedIncreased") + uniqueStat("actionSpeedIncreased") + KNELL_SPEED * knellTolls(sustained) + .15 * hhStacks("hasty") + runeStat("speed")
}

function getSkillInterval(skill = getSkillStats(player.skill), sustained = false) { return skill.cooldown / getSpeedMultiplier(skill, sustained) }

// Action Points gained each 1000ms combat tick: ACTION_COST × the skill's base uses per second
// (1000 / cooldown) × attack/cast speed. Whole numbers, so the pool never drifts from float error.
function getActionPointsPerTick(skill = getSkillStats(player.skill), sustained = false) {
    return Math.round(ACTION_COST * 1000 / getSkillInterval(skill, sustained))
}

// Rune of Sacrifice adds a share of maximum Mana to every use (even a free one).
function getManaCost(skill = getSkillStats(player.skill)) {
    const sacrifice = Math.round(getMaxMana() * runeStat("sacrificeCost"));
    if (uniqueStat("elementalFree") && isElementalSkill(skill)) return sacrifice;
    return sacrifice + Math.max(0, Math.round(skill.mana * (1 - Math.min(.5, getPassiveStats().manaCostReduction + getGearStats().manaCostReduction + runeStat("manaCost"))) * (skill.type === "spell" ? 1 - uniqueStat("spellCostLess") : 1) * brillianceCostMore()))
}

// What you can spend on skills: Mana, plus Energy Shield with Eldritch Battery.
function getSkillResource() { return player.mana + (brillianceRank("brl_eldritchBattery") ? player.es : 0) }

// Pays a skill cost: Eldritch Battery takes it from Energy Shield first.
function paySkillCost(cost) {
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
    return ((skill.baseCooldown ?? skill.cooldown) / 1000) ** SKILL_SPEED_SCALE_EXPONENT
}

// Total STR / DEX / INT from class, gear and passives.
function getAttribute(stat) {
    // The Polymath's raises every attribute by a percentage.
    // Jewels add % increased Strength, Dexterity or Intelligence on top.
    const total = key => Math.floor((classes[player.classKey][key] + (getGearStats()[key] || 0) + (getPassiveStats()[key] || 0) + (key === "int" ? uniqueStat("intFlat") : 0) + uniqueStat("attributesFlat") + (key === "dex" && brillianceRank("brl_windDancer") ? 50 : 0)) * (1 + getGearStats().globalAttributes / 100 + getGearStats()[`${key}Pct`]) * tormentScale(TORMENT_PLAYER_POWER));
    // Makoan Ward converts all Intelligence into Strength.
    if (uniqueStat("intToStr")) {
        if (stat === "int") return 0;
        if (stat === "str") return total("str") + total("int")
    }
    return total(stat)
}

// Critical Strike Chance before Hunter's Mark's cap and Lucky rolls.
function rawCritChance(skill = getSkillStats(player.skill), sustained = false) {
    const passives = getPassiveStats(),
        spellDouble = skill.type === "spell" && passives.spellCritDouble ? 2 : 1;
    return clamp((classes[player.classKey].crit + getGearStats().crit + getGearStats().surgeon + passives.crit + (skill.type === "spell" ? passives.spellCrit : 0) + uniqueStat("critFlat") + runeStat("crit") + 10 * hhStacks("deadeye") + (skill.effects?.critBonus || 0) + POWER_CRIT * powerCharges(sustained)) * spellDouble, 0, 100)
}

// Hunter's Mark: Bow Attack crit chance above the cap becomes Critical Damage.
const huntersMarkActive = skill => brillianceRank("brl_huntersMark") > 0 && skill.type !== "spell" && usingBow();

function getCritChance(skill = getSkillStats(player.skill), sustained = false) {
    if (uniqueStat("noCrit") || cannotCrit()) return 0;
    let chance = rawCritChance(skill, sustained);
    if (huntersMarkActive(skill)) chance = Math.min(chance, brillianceValue("brl_huntersMark", "cap", false));
    // Bedrock halves it.
    if (brillianceRank("brl_unbreakable")) chance /= 2;
    // Rune of Ruin halves it too.
    if (runeStat("critHalved")) chance /= 2;
    // Deadeye or the Rune of Fortune: Lucky (rolled twice, the better kept).
    if (getPassiveStats().luckyCrit || runeStat("luckyCrit")) chance = Math.round(1000 * (1 - (1 - chance / 100) ** 2)) / 10;
    return chance
}

const CRIT_MULTIPLIER = 1.7;

// Plague Coil: the part above 100% is cut.
function getCritMultiplier(sustained = false, skill = getSkillStats(player.skill)) {
    const multi = CRIT_MULTIPLIER + runeStat("critMulti") + runeStat("critPerChance") * Math.max(0, rawCritChance(skill, sustained) - 25) + getPassiveStats().critMulti + getGearStats().critMulti + uniqueStat("critMulti") + getGearStats().surgeon / 100 + huntersMarkMulti(skill, sustained);
    return 1 + (multi - 1) * (1 - brillianceValue("brl_plagueCoil", "cut"))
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
function damageSplit(skill) {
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
    CONVERT_ELEMENTS.forEach(element => convert(element, Math.min(skill.effects?.convert?.[element] || 0, split.Physical)));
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

// Increased damage that applies to one damage type.
function elementIncreased(element, gear, passives) {
    // Idol of the Canine: 1% increased Physical Damage per 1% of Life missing.
    if (element === "Physical") return physicalIncreased(gear, passives);
    const key = element.toLowerCase();
    return (gear[key] || 0) + (passives[key] || 0) + runeStat(key) + (element === "Chaos" ? uniqueStat("chaosIncreased") : 0) + (element !== "Chaos" ? passives.elemental + gear.elemental + runeStat("elemental") : 0)
}

// Increased Physical Damage. Headlong adds a share of increased Attack Speed; Living Fortress cuts the total.
function physicalIncreased(gear = getGearStats(), passives = getPassiveStats()) {
    const own = gear.physical + passives.physical + runeStat("physical") + uniqueStat("physIncreased") + (uniqueStat("missingLifePhys") ? uniqueStat("missingLifePhys") * clamp(1 - player.hp / getMaxHp(), 0, 1) : 0)
        + (brillianceRank("brl_headlong") ? brillianceValue("brl_headlong", "share") * Math.max(0, attackSpeedIncrease(getSkillStats(player.skill), true)) : 0);
    return own * (1 - brillianceValue("brl_livingFortress", "cut"))
}

// Execute bonuses count for roughly this share of damage in averaged estimates.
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
        // Immovable: Strength adds less to skill damage.
        statValue = getAttribute(skill.stat) * (skill.stat === "str" ? 1 - brillianceValue("brl_chargemaster", "less") : 1) * (1 + runeStat("attributeMore"));
    const weaponRoll = average ? (base.minDamage + base.maxDamage) / 2 : roll(base.minDamage, base.maxDamage),
        hitBase = isSpell ?
            getSpellBase() + gear.spellDamage + passives.spellDamage + player.town.cult * townUpgrades.cult.damage + shockedKillDamage(average) + (skill.minionType ? getTotalMana() * minionTypes[skill.minionType].manaDamage : 0) + (skill.effects?.esDamage ? getMaxEs() * skill.effects.esDamage : 0) + runeAddedDamage() :
            weaponRoll + gear.damage + passives.damage + player.town.blacksmith * townUpgrades.blacksmith.damage + uniqueStat("flatPhysAttack") + shockedKillDamage(average) + (uniqueStat("physPerArmour") ? Math.floor(getArmour() * uniqueStat("physPerArmour")) : 0) + (skill.effects?.armourDamage ? getArmour() * skill.effects.armourDamage : 0) + defenceDamage(skill) + runeAddedDamage();
    let damage = (hitBase + statValue * skill.coefficient + skill.flat) * getSkillDamageScale(skill);
    if (!average) damage *= .86 + Math.random() * .28;
    const split = damageSplit(skill);
    // Reverberation Rod (with another Depths Unique): more Spell Damage per living member of the pack.
    const packMembers = target && !target.boss ? packMemberLife(target).filter(life => life > 0).length : 0;
    let increased = (isSpell ? gear.spell + passives.spell + uniqueStat("spellIncreased") + uniqueStat("spellPerPackMember") * packMembers + uniqueStat("spellPerPower") * powerCharges(average) + uniqueStat("spellPerEs") * Math.floor(getMaxEs() / 400) : 0) + milestoneBonus() + runeStat("damage") + uniqueStat("damageIncreased") + gear.globalDamage / 100 + CHARGE_DAMAGE / 100 * chargeCount(skill, average);
    if (!isSpell) increased += gear.attackDamage;
    // Damage converted from Physical keeps Physical increases and adds its new type's (PoE 1 style).
    if (skill.element === "Physical") increased += elementIncreased("Physical", gear, passives);
    increased += Object.entries(split).reduce((sum, [element, share]) => element === "Physical" ? sum : sum + share * elementIncreased(element, gear, passives), 0);
    if (!isSpell && weapon?.hands === 2) increased += passives.twoHandDamage;
    if (!isSpell && weapon?.hands === 1) increased += passives.oneHandDamage;
    if (!isSpell && weapon?.type === "Bow") increased += passives.bowDamage;
    if (average) increased += passives.executeDamage * EXECUTE_SHARE;
    else {
        if (target && target.hp < target.maxHp * .35) increased += passives.executeDamage;
        if (player.hp < getMaxHp() * .5) increased += passives.lowLifeDamage;
        if (player.hp < getMaxHp() * .35) increased += uniqueStat("lowLifeDamage");
        if (split.Chaos && buffStacks("brokenFaith")) increased += uniqueStat("brokenFaith") * split.Chaos;
    }
    return damage * Math.max(0, 1 + increased) * (1 + (classes[player.classKey].damageMore || 0)) * (1 - mapModTotal("playerDamage") / 100) * uniqueStat("damageMore") * (1 + gear.twistedDamageMore / 100) * (isElementalSkill(skill) ? 1 + uniqueStat("elementalMore") : 1) * hhDamageMore() * (1 + KNELL_DAMAGE * knellTolls(average)) * (1 + uniqueStat("enduranceDamageMore") * enduranceCharges(average)) * (1 + uniqueStat("frenzyDamageMore") * frenzyCharges(skill, average)) * (skill.effects?.shieldMore && hasShield() ? 1 + skill.effects.shieldMore : 1) * (skill.target ? 1 : 1 + SINGLE_TARGET_MORE) * statStackMore(skill) * (1 + physicalGain(skill)) * brillianceDamageMore(skill, split, target, average) * runeMoreFactor(skill, average, split) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()
}

// Brilliance "more" damage on hits: weapon/skill-type multipliers, then each damage type's share of its own.
function brillianceDamageMore(skill, split = damageSplit(skill), target = null, average = false) {
    if (!player.brilliancePath) return 1;
    const isSpell = skill.type === "spell",
        bow = !isSpell && usingBow();
    let more = 1;
    if (!isSpell) more *= brillianceStacker("brl_bloodPrice") * brillianceStacker("brl_phantomEdge");
    if (bow) more *= (1 + brillianceValue("brl_deliberateDraw", "more")) * (skill.target ? 1 - brillianceValue("brl_calledShot", "less") : 1 + brillianceValue("brl_calledShot", "more")) * brillianceStacker("brl_eaglesPatience") * (1 - brillianceValue("brl_stormFangs", "less")) * (1 - brillianceValue("brl_fistsOfFlurry", "less"));
    if (isSpell) more *= brillianceStacker("brl_ancientLeylines") * (1 + brillianceValue("brl_ritualFocus", "more"));
    if (!average && target?.boss) more *= 1 - brillianceValue("brl_corpseDetonation", "less");
    // Per damage type: Elemental (Fire, Cold, Lightning) and Chaos.
    const sovereign = isSpell && brillianceRank("brl_elementalSovereignty") ? 1 + brillianceValue("brl_elementalSovereignty", "per") * Math.max(0, Math.min(...["fire", "cold", "lightning"].map(type => getResistances().max[type])) - BASE_MAX_RES) : 1,
        elemental = sovereign * (1 - brillianceValue("brl_witheringPresence", "less")) * brillianceStacker("brl_arcaneConduit"),
        chaos = (1 - brillianceValue("brl_arcaneConduit", "less")) * brillianceStacker("brl_netherbound") * brillianceStacker("brl_venomblood");
    return more * Object.entries(split).reduce((sum, [element, share]) => sum + share * (element === "Chaos" ? chaos : element === "Physical" ? 1 : elemental), 0)
}

// Bloodfire Slam and Phantom Lash add a share of your maximum Life or Evasion Rating to the attack's base damage.
const defenceDamage = skill => (skill.effects?.lifeDamage ? getMaxHp() * skill.effects.lifeDamage : 0) + (skill.effects?.evasionDamage ? getEvasion() * skill.effects.evasionDamage : 0);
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
function getDpsEstimate() { return Math.floor(getDpsBreakdown().total) }

// Chance a skill use repeats: Double Cast / Strike, the Idol of the Fox, runes, Bone Commander (together at most 100%),
// plus Twin Arrows' own roll.
function extraHitChance(skill) {
    const passives = getPassiveStats();
    return Math.min(1, (skill.type === "spell" ? passives.doubleCast + uniqueStat("foxEcho") : passives.doubleStrike) + runeRepeat(skill) + (skill.minion ? brillianceValue("brl_boneCommander", "chance") : 0)) + (skill.type === "spell" ? 0 : twinArrowChance())
}

// ----- Defences -----

// Armour reduces a hit by armour / (armour + C × hit). C falls with the attacker's level, from 7.5
// against level-1 monsters to 2.5 against the top map tier, so Armour matters more as hits grow.
const ARMOUR_C_START = 7.5,
    ARMOUR_C_END = 2.5,
    MAX_ARMOUR_REDUCTION = .75,
    BASE_MAX_RES = 75,
    MIN_RES = -100, // below 0%, resistances add damage taken (as in PoE)
    MAX_BLOCK = 75,
    MAX_DAMAGE_REDUCTION = .5;

// Block before the cap: shields give block; passive block only counts while holding a shield.
// Drowned Warden's Shield: +1% per DEPTHS_BLOCK_PER_ES_REGEN% of maximum Energy Shield regenerated per second.
const DEPTHS_BLOCK_PER_ES_REGEN = 1.5, DEPTHS_ES_REGEN_BLOCK_MAX = 12;
const esRegenBlock = () => uniqueStat("blockPerEsRegen") && getMaxEs() > 0 ? Math.min(DEPTHS_ES_REGEN_BLOCK_MAX, Math.floor(esRecoveryRate() * 100 / DEPTHS_BLOCK_PER_ES_REGEN)) : 0;

function getRawBlock() { return getGearStats().block + (hasShield() ? getPassiveStats().block : 0) + uniqueStat("blockFlat") + runeStat("blockFlat") + esRegenBlock() }

// Living Fortress raises the cap.
function getMaxBlock() { return MAX_BLOCK + brillianceValue("brl_livingFortress", "max", false) }

function getBlockChance() { return getPassiveStats().blockToArmour > 0 || uniqueStat("noBlock") || brillianceRank("brl_windDancer") || brillianceRank("brl_bloodbath") ? 0 : Math.round(Math.min(getMaxBlock(), getRawBlock()) * (1 - mapModTotal("playerBlock") / 100)) }

function getArmour() {
    const base = classes[player.classKey],
        passives = getPassiveStats(),
        converted = passives.blockToArmour > 0 ? getRawBlock() * passives.blockToArmour : 0,
        gear = getGearStats(),
        // Bedrock counts your Body Armour's Armour twice. Headlong halves gear Armour; Phantom Edge ignores it.
        gearScale = brillianceRank("brl_phantomEdge") ? 0 : brillianceRank("brl_headlong") ? .5 : 1,
        flat = base.armour + getEffectiveLevel() * base.armourPerLevel + (gear.armour + (brillianceRank("brl_unbreakable") ? gear.bodyArmour : 0)) * gearScale + passives.armour + converted;
    // Acrobatics: no Armour at all.
    if (passives.noArmour) return 0;
    // Rieuta's Petrified Stride: more Armour at full Life. Glutton's Maw: Life Regeneration becomes Armour.
    const fullLife = uniqueStat("fullLifeArmour") && player.hp >= getMaxHp() ? uniqueStat("fullLifeArmour") : 0,
        gluttony = uniqueStat("regenToArmour") * getRawLifeRegen();
    return Math.max(0, Math.round((flat + gluttony) * (1 + passives.armourPct + gear.armourPct + runeStat("armourPct") + fullLife + gear.globalDefences / 100 + brillianceValue("brl_livingFortress", "armour") * getBlockChance()) * (1 - mapModTotal("playerArmour") / 100) * tormentScale(TORMENT_PLAYER_POWER) * infiniteMore()))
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
        elementalCap = brillianceRank("brl_ancestralWard") ? Math.min(BASE_MAX_RES, uncapped) : uncapped;
    const bonus = uniqueStat("elementalResFlat") + runeStat("elementalRes") + ENDURANCE_RES * enduranceCharges() - brillianceValue("brl_elementalSovereignty", "res", false),
        raw = {
        fire: gear.fireRes + gear.elementalRes + passives.elementalRes + bonus,
        cold: gear.coldRes + gear.elementalRes + passives.elementalRes + bonus,
        lightning: gear.lightningRes + gear.elementalRes + passives.elementalRes + bonus,
        chaos: gear.chaosRes + passives.chaosRes + uniqueStat("chaosResFlat") - brillianceValue("brl_serpentsFang", "res", false)
    };
    const max = { fire: elementalCap, cold: elementalCap, lightning: elementalCap, chaos: BASE_MAX_RES };
    const effective = Object.fromEntries(Object.keys(raw).map(type => [type, clamp(raw[type] - (type === "chaos" ? chaosPenalty : penalty), MIN_RES, max[type])]));
    return { raw, effective, max, penalty, chaosPenalty }
}

// ----- Evasion -----
// Evasion Rating avoids whole hits. Monsters have no accuracy stat, so their level stands in for it:
// evade chance = evasion ÷ (evasion + EVASION_PER_MONSTER_LEVEL × monster level), up to MAX_EVADE %.
// The same rating evades less against higher-level monsters (and higher map tiers).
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
    return getGearStats().globalDefences / 100 + passives.evasionPct + getGearStats().evasionPct + runeStat("evasionPct") + uniqueStat("evasionIncreased") + (buffStacks("felineGrace") ? 1 : 0) + Math.floor(getAttribute("dex") / DEX_PER_EVASION_PCT) / 100 + (brillianceRank("brl_windDancer") ? 1 : 0) + FRENZY_EVASION / 100 * frenzyCharges()
}

// The level of the monster you're fighting (or would fight here next).
function currentMonsterLevel() {
    if (enemy) return enemy.level;
    if (player.mapRun) return MAX_LEVEL + player.mapRun.tier;
    const zone = zones[player.zone];
    return clamp(player.level, zone.min, zone.max)
}

// Acrobatics raises the cap; Shadowstep makes the roll Lucky (still up to the cap).
function getMaxEvade() { return MAX_EVADE + getPassiveStats().maxEvade }

function getEvadeChance(monsterLevel = currentMonsterLevel()) {
    const evasion = getEvasion(),
        flat = runeStat("evadeFlat"); // Tare's Rune
    if (evasion <= 0) return Math.round(Math.min(getMaxEvade(), flat));
    let chance = evasion / (evasion + EVASION_PER_MONSTER_LEVEL * monsterLevel);
    if (brillianceRank("brl_shadowstep")) chance = 1 - (1 - chance) ** 2;
    return Math.round(Math.min(getMaxEvade(), 100 * chance + flat))
}

// Bone Commander: more Damage Reduction per active minion (still under the cap).
function getDamageReduction() { return Math.min(MAX_DAMAGE_REDUCTION, getPassiveStats().damageReduction + (usingArmy() ? brillianceValue("brl_boneCommander", "dr") * Math.floor(armyCount() / (brillianceValue("brl_boneCommander", "per", false) || 1)) : 0)) }

function armourHitFactor(monsterLevel) {
    const top = MAX_LEVEL + MAX_MAP_TIER;
    return ARMOUR_C_START + (ARMOUR_C_END - ARMOUR_C_START) * (clamp(monsterLevel, 1, top) - 1) / (top - 1)
}

function armourReduction(armour, hit, monsterLevel = currentMonsterLevel()) { return hit > 0 ? Math.min(MAX_ARMOUR_REDUCTION, armour / (armour + armourHitFactor(monsterLevel) * hit)) : 0 }

// Armour's reduction of a Physical hit, raised by increased Physical Damage Reduction (still capped).
// Fatebreaker: physDrFlat adds to it, still under the cap.
function physicalArmourReduction(armour, hit) { return Math.min(MAX_ARMOUR_REDUCTION, armourReduction(armour, hit) * (1 + getGearStats().physReduction) + uniqueStat("physDrFlat")) }

// Fraction of an incoming hit that gets through Armour / Resistances / damage reduction.
// ignoreArmour: a Depths boss's slam that Armour doesn't reduce.
function getHitMultiplier(type, rawHit, zoneKey = player.zone, ignoreArmour = false) {
    const passives = getPassiveStats(),
        armour = ignoreArmour ? 0 : getArmour();
    if (type === "chaos" && hasChaosInoculation()) return 0;
    let taken;
    // Physical: flat "Physical Damage taken from Hits" comes off first, then Armour reduces what's left.
    if (type === "physical") {
        const hit = Math.max(Math.min(1, rawHit), rawHit + getGearStats().physTaken); // a hit still deals at least 1
        taken = rawHit > 0 ? hit / rawHit * (1 - physicalArmourReduction(armour, hit)) * (1 - ENDURANCE_PHYS_REDUCTION / 100 * enduranceCharges()) : 0
    }
    else {
        taken = 1 - getResistances(zoneKey).effective[type] / 100;
        if (type !== "chaos" && passives.armourVsElemental > 0) taken *= 1 - armourReduction(armour, rawHit) * passives.armourVsElemental;
        // Dran's Eye: increased Chaos Damage taken.
        if (type === "chaos") taken *= 1 + uniqueStat("chaosTaken")
    }
    return Math.max(0, taken) * (1 - getDamageReduction()) * brillianceHitTaken()
}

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
        const share = gear[key] + uniqueStat(key);
        if (share > 0) shares[to] = share
    });
    const random = type === "chaos" ? getPassiveStats().chaosAsRandom || 0 : 0;
    if (random > 0) (randomElement ? [randomElement] : ["fire", "cold", "lightning"]).forEach((element, _, list) => shares[element] = (shares[element] || 0) + random / list.length);
    const total = Object.values(shares).reduce((sum, share) => sum + share, 0),
        scale = total > 1 ? 1 / total : 1;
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

// The monsters Effective Life is measured against: the open map's (its biome's monsters, hit size, crit
// chance and extra elemental damage mods) or the zone's at your level, with uniques' and Tormented scaling.
function ehpEnemies(zoneKey = player.zone) {
    const run = player.mapRun,
        zone = zones[run ? labyrinthBiomes[run.biome].zone : zoneKey],
        level = run ? MAX_LEVEL + run.tier : clamp(player.level, zone.min, zone.max),
        hit = run ? Math.floor(enemyHitAt("wastes", MAX_LEVEL) * mapMonsterDamage(run)) : enemyHitAt(zoneKey, player.level);
    return {
        name: run ? run.name : zone.name.split(": ").pop(),
        types: zone.enemies.map(foe => foe.type),
        hit: Math.floor(hit * (1 + uniqueStat("enemyDamage")) * tormentMonsterPower(level)),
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
// except Chaos (unless a unique stops the bypass; Taerkan's on Low Life still lets ES take all of it),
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
    other = Math.max(other, .01 - chaos);
    const manaShield = getPassiveStats().manaShield,
        recoil = uniqueStat("critRecoil") * getMaxHp() * foes.crit / 100 / (foes.hit * perHit * (1 + foes.crit / 200)),
        full = { mana: manaShield > 0 ? getMaxMana() : 0, es: getMaxEs(), life: getLifeCap() },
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
function getEffectiveHp(zoneKey = player.zone) { return Math.round(rawDamageToDeath(ehpEnemies(zoneKey), ehpTaken).raw / ehpLanded()) }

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
        hp = Math.floor(zone.hp * ZONE_MONSTER_LIFE * scale * variance),
        foe = zone.enemies[roll(0, zone.enemies.length - 1)];
    return { name: foe.name, damageType: foe.type, zoneKey: player.zone, level, hp, maxHp: hp, damage: enemyHitAt(player.zone, player.level), crit: 5 }
}

// Damage type for an enemy name (used for saved enemies from before damage types existed).
function enemyDamageType(name) {
    for (const zone of Object.values(zones)) {
        const foe = zone.enemies.find(entry => entry.name === name);
        if (foe) return foe.type
    }
    return "physical"
}

