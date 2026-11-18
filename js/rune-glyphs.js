// ----- Rune glyphs: every rune's own stave rune, drawn in a circle (paperdoll rune table, Equipped Skill) -----
// Each glyph sits on a 6 x 12 lattice (x 0/3/6, y 0/3/6/9/12) in straight strokes with square ends, like the Witch's
// stat box border. Families help the eye: Core Runes stand on one centre stave with short arms; Hit and Stat Runes
// have long arms; Ailment and Clear Runes sit between two staves; Utility and Minor Runes are built on a diamond;
// Chase Runes (and each skill's signature Core Rune) carry a bind-dot. A Core template is the same rune on every skill.
// Glyphs are dealt once, in a fixed order over every rune key, so a rune's glyph never changes with what is socketed.
const RUNE_GLYPH_FAMILY = { hit: "B", stat: "B", ailment: "C", clear: "C", utility: "D", filler: "D" };
let runeGlyphMap = null;

function buildRuneGlyphs() {
    const seg = (x0, y0, x1, y1) => [[x0, y0], [x1, y1]],
        arms = (staveX, reach) => {
            const out = [];
            for (const side of [-1, 1]) for (const y of [0, 3, 6, 9, 12]) for (const dir of [-1, 1]) {
                const y2 = y + dir * reach;
                if (y2 >= 0 && y2 <= 12) out.push(seg(staveX, y, staveX + side * 3, y2))
            }
            return out
        },
        struts = [];
    for (const y of [0, 3, 6, 9]) struts.push(seg(0, y, 6, y + 3), seg(0, y + 3, 6, y));
    for (const y of [0, 3, 6]) struts.push(seg(0, y, 6, y + 6), seg(0, y + 6, 6, y));
    const fams = {
        A: { base: [seg(3, 0, 3, 12)], atoms: arms(3, 3), min: 1, max: 3 },
        B: { base: [seg(3, 0, 3, 12)], atoms: arms(3, 6), min: 1, max: 2 },
        C: { base: [seg(0, 0, 0, 12), seg(6, 0, 6, 12)], atoms: struts, min: 2, max: 2 },
        D: { base: [seg(3, 3, 6, 6), seg(6, 6, 3, 9), seg(3, 9, 0, 6), seg(0, 6, 3, 3)], min: 1, max: 3,
            atoms: [seg(3, 3, 3, 0), seg(3, 9, 3, 12), seg(3, 3, 0, 0), seg(3, 3, 6, 0), seg(3, 9, 0, 12), seg(3, 9, 6, 12), seg(0, 6, 0, 2), seg(6, 6, 6, 10)] }
    };
    // Every combination of arms, the most rune-like first: two arms best, one next, three last; an arrow (a mirrored
    // pair from one point) reads as a letter, two arms meeting (a pocket, like thorn) reads as a rune.
    for (const fam of Object.values(fams)) {
        const sets = [], walk = (start, picked) => {
            if (picked.length >= fam.min) sets.push(picked.slice());
            if (picked.length === fam.max) return;
            for (let i = start; i < fam.atoms.length; i++) { picked.push(i); walk(i + 1, picked); picked.pop() }
        };
        walk(0, []);
        fam.pool = sets.map(set => {
            let score = set.length === 2 ? 0 : set.length === 1 ? 1 : 2;
            for (let a = 0; a < set.length; a++) for (let b = a + 1; b < set.length; b++) {
                const [p, q] = fam.atoms[set[a]], [r, t] = fam.atoms[set[b]];
                if (p[0] === r[0] && p[1] === r[1] && q[0] === 2 * p[0] - t[0] && q[1] === t[1]) score += 3;
                if (q[0] === t[0] && q[1] === t[1]) score -= 0.5
            }
            return { strokes: fam.base.concat(set.map(i => fam.atoms[i])), score }
        }).sort((a, b) => a.score - b.score);
        fam.used = new Set()
    }
    const hash = text => { let h = 2166136261; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 },
        keys = [...Object.keys(coreRunePools).flatMap(coreRuneKeys).sort(), ...Object.keys(secondaryRunes).sort()],
        dealt = {}, map = {};
    for (const key of keys) {
        const def = runeDef(key), part = key.split(":")[1],
            id = part && coreRuneTemplates[part] ? `template:${part}` : key;
        if (!dealt[id]) {
            const fam = fams[def.core || def.chase ? "A" : RUNE_GLYPH_FAMILY[def.cat] || "A"], top = Math.max(40, Math.floor(fam.pool.length / 3));
            let i = hash(id) % top;
            while (fam.used.has(i)) i = (i + 1) % fam.pool.length;
            fam.used.add(i);
            const strokes = fam.pool[i].strokes;
            dealt[id] = { strokes, dot: def.chase ? runeDotSpot(strokes) : null }
        }
        map[key] = dealt[id]
    }
    return map
}

// The bind-dot goes in the first open spot beside the stave, clear of every stroke (lattice units).
function runeDotSpot(strokes) {
    const gap = ([[x0, y0], [x1, y1]], px, py) => {
            const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy)));
            return Math.hypot(x0 + t * dx - px, y0 + t * dy - py)
        },
        spots = [[4.7, 6], [1.3, 6], [4.7, 4.5], [1.3, 7.5], [4.7, 7.5], [1.3, 4.5], [4.7, 3], [1.3, 9], [4.7, 9], [1.3, 3]];
    return spots.find(([x, y]) => strokes.every(line => gap(line, x, y) > 1.5)) || spots[0]
}

// The rune's circle as inline SVG. state: set, chase, seal, pending (a pick waits) or locked. Colours live in styles.css.
function runeIconSvg(key, state = "set") {
    runeGlyphMap ??= buildRuneGlyphs();
    const glyph = key && runeGlyphMap[key],
        studs = [[0, -10], [10, 0], [0, 10], [-10, 0]].map(([x, y]) => `<path class="stud" d="M${x} ${y - 1.6}L${x + 1.6} ${y}L${x} ${y + 1.6}L${x - 1.6} ${y}z"/>`).join(""),
        strokes = glyph ? glyph.strokes.map(line => line.map(([x, y], j) => `${j ? "L" : "M"}${x - 3} ${y - 6}`).join("")).join("") : state === "pending" ? "M0 -5V2.2M0 4.6V5.2" : "";
    return `<svg class="rune-icon rune-icon-${state}" viewBox="-12 -12 24 24" aria-hidden="true"><circle class="ring" r="10"/><circle class="ring2" r="8.6"/>${studs}`
        + (strokes ? `<path class="glyph" d="${strokes}"/>` : "") + (glyph?.dot ? `<circle class="dot" cx="${glyph.dot[0] - 3}" cy="${glyph.dot[1] - 6}" r=".9"/>` : "") + `</svg>`
}
