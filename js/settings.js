// ----- Settings (Options > Settings, F1) -----
// Every setting lives in one store in this browser ("gravewake-settings"), shared by all its characters.
// SETTINGS describes each one; the window is built from it, so a new setting is one entry here plus a
// setting(key) read wherever it applies. onSetting(fn) hears every change as fn(key, value), for code that must redraw.
// A setting holds a checkbox (def true/false), a stepped value (steps), a choice (choices) or a slider (range).
const SETTINGS_KEY = "gravewake-settings",
    SETTINGS_SECTIONS = ["General", "Interface", "Battleground", "Hotkeys"],
    pctLabel = v => `${Math.round(v * 100)}%`;
const SETTINGS = {
    autoResume: { section: "General", label: "Auto-Resume Combat", def: false, tip: "After a death, head back to the same zone or map from Tarefall.\nNever in Hardcore, never once a map is lost." },
    rememberSpeed: { section: "General", label: "Remember game speed", def: true, tip: "Start each session at the speed you left." },
    uiScale: { section: "General", label: "UI scale", def: 1, steps: [.9, .95, 1, 1.05, 1.1, 1.15, 1.2, 1.25], format: pctLabel, tip: "Scale the whole game." },
    tipDelay: { section: "General", label: "Tooltip delay", def: "short", choices: { instant: "Instant", short: "Short", long: "Long" }, tip: "How long to hover before a tip shows.\nItem cards always show at once." },
    reduceMotion: { section: "Interface", label: "Reduce motion", def: () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, tip: "No lunges, leaps, sloshing or pulsing anywhere.\nStarts on if your system asks for less motion." },
    hideResLife: { section: "Interface", label: "Hide reserved Life", def: false, tip: "The Life globe fills to the Life you can use.\nAlso on the globe's menu." },
    hideResMana: { section: "Interface", label: "Hide reserved Mana", def: false, tip: "The Mana globe fills to the Mana you can use.\nAlso on the globe's menu." },
    levelUpBanner: { section: "Interface", label: "Level-up banner", def: true, tip: "Show Level Up! when you gain a level." },
    reduceEffects: { section: "Battleground", label: "Reduce effects", def: false, tip: "No particles, trails or charge orbs.\nNumbers and ailment colours stay." },
    screenShake: { section: "Battleground", label: "Screen shake", def: 1, range: [0, 1, .05], format: pctLabel, tip: "How hard the stage jolts when big hits land." },
    damageNumbers: { section: "Battleground", label: "Damage numbers", def: "all", choices: { all: "All", big: "Big hits", off: "Off" }, tip: "Big hits: critical strikes only." },
    barks: { section: "Battleground", label: "Barks", def: true, tip: "Your Survivor and monsters speak in combat." },
    uncapped: { section: "Battleground", label: "Uncapped frame rate", def: false, tip: "Draw every frame your screen can show, instead of at most 60 a second." },
    showFps: { section: "Battleground", label: "Show FPS", def: false, tip: "Frames per second and the time each frame takes, in the corner of the stage." },
    bgOff: { section: "Battleground", label: "Turn off the Battleground", def: false, tip: "Show the pack as bars instead of the Battleground." }
};
// Hotkeys, by KeyboardEvent.code so they hold on any keyboard layout. A key already in use swaps with the action that had it.
const HOTKEYS = {
    inventory: { label: "Inventory", def: "KeyI" },
    passives: { label: "Passives", def: "KeyP" },
    warChest: { label: "War Chest", def: "KeyH" },
    options: { label: "Options", def: "Backquote" },
    settings: { label: "Settings", def: "F1" },
    map: { label: "Expedition Map", def: "KeyM" },
    vendor: { label: "Vendor", def: "KeyV" },
    bench: { label: "Crafting Bench", def: "KeyG" },
    merchant: { label: "Mote Merchant", def: "KeyB" },
    character: { label: "Character Panel", def: "KeyC" },
    prestige: { label: "Prestige", def: "KeyT" }
};
// Keys a hotkey may take: letters, digits, punctuation and F1-F10 except F5 (reload). Esc cancels a rebind.
const HOTKEY_CODES = /^(Key[A-Z]|Digit\d|Numpad\d|F([1-46-9]|10)|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/,
    KEY_NAMES = { Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/" };

let settingsStore = {}, settingsBinding = null;
const settingsListeners = [];
try { settingsStore = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || migrateSettings() } catch { settingsStore = {} }

// First run: carry over the Battleground's old checkboxes and Auto-Resume Combat, then drop the old keys.
function migrateSettings() {
    const store = {}, old = JSON.parse(localStorage.getItem("gravewake-battleground")) || {};
    [["motion", "reduceMotion"], ["effects", "reduceEffects"], ["uncapped", "uncapped"], ["fps", "showFps"], ["off", "bgOff"]].forEach(([from, to]) => { if (old[from]) store[to] = true });
    if (old.noShake) store.screenShake = 0;
    if (localStorage.getItem("gravewake-auto-resume") === "1") store.autoResume = true;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(store));
    ["motion", "noShake", "effects", "uncapped", "fps", "off"].forEach(key => delete old[key]);
    localStorage.setItem("gravewake-battleground", JSON.stringify(old)); // keeps Minimize / Maximize
    localStorage.removeItem("gravewake-auto-resume");
    return store
}

function setting(key) {
    if (key in settingsStore) return settingsStore[key];
    const def = SETTINGS[key]?.def;
    return typeof def === "function" ? def() : def
}
function setSetting(key, value) {
    settingsStore[key] = value;
    saveSettings();
    settingsListeners.forEach(fn => fn(key, value));
    renderSettings()
}
const onSetting = fn => settingsListeners.push(fn);
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsStore)) } catch {} }

