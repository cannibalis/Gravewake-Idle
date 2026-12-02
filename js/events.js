wireConfirmPopup();
// The Currency Hoard under the Hero Bar: each Mote's icon and the short name the Inventory's Mote grid uses, rarest first.
el("curHoardGroup").innerHTML = [...CURRENCY_KEYS].reverse().map(type => `<span class="cur-item"><span class="cur-name">${moteIconHtml(type, "cur-ico")}<b class="cur-${type}">${MOTE_SHORT[type]}</b></span><b id="${type}Value">0</b></span>`).join("");
// Change Skill window: clicking a skill marks it as the one to swap to.
document.addEventListener("click", event => {
    const pick = event.target.closest("[data-pick-skill]");
    if (!pick || pick.getAttribute("aria-disabled")) return;
    el("townSkillSelect").value = pick.dataset.pickSkill;
    document.querySelectorAll("[data-pick-skill]").forEach(button => button.classList.toggle("selected", button === pick))
});
document.addEventListener("click", event => { const button = event.target.closest("#townSkillSwapButton"); if (!button) return; const select = el("townSkillSelect"); if (select) swapSkillInTown(select.value) });

// Views: "town", "combat", "inventory" or "passive". The Inventory has its own page (Inventory (I) or the I key).
// The Town can't be visited while combat is running: Return to Town (or dying) gets you back.
function showTab(tab) {
    if (tab === "town" && player?.combatActive) tab = "combat";
    activeTab = tab;
    if (tab !== "passive") discardTreeDraft(); // leaving the tree drops changes not applied
    hideItemTooltip(true);
    hideWebTip();
    if (webOpen && tab !== "passive") setWebOpen(false);
    el("townView").hidden = tab !== "town";
    el("combatView").hidden = tab !== "combat";
    el("inventoryView").hidden = tab !== "inventory";
    syncPageState();
    if (tab === "inventory") document.querySelectorAll("#toastStack .toast.loot").forEach(toast => toast.remove());
    markInventoryButton();
    el("inventoryButton").classList.toggle("active", tab === "inventory");
    el("passiveView").hidden = tab !== "passive";
    if (tab === "passive") renderPassiveTree();
    if (tab !== "town") closeTownWindows();
    worldMapOpen = false;
    worldCard = null;
    // The Inventory grid fills the combat screen's right-hand column, and sits under the paperdoll everywhere else.
    const bag = el("bagPanel");
    if (tab === "combat") el("journeyColumn").appendChild(bag);
    else if (bag.parentNode === el("journeyColumn")) el("inventoryView").querySelector(".doll-row").append(bag);
    el("passivesButton").classList.toggle("active", tab === "passive");
    sizeBattleScreen();
    if (tab === "town") startTownHero(); // its drawing stops while the Town is hidden
    if (tab === "combat" && hasRealPage()) scrollTo(0, 0); // start on the Battlefield screen
    if (player) renderCodexButton()
}
const markInventoryButton = () => el("inventoryButton").querySelector(".hb-lab").textContent = activeTab === "inventory" ? `Back to ${player?.combatActive ? "Combat" : "Town"}` : "Inventory";
// What the game does on its own (a map opening or ending, a death, Auto-Resume) changes only the stage beneath you:
// the Inventory and the Passive Tree stay open, and a fight that goes on leaves the Battleground as it is.
function showStage() {
    const stage = player.combatActive ? "combat" : "town";
    if (activeTab === "inventory" || activeTab === "passive") return markInventoryButton();
    if (activeTab !== stage) showTab(stage)
}
// The Battlefield's top edge (--battle-top), which a maximized Battleground fills the screen from.
function sizeBattleScreen() {
    // The Town's map and hero panel fill the screen below the hero bar (--town-top).
    const town = el("townView");
    if (hasRealPage() && !town.hidden) town.style.setProperty("--town-top", `${(town.getBoundingClientRect().top + scrollY) / uiZoom}px`);
    const inventory = el("inventoryView"); // the Inventory fills it the same way (--view-top: where its columns start)
    if (hasRealPage() && !inventory.hidden) inventory.style.setProperty("--view-top", `${(inventory.querySelector(".doll-row").getBoundingClientRect().top + scrollY) / uiZoom}px`);
    const view = el("combatView");
    if (!hasRealPage() || view.hidden) return;
    view.style.setProperty("--battle-top", `${(view.getBoundingClientRect().top + scrollY) / uiZoom}px`)
}
if (hasRealPage()) addEventListener("resize", sizeBattleScreen);
// Inventory (I): the same button (or I again) goes back to the Town, or to the fight while combat runs.
const toggleInventory = () => showTab(activeTab === "inventory" ? (player.combatActive ? "combat" : "town") : "inventory");
el("inventoryButton").addEventListener("click", toggleInventory);
// Hotkeys (rebound in Settings; defaults in HOTKEYS, js/settings.js), like their buttons: Inventory, Passives, Options and Settings
// anywhere; the Character panel in combat; in Town also the Expedition Map, War Chest, Vendor, Crafting Bench, Mote Merchant and Prestige.
// Pressing a window's key again closes it.
const HOTKEY_WINDOWS = { warChest: ["hoardModal", openHoard, closeHoard], bench: ["benchModal", openBench, closeBench], vendor: ["vendorModal"], merchant: ["merchantModal"], settings: ["settingsModal", openSettings, closeSettings] };
document.addEventListener("keydown", event => {
    const action = hotkeyAction(event.code);
    if (!action || event.ctrlKey || event.metaKey || event.altKey || event.repeat || !player || el("game").hidden
        || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (action === "settings") event.preventDefault(); // F1 is the browser's help key
    const [id, open = () => openTownWindow(id), close = () => el(id).hidden = true] = HOTKEY_WINDOWS[action] || [];
    if (id && !el(id).hidden) return close();
    if (document.querySelector(".modal:not([hidden])")) return;
    if (action === "settings") return openSettings();
    if (action === "inventory") return toggleInventory();
    if (action === "passives") return el("passivesButton").click();
    if (action === "options") return setOptionsOpen(el("optionsList").hidden);
    if (action === "character") return player.combatActive && activeTab === "combat" && globesTogglePanel();
    if (player.combatActive || (action === "map" && player.mapRun)) return;
    if (action === "warChest") return openHoard();
    if (action === "prestige") return infiniteUnlocked() && setPrestigeOpen(!prestigeOpen);
    if (activeTab !== "town") showTab("town");
    if (action === "map") setWorldMapOpen(!worldMapOpen);
    else open()
});
// Esc in combat pauses it, and Esc again resumes, once nothing is left open for it to close first (a window, a menu,
// a popover, an item card). Leaving combat is only ever the Return to Town button.
addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.repeat || !player?.combatActive || el("game").hidden || event.target.closest?.("input, textarea, select, [contenteditable]")
        || document.querySelector(".modal:not([hidden]), .gl-menu:not([hidden]), #bgMore:not([hidden]), #sellMenu:not([hidden]), #masteryPicker:not([hidden])")
        || !el("itemTooltip").hidden || auraPickerOpen || !el("optionsList").hidden || !el("tutorials").hidden || !el("passiveSearchList").hidden || webOpen || bg.prefs.max) return;
    setCombatPaused(!combatPaused)
}, true);
// Sell…: the bulk sells in one menu (the Map Stash tab shows its own); it stays open through their click-twice confirms.
const setSellMenu = open => { el("sellMenu").hidden = !open; el("sellMenuButton").setAttribute("aria-expanded", open); if (open) hideItemTooltip(true) };
// A bulk action redraws the grid under a still pointer: no card opens until it moves again.
el("bagPanel").querySelector(".bag-actions").addEventListener("click", () => { tooltipNeedsMove = true; clearTimeout(tooltipOpenTimer) });
el("sellMenuButton").addEventListener("click", () => setSellMenu(el("sellMenu").hidden));
document.addEventListener("click", event => { if (!event.target.closest("#sellMenu, #sellMenuButton")) setSellMenu(false) });
// Top buttons. Passives toggles the tree (Back also leaves it); Stash and Change Skill are Town only.
const leavePassives = () => showTab(player.combatActive ? "combat" : "town");
el("passivesButton").addEventListener("click", () => activeTab === "passive" ? leavePassives() : showTab("passive"));
el("stashButton").addEventListener("click", openHoard);
el("changeSkillButton").addEventListener("click", () => openTownWindow("skillModal"));
// While open, the Hero Bar (and so the menu) is the top layer over every screen, window and tooltip.
const setOptionsOpen = open => { el("optionsList").hidden = !open; el("optionsButton").setAttribute("aria-expanded", open); el("optionsButton").closest(".hero-bar").classList.toggle("menu-open", open) };
el("optionsButton").addEventListener("click", () => setOptionsOpen(el("optionsList").hidden));
el("optionsList").addEventListener("click", () => setOptionsOpen(false));
if (setting("rememberSpeed") && settingsStore.speed === 2 && gameSpeed === 1) toggleSpeed(); // Settings > Remember game speed
document.addEventListener("click", event => { if (!event.target.closest(".options-menu")) setOptionsOpen(false) });
el("mainMenuButton").addEventListener("click", returnToMainMenu);
el("exitButton").addEventListener("click", exitGame);
el("welcomeOk").addEventListener("click", () => el("welcomeModal").hidden = true);
el("firstDropOk").addEventListener("click", () => { el("firstDropModal").hidden = true; showFirstDrop() });
el("labIntroTake").addEventListener("click", takeLabIntroMap);
el("labIntroOk").addEventListener("click", closeLabIntroGuide);
addEventListener("resize", () => { if (player && labIntroGuideOpen()) placeLabIntroGuide() });
el("tomeRefillDismiss").addEventListener("click", dismissTomeRefill);
// Full-Inventory return (returnOverburdened): See Inventory opens it, Dismiss just closes.
el("overburdenedSee").addEventListener("click", () => { el("overburdenedModal").hidden = true; showTab("inventory") });
el("overburdenedDismiss").addEventListener("click", () => { el("overburdenedModal").hidden = true });
// Town windows: open from a [data-open-window] button, close with Close, Escape or a click outside.
document.addEventListener("click", event => {
    const opener = event.target.closest("[data-open-window]");
    if (opener) return openTownWindow(opener.dataset.openWindow);
    const win = event.target.closest(".town-window");
    if (win && (event.target === win || event.target.closest("[data-close-window]"))) win.hidden = true
});
document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (closeGameTutorials()) return;
    // Escape closes a zone card first, then the open Expedition Map, unless a window was open.
    const windowOpen = [...document.querySelectorAll(".town-window")].some(win => !win.hidden);
    closeTownWindows();
    setOptionsOpen(false);
    if (!windowOpen && player && worldCard) { worldCard = null; renderAll() }
    else if (!windowOpen && player && worldMapOpen) setWorldMapOpen(false);
    else if (!windowOpen && player && webOpen) setWebOpen(false)
});
// Mastery picker: choose an effect, close with ✕, Escape or a click elsewhere.
document.addEventListener("click", event => {
    const picker = el("masteryPicker");
    if (!picker || picker.hidden) return;
    const choice = event.target.closest("[data-mastery-choose]");
    if (choice) { const [key, index] = choice.dataset.masteryChoose.split(":"); return chooseMastery(key, Number(index)) }
    if (event.target.closest("[data-mastery-close]") || !event.target.closest("#masteryPicker, #passiveTree canvas")) closeMasteryPicker()
});
document.addEventListener("keydown", event => {
    const picker = el("masteryPicker");
    if (event.key === "Escape" && picker && !picker.hidden) { closeMasteryPicker(); event.stopImmediatePropagation() }
}, true);
el("worldMapBackdrop").addEventListener("click", () => setWorldMapOpen(false));
el("passiveBackdrop").addEventListener("click", () => setWebOpen(false));
// Expedition Map nodes take Enter and Space like buttons.
el("townExpedition").addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.("[data-world-node]")) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent("click", { bubbles: true })) }
});
// Expedition Map (small or maximized): drag to pan, wheel to zoom around the pointer (like the passive web).
let worldDrag = null, worldDragged = false;
function setWorldView(view) {
    worldView = { ...worldView, home: false, ...view, zoom: clamp(view.zoom ?? worldView.zoom, ...WORLD_ZOOM) };
    applyWorldView()
}
el("worldMapView").addEventListener("pointerdown", event => {
    worldDragged = false;
    if (event.button !== 0 || event.target.closest("button, .zone-detail")) return;
    worldDrag = { x: event.clientX, y: event.clientY, view: { ...worldView }, scale: worldUnitsPerPixel() }
});
window.addEventListener("pointermove", event => {
    if (!worldDrag) return;
    const dx = event.clientX - worldDrag.x, dy = event.clientY - worldDrag.y;
    if (!worldDragged && Math.hypot(dx, dy) < 5) return;
    worldDragged = true;
    el("worldMapView").classList.add("dragging");
    setWorldView({ x: worldDrag.view.x - dx * worldDrag.scale, y: worldDrag.view.y - dy * worldDrag.scale })
});
window.addEventListener("pointerup", () => { worldDrag = null; el("worldMapView").classList.remove("dragging") });
// Hovering a place with lore on the map shows its flavour text by the pointer.
el("worldMapView").addEventListener("pointermove", event => {
    const place = !worldDrag && event.pointerType !== "touch" && event.target.closest?.("[data-world-lore]"), tip = el("worldTip");
    if (!place) { tip.hidden = true; return }
    if (tip.dataset.place !== place.dataset.worldLore || tip.hidden) {
        tip.dataset.place = place.dataset.worldLore;
        tip.innerHTML = `<h3>${escapeHtml(place.getAttribute("aria-label") || place.dataset.worldLore)}</h3><p class="tip-text">${escapeHtml(WORLD_LORE[place.dataset.worldLore]())}</p>`;
        tip.hidden = false
    }
    tip.style.left = `${Math.min(event.clientX / uiZoom + 14, viewW() - tip.offsetWidth - 8)}px`;
    tip.style.top = `${Math.min(event.clientY / uiZoom + 18, viewH() - tip.offsetHeight - 8)}px`
});
el("worldMapView").addEventListener("pointerleave", () => { el("worldTip").hidden = true });
el("worldMapView").addEventListener("wheel", event => {
    if (event.target.closest(".zone-detail")) return;
    event.preventDefault();
    const box = el("worldMapSvg").getBoundingClientRect(), scale = worldUnitsPerPixel(),
        px = worldView.x + (event.clientX - box.left - box.width / 2) * scale,
        py = worldView.y + (event.clientY - box.top - box.height / 2) * scale,
        zoom = clamp(worldView.zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15), ...WORLD_ZOOM),
        keep = worldView.zoom / zoom;
    setWorldView({ zoom, x: px - (px - worldView.x) * keep, y: py - (py - worldView.y) * keep })
}, { passive: false });
window.addEventListener("resize", () => { if (player) { applyWorldView(); applyWebView() } });
// Passive web and Brilliance (PixiJS canvases, js/web-pixi.js): click a node to take it and its path (or, in Respec
// mode, refund it and the nodes beyond it if held); on touch the first tap shows the path and the node's card. Drag to pan, wheel or the +/− buttons to zoom,
// Maximize to fill the screen (same view). Hovering a node opens its card after a moment (scheduleWebTip in windows.js).
let webDrag = null, webDragged = false;
// The node under the pointer: { tip: "web:<key>" | "brl:<key>", web, brilliance, at } or null.
function passiveNodeAt(event) {
    const canvas = event.target.closest?.("canvas.web-svg, canvas.brilliance-canvas, canvas.brl-preview");
    if (!canvas) return null;
    const onWeb = canvas.matches(".web-svg"),
        disc = onWeb ? heartBrillianceAt(event.clientX, event.clientY) : null,
        web = onWeb && !disc ? webNodeAt(event.clientX, event.clientY) : null,
        brilliance = disc ? disc.key : onWeb ? null : brillianceNodeAt(canvas, event.clientX, event.clientY);
    if (!web && !brilliance) return null;
    return { tip: web ? `web:${web}` : `brl:${brilliance}`, web, brilliance, own: !canvas.matches(".brl-preview"), at: web && event.pointerType === "touch" ? webNodeScreen(web) : { x: event.clientX, y: event.clientY } }
}
// Hover: lights the web path, sets the cursor and opens (or moves) the node's card.
function hoverPassiveNode(event) {
    if (event.pointerType === "touch" || webDragged) return;
    const hit = passiveNodeAt(event);
    if (event.target.matches?.("canvas.web-svg")) setWebHover(hit?.web || null);
    if (event.target.matches?.("canvas")) event.target.style.cursor = hit || (event.target.matches("canvas.web-svg") && heartBrillianceAt(event.clientX, event.clientY)?.button) ? "var(--cur-point)" : "";
    if (!hit) return webTip.key && hideWebTip();
    if (hit.tip !== webTip.key) scheduleWebTip(hit.tip, hit.at, !hit.own);
    else placeWebTip(hit.at)
}
function leavePassiveCanvas(event) {
    if (event.pointerType === "touch") return;
    if (event.target.matches?.("canvas.web-svg")) setWebHover(null);
    if (event.target.matches?.("canvas")) hideWebTip()
}
el("passiveTree").addEventListener("click", event => {
    if (webDragged) { webDragged = false; return }
    const zoom = event.target.closest("[data-web-zoom]")?.dataset.webZoom;
    if (zoom === "in" || zoom === "out") return setWebView({ zoom: webView.zoom * (zoom === "in" ? 1.3 : 1 / 1.3) });
    if (zoom === "reset") return setWebView({ home: true });
    if (zoom) return setWebOpen(zoom === "open");
    if (event.target.closest("[data-path-picker]")) return openPathPicker();
    if (event.target.closest("#passiveRespecButton")) return pressRespec();
    if (event.target.closest("#passiveApplyButton")) return applyTreeDraft();
    if (event.target.closest("#passiveDiscardButton")) return confirmTwice("tree-discard") && (discardTreeDraft(), renderPassiveTree());
    const discButton = event.target.matches?.("canvas.web-svg") && heartBrillianceAt(event.clientX, event.clientY)?.button;
    if (discButton) return discButton === "paths" ? openPathPicker() : setBrillianceView(false);
    const hit = passiveNodeAt(event);
    if (!hit) return;
    if (event.pointerType === "touch" && (webTip.key !== hit.tip || webTipElement().hidden)) {
        if (hit.web) setWebHover(hit.web);
        return scheduleWebTip(hit.tip, hit.at, true)
    }
    if (hit.web === getClassTree().heart) { if (brillianceOpen()) player.brilliancePath ? setBrillianceView(true) : openPathPicker() }
    // Ctrl+click takes the node (and the path to it) and applies at once.
    else if (hit.web) { if (allocatePassive(hit.web) && event.ctrlKey) applyTreeDraft() }
    if (hit.brilliance && allocateBrilliance(hit.brilliance) && event.ctrlKey) applyTreeDraft()
});
// Right-click a node to take it back with the nodes beyond it (free if not applied yet; a held node needs Respec mode).
el("passiveTree").addEventListener("contextmenu", event => {
    const hit = passiveNodeAt(event);
    if (!hit) return;
    event.preventDefault();
    if (hit.web) { if (hit.web !== getClassTree().heart) refundPassive(hit.web) }
    else refundBrillianceFrom(hit.brilliance)
});
el("passiveTree").addEventListener("pointermove", hoverPassiveNode);
el("passiveTree").addEventListener("pointerout", leavePassiveCanvas);
// Brilliance Path picker: hover a preview node for its card; choose or close.
el("pathPickerModal").addEventListener("pointermove", hoverPassiveNode);
el("pathPickerModal").addEventListener("pointerout", leavePassiveCanvas);
el("pathPickerModal").addEventListener("click", event => {
    const hit = passiveNodeAt(event),
        choose = event.target.closest("[data-path-choose]");
    if (hit) return scheduleWebTip(hit.tip, hit.at, true);
    if (choose) return chooseBrilliancePath(choose.dataset.pathChoose);
    if (event.target.closest("#closePathPickerButton") || event.target === el("pathPickerModal")) closePathPicker()
});
el("passiveTree").addEventListener("pointerdown", event => {
    webDragged = false;
    if (event.target.matches("canvas.web-svg") && event.button === 0) webDrag = { x: event.clientX, y: event.clientY, view: { ...webView }, scale: webUnitsPerPixel() }
});
window.addEventListener("pointermove", event => {
    if (!webDrag) return;
    const dx = event.clientX - webDrag.x, dy = event.clientY - webDrag.y;
    if (!webDragged && Math.hypot(dx, dy) < 5) return;
    if (!webDragged) { hideWebTip(); el("passiveTree").querySelector("canvas.web-svg").style.cursor = "" } // grab, not pointer
    webDragged = true;
    setWebView({ x: webDrag.view.x - dx * webDrag.scale, y: webDrag.view.y - dy * webDrag.scale })
});
window.addEventListener("pointerup", () => { webDrag = null });
el("passiveTree").addEventListener("wheel", event => {
    const canvas = event.target.closest("canvas.web-svg");
    if (!canvas) return;
    event.preventDefault();
    hideWebTip();
    // Zoom around the pointer: the point under it stays put.
    const box = canvas.getBoundingClientRect(),
        scale = webUnitsPerPixel(),
        px = webView.x + (event.clientX - box.left - box.width / 2) * scale,
        py = webView.y + (event.clientY - box.top - box.height / 2) * scale,
        zoom = clamp(webView.zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15), ...WEB_ZOOM),
        keep = webView.zoom / zoom;
    setWebView({ zoom, x: px - (px - webView.x) * keep, y: py - (py - webView.y) * keep })
}, { passive: false });
// Passive search: outlines matches as you type; the list of matching nodes opens after 2 seconds without typing, or on Enter.
let passiveSearchTimer = 0;
el("passiveSearch").addEventListener("input", () => {
    clearTimeout(passiveSearchTimer);
    el("passiveSearchList").hidden = true;
    applyPassiveSearch();
    if (el("passiveSearch").value.trim()) passiveSearchTimer = setTimeout(() => {
        if (document.activeElement === el("passiveSearch")) showPassiveSearchList(applyPassiveSearch())
    }, 2000)
});
el("passiveSearch").addEventListener("keydown", event => {
    if (event.key === "Escape") { el("passiveSearchList").hidden = true; event.stopPropagation() }
    if (event.key !== "Enter" || !el("passiveSearch").value.trim()) return;
    clearTimeout(passiveSearchTimer);
    const matches = applyPassiveSearch();
    showPassiveSearchList(matches);
    if (matches.length) jumpToPassiveNode(matches[0].key)
});
el("passiveSearchList").addEventListener("click", event => {
    const pick = event.target.closest("[data-search-node]");
    if (!pick) return;
    el("passiveSearchList").hidden = true;
    jumpToPassiveNode(pick.dataset.searchNode)
});
document.addEventListener("click", event => { if (!event.target.closest(".tree-search")) el("passiveSearchList").hidden = true });
el("resetPassivesButton").addEventListener("click", () => resetPassives());
// In the tree, Enter applies its pending changes and Backspace twice discards them (not while typing, or with a window open).
document.addEventListener("keydown", event => {
    if (!["Enter", "Backspace"].includes(event.key) || activeTab !== "passive" || !player || event.repeat || event.ctrlKey || event.metaKey || event.altKey
        || event.target.closest?.("input, textarea, select, [contenteditable]") || document.querySelector(".modal:not([hidden])") || !treeDraftChanges()) return;
    event.preventDefault();
    if (event.key === "Enter") applyTreeDraft();
    else if (confirmTwice("tree-discard")) { discardTreeDraft(); renderPassiveTree() }
});
el("returnTownButton").addEventListener("click", returnToTown);
// The rune list under Equipped Skill folds away behind an arrow; open, the hero column scrolls to show it all.
el("skillRunesToggle").addEventListener("click", event => {
    const open = event.currentTarget.closest(".skill-box").classList.toggle("runes-open");
    event.currentTarget.setAttribute("aria-expanded", open);
    event.currentTarget.dataset.tip = open ? "Hide Runic Supports" : "Show Runic Supports"
});
el("speedButton").addEventListener("click", toggleSpeed);
el("autoRunPanelToggle").addEventListener("change", event => {
    if (!autoRunLockedByBoss()) player.autoRunMaps = event.target.checked;
    renderAll()
});
// Item card buttons (inventory, map stash and the map device all use the same actions).
function handleItemAction(event) {
    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;
    const id = Number(button.dataset.id);
    const action = button.dataset.action;

    if (action === "equip") equipItem(id, "weapon");
    if (action === "equip-offhand") equipItem(id, "offhand");
    if (action === "transmute") transmuteItem(id); 
    if (action === "chaos") rerollItem(id); 
    if (action === "alteration") alterItem(id);
    if (action === "binding") bindItem(id);
    if (action === "scouring") scourItem(id);
    if (action === "sell" && confirmTwice(`sell:${id}`)) sellItem(id);
    if (action === "identify") identifyItem(id);
    if (action === "exalted") exaltedItem(id);
    if (action === "twisting" && (!twistNeedsConfirm(getItem(id)) || confirmTwice(`twisting:${id}`))) twistingItem(id);
    if (action === "divine") divineItem(id);
    if (action === "annulment") annulItem(id);
    if (action === "sacred") sacredItem(id);
    if (action === "dominance") dominanceItem(id);
    if (action === "mirror" && confirmTwice(`mirror:${id}`)) reflectItem(id);
    if (action === "withdraw") withdrawItem(id);
    if (action === "deposit") depositItem(id);
    if (action === "slot-map") slotMap(id, !event.currentTarget.closest("#townExpedition"));
    if (action === "unslot-map") unslotMap();
}
el("itemTooltip").addEventListener("click", handleItemAction);
el("itemTooltip").addEventListener("mouseenter", () => clearTimeout(tooltipHideTimer));
el("itemCompare").addEventListener("mouseenter", () => clearTimeout(tooltipHideTimer));
// The comparison's verdict button equips the item into the slot it was compared against.
el("itemCompare").addEventListener("click", event => {
    const button = event.target.closest("[data-compare-equip]");
    if (!button) return;
    const id = tooltipItemId;
    hideItemTooltip(true);
    equipItem(id, button.dataset.compareEquip)
});
el("itemTooltip").addEventListener("mouseleave", event => { if (!event.relatedTarget?.closest?.(`[data-item-tile="${tooltipItemId}"]`)) hideItemTooltip() });
// Inventory hover, clicks and drags work in the Inventory view and in the combat column the grid docks into.
const onInventory = (type, handler) => ["inventoryView", "journeyColumn"].forEach(id => el(id).addEventListener(type, handler));
["inventoryView", "journeyColumn"].forEach(id => watchItemHover(el(id)));
onInventory("click", event => {
    const bag = event.target.closest("[data-bag]");
    if (bag) return showBag(bag.dataset.bag);
    const mapTab = event.target.closest("[data-map-tab]");
    if (mapTab) {
        mapStashTab = Number(mapTab.dataset.mapTab) || mapTab.dataset.mapTab;
        return renderMapStash()
    }
    // Detailed Stats | Loot share the Inventory's left column.
    const side = event.target.closest("[data-inv-side]");
    if (side) return showInvSide(side.dataset.invSide)
    const lock = event.target.closest("[data-lock]");
    if (lock) toggleItemLock(Number(lock.dataset.lock))
});
function showInvSide(name) {
    const row = el("inventoryView").querySelector(".doll-row");
    row.querySelectorAll("[data-inv-side]").forEach(button => button.classList.toggle("active", button.dataset.invSide === name));
    row.dataset.side = name
}
// Offence, Defence and Resistances on the quick stats (Town hero, combat) open Detailed Stats, whose column pulses for 2s.
// A Treasure toast does the same for the Loot column's Treasures section (pulseSection).
function pulseSection(node) {
    node.classList.remove("ds-pulse");
    void node.offsetWidth; // restart the pulse on a second click
    node.classList.add("ds-pulse")
}
function openDetailedStats() {
    showTab("inventory");
    showInvSide("stats");
    pulseSection(el("inventoryView").querySelector(".stats-side"))
}
function openTreasureList() {
    showTab("inventory");
    showInvSide("loot");
    pulseSection(el("treasureList").closest(".loot-card"))
}
// Treasure toasts: right-click opens one of that Treasure while the toast is up, a click shows the Treasures section.
const treasureToast = event => event.target.closest?.('#toastStack .toast[data-key^="treasure|"]');
el("toastStack").addEventListener("click", event => { if (treasureToast(event)) openTreasureList() });
el("toastStack").addEventListener("contextmenu", event => {
    const toast = treasureToast(event);
    if (!toast) return;
    event.preventDefault();
    const key = toast.dataset.key.slice(9), had = player.treasures[key] || 0;
    openTreasure(key);
    if ((player.treasures[key] || 0) >= had) return; // nothing opened (no room in the Inventory)
    const count = Number(toast.dataset.count || 1) - 1;
    if (count < 1) return void toast.remove();
    toast.dataset.count = count;
    if (count > 1) toast.querySelector(".toast-count").textContent = `×${count}`;
    else toast.querySelector(".toast-count")?.remove()
});
document.addEventListener("click", event => { if (event.target.closest?.("[data-detailed-stats]")) openDetailedStats() });
document.addEventListener("animationend", event => { if (event.animationName === "ds-pulse") event.target.classList.remove("ds-pulse") });
// The card follows the pointer: it closes once the pointer is off the tile, the card and the
// comparison, even when the grid re-rendered under it (which skips mouseout).
let tooltipLeaving = false;
document.addEventListener("mousemove", event => {
    tooltipPointerMoved(event);
    if (el("itemTooltip").hidden) return void (tooltipLeaving = false);
    if (event.target.closest?.(".bag-actions")) return hideItemTooltip(true);
    const inside = event.target.closest?.(`#itemTooltip, #itemCompare, [data-item-tile="${tooltipItemId}"]`);
    if (inside) {
        if (tooltipLeaving) clearTimeout(tooltipHideTimer);
        tooltipLeaving = false
    } else if (!tooltipLeaving) {
        tooltipLeaving = true;
        hideItemTooltip()
    }
});
// Legendary cards: the foil sheen follows the pointer while it's over the card (once per frame), and settles when it leaves.
let foilFrame = 0, foilCard = null;
document.addEventListener("pointermove", event => {
    if (foilFrame) return;
    foilFrame = requestAnimationFrame(() => {
        foilFrame = 0;
        const card = event.target.closest?.(".item.legendary, .codex-relics li.legendary") || null;
        if (foilCard && foilCard !== card) {
            ["--foil-x", "--foil-y", "--foil-angle"].forEach(name => foilCard.style.removeProperty(name));
            foilCard.classList.remove("foil-active")
        }
        foilCard = card;
        if (!card) return;
        const box = card.getBoundingClientRect(),
            x = clamp((event.clientX - box.left) / box.width, 0, 1),
            y = clamp((event.clientY - box.top) / box.height, 0, 1);
        card.classList.add("foil-active");
        card.style.setProperty("--foil-x", `${Math.round(x * 100)}%`);
        card.style.setProperty("--foil-y", `${Math.round(y * 100)}%`);
        card.style.setProperty("--foil-angle", `${Math.round((x - .5) * 40)}deg`)
    })
});
// Double-click: equip / unequip gear, or put a map in the map device.
onInventory("dblclick", event => {
    if (event.target.closest("[data-lock]")) return;
    const tile = event.target.closest("[data-item-tile]"),
        item = tile && getItem(Number(tile.dataset.itemTile));
    if (!item) return;
    hideItemTooltip(true);
    if (isMapItem(item)) slotMap(item.id, true);
    else equipItem(item.id, "weapon")
});
document.addEventListener("keydown", event => { if (event.key === "Escape") hideItemTooltip(true) });

