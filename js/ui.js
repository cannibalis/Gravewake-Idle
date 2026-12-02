// ----- Skill weapons -----
const skillWeaponLabel = skill => skill.weapons.join(" / ");

function canUseSkillWith(skillKey, weapon) { return Boolean(weapon) && skills[skillKey].weapons.includes(weapon.type) }

function skillWeaponReady(skillKey = player.skill) { return canUseSkillWith(skillKey, getEquippedItem("weapon")) }

// Shield Crash also needs a shield in the off hand.
const skillShieldReady = (skillKey = player.skill) => !skills[skillKey].needsShield || hasShield();

// A starting weapon for a skill: the class's usual one if it fits, else a base of the class that fits, else any that fits.
function starterWeaponFor(skillKey, classKey) {
    const skill = skills[skillKey],
        bases = equipmentBases.weapon,
        own = bases.find(def => def.name === classes[classKey].starterWeapon);
    if (skill.weapons.includes(own.type)) return own.name;
    return (bases.find(def => def.classes.includes(classKey) && skill.weapons.includes(def.type)) || bases.find(def => skill.weapons.includes(def.type))).name
}

// Before combat: make sure the active skill has a weapon. Equips one from the pack, or (so nobody gets
// stuck unable to fight) lends a basic one.
function ensureSkillWeapon() {
    if (skillWeaponReady()) return ensureSkillShield();
    const skill = skills[player.skill],
        spare = player.inventory.find(item => item.slot === "weapon" && !item.unidentified && canUseSkillWith(player.skill, item));
    if (spare) {
        equipItem(spare.id);
        notice(`You ready ${spare.name} for ${skill.name}.`);
        return true
    }
    if (packCount() >= INVENTORY_LIMIT) {
        notice(`${skill.name} needs a ${skillWeaponLabel(skill)}. Make room in your Inventory for one.`);
        return false
    }
    const weapon = makeItem("weapon", "Normal", Math.max(1, Math.floor(player.level / 2)), starterWeaponFor(player.skill, player.classKey));
    player.inventory.push(weapon);
    equipItem(weapon.id);
    notice(`The Tarefall quartermaster lends you a ${weapon.name} so you can use ${skill.name}.`);
    return ensureSkillShield()
}

// Shield Crash: readies a shield from the Inventory if one is there.
function ensureSkillShield() {
    if (skillShieldReady()) return true;
    const shield = player.inventory.find(item => item.slot === "offhand" && item.type === "Shield" && !item.unidentified);
    if (shield) {
        equipItem(shield.id);
        if (skillShieldReady()) {
            notice(`You ready ${shield.name} for ${skills[player.skill].name}.`);
            return true
        }
    }
    notice(`${skills[player.skill].name} needs a shield in your off hand.`);
    return false
}

function getSkillStats(skillKey) {
    const skill = skills[skillKey];
    if (!skill) return null;
    const mastered = skillsMastered() && skill.mastered,
        stats = { ...skill, ...(mastered ? skill.mastered : {}), baseCooldown: skill.cooldown, isMastered: Boolean(mastered), ownConvert: skill.effects?.convert };
    return applyRunes(skill.minion ? armySkill(stats, Boolean(mastered)) : stats, skillKey)
}

// ----- Raise Army: minion figures and the stats readout -----
const ARMY_FIGURES = {
    skeletons: `<path d="M12 2.6c-4.3 0-7.4 3-7.4 7 0 2.4 1 4 2.4 5v2.6c0 .9.7 1.5 1.5 1.5h7c.8 0 1.5-.6 1.5-1.5v-2.6c1.4-1 2.4-2.6 2.4-5 0-4-3.1-7-7.4-7z" fill="currentColor"/><circle cx="9.1" cy="10.4" r="1.9" fill="#0d0c10"/><circle cx="14.9" cy="10.4" r="1.9" fill="#0d0c10"/><path d="M11.2 13.6h1.6l-.8 1.5z" fill="#0d0c10"/><path d="M9.6 18.7v2.5M12 18.7v2.5M14.4 18.7v2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`,
    mages: `<path d="M12 2 6.4 9.6v3.3L4.2 22h15.6l-2.2-9.1V9.6z" fill="#5d4f6e"/><path d="M8.9 11.6a3.1 3.1 0 0 1 6.2 0v2.1H8.9z" fill="#0d0c10"/><circle cx="10.8" cy="12.3" r=".6" fill="currentColor"/><circle cx="13.2" cy="12.3" r=".6" fill="currentColor"/><circle class="army-orb" cx="12" cy="17.6" r="2.4" fill="currentColor"/>`,
    wraiths: `<path d="M12 2.4c-4 0-7 3.2-7 7.4V21.4l2.3-1.8 2.4 1.8 2.3-1.8 2.3 1.8 2.4-1.8 2.3 1.8V9.8c0-4.2-3-7.4-7-7.4z" fill="currentColor" opacity=".82"/><path d="M8.6 10.2 11 11.4 8.6 12.4zM15.4 10.2 13 11.4l2.4 1z" fill="#0d0c10"/><path d="M10 15.6c1.2.8 2.8.8 4 0" stroke="#0d0c10" stroke-width="1.2" fill="none" stroke-linecap="round"/>`
};
// Minion Management medallions: larger carved portraits (60x80). .fig is the body, .cut the carved-out holes, .orb/.eyes light up when chosen.
const ARMY_PORTRAITS = {
    skeletons: `<g class="fig"><path d="M30 6c-8.6 0-14.6 6-14.6 14 0 4.8 2 8.2 4.8 10.2v4.6c0 1.6 1.2 2.8 2.8 2.8h14c1.6 0 2.8-1.2 2.8-2.8v-4.6c2.8-2 4.8-5.4 4.8-10.2C44.6 12 38.6 6 30 6z"/><path d="M22 40h16v3H22zM20.5 45h19v3h-19zM22 50h16v3H22zM24 55h12v3H24zM28.6 40h2.8v24h-2.8z"/><path d="M24 64l-3 14h4l2.4-11h5.2l2.4 11h4L36 64z"/><path d="M47 30l3-1 1 34-2 2-2-2z"/><path d="M44 31h9v3h-9z"/></g><g class="cut"><circle cx="24.4" cy="20.6" r="3.8"/><circle cx="35.6" cy="20.6" r="3.8"/><path d="M28.4 27h3.2L30 30z"/><path d="M24.5 33.5h11v1.2h-11z"/></g>`,
    mages: `<g class="fig"><path d="M30 4 18 20v8l-6 48h36l-6-48v-8z"/><path d="M50 22v54h2.4V22z"/></g><g class="cut"><path d="M23.6 25a6.4 6.4 0 0 1 12.8 0v5.4H23.6z"/><path d="M30 40v30" stroke-width="1.2"/></g><circle class="orb" cx="51.2" cy="17" r="4.8"/><circle class="eyes" cx="27.6" cy="26.6" r="1.1"/><circle class="eyes" cx="32.4" cy="26.6" r="1.1"/>`,
    wraiths: `<g class="fig"><path d="M30 5c-9 0-15 7-15 16v20c0 8-4 14-8 20 4 0 6-2 8-3l-1 12c3-1 5-4 7-6l1 10 4-8 4 8 4-8 4 8 1-10c2 2 4 5 7 6l-1-12c2 1 4 3 8 3-4-6-8-12-8-20V21c0-9-6-16-15-16z"/></g><g class="cut"><path d="M21.6 20.6l6 3-6 2.2zM38.4 20.6l-6 3 6 2.2z"/><path d="M24.6 33c3.4 2.4 7.4 2.4 10.8 0" stroke-width="1.6" fill="none"/></g>`
};
const armyPortrait = (type, element) => `<svg class="army-portrait army-${type}${type === "mages" ? ` army-${element.toLowerCase()}` : ""}" viewBox="0 0 60 80" aria-hidden="true">${ARMY_PORTRAITS[type]}</svg>`;
const ARMY_SKULL = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6c-4.3 0-7.4 3-7.4 7 0 2.4 1 4 2.4 5v2.6c0 .9.7 1.5 1.5 1.5h7c.8 0 1.5-.6 1.5-1.5v-2.6c1.4-1 2.4-2.6 2.4-5 0-4-3.1-7-7.4-7z"/><circle cx="9.1" cy="10.4" r="1.9"/><circle cx="14.9" cy="10.4" r="1.9"/></svg>`;
const armyName = () => `${armyCount()} ${armyCount() === 1 ? minionWord(1) : minionTypes[armyState().type].name}${armyState().type === "mages" ? ` (${armyState().element})` : ""}`;
const armyFigure = (type, element, i = 0) => `<svg class="army-figure army-${type}${type === "mages" ? ` army-${element.toLowerCase()}` : ""}" style="--i:${i}" viewBox="0 0 24 24" aria-hidden="true">${ARMY_FIGURES[type]}</svg>`;

// Combat panel: the army beside your Survivor (it flares on each volley; see logVolley).
function renderArmyRow() {
    const row = el("armyRow");
    row.hidden = !usingArmy();
    if (row.hidden) return;
    const army = armyState();
    setHtml("armyRow", `<div class="army-figures">${Array.from({ length: Math.min(armyCount(), MINION_SHOWN) }, (_, i) => armyFigure(army.type, army.element, i)).join("")}</div><span class="army-label">${escapeHtml(armyName())}</span>`)
}

// "See stats": everything that applies to the army right now.
function armyStatsHtml() {
    const skill = getSkillStats(player.skill),
        type = minionTypes[skill.minionType],
        gear = getGearStats(),
        passives = getPassiveStats(),
        reserved = getReservation(),
        volley = calculateHitDamage(skill, "average"),
        pct = value => `${Math.round(value * 100)}%`,
        row = (label, value, note = "") => `<div class="army-stat"><span>${label}</span><b>${value}</b>${note ? `<small>${note}</small>` : ""}</div>`,
        spell = gear.spell + passives.spell + uniqueStat("spellIncreased"),
        element = skill.element === "Physical" ? elementIncreased("Physical", gear, passives) : elementIncreased(skill.element, gear, passives);
    return `<p class="tiny">${escapeHtml(type.text)}</p><div class="army-stats">`
        + row("Army", escapeHtml(armyName()), `${skill.element}${skill.target === "aoe" ? " · Area" : " · Single target"}${skill.isMastered ? " · Mastered" : " · Mastered at level 40"}`)
        + row("Damage per minion hit", formatBig(volley * skill.effects.boltDamage), `average, before critical strikes · includes ${pct(type.manaDamage)} of maximum Mana (${formatBig(getTotalMana() * type.manaDamage)})`)
        + row("Volley damage", formatBig(volley * skill.effects.boltDamage * skill.minionCount), `${skill.minionCount} full hit${skill.minionCount === 1 ? "" : "s"}, each rolling its own critical strike`)
        + row("Volleys per second", fmtNum(1000 / getSkillInterval(skill, true)), "Cast Speed applies")
        + row("Est. DPS", formatBig(getDpsEstimate()), dpsSplitText())
        + row("Critical Strike", `${fmtNum(getCritChance(skill, true))}% ×${fmtNum(getCritMultiplier(true))}`, "with your usual charges")
        + row("Increased Spell Damage", pct(spell))
        + row(`Increased ${skill.element} Damage`, pct(element))
        + row("Upkeep", `${(armyUpkeepEach() * skill.minionCount).toFixed(1)} per second`, `${armyUpkeepEach().toFixed(1)} per minion while you fight (${pct(MINION_UPKEEP_PCT)} of maximum Mana), ${brillianceRank("brl_eldritchBattery") ? "paid from Energy Shield first (Eldritch Battery)" : `paid from Mana (Mana Regeneration ${getManaRegen().toFixed(1)}/s)`} · minions you can't pay for don't strike`)
        + row("Reserved", `${pct(reserved.pct)} of maximum Mana`, `${reserved.mana ? `${formatBig(reserved.mana)} Mana` : ""}${reserved.mana && reserved.es ? " + " : ""}${reserved.es ? `${formatBig(reserved.es)} Energy Shield (Eldritch Battery, so it recharges half as fast)` : ""}${!reserved.total ? "nothing" : ""} · (${pct(MINION_RESERVE_BASE)} + ${pct(MINION_RESERVE_EACH)} per minion) ÷ (1 + ${pct(reservationEfficiency())} Reservation Efficiency${skill.isMastered ? `, ${pct(MINION_MASTERED_EFFICIENCY)} from mastery` : ""})`)
        + row("Army you can use", `${minionCap()} ${minionWord(minionCap())}`, brillianceRank("brl_eldritchBattery") ? "while the reservation stays within 100% of maximum Mana" : "while the reservation stays within 100% of maximum Mana and leaves Mana for one second of upkeep")
        + `</div>`
}

// Start screen: shows the main menu, New Game or Tutorials; null hides them all once a game is on.
function showStartPanel(panel = "mainMenu") {
    ["mainMenu", "newGame", "tutorials"].forEach(id => el(id).hidden = id !== panel);
    el("startArt").hidden = !panel;
    if (panel) ngAnimate();
    if (panel === "mainMenu") renderBackupReminder();
    window.scrollTo?.(0, 0)
}

// Pack targeting, shown on skill cards and in the Change Skill window.
function skillTargetText(skill) {
    if (skill.target === "aoe") return `Area: also hits every other monster in a pack for ${Math.round(AOE_SPLASH * 100)}%`;
    return `Single target: deals ${Math.round(SINGLE_TARGET_MORE * 100)}% more damage`
}

// Skills of `classKey` first, then the rest, each group in table order.
const skillsForClass = classKey => Object.entries(skills).sort(([, a], [, b]) => (skillClass(b) === classKey) - (skillClass(a) === classKey));

