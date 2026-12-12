import {pavement, LEAD_RADIUS} from "./pavement.js?v=23ba438014";
import {populateValley} from "./valley.js?v=23ba438014";
// 3D Airport + Multi-Aircraft Flight Engine for Squawk School Radio Trainer (v5 Graphics Overhaul).
// - Real Three.js PBR lighting (twilight hemisphere + dusk directional key + cool rim) + 3D foothills terrain.
// - High-polygon shaded + wireframe aircraft models (C172S Skyhawk, V-Tail Bonanza, Cherokee/Mooney, Yellow Cub, Business/Regional Jet).
// - Mathematically verified coordinated bank direction (YZX Tait-Bryan: right turn -> right wing down, left turn -> left wing down).
// - Choreographed real-time traffic animation: traffic planes actually fly approaches, flare, roll out, and exit runways onto taxiways!
// - Silky 1.3s smootherstep cinematic camera dolly transitions between your aircraft, speaking traffic, and the Control Tower.

import * as THREE from "three";
import { buildAircraftModel } from "./aircraft-models.js?v=23ba438014";

const BG = 0x0a0b0e;
// Dusk palette (Squawk School Dark Ink). Fog colour = the horizon haze so the ground, the
// mountains and the sky meet without a visible edge.
const HAZE = 0x141c2a;
const SKY_TOP = "#05070b";
const SKY_MID = "#0a1019";
const SKY_HORIZON = "#26375a";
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
    g.addColorStop(0, "rgba(255,255,255,1)");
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
    const geo = new THREE.RingGeometry(0.86, 1.0, 48);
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
  if (info.trafficId && traffic.id && info.trafficId === traffic.id) return true;
  if (traffic.role && role && traffic.role.toLowerCase() === role) return true;
  const spk = (info.speaker || "").toLowerCase();
  const rawLabel = (traffic.label || "").toLowerCase();
  if (!rawLabel) return false;
  const tokens = rawLabel
    .replace(/·/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !["final", "downwind", "straight", "rwy", "base", "ctaf", "traffic"].includes(tok));
  return tokens.some((tok) => spk.includes(tok));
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
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide })
    );
    mesh.renderOrder = -2;
    g.add(mesh);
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
    sp.scale.set(size, size, 1);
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

  const grid = new THREE.GridHelper(2400, 96, 0x2a3242, 0x1a2030);
  grid.position.y = -0.1;
  grid.material.transparent = true;
  grid.material.opacity = day ? .045 : .44;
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
    const mat=batch==="asphalt"?new THREE.MeshStandardMaterial({color:0x181c26,roughness:.92,side:THREE.DoubleSide}):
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
        new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.92 })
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
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88, metalness: 0.05 })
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
    for (let z = -len / 2 + 50; z < len / 2 - 46; z += 18) {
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
      { label: rwy.ends[0], zSign: -1, flip: false },
      { label: rwy.ends[1], zSign: 1, flip: true },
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
          const px = w / 2 + 5.5 + p * 3.1;
          const tex = p < 2 ? glows.white : glows.red;
          rGroup.add(makeLight(tex, px, 1.45, papiZ, 5.0, 0.96));
        }
        // 5 approach light bars extending out from threshold
        for (let a = 1; a <= 5; a++) {
          const az = ec.zSign * (len / 2 + a * 18);
          for (const ax of [-3.2, 0, 3.2]) {
            rGroup.add(makeLight(glows.white, ax, 1.3, az, 3.8, 0.72));
          }
        }
      }

      const numTex = makeCanvasTexture(256, 256, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = "#f2f1ec";
        ctx.font = ec.label.length > 2 ? "800 118px Inter, system-ui, sans-serif" : "800 152px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ec.label, cw / 2, ch / 2);
      });
      const numMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshBasicMaterial({ map: numTex, transparent: true, opacity: 0.95, depthWrite: false })
      );
      numMesh.rotation.x = -Math.PI / 2;
      if (ec.flip) numMesh.rotation.z = Math.PI;
      numMesh.position.set(0, 0.095, ec.zSign * (len / 2 - 37));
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
  const bldgEdge = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.36 });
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

      // Arched hangar roof or illuminated terminal concourse windows
      if (b.type === "hangar") {
        const archGeo = new THREE.CylinderGeometry(b.d / 2, b.d / 2, b.w, 14, 1, false, 0, Math.PI);
        archGeo.rotateZ(Math.PI / 2);
        archGeo.scale(1, 0.32, 1);
        const arch = new THREE.Mesh(archGeo, roofMat);
        arch.position.y = b.h;
        hg.add(arch);
        // Warm illuminated hangar door bay glow
        const doorGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(b.w * 0.65, b.h * 0.62),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.22 })
        );
        doorGlow.position.set(0, b.h * 0.34, b.d / 2 + 0.1);
        hg.add(doorGlow);
        hg.add(makeLight(glows.amber, 0, b.h - 1, b.d / 2 + 1.2, 8, 0.45));
      } else {
        // Illuminated regional terminal concourse glass strip
        const winStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(b.w * 0.88, b.h * 0.38),
          new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.48 })
        );
        winStrip.position.set(0, b.h * 0.58, b.d / 2 + 0.12);
        hg.add(winStrip);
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

  // Single crisp glowing BLUE traffic pattern corridor matching pattern nodes
  const patternGroup = new THREE.Group();
  if (airport.patternLoop && airport.patternLoop.length >= 2) {
    const pts = airport.patternLoop.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const patCurve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2);
    const patTube = new THREE.Mesh(
      new THREE.TubeGeometry(patCurve, 128, 0.55, 8, false),
      new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.44, depthWrite: false })
    );
    patternGroup.add(patTube);
  }
  patternGroup.visible = false;
  root.add(patternGroup);

  return { root, skyGroup, beaconObj, wigwags, windsocks, patternGroup, towerRadioWaves, towerLabel };
}

