// ----- Items on the cursor (2026-11-26) -----
// As in PoE: click gear, a map or a Tome to pick it up, click where it goes to put it down. Pressing and dragging picks
// it up too; letting go over a slot (paperdoll, Inventory, Map Device, Tome slot, War Chest) puts it there, and anywhere
// else it stays on the cursor until the next click. Nothing moves until it lands, so putting it back (Esc, right-click,
// combat starting, or closing the War Chest it came from) only lets go of it. Gear travels as the card it becomes on the
// paperdoll, held at the point where it was grabbed. Dropping gear on a worn item swaps them: the old one takes its cell.
// Right-click (nothing held) equips or takes off gear and puts a map in the Map Device. Ctrl-click sends an item to the
// War Chest's best tab (Uniques, Maps, else the first general tab with room), or takes it back out of the War Chest.
// Clicks on Lab map and Tome rows keep slotting them at once.

let heldItem = null,      // { kind: "item" | "map" | "tome", id, key, from: "pack" | "doll" | "stash" | "chest" | "lab" | "tomes", slot, fx, fy, w, h, combat, dragging }
    heldPress = null,     // a press on something that can be picked up, until it moves (a drag) or lets go (a click)
    heldPointer = null,   // last pointer position, in screen pixels
    heldSwallowClick = false,
    heldFrame = 0,
    heldMarkFrame = 0,
    heldNoteTimer = 0;
const HELD_DRAG_PX = 6,
    heldCardSize = {};    // the last seen paperdoll slot sizes, for gear picked up while the paperdoll is hidden

const heldNode = (() => {
    const node = document.createElement("div");
    node.id = "heldItem";
    node.className = "held-item";
    node.hidden = true;
    node.setAttribute("aria-hidden", "true");
    document.body.append(node);
    return node
})();
const heldNote = (() => {
    const node = document.createElement("div");
    node.id = "heldNote";
    node.className = "held-note";
    node.hidden = true;
    node.setAttribute("aria-hidden", "true");
    document.body.append(node);
    return node
})();

// Which paperdoll slot a piece of gear shows in when held (its card takes that slot's size).
const heldDollSlot = item => item.slot === "heirloom" ? "heirloom" : item.slot === "ring" ? "ring" : item.slot;

// What's under a press that can be picked up, or null. Buttons on a tile (the padlock) keep their own click.
function heldSourceAt(target) {
    if (!target?.closest || target.closest("button:not([data-map-drag], [data-tome-drag]), [data-lock], [data-action], input")) return null;
    const tile = target.closest("#inventoryView [data-item-tile], #journeyColumn [data-item-tile], #hoardGrid [data-item-tile], #hoardPackGrid [data-item-tile]");
    if (tile) {
        const id = Number(tile.dataset.itemTile), chest = Boolean(tile.closest("#hoardGrid")),
            item = chest ? warbandEntryById(id)?.item : getItem(id);
        if (!item) return null;
        const slot = !chest && equippedSlotForItem(item);
        return { node: tile, kind: isMapItem(item) ? "map" : "item", id, from: chest ? "chest" : slot ? "doll" : isMapItem(item) ? "stash" : "pack", slot: slot || null, rowsKeepClick: false }
    }
    const map = target.closest("#townExpedition [data-map-drag]");
    if (map && !map.closest("#mapDeviceSlot")) return { node: map, kind: "map", id: Number(map.dataset.mapDrag), from: "lab", rowsKeepClick: true };
    const tome = target.closest("#townExpedition [data-tome-drag]");
    if (tome) return { node: tome, kind: "tome", key: tome.dataset.tomeDrag, from: "tomes", rowsKeepClick: true };
    return null
}
const heldEntry = () => heldItem && (heldItem.kind === "tome" ? null : heldItem.from === "chest" ? warbandEntryById(heldItem.id)?.item : getItem(heldItem.id));

function pickUpItem(source, x, y) {
    if (heldMote) return;
    const box = source.node.getBoundingClientRect();
    heldItem = { ...source, fx: clamp((x - box.left) / (box.width || 1), 0, 1), fy: clamp((y - box.top) / (box.height || 1), 0, 1), combat: Boolean(player.combatActive) };
    delete heldItem.node;
    heldPointer = { x, y };
    hideItemTooltip(true);
    drawHeldCard(source.node);
    document.body.classList.add("item-held");
    markHeldTargets()
}

