// Aura art (2026-11-23): each aura's gem colour, and the faceted gem the paperdoll's aura socket and the
// Auras window draw for it (an empty mount for none). A held gem glows from CSS (.on).
const AURA_LOOK = {
  determination: { color: "#d0503f" },
  grace: { color: "#6fae62" },
  discipline: { color: "#5b8fd6" },
  purityOfElements: { color: "#e6dcc0" },
  temperance: { color: "#a77be0" },
  stoneward: { color: "#9cc3d4" },
  vitality: { color: "#e07a52" },
  blooddrinker: { color: "#b8283a" }
};
function auraGem(key) {
  const prongs = [45, 135, 225, 315].map(d => { const a = d * Math.PI / 180, x = 50 + Math.cos(a) * 33, y = 50 + Math.sin(a) * 33; return `<path class="prong" transform="rotate(${d + 90} ${x} ${y})" d="M${x - 4} ${y + 5}L${x} ${y - 6}L${x + 4} ${y + 5}Z"/>` }).join("");
  let stone = `<circle class="hole" cx="50" cy="50" r="27"/>`;
  if (key) {
    const c = AURA_LOOK[key].color, oct = r => Array.from({ length: 8 }, (_, i) => { const a = (i + .5) * Math.PI / 4; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r] }),
      o = oct(28), t = oct(15), mix = (p) => `color-mix(in srgb, ${c} ${100 - Math.abs(p)}%, ${p < 0 ? "#000" : "#fff"})`,
      shades = [-45, -20, 10, 30, 5, -30, -55, -40];
    const facets = o.map((p, i) => { const q = o[(i + 1) % 8], r = t[(i + 1) % 8], s = t[i]; return `<path d="M${p}L${q}L${r}L${s}Z" fill="${mix(shades[i])}" stroke="${mix(-70)}" stroke-width=".5"/>` }).join("");
    stone = `<g class="gemset">${facets}<path d="M${t.join("L")}Z" fill="${mix(12)}" stroke="${mix(-60)}" stroke-width=".5"/><path d="M${t[3]}L${t[4]}L${t[5]}Z" fill="${mix(40)}" opacity=".5"/>
      <path class="shine" d="M38 36L46 33L44 39Z"/><g class="glint" opacity="0"><path d="M62 38L63.2 42.8L68 44L63.2 45.2L62 50L60.8 45.2L56 44L60.8 42.8Z" fill="#fff"/></g></g>`;
  }
  return `<svg class="aura-gem" viewBox="0 0 100 100" aria-hidden="true"><circle class="mount" cx="50" cy="50" r="38"/><circle class="mount2" cx="50" cy="50" r="34"/>
    ${Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return `<circle cx="${50 + Math.cos(a) * 36}" cy="${50 + Math.sin(a) * 36}" r=".9" fill="#c9a865"/>` }).join("")}${stone}${prongs}</svg>`
}
// The CSS colours for an aura's gem glow (style attribute).
const auraLookVars = key => AURA_LOOK[key] ? `--aura-c:${AURA_LOOK[key].color};--aura-c-a:${AURA_LOOK[key].color}8c` : "--aura-c:#4a4239;--aura-c-a:transparent";
