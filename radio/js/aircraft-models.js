// High-Polygon Shaded + Technical-Wireframe 3D Aircraft Models for Squawk School Radio Trainer.
// All models share the exact local coordinate convention of c172-model.js:
//   +X = nose forward, +Y = up (ground y = 0), +Z = right wing.
// Piston singles, a rear-engine business jet and two underwing-engine transports.

import { buildPlane } from "../../js/viz/c172-model.js?v=59fa17a879";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

function loftRings(THREE, rings, closed = true, caps = true, wing = false) {
  const n = rings[0].length;
  const pos = [];
  const idx = [];
  rings.forEach((r) => r.forEach((p) => pos.push(p.x, p.y, p.z)));
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = k * n + i;
      const b = k * n + ((i + 1) % n);
      const c = a + n;
      const d = b + n;
      idx.push(a, b, d, a, d, c);
    }
  }
  if (caps) {
    [0, rings.length - 1].forEach((k) => {
      const c = new THREE.Vector3();
      rings[k].forEach((p) => c.add(p));
      c.multiplyScalar(1 / n);
      const ci = pos.length / 3;
      pos.push(c.x, c.y, c.z);
      for (let i = 0; i < n; i++) {
        if (k === 0) idx.push(ci, k * n + ((i + 1) % n), k * n + i);
        else idx.push(ci, k * n + i, k * n + ((i + 1) % n));
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Draw stations, longerons and hinge lines, never the tessellation diagonals.
  const drawing=[];
  const join=(a,b)=>drawing.push(a.x,a.y,a.z,b.x,b.y,b.z);
  const rails=wing?[0,3,8,10,12,17]:Array.from({length:8},(_,i)=>Math.round(i*n/8));
  rings.forEach((ring,k)=>{
    if(wing || !(k%2) || k===rings.length-1)
      ring.forEach((a,i)=>join(a,ring[(i+1)%n]));
    if(k)for(const i of rails)join(rings[k-1][i],ring[i]);
  });
  g.userData.contours=drawing;
  return g;
}

function nacaThickness(u) {
  const x = clamp(u, 0, 1);
  return 5 * 0.12 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
}

function buildAirfoilWing(THREE, { spanHalf, rootChord, tipChord, rootX, tipX, rootY, dihedralDeg = 4, sweep = 0, thicknessScale = 1, side = 1 }) {
  const sections = 8;
  const chordSamples = 10;
  const dihRad = (dihedralDeg * Math.PI) / 180;
  const rings = [];
  for (let s = 0; s <= sections; s++) {
    const f = s / sections;
    const zAbs = f * spanHalf;
    const isTip = s === sections;
    const chord = lerp(rootChord, tipChord, f) * (isTip ? 0.82 : 1);
    const leX = lerp(rootX, tipX, f) - sweep * f;
    const yBase = rootY + zAbs * Math.tan(dihRad);
    const thick = chord * thicknessScale * (isTip ? 0.55 : 1);

    const up = [];
    const lo = [];
    for (let i = 0; i <= chordSamples; i++) {
      const u = (i / chordSamples) ** 1.45;
      const t = nacaThickness(u) * thick;
      const x = leX - u * chord;
      up.push(new THREE.Vector3(x, yBase + t * 0.62, side * zAbs));
      if (i > 0 && i < chordSamples) {
        lo.unshift(new THREE.Vector3(x, yBase - t * 0.38, side * zAbs));
      }
    }
    rings.push([...up, ...lo]);
  }
  return loftRings(THREE, rings, true, true, true);
}

function buildLoftedFuselage(THREE, stations, radialSegs = 20) {
  const s5 = (t) => {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  };
  const evalSec = (x) => {
    for (let k = 0; k < stations.length - 1; k++) {
      if (x <= stations[k][0] && x >= stations[k + 1][0]) {
        const w = s5((stations[k][0] - x) / (stations[k][0] - stations[k + 1][0]));
        return [1, 2, 3, 4].map((c) => lerp(stations[k][c], stations[k + 1][c], w));
      }
    }
    return x > stations[0][0] ? stations[0].slice(1) : stations[stations.length - 1].slice(1);
  };
  const xs = [];
  for (let k = 0; k < stations.length - 1; k++) {
    const steps = k === 0 || k === stations.length - 2 ? 3 : 2;
    for (let j = 0; j < steps; j++) {
      xs.push(lerp(stations[k][0], stations[k + 1][0], j / steps));
    }
  }
  xs.push(stations[stations.length - 1][0]);

  const rings = xs.map((x) => {
    const [w, yb, yt, ne] = evalSec(x);
    const yc = (yb + yt) / 2;
    const hh = (yt - yb) / 2;
    const ring = [];
    for (let i = 0; i < radialSegs; i++) {
      const th = -Math.PI / 2 + (2 * Math.PI * i) / radialSegs;
      const c = Math.cos(th);
      const s = Math.sin(th);
      ring.push(
        new THREE.Vector3(
          x,
          yc + hh * Math.sign(s) * Math.abs(s) ** (2 / ne),
          w * Math.sign(c) * Math.abs(c) ** (2 / ne)
        )
      );
    }
    return ring;
  });
  return loftRings(THREE, rings, true, true);
}

// A framed polyline can follow a curved canopy or wing without drawing
// every triangle boundary on the glass.
function frame(T,root,mat,points) {
  const lines=[];
  for(let i=1;i<points.length;i++)lines.push(...points[i-1],...points[i]);
  root.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(lines,3)),mat));
}