// ----- Hotkeys -----
const hotkeyCode = action => settingsStore.hotkeys?.[action] || HOTKEYS[action].def;
const keyName = code => KEY_NAMES[code] || code.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ");
const hotkeyLabel = action => keyName(hotkeyCode(action));
const hotkeyAction = code => Object.keys(HOTKEYS).find(action => hotkeyCode(action) === code);
function bindHotkey(action, code) {
    const keys = { ...settingsStore.hotkeys }, holder = hotkeyAction(code);
    if (holder && holder !== action) keys[holder] = hotkeyCode(action);
    keys[action] = code;
    settingsBinding = null;
    setSetting("hotkeys", keys)
}
// Every key hint in the game (a button's "(I)", aria-keyshortcuts, a "{key}" in its tip) follows its binding.
// Mark one with data-hotkey="action"; markup drawn later calls hotkeyLabel itself.
function applyHotkeyLabels(root = document) {
    root.querySelectorAll("[data-hotkey]").forEach(node => {
        const label = hotkeyLabel(node.dataset.hotkey), kbd = node.tagName === "KBD" ? node : node.querySelector("kbd");
        node.setAttribute("aria-keyshortcuts", label);
        if (kbd) kbd.textContent = node.tagName === "KBD" ? label : `(${label})`;
        if (node.dataset.tipKey) node.dataset.tip = node.dataset.tipKey.replace("{key}", label)
    })
}
onSetting(key => { if (key === "hotkeys") applyHotkeyLabels() });
// Rebinding: the next key press is the new key (Esc cancels). It runs first and stops the press, so nothing else acts on it.
addEventListener("keydown", event => {
    if (!settingsBinding) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") { settingsBinding = null; return renderSettings() }
    if (HOTKEY_CODES.test(event.code) && !event.ctrlKey && !event.metaKey && !event.altKey) bindHotkey(settingsBinding, event.code)
}, true);

// ----- The window -----
function openSettings(section = "") {
    closeTownWindows();
    el("settingsModal").hidden = false;
    renderSettings();
    if (section) settingsJump(section, false)
}
function closeSettings() { el("settingsModal").hidden = true }
const toggleSettings = () => el("settingsModal").hidden ? openSettings() : closeSettings();

let settingsHtml = "";
function settingsRowHtml(key) {
    const def = SETTINGS[key], value = setting(key), tip = `data-tip="${escapeHtml(def.tip)}"`, label = `<span>${def.label}</span>`;
    if (def.steps) {
        const i = def.steps.indexOf(value);
        return `<div class="st-row" ${tip}>${label}<span class="st-step"><button type="button" data-setting-step="${key}" data-dir="-1" aria-label="Smaller"${i <= 0 ? " disabled" : ""}>‹</button><b>${def.format(value)}</b><button type="button" data-setting-step="${key}" data-dir="1" aria-label="Larger"${i >= def.steps.length - 1 ? " disabled" : ""}>›</button></span></div>`
    }
    if (def.choices) return `<div class="st-row" ${tip}>${label}<span class="st-seg" role="radiogroup" aria-label="${def.label}">${Object.entries(def.choices).map(([id, name]) => `<button type="button" class="st-opt${id === value ? " on" : ""}" role="radio" aria-checked="${id === value}" data-setting-choice="${key}" data-value="${id}">${name}</button>`).join("")}</span></div>`;
    if (def.range) {
        const [min, max, step] = def.range;
        return `<label class="st-row" ${tip}>${label}<span class="st-slide"><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-setting-range="${key}" style="--fill:${pctLabel((value - min) / (max - min))}"><b>${def.format(value)}</b></span></label>`
    }
    return `<label class="st-row" ${tip}>${label}<input type="checkbox" data-setting="${key}"${value ? " checked" : ""}></label>`
}
function renderSettings() {
    if (!hasRealPage() || el("settingsModal").hidden) return;
    const html = SETTINGS_SECTIONS.map(section => `<h3 data-settings-section="${section}">${section}</h3>` + (section === "Hotkeys"
        ? Object.keys(HOTKEYS).map(action => `<div class="st-row"><span>${HOTKEYS[action].label}</span><button type="button" data-bind="${action}"${settingsBinding === action ? " data-waiting" : ""}>${settingsBinding === action ? "Press a key" : escapeHtml(hotkeyLabel(action))}</button></div>`).join("")
        : Object.keys(SETTINGS).filter(key => SETTINGS[key].section === section).map(settingsRowHtml).join(""))).join("");
    if (html !== settingsHtml) el("settingsScroll").innerHTML = settingsHtml = html;
    const armed = armedButton === "settings-reset", reset = el("settingsReset");
    reset.textContent = armed ? "Confirm?" : "Reset to Default";
    if (armed) reset.className = "confirming"; else reset.removeAttribute("class"); // no class: it keeps the Gilt Frame
    settingsSpy()
}
// The rail lights the section being read; a click on it scrolls there.
function settingsSpy() {
    const scroll = el("settingsScroll"), heads = [...scroll.querySelectorAll("[data-settings-section]")],
        atEnd = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2,
        current = atEnd ? heads[heads.length - 1] : heads.filter(h => h.offsetTop - scroll.offsetTop <= scroll.scrollTop + 12).pop() || heads[0];
    el("settingsRail").querySelectorAll("[data-settings-jump]").forEach(link => link.classList.toggle("on", link.dataset.settingsJump === current?.dataset.settingsSection))
}
function settingsJump(section, smooth = !setting("reduceMotion")) {
    const scroll = el("settingsScroll"), head = scroll.querySelector(`[data-settings-section="${section}"]`);
    if (head) scroll.scrollTo({ top: head.offsetTop - scroll.offsetTop, behavior: smooth ? "smooth" : "auto" })
}
function resetSettings() {
    const speed = settingsStore.speed;
    settingsStore = speed ? { speed } : {};
    settingsBinding = null;
    saveSettings();
    [...Object.keys(SETTINGS), "hotkeys"].forEach(key => settingsListeners.forEach(fn => fn(key, setting(key))));
    renderSettings()
}

