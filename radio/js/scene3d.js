// 3D Airport + Wireframe Cessna 172S Engine for Squawk School Radio Trainer.
// Matches Squawk School's dark aesthetic (#0A0A0B tarmac, #F2F1EC wireframe, #3B82F6 accent)
// while keeping FAA-accurate colors on airport markings and signs ("color is the message").

import * as THREE from "three";
import { buildPlane } from "../../js/viz/c172-model.js?v=062634110c";

const BG = 0x0a0a0b;
const INK = 0xf2f1ec;
const ACC = 0x3b82f6;
const YELLOW = 0xeab308;
const RED = 0xdc2626;
const AMBER = 0xf59e0b;
const D2R = Math.PI / 180;

function hdgToRotY(hdg) {
  return (90 - hdg) * D2R;
}

function hdgToVec(hdg) {
  const r = hdg * D2R;
  return new THREE.Vector3(Math.sin(r), 0, -Math.cos(r));
}

function lerpAngleDeg(a, b, t) {
  let d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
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

function buildSignMesh(sign) {
  const g = new THREE.Group();
  const isHold = sign.type === "hold";
  const isLoc = sign.type === "loc";
  const hasLoc = Boolean(sign.loc);

  const panelW = hasLoc ? 11.5 : isLoc ? 5.2 : 8.8;
  const panelH = 4.2;

  const tex = makeCanvasTexture(512, 192, (ctx, w, h) => {
    if (isHold && hasLoc) {
      // Split sign: Black/Yellow location left, Red/White mandatory hold right (AIM 2-3-8)
      const split = Math.round(w * 0.34);
      ctx.fillStyle = "#111114";
      ctx.fillRect(0, 0, split, h);
      ctx.strokeStyle = "#eab308";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, split - 16, h - 16);
      ctx.fillStyle = "#eab308";
      ctx.font = "800 110px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sign.loc, split / 2, h / 2 + 4);

      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(split, 0, w - split, h);
      ctx.strokeStyle = "#f2f1ec";
      ctx.lineWidth = 8;
      ctx.strokeRect(split + 6, 8, w - split - 14, h - 16);
      ctx.fillStyle = "#f2f1ec";
      ctx.font = "800 104px Inter, system-ui, sans-serif";
      ctx.fillText(sign.text, split + (w - split) / 2, h / 2 + 4);
    } else if (isHold) {
      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#f2f1ec";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = "#f2f1ec";
      ctx.font = "800 108px Inter, system-ui, sans-serif";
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
      // Direction sign: yellow background, black text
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

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(panelW, panelH, 0.7),
    [
      new THREE.MeshBasicMaterial({ color: 0x1e2025 }),
      new THREE.MeshBasicMaterial({ color: 0x1e2025 }),
      new THREE.MeshBasicMaterial({ color: 0x1e2025 }),
      new THREE.MeshBasicMaterial({ color: 0x1e2025 }),
      new THREE.MeshBasicMaterial({ map: tex }),
      new THREE.MeshBasicMaterial({ map: tex }),
    ]
  );
  body.position.y = panelH / 2 + 1.1;
  g.add(body);

  // Legs
  const legMat = new THREE.MeshBasicMaterial({ color: 0x3f434c });
  for (const sx of [-panelW * 0.34, panelW * 0.34]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), legMat);
    leg.position.set(sx, 0.6, 0);
    g.add(leg);
  }

  g.position.set(sign.x, 0, sign.z);
  g.rotation.y = sign.angle || 0;
  return g;
}

function buildTrafficAircraft(color = AMBER) {
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x111216 });
  const addBox = (w, h, d, x, y, z) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, bodyMat);
    mesh.position.set(x, y, z);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat);
    edges.position.set(x, y, z);
    g.add(mesh, edges);
  };
  // Stylized Cessna/Cherokee silhouette oriented +X forward
  addBox(6.8, 1.5, 1.5, 0, 1.6, 0);        // fuselage
  addBox(1.8, 0.25, 10.5, 0.4, 2.35, 0);   // wing
  addBox(1.1, 0.2, 3.6, -2.9, 1.8, 0);     // hstab
  addBox(1.2, 2.1, 0.2, -2.8, 2.6, 0);     // vertical fin
  // Beacon dot on top
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 8, 8),
    new THREE.MeshBasicMaterial({ color })
  );
  dot.position.set(0.4, 3.1, 0);
  g.add(dot);
  return { group: g, beacon: dot };
}