function addFaaLights(THREE, root, glows, { wingX, wingY, wingZ, tailX, tailY, noseX, noseY, scale = 1 }) {
  const mk = (tex, x, y, z, sz, op = 0.92) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.scale.set(sz * scale * .66, sz * scale * .66, 1);
    sp.position.set(x, y, z);
    root.add(sp);
    return sp;
  };
  mk(glows.red, wingX, wingY, -wingZ, 1.35, 0.92);
  mk(glows.green, wingX, wingY, wingZ, 1.35, 0.92);
  mk(glows.white, tailX, tailY - 0.35, 0, 1.05, 0.72);
  const beacon = mk(glows.red, tailX + 0.3, tailY + 0.55, 0, 1.85, 0.92);
  const strobeL = mk(glows.white, wingX - 0.12, wingY, -wingZ - 0.08, 2.2, 0.94);
  const strobeR = mk(glows.white, wingX - 0.12, wingY, wingZ + 0.08, 2.2, 0.94);
  const landing = noseX != null ? mk(glows.white, noseX, noseY, 0, 2.4, 0.85) : null;
  return { beacon, strobeL, strobeR, landing };
}

function buildPropAssembly(THREE, { x, y, radius = 0.78, blades = 2, accentHex = 0x3b82f6 }) {
  const group = new THREE.Group();
  group.position.set(x, y, 0);

  const spin = new THREE.Group();
  group.add(spin);

  // Tapered spinner cone
  const conePts = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    conePts.push(new THREE.Vector2(0.18 * Math.sqrt(Math.max(0.001, 1 - u ** 1.6)), u * 0.32));
  }
  const spinnerGeo = new THREE.LatheGeometry(conePts, 14);
  spinnerGeo.rotateZ(-Math.PI / 2);
  const spinner = new THREE.Mesh(
    spinnerGeo,
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.25 })
  );
  spin.add(spinner);

  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, metalness: 0.35, roughness: 0.45 });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (let b = 0; b < blades; b++) {
    const bg = new THREE.Group();
    bg.rotation.x = (b / blades) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, radius, 0.12), bladeMat);
    blade.position.set(0.06, radius * 0.5, 0);
    blade.rotation.y = 0.22;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.032, radius * 0.12, 0.122), tipMat);
    tip.position.set(0.06, radius * 0.93, 0);
    tip.rotation.y = 0.22;
    bg.add(blade, tip);
    spin.add(bg);
  }

  // Soft translucent spinning propeller blur disc
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.98, 28),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  disc.rotation.y = Math.PI / 2;
  disc.position.x = 0.08;
  group.add(disc);

  return { group, spin, disc };
}

function addMeshWithWire(THREE, parent, geo, bodyMat, edgeMat, threshold = 24) {
  const m = new THREE.Mesh(geo, bodyMat);
  parent.add(m);
  if (edgeMat) {
    const points=geo.userData.contours;
    const lines=points ? new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(points,3))
      : new THREE.EdgesGeometry(geo, threshold);
    const e = new THREE.LineSegments(lines, edgeMat);
    parent.add(e);
  }
  return m;
}

