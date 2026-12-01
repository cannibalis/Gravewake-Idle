// Combat globes: Life and Mana globes docked into the Battleground's lower corners, held by carved stone and watched
// by two Atanhoa Sentinels, with a segmented XP bar slotted between them. Everything is drawn in code on 2D canvases.
// Units: u = globe size in device pixels (the stone frame's outer radius is 1.2u).
(() => {
    const TAU = Math.PI * 2;
    // ---------- Noise (seeded value noise + fbm), baked once into textures ----------
    function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }
    function valueNoise(size, cells, seed) {
        const r = rng(seed), g = Array.from({ length: (cells + 1) * (cells + 1) }, r), at = (x, y) => g[(y % cells) * (cells + 1) + (x % cells)];
        const out = new Float32Array(size * size), s = t => t * t * (3 - 2 * t);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const fx = x / size * cells, fy = y / size * cells, ix = fx | 0, iy = fy | 0, tx = s(fx - ix), ty = s(fy - iy);
            const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
            out[y * size + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
        }
        return out
    }
    function fbm(size, seed, octaves = 5, base = 4, ridge = false) {
        const out = new Float32Array(size * size); let amp = 1, total = 0;
        for (let o = 0; o < octaves; o++) {
            const n = valueNoise(size, base << o, seed + o * 101);
            for (let i = 0; i < out.length; i++) out[i] += (ridge ? 1 - Math.abs(n[i] * 2 - 1) : n[i]) * amp;
            total += amp; amp *= .5
        }
        for (let i = 0; i < out.length; i++) out[i] /= total;
        return out
    }
    function tex(size, field, color) {
        const c = document.createElement("canvas"); c.width = c.height = size;
        const x = c.getContext("2d"), img = x.createImageData(size, size);
        for (let i = 0; i < field.length; i++) { const [R, G, B, A] = color(field[i], i % size, (i / size) | 0); img.data.set([R, G, B, A], i * 4) }
        x.putImageData(img, 0, 0); return c
    }
    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const N = 256;
    let F, T;
    function bake() {
        if (T) return;
        F = { smoke: fbm(N, 11, 6, 3), veins: fbm(N, 29, 5, 3, true), stone: fbm(N, 47, 6, 6), grain: fbm(N, 83, 3, 48), metal: fbm(N, 61, 5, 2) };
        T = {
            // White smoke wisps (screen), dark swirl (multiply), stone speck, cast metal, fine grain.
            wisps: tex(N, F.smoke, v => { const a = clamp((v - .45) * 3.2); return [255, 255, 255, a * 255] }),
            swirl: tex(N, F.smoke, v => { const k = 120 + v * 135; return [k, k, k, 255] }),
            veins: tex(N, F.veins, v => { const a = clamp((v - .72) * 4.5); return [255, 255, 255, a * 255] }),
            stone: tex(N, F.stone, (v, x, y) => { const g = F.grain[y * N + x], k = 70 + v * 120 + (g - .5) * 70; return [k, k * .96, k * .9, 255] }),
            metal: tex(N, F.metal, (v, x, y) => { const g = F.grain[y * N + x], k = 150 + v * 90 + (g - .5) * 40; return [k, k, k, 255] }),
            cracks: tex(N, F.veins, v => { const a = clamp((v - .86) * 9); return [12, 8, 6, a * 255] }),
            speck: tex(N, F.grain, v => { const k = 90 + v * 140; return [k, k * .97, k * .92, 255] })
        }
    }

    window.globeTextures = () => (bake(), T);

    // ---------- Small drawing helpers ----------
    const work = [];
    const scratch = (i, w, h) => { const c = work[i] ||= document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")] };
    const circle = (x, c, y, r) => { x.beginPath(); x.arc(c, y, r, 0, TAU) };
    const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` };
    function texFill(x, t, cx, cy, size, rot = 0, op = "multiply", alpha = 1) {
        x.save(); x.globalCompositeOperation = op; x.globalAlpha = alpha; x.translate(cx, cy); x.rotate(rot); x.drawImage(t, -size / 2, -size / 2, size, size); x.restore()
    }

    // Sculpts a silhouette into a lit, rounded object: base colour, material, embossed volume (edges roll away
    // into shadow, upper-left slopes catch the light), key light from above, rim light, then an ink edge.
    // shape(ctx) fills the silhouette (globe units, transform set); details(ctx) engraves on top (clipped).
    function sculpt(ctx, W, H, xf, shape, m, details, u = 60) {
        const [s, sx] = scratch(0, W, H);
        sx.setTransform(...xf); sx.fillStyle = m.base; shape(sx);
        sx.setTransform(1, 0, 0, 1, 0, 0);
        const [mask, mx] = scratch(4, W, H); mx.drawImage(s, 0, 0);
        // material
        sx.globalAlpha = m.texAlpha ?? .75; sx.globalCompositeOperation = "multiply";
        const ts = m.texSize || 256; for (let ty = 0; ty < H; ty += ts) for (let tx = 0; tx < W; tx += ts) sx.drawImage(m.tex, tx, ty, ts, ts);
        // weathering: blotchy grime and hairline cracks, darkest in the hollows
        if (m.grime) { sx.globalAlpha = m.grime; for (let ty = 0; ty < H; ty += 320) for (let tx = 0; tx < W; tx += 320) sx.drawImage(T.swirl, tx, ty, 320, 320) }
        if (m.cracks) { sx.globalCompositeOperation = "source-atop"; sx.globalAlpha = m.cracks; for (let ty = 0; ty < H; ty += 200) for (let tx = 0; tx < W; tx += 200) sx.drawImage(T.cracks, tx, ty, 200, 200) }
        sx.globalAlpha = 1;
        // embossed volume from a blurred copy of the silhouette
        const k = Math.max(2, u * (m.round ?? .09)), [bl, bx] = scratch(5, W, H);
        bx.filter = `blur(${k}px)`; bx.drawImage(mask, 0, 0); bx.filter = "none";
        const [vol, vx] = scratch(1, W, H);
        vx.fillStyle = "#000"; vx.fillRect(0, 0, W, H); vx.globalCompositeOperation = "destination-out"; vx.drawImage(bl, 0, 0); vx.drawImage(bl, 0, 0);
        sx.globalCompositeOperation = "source-atop"; sx.globalAlpha = m.depth ?? .8; sx.drawImage(vol, 0, 0); sx.globalAlpha = 1;
        const [hi, hx] = scratch(2, W, H);
        hx.drawImage(bl, 0, 0); hx.globalCompositeOperation = "destination-out"; hx.drawImage(bl, k * .7, k * .9);
        hx.globalCompositeOperation = "source-in"; hx.fillStyle = m.light; hx.fillRect(0, 0, W, H);
        sx.globalCompositeOperation = "screen"; sx.globalAlpha = m.sheen ?? .55; sx.drawImage(hi, 0, 0); sx.globalAlpha = 1;
        // key light from above, falling to shadow at the feet
        sx.globalCompositeOperation = "source-atop";
        const g = sx.createLinearGradient(0, m.lightTop ?? 0, 0, m.lightBottom ?? H);
        g.addColorStop(0, rgba(m.light, .22)); g.addColorStop(.5, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.55)");
        sx.fillStyle = g; sx.fillRect(0, 0, W, H);
        if (details) { sx.save(); sx.setTransform(...xf); details(sx); sx.restore() }
        // rim light along the top edges
        const o = Math.max(1.2, u * .025), [rimC, rx] = scratch(1, W, H);
        rx.drawImage(mask, 0, 0); rx.globalCompositeOperation = "destination-out"; rx.drawImage(mask, o * .4, o);
        rx.globalCompositeOperation = "source-in"; rx.fillStyle = m.rimColor || "#fff1d2"; rx.fillRect(0, 0, W, H);
        sx.globalCompositeOperation = "source-atop"; sx.globalAlpha = m.rimAlpha ?? .55; sx.drawImage(rimC, 0, 0); sx.globalAlpha = 1;
        sx.globalCompositeOperation = "destination-in"; sx.drawImage(mask, 0, 0); sx.globalCompositeOperation = "source-over";
        // ink edge + soft contact shadow, then composite
        const [inkC, ix] = scratch(2, W, H);
        ix.drawImage(mask, 0, 0); ix.globalCompositeOperation = "source-in"; ix.fillStyle = "#050304"; ix.fillRect(0, 0, W, H);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = .55; ctx.filter = `blur(${Math.max(2, u * .06)}px)`; ctx.drawImage(inkC, u * .02, u * .06); ctx.filter = "none";
        ctx.globalAlpha = .9; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => ctx.drawImage(inkC, a, b));
        ctx.globalAlpha = 1; ctx.drawImage(s, 0, 0); ctx.restore()
    }
    // A tapered tube along a smooth path through pts (Catmull-Rom), width w0 -> w1 (globe units).
    function tube(x, pts, w0, w1, u = 1, bulge = 0) {
        const n = 64, cr = (p0, p1, p2, p3, q) => { const q2 = q * q, q3 = q2 * q; return .5 * (2 * p1 + (-p0 + p2) * q + (2 * p0 - 5 * p1 + 4 * p2 - p3) * q2 + (-p0 + 3 * p1 - 3 * p2 + p3) * q3) };
        const ext = [pts[0], ...pts, pts[pts.length - 1]], pt = k => { const seg = k * (pts.length - 1), j = Math.min(pts.length - 2, seg | 0), q = seg - j; return [0, 1].map(d => cr(ext[j][d], ext[j + 1][d], ext[j + 2][d], ext[j + 3][d], q)) };
        const sm = Array.from({ length: n + 1 }, (_, i) => pt(i / n)), L = [], R = [];
        sm.forEach((p, i) => { const a = sm[Math.max(0, i - 1)], b = sm[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, k = i / n, w = (w0 + (w1 - w0) * k + bulge * Math.sin(k * Math.PI)) * u; L.push([p[0] - dy / d * w, p[1] + dx / d * w]); R.push([p[0] + dy / d * w, p[1] - dx / d * w]) });
        x.beginPath(); L.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p));
        const e = sm[n], er = w1 * u; x.arc(e[0], e[1], Math.max(.01, er), Math.atan2(L[n][1] - e[1], L[n][0] - e[0]), Math.atan2(R[n][1] - e[1], R[n][0] - e[0]), true);
        R.reverse().forEach(p => x.lineTo(...p)); x.closePath(); x.fill();
        return sm
    }
    // Engraved line: dark groove + light lip below it.
    function groove(x, pts, w, dark = "rgba(10,7,6,.75)", lip = "rgba(255,236,200,.18)") {
        const run = (dy, c, lw) => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b + dy) : x.moveTo(a, b + dy)); x.strokeStyle = c; x.lineWidth = lw; x.lineCap = "round"; x.lineJoin = "round"; x.stroke() };
        run(w * .9, lip, w * .8); run(0, dark, w)
    }
    const P = (x, pts) => { x.beginPath(); x.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) pts[i].length === 4 ? x.quadraticCurveTo(...pts[i]) : pts[i].length === 6 ? x.bezierCurveTo(...pts[i]) : x.lineTo(...pts[i]); x.closePath() };
    function glowEye(x, cx, cy, r, color, core = "#fff4d6") {
        x.save(); x.globalCompositeOperation = "lighter";
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 4.5); g.addColorStop(0, rgba(color, .55)); g.addColorStop(.35, rgba(color, .16)); g.addColorStop(1, rgba(color, 0));
        x.fillStyle = g; circle(x, cx, cy, r * 4.5); x.fill();
        const h = x.createRadialGradient(cx, cy, 0, cx, cy, r); h.addColorStop(0, core); h.addColorStop(.5, color); h.addColorStop(1, rgba(color, 0));
        x.fillStyle = h; circle(x, cx, cy, r); x.fill(); x.restore()
    }


    // ---------- Globe contents: liquid, Energy Shield, reserved stone, glass, carved frame ----------
    const LIQ = {
        life: { top: "#c8241f", mid: "#7a0a12", deep: "#220205", line: "#ff8c7a" },
        mana: { top: "#3d6fe0", mid: "#163aa0", deep: "#050d33", line: "#9cc0ff" },
        es: { top: "#8cc2e4", mid: "#3f7cb4", deep: "#10294a", line: "#c8e8fa" }
    };
    function liquid(x, r, level, L, t, clipTop = -r) {
        const y = r - level * 2 * r; if (level <= 0) return;
        x.save(); x.beginPath(); x.rect(-r, Math.max(y, clipTop), 2 * r, 2 * r); x.clip();
        const g = x.createRadialGradient(-r * .25, -r * .35, r * .05, 0, 0, r * 1.05);
        g.addColorStop(0, L.top); g.addColorStop(.55, L.mid); g.addColorStop(1, L.deep);
        x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r);
        // slow swirls and veins turning in the liquid
        texFill(x, T.swirl, r * .1, r * .1, r * 3.2, t * .07 + 1.1, "multiply", .95);
        texFill(x, T.veins, 0, 0, r * 2.6, t * .05 + .4, "screen", .22);
        texFill(x, T.swirl, 0, 0, r * 2.1, -t * .05, "multiply", .5);
        // meniscus
        if (level < .995) {
            const w = Math.sqrt(Math.max(0, r * r - y * y));
            x.beginPath(); x.ellipse(0, y, w, r * .06, 0, 0, TAU); x.fillStyle = rgba(L.deep, .35); x.fill();
            x.beginPath(); x.ellipse(0, y, w * .98, r * .045, 0, Math.PI, TAU); x.strokeStyle = rgba(L.line, .55); x.lineWidth = Math.max(1, r * .018); x.stroke()
        }
        x.restore()
    }
    // Energy Shield: a light-blue layer anchored on the right, reaching about 80% leftward and fading out
    // (the one place a gradient is wanted), so Life stays visible. Its level drains vertically like Life.
    function esLayer(x, r, level, t) {
        const y = r - level * 2 * r; if (level <= 0) return;
        const [c, cx] = scratch(3, Math.ceil(r * 2), Math.ceil(r * 2)); cx.translate(r, r);
        circle(cx, 0, 0, r); cx.clip();
        const g = cx.createRadialGradient(r * .35, -r * .2, r * .05, r * .2, 0, r * 1.2);
        g.addColorStop(0, "#8cc2e4"); g.addColorStop(.5, "#4688c2"); g.addColorStop(1, "#163f6b");
        cx.fillStyle = g; cx.fillRect(-r, y, 2 * r, 2 * r);
        cx.globalCompositeOperation = "source-atop";
        texFill(cx, T.wisps, r * .25, r * .1, r * 2.4, t * .05, "screen", .35);
        texFill(cx, T.swirl, 0, 0, r * 2.8, t * .04 + 2, "multiply", .35);
        cx.globalCompositeOperation = "destination-in";
        const f = cx.createLinearGradient(r, 0, -r * .6, 0);
        f.addColorStop(0, "rgba(0,0,0,.92)"); f.addColorStop(.22, "rgba(0,0,0,.75)"); f.addColorStop(.6, "rgba(0,0,0,.25)"); f.addColorStop(1, "rgba(0,0,0,0)");
        cx.fillStyle = f; cx.fillRect(-r, -r, 2 * r, 2 * r);
        cx.globalCompositeOperation = "source-over";
        if (level < .995) { const w = Math.sqrt(Math.max(0, r * r - y * y)); cx.beginPath(); cx.moveTo(-w * .2, y); cx.lineTo(w, y); const lg = cx.createLinearGradient(w, 0, -w * .2, 0); lg.addColorStop(0, "rgba(200,232,250,.75)"); lg.addColorStop(1, "rgba(200,232,250,0)"); cx.strokeStyle = lg; cx.lineWidth = Math.max(1, r * .02); cx.stroke() }
        x.drawImage(c, -r, -r)
    }
    // Reserved share: the game's stone, filling from the top.
    function reserved(x, r, frac) {
        if (frac <= 0) return;
        const y = -r + frac * 2 * r;
        x.save(); x.beginPath(); x.rect(-r, -r, 2 * r, frac * 2 * r); x.clip();
        x.fillStyle = "#4a4640"; x.fillRect(-r, -r, 2 * r, 2 * r);
        texFill(x, T.stone, 0, 0, r * 2.4, 0, "multiply", .9);
        texFill(x, T.speck, 0, 0, r * 1.6, 0, "overlay", .5);
        const g = x.createLinearGradient(0, -r, 0, y); g.addColorStop(0, "rgba(255,240,215,.10)"); g.addColorStop(1, "rgba(0,0,0,.45)");
        x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r);
        x.restore();
        const w = Math.sqrt(Math.max(0, r * r - y * y));
        x.beginPath(); x.moveTo(-w, y); x.lineTo(w, y); x.strokeStyle = "rgba(8,6,5,.9)"; x.lineWidth = r * .03; x.stroke();
        x.beginPath(); x.moveTo(-w, y - r * .025); x.lineTo(w, y - r * .025); x.strokeStyle = "rgba(220,190,140,.35)"; x.lineWidth = r * .012; x.stroke()
    }
    // Glass: depth vignette, the zone's bounce light, a sheen that leans toward the cursor, fresnel rim.
    function glass(x, r, zone, cur) {
        const vg = x.createRadialGradient(-r * .15, -r * .2, r * .3, 0, 0, r);
        vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(.75, "rgba(0,0,0,.22)"); vg.addColorStop(1, "rgba(0,0,0,.72)");
        x.fillStyle = vg; circle(x, 0, 0, r); x.fill();
        const mx = clamp(cur.x, -1, 1), my = clamp(cur.y, -1, 1);
        x.save(); circle(x, 0, 0, r); x.clip(); x.globalCompositeOperation = "screen";
        const bl = x.createRadialGradient(0, r * 1.15, r * .2, 0, r * 1.05, r * .75); bl.addColorStop(0, rgba(zone.bounce, .22)); bl.addColorStop(1, rgba(zone.bounce, 0));
        x.fillStyle = bl; x.fillRect(-r, -r, 2 * r, 2 * r);
        const hx = -r * .32 + mx * r * .16, hy = -r * .42 + my * r * .12;
        const hs = x.createRadialGradient(hx, hy, 0, hx, hy, r * .3); hs.addColorStop(0, rgba(zone.sheen, .55)); hs.addColorStop(.3, rgba(zone.sheen, .14)); hs.addColorStop(1, rgba(zone.sheen, 0)); x.fillStyle = hs; x.fillRect(-r, -r, 2 * r, 2 * r);
        const p = x.createRadialGradient(hx + r * .1, hy + r * .05, 0, hx, hy, r * .06); p.addColorStop(0, "rgba(255,255,255,.9)"); p.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = p; x.fillRect(-r, -r, 2 * r, 2 * r);
        x.restore();
        const fr = x.createRadialGradient(0, 0, r * .86, 0, 0, r); fr.addColorStop(0, "rgba(255,255,255,0)"); fr.addColorStop(1, rgba(zone.sheen, .22));
        x.fillStyle = fr; circle(x, 0, 0, r); x.fill()
    }
    // The carved stone ring with runic notches (a slim one: 10% of the globe's radius).
    function frame(x, r) {
        const k = .5, R = r * (1 + .2 * k);
        x.save(); x.beginPath(); x.arc(0, 0, R, 0, TAU); x.arc(0, 0, r * .99, 0, TAU, true); x.clip("evenodd");
        x.fillStyle = "#5b544b"; x.fillRect(-R, -R, 2 * R, 2 * R);
        texFill(x, T.stone, 0, 0, R * 2.4, .6, "multiply", .95);
        const b = x.createLinearGradient(-R * .6, -R, R * .6, R); b.addColorStop(0, "rgba(255,236,205,.34)"); b.addColorStop(.5, "rgba(0,0,0,0)"); b.addColorStop(1, "rgba(0,0,0,.6)");
        x.fillStyle = b; x.fillRect(-R, -R, 2 * R, 2 * R);
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU + .13, l = (i % 3 ? .07 : .13) * k, o = 1 + .03 * k; groove(x, [[Math.cos(a) * r * o, Math.sin(a) * r * o], [Math.cos(a) * r * (o + l), Math.sin(a) * r * (o + l)]], r * .022 * .7) }
        x.restore();
        x.beginPath(); x.arc(0, 0, R, 0, TAU); x.strokeStyle = "#0b0807"; x.lineWidth = r * .03; x.stroke();
        x.beginPath(); x.arc(0, 0, r * 1.0, 0, TAU); x.strokeStyle = "#0b0807"; x.lineWidth = r * .04; x.stroke();
        x.beginPath(); x.arc(0, 0, R * .985, Math.PI * 1.1, Math.PI * 1.75); x.strokeStyle = "rgba(255,232,190,.28)"; x.lineWidth = r * .015; x.stroke()
    }
    // The XP bar's fill: 10 segments of tea-stained off-white; `pulse` (0..1) brightens it as XP comes in.
    function drawXp(canvas, frac, pulse) {
        const W = canvas.width, H = canvas.height, x = canvas.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
        x.fillStyle = "#0c0a09"; x.fillRect(0, 0, W, H);
        const fill = W * clamp(frac);
        x.fillStyle = "#d8ceb2"; x.fillRect(0, 0, fill, H);
        x.globalCompositeOperation = "multiply"; x.globalAlpha = .55; for (let i = 0; i < fill; i += 256) x.drawImage(T.speck, i, -40, 256, 256); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
        const fs = x.createLinearGradient(0, 0, 0, H); fs.addColorStop(0, "rgba(255,250,235,.35)"); fs.addColorStop(.45, "rgba(255,255,255,0)"); fs.addColorStop(1, "rgba(60,40,20,.35)"); x.fillStyle = fs; x.fillRect(0, 0, fill, H);
        if (pulse > 0) { x.globalCompositeOperation = "lighter"; x.fillStyle = `rgba(255,240,200,${pulse * .3})`; x.fillRect(0, 0, fill, H); x.fillStyle = `rgba(255,240,200,${pulse * .8})`; x.fillRect(fill - 3, 0, 3, H); x.globalCompositeOperation = "source-over" }
        for (let i = 1; i < 10; i++) { const sx = Math.round(W * i / 10); x.fillStyle = "#070505"; x.fillRect(sx - 1.5, -1, 3, H + 2); x.fillStyle = "rgba(201,160,110,.4)"; x.fillRect(sx + 1.5, 0, 1, H) }
        x.strokeStyle = "rgba(0,0,0,.9)"; x.lineWidth = 1.5; x.strokeRect(0, 0, W, H)
    }

    // ---------- The Sentinels: Atanhoa statues after the paperdoll's Labyrinth Sentinel ----------
    const deg = d => d * Math.PI / 180;
    let M;
    const mats = () => M ||= (() => {
        const STONE = { base: "#3b3633", tex: T.stone, light: "#efe3d0", rimColor: "#dfe8ff", rimAlpha: .5, depth: .92, sheen: .5, grime: .75, cracks: .55, round: .1 };
        return { STONE, STONE_D: { ...STONE, base: "#2b2725", rimAlpha: .35, sheen: .35 }, BRASS: { base: "#86703f", tex: T.metal, light: "#ffe2a0", rimColor: "#ffe9b8", rimAlpha: .7, texAlpha: .7, depth: .85, sheen: .85, round: .06, grime: .7, cracks: .2 } }
    })();
    // A segmented stone tentacle: a tapered tube with carved rings.
    function tentacle(ctx, W, H, xf, u, pts, w0, w1, mat) {
        let sm;
        sculpt(ctx, W, H, xf, y => { sm = tube(y, pts, w0, w1, u) }, mat, y => {
            for (let i = 4; i < sm.length - 3; i += 5) {
                const a = sm[i - 1], b = sm[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = i / (sm.length - 1), w = (w0 + (w1 - w0) * k) * u * .95, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
                groove(y, [[sm[i][0] - nx * w, sm[i][1] - ny * w], [sm[i][0] + nx * w, sm[i][1] + ny * w]], Math.max(1, u * .02 * (1 - k * .6)))
            }
        }, u)
    }
    const fanPts = (x0, y0, a, len, curl, sway = 0, n = 7) => {
        const pts = []; let x = x0, y = y0, ang = deg(a);
        for (let i = 0; i <= n; i++) { pts.push([x, y]); ang += deg(curl) / n + Math.sin(i * 1.3 + sway) * .04; x += Math.cos(ang) * len / n; y += Math.sin(ang) * len / n }
        return pts
    };
    // The Atanho head: a smooth stone dome, one great eye, a brass crown of spikes. Returns the eye [x, y, r].
    function head(ctx, W, H, xf, u, hx, hy, tilt) {
        const { STONE, BRASS } = mats();
        sculpt(ctx, W, H, xf, y => { y.beginPath(); y.ellipse(hx, hy, .4 * u, .46 * u, tilt, 0, TAU); y.fill() }, STONE, y => {
            const ex = hx + Math.cos(tilt + deg(90)) * .02 * u + .07 * u, ey = hy + .04 * u;
            y.beginPath(); y.ellipse(ex, ey, .2 * u, .21 * u, tilt, 0, TAU); y.fillStyle = "rgba(4,3,3,.95)"; y.fill();
            y.beginPath(); y.ellipse(ex, ey, .25 * u, .26 * u, tilt, deg(200), deg(340)); y.strokeStyle = "rgba(255,240,220,.16)"; y.lineWidth = u * .025; y.stroke();
            groove(y, [[hx - .3 * u, hy + .28 * u], [hx, hy + .36 * u], [hx + .28 * u, hy + .3 * u]], u * .02)
        }, u);
        sculpt(ctx, W, H, xf, y => {
            y.save(); y.translate(hx, hy - .32 * u); y.rotate(tilt);
            const bw = .36 * u, bh = .08 * u;
            y.beginPath(); y.ellipse(0, 0, bw, bh * 1.6, 0, deg(180), deg(360)); y.lineTo(bw, bh * .8); y.ellipse(0, bh * .8, bw, bh * 1.6, 0, 0, deg(180), true); y.closePath(); y.fill();
            for (let i = 0; i < 5; i++) { const k = i / 4 - .5, sx = k * bw * 1.7, sy = -Math.cos(k * 2.2) * bh * 1.2, h = .2 * u * (1 - Math.abs(k) * .7); y.beginPath(); y.moveTo(sx - .04 * u, sy); y.lineTo(sx, sy - h); y.lineTo(sx + .04 * u, sy); y.closePath(); y.fill() }
            y.restore()
        }, BRASS, null, u);
        return [hx + .07 * u, hy + .04 * u, .085 * u]
    }
    // The Sentinel stands tall with its glaive upright beside the globe, tentacles fanned wide. Origin: its feet,
    // on its centre line; +x faces the Battlefield.
    // across: the glaive held diagonally across its chest, blade up toward the Battlefield (the right-hand Sentinel).
    function sentinel(ctx, W, H, xf, u, across) {
        const { STONE, STONE_D, BRASS } = mats();
        [[-100, 2.4, 120], [-72, 2.7, 125], [-44, 2.8, 120], [-16, 2.5, 105]].forEach(([a, l, c], i) => tentacle(ctx, W, H, xf, u, fanPts(.1 * u, -3.8 * u, a, l * u, c, i + .9), .2, .07, i % 2 ? STONE_D : STONE));
        if (!across) sculpt(ctx, W, H, xf, y => {
            y.beginPath(); y.rect(1.02 * u, -5.3 * u, .07 * u, 5.4 * u); y.fill();
            P(y, [[1.02 * u, -5.22 * u], [1.25 * u, -5.55 * u, 1.18 * u, -6.0 * u], [1.48 * u, -5.62 * u, 1.36 * u, -5.12 * u], [1.24 * u, -5.1 * u], [1.09 * u, -5.0 * u]]); y.fill()
        }, STONE_D, y => { groove(y, [[1.1 * u, -5.25 * u], [1.32 * u, -5.7 * u]], u * .015, "rgba(0,0,0,.5)", "rgba(230,240,255,.35)") }, u);
        if (!across) sculpt(ctx, W, H, xf, y => { [-4.6, -2.0].forEach(yy => { y.beginPath(); y.rect(1.0 * u, yy * u, .11 * u, .1 * u); y.fill() }) }, BRASS, null, u);
        sculpt(ctx, W, H, xf, y => {
            P(y, [[-.72 * u, -3.85 * u], [-.8 * u, -4.05 * u, -.5 * u, -4.1 * u], [.5 * u, -4.1 * u], [.82 * u, -4.05 * u, .74 * u, -3.85 * u], [.46 * u, -2.3 * u], [.4 * u, 0], [-.4 * u, 0], [-.46 * u, -2.3 * u]]); y.fill()
        }, STONE, y => {
            y.lineWidth = u * .045; y.strokeStyle = "rgba(160,130,80,.9)";
            [.3, .15].forEach(rr => { y.beginPath(); y.arc(0, -3.25 * u, rr * u, 0, TAU); y.stroke() });
            y.beginPath(); y.arc(0, -3.25 * u, .08 * u, 0, TAU); y.fillStyle = "rgba(232,163,60,.75)"; y.fill();
            groove(y, [[-.5 * u, -3.75 * u], [-.3 * u, -3.55 * u], [-.35 * u, -3.35 * u]], u * .02, "rgba(0,0,0,.6)", "rgba(230,240,255,.18)");
            groove(y, [[.35 * u, -2.75 * u], [.2 * u, -2.6 * u], [.24 * u, -2.45 * u]], u * .02, "rgba(0,0,0,.6)", "rgba(230,240,255,.18)")
        }, u);
        sculpt(ctx, W, H, xf, y => { y.beginPath(); y.rect(-.47 * u, -2.42 * u, .94 * u, .16 * u); y.fill() }, BRASS, null, u);
        if (!across) sculpt(ctx, W, H, xf, y => { tube(y, [[.62 * u, -3.85 * u], [.95 * u, -3.45 * u], [1.0 * u, -3.0 * u]], .13, .1, u); y.beginPath(); y.ellipse(1.06 * u, -2.95 * u, .13 * u, .1 * u, 0, 0, TAU); y.fill() }, STONE, null, u);
        else {
            // the shaft runs from the butt low behind it, across the chest rings, to the blade over its shoulder
            const bx = -1.1 * u, by = -1.6 * u, rot = Math.atan2(2.7, 4), Ls = 4.4 * u, ax = Math.sin(rot), ay = -Math.cos(rot), on = k => [bx + ax * k * u, by + ay * k * u];
            const frameOf = y => { y.translate(bx, by); y.rotate(rot) };
            sculpt(ctx, W, H, xf, y => {
                y.save(); frameOf(y); y.beginPath(); y.rect(-.035 * u, -Ls, .07 * u, Ls); y.fill();
                y.translate(-1.055 * u, 5.3 * u - Ls);
                P(y, [[1.02 * u, -5.22 * u], [1.25 * u, -5.55 * u, 1.18 * u, -6.0 * u], [1.48 * u, -5.62 * u, 1.36 * u, -5.12 * u], [1.24 * u, -5.1 * u], [1.09 * u, -5.0 * u]]); y.fill(); y.restore()
            }, STONE_D, y => { y.save(); frameOf(y); y.translate(-1.055 * u, 5.3 * u - Ls); groove(y, [[1.1 * u, -5.25 * u], [1.32 * u, -5.7 * u]], u * .015, "rgba(0,0,0,.5)", "rgba(230,240,255,.35)"); y.restore() }, u);
            sculpt(ctx, W, H, xf, y => { y.save(); frameOf(y); [1.0, 3.6].forEach(k => { y.beginPath(); y.rect(-.055 * u, -k * u, .11 * u, .1 * u); y.fill() }); y.restore() }, BRASS, null, u);
            // hands: the far one low at its side, the near one crossing its chest, gripping the shaft
            const lo = on(.75), hi = on(2.55);
            sculpt(ctx, W, H, xf, y => {
                tube(y, [[-.62 * u, -3.85 * u], [-.86 * u, -3.0 * u], [lo[0] + .04 * u, lo[1] - .08 * u]], .13, .1, u); y.beginPath(); y.ellipse(lo[0], lo[1], .13 * u, .1 * u, rot, 0, TAU); y.fill();
                tube(y, [[.62 * u, -3.85 * u], [.98 * u, -3.25 * u], [hi[0] + .12 * u, hi[1] + .06 * u]], .13, .1, u); y.beginPath(); y.ellipse(hi[0], hi[1], .13 * u, .1 * u, rot, 0, TAU); y.fill()
            }, STONE, null, u)
        }
        const [ex, ey, er] = head(ctx, W, H, xf, u, .12 * u, -4.55 * u, .05);
        ctx.save(); ctx.setTransform(...xf); glowEye(ctx, ex, ey, er, "#e8a33c"); ctx.restore()
    }
    // One statue, drawn once per size into its own canvas (both sides reuse it, mirrored).
    let statueCache = {};
    function statue(u, across) {
        const key = Math.round(u * 100);
        if (statueCache[!!across]?.key === key) return statueCache[!!across];
        const ox = 1.2 * u, oy = 6.4 * u, c = document.createElement("canvas");
        c.width = Math.ceil(4.6 * u); c.height = Math.ceil(6.8 * u);
        sentinel(c.getContext("2d"), c.width, c.height, [1, 0, 0, 1, ox, oy], u, across);
        return statueCache[!!across] = { key, c, ox, oy }
    }

    // ---------- The dock: carved stone reaching into the Battleground's lower corners to hold the globes, joined by
    // a channel that hugs the XP bar. The Battleground's border runs round all of it as one line. ----------
    const rrect = (x, l, t, w, h, rad) => { x.beginPath(); x.roundRect ? x.roundRect(l, t, w, h, rad) : x.rect(l, t, w, h) };
    function geometry(W, H, u, dpr) {
        const chH = Math.round(u * .36), pad = Math.round(u * .07), bot = Math.round(u * .05);
        const cx = 1.5 * u, cy = H - 1.27 * u;
        return { u, dpr, W, H, cx, cxR: W - cx, cy, R: 1.27 * u, chH, pad, chTop: H - bot - chH, band: chH + bot + u * .03, gr: u * 1.2 / 1.1 }
    }
    function drawDock(canvas, g) {
        const { W, H, u, cx, cxR, cy, R, chH, pad, chTop, band, dpr } = g, x = canvas.getContext("2d");
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
        drawStatues(x, g);
        const [mk, mx] = scratch(6, W, H); mx.fillStyle = "#000";
        mx.beginPath(); mx.arc(cx, cy, R, 0, TAU); mx.rect(-4, cy, cx + 4, H - cy + 4); mx.fill();
        mx.beginPath(); mx.arc(cxR, cy, R, 0, TAU); mx.rect(cxR, cy, W - cxR + 4, H - cy + 4); mx.fill();
        mx.beginPath(); mx.rect(-4, H - band, W + 8, band + 4); mx.fill();
        // cast shadow onto the Battleground
        x.save(); x.filter = `blur(${u * .1}px)`; x.globalAlpha = .7; x.drawImage(mk, 0, -u * .04); x.restore();
        // the body: the frames' carved stone, with a lit lip along the edge that meets the Battleground
        const [bd, bx] = scratch(7, W, H); bx.drawImage(mk, 0, 0); bx.globalCompositeOperation = "source-in"; bx.fillStyle = "#57504a"; bx.fillRect(0, 0, W, H);
        bx.globalCompositeOperation = "multiply"; bx.globalAlpha = .95; for (let ty = 0; ty < H; ty += 300) for (let tx = 0; tx < W; tx += 300) bx.drawImage(T.stone, tx, ty, 300, 300);
        bx.globalAlpha = .45; for (let ty = 0; ty < H; ty += 320) for (let tx = 0; tx < W; tx += 320) bx.drawImage(T.swirl, tx, ty, 320, 320); bx.globalAlpha = 1;
        const [bv, vx] = scratch(8, W, H); vx.drawImage(mk, 0, 0); vx.globalCompositeOperation = "destination-out"; vx.drawImage(mk, 0, u * .035);
        vx.globalCompositeOperation = "source-in"; vx.fillStyle = "rgba(255,236,205,.35)"; vx.fillRect(0, 0, W, H);
        bx.globalCompositeOperation = "source-atop"; bx.drawImage(bv, 0, 0);
        const sh = bx.createLinearGradient(0, H - 2.6 * u, 0, H); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.45)"); bx.fillStyle = sh; bx.fillRect(0, 0, W, H);
        bx.globalCompositeOperation = "destination-in"; bx.drawImage(mk, 0, 0); bx.globalCompositeOperation = "source-over";
        x.drawImage(bd, 0, 0);
        // one border line: the stage's outline, wrapping round the dock instead of running through it
        const [hl, hx] = scratch(8, W, H); hx.strokeStyle = "rgba(201,160,110,.42)"; hx.lineWidth = Math.max(1, dpr) * 2;
        rrect(hx, 0, 0, W, H, 8 * dpr); hx.stroke();
        [cx, cxR].forEach(c => { hx.beginPath(); hx.arc(c, cy, R, 0, TAU); hx.stroke() });
        hx.beginPath(); hx.moveTo(0, H - band); hx.lineTo(W, H - band); hx.stroke();
        hx.globalCompositeOperation = "destination-out"; hx.drawImage(mk, 0, 0); x.drawImage(hl, 0, 0);
        // the channel: carved stone that holds the XP bar tight on every side, running under both frames
        x.save(); rrect(x, cx, chTop, cxR - cx, chH, chH * .18); x.clip();
        x.fillStyle = "#5b544b"; x.fillRect(cx, chTop, cxR - cx, chH);
        x.globalCompositeOperation = "multiply"; for (let tx = cx; tx < cxR; tx += 256) x.drawImage(T.stone, tx, chTop - 60, 256, 256); x.globalCompositeOperation = "source-over";
        const cs = x.createLinearGradient(0, chTop, 0, chTop + chH); cs.addColorStop(0, "rgba(255,236,205,.3)"); cs.addColorStop(.25, "rgba(0,0,0,0)"); cs.addColorStop(1, "rgba(0,0,0,.55)"); x.fillStyle = cs; x.fillRect(cx, chTop, cxR - cx, chH);
        x.restore();
        rrect(x, cx, chTop, cxR - cx, chH, chH * .18); x.strokeStyle = "#0b0807"; x.lineWidth = u * .03; x.stroke();
        x.fillStyle = "#050404"; x.fillRect(cx, chTop + pad, cxR - cx, chH - 2 * pad);
        const lw = Math.max(1, u * .012); x.strokeStyle = "rgba(255,232,190,.22)"; x.lineWidth = lw; x.beginPath(); x.moveTo(cx, chTop + chH - pad + lw / 2); x.lineTo(cxR, chTop + chH - pad + lw / 2); x.stroke();
        work.forEach(c => { c.width = c.height = 1 }) // let go of the full-stage scratch canvases
    }
    function drawStatues(x, g) {
        const { W, H, u, dpr } = g;
        // set 15px down and 10px in from the stage's edge, at 90% of the globe's scale
        const s = statue(u * .9), dx = .12 * u + 10 * dpr * (u / (GLOBE_R * dpr)), dy = 15 * dpr * (u / (GLOBE_R * dpr));
        x.setTransform(1, 0, 0, 1, dx, H + dy); x.drawImage(s.c, -s.ox, -s.oy);
        const sr = statue(u * .9, true); x.setTransform(-1, 0, 0, 1, W - dx, H + dy); x.drawImage(sr.c, -sr.ox, -sr.oy);
        x.setTransform(1, 0, 0, 1, 0, 0)
    }
    function drawGlobe(canvas, g, spec, t) {
        const x = canvas.getContext("2d"), r = g.gr, S = canvas.width;
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.translate(S / 2, S / 2);
        const L = spec.ci ? LIQ.es : LIQ[spec.kind];
        x.save(); circle(x, 0, 0, r); x.clip();
        x.fillStyle = "#07060a"; x.fillRect(-r, -r, 2 * r, 2 * r);
        const resid = x.createRadialGradient(0, r * .4, 0, 0, 0, r); resid.addColorStop(0, rgba(L.deep, .9)); resid.addColorStop(1, "rgba(0,0,0,1)"); x.fillStyle = resid; x.fillRect(-r, -r, 2 * r, 2 * r);
        reserved(x, r, spec.reservedFrac);
        if (spec.ghost > spec.level + .002) { // what a big hit just took: a pale band that drains after it
            const top = Math.max(r - spec.ghost * 2 * r, -r + spec.reservedFrac * 2 * r);
            x.fillStyle = rgba(L.line, .22); x.fillRect(-r, top, 2 * r, (spec.ghost - spec.level) * 2 * r)
        }
        liquid(x, r, spec.level, L, t, -r + spec.reservedFrac * 2 * r);
        if (!spec.ci && spec.es > 0) esLayer(x, r, spec.es, t);
        glass(x, r, spec.zone, spec.cursor);
        x.restore();
        frame(x, r)
    }


    // ---------- On the combat screen ----------
    // The globes show while the Battleground is on (bgApply calls globesApply); with it off or minimized the
    // combat screen is exactly as it was. Panel, value and scale choices live on the character (player.globes).
    const GLOBE_R = 62, ZONE_LIGHT = {
        labyrinth: { sheen: "#e6dcff", bounce: "#7a4fd0" },
        beach: { sheen: "#e8f0ff", bounce: "#5a7890" },
        caves: { sheen: "#f0e6d8", bounce: "#8a6a3c" },
        marsh: { sheen: "#e6f0d8", bounce: "#5f7a3a" },
        keep: { sheen: "#efe4d6", bounce: "#7a5a46" },
        wastes: { sheen: "#ffe2c0", bounce: "#d0602a" }
    };
    const gl = { on: false, built: false, g: null, values: null, ease: {}, moving: false, cursor: [{ x: -.5, y: -.7 }, { x: .2, y: -.4 }], pulse: 0, xpKey: "", raf: 0, last: 0, home: {} };
    // The panel's and the popout's places and choices ride the save (normalizeLoadedState), so a popped-out box stays
    // where it was left across zones, maps and reloads; a missing or bad value falls back to its default.
    const GLOBE_PREFS = { open: false, popped: false, locked: false, x: 560, y: 220, mini: false, miniX: 40, miniY: 56, hide: {}, hideRes: {}, scale: 1 };
    window.normalizeGlobePrefs = saved => {
        const p = Object.fromEntries(Object.entries(GLOBE_PREFS).map(([key, base]) => {
            const v = saved?.[key];
            if (typeof base === "object") return [key, v && typeof v === "object" && !Array.isArray(v) ? { ...v } : {}];
            return [key, typeof v === typeof base && (typeof v !== "number" || Number.isFinite(v)) ? v : base]
        }));
        p.scale = clamp(p.scale, .75, 1.25);
        return p
    };
    const prefs = () => player.globes ||= normalizeGlobePrefs();
    const q = s => document.querySelector(s);
    const svg = d => `<svg viewBox="0 0 14 14" aria-hidden="true"><path d="${d}"/></svg>`;

    function build() {
        if (gl.built) return;
        gl.built = true;
        const stage = el("bgStage"), col = q("#combatView .exile-column"), grid = col.parentElement;
        col.insertAdjacentHTML("afterbegin", `<div class="gl-panel-head"><h3 class="gl-grip">Character</h3><span><button type="button" class="gl-ctl gl-lock" data-tip="Lock in place: clicks pass through. Hover the padlock to unlock.">${svg("M3.5 6.5h7v6h-7zM5 6.5V4.5a2 2 0 0 1 4 0v2")}</button><button type="button" class="gl-ctl gl-pop">Pop Out</button></span></div>`);
        col.insertAdjacentHTML("beforeend", `<div class="gl-panel-foot"><button type="button" class="gl-ctl gl-reattach">Reattach</button></div>`);
        q("#combatView .exile-column > .fighter").insertAdjacentHTML("afterbegin", `<button type="button" class="gl-ctl gl-mini-out" data-tip="Pop out Est. DPS and Effective Life">${svg("M8 2h4v4M12 2 7 7M10 9v3H2V4h3")}</button>`);
        grid.insertAdjacentHTML("beforeend", `<button type="button" class="gl-tab gl-hide" data-tip="Hide Panel (${hotkeyLabel("character")})" data-tip-key="Hide Panel ({key})" data-hotkey="character">${svg("M8.5 3 4.5 7l4 4")}</button>`);
        stage.insertAdjacentHTML("beforeend", `<button type="button" class="gl-tab gl-show" data-tip="Character Panel (${hotkeyLabel("character")})" data-tip-key="Character Panel ({key})" data-hotkey="character">${svg("M5.5 3l4 4-4 4")}</button><div class="gl-top"></div>`
            + `<div class="gl-hud"><canvas class="gl-dock"></canvas><canvas class="gl-xp" data-tip=""></canvas><canvas class="gl-globe gl-life"></canvas><canvas class="gl-globe gl-mana"></canvas><div class="gl-val gl-life"></div><div class="gl-val gl-mana"></div></div>`
            + `<div class="gl-mini" hidden><div class="gl-mini-vals"></div><button type="button" class="gl-ctl gl-mini-in" data-tip="Put back in the panel">${svg("M3.5 3.5l7 7M10.5 3.5l-7 7")}</button></div><div class="gl-menu" hidden></div>`);
        el("combatView").append(q(".gl-mini")); // free of the Battleground: it can sit anywhere on the page
        const controls = el("returnTownButton").parentNode;
        gl.home.ret = [controls, controls.parentNode, controls.nextSibling];
        gl.home.banner = [el("mapBanner").parentNode, el("mapBanner").nextSibling];
        q(".gl-show").addEventListener("click", () => setPref({ open: true }));
        q(".gl-hide").addEventListener("click", () => setPref({ open: false }));
        q(".gl-pop").addEventListener("click", () => { const r = layoutRect(grid); setPref({ popped: true, open: true, x: Math.round(r.left + 60), y: Math.round(r.top + 120) }) });
        q(".gl-reattach").addEventListener("click", () => setPref({ popped: false, locked: false }));
        q(".gl-lock").addEventListener("click", () => setPref({ locked: !prefs().locked }));
        q(".gl-lock").addEventListener("mouseenter", () => { if (prefs().locked) setPref({ locked: false }) });
        q(".gl-mini-out").addEventListener("click", () => { const s = layoutRect(stage); setPref({ mini: true, miniX: Math.round(s.left + 40), miniY: Math.round(s.top + 56) }) });
        q(".gl-mini-in").addEventListener("click", () => setPref({ mini: false }));
        drag(q(".gl-panel-head"), () => prefs().popped && !prefs().locked, (x, y) => ({ x, y }), col);
        drag(q(".gl-mini"), () => true, (x, y) => ({ miniX: x, miniY: y }), q(".gl-mini"));
        onHeroBarMove(position);
        // right-click a globe: Detailed Stats, Show/Hide Value, Scale
        document.querySelectorAll(".gl-globe").forEach(c => c.addEventListener("contextmenu", event => { event.preventDefault(); openMenu(c.classList.contains("gl-life") ? "life" : "mana", event) }));
        q(".gl-menu").addEventListener("click", event => {
            const b = event.target.closest("[data-gl]"); if (!b) return;
            const act = b.dataset.gl, p = prefs();
            if (act === "stats") { closeMenu(); openDetailedStats() }
            else if (act === "value") { closeMenu(); setPref({ hide: { ...p.hide, [gl.menuFor]: !p.hide[gl.menuFor] } }) }
            else if (act === "res") { closeMenu(); setSetting(RES_SETTING[gl.menuFor], !hidesRes(gl.menuFor)) }
            else { setPref({ scale: Math.round(clamp((p.scale || 1) + (act === "up" ? .05 : -.05), .75, 1.25) * 100) / 100 }); menuHtml() }
        });
        document.addEventListener("pointerdown", event => { if (!event.target.closest(".gl-menu")) closeMenu() });
        document.addEventListener("keydown", event => { if (event.key === "Escape") closeMenu() });
        // the glass leans its sheen toward the cursor, wherever it is on the page; frameTick eases it there
        document.addEventListener("pointermove", event => {
            if (!gl.g || !gl.on) return;
            const s = layoutRect(stage), mx = event.clientX / uiZoom - s.left, my = event.clientY / uiZoom - s.top, d = gl.g.dpr, k = Math.max(3 * gl.g.gr / d, viewW() * .45);
            gl.aim = [[gl.g.cx / d, 0], [gl.g.cxR / d, 1]].map(([c, i]) => ({ x: clamp((mx - c) / k, -1, 1), y: clamp((my - gl.g.cy / d) / k, -1, 1) }));
            wake()
        });
        new ResizeObserver(() => gl.on && layout()).observe(stage);
        document.addEventListener("visibilitychange", () => { if (!document.hidden && gl.on) { gl.g = null; layout() } })
    }
    // Drag a popped-out box by its handle; place(x, y) maps the box's new top-left (page px) to prefs.
    function drag(handle, can, place, box) {
        dragByHandle(handle, box, can, (x, y) => { Object.assign(prefs(), place(x, y)); position() }, requestAutosave)
    }
    // C in combat: slide the Character panel out or away (only while the globes hide it).
    window.globesTogglePanel = () => gl.on && (setPref({ open: !prefs().open }), true);
    function setPref(change) { Object.assign(prefs(), change); requestAutosave(); applyState(); if ("scale" in change || "hide" in change) layout(); else values() }
    function applyState() {
        const p = prefs(), cv = el("combatView");
        cv.classList.toggle("gl-open", gl.on && p.open);
        cv.classList.toggle("gl-popped", gl.on && p.popped);
        cv.classList.toggle("gl-locked", gl.on && p.popped && p.locked);
        cv.classList.toggle("gl-mini-on", gl.on && p.mini);
        q(".gl-mini").hidden = !gl.on || !p.mini;
        position()
    }
    function position() {
        const p = prefs(), col = q("#combatView .exile-column");
        if (gl.on && p.popped) placeFloating(col, p.x, p.y); else col.style.left = col.style.top = col.style.visibility = "";
        if (gl.on && p.mini) placeFloating(q(".gl-mini"), p.miniX, p.miniY)
    }
    function openMenu(which, event) {
        gl.menuFor = which; menuHtml();
        const m = q(".gl-menu"), s = layoutRect(el("bgStage"));
        m.hidden = false;
        m.style.left = `${Math.min(event.clientX / uiZoom - s.left, s.width - m.offsetWidth - 6)}px`;
        m.style.top = `${Math.max(6, event.clientY / uiZoom - s.top - m.offsetHeight - 6)}px`
    }
    function menuHtml() {
        const p = prefs();
        q(".gl-menu").innerHTML = `<button type="button" data-gl="stats">See Detailed Stats</button><button type="button" data-gl="value">${p.hide[gl.menuFor] ? "Show" : "Hide"} Value</button>${canHideRes(gl.menuFor) ? `<button type="button" data-gl="res">${hidesRes(gl.menuFor) ? "Show" : "Hide"} Reservation</button>` : ""}<hr><div class="gl-scale">Scale <span><button type="button" data-gl="down" aria-label="Smaller"${p.scale <= .75 ? " disabled" : ""}>‹</button><b>${Math.round((p.scale || 1) * 100)}%</b><button type="button" data-gl="up" aria-label="Larger"${p.scale >= 1.25 ? " disabled" : ""}>›</button></span></div>`
    }
    // Hide Reservation (PoE): the globe fills to what you can use, leaving out the reserved stone. Mana always offers
    // it; Life only once something reserves Life (or it is already on).
    // Hide Reservation is Settings > Hide reserved Life / Mana, for every character; the globe's menu flips the same setting.
    const RES_SETTING = { life: "hideResLife", mana: "hideResMana" }, hidesRes = k => Boolean(setting(RES_SETTING[k]));
    onSetting(key => { if (Object.values(RES_SETTING).includes(key) && gl.built) { delete gl.ease.life; delete gl.ease.mana; values() } });
    const canHideRes = k => k === "mana" || hidesRes(k) || (gl.reserved?.[k] || 0) > 0;
    function unreserved(spec, k) {
        const f = spec.reservedFrac || 0;
        return f > 0 && hidesRes(k) ? { ...spec, level: Math.min(1, spec.level / Math.max(1e-6, 1 - f)), reservedFrac: 0 } : spec
    }
    function closeMenu() { const m = q(".gl-menu"); if (m) m.hidden = true }

    // Moves Return to Town (with the speed button under it) into the Battleground and the packs meter above it,
    // or puts them back.
    function relocate(on) {
        const [controls, home, next] = gl.home.ret, banner = el("mapBanner");
        if (on) { q(".gl-top").append(controls); el("bgStage").before(banner) }
        else { home.insertBefore(controls, next); gl.home.banner[0].insertBefore(banner, gl.home.banner[1]) }
    }
    window.globesApply = function () {
        if (!hasRealPage() || !el("bgStage")) return;
        const on = typeof bgOn === "function" && bgOn() && Boolean(player);
        if (on === gl.on && (!on || gl.built)) { if (on) layout(); return }
        if (on) build();
        if (!gl.built) return;
        gl.on = on;
        el("combatView").classList.toggle("globes", on);
        relocate(on);
        if (!on) closeMenu();
        applyState();
        if (on) { gl.player = player; gl.g = null; layout() }
    };

    // Sizes every canvas to the stage, and draws the parts that only change with size: statues, dock.
    function layout() {
        const stage = el("bgStage"); if (!gl.on || !stage.clientWidth) return;
        bake();
        const p = prefs(), sw = stage.clientWidth, sh = stage.clientHeight, dpr = (devicePixelRatio || 1) * uiZoom, r = GLOBE_R * (p.scale || 1);
        const W = Math.round(sw * dpr), H = Math.round(sh * dpr), key = [W, H, r].join();
        if (gl.g?.key !== key) {
            const g = gl.g = { ...geometry(W, H, r * dpr, dpr), key };
            const dock = q(".gl-dock"); dock.width = W; dock.height = H; dock.style.width = `${sw}px`; dock.style.height = `${sh}px`;
            drawDock(dock, g);
            const S = Math.ceil(g.gr * 2.3);
            [["life", g.cx], ["mana", g.cxR]].forEach(([k, c]) => { const cv = q(`.gl-globe.gl-${k}`); cv.width = cv.height = S; Object.assign(cv.style, { width: `${S / dpr}px`, height: `${S / dpr}px`, left: `${(c - S / 2) / dpr}px`, top: `${(g.cy - S / 2) / dpr}px` }) });
            const xl = g.cx + g.u * .5, xr = g.cxR - g.u * .5, xp = q(".gl-xp");
            xp.width = Math.round(xr - xl); xp.height = Math.round(g.chH - 2 * g.pad);
            Object.assign(xp.style, { left: `${xl / dpr}px`, top: `${(g.chTop + g.pad) / dpr}px`, width: `${xp.width / dpr}px`, height: `${xp.height / dpr}px` });
            const vb = `${(H - g.cy + g.u * 1.2) / dpr + 4}px`;
            Object.assign(q(".gl-val.gl-life").style, { left: `${g.cx / dpr}px`, bottom: vb });
            Object.assign(q(".gl-val.gl-mana").style, { left: `${g.cxR / dpr}px`, bottom: vb });
            gl.drawnXp = null
        }
        values()
    }
    // XP and Infinite packs per hour for the XP bar's tooltip: every gain is logged, and the rate is taken over the
    // last 10 minutes.
    const xpLog = [], infLog = [];
    if (typeof gainInfiniteKill === "function") {
        const base = gainInfiniteKill;
        window.gainInfiniteKill = function () { infLog.push([Date.now(), 1, player]); return base.apply(this, arguments) }
    }
    if (typeof gainExperience === "function") {
        const base = gainExperience;
        window.gainExperience = function () {
            const l = player.level, x = player.xp, nx = player.xpNext, r = base.apply(this, arguments);
            let got = player.level === l ? player.xp - x : nx - x + player.xp;
            for (let k = l + 1; k < player.level; k++) got += getXpRequired(k);
            if (got > 0) xpLog.push([Date.now(), got, player]);
            return r
        }
    }
    function perHour(log) {
        const now = Date.now();
        while (log.length && (now - log[0][0] > 6e5 || log[0][2] !== player)) log.shift();
        if (!log.length) return 0;
        return log.reduce((sum, e) => sum + e[1], 0) / Math.max(6e4, now - log[0][0]) * 36e5
    }
    // Reads Life, Energy Shield, Mana, reservation and XP; called from renderPlayer.
    function read() {
        const maxHp = getMaxHp(), maxEs = getMaxEs(), res = getReservation(), total = getTotalMana(), maxMana = getMaxMana(), ci = hasChaosInoculation();
        const capped = player.level === MAX_LEVEL, infinite = capped && infiniteUnlocked();
        const xp = capped ? (infinite ? ((player.infiniteKills || 0) % INFINITE_KILLS_PER_RANK) / INFINITE_KILLS_PER_RANK : 0) : player.xp / Math.max(1, player.xpNext);
        const zone = ZONE_LIGHT[player.mapRun ? "labyrinth" : player.zone] || ZONE_LIGHT.labyrinth;
        return {
            zone, ci, xp, xpKey: `${player.level}:${capped && infinite ? getInfiniteRank() : ""}`,
            xpTip: infinite ? `Ruin ${getInfiniteRank()}: ${(player.infiniteKills || 0) % INFINITE_KILLS_PER_RANK} / ${INFINITE_KILLS_PER_RANK} packs. ${formatBig(Math.round(perHour(infLog)))} packs per hour, ${formatNumber(perHour(infLog) / INFINITE_KILLS_PER_RANK)} Ranks per hour (last 10 minutes)` : capped ? "Experience: level cap" : `Experience: ${formatBig(player.xp)} / ${formatBig(player.xpNext)}. ${formatBig(Math.round(perHour(xpLog)))} XP per hour (last 10 minutes)`,
            life: { kind: "life", ci, zone, level: ci ? (maxEs > 0 ? player.es / maxEs : 0) : player.hp / Math.max(1, maxHp), es: maxEs > 0 ? player.es / maxEs : 0, reservedFrac: ci ? 0 : auraLifePct() },
            mana: { kind: "mana", ci: false, zone, level: player.mana / Math.max(1, total), es: 0, reservedFrac: total > 0 ? res.mana / total : 0 },
            text: {
                life: (ci ? "" : `<span>${formatBig(player.hp)}/${formatBig(maxHp)}</span>`) + (maxEs > 0 ? `<span class="es">${formatBig(player.es)}/${formatBig(maxEs)}</span>` : ""),
                mana: `<span>${formatBig(Math.floor(player.mana))}/${formatBig(maxMana)}</span>` + (res.mana && !hidesRes("mana") ? `<span class="res">${formatBig(res.mana)} Reserved</span>` : "")
            }
        }
    }
    function values() {
        if (!gl.on || !gl.g || !player) return;
        const v = read(), p = prefs(), old = gl.values;
        if (old && old.xpKey === v.xpKey && v.xp > old.xp + 1e-9) gl.pulse = 1; // XP came in
        gl.reserved = { life: v.life.reservedFrac, mana: v.mana.reservedFrac };
        v.life = unreserved(v.life, "life"); v.mana = unreserved(v.mana, "mana");
        gl.values = v;
        ["life", "mana"].forEach(k => { const box = q(`.gl-val.gl-${k}`); box.hidden = Boolean(p.hide[k]); if (box.innerHTML !== v.text[k]) box.innerHTML = v.text[k] });
        q(".gl-xp").dataset.tip = v.xpTip;
        if (p.mini) { const head = q("#playerStats .qs-head"); if (head && q(".gl-mini-vals").innerHTML !== head.innerHTML) q(".gl-mini-vals").innerHTML = head.innerHTML }
        wake()
    }
    // Called from renderPlayer: picks up a character just loaded (its own panel and scale) and the latest values.
    window.globesUpdate = function () {
        if (!hasRealPage() || !player) return;
        const want = typeof bgOn === "function" && bgOn();
        if (want !== gl.on) return globesApply();
        if (gl.on && gl.player !== player) { gl.player = player; gl.values = null; gl.ease = {}; applyState(); gl.g = null; return layout() }
        values()
    };
    // Draws the globes and XP bar, then keeps the liquid slowly turning (about 20 frames a second) while shown.
    function wake() { if (!gl.raf) gl.raf = requestAnimationFrame(frameTick) }
    // The globes show eased levels: small changes drain or fill smoothly over about a quarter second; a change of
    // more than 15% of the globe lands at once, and a loss leaves a pale ghost of the old level that catches up.
    function ease(key, target, dt) {
        const s = gl.ease[key] ||= { v: target, ghost: target, hold: 0 };
        if (Math.abs(target - s.v) > .15) { if (target < s.v) { s.ghost = Math.max(s.ghost, s.v); s.hold = .35 } s.v = target }
        else s.v += (target - s.v) * (1 - Math.exp(-dt / .08));
        if (Math.abs(target - s.v) < .0005) s.v = target;
        if (s.ghost > s.v) { if ((s.hold -= dt) <= 0) s.ghost = Math.max(s.v, s.ghost - dt * .8) } else s.ghost = s.v;
        if (s.v !== target || s.ghost > s.v) gl.moving = true;
        return s
    }
    function frameTick(now) {
        gl.raf = 0;
        if (!gl.on || !gl.g || !gl.values || document.hidden || el("combatView").hidden) return;
        if (now - gl.last < (gl.moving ? 15 : 48)) return wake();
        const dt = Math.min(.2, (now - gl.last) / 1000); gl.last = now;
        const v = gl.values, t = setting("reduceMotion") ? 0 : now / 1000; // Reduce motion stills the liquid
        gl.moving = false;
        if (gl.aim) gl.cursor = gl.cursor.map((c, i) => { // the glint glides after the cursor
            const a = gl.aim[i], f = 1 - Math.exp(-dt / .09), n = { x: c.x + (a.x - c.x) * f, y: c.y + (a.y - c.y) * f };
            if (Math.abs(a.x - n.x) + Math.abs(a.y - n.y) > .002) gl.moving = true; else return a;
            return n
        });
        const life = ease("life", v.life.level, dt), es = ease("es", v.life.es, dt), mana = ease("mana", v.mana.level, dt);
        drawGlobe(q(".gl-globe.gl-life"), gl.g, { ...v.life, level: life.v, ghost: life.ghost, es: es.v, cursor: gl.cursor[0] }, t);
        drawGlobe(q(".gl-globe.gl-mana"), gl.g, { ...v.mana, level: mana.v, ghost: mana.ghost, cursor: gl.cursor[1] }, t + 7);
        const xpState = `${v.xp.toFixed(4)}:${gl.pulse > 0}`;
        if (gl.pulse > 0 || gl.drawnXp !== xpState) { drawXp(q(".gl-xp"), v.xp, gl.pulse); gl.drawnXp = xpState; gl.pulse = Math.max(0, gl.pulse - dt * 1.6) }
        wake()
    }
})();
