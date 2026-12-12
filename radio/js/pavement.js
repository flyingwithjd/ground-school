// Shared plan-view geometry in world coordinates. The training airports use
// orthogonal intersections, rotated together with the runway selection.
export const LEAD_RADIUS=12;
const EPS=.06; // airport coordinates are rounded to hundredths
function strip([x,z,endX,endZ],width,runway=false) {
  const length=Math.hypot(endX-x,endZ-z);
  const dx=(endX-x)/length,dz=(endZ-z)/length;
  return {x,z,dx,dz,length,width,runway,gaps:[[],[]],centers:[],
    at:(t,offset=0)=>[x+dx*t+dz*offset,z+dz*t-dx*offset]};
}
function ranges(s,cuts) {
  const result=[];
  let start=0;
  for(const [from,to] of cuts.sort((a,b)=>a[0]-b[0])) {
    if(from-start>EPS)result.push([start,from]);
    start=Math.max(start,to);
  }
  if(s.length-start>EPS)result.push([start,s.length]);
  return result;
}
const arms=(s,t)=>[-1,1].filter(sign=>(sign<0?t:s.length-t)>s.width/2);
const side=(s,other,direction)=>(s.dz*other.dx-s.dx*other.dz)*direction>0?1:0;

export function pavement(airport) {
  const taxi=airport.taxiways.flatMap(t=>t.segments.map(seg=>strip(seg,t.width)));
  const runways=airport.runways.map(r=>strip([r.x1,r.z1,r.x2,r.z2],r.width,true));
  const paint=[],corners=[],lines=[...taxi,...runways];
  for(const [i,a] of taxi.entries())for(const b of lines.slice(i+1)){
    if(Math.abs(a.dx*b.dx+a.dz*b.dz)>.001)continue;
    const ta=(b.x-a.x)*a.dx+(b.z-a.z)*a.dz;
    const tb=(a.x-b.x)*b.dx+(a.z-b.z)*b.dz;
    if(ta< -EPS||ta>a.length+EPS||tb< -EPS||tb>b.length+EPS)continue;
    const [x,z]=a.at(ta);
    const across=arms(a,ta),along=arms(b,tb);
    const offset=b.runway?1.25:0;
    const radius=b.runway?LEAD_RADIUS:8;
    // A through route keeps its straight centerline. A terminating route
    // branches only toward the available pavement, never off the threshold.
    if(across.length===1)a.centers.push([ta-radius-offset,ta+radius+offset]);
    if(!b.runway&&along.length===1)b.centers.push([tb-radius,tb+radius]);
    for(const u of along) a.gaps[side(a,b,u)].push([ta-b.width/2-5,ta+b.width/2+5]);
    for(const v of across) b.gaps[side(b,a,v)].push([tb-a.width/2-5,tb+a.width/2+5]);
    for(const v of across)for(const u of along) {
      const pt=(d,e)=>[x+a.dx*v*d+b.dx*u*e,z+a.dz*v*d+b.dz*u*e];
      const arc=(r,d,e)=>Array.from({length:13},(_,j)=>{
        const angle=j*Math.PI/24;
        return pt(d+r*(1-Math.sin(angle)),e+r*(1-Math.cos(angle)));
      });
      const h=b.width/2,w=a.width/2;
      corners.push([pt(h,w),...arc(5,h,w)]);
      // Stop the taxiway edges at the runway shoulder. Keep a real crossing
      // open but omit turns toward the last few feet of a runway.
      const shoulder=arc(5.45,h-.45,w-.45);
      paint.push({kind:"edge",path:b.runway?shoulder.slice(0,-4):shoulder});
      if(b.runway && (u===1?b.length-tb:tb)<30)continue;
      const path=arc(radius,offset,0);
      if(b.runway)path.push(pt(offset,radius+3));
      paint.push({kind:b.runway?"lead":"turn",path});
    }
  }
  for(const s of lines) {
    if(!s.runway)for(const [a,b] of ranges(s,s.centers))paint.push({kind:"center",path:[s.at(a),s.at(b)]});
    for(const [index,sign] of [-1,1].entries()) {
      for(const [a,b] of ranges(s,s.gaps[index])){
        const d=sign*(s.width/2-(s.runway?1.1:.45));
        paint.push({kind:s.runway?"white":"edge",path:[s.at(a,d),s.at(b,d)]});
      }
    }
  }
  const blocked=(s,t,sign)=>s.gaps[sign===1?1:0].some(([a,b])=>t>=a-1&&t<=b+1);
  return {paint,corners,runways,taxi,blocked};
}