// Hold Alt for every item's extended stats: mod tiers, roll ranges and base values before local mods.
const setAltHeld = held => document.body.classList.toggle("alt-held", held);
["keydown", "keyup"].forEach(type => document.addEventListener(type, event => { if (event.key === "Alt") { event.preventDefault(); setAltHeld(type === "keydown") } }));
window.addEventListener("blur", () => setAltHeld(false));
// Shift over an item card opens its comparison at once (ui.js setShiftHeld).
["keydown", "keyup"].forEach(type => document.addEventListener(type, event => { if (event.key === "Shift" && !event.repeat) setShiftHeld(type === "keydown") }));
window.addEventListener("blur", () => setShiftHeld(false));
el("townExpedition").addEventListener("click", event => {
    const target = event.target, mapButton = target.closest("[data-world-map]"), zoom = target.closest("[data-world-zoom]"),
        begin = target.closest("[data-begin-zone]"), upgrade = target.closest("[data-upgrade]"), node = target.closest("[data-world-node]");
    if (mapButton) return setWorldMapOpen(mapButton.dataset.worldMap === "open");
    if (zoom) return setWorldView(zoom.dataset.worldZoom === "reset" ? { home: true } : { zoom: worldView.zoom * (zoom.dataset.worldZoom === "in" ? 1.3 : 1 / 1.3) });
    if (begin) return beginZone(begin.dataset.beginZone);
    if (target.closest("[data-train]")) return beginTraining(target.closest("[data-train]").dataset.train);
    if (target.closest("[data-fight-gate]")) return beginGateFight(target.closest("[data-fight-gate]").dataset.fightGate);
    if (upgrade) return buyUpgrade(upgrade.dataset.upgrade);
    if (target.closest("[data-open-bench]")) return openBench();
    if ((target.closest("[data-prestige]") || target.closest("[data-prestige-zoom]") || target.closest("[data-prestige-voc]")) && handlePrestigeClick(target)) return;
    if (target.closest("#seeWorldMapButton")) { prestigeOpen = false; return seeWorldMap() }
    if (target.closest("[data-world-card-close]")) { worldCard = null; return renderAll() }
    if (node && !worldDragged) {
        if (node.dataset.worldNode === "labyrinth") return pickExpeditionLabyrinth();
        if (node.dataset.worldNode === "yarged") return openCompany();
        worldCard = node.dataset.worldNode;
        return renderAll()
    }
    if (target.closest("[data-depths]")) return handleDepthsClick(event);
    if (event.target.closest("#openMapButton")) return openMap();
    if (event.target.closest("#resumeMapButton")) return beginCombat();
    if (event.target.closest("#abandonMapButton")) return abandonMap();
    const labMap = target.closest("[data-lab-map]"), labTierButton = target.closest("[data-lab-tier]"), labList = target.closest("[data-lab-list]");
    if (labMap) return pickLabMap(Number(labMap.dataset.labMap));
    const tomePick = target.closest("[data-tome-pick]"), tomeSlot = target.closest(".tome-slot.filled"), tomeCat = target.closest("[data-tome-cat]");
    if (tomeCat) { labTomeCat = tomeCat.dataset.tomeCat === labTomeCat ? null : tomeCat.dataset.tomeCat || null; return renderAll() }
    if (tomePick) return slotTome(tomePick.dataset.tomePick);
    if (tomeSlot) return unslotTome(Number(tomeSlot.dataset.tomeSlot));
    if (labTierButton) {
        const tier = Number(labTierButton.dataset.labTier);
        labTier = labTier === tier ? 0 : tier;
        return renderAll()
    }
    if (labList) { labListTab = labList.dataset.labList; return renderAll() }
    if (event.target.closest("#autoRunToggle") || event.target.closest("#tomeAutoFillToggle") || event.target.closest("#labHideHoard")) return;
    handleItemAction(event)
});
// The Maps and Tomes search tabs re-draw their list as you type (Esc clears them, in core.js).
el("townExpedition").addEventListener("input", event => {
    const id = event.target.id;
    if (id === "infiniteHoldSlider") return setInfiniteHold(event.target.value, false);
    if (id !== "labMapSearch" && id !== "labTomeSearch") return;
    if (id === "labMapSearch") labMapSearch = event.target.value; else labTomeSearch = event.target.value;
    event.target.closest(".lab-search").classList.toggle("has", Boolean(event.target.value.trim()));
    renderLabyrinth()
});
el("townExpedition").addEventListener("change", event => {
    if (event.target.id === "infiniteHoldSlider") return setInfiniteHold(event.target.value);
    if (event.target.id === "labHideHoard") {
        labHideHoard = event.target.checked;
        return renderAll()
    }
    if (event.target.id === "tomeAutoFillToggle") {
        if (event.target.checked || !player.mapRun) player.tomeAutoFill = event.target.checked;
        return renderAll()
    }
    if (event.target.id !== "autoRunToggle") return;
    if (autoRunLockedByBoss()) return renderAll();
    player.autoRunMaps = event.target.checked;
    renderAll()
});
el("treasureList").addEventListener("contextmenu", event => {
    const tile = event.target.closest("[data-treasure]");
    if (!tile) return;
    event.preventDefault();
    if (event.shiftKey) openAllTreasures(tile.dataset.treasure);
    else openTreasure(tile.dataset.treasure)
});
const setLootFilterOpen = open => { el("lootFilterList").hidden = !open; el("lootFilterButton").setAttribute("aria-expanded", open) };
el("lootFilterButton").addEventListener("click", () => setLootFilterOpen(el("lootFilterList").hidden));
el("lootFilterList").addEventListener("click", event => {
    const pick = event.target.closest("[data-loot-filter]");
    setLootFilterOpen(false);
    if (pick) { player.lootFilter = pick.dataset.lootFilter; renderAll() }
});
document.addEventListener("click", event => { if (!event.target.closest(".loot-filter-menu")) setLootFilterOpen(false) });
document.addEventListener("click", event => { if (auraPickerOpen && !event.target.closest("[data-aura-slot], .aura-window")) setAuraPickerOpen(false) });
document.addEventListener("keydown", event => { if (event.key === "Escape" && auraPickerOpen) setAuraPickerOpen(false) });
el("customFilterButton").addEventListener("click", openCustomFilter);
el("identifyAllButton").addEventListener("click", identifyAll);
el("zoneUnlockYes").addEventListener("click", () => answerZoneUnlock(true));
el("zoneUnlockNo").addEventListener("click", () => answerZoneUnlock(false));
el("sellUnidentifiedButton").addEventListener("click", () => { if (confirmTwice("sellUnidentified")) sellAllUnidentified() });
el("sellNormalButton").addEventListener("click", () => { if (confirmTwice("sellNormal")) sellItems(sellablePackItems("Normal")) });
el("sellMagicButton").addEventListener("click", () => { if (confirmTwice("sellMagic")) sellItems(sellablePackItems("Magic")) });
el("sellAllButton").addEventListener("click", () => { if (confirmTwice("sellAll")) sellItems(sellablePackItems()) });
[["sellMapNormalButton", "sellMapNormal", "Normal"], ["sellMapMagicButton", "sellMapMagic", "Magic"], ["sellMapRareButton", "sellMapRare", "Rare"], ["sellMapKeysButton", "sellMapKeys", "key"]].forEach(([id, key, kind]) =>
    el(id).addEventListener("click", () => { if (confirmTwice(key)) sellItems(sellableMaps(kind)) }));
