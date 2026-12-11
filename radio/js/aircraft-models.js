// High-Polygon Shaded + Technical-Wireframe 3D Aircraft Models for Squawk School Radio Trainer.
// All models share the exact local coordinate convention of c172-model.js:
//   +X = nose forward, +Y = up (ground y = 0), +Z = right wing.
// Supports 4 authentic aircraft classes:
//   - "c172"    : Cessna 172S Skyhawk (high-poly lofted Squawk School model + shaded skin & prop blur)
//   - "lowwing" : Tapered low-wing GA single (Piper Cherokee / Mooney / V-tail Beechcraft Bonanza)
//   - "cub"     : Classic Piper J-3 Yellow Cub (high strut-braced wings, rounded tail, taildragger gear)
//   - "jet"     : Sleek Business / Regional Jet (Citation / Embraer / Express at KSQR Class C)

import { buildPlane } from "../../js/viz/c172-model.js?v=92292a31c7";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

function loftRings(THREE, rings, closed = true, caps = true) {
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
  return loftRings(THREE, rings, true, true);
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
    sp.scale.set(sz * scale, sz * scale, 1);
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
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), edgeMat);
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
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    metalness: 0.28,
    roughness: 0.42,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: wireHex, transparent: true, opacity: isPlayer ? 0.88 : 0.85 });
  const accMat = new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.95 });
  const INKLESS = new Set(["fuel", "propDim", "engine"]);

  // Upgrade every face mesh on the C172S from flat black to smoothly shaded PBR skin!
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
      opacity: 0.18,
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
  const vTail = Boolean(opts.vTail);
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
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.35, roughness: 0.4 });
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

  // Side livery stripe
  const stripeGeo = new THREE.BoxGeometry(4.4, 0.12, 1.22);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(-0.5, 1.0, 0);
  root.add(stripe);

  // Tapered low-mounted NACA airfoil wings with 5.5° upward dihedral!
  for (const side of [1, -1]) {
    const wg = buildAirfoilWing(THREE, {
      spanHalf: 4.35,
      rootChord: 1.55,
      tipChord: 0.88,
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
      new THREE.Vector2(-3.75, 2.48),
      new THREE.Vector2(-4.22, 2.42),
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
    const pant = new THREE.Mesh(new THREE.SphereGeometry(gr * 0.9, 12, 8), accentMat);
    pant.scale.set(2.1, 0.78, 0.55);
    pant.position.set(gx - 0.04, gr + 0.05, gz);
    root.add(leg, tire, pant);
  }

  const prop = buildPropAssembly(THREE, { x: 2.38, y: 1.0, radius: 0.78, blades: vTail ? 3 : 2, accentHex });
  root.add(prop.group);

  const lights = addFaaLights(THREE, root, glows, {
    wingX: 0.08,
    wingY: 1.14,
    wingZ: 4.38,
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
    emissive: 0xfacc15,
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
    const pB = new THREE.Vector3(0.05, 1.74, side * 2.3);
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
    leg.position.set(0.62, 0.56, side * 0.62);
    leg.rotation.x = side * 0.35;
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0.62, 0.35, side * 0.86);
    root.add(leg, tire);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 10), tireMat);
  tailWheel.rotation.x = Math.PI / 2;
  tailWheel.position.set(-3.72, 0.14, 0);
  root.add(tailWheel);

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
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.4, roughness: 0.32 });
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

  // Subtle illuminated cabin windows along both sides
  const winMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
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

    // Blended winglet
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.08), accentMat);
    wl.position.set(-2.05, 1.98, side * 5.84);
    wl.rotation.z = -0.35;
    wl.rotation.x = side * -0.18;
    root.add(wl);
  }

  // Twin rear-mounted turbofan engine nacelles
  const intakeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.2 });
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.55 });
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
    eng.add(nac, lip, core);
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

export function buildAircraftModel(THREE, kind = "c172", glows, opts = {}) {
  switch (kind) {
    case "bonanza":
      return buildLowWingModel(THREE, glows, { ...opts, vTail: true });
    case "lowwing":
    case "cherokee":
    case "mooney":
      return buildLowWingModel(THREE, glows, { ...opts, vTail: false });
    case "cub":
      return buildCubModel(THREE, glows, opts);
    case "jet":
      return buildJetModel(THREE, glows, opts);
    case "c172":
    default:
      return buildSkyhawkModel(THREE, glows, opts);
  }
}