// 1. High-Poly Cessna 172S Skyhawk (reuses c172-model.js + adds shaded skin, glass & prop disc)
function buildSkyhawkModel(THREE, glows, opts = {}) {
  const isPlayer = Boolean(opts.isPlayer);
  const accentHex = opts.accentHex ?? (isPlayer ? 0x3b82f6 : 0xf59e0b);
  const skinHex = opts.skinHex ?? (isPlayer ? 0x1e2430 : 0x262119);
  const wireHex = opts.wireHex ?? (isPlayer ? 0xf2f1ec : 0xfbbf24);

  const planeData = buildPlane(THREE);
  const skinMat = new THREE.MeshBasicMaterial({
    color: skinHex, toneMapped:false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: wireHex, transparent: true, opacity: 0.80, toneMapped:false });
  const accMat = new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.95 });
  const INKLESS = new Set(["fuel", "propDim", "engine"]);

  // Match the flat blueprint skin on the Radio home page.
  for (const m of planeData.meshes) {
    if (m.userData.part === "engine" || m.userData.part === "propDim") {
      m.visible = false;
      continue;
    }
    m.material = skinMat;
  }

  for (const [name, part] of Object.entries(planeData.parts)) {
    if (INKLESS.has(name)) continue;
    const mat = name === "propeller" || name === "fairing" ? accMat : wireMat;
    part.subs.forEach((sb) => {
      if (!sb.segs.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(sb.segs, 3));
      sb.obj.add(new THREE.LineSegments(geo, mat));
    });
  }

  const root = new THREE.Group();
  const scale = opts.scale ?? 0.24;
  planeData.root.scale.setScalar(scale);
  root.add(planeData.root);

  // Subtle spinning prop blur disc aligned with spinner
  const propDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.15 * scale, 24),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  propDisc.rotation.y = Math.PI / 2;
  propDisc.position.set(7.55 * scale, 4.12 * scale, 0);
  root.add(propDisc);

  const lights = addFaaLights(THREE, root, glows, {
    wingX: 0.1 * (scale / 0.24),
    wingY: 1.65 * (scale / 0.24),
    wingZ: 4.35 * (scale / 0.24),
    tailX: -4.45 * (scale / 0.24),
    tailY: 1.65 * (scale / 0.24),
    noseX: 1.9 * (scale / 0.24),
    noseY: 0.92 * (scale / 0.24),
    scale: scale / 0.24,
  });

  return {
    root,
    lights,
    pose(a = {}) {
      planeData.pose(a);
    },
  };
}

// 2. High-Poly Low-Wing GA Single (Piper Cherokee / Beechcraft V-Tail Bonanza / Mooney)
function buildLowWingModel(THREE, glows, opts = {}) {
  const vTail = Boolean(opts.vTail), mooney=opts.mooney;
  const accentHex = opts.accentHex ?? (vTail ? 0xf59e0b : 0x38bdf8);
  const skinHex = opts.skinHex ?? (vTail ? 0x2a2318 : 0x1c2430);
  const wireHex = opts.wireHex ?? (vTail ? 0xfbbf24 : 0x93c5fd);

  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    metalness: 0.34,
    roughness: 0.36,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const pantMat = new THREE.MeshBasicMaterial({color:0x1c334e});
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1628,
    emissive: accentHex,
    emissiveIntensity: 0.16,
    metalness: 0.85,
    roughness: 0.12,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: wireHex, transparent: true, opacity: 0.72 });

  // Sculpted streamlined fuselage (11 stations, superellipse cross-sections)
  // Units scaled directly to match C172S world size (~8.6 units wingspan, ~6.6 units length)
  const stations = [
    [2.35, 0.18, 0.82, 1.18, 2.2],
    [1.85, 0.46, 0.62, 1.34, 2.5],
    [1.15, 0.56, 0.56, 1.44, 2.8],
    [0.55, 0.60, 0.55, 1.72, 3.2],
    [-0.25, 0.60, 0.56, 1.76, 3.4],
    [-1.15, 0.52, 0.62, 1.66, 3.0],
    [-2.05, 0.36, 0.74, 1.42, 2.6],
    [-3.10, 0.22, 0.88, 1.28, 2.4],
    [-4.15, 0.12, 0.98, 1.22, 2.2],
  ];
  addMeshWithWire(THREE, root, buildLoftedFuselage(THREE, stations, 20), bodyMat, wireMat, 26);

  // Sleek bubble canopy greenhouse
  const canopyGeo = new THREE.SphereGeometry(0.56, 18, 12);
  canopyGeo.scale(2.15, 0.72, 0.96);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(-0.22, 1.44, 0);
  root.add(canopy);
  for(const side of [-1,1]){
    const p=(x,h,z)=>[x,h,z*side];
    frame(THREE,root,wireMat,[p(.99,1.36,0),p(.85,1.35,.53),p(.47,1.65,.54),
      p(-.29,1.72,.54),p(-1.05,1.57,.5),p(-1.23,1.31,.54),p(.85,1.35,.53)]);
    frame(THREE,root,wireMat,[p(-.28,1.3,.61),p(-.29,1.72,.54),p(-.3,1.85,0)]);
    frame(THREE,root,wireMat,[p(.47,1.65,.54),p(.4,1.79,0),p(.99,1.46,0)]);
  }

  // Follow the taper of the skin instead of intersecting it with a box.
  const trim=[];
  for(const side of [-1,1])for(let i=1;i<stations.length;i++){
    for(const [x,w,b,t] of stations.slice(i-1,i+1))trim.push(x,(b+t)/2,side*(w+.008));
  }
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(trim,3)),new THREE.LineBasicMaterial({color:accentHex})));

  // Tapered low-mounted NACA airfoil wings with 5.5° upward dihedral!
  for (const side of [1, -1]) {
    const wg = buildAirfoilWing(THREE, {
      spanHalf: mooney?4.7:4.35,
      rootChord: 1.55,
      tipChord: mooney?.65:.88,
      rootX: 0.62,
      tipX: 0.34,
      rootY: 0.72,
      dihedralDeg: 5.5,
      thicknessScale: 1.05,
      side,
    });
    addMeshWithWire(THREE, root, wg, bodyMat, wireMat, 22);
  }

  // Tail: V-Tail for Bonanza OR swept vertical fin + stabilator for Cherokee / Mooney
  if (vTail) {
    for (const side of [1, -1]) {
      const vtGeo = buildAirfoilWing(THREE, {
        spanHalf: 1.65,
        rootChord: 0.92,
        tipChord: 0.52,
        rootX: -3.25,
        tipX: -3.72,
        rootY: 1.15,
        dihedralDeg: 35,
        thicknessScale: 0.85,
        side,
      });
      addMeshWithWire(THREE, root, vtGeo, bodyMat, wireMat, 20);
    }
  } else {
    // Swept horizontal stabilator
    for (const side of [1, -1]) {
      const hs = buildAirfoilWing(THREE, {
        spanHalf: 1.55,
        rootChord: 0.76,
        tipChord: 0.54,
        rootX: -3.35,
        tipX: -3.55,
        rootY: 1.14,
        dihedralDeg: 0,
        thicknessScale: 0.85,
        side,
      });
      addMeshWithWire(THREE, root, hs, bodyMat, wireMat, 20);
    }
    // Swept vertical stabilizer
    const finShape = new THREE.Shape([
      new THREE.Vector2(-2.95, 1.18),
      new THREE.Vector2(mooney?-3.02:-3.75, 2.48),
      new THREE.Vector2(mooney?-3.91:-4.22, 2.42),
      new THREE.Vector2(-4.15, 1.14),
    ]);
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.1, bevelEnabled: false });
    finGeo.translate(0, 0, -0.05);
    addMeshWithWire(THREE, root, finGeo, bodyMat, wireMat, 20);
  }

  // Tricycle landing gear with aerodynamic wheel pants
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.85 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 });
  const gearCoords = [
    [1.38, 0, 0.24],
    [-0.18, 1.18, 0.28],
    [-0.18, -1.18, 0.28],
  ];
  for (const [gx, gz, gr] of gearCoords) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.56, 8), legMat);
    leg.position.set(gx, 0.44, gz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(gr, gr, 0.14, 14), wheelMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(gx, gr, gz);
    root.add(leg,tire);
    if (mooney || vTail) continue;
    const pant = new THREE.Mesh(new THREE.SphereGeometry(gr * 0.87, 12, 8), pantMat);
    pant.scale.set(2.1, 0.78, 0.55);
    pant.position.set(gx - 0.04, gr + 0.05, gz);
    root.add(pant);
  }

  const prop = buildPropAssembly(THREE, { x: 2.38, y: 1.0, radius: 0.78, blades: vTail ? 3 : 2, accentHex });
  root.add(prop.group);

  const lights = addFaaLights(THREE, root, glows, {
    wingX: 0.08,
    wingY: 1.14,
    wingZ: mooney?4.7:4.35,
    tailX: -4.15,
    tailY: vTail ? 1.9 : 2.15,
    noseX: 2.32,
    noseY: 0.85,
  });

  return {
    root,
    lights,
    pose(a = {}) {
      prop.spin.rotation.x = a.prop || 0;
    },
  };
}