// Gold gained: the Hero Bar's gold swells and glows for half a second (each gain restarts it smoothly).
const heroGoldSeen = { player: null, gold: 0 };
let heroGoldPulse = null;
function pulseHeroGold() {
    const node = el("heroGold");
    if (!node.animate || setting("reduceMotion")) return;
    heroGoldPulse?.cancel();
    heroGoldPulse = node.animate([
        { transform: "scale(1)", textShadow: "0 0 0 rgba(241, 209, 138, 0)" },
        { transform: "scale(1.06)", textShadow: "0 0 9px rgba(241, 209, 138, 0.75)", offset: 0.3 },
        { transform: "scale(1)", textShadow: "0 0 0 rgba(241, 209, 138, 0)" }
    ], { duration: 500, easing: "cubic-bezier(.25, .1, .25, 1)" })
}
function renderPlayer() {
    const character = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats(),
        maxHp = getMaxHp(),
        maxMana = getMaxMana();
    const bonusLevels = getBonusLevels();
    el("heroName").textContent = `${classTitle()} · Level ${player.level}${bonusLevels ? ` (+${bonusLevels})` : ""}${getInfiniteRank() > 0 ? ` · Ruin ${getInfiniteRank()}` : ""}`;
    // Gold under the title on every screen (in full up to 9,999,999, then 12.3M; exact amount on hover).
    const gold = Math.floor(player.gold);
    setHtml("heroGold", `<span data-tip="${gold.toLocaleString("en-US")} gold"><b>${gold < 1e7 ? gold.toLocaleString("en-US") : formatBig(gold)}</b> gold</span>`);
    if (heroGoldSeen.player === player && gold > heroGoldSeen.gold) pulseHeroGold();
    heroGoldSeen.player = player;
    heroGoldSeen.gold = gold;
    el("heroMeta").textContent = player.mapRun ? `Endless Labyrinth: ${player.mapRun.name}` : "";
    el("passivePoints").textContent = getPassivePointsAvailable();
    el("passivePoints").parentNode.hidden = !getPassivePointsAvailable();
    el("transmuteValue").textContent = formatCount(player.currencies.transmute);
    el("alterationValue").textContent = formatCount(player.currencies.alteration);
    el("bindingValue").textContent = formatCount(player.currencies.binding);
    el("chaosValue").textContent = formatCount(player.currencies.chaos);
    el("scouringValue").textContent = formatCount(player.currencies.scouring);
    el("exaltedValue").textContent = formatCount(player.currencies.exalted);
    el("twistingValue").textContent = formatCount(player.currencies.twisting);
    el("annulmentValue").textContent = formatCount(player.currencies.annulment);
    el("divineValue").textContent = formatCount(player.currencies.divine);
    el("sacredValue").textContent = formatCount(player.currencies.sacred);
    el("dominanceValue").textContent = formatCount(player.currencies.dominance);
    el("mirrorValue").textContent = formatCount(player.currencies.mirror);
    CURRENCY_KEYS.forEach(type => el(`${type}Value`).parentNode.hidden = !moteSeen(type));
    el("playerClassLabel").textContent = classTitle();
    el("playerLevelLabel").textContent = `Level ${player.level}${bonusLevels ? ` (+${bonusLevels})` : ""} / ${MAX_LEVEL}`;
    el("playerHpText").textContent = `${formatBig(player.hp)} / ${formatBig(maxHp)}`;
    const reserved = getReservation();
    el("playerManaText").textContent = `${Math.floor(player.mana)} / ${maxMana}${reserved.mana ? ` (${formatBig(reserved.mana)} reserved)` : ""}`;
    // At the level cap the XP bar is hidden, then returns as Infinite Tier rank progress once the T10 boss falls.
    const capped = player.level === MAX_LEVEL, infinite = capped && infiniteUnlocked(),
        infInto = infinite ? (player.infiniteKills || 0) % INFINITE_KILLS_PER_RANK : 0;
    el("playerXpRow").hidden = capped && !infinite;
    el("playerXpLabel").textContent = infinite ? `Ruin ${getInfiniteRank()}` : "Experience";
    el("playerXpText").textContent = infinite ? `${infInto} / ${INFINITE_KILLS_PER_RANK} packs` : `${player.xp} / ${player.xpNext}`;
    el("playerHpBar").style.width = `${percent(player.hp,maxHp)}%`;
    const maxEs = getMaxEs();
    el("playerEsRow").hidden = maxEs <= 0;
    el("playerEsText").textContent = `${formatBig(player.es)} / ${formatBig(maxEs)}${reserved.es ? ` (${formatBig(reserved.es)} reserved)` : ""}`;
    renderArmyRow();
    el("playerEsBar").style.width = maxEs > 0 ? `${percent(player.es, maxEs)}%` : "0%";
    el("playerManaBar").style.width = `${percent(player.mana,maxMana)}%`;
    el("playerXpBar").style.width = `${infinite ? percent(infInto, INFINITE_KILLS_PER_RANK) : percent(player.xp, player.xpNext)}%`;
    const skill = getSkillStats(player.skill),
        res = getResistances(),
        armour = getArmour(),
        zoneHit = ehpEnemies().hit,
        // The bracket is the uncapped value after this zone's (or map's) penalty.
        resText = type => { const net = res.raw[type] - (type === "chaos" ? res.chaosPenalty : res.penalty); return type === "chaos" && hasChaosInoculation() ? "100% [max] (Immune)" : `${res.effective[type]}%${res.effective[type] >= res.max[type] ? " [max]" : ""}${net !== res.effective[type] ? ` (${net}%)` : ""}` };
    // The essentials only, as a ledger (Offence / Defence / Resistances); the full sheet is Detailed Stats on the Inventory page.
    const statsHtml = `<div class="qs-head">${qsCell("Est. DPS", formatBig(getDpsEstimate(true)), "dps", dpsSplitText())}${qsCell("Effective Life", formatBig(getEffectiveHp(player.zone, true)), "life", "Raw damage you can take against this zone's (or map's) enemy mix, after every defence, with the charges and buffs you hold now")}</div>`
        + qsSection("off", "Offence", [[qsCell("Crit Chance", `${fmtNum(getCritChance(skill))}%`, "crit"), qsCell("Crit Multi", `×${fmtNum(getCritMultiplier())}`, "crit")]])
        + qsSection("def", "Defence", [[maxEs > 0 ? qsCell("Energy Shield", formatBig(maxEs), "es") : "", qsCell("Life Regen", `${getLifeRegen().toFixed(1)}/s`, "life"), qsCell("Block", `${getBlockChance()}%`, "block")],
            [qsCell("Armour", `${formatBig(armour)} (${Math.round(armourAndItemPhysReduction(armour, zoneHit) * 100)}%)`, "armour", "Reduces Physical hits, best against many small ones"), qsCell("Evasion", `${formatBig(getEvasion())} (${getEvadeChance()}%)`, "evasion", `Chance to evade a hit from a level ${currentMonsterLevel()} monster; higher-level monsters are harder to evade`)]])
        + qsSection("res", "Resistances", [[["fire", "Fire"], ["cold", "Cold"], ["lightning", "Lightning"], ["chaos", "Chaos"]].map(([type, name]) => qsCell(name, `<span class="res-${type}">${type === "chaos" && hasChaosInoculation() ? "Immune" : `${res.effective[type]}%`}</span>`))], escapeHtml(`Fire ${resText("fire")} · Cold ${resText("cold")} · Lightning ${resText("lightning")} · Chaos ${resText("chaos")}${res.penalty ? `
This zone: −${res.penalty}% elemental${res.chaosPenalty ? `, −${res.chaosPenalty}% Chaos` : ""} resistances` : ""}`))
        + (heldAuras().length ? qsAura(heldAuras()) : "");
    // Buffs come and go, so in combat they sit under the Equipped Skill section rather than above it.
    const buffsHtml = buffSummary().map(buff => `<span class="stat-buff"${buff.title ? ` data-tip="${escapeHtml(buff.title)}"` : ""}>${escapeHtml(buff.text)}</span>`).join("");
    setHtml("playerStats", statsHtml);
    setHtml("playerBuffs", buffsHtml);
    setHtml("skillRunes", skillRunesHtml());
    // The Town's hero panel: the same essentials beside the map.
    setHtml("townHeroStats", statsHtml + (buffsHtml && `<div class="qs-buffs">${buffsHtml}</div>`));
    el("townHeroLevel").textContent = el("playerLevelLabel").textContent;
    el("townHeroXpRow").hidden = el("playerXpRow").hidden;
    el("townHeroXp").textContent = `${infinite ? `${el("playerXpLabel").textContent} · ` : ""}${el("playerXpText").textContent}`;
    el("townHeroXpBar").style.width = el("playerXpBar").style.width;
    const wells = Object.values(player.wellUsed).filter(Boolean).length;
    el("townHeroWell").textContent = `Well ${wells}/${Object.keys(zones).length} [+${wells * 2}% XP]`;
    el("townHeroWell").hidden = player.level >= MAX_LEVEL;
    el("equippedSkillName").dataset.tip = `${skill.minion ? `${armyName()}. ${minionTypes[skill.minionType].text}` : skill.description} Requires: ${skillWeaponLabel(skill)}. Interval: ${Math.round(getSkillInterval(skill))}ms${skill.isMastered ? " (mastered)" : ""}. Tags: ${skill.tags.join(", ")}.`;
    el("townHeroSkill").textContent = skill.name;
    el("townHeroSkill").dataset.tip = el("equippedSkillName").dataset.tip;
    if (el("townHeroSigil").dataset.cls !== player.classKey) { el("townHeroSigil").dataset.cls = player.classKey; el("townHeroSigil").innerHTML = ngSigil(player.classKey) }
    if (typeof globesUpdate === "function") globesUpdate();
    startTownHero()
}

// One cell of the combat stat grids: a quiet label and its value, coloured by `tint` (see .stat-* in styles.css).
// Est. DPS's two parts, for its hover text.
const dpsSplitText = (dps = getDpsBreakdown()) => `Hits ${formatBig(dps.hit)} + Damage over Time ${formatBig(dps.dot)} per second, against one monster in a long fight${getSkillStats(player.skill).effects?.drain ? " (Drains counted against packs, which die before a Drain runs out)" : ""}`;
// The hero's quick stats (Town and combat): a tablet (figure over its name), and a ledger section of tablet rows under an engraved mark.
const QS_GLYPHS = {
    off: '<path d="M5 19 17 7l2-4-4 2L3 17M4 14l6 6M3 21l2-2"/>',
    def: '<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6zM12 6v12"/>',
    res: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>',
    aura: '<path d="M12 3l6 6-6 12-6-12zM6 9h12M12 3v18"/>'
};
const qsCell = (label, value, tint = "", title = "") => `<span class="qs-cell${tint ? ` stat-${tint}` : ""}"${title ? ` data-tip="${title}"` : ""}><b>${value}</b><em>${label}</em></span>`;
// Its name links to Detailed Stats (openDetailedStats).
const qsSection = (glyph, name, rows, title = "") => `<div class="qs-sec"${title ? ` data-tip="${title}"` : ""}><svg class="qs-glyph" viewBox="0 0 24 24" aria-hidden="true">${QS_GLYPHS[glyph]}</svg><span class="qs-title stat-link" role="link" data-detailed-stats data-tip="More Details...">${name}</span>${rows.map(row => row.filter(Boolean)).map(row => `<div class="qs-row" style="--n:${row.length}">${row.join("")}</div>`).join("")}</div>`;
// The held aura (under Resistances): its gem, name and level. Reservation and effect stay on the paperdoll and in Buffs.
const qsAura = keys => `<div class="qs-sec"><svg class="qs-glyph" viewBox="0 0 24 24" aria-hidden="true">${QS_GLYPHS.aura}</svg><span class="qs-title stat-link" role="link" data-detailed-stats data-tip="More Details...">${keys.length > 1 ? "Auras" : "Aura"}</span>`
    + keys.map(key => `<div class="qs-aura on" style="${auraLookVars(key)}" data-tip="${escapeHtml(auraLevelTip(key))}">${auraGem(key)}<span><b>${escapeHtml(auras[key].name)}</b><em>Level ${AURA_NUMERALS[auraLevel()]}</em></span></div>`).join("") + `</div>`;
const statCell = (label, value, tint = "", title = "") => `<span class="stat${tint ? ` stat-${tint}` : ""}"${title ? ` data-tip="${title}"` : ""}><em>${label}</em><b>${value}</b></span>`;

function renderEnemy() {
    if (!enemy) {
        el("enemyName").textContent = "No enemy engaged";
        el("enemyName").className = "enemy-name";
        setHtml("enemyZone", player.mapRun ? "Map paused" : "Combat paused");
        el("enemyHpText").textContent = "—";
        el("enemyHpLabel").textContent = "Enemy Life";
        el("enemyHpBar").style.width = "0%";
        el("enemyHpRow").hidden = false;
        el("enemyLifeBar").hidden = false;
        el("enemyPackBars").hidden = true;
        setHtml("enemyStats", `<span class="enemy-status">Return to town to begin combat</span>`);
        return
    }
    el("enemyName").textContent = enemy.rarity === "Rare" ? `${enemy.name} (${enemy.baseName})` : enemy.name;
    el("enemyName").className = `enemy-name ${(enemy.rarity || "Normal").toLowerCase()}`;
    const run = enemy.mapEnemy ? player.mapRun : null;
    setHtml("enemyZone", `<span class="ez-place">${escapeHtml(run ? mapRunTitle(run) : `${enemy.training ? "Training Grounds · " : ""}${zones[enemy.zoneKey].name}`)}</span> <span class="ez-level">· Enemy Level ${enemy.level}</span>`);
    el("enemyHpText").textContent = `${formatBig(enemy.hp)} / ${formatBig(enemy.maxHp)}`;
    el("enemyHpBar").style.width = `${percent(enemy.hp,enemy.maxHp)}%`;
    const members = packBarLife(enemy),
        share = enemy.maxHp / members.length,
        pack = members.length > 1;
    // A pack shows each member's own Life above its bar instead of the total.
    el("enemyHpLabel").textContent = "Enemy Life";
    el("enemyHpRow").hidden = pack;
    el("enemyLifeBar").hidden = pack;
    el("enemyPackBars").hidden = !pack;
    const memberMax = Math.max(1, Math.round(share));
    if (pack) setHtml("enemyPackBars", members.map(life => `<div class="pack-member ${life > 0 ? "" : "slain"}" data-tip="Pack damage is reduced for each slain member."><span class="pack-hp">${formatBig(Math.min(Math.ceil(life), memberMax))} / ${formatBig(memberMax)}</span><div class="bar health"><span style="width:${percent(life, share)}%"></span></div></div>`).join(""));
    const type = enemy.damageType || "physical";
    const statuses = enemyStatusSummary();
    if (enemy.cleaved) statuses.push(`Cleaved ×${enemy.cleaved}`);
    setHtml("enemyStats", `${statuses.length ? `<p class="el-line"><span class="el-gut">Monster Debuffed</span><span>${statuses.map(text => `<span class="kw-${text.startsWith("Aftershock") ? aftershockKw() : ENEMY_STATUS_KW[text.split(" ")[0]] || "physical"}">${effectMarkup(escapeHtml(text))}</span>`).join('<span class="el-sep">·</span>')}</span></p>` : ""}${enemy.mods?.length ? `<p class="el-line el-mods"><span class="el-gut">Monster Mods</span><span>${enemy.mods.map(key => `<b>${monsterModDefs[key].name}</b>: ${monsterModDefs[key].text}`).join("<br>")}</span></p>` : ""}${tabletCell(`<span class="kw-${type}">${damageTypeNames[type]}</span> Damage`, formatBig(enemy.damage), "", `One hit from this monster, before your defences`)}${tabletCell("You take", `~${Math.round(getHitMultiplier(type, enemy.damage) * 100)}%`, "life", "How much of each hit gets through your defences")}${run ? `${tabletCell("Map tier", `${run.tier}${run.infinite ? ` · Ruin ×${formatNumber(Number(infiniteEnemyMore(runInfiniteRank(run)).toFixed(2)))} life, ×${formatNumber(Number(infiniteEnemyDamageMore(runInfiniteRank(run)).toFixed(2)))} damage` : ""}`, "map")}${tabletCell("Monster power", `+${mapRunPowerPercent(run).toLocaleString()}% life, +${mapRunPowerPercent(run, "damage").toLocaleString()}% damage`, "life", "Everything that strengthens this map's monsters: tier, map modifiers, Ruin and Tomes")}` : training && enemy.training ? trainingCells() : ""}`)
}

