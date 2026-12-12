import {LEAD_RADIUS} from "./pavement.js?v=7372c953a7";
// Plan speed against distance once per leg. A time-compressed straight can
// run quickly, but the same groundspeed through a taxi corner looks like a skid.
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const delta=(a,b)=>((b-a+540)%360)-180;
const angle=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z)*180/Math.PI;

export function paceFlight(curve,minimumMs,groundOnly=false) {
  const length=curve.getLength();
  const count=clamp(Math.ceil(length/.65),80,3000);
  const ds=length/count, points=curve.getSpacedPoints(count);
  // Within a single airborne maneuver, let the wings roll level on
  // the straight leg between turns instead of racing to the next bend.
  const pattern=!groundOnly && length<850 && points.every(p=>p.y>1);
  const turnRate=pattern?38:54;
  const airborneAccel=pattern?55:length>1200?210:165;
  const at=i=>points[clamp(i,0,count)];
  const heading=points.map((p,i)=>{
    const span=Math.max(1,Math.round((p.y<1?1.8:6)/ds));
    return angle(at(i-span),at(i+span));
  });
  const speeds=points.map((p,i)=>{
    const ground=p.y<1, span=Math.max(1,Math.round((ground?3:10)/ds));
    const first=Math.max(0,i-span),last=Math.min(count,i+span);
    const wide=Math.abs(delta(heading[first],heading[last]))/((last-first)*ds);
    const local=Math.abs(delta(angle(at(i-1),p),angle(p,at(i+1))))/ds;
    const bend=i>0&&i<count?Math.max(wide,local*.87):wide;
    const straight=groundOnly?95:ground?118:clamp(length*.32,125,260);
    return clamp((ground?66:turnRate)/Math.max(bend,.01),ground?5:12,straight);
  });
  // Bound acceleration in both directions so braking starts before a turn.
  speeds[0]=speeds[count]=0;
  const accel=i=>groundOnly?68:points[i].y<1?85:airborneAccel;
  for(let i=1;i<count;i++)speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[i-1]**2+2*accel(i)*ds));
  for(let i=count-1;i>0;i--)speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[i+1]**2+2*accel(i)*ds));
  const time=[0];
  for(let i=1;i<=count;i++)time.push(time[i-1]+2*ds/(speeds[i]+speeds[i-1]));
  const seconds=time[count];
  // Preserve scripted holds and long ambient flybys. A whole circuit can
  // take longer than a straight leg, even for the same requested duration.
  const dur=Math.max(minimumMs,seconds*1000);
  function rawDistance(t){
    if(t<=0)return 0;
    if(t>=1)return 1;
    let a=0,b=count;
    const target=t*seconds;
    while(b-a>1){
      const m=(a+b)>>1;
      if(time[m]>target)b=m;
      else a=m;
    }
    const dt=target-time[a],u=dt/(time[b]-time[a]);
    return (a+dt*(speeds[a]+.5*(speeds[b]-speeds[a])*u)/ds)/count;
  }
  // Blend velocity changes over a short time window. A symmetric kernel
  // keeps straight-line speed and monotonicity. Ease the radius down to
  // zero at the endpoints so every checkpoint is reached exactly.
  function distance(t){
    if(t<=0 || t>=1) return t<=0 ? 0 : 1;
    const r=Math.min(groundOnly?45:65, t*dur*.4, (1-t)*dur*.4)/dur;
    return (rawDistance(t-2*r)+4*rawDistance(t-r)+6*rawDistance(t)
      +4*rawDistance(t+r)+rawDistance(t+2*r))/16;
  }
  return {dur,distance};
}