// 3. Classic High-Wing Taildragger (Yellow Piper J-3 Cub)
function buildCubModel(THREE, glows, opts = {}) {
  const accentHex = opts.accentHex ?? 0xfacc15;
  const skinHex = opts.skinHex ?? 0x5c470b;
  const wireHex = opts.wireHex ?? 0xfde047;

  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    metalness: 0.18,
    roughness: 0.52,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0c1118,
    emissive: accentHex,
    emissiveIntensity: 0.1,
    metalness: 0.7,
    roughness: 0.18,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: wireHex, transparent: true, opacity: 0.85 });

  // Classic slim Cub fuselage (tail slightly lower for taildragger stance when parked)
  const stations = [
    [2.15, 0.20, 0.92, 1.30, 2.4],
    [1.55, 0.36, 0.72, 1.48, 3.0],
    [0.85, 0.42, 0.68, 1.72, 3.8],
    [-0.55, 0.42, 0.70, 1.74, 3.8],
    [-1.45, 0.34, 0.76, 1.54, 3.0],
    [-2.55, 0.20, 0.84, 1.28, 2.5],
    [-3.85, 0.08, 0.92, 1.15, 2.2],
  ];
  addMeshWithWire(THREE, root, buildLoftedFuselage(THREE, stations, 16), bodyMat, wireMat, 24);

  // Side cockpit glazing
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.52, 0.88), glassMat);
  cabin.position.set(0.12, 1.38, 0);
  root.add(cabin);
  for(const side of [-1,1]){
    const z=side*.448;
    frame(THREE,root,wireMat,[[.895,1.12,z],[-.66,1.12,z],[-.66,1.65,z],[.895,1.65,z],[.895,1.12,z]]);
    frame(THREE,root,wireMat,[[.18,1.12,z],[.18,1.65,z]]);
  }

  // High constant-chord airfoil wings + classic V-struts
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.5, roughness: 0.4 });
  for (const side of [1, -1]) {
    const wg = buildAirfoilWing(THREE, {
      spanHalf: 4.5,
      rootChord: 1.36,
      tipChord: 1.30,
      rootX: 0.65,
      tipX: 0.63,
      rootY: 1.78,
      dihedralDeg: 1.8,
      thicknessScale: 1.0,
      side,
    });
    addMeshWithWire(THREE, root, wg, bodyMat, wireMat, 22);

    // Wing strut
    const pA = new THREE.Vector3(0.05, 0.72, side * 0.36);
    const pB = new THREE.Vector3(0.05, 1.86, side * 2.3);
    const len = pA.distanceTo(pB);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 6), strutMat);
    strut.position.copy(pA).add(pB).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
    root.add(strut);
  }

  // Rounded Cub horizontal stabilizer & vertical fin
  for (const side of [1, -1]) {
    const hs = buildAirfoilWing(THREE, {
      spanHalf: 1.35,
      rootChord: 0.68,
      tipChord: 0.52,
      rootX: -3.22,
      tipX: -3.32,
      rootY: 1.08,
      dihedralDeg: 0,
      side,
    });
    addMeshWithWire(THREE, root, hs, bodyMat, wireMat, 20);
  }
  const finShape = new THREE.Shape([
    new THREE.Vector2(-2.95, 1.12),
    new THREE.Vector2(-3.45, 2.28),
    new THREE.Vector2(-3.98, 2.18),
    new THREE.Vector2(-3.92, 1.05),
  ]);
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.09, bevelEnabled: false });
  finGeo.translate(0, 0, -0.045);
  addMeshWithWire(THREE, root, finGeo, bodyMat, wireMat, 20);

  // Conventional taildragger bush tires + tailwheel
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.9 });
  for (const side of [1, -1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.85, 8), strutMat);
    leg.position.set(0.62, 0.61, side * 0.56);
    leg.rotation.x = -side * 0.84;
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0.62, 0.35, side * 0.86);
    root.add(leg, tire);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 10), tireMat);
  tailWheel.rotation.x = Math.PI / 2;
  tailWheel.position.set(-3.72, 0.14, 0);
  root.add(tailWheel);
  // Spring and fork from the lower longeron to the tailwheel axle.
  const spring=new THREE.Mesh(new THREE.CylinderGeometry(.035,.04,.87,8),strutMat);
  spring.position.set(-3.57,.54,0);
  spring.rotation.z=-.37;
  root.add(spring);

  const prop = buildPropAssembly(THREE, { x: 2.18, y: 1.12, radius: 0.74, blades: 2, accentHex });
  root.add(prop.group);

  const lights = addFaaLights(THREE, root, glows, {
    wingX: 0.1,
    wingY: 1.9,
    wingZ: 4.52,
    tailX: -3.95,
    tailY: 1.95,
    noseX: 2.1,
    noseY: 1.0,
  });

  return {
    root,
    lights,
    pose(a = {}) {
      prop.spin.rotation.x = a.prop || 0;
    },
  };
}