// The enemy strip under the Battleground: figure-over-name tablets in two halves split by hairlines (see .el-* in styles.css).
const tabletCell = (label, value, tint = "", title = "") => `<span class="el-tab${tint ? ` el-${tint}` : ""}"${title ? ` data-tip="${title}"` : ""}><b>${value}</b><em>${label}</em></span>`;
// Muted colour of each debuff on the enemy, keyed by its first word (anything unlisted reads as physical).
// Aftershocks take their hit's damage type (aftershockKw).
const ENEMY_STATUS_KW = { Frozen: "cold", Chilled: "cold", Shocked: "lightning", Burning: "fire", Beam: "fire", Poison: "chaos", Wither: "chaos", Drained: "chaos" };

// Training Grounds results since you started: damage dealt per second of combat, average time to kill, falls.
function trainingCells() {
    const life = player.lifetime, seconds = life.combatSeconds - training.seconds;
    return tabletCell("Measured DPS", seconds ? formatBig((life.damageDealt - training.damage) / seconds) : "—", "dps", `All damage dealt over ${seconds}s of training, overkill left out. Est. DPS assumes one monster that never dies.`)
        + tabletCell("Avg kill time", training.kills ? `${(training.killSeconds / training.kills).toFixed(1)}s (${training.kills})` : "—", "", "Average seconds to beat each monster, and how many you've beaten")
        + tabletCell("Falls", training.falls, "life", "Times you would have died")
}

// ----- Detailed Stats (Inventory, left column) -----
// The muted colour of each readout (only the number is coloured; see .ds-* in styles.css). Rows not listed stay plain.
const DS_TINTS = {
    "Effective HP": "life", "Maximum Life": "life", "Life Regeneration": "life", "Life on Kill": "life", "Life Leech": "life",
    "Maximum Energy Shield": "es", "Energy Shield Recharge": "es", "Energy Shield Leech": "es",
    "Maximum Mana": "mana", "Mind Over Matter": "mana", "Mana Regeneration": "mana", "Mana on Kill": "mana",
    "Armour": "armour", "Less Physical Damage taken from Hits": "armour", "Block Chance": "armour", "Damage Reduction": "armour", "Evasion Rating": "evasion",
    "Estimated DPS": "dps", "Hit DPS": "dps", "Damage over Time DPS": "dps", "Average Hit": "dps", "Critical Strike Chance": "dps", "Critical Strike Multiplier": "dps",
    "Gold found": "gold"
};
// What a Detailed Stats line does, in one plain line, shown above where it comes from.
const DS_HELP = {
    "Estimated DPS": "Damage you deal each second to one target, hits and damage over time together.",
    "Hit DPS": "Damage your hits deal each second.",
    "Damage over Time DPS": "Damage that keeps hurting after the hit, each second.",
    "Average Hit": "Damage of one typical hit.",
    "Critical Strike Chance": "Chance for a hit to strike critically.",
    "Critical Strike Multiplier": "How much harder a critical strike hits than a normal one.",
    "Non-critical hits deal less": "Hits that don't strike critically deal this much less.",
    "Attack Speed": "Attacks each second.",
    "Cast Speed": "Casts each second.",
    "Uses per second": "Times your skill is used each second.",
    "Extra Hit Chance": "Chance for an attack to hit once more.",
    "Double Cast Chance": "Chance for a spell to cast twice.",
    "Mana Cost": "Mana spent each time you use your skill.",
    "Effective HP": "Raw damage you can take here before you die, after every defence.",
    "Maximum Life": "Reach zero Life and you die.",
    "Maximum Energy Shield": "Takes damage before your Life, and recharges.",
    "Energy Shield Recharge": "How fast your Energy Shield refills.",
    "Maximum Mana": "Spent to use your skill. Auras and minions reserve part of it.",
    "Mind Over Matter": "Part of the damage you take is paid from Mana instead of Life.",
    "Life Regeneration": "Life restored each second.",
    "Mana Regeneration": "Mana restored each second.",
    "Life on Kill": "Life restored for each kill.",
    "Mana on Kill": "Mana restored for each kill.",
    "Life Leech": "Part of the damage you deal returns as Life.",
    "Energy Shield Leech": "Part of the damage you deal returns as Energy Shield.",
    "Chaos Damage leeched as Life": "Part of your Chaos damage returns as Life.",
    "Armour": "Reduces Physical damage from hits. Best against many small hits.",
    "Increased Physical Damage Reduction": "Reduces Physical damage from hits, on top of Armour.",
    "Less Physical Damage taken from Hits": "Less Physical damage from hits, after Armour.",
    "Evasion Rating": "Chance to avoid a hit entirely. Higher-level monsters are harder to evade.",
    "Block Chance": "Chance to block a hit.",
    "Item Quantity": "More items from every kill.",
    "Item Rarity": "Items drop Magic, Rare and Unique more often."
};
const dsHelp = label => DS_HELP[label] || (/^(Fire|Cold|Lightning) Resistance$/.test(label) ? `Reduces ${label.split(" ")[0]} damage you take. Zones and maps lower it.`
    : label === "Chaos Resistance" ? "Reduces Chaos damage you take. Zones and maps lower it." : "");
