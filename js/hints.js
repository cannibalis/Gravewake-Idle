// ----- First-time hints (2026-11-26) -----
// A callout under the button that leads to a new feature, while that button glows. One at a time, each once per
// character: player.hints[key] turns true when you dismiss it (✕) or do what it points to (done).
// A new hint: one entry here. when() says it applies now; anchor() is the element it points at (inModal: it lives
// inside an open window); done() ends it for good.
const HINTS = [
    { key: "passive", title: "Passive Points", text: "Open Passives (P). Click nodes to plan, then Apply.",
        anchor: () => el("passivesButton"), when: () => getPassivePointsAvailable() > 0, done: () => activeTab === "passive" },
    { key: "brilliance", title: "Brilliance", text: "Choose a Path, then spend Brilliance Motes in its tree.",
        anchor: () => el("passivesButton"), when: () => brillianceOpen() && !player.brilliancePath, done: () => Boolean(player.brilliancePath) },
    { key: "rune", title: "Runic Supports", text: "A Rune slot has opened. Choose a Rune in the Rune Panel.",
        anchor: () => el("inventoryButton"), when: () => pendingRuneSlots().length > 0, done: () => activeTab === "inventory" },
    { key: "company", title: "Expedition Company", text: "The Ruins of Yarged are open. Found the Expedition Company there.",
        anchor: () => [document.querySelector('[data-world-node="yarged"]'), el("seeWorldMapButton")].find(n => n?.getClientRects().length), when: () => rankRequirementMet(1), done: () => Boolean(company) },
    { key: "bench", title: "Crafting Bench", text: "Put an item on the Worktable, then pick a craft.",
        anchor: () => el("benchWork"), when: () => !el("benchModal").hidden, done: () => false, inModal: true }
];

// Characters from before hints existed skip the ones whose feature they have already used.
function legacyHints(p) {
    return {
        passive: Object.keys(p.passives).length > 0, rune: p.runes.slots.some(Boolean), brilliance: Boolean(p.brilliancePath),
        company: p.level >= COMPANY_RANKS[1].level, bench: Object.values(p.lifetime.currencyUsed).some(n => n > 0)
    }
}

let hintKey = null, hintAnchor = null;
function hideHint() {
    hintAnchor?.classList.remove("hint-glow");
    hintKey = hintAnchor = null;
    const box = el("hintCallout");
    if (box) box.hidden = true
}
// Runs with every renderAll (and when the Bench opens or closes): finishes done hints, then shows the first that applies.
function updateHints() {
    if (!player || el("game").hidden) return hideHint();
    const seen = player.hints ||= legacyHints(player);
    HINTS.forEach(hint => { if (!seen[hint.key] && hint.done()) seen[hint.key] = true });
    const modalOpen = Boolean(document.querySelector(".modal:not([hidden])")) || labIntroGuideOpen(), popupOpen = !el("confirmPopup").hidden,
        hint = HINTS.find(h => !seen[h.key] && !popupOpen && (h.inModal || (!modalOpen && !player.combatActive)) && h.when()),
        anchor = hint?.anchor();
    if (!hint || !anchor?.getClientRects().length) return hideHint();
    let box = el("hintCallout");
    if (!box) {
        box = document.createElement("aside");
        box.id = "hintCallout";
        box.className = "hint-callout";
        box.setAttribute("role", "note");
        box.innerHTML = `<button type="button" class="hint-x" aria-label="Dismiss">✕</button><b></b><span></span>`;
        box.querySelector(".hint-x").addEventListener("click", () => { if (player && hintKey) player.hints[hintKey] = true; hideHint(); updateHints() });
        document.body.append(box)
    }
    if (hintKey !== hint.key || hintAnchor !== anchor) {
        hintAnchor?.classList.remove("hint-glow");
        hintKey = hint.key;
        hintAnchor = anchor;
        anchor.classList.add("hint-glow");
        box.querySelector("b").textContent = hint.title;
        box.querySelector("span").textContent = hint.text
    }
    box.classList.toggle("in-modal", Boolean(hint.inModal));
    box.hidden = false;
    // Under the anchor, its arrow at the anchor's centre, kept on screen.
    const r = layoutRect(anchor), width = box.offsetWidth || 300, centre = r.left + r.width / 2,
        left = Math.max(8, Math.min(viewW() - width - 8, centre - 40));
    box.style.left = `${left}px`;
    box.style.top = `${(hint.inModal ? r.top : r.bottom) + 12}px`;
    box.style.setProperty("--arrow", `${Math.max(12, Math.min(width - 24, centre - left - 6))}px`)
}
