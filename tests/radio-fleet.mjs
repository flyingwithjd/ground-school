import assert from "node:assert/strict";
import * as T from "../vendor/three/build/three.module.js";
import {buildAircraftModel} from "../radio/js/aircraft-models.js";

const glows=Object.fromEntries(["white","green","red"].map(k=>[k,new T.Texture()]));
const forms=new Set();
for(const kind of ["c172","lowwing","mooney","bonanza","cub","jet","airliner","widebody"]){
  const model=buildAircraftModel(T,kind,glows);
  model.pose({prop:1.5,flap:.18,gearDown:true});
  let ink=0,faces=0;
  const bounds=new T.Box3();
  model.root.updateMatrixWorld(true);
  model.root.traverseVisible(o=>{
    if(!o.geometry||o.isSprite)return;
    const pos=o.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite),kind);
    if(o.isLineSegments)ink+=pos.count;
    if(o.isMesh)faces+=pos.count;
    o.geometry.computeBoundingBox();
    bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  assert.ok(ink>100 && faces>200,kind+" wire and surface geometry");
  const size=bounds.getSize(new T.Vector3());
  assert.ok(size.x>4 && size.y>1 && size.z>5,kind);
  forms.add([size.x,size.y,size.z,ink].join("/"));
  if(kind==="airliner" || kind==="widebody"){
    assert.ok(size.z>=model.span && size.x>20);
    model.pose({gearDown:false});
    assert.ok(model.root.children.some(c=>c.isGroup && !c.visible));
  }
}
assert.equal(forms.size,8);
console.log("Eight distinct wireframe aircraft, articulated poses and transport gear passed.");
