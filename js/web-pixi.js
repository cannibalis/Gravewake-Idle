// Active UI on PixiJS (js/vendor/pixi.min.js): the passive web and the Brilliance trees.
// windows.js keeps the rules, the layout, the hover cards and the view (webView); this file only draws and hit-tests.
// A stage works in screen pixels (the units of getBoundingClientRect and pointer events under uiZoom) at the
// device's pixel ratio, so it stays crisp at every uiZoom, and it only animates while it can be seen.

const pixiStages = {};
let pixiSupport = null;
function pixiSupported() { return pixiSupport ??= typeof PIXI !== "undefined" && PIXI.isWebGLSupported() }
const PIXI_NO_WEBGL = `<p class="pixi-notice">The passive tree needs WebGL. Turn on hardware acceleration in your browser's settings, then reload.</p>`;

// One PixiJS app per name, made on first use. onReady runs once its renderer is up; onTick every drawn frame.
function pixiStage(name, { onReady, onResize = onReady, onTick, className = "" } = {}) {
    if (pixiStages[name]) return pixiStages[name];
    const canvas = document.createElement("canvas"),
        stage = pixiStages[name] = { canvas, app: null, w: 0, h: 0, res: 0 };
    canvas.className = className;
    const app = new PIXI.Application();
    app.init({ canvas, width: 1, height: 1, resolution: devicePixelRatio || 1, backgroundAlpha: 0, antialias: true, preference: "webgl", autoStart: false }).then(() => {
        stage.app = app;
        if (onTick) app.ticker.add(() => onTick(stage));
        new ResizeObserver(() => pixiFit(stage) && onResize?.(stage)).observe(canvas);
        new IntersectionObserver(([entry]) => entry.isIntersecting ? app.start() : app.stop()).observe(canvas);
        pixiFit(stage);
        onReady?.(stage)
    });
    return stage
}

// Sizes the renderer to its canvas box (screen pixels). True when the size changed.
function pixiFit(stage) {
    const box = stage.canvas.getBoundingClientRect(), res = devicePixelRatio || 1;
    if (!stage.app || !box.width || !box.height || (box.width === stage.w && box.height === stage.h && res === stage.res)) return false;
    Object.assign(stage, { w: box.width, h: box.height, res });
    stage.app.renderer.resize(box.width, box.height, res);
    return true
}

// Shared textures: a soft radial glow (stops: [offset, alpha] pairs) and a plain dot, both white so tint colours them.
const pixiTextures = {};
function pixiGlowTexture(name, stops) {
    if (pixiTextures[name]) return pixiTextures[name];
    const size = 256, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"),
        gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    canvas.width = canvas.height = size;
    stops.forEach(([at, alpha]) => gradient.addColorStop(at, `rgba(255,255,255,${alpha})`));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return pixiTextures[name] = PIXI.Texture.from(canvas)
}
const pixiDotTexture = () => pixiGlowTexture("dot", [[0, 1], [.9, 1], [1, 0]]),
    // The held-node halo (was a 6px CSS drop-shadow): solid under the node, fading out past its rim.
    pixiHaloTexture = () => pixiGlowTexture("halo", [[0, 1], [.6, .8], [.8, .25], [1, 0]]);

// Colours: CSS colour or var(--name) → number; mix(a, b, p) is color-mix(in srgb, a p, b).
const pixiColourCache = {};
function pixiColour(value) {
    if (typeof value === "number") return value;
    return pixiColourCache[value] ??= new PIXI.Color(value.startsWith("var(") ? getComputedStyle(document.documentElement).getPropertyValue(value.slice(4, -1)).trim() : value).toNumber()
}
function pixiMix(a, b, p) {
    a = pixiColour(a); b = pixiColour(b);
    const channel = shift => Math.round(((a >> shift) & 255) * p + ((b >> shift) & 255) * (1 - p)) << shift;
    return channel(16) | channel(8) | channel(0)
}

// Motion settings: the Battleground's Reduce Motion / Reduce Effects, or the system's reduced motion.
const pixiStill = () => Boolean(bg?.prefs?.motion) || matchMedia("(prefers-reduced-motion: reduce)").matches,
    pixiNoEffects = () => Boolean(bg?.prefs?.effects);
const easeInOut = p => (1 - Math.cos(Math.PI * p)) / 2;

// The look of every node, edge and label (it was CSS on the SVG). edge = the main screen's gold hairline (--rule) as drawn on the page.
const WEB_LOOK = {
    plain: "#8d878c", fillBase: "#141317", strokeBase: "#2a272d", heartFill: "#2a1416", heartHeld: "#7a1f22", red: "#d44a4a",
    available: "#e2ad47", held: "#fff4d4", path: "#2d2a22", hover: "#ffffff", line: "#3a3640", edge: "#534225", lineHeld: "#e2ad47",
    label: "#d9cfbf", labelHeld: "#fff4d4", labelKeystone: "#f1c66d", keystoneRim: "#a8843c", ink: "#0f0e12", region: "#f1c66d", regionSub: "#a69b9e",
    brilliance: "#b583e6", brillianceFill: "#24163a", font: "Georgia, \"Times New Roman\", serif"
};

// How a node is drawn: { fill, stroke, width, halo: [colour, alpha, spread] or null }.
// flags: kind, family colour, state (held / available / locked), path, refund (Respec preview), hovered, match, brilliance (own Path).
function webNodeLook({ kind, fam, state, path, refund, hovered, match, brilliance }) {
    const base = fam || WEB_LOOK.plain,
        look = { fill: pixiMix(base, WEB_LOOK.fillBase, .3), stroke: pixiMix(base, WEB_LOOK.strokeBase, .55), width: kind === "notable" || kind === "keystone" ? 4 : 3, halo: null };
    if (kind === "heart") Object.assign(look, { fill: WEB_LOOK.heartFill, stroke: WEB_LOOK.red, width: 5 });
    if (kind === "keystone") look.stroke = WEB_LOOK.keystoneRim; // Keystones: no colour, a gold rim
    if (state === "available") look.stroke = WEB_LOOK.available;
    if (kind === "home") look.stroke = WEB_LOOK.brilliance;
    if (kind === "mastery") Object.assign(look, { fill: WEB_LOOK.fillBase, stroke: state === "available" ? WEB_LOOK.brilliance : pixiMix(WEB_LOOK.brilliance, WEB_LOOK.strokeBase, .35), width: 3 });
    if (kind === "reserved") Object.assign(look, { fill: WEB_LOOK.fillBase, stroke: WEB_LOOK.line, width: 3 });
    if (state === "held") {
        if (brilliance || kind === "mastery") Object.assign(look, { fill: WEB_LOOK.brillianceFill, stroke: WEB_LOOK.brilliance, halo: [WEB_LOOK.brilliance, .45, 4] });
        else if (kind === "heart") Object.assign(look, { fill: WEB_LOOK.heartHeld, halo: [WEB_LOOK.red, .7, 6] });
        else { const glow = fam || (kind === "keystone" ? WEB_LOOK.labelKeystone : WEB_LOOK.red); Object.assign(look, { fill: pixiMix(glow, WEB_LOOK.fillBase, .8), stroke: WEB_LOOK.held, halo: [glow, .7, 6] }) }
    }
    if (path) Object.assign(look, { stroke: WEB_LOOK.held, fill: WEB_LOOK.path });
    if (refund) Object.assign(look, { stroke: WEB_LOOK.red, fill: WEB_LOOK.heartHeld, halo: [WEB_LOOK.red, .7, 6] });
    if (hovered) Object.assign(look, { stroke: WEB_LOOK.hover, width: 5 });
    if (match) Object.assign(look, { stroke: WEB_LOOK.hover, width: 6, halo: [WEB_LOOK.hover, .8, 6] });
    look.fill = pixiColour(look.fill);
    look.stroke = pixiColour(look.stroke);
    return look
}

