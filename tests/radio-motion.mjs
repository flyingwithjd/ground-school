import * as THREE from "../vendor/three/build/three.module.js";
import {pathTools,paceFlight} from "../radio/js/motion.js";
import {createAirport} from "../radio/data/airports.js";
import assert from "node:assert/strict";

const {buildFlightCurve,buildShapedWaypoints}=pathTools(THREE);
const sample=(id,n,path,expectedTurn=null)=>{
  const airport=createAirport(id,{field:n,tower:n});
  const [start,...nodes]=path.split(" ").map(key=>airport.nodes[key]);
  const curve=buildFlightCurve(buildShapedWaypoints(start,nodes));
  const {dur,distance}=paceFlight(curve,3400,[start,...nodes].every(p=>p.ground));
  let prev=0,maxRate=0,angle,rateTime=0;
  let left=0,right=0;
  const p=new THREE.Vector3(),q=new THREE.Vector3();
  const frames=Math.ceil(dur*.06);
  for(let f=0;f<=frames;f++){
    const d=distance(f/frames);
    assert.ok(d>=prev&&d<=1);
    prev=d;
    curve.getPointAt(d,p);
    assert.ok(Number.isFinite(p.y)&&p.y>=-1e-8);
    curve.getTangentAt(d,q);
    const now=Math.atan2(q.x,-q.z)*180/Math.PI;
    const change=((now-(angle??start.hdg)+540)%360)-180;
    left+=Math.max(0,-change);
    right+=Math.max(0,change);
    const rate=Math.abs(change)*frames*1000/dur;
    if(f && rate>maxRate){maxRate=rate;rateTime=f/frames}
    angle=now;
  }
  assert.ok(p.distanceTo(nodes.at(-1))<.01);
  if(expectedTurn!=null){
    const label=`${id} ${n} ${path} turned ${left}° left, ${right}° right`;
    assert.ok(Math.abs(right-Math.max(0,expectedTurn))<.2,label);
    assert.ok(Math.abs(left-Math.max(0,-expectedTurn))<.2,label);
  }
  return [Math.round(dur),Math.round(maxRate),Math.round(rateTime*100)];
};
for(const [id,paths] of Object.entries({
  KSQF:["ramp twy_a_w twy_a_mid twy_a_a3 twy_a_e hs_30","hs_30 rwy_30_lu rwy_30_mid upwind_30 cross_30 dep_ne","dw_30 dw_30_ext","dw_30_ext base_30 final_30","base_30 final_30","final_30 short_fin rwy_30_td rwy_30_rot upwind_30","final_30 short_fin rwy_30_td rwy_30_mid rwy_30_ex clear_mid","midfield_over teardrop_out entry_45 dw_30","inbound_ne entry_45 dw_30"],
  KSQR:["dw_mid short_base short_fin","dw_mid extend_28r","extend_28r wide_base final_2mi","final_2mi final_28r","short_fin go_around upwind_28r crosswind dw_mid","outside dw_entry dw_mid","dw_mid dw_ext base_28r final_28r short_fin rwy_28r_td rwy_28r_md rwy_28r_ex clear_f","hs_28r rwy_28r_lu","hs_28r rwy_28r_lu rwy_28r_md upwind_28r dep_west","dw_mid base_28r short_fin","ramp ramp_edge twy_b_w twy_b_f twy_b_c twy_b_d runup","clear_f twy_b_f twy_b_w ramp_edge ramp","dw_mid dw_ext base_28r final_28r short_fin rwy_28r_td rwy_28r_rot upwind_28r crosswind dw_mid"]
})){
 for(const path of paths){
   const [ms,rate]=sample(id,36,path);
   assert.ok(ms<=17000 && rate<=135,path+" "+ms+"ms "+rate+"deg/s");
   for(const n of [2,9,17,21,26,35]){
     const [duration,peak]=sample(id,n,path);
     assert.ok(Math.abs(ms-duration)<100 && peak<=135,path+" at "+n+" "+duration+"ms "+peak+"deg/s");
   }
 }
}
// A rate limit alone misses an S-turn. Measure the total in each direction
// separately, including rollouts and headings that wrap through north.
for(let n=1;n<=36;n++){
  for(const [path,turn] of [
    ["dw_30 dw_30_ext",0],["dw_30_ext base_30",90],["base_30 final_30",90],
    ["dw_30_ext base_30 final_30",180],["upwind_30 cross_30 dw_30",180],
    ["inbound_ne entry_45 dw_30",-110]
  ])sample("KSQF",n,path,turn);
  for(const [path,turn] of [
    ["dw_mid extend_28r",0],["extend_28r wide_base final_2mi",180],
    ["dw_mid dw_ext base_28r final_28r short_fin",180],
    ["dw_mid short_base short_fin",180],["dw_ext base_28r",90],
    ["base_28r final_28r",90],["upwind_28r crosswind dw_mid",180],
    ["outside dw_entry dw_mid",-195]
  ])sample("KSQR",n,path,turn);
}
// Approach distance is measured to the active threshold, including after
// runway rotation. At every sample the aircraft must be aligned and descending.
for(let n=1;n<=36;n++)for(const id of ["KSQF","KSQR"]){
  const {nodes,runways:[r]}=createAirport(id,{tower:n,field:n});
  const pts=id==="KSQF"?[nodes.final_3mi,nodes.final_30]:[nodes.final_2mi,nodes.final_28r];
  pts.push(nodes.short_fin);
  const dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz);
  const dist=p=>Math.hypot(p.x-r.x2,p.z-r.z2);
  for(const p of pts)assert.ok(Math.abs(dist(p)-p.distNm*90)<.02);
  const curve=buildFlightCurve(buildShapedWaypoints(pts[0],pts.slice(1)));
  let prev=curve.getPointAt(0);
  for(let i=1;i<=100;i++){
    const p=curve.getPointAt(i/100);
    assert.ok(p.y<prev.y && dist(p)<dist(prev));
    assert.ok(Math.abs((p.x-r.x2)*dz-(p.z-r.z2)*dx)/len<.02);
    prev=p;
  }
  if(id==="KSQR")assert.equal(nodes.dw_mid.hdg,nodes.extend_28r.hdg);
}
console.log("Taxi and circuit motion passed at seven orientations and finals on all 36 runways.");
