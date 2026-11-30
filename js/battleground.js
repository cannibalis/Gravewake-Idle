// ----- Battleground -----
// The combat stage at the top of the Battlefield pane: your Survivor, the pack, every hit, ailment and drop, acted out
// on one canvas. Purely visual: it reads the game state and a few hooks (bgFloat, bgKill, bgDrop, bgBark,
// bgLevelUp, bgDeath), never changes a number, and requests no frames while it is off screen, minimized or off.
// Each game tick's events are spread over the next beat, so a fast character reads as a flurry, not a jump.
// Sprites and backdrops are drawn in code in battleground-art.js.
const BG_MIN_H = 215, // logical stage height (a taller stage gets more room, not bigger sprites)
    BG_FLOOR = 46, // ground line, from the bottom
    BG_MAX_DROPS = 12,
    BG_DROP_LIFE = 20000, // ms a drop stays on the ground before it fades
    BG_MAX_FLOATS = 30,
    BG_MAX_PARTS = 240,
    BG_MAX_FX = 40,
    BG_PREFS = "gravewake-battleground",
    BG_PACK_SPOTS = [[0, 0], [40, -14], [36, 13], [78, -5], [72, 17]],
    BG_TAGS = { fire: "#ff8a4c", cold: "#7cc7ff", lightning: "#ffffff", chaos: "#c27cff" },
    BG_CHARGES = { endurance: "#e0504a", frenzy: "#5fd36f", power: "#5c9fe0" },
    // Buff bar icons (icons/). A buff without an icon here stays in the Buffs list only.
    BG_BUFF_ICONS = { power: "buff-power", frenzy: "buff-frenzy", endurance: "buff-endurance", adrenaline: "buff-adrenaline", knell: "buff-tolls", brokenFaith: "buff-broken-faith",
        felineGrace: "buff-feline-grace", bloodImmune: "buff-blood-immunity", shockedKills: "buff-shocked-kills", overloadShock: "buff-shocked", hh: "buff-stolen",
        // New buffs that grant Attack Speed share buff-attack-speed (his rule, 25 November 2026).
        mistwalk: "buff-mistwalk", evadeHaste: "buff-attack-speed", warSash: "buff-attack-speed", fletchSpent: "buff-spent-fletching", avarice: "buff-avarice" },
    BG_DEBUFFS = ["overloadShock", "fletchSpent"],
    BG_MOD_LINE = 10, // height of one row of monster mods over a nameplate
    BG_FRAME = 1000 / 60; // the frame cap (Uncapped frame rate draws every frame the screen shows)

// Each skill's look. shot: the projectile it throws (one per bolt; wobble px, trail particle colour),
// or cast: an effect that starts on release and lands lead ms later; hit: the effect where it lands; shake: a jolt
// of the stage on landing (halved 2026-11-18; the Battleground's "No screen shake" setting turns it off). Effects and projectiles are drawn in battleground-art.js (FX, shot). A skill missing here
// throws a plain orb or arrow, or swings a plain slash, in its damage colour.
const BG_SKILL_LOOK = {
    spark: { color: "#fff59a", shot: "spark", wobble: 4, trail: "#fff59a", hit: "zap" },
    frostbolt: { color: "#9fdcff", shot: "frostbolt", trail: "#e6f6ff", hit: "frostBurst" },
    fireball: { color: "#ff7a2c", shot: "fireball", trail: "#ff9a3c", hit: "explode", shake: .75 },
    essenceDrain: { color: "#7dff9a", shot: "wisp", wobble: 6, trail: "#9a5cff", hit: "siphon" },
    freezeSnap: { color: "#9fdcff", cast: "frostOrb", lead: 260, hit: "novaBurst", shake: 1 },
    firestorm: { color: "#ff7a2c", cast: "meteors", lead: 240, hit: "fireBlasts", shake: 1 },
    plagueNova: { color: "#8fdc5a", cast: "plague", lead: 150 },
    stormLance: { color: "#8cc8ff", cast: "lance", lead: 45, hit: "zap", shake: .5 },
    frenzy: { color: "#5fd36f", shot: "arrow", trail: "#5fd36f", hit: "pop" },
    lightningArrow: { color: "#fff59a", shot: "boltArrow", trail: "#fff59a", hit: "skyBolts" },
    tornadoShot: { color: "#d8e4f0", shot: "arrow", trail: "#d8e4f0", hit: "tornado" },
    hoarfrostArrow: { color: "#cfefff", shot: "iceArrow", trail: "#e6f6ff", hit: "shatter", shake: .5 },
    toxicRain: { color: "#8fdc5a", cast: "rain", lead: 260, hit: "spores" },
    iceShot: { color: "#9fdcff", shot: "iceArrow", trail: "#cfefff", hit: "iceCone" },
    arrowhail: { color: "#e8e0d0", shot: "arrow", trail: "#e8e0d0", hit: "pop" },
    viperStrike: { color: "#7fdc5a", hit: "fangs" },
    whirlingBlades: { color: "#e6ecf4", hit: "whirl" },
    rendingSlice: { color: "#e8dcc0", hit: "lacerate" },
    heavyStrike: { color: "#fff0c8", hit: "cleave", shake: 1 },
    boneRend: { color: "#e8dcc0", hit: "rake" },
    shieldBash: { color: "#ffe9a8", hit: "bash", shake: 1 },
    moltenStrike: { color: "#ff7a2c", hit: "magma", shake: .5 },
    sunder: { color: "#ffc070", cast: "fissure", lead: 200, hit: "eruption", shake: 1.5 },
    frostquakeSlam: { color: "#cfefff", hit: "spikes", shake: 1.5 },
    glacialHammer: { color: "#9fdcff", hit: "iceSlam", shake: 1 },
    riposte: { color: "#ffd76a", hit: "riposte" },
    bloodfireSlam: { color: "#ff5a3a", hit: "bloodfire", shake: 1.5 }
};

const bg = {
    prefs: {}, canvas: null, ctx: null, topCanvas: null, top: null, glCanvas: null, noGL: false, w: 480, h: BG_MIN_H, k: 1, seen: false, frame: 0, now: 0, last: 0,
    cursor: 0, timers: [], packs: [], floats: [], parts: [], shots: [], rings: [], fx: [], shake: null, drops: [], bark: null, collecting: null,
    hero: { x: 0, anim: null, hurt: 0, pending: 0, target: null, shown: null, lastHp: 0, lastEs: 0, gain: 0, esGain: 0, flushAt: 0 },
    killGap: 1500, lastKill: 0, death: 0, levelUp: 0, backdrop: null, backdropKey: "", area: "", buffKey: "",
    fps: { frames: 0, work: 0, since: 0, text: "" }
};

