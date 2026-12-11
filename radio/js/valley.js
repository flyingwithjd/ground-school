// A seeded valley around the training airport. One draw each for roofs,
// trees, streets and lights. All scenery is static in world coordinates.
import * as THREE from "three";

export function populateValley(root,day,night,random) {
  const temp=new THREE.Object3D(),color=new THREE.Color();
  function batch(geometry,capacity,lit=false) {
    const mat=lit?new THREE.MeshBasicMaterial():new THREE.MeshLambertMaterial();
    const mesh=new THREE.InstancedMesh(geometry,mat,capacity);
    mesh.count=0;
    root.add(mesh);
    return (x,y,z,w,h,d,shade,angle=0)=>{
      const i=mesh.count++;
      temp.position.set(x,y,z);
      temp.rotation.set(0,angle,0);
      temp.scale.set(w,h,d);
      temp.updateMatrix();
      mesh.setMatrixAt(i,temp.matrix);
      mesh.setColorAt(i,color.setHex(shade));
    };
  }
  const tree=batch(new THREE.ConeGeometry(.5,1,5),1600);
  const houses=batch(new THREE.BoxGeometry(),650);
  const streets=batch(new THREE.BoxGeometry(),85);
  const lights=[];
  const foliage=day?[0x2f4f38,0x466449,0x55643b]:[0x132d36,0x152336,0x18343e];
  const roofs=day?[0xada287,0x817668,0x7a8a98]:night?[0x192333,0x172236,0x141f30]:[0x233044,0x1c293b,0x283347];
  const asphalt=day?0x706c60:night?0x111b2c:0x202838;
  // Protect the airport and approach corridors at every runway orientation.
  for(let j=0;j<38;j++) {
    const angle=j*2.399963;
    const r=490+random()*1090;
    const x=Math.cos(angle)*r,z=Math.sin(angle)*r;
    streets(x,-.105,z,178,.055,5,asphalt);
    streets(x+58,-.095,z,4,.055,90,asphalt);
    for(let i=0;i<16;i++){
      const xx=x+(i%8-3.5)*20,zz=z+(i<8?-1:1)*(9+random()*4);
      const height=2+random()*4;
      houses(xx,height/2-.2,zz,7+random()*6,height,6+random()*3,roofs[i%3]);
      if(!day) lights.push(xx,1,z+(i<8?-3:3));
    }
    for(let k=0;k<38;k++) {
      const h=3+random()*7;
      tree(x+random()*182-91,h*.5-.25,z+(k%2?1:-1)*(22+random()*24),h*.58,h,h*.58,foliage[k%3]);
    }
  }
  if(lights.length) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(lights,3));
    root.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0xffcc8c,size:1.45,sizeAttenuation:false,transparent:true,opacity:night?.84:.62,depthWrite:false})));
  }
}