const unit=h=>({x:Math.sin(h*Math.PI/180),z:-Math.cos(h*Math.PI/180)});
// Intersect the two forward courses and fit a turn tangent to both.
// Integrate a trapezoidal turn rate: roll in, hold a steady bank, roll
// out. Symmetry puts the endpoints equally far from the intersection.
// The same construction works in either direction across magnetic north.
function courseTurn(a,b){
  const turn=delta(a.hdg,b.hdg);
  if(Math.abs(turn)<5 || Math.abs(turn)>135)return [];
  const f=unit(a.hdg),g=unit(b.hdg);
  const dx=b.x-a.x,dz=b.z-a.z,det=f.x*g.z-f.z*g.x;
  const incoming=(dx*g.z-dz*g.x)/det;
  const outgoing=(dz*f.x-dx*f.z)/det;
  // No forward intersection (e.g. arbitrary fly-by traffic).
  if(Math.min(incoming,outgoing)<4)return [];
  const reach=Math.min(incoming,outgoing,70*Math.tan(Math.abs(turn)*Math.PI/360));
  const before=incoming-reach,after=outgoing-reach;
  const ramp=.2;
  const integral=u=>u<ramp ? u*u/(2*ramp) : u-ramp/2;
  const headingFraction=u=>u<=.5 ? integral(u)/(1-ramp) : 1-integral(1-u)/(1-ramp);
  const steps=20,offsets=[{x:0,z:0}];
  for(let i=0;i<steps;i++){
    const dir=unit(a.hdg+turn*headingFraction(i/(steps-1)));
    offsets.push({x:offsets[i].x+dir.x,z:offsets[i].z+dir.z});
  }
  const stride=reach*Math.hypot(f.x+g.x,f.z+g.z)/Math.hypot(offsets[steps].x,offsets[steps].z);
  const length=before+steps*stride+after;
  const result=[];
  for(let i=0;i<=steps;i++){
    if((i===0 && before<.5) || (i===steps && after<.5))continue;
    result.push({x:a.x+before*f.x+stride*offsets[i].x,z:a.z+before*f.z+stride*offsets[i].z,
      y:a.y+(b.y-a.y)*(before+i*stride)/length,
      arc:true,ground:false});
  }
  return result;
}

// The moving map, route guide and both kinds of aircraft share the
// same courses, including turns with no intermediate radio checkpoint.
export function coursePlan(nodes){
  const path=[];
  for(const b of nodes){
    const a=path.at(-1);
    if(a && !a.ground && !b.ground && a.hdg!=null && b.hdg!=null){
      path.push(...courseTurn(a,b));
    }
    path.push(b);
  }
  return path;
}