function initSettings() {
    el("settingsRail").innerHTML = SETTINGS_SECTIONS.map(section => `<button type="button" class="st-jump" data-settings-jump="${section}">${section}</button>`).join("");
    el("settingsRail").addEventListener("click", event => { const link = event.target.closest("[data-settings-jump]"); if (link) settingsJump(link.dataset.settingsJump) });
    el("settingsScroll").addEventListener("scroll", settingsSpy, { passive: true });
    el("settingsScroll").addEventListener("change", event => {
        const box = event.target.closest("[data-setting]"), range = event.target.closest("[data-setting-range]");
        if (box) setSetting(box.dataset.setting, box.checked);
        if (range) setSetting(range.dataset.settingRange, Number(range.value))
    });
    // A slider shows its value while it is dragged and saves on release.
    el("settingsScroll").addEventListener("input", event => {
        const range = event.target.closest("[data-setting-range]");
        if (!range) return;
        const def = SETTINGS[range.dataset.settingRange], [min, max] = def.range;
        range.style.setProperty("--fill", pctLabel((range.value - min) / (max - min)));
        range.nextElementSibling.textContent = def.format(Number(range.value))
    });
    el("settingsScroll").addEventListener("click", event => {
        const step = event.target.closest("[data-setting-step]"), choice = event.target.closest("[data-setting-choice]"), bind = event.target.closest("[data-bind]");
        if (step) {
            const key = step.dataset.settingStep, steps = SETTINGS[key].steps, i = steps.indexOf(setting(key));
            setSetting(key, steps[clamp((i < 0 ? steps.indexOf(SETTINGS[key].def) : i) + Number(step.dataset.dir), 0, steps.length - 1)])
        }
        if (choice) setSetting(choice.dataset.settingChoice, choice.dataset.value);
        if (bind) { settingsBinding = settingsBinding === bind.dataset.bind ? null : bind.dataset.bind; renderSettings() }
    });
    el("settingsReset").addEventListener("click", () => {
        if (confirmTwice("settings-reset")) resetSettings();
        renderSettings();
        setTimeout(renderSettings, 2600)
    });
    // A click anywhere else, or closing the window, cancels a rebind.
    document.addEventListener("click", event => { if (settingsBinding && !event.target.closest("[data-bind]")) { settingsBinding = null; renderSettings() } });
    new MutationObserver(() => { if (el("settingsModal").hidden && settingsBinding) settingsBinding = null }).observe(el("settingsModal"), { attributes: true, attributeFilter: ["hidden"] });
    el("settingsButton").addEventListener("click", () => openSettings());
    applyHotkeyLabels()
}
if (typeof document.createElement === "function") document.addEventListener("DOMContentLoaded", initSettings); // a real page (combat.js's hasRealPage is not loaded yet)

// Settings that act on the whole page: UI scale, Reduce motion.
document.documentElement.classList.toggle("reduce-motion", Boolean(setting("reduceMotion")));
onSetting(key => {
    if (key === "reduceMotion") document.documentElement.classList.toggle("reduce-motion", Boolean(setting("reduceMotion")));
    if (key === "uiScale") dispatchEvent(new Event("resize"))
});