// Draws one node's shape (and halo) from its look. flash: 0..1 toward white (a search jump).
function drawNodeShape(item, look, flash = 0) {
    const { g, halo, size, kind } = item;
    // Zoomed out (item.simple): a flat mark in its border colour, no border or halo.
    if (item.simple) look = { ...look, fill: look.stroke, width: 0, halo: null };
    const fill = flash ? pixiMix(0xffffff, look.fill, flash) : look.fill;
    g.clear();
    if (kind === "keystone") g.roundRect(-size, -size, size * 2, size * 2, 4).fill(fill).stroke({ width: look.width, color: look.stroke });
    else if (kind === "mastery") g.poly([0, 1, 2, 3, 4, 5].flatMap(i => [size * Math.cos(Math.PI / 3 * i - Math.PI / 2), size * Math.sin(Math.PI / 3 * i - Math.PI / 2)])).fill(fill).stroke({ width: look.width, color: look.stroke });
    else if (kind === "reserved") g.circle(0, 0, size).fill(fill).stroke({ width: look.width, color: look.stroke }).circle(0, 0, size * .55).stroke({ width: 2, color: look.stroke });
    else g.circle(0, 0, size).fill(fill).stroke({ width: look.width, color: look.stroke });
    g.rotation = kind === "keystone" ? Math.PI / 4 : 0;
    halo.visible = Boolean(look.halo);
    if (look.halo) {
        const [colour, alpha, spread] = look.halo, reach = (size + look.width / 2 + spread * 1.3) * 2;
        halo.tint = pixiColour(colour);
        halo.alpha = alpha;
        halo.width = halo.height = kind === "keystone" ? reach * 1.25 : reach
    }
}

// A Keystone name's size before zoom (one line or two), measured as it's drawn (layoutWeb fits it with this).
function measureWebLabel(text, kind = "keystone") {
    const label = pixiLabel(text, WEB_LABEL_SIZE[kind], { fill: WEB_LOOK.label, bold: kind === "keystone" });
    label.style.align = "center";
    const size = { w: label.width, h: label.height };
    label.destroy();
    return size
}
// A label: text whose baseline sits on (x, y) like SVG text with text-anchor middle.
function pixiLabel(text, size, { fill, bold = false, spacing = 0, ink = true }) {
    const label = new PIXI.Text({ text, style: { fontFamily: WEB_LOOK.font, fontSize: size, fontWeight: bold ? "bold" : "normal", fill: pixiColour(fill), letterSpacing: spacing, ...(ink ? { stroke: { color: pixiColour(WEB_LOOK.ink), width: 4, join: "round" } } : {}) } });
    const metrics = PIXI.CanvasTextMetrics.measureFont(PIXI.fontStringFromTextStyle(label.style));
    label.anchor.set(.5, 0);
    label.toBaseline = metrics.ascent + (ink ? 2 : 0); // the text's top sits this far above its baseline
    return label
}
const placeLabel = (label, x, y) => label.position.set(x, y - label.toBaseline);

// Glows that breathe and motes that drift (the old CSS web-breathe / web-drift / web-spark), on a stage's ticker.
function addGlow(layer, list, { x, y, rx, ry, angle = 0, colour, texture, delay, low, high }) {
    const sprite = new PIXI.Sprite(texture);
    sprite.anchor.set(.5);
    sprite.position.set(x, y);
    sprite.width = rx * 2;
    sprite.height = ry * 2;
    sprite.rotation = angle;
    sprite.tint = pixiColour(colour);
    layer.addChild(sprite);
    list.push({ sprite, delay, low, high })
}
function addMote(layer, list, { x, y, r, colour, dx, dy, time, delay, peak, spark = false }) {
    const sprite = new PIXI.Sprite(pixiDotTexture());
    sprite.anchor.set(.5);
    sprite.width = sprite.height = r * 2;
    sprite.tint = pixiColour(colour);
    layer.addChild(sprite);
    list.push({ sprite, x, y, dx, dy, time, delay, peak, spark })
}
function animateBackdrop(glows, motes) {
    const t = performance.now() / 1000, still = pixiStill(), noMotes = pixiNoEffects();
    glows.forEach(({ sprite, delay, low, high }) => {
        const p = (((t - delay) / 9) % 1 + 1) % 1; // 9s: low → high → low
        sprite.alpha = still ? (low + high) / 2 : low + (high - low) * easeInOut(p < .5 ? p * 2 : (1 - p) * 2)
    });
    motes.forEach(mote => {
        const { sprite, x, y, dx, dy, time, delay, peak } = mote;
        sprite.visible = !noMotes;
        if (noMotes) return;
        if (still) { sprite.position.set(x, y); sprite.alpha = .45; return }
        const p = ((t - delay) / time) % 1, spark = mote.spark && ((t - delay) / 1.7) % 1;
        sprite.position.set(x + dx * p, y + dy * p);
        sprite.alpha = (p < .2 ? p / .2 : p < .7 ? 1 : (1 - p) / .3) * peak;
        if (mote.spark) sprite.visible = spark < .48 || spark >= .52
    })
}

// ——— The passive web's backdrop: the Astrolabe (his pick, 2026-11-18) ———
// Line art (hairlines at every zoom): spokes every 10°, dotted arcs between the rings, a double rim marked I to XII,
// and each sector's colour along the rim with a star at its head.
// Particles: twinkling fixed stars, dust that drifts and lags behind panning, and a rare shooting star.
// Reduce Motion freezes them; Reduce Effects hides them (the line art stays).
const WEB_SECTOR_COLOURS = { int: "var(--c-int)", dexInt: "var(--c-chaos)", dex: "var(--c-dex)", strDex: "var(--c-armour)", str: "var(--c-str)", strInt: "var(--c-fire)" },
    SKY_INK = "#d9cfbf";