// 4. Sleek Business / Regional Jet (Citation / Embraer / Express at KSQR Class C)
function buildJetModel(THREE, glows, opts = {}) {
  const accentHex = opts.accentHex ?? 0x38bdf8;
  const skinHex = opts.skinHex ?? 0x222836;
  const wireHex = opts.wireHex ?? 0xe2e8f0;

  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    metalness: 0.45,
    roughness: 0.28,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const accentMat = new THREE.MeshBasicMaterial({color:0x213b60});
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x071324,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.24,
    metalness: 0.9,
    roughness: 0.08,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: wireHex, transparent: true, opacity: 0.62 });

  // Sleek pressurized jet fuselage (larger presence at KSQR!)
  const stations = [
    [5.6, 0.12, 1.32, 1.54, 2.0],
    [4.7, 0.56, 1.05, 1.88, 2.2],
    [3.8, 0.80, 0.94, 2.38, 2.4],
    [2.6, 0.86, 0.90, 2.58, 2.5],
    [-2.4, 0.86, 0.90, 2.58, 2.5],
    [-3.8, 0.68, 1.02, 2.36, 2.4],
    [-5.2, 0.38, 1.24, 2.05, 2.2],
    [-6.1, 0.16, 1.44, 1.85, 2.0],
  ];
  addMeshWithWire(THREE, root, buildLoftedFuselage(THREE, stations, 22), bodyMat, wireMat, 28);

  // Cockpit wrap-around windshield
  const wsGeo = new THREE.SphereGeometry(0.76, 16, 10);
  wsGeo.scale(1.45, 0.68, 1.04);
  const ws = new THREE.Mesh(wsGeo, glassMat);
  ws.position.set(3.85, 1.98, 0);
  root.add(ws);
  for(const side of [-1,1]){
    const p=(x,y,z)=>[x,y,z*side];
    frame(THREE,root,wireMat,[p(4.96,1.98,0),p(4.45,1.98,.7),p(3.67,1.98,.82),
      p(3.51,2.34,.62),p(4.12,2.37,.52),p(4.34,2.45,0),p(4.96,1.98,0)]);
    frame(THREE,root,wireMat,[p(4.12,2.37,.52),p(4.45,1.98,.7)]);
  }

  // Subtle illuminated cabin windows along both sides
  const winMat = new THREE.MeshBasicMaterial({ color: 0x83bafa });
  for (let wx = 2.0; wx >= -2.0; wx -= 0.65) {
    for (const side of [1, -1]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), winMat);
      w.position.set(wx, 1.85, side * 0.87);
      w.rotation.y = side > 0 ? 0 : Math.PI;
      root.add(w);
    }
  }

  // Swept airfoil wings + upward blended winglets
  for (const side of [1, -1]) {
    const wg = buildAirfoilWing(THREE, {
      spanHalf: 5.8,
      rootChord: 2.3,
      tipChord: 0.78,
      rootX: 1.05,
      tipX: -1.65,
      rootY: 1.15,
      dihedralDeg: 4.5,
      thicknessScale: 0.88,
      side,
    });
    addMeshWithWire(THREE, root, wg, bodyMat, wireMat, 22);

    const h=1.15+5.8*Math.tan(4.5*Math.PI/180);
    const winglet=new THREE.BufferGeometry();
    const rim=[[-1.65,h,side*5.8],[-2.29,h,side*5.8],[-2.58,h+.82,side*6],[-2.35,h+.85,side*6]];
    winglet.setAttribute("position",new THREE.Float32BufferAttribute(rim.flat(),3));
    winglet.setIndex([0,1,2,0,2,3]);
    root.add(new THREE.Mesh(winglet,accentMat));
    frame(THREE,root,wireMat,[...rim,rim[0]]);
  }

  // Twin rear-mounted turbofan engine nacelles
  const intakeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.2 });
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x0e1520 });
  for (const side of [1, -1]) {
    const eng = new THREE.Group();
    eng.position.set(-3.1, 1.92, side * 1.18);
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 1.95, 16), bodyMat);
    nac.rotation.z = Math.PI / 2;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.045, 8, 16), intakeMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = 0.96;
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.24, 12), exhaustMat);
    core.rotation.y = -Math.PI / 2;
    core.position.x = -0.98;
    const seams=new THREE.LineSegments(new THREE.EdgesGeometry(nac.geometry,28),wireMat);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      frame(THREE,root,wireMat,[-1,1].map(k=>[-3.1+k*.97,1.92+(.35+k*.02)*Math.sin(a),side*1.18+(.35+k*.02)*Math.cos(a)]));
    }
    seams.rotation.copy(nac.rotation);
    eng.add(nac, lip, core, seams);
    root.add(eng);
  }

  // Swept T-Tail vertical fin + high horizontal stabilizer
  const finShape = new THREE.Shape([
    new THREE.Vector2(-3.2, 2.2),
    new THREE.Vector2(-5.2, 4.4),
    new THREE.Vector2(-6.15, 4.35),
    new THREE.Vector2(-5.5, 1.85),
  ]);
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.16, bevelEnabled: false });
  finGeo.translate(0, 0, -0.08);
  addMeshWithWire(THREE, root, finGeo, accentMat, wireMat, 20);

  for (const side of [1, -1]) {
    const hs = buildAirfoilWing(THREE, {
      spanHalf: 2.35,
      rootChord: 1.05,
      tipChord: 0.52,
      rootX: -5.05,
      tipX: -5.95,
      rootY: 4.32,
      dihedralDeg: -2,
      thicknessScale: 0.82,
      side,
    });
    addMeshWithWire(THREE, root, hs, bodyMat, wireMat, 20);
  }

  // Tricycle jet landing gear
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.85 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
  for (const [gx, gz] of [[3.5, 0], [-0.4, 1.35], [-0.4, -1.35]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.92, 8), legMat);
    leg.position.set(gx, 0.66, gz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 14), wheelMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(gx, 0.28, gz);
    root.add(leg, tire);
  }

  const lights = addFaaLights(THREE, root, glows, {
    wingX: -2.0,
    wingY: 1.68,
    wingZ: 5.88,
    tailX: -5.95,
    tailY: 4.35,
    noseX: 3.6,
    noseY: 0.72,
    scale: 1.25,
  });

  return {
    root,
    lights,
    pose() {},
  };
}

