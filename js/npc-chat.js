// ----- Town NPC talk (Rajan, Chero) -----
// The speech bubble beside a Town NPC's name opens a talk panel docked on the left of their window. Questions are
// asked in order: only those heard and the next one show. Once all are heard (per character, player.npcHeard),
// any can be asked again. A line's `alt` replaces its answer while `altWhen()` holds.
const NPC_TALK = {
    rajan: {
        name: "Rajan Hajhad", short: "Rajan", panel: "rajanTalk",
        lines: [
            { q: "Who are you?", a: "M'name is Rajan Hajhad. M'from Jiira. I'd be the vendor here. Want some gear? You've come to the right place." },
            { q: "What kind of gear do you sell, Rajan?", a: "Ah, y'know. Stuff that'll protect ye'. I can get ye' stuff that don't have much'a Atan's influence in it, that stuff's cheap. Or I can get you the better stuff, but that comes at a premium. Oh - and I have some... harder to find items at times, so make sure ye' come see me stock every once in a while. I don't peddle in Motes though, go talk to Chero for that." },
            { q: "What other services do you provide?", a: "Breakin' down yer items for ya. Hand over yer glut and I'll turn it into somethin' ye' can hopefully use." }
        ]
    },
    chero: {
        name: "Chero Rindi", short: "Chero", panel: "cheroTalk",
        lines: [
            { q: "Who are you?", a: "Ah, a visitor. Ahem - my name is Chero Rindi, dweller and explorer from Tarno, and a trustworthy dealer of Motes and curious baubles, every curiosity I find across Gravewake is for sale." },
            { q: "What kind of stuff do you sell, Chero?", a: "I deal in Motes of Atan's power, and even change the ones you have into much more valuable ones. If you're ever running low - do come see me." },
            { q: "What other services do you provide?", a: "I do sell some things... under the table, but not at the moment. Come see me later.",
                alt: "As you may notice, I have special cases for sale. It's a surprise what you get, and please forgive the prices, but they are extremely valuable baubles - you may find that most are worth it.",
                altWhen: () => cheroOpen() }
        ]
    }
};
// Session state: which talk panels are open, and the question each shows (null: the last one heard).
const npcTalkOpen = new Set(), npcTalkShown = {};

// Saved per character: how many of each NPC's questions have been heard.
function normalizeNpcHeard(saved) {
    return Object.fromEntries(Object.entries(NPC_TALK).map(([key, npc]) => [key, clamp(Math.floor(toNumber(saved?.[key], 0)), 0, npc.lines.length)]))
}
const npcHeard = key => (player.npcHeard ||= normalizeNpcHeard())[key] || 0;

const NPC_FLOURISH = `<svg class="npc-orn" viewBox="0 0 260 18" aria-hidden="true"><g fill="none" stroke="currentColor"><path d="M2 9H104M156 9H258"/><path d="M104 9c6 0 8-6 14-6s6 6 0 6M156 9c-6 0-8-6-14-6s-6 6 0 6M104 9c6 0 8 6 14 6s6-6 0-6M156 9c-6 0-8 6-14 6s-6-6 0-6"/></g><path d="M130 2l7 7-7 7-7-7z" fill="currentColor"/><path d="M130 5.5l3.5 3.5-3.5 3.5-3.5-3.5z" fill="#0d0b09"/><circle cx="2" cy="9" r="1.6" fill="currentColor"/><circle cx="258" cy="9" r="1.6" fill="currentColor"/></svg>`,
    NPC_CORNER = `<svg class="npc-cn" viewBox="0 0 22 22" aria-hidden="true"><g fill="none" stroke="currentColor"><path d="M1 21V6l5-5h15" stroke-width="1.2"/><path d="M4.5 21V8l3.5-3.5H21" stroke-width=".6" opacity=".6"/><path d="M8.5 8.5c3 0 4.5 1.5 4.5 4.5" stroke-width=".8"/></g><path d="M1 1h3v3z" fill="currentColor"/></svg>`;

function renderNpcTalk() {
    Object.entries(NPC_TALK).forEach(([key, npc]) => {
        const heard = npcHeard(key), open = npcTalkOpen.has(key), panel = el(npc.panel),
            bubble = document.querySelector(`[data-npc-talk="${key}"]`);
        bubble.classList.toggle("on", open);
        bubble.classList.toggle("pip", heard < npc.lines.length);
        bubble.setAttribute("aria-expanded", open);
        panel.hidden = !open;
        if (!open) return;
        let shown = npcTalkShown[key];
        if (!(shown < heard)) shown = heard ? heard - 1 : null;
        const line = npc.lines[shown];
        const exchange = line ? `<div class="npc-ask"><span class="npc-who">Survivor</span><span class="npc-q">${escapeHtml(line.q)}</span></div>`
            + `<div class="npc-say"><span class="npc-who">${npc.short}</span><p>${escapeHtml(line.alt && line.altWhen() ? line.alt : line.a)}</p></div>` : "";
        const asks = npc.lines.slice(0, Math.min(heard + 1, npc.lines.length)).map((l, i) =>
            `<button class="npc-opt${i === heard ? " next" : ""}${i === shown ? " sel" : ""}" data-npc-ask="${key}:${i}">${escapeHtml(l.q)}</button>`).join("");
        setHtml(npc.panel, `<div class="npc-head"><div class="npc-plate">${NPC_CORNER.repeat(4)}<h3>${npc.name}</h3></div>${NPC_FLOURISH}</div>`
            + `<div class="npc-log">${exchange}</div><div class="npc-opts">${asks}</div>`)
    })
}

document.addEventListener("click", event => {
    const bubble = event.target.closest("[data-npc-talk]"), ask = event.target.closest("[data-npc-ask]");
    if (bubble) {
        const key = bubble.dataset.npcTalk;
        npcTalkOpen.has(key) ? npcTalkOpen.delete(key) : npcTalkOpen.add(key);
        return renderNpcTalk()
    }
    if (!ask) return;
    const [key, index] = ask.dataset.npcAsk.split(":"), i = Number(index);
    if (i > npcHeard(key)) return;
    if (i === npcHeard(key)) player.npcHeard[key] = i + 1;
    npcTalkShown[key] = i;
    renderNpcTalk()
});