// The Astrolabe's rim: past the outermost node by PASSIVE_LAYOUT.sky. The web's bounds (webLayout) reach past it.
function astrolabeRim(nodes) { return (Math.max(...nodes.map(n => Math.hypot(n.x, n.y))) + 25) * PASSIVE_LAYOUT.sky }
function buildAstrolabe(layer, tree, labels) {
    const nodes = Object.values(tree.nodes), rim = astrolabeRim(nodes),
        rings = PASSIVE_LAYOUT.rings.map(r => r * PASSIVE_LAYOUT.scale),
        polar = (r, deg) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)],
        ink = pixiColour(SKY_INK), art = new PIXI.Graphics();
    let seed = 11;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647,
        hair = (alpha, color = ink) => art.stroke({ width: 1, color, alpha, pixelLine: true }),
        line = (a, b, alpha, color) => { art.moveTo(a[0], a[1]).lineTo(b[0], b[1]); hair(alpha, color) },
        arc = (r, from, to, alpha, color) => { const [x, y] = polar(r, from); art.moveTo(x, y).arc(0, 0, r, from * Math.PI / 180, to * Math.PI / 180); hair(alpha, color) };
    const wash = new PIXI.Sprite(pixiGlowTexture("sky", [[0, .55], [.6, .35], [1, 0]]));
    wash.anchor.set(.5); wash.width = wash.height = (rim + 220) * 2; wash.tint = 0x28304a; wash.alpha = .5;
    layer.addChild(wash, art);
    for (let d = 0; d < 360; d += 10) line(polar(rings[0] * .9, d), polar(rim - 40, d), d % 30 === 0 ? .07 : .035);
    rings.forEach((r, i) => {
        art.circle(0, 0, r); hair(.07);
        if (i < 2) { const mid = (r + rings[i + 1]) / 2; for (let d = 0; d < 360; d += 2.5) arc(mid, d, d + .35, .14) }
    });
    art.circle(0, 0, rim); hair(.18);
    art.circle(0, 0, rim + 70); hair(.18);
    for (let d = 0; d < 360; d += 5) line(polar(rim, d), polar(rim + (d % 30 ? 14 : 70), d), d % 30 ? .14 : .2);
    ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"].forEach((numeral, i) => {
        const d = -90 + i * 30 + 15, [x, y] = polar(rim + 36, d),
            text = new PIXI.Text({ text: numeral, style: { fontFamily: "IM Fell English SC, Georgia, serif", fontSize: 34, fill: ink } });
        text.anchor.set(.5); text.position.set(x, y); text.rotation = (d + 90) * Math.PI / 180; text.alpha = .32;
        layer.addChild(text); labels.push(text)
    });
    passiveSectors.forEach(sector => {
        const colour = pixiColour(WEB_SECTOR_COLOURS[sector.key] || SKY_INK), [x, y] = polar(rim + 120, sector.angle);
        arc(rim + 35, sector.angle - 27, sector.angle + 27, .45, colour);
        const star = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => polar(i % 2 ? 9 : 30, i * 45 - 90)).map((v, i) => v + (i % 2 ? y : x));
        art.poly(star).fill({ color: colour, alpha: .22 }); hair(.5, colour)
    });
    // Particles
    const sky = { rim, stars: [], dust: [], streak: new PIXI.Graphics(), shoot: { next: 3, on: false } }, dot = pixiDotTexture(), particles = new PIXI.Container();
    for (let i = 0; i < 280; i++) {
        const [x, y] = polar(Math.sqrt(rand()) * (rim + 120), rand() * 360), sprite = new PIXI.Sprite(dot), size = (.8 + rand() * 1.6) * (rand() < .1 ? 2 : 1);
        sprite.anchor.set(.5); sprite.position.set(x, y); sprite.width = sprite.height = size * 2; sprite.tint = 0xe6ecff;
        particles.addChild(sprite); sky.stars.push({ sprite, phase: rand() * 6.3, rate: .4 + rand() * 1.2 })
    }
    for (let i = 0; i < 36; i++) {
        const sprite = new PIXI.Sprite(dot);
        sprite.anchor.set(.5); sprite.tint = 0xc8d2eb; sprite.width = sprite.height = (1.2 + rand()) * 6;
        particles.addChild(sprite); sky.dust.push(spawnDust({ sprite }, rand, true))
    }
    particles.addChild(sky.streak);
    particles.blendMode = "add";
    layer.addChild(particles);
    sky.particles = particles;
    return sky
}
function spawnDust(mote, rand = Math.random, fresh = false) {
    const angle = rand() * Math.PI * 2, r = Math.sqrt(rand()) * (webScene.sky?.rim || 1700), life = 14 + rand() * 10;
    return Object.assign(mote, { x: r * Math.cos(angle), y: r * Math.sin(angle), vx: (rand() - .5) * 10, vy: (rand() - .5) * 10, life, age: fresh ? rand() * life : 0 })
}
function animateAstrolabe(sky) {
    if (!sky) return;
    const still = pixiStill(), off = pixiNoEffects(), now = performance.now() / 1000, dt = Math.min(.05, now - (sky.last || now));
    sky.last = now;
    sky.particles.visible = !off;
    if (off) return;
    sky.stars.forEach(star => star.sprite.alpha = still ? .45 : .25 + .55 * (.5 + .5 * Math.sin(now * star.rate + star.phase)) ** 3);
    sky.dust.forEach(mote => {
        if (!still) { mote.age += dt; mote.x += mote.vx * dt; mote.y += mote.vy * dt; if (mote.age >= mote.life) spawnDust(mote) }
        mote.sprite.position.set(mote.x + webView.x * .12, mote.y + webView.y * .12); // lags behind the pan, so the sky has depth
        mote.sprite.alpha = .35 * Math.sin(Math.PI * Math.min(1, mote.age / mote.life))
    });
    const shoot = sky.shoot, g = sky.streak.clear();
    if (still) return;
    if (!shoot.on) {
        shoot.next -= dt;
        if (shoot.next <= 0) { const r = (.25 + Math.random() * .65) * sky.rim, a = Math.random() * Math.PI * 2; Object.assign(shoot, { on: true, age: 0, x: r * Math.cos(a), y: r * Math.sin(a), angle: Math.random() * Math.PI * 2 }) }
        return
    }
    shoot.age += dt;
    const p = shoot.age / 1.1;
    if (p >= 1) { shoot.on = false; shoot.next = 6 + Math.random() * 6; return }
    const dx = Math.cos(shoot.angle), dy = Math.sin(shoot.angle), head = 520 * p, fade = Math.sin(Math.PI * p);
    for (let i = 0; i < 6; i++) {
        const a = Math.max(0, head - 260 + i * 43), b = Math.max(0, head - 260 + (i + 1) * 43);
        g.moveTo(shoot.x + dx * a, shoot.y + dy * a).lineTo(shoot.x + dx * b, shoot.y + dy * b).stroke({ width: 3, color: 0xf1c66d, alpha: .6 * fade * (i + 1) / 6 })
    }
}

// ——— The passive web ———
const webScene = { tree: null, world: null, edges: null, items: {}, labels: [], sky: null, textRes: 0, resTimer: 0, zoomStep: null };
// What the web shows by zoom (share of the closest zoom): start names always; sector titles (screen-sized) below
// WEB_TITLE_ZOOM; Keystone names from WEB_KEYSTONE_TEXT_ZOOM; Notable names from WEB_TEXT_ZOOM; node borders, halos
// and attribute letters from WEB_DETAIL_ZOOM. Names never shrink below WEB_LABEL_MIN_PX on screen (fitWebText).
const WEB_TEXT_ZOOM = .4, WEB_DETAIL_ZOOM = .75, WEB_TITLE_ZOOM = .45, WEB_KEYSTONE_TEXT_ZOOM = .2,
    WEB_LABEL_MIN_PX = { keystone: 13, other: 12 },
    WEB_TITLE_GAP = 14, WEB_TITLE_INSET = { top: 80, side: 16 }; // sector titles: screen pixels past the tip, and kept off the frame's edges

function webStage() {
    return pixiStage("web", { className: "web-svg", onReady: () => player && !el("passiveView").hidden && renderPassiveTree(), onResize: () => player && applyWebView(), onTick: webTick })
}

