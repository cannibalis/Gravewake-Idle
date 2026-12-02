// Paperdoll backdrop, drawn in code (Warm Stone). Replaces icons/paperdoll.png.
// The stone is painted once per size into #paperdoll's background; an effects layer (#paperdoll::after,
// var --doll-fx) sits above the worn items and holds a few old cobwebs.
// Geometry stays in the old 1024x344 image space, so the slot insets in styles.css still fit. The rune recess is left
// plain: the rune table (js/windows.js) is drawn over it.
(function () {
  const W0 = 1024, H0 = 344;
  const COLS = [[12, 210], [216, 415], [420, 618], [623, 821], [826, 1014]];
  const ROWS = [[7, 91], [93, 171], [173, 256], [258, 339]];
  const cell = (c0, r0, c1 = c0, r1 = r0) => [COLS[c0][0], ROWS[r0][0], COLS[c1][1], ROWS[r1][1]];
  const PANELS = [
    { r: cell(0, 0, 0, 1), art: "moon" }, { r: cell(1, 0), art: "eye" }, { r: cell(2, 0) }, { r: cell(3, 0) },
    { r: cell(4, 0, 4, 1), art: "colossus" }, { r: cell(1, 1) }, { r: cell(2, 1, 2, 2), art: "seal" }, { r: cell(3, 1) },
    { r: cell(0, 2) }, { r: cell(1, 2), art: "sentinel", m: -1, window: { zoom: 2.5, top: 0.18, relief: 1.8 } }, { r: cell(3, 2, 3, 3) }, { r: cell(4, 2) },
    { r: cell(0, 3) }, { r: cell(1, 3) }, { r: cell(2, 3) }, { r: cell(4, 3) }
  ];
  // A panel with `window` shows its art enlarged and cropped by the recess, as if seen through it: zoom scales the art,
  // top places its crown as a share of the recess height, relief thickens the carving to suit the larger size.
  // Slot rects (the styles.css insets, in 1024x344 px), for effects drawn over worn items.
  const SLOTS = {
    weapon: [14, 9, 208, 168], helmet: [422, 9, 616, 89], amulet: [625, 9, 819, 89], offhand: [828, 9, 1012, 168],
    ring: [218, 95, 413, 169], armor: [424, 94, 614, 251], ring2: [625, 95, 819, 169], gloves: [14, 175, 208, 254],
    runes: [626, 176, 818, 336], boots: [828, 175, 1012, 254], heirloom: [14, 262, 208, 336], heirloom2: [218, 262, 411, 336], belt: [422, 262, 615, 336], aura: [828, 262, 1012, 336]
  };
  const T = { stone: [50, 44, 38], stoneVar: 24, well: [26, 22, 19], wellVar: 10, hi: "rgba(232,205,160,.15)", lo: "rgba(0,0,0,.78)",
    carve: [66, 58, 49], ink: "rgba(201,160,110,.30)", webs: "rgba(232,224,206,.8)" };

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function noiseField(w, h, seed, scale) {
    const r = rng(seed), gw = Math.ceil(w / scale) + 2, gh = Math.ceil(h / scale) + 2, g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
      const fx = x / scale, fy = y / scale, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), i = iy * gw + ix;
      const a = g[i] + (g[i + 1] - g[i]) * sx, b = g[i + gw] + (g[i + gw + 1] - g[i + gw]) * sx;
      return a + (b - a) * sy;
    };
  }

  // Stone texture over the whole canvas; wells are darker. One pass, written into ImageData.
  function paintStone(ctx, w, h, t, wells, seed) {
    const n = [noiseField(w, h, seed, 90), noiseField(w, h, seed + 1, 28), noiseField(w, h, seed + 2, 7), noiseField(w, h, seed + 3, 2.2)];
    const crack = noiseField(w, h, seed + 9, 46), crackMask = noiseField(w, h, seed + 10, 120);
    const img = ctx.createImageData(w, h), d = img.data;
    const inWell = new Uint8Array(w * h);
    for (const [x0, y0, x1, y1] of wells) for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) inWell.fill(1, y * w + Math.max(0, x0 | 0), y * w + Math.min(w, x1 | 0));
    for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
      const v = n[0](x, y) * 0.45 + n[1](x, y) * 0.3 + n[2](x, y) * 0.17 + n[3](x, y) * 0.08 - 0.5;
      const c = Math.abs(crack(x, y) - 0.5) < 0.005 && crackMask(x, y) > 0.68 ? -9 : 0;
      const base = inWell[p] ? t.well : t.stone, k = (inWell[p] ? t.wellVar : t.stoneVar) * v * 2 + c;
      const o = p * 4;
      d[o] = base[0] + k; d[o + 1] = base[1] + k; d[o + 2] = base[2] + k * 1.05; d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  function bevel(ctx, x0, y0, x1, y1, lw, light, dark, inset) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = inset ? dark : light;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
    ctx.strokeStyle = inset ? light : dark;
    ctx.beginPath(); ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.stroke();
  }

  // Carved line art: drawn three times, a dark cut, a light lower lip, then the ink.
  function carve(ctx, t, s, draw, lw = 1.6) {
    ctx.save(); ctx.lineCap = ctx.lineJoin = "round";
    ctx.translate(s, s); ctx.strokeStyle = t.hi; ctx.lineWidth = lw; draw(); ctx.stroke();
    ctx.translate(-2 * s, -2 * s); ctx.strokeStyle = "rgba(0,0,0,.65)"; draw(); ctx.stroke();
    ctx.translate(s, s); ctx.strokeStyle = t.ink; ctx.lineWidth = lw * 0.7; draw(); ctx.stroke();
    ctx.restore();
  }
  // Raised relief: shadow below-right, light rim above-left, then the face.
  function relief(ctx, t, s, draw, box) {
    const [r, g, b] = t.carve;
    ctx.save();
    ctx.translate(1.5 * s, 2 * s); ctx.fillStyle = "rgba(0,0,0,.6)"; draw(); ctx.fill();
    ctx.translate(-2.5 * s, -3 * s); ctx.fillStyle = t.hi; draw(); ctx.fill();
    ctx.translate(s, s);
    if (box) {
      const gr = ctx.createLinearGradient(box[0], box[1], box[2] * 0.3 + box[0] * 0.7, box[3]);
      gr.addColorStop(0, `rgb(${r},${g},${b})`); gr.addColorStop(1, `rgb(${r * 0.62 | 0},${g * 0.62 | 0},${b * 0.62 | 0})`);
      ctx.fillStyle = gr;
    } else ctx.fillStyle = `rgb(${r},${g},${b})`;
    draw(); ctx.fill();
    ctx.restore();
  }

  function runeGlyph(ctx, x, y, k, i) {
    const g = [[[-1, -1], [1, -1], [0, 1]], [[0, -1], [0, 1], [1, 0]], [[-1, 1], [0, -1], [1, 1], [-0.5, 0], [0.5, 0]], [[-1, -1], [1, 1], [-1, 1], [1, -1]],
      [[0, -1], [0, 1], [-1, -0.3], [1, -0.3]], [[-1, -1], [-1, 1], [1, 0], [-1, -1]], [[1, -1], [-1, 0], [1, 1]], [[0, -1], [-1, 0.2], [0, 1], [1, 0.2], [0, -1]]][i % 8];
    ctx.moveTo(x + g[0][0] * k, y + g[0][1] * k);
    for (let j = 1; j < g.length; j++) ctx.lineTo(x + g[j][0] * k, y + g[j][1] * k);
  }

  function ring(ctx, cx, cy, rx, ry) { ctx.moveTo(cx + rx, cy); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); }

  const ART = {
    // Triple moon over a knot (weapon recess)
    moon(ctx, t, s, x0, y0, x1, y1) {
      const cx = (x0 + x1) / 2, cy = y0 + (y1 - y0) * 0.5, r = Math.min((y1 - y0) * 0.11, (x1 - x0) * 0.12);
      relief(ctx, t, s, () => {
        ctx.beginPath(); ring(ctx, cx, cy, r, r);
        for (const d of [-1, 1]) { const ox = cx + d * r * 2.05; ctx.moveTo(ox, cy - r); ctx.arc(ox, cy, r, -Math.PI / 2, Math.PI / 2, d > 0); ctx.arc(ox - d * r * 0.55, cy, r * 0.82, Math.PI / 2, -Math.PI / 2, d < 0); }
      });
      carve(ctx, t, s, () => {
        ctx.beginPath(); ring(ctx, cx, cy, r * 0.55, r * 0.55);
        for (const d of [-1, 1]) {
          ctx.moveTo(cx, cy + d * r * 1.3); ctx.quadraticCurveTo(cx - r * 1.1, cy + d * r * 2.4, cx, cy + d * r * 3.6); ctx.quadraticCurveTo(cx + r * 1.1, cy + d * r * 2.4, cx, cy + d * r * 1.3);
          ctx.moveTo(cx, cy + d * r * 1.8); ctx.lineTo(cx, cy + d * r * 3.0);
          ring(ctx, cx + d * r * 3.7, cy, r * 0.14, r * 0.14);
        }
      }, 1.4 * s);
    },
    // Waking Eye between rune bands (the old maiden carving)
    eye(ctx, t, s, x0, y0, x1, y1) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rw = Math.min((x1 - x0) * 0.17, (y1 - y0) * 0.4), rh = rw * 0.5;
      relief(ctx, t, s, () => { ctx.beginPath(); ctx.moveTo(cx - rw, cy); ctx.quadraticCurveTo(cx, cy - rh * 2, cx + rw, cy); ctx.quadraticCurveTo(cx, cy + rh * 2, cx - rw, cy); });
      carve(ctx, t, s, () => {
        ctx.beginPath(); ring(ctx, cx, cy, rh * 0.62, rh * 0.62); ring(ctx, cx, cy, rh * 0.22, rh * 0.22);
        ctx.moveTo(cx - rw * 1.22, cy); ctx.quadraticCurveTo(cx, cy - rh * 2.6, cx + rw * 1.22, cy); ctx.quadraticCurveTo(cx, cy + rh * 2.6, cx - rw * 1.22, cy);
      }, 1.3 * s);
      carve(ctx, t, s, () => {
        ctx.beginPath(); const k = rw * 0.18;
        for (let i = 0; i < 3; i++) { runeGlyph(ctx, cx - rw * (2.5 - i * 0.36), cy, k, i + 2); runeGlyph(ctx, cx + rw * (2.5 - i * 0.36), cy, k, i + 5); }
      }, 1.2 * s);
    },
    // The Labyrinth Sentinel carved in relief: a tall stone Atanho with one great eye under a brass crown,
    // stone tentacles fanning from its back and a glaive at its side. m = 1 holds the glaive on the right, -1 on the left.
    sentinel(ctx, t, s, x0, y0, x1, y1, sx, sy, m = 1, win = null) {
      const w = x1 - x0, h = y1 - y0, u = Math.min(w / 2.3, h / 1.12) * (win?.zoom || 1), cx = (x0 + x1) / 2,
        cy = win ? y0 + win.top * h + 0.55 * u : (y0 + y1) / 2 + 0.11 * u;
      if (win) s *= win.relief || 1;
      const P = (x, y) => [cx + m * x * u, cy + y * u];
      const [r, g, b] = t.carve, tone = k => `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
      const mass = (draw, top, bottom, k0, k1) => {
        ctx.save();
        ctx.translate(1.4 * s, 2 * s); ctx.fillStyle = "rgba(0,0,0,.6)"; draw(); ctx.fill();
        ctx.translate(-2.2 * s, -2.8 * s); ctx.fillStyle = t.hi; draw(); ctx.fill();
        ctx.translate(0.8 * s, 0.8 * s);
        const gr = ctx.createLinearGradient(0, cy + top * u, 0, cy + bottom * u); gr.addColorStop(0, tone(k0)); gr.addColorStop(1, tone(k1));
        ctx.fillStyle = gr; draw(); ctx.fill(); ctx.restore();
      };
      const line = (draw, lw = 1) => carve(ctx, t, s, () => { ctx.beginPath(); draw(); }, lw * s);
      const shape = pts => () => { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...P(...p))); ctx.closePath(); };
      // Tentacles: a tapered, segmented curl, traced from its root outwards
      const tentacle = (d, i) => {
        // rises from the upper back, arcs outward and droops at the tip, with a slow serpentine sway
        let x = 0.08, y = -0.29 + i * 0.035, a = -1.3 + i * 0.3;
        const pts = [];
        for (let k = 0; k <= 13; k++) { pts.push([x, y, 0.04 * (1 - k / 14) + 0.007]); a += 0.085 + Math.sin(k * 0.9 + i * 1.7) * 0.07; x += Math.cos(a) * 0.062; y += Math.sin(a) * 0.062; }
        const y0 = pts[0][1], top = Math.min(...pts.map(p => p[1])), k = top < -0.6 ? (y0 + 0.6) / (y0 - top) : 1;
        return pts.map(([px, py, wd]) => [d * px, y0 + (py - y0) * k, wd]);
      };
      const ribbon = pts => () => {
        ctx.beginPath();
        const side = sgn => pts.map(([x, y, wd], k) => { const [nx, ny] = pts[Math.min(k + 1, pts.length - 1)], [px, py] = pts[Math.max(k - 1, 0)], dx = nx - px, dy = ny - py, l = Math.hypot(dx, dy) || 1; return [x - dy / l * wd * sgn, y + dx / l * wd * sgn]; });
        const a = side(1), c = side(-1).reverse();
        [...a, ...c].forEach((p, k) => ctx[k ? "lineTo" : "moveTo"](...P(...p))); ctx.closePath();
      };
      const arms = [0, 1, 2, 3].flatMap(i => [tentacle(1, i), tentacle(-1, i)]);
      for (const pts of arms) {
        mass(ribbon(pts), -0.6, 0.3, 0.85, 0.6);
        line(() => { for (let k = 3; k < pts.length - 2; k += 3) { const [x, y, wd] = pts[k], [nx, ny] = pts[k + 1], dx = nx - x, dy = ny - y, l = Math.hypot(dx, dy) || 1; ctx.moveTo(...P(x - dy / l * wd, y + dx / l * wd)); ctx.lineTo(...P(x + dy / l * wd, y - dx / l * wd)); } }, 0.6);
      }
      // Ledge, pillar legs and their blocky feet
      mass(() => { ctx.beginPath(); const [a, c] = [P(-0.36, 0.38), P(0.36, 0.38)]; ctx.rect(Math.min(a[0], c[0]), a[1], Math.abs(c[0] - a[0]), 0.06 * u); }, 0.38, 0.44, 1, 0.75);
      for (const d of [-1, 1]) {
        mass(shape([[d * 0.04, 0.08], [d * 0.115, 0.08], [d * 0.105, 0.33], [d * 0.05, 0.33]]), 0.08, 0.33, 0.9, 0.65);
        mass(shape([[d * 0.025, 0.33], [d * 0.14, 0.33], [d * 0.15, 0.38], [d * 0.015, 0.38]]), 0.33, 0.38, 1, 0.8);
      }
      // The free arm hangs at its side
      mass(shape([[-0.15, -0.31], [-0.19, -0.28], [-0.205, -0.1], [-0.19, 0.04], [-0.155, 0.04], [-0.16, -0.1], [-0.13, -0.24]]), -0.31, 0.04, 1, 0.7);
      // Tall torso, narrowing to the waist
      const torso = () => { ctx.beginPath(); ctx.moveTo(...P(-0.1, -0.365)); ctx.quadraticCurveTo(...P(-0.17, -0.36), ...P(-0.165, -0.29)); ctx.lineTo(...P(-0.09, 0.1)); ctx.lineTo(...P(0.09, 0.1)); ctx.lineTo(...P(0.165, -0.29)); ctx.quadraticCurveTo(...P(0.17, -0.36), ...P(0.1, -0.365)); ctx.closePath(); };
      mass(torso, -0.37, 0.1, 1.15, 0.72);
      // The glaive: a long haft with brass bands and a curved blade, gripped by the other arm
      mass(shape([[0.215, 0.38], [0.235, 0.38], [0.235, -0.5], [0.215, -0.5]]), -0.5, 0.38, 0.9, 0.7);
      mass(shape([[0.205, -0.48], [0.27, -0.53], [0.3, -0.6], [0.275, -0.68], [0.245, -0.6], [0.2, -0.54]]), -0.68, -0.48, 1.2, 0.85);
      mass(shape([[0.15, -0.31], [0.19, -0.29], [0.22, -0.18], [0.245, -0.1], [0.215, -0.07], [0.18, -0.15], [0.135, -0.25]]), -0.31, -0.07, 1.1, 0.75);
      // Head: a smooth dome with a brass crown
      const head = () => { ctx.beginPath(); ctx.ellipse(...P(0, -0.44), 0.075 * u, 0.082 * u, 0, 0, Math.PI * 2); };
      mass(head, -0.52, -0.36, 1.2, 0.85);
      ctx.save(); ctx.fillStyle = t.ink;
      for (const x of [-0.05, -0.017, 0.017, 0.05]) { ctx.beginPath(); ctx.moveTo(...P(x - 0.012, -0.505)); ctx.lineTo(...P(x, -0.55)); ctx.lineTo(...P(x + 0.012, -0.505)); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      line(() => {
        ctx.moveTo(...P(-0.068, -0.49)); ctx.quadraticCurveTo(...P(0, -0.475), ...P(0.068, -0.49));                       // crown band
        ctx.moveTo(...P(0.034, -0.44)); ctx.ellipse(...P(0, -0.44), 0.034 * u, 0.034 * u, 0, 0, Math.PI * 2);              // the great eye
        ctx.moveTo(...P(0.026, -0.15)); ctx.ellipse(...P(0, -0.15), 0.06 * u, 0.06 * u, 0, 0, Math.PI * 2);                // Atanho rings on the chest
        ctx.moveTo(...P(0.03, -0.15)); ctx.ellipse(...P(0, -0.15), 0.03 * u, 0.03 * u, 0, 0, Math.PI * 2);
        ctx.moveTo(...P(-0.098, 0.04)); ctx.lineTo(...P(0.098, 0.04)); ctx.moveTo(...P(-0.094, 0.075)); ctx.lineTo(...P(0.094, 0.075)); // brass waist band
        ctx.moveTo(...P(-0.13, -0.3)); ctx.lineTo(...P(-0.09, -0.25)); ctx.lineTo(...P(-0.1, -0.2));                      // cracked seams
        ctx.moveTo(...P(0.08, -0.06)); ctx.lineTo(...P(0.05, -0.02)); ctx.lineTo(...P(0.055, 0.02));
        ctx.moveTo(...P(0.215, -0.2)); ctx.lineTo(...P(0.235, -0.2)); ctx.moveTo(...P(0.215, 0.15)); ctx.lineTo(...P(0.235, 0.15)); // haft bands
      }, 1);
      // a dull ember in the eye and the chest ring
      ctx.fillStyle = "rgba(201,140,80,.5)";
      for (const [y, rr] of [[-0.44, 0.017], [-0.15, 0.014]]) { ctx.beginPath(); ctx.ellipse(...P(0, y), rr * u, rr * u, 0, 0, Math.PI * 2); ctx.fill(); }
    },
    // The Colossus: only its vast head rises out of the dark at the back of the recess, cut off at the neck by the floor.
    // One great eye, a brass crown of spikes and a gear. It peers in from behind the outer wall, turned toward the doll.
    colossus(ctx, t, s, x0, y0, x1, y1) {
      const V = { k: .4, ox: .26, tilt: -.2, eye: -.22, lift: .85, dark: .5, lum: .78 };
      const w = x1 - x0, h = y1 - y0, r = Math.min(w * V.k, h * V.k * .47), ry = r * 1.02;
      const cx = (x0 + x1) / 2 + V.ox * w, cy = y1 - ry * V.lift - r * .18;
      const [cr, cg, cb] = t.carve, tone = k => `rgb(${Math.min(255, cr * k * V.lum) | 0},${Math.min(255, cg * k * V.lum) | 0},${Math.min(255, cb * k * V.lum) | 0})`;
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
      ctx.translate(cx, cy); ctx.rotate(V.tilt);
      const mass = (draw, top, bottom, k0, k1) => {
        ctx.save();
        ctx.translate(1.4 * s, 2 * s); ctx.fillStyle = "rgba(0,0,0,.6)"; draw(); ctx.fill();
        ctx.translate(-2.2 * s, -2.8 * s); ctx.fillStyle = t.hi; draw(); ctx.fill();
        ctx.translate(.8 * s, .8 * s);
        const gr = ctx.createLinearGradient(0, top, 0, bottom); gr.addColorStop(0, tone(k0)); gr.addColorStop(1, tone(k1));
        ctx.fillStyle = gr; draw(); ctx.fill(); ctx.restore();
      };
      const line = (draw, lw = 1) => carve(ctx, t, s, () => { ctx.beginPath(); draw(); }, lw * s);
      // the neck, running down into the floor
      mass(() => { ctx.beginPath(); ctx.moveTo(-r * .55, r * .6); ctx.quadraticCurveTo(-r * .5, r * 1.6, -r * .62, r * 3); ctx.lineTo(r * .62, r * 3); ctx.quadraticCurveTo(r * .5, r * 1.6, r * .55, r * .6); ctx.closePath(); }, 0, r * 2, .8, .45);
      // crown: gear behind, spikes, band
      const gear = () => { ctx.beginPath(); for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, rr = (i % 2 ? .2 : .26) * r; ctx.lineTo(Math.cos(a) * rr, -ry * 1.22 + Math.sin(a) * rr); } ctx.closePath(); };
      mass(gear, -ry * 1.5, -ry * .95, 1.05, .7);
      const spikes = () => { ctx.beginPath(); for (let i = 0; i < 7; i++) { const k = i / 6 - .5, x = k * r * 1.45, b = -ry * .8 - Math.cos(k * 2.2) * r * .12, hh = r * (.62 - Math.abs(k) * .7); if (i === 3) continue; ctx.moveTo(x - r * .07, b); ctx.lineTo(x, b - hh); ctx.lineTo(x + r * .07, b); ctx.closePath(); } };
      mass(spikes, -ry * 1.4, -ry * .75, 1.1, .75);
      // the dome
      const dome = () => { ctx.beginPath(); ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2); };
      mass(dome, -ry, ry, 1.15, .55);
      const band = () => { ctx.beginPath(); ctx.ellipse(0, -ry * .78, r * .82, r * .17, 0, Math.PI, 0); ctx.ellipse(0, -ry * .66, r * .86, r * .17, 0, 0, Math.PI, true); ctx.closePath(); };
      mass(band, -ry * .95, -ry * .5, 1.25, .85);
      // the great eye: a deep socket with a dull ember
      const ex = V.eye * r, ey = r * .08;
      ctx.fillStyle = "rgba(6,5,4,.92)"; ctx.beginPath(); ctx.ellipse(ex, ey, r * .42, r * .44, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = t.hi; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.ellipse(ex, ey, r * .45, r * .47, 0, .2, Math.PI - .2); ctx.stroke();
      const em = ctx.createRadialGradient(ex, ey, 0, ex, ey, r * .2); em.addColorStop(0, "rgba(214,150,80,.55)"); em.addColorStop(1, "rgba(214,150,80,0)");
      ctx.fillStyle = em; ctx.beginPath(); ctx.arc(ex, ey, r * .2, 0, Math.PI * 2); ctx.fill();
      line(() => {
        ctx.moveTo(ex + r * .2, ey); ctx.ellipse(ex, ey, r * .2, r * .2, 0, 0, Math.PI * 2);          // iris ring
        ctx.moveTo(ex - r * .62, ey - r * .42); ctx.quadraticCurveTo(ex, ey - r * .7, ex + r * .62, ey - r * .42); // heavy brow over the eye
        ctx.moveTo(-r * .62, -ry * .55); ctx.lineTo(-r * .72, -r * .3); ctx.lineTo(-r * .66, -r * .2); ctx.lineTo(-r * .82, r * .05); // cracked seam
        for (let i = 0; i < 6; i++) { const x = (-.6 + i * .24) * r; ctx.moveTo(x + r * .03, -ry * .72); ctx.arc(x, -ry * .72, r * .03, 0, Math.PI * 2); } // rivets on the band
        ctx.moveTo(r * .07, -ry * 1.22); ctx.arc(0, -ry * 1.22, r * .07, 0, Math.PI * 2);              // gear hub
      }, 1);
      ctx.restore();
      // the dark it rises from: a soft scrim up from the floor, so the neck fades out
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
      const top = cy - ry * .2, gr = ctx.createLinearGradient(0, top, 0, y1);
      gr.addColorStop(0, "rgba(14,12,10,0)"); gr.addColorStop(1, `rgba(14,12,10,${V.dark + .3})`);
      ctx.fillStyle = gr; ctx.fillRect(x0, top, w, y1 - top);
      ctx.restore();
    },
    // Circle seal with a hexagram and a rune band (armour recess)
    seal(ctx, t, s, x0, y0, x1, y1) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.min(x1 - x0, y1 - y0) * 0.42;
      carve(ctx, t, s, () => {
        ctx.beginPath(); ring(ctx, cx, cy, R, R); ring(ctx, cx, cy, R * 0.82, R * 0.82); ring(ctx, cx, cy, R * 0.62, R * 0.62);
        for (const o of [-Math.PI / 2, Math.PI / 2]) for (let i = 0; i <= 3; i++) { const a = o + i * 2 * Math.PI / 3; ctx[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62); }
        ring(ctx, cx, cy, R * 0.16, R * 0.16);
        for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; ring(ctx, cx + Math.cos(a) * R * 0.91, cy + Math.sin(a) * R * 0.91, R * 0.075, R * 0.075); }
      }, 1.5 * s);
      carve(ctx, t, s, () => { ctx.beginPath(); for (let i = 0; i < 18; i++) { if (i % 3 === 0) continue; const a = -Math.PI / 2 + i * Math.PI / 9; runeGlyph(ctx, cx + Math.cos(a) * R * 0.91, cy + Math.sin(a) * R * 0.91, R * 0.04, i); } }, 1 * s);
    }
  };

  function rivet(ctx, x, y, r) {
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.beginPath(); ctx.arc(x + r * 0.4, y + r * 0.5, r, 0, 7); ctx.fill();
    ctx.fillStyle = "#4a443d"; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(230,215,190,.35)"; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, 7); ctx.fill();
  }

  // Old, wispy cobweb anchored in a corner of a rect. corner: "tl" | "tr" | "bl" | "br". size in px.
  // Threads are faint and uneven, many are broken, the rings sag under gravity and torn strands hang loose.
  function web(ctx, x, y, size, corner, color, seed) {
    const r = rng(seed), dx = corner[1] === "l" ? 1 : -1, dy = corner[0] === "t" ? 1 : -1;
    const m = /rgba?\(([^)]+)\)/.exec(color), [cr, cg, cb, ca = 1] = m[1].split(",").map(Number);
    const ink = a => `rgba(${cr},${cg},${cb},${(ca * a).toFixed(3)})`;
    const spokes = [[0.02, size * (0.9 + r() * 0.15)]];
    for (let i = 1; i < 6; i++) spokes.push([(Math.PI / 2) * (i + (r() - 0.5) * 0.6) / 6, size * (0.6 + r() * 0.45)]);
    spokes.push([Math.PI / 2 - 0.02, size * (0.85 + r() * 0.15)]);
    const pt = (a, l) => [x + dx * Math.cos(a) * l, y + dy * Math.sin(a) * l];
    ctx.save(); ctx.lineCap = "round";
    const lwk = Math.min(1.8, Math.max(1, size / 55)), thread = (draw, a, w) => { ctx.beginPath(); draw(); ctx.strokeStyle = ink(a); ctx.lineWidth = w * lwk; ctx.stroke(); };
    // spokes, some snapped short
    for (const [a, l] of spokes) {
      const len = r() < 0.2 ? l * (0.45 + r() * 0.3) : l, p = pt(a, len), sag = len * 0.05 * r();
      thread(() => { ctx.moveTo(x, y); ctx.quadraticCurveTo((x + p[0]) / 2, (y + p[1]) / 2 + sag, ...p); }, 0.35 + r() * 0.45, 0.45 + r() * 0.4);
    }
    // sagging rings, unevenly spaced, a quarter of the strands broken or missing
    let f = 0.12;
    while (f < 0.95) {
      for (let i = 0; i < spokes.length - 1; i++) {
        if (r() < 0.24) continue;
        const [aa, la] = spokes[i], [ab, lb] = spokes[i + 1], ff = f * (0.94 + r() * 0.1);
        const p = pt(aa, la * ff), q = pt(ab, lb * ff), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        const droop = Math.hypot(q[0] - p[0], q[1] - p[1]) * (0.18 + r() * 0.22);
        const hx = (x - mx) * 0.12;                            // pulled slightly toward the hub, then down
        thread(() => { ctx.moveTo(...p); ctx.quadraticCurveTo(mx + hx, my + droop, ...q); }, 0.18 + r() * 0.4, 0.35 + r() * 0.35);
      }
      f += 0.08 + r() * 0.1;
    }
    // torn strands hanging down from the outer threads
    for (let i = 0; i < 3 + (r() * 3 | 0); i++) {
      const [a, l] = spokes[1 + (r() * (spokes.length - 2) | 0)], p = pt(a, l * (0.55 + r() * 0.4)), hang = size * (0.12 + r() * 0.3), sway = (r() - 0.5) * size * 0.12;
      thread(() => { ctx.moveTo(...p); ctx.bezierCurveTo(p[0] + sway, p[1] + hang * 0.4, p[0] - sway, p[1] + hang * 0.7, p[0] + sway * 0.5, p[1] + hang); }, 0.2 + r() * 0.3, 0.4);
    }
    // a soft film of dust where the threads gather in the corner
    const g = ctx.createRadialGradient(x, y, 0, x, y, size * 0.55);
    g.addColorStop(0, ink(0.16)); g.addColorStop(1, ink(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, size * 0.55, dx > 0 ? (dy > 0 ? 0 : -Math.PI / 2) : (dy > 0 ? Math.PI / 2 : Math.PI), dx > 0 ? (dy > 0 ? Math.PI / 2 : 0) : (dy > 0 ? Math.PI : Math.PI * 1.5)); ctx.closePath(); ctx.fill();
    ctx.restore();
  }


  function drawStone(ctx, w, h, seed = 7) {
    const t = T, sx = w / W0, sy = h / H0, s = Math.min(sx, sy);
    paintStone(ctx, w, h, t, PANELS.map(p => [p.r[0] * sx, p.r[1] * sy, p.r[2] * sx, p.r[3] * sy]), seed);
    // darken toward the edges of the frame
    ctx.save(); ctx.globalCompositeOperation = "multiply";
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.6); vg.addColorStop(0, "#fff"); vg.addColorStop(1, "#9a9a9a");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h); ctx.restore();
    bevel(ctx, 1, 1, w - 1, h - 1, 2 * s, t.hi, t.lo, false);
    for (const p of PANELS) {
      const x0 = p.r[0] * sx, y0 = p.r[1] * sy, x1 = p.r[2] * sx, y1 = p.r[3] * sy, m = 3.2 * s;
      // raised moulding around each recess, the recess bevel, then its inner shadow
      bevel(ctx, x0 - m, y0 - m, x1 + m, y1 + m, 1.4 * s, t.hi, t.lo, false);
      bevel(ctx, x0 - m * 0.4, y0 - m * 0.4, x1 + m * 0.4, y1 + m * 0.4, 1 * s, "rgba(0,0,0,.5)", t.hi, false);
      bevel(ctx, x0 + 1, y0 + 1, x1 - 1, y1 - 1, 2.4 * s, t.hi, t.lo, true);
      const recessShadow = () => {
        ctx.shadowColor = "rgba(0,0,0,.85)"; ctx.shadowBlur = 10 * s; ctx.shadowOffsetX = 2 * s; ctx.shadowOffsetY = 3 * s;
        ctx.strokeStyle = "#000"; ctx.lineWidth = 8 * s; ctx.strokeRect(x0 - 4 * s, y0 - 4 * s, x1 - x0 + 8 * s, y1 - y0 + 8 * s);
      };
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); recessShadow(); ctx.restore();
      for (const [x, y] of [[x0 - m * 1.9, y0 - m * 1.9], [x1 + m * 1.9, y0 - m * 1.9], [x0 - m * 1.9, y1 + m * 1.9], [x1 + m * 1.9, y1 + m * 1.9]]) rivet(ctx, x, y, 1.5 * s);
      if (p.art && p.window) {
        // seen through the recess: clipped to it, with the recess's inner shadow cast back over the art
        ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
        ART[p.art](ctx, t, s, x0, y0, x1, y1, sx, sy, p.m, p.window); recessShadow(); ctx.restore();
      } else if (p.art) ART[p.art](ctx, t, s, x0, y0, x1, y1, sx, sy, p.m);
    }
    // keystone at the top centre
    const kx = 517 * sx; ctx.save();
    ctx.beginPath(); ctx.moveTo(kx - 22 * s, 0); ctx.lineTo(kx + 22 * s, 0); ctx.lineTo(kx + 12 * s, 9 * s); ctx.lineTo(kx, 12 * s); ctx.lineTo(kx - 12 * s, 9 * s); ctx.closePath();
    ctx.fillStyle = `rgb(${t.carve.join(",")})`; ctx.fill(); ctx.strokeStyle = t.lo; ctx.lineWidth = 1.2 * s; ctx.stroke(); ctx.restore();
    rivet(ctx, kx, 5 * s, 2 * s);
  }

  // Effects above the worn items: a few old cobwebs strung across the corners of some slots, always the same.
  const WEBS = [[SLOTS.weapon[0], SLOTS.weapon[1], 82, "tl"], [SLOTS.offhand[2], SLOTS.offhand[1], 68, "tr"], [SLOTS.armor[0], SLOTS.armor[3], 58, "bl"],
    [SLOTS.gloves[0], SLOTS.gloves[3], 34, "bl"], [SLOTS.belt[2], SLOTS.belt[3], 40, "br"], [0, H0, 40, "bl"], [W0, H0, 40, "br"]];
  function drawFx(ctx, w, h, seed = 7) {
    const sx = w / W0, sy = h / H0, s = Math.min(sx, sy);
    WEBS.forEach(([x, y, size, corner], i) => web(ctx, x * sx, y * sy, size * s, corner, T.webs, seed + 11 + i));
  }

  // Paint into a canvas the size of #paperdoll and hand it to CSS as a data URL. Not a blob URL: Firefox
  // blocks a stylesheet from loading blob:null images when the game runs from a file:// page.
  function paint(doll, prop, w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    doll.style.setProperty(prop, `url("${c.toDataURL()}")`);
  }
  let size = "";
  function render(doll) {
    const box = doll.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.min(3200, Math.round(box.width * dpr)), h = Math.min(1200, Math.round(box.height * dpr));
    if (w < 50 || h < 20) return;
    const key = w + "x" + h;
    if (key !== size) { size = key; paint(doll, "--doll-stone", w, h, drawStone); paint(doll, "--doll-fx", w, h, drawFx); }
  }
  function start() {
    const doll = document.getElementById("paperdoll");
    if (!doll) return;
    let timer = 0;
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => render(doll), 120); }).observe(doll);
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
