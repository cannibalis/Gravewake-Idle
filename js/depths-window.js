// ----- Labyrinth Depths: the Temple window (Delver's Chart) -----
// A fixed window over the Labyrinth, under the Hero Bar: Dread and Souls on the left, the board in the middle,
// the bosses on the right, the hand (or the run in progress) along the bottom. Rebuilt only when what it shows changes.
const DW_RARITY = { Normal: "#c8c0b2", Magic: "#8888ff", Rare: "#e9d468", Unique: "#ef912e" },
    DW_ROMAN = ["", "I", "II", "III"],
    DW_INK = "#d9c39a", DW_SEAM = "#9c3b2c", DW_LEGAL = "#c9493a", DW_DOOR = "#9d86b8";
const dwLayouts = {};
const dwLayout = board => dwLayouts[board.seed] ||= depthsLayout(board);

function dwGlyph(key, x, y, size, color, width = 1.6) {
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size / 32).toFixed(3)})" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" style="color:${color}">${DEPTHS_GLYPHS[key]}</g>`
}
const dwSmallGlyph = (key, color, size = 22) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="dw-g">${DEPTHS_GLYPHS[key]}</svg>`;

function dwDefs() {
    return `<defs>
    <filter id="dwAura" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.2"/></filter>
    <filter id="dwGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="dwSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
    <radialGradient id="dwCandle"><stop offset="0" stop-color="${DW_LEGAL}" stop-opacity=".34"/><stop offset=".7" stop-color="${DW_LEGAL}" stop-opacity=".08"/><stop offset="1" stop-color="${DW_LEGAL}" stop-opacity="0"/></radialGradient>
    <radialGradient id="dwLamp" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".22"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
    <radialGradient id="dwCur"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
    <pattern id="dwHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v5" stroke="#7c6a52" stroke-width=".7" opacity=".55"/></pattern>
    </defs>`
}

// One room, drawn the same on the board and in the hand: an inked plate, its glyph, a rarity corner, its tier.
function dwTile(key, x, y, w, h, { tier = 1, powered = false } = {}) {
    const color = DW_RARITY[DEPTHS_ROOMS[key].rarity], g = Math.min(w, h) * .58;
    return `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="#2e2519" stroke="${DW_INK}" stroke-opacity=".75" stroke-width="1.3"/>`
        + `<rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" fill="none" stroke="${DW_INK}" stroke-opacity=".25" stroke-width=".8"/>`
        + dwGlyph(DEPTHS_ROOMS[key].glyph, x + (w - g) / 2, y + (h - g) / 2, g, DW_INK, 1.5)
        + `<path d="M${x + 4} ${y + 4}h7l-7 7z" fill="${color}" opacity=".9"/>`
        + (tier > 1 ? `<text x="${x + w - 6}" y="${y + h - 5}" class="dw-tier">${DW_ROMAN[tier]}</text>` : "")
        + (powered ? `<path d="M${x + w - 9} ${y + 4}l-3 5h2.8l-2 4.4" fill="none" stroke="#9fd8f0" stroke-width="1.5" stroke-linecap="round" filter="url(#dwGlow)"/>` : "")
}

function dwMedallion(cx, cy, m, key, ink, fill, on, ring) {
    return `<circle cx="${cx}" cy="${cy}" r="${m / 2 + 3}" fill="#0a0908"/><circle cx="${cx}" cy="${cy}" r="${m / 2 + 2}" fill="#3a332b"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${m / 2 - 2}" fill="${fill}" stroke="#000" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="${m / 2 + 2}" fill="none" stroke="${on ? "#a07a3c" : "#4a4036"}" stroke-width="1"/>`
        + (ring ? `<circle cx="${cx}" cy="${cy}" r="${m / 2 + 6}" fill="none" stroke="${ring}" stroke-width="1.6" opacity=".9" filter="url(#dwGlow)"/>` : "")
        + dwGlyph(key, cx - m * .32, cy - m * .34, m * .64, ink, 1.7)
}

// Rooms still needed to reach each chamber (and the door): the shortest walk over free cells from a joined room.
function dwRoomsNeeded(layout, rooms, target) {
    const open = dbOpen(layout), dist = dbReach(rooms), seen = {}, queue = [];
    Object.keys(dist).forEach(v => { seen[v] = 0; queue.push(Number(v)) });
    if (seen[target] === 0) return 0;
    while (queue.length) {
        const v = queue.shift();
        for (const u of dbNbr(v)) {
            if (seen[u] !== undefined || !open[u] || rooms[u] || u === DB_ENTRY || layout.altars.includes(u) || (u === DB_DOOR && target !== DB_DOOR)) continue;
            seen[u] = seen[v] + 1;
            if (u === target) return seen[u];
            queue.push(u)
        }
    }
    return null
}

