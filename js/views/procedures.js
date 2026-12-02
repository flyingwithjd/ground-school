// Procedures hub (#/procedures) and a practice view for each flow (#/procedures/<id>).
// Ground and flight items use the shared flow trainer; hand propping uses the memory drill;
// emergencies use the existing chair-fly checklists (memory items, not a cockpit flow).
import { h, esc } from "../core/util.js?v=30088bfdf4";
import { mountViz } from "../viz/index.js?v=30088bfdf4";

const page = (host) => { const p = h("div", { class: "page" }); host.append(p); return p; };
const foot = () => `<div class="footer">Squawk School is a study aid for ground training. It does not replace instruction from an authorized instructor, the FAA handbooks, the regulations, or your aircraft's Pilot's Operating Handbook. Figures for the Cessna 172S are stated from the manufacturer's published limitations for study; always use the POH for the airplane you fly. <a href="#/about">Sources and licenses</a></div>`;

export const GROUPS = [
  { id: "ground", title: "Ground", items: ["walk", "bstart", "start", "handprop", "runup", "afterland", "secure"] },
  { id: "flight", title: "Flight", items: ["takeoff", "climb", "cruise", "descent", "preland", "landing", "goaround"] },
  { id: "emerg", title: "Emergencies", items: ["efroll", "efafter", "efrestart", "efforced", "efire", "elfire"] },
];

export const PROCS = {
  walk:      { title: "Preflight walk-around", sub: "Eight stations, cabin to left wing", type: "startflow", opts: { flow: "walk" }, lesson: "#/lesson/gl1/walk", src: "C172S POH 4 · AFH 2" },
  bstart:    { title: "Before start and start", sub: "Cockpit, then the start flow", type: "startflow", opts: { flow: "bstart" }, lesson: "#/lesson/fw1/start", src: "C172S POH 4 · AFH 2" },
  start:     { title: "Engine start", sub: "The start flow on its own", type: "startflow", opts: { flow: "start" }, lesson: "#/lesson/gl1/ground", src: "C172S POH 4 · AFH 2" },
  handprop:  { title: "Hand propping", sub: "Safeguards, in order", type: "mnemo", opts: { set: "handprop" }, lesson: "#/lesson/gl1/handprop", src: "AFH 2" },
  runup:     { title: "Before takeoff (run-up)", sub: "Cabin, instruments, magnetos, ready", type: "startflow", opts: { flow: "runup" }, lesson: "#/lesson/gl1/runup", src: "C172S POH 4 · AFH 2" },
  takeoff:   { title: "Normal takeoff", sub: "Flaps, full power, rotate, climb, flaps up", type: "startflow", opts: { flow: "takeoff" }, src: "C172S POH 4 · AFH 5" },
  climb:     { title: "Enroute climb", sub: "Speed, full throttle, mixture", type: "startflow", opts: { flow: "climb" }, src: "C172S POH 4 · AFH 3" },
  cruise:    { title: "Cruise", sub: "Power, trim, lean", type: "startflow", opts: { flow: "cruise" }, src: "C172S POH 4 · AFH 3" },
  descent:   { title: "Descent", sub: "Power, mixture, altimeter, fuel, flaps", type: "startflow", opts: { flow: "descent" }, src: "C172S POH 4 · AFH 8, 9" },
  preland:   { title: "Before landing", sub: "Seats, fuel, mixture, lights", type: "startflow", opts: { flow: "preland" }, src: "C172S POH 4 · AFH 8, 9" },
  landing:   { title: "Normal landing", sub: "Speed, flaps, mains first, gentle nose", type: "startflow", opts: { flow: "landing" }, src: "C172S POH 4 · AFH 8, 9" },
  goaround:  { title: "Go-around", sub: "Power, flaps to 20°, climb, then clean up", type: "startflow", opts: { flow: "goaround" }, src: "C172S POH 4 · AFH 8" },
  afterland: { title: "After landing", sub: "Clear the runway, then flaps up", type: "startflow", opts: { flow: "afterland" }, lesson: "#/lesson/gl1/runup", src: "C172S POH 4 · AFH 2" },
  secure:    { title: "Shutdown and securing", sub: "Mixture, ignition, master, lock, fuel", type: "startflow", opts: { flow: "secure" }, lesson: "#/lesson/fw1/sec", src: "C172S POH 4 · AFH 2" },
  efroll:    { title: "Engine failure on the takeoff roll", sub: "Abort: throttle, brakes, then secure", type: "chairfly", opts: { drills: ["roll"] }, lesson: "#/lesson/em1/to", src: "C172S POH 3" },
  efafter:   { title: "Engine failure after takeoff", sub: "Pitch, land ahead, then secure", type: "chairfly", opts: { drills: ["after"] }, lesson: "#/lesson/em1/to", src: "C172S POH 3" },
  efrestart: { title: "Engine failure in flight (restart)", sub: "Best glide, then the restart flow", type: "chairfly", opts: { drills: ["restart"] }, lesson: "#/lesson/em1/restart", src: "C172S POH 3" },
  efforced:  { title: "Emergency landing without power", sub: "The forced-landing checklist", type: "chairfly", opts: { drills: ["forced"] }, lesson: "#/lesson/em1/forced", src: "C172S POH 3" },
  efire:     { title: "Engine fire in flight", sub: "Starve the fire, then land", type: "chairfly", opts: { drills: ["efire"] }, lesson: "#/lesson/em2/eng", src: "C172S POH 3" },
  elfire:    { title: "Electrical fire in flight", sub: "Power off, extinguish, then ventilate", type: "chairfly", opts: { drills: ["elfire"] }, lesson: "#/lesson/em2/elec", src: "C172S POH 3" },
};

