import assert from "node:assert/strict";
import {AIRPORTS,createAirport} from "../radio/data/airports.js";
import {pavement} from "../radio/js/pavement.js";

for(let n=1;n<=36;n++)for(const id of Object.keys(AIRPORTS)){
  const airport=createAirport(id,{tower:n,field:n});
  const {paint,runways,corners}=pavement(airport);
  const leads=paint.filter(p=>p.kind==="lead");
  assert.equal(leads.length,id==="KSQF"?6:23,id+" "+n);
  for(const [x,z] of [...corners,...paint.map(p=>p.path)].flat()){
    assert.ok(Number.isFinite(x)&&Number.isFinite(z));
  }
  const axis=runways[0];
  const alignment=([x,z],[a,b])=>Math.abs((x-a)*axis.dx+(z-b)*axis.dz)/Math.hypot(x-a,z-b);
  for(const {path} of leads){
    assert.ok(alignment(path[0],path[1])<.1);
    assert.ok(alignment(path.at(-2),path.at(-1))>.99);
  }
  for(const {path} of paint.filter(p=>p.kind==="edge")){
    for(const [x,z] of path)for(const r of runways){
      const t=(x-r.x)*r.dx+(z-r.z)*r.dz;
      if(t<0||t>r.length)continue;
      const offset=Math.abs((x-r.x)*r.dz-(z-r.z)*r.dx);
      assert.ok(offset>=r.width/2-.06,[id,n,x,z,offset,r.width]);
    }
  }
}
console.log("Curved taxiway entries and runway edges passed at all 36 orientations.");