// Every number the game's math produces, each with where it comes from. The breakdowns repeat the
// formulas in stats.js / items.js; anything those formulas multiply on top shows as "other modifiers".
function renderDetailedStats() {
    if (!steadyEstimate) return steadily(renderDetailedStats);
    const character = classes[player.classKey],
        gear = getGearStats(),
        passives = getPassiveStats(),
        skill = getSkillStats(player.skill),
        isSpell = skill.type === "spell",
        level = getEffectiveLevel(),
        n = value => Math.round(value).toLocaleString(),
        pct = value => `${Number((value * 100).toFixed(1))}%`,
        signed = (value, fmt = n) => `${value < 0 ? "−" : "+"}${fmt(Math.abs(value))}`,
        // [label, value] pairs → "+756 from Gear | +126 from Passives" (zeros left out).
        from = (parts, fmt = n) => parts.filter(([, value]) => Math.abs(value) >= .0005).map(([label, value]) => `${signed(value, fmt)} from ${label}`).join(" | "),
        tipOf = (label, detail) => [dsHelp(label), detail ? String(detail).replace(/<[^>]*>/g, "") : ""].filter(Boolean).join("\n"),
        row = (label, value, detail = "", tint = DS_TINTS[label] || "") => value === "" ? `<div class="ds-row${tint ? ` ds-${tint}` : ""}"${dsHelp(label) ? ` data-tip="${escapeHtml(dsHelp(label))}"` : ""}><span>${label}</span><b></b></div>${detail ? `<div class="ds-from">${detail}</div>` : ""}`
            : `<div class="ds-row${tint ? ` ds-${tint}` : ""}"${tipOf(label, detail) ? ` data-tip="${escapeHtml(tipOf(label, detail))}"` : ""}><span>${label}</span><b>${value}</b></div>`,
        // Joins detail pieces, skipping empty ones.
        join = (...parts) => parts.filter(Boolean).join(" · "),
        // One group of stats under a centred heading, as on a Path of Exile character sheet.
        section = (title, key, rows) => `<section class="ds-card ds-${key}"><h4 class="ds-head">${title}</h4>${rows.join("")}</section>`,
        // A pool built as (flat parts) × (1 + increased parts) × other multipliers.
        pool = (total, flatParts, incParts) => {
            const flat = flatParts.reduce((sum, [, value]) => sum + value, 0),
                inc = incParts.reduce((sum, [, value]) => sum + value, 0),
                other = total - flat * (1 + inc);
            return from([...flatParts, ...(inc ? [[`% increased (${incParts.filter(([, value]) => value).map(([label, value]) => `${label} ${pct(value)}`).join(", ")})`, flat * inc]] : []), ["other modifiers", Math.abs(other) >= 1 ? other : 0]])
        };
    const maxHp = getMaxHp(), maxEs = getMaxEs(), maxMana = getMaxMana(),
        reserved = getReservation(),
        reservedText = (amount, withAura = true) => amount ? ` | −${n(amount)} reserved by ${[minionReservePct() ? "Raise Army" : "", withAura && auraManaPct() ? heldAuras().map(key => auraTitle(key)).join(" and ") : ""].filter(Boolean).join(" and ")}` : "";

    // Effective HP, built up one defence layer at a time against this zone's (or map's) enemy mix: the pools
    // you spend on unmitigated hits (most Chaos damage skips Energy Shield), then each mitigation layer, then avoidance.
    const foes = ehpEnemies(),
        hit = foes.hit,
        dr = getDamageReduction(),
        mom = passives.manaShield,
        lessTaken = (1 - dr) * .9 ** hhStacks("armoured"),
        grazed = lessTaken * (1 - grazeLess()) * (1 - absorbLess()), // the class's own layer: Graze or Absorb
        bare = rawDamageToDeath(foes, () => 1),
        full = rawDamageToDeath(foes, ehpTaken),
        evade = getEvadeChance() / 100,
        steps = [bare.raw, rawDamageToDeath(foes, () => lessTaken).raw, rawDamageToDeath(foes, () => grazed).raw, rawDamageToDeath(foes, (type, part) => type === "physical" ? grazed : ehpTaken(type, part)).raw, full.raw];
    steps.push(steps[4] / (1 - evade), steps[4] / ehpLanded());
    const ehp = getEffectiveHp(),
        esLeft = maxEs - full.spent.es >= 1 ? `; ${n(maxEs - full.spent.es)} Energy Shield is left when Life runs out, as part of each Chaos hit skips it` : "",
        ehpDetail = from([["Life", bare.raw - bare.spent.es - bare.spent.mana], ["Energy Shield", bare.spent.es], ["Mana (Mind Over Matter)", bare.spent.mana], ["Damage Reduction", steps[1] - steps[0]], [classes[player.classKey].absorb ? "Absorb" : "Graze", steps[2] - steps[1]], ["Resistances & immunities", steps[3] - steps[2]], ["Armour", steps[4] - steps[3]], ["Evasion", steps[5] - steps[4]], ["Block", steps[6] - steps[5]]]);

    const res = getResistances(),
        resBonus = uniqueStat("elementalResFlat") - uniqueStat("elementalResLoss") + runeStat("elementalRes") + ENDURANCE_RES * enduranceCharges(),
        resRow = (type, label, own) => type === "chaos" && hasChaosInoculation() ? row(`${label} Resistance`, "100%", "Immunity to Chaos Damage [Chaos Inoculation]", type) : row(`${label} Resistance`, `${res.effective[type]}%${res.raw[type] - (type === "chaos" ? res.chaosPenalty : res.penalty) !== res.effective[type] ? ` (${res.raw[type] - (type === "chaos" ? res.chaosPenalty : res.penalty)}%)` : ""}`, join(from([["Gear", own], ...(type !== "chaos" ? [["All Elemental (gear)", gear.elementalRes], ["Passives", passives.elementalRes], ["Runes", runeStat("elementalRes")], ["Aura", auraStat("elementalRes")], ["Uniques & charges", resBonus - runeStat("elementalRes")]] : [["Passives", passives.chaosRes], ["Aura", auraStat("chaosRes")]])], value => `${n(value)}%`), `total ${res.raw[type] - (type === "chaos" ? res.chaosPenalty : res.penalty)}%${(type === "chaos" ? res.chaosPenalty : res.penalty) ? ` after −${type === "chaos" ? res.chaosPenalty : res.penalty}% here` : ""}, max ${res.max[type]}%`), type);

    const armour = getArmour(),
        converted = passives.blockToArmour > 0 ? getRawBlock() * passives.blockToArmour : 0,
        fullLife = uniqueStat("fullLifeArmour") && atFullLife() ? uniqueStat("fullLifeArmour") : 0,
        armourDetail = pool(armour,
            [["Class", character.armour], ["Levels", level * character.armourPerLevel], ["Gear", gear.armour], ["Bedrock", brillianceRank("brl_unbreakable") ? gear.bodyArmour : 0], ["Passives", passives.armour], ["Block conversion", converted], ["Glutton's Maw", uniqueStat("regenToArmour") * getRawLifeRegen()]],
            [["Strength", strengthArmourPct()], ["Passives", passives.armourPct], ["Jewels", gear.armourPct], ["Runes", runeStat("armourPct")], ["Aura", auraStat("armourPct")], ["Global Defences", gear.globalDefences / 100 + uniqueStat("globalDefences")], ["full Life", fullLife]]);
    const evasion = getEvasion(),
        evasionDetail = pool(evasion,
            [["Class", character.evasion], ["Levels", level * character.evasionPerLevel], ["Gear", gear.evasion], ["Passives", passives.evasion]],
            [["Dexterity", dexterityEvasionPct()], ["Global Defences", gear.globalDefences / 100 + uniqueStat("globalDefences")], ["Passives", passives.evasionPct], ["Jewels", gear.evasionPct], ["Runes", runeStat("evasionPct")], ["Aura", auraStat("evasionPct")], ["Uniques", uniqueStat("evasionIncreased") + (buffStacks("felineGrace") ? 1 : 0)], ["Wind Dancer", brillianceRank("brl_windDancer") ? 1 : 0], ["Frenzy", FRENZY_EVASION / 100 * frenzyCharges()]]);

    const attr = key => { const g = gear[key] || 0, p = passives[key] || 0; return from([["Class", character[key]], ["Gear", g], ["Passives", p], ["Wind Dancer", key === "dex" && brillianceRank("brl_windDancer") ? 50 : 0]]) + (gear.globalAttributes ? ` | +${gear.globalAttributes}% from The Polymath's` : "") + (gear[`${key}Pct`] ? ` | +${pct(gear[`${key}Pct`])} from jewels` : "") + (uniqueStat("intToStr") && key !== "dex" ? ` | Makoan Ward turns Intelligence into Strength` : "") };

    // Offence: the hit before "increased" and "more" bonuses, then everything multiplied on top.
    const statValue = getAttribute(skill.stat),
        hitParts = isSpell ?
            [["Spell base (level)", getSpellBase()], ["Gear Spell Damage", gear.spellDamage], ["Passives", passives.spellDamage], ["Cult of Embers", player.town.cult * townUpgrades.cult.damage], ["Energy Shield (skill)", skill.effects?.esDamage ? getMaxEs() * skill.effects.esDamage : 0]] :
            [["Class weapon roll", (character.minDamage + character.maxDamage) / 2], ["Weapon & gear", gear.damage], ["Passives", passives.damage], ["Blacksmith", player.town.blacksmith * townUpgrades.blacksmith.damage], ["Uniques", uniqueStat("flatPhysAttack") + (uniqueStat("physPerArmour") ? Math.floor(armour * uniqueStat("physPerArmour")) : 0) + strChaosDamage(true)], ["Armour (skill)", skill.effects?.armourDamage ? armour * skill.effects.armourDamage : 0], ["Life or Evasion (skill)", defenceDamage(skill)]],
        hitBase = hitParts.reduce((sum, [, value]) => sum + value, 0),
        scale = getSkillDamageScale(skill),
        beforeBonuses = (hitBase + statValue * skill.coefficient + skill.flat) * scale,
        avgHit = calculateHitDamage(skill, "average"),
        crit = getCritChance(skill),
        speed = getSpeedMultiplier(skill),
        uses = Math.min(1000 / getSkillInterval(skill), MAX_ATTACKS_PER_TICK),
        extraHits = extraHitChance(skill),
        dps = getDpsBreakdown(),
        speedParts = isSpell ?
            [["Gear", gear.castSpeed / 100], ["Passives", passives.castSpeed], ["Runes", runeStat("speed")], ["Uniques", uniqueStat("castSpeedIncreased") + uniqueStat("actionSpeedIncreased") + uniqueStat("minionSpellSpeed") * activeMinions() + elementalSpeed(skill)]] :
            [["Weapon", gear.weaponBaseSpeed * gear.weaponLocalSpeed - 1], ["Gear", gear.speed / 100], ["Passives", passives.attackSpeed], ["Runes", runeStat("speed")], ["dual wielding", isDualWielding() ? passives.dualWieldSpeed + uniqueStat("dualWieldSpeed") : 0], ["Uniques", uniqueStat("attackSpeedIncreased") + uniqueStat("actionSpeedIncreased") + elementalSpeed(skill)]],
        costCut = Math.min(.5, passives.manaCostReduction + gear.manaCostReduction + runeStat("manaCost")),
        runes = activeRunes();

    const wellBonus = Object.values(player.wellUsed).filter(Boolean).length * .02,
        findBonus = passives.loot + gear.itemDrop + uniqueStat("itemFind"),
        manaOnKill = passives.manaOnKillPct + gear.manaOnKill + uniqueStat("manaOnKill"),
        leechDetail = pool => leechIsInstant(pool === "Life" ? "life" : "es") ? `Instant (Brilliance), up to ${pct(LEECH_INSTANCE_MAX)} of maximum ${pool} per hit` : `Each hit recovers ${pct(LEECH_RATE)} of maximum ${pool} per second until used up (up to ${pct(LEECH_INSTANCE_MAX)} per hit), at most ${pct(LEECH_RATE_CAP[pool === "Life" ? "life" : "es"])}/s in total${leechIncreased() ? ` | ${pct(leechIncreased())} increased Leech` : ""}`;

    // A re-render swaps every row, so note the row at the top of the scrolled panel and put it back in the same place.
    const box = el("detailedStats"),
        topOf = node => node.getBoundingClientRect().top - box.getBoundingClientRect().top,
        anchor = box.scrollTop > 0 && [...box.querySelectorAll(".ds-row")].find(node => topOf(node) >= 0),
        anchorLabel = anchor && anchor.firstChild.textContent,
        anchorTop = anchor && topOf(anchor);
    setHtml("detailedStats", [
        section("Attributes", "attributes", [
            row("Strength", n(getAttribute("str")), join(attr("str"), `+${strengthLife()} maximum Life, +${Math.round(strengthArmourPct() * 100)}% increased Armour`), "str"),
            row("Dexterity", n(getAttribute("dex")), join(attr("dex"), `+${Math.round(dexterityEvasionPct() * 100)}% increased Evasion`), "dex"),
            row("Intelligence", n(getAttribute("int")), join(attr("int"), `+${Math.round(intelligenceEsPct() * 100)}% increased Energy Shield, +${intelligenceMana()} maximum Mana, +${(getAttribute("int") * INT_MANA_REGEN).toFixed(1)} Mana/s`), "int")
        ]),
        section(`Offence · ${escapeHtml(skill.name)}`, "offence", [
            row("Skill", `${isSpell ? "Spell" : "Attack"} · ${Object.entries(damageSplit(skill)).map(([element, share]) => share < 1 ? `${element} ${pct(share)}` : element).join(" / ")}`, `${skill.isMastered ? "Mastered · " : ""}scales with ${skill.stat.toUpperCase()} ×${fmtNum(skill.coefficient)}${skill.flat ? `, +${skill.flat} flat` : ""}`),
            row("Runic Supports", `${runes.length} / ${RUNE_SLOTS - (runeSlotOpen(SEAL_RUNE_SLOT) ? 0 : 1)}`, runes.length ? join(runes.map(rune => escapeHtml(rune.name)).join(", "), [["increased Damage", runeStat("damage")], ["more Damage", runeStat("more")]].filter(([, value]) => value).map(([label, value]) => `${value < 0 ? "−" : "+"}${pct(Math.abs(value))} ${value < 0 ? label.replace("more", "less") : label}`).join(" | ")) : `First slot opens at level ${MILESTONE_EVERY}`),
            row("Estimated DPS", n(Math.floor(dps.total)), !skillWeaponReady() ? "Equip a weapon this skill can use" : "against one monster in a long fight: crits, extra hits, speed, charges, debuffs and damage over time at their usual level"),
            row("Hit DPS", n(dps.hit), "hits, Aftershocks and Unstable Dynamo"),
            row("Damage over Time DPS", n(dps.dot), "Ignite, Bleed, Poison and Essence Drain, at the stacks your hits keep up"),
            row("Average Hit", n(avgHit), join(from([...hitParts, [`${skill.stat.toUpperCase()} scaling`, statValue * skill.coefficient], ["skill", skill.flat]]), `×${fmtNum(scale)} skill effectiveness = ${n(beforeBonuses)} · ×${fmtNum(avgHit / Math.max(1, beforeBonuses))} from increased & more damage${skill.effects?.statMore ? ` (×${fmtNum(statStackMore(skill))} from ${getAttribute(skill.stat)} ${({ str: "Strength", dex: "Dexterity", int: "Intelligence" })[skill.stat]})` : ""}`)),
            row("Critical Strike Chance", `${fmtNum(crit)}%`, from([["Class", character.crit], ["Gear", gear.crit], ["The Surgeon's", gear.surgeon], ["Passives", passives.crit + (isSpell ? passives.spellCrit : 0)], ["Uniques", uniqueStat("critFlat")], ["Runes", runeStat("crit")], ["Skill", skill.effects?.critBonus || 0], ["Power Charges", POWER_CRIT * powerCharges()]], value => `${Number(value.toFixed(1))}%`)),
            row("Critical Strike Multiplier", `×${fmtNum(getCritMultiplier(false, skill))}`, from([["base", CRIT_MULTIPLIER], ["Runes", runeStat("critMulti")], ["Passives", passives.critMulti], ["Gear", gear.critMulti], ["Uniques", uniqueStat("critMulti")], ["The Surgeon's", gear.surgeonCritDamage / 100], ["Hunter's Mark", huntersMarkMulti(skill)]], fmtNum)),
            nonCritFactor(skill) < 1 ? row("Non-critical hits deal less", pct(1 - nonCritFactor(skill))) : "",
            row(isSpell ? "Double Cast Chance" : "Extra Hit Chance", pct(extraHits), `max ${pct(MAX_REPEAT_CHANCE)}${isSpell ? "" : " before Twin Arrows"}`),
            row(isSpell ? "Cast Speed" : "Attack Speed", `+${Math.round((speed - 1) * 100)}%`, from([...speedParts, ["charges, buffs and other modifiers", speed - 1 - speedParts.reduce((sum, [, value]) => sum + value, 0)]], pct)),
            row("Uses per second", fmtNum(uses), `base ${fmtNum(1000 / skill.cooldown)}/s × ${fmtNum(speed)} speed${uses >= MAX_ATTACKS_PER_TICK ? ` (capped at ${MAX_ATTACKS_PER_TICK})` : ""}`),
            row("Action Points per second", n(getActionPointsPerTick(skill)), join(`${n(ACTION_COST)} AP per use`, `${n(player.attackMeter)} banked`)),
            row("Mana Cost", n(getManaCost(skill)), `${skill.mana} base${costCut ? ` | −${pct(costCut)} reduced Mana Costs` : ""}${brillianceCostMore() !== 1 ? ` | ${pct(brillianceCostMore() - 1)} more from Brilliance` : ""}`)
        ]),
        section("Defence", "defence", [
            row(heldAuras().length > 1 ? "Auras" : "Aura", heldAuras().length ? escapeHtml(heldAuras().map(key => auraTitle(key)).join(" and ")) : "None", heldAuras().length ? join(heldAuras().map(key => auraText(key).join(", ")).join("; "), `reserves ${pct(auraReservePct())} of maximum ${usingBloodMagic() ? "Life (Blood Magic)" : "Mana"}`) : "Choose one in the paperdoll's aura socket"),
            row("Effective HP", n(ehp), `vs ${foes.name} (hits of ~${n(hit)}${esLeft}): ${ehpDetail}`),
            row("Maximum Life", n(maxHp), hasChaosInoculation() ? "Chaos Inoculation" : pool(maxHp, [["Class", character.life], ["Levels", level * lifePerLevel()], ["Strength", strengthLife()], ["Gear", gear.life], ["Passives", treeLifeToEs() ? 0 : passives.life], ["Uniques", uniqueStat("lifeFlat")]], [["Passives", treeLifeToEs() ? 0 : passives.lifePct], ["Jewels", gear.lifePct], ["Uniques", uniqueStat("lifeIncreased") + boonLifeIncrease()], ["Milestones", milestoneBonus()], ["Runes", runeStat("lifePct")]])),
            row("Maximum Energy Shield", n(maxEs), maxEs || reserved.es ? pool(getTotalEs(), [["Gear", gear.energyShield], ["Passives", passives.energyShield], ["Passive Life (Grimrot Methods)", treeLifeToEs() ? passives.life : 0]], [["Intelligence", intelligenceEsPct()], ["Global Defences", gear.globalDefences / 100 + uniqueStat("globalDefences")], ["Passives", passives.energyShieldPct], ["Jewels", gear.esPct], ["Uniques", uniqueStat("esIncreased") + boonEsIncrease()], ["Milestones", milestoneBonus()], ["Runes", runeStat("esPct")]]) + reservedText(reserved.es, false) : ""),
            row("Maximum Mana", n(maxMana), pool(getTotalMana(), [["Class", character.mana], ["Levels", level * 4], ["Intelligence", intelligenceMana()], ["Gear", gear.mana], ["Passives", passives.mana]], [["Passives", passives.manaPct], ["Eternal Ward", -brillianceValue("brl_eternalWard", "mana")]]) + reservedText(reserved.mana)),
            mom ? row("Mind Over Matter", pct(mom), "Share of hit damage taken from Mana before Life") : "",
            row("Armour", `${n(armour)} (${pct(armourAndItemPhysReduction(armour, hit))})`, join(armourDetail, `reduces a ${n(hit)} hit by ${pct(armourAndItemPhysReduction(armour, hit))} (max ${pct(MAX_ARMOUR_REDUCTION)})`)),
            passives.physDr ? row("Less Physical Damage taken from Hits", pct(passives.physDr), `Passives; with Armour, reduces a ${n(hit)} hit by ${pct(physicalArmourReduction(armour, hit))} (max ${pct(MAX_ARMOUR_REDUCTION)})`) : "",
            gear.physTaken ? row("Physical Damage taken from Hits", n(gear.physTaken)) : "",
            gear.physReduction ? row("Increased Physical Damage Reduction", pct(gear.physReduction)) : "",
            row("Evasion Rating", `${n(evasion)} (${getEvadeChance()}%)`, join(evasionDetail, `${getEvadeChance()}% chance to evade a level ${currentMonsterLevel()} monster (max ${getMaxEvade()}%)`)),
            row("Block Chance", `${getBlockChance()}%`, `${n(getRawBlock())}% before the ${getMaxBlock()}% cap${getPassiveStats().block && !hasShield() ? " | passive Block needs a shield" : ""}`),
            row("Damage Reduction", pct(dr), `max ${pct(MAX_DAMAGE_REDUCTION)}`)
        ]),
        section("Resistances", "resistances", [
            resRow("fire", "Fire", gear.fireRes), resRow("cold", "Cold", gear.coldRes), resRow("lightning", "Lightning", gear.lightningRes), resRow("chaos", "Chaos", gear.chaosRes),
            row("Damage taken per hit here", "", damageTypes.map(type => `${damageTypeNames[type]} ${Math.round(getTakenMultiplier(type, hit) * 100)}%`).join(" | "))
        ]),
        section("Recovery", "recovery", [
            row("Life Regeneration", `${getLifeRegen().toFixed(1)}/s`, from([["level", 1 + level * REGEN_PER_LEVEL], ["Gear", gear.regen], ["Passives", passives.regen], ["Uniques", uniqueStat("regenFlat")], ["Energy Shield", getLifeRegen() > 0 ? esLifeRegen() : 0], [`% of Life (Herb Garden ${pct(player.town.garden * townUpgrades.garden.regenPct)}, Passives ${pct(passives.regenPct)}${auraStat("regenPct") ? `, ${heldAuras().filter(key => auras[key].stats.regenPct).map(key => auraTitle(key)).join(" and ")} ${pct(auraStat("regenPct"))}` : ""})`, maxHp * (player.town.garden * townUpgrades.garden.regenPct + passives.regenPct + uniqueStat("regenPct") + auraStat("regenPct"))]], value => value.toFixed(1))),
            row("Mana Regeneration", `${getManaRegen().toFixed(1)}/s`, from([["base", 3], ["Intelligence", getAttribute("int") * INT_MANA_REGEN], ["Herb Garden", player.town.garden * townUpgrades.garden.manaRegen], ["Gear", gear.manaRegen], ["Passives", passives.manaRegen]], value => value.toFixed(1))),
            maxEs ? row("Energy Shield Recharge", `${pct(ENERGY_SHIELD_FAST_RECHARGE)}/s`, `${pct(esRechargeWhileHit())}/s while being hit${esRechargeFaster() ? ` | ${pct(esRechargeFaster())} faster (Grimrot Methods, jewels and Discipline)` : ""}${player.town.cult ? ` | +${pct(player.town.cult * townUpgrades.cult.esRegenPct)}/s from the Cult of Embers` : ""}`) : "",
            row("Life on Kill", pct(getLifeOnKill()), from([["base", KILL_LIFE_RECOVERY], ["Passives", passives.lifeOnKillPct], ["Gear", gear.lifeOnKill], ["Uniques", uniqueStat("lifeOnKill")], ["Runes", runeStat("lifeOnKill")]], pct)),
            getLifeLeech() ? row("Life Leech", pct(getLifeLeech()), leechDetail("Life")) : "",
            getChaosLeech() ? row("Chaos Damage leeched as Life", pct(getChaosLeech()), leechDetail("Life")) : "",
            getEsLeech() ? row("Energy Shield Leech", pct(getEsLeech()), leechDetail("Energy Shield")) : "",
            row("Mana on Kill", pct(manaOnKill), from([["Passives", passives.manaOnKillPct], ["Gear", gear.manaOnKill], ["Uniques", uniqueStat("manaOnKill")]], pct))
        ]),
        section("Miscellaneous", "loot", [
            row("Experience gained", `+${pct(wellBonus + passives.xp + gear.xpGain + uniqueStat("xpIncreased"))}`, from([["the Well", wellBonus], ["Passives", passives.xp], ["Gear", gear.xpGain], ["Uniques", uniqueStat("xpIncreased")]], pct)),
            row("Chance to find Items", `+${pct(findBonus)}`, from([["Passives", passives.loot], ["Gear", gear.itemDrop], ["Uniques", uniqueStat("itemFind")]], pct)),
            row("Chance to find Currency", `+${pct(findBonus + gear.currencyFind)}`, from([["Items find", findBonus], ["Gear", gear.currencyFind]], pct)),
            row("Item Rarity", `+${pct(gear.itemRarity + uniqueStat("itemRarity"))}`, from([["Gear", gear.itemRarity], ["Uniques", uniqueStat("itemRarity")]], pct)),
            row("Gold found", `+${pct(passives.gold + gear.goldFind + uniqueStat("goldFind"))}`, from([["Passives", passives.gold], ["Gear", gear.goldFind], ["Uniques", uniqueStat("goldFind")]], pct)),
            row("Passive Points", `${getPassivePointsSpent()} / ${getTotalPassivePoints()}`, `${getMilestones()} Milestone${getMilestones() === 1 ? "" : "s"}: +${pct(milestoneBonus())} Life, Energy Shield and Damage${getBonusLevels() ? ` | +${getBonusLevels()} levels from The Atanhoa's` : ""}${infiniteUnlocked() ? ` | Ruin ${getInfiniteRank()}: ×${formatNumber(infiniteMore())} more Life, ES, Armour, Evasion and Damage` : ""}`)
        ])
    ].join(""));
    const same = anchorLabel && [...box.querySelectorAll(".ds-row")].find(node => node.firstChild.textContent === anchorLabel);
    if (same) box.scrollTop += (topOf(same) - anchorTop) / uiZoom
}

// Maps done since the game was opened (not saved).
const labyrinthSession = { completed: 0, failed: 0, bosses: 0, lastClear: null, clearSeconds: 0 };
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

// The combat screen's right panel: zones normally, the open map's details while in the Labyrinth.
function renderExpeditionPanel() {
    const run = player.mapRun;
    // Stopwatch for the open map, with the last clear time and this session's average.
    setHtml("expeditionTitle", run ? "Labyrinth" : "Expedition");
    el("journeyColumn").classList.toggle("no-run", !run);
    if (!run) return setHtml("zoneList", "");
    el("labTimer").textContent = clock(run.seconds || 0);
    el("labTimer").dataset.tip = `Time in this map${labyrinthSession.lastClear !== null ? ` · last map ${clock(labyrinthSession.lastClear)} · session average ${clock(labyrinthSession.clearSeconds / labyrinthSession.completed)}` : ""}`;
    // Auto-Run: a small checkbox beside the header (never during a Boss Arena).
    const autoRun = el("autoRunPanelToggle");
    autoRun.checked = player.autoRunMaps && !run.isBoss;
    autoRun.disabled = run.isBoss;
    el("labAutoRun").dataset.tip = run.isBoss ? "Auto-Run is unavailable in a Boss Arena" : "When this map is cleared, open your next map of the same or a lower tier automatically (Boss Keys are never used)";
    const lab = player.labyrinth,
        pushTier = labOpenTier(),
        done = lab.completed[pushTier] || [],
        row = (label, value) => `<div class="lab-row"><span>${label}</span><b>${value}</b></div>`,
        mods = [...mapEffectText(run).map(line => `<div class="lab-mod"><span class="unique-effect">${escapeHtml(line)}</span></div>`), ...run.mods.map(mod => `<div class="lab-mod"><span>${modSideTag(mod)}${escapeHtml(formatModPlain(mod))} <small>(${mod.tier})</small></span><small>+${mapModYield(mod, "quantity")}% qty · +${mapModYield(mod, "rarity")}% rarity</small></div>`)].join("") || `<p class="tiny">No modifiers: a plain map.</p>`;
    setHtml("zoneList", `<div class="lab-panel">
        <div class="lab-block"><strong>${escapeHtml(run.name)}</strong><span class="tiny">${mapRunTitle(run)}</span>
            ${row("Portals left", `${run.portals} / ${MAP_PORTALS}`)}
            ${row("Item Quantity", `+${runQuantity(run)}%`)}${row("Item Rarity", `+${runRarity(run)}%`)}</div>
        <div class="lab-block"><h4>Map modifiers</h4>${mods}</div>
        <div class="lab-block"><h4>Labyrinth progress</h4>${row("Current tier", `Tier ${pushTier}`)}${labTierRemembered(pushTier) && !lab.bossesDefeated.includes(pushTier) ? "" : row(`Tier ${pushTier} biomes`, `${done.length} / 5`)}${row("Bosses defeated", `${lab.bossesDefeated.length} / ${MAX_MAP_TIER}`)}${row("Maps in stash", mapStashCount())}</div>
        <div class="lab-block"><h4>This session</h4>${row("Maps completed", labyrinthSession.completed)}${row("Maps failed", labyrinthSession.failed)}${row("Bosses slain", labyrinthSession.bosses)}${labyrinthSession.lastClear !== null ? row("Last map / average", `${clock(labyrinthSession.lastClear)} / ${clock(labyrinthSession.clearSeconds / labyrinthSession.completed)}`) : ""}</div>
        <div class="lab-block"><h4>Lifetime Labyrinth Stats</h4>${row("Maps completed", player.lifetime.mapsCompleted.toLocaleString())}${row("Maps failed", player.lifetime.mapsFailed.toLocaleString())}${row("Bosses slain", player.lifetime.bossKills.toLocaleString())}</div>
    </div>`)
}


// The unique effect lines on a unique's card.
function uniqueEffectHtml(item) {
    const def = item.rarity === "Unique" && uniqueDefs[item.uniqueKey];
    const notes = def ? uniqueTrackerNotes(item) : [];
    return def ? `<div class="unique-effect">${uniqueEffectLines(item).map((line, i) => effectMarkup(altRanges(escapeHtml(line))) + trackerHtml(notes[i])).join("<br>")}</div>` : ""
}

// ----- Inventory: paperdoll, compact item tiles and the hover card -----
// Tiles show an item compactly; hovering (or clicking) one opens its full card with every action.
// The card stays open while the pointer moves onto it, so its buttons can be clicked.
let inventoryBag = "items", // which tab under the paperdoll is shown: "items" or "maps"
    tooltipItemId = null,
    tooltipHideTimer = null;

function tileTypeLabel(item) {
    if (isMapItem(item)) return item.bossKey ? `Boss Key · Tier ${item.mapTier}` : item.mindscape ? `${labyrinthBiomes[item.biome].name} Mindscape` : `Tier ${item.mapTier} ${labyrinthBiomes[item.biome].name} Map`;
    const tags = [item.corrupted && "Twisted", item.mirrored && "Mirrored", item.atan && "Atan's Slot"].filter(Boolean).join(" · ");
    const type = item.slot === "weapon" ? `${item.type} · ${item.hands === 2 ? "2H" : "1H"}` : slotLabels[item.slot];
    return tags ? `${type} · ${tags}` : type
}

// A clear upgrade: in at least one slot it fits, equipping it raises Est. DPS or Effective Life by
// more than 1% and lowers neither by more than 1% (the comparison window's "Upgrade" verdict).
// Returns the best slot's verdict text ("20% Upgrade (DPS)"), or "" when it isn't an upgrade.
// Results are cached until gear, skill, level, passives, Brilliance or town ranks change, or the item itself is crafted.
let upgradeCache = { key: "", results: new Map() };

const itemSig = item => item && JSON.stringify([item.rarity, item.base, item.mods, item.enchant, item.atan]);
// Everything a DPS / Effective Life estimate depends on, for caching those estimates.
const buildStateKey = () => JSON.stringify([player.equipped, Object.values(player.equipped).map(id => itemSig(getItem(id))), player.skill, player.level, player.passives, player.masteries, player.brilliance, player.runes, player.town, player.zone, player.mapRun && [player.mapRun.tier, player.mapRun.mods]]);

// Change Skill preview: a skill's Est. DPS against one monster, and its damage per second across an
// average pack (Area hits also strike the other members), with your current gear and passives.
let skillPreviewCache = { key: "", results: {} };
function skillPreview(skillKey) {
    if (!skillWeaponReady(skillKey)) return null;
    const key = buildStateKey();
    if (skillPreviewCache.key !== key) skillPreviewCache = { key, results: {} };
    if (skillPreviewCache.results[skillKey]) return skillPreviewCache.results[skillKey];
    const saved = player.skill;
    let dps;
    player.skill = skillKey;
    invalidateStats();
    try { dps = getDpsEstimate() } finally { player.skill = saved; invalidateStats() }
    const target = skills[skillKey].target,
        // About 78% of a pack stands on average across an Area fight (its bars wear down together).
        others = .78 * (PACK_MIN + PACK_MAX) / 2 - 1,
        splash = target === "aoe" ? others * AOE_SPLASH : 0;
    return skillPreviewCache.results[skillKey] = { dps, pack: Math.round(dps * (1 + splash)) }
}

function isDefiniteUpgrade(item) {
    if (!player || isMapItem(item) || equippedSlotForItem(item)) return false;
    // Gear you can't put on yet is never shown as an upgrade.
    if (player.level < requiredLevel(item) || !meetsAttributeRequirement(item)) return false;
    const key = buildStateKey(),
        sig = itemSig(item);
    if (upgradeCache.key !== key) upgradeCache = { key, results: new Map() };
    const cached = upgradeCache.results.get(item.id);
    if (cached?.sig === sig) return cached.upgrade;
    const before = { dps: getDpsEstimate(), ehp: getEffectiveHp() },
        upgrade = compareTargetSlots(item).reduce((best, slot) => {
            const after = previewEquip(item, slot),
                verdict = after.dps > 0 && upgradeVerdict(statChange(before.dps, after.dps), statChange(before.ehp, after.ehp));
            return verdict?.up && verdict.percent > (best?.percent ?? -1) ? verdict : best
        }, null)?.text || "";
    upgradeCache.results.set(item.id, { sig, upgrade });
    return upgrade
}

const statChange = (a, b) => b === a ? 0 : (b - a) / Math.max(1, a);
// When something improves and nothing gets worse (or the reverse): "20% Upgrade (DPS)", "20% Upgrade (EHP)",
// or "(Overall)" when both Est. DPS and Effective Life change, the % then being their combined change
// (geometric mean: +20% DPS and +20% EHP is 20% Overall). Changes within 1% don't count. null for a
// trade-off or no change.
function upgradeVerdict(dps, ehp) {
    const up = dps > .01 || ehp > .01, down = dps < -.01 || ehp < -.01;
    if (up === down) return null;
    const both = Math.abs(dps) > .01 && Math.abs(ehp) > .01,
        percent = Math.round(Math.abs(both ? Math.sqrt((1 + dps) * (1 + ehp)) - 1 : Math.abs(dps) > .01 ? dps : ehp) * 100);
    return { up, percent, text: `${percent}% ${up ? "Upgrade" : "Downgrade"} (${both ? "Overall" : Math.abs(dps) > .01 ? "DPS" : "EHP"})` }
}

// Inventory-only tile icons (icons/NAME.png), by item type. Types not listed show no icon.
const TILE_ICONS = { Sword: "sword", Mace: "mace", Axe: "axe", Maul: "maul", Wand: "wand", Scepter: "wand", Staff: "staff", Dagger: "dagger", Claw: "claw", Bow: "bow",
    Shield: "shield", Quiver: "quiver", Focus: "focus", "Light Armor": "armour", "Heavy Armor": "armour", Robe: "armour", "Leather Armor": "armour", "Body Armour": "armour",
    Ring: "ring", Helmet: "helmet", Circlet: "circlet", Gloves: "gloves", Wraps: "gloves", Boots: "boots", Slippers: "boots", Belt: "belt", Amulet: "amulet", Jewel: "jewel" };

// The padlock in a pack tile's corner: locked items are skipped by every bulk sell.
const LOCK_ICON = {
    locked: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/></svg>`,
    open: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 5.9-.8" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/></svg>`
};
const lockButton = item => `<button type="button" class="tile-lock${item.locked ? " locked" : ""}" data-lock="${item.id}" data-tip="${item.locked ? "Locked: bulk sells keep it. Click to unlock." : "Lock: bulk sells will keep it."}" aria-pressed="${Boolean(item.locked)}">${LOCK_ICON[item.locked ? "locked" : "open"]}</button>`;

// The upgrade chip in a tile's lower-left corner: a small iron plaque with the gain ("▲ 12%"), when wearing the item
// would raise Est. DPS or Effective Life and lower neither (isDefiniteUpgrade). Hold Shift over the item to compare.
function upgradeChip(item) {
    const upgrade = isDefiniteUpgrade(item);
    if (!upgrade) return "";
    const [, percent, kind] = upgrade.match(/^(\d+)% Upgrade \((\w+)\)/) || [];
    return `<span class="tile-upgrade" aria-label="${escapeHtml(upgrade)}"><i>▲</i>${percent ? `${percent}%` : ""}${kind ? `<small>${kind === "Overall" ? "ALL" : kind}</small>` : ""}</span>`
}

// The classes that colour an item (rarity, Legendary, Boss Key, Twisted, Mirrored): its tile's rim and its icon's glow both read them.
function itemRarityClasses(item) {
    return [item.rarity.toLowerCase(), isLegendary(item) && !item.unidentified && "legendary", item.bossKey && "boss-key", item.corrupted && "corrupted", item.mirrored && "mirrored"].filter(Boolean).join(" ")
}
// The item's line icon, glowing in its rarity wherever it is shown.
function tileIcon(item) {
    return TILE_ICONS[item.type] ? `<img class="tile-icon ${itemRarityClasses(item)}" src="icons/${TILE_ICONS[item.type]}.png" alt="">` : ""
}

function renderItemTile(item, withIcon = false, lockable = false) {
    const def = item.rarity === "Unique" && !item.unidentified && uniqueDefs[item.uniqueKey],
        notes = def ? uniqueTrackerNotes(item) : [],
        lines = isMapItem(item) ?
            [`Quantity +${getMapQuantity(item)}% · Rarity +${getMapRarity(item)}%`, ...mapEffectText(item), ...item.mods.map(formatModPlain)] :
            // Same values and order as the item card: enchant, base stats after local mods, then prefixes and suffixes.
            [...(item.enchant ? [item.enchant] : []), ...item.base.map(mod => ({ ...mod, value: localDefenceValue(item, mod) })), ...modsBySide(item.mods).map(({ mod }) => mod), ...(item.atan?.mod ? [item.atan.mod] : [])].map(formatModPlain);
    return `<div class="item-tile ${itemRarityClasses(item)} ${isMapItem(item) ? "map-tile" : ""} ${item.atan ? "reflected" : ""} ${item.unidentified ? "unidentified" : ""}" data-item-tile="${item.id}" ${isMapItem(item) ? `data-biome="${item.biome}"` : ""}>
            ${withIcon ? tileIcon(item) : ""}
            <span class="tile-name">${escapeHtml(item.name)}</span>
            <span class="tile-type">${escapeHtml(tileTypeLabel(item))}</span>
            ${upgradeChip(item)}
            ${lockable && !isMapItem(item) ? lockButton(item) : ""}
            <span class="tile-mods">${lines.map(line => `<span>${keywordMarkup(escapeHtml(line))}</span>`).join("")}${def ? uniqueEffectLines(item).map((line, i) => `<span class="tile-unique">${altRanges(escapeHtml(line))}${trackerHtml(notes[i])}</span>`).join("") : ""}</span>
        </div>`
}

function renderPaperdollSlot(slot) {
    const item = getEquippedItem(slot),
        weapon = getEquippedItem("weapon"),
        ichor = slot === "offhand" && uniqueStat("noOffhand") > 0,
        blocked = ichor || (slot === "offhand" && weapon?.hands === 2 && weapon.type !== "Bow" && !hasHeaveTheEarth()),
        label = slot === "offhand" && weapon?.type === "Bow" ? "Quiver" : slotLabels[slot];
    return `<div class="doll-slot doll-${slot} ${item ? "filled" : ""} ${blocked ? "blocked" : ""}" data-doll-slot="${slot}">${item ? renderItemTile(item) : `<span class="doll-empty">${ichor ? "Blocked by Heirloom" : blocked ? "Blocked by 2H" : label}</span>`}</div>`
}

// The Map Stash shows one tab at a time, as in PoE: a tier (1 to MAX_MAP_TIER), "unique" or "keys" (Boss Keys).
// Until you pick one it opens on the highest tier you hold (the pick is kept per character, see UI_MEMORY).
let mapStashTab = null;

// The tabs and filters you last chose, kept per character in player.ui (saved with it). Search text is not kept.
// Each entry: [read the current choice, apply a saved one (anything invalid falls back to the default)].
const isMapTab = v => v === "unique" || v === "keys" || v === "mindscape" || (Number.isInteger(v) && v >= 1 && v <= MAX_MAP_TIER);
const UI_MEMORY = {
    bag: [() => inventoryBag, v => { inventoryBag = v === "maps" ? "maps" : "items" }],
    mapStashTab: [() => mapStashTab, v => { mapStashTab = isMapTab(v) ? v : null }],
    invSide: [() => el("inventoryView").querySelector(".doll-row").dataset.side, v => showInvSide(v === "stats" ? "stats" : "loot")],
    chestTab: [() => chestTab, v => { chestTab = typeof v === "string" && v ? v : "tab0" }],
    chestMapTier: [() => chestMapTier, v => { chestMapTier = v === "unique" || (Number.isInteger(v) && v >= 1 && v <= MAX_MAP_TIER) ? v : 1 }],
    chestUniqueSlot: [() => chestUniqueSlot, v => { chestUniqueSlot = CHEST_UNIQUE_SLOTS.some(([slot]) => slot === v) ? v : "weapon" }],
    tomeCat: [() => labTomeCat, v => { labTomeCat = tomeCategories[v] ? v : null }],
    benchTab: [() => benchTab, v => { benchTab = v === "weaver" ? "weaver" : "bench" }],
    merchantQty: [() => merchantQty, v => { merchantQty = MERCHANT_QTY.includes(v) ? v : 1 }]
};
function captureUiMemory() {
    if (player) player.ui = Object.fromEntries(Object.entries(UI_MEMORY).map(([key, [read]]) => [key, read()]))
}
function restoreUiMemory() {
    const saved = player?.ui && typeof player.ui === "object" && !Array.isArray(player.ui) ? player.ui : {};
    Object.entries(UI_MEMORY).forEach(([key, [, apply]]) => { try { apply(saved[key]) } catch (error) { console.warn(`UI memory: ${key}`, error) } })
}
const mapStashGroup = map => map.bossKey ? "keys" : map.uniqueMapKey ? "unique" : map.mindscape ? "mindscape" : map.mapTier;

function renderMapStash() {
    // The Map Stash tab waits until maps can drop (or you already hold one).
    const mapsTab = document.querySelector('[data-bag="maps"]');
    mapsTab.hidden = player.level < MAP_DROP_LEVEL && !player.maps.length;
    if (mapsTab.hidden && inventoryBag === "maps") inventoryBag = "items";
    el("mapStashCount").textContent = `${mapStashCount()}/${MAP_STASH_LIMIT}`;
    const maps = sortedMaps(),
        held = tab => maps.filter(map => mapStashGroup(map) === tab).length;
    if (mapStashTab === null && maps.length) {
        const tiers = maps.map(mapStashGroup).filter(Number.isFinite);
        mapStashTab = tiers.length ? Math.max(...tiers) : held("unique") ? "unique" : "keys"
    }
    const tab = (key, label, tip) => {
        const count = held(key), active = mapStashTab === key;
        return `<button type="button" data-map-tab="${key}" class="${active ? "active" : ""}" ${!count && !active ? `disabled data-tip="${escapeHtml(`${tip}: none held`)}"` : `data-tip="${escapeHtml(`${tip}: ${count}`)}"`}>${label}<span class="tiny">${count}</span></button>`
    };
    setHtml("mapTierTabs", Array.from({ length: MAX_MAP_TIER }, (_, i) => tab(i + 1, i + 1, `Tier ${i + 1} maps`)).join("") + tab("unique", "Unique", "Unique maps") + tab("mindscape", "XI", "Mindscapes") +
        (held("keys") || mapStashTab === "keys" ? tab("keys", "Keys", "Boss Keys") : ""));
    const shown = maps.filter(map => mapStashGroup(map) === mapStashTab);
    setHtml("mapStashGrid", !maps.length ? `<p class="tiny bag-empty">No maps yet. Maps start dropping in Zone 5 at level ${MAP_DROP_LEVEL}, and from monsters inside the Endless Labyrinth.</p>` :
        shown.length ? shown.map(renderItemTile).join("") : `<p class="tiny bag-empty">No ${mapStashTab === "keys" ? "Boss Keys" : mapStashTab === "unique" ? "Unique maps" : mapStashTab === "mindscape" ? "Mindscapes" : `Tier ${mapStashTab} maps`} in your Map Stash.</p>`)
}

function renderItemTooltip() {
    if (tooltipItemId === null) return;
    const item = findItem(tooltipItemId);
    if (!item) return hideItemTooltip(true);
    setHtml("itemTooltip", renderItemCard(item) + (tooltipBreakdown ? `<div class="bd-card-yield"><span>Breaks down into</span>${breakdownYieldHtml(breakdownYield(item))}</div>` : ""));
    keepTooltipOnScreen();
    if (!el("itemCompare").hidden) showCompare(tooltipItemId)
}

// Hover intent: a card opens only once the pointer rests on a tile (stays within TOOLTIP_STILL_PX for
// TOOLTIP_REST ms; any movement restarts the wait), so sweeping across the grid never pops cards.
// Moving to another tile closes the open card at once; while reading cards (one closed within
// TOOLTIP_BROWSE ms) the next opens on the shorter TOOLTIP_REREST. No card opens while the Sell menu is
// open, nor after a bulk-action click until the pointer moves again.
const TOOLTIP_REST = 250, TOOLTIP_REREST = 120, TOOLTIP_BROWSE = 600, TOOLTIP_STILL_PX = 4;
let tooltipOpenTimer = null,
    tooltipIntent = null, // { id, x, y }: the tile under the pointer and where its rest began
    tooltipClosedAt = -Infinity,
    tooltipNeedsMove = false;
const cardsQuiet = () => tooltipNeedsMove || !el("sellMenu").hidden;
function hoverItemTile(id, tile, event) {
    if (!el("itemTooltip").hidden && tooltipItemId !== id) hideItemTooltip(true);
    tooltipIntent = { id, x: event?.clientX ?? 0, y: event?.clientY ?? 0 };
    armTooltipRest()
}
function armTooltipRest() {
    clearTimeout(tooltipOpenTimer);
    if (!tooltipIntent || cardsQuiet()) return;
    const { id } = tooltipIntent, browsing = performance.now() - tooltipClosedAt < TOOLTIP_BROWSE;
    tooltipOpenTimer = setTimeout(() => {
        const current = document.querySelector(`[data-item-tile="${id}"]:hover`);
        if (current && !cardsQuiet()) showItemTooltip(id, current)
    }, browsing ? TOOLTIP_REREST : TOOLTIP_REST)
}
// Called on every pointer move: movement past TOOLTIP_STILL_PX restarts the rest (and lifts tooltipNeedsMove).
function tooltipPointerMoved(event) {
    const intent = tooltipIntent;
    if (!intent || Math.hypot(event.clientX - intent.x, event.clientY - intent.y) <= TOOLTIP_STILL_PX) return;
    tooltipNeedsMove = false;
    intent.x = event.clientX;
    intent.y = event.clientY;
    if (el("itemTooltip").hidden) armTooltipRest()
}
// One hover wiring for every window with item tiles. tileAt finds the tile a node belongs to.
function watchItemHover(container, tileAt = node => node?.closest?.("[data-item-tile]")) {
    container.addEventListener("mouseover", event => {
        const tile = tileAt(event.target);
        if (!tile) return;
        const id = Number(tile.dataset.itemTile);
        if (tooltipItemId !== id || el("itemTooltip").hidden) {
            if (tooltipIntent?.id !== id) hoverItemTile(id, tile, event)
        } else clearTimeout(tooltipHideTimer)
    });
    container.addEventListener("mouseout", event => {
        const tile = tileAt(event.target);
        if (!tile || tileAt(event.relatedTarget) === tile || event.relatedTarget?.closest?.("#itemTooltip")) return;
        if (tooltipIntent?.id === Number(tile.dataset.itemTile)) { tooltipIntent = null; clearTimeout(tooltipOpenTimer) }
        hideItemTooltip()
    })
}

// tooltipFrame: the [data-card-beside] window the hovered tile sits in (the Vendor), whose side the card takes.
// tooltipBreakdown: the tile is in the Break Down grid, so the card also shows what it breaks down into.
let tooltipFrame = null, tooltipBreakdown = false;
function showItemTooltip(id, anchor) {
    clearTimeout(tooltipHideTimer);
    if (tooltipItemId !== id || el("itemTooltip").hidden) scheduleCompare(id);
    tooltipItemId = id;
    tooltipFrame = anchor.closest("[data-card-beside]");
    tooltipBreakdown = Boolean(anchor.closest("#breakdownGrid"));
    const tooltip = el("itemTooltip");
    tooltip.hidden = false;
    renderItemTooltip();
    // Beside the tile: to the right if it fits, otherwise to the left. A small overlap keeps the
    // pointer inside one of the two while moving across. In a data-card-beside window the card sits beside the
    // whole window when there's room (right, then left), so it never covers the stock.
    const rect = layoutRect(anchor),
        width = tooltip.offsetWidth,
        frame = tooltipFrame && layoutRect(tooltipFrame),
        drawn = width - 2 * HOVER_RIM,
        left = frame && frame.right + 8 + drawn <= viewW() ? frame.right + 8 : frame && frame.left - 8 - drawn >= 0 ? frame.left - 8 - drawn :
            rect.right + width - 4 <= viewW() ? rect.right - 4 : Math.max(4, rect.left - width + 4);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(4, rect.top)}px`;
    keepTooltipOnScreen();
    document.querySelectorAll(".item-tile.hovered").forEach(tile => tile.classList.remove("hovered"));
    anchor.classList.add("hovered")
}

function keepTooltipOnScreen() {
    const tooltip = el("itemTooltip");
    if (tooltip.hidden) return;
    const overflow = layoutRect(tooltip).bottom - viewH() + 4;
    if (overflow > 0) tooltip.style.top = `${Math.max(4, parseFloat(tooltip.style.top) - overflow)}px`
}

function hideItemTooltip(now = false) {
    clearTimeout(tooltipHideTimer);
    clearTimeout(tooltipOpenTimer);
    const hide = () => {
        if (!el("itemTooltip").hidden) tooltipClosedAt = performance.now();
        tooltipItemId = null;
        el("itemTooltip").hidden = true;
        hideCompare();
        document.querySelectorAll(".item-tile.hovered").forEach(tile => tile.classList.remove("hovered"))
    };
    if (now) hide();
    else tooltipHideTimer = setTimeout(hide, 350)
}

function showBag(bag) {
    inventoryBag = bag;
    // The Map Stash tab swaps the bulk sells for its own: Normal and Magic beside the tabs, Rare and Keys in Sell….
    const maps = bag === "maps";
    el("identifyAllButton").hidden = el("sellUnidentifiedButton").hidden = maps || !unidentifiedPackItems().length;
    ["sellNormalButton", "sellMagicButton", "sellAllButton"].forEach(id => { el(id).hidden = maps });
    ["sellMapNormalButton", "sellMapMagicButton", "sellMapRareButton", "sellMapKeysButton"].forEach(id => { el(id).hidden = !maps });
    el("sellMenuButton").disabled = maps ? !sellableMaps("Rare").length && !sellableMaps("key").length : !sellablePackItems().length;
    el("inventoryGrid").hidden = bag !== "items";
    el("mapStashGrid").hidden = bag !== "maps";
    el("mapTierTabs").hidden = bag !== "maps" || !player.maps.length;
    document.querySelectorAll("[data-bag]").forEach(button => button.classList.toggle("active", button.dataset.bag === bag))
}

// Where a dragged item may go: its own paperdoll slot (one-handed weapons also fit the off-hand).
function canDropInSlot(item, slot) {
    if (!item || isMapItem(item)) return false;
    return slot === "offhand" ? canGoInOffhand(item) && (item.type !== "Quiver" || getEquippedItem("weapon")?.type === "Bow") : slot === "ring2" ? item.slot === "ring" : slot === "heirloom2" ? item.slot === "heirloom" && heirloomSlotOpen(slot) : item.slot === slot
}

// ----- Item cards: sell bar, currency rail, comparison -----
// Every currency that could apply to an item, with why it can't be used right now ("" = usable).
function craftOptions(item) {
    const kind = isMapItem(item) ? "maps" : "items",
        locked = !canModify(item) ? (item.bossKey ? "Boss Keys can't be modified" : item.unidentified ? "Identify it first" : item.mirrored ? "Mirrored items can't be modified" : "Twisted items can't be modified") : "",
        tierOrbReason = locked || (isMapItem(item) || !(item.rarity === "Magic" || craftsAsRare(item)) ? "Only on Magic or Rare gear" : ""),
        rareLike = craftsAsRare(item);
    const options = [
        // Fixed order: Sublime, Augmentation, Havoc, Null always come first; Reflected and Twisted always come last.
        ["transmute", "Sublime", locked || (item.rarity !== "Normal" ? `Only on Normal ${kind}` : "")],
        ["chaos", "Havoc", locked || (!rareLike ? `Only on Rare ${kind}` : "")],
        ["exalted", item.rarity === "Magic" ? "Augment → Rare" : "Augment", locked || (item.rarity === "Magic" ? (item.mods.length === 1 ? "" : "Needs exactly 1 mod") : rareLike ? (openSides(item).length ? "" : item.mods.length < maxMods(item) ? "No open prefix or suffix" : `Already ${maxMods(item)} mods`) : `Only on Magic or Rare ${kind}`)],
        ["scouring", "Null", locked || (!["Magic", "Rare"].includes(item.rarity) ? `Only on Magic or Rare ${kind}` : canScour(item) ? "" : "Every mod is fractured or locked")],
        ["alteration", "Light", locked || (item.rarity !== "Magic" ? `Only on Magic ${kind}` : canAlter(item) ? "" : "Its mod is fractured")],
        ["binding", "Bound", locked || (item.rarity !== "Normal" ? `Only on Normal ${kind}` : "")],
        ["divine", "Holy", locked || (canDivine(item) ? "" : "No mods to re-roll")],
        ["annulment", "Void", tierOrbReason || (canAnnul(item) ? "" : "No mod can be removed")],
        ["sacred", "Ascendant", tierOrbReason || (canSacred(item) ? "" : `Every mod is already ${tierName("Exalted")} or higher, crafted, or at the highest tier its item level allows`)],
        ["dominance", "Transcendent", tierOrbReason || (canDominate(item) ? "" : dominanceReason(item))],
        ["mirror", "Atan's", locked || reflectReason(item)],
        ["twisting", "Twisted", locked]
    ];
    // Mindscapes take only Havoc and Twisted Motes.
    return item.mindscape ? options.map(([key, label, reason]) => [key, label, reason || (key === "chaos" || key === "twisting" ? "" : "Mindscapes take only Havoc and Twisted Motes")]) : options
}

// Why a Transcendent Mote can't find one mod to raise and a different one to lower.
function dominanceReason(item) {
    const shiftable = unfracturedMods(item).filter(mod => !isChaseMod(mod) && tierOrder.includes(mod.tier));
    if (shiftable.length < 2) return "Needs 2+ mods that can change tier";
    if (shiftable.every(mod => mod.tier === tierOrder[0])) return `Every mod is already ${tierName(tierOrder[0])}`;
    if (shiftable.every(mod => tierOrder.indexOf(mod.tier) >= tierOrder.indexOf("Divine"))) return `Every mod is already ${tierName("Divine")} or higher`;
    return "No mod can rise a tier (item level caps tiers) while another falls"
}

// One-line hover text for each Mote (the Loot column's Motes and the Crafting Bench / Map Device rails).
const MOTE_BLURBS = {
    transmute: "Upgrade to Magic. Requires Normal", alteration: "Reroll Magic mods. Requires Magic", binding: "Upgrade to Rare. Requires Normal",
    exalted: "Add a mod (Magic becomes Rare). Requires Magic or Rare", chaos: "Reroll all mods. Requires Rare", scouring: "Remove all mods. Requires Magic or Rare",
    divine: "Reroll mod values. Requires Magic, Rare or Unique", twisting: "Gamble and twist", annulment: "Remove a random mod. Requires Magic or Rare",
    sacred: "Raise a random mod's tier. Requires Magic or Rare", dominance: "Raise one mod's tier, lower another's", mirror: "Give gear Atan's Slot: a fifth line you craft or roll at the Crafting Bench, untouched by anything else. Once per item"
};

// Corrupting a worn item or a Unique can't be undone, so its Twisted Mote takes two clicks.
const twistNeedsConfirm = item => Boolean(equippedSlotForItem(item)) || item.rarity === "Unique";

// Vertical currency sidebar beside a pinned item (Crafting Bench, Map Device): only Motes you own that can be used on it right now,
// so the rail grows and shrinks with the item (a Unique shows just Holy and Twisted).
function craftRail(item) {
    const usable = craftOptions(item).filter(([type, , reason]) => !reason && player.currencies[type] > 0);
    if (!usable.length) return "";
    return `<div class="craft-rail">${usable.map(([type, label]) => {
        // The Reflected Mote, and a Twisted Mote on a worn item or a Unique, ask for a second click.
        const twice = type === "mirror" || (type === "twisting" && twistNeedsConfirm(item)),
            armed = twice && armedButton === `${type}:${item.id}`;
        return `<button data-action="${type}" data-id="${item.id}" class="cur-btn cur-${type}${armed ? " confirming" : ""}" data-tip="${escapeHtml(`${currencyNames[type]}: ${twice ? `${MOTE_BLURBS[type]}. Click twice to use` : MOTE_BLURBS[type]}`)}">${moteIconHtml(type, "rail-icon")}${armed ? "Confirm?" : label}<b>${formatCount(player.currencies[type])}</b></button>`
    }).join("")}</div>`
}

// Top strip of every card: Sell on the left (it asks for a second click), item level and level/attribute requirements on the right.
function itemTopBar(item) {
    const required = requiredLevel(item),
        attribute = attributeRequirementText(item),
        requirement = (required > 1 ? ` · <span class="${player.level < required ? "level-unmet" : ""}" data-tip="Character level needed to equip">Req ${required}</span>` : "")
            + (attribute ? ` · <span class="${meetsAttributeRequirement(item) ? "" : "level-unmet"}" data-tip="Attribute needed to equip">${attribute}</span>` : "");
    const armed = armedButton === `sell:${item.id}`;
    return `<div class="item-topbar">${isReadOnlyItem(item) ? "<span></span>" : `<button class="sell-button${armed ? " confirming" : ""}" data-action="sell" data-id="${item.id}" ${item.locked ? `disabled data-tip="Locked: unlock it to sell"` : `data-tip="Click twice to sell"`}>${item.locked ? "Locked" : armed ? "Confirm sell?" : `Sell ${sellValue(item)}g`}</button>`}<span class="item-level">${isLegendary(item) && !item.unidentified ? `<span class="legendary-tag" data-tip="Only one Legendary can be equipped at a time">Legendary-Equipped (1)</span> · ` : ""}${atanTouchedMark(item)}<span data-tip="Item level">iLvl ${item.itemLevel || 1}</span>${requirement}</span></div>`
}

// Base stats (after local mods), a divider, then the rolled mods: prefixes first, then suffixes.
// Holding Alt shows a base stat's own value instead (alt-show / alt-hide). A caster weapon's base Spell Damage
// always shows its own value: the total after its local increase is on the card's type line (weaponDamageLabel).
const formatBaseMods = item => item.base.map(mod => {
    const shown = mod.key === "spellDamage" ? mod.value : localDefenceValue(item, mod);
    return shown === mod.value ? formatMod(mod) : `<span class="alt-hide">${formatMod({ ...mod, value: shown })}</span><span class="alt-show">${formatMod(mod)}</span>`
});

// Where an item's ranged base stats rolled, 0–100 (their average), or null. A base defence without a stored roll
// (made before base defences rolled) is worked out from its base's listed value at the item's level.
function basePercentile(item) {
    const listed = item.rarity === "Unique" ? (uniqueDefs[item.uniqueKey] ? uniqueBaseStats(uniqueDefs[item.uniqueKey]) : {}) : equipmentBases[item.slot]?.find(base => base.name === item.baseName) || {},
        rolls = item.base.map(mod => {
            if (Number.isFinite(mod.percentile)) return mod.percentile;
            const value = listed[mod.key];
            if (mod.twisted || !LOCAL_DEFENCE_KEYS.includes(mod.key) || !(value > 0)) return null;
            const ratio = mod.value / (scaleBaseStat(mod.key, value * 1000, item.itemLevel || 1) / 1000);
            return Math.round(clamp((ratio - 1) / (2 * BASE_DEFENCE_SPREAD) + .5, 0, 1) * 100)
        }).filter(roll => roll !== null);
    return rolls.length ? Math.round(rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length) : null
}

// The base percentile beside an item card's type line, shown while Alt is held.
function basePercentileTag(item) {
    const percentile = item.unidentified ? null : basePercentile(item);
    return percentile === null ? "" : ` <span class="alt-show base-pct" data-tip="Where this item's base values rolled in their range">base pct: ${percentile}%</span>`
}

function itemModsHtml(item) {
    const base = formatBaseMods(item).join("<br>"),
        mods = modsBySide(item.mods).map(({ mod }) => formatMod(mod)).join("<br>");
    return `${item.enchant ? `<div class="enchant-mod" data-tip="Enchantment: only another enchantment can change it">${formatMod(item.enchant)}</div>` : ""}${base ? `<div class="base-mods">${base}</div>` : ""}${mods}${atanLineHtml(item)}`
}

// Quick-look comparison: shown after hovering an item for COMPARE_DELAY ms.
const COMPARE_DELAY = 2000;
// The item card and the comparison's invisible hover rim, in px: it must match their padding in styles.css.
const HOVER_RIM = 5;
let compareTimer = null;

// Every slot the item could go into: both rings, and main hand + off hand for one-handed weapons
// when you can dual wield.
function compareTargetSlots(item) {
    if (item.slot === "ring") return ["ring", "ring2"];
    if (item.slot === "heirloom") return HEIRLOOM_SLOTS.filter(slot => heirloomSlotOpen(slot) && !chaseHeirloomWorn(item, slot));
    if (item.slot === "weapon" && canGoInOffhand(item)) return ["weapon", "offhand"];
    return [item.slot]
}

// With both rings worn, a new ring goes where it helps most: the slot whose swap gains the most
// Est. DPS plus Effective Life (as shares of the current values).
function bestRingSlot(item) {
    const before = { dps: getDpsEstimate(), ehp: getEffectiveHp() },
        gain = slot => {
            const after = previewEquip(item, slot);
            return (after.dps - before.dps) / Math.max(1, before.dps) + (after.ehp - before.ehp) / Math.max(1, before.ehp)
        };
    return gain("ring2") > gain("ring") ? "ring2" : "ring"
}

const compareSlotLabel = slot => ({ weapon: "Main Hand", offhand: "Off Hand", ring: "Ring 1", ring2: "Ring 2", heirloom: "Heirloom 1", heirloom2: "Heirloom 2" })[slot] || slotLabels[slot];

// Est. DPS and Effective Life if this item were equipped in `slot`, without changing anything.
// Equipped gear is looked up in your Inventory, so an item from outside it (a fresh drop, an NPC's offer)
// sits there for the check.
function previewEquip(item, slot) {
    const saved = { ...player.equipped },
        borrowed = !getItem(item.id) && player.inventory.push(item);
    try {
        player.equipped[slot] = item.id;
        if (slot === "weapon" && !offhandAllowedWith(item, getEquippedItem("offhand"))) player.equipped.offhand = null;
        if (slot === "offhand" && !offhandAllowedWith(getEquippedItem("weapon"), item)) player.equipped.weapon = null;
        invalidateStats();
        return { dps: getDpsEstimate(), ehp: getEffectiveHp() }
    } finally {
        player.equipped = saved;
        if (borrowed) player.inventory.pop();
        invalidateStats()
    }
}

// An item's stats added up per key, as one total per value the mod carries ([value] or, for a two-line
// chase mod, [value, value2]); a martial weapon's damage is shown as one total.
const modValues = mod => Number.isFinite(mod.value2) ? [mod.value, mod.value2] : [mod.value];
function statTotals(item) {
    const totals = {},
        martial = isMartialWeapon(item),
        add = (key, values) => { totals[key] = values.map((value, i) => (totals[key]?.[i] || 0) + value) };
    if (martial) add("weaponDamage", [weaponDamage(item)]);
    itemStatMods(item).forEach(mod => {
        if (martial && (mod.key === "localPhys" || mod.key === "localPhysPct" || (mod.key === "damage" && mod.tier === "Base"))) return;
        if (mod.key === "localDefencePct" || mod.key === "localSpellPct" || isLocalFlatMod(item, mod)) return;
        const stat = modStat({ ...mod, value: localDefenceValue(item, mod) });
        add(stat.key, modValues(stat))
    });
    return totals
}

function statLine(key, [value, value2]) { return key === "weaponDamage" ? `${value} weapon damage` : formatModPlain({ key, value, value2, tier: "" }) }

// The difference of each value, e.g. "+3%" or, for a two-line mod, "+3% / +4%"; empty when nothing changed.
function statDiff(key, diffs) {
    const percent = percentStats.includes(key),
        unit = percent || /%/.test(statLine(key, diffs.map(() => 1))) ? "%" : "",
        shown = diffs.map(diff => percent ? Math.round(diff * 100) : decimalStats.includes(key) ? Number(diff.toFixed(1)) : Math.round(diff));
    return shown.every(value => value === 0) ? "" : shown.map(value => `${value > 0 ? "+" : ""}${value}${unit}`).join(" / ")
}

// One comparison against what's in `slot`, laid out as your worn item's own card read as a diff: lines the
// new item adds are green, lines it drops are red and struck, changed values carry their difference. The header
// holds the name and, on a half-strength band, Est. DPS and Effective Life as two figures; the verdict and the
// equip button close the card.
function renderCompareSlot(item, slot, before) {
    const current = getEquippedItem(slot),
        mine = statTotals(item),
        theirs = current ? statTotals(current) : {},
        order = { up: 0, same: 1, down: 2 },
        rows = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].map(key => {
            const has = values => values?.some(value => value), a = has(mine[key]) && mine[key], b = has(theirs[key]) && theirs[key],
                diffs = a && b ? a.map((value, i) => value - (b[i] || 0)) : [],
                diff = a && b ? statDiff(key, diffs) : "",
                dir = !diff ? "same" : diffs.find(value => value) > 0 ? "up" : "down",
                text = escapeHtml(statLine(key, a || b)),
                html = !b ? `<div class="cmp-mod up">${text}</div>`
                    : !a ? `<div class="cmp-mod lost"><s>${text}</s></div>`
                    : `<div class="cmp-mod ${dir}">${keywordMarkup(text)}${diff ? ` (${diff.replace(/(^| )-/g, "$1\u2212")})` : ""}</div>`;
            return { dir: a && !b ? "up" : b && !a ? "down" : dir, html }
        }).concat(uniqueCompareRows(item, current)).sort((x, y) => order[x.dir] - order[y.dir]).map(row => row.html).join(""),
        after = previewEquip(item, slot),
        label = escapeHtml(compareSlotLabel(slot)),
        { tone, word, note } = equipVerdict(item, slot, before, after),
        locked = unmetRequirement(item) || isReadOnlyItem(item);
    return `<section class="cmp-card ${current ? current.rarity.toLowerCase() : "empty"}">
        <header><div class="cmp-title"><strong>${current ? escapeHtml(current.name) : "Empty Slot"}</strong><span>Your ${label}</span></div>
        <div class="cmp-figs">${compareFigure("Est. DPS", before.dps, after.dps)}${compareFigure("Effective Life", before.ehp, after.ehp)}</div></header>
        <div class="cmp-body"><div class="cmp-mods">${rows || `<div class="cmp-mod same">No stats</div>`}</div><hr>
        <div class="cmp-word ${tone}">${word}</div>${note ? `<div class="cmp-note">${escapeHtml(note)}</div>` : ""}
        <button type="button" class="cmp-equip ${tone}" data-compare-equip="${slot}" ${locked ? "disabled" : `data-tip="Click to equip it in place of your ${label}"`}>Equip as ${label}</button></div></section>`
}

// Unique effect lines on the comparison, beside the stat lines: the new item's are gained, your worn item's are lost
// (red and struck). Between two copies of the same Unique the lines carry over, each showing the new item's roll.
function uniqueCompareRows(item, current) {
    const mine = uniqueEffectLines(item),
        theirs = current ? uniqueEffectLines(current) : [],
        line = text => effectMarkup(altRanges(escapeHtml(text)));
    if (current && mine.length && item.uniqueKey === current.uniqueKey) return mine.map(text => ({ dir: "same", html: `<div class="cmp-mod same">${line(text)}</div>` }));
    return [...mine.map(text => ({ dir: "up", html: `<div class="cmp-mod up">${line(text)}</div>` })),
        ...theirs.map(text => ({ dir: "down", html: `<div class="cmp-mod lost"><s>${altRanges(escapeHtml(text))}</s></div>` }))]
}

// A headline figure of the comparison: the % change, its name, and the values before and after.
function compareFigure(name, before, after) {
    const change = Math.round(statChange(before, after) * 100),
        tone = change > 0 ? "up" : change < 0 ? "down" : "same";
    return `<div class="cmp-fig"><b class="${tone}">${change > 0 ? "+" : change < 0 ? "\u2212" : ""}${Math.abs(change)}%</b><span>${name}</span><small>${before.toLocaleString()} \u2192 ${after.toLocaleString()}</small></div>`
}

const unmetRequirement = item => player.level < requiredLevel(item) ? `level ${requiredLevel(item)}` : !meetsAttributeRequirement(item) ? attributeRequirementText(item) : "";

// The verdict on wearing `item` in `slot` ({ text, tone: up | down | mixed | same, word, note }), from Est. DPS and
// Effective Life before and after (previewEquip).
function equipVerdict(item, slot, before, after) {
    const dps = statChange(before.dps, after.dps),
        ehp = statChange(before.ehp, after.ehp),
        better = dps > .01 || ehp > .01,
        worse = dps < -.01 || ehp < -.01,
        pct = value => `${value > 0 ? "+" : ""}${Math.round(value * 100)}%`,
        unmet = unmetRequirement(item);
    if (unmet) return { text: `Can't equip yet: needs ${unmet}`, tone: "down", word: "Can't Equip Yet", note: `Needs ${unmet}` };
    if (after.dps === 0 && before.dps > 0) {
        const note = slot === "offhand" ? "You'd lose your main-hand weapon" : `${getSkillStats(player.skill).name} can't be used with a ${item.type}`;
        return { text: `Downgrade: ${note.replace(/^Y/, "y")}`, tone: "down", word: "Downgrade", note }
    }
    if (better !== worse) return { text: upgradeVerdict(dps, ehp).text, tone: better ? "up" : "down", word: better ? "Upgrade" : "Downgrade" };
    if (better) return { text: `Trade-off: ${pct(dps)} DPS, ${pct(ehp)} EHP`, tone: "mixed", word: "Trade-off" };
    return { text: "About the same", tone: "same", word: "About the Same" }
}

