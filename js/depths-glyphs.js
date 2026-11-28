// ----- Labyrinth Depths: room glyphs -----
// 32-unit line art; stroke is currentColor, fills use --gf (a dark inset) so they read on the chart.
const dgGear = (cx, cy, r, teeth) => {
  let d = "";
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2, a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? r : r + 2.6;
    const p = a => `${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
    d += (i ? "L" : "M") + p(a0 + .06) + "L" + p(a1 - .06);
  }
  return d + "Z";
};
const DEPTHS_GLYPHS = {
  corridor: `<path d="M10 3V29M22 3V29"/><path d="M13 8h6M13 14.5h6M13 21h6M13 27h6" stroke-width="1.2" opacity=".75"/>`,
  longCorridor: `<path d="M10 3V29M22 3V29"/><path d="M13 7h6M13 12h6M13 17h6M13 22h6M13 27h6" stroke-width="1.2" opacity=".75"/><path d="M16 1.5l-2.5 2.5M16 1.5l2.5 2.5M16 30.5l-2.5-2.5M16 30.5l2.5-2.5" stroke-width="1.3"/>`,
  barracks: `<path d="M6 26L24 6M26 26L8 6"/><path d="M24 6l-1-4 4 1zM8 6l1-4-4 1z" fill="currentColor"/><path d="M16 12.5l5 2v4.2c0 3.6-2.6 5.6-5 6.8-2.4-1.2-5-3.2-5-6.8v-4.2z" fill="var(--gf)"/><path d="M16 15v8" stroke-width="1.2"/>`,
  gaol: `<rect x="7.5" y="5" width="17" height="21" rx="1.5" fill="var(--gf)"/><path d="M12 5v21M16 5v21M20 5v21M7.5 13h17" stroke-width="1.5"/><path d="M11 29c0-2 2.2-3 5-3s5 1 5 3" stroke-width="1.4"/>`,
  forge: `<path d="M5 15h17c0 2.8-2.4 4.2-5.4 4.2v3.4h3v3.4H8.2v-3.4h3v-3.4C8 19.2 5 17.8 5 15z" fill="var(--gf)"/><path d="M22 15c3.2 0 5-.6 6-2"/><path d="M14 4.5l7 6.5"/><rect x="16.4" y="2.4" width="7" height="3.6" rx=".6" transform="rotate(43 19.9 4.2)" fill="currentColor"/><path d="M7 11.5l-1.6-2M10 10.6l-.3-2.4M4.6 13l-2-1" stroke-width="1.2"/>`,
  tannery: `<rect x="5" y="5" width="22" height="22" rx="1"/><path d="M10 9.5c2 1 4-1 6 .5s4 0 6 0c0 2.5-1.5 4 0 6.5s0 4.5-.5 6.5c-2-.5-4 1-5.5 0s-4.5.5-6 0c.5-2-1-4 0-6.5S10.5 11.5 10 9.5z" fill="var(--gf)"/><path d="M5 5l5 4.5M27 5l-5 4.5M5 27l5-4.5M27 27l-5-4.5" stroke-width="1.2"/>`,
  still: `<circle cx="12.5" cy="20.5" r="6.5" fill="var(--gf)"/><path d="M12.5 14V8.5c0-2 1.5-3 3.5-3h4.5l6 5v5"/><path d="M26.5 18.5v1.5M26.5 22v1.2" stroke-width="1.5"/><path d="M8.5 20.5h8" stroke-width="1.2" opacity=".75"/><path d="M10 30c1-1.4 1.6-1.4 2.5 0 .9-1.4 1.5-1.4 2.5 0" stroke-width="1.3"/>`,
  study: `<path d="M3.5 11c4.2-2 8.4-2 12.5 1 4.1-3 8.3-3 12.5-1v15c-4.2-2-8.4-2-12.5 1-4.1-3-8.3-3-12.5-1z" fill="var(--gf)"/><path d="M16 12v15"/><path d="M7 15.5c2-.8 4-.8 6 .3M7 19.5c2-.8 4-.8 6 .3M19 15.8c2-1.1 4-1.1 6-.3" stroke-width="1.1" opacity=".75"/><path d="M18.5 1.5L15 6.5h3l-2.2 4" stroke-width="1.5"/>`,
  workshop: `<path d="${dgGear(16, 15, 7.4, 8)}" fill="var(--gf)"/><circle cx="16" cy="15" r="3"/><path d="M8 29h16M11 29v-3.5h10V29" stroke-width="1.4"/>`,
  treasure: `<path d="M5.5 14.5c0-6 21-6 21 0" fill="var(--gf)"/><rect x="5.5" y="14.5" width="21" height="12" rx="1" fill="var(--gf)"/><path d="M5.5 18.5h21M10.5 10v16.5M21.5 10v16.5" stroke-width="1.2"/><rect x="13.6" y="16.6" width="4.8" height="5.4" rx=".8" fill="currentColor"/>`,
  reliquary: `<path d="M7 27.5V14.5L16 6l9 8.5v13z" fill="var(--gf)"/><path d="M12 27.5v-7c0-2.4 1.8-4 4-4s4 1.6 4 4v7"/><circle cx="16" cy="12.2" r="1.6" fill="currentColor"/><path d="M16 1.5v2.8M11 3.2l1.4 2.2M21 3.2l-1.4 2.2" stroke-width="1.3"/><path d="M4.5 27.5h23" stroke-width="1.5"/>`,
  vault: `<circle cx="16" cy="16" r="11.5" fill="var(--gf)"/><circle cx="16" cy="16" r="6.2"/><path d="M16 9.8V4.5M16 22.2v5.3M9.8 16H4.5M22.2 16h5.3" stroke-width="1.4"/><circle cx="16" cy="16" r="1.8" fill="currentColor"/><path d="M24.2 7.8l2-2M7.8 24.2l-2 2" stroke-width="1.2"/>`,
  soulgraft: `<path d="M16 4c-6 0-9.5 4-9.5 9.2 0 3.3 1.6 5.4 3.5 6.6v4.7h12v-4.7c1.9-1.2 3.5-3.3 3.5-6.6C25.5 8 22 4 16 4z" fill="var(--gf)"/><circle cx="12.2" cy="14" r="2.3" fill="currentColor"/><circle cx="19.8" cy="14" r="2.3" fill="currentColor"/><path d="M16 4v20.5" stroke-dasharray="1.6 1.6" stroke-width="1.1"/><path d="M14 7.5h4M14 11h4M14 18h4M14 21.5h4" stroke-width="1.1"/><path d="M12.5 28.5h7" stroke-width="1.5"/>`,
  entry: `<path d="M7 29V13.5C7 8 11 5 16 5s9 3 9 8.5V29" fill="var(--gf)"/><path d="M9.5 29h13M11 25.5h10M12.5 22h7" stroke-width="1.4"/><path d="M3.5 29h25" stroke-width="1.6"/>`,
  door: `<path d="M7 29V13.5C7 8 11 5 16 5s9 3 9 8.5V29z" fill="var(--gf)"/><path d="M8 11l16 16M24 11L8 27" stroke-width="1.3" stroke-dasharray="2 1.4"/><rect x="13" y="16.5" width="6" height="5.5" rx="1" fill="var(--gf)"/><path d="M14.3 16.5v-1.8c0-1 .8-1.7 1.7-1.7s1.7.7 1.7 1.7v1.8" stroke-width="1.3"/>`,
  altar: `<path d="M6 21h20v4H6z" fill="var(--gf)"/><path d="M9 25v4M23 25v4" stroke-width="1.4"/><path d="M9 9l14 9M23 9L9 18" stroke-width="2"/><circle cx="8.2" cy="8.3" r="1.6"/><circle cx="23.8" cy="8.3" r="1.6"/><circle cx="8.2" cy="18.6" r="1.6"/><circle cx="23.8" cy="18.6" r="1.6"/>`,
  boss: `<path d="M16 7c-5.6 0-9 3.7-9 8.6 0 3 1.5 5 3.3 6.2V26h11.4v-4.2c1.8-1.2 3.3-3.2 3.3-6.2C25 10.7 21.6 7 16 7z" fill="var(--gf)"/><path d="M8.6 10.5C5 8.6 3.6 5.6 4 2.5c2 2.4 4.4 3.6 7 4M23.4 10.5C27 8.6 28.4 5.6 28 2.5c-2 2.4-4.4 3.6-7 4"/><path d="M11.5 14.6l3.4 1.6-3.4 1.4zM20.5 14.6l-3.4 1.6 3.4 1.4z" fill="currentColor"/><path d="M14 26v-3M18 26v-3" stroke-width="1.2"/>`,
  queen: `<path d="M9.5 9.5L8 3.5l4 3.2L16 2l4 4.7 4-3.2-1.5 6z" fill="var(--gf)"/><circle cx="16" cy="5.6" r=".9" fill="currentColor"/><path d="M10 10.5c0 5.5 2.4 10 6 10s6-4.5 6-10" fill="var(--gf)"/><path d="M12.4 13.6l2.4 1.2-2.4.9zM19.6 13.6l-2.4 1.2 2.4.9z" fill="currentColor"/><path d="M14.6 18.2c.9.5 1.9.5 2.8 0" stroke-width="1.1"/><path d="M9.5 9.5C6 14 6.5 22 4 29.5c3-1.4 4.6-.4 6.5 1M22.5 9.5C26 14 25.5 22 28 29.5c-3-1.4-4.6-.4-6.5 1" stroke-width="1.4"/><path d="M12.5 20.5c-.5 3.5.2 6.6 1.6 9.5M19.5 20.5c.5 3.5-.2 6.6-1.6 9.5" stroke-width="1.1" opacity=".7"/>`,
  soul: `<path d="M16 3c3 4 7 6.5 7 12.5A7 7 0 0 1 9 15.5C9 11 12 9.5 13 6c1 2.5 2.5 3 3-3z" fill="var(--gf)"/><circle cx="16" cy="18" r="2.4" fill="currentColor"/><path d="M12 28.5c1.4-1.4 2.6-1.4 4 0 1.4-1.4 2.6-1.4 4 0" stroke-width="1.3"/>`
};