// Builds the web of a class once: backdrop, region titles, edges, and one shape + name per node.
function buildWebScene(stage, tree, layout) {
    const app = stage.app;
    app.stage.removeChildren().forEach(child => child.destroy({ children: true }));
    const world = new PIXI.Container(), backdrop = new PIXI.Container(), edges = new PIXI.Graphics(), nodes = new PIXI.Container();
    const labels = [], sky = buildAstrolabe(backdrop, tree, labels);
    const items = {};
    Object.entries(tree.nodes).forEach(([key, node]) => {
        if (node.kind === "reserved") return; // other classes' Hearts aren't drawn
        const item = { key, node, kind: node.kind, size: WEB_NODE_SIZE[node.kind], fam: webNodeFamily(node), g: new PIXI.Graphics(), halo: new PIXI.Sprite(pixiHaloTexture()), label: null },
            group = new PIXI.Container(), spot = layout.labels[key];
        item.fam = item.fam && WEB_FAMILY_COLOURS[item.fam];
        item.halo.anchor.set(.5);
        group.position.set(node.x, node.y);
        group.addChild(item.halo, item.g);
        if (node.kind === "mastery") group.addChild(item.tracer = new PIXI.Graphics()); // chosen Mastery: pulse + tracer (animateMasteries)
        if (spot?.options) { // Keystones: centred on their first spot; fitWebText moves them between spots (layoutWeb)
            const first = spot.options[0];
            item.label = pixiLabel(first.text, WEB_LABEL_SIZE[node.kind], { fill: WEB_LOOK.label, bold: true });
            item.label.style.align = "center";
            item.label.anchor.set(.5);
            item.labelOptions = spot.options;
            item.labelBox = { x: first.x, y: first.y, w: first.w, h: first.h };
            item.label.position.set(first.x, first.y);
            group.addChild(item.label);
            labels.push(item.label)
        }
        else if (spot) {
            item.label = pixiLabel(passiveNodeTitle(node), WEB_LABEL_SIZE[node.kind], { fill: WEB_LOOK.label, bold: node.kind === "keystone" });
            placeLabel(item.label, spot.x - node.x, spot.y - node.y);
            // The label's box (centre from the node, size) at its own size: fitWebText grows it away from the node.
            item.label.anchor.set(.5);
            item.labelBox = { x: spot.x - node.x, y: item.label.y + item.label.height / 2, w: item.label.width, h: item.label.height };
            item.label.position.set(item.labelBox.x, item.labelBox.y);
            group.addChild(item.label);
            labels.push(item.label)
        }
        if (node.attribute) { // S / D / I (both letters on a hybrid node), shown close up
            item.letter = new PIXI.Text({ text: Object.keys(node.stats).map(stat => stat[0].toUpperCase()).join(""), style: { fontFamily: WEB_LOOK.font, fontSize: 14, fontWeight: "bold", fill: pixiColour(WEB_LOOK.label) } });
            item.letter.anchor.set(.5);
            group.addChild(item.letter);
            labels.push(item.letter)
        }
        nodes.addChild(group);
        items[key] = item
    });
    world.addChildAt(backdrop, 0);
    const beats = new PIXI.Graphics(); // search results' beat + ripple (animateSearchBeats)
    // Sector titles just past each sector's Keystones, a fixed size on screen (fitWebText), shown zoomed out.
    const titles = new PIXI.Container();
    (layout.titles || []).forEach(t => {
        const group = new PIXI.Container(),
            name = new PIXI.Text({ text: t.title, style: { fontFamily: "IM Fell English SC, Georgia, serif", fontSize: 28, fill: pixiColour(WEB_LOOK.region), stroke: { color: pixiColour(WEB_LOOK.ink), width: 5, join: "round" } } }),
            text = new PIXI.Text({ text: t.text, style: { fontFamily: WEB_LOOK.font, fontSize: 15, fill: pixiColour(WEB_LOOK.regionSub), stroke: { color: pixiColour(WEB_LOOK.ink), width: 4, join: "round" } } });
        [name, text].forEach(label => { label.anchor.set(.5, 0); label.resolution = devicePixelRatio || 1 });
        // Centred on the group's origin: the name on top, the line under it.
        const h = name.height + 2 + text.height;
        name.y = -h / 2;
        text.y = -h / 2 + name.height + 2;
        group.addChild(name, text);
        group.tip = t.tip;
        group.box = { w: Math.max(name.width, text.width), h };
        titles.addChild(group)
    });
    world.addChild(edges, nodes, titles, beats);
    app.stage.addChild(world);
    Object.assign(webScene, { tree, world, edges, items, labels, sky, beats, titles, textRes: 0, zoomStep: null, heartBrl: null })
}

// Redraws every node and edge from the game state (cheap: one class's web is about a hundred nodes).
function drawWeb() {
    const stage = pixiStages.web;
    if (!stage?.app || !player) return;
    if (!treeDraftDepth && liveTreeDraft()) return withTreeDraft(drawWeb);
    const tree = getClassTree();
    if (webScene.tree !== tree) buildWebScene(stage, tree, webLayout(tree));
    // Pending nodes (taken, not applied) keep their look and pulse (animatePending). Nodes marked for refund stay lit in
    // red, and so is everything a click on the hovered node would take back (a pending node, or one you hold in Respec mode).
    const marked = new Set(Object.keys(tree.nodes).filter(key => treeChange("passives", key) === "refund")),
        takesBack = webHover && getPassiveRank(webHover) > 0 && (passiveRespecMode || treeChange("passives", webHover) === "add"),
        path = new Set(webHover ? passivePath(webHover) || [] : []),
        refund = new Set([...marked, ...(takesBack ? passiveRefundSet(webHover) : [])]),
        lit = key => key === tree.heart || getPassiveRank(key) > 0 || marked.has(key),
        g = webScene.edges.clear();
    Object.entries(tree.adjacent).forEach(([a, list]) => list.filter(b => a < b).forEach(b => {
        const from = tree.nodes[a], to = tree.nodes[b],
            state = lit(a) && lit(b) ? (refund.has(a) || refund.has(b) ? "refund" : "held") : (path.has(a) || path.has(b)) && (path.has(a) || lit(a)) && (path.has(b) || lit(b)) ? "path" : "";
        if (state === "path") pixiDashes(g, from, to, 8, 6).stroke({ width: 4, color: pixiColour(WEB_LOOK.held) });
        else g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: state ? 5 : 3, color: pixiColour(state === "refund" ? WEB_LOOK.red : state ? WEB_LOOK.lineHeld : WEB_LOOK.edge) })
    }));
    Object.values(webScene.items).forEach(item => {
        const state = item.state = marked.has(item.key) ? "held" : passiveNodeState(item.key);
        item.pending = item.kind === "mastery" ? masteryPending(item.key) : treeChange("passives", item.key) === "add";
        item.refund = refund.has(item.key);
        item.simple = webScene.zoomStep !== null && webScene.zoomStep < 2;
        drawNodeShape(item, webNodeLook({ kind: item.kind, fam: item.fam, state, path: path.has(item.key), refund: item.refund, hovered: webHover === item.key, match: passiveSearchHits.has(item.key) }));
        item.g.tint = 0xffffff;
        item.g.scale.set(1);
        const fill = pixiColour(item.kind === "keystone" ? WEB_LOOK.labelKeystone : state === "held" ? WEB_LOOK.labelHeld : WEB_LOOK.label);
        if (item.label && item.label.style.fill !== fill) item.label.style.fill = fill
    })
}

// A dashed line as separate segments (dash on, gap off), stroked by the caller.
function pixiDashes(g, a, b, dash, gap) {
    const length = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
    for (let d = 0; d < length; d += dash + gap) {
        const end = Math.min(length, d + dash);
        g.moveTo(a.x + ux * d, a.y + uy * d).lineTo(a.x + ux * end, a.y + uy * end)
    }
    return g
}

// Places the web for the view: k screen pixels per web unit, centred on (x, y). Labels re-render sharper after zooming.
function placeWeb(x, y, k) {
    const stage = pixiStages.web;
    if (!stage?.app || !webScene.world) return;
    pixiFit(stage);
    webScene.world.scale.set(k);
    webScene.world.position.set(stage.w / 2 - x * k, stage.h / 2 - y * k);
    setWebZoomStep(webView.zoom / WEB_ZOOM[1]);
    fitWebText(webView.zoom / WEB_ZOOM[1], k);
    const res = clamp(Math.ceil(k * stage.res * 2) / 2, 1, 8);
    if (res === webScene.textRes) return;
    clearTimeout(webScene.resTimer);
    webScene.resTimer = setTimeout(() => {
        webScene.textRes = res;
        webScene.labels.forEach(label => label.resolution = clamp(res * label.scale.x, 1, 8))
    }, webScene.textRes ? 150 : 0)
}

