// Geometry for the landing-gear visual (gear3d.js): a 172 with its fixed gear, a 172 with RETRACTABLE gear, a 172 converted to
// TAILWHEEL gear (mains moved forward, no nosewheel, small tailwheel, tail-low 3-point attitude), floats and skis. Units: feet. x forward, y up, z right.
// Pure three.js (no addons), so tests/gear-geom.mjs can run it in node and sample the retract animation frame by frame.
// Every piece is registered as a "part" ({ obj, segs }) so planeStage draws it in the accent blue like any other highlighted part.
// Retractable gear (a 172RG-style layout, schematic):
//   mains  - each wheel slides inward UNDER the belly, then rises straight up into a wheel well in the belly (never through a side or the top);
//   nose   - the leg swings aft about a hinge inside the nose and the wheel tucks into the nose bay under the engine.
// The struts run from a fixed attach point inside the fuselage to the wheel hub, so they are always short and hidden once stowed.
import { buildPlane } from "./c172-model.js?v=7820f031d4";
import { buildClassic } from "./classic-models.js?v=7820f031d4";
export const XM = -1.22, XN = 4.2, FL = 1.0, SKI_LIFT = 0.08;   // main-wheel x, nosewheel x, how far floats lift the airplane
export const XMT = 2.2;   // tailwheel conversion: the main wheels move forward to about the wing's leading edge, ahead of the CG
const TAU = Math.PI * 2;
export function buildGearModel(THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const p172 = buildPlane(THREE);
  const body = new THREE.MeshBasicMaterial({ color: 0x0a0a0b, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const W = new THREE.Group(), A = new THREE.Group(); W.add(A); A.add(p172.root);
  const parts = { ...p172.parts }, meshes = p172.meshes.slice();
  const part = (n) => (parts[n] ||= { name: n, subs: [] });
  const add = (n, obj, segs, parent) => { parent.add(obj); part(n).subs.push({ obj, segs }); return obj; };
  const circle = (r, n, z, plane = "xy") => { const s = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; s.push(r * Math.cos(a), r * Math.sin(a), z, r * Math.cos(b), r * Math.sin(b), z); } return s; };
  // ---- a wheel: dark disc (hides what is behind it) + rim rings and a spoke cross on both faces. Group origin = hub centre, axle along z.
  function wheel(r, w) {
    const g = new THREE.Group(), cyl = new THREE.CylinderGeometry(r, r, w, 18); cyl.rotateX(Math.PI / 2); g.add(new THREE.Mesh(cyl, body));
    const segs = []; for (const z of [-w / 2, w / 2]) { segs.push(...circle(r, 18, z), ...circle(r * 0.34, 10, z)); const k = r * 0.8; segs.push(-k, 0, z, k, 0, z, 0, -k, z, 0, k, z); }
    return { g, segs, r, w };
  }
  const rods = (list) => list.flatMap(([a, b]) => [a.x, a.y, a.z, b.x, b.y, b.z]);
  const RW = 17.5 / 24, NR = 14 / 24, TR = 4.1;
  // ---- tailwheel conversion of the 172 (level frame = the 172's own frame; the whole airplane is then tipped nose-up about the main wheels) ----
  // Mains: the stock leg shape, moved forward to XMT. Tailwheel: a leaf spring under the tail cone and a small wheel. No nosewheel.
  const TW = { r: 0.3, w: 0.16, x: -15.9, y: 2.55 };   // tailwheel hub (level frame)
  const TMR = 0.8;   // main wheel radius (a bit larger tyre than the stock 172)
  for (const sd of [1, -1]) {
    const wh = wheel(TMR, 0.4); wh.g.position.set(XMT, TMR, sd * TR); add("tgear", wh.g, wh.segs, A);
    const top = p172.surf(XMT + 0.1, sd > 0 ? -0.9 : Math.PI + 0.9, -0.04), hub = V(XMT, TMR + 0.1, sd * (TR - 0.2));
    add("tgear", new THREE.Group(), rods([[top, hub], [V(XMT - 0.55, 2.35, sd * 1.2), hub]]), A); }
  { const wh = wheel(TW.r, TW.w); wh.g.position.set(TW.x, TW.y, 0); add("tgear", wh.g, wh.segs, A);
    add("tgear", new THREE.Group(), rods([[V(-14.7, 4.1, 0), V(-15.55, 3.0, 0)], [V(-15.55, 3.0, 0), V(TW.x, TW.y, 0)]]), A); }
  // 3-point attitude: tip nose-up about the main-wheel contact until the tailwheel just touches. The fuselage stays where it is for the other gear types
  // (JD t102u: no slide onto the yaw axis XM; the swerve instead yaws the stage about the tailwheel's own main wheels, see gear3d.js)
  const TILT = Math.atan2(TW.y - TW.r, XMT - TW.x), TCOS = Math.cos(TILT), TSIN = Math.sin(TILT);
  const tailPose = () => { A.rotation.z = TILT; A.position.set(XMT - XMT * TCOS, -XMT * TSIN, 0); };
  // ---- retractable gear on the 172 (the fixed gear is hidden in this mode) ----
  const MAIN = { A: V(XM + 0.1, 2.6, 1.0), D: [TR, RW], M: [1.05, 1.18], S: [1.05, 3.25] };   // strut attach inside the belly; wheel path (z, y): out -> under belly -> up into the well
  // nose hinge: straight above the wheel, inside the cowl; the leg swings aft
  const NOSE = { H: V(XN, 2.9, 0) }; NOSE.L = Math.hypot(XN - NOSE.H.x, NOSE.H.y - NR); NOSE.t0 = Math.asin((XN - NOSE.H.x) / NOSE.L); NOSE.t1 = -Math.PI / 2;
  const unit = [0, 0, 0, 0, 1, 0];
  const rgW = [], rgS = [];
  for (const sd of [1, -1]) { const wh = wheel(RW, 0.4); add("rgear", wh.g, wh.segs, A); rgW.push(wh.g); const s = new THREE.Group(); add("rgear", s, unit, A); rgS.push(s); }
  { const wh = wheel(NR, 0.35); add("rgear", wh.g, wh.segs, A); rgW.push(wh.g); const s = new THREE.Group(); add("rgear", s, unit, A); rgS.push(s); }
  const Y = V(0, 1, 0), strut = (s, a, b) => { const d = b.clone().sub(a), L = d.length(); s.position.copy(a); s.quaternion.setFromUnitVectors(Y, d.divideScalar(L || 1)); s.scale.set(1, L, 1); };
  const ease = (u) => u * u * (3 - 2 * u);
  const L1 = Math.hypot(MAIN.D[0] - MAIN.M[0], MAIN.D[1] - MAIN.M[1]), L2 = MAIN.S[1] - MAIN.M[1];
  const mainAt = (r) => { const d = ease(clamp(r)) * (L1 + L2); if (d <= L1) { const k = d / L1; return [lerp(MAIN.D[0], MAIN.M[0], k), lerp(MAIN.D[1], MAIN.M[1], k)]; } const k = (d - L1) / L2; return [MAIN.M[0], lerp(MAIN.M[1], MAIN.S[1], k)]; };
  const noseAt = (r) => { const t = lerp(NOSE.t0, NOSE.t1, ease(clamp(r))); return V(NOSE.H.x + NOSE.L * Math.sin(t), NOSE.H.y - NOSE.L * Math.cos(t), 0); };
  let retract = 0;
  function setRetract(r) { retract = r; const [z, y] = mainAt(r);
    [1, -1].forEach((sd, i) => { const c = V(XM, y, sd * z); rgW[i].position.copy(c); strut(rgS[i], V(MAIN.A.x, MAIN.A.y, sd * MAIN.A.z), c); });
    const c = noseAt(r); rgW[2].position.copy(c); strut(rgS[2], NOSE.H, c); A.updateMatrixWorld(true); }
  const rgCenters = (r = retract) => { const [z, y] = mainAt(r); return { mainR: V(XM, y, z), mainL: V(XM, y, -z), nose: noseAt(r) }; };
  // ---- floats and skis (stage frame; the airplane is raised FL feet in float mode so the floats sit under the belly) ----
  { const prof = Array.from({ length: 17 }, (_, i) => { const t = i / 16; return new THREE.Vector2(Math.max(0.02, 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.55) * (t > 0.92 ? 1 - (t - 0.92) * 6 : 1)), t * 19); });
    for (const z of [-3.5, 3.5]) { const g = new THREE.Group(), geo = new THREE.LatheGeometry(prof, 10); geo.rotateZ(-Math.PI / 2); geo.scale(1, 0.85, 0.75); geo.translate(-11.0, 0.95, z);
      g.add(new THREE.Mesh(geo, body)); add("floats", g, Array.from(new THREE.EdgesGeometry(geo, 10).attributes.position.array), W);
      const sd = Math.sign(z), list = []; for (const x of [1.6, -3.6]) list.push([V(x, 1.72, z), V(x - 0.1, FL + 2.45, sd * 1.0)]);
      list.push([V(1.6, 1.72, z), V(-3.6, 1.72, z)]);   // spreader between the two struts, on top of the float
      add("floats", new THREE.Group(), rods(list), W); } }
  { const box = (x, y, z, sx, sy, sz, rz = 0) => { const geo = new THREE.BoxGeometry(sx, sy, sz); if (rz) geo.rotateZ(rz); geo.translate(x, y, z); return geo; };
    for (const [x, z] of [[XM, -4.1], [XM, 4.1], [XN, 0]]) { const g = new THREE.Group(), a = box(x - 0.3, 0.04, z, 3.2, 0.08, 0.75), tip = box(x + 1.55, 0.2, z, 0.7, 0.08, 0.75, 0.5);
      g.add(new THREE.Mesh(a, body), new THREE.Mesh(tip, body)); add("skis", g, [...new THREE.EdgesGeometry(a, 30).attributes.position.array, ...new THREE.EdgesGeometry(tip, 30).attributes.position.array], W); } }
  // ---- model object for planeStage ----
  const model = { ...p172, root: W, parts, meshes };
  const aPt = (x, y, z) => V(x, y, z).applyMatrix4(A.matrix);   // 172 level frame -> stage frame (valid after mode("tail") has tipped the airplane)
  const api = { model, W, A, p172, setRetract, retract: () => retract, rgCenters, XM, XN, FL, SKI_LIFT, XMT, TILT, TW, TMR,
    tail0: { mainR: () => aPt(XMT, TMR, TR), mainL: () => aPt(XMT, TMR, -TR), tail: () => aPt(TW.x, TW.y, 0), cg: (x = 0.4, y = 4.3) => aPt(x, y, 0), pt: aPt },
    mode(gt) { A.visible = true; A.rotation.set(0, 0, 0); A.position.set(0, gt === "float" ? FL : gt === "ski" ? SKI_LIFT : 0, 0); if (gt === "tail") tailPose();
      const fixed = p172.parts.gear.subs.map((s) => s.obj); fixed.forEach((o) => (o.visible = gt === "tri" || gt === "ski"));
      part("rgear").subs.forEach((s) => (s.obj.visible = gt === "retr")); part("tgear").subs.forEach((s) => (s.obj.visible = gt === "tail"));
      part("floats").subs.forEach((s) => (s.obj.visible = gt === "float")); part("skis").subs.forEach((s) => (s.obj.visible = gt === "ski")); W.updateMatrixWorld(true); } };
  setRetract(0);
  return api;
}
