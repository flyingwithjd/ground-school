// 3D Airport + Wireframe Cessna 172S Engine for Squawk School Radio Trainer (v2 Polished).
// Pure dark Squawk School aesthetic (#0A0A0B tarmac, #F2F1EC wireframe, #3B82F6 accent) elevated with
// realistic FAA lighting: PAPI-4, green/red runway thresholds, pulsing amber wig-wags at hold-short bars,
// glowing blue taxiway edge lights, 3D sky traffic pattern corridor, animated windsock, horizon city lights,
// and full FAA nav/beacon/strobe lighting on your wireframe Cessna 172S.

import * as THREE from "three";
import { buildPlane } from "../../js/viz/c172-model.js?v=fc90544045";

const BG = 0x0a0a0b;
const INK = 0xf2f1ec;
const ACC = 0x3b82f6;
const YELLOW = 0xeab308;
const AMBER = 0xf59e0b;
const RED = 0xef4444;
const GREEN = 0x22c55e;
const D2R = Math.PI / 180;

function hdgToRotY(hdg) {
  return (90 - hdg) * D2R;
}

function hdgToVec(hdg) {
  const r = hdg * D2R;
  return new THREE.Vector3(Math.sin(r), 0, -Math.cos(r));
}

function lerpAngleDeg(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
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

// Reusable soft additive radial glow sprite texture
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

function buildSignMesh(sign) {
  const g = new THREE.Group();
  const isHold = sign.type === "hold";
  const isLoc = sign.type === "loc";
  const hasLoc = Boolean(sign.loc);

  const panelW = hasLoc ? 11.5 : isLoc ? 5.2 : 8.8;
  const panelH = 4.2;

  const tex = makeCanvasTexture(512, 192, (ctx, w, h) => {
    if (isHold && hasLoc) {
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

function buildTrafficAircraft(glowAmber, glowRed, glowGreen) {
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: AMBER, transparent: true, opacity: 0.92 });
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x111216 });
  const addBox = (w, h, d, x, y, z) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, bodyMat);
    mesh.position.set(x, y, z);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat);
    edges.position.set(x, y, z);
    g.add(mesh, edges);
  };
  addBox(6.8, 1.5, 1.5, 0, 1.6, 0);
  addBox(1.8, 0.25, 10.8, 0.4, 2.35, 0);
  addBox(1.1, 0.2, 3.6, -2.9, 1.8, 0);
  addBox(1.2, 2.1, 0.2, -2.8, 2.6, 0);

  // Subtle wingtip nav lights + flashing beacon so traffic pops against the dark sky
  const mkSp = (tex, sz, x, y, z) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(sz, sz, 1);
    sp.position.set(x, y, z);
    g.add(sp);
    return sp;
  };
  mkSp(glowRed, 3.2, 0.4, 2.4, -5.5);
  mkSp(glowGreen, 3.2, 0.4, 2.4, 5.5);
  const beacon = mkSp(glowAmber, 4.4, -2.8, 3.8, 0);

  return { group: g, beacon };
}