// ----- Setup, preferences and controls -----
function bgInit() {
    bg.canvas = el("bgCanvas");
    bg.ctx = bg.canvas.getContext("2d");
    bg.topCanvas = el("bgTopCanvas");
    bg.top = bg.topCanvas.getContext("2d");
    bg.glCanvas = el("bgSpriteCanvas");
    // Sprites need WebGL; without it the stage stays off with a short notice, and the pack shows as bars.
    bg.noGL = !pixiSupported();
    if (!bg.noGL) bgGlInit(bg.glCanvas, () => { if (bgGl.failed) bg.noGL = true; bgResize(); bgApply() });
    try { bg.prefs = JSON.parse(localStorage.getItem(BG_PREFS)) || {} } catch { bg.prefs = {} }
    new ResizeObserver(bgResize).observe(bg.canvas);
    bg.io = new IntersectionObserver(entries => { bg.seen = entries[entries.length - 1].isIntersecting; bgWake() });
    bg.io.observe(bg.canvas);
    // A minimized window can leave the observer's last word as "not seen"; observing again reports the stage afresh.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { bg.io.unobserve(bg.canvas); bg.io.observe(bg.canvas) } bgWake() });
    [bg.canvas, bg.topCanvas].forEach(canvas => canvas.addEventListener("contextrestored", bgFreshCanvases));
    el("bgMinButton").addEventListener("click", () => bgSet("min", !bg.prefs.min));
    el("bgMaxButton").addEventListener("click", () => bgSet("max", !bg.prefs.max));
    el("bgSettingsButton").addEventListener("click", () => openSettings("Battleground"));
    const setMore = open => { el("bgMore").hidden = !open; el("bgMoreButton").setAttribute("aria-expanded", open) };
    el("bgMoreButton").addEventListener("click", () => setMore(el("bgMore").hidden));
    el("bgMore").addEventListener("click", () => setMore(false));
    document.addEventListener("click", event => { if (!event.target.closest("#bgMore, #bgMoreButton")) setMore(false) });
    onSetting(key => { if (["reduceMotion", "reduceEffects", "uncapped", "showFps", "bgOff"].includes(key)) bgApply() });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && bg.prefs.max) bgSet("max", false) });
    bgApply()
}
if (hasRealPage()) document.addEventListener("DOMContentLoaded", bgInit);

// bg.prefs holds Minimize / Maximize; the stage's settings (Reduce effects, Screen shake...) are in Settings (js/settings.js).
function bgSet(key, value) {
    bg.prefs[key] = value;
    try { localStorage.setItem(BG_PREFS, JSON.stringify(bg.prefs)) } catch {}
    bgApply()
}

const bgOn = () => Boolean(bg.canvas) && !bg.noGL && !setting("bgOff") && !bg.prefs.min;
const bgDrawing = () => bgOn() && bg.seen && !document.hidden && Boolean(bgGl.renderer);

function bgApply() {
    const on = bgOn();
    el("combatView").classList.toggle("bg-max", on && Boolean(bg.prefs.max));
    if (typeof syncPageState === "function") syncPageState(); // events.js
    document.querySelector(".battle-column").classList.toggle("bg-live", on);
    el("bgStage").classList.toggle("bg-collapsed", !on);
    el("bgMinButton").textContent = bg.prefs.min ? "Show Battleground" : "Minimize";
    el("bgMinButton").hidden = Boolean(setting("bgOff")) || bg.noGL;
    el("bgMoreButton").hidden = bg.noGL;
    el("bgNoGL").hidden = !bg.noGL;
    el("bgMaxButton").hidden = !on;
    el("bgMaxButton").textContent = bg.prefs.max ? "Restore" : "Maximize";
    // Restore / Show Battleground sit beside Speed Up while they apply, so the way back is never hidden in the menu.
    [["bgMaxButton", bg.prefs.max], ["bgMinButton", bg.prefs.min]].forEach(([id, out]) => (out ? el("bgMoreButton").parentNode : el("bgMore")).insertBefore(el(id), out ? el("bgMoreButton") : null));
    bg.backdropKey = "";
    bgReset();
    bgWake();
    if (typeof globesApply === "function") globesApply() // the combat globes show only while the Battleground is on
}

function bgResize() {
    const width = bg.canvas.clientWidth, height = bg.canvas.clientHeight;
    if (!width || !height) return;
    bg.dpr = (devicePixelRatio || 1) * uiZoom;
    bg.canvas.width = bg.topCanvas.width = Math.round(width * bg.dpr);
    bg.canvas.height = bg.topCanvas.height = Math.round(height * bg.dpr);
    bgGlResize(bg.canvas.width, bg.canvas.height);
    bg.h = Math.max(BG_MIN_H, height / 2.3);
    bg.k = height / bg.h;
    bg.w = width / bg.k;
    bg.backdropKey = ""
}

// The browser may drop canvas memory while the window is minimized or the tab is hidden, and the stage then drew
// black until a resize rebuilt it. Each resume, a restored drawing context, or a context found lost mid-fight
// revives the stage canvases and starts the backdrop and sprite canvases afresh. (PixiJS restores its own WebGL.)
function bgFreshCanvases() {
    reviveCanvas(bg.canvas);
    reviveCanvas(bg.topCanvas);
    bg.backdrop = null;
    bg.backdropKey = "";
    bgGlFresh()
}

// Starts the frame loop when the stage can be seen, and stops it (forgetting the fight in progress) when it can't.
function bgWake() {
    if (bgDrawing()) {
        if (!bg.frame) { bgFreshCanvases(); bg.last = performance.now(); bg.frame = requestAnimationFrame(bgFrame) }
    } else {
        cancelAnimationFrame(bg.frame);
        bg.frame = 0;
        bgReset()
    }
}

function bgReset() {
    Object.assign(bg, { timers: [], packs: [], floats: [], parts: [], shots: [], rings: [], fx: [], shake: null, bark: null, collecting: null, cursor: 0, levelUp: 0 });
    Object.assign(bg.hero, { anim: null, hurt: 0, pending: 0, target: null, shown: null, gain: 0, esGain: 0 })
}

// ----- Timing -----
const bgBeat = () => 1000 / gameSpeed;
const bgEase = p => 1 - (1 - p) ** 3;
const bgLater = (ms, fn) => bg.timers.push({ at: performance.now() + ms, fn });
// Queues an event: one tick's events play one after another, but never more than a beat behind the game.
function bgSchedule(fn) {
    const now = performance.now();
    bg.cursor = Math.min(Math.max(bg.cursor, now), now + bgBeat());
    bg.timers.push({ at: bg.cursor, fn });
    bg.cursor += 110 / gameSpeed
}
const bgSwingDur = () => clamp(getSkillInterval(getSkillStats(player.skill)) / gameSpeed * .85, 110, 380);
const bgDeathDur = () => clamp(bg.killGap * .4, 180, 480);
const bgWalkDur = () => setting("reduceMotion") ? 200 : clamp(bg.killGap * .3, 140, 520);

// ----- Layout -----
const bgGround = () => bg.h - BG_FLOOR;
const bgPackX = () => bg.w / 2 + 50;
function bgHeroStyle() {
    const skill = skills[player.skill];
    return skill?.minion ? "army" : skill?.type === "spell" ? "spell" : BOWS.includes(getEquippedItem("weapon")?.type) ? "bow" : "melee"
}
// Melee stands just in front of the pack (further back from a big boss); ranged and casters keep their distance.
function bgHeroHome() {
    if (bgHeroStyle() !== "melee") return bgPackX() - 175;
    const view = enemy && bg.packs.find(v => v.foe === enemy);
    return bgPackX() - Math.max(56, view?.members.length === 1 ? view.art.w * .55 + 4 : 0)
}
// Unique maps have their own backdrop (bgArt.MAP_BACKDROPS); other maps use their biome's. The Sentinel fights before the Labyrinth wall.
const bgArea = () => { const run = player.mapRun; return !run ? (enemy?.gate === "labyrinthSentinel" ? "gate:labyrinthSentinel" : player.zone) : run.depths ? "depths" : bgArt.MAP_BACKDROPS[run.uniqueMapKey] ? `um:${run.uniqueMapKey}` : `${run.mindscape ? "ms" : "lab"}:${labyrinthBiomes[run.biome]?.zone || "wastes"}` };