// The held card: gear as its paperdoll card, a map or Tome as the row or tile it was picked from.
function drawHeldCard(sourceNode) {
    const item = heldEntry();
    if (heldItem.kind === "item" && item) {
        const slot = document.querySelector(`#paperdoll [data-doll-slot="${heldDollSlot(item)}"]`)?.getBoundingClientRect();
        if (slot?.width) heldCardSize[heldDollSlot(item)] = { w: slot.width / uiZoom, h: slot.height / uiZoom };
        const size = heldCardSize[heldDollSlot(item)] || { w: 196, h: 196 };
        heldItem.w = size.w; heldItem.h = size.h;
        // Inside .doll-row .doll-slot, so it takes the paperdoll card's type sizes at every resolution.
        heldNode.className = "held-item held-gear doll-row";
        heldNode.innerHTML = `<div class="doll-slot filled">${renderItemTile(item)}</div>`
    } else {
        const box = sourceNode.getBoundingClientRect();
        heldItem.w = box.width / uiZoom; heldItem.h = box.height / uiZoom;
        heldNode.className = `held-item held-${heldItem.kind}`;
        heldNode.innerHTML = sourceNode.outerHTML
    }
    heldNode.style.width = `${heldItem.w}px`;
    heldNode.style.height = `${heldItem.h}px`;
    heldNode.hidden = false;
    placeHeld()
}

function placeHeld() {
    if (!heldPointer) return;
    const x = heldPointer.x / uiZoom, y = heldPointer.y / uiZoom;
    if (!heldItem) return void (heldNote.style.transform = `translate(${(x + 18).toFixed(1)}px, ${(y + 14).toFixed(1)}px)`);
    const left = x - heldItem.fx * heldItem.w, top = y - heldItem.fy * heldItem.h;
    heldNode.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    heldNote.style.transform = `translate(${left.toFixed(1)}px, ${(top - 28).toFixed(1)}px)` // on the card's top edge, never under it
}

// Lets go of the held item: it never left home, so nothing else changes.
function putBackItem() {
    if (!heldItem) return;
    heldItem = null;
    heldNode.hidden = true;
    heldNode.innerHTML = "";
    heldNote.hidden = true;
    document.body.classList.remove("item-held");
    markHeldTargets()
}

// A short line on the held card: why it can't go there. It fades on its own.
function heldSay(text) {
    placeHeld();
    heldNote.textContent = text;
    heldNote.hidden = false;
    heldNote.classList.remove("flash");
    void heldNote.offsetWidth; // restart the flash
    heldNote.classList.add("flash");
    clearTimeout(heldNoteTimer);
    heldNoteTimer = setTimeout(() => { heldNote.hidden = true }, 2200)
}

// Why the held gear can't go in this paperdoll slot ("" = it can).
function heldGearReason(item, slot) {
    if (!canDropInSlot(item, slot)) return `Goes in the ${slotLabels[item.slot === "weapon" && canGoInOffhand(item) ? "weapon" : item.slot]} slot`;
    if (item.unidentified) return "Identify it first";
    if (player.level < requiredLevel(item)) return `Requires level ${requiredLevel(item)}`;
    if (!meetsAttributeRequirement(item)) return `Requires ${attributeRequirementText(item)}`;
    return ""
}

// The drop target under the pointer: a paperdoll slot, the Inventory or Map Stash, the Map Device, a Tome slot, or a
// War Chest grid. Null when the click isn't one (it then does whatever it would do anyway).
function heldZoneAt(target) {
    if (!target?.closest) return null;
    const slot = target.closest("#paperdoll [data-doll-slot]");
    if (slot) return { type: "doll", slot: slot.dataset.dollSlot };
    if (target.closest("#paperdoll")) return { type: "dollArea" };
    if (target.closest("#hoardGrid")) return { type: "chest" };
    if (target.closest("#inventoryGrid, #hoardPackGrid, #mapStashGrid")) return { type: "pack" };
    if (target.closest("#mapDeviceSlot")) return { type: "device" };
    if (target.closest("#breakdownGrid")) return { type: "breakdown" };
    const tomeSlot = target.closest("[data-tome-slot]");
    if (tomeSlot) return { type: "tome", index: Number(tomeSlot.dataset.tomeSlot) };
    return null
}