function buildAirportGeometry(airport) {
  const root = new THREE.Group();

  // Subtle ground grid (never competes with markings)
  const grid = new THREE.GridHelper(900, 60, 0x262830, 0x17181d);
  grid.position.y = -0.08;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  root.add(grid);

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

  // Aprons / Ramps / Run-up pads
  for (const ap of airport.aprons || []) {
    const pad = flatRect(ap.w, ap.h, ap.nonMovement ? 0x121318 : 0x16181e, 0.01);
    pad.position.set(ap.x, 0.01, ap.z);
    root.add(pad);

    // Subtle perimeter outline
    const pts = [
      new THREE.Vector3(ap.x - ap.w / 2, 0.06, ap.z - ap.h / 2),
      new THREE.Vector3(ap.x + ap.w / 2, 0.06, ap.z - ap.h / 2),
      new THREE.Vector3(ap.x + ap.w / 2, 0.06, ap.z + ap.h / 2),
      new THREE.Vector3(ap.x - ap.w / 2, 0.06, ap.z + ap.h / 2),
      new THREE.Vector3(ap.x - ap.w / 2, 0.06, ap.z - ap.h / 2),
    ];
    root.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x3b3e47, transparent: true, opacity: 0.7 })
      )
    );
  }

  // Taxiways + Yellow Centerlines + Blue Edge Markers
  const blueMarkerGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.9, 6);
  const blueMarkerMat = new THREE.MeshBasicMaterial({ color: ACC });

  for (const twy of airport.taxiways || []) {
    const w = twy.width || 12;
    for (const [x1, z1, x2, z2] of twy.segments) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;

      const pav = flatRect(w, len + w * 0.5, 0x15171d, 0.02);
      pav.position.set(cx, 0.02, cz);
      pav.rotation.z = ang;
      root.add(pav);

      // Continuous FAA yellow taxiway centerline
      const cl = flatRect(0.65, len, YELLOW, 0.06, 0.92);
      cl.position.set(cx, 0.06, cz);
      cl.rotation.z = ang;
      root.add(cl);

      // Double yellow edge lines
      for (const sd of [-1, 1]) {
        const off = sd * (w / 2 - 0.55);
        const nx = (dz / len) * off;
        const nz = (-dx / len) * off;
        const edge = flatRect(0.35, len, YELLOW, 0.05, 0.45);
        edge.position.set(cx + nx, 0.05, cz + nz);
        edge.rotation.z = ang;
        root.add(edge);
      }

      // Blue taxiway edge lights every ~26 units
      const count = Math.floor(len / 26);
      for (let i = 1; i < count; i++) {
        const u = i / count;
        const px = x1 + dx * u;
        const pz = z1 + dz * u;
        // Skip markers that sit inside any runway corridor
        const inRwy = (airport.runways || []).some((r) => {
          const minX = Math.min(r.x1, r.x2) - r.width / 2 - 2;
          const maxX = Math.max(r.x1, r.x2) + r.width / 2 + 2;
          const minZ = Math.min(r.z1, r.z2) - r.width / 2 - 2;
          const maxZ = Math.max(r.z1, r.z2) + r.width / 2 + 2;
          return px >= minX && px <= maxX && pz >= minZ && pz <= maxZ;
        });
        if (inRwy) continue;
        for (const sd of [-1, 1]) {
          const off = sd * (w / 2 + 1.1);
          const m = new THREE.Mesh(blueMarkerGeo, blueMarkerMat);
          m.position.set(px + (dz / len) * off, 0.45, pz + (-dx / len) * off);
          root.add(m);
        }
      }
    }
  }

  // Non-movement area boundary line (solid on ramp side, dashed on movement side)
  for (const nmb of airport.nonMovementLines || []) {
    const len = Math.hypot(nmb.x2 - nmb.x1, nmb.z2 - nmb.z1);
    const cx = (nmb.x1 + nmb.x2) / 2;
    const cz = (nmb.z1 + nmb.z2) / 2;
    const solid = flatRect(len, 0.55, YELLOW, 0.08, 0.9);
    solid.position.set(cx, 0.08, cz + 0.6);
    root.add(solid);
    for (let x = nmb.x1 + 1; x < nmb.x2 - 1; x += 4.2) {
      const dash = flatRect(2.2, 0.55, YELLOW, 0.08, 0.9);
      dash.position.set(x + 1.1, 0.08, cz - 0.6);
      root.add(dash);
    }
  }

  // Runways (drawn slightly above taxiways so intersections read cleanly)
  for (const rwy of airport.runways || []) {
    const dx = rwy.x2 - rwy.x1;
    const dz = rwy.z2 - rwy.z1;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz); // local +Z along (x1->x2, z1->z2)
    const cx = (rwy.x1 + rwy.x2) / 2;
    const cz = (rwy.z1 + rwy.z2) / 2;
    const w = rwy.width || 24;

    const rGroup = new THREE.Group();
    rGroup.position.set(cx, 0, cz);
    rGroup.rotation.y = ang;
    root.add(rGroup);

    // Asphalt surface
    const surf = flatRect(w, len, 0x1d2027, 0.04);
    rGroup.add(surf);

    // White runway edge stripes
    for (const sd of [-1, 1]) {
      const edge = flatRect(0.75, len - 2, INK, 0.07, 0.82);
      edge.position.set(sd * (w / 2 - 1.1), 0.07, 0);
      rGroup.add(edge);
    }

    // Dashed white centerline
    for (let z = -len / 2 + 28; z < len / 2 - 28; z += 18) {
      const dash = flatRect(0.8, 10, INK, 0.07, 0.88);
      dash.position.set(0, 0.07, z);
      rGroup.add(dash);
    }

    // Threshold piano keys + Runway numbers at both ends
    const endConfigs = [
      { label: rwy.ends[0], zSign: -1, flip: false },
      { label: rwy.ends[1], zSign: 1, flip: true },
    ];
    for (const ec of endConfigs) {
      const zThresh = ec.zSign * (len / 2 - 7);
      // Piano keys (6 white stripes)
      for (const kx of [-8.2, -5.4, -2.6, 2.6, 5.4, 8.2]) {
        if (Math.abs(kx) > w / 2 - 2.2) continue;
        const bar = flatRect(1.3, 9.5, INK, 0.08, 0.88);
        bar.position.set(kx, 0.08, zThresh);
        rGroup.add(bar);
      }

      // Runway number texture
      const numTex = makeCanvasTexture(256, 256, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = "#f2f1ec";
        ctx.font = "800 156px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ec.label, cw / 2, ch / 2);
      });
      const numMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshBasicMaterial({ map: numTex, transparent: true, opacity: 0.92, depthWrite: false })
      );
      numMesh.rotation.x = -Math.PI / 2;
      if (ec.flip) numMesh.rotation.z = Math.PI;
      numMesh.position.set(0, 0.09, ec.zSign * (len / 2 - 22));
      rGroup.add(numMesh);
    }
  }

  // Runway Holding Position Markings (2 solid on taxiway side + 2 dashed on runway side + enhanced centerline)
  for (const hl of airport.holdLines || []) {
    const hg = new THREE.Group();
    hg.position.set(hl.x, 0, hl.z);
    hg.rotation.y = hl.angle || 0; // local -Z faces the runway, +Z faces approaching aircraft
    root.add(hg);

    const hw = hl.width || 12;
    // Two solid yellow lines (on approaching / +Z side)
    for (const oz of [1.1, 0.35]) {
      const l = flatRect(hw - 0.8, 0.42, YELLOW, 0.1, 0.98);
      l.position.set(0, 0.1, oz);
      hg.add(l);
    }
    // Two dashed yellow lines (on runway / -Z side)
    for (const oz of [-0.35, -1.1]) {
      for (let x = -hw / 2 + 1.2; x < hw / 2 - 1.2; x += 2.4) {
        const d = flatRect(1.3, 0.42, YELLOW, 0.1, 0.98);
        d.position.set(x + 0.6, 0.1, oz);
        hg.add(d);
      }
    }
    // Enhanced taxiway centerline (yellow dashes flanking centerline before hold bar)
    for (const ox of [-1.5, 1.5]) {
      for (let z = 3.2; z < 16; z += 4.2) {
        const d = flatRect(0.45, 2.4, YELLOW, 0.09, 0.85);
        d.position.set(ox, 0.09, z);
        hg.add(d);
      }
    }
    // Surface-painted red hold-short box left of centerline
    const spsTex = makeCanvasTexture(256, 128, (ctx, cw, ch) => {
      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = "#f2f1ec";
      ctx.font = "800 72px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hl.rwy, cw / 2, ch / 2 + 2);
    });
    const sps = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 2.8),
      new THREE.MeshBasicMaterial({ map: spsTex, depthWrite: false })
    );
    sps.rotation.x = -Math.PI / 2;
    sps.position.set(-2.6, 0.095, 4.6);
    hg.add(sps);
  }

  // 3D FAA Signs
  for (const sign of airport.signs || []) {
    root.add(buildSignMesh(sign));
  }

  // Buildings, Tower, Hangars, Segmented Circle, Windsock
  const bldgFill = new THREE.MeshBasicMaterial({ color: 0x0e0f13 });
  const bldgEdge = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.35 });
  const accEdge = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.85 });
  let beaconObj = null;

  for (const b of airport.buildings || []) {
    if (b.type === "tower") {
      const tg = new THREE.Group();
      tg.position.set(b.x, 0, b.z);
      const shaftGeo = new THREE.CylinderGeometry(3.2, 4.4, 24, 8);
      const shaft = new THREE.Mesh(shaftGeo, bldgFill);
      shaft.position.y = 12;
      const shaftE = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeo), bldgEdge);
      shaftE.position.y = 12;

      const cabGeo = new THREE.CylinderGeometry(6.2, 4.6, 6.5, 8);
      const cab = new THREE.Mesh(cabGeo, new THREE.MeshBasicMaterial({ color: 0x101828 }));
      cab.position.y = 27.2;
      const cabE = new THREE.LineSegments(new THREE.EdgesGeometry(cabGeo), accEdge);
      cabE.position.y = 27.2;

      const roofGeo = new THREE.CylinderGeometry(6.6, 6.6, 1.2, 8);
      const roof = new THREE.Mesh(roofGeo, bldgFill);
      roof.position.y = 31;
      const roofE = new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo), bldgEdge);
      roofE.position.y = 31;

      // Rotating airport beacon on tower roof
      beaconObj = new THREE.Group();
      beaconObj.position.y = 33;
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      b1.position.x = 1.1;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), new THREE.MeshBasicMaterial({ color: INK }));
      b2.position.x = -1.1;
      beaconObj.add(b1, b2);

      tg.add(shaft, shaftE, cab, cabE, roof, roofE, beaconObj);
      root.add(tg);
    } else if (b.type === "hangar") {
      const hg = new THREE.Group();
      hg.position.set(b.x, 0, b.z);
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const mesh = new THREE.Mesh(geo, bldgFill);
      mesh.position.y = b.h / 2;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), bldgEdge);
      edges.position.y = b.h / 2;
      hg.add(mesh, edges);
      root.add(hg);
    } else if (b.type === "segcircle") {
      const sg = new THREE.Group();
      sg.position.set(b.x, 0.08, b.z);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const seg = flatRect(1.4, 3.6, INK, 0.08, 0.72);
        seg.position.set(Math.cos(a) * 11, 0.08, Math.sin(a) * 11);
        seg.rotation.z = -a;
        sg.add(seg);
      }
      root.add(sg);
    } else if (b.type === "windsock") {
      const wg = new THREE.Group();
      wg.position.set(b.x, 0, b.z);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.3, 12, 6),
        new THREE.MeshBasicMaterial({ color: 0x9ca3af })
      );
      pole.position.y = 6;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 6.2, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
      );
      cone.rotation.z = Math.PI / 2;
      cone.position.set(3.2, 11.4, 0);
      wg.add(pole, cone);
      root.add(wg);
    }
  }

  return { root, beaconObj };
}

