// ----- The Roamer -----
// Every ROAMER_MAPS completed maps (Boss Keys don't count), the Roamer appears after the map: ten free Uniques,
// the rarest first (top left): Tier 0–1, or a Legendary at ROAMER_LEGENDARY_CHANCE; the rest of Tier 2–9. Take one, or ignore them all.
// The offer is kept in player.roamer.offer until you choose, so a reload shows it again.
const ROAMER_MAPS = [50, 75], ROAMER_OFFER_SIZE = 10, ROAMER_RARE_TIERS = [0, 1], ROAMER_LEGENDARY_CHANCE = 1 / 250;

// Prestige (Plunder) shortens the wait and adds Uniques to the offer.
const roamerWait = () => Math.max(1, Math.round(roll(...ROAMER_MAPS) * (1 - (typeof player !== "undefined" && player?.prestige ? prestigeJuice("roamerSooner") : 0))));
const defaultRoamer = () => ({ mapsLeft: roamerWait(), offer: [] });
let roamerResume = null; // the Auto-Run that waits for your choice: { tier, infinite }

// Counts a completed map; true when the Roamer appears (the offer is then open).
function roamerMapComplete(run) {
    const roamer = player.roamer;
    if (roamer.offer.length || --roamer.mapsLeft > 0) return false;
    const level = mapItemLevel(run.tier), keys = new Set(),
        pick = (minTier, maxTier) => {
            let item;
            for (let tries = 0; tries < 20 && (!item || keys.has(item.uniqueKey)); tries++) item = makeUnique(level, true, { minTier, maxTier, legendary: false });
            keys.add(item.uniqueKey);
            return item
        };
    const legendaries = Object.keys(uniqueDefs).filter(key => uniqueDefs[key].legendary),
        rarest = legendaries.length && Math.random() < ROAMER_LEGENDARY_CHANCE ? buildUnique(legendaries[roll(0, legendaries.length - 1)], level) : pick(...ROAMER_RARE_TIERS);
    keys.add(rarest.uniqueKey);
    roamer.offer = [rarest, ...Array.from({ length: ROAMER_OFFER_SIZE - 1 + prestigeJuice("roamerOffers") }, () => pick(ROAMER_RARE_TIERS[1] + 1, 9))];
    roamer.mapsLeft = roamerWait();
    roamerResume = player.autoRunMaps ? { tier: run.tier, infinite: run.infinite } : null;
    codexFlag("window:roamerModal");
    updateRoamerModal();
    return true
}

const roamerItemById = id => player?.roamer?.offer.find(item => item.id === id);
// Items you can look at but not act on yet: the Expedition Company's and the Roamer's offer.
const isReadOnlyItem = item => isCompanyItem(item) || (Boolean(item) && (roamerItemById(item.id) === item || vendorItemById(item.id) === item));

function updateRoamerModal() {
    const offer = player?.roamer?.offer || [];
    if (offer.length && el("roamerModal").hidden && handsBusy()) return whenHandsFree(updateRoamerModal);
    el("roamerModal").hidden = !offer.length;
    if (!offer.length) return;
    el("roamerGrid").innerHTML = offer.map(item => `<div class="bench-tile roamer-tile" data-roamer-pick="${item.id}">${renderItemTile(item, true)}${upgradeEstimateHtml(item)}</div>`).join("");
    markRoamerArmed()
}

// Two clicks take a Unique (or Ignore Selection, id "ignore"), so a stray click can't waste the offer.
let roamerArmed = null, roamerArmTimer = null;
function markRoamerArmed() {
    document.querySelectorAll("[data-roamer-pick]").forEach(tile => tile.classList.toggle("armed", Number(tile.dataset.roamerPick) === roamerArmed));
    const ignore = el("ignoreRoamerButton");
    ignore.classList.toggle("confirming", roamerArmed === "ignore");
    ignore.textContent = roamerArmed === "ignore" ? "Confirm ignore?" : "Ignore Selection"
}
function roamerPick(id) {
    clearTimeout(roamerArmTimer);
    if (roamerArmed === id) return closeRoamer(id === "ignore" ? null : id);
    roamerArmed = id;
    markRoamerArmed();
    roamerArmTimer = setTimeout(() => { roamerArmed = null; markRoamerArmed() }, 2500)
}

// Takes one Unique (pick) or none (Ignore Selection); the rest leave with the Roamer.
function closeRoamer(pickId = null) {
    const item = pickId !== null && roamerItemById(pickId);
    hideItemTooltip(true);
    clearTimeout(roamerArmTimer);
    roamerArmed = null;
    player.roamer.offer = [];
    if (item) receiveItem(item, true);
    updateRoamerModal();
    const resume = roamerResume;
    roamerResume = null;
    if (resume && player.autoRunMaps && !player.mapRun && !lootQueue.length) autoRunNextMap(resume.tier, resume.infinite);
    renderAll()
}
