// ----- Start screens: title art, New Game (Mode → Class with skill sidebar → Confirm) and Tutorials -----
// Everything drawn here reuses the battleground art (bgArt): backdrops, hero sprites, monsters and skill effects.
// Every class card shows the same rows, in this order (classes[key].card in data.js).
const NG_CLASS_ROWS = [["signature", "Signature"], ["strength", "Strength"], ["weakness", "Weakness"]];
const NG_MODE_TEXT = {
    standard: "The normal game. Dying costs 8% of your gold (from Zone 3 on, also 5% of a level's experience) and sends you back to Tarefall.",
    hardcore: "One life. When your character dies it is deleted for good. If it was your last Hardcore character, the Hardcore War Chest is deleted too.",
    tormented: "Items and currency drop half as often, and gear is half as likely to drop as Rare. Your Life, Energy Shield, Armour, Evasion, attributes and damage are 10% lower. Monsters have 15% more Life and damage at level 1, rising to 40% more by the Endless Labyrinth.",
    "hardcore-tormented": "Both at once: one life, and the Tormented rules. Not for the faint of heart."
};
const NG_CLASS_SCENE = { marauder: "keep", witch: "depths", ranger: "marsh" };
// Each class's sign, carved into the top of its headstone: a fist, a brain, a winged foot (48×48).
const NG_SIGIL = {
    marauder: [`<rect x="13" y="9" width="6.5" height="13" rx="3.2"/><rect x="19.2" y="7.5" width="6.5" height="14" rx="3.2"/><rect x="25.4" y="8" width="6.5" height="14" rx="3.2"/><rect x="31.6" y="10" width="6" height="12" rx="3"/><path d="M13 16h24.6v10q0 8-8 9H20q-8-1-8-9z"/><rect x="18" y="33" width="15" height="9" rx="1.5"/>`, "M19.3 10v9M25.5 9v10M31.7 11v8M15 21.5h13q3 0 3 3t-3 3H17"],
    witch: [`<circle cx="16" cy="21" r="8"/><circle cx="24" cy="15" r="8.5"/><circle cx="33" cy="18" r="8"/><circle cx="35" cy="27" r="6.5"/><circle cx="25" cy="27" r="8"/><circle cx="16" cy="28" r="6"/><path d="M27 31h6l2 10h-5z"/>`, "M24 8.5q-3 7 1 12t-1 13M14 19q5-1 6 4M30 13q-2 5 3 7M31 25q4 0 5 4M18 30q3-3 7-1M40 21q-4 1-5-2"],
    ranger: [`<path d="M20 8h9l1 20q2 4 7 5l4 1q4 1 4 4q0 3-3 3H19q-4 0-4-4q0-5 4-9z"/><circle cx="42.5" cy="34.6" r="2.3"/><circle cx="38.6" cy="33.6" r="2"/><path d="M22 20Q14 14 10 2Q17 8 24 14z"/><path d="M22 23Q11 20 4 9Q13 14 23 18z"/><path d="M22 26Q10 27 2 18Q12 21 23 22z"/>`, "M21 13.5h7"]
};
const ngSigil = cls => { const [shape, cut] = NG_SIGIL[cls]; return `<svg class="ng-sigil" viewBox="0 0 48 48" aria-hidden="true"><g class="ng-sigil-lip" transform="translate(.9 .9)">${shape}</g><g class="ng-sigil-cut">${shape}</g><path class="ng-sigil-line" d="${cut}"/></svg>` };
const ng = { step: "mode", mode: "standard", cls: null, skill: null, hover: null, raf: 0, scratch: document.createElement("canvas"), cache: {}, parts: [], partCycle: -1, walkers: [], nextWalker: 0, titleMs: -1e9 };