// Names by zoom: each Keystone, Notable and start name grows to at least WEB_LABEL_MIN_PX on screen, away from its
// node (its near edge stays put); sector titles keep one size on screen and show only zoomed out.
function fitWebText(share, k) {
    Object.values(webScene.items).forEach(item => {
        const label = item.label;
        if (!label || !item.labelBox) return;
        label.visible = item.kind === "notable" ? share >= WEB_TEXT_ZOOM - 1e-6 : item.kind === "keystone" ? share >= WEB_KEYSTONE_TEXT_ZOOM - 1e-6 : item.kind === "heart" ? !heartBrillianceShown() : true;
        const min = (WEB_LABEL_MIN_PX[item.kind] || WEB_LABEL_MIN_PX.other) * Math.max(1, uiZoom);
        let grow = Math.max(1, min / (WEB_LABEL_SIZE[item.kind] * k));
        if (item.labelOptions) { // a Keystone name takes the first of its spots that stays clear at this size (or, if none
            // does, stays a touch smaller in the spot that keeps clear the longest)
            const pick = item.labelOptions.find(o => o.grow >= grow - 1e-6) || item.labelOptions.at(-1);
            grow = Math.min(grow, pick.grow);
            if (label.text !== pick.text) label.text = pick.text;
            item.labelBox = { x: pick.x, y: pick.y, w: pick.w, h: pick.h }
        }
        const box = item.labelBox,
            length = Math.hypot(box.x, box.y) || 1, ux = box.x / length, uy = box.y / length,
            reach = (grow - 1) * (Math.abs(ux) * box.w + Math.abs(uy) * box.h) / 2;
        label.scale.set(grow);
        label.position.set(box.x + ux * reach, box.y + uy * reach)
    });
    const titles = webScene.titles, stage = pixiStages.web;
    if (!titles || !stage) return;
    titles.visible = share < WEB_TITLE_ZOOM;
    if (!titles.visible) return;
    // Each title sits WEB_TITLE_GAP screen pixels past its sector's tip (its near edge, so it never covers the Keystones),
    // then is nudged inside the frame when it shows (clear of the bar over the top of the web). They scale with the page
    // (uiZoom), the line under the name never below 13 pixels.
    const at = webScene.world.position, s = Math.max(uiZoom, 13 / 15), gap = WEB_TITLE_GAP * s, top = WEB_TITLE_INSET.top * uiZoom, side = WEB_TITLE_INSET.side * uiZoom;
    titles.children.forEach(group => {
        const { tip } = group, w = group.box.w * s, h = group.box.h * s, length = Math.hypot(tip.x, tip.y) || 1, ux = tip.x / length, uy = tip.y / length,
            reach = gap + Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2;
        let sx = at.x + tip.x * k + ux * reach, sy = at.y + tip.y * k + uy * reach;
        if (sx > 0 && sx < stage.w && sy > 0 && sy < stage.h) {
            sx = clamp(sx, side + w / 2, stage.w - side - w / 2);
            sy = clamp(sy, top + h / 2, stage.h - side - h / 2)
        }
        group.scale.set(s / k);
        group.position.set((sx - at.x) / k, (sy - at.y) / k)
    })
}

// 0: far (flat marks, no Notable names), 1: mid (Notable names), 2: close (borders, halos, attribute letters).
function setWebZoomStep(share) {
    const step = share >= WEB_DETAIL_ZOOM - 1e-6 ? 2 : share >= WEB_TEXT_ZOOM - 1e-6 ? 1 : 0;
    if (step === webScene.zoomStep) return;
    const redraw = (step < 2) !== (webScene.zoomStep === null || webScene.zoomStep < 2) || webScene.zoomStep === null;
    webScene.zoomStep = step;
    Object.values(webScene.items).forEach(item => { if (item.letter) item.letter.visible = step === 2 }); // names: fitWebText
    if (redraw) drawWeb()
}

function webTick() {
    if (!webScene.world) return;
    animateAstrolabe(webScene.sky);
    animateMasteries(webScene.items);
    flashSearchNode(webScene.items, key => webItemLook(webScene.items[key]));
    animateSearchBeats(webScene.beats, webScene.items, webScene.world.scale.x);
    animatePending(webScene.beats, webScene.items); // after the beats: that layer is cleared there
    animateApplyBurst(webScene.beats, webScene.items, webItemLook);
    const brl = webScene.heartBrl;
    if (brl?.tree) {
        animateBackdrop(brl.tree.glows, brl.tree.motes);
        flashSearchNode(brl.tree.items, key => brillianceNodeLook(brl.tree.items[key], true));
        animateSearchBeats(brl.tree.beats, brl.tree.items, webScene.world.scale.x * HEART_BRL_K);
        animatePending(brl.tree.beats, brl.tree.items);
        animateApplyBurst(brl.tree.beats, brl.tree.items, item => brillianceNodeLook(item, true));
        animateHeartSmoke(brl)
    }
    if (applyBurst && performance.now() - applyBurst.at >= APPLY_BURST_MS) { applyBurst = null; drawWeb(); drawBrilliance() }
}
// A web node's look as drawWeb last left it (for the animations that redraw it).
const webItemLook = item => webNodeLook({ kind: item.kind, fam: item.fam, state: item.state, refund: item.refund, match: passiveSearchHits.has(item.key), path: false, hovered: webHover === item.key });

// Pending nodes (taken in the tree but not applied yet) keep their colours and breathe slowly brighter and darker, and
// a ring of four curved bars turns slowly around them (still with Reduce Motion, the node held at its darker side).
const PENDING_PULSE_S = 3, PENDING_TURN_S = 9, PENDING_BARS = 4, PENDING_BAR_SHARE = .62, PENDING_RING_GAP = 8;
const pendingTurn = () => pixiStill() ? 0 : performance.now() / 1000 / PENDING_TURN_S;
// The outline the bars run along, `off` units outside the node: a Keystone's diamond or a Mastery's hexagon (straight
// bars that turn sharply at the corners), or a circle for every other node.
function pendingOutline(item, off) {
    if (item.kind === "keystone") { const r = (item.size + off) * Math.SQRT2; return [[r, 0], [0, r], [-r, 0], [0, -r]] }
    if (item.kind === "mastery") { const r = item.size + off / Math.cos(Math.PI / 6); return [0, 1, 2, 3, 4, 5].map(i => [r * Math.cos(Math.PI / 3 * i - Math.PI / 2), r * Math.sin(Math.PI / 3 * i - Math.PI / 2)]) }
    return null
}
// The ring's bars around the node: each covers `share` of its quarter of the outline (share 1 closes it), turning.
function drawPendingRing(g, item, off, share, alpha, width = 3.5) {
    const { x, y } = item.at || item.node, turn = pendingTurn(), corners = pendingOutline(item, off), stroke = { width, color: 0xfff4d4, alpha, cap: "round", join: "miter" };
    for (let i = 0; i < PENDING_BARS; i++) {
        const from = turn + (i + (1 - share) / 2) / PENDING_BARS, to = from + share / PENDING_BARS; // in turns of the outline
        if (!corners) {
            const r = item.size + off, a0 = from * Math.PI * 2, a1 = to * Math.PI * 2;
            g.moveTo(x + r * Math.cos(a0), y + r * Math.sin(a0)).arc(x, y, r, a0, a1).stroke(stroke);
            continue
        }
        // Along the polygon: its sides share the outline equally; the bar keeps every corner it passes.
        const n = corners.length, at = t => { const u = ((t % 1) + 1) % 1 * n, k = Math.floor(u), f = u - k, [ax, ay] = corners[k], [bx, by] = corners[(k + 1) % n]; return [x + ax + (bx - ax) * f, y + ay + (by - ay) * f] },
            points = [at(from)];
        for (let k = Math.floor(from * n) + 1; k < to * n; k++) points.push(at(k / n));
        points.push(at(to));
        g.moveTo(...points[0]);
        points.slice(1).forEach(point => g.lineTo(...point));
        g.stroke(stroke)
    }
}
function animatePending(g, items) {
    const pulse = pixiStill() ? 0 : .5 + .5 * Math.sin(performance.now() / 1000 * Math.PI * 2 / PENDING_PULSE_S),
        shade = Math.round(165 + 90 * pulse);
    Object.values(items).forEach(item => {
        if (!item.pending) return;
        item.g.tint = shade << 16 | shade << 8 | shade;
        if (item.halo.visible) item.halo.alpha = .35 + .6 * pulse;
        drawPendingRing(g, item, PENDING_RING_GAP, PENDING_BAR_SHARE, .85)
    })
}

