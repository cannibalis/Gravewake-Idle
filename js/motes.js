// ----- Motes on the cursor (2026-11-21) -----
// As in PoE: left- or right-click a Mote in the Loot column to hold it, then LEFT-click gear to use it (only a left
// click uses a Mote, to avoid misclicks). While Shift is held each left click on gear uses it and keeps it (bulk use);
// without Shift it is used once. A right-click anywhere, a click anywhere but on gear, or Esc puts it back. The item card only shows the item, so
// brushing other items on the way never changes what a click does: the click always hits the item under it.
const MOTE_USE = {
    transmute: transmuteItem, alteration: alterItem, binding: bindItem, chaos: rerollItem, scouring: scourItem, exalted: exaltedItem,
    twisting: twistingItem, annulment: annulItem, divine: divineItem, sacred: sacredItem, dominance: dominanceItem, mirror: reflectItem
};
// Atan's Mote (key "mirror") is the one live Mote (2026-11-23): its Eye is inline SVG. The corruption's tendrils sway slowly
// and its glow breathes (SMIL); the pupil never pulses, and the iris (.atan-iris) follows the cursor, or looks at the
// Inventory while the Mote is held (aimAtanEyes). "§" becomes an id prefix per icon class, so the markup stays the same
// from render to render (setHtml skips unchanged HTML). Its static PNGs serve the cursor, item cards and anywhere else.
const ATAN_EYE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" aria-hidden="true"><defs><radialGradient id="§r1" cx="0.5" cy="0.5" r="0.5" ><stop offset="0" stop-color="#7a1aa8" stop-opacity="0.7"/><stop offset="0.55" stop-color="#3a0858" stop-opacity="0.35"/><stop offset="1" stop-color="#14001e" stop-opacity="0"/></radialGradient><radialGradient id="§r2" cx="0.5" cy="0.5" r="0.5" ><stop offset="0" stop-color="#0a0010" stop-opacity="0.9"/><stop offset="0.6" stop-color="#000" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><filter id="§b3" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="4"/></filter><filter id="§d4" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.05" numOctaves="3" seed="301" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="22" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="2"/></filter><filter id="§d5" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.06 0.06" numOctaves="2" seed="302" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="8" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.4"/></filter><filter id="§g6" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur in="SourceGraphic" stdDeviation="1.5" result="b"/><feComponentTransfer in="b" result="b2"><feFuncA type="linear" slope="1.4"/></feComponentTransfer><feMerge><feMergeNode in="b2"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="§g7" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur in="SourceGraphic" stdDeviation="2.5" result="b"/><feComponentTransfer in="b" result="b2"><feFuncA type="linear" slope="1.7"/></feComponentTransfer><feMerge><feMergeNode in="b2"/><feMergeNode in="SourceGraphic"/></feMerge></filter><radialGradient id="§r8" cx="0.5" cy="0.5" r="0.5" ><stop offset="0" stop-color="#ffb0ff" stop-opacity="1"/><stop offset="0.25" stop-color="#c050ff" stop-opacity="1"/><stop offset="0.6" stop-color="#5a0a8a" stop-opacity="1"/><stop offset="1" stop-color="#12001c" stop-opacity="1"/></radialGradient><filter id="§g9" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur in="SourceGraphic" stdDeviation="1.2" result="b"/><feComponentTransfer in="b" result="b2"><feFuncA type="linear" slope="1.5"/></feComponentTransfer><feMerge><feMergeNode in="b2"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><path d="M12 66 a52 52 0 1 0 104 0 a52 52 0 1 0 -104 0Z" fill="url(#§r2)" filter="url(#§b3)"/><path d="M22 64 a42 42 0 1 0 84 0 a42 42 0 1 0 -84 0Z" fill="url(#§r1)" filter="url(#§d4)"><animate attributeName="opacity" values="0.65;1;0.65" dur="8s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></path><g fill="#2a0640" filter="url(#§d5)"><g><path d="M42.2 60.1L39.4 59.9L36.7 59.2L34 58.2L31.5 56.8L29.1 55L27 52.9L25.2 50.5L23.7 47.8L22.6 44.8L21.9 41.7L21.9 41.7L22 45L22.5 48.3L23.5 51.4L25 54.5L26.9 57.4L29.3 59.9L32 62.2L35 64.1L38.3 65.5L41.8 66.5Z"/><animateTransform attributeName="transform" type="rotate" values="-6 42 63.3;6 42 63.3;-6 42 63.3" dur="11.0s" begin="0s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M82.7 72.7L86.2 73.5L89.8 73.7L93.4 73.5L96.8 72.7L100.1 71.5L103.1 69.9L105.9 67.8L108.2 65.5L110.2 62.8L111.8 60L111.8 60L109.7 62.4L107.4 64.5L104.9 66.2L102.1 67.5L99.3 68.4L96.4 68.9L93.5 69L90.6 68.7L87.9 68L85.3 66.9Z"/><animateTransform attributeName="transform" type="rotate" values="-7.5 84 69.8;7.5 84 69.8;-7.5 84 69.8" dur="13.8s" begin="-1.37s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M51.1 51.7L49.3 49.6L47.7 47.3L46.5 44.7L45.6 41.9L45.2 39L45.1 36L45.5 33L46.2 30L47.5 27.1L49.1 24.4L49.1 24.4L46.9 26.8L45.1 29.6L43.6 32.6L42.5 35.8L42 39.2L41.9 42.7L42.3 46.2L43.2 49.6L44.6 53L46.5 56.1Z"/><animateTransform attributeName="transform" type="rotate" values="-9 48.8 53.9;9 48.8 53.9;-9 48.8 53.9" dur="13.0s" begin="-2.74s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M69.2 78.2L71.3 81.2L73.7 83.9L76.5 86.1L79.5 88L82.7 89.3L86 90.2L89.4 90.6L92.7 90.6L96 90L99.1 89L99.1 89L96 89.4L92.8 89.3L89.8 88.8L86.9 87.8L84.2 86.5L81.8 84.9L79.6 82.9L77.8 80.7L76.3 78.3L75.2 75.8Z"/><animateTransform attributeName="transform" type="rotate" values="-6 72.2 77;6 72.2 77;-6 72.2 77" dur="12.2s" begin="-4.11s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M67.2 50L67.3 47.2L67.8 44.5L68.7 41.7L70 39.1L71.6 36.7L73.6 34.5L76 32.6L78.6 30.9L81.5 29.7L84.5 28.8L84.5 28.8L81.3 29.1L78 29.8L74.9 31L71.9 32.6L69.2 34.6L66.7 37.1L64.6 39.9L62.9 43L61.6 46.4L60.8 50Z"/><animateTransform attributeName="transform" type="rotate" values="-7.5 64 50;7.5 64 50;-7.5 64 50" dur="11.4s" begin="-5.48s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M52.8 75.8L52.2 79.4L52.2 83L52.6 86.6L53.5 90L54.9 93.2L56.7 96.1L58.9 98.7L61.3 101L64.1 102.8L67 104.3L67 104.3L64.5 102.3L62.3 100.1L60.4 97.6L59 95L57.9 92.2L57.3 89.3L57.1 86.4L57.3 83.5L57.8 80.8L58.8 78.2Z"/><animateTransform attributeName="transform" type="rotate" values="-9 55.8 77;9 55.8 77;-9 55.8 77" dur="14.2s" begin="-6.85s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M81.5 56.1L83.5 54.2L85.8 52.5L88.3 51.1L91 50.1L93.9 49.5L96.9 49.3L99.9 49.5L102.9 50.1L105.9 51.2L108.6 52.7L108.6 52.7L106.1 50.6L103.3 48.9L100.2 47.6L96.9 46.7L93.5 46.3L90 46.4L86.6 47L83.2 48.1L79.9 49.7L76.9 51.7Z"/><animateTransform attributeName="transform" type="rotate" values="-6 79.2 53.9;6 79.2 53.9;-6 79.2 53.9" dur="13.4s" begin="-8.22s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M42.7 66.9L39.8 69.1L37.2 71.7L35.1 74.5L33.4 77.6L32.2 80.9L31.5 84.3L31.3 87.7L31.5 91L32.2 94.2L33.3 97.3L33.3 97.3L32.8 94.1L32.8 91L33.1 88L33.9 85L35.1 82.3L36.6 79.8L38.5 77.5L40.6 75.6L42.9 74L45.3 72.7Z"/><animateTransform attributeName="transform" type="rotate" values="-7.5 44 69.8;7.5 44 69.8;-7.5 44 69.8" dur="12.6s" begin="-9.59s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M86.2 66.5L88.9 66.5L91.7 66.8L94.5 67.6L97.1 68.7L99.7 70.2L102 72.1L104 74.4L105.8 76.9L107.2 79.7L108.2 82.7L108.2 82.7L107.8 79.5L106.9 76.3L105.6 73.2L103.8 70.3L101.6 67.7L99 65.4L96.1 63.4L92.9 61.8L89.4 60.7L85.8 60.1Z"/><animateTransform attributeName="transform" type="rotate" values="-9 86 63.3;9 86 63.3;-9 86 63.3" dur="11.8s" begin="-10.96s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g></g><g fill="none" stroke="#b44cff" stroke-width=".7" filter="url(#§g6)"><animate attributeName="opacity" values="0.35;0.8;0.35" dur="8s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/><g><path d="M42.2 60.1L39.4 59.9L36.7 59.2L34 58.2L31.5 56.8L29.1 55L27 52.9L25.2 50.5L23.7 47.8L22.6 44.8L21.9 41.7L21.9 41.7L22 45L22.5 48.3L23.5 51.4L25 54.5L26.9 57.4L29.3 59.9L32 62.2L35 64.1L38.3 65.5L41.8 66.5Z"/><animateTransform attributeName="transform" type="rotate" values="-6 42 63.3;6 42 63.3;-6 42 63.3" dur="11.0s" begin="0s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M82.7 72.7L86.2 73.5L89.8 73.7L93.4 73.5L96.8 72.7L100.1 71.5L103.1 69.9L105.9 67.8L108.2 65.5L110.2 62.8L111.8 60L111.8 60L109.7 62.4L107.4 64.5L104.9 66.2L102.1 67.5L99.3 68.4L96.4 68.9L93.5 69L90.6 68.7L87.9 68L85.3 66.9Z"/><animateTransform attributeName="transform" type="rotate" values="-7.5 84 69.8;7.5 84 69.8;-7.5 84 69.8" dur="13.8s" begin="-1.37s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M51.1 51.7L49.3 49.6L47.7 47.3L46.5 44.7L45.6 41.9L45.2 39L45.1 36L45.5 33L46.2 30L47.5 27.1L49.1 24.4L49.1 24.4L46.9 26.8L45.1 29.6L43.6 32.6L42.5 35.8L42 39.2L41.9 42.7L42.3 46.2L43.2 49.6L44.6 53L46.5 56.1Z"/><animateTransform attributeName="transform" type="rotate" values="-9 48.8 53.9;9 48.8 53.9;-9 48.8 53.9" dur="13.0s" begin="-2.74s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M69.2 78.2L71.3 81.2L73.7 83.9L76.5 86.1L79.5 88L82.7 89.3L86 90.2L89.4 90.6L92.7 90.6L96 90L99.1 89L99.1 89L96 89.4L92.8 89.3L89.8 88.8L86.9 87.8L84.2 86.5L81.8 84.9L79.6 82.9L77.8 80.7L76.3 78.3L75.2 75.8Z"/><animateTransform attributeName="transform" type="rotate" values="-6 72.2 77;6 72.2 77;-6 72.2 77" dur="12.2s" begin="-4.11s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M67.2 50L67.3 47.2L67.8 44.5L68.7 41.7L70 39.1L71.6 36.7L73.6 34.5L76 32.6L78.6 30.9L81.5 29.7L84.5 28.8L84.5 28.8L81.3 29.1L78 29.8L74.9 31L71.9 32.6L69.2 34.6L66.7 37.1L64.6 39.9L62.9 43L61.6 46.4L60.8 50Z"/><animateTransform attributeName="transform" type="rotate" values="-7.5 64 50;7.5 64 50;-7.5 64 50" dur="11.4s" begin="-5.48s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M52.8 75.8L52.2 79.4L52.2 83L52.6 86.6L53.5 90L54.9 93.2L56.7 96.1L58.9 98.7L61.3 101L64.1 102.8L67 104.3L67 104.3L64.5 102.3L62.3 100.1L60.4 97.6L59 95L57.9 92.2L57.3 89.3L57.1 86.4L57.3 83.5L57.8 80.8L58.8 78.2Z"/><animateTransform attributeName="transform" type="rotate" values="-9 55.8 77;9 55.8 77;-9 55.8 77" dur="14.2s" begin="-6.85s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M81.5 56.1L83.5 54.2L85.8 52.5L88.3 51.1L91 50.1L93.9 49.5L96.9 49.3L99.9 49.5L102.9 50.1L105.9 51.2L108.6 52.7L108.6 52.7L106.1 50.6L103.3 48.9L100.2 47.6L96.9 46.7L93.5 46.3L90 46.4L86.6 47L83.2 48.1L79.9 49.7L76.9 51.7Z"/><animateTransform attributeName="transform" type="rotate" values="-6 79.2 53.9;6 79.2 53.9;-6 79.2 53.9" dur="13.4s" begin="-8.22s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M42.7 66.9L39.8 69.1L37.2 71.7L35.1 74.5L33.4 77.6L32.2 80.9L31.5 84.3L31.3 87.7L31.5 91L32.2 94.2L33.3 97.3L33.3 97.3L32.8 94.1L32.8 91L33.1 88L33.9 85L35.1 82.3L36.6 79.8L38.5 77.5L40.6 75.6L42.9 74L45.3 72.7Z"/><animateTransform attributeName="transform" type="rotate" values="-7.5 44 69.8;7.5 44 69.8;-7.5 44 69.8" dur="12.6s" begin="-9.59s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g><g><path d="M86.2 66.5L88.9 66.5L91.7 66.8L94.5 67.6L97.1 68.7L99.7 70.2L102 72.1L104 74.4L105.8 76.9L107.2 79.7L108.2 82.7L108.2 82.7L107.8 79.5L106.9 76.3L105.6 73.2L103.8 70.3L101.6 67.7L99 65.4L96.1 63.4L92.9 61.8L89.4 60.7L85.8 60.1Z"/><animateTransform attributeName="transform" type="rotate" values="-9 86 63.3;9 86 63.3;-9 86 63.3" dur="11.8s" begin="-10.96s" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1" repeatCount="indefinite"/></g></g><path d="M26 64 Q64 30 102 64 Q64 98 26 64Z" fill="#08020c" stroke="#c070ff" stroke-width="1.4" filter="url(#§g7)"/><clipPath id="§lens"><path d="M26 64 Q64 30 102 64 Q64 98 26 64Z"/></clipPath><g clip-path="url(#§lens)"><g class="atan-iris"><circle cx="64" cy="64" r="20" fill="url(#§r8)"/><g opacity=".55" stroke="#2a0040" stroke-width=".8"><path d="M70 64L83 64"/><path d="M69.6 66.1L81.9 70.5"/><path d="M68.6 67.9L78.6 76.2"/><path d="M67 69.2L73.5 80.5"/><path d="M65 69.9L67.3 82.7"/><path d="M63 69.9L60.7 82.7"/><path d="M61 69.2L54.5 80.5"/><path d="M59.4 67.9L49.4 76.2"/><path d="M58.4 66.1L46.1 70.5"/><path d="M58 64L45 64"/><path d="M58.4 61.9L46.1 57.5"/><path d="M59.4 60.1L49.4 51.8"/><path d="M61 58.8L54.5 47.5"/><path d="M63 58.1L60.7 45.3"/><path d="M65 58.1L67.3 45.3"/><path d="M67 58.8L73.5 47.5"/><path d="M68.6 60.1L78.6 51.8"/><path d="M69.6 61.9L81.9 57.5"/></g><path d="M64 46Q69 64 64 82Q59 64 64 46Z" fill="#000"/><path d="M64 46Q69 64 64 82Q59 64 64 46Z" fill="none" stroke="#ff7af0" stroke-width=".8" opacity=".8" filter="url(#§g9)"/></g><circle cx="57" cy="57" r="2.4" fill="#fff" opacity=".85"/></g></svg>`;
const moteIconHtml = (type, cls = "mote-icon") => type === "mirror" ? ATAN_EYE_SVG.replace("<svg ", `<svg class="${cls} atan-eye-live" `).replaceAll("§", `atanE-${cls}-`) :
    `<img class="${cls}" src="icons/motes/${type}.png" srcset="icons/motes/${type}@2x.png 2x" alt="" draggable="false">`;