el("closeFilterButton").addEventListener("click", () => closeCustomFilter());
el("saveFilterButton").addEventListener("click", saveCustomFilter);
el("resetFilterButton").addEventListener("click", resetCustomFilter);
el("exportFilterButton").addEventListener("click", exportCustomFilter);
el("importFilterButton").addEventListener("click", () => el("importFilterInput").click());
el("importFilterInput").addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) file.text().then(importCustomFilter, () => setFilterStatus("That file couldn't be read.", true))
});
el("customFilterModal").addEventListener("change", event => {
    if (event.target.matches("[data-filter-profile]")) return filterProfilePick = event.target.value;
    const path = event.target.dataset.filterPath;
    if (!path) return;
    setFilterValue(JSON.parse(path), event.target.type === "checkbox" ? event.target.checked : Number(event.target.value));
    renderCustomFilter()
});
el("customFilterModal").addEventListener("click", event => {
    if (event.target === el("customFilterModal")) return closeCustomFilter();
    const drop = event.target.closest("[data-filter-drop]");
    if (drop) { const key = drop.dataset.filterDrop; filterOpen.has(key) ? filterOpen.delete(key) : filterOpen.add(key); return renderCustomFilter() }
    if (event.target.closest("[data-filter-profile-save]")) return saveFilterProfile();
    if (event.target.closest("[data-filter-profile-load]")) return loadFilterProfile();
    if (event.target.closest("[data-filter-profile-delete]")) return deleteFilterProfile();
});
document.addEventListener("keydown", event => { if (event.key === "Escape" && !el("customFilterModal").hidden) closeCustomFilter() });
el("closeBenchButton").addEventListener("click", closeBench);
el("benchModal").addEventListener("click", event => {
    if (event.target === el("benchModal")) return closeBench();
    if (event.target.closest(".craft-rail [data-action]")) return handleItemAction(event); // the Mote rail beside the pinned item
    if (event.target.closest(".bw-motes [data-action]")) return benchLocked() ? undefined : benchWatch(() => handleItemAction(event)); // the Worktable's Mote row
    const tab = event.target.closest("[data-bench-tab]");
    if (tab) { benchTab = tab.dataset.benchTab; return renderBench() }
    const pick = event.target.closest("[data-bench-pick]");
    if (pick) { hideItemTooltip(true); benchItemId = Number(pick.dataset.benchPick); benchFracturePick = benchRemoveMode = benchAtanFocus = false; benchResult = ""; benchChanged = null; benchSelect = ""; benchOpenGroups.clear(); return renderBench() }
    if (event.target.closest("[data-bench-back]")) { if (benchAtanFocus) benchAtanFocus = false; else { benchItemId = null; benchFracturePick = benchRemoveMode = false } return renderBench() }
    // Atan's Slot: click its line to work on it alone; its own sidebar (renderAtanBench).
    if (event.target.closest("[data-atan-focus]")) { benchAtanFocus = true; benchFracturePick = benchRemoveMode = false; return renderBench() }
    if (event.target.closest("[data-atan-back]")) { benchAtanFocus = false; return renderBench() }
    const atanSide = event.target.closest("[data-atan-side]");
    if (atanSide) return atanSide.disabled ? undefined : setAtanSide(benchItemId, atanSide.dataset.atanSide);
    const atanTabButton = event.target.closest("[data-atan-tab]");
    if (atanTabButton) { if (!atanTabButton.disabled) { atanTab = atanTabButton.dataset.atanTab; renderBench() } return }
    const atanButton = event.target.closest("[data-atan]");
    if (atanButton) {
        if (atanButton.disabled || benchLocked() || (atanButton.dataset.benchConfirm && !confirmTwice(`bench:${benchItemId}:${atanButton.dataset.benchConfirm}`))) return;
        const { atan: act, key } = atanButton.dataset;
        return benchWatch(() => {
            if (act === "craft") atanCraft(benchItemId, key, atanButton.dataset.tier || benchTier);
            if (act === "roll") atanRoll(benchItemId, key);
            if (act === "mote") atanMote(benchItemId, key);
            if (act === "void") atanVoid(benchItemId)
        })
    }
    const drop = event.target.closest("[data-bench-drop]");
    if (drop) { if (!drop.disabled) { benchDrop = drop.dataset.benchDrop; benchSelect = "" } return renderBench() }
    const group = event.target.closest("[data-bench-group]");
    if (group) { const name = group.dataset.benchGroup; benchOpenGroups.has(name) ? benchOpenGroups.delete(name) : benchOpenGroups.add(name); return renderBench() }
    const select = event.target.closest("[data-bench-select]");
    if (select) {
        if (select.disabled) return renderBench();
        const pick = select.dataset.benchSelect, now = performance.now(), again = benchSelect === pick && now - benchLastPick < 450;
        benchSelect = pick; benchLastPick = again ? 0 : now; renderBench();
        if (again) document.querySelector("#benchModal .bw-apply-btn")?.click();
        return
    }
    if (event.target.closest("[data-bench-fracture-pick]")) { benchFracturePick = !benchFracturePick; benchRemoveMode = false; return renderBench() }
    if (event.target.closest("[data-bench-remove-mode]")) { benchRemoveMode = !benchRemoveMode; benchFracturePick = false; return renderBench() }
    const weavePick = event.target.closest("[data-weave-pick]");
    if (weavePick) { const [slot, id] = weavePick.dataset.weavePick.split(":").map(Number); weaveIds[slot] = id; weaveSim = weaveResult = null; return renderBench() }
    const weaveClear = event.target.closest("[data-weave-clear]");
    if (weaveClear) { weaveIds[Number(weaveClear.dataset.weaveClear)] = null; weaveWanted.clear(); weaveSim = weaveResult = null; return renderBench() }
    const weaveMod = event.target.closest("[data-weave-mod]");
    if (weaveMod) { const key = weaveMod.dataset.weaveMod; weaveWanted.has(key) ? weaveWanted.delete(key) : weaveWanted.add(key); weaveSim = null; return renderBench() }
    if (event.target.closest("[data-weave-breakdown]")) { weaveBreakdown = !weaveBreakdown; return renderBench() }
    if (event.target.closest("[data-weave-sim]")) return testInterweave();
    const tier = event.target.closest("[data-bench-tier]");
    if (tier) { benchTier = tier.dataset.benchTier; return renderBench() }
    const button = event.target.closest("[data-bench]");
    if (!button || button.disabled || benchLocked() || (button.dataset.benchConfirm && !confirmTwice(`bench:${benchItemId}:${button.dataset.benchConfirm}`))) return;
    const { bench: action, key, index, target, partner } = button.dataset;
    if (action === "interweave") return commitInterweave(Number(button.dataset.first), Number(partner));
    benchWatch(() => {
        if (action === "craft") benchCraftMod(benchItemId, key, button.dataset.tier || benchTier);
        if (action === "remove") { benchRemoveMode = false; benchRemoveMod(benchItemId, Number(index)) }
        if (action === "target") benchTargetReroll(benchItemId, target);
        if (action === "fracture-random") benchFracture(benchItemId);
        if (action === "temper") benchTemper(benchItemId);
        if (action === "abyssal") benchAbyssal(benchItemId);
        if (action === "fracture-chosen") { benchFracturePick = false; benchFracture(benchItemId, Number(index)) }
        if (action === "enchant") benchEnchant(benchItemId);
        if (action === "augment") benchAugment(benchItemId, key);
        if (action === "infuse") benchInfuse(benchItemId, key, button.dataset.choice || "");
        if (action === "special") benchCraftSpecial(benchItemId, key, button.dataset.choice || "")
    })
});
// The header's mod search re-draws the window as you type (a regex, or plain text when it doesn't parse).
el("benchSearch").addEventListener("input", event => { benchSearch = event.target.value; renderBench() });
// Prep: hovering an Inventory item shows its card, and its comparison as in the Inventory.
watchItemHover(el("benchWork"), node => node?.closest?.(".bw-inv .bench-tile:not(.blocked) [data-item-tile]"));
document.addEventListener("keydown", event => { if (event.key === "Escape" && !el("benchModal").hidden) closeBench() });
// Esc on the Prestige board: Minimize first if maximized, then back to the Map Device (not while a window is open).
document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !prestigeOpen || document.querySelector(".modal:not([hidden])") || event.target.closest?.("input, textarea")) return;
    if (prestigeMax) prestigeMax = false; else prestigeOpen = false;
    renderAll()
});
// On the Prestige board, Enter applies its pending changes and Backspace twice discards them (not while typing).
document.addEventListener("keydown", event => {
    if (!["Enter", "Backspace"].includes(event.key) || !prestigeOpen || event.repeat || event.ctrlKey || event.metaKey || event.altKey
        || event.target.closest?.("input, textarea, select, [contenteditable]") || document.querySelector(".modal:not([hidden])") || !prestigeDraftChanges()) return;
    event.preventDefault();
    if (event.key === "Enter") prestigeApply();
    else if (confirmTwice("prestige-discard")) prestigeDiscard()
});
el("closeHoardButton").addEventListener("click", closeHoard);
el("hoardModal").addEventListener("click", event => {
    if (event.target === el("hoardModal")) return closeHoard();
    const tabButton = event.target.closest("[data-hoard-tab], [data-chest-tier], [data-chest-slot]"),
        result = event.target.closest("[data-chest-result]");
    if (tabButton) {
        const { hoardTab, chestTier, chestSlot } = tabButton.dataset;
        if (hoardTab) chestTab = hoardTab;
        if (chestTier) chestMapTier = chestTier === "unique" || chestTier === "mindscape" ? chestTier : Number(chestTier);
        if (chestSlot) chestUniqueSlot = chestSlot;
        chestFoundId = null;
        refreshWarband();
        hideItemTooltip(true);
        return renderHoard()
    }
    if (result) return chestJump(chestMatches(warbandState())[Number(result.dataset.chestResult)]);
    const buy = event.target.closest("[data-chest-buy]");
    if (buy) return buyChestTab(buy.dataset.chestBuy === "map");
    // Tomes and Treasures: click moves one, Shift-click all of that kind.
    const count = event.target.closest("[data-chest-take], [data-chest-store]");
    if (count) {
        const [kind, key] = (count.dataset.chestTake || count.dataset.chestStore).split(":");
        return moveChestCount(kind, key, Boolean(count.dataset.chestStore), !event.shiftKey)
    }
    // Items: a click picks one up, Ctrl-click moves it across (js/held-item.js).
});
// The Roamer: click a Unique twice to take it, or Ignore Selection twice. Only those two close the window.
el("roamerModal").addEventListener("click", event => {
    if (event.target.closest("#ignoreRoamerButton")) return roamerPick("ignore");
    const tile = event.target.closest("[data-roamer-pick]");
    if (tile) roamerPick(Number(tile.dataset.roamerPick))
});
watchItemHover(el("roamerModal"));
watchItemHover(el("fullInventoryModal"));
watchItemHover(el("hoardModal"));
document.addEventListener("keydown", event => { if (event.key === "Escape" && !el("hoardModal").hidden) closeHoard() });
// Search the whole War Chest: the list under the box jumps to a match (Enter takes the first).
el("chestGoldButton").addEventListener("click", setChestGold);
el("chestGoldInput").addEventListener("keydown", event => { if (event.key === "Enter") setChestGold() });
el("chestSearch").addEventListener("input", event => { chestQuery = event.target.value; chestFoundId = null; renderHoard() });
el("chestSearch").addEventListener("focus", renderHoard);
el("chestSearch").addEventListener("blur", () => setTimeout(() => { el("chestResults").hidden = true }, 150));
el("chestSearch").addEventListener("keydown", event => {
    if (event.key === "Enter") { const first = chestMatches(warbandState())[0]; if (first) chestJump(first) }
    if (event.key === "Escape" && chestQuery) { event.stopPropagation(); event.target.value = chestQuery = ""; renderHoard() }
});
// Mote Merchant: the ×1 / ×10 / ×100 toggle, then Buy or Mutate that many.
el("merchantModal").addEventListener("click", event => {
    const qty = event.target.closest("[data-merchant-qty]"), buy = event.target.closest("[data-buy-orb]"), mutate = event.target.closest("[data-mutate-mote]");
    if (qty) { merchantQty = Number(qty.dataset.merchantQty); return renderMerchant() }
    const chero = event.target.closest("[data-buy-chero]");
    if (chero) return buyChero(chero.dataset.buyChero);
    const type = buy?.dataset.buyOrb || mutate?.dataset.mutateMote;
    if (!type) return;
    const held = player.currencies[type], gold = player.gold;
    merchantNote = "";
    if (buy) buyOrb(type, merchantQty); else mutateMote(type, merchantQty);
    const got = player.currencies[type] - held, name = `${got} ${currencyNames[type]}${got === 1 ? "" : "s"}`;
    if (got) merchantNote = buy ? `Bought <b>${name}</b> for ${goldIcon()}${(gold - player.gold).toLocaleString()}.` : `Made <b>${name}</b>.`;
    renderMerchant()
});
// Vendor and Break Down: Purchase (two clicks for Uniques or over a tenth of your gold), Refresh Stock, the Break Down
// toggle, picks, the bulk picks and the one Break Down button.
el("vendorModal").addEventListener("click", event => {
    const buy = event.target.closest("[data-vendor-buy]"), pick = event.target.closest("[data-breakdown-pick]"), bulk = event.target.closest("[data-breakdown-bulk]");
    if (buy) {
        const id = Number(buy.dataset.vendorBuy), offer = player.vendor.stock.find(entry => entry.item.id === id);
        if (!offer || (vendorNeedsConfirm(offer) && !confirmTwice(`buy:${id}`))) return;
        hideItemTooltip(true);
        vendorNote = "";
        buyVendorItem(id);
        if (!player.vendor.stock.includes(offer)) vendorNote = `Bought <b class="rarity-${offer.item.rarity.toLowerCase()}">${escapeHtml(offer.item.name)}</b>. It is in your Inventory.`;
        return renderVendor()
    }
    if (event.target.closest("#vendorRefreshButton")) {
        if (!confirmTwice("vendorRefresh")) return;
        hideItemTooltip(true);
        buyVendorRefresh();
        vendorNote = "Rajan restocks.";
        return renderVendor()
    }
    if (event.target.closest("#vendorBreakToggle, #closeBreakdownButton")) {
        breakdownOpen = !breakdownOpen && !event.target.closest("#closeBreakdownButton");
        hideItemTooltip(true);
        return renderVendor()
    }
    if (bulk) { breakdownBulk(bulk.dataset.breakdownBulk); return renderBreakdown() }
    if (pick && !event.shiftKey) return breakdownMark(Number(pick.dataset.breakdownPick));
    if (event.target.closest("#breakdownCommit")) commitBreakdown()
});
// Shift-drag across the Break Down grid picks (or, starting on a picked item, unpicks) every item it passes.
el("vendorModal").addEventListener("pointerdown", event => {
    const pick = event.target.closest("[data-breakdown-pick]");
    if (!pick || !event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const id = Number(pick.dataset.breakdownPick);
    breakdownSweep = !breakdownPicks.has(id);
    breakdownMark(id, breakdownSweep)
});
el("vendorModal").addEventListener("pointerover", event => {
    if (breakdownSweep === null) return;
    if (!(event.buttons & 1)) { breakdownSweep = null; return }
    const pick = event.target.closest("[data-breakdown-pick]");
    if (pick) breakdownMark(Number(pick.dataset.breakdownPick), breakdownSweep)
});
window.addEventListener("pointerup", () => { breakdownSweep = null });
// Hovering a stock slot or a Break Down item shows its card (beside the window, see showItemTooltip).
// The Purchase plate sits over the slot's tile, so the whole slot (and the Unique's plinth) counts as the tile.
const vendorTileAt = node => node?.closest?.("[data-item-tile]") || node?.closest?.("#vendorModal :is(.vd-slot, .vd-show)")?.querySelector("[data-item-tile]");
watchItemHover(el("vendorModal"), vendorTileAt);
// A Rare or better incoming item takes two clicks to throw away.
el("discardIncomingButton").addEventListener("click", () => {
    const incoming = lootQueue[0];
    if (!incoming) return;
    if (!["Normal", "Magic"].includes(incoming.rarity) && !confirmTwice("discard:incoming")) {
        updateLootModal();
        setTimeout(updateLootModal, 2600);
        return
    }
    lootQueue.shift();
    updateLootModal();
    renderAll()
});
el("fullInventoryList").addEventListener("click", event => {
    const tile = event.target.closest("[data-discard-existing]");
    if (!tile || !lootQueue.length) return;
    const id = Number(tile.dataset.discardExisting),
        discarded = getItem(id);
    if (!discarded || discarded.locked || equippedSlotForItem(discarded)) return;
    if (!confirmTwice(`discard:${id}`)) {
        // renderAll leaves this window alone, so draw the armed tile now and again when the arm runs out.
        updateLootModal();
        setTimeout(updateLootModal, 2600);
        return
    }
    hideItemTooltip();
    const incoming = lootQueue.shift();
    player.inventory = player.inventory.filter(item => item.id !== id);
    invalidateStats();
    player.inventory.push(incoming);
    updateLootModal();
    normalizeVitals();
    renderAll()
});
el("closeGlobalStatsButton").addEventListener("click", () => el("globalStatsPanel").hidden = true);
el("globalStatsButton").addEventListener("click", () => {
    const panel = el("globalStatsPanel");
    panel.hidden = !panel.hidden;
    el("globalStatsButton").classList.toggle("active", !panel.hidden);
    if (player) renderGlobalStats()
});
// The mode is set by New Game (on Enter Tarefall) or by loading a character, never during play.
el("menuNewGameButton").addEventListener("click", ngOpen);
el("menuLoadGameButton").addEventListener("click", openSaveLoadModal);
el("menuTutorialsButton").addEventListener("click", () => showTutorials());
el("tutorialsButton").addEventListener("click", () => showTutorials(true));
document.querySelectorAll("[data-main-menu]").forEach(button => button.addEventListener("click", () => showStartPanel()));
el("saveButton").addEventListener("click", saveGame);
// Autosave: anything the player does (seen before any handler can stop it), then saved once the handlers are done.
["click", "change"].forEach(type => window.addEventListener(type, requestAutosave, true));
window.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") requestAutosave() }, true);
document.addEventListener("visibilitychange", () => { if (document.hidden && player) flushAutosave() });
window.addEventListener("pagehide", () => { if (player) flushAutosave() });
window.addEventListener("storage", onSaveChangedElsewhere);
// Ask the browser to keep this site's storage (saves) out of automatic eviction when disk runs low. Harmless if refused or unsupported.
navigator.storage?.persist?.().catch(() => {});
el("backupReminderButton").addEventListener("click", exportBackup);
renderBackupReminder();
el("loadButton").addEventListener("click", openSaveLoadModal);
el("closeSaveLoadButton").addEventListener("click", closeSaveLoadModal);
el("exportBackupButton").addEventListener("click", exportBackup);
el("importBackupButton").addEventListener("click", () => el("importBackupInput").click());
el("importBackupInput").addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) file.text().then(importBackup, () => setBackupStatus("That file couldn't be read.", true))
});
const setSaveModeOpen = open => { el("saveModeList").hidden = !open; el("saveModeButton").setAttribute("aria-expanded", open) };
el("saveModeButton").addEventListener("click", () => setSaveModeOpen(el("saveModeList").hidden));
el("saveModeList").addEventListener("click", event => {
    const pick = event.target.closest("[data-save-mode-pick]");
    if (pick) { saveModeFilter = pick.dataset.saveModePick; renderSaveLoadList() }
    setSaveModeOpen(false)
});
document.addEventListener("click", event => { if (!event.target.closest(".save-mode-menu")) setSaveModeOpen(false) });
el("saveLoadList").addEventListener("click", event => {
    const loadButton = event.target.closest("[data-save-load]"),
        deleteButton = event.target.closest("[data-save-delete]");
    if (loadButton) loadGameFromStorage(loadButton.dataset.saveLoad, loadButton.dataset.saveMode);
    if (!deleteButton) return;
    const { saveDelete: id, saveMode: mode } = deleteButton.dataset,
        label = listSavedGames(mode).find(record => record.saveId === id)?.label || "this character";
    confirmPopup({ title: `Delete ${label}?`, text: "This action is permanent, and will delete your inventory, and anything equipped.\nType DELETE to confirm.", ok: "Delete", danger: true, type: "DELETE" })
        .then(yes => { if (yes) { deleteSave(id, mode); renderSaveLoadList() } })
});
el("gameVersion").textContent = GAME_VERSION;
el("aboutVersion").textContent = GAME_VERSION;
wireCompanyEvents();
wireCodexEvents();

