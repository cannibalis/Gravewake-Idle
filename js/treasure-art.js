// Treasure art (2026-11-23): one small, muted icon per Treasure so each reads at a glance on the Loot panel.
// Drawn on a 24-unit grid; shapes are shared (pouch, satchel, box, case) and each Treasure adds its own mark.
// A Treasure without an entry here gets a plain box, so new Treasures never break the list.
const TREASURE_INK = "#1b130b";
const treasureShapes = {
  // a drawstring pouch: neck at y 8, body below
  pouch: (fill, tie) => `<path d="M8.4 8.2C5 9.8 3.8 13.6 4.6 17c.8 3.4 3.8 4.6 7.4 4.6s6.6-1.2 7.4-4.6c.8-3.4-.4-7.2-3.8-8.8Z" fill="${fill}"/>`
    + `<path d="M8.4 8.2 6.9 4.8l2.8 1 2.3-1.9 2.3 1.9 2.8-1-1.5 3.4Z" fill="${fill}"/><path d="M8 8.4h8" stroke="${tie}" stroke-width="1.5" fill="none"/>`
    + `<path d="M7 11.5c-1.2 1.6-1.4 3.6-1 5" stroke="#fff" stroke-opacity=".14" stroke-width="1.1" fill="none"/>`,
  // a flapped satchel with a strap
  satchel: (fill, flap, strap = true) => `${strap ? `<path d="M7 9.5C7 5 17 5 17 9.5" stroke="${fill}" stroke-width="1.6" fill="none"/>` : ""}<rect x="3.5" y="9" width="17" height="12" rx="2" fill="${fill}"/>`
    + `<path d="M3.5 11c0-1.1.9-2 2-2h13c1.1 0 2 .9 2 2v3.5c0 .8-.6 1.5-1.4 1.5H4.9c-.8 0-1.4-.7-1.4-1.5Z" fill="${flap}"/>`,
  // a lidded box
  box: (fill, band) => `<rect x="3.5" y="9" width="17" height="11.5" rx="1" fill="${fill}"/><path d="M3 8.6c0-1.6 1.2-2.8 2.8-2.8h12.4c1.6 0 2.8 1.2 2.8 2.8v2.4H3Z" fill="${band}"/>`
    + `<path d="M4.5 13.5h15" stroke="#fff" stroke-opacity=".1" stroke-width="1" fill="none"/>`,
  // a carrying case: handle, body, iron bands
  case: (fill, band) => `<path d="M9 7V5.2h6V7" stroke="${band}" stroke-width="1.6" fill="none"/><rect x="3" y="7" width="18" height="13.5" rx="1.6" fill="${fill}"/>`
    + `<path d="M7.5 7v13.5M16.5 7v13.5" stroke="${band}" stroke-width="1.6"/>`,
  coin: (x, y, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#b08a4c"/><circle cx="${x}" cy="${y}" r="${r * .55}" fill="none" stroke="#7a5d2c" stroke-width=".8"/>`,
  mote: (x, y, s = 1) => `<path d="M${x} ${y - 3.6 * s}l${2.2 * s} ${3.6 * s}-${2.2 * s} ${3.6 * s}-${2.2 * s}-${3.6 * s}Z" fill="#8297b6"/><path d="M${x} ${y - 3.6 * s}l${2.2 * s} ${3.6 * s}H${x}Z" fill="#b9c7da"/>`,
  book: (x, cover, tilt = 0) => `<g transform="rotate(${tilt} ${x + 2} 10)"><rect x="${x}" y="2.6" width="4.2" height="8" rx=".4" fill="${cover}"/><path d="M${x + 1} 3.6v6" stroke="#bdae8e" stroke-width=".9"/></g>`
};
const TREASURE_ART = {
  beggarsPurse: () => `<g transform="translate(2.4 3.4) scale(.8)">${treasureShapes.pouch("#6b6050", "#3a3128")}</g><rect x="12.4" y="15.6" width="3.2" height="2.8" fill="#857661" transform="rotate(-12 14 17)"/>`,
  tarnoansCoinbag: () => treasureShapes.pouch("#7a5a3a", "#3a2614") + treasureShapes.coin(12, 15),
  wealthyTarnoansCoinbag: () => treasureShapes.pouch("#80603c", "#3a2614") + treasureShapes.coin(12, 14.4) + treasureShapes.coin(5.2, 19.6, 2.4) + treasureShapes.coin(19, 19.8, 2.4),
  nobleTarnoansPurse: () => treasureShapes.satchel("#6d4a46", "#5a3a38") + `<rect x="10.4" y="13.6" width="3.2" height="3.2" rx=".6" fill="#c19b55"/>` + treasureShapes.coin(17.4, 18.6, 2),
  motebag: () => treasureShapes.pouch("#6f5c45", "#33281c") + treasureShapes.mote(12, 15.4),
  motehoard: () => treasureShapes.box("#634a33", "#7d7468") + treasureShapes.mote(8, 5.4, .8) + treasureShapes.mote(12, 3.8, .9) + treasureShapes.mote(16, 5.4, .8) + `<rect x="10.6" y="10.4" width="2.8" height="3" rx=".5" fill="#a88a55"/>`,
  relicBox: () => treasureShapes.box("#6b4f33", "#7c5d3c") + `<rect x="10.7" y="10" width="2.6" height="3" rx=".5" fill="#8f8574"/>`,
  preservedRelicCase: () => treasureShapes.case("#6a4c31", "#857b6c") + `<rect x="10.6" y="11.6" width="2.8" height="3" rx=".5" fill="#b59357"/>`,
  mendedRelicCase: () => treasureShapes.case("#5d4630", "#7d7468") + `<path d="M9.6 7.4l2.2 3.4-1.6 2.4 2.6 3-1.2 4.2" stroke="#c09a55" stroke-width="1.1" fill="none"/>`,
  masterpieceLockbox: () => `<rect x="3.5" y="10" width="17" height="10.5" rx="1" fill="#6e4a2c"/><path d="M3.5 10.2C3.5 5 20.5 5 20.5 10.2Z" fill="#7d5532"/>`
    + `<path d="M3.5 10.2h17M3.5 20.5h17M5 7.5v13M19 7.5v13" stroke="#b5874a" stroke-width="1.2" fill="none"/><circle cx="12" cy="14.2" r="2.2" fill="#b5874a"/><path d="M12 13.4v2.6" stroke="${TREASURE_INK}" stroke-width="1"/>`,
  spoiledDelversHoard: () => treasureShapes.book(9, "#5b4a3c", -16) + `<path d="M13.6 9l1.6-4.6 1.4 1.2.6-1.4 1 4.8Z" fill="#a39675"/>` + treasureShapes.satchel("#5e5236", "#514630", false) + `<circle cx="7.2" cy="18.4" r="1.3" fill="#4a5a32"/><circle cx="16.8" cy="19" r=".9" fill="#4a5a32"/><path d="M14 16v4.6" stroke="${TREASURE_INK}" stroke-width=".8"/>`,
  intactDelversHoard: () => treasureShapes.book(6.8, "#6a4c5a") + treasureShapes.book(11.4, "#5a4a36") + treasureShapes.book(15.4, "#4e5a52", 10) + treasureShapes.satchel("#6c5236", "#5c442c", false) + `<rect x="10.8" y="13.6" width="2.4" height="2.6" rx=".4" fill="#a08a5c"/>`,
  immaculateDelversHoard: () => treasureShapes.box("#5e4a3c", "#6b5068") + `<path d="M3.5 13.5h17" stroke="#a88a55" stroke-width="1"/><circle cx="12" cy="13.6" r="2.4" fill="#8e3b32"/><circle cx="12" cy="13.6" r="1.1" fill="none" stroke="#5e2420" stroke-width=".7"/>`
};
// Chero's Treasures (Under the Table): a crate, a banded case and a corrupted domed chest whose eye has the diamond for a pupil.
Object.assign(TREASURE_ART, {
  cherosBackstock: () => `<path d="M3 9.2h18v11.3H3Z" fill="#6b5236"/><path d="M5 5.4h14l2 3.8H3Z" fill="#7c6142"/>`
    + `<path d="M3 13h18M3 16.8h18" stroke="#4a3824" stroke-width=".9"/>`
    + `<path d="M8.6 5.4v15.1M15.4 5.4v15.1" stroke="#a8875a" stroke-width="1.3"/><path d="M8.6 9.2l6.8 0" stroke="#a8875a" stroke-width="1.3"/>`
    + `<path d="M12 10.6l1.6 2.6-1.6 2.6-1.6-2.6Z" fill="#c9a36a" stroke="${TREASURE_INK}" stroke-width=".6"/>`,
  cherosCollection: () => `<path d="M9 7.6V5.4h6v2.2" stroke="#c9a052" stroke-width="1.5" fill="none"/>`
    + `<rect x="3" y="8" width="18" height="12.6" rx="1.4" fill="#5a3e2a"/>`
    + `<path d="M3 11.2h18" stroke="#c9a052" stroke-width="1.1"/><path d="M6.4 8v12.6M17.6 8v12.6" stroke="#c9a052" stroke-width="1.3"/>`
    + `<path d="M4.6 18.6c2-1.4 3.4-1.4 4.4 0M15 18.6c1-1.4 2.4-1.4 4.4 0" stroke="#d8b36a" stroke-width=".7" fill="none"/>`
    + `<path d="M12 11.6l2.4 2.8L12 17.4l-2.4-3Z" fill="#ef912e" stroke="${TREASURE_INK}" stroke-width=".7"/><path d="M12 11.6l2.4 2.8H12Z" fill="#ffc27a"/>`,
  cherosPrize: () => `<rect x="3.2" y="11" width="17.6" height="9.6" rx=".8" fill="#331f3a"/><path d="M3.2 11.2C3.2 4.6 20.8 4.6 20.8 11.2Z" fill="#45284e"/>`
    + `<g stroke="#7a3fb0" stroke-width=".45" fill="none" stroke-opacity=".75" stroke-linecap="round"><path d="M7.4 15.4q-1.3-.6-1.6-2.2M7.6 16.6q-1.4.9-1.2 2.6M16.6 15.3q1.4-.7 1.5-2.3M16.4 16.6q1.5.8 1.3 2.5M12 18.6q.3 1.1-.4 1.9M12 9.4q-.6-1.2.2-2.4M9.6 10q-1.6-.8-1.8-2.3M14.4 10q1.5-.9 1.7-2.4"/></g>`
    + `<path d="M3.2 11.2h17.6M3.2 20.6h17.6M5.2 7.6v13M18.8 7.6v13" stroke="#d9b25e" stroke-width="1.15" fill="none"/>`
    + `<path d="M3.2 13.4l1.4-1.4M3.2 18.4l1.4 1.4M20.8 13.4l-1.4-1.4M20.8 18.4l-1.4 1.4" stroke="#d9b25e" stroke-width=".7"/>`
    + `<path d="M12 5.6v1.8" stroke="#d9b25e" stroke-width=".9"/><path d="M12 7.6l.9 1.1-.9 1.1-.9-1.1Z" fill="#d9b25e" stroke="none"/>`
    + `<path d="M6.6 15.8Q12 11.2 17.4 15.8Q12 20.4 6.6 15.8Z" fill="#120718" stroke="#d9b25e" stroke-width=".85"/>`
    + `<circle cx="12" cy="15.8" r="2.5" fill="#8a4fd8" stroke="none"/><circle cx="12" cy="15.8" r="2.5" fill="none" stroke="#c9a2ff" stroke-width=".35" stroke-opacity=".7"/>`
    + `<path d="M12 13.4l1.25 2.4L12 18.2l-1.25-2.4Z" fill="#0a0410" stroke="#e3c9ff" stroke-width=".45"/><path d="M12 13.4l1.25 2.4H12Z" fill="#3a1d55" stroke="none"/>`
});
// Shimmer for Chero's Treasures: a sheen band sweeps the silhouette (body) every 3.2 s, and stars twinkle in the glow colour.
// foil: the Prize's faint iridescent band, like a Legendary's.
const TREASURE_SHEEN = {
  cherosBackstock: { glow: "232,164,92", body: `<path d="M3 9.2h18v11.3H3Z"/><path d="M5 5.4h14l2 3.8H3Z"/>`, stars: [[19.5, 4.2, .7]] },
  cherosCollection: { glow: "239,145,46", body: `<path d="M3 8h18v12.6H3Z"/><path d="M9 8V5.4h6V8Z"/>`, stars: [[19.8, 4.6, .8], [3.6, 6.2, .55]] },
  cherosPrize: { glow: "182,124,255", foil: true, body: `<path d="M3.2 11C3.2 4.6 20.8 4.6 20.8 11Z"/><path d="M3.2 11h17.6v9.6H3.2Z"/>`, stars: [[20.4, 4.4, .9], [3.2, 5.6, .65], [12, 2.4, .6]] }
};
let treasureSheenId = 0;
function treasureSheen(key) {
  const s = TREASURE_SHEEN[key], id = `tsh${++treasureSheenId}`;
  const band = s.foil ? `<stop offset="0" stop-color="#ff46c8" stop-opacity="0"/><stop offset=".3" stop-color="#ff46c8" stop-opacity=".22"/><stop offset=".45" stop-color="#5ac8ff" stop-opacity=".26"/><stop offset=".6" stop-color="#96ff8c" stop-opacity=".2"/><stop offset=".75" stop-color="#ffd25a" stop-opacity=".2"/><stop offset="1" stop-color="#be6eff" stop-opacity="0"/>`
    : `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>`;
  return `<defs><clipPath id="${id}c">${s.body}</clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="0">${band}</linearGradient></defs>`
    + `<g clip-path="url(#${id}c)" style="mix-blend-mode:screen"><rect x="-6" y="-4" width="${s.foil ? 9 : 5}" height="34" fill="url(#${id}g)" transform="rotate(20 12 12)"><animate attributeName="x" values="-10;30;30" keyTimes="0;.45;1" dur="3.2s" repeatCount="indefinite"/></rect></g>`
    + s.stars.map(([x, y, k], i) => `<path d="M${x} ${y - 1.6 * k}L${x + .35 * k} ${y - .35 * k}L${x + 1.6 * k} ${y}L${x + .35 * k} ${y + .35 * k}L${x} ${y + 1.6 * k}L${x - .35 * k} ${y + .35 * k}L${x - 1.6 * k} ${y}L${x - .35 * k} ${y - .35 * k}Z" fill="rgb(${s.glow})" opacity="0"><animate attributeName="opacity" values="0;1;0;0" keyTimes="0;.15;.35;1" dur="${2.6 + i * .7}s" begin="${i * .9}s" repeatCount="indefinite"/></path>`).join("")
}
function treasureIcon(key, cls = "treasure-icon") {
  const art = (TREASURE_ART[key] || TREASURE_ART.relicBox)();
  return `<svg class="${cls}${TREASURE_SHEEN[key] ? " sheen" : ""}" viewBox="0 0 24 24" aria-hidden="true"><g stroke="${TREASURE_INK}" stroke-width=".9" stroke-linejoin="round">${art}</g>${TREASURE_SHEEN[key] ? treasureSheen(key) : ""}</svg>`
}