// Puts the held item down in a zone. Returns true when the zone took it (or it went back where it came from).
// release: let go after a drag, which over the paperdoll falls back to the item's own slot.
function dropHeldItem(zone, release = false) {
    const held = heldItem, item = heldEntry();
    if (held.kind === "tome") {
        if (zone.type !== "tome") return false;
        putBackItem();
        slotTome(held.key, zone.index);
        return true
    }
    if (!item) { putBackItem(); return true }
    if (zone.type === "breakdown") {
        if (held.kind !== "item" || held.from !== "pack") return heldSay("Only carried gear breaks down"), false;
        if (item.locked) return heldSay("Unlock it first"), false;
        putBackItem();
        breakdownMark(held.id, true);
        return true
    }
    if (held.kind === "map") {
        if (zone.type === "device") { putBackItem(); pickLabMap(held.id); return true }
        if (zone.type === "pack") { putBackItem(); if (held.from === "chest") { withdrawItem(held.id); renderAll() } return true }
        if (zone.type === "chest") { putBackItem(); if (held.from !== "chest") { depositItem(held.id); renderAll() } return true }
        if (zone.type === "doll" || zone.type === "dollArea") return heldSay("Maps go in the Map Device"), false;
        return false
    }
    // Gear.
    if (zone.type === "pack") {
        putBackItem();
        if (held.from === "doll") { unequipSlot(held.slot); normalizeVitals(); renderAll() }
        else if (held.from === "chest") { withdrawItem(held.id); renderAll() }
        return true
    }
    if (zone.type === "chest") {
        if (held.from === "doll") return heldSay("Take it off first"), false;
        putBackItem();
        if (held.from !== "chest") { depositItem(held.id); renderAll() }
        return true
    }
    if (zone.type === "device" || zone.type === "tome") return heldSay("Only maps go here"), false;
    if (zone.type !== "doll" && !(release && zone.type === "dollArea")) return false;
    let slot = zone.type === "doll" ? zone.slot : null;
    if (held.from === "doll" && slot === held.slot) { putBackItem(); return true }
    // A wrong slot refuses a click; let go over the paperdoll, the item tries its own slot instead.
    const why = slot && heldGearReason(item, slot);
    if (why && (!release || !why.startsWith("Goes"))) return heldSay(why), false;
    if (why) slot = null;
    const own = !slot && heldGearReason(item, heldDollSlot(item));
    if (own && !own.startsWith("Goes")) return heldSay(own), false;
    if (held.from === "chest") {
        withdrawItem(held.id);
        if (!getItem(held.id)) return false;
        held.from = "pack"
    }
    if (held.from === "doll") unequipSlot(held.slot);
    equipItem(held.id, slot);
    const worn = equippedSlotForItem(item);
    if (!worn) {
        if (held.from === "doll") { player.equipped[held.slot] = held.id; invalidateStats(); renderAll() }
        return heldSay("Can't be worn there"), false
    }
    // A swap: the piece taken off takes the worn one's cell in the Inventory (equipItem), and nothing stays held.
    putBackItem();
    return true
}

// Marks every slot the held item can go in (a gold glow) and greys the paperdoll slots it can't; fades its home.
function markHeldTargets() {
    heldMarkFrame = 0;
    const item = heldEntry();
    document.querySelectorAll("#paperdoll [data-doll-slot]").forEach(slot => {
        const fits = Boolean(heldItem?.kind === "item" && item) && canDropInSlot(item, slot.dataset.dollSlot);
        slot.classList.toggle("held-ok", fits);
        slot.classList.toggle("held-no", Boolean(heldItem) && !fits)
    });
    el("mapDeviceSlot")?.classList.toggle("held-ok", heldItem?.kind === "map");
    document.querySelectorAll("[data-tome-slot]").forEach(slot => slot.classList.toggle("held-ok", heldItem?.kind === "tome"));
    document.querySelectorAll(".held-origin").forEach(node => node.classList.remove("held-origin"));
    if (!heldItem) return;
    const home = heldItem.from === "lab" ? `#townExpedition [data-map-drag="${heldItem.id}"]` : heldItem.from === "tomes" ? `[data-tome-drag="${heldItem.key}"]` :
        heldItem.from === "chest" ? `#hoardGrid [data-item-tile="${heldItem.id}"]` : `[data-item-tile="${heldItem.id}"]`;
    document.querySelectorAll(home).forEach(node => { if (!heldNode.contains(node)) node.classList.add("held-origin") })
}
new MutationObserver(records => {
    if (!heldItem || heldMarkFrame || records.every(record => heldNode.contains(record.target) || heldNote.contains(record.target))) return;
    heldMarkFrame = requestAnimationFrame(() => {
        // Combat starting, the item gone (sold, used), or the War Chest it came from closing: it goes home.
        if (heldItem && (player.combatActive && !heldItem.combat || heldItem.kind !== "tome" && !heldEntry() || heldItem.from === "chest" && el("hoardModal").hidden)) putBackItem();
        markHeldTargets()
    })
}).observe(document.body, { childList: true, subtree: true });