// Runic Supports: a row of the paperdoll rune table opens its window (pick or reroll), its ↻ respecs that slot.
el("paperdoll").addEventListener("click", event => {
    // Aura socket: click to open the Auras window; pick an aura there to hold it (Release Aura holds none), ✕ or the veil closes it.
    const auraPick = event.target.closest("[data-aura-pick]");
    if (auraPick) { if (!auraPick.classList.contains("blocked") && !auraPick.disabled) { auraPickerOpen = false; setAura(auraPick.dataset.auraPick || null, auraPickerSlot) } return }
    if (event.target.closest("[data-aura-close]")) return setAuraPickerOpen(false);
    const auraSocket = event.target.closest("[data-aura-slot]");
    if (auraSocket) {
        const slot = Number(auraSocket.dataset.auraSlot) || 0;
        return setAuraPickerOpen(!(auraPickerOpen && auraPickerSlot === slot), slot)
    }
    if (event.target.closest(".aura-window")) return;
    const respec = event.target.closest("[data-rune-respec-slot]"), row = event.target.closest("[data-rune-slot]");
    if (respec) { if (!respec.disabled && confirmTwice(`rune:${respec.dataset.runeRespecSlot}`)) respecRune(Number(respec.dataset.runeRespecSlot)); return }
    if (row && runeSlotOpen(Number(row.dataset.runeSlot))) return openRuneWindow(Number(row.dataset.runeSlot));
    if (event.target.closest("[data-rune-collection]")) openRuneWindow(null, true)
});
el("runeModal").addEventListener("click", event => {
    if (event.target === el("runeModal")) return closeRuneWindow();
    const pick = event.target.closest("[data-rune-pick]"),
        reroll = event.target.closest("[data-rune-reroll]");
    const view = event.target.closest("[data-rune-view]");
    if (view) { runeWindow.view = view.dataset.runeView; renderRuneWindow(); return }
    if (pick) { pickRune(Number(pick.dataset.runePickSlot), pick.dataset.runePick); closeRuneWindow() }
    if (reroll && confirmTwice(`rune-reroll:${reroll.dataset.runeReroll}`)) rerollRune(Number(reroll.dataset.runeReroll))
});
el("closeRuneButton").addEventListener("click", closeRuneWindow);
el("runeModal").addEventListener("input", event => {
    if (event.target.id !== "runeSearch") return;
    runeWindow.search = event.target.value;
    filterRuneChoices()
});
// Raise Army: Minion Management (type, element, army size) and its See stats window.
el("minionPanel").addEventListener("click", event => {
    if (event.target.closest("[data-army-fold]")) return toggleMinionPanel();
    const type = event.target.closest("[data-army-type]"),
        element = event.target.closest("[data-army-element]"),
        step = event.target.closest("[data-army-count]");
    if (type) setArmyType(type.dataset.armyType);
    if (element) setArmyElement(element.dataset.armyElement);
    if (step) changeArmyCount(Number(step.dataset.armyCount));
    if (event.target.closest("[data-army-stats]")) openArmyStats()
});
el("armyModal").addEventListener("click", event => { if (event.target === el("armyModal")) closeArmyStats() });
el("closeArmyButton").addEventListener("click", closeArmyStats);
document.addEventListener("keydown", event => { if (event.key === "Escape" && !el("armyModal").hidden) closeArmyStats() });
document.addEventListener("keydown", event => { if (event.key === "Escape" && !el("runeModal").hidden) closeRuneWindow() });