// The view: planning a board, or watching a run.
function dwState() {
    const run = player.mapRun?.depths, board = run ? null : player.depths.board;
    if (!run && !board) return null;
    const src = run ? run.board : board;
    if (!src) return null;
    const layout = dwLayout(src), rooms = src.rooms || {}, summary = dbSummary({ ...layout, doorOpen: src.doorOpen }, rooms);
    return { run, board, src, layout, rooms, summary, bosses: src.bosses, grafts: src.grafts || {} }
}

function dwBoardSvg(view, cell) {
    const { layout, rooms, summary, run } = view, gap = Math.round(cell / 7), N = DB_N,
        pad = cell * 1.2, padT = cell * (view.src.doorOpen ? 2.4 : 1.75), padB = cell * 1.0, SX = 150,
        W = N * cell + (N - 1) * gap + pad * 2 + SX * 2, H = N * cell + (N - 1) * gap + padT + padB,
        P = v => [SX + pad + dbCol(v) * (cell + gap), padT + dbRow(v) * (cell + gap)],
        open = dbOpen(layout), board = view.board;
    // Legal cells for the picked room, and a Long Corridor's partner cells once its first cell is chosen.
    const key = board && board.hand[depthsUi.selected];
    let legal = [];
    if (key) {
        const found = dbLegal(layout, rooms, key);
        // A Long Corridor: first the cells that join the board, then (once one is chosen) the cells that finish it.
        const joins = v => dbNbr(v).some(u => (rooms[u] || u === DB_ENTRY) && dbLinked("corridor", dbKeyAt(rooms, u)));
        legal = DEPTHS_ROOMS[key].cells !== 2 ? found : depthsUi.anchor !== null ? found.filter(p => p.includes(depthsUi.anchor)).flat().filter(v => v !== depthsUi.anchor) : [...new Set(found.flat())].filter(joins)
    }
    // Mid-run: which rooms are cleared, which one you are in.
    const stages = run?.stages || [], cur = run ? stages[run.stage] : null,
        doneCells = new Set(stages.slice(0, run?.stage || 0).filter(s => !s.boss).flatMap(s => summary.cellsOf(s.cell))),
        curCells = new Set(cur && !cur.boss ? summary.cellsOf(cur.cell) : []);
    const bx = SX + pad - gap * 1.5, by = padT - gap * 1.5, bw = N * cell + (N + 2) * gap;
    let s = `<svg class="dw-board" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${dwDefs()}`;
    s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bw}" fill="#231c14"/><rect x="${bx}" y="${by}" width="${bw}" height="${bw}" fill="url(#dwLamp)"/>`;
    s += `<rect x="${bx + 4}" y="${by + 4}" width="${bw - 8}" height="${bw - 8}" fill="none" stroke="${DW_INK}" stroke-opacity=".5" stroke-width="1.2"/><rect x="${bx + 8}" y="${by + 8}" width="${bw - 16}" height="${bw - 16}" fill="none" stroke="${DW_INK}" stroke-opacity=".25"/>`;
    for (let v = 0; v < N * N; v++) {
        const [x, y] = P(v);
        if (!open[v]) { s += `<rect x="${x + 3}" y="${y + 3}" width="${cell - 6}" height="${cell - 6}" fill="url(#dwHatch)"/>`; continue }
        if (rooms[v] || v === DB_ENTRY || v === DB_DOOR) continue;
        const isLegal = legal.includes(v), altar = layout.altars.includes(v);
        s += `<g ${board ? `data-depths="cell" data-cell="${v}"` : ""} class="dw-cell${isLegal ? " legal" : ""}"><rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#000" fill-opacity="0"/><rect x="${x + .5}" y="${y + .5}" width="${cell - 1}" height="${cell - 1}" fill="none" stroke="${DW_INK}" stroke-opacity=".16"/><circle cx="${x + cell / 2}" cy="${y + cell / 2}" r="1" fill="${DW_INK}" opacity=".3"/>`;
        if (isLegal) s += `<g class="dw-pulse"><rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${DW_LEGAL}" opacity=".07"/><rect x="${x + 3.5}" y="${y + 3.5}" width="${cell - 7}" height="${cell - 7}" rx="3" fill="none" stroke="${DW_LEGAL}" stroke-width="6" opacity=".42" filter="url(#dwAura)"/><rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="url(#dwCandle)" opacity=".7"/></g>`;
        if (v === depthsUi.anchor) s += `<rect x="${x + 1}" y="${y + 1}" width="${cell - 2}" height="${cell - 2}" fill="none" stroke="#ffd27a" stroke-width="1.6"/>`;
        if (altar) s += dwGlyph("altar", x + cell * .2, y + cell * .14, cell * .6, "#9c8f7b") + `<text x="${x + cell / 2}" y="${y + cell - 4}" class="dw-cap">Bone Altar</text>`;
        s += `</g>`
    }
    // Seams between joined rooms (dashed red ink), dim ahead of you mid-run.
    const lit = v => !run || v === DB_ENTRY || doneCells.has(v) || curCells.has(v);
    const joined = (a, b) => (rooms[a]?.pair === b) || ((rooms[a] || a === DB_ENTRY) && (rooms[b] || b === DB_ENTRY) && dbLinked(dbKeyAt(rooms, a), dbKeyAt(rooms, b)));
    for (const v of [...Object.keys(rooms).map(Number), DB_ENTRY]) {
        for (const u of [v + 1, v + N]) {
            if (u >= N * N || (u === v + 1 && dbCol(v) === N - 1) || !rooms[u] && u !== DB_ENTRY) continue;
            if (rooms[v]?.pair === u || summary.dist[v] === undefined || summary.dist[u] === undefined || !joined(v, u)) continue;
            const [x, y] = P(v), op = lit(v) && lit(u) ? 1 : .3;
            s += u === v + N ? `<path d="M${x + cell / 2} ${y + cell - 2}v${gap + 4}" stroke="${DW_SEAM}" stroke-width="2" stroke-dasharray="3 2" opacity="${op}"/>`
                : `<path d="M${x + cell - 2} ${y + cell / 2}h${gap + 4}" stroke="${DW_SEAM}" stroke-width="2" stroke-dasharray="3 2" opacity="${op}"/>`
        }
    }
    // Rooms.
    const tiers = dbTiers(rooms);
    for (const [k, room] of Object.entries(rooms)) {
        if (room.part) continue;
        const v = Number(k), other = room.pair, cells = other !== undefined ? [v, other].sort((a, b) => a - b) : [v],
            [x0, y0] = P(cells[0]), [x1, y1] = P(cells[cells.length - 1]),
            w = x1 - x0 + cell, h = y1 - y0 + cell, t = tiers[v] || { tier: 1 }, playKey = dbRoomKey(rooms, v),
            state = !run ? "" : curCells.has(v) ? "cur" : doneCells.has(v) ? "done" : summary.dist[v] === undefined ? "off" : "wait",
            tip = `${DEPTHS_ROOMS[playKey].name}${t.tier > 1 ? ` · Tier ${DW_ROMAN[t.tier]}` : ""}${t.powered ? " · Powered" : ""}\n${DEPTHS_ROOM_TEXT[playKey](t.tier).join("\n")}${board ? "\nRight-click to pick it back up." : ""}`;
        if (state === "cur") s += `<rect x="${x0 - 14}" y="${y0 - 14}" width="${w + 28}" height="${h + 28}" fill="url(#dwCur)"/>`;
        s += `<g ${board ? `data-depths="cell" data-cell="${v}"` : ""} data-tip="${escapeHtml(tip)}" class="dw-room" ${state === "wait" || state === "off" || (!run && summary.dist[v] === undefined) ? 'opacity=".38"' : ""}>${dwTile(playKey, x0, y0, w, h, { tier: t.tier, powered: t.powered })}`;
        if (state === "cur") {
            const stage = cur, pct = stage.monsters ? run.stageKills / stage.monsters : 0;
            s += `<rect x="${x0 - 1.5}" y="${y0 - 1.5}" width="${w + 3}" height="${h + 3}" fill="none" stroke="#ffd27a" stroke-width="1.6"/><rect x="${x0 + 5}" y="${y0 + h - 7}" width="${w - 10}" height="3" fill="#000" opacity=".7"/><rect x="${x0 + 5}" y="${y0 + h - 7}" width="${((w - 10) * pct).toFixed(1)}" height="3" fill="#ffd27a"/>`
        }
        if (state === "done") s += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#e2ad47" opacity=".07"/><path d="M${x0 + 5} ${y0 + h - 10}l3 3 6-6.5" fill="none" stroke="#a8c79a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
        s += `</g>`
    }
    // The Entry.
    { const [x, y] = P(DB_ENTRY); s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#2a2116"/><rect x="${x + .5}" y="${y + .5}" width="${cell - 1}" height="${cell - 1}" fill="none" stroke="#c58a2e"/>${dwGlyph("entry", x + cell * .2, y + cell * .14, cell * .6, "#e2ad47")}<text x="${x + cell / 2}" y="${y + cell + 17}" class="dw-label" fill="#e2ad47">Entry</text>` }
    // The Sealed Door, and Eriadre behind it once it is open.
    {
        const [x, y] = P(DB_DOOR), pts = player.depths.pinnacle;
        if (view.src.doorOpen) {
            const m = cell * .9, cx = x + cell / 2, cy = y - gap - m / 2 - 8, reached = summary.door;
            s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#21182c"/><rect x="${x + .5}" y="${y + .5}" width="${cell - 1}" height="${cell - 1}" fill="none" stroke="#c7a3ee" stroke-width="1.4"/><rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#c7a3ee" opacity=".12" filter="url(#dwSoft)"/>${dwGlyph("entry", x + cell * .2, y + cell * .14, cell * .6, "#d9c2f5")}`;
            s += dwMedallion(cx, cy, m, "queen", "#d9c2f5", "#2a1b38", reached, run && cur?.kind === "eriadre" ? "#ffd27a" : null)
                + `<text x="${cx}" y="${cy - m / 2 - 24}" class="dw-label" fill="#e6d6fa">Eriadre</text><text x="${cx}" y="${cy - m / 2 - 8}" class="dw-sub" fill="${reached ? "#a8c79a" : "#c9a27a"}">${reached ? "Reached" : "The door is open"}</text>`
        } else s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#18131d"/><rect x="${x + .5}" y="${y + .5}" width="${cell - 1}" height="${cell - 1}" fill="none" stroke="#5e4c72"/>${dwGlyph("door", x + cell * .2, y + cell * .16, cell * .6, DW_DOOR)}<text x="${x + cell / 2}" y="${y - cell * .78}" class="dw-label" fill="${DW_DOOR}">The Sealed Door</text><text x="${x + cell / 2}" y="${y - cell * .43}" class="dw-sub" fill="#86769a">${pts} of ${DEPTHS_PINNACLE_POINTS} to open</text>`
    }
    // Boss chambers, off the rim.
    layout.chambers.forEach((c, i) => {
        const [x, y] = P(c), m = cell * .86, side = dbSide(c), boss = view.bosses[i], graft = view.grafts[i] || {},
            name = (graft.uber ? `Uber ${depthsBosses[graft.uber].name}` : depthsBosses[boss].name).split(",")[0],
            reached = summary.reached[i], def = depthsBosses[graft.uber || boss],
            cx = side === "left" ? x - gap * 2 - m / 2 - 4 : side === "right" ? x + cell + gap * 2 + m / 2 + 4 : x + cell / 2,
            cy = side === "top" ? y - gap * 2 - m / 2 - 4 : y + cell / 2,
            [px, py] = side === "left" ? [x - gap * 2 - 4, y + cell / 2] : side === "right" ? [x + cell, y + cell / 2] : [x + cell / 2, y - gap * 2 - 4];
        s += side === "top" ? `<rect x="${px - 5}" y="${py}" width="10" height="${gap * 2 + 4}" fill="#0c0b09" stroke="#3a332b"/>` : `<rect x="${px}" y="${py - 5}" width="${gap * 2 + 4}" height="10" fill="#0c0b09" stroke="#3a332b"/>`;
        if (reached) s += side === "top" ? `<rect x="${px - 1.2}" y="${py}" width="2.4" height="${gap * 2 + 4}" fill="#c58a2e"/>` : `<rect x="${px}" y="${py - 1.2}" width="${gap * 2 + 4}" height="2.4" fill="#c58a2e"/>`;
        const ink = !reached ? "#7a6b5c" : graft.uber ? "#ef912e" : def.pinnacle ? "#c7a3ee" : "#e07a6c",
            ring = run && cur?.chamber === i ? "#ffd27a" : graft.soul !== undefined ? "#c27cff" : graft.uber ? "#ef912e" : depthsUi.picking === i ? "#e2ad47" : null,
            need = reached ? 0 : dwRoomsNeeded(layout, rooms, c),
            status = run ? (run.stages.slice(0, run.stage).some(st => st.chamber === i && st.boss) ? "Slain" : reached ? (cur?.chamber === i ? "Now" : "Ahead") : "Not reached") : reached ? "Reached" : need === null ? "Walled off" : `${need} more room${need === 1 ? "" : "s"}`,
            // Labels face away from the board; a top chamber's faces away from the door.
            outward = side === "left" || (side === "top" && dbCol(c) < 4),
            tx = outward ? cx - m / 2 - 12 : cx + m / 2 + 12, anchor = outward ? "end" : "start";
        s += `<g ${board ? `data-depths="chamber" data-chamber="${i}"` : ""} class="dw-chamber">${dwMedallion(cx, cy, m, "boss", ink, reached ? (def.pinnacle ? "#22162c" : "#2a1412") : "#171412", reached, ring)}</g>`;
        s += `<text x="${tx}" y="${cy - 2}" style="text-anchor:${anchor}" class="dw-label" fill="${def.pinnacle ? "#d6bdf2" : "#eadcc0"}">${escapeHtml(name)}</text><text x="${tx}" y="${cy + 15}" style="text-anchor:${anchor}" class="dw-sub" fill="${reached ? "#a8c79a" : "#c9a27a"}">${status}</text>`
    });
    return s + `</svg>`
}