function bgView(foe) {
    let view = bg.packs.find(entry => entry.foe === foe);
    if (!view && foe) {
        const life = packBarLife(foe), art = bgArt.forFoe(foe);
        view = { foe, art, life: [...life], hook: [...life], share: foe.maxHp / life.length, pending: 0, state: "waiting", enterAt: 0, leaveAt: 0, killed: false, lastDead: 0,
            members: life.map(value => ({ dead: value <= 0, dieAt: -1e9, flash: -1e9, anim: null, bar: value, seed: Math.random() * 9 })) };
        bg.packs.push(view)
    }
    return view
}

function bgSpot(view, i) {
    const single = view.members.length === 1,
        [dx, dy] = single ? [24, 0] : BG_PACK_SPOTS[i] || [i * 30, 0],
        s = view.art.scale,
        enter = view.state === "waiting" ? 0 : setting("reduceMotion") ? 1 : bgEase(clamp((bg.now - view.enterAt) / bgWalkDur(), 0, 1));
    return { x: bgPackX() + dx * Math.min(1.25, s) + (1 - enter) * (bg.w - bgPackX() + 60), y: bgGround() + dy * .65, enter }
}
const bgCenter = view => { const spots = view.members.map((m, i) => bgSpot(view, i)); return { x: spots.reduce((s, p) => s + p.x, 0) / spots.length, y: bgGround() } };

function bgApplyLife(view, life) {
    life.forEach((value, i) => {
        const member = view.members[i];
        if (!member) return;
        view.life[i] = value;
        if (value <= 0 && !member.dead) {
            member.dead = true;
            member.dieAt = bg.now;
            view.lastDead = i;
            bgDeathFx(view, i)
        } else if (value > 0 && member.dead) member.dead = false
    })
}

// ----- Hooks (called by the game) -----
// showFloatText: every floating number or word, for both sides, comes through here while the stage is on.
function bgFloat(layerId, text, kind) {
    if (!bg.frame || !player) return;
    if (layerId === "enemyFloatText") {
        const view = enemy && bgView(enemy);
        if (!view) return;
        const life = packBarLife(enemy),
            struck = life.map((value, i) => value < view.hook[i] - 1e-6 ? i : -1).filter(i => i >= 0);
        view.hook = life;
        view.pending++;
        const bolt = castBolt;
        bgSchedule(() => (kind === "" || kind === "crit" ? bgStrike : bgPackWords)(view, life, struck, text, kind, bolt));
        return
    }
    const snap = { hp: player.hp, es: player.es, mana: player.mana },
        view = enemy && bgView(enemy),
        swing = kind.includes("taken") || text === "Evade" || text === "Block";
    bg.hero.pending++;
    bgSchedule(() => swing && view && view.state === "alive" ? bgMonsterStrike(view, () => bgHeroHit(snap, text, kind)) : bgHeroHit(snap, text, kind))
}

function bgKill(foe, gold) {
    if (!bg.frame) return;
    const view = bgView(foe), kill = { view, gold, drops: [] }, now = performance.now();
    view.killed = true;
    bg.killGap = bg.killGap * .75 + Math.min(4000, now - bg.lastKill) * .25;
    bg.lastKill = now;
    // Drops rolled by this kill (same task) ride along with it.
    bg.collecting = kill;
    Promise.resolve().then(() => bg.collecting = null);
    bgSchedule(() => bgSettled(view, () => bgPlayKill(kill)))
}

function bgDrop(drop) { if (bg.collecting) bg.collecting.drops.push(drop) }

function bgBark(id, lines) {
    if (!bgOn() || (id !== "heroBark" && id !== "enemyBark")) return false;
    bg.bark = { who: id === "heroBark" ? "hero" : enemy, text: pickLine(lines), at: performance.now(), until: performance.now() + BARK_SECONDS * 1000 };
    return true
}

function bgLevelUp() { if (bg.frame) bg.levelUp = performance.now() }

// Dying plays out on the stage for a moment before Town.
function bgDeath(then) {
    if (!bg.frame) return then();
    bg.death = performance.now();
    setTimeout(() => { bg.death = 0; if (!player.combatActive) then() }, 1500)
}

// ----- Event playback -----
function bgSettled(view, fn) { view.pending > 0 ? bgLater(40, () => bgSettled(view, fn)) : fn() }