function buildAirportGeometry(airport, glows) {
  const root = new THREE.Group();
  const wigwags = [];
  const windsocks = [];
  let beaconObj = null;

  const makeLight = (tex, x, y, z, size = 3.2, op = 0.85) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.scale.set(size, size, 1);
    sp.position.set(x, y, z);
    return sp;
  };

  // Technical dark grid + subtle airport range rings (gives scale and radar-chart vibe)
  const grid = new THREE.GridHelper(1100, 68, 0x262934, 0x15171d);
  grid.position.y = -0.1;
  grid.material.transparent = true;
  grid.material.opacity = 0.48;
  root.add(grid);

  for (const r of [260, 440]) {
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, -0.02, Math.sin(a) * r));
    }
    root.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.1 })
      )
    );
  }

  // Distant twilight horizon dome + faint low-poly ridge silhouette + subtle star/city lights
  const ridgePts = [];
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const r = 740;
    const h = 14 + Math.sin(a * 5) * 9 + Math.cos(a * 11 + 1.2) * 6 + Math.sin(a * 19) * 3.5;
    ridgePts.push(new THREE.Vector3(Math.cos(a) * r, Math.max(2, h), Math.sin(a) * r));
  }
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ridgePts),
      new THREE.LineBasicMaterial({ color: 0x2a3548, transparent: true, opacity: 0.55 })
    )
  );

  // Subtle twilight horizon band behind the ridge
  const skyBand = new THREE.Mesh(
    new THREE.CylinderGeometry(760, 760, 140, 48, 1, true),
    new THREE.MeshBasicMaterial({
      map: makeCanvasTexture(64, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "rgba(10,10,11,0)");
        g.addColorStop(0.55, "rgba(18,30,52,0.38)");
        g.addColorStop(0.88, "rgba(30,50,86,0.5)");
        g.addColorStop(1, "rgba(10,10,11,0.95)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    })
  );
  skyBand.position.y = 58;
  root.add(skyBand);

  const starPos = [];
  const starCol = [];
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2 + (i % 7) * 0.015;
    const dist = 560 + (i % 13) * 28;
    const isSky = i % 3 === 0;
    const y = isSky ? 42 + (i % 19) * 14 : 1.5 + (i % 4) * 1.4;
    starPos.push(Math.cos(a) * dist, y, Math.sin(a) * dist);
    if (isSky) {
      starCol.push(0.75, 0.82, 0.96);
    } else if (i % 5 === 0) {
      starCol.push(0.95, 0.72, 0.35);
    } else {
      starCol.push(0.45, 0.62, 0.92);
    }
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.Float32BufferAttribute(starCol, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 2.5, vertexColors: true, transparent: true, opacity: 0.5, sizeAttenuation: true })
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

  // Aprons / Ramps / Run-up pads + subtle ramp floodlight pool
  for (const ap of airport.aprons || []) {
    const pad = flatRect(ap.w, ap.h, ap.nonMovement ? 0x13151b : 0x171a22, 0.01);
    pad.position.set(ap.x, 0.01, ap.z);
    root.add(pad);

    if (ap.nonMovement) {
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(ap.w * 0.9, ap.h * 0.9),
        new THREE.MeshBasicMaterial({
          map: glows.blue,
          transparent: true,
          opacity: 0.07,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(ap.x, 0.03, ap.z);
      root.add(pool);
    }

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
        new THREE.LineBasicMaterial({ color: 0x3b404d, transparent: true, opacity: 0.72 })
      )
    );
  }

  // Taxiways + Yellow Centerlines + Glowing Blue Taxiway Edge Lights
  const blueMarkerGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.85, 6);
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

      const pav = flatRect(w, len + w * 0.5, 0x151820, 0.02);
      pav.position.set(cx, 0.02, cz);
      pav.rotation.z = ang;
      root.add(pav);

      const cl = flatRect(0.68, len, YELLOW, 0.06, 0.94);
      cl.position.set(cx, 0.06, cz);
      cl.rotation.z = ang;
      root.add(cl);

      for (const sd of [-1, 1]) {
        const off = sd * (w / 2 - 0.55);
        const nx = (dz / len) * off;
        const nz = (-dx / len) * off;
        const edge = flatRect(0.35, len, YELLOW, 0.05, 0.45);
        edge.position.set(cx + nx, 0.05, cz + nz);
        edge.rotation.z = ang;
        root.add(edge);
      }

      const count = Math.floor(len / 28);
      for (let i = 1; i < count; i++) {
        const u = i / count;
        const px = x1 + dx * u;
        const pz = z1 + dz * u;
        const inRwy = (airport.runways || []).some((r) => {
          const minX = Math.min(r.x1, r.x2) - r.width / 2 - 2;
          const maxX = Math.max(r.x1, r.x2) + r.width / 2 + 2;
          const minZ = Math.min(r.z1, r.z2) - r.width / 2 - 2;
          const maxZ = Math.max(r.z1, r.z2) + r.width / 2 + 2;
          return px >= minX && px <= maxX && pz >= minZ && pz <= maxZ;
        });
        if (inRwy) continue;
        for (const sd of [-1, 1]) {
          const off = sd * (w / 2 + 1.2);
          const lx = px + (dz / len) * off;
          const lz = pz + (-dx / len) * off;
          const m = new THREE.Mesh(blueMarkerGeo, blueMarkerMat);
          m.position.set(lx, 0.42, lz);
          root.add(m);
          root.add(makeLight(glows.blue, lx, 1.0, lz, 3.0, 0.65));
        }
      }
    }
  }

  // Non-movement area boundary line
  for (const nmb of airport.nonMovementLines || []) {
    const len = Math.hypot(nmb.x2 - nmb.x1, nmb.z2 - nmb.z1);
    const cx = (nmb.x1 + nmb.x2) / 2;
    const cz = (nmb.z1 + nmb.z2) / 2;
    const solid = flatRect(len, 0.55, YELLOW, 0.08, 0.92);
    solid.position.set(cx, 0.08, cz + 0.6);
    root.add(solid);
    for (let x = nmb.x1 + 1; x < nmb.x2 - 1; x += 4.2) {
      const dash = flatRect(2.2, 0.55, YELLOW, 0.08, 0.92);
      dash.position.set(x + 1.1, 0.08, cz - 0.6);
      root.add(dash);
    }
  }

  // Runways + Edge Lights + Threshold Lights + PAPI-4!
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

    const surf = flatRect(w, len, 0x1e212a, 0.04);
    rGroup.add(surf);

    for (const sd of [-1, 1]) {
      const edge = flatRect(0.75, len - 2, INK, 0.07, 0.85);
      edge.position.set(sd * (w / 2 - 1.1), 0.07, 0);
      rGroup.add(edge);

      // Glowing white runway edge lights (amber in last 20% caution zone!)
      for (let z = -len / 2 + 12; z <= len / 2 - 12; z += 26) {
        const nearEnd = Math.abs(z) > len / 2 - 48;
        const tex = nearEnd ? glows.amber : glows.white;
        rGroup.add(makeLight(tex, sd * (w / 2 + 1.2), 1.1, z, 3.6, 0.78));
      }
    }

    // Dashed white centerline
    for (let z = -len / 2 + 28; z < len / 2 - 28; z += 18) {
      const dash = flatRect(0.8, 10, INK, 0.07, 0.9);
      dash.position.set(0, 0.07, z);
      rGroup.add(dash);
    }

    // Threshold piano keys, numbers, and glowing green/red threshold bars
    const endConfigs = [
      { label: rwy.ends[0], zSign: -1, flip: false },
      { label: rwy.ends[1], zSign: 1, flip: true },
    ];
    for (const ec of endConfigs) {
      const zThresh = ec.zSign * (len / 2 - 7);
      for (const kx of [-8.2, -5.4, -2.6, 2.6, 5.4, 8.2]) {
        if (Math.abs(kx) > w / 2 - 2.2) continue;
        const bar = flatRect(1.3, 9.5, INK, 0.08, 0.9);
        bar.position.set(kx, 0.08, zThresh);
        rGroup.add(bar);
      }

      // Glowing threshold lights across runway end (green on primary active end, soft white/green on opposite)
      const isActiveEnd = ec.label === airport.activeRunway;
      for (let tx = -w / 2 + 2; tx <= w / 2 - 2; tx += 4.4) {
        rGroup.add(makeLight(isActiveEnd ? glows.green : glows.red, tx, 1.0, ec.zSign * (len / 2 - 0.5), 3.2, 0.82));
      }

      // PAPI-4 lights on left side of the active landing runway (2 white, 2 red = on glidepath!)
      if (isActiveEnd && rIdx === 0) {
        const papiZ = ec.zSign * (len / 2 - 42);
        for (let p = 0; p < 4; p++) {
          const px = w / 2 + 5.5 + p * 3.1;
          const tex = p < 2 ? glows.white : glows.red;
          rGroup.add(makeLight(tex, px, 1.3, papiZ, 4.2, 0.95));
        }
      }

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
        new THREE.MeshBasicMaterial({ map: numTex, transparent: true, opacity: 0.94, depthWrite: false })
      );
      numMesh.rotation.x = -Math.PI / 2;
      if (ec.flip) numMesh.rotation.z = Math.PI;
      numMesh.position.set(0, 0.09, ec.zSign * (len / 2 - 22));
      rGroup.add(numMesh);
    }
  }

  // Hold-Short Markings + Alternating Amber Runway Guard Lights ("Wig-Wags")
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
    for (const ox of [-1.5, 1.5]) {
      for (let z = 3.2; z < 16; z += 4.2) {
        const d = flatRect(0.45, 2.4, YELLOW, 0.09, 0.88);
        d.position.set(ox, 0.09, z);
        hg.add(d);
      }
    }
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

    // Pair of alternating Runway Guard Lights ("wig-wags") on both sides of the hold bar
    for (const side of [-1, 1]) {
      const wA = makeLight(glows.amber, side * (hw / 2 + 2.2), 1.5, 0.9, 4.2, 0.95);
      const wB = makeLight(glows.amber, side * (hw / 2 + 2.2), 1.5, 2.1, 4.2, 0.95);
      hg.add(wA, wB);
      wigwags.push({ a: wA, b: wB });
    }
  }

  // 3D FAA Signs
  for (const sign of airport.signs || []) {
    root.add(buildSignMesh(sign));
  }

  // Buildings, Tower, Hangars, Segmented Circle, Animated Windsock
  const bldgFill = new THREE.MeshBasicMaterial({ color: 0x0e1015 });
  const bldgEdge = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.4 });
  const accEdge = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.92 });

  for (const b of airport.buildings || []) {
    if (b.type === "tower") {
      const tg = new THREE.Group();
      tg.position.set(b.x, 0, b.z);
      const shaftGeo = new THREE.CylinderGeometry(3.2, 4.6, 24, 8);
      const shaft = new THREE.Mesh(shaftGeo, bldgFill);
      shaft.position.y = 12;
      const shaftE = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeo), bldgEdge);
      shaftE.position.y = 12;

      const cabGeo = new THREE.CylinderGeometry(6.4, 4.8, 6.8, 8);
      const cab = new THREE.Mesh(cabGeo, new THREE.MeshBasicMaterial({ color: 0x152847, transparent: true, opacity: 0.9 }));
      cab.position.y = 27.4;
      const cabE = new THREE.LineSegments(new THREE.EdgesGeometry(cabGeo), accEdge);
      cabE.position.y = 27.4;

      const roofGeo = new THREE.CylinderGeometry(6.8, 6.8, 1.3, 8);
      const roof = new THREE.Mesh(roofGeo, bldgFill);
      roof.position.y = 31.4;
      const roofE = new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo), bldgEdge);
      roofE.position.y = 31.4;

      // Rotating green-and-white civilian airport beacon with real glow sprites!
      beaconObj = new THREE.Group();
      beaconObj.position.y = 33.4;
      beaconObj.add(makeLight(glows.green, 1.6, 0, 0, 7.5, 0.95));
      beaconObj.add(makeLight(glows.white, -1.6, 0, 0, 7.5, 0.95));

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
      // Roofline ridge accent
      hg.add(mesh, edges);
      // Warm ramp light on hangar front face
      hg.add(makeLight(glows.white, 0, b.h - 1.2, -b.d / 2 - 0.6, 6.5, 0.45));
      root.add(hg);
    } else if (b.type === "segcircle") {
      const sg = new THREE.Group();
      sg.position.set(b.x, 0.08, b.z);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const seg = flatRect(1.5, 3.8, INK, 0.08, 0.78);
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
      const pivot = new THREE.Group();
      pivot.position.y = 11.5;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.45, 6.6, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
      );
      cone.rotation.z = Math.PI / 2;
      cone.position.x = 3.3;
      pivot.add(cone);
      wg.add(pole, pivot);
      wg.add(makeLight(glows.amber, 0, 12.6, 0, 4.2, 0.65));
      root.add(wg);
      windsocks.push(pivot);
    }
  }

  // Subtle ghost traffic pattern reference (faint white hairline — never competes with the single blue active leg!)
  const patternGroup = new THREE.Group();
  if (airport.patternLoop && airport.patternLoop.length >= 2) {
    const pts = airport.patternLoop.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const patLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.14 })
    );
    patternGroup.add(patLine);
  }
  patternGroup.visible = false;
  root.add(patternGroup);

  return { root, beaconObj, wigwags, windsocks, patternGroup };
}