const dwSect = (title, body) => `<section class="dw-sec"><h5>${title}</h5>${body}</section>`;
function dwTip(title, color, tag, lines, foot) {
    return `<div class="dw-tip"><h4 style="color:${color}">${escapeHtml(title)}</h4><div class="tag">${escapeHtml(tag)}</div>${lines.map((line, i) => `<p class="${i ? "lore" : ""}">${escapeHtml(line)}</p>`).join("")}${foot ? `<div class="f">${escapeHtml(foot)}</div>` : ""}</div>`
}
const dwConnText = key => {
    const conn = DEPTHS_ROOMS[key].conn;
    if (conn === "*") return "Links to every room but Frasik's Study";
    const names = conn.map(k => k === "corridor" ? "a Corridor" : DEPTHS_ROOMS[k].name);
    return `Links to ${names.slice(0, -1).join(", ")}${names.length > 1 ? " or " : ""}${names[names.length - 1]}`
};

function dwLeft(view) {
    const { run, summary } = view, dread = run ? run.dread : summary.dread, mult = depthsRewardMultiplier(dread);
    let html = dwSect("Dread", `<div class="dw-big">${dread.toFixed(2)}</div><div class="dw-note">Bosses have ${Math.round(DEPTHS_BOSS_BUFF * dread * 100)}% more Life and damage.<br>Boss rewards ×${formatNumber(mult)}.${!run && summary.dreadRaw > DB_DREAD_CAP ? `<br>Dread is capped at ${DB_DREAD_CAP}.` : ""}${(run ? run.rarity : summary.rarity) ? `<br>${Math.round((run ? run.rarity : summary.rarity) * 100)}% more Item Rarity this descent.` : ""}</div>`);
    if (run) {
        html += dwSect("This run", `<div class="dw-loot">${(run.loot || []).length ? run.loot.map(line => `<span>${escapeHtml(line)}</span>`).join("") : `<span class="off">Nothing yet.</span>`}</div>`);
        return html
    }
    const free = depthsSoulsFree(view.board),
        souls = Object.entries(free.souls).filter(([, n]) => n > 0),
        frags = Object.entries(free.keys).filter(([, n]) => n > 0).map(([k, n]) => [k, n, true]).concat(Object.entries(player.depths.fragments).filter(([, n]) => n > 0).map(([k, n]) => [k, n, false]));
    html += dwSect("Souls", souls.length || frags.length ? `<div class="dw-rows">${souls.map(([i, n]) => `<div class="dw-srow">${dwSmallGlyph("soul", "#c99cf2", 20)}<span>${escapeHtml(labyrinthBosses[i].name)}</span><em>${damageTypeNames[labyrinthBosses[i].type]}</em><b>×${n}</b></div>`).join("")}${frags.map(([k, n, isKey]) => `<div class="dw-srow frag">${dwSmallGlyph("boss", "#ef912e", 20)}<span>${isKey ? "Uber Key" : "Fragment"} of ${escapeHtml(depthsBosses[k].name.split(",")[0])}</span><b>${isKey ? `×${n}` : `${n} / ${DEPTHS_UBER_FRAGMENTS}`}</b></div>`).join("")}</div><div class="dw-note">Click a reached boss to set one.</div>` : `<div class="dw-note">Uber Labyrinth bosses in Soulgraft Chambers drop Souls. Arkea, Qualikan and Laak drop Fragments; three form an Uber Key.</div>`);
    const key = view.board.hand[depthsUi.selected];
    if (key) {
        const def = DEPTHS_ROOMS[key];
        html += dwTip(def.name, DW_RARITY[def.rarity], `${def.rarity} room${def.perBoard ? " · one per board" : ""}${def.altar ? " · Bone Altars only" : ""}`, DEPTHS_ROOM_TEXT[key](1), `${def.conn === "*" ? "" : `${dwConnText(key)} · `}${def.packs.join(" to ")} packs`)
    } else html += `<div class="dw-note dw-how">Click a room in your hand, then a glowing cell.<br>Right-click a laid room to pick it back up.</div>`;
    return html
}

