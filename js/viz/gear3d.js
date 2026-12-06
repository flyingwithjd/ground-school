// Landing gear and the CG (GL2 "airframe"), in 3D. Pick a gear type; the airplane changes with it:
//   Tricycle     - the 172 with its fixed nosewheel gear (CG ahead of the main wheels)
//   Tailwheel    - the same 172 converted to conventional gear (some 172s are): mains moved forward, ahead of the CG, a small tailwheel, tail-low 3-point attitude, NO nosewheel
//   Retractable  - the 172 with retractable gear: the mains slide in under the belly and rise into wells, the nose leg folds aft
//   Floats, Skis - the 172 on floats (raised on its struts) or wheel-skis
// "Start a swerve" (tricycle and tailwheel): with the CG ahead of the mains the swerve straightens out; with the CG behind the mains it grows
// into a ground loop. The airplane yaws about its main wheels; the yellow CG mark and its drop line ride with it.
// Sources: PHAK Ch 3 and Ch 7 (landing gear: tricycle, conventional/tailwheel, retractable; floats and skis); AFH Ch 14 (tailwheel airplanes:
// CG behind the main wheels, ground loops). Geometry lives in gearparts.js and is checked by tests/gear-geom.mjs.
import { frame, chips } from "./base.js?v=4daa9a03c0";
import { planeStage } from "./planestage.js?v=4daa9a03c0";
import { buildGearModel } from "./gearparts.js?v=4daa9a03c0";
import { rich } from "../core/rich.js?v=4daa9a03c0";
import { h, reduced } from "../core/util.js?v=4daa9a03c0";
import { tags3d } from "./tags3d.js?v=4daa9a03c0";
const XM = -1.22, XN = 4.2, YEL = 0xffd23f, D = Math.PI / 180;
const CASE = {
  ahead: { x: 0.4, y: 4.3, chip: "CG ahead of mains", cap: ["Nosewheel (tricycle) gear", "CG ahead of the main wheels"], corner: "e.g. Cessna 172",
    text: "Like the 172. If the airplane starts to swerve, the CG, ahead of the wheels, pulls it back in line, so it tracks straight. Better forward view on the ground too.",
    end: "The swerve corrected itself: the CG ahead of the mains pulls the nose back in line." },
  behind: { x: -3.0, y: 3.9, chip: "CG behind mains", cap: ["Tailwheel (conventional) gear", "CG behind the main wheels"], corner: "e.g. 172 tailwheel conversion",
    text: "Some 172s have been converted to tailwheel gear, and classic taildraggers like the Piper Cub are built that way. The main wheels move forward and a small steerable tailwheel holds the tail low. The CG is behind the main wheels. If the airplane starts to swerve, the CG keeps pushing the swerve wider. Caught late, it becomes a [[ground loop]]. That is why tailwheel airplanes need quick, active feet.",
    end: "The swerve grew into a ground loop: with the CG behind the mains, a small swerve keeps getting bigger." },
};
// Low 3/4 front-side views: whole airplane in frame, gear visible. Overhead is reserved for the swerve.
const VIEW = {
  tri:   { tg: [-1.4, 1.55, 0], az: -68, el: 6, d: 50 },
  tail:  { tg: [-8.5, 2.4, 0], az: -82, el: 5, d: 52 },
  retr:  { tg: [-1.4, 1.9, 0], az: -68, el: 6, d: 50 },
  float: { tg: [-2.0, 2.3, 0], az: -68, el: 7, d: 54 },
  ski:   { tg: [-1.4, 1.5, 0], az: -68, el: 6, d: 50 }
};
const SWERVEV = { tg: [-2.5, 0, 0], az: 205, el: 62, d: 78 };
const RET_UP = 2.6, RET_HOLD = 1.5, RET_REST = 1.3, RET_PERIOD = 2 * RET_UP + RET_HOLD + RET_REST;
const ease = (u) => u * u * (3 - 2 * u);
// retract cycle: gear down (rest) -> retracting -> up (hold) -> extending -> down; st names the phase for the caption
function retractAt(now, t0) {
  const t = ((now - t0) / 1000) % RET_PERIOD;
  if (t < RET_UP) return { r: ease(t / RET_UP), st: "in" };
  if (t < RET_UP + RET_HOLD) return { r: 1, st: "up" };
  if (t < 2 * RET_UP + RET_HOLD) return { r: 1 - ease((t - RET_UP - RET_HOLD) / RET_UP), st: "out" };
  return { r: 0, st: "down" };
}
const RET_CAP = { down: ["Gear down", "Extended for takeoff, landing"], in: ["Gear retracting", "Folding into the wells"],
  up: ["Gear up", "Stowed to cut drag in cruise"], out: ["Gear extending", "Coming down before landing"] };
