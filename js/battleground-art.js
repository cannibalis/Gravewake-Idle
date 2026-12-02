// ----- Battleground art -----
// Every sprite, effect and backdrop on the combat stage, drawn in code. Sprites face right with their feet at
// (0, 0) and y going up negative; battleground.js places, flips, scales and tints them.
const bgArt = (() => {
    const TAU = Math.PI * 2;
    // --- Drawing helpers ---
    const path = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath() };
    const poly = (ctx, pts, fill) => { path(ctx, pts); ctx.fillStyle = fill; ctx.fill() };
    const circ = (ctx, x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill() };
    const ell = (ctx, x, y, rx, ry, fill, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fillStyle = fill; ctx.fill() };
    const limb = (ctx, x1, y1, x2, y2, w, color) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineWidth = w; ctx.lineCap = "round"; ctx.strokeStyle = color; ctx.stroke() };
    // Bent limb through a joint.
    // Tapered segment: w1 wide at the start, w2 at the end, rounded ends.
    const taper = (ctx, x1, y1, x2, y2, w1, w2, color) => {
        const a = Math.atan2(y2 - y1, x2 - x1), r1 = w1 / 2, r2 = w2 / 2;
        ctx.beginPath();
        ctx.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2);
        ctx.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2);
        ctx.closePath(); ctx.fillStyle = color; ctx.fill()
    };
    // Bent limb through a joint, thick at the root and tapering to the hand or foot.
    const limb2 = (ctx, x1, y1, jx, jy, x2, y2, w, color) => { taper(ctx, x1, y1, jx, jy, w * 1.15, w * .85, color); taper(ctx, jx, jy, x2, y2, w * .85, w * .62, color) };
    const eyes = (ctx, pts, color, r = 1.3) => {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 5;
        pts.forEach(([x, y]) => circ(ctx, x, y, r, color));
        ctx.restore()
    };
    const glowBall = (ctx, x, y, r, color, core = "#fff") => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, core);
        g.addColorStop(.35, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill()
    };
    const bob = (p, amount = 1.2) => p.atk >= 0 ? 0 : Math.sin(p.t * (p.slow ? 1.1 : 2.4)) * amount;
    const swing = p => p.atk < 0 ? 0 : Math.sin(Math.PI * Math.min(1, p.atk * 1.4));
    // Seeded random for backdrops, so a zone always looks the same.
    const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // --- Palettes ---
    const PAL = {
        beach: { body: "#506b6c", dark: "#2b3b3e", light: "#93b3aa", dust: "#a3bbb2" },
        caves: { body: "#5d554b", dark: "#2f2a25", light: "#a09281", dust: "#8d8272" },
        marsh: { body: "#515d35", dark: "#2a3120", light: "#97a25e", dust: "#7c8c52" },
        keep: { body: "#4b505f", dark: "#24262f", light: "#9097ad", dust: "#8a91a7" },
        wastes: { body: "#6e4636", dark: "#301d19", light: "#d07c50", dust: "#c4703e" }
    };
    const GLOW = { physical: "#f4e2a8", fire: "#ff7a2c", cold: "#7cd0ff", lightning: "#fff59a", chaos: "#c27cff" };
    const BONE = "#cfc4a8";

    // --- Monster families (h, w: size before scaling) ---
    const FAMILIES = {
        ghoul: { h: 48, w: 26, draw(ctx, c, p) {
            const b = bob(p), a = swing(p);
            limb2(ctx, -4, -22 + b, -8, -12, -9, -1, 4.6, c.dark);
            limb2(ctx, 4, -22 + b, 9, -12, 6, -1, 4.6, c.body);
            poly(ctx, [[-12, -1], [-6, -1.5], [-5, 0], [-12, 0]], c.dark); poly(ctx, [[4, -1.5], [10, -1], [11, 0], [4, 0]], c.dark);
            limb2(ctx, 1, -38 + b, 4, -27 + b, 11 + a * 6, -19 + b - a * 4, 3.4, c.dark);
            // Hunched, starved torso with ribs showing.
            ctx.beginPath(); ctx.moveTo(-8, -21 + b); ctx.quadraticCurveTo(-12, -36 + b, -3, -44 + b); ctx.quadraticCurveTo(8, -48 + b, 13, -39 + b); ctx.quadraticCurveTo(10, -28 + b, 7, -21 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -47 + b, -20 + b, c.light, c.dark); ctx.fill();
            ctx.save(); ctx.globalAlpha *= .45; ctx.lineWidth = .8; ctx.strokeStyle = c.dark;
            for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(1, -38 + i * 4 + b); ctx.quadraticCurveTo(6, -37 + i * 4 + b, 9, -34 + i * 4 + b); ctx.stroke() }
            [-9, -6, -3].forEach((x, i) => circ(ctx, x + 1, -41 + i * 1.5 + b, .9, c.dark));
            ctx.restore();
            limb(ctx, -7, -22 + b, 7, -22 + b, 2.2, "#2a221c");
            ell(ctx, 15, -41 + b, 5.2, 5.6, vgrad(ctx, -47 + b, -35 + b, c.light, c.body));
            poly(ctx, [[12, -37.5 + b], [21, -38 + b + a * 2], [16, -33.5 + b + a * 2]], "#140c0c");
            [[14, -37.6], [17, -37.8], [19.5, -37.6]].forEach(([x, y]) => poly(ctx, [[x - .5, y + b], [x + .5, y + b], [x, y + 1.8 + b]], BONE));
            ctx.save(); ctx.globalAlpha *= .5; limb(ctx, 11, -45 + b, 9, -38 + b, .8, c.dark); limb(ctx, 13, -46 + b, 12, -40 + b, .8, c.dark); ctx.restore();
            eyes(ctx, [[17.5, -42 + b]], c.glow);
            const hx = 21 + a * 12, hy = -17 + b - a * 12;
            limb2(ctx, 8, -38 + b, 15 + a * 6, -28 + b - a * 4, hx, hy, 3.8, c.body);
            [-.5, 0, .5].forEach(o => { const ang = -.3 - a * .8 + o; taper(ctx, hx, hy, hx + Math.cos(ang) * 5, hy + Math.sin(ang) * 5 + 2, 1, .3, BONE) })
        } },
        skeleton: { h: 50, w: 22, draw(ctx, c, p) {
            const b = bob(p), a = swing(p), bone = BONE;
            limb2(ctx, -2, -22 + b, -5, -11, -6, 0, 2.6, "#9d937c");
            limb2(ctx, 3, -22 + b, 6, -11, 5, 0, 2.6, bone);
            limb(ctx, 0, -22 + b, 2, -40 + b, 2.4, bone);
            for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(2, -35 + b + i * 4, 5 - i * .6, 1.6, 0, 0, TAU); ctx.lineWidth = 1.3; ctx.strokeStyle = bone; ctx.stroke() }
            ell(ctx, 1, -22 + b, 4.5, 2, "#a89e86");
            limb2(ctx, 0, -40 + b, -3, -31 + b, 2, -26 + b, 2, "#9d937c");
            circ(ctx, 4, -46 + b, 5.6, bone);
            poly(ctx, [[2, -43 + b], [9, -43 + b], [8, -39 + b + a * 1.5], [3, -40 + b]], "#b5aa8f");
            circ(ctx, 6, -47 + b, 1.7, "#120e0c");
            eyes(ctx, [[6.3, -47 + b]], c.glow, .9);
            // Rusty blade.
            const hx = 9 + a * 6, hy = -30 + b - a * 2, ang = -1.2 + a * 2;
            limb2(ctx, 4, -40 + b, 7, -34 + b, hx, hy, 2, bone);
            ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
            limb(ctx, 0, 0, 20, 0, 2.4, "#8d7b66"); limb(ctx, 0, -3, 0, 3, 1.6, "#4a3a2c");
            ctx.restore()
        } },
        crab: { h: 22, w: 40, draw(ctx, c, p) {
            const b = bob(p, .6), a = swing(p);
            for (let i = 0; i < 3; i++) {
                const lx = -8 + i * 7, k = Math.sin(p.t * 9 + i) * (p.atk >= 0 ? 0 : .8);
                taper(ctx, lx, -10 + b, lx - 6, -15 + b, 2.6, 1.8, c.dark); taper(ctx, lx - 6, -15 + b, lx - 9 + k, 0, 1.8, .5, c.dark);
                taper(ctx, lx + 2, -10 + b, lx + 7, -15 + b, 2.6, 1.8, c.body); taper(ctx, lx + 7, -15 + b, lx + 9 - k, 0, 1.8, .5, c.body)
            }
            ctx.beginPath(); ctx.moveTo(-16, -9 + b); ctx.quadraticCurveTo(-13, -21 + b, 0, -21 + b); ctx.quadraticCurveTo(13, -21 + b, 16, -10 + b);
            [[13, -7], [9, -9], [5, -6.5], [1, -9], [-3, -6.5], [-7, -9], [-11, -6.5], [-15, -8]].forEach(([x, y]) => ctx.lineTo(x, y + b));
            ctx.closePath(); ctx.fillStyle = vgrad(ctx, -21 + b, -6 + b, c.light, c.dark); ctx.fill();
            ctx.save(); ctx.globalAlpha *= .45; ctx.lineWidth = .8; ctx.strokeStyle = c.dark;
            [-6, 0, 6].forEach(x => { ctx.beginPath(); ctx.moveTo(x - 2, -20 + b); ctx.quadraticCurveTo(x + 1, -14 + b, x - 1, -9 + b); ctx.stroke() });
            ctx.restore();
            [-8, -2, 4].forEach(x => poly(ctx, [[x - 1.6, -19.5 + b], [x, -23 + b], [x + 1.6, -19.8 + b]], c.light));
            taper(ctx, 8, -18 + b, 9, -24 + b, 1.2, .9, c.dark); taper(ctx, 11, -18 + b, 13, -23 + b, 1.2, .9, c.dark);
            eyes(ctx, [[9, -24 + b], [13, -23 + b]], c.glow, 1.1);
            const cx = 21 + a * 8, cy = -14 + b - a * 3, open = .3 + a * .45;
            limb2(ctx, 12, -11 + b, 16, -17 + b, cx - 4, cy, 2.6, c.body);
            ctx.save(); ctx.translate(cx, cy);
            ell(ctx, -2, 0, 5, 3.6, vgrad(ctx, -4, 4, c.light, c.body));
            ctx.rotate(-open); poly(ctx, [[0, -2.5], [10, -3.5], [12, -1], [3, 0]], vgrad(ctx, -4, 0, c.light, c.body));
            ctx.rotate(open * 2); poly(ctx, [[0, 2.5], [9, 3], [10, .5], [3, 0]], c.dark);
            ctx.restore()
        } },
        wraith: { h: 54, w: 26, float: true, draw(ctx, c, p) {
            const b = Math.sin(p.t * 1.8) * 2.2 - 6, a = swing(p), sway = Math.sin(p.t * 2.6) * 1.5;
            ctx.save();
            ctx.globalAlpha *= .92;
            const g = ctx.createLinearGradient(0, -56 + b, 0, b);
            g.addColorStop(0, c.body); g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, -56 + b);
            ctx.quadraticCurveTo(12, -54 + b, 12, -40 + b);
            ctx.lineTo(10, -14 + b); ctx.lineTo(6 + sway, -2 + b); ctx.lineTo(2, -9 + b); ctx.lineTo(-3 + sway, 1 + b); ctx.lineTo(-6, -9 + b); ctx.lineTo(-11 + sway, -3 + b);
            ctx.lineTo(-10, -40 + b);
            ctx.quadraticCurveTo(-10, -54 + b, 0, -56 + b);
            ctx.fill();
            ctx.globalAlpha *= .5; ctx.lineWidth = 1; ctx.strokeStyle = c.light; ctx.stroke(); ctx.globalAlpha /= .5;
            ell(ctx, 4, -45 + b, 5.5, 6.5, "#08070a");
            eyes(ctx, [[3, -46 + b], [7, -46 + b]], c.glow, 1.1);
            taper(ctx, 6, -38 + b, 14 + a * 8, -32 + b, 6, 4, c.body);
            taper(ctx, 14 + a * 8, -32 + b, 20 + a * 10, -26 + b - a * 4, 4, 2.4, c.body);
            [-.5, 0, .5].forEach(o => { const ang = .6 - a * .5 + o; taper(ctx, 20 + a * 10, -26 + b - a * 4, 20 + a * 10 + Math.cos(ang) * 5, -26 + b - a * 4 + Math.sin(ang) * 5, 1, .3, c.light) });
            ctx.restore()
        } },
        lantern: { h: 44, w: 20, float: true, ranged: true, draw(ctx, c, p) {
            const b = Math.sin(p.t * 2) * 2 - 4, a = swing(p), swingX = Math.sin(p.t * 2.2) * 2;
            // Tattered shroud trailing under the skull.
            ctx.beginPath(); ctx.moveTo(-6, -37 + b); ctx.quadraticCurveTo(-9, -26 + b, -7 + swingX * .5, -18 + b); ctx.lineTo(-3, -22 + b); ctx.lineTo(-1 + swingX * .5, -16 + b); ctx.lineTo(2, -23 + b); ctx.quadraticCurveTo(6, -30 + b, 6, -37 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -38 + b, -16 + b, "rgba(60,54,48,.95)", "rgba(20,18,16,0)"); ctx.fill();
            ell(ctx, 0, -41 + b, 6.6, 6.2, vgrad(ctx, -47 + b, -35 + b, "#e2d8c0", "#8d8470"));
            poly(ctx, [[-4, -37 + b], [5, -37 + b], [4, -32 + b + a * 2], [-3, -33 + b]], "#a59b82");
            [-2, 0, 2].forEach(x => limb(ctx, x, -36.5 + b, x, -33.5 + b + a, .5, "#3a332a"));
            ell(ctx, -2.2, -41 + b, 1.9, 2.2, "#0e0a08"); ell(ctx, 2.8, -41 + b, 1.9, 2.2, "#0e0a08");
            limb(ctx, 1, -46.5 + b, 3, -42.5 + b, .5, "#5a5244");
            eyes(ctx, [[-2.2, -41 + b], [2.8, -41 + b]], c.glow, .9);
            // Chain and an iron cage lantern.
            const lx = 4 + swingX, ly = -16 + b;
            for (let i = 0; i < 5; i++) { const q = (i + .5) / 5; ell(ctx, 1 + (lx - 1) * q, -34 + b + (ly - 7 + 34 - b) * q, .8, 1.3, "#4a443c") }
            glowBall(ctx, lx, ly, 10 + a * 6, c.glow, "#fff8e0");
            poly(ctx, [[lx - 3.5, ly - 5], [lx + 3.5, ly - 5], [lx + 2.5, ly + 5], [lx - 2.5, ly + 5]], "rgba(30,24,18,.35)");
            [-2.8, 0, 2.8].forEach(o => limb(ctx, lx + o, ly - 5, lx + o * .75, ly + 5, .7, "#2a241e"));
            poly(ctx, [[lx - 4, ly - 7], [lx + 4, ly - 7], [lx + 3, ly - 5], [lx - 3, ly - 5]], "#2a241e");
            poly(ctx, [[lx - 3, ly + 5], [lx + 3, ly + 5], [lx + 2, ly + 6.5], [lx - 2, ly + 6.5]], "#2a241e")
        } },
        brute: { h: 70, w: 44, draw(ctx, c, p) {
            const b = bob(p, 1.6), a = swing(p);
            limb2(ctx, -8, -26 + b, -12, -13, -11, -2, 9, c.dark);
            limb2(ctx, 7, -26 + b, 11, -13, 10, -2, 9, c.body);
            ell(ctx, -11, -1.5, 5.5, 2.2, c.dark); ell(ctx, 11, -1.5, 5.5, 2.2, c.dark);
            limb2(ctx, -6, -52 + b, -15, -38 + b, -9, -22 + b, 8, c.dark);
            circ(ctx, -9, -21 + b, 3.6, c.dark);
            // Hunched back and gut.
            ctx.beginPath(); ctx.moveTo(-14, -30 + b); ctx.quadraticCurveTo(-20, -52 + b, -6, -61 + b); ctx.quadraticCurveTo(8, -66 + b, 15, -54 + b); ctx.quadraticCurveTo(20, -40 + b, 14, -26 + b); ctx.quadraticCurveTo(0, -18 + b, -14, -30 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -64 + b, -20 + b, c.light, c.dark); ctx.fill();
            ell(ctx, 6, -34 + b, 9, 8, "rgba(255,255,255,.07)");
            ctx.save(); ctx.globalAlpha *= .35; ctx.lineWidth = 1; ctx.strokeStyle = c.dark;
            [[-10, -56], [-4, -59], [2, -60]].forEach(([x, y]) => { ctx.beginPath(); ctx.moveTo(x, y + b); ctx.quadraticCurveTo(x - 2, y + 8 + b, x + 1, y + 14 + b); ctx.stroke() });
            ctx.restore();
            // Head low and forward, with a heavy jaw and tusks.
            ell(ctx, 15, -54 + b, 6, 5.4, vgrad(ctx, -60 + b, -48 + b, c.light, c.body));
            poly(ctx, [[11, -51 + b], [21, -52 + b], [20, -47 + b + a * 2], [12, -47 + b]], c.dark);
            poly(ctx, [[19, -51 + b], [20.5, -55 + b], [21, -51 + b]], BONE); poly(ctx, [[13.5, -50 + b], [14.5, -54 + b], [15.5, -50 + b]], BONE);
            limb(ctx, 14, -57.5 + b, 20, -56.5 + b, 1.6, c.dark);
            eyes(ctx, [[18, -55.5 + b]], c.glow, 1.2);
            // Spiked club.
            const sx = 10, sy = -50 + b, ang = p.atk < 0 ? -.7 : p.atk < .4 ? -.7 - p.atk * 3.5 : -2.1 + (p.atk - .4) * 5, hx = sx + Math.cos(ang + 1.3) * 15, hy = sy + Math.sin(ang + 1.3) * 15;
            limb2(ctx, sx, sy, (sx + hx) / 2 + 4, (sy + hy) / 2, hx, hy, 8, c.body);
            ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
            taper(ctx, -2, 0, 24, 0, 3.5, 9, "#4a3524");
            [[10, -3], [15, 3.6], [19, -4.2], [23, 3]].forEach(([x, y]) => poly(ctx, [[x - 1.2, y * .8], [x, y * 1.8], [x + 1.2, y * .8]], "#b8b2a6"));
            ctx.restore();
            circ(ctx, hx, hy, 4, c.body)
        } },
        treant: { h: 72, w: 40, draw(ctx, c, p) {
            const b = bob(p, .8), a = swing(p), sway = Math.sin(p.t * 1.5) * 1.5;
            // Roots.
            [[-4, -16, -16, 0], [-1, -14, -6, 0], [3, -14, 8, 0], [5, -16, 17, 0]].forEach(([x1, y1, x2, y2], i) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2 + (i < 2 ? -3 : 3), y1 + 4, x2, y2); ctx.lineWidth = 4 - Math.abs(i - 1.5); ctx.lineCap = "round"; ctx.strokeStyle = c.dark; ctx.stroke() });
            // Twisted trunk.
            ctx.beginPath(); ctx.moveTo(-9, -12); ctx.quadraticCurveTo(-11, -34 + b, -6, -58 + b); ctx.lineTo(7, -59 + b); ctx.quadraticCurveTo(12, -34 + b, 9, -12); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -59 + b, -12, c.body, c.dark); ctx.fill();
            ctx.save(); ctx.globalAlpha *= .55; ctx.lineWidth = 1; ctx.strokeStyle = c.dark;
            [-5, -1, 4].forEach((x, i) => { ctx.beginPath(); ctx.moveTo(x, -14); ctx.quadraticCurveTo(x + (i - 1) * 3, -34 + b, x + 1, -56 + b); ctx.stroke() });
            ctx.restore();
            // Hollow face.
            ell(ctx, 2, -44 + b, 6, 4, "#080604"); ell(ctx, 2, -33 + b, 3.5, 4.5 + a * 2, "#080604");
            eyes(ctx, [[0, -44.5 + b], [4.5, -44.5 + b]], c.glow, 1.2);
            // Branch arms with twig fingers.
            limb2(ctx, -5, -50 + b, -16, -44 + b, -19, -32 + b, 3.4, c.dark);
            [[-22, -30], [-19, -27], [-17, -29]].forEach(([x, y]) => limb(ctx, -19, -32 + b, x, y + b, .9, c.dark));
            const fx = 24 + a * 10, fy = -36 + b - a * 8;
            limb2(ctx, 6, -50 + b, 16 + a * 6, -44 + b - a * 4, fx, fy, 3.8, c.dark);
            [[5, -3], [6, 1], [3, 4]].forEach(([x, y]) => limb(ctx, fx, fy, fx + x, fy + y, 1, c.dark));
            // Canopy.
            [[-12, -60, 10, 7, c.dark], [8, -63, 11, 8, c.dark], [-3, -67, 13, 9, c.body], [9, -70, 8, 6, c.light], [-11, -66, 7, 5, c.light]].forEach(([x, y, rx, ry, col]) => ell(ctx, x + sway, y + b, rx, ry, col));
            ctx.save(); ctx.globalAlpha *= .5; [[-6, -72], [4, -74], [-15, -62]].forEach(([x, y]) => ell(ctx, x + sway, y + b, 3, 2, c.light)); ctx.restore()
        } },
        toad: { h: 26, w: 38, ranged: true, draw(ctx, c, p) {
            const b = bob(p, .7), a = swing(p);
            limb2(ctx, -12, -9, -20, -5, -13, 0, 5, c.dark);
            ell(ctx, -15, -.8, 5, 1.6, c.dark);
            ell(ctx, -1, -12 + b + a * 2, 17, 11 - a * 2, vgrad(ctx, -23 + b, 0, c.light, c.dark));
            ell(ctx, 4, -6 + b, 12, 4.5, vgrad(ctx, -10 + b, -2 + b, "#d8cfa8", c.body));
            ctx.save(); ctx.globalAlpha *= .45; [[-10, -16], [-5, -19], [-12, -11], [0, -18], [-6, -13]].forEach(([x, y]) => circ(ctx, x, y + b, 1.4, c.dark)); ctx.restore();
            ell(ctx, 7, -21 + b, 3.8, 3.4, c.body); ell(ctx, 12.5, -20 + b, 3.4, 3.2, c.body);
            eyes(ctx, [[7.5, -22 + b], [13, -21 + b]], c.glow, 1.3);
            ctx.beginPath(); ctx.moveTo(3, -13 + b); ctx.quadraticCurveTo(10, -10 + b + a * 2, 17, -13 + b - a * 3); ctx.lineWidth = 1.2; ctx.strokeStyle = "#0d0b08"; ctx.stroke();
            if (a > .3) ell(ctx, 15, -11 + b, 3, 2 * a, "#5a1a26");
            limb2(ctx, 6, -6, 12, -3, 11, 0, 3.6, c.body); ell(ctx, 12.5, -.6, 3, 1.2, c.body)
        } },
        caster: { h: 56, w: 24, ranged: true, draw(ctx, c, p) {
            const b = bob(p), a = swing(p), sway = Math.sin(p.t * 1.7) * 1;
            ctx.beginPath(); ctx.moveTo(-6, -40 + b); ctx.quadraticCurveTo(-8, -20, -12 + sway, 0);
            [[-8, -2], [-4, 0], [0, -2], [4, 0], [8, -2]].forEach(([x, y]) => ctx.lineTo(x + sway * .5, y));
            ctx.lineTo(11, 0); ctx.quadraticCurveTo(9, -20, 7, -40 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -40 + b, 0, c.body, c.dark); ctx.fill();
            poly(ctx, [[1, -38 + b], [6, -38 + b], [8, -2], [3, -1]], "rgba(0,0,0,.25)");
            ctx.beginPath(); ctx.moveTo(-6, -38 + b); ctx.quadraticCurveTo(-9, -52 + b, -2, -58 + b); ctx.quadraticCurveTo(8, -58 + b, 9, -47 + b); ctx.lineTo(8, -40 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -58 + b, -38 + b, c.light, c.body); ctx.fill();
            ell(ctx, 4.5, -46 + b, 3.8, 4.8, "#08070a");
            eyes(ctx, [[3.5, -46.5 + b], [6.5, -46.5 + b]], c.glow, .9);
            const sx = 9 + a * 4, sy = -34 + b - a * 6;
            ctx.beginPath(); ctx.moveTo(sx, sy - 18); ctx.quadraticCurveTo(sx + 2, sy, sx + 1, sy + 26); ctx.lineWidth = 1.8; ctx.strokeStyle = "#3e2f22"; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(sx, sy - 18); ctx.quadraticCurveTo(sx - 4, sy - 22, sx - 1, sy - 25); ctx.lineWidth = 1.4; ctx.stroke();
            taper(ctx, 3, -40 + b, sx - 1, sy, 4, 4.8, c.body);
            circ(ctx, sx, sy, 1.6, "#9d9080");
            glowBall(ctx, sx - 1, sy - 21, 5 + a * 5, c.glow)
        } },
        knight: { h: 56, w: 26, draw(ctx, c, p) {
            const b = bob(p, .8), a = swing(p), PL = ["#9aa1ab", "#5d636d", "#33373e"];
            limb2(ctx, -4, -24 + b, -6, -12, -7, -2, 5.6, PL[2]);
            limb2(ctx, 4, -24 + b, 6, -12, 6, -2, 5.6, PL[1]);
            poly(ctx, [[-10, -3], [-3, -3], [-2, 0], [-10, 0]], PL[2]); poly(ctx, [[3, -3], [9, -3], [11, 0], [3, 0]], PL[2]);
            // Shield on the far arm.
            poly(ctx, [[-14, -43 + b], [-3, -43 + b], [-3, -29 + b], [-8.5, -21 + b], [-14, -29 + b]], vgrad(ctx, -43 + b, -21 + b, c.body, c.dark));
            limb(ctx, -8.5, -41 + b, -8.5, -24 + b, 1.2, PL[0]);
            // Cuirass and tabard in the zone's colours.
            poly(ctx, [[-9, -45 + b], [9, -45 + b], [7, -24 + b], [-7, -24 + b]], vgrad(ctx, -45 + b, -24 + b, PL[0], PL[2]));
            poly(ctx, [[-4, -36 + b], [5, -36 + b], [6, -14 + b], [0, -16 + b], [-5, -14 + b]], vgrad(ctx, -36 + b, -14 + b, c.body, c.dark));
            limb(ctx, -7, -25.5 + b, 8, -25.5 + b, 2, "#1e1a17");
            // Great helm with a burning visor slit.
            ctx.beginPath(); ctx.moveTo(-4.5, -47 + b); ctx.lineTo(-4.5, -57 + b); ctx.quadraticCurveTo(1.5, -63 + b, 8, -57 + b); ctx.lineTo(8.5, -47 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -62 + b, -47 + b, PL[0], PL[2]); ctx.fill();
            limb(ctx, 1.5, -61 + b, 1.5, -47 + b, .8, PL[2]);
            limb(ctx, 2.5, -53.5 + b, 8.5, -53.5 + b, 1.6, "#060506");
            eyes(ctx, [[5.5, -53.5 + b]], c.glow, .8);
            ell(ctx, 7, -44 + b, 4.6, 3.6, vgrad(ctx, -48 + b, -40 + b, PL[0], PL[1]), .3);
            const hx = 11 + a * 6, hy = -34 + b - a * 2, ang = -1.4 + a * 2.2;
            limb2(ctx, 7, -43 + b, 10, -37 + b, hx, hy, 3.8, PL[1]);
            ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
            limb(ctx, -4, 0, 1, 0, 2.2, "#2a201a"); limb(ctx, 1, -3.5, 1, 3.5, 1.8, PL[1]);
            poly(ctx, [[1, -1.4], [24, -1], [27, 0], [24, 1], [1, 1.4]], vgrad(ctx, -1.4, 1.4, "#eef1f5", "#7c838e"));
            ctx.restore();
            circ(ctx, hx, hy, 1.8, PL[2])
        } },
        hound: { h: 30, w: 44, draw(ctx, c, p) {
            const b = bob(p, .7), a = swing(p), run = p.atk >= 0 ? Math.sin(p.atk * 12) * 3 : 0;
            limb2(ctx, -12, -15 + b, -16, -8, -13 - run, -1, 3.4, c.dark); limb2(ctx, 9, -15 + b, 11, -8, 10 + run, -1, 3.4, c.dark);
            // Tail.
            ctx.beginPath(); ctx.moveTo(-15, -20 + b); ctx.quadraticCurveTo(-22, -22 + b, -25, -29 + b + Math.sin(p.t * 3) * 1.5); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = c.body; ctx.stroke();
            // Lean body with a deep chest and a spiny ridge.
            ctx.beginPath(); ctx.moveTo(-16, -20 + b); ctx.quadraticCurveTo(-12, -27 + b, 0, -25 + b); ctx.quadraticCurveTo(9, -29 + b, 14, -25 + b); ctx.quadraticCurveTo(15, -14 + b, 8, -11 + b); ctx.quadraticCurveTo(-2, -16 + b, -12, -13 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -29 + b, -11 + b, c.light, c.dark); ctx.fill();
            for (let i = 0; i < 9; i++) { const x = -12 + i * 4.5, y = -25.5 + b - Math.sin(i / 5 * Math.PI) * 2; poly(ctx, [[x - 1.3, y + 1], [x + .5, y - 3], [x + 1.6, y + 1]], c.dark) }
            limb2(ctx, -9, -15 + b, -11, -8, -8 + run, -1, 3.4, c.body); limb2(ctx, 6, -14 + b, 6, -7, 5 - run, -1, 3.4, c.body);
            ctx.save(); ctx.translate(15, -24 + b); ctx.rotate(-.15 - a * .3);
            poly(ctx, [[-4, -5], [5, -5], [14, -2], [14, 1.5], [3, 4], [-4, 3]], vgrad(ctx, -5, 4, c.light, c.body));
            poly(ctx, [[3, 2.5], [14, 1.5], [13, 3 + a * 4], [4, 5]], c.dark);
            [6, 9, 12].forEach(x => poly(ctx, [[x - .5, 1.7], [x + .5, 1.6], [x, 3.2]], BONE));
            poly(ctx, [[-3, -5], [-1, -12], [2.5, -5]], c.dark);
            eyes(ctx, [[6, -2]], c.glow, 1.1);
            ctx.restore()
        } },
        worm: { h: 40, w: 26, draw(ctx, c, p) {
            const a = swing(p), sway = Math.sin(p.t * 2) * 3;
            ell(ctx, 0, -2, 15, 4, c.dark);
            ctx.save(); ctx.globalAlpha *= .6; [[-12, -3], [11, -2], [-6, -1]].forEach(([x, y]) => ell(ctx, x, y, 3, 1.5, c.dust || c.light)); ctx.restore();
            const pts = [];
            for (let i = 0; i < 8; i++) { const q = i / 7; pts.push([-4 + q * (8 + sway + a * 10) + Math.sin(q * 3 + p.t) * 1.5, -3 - q * (32 - a * 4), 7.8 - q * 2.6]) }
            pts.forEach(([x, y, r], i) => { ell(ctx, x, y, r, r * .9, vgrad(ctx, y - r, y + r, i % 2 ? c.light : c.body, c.dark)); if (i) { ctx.save(); ctx.globalAlpha *= .4; limb(ctx, x - r * .8, y + r * .5, x + r * .8, y + r * .5, .7, c.dark); ctx.restore() } });
            const [hx, hy] = pts[7];
            ell(ctx, hx + 3, hy, 5.2, 5.6, c.dark);
            ctx.save(); ctx.shadowColor = c.glow; ctx.shadowBlur = 6;
            circ(ctx, hx + 4, hy, 2.7 + a * 1.6, "#2a0808");
            ctx.restore();
            for (let i = 0; i < 8; i++) { const ang = i / 8 * TAU; taper(ctx, hx + 4 + Math.cos(ang) * 3, hy + Math.sin(ang) * 3, hx + 4 + Math.cos(ang) * (6 + a * 1.5), hy + Math.sin(ang) * (6 + a * 1.5), 1.1, .2, BONE) }
        } }
    };
    // Base monster names → family.
    const MONSTERS = {
        "Drowned Ghoul": "ghoul", "Salted Skeleton": "skeleton", "Corpse Crab": "crab", "Tidebound Walker": "ghoul", "Salt Wraith": "wraith",
        "Bone Lantern": "lantern", "Cave Wight": "wraith", "Rotting Miner": "ghoul", "Mossbone Brute": "brute", "Blind Burrower": "worm",
        "Bog Revenant": "ghoul", "Plague Toad": "toad", "Marsh Hag": "caster", "Fen Stalker": "ghoul", "Rotting Treant": "treant",
        "Blackguard Shade": "wraith", "Crypt Knight": "knight", "Cinder Warlock": "caster", "Iron Wraith": "wraith", "Hollow Captain": "knight",
        "Ashbound Revenant": "ghoul", "Cinder Hound": "hound", "Charred Knight": "knight", "Ember Wraith": "wraith", "Smouldering Colossus": "brute",
        "Shade of Qualikan": "wraith", "Shade of Eriadre": "wraith"
    };

    function forFoe(foe) {
        const base = foe.baseName || foe.name.replace(/ Pack$/, ""),
            boss = BOSSES[base] ? base : null,
            family = boss ? null : MONSTERS[base] || "ghoul",
            shape = boss ? BOSSES[base] : FAMILIES[family],
            zone = Object.keys(zones).find(key => zones[key].enemies?.some(entry => entry.name === base)) || "wastes",
            glow = GLOW[foe.damageType] || GLOW.physical,
            scale = (boss ? shape.scale || 1 : foe.boss ? 1.75 : 1) * (foe.rarity === "Rare" ? 1.12 : foe.rarity === "Magic" ? 1.05 : 1);
        return { family, boss, pal: { ...PAL[zone], glow }, glow, dust: PAL[zone].dust, scale, h: shape.h * scale, w: shape.w * scale, ranged: Boolean(shape.ranged), rarity: foe.rarity || "Normal", coveted: Boolean(foe.coveted), hunted: Boolean(foe.hunted) }
    }

    function monster(ctx, art, pose) {
        if (art.boss) return BOSSES[art.boss].draw(ctx, art.pal, pose);
        FAMILIES[art.family].draw(ctx, art.pal, pose)
    }

    // --- Your Survivor ---
    const CLASS_LOOK = {
        marauder: { skin: "#946043", skinDark: "#6a432e", main: "#5a3f2a", mainLight: "#806043", trim: "#c9a45a", cloth: "#7a2a22", legs: "#3b2c22", dark: "#22170f", boot: "#2a1d14", fur: "#7d6a54", furDark: "#30261d", hair: "#140d0a", ink: "rgba(30,16,10,.62)", paint: "#e8dcc4" },
        witch: { skin: "#d2bfb2", skinDark: "#9a8577", main: "#2f2442", mainLight: "#4c3b68", trim: "#a77ee0", cloth: "#1a1426", legs: "#1a1426", dark: "#110c18", boot: "#16111c", hair: "#140f1c" },
        ranger: { skin: "#b78c6c", skinDark: "#86624a", main: "#33482f", mainLight: "#536f48", trim: "#a3b67e", cloth: "#5b4231", legs: "#4a3628", dark: "#1b2418", boot: "#261c15", hair: "#2a1d14" }
    };
    const STEEL = ["#eef1f5", "#a9b0bb", "#6c737e"], WOOD = "#5a3d26", GRIP = "#2c1f17", GOLD = "#c9a45a";
    const vgrad = (ctx, y1, y2, c1, c2) => { const g = ctx.createLinearGradient(0, y1, 0, y2); g.addColorStop(0, c1); g.addColorStop(1, c2); return g };
    const blade = (ctx, x1, x2, w, tip = 4) => {
        poly(ctx, [[x1, -w], [x2 - tip, -w * .8], [x2, 0], [x2 - tip, w * .8], [x1, w]], vgrad(ctx, -w, w, STEEL[0], STEEL[2]));
        limb(ctx, x1 + 1, -w * .15, x2 - tip - 1, -w * .1, .6, "rgba(255,255,255,.55)")
    };
    // Weapon in hand, pointing along +x.
    function weaponShape(ctx, type, glow, t) {
        if (type === "Sword") {
            limb(ctx, -5, 0, 2, 0, 2.6, GRIP); circ(ctx, -5.5, 0, 1.6, GOLD);
            poly(ctx, [[1.5, -5], [3.5, -5], [3.5, 5], [1.5, 5]], GOLD);
            blade(ctx, 3.5, 30, 1.7, 5)
        } else if (type === "Axe") {
            limb(ctx, -4, 0, 24, 0, 2.3, WOOD); [2, 5].forEach(x => limb(ctx, x, -1.3, x, 1.3, 1, GRIP));
            ctx.beginPath(); ctx.moveTo(17, -1.6); ctx.quadraticCurveTo(20, -8, 27, -10); ctx.quadraticCurveTo(24, 0, 27, 9); ctx.quadraticCurveTo(21, 6, 17, 1.6); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -10, 9, STEEL[1], STEEL[2]); ctx.fill();
            ctx.beginPath(); ctx.moveTo(27, -10); ctx.quadraticCurveTo(24, 0, 27, 9); ctx.lineWidth = 1.2; ctx.strokeStyle = STEEL[0]; ctx.stroke()
        } else if (type === "Mace") {
            limb(ctx, -4, 0, 18, 0, 2.3, WOOD); limb(ctx, -4, 0, 2, 0, 2.8, GRIP);
            ell(ctx, 21, 0, 5, 4, STEEL[2]);
            [-1, 0, 1].forEach(i => poly(ctx, [[17, i * 3 - 1], [27, i * 4.2], [17, i * 3 + 1]], STEEL[1]));
            ell(ctx, 21, -1.5, 3, 1.4, "rgba(255,255,255,.35)")
        } else if (type === "Maul") {
            limb(ctx, -10, 0, 27, 0, 2.8, WOOD); limb(ctx, -10, 0, -2, 0, 3.2, GRIP);
            poly(ctx, [[22, -8], [34, -8], [35, -6], [35, 6], [34, 8], [22, 8], [21, 6], [21, -6]], vgrad(ctx, -8, 8, STEEL[1], STEEL[2]));
            limb(ctx, 24.5, -8, 24.5, 8, 1.2, "#4a4f57"); limb(ctx, 31.5, -8, 31.5, 8, 1.2, "#4a4f57");
            limb(ctx, 22, -7, 34, -7, .8, STEEL[0])
        } else if (type === "Dagger") {
            limb(ctx, -3, 0, 2, 0, 2.4, GRIP); limb(ctx, 2, -2.8, 2, 2.8, 1.5, GOLD);
            ctx.beginPath(); ctx.moveTo(2.5, -1.5); ctx.quadraticCurveTo(10, -2.5, 15, 1); ctx.quadraticCurveTo(9, .8, 2.5, 1.5); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -2, 2, STEEL[0], STEEL[2]); ctx.fill()
        } else if (type === "Claw") {
            limb(ctx, -2, 0, 3, 0, 3.4, GRIP);
            [-3.2, 0, 3.2].forEach(o => { ctx.beginPath(); ctx.moveTo(2, o - .8); ctx.quadraticCurveTo(10, o - 1.5, 14, o + 3); ctx.quadraticCurveTo(9, o + .4, 2, o + .8); ctx.closePath(); ctx.fillStyle = STEEL[1]; ctx.fill() })
        } else if (type === "Wand") {
            taper(ctx, -2, 0, 14, 0, 2.6, 1.4, "#4a3324"); limb(ctx, -2, 0, 3, 0, 2.8, GRIP);
            limb(ctx, 13, 0, 16, -1.5, 1, "#bfae8a"); glowBall(ctx, 16, -1, 4.5, glow)
        } else if (type === "Staff") {
            ctx.beginPath(); ctx.moveTo(-12, .5); ctx.quadraticCurveTo(8, -1.5, 28, .5); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = WOOD; ctx.stroke();
            limb(ctx, -1, -1.4, -1, 1.4, 1.2, GRIP); limb(ctx, 3, -1.4, 3, 1.4, 1.2, GRIP);
            ctx.beginPath(); ctx.moveTo(27, 0); ctx.quadraticCurveTo(31, -6, 36, -3); ctx.quadraticCurveTo(39, 1, 35, 4); ctx.lineWidth = 1.6; ctx.strokeStyle = WOOD; ctx.stroke();
            glowBall(ctx, 33, -.5, 6.5, glow)
        } else if (type === "Scepter") {
            limb(ctx, -3, 0, 15, 0, 2.4, "#8a6c3c"); limb(ctx, -3, 0, 3, 0, 2.8, GRIP);
            poly(ctx, [[14, -4], [17, -2], [22, -5], [21, 0], [22, 5], [17, 2], [14, 4]], GOLD);
            glowBall(ctx, 18.5, 0, 4.5, glow); circ(ctx, 18.5, 0, 1.6, "#fff")
        }
    }
    function shieldShape(ctx, look) {
        const kite = [[-6, -8], [6, -8], [6.5, 1], [0, 11], [-6.5, 1]];
        poly(ctx, kite.map(([x, y]) => [x * 1.18, y * 1.15 - .3]), "#2a2622");
        poly(ctx, kite, vgrad(ctx, -8, 11, look.cloth, look.dark));
        poly(ctx, [[0, -8], [6, -8], [6.5, 1], [0, 11]], "rgba(255,255,255,.07)");
        ctx.beginPath(); path(ctx, kite); ctx.lineWidth = 1.3; ctx.strokeStyle = GOLD; ctx.stroke();
        circ(ctx, 0, -1, 2.2, STEEL[1]); circ(ctx, -.5, -1.6, .8, STEEL[0])
    }
    function quiverShape(ctx, look) {
        [-2, 0, 2].forEach((x, i) => { limb(ctx, x, -11, x, -16, .8, "#d8cfbf"); poly(ctx, [[x - 1.3, -16], [x + 1.3, -16], [x, -19.5]], i === 1 ? "#a8382c" : "#e2dccd") });
        poly(ctx, [[-3.5, -11], [3.5, -11], [3, 11], [-3, 11]], vgrad(ctx, -11, 11, look.cloth, look.dark));
        limb(ctx, -3.5, -9, 3.5, -9, 1.2, look.trim); limb(ctx, -3, 8, 3, 8, 1.2, look.trim)
    }
    // Off-hand on its spot: the quiver on the back, the focus over the far shoulder, the shield on the far arm.
    function offhand(ctx, o, L, b, glow, gear) {
        const spot = { Quiver: [-8, -42, -.45], Focus: [-14, -50 + Math.sin(o.t * 2) * 2, 0], Shield: [14, -38, 0] }[o.off];
        if (!spot) return;
        ctx.save(); ctx.translate(spot[0], spot[1] + b); ctx.rotate(spot[2]);
        if (gear) gear(ctx, glow, o.t, L);
        else if (o.off === "Quiver") quiverShape(ctx, L);
        else if (o.off === "Shield") shieldShape(ctx, L);
        else { glowBall(ctx, 0, 0, 6, L.trim); circ(ctx, 0, 0, 1.8, "#fff") }
        ctx.restore()
    }
    function bowShape(ctx, pull, arrow) {
        ctx.beginPath(); ctx.moveTo(-1, -17); ctx.quadraticCurveTo(4, -15, 5, -8); ctx.quadraticCurveTo(6, 0, 5, 8); ctx.quadraticCurveTo(4, 15, -1, 17);
        ctx.lineWidth = 2.3; ctx.lineCap = "round"; ctx.strokeStyle = "#5e3f24"; ctx.stroke();
        limb(ctx, 5.2, -2.5, 5.2, 2.5, 3, GRIP);
        const sx = -3 - pull * 10;
        ctx.beginPath(); ctx.moveTo(-1, -17); ctx.lineTo(sx, 0); ctx.lineTo(-1, 17); ctx.lineWidth = .6; ctx.strokeStyle = "#e8e0cc"; ctx.stroke();
        if (arrow) { limb(ctx, sx, 0, sx + 18, 0, 1, "#c9b48e"); poly(ctx, [[sx + 18, -1.6], [sx + 22, 0], [sx + 18, 1.6]], STEEL[1]); poly(ctx, [[sx, 0], [sx + 3, -1.8], [sx + 5, 0], [sx + 3, 1.8]], "#a8382c") }
    }

    // Marauder: a Makoan reaver, bare tattooed skin, hide and fur, with a few pieces of plate. pk: Brilliance Path key.
    function maraLegs(ctx, L, b, pk) {
        const w = 1.5;
        limb2(ctx, -2, -31 + b, -5 - w, -16, -6 - w, -3, 6.6, L.skinDark);
        limb2(ctx, 3, -31 + b, 6 + w, -16, 6 + w, -3, 6.6, L.skin);
        if (pk === "titan") [-7.4 - w, 7.4 + w].forEach(x => { poly(ctx, [[x - 2.9, -15], [x + 2.9, -15.5], [x + 2.1, -5], [x - 2.4, -5]], vgrad(ctx, -16, -5, STEEL[1], STEEL[2])); ell(ctx, x, -16.5, 3.2, 2.6, STEEL[1]); circ(ctx, x, -16.5, .9, L.trim) });
        else [-12.5, -9.5, -6.5].forEach(y => { limb(ctx, 4.8 + w, y, 10 + w, y - 1, 1.3, L.main); limb(ctx, -10 - w, y, -4.8 - w, y - 1, 1.3, L.dark) });
        poly(ctx, [[-9 - w, -7], [-3.5 - w, -7], [-2.5 - w, -2], [1 - w, 0], [-9.5 - w, 0]], L.boot);
        poly(ctx, [[3 + w, -7], [8.5 + w, -7], [9.5 + w, -2], [13 + w, 0], [2.5 + w, 0]], L.boot);
        // Fur cuffs on the boots.
        [[-10 - w, -3.5 - w], [2.5 + w, 9.5 + w]].forEach(([x0, x1], i) => { const pts = []; for (let k = 0; k <= 5; k++) pts.push([x0 + (x1 - x0) * k / 5, k % 2 ? -9 : -7.4]); for (let k = 5; k >= 0; k--) pts.push([x0 + (x1 - x0) * k / 5, k % 2 ? -5.4 : -6]); poly(ctx, pts, i ? L.fur : L.furDark) })
    }
    function maraTorso(ctx, L, b) {
        // Hide kilt with a red cloth panel and bone beads, then the bare chest.
        poly(ctx, [[-9, -31 + b], [10, -31 + b], [11.5, -18 + b], [7, -16 + b], [3, -19 + b], [-2, -16 + b], [-7.5, -18 + b]], vgrad(ctx, -31 + b, -16 + b, L.mainLight, L.main));
        poly(ctx, [[1, -31 + b], [6.5, -31 + b], [7, -13 + b], [3.8, -15 + b], [.6, -13 + b]], vgrad(ctx, -31 + b, -13 + b, L.cloth, "#3a1210"));
        [-6, -1.5, 9].forEach(x => limb(ctx, x, -19 + b, x + .3, -15.5 + b, .9, BONE));
        poly(ctx, [[-11.5, -53 + b], [12.5, -53 + b], [11, -41 + b], [9.5, -31 + b], [-8.5, -31 + b], [-10.5, -42 + b]], vgrad(ctx, -53 + b, -31 + b, L.skin, L.skinDark));
        ctx.save(); ctx.lineCap = "round"; ctx.globalAlpha *= .4; ctx.lineWidth = 1; ctx.strokeStyle = L.skinDark;
        ctx.beginPath(); ctx.moveTo(.5, -44 + b); ctx.quadraticCurveTo(6, -41 + b, 11.5, -44.5 + b); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(5.5, -40 + b); ctx.lineTo(5.8, -33 + b); ctx.moveTo(2.5, -37 + b); ctx.lineTo(9, -37 + b); ctx.stroke();
        ctx.restore();
        // Makoan tattoo: chevrons down the chest.
        ctx.save(); ctx.lineWidth = 1.1; ctx.strokeStyle = L.ink; ctx.lineJoin = ctx.lineCap = "round";
        [-50, -47, -44].forEach(y => { ctx.beginPath(); ctx.moveTo(-3, y + b); ctx.lineTo(1, y + 2.4 + b); ctx.lineTo(4.5, y + b); ctx.stroke() });
        ctx.restore();
        limb(ctx, 10, -52 + b, -8, -33 + b, 2.6, L.main);
        [[6, -48.8], [1.5, -44], [-3, -39.2]].forEach(([x, y]) => circ(ctx, x, y + b, .8, BONE));
        poly(ctx, [[-9.5, -34 + b], [10.5, -34 + b], [10.5, -30 + b], [-9.5, -30 + b]], L.dark);
        circ(ctx, 3.8, -32 + b, 2.5, L.trim); circ(ctx, 3.8, -32 + b, 1.1, L.dark)
    }
    function maraHead(ctx, L, b, t, pk) {
        // Fur mantle across the shoulders, low at the front so the face shows.
        const fur = [[-14, -45], [-13, -50], [-15, -53], [-9, -54.5], [-7, -57], [-3, -55], [-1, -56.5], [1, -53], [4, -51.5], [8, -52.5], [11, -54.5], [13, -51.5], [14, -48], [11.5, -48.5], [9, -45.5], [6, -48], [2.5, -45], [-1, -47.5], [-4, -44.5], [-7.5, -47], [-11, -44]].map(([x, y]) => [x, y + b]);
        if (pk !== "slayer") poly(ctx, fur, vgrad(ctx, -57 + b, -44 + b, L.fur, L.furDark));
        ell(ctx, 2.2, -57.8 + b, 1.3, 1.9, L.skinDark);
        ell(ctx, 5, -58 + b, 5, 5.6, L.skin);
        poly(ctx, [[3, -55 + b], [10, -55.6 + b], [9.6, -52.2 + b], [6, -50.8 + b], [3.2, -52.4 + b]], L.skinDark);
        limb(ctx, 5.6, -60.2 + b, 10.2, -59.8 + b, 1.4, L.skinDark);
        limb(ctx, 6.9, -58.6 + b, 8.2, -58.6 + b, .9, "#120c08");
        limb(ctx, 6.2, -56.9 + b, 9.8, -56.5 + b, .7, L.paint); limb(ctx, 5.4, -54.6 + b, 9.4, -53.6 + b, .6, L.paint);
        ctx.save(); ctx.beginPath(); ctx.ellipse(5, -58 + b, 5, 5.6, 0, 0, TAU); ctx.clip(); ctx.fillStyle = L.hair; ctx.fillRect(-2, -66 + b, 14, 4); ctx.restore();
        // Topknot bound in a bronze ring, its tail swinging behind (hidden under a helm).
        if (pk === "titan" || pk === "chieftain") return;
        taper(ctx, .4, -65 + b, -4.5, -61 + b + Math.sin(t * 2.1), 2.6, .8, L.hair);
        ell(ctx, 1.8, -65.4 + b, 2.9, 2.4, L.hair);
        limb(ctx, -.2, -64 + b, .6, -66.6 + b, 1.1, L.trim)
    }
    function maraArm(ctx, L, b, shx, shy, ex, ey, pk) {
        // Tattoo band above the elbow, then the shoulder piece.
        taper(ctx, shx + (ex - shx) * .5, shy + (ey - shy) * .5, shx + (ex - shx) * .68, shy + (ey - shy) * .68, 4.5, 4.3, L.ink);
        if (pk === "titan") {
            // Blackened bronze pauldron with one short spike, strapped across the breastplate.
            limb(ctx, 11, -52 + b, -7, -36 + b, 2, "#3a2716"); [[6, -47.6], [1, -43.2], [-4, -38.8]].forEach(([x, y]) => circ(ctx, x, y + b, .8, L.trim));
            [[-47, 5.2, "#8a6a3a"], [-44, 4.5, "#6e5230"]].forEach(([y, r, c]) => { ctx.beginPath(); ctx.ellipse(3.5, y + b, r, r * .72, .15, Math.PI, TAU); ctx.closePath(); ctx.fillStyle = vgrad(ctx, y - r + b, y + b, c, "#2e2216"); ctx.fill() });
            ctx.beginPath(); ctx.ellipse(3.5, -47 + b, 5.2, 3.75, .15, Math.PI, TAU); ctx.lineWidth = .9; ctx.strokeStyle = L.trim; ctx.stroke();
            poly(ctx, [[2.2, -50.6 + b], [3.4, -55.2 + b], [4.8, -50.8 + b]], L.trim);
            return
        }
        [[-46.5, 4.8], [-43.8, 4.1]].forEach(([y, r], i) => { ctx.beginPath(); ctx.ellipse(3.5, y + b, r, r * .72, .15, Math.PI, TAU); ctx.closePath(); ctx.fillStyle = vgrad(ctx, y - r + b, y + b, i ? STEEL[1] : STEEL[0], STEEL[2]); ctx.fill() });
        ctx.beginPath(); ctx.ellipse(3.5, -46.5 + b, 4.8, 3.5, .15, Math.PI, TAU); ctx.lineWidth = .8; ctx.strokeStyle = L.trim; ctx.stroke()
    }

    // --- Brilliance Path looks: a palette swap plus a few silhouette pieces per Path ---
    const PATH_LOOK = {
        slayer: { cloth: "#8a1616", main: "#3e281c", mainLight: "#5e3a2a", paint: "#c4302a", trim: "#b8543a" },
        titan: { cloth: "#5c4a2a" },
        chieftain: { cloth: "#8a3a1a", paint: "#e0862c", trim: "#d6a94a" },
        marksman: { main: "#4a3a28", mainLight: "#6e5638", trim: "#d6b25e", cloth: "#5e4630", dark: "#22190f" },
        viper: { main: "#2c2236", mainLight: "#463656", trim: "#7fdc5a", cloth: "#3a2a1e", dark: "#140f1a", legs: "#2a2030" },
        stalker: { main: "#2b2a2c", mainLight: "#45423f", trim: "#9a8f80", cloth: "#2e2824", dark: "#121113", legs: "#232120" },
        lich: { skin: "#b6bca8", skinDark: "#7e8574", main: "#26232c", mainLight: "#3c3842", trim: "#d8cfb4", cloth: "#151318", dark: "#0c0b0e" },
        netherist: { main: "#16223a", mainLight: "#284472", trim: "#6aa8ff", cloth: "#0c1424", dark: "#070c16" },
        invoker: { main: "#8a7a5a", mainLight: "#cbbb90", trim: "#e6c66e", cloth: "#4a3f2c", dark: "#2a2318" }
    };
    const feather = (ctx, x1, y1, x2, y2, w, c1, c2) => { taper(ctx, x1, y1, x2, y2, w * .5, w, c1); taper(ctx, (x1 + x2 * 2) / 3, (y1 + y2 * 2) / 3, x2, y2, w * .9, w * .8, c2) };
    const skull = (ctx, x, y, r, glow) => { circ(ctx, x, y, r, "#e2d8bc"); poly(ctx, [[x - r * .6, y + r * .5], [x + r * .6, y + r * .5], [x + r * .45, y + r * 1.3], [x - r * .45, y + r * 1.3]], BONE); eyes(ctx, [[x - r * .38, y + r * .1], [x + r * .38, y + r * .1]], glow, r * .26) };
    // Behind the body.
    function pathBack(ctx, o, L, b, flutter) {
        const t = o.t;
        if (o.path === "slayer") {
            [[-7, -31, -26, -18, 2.6], [-5, -32, -21, -11, 2]].forEach(([x1, y1, x2, y2, w], i) => { ctx.beginPath(); ctx.moveTo(x1, y1 + b); ctx.quadraticCurveTo((x1 + x2) / 2, y1 + 4 + b, x2 + flutter * (1.5 + i), y2 + Math.sin(t * 3 + i) * 2); ctx.lineWidth = w; ctx.lineCap = "round"; ctx.strokeStyle = i ? "#5e1010" : L.cloth; ctx.stroke() });
            taper(ctx, .5, -61.2 + b, -8 + flutter, -57 + b + Math.sin(t * 3) * 1.2, 1.6, .7, L.cloth)
        } else if (o.path === "chieftain") {
            // A totem strapped to the back, fire burning over its carved head.
            limb(ctx, -7, -24, -13, -86 + b, 2.4, WOOD);
            [[-12.4, -78], [-11.6, -70]].forEach(([x, y]) => limb(ctx, x - 3, y + b, x + 3, y + 1 + b, 1.2, "#3a2716"));
            ell(ctx, -13.4, -83 + b, 4.2, 5, "#6a4a2c"); poly(ctx, [[-17.6, -84 + b], [-13.4, -91 + b], [-9.2, -84 + b]], "#8a3a1a");
            ctx.save(); ctx.globalCompositeOperation = "lighter"; glowBall(ctx, -13.4, -92 + b + Math.sin(t * 6), 7 + Math.sin(t * 9), "#ff7a2c", "#ffe08a"); ctx.restore();
            eyes(ctx, [[-15, -83.5 + b], [-11.8, -83.5 + b]], "#ffb347", .8);
            [-16, -13.4, -10.8].forEach((x, i) => { limb(ctx, x, -79 + b, x + flutter * .3, -73 + b + i, .7, BONE); poly(ctx, [[x - 1, -73 + b + i], [x + 1, -73 + b + i], [x + flutter * .3, -70 + b + i]], i === 1 ? "#a8382c" : "#efe6cc") })
        } else if (o.path === "viper") {
            // Flared serpent hood.
            const hood = [[-2, -48], [-12, -53], [-15, -61], [-11, -69], [-3, -72.5], [5, -70], [3, -61], [1, -50]].map(([x, y]) => [x, y + b]);
            poly(ctx, hood, vgrad(ctx, -72 + b, -48 + b, "#3a2c48", L.dark));
            path(ctx, hood); ctx.lineWidth = .9; ctx.strokeStyle = L.trim; ctx.stroke();
            [[-10, -62], [-5, -68]].forEach(([x, y]) => { ell(ctx, x, y + b, 1.6, 1.1, L.trim); circ(ctx, x, y + b, .5, L.dark) })
        } else if (o.path === "stalker") {
            const rag = [[-5, -52], [-14, -38], [-20, -22], [-25, -6], [-21, -9], [-19, -2], [-15, -7], [-12, -1], [-9, -9], [-7, -9]].map(([x, y], i) => [x + (i ? flutter * (1 + i * .15) : 0), y + (y < -40 ? b : 0)]);
            poly(ctx, rag, vgrad(ctx, -52, 0, L.main, "rgba(18,17,19,.6)"))
        } else if (o.path === "netherist") {
            // Atanhoa tentacles writhing from the back.
            for (let i = 0; i < 4; i++) {
                let x = -4, y = -50 + i * 3 + b, a = -2.3 + i * .35;
                for (let k = 0; k < 7; k++) { a += Math.sin(t * 2.2 + i * 1.3 + k * .7) * .22; const nx = x + Math.cos(a) * 4.2, ny = y + Math.sin(a) * 4.2; taper(ctx, x, y, nx, ny, 3.4 - k * .42, 3 - k * .42, k % 2 ? L.mainLight : L.main); x = nx; y = ny }
                circ(ctx, x, y, .9, L.trim)
            }
        } else if (o.path === "invoker") {
            // A turning halo.
            ctx.save(); ctx.globalAlpha *= .85; ring(ctx, 1.5, -60 + b, 11, 11, 1.4, L.trim);
            for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + t * .6, l = i % 3 ? 14 : 17; limb(ctx, 1.5 + Math.cos(a) * 12.5, -60 + b + Math.sin(a) * 12.5, 1.5 + Math.cos(a) * l, -60 + b + Math.sin(a) * l, i % 3 ? .8 : 1.3, L.trim) }
            [0, 1, 2].forEach(i => { const a = i * TAU / 3 + t * .6; ctx.save(); ctx.shadowColor = L.trim; ctx.shadowBlur = 4; circ(ctx, 1.5 + Math.cos(a) * 11, -60 + b + Math.sin(a) * 11, 1.2, "#fff2c0"); ctx.restore() });
            ctx.restore()
        }
    }
    // Over the head and torso.
    function pathHead(ctx, o, L, b) {
        if (o.path === "slayer") {
            limb(ctx, .2, -61.4 + b, 10, -61 + b, 1.7, L.cloth);
            limb(ctx, -2, -46 + b, 5, -45 + b, .9, L.paint); limb(ctx, -2.5, -43 + b, 6, -41.6 + b, .9, L.paint)
        } else if (o.path === "titan") {
            const plate = [[-11.5, -53], [12.5, -53], [11, -41], [9.5, -34], [-8.5, -34], [-10.5, -42]].map(([x, y]) => [x, y + b]);
            poly(ctx, plate, vgrad(ctx, -53 + b, -34 + b, STEEL[1], STEEL[2])); path(ctx, plate); ctx.lineWidth = 1; ctx.strokeStyle = L.trim; ctx.stroke();
            limb(ctx, 4.5, -52 + b, 4.5, -35 + b, 1, "rgba(255,255,255,.35)"); ell(ctx, 6, -49 + b, 4, 1.2, "rgba(255,255,255,.28)", -.1);
            const helm = [[-.6, -55], [-.4, -62.5], [2.6, -65.8], [8.4, -65.8], [11, -62], [11, -53], [6.5, -51.2], [.4, -52.6]].map(([x, y]) => [x, y + b]);
            poly(ctx, helm, vgrad(ctx, -66 + b, -51 + b, STEEL[0], STEEL[2]));
            limb(ctx, 5, -59 + b, 10.8, -59 + b, 1.3, "#120c08"); limb(ctx, 8.2, -59 + b, 8.2, -54 + b, .8, "#120c08");
            limb(ctx, .6, -65 + b, 9.4, -66.2 + b, 1.4, L.trim)
        } else if (o.path === "chieftain") {
            // Wolf head worn as a helm, its pelt hanging down the back.
            const wf = "#74665a", wd = "#2e2620";
            [[-1.5, -65.5, 0, -71.5, 2.8], [2.5, -66.5, 4.5, -72, 3]].forEach(([x1, y1, x2, y2, w]) => poly(ctx, [[x1 - w / 2, y1 + b], [x2, y2 + b], [x1 + w / 2 + 1, y1 + .5 + b]], wd));
            const pelt = [[-6, -47], [-5.5, -58], [-2, -65], [4, -67.5], [9.5, -65.5], [14, -63.6], [15.6, -62], [14.6, -60.4], [10.5, -60.6], [9.6, -61.4], [5, -61.6], [2, -59], [.5, -50]].map(([x, y]) => [x, y + b]);
            poly(ctx, pelt, vgrad(ctx, -68 + b, -47 + b, wf, wd));
            limb(ctx, 4, -66.6 + b, 14.4, -62.8 + b, .9, "rgba(255,255,255,.18)");
            [[11, -60.5], [13.2, -60.4]].forEach(([x, y]) => poly(ctx, [[x - .7, y + b], [x + .7, y + b], [x, y + 1.9 + b]], "#efe6cc"));
            circ(ctx, 15.4, -62.2 + b, .9, "#120c08");
            limb(ctx, 8.2, -64.4 + b, 10.4, -63.9 + b, .9, "#120c08");
            limb(ctx, -3, -42 + b, 5, -41 + b, .9, L.paint); limb(ctx, -3, -39 + b, 6, -37.6 + b, .9, L.paint)
        } else if (o.path === "marksman") {
            ell(ctx, 5, -63.5 + b, 10, 2, "#2e2216");
            poly(ctx, [[0, -63.5 + b], [1.5, -69 + b], [8, -69.5 + b], [9.5, -63.5 + b]], vgrad(ctx, -70 + b, -63 + b, L.mainLight, L.main));
            limb(ctx, 0, -64.5 + b, 9.5, -64.5 + b, 1.1, L.trim);
            feather(ctx, .5, -65.8 + b, -7.5, -68.8 + b, 1.8, "#8a7458", "#4a3424");
            ctx.save(); ctx.shadowColor = L.trim; ctx.shadowBlur = 5; circ(ctx, 8.4, -58.6 + b, 1.2, L.trim); circ(ctx, 8.4, -58.6 + b, .6, "#fff6d0"); ctx.restore();
            [-6, -3, 0, 3, 6].forEach((x, i) => feather(ctx, x, -51 + b, x - 2, -45 + b + (i % 2), 2.2, "#7a6040", "#2e2216"))
        } else if (o.path === "viper") {
            poly(ctx, [[3.5, -56.5 + b], [10.2, -57 + b], [9.4, -52.5 + b], [4, -52 + b]], L.mainLight);
            limb(ctx, 3.5, -56.6 + b, 10.2, -57 + b, .8, L.trim);
            ctx.save(); ctx.shadowColor = L.trim; ctx.shadowBlur = 5; circ(ctx, 8.3, -58.8 + b, .7, "#cfffb0"); ctx.restore()
        } else if (o.path === "stalker") {
            ell(ctx, 7, -58.6 + b, 3.4, 2.4, "#0a0909");
            ctx.save(); ctx.shadowColor = "#f4ecd8"; ctx.shadowBlur = 6; circ(ctx, 8.4, -58.8 + b, .75, "#f4ecd8"); ctx.restore()
        } else if (o.path === "lich") {
            [[-1, -65, -3, -73], [2, -66.5, 1.5, -76], [5, -67, 5.5, -78], [8, -66, 10, -74.5], [10.5, -63, 14, -68]].forEach(([x1, y1, x2, y2]) => taper(ctx, x1, y1 + b, x2, y2 + b, 2.4, .4, "#e2d8bc"));
            limb(ctx, -1, -64.5 + b, 10.5, -63 + b, 1.6, BONE);
            [-48, -45, -42].forEach((y, i) => { ctx.beginPath(); ctx.moveTo(-3 + i * .5, y + b); ctx.quadraticCurveTo(2, y + 2.2 + b, 6.5 - i * .5, y + b); ctx.lineWidth = 1.1; ctx.strokeStyle = BONE; ctx.stroke() });
            limb(ctx, 2, -49 + b, 2, -40 + b, 1.1, BONE)
        } else if (o.path === "netherist") {
            ctx.save(); ctx.shadowColor = L.trim; ctx.shadowBlur = 6; ring(ctx, 5, -63 + b, 1.8, 1.3, .8, L.trim); circ(ctx, 5, -63 + b, .7, "#dcecff"); ctx.restore()
        } else if (o.path === "invoker") {
            poly(ctx, [[-4, -52 + b], [-6, -60 + b], [-1, -54 + b]], L.trim);
            limb(ctx, -5, -38 + b, 6, -38 + b, 1, L.trim)
        }
    }
    // In front of everything.
    function pathFront(ctx, o, L, b, hx, hy) {
        const t = o.t;
        if (o.path === "invoker") ["#ff7a2c", "#7cd0ff", "#fff59a"].forEach((c, i) => { const a = t * 1.6 + i * TAU / 3, z = Math.sin(a); if (z > -.3) { ctx.save(); ctx.globalCompositeOperation = "lighter"; glowBall(ctx, 1 + Math.cos(a) * 16, -40 + b + z * 4, 5.5, c); ctx.restore() } });
        if (o.path === "viper") { const q = (t * .9) % 1; ctx.save(); ctx.globalAlpha *= 1 - q; ell(ctx, hx + 1, hy + 2 + q * 8, .9, 1.4, "#7fdc5a"); ctx.restore() }
        if (o.path === "slayer") { ctx.save(); ctx.globalAlpha *= .8; [[-1, -40], [8, -36]].forEach(([x, y]) => ell(ctx, x, y + b, .8, 1.2, "#a01818")); ctx.restore() }
        if (o.path === "stalker") { ctx.save(); ctx.globalAlpha *= .3; ell(ctx, 0, -1, 18, 3.4, "#8a8278"); ctx.restore() }
    }

    // o.path: the hero's Brilliance Path key (null before one is chosen).
    function hero(ctx, o) {
        const L = { ...(CLASS_LOOK[o.cls] || CLASS_LOOK.marauder), ...PATH_LOOK[o.path] }, p = { t: o.t, atk: o.atk }, b = bob(p, .8), s = o.style, glow = o.color || L.trim, cls = o.cls,
            gear = o.uniqueWeapon && UNIQUE_GEAR[o.uniqueWeapon], offGear = o.uniqueOff && UNIQUE_GEAR[o.uniqueOff];
        // Front arm angle (shoulder → hand) and weapon angle; keyframes per style.
        let arm = 1.0, wpn = -.9, pull = 0;
        if (s === "melee" && o.atk >= 0) {
            const keys = [[0, 1.0, -.9], [.18, -1.9, -2.6], [.45, .6, .5], [1, 1.0, -.9]], k = keys.findIndex(([t]) => t > o.atk), [t0, a0, w0] = keys[k - 1], [t1, a1, w1] = keys[k], q = (o.atk - t0) / (t1 - t0);
            arm = a0 + (a1 - a0) * q; wpn = w0 + (w1 - w0) * q
        }
        if (s === "bow") { arm = -.1; wpn = -1.5708; pull = o.atk >= 0 && o.atk < .5 ? o.atk / .5 : 0 }
        if ((s === "spell" || s === "army") && o.atk >= 0) { const q = Math.sin(Math.PI * o.atk); arm = 1.0 - q * (s === "army" ? 2.6 : 1.7); wpn = -.9 - q * .6 }
        if (s === "spell" && o.atk < 0) { arm = .9; wpn = -1.25 }
        const shx = 4, shy = -49 + b, ex = shx + Math.cos(arm) * 9 + Math.cos(arm + 1.6) * 1.5, ey = shy + Math.sin(arm) * 9 + Math.sin(arm + 1.6) * 1.5,
            hx = shx + Math.cos(arm) * 17, hy = shy + Math.sin(arm) * 17, flutter = Math.sin(o.t * 2.1) * 1.5;
        // Behind the body: cloak, quiver, focus.
        if (cls === "ranger") {
            ctx.beginPath(); ctx.moveTo(-5, -52 + b); ctx.quadraticCurveTo(-13, -36 + b, -17 + flutter, -10); ctx.lineTo(-10 + flutter * .6, -13); ctx.lineTo(-7, -9); ctx.quadraticCurveTo(-4, -30 + b, 2, -48 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -52, -9, L.main, L.dark); ctx.fill()
        }
        // The Stalker leaves an afterimage at their heels.
        if (o.path === "stalker" && !o.ghost) { ctx.save(); ctx.globalAlpha *= .22; ctx.translate(-10, 0); hero(ctx, { ...o, ghost: true }); ctx.restore() }
        if (o.path) pathBack(ctx, o, L, b, flutter);
        if (o.off !== "Shield") offhand(ctx, o, L, b, glow, offGear);
        // Far arm (the bow arm reaches forward).
        const fx = s === "bow" ? 17 : -3, fy = s === "bow" ? -46 + b : -29 + b, farSleeve = cls === "witch" ? L.cloth : cls === "ranger" ? L.dark : L.skinDark;
        limb2(ctx, -3, -48 + b, s === "bow" ? 6 : -6, s === "bow" ? -47 + b : -39 + b, fx, fy, 3.6, farSleeve);
        if (cls !== "witch") taper(ctx, (s === "bow" ? 6 : -6) * .4 + fx * .6, (s === "bow" ? -47 + b : -39 + b) * .4 + fy * .6, fx, fy, 3.8, 3.2, L.dark);
        // Legs and boots.
        if (cls === "witch") {
            const sway = Math.sin(o.t * 1.6) * 1.2;
            ctx.beginPath(); ctx.moveTo(-6, -50 + b); ctx.quadraticCurveTo(-9, -24, -14 + sway, 0);
            [[-10, -2], [-6, 0], [-2, -2], [2, 0], [6, -2], [10, 0]].forEach(([x, y]) => ctx.lineTo(x + sway * (1 - (x + 10) / 20), y));
            ctx.lineTo(13, 0); ctx.quadraticCurveTo(10, -24, 7, -50 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -50, 0, L.mainLight, L.cloth); ctx.fill();
            ctx.save(); ctx.globalAlpha = .55; limb(ctx, 4, -46 + b, 7, -2, 1, L.trim); ctx.restore();
            poly(ctx, [[1, -46 + b], [6, -46 + b], [8, -2], [4, -1]], "rgba(0,0,0,.22)")
        } else if (cls === "marauder") maraLegs(ctx, L, b, o.path);
        else {
            limb2(ctx, -2, -31 + b, -5, -16, -6, -3, 6.2, L.dark);
            limb2(ctx, 3, -31 + b, 6, -16, 6, -3, 6.2, L.legs);
            poly(ctx, [[-9, -7], [-3.5, -7], [-2.5, -2], [1, 0], [-9.5, 0]], L.boot);
            poly(ctx, [[3, -7], [8.5, -7], [9.5, -2], [13, 0], [2.5, 0]], L.boot);
            limb(ctx, 3, -7, 8.5, -7, 1, "rgba(255,255,255,.12)")
        }
        // Torso.
        if (cls === "marauder") maraTorso(ctx, L, b);
        else if (cls === "ranger") {
            poly(ctx, [[-7, -51 + b], [9, -51 + b], [7, -30 + b], [-6, -30 + b]], vgrad(ctx, -51, -30, "#6e5038", L.cloth));
            limb(ctx, 7, -51 + b, -5, -33 + b, 1.6, L.dark);
            poly(ctx, [[-6.5, -33 + b], [7.5, -33 + b], [7.5, -29.5 + b], [-6.5, -29.5 + b]], L.dark);
            poly(ctx, [[-5, -30 + b], [7, -30 + b], [6, -22 + b], [-4, -22 + b]], vgrad(ctx, -30, -22, L.main, L.dark))
        } else {
            poly(ctx, [[-6, -51 + b], [7, -51 + b], [6, -36 + b], [-5, -36 + b]], vgrad(ctx, -51, -36, L.mainLight, L.main));
            poly(ctx, [[-5.5, -38 + b], [6.5, -38 + b], [6.5, -35 + b], [-5.5, -35 + b]], L.dark);
            circ(ctx, 4, -36.5 + b, 1.3, L.trim);
            limb(ctx, 4, -35 + b, 3.4, -28 + b, .7, L.trim); circ(ctx, 3.4, -27.5 + b, 1, L.trim)
        }
        // Neck, head, hood or helm.
        taper(ctx, 3, -51 + b, 4, -54 + b, 3.6, 3.2, L.skinDark);
        if (cls === "marauder") maraHead(ctx, L, b, o.t, o.path);
        else if (cls === "ranger") {
            ell(ctx, 6, -57 + b, 3.4, 4.4, L.skin);
            ctx.beginPath(); ctx.moveTo(-5, -50 + b); ctx.quadraticCurveTo(-6, -64 + b, 3, -66 + b); ctx.quadraticCurveTo(10, -66 + b, 11, -59 + b); ctx.lineTo(10, -54 + b);
            ctx.quadraticCurveTo(7, -62 + b, 3.5, -55 + b); ctx.lineTo(3, -50 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -66, -50, L.mainLight, L.main); ctx.fill();
            ell(ctx, 7, -59 + b, 3.2, 1.8, "rgba(0,0,0,.55)");
            circ(ctx, 8.3, -58.6 + b, .6, "#e6dcc0");
            poly(ctx, [[-6, -52 + b], [9, -52 + b], [8, -47 + b], [-6, -46 + b]], vgrad(ctx, -52, -46, L.mainLight, L.main))
        } else {
            ell(ctx, 6.5, -57 + b, 3, 4.2, L.skin);
            ctx.beginPath(); ctx.moveTo(-5, -49 + b); ctx.quadraticCurveTo(-8, -60 + b, -12, -66 + b + flutter * .4); ctx.quadraticCurveTo(-3, -64 + b, 1, -66 + b); ctx.quadraticCurveTo(9, -67 + b, 10.5, -59 + b);
            ctx.lineTo(10, -53 + b); ctx.quadraticCurveTo(6.5, -62 + b, 4, -55 + b); ctx.lineTo(3, -49 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -67, -49, L.mainLight, L.cloth); ctx.fill();
            ell(ctx, 7, -59 + b, 3, 1.7, "rgba(0,0,0,.5)");
            ctx.save(); ctx.shadowColor = L.trim; ctx.shadowBlur = 4; circ(ctx, 8.2, -58.8 + b, .65, "#e2ccff"); ctx.restore();
            poly(ctx, [[-6, -52 + b], [8, -52 + b], [9, -48 + b], [-7, -47 + b]], vgrad(ctx, -52, -47, L.mainLight, L.main))
        }
        if (o.path) pathHead(ctx, o, L, b);
        // Shield on the far arm, in front of the body.
        if (o.off === "Shield") offhand(ctx, o, L, b, glow, offGear);
        // Front arm and weapon.
        if (s === "bow") {
            ctx.save(); ctx.translate(fx + 1, fy);
            gear ? gear(ctx, glow, o.t, pull, o.atk < 0 || o.atk < .5) : bowShape(ctx, pull, o.atk < 0 || o.atk < .5);
            ctx.restore();
            limb2(ctx, shx, shy, 0, -42 + b, fx - 2 - pull * 10, fy, 3.6, cls === "ranger" ? L.main : L.skin);
            taper(ctx, 0, -42 + b, fx - 2 - pull * 10, fy, 3.9, 3.2, L.dark);
            if (o.path) pathFront(ctx, o, L, b, fx, fy);
            return
        }
        const sleeve = cls === "witch" ? L.main : L.skin;
        taper(ctx, shx, shy, ex, ey, 4.6, 3.8, cls === "ranger" ? L.main : sleeve);
        if (cls === "witch") taper(ctx, ex, ey, hx, hy, 3.6, 5.4, L.main);
        else { taper(ctx, ex, ey, hx, hy, 3.8, 3.2, sleeve); taper(ctx, ex * .45 + hx * .55, ey * .45 + hy * .55, hx, hy, 4.2, 3.6, L.dark) }
        if (cls === "marauder") maraArm(ctx, L, b, shx, shy, ex, ey, o.path);
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(wpn);
        gear ? gear(ctx, glow, o.t) : weaponShape(ctx, o.weapon, glow, o.t);
        ctx.restore();
        circ(ctx, hx, hy, 1.9, cls === "witch" ? L.skin : L.dark);
        if ((s === "spell" || s === "army") && o.atk >= 0) glowBall(ctx, hx + 2, hy - 3, 6 + 6 * Math.sin(Math.PI * o.atk), glow);
        if (o.path) pathFront(ctx, o, L, b, hx, hy);
        // Slash trail.
        if (s === "melee" && o.atk > .2 && o.atk < .55) {
            ctx.save(); ctx.globalAlpha = .5 * (1 - Math.abs(o.atk - .38) / .2);
            ctx.beginPath(); ctx.arc(shx, shy, 27, -1.3, .7); ctx.lineWidth = 2.5; ctx.strokeStyle = o.color || "#f4ecd8"; ctx.stroke();
            ctx.restore()
        }
    }

    // --- Unique weapons and off-hands ---
    // Same frames as the base shapes: weapons point along +x from the grip; bows are drawn around the grip with the
    // string on the left; shields, quivers and foci are drawn centred on their own spot.
    const curve = (ctx, pts, w, color) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 2) ctx.quadraticCurveTo(...pts[i], ...pts[i + 1]); ctx.lineWidth = w; ctx.lineCap = "round"; ctx.strokeStyle = color; ctx.stroke() };
    const glint = (ctx, x, y, t, r = 2.4) => { ctx.save(); ctx.globalAlpha *= .5 + .5 * Math.sin(t * 3 + x); poly(ctx, [[x, y - r], [x + r * .25, y - r * .25], [x + r, y], [x + r * .25, y + r * .25], [x, y + r], [x - r * .25, y + r * .25], [x - r, y], [x - r * .25, y - r * .25]], "#fff"); ctx.restore() };
    const drip = (ctx, x, y, t, color, n = 0) => { const q = (t * .9 + n * .37) % 1; ctx.save(); ctx.globalAlpha *= 1 - q; ell(ctx, x, y + q * 7, .9, 1.3, color); ctx.restore() };
    // Bow parts: the limbs as one curve, the string pulled back by `pull`, and a nocked arrow.
    const bowLimbs = (ctx, len, depth, w, color) => { ctx.beginPath(); ctx.moveTo(-1, -len); ctx.quadraticCurveTo(depth * .8, -len * .9, depth, -len * .45); ctx.quadraticCurveTo(depth * 1.15, 0, depth, len * .45); ctx.quadraticCurveTo(depth * .8, len * .9, -1, len); ctx.lineWidth = w; ctx.lineCap = "round"; ctx.strokeStyle = color; ctx.stroke() };
    const bowString = (ctx, len, pull, color = "#e8e0cc", w = .6) => { const sx = -3 - pull * 10; ctx.beginPath(); ctx.moveTo(-1, -len); ctx.lineTo(sx, 0); ctx.lineTo(-1, len); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke(); return sx };
    const nock = (ctx, sx, shaft = "#c9b48e", head = STEEL[1], fletch = "#a8382c", dy = 0) => { limb(ctx, sx, dy, sx + 18, dy, 1, shaft); poly(ctx, [[sx + 18, dy - 1.6], [sx + 22, dy], [sx + 18, dy + 1.6]], head); poly(ctx, [[sx, dy], [sx + 3, dy - 1.8], [sx + 5, dy], [sx + 3, dy + 1.8]], fletch) };
    const kite = (ctx, w, h, fill, rim, rimW = 1.3) => { const pts = [[-w, -h * .45], [w, -h * .45], [w * 1.05, h * .05], [0, h * .55], [-w * 1.05, h * .05]]; poly(ctx, pts, fill); if (rim) { path(ctx, pts); ctx.lineWidth = rimW; ctx.strokeStyle = rim; ctx.stroke() } return pts };
    const quiverBody = (ctx, fill, trim) => { poly(ctx, [[-3.5, -11], [3.5, -11], [3, 11], [-3, 11]], fill); if (trim) { limb(ctx, -3.5, -9, 3.5, -9, 1.2, trim); limb(ctx, -3, 8, 3, 8, 1.2, trim) } };
    const arrowsOut = (ctx, shaft, tip, fletch) => [-2, 0, 2].forEach((x, i) => { limb(ctx, x, -11, x, -16, .8, shaft); poly(ctx, [[x - 1.3, -16], [x + 1.3, -16], [x, -19.5]], Array.isArray(fletch) ? fletch[i] : fletch) });

    const UNIQUE_GEAR = {
        // Bows.
        goldrimsEdge(ctx, glow, t, pull, arrow) {
            bowLimbs(ctx, 17, 6, 2.6, "#8a6a2a"); bowLimbs(ctx, 17, 6, 1, GOLD);
            [-1, 1].forEach(s => poly(ctx, [[-1, s * 17], [-5, s * 19], [-2, s * 15]], "#e8d9a8"));
            limb(ctx, 5.6, -2.5, 5.6, 2.5, 3.2, "#5a3a1a");
            const sx = bowString(ctx, 17, pull, "#f2e2a8");
            if (arrow) nock(ctx, sx, "#d9b860", GOLD, "#f4e6b0");
            glint(ctx, 6, -9, t)
        },
        silverbranch(ctx, glow, t, pull, arrow) {
            bowLimbs(ctx, 17, 5.5, 2.4, "#c9ced6"); bowLimbs(ctx, 17, 5.5, .7, "#ffffff");
            [[3, -13, -.6], [6, -6, .3], [6, 7, -.3], [3, 13, .6]].forEach(([x, y, r]) => ell(ctx, x + 1.5, y, 2.2, .9, "#9fbf9a", r));
            limb(ctx, 5.2, -2.5, 5.2, 2.5, 3, "#5a5f6a");
            const sx = bowString(ctx, 17, pull, "#f0f4ff");
            if (arrow) { nock(ctx, sx, "#dfe4ea", "#eef1f5", "#c9ced6", -1.6); nock(ctx, sx, "#dfe4ea", "#eef1f5", "#c9ced6", 1.6) }
        },
        splinteredLongbow(ctx, glow, t, pull, arrow) {
            bowLimbs(ctx, 21, 6, 2.6, "#4a3020");
            [[3, -15, -.9], [6, -8, -.5], [7, 4, .6], [4, 14, .9]].forEach(([x, y, r]) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); poly(ctx, [[0, -.6], [5, 0], [0, .6]], "#7a5636"); ctx.restore() });
            ctx.save(); ctx.globalAlpha *= .6 + .4 * Math.sin(t * 4); curve(ctx, [[5.5, -10], [6.6, -6], [6, -2]], .7, "#d04a3a"); ctx.restore();
            limb(ctx, 5.6, -2.5, 5.6, 2.5, 3, GRIP);
            const sx = bowString(ctx, 21, pull);
            if (arrow) nock(ctx, sx, "#8a6a4a", "#3a3a3a", "#d04a3a")
        },
        windcleaver(ctx, glow, t, pull, arrow) {
            for (let i = 0; i <= 10; i++) { const q = i / 10 * 2 - 1, y = q * 17, x = 6.2 * (1 - q * q) - 1; ell(ctx, x, y, 1.9, 1.3, i % 2 ? "#e2d8c0" : "#b5aa8f"); if (i % 2) poly(ctx, [[x + 1, y - .6], [x + 3.4, y - 1.6], [x + 1, y + .6]], "#cfc4a8") }
            limb(ctx, 5.4, -2.5, 5.4, 2.5, 3, "#5a4636");
            const sx = bowString(ctx, 17, pull, "#d8e8f0");
            if (arrow) nock(ctx, sx, "#e2d8c0", "#e2d8c0", "#9ab8d0");
            ctx.save(); ctx.globalAlpha *= .35; curve(ctx, [[10, -12], [14, 0], [10, 12]], .8, "#cfe8ff"); ctx.restore()
        },
        gutStringShortbow(ctx, glow, t, pull, arrow) {
            bowLimbs(ctx, 13, 5, 2.6, "#6a4a2a");
            [-8, -4, 4, 8].forEach(y => limb(ctx, 3, y, 6.5, y + .6, 1.1, "#a07a5a"));
            limb(ctx, 5, -2.5, 5, 2.5, 3.2, "#8a5a3a");
            const sx = bowString(ctx, 13, pull, "#a8443a", .9);
            if (arrow) nock(ctx, sx, "#9a7a52", "#cfc4a8", "#5a4a3a")
        },
        hordethinner(ctx, glow, t, pull, arrow) {
            bowLimbs(ctx, 18, 6, 3, "#3a1a18"); bowLimbs(ctx, 18, 6, 1, "#8a2a24");
            [-12, -6, 6, 12].forEach((y, i) => ell(ctx, 4.6 + (i % 3 ? 1.2 : 0), y, 1.6, 2.4, "#c9a890"));
            limb(ctx, 5.6, -2.5, 5.6, 2.5, 3.2, "#c9a890");
            const tw = Math.sin(t * 17) * .6, sx = -3 - pull * 10;
            ctx.beginPath(); ctx.moveTo(-1, -18); ctx.quadraticCurveTo(sx / 2 - 1 + tw, -9, sx, 0); ctx.quadraticCurveTo(sx / 2 - 1 - tw, 9, -1, 18); ctx.lineWidth = .8; ctx.strokeStyle = "#d8b8a8"; ctx.stroke();
            if (arrow) nock(ctx, sx, "#4a2a24", "#b0302a", "#1a1010");
            drip(ctx, 6, 8, t, "#8a1a14")
        },
        // Wands.
        lifesprig(ctx, glow, t) {
            curve(ctx, [[-3, 0], [6, 1.5], [15, -1]], 2.2, "#4a6a2a");
            [[4, 1.2, .7], [9, .4, -.8], [12, -.6, .6]].forEach(([x, y, r]) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ell(ctx, 1.8, 0, 2.4, 1, "#7ab84a"); ctx.restore() });
            glowBall(ctx, 16, -1.5, 4.5, "#9aff6a", "#f0ffe0"); circ(ctx, 16, -1.5, 1.4, "#c8ff9a")
        },
        veilOfTheFallen(ctx, glow, t) {
            taper(ctx, -2, 0, 13, 0, 2.8, 1.8, "#1e1a1e"); limb(ctx, -2, 0, 3, 0, 3, "#3a2a3a");
            const open = .25 + .2 * Math.sin(t * 3);
            ctx.save(); ctx.translate(13, 0);
            ctx.rotate(-open); poly(ctx, [[0, -.8], [6, -1.2], [5, .4]], BONE); [1.5, 3, 4.5].forEach(x => poly(ctx, [[x, 0], [x + .6, 0], [x + .3, 1.2]], "#fff"));
            ctx.rotate(open * 2); poly(ctx, [[0, .8], [6, 1.2], [5, -.4]], BONE);
            ctx.restore();
            glowBall(ctx, 16, 0, 4, "#c27cff", "#f0d8ff")
        },
        soulsipper(ctx, glow, t) {
            taper(ctx, -2, 0, 11, 0, 2.6, 1.6, "#3a3a46"); limb(ctx, -2, 0, 3, 0, 3, GRIP);
            ell(ctx, 14, 0, 3.6, 3.2, "rgba(170,230,255,.25)"); ctx.beginPath(); ctx.ellipse(14, 0, 3.6, 3.2, 0, 0, TAU); ctx.lineWidth = .7; ctx.strokeStyle = "#cfefff"; ctx.stroke();
            for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; circ(ctx, 14 + Math.cos(a) * 1.8, Math.sin(a) * 1.5, .8, "#8fe3e8") }
            glowBall(ctx, 14, 0, 5, "rgba(143,227,232,.6)", "#e8ffff")
        },
        grimrotsBonecaller(ctx, glow, t) {
            taper(ctx, -2, 0, 11, 0, 2.8, 2.2, BONE); circ(ctx, -2, 0, 2, BONE); circ(ctx, 1, .3, 1.4, "#b5aa8f");
            ell(ctx, 14, -.5, 3.6, 3.2, "#e2d8c0"); poly(ctx, [[13, 1.8], [17, 1.6], [16.5, 3.4], [13.5, 3.2]], "#b5aa8f");
            circ(ctx, 15.4, -1, .9, "#0e0a08"); eyes(ctx, [[15.4, -1]], "#7dff9a", .7)
        },
        reverberationRod(ctx, glow, t) {
            limb(ctx, -3, 0, 11, 0, 2.2, "#8a8f9a"); limb(ctx, -3, 0, 2, 0, 2.8, GRIP); [4, 7].forEach(x => limb(ctx, x, -1.3, x, 1.3, .8, GOLD));
            curve(ctx, [[11, -3.2], [12, 0], [11, 3.2]], 1.3, "#b8bec8"); limb(ctx, 11, -3.2, 17, -3.2, 1.3, "#b8bec8"); limb(ctx, 11, 3.2, 17, 3.2, 1.3, "#b8bec8");
            for (let i = 0; i < 2; i++) { const q = (t * 1.6 + i * .5) % 1; ctx.save(); ctx.globalAlpha *= (1 - q) * .7; ctx.beginPath(); ctx.arc(17, 0, 2 + q * 9, -.9, .9); ctx.lineWidth = .8; ctx.strokeStyle = "#cfe0ff"; ctx.stroke(); ctx.restore() }
        },
        // Staves and the scepter.
        quillAndScroll(ctx, glow, t) {
            curve(ctx, [[-12, .5], [8, -1], [26, 0]], 2, "#2a2228");
            ctx.save(); ctx.translate(26, 0);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -5, 15, -3); ctx.quadraticCurveTo(9, 1, 0, 0); ctx.fillStyle = vgrad(ctx, -5, 1, "#f2ece0", "#a89e90"); ctx.fill();
            limb(ctx, 0, 0, 14, -2.6, .5, "#8a8070");
            ctx.restore();
            poly(ctx, [[2, -3.4], [9, -3.4], [9, 3.4], [2, 3.4]], vgrad(ctx, -3.4, 3.4, "#e8dcc0", "#a8987a"));
            [3.5, 5.5, 7.5].forEach(x => limb(ctx, x, -2.4, x, 2.4, .4, "#4a3a3a"));
            limb(ctx, 1.8, -3.6, 1.8, 3.6, 1.2, "#8a1a1a"); limb(ctx, 9.2, -3.6, 9.2, 3.6, 1.2, "#8a1a1a");
            drip(ctx, -11, 1, t, "#1a1018")
        },
        novastaff(ctx, glow, t) {
            curve(ctx, [[-12, .5], [8, -1.5], [27, 0]], 2.4, "#1e1a2a"); [0, 4].forEach(x => limb(ctx, x, -1.4, x, 1.4, 1.2, GOLD));
            limb(ctx, 27, 0, 30, 0, 2, GOLD);
            glowBall(ctx, 35, 0, 11, "rgba(255,226,140,.55)", "#fff6d8");
            circ(ctx, 35, 0, 4.6, "#0a0812");
            ctx.beginPath(); ctx.arc(35, 0, 5.2, 0, TAU); ctx.lineWidth = .9; ctx.strokeStyle = "#ffe9a8"; ctx.stroke();
            for (let i = 0; i < 3; i++) { const a = t * 1.5 + i * TAU / 3; poly(ctx, [[0, -1.6], [.4, -.4], [1.6, 0], [.4, .4], [0, 1.6], [-.4, .4], [-1.6, 0], [-.4, -.4]].map(([x, y]) => [x + 35 + Math.cos(a) * 9, y + Math.sin(a) * 9]), "#fff3c8") }
        },
        lyrelLamplighter(ctx, glow, t) {
            limb(ctx, -12, 0, 30, 0, 2.2, "#3a2e26"); [-2, 2].forEach(x => limb(ctx, x, -1.3, x, 1.3, 1.2, "#5a5046"));
            curve(ctx, [[30, 0], [35, -1], [34, -6]], 1.4, "#2a241e");
            const sw = Math.sin(t * 2) * .25;
            ctx.save(); ctx.translate(34, -6); ctx.rotate(-sw);
            limb(ctx, 0, 0, 0, 4, .7, "#2a241e");
            glowBall(ctx, 0, 8, 8, "rgba(255,196,110,.6)", "#fff4d8");
            poly(ctx, [[-2.6, 4], [2.6, 4], [2, 11], [-2, 11]], "rgba(40,30,20,.35)"); [-2, 0, 2].forEach(o => limb(ctx, o, 4, o * .8, 11, .5, "#2a241e"));
            ctx.restore()
        },
        embercore(ctx, glow, t) {
            limb(ctx, -3, 0, 14, 0, 2.6, "#3a2a22"); limb(ctx, -3, 0, 3, 0, 3, GRIP);
            const pulse = .7 + .3 * Math.sin(t * 2.4);
            glowBall(ctx, 19, 0, 8 * pulse, "rgba(255,110,40,.6)", "#ffe0a0");
            circ(ctx, 19, 0, 3, "#ff8a3a");
            [[0, -1], [1, 0], [0, 1], [-.7, -.7], [-.7, .7]].forEach(([x, y]) => curve(ctx, [[15, y * 3], [19 + x * 6, y * 6], [23, y * 2.5]], .9, "#2a1a14"));
            for (let i = 0; i < 2; i++) { const q = (t * .8 + i * .5) % 1; ctx.save(); ctx.globalAlpha *= 1 - q; circ(ctx, 19 + Math.sin(t * 5 + i) * 2, -q * 9, .8, "#ffb060"); ctx.restore() }
        },
        // Swords.
        redbeak(ctx, glow, t) {
            limb(ctx, -5, 0, 2, 0, 2.6, "#3a1a14");
            ctx.beginPath(); ctx.moveTo(2, -4); ctx.quadraticCurveTo(-4, -4, -5, 1); ctx.lineWidth = 1.3; ctx.strokeStyle = "#8a2a24"; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(2, -1.8); ctx.quadraticCurveTo(16, -3.8, 28, -.2); ctx.quadraticCurveTo(24, 2.6, 2, 1.8); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -4, 2, "#f2e8e6", "#8e7a78"); ctx.fill();
            curve(ctx, [[3, -1.2], [16, -3], [26, -.4]], .6, "#e05a48");
            limb(ctx, 2, -3.5, 2, 3.5, 1.6, "#8a2a24")
        },
        haurethsExecutioner(ctx, glow, t) {
            limb(ctx, -8, 0, 2, 0, 2.6, "#2a1e30"); circ(ctx, -8.5, 0, 2, GOLD);
            poly(ctx, [[1, -6], [4, -6], [4, 6], [1, 6]], GOLD); circ(ctx, 2.5, 0, 1.2, "#a8382c");
            poly(ctx, [[4, -3], [32, -3.4], [33, 3.4], [4, 3]], vgrad(ctx, -3.4, 3.4, STEEL[0], STEEL[2]));
            limb(ctx, 5, -.2, 30, -.2, .9, "#5a606b");
            ctx.save(); ctx.globalAlpha *= .4; limb(ctx, 5, -2.5, 31, -2.9, .5, "#fff"); ctx.restore();
            circ(ctx, 29, 0, 1.4, "#24222a")
        },
        // Axes.
        khauliasBrand(ctx, glow, t) {
            limb(ctx, -4, 0, 23, 0, 2.3, WOOD); [2, 5].forEach(x => limb(ctx, x, -1.3, x, 1.3, 1, GRIP));
            ctx.beginPath(); ctx.moveTo(17, -1.6); ctx.lineTo(25, -6); ctx.quadraticCurveTo(23, 2, 27, 11); ctx.quadraticCurveTo(20, 6, 17, 1.6); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -6, 11, "#5a4a46", "#2a2220"); ctx.fill();
            const heat = .6 + .4 * Math.sin(t * 2);
            ctx.save(); ctx.shadowColor = "#ff5a1a"; ctx.shadowBlur = 6 * heat; curve(ctx, [[25, -6], [23, 2], [27, 11]], 1.6, `rgba(255,${120 + 60 * heat},40,1)`); ctx.restore();
            ctx.save(); ctx.globalAlpha *= .8 * heat; ctx.beginPath(); ctx.arc(21.5, 2, 2.2, 0, TAU); ctx.lineWidth = .8; ctx.strokeStyle = "#ffb060"; ctx.stroke(); ctx.restore()
        },
        bloodgorger(ctx, glow, t) {
            limb(ctx, -3, 0, 15, 0, 2.3, "#3a2018"); limb(ctx, -3, 0, 3, 0, 2.8, "#5a1a14");
            ctx.beginPath(); ctx.moveTo(11, -1.4); ctx.quadraticCurveTo(15, -7, 20, -7); ctx.quadraticCurveTo(18, 0, 20, 6); ctx.quadraticCurveTo(14, 4, 11, 1.4); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -7, 6, "#b8b0b0", "#5a4646"); ctx.fill();
            ctx.save(); ctx.globalAlpha *= .7 + .3 * Math.sin(t * 3); [[14, -3], [15.5, 0], [14, 2.5]].forEach(([x, y]) => limb(ctx, x, y, x + 1.6, y + .5, .8, "#e0301e")); ctx.restore();
            curve(ctx, [[20, -7], [18, 0], [20, 6]], 1, "#a01a14"); drip(ctx, 19.5, 6, t, "#b01a12")
        },
        brigBreaker(ctx, glow, t) {
            limb(ctx, -6, 0, 26, 0, 2.6, "#4a3a2e"); [-2, 2].forEach(x => limb(ctx, x, -1.4, x, 1.4, 1.2, "#2a2420"));
            ctx.beginPath(); ctx.moveTo(19, -1.8); ctx.lineTo(23, -10); ctx.quadraticCurveTo(29, -4, 29, 3); ctx.quadraticCurveTo(26, 9, 22, 10); ctx.lineTo(19, 1.8); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -10, 10, STEEL[1], "#4a4f57"); ctx.fill();
            poly(ctx, [[19, -1.4], [12, -6], [12.5, -4.5], [18, -.2]], "#6c737e");
            circ(ctx, 23.5, 0, 1.8, "#2a2420"); limb(ctx, 23.5, 0, 23.5, 3, 1, "#2a2420");
            curve(ctx, [[23, -10], [29, -4], [29, 3]], .8, STEEL[0])
        },
        anvilShard(ctx, glow, t) {
            limb(ctx, -5, 0, 22, 0, 2.6, "#2a2420"); limb(ctx, -5, 0, 1, 0, 3, "#4a2a1a");
            poly(ctx, [[16, -5], [27, -6], [31, -9], [29, -3], [27, 7], [17, 6]], vgrad(ctx, -9, 7, "#4a4f57", "#22252a"));
            const heat = .6 + .4 * Math.sin(t * 1.7);
            ctx.save(); ctx.shadowColor = "#ff7a2c"; ctx.shadowBlur = 5 * heat; limb(ctx, 27.5, -5, 27, 6.5, 1.4, `rgba(255,${110 + 70 * heat},50,1)`); ctx.restore();
            ctx.save(); ctx.globalAlpha *= .6; limb(ctx, 19, -2, 23, 3, .6, "#ff9a4a"); ctx.restore()
        },
        // Maces and mauls.
        brawnhideMaul(ctx, glow, t) {
            limb(ctx, -10, 0, 26, 0, 2.8, "#4a3424"); limb(ctx, -10, 0, -2, 0, 3.2, "#6a4a32");
            poly(ctx, [[21, -8.5], [35, -8.5], [36, 8.5], [21, 8.5]], vgrad(ctx, -8.5, 8.5, "#a0805a", "#5a4230"));
            [24, 28, 32].forEach(x => limb(ctx, x, -8.8, x + 1, 8.8, 1.2, "#3a2618"));
            ctx.save(); ctx.globalAlpha *= .35; [[26, -4], [31, 3], [23, 4]].forEach(([x, y]) => circ(ctx, x, y, 1.2, "#2a1a10")); ctx.restore()
        },
        wavebreaker(ctx, glow, t) {
            limb(ctx, -10, 0, 26, 0, 2.8, "#4a5a5a"); limb(ctx, -10, 0, -2, 0, 3.2, "#2a3a3e");
            poly(ctx, [[21, -8], [34, -8], [35, 8], [21, 8]], vgrad(ctx, -8, 8, "#7ab0b0", "#2a4a50"));
            ctx.beginPath(); ctx.moveTo(34, -8); ctx.quadraticCurveTo(40, -9, 39, -3); ctx.quadraticCurveTo(36, -5, 34.5, -2); ctx.fillStyle = "#cfe8e8"; ctx.fill();
            [[24, 4], [27, 6], [30, 3.5]].forEach(([x, y]) => { circ(ctx, x, y, 1.2, "#d8d0c0"); circ(ctx, x, y, .5, "#5a5a50") });
            drip(ctx, 28, 8, t, "#8fd0e0")
        },
        foundingStone(ctx, glow, t) {
            limb(ctx, -10, 0, 25, 0, 3, "#3a2e26"); limb(ctx, -10, 0, -2, 0, 3.4, "#2a1e30");
            poly(ctx, [[20, -9], [34, -10], [37, -6], [36, 8], [33, 10], [20, 9], [18, 3], [19, -5]], vgrad(ctx, -10, 10, "#9a9284", "#4a463e"));
            ctx.save(); ctx.globalAlpha *= .4; curve(ctx, [[24, -9], [26, -2], [23, 4]], .7, "#2a2620"); curve(ctx, [[31, -9], [30, 2], [33, 9]], .7, "#2a2620"); ctx.restore();
            limb(ctx, 22, -9.5, 22, 9.5, 1.6, "#3a3e44"); limb(ctx, 32, -10, 33, 10, 1.6, "#3a3e44");
            [[22, -6], [22, 6], [32.3, -6], [32.7, 6]].forEach(([x, y]) => circ(ctx, x, y, .7, STEEL[0]))
        },
        tarefallBellringer(ctx, glow, t) {
            limb(ctx, -4, 0, 18, 0, 2.4, "#3a2a20"); limb(ctx, -4, 0, 2, 0, 2.8, GRIP);
            ctx.save(); ctx.translate(23, 0); ctx.rotate(Math.sin(t * 3) * .08);
            ctx.beginPath(); ctx.moveTo(-5, -2); ctx.quadraticCurveTo(-5, -7, 0, -7.5); ctx.quadraticCurveTo(5, -7, 5, -2); ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -7.5, 5, "#e0b870", "#7a5a2a"); ctx.fill();
            limb(ctx, -7, 5, 7, 5, 1.4, "#5a4020"); circ(ctx, 0, 6.6, 1.6, "#4a3a2a");
            ell(ctx, -2, -4, 1.4, 2.4, "rgba(255,255,255,.35)", .3);
            ctx.restore()
        },
        jakaqaniDriftclub(ctx, glow, t) {
            ctx.beginPath(); ctx.moveTo(-4, -1.2); ctx.quadraticCurveTo(10, -2.5, 24, -4.5); ctx.quadraticCurveTo(27, 0, 24, 4.5); ctx.quadraticCurveTo(10, 2.5, -4, 1.2); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -4.5, 4.5, "#b8ab94", "#6a5e4e"); ctx.fill();
            ctx.save(); ctx.globalAlpha *= .4; curve(ctx, [[4, -.6], [14, -1.2], [23, -2.5]], .5, "#4a4034"); curve(ctx, [[8, .8], [16, 1.4], [24, 2]], .5, "#4a4034"); ctx.restore();
            [[14, -2.4, -1], [18, 3, 1], [21, -3.6, -1], [24, 4, 1]].forEach(([x, y, s]) => limb(ctx, x, y, x + .8, y + s * 3, .8, "#7a7f86"));
            limb(ctx, -4, 0, 1, 0, 3, "#4a3a2a")
        },
        // Claws.
        marshfang(ctx, glow, t) {
            limb(ctx, -2, 0, 3, 0, 3.4, "#3a4a2a");
            ctx.beginPath(); ctx.moveTo(2, -3); ctx.quadraticCurveTo(12, -5, 16, 2); ctx.quadraticCurveTo(10, -1, 2, 1); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -5, 2, "#e8e0c8", "#a8a088"); ctx.fill();
            [6, 9, 12].forEach(x => poly(ctx, [[x, -.2], [x + 1, .2], [x + .4, 1.8]], "#e8e0c8"));
            drip(ctx, 15.5, 2.5, t, "#8ad04a"); drip(ctx, 11, 1, t, "#8ad04a", 1)
        },
        gravecallersTalon(ctx, glow, t) {
            limb(ctx, -2, 0, 3, 0, 3.6, "#1a141e");
            [-3.4, 0, 3.4].forEach(o => { ctx.beginPath(); ctx.moveTo(2, o - .9); ctx.quadraticCurveTo(12, o - 2, 17, o + 3.4); ctx.quadraticCurveTo(11, o + .4, 2, o + .9); ctx.closePath(); ctx.fillStyle = vgrad(ctx, o - 2, o + 3, "#3a3442", "#120e16"); ctx.fill(); curve(ctx, [[3, o - .7], [12, o - 1.7], [17, o + 3.4]], .4, "#b89aff") });
            ctx.save(); ctx.globalAlpha *= .35 + .25 * Math.sin(t * 3); glowBall(ctx, 14, 0, 7, "rgba(160,110,255,.6)", "rgba(220,200,255,.8)"); ctx.restore()
        },
        // Daggers.
        thousandCuts(ctx, glow, t) {
            limb(ctx, -3, 0, 2, 0, 2.4, "#2a1414"); limb(ctx, 2, -3, 2, 3, 1.5, "#6a1a14");
            const pts = [[2.5, -1.6]]; for (let i = 0; i < 6; i++) pts.push([4 + i * 2, i % 2 ? -1.6 : -2.4]); pts.push([17, .4], [2.5, 1.6]);
            poly(ctx, pts, vgrad(ctx, -2.4, 1.6, STEEL[0], STEEL[2]));
            limb(ctx, 3, 1.3, 16, .5, .6, "#c0201a"); drip(ctx, 9, 1.6, t, "#b01a12")
        },
        fenStalkersFang(ctx, glow, t) {
            limb(ctx, -3, 0, 2, 0, 2.6, "#3a3020"); circ(ctx, -3.5, 0, 1.6, "#cfc4a8");
            ctx.beginPath(); ctx.moveTo(2, -2.4); ctx.quadraticCurveTo(10, -3.4, 17, 1.4); ctx.quadraticCurveTo(9, 1.8, 2, 2.4); ctx.closePath(); ctx.fillStyle = vgrad(ctx, -3.4, 2.4, "#ece4cc", "#9a9070"); ctx.fill();
            ctx.save(); ctx.globalAlpha *= .6; curve(ctx, [[4, -.4], [10, -.8], [15, 1]], .6, "#6ab83a"); ctx.restore();
            drip(ctx, 16, 2, t, "#7ad04a")
        },
        // Shields (centred, about 13 wide and 21 tall).
        screamingEagle(ctx, glow, t) {
            circ(ctx, 0, 0, 8.6, "#2a2420"); circ(ctx, 0, 0, 7.8, vgrad(ctx, -8, 8, "#8a5a32", "#4a2e1a"));
            ctx.beginPath(); ctx.arc(0, 0, 7.8, 0, TAU); ctx.lineWidth = 1.2; ctx.strokeStyle = "#c9ced6"; ctx.stroke();
            poly(ctx, [[-6, -1], [-2, -3], [0, -1], [2, -3], [6, -1], [3, 0], [0, 4], [-3, 0]], "#e8e0d0");
            circ(ctx, 0, -3, 1.6, "#f4f0e8"); poly(ctx, [[1, -3.4], [3.2, -2.6], [1, -2.2]], "#e0b040");
            ctx.save(); ctx.globalAlpha *= .4 + .3 * Math.sin(t * 4); curve(ctx, [[9, -6], [12, -3], [11, 1]], .7, "#fff"); ctx.restore()
        },
        rustbucket(ctx, glow, t) {
            kite(ctx, 6.6, 21, vgrad(ctx, -10, 11, "#8a5a3a", "#4a2a1a"), "#5a3a2a", 1.6);
            ctx.save(); ctx.globalAlpha *= .55; [[-3, -5, 2], [2.5, -1, 1.6], [-1, 4, 1.4], [3, 6, 1]].forEach(([x, y, r]) => circ(ctx, x, y, r, "#2a160c")); ctx.restore();
            limb(ctx, -5, -7, 5, -7, 1, "#a07050"); circ(ctx, 0, -1, 2, "#6a4a3a"); limb(ctx, -4, 2, 2, 5, .6, "#1a0e08")
        },
        brokenFaith(ctx, glow, t) {
            kite(ctx, 6.4, 21, vgrad(ctx, -10, 11, "#ece6d8", "#a8a090"), GOLD, 1.5);
            poly(ctx, [[-.9, -8.5], [.9, -8.5], [.9, 8], [-.9, 8]], GOLD); poly(ctx, [[-5, -3.6], [5, -3.6], [5, -2], [-5, -2]], GOLD);
            const p = .6 + .4 * Math.sin(t * 2.5);
            ctx.save(); ctx.shadowColor = "#a050ff"; ctx.shadowBlur = 6 * p; ctx.beginPath(); [[-3, -9.5], [-1, -4], [1.5, -3], [-.5, 2], [2, 5], [.5, 11]].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.lineWidth = 1.3; ctx.strokeStyle = `rgba(190,130,255,${p})`; ctx.stroke(); ctx.restore()
        },
        driftwoodBuckler(ctx, glow, t) {
            ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.clip();
            [-6, -2, 2, 6].forEach((x, i) => poly(ctx, [[x - 2, -9], [x + 2, -9], [x + 2, 9], [x - 2, 9]], i % 2 ? "#a89a82" : "#8a7c66"));
            ctx.globalAlpha *= .35; [-4, 0, 4].forEach(x => limb(ctx, x, -9, x, 9, .5, "#3a3026")); ctx.restore();
            ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.lineWidth = 1.2; ctx.strokeStyle = "#5a4a3a"; ctx.stroke();
            limb(ctx, -8, -2, 8, -2, 1.1, "#c8b890"); limb(ctx, -8, 3, 8, 3, 1.1, "#c8b890")
        },
        ironbarkBulwark(ctx, glow, t) {
            const pts = [[-7, -12], [7, -12], [7.5, 11], [-7.5, 11]];
            poly(ctx, pts, vgrad(ctx, -12, 11, "#6a5034", "#3a2a1a"));
            ctx.save(); ctx.globalAlpha *= .4; [-3.5, 0, 3.5].forEach(x => curve(ctx, [[x, -12], [x + 1, 0], [x, 11]], .6, "#1a120a")); ctx.restore();
            [-8, 0, 8].forEach(y => limb(ctx, -7.3, y, 7.3, y, 1.8, "#4a4f57"));
            [-8, 0, 8].forEach(y => [-5, 5].forEach(x => circ(ctx, x, y, .7, STEEL[0])));
            path(ctx, pts); ctx.lineWidth = 1.2; ctx.strokeStyle = "#2a2420"; ctx.stroke()
        },
        aegisAurora(ctx, glow, t) {
            const pts = kite(ctx, 7, 22, vgrad(ctx, -10, 12, "#f4f8ff", "#9aa6b8"), "#e8eef8", 1.6);
            ctx.save(); path(ctx, pts); ctx.clip();
            const g = ctx.createLinearGradient(-8, -10, 8, 12), s = (t * .15) % 1;
            ["rgba(120,255,200,0)", "rgba(120,255,200,.45)", "rgba(140,160,255,.45)", "rgba(255,140,220,.35)", "rgba(255,140,220,0)"].forEach((c, i) => g.addColorStop(Math.min(1, Math.max(0, s - .3 + i * .15)), c));
            ctx.fillStyle = g; ctx.fillRect(-9, -11, 18, 24); ctx.restore();
            glint(ctx, -2.5, -5, t, 2.6)
        },
        makoanMirror(ctx, glow, t) {
            circ(ctx, 0, 0, 9, "#4a3a2a");
            [0, 1, 2, 3, 4, 5, 6, 7].forEach(i => { const a = i / 8 * TAU; poly(ctx, [[Math.cos(a) * 8.6, Math.sin(a) * 8.6], [Math.cos(a + .2) * 10.4, Math.sin(a + .2) * 10.4], [Math.cos(a + .4) * 8.6, Math.sin(a + .4) * 8.6]], "#6a5038") });
            circ(ctx, 0, 0, 7, vgrad(ctx, -7, 7, "#3a5a7a", "#121a2a"));
            const f = Math.sin(t * 7) > .6;
            ctx.save(); ctx.globalAlpha *= f ? 1 : .35; ctx.beginPath(); [[-2, -6], [1, -2], [-1, -1], [2, 5]].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.lineWidth = .9; ctx.strokeStyle = "#e8f4ff"; ctx.stroke(); ctx.restore();
            glint(ctx, -3, -3.5, t, 2)
        },
        imperialRefractor(ctx, glow, t) {
            const pts = [[0, -11], [7.5, -6], [7.5, 5], [0, 11], [-7.5, 5], [-7.5, -6]];
            poly(ctx, pts, vgrad(ctx, -11, 11, "rgba(220,235,255,.85)", "rgba(120,140,190,.85)"));
            ctx.save(); ctx.globalAlpha *= .55; [[0, -11, 0, 11], [-7.5, -6, 7.5, 5], [7.5, -6, -7.5, 5]].forEach(([a, b2, c2, d]) => limb(ctx, a, b2, c2, d, .5, "#fff")); ctx.restore();
            const hue = (t * 40) % 360; ctx.save(); ctx.globalAlpha *= .35; poly(ctx, [[0, -11], [7.5, -6], [0, 0]], `hsl(${hue},90%,70%)`); poly(ctx, [[-7.5, 5], [0, 11], [0, 0]], `hsl(${(hue + 160) % 360},90%,70%)`); ctx.restore();
            path(ctx, pts); ctx.lineWidth = 1.2; ctx.strokeStyle = GOLD; ctx.stroke()
        },
        taerkansDetermination(ctx, glow, t) {
            kite(ctx, 6.6, 21, vgrad(ctx, -10, 11, "#3a3a34", "#16161a"), "#6a6a5a", 1.4);
            ell(ctx, 0, -2, 3.2, 3.6, BONE); poly(ctx, [[-1.8, .8], [1.8, .8], [1.4, 3], [-1.4, 3]], "#b5aa8f");
            circ(ctx, -1.2, -2.4, .8, "#0e0a08"); circ(ctx, 1.2, -2.4, .8, "#0e0a08");
            curve(ctx, [[-6.4, -4], [-3, 6], [4, 9]], .8, "#7a7a6a"); curve(ctx, [[6.4, -4], [3, 6], [-4, 9]], .8, "#7a7a6a");
            ctx.save(); ctx.globalAlpha *= .5 + .4 * Math.sin(t * 2); eyes(ctx, [[-1.2, -2.4], [1.2, -2.4]], "#9aff6a", .55); ctx.restore()
        },
        drownedWardensShield(ctx, glow, t) {
            kite(ctx, 7, 22, vgrad(ctx, -10, 12, "#4a7a72", "#1a3432"), "#8ab8a8", 1.4);
            [[-3, 5], [2, 7], [4, -6], [-4, -6]].forEach(([x, y]) => { circ(ctx, x, y, 1.3, "#d8d0c0"); circ(ctx, x, y, .5, "#4a4a40") });
            curve(ctx, [[-5, -9], [-3, 0], [-5, 8]], .9, "#3a6a3a"); curve(ctx, [[5, -2], [6, 4], [3, 10]], .9, "#3a6a3a");
            const sway = Math.sin(t * 2) * 1.5; curve(ctx, [[-2, 11], [-3 + sway, 14], [-1 + sway, 17]], .8, "#3a6a3a");
            ctx.save(); ctx.globalAlpha *= .5 + .3 * Math.sin(t * 1.5); eyes(ctx, [[0, -2]], "#8fe3e8", 1.2); ctx.restore()
        },
        // Quivers (centred on the back, arrows out the top).
        huntmastersQuiver(ctx, glow, t, L) {
            arrowsOut(ctx, "#d8cfbf", "#9a9a9a", ["#e2dccd", "#a8382c", "#e2dccd"]);
            quiverBody(ctx, vgrad(ctx, -11, 11, "#7a5a3a", "#3a2618"), "#c9b48e");
            [-6, -2, 2, 6].forEach(y => poly(ctx, [[3, y - 1], [5.4, y], [3, y + 1]], "#f0ece0"));
            limb(ctx, -4, -11, -6, -15, 1, "#d8cfbf"); limb(ctx, -5, -13, -7.5, -13, .8, "#d8cfbf")
        },
        rotwaterQuiver(ctx, glow, t) {
            arrowsOut(ctx, "#8a8a5a", "#6a8a3a", "#5a7a3a");
            quiverBody(ctx, vgrad(ctx, -11, 11, "#4a5a34", "#1e2616"), "#6a7a4a");
            ctx.save(); ctx.globalAlpha *= .55; ell(ctx, 0, 3, 2.6, 4, "#7ab84a"); ctx.restore();
            drip(ctx, -2, 11, t, "#8ad04a"); drip(ctx, 2, 11, t, "#8ad04a", 1)
        },
        scowlfootsHarpoonQuiver(ctx, glow, t) {
            [-2, 1.5].forEach(x => { limb(ctx, x, -11, x, -18, 1, "#6a5a4a"); poly(ctx, [[x - 1.6, -18], [x + 1.6, -18], [x, -22.5]], STEEL[1]); poly(ctx, [[x - 1.6, -18], [x - 2.8, -16], [x - .6, -17.5]], STEEL[1]) });
            quiverBody(ctx, vgrad(ctx, -11, 11, "#3a4a5a", "#1a222a"), "#c8b890");
            curve(ctx, [[-3.5, -4], [-6, 0], [-3.2, 5]], .9, "#c8b890")
        },
        laaksTallyQuiver(ctx, glow, t) {
            arrowsOut(ctx, "#2a2420", "#1a1a1a", ["#1a1416", "#3a2a2a", "#1a1416"]);
            quiverBody(ctx, vgrad(ctx, -11, 11, "#4a3a2e", "#1e1610"), "#8a7a5a");
            for (let i = 0; i < 5; i++) limb(ctx, -2.2 + i * 1.1, -6, -2.2 + i * 1.1, -2, .4, "#e8dcc0");
            limb(ctx, -2.6, -2.5, 2.6, -5.5, .4, "#e8dcc0");
            for (let i = 0; i < 3; i++) limb(ctx, -1.2 + i * 1.1, 1, -1.2 + i * 1.1, 5, .4, "#e8dcc0")
        },
        // Focus (floats behind the off-hand shoulder).
        crackedChalice(ctx, glow, t) {
            poly(ctx, [[-4.5, -5], [4.5, -5], [3, 0], [-3, 0]], vgrad(ctx, -5, 0, "#d8d0c0", "#8a8270"));
            limb(ctx, 0, 0, 0, 3.5, 1.2, "#8a8270"); ell(ctx, 0, 4, 3, 1, "#8a8270");
            ell(ctx, 0, -5, 4.5, 1.2, "#3a6a3a"); glowBall(ctx, 0, -5.5, 5, "rgba(125,255,154,.5)", "#d8ffe0");
            limb(ctx, 1.5, -5, .5, -2, .5, "#1a1410"); limb(ctx, .5, -2, 1.8, 0, .5, "#1a1410");
            drip(ctx, 1.4, 0, t, "#7dff9a")
        }
    };

    function minion(ctx, type, element, pose) {
        const pal = type === "skeletons" ? { body: "#6a6458", dark: "#3a362e", light: BONE, glow: "#7dff9a" } : type === "mages" ? { body: "#5d4f6e", dark: "#2e2638", light: "#9a8ab8", glow: GLOW[(element || "fire").toLowerCase()] } : { body: "#4e8a5a", dark: "#1e3a24", light: "#9adf9a", glow: "#c6ff7a" };
        FAMILIES[type === "skeletons" ? "skeleton" : type === "mages" ? "caster" : "wraith"].draw(ctx, pal, pose)
    }

    // --- Effects ---
    function aura(ctx, x, y, art, now) {
        // The Shade Covets (Prestige): a Coveted pack burns gold, with motes of gold rising off it.
        if (art.coveted) {
            const r = art.w * 1.4, pulse = .7 + .3 * Math.sin(now / 260), g = ctx.createRadialGradient(x, y - art.h * .4, 0, x, y - art.h * .4, r);
            g.addColorStop(0, `rgba(255,205,90,${.6 * pulse})`); g.addColorStop(.6, `rgba(240,160,40,${.24 * pulse})`); g.addColorStop(1, "rgba(240,160,40,0)");
            ctx.fillStyle = g; ctx.fillRect(x - r, y - art.h * .4 - r, r * 2, r * 2);
            for (let i = 0; i < 9; i++) {
                const t = (now / 1400 + i / 9) % 1, mx = x + Math.sin(i * 2.4 + now / 700) * art.w * .5, my = y - t * art.h * 1.2;
                ctx.fillStyle = `rgba(255,214,110,${(1 - t) * .85})`; ctx.beginPath(); ctx.arc(mx, my, 2 + 1.4 * (1 - t), 0, TAU); ctx.fill()
            }
        }
        const color = art.rarity === "Rare" ? "240,181,58" : "74,125,255", r = art.w * .9, pulse = .55 + .15 * Math.sin(now / 300);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${color},${.45 * pulse})`);
        g.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * .3, 0, 0, TAU); ctx.fill()
    }

    // Laak's Obsession (Prestige): the Hunted boss wears the Tally Sigil, a gold ring scored with ten tallies, crossed in red.
    function huntMark(ctx, x, y, now) {
        const pulse = .8 + .2 * Math.sin(now / 320);
        ctx.save(); ctx.translate(x, y); ctx.globalAlpha = pulse; ctx.lineCap = "butt";
        ctx.shadowColor = "rgba(226,80,92,.7)"; ctx.shadowBlur = 6;
        ctx.strokeStyle = "#e2505c"; ctx.lineWidth = 1.4; ctx.beginPath();
        [[0, -20, 0, -10], [0, 20, 0, 10], [-20, 0, -10, 0], [20, 0, 10, 0]].forEach(([a, b, c, d]) => { ctx.moveTo(a, b); ctx.lineTo(c, d) }); ctx.stroke();
        ctx.shadowColor = "rgba(255,192,97,.6)";
        ctx.rotate(now / 4000);
        ctx.strokeStyle = "#ffcf6b"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.stroke();
        ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, 12.4, 0, TAU); ctx.stroke();
        ctx.shadowBlur = 0; ctx.strokeStyle = "#2a1a08"; ctx.lineWidth = 1.1; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = i * TAU / 10; ctx.moveTo(Math.sin(a) * 11, -Math.cos(a) * 11); ctx.lineTo(Math.sin(a) * 13.8, -Math.cos(a) * 13.8) }
        ctx.stroke(); ctx.rotate(-now / 4000);
        ctx.strokeStyle = "#ffcf6b"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(5, 0); ctx.lineTo(0, 5); ctx.lineTo(-5, 0); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = "#e2505c"; ctx.beginPath(); ctx.arc(0, 0, 1.4, 0, TAU); ctx.fill();
        ctx.restore()
    }

    function stars(ctx, x, y, now) {
        for (let i = 0; i < 3; i++) {
            const a = now / 260 + i * TAU / 3, sx = x + Math.cos(a) * 9, sy = y + Math.sin(a) * 3;
            ctx.save(); ctx.translate(sx, sy); ctx.rotate(a);
            poly(ctx, [[0, -2.6], [.7, -.7], [2.6, 0], [.7, .7], [0, 2.6], [-.7, .7], [-2.6, 0], [-.7, -.7]], "#ffe680");
            ctx.restore()
        }
    }

    // skulls: the charge colour drawn as skulls instead of orbs (a Lich's Power charges).
    function charges(ctx, x, y, now, list, skulls) {
        const orbs = list.flatMap(([color, count]) => Array(count).fill(color));
        orbs.forEach((color, i) => {
            const a = now / 700 + i * TAU / orbs.length;
            ctx.globalAlpha = .65 + .35 * Math.sin(a);
            if (color === skulls) skull(ctx, x + Math.cos(a) * 17, y + Math.sin(a) * 6 - 1.5, 2.8, "#b6f0c8");
            else glowBall(ctx, x + Math.cos(a) * 17, y + Math.sin(a) * 6, 3.4, color)
        });
        ctx.globalAlpha = 1
    }

    function heroAura(ctx, x, ground, now, reduced) {
        const pulse = reduced ? .8 : .7 + .3 * Math.sin(now / 220);
        const glow = (color, r, a) => { const g = ctx.createRadialGradient(x, ground - 34, 2, x, ground - 34, r); g.addColorStop(0, `rgba(${color},${a * pulse})`); g.addColorStop(1, `rgba(${color},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, ground - 34 - r, r * 2, r * 2) };
        if (buffStacks("adrenaline")) glow("220,30,30", 40, .5);
        if (buffStacks("brokenFaith")) glow("160,80,255", 36, .4);
        if (buffStacks("felineGrace")) glow("110,220,130", 34, .35);
        if (buffStacks("bloodImmune")) { ctx.save(); ctx.globalAlpha = .5 * pulse; ctx.strokeStyle = "#ff4a4a"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, ground - 34, 22, 38, 0, 0, TAU); ctx.stroke(); ctx.restore() }
    }

    function levelUp(ctx, x, ground, p) {
        const a = p < .15 ? p / .15 : 1 - (p - .15) / .85;
        const g = ctx.createLinearGradient(0, 0, 0, ground);
        g.addColorStop(0, "rgba(255,220,120,0)");
        g.addColorStop(1, `rgba(255,214,110,${.55 * a})`);
        ctx.fillStyle = g;
        ctx.fillRect(x - 14, 0, 28, ground);
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = "#ffd36e"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x, ground, 18 + p * 40, (18 + p * 40) * .3, 0, 0, TAU); ctx.stroke();
        for (let i = 0; i < 8; i++) circ(ctx, x + Math.sin(i * 2.3) * 12, ground - ((p * 90 + i * 13) % 90), 1.2, "#fff0b0");
        ctx.restore()
    }

    // Projectiles face +x. Each skill that throws one has its own kind (battleground.js BG_SKILL_LOOK).
    function shot(ctx, kind, x, y, angle, color, reduced, t = 0) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
        const tail = (n, gap, r, c1, c2, wave = 1.2) => {
            if (!reduced) for (let i = n; i > 0; i--) { ctx.globalAlpha = .6 - i * .45 / n; glowBall(ctx, -i * gap, Math.sin(t * 40 + i * 1.7) * wave, r * (1 - i / (n + 2)), i > n / 2 ? c2 : c1) }
            ctx.globalAlpha = 1
        };
        if (kind === "heavyArrow") { ctx.scale(1.6, 1.6); if (!reduced) { ctx.globalAlpha = .5; glowBall(ctx, -2, 0, 9, color); ctx.globalAlpha = 1 } }
        if (kind.endsWith("rrow")) {
            if (kind === "boltArrow" && !reduced) { add(ctx); jag(ctx, -14, 0, 9, 0, 5, 5, 1 + Math.floor(t * 22) % 977, 1, "#fff59a"); glowBall(ctx, 6, 0, 7, "#fff59a"); ctx.globalCompositeOperation = "source-over" }
            if (kind === "iceArrow" && !reduced) { add(ctx); glowBall(ctx, 5, 0, 7, "#7cc7ff"); ctx.globalCompositeOperation = "source-over" }
            if (!reduced && /^#[0-9a-f]{6}$/i.test(color)) { ctx.save(); add(ctx); taper(ctx, -30, 0, 6, 0, .4, 3.2, `${color}66`); ctx.restore() }
            limb(ctx, -12, 0, 4, 0, 1.3, "#8a6a44");
            poly(ctx, kind === "iceArrow" ? [[3, -2.6], [11, 0], [3, 2.6]] : [[4, -2], [9, 0], [4, 2]], kind === "iceArrow" ? "#dff4ff" : color === "#ecd9a0" ? "#d6dae2" : color);
            limb(ctx, -12, 0, -15, -2.5, 1, "#e8e0d0"); limb(ctx, -12, 0, -15, 2.5, 1, "#e8e0d0")
        } else if (kind === "spark") {
            add(ctx);
            if (!reduced) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; jag(ctx, 0, 0, Math.cos(a) * 9, Math.sin(a) * 9, 3, 4, 1 + Math.floor(t * 10 + i * 7) % 977, .9, "#eaf6ff") }
            glowBall(ctx, 0, 0, 6, color)
        } else if (kind === "fireball") {
            add(ctx); tail(5, 4, 9, "#ff9a3c", "#c2341a", 1.8);
            glowBall(ctx, 0, 0, 10, "#ff7a2c", "#fff3c0"); glowBall(ctx, 1, 0, 5, "#ffd36e", "#fff")
        } else if (kind === "frostbolt") {
            add(ctx); tail(3, 5, 6, "#bfe9ff", "#3a8cff"); glowBall(ctx, 0, 0, 9, "#7cc7ff");
            ctx.globalCompositeOperation = "source-over";
            poly(ctx, [[-8, 0], [0, -3.6], [8, 0], [0, 3.6]], "#9fdcff"); poly(ctx, [[-8, 0], [0, -3.6], [8, 0]], "#f0faff")
        } else if (kind === "iceSpike") {
            add(ctx); tail(4, 6, 6, "#cfefff", "#3a8cff", .5); glowBall(ctx, 2, 0, 11, "#7cc7ff");
            ctx.globalCompositeOperation = "source-over";
            poly(ctx, [[-16, -3.4], [14, 0], [-16, 3.4], [-12, 0]], "#8fd0f8"); poly(ctx, [[-16, -3.4], [14, 0], [-12, 0]], "#eaf8ff");
            poly(ctx, [[-10, -2], [-4, -6], [-2, -1.5]], "#bfe6ff"); poly(ctx, [[-8, 2], [-1, 6], [0, 1.5]], "#9fdcff")
        } else if (kind === "void") {
            tail(3, 5, 7, "#7a2ad0", "#2a0a40");
            glowBall(ctx, 0, 0, 11, "#9b4dff", "#000");
            ctx.rotate(-angle + t * 9); ctx.strokeStyle = "#d6a8ff"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, 0, 9, 3.5, 0, 0, 4.4); ctx.stroke()
        } else if (kind === "wisp") {
            add(ctx); tail(6, 3.5, 6, "#7dff9a", "#9a5cff", 3.5);
            glowBall(ctx, 0, 0, 8, "#7dff9a", "#f0fff4")
        } else {
            if (!reduced) { ctx.globalAlpha = .35; glowBall(ctx, -9, 0, 4, color); ctx.globalAlpha = .6; glowBall(ctx, -4.5, 0, 5, color); ctx.globalAlpha = 1 }
            glowBall(ctx, 0, 0, 6.5, color)
        }
        ctx.restore()
    }

    // --- Loot on the ground ---
    const CUR = { transmute: "#6f9de0", alteration: "#c4e3ff", binding: "#7fd6b0", chaos: "#e0b84a", scouring: "#9a9aa6", exalted: "#f2e7c4", twisting: "#b583e6", annulment: "#c9d3e0", sacred: "#ffa45c", dominance: "#e2505c", divine: "#ffe14d", mirror: "#9147ff" },
        RARE_MOTES = ["exalted", "twisting", "annulment", "divine", "sacred", "dominance", "mirror"],
        RARITY = { Normal: "#e0dcd6", Magic: "#86b2ff", Rare: "#f0cc65", Unique: "#ef912e" };
    // Grand drops (GRAND_DROPS, js/combat.js): their pillar and label colour, as r, g, b.
    // A Loot Filter drop takes its rarity's colour.
    const GRAND = { chase: [239, 145, 46], legendary: [182, 124, 255], mirror: [145, 71, 255] },
        GRAND_RARITY = { Normal: [224, 220, 214], Magic: [134, 178, 255], Rare: [240, 204, 101], Unique: [239, 145, 46] },
        grandRgb = d => d.grand === "filter" ? GRAND_RARITY[d.item.rarity] || GRAND_RARITY.Normal : GRAND[d.grand],
        GRAND_BRIGHT_MS = 6000; // the pillar burns bright this long after landing, then settles to a third
    const dropColor = d => d.currency ? CUR[d.currency] : d.treasure ? "#f2c14e" : d.map ? (d.map.uniqueMapKey ? RARITY.Unique : d.map.bossKey ? "#e2505c" : RARITY[d.map.rarity] || "#e0dcd6") : RARITY[d.item.rarity] || "#e0dcd6";
    function drop(ctx, d, pos, now, alpha) {
        const color = dropColor(d), age = now - d.born;
        ctx.save();
        ctx.globalAlpha = alpha * pos.alpha;
        if (pos.landed && d.grand) grandPillar(ctx, d, pos, age - 450);
        else if (pos.landed && (d.item?.rarity === "Unique" || d.map?.uniqueMapKey)) {
            const beam = Math.max(.18, 1 - age / 4000);
            const g = ctx.createLinearGradient(0, pos.y - 70, 0, pos.y);
            g.addColorStop(0, "rgba(239,145,46,0)"); g.addColorStop(1, `rgba(239,145,46,${.5 * beam})`);
            ctx.fillStyle = g; ctx.fillRect(pos.x - 4, pos.y - 70, 8, 70)
        }
        if (pos.landed) { ctx.globalAlpha *= .5; ell(ctx, pos.x, pos.y + 1, 7, 2, color); ctx.globalAlpha = alpha * pos.alpha }
        ctx.translate(pos.x, pos.y - 3);
        ctx.rotate((pos.spin || 0) * TAU);
        if (d.currency) { poly(ctx, [[0, -4.5], [3.5, 0], [0, 4.5], [-3.5, 0]], color); poly(ctx, [[0, -4.5], [3.5, 0], [0, 0]], "rgba(255,255,255,.45)") }
        else if (d.treasure) { poly(ctx, [[-5, -4], [5, -4], [5, 3], [-5, 3]], "#6a4a24"); limb(ctx, -5, -1, 5, -1, 1.4, color) }
        else if (d.map) { poly(ctx, [[-5, -3], [5, -3], [5, 3], [-5, 3]], "#d9ccaa"); limb(ctx, -5, -3, -5, 3, 2, color); limb(ctx, 5, -3, 5, 3, 2, color) }
        else { poly(ctx, [[-5, -3.5], [5, -3.5], [5, 3.5], [-5, 3.5]], "#1a1614"); ctx.lineWidth = 1.2; ctx.strokeStyle = color; ctx.strokeRect(-5, -3.5, 10, 7); limb(ctx, -3, 1.5, 3, -1.5, 1, color) }
        ctx.restore()
    }
    // A pillar of light from the top of the stage down onto a grand drop, with a pool of light at its foot.
    function grandPillar(ctx, d, pos, age) {
        const c = grandRgb(d), rgba = a => `rgba(${c},${a})`,
            bright = (age < GRAND_BRIGHT_MS ? 1 : Math.max(.35, 1 - (age - GRAND_BRIGHT_MS) / 2000)) * (setting("reduceMotion") ? 1 : .85 + .15 * Math.sin(age / 260)),
            g = ctx.createLinearGradient(0, 0, 0, pos.y);
        g.addColorStop(0, rgba(0)); g.addColorStop(.6, rgba(.16 * bright)); g.addColorStop(1, rgba(.5 * bright));
        ctx.fillStyle = g; ctx.fillRect(pos.x - 11, 0, 22, pos.y);
        const core = ctx.createLinearGradient(0, 0, 0, pos.y);
        core.addColorStop(0, rgba(0)); core.addColorStop(1, `rgba(255,255,255,${.55 * bright})`);
        ctx.fillStyle = core; ctx.fillRect(pos.x - 1.5, 0, 3, pos.y);
        ctx.save();
        ctx.translate(pos.x, pos.y + 1); ctx.scale(1, .3);
        const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
        pool.addColorStop(0, rgba(.6 * bright)); pool.addColorStop(1, rgba(0));
        ctx.fillStyle = pool; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
        ctx.restore()
    }
    // A grand drop's label: larger, never cut short, with what it is above its name.
    function grandLabel(ctx, d, pos, now, placed, name) {
        const color = `rgb(${grandRgb(d)})`, caption = grandDropLabel(d);
        ctx.font = "7.5px 'IM Fell English SC', Georgia, serif";
        const capW = ctx.measureText(caption).width;
        ctx.font = "12px 'IM Fell English SC', Georgia, serif";
        const w = Math.max(ctx.measureText(name).width, capW, 60) + 16, x = clamp(pos.x - w / 2, 4, bg.w - w - 4);
        let y = Math.max(34, pos.y - 118); // high on the pillar, clear of the hero and the pack
        for (let tries = 0; tries < 8 && placed.some(r => x < r.x + r.w && r.x < x + w && y < r.y + 26 && r.y < y + 26); tries++) y += 28;
        placed.push({ x, y, w, h: 26 });
        ctx.save();
        ctx.globalAlpha = Math.min(1, (now - d.born - 450) / 300);
        ctx.shadowColor = `rgba(${grandRgb(d)},.7)`; ctx.shadowBlur = 10;
        ctx.fillStyle = "rgba(14,11,9,.92)"; ctx.fillRect(x, y, w, 26);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, w, 26);
        ctx.textAlign = "center";
        ctx.fillStyle = "#b6a68c"; ctx.font = "7.5px 'IM Fell English SC', Georgia, serif";
        ctx.fillText(caption, x + w / 2, y + 9.5);
        ctx.fillStyle = color; ctx.font = "12px 'IM Fell English SC', Georgia, serif";
        ctx.fillText(name, x + w / 2, y + 21.5);
        ctx.restore()
    }
    // Labels stack upwards out of each other's way, like a loot filter's.
    function dropLabel(ctx, d, pos, now, placed) {
        const name = d.currency ? (RARE_MOTES.includes(d.currency) ? currencyNames[d.currency] : "") : d.treasure ? treasureDefs[d.treasure].name : d.map ? d.map.name : d.grand || ["Rare", "Unique"].includes(d.item.rarity) ? d.item.name : "";
        if (!name || !pos.landed || d.fadeAt) return;
        if (d.grand) return grandLabel(ctx, d, pos, now, placed, name);
        const color = dropColor(d), text = name.length > 22 ? `${name.slice(0, 21)}…` : name;
        ctx.font = "8px Georgia, serif";
        const w = ctx.measureText(text).width + 6, x = pos.x - w / 2;
        let y = pos.y - 19;
        for (let tries = 0; tries < 8 && placed.some(r => x < r.x + r.w && r.x < x + w && y < r.y + 12 && r.y < y + 12); tries++) y -= 12;
        placed.push({ x, y, w });
        ctx.globalAlpha = Math.min(1, (now - d.born - 450) / 200);
        ctx.fillStyle = "rgba(8,6,8,.85)";
        ctx.fillRect(x, y, w, 11);
        ctx.strokeStyle = color; ctx.lineWidth = .7; ctx.strokeRect(x, y, w, 11);
        ctx.fillStyle = color; ctx.textAlign = "center";
        ctx.fillText(text, pos.x, y + 8.5);
        ctx.globalAlpha = 1
    }

    // Speech bubble, kept inside the stage.
    function bubble(ctx, x, y, text, alpha, stageW) {
        ctx.font = "italic 9.5px Georgia, serif";
        const words = text.split(" "), lines = [];
        let line = "";
        words.forEach(word => { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > 150 && line) { lines.push(line); line = word } else line = next });
        lines.push(line);
        const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 12, h = lines.length * 11 + 7, bx = clamp(x - w / 2, 4, stageW - w - 4), by = y - h;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = "rgba(20,15,20,.92)";
        ctx.strokeStyle = "#7a6470";
        ctx.lineWidth = .8;
        ctx.beginPath(); ctx.roundRect(bx, by, w, h, 4); ctx.fill(); ctx.stroke();
        poly(ctx, [[x - 4, by + h - .5], [x + 4, by + h - .5], [x, by + h + 5]], "rgba(20,15,20,.92)");
        ctx.fillStyle = "#efe6da";
        ctx.textAlign = "left";
        lines.forEach((l, i) => ctx.fillText(l, bx + 6, by + 12 + i * 11));
        ctx.restore()
    }

    // --- Unique map backdrops (map key → painter; replaces the biome's Labyrinth backdrop) ---
    // Each gets the backdrop's seeded rnd and its sky/floor/ridge/haze helpers.
    const spire = (ctx, x, base, wd, tall, color, lean = 0) => poly(ctx, [[x - wd / 2, base], [x + wd / 2, base], [x + wd * .2 + lean, base - tall * .8], [x + lean, base - tall], [x - wd * .2 + lean, base - tall * .8]], color);
    const tomb = (ctx, x, y, wd, tall, color, tilt = 0) => { ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.beginPath(); ctx.moveTo(-wd / 2, 0); ctx.lineTo(-wd / 2, -tall + wd / 2); ctx.arc(0, -tall + wd / 2, wd / 2, Math.PI, 0); ctx.lineTo(wd / 2, 0); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.restore() };
    const bolt = (ctx, x, y, steps, len, color, rnd, width = 1) => { ctx.beginPath(); ctx.moveTo(x, y); for (let i = 0; i < steps; i++) ctx.lineTo(x += (rnd() - .5) * len, y += len * (.5 + rnd() * .5)); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke() };
    const tentacle = (ctx, x, base, tall, curl, wd, color) => {
        ctx.beginPath(); ctx.moveTo(x - wd, base);
        ctx.bezierCurveTo(x - wd, base - tall * .5, x + curl - wd * .3, base - tall * .7, x + curl, base - tall);
        ctx.quadraticCurveTo(x + curl * 1.35, base - tall * 1.05, x + curl * 1.2, base - tall * .9);
        ctx.bezierCurveTo(x + curl * .6 + wd * .3, base - tall * .7, x + wd, base - tall * .5, x + wd, base);
        ctx.closePath(); ctx.fillStyle = color; ctx.fill()
    };
    const MAP_BACKDROPS = {
        // A Tarnoan treasure galleon run aground in a cove at dusk, its hold spilled across the sand.
        tarnansFolly(ctx, w, h, ground, { rnd, sky, floor, ridge }) {
            sky("#140d0a", "#5a3416");
            glowBall(ctx, w * .8, ground - 34, 90, "rgba(240,150,50,.18)", "rgba(255,190,90,.6)");
            ctx.fillStyle = "#1a1612"; ctx.fillRect(0, ground - 38, w, 38);
            for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(255,180,90,${.06 + rnd() * .14})`; ctx.fillRect(w * .45 + rnd() * w * .5, ground - 36 + rnd() * 34, 8 + rnd() * 26, 1) }
            ridge(ground - 26, 26, 24, "#2a1a10");
            glowBall(ctx, w * .17, ground - 8, 50, "rgba(240,170,60,.14)", "rgba(255,200,100,.3)");
            ctx.save(); ctx.translate(w * .17, ground - 2); ctx.rotate(-.12);
            poly(ctx, [[-70, -6], [60, -14], [76, -40], [-82, -30]], "#0d0908"); limb(ctx, -82, -30, 76, -40, 1.2, "rgba(255,170,80,.35)");
            limb(ctx, -20, -30, -26, -128, 3.4, "#0d0908"); limb(ctx, 26, -36, 34, -108, 2.6, "#0d0908");
            limb(ctx, -50, -96, 4, -104, 1.8, "#0d0908"); limb(ctx, 14, -84, 54, -88, 1.6, "#0d0908");
            poly(ctx, [[-24, -122], [-4, -116], [-8, -96], [-26, -104]], "rgba(60,20,14,.9)");
            for (let i = 0; i < 6; i++) limb(ctx, -26, -126, -80 + i * 6, -26, .5, "rgba(13,9,8,.8)");
            ctx.restore();
            floor("#4a3a26", "#1e170f");
            for (let i = 0; i < 70; i++) { const x = rnd() * w, y = ground + 3 + rnd() * (h - ground - 6), r = .6 + rnd() * 1.1; circ(ctx, x, y, r, rnd() < .7 ? "rgba(240,190,80,.55)" : "rgba(255,230,150,.8)") }
            for (let i = 0; i < 4; i++) { const x = w * (.05 + rnd() * .22), y = ground + 8 + rnd() * 20; poly(ctx, [[x - 8, y], [x + 8, y], [x + 7, y - 7], [x - 7, y - 7]], "#2c1c10"); limb(ctx, x - 8, y - 4, x + 8, y - 4, 1, "rgba(240,190,80,.5)") }
            limb(ctx, 0, ground + 1, w, ground + 1, 1, "rgba(255,200,120,.22)")
        },
        // The Eldersquid's drowned grotto: abyssal dark, coiling arms and one vast eye watching from below.
        dwellersDepths(ctx, w, h, ground, { rnd, sky, floor, haze }) {
            sky("#05080a", "#10201f");
            const ex = w * .16, ey = ground - 104;
            glowBall(ctx, ex, ey, 80, "rgba(120,60,200,.16)", "rgba(150,90,230,.3)");
            ell(ctx, ex, ey, 38, 15, "#140a1e"); ell(ctx, ex, ey, 30, 11, "#5a2a8a"); ell(ctx, ex, ey, 5, 11, "#0a0510"); ell(ctx, ex - 9, ey - 4, 4, 2, "rgba(230,200,255,.6)");
            for (let i = 0; i < 9; i++) { const x = w * (i + .3 + rnd() * .4) / 9; tentacle(ctx, x, ground, 60 + rnd() * 90, (rnd() - .5) * 70, 6 + rnd() * 6, i % 2 ? "#0c1817" : "#10211f"); ctx.lineWidth = .8; ctx.strokeStyle = "rgba(110,220,200,.14)"; ctx.stroke() }
            for (let x = 0; x < w; x += 16 + rnd() * 22) poly(ctx, [[x, 0], [x + 8 + rnd() * 10, 0], [x + 5, 14 + rnd() * 40]], "#050807");
            for (let i = 0; i < 26; i++) glowBall(ctx, rnd() * w, rnd() * (ground - 20), 1.5 + rnd() * 3, "rgba(90,230,200,.25)", "rgba(170,255,230,.6)");
            floor("#13201d", "#070b0a");
            for (let i = 0; i < 7; i++) ell(ctx, rnd() * w, ground + 10 + rnd() * 30, 14 + rnd() * 24, 2, "rgba(120,80,200,.18)");
            haze("rgba(60,130,120,.16)")
        },
        // A paradise the Atanhoa forgot: white colonnades gone to ruin under a dying golden sun.
        forgottenParadise(ctx, w, h, ground, { rnd, sky, floor, ridge }) {
            sky("#1a1210", "#6b4a26");
            glowBall(ctx, w * .5, ground - 30, 120, "rgba(255,200,110,.14)", "rgba(255,225,160,.6)");
            ridge(ground - 24, 18, 30, "#2a1d16");
            ctx.fillStyle = "#3a3026"; ctx.fillRect(0, ground - 22, w, 22);
            for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(255,215,140,${.08 + rnd() * .14})`; ctx.fillRect(w * .3 + rnd() * w * .4, ground - 20 + rnd() * 18, 12 + rnd() * 30, 1) }
            // Two standing porticos (pairs of columns under a cracked lintel) among broken stumps.
            const stone = "#2a2119", lit = "rgba(255,210,140,.16)", step = w * .155;
            for (let i = 0; i < 7; i++) {
                const x = w * .04 + i * step, standing = [0, 1, 4, 5].includes(i), tall = standing ? 128 : 40 + rnd() * 50;
                ctx.fillStyle = stone; ctx.fillRect(x, ground - tall, 12, tall); ctx.fillRect(x - 3, ground - 6, 18, 6);
                ctx.fillStyle = lit; ctx.fillRect(x + 9, ground - tall, 3, tall);
                if (standing) { ctx.fillStyle = stone; ctx.fillRect(x - 4, ground - tall - 5, 20, 5) }
                else poly(ctx, [[x, ground - tall], [x + 12, ground - tall + 6], [x + 6, ground - tall - 6]], stone);
                if (i === 0 || i === 4) { poly(ctx, [[x - 6, ground - 133], [x + step + 18, ground - 133], [x + step + 14, ground - 141], [x + step * .55, ground - 143], [x + step * .5, ground - 138], [x - 6, ground - 141]], stone); limb(ctx, x - 6, ground - 133, x + step + 18, ground - 133, .8, lit) }
            }
            for (let i = 0; i < 3; i++) {
                const x = w * (.1 + rnd() * .8), tall = 90 + rnd() * 40, lean = (rnd() - .5) * 40;
                ctx.beginPath(); ctx.moveTo(x, ground); ctx.quadraticCurveTo(x + lean * .3, ground - tall * .5, x + lean, ground - tall); ctx.lineWidth = 3; ctx.strokeStyle = "#0e0a08"; ctx.stroke();
                for (let j = 0; j < 5; j++) { const a = -Math.PI / 2 + (j - 2) * .7; ctx.beginPath(); ctx.moveTo(x + lean, ground - tall); ctx.quadraticCurveTo(x + lean + Math.cos(a) * 18, ground - tall + Math.sin(a) * 12 - 4, x + lean + Math.cos(a) * 26, ground - tall + 14); ctx.lineWidth = 1.4; ctx.stroke() }
            }
            floor("#3a2e22", "#17110c");
            for (let i = 0; i < 24; i++) ell(ctx, rnd() * w, rnd() * ground, 1.4, .7, "rgba(230,120,90,.45)", rnd() * 3);
            for (let i = 0; i < 9; i++) { const x = rnd() * w, y = ground + 6 + rnd() * 30; poly(ctx, [[x, y], [x + 16, y - 2], [x + 18, y + 3], [x + 2, y + 4]], "#2a221a") }
            limb(ctx, 0, ground + 1, w, ground + 1, 1, "rgba(255,220,150,.2)")
        },
        // A windswept bone aerie on the mesas, where something hoards the trinkets of the fallen.
        peregrinesLanding(ctx, w, h, ground, { rnd, sky, floor, ridge }) {
            sky("#12090a", "#5c2818");
            glowBall(ctx, w * .26, ground * .42, 26, "rgba(255,120,60,.2)", "rgba(255,170,110,.55)");
            for (let i = 0; i < 7; i++) { const x = rnd() * w, y = 12 + rnd() * ground * .45, s = 3 + rnd() * 4; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s / 2, y - s * .6, x, y); ctx.quadraticCurveTo(x + s / 2, y - s * .6, x + s, y); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(15,8,8,.85)"; ctx.stroke() }
            ridge(ground - 50, 30, 40, "#2a1410");
            const mesa = (x, wd, tall, color) => poly(ctx, [[x - wd / 2 - 10, ground], [x - wd / 2, ground - tall], [x - wd / 2 + 6, ground - tall - 4], [x + wd / 2 - 4, ground - tall - 3], [x + wd / 2, ground - tall], [x + wd / 2 + 12, ground]], color);
            mesa(w * .12, 70, 120, "#170b09"); mesa(w * .88, 90, 104, "#170b09");
            ctx.save(); ctx.translate(w * .88, ground - 108);
            ell(ctx, 0, -4, 36, 10, "#1e120d");
            for (let i = 0; i < 22; i++) { const a = rnd() * Math.PI, y = -2 - Math.sin(a) * 12; limb(ctx, -38 + rnd() * 40, y, -2 + rnd() * 40, y + (rnd() - .5) * 8, 1.4, rnd() < .5 ? "#3a2a22" : "#6a5a48") }
            circ(ctx, -16, -12, 4, "#bfb39a"); circ(ctx, 12, -13, 3.4, "#a89c84");
            [[-12, -6], [6, -5], [18, -4]].forEach(([x, y]) => circ(ctx, x, y, 1.2, "rgba(255,210,110,.7)"));
            ctx.restore();
            ctx.save(); ctx.translate(w * .12, ground - 124);
            poly(ctx, [[-4, 0], [4, 0], [3, -14], [8, -22], [0, -18], [-8, -22], [-3, -14]], "#0e0706");
            poly(ctx, [[-3, -14], [-30, -30], [-26, -20], [-4, -10]], "#0e0706"); poly(ctx, [[3, -14], [30, -30], [26, -20], [4, -10]], "#0e0706");
            ctx.restore();
            ridge(ground - 14, 14, 20, "#140908");
            floor("#3a2018", "#160b08");
            for (let i = 0; i < 12; i++) { const x = rnd() * w, y = ground + 8 + rnd() * 32; limb(ctx, x, y, x + 6 + rnd() * 10, y + (rnd() - .5) * 4, 1.4, "rgba(200,180,150,.35)") }
            for (let i = 0; i < 18; i++) { const x = rnd() * w, y = ground - 80 + rnd() * 90; limb(ctx, x, y, x + 14 + rnd() * 20, y + 1, .6, "rgba(220,140,90,.18)") }
        },
        // A drowned survey camp: a stilt hut, lanterns and torn charts on poles, lost in green fog.
        cartographersBog(ctx, w, h, ground, { rnd, sky, floor, ridge, haze }) {
            sky("#090d0a", "#26301f");
            glowBall(ctx, w * .5, ground * .22, 22, "rgba(200,210,170,.12)", "rgba(220,230,190,.4)");
            ridge(ground - 30, 18, 26, "#141b12");
            for (let i = 0; i < 5; i++) { const x = rnd() * w, tall = 60 + rnd() * 60; limb(ctx, x, ground, x + (rnd() - .5) * 10, ground - tall, 2.6, "#0e130c"); limb(ctx, x, ground - tall * .6, x + (rnd() - .5) * 40, ground - tall * .8, 1.2, "#0e130c") }
            ctx.save(); ctx.translate(w * .78, ground);
            [-26, -8, 10, 26].forEach(x => limb(ctx, x, 6, x + 1, -40, 2, "#0b0f09"));
            poly(ctx, [[-34, -40], [34, -40], [30, -72], [-30, -72]], "#0d110b");
            poly(ctx, [[-40, -70], [40, -70], [0, -96]], "#0b0f09");
            ctx.fillStyle = "rgba(240,190,90,.65)"; ctx.fillRect(-8, -64, 9, 10); ctx.fillRect(14, -64, 7, 10);
            limb(ctx, 34, -50, 52, -58, 1, "#0b0f09"); glowBall(ctx, 52, -54, 9, "rgba(240,180,80,.35)", "rgba(255,220,140,.9)");
            ctx.restore();
            for (let i = 0; i < 4; i++) {
                const x = w * (.08 + i * .2) + rnd() * 30, tall = 50 + rnd() * 30;
                limb(ctx, x, ground + 4, x, ground - tall, 1.6, "#10150d");
                ctx.save(); ctx.translate(x + 1, ground - tall + 4); ctx.rotate((rnd() - .5) * .3);
                poly(ctx, [[0, 0], [16, -1], [17, 9], [12, 14], [1, 12]], "rgba(150,135,100,.4)");
                limb(ctx, 3, 4, 13, 3, .5, "rgba(60,40,30,.5)"); limb(ctx, 4, 8, 11, 10, .5, "rgba(60,40,30,.5)");
                ctx.restore()
            }
            floor("#1e2618", "#0b0e08");
            for (let i = 0; i < 6; i++) ell(ctx, rnd() * w, ground + 12 + rnd() * 30, 24 + rnd() * 30, 3, "rgba(90,120,100,.2)");
            for (let i = 0; i < 9; i++) glowBall(ctx, rnd() * w, ground - 20 - rnd() * 80, 6, "rgba(140,230,120,.22)", "rgba(200,255,170,.55)");
            for (let i = 0; i < 20; i++) { const x = rnd() * w; limb(ctx, x, ground + 4, x + (rnd() - .5) * 4, ground - 6 - rnd() * 12, .8, "#141c10") }
            haze("rgba(140,170,120,.2)")
        },
        // Azini's dream of a city: towers bent like fingers under a slit-eyed blood moon.
        azinisNightmare(ctx, w, h, ground, { rnd, sky, floor, haze }) {
            sky("#0c0406", "#3e0d10");
            const mx = w * .7, my = ground * .36;
            glowBall(ctx, mx, my, 70, "rgba(200,30,30,.18)", "rgba(230,60,50,.3)");
            circ(ctx, mx, my, 26, "#7a1414"); circ(ctx, mx - 4, my - 3, 24, "#8e1c18");
            ell(ctx, mx, my, 3, 20, "#120304"); ell(ctx, mx, my, 1, 12, "rgba(255,190,120,.6)");
            for (let i = 0; i < 16; i++) {
                const x = rnd() * w, tall = 50 + rnd() * 110, lean = (rnd() - .5) * 50, wd = 10 + rnd() * 14;
                spire(ctx, x, ground, wd, tall, i % 3 ? "#120607" : "#1a0809", lean);
                if (rnd() < .6) { ctx.fillStyle = "rgba(255,90,60,.5)"; ctx.fillRect(x + lean * .4 - 1, ground - tall * .5, 2, 3) }
            }
            for (let i = 0; i < 5; i++) { const x = rnd() * w, y = ground - 60 - rnd() * 60; limb(ctx, x, y, x + (rnd() - .5) * 60, y - 10, 1, "#0c0405") }
            ctx.fillStyle = "#0a0304"; ctx.fillRect(0, ground - 18, w, 18);
            for (let i = 0; i < 7; i++) { const x = rnd() * w; limb(ctx, x, ground, x + (rnd() - .5) * 6, ground - 34 - rnd() * 26, 1.2, "#0a0304"); circ(ctx, x, ground - 40 - rnd() * 10, 2, "#0a0304") }
            floor("#24100f", "#0e0606");
            for (let i = 0; i < 8; i++) ell(ctx, rnd() * w, ground + 10 + rnd() * 30, 10 + rnd() * 18, 2, "rgba(140,20,20,.35)");
            haze("rgba(120,20,25,.25)")
        },
        // The sky torn open into a Havoc vortex, dragging the wastes up into it.
        chaoticMaelstrom(ctx, w, h, ground, { rnd, sky, floor, ridge }) {
            sky("#0c060d", "#3a1830");
            const cx = w * .55, cy = ground * .34;
            for (let r = 140; r > 6; r -= 7) { ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.7, r * .42, -.08, rnd() * TAU, rnd() * TAU + 4); ctx.lineWidth = 2 + rnd() * 3; ctx.strokeStyle = `rgba(${rnd() < .5 ? "170,80,230" : "230,120,60"},${.08 + (1 - r / 140) * .3})`; ctx.stroke() }
            glowBall(ctx, cx, cy, 30, "rgba(200,120,255,.35)", "rgba(240,210,255,.9)");
            ell(ctx, cx, cy, 10, 3, "#0a050c");
            for (let i = 0; i < 4; i++) bolt(ctx, cx + (rnd() - .5) * 160, cy + 6, 6, 14, "rgba(220,170,255,.5)", rnd, 1);
            for (let i = 0; i < 10; i++) { const x = rnd() * w, y = cy + 20 + rnd() * (ground - cy - 70), s = 4 + rnd() * 9; poly(ctx, [[x - s, y], [x + s, y - 1], [x + s * .6, y + s * .7], [x - s * .4, y + s]], "#1c0e14"); limb(ctx, x, y + s, x - (x - cx) * .05, y + s + 6, .6, "rgba(200,140,255,.3)") }
            ridge(ground - 30, 40, 30, "#1a0b12");
            ridge(ground - 12, 16, 18, "#110709");
            floor("#2a141a", "#12080b");
            for (let i = 0; i < 9; i++) { let x = rnd() * w, y = ground + 6 + rnd() * 34; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 4; j++) ctx.lineTo(x += 6 + rnd() * 8, y += (rnd() - .5) * 6); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(190,110,255,.4)"; ctx.stroke() }
            for (let i = 0; i < 30; i++) circ(ctx, rnd() * w, rnd() * ground, .8, rnd() < .5 ? "rgba(210,150,255,.6)" : "rgba(255,160,80,.5)")
        },
        // The lair of something at the top of the food chain: a cave mouth of fangs, bones and watching eyes.
        apexPredatorHideout(ctx, w, h, ground, { rnd, sky, floor }) {
            sky("#0a0706", "#30190f");
            glowBall(ctx, w * .5, ground - 30, 150, "rgba(200,70,30,.14)", "rgba(220,100,40,.24)");
            ctx.fillStyle = "#0a0706"; ctx.fillRect(0, 0, w, 20);
            for (let x = -10; x < w; x += 26 + rnd() * 30) { const long = 30 + rnd() * 50; poly(ctx, [[x, 0], [x + 14 + rnd() * 8, 0], [x + 9, long]], "#0d0908"); poly(ctx, [[x + 3, 0], [x + 8, 0], [x + 8, long * .8]], "rgba(190,140,100,.16)") }
            for (let i = 0; i < 2; i++) {
                const x = i ? w * .82 : w * .14, wd = 60;
                ctx.save(); ctx.translate(x, ground);
                limb(ctx, -wd / 2, -4, wd / 2, -4, 3.4, "#4a3a2a");
                ell(ctx, wd / 2 + 6, -8, 9, 7, "#5a4a38"); circ(ctx, wd / 2 + 9, -9, 2, "#0a0706"); circ(ctx, wd / 2 + 3, -9, 2, "#0a0706");
                for (let r = 0; r < 6; r++) { const o = -wd / 2 + 6 + r * 10; ctx.beginPath(); ctx.moveTo(o, -4); ctx.quadraticCurveTo(o - 4, -40 - r % 2 * 6, o + 6, -60 + r * 2); ctx.lineWidth = 2.6; ctx.strokeStyle = "#4a3a2a"; ctx.stroke() }
                ctx.restore()
            }
            for (let i = 0; i < 4; i++) { const x = w * (.3 + rnd() * .5); limb(ctx, x, 0, x, 30 + rnd() * 30, .8, "#0d0908"); ell(ctx, x, 40 + rnd() * 24, 4, 11, "#2e1a14") }
            for (let i = 0; i < 9; i++) { const x = rnd() * w, y = ground - 60 - rnd() * 60; eyes(ctx, [[x, y], [x + 5, y]], "rgba(255,70,40,.9)", 1) }
            for (let i = 0; i < 3; i++) { const x = w * (.2 + rnd() * .6), y = ground - 30 - rnd() * 40; for (let c = 0; c < 3; c++) limb(ctx, x + c * 5, y, x + c * 5 + 8, y + 22, 1, "rgba(150,40,30,.35)") }
            floor("#33200f", "#0d0907");
            for (let i = 0; i < 26; i++) { const x = rnd() * w, y = ground + 4 + rnd() * 36; rnd() < .3 ? circ(ctx, x, y, 2.4, "rgba(200,185,155,.4)") : limb(ctx, x, y, x + 5 + rnd() * 10, y + (rnd() - .5) * 5, 1.4, "rgba(200,185,155,.3)") }
            for (let i = 0; i < 5; i++) ell(ctx, rnd() * w, ground + 12 + rnd() * 26, 12 + rnd() * 16, 2, "rgba(110,20,15,.4)")
        },
        // Ruins caught in a delirium: pale fog, a city in pieces hanging in the air, mirrors cracked to the sky.
        deliriousRuins(ctx, w, h, ground, { rnd, sky, floor, haze }) {
            sky("#08080a", "#3a3838");
            glowBall(ctx, w * .5, ground * .3, 110, "rgba(225,225,235,.1)", "rgba(240,240,250,.3)");
            for (let i = 0; i < 8; i++) {
                const x = w * (i + .5) / 8 + (rnd() - .5) * 30, tall = 40 + rnd() * 70;
                ctx.fillStyle = "#151416"; ctx.fillRect(x - 14, ground - tall, 28, tall);
                ctx.fillStyle = "#3a3838"; ctx.beginPath(); ctx.arc(x, ground - tall * .45, 8, Math.PI, 0); ctx.lineTo(x + 8, ground); ctx.lineTo(x - 8, ground); ctx.fill();
                poly(ctx, [[x - 14, ground - tall], [x - 4, ground - tall - 6 - rnd() * 8], [x + 6, ground - tall - 2], [x + 14, ground - tall - 8]], "#151416")
            }
            for (let i = 0; i < 12; i++) {
                const x = rnd() * w, y = 14 + rnd() * (ground - 100), s = 5 + rnd() * 12;
                ctx.save(); ctx.translate(x, y); ctx.rotate((rnd() - .5) * 1.4);
                const glass = rnd() < .4; poly(ctx, [[-s, -s * .6], [s * .8, -s * .4], [s, s * .5], [-s * .6, s * .7]], glass ? "rgba(190,195,205,.16)" : "#1d1c1e");
                if (glass) limb(ctx, -s, -s * .6, s * .8, -s * .4, .8, "rgba(240,240,250,.5)");
                ctx.restore()
            }
            for (let i = 0; i < 3; i++) { const x = rnd() * w; bolt(ctx, x, 0, 7, 16, "rgba(235,235,240,.35)", rnd, .8) }
            floor("#1e1c1d", "#0b0a0b");
            for (let i = 0; i < 5; i++) { let x = rnd() * w, y = ground + 6 + rnd() * 34; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 4; j++) ctx.lineTo(x += 6 + rnd() * 8, y += (rnd() - .5) * 6); ctx.lineWidth = .8; ctx.strokeStyle = "rgba(200,40,40,.45)"; ctx.stroke() }
            const g = ctx.createLinearGradient(0, ground - 90, 0, ground + 20); g.addColorStop(0, "rgba(200,200,205,0)"); g.addColorStop(1, "rgba(200,200,205,.2)"); ctx.fillStyle = g; ctx.fillRect(0, ground - 90, w, 110);
            haze("rgba(220,220,225,.12)")
        },
        // A royal necropolis sunk into black water: a crowned mausoleum, leaning headstones and candlelight.
        floodedRoyalCemetery(ctx, w, h, ground, { rnd, sky, floor, ridge, haze }) {
            sky("#07090d", "#1c2630");
            glowBall(ctx, w * .3, ground * .3, 30, "rgba(200,215,230,.16)", "rgba(230,240,250,.65)");
            for (let i = 0; i < 30; i++) circ(ctx, rnd() * w, rnd() * ground * .55, .5, "rgba(220,225,240,.45)");
            ridge(ground - 28, 14, 30, "#0e1318");
            ctx.save(); ctx.translate(w * .85, ground - 4);
            ctx.fillStyle = "#0b0f13"; ctx.fillRect(-36, -70, 72, 70); poly(ctx, [[-42, -70], [42, -70], [0, -96]], "#0b0f13");
            [-28, -12, 12, 28].forEach(x => { ctx.fillStyle = "#141a20"; ctx.fillRect(x - 3, -66, 6, 62) });
            ctx.fillStyle = "#06080a"; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-9, -32); ctx.arc(0, -32, 9, Math.PI, 0); ctx.lineTo(9, 0); ctx.fill();
            poly(ctx, [[-8, -100], [-6, -110], [-3, -104], [0, -112], [3, -104], [6, -110], [8, -100]], "#3a3220");
            glowBall(ctx, 0, -12, 8, "rgba(240,170,80,.3)", "rgba(255,210,140,.8)");
            ctx.restore();
            for (let i = 0; i < 4; i++) { const x = rnd() * w, tall = 80 + rnd() * 40; limb(ctx, x, ground, x + 4, ground - tall, 3, "#0a0e11"); for (let j = 0; j < 7; j++) { const sx = x + 4 + (rnd() - .5) * 30, sy = ground - tall + rnd() * 20; ctx.beginPath(); ctx.moveTo(x + 4, ground - tall); ctx.quadraticCurveTo(sx, sy - 10, sx + (rnd() - .5) * 6, sy + 30 + rnd() * 30); ctx.lineWidth = .8; ctx.strokeStyle = "#0a0e11"; ctx.stroke() } }
            for (let i = 0; i < 14; i++) tomb(ctx, rnd() * w, ground + 2, 8 + rnd() * 7, 12 + rnd() * 14, i % 2 ? "#1c242b" : "#242e36", (rnd() - .5) * .4);
            floor("#141c22", "#06090c");
            for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(190,210,230,${.05 + rnd() * .08})`; ctx.fillRect(rnd() * w, ground + 4 + rnd() * 38, 14 + rnd() * 34, 1) }
            for (let y = ground + 4; y < h - 2; y += 4) { const half = 4 + rnd() * 10; ctx.fillStyle = `rgba(230,240,250,${.22 - (y - ground) / (h - ground) * .16})`; ctx.fillRect(w * .3 - half, y, half * 2, 1) }
            for (let i = 0; i < 5; i++) { const x = rnd() * w, y = ground + 6 + rnd() * 26; limb(ctx, x, y, x, y - 4, 1.6, "#cfc4a8"); glowBall(ctx, x, y - 6, 5, "rgba(255,170,70,.3)", "rgba(255,220,150,.9)") }
            haze("rgba(150,170,190,.16)")
        }
    };

    // --- Backdrops (drawn once per area and size) ---
    // The Labyrinth Sentinel's gate fight: the Labyrinth's outer wall, bleached, scarred and scorched by the Wastes' heat,
    // running off to the left and fading into the haze, its entryway right behind the Sentinel (the pack spot, w/2+50).
    function labyrinthWall(ctx, w, h, ground, rnd) {
        const xn = w + 40, vx = -w * .15, hy = ground - 40, topN = -80, baseN = ground + 2, D = 60;
        const f = x => (xn - x) / (xn - vx), top = x => topN + f(x) * (hy - topN), base = x => baseN + f(x) * (hy - baseN);
        const y = (x, v) => base(x) + v * (top(x) - base(x)), xAt = d => vx + (xn - vx) * D / (D + d);
        const quad = (xa, xb, va, vb) => [[xa, y(xa, va)], [xb, y(xb, va)], [xb, y(xb, vb)], [xa, y(xa, vb)]];
        const xe = w / 2 + 50, ew = 54, x1 = xe - ew, x2 = xe + ew, vTop = v => (base(xe) - (ground - v)) / (base(xe) - top(xe));
        const wall = [[xn, baseN], [xn, topN], [vx, hy]];
        // Masonry: courses and joints converge on the vanishing point, so the stones shrink as the wall runs away.
        poly(ctx, wall, "#3c3732");
        const rows = 11;
        for (let r = 0; r < rows; r++) {
            const va = r / rows, vb = (r + 1) / rows;
            for (let d = r % 2 ? -4 : 0, step; xAt(d) > 0; d += step) {
                step = 7 + rnd() * 3;
                const xa = xAt(Math.max(0, d)), xb = xAt(d + step), shade = 92 + rnd() * 22, s = f((xa + xb) / 2);
                if (xb > xa - .5) continue;
                const pts = quad(xa, xb, va, vb);
                poly(ctx, pts, `rgb(${shade + 6},${shade},${shade - 8})`);
                path(ctx, pts); ctx.lineWidth = Math.max(.5, 2.2 * (1 - s)); ctx.strokeStyle = "#2a2522"; ctx.stroke();
                // Worn grain: dark pits and pale flecks, soot scorches, cracks, and gouged scars on some stones.
                const wide = xa - xb, tall = Math.abs(pts[3][1] - pts[0][1]), n = Math.min(30, wide * tall / 40);
                for (let i = 0; i < n; i++) {
                    const u = rnd(), px = xa - u * wide, py = y(px, va + rnd() * (vb - va));
                    circ(ctx, px, py, .35 + rnd() * .6 * (1 - s), rnd() < .5 ? "rgba(20,18,16,.45)" : "rgba(150,140,125,.25)")
                }
                if (rnd() < .4) { const cx = xa - rnd() * wide; ell(ctx, cx, y(cx, va + rnd() * (vb - va)), wide * (.2 + rnd() * .3), tall * (.25 + rnd() * .3), "rgba(24,16,13,.3)") }
                if (rnd() < .4) { let cx = xa - rnd() * wide, cy = y(cx, va); ctx.beginPath(); ctx.moveTo(cx, cy); for (let j = 0; j < 3; j++) ctx.lineTo(cx += (rnd() - .5) * wide * .3, cy += tall * .3); ctx.lineWidth = .6; ctx.strokeStyle = "rgba(15,13,12,.7)"; ctx.stroke() }
                if (rnd() < .2 && s < .7) for (let i = 0, cx = xa - wide * (.2 + rnd() * .5), cy = y(cx, va + (vb - va) * .2), lean = (rnd() - .5) * wide * .4; i < 3; i++) {
                    limb(ctx, cx + i * 3, cy, cx + i * 3 + lean, cy + tall * .6, 1, "rgba(30,22,18,.75)"); limb(ctx, cx + i * 3 + .8, cy, cx + i * 3 + lean + .8, cy + tall * .6, .5, "rgba(220,212,198,.35)")
                }
            }
        }
        // Soot climbs from the foot of the wall in plumes where the magma's heat has licked it.
        ctx.save(); path(ctx, wall); ctx.clip();
        for (let x = 0; x < xn; x += 6 + rnd() * 14) { const b = base(x), tall = (b - top(x)) * (.25 + rnd() * .45), sg = ctx.createLinearGradient(0, b, 0, b - tall); sg.addColorStop(0, "rgba(22,14,11,.78)"); sg.addColorStop(1, "rgba(22,14,11,0)"); ctx.fillStyle = sg; ell(ctx, x, b, 4 + rnd() * 10 * (1 - f(x) * .6), tall, sg) }
        ctx.restore();
        // The entryway: heavy jambs and a lintel carved with the Atanho's single eye, a dark passage beyond.
        const vt = vTop(150), vl = vTop(168);
        poly(ctx, quad(x2 + 14, x1 - 14, 0, vl), "#24221f");
        poly(ctx, quad(x2, x1, 0, vt), "#060408");
        const g = ctx.createLinearGradient(0, ground - 150, 0, ground); g.addColorStop(0, "rgba(40,20,60,0)"); g.addColorStop(1, "rgba(80,40,120,.35)");
        path(ctx, quad(x2, x1, 0, vt)); ctx.fillStyle = g; ctx.fill();
        for (let i = 1; i < 5; i++) limb(ctx, x1 + 10 + i * 3, base(x1) - i * 7, x2 - 4, base(x2) - i * 7, .8, `rgba(120,80,160,${.22 - i * .04})`);
        poly(ctx, [[x1, y(x1, 0)], [x1 + 9, y(x1, 0) - 4], [x1 + 9, y(x1, vt) + 3], [x1, y(x1, vt)]], "#5a524a");
        for (const [xa, xb] of [[x1, x1 - 14], [x2 + 14, x2]]) {
            poly(ctx, quad(xa, xb, 0, vt), "#9a9184");
            path(ctx, quad(xa, xb, 0, vt)); ctx.lineWidth = 1.2; ctx.strokeStyle = "#2a2522"; ctx.stroke();
            for (let v = .08; v < vt; v += .09) { const m = (xa + xb) / 2; limb(ctx, m - 3, y(m, v), m + 3, y(m, v + .03), .7, "rgba(15,13,12,.6)"); circ(ctx, m, y(m, v + .045), .9, "rgba(15,13,12,.6)") }
            const sg = ctx.createLinearGradient(0, y(xa, 0), 0, y(xa, .35)); sg.addColorStop(0, "rgba(22,14,11,.65)"); sg.addColorStop(1, "rgba(22,14,11,0)");
            path(ctx, quad(xa, xb, 0, .35)); ctx.fillStyle = sg; ctx.fill()
        }
        const lintel = quad(x2 + 18, x1 - 18, vt, vl);
        poly(ctx, lintel, "#a2998b"); path(ctx, lintel); ctx.lineWidth = 1.4; ctx.strokeStyle = "#2a2522"; ctx.stroke();
        const ey = (y(xe, vt) + y(xe, vl)) / 2;
        ell(ctx, xe, ey, 12, 5.5, "#1b1a18"); ell(ctx, xe, ey, 10, 4, "#2a2622"); glowBall(ctx, xe, ey, 6, "rgba(170,90,255,.35)", "rgba(200,150,255,.8)");
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) limb(ctx, xe + s * (16 + i * 9), ey - 3 + i, xe + s * (20 + i * 9), ey + 3 - i, .8, "rgba(15,13,12,.7)");
        for (let i = 0; i < 4; i++) { const x = x1 - 14 + rnd() * (x2 - x1 + 28), t = y(x, vt) - 2; limb(ctx, x, t, x + (rnd() - .5) * 6, t - 6 - rnd() * 6, .9, "rgba(30,22,18,.8)") }
        // Distance: the far wall fades into the Wastes' ash haze; a ruddy glow licks its foot; ash ground runs to its base.
        ctx.save(); path(ctx, wall); ctx.clip();
        const fade = ctx.createLinearGradient(x1 - 20, 0, 0, 0); fade.addColorStop(0, "rgba(58,24,14,0)"); fade.addColorStop(1, "rgba(58,24,14,.72)");
        ctx.fillStyle = fade; ctx.fillRect(0, 0, x1 - 20, h);
        const heat = ctx.createLinearGradient(0, ground - 60, 0, ground); heat.addColorStop(0, "rgba(255,90,30,0)"); heat.addColorStop(1, "rgba(255,90,30,.12)");
        ctx.fillStyle = heat; ctx.fillRect(0, ground - 60, w, 60); ctx.restore();
        poly(ctx, [[vx, hy], [xn, baseN], [xn, ground], [vx, ground]], "#231613");
        for (let i = 0; i < 14; i++) circ(ctx, rnd() * w, rnd() * ground, .8, "rgba(255,150,70,.6)")
    }

    function backdrop(ctx, w, h, ground, area) {
        const mind = area.startsWith("ms:"), lab = area.startsWith("lab:") || mind, gate = area === "gate:labyrinthSentinel", zone = lab ? area.slice(area.indexOf(":") + 1) : gate ? "wastes" : area, rnd = seeded([...area].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) % 2147483646 + 1);
        const sky = (top, bottom) => { const g = ctx.createLinearGradient(0, 0, 0, ground); g.addColorStop(0, top); g.addColorStop(1, bottom); ctx.fillStyle = g; ctx.fillRect(0, 0, w, ground) };
        const floor = (top, bottom) => { const g = ctx.createLinearGradient(0, ground, 0, h); g.addColorStop(0, top); g.addColorStop(1, bottom); ctx.fillStyle = g; ctx.fillRect(0, ground - 1, w, h - ground + 1) };
        const ridge = (y, amp, step, color) => { ctx.beginPath(); ctx.moveTo(0, ground); for (let x = 0; x <= w + step; x += step) ctx.lineTo(x, y - rnd() * amp); ctx.lineTo(w, ground); ctx.closePath(); ctx.fillStyle = color; ctx.fill() };
        const haze = color => { const g = ctx.createLinearGradient(0, ground - 60, 0, ground + 10); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, color); ctx.fillStyle = g; ctx.fillRect(0, ground - 60, w, 70) };
        const unique = area.startsWith("um:") && MAP_BACKDROPS[area.slice(3)];
        if (unique) unique(ctx, w, h, ground, { rnd, sky, floor, ridge, haze });
        else if (zone === "beach") {
            sky("#121c24", "#3b4c52");
            glowBall(ctx, w * .78, ground * .28, 40, "rgba(220,230,220,.18)", "rgba(240,240,225,.7)");
            ctx.fillStyle = "#1b2d38"; ctx.fillRect(0, ground - 46, w, 46);
            for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(170,200,205,${.08 + rnd() * .12})`; ctx.fillRect(rnd() * w, ground - 44 + rnd() * 40, 10 + rnd() * 30, 1) }
            ridge(ground - 30, 22, 26, "#141c20");
            ctx.save(); ctx.translate(w * .12, ground - 4); limb(ctx, 0, 0, 6, -70, 3, "#0f1418"); limb(ctx, -14, -46, 22, -52, 2, "#0f1418"); poly(ctx, [[-20, 0], [30, 0], [24, -12], [-14, -10]], "#0f1418"); ctx.restore();
            floor("#4a463a", "#24221d");
            limb(ctx, 0, ground + 1, w, ground + 1, 1.2, "rgba(220,230,225,.25)")
        } else if (zone === "caves") {
            sky("#0c0a09", "#231c17");
            ridge(ground - 40, 50, 30, "#17120f");
            for (let x = 0; x < w; x += 18 + rnd() * 26) poly(ctx, [[x, 0], [x + 6 + rnd() * 8, 0], [x + 4 + rnd() * 3, 18 + rnd() * 46]], "#0a0807");
            for (let i = 0; i < 9; i++) glowBall(ctx, rnd() * w, ground - 10 - rnd() * 90, 5 + rnd() * 5, "rgba(90,160,220,.25)", "rgba(150,210,255,.6)");
            floor("#2c251f", "#141110")
        } else if (zone === "marsh") {
            sky("#0f1610", "#2e3a28");
            ridge(ground - 24, 14, 22, "#1a2318");
            for (let i = 0; i < 9; i++) {
                const x = rnd() * w, tall = 50 + rnd() * 60;
                limb(ctx, x, ground, x + 3, ground - tall, 3, "#121a10");
                for (let j = 0; j < 3; j++) { const y = ground - tall * (.5 + j * .15); limb(ctx, x + 2, y, x + 2 + (rnd() - .5) * 34, y - 10 - rnd() * 14, 1.4, "#121a10") }
            }
            floor("#2b3322", "#151a10");
            for (let i = 0; i < 5; i++) ell(ctx, rnd() * w, ground + 12 + rnd() * 34, 20 + rnd() * 26, 3 + rnd() * 3, "rgba(80,110,90,.22)");
            for (let i = 0; i < 18; i++) { const x = rnd() * w; limb(ctx, x, ground + 4, x + (rnd() - .5) * 4, ground - 8 - rnd() * 10, .8, "#1e2a18") }
            haze("rgba(120,150,110,.18)")
        } else if (zone === "keep") {
            sky("#0c0e15", "#262b3a");
            for (let i = 0; i < 40; i++) circ(ctx, rnd() * w, rnd() * ground * .5, .5, "rgba(220,225,240,.5)");
            ctx.fillStyle = "#0d0f15"; ctx.fillRect(0, ground - 56, w, 56);
            for (let x = 0; x < w; x += 12) ctx.fillRect(x, ground - 62, 7, 6);
            for (let i = 0; i < 3; i++) {
                const x = w * (.12 + i * .36) + rnd() * 30, top = ground - 100 - rnd() * 40;
                ctx.fillRect(x, top, 26, ground - top);
                for (let c = 0; c < 26; c += 8) ctx.fillRect(x + c - 1, top - 6, 5, 6);
                ctx.fillStyle = "rgba(240,160,70,.55)"; ctx.fillRect(x + 11, top + 18, 3, 6); ctx.fillStyle = "#0d0f15"
            }
            floor("#2a2a31", "#141419");
            for (let y = ground + 10; y < h; y += 12) limb(ctx, 0, y, w, y, .6, "rgba(0,0,0,.35)")
        } else {
            sky("#160908", "#4a1c10");
            glowBall(ctx, w * .5, ground, w * .45, "rgba(255,90,30,.12)", "rgba(255,120,40,.25)");
            ridge(ground - 40, 60, 34, "#170a08");
            ridge(ground - 16, 20, 18, "#0f0605");
            floor("#2c1c17", "#140c0a");
            for (let i = 0; i < 9; i++) { let x = rnd() * w, y = ground + 6 + rnd() * 40; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 4; j++) ctx.lineTo(x += 6 + rnd() * 8, y += (rnd() - .5) * 6); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,110,40,.4)"; ctx.stroke() }
            for (let i = 0; i < 24; i++) circ(ctx, rnd() * w, rnd() * ground, .8, "rgba(255,150,70,.6)")
        }
        if (gate) labyrinthWall(ctx, w, h, ground, rnd);
        if (area === "depths") {
            ctx.fillStyle = "#0b0910"; ctx.fillRect(0, 0, w, ground);
            sky("#0b0910", "#1d1628");
            for (let x = w * .06; x < w; x += w * .22) { ctx.fillStyle = "#08060b"; ctx.fillRect(x, 0, 16, ground); glowBall(ctx, x + 8, ground - 2, 26, "rgba(150,70,255,.3)", "rgba(190,130,255,.6)") }
            floor("#1c1724", "#0c0a10");
            limb(ctx, 0, ground + 14, w, ground + 14, .8, "rgba(170,110,255,.35)")
        }
        if (lab) {
            const g = ctx.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, w * .75);
            g.addColorStop(0, "rgba(90,30,140,0)"); g.addColorStop(1, "rgba(90,30,140,.45)");
            ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 5; i++) { let x = rnd() < .5 ? 0 : w, y = rnd() * h; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 6; j++) ctx.lineTo(x += (x < w / 2 ? 1 : -1) * (8 + rnd() * 14) * (j < 3 ? 1 : .6), y += (rnd() - .5) * 18); ctx.lineWidth = 1.2; ctx.strokeStyle = "rgba(170,90,255,.35)"; ctx.stroke() }
        }
        // Mindscapes: the biome darkened, grown through with violet crystal and wisps of Atan's dead mind.
        if (mind) {
            ctx.fillStyle = "rgba(10,3,20,.42)"; ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 9; i++) {
                let x = rnd() * w, y = ground * (.2 + rnd() * .65);
                ctx.beginPath(); ctx.moveTo(x, y);
                for (let j = 0; j < 7; j++) ctx.quadraticCurveTo(x + 9, y - 10 + rnd() * 20, x += 14 + rnd() * 16, y += (rnd() - .5) * 14);
                ctx.strokeStyle = `rgba(196,150,255,${.12 + rnd() * .14})`; ctx.lineWidth = 1 + rnd() * 1.5; ctx.stroke()
            }
            for (let i = 0; i < 11; i++) {
                const x = rnd() * w, base = ground + 1 + rnd() * 12, tall = 12 + rnd() * 38, lean = (rnd() - .5) * 12, wide = 2.5 + rnd() * 5;
                poly(ctx, [[x - wide, base], [x + lean, base - tall], [x + wide, base]], `rgba(${130 + rnd() * 50 | 0},${60 + rnd() * 30 | 0},${200 + rnd() * 55 | 0},.6)`);
                limb(ctx, x - wide * .3, base, x + lean, base - tall, .7, "rgba(238,214,255,.45)")
            }
            const g = ctx.createRadialGradient(w / 2, ground, 10, w / 2, ground, w * .6);
            g.addColorStop(0, "rgba(150,80,240,.10)"); g.addColorStop(1, "rgba(150,80,240,0)");
            ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
        }
        // Vignette.
        const v = ctx.createRadialGradient(w / 2, h * .55, h * .35, w / 2, h * .55, w * .72);
        v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.55)");
        ctx.fillStyle = v; ctx.fillRect(0, 0, w, h)
    }

    // --- Bosses: one bespoke figure each (name → { h, w, ranged?, draw }). Laak is your Ranger, 1:1. ---
    const BOSSES = {
        "The Drowned Matriarch": { h: 100, w: 46, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1.5), a = swing(p), sway = Math.sin(p.t * 1.6) * 2;
            poly(ctx, [[-8, -62 + b], [10, -62 + b], [22 + sway, 0], [-24 + sway, 0]], "#1f4a52");
            poly(ctx, [[0, -62 + b], [10, -62 + b], [20 + sway, 0], [2 + sway, 0]], "#2e6a70");
            for (let i = 0; i < 5; i++) limb(ctx, -18 + i * 9 + sway, -2, -16 + i * 9 + sway * 1.5, -14 - (i % 2) * 6, 1.4, "#3e7a46");
            poly(ctx, [[-7, -78 + b], [9, -78 + b], [8, -60 + b], [-6, -60 + b]], "#2e6a70");
            circ(ctx, 2, -86 + b, 7.5, "#9ec4c0");
            ctx.beginPath(); ctx.moveTo(-6, -90 + b); ctx.quadraticCurveTo(-14, -70 + b, -10 + sway, -46 + b); ctx.lineTo(-4, -60 + b); ctx.quadraticCurveTo(-5, -80 + b, 1, -92 + b); ctx.closePath(); ctx.fillStyle = "#16343a"; ctx.fill();
            for (let i = 0; i < 4; i++) poly(ctx, [[-5 + i * 3.5, -92 + b], [-3 + i * 3.5, -101 + b - (i % 2) * 3], [-1 + i * 3.5, -92 + b]], "#4a8a52");
            eyes(ctx, [[5, -87 + b]], c.glow, 1.2);
            const hx = 16 + a * 4, hy = -66 + b - a * 8;
            limb2(ctx, 6, -74 + b, 12, -70 + b, hx, hy, 3, "#9ec4c0");
            limb(ctx, hx, hy - 26, hx + 1, hy + 34, 2, "#c9d6d0");
            [-6, 0, 6].forEach(o => limb(ctx, hx, hy - 26, hx + o, hy - 34, 1.6, "#c9d6d0"));
            glowBall(ctx, hx, hy - 30, 5 + a * 7, c.glow)
        } },
        "Gorgath, Tyrant of the Deep": { h: 86, w: 90, draw(ctx, c, p) {
            const a = swing(p), sway = Math.sin(p.t * 1.4) * 4;
            ell(ctx, 0, -3, 40, 8, "#2a2520");
            for (let i = 0; i < 9; i++) {
                const q = i / 8, x = -24 + q * (40 + sway + a * 22), y = -6 - Math.sin(q * 2.6) * (70 - a * 12);
                circ(ctx, x, y, 16 - q * 6, i % 2 ? "#6a5c4c" : "#8a7a64");
                limb(ctx, x - 4, y - (16 - q * 6), x - 6, y - (22 - q * 6), 2.2, "#c8b89a")
            }
            const hx = 16 + sway + a * 22, hy = -6 - Math.sin(2.6) * (70 - a * 12) - 6;
            circ(ctx, hx + 6, hy, 13, "#4a4036");
            ctx.save(); ctx.shadowColor = c.glow; ctx.shadowBlur = 10; circ(ctx, hx + 9, hy, 6 + a * 3, "#2a0808"); ctx.restore();
            for (let i = 0; i < 10; i++) { const ang = i / 10 * TAU; limb(ctx, hx + 9 + Math.cos(ang) * 6, hy + Math.sin(ang) * 6, hx + 9 + Math.cos(ang) * 11, hy + Math.sin(ang) * 11, 1.6, "#e0d4b8") }
        } },
        "The Rot Mother": { h: 70, w: 92, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1.2), a = swing(p), breathe = Math.sin(p.t * 1.8) * 2;
            limb2(ctx, -30, -12, -42, -6, -32, 0, 7, "#2e3a20");
            ell(ctx, -4, -30 + b, 38 + breathe, 28 + breathe - a * 3, "#4e5a2e");
            ell(ctx, 2, -18 + b, 28, 12, "#7a8a4a");
            [[-24, -50], [-12, -56], [-30, -38], [0, -54]].forEach(([x, y], i) => { circ(ctx, x, y + b, 7 - (i % 2), "#8a6a8a"); circ(ctx, x + 1, y + b - 1, 3, c.glow) });
            circ(ctx, 18, -48 + b, 7, "#4e5a2e"); circ(ctx, 30, -44 + b, 6.5, "#4e5a2e");
            eyes(ctx, [[20, -50 + b], [31, -46 + b]], c.glow, 2);
            limb(ctx, 12, -32 + b, 38, -30 + b - a * 6, 2, "#0d0b08");
            if (a > .3) ell(ctx, 34, -28 + b, 6, 4 * a, "#3a1640");
            limb2(ctx, 20, -12, 34, -6, 28, 0, 6, "#4e5a2e")
        } },
        "Vellum, the Hollow King": { h: 104, w: 40, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1.4), a = swing(p);
            poly(ctx, [[-10, -70 + b], [10, -70 + b], [16, 0], [-16, 0]], "#c8bc9c");
            for (let i = 0; i < 5; i++) limb(ctx, -12 + i * 6, -10, -9 + i * 5, -60 + b, .8, "rgba(80,70,50,.5)");
            poly(ctx, [[-12, -72 + b], [12, -72 + b], [9, -60 + b], [-9, -60 + b]], "#8a7a5a");
            ell(ctx, 1, -80 + b, 7, 8.5, "#d8ceb2");
            ell(ctx, 2, -79 + b, 4, 5, "#0a0806");
            eyes(ctx, [[3, -80 + b]], c.glow, 1.3);
            poly(ctx, [[-7, -88 + b], [-6, -98 + b], [-2, -92 + b], [1, -100 + b], [4, -92 + b], [8, -98 + b], [9, -88 + b]], "#d8b44a");
            for (let i = 0; i < 3; i++) { const ang = p.t * 1.2 + i * 2.1, x = Math.cos(ang) * 24, y = -60 + Math.sin(ang * 1.3) * 18 + b; ctx.save(); ctx.translate(x, y); ctx.rotate(ang); poly(ctx, [[-4, -5], [4, -5], [4, 5], [-4, 5]], "#e8dcc0"); ctx.restore() }
            const hx = 16 + a * 5, hy = -58 + b - a * 8;
            limb2(ctx, 8, -68 + b, 13, -62 + b, hx, hy, 2.6, "#c8bc9c");
            limb(ctx, hx, hy + 10, hx + 2, hy - 18, 2, "#d8b44a");
            glowBall(ctx, hx + 2, hy - 20, 6 + a * 6, c.glow);
            if (a > .2) { ctx.beginPath(); ctx.moveTo(hx + 2, hy - 26); for (let i = 1; i < 5; i++) ctx.lineTo(hx + 2 + (Math.random() - .5) * 10, hy - 26 - i * 6); ctx.lineWidth = 1; ctx.strokeStyle = c.glow; ctx.stroke() }
        } },
        Cindermaw: { h: 74, w: 100, draw(ctx, c, p) {
            const b = bob(p, 1), a = swing(p);
            limb2(ctx, -26, -26 + b, -32, -14, -28, 0, 8, "#2a1612"); limb2(ctx, 14, -28 + b, 18, -14, 16, 0, 8, "#2a1612");
            ell(ctx, -8, -36 + b, 32, 18, "#3e211a");
            for (let i = 0; i < 6; i++) limb(ctx, -30 + i * 9, -44 + b, -26 + i * 9, -34 + b, 1.4, c.glow);
            limb2(ctx, -20, -26 + b, -22, -12, -18, 0, 8, "#3e211a"); limb2(ctx, 6, -28 + b, 8, -12, 6, 0, 8, "#3e211a");
            ctx.save(); ctx.translate(22, -44 + b); ctx.rotate(-.1);
            poly(ctx, [[-10, -16], [26, -14 - a * 8], [30, -6 - a * 6], [6, -2], [30, 4 + a * 8], [26, 14 + a * 10], [-10, 12]], "#4e2a20");
            glowBall(ctx, 12, 0, 12 + a * 10, c.glow, "#fff2c0");
            for (let i = 0; i < 5; i++) { poly(ctx, [[2 + i * 5, -4 - a * 3], [4 + i * 5, 2], [6 + i * 5, -4 - a * 3]], "#e8d8b8"); poly(ctx, [[2 + i * 5, 4 + a * 4], [4 + i * 5, -1], [6 + i * 5, 4 + a * 4]], "#e8d8b8") }
            eyes(ctx, [[2, -11], [10, -12]], c.glow, 1.8);
            ctx.restore();
            for (let i = 0; i < 3; i++) poly(ctx, [[-30 + i * 14, -52 + b], [-24 + i * 14, -64 + b], [-20 + i * 14, -50 + b]], "#2a1612")
        } },
        "The Bone Choir": { h: 96, w: 60, ranged: true, draw(ctx, c, p) {
            const a = swing(p);
            const rows = [[6, 0], [5, -15], [4, -29], [3, -42], [2, -54], [1, -66]];
            rows.forEach(([n, y], r) => { for (let i = 0; i < n; i++) {
                const x = (i - (n - 1) / 2) * 12 + Math.sin(p.t * 2 + r + i) * .6, sy = y - 8;
                circ(ctx, x, sy, 6.4, r % 2 ? "#c4b89a" : "#d6caac");
                circ(ctx, x - 2, sy - 1, 1.6, "#120e0c"); circ(ctx, x + 2, sy - 1, 1.6, "#120e0c");
                ell(ctx, x, sy + 3.5, 1.6, .8 + (Math.sin(p.t * 6 + i * 1.7 + r) + 1) * .9 + a, "#120e0c")
            } });
            eyes(ctx, [[-2, -75], [2, -75]], c.glow, 1.2);
            for (let i = 0; i < 4; i++) circ(ctx, (i - 1.5) * 14, -20 - ((p.t * 20 + i * 23) % 70), .9, "rgba(200,230,255,.6)")
        } },
        "The Ashen Seraph": { h: 112, w: 70, ranged: true, draw(ctx, c, p) {
            const b = Math.sin(p.t * 1.6) * 3 - 10, a = swing(p), flap = Math.sin(p.t * 2.2) * .12;
            [-1, 1].forEach(side => { ctx.save(); ctx.translate(-4, -78 + b); ctx.rotate(side < 0 ? -.5 + flap : .4 - flap);
                for (let i = 0; i < 5; i++) poly(ctx, [[0, 0], [-46 + i * 4, -18 + i * 9], [-40 + i * 5, -10 + i * 10]], i % 2 ? "#5a524e" : "#7a706a");
                ctx.restore() });
            poly(ctx, [[-8, -80 + b], [10, -80 + b], [16, -20 + b], [8, -6 + b], [-4, -12 + b], [-14, -20 + b]], "#8a7e76");
            poly(ctx, [[0, -80 + b], [10, -80 + b], [14, -22 + b], [4, -10 + b]], "#a89c92");
            ell(ctx, 2, -89 + b, 6.5, 8, "#d8ccbe");
            limb(ctx, -1, -91 + b, 6, -91 + b, 1.2, "#5a4e46"); limb(ctx, 2, -86 + b, 6, -86 + b, .8, "#5a4e46");
            ctx.save(); ctx.globalAlpha *= .8; ctx.beginPath(); ctx.ellipse(2, -100 + b, 10, 3, 0, 0, TAU); ctx.lineWidth = 2; ctx.strokeStyle = c.glow; ctx.shadowColor = c.glow; ctx.shadowBlur = 8; ctx.stroke(); ctx.restore();
            eyes(ctx, [[5, -90 + b]], c.glow, 1.1);
            const hx = 18 + a * 6, hy = -64 + b - a * 10;
            limb2(ctx, 6, -76 + b, 12, -70 + b, hx, hy, 2.6, "#a89c92");
            glowBall(ctx, hx + 3, hy - 3, 6 + a * 8, c.glow, "#fff2c0");
            for (let i = 0; i < 4; i++) circ(ctx, Math.sin(i * 2.1 + p.t) * 18, b - ((p.t * 26 + i * 25) % 90), 1, "rgba(255,140,60,.7)")
        } },
        "The Stormbound Warden": { h: 108, w: 52, draw(ctx, c, p) {
            const b = bob(p, 1), a = swing(p);
            limb2(ctx, -8, -40 + b, -10, -20, -12, 0, 9, "#2c2f3a"); limb2(ctx, 8, -40 + b, 10, -20, 10, 0, 9, "#3a3e4c");
            poly(ctx, [[-18, -82 + b], [16, -82 + b], [12, -40 + b], [-14, -40 + b]], "#3a3e4c");
            poly(ctx, [[-4, -80 + b], [14, -80 + b], [10, -44 + b], [0, -44 + b]], "#5a6074");
            circ(ctx, -16, -80 + b, 9, "#4a5062"); circ(ctx, 14, -80 + b, 9, "#4a5062");
            poly(ctx, [[-8, -102 + b], [10, -102 + b], [11, -84 + b], [-9, -84 + b]], "#4a5062");
            limb(ctx, -4, -94 + b, 9, -94 + b, 2, "#0a0a10");
            eyes(ctx, [[3, -94 + b], [7, -94 + b]], c.glow, 1);
            // Chains, crackling.
            ctx.beginPath(); ctx.moveTo(-16, -72 + b); for (let i = 1; i <= 6; i++) ctx.lineTo(-16 - i * 3 + Math.sin(p.t * 3 + i) * 2, -72 + b + i * 9); ctx.lineWidth = 2; ctx.setLineDash([3, 2]); ctx.strokeStyle = "#7a8094"; ctx.stroke(); ctx.setLineDash([]);
            if (Math.sin(p.t * 7) > .6) { ctx.beginPath(); ctx.moveTo(-20, -60 + b); for (let i = 1; i < 5; i++) ctx.lineTo(-20 + (Math.random() - .5) * 12, -60 + b + i * 8); ctx.lineWidth = 1; ctx.strokeStyle = c.glow; ctx.stroke() }
            const ang = p.atk < 0 ? -1.3 : p.atk < .4 ? -1.3 - p.atk * 2.5 : -2.3 + (p.atk - .4) * 4.5;
            ctx.save(); ctx.translate(16, -66 + b); ctx.rotate(ang);
            limb(ctx, -14, 0, 40, 0, 3, "#5a4a3a");
            poly(ctx, [[30, -2], [44, -12], [48, -2], [44, 8], [30, 2]], "#c8ccd4");
            ctx.restore();
            limb2(ctx, 12, -76 + b, 18, -70 + b, 16, -66 + b, 6, "#3a3e4c")
        } },
        "Vorr, Eater of Paths": { h: 84, w: 96, draw(ctx, c, p) {
            const a = swing(p), t = p.t;
            for (let i = 0; i < 9; i++) { const ang = Math.PI + i * .5 - .4, len = 34 + Math.sin(t * 2 + i) * 6; ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(Math.cos(ang) * len * .6, -30 + Math.sin(ang) * len * .4 - 10, Math.cos(ang) * len, -6 + Math.sin(t * 3 + i) * 4); ctx.lineWidth = 5 - i * .4; ctx.lineCap = "round"; ctx.strokeStyle = "#2a1638"; ctx.stroke() }
            ell(ctx, 0, -38, 34 + Math.sin(t * 2) * 2, 30, "#2e1840");
            ell(ctx, 4, -44, 24, 18, "#44225e");
            [[-14, -52, 6], [14, -30, 8 + a * 4], [-6, -24, 5], [8, -58, 4]].forEach(([x, y, r]) => { ell(ctx, x, y, r, r * .55, "#0a040e"); for (let k = 0; k < 5; k++) poly(ctx, [[x - r + k * r * .45, y - r * .4], [x - r + .3 * r + k * r * .45, y], [x - r + .6 * r + k * r * .45, y - r * .4]], "#d8c8e8") });
            eyes(ctx, [[-4, -60], [6, -62], [18, -48], [-18, -40]], c.glow, 1.4);
            ctx.save(); ctx.translate(26, -36); ctx.rotate(-.3 + a * .6);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(14, -10 - a * 8, 26 + a * 14, -4); ctx.lineWidth = 6; ctx.strokeStyle = "#3a1c50"; ctx.stroke();
            ctx.restore()
        } },
        "The Labyrinth Heart": { h: 104, w: 70, ranged: true, draw(ctx, c, p) {
            const beat = Math.max(0, Math.sin(p.t * 3.2)) ** 8, pulse = 1 + beat * .08 + swing(p) * .12;
            poly(ctx, [[-32, 0], [32, 0], [28, -10], [-28, -10]], "#2a2630");
            limb(ctx, -26, -10, -24, -100, 5, "#2a2630"); limb(ctx, 26, -10, 24, -100, 5, "#2a2630"); limb(ctx, -28, -98, 28, -98, 5, "#2a2630");
            for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i < 2 ? -24 : 24, -30 - i % 2 * 40); ctx.quadraticCurveTo(i < 2 ? -12 : 12, -50, 0, -54); ctx.lineWidth = 2.5; ctx.strokeStyle = "#5a1e3a"; ctx.stroke() }
            ctx.save(); ctx.translate(0, -54); ctx.scale(pulse, pulse);
            const g = ctx.createRadialGradient(-4, -6, 2, 0, 0, 26); g.addColorStop(0, "#c04a6a"); g.addColorStop(1, "#5a1430"); ctx.fillStyle = g;
            ctx.beginPath(); ctx.moveTo(0, 24); ctx.bezierCurveTo(-30, 4, -24, -24, -6, -20); ctx.quadraticCurveTo(0, -14, 4, -20); ctx.bezierCurveTo(24, -26, 30, 4, 0, 24); ctx.fill();
            limb(ctx, -4, -20, -8, -32, 5, "#7a2440"); limb(ctx, 6, -18, 12, -30, 4, "#7a2440");
            ctx.globalAlpha *= .3 + beat * .6; glowBall(ctx, 0, 0, 30, "rgba(170,90,255,.8)");
            ctx.restore()
        } },
        "The Eldersquid": { h: 106, w: 80, ranged: true, draw(ctx, c, p) {
            const t = p.t, a = swing(p), b = Math.sin(t * 1.4) * 3;
            for (let i = 0; i < 7; i++) { const x0 = -18 + i * 6; ctx.beginPath(); ctx.moveTo(x0, -34 + b); ctx.bezierCurveTo(x0 + Math.sin(t * 2 + i) * 14, -18, x0 - 10 + Math.sin(t * 1.5 + i * 1.3) * 16, -6, x0 + (i - 3) * 8 + Math.sin(t * 2.4 + i) * 6, 0); ctx.lineWidth = 4.5 - Math.abs(i - 3) * .4; ctx.lineCap = "round"; ctx.strokeStyle = i % 2 ? "#4a2a5a" : "#5e3670"; ctx.stroke() }
            ctx.beginPath(); ctx.moveTo(-22, -34 + b); ctx.quadraticCurveTo(-26, -96 + b, 0, -104 + b); ctx.quadraticCurveTo(26, -96 + b, 22, -34 + b); ctx.closePath(); ctx.fillStyle = "#5e3670"; ctx.fill();
            poly(ctx, [[-14, -86 + b], [-10, -100 + b], [-4, -90 + b], [0, -106 + b], [4, -90 + b], [10, -100 + b], [14, -86 + b]], "#c8b89a");
            ell(ctx, 2, -58 + b, 11, 10, "#f0e8d0");
            ctx.save(); ctx.shadowColor = c.glow; ctx.shadowBlur = 8; ell(ctx, 4, -58 + b, 5, 7 - a * 3, c.glow); ctx.restore();
            ell(ctx, 5, -58 + b, 1.5, 5 - a * 2, "#0a040e");
            ctx.save(); ctx.translate(16, -38 + b); ctx.rotate(-.6 + a * 1.2);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(18, -12, 34 + a * 10, 4); ctx.lineWidth = 5; ctx.strokeStyle = "#5e3670"; ctx.stroke();
            ctx.restore()
        } },
        "Arkea, the Architect": { h: 102, w: 40, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1.3), a = swing(p);
            poly(ctx, [[-9, -64 + b], [9, -64 + b], [17, 0], [-17, 0]], "#3a2c22");
            poly(ctx, [[0, -64 + b], [9, -64 + b], [15, 0], [3, 0]], "#5a4430");
            for (let y = -54; y < 0; y += 12) limb(ctx, -12 - y * .06, y + b * .5, 13 + y * .06, y + b * .5, .7, "#c8a058");
            poly(ctx, [[-8, -78 + b], [9, -78 + b], [9, -62 + b], [-8, -62 + b]], "#5a4430");
            circ(ctx, 2, -85 + b, 6.5, "#c9a283");
            ctx.beginPath(); ctx.moveTo(-6, -84 + b); ctx.quadraticCurveTo(-4, -96 + b, 6, -94 + b); ctx.lineTo(-10, -60 + b); ctx.closePath(); ctx.fillStyle = "#2a1c14"; ctx.fill();
            eyes(ctx, [[6, -86 + b]], "#ffd27a", 1);
            ["#ff7a2c", "#7cd0ff", "#fff59a"].forEach((color, i) => { const ang = p.t * 1.4 + i * TAU / 3; glowBall(ctx, Math.cos(ang) * 22, -64 + b + Math.sin(ang) * 8, 5 + a * 3, color) });
            const hx = 15 + a * 4, hy = -62 + b - a * 6;
            limb2(ctx, 7, -74 + b, 12, -68 + b, hx, hy, 2.6, "#5a4430");
            limb(ctx, hx, hy, hx + 8, hy - 14, 1.6, "#d8b44a"); limb(ctx, hx, hy, hx + 12, hy - 6, 1.6, "#d8b44a");
            glowBall(ctx, hx, hy, 4 + a * 6, c.glow)
        } },
        "Qualikan, the Shade": { h: 98, w: 44, ranged: true, draw(ctx, c, p) {
            const b = Math.sin(p.t * 1.7) * 2.5 - 8, a = swing(p), sway = Math.sin(p.t * 2.4) * 2;
            ctx.save(); ctx.globalAlpha *= .9;
            const g = ctx.createLinearGradient(0, -98 + b, 0, b); g.addColorStop(0, "#2a1e36"); g.addColorStop(1, "rgba(20,10,30,0)"); ctx.fillStyle = g;
            ctx.beginPath(); ctx.moveTo(-14, -80 + b); ctx.lineTo(16, -80 + b); ctx.lineTo(18, -20 + b); ctx.lineTo(8 + sway, 0 + b); ctx.lineTo(0, -12 + b); ctx.lineTo(-8 + sway, 2 + b); ctx.lineTo(-18, -18 + b); ctx.closePath(); ctx.fill();
            ctx.restore();
            poly(ctx, [[-10, -94 + b], [12, -94 + b], [16, -86 + b], [-14, -86 + b]], "#1a1222"); poly(ctx, [[-6, -104 + b], [8, -104 + b], [10, -94 + b], [-8, -94 + b]], "#1a1222");
            limb(ctx, -7, -96 + b, 9, -96 + b, 1.2, "#d8b44a");
            ell(ctx, 2, -84 + b, 7, 6, "#0a060e");
            eyes(ctx, [[0, -85 + b], [5, -85 + b]], c.glow, 1.1);
            const hx = 18 + a * 6, hy = -58 + b - a * 6;
            limb2(ctx, 10, -76 + b, 16, -68 + b, hx, hy, 2.2, "#3a2a4a");
            ctx.save(); ctx.shadowColor = "#ffd040"; ctx.shadowBlur = 8; circ(ctx, hx + 3, hy, 4, "#e8c040"); ctx.restore();
            circ(ctx, hx + 3, hy, 2, "#b08a20")
        } },
        "Drinnar, the Warden": { h: 100, w: 48, draw(ctx, c, p) {
            const b = bob(p, 1), a = swing(p);
            limb2(ctx, -7, -38 + b, -9, -18, -10, 0, 8, "#2a3a3a"); limb2(ctx, 7, -38 + b, 9, -18, 9, 0, 8, "#38504e");
            poly(ctx, [[-15, -76 + b], [14, -76 + b], [11, -38 + b], [-12, -38 + b]], "#38504e");
            [[-8, -60], [4, -52], [-2, -68], [8, -44]].forEach(([x, y]) => circ(ctx, x, y + b, 2.2, "#8a9a8a"));
            poly(ctx, [[-7, -96 + b], [9, -96 + b], [10, -78 + b], [-8, -78 + b]], "#2a3a3a");
            limb(ctx, -3, -88 + b, 9, -88 + b, 1.6, "#06080a");
            eyes(ctx, [[4, -88 + b]], "#9ae0d0", 1);
            for (let i = 0; i < 4; i++) limb(ctx, -6 + i * 4, -78 + b, -7 + i * 4, -70 + b + i % 2 * 3, 1.2, "#3a6a4a");
            // Tower shield in front and a hanging lantern.
            poly(ctx, [[8, -74 + b], [24, -74 + b], [24, -24 + b], [8, -24 + b]], "#2a3a3a"); poly(ctx, [[10, -72 + b], [22, -72 + b], [22, -26 + b], [10, -26 + b]], "#4e6662");
            limb(ctx, 16, -70 + b, 16, -28 + b, 1.4, "#8a9a8a");
            const lx = -20 + Math.sin(p.t * 2) * 2 - a * 6, ly = -40 + b;
            limb(ctx, -14, -66 + b, lx, ly - 6, 1, "#6a6a5a");
            glowBall(ctx, lx, ly, 8, "rgba(150,230,210,.7)", "#e8fff8")
        } },
        "Taravan, the Blacksmith": { h: 100, w: 56, draw(ctx, c, p) {
            const b = bob(p, 1.2), a = swing(p);
            poly(ctx, [[-30, 0], [-6, 0], [-10, -8], [-26, -8]], "#2a2622"); poly(ctx, [[-32, -8], [-4, -8], [-2, -16], [-20, -18], [-34, -14]], "#3e3a36");
            limb2(ctx, 0, -40 + b, -2, -20, -2, 0, 9, "#3a2a20"); limb2(ctx, 12, -40 + b, 14, -20, 14, 0, 9, "#4a3628");
            ell(ctx, 6, -60 + b, 18, 24, "#a06848");
            poly(ctx, [[-6, -64 + b], [16, -64 + b], [18, -30 + b], [-6, -30 + b]], "#5a3a24");
            circ(ctx, 12, -88 + b, 8, "#a06848"); poly(ctx, [[8, -84 + b], [20, -84 + b], [17, -76 + b], [10, -78 + b]], "#2a1a12");
            eyes(ctx, [[16, -90 + b]], c.glow, 1);
            const ang = p.atk < 0 ? -1.0 : p.atk < .4 ? -1 - p.atk * 4 : -2.6 + (p.atk - .4) * 5.5;
            ctx.save(); ctx.translate(20, -72 + b); ctx.rotate(ang);
            limb(ctx, 0, 0, 30, 0, 3.4, "#5a3e28"); poly(ctx, [[26, -8], [38, -8], [38, 8], [26, 8]], "#4a4e56"); poly(ctx, [[26, -8], [38, -8], [38, -4], [26, -4]], "#9aa0aa");
            ctx.restore();
            limb2(ctx, 16, -76 + b, 22, -70 + b, 20, -72 + b, 7, "#c07040");
            for (let i = 0; i < 3; i++) circ(ctx, -18 + Math.sin(p.t * 3 + i) * 6, -20 - ((p.t * 30 + i * 20) % 40), 1, "rgba(255,150,60,.8)")
        } },
        "Yartern, the Chemist": { h: 92, w: 44, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1), a = swing(p);
            poly(ctx, [[-14, -62 + b], [8, -66 + b], [14, 0], [-16, 0]], "#3a3422");
            poly(ctx, [[-4, -64 + b], [8, -66 + b], [12, 0], [0, 0]], "#4e4630");
            limb(ctx, -14, -30 + b, 12, -30 + b, 2, "#2a2418");
            [[-12, -26], [-6, -24], [2, -25]].forEach(([x, y], i) => { poly(ctx, [[x, y + b], [x + 4, y + b], [x + 5, y + 7 + b], [x - 1, y + 7 + b]], "rgba(140,230,90,.75)"); limb(ctx, x + 2, y + b, x + 2, y - 3 + b, 1.2, "#8a7a5a") });
            circ(ctx, 4, -76 + b, 9, "#2a2418");
            poly(ctx, [[8, -78 + b], [26, -70 + b], [8, -70 + b]], "#c8b89a");
            circ(ctx, 6, -79 + b, 2.6, "#1a2a1a"); eyes(ctx, [[6, -79 + b]], c.glow, 1.5);
            poly(ctx, [[-8, -84 + b], [14, -84 + b], [10, -92 + b], [-4, -92 + b]], "#1a160e");
            const hx = 18 + a * 6, hy = -52 + b - a * 8;
            limb2(ctx, 6, -64 + b, 12, -58 + b, hx, hy, 2.4, "#3a3422");
            poly(ctx, [[hx - 3, hy - 6], [hx + 3, hy - 6], [hx + 5, hy + 4], [hx - 5, hy + 4]], "rgba(150,240,90,.85)");
            for (let i = 0; i < 4; i++) circ(ctx, hx + Math.sin(p.t * 3 + i) * 4, hy - 8 - ((p.t * 16 + i * 6) % 22), 1.6 - i * .2, "rgba(150,240,90,.45)")
        } },
        "Frasik, the Researcher": { h: 94, w: 44, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1.2), a = swing(p);
            poly(ctx, [[-10, -64 + b], [10, -64 + b], [14, 0], [-14, 0]], "#2a3448");
            poly(ctx, [[0, -64 + b], [10, -64 + b], [12, 0], [2, 0]], "#3a4862");
            poly(ctx, [[-22, -40 + b], [-10, -40 + b], [-10, -10 + b], [-22, -10 + b]], "#6a4a2a");
            for (let y = -36; y < -10; y += 5) limb(ctx, -21, y + b, -11, y + b, .8, "#e8dcc0");
            circ(ctx, 2, -72 + b, 7, "#c9a283");
            poly(ctx, [[-6, -76 + b], [10, -78 + b], [8, -82 + b], [-4, -82 + b]], "#d8d8d8");
            ctx.save(); ctx.shadowColor = c.glow; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(6, -73 + b, 2.4, 0, TAU); ctx.lineWidth = 1; ctx.strokeStyle = c.glow; ctx.stroke(); ctx.restore();
            for (let i = 0; i < 3; i++) { const ang = p.t * 1.6 + i * 2.1, x = Math.cos(ang) * 20 + 4, y = -78 + Math.sin(ang) * 10 + b; poly(ctx, [[x - 3, y - 4], [x + 3, y - 4], [x + 3, y + 4], [x - 3, y + 4]], "#efe6d0") }
            const hx = 16 + a * 4, hy = -50 + b - a * 6;
            limb2(ctx, 8, -62 + b, 13, -56 + b, hx, hy, 2.4, "#3a4862");
            limb(ctx, hx, hy + 22, hx, hy - 20, 1.8, "#8a8a9a");
            glowBall(ctx, hx, hy - 22, 5 + a * 6, c.glow);
            if (a > .2) { ctx.beginPath(); ctx.moveTo(hx, hy - 22); for (let i = 1; i < 4; i++) ctx.lineTo(hx + (Math.random() - .5) * 14, hy - 22 - i * 5); ctx.lineWidth = 1; ctx.strokeStyle = c.glow; ctx.stroke() }
        } },
        "Klantak, the Skinner": { h: 98, w: 48, draw(ctx, c, p) {
            const b = bob(p, 1.2), a = swing(p);
            limb2(ctx, -6, -40 + b, -10, -20, -8, 0, 7, "#3a2a1c"); limb2(ctx, 7, -40 + b, 10, -20, 10, 0, 7, "#4a3424");
            poly(ctx, [[-16, -78 + b], [14, -78 + b], [12, -36 + b], [-14, -36 + b]], "#6a4a30");
            poly(ctx, [[-20, -80 + b], [-4, -82 + b], [-8, -40 + b], [-24, -46 + b]], "#8a7050");
            [[-14, -40], [-6, -38], [2, -40]].forEach(([x, y]) => { limb(ctx, x, y + b, x, y + 8 + b, 1, "#5a4030"); circ(ctx, x, y + 11 + b, 3, "#d6caac") });
            circ(ctx, 4, -88 + b, 8, "#d6caac");
            circ(ctx, 2, -90 + b, 2.2, "#120e0c"); circ(ctx, 8, -90 + b, 2.2, "#120e0c");
            eyes(ctx, [[2, -90 + b], [8, -90 + b]], c.glow, 1);
            poly(ctx, [[-4, -94 + b], [-14, -104 + b], [-6, -92 + b]], "#c8b89a"); poly(ctx, [[10, -95 + b], [18, -106 + b], [12, -92 + b]], "#c8b89a");
            const ang = p.atk < 0 ? -.8 : p.atk < .4 ? -.8 - p.atk * 3.5 : -2.2 + (p.atk - .4) * 4.6;
            ctx.save(); ctx.translate(16, -64 + b); ctx.rotate(ang);
            limb(ctx, 0, 0, 14, 0, 2.6, "#4a3424"); poly(ctx, [[12, -7], [30, -5], [30, 6], [12, 4]], "#b8bcc4"); limb(ctx, 30, 6, 26, 2, 1.4, c.glow);
            ctx.restore()
        } },
        "Ossik, the Shrinemaker": { h: 96, w: 46, ranged: true, draw(ctx, c, p) {
            const b = bob(p, 1), a = swing(p);
            poly(ctx, [[-28, -60 + b], [-8, -60 + b], [-10, -30 + b], [-26, -30 + b]], "#4a3a2a");
            poly(ctx, [[-32, -60 + b], [-4, -60 + b], [-18, -74 + b]], "#6a4a2a");
            glowBall(ctx, -18, -46 + b, 6, c.glow);
            poly(ctx, [[-10, -66 + b], [10, -66 + b], [16, 0], [-14, 0]], "#5a4a3a");
            poly(ctx, [[0, -66 + b], [10, -66 + b], [14, 0], [2, 0]], "#7a6248");
            ctx.beginPath(); ctx.moveTo(-8, -64 + b); ctx.quadraticCurveTo(-8, -86 + b, 4, -88 + b); ctx.quadraticCurveTo(12, -84 + b, 10, -64 + b); ctx.closePath(); ctx.fillStyle = "#7a6248"; ctx.fill();
            ell(ctx, 4, -74 + b, 4.5, 6, "#0a0806");
            eyes(ctx, [[5, -75 + b]], c.glow, 1);
            for (let i = 0; i < 3; i++) { const ang = p.t * 2 + i * 2.1; ctx.save(); ctx.globalAlpha *= .7; ctx.translate(Math.cos(ang) * 24, -40 + Math.sin(ang) * 8 + b); poly(ctx, [[0, -4], [3, 0], [0, 4], [-3, 0]], c.glow); ctx.restore() }
            const hx = 16 + a * 4, hy = -50 + b - a * 6;
            limb2(ctx, 8, -62 + b, 13, -56 + b, hx, hy, 2.4, "#7a6248");
            limb(ctx, hx, hy + 30, hx, hy - 22, 2, "#6a4a2a");
            [-4, 4].forEach(o => circ(ctx, hx + o, hy - 18 + Math.sin(p.t * 5 + o) * 1.5, 2, "#d8b44a"))
        } },
        // Campaign bosses (gateBosses): bigger and gorier than the zone monsters they rule.
        "The Bloated Fisher": { h: 108, w: 78, draw(ctx, c, p) {
            const b = bob(p, 1.4), a = swing(p), breathe = Math.sin(p.t * 1.7) * 1.6, sway = Math.sin(p.t * 1.2),
                SKIN = "#8ea195", DARK = "#44564d", PALE = "#c9d5c6", ROT = "#5a4458", BLOOD = "#5e0f0c", GORE = "#a3241a";
            // A sagging net of the drowned over his back: a skull, a hand and a fish pressing through the ropes.
            ctx.save(); ctx.translate(-24, -78 + b); ctx.rotate(sway * .05);
            ctx.beginPath(); ctx.moveTo(-4, 0); ctx.quadraticCurveTo(-30, 26, -20, 56); ctx.quadraticCurveTo(-4, 66, 12, 52); ctx.quadraticCurveTo(16, 22, 8, 0); ctx.closePath();
            ctx.fillStyle = "#211b16"; ctx.fill(); ctx.save(); ctx.clip();
            circ(ctx, -9, 42, 7.5, BONE); circ(ctx, -11.5, 41, 1.9, "#140e0c"); circ(ctx, -6, 41, 1.9, "#140e0c"); poly(ctx, [[-11, 46], [-6, 46], [-7, 49], [-10, 49]], "#140e0c");
            ell(ctx, 4, 28, 10, 3.8, "#5f7a78", .5); poly(ctx, [[12, 32], [17, 28], [17, 36]], "#4d6664");
            limb2(ctx, -16, 20, -9, 16, -2, 22, 3, "#9c8a7c"); [-1, 1, 3].forEach(o => limb(ctx, -2, 22, 1 + o, 26 + o * .5, 1, "#9c8a7c"));
            ctx.globalAlpha *= .85; ctx.lineWidth = 1.1; ctx.strokeStyle = "#7d6c4c";
            for (let i = -4; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-24 + i * 6, 0); ctx.lineTo(-12 + i * 6, 70); ctx.moveTo(18 - i * 6, 0); ctx.lineTo(6 - i * 6, 70); ctx.stroke() }
            ctx.restore();
            ell(ctx, -6, 60, 7, 2.5, BLOOD); limb(ctx, -6, 61, -6, 63 + (p.t * 9) % 7, 1.4, BLOOD);
            ctx.restore();
            // Stumpy legs in rotten boots.
            limb2(ctx, -12, -30, -15, -15, -13, 0, 12, DARK); limb2(ctx, 11, -30, 14, -15, 13, 0, 12, "#53665c");
            ell(ctx, -12, -2.5, 10, 4, "#1c1814"); ell(ctx, 15, -2.5, 10, 4, "#1c1814");
            limb2(ctx, -10, -82 + b, -24, -72 + b, -22, -80 + b, 7.5, DARK);
            // The belly: drowned, swollen and bruised, split open along a stitched seam.
            ell(ctx, 2, -54 + b, 33 + breathe, 32 + breathe, vgrad(ctx, -86 + b, -22 + b, PALE, DARK));
            ctx.save(); ctx.globalAlpha *= .5; ell(ctx, -15, -62 + b, 9, 6, ROT, .4); ell(ctx, 20, -40 + b, 7, 5, ROT); ell(ctx, -20, -38 + b, 6, 4, ROT); ctx.restore();
            ctx.save(); ctx.globalAlpha *= .35; ctx.lineWidth = .8; ctx.strokeStyle = "#2a2440";
            [[-24, -54, -12, -46, -14, -36], [-8, -76, -2, -66, -12, -60], [22, -66, 14, -58, 24, -50]].forEach(([x1, y1, x2, y2, x3, y3]) => { ctx.beginPath(); ctx.moveTo(x1, y1 + b); ctx.quadraticCurveTo(x2, y2 + b, x3, y3 + b); ctx.stroke() });
            ctx.restore();
            poly(ctx, [[-12, -86 + b], [-6, -86 + b], [-2, -62 + b], [-8, -60 + b]], "#4a3f22"); poly(ctx, [[12, -86 + b], [18, -84 + b], [20, -62 + b], [14, -62 + b]], "#4a3f22");
            ctx.beginPath(); ctx.moveTo(-6, -62 + b); ctx.quadraticCurveTo(14, -58 + b, 27, -40 + b); ctx.quadraticCurveTo(12, -48 + b, -6, -56 + b); ctx.closePath(); ctx.fillStyle = "#3a0806"; ctx.fill();
            ctx.beginPath(); ctx.moveTo(-3, -59 + b); ctx.quadraticCurveTo(13, -54 + b, 24, -42 + b); ctx.lineWidth = 1.6; ctx.strokeStyle = GORE; ctx.stroke();
            for (let i = 0; i < 9; i++) { const x = -3 + i * 5, y = -59 + i * 3 + i * i * .1 + b; limb(ctx, x - 1.5, y - 3, x + 1.5, y + 3, .9, "#20140f") }
            // Guts spill from the bottom of the split and sway; hooks and line still stuck in the gut.
            ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(22, -44 + b); ctx.bezierCurveTo(30 + sway * 2, -34 + b, 18 + sway * 3, -26, 24 + sway * 4, -16); ctx.lineWidth = 4; ctx.strokeStyle = "#a95c64"; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(18, -46 + b); ctx.bezierCurveTo(14 + sway, -34 + b, 26 + sway * 2, -30, 16 + sway * 3, -22); ctx.lineWidth = 3; ctx.strokeStyle = "#7f3640"; ctx.stroke();
            circ(ctx, 24 + sway * 4, -15, 2.4, GORE); limb(ctx, 24 + sway * 4, -13, 24 + sway * 4, -11 + (p.t * 7) % 9, 1.2, BLOOD);
            [[-20, -48], [4, -72], [-6, -32]].forEach(([x, y]) => {
                ctx.save(); ctx.globalAlpha *= .5; limb(ctx, x, y + b - 3, x - 3 + sway, y + b + 9, .5, "#c8c4b4"); ctx.restore();
                ctx.beginPath(); ctx.arc(x, y + b, 3, -Math.PI / 2, Math.PI * .8); ctx.lineWidth = 1.2; ctx.strokeStyle = "#9a8a76"; ctx.stroke(); circ(ctx, x, y + b + 1, 1.3, GORE)
            });
            // Head sunk into the shoulders: hanging jaw, one milky bulging eye, an oilskin sou'wester and weed.
            ell(ctx, 15, -88 + b, 10.5, 9.5, vgrad(ctx, -97 + b, -79 + b, PALE, SKIN));
            poly(ctx, [[15, -84 + b], [26, -83 + b], [23, -72 + b + a * 3], [15, -76 + b]], "#160c0c");
            [[17, -83.5], [20, -83.3], [23, -83]].forEach(([x, y]) => poly(ctx, [[x - .7, y + b], [x + .7, y + b], [x, y + 2.2 + b]], "#b8ae8e"));
            limb(ctx, 22, -74 + b + a * 3, 22, -68 + b + a * 3 + (p.t * 6) % 6, 1.1, BLOOD);
            circ(ctx, 13.5, -89 + b, 3.4, "#e6e0c8"); circ(ctx, 14.4, -89 + b, 1.3, "#4a3a2a");
            eyes(ctx, [[20.5, -90 + b]], c.glow, 1.3);
            ell(ctx, 13, -97 + b, 10, 5, "#6f5f2a"); poly(ctx, [[0, -95 + b], [26, -97 + b], [31, -92 + b], [24, -91 + b], [4, -92 + b], [-6, -84 + b]], "#5d4f22");
            [[-2, -88], [6, -92], [27, -92]].forEach(([x, y], i) => limb(ctx, x, y + b, x + sway * 2 - 1, y + 10 + i * 3 + b, 1.4, "#3d5e36"));
            // Rod arm: a long bent fishing rod, whipped down on the attack; a rusted hook with a lump of meat on the line.
            const ang = p.atk < 0 ? -.9 : p.atk < .4 ? -.9 - p.atk * 2 : -1.7 + (p.atk - .4) * 3.6, bend = p.atk < .4 ? -2 : 6 * Math.sin(Math.PI * Math.min(1, (p.atk - .4) * 2.5));
            ctx.save(); ctx.translate(24, -74 + b); ctx.rotate(ang);
            taper(ctx, 0, 0, 15, 5, 11, 9, SKIN); taper(ctx, 15, 5, 27, 1, 9, 7, PALE);
            ctx.beginPath(); ctx.moveTo(20, 1); ctx.quadraticCurveTo(50, 1 + bend * .3, 78, 6 + bend); ctx.lineWidth = 2.6; ctx.strokeStyle = "#5a3e26"; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(50, 1.5 + bend * .3); ctx.quadraticCurveTo(64, 2 + bend * .6, 78, 6 + bend); ctx.lineWidth = 1.3; ctx.strokeStyle = "#7a5a3a"; ctx.stroke();
            circ(ctx, 29, 1, 5, DARK); circ(ctx, 34, 4, 2.4, "#3a3a3a");
            ctx.restore();
            const tip = { x: 24 + Math.cos(ang) * 78 - Math.sin(ang) * (6 + bend), y: -74 + b + Math.sin(ang) * 78 + Math.cos(ang) * (6 + bend) },
                hx = tip.x + 4 + sway * 3, hy = Math.min(-8, tip.y + 34);
            ctx.save(); ctx.globalAlpha *= .7; limb(ctx, tip.x, tip.y, hx, hy, .6, "#d0ccbc"); ctx.restore();
            ctx.beginPath(); ctx.arc(hx, hy + 4, 3.5, -Math.PI / 2, Math.PI * .8); ctx.lineWidth = 1.4; ctx.strokeStyle = "#8a6a4a"; ctx.stroke();
            ell(ctx, hx + 1, hy + 9, 3.6, 2.8, GORE, .4); limb(ctx, hx + 1, hy + 11, hx + 1, hy + 13 + (p.t * 7) % 6, 1, BLOOD)
        } },
        "Malformed Beastbat": { h: 100, w: 100, draw(ctx, c, p) {
            const a = swing(p), flap = Math.sin(p.t * (p.slow ? 3 : 6.5)), y = -58 + Math.sin(p.t * 3) * 3 - a * 4, x = a * 6,
                FUR = "#3a3038", FUR_L = "#6c5a66", MEM = "#4c3442", MEM_D = "#2a1c26", SKIN = "#8a6a6e", ICE = "#c4e8ff", BLOOD = "#5e0f0c";
            // Wings: bony fingers and a ragged membrane, frost on the edges. The near one is torn, a strut snapped.
            const wing = (dx, lift, torn, fill) => {
                const sx = x + dx, sy = y - 10, tips = torn ? [[sx + 8, sy - 50 - lift * 14], [sx + 26, sy - 42 - lift * 10], [sx + 24, sy - 20 - lift * 4]]
                    : [[sx - 40, sy - 44 - lift * 16], [sx - 56, sy - 16 - lift * 9], [sx - 44, sy + 10 - lift * 4], [sx - 20, sy + 16]];
                ctx.beginPath(); ctx.moveTo(sx, sy);
                tips.forEach(([tx, ty], i) => { if (i) { const [px, py] = tips[i - 1]; ctx.quadraticCurveTo((px + tx) / 2 + (sx - (px + tx) / 2) * .3, (py + ty) / 2 + (sy - (py + ty) / 2) * .3, tx, ty) } else ctx.lineTo(tx, ty) });
                if (torn) { ctx.lineTo(sx + 16, sy - 14); ctx.lineTo(sx + 18, sy - 6); ctx.lineTo(sx + 10, sy - 4) }
                ctx.closePath(); ctx.fillStyle = vgrad(ctx, sy - 50, sy + 16, fill, MEM_D); ctx.fill();
                tips.forEach(([tx, ty]) => { limb(ctx, sx, sy, tx, ty, 2, "#6a5a5e"); ctx.save(); ctx.globalAlpha *= .55; limb(ctx, (sx + tx * 2) / 3, (sy + ty * 2) / 3, tx, ty, 1, ICE); ctx.restore(); poly(ctx, [[tx - 1.5, ty], [tx + 1.5, ty], [tx, ty + 6]], ICE) });
                if (torn) { limb(ctx, sx + 24, sy - 20 - lift * 4, sx + 32, sy - 8, 1.6, "#d8ccb4"); circ(ctx, sx + 32, sy - 8, 1.4, BLOOD) }
            };
            wing(-4, flap, false, MEM);
            // Hind legs dangle under it; one hooked foot, one gnawed bloody stump.
            limb2(ctx, x - 6, y + 12, x - 10, y + 24, x - 6, y + 34, 3, FUR); [-2, 0, 2].forEach(o => taper(ctx, x - 6, y + 34, x - 3 + o * 2, y + 40, 1.4, .3, "#d8ccb4"));
            limb2(ctx, x + 6, y + 12, x + 4, y + 22, x + 8, y + 28, 3, FUR); circ(ctx, x + 8, y + 29, 2.4, "#7a1a14"); limb(ctx, x + 8, y + 31, x + 8, y + 33 + (p.t * 8) % 8, 1, BLOOD);
            // Hunched, matted body with a tumour bulging out of the back.
            ell(ctx, x, y, 17, 21, vgrad(ctx, y - 22, y + 22, FUR_L, FUR));
            for (let i = 0; i < 7; i++) { const tx = x - 14 + i * 4.5, ty = y + 14 + (i % 2) * 3; poly(ctx, [[tx, ty], [tx + 3, ty], [tx + 1.5, ty + 6]], FUR) }
            ctx.save(); ctx.globalAlpha *= .5 + Math.sin(p.t * 2.4) * .2; ctx.shadowColor = "#d04ae0"; ctx.shadowBlur = 5; ctx.lineWidth = .9; ctx.strokeStyle = "#c050e0";
            [[x - 12, y - 6, x - 4, y + 2, x - 8, y + 12], [x + 4, y - 16, x + 8, y - 4, x + 2, y + 6], [x - 4, y - 18, x - 30, y - 30, x - 44, y - 26]].forEach(([x1, y1, x2, y2, x3, y3]) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x2, y2, x3, y3); ctx.stroke() });
            ctx.restore();
            ell(ctx, x - 10, y - 14, 9, 7.5, "#9a6a72"); ell(ctx, x - 12, y - 16, 4, 3, "#c08a90"); ctx.save(); ctx.globalAlpha *= .5; ell(ctx, x - 8, y - 11, 2.4, 1.6, "#5a2030"); ctx.restore();
            wing(2, -flap * .6, true, "#5c4050");
            // Head: lopsided skull, one great ear and one shredded, a cluster of mismatched eyes, a maw that unhinges.
            const hx = x + 20, hy = y - 14, jaw = a * 9;
            ctx.save(); ctx.translate(hx, hy); ctx.scale(1.25, 1.25); ctx.translate(-hx, -hy);
            poly(ctx, [[hx - 6, hy - 6], [hx - 12, hy - 34], [hx + 2, hy - 12]], FUR); poly(ctx, [[hx - 8, hy - 12], [hx - 10, hy - 28], [hx - 1, hy - 14]], SKIN);
            poly(ctx, [[hx + 4, hy - 9], [hx + 10, hy - 24], [hx + 12, hy - 18], [hx + 15, hy - 22], [hx + 13, hy - 8]], FUR);
            ell(ctx, hx + 3, hy, 12, 10.5, vgrad(ctx, hy - 11, hy + 10, FUR_L, FUR));
            poly(ctx, [[hx + 6, hy + 4], [hx + 20, hy + 2], [hx + 18, hy + 10 + jaw], [hx + 6, hy + 10 + jaw * .6]], "#140808");
            for (let i = 0; i < 5; i++) { poly(ctx, [[hx + 7 + i * 2.6, hy + 3.5], [hx + 8.3 + i * 2.6, hy + 3.5], [hx + 7.6 + i * 2.6, hy + 7]], "#ddd2b6"); poly(ctx, [[hx + 7 + i * 2.4, hy + 9.5 + jaw * .8], [hx + 8.3 + i * 2.4, hy + 9.5 + jaw * .8], [hx + 7.6 + i * 2.4, hy + 6 + jaw * .8]], "#ddd2b6") }
            ell(ctx, hx + 14, hy - 1, 5, 3.4, SKIN); circ(ctx, hx + 16.5, hy - 1.5, 1, "#140808"); circ(ctx, hx + 13.5, hy - 1.2, 1, "#140808");
            [[hx + 9, hy - 6, 2.3], [hx + 3, hy - 7, 1.5], [hx + 6, hy - 1.5, 1.2], [hx, hy - 3, 1]].forEach(([ex, ey, r]) => { circ(ctx, ex, ey, r + .9, "#140808"); eyes(ctx, [[ex, ey]], c.glow, r) });
            limb(ctx, hx + 15, hy + 10 + jaw * .8, hx + 15, hy + 14 + jaw + (p.t * 6) % 6, 1.2, BLOOD); limb(ctx, hx + 10, hy + 10 + jaw * .6, hx + 9, hy + 13 + jaw, 1, BLOOD);
            ctx.restore();
            if (a > .2) glowBall(ctx, hx + 22, hy + 6, 4 + a * 9, c.glow)
        } },
        "Grimrot's Gasp": { h: 124, w: 80, ranged: true, draw(ctx, c, p) {
            // Not a hooded wraith: a towering violet spectre with a bone-crowned skull, two pairs of arms and a smoke tail.
            const b = bob(p, 2.6) - 10, a = swing(p), sway = Math.sin(p.t * 1.4) * 3, pulse = Math.sin(p.t * 4) * .5 + .5,
                ECTO = "#6a3a8e", ECTO_D = "#24102e", ECTO_L = "#b48ad8", BONEY = "#d6c8e0", BLOOD = "#4e0c0a";
            const ghost = (fn, alpha = .9) => { ctx.save(); ctx.globalAlpha *= alpha; fn(); ctx.restore() };
            // Violet haze pooled under it.
            ghost(() => ell(ctx, 0, -3, 32, 6, "#3a1a4a"), .5);
            // The tail: a long coil of smoke where legs would be, curling and fraying.
            ghost(() => {
                ctx.beginPath(); ctx.moveTo(-18, -66 + b);
                ctx.bezierCurveTo(-24, -40 + b, -10 + sway, -26, -22 + sway * 2, -14);
                ctx.bezierCurveTo(-30 + sway * 2, -6, -12 + sway, 2, 2 + sway * 2, -8);
                ctx.bezierCurveTo(-4 + sway, -14, 4, -30, 14, -40 + b);
                ctx.quadraticCurveTo(20, -56 + b, 16, -66 + b); ctx.closePath();
                ctx.fillStyle = vgrad(ctx, -70 + b, -2, ECTO, "rgba(36,16,46,.15)"); ctx.fill();
                for (let i = 0; i < 4; i++) { const q = i / 3; limb(ctx, -8 + i * 6 + sway, -30 + q * 6, -14 + i * 7 + sway * 1.8, -10 + q * 4, 1, ECTO_L) }
            }, .85);
            // Torso: spectral flesh around a ribcage and spine, the blight burning in it.
            ctx.beginPath(); ctx.moveTo(-24, -96 + b); ctx.quadraticCurveTo(0, -104 + b, 24, -96 + b); ctx.quadraticCurveTo(18, -76 + b, 12, -62 + b); ctx.lineTo(-14, -62 + b); ctx.quadraticCurveTo(-20, -76 + b, -24, -96 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -104 + b, -60 + b, ECTO, ECTO_D); ctx.fill();
            glowBall(ctx, 0, -80 + b, 9 + pulse * 3, c.glow, "#f4e0ff");
            for (let i = 0; i < 5; i++) { const ry = -94 + i * 6 + b; ctx.beginPath(); ctx.moveTo(-15 + i, ry + 3); ctx.quadraticCurveTo(0, ry - 3, 15 - i, ry + 3); ctx.lineWidth = 1.7; ctx.strokeStyle = BONEY; ctx.stroke() }
            limb(ctx, 0, -100 + b, 0, -60 + b, 2.2, BONEY);
            // Heads of Grimrot's dead hang from chains about its waist, still dripping.
            [[-12, -62, 22], [10, -62, 17]].forEach(([cx, cy, drop], i) => {
                const hx = cx + sway * (i ? -.8 : 1.2), hy = cy + drop + b;
                limb(ctx, cx, cy + b, hx, hy - 5, 1.2, "#5e5a52");
                circ(ctx, hx, hy, 5, i ? "#8a7a68" : "#7a6c5c"); circ(ctx, hx - 1.8, hy - 1, 1.2, "#120c0a"); circ(ctx, hx + 1.8, hy - 1, 1.2, "#120c0a"); limb(ctx, hx - 1.5, hy + 2.5, hx + 1.5, hy + 2.5, .9, "#120c0a");
                limb(ctx, hx, hy + 5, hx, hy + 8 + (p.t * 7 + i * 3) % 7, 1.2, BLOOD)
            });
            // Back pair of arms: long, skeletal, reaching up and out.
            const arm = (sx, sy, ex, ey, hx, hy, w, col, open) => {
                limb2(ctx, sx, sy, ex, ey, hx, hy, w, col);
                [-.6, -.2, .2, .6].forEach(o => { const ang = Math.atan2(hy - ey, hx - ex) + o * open; taper(ctx, hx, hy, hx + Math.cos(ang) * 10, hy + Math.sin(ang) * 10, 1.4, .3, BONEY) })
            };
            ghost(() => { arm(-18, -94 + b, -36, -108 + b + sway, -44, -122 + b + sway * 2, 3, ECTO_L, 1); arm(-16, -78 + b, -36, -72 + b, -42, -58 + b - sway, 3, ECTO_L, 1) }, .75);
            // The skull: crowned in bone, its jaw hanging open far longer than a jaw should.
            const hx = 6, hy = -116 + b, gape = 9 + a * 8 + pulse * 2;
            [[-10, -6, -16, -22], [-4, -9, -6, -27], [3, -10, 5, -28], [10, -8, 16, -22]].forEach(([x1, y1, x2, y2]) => poly(ctx, [[hx + x1 - 2.5, hy + y1], [hx + x1 + 2.5, hy + y1], [hx + x2, hy + y2]], BONEY));
            ell(ctx, hx, hy, 11, 12, vgrad(ctx, hy - 12, hy + 12, "#efe4f2", "#9a86a8"));
            ell(ctx, hx - 4, hy - 1, 3.2, 4, "#0a0610"); ell(ctx, hx + 5, hy - 1, 3.2, 4, "#0a0610");
            eyes(ctx, [[hx - 4, hy - 1], [hx + 5, hy - 1]], c.glow, 1.4);
            poly(ctx, [[hx, hy + 4], [hx - 1.6, hy + 7], [hx + 1.6, hy + 7]], "#0a0610");
            ell(ctx, hx + 1, hy + 9 + gape / 2, 5, gape, "#0a0410");
            [[-3, 8], [0, 8.5], [3, 8.5], [6, 8]].forEach(([tx, ty]) => poly(ctx, [[hx + tx - 1, hy + ty], [hx + tx + 1, hy + ty], [hx + tx, hy + ty + 2.6]], BONEY));
            ctx.lineWidth = 2; ctx.strokeStyle = BONEY; ctx.beginPath(); ctx.moveTo(hx - 5, hy + 7); ctx.lineTo(hx - 4, hy + 10 + gape * 2); ctx.lineTo(hx + 6, hy + 10 + gape * 2); ctx.lineTo(hx + 7, hy + 7); ctx.stroke();
            ghost(() => limb(ctx, hx + 1, hy + 10 + gape * 2, hx + 1 + sway * .4, hy + 20 + gape * 2, 1.6, c.glow), .6);
            if (a > .15) glowBall(ctx, hx + 14, hy + 12, 6 + a * 14, c.glow);
            // Front pair of arms, claws out on the attack.
            arm(14, -94 + b, 26, -84 + b + a * 2, 32 + a * 12, -90 + b - a * 10, 3.2, ECTO_L, .8);
            arm(14, -78 + b, 26, -70 + b, 30 + a * 8, -62 + b - a * 4, 3, ECTO_L, .8);
            // Violet motes rising off it.
            for (let i = 0; i < 9; i++) { const q = (p.t * .4 + i / 6) % 1; ghost(() => circ(ctx, -20 + i * 8 + Math.sin(p.t + i) * 4, -14 - q * 100, 1.6, i % 2 ? c.glow : ECTO_L), .6 * (1 - q)) }
        } },
        "Hank, the Prisoner": { h: 124, w: 92, draw(ctx, c, p) {
            const b = bob(p, 1.1), a = swing(p), breathe = Math.sin(p.t * 1.5) * 1.2,
                SKIN = "#a07a66", SKIN_D = "#5e4236", SKIN_L = "#c99c84", RAG = "#5a4a3a", RAG_D = "#33281f", IRON = "#45464c", IRON_L = "#8a8b94",
                BLOOD = "#5e0f0c", GORE = "#a3241a", ZAP = "#fff59a";
            const chain = (x1, y1, x2, y2, n) => { for (let i = 0; i <= n; i++) { const q = i / n; ell(ctx, x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, 2.6, 1.8, i % 2 ? IRON : IRON_L, Math.atan2(y2 - y1, x2 - x1) + (i % 2) * 1.4) } };
            const scar = (x1, y1, x2, y2) => { limb(ctx, x1, y1 + b, x2, y2 + b, 1.6, "#6a2a24"); const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 4); for (let i = 1; i < n; i++) { const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n + b; limb(ctx, x - 1, y - 2.4, x + 1, y + 2.4, .8, "#1e1410") } };
            // Legs: thick, wrapped in bloody rags, iron shackles and a dragging chain.
            limb2(ctx, -12, -42 + b, -18, -22, -16, 0, 14, SKIN_D); limb2(ctx, 12, -42 + b, 17, -22, 16, 0, 14, SKIN);
            poly(ctx, [[-25, -3], [-6, -3], [-6, 0], [-25, 0]], "#1e1a17"); poly(ctx, [[6, -3], [27, -3], [27, 0], [6, 0]], "#1e1a17");
            [[-17, -12], [16, -12]].forEach(([x, y]) => poly(ctx, [[x - 9, y - 4], [x + 9, y - 4], [x + 9, y + 3], [x - 9, y + 3]], IRON));
            chain(-25, -10, -48, -1, 8);
            // Back arm: muscle, chain wound round the forearm, blood down to the fingers.
            limb2(ctx, -22, -98 + b, -34, -72 + b, -30, -48 + b, 13, SKIN_D);
            chain(-36, -74 + b, -28, -60 + b, 4); ell(ctx, -30, -44 + b, 7, 6.5, SKIN_D); limb(ctx, -30, -40 + b, -30, -34 + b + (p.t * 5) % 8, 1.2, BLOOD);
            // A wide, muscled torso: broad shoulders tapering to the waist.
            ctx.beginPath(); ctx.moveTo(-14, -46 + b); ctx.lineTo(-28, -88 + b); ctx.quadraticCurveTo(-30, -104 + b, -14, -106 + b); ctx.lineTo(18, -106 + b); ctx.quadraticCurveTo(34, -104 + b, 30, -88 + b); ctx.lineTo(16, -46 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -106 + b, -46 + b, SKIN_L, SKIN_D); ctx.fill();
            // Pecs and a split abdomen.
            ctx.save(); ctx.globalAlpha *= .55; ctx.lineWidth = 1.4; ctx.strokeStyle = SKIN_D;
            ctx.beginPath(); ctx.moveTo(-18, -84 + b); ctx.quadraticCurveTo(-8, -78 + b + breathe, 1, -84 + b); ctx.quadraticCurveTo(10, -78 + b + breathe, 22, -84 + b); ctx.stroke();
            [-70, -62, -54].forEach(y => { limb(ctx, -7, y + b, -1, y + b, 1.2, SKIN_D); limb(ctx, 3, y + b, 9, y + b, 1.2, SKIN_D) }); limb(ctx, 1, -80 + b, 1, -50 + b, 1.2, SKIN_D);
            ctx.restore();
            scar(-20, -96, 14, -74); scar(-10, -64, 8, -52); scar(18, -100, 26, -88);
            ell(ctx, -6, -88 + b, 4, 3, GORE); limb(ctx, -6, -85 + b, -7, -74 + b, 1.2, BLOOD);
            // Chains wound across the chest, and blood-soaked rags over one shoulder and the hips.
            chain(-24, -100 + b, 22, -56 + b, 14);
            poly(ctx, [[-30, -104 + b], [-8, -108 + b], [-14, -96 + b], [-24, -78 + b], [-30, -84 + b], [-34, -94 + b]], RAG);
            ell(ctx, -22, -94 + b, 5, 4, GORE, .4); limb(ctx, -26, -82 + b, -27, -74 + b + (p.t * 4) % 6, 1.2, BLOOD);
            poly(ctx, [[-18, -50 + b], [20, -50 + b], [22, -28], [14, -22], [8, -32], [0, -20], [-8, -30], [-16, -22], [-20, -30]], RAG_D);
            ctx.save(); ctx.globalAlpha *= .7; [[-10, -40], [6, -36], [14, -44]].forEach(([x, y]) => ell(ctx, x, y + b, 4, 3, BLOOD)); ctx.restore();
            // The face: flayed half to the bone, one eye gouged, lips torn away from the teeth, a nail through the brow.
            const hx = 22, hy = -114 + b;
            limb(ctx, hx - 8, hy + 8, hx - 2, hy + 10, 8, SKIN_D);
            ctx.save(); ctx.translate(hx, hy + 6); ctx.scale(1.3, 1.3); ctx.translate(-hx, -hy - 6);
            ell(ctx, hx, hy, 9.5, 10.5, vgrad(ctx, hy - 10, hy + 10, SKIN_L, SKIN));
            ctx.beginPath(); ctx.moveTo(hx + 1, hy - 10); ctx.quadraticCurveTo(hx + 12, hy - 6, hx + 10, hy + 4); ctx.quadraticCurveTo(hx + 8, hy + 10, hx + 1, hy + 10); ctx.closePath(); ctx.fillStyle = "#7a1c16"; ctx.fill();
            ctx.save(); ctx.globalAlpha *= .6; [-6, -2, 2].forEach(y => limb(ctx, hx + 3, hy + y, hx + 9, hy + y + 1, .7, "#3a0806")); ctx.restore();
            ell(ctx, hx + 6, hy - 3, 2.6, 2.4, "#d8ccb4"); circ(ctx, hx + 6.5, hy - 3, 1.6, "#120808");
            eyes(ctx, [[hx + 6.5, hy - 3]], c.glow, 1);
            ell(ctx, hx - 2, hy - 3, 2.2, 2, "#2a0806"); limb(ctx, hx - 2, hy - 1, hx - 3, hy + 6, 1.2, BLOOD);
            poly(ctx, [[hx - 2, hy + 3], [hx + 10, hy + 2], [hx + 9, hy + 8 + a * 2], [hx - 1, hy + 8 + a * 2]], "#160808");
            for (let i = 0; i < 9; i++) { poly(ctx, [[hx - 1 + i * 1.8, hy + 2.6], [hx + .3 + i * 1.8, hy + 2.6], [hx - .3 + i * 1.8, hy + 5]], "#d8ccb0"); poly(ctx, [[hx - 1 + i * 1.8, hy + 8 + a * 2], [hx + .3 + i * 1.8, hy + 8 + a * 2], [hx - .3 + i * 1.8, hy + 5.6 + a * 2]], "#c8bc9c") }
            limb(ctx, hx - 6, hy - 9, hx + 4, hy - 7, 1.4, IRON_L); circ(ctx, hx - 6, hy - 9, 1.6, IRON);
            ctx.save(); ctx.globalAlpha *= .8; limb(ctx, hx - 8, hy - 6, hx - 6, hy - 14, 1.6, "#2a1a14"); limb(ctx, hx - 4, hy - 8, hx - 2, hy - 15, 1.4, "#2a1a14"); ctx.restore();
            ctx.restore();
            // Iron collar with a broken chain, crackling with the storm he carries.
            poly(ctx, [[hx - 12, hy + 7], [hx + 6, hy + 9], [hx + 6, hy + 15], [hx - 12, hy + 13]], IRON);
            chain(hx - 12, hy + 12, hx - 26, hy + 30, 5);
            ctx.save(); ctx.shadowColor = ZAP; ctx.shadowBlur = 6; ctx.beginPath(); ctx.moveTo(hx - 12, hy + 12); for (let i = 1; i < 5; i++) ctx.lineTo(hx - 12 - i * 3.5 + (Math.random() - .5) * 5, hy + 12 + i * 4.5 + (Math.random() - .5) * 5); ctx.lineWidth = 1; ctx.strokeStyle = ZAP; ctx.stroke(); ctx.restore();
            // Front arm and a great axe crackling with lightning, raised high and brought down on the attack.
            const ang = p.atk < 0 ? -.55 : p.atk < .4 ? -.55 - p.atk * 3.6 : -1.99 + (p.atk - .4) * 4.6;
            ctx.save(); ctx.translate(20, -98 + b); ctx.rotate(ang);
            taper(ctx, 0, 0, 18, 6, 15, 12, SKIN); taper(ctx, 18, 6, 34, 2, 12, 10, SKIN_L); chain(20, -2, 30, 8, 3);
            ell(ctx, 38, 2, 6.5, 6, SKIN_D);
            limb(ctx, 22, 2, 80, 2, 3.6, "#3a2618");
            ctx.save(); ctx.shadowColor = ZAP; ctx.shadowBlur = 16;
            ctx.beginPath(); ctx.moveTo(66, 0); ctx.lineTo(70, -18); ctx.quadraticCurveTo(84, -16, 88, -4); ctx.quadraticCurveTo(90, 6, 86, 22); ctx.quadraticCurveTo(80, 16, 70, 18); ctx.lineTo(66, 4); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -18, 22, "#5a4038", "#1e1210"); ctx.fill(); ctx.restore();
            ctx.beginPath(); ctx.moveTo(88, -4); ctx.quadraticCurveTo(90, 6, 86, 22); ctx.lineWidth = 2.2; ctx.strokeStyle = "#fffbd8"; ctx.stroke();
            ell(ctx, 84, 8, 3.5, 6, GORE, .2);
            ctx.save(); ctx.shadowColor = ZAP; ctx.shadowBlur = 8; ctx.lineJoin = "round";
            for (let i = 0; i < 4; i++) { let x = 70 + Math.random() * 16, y = -16 + Math.random() * 36; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 4; j++) ctx.lineTo(x += 2 + Math.random() * 5, y += (Math.random() - .5) * 10); ctx.lineWidth = i ? .9 : 1.4; ctx.strokeStyle = i % 2 ? ZAP : "#ffffff"; ctx.stroke() }
            ctx.restore();
            glowBall(ctx, 82, 2, 14 + a * 6, "rgba(255,245,154,.4)", "rgba(255,255,230,.6)");
            ctx.restore()
        } },
        "Labyrinth Sentinel": { h: 136, w: 96, scale: .85, draw(ctx, c, p) {
            // An Atanho made in black stone: one great eye, stone tentacles on its back and a long glaive.
            // Its eye and seams show the element it hits with right now (it turns every few seconds).
            const glow = enemy?.gate === "labyrinthSentinel" ? GLOW[enemy.damageType] || c.glow : c.glow,
                b = bob(p, .8), a = swing(p), pulse = Math.sin(p.t * 3) * .5 + .5,
                STONE = "#2c2a2a", STONE_D = "#151414", STONE_L = "#4c4846", BRASS = "#8a7448", BLOOD = "#5e0f0c", GORE = "#8a1a12";
            const seam = pts => { ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 6; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y + b) : ctx.moveTo(x, y + b)); ctx.lineWidth = 1.2; ctx.strokeStyle = glow; ctx.globalAlpha *= .5 + pulse * .5; ctx.stroke(); ctx.restore() };
            // Stone tentacles fanning from its back, segmented, swaying slowly; one holds a body.
            for (let i = 0; i < 5; i++) {
                let x = -14, y = -108 + b, ang = -2.2 - i * .28;
                for (let s = 0; s < 9; s++) {
                    ang += Math.sin(p.t * 1.1 + i * 1.3 + s * .5) * .07 + (i % 2 ? -.06 : .07);
                    const nx = x + Math.cos(ang) * 7, ny = y + Math.sin(ang) * 7, w = 7 - s * .65;
                    taper(ctx, x, y, nx, ny, w, w - .6, s % 2 ? STONE : STONE_L); x = nx; y = ny
                }
                if (i === 3) { circ(ctx, x, y, 3.2, "#9a8676"); poly(ctx, [[x - 4, y + 2], [x + 4, y + 2], [x + 3, y + 13], [x - 3, y + 13]], "#4a3a2c"); limb(ctx, x - 3, y + 5, x - 7, y + 13, 1.6, "#9a8676"); limb(ctx, x, y + 13, x, y + 18 + (p.t * 5) % 8, 1.1, BLOOD) }
            }
            // Pillar legs.
            limb2(ctx, -12, -48 + b, -18, -24, -16, 0, 13, STONE_D); limb2(ctx, 12, -48 + b, 16, -24, 15, 0, 13, STONE);
            poly(ctx, [[-27, -6], [-5, -6], [-3, 0], [-29, 0]], STONE_D); poly(ctx, [[4, -6], [26, -6], [28, 0], [2, 0]], STONE);
            seam([[-17, -30], [-15, -16]]); seam([[15, -36], [16, -20]]);
            // Back arm, gripping the glaive's haft low.
            limb2(ctx, -18, -100 + b, -24, -78 + b, -6, -66 + b, 10, STONE_D);
            // Tall torso, carved with Atanho rings, a brass band at the waist.
            ctx.beginPath(); ctx.moveTo(-14, -48 + b); ctx.lineTo(-24, -98 + b); ctx.quadraticCurveTo(-22, -112 + b, -8, -114 + b); ctx.lineTo(10, -114 + b); ctx.quadraticCurveTo(26, -112 + b, 24, -96 + b); ctx.lineTo(14, -48 + b); ctx.closePath();
            ctx.fillStyle = vgrad(ctx, -114 + b, -48 + b, STONE_L, STONE_D); ctx.fill();
            poly(ctx, [[-16, -56 + b], [16, -56 + b], [15, -50 + b], [-15, -50 + b]], BRASS);
            ctx.lineWidth = 1.4; ctx.strokeStyle = BRASS; ctx.beginPath(); ctx.arc(0, -84 + b, 11, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, -84 + b, 6 + pulse, 0, Math.PI * 2); ctx.fillStyle = glow; ctx.globalAlpha *= .8; ctx.fill(); ctx.globalAlpha /= .8;
            seam([[-20, -100], [-12, -94], [-14, -86]]); seam([[16, -70], [10, -64], [11, -56]]); seam([[-8, -70], [-14, -62]]);
            // The head: a smooth stone dome with a single great eye and a brass ring like a crown.
            ell(ctx, 4, -126 + b, 13, 14, vgrad(ctx, -140 + b, -112 + b, STONE_L, STONE));
            ctx.lineWidth = 2; ctx.strokeStyle = BRASS; ctx.beginPath(); ctx.ellipse(4, -134 + b, 12, 3.5, 0, Math.PI, 0); ctx.stroke();
            [-6, 0, 6, 12].forEach(x => poly(ctx, [[x - 1.5, -136 + b], [x + 1.5, -136 + b], [x, -142 + b]], BRASS));
            ell(ctx, 8, -125 + b, 7, 7.5, "#0a0808");
            ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 14; circ(ctx, 9, -125 + b, 4.4 + pulse, glow); ctx.restore(); circ(ctx, 10, -126 + b, 1.6, "#fff8e0");
            // Front arm and the glaive: held high, then swung down in a long arc on the attack.
            const ang = p.atk < 0 ? -.75 : p.atk < .4 ? -.75 - p.atk * 2.6 : -1.79 + (p.atk - .4) * 3.6;
            ctx.save(); ctx.translate(18, -100 + b); ctx.rotate(ang);
            taper(ctx, 0, 0, 16, 2, 11, 9, STONE); taper(ctx, 16, 2, 28, 0, 9, 8, STONE_L); circ(ctx, 30, 0, 5, STONE_D);
            limb(ctx, -10, 0, 82, 0, 3.2, "#1c1a1a"); [20, 50].forEach(x => limb(ctx, x, 0, x + 4, 0, 4.2, BRASS));
            ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 10;
            poly(ctx, [[78, -3], [106, -10], [120, -2], [106, 2], [98, 12], [82, 5]], "#3a3634"); ctx.restore();
            limb(ctx, 84, -4, 118, -2, 1.4, glow);
            ell(ctx, 102, 4, 5, 3, GORE, .2); limb(ctx, 98, 7, 98, 12 + (p.t * 6) % 6, 1.2, BLOOD);
            poly(ctx, [[80, 3], [86, 14], [88, 3]], "#3a3634");
            ctx.restore();
            if (a > .7) glowBall(ctx, 70, -6, 8 + a * 12, glow)
        } },
        "Laak, the Sleepless": { h: 64, w: 26, scale: 1.35, ranged: true, draw(ctx, c, p) {
            hero(ctx, { cls: "ranger", weapon: "Bow", off: "Quiver", style: "bow", atk: p.atk, t: p.t })
        } },
        // Eriadre, Master of the Depths: an undead queen, her beauty kept by the corruption that killed her. Floats; Atan's crown.
        "Eriadre, Master of the Depths": { h: 124, w: 54, ranged: true, draw(ctx, c, p) {
        const P = { skin: "#c6b6d8", skinLit: "#ddd0ea", skinDark: "#9580ad", hair: "#cbb8e0", hairLit: "#e6dcf2", hairShade: "#8f74ad",
            gown: "#3a1f4e", gownLit: "#55306e", gownDeep: "#24122f", trim: "#a98f5c", trimDark: "#6e5a36", vein: "#d48cff", eye: "#e6a8ff" };
        const curve = (ctx, pts, fill) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) { const q = pts[i]; q.length === 4 ? ctx.quadraticCurveTo(q[0], q[1], q[2], q[3]) : ctx.lineTo(q[0], q[1]) } ctx.closePath(); ctx.fillStyle = fill; ctx.fill() };

            const t = p.t, f = Math.sin(t * 1.1) * 2 - 6, a = swing(p), s = Math.sin(t * 1.4) * 1.6, s2 = Math.sin(t * 1.4 + 1) * 1.6;
            // Violet haze about her.
            const halo = ctx.createRadialGradient(2, -66 + f, 4, 2, -66 + f, 52);
            halo.addColorStop(0, "rgba(170,90,220,.18)"); halo.addColorStop(1, "rgba(170,90,220,0)");
            ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(2, -66 + f, 52, 0, TAU); ctx.fill();
            // Hair: long, dark, lifting behind her as if in still water.
            curve(ctx, [[-2, -104 + f], [-16 + s, -100 + f, -20 + s * 1.5, -82 + f], [-24 + s * 2, -66 + f, -18 + s * 2, -50 + f], [-12 + s, -60 + f], [-10, -78 + f, -6, -90 + f], [-1, -96 + f]], P.hair);
            curve(ctx, [[-3, -102 + f], [-12 + s, -96 + f, -14 + s * 1.4, -80 + f], [-12 + s * 1.2, -70 + f], [-8, -84 + f, -2, -94 + f]], P.hairLit);
            ctx.save(); ctx.globalAlpha *= .7; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-6 - i * 2.5, -92 + f); ctx.quadraticCurveTo(-14 - i * 2 + s, -78 + f, -16 - i * 1.5 + s * 1.8, -56 + f + i * 2); ctx.lineWidth = .5; ctx.strokeStyle = P.hairShade; ctx.stroke() } ctx.restore();
            // Skirt: fitted at the waist, flaring, then dissolving into violet mist.
            const sk = ctx.createLinearGradient(0, -62 + f, 0, -2);
            sk.addColorStop(0, P.gown); sk.addColorStop(.55, "rgba(70,36,96,.8)"); sk.addColorStop(1, "rgba(120,60,170,0)");
            curve(ctx, [[-6, -62 + f], [-14, -40 + f, -24 + s, -6], [-14 + s2, -12], [-8 + s, -2], [-2 + s2, -11], [4 + s, -1], [9 + s2, -10], [15 + s, -2], [20 + s2, -9], [26 + s, -5], [16, -38 + f, 8, -62 + f]], sk);
            const sk2 = ctx.createLinearGradient(0, -62 + f, 0, -4);
            sk2.addColorStop(0, P.gownLit); sk2.addColorStop(1, "rgba(150,80,200,0)");
            curve(ctx, [[2, -62 + f], [10, -38 + f, 22 + s2, -8], [15 + s, -2], [9 + s2, -10], [6, -36 + f, 1, -60 + f]], sk2);
            // Folds.
            ctx.save(); ctx.globalAlpha *= .5;
            [[-2, -58, -10 + s, -10], [3, -58, 4 + s2, -8], [6, -58, 16 + s, -8]].forEach(([x1, y1, x2, y2]) => { ctx.beginPath(); ctx.moveTo(x1, y1 + f); ctx.quadraticCurveTo((x1 + x2) / 2 - 2, (y1 + y2) / 2 + f, x2, y2); ctx.lineWidth = .7; ctx.strokeStyle = P.gownDeep; ctx.stroke() });
            ctx.restore();
            // Mist motes rising off the hem.
            for (let i = 0; i < 8; i++) { const k = (t * .3 + i / 8) % 1; ctx.save(); ctx.globalAlpha *= .4 * (1 - k); circ(ctx, -18 + i * 5.5 + Math.sin(t * 1.3 + i) * 2.5, -4 - k * 26, .5 + (1 - k) * .4, i % 2 ? "#c890ff" : "#9a70c8"); ctx.restore() }
            // Bodice: narrow waist, gold-trimmed, a deep neckline.
            curve(ctx, [[-7, -84 + f], [9, -84 + f], [8, -74 + f, 7, -62 + f], [-5, -62 + f], [-7, -74 + f, -7, -84 + f]], P.gown);
            curve(ctx, [[2, -84 + f], [9, -84 + f], [8, -74 + f, 7, -62 + f], [2, -62 + f]], P.gownLit);
            limb(ctx, -5.5, -62 + f, 7, -62 + f, 1.1, P.trim);
            curve(ctx, [[0, -84 + f], [6, -84 + f], [4, -78 + f]], P.skin);
            // Neck, with corruption veins climbing it.
            poly(ctx, [[0, -90 + f], [5, -90 + f], [5.5, -84 + f], [-.5, -84 + f]], P.skinDark);
            ctx.save(); ctx.shadowColor = P.vein; ctx.shadowBlur = 4; ctx.strokeStyle = P.vein; ctx.lineWidth = .5;
            ctx.beginPath(); ctx.moveTo(3, -79 + f); ctx.lineTo(2, -84 + f); ctx.lineTo(3.4, -88 + f); ctx.lineTo(2.2, -91 + f); ctx.moveTo(2, -84 + f); ctx.lineTo(.6, -87 + f); ctx.stroke(); ctx.restore();
            // Face in profile: brow, nose, lips, chin; drawn, not skeletal.
            curve(ctx, [[-4, -100 + f], [0, -104 + f, 5, -102 + f], [8, -99 + f, 8.6, -96.5 + f], [10, -94.2 + f], [8.6, -93.4 + f], [9.2, -91.8 + f], [8.4, -90.8 + f], [8.8, -89.6 + f], [7.2, -88 + f, 4, -88.6 + f], [0, -89 + f, -3, -93 + f]], P.skin);
            curve(ctx, [[3, -101 + f], [6.5, -100 + f, 8, -97 + f], [7, -95 + f], [4.5, -98 + f]], P.skinLit);
            // Hollow cheek, dark lips, a glowing eye under a heavy lid.
            ell(ctx, 5.4, -92.6 + f, 1.8, 1.2, P.skinDark, -.3);
            limb(ctx, 8.4, -91.2 + f, 9, -91 + f, .7, "#4a2050");
            ell(ctx, 6, -96.4 + f, 1.5, .9, "#2a1236");
            eyes(ctx, [[6.3, -96.4 + f]], P.eye, .75);
            ctx.beginPath(); ctx.moveTo(4.6, -97.5 + f); ctx.quadraticCurveTo(6.2, -98.3 + f, 7.8, -97.8 + f); ctx.lineWidth = .35; ctx.strokeStyle = "#8a6aa4"; ctx.stroke();
            // A tear-trail of corruption from the eye.
            ctx.save(); ctx.shadowColor = P.vein; ctx.shadowBlur = 3; limb(ctx, 6.2, -95.6 + f, 5.6, -92 + f, .4, P.vein); ctx.restore();
            // Hair over the crown of the head.
            curve(ctx, [[-4, -100 + f], [0, -106 + f, 7, -102 + f], [3, -101 + f], [-1, -99 + f]], P.hair);
            // Atan's crown: a slim antique circlet sitting on her brow and tilting back with her head, low spires, his one eye at the front.
            const cy = y => y + f, top = x => cy(-103.4 - (x - 1.6) * .12), bot = x => cy(-100.4 - (x - 1.6) * .12 + Math.abs(x - 1.6) * .06);
            ctx.beginPath(); ctx.moveTo(-4.4, top(-4.4)); ctx.quadraticCurveTo(1.6, top(1.6) - .7, 7.6, top(7.6));
            ctx.lineTo(7.9, bot(7.9)); ctx.quadraticCurveTo(1.6, bot(1.6) - .5, -4.7, bot(-4.7)); ctx.closePath(); ctx.fillStyle = P.trim; ctx.fill();
            ctx.beginPath(); ctx.moveTo(-4.6, bot(-4.6) - .7); ctx.quadraticCurveTo(1.6, bot(1.6) - 1.2, 7.8, bot(7.8) - .7); ctx.lineWidth = .45; ctx.strokeStyle = P.trimDark; ctx.stroke();
            [[-3, 2.6], [-.4, 3.8], [3.6, 3.8], [6.2, 2.6]].forEach(([x, hgt]) => { const y0 = top(x) - .4; poly(ctx, [[x - 1, y0 + .6], [x + 1, y0 + .6], [x + .25, y0 - hgt]], P.trim) });
            const ex = 1.6, ey = top(1.6) - 2.6;
            poly(ctx, [[ex - 1.6, top(ex) - .2], [ex + 1.6, top(ex) - .2], [ex + .9, ey + 1], [ex - .9, ey + 1]], P.trim);
            ctx.save(); ctx.strokeStyle = P.trim; ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(ex, ey, 2, 0, TAU); ctx.stroke(); ctx.restore();
            eyes(ctx, [[ex, ey]], "#d070ff", 1)
            // Back arm: a long sleeve falling to a torn cuff, the hand loose.
            curve(ctx, [[-6, -83 + f], [-11, -74 + f, -10 + s, -62 + f], [-15 + s, -54 + f], [-6 + s, -58 + f], [-5, -72 + f, -2, -82 + f]], P.gownDeep);
            taper(ctx, -9 + s, -58 + f, -9.5 + s, -53 + f, 1.4, .8, P.skinDark);
            // Casting arm: sleeve, slender forearm, fingers spread over frost and chaos.
            const hx = 17 + a * 5, hy = -68 + f - a * 7;
            curve(ctx, [[5, -84 + f], [10, -80 + f, 11, -74 + f], [7, -72 + f], [6, -78 + f]], P.gownLit);
            taper(ctx, 9.5, -75 + f, hx, hy, 1.9, 1.2, P.skin);
            [-1.2, 0, 1.2].forEach(d => limb(ctx, hx, hy, hx + 3.2, hy - 1.6 + d * 1.3, .45, P.skin));
            glowBall(ctx, hx + 4.5, hy - 2, 4 + a * 5, "#8fd0ff", "#f0f8ff"); glowBall(ctx, hx + 5.5, hy + 1.5, 3.6 + a * 5, "#b060ff", "#f4e6ff")
        } }
    };

    // Finishes a sprite drawn on a scratch canvas: soft top light, dark feet, a cold rim light from the upper right
    // and a thin ink outline, then draws it onto ctx at (dx, dy). top/feet are the sprite's extent in scratch pixels.
    const work = [];
    const layer = (i, px) => { if (canvasLost(work[i])) work[i] = null; const c = work[i] ||= document.createElement("canvas"); if (c.width < px || c.height < px) c.width = c.height = px; const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.clearRect(0, 0, px, px); return [c, x] };
    function finish(ctx, s, px, dx, dy, { top, feet, unit, tint, alpha = 1, plain }) {
        const sc = s.getContext("2d");
        sc.setTransform(1, 0, 0, 1, 0, 0);
        sc.globalCompositeOperation = "source-atop";
        if (!plain) {
            const g = sc.createLinearGradient(0, top, 0, feet);
            g.addColorStop(0, "rgba(255,236,206,.16)"); g.addColorStop(.45, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(6,4,10,.5)");
            sc.fillStyle = g; sc.fillRect(0, 0, px, px);
            const o = Math.max(1, unit * 1.3), [rim, rx] = layer(0, px);
            rx.drawImage(s, 0, 0, px, px, 0, 0, px, px);
            rx.globalCompositeOperation = "destination-out"; rx.drawImage(s, 0, 0, px, px, -o, o, px, px);
            rx.globalCompositeOperation = "source-in"; rx.fillStyle = "#e9f1ff"; rx.fillRect(0, 0, px, px);
            sc.globalAlpha = .38; sc.drawImage(rim, 0, 0, px, px, 0, 0, px, px); sc.globalAlpha = 1
        }
        if (tint) { sc.globalAlpha = tint[1]; sc.fillStyle = tint[0]; sc.fillRect(0, 0, px, px); sc.globalAlpha = 1 }
        sc.globalCompositeOperation = "source-over";
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = alpha;
        if (!plain) {
            const [ink, ix] = layer(1, px), o = Math.max(1, unit * .9);
            ix.drawImage(s, 0, 0, px, px, 0, 0, px, px);
            ix.globalCompositeOperation = "source-in"; ix.fillStyle = "#0a0709"; ix.fillRect(0, 0, px, px);
            ctx.globalAlpha = alpha * .9;
            [[-o, 0], [o, 0], [0, -o], [0, o]].forEach(([ox, oy]) => ctx.drawImage(ink, 0, 0, px, px, dx + ox, dy + oy, px, px));
            ctx.globalAlpha = alpha
        }
        ctx.drawImage(s, 0, 0, px, px, dx, dy, px, px);
        ctx.restore()
    }

    // --- Skill effects ---
    // Each skill's own look (battleground.js BG_SKILL_LOOK picks the pieces). An effect gets e = { from: hand,
    // hero: chest, pts: struck chests, feet: struck feet, c: pack centre on the ground, h: monster height, s: 1.3 on a
    // crit, color, seed, ramp } and p from 0 to 1 over its own dur, which never shrinks with attack speed, so a fast
    // skill reads as a flurry instead of vanishing. burst(e, part) throws particles once; draw may throw more.
    const ease = p => 1 - (1 - p) ** 3, lerp = (a, b, q) => a + (b - a) * q, clamp01 = q => Math.max(0, Math.min(1, q));
    const add = ctx => { ctx.globalCompositeOperation = "lighter" };
    const seedAt = (e, now, i = 0) => ((Math.floor(now / 45) + i * 131) * 7919 + e.seed) % 2147483646 + 1;
    const ring = (ctx, x, y, rx, ry, w, color) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke() };
    const star = (ctx, x, y, R, r, n, color, rot = 0) => poly(ctx, Array.from({ length: n * 2 }, (_, i) => { const a = rot + i * Math.PI / n, d = i % 2 ? r : R; return [x + Math.cos(a) * d, y + Math.sin(a) * d] }), color);
    const flake = (ctx, x, y, r, color) => { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; limb(ctx, x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r, .9, color) } };
    const flame = (ctx, x, y, w, h, color) => [[w, h, color], [w * .5, h * .6, "#ffe08a"]].forEach(([fw, fh, c]) => {
        ctx.beginPath(); ctx.moveTo(x - fw, y); ctx.quadraticCurveTo(x - fw * .8, y - fh * .6, x, y - fh); ctx.quadraticCurveTo(x + fw * .8, y - fh * .6, x + fw, y); ctx.closePath(); ctx.fillStyle = c; ctx.fill()
    });
    const spray = (pt, colors, n, part, speed = 60, o = {}) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (.4 + Math.random() * .6); part(pt.x, pt.y, colors[i % colors.length], { vx: Math.cos(a) * v, vy: Math.sin(a) * v, spread: 10, life: 420, size: 1.8, ...o }) } };
    // Lightning: a line from a to b knocked sideways at n points; the same seed draws the same bolt.
    function jag(ctx, x1, y1, x2, y2, n, amp, seed, w, color) {
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5, len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
        ctx.beginPath(); ctx.moveTo(x1, y1);
        for (let i = 1; i < n; i++) { const o = rnd() * amp; ctx.lineTo(x1 + (x2 - x1) * i / n + nx * o, y1 + (y2 - y1) * i / n + ny * o) }
        ctx.lineTo(x2, y2); ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = color; ctx.stroke()
    }
    // A blade's crescent from a0 to a1, w thick in the middle and pointed at both ends.
    function crescent(ctx, x, y, r, a0, a1, w, color) {
        const pts = [];
        for (let i = 0; i <= 12; i++) { const a = a0 + (a1 - a0) * i / 12; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]) }
        for (let i = 12; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 12, d = r - w * Math.sin(Math.PI * i / 12); pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]) }
        poly(ctx, pts, color)
    }
    // A slash sweeps open over the first 30%, then fades: soft glow, coloured blade, white edge.
    function slash(ctx, x, y, r, a0, a1, w, color, p) {
        if (p <= 0) return;
        const a = a0 + (a1 - a0) * ease(Math.min(1, p / .3));
        ctx.globalAlpha = p < .3 ? 1 : 1 - (p - .3) / .7; add(ctx);
        crescent(ctx, x, y, r + w * .4, a0, a, w * 2.2, `${color}55`); crescent(ctx, x, y, r, a0, a, w, color); crescent(ctx, x, y, r - w * .1, a0, a, w * .35, "#fff")
    }
    const orbAt = e => ({ x: e.c.x, y: e.c.y - e.h * .5 - 4, R: (30 + 5 * e.pts.length) * e.s });
    const dust = (e, part) => e.feet.forEach(f => spray({ x: f.x, y: f.y - 3 }, ["#8a7a64", "#c9b89a", "#5a4a3c"], 5, part, 70, { vy: -60, gravity: 200, size: 2.2 }));

    const FX = {
        // A generic hit: a star flash in the skill's colour.
        pop: { dur: 220, burst: (e, part) => spray(e.pts[0], [e.color, "#fff"], 6, part, 70, { life: 300 }), draw(ctx, e, p) {
            const pt = e.pts[0], r = (6 + 10 * ease(p)) * e.s;
            add(ctx); ctx.globalAlpha = 1 - p; star(ctx, pt.x, pt.y, r, r * .25, 4, e.color, p * 2); glowBall(ctx, pt.x, pt.y, r, e.color)
        } },
        zap: { dur: 220, draw(ctx, e, p, now) {
            add(ctx); ctx.globalAlpha = 1 - p;
            e.pts.forEach((pt, i) => {
                for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + i + e.seed % 7; jag(ctx, pt.x, pt.y, pt.x + Math.cos(a) * 15 * e.s, pt.y + Math.sin(a) * 15 * e.s, 3, 7, seedAt(e, now, k + i * 4), 1.1, e.color) }
                glowBall(ctx, pt.x, pt.y, 11 * e.s, e.color)
            })
        } },

        // ---- Witch ----
        // Storm Lance: a straight spear of lightning thrust from the hand through the target.
        lance: { dur: 320, burst: (e, part) => spray(e.pts[0], ["#eaf6ff", "#8cc8ff"], 10, part, 90, { vx: 50, life: 300 }), draw(ctx, e, p, now) {
            const a = e.from, b = e.pts[0], ang = Math.atan2(b.y - a.y, b.x - a.x), len = Math.hypot(b.x - a.x, b.y - a.y) + 22, ext = ease(Math.min(1, p / .14)),
                tx = a.x + Math.cos(ang) * len * ext, ty = a.y + Math.sin(ang) * len * ext, s = e.s;
            add(ctx); ctx.globalAlpha = p < .3 ? 1 : 1 - (p - .3) / .7;
            limb(ctx, a.x, a.y, tx, ty, 11 * s, "rgba(70,140,255,.35)");
            limb(ctx, a.x, a.y, tx, ty, 4.5 * s, "#7ab8ff");
            for (let i = 0; i < 2; i++) jag(ctx, a.x, a.y, tx, ty, 10, 9 * s, seedAt(e, now, i), 1.2, "#e6f4ff");
            limb(ctx, a.x, a.y, tx, ty, 1.8 * s, "#fff");
            glowBall(ctx, b.x, b.y, 20 * s * ext, "#8cc8ff");
            ctx.translate(tx, ty); ctx.rotate(ang); poly(ctx, [[-10 * s, -5 * s], [10 * s, 0], [-10 * s, 5 * s], [-5 * s, 0]], "#f2f9ff")
        } },
        // Arc: a crackling, branching bolt that jumps from target to target.
        arc: { dur: 260, draw(ctx, e, p, now) {
            const pts = [e.from, ...e.pts];
            add(ctx); ctx.globalAlpha = 1 - p * p;
            pts.slice(1).forEach((b, i) => {
                const a = pts[i], sd = seedAt(e, now, i), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
                jag(ctx, a.x, a.y, b.x, b.y, 9, 18, sd, 5 * e.s, "rgba(255,230,110,.3)");
                jag(ctx, a.x, a.y, b.x, b.y, 9, 18, sd, 1.7 * e.s, "#fff7c0");
                jag(ctx, mx, my, mx + 10, my + 16, 3, 8, sd + 5, .9, "#ffe680");
                glowBall(ctx, b.x, b.y, 10 * e.s, "#fff59a")
            })
        } },
        explode: { dur: 400, burst: (e, part) => spray(e.pts[0], ["#ffd36e", "#ff6a1c", "#6a5a50"], 16, part, 100, { gravity: 70 }), draw(ctx, e, p) {
            const pt = e.pts[0], r = (12 + 22 * ease(p)) * e.s;
            add(ctx); ctx.globalAlpha = 1 - p; glowBall(ctx, pt.x, pt.y, r * 1.5, "#ff5a1c", "#fff1b0");
            ring(ctx, pt.x, pt.y, r, r, 3 * (1 - p) + .3, "#ffcf70")
        } },
        frostBurst: { dur: 340, burst: (e, part) => spray(e.pts[0], ["#e6f6ff", "#9fdcff"], 10, part, 70), draw(ctx, e, p) {
            const pt = e.pts[0], q = ease(Math.min(1, p / .4)) * 15 * e.s;
            ctx.globalAlpha = 1 - p;
            for (let k = 0; k < 7; k++) { const a = k * TAU / 7 + e.seed; ctx.save(); ctx.translate(pt.x + Math.cos(a) * q, pt.y + Math.sin(a) * q); ctx.rotate(a); poly(ctx, [[-4, 0], [0, -1.7], [7, 0], [0, 1.7]], "#dff4ff"); ctx.restore() }
            add(ctx); glowBall(ctx, pt.x, pt.y, 15 * e.s * (1 - p * .5), "#7cc7ff")
        } },
        // Void Blast: the void collapses inward, then bursts.
        implode: { dur: 440, burst(e, part) {
            const pt = e.pts[0];
            for (let i = 0; i < 12; i++) { const a = i * TAU / 12; part(pt.x + Math.cos(a) * 34, pt.y + Math.sin(a) * 34, i % 2 ? "#c27cff" : "#6a2aa0", { vx: -Math.cos(a) * 90, vy: -Math.sin(a) * 90, spread: 6, life: 360, size: 2 }) }
        }, draw(ctx, e, p) {
            const pt = e.pts[0], s = e.s, r = 36 * (1 - ease(p)) * s;
            ctx.globalAlpha = 1 - p * .5; ring(ctx, pt.x, pt.y, r, r, 2.5, "#b46cff");
            if (p < .72) glowBall(ctx, pt.x, pt.y, (4 + 14 * p) * s, "#7a2ad0", "#000");
            else { add(ctx); ctx.globalAlpha = (1 - p) * 3.5; glowBall(ctx, pt.x, pt.y, 28 * s, "#c27cff"); ring(ctx, pt.x, pt.y, 30 * s * (p - .5), 30 * s * (p - .5), 2, "#e6c8ff") }
        } },
        // Glacial Spike: a cluster of ice crystals bursts out of the target.
        shatter: { dur: 580, burst: (e, part) => spray(e.pts[0], ["#e6f6ff", "#9fdcff", "#5aa8e0"], 16, part, 110, { gravity: 170, life: 600, size: 2.2 }), draw(ctx, e, p) {
            const pt = e.pts[0], s = e.s * ease(Math.min(1, p / .18));
            ctx.globalAlpha = p < .6 ? 1 : 1 - (p - .6) / .4;
            [[-2.3, 20], [-1.7, 28], [-1.1, 20], [-.55, 15], [-2.8, 14], [.2, 11]].forEach(([a, l]) => {
                ctx.save(); ctx.translate(pt.x, pt.y + 6); ctx.rotate(a); poly(ctx, [[0, -3.4], [l * s, 0], [0, 3.4]], "#8fd0f8"); poly(ctx, [[0, -3.4], [l * s, 0], [0, 0]], "#eaf8ff"); ctx.restore()
            });
            add(ctx); ctx.globalAlpha *= .7; glowBall(ctx, pt.x, pt.y, 24 * e.s, "#7cc7ff")
        } },
        // Incinerate: a roaring stream of flame from the hand, wider with every stage of the beam.
        flames: { dur: 520, draw(ctx, e, p, now) {
            const w = (1 + (e.ramp - 1) * .22) * e.s, pts = [e.from, ...e.pts], al = p < .6 ? 1 : (1 - p) / .4;
            add(ctx);
            pts.slice(1).forEach((b, seg) => {
                const a = pts[seg], k = seg ? .55 : 1;
                ctx.globalAlpha = al * .5; taper(ctx, a.x, a.y, b.x, b.y, 3 * w * k, 16 * w * k, "#c2341a");
                for (let j = 0; j < 30; j++) {
                    const q = (j / 30 + now / 240) % 1, x = lerp(a.x, b.x, q), y = lerp(a.y, b.y, q) + Math.sin(now / 45 + j * 2.3) * q * 5 * w;
                    ctx.globalAlpha = al * (1 - q * .45) * .7; glowBall(ctx, x, y, (4 + q * 11) * w * k, q < .3 ? "#ffd36e" : q < .65 ? "#ff8a2c" : "#e0401c", "#fff4c0")
                }
            });
            ctx.globalAlpha = al; glowBall(ctx, e.from.x, e.from.y, 8 * w, "#ffb347")
        } },
        embers: { dur: 320, burst: (e, part) => e.pts.forEach(pt => spray(pt, ["#ffd36e", "#ff6a1c"], 4, part, 40, { vy: -45 })), draw(ctx, e, p) {
            add(ctx); ctx.globalAlpha = 1 - p; e.pts.forEach(pt => glowBall(ctx, pt.x, pt.y, (11 + 8 * p) * e.s, "#ff6a1c", "#ffe08a"))
        } },
        // Essence Drain: motes of the victim's essence float back to you.
        siphon: { dur: 680, draw(ctx, e, p) {
            add(ctx);
            ctx.globalAlpha = Math.max(0, 1 - p * 1.6); glowBall(ctx, e.pts[0].x, e.pts[0].y, 15 * e.s, "#9a5cff", "#e8d8ff");
            e.pts.forEach(pt => { for (let k = 0; k < 4; k++) {
                const q = p * 1.5 - k * .16;
                if (q <= 0 || q >= 1) continue;
                ctx.globalAlpha = .9; glowBall(ctx, lerp(pt.x, e.hero.x, q), lerp(pt.y, e.hero.y, q) - Math.sin(Math.PI * q) * (16 + k * 7), 4.5, "#7dff9a", "#f0fff4")
            } });
            if (p > .6) { ctx.globalAlpha = (1 - p) * 2; glowBall(ctx, e.hero.x, e.hero.y, 16, "#7dff9a") }
        } },
        // Rime Nova: a great orb of cold swells over the pack...
        frostOrb: { dur: 340, draw(ctx, e, p, now) {
            const { x, y, R } = orbAt(e), r = R * ease(Math.min(1, p / .75));
            add(ctx); ctx.globalAlpha = .6; glowBall(ctx, x, y, r * 1.1, "#3a8cff", "#e8f8ff");
            ctx.globalAlpha = .9; ring(ctx, x, y, r * .9, r * .9, 1.4, "#cfefff");
            for (let i = 0; i < 9; i++) { const a = now / 380 * (i % 2 ? 1 : -1) + i * 2.1, d = r * (.2 + (i % 3) * .24); flake(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 2.6, "#f0faff") }
        } },
        // ...and bursts.
        novaBurst: { dur: 440, burst(e, part) {
            const { x, y, R } = orbAt(e);
            for (let i = 0; i < 18; i++) { const a = i * TAU / 18; part(x + Math.cos(a) * R * .8, y + Math.sin(a) * R * .8, i % 2 ? "#e6f6ff" : "#7cc7ff", { vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 20, spread: 10, life: 520, size: 2.2, gravity: 80 }) }
        }, draw(ctx, e, p) {
            const { x, y, R } = orbAt(e), r = R * (.9 + .55 * ease(p));
            add(ctx); ctx.globalAlpha = (1 - p) * .6; glowBall(ctx, x, y, R * (1.1 - p * .6), "#3a8cff", "#ffffff");
            ctx.globalAlpha = 1 - p; ring(ctx, x, y, r, r, 3 * (1 - p) + .5, "#cfefff"); ring(ctx, x, e.c.y, r * 1.2, r * .3, 2, "#7cc7ff")
        } },
        // Firestorm: meteors fall on every monster struck...
        meteors: { dur: 300, draw(ctx, e, p, now) {
            e.feet.forEach((f, i) => {
                const q = (p - i * .05) / .8;
                if (q <= 0 || q >= 1) return;
                const sx = f.x - 70, sy = -12, k = q ** 1.4;
                shot(ctx, "fireball", lerp(sx, f.x, k), lerp(sy, f.y - 6, k), Math.atan2(f.y - sy, f.x - sx), "#ff7a2c", false, now / 1000)
            })
        } },
        // ...and burst into flame where they land.
        fireBlasts: { dur: 480, burst: (e, part) => e.feet.forEach(f => spray({ x: f.x, y: f.y - 4 }, ["#ffd36e", "#ff6a1c", "#5a4a40"], 6, part, 70, { vy: -80, gravity: 130 })), draw(ctx, e, p, now) {
            add(ctx);
            e.feet.forEach((f, i) => {
                const r = (10 + 14 * ease(p)) * e.s;
                ctx.globalAlpha = 1 - p; ell(ctx, f.x, f.y, r * 1.3, r * .4, "rgba(255,110,30,.5)"); glowBall(ctx, f.x, f.y - 8, r, "#ff5a1c", "#fff1b0");
                for (let k = -1; k <= 1; k++) flame(ctx, f.x + k * 7, f.y, 5, (16 + 8 * Math.sin(now / 60 + k + i)) * (1 - p) * e.s, "#ff8a2c")
            })
        } },
        // Plague Nova: a ring of sickly clouds rolls out through the pack.
        plague: { dur: 720, burst: (e, part) => e.feet.forEach(f => spray({ x: f.x, y: f.y - 12 }, ["#8fdc5a", "#4a8a2a"], 5, part, 30, { vy: -30, life: 720, size: 2 })), draw(ctx, e, p, now) {
            const R = (26 + 52 * ease(p)) * e.s;
            ctx.globalAlpha = (1 - p) * .35; add(ctx); glowBall(ctx, e.c.x, e.c.y - 18, R, "#6fbf3a", "#d8ff9a");
            ctx.globalCompositeOperation = "source-over";
            for (let i = 0; i < 12; i++) {
                const a = i * TAU / 12 + e.seed % 6, r = (8 + 3 * Math.sin(now / 120 + i)) * (1 + p * .6);
                ctx.globalAlpha = (1 - p) * .55; circ(ctx, e.c.x + Math.cos(a) * R, e.c.y - 10 + Math.sin(a) * R * .35, r, i % 2 ? "#5fa83a" : "#9ad65a")
            }
        } },

        // ---- Ranger ----
        pierce: { dur: 300, burst: (e, part) => spray(e.pts[0], ["#c0202a", "#e04a3a"], 10, part, 60, { vx: 60, gravity: 190 }), draw(ctx, e, p) {
            const pt = e.pts[0], a = Math.atan2(pt.y - e.from.y, pt.x - e.from.x), l = 50 * e.s * ease(Math.min(1, p / .3));
            add(ctx); ctx.globalAlpha = 1 - p;
            taper(ctx, pt.x - Math.cos(a) * 20, pt.y - Math.sin(a) * 20, pt.x + Math.cos(a) * l, pt.y + Math.sin(a) * l, .5, 3.2 * e.s, "#ff6a5a"); glowBall(ctx, pt.x, pt.y, 11 * e.s, "#e04a3a")
        } },
        // Lightning Arrow: bolts strike down from the sky on everything around the target.
        skyBolts: { dur: 280, draw(ctx, e, p, now) {
            add(ctx); ctx.globalAlpha = 1 - p;
            e.feet.forEach((f, i) => {
                const sd = seedAt(e, now, i), top = f.y - 150;
                jag(ctx, f.x + 12, top, f.x, f.y - 6, 9, 16, sd, 5 * e.s, "rgba(255,240,140,.35)");
                jag(ctx, f.x + 12, top, f.x, f.y - 6, 9, 16, sd, 1.5 * e.s, "#fffbe0");
                ell(ctx, f.x, f.y, 15 * e.s, 4.5, "rgba(255,245,160,.6)")
            })
        } },
        // Tornado Shot: a whirlwind with lightning in it spins through the pack.
        tornado: { dur: 680, burst: dust, draw(ctx, e, p, now) {
            const f = e.feet[0], x0 = f.x - 8 + p * 48, al = p < .15 ? p / .15 : p > .7 ? (1 - p) / .3 : 1;
            ctx.globalAlpha = al * .85; ctx.lineWidth = 1.7;
            for (let k = 0; k < 8; k++) {
                const y = f.y - 3 - k * 7.5 * e.s, rx = (4 + k * 2.9) * e.s, x = x0 + Math.sin(now / 90 + k * .8) * k * .9, a = (now / 70 + k) % TAU;
                ctx.strokeStyle = k % 2 ? "#eef3f8" : "#a8b8cc"; ctx.beginPath(); ctx.ellipse(x, y, rx, rx * .3, 0, a, a + 4.4); ctx.stroke()
            }
            add(ctx); jag(ctx, x0 - 4, f.y - 52 * e.s, x0 + 5, f.y - 10, 4, 10, seedAt(e, now), 1.1, "#fff59a")
        } },
        // Snipe: a crosshair snaps shut, then a near-instant tracer through the target.
        tracer: { dur: 280, draw(ctx, e, p) {
            const a = e.from, b = e.pts[0], ang = Math.atan2(b.y - a.y, b.x - a.x), ex = b.x + Math.cos(ang) * 130, ey = b.y + Math.sin(ang) * 130, r = 8 + 14 * (1 - ease(Math.min(1, p / .35)));
            ctx.globalAlpha = 1 - p; ring(ctx, b.x, b.y, r, r, 1.2, "#ffe9a8");
            [0, 1, 2, 3].forEach(k => { const c = Math.cos(k * Math.PI / 2), s = Math.sin(k * Math.PI / 2); limb(ctx, b.x + c * (r - 4), b.y + s * (r - 4), b.x + c * (r + 4), b.y + s * (r + 4), 1.2, "#ffe9a8") });
            add(ctx); taper(ctx, a.x, a.y, ex, ey, 3.4 * e.s * (1 - p), .3, "#fff2c0"); limb(ctx, a.x, a.y, ex, ey, .8, "#ffffff");
            glowBall(ctx, a.x, a.y, 10, "#ffd36e"); star(ctx, b.x, b.y, 15 * e.s * (1 - p * .5), 2, 4, "#ffffff"); glowBall(ctx, b.x, b.y, 13 * e.s, "#fff2c0")
        } },
        // Heavy Shot: a shockwave rings out of the target.
        shockwave: { dur: 380, burst: dust, draw(ctx, e, p) {
            const pt = e.pts[0], r = (8 + 28 * ease(p)) * e.s;
            ctx.globalAlpha = 1 - p; ring(ctx, pt.x + 4, pt.y, r * .45, r, 3 * (1 - p) + .6, "#f4e2a8"); ring(ctx, pt.x + 10, pt.y, r * .3, r * .7, 1.5, "#ffffff");
            add(ctx); glowBall(ctx, pt.x, pt.y, 15 * e.s, "#f4e2a8")
        } },
        // Toxic Rain: green pods rain down on the pack...
        rain: { dur: 320, draw(ctx, e, p) {
            e.feet.forEach((f, i) => [-12, 0, 12].forEach((dx, k) => {
                const q = (p - (i * 3 + k) * .02) / .8;
                if (q <= 0 || q >= 1) return;
                const x = f.x + dx - 30 * (1 - q), y = lerp(-12, f.y - 6, q * q);
                shot(ctx, "arrow", x, y, 1.2, "#8fdc5a", true); ctx.save(); add(ctx); glowBall(ctx, x, y, 6, "#8fdc5a"); ctx.restore()
            }))
        } },
        // ...and leave bubbling spore pools.
        spores: { dur: 950, ground: true, burst: (e, part) => e.feet.forEach(f => spray({ x: f.x, y: f.y - 2 }, ["#8fdc5a", "#c8f07a"], 4, part, 30, { vy: -26, life: 800 })), draw(ctx, e, p, now) {
            e.feet.forEach((f, i) => {
                const r = 17 * e.s * ease(Math.min(1, p / .2));
                ctx.globalAlpha = (1 - p) * .7; ell(ctx, f.x, f.y + 2, r, r * .3, "#4a8a2a");
                ctx.globalAlpha = 1 - p; for (let k = 0; k < 3; k++) circ(ctx, f.x + Math.sin(i * 3 + k * 2.1) * r * .6, f.y + 2 - (now / 12 + k * 7) % 9, 1.4, "#c8f07a")
            })
        } },
        // Ice Shot: a cone of ice shards sprays on through the pack.
        iceCone: { dur: 400, burst: (e, part) => spray(e.pts[0], ["#e6f6ff", "#9fdcff"], 8, part, 80, { vx: 80 }), draw(ctx, e, p) {
            const pt = e.pts[0], d = 64 * ease(p) * e.s;
            ctx.globalAlpha = 1 - p;
            for (let k = 0; k < 7; k++) {
                const a = (k - 3) * .14, l = d * (.7 + (k * 37 % 10) / 30);
                ctx.save(); ctx.translate(pt.x + Math.cos(a) * l, pt.y + Math.sin(a) * l); ctx.rotate(a); poly(ctx, [[-6, 0], [0, -1.9], [8, 0], [0, 1.9]], k % 2 ? "#dff4ff" : "#9fdcff"); ctx.restore()
            }
            add(ctx); glowBall(ctx, pt.x, pt.y, 17 * e.s * (1 - p * .5), "#7cc7ff")
        } },
        // Viper Strike: two green fangs snap shut.
        fangs: { dur: 320, burst: (e, part) => spray(e.pts[0], ["#7fdc5a", "#3a8a2a"], 8, part, 50, { gravity: 150 }), draw(ctx, e, p) {
            const pt = e.pts[0], r = (e.h * .3 + 9) * e.s;
            slash(ctx, pt.x - 4, pt.y + 5, r, -2.7, -.45, 4 * e.s, "#7fdc5a", p); slash(ctx, pt.x - 4, pt.y - 5, r, 2.7, .45, 4 * e.s, "#7fdc5a", p - .08)
        } },
        // Whirling Blades: a spinning ring of blades through the pack.
        whirl: { dur: 360, draw(ctx, e, p, now) {
            const r = (30 + 6 * e.pts.length) * e.s;
            ctx.translate(e.c.x - 6, e.c.y - e.h * .45); ctx.scale(1, .45);
            for (let k = 0; k < 3; k++) { const a = now / 55 + k * TAU / 3; slash(ctx, 0, 0, r, a, a + 1.4, 4.5, "#e6ecf4", p * .6) }
        } },
        // Phantom Lash: ghostly echoes of the blade.
        phantom: { dur: 420, draw(ctx, e, p) {
            const pt = e.pts[0], r = (e.h * .4 + 11) * e.s;
            [0, 1, 2].forEach(k => slash(ctx, pt.x - 6 + k * 8, pt.y - k * 3, r - k * 3, -2.4 + k * .2, .9 + k * .2, 3.6 - k, "#8fd8ff", p - k * .1))
        } },

        // ---- Marauder ----
        cleave: { dur: 320, burst: (e, part) => spray(e.pts[0], [e.color, "#c9b89a"], 8, part, 70), draw(ctx, e, p) {
            const pt = e.pts[0]; slash(ctx, pt.x - 8, pt.y, (e.h * .45 + 12) * e.s, -2.2, .9, 6 * e.s, e.color, p)
        } },
        // Bone Rend: three raking claw marks.
        rake: { dur: 340, burst: (e, part) => spray(e.pts[0], ["#e8dcc0", "#8a7a64"], 8, part, 60, { gravity: 170 }), draw(ctx, e, p) {
            const pt = e.pts[0], h = (e.h * .35 + 10) * e.s;
            add(ctx); ctx.globalAlpha = p < .3 ? 1 : 1 - (p - .3) / .7;
            for (let k = -1; k <= 1; k++) { const q = ease(clamp01((p - (k + 1) * .05) / .25)); if (q > 0) taper(ctx, pt.x - 12 + k * 8, pt.y - h, pt.x - 12 + k * 8 + 16 * q, pt.y - h + 2 * h * q, 1, 3.6 * e.s, "#efe4c8") }
        } },
        // Shield Bash: a shockwave off the shield, and the target sees stars.
        bash: { dur: 460, draw(ctx, e, p, now) {
            const pt = e.pts[0], r = (10 + 22 * ease(p)) * e.s;
            ctx.globalAlpha = 1 - p; ring(ctx, pt.x - 10 + r * .3, pt.y, r * .35, r, 3 * (1 - p) + .6, "#ffe9a8");
            add(ctx); glowBall(ctx, pt.x - 8, pt.y, 17 * e.s * (1 - p), "#ffe9a8");
            for (let k = 0; k < 3; k++) { const a = now / 160 + k * TAU / 3; star(ctx, pt.x + Math.cos(a) * 10, pt.y - e.h * .6 + Math.sin(a) * 3, 3.2, 1.2, 4, "#ffe14d") }
        } },
        // Molten Strike: molten globs fly from the struck monster and splash down on the others.
        magma: { dur: 600, draw(ctx, e, p) {
            const o = e.pts[0], spots = e.feet.length > 1 ? e.feet.slice(1) : [-26, 24, 44].map(dx => ({ x: o.x + dx, y: e.c.y + 6 }));
            if (p < .3) { ctx.save(); add(ctx); ctx.globalAlpha = 1 - p / .3; glowBall(ctx, o.x, o.y, 22 * e.s, "#ff6a1c", "#fff1b0"); ctx.restore() }
            spots.forEach((f, i) => {
                const q = (p - .04 - i * .06) / .4;
                if (q <= 0) return;
                if (q < 1) { const x = lerp(o.x, f.x, q), y = lerp(o.y, f.y - 2, q) - Math.sin(Math.PI * q) * 42; ctx.globalAlpha = 1; glowBall(ctx, x, y, 11, "#ff6a1c", "#ffd36e"); circ(ctx, x - 1.5, y - 1.5, 3.4, "#5a1e10") }
                else { const k = Math.min(1, (q - 1) * 1.6); ctx.globalAlpha = 1 - k; ell(ctx, f.x, f.y, 8 + 12 * k, 3 + 3 * k, "#ff7a2c"); flame(ctx, f.x - 3, f.y, 4, 18 * (1 - k), "#ff5a1c"); flame(ctx, f.x + 4, f.y, 3, 12 * (1 - k), "#ff8a2c") }
            })
        } },
        // Sunder: the ground splits open from your feet through the pack...
        fissure: { dur: 620, ground: true, draw(ctx, e, p, now, part) {
            const x0 = e.hero.x + 16, x1 = e.c.x + 64, y = e.c.y + 4, fx = lerp(x0, x1, Math.min(1, p / .4)), al = p < .6 ? 1 : 1 - (p - .6) / .4;
            ctx.save(); ctx.beginPath(); ctx.rect(x0 - 4, y - 30, fx - x0 + 4, 60); ctx.clip();
            ctx.globalAlpha = al; jag(ctx, x0, y, x1, y, 16, 7, e.seed, 5, "#120c0a");
            add(ctx); jag(ctx, x0, y, x1, y, 16, 7, e.seed, 9, "rgba(255,150,60,.25)"); jag(ctx, x0, y, x1, y, 16, 7, e.seed, 1.8, "#ffb060"); ctx.restore();
            if (p < .42) {
                for (let k = 0; k < 3; k++) { const h = (20 - k * 5) * e.s; poly(ctx, [[fx - k * 11 - 7, y + 2], [fx - k * 11 - 1, y - h], [fx - k * 11 + 6, y + 2]], k % 2 ? "#857462" : "#5e4e40") }
                part(fx, y - 2, Math.random() < .5 ? "#8a7a64" : "#c9b89a", { vy: -50, spread: 40, gravity: 200, life: 500, size: 2 })
            }
        } },
        // ...and rock bursts up under everything it reaches.
        eruption: { dur: 400, burst: (e, part) => e.feet.forEach(f => spray({ x: f.x, y: f.y - 4 }, ["#7a6a58", "#c9b89a", "#ffc070"], 6, part, 80, { vy: -120, gravity: 270, size: 2.2 })), draw(ctx, e, p) {
            e.feet.forEach(f => {
                const h = 20 * e.s * Math.sin(Math.PI * Math.min(1, p * 1.6));
                ctx.globalAlpha = 1 - p * .5; poly(ctx, [[f.x - 10, f.y + 2], [f.x - 3, f.y - h], [f.x + 1, f.y + 2]], "#6a5a4a"); poly(ctx, [[f.x + 1, f.y + 2], [f.x + 6, f.y - h * .7], [f.x + 11, f.y + 2]], "#857462");
                ctx.save(); add(ctx); ctx.globalAlpha = 1 - p; ell(ctx, f.x, f.y, 17 * e.s, 4.5 * e.s, "rgba(255,180,90,.55)"); ctx.restore()
            })
        } },
        // Earthshatter: stone spikes erupt under the pack inside a cracked ring.
        spikes: { dur: 640, burst: dust, draw(ctx, e, p) {
            const sink = p > .7 ? (p - .7) / .3 : 0, k = ease(Math.min(1, p / .14)) * (1 - sink);
            ctx.globalAlpha = 1 - sink; ring(ctx, e.c.x, e.c.y + 2, (40 + 10 * e.pts.length) * e.s, 9 * e.s, 1.6, "#24180f");
            e.feet.forEach(f => [[-8, 22, -.25], [2, 30, .05], [10, 18, .3]].forEach(([dx, l, a]) => {
                const L = l * e.s * k;
                ctx.save(); ctx.translate(f.x + dx, f.y + 3); ctx.rotate(a); poly(ctx, [[-4, 0], [0, -L], [4, 0]], "#6e6052"); poly(ctx, [[0, 0], [0, -L], [4, 0]], "#9a8a76"); ctx.restore()
            }))
        } },
        // Infernal Blow: a column of fire roars up from the target.
        inferno: { dur: 480, burst: (e, part) => spray(e.feet[0], ["#ffd36e", "#ff6a1c"], 12, part, 60, { vy: -120, life: 600 }), draw(ctx, e, p, now) {
            const f = e.feet[0], h = (e.h + 34) * e.s * ease(Math.min(1, p / .2)) * (1 - p * .4);
            add(ctx); ctx.globalAlpha = p < .5 ? 1 : (1 - p) * 2;
            flame(ctx, f.x - 4, f.y, 14 * e.s, h, "#ff5a1c"); flame(ctx, f.x + 6, f.y, 9 * e.s, h * .75 + Math.sin(now / 40) * 4, "#ff8a2c"); glowBall(ctx, f.x, f.y - h * .4, 26 * e.s, "#ff6a1c")
        } },
        // Glacial Hammer: the ground freezes and ice juts up around the target.
        iceSlam: { dur: 620, burst: (e, part) => spray(e.pts[0], ["#e6f6ff", "#9fdcff"], 12, part, 90, { gravity: 160 }), draw(ctx, e, p) {
            const f = e.feet[0], k = ease(Math.min(1, p / .15)), al = p < .6 ? 1 : (1 - p) / .4;
            ctx.globalAlpha = al * .6; ell(ctx, f.x, f.y + 2, 32 * e.s * k, 8 * e.s * k, "#bfe6ff");
            ctx.globalAlpha = al;
            for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + .4, x = f.x + Math.cos(a) * 22 * e.s, y = f.y + 2 + Math.sin(a) * 6 * e.s, L = (10 + (i * 5) % 9) * e.s * k; poly(ctx, [[x - 3, y], [x + Math.cos(a) * 3, y - L], [x + 3, y]], i % 2 ? "#9fdcff" : "#dff4ff") }
            add(ctx); ctx.globalAlpha = al * (1 - p); glowBall(ctx, f.x, f.y - e.h * .4, 28 * e.s, "#7cc7ff")
        } },
        // Riposte: a fast golden cross-cut.
        riposte: { dur: 300, draw(ctx, e, p) {
            const pt = e.pts[0], l = (e.h * .35 + 8) * e.s, q = ease(Math.min(1, p / .22)), q2 = ease(clamp01((p - .1) / .22));
            add(ctx); ctx.globalAlpha = 1 - p;
            [[-1, q], [1, q2]].forEach(([d, k]) => { if (k > 0) [[11, `${e.color}55`], [5, e.color], [1.6, "#fff"]].forEach(([w, c]) => taper(ctx, pt.x - l, pt.y + d * l, pt.x - l + 2 * l * k, pt.y + d * l - d * 2 * l * k, .5, w * e.s, c)) });
            star(ctx, pt.x, pt.y, 13 * e.s * q2, 1.5, 4, "#ffffff", .4)
        } },
        // Lacerate: two long curved cuts across the whole pack.
        lacerate: { dur: 380, burst: (e, part) => e.pts.forEach(pt => spray(pt, ["#c0202a", "#7a1018"], 4, part, 50, { gravity: 210 })), draw(ctx, e, p) {
            const xs = e.feet.map(f => f.x), x0 = Math.min(...xs) - 24, x1 = Math.max(...xs) + 24, half = (x1 - x0) / 2, y = e.c.y - e.h * .5;
            [-.32, .32].forEach((rot, k) => { ctx.save(); ctx.translate((x0 + x1) / 2, y); ctx.rotate(rot); slash(ctx, 0, 150, 150, -Math.PI / 2 - half / 150, -Math.PI / 2 + half / 150, 5 * e.s, "#ff4a4a", p - k * .08); ctx.restore() })
        } },
        // Bloodfire Slam: a crimson shockwave rolls out, ringed with flame.
        bloodfire: { dur: 580, burst: (e, part) => spray(e.feet[0], ["#ff5a3a", "#a01818", "#ffb347"], 12, part, 90, { vy: -80, gravity: 130 }), draw(ctx, e, p, now) {
            const f = e.feet[0], r = (16 + 48 * ease(p)) * e.s;
            add(ctx); ctx.globalAlpha = 1 - p;
            ell(ctx, f.x, f.y + 2, r * .8, r * .22, "rgba(170,20,20,.4)"); ring(ctx, f.x, f.y + 2, r, r * .28, 4 * (1 - p) + 1, "#ff4a2a");
            for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + e.seed % 5; flame(ctx, f.x + Math.cos(a) * r, f.y + 2 + Math.sin(a) * r * .28, 4 * e.s, (14 + 6 * Math.sin(now / 50 + i)) * (1 - p) * e.s, i % 2 ? "#ff3a2a" : "#ff8a2c") }
        } },
        // Bonecrusher: a crushing impact star, a dent in the ground and flying bone.
        crush: { dur: 380, burst: (e, part) => spray(e.pts[0], ["#efe6cc", "#cfc4a8", "#8a7a64"], 12, part, 100, { gravity: 230, size: 2.2 }), draw(ctx, e, p) {
            const pt = e.pts[0], f = e.feet[0], r = (14 + 12 * ease(p)) * e.s;
            ctx.globalAlpha = 1 - p; ring(ctx, f.x, f.y + 2, r * 1.6, r * .45, 2, "#5a4a3c");
            add(ctx); star(ctx, pt.x - 4, pt.y - 4, r, r * .3, 7, "#fff4d8", e.seed); glowBall(ctx, pt.x, pt.y, r * 1.2, "#efe6cc")
        } }
    };

    return { finish, forFoe, monster, hero, minion, aura, huntMark, stars, charges, heroAura, levelUp, shot, FX, drop, dropLabel, bubble, backdrop, MAP_BACKDROPS, BOSSES, FAMILIES, PAL, GLOW, helpers: { poly, circ, ell, limb, limb2, taper, eyes, glowBall, bob, swing, path } }
})();