function dwBossRow(view, i) {
    const { run, summary, board } = view, boss = view.bosses[i], graft = view.grafts[i] || {},
        key = graft.uber || boss, def = depthsBosses[key], reached = summary.reached[i],
        cur = run?.stages[run.stage],
        name = `${graft.uber ? "Uber " : ""}${def.name}`,
        [first, title] = name.split(", "),
        ink = !reached ? "#7a6b5c" : graft.uber ? "#ef912e" : def.pinnacle ? "#c7a3ee" : "#e07a6c",
        mech = def.mechanics.map(m => m === "slam" ? `Slam (${DEPTHS_SLAM_NAMES[def.slam]})` : DEPTHS_MECHANIC_NAMES[m]).join(", ");
    let status;
    if (run) status = run.stages.slice(0, run.stage).some(st => st.chamber === i && st.boss) ? "Slain" : !reached ? "Not reached" : cur?.chamber === i ? "Fighting now" : "Ahead";
    else status = reached ? "Reached" : "Not reached";
    const sub = graft.soul !== undefined ? `Soul of ${labyrinthBosses[graft.soul].name} set` : graft.uber ? "Uber Key set" : reached && board ? "No Soul set" : "";
    let picker = "";
    if (board && depthsUi.picking === i) {
        const free = depthsSoulsFree(board), opts = [];
        Object.entries(player.depths.souls).forEach(([s, n]) => { const left = free.souls[s] + (graft.soul === Number(s) ? 1 : 0); opts.push(`<button class="dw-opt ${graft.soul === Number(s) ? "on" : ""}" data-depths="graft" data-chamber="${i}" data-soul="${s}" ${left > 0 ? "" : "disabled"}>${dwSmallGlyph("soul", "#c99cf2", 16)}<span>${escapeHtml(labyrinthBosses[s].name)}</span><em>×${left} · ${damageTypeNames[labyrinthBosses[s].type]}</em></button>`) });
        Object.entries(player.depths.keys).forEach(([u, n]) => { const left = free.keys[u] + (graft.uber === u ? 1 : 0); opts.push(`<button class="dw-opt frag ${graft.uber === u ? "on" : ""}" data-depths="graft" data-chamber="${i}" data-uber="${u}" ${left > 0 ? "" : "disabled"}>${dwSmallGlyph("boss", "#ef912e", 16)}<span>Uber ${escapeHtml(depthsBosses[u].name.split(",")[0])}</span><em>×${left}</em></button>`) });
        picker = `<div class="dw-pick">${opts.join("") || `<span class="dw-note">You hold no Souls or Uber Keys.</span>`}${graft.soul !== undefined || graft.uber ? `<button class="dw-opt" data-depths="graft" data-chamber="${i}">Clear</button>` : ""}</div>`
    }
    const tipText = `${name}\n${damageTypeNames[(def.elements || [def.type])[0]] || ""} · ${mech}\n${graft.soul !== undefined || graft.uber ? "Drops its own Depths Unique, every range in its top quarter." : def.unique ? `Drops ${uniqueDefs[def.unique]?.name || "its Unique"}.` : "Drops Laak's Uniques."}`;
    return `<div class="dw-brow ${depthsUi.picking === i ? "pick" : ""}" ${board ? `data-depths="chamber" data-chamber="${i}"` : ""} data-tip="${escapeHtml(tipText)}"><div class="dw-bmed" style="--ink:${ink}">${dwSmallGlyph("boss", ink, 26)}</div><div class="dw-btxt"><b style="color:${def.pinnacle ? "#d6bdf2" : "#eadcc0"}">${escapeHtml(first)}${title ? `<i>, ${escapeHtml(title)}</i>` : ""}</b>${graft.uber ? `<span class="pinw uber">Uber</span>` : def.pinnacle ? `<span class="pinw">Pinnacle</span>` : ""}<small style="color:${run && cur?.chamber === i ? "#ffd27a" : reached ? "#a8c79a" : "#c9a27a"}">${status}</small>${sub ? `<small class="${graft.soul !== undefined || graft.uber ? "sl" : "off"}">${escapeHtml(sub)}</small>` : ""}${picker}</div></div>`
}

