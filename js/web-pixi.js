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

// The look of every node, edge and label (it was CSS on the SVG).
const WEB_LOOK = {
    plain: "#8d878c", fillBase: "#141317", strokeBase: "#2a272d", heartFill: "#2a1416", heartHeld: "#7a1f22", red: "#d44a4a",
    available: "#e2ad47", held: "#fff4d4", path: "#2d2a22", hover: "#ffffff", line: "#3a3640", lineHeld: "#e2ad47",
    label: "#d9cfbf", labelHeld: "#fff4d4", labelKeystone: "#f1c66d", ink: "#0f0e12", region: "#f1c66d", regionSub: "#a69b9e",
    brilliance: "#b583e6", brillianceFill: "#24163a", font: "Georgia, \"Times New Roman\", serif"
};

// How a node is drawn: { fill, stroke, width, halo: [colour, alpha, spread] or null }.
// flags: kind, family colour, state (held / available / locked), path, hovered, match, brilliance (own Path).
function webNodeLook({ kind, fam, state, path, hovered, match, brilliance }) {
    const base = fam || WEB_LOOK.plain,
        look = { fill: pixiMix(base, WEB_LOOK.fillBase, .3), stroke: pixiMix(base, WEB_LOOK.strokeBase, .55), width: kind === "notable" || kind === "keystone" ? 4 : 3, halo: null };
    if (kind === "heart") Object.assign(look, { fill: WEB_LOOK.heartFill, stroke: WEB_LOOK.red, width: 5 });
    if (state === "available") look.stroke = WEB_LOOK.available;
    if (kind === "home") look.stroke = WEB_LOOK.brilliance;
    if (state === "held") {
        if (brilliance) Object.assign(look, { fill: WEB_LOOK.brillianceFill, stroke: WEB_LOOK.brilliance, halo: [WEB_LOOK.brilliance, .45, 4] });
        else if (kind === "heart") Object.assign(look, { fill: WEB_LOOK.heartHeld, halo: [WEB_LOOK.red, .7, 6] });
        else Object.assign(look, { fill: pixiMix(fam || WEB_LOOK.red, WEB_LOOK.fillBase, .8), stroke: WEB_LOOK.held, halo: [fam || WEB_LOOK.red, .7, 6] });
    }
    if (path) Object.assign(look, { stroke: WEB_LOOK.held, fill: WEB_LOOK.path });
    if (hovered) Object.assign(look, { stroke: WEB_LOOK.hover, width: 5 });
    if (match) Object.assign(look, { stroke: WEB_LOOK.hover, width: 6, halo: [WEB_LOOK.hover, .8, 6] });
    look.fill = pixiColour(look.fill);
    look.stroke = pixiColour(look.stroke);
    return look
}

