import * as THREE from "../vendor/three/build/three.module.js";
import {pathTools,paceFlight} from "../radio/js/motion.js";
import {createAirport} from "../radio/data/airports.js";
import assert from "node:assert/strict";

const {buildFlightCurve,buildShapedWaypoints}=pathTools(THREE);
const sample=(id,n,path)=>{
  const airport=createAirport(id,{field:n,tower:n});
  const [start,...nodes]=path.split(" ").map(key=>airport.nodes[key]);
  const curve=buildFlightCurve(buildShapedWaypoints(start,nodes));
  const {dur,distance}=paceFlight(curve,3400,[start,...nodes].every(p=>p.ground));
  let prev=0,maxRate=0,angle,rateTime=0;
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
    const rate=Math.abs(((now-angle+540)%360)-180)*frames*1000/dur;
    if(rate>maxRate){maxRate=rate;rateTime=f/frames}
    angle=now;
  }
  assert.ok(p.distanceTo(nodes.at(-1))<.01);
  return [Math.round(dur),Math.round(maxRate),Math.round(rateTime*100)];
};
for(const [id,paths] of Object.entries({
  KSQF:["ramp twy_a_w twy_a_mid twy_a_a3 twy_a_e hs_30","hs_30 rwy_30_lu rwy_30_mid upwind_30 cross_30 dep_ne","dw_30 dw_30_ext","dw_30_ext base_30","base_30 final_30","final_30 short_fin rwy_30_td rwy_30_rot upwind_30","final_30 short_fin rwy_30_mid rwy_30_ex clear_mid","midfield_over teardrop_out entry_45 dw_30","inbound_ne entry_45 dw_30"],
  KSQR:["outside dw_entry dw_mid","dw_mid dw_ext base_28r final_28r short_fin rwy_28r_md rwy_28r_ex clear_f","hs_28r rwy_28r_lu","hs_28r rwy_28r_lu rwy_28r_md upwind_28r dep_west","dw_mid base_28r short_fin","ramp ramp_edge twy_b_w twy_b_f twy_b_c twy_b_d runup","clear_f twy_b_f twy_b_w ramp_edge ramp","dw_mid dw_ext base_28r final_28r short_fin rwy_28r_td rwy_28r_rot upwind_28r crosswind dw_mid"]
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
console.log("17 taxi, arrival, takeoff, landing and circuit paths passed at seven orientations.");