function dwRight(view) {
    const { run, summary } = view;
    let rows = "";
    if (view.src.doorOpen) {
        const reached = summary.door, cur = run?.stages[run.stage];
        rows += `<div class="dw-brow" data-tip="${escapeHtml("Eriadre, Master of the Depths\nEnrage after 90 seconds. Drain. Charge Theft.\nAt two thirds and one third Life she wards herself and splits into Shades. The ward holds until the Shades die.\nSouls cannot be set on her.")}"><div class="dw-bmed" style="--ink:#e6d6fa">${dwSmallGlyph("queen", "#e6d6fa", 26)}</div><div class="dw-btxt"><b style="color:#e6d6fa">Eriadre<i>, Master of the Depths</i></b><span class="pinw">Uber Pinnacle</span><small style="color:${cur?.kind === "eriadre" ? "#ffd27a" : reached ? "#a8c79a" : "#c9a27a"}">${run ? (cur?.kind === "eriadre" ? "Fighting now" : reached ? "Ahead" : "Not reached") : reached ? "Reached" : "Lay a room beside the door"}</small><small class="sl">Drops Boon of the Depths</small></div></div>`
    }
    rows += [0, 1, 2].map(i => dwBossRow(view, i)).join("");
    return dwSect("Bosses", rows)
}