const bgTagColor = (text, fallback = "#ecd9a0") => BG_TAGS[(text.match(/\{([a-z]+):/) || [])[1]] || fallback;

// bolt: which bolt of the cast this hit is. Later bolts fly from the same swing instead of starting a new one.
function bgStrike(view, life, struck, text, kind, bolt = 0) {
    const style = bgHeroStyle(), crit = kind === "crit", own = BG_SKILL_LOOK[player.skill],
        look = own || { color: bgTagColor(text), shot: { bow: "arrow", spell: "orb" }[style], hit: style === "melee" ? "cleave" : "pop" },
        color = look.color,
        target = struck[0] ?? Math.max(0, view.members.findIndex(m => !m.dead)),
        land = () => {
            bgApplyLife(view, life);
            (struck.length ? struck : [target]).forEach(i => view.members[i] && (view.members[i].flash = bg.now));
            const spot = bgSpot(view, target);
            bgText(spot.x, spot.y - view.art.h * .6, text, crit ? "crit" : "hit");
            bgImpact(view, target, struck, color, crit, !own);
            view.pending--
        };
    if (style === "army") return bgArmyVolley(view, target, bgTagColor(text), land);
    const dur = bgSwingDur();
    if (!bolt) bg.hero.anim = { style, start: bg.now, dur, color };
    bgLater(dur * (style === "melee" ? .45 : .5), () => bgCast(look, view, struck.length ? struck : [target], crit, land, bolt))
}

// Releases a skill's look: its projectiles or cast effect, then its hit effect and jolt where it lands.
// Multi-bolt skills (Spark, Barrage) come through here once per bolt (bolt = its index in the cast):
// each bolt is one projectile, the bolts fan out over the struck monsters, and only the first bursts on all of them.
function bgCast(look, view, hit, crit, land, bolt = 0) {
    if (bolt) hit = [hit[bolt % hit.length]];
    const e = { from: bgHeroHand(), hero: bgHeroChest(), pts: hit.map(i => bgChest(view, i)), feet: hit.map(i => bgSpot(view, i)), c: bgCenter(view), h: Math.max(36, view.art.h), s: crit ? 1.3 : 1, color: look.color, ramp: enemy?.beam || 1 },
        impact = () => {
            land();
            if (look.hit) bgFx(look.hit, e);
            if (look.shake && !setting("reduceMotion") && setting("screenShake") > 0) bg.shake = { at: bg.now, mag: look.shake * e.s * setting("screenShake") }
        };
    if (look.cast) { bgFx(look.cast, e); return bgLater(look.lead || 0, impact) }
    if (!look.shot) return impact();
    bgShot(e.from, () => bgChest(view, hit[0]), look.shot, look.color, impact, look)
}

function bgFx(name, e) {
    const def = bgArt.FX[name];
    if (!def) return;
    if (bg.fx.length >= BG_MAX_FX) bg.fx.shift();
    const fx = { ...e, def, start: bg.now, seed: 1 + Math.floor(Math.random() * 1e6) };
    bg.fx.push(fx);
    if (def.burst && !setting("reduceEffects")) def.burst(fx, bgParticle)
}

function bgPackWords(view, life, struck, text, kind) {
    bgApplyLife(view, life);
    const c = bgCenter(view);
    bgText(c.x + (Math.random() - .5) * 40, c.y - view.art.h - 14, text, kind === "dot" ? "dot" : "word");
    view.pending--
}

function bgMonsterStrike(view, land) {
    const standing = view.members.map((m, i) => m.dead ? -1 : i).filter(i => i >= 0),
        i = standing[Math.floor(Math.random() * standing.length)];
    if (i === undefined) return land();
    const member = view.members[i], dur = clamp(bgBeat() * .5, 200, 460);
    if (view.art.ranged) {
        member.anim = { kind: "cast", start: bg.now, dur };
        return bgLater(dur * .4, () => { const spot = bgSpot(view, i); bgShot({ x: spot.x - 12, y: spot.y - view.art.h * .7 }, bgHeroChest, "orb", view.art.glow, land) })
    }
    const leap = bgHeroStyle() !== "melee" && !setting("reduceMotion");
    member.anim = { kind: leap ? "leap" : "lunge", start: bg.now, dur: leap ? dur * 1.25 : dur };
    bgLater(member.anim.dur * .5, land)
}

function bgHeroHit(snap, text, kind) {
    const hero = bg.hero, taken = kind.includes("taken"), head = bgGround() - 74;
    hero.pending = Math.max(0, hero.pending - 1);
    hero.target = snap;
    if (taken) { hero.hurt = bg.now; bgText(hero.x - 4, head, `-${text}`, kind.includes("crit") ? "takenCrit" : "taken") }
    else bgText(hero.x, head, text, "word")
}

function bgPlayKill(kill) {
    const { view } = kill;
    bgApplyLife(view, view.life.map(() => 0));
    view.state = "dying";
    const origin = bgSpot(view, view.lastDead);
    kill.drops.forEach((drop, n) => bgLater(n * 70, () => bgAddDrop(drop, origin)));
    if (kill.gold > 0) bgGold(kill.gold)
}

function bgArmyVolley(view, target, color, land) {
    bg.hero.anim = { style: "army", start: bg.now, dur: 260, color };
    const army = armyState(), ranged = army.type !== "skeletons";
    bg.armyStrike = { start: bg.now, dur: 300, target, ranged };
    if (!ranged) return bgLater(150, land);
    bgLater(120, () => {
        for (let n = 0; n < Math.min(3, armyCount()); n++) bgShot(bgMinionHand(n, army.type), () => bgChest(view, target), "orb", color, n ? null : land)
    })
}

// ----- Effects -----
const bgHeroHand = () => ({ x: bg.hero.x + 14, y: bgGround() - 40 });
const bgHeroChest = () => ({ x: bg.hero.x, y: bgGround() - 38 });
function bgChest(view, i) { const spot = bgSpot(view, i); return { x: spot.x, y: spot.y - view.art.h * .5 } }
// Where a minion's spell leaves: the Mage's staff orb or the Wraith's reaching hand (sprites drawn at .55 scale).
function bgMinionHand(n, type) { const spot = bgMinionSpot(n); return type === "mages" ? { x: spot.x + 4.5, y: spot.y - 30 } : { x: spot.x + 11, y: spot.y - 18 } }
function bgMinionSpot(n) { return { x: bg.hero.x - 26 - (n % 3) * 15, y: bgGround() + 8 - Math.floor(n / 3) * 9 - (n % 2) * 5 } }

function bgShot(from, to, kind, color, done, look = {}) {
    const end = to();
    bg.shots.push({ from, to, kind, color, done, trail: look.trail, wobble: look.wobble || 0, seed: Math.random() * 9, start: bg.now, dur: clamp(Math.hypot(end.x - from.x, end.y - from.y) * 1.1 / gameSpeed, 90, 300) })
}

function bgParticle(x, y, color, { vx = 0, vy = -20, life = 600, size = 1.6, gravity = 0, spread = 30 } = {}) {
    if (setting("reduceEffects") || bg.parts.length >= BG_MAX_PARTS) return;
    bg.parts.push({ x, y, vx: vx + (Math.random() - .5) * spread, vy: vy + (Math.random() - .5) * spread, born: bg.now, life, color, size, gravity })
}

// Sparks at the target on every hit; the plain ring only for skills without a look of their own (and minions).
function bgImpact(view, target, struck, color, crit, plain = true) {
    const at = bgChest(view, target), skill = getSkillStats(player.skill);
    for (let n = crit ? 10 : 5; n > 0; n--) bgParticle(at.x, at.y, color, { vx: 40, vy: -10, spread: crit ? 110 : 70, life: 380 });
    if (!plain) return;
    if (struck.length > 1 && skill.target === "aoe" && !bg.rings.some(ring => bg.now - ring.start < 200)) bg.rings.push({ x: bgCenter(view).x, y: bgGround() - 6, color, start: bg.now, dur: 360, r: 34 + struck.length * 12 });
}

function bgDeathFx(view, i) {
    const spot = bgSpot(view, i);
    for (let n = 0; n < 8; n++) bgParticle(spot.x, spot.y - view.art.h * .4, view.art.dust, { vy: -30, spread: 50, life: 700, size: 2 })
}

function bgText(x, y, text, kind) {
    const style = {
        hit: ["#ffe14d", 12, 900], crit: ["#ffd000", 16, 1100], dot: ["#ffa24a", 9.5, 800], word: ["#d9d4cc", 9.5, 800],
        taken: ["#ff7262", 12, 1000], takenCrit: ["#ff4a3a", 15, 1100], heal: ["#7be08a", 10.5, 900], es: ["#8fe3e8", 10.5, 900], gold: ["#f2c14e", 11, 1100]
    }[kind];
    if (!damageNumberShown(kind)) return; // Settings > Damage numbers
    // Numbers landing close together stack upwards instead of on top of each other.
    const near = ["hit", "crit", "dot"].includes(kind) ? bg.floats.filter(f => f.kind === kind && bg.now - f.born < 260 && Math.abs(f.x - x) < 40).length : 0;
    bg.floats.push({ x: x + (Math.random() - .5) * 22, y: y - near * 11, parts: bgParts(text, style[0]), size: style[1], dur: style[2], born: bg.now, kind });
    if (bg.floats.length > BG_MAX_FLOATS) bg.floats.shift()
}

function bgParts(text, base) {
    const parts = [];
    let last = 0;
    text.replace(DAMAGE_TAG, (match, type, part, at) => {
        if (at > last) parts.push([text.slice(last, at), base]);
        parts.push([part, BG_TAGS[type] || base]);
        last = at + match.length
    });
    if (last < text.length) parts.push([text.slice(last), base]);
    return parts
}

// Gold from kills close together adds up in one popup.
function bgGold(amount) {
    const recent = bg.floats.find(f => f.kind === "gold" && bg.now - f.born < 350);
    if (recent) { recent.amount += amount; recent.parts = [[`+${recent.amount.toLocaleString()}g`, "#f2c14e"]]; return }
    bgText(bg.hero.x - 26, bgGround() - 92, `+${amount.toLocaleString()}g`, "gold");
    bg.floats[bg.floats.length - 1].amount = amount
}

function bgAddDrop(drop, origin) {
    const live = bg.drops.filter(d => !d.fadeAt);
    if (live.length >= BG_MAX_DROPS) live[0].fadeAt = bg.now;
    let spot;
    for (let tries = 0; tries < 10; tries++) {
        spot = { x: bgPackX() - 25 - Math.random() * 140, y: bgGround() + 8 + Math.random() * 30 };
        if (!live.some(d => Math.hypot(d.x - spot.x, (d.y - spot.y) * 1.6) < 26)) break
    }
    const grand = grandDropKind(drop);
    bg.drops.push({ ...drop, ...spot, grand, ox: origin.x, oy: origin.y - 24, born: bg.now });
    if (grand) bgLater(450, () => bgGrandMoment(grand))
}

// A grand drop (see GRAND_DROPS) has landed: the stage darkens round it for a few seconds; Legendaries and Reflected
// Motes also glow round its edge in their colour (.bg-grand in styles.css).
function bgGrandMoment(kind) {
    const stage = el("bgStage"), veil = document.createElement("div");
    stage.querySelector(".bg-grand")?.remove();
    veil.className = `bg-grand grand-${kind}${GRAND_DROPS[kind].edge ? " grand-edge" : ""}`;
    veil.addEventListener("animationend", event => { if (event.animationName === "bg-grand-out") veil.remove() });
    stage.append(veil)
}

// ----- Per-frame -----
// Draws at most 60 frames a second (a 144 Hz screen would otherwise draw 144) unless Uncapped frame rate is on.
function bgFrame(t) {
    bg.frame = 0;
    if (!bgDrawing()) return bgReset();
    bg.frame = requestAnimationFrame(bgFrame);
    const gap = t - bg.last;
    if (!setting("uncapped") && gap < BG_FRAME - 1) return;
    bg.last = setting("uncapped") || gap > BG_FRAME * 2 ? t : bg.last + BG_FRAME;
    const start = performance.now();
    if (canvasLost(bg.canvas) || canvasLost(bg.topCanvas) || canvasLost(bg.backdrop) || bgGlLost()) bgFreshCanvases();
    bg.now = t;
    const due = bg.timers.filter(timer => timer.at <= t);
    bg.timers = bg.timers.filter(timer => timer.at > t);
    due.sort((a, b) => a.at - b.at).forEach(timer => timer.fn());
    if (player) { bgSync(); bgDraw() }
    bgFps(t, performance.now() - start)
}

// Show FPS: frames drawn in the last half second, and the average time each took to work out and draw.
function bgFps(t, work) {
    const fps = bg.fps;
    fps.frames++;
    fps.work += work;
    if (t - fps.since >= 500) {
        fps.text = fps.since ? `${Math.round(fps.frames * 1000 / (t - fps.since))} fps · ${(fps.work / fps.frames).toFixed(1)} ms` : "";
        Object.assign(fps, { frames: 0, work: 0, since: t });
        const box = el("bgMoreButton").parentNode, c = bg.canvas; // beside the ⚙ (and Restore), wherever they sit
        fps.x = (box.offsetLeft - c.offsetLeft - 8) / bg.k;
        fps.y = (box.offsetTop - c.offsetTop + box.offsetHeight / 2) / bg.k
    }
}

function bgSync() {
    const now = bg.now, hero = bg.hero, area = bgArea();
    if (area !== bg.area) { bg.area = area; bg.drops = [] }
    if (enemy) bgView(enemy);
    bg.packs.forEach(view => {
        const current = view.foe === enemy;
        if (current && !view.pending && !view.killed && view.state !== "dying") {
            const life = packBarLife(enemy), before = view.life.reduce((s, v) => s + v, 0), after = life.reduce((s, v) => s + v, 0);
            if (view.state === "alive" && after - before > enemy.maxHp * .005) { const c = bgCenter(view); bgText(c.x, c.y - view.art.h - 14, `+${formatBig(Math.round(after - before))}`, "heal") }
            bgApplyLife(view, life);
            view.hook = life
        }
        // A pack walks in once per spawn: one seen before the stage was hidden (a window over it) stands in place on return.
        if (view.state === "waiting" && !bg.packs.some(other => other !== view && other.state === "alive")) { view.state = "alive"; view.enterAt = bg.entered === view.foe ? -1e9 : now; bg.entered = view.foe }
        if (view.state === "alive" && !current && !view.killed && !view.pending) { view.state = "leaving"; view.leaveAt = now }
        view.members.forEach((m, i) => m.bar += ((view.life[i] || 0) / view.share - m.bar) * .25);
        if (view.state === "dying" && view.members.every(m => m.dead && now - m.dieAt > bgDeathDur())) view.state = "gone";
        if (view.state === "leaving" && now - view.leaveAt > 450) view.state = "gone"
    });
    bg.packs = bg.packs.filter(view => view.state !== "gone");

	// Ensure hero object exists before reading/setting properties to it
	if (!hero) hero = {};

	// Your bars hold at the last hit shown until the queued hits have played, then follow the game.
	const live = { hp: player.hp, es: player.es, mana: player.mana };
	if (!hero.pending || !hero.target) hero.target = live; // a settings change mid-hit leaves no target
	if (bg.death) hero.target = { hp: 0, es: 0, mana: hero.target?.mana || 0 }; // Added optional chaining & fallback
	hero.shown ||= { ...hero.target };
	["hp", "es", "mana"].forEach(key => hero.shown[key] += (hero.target[key] - hero.shown[key]) * .25);
	hero.x += ((bgHeroHome() || 0) - hero.x) * (hero.x ? .08 : 1);
    // Recovery (regeneration, leech, Life and Energy Shield on kill...) shows as one green number about twice a second.
    if (player.combatActive && !bg.death) {
        if (player.hp > hero.lastHp) hero.gain += player.hp - hero.lastHp;
        if (player.es > hero.lastEs) hero.esGain += player.es - hero.lastEs;
        if (now >= hero.flushAt) {
            if (hero.gain >= Math.max(1, getMaxHp() * .004)) bgText(hero.x + 22, bgGround() - 60, `+${formatBig(Math.round(hero.gain))}`, "heal");
            if (hero.esGain >= Math.max(1, getMaxEs() * .004)) bgText(hero.x + 22, bgGround() - 48, `+${formatBig(Math.round(hero.esGain))}`, "es");
            hero.gain = hero.esGain = 0;
            hero.flushAt = now + 500
        }
    }
    hero.lastHp = player.hp;
    hero.lastEs = player.es;
    bgStatusFx();
    bgBuffBar()
}

// Your buffs and debuffs along the top of the stage: icon, stacks and seconds left, with the Buffs list's hover text.
function bgBuffBar() {
    const shown = {};
    player.buffs.forEach(buff => {
        const group = buff.key.startsWith("hh:") ? "hh" : buff.key; // every mod stolen by Laak's Logic shares one box
        if (!BG_BUFF_ICONS[group]) return;
        const info = shown[group] ||= { stacks: 0, remaining: 0, keys: [] };
        info.stacks++;
        info.remaining = Math.max(info.remaining, Math.ceil(buff.remaining));
        if (!info.keys.includes(buff.key)) info.keys.push(buff.key)
    });
    const key = JSON.stringify(shown);
    if (key === bg.buffKey) return;
    bg.buffKey = key;
    el("bgBuffs").innerHTML = Object.entries(shown).map(([buff, info]) => `<span class="bg-buff${BG_DEBUFFS.includes(buff) ? " debuff" : ""}" data-tip="${escapeHtml(info.keys.map(buffTooltip).join("\n"))}"><span class="bg-buff-icon"><img src="icons/${BG_BUFF_ICONS[buff]}.png" alt="">${info.stacks > 1 ? `<b>${info.stacks}</b>` : ""}</span><small>${info.remaining}s</small></span>`).join("")
}

// Ailments and buffs that shed particles: a few per second, never a storm.
function bgStatusFx() {
    if (setting("reduceEffects") || Math.random() > .35) return;
    const view = enemy && bg.packs.find(v => v.foe === enemy && v.state === "alive");
    if (view) {
        const dots = kind => enemy.dots?.some(dot => dot.kind === kind);
        view.members.forEach((m, i) => {
            if (m.dead || Math.random() > .5) return;
            const spot = bgSpot(view, i), h = view.art.h, x = spot.x + (Math.random() - .5) * 18;
            if (dots("ignite")) bgParticle(x, spot.y - h * .5, "#ff8a3c", { vy: -38, spread: 14, life: 520, size: 1.8 });
            if (dots("poison")) bgParticle(x, spot.y - h * .6, "#7fdc5a", { vy: -18, spread: 10, life: 700, size: 1.5 });
            if (dots("bleed") || dots("bloodedBleed")) bgParticle(x, spot.y - h * .55, "#c0202a", { vy: 10, gravity: 140, spread: 8, life: 600, size: 1.5 });
            if (statusStacks("shock")) bgParticle(x, spot.y - h * Math.random(), "#fff6a0", { vy: 0, spread: 60, life: 160, size: 1.3 })
        })
    }
    if (buffStacks("overloadShock")) bgParticle(bg.hero.x, bgGround() - 40, "#fff6a0", { vy: 0, spread: 60, life: 160, size: 1.3 })
}

// ----- Drawing -----
// Three layers: backdrop, loot, ground marks, shadows and auras below (bg.ctx); sprites on PixiJS (bgSprite);
// effects, numbers, bars, names and barks on top (bg.top). A sprite's own extras go below or on top of it the same way.
function bgDraw() {
    const { ctx, top } = bg, k = bg.k * bg.dpr, now = bg.now, ground = bgGround();
    let sx = 0, sy = 0;
    if (bg.shake) {
        const left = 1 - (now - bg.shake.at) / 180;
        if (left <= 0) bg.shake = null;
        else { sx = (Math.random() - .5) * 2 * bg.shake.mag * left; sy = (Math.random() - .5) * 2 * bg.shake.mag * left }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    bgBackdrop();
    top.setTransform(1, 0, 0, 1, 0, 0);
    top.clearRect(0, 0, bg.topCanvas.width, bg.topCanvas.height);
    [ctx, top].forEach(layer => { layer.setTransform(k, 0, 0, k, 0, 0); layer.translate(sx, sy) });
    bgGlBegin();
    // Loot on the ground (labels come later, over the sprites).
    bg.drops.forEach(d => { if (!d.fadeAt && now - d.born > BG_DROP_LIFE) d.fadeAt = now });
    bg.drops = bg.drops.filter(d => !d.fadeAt || now - d.fadeAt < 300);
    bg.drops.forEach(d => bgArt.drop(ctx, d, bgDropPos(d), now, d.fadeAt ? 1 - (now - d.fadeAt) / 300 : 1));
    bgDrawFx(true);
    // Sprites, back to front.
    const sprites = [];
    bg.packs.forEach(view => view.members.forEach((m, i) => sprites.push({ y: bgSpot(view, i).y, draw: () => bgDrawMember(view, i) })));
    sprites.push({ y: ground + .1, draw: bgDrawHero });
    if (bgHeroStyle() === "army" && !bg.death) for (let n = 0; n < Math.min(armyCount(), MINION_SHOWN); n++) { const spot = bgMinionSpot(n); sprites.push({ y: spot.y, draw: () => bgDrawMinion(n, spot) }) }
    sprites.sort((a, b) => a.y - b.y).forEach(sprite => sprite.draw());
    bgGlEnd(sx * k, sy * k, now);
    bgDrawShots();
    bgDrawFx(false);
    bgDrawRings();
    bgDrawParts();
    top.translate(-sx, -sy); // text and bars hold still while the scene shakes
    bgDrawFloats(); // under names, bars, drop labels and barks
    bg.packs.forEach(bgDrawPackBars); // your Life, Mana and Energy Shield show on the combat globes
    const placed = [];
    bg.drops.forEach(d => bgArt.dropLabel(top, d, bgDropPos(d), now, placed));
    bgDrawBark();
    bgDrawOverlay();
    if (setting("showFps") && bg.fps.text) {
        top.setTransform(k, 0, 0, k, 0, 0);
        top.font = "9px Georgia, serif";
        top.textAlign = "right";
        top.textBaseline = "middle";
        top.lineWidth = 3;
        top.lineJoin = "round";
        top.strokeStyle = "rgba(0,0,0,.85)";
        top.fillStyle = "#cbbfae";
        top.strokeText(bg.fps.text, bg.fps.x, bg.fps.y);
        top.fillText(bg.fps.text, bg.fps.x, bg.fps.y);
        top.textBaseline = "alphabetic"
    }
}

function bgBackdrop() {
    const key = `${bg.area}|${bg.canvas.width}x${bg.canvas.height}`;
    if (key !== bg.backdropKey) {
        bg.backdropKey = key;
        bg.backdrop ||= document.createElement("canvas");
        bg.backdrop.width = bg.canvas.width;
        bg.backdrop.height = bg.canvas.height;
        const b = bg.backdrop.getContext("2d"), k = bg.k * bg.dpr;
        b.setTransform(k, 0, 0, k, 0, 0);
        bgArt.backdrop(b, bg.w, bg.h, bgGround(), bg.area)
    }
    bg.ctx.drawImage(bg.backdrop, 0, 0)
}

function bgDropPos(d) {
    const p = clamp((bg.now - d.born) / 450, 0, 1);
    if (p >= 1 || setting("reduceMotion")) return { x: d.x, y: d.y, landed: p >= 1, alpha: setting("reduceMotion") ? p : 1 };
    return { x: d.ox + (d.x - d.ox) * p, y: d.oy + (d.y - d.oy) * p - Math.sin(Math.PI * p) * 46, landed: false, alpha: 1, spin: p }
}

// One sprite, optionally tinted (hit flash, Frozen, Poisoned...): drawn live into its own canvas, finished on the GPU.
function bgSprite(draw, x, y, { scale = 1, flip = false, tint = null, alpha = 1, rot = 0, h = 60, plain = false } = {}) {
    if (alpha <= 0) return;
    const k = bg.k * bg.dpr, box = Math.max(160, h * 2.2) * scale, px = Math.ceil(box * k), slot = bgGlSlot(px, bg.now), sc = slot.ctx;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = "source-over";
    sc.globalAlpha = 1;
    sc.clearRect(0, 0, px, px);
    sc.setTransform(k * scale * (flip ? -1 : 1), 0, 0, k * scale, px / 2, px * .85);
    sc.rotate(flip ? -rot : rot);
    draw(sc);
    const feet = px * .85;
    bgGlSprite(slot, x * k - px / 2, y * k - feet, { top: feet - h * scale * k, feet, unit: k * scale, tint, alpha, plain })
}

function bgShadow(x, y, rx, alpha = .35) {
    const { ctx } = bg;
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 1, rx, rx * .28, 0, 0, Math.PI * 2);
    ctx.fill()
}

function bgDrawMember(view, i) {
    const m = view.members[i], spot = bgSpot(view, i), now = bg.now, art = view.art, current = view.foe === enemy;
    let x = spot.x, y = spot.y, alpha = setting("reduceMotion") ? spot.enter : 1, rot = 0, atk = -1;
    if (view.state === "waiting") return;
    if (m.dead) {
        const p = (now - m.dieAt) / bgDeathDur();
        if (p >= 1) return;
        alpha *= 1 - p;
        y += p * 6;
        rot = -p * .35
    }
    if (view.state === "leaving") alpha *= 1 - clamp((now - view.leaveAt) / 450, 0, 1);
    if (m.anim) {
        const p = (now - m.anim.start) / m.anim.dur;
        if (p >= 1) m.anim = null;
        else {
            atk = p;
            const arc = Math.sin(Math.PI * p);
            if (m.anim.kind === "lunge") x -= 12 * arc;
            if (m.anim.kind === "leap") { x += (bg.hero.x + 30 - spot.x) * arc; y -= 16 * Math.abs(Math.sin(Math.PI * 2 * p)) }
        }
    }
    const frozen = current && statusStacks("freeze"), flash = now - m.flash < 90;
    if (flash && !m.dead) x += 3;
    const tint = flash ? ["#ffffff", .45] : current ? bgPackTint() : null,
        pose = { t: frozen ? m.seed : now / 1000 + m.seed, atk, slow: current && statusStacks("chill"), stagger: current && enemy.staggered };
    if (art.rarity !== "Normal" && !m.dead) bgArt.aura(bg.ctx, x, y, art, now);
    bgShadow(x, y, art.w * .5, .35 * alpha);
    bgSprite(ctx => bgArt.monster(ctx, art, pose), x, y, { scale: art.scale, flip: true, tint, alpha, rot, h: art.h / art.scale });
    if (current && statusStacks("stun") && !m.dead) bgArt.stars(bg.top, x, y - art.h - 4, now)
}

function bgPackTint() {
    if (statusStacks("freeze")) return ["#a8e4ff", .55];
    if (enemy.dots?.some(dot => dot.kind === "poison")) return ["#6fd04a", .28];
    if (statusStacks("chill")) return ["#7cc7ff", .3];
    if (statusStacks("wither") || enemy.dots?.some(dot => dot.kind === "drain")) return ["#9a5cff", .22];
    if (enemy.dots?.some(dot => dot.kind === "bleed" || dot.kind === "bloodedBleed")) return ["#b0101c", .2];
    if (statusStacks("shock")) return ["#fff6a0", .14];
    return null
}

function bgDrawHero() {
    const hero = bg.hero, now = bg.now, ground = bgGround(), style = bgHeroStyle();
    let atk = -1, dx = 0, rot = 0, alpha = 1;
    if (hero.anim) {
        const p = (now - hero.anim.start) / hero.anim.dur;
        if (p >= 1) hero.anim = null;
        else { atk = p; if (style === "melee" && !setting("reduceMotion")) dx = 14 * Math.sin(Math.PI * p) }
    }
    if (bg.death) { const p = clamp((now - bg.death) / 700, 0, 1); rot = -p * 1.35; alpha = 1 - p * .55 }
    const x = hero.x + dx;
    bgArt.heroAura(bg.ctx, x, ground, now, setting("reduceEffects"));
    bgShadow(x, ground, 14);
    const weapon = getEquippedItem("weapon"), off = getEquippedItem("offhand"),
        tint = now - hero.hurt < 120 ? ["#ff3b30", .35] : null;
    bgSprite(ctx => bgArt.hero(ctx, { cls: player.classKey, weapon: weapon?.type, off: off?.type, uniqueWeapon: weapon?.uniqueKey, uniqueOff: off?.uniqueKey, path: player.brilliancePath, style, atk, t: now / 1000, color: hero.anim?.color }), x, ground, { tint, alpha, rot, h: 74 });
    if (!setting("reduceEffects") && !bg.death) bgArt.charges(bg.top, x, ground - 36, now, Object.keys(BG_CHARGES).map(key => [BG_CHARGES[key], Math.min(buffStacks(key), 8)]), player.brilliancePath === "lich" ? BG_CHARGES.power : null);
    if (bg.levelUp && now - bg.levelUp < 1600) bgArt.levelUp(bg.top, x, ground, (now - bg.levelUp) / 1600)
}

function bgDrawMinion(n, spot) {
    const army = armyState(), strike = bg.armyStrike;
    let x = spot.x, atk = -1;
    if (strike && bg.now - strike.start < strike.dur) {
        atk = (bg.now - strike.start) / strike.dur;
        if (!strike.ranged && !setting("reduceMotion")) x += (bgPackX() - 30 - spot.x) * Math.sin(Math.PI * atk) * (n < 3 ? 1 : .3)
    }
    bgShadow(x, spot.y, 7, .3);
    bgSprite(ctx => bgArt.minion(ctx, army.type, army.element, { t: bg.now / 1000 + n * .7, atk }), x, spot.y, { scale: .55, h: 52 })
}

function bgDrawShots() {
    const ctx = bg.top;
    bg.shots = bg.shots.filter(shot => {
        const p = (bg.now - shot.start) / shot.dur;
        if (p >= 1) { shot.done?.(); return false }
        const to = shot.to(), x = shot.from.x + (to.x - shot.from.x) * p,
            y = shot.from.y + (to.y - shot.from.y) * p - Math.sin(Math.PI * p) * (shot.kind.endsWith("rrow") ? 10 : 4) + Math.sin(p * 17 + shot.seed) * shot.wobble * Math.sin(Math.PI * p);
        if (shot.trail) bgParticle(x, y, shot.trail, { vy: -6, spread: 16, life: 280, size: 1.5 });
        bgArt.shot(ctx, shot.kind, x, y, Math.atan2(to.y - shot.from.y, to.x - shot.from.x), shot.color, setting("reduceEffects"), bg.now / 1000);
        return true
    })
}

// Skill effects: ground marks under the sprites, everything else over them.
function bgDrawFx(ground) {
    const ctx = ground ? bg.ctx : bg.top;
    bg.fx = bg.fx.filter(fx => {
        const p = (bg.now - fx.start) / fx.def.dur;
        if (p >= 1) return false;
        if (!fx.def.ground === !ground) { ctx.save(); fx.def.draw(ctx, fx, Math.max(0, p), bg.now, bgParticle); ctx.restore() }
        return true
    })
}

function bgDrawRings() {
    const ctx = bg.top;
    bg.rings = bg.rings.filter(ring => {
        const p = (bg.now - ring.start) / ring.dur;
        if (p >= 1) return false;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, ring.r * bgEase(p), ring.r * bgEase(p) * .32, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return true
    })
}

function bgDrawParts() {
    const ctx = bg.top, now = bg.now;
    bg.parts = bg.parts.filter(part => {
        const age = (now - part.born) / 1000, p = age * 1000 / part.life;
        if (p >= 1) return false;
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = part.color;
        ctx.fillRect(part.x + part.vx * age - part.size / 2, part.y + part.vy * age + part.gravity * age * age / 2 - part.size / 2, part.size, part.size);
        return true
    });
    ctx.globalAlpha = 1
}

function bgBar(x, y, w, h, value, color, back = "rgba(0,0,0,.65)") {
    const ctx = bg.top;
    ctx.fillStyle = back;
    ctx.fillRect(x - w / 2 - .5, y - .5, w + 1, h + 1);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y, w * clamp(value, 0, 1), h)
}