function assemble(THREE, kind = "c172", glows, opts = {}) {
  switch (kind) {
    case "airliner":
    case "widebody":
      return passengerJet(THREE,glows,opts,kind==="widebody");
    case "bonanza":
      return buildLowWingModel(THREE, glows, { ...opts, vTail: true });
    case "lowwing":
    case "cherokee":
    case "mooney":
      return buildLowWingModel(THREE, glows, { ...opts, mooney:kind==="mooney", vTail: false });
    case "cub":
      return buildCubModel(THREE, glows, opts);
    case "jet":
      return buildJetModel(THREE, glows, opts);
    case "c172":
    default:
      return buildSkyhawkModel(THREE, glows, opts);
  }
}

// Two transport silhouettes in the same +X nose frame as the Skyhawk.
// Distances are relative to the gear contact plane, including parked aircraft.
function passengerJet(T,glows,opts,wide){
  const root=new T.Group(), gear=new T.Group();
  const skin=new T.MeshBasicMaterial({color:opts.skinHex,side:T.DoubleSide});
  const glass=new T.MeshBasicMaterial({color:0x305888,side:T.DoubleSide});
  const rubber=new T.MeshBasicMaterial({color:0x080d16});
  const line=new T.LineBasicMaterial({color:opts.wireHex});
  const mesh=(geo,mat=skin)=>addMeshWithWire(T,root,geo,mat,line,26);
  const detail=[],blue=[];
  const segment=(list,...points)=>{
    for(let i=1;i<points.length;i++)list.push(...points[i-1],...points[i]);
  };
  const half=wide?16.6:12.3, radius=wide?1.63:1.26, y=radius+1.32;
  const span=wide?16.9:11.9;
  const stations=[[1,.05,-.23,.07],[.97,.43,-.2,.32],[.91,.77,-.13,.64],[.83,.95,0,.97],
    [.72,1,0,1],[.46,1,0,1],[.17,1,0,1],[-.12,1,0,1],[-.42,1,0,1],[-.61,1,0,1],
    [-.72,.95,.08,.92],[-.82,.75,.19,.74],[-.92,.44,.33,.46],[-1,.09,.46,.11]]
    .map(([x,w,c,h])=>[x*half,w*radius,y+(c-h)*radius,y+(c+h)*radius,2]);
  mesh(buildLoftedFuselage(T,stations,24));
  const panel=(coords,mat)=>{
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(coords.flat(),3));
    g.setIndex([0,1,2,0,2,3]);
    root.add(new T.Mesh(g,mat));
    segment(detail,...coords,coords[0]);
  };
  for(const s of [-1,1]){
    // Windshield facets, belt line, passenger windows and door outlines.
    const nose=(x,h,w)=>[x*half,y+h*radius,s*w*radius];
    panel([nose(.938,.14,0),nose(.93,.12,.46),nose(.87,.48,.61),nose(.87,.55,0)],glass);
    panel([nose(.93,.12,.46),nose(.855,.1,.92),nose(.825,.39,.9),nose(.87,.48,.61)],glass);
    const outer=(x,h)=>[x,y+h*radius,s*(radius*Math.sqrt(1-h*h)+.018)];
    segment(blue,outer(.73*half,-.12),outer(-.61*half,-.12));
    for(let i=0;i<=(wide?37:28);i++){
      const x=half*(.694-1.285*i/(wide?37:28));
      if(i===0||i===(wide?37:28)||i===14){
        const door=[];
        for(const sign of [-1,1])for(let j=0;j<=8;j++)door.push(outer(x+.22*sign,sign*(j*.11-.44)));
        segment(detail,...door,door[0]);
      }else{
        const z=s*(radius+.012);
        segment(blue,[x,y+.06,z],[x,y+.30,z]);
        segment(detail,[x-.055,y+.09,z],[x-.055,y+.27,z]);
      }
    }
    const wy=y-.58*radius;
    mesh(buildAirfoilWing(T,{spanHalf:span,rootChord:half*.44,tipChord:1.13,rootX:half*.24,tipX:-half*.31,rootY:wy,dihedralDeg:5.8,side:s}));
    const tip=-half*.31,h=wy+span*.102;
    panel([[tip,h,s*span],[tip-.94,h,s*span],[tip-1.42,h+(wide?.48:1.42),s*(span+(wide?1.4:.38))],
      [tip-1.09,h+(wide?.48:1.42),s*(span+(wide?1.4:.38))]],glass);
    mesh(buildAirfoilWing(T,{spanHalf:span*.39,rootChord:half*.2,tipChord:.76,rootX:-half*.72,tipX:-half*.96,rootY:y+.34,dihedralDeg:8,side:s}));
    // Underwing pylons, rolled intake lip, fan vanes and stepped exhaust.
    const z=s*span*.355,ex=half*.125,ey=wide?1.55:1.34,r=wide?1.14:.9;
    panel([[ex-.95,ey,z],[ex+1,ey,z],[ex+.46,wy+.46,z],[ex-1.86,wy+.46,z]],skin);
    const rings=[[1.3,.72],[1.24,.96],[.67,1],[-.5,.94],[-1.06,.80],[-1.08,.52],[-1.60,.42],[-1.74,.21]]
      .map(([x,w])=>Array.from({length:24},(_,i)=>new T.Vector3(ex+x*r,ey+Math.sin(i*Math.PI/12)*w*r,z+Math.cos(i*Math.PI/12)*w*r)));
    mesh(loftRings(T,rings));
    for(const [x,w] of [[1.305,.72],[-1.75,.22]]){
      const disk=new T.Mesh(new T.CircleGeometry(w*r,24),rubber);
      disk.position.set(ex+x*r,ey,z);
      disk.rotation.y=Math.sign(x)*Math.PI/2;
      root.add(disk);
    }
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      const fan=(d,t)=>[ex+1.32*r,ey+Math.sin(t)*d*r,z+Math.cos(t)*d*r];
      segment(blue,fan(.14,a),fan(.68,a+.24));
    }
  }
  const fin=new T.ExtrudeGeometry(new T.Shape([[-.52,.38],[-.91,wide?5.9:4.95],[-1,wide?5.9:4.95],[-.96,.45]].map(([x,h])=>new T.Vector2(x*half,y+h))),{depth:.18,bevelEnabled:false});
  fin.translate(0,0,-.09);
  mesh(fin);
  for(const s of [-1,1])segment(blue,[-half*.94,y+.9,s*.11],[-half*.959,y+(wide?5.9:4.95),s*.11]);
  for(const [coords,color] of [[detail,opts.wireHex],[blue,opts.accentHex]]){
    root.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(coords,3)),new T.LineBasicMaterial({color})));
  }
  for(const z of [0,-span*.158,span*.158]){
    const x=z?-half*.105:half*.77;
    const strut=new T.Mesh(new T.CylinderGeometry(.085,.085,1.7,8),glass);
    strut.position.set(x,1.04,z);gear.add(strut);
    const r=z?.36:.26;
    for(const track of [-.15,.15])for(const axle of (wide&&z?[-.4,.4]:[0])){
      const tire=new T.Mesh(new T.CylinderGeometry(r,r,.22,16),rubber);
      tire.rotation.x=Math.PI/2;tire.position.set(x+axle,r,z+track);
      gear.add(tire);
    }
  }
  batchPanels(T,gear);
  root.add(gear);
  const lights=addFaaLights(T,root,glows,{wingX:-half*.31,wingY:y-.58*radius+span*.102,wingZ:span,tailX:-half*.95,tailY:y+(wide?5.4:4.45),noseX:half*.91,noseY:y-.6,scale:1.35});
  return {root,lights,span:2*span,pose({gearDown=true}={}){gear.visible=gearDown}};
}