export function createAirportScene(container, airport, weather = null) {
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
  scene.fog = new THREE.FogExp2(BG, 0.00072);

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 1900);

  const glows = {
    white: makeGlowTexture("242,241,236"),
    blue: makeGlowTexture("59,130,246"),
    amber: makeGlowTexture("245,158,11"),
    red: makeGlowTexture("239,68,68"),
    green: makeGlowTexture("34,197,94"),
  };

  const env = buildAirportGeometry(airport, glows);
  scene.add(env.root);

  // Align windsocks into active wind
  const windBlowTo = (((weather?.windDir ?? airport.defaultWind.dir) + 180) % 360);
  env.windsocks.forEach((ws) => {
    ws.rotation.y = hdgToRotY(windBlowTo);
  });

  // Player's wireframe Cessna 172S + crisp realistic FAA nav/beacon/strobe lights!
  const planeData = buildPlane(THREE);
  const inkMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.9 });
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
  planeData.root.scale.setScalar(0.24);
  planeWrap.add(planeData.root);

  const addPlaneLight = (tex, x, y, z, size = 1.4, op = 0.88) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    sp.scale.set(size, size, 1);
    sp.position.set(x, y, z);
    planeWrap.add(sp);
    return sp;
  };
  // Crisp pinpoint aviation LEDs (never oversized blobs!)
  addPlaneLight(glows.red, 0.1, 1.65, -4.35, 1.35, 0.92);     // Left wingtip RED nav
  addPlaneLight(glows.green, 0.1, 1.65, 4.35, 1.35, 0.92);    // Right wingtip GREEN nav
  addPlaneLight(glows.white, -4.55, 1.25, 0, 1.05, 0.72);     // Tail WHITE nav
  const tailBeacon = addPlaneLight(glows.red, -4.25, 2.2, 0, 1.75, 0.9);
  const strobeL = addPlaneLight(glows.white, -0.05, 1.65, -4.42, 2.05, 0.9);
  const strobeR = addPlaneLight(glows.white, -0.05, 1.65, 4.42, 2.05, 0.9);

  // Warm-blue taxi/landing light beam cone ahead of the nose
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

  // Glowing animated route guidance ribbon + marching pulses (Guided mode)
  let routeGroup = null;
  let routeDots = [];
  let routeCurve = null;

  function setRouteHint(nodeIds = []) {
    if (routeGroup) {
      scene.remove(routeGroup);
      routeGroup = null;
      routeDots = [];
      routeCurve = null;
    }
    if (!nodeIds || nodeIds.length < 2) return;
    const pts = nodeIds
      .map((id) => airport.nodes[id])
      .filter(Boolean)
      .map((n) => new THREE.Vector3(n.x, Math.max(0.4, n.y), n.z));
    if (pts.length < 2) return;

    routeGroup = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.08);
    routeCurve = curve;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, 0.36, 6, false),
      new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.72, depthWrite: false })
    );
    routeGroup.add(tube);

    // 5 glowing blue pulse orbs marching along your cleared path
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glows.blue, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      sp.scale.set(4.0, 4.0, 1);
      routeGroup.add(sp);
      routeDots.push({ sp, offset: i / 5 });
    }
    scene.add(routeGroup);
  }

  // AI Traffic aircraft
  const aiTraffic = [];
  function setTraffic(list = []) {
    while (aiTraffic.length) {
      const old = aiTraffic.pop();
      scene.remove(old.mesh.group);
    }
    for (const t of list) {
      const mesh = buildTrafficAircraft(glows.amber, glows.red, glows.green);
      mesh.group.position.set(t.x, t.y || 0, t.z);
      mesh.group.rotation.y = hdgToRotY(t.hdg || 0);
      scene.add(mesh.group);
      aiTraffic.push({ ...t, mesh, basePos: new THREE.Vector3(t.x, t.y || 0, t.z) });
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
    activeAnim = { segs, totalDist, t0: performance.now(), dur: durationMs, onDone };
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

  let rafId = null;
  let lastT = performance.now();
  let destroyed = false;

  function step(now) {
    rafId = null;
    if (destroyed || document.hidden) return;

    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // Propeller spin
    const propSpeed = state.onGround ? (state.moving ? 24 : 14) : 36;
    state.propAngle += dt * propSpeed;

    // Airport rotating beacon
    if (env.beaconObj) env.beaconObj.rotation.y += dt * 1.6;

    // Alternating amber runway guard lights ("wig-wags") at hold-short bars
    const wigPhase = Math.floor(now / 480) % 2 === 0;
    for (const w of env.wigwags) {
      w.a.visible = wigPhase;
      w.b.visible = !wigPhase;
    }

    // Gentle wind ripple on windsocks
    const wsRipple = Math.sin(now * 0.005) * 0.07;
    for (const ws of env.windsocks) {
      ws.rotation.z = wsRipple;
    }

    // Ownship rotating red beacon + double-flash wingtip strobes
    const tSec = now / 1000;
    tailBeacon.material.opacity = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(tSec * 4.4)), 4);
    const strobeCycle = tSec % 1.35;
    const strobeOn = (strobeCycle < 0.07) || (strobeCycle > 0.14 && strobeCycle < 0.21);
    strobeL.visible = strobeOn;
    strobeR.visible = strobeOn;

    // Show glowing 3D traffic pattern corridor when airborne or in Overhead mode
    env.patternGroup.visible = !state.onGround || state.camMode === "overhead";

    // Animate marching blue orbs along guided taxi/flight route
    if (routeCurve && routeDots.length) {
      const baseU = (tSec * 0.22) % 1;
      for (const d of routeDots) {
        const u = (baseU + d.offset) % 1;
        routeCurve.getPointAt(u, d.sp.position);
        d.sp.position.y += 0.6;
      }
    }

    // Animate AI traffic smoothly
    for (const t of aiTraffic) {
      if (t.speed) {
        const fwd = hdgToVec(t.hdg || 0);
        t.mesh.group.position.addScaledVector(fwd, dt * t.speed);
        if (t.mesh.group.position.distanceTo(t.basePos) > 240) {
          t.mesh.group.position.copy(t.basePos);
        }
      }
      if (t.mesh.beacon) {
        t.mesh.beacon.visible = Math.sin(now * 0.009) > -0.15;
      }
    }

    // Active path animation
    if (activeAnim) {
      const uRaw = (now - activeAnim.t0) / activeAnim.dur;
      const u = Math.min(1, Math.max(0, uRaw));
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

    const fwd = hdgToVec(state.hdg);
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (state.camMode === "overhead") {
      desiredPos.set(state.x * 0.3, state.onGround ? 280 : 370, state.z * 0.3 + 160);
      desiredLook.set(state.x * 0.3, 0, state.z * 0.3 - 12);
    } else if (state.camMode === "cockpit") {
      desiredPos.set(state.x + fwd.x * 1.6, state.y + 3.2, state.z + fwd.z * 1.6);
      desiredLook.set(state.x + fwd.x * 52, state.y + (state.onGround ? 1.8 : -4), state.z + fwd.z * 52);
    } else {
      const back = state.onGround ? 30 : 42;
      const height = state.onGround ? 14 : 20;
      const ahead = state.onGround ? 26 : 45;
      desiredPos.set(state.x - fwd.x * back, state.y + height, state.z - fwd.z * back);
      desiredLook.set(
        state.x + fwd.x * ahead,
        Math.max(0.5, state.y + (state.onGround ? 1.5 : -10)),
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

    if (state.incursionFlash > 0) {
      state.incursionFlash = Math.max(0, state.incursionFlash - dt * 1.4);
      const r = Math.round(10 + state.incursionFlash * 48);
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

  const onVis = () => { if (!document.hidden) kick(); };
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