// An NPC offer's upgrade estimate: the comparison panel's verdict for the slot where it helps most.
let estimateCache = { key: "", results: new Map() };
function upgradeEstimateHtml(item) {
    if (!player || isMapItem(item) || item.unidentified) return "";
    const key = buildStateKey(), sig = itemSig(item);
    if (estimateCache.key !== key) estimateCache = { key, results: new Map() };
    const cached = estimateCache.results.get(item.id);
    if (cached?.sig === sig) return cached.html;
    const slots = compareTargetSlots(item);
    if (!slots.length) return "";
    const before = { dps: getDpsEstimate(), ehp: getEffectiveHp() },
        gain = after => statChange(before.dps, after.dps) + statChange(before.ehp, after.ehp),
        [slot, after] = slots.map(slot => [slot, previewEquip(item, slot)]).reduce((best, next) => gain(next[1]) > gain(best[1]) ? next : best),
        { text, tone } = equipVerdict(item, slot, before, after),
        current = getEquippedItem(slot),
        html = `<span class="offer-estimate ${tone}" data-tip="Compared to your ${escapeHtml(compareSlotLabel(slot))}${current ? ` (${escapeHtml(current.name)})` : " (empty)"}. Hover the item for the full comparison.">${escapeHtml(text)}</span>`;
    estimateCache.results.set(item.id, { sig, html });
    return html
}

