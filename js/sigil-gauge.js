// Sigil gauge: the Labyrinth's progress toward the frontier tier's next Boss Key, drawn as a slim iron gauge
// with bronze caps and a scale beneath. Its corrupted violet fill roils slowly, sparks at its front, and glows
// ever brighter as the key nears. maps.js renders the markup (.sigil-gauge[data-fill] holding a canvas) and calls
// sigilGaugeWake(); the gauge animates only while it is on screen, at about 30fps.
(() => {
    const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) };
    const V = { deep: [34, 10, 58], mid: [107, 47, 176], hi: [181, 131, 230], core: [236, 222, 255] };
    const c = (k, a) => `rgba(${V[k][0]},${V[k][1]},${V[k][2]},${a})`;
    let raf = 0, last = 0;

    function pat(x, tex, ox, oy, sc) { const p = x.createPattern(tex, "repeat"); p.setTransform(new DOMMatrix([sc, 0, 0, sc, ox, oy])); return p }
    function glowAt(x, px, py, r, a) {
        const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, c("core", a)); g.addColorStop(.35, c("hi", a * .55)); g.addColorStop(1, c("mid", 0));
        x.save(); x.globalCompositeOperation = "screen"; x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); x.restore()
    }
    // The fill: violet light under slow dark swirls and bright veins (t is already slowed by the caller).
    function corruption(x, T, X, Y, W, H, t, heat) {
        if (W <= 0) return;
        const g = x.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, c("hi", .95)); g.addColorStop(.45, c("mid", 1)); g.addColorStop(1, c("deep", 1));
        x.fillStyle = g; x.fillRect(X, Y, W, H);
        x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
        x.globalCompositeOperation = "multiply"; x.fillStyle = pat(x, T.swirl, X - t * 55, Y - t * 6, .55); x.fillRect(X, Y, W, H);
        x.fillStyle = pat(x, T.swirl, X + t * 25, Y - t * 10, .3); x.fillRect(X, Y, W, H);
        x.globalCompositeOperation = "screen"; x.globalAlpha = .35 + .4 * heat; x.fillStyle = pat(x, T.veins, X - t * 88, Y + t * 4, .5); x.fillRect(X, Y, W, H);
        x.globalAlpha = .18 + .3 * heat; x.fillStyle = pat(x, T.wisps, X - t * 132, Y, .45); x.fillRect(X, Y, W, H);
        x.restore()
    }
    // The Boss Key glyph in the right cap: an eye on a key's bit, lit as the key nears.
    function keyGlyph(x, cx, cy, s, lit, t) {
        x.save(); x.translate(cx, cy);
        const col = lit > .02 ? `rgba(${181 + 55 * lit | 0},${131 + 91 * lit | 0},${230 + 25 * lit | 0},${.55 + .45 * lit})` : "rgba(150,135,120,.55)";
        x.strokeStyle = col; x.fillStyle = col; x.lineWidth = s * .09; x.lineCap = "round";
        x.beginPath(); x.ellipse(0, -s * .22, s * .34, s * .22, 0, 0, TAU); x.stroke();
        x.beginPath(); x.arc(0, -s * .22, s * .09, 0, TAU); x.fill();
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0, s * .62); x.moveTo(0, s * .38); x.lineTo(s * .18, s * .38); x.moveTo(0, s * .54); x.lineTo(s * .13, s * .54); x.stroke();
        x.restore();
        if (lit > .02) glowAt(x, cx, cy, s * (1 + lit), .25 + .45 * lit * (.75 + .25 * Math.sin(t * (3 + 4 * lit))))
    }
    function draw(x, T, W, H, f, t, notches) {
        const cap = H * 1.1, bx = cap, bw = W - 2 * cap, by = H * .22, bh = H * .56, fw = bw * f;
        const heat = ease(.55, 1, f), puls = .5 + .5 * Math.sin(t * (2 + 5 * heat)), tm = t * .1;
        if (heat > 0 && fw > 0) { x.save(); x.globalCompositeOperation = "screen"; x.shadowColor = c("hi", .5 * heat + .25 * heat * puls); x.shadowBlur = 10 + 18 * heat; x.fillStyle = "#000"; x.fillRect(bx, by, fw, bh); x.restore() }
        // iron housing
        x.fillStyle = "#1b1820"; x.fillRect(bx - 2, by - 3, bw + 4, bh + 6);
        x.globalCompositeOperation = "multiply"; x.fillStyle = pat(x, T.metal, 0, 0, .4); x.fillRect(bx - 2, by - 3, bw + 4, bh + 6); x.globalCompositeOperation = "source-over";
        x.fillStyle = "#08070a"; x.fillRect(bx, by, bw, bh);
        corruption(x, T, bx, by, fw, bh, tm, heat);
        if (fw > 0) {
            x.save(); x.globalCompositeOperation = "screen";
            for (let i = 0; i < 6 + 10 * heat; i++) {
                const ph = (t * (1.4 + i * .13) + i * .31) % 1, sx = bx + fw + Math.cos(i * 2.4) * ph * (8 + 10 * heat), sy = by + bh / 2 + Math.sin(i * 3.7) * ph * (bh * .9 + 6 * heat);
                x.fillStyle = c("core", (1 - ph) * (.6 + .4 * heat)); x.fillRect(sx, sy, 1.6, 1.6)
            }
            x.restore();
            glowAt(x, bx + fw, by + bh / 2, bh * (1.2 + 1.3 * heat), .3 + .4 * heat * puls)
        }
        // the scale: one tick per Sigil, a longer one every fourth
        const step = notches > 40 ? Math.ceil(notches / 40) : 1;
        for (let i = 0; i <= notches; i += step) { const nx = bx + bw * i / notches; x.fillStyle = i / notches <= f ? c("hi", .55 + .3 * heat) : "rgba(150,135,120,.35)"; x.fillRect(nx - .5, by + bh + 4, 1, i % 4 === 0 ? 5 : 3) }
        // bronze caps
        for (const ex of [0, W - cap]) {
            x.save(); x.translate(ex + cap / 2, H / 2);
            x.beginPath(); x.moveTo(-cap * .5, 0); x.lineTo(0, -H * .48); x.lineTo(cap * .5, 0); x.lineTo(0, H * .48); x.closePath();
            x.fillStyle = "#7a5a34"; x.fill(); x.globalCompositeOperation = "multiply"; x.fillStyle = pat(x, T.metal, 0, 0, .3); x.fill(); x.globalCompositeOperation = "source-over";
            x.strokeStyle = "#140d08"; x.lineWidth = 1.5; x.stroke();
            x.beginPath(); x.moveTo(-cap * .25, -H * .1); x.lineTo(0, -H * .3); x.strokeStyle = "rgba(255,220,160,.35)"; x.stroke();
            x.restore()
        }
        keyGlyph(x, W - cap / 2, H / 2, H * .42, heat * (.7 + .3 * puls), t)
    }
    function frame(now) {
        raf = 0;
        const gauge = document.querySelector(".sigil-gauge"), canvas = gauge?.querySelector("canvas");
        if (!canvas || !gauge.offsetParent || document.hidden || typeof globeTextures !== "function") return;
        raf = requestAnimationFrame(frame);
        if (now - last < 32) return;
        last = now;
        const dpr = window.devicePixelRatio || 1, W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
        if (!W || !H) return;
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
        const x = canvas.getContext("2d");
        x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W / dpr, H / dpr);
        draw(x, globeTextures(), W / dpr, H / dpr, clamp(Number(gauge.dataset.fill) || 0), setting("reduceMotion") ? 0 : now / 1000, Number(gauge.dataset.notches) || 12)
    }
    window.sigilGaugeWake = () => { if (!raf) raf = requestAnimationFrame(frame) };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sigilGaugeWake() })
})();