export function createAirportScene(container, airport, weather = null) {
  const canvas = document.createElement("canvas");
  container.prepend(canvas);

  const isPhone = matchMedia("(max-width: 760px)").matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isPhone,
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

  // Single glowing blue route guidance ribbon (same CatmullRom spline shape as flight!)
  let routeGroup = null;
  let routeDots = [];
  let routeCurve = null;

  function buildFlightCurve(waypoints) {
    // Centripetal interpolation prevents overshoot where a long inbound leg
    // meets a short turn. Ease into and out of the leg along the nose vector.
    const pts=[],nodes=[];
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
      if(alignment<.05) return null;
      const distance=Math.min(54,length*.21);
      const gate=pts[index].clone().addScaledVector(direction,distance);
      gate.y+=line.y*distance/length;
      return gate;
    };
    const begin=gate(0,1,1),end=gate(pts.length-1,pts.length-2,-1);
    if(begin) pts.splice(1,0,begin);
    if(end) pts.splice(pts.length-1,0,end);
    if(pts.length===2) pts.splice(1,0,pts[0].clone().lerp(pts[1],.5));
    const curve=new THREE.CatmullRomCurve3(pts,false,"centripetal");
    curve.arcLengthDivisions=Math.min(700,Math.max(180,pts.length*42));
    return curve;
  }

  function buildShapedWaypoints(startWp, targetNodes) {
    const rawWps = [startWp, ...targetNodes];
    const shaped = [startWp];
    for (let i = 1; i < rawWps.length; i++) {
      const prev = rawWps[i - 1];
      const cur = rawWps[i];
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
    return roundCorners(shaped);
  }

  // Replace sharp airborne corners (e.g. base -> final) with a two-point fillet so the turn is a
  // smooth arc instead of a sudden yaw at the waypoint.
  function roundCorners(wps) {
    if (wps.length < 3) return wps;
    const out = [wps[0]];
    for (let i = 1; i < wps.length - 1; i++) {
      const a = wps[i - 1], c = wps[i], n = wps[i + 1];
      const airborne = (c.y || 0) > 6 && (a.y || 0) > 6 && (n.y || 0) > 2;
      const ix = c.x - a.x, iz = c.z - a.z, ox = n.x - c.x, oz = n.z - c.z;
      const li = Math.hypot(ix, iz), lo = Math.hypot(ox, oz);
      const taxi=a.ground && c.ground && n.ground;
      if ((!airborne && !taxi) || li < 4 || lo < 4) { out.push(c); continue; }
      const turn = Math.abs(angleDiffDeg(vecToHdg(ix, iz), vecToHdg(ox, oz)));
      if (turn < 28) { out.push(c); continue; }
      const r = Math.min(li * 0.45, lo * 0.45, taxi?(c.onRunway?LEAD_RADIUS:8):64);
      const yIn = (c.y || 0) + ((a.y || 0) - (c.y || 0)) * (r / li);
      const yOut = (c.y || 0) + ((n.y || 0) - (c.y || 0)) * (r / lo);
      out.push({ ...c, x: c.x - (ix / li) * r, z: c.z - (iz / li) * r, y: yIn });
      out.push({ ...c, x: c.x + (ox / lo) * r, z: c.z + (oz / lo) * r, y: yOut });
    }
    out.push(wps[wps.length - 1]);
    return out;
  }

  function setRouteHint(nodeIds = []) {
    if (routeGroup) {
      scene.remove(routeGroup);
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
      ground: n.ground, hdg:n.hdg, onRunway:n.onRunway,
    }));
    const curve = buildFlightCurve(buildShapedWaypoints(lifted[0],lifted.slice(1)));
    if (!curve) return;

    routeGroup = new THREE.Group();
    routeCurve = curve;
    const isAir = nodes.some((n) => !n.ground);
    const segs = Math.min(160, Math.max(48, Math.round(curve.getLength() / 6)));
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs, isAir ? 0.32 : 0.32, 8, false),
      new THREE.MeshBasicMaterial({ color: ACC_BRIGHT, transparent: true, opacity: 0.58, depthWrite: false })
    );
    routeGroup.add(tube);

    const orbCount = isAir ? 6 : 5;
    for (let i = 0; i < orbCount; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glows.blue, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const sz = isAir ? 5.6 : 3.8;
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
    while (aiTraffic.length) {
      const old = aiTraffic.pop();
      scene.remove(old.wrap);
    }
    for (const t of list) addTraffic(t);
  }

  function removeTraffic(id) {
    const i = aiTraffic.findIndex((a) => a.id === id);
    if (i < 0) return;
    const [old] = aiTraffic.splice(i, 1);
    if (speakerFocus && speakerFocus.traffic === old) clearSpeakerFocus();
    scene.remove(old.wrap);
  }

  // Adds one aircraft (keeps the others). Used for mission traffic and for pilots heard on frequency.
  function addTraffic(t) {
    {
      if (t.id) removeTraffic(t.id);
      const pose = resolveNodeOrPose(t);
      const kind = t.model || inferModelKind(t.label);
      const model = buildAircraftModel(THREE, kind, glows, { isPlayer: false, accentHex: t.accentHex });
      const wrap = new THREE.Group();
      wrap.add(model.root);

      const labelSprite = t.label
        ? makeLabelSprite(t.label, {
            color: kind === "jet" ? "#e0f2fe" : "#fde047",
            border: kind === "jet" ? "#38bdf8" : "#f59e0b",
            scaleW: 11.5,
            scaleH: 2.2,
          })
        : null;
      if (labelSprite) {
        labelSprite.position.set(0, kind === "jet" ? 6.8 : 5.4, 0);
        wrap.add(labelSprite);
      }

      const radioWaves = makeRadioWaveRings(kind === "jet" ? 0x38bdf8 : AMBER);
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
        dur,
        removeOnDone: Boolean(mv.removeOnDone),
        onDone: doneOne,
      };
    }

    if (remaining === 0 && onDone) onDone();
  }

  function finishTrafficAnim(tr) {
    if (!tr.anim) return;
    const anim = tr.anim;
    const last = anim.lastNode;
    tr.state.x = last.x;
    tr.state.y = last.y || 0;
    tr.state.z = last.z;
    tr.state.hdg = arrivalHeading(anim);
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

  // Silky Ease-In-Out Cinematic Camera System (zero abrupt jumps!)
  let speakerFocus = null; // { type: "tower"|"traffic", traffic?, pos: Vector3, label: string }
  let onSpeakerFocusChange = null;
  const camPos = new THREE.Vector3(0, 22, 40);
  const camLook = new THREE.Vector3(0, 2, 0);
  let camSnapped = false;
  let camDolly = null; // { fromPos, fromLook, t0, dur, lift }

  function startCameraDolly(dur = 1350, lift = 22) {
    if (!camSnapped) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {camSnapped=false;camDolly=null;return;}
    camDolly = {
      fromPos: camPos.clone(),
      fromLook: camLook.clone(),
      t0: performance.now(),
      dur,
      lift,
    };
  }

  function setSpeakerFocusListener(fn) {
    onSpeakerFocusChange = fn;
  }

  function focusSpeaker(info) {
    if (!info) {
      clearSpeakerFocus();
      return null;
    }
    const role = (info.role || "").toLowerCase();

    if (env.towerRadioWaves) env.towerRadioWaves.group.visible = false;
    if (env.towerLabel) env.towerLabel.visible = false;
    for (const t of aiTraffic) t.radioWaves.group.visible = false;

    const matchedTraffic = aiTraffic.find((t) => t.visible && matchesTrafficSpeaker(t, info));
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

    if ((role === "tower" || role === "ground") && airport.towerPos) {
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
    camMode: "chase",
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
      dur: durationMs ? Math.max(durationMs, computedDur) : computedDur,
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
    state.steer = 0;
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
      if (tr.anim) finishTrafficAnim(tr);
    }
  }

  function setCamMode(mode) {
    state.camMode = mode;
    startCameraDolly(900, 12);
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

  let azimuth=.65,elevation=.4,drag=null;
  canvas.style.touchAction="none";
  const onCanvasPointerDown = e => {
    if(state.camMode==="orbit") {
      canvas.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,azimuth,elevation};
    }
    if (speakerFocus) clearSpeakerFocus();
  };
  canvas.addEventListener("pointerdown", onCanvasPointerDown);
  canvas.onpointermove=e=>{
    if (!drag || state.camMode!=="orbit") return;
    azimuth=drag.azimuth-(e.clientX-drag.x)*.012;
    elevation=clamp(drag.elevation+(e.clientY-drag.y)*.009,.06,1.48);
  };
  canvas.onlostpointercapture=()=>drag=null;

  let rafId = null;
  let lastT = performance.now();
  let lastFrameT = 0;
  const FRAME_MS = 1000 / 30 - 1; // 30 fps cap
  let destroyed = false;
  // The prop spins and the strobes flash the whole time a mission is on screen, so the scene
  // animates continuously (capped at 30 fps). It drops to zero frames when paused (debrief,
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
      r.mat.opacity = (1 - cyc) * 0.5;
    }
  }

  function advanceSplineEntity(st, anim, now, dt) {
    // A background tab or stalled renderer must not teleport an aircraft.
    const elapsed=clamp(now-anim.t0,0,100);
    anim.t0=now;
    anim.elapsed=(anim.elapsed||0)+elapsed;
    const uRaw=clamp(anim.elapsed/anim.dur,0,1);
    let s;
    if (anim.isTouchAndGo) {
      // Continuous forward momentum: flare onto main wheels, brisk runway roll, rotate & climb without stopping!
      s = 0.62 * uRaw + 0.38 * smootherstep(uRaw);
    } else if (anim.isTakeoff) {
      s = 0.35 * smootherstep(uRaw) + 0.65 * Math.pow(uRaw, 1.45);
    } else if (anim.isLanding) {
      s = 0.4 * smootherstep(uRaw) + 0.6 * (1 - Math.pow(1 - uRaw, 1.45));
    } else {
      // Mostly constant speed between radio checkpoints, short eased ends.
      const edge=anim.isPureGround?.18:.085;
      const t=Math.min(uRaw,1-uRaw);
      const ramp=t<edge ? t*t/(2*edge) : t-edge/2;
      s=uRaw>.5 ? 1-ramp/(1-edge) : ramp/(1-edge);
    }
    s = clamp(s, 0, 1);

    anim.curve.getPointAt(s, tmpPos);
    anim.curve.getTangentAt(s, tmpTan);
    anim.curve.getTangentAt(Math.min(1,s+Math.min(.135,32/anim.len)), tmpTanAhead);

    const moved = Math.hypot(tmpPos.x - st.x, tmpPos.z - st.z);
    if (st.wheelDist != null) st.wheelDist += moved * 2.4;

    const tanHdg = vecToHdg(tmpTan.x, tmpTan.z, st.hdg);
    const aheadHdg = vecToHdg(tmpTanAhead.x, tmpTanAhead.z, tanHdg);
    const turnDelta = angleDiffDeg(tanHdg, aheadHdg);

    // The nose always follows the direction of travel. Only in the last stretch, and only when the
    // destination's published heading roughly agrees with the path, ease onto it (e.g. lining up on
    // a runway or parking spot). A node heading that disagrees with the path is ignored so the
    // airplane can never swing sideways or backwards.
    const endHdg = anim.lastNode && anim.lastNode.hdg != null ? anim.lastNode.hdg : tanHdg;
    const desiredHdg = uRaw > 0.84 && Math.abs(angleDiffDeg(tanHdg, endHdg)) < 35
      ? lerpAngleDeg(tanHdg, endHdg, smootherstep((uRaw - 0.84) / 0.16))
      : tanHdg;

    const hdgSmooth = 1 - Math.exp(-8 * dt);
    const hdgDiff = angleDiffDeg(st.hdg, desiredHdg);
    const rateLimit=(tmpPos.y<.7?145:92)*dt;
    st.hdg=(st.hdg+clamp(hdgDiff*hdgSmooth,-rateLimit,rateLimit)+360)%360;
    if (st.steer != null) st.steer = clamp(-hdgDiff * 0.015, -0.28, 0.28);

    st.onGround = tmpPos.y < 0.7;

    let targetPitch = 0;
    let targetBank = 0;
    if (!st.onGround) {
      const horiz = Math.max(0.01, Math.hypot(tmpTan.x, tmpTan.z));
      const slopeDeg = Math.atan2(tmpTan.y, horiz) * (180 / Math.PI);
      if ((anim.isLanding || anim.isTouchAndGo) && tmpPos.y < 8 && tmpTan.y < 0) {
        targetPitch = 4.5;
      } else if (anim.isTouchAndGo && tmpPos.y < 14 && tmpTan.y > 0.04) {
        targetPitch = 9.0;
      } else {
        targetPitch = clamp(slopeDeg * 0.72, -7.5, 10.5);
      }
      // FIXED BANK DIRECTION: right turn (+turnDelta) -> right wing down (+bank)!
      targetBank = computeBankDeg(turnDelta, 26);
    }

    const level=1-smootherstep((uRaw-.8)/.2);
    targetPitch*=level;
    targetBank*=level*smootherstep(tmpPos.y/7);
    const attSmooth = 1 - Math.exp(-4.1 * dt);
    st.pitch += (targetPitch - st.pitch) * attSmooth;
    st.bank += clamp((targetBank-st.bank)*attSmooth,-45*dt,45*dt);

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
  scene.add(aptTag);

  function step(now) {
    rafId = null;
    if (destroyed || document.hidden || paused || !onScreen) return;
    if (now - lastFrameT < FRAME_MS) {
      rafId = requestAnimationFrame(step);
      return;
    }
    lastFrameT = now;
    if (typeof window !== "undefined") window.__rdFrames = (window.__rdFrames || 0) + 1;

    const dt = clamp((now-lastT)/1000,0,.1);
    lastT = now;
    const tSec = now / 1000;

    // Propeller spin & lights
    const propSpeed = state.onGround ? (state.moving ? 26 : 14) : 38;
    state.propAngle += dt * propSpeed;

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

    env.patternGroup.visible = !state.onGround || state.camMode === "overhead";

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
        tr.labelSprite.position.y = (tr.kind === "jet" ? 6.8 : 5.4) + (k - 1) * 1.4;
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
      tr.model.pose({ prop: tr.state.propAngle, flap: !tr.state.onGround && tr.state.y < 36 ? 0.3 : 0 });
      if (tr.model.lights) {
        tr.model.lights.beacon.material.opacity = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(tSec * 4.2 + i * 1.1)), 4);
        const sc = (tSec + i * 0.37) % 1.35;
        const son = (sc < 0.07) || (sc > 0.14 && sc < 0.21);
        tr.model.lights.strobeL.visible = son;
        tr.model.lights.strobeR.visible = son;
      }
      animateWaveRings(tr.radioWaves, tSec, tr.kind === "jet" ? 14 : 10.5);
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
    playerModel.pose({
      prop: state.propAngle,
      wheel: state.wheelDist,
      wheelN: state.wheelDist,
      steer: state.steer,
      rud: state.steer * 0.8,
      flap: !state.onGround && state.y < 36 ? 0.35 : 0,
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
        const refX = (state.x + center.x) * 0.5;
        const refZ = (state.z + center.z) * 0.5;
        const away = new THREE.Vector3(ts.x - refX, 0, ts.z - refZ);
        if (away.lengthSq() < 1) away.set(1, 0, 0);
        away.normalize();
        const side = new THREE.Vector3(-away.z, 0, away.x);
        const distBack = (speakerFocus.traffic.kind === "jet" ? 44 : 34) + (camera.aspect<1?12:0);
        targetCamPos.set(
          ts.x + away.x * distBack + side.x * 16,
          Math.max(10, ts.y + 12),
          ts.z + away.z * distBack + side.z * 16
        );
        targetCamLook.set(
          ts.x - away.x * 6 + side.x * 3,
          Math.max(1.8, ts.y + 0.5),
          ts.z - away.z * 6 + side.z * 3
        );
      }
    } else {
      const fwd = hdgToVec(state.hdg);
      if (state.camMode==="orbit") {
        const radius=state.onGround?35:62;
        targetCamPos.set(state.x+radius*Math.cos(elevation)*Math.sin(azimuth),state.y+2+radius*Math.sin(elevation),state.z+radius*Math.cos(elevation)*Math.cos(azimuth));
        targetCamLook.set(state.x,state.y+2,state.z);
      } else if (state.camMode==="tower" && airport.towerPos) {
        const tower=airport.towerPos;
        targetCamPos.set(tower.x+8,tower.y+7,tower.z+6);
        targetCamLook.set(state.x,state.y+1.4,state.z);
      } else if (state.camMode === "overhead") {
        const distFromField = Math.hypot(state.x - center.x, state.z - center.z);
        const h = state.onGround ? 300 : clamp(390 + distFromField * 0.55, 390, 960);
        targetCamPos.set(state.x * 0.45, h, state.z * 0.45 + h * 0.42);
        targetCamLook.set(state.x * 0.35, 0, state.z * 0.35 - 12);
      } else if (state.camMode === "cockpit") {
        targetCamPos.set(state.x + fwd.x * 1.6, state.y + 3.2, state.z + fwd.z * 1.6);
        targetCamLook.set(state.x + fwd.x * 65, state.y + (state.onGround ? 1.8 : -4), state.z + fwd.z * 65);
      } else {
        const climb=smootherstep(state.y/18);
        const back=31+4*climb;
        const height=12+2*climb;
        const ahead=24+16*climb;
        targetCamPos.set(state.x - fwd.x * back, state.y + height, state.z - fwd.z * back);
        targetCamLook.set(
          state.x + fwd.x * ahead,
          Math.max(0.5, state.y + 1.5 - 9*climb),
          state.z + fwd.z * ahead
        );
        if (!state.onGround) {
          const tx = center.x - state.x, tz = center.z - state.z;
          const dist = Math.hypot(tx, tz);
          const facing = dist > 1 ? (tx * fwd.x + tz * fwd.z) / dist : 0;
          if (dist > 240 && facing > 0.2) {
            // Inbound and pointed at the field: steer the view toward it, pitch kept so the
            // airplane stays mid-screen.
            const w = clamp((dist - 240) / 500, 0, 0.5) * facing;
            const lookX = state.x + (tx / dist) * Math.min(dist, 260);
            const lookZ = state.z + (tz / dist) * Math.min(dist, 260);
            targetCamLook.x += (lookX - targetCamLook.x) * w;
            targetCamLook.z += (lookZ - targetCamLook.z) * w;
            targetCamLook.y = state.y - 9 - 22 * (w / 0.5);
            targetCamPos.x -= fwd.x * 14 * w;
            targetCamPos.z -= fwd.z * 14 * w;
          } else if (dist <= 520 && facing > -0.35) {
            // In the pattern the runway is beside you (downwind) or ahead (base/final). Swing the
            // camera out to the far side and aim partway at the field so the runway stays in view.
            const side = new THREE.Vector3(-fwd.z, 0, fwd.x); // right of the nose
            const fieldSide = Math.sign(side.x * tx + side.z * tz) || 1;
            const across = Math.abs(side.x * tx + side.z * tz) / Math.max(1, dist);
            const w = clamp(across,0,1)*clamp(camera.aspect*.48,.22,.5)*climb*smootherstep((facing+.35)/.35)*(1-smootherstep((dist-230)/290));
            targetCamPos.x -= side.x * fieldSide * 30 * w;
            targetCamPos.z -= side.z * fieldSide * 30 * w;
            targetCamPos.y += 10 * w;
            targetCamLook.x += (center.x - targetCamLook.x) * 0.32 * w;
            targetCamLook.z += (center.z - targetCamLook.z) * 0.32 * w;
            targetCamLook.y += (0 - targetCamLook.y) * 0.25 * w;
          }
        }
      }
    }

    // Apply silky ease-in-out camera dolly OR critically-damped tracking
    if (!camSnapped) {
      camPos.copy(targetCamPos);
      camLook.copy(targetCamLook);
      camSnapped = true;
    } else if (camDolly) {
      const u = clamp((now - camDolly.t0) / camDolly.dur, 0, 1);
      const e = smootherstep(u);
      camPos.lerpVectors(camDolly.fromPos, targetCamPos, e);
      // Graceful arc lift midway across long camera pans so transitions feel like a cinema drone!
      camPos.y += Math.sin(u * Math.PI) * camDolly.lift;
      camLook.lerpVectors(camDolly.fromLook, targetCamLook, e);
      if (u >= 1) camDolly = null;
    } else {
      // Follow translation directly. Damping only the camera rig prevents
      // the aircraft escaping frame on an accelerated leg or a steep descent.
      if (!speakerFocus && ["chase","cockpit"].includes(state.camMode)) {
        const delta=tmpPos.set(state.x-prevX,state.y-prevY,state.z-prevZ);
        camPos.add(delta);
        camLook.add(delta);
      }
      const k = 1 - Math.exp(-5.4 * dt);
      camPos.lerp(targetCamPos, k);
      camLook.lerp(targetCamLook, k);
    }

    const fov=state.camMode==="tower" && !speakerFocus ? clamp(1450/Math.max(1,camPos.distanceTo(camLook)),7,46):46;
    if(Math.abs(camera.fov-fov)>.05){camera.fov=fov;camera.updateProjectionMatrix()}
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
      aptTag.visible = d > 300 && state.camMode !== "cockpit" && !speakerFocus;
      if (aptTag.visible) {
        const k = clamp(d / 300, 1, 3.6) * (isPhone ? 1.45 : 1.15);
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
    setCamMode,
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