// Right-click (nothing held): equip or take off gear; a map goes in the Map Device.
function heldRightClick(source) {
    hideItemTooltip(true);
    if (source.from === "chest") return;
    if (source.kind === "item") return equipItem(source.id);
    if (source.from === "lab") return pickLabMap(source.id);
    slotMap(source.id, true)
}

// Ctrl-click (nothing held): take an item out of the War Chest, or store it in the War Chest's best tab.
function heldCtrlClick(source) {
    const item = source.from === "chest" ? warbandEntryById(source.id)?.item : getItem(source.id);
    if (!item || source.kind === "tome" || source.from === "doll") return;
    hideItemTooltip(true);
    if (source.from === "chest") { withdrawItem(source.id); return renderAll() }
    if (player.combatActive) { notice("The War Chest can't be reached in combat."); return renderAll() }
    const state = warbandState(), spot = state && chestSpotFor(state, item);
    if (!spot) { notice("Your War Chest has no room for it."); return renderAll() }
    const shown = chestTab;
    chestTab = spot;
    depositItem(item.id);
    chestTab = shown;
    renderAll()
}
// ----- Input. Window capture phase, so this runs before the Mote cursor (document capture) and every panel handler.
window.addEventListener("pointerdown", event => {
    heldPointer = { x: event.clientX, y: event.clientY };
    if (event.button !== 0 || heldItem || heldMote || event.ctrlKey) return;
    const source = heldSourceAt(event.target);
    heldPress = source ? { source, x: event.clientX, y: event.clientY } : null
}, true);
window.addEventListener("pointermove", event => {
    heldPointer = { x: event.clientX, y: event.clientY };
    if (heldPress && !heldItem) {
        if (!(event.buttons & 1)) heldPress = null;
        else if (Math.hypot(event.clientX - heldPress.x, event.clientY - heldPress.y) > HELD_DRAG_PX) {
            const { source, x, y } = heldPress;
            heldPress = null;
            if (document.contains(source.node)) { pickUpItem(source, x, y); if (heldItem) heldItem.dragging = true }
        }
    }
    if ((heldItem || !heldNote.hidden) && !heldFrame) heldFrame = requestAnimationFrame(() => { heldFrame = 0; placeHeld() })
}, { capture: true, passive: true });
window.addEventListener("pointerup", event => {
    if (!heldItem?.dragging) return;
    heldItem.dragging = false;
    heldSwallowClick = true; // the click this release makes must not also act
    setTimeout(() => { heldSwallowClick = false });
    const zone = heldZoneAt(document.elementFromPoint(event.clientX, event.clientY));
    if (zone && (zone.type === "doll" || zone.type === "dollArea" || zone.type === "pack" || zone.type === "chest" || zone.type === "device" || zone.type === "tome" || zone.type === "breakdown")) dropHeldItem(zone, true)
}, true);
window.addEventListener("click", event => {
    if (heldSwallowClick) { heldSwallowClick = false; event.preventDefault(); event.stopImmediatePropagation(); return }
    if (heldMote) return;
    if (heldItem) {
        // Picking up a Mote lets go of the item first; the Mote cursor takes the click from there.
        if (event.target.closest?.("[data-pick-mote]")) return putBackItem();
        const zone = heldZoneAt(event.target);
        if (!zone) return; // clicks elsewhere (tabs, buttons, windows) still work while holding
        event.preventDefault();
        event.stopImmediatePropagation();
        dropHeldItem(zone);
        return
    }
    const press = heldPress;
    heldPress = null;
    const source = heldSourceAt(event.target);
    if (!source) return;
    if (event.ctrlKey) { event.preventDefault(); event.stopImmediatePropagation(); return heldCtrlClick(source) }
    if (source.rowsKeepClick || !press || press.source.node !== source.node) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    pickUpItem(source, event.clientX, event.clientY)
}, true);
window.addEventListener("contextmenu", event => {
    if (heldMote) return;
    if (heldItem) { event.preventDefault(); event.stopImmediatePropagation(); return putBackItem() }
    const source = heldSourceAt(event.target);
    if (!source || source.kind === "tome") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    heldRightClick(source)
}, true);
// Double-click: the first click picked the item up and the second put it back, so the old double-click equip still works.
window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !heldItem) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    putBackItem()
}, true);
window.addEventListener("blur", () => { heldPress = null; if (heldItem) heldItem.dragging = false });
// No native drag (an icon's image, a selection) may start under a press this file handles.
window.addEventListener("dragstart", event => { if (heldItem || heldPress || heldSourceAt(event.target)) event.preventDefault() }, true);
