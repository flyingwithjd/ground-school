// Landing gear and the CG (GL2 "airframe"), in 3D. Pick a gear type; the airplane changes with it:
//   Tricycle     - the 172 with its fixed nosewheel gear (CG ahead of the main wheels)
//   Tailwheel    - the same 172 converted to conventional gear (some 172s are): mains moved forward, ahead of the CG, a small tailwheel, tail-low 3-point attitude, NO nosewheel
//   Retractable  - the 172 with retractable gear: the mains slide in under the belly and rise into wells, the nose leg folds aft
//   Floats, Skis - the 172 on floats (raised on its struts) or wheel-skis
// "Start a swerve" (tricycle and tailwheel): with the CG ahead of the mains the swerve straightens out; with the CG behind the mains it grows
// into a ground loop. The airplane yaws about its main wheels; the yellow CG mark and its drop line ride with it.
// Sources: PHAK Ch 3 and Ch 7 (landing gear: tricycle, conventional/tailwheel, retractable; floats and skis); AFH Ch 14 (tailwheel airplanes:
// CG behind the main wheels, ground loops). Geometry lives in gearparts.js and is checked by tests/gear-geom.mjs.
import { frame, chips } from "./base.js?v=32a4b1676f";
import { planeStage } from "./planestage.js?v=32a4b1676f";
import { buildGearModel } from "./gearparts.js?v=32a4b1676f";
import { rich } from "../core/rich.js?v=32a4b1676f";
import { h, reduced } from "../core/util.js?v=32a4b1676f";
import { tags3d } from "./tags3d.js?v=32a4b1676f";
import { buildRunway } from "./runwayscene.js?v=32a4b1676f";
const XM = -1.22, XN = 4.2, YEL = 0xffd23f, D = Math.PI / 180;
const XMC = 2.06;   // tailwheel main-wheel ground contact, stage frame (the tailwheel fuselage is no longer slid back onto XM, JD t102u)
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
  tail:  { tg: [-1.4, 1.55, 0], az: -68, el: 6, d: 50 },   // same target x, angle and distance as tricycle, so switching gear types never slides the view (JD t102u)
  retr:  { tg: [-1.4, 1.9, 0], az: -68, el: 6, d: 50 },
  float: { tg: [-2.0, 2.3, 0], az: -68, el: 7, d: 54 },
  ski:   { tg: [-1.4, 1.5, 0], az: -68, el: 6, d: 50 }
};
// Swerve scene: the runway runs along +x (direction of travel). The camera sits above and behind the airplane, looking down the runway.
const SWERVEV = { tg: [6, 0, 0], az: 180, el: 62, d: 92 };
const DUR = 4.8;   // seconds for the whole swerve
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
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
  // the canvas starts below whichever top corner label reaches lowest, so a wrapped right label never runs into the picture
  const band = () => { const cs = [...F.stage.querySelectorAll(".corner.tl, .corner.tr")]; if (cs.length) S.setTopBand(Math.max(...cs.map((c) => c.offsetTop + c.offsetHeight)) + 6); }; band(); requestAnimationFrame(band);
  const phone = matchMedia("(max-width: 600px)"); phone.addEventListener?.("change", () => { cornerFor(); });
  function cornerFor() { const full = CORNER[gt], short = PHONE_CORNER[gt]; F.corner("tr", phone.matches && short ? short : full); band(); }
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
    const xa = gt === "tail" ? XMC : XM; axle.set([[xa, 0.04, -5.4], [xa, 0.04, 5.4]]); path.opacity = 0;   // the old fixed travel arrow is replaced by the runway and the heading arrow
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
  // ---- swerve scene: runway + heading arrow + physics of the yaw ----
  const THREE = S.THREE, RW = buildRunway(THREE); S.scene.add(RW.group);
  const head = S.cueArrow({ color: 0x3b82f6, width: 3, head: 2.2 });   // heading arrow, drawn on the ground ahead of the nose (model space, so it yaws with the airplane) head.opacity = 0;
  const P0 = S.pivot.position.clone();
  // yaw dynamics (deg, deg/s): a short gust starts a small swerve. Tricycle (CG ahead of the mains): the CG pulls the nose back in line.
  // Tailwheel (CG behind the mains): the CG keeps pushing the swerve wider until the airplane swaps ends and stops.
  const sim = { t: 0, psi: 0, w: 0, x: 0, z: 0, v: 0 }; const trails = [[], []];
  const XCG = { ahead: 0.4, behind: -3.0 };
  function stepSim(dt) { const S_ = sim, behind = cs === "behind"; S_.t += dt;
    const gust = (S_.t > 0.40 && S_.t < 0.80) ? 300 * Math.sin(Math.PI * (S_.t - 0.40) / 0.4) : 0;
    let s = behind ? 0.8 : -3.0, c = behind ? 0.9 : 3.2;
    if (behind) { const q = smooth(140, 174, S_.psi); c += 9 * q; s *= (1 - q); }
    S_.w += (gust + s * S_.psi - c * S_.w) * dt; S_.psi += S_.w * dt;
    let vt = 6.2 * Math.min(1, S_.t / 0.8); if (behind) vt *= 1.3 * (1 - smooth(60, 168, S_.psi));
    S_.v += (vt - S_.v) * Math.min(1, 4 * dt);
    S_.x += S_.v * dt;
    // tricycle: the swerve carries it a little off the centerline and the pilot steers it back
    if (!behind) { S_.z += -0.30 * S_.v * Math.sin(S_.psi * D) * dt; if (S_.t > 2.2) S_.z += -1.2 * S_.z * dt; }
    yaw = S_.psi; }
  const wheelPts = () => [1, -1].map((sd) => [gt === "tail" ? XMC : XM, 0.05, sd * 4.1]);   // main-wheel contact points, model space
  // model-space point -> world (pivot rotation and translation)
  const toWorld = (p) => { const v = new THREE.Vector3(...p).sub(S.CG); v.applyEuler(S.pivot.rotation); v.add(S.pivot.position); return v; };
  // The stage yaws about the pivot (the CG, x = -1.2, which is also the tricycle mains). The tailwheel's mains sit forward at XMC, so for the
  // tailwheel the pivot is shifted as it yaws so the airplane turns about its own main wheels: pivot = P0 + sim + (R - I)(CG - M).
  function placePlane() { S.setAttitude({ yaw, pitch: 0, bank: 0 });
    let ox = 0, oz = 0; if (gt === "tail") { const dx = S.CG.x - XMC, a = yaw * D; ox = dx * (Math.cos(a) - 1); oz = dx * Math.sin(a); }
    S.pivot.position.set(P0.x + sim.x + ox, P0.y, P0.z + sim.z + oz); }
  // Transition (JD t101u): Start a swerve eases the camera up from the gear view to the overhead/behind view (~1.1 s), then the runway fades in (~0.5 s),
  // then the roll and swerve start. Reset plays it in reverse: runway fades out, camera eases back down. Reduced motion: short fades, no camera ease.
  const RISE = 1100, RWF = 500;
  let tr = null, rwK = 0;   // tr: { dir: "in" | "out", t0, rise, fade }
  const gridOp0 = S.grid ? S.grid.material.opacity : 0;
  function setRw(k) { rwK = clamp(k, 0, 1); RW.setOpacity(rwK); head.opacity = rwK;
    if (S.grid) { S.grid.material.opacity = gridOp0 * (1 - rwK); S.grid.visible = rwK < 0.999; } }
  function sceneOn(on) { setRw(on ? 1 : 0); if (!on) { RW.clearTrails(); trails[0] = []; trails[1] = []; } }
  function beginSwerve() { t0 = performance.now(); run = true; if (reduced()) t0 -= (DUR - 0.2) * 1000; }
  function finishOut() { tr = null; sceneOn(false); S.pivot.position.copy(P0); yaw = 0; S.setAttitude({ yaw: 0, pitch: 0, bank: 0 }); F.root.dataset.yaw = "0"; tagsFor(); }
  function headingArrow() { const nx = 9.5; head.set([nx, 0.06, 0], [nx + 9, 0.06, 0]); }
  function recordTrail() { if (cs !== "behind") return; const w = wheelPts().map((p) => toWorld(p));
    w.forEach((p, i) => { const L = trails[i], q = L[L.length - 1]; if (!q || Math.hypot(p.x - q[0], p.z - q[2]) > 0.35) L.push([p.x, 0.05, p.z]); RW.setTrail(i, L); }); }
  S.animate((now) => {
    if (tr) { const el = performance.now() - tr.t0;
      if (tr.dir === "in") { if (el >= tr.rise) setRw(ease(clamp((el - tr.rise) / tr.fade, 0, 1))); if (el >= tr.rise + tr.fade) { tr = null; setRw(1); tagsFor(); beginSwerve(); } }
      else { setRw(1 - ease(clamp(el / tr.fade, 0, 1))); if (el >= tr.fade && tr.view) { S.setView(tr.view, tr.rise); tr.view = null; } const c = ease(clamp(el / (tr.fade + tr.rise), 0, 1));   // unwind over the whole reverse, so the airplane is back at the start before the camera reaches the side view   // runway fades out, then the airplane unwinds back to the start while the camera comes down
        sim.x = tr.x0 * (1 - c); sim.z = tr.z0 * (1 - c); yaw = tr.psi0 * (1 - c); sim.psi = yaw; placePlane();
        if (el >= tr.fade + tr.rise) finishOut(); } }
    if (run) { const t = (performance.now() - t0) / 1000; let dt = Math.min(6, Math.max(0, t - sim.t));   // catch up to the wall clock (reduced motion jumps to the end)
      while (dt > 1e-4) { const h = Math.min(1 / 120, dt); stepSim(h); dt -= h; }
      placePlane(); recordTrail();
      if (t > DUR) { run = false; if (cs === "ahead") { yaw = 0; sim.psi = 0; placePlane(); } done(); if (!run) tagsFor(); } }
    if (gt === "retr" && !reduced()) {
      const { r, st } = pin == null ? retractAt(now, retrT0) : { r: pin, st: pin < 0.02 ? "down" : pin > 0.98 ? "up" : "in" }; G.setRetract(r);
      if (st !== retrCap) { retrCap = st; F.caption(...RET_CAP[st]); }
    }
    F.root.dataset.yaw = yaw.toFixed(2); cues(); return run || !!tr || (gt === "retr" && !reduced()); }, { idle: true });
  const cgOn = () => gt === "tri" || gt === "tail";
  const viewFor = () => { if (run || go.dataset.done) return SWERVEV; return VIEW[gt]; };   // the end of a swerve stays on the runway until Reset
  const pick = TYPES ? chips(F.ctrl, [["tri", "Tricycle"], ["tail", "Tailwheel"], ["retr", "Retractable"], ["float", "Floats"], ["ski", "Skis"]], gt, (v) => { gt = v; if (cgOn()) cs = v === "tri" ? "ahead" : "behind"; reset(); }, { label: "Gear type" })
    : chips(F.ctrl, Object.entries(CASE).map(([k, c]) => [k, c.chip]), cs, (v) => { cs = v; gt = v === "ahead" ? "tri" : "tail"; reset(); }, { label: "Where is the CG?" });
  const go = h("button", { type: "button", class: "btn pri g3-go" }, "Start a swerve"); F.ctrl.append(h("div", { class: "g3-row" }, go));
  go.onclick = () => { if (!cgOn() || run) return; if (tr && tr.dir === "in") return; if (tr && tr.dir === "out") { tr = null; sceneOn(false); S.pivot.position.copy(P0); yaw = 0; S.setAttitude({ yaw: 0, pitch: 0, bank: 0 }); return; }   // a tap during the reverse just finishes it
    if (go.dataset.done) { reset(true); return; } yaw = 0; go.textContent = "Swerving…"; F.caption("Swerving…", CASE[cs].cap[1]); F.root.dataset.swerve = "1";
    Object.assign(sim, { t: 0, psi: 0, w: 0, x: 0, z: 0, v: 0 }); headingArrow(); path.opacity = 0;
    if (reduced()) { S.setView(SWERVEV, 1); tr = { dir: "in", t0: performance.now(), rise: 0, fade: 200 }; }
    else { S.setView(SWERVEV, RISE); tr = { dir: "in", t0: performance.now(), rise: RISE, fade: RWF }; }
    S.kick(); };
  function done() { go.dataset.done = "1"; go.textContent = "Reset"; F.root.dataset.swerve = "done"; F.root.dataset.yaw = yaw.toFixed(2); F.caption(cs === "ahead" ? "Straightens out" : "Ground loop", CASE[cs].cap[0]); F.explain(`<b>${CASE[cs].end}</b> ${rich(CASE[cs].text)} <span class="src">PHAK 3, 7 · AFH 14</span>`); tagsFor(); S.kick(); }   // camera already on the swerve view: no refit (a refit would back off for the airplane that rolled ahead)
  const OTHER = { retr: ["Retractable gear", "Watch it cycle", "Retractable gear folds into the airplane in cruise to cut drag, then extends for takeoff and landing. Here the main wheels slide in under the belly and rise into wells, and the nose leg folds aft. It is more to check on preflight, and gear-up landings happen. Retractable gear also makes an airplane complex, which needs a logbook endorsement (14 CFR 61.31(e))."],
    float: ["Floats", "Land on water", "[[Floats]] replace the wheels so the airplane can take off and land on water. Seaplane flying needs its own rating and training."],
    ski: ["Skis", "Land on snow", "Skis let the airplane land on snow; on many installations they mount around the wheels. Fixed gear is simplest; each option trades simplicity for capability."] };
  const CORNER = { tri: CASE.ahead.corner, tail: CASE.behind.corner, retr: "e.g. Cessna 172RG", float: "e.g. 172 on floats", ski: "e.g. 172 on wheel-skis" };
  const PHONE_CORNER = { tail: "e.g. 172 tailwheel", ski: "e.g. 172 on skis" };   // phones: the long right labels wrapped onto a second line
  // the swerve button keeps its space when it does not apply (floats, skis, retractable), so the gear chips never shift
  function swerveBtn(on) { go.style.visibility = on ? "" : "hidden"; go.tabIndex = on ? 0 : -1; if (on) go.removeAttribute("aria-hidden"); else go.setAttribute("aria-hidden", "true"); }
  function tagsFor() { const on = cgOn();
    tag.on = on; atag.on = (on || gt === "retr") && !RW.group.visible; const onScene = RW.group.visible; ntag.on = (gt === "tri" || gt === "retr") && !onScene; ttag.on = gt === "tail" && !onScene; ftag.on = gt === "float"; stag.on = gt === "ski"; }
  function reset(animate = false) { run = false; const back = animate && !reduced() && (rwK > 0.01 || (tr && tr.dir === "in"));
    const end = { x0: sim.x, z0: sim.z, psi0: yaw };
    Object.assign(sim, { t: 0, psi: 0, w: 0, x: 0, z: 0, v: 0 }); tr = null;
    if (back) { tr = { dir: "out", t0: performance.now(), fade: RWF, rise: RISE, ...end }; sim.x = end.x0; sim.z = end.z0; yaw = end.psi0; RW.clearTrails(); trails[0] = []; trails[1] = []; }
    else { yaw = 0; S.pivot.position.copy(P0); sceneOn(false); } F.root.dataset.yaw = yaw.toFixed(2); F.root.dataset.swerve = ""; if (!back) S.setAttitude({ yaw: 0, pitch: 0, bank: 0 }); delete go.dataset.done; pick.set(TYPES ? gt : cs);
    const on = cgOn(); [drop, ring, axle].forEach((l) => (l.opacity = on ? 0.9 : 0)); path.opacity = 0;
    G.mode(gt); G.setRetract(0); retrCap = ""; retrT0 = performance.now();
    S.highlight(HL[gt]);
    tagsFor(); if (!back) S.setView(viewFor()); else if (tr) tr.view = viewFor(); S.setFlow(gt === "retr" && !reduced());
    cornerFor();
    if (!on) { const [big, lab, txt] = OTHER[gt]; swerveBtn(false); F.caption(big, lab); F.explain(`${rich(txt)} <span class="src">PHAK 7${gt === "retr" ? " · 14 CFR 61.31(e)" : ""}</span>`); S.kick(); return; }
    swerveBtn(true); go.textContent = "Start a swerve";
    F.caption(CASE[cs].cap[0], CASE[cs].cap[1]); F.explain(`${rich(CASE[cs].text)} Tap <b>Start a swerve</b> to see it. <span class="src">PHAK 3, 7 · AFH 14</span>`); }
  reset();
  F.root._gear = { S, G, pin: (r) => { pin = r; S.kick(); } };   // test hook: screenshots set the camera and hold a retract frame
  return { destroy() { S.destroy(); F.destroy(); } };
}