// Flatten the fixed panels into one surface draw and two ink draws. Moving
// assemblies, lights and the Skyhawk's articulated parts keep their pivots.
function batchPanels(T,root){
  const positions=[],colors=[],ink=[],tint=[];
  for(const m of [...root.children]){
    if(m.isSprite||(!m.isMesh&&!m.isLineSegments)||m.material.transparent&&m.isMesh)continue;
    m.updateMatrix();
    const g=m.geometry;
    const append=(geo,buffer)=>{
      const a=geo.attributes.position,p=new T.Vector3();
      for(let i=0;i<(geo.index?.count??a.count);i++){
        p.fromBufferAttribute(a,geo.index?geo.index.getX(i):i).applyMatrix4(m.matrix);
        buffer.push(p.x,p.y,p.z);
        if(buffer===positions)colors.push(...m.material.color.toArray());
      }
    };
    if(m.isLineSegments)append(g,m.material.color.r<.45?tint:ink);
    else{
      append(g,positions);
      if(!g.userData.contours && !g.type.startsWith("Extrude")){
        const edges=new T.EdgesGeometry(g,g.type==="SphereGeometry"?19:32);
        append(edges,ink);
        edges.dispose();
      }
    }
    root.remove(m);
    g.dispose();
  }
  const geometry=a=>new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(a,3));
  const shell=geometry(positions).setAttribute("color",new T.Float32BufferAttribute(colors,3));
  root.add(new T.Mesh(shell,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,toneMapped:false})));
  for(const [a,color,opacity] of [[ink,0xc9dbf1,.76],[tint,0xffbc55,.95]])if(a.length)
    root.add(new T.LineSegments(geometry(a),new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false})));
}

export function buildAircraftModel(T,kind="c172",glows,options={}){
  const model=assemble(T,kind,glows,{...options,skinHex:0x111c2d,wireHex:0xd0def1,accentHex:0xffad42});
  if(kind!=="c172" && model.root.children.some(c=>c.isLineSegments))batchPanels(T,model.root);
  model.span??=kind==="jet"?11.7:8.7;
  return model;
}