// Apply locks each new node in: its turning bars close into one ring, the ring shrinks onto the node, and the node
// clicks into place with a white flash and a small pop (nothing with Reduce Motion).
const APPLY_BURST_MS = 700;
let applyBurst = null;
function playApplyBurst(keys) { applyBurst = keys?.length && !pixiStill() ? { keys: new Set(keys), at: performance.now() } : null }
function animateApplyBurst(g, items, lookOf) {
    if (!applyBurst) return;
    const p = Math.min(1, (performance.now() - applyBurst.at) / APPLY_BURST_MS),
        ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) },
        close = ease(p / .4), shrink = ease((p - .3) / .45), click = clamp((p - .72) / .28, 0, 1);
    applyBurst.keys.forEach(key => {
        const item = items[key];
        if (!item) return;
        if (p < .75) drawPendingRing(g, item, PENDING_RING_GAP * (1 - shrink), PENDING_BAR_SHARE + (1 - PENDING_BAR_SHARE) * close, .85 + .15 * close, 3.5 + 1.5 * shrink);
        drawNodeShape(item, lookOf(item), click ? (1 - click) ** 2 : 0);
        item.g.scale.set(click ? 1 + .18 * Math.sin(Math.PI * click) : 1)
    })
}

// Search results beat: the white border swells and fades, and each beat sends a ring outward.
// Ring sizes are in screen pixels (divided by the zoom k), so a result stays easy to spot fully zoomed out.
// With Reduce Motion or Reduce Effects the border stays lit and still.
const SEARCH_BEAT_S = 1.8, SEARCH_RIPPLE_S = 1, SEARCH_RIPPLE_PX = 34;
function animateSearchBeats(g, items, k) {
    g.clear();
    if (!passiveSearchHits.size) return;
    const still = pixiStill() || pixiNoEffects(), now = performance.now() / 1000,
        t = now % SEARCH_BEAT_S, beat = still ? 1 : .5 + .5 * Math.cos(Math.PI * 2 * t / SEARCH_BEAT_S), // 1 on the beat
        ripple = !still && t < SEARCH_RIPPLE_S ? t / SEARCH_RIPPLE_S : null, px = 1 / k;
    passiveSearchHits.forEach(key => {
        const item = items[key];
        if (!item) return;
        const { x, y } = item.at || item.node,
            r = Math.max(item.size * (item.kind === "keystone" ? 1.45 : 1) + 5, 7 * px); // just past the node's border
        g.circle(x, y, r).stroke({ width: (2 + 1.5 * beat) * px, color: 0xffffff, alpha: .35 + .6 * beat });
        if (ripple !== null) {
            const ease = 1 - (1 - ripple) ** 2; // fast out, slowing as it fades
            g.circle(x, y, r + SEARCH_RIPPLE_PX * px * ease).stroke({ width: 2.5 * px * (1 - ripple * .6), color: 0xffffff, alpha: .75 * (1 - ripple) })
        }
        if (item.halo.visible) item.halo.alpha = .45 + .4 * beat // the white glow breathes with the border
    })
}

// A chosen Mastery stands out: its border pulses and a bright tracer runs around it (one lap every 2.4s).
// With Reduce Motion or Reduce Effects the border stays lit and still.
const MASTERY_PULSE_S = 1.6, MASTERY_LAP_S = 2.4;
function animateMasteries(items) {
    const still = pixiStill() || pixiNoEffects(), now = performance.now() / 1000, colour = pixiColour("#e6cdff");
    Object.values(items).forEach(item => {
        const g = item.tracer;
        if (!g) return;
        g.clear();
        if (item.state !== "held") return;
        const size = item.size + 5,
            corners = [0, 1, 2, 3, 4, 5, 6].map(i => [size * Math.cos(Math.PI / 3 * i - Math.PI / 2), size * Math.sin(Math.PI / 3 * i - Math.PI / 2)]),
            pulse = still ? .7 : .3 + .5 * (.5 + .5 * Math.sin(now * Math.PI * 2 / MASTERY_PULSE_S));
        g.poly(corners.slice(0, 6).flat()).stroke({ width: 3, color: colour, alpha: pulse });
        if (item.halo.visible) item.halo.alpha = .3 + .5 * pulse; // the glow breathes with the border
        if (still) return;
        // The tracer: a quarter of the border's length, brightest at its head, running clockwise.
        const at = distance => { // point at `distance` (in sides, 0..6) around the border
            const d = ((distance % 6) + 6) % 6, i = Math.floor(d), f = d - i, [ax, ay] = corners[i], [bx, by] = corners[i + 1];
            return [ax + (bx - ax) * f, ay + (by - ay) * f]
        };
        const head = (now / MASTERY_LAP_S % 1) * 6, steps = 8;
        for (let i = 0; i < steps; i++) {
            const [x1, y1] = at(head - 1.5 + 1.5 * i / steps), [x2, y2] = at(head - 1.5 + 1.5 * (i + 1) / steps);
            g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 4.5, color: 0xffffff, alpha: .9 * (i + 1) / steps, cap: "round" })
        }
    });
}

// The node a search jumped to flashes white three times (1.5s), then settles.
function flashSearchNode(items, lookOf) {
    const key = passiveSearchFlash?.key, item = items[key];
    if (!item) return;
    const since = Date.now() - passiveSearchFlash.at;
    if (since >= PASSIVE_SEARCH_FLASH_MS) { if (items === webScene.items) drawWeb(); else drawBrilliance(); passiveSearchFlash = null; return }
    const p = (since % 500) / 500;
    drawNodeShape(item, lookOf(key), easeInOut(p < .5 ? p * 2 : (1 - p) * 2))
}

// The web node under a pointer (client pixels), or null.
function webNodeAt(clientX, clientY) {
    const stage = pixiStages.web, world = webScene.world;
    if (!stage?.app || !world) return null;
    const box = stage.canvas.getBoundingClientRect(), k = world.scale.x,
        x = (clientX - box.left - world.x) / k, y = (clientY - box.top - world.y) / k;
    return nearestNode(Object.values(webScene.items), x, y)?.key ?? null
}
function nearestNode(items, x, y) {
    let best = null, bestDistance = Infinity;
    items.forEach(item => {
        const at = item.at || item.node, d = Math.hypot(at.x - x, at.y - y), reach = item.size * (item.kind === "keystone" ? 1.3 : 1) + 4;
        if (d <= reach && d < bestDistance) { best = item; bestDistance = d }
    });
    return best
}
// Where a web node sits on screen (client pixels), for the touch hover card.
function webNodeScreen(key) {
    const stage = pixiStages.web, world = webScene.world, item = webScene.items[key];
    if (!world || !item) return null;
    const box = stage.canvas.getBoundingClientRect();
    return { x: box.left + world.x + item.node.x * world.scale.x, y: box.top + world.y + (item.node.y + item.size) * world.scale.x }
}

// ——— Brilliance trees ———
// One Path's tree: the home node on top, its avenues fanning out below (two pathing nodes, then the end node).
const BRL_AVENUE_GAP = 140,
    BRL_ROW = [0, 78, 146, 226], // y of the home node, the two pathing nodes and the end node
    BRL_TOP = -50, BRL_HEIGHT = 360;
function brillianceLayout(pathKey) {
    const path = getBrilliancePath(player.classKey, pathKey),
        nodes = getBrillianceNodes(),
        count = path.avenues.length,
        pos = node => node.kind === "home" ? { x: 0, y: 0 } : { x: Math.round((node.avenue - (count - 1) / 2) * BRL_AVENUE_GAP), y: BRL_ROW[node.kind === "end" ? 3 : Number(node.key.slice(-1))] };
    return { path, count, half: (count - 1) / 2 * BRL_AVENUE_GAP + 100, nodes: Object.values(nodes).filter(node => node.pathKey === pathKey).map(node => ({ node, at: pos(node), after: node.after && pos(nodes[node.after]) })) }
}
const brillianceAspect = pathKey => `${brillianceLayout(pathKey).half * 2} / ${BRL_HEIGHT}`;

