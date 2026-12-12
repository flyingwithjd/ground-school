import {paceFlight,pathTools} from "./motion.js?v=f321962051";
import {pavement} from "./pavement.js?v=f321962051";
import {populateValley} from "./valley.js?v=f321962051";
// One follow camera tracks the student and nearby radio traffic.
import * as THREE from "three";
import { buildAircraftModel } from "./aircraft-models.js?v=f321962051";

const BG = 0x0a0b0e;
// Dusk palette (Squawk School Dark Ink). Fog colour = the horizon haze so the ground, the
// mountains and the sky meet without a visible edge.
const HAZE = 0x141c2a;
const SKY_TOP = "#05070b";
const SKY_MID = "#0a1019";
const SKY_HORIZON = "#243655";
const INK = 0xf2f1ec;
const ACC = 0x3b82f6;
const ACC_BRIGHT = 0x60a5fa;
const YELLOW = 0xeab308;
const AMBER = 0xf59e0b;
const D2R = Math.PI / 180;

export function hdgToRotY(hdg) {
  return (90 - hdg) * D2R;
}

export function hdgToVec(hdg) {
  const r = hdg * D2R;
  return new THREE.Vector3(Math.sin(r), 0, -Math.cos(r));
}

export function vecToHdg(dx, dz, fallback = 0) {
  if (Math.hypot(dx, dz) < 1e-4) return fallback;
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

export function angleDiffDeg(from, to) {
  return ((to - from + 540) % 360) - 180;
}

export function lerpAngleDeg(a, b, t) {
  return (a + angleDiffDeg(a, b) * t + 360) % 360;
}

// Local aircraft axes: +X nose, +Y up, +Z right wing.
// In Three.js right-handed coordinates, POSITIVE rotation.x rolls +Y toward +Z (RIGHT wing down).
// Right turn has positive turnDeltaDeg (heading increasing), so bank angle has the SAME sign as turnDeltaDeg.
export function computeBankDeg(turnDeltaDeg, maxBank = 26) {
  return Math.max(-maxBank, Math.min(maxBank, turnDeltaDeg * 1.28));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smootherstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function inferModelKind(label = "") {
  const s = String(label).toLowerCase();
  if (/express|horizon|southwest|citation|lear|jet|embraer|crj|boeing/.test(s)) return "jet";
  if (/bonanza|v35/.test(s)) return "bonanza";
  if (/cub|pa18|j3/.test(s)) return "cub";
  if (/cherokee|pa28|archer|warrior|mooney|cirrus|da40/.test(s)) return "lowwing";
  return "c172";
}

function makeCanvasTexture(w, h, drawFn) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeGlowTexture(rgbStr) {
  return makeCanvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, `rgba(${rgbStr},1)`);
    g.addColorStop(0.22, `rgba(${rgbStr},0.92)`);
    g.addColorStop(0.55, `rgba(${rgbStr},0.28)`);
    g.addColorStop(1, `rgba(${rgbStr},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeRunwayAsphaltTexture() {
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#2a2e38";
    ctx.fillRect(0, 0, w, h);
    // Subtle asphalt grain
    for (let i = 0; i < 1600; i++) {
      const x = (i * 73) % w;
      const y = (i * 197) % h;
      const v = 38 + (i % 16);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Pavement seams and thin shoulder markings stay in the runway texture.
    ctx.fillStyle="rgba(8,12,18,.35)";
    for(let y=0;y<h;y+=22) ctx.fillRect(0,y,w,.75);
    for(let x=32;x<w;x+=64) ctx.fillRect(x,0,1,h);
    for (const x of [3,w-5]) {
      ctx.fillStyle="#93a1b8";
      ctx.fillRect(x,0,2,h);
    }
    for(let i=0;i<76;i++){
      const y=i%2?84:h-155;
      const x=w/2+(i%4<2?-1:1)*(11+(i*17)%23);
      ctx.fillStyle="rgba(5,8,15,.18)";
      ctx.fillRect(x,y+i%31,1,12+i%44);
    }
    // Realistic darker rubber touchdown skid streaks near both touchdown zones
    for (const cy of [h * 0.22, h * 0.78]) {
      const g = ctx.createRadialGradient(w / 2, cy, 4, w / 2, cy, w * 0.42);
      g.addColorStop(0, "rgba(6,7,9,0.55)");
      g.addColorStop(0.6, "rgba(10,11,14,0.22)");
      g.addColorStop(1, "rgba(10,11,14,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, cy - 85, w, 170);
    }
  });
}

function makeLabelSprite(text, { color = "#fbbf24", border = "#f59e0b", scaleW = 11.5, scaleH = 2.2 } = {}) {
  const clean = String(text || "").trim().slice(0, 26);
  const tex = makeCanvasTexture(512, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(10,12,17,0.88)";
    ctx.strokeStyle = border;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = "700 36px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(clean.toUpperCase(), w / 2, h / 2 + 2);
  });
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  sp.scale.set(scaleW, scaleH, 1);
  sp.renderOrder = 20;
  return sp;
}

function makeRadioWaveRings(colorHex) {
  const g = new THREE.Group();
  const rings = [];
  for (let i = 0; i < 2; i++) {
    const geo = new THREE.RingGeometry(0.975, 1.0, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    g.add(m);
    rings.push({ mesh: m, mat, phase: i * 0.5 });
  }
  g.visible = false;
  return { group: g, rings };
}

function matchesTrafficSpeaker(traffic, info) {
  if (!info) return false;
  const role = (info.role || "").toLowerCase();
  // Never steal focus from Tower / Ground / Approach just because ATC mentioned a traffic callsign in text!
  if (role === "tower" || role === "ground" || role === "approach" || role === "atis" || role === "awos") {
    return false;
  }
  if (info.trafficId) return info.trafficId === traffic.id;
  const spk = (info.speaker || "").toLowerCase();
  const rawLabel = (traffic.label || "").toLowerCase();
  if (!rawLabel) return false;
  const tokens = rawLabel
    .replace(/·/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !["final", "downwind", "straight", "rwy", "base", "ctaf", "traffic"].includes(tok));
  return tokens.some((tok) => /[0-9]/.test(tok) && spk.includes(tok)) || rawLabel === spk;
}

function buildSignMesh(sign) {
  const g = new THREE.Group();
  const isHold = sign.type === "hold";
  const isLoc = sign.type === "loc";
  const hasLoc = Boolean(sign.loc);
  const panelW = hasLoc ? 12.6 : isLoc ? 5.2 : 8.8;
  const panelH = 4.2;

  const tex = makeCanvasTexture(512, 192, (ctx, w, h) => {
    if (isHold && hasLoc) {
      const split = Math.round(w * 0.28);
      ctx.fillStyle = "#111114";
      ctx.fillRect(0, 0, split, h);
      ctx.strokeStyle = "#eab308";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, split - 16, h - 16);
      ctx.fillStyle = "#eab308";
      ctx.font = "800 100px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sign.loc, split / 2, h / 2 + 4);

      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(split, 0, w - split, h);
      ctx.strokeStyle = "#f2f1ec";
      ctx.lineWidth = 8;
      ctx.strokeRect(split + 6, 8, w - split - 14, h - 16);
      ctx.fillStyle = "#f2f1ec";
      const holdFont = sign.text.length > 5 ? 72 : 90;
      ctx.font = `800 ${holdFont}px Inter, system-ui, sans-serif`;
      ctx.fillText(sign.text, split + (w - split) / 2, h / 2 + 4);
    } else if (isHold) {
      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#f2f1ec";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = "#f2f1ec";
      ctx.font = "800 98px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sign.text, w / 2, h / 2 + 4);
    } else if (isLoc) {
      ctx.fillStyle = "#111114";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#eab308";
      ctx.lineWidth = 14;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = "#eab308";
      ctx.font = "800 124px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sign.text, w / 2, h / 2 + 4);
    } else {
      ctx.fillStyle = "#eab308";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#111114";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = "#0a0a0b";
      ctx.font = "800 94px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sign.text, w / 2, h / 2 + 4);
    }
  });

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x242730, roughness: 0.6 });
  const faceMat = new THREE.MeshBasicMaterial({ map: tex });
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(panelW, panelH, 0.72),
    [frameMat, frameMat, frameMat, frameMat, faceMat, faceMat]
  );
  body.position.y = panelH / 2 + 1.1;
  g.add(body);

  const legMat = new THREE.MeshStandardMaterial({ color: 0x4b5262, metalness: 0.5, roughness: 0.5 });
  for (const sx of [-panelW * 0.34, panelW * 0.34]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), legMat);
    leg.position.set(sx, 0.6, 0);
    g.add(leg);
  }

  g.scale.setScalar(.52);
  g.position.set(sign.x, 0, sign.z);
  g.rotation.y = sign.angle || 0;
  return g;
}

// Distant mountain ranges: two closed rings of smooth ridgelines far beyond the 10 NM inbound
// points, so they always read as a backdrop. Each ring is one watertight strip (no seams), its
// base sits below the ground (never floating), and it is drawn without fog in hand-picked dusk
// colours: dark at the base, a little lighter at the crest.
function ridgeHeight(a, seed, base, amp) {
  let h = 0;
  const f = [[2, 0.34], [3, 0.24], [5, 0.17], [8, 0.11], [13, 0.07], [21, 0.04]];
  for (let k = 0; k < f.length; k++) {
    const [fr, w] = f[k];
    h += Math.sin(a * fr + seed * (k + 1) * 1.7) * w;
  }
  // Higher ranges to the north (-Z), lower to the south.
  const north = 0.65 + 0.35 * Math.max(0, -Math.sin(a));
  return Math.max(base * 0.45, (base + amp * (h + 0.55)) * north);
}

function buildFoothillsTerrain(center,day) {
  const g = new THREE.Group();
  const ranges = [
    { r: 3350, base: 150, amp: 260, seed: 2.3, low: 0x0e141d, high: 0x172130 },
    { r: 2750, base: 70, amp: 150, seed: 5.1, low: 0x090c12, high: 0x10161f },
  ];
  const segs = 360;
  const c = new THREE.Color();
  const rgb = (hex) => (c.setHex(hex), [c.r, c.g, c.b]); // sRGB hex -> working (linear) colour
  for (const rg of ranges) {
    const lo = rgb(day?0x99abba:rg.low);
    const hi = rgb(day?(rg.r>3000?0x99adbf:0x768d9a):rg.high);
    const pos = [];
    const col = [];
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const h = ridgeHeight(a, rg.seed, rg.base, rg.amp);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // base (below ground, a little closer) then crest
      pos.push(center.x + ca * (rg.r - 140), -30, center.z + sa * (rg.r - 140));
      pos.push(center.x + ca * rg.r, h, center.z + sa * rg.r);
      col.push(...lo, ...hi);
    }
    for (let i = 0; i < segs; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, polygonOffset:true, polygonOffsetFactor:2, polygonOffsetUnits:2, side: THREE.DoubleSide })
    );
    mesh.renderOrder = -2;
    g.add(mesh);
    // Silhouette, contour bands and sparse radial ribs share one drawing.
    const wire=[];
    const sample=(i,v)=>{
      const k=i*6;
      return [0,1,2].map(j=>pos[k+j]+(pos[k+3+j]-pos[k+j])*v);
    };
    for(let i=0;i<segs;i++){
      for(const v of [.28,.55,.8,1])wire.push(...sample(i,v),...sample(i+1,v));
      if(!(i%4))wire.push(...sample(i,0),...sample(i,1));
    }
    if(!day)g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(wire,3)),
      new THREE.LineBasicMaterial({color:0x7199c8,transparent:true,opacity:.17,fog:false,depthWrite:false,toneMapped:false})));
  }
  return g;
}

function buildAirportGeometry(airport, glows, lighting) {
  const day=lighting==="day",night=lighting==="night";
  const root = new THREE.Group();
  const wigwags = [];
  const windsocks = [];
  let beaconObj = null;
  let towerRadioWaves = null;
  let towerLabel = null;

  const makeLight = (tex, x, y, z, size = 3.2, op = 0.85) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: day ? op*.35 : op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.scale.set(size*.56, size*.56, 1);
    sp.position.set(x, y, z);
    return sp;
  };

  // Subtle dark valley ground plane + radar grid
  const groundPlane = new THREE.Mesh(
    new THREE.CircleGeometry(3300, 96),
    new THREE.MeshStandardMaterial({ color: day?0x435644:night?0x060910:0x101520, roughness: 0.96, metalness: 0.04 })
  );
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.y = -0.25;
  root.add(groundPlane);

  const grid = new THREE.GridHelper(2400, 96, 0x3d506b, 0x2b3b54);
  grid.position.y = -0.1;
  grid.material.transparent = true;
  grid.material.opacity = day ? .075 : .46;
  // Tile the valley with irregular strips of farmland, leaving the airport clear.
  let seed=732;
  const sample=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296};
  const fields=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial({roughness:1}),1800);
  const patch=new THREE.Object3D();
  const palette=day?[0x6b7951,0x79835a,0x556d48,0x937f56,0x60795a]:night?[0x060910,0x090e19,0x090d17]:[0x161e2a,0x121923,0x101722,0x1c242e,0x121a24];
  let count=0;
  for(let z=-2190;z<2190;) {
    const h=78+sample()*92;
    for(let x=-2100;x<2100;) {
      const w=70+sample()*150;
      if ((x+w< -350 || x>350 || z+h< -255 || z>255) && count<1800) {
        patch.rotation.x=-Math.PI/2;
        patch.position.set(x+w/2,-.21,z+h/2);
        patch.scale.set(w-2,h-2,1);
        patch.updateMatrix();
        fields.setMatrixAt(count,patch.matrix);
        fields.setColorAt(count++,new THREE.Color(palette[Math.floor(sample()*palette.length)]));
      }
      x+=w;
    }
    z+=h;
  }
  fields.count=count;
  root.add(fields);
  root.add(grid);
  populateValley(root,day,night,sample);

  // Calibrated NM range rings (2 NM, 5 NM Class C / 4 NM, 8 NM, 10 NM)
  const center = airport.center || { x: 0, z: 0 };
  const innerRingR = (airport.airspaceRadiusNm || 4) * 90;
  for (const [r, op] of [[180, 0.14], [innerRingR, 0.28], [720, 0.12], [900, 0.12]]) {
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(center.x + Math.cos(a) * r, -0.02, center.z + Math.sin(a) * r));
    }
    root.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: r === innerRingR && airport.airspace === "Class C" ? 0xc084fc : ACC, transparent: true, opacity: op })
      )
    );
  }

  // Distant mountain ranges (centred on the field)
  root.add(buildFoothillsTerrain(center,day));

  // Dusk sky dome + stars. This group follows the camera every frame, so the sky never warps or
  // shows an edge however far out the inbound views start.
  const skyGroup = new THREE.Group();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(3900, 48, 24),
    new THREE.MeshBasicMaterial({
      map: makeCanvasTexture(16, 512, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.0, day?"#2674bc":night?"#02040a":SKY_TOP);
        g.addColorStop(0.3, day?"#73b7ed":night?"#050919":SKY_MID);
        g.addColorStop(0.47,day?"#cedde6":night?"#141e33":SKY_HORIZON);
        g.addColorStop(0.5,day?"#c2d4df":night?"#091020":"#141c2a");
        g.addColorStop(1.0, "#0b0e14");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  skyDome.renderOrder = -3;
  skyDome.material.map.colorSpace = THREE.SRGBColorSpace;
  skyDome.material.map.needsUpdate = true;
  skyGroup.add(skyDome);
  const starPos = [];
  for (let i = 0; i < (day ? 0 : night ? 580 : 260); i++) {
    const a = i * 2.39996;
    const el = 0.12 + ((i * 0.61803) % 1) * 1.25;
    const r = 3700;
    starPos.push(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(a) * Math.cos(el) * r);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  skyGroup.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xc8d8ff, size: 2.2, transparent: true, opacity: 0.55, sizeAttenuation: false, fog: false, depthWrite: false })
    )
  );

  const flatRect = (w, l, color, y = 0.01, op = 1) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, l),
      new THREE.MeshBasicMaterial({
        color,
        transparent: op < 1,
        opacity: op,
        depthWrite: false,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    return m;
  };

  // Aprons / Ramps / Run-Up Pads (respecting airport true rotation!)
  for (const ap of airport.aprons || []) {
    const ag = new THREE.Group();
    ag.position.set(ap.x, 0, ap.z);
    ag.rotation.y = -(ap.angleDeg || 0) * D2R;
    root.add(ag);

    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(ap.w, ap.h),
      new THREE.MeshStandardMaterial({
        color: ap.nonMovement ? 0x161922 : 0x1b1f2a,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.015;
    ag.add(pad);

    if (ap.nonMovement) {
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(ap.w * 0.92, ap.h * 0.92),
        new THREE.MeshBasicMaterial({
          map: glows.amber,
          transparent: true,
          opacity: 0.06,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.03;
      ag.add(pool);
    }

    const pts = [
      new THREE.Vector3(-ap.w / 2, 0.06, -ap.h / 2),
      new THREE.Vector3(ap.w / 2, 0.06, -ap.h / 2),
      new THREE.Vector3(ap.w / 2, 0.06, ap.h / 2),
      new THREE.Vector3(-ap.w / 2, 0.06, ap.h / 2),
      new THREE.Vector3(-ap.w / 2, 0.06, -ap.h / 2),
    ];
    ag.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x454d5e, transparent: true, opacity: 0.72 })
      )
    );
  }

  // Taxiways + Yellow Centerlines + 3D Blue Edge Light Fixtures
  const blueMarkerGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.9, 6);
  const blueMarkerMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });

  const pointNearAnyRunway = (px, pz) => {
    for (const r of airport.runways || []) {
      const vx = r.x2 - r.x1;
      const vz = r.z2 - r.z1;
      const lenSq = vx * vx + vz * vz;
      if (!lenSq) continue;
      const t = clamp(((px - r.x1) * vx + (pz - r.z1) * vz) / lenSq, 0, 1);
      const qx = r.x1 + vx * t;
      const qz = r.z1 + vz * t;
      if (Math.hypot(px - qx, pz - qz) < (r.width || 24) / 2 + 4) return true;
    }
    return false;
  };

  // Batch the turn fillets and marking ribbons into one draw per material.
  const layout=pavement(airport);
  const batches={asphalt:[],white:[],yellow:[],edge:[]};
  function triangle(batch,a,b,c,y) {
    for(const p of [a,b,c])batches[batch].push(p[0],y,p[1]);
  }
  for(const [origin,...arc] of layout.corners) {
    for(let i=1;i<arc.length;i++)triangle("asphalt",origin,arc[i-1],arc[i],.024);
  }
  for(const {kind,path} of layout.paint){
    const batch=kind==="white"?"white":kind==="edge"?"edge":"yellow";
    const width={white:.6,edge:.19,yellow:.43}[batch];
    let previous;
    path.forEach(([x,z],i)=>{
      const before=path[Math.max(0,i-1)],after=path[Math.min(i+1,path.length-1)];
      const dx=after[0]-before[0],dz=after[1]-before[1];
      const k=width/(2*Math.hypot(dx,dz));
      const pair=[[x+dz*k,z-dx*k],[x-dz*k,z+dx*k]];
      if(previous){
        triangle(batch,previous[0],previous[1],pair[0],.072);
        triangle(batch,pair[0],previous[1],pair[1],.072);
      }
      previous=pair;
    });
  }
  for(const [batch,coords] of Object.entries(batches)) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
    if(batch==="asphalt")geo.computeVertexNormals();
    const mat=batch==="asphalt"?new THREE.MeshStandardMaterial({color:0x202938,roughness:.92,side:THREE.DoubleSide}):
      new THREE.MeshBasicMaterial({color:batch==="white"?INK:batch==="edge"?0x8f7730:YELLOW,side:THREE.DoubleSide});
    root.add(new THREE.Mesh(geo,mat));
  }
  let segmentIndex=0;
  for (const twy of airport.taxiways || []) {
    const w = twy.width || 12;
    for (const [x1, z1, x2, z2] of twy.segments) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;

      const tg = new THREE.Group();
      tg.position.set(cx, 0, cz);
      tg.rotation.y = ang;
      root.add(tg);

      const pav = new THREE.Mesh(
        new THREE.PlaneGeometry(w, len + w * 0.55),
        new THREE.MeshStandardMaterial({ color: 0x202938, roughness: 0.92 })
      );
      pav.rotation.x = -Math.PI / 2;
      pav.position.y = 0.025;
      tg.add(pav);

      const segment=layout.taxi[segmentIndex++];
      const count = Math.floor(len / 30);
      for (let i = 1; i < count; i++) {
        const u = i / count;
        const px = x1 + dx * u;
        const pz = z1 + dz * u;
        if (pointNearAnyRunway(px, pz)) continue;
        for (const sd of [-1, 1]) {
          if(layout.blocked(segment,len*u,sd))continue;
          const off = sd * (w / 2 + 1.25);
          const lx = px + (dz / len) * off;
          const lz = pz + (-dx / len) * off;
          if (pointNearAnyRunway(lx, lz)) continue;
          const m = new THREE.Mesh(blueMarkerGeo, blueMarkerMat);
          m.position.set(lx, 0.45, lz);
          root.add(m);
          root.add(makeLight(glows.blue, lx, 1.05, lz, 3.0, 0.68));
        }
      }
    }
  }

  // Non-movement boundary lines
  for (const nmb of airport.nonMovementLines || []) {
    const dx = nmb.x2 - nmb.x1;
    const dz = nmb.z2 - nmb.z1;
    const len = Math.hypot(dx, dz);
    const ng = new THREE.Group();
    ng.position.set((nmb.x1 + nmb.x2) / 2, 0, (nmb.z1 + nmb.z2) / 2);
    ng.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
    root.add(ng);

    const solid = flatRect(len, 0.55, YELLOW, 0.08, 0.92);
    solid.position.z = 0.6;
    ng.add(solid);
    for (let x = -len / 2 + 1; x < len / 2 - 1; x += 4.2) {
      const dash = flatRect(2.2, 0.55, YELLOW, 0.08, 0.92);
      dash.position.set(x + 1.1, 0.08, -0.6);
      ng.add(dash);
    }
  }

  // Runways with Asphalt Texture, Touchdown Marks, Aiming Point Bars, PAPI-4, REILs & Edge Lights!
  const asphaltTex = makeRunwayAsphaltTexture();
  asphaltTex.colorSpace=THREE.SRGBColorSpace;
  for (let rIdx = 0; rIdx < (airport.runways || []).length; rIdx++) {
    const rwy = airport.runways[rIdx];
    const dx = rwy.x2 - rwy.x1;
    const dz = rwy.z2 - rwy.z1;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const cx = (rwy.x1 + rwy.x2) / 2;
    const cz = (rwy.z1 + rwy.z2) / 2;
    const w = rwy.width || 24;

    const rGroup = new THREE.Group();
    rGroup.position.set(cx, 0, cz);
    rGroup.rotation.y = ang;
    root.add(rGroup);

    const surf = new THREE.Mesh(
      new THREE.PlaneGeometry(w, len),
      new THREE.MeshBasicMaterial({map:asphaltTex,toneMapped:false,color:day?0xffffff:night?0x8993b5:0xbacff5})
    );
    surf.rotation.x = -Math.PI / 2;
    surf.position.y = 0.045;
    rGroup.add(surf);

    for (const sd of [-1, 1]) {
      for (let z = -len / 2 + 12; z <= len / 2 - 12; z += 26) {
        if(layout.blocked(layout.runways[rIdx],z+len/2,sd))continue;
        const nearEnd = Math.abs(z) > len / 2 - 52;
        const tex = nearEnd ? glows.amber : glows.white;
        rGroup.add(makeLight(tex, sd * (w / 2 + 1.25), 1.25, z, 4.4, 0.88));
      }
    }

    // Centerline dashes
    for (let z = -len / 2 + 55; z <= len / 2 - 55; z += 18) {
      const dash = flatRect(0.85, 10, INK, 0.075, 0.92);
      dash.position.set(0, 0.075, z);
      rGroup.add(dash);
    }

    // Touchdown Zone Aiming Point Bars ("1000 ft markers")
    for (const zSign of [-1, 1]) {
      const zAim = zSign * (len / 2 - 58);
      for (const sd of [-1, 1]) {
        const aimBar = flatRect(2.6, 15, INK, 0.08, 0.9);
        aimBar.position.set(sd * (w * 0.24), 0.08, zAim);
        rGroup.add(aimBar);
      }
    }

    // Paired touchdown-zone markings behind the aiming points.
    const zone=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xb9c3d2}),12);
    let index=0;
    for(const end of [-1,1]) for(const side of [-1,1]) for(const [offset,spacing] of [[82,-.8],[82,.8],[105,0]]) {
      patch.position.set(side*w*.245+spacing,.09,end*(len/2-offset));
      patch.rotation.set(-Math.PI/2,0,0);
      patch.scale.set(.76,8,1);
      patch.updateMatrix();
      zone.setMatrixAt(index++,patch.matrix);
    }
    rGroup.add(zone);

    const endConfigs = [
      { label: rwy.ends[0], zSign: -1, flip: true },
      { label: rwy.ends[1], zSign: 1, flip: false },
    ];
    for (const ec of endConfigs) {
      const zThresh = ec.zSign * (len / 2 - 7);
      for (const kx of [-8.2, -5.4, -2.6, 2.6, 5.4, 8.2]) {
        if (Math.abs(kx) > w / 2 - 2.2) continue;
        const bar = flatRect(1.3, 9.5, INK, 0.08, 0.92);
        bar.position.set(kx, 0.08, zThresh);
        rGroup.add(bar);
      }

      const isActiveEnd = ec.label === rwy.ends[1];
      for (let tx = -w / 2 + 2; tx <= w / 2 - 2; tx += 4.4) {
        rGroup.add(makeLight(isActiveEnd ? glows.green : glows.red, tx, 1.15, ec.zSign * (len / 2 - 0.5), 4.0, 0.9));
      }

      // Approach lead-in lights (MALSR) + PAPI-4 on primary active runway end!
      if (ec.label === airport.activeRunway) {
        const papiZ = ec.zSign * (len / 2 - 46);
        for (let p = 0; p < 4; p++) {
          const px = -ec.zSign*(w / 2 + 5.5 + p * 3.1);
          const tex = p < 2 ? glows.red : glows.white;
          rGroup.add(makeLight(tex, px, 1.45, papiZ, 5.0, 0.96));
        }
        // 5 approach light bars extending out from threshold
        for (let a = 1; a <= 5; a++) {
          const az = ec.zSign * (len / 2 + a * 18);
          for (const ax of [-3.2, 0, 3.2]) {
            rGroup.add(makeLight(glows.white, ax, 1.3, az, 2.3, 0.56));
          }
        }
      }

      const numTex = makeCanvasTexture(256, 256, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = "#f2f1ec";
        // Separate narrow digits stay legible at a grazing angle.
        const side=ec.label.match(/[LR]$/)?.[0];
        const digits=ec.label.replace(/[LR]$/,"");
        ctx.textAlign="center";
        ctx.textBaseline="middle";
        ctx.font="bold 148px monospace";
        [...digits].forEach((digit,i)=>{
          ctx.fillText(digit,cw/2+(i-(digits.length-1)/2)*107,side?76:ch/2,74);
        });
        if(side){
          ctx.font="bold 106px monospace";
          ctx.fillText(side,cw/2,206);
        }
      });
      const numMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(14, /[LR]$/.test(ec.label)?21:15),
        new THREE.MeshBasicMaterial({ map: numTex, transparent: true, opacity: 0.95, depthWrite: false })
      );
      numMesh.rotation.x = -Math.PI / 2;
      if (ec.flip) numMesh.rotation.z = Math.PI;
      numMesh.position.set(0, 0.095, ec.zSign * (len / 2 - 39));
      rGroup.add(numMesh);
    }
  }

  // Hold-Short Markings + Alternating Amber Wig-Wags
  for (const hl of airport.holdLines || []) {
    const hg = new THREE.Group();
    hg.position.set(hl.x, 0, hl.z);
    hg.rotation.y = hl.angle || 0;
    root.add(hg);

    const hw = hl.width || 12;
    for (const oz of [1.1, 0.35]) {
      const l = flatRect(hw - 0.8, 0.42, YELLOW, 0.1, 0.98);
      l.position.set(0, 0.1, oz);
      hg.add(l);
    }
    for (const oz of [-0.35, -1.1]) {
      for (let x = -hw / 2 + 1.2; x < hw / 2 - 1.2; x += 2.4) {
        const d = flatRect(1.3, 0.42, YELLOW, 0.1, 0.98);
        d.position.set(x + 0.6, 0.1, oz);
        hg.add(d);
      }
    }
    const spsTex = makeCanvasTexture(256, 128, (ctx, cw, ch) => {
      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = "#f2f1ec";
      ctx.font = hl.rwy.length > 4 ? "800 54px Inter, system-ui, sans-serif" : "800 72px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hl.rwy, cw / 2, ch / 2 + 2);
    });
    const sps = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 2.8),
      new THREE.MeshBasicMaterial({ map: spsTex, depthWrite: false })
    );
    sps.rotation.x = -Math.PI / 2;
    sps.position.set(-2.5, 0.098, 4.6);
    hg.add(sps);

    for (const side of [-1, 1]) {
      const wA = makeLight(glows.amber, side * (hw / 2 + 2.2), 1.55, 0.9, 4.2, 0.95);
      const wB = makeLight(glows.amber, side * (hw / 2 + 2.2), 1.55, 2.1, 4.2, 0.95);
      hg.add(wA, wB);
      wigwags.push({ a: wA, b: wB });
    }
  }

  for (const sign of airport.signs || []) {
    root.add(buildSignMesh(sign));
  }

  // Detailed Shaded Buildings: Control Tower, Arched Hangars, Airline Terminal, Segmented Circle, Windsock
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1b202b, roughness: 0.72, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x242a38, roughness: 0.55, metalness: 0.25 });
  const glassCabMat = new THREE.MeshStandardMaterial({
    color: 0x163864,
    emissive: 0x2563eb,
    emissiveIntensity: 0.42,
    metalness: 0.85,
    roughness: 0.15,
    transparent: true,
    opacity: 0.92,
  });
  const bldgEdge = new THREE.LineBasicMaterial({ color: 0x9eb9db, transparent: true, opacity: 0.51,depthWrite:false });
  const trace=(group,coords,mat=bldgEdge)=>group.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(coords,3)),mat));
  const accEdge = new THREE.LineBasicMaterial({ color: ACC_BRIGHT, transparent: true, opacity: 0.92 });

  for (const b of airport.buildings || []) {
    if (b.type === "tower") {
      const tg = new THREE.Group();
      tg.position.set(b.x, 0, b.z);

      const baseGeo = new THREE.CylinderGeometry(5.6, 6.4, 5, 8);
      const base = new THREE.Mesh(baseGeo, concreteMat);
      base.position.y = 2.5;

      const shaftGeo = new THREE.CylinderGeometry(3.4, 4.8, 22, 8);
      const shaft = new THREE.Mesh(shaftGeo, concreteMat);
      shaft.position.y = 14;
      const shaftE = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeo), bldgEdge);
      shaftE.position.y = 14;

      // Exterior catwalk deck below cab
      const deckGeo = new THREE.CylinderGeometry(7.2, 5.4, 1.4, 8);
      const deck = new THREE.Mesh(deckGeo, roofMat);
      deck.position.y = 25.2;

      // Sloped glass control cab
      const cabGeo = new THREE.CylinderGeometry(6.8, 5.2, 6.8, 8);
      const cab = new THREE.Mesh(cabGeo, glassCabMat);
      cab.position.y = 29.2;
      const cabE = new THREE.LineSegments(new THREE.EdgesGeometry(cabGeo), accEdge);
      cabE.position.y = 29.2;

      const roofGeo = new THREE.CylinderGeometry(7.3, 7.1, 1.4, 8);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = 33.2;
      const roofE = new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo), bldgEdge);
      roofE.position.y = 33.2;

      const lines=[];
      const deckPoint=(i,r,y)=>[r*Math.sin(i*Math.PI/4),y,r*Math.cos(i*Math.PI/4)];
      for(let i=0;i<8;i++){
        for(const [r,y] of [[6.5,.15],[5.66,5],[7.2,25.9],[7.2,26.9],[6.9,32.6]]){
          lines.push(...deckPoint(i,r,y),...deckPoint(i+1,r,y));
        }
        lines.push(...deckPoint(i,7.2,25.9),...deckPoint(i,7.2,26.9));
        for(const j of [.25,.5,.75]){
          const glass=(r,y)=>deckPoint(i,r,y).map((x,k)=>x*(1-j)+deckPoint(i+1,r,y)[k]*j);
          lines.push(...glass(5.3,25.82),...glass(6.9,32.5));
        }
      }
      for(const x of [-4.2,3.1,4.8])lines.push(x,33.9,0,x,39+x*.6,0);
      trace(tg,lines);
      // Rotating green-and-white airport beacon + roof antennas
      beaconObj = new THREE.Group();
      beaconObj.position.y = 35.8;
      beaconObj.add(makeLight(glows.green, 1.9, 0, 0, 11.5, 0.96));
      beaconObj.add(makeLight(glows.white, -1.9, 0, 0, 11.5, 0.96));

      towerRadioWaves = makeRadioWaveRings(ACC_BRIGHT);
      towerRadioWaves.group.position.set(0, 29.4, 0);

      towerLabel = makeLabelSprite(b.label || `${airport.shortName} Tower`, { color: "#93c5fd", border: "#3b82f6", scaleW: 15, scaleH: 2.8 });
      towerLabel.position.set(0, 43.5, 0);
      towerLabel.visible = false;

      tg.add(base, shaft, shaftE, deck, cab, cabE, roof, roofE, beaconObj, towerRadioWaves.group, towerLabel);
      root.add(tg);
    } else if (b.type === "hangar" || b.type === "terminal") {
      const hg = new THREE.Group();
      hg.position.set(b.x, 0, b.z);
      hg.rotation.y = b.angle || 0;
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const mesh = new THREE.Mesh(geo, concreteMat);
      mesh.position.y = b.h / 2;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), bldgEdge);
      edges.position.y = b.h / 2;
      hg.add(mesh, edges);
      const seams=[],terminal=b.type==="terminal";
      const half=b.w*(terminal?.44:.325),front=b.d/2+.15;
      const base=b.h*(terminal?.39:.03),top=b.h*(terminal?.77:.65);
      for(let i=0;i<=(terminal?32:8);i++){
        const x=half*(2*i/(terminal?32:8)-1);
        seams.push(x,base,front,x,top,front);
      }
      for(const y of [base,(top+base)/2,top])seams.push(-half,y,front,half,y,front);
      trace(hg,seams);

      // Arched hangar roof or illuminated terminal concourse windows
      if (b.type === "hangar") {
        const archGeo = new THREE.CylinderGeometry(b.d / 2, b.d / 2, b.w, 14, 1, false, 0, Math.PI);
        archGeo.rotateZ(Math.PI / 2);
        archGeo.scale(1, 0.32, 1);
        const arch = new THREE.Mesh(archGeo, roofMat);
        arch.position.y = b.h;
        hg.add(arch);
        const ribs=[];
        const point=(x,a)=>[x,b.h+Math.sin(a)*b.d*.161,Math.cos(a)*b.d*.505];
        for(let i=0;i<=8;i++)for(let j=0;j<14;j++){
          const x=b.w*(i/8-.5);
          ribs.push(...point(x,j*Math.PI/14),...point(x,(j+1)*Math.PI/14));
        }
        trace(hg,ribs);
        // Warm illuminated hangar door bay glow
        const doorGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(b.w * 0.65, b.h * 0.62),
          new THREE.MeshBasicMaterial({ color: 0x507bb3, transparent: true, opacity: 0.26 })
        );
        doorGlow.position.set(0, b.h * 0.34, b.d / 2 + 0.1);
        hg.add(doorGlow);
        hg.add(makeLight(glows.amber, 0, b.h - 1, b.d / 2 + 1.2, 8, 0.45));
      } else {
        // Keep the apron scale and stand clearances independent of traffic routes.
        for(const [x,kind] of [[-30,"airliner"],[21,"widebody"]]){
          const parked=buildAircraftModel(THREE,kind,glows);
          for(const child of parked.root.children)if(child.isSprite)child.visible=false;
          parked.root.rotation.y=Math.PI/2;
          parked.root.position.set(x,.04,34);
          hg.add(parked.root);
          trace(hg,[x,.08,15,x,.08,53,x-3,.08,20,x+3,.08,20],accEdge);
        }
        // Illuminated regional terminal concourse glass strip
        const winStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(b.w * 0.88, b.h * 0.38),
          new THREE.MeshBasicMaterial({ color: 0x5887bd, transparent: true, opacity: 0.31 })
        );
        winStrip.position.set(0, b.h * 0.58, b.d / 2 + 0.12);
        const landside=winStrip.clone();
        landside.rotation.y=Math.PI;
        landside.position.z*=-1;
        hg.add(winStrip,landside);
        const roof=[];
        for(let i=0;i<=12;i++){
          const x=b.w*(i/12-.5);
          roof.push(x,b.h+.09,-b.d/2,x,b.h+.09,b.d/2);
        }
        for(const z of [-.4,.4])roof.push(-b.w/2,b.h+.09,z*b.d,b.w/2,b.h+.09,z*b.d);
        trace(hg,roof.concat(seams.map((v,i)=>i%3===2?-v:v)));
        const canopy=new THREE.Mesh(new THREE.BoxGeometry(b.w*.7,.32,5),roofMat);
        canopy.position.set(0,base,-front-2.4);
        hg.add(canopy);
        trace(hg,[-b.w*.35,base,-front-5,b.w*.35,base,-front-5],accEdge);
        for(const x of [-.33,-.17,0,.17,.33]){
          trace(hg,[x*b.w,0,-front-4,x*b.w,base,-front-4]);
        }
        for (const gx of [-b.w * 0.32, 0, b.w * 0.32]) {
          hg.add(makeLight(glows.white, gx, b.h - 2, b.d / 2 + 1.5, 9, 0.55));
        }
      }
      root.add(hg);
    } else if (b.type === "segcircle") {
      const sg = new THREE.Group();
      sg.position.set(b.x, 0.08, b.z);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const seg = flatRect(1.5, 3.8, INK, 0.08, 0.8);
        seg.position.set(Math.cos(a) * 11, 0.08, Math.sin(a) * 11);
        seg.rotation.z = -a;
        sg.add(seg);
      }
      root.add(sg);
    } else if (b.type === "windsock") {
      const wg = new THREE.Group();
      wg.position.set(b.x, 0, b.z);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.3, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.5 })
      );
      pole.position.y = 6;
      const pivot = new THREE.Group();
      pivot.position.y = 11.5;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.45, 6.8, 10, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6, side: THREE.DoubleSide })
      );
      cone.rotation.z = Math.PI / 2;
      cone.position.x = 3.4;
      pivot.add(cone);
      wg.add(pole, pivot);
      wg.add(makeLight(glows.amber, 0, 12.6, 0, 4.6, 0.72));
      root.add(wg);
      windsocks.push(pivot);
    }
  }

  return { root, skyGroup, beaconObj, wigwags, windsocks, towerRadioWaves, towerLabel };
}

export function createAirportScene(container, airport, weather = null) {
  const canvas = document.createElement("canvas");
  container.prepend(canvas);

  const isPhone = matchMedia("(max-width: 760px)").matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(isPhone?1.35:1.6, window.devicePixelRatio || 1));
  renderer.setClearColor(BG, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.debug.checkShaderErrors = false;

  const scene = new THREE.Scene();
  const day=weather?.lighting==="day",night=weather?.lighting==="night";
  scene.fog = new THREE.FogExp2(day?0xc2d4df:night?0x091020:HAZE, weather?.haze ? 0.00165 : 0.00042);

  // Real PBR twilight lighting so aircraft skins, wings, tower glass, and foothills have real depth!
  const hemi = new THREE.HemisphereLight(0x9dc2ff, 0x161b26, 1.25);
  if(day) {hemi.color.setHex(0xfff9ee);hemi.intensity=2.1}
  if(night) hemi.intensity=.8;
  if(!day&&!night){hemi.intensity=1.75; hemi.groundColor.setHex(0x334462)}
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xf0f6ff, 1.45);
  keyLight.position.set(-420, 560, -280);
  if(day)keyLight.intensity=2.6;
  if(night)keyLight.intensity=.65;
  if(!day&&!night) keyLight.intensity=1.55;
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x3b82f6, 0.55);
  rimLight.position.set(460, 220, 380);
  scene.add(rimLight);

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 9000);

  const glows = {
    white: makeGlowTexture("242,241,236"),
    blue: makeGlowTexture("59,130,246"),
    amber: makeGlowTexture("245,158,11"),
    red: makeGlowTexture("239,68,68"),
    green: makeGlowTexture("34,197,94"),
  };

  const env = buildAirportGeometry(airport, glows,weather?.lighting);
  scene.add(env.root);
  scene.add(env.skyGroup);

  const windBlowTo = (((weather?.windDir ?? airport.defaultWind.dir) + 180) % 360);
  env.windsocks.forEach((ws) => {
    ws.rotation.y = hdgToRotY(windBlowTo);
  });

  // Player's upgraded high-poly shaded + wireframe Cessna 172S
  const playerModel = buildAircraftModel(THREE, weather?.lowWing?"lowwing":"c172", glows, { isPlayer: true });
  const planeWrap = new THREE.Group();
  planeWrap.add(playerModel.root);

  // Warm-blue taxi/landing light beam cone ahead of nose
  const beamGeo = new THREE.ConeGeometry(4.8, 22, 12, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(12.2, 0.45, 0);
  const beamMesh = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: ACC,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  planeWrap.add(beamMesh);
  scene.add(planeWrap);

  // One soft footprint anchors the wheels without a shadow-map pass.
  const shadowTex=makeCanvasTexture(128,128,ctx=>{
    ctx.filter="blur(4px)";
    ctx.fillStyle="#000";
    ctx.fillRect(20,57,78,14);
    ctx.fillRect(61,14,17,100);
    ctx.fillRect(23,42,9,44);
  });
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(11,11),
    new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  scene.add(shadow);

  // Single glowing blue route guidance ribbon (same spline shape as flight!)
  let routeGroup = null;
  let routeDots = [];
  let routeCurve = null;

  const {buildFlightCurve,buildShapedWaypoints}=pathTools(THREE);

  function setRouteHint(nodeIds = []) {
    if (routeGroup) {
      scene.remove(routeGroup);
      for(const item of routeGroup.children){
        if(item.isMesh)item.geometry.dispose();
        item.material.dispose();
      }
      routeGroup = null;
      routeDots = [];
      routeCurve = null;
    }
    if (!nodeIds || nodeIds.length < 2) return;
    const nodes = nodeIds.map((id) => airport.nodes[id]).filter(Boolean);
    if (nodes.length < 2) return;

    const lifted = nodes.map((n) => ({
      x: n.x,
      y: n.ground ? 0.55 : Math.max(0.55, n.y || 0),
      z: n.z,
      ground:n.ground,hdg:n.hdg,onRunway:n.onRunway,lineUp:n.lineUp,via:n.via,
    }));
    const curve = buildFlightCurve(buildShapedWaypoints(lifted[0],lifted.slice(1)));
    if (!curve) return;

    routeGroup = new THREE.Group();
    routeCurve = curve;
    const isAir = nodes.some((n) => !n.ground);
    const segs = Math.min(160, Math.max(48, Math.round(curve.getLength() / 6)));
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs, .14, 5, false),
      new THREE.MeshBasicMaterial({ color: ACC_BRIGHT, transparent: true, opacity: 0.58, depthWrite: false })
    );
    routeGroup.add(tube);

    const orbCount = isAir ? 6 : 5;
    for (let i = 0; i < orbCount; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glows.blue, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const sz = isAir ? 2.7 : 2.2;
      sp.scale.set(sz, sz, 1);
      routeGroup.add(sp);
      routeDots.push({ sp, offset: i / orbCount });
    }
    scene.add(routeGroup);
  }

  // High-Poly Choreographed AI Traffic Aircraft!
  // Each traffic aircraft sits truthfully at its assigned airport node (never drifting randomly)
  // AND can smoothly fly approaches, flare, touch down, roll out, and exit runways on cue!
  const aiTraffic = [];

  function resolveNodeOrPose(item) {
    if (item.nodeId && airport.nodes[item.nodeId]) {
      const n = airport.nodes[item.nodeId];
      return { x: n.x, y: n.y || 0, z: n.z, hdg: n.hdg, ground: Boolean(n.ground) };
    }
    return {
      x: item.x || 0,
      y: item.y || 0,
      z: item.z || 0,
      hdg: item.hdg || 0,
      ground: (item.y || 0) < 0.7,
    };
  }

  function applyAircraftTransform(obj, st) {
    obj.position.set(st.x, st.y, st.z);
    // Aviation Tait-Bryan order: Y (heading yaw) -> Z (local pitch) -> X (local roll)
    obj.rotation.order = "YZX";
    obj.rotation.y = hdgToRotY(st.hdg);
    obj.rotation.z = st.pitch * D2R;
    obj.rotation.x = st.bank * D2R;
  }

  function setTraffic(list = []) {
    while (aiTraffic.length) removeTraffic(aiTraffic.at(-1).id);
    for (const t of list) addTraffic(t);
  }

  function removeTraffic(id) {
    const i = aiTraffic.findIndex((a) => a.id === id);
    if (i < 0) return;
    const [old] = aiTraffic.splice(i, 1);
    if (speakerFocus && speakerFocus.traffic === old) clearSpeakerFocus();
    scene.remove(old.wrap);
    // Sprites share geometry and the glow atlas lives for the whole scene.
    old.labelSprite?.material.map?.dispose();
    const resources=new Set();
    old.wrap.traverse(obj=>{
      if (!obj.isSprite && obj.geometry) resources.add(obj.geometry);
      if (obj.material) resources.add(obj.material);
    });
    for (const resource of resources) resource.dispose();
  }

  // Adds one aircraft (keeps the others). Used for mission traffic and for pilots heard on frequency.
  function addTraffic(t) {
    {
      if (t.id) removeTraffic(t.id);
      const pose = resolveNodeOrPose(t);
      const kind = /express|horizon|airbus|boeing/i.test(t.label) ? "airliner"
        : /mooney/i.test(t.label) ? "mooney" : t.model || inferModelKind(t.label);
      const transport=kind==="airliner" || kind==="widebody" || kind==="jet";
      const model = buildAircraftModel(THREE, kind, glows, { isPlayer: false, accentHex: t.accentHex });
      const wrap = new THREE.Group();
      wrap.add(model.root);

      const labelSprite = t.label
        ? makeLabelSprite(t.label, {
            color: transport ? "#e0f2fe" : "#fde047",
            border: transport ? "#38bdf8" : "#f59e0b",
            scaleW: 11.5,
            scaleH: 2.2,
          })
        : null;
      if (labelSprite) {
        labelSprite.position.set(0, transport ? 10.5 : 5.4, 0);
        wrap.add(labelSprite);
      }

      const radioWaves = makeRadioWaveRings(transport ? 0x38bdf8 : AMBER);
      radioWaves.group.position.set(0, 1.8, 0);
      wrap.add(radioWaves.group);

      const st = {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        hdg: pose.hdg,
        pitch: 0,
        bank: 0,
        onGround: pose.ground,
        propAngle: Math.random() * 6,
      };
      applyAircraftTransform(wrap, st);
      scene.add(wrap);

      aiTraffic.push({
        id: t.id || t.label || `t-${aiTraffic.length}`,
        role: t.role || null,
        label: t.label || "",
        kind,
        model,
        wrap,
        labelSprite,
        radioWaves,
        state: st,
        anim: null,
        visible: true,
      });
      if (Array.isArray(t.path) && t.path.length) {
        animateTraffic([{ id: t.id, path: t.path, durationMs: t.durationMs || null }]);
      }
    }
  }

  function animateTraffic(moves = [], { onDone = null } = {}) {
    const valid = (moves || []).filter((m) => m && m.id && Array.isArray(m.path) && m.path.length);
    if (!valid.length) {
      if (onDone) onDone();
      return;
    }

    let remaining = 0;
    const doneOne = () => {
      remaining--;
      if (remaining <= 0 && onDone) onDone();
    };

    for (const mv of valid) {
      const tr = aiTraffic.find((a) => a.id === mv.id);
      if (!tr) continue;
      const targetNodes = mv.path.map((id) => (typeof id === "string" ? airport.nodes[id] : id)).filter(Boolean);
      if (!targetNodes.length) continue;

      const startWp = {
        x: tr.state.x,
        y: tr.state.y,
        z: tr.state.z,
        hdg: tr.state.hdg,
        ground: tr.state.onGround,
      };
      const shaped = buildShapedWaypoints(startWp, targetNodes);
      const curve = buildFlightCurve(shaped);
      if (!curve) {
        const last = targetNodes[targetNodes.length - 1];
        tr.state.x = last.x;
        tr.state.y = last.y || 0;
        tr.state.z = last.z;
        tr.state.hdg = last.hdg;
        tr.state.onGround = Boolean(last.ground);
        applyAircraftTransform(tr.wrap, tr.state);
        continue;
      }

      const len = curve.getLength();
      const startsGround = Boolean(startWp.ground);
      const endsGround = Boolean(targetNodes[targetNodes.length - 1].ground);
      const isTakeoff = startsGround && !endsGround;
      const isLanding = !startsGround && endsGround;
      const dur = mv.durationMs || clamp(len * (startsGround && endsGround ? 20 : 10.5), 3800, 7400);

      remaining++;
      tr.anim = {
        curve,
        lastNode: targetNodes[targetNodes.length - 1],
        isTakeoff,
        isLanding,
        isPureGround:startsGround && endsGround,
        len,
        t0: performance.now(),
        ...paceFlight(curve,dur,startsGround && endsGround),
        removeOnDone: Boolean(mv.removeOnDone),
        onDone: doneOne,
      };
    }

    if (remaining === 0 && onDone) onDone();
  }

  function finishTrafficAnim(tr,skip=false) {
    if (!tr.anim) return;
    const anim = tr.anim;
    const last = anim.lastNode;
    tr.state.x = last.x;
    tr.state.y = last.y || 0;
    tr.state.z = last.z;
    if(skip) tr.state.hdg=arrivalHeading(anim);
    // Bank and pitch settle over the next frames.
    tr.state.onGround = Boolean(last.ground);
    tr.anim = null;
    if (anim.removeOnDone) {
      tr.visible = false;
      tr.wrap.visible = false;
    }
    applyAircraftTransform(tr.wrap, tr.state);
    if (anim.onDone) anim.onDone();
  }

  function getTrafficPositions() {
    return aiTraffic
      .filter((t) => t.visible)
      .map((t) => ({
        id: t.id,
        role: t.role,
        label: t.label,
        kind: t.kind,
        x: t.state.x,
        y: t.state.y,
        z: t.state.z,
        hdg: t.state.hdg,
      }));
  }

  // Radio handoffs start at the current pose even when interrupted.
  let speakerFocus = null; // { type: "tower"|"traffic", traffic?, pos: Vector3, label: string }
  let onSpeakerFocusChange = null;
  const camPos = new THREE.Vector3(0, 22, 40);
  const camLook = new THREE.Vector3(0, 2, 0);
  let camSnapped = false;
  let followYaw=0;
  let camDolly = null;

  function startCameraDolly(dur = 1350, lift = 22) {
    if (!camSnapped) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {camSnapped=false;camDolly=null;return;}
    camDolly = {
      fromPos: camPos.clone(),
      from: new THREE.Spherical().setFromVector3(camLook.clone().sub(camPos)),
      elapsed: 0,
      fromFov:camera.fov,
      dur,
      lift,
    };
  }

  function setSpeakerFocusListener(fn) {
    onSpeakerFocusChange = fn;
  }

  function focusSpeaker(info) {
    if (!info || reduceMotion.matches) {
      clearSpeakerFocus();
      return null;
    }
    const role = (info.role || "").toLowerCase();

    if (env.towerRadioWaves) env.towerRadioWaves.group.visible = false;
    if (env.towerLabel) env.towerLabel.visible = false;
    for (const t of aiTraffic) t.radioWaves.group.visible = false;

    const matchedTraffic = aiTraffic.find((t) => t.visible && matchesTrafficSpeaker(t, info))
      || (!info.trafficId && role && aiTraffic.find(t=>t.visible && t.role?.toLowerCase()===role));
    if (matchedTraffic) {
      matchedTraffic.radioWaves.group.visible = true;
      const sameTarget = speakerFocus && speakerFocus.type === "traffic" && speakerFocus.traffic === matchedTraffic;
      speakerFocus = {
        type: "traffic",
        traffic: matchedTraffic,
        label: matchedTraffic.label || info.speaker,
      };
      if (!sameTarget) startCameraDolly(1200, 10);
      if (onSpeakerFocusChange) onSpeakerFocusChange(speakerFocus);
      return speakerFocus;
    }

    if ((role === "tower" || role === "ground") && airport.towerPos && state.onGround) {
      if (env.towerRadioWaves) env.towerRadioWaves.group.visible = true;
      if (env.towerLabel) env.towerLabel.visible = true;
      const sameTarget = speakerFocus && speakerFocus.type === "tower";
      speakerFocus = {
        type: "tower",
        pos: new THREE.Vector3(airport.towerPos.x, airport.towerPos.y, airport.towerPos.z),
        label: info.speaker || `${airport.shortName} Tower`,
      };
      if (!sameTarget) startCameraDolly(1400, 26);
      if (onSpeakerFocusChange) onSpeakerFocusChange(speakerFocus);
      return speakerFocus;
    }

    if (speakerFocus) clearSpeakerFocus();
    return null;
  }

  function clearSpeakerFocus() {
    if (env.towerRadioWaves) env.towerRadioWaves.group.visible = false;
    if (env.towerLabel) env.towerLabel.visible = false;
    for (const t of aiTraffic) t.radioWaves.group.visible = false;
    if (speakerFocus) {
      speakerFocus = null;
      startCameraDolly(1100, 6);
      if (onSpeakerFocusChange) onSpeakerFocusChange(null);
    }
  }

  const state = {
    x: 0, y: 0, z: 0,
    hdg: 0,
    pitch: 0,
    bank: 0,
    propAngle: 0,
    wheelDist: 0,
    steer: 0,
    moving: false,
    onGround: true,
    incursionFlash: 0,
    animProgress: 0,
  };

  let activeAnim = null;

  function placeAtNode(nodeId) {
    const n = airport.nodes[nodeId];
    if (!n) return;
    activeAnim = null;
    state.x = n.x;
    state.y = n.y || 0;
    state.z = n.z;
    state.hdg = n.hdg;
    state.pitch = 0;
    state.bank = 0;
    state.steer = 0;
    state.moving = false;
    state.animProgress = 0;
    state.onGround = Boolean(n.ground);
    state.departing = Boolean(n.ground) || /^(go_around|upwind|dep_|cross)/.test(nodeId);
    beamMesh.visible = state.onGround;
    camSnapped = false;
    camDolly = null;
    applyAircraftTransform(planeWrap, state);
  }

  function animateToNodes(nodeIds, { durationMs = null, onDone = null } = {}) {
    const targetNodes = nodeIds.map((id) => airport.nodes[id]).filter(Boolean);
    if (!targetNodes.length) {
      if (onDone) onDone();
      return;
    }

    const startWp = { x: state.x, y: state.y, z: state.z, hdg: state.hdg, ground: state.onGround };
    const shapedWps = buildShapedWaypoints(startWp, targetNodes);
    const curve = buildFlightCurve(shapedWps);
    if (!curve) {
      placeAtNode(nodeIds[nodeIds.length - 1]);
      if (onDone) onDone();
      return;
    }

    const len = curve.getLength();
    const startsOnGround = Boolean(startWp.ground);
    const endsOnGround = Boolean(targetNodes[targetNodes.length - 1].ground);
    const isTakeoff = startsOnGround && !endsOnGround;
    const isLanding = !startsOnGround && endsOnGround;
    const isTouchAndGo = !startsOnGround && !endsOnGround && targetNodes.some((n) => n.ground && n.onRunway);
    const isPureGround = startsOnGround && endsOnGround;

    let computedDur;
    if (isPureGround) computedDur = clamp(len * 22, 3400, 7000);
    else if (isTouchAndGo) computedDur = clamp(len * 10.5, 6800, 9600);
    else if (isTakeoff) computedDur = clamp(len * 11, 5200, 8000);
    else if (isLanding) computedDur = clamp(len * 12, 5400, 8200);
    else computedDur = clamp(len * 9.5, 4200, 7400);

    clearSpeakerFocus();
    state.moving = true;
    state.animProgress = 0;
    activeAnim = {
      curve,
      len,
      lastNode: targetNodes[targetNodes.length - 1],
      isTakeoff,
      isLanding,
      isTouchAndGo,
      isPureGround,
      t0: performance.now(),
      ...paceFlight(curve,Math.max(durationMs||0,computedDur),isPureGround),
      onDone,
    };
  }

  // Heading at the end of a path: the path's own direction there (so skipping an animation never
  // leaves the nose pointing somewhere stale), or the node's published heading when the two agree.
  function arrivalHeading(anim) {
    const last = anim.lastNode;
    anim.curve.getTangentAt(1, tmpTan);
    const tanHdg = vecToHdg(tmpTan.x, tmpTan.z, last.hdg ?? 0);
    if (last.hdg != null && Math.abs(angleDiffDeg(tanHdg, last.hdg)) < 35) return last.hdg;
    return tanHdg;
  }

  function finishActiveAnim(skip=false) {
    if (!activeAnim) return;
    const done = activeAnim.onDone;
    const last = activeAnim.lastNode;
    state.x = last.x;
    state.y = last.y || 0;
    state.z = last.z;
    if(skip) {
      state.hdg=arrivalHeading(activeAnim);
      state.pitch=state.bank=0;
    }
    state.moving = false;
    state.animProgress = 1;
    state.onGround = Boolean(last.ground);
    beamMesh.visible = state.onGround;
    activeAnim = null;
    applyAircraftTransform(planeWrap, state);
    if (done) done();
  }

  function skipAnimation() {
    if (activeAnim) finishActiveAnim(true);
    for (const tr of aiTraffic) {
      if (tr.anim) finishTrafficAnim(tr,true);
    }
  }

  function flashIncursion() {
    state.incursionFlash = 1.0;
  }

  function resize() {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const onCanvasPointerDown=()=>{if(speakerFocus)clearSpeakerFocus()};
  canvas.addEventListener("pointerdown",onCanvasPointerDown);
  let rafId = null;
  let lastT = performance.now();
  let lastFrameT = 0;
  const reduceMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
  const viewAngles=new THREE.Spherical();
  let destroyed = false;
  // The prop spins and the strobes flash the whole time a mission is on screen, so the scene
  // rests at 30 fps and can reach 60 in motion. It drops to zero frames when paused (debrief,
  // menus), when the tab is hidden, or when the 3D view is scrolled off screen.
  let paused = false;
  let onScreen = true;

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpTanAhead = new THREE.Vector3();
  const targetCamPos = new THREE.Vector3();
  const targetCamLook = new THREE.Vector3();

  function animateWaveRings(waveObj, tSec, baseScale) {
    if (!waveObj || !waveObj.group.visible) return;
    for (const r of waveObj.rings) {
      const cyc = (tSec * 0.72 + r.phase) % 1;
      const sc = baseScale * (0.65 + cyc * 2.2);
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = (1 - cyc) * 0.32;
    }
  }

  function advanceSplineEntity(st, anim, now, dt) {
    // A background tab or stalled renderer must not teleport an aircraft.
    const elapsed=clamp(now-anim.t0,0,dt*1000);
    anim.t0=now;
    anim.elapsed=(anim.elapsed||0)+elapsed;
    const uRaw=clamp(anim.elapsed/anim.dur,0,1);
    const s=anim.distance(uRaw);
    anim.curve.getPointAt(s,tmpPos);
    // A short chord filters local spline noise. Preview the turn in time,
    // so the bank starts before the nose turns and rolls out on the tangent.
    const span=Math.min(.04,(tmpPos.y<1?2:6)/anim.len);
    anim.curve.getPointAt(Math.min(1,s+span),tmpTan);
    anim.curve.getPointAt(Math.max(0,s-span),tmpTanAhead);
    tmpTan.sub(tmpTanAhead).normalize();
    // Sample both sides of the turn. A small lead compensates for roll
    // inertia without rolling level halfway through a long constant turn.
    anim.curve.getTangentAt(anim.distance(uRaw-95/anim.dur),tmpTanAhead);
    const recentHdg=vecToHdg(tmpTanAhead.x,tmpTanAhead.z,st.hdg);
    anim.curve.getTangentAt(anim.distance(uRaw+305/anim.dur),tmpTanAhead);

    const moved = Math.hypot(tmpPos.x - st.x, tmpPos.z - st.z);
    if (st.wheelDist != null) st.wheelDist += moved * 2.4;

    const tanHdg = vecToHdg(tmpTan.x, tmpTan.z, st.hdg);
    const aheadHdg = vecToHdg(tmpTanAhead.x, tmpTanAhead.z, tanHdg);
    const turnDelta = angleDiffDeg(recentHdg, aheadHdg);

    const end=anim.lastNode.hdg??tanHdg;
    const blend=smootherstep((uRaw-.80)/.2)*(1-smootherstep((Math.abs(angleDiffDeg(tanHdg,end))-12)/18));
    const desired=lerpAngleDeg(tanHdg,end,blend);
    const hdgDiff=angleDiffDeg(st.hdg,desired);
    const ground=tmpPos.y<.08;
    const rate=(ground?98:68)*dt;
    st.hdg=(st.hdg+clamp(hdgDiff*(1-Math.exp(-13*dt)),-rate,rate)+360)%360;
    if(st.steer!=null)st.steer+=(clamp(-turnDelta*.012,-.28,.28)-st.steer)*(1-Math.exp(-6*dt));
    st.onGround=ground;

    const slope=Math.atan2(tmpTan.y,Math.hypot(tmpTan.x,tmpTan.z))/D2R;
    const level=1-smootherstep((uRaw-.86)/.14);
    let pitch=clamp(slope*.7,-7,10);
    if((anim.isLanding||anim.isTouchAndGo)&&slope<0){
      const flare=1-smootherstep((tmpPos.y-1)/6);
      pitch+=(4.5-pitch)*flare;
    }
    if((anim.isTakeoff||anim.isTouchAndGo)&&tmpTanAhead.y>0){
      pitch=Math.max(pitch,8*smootherstep(tmpTanAhead.y/.12));
    }
    const bank=computeBankDeg(turnDelta,25)*level*smootherstep(tmpPos.y/9);
    if (ground || slope>1) st.departing=true;
    else if (slope<-.5 || st.y>42) st.departing=false;
    const attitude=1-Math.exp(-5.2*dt);
    st.pitch+=clamp((pitch*level-st.pitch)*attitude,-17*dt,17*dt);
    st.bank+=clamp((bank-st.bank)*attitude,-36*dt,36*dt);

    st.x = tmpPos.x;
    st.y = Math.max(0, tmpPos.y);
    st.z = tmpPos.z;
    return uRaw;
  }

  // Airport name tag that stays readable from far out (inbound views), hidden up close.
  const aptTag = makeLabelSprite(`${airport.name.toUpperCase()} · ${airport.id}`, { color: "#f2f1ec", border: "#3b82f6", scaleW: 22, scaleH: 3.2 });
  const aptCenter = airport.center || { x: 0, z: 0 };
  aptTag.position.set(aptCenter.x, 40, aptCenter.z);
  aptTag.visible = false;
  aptTag.material.opacity=0;
  scene.add(aptTag);

  function flaps(st,dt) {
    const setting=st.departing || st.onGround ? 0 : .35*(1-smootherstep((st.y-22)/20));
    return (st.flap||0)+(setting-(st.flap||0))*(1-Math.exp(-2.6*dt));
  }

  function step(now) {
    rafId = null;
    if (destroyed || document.hidden || paused || !onScreen) return;
    const moving=activeAnim || camDolly || aiTraffic.some(t=>t.anim);
    const interval=1000/(moving&&!reduceMotion.matches?60:30);
    if (now - lastFrameT < interval-1) {
      rafId = requestAnimationFrame(step);
      return;
    }
    lastFrameT = now - clamp(now-lastFrameT-interval,0,interval*.45);
    if (typeof window !== "undefined") window.__rdFrames = (window.__rdFrames || 0) + 1;

    const dt = clamp((now-lastT)/1000,0,.065);
    lastT = now;
    const tSec = now / 1000;

    // Propeller spin & lights
    const propSpeed = state.onGround ? (state.moving ? 26 : 14) : 38;
    state.rpmSpeed=(state.rpmSpeed??propSpeed)+(propSpeed-(state.rpmSpeed??propSpeed))*(1-Math.exp(-4*dt));
    state.propAngle += dt * state.rpmSpeed;

    if (env.beaconObj) env.beaconObj.rotation.y += dt * 1.5;

    const wigPhase = Math.floor(now / 480) % 2 === 0;
    for (const w of env.wigwags) {
      w.a.visible = wigPhase;
      w.b.visible = !wigPhase;
    }

    const wsRipple = Math.sin(now * 0.005) * 0.07;
    for (const ws of env.windsocks) ws.rotation.z = wsRipple;

    const beaconOp = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(tSec * 4.4)), 4);
    const strobeCycle = tSec % 1.35;
    const strobeOn = (strobeCycle < 0.07) || (strobeCycle > 0.14 && strobeCycle < 0.21);
    playerModel.lights.beacon.material.opacity = beaconOp;
    playerModel.lights.strobeL.visible = strobeOn;
    playerModel.lights.strobeR.visible = strobeOn;

    if (routeCurve && routeDots.length) {
      const baseU = (tSec * 0.16) % 1;
      for (const d of routeDots) {
        const u = (baseU + d.offset) % 1;
        routeCurve.getPointAt(u, d.sp.position);
        d.sp.position.y += 0.65;
      }
    }

    // Update choreographed AI traffic aircraft (smooth spline flights + spinning props + FAA lights!)
    for (let i = 0; i < aiTraffic.length; i++) {
      const tr = aiTraffic[i];
      if (!tr.visible) continue;
      // Callsign tags grow with distance so traffic 2-3 miles out is still readable.
      if (tr.labelSprite) {
        const d = camPos.distanceTo(tr.wrap.position);
        const k = clamp(d / 95, 0.7, 9);
        tr.labelSprite.scale.set(11.5 * k, 2.2 * k, 1);
        tr.labelSprite.position.y = (tr.model.span>10 ? 10.5 : 5.4) + (k - 1) * 1.4;
        // While it's talking, the on-screen card names it, so the 3D tag steps aside.
        tr.labelSprite.visible = d<600 && !(speakerFocus && speakerFocus.traffic === tr);
      }
      tr.state.propAngle += dt * (tr.state.onGround ? 18 : 36);
      if (tr.anim) {
        const u = advanceSplineEntity(tr.state, tr.anim, now, dt);
        applyAircraftTransform(tr.wrap, tr.state);
        if (u >= 1) finishTrafficAnim(tr);
      }
      else if(tr.state.bank || tr.state.pitch) {
        tr.state.pitch*=Math.exp(-4*dt);
        tr.state.bank*=Math.exp(-4*dt);
        applyAircraftTransform(tr.wrap,tr.state);
      }
      tr.state.flap=flaps(tr.state,dt);
      tr.model.pose({gearDown:tr.state.y<45,prop:tr.state.propAngle,flap:tr.state.flap,ail:clamp(tr.state.bank*.018,-.35,.35),elev:tr.state.pitch*.024});
      if (tr.model.lights) {
        tr.model.lights.beacon.material.opacity = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(tSec * 4.2 + i * 1.1)), 4);
        const sc = (tSec + i * 0.37) % 1.35;
        const son = (sc < 0.07) || (sc > 0.14 && sc < 0.21);
        tr.model.lights.strobeL.visible = son;
        tr.model.lights.strobeR.visible = son;
      }
      animateWaveRings(tr.radioWaves, tSec, tr.model.span*1.12);
    }
    animateWaveRings(env.towerRadioWaves, tSec, 15);

    const prevX=state.x,prevY=state.y,prevZ=state.z;
    // Update player ownship spline flight/taxi
    if (activeAnim) {
      const uRaw = advanceSplineEntity(state, activeAnim, now, dt);
      state.animProgress = uRaw;
      beamMesh.visible = state.onGround;
      if (uRaw >= 1) finishActiveAnim();
    } else {
      const relax = 1 - Math.exp(-6 * dt);
      state.steer *= (1 - relax);
      state.pitch *= (1 - relax);
      state.bank *= (1 - relax);
    }

    applyAircraftTransform(planeWrap, state);
    shadow.visible=state.y<10;
    if(shadow.visible){
      shadow.position.set(state.x,.135,state.z);
      shadow.rotation.z=hdgToRotY(state.hdg);
      shadow.material.opacity=.62*(1-smootherstep(state.y/10));
    }
    state.flap=flaps(state,dt);
    beamMesh.material.opacity=.024*(1-smootherstep(state.y/9));
    beamMesh.visible=state.y<9;
    playerModel.pose({
      prop: state.propAngle,
      wheel: state.wheelDist,
      wheelN: state.wheelDist,
      steer: state.steer,
      rud: state.steer * 0.8,
      flap:state.flap,
      ail: clamp(state.bank * 0.018, -0.35, 0.35),
      elev: clamp(state.pitch * 0.024, -0.25, 0.25),
    });

    // Compute live target camera position & look-at
    const center = airport.center || { x: 0, z: 0 };

    if (speakerFocus) {
      if (speakerFocus.type === "tower") {
        const tp = speakerFocus.pos;
        const toOwn = new THREE.Vector3(state.x - tp.x, 0, state.z - tp.z);
        if (toOwn.lengthSq() < 1) toOwn.set(0, 0, 1);
        toOwn.normalize();
        const side = new THREE.Vector3(-toOwn.z, 0, toOwn.x);
        targetCamPos.set(
          tp.x + toOwn.x * 52 + side.x * 18,
          tp.y + 16,
          tp.z + toOwn.z * 52 + side.z * 18
        );
        targetCamLook.set(tp.x, tp.y + 1, tp.z);
      } else if (speakerFocus.type === "traffic" && speakerFocus.traffic) {
        const ts = speakerFocus.traffic.state;
        // Broadside three-quarter view, scaled to the span of the speaker.
        const framing=speakerFocus.traffic.model.span/8.7;
        const axis=hdgToVec(ts.hdg-53);
        const radius=framing*Math.max(17,16/camera.aspect);
        targetCamPos.set(ts.x-axis.x*radius,ts.y+1.1*framing+radius*.29,ts.z-axis.z*radius);
        targetCamLook.set(ts.x,ts.y+1.1*framing,ts.z).addScaledVector(hdgToVec(ts.hdg),radius*.07);
      }
    } else {
      const dir=hdgToVec(state.hdg);
      // Bias the orbit toward the touchdown zone. The airport center can
      // be well out of frame across the parallel runway on a base leg.
      const rwy=airport.runways[0];
      const tx=rwy.x2+.18*(rwy.x1-rwy.x2)-state.x;
      const tz=rwy.z2+.18*(rwy.z1-rwy.z2)-state.z;
      const distance=Math.max(1,Math.hypot(tx,tz));
      const across=(-dir.z*tx+dir.x*tz)/distance;
      const facing=(dir.x*tx+dir.z*tz)/distance;
      const climb=smootherstep(state.y/32);
      // Keep the field inside the frame on downwind. Roll back behind
      // the tail as the aircraft aligns with the runway on final.
      const pattern=climb*(1-smootherstep((Math.hypot(state.x-center.x,state.z-center.z)-505)/275));
      const angle=Math.atan2(across,facing)/D2R;
      // Unwind before the opposite bearing to avoid a left/right flip.
      // Keep looking ahead on climb-out when the field falls behind.
      const along=(dir.x*(rwy.x1-rwy.x2)+dir.z*(rwy.z1-rwy.z2))/Math.hypot(rwy.x1-rwy.x2,rwy.z1-rwy.z2);
      const outbound=smootherstep((along-.2)/.75)*smootherstep(-facing*2);
      const wrap=1-smootherstep((Math.abs(angle)-137)/43);
      const orbit=angle*pattern*.94*wrap*(1-.9*outbound);
      const taxiView=activeAnim?.isTouchAndGo ? 0 : activeAnim?.isLanding ? smootherstep((state.animProgress-.77)/.23) : 1;
      const lateral=18*taxiView*(1-climb)*(1-smootherstep(Math.abs(state.steer)*6))*(1-smootherstep((state.y+state.animProgress*(activeAnim?.isTakeoff?12:0))/5));
      const offset=orbit+lateral+clamp(state.bank*.25,-6,6);
      const desiredYaw=state.hdg+offset;
      const yawStep=(state.onGround?95:62)*dt;
      // Bound the orbit as well as the airframe. At a runway overflight
      // the bearing can change by 180 degrees in just a handful of frames.
      followYaw=camSnapped && !camDolly
        ? (followYaw+clamp(angleDiffDeg(followYaw,desiredYaw),-yawStep,yawStep)+360)%360
        : desiredYaw;
      const axis=hdgToVec(followYaw);
      const back=Math.max(18.8+5*climb,16/Math.max(.45,camera.aspect));
      const tilt=.33+.27*pattern*Math.abs(across)+.05*climb;
      const lead=back*(.55-.18*pattern);
      targetCamPos.set(state.x-axis.x*back,state.y+1.2+back*tilt,state.z-axis.z*back);
      targetCamLook.set(state.x+axis.x*lead,state.y+1.1-lead*(tilt-.21-.13*pattern*Math.abs(across)),state.z+axis.z*lead);
    }

    const targetFov=43;
    let fov=targetFov;
    if (!camSnapped) {
      camPos.copy(targetCamPos);
      camLook.copy(targetCamLook);
      camSnapped = true;
    } else if (camDolly) {
      const move=camDolly;
      move.elapsed+=dt*1000;
      const end=viewAngles.setFromVector3(tmpPos.subVectors(targetCamLook,targetCamPos));
      if(move.yaw==null){
        move.yaw=move.from.theta;
        const range=move.fromPos.distanceTo(targetCamPos);
        move.dur+=Math.min(900,range*1.25);
        move.lift=Math.max(move.lift,Math.min(105,range*.16));
      }
      // Interpolating two opposing look vectors can pass through zero
      // and flip the horizon. Unwrap yaw and pitch around the camera instead.
      move.yaw+=angleDiffDeg(move.yaw/D2R,end.theta/D2R)*D2R;
      const u=clamp(move.elapsed/move.dur,0,1),e=smootherstep(u);
      const arc=16*e*e*(1-e)*(1-e);
      camPos.lerpVectors(move.fromPos,targetCamPos,e);
      camPos.y+=arc*move.lift;
      camLook.setFromSphericalCoords(
        THREE.MathUtils.lerp(move.from.radius,end.radius,e),
        THREE.MathUtils.lerp(move.from.phi,end.phi,e)+arc*.30,
        THREE.MathUtils.lerp(move.from.theta,move.yaw,e)
      ).add(camPos);
      fov=THREE.MathUtils.lerp(move.fromFov,targetFov,e);
      if(u>=1)camDolly=null;
    } else {
      // Keep translation locked to a moving subject. Smooth only the rig.
      if (!speakerFocus) {
        const shift=tmpPos.set(state.x-prevX,state.y-prevY,state.z-prevZ);
        camPos.add(shift);
        camLook.add(shift);
      }
      const k=1-Math.exp(-4.3*dt);
      camPos.lerp(targetCamPos,k);
      camLook.lerp(targetCamLook,k);
      fov=camera.fov+(targetFov-camera.fov)*k;
    }
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    env.skyGroup.position.copy(camPos);

    if (state.incursionFlash > 0) {
      state.incursionFlash = Math.max(0, state.incursionFlash - dt * 1.4);
      const r = Math.round(10 + state.incursionFlash * 48);
      renderer.setClearColor((r << 16) | (11 << 8) | 14, 1);
    } else {
      renderer.setClearColor(BG, 1);
    }

    {
      const d = Math.hypot(camera.position.x - aptCenter.x, camera.position.z - aptCenter.z);
      const showLabel=!speakerFocus?smootherstep((d-570)/170):0;
      aptTag.material.opacity+= (showLabel-aptTag.material.opacity)*(1-Math.exp(-6*dt));
      aptTag.visible=aptTag.material.opacity>.01;
      if (aptTag.visible) {
        const k = clamp(d / 165, 1, 12) * (isPhone ? 1.45 : 1.15);
        aptTag.scale.set(22 * k, 3.2 * k, 1);
        aptTag.position.y = 30 + d * 0.05;
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(step);
  }

  function kick() {
    if (!destroyed && !rafId && !document.hidden && !paused && onScreen) {
      lastT = performance.now();
      rafId = requestAnimationFrame(step);
    }
  }

  const onVis = () => { if (!document.hidden) kick(); };
  document.addEventListener("visibilitychange", onVis);
  let io = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver((entries) => {
      onScreen = entries.some((e) => e.isIntersecting);
      if (onScreen) kick();
    });
    io.observe(container);
  }
  kick();

  return {
    placeAtNode,
    animateToNodes,
    skipAnimation,
    setRouteHint,
    setTraffic,
    animateTraffic,
    getTrafficPositions,
    addTraffic,
    removeTraffic,
    focusSpeaker,
    clearSpeakerFocus,
    setSpeakerFocusListener,
    getSpeakerFocus: () => speakerFocus,
    flashIncursion,
    getState: () => ({ ...state }),
    setPaused(p) {
      paused = !!p;
      if (paused && rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (!paused) kick();
    },
    isAnimating: () => !!rafId,
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      if (io) io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onCanvasPointerDown);
      const materials=new Set(),geometries=new Set(),textures=new Set();
      scene.traverse(o=>{
        if(o.geometry) geometries.add(o.geometry);
        if(o.material) for(const m of [].concat(o.material)) materials.add(m);
      });
      for(const m of materials) {
        for(const t of Object.values(m)) if(t?.isTexture) textures.add(t);
        m.dispose();
      }
      for(const t of textures)t.dispose();
      for(const g of geometries)g.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