const row = (id) => {
  const P = PROCS[id];
  return `<a class="tool-row" href="#/procedures/${id}"><span><div class="t">${esc(P.title)}</div><div class="s">${esc(P.sub)}</div></span><span class="chev" aria-hidden="true">→</span></a>`;
};

function hub(host) {
  const p = page(host);
  p.innerHTML = `<section class="hero"><span class="label">Procedures</span><h1>Practice every checklist</h1><p>From the walk-around to shutdown, plus the emergency memory items, in one place. Speeds and settings are from the Cessna 172S POH for study. Confirm them with your CFI and your airplane's POH.</p></section>
  ${GROUPS.map((g) => `<div class="tools-group" id="proc-${g.id}"><span class="label tools-head">${esc(g.title)}</span><div class="tool-list">${g.items.map(row).join("")}</div></div>`).join("")}
  ${foot()}`;
}

function practice(host, id) {
  const P = PROCS[id];
  if (!P) {
    const p = page(host);
    p.innerHTML = `<section class="hero"><span class="label">Procedures</span><h1>Not found</h1><p>That checklist isn't here.</p><div class="btns mt"><a class="btn arrow" href="#/procedures">All procedures</a></div></section>${foot()}`;
    return;
  }
  const p = page(host);
  const lesson = P.lesson ? `<a class="btn" href="${P.lesson}">See it in the lesson</a>` : "";
  p.innerHTML = `<section class="hero proc-hero"><span class="label">Procedures · ${esc(P.src)}</span><h1>${esc(P.title)}</h1><p>${esc(P.sub)}. Flow, then verify with the printed checklist.</p><div class="btns mt"><a class="btn" href="#/procedures">All procedures</a>${lesson}</div></section>
  <div class="proc-viz"></div>${foot()}`;
  const slot = p.querySelector(".proc-viz");
  let viz = null;
  const ready = mountViz(slot, { type: P.type, opts: P.opts });
  if (ready && typeof ready.then === "function") ready.then((v) => { viz = v; });
  else viz = ready;
  return { destroy() { try { viz && viz.destroy && viz.destroy(); } catch (e) {} } };
}

export function procedures(host, id) { return id ? practice(host, id) : hub(host); }