function bgDrawPackBars(view) {
    if (view.state === "waiting" || view.state === "leaving") return;
    const boss = view.members.length === 1, ctx = bg.top;
    view.members.forEach((m, i) => {
        const spot = bgSpot(view, i);
        if (m.dead && bg.now - m.dieAt > 200) return;
        bgBar(spot.x, spot.y + 5, boss ? 70 : 26, boss ? 4 : 3, m.bar, "#d4473f")
    });
    if (view.foe !== enemy || view.state !== "alive") return;
    const c = bgCenter(view), mods = view.foe.mods || [], rows = bgModRows(view.foe),
        top = Math.min(...view.members.map((m, i) => bgSpot(view, i).y)) - view.art.h - 16 - rows * BG_MOD_LINE;
    ctx.font = `${boss ? "bold " : ""}10px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0,0,0,.85)";
    ctx.fillStyle = { Magic: "#86b2ff", Rare: "#f0cc65" }[view.foe.rarity] || (view.foe.boss ? "#ef912e" : "#e0dcd6");
    ctx.strokeText(view.foe.name, c.x, top);
    ctx.fillText(view.foe.name, c.x, top);
    if (view.art.hunted) bgArt.huntMark(ctx, c.x, top - 30, bg.now);
    // Monster mods under the name, two to a row; elemental mods in their element's colour.
    ctx.font = "8.5px Georgia, serif";
    ctx.textAlign = "left";
    for (let r = 0; r < rows; r++) {
        const row = mods.slice(r * 2, r * 2 + 2).map(key => [monsterModDefs[key].name, BG_TAGS[monsterModDefs[key].element] || "#c4b8a6"]),
            gap = 10, width = row.reduce((s, [name]) => s + ctx.measureText(name).width, 0) + gap * (row.length - 1),
            y = top + (r + 1) * BG_MOD_LINE;
        let x = c.x - width / 2;
        row.forEach(([name, color], n) => {
            if (n) { ctx.fillStyle = "#6f6558"; ctx.fillText("·", x - gap / 2 - 1.5, y) }
            ctx.strokeText(name, x, y);
            ctx.fillStyle = color;
            ctx.fillText(name, x, y);
            x += ctx.measureText(name).width + gap
        })
    }
}
const bgModRows = foe => Math.ceil((foe?.mods?.length || 0) / 2);

function bgDrawFloats() {
    const ctx = bg.top, now = bg.now;
    ctx.textAlign = "left";
    ctx.lineJoin = "round";
    bg.floats = bg.floats.filter(f => {
        const p = (now - f.born) / f.dur;
        if (p >= 1) return false;
        const pop = f.kind === "crit" || f.kind === "takenCrit" ? 1 + .45 * Math.max(0, 1 - p * 6) : 1,
            size = f.size * pop, rise = (f.kind === "gold" ? 18 : 26) * bgEase(p);
        ctx.font = `bold ${size}px Georgia, serif`;
        ctx.globalAlpha = p < .65 ? 1 : 1 - (p - .65) / .35;
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,.9)";
        const width = f.parts.reduce((s, [text]) => s + ctx.measureText(text).width, 0);
        let x = f.x - width / 2;
        f.parts.forEach(([text, color]) => {
            ctx.strokeText(text, x, f.y - rise);
            ctx.fillStyle = color;
            ctx.fillText(text, x, f.y - rise);
            x += ctx.measureText(text).width
        });
        return true
    });
    ctx.globalAlpha = 1
}

function bgDrawBark() {
    const bark = bg.bark;
    if (!bark || bg.now > bark.until) return bg.bark = null;
    let x, y;
    if (bark.who === "hero") { x = bg.hero.x; y = bgGround() - 84 }
    else {
        const view = bg.packs.find(v => v.foe === bark.who && v.state === "alive");
        const i = view?.members.findIndex(m => !m.dead) ?? -1;
        if (i < 0) return bark.who === enemy ? null : bg.bark = null;
        const spot = bgSpot(view, i);
        x = spot.x;
        y = spot.y - view.art.h - 34 - bgModRows(view.foe) * BG_MOD_LINE
    }
    bgArt.bubble(bg.top, x, y, bark.text, Math.min(1, (bg.now - bark.at) / 200, (bark.until - bg.now) / 300), bg.w)
}

function bgDrawOverlay() {
    const ctx = bg.top, now = bg.now;
    if (bg.death) {
        const p = clamp((now - bg.death) / 900, 0, 1);
        const g = ctx.createRadialGradient(bg.w / 2, bg.h / 2, bg.h * .3, bg.w / 2, bg.h / 2, bg.w * .7);
        g.addColorStop(0, "rgba(60,0,0,0)");
        g.addColorStop(1, `rgba(90,0,0,${.75 * p})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, bg.w, bg.h);
        ctx.globalAlpha = p;
        ctx.font = "bold 22px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#e0453a";
        ctx.fillText("Slain", bg.w / 2, bg.h * .42);
        ctx.globalAlpha = 1;
        return
    }
    if (player.combatActive) {
        // A full Inventory sends the hero to Tarefall on the next drop, so the stage says so for as long as it lasts.
        if (packCount() >= INVENTORY_LIMIT && !getLootFilter().toShack) {
            ctx.font = "italic 11px Georgia, serif";
            ctx.textAlign = "center";
            ctx.fillStyle = "#e0453a";
            ctx.fillText("Inventory full: the next drop sends your hero to Tarefall", bg.w / 2, 22)
        }
        return
    }
    ctx.fillStyle = "rgba(8,6,10,.45)";
    ctx.fillRect(0, 0, bg.w, bg.h);
    ctx.font = "italic 12px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#cbbfae";
    ctx.fillText(lootQueue.length ? "Inventory full: combat paused" : "Combat paused", bg.w / 2, bg.h * .42)
}