export function pathTools(THREE){
  const hdgToVec=hdg=>new THREE.Vector3(Math.sin(hdg*Math.PI/180),0,-Math.cos(hdg*Math.PI/180));
  const vecToHdg=(dx,dz)=>Math.atan2(dx,-dz)*180/Math.PI;
  const angleDiffDeg=delta;
  function buildFlightCurve(waypoints) {
    // Ease into and out of the leg along the nose vector.
    const pts=[];
    const nodes=[];
    for(const w of waypoints) {
      const v=new THREE.Vector3(w.x,Math.max(0,w.y||0),w.z);
      if (!pts.length || pts.at(-1).distanceTo(v)>.5) {pts.push(v);nodes.push(w)}
    }
    if (pts.length<2) return null;
    const gate=(index,next,sign)=>{
      const node=nodes[index];
      if(node.ground || node.hdg==null) return null;
      const line=pts[next].clone().sub(pts[index]);
      const length=Math.hypot(line.x,line.z);
      if(length<18) return null;
      const direction=hdgToVec(node.hdg).multiplyScalar(sign);
      const alignment=line.dot(direction)/length;
      if(alignment<.05 || alignment>.99999 || nodes[next].arc) return null;
      const distance=Math.min(90,length*.36);
      const gate=pts[index].clone().addScaledVector(direction,distance);
      gate.y+=line.y*distance/length;
      return gate;
    };
    const begin=gate(0,1,1),end=gate(pts.length-1,pts.length-2,-1);
    if(begin) pts.splice(1,0,begin);
    if(end) pts.splice(pts.length-1,0,end);
    if(pts.length===2) pts.splice(1,0,pts[0].clone().lerp(pts[1],.5));
    // A chain of tangent quadratic curves stays inside the control
    // polygon. It cannot dip below the pavement or bounce after landing.
    const controls=[pts[0]];
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],len=a.distanceTo(b);
      const reach=(a.y<1&&b.y<1)?12:140;
      if(len>2*reach)controls.push(a.clone().lerp(b,reach/len),b.clone().lerp(a,reach/len));
      controls.push(b);
    }
    const knots=controls.slice(1).map((q,i)=>q.clone().lerp(controls[i],.5));
    knots.unshift(controls[0]);
    knots.push(controls.at(-1));
    const curve=new THREE.Curve();
    curve.getPoint=(t,p=new THREE.Vector3())=>{
      const f=t*controls.length,i=Math.min(Math.floor(f),controls.length-1),u=f-i;
      return p.copy(knots[i]).multiplyScalar((1-u)**2)
        .addScaledVector(controls[i],2*u*(1-u)).addScaledVector(knots[i+1],u*u);
    };
    curve.arcLengthDivisions=Math.max(320,controls.length*48);
    return curve;
  }

  function buildShapedWaypoints(startWp, targetNodes) {
    const rawWps = [startWp, ...targetNodes];
    const shaped = [startWp];
    for (let i = 1; i < rawWps.length; i++) {
      const prev = rawWps[i - 1];
      const cur = rawWps[i];
      // Give a course reversal room to develop outside the pattern.
      for(const point of cur.via||[])shaped.push({...point,y:cur.y,ground:false});
      // Finish lining up tangent to the runway even when stopping to wait.
      if (cur.lineUp && prev.ground && !prev.onRunway) {
        const forward=hdgToVec(cur.hdg), r=LEAD_RADIUS;
        const x=cur.x-forward.x*r, z=cur.z-forward.z*r;
        const distance=Math.hypot(prev.x-x,prev.z-z);
        if (distance>r) for(let j=0;j<5;j++) {
          const angle=j*Math.PI/10, across=r*(1-Math.sin(angle))/distance;
          const along=r*(1-Math.cos(angle));
          shaped.push({...cur,x:x+(prev.x-x)*across+forward.x*along,
                              z:z+(prev.z-z)*across+forward.z*along});
        }
      }
      // Landing flare transition (from final or short_fin down to touchdown zone)
      if ((prev.y || 0) >= 6 && cur.ground && cur.onRunway) {
        shaped.push({
          x: prev.x + (cur.x - prev.x) * 0.56,
          y: Math.max(2.6, (prev.y || 0) * 0.26),
          z: prev.z + (cur.z - prev.z) * 0.56,
          hdg: cur.hdg,
          ground: false,
        });
      }
      // Takeoff / touch-and-go rotation transition
      if (prev.ground && prev.onRunway && !cur.ground && (cur.y || 0) >= 20) {
        shaped.push({
          x: prev.x + (cur.x - prev.x) * 0.34,
          y: 2.8,
          z: prev.z + (cur.z - prev.z) * 0.34,
          hdg: prev.hdg,
          ground: false,
        });
      }
      shaped.push(cur);
    }
    return roundCorners(coursePlan(shaped));
  }

  // Replace sharp airborne corners (e.g. base -> final) with a tangent fillet so the turn is a
  // smooth arc instead of a sudden yaw at the waypoint.
  function roundCorners(wps) {
    if (wps.length < 3) return wps;
    const out = [wps[0]];
    for (let i = 1; i < wps.length - 1; i++) {
      const a = wps[i - 1], c = wps[i], n = wps[i + 1];
      if(a.arc || c.arc || n.arc){out.push(c);continue;}
      const airborne = (c.y || 0) > 6 && (a.y || 0) > 6 && (n.y || 0) > 2;
      const ix = c.x - a.x, iz = c.z - a.z, ox = n.x - c.x, oz = n.z - c.z;
      const li = Math.hypot(ix, iz), lo = Math.hypot(ox, oz);
      const taxi=a.ground && c.ground && n.ground;
      if ((!airborne && !taxi) || li < 4 || lo < 4) { out.push(c); continue; }
      const turn = Math.abs(angleDiffDeg(vecToHdg(ix, iz), vecToHdg(ox, oz)));
      if (turn < (airborne?56:28)) { out.push(c); continue; }
      const r = Math.min(li * 0.45, lo * 0.45, taxi?(c.onRunway?LEAD_RADIUS:8):64);
      const yIn = (c.y || 0) + ((a.y || 0) - (c.y || 0)) * (r / li);
      const yOut = (c.y || 0) + ((n.y || 0) - (c.y || 0)) * (r / lo);
      // Sample a tangent quadratic fillet. Extra knots stop the long
      // adjacent straights from pulling the turn outside the taxi pavement.
      for(let j=0;j<=4;j++){
        const u=j/4,a=(1-u)**2,b=u*u;
        out.push({...c,x:c.x+r*(b*ox/lo-a*ix/li),z:c.z+r*(b*oz/lo-a*iz/li),
          y:a*yIn+(1-a-b)*(c.y||0)+b*yOut});
      }
    }
    out.push(wps[wps.length - 1]);
    return out;
  }

  return {buildFlightCurve,buildShapedWaypoints};
}