// Draws one node's shape (and halo) from its look. flash: 0..1 toward white (a search jump).
function drawNodeShape(item, look, flash = 0) {
    const { g, halo, size, kind } = item, fill = flash ? pixiMix(0xffffff, look.fill, flash) : look.fill;
    g.clear();
    if (kind === "keystone") g.roundRect(-size, -size, size * 2, size * 2, 4).fill(fill).stroke({ width: look.width, color: look.stroke });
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

// ——— The passive web ———
const webScene = { tree: null, world: null, edges: null, items: {}, labels: [], glows: [], motes: [], textRes: 0, resTimer: 0 };

function webStage() {
    return pixiStage("web", { className: "web-svg", onReady: () => player && !el("passiveView").hidden && renderPassiveTree(), onResize: () => player && applyWebView(), onTick: webTick })
}

// Builds the web of a class once: backdrop, region titles, edges, and one shape + name per node.
function buildWebScene(stage, tree, layout) {
    const app = stage.app;
    app.stage.removeChildren().forEach(child => child.destroy({ children: true }));
    const world = new PIXI.Container(), backdrop = new PIXI.Container(), edges = new PIXI.Graphics(), nodes = new PIXI.Container(), glows = [], motes = [];
    let seed = 7;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647,
        glowTexture = pixiGlowTexture("region", [[0, .55], [.55, .16], [1, 0]]);
    tree.regions.forEach((region, index) => {
        const tip = tree.nodes[region.keys.at(-1)],
            families = region.glow || [webNodeFamily(tip)],
            length = Math.hypot(tip.x, tip.y), ux = tip.x / length, uy = tip.y / length,
            point = (along, across) => ({ x: Math.round(tip.x * along - uy * across), y: Math.round(tip.y * along + ux * across) });
        families.forEach((family, i) => {
            const at = point(.62 - i * .12, (i - (families.length - 1) / 2) * 150);
            addGlow(backdrop, glows, { ...at, rx: Math.round(length * .55), ry: Math.round(length * .38), angle: Math.atan2(uy, ux), colour: WEB_FAMILY_COLOURS[family], texture: glowTexture, delay: -(index * 2.3 + i * 3.1), low: .4, high: .75 })
        });
        for (let i = 0; i < 16; i++) {
            const family = families[i % families.length], at = point(.18 + rand() * .9, (rand() - .5) * 320), time = 7 + rand() * 7,
                rise = family === "fire" ? [0, -90] : [Math.round(ux * 70), Math.round(uy * 70)], r = 2 + rand() * 2.5;
            addMote(backdrop, motes, { ...at, r, colour: WEB_FAMILY_COLOURS[family], dx: rise[0], dy: rise[1], time, delay: -rand() * time, peak: .7, spark: family === "lightning" })
        }
    });
    const labels = [];
    layout.titles.forEach(region => {
        const title = pixiLabel(region.title, 30, { fill: WEB_LOOK.region, bold: true, spacing: 1.2, ink: false }),
            sub = pixiLabel(region.text, 16, { fill: WEB_LOOK.regionSub, ink: false });
        placeLabel(title, region.x, region.y);
        placeLabel(sub, region.x, region.y + 26);
        world.addChild(title, sub);
        labels.push(title, sub)
    });
    const items = {};
    Object.entries(tree.nodes).forEach(([key, node]) => {
        const item = { key, node, kind: node.kind, size: WEB_NODE_SIZE[node.kind], fam: webNodeFamily(node), g: new PIXI.Graphics(), halo: new PIXI.Sprite(pixiHaloTexture()), label: null },
            group = new PIXI.Container(), spot = layout.labels[key];
        item.fam = item.fam && WEB_FAMILY_COLOURS[item.fam];
        item.halo.anchor.set(.5);
        group.position.set(node.x, node.y);
        group.addChild(item.halo, item.g);
        if (spot) {
            item.label = pixiLabel(passiveNodeTitle(node), WEB_LABEL_SIZE[node.kind], { fill: WEB_LOOK.label, bold: node.kind === "keystone" });
            placeLabel(item.label, spot.x - node.x, spot.y - node.y);
            group.addChild(item.label);
            labels.push(item.label)
        }
        nodes.addChild(group);
        items[key] = item
    });
    world.addChildAt(backdrop, 0);
    world.addChild(edges, nodes);
    app.stage.addChild(world);
    Object.assign(webScene, { tree, world, edges, items, labels, glows, motes, textRes: 0 })
}

// Redraws every node and edge from the game state (cheap: one class's web is about a hundred nodes).
function drawWeb() {
    const stage = pixiStages.web;
    if (!stage?.app || !player) return;
    const tree = getClassTree();
    if (webScene.tree !== tree) buildWebScene(stage, tree, webLayout(tree));
    const path = new Set(webHover ? passivePath(webHover) || [] : []),
        lit = key => key === tree.heart || getPassiveRank(key) > 0,
        g = webScene.edges.clear();
    Object.entries(tree.adjacent).forEach(([a, list]) => list.filter(b => a < b).forEach(b => {
        const from = tree.nodes[a], to = tree.nodes[b],
            state = lit(a) && lit(b) ? "held" : (path.has(a) || path.has(b)) && (path.has(a) || lit(a)) && (path.has(b) || lit(b)) ? "path" : "";
        if (state === "path") pixiDashes(g, from, to, 8, 6).stroke({ width: 4, color: pixiColour(WEB_LOOK.held) });
        else g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: state ? 5 : 3, color: pixiColour(state ? WEB_LOOK.lineHeld : WEB_LOOK.line) })
    }));
    Object.values(webScene.items).forEach(item => {
        const state = passiveNodeState(item.key);
        drawNodeShape(item, webNodeLook({ kind: item.kind, fam: item.fam, state, path: path.has(item.key), hovered: webHover === item.key, match: passiveSearchHits.has(item.key) }));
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
    const res = clamp(Math.ceil(k * stage.res * 2) / 2, 1, 8);
    if (res === webScene.textRes) return;
    clearTimeout(webScene.resTimer);
    webScene.resTimer = setTimeout(() => {
        webScene.textRes = res;
        webScene.labels.forEach(label => label.resolution = res)
    }, webScene.textRes ? 150 : 0)
}

function webTick() {
    if (!webScene.world) return;
    animateBackdrop(webScene.glows, webScene.motes);
    flashSearchNode(webScene.items, key => webNodeLook({ kind: webScene.items[key].kind, fam: webScene.items[key].fam, state: passiveNodeState(key), match: passiveSearchHits.has(key), path: false, hovered: webHover === key }))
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
        const held = own && brillianceRank(node.key) > 0,
            reason = own && !held ? brillianceBlockedReason(node.key) : "",
            state = held ? "held" : own && !reason ? "available" : "locked",
            kind = node.kind === "home" ? "home" : node.kind === "end" ? "keystone" : "minor",
            item = { key: node.key, kind, state, at, size: kind === "keystone" ? 16 : kind === "home" ? 16 : 9, g: new PIXI.Graphics(), halo: new PIXI.Sprite(pixiHaloTexture()) },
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
    return { container, items, glows, motes, half: layout.half }
}
const brillianceNodeLook = (item, own) => webNodeLook({ kind: item.kind, state: item.state, brilliance: own, match: own && passiveSearchHits.has(item.key) });

// Your Path's tree under the web: one live stage, moved into the Brilliance row's placeholder after each render.
const brlScene = { tree: null };
function brillianceStage() {
    return pixiStage("brl", {
        className: "brilliance-canvas",
        onReady: () => { if (player && !el("passiveView").hidden) drawBrilliance(); if (!el("pathPickerModal").hidden) drawBrilliancePreviews() },
        onResize: () => player && drawBrilliance(),
        onTick: () => {
            if (!brlScene.tree) return;
            animateBackdrop(brlScene.tree.glows, brlScene.tree.motes);
            flashSearchNode(brlScene.tree.items, key => brillianceNodeLook(brlScene.tree.items[key], true))
        }
    })
}
function drawBrilliance() {
    const host = el("passiveTree").querySelector(".brilliance-stage");
    if (!host || !pixiSupported()) return;
    const stage = brillianceStage();
    if (!host.contains(stage.canvas)) host.append(stage.canvas);
    if (!stage.app || !player.brilliancePath) return;
    pixiFit(stage);
    stage.app.stage.removeChildren().forEach(child => child.destroy({ children: true }));
    brlScene.tree = buildBrillianceTree(player.brilliancePath, true);
    const k = stage.w / (brlScene.tree.half * 2);
    brlScene.tree.container.scale.set(k);
    brlScene.tree.container.position.set(stage.w / 2, -BRL_TOP * k);
    stage.app.stage.addChild(brlScene.tree.container)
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