function renderCompare(item) {
    const before = { dps: getDpsEstimate(), ehp: getEffectiveHp() };
    return `<div class="cmp-grid">${compareTargetSlots(item).map(slot => renderCompareSlot(item, slot, before)).join("")}</div>`
}

function showCompare(id) {
    const item = findItem(id),
        tooltip = el("itemTooltip"),
        panel = el("itemCompare");
    if (!item || tooltip.hidden || tooltipItemId !== id) return;
    setHtml("itemCompare", renderCompare(item));
    panel.classList.toggle("multi", compareTargetSlots(item).length > 1);
    panel.hidden = false;
    // Beside the card if there's room (right, then left), otherwise below or above it, never on top of it.
    // Both carry an invisible HOVER_RIM (styles.css) whose negative margin cancels its padding, so the maths
    // runs on the drawn cards: their boxes minus the rim. The 8px between cards is covered by the two rims.
    const box = layoutRect(tooltip),
        rect = { left: box.left + HOVER_RIM, right: box.right - HOVER_RIM, top: box.top + HOVER_RIM, bottom: box.bottom - HOVER_RIM },
        width = panel.offsetWidth - 2 * HOVER_RIM,
        height = panel.offsetHeight - 2 * HOVER_RIM,
        fitsRight = rect.right + 8 + width <= viewW(),
        fitsLeft = rect.left - 8 - width >= 0;
    // A card beside a data-card-beside window: the comparison goes further out, else across on the window's other side.
    const frame = tooltipFrame?.isConnected ? layoutRect(tooltipFrame) : null,
        out = !frame ? "" : rect.left >= frame.right ? "right" : rect.right <= frame.left ? "left" : "",
        outward = out === "right" ? fitsRight : out === "left" && fitsLeft,
        across = out === "right" ? frame.left - 8 - width : out === "left" ? frame.right + 8 : NaN;
    let left, top;
    if (out && (outward || (across >= 0 && across + width <= viewW()))) {
        left = outward ? (out === "right" ? rect.right + 8 : rect.left - width - 8) : across;
        top = Math.max(4, Math.min(rect.top, viewH() - height - 4))
    } else if (fitsRight || fitsLeft) {
        left = fitsRight ? rect.right + 8 : rect.left - width - 8;
        top = Math.max(4, Math.min(rect.top, viewH() - height - 4))
    } else {
        left = clamp(rect.left, 4, Math.max(4, viewW() - width - 4));
        top = rect.bottom + 8 + height <= viewH() ? rect.bottom + 8 : Math.max(4, rect.top - height - 8)
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`
}

function hideCompare() {
    clearTimeout(compareTimer);
    el("itemCompare").hidden = true
}

// Hovering an unequipped piece of gear for COMPARE_DELAY opens the comparison; holding Shift opens it at once.
let shiftHeld = false;
const canCompare = item => item && !isMapItem(item) && !equippedSlotForItem(item);
function scheduleCompare(id) {
    hideCompare();
    if (!canCompare(findItem(id))) return;
    compareTimer = setTimeout(() => showCompare(id), shiftHeld ? 0 : COMPARE_DELAY)
}
function setShiftHeld(held) {
    shiftHeld = held;
    if (held && tooltipItemId !== null && el("itemCompare").hidden && canCompare(findItem(tooltipItemId))) showCompare(tooltipItemId)
}

// The Town's hero panel: your Survivor in your current zone, idling, with the gear you wear. Runs only while the Town shows.
let townHeroRaf = 0;
function drawTownHero(now) {
    townHeroRaf = 0;
    const canvas = el("townHeroArt");
    if (!player || el("game").hidden || el("townView").hidden || !canvas.offsetParent || document.hidden) return;
    const H = 170, k = ngFit(canvas, H), w = canvas.width / k, ground = H * .84;
    if (k && w) {
        const ctx = canvas.getContext("2d"), weapon = getEquippedItem("weapon"), off = getEquippedItem("offhand");
        ngBackdrop(ctx, player.zone, w, H, ground, k);
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ngSprite(ctx, k, c => bgArt.hero(c, { cls: player.classKey, weapon: weapon?.type, off: off?.type, uniqueWeapon: weapon?.uniqueKey, uniqueOff: off?.uniqueKey, path: player.brilliancePath, style: bgHeroStyle(), atk: -1, t: now / 1000 }), w / 2, ground + 2, { h: 74, scale: 1.2 })
    }
    townHeroRaf = requestAnimationFrame(drawTownHero)
}
function startTownHero() {
    if (townHeroRaf || !hasRealPage()) return;
    sizeBattleScreen(); // the Town's height, now that it is on screen
    townHeroRaf = requestAnimationFrame(drawTownHero)
}
// The browser can drop the hero's canvases while the window is minimized or hidden: start them afresh when the page
// comes back, when the context is restored, or when one is found lost.
function freshTownHero() {
    const canvas = el("townHeroArt");
    reviveCanvas(canvas);
    canvas.ngBack = null;
    ng.scratch = document.createElement("canvas")
}
if (hasRealPage()) {
    el("townHeroArt").addEventListener("contextrestored", freshTownHero);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && player) { freshTownHero(); startTownHero() } });
}