export function createAirportScene(container, airport) {
  const canvas = document.createElement("canvas");
  container.prepend(canvas);

  const isPhone = matchMedia("(max-width: 760px)").matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isPhone,
    alpha: false,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setClearColor(BG, 1);
  renderer.debug.checkShaderErrors = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(BG, 0.00115);

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.5, 1600);

  // Airport geometry
  const env = buildAirportGeometry(airport);
  scene.add(env.root);

  // Player's wireframe Cessna 172S (from Squawk School's c172-model.js!)
  const planeData = buildPlane(THREE);
  const inkMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.78 });
  const accMat = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.95 });
  const INKLESS = new Set(["fuel", "propDim", "engine"]);

  for (const [name, part] of Object.entries(planeData.parts)) {
    if (INKLESS.has(name)) continue;
    const mat = name === "propeller" ? accMat : inkMat;
    part.subs.forEach((sb) => {
      if (!sb.segs.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(sb.segs, 3));
      sb.obj.add(new THREE.LineSegments(geo, mat));
    });
  }

  const planeWrap = new THREE.Group();
  // Scale C172S (36 ft span) so it reads cleanly against our 12-unit taxiways & 24-unit runways
  planeData.root.scale.setScalar(0.24);
  planeWrap.add(planeData.root);

  // Subtle taxi light beam ahead of the nose
  const beamGeo = new THREE.ConeGeometry(4.5, 18, 12, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(10.5, 0.45, 0);
  const beamMesh = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: ACC,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  planeWrap.add(beamMesh);
  scene.add(planeWrap);

  // Guided route highlight ribbon (toggled in Guided mode)
  let routeLine = null;
  function setRouteHint(nodeIds = []) {
    if (routeLine) {
      scene.remove(routeLine);
      routeLine.geometry.dispose();
      routeLine.material.dispose();
      routeLine = null;
    }
    if (!nodeIds || nodeIds.length < 2) return;
    const pts = nodeIds
      .map((id) => airport.nodes[id])
      .filter(Boolean)
      .map((n) => new THREE.Vector3(n.x, Math.max(0.35, n.y), n.z));
    if (pts.length < 2) return;
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.85 });
    routeLine = new THREE.Line(geo, mat);
    scene.add(routeLine);
  }

  // AI Traffic aircraft
  const aiTraffic = [];
  function setTraffic(list = []) {
    while (aiTraffic.length) {
      const old = aiTraffic.pop();
      scene.remove(old.mesh.group);
    }
    for (const t of list) {
      const mesh = buildTrafficAircraft(t.color || AMBER);
      mesh.group.position.set(t.x, t.y || 0, t.z);
      mesh.group.rotation.y = hdgToRotY(t.hdg || 0);
      scene.add(mesh.group);
      aiTraffic.push({ ...t, mesh, basePos: new THREE.Vector3(t.x, t.y || 0, t.z) });
    }
  }

  // Plane state & path animation
  const state = {
    x: 0, y: 0, z: 0,
    hdg: 0,
    pitch: 0,
    bank: 0,
    propAngle: 0,
    wheelDist: 0,
    steer: 0,
    camMode: "chase", // "chase" | "overhead" | "cockpit"
    moving: false,
    onGround: true,
    incursionFlash: 0,
  };

  let activeAnim = null;
  const camPos = new THREE.Vector3(0, 22, 40);
  const camLook = new THREE.Vector3(0, 2, 0);
  let camSnapped = false;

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
    state.onGround = Boolean(n.ground);
    beamMesh.visible = state.onGround;
    camSnapped = false;
    syncPlaneTransform();
  }

  function animateToNodes(nodeIds, { durationMs = 2600, onDone = null } = {}) {
    const waypoints = [
      { x: state.x, y: state.y, z: state.z, hdg: state.hdg, ground: state.onGround },
      ...nodeIds.map((id) => airport.nodes[id]).filter(Boolean),
    ];
    if (waypoints.length < 2) {
      if (onDone) onDone();
      return;
    }

    // Compute cumulative segment distances for smooth constant-feel travel
    const segs = [];
    let totalDist = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const d = Math.hypot(b.x - a.x, (b.y || 0) - (a.y || 0), b.z - a.z);
      segs.push({ a, b, d: Math.max(d, 1), start: totalDist });
      totalDist += Math.max(d, 1);
    }

    state.moving = true;
    activeAnim = {
      segs,
      totalDist,
      t0: performance.now(),
      dur: durationMs,
      onDone,
    };
  }

  function setCamMode(mode) {
    state.camMode = mode;
  }

  function flashIncursion() {
    state.incursionFlash = 1.0;
  }

  function syncPlaneTransform() {
    planeWrap.position.set(state.x, state.y, state.z);
    planeWrap.rotation.order = "YXZ";
    planeWrap.rotation.y = hdgToRotY(state.hdg);
    planeWrap.rotation.z = state.pitch * D2R;
    planeWrap.rotation.x = state.bank * D2R;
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

  // Single rAF loop
  let rafId = null;
  let lastT = performance.now();
  let destroyed = false;

  function step(now) {
    rafId = null;
    if (destroyed) return;
    if (document.hidden) return;

    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // Propeller always idling/spinning
    const propSpeed = state.onGround ? (state.moving ? 22 : 13) : 34;
    state.propAngle += dt * propSpeed;

    // Rotate tower beacon
    if (env.beaconObj) env.beaconObj.rotation.y += dt * 1.4;

    // Animate AI traffic gently along their heading if airborne
    for (const t of aiTraffic) {
      if (t.speed) {
        const fwd = hdgToVec(t.hdg || 0);
        t.mesh.group.position.addScaledVector(fwd, dt * t.speed);
        // Loop softly if they fly far out
        if (t.mesh.group.position.distanceTo(t.basePos) > 220) {
          t.mesh.group.position.copy(t.basePos);
        }
      }
      if (t.mesh.beacon) {
        t.mesh.beacon.visible = Math.sin(now * 0.008) > -0.2;
      }
    }

    // Active path movement
    if (activeAnim) {
      const uRaw = (now - activeAnim.t0) / activeAnim.dur;
      const u = Math.min(1, Math.max(0, uRaw));
      // Smooth ease-in-out
      const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const dist = eased * activeAnim.totalDist;

      let seg = activeAnim.segs[activeAnim.segs.length - 1];
      for (const s of activeAnim.segs) {
        if (dist <= s.start + s.d) {
          seg = s;
          break;
        }
      }
      const localU = Math.min(1, Math.max(0, (dist - seg.start) / seg.d));
      const nx = seg.a.x + (seg.b.x - seg.a.x) * localU;
      const ny = (seg.a.y || 0) + ((seg.b.y || 0) - (seg.a.y || 0)) * localU;
      const nz = seg.a.z + (seg.b.z - seg.a.z) * localU;

      const moved = Math.hypot(nx - state.x, nz - state.z);
      state.wheelDist += moved * 2.5;

      // Compute travel heading along segment, blending smoothly to destination heading near the end
      const dx = seg.b.x - seg.a.x;
      const dz = seg.b.z - seg.a.z;
      const travelHdg = Math.hypot(dx, dz) > 1
        ? ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360
        : seg.b.hdg;
      const targetHdg = localU > 0.78 && seg === activeAnim.segs[activeAnim.segs.length - 1]
        ? lerpAngleDeg(travelHdg, seg.b.hdg, (localU - 0.78) / 0.22)
        : travelHdg;

      const hdgDiff = ((targetHdg - state.hdg + 540) % 360) - 180;
      state.hdg = lerpAngleDeg(state.hdg, targetHdg, Math.min(1, dt * 7.5));
      state.steer = Math.max(-0.28, Math.min(0.28, -hdgDiff * 0.012));

      // Pitch & bank when climbing/descending/turning in flight
      const dy = (seg.b.y || 0) - (seg.a.y || 0);
      state.onGround = ny < 0.8;
      beamMesh.visible = state.onGround;
      const targetPitch = state.onGround ? 0 : Math.max(-9, Math.min(12, dy * 0.22));
      const targetBank = state.onGround ? 0 : Math.max(-22, Math.min(22, hdgDiff * 0.45));
      state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 5);
      state.bank += (targetBank - state.bank) * Math.min(1, dt * 5);

      state.x = nx;
      state.y = ny;
      state.z = nz;

      if (u >= 1) {
        const done = activeAnim.onDone;
        const last = activeAnim.segs[activeAnim.segs.length - 1].b;
        state.x = last.x;
        state.y = last.y || 0;
        state.z = last.z;
        state.hdg = last.hdg;
        state.pitch = 0;
        state.bank = 0;
        state.steer = 0;
        state.moving = false;
        state.onGround = Boolean(last.ground);
        beamMesh.visible = state.onGround;
        activeAnim = null;
        if (done) done();
      }
    } else {
      state.steer *= Math.max(0, 1 - dt * 8);
      state.pitch *= Math.max(0, 1 - dt * 6);
      state.bank *= Math.max(0, 1 - dt * 6);
    }

    syncPlaneTransform();
    planeData.pose({
      prop: state.propAngle,
      wheel: state.wheelDist,
      wheelN: state.wheelDist,
      steer: state.steer,
      rud: state.steer * 0.8,
      flap: !state.onGround && state.y < 32 ? 0.35 : 0,
    });

    // Camera follow
    const fwd = hdgToVec(state.hdg);
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (state.camMode === "overhead") {
      desiredPos.set(state.x * 0.35, state.onGround ? 275 : 350, state.z * 0.35 + 150);
      desiredLook.set(state.x * 0.35, 0, state.z * 0.35 - 10);
    } else if (state.camMode === "cockpit") {
      desiredPos.set(
        state.x + fwd.x * 1.6,
        state.y + 3.2,
        state.z + fwd.z * 1.6
      );
      desiredLook.set(
        state.x + fwd.x * 46,
        state.y + (state.onGround ? 1.8 : -2),
        state.z + fwd.z * 46
      );
    } else {
      // Chase 3/4 view (generous framing of C172S + taxiway signs ahead)
      const back = state.onGround ? 30 : 40;
      const height = state.onGround ? 14 : 19;
      const ahead = state.onGround ? 26 : 34;
      desiredPos.set(
        state.x - fwd.x * back,
        state.y + height,
        state.z - fwd.z * back
      );
      desiredLook.set(
        state.x + fwd.x * ahead,
        Math.max(0.5, state.y + (state.onGround ? 1.5 : -6)),
        state.z + fwd.z * ahead
      );
    }

    if (!camSnapped) {
      camPos.copy(desiredPos);
      camLook.copy(desiredLook);
      camSnapped = true;
    } else {
      const k = Math.min(1, dt * 4.5);
      camPos.lerp(desiredPos, k);
      camLook.lerp(desiredLook, k);
    }

    camera.position.copy(camPos);
    camera.lookAt(camLook);

    // Subtle red flash tint on runway incursion
    if (state.incursionFlash > 0) {
      state.incursionFlash = Math.max(0, state.incursionFlash - dt * 1.4);
      const r = Math.round(10 + state.incursionFlash * 45);
      renderer.setClearColor((r << 16) | (10 << 8) | 11, 1);
    } else {
      renderer.setClearColor(BG, 1);
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(step);
  }

  function kick() {
    if (!destroyed && !rafId && !document.hidden) {
      lastT = performance.now();
      rafId = requestAnimationFrame(step);
    }
  }

  const onVis = () => {
    if (!document.hidden) kick();
  };
  document.addEventListener("visibilitychange", onVis);
  kick();

  return {
    placeAtNode,
    animateToNodes,
    setCamMode,
    setRouteHint,
    setTraffic,
    flashIncursion,
    getState: () => ({ ...state }),
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      renderer.dispose();
      canvas.remove();
    },
  };
}