// Builds a Path's tree into a container (own: your Path, with its backdrop and live states). Returns { container, items, glows, motes }.
function buildBrillianceTree(pathKey, own) {
    const layout = brillianceLayout(pathKey), container = new PIXI.Container(), edges = new PIXI.Graphics(), glows = [], motes = [], items = {};
    if (own) {
        const backdrop = new PIXI.Container(), texture = pixiGlowTexture("brilliance", [[0, .5], [.6, .12], [1, 0]]);
        let seed = 11;
        const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        for (let i = 0; i < layout.count; i++) addGlow(backdrop, glows, { x: Math.round((i - (layout.count - 1) / 2) * BRL_AVENUE_GAP), y: 150, rx: Math.round(BRL_AVENUE_GAP * .9), ry: 190, colour: WEB_LOOK.brilliance, texture, delay: -(i * 2.3), low: .18, high: .34 });
        for (let i = 0; i < layout.count * 5; i++) {
            const time = 8 + rand() * 7, x = Math.round((rand() - .5) * layout.count * BRL_AVENUE_GAP), y = Math.round(rand() * 300), r = 1.5 + rand() * 2;
            addMote(backdrop, motes, { x, y, r, colour: WEB_LOOK.brilliance, dx: 0, dy: -60, time, delay: -rand() * time, peak: .4 })
        }
        container.addChild(backdrop)
    }
    container.addChild(edges);
    layout.nodes.forEach(({ node, at, after }) => {
        const change = own ? treeChange("brilliance", node.key) : "",
            held = own && (brillianceRank(node.key) > 0 || change === "refund"),
            reason = own && !held ? brillianceBlockedReason(node.key) : "",
            state = held ? "held" : own && !reason ? "available" : "locked",
            kind = node.kind === "home" ? "home" : node.kind === "end" ? "keystone" : "minor",
            item = { key: node.key, kind, state, pending: change === "add", refund: change === "refund", at, size: kind === "keystone" ? 16 : kind === "home" ? 16 : 9, g: new PIXI.Graphics(), halo: new PIXI.Sprite(pixiHaloTexture()) },
            group = new PIXI.Container();
        if (after) edges.moveTo(after.x, after.y).lineTo(at.x, at.y).stroke({ width: held ? 5 : 3, color: pixiColour(held ? WEB_LOOK.brilliance : WEB_LOOK.line) });
        item.halo.anchor.set(.5);
        group.position.set(at.x, at.y);
        group.addChild(item.halo, item.g);
        const text = node.kind === "home" ? layout.path.title : node.kind === "end" ? node.title : "";
        if (text) {
            // End-node names alternate between two heights so neighbours never overlap.
            const label = pixiLabel(text, 17, { fill: kind === "keystone" ? WEB_LOOK.labelKeystone : held ? WEB_LOOK.labelHeld : WEB_LOOK.label, bold: kind === "keystone" });
            placeLabel(label, 0, node.kind === "home" ? -26 : node.avenue % 2 ? 68 : 46);
            group.addChild(label)
        }
        drawNodeShape(item, brillianceNodeLook(item, own));
        container.addChild(group);
        items[node.key] = item
    });
    const beats = new PIXI.Graphics();
    container.addChild(beats);
    return { container, items, glows, motes, beats, half: layout.half }
}
const brillianceNodeLook = (item, own) => webNodeLook({ kind: item.kind, state: item.state, brilliance: own, refund: own && item.refund, match: own && passiveSearchHits.has(item.key) });

// The Path picker's stage (its renderer draws the still previews). Your own Path lives in the Heart (drawBrilliance).
const brlScene = { tree: null };
function brillianceStage() {
    return pixiStage("brl", {
        className: "brilliance-canvas",
        onReady: () => { if (player && !el("passiveView").hidden) drawBrilliance(); if (!el("pathPickerModal").hidden) drawBrilliancePreviews() },
        onResize: () => player && drawBrilliance(),
        onTick: () => {
            if (!brlScene.tree) return;
            animateBackdrop(brlScene.tree.glows, brlScene.tree.motes);
            flashSearchNode(brlScene.tree.items, key => brillianceNodeLook(brlScene.tree.items[key], true));
            animateSearchBeats(brlScene.tree.beats, brlScene.tree.items, brlScene.tree.container.scale.x)
        }
    })
}

// ——— Brilliance in the Heart ———
// Clicking your Heart (once Brilliance is open) swaps the centre of the web for your Path's tree: a dark violet disc
// inside the inner ring with slow wisps of smoke, the Path's title, and Return and Other Paths buttons at its foot. It is drawn into the web's
// world, so it pans and zooms with the web; brillianceView (js/windows.js) says whether it is open. Until then the
// Heart wears a small violet crest.
const HEART_BRL_K = 1.3, HEART_BRL_Y = -130 * HEART_BRL_K, // the tree's scale, and where its home node sits
    heartDiscRadius = () => PASSIVE_LAYOUT.rings[0] * PASSIVE_LAYOUT.scale * .93,
    heartDiscButtons = () => [{ key: "return", text: "Return", x: -78, y: heartDiscRadius() - 58, w: 124, h: 40 }, { key: "paths", text: "Other Paths", x: 78, y: heartDiscRadius() - 58, w: 156, h: 40 }],
    heartBrillianceShown = () => brillianceView && brillianceOpen() && Boolean(getBrilliancePath());