function dwTray(view) {
    const { run, board } = view;
    if (run) {
        const stage = run.stages[run.stage], next = run.stages.slice(run.stage + 1, run.stage + 3).map(depthsStageName),
            roomTier = !stage.boss && stage.tier > 1 ? ` · Tier ${DW_ROMAN[stage.tier]}` : "";
        return `<div class="dw-run"><div class="dw-rh"><h5>${stage.boss ? "Boss" : `Room ${depthsRoomIndex(run)}`}</h5><b style="color:${stage.boss ? "#e07a6c" : DW_RARITY[DEPTHS_ROOMS[stage.room].rarity]}">${escapeHtml(depthsStageName(stage))}</b><em>${stage.boss ? "" : escapeHtml(`${roomTier.slice(3)}${roomTier ? " · " : ""}${DEPTHS_ROOM_TEXT[stage.room](stage.tier)[0]}`)}</em></div>
            <div class="dw-bar"><i style="width:${stage.boss ? (enemy?.depthsDef ? percent(enemy.maxHp - enemy.hp, enemy.maxHp) : 0) : percent(run.stageKills, stage.monsters)}%"></i></div>
            <div class="dw-rs"><span>${stage.boss ? "Boss fight" : `Pack ${run.stageKills + 1} of ${stage.monsters}`}</span><span>${next.length ? `Next: ${escapeHtml(next.join(", then "))}` : "The last of the descent"}</span><span>Closing the window does not stop the run</span></div></div>`
    }
    const reason = depthsDescendBlockedReason(),
        // Copies of a room stack into one tile with a count.
        kinds = [...new Set(board.hand)],
        tiles = kinds.map(key => {
            const def = DEPTHS_ROOMS[key], index = board.hand.indexOf(key), count = board.hand.filter(k => k === key).length,
                sel = board.hand[depthsUi.selected] === key, W = 66;
            return `<button class="dw-htile ${sel ? "sel" : ""}" data-depths="hand" data-index="${index}" data-tip="${escapeHtml(`${def.name}\n${DEPTHS_ROOM_TEXT[key](1).join("\n")}${DEPTHS_ROOMS[key].conn === "*" ? "" : `\n${dwConnText(key)}`}`)}"><svg width="${W + 8}" height="${(def.cells === 2 ? W * 1.5 : W) + 8}" viewBox="-4 -4 ${W + 8} ${(def.cells === 2 ? W * 1.5 : W) + 8}">${sel ? `<rect x="-4" y="-4" width="${W + 8}" height="${(def.cells === 2 ? W * 1.5 : W) + 8}" fill="url(#dwCandle)"/><rect x="-1.5" y="-1.5" width="${W + 3}" height="${(def.cells === 2 ? W * 1.5 : W) + 3}" fill="none" stroke="#e2ad47" stroke-width="1.4"/>` : ""}${dwTile(key, 0, 0, W, def.cells === 2 ? W * 1.5 : W)}</svg>${count > 1 ? `<span class="dw-count">×${count}</span>` : ""}<b style="color:${DW_RARITY[def.rarity]}">${escapeHtml(def.name)}</b></button>`
        }).join("");
    return `<h5>Your hand<small>${board.hand.length} room${board.hand.length === 1 ? "" : "s"}</small></h5><div class="dw-hand">${tiles || `<span class="dw-note">Every room is laid.</span>`}</div>
        <div class="dw-act"><button class="dw-plate ${armedButton === "depths:reroll" ? "confirming" : ""}" data-depths="reroll" ${board.rerolled ? `disabled data-tip="Already redrawn"` : `data-tip="Click twice: picks up every laid room and deals a new hand"`}>${armedButton === "depths:reroll" ? "Confirm?" : "Redraw hand"}<b>${depthsRerollGold() ? `${formatCount(depthsRerollGold())}g` : "Free"}</b></button><button class="dw-plate big" data-depths="descend" ${reason ? `disabled data-tip="${escapeHtml(reason)}"` : ""}>Descend</button></div>`
}