// Points every live Eye's iris at the cursor (at most 9 by 4 units off centre, easing in with distance), or at the
// Inventory grid while Atan's Mote is held. A newly drawn Eye joins the shared animation clock and snaps to its gaze.
let atanPointer = null, atanAimQueued = false;
function aimAtanEyes() {
    const eyes = document.querySelectorAll(".atan-eye-live");
    if (!eyes.length) return;
    const grid = heldMote === "mirror" ? el("inventoryGrid")?.getBoundingClientRect() : null,
        target = grid?.width ? { x: grid.left + grid.width / 2, y: grid.top + grid.height / 2 } : atanPointer;
    eyes.forEach(svg => {
        const iris = svg.querySelector(".atan-iris"), box = svg.getBoundingClientRect(), fresh = !svg.dataset.atanLive;
        if (!iris || !box.width) return;
        if (fresh) { svg.dataset.atanLive = "1"; try { svg.setCurrentTime(performance.now() / 1000) } catch { } }
        let x = 0, y = 0;
        if (target) {
            const dx = target.x - (box.left + box.width / 2), dy = target.y - (box.top + box.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 240);
            x = dx / d * 9 * k; y = dy / d * 4 * k
        }
        if (fresh) { iris.style.transition = "none"; requestAnimationFrame(() => { iris.style.transition = "" }) }
        iris.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`
    })
}
document.addEventListener("pointermove", event => {
    atanPointer = { x: event.clientX, y: event.clientY };
    if (atanAimQueued) return;
    atanAimQueued = true;
    requestAnimationFrame(() => { atanAimQueued = false; aimAtanEyes() })
}, { passive: true });
setInterval(aimAtanEyes, 400);
new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes].some(node => node.nodeType === 1 && (node.matches(".atan-eye-live") || node.querySelector(".atan-eye-live"))))) aimAtanEyes()
}).observe(document.documentElement, { childList: true, subtree: true });

let heldMote = null,     // the Mote on the cursor, or null
    moteUsedAt = 0,      // when a Mote last landed (a fast second click must not become a double-click equip)
    motePointer = null,  // last pointer position and target, for redrawing the cursor note after a render
    moteFrame = 0;

const moteCursor = (() => {
    const node = document.createElement("div");
    node.id = "moteCursor";
    node.className = "mote-cursor";
    node.hidden = true;
    node.setAttribute("aria-hidden", "true");
    document.body.append(node);
    return node
})();

// Why the held Mote can't go on this item ("" = it can), from the same rules the bench rail uses.
function moteReason(type, item) {
    if (!item) return "";
    const option = craftOptions(item).find(([key]) => key === type);
    return option ? option[2] : "Can't be used on this"
}

// With a Mote held, every item tile shows at a glance whether it takes that Mote: a soft glow if so, greyed if not.
// Same rules as the cursor note (moteReason); re-marked after any render while held, batched to one frame.
let moteMarkFrame = 0;
function markMoteTargets() {
    moteMarkFrame = 0;
    document.querySelectorAll(".item-tile[data-item-tile]").forEach(tile => {
        const item = heldMote && getItem(Number(tile.dataset.itemTile)),
            ok = Boolean(item) && !moteReason(heldMote, item);
        tile.classList.toggle("mote-ok", ok);
        tile.classList.toggle("mote-no", Boolean(heldMote) && !ok)
    })
}
new MutationObserver(records => {
    if (heldMote && !moteMarkFrame && records.some(record => !moteCursor.contains(record.target))) moteMarkFrame = requestAnimationFrame(markMoteTargets)
}).observe(document.body, { childList: true, subtree: true });

function pickMote(type) {
    if (heldMote === type) return dropMote();
    if (!(player.currencies[type] > 0)) return;
    heldMote = type;
    moteCursor.className = `mote-cursor cur-${type}`;
    moteCursor.innerHTML = `<span class="mote-note"></span>`;
    moteCursor.hidden = false;
    // The pointer itself becomes the Mote (32px, like the game's other cursors), its centre the hotspot.
    document.body.style.setProperty("--cur-mote", `url(icons/motes/cursor/${type}.png) 16 16, auto`);
    document.body.classList.add("mote-held");
    drawMoteCursor();
    renderInventory();
    markMoteTargets()
}

function dropMote(render = true) {
    if (!heldMote) return;
    if (armedButton?.startsWith(`${heldMote}:`)) armedButton = null;
    heldMote = null;
    moteCursor.hidden = true;
    document.body.classList.remove("mote-held");
    if (render) renderInventory();
    markMoteTargets()
}

// Use the held Mote on an item. Reflected, and Twisted on a worn item or a Unique, ask for a second click.
function useHeldMote(id, keep) {
    const type = heldMote, item = getItem(id);
    if (!type || !item) return;
    const reason = moteReason(type, item),
        onBench = !el("benchModal").hidden && id === benchItemId;
    if (reason || (onBench && benchLocked())) return refuseMote();
    const twice = type === "mirror" || (type === "twisting" && twistNeedsConfirm(item));
    if (twice && !confirmTwice(`${type}:${id}`)) return drawMoteCursor();
    if (onBench) benchWatch(() => MOTE_USE[type](id));
    else MOTE_USE[type](id);
    moteUsedAt = Date.now();
    if (!keep || !(player.currencies[type] > 0)) dropMote();
    else drawMoteCursor()
}

function refuseMote() {
    moteCursor.classList.remove("refused");
    void moteCursor.offsetWidth; // restart the flash
    moteCursor.classList.add("refused")
}

// The note beside the Mote cursor names the Mote, or says why it can't go on the item under it.
function drawMoteCursor() {
    if (!heldMote || !motePointer) return;
    const { x, y, target } = motePointer,
        tile = target?.closest?.("[data-item-tile]"),
        item = tile && getItem(Number(tile.dataset.itemTile)),
        reason = tile ? (item ? moteReason(heldMote, item) : "Take it to your Inventory first") : "",
        armed = item && armedButton === `${heldMote}:${item.id}`,
        note = moteCursor.querySelector(".mote-note");
    moteCursor.style.transform = `translate(${x / uiZoom}px, ${y / uiZoom}px)`;
    moteCursor.classList.toggle("flip", x / uiZoom > viewW() - 240);
    note.hidden = !tile;
    note.textContent = armed ? "Click again to confirm" : reason || `${currencyNames[heldMote]} · ${formatCount(player.currencies[heldMote])}`;
    note.classList.toggle("bad", Boolean(reason));
    note.classList.toggle("armed", Boolean(armed))
}

document.addEventListener("pointermove", event => {
    if (!heldMote) return;
    motePointer = { x: event.clientX, y: event.clientY, target: event.target };
    if (!moteFrame) moteFrame = requestAnimationFrame(() => { moteFrame = 0; drawMoteCursor() })
}, { passive: true });
moteCursor.addEventListener("animationend", () => moteCursor.classList.remove("refused"));

// Left or right click on a Mote socket picks that Mote up (or puts the held one back). With a Mote held, only a left
// click on gear uses it; a right-click anywhere else, or any click off gear, puts it back. Capture phase, so that
// click does nothing else. A left click on a tile's padlock still toggles the lock.
function moteClick(event) {
    const cell = event.target.closest?.("[data-pick-mote]");
    if (cell) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!cell.disabled) pickMote(cell.dataset.pickMote);
        return
    }
    if (!heldMote || (event.type === "click" && event.target.closest?.("[data-lock]"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const tile = event.type === "click" && event.target.closest?.("[data-item-tile]"), id = tile && Number(tile.dataset.itemTile);
    if (!tile) dropMote();
    else if (getItem(id)) useHeldMote(id, event.shiftKey);
    else refuseMote()
}
document.addEventListener("click", moteClick, true);
document.addEventListener("contextmenu", moteClick, true);
document.addEventListener("dblclick", event => {
    if ((heldMote || Date.now() - moteUsedAt < 600) && event.target.closest("[data-item-tile]")) event.stopImmediatePropagation()
}, true);
document.addEventListener("dragstart", event => { if (heldMote) event.preventDefault() }, true);
window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !heldMote) return;
    event.stopImmediatePropagation();
    dropMote()
}, true);

// Each socket's short name, top-left, so a Mote reads at a glance.
const MOTE_SHORT = { transmute: "Sub", alteration: "Light", binding: "Bound", chaos: "Havoc", scouring: "Null", exalted: "Aug",
    twisting: "Twist", annulment: "Void", divine: "Holy", sacred: "Asc", dominance: "Trans", mirror: "Atan" };
// The Loot column's Motes section (renderInventory), under Gold. The held Mote's cell shows it lifted out.
function renderMoteGrid() {
    if (heldMote && !(player.currencies[heldMote] > 0)) dropMote(false);
    return `<h4 class="loot-head mote-head">Motes</h4><div class="mote-grid">${CURRENCY_KEYS.filter(moteSeen).map(type => {
        const count = player.currencies[type];
        return `<button type="button" class="mote-cell cur-${type}${heldMote === type ? " held" : ""}" data-pick-mote="${type}" ${count > 0 ? "" : "disabled"}
            data-tip="${escapeHtml(count > 0 ? `${currencyNames[type]} (${count.toLocaleString()})\n${MOTE_BLURBS[type]}\nLeft- or right-click to pick up, then left-click an item. Hold Shift to use it again and again.` : `${currencyNames[type]}: none left`)}"><i>${MOTE_SHORT[type]}</i>${moteIconHtml(type)}<b>${formatCount(count)}</b></button>`
    }).join("")}</div>`
}