// One long soft wisp of smoke (white, so a tint colours it), made once per seed.
function wispTexture(seed) {
    const name = `wisp${seed}`;
    if (pixiTextures[name]) return pixiTextures[name];
    const canvas = document.createElement("canvas"), w = 512, h = 256, ctx = canvas.getContext("2d");
    canvas.width = w; canvas.height = h;
    let s = seed;
    const rand = () => (s = s * 16807 % 2147483647) / 2147483647, f1 = 1 + rand() * 1.5, f2 = 2 + rand() * 2, phase = rand() * 6;
    for (let i = 0; i < 140; i++) {
        const t = i / 139, x = 40 + t * (w - 80), y = h / 2 + Math.sin(t * Math.PI * f1 + phase) * h * .22 + Math.sin(t * Math.PI * f2) * h * .08,
            r = (18 + rand() * 26) * Math.sin(Math.PI * t) + 6, gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
        gradient.addColorStop(0, "rgba(255,255,255,.10)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    return pixiTextures[name] = PIXI.Texture.from(canvas)
}

// Builds the Heart's crest and the (hidden) disc once per web; drawBrilliance fills in your Path's tree.
function buildHeartBrilliance() {
    const R = heartDiscRadius(), purple = pixiColour(WEB_LOOK.brilliance), heart = webScene.tree.nodes[webScene.tree.heart],
        crest = new PIXI.Container(), ring = new PIXI.Graphics(), layer = new PIXI.Container(), disc = new PIXI.Graphics();
    ring.circle(heart.x, heart.y, 44).stroke({ width: 2.5, color: purple, alpha: .85 });
    [0, 90, 180, 270].forEach(d => { const a = d * Math.PI / 180; ring.moveTo(heart.x + 52 * Math.cos(a), heart.y + 52 * Math.sin(a)).lineTo(heart.x + 64 * Math.cos(a), heart.y + 64 * Math.sin(a)).stroke({ width: 3, color: purple, alpha: .9 }) });
    const hint = pixiLabel("Click your Heart: Brilliance", 18, { fill: WEB_LOOK.brilliance });
    hint.anchor.set(.5); hint.position.set(heart.x, heart.y + 92);
    crest.addChild(ring, hint);
    // The disc: a dark astrolabe face with a violet rim and ticks.
    disc.circle(0, 0, R).fill({ color: 0x0e0c12, alpha: .98 });
    disc.circle(0, 0, R).stroke({ width: 3, color: purple, alpha: .7 });
    disc.circle(0, 0, R - 16).stroke({ width: 1, color: purple, alpha: .3 });
    for (let d = 0; d < 360; d += 7.5) { const a = d * Math.PI / 180, r2 = R - (d % 30 ? 8 : 16); disc.moveTo(R * Math.cos(a), R * Math.sin(a)).lineTo(r2 * Math.cos(a), r2 * Math.sin(a)).stroke({ width: 1.5, color: purple, alpha: .45 }) }
    // Smoke: a few long violet wisps drifting and turning slowly inside the disc.
    const smoke = new PIXI.Container(), mask = new PIXI.Graphics(), tints = [0x7a4bb8, 0x9b6fd6, 0x5a3590, 0xb48ae8];
    mask.circle(0, 0, R - 4).fill(0xffffff);
    smoke.mask = mask;
    const wisps = Array.from({ length: 9 }, (_, i) => {
        const sprite = new PIXI.Sprite(wispTexture(7 + i * 131)), size = R * (1.1 + (i % 3) * .3);
        sprite.anchor.set(.5); sprite.tint = tints[i % 4]; sprite.blendMode = "add";
        sprite.width = size; sprite.height = size * .5;
        smoke.addChild(sprite);
        return { sprite, a: i / 9 * Math.PI * 2, orbit: R * (.28 + (i % 4) * .11), speed: .025 + (i % 3) * .012, spin: (i % 2 ? 1 : -1) * (.03 + i * .004), rot: i, phase: i * 1.7, peak: .2 + (i % 3) * .07 }
    });
    const holder = new PIXI.Container(),
        // The Path's title sits halfway between the home node and the top of the disc.
        title = pixiLabel("", 22, { fill: WEB_LOOK.brilliance });
    title.anchor.set(.5); title.position.set(0, (HEART_BRL_Y - R) / 2);
    layer.addChild(disc, mask, smoke, holder, title);
    webScene.labels.push(hint, title);
    heartDiscButtons().forEach(b => {
        const button = new PIXI.Container(), plate = new PIXI.Graphics(), word = pixiLabel(b.text, 20, { fill: "#e8d8ba" });
        plate.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 5).fill({ color: 0x15111c, alpha: .92 }).stroke({ width: 2, color: purple, alpha: .75 });
        word.anchor.set(.5);
        button.addChild(plate, word); button.position.set(b.x, b.y);
        layer.addChild(button);
        webScene.labels.push(word)
    });
    webScene.world.addChild(crest, layer);
    return webScene.heartBrl = { crest, layer, smoke, wisps, holder, title, tree: null, t0: performance.now() }
}

// Shows or hides the Heart's crest and disc, and redraws your Path's tree inside the disc from the game state.
function drawBrilliance() {
    if (!webScene.world || !player) return;
    if (!treeDraftDepth && liveTreeDraft()) return withTreeDraft(drawBrilliance);
    const scene = webScene.heartBrl || buildHeartBrilliance(), shown = heartBrillianceShown();
    scene.crest.visible = brillianceOpen() && !shown;
    const heartLabel = webScene.items[getClassTree().heart]?.label;
    if (heartLabel) heartLabel.visible = !shown; // the disc covers the Heart: its name goes with it
    scene.layer.visible = shown;
    if (scene.tree) {
        const old = new Set(scene.tree.labels);
        webScene.labels = webScene.labels.filter(label => !old.has(label));
        scene.holder.removeChildren().forEach(child => child.destroy({ children: true }));
        scene.tree = null
    }
    if (!shown) return;
    const free = getBrillianceMotesAvailable();
    scene.title.text = `Path of the ${getBrilliancePath().title} · ${free} Mote${free === 1 ? "" : "s"} unspent`;
    scene.tree = buildBrillianceTree(player.brilliancePath, true);
    scene.tree.container.scale.set(HEART_BRL_K);
    scene.tree.container.position.set(0, HEART_BRL_Y);
    scene.tree.labels = [];
    scene.tree.container.children.forEach(group => group.children?.forEach(child => { if (child instanceof PIXI.Text) { child.resolution = webScene.textRes || child.resolution; scene.tree.labels.push(child) } }));
    webScene.labels.push(...scene.tree.labels);
    scene.holder.addChild(scene.tree.container)
}

// The smoke drifts, turns and breathes (still with Reduce Motion, gone with Reduce Effects).
function animateHeartSmoke(scene) {
    scene.smoke.visible = !pixiNoEffects();
    if (!scene.smoke.visible) return;
    const t = pixiStill() ? 0 : (performance.now() - scene.t0) / 1000;
    scene.wisps.forEach(w => {
        const a = w.a + t * w.speed;
        w.sprite.position.set(Math.cos(a) * w.orbit, Math.sin(a * 1.3) * w.orbit * .8);
        w.sprite.rotation = w.rot + t * w.spin;
        w.sprite.alpha = w.peak * (.6 + .4 * Math.sin(t * .35 + w.phase))
    })
}

// What a pointer is over inside the open Heart disc: { button: "return" | "paths" } on a button, else { key } (a
// Brilliance node or null). Null outside the disc or while it is closed.
function heartBrillianceAt(clientX, clientY) {
    const scene = webScene.heartBrl, stage = pixiStages.web, world = webScene.world;
    if (!scene?.tree || !scene.layer.visible || !stage?.app) return null;
    const box = stage.canvas.getBoundingClientRect(), k = world.scale.x,
        x = (clientX - box.left - world.x) / k, y = (clientY - box.top - world.y) / k,
        button = heartDiscButtons().find(b => Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2);
    if (Math.hypot(x, y) > heartDiscRadius()) return null;
    if (button) return { button: button.key };
    return { key: nearestNode(Object.values(scene.tree.items), x / HEART_BRL_K, (y - HEART_BRL_Y) / HEART_BRL_K)?.key ?? null }
}

// The Path picker's preview trees: drawn once into plain canvases (still images), hover-tested like the live tree.
function drawBrilliancePreviews() {
    const stage = brillianceStage();
    if (!stage.app) return;
    el("pathPickerList").querySelectorAll("canvas.brl-preview").forEach(canvas => {
        const box = canvas.getBoundingClientRect(), res = devicePixelRatio || 1;
        if (!box.width) return;
        const tree = buildBrillianceTree(canvas.dataset.path, false), k = box.width / (tree.half * 2),
            target = PIXI.RenderTexture.create({ width: box.width, height: box.height, resolution: res });
        tree.container.scale.set(k);
        tree.container.position.set(box.width / 2, -BRL_TOP * k);
        stage.app.renderer.render({ container: tree.container, target, clear: true });
        const image = stage.app.renderer.extract.canvas(target);
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext("2d").drawImage(image, 0, 0);
        target.destroy(true);
        tree.container.destroy({ children: true })
    })
}

// The Brilliance node under a pointer on your Path's tree or a picker preview: "brl:key", or null.
function brillianceNodeAt(canvas, clientX, clientY) {
    const pathKey = canvas.classList.contains("brl-preview") ? canvas.dataset.path : player.brilliancePath;
    if (!pathKey) return null;
    const box = canvas.getBoundingClientRect(), layout = brillianceLayout(pathKey), k = box.width / (layout.half * 2),
        x = (clientX - box.left - box.width / 2) / k, y = (clientY - box.top) / k + BRL_TOP,
        hit = nearestNode(layout.nodes.map(({ node, at }) => ({ key: node.key, at, kind: node.kind === "end" ? "keystone" : "minor", size: node.kind === "home" || node.kind === "end" ? 16 : 9 })), x, y);
    return hit ? hit.key : null
}