// ----- One styled tooltip for every [data-tip] (2026-11-17) -----
// [data-tip-html] holds a hover card's markup instead (Town Upgrades): it shows as a small item-style card.
// It looks up what is under the pointer on each move, so it works on disabled buttons and on things that are
// rebuilt every second (buff timers), and it re-reads the text while open. Hidden while a button is held (drags).
const uiTip = { x: -1, y: -1, timer: 0, frame: 0, down: false },
    TIP_DELAYS = { instant: 0, short: 150, long: 600 }; // Settings > Tooltip delay, ms
function uiTipElement() {
    let tip = document.getElementById("uiTip");
    if (!tip) {
        tip = document.createElement("div");
        tip.id = "uiTip";
        tip.className = "web-tip ui-tip";
        tip.hidden = true;
        tip.setAttribute("role", "tooltip");
        document.body.appendChild(tip)
    }
    return tip
}
function uiTipSource() {
    if (uiTip.down || uiTip.x < 0) return null;
    const node = document.elementFromPoint(uiTip.x, uiTip.y)?.closest?.("[data-tip], [data-tip-html]");
    return node && (node.dataset.tip || node.dataset.tipHtml) ? node : null
}
function uiTipText() { const node = uiTipSource(); return node ? node.dataset.tip || node.dataset.tipHtml : "" }
function hideUiTip() { clearTimeout(uiTip.timer); uiTip.timer = 0; uiTipElement().hidden = true }
function refreshUiTip() {
    const tip = uiTipElement(), text = uiTipText();
    if (!text) return hideUiTip();
    if (tip.hidden) {
        if (!uiTip.timer) uiTip.timer = setTimeout(() => { uiTip.timer = 0; if (uiTipText()) { tip.hidden = false; refreshUiTip() } }, TIP_DELAYS[setting("tipDelay")] ?? 150);
        return
    }
    const html = !uiTipSource()?.dataset.tip;
    if (tip.dataset.text !== text) { tip.dataset.text = text; tip.classList.toggle("ui-tip-card", html); if (html) tip.innerHTML = text; else tip.textContent = text }
    const x = uiTip.x / uiZoom, y = uiTip.y / uiZoom,
        width = tip.offsetWidth, height = tip.offsetHeight;
    tip.style.left = `${clamp(x + 12, 8, viewW() - width - 8)}px`;
    tip.style.top = `${Math.max(8, y + 20 + height > viewH() - 8 ? y - 12 - height : y + 20)}px`
}
document.addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    uiTip.x = event.clientX; uiTip.y = event.clientY;
    if (!uiTip.frame) uiTip.frame = requestAnimationFrame(() => { uiTip.frame = 0; refreshUiTip() })
}, { passive: true });
document.addEventListener("pointerdown", () => { uiTip.down = true; hideUiTip() }, true);
document.addEventListener("pointerup", () => { uiTip.down = false }, true);
document.addEventListener("pointerleave", () => { uiTip.x = -1; hideUiTip() });
window.addEventListener("blur", () => { uiTip.x = -1; hideUiTip() });
setInterval(() => { if (!uiTipElement().hidden) refreshUiTip() }, 300);

