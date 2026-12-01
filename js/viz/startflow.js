// Engine-start flow trainer (GL1 "Start and taxi"). The 15 (round gauges) or 16 (G1000) POH items, from chairfly.js DRILLS.start,
// grouped into four phases (Set up, Prime, Start, After start) on a simplified 172S panel. The control for each item lights blue
// in POH order, with a dashed line for the hand's path from the last control. Three modes in fixed positions:
//   Learn    step through: the control lights up and each item says why;
//   Practice tap the control for the next item (a miss names the phase, a second miss shows it);
//   Recall   no labels and no hints: tap the controls from memory, scored at the end.
// It ends with "flow, then verify with the printed checklist" (AFH 1, AC 120-71B 5.1.2). Warm engine skips Prime (POH note).
// Static: draws only on a tap (no animation loop). Sources: C172S POH 4 (round-gauge and NAV III), AFH 1 and 2, PHAK 2.
import { frame, chips, row } from "./base.js?v=d1f1b37244";
import { h, s, esc } from "../core/util.js?v=d1f1b37244";
import { rich } from "../core/rich.js?v=d1f1b37244";
import { DRILLS } from "./chairfly.js?v=d1f1b37244";
const T = (attrs, str) => { const e = s("text", attrs); e.textContent = str; return e; };
const PH = ["Set up", "Prime", "Start", "After start"];
// [control, phase, why] for each POH item, in order (text comes from DRILLS.start)
const WHY = {
  thr: "A crack of [[throttle]] gives just enough air to catch and idle low, not race.",
  cut: "[[Idle cutoff]] keeps fuel out of the cylinders until you're ready to prime.",
  prop: "Look all around, behind the airplane too. Just before you crank, you'll call \"Clear!\" out the window and wait for an answer.",
  mst: "The [[master switch]] powers the electrical system: the [[starter]], fuel pump and lights all need it.",
  bcn: "The [[beacon|Anticollision lights]] warns people nearby that a propeller is about to turn.",
  pon: "The [[auxiliary fuel pump]] pushes fuel to the [[fuel injection]] system for priming.",
  prime: "Primes the cylinders: rich until fuel flow is steady, about 3 to 5 seconds, then cutoff so it doesn't flood.",
  poff: "Priming is done. Once the engine runs, its own fuel pump takes over.",
  key: "Brakes held, one hand on the throttle. Release to BOTH the moment it fires: the [[starter]] isn't built to run long.",
  rich: "Fuel flows to the cylinders, so the engine keeps running. Set about 1,000 [[RPM]].",
  oil: "[[Oil pressure]] should rise toward the green within about 30 seconds. If it doesn't, shut down.",
  nav: "[[Position lights]] are required from sunset to sunrise; many pilots use them by day too.",
  avn: "Avionics come on only after the start, away from the starter's voltage spikes (POH caution).",
  rad: "Set your frequencies and listen to the [[ATIS]] before you taxi.",
  flp: "The flaps went down for the preflight walk-around. Bring them up for the taxi.",
  stby: "Proves the [[standby battery]] can run the [[PFD]] if main power fails: TEST for 10 seconds with the lamp on, then ARM.",
  eis: "Confirms the engine display and the standby battery work before the main battery comes on: no red X's, BUS E at least 24 volts.",
  amps: "The [[alternator]] is now charging: amps positive, and the LOW VOLTS [[annunciator]] gone.",
};
const SEQ = {
  r: [["thr", 0, "thr"], ["mix", 0, "cut"], ["prop", 0, "prop"], ["mst", 0, "mst"], ["bcn", 0, "bcn"], ["pump", 1, "pon"], ["mix", 1, "prime"], ["pump", 1, "poff"], ["key", 2, "key"], ["mix", 2, "rich"], ["eng", 2, "oil"], ["nav", 3, "nav"], ["avn", 3, "avn"], ["rad", 3, "rad"], ["flp", 3, "flp"]],
  g: [["thr", 0, "thr"], ["mix", 0, "cut"], ["stby", 0, "stby"], ["eng", 0, "eis"], ["prop", 0, "prop"], ["mst", 0, "mst"], ["bcn", 0, "bcn"], ["pump", 1, "pon"], ["mix", 1, "prime"], ["pump", 1, "poff"], ["key", 2, "key"], ["mix", 2, "rich"], ["eng", 2, "oil"], ["eng", 3, "amps"], ["nav", 3, "nav"], ["avn", 3, "avn"]],
};
// Simplified panel (viewBox 360 x 196). Labels alternate between two lines (y 176 / 188) so neighbours never overlap.
const CT = {
  prop: { x: 180, y: 13, l: "PROP AREA", ly: 0 }, eng: { x: 38, y: 71, l: "ENGINE", ly: 124 }, rad: { x: 250, y: 73, l: "RADIOS", ly: 124 },
  key: { x: 22, y: 152, l: "IGNITION", ly: 176 }, mst: { x: 55, y: 152, l: "MASTER", ly: 188 }, stby: { x: 82, y: 152, l: "STBY BATT", ly: 176 },
  pump: { x: 108, y: 152, l: "FUEL PUMP", ly: 188 }, bcn: { x: 130, y: 152, l: "BEACON", ly: 176 }, nav: { x: 188, y: 152, l: "NAV", ly: 188 },
  avn: { x: 233, y: 152, l: "AVIONICS", ly: 176 }, thr: { x: 262, y: 152, l: "THROTTLE", ly: 188 }, mix: { x: 296, y: 152, l: "MIXTURE", ly: 176 }, flp: { x: 336, y: 147, l: "FLAPS", ly: 188 },
};
const NAMES = { prop: "the propeller area", eng: "the engine gauges", rad: "the radios", key: "the ignition switch", mst: "the master switch", stby: "the STBY BATT switch", pump: "the fuel pump switch", bcn: "the beacon switch", nav: "the nav light switch", avn: "the avionics switch", thr: "the throttle", mix: "the mixture", flp: "the flap lever" };
let panel = (() => { try { return localStorage.getItem("sqs.panel") === "g" ? "g" : "r"; } catch (e) { return "r"; } })();
export function mount(host) {
  let mode = "learn", warm = false, i = 0, miss = 0, tries = 0, firstOk = 0, missed = [], t0 = 0, done = false;
  const F = frame(host, { cls: "capin startflow ctrl-top", corners: {} }); F.root.insertBefore(F.ctrl, F.stage);
  const wrap = h("div", { class: "sf-wrap" }); F.stage.append(wrap);
  const phases = h("div", { class: "sf-phases" }); const svg = s("svg", { viewBox: "0 0 360 196", class: "sf-panel", role: "group", "aria-label": "Simplified Cessna 172S instrument panel" });
  const card = h("div", { class: "sf-card", "aria-live": "polite" }); const btns = h("div", { class: "sf-btns" }); wrap.append(phases, svg, card, btns);
  const list = () => { const S = SEQ[panel], txt = panel === "g" ? DRILLS.start.steps : DRILLS.start.r; return S.map(([c, p, w], k) => ({ c, p, w, t: txt[k] })).filter((x) => !(warm && x.p === 1)); };
  const G = {};   // control id -> <g>
  function drawPanel() { svg.innerHTML = ""; for (const k in G) delete G[k]; const add = (el) => (svg.append(el), el);
    const ln = (x1, y1, x2, y2, c = "sf-faint") => add(s("line", { x1, y1, x2, y2, class: c }));
    const rc = (x, y, w, hh, c = "sf-faint", rx = 3) => s("rect", { x, y, width: w, height: hh, rx, class: c });
    ln(4, 26, 356, 26, "sf-edge");   // glareshield
    for (const [x, y] of [[95, 52], [135, 52], [175, 52], [95, 92], [135, 92], [175, 92]]) if (panel === "r") add(s("circle", { cx: x, cy: y, r: 16, class: "sf-faint" }));
    if (panel === "g") { add(rc(70, 34, 104, 82)); add(T({ x: 122, y: 80, class: "sf-dim" }, "PFD")); add(rc(206, 34, 112, 82)); add(T({ x: 272, y: 80, class: "sf-dim" }, "MFD")); add(rc(182, 40, 16, 70)); }
    const ctl = (id, draw) => { if (panel === "r" && id === "stby") return; if (panel === "g" && id === "rad") return;
      const g = s("g", { class: "sf-c", tabindex: "0", role: "button", "aria-label": NAMES[id] }); draw(g); const c = CT[id]; svg.append(g);
      // a generous invisible touch target around the drawn control (at least 28 x 32 units)
      const bb = g.getBBox(), w = Math.max(28, bb.width + 8), hh = Math.max(32, bb.height + 8); g.prepend(s("rect", { x: bb.x + bb.width / 2 - w / 2, y: bb.y + bb.height / 2 - hh / 2, width: w, height: hh, class: "sf-hit" }));
      const lab = id === "key" && panel === "g" ? "MAGNETOS" : c.l; g.setAttribute("aria-label", id === "key" && panel === "g" ? "the magnetos switch" : NAMES[id]);
      if (c.ly) { if (c.ly > 170) g.append(s("line", { x1: c.x, y1: 165, x2: c.x, y2: c.ly - 9, class: "sf-tick" })); g.append(T({ x: c.x, y: c.ly, class: "sf-lab" }, lab)); }
      else g.append(T({ x: c.x + 52, y: c.y + 4, class: "sf-lab", style: "text-anchor:start" }, c.l));
      g.addEventListener("click", () => tap(id)); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(id); } }); G[id] = g; };
    ctl("prop", (g) => { g.append(s("ellipse", { cx: 180, cy: 13, rx: 44, ry: 6, class: "sf-body" }), s("circle", { cx: 180, cy: 13, r: 3, class: "sf-body" })); });
    CT.eng.x = panel === "g" ? 220 : 38;
    ctl("eng", (g) => { if (panel === "g") g.append(s("rect", { x: 208, y: 38, width: 24, height: 74, rx: 2, class: "sf-body" }), ...[50, 64, 78, 92].map((y) => s("line", { x1: 212, y1: y, x2: 228, y2: y, class: "sf-faint" })));
      else g.append(...[36, 54, 72, 90].map((y) => s("rect", { x: 14, y, width: 48, height: 14, rx: 3, class: "sf-body" }))); });
    ctl("rad", (g) => { g.append(...[34, 54, 74, 94].map((y) => s("rect", { x: 220, y, width: 60, height: 16, rx: 2, class: "sf-body" }))); });
    ctl("key", (g) => { g.append(s("circle", { cx: 22, cy: 152, r: 10, class: "sf-body" }), s("line", { x1: 22, y1: 146, x2: 22, y2: 158, class: "sf-mark" })); });
    ctl("mst", (g) => { g.append(s("rect", { x: 46, y: 141, width: 8, height: 22, rx: 2, class: "sf-body" }), s("rect", { x: 56, y: 141, width: 8, height: 22, rx: 2, class: "sf-body" })); });
    ctl("stby", (g) => { g.append(s("rect", { x: 77, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })); });
    for (const x of [150, 169, 207]) add(rc(x - 5, 142, 10, 20));   // LAND, TAXI, STROBE
    ctl("pump", (g) => { g.append(s("rect", { x: 103, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })); });
    ctl("bcn", (g) => { g.append(s("rect", { x: 125, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })); });
    ctl("nav", (g) => { g.append(s("rect", { x: 183, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })); });
    ctl("avn", (g) => { g.append(s("rect", { x: 223, y: 141, width: panel === "g" ? 9 : 18, height: 22, rx: 2, class: "sf-body" })); if (panel === "g") g.append(s("rect", { x: 234, y: 141, width: 9, height: 22, rx: 2, class: "sf-body" })); });
    ctl("thr", (g) => { g.append(s("line", { x1: 262, y1: 132, x2: 262, y2: 144, class: "sf-faint" }), s("circle", { cx: 262, cy: 152, r: 8, class: "sf-body" })); });
    ctl("mix", (g) => { g.append(s("line", { x1: 296, y1: 132, x2: 296, y2: 144, class: "sf-faint" }), s("circle", { cx: 296, cy: 152, r: 8, class: "sf-body" }), s("circle", { cx: 296, cy: 152, r: 4, class: "sf-mark" })); });
    ctl("flp", (g) => { g.append(s("rect", { x: 332, y: 128, width: 8, height: 36, rx: 3, class: "sf-faint" }), s("rect", { x: 326, y: 128, width: 20, height: 8, rx: 2, class: "sf-body" })); });
    add(s("line", { class: "sf-path", x1: 0, y1: 0, x2: 0, y2: 0, "marker-end": "url(#sfarr)", visibility: "hidden" }));
    const defs = s("defs"); const m = s("marker", { id: "sfarr", viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 6, markerHeight: 6, orient: "auto" }); m.append(s("path", { d: "M0,0 L8,4 L0,8 z", class: "sf-arrhead" })); defs.append(m); svg.prepend(defs); }
  const nb = (label, fn, cls = "btn") => { const b = h("button", { type: "button", class: cls }, label); b.onclick = fn; return b; };
  function reset() { i = 0; miss = 0; tries = 0; firstOk = 0; missed = []; t0 = 0; done = false; drawPanel(); fitCard(); render(); }
  function tap(id) { if (mode === "learn" || done) return; const L = list(), it = L[i]; if (!t0) t0 = performance.now();
    if (id === it.c) { if (!tries) firstOk++; else missed.push(it.t); tries = 0; i++; if (i >= L.length) done = true; render(it); return; }
    miss++; tries++; const g = G[id]; if (g) { g.classList.remove("bad"); void g.getBBox(); g.classList.add("bad"); setTimeout(() => g.classList.remove("bad"), 450); }
    render(null, tries); }
  function render(justDone = null, tries2 = 0) { const L = list(), it = L[Math.min(i, L.length - 1)], prev = i > 0 ? L[i - 1] : null;
    svg.classList.toggle("nolab", mode === "recall");
    // phases
    phases.innerHTML = PH.map((p, k) => { const n = L.filter((x) => x.p === k).length, skip = warm && k === 1, cur = !done && it.p === k, past = done || L.findIndex((x) => x.p === k) < i && !cur;
      return `<div class="sf-ph${cur ? " cur" : ""}${past && !skip ? " past" : ""}${skip ? " sf-skip" : ""}"><span class="sf-pn">${esc(p)}</span><span class="sf-pc">${skip ? "warm: skip" : n + (n === 1 ? " item" : " items")}</span></div>`; }).join("");
    // controls
    const show = !done && (mode === "learn" || (mode === "practice" && tries2 >= 2)) ? it.c : null;
    for (const [id, g] of Object.entries(G)) { g.classList.toggle("on", id === show); g.classList.toggle("was", mode !== "recall" && !done && prev && id === prev.c && id !== show); }
    const path = svg.querySelector(".sf-path"), a = prev && CT[prev.c], b = show && CT[show];
    if (mode === "learn" && a && b && prev.c !== show) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), k = Math.min(14, d / 3);
      path.setAttribute("x1", a.x + (dx / d) * k); path.setAttribute("y1", a.y + (dy / d) * k); path.setAttribute("x2", b.x - (dx / d) * k); path.setAttribute("y2", b.y - (dy / d) * k); path.setAttribute("visibility", "visible"); }
    else path.setAttribute("visibility", "hidden");
    // card + buttons (same slots in every mode, so nothing jumps)
    btns.innerHTML = "";
    if (done) { const sec = t0 ? Math.round((performance.now() - t0) / 1000) : 0;
      card.innerHTML = `<span class="label">${mode === "learn" ? "Flow learned" : `Flow complete · ${firstOk} of ${L.length} first try${mode === "recall" ? ` · ${sec} s` : ""}`}</span><p class="sf-item">Now verify with the printed checklist.</p><p class="sf-why">Read each item and confirm it's set, then say "checklist complete."${missed.length ? ` Missed: ${missed.map((x) => esc(x.split(":")[0])).join(", ")}.` : ""}</p>`;
      btns.append(nb("Again", reset, "btn pri"), nb(mode === "learn" ? "Practice it" : mode === "practice" ? "Try recall" : "Back to learn", () => { modeChips.set(mode === "learn" ? "practice" : mode === "practice" ? "recall" : "learn"); setMode(mode === "learn" ? "practice" : mode === "practice" ? "recall" : "learn"); }, "btn ghost")); return; }
    const head = `<span class="label">Step ${i + 1} of ${L.length} · ${esc(PH[it.p])}</span>`;
    if (mode === "learn") { card.innerHTML = `${head}<p class="sf-item">${esc(it.t)}</p><p class="sf-why">${rich(WHY[it.w])}</p>`;
      const back = nb("← Back", () => { if (i > 0) { i--; render(); } }, "btn ghost"); back.disabled = i === 0; btns.append(back, nb(i === L.length - 1 ? "Finish →" : "Next →", () => { i++; if (i >= L.length) { i = L.length; done = true; } render(); }, "btn pri")); return; }
    const last = justDone ? `<p class="sf-ok">✓ ${esc(justDone.t)}${mode === "practice" ? ` <span class="sf-why">${rich(WHY[justDone.w])}</span>` : ""}</p>` : "";
    const hint = tries2 === 1 && mode === "practice" ? `<p class="sf-why">Not that one. You're in ${esc(PH[it.p])}: what comes next?</p>` : tries2 >= 2 && mode === "practice" ? `<p class="sf-why">It's ${esc(G[it.c] ? G[it.c].getAttribute("aria-label") : NAMES[it.c])}, lit in blue.</p>` : tries2 && mode === "recall" ? `<p class="sf-why">Not that one.</p>` : "";
    card.innerHTML = `${head}<p class="sf-item">${mode === "practice" ? "Tap the control for the next item." : "From memory: tap the next control."}</p>${hint || last}`;
    btns.append(nb("Start over", reset, "btn ghost"), nb(mode === "practice" ? "Show me" : "Skip", () => { if (mode === "practice") render(null, 2); else { missed.push(it.t); tries = 0; i++; if (i >= L.length) done = true; render(); } }, "btn ghost")); }
  // The card keeps the height of its tallest possible content, so the buttons under it never move.
  function fitCard() { const L = ["r", "g"].flatMap((pn) => SEQ[pn].map(([c, p, w], k) => ({ w, t: (pn === "g" ? DRILLS.start.steps : DRILLS.start.r)[k] }))), keep = card.innerHTML; card.style.minHeight = "0"; let mx = 0;
    for (const it of L) { card.innerHTML = `<span class="label">Step 10 of 16 · After start</span><p class="sf-item">${esc(it.t)}</p><p class="sf-why">${rich(WHY[it.w])}</p>`; mx = Math.max(mx, card.offsetHeight); }
    card.innerHTML = `<span class="label">Flow complete · 15 of 16 first try · 99 s</span><p class="sf-item">Now verify with the printed checklist.</p><p class="sf-why">Read each item and confirm it's set, then say "checklist complete." Missed: Mixture, Fuel pump, Magnetos.</p>`; mx = Math.max(mx, card.offsetHeight);
    card.innerHTML = keep; card.style.minHeight = mx + "px"; }
  let rz = 0; const onRz = () => { clearTimeout(rz); rz = setTimeout(fitCard, 150); }; addEventListener("resize", onRz); F.on(() => removeEventListener("resize", onRz));
  function setMode(m) { mode = m; reset(); }
  const r1 = row(F.ctrl, "Mode"); const modeChips = chips(r1, [["learn", "Learn"], ["practice", "Practice"], ["recall", "Recall"]], mode, (v) => setMode(v || "learn"), { label: "Mode" });
  const r2 = row(F.ctrl, null); r2.classList.add("sf-opts"); const o1 = h("div", { class: "sf-opt" }, h("span", { class: "label ctrl-lab" }, "Panel")), o2 = h("div", { class: "sf-opt" }, h("span", { class: "label ctrl-lab" }, "Engine")); r2.append(o1, o2);
  chips(o1, [["r", "Round"], ["g", "G1000"]], panel, (v) => { panel = v || "r"; try { localStorage.setItem("sqs.panel", panel); } catch (e) {} reset(); explain(); }, { label: "Panel" });
  chips(o2, [["cold", "Cold"], ["warm", "Warm"]], "cold", (v) => { warm = v === "warm"; reset(); }, { label: "Engine" });
  function explain() { F.caption("Engine start flow", "Starting engine · " + (panel === "g" ? "G1000" : "round gauges"));
    F.explain(rich(`<b>Learn it, practice it, then recall it.</b> Each item lights its control in the order your hand moves, with a one-line reason: knowing why makes a procedure easier to remember (the FAA's Aviation Instructor's Handbook). Say each item out loud and touch the control; saying and touching makes a missed item less likely ([[PHAK]] 2). <b>Flow, then verify:</b> once the flow is solid, do it from memory, then read the printed checklist to confirm every item ([[AFH]] 1). Until then, read each item and do it. Before you crank: brakes held, a hand on the throttle, "Clear!" out the window ([[AFH]] 2). `
      + (panel === "g" ? "Items are from the Cessna 172S NAV III (G1000) POH, which adds the standby battery and bus checks before power-up." : "Items are from the round-gauge Cessna 172S POH: an ignition switch and one avionics master, no standby battery.")
      + ` ${esc(DRILLS.start.note)} The panel is simplified; switch positions vary between airplanes. <b>Confirm with your [[CFI]] and your airplane's [[POH]].</b> <span class="src">C172S POH 4${panel === "g" ? " (NAV III)" : ""} · AFH 1, 2 · PHAK 2 · AIH 3 · AC 120-71B</span>`)); }
  explain(); reset();
  return { destroy: () => F.destroy() };
}
