// ----- The Labyrinth's welcome -----
// Once per browser (account), on the first look at the Labyrinth: the Roamer greets you and hands over a Magic map
// (page 1: its card, Take Map); then the Map Device is lit, the story beside it and how mapping works under it (page 2: OK).
// Browsers that had already mapped before this existed skip it.
const LAB_INTRO_KEY = "gravewake-lab-intro", LAB_INTRO_MAP_TIER = 1, LAB_INTRO_MAP_RARITY = "Magic";
let labIntroMap = null; // page 1's map, yours on Take Map

const labIntroSeen = () => { try { return Boolean(localStorage.getItem(LAB_INTRO_KEY)) } catch { return true } };
function markLabIntroSeen() { try { localStorage.setItem(LAB_INTRO_KEY, "1") } catch {} }
const labIntroGuideOpen = () => hasRealPage() && !el("labIntroGuide").hidden;
const mappedBefore = () => (player.lifetime?.mapsCompleted || 0) > 0 || player.labyrinth.lastCleared > 0
    || (readStoredJson(LAB_BOSSES_BEATEN_KEY) || []).length > 0 || (readStoredJson(UNIQUE_MAPS_DONE_KEY) || []).length > 0;

// Runs with every renderAll: opens page 1 when the Labyrinth's Map Device is first in view, and keeps page 2 on it.
function updateLabIntro() {
    if (!hasRealPage()) return;
    if (labIntroGuideOpen()) return placeLabIntroGuide();
    if (!player || el("game").hidden || !el("labIntroModal").hidden || labIntroSeen()) return;
    if (!labyrinthOpen() || player.mapRun || !el("mapDeviceSlot")?.getClientRects().length) return;
    if (mappedBefore()) return markLabIntroSeen();
    if (document.querySelector(".modal:not([hidden])") || !el("confirmPopup").hidden) return;
    labIntroMap = makeMap(LAB_INTRO_MAP_TIER, LAB_INTRO_MAP_RARITY);
    el("labIntroMap").innerHTML = renderMapCard(labIntroMap);
    hideHint();
    el("labIntroModal").hidden = false
}

function takeLabIntroMap() {
    el("labIntroModal").hidden = true;
    markLabIntroSeen();
    if (labIntroMap) receiveMap(labIntroMap);
    labIntroMap = null;
    codexFlag("window:roamerModal");
    el("labIntroGuide").hidden = false;
    renderAll()
}

function closeLabIntroGuide() {
    el("labIntroGuide").hidden = true;
    updateHints()
}

// Page 2: the light on the Map Device, the story to its left, how mapping works under it (arrow at its centre).
// Leaving the Labyrinth's view closes it.
function placeLabIntroGuide() {
    const slot = el("mapDeviceSlot");
    if (!slot?.getClientRects().length) return closeLabIntroGuide();
    const guide = el("labIntroGuide"), r = layoutRect(slot),
        spot = guide.querySelector(".lab-intro-spot"), story = guide.querySelector(".lab-intro-aside"), call = guide.querySelector(".lab-intro-callout"),
        callW = call.offsetWidth || 380, centre = r.left + r.width / 2, left = clamp(centre - callW / 2, 8, viewW() - callW - 8);
    Object.assign(spot.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    Object.assign(call.style, { left: `${left}px`, top: `${r.bottom + 18}px` });
    call.style.setProperty("--arrow", `${Math.max(12, Math.min(callW - 24, centre - left - 6))}px`);
    Object.assign(story.style, { left: `${Math.max(16, r.left - (story.offsetWidth || 330) - 240)}px`, top: `${r.top + 24}px` })
}