function renderDepthsWindow() {
    let root = el("depthsWindow");
    const view = depthsUi.open && player && labyrinthOpen() ? dwState() : null;
    if (!view) {
        if (root) { root.hidden = true; el("depthsScrim").hidden = true; depthsUi.sig = "" }
        if (!player?.mapRun?.depths && !player?.depths?.board) depthsUi.open = false;
        return
    }
    if (!root) {
        document.body.insertAdjacentHTML("beforeend", `<div id="depthsScrim" class="dw-scrim" hidden></div><div id="depthsWindow" class="dw-win" hidden></div>`);
        root = el("depthsWindow");
        // The window sits outside the Town panel, so it takes its own clicks.
        root.addEventListener("click", handleDepthsClick);
        root.addEventListener("contextmenu", event => {
            const target = event.target.closest("[data-cell]");
            event.preventDefault();
            if (target) pickUpDepthsRoom(Number(target.dataset.cell))
        });
        el("depthsScrim").addEventListener("click", () => { Object.assign(depthsUi, { open: false, picking: null, anchor: null }); renderAll() });
        addEventListener("keydown", event => { if (event.key === "Escape" && depthsUi.open) { depthsUi.open = false; renderAll() } })
    }
    const top = heroBarFloor(0, viewW()) + 8, height = Math.max(560, viewH() - top - 16), width = Math.min(1620, viewW() - 32),
        trayH = 168, cell = Math.max(30, Math.min(52, Math.floor((height - 58 - trayH - 8 * 7) / 11.9))),
        run = view.run,
        sig = JSON.stringify([top, height, width, cell, view.src.rooms, view.src.grafts, view.board?.hand, depthsUi.selected, depthsUi.anchor, depthsUi.picking, run?.stage, run?.stageKills, run?.loot?.length,
            run && enemy?.depthsDef ? Math.round(20 * enemy.hp / enemy.maxHp) : 0, player.depths.souls, player.depths.fragments, player.depths.keys, player.depths.pinnacle, armedButton, view.board?.rerolled, depthsDescendBlockedReason()]);
    root.hidden = false;
    const scrim = el("depthsScrim");
    scrim.hidden = false;
    scrim.style.top = `${top - 8}px`;
    if (sig === depthsUi.sig) return;
    depthsUi.sig = sig;
    Object.assign(root.style, { top: `${top}px`, height: `${height}px`, width: `${width}px`, left: `${Math.round((viewW() - width) / 2)}px` });
    const strip = run ? `<span>Descended</span><span class="dia">◆</span><span>Room <b>${depthsRoomIndex(run)}</b> of ${depthsRoomCount(run)}</span><span class="dia">◆</span><span>Infinite rank <b>${depthsRank()}</b></span>`
        : `<span>Hand <b>${view.board.hand.length}</b> room${view.board.hand.length === 1 ? "" : "s"}</span><span class="dia">◆</span><span>Infinite rank <b>${depthsRank()}</b></span><span class="dia">◆</span><span>${view.layout.band === "open" ? "An open board" : view.layout.band === "tight" ? "A tight board" : "A standard board"}</span>`;
    root.innerHTML = `<div class="dw-top"><h3>Labyrinth Depths</h3><span class="sub">${run ? "The descent" : `${depthsEntries()} entr${depthsEntries() === 1 ? "y" : "ies"} stored`}</span><div class="strip">${strip}</div><button class="dw-x" data-depths="close" aria-label="Close">✕</button></div>
        <div class="dw-body"><div class="dw-side l">${dwLeft(view)}</div><div class="dw-centre">${dwBoardSvg(view, cell)}</div><div class="dw-side r">${dwRight(view)}</div></div>
        <div class="dw-tray" style="height:${trayH}px">${dwTray(view)}</div>`
}