// Page-state classes for CSS (pg-*), in place of :has() rules high up the page: those made every DOM change restyle
// the whole page. Kept in step by a MutationObserver, and synced at once where a view or the Labyrinth switches.
function syncPageState() {
    const shown = id => { const node = el(id); return Boolean(node) && !node.hasAttribute("hidden") },
        body = document.body, shell = document.querySelector(".shell"), grid = document.querySelector(".town-grid"),
        runes = el("skillRunes"), hasRunes = Boolean(runes) && [...runes.childNodes].some(node => node.nodeType === 1 || node.nodeType === 3);
    body.classList.toggle("pg-game", shown("game"));
    body.classList.toggle("pg-modal", Boolean(document.querySelector(".modal:not([hidden])")));
    body.classList.toggle("pg-codex", shown("codexModal"));
    body.classList.toggle("pg-bench", shown("benchModal"));
    body.classList.toggle("pg-vendor", shown("vendorModal"));
    body.classList.toggle("pg-merchant", shown("merchantModal"));
    if (shell) {
        shell.classList.toggle("pg-town", shown("townView") && Boolean(el("townView").querySelector(".expedition-tile")));
        shell.classList.toggle("pg-combat", shown("combatView"));
        shell.classList.toggle("pg-bgmax", Boolean(el("combatView")?.classList.contains("bg-max")));
        shell.classList.toggle("pg-inventory", shown("inventoryView"))
    }
    grid?.classList.toggle("pg-lab", Boolean(grid.querySelector(".lab-shown")));
    document.querySelectorAll(".exile-column, .skill-box").forEach(node => node.classList.toggle("pg-runes", hasRunes && node.contains(runes)))
}
new MutationObserver(syncPageState).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class"] });
syncPageState();

// No browser right-click menu over the game. Bubble phase on document, so in-game right-click handlers run first;
// typed fields keep the native menu for paste.
document.addEventListener("contextmenu", event => {
    if (!event.target.closest?.("input, textarea, [contenteditable]")) event.preventDefault()
});