// ----- Drawing helpers -----
// Sizes a canvas to its box at device resolution; returns the scale from `logicalH` units to device pixels.
function ngFit(canvas, logicalH) {
    const dpr = (window.devicePixelRatio || 1) * uiZoom, w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    return h / logicalH
}
// One finished sprite (rim light + ink outline), feet at logical (x, y); the same steps as bgSprite.
function ngSprite(ctx, k, draw, x, y, { h = 60, scale = 1, flip = false } = {}) {
    if (canvasLost(ng.scratch)) ng.scratch = document.createElement("canvas"); // the browser dropped it while hidden
    const px = Math.ceil(Math.max(160, h * 2.2) * scale * k), s = ng.scratch, sc = s.getContext("2d");
    if (s.width < px || s.height < px) s.width = s.height = px; // a fresh canvas starts 300x150, not square
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = "source-over";
    sc.clearRect(0, 0, px, px);
    sc.setTransform(k * scale * (flip ? -1 : 1), 0, 0, k * scale, px / 2, px * .85);
    draw(sc);
    bgArt.finish(ctx, s, px, x * k - px / 2, y * k - px * .85, { top: px * .85 - h * scale * k, feet: px * .85, unit: k * scale })
}
// A backdrop drawn once per canvas size and area, then copied each frame.
function ngBackdrop(ctx, area, w, h, ground, k) {
    const canvas = ctx.canvas, key = `${area}:${canvas.width}x${canvas.height}`;
    // A canvas the browser dropped while the window was hidden is rebuilt, not left black.
    if (canvasLost(canvas)) reviveCanvas(canvas);
    if (canvasLost(canvas.ngBack?.c)) canvas.ngBack = null;
    if (canvas.ngBack?.key !== key) {
        const c = document.createElement("canvas"), x = c.getContext("2d");
        c.width = canvas.width; c.height = canvas.height;
        x.setTransform(k, 0, 0, k, 0, 0);
        bgArt.backdrop(x, w, h, ground, area);
        canvas.ngBack = { key, c }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(canvas.ngBack.c, 0, 0)
}
// The hero's look with a skill's starting weapon (and off-hand when the weapon is one-handed).
function ngHeroLook(cls, skillKey) {
    const skill = skills[skillKey], base = equipmentBases.weapon.find(def => def.name === starterWeaponFor(skillKey, cls)),
        off = classes[cls].starterOffhand && base.hands !== 2 ? equipmentBases.offhand.find(def => def.name === classes[cls].starterOffhand) : null;
    return { cls, weapon: base.type, off: off?.type, base, offBase: off, style: skill.minion ? "army" : skill.type === "spell" ? "spell" : BOWS.includes(base.type) ? "bow" : "melee" }
}
const ngClassSkills = cls => Object.keys(skills).filter(key => skillClass(skills[key]) === cls);

// ----- Skill demo: a small looping stage (hero, a pack of three, the skill's real look) -----
const NG_DEMO = { w: 300, h: 130, ground: 104, packX: 214, cycle: 1700, spots: [[0, 0], [30, -10], [28, 10]] };
const ngSkillLook = (key, style) => BG_SKILL_LOOK[key] || { color: "#ecd9a0", shot: { bow: "arrow", spell: "orb", army: "orb" }[style], hit: style === "melee" ? "cleave" : "pop" };
// Everything that happens in one cycle, as timed events.
function ngDemoPlan(key, cls) {
    const skill = skills[key], look = ngHeroLook(cls, key), fx = ngSkillLook(key, look.style), D = NG_DEMO,
        heroX = look.style === "melee" ? D.packX - 50 : D.packX - 160,
        struck = skill.target === "aoe" ? [0, 1, 2] : [0],
        chest = i => ({ x: D.packX + D.spots[i][0], y: D.ground + D.spots[i][1] * .65 - 24 }),
        feet = i => ({ x: D.packX + D.spots[i][0], y: D.ground + D.spots[i][1] * .65 }),
        swing = 420, release = 120 + swing * (look.style === "melee" ? .45 : .5),
        e = { from: { x: heroX + 14, y: D.ground - 40 }, hero: { x: heroX, y: D.ground - 38 }, pts: struck.map(chest), feet: struck.map(feet), c: { x: D.packX + 20, y: D.ground }, h: 48, s: 1, color: fx.color, ramp: 1 },
        events = [], shots = [];
    const hit = (at, pts = e.pts, ft = e.feet) => fx.hit && bgArt.FX[fx.hit] && events.push({ def: bgArt.FX[fx.hit], at, e: { ...e, pts, feet: ft } });
    if (fx.cast && bgArt.FX[fx.cast]) { events.push({ def: bgArt.FX[fx.cast], at: release, e }); hit(release + (fx.lead || 0)) }
    else if (fx.shot) for (let n = 0; n < (fx.n || 1); n++) {
        const i = n % struck.length, at = release + n * (fx.gap || 0), to = e.pts[i], dur = Math.max(90, Math.min(300, Math.hypot(to.x - e.from.x, to.y - e.from.y) * 1.1));
        shots.push({ kind: fx.shot, color: fx.color, at, dur, from: e.from, to });
        hit(at + dur, [to], [e.feet[i]])
    }
    else hit(release);
    return { look, heroX, events, shots, swing, color: fx.color }
}
function ngDrawDemo(canvas, key, cls, ms, { icon = false } = {}) {
    const ctx = canvas.getContext("2d"), D = NG_DEMO, plan = ng.cache[`plan:${cls}:${key}`] ||= ngDemoPlan(key, cls), t = ms % D.cycle, now = performance.now();
    if (icon) {
        // Icons: the effect alone, framed on the first target, at whichever moment of its landing shows the most.
        const k = canvas.height / 44, last = plan.events.at(-1), shot = plan.shots.at(-1), at = last ? last.at : shot ? shot.at : 0, dur = last ? last.def.dur : shot ? shot.dur : 0;
        let best = 0, bestInk = -1;
        const frame = time => {
            ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.setTransform(k, 0, 0, k, -(D.packX - 22) * k, -(D.ground - 46) * k);
            ngDemoEffects(ctx, plan, time, now, true)
        };
        [.15, .3, .45, .6, .75].forEach(q => {
            frame(at + dur * q);
            const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            let ink = 0;
            for (let i = 3; i < px.length; i += 16) ink += px[i];
            if (ink > bestInk) { bestInk = ink; best = q }
        });
        frame(at + dur * best);
        return
    }
    const k = ngFit(canvas, D.h), w = canvas.width / k;
    if (!k || !w) return;
    ngBackdrop(ctx, "beach", w, D.h, D.ground, k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const atk = t >= 120 && t < 120 + plan.swing ? (t - 120) / plan.swing : -1, look = plan.look;
    D.spots.forEach(([dx, dy], i) => ngSprite(ctx, k, c => bgArt.monster(c, { family: "skeleton", pal: { ...bgArt.PAL.beach, glow: bgArt.GLOW.physical } }, { t: ms / 1000 + i, atk: -1 }), D.packX + dx, D.ground + dy * .65, { h: 48, flip: true }));
    ngSprite(ctx, k, c => bgArt.hero(c, { ...look, atk, t: ms / 1000, color: plan.color }), plan.heroX, D.ground, { h: 74 });
    ctx.setTransform(k, 0, 0, k, 0, 0);
    // Particles: each effect's burst once per cycle.
    const cycle = Math.floor(ms / D.cycle);
    if (cycle !== ng.partCycle) ng.partCycle = cycle;
    plan.events.forEach(ev => { if (t >= ev.at && ev.burst !== cycle) { ev.burst = cycle; ev.def.burst?.(ev.e, (x, y, color, o = {}) => ng.parts.length < 160 && ng.parts.push({ x, y, color, born: now, vx: (o.vx || 0) + (Math.random() - .5) * (o.spread ?? 30), vy: (o.vy ?? -20) + (Math.random() - .5) * (o.spread ?? 30), life: o.life || 600, size: o.size || 1.6, gravity: o.gravity || 0 })) } });
    ngDemoEffects(ctx, plan, t, now, false);
    ng.parts = ng.parts.filter(p => {
        const age = (now - p.born) / 1000, q = age * 1000 / p.life;
        if (q >= 1) return false;
        ctx.globalAlpha = 1 - q; ctx.fillStyle = p.color;
        ctx.fillRect(p.x + p.vx * age - p.size / 2, p.y + p.vy * age + p.gravity * age * age / 2 - p.size / 2, p.size, p.size);
        return true
    });
    ctx.globalAlpha = 1
}
function ngDemoEffects(ctx, plan, t, now, icon) {
    plan.shots.forEach(s => {
        const q = (t - s.at) / s.dur;
        if (q < 0 || q >= 1) return;
        bgArt.shot(ctx, s.kind, s.from.x + (s.to.x - s.from.x) * q, s.from.y + (s.to.y - s.from.y) * q, Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x), s.color, false, now / 1000)
    });
    if (icon && !plan.events.length) plan.shots.forEach(s => bgArt.shot(ctx, s.kind, s.to.x - 8, s.to.y, 0, s.color, false, 0));
    plan.events.forEach(ev => {
        const p = (t - ev.at) / ev.def.dur;
        if (p < 0 || p >= 1) return;
        ctx.save(); ev.def.draw(ctx, { ...ev.e, def: ev.def, start: ev.at, seed: 7 }, p, now, () => {}); ctx.restore()
    })
}

// ----- Title screen art: the shore at night, monsters from every zone wandering across it (also behind New Game) -----
// A few at a time walk in from one edge, teetering, and off the other; positions follow from each one's start time.
const NG_WANDER = { max: 4, gap: [2500, 6500], speed: [8, 14], margin: 40 };
function ngWanderer(ms, w, onScreen = false) {
    const foes = Object.values(zones).flatMap(z => z.enemies || []), pick = foes[Math.floor(Math.random() * foes.length)],
        dir = Math.random() < .5 ? 1 : -1, speed = NG_WANDER.speed[0] + Math.random() * (NG_WANDER.speed[1] - NG_WANDER.speed[0]),
        x0 = onScreen ? w * (.1 + Math.random() * .8) : dir > 0 ? -NG_WANDER.margin : w + NG_WANDER.margin;
    return { art: bgArt.forFoe({ name: pick.name, damageType: pick.type }), dir, speed, x0, born: ms, depth: -4 + Math.random() * 18, seed: Math.random() * 9 }
}
function ngDrawTitle(ms, menu) {
    const canvas = el("startArt"), ctx = canvas.getContext("2d"), H = 260, k = ngFit(canvas, H), w = canvas.width / k, ground = H * .8;
    ngBackdrop(ctx, "beach", w, H, ground, k);
    if (!menu || !k || !w) return;
    // Back on the title after a while away: start with a couple already on the shore.
    if (!(ms - ng.titleMs < 500)) { ng.walkers = [ngWanderer(ms, w, true), ngWanderer(ms, w, true)]; ng.nextWalker = ms + 2000 }
    ng.titleMs = ms;
    if (ms >= ng.nextWalker) {
        if (ng.walkers.length < NG_WANDER.max) ng.walkers.push(ngWanderer(ms, w));
        ng.nextWalker = ms + NG_WANDER.gap[0] + Math.random() * (NG_WANDER.gap[1] - NG_WANDER.gap[0])
    }
    ng.walkers = ng.walkers.filter(m => { const x = m.x0 + m.dir * m.speed * (ms - m.born) / 1000; return x > -NG_WANDER.margin * 1.5 && x < w + NG_WANDER.margin * 1.5 });
    [...ng.walkers].sort((a, b) => a.depth - b.depth).forEach(m => {
        const age = (ms - m.born) / 1000, x = m.x0 + m.dir * m.speed * age, y = ground + 6 + m.depth, step = age * m.speed * .55 + m.seed,
            scale = m.art.scale * (.92 + (m.depth + 4) / 18 * .14);
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ctx.fillStyle = "rgba(0,0,0,.3)";
        ctx.beginPath(); ctx.ellipse(x, y, m.art.w * .5 * scale, 2.6, 0, 0, Math.PI * 2); ctx.fill();
        ngSprite(ctx, k, c => { c.translate(0, -Math.abs(Math.sin(step)) * 1.6); c.rotate(Math.sin(step) * .07); bgArt.monster(c, m.art, { t: ms / 1000 + m.seed, atk: -1 }) },
            x, y, { h: m.art.h / m.art.scale, scale, flip: m.dir < 0 })
    })
}

// ----- New Game screens -----
function ngOpen() {
    Object.assign(ng, { step: "mode", cls: null, skill: null, hover: null });
    showStartPanel("newGame");
    ngRender()
}
function ngRender() {
    const root = el("newGame"), step = ng.step;
    root.dataset.step = step;
    root.querySelectorAll("[data-ng-step]").forEach(s => s.hidden = s.dataset.ngStep !== step);
    if (step === "mode") el("ngModes").innerHTML = Object.entries(GAME_MODES).map(([key, mode]) =>
        `<button class="ng-mode${ng.mode === key ? " selected" : ""}" data-mode="${key}"><span class="ng-mode-name">${mode.name}</span><span class="ng-mode-text">${NG_MODE_TEXT[key]}</span></button>`).join("");
    if (step === "class") {
        el("ngClasses").innerHTML = Object.entries(classes).map(([key, c]) => `<button class="ng-class${ng.cls === key ? " selected" : ""}" data-class="${key}">
            <span class="ng-stone"><canvas class="ng-class-art" data-art="${key}"></canvas>${ngSigil(key)}</span>
            <span class="ng-class-name">${c.name}</span>
            <span class="ng-class-desc">${NG_CLASS_ROWS.map(([key, label]) => `<span class="ng-class-row"><b>${label}.</b> ${c.card[key]}</span>`).join("")}</span>
            <span class="ng-class-stats"><span><b>${c.str}</b>Strength</span><span><b>${c.dex}</b>Dexterity</span><span><b>${c.int}</b>Intelligence</span><span><b>${c.life}</b>Life</span><span><b>${c.mana}</b>Mana</span><span><b>${c.crit}%</b>Crit</span></span></button>`).join("");
        root.classList.toggle("ng-sidebar-open", Boolean(ng.cls));
        if (ng.cls) ngRenderSkills()
    }
    if (step === "confirm") ngRenderConfirm();
    ngAnimate()
}
function ngRenderSkills() {
    const cls = ng.cls;
    el("ngSidebarTitle").textContent = `${classes[cls].name} Skills`;
    el("ngSkills").innerHTML = ngClassSkills(cls).map(key => {
        const s = skills[key];
        return `<button class="ng-skill${ng.skill === key ? " selected" : ""}" data-skill="${key}"><canvas class="ng-skill-icon" width="88" height="88" data-icon="${key}"></canvas>
            <span class="ng-skill-body"><span class="ng-skill-name">${s.name}</span><span class="ng-skill-tags">${s.tags.join(" · ")}</span><span class="ng-skill-desc">${s.description}</span>
            <span class="ng-skill-meta">${fmtNum(1000 / s.cooldown)} uses/sec · ${s.mana} Mana · ${skillWeaponLabel(s)}</span></span></button>`
    }).join("");
    el("ngSkills").querySelectorAll("[data-icon]").forEach(c => ngDrawDemo(c, c.dataset.icon, cls, 0, { icon: true }));
    el("ngContinue").disabled = !ng.skill
}
function ngRenderConfirm() {
    const look = ngHeroLook(ng.cls, ng.skill), items = [look.base, look.offBase, equipmentBases.armor.find(def => def.name === classes[ng.cls].starterArmor), ...Array(2).fill(equipmentBases.ring.find(def => def.name === "Coral Ring"))].filter(Boolean);
    el("ngSummary").textContent = [GAME_MODES[ng.mode].name, classes[ng.cls].name, skills[ng.skill].name].join(" · ");
    el("ngGear").innerHTML = items.map(def => `<li>${TILE_ICONS[def.type] ? `<img src="icons/${TILE_ICONS[def.type]}.png" alt="">` : ""}<span>${def.name}<small>${def.type}</small></span></li>`).join("")
}
// One animation loop for whichever start screen is open; it stops itself when none is.
function ngAnimate() {
    if (ng.raf) return;
    const tick = ms => {
        const open = !el("newGame").hidden;
        if (el("startArt").hidden) { ng.raf = 0; return }
        ngDrawTitle(ms, !el("mainMenu").hidden || open);
        if (open && ng.step === "class") {
            document.querySelectorAll("#ngClasses [data-art]").forEach(c => ngDrawClass(c, c.dataset.art, ms));
            const key = ng.hover || ng.skill;
            if (ng.cls && key) ngDrawDemo(el("ngDemo"), key, ng.cls, ms)
        }
        if (open && ng.step === "confirm") ngDrawClass(el("ngHero"), ng.cls, ms, ng.skill);
        ng.raf = requestAnimationFrame(tick)
    };
    ng.raf = requestAnimationFrame(tick)
}
function ngDrawClass(canvas, cls, ms, skillKey = ng.cls === cls && ng.skill || recommendedSkill[cls]) {
    const ctx = canvas.getContext("2d"), H = 120, k = ngFit(canvas, H), w = canvas.width / k, ground = H * .82;
    if (!k || !w) return;
    ngBackdrop(ctx, NG_CLASS_SCENE[cls], w, H, ground, k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ngSprite(ctx, k, c => bgArt.hero(c, { ...ngHeroLook(cls, skillKey), atk: -1, t: ms / 1000 }), w / 2, ground + 2, { h: 74, scale: 1.1 })
}

el("ngModes").addEventListener("click", event => { const b = event.target.closest("[data-mode]"); if (b) { ng.mode = b.dataset.mode; ngRender() } });
el("ngClasses").addEventListener("click", event => {
    const b = event.target.closest("[data-class]");
    if (!b || ng.cls === b.dataset.class) return;
    ng.cls = b.dataset.class; ng.skill = recommendedSkill[ng.cls]; ngRender()
});
el("ngSkills").addEventListener("click", event => { const b = event.target.closest("[data-skill]"); if (b) { ng.skill = b.dataset.skill; ngRenderSkills() } });
el("ngSkills").addEventListener("mouseover", event => { ng.hover = event.target.closest("[data-skill]")?.dataset.skill || null });
el("ngSkills").addEventListener("mouseleave", () => ng.hover = null);
el("newGame").addEventListener("click", event => {
    const go = event.target.closest("[data-ng-go]")?.dataset.ngGo;
    if (!go) return;
    if (go === "menu") return showStartPanel();
    ng.step = go; ngRender()
});
el("startButton").addEventListener("click", () => { selectedClass = ng.cls; selectedSkill = ng.skill; gameMode = ng.mode; startGame() });

// ----- Tutorials: a directory of topics; opening one shows only that topic -----
const tutArticles = [...document.querySelectorAll("#tutReader article")], tutName = a => a.querySelector("h3").innerHTML;
el("tutDirectory").innerHTML = tutArticles.map(a => `<button class="tut-topic" data-tut="${a.id}"><span class="tut-topic-name">${tutName(a)}</span><span class="tut-topic-sum">${a.dataset.summary}</span></button>`).join("");
el("tutRail").innerHTML = `<button data-tut="">All Topics</button>` + tutArticles.map(a => `<button data-tut="${a.id}">${tutName(a)}</button>`).join("");
// Search: while it holds text, every topic that mentions it stacks in the reader with each hit marked, and the rail
// keeps only those topics (one can still be opened alone). All Topics, Esc or an empty box goes back to the directory.
const tutQuery = () => el("tutSearch").value.trim();
function tutMark(article, re) {
    const walk = document.createTreeWalker(article, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(node => {
        const text = node.nodeValue, parts = [];
        let at = 0;
        for (const hit of text.matchAll(re)) {
            if (!hit[0]) continue; // a pattern that can match nothing marks nothing
            const mark = document.createElement("mark");
            mark.className = "tut-hit";
            mark.textContent = hit[0];
            parts.push(text.slice(at, hit.index), mark);
            at = hit.index + hit[0].length
        }
        if (parts.length) node.replaceWith(...parts, text.slice(at))
    })
}
function tutUnmark() {
    el("tutReader").querySelectorAll("mark.tut-hit").forEach(mark => { const parent = mark.parentNode; mark.replaceWith(mark.textContent); parent.normalize() })
}
function openTutorial(id = "") {
    const q = tutQuery(), re = searchRegex(q), reading = Boolean(id || q);
    const found = re ? tutArticles.filter(a => re.test(a.textContent)) : tutArticles;
    el("tutorials").classList.toggle("tut-open", reading);
    el("tutDirectory").hidden = reading;
    el("tutRail").hidden = el("tutReader").hidden = !reading;
    tutArticles.forEach(a => a.hidden = id ? a.id !== id : !(q && found.includes(a)));
    el("tutRail").querySelectorAll("[data-tut]").forEach(b => {
        b.classList.toggle("selected", b.dataset.tut === id);
        b.hidden = Boolean(b.dataset.tut) && !found.includes(el(b.dataset.tut))
    });
    el("tutNoMatch").hidden = !q || found.length > 0;
    el("tutNoMatch").textContent = `Nothing in the Tutorials mentions “${q}”.`;
    tutUnmark();
    if (re && !re.neg) {
        const marks = new RegExp(re.source, "gi");
        found.forEach(a => tutMark(a, marks))
    }
    el("tutorials").scrollTop = el("tutReader").scrollTop = 0
}
el("tutorials").addEventListener("click", event => {
    const b = event.target.closest("[data-tut]");
    if (!b) return;
    if (!b.dataset.tut) el("tutSearch").value = "";
    openTutorial(b.dataset.tut)
});
el("tutSearch").addEventListener("input", () => openTutorial());
el("tutSearch").addEventListener("keydown", event => {
    if (event.key !== "Escape" || !el("tutSearch").value) return;
    event.preventDefault();
    event.stopPropagation();
    el("tutSearch").value = "";
    openTutorial()
});
// Tutorials open from the title screen, or over the game (top right, next to the Codex) without leaving it.
function showTutorials(inGame = false) {
    el("tutSearch").value = "";
    openTutorial();
    el("tutorials").classList.toggle("in-game", inGame);
    el("tutBackButton").textContent = inGame ? "Back to Game" : "Main Menu";
    if (inGame) el("tutorials").hidden = false;
    else showStartPanel("tutorials")
}
function closeGameTutorials() {
    if (el("tutorials").hidden || !el("tutorials").classList.contains("in-game")) return false;
    el("tutorials").hidden = true;
    return true
}
el("tutBackButton").addEventListener("click", () => closeGameTutorials() || showStartPanel());
openTutorial();
ngAnimate();
