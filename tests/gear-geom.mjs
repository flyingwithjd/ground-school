// Landing-gear geometry, sampled in node (no browser): nothing may poke through the cabin top or sides at any frame of the retract
// animation, the Cub is a real taildragger (CG behind the mains, no nosewheel, tail low), floats and skis stay clear of the airplane.
import * as THREE from "/workspace/pgs-build/node_modules/three/build/three.module.js";
import { buildGearModel, XM, FL, SKI_LIFT } from "../js/viz/gearparts.js";
const G = buildGearModel(THREE);
const propNose = () => { G.W.updateMatrixWorld(true); const b = new THREE.Box3(); for (const sb of G.model.parts.propeller.subs) b.expandByObject(sb.obj); return b.max.x; };
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hull = (sec, v) => { const [w, yb, yt, ne] = sec(v.x), yc = (yb + yt) / 2, hh = (yt - yb) / 2; return (Math.abs(v.z) / w) ** ne + (Math.abs(v.y - yc) / hh) ** ne; };   // <= 1 inside
// every vertex of the named parts, in stage coordinates (line segments are sampled along their length, discs by their vertices)
function verts(names, only = () => true, meshOnly = false) {
  G.W.updateMatrixWorld(true); const out = [];
  for (const n of names) for (const sb of G.model.parts[n].subs) { if (!only(sb) || !isVis(sb.obj)) continue; const m = sb.obj.matrixWorld;
    if (!meshOnly) for (let k = 0; k + 5 < sb.segs.length; k += 6) { const a = V(sb.segs[k], sb.segs[k + 1], sb.segs[k + 2]).applyMatrix4(m), b = V(sb.segs[k + 3], sb.segs[k + 4], sb.segs[k + 5]).applyMatrix4(m); for (let i = 0; i <= 12; i++) out.push(a.clone().lerp(b, i / 12)); }
    sb.obj.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(V(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld)); } }); }
  return out;
}
function isVis(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
const BELLY = 0.5;   // gear may only leave the hull through the lowest half foot of the fuselage (wheel wells, leg fairings)
function clips(vs, sec, dy = 0) { return vs.filter((v) => { const u = v.clone(); u.y -= dy; if (u.x > 7.3 || u.x < -17.2) return false; const [, yb] = sec(u.x); return hull(sec, u) > 1.001 && u.y > yb + BELLY; }); }
const sec172 = G.p172.sec;
const worst = (vs) => vs.slice(0, 2).map((v) => v.toArray().map((x) => +x.toFixed(2)).join(",")).join(" | ");

// ---- Retractable: sample the whole cycle ----
G.mode("retr"); let worstClip = 0, below = 0, frames = 0, firstBad = null;
for (let i = 0; i <= 80; i++) { const r = i / 80; G.setRetract(r); frames++;
  const vs = verts(["rgear"]), c = clips(vs, sec172); if (c.length) { worstClip += c.length; firstBad ||= { r, p: worst(c) }; }
  below += vs.filter((v) => v.y < -0.03).length; }
ok(worstClip === 0, `retract: no gear vertex outside the hull above the belly in ${frames} sampled frames` + (firstBad ? ` (first at r=${firstBad.r}: ${firstBad.p})` : ""));
ok(below === 0, "retract: no part goes below the ground plane");
G.setRetract(0); const down = verts(["rgear"]), cen0 = G.rgCenters(0);
ok(Math.abs(cen0.mainR.z - 4.1) < 1e-6 && Math.abs(cen0.mainR.y - 17.5 / 24) < 1e-6 && Math.abs(cen0.nose.x - 4.2) < 0.02 && Math.abs(cen0.nose.y - 14 / 24) < 0.02, "retract: gear down matches the fixed gear's wheel positions");
ok(Math.min(...down.map((v) => v.y)) > -0.03 && Math.min(...down.map((v) => v.y)) < 0.03, "retract: gear-down wheels rest on the ground");
G.setRetract(1); const up = verts(["rgear"]);
ok(up.every((v) => hull(sec172, v) <= 1.0), `retract: gear up, all ${up.length} sampled vertices are inside the fuselage (stowed in wells)`);
// the wheels pass through the belly, not the sides: at every frame each wheel centre is either below the belly or inside the belly footprint
{ let sideHits = 0; for (let i = 0; i <= 80; i++) { G.setRetract(i / 80); const c = G.rgCenters(); const [, yb] = sec172(c.mainR.x); if (c.mainR.y + 0.73 > yb + 0.01 && Math.abs(c.mainR.z) > 1.5) sideHits++; const [, yn] = sec172(c.nose.x); if (c.nose.y + 0.58 > yn + 0.01 && Math.abs(c.nose.z) > 0.01) sideHits++; }
  ok(sideHits === 0, "retract: a wheel only rises into the airplane where it is under the belly"); }
G.setRetract(0);

// ---- Tricycle (fixed gear, the 172 model itself) ----
G.mode("tri"); { const c = clips(verts(["gear"]), sec172); ok(c.length === 0, "tricycle: fixed gear stays under the fuselage" + (c.length ? " " + worst(c) : "")); }

// ---- Tailwheel: the same 172, converted to conventional gear ----
G.mode("tail");
ok(G.A.visible && G.p172.root.visible, "tailwheel: it is the same 172 model as the other modes");
{ const wheels = G.model.parts.tgear.subs.filter((s) => s.obj.children.some((o) => o.isMesh) && isVis(s.obj)); ok(wheels.length === 3, `tailwheel: exactly 3 wheels (2 mains + 1 tailwheel), found ${wheels.length}`);
  const noNose = G.model.parts.rgear.subs.every((s) => !isVis(s.obj)) && G.p172.parts.gear.subs.every((s) => !isVis(s.obj)); ok(noNose, "tailwheel: no nosewheel anywhere in the scene (stock 172 gear and retractable gear are hidden)");
  const mr = G.tail0.mainR(), ml = G.tail0.mainL(), tw = G.tail0.tail(), cg = G.tail0.cg();
  ok(cg.x < mr.x - 1.2, `tailwheel: CG is ${(mr.x - cg.x).toFixed(1)} ft BEHIND the main wheels`);
  // The fuselage is no longer slid aft onto XM (JD t102u): the airplane sits where the other gear types do, and the swerve yaws the stage about the
  // tailwheel's own main-wheel contact (gear3d.js XMC = 2.06). The mains therefore sit ahead of the stock mains, near the wing leading edge.
  ok(Math.abs(mr.x - 2.06) < 0.3 && Math.abs(ml.x - 2.06) < 0.3, `tailwheel: main wheels (x=${mr.x.toFixed(2)}) sit on the line the airplane yaws about (x=2.06)`);
  G.mode("tri"); const triNose = propNose(); G.mode("tail"); const tailNose = propNose();
  ok(Math.abs(tailNose - triNose) < 1.2, `tailwheel: the airplane sits where the other gear types do (propeller ${(tailNose - triNose).toFixed(2)} ft from the tricycle's, was about -4 ft)`);
  ok(tw.x < mr.x - 14, `tailwheel: tailwheel is ${(mr.x - tw.x).toFixed(1)} ft aft of the mains`);
  const tilt = G.A.rotation.z; ok(tilt > 0.09 && tilt < 0.2, `tailwheel: nose-high 3-point attitude (${(tilt * 57.3).toFixed(1)}°)`);
  // mains moved forward to about the wing's leading edge (level frame), as in real 172 tailwheel conversions
  const inv = G.A.matrix.clone().invert(); const wing = verts(["wing"]).map((v) => v.applyMatrix4(inv)); const le = Math.max(...wing.filter((v) => Math.abs(v.z) < 2.5).map((v) => v.x));
  ok(Math.abs(G.XMT - le) < 1.6, `tailwheel: mains (x=${G.XMT}) are near the wing leading edge (x=${le.toFixed(1)}), ${(G.XMT - XM).toFixed(1)} ft ahead of the stock 172 mains`);
  const lows = verts(["tgear"]); const mainsLow = Math.min(...lows.filter((v) => v.x > -5).map((v) => v.y)), tailLow = Math.min(...lows.filter((v) => v.x < -14).map((v) => v.y));
  ok(Math.abs(mainsLow) < 0.1 && Math.abs(tailLow) < 0.1, `tailwheel: mains (${mainsLow.toFixed(2)}) and tailwheel (${tailLow.toFixed(2)}) both touch the ground`);
  const c = clips(lows.map((v) => v.clone().applyMatrix4(inv)), sec172); ok(c.length === 0, "tailwheel: gear stays under the fuselage" + (c.length ? " " + worst(c) : ""));
  const cgL = cg.clone().applyMatrix4(inv); ok(hull(sec172, cgL) < 0.6, `tailwheel: CG marker is inside the fuselage (superellipse value ${hull(sec172, cgL).toFixed(2)})`);
  const prop = verts(["propeller"]); const propLow = Math.min(...prop.map((v) => v.y)); ok(propLow > 1.0, `tailwheel: the propeller clears the ground by ${propLow.toFixed(2)} ft at the nose-high attitude (the stock 172 level has ${(Math.min(...(G.mode("tri"), verts(["propeller"])).map((v) => v.y))).toFixed(2)} ft)`); G.mode("tail");
  const hullLow = Math.min(...Array.from({ length: 60 }, (_, i) => { const x = 7 - (i / 59) * 24, [, yb] = sec172(x); return V(x, yb, 0).applyMatrix4(G.A.matrix).y; })); ok(hullLow > 1.2, `tailwheel: the belly and tail cone stay ${hullLow.toFixed(1)} ft above the ground`);
  const tailTop = verts(["rudder", "elevator", "hstab"]); ok(Math.min(...tailTop.map((v) => v.y)) > 1.2, "tailwheel: rudder and elevator clear the ground"); }

// ---- Floats and skis ----
G.mode("float"); { const vs = verts(["floats"]), c = clips(vs, sec172, FL); ok(c.length === 0, "floats: struts reach the airplane only at the belly" + (c.length ? " " + worst(c) : ""));
  const A = verts(["floats"]); ok(Math.min(...A.map((v) => v.y)) >= -0.03, "floats: nothing below the water line");
  const prop = A.filter((v) => v.x > 7.0 && v.x < 8.1 && Math.hypot(v.y - FL - G.p172.PROP_Y, v.z) < 3.3); ok(prop.length === 0, `floats: bows clear of the propeller disc (${prop.length} points inside)`);
  const hullsOnly = verts(["floats"], () => true, true); ok(Math.max(...hullsOnly.map((v) => v.y)) < 2.0 + FL - 0.5, `floats: float hulls stay ${(2.0 + FL - Math.max(...hullsOnly.map((v) => v.y))).toFixed(1)} ft below the raised belly (struts span the gap)`); }
G.mode("ski"); { const vs = verts(["skis"]); ok(Math.min(...vs.map((v) => v.y)) >= -0.03 && Math.min(...vs.map((v) => v.y)) < 0.05, "skis: rest on the ground");
  const w = verts(["gear"], (sb) => true, true); const ski = Math.max(...vs.filter((v) => Math.abs(v.z) > 3 && v.x < XM + 1.0).map((v) => v.y)); ok(Math.min(...w.map((v) => v.y)) >= ski - 0.01, `skis: the wheels rest on the skis (lowest tyre ${Math.min(...w.map((v) => v.y)).toFixed(2)} vs ski top ${ski.toFixed(2)}), airplane lifted ${SKI_LIFT} ft`); }
console.log(bad ? `\n${bad} check(s) failed` : "\nall good"); process.exit(bad ? 1 : 0);
