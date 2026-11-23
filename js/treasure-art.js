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
function treasureIcon(key) {
  const art = (TREASURE_ART[key] || TREASURE_ART.relicBox)();
  return `<svg class="treasure-icon" viewBox="0 0 24 24" aria-hidden="true"><g stroke="${TREASURE_INK}" stroke-width=".9" stroke-linejoin="round">${art}</g></svg>`
}
