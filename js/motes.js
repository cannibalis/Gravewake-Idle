// ----- Motes on the cursor (2026-11-21) -----
// As in PoE: left- or right-click a Mote in the Loot column to hold it, then LEFT-click gear to use it (only a left
// click uses a Mote, to avoid misclicks). While Shift is held each left click on gear uses it and keeps it (bulk use);
// without Shift it is used once. A right-click anywhere, a click anywhere but on gear, or Esc puts it back. The item card only shows the item, so
// brushing other items on the way never changes what a click does: the click always hits the item under it.
const MOTE_USE = {
    transmute: transmuteItem, alteration: alterItem, binding: bindItem, chaos: rerollItem, scouring: scourItem, exalted: exaltedItem,
    twisting: twistingItem, annulment: annulItem, divine: divineItem, sacred: sacredItem, dominance: dominanceItem, mirror: mirrorItem
};
const moteIconHtml = (type, cls = "mote-icon") => `<img class="${cls}" src="icons/motes/${type}.png" srcset="icons/motes/${type}@2x.png 2x" alt="" draggable="false">`;

let heldMote = null,     // the Mote on the cursor, or null
    moteUsedAt = 0,      // when a Mote last landed (a fast second click must not become a double-click equip)
    motePointer = null,  // last pointer position and target, for redrawing the cursor note after a render
    moteFrame = 0;

const moteCursor = (() => {
    const node = document.createElement("div");
    node.id = "moteCursor";
    node.className = "mote-cursor";
    node.hidden = true;
    node.setAttribute("aria-hidden", "true");
    document.body.append(node);
    return node
})();

// Why the held Mote can't go on this item ("" = it can), from the same rules the bench rail uses.
function moteReason(type, item) {
    if (!item) return "";
    const option = craftOptions(item).find(([key]) => key === type);
    return option ? option[2] : "Can't be used on this"
}

function pickMote(type) {
    if (heldMote === type) return dropMote();
    if (!(player.currencies[type] > 0)) return;
    heldMote = type;
    moteCursor.className = `mote-cursor cur-${type}`;
    moteCursor.innerHTML = `<span class="mote-note"></span>`;
    moteCursor.hidden = false;
    // The pointer itself becomes the Mote (32px, like the game's other cursors), its centre the hotspot.
    document.body.style.setProperty("--cur-mote", `url(icons/motes/cursor/${type}.png) 16 16, auto`);
    document.body.classList.add("mote-held");
    drawMoteCursor();
    renderInventory()
}

function dropMote(render = true) {
    if (!heldMote) return;
    if (armedButton?.startsWith(`${heldMote}:`)) armedButton = null;
    heldMote = null;
    moteCursor.hidden = true;
    document.body.classList.remove("mote-held");
    if (render) renderInventory()
}

// Use the held Mote on an item. Reflected, and Twisted on a worn item or a Unique, ask for a second click.
function useHeldMote(id, keep) {
    const type = heldMote, item = getItem(id);
    if (!type || !item) return;
    const reason = moteReason(type, item);
    if (reason) return refuseMote();
    const twice = type === "mirror" || (type === "twisting" && twistNeedsConfirm(item));
    if (twice && !confirmTwice(`${type}:${id}`)) return drawMoteCursor();
    MOTE_USE[type](id);
    moteUsedAt = Date.now();
    if (!keep || !(player.currencies[type] > 0)) dropMote();
    else drawMoteCursor()
}

function refuseMote() {
    moteCursor.classList.remove("refused");
    void moteCursor.offsetWidth; // restart the flash
    moteCursor.classList.add("refused")
}

// The note beside the Mote cursor names the Mote, or says why it can't go on the item under it.
function drawMoteCursor() {
    if (!heldMote || !motePointer) return;
    const { x, y, target } = motePointer,
        tile = target?.closest?.("[data-item-tile]"),
        item = tile && getItem(Number(tile.dataset.itemTile)),
        reason = tile ? (item ? moteReason(heldMote, item) : "Take it to your Inventory first") : "",
        armed = item && armedButton === `${heldMote}:${item.id}`,
        note = moteCursor.querySelector(".mote-note");
    moteCursor.style.transform = `translate(${x / uiZoom}px, ${y / uiZoom}px)`;
    moteCursor.classList.toggle("flip", x / uiZoom > viewW() - 240);
    note.hidden = !tile;
    note.textContent = armed ? "Click again to confirm" : reason || `${currencyNames[heldMote]} · ${formatCount(player.currencies[heldMote])}`;
    note.classList.toggle("bad", Boolean(reason));
    note.classList.toggle("armed", Boolean(armed))
}

document.addEventListener("pointermove", event => {
    if (!heldMote) return;
    motePointer = { x: event.clientX, y: event.clientY, target: event.target };
    if (!moteFrame) moteFrame = requestAnimationFrame(() => { moteFrame = 0; drawMoteCursor() })
}, { passive: true });
moteCursor.addEventListener("animationend", () => moteCursor.classList.remove("refused"));

// Left or right click on a Mote socket picks that Mote up (or puts the held one back). With a Mote held, only a left
// click on gear uses it; a right-click anywhere else, or any click off gear, puts it back. Capture phase, so that
// click does nothing else. A left click on a tile's padlock still toggles the lock.
function moteClick(event) {
    const cell = event.target.closest?.("[data-pick-mote]");
    if (cell) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!cell.disabled) pickMote(cell.dataset.pickMote);
        return
    }
    if (!heldMote || (event.type === "click" && event.target.closest?.("[data-lock]"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const tile = event.type === "click" && event.target.closest?.("[data-item-tile]"), id = tile && Number(tile.dataset.itemTile);
    if (!tile) dropMote();
    else if (getItem(id)) useHeldMote(id, event.shiftKey);
    else refuseMote()
}
document.addEventListener("click", moteClick, true);
document.addEventListener("contextmenu", moteClick, true);
document.addEventListener("dblclick", event => {
    if ((heldMote || Date.now() - moteUsedAt < 600) && event.target.closest("[data-item-tile]")) event.stopImmediatePropagation()
}, true);
document.addEventListener("dragstart", event => { if (heldMote) event.preventDefault() }, true);
window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !heldMote) return;
    event.stopImmediatePropagation();
    dropMote()
}, true);

// Each socket's short name, top-left, so a Mote reads at a glance.
const MOTE_SHORT = { transmute: "Sub", alteration: "Light", binding: "Bound", chaos: "Havoc", scouring: "Null", exalted: "Aug",
    twisting: "Twist", annulment: "Void", divine: "Holy", sacred: "Asc", dominance: "Trans", mirror: "Refl" };
// The Loot column's Motes section (renderInventory), under Gold. The held Mote's cell shows it lifted out.
function renderMoteGrid() {
    if (heldMote && !(player.currencies[heldMote] > 0)) dropMote(false);
    return `<h4 class="loot-head mote-head">Motes</h4><div class="mote-grid">${CURRENCY_KEYS.filter(moteSeen).map(type => {
        const count = player.currencies[type];
        return `<button type="button" class="mote-cell cur-${type}${heldMote === type ? " held" : ""}" data-pick-mote="${type}" ${count > 0 ? "" : "disabled"}
            data-tip="${escapeHtml(count > 0 ? `${currencyNames[type]} (${count.toLocaleString()})\n${MOTE_BLURBS[type]}\nLeft- or right-click to pick up, then left-click an item. Hold Shift to use it again and again.` : `${currencyNames[type]}: none left`)}"><i>${MOTE_SHORT[type]}</i>${moteIconHtml(type)}<b>${formatCount(count)}</b></button>`
    }).join("")}</div>`
}