export function mount(host, opts = {}) {
  const TYPES = !!opts.types;   // gear-type chips (tricycle, tailwheel, retractable, floats, skis); otherwise just the two CG chips
  const F = frame(host, { cls: "gear3d capin", corners: { tl: TYPES ? "Landing gear" : "Landing gear · CG", tr: "" } });
  F.root.insertBefore(F.root.querySelector(":scope > .caption"), F.explainEl);   // caption under the controls: never over the model, never moves the chips
  let G = null;
  const S = planeStage(F.stage, { view: VIEW.tri, ground: true, viewNames: true, maxFps: 30, model: (THREE) => (G = buildGearModel(THREE)).model });
  const band = () => { const c = F.stage.querySelector(".corner.tl"); if (c) S.setTopBand(c.offsetTop + c.offsetHeight + 6); }; band(); requestAnimationFrame(band);
  let cs = "ahead", gt = "tri", yaw = 0, t0 = 0, run = false, retrCap = "", retrT0 = 0, pin = null;   // pin: a test can hold the retract animation at one frame
  const HL = { tri: ["gear"], tail: ["tgear"], retr: ["rgear"], float: ["floats"], ski: ["skis"] };
  G.mode("tail"); const tailCG = G.tail0.cg(); CASE.behind.x = tailCG.x; CASE.behind.y = tailCG.y;   // the CG mark is the 172's own CG point, tipped with the airplane
  const drop = S.cueLine(2, { color: YEL, width: 1.6, opacity: 0.9, dash: [0.3, 0.22] }), ring = S.cueLine(33, { color: YEL, width: 2.6, opacity: 1 }), axle = S.cueLine(2, { width: 1.6, opacity: 0.75, dash: [0.35, 0.25] });
  const path = S.cueArrow({ width: 2, head: 0.9 });
  const TG = tags3d(F.stage), tag = TG.add("CG", { cls: "cg", dx: -46, dy: -40 }), atag = TG.add("Main wheels", { dx: 56, dy: 36, extras: 1 }), ntag = TG.add("Nosewheel", { dx: -72, dy: 22 }), ttag = TG.add("Tailwheel", { dx: -20, dy: 44 }), ftag = TG.add("Floats", { dx: -36, dy: 48 }), stag = TG.add("Skis", { dx: 40, dy: 36 });
  const rot = (x, y, z) => { const a = yaw * D, dx = x - XM; return [XM + dx * Math.cos(a) + z * Math.sin(a), y, -dx * Math.sin(a) + z * Math.cos(a)]; };
  const arr = (v) => [v.x, v.y, v.z];
  // cue lines live in the airplane's frame (they yaw with it); the travel arrow is counter-rotated so it stays put on the ground
  function cues() { const cx = CASE[cs].x, top = [cx, CASE[cs].y, 0];
    drop.set([top, [cx, 0.04, 0]]); ring.set(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [cx + 0.55 * Math.cos(a), 0.04, 0.55 * Math.sin(a)]; }));
    axle.set([[XM, 0.04, -5.4], [XM, 0.04, 5.4]]); path.set(rot(5.5, 0.03, 0), rot(13.5, 0.03, 0)); path.opacity = cgOn() && run ? 1 : 0;
    let mainR = [XM, 0.73, 4.1], mainL = [XM, 0.73, -4.1], nose = [XN, 0.58, 0], tail = null;
    if (gt === "tail") { mainR = arr(G.tail0.mainR()); mainL = arr(G.tail0.mainL()); tail = arr(G.tail0.tail()); }
    if (gt === "retr") { const c = G.rgCenters(); mainR = arr(c.mainR); mainL = arr(c.mainL); nose = arr(c.nose); const down = G.retract() < 0.12; atag.on = ntag.on = down; }
    const items = [];
    if (tag.on) items.push({ t: tag, q: S.project(top) });
    if (atag.on) items.push({ t: atag, q: S.project(mainR), qs: [S.project(mainL)] });
    if (ntag.on) items.push({ t: ntag, q: S.project(nose) });
    if (ttag.on && tail) items.push({ t: ttag, q: S.project(tail) });
    if (ftag.on) items.push({ t: ftag, q: S.project([-8.0, 1.0, 3.5]) });
    if (stag.on) items.push({ t: stag, q: S.project([XM, 0.08, 4.1]) });
    TG.place(items, 34);
    [tag, atag, ntag, ttag, ftag, stag].filter((t) => !items.some((i) => i.t === t)).forEach((t) => TG.place([{ t, q: null }])); }
  S.animate((now) => { if (run) { const t = (performance.now() - t0) / 1000;
      if (cs === "ahead") yaw = t < 0.6 ? 18 * Math.sin((t / 0.6) * Math.PI / 2) : 18 * Math.exp(-(t - 0.6) * 1.8) * Math.cos((t - 0.6) * 1.4);
      else yaw = t < 0.6 ? 18 * Math.sin((t / 0.6) * Math.PI / 2) : Math.min(140, 18 * Math.exp((t - 0.6) * 1.35));
      if (t > 3.2) { run = false; if (cs === "ahead") yaw = 0; done(); }
      S.setAttitude({ yaw, pitch: 0, bank: 0 }); }
    if (gt === "retr" && !reduced()) {
      const { r, st } = pin == null ? retractAt(now, retrT0) : { r: pin, st: pin < 0.02 ? "down" : pin > 0.98 ? "up" : "in" }; G.setRetract(r);
      if (st !== retrCap) { retrCap = st; F.caption(...RET_CAP[st]); }
    }
    F.root.dataset.yaw = yaw.toFixed(2); cues(); return run || (gt === "retr" && !reduced()); }, { idle: true });
  const cgOn = () => gt === "tri" || gt === "tail";
  const viewFor = () => { if (run) return SWERVEV; return VIEW[gt]; };
  const pick = TYPES ? chips(F.ctrl, [["tri", "Tricycle"], ["tail", "Tailwheel"], ["retr", "Retractable"], ["float", "Floats"], ["ski", "Skis"]], gt, (v) => { gt = v; if (cgOn()) cs = v === "tri" ? "ahead" : "behind"; reset(); }, { label: "Gear type" })
    : chips(F.ctrl, Object.entries(CASE).map(([k, c]) => [k, c.chip]), cs, (v) => { cs = v; gt = v === "ahead" ? "tri" : "tail"; reset(); }, { label: "Where is the CG?" });
  const go = h("button", { type: "button", class: "btn pri g3-go" }, "Start a swerve"); F.ctrl.append(h("div", { class: "g3-row" }, go));
  go.onclick = () => { if (!cgOn() || run) return; if (go.dataset.done) { reset(); return; } yaw = 0; t0 = performance.now(); run = true; go.textContent = "Swerving…"; F.caption("Swerving…", CASE[cs].cap[1]); F.root.dataset.swerve = "1";
    S.setView(SWERVEV); tagsFor(); if (reduced()) { t0 -= 3300; } S.kick(); };
  function done() { go.dataset.done = "1"; go.textContent = "Reset"; F.root.dataset.swerve = "done"; F.root.dataset.yaw = yaw.toFixed(2); F.caption(cs === "ahead" ? "Straightens out" : "Ground loop", CASE[cs].cap[0]); F.explain(`<b>${CASE[cs].end}</b> ${rich(CASE[cs].text)} <span class="src">PHAK 3, 7 · AFH 14</span>`); S.setView(viewFor()); tagsFor(); S.kick(); }
  const OTHER = { retr: ["Retractable gear", "Watch it cycle", "Retractable gear folds into the airplane in cruise to cut drag, then extends for takeoff and landing. Here the main wheels slide in under the belly and rise into wells, and the nose leg folds aft. It is more to check on preflight, and gear-up landings happen. Retractable gear also makes an airplane complex, which needs a logbook endorsement (14 CFR 61.31(e))."],
    float: ["Floats", "Land on water", "[[Floats]] replace the wheels so the airplane can take off and land on water. Seaplane flying needs its own rating and training."],
    ski: ["Skis", "Land on snow", "Skis let the airplane land on snow; on many installations they mount around the wheels. Fixed gear is simplest; each option trades simplicity for capability."] };
  const CORNER = { tri: CASE.ahead.corner, tail: CASE.behind.corner, retr: "e.g. Cessna 172RG", float: "e.g. 172 on floats", ski: "e.g. 172 on wheel-skis" };
  // the swerve button keeps its space when it does not apply (floats, skis, retractable), so the gear chips never shift
  function swerveBtn(on) { go.style.visibility = on ? "" : "hidden"; go.tabIndex = on ? 0 : -1; if (on) go.removeAttribute("aria-hidden"); else go.setAttribute("aria-hidden", "true"); }
  function tagsFor() { const on = cgOn();
    tag.on = on; atag.on = on || gt === "retr"; ntag.on = (gt === "tri" || gt === "retr") && !run; ttag.on = gt === "tail" && !run; ftag.on = gt === "float"; stag.on = gt === "ski"; }
  function reset() { run = false; yaw = 0; F.root.dataset.yaw = "0"; F.root.dataset.swerve = ""; S.setAttitude({ yaw: 0, pitch: 0, bank: 0 }); delete go.dataset.done; pick.set(TYPES ? gt : cs);
    const on = cgOn(); [drop, ring, axle].forEach((l) => (l.opacity = on ? 0.9 : 0)); path.opacity = on && run ? 1 : 0;
    G.mode(gt); G.setRetract(0); retrCap = ""; retrT0 = performance.now();
    S.highlight(HL[gt]);
    tagsFor(); S.setView(viewFor()); S.setFlow(gt === "retr" && !reduced());
    F.corner("tr", CORNER[gt]);
    if (!on) { const [big, lab, txt] = OTHER[gt]; swerveBtn(false); F.caption(big, lab); F.explain(`${rich(txt)} <span class="src">PHAK 7${gt === "retr" ? " · 14 CFR 61.31(e)" : ""}</span>`); S.kick(); return; }
    swerveBtn(true); go.textContent = "Start a swerve";
    F.caption(CASE[cs].cap[0], CASE[cs].cap[1]); F.explain(`${rich(CASE[cs].text)} Tap <b>Start a swerve</b> to see it. <span class="src">PHAK 3, 7 · AFH 14</span>`); }
  reset();
  F.root._gear = { S, G, pin: (r) => { pin = r; S.kick(); } };   // test hook: screenshots set the camera and hold a retract frame
  return { destroy() { S.destroy(); F.destroy(); } };
}
