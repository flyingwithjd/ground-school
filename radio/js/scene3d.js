// 3D Airport + Wireframe Cessna 172S Engine for Squawk School Radio Trainer (v4).
// - Realistic 10 NM scale with twilight horizon, crisp runway/PAPI/beacon visibility from miles out.
// - Single clean glowing blue flight/taxi path that the aircraft rides smoothly along.
// - Frozen situational AI traffic (zero confusing looping) with floating 3D callsign tags.
// - Cinematic Speaker Focus Camera: smoothly glides to frame Control Tower (Tower/Ground calls)
//   or the speaking traffic aircraft (with pulsing 3D radio-wave rings), then glides smoothly back to your C172S.
// - Fluid CatmullRomCurve3 spline flight & taxi physics: realistic takeoff acceleration + rotation,
//   coordinated banking through pattern turns, stabilized landing flare + rollout, and unhurried pacing.

import * as THREE from "three";
import { buildPlane } from "../../js/viz/c172-model.js?v=32a4b1676f";

const BG = 0x0a0a0b;
const INK = 0xf2f1ec;
const ACC = 0x3b82f6;
const ACC_BRIGHT = 0x60a5fa;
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

function vecToHdg(dx, dz, fallback = 0) {
  if (Math.hypot(dx, dz) < 1e-4) return fallback;
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

function angleDiffDeg(from, to) {
  return ((to - from + 540) % 360) - 180;
}

function lerpAngleDeg(a, b, t) {
  return (a + angleDiffDeg(a, b) * t + 360) % 360;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smootherstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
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

function makeLabelSprite(text, { color = "#fbbf24", border = "#f59e0b" } = {}) {
  const clean = String(text || "").trim().slice(0, 26);
  const tex = makeCanvasTexture(512, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(10,12,17,0.88)";
    ctx.strokeStyle = border;
    ctx.lineWidth = 5;
    const r = 22;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, r);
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
  sp.scale.set(22, 4.2, 1);
  sp.renderOrder = 20;
  return sp;
}

function makeRadioWaveRings(colorHex) {
  const g = new THREE.Group();
  const rings = [];
  for (let i = 0; i < 2; i++) {
    const geo = new THREE.RingGeometry(0.84, 1.0, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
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
  const spk = `${info.speaker || ""} ${info.text || ""}`.toLowerCase();
  const role = (info.role || "").toLowerCase();
  if (traffic.role && role && traffic.role.toLowerCase() === role) return true;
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

function buildTrafficAircraft(label, glowAmber, glowRed, glowGreen) {
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: AMBER, transparent: true, opacity: 0.94 });
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x13151b });
  const addBox = (w, h, d, x, y, z) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, bodyMat);
    mesh.position.set(x, y, z);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat);
    edges.position.set(x, y, z);
    g.add(mesh, edges);
  };
  // Crisp recognizable aircraft silhouette
  addBox(7.2, 1.6, 1.6, 0, 1.6, 0);
  addBox(1.9, 0.28, 11.4, 0.4, 2.4, 0);
  addBox(1.1, 0.22, 3.8, -3.1, 1.85, 0);
  addBox(1.25, 2.2, 0.22, -3.0, 2.7, 0);

  const mkSp = (tex, sz, x, y, z) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    sp.scale.set(sz, sz, 1);
    sp.position.set(x, y, z);
    g.add(sp);
    return sp;
  };
  mkSp(glowRed, 2.4, 0.4, 2.4, -5.8);
  mkSp(glowGreen, 2.4, 0.4, 2.4, 5.8);
  const beacon = mkSp(glowAmber, 3.6, -3.0, 3.9, 0);

  let labelSprite = null;
  if (label) {
    labelSprite = makeLabelSprite(label, { color: "#fde047", border: "#f59e0b" });
    labelSprite.scale.set(12.5, 2.4, 1);
    labelSprite.position.set(0, 5.8, 0);
    g.add(labelSprite);
  }

  const radioWaves = makeRadioWaveRings(AMBER);
  radioWaves.group.position.set(0, 1.8, 0);
  g.add(radioWaves.group);

  return { group: g, beacon, labelSprite, radioWaves };
}

function buildAirportGeometry(airport, glows) {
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
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.scale.set(size, size, 1);
    sp.position.set(x, y, z);
    return sp;
  };

  // Expanded technical dark grid covering full 10 NM arrival corridors!
  const grid = new THREE.GridHelper(2400, 96, 0x262a36, 0x14171e);
  grid.position.y = -0.1;
  grid.material.transparent = true;
  grid.material.opacity = 0.44;
  root.add(grid);

  // Calibrated NM range rings (2 NM, 4 NM Class D, 8 NM, 10 NM)
  const centerX = 0;
  const centerZ = airport.type === "towered" ? -55 : -35;
  for (const [r, op] of [[180, 0.14], [360, 0.24], [720, 0.12], [900, 0.1]]) {
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(centerX + Math.cos(a) * r, -0.02, centerZ + Math.sin(a) * r));
    }
    root.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: op })
      )
    );
  }

  // Distant twilight ridge silhouette & horizon band at 1650 units so 10 NM inbound feels expansive
  const ridgePts = [];
  for (let i = 0; i <= 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    const r = 1620;
    const h = 24 + Math.sin(a * 5) * 14 + Math.cos(a * 11 + 1.2) * 10 + Math.sin(a * 19) * 5;
    ridgePts.push(new THREE.Vector3(Math.cos(a) * r, Math.max(4, h), Math.sin(a) * r));
  }
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ridgePts),
      new THREE.LineBasicMaterial({ color: 0x2c3b55, transparent: true, opacity: 0.52 })
    )
  );

  const skyBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1680, 1680, 300, 64, 1, true),
    new THREE.MeshBasicMaterial({
      map: makeCanvasTexture(64, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "rgba(10,10,11,0)");
        g.addColorStop(0.55, "rgba(18,30,54,0.40)");
        g.addColorStop(0.88, "rgba(32,54,92,0.52)");
        g.addColorStop(1, "rgba(10,10,11,0.96)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    })
  );
  skyBand.position.y = 125;
  root.add(skyBand);

  const starPos = [];
  const starCol = [];
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * Math.PI * 2 + (i % 7) * 0.015;
    const dist = 1150 + (i % 15) * 34;
    const isSky = i % 3 === 0;
    const y = isSky ? 65 + (i % 19) * 18 : 2 + (i % 4) * 1.8;
    starPos.push(Math.cos(a) * dist, y, Math.sin(a) * dist);
    if (isSky) starCol.push(0.76, 0.84, 0.98);
    else if (i % 5 === 0) starCol.push(0.95, 0.72, 0.35);
    else starCol.push(0.45, 0.64, 0.94);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.Float32BufferAttribute(starCol, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 3.4, vertexColors: true, transparent: true, opacity: 0.55, sizeAttenuation: true })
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

  // Aprons / Ramps / Run-up pads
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

  // Taxiways + Yellow Centerlines + Blue Edge Lights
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

  // Runways + Edge Lights + Threshold Lights + PAPI-4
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

    rGroup.add(flatRect(w, len, 0x1e212a, 0.04));

    for (const sd of [-1, 1]) {
      const edge = flatRect(0.75, len - 2, INK, 0.07, 0.85);
      edge.position.set(sd * (w / 2 - 1.1), 0.07, 0);
      rGroup.add(edge);

      for (let z = -len / 2 + 12; z <= len / 2 - 12; z += 26) {
        const nearEnd = Math.abs(z) > len / 2 - 48;
        const tex = nearEnd ? glows.amber : glows.white;
        rGroup.add(makeLight(tex, sd * (w / 2 + 1.2), 1.2, z, 4.4, 0.86));
      }
    }

    for (let z = -len / 2 + 28; z < len / 2 - 28; z += 18) {
      const dash = flatRect(0.8, 10, INK, 0.07, 0.9);
      dash.position.set(0, 0.07, z);
      rGroup.add(dash);
    }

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

      const isActiveEnd = ec.label === airport.activeRunway;
      for (let tx = -w / 2 + 2; tx <= w / 2 - 2; tx += 4.4) {
        rGroup.add(makeLight(isActiveEnd ? glows.green : glows.red, tx, 1.1, ec.zSign * (len / 2 - 0.5), 4.0, 0.88));
      }

      if (isActiveEnd && rIdx === 0) {
        const papiZ = ec.zSign * (len / 2 - 42);
        for (let p = 0; p < 4; p++) {
          const px = w / 2 + 5.5 + p * 3.1;
          const tex = p < 2 ? glows.white : glows.red;
          rGroup.add(makeLight(tex, px, 1.4, papiZ, 5.0, 0.96));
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

    for (const side of [-1, 1]) {
      const wA = makeLight(glows.amber, side * (hw / 2 + 2.2), 1.5, 0.9, 4.2, 0.95);
      const wB = makeLight(glows.amber, side * (hw / 2 + 2.2), 1.5, 2.1, 4.2, 0.95);
      hg.add(wA, wB);
      wigwags.push({ a: wA, b: wB });
    }
  }

  for (const sign of airport.signs || []) {
    root.add(buildSignMesh(sign));
  }

  // Buildings, Control Tower (with 3D radio wave rings!), Hangars, Segmented Circle, Windsock
  const bldgFill = new THREE.MeshBasicMaterial({ color: 0x0e1015 });
  const bldgEdge = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.4 });
  const accEdge = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.95 });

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
      const cab = new THREE.Mesh(cabGeo, new THREE.MeshBasicMaterial({ color: 0x193159, transparent: true, opacity: 0.92 }));
      cab.position.y = 27.4;
      const cabE = new THREE.LineSegments(new THREE.EdgesGeometry(cabGeo), accEdge);
      cabE.position.y = 27.4;

      const roofGeo = new THREE.CylinderGeometry(6.8, 6.8, 1.3, 8);
      const roof = new THREE.Mesh(roofGeo, bldgFill);
      roof.position.y = 31.4;
      const roofE = new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo), bldgEdge);
      roofE.position.y = 31.4;

      // Rotating green-and-white airport beacon visible even from 10 NM out!
      beaconObj = new THREE.Group();
      beaconObj.position.y = 33.8;
      beaconObj.add(makeLight(glows.green, 1.8, 0, 0, 10.5, 0.96));
      beaconObj.add(makeLight(glows.white, -1.8, 0, 0, 10.5, 0.96));

      towerRadioWaves = makeRadioWaveRings(ACC_BRIGHT);
      towerRadioWaves.group.position.set(0, 27.6, 0);

      towerLabel = makeLabelSprite(`${airport.shortName} Tower`, { color: "#93c5fd", border: "#3b82f6" });
      towerLabel.position.set(0, 41, 0);
      towerLabel.visible = false;

      tg.add(shaft, shaftE, cab, cabE, roof, roofE, beaconObj, towerRadioWaves.group, towerLabel);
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
      wg.add(makeLight(glows.amber, 0, 12.6, 0, 4.6, 0.7));
      root.add(wg);
      windsocks.push(pivot);
    }
  }

  // Crisp glowing BLUE traffic pattern corridor (exact node coordinates, so aircraft rides right on it!)
  const patternGroup = new THREE.Group();
  if (airport.patternLoop && airport.patternLoop.length >= 2) {
    const pts = airport.patternLoop.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const patCurve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2);
    const patTube = new THREE.Mesh(
      new THREE.TubeGeometry(patCurve, 120, 0.52, 6, false),
      new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.42, depthWrite: false })
    );
    patternGroup.add(patTube);
  }
  patternGroup.visible = false;
  root.add(patternGroup);

  return { root, beaconObj, wigwags, windsocks, patternGroup, towerRadioWaves, towerLabel };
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
  // Crisp visibility out to 10+ NM so the airport lights & beacon shine from afar
  scene.fog = new THREE.FogExp2(BG, 0.00024);

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 4200);

  const glows = {
    white: makeGlowTexture("242,241,236"),
    blue: makeGlowTexture("59,130,246"),
    amber: makeGlowTexture("245,158,11"),
    red: makeGlowTexture("239,68,68"),
    green: makeGlowTexture("34,197,94"),
  };

  const env = buildAirportGeometry(airport, glows);
  scene.add(env.root);

  const windBlowTo = (((weather?.windDir ?? airport.defaultWind.dir) + 180) % 360);
  env.windsocks.forEach((ws) => {
    ws.rotation.y = hdgToRotY(windBlowTo);
  });

  // Player's wireframe Cessna 172S + pinpoint FAA nav/beacon/strobe lights
  const planeData = buildPlane(THREE);
  const inkMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.92 });
  const accMat = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.96 });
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
  addPlaneLight(glows.red, 0.1, 1.65, -4.35, 1.35, 0.92);
  addPlaneLight(glows.green, 0.1, 1.65, 4.35, 1.35, 0.92);
  addPlaneLight(glows.white, -4.55, 1.25, 0, 1.05, 0.72);
  const tailBeacon = addPlaneLight(glows.red, -4.25, 2.2, 0, 1.75, 0.9);
  const strobeL = addPlaneLight(glows.white, -0.05, 1.65, -4.42, 2.05, 0.9);
  const strobeR = addPlaneLight(glows.white, -0.05, 1.65, 4.42, 2.05, 0.9);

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

  // Single crisp glowing BLUE route guidance ribbon + marching orbs (same spline shape as flight!)
  let routeGroup = null;
  let routeDots = [];
  let routeCurve = null;

  function buildFlightCurve(waypoints) {
    const pts = [];
    for (let i = 0; i < waypoints.length; i++) {
      const w = waypoints[i];
      const v = new THREE.Vector3(w.x, Math.max(0, w.y || 0), w.z);
      if (!pts.length || pts[pts.length - 1].distanceTo(v) > 0.5) {
        pts.push(v);
      }
    }
    if (pts.length < 2) return null;
    const isAirbornePath = waypoints.some((w) => (w.y || 0) > 2);
    const tension = isAirbornePath ? 0.28 : 0.12;
    return new THREE.CatmullRomCurve3(pts, false, "catmullrom", tension);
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
      ground: n.ground,
    }));
    const curve = buildFlightCurve(lifted);
    if (!curve) return;

    routeGroup = new THREE.Group();
    routeCurve = curve;
    const isAir = nodes.some((n) => !n.ground);
    const segs = Math.min(160, Math.max(48, Math.round(curve.getLength() / 6)));
    const radius = isAir ? 0.72 : 0.45;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs, radius, 6, false),
      new THREE.MeshBasicMaterial({ color: ACC_BRIGHT, transparent: true, opacity: 0.86, depthWrite: false })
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

  // Frozen situational AI Traffic aircraft (never drifts/loops confusingly while you think!)
  const aiTraffic = [];
  function setTraffic(list = []) {
    while (aiTraffic.length) {
      const old = aiTraffic.pop();
      scene.remove(old.mesh.group);
    }
    for (const t of list) {
      const mesh = buildTrafficAircraft(t.label, glows.amber, glows.red, glows.green);
      mesh.group.position.set(t.x, t.y || 0, t.z);
      mesh.group.rotation.y = hdgToRotY(t.hdg || 0);
      scene.add(mesh.group);
      aiTraffic.push({ ...t, mesh, pos: new THREE.Vector3(t.x, t.y || 0, t.z) });
    }
  }

  // Cinematic Speaker Focus Camera state
  let speakerFocus = null; // { type: "tower"|"traffic", pos: Vector3, traffic?: obj, label: string }
  let onSpeakerFocusChange = null;

  function setSpeakerFocusListener(fn) {
    onSpeakerFocusChange = fn;
  }

  function focusSpeaker(info) {
    if (!info) {
      clearSpeakerFocus();
      return null;
    }
    const role = (info.role || "").toLowerCase();

    // Hide all previous wave rings
    if (env.towerRadioWaves) env.towerRadioWaves.group.visible = false;
    if (env.towerLabel) env.towerLabel.visible = false;
    for (const t of aiTraffic) t.mesh.radioWaves.group.visible = false;

    // 1. Check if speaking aircraft is in our frozen traffic list
    const matchedTraffic = aiTraffic.find((t) => matchesTrafficSpeaker(t, info));
    if (matchedTraffic) {
      matchedTraffic.mesh.radioWaves.group.visible = true;
      speakerFocus = {
        type: "traffic",
        traffic: matchedTraffic,
        pos: matchedTraffic.pos.clone(),
        label: matchedTraffic.label || info.speaker,
      };
      if (onSpeakerFocusChange) onSpeakerFocusChange(speakerFocus);
      return speakerFocus;
    }

    // 2. Check if Tower or Ground is speaking at a towered airport
    if ((role === "tower" || role === "ground") && airport.towerPos) {
      if (env.towerRadioWaves) env.towerRadioWaves.group.visible = true;
      if (env.towerLabel) env.towerLabel.visible = true;
      speakerFocus = {
        type: "tower",
        pos: new THREE.Vector3(airport.towerPos.x, airport.towerPos.y, airport.towerPos.z),
        label: info.speaker || `${airport.shortName} Tower`,
      };
      if (onSpeakerFocusChange) onSpeakerFocusChange(speakerFocus);
      return speakerFocus;
    }

    speakerFocus = null;
    if (onSpeakerFocusChange) onSpeakerFocusChange(null);
    return null;
  }

  function clearSpeakerFocus() {
    if (env.towerRadioWaves) env.towerRadioWaves.group.visible = false;
    if (env.towerLabel) env.towerLabel.visible = false;
    for (const t of aiTraffic) t.mesh.radioWaves.group.visible = false;
    if (speakerFocus) {
      speakerFocus = null;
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
    state.animProgress = 0;
    state.onGround = Boolean(n.ground);
    beamMesh.visible = state.onGround;
    camSnapped = false;
    syncPlaneTransform();
  }

  function animateToNodes(nodeIds, { durationMs = null, onDone = null } = {}) {
    const targetNodes = nodeIds.map((id) => airport.nodes[id]).filter(Boolean);
    if (!targetNodes.length) {
      if (onDone) onDone();
      return;
    }

    // Build smooth shaped waypoints (insert realistic climb-out / flare shaping if needed)
    const startWp = { x: state.x, y: state.y, z: state.z, hdg: state.hdg, ground: state.onGround };
    const rawWps = [startWp, ...targetNodes];

    const shapedWps = [startWp];
    for (let i = 1; i < rawWps.length; i++) {
      const prev = rawWps[i - 1];
      const cur = rawWps[i];
      // Landing flare transition: airborne -> ground runway rollout
      if ((prev.y || 0) >= 12 && cur.ground && cur.onRunway) {
        shapedWps.push({
          x: prev.x + (cur.x - prev.x) * 0.55,
          y: Math.max(3.5, (prev.y || 0) * 0.25),
          z: prev.z + (cur.z - prev.z) * 0.55,
          hdg: cur.hdg,
          ground: false,
        });
      }
      // Takeoff rotation shaping: ground runway -> airborne climb
      if (prev.ground && prev.onRunway && !cur.ground && (cur.y || 0) >= 20) {
        shapedWps.push({
          x: prev.x + (cur.x - prev.x) * 0.38,
          y: 2.5,
          z: prev.z + (cur.z - prev.z) * 0.38,
          hdg: prev.hdg,
          ground: false,
        });
      }
      shapedWps.push(cur);
    }

    const curve = buildFlightCurve(shapedWps);
    if (!curve) {
      const last = targetNodes[targetNodes.length - 1];
      placeAtNode(nodeIds[nodeIds.length - 1]);
      if (onDone) onDone();
      return;
    }

    const len = curve.getLength();
    const startsOnGround = Boolean(startWp.ground);
    const endsOnGround = Boolean(targetNodes[targetNodes.length - 1].ground);
    const isTakeoff = startsOnGround && !endsOnGround;
    const isLanding = !startsOnGround && endsOnGround;
    const isPureGround = startsOnGround && endsOnGround;

    // Realistic, unhurried, silky durations scaled by actual distance
    let computedDur;
    if (isPureGround) {
      computedDur = clamp(len * 22, 3400, 7200);
    } else if (isTakeoff) {
      computedDur = clamp(len * 11, 5200, 8200);
    } else if (isLanding) {
      computedDur = clamp(len * 12, 5400, 8200);
    } else {
      computedDur = clamp(len * 9.5, 4200, 7600);
    }
    const finalDur = durationMs ? Math.max(durationMs * 1.35, computedDur) : computedDur;

    // Pre-sample lookup for silky curvature/tangent calculations
    clearSpeakerFocus();
    state.moving = true;
    state.animProgress = 0;
    activeAnim = {
      curve,
      len,
      lastNode: targetNodes[targetNodes.length - 1],
      isTakeoff,
      isLanding,
      isPureGround,
      t0: performance.now(),
      dur: finalDur,
      onDone,
    };
  }

  function finishActiveAnim() {
    if (!activeAnim) return;
    const done = activeAnim.onDone;
    const last = activeAnim.lastNode;
    state.x = last.x;
    state.y = last.y || 0;
    state.z = last.z;
    state.hdg = last.hdg;
    state.pitch = 0;
    state.bank = 0;
    state.steer = 0;
    state.moving = false;
    state.animProgress = 1;
    state.onGround = Boolean(last.ground);
    beamMesh.visible = state.onGround;
    activeAnim = null;
    syncPlaneTransform();
    if (done) done();
  }

  function skipAnimation() {
    if (activeAnim) finishActiveAnim();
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

  // Tapping the 3D viewport while speaker camera is active glides right back to your aircraft
  const onCanvasPointerDown = () => {
    if (speakerFocus) clearSpeakerFocus();
  };
  canvas.addEventListener("pointerdown", onCanvasPointerDown);

  let rafId = null;
  let lastT = performance.now();
  let destroyed = false;

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpTanAhead = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();

  function animateWaveRings(waveObj, tSec, baseScale) {
    if (!waveObj || !waveObj.group.visible) return;
    for (const r of waveObj.rings) {
      const cyc = (tSec * 0.72 + r.phase) % 1;
      const sc = baseScale * (0.65 + cyc * 2.2);
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = (1 - cyc) * 0.82;
    }
  }

  function step(now) {
    rafId = null;
    if (destroyed || document.hidden) return;

    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const tSec = now / 1000;

    // Propeller spin
    const propSpeed = state.onGround ? (state.moving ? 25 : 14) : 38;
    state.propAngle += dt * propSpeed;

    // Airport rotating beacon
    if (env.beaconObj) env.beaconObj.rotation.y += dt * 1.5;

    // Alternating amber runway guard lights ("wig-wags")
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

    // Ownship beacon & wingtip strobes
    tailBeacon.material.opacity = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(tSec * 4.4)), 4);
    const strobeCycle = tSec % 1.35;
    const strobeOn = (strobeCycle < 0.07) || (strobeCycle > 0.14 && strobeCycle < 0.21);
    strobeL.visible = strobeOn;
    strobeR.visible = strobeOn;

    // Show crisp BLUE traffic pattern corridor when airborne or in Overhead mode
    env.patternGroup.visible = !state.onGround || state.camMode === "overhead";

    // Animate marching blue orbs along active leg/taxiway
    if (routeCurve && routeDots.length) {
      const baseU = (tSec * 0.16) % 1;
      for (const d of routeDots) {
        const u = (baseU + d.offset) % 1;
        routeCurve.getPointAt(u, d.sp.position);
        d.sp.position.y += 0.65;
      }
    }

    // Frozen AI traffic: only pulse their beacons & active speaker radio waves (no drifting!)
    for (const t of aiTraffic) {
      if (t.mesh.beacon) {
        t.mesh.beacon.visible = Math.sin(now * 0.008) > -0.15;
      }
      animateWaveRings(t.mesh.radioWaves, tSec, 11);
    }
    animateWaveRings(env.towerRadioWaves, tSec, 14);

    // Fluid spline path animation
    if (activeAnim) {
      const uRaw = clamp((now - activeAnim.t0) / activeAnim.dur, 0, 1);
      state.animProgress = uRaw;

      // Tailored speed profile:
      // - Takeoff: gentle roll acceleration -> brisk climb
      // - Landing: steady approach -> gentle rollout deceleration
      // - Cruise / Taxi: silky smootherstep S-curve
      let s;
      if (activeAnim.isTakeoff) {
        s = Math.pow(uRaw, 1.55) * (1 - 0.18 * (1 - uRaw));
        s = clamp(s / 1.0, 0, 1);
        // Smooth out end slightly
        s = 0.35 * smootherstep(uRaw) + 0.65 * Math.pow(uRaw, 1.45);
      } else if (activeAnim.isLanding) {
        s = 0.4 * smootherstep(uRaw) + 0.6 * (1 - Math.pow(1 - uRaw, 1.45));
      } else {
        s = smootherstep(uRaw);
      }
      s = clamp(s, 0, 1);

      activeAnim.curve.getPointAt(s, tmpPos);
      activeAnim.curve.getTangentAt(s, tmpTan);
      activeAnim.curve.getTangentAt(Math.min(1, s + 0.045), tmpTanAhead);

      const moved = Math.hypot(tmpPos.x - state.x, tmpPos.z - state.z);
      state.wheelDist += moved * 2.4;

      const tanHdg = vecToHdg(tmpTan.x, tmpTan.z, state.hdg);
      const aheadHdg = vecToHdg(tmpTanAhead.x, tmpTanAhead.z, tanHdg);
      const turnDelta = angleDiffDeg(tanHdg, aheadHdg);

      // Blend smoothly into final node heading in the final 16%
      const desiredHdg = uRaw > 0.84
        ? lerpAngleDeg(tanHdg, activeAnim.lastNode.hdg, smootherstep((uRaw - 0.84) / 0.16))
        : tanHdg;

      const hdgSmooth = 1 - Math.exp(-7.5 * dt);
      const hdgDiff = angleDiffDeg(state.hdg, desiredHdg);
      state.hdg = lerpAngleDeg(state.hdg, desiredHdg, hdgSmooth);
      state.steer = clamp(-hdgDiff * 0.015, -0.28, 0.28);

      state.onGround = tmpPos.y < 0.7;
      beamMesh.visible = state.onGround;

      // Realistic pitch & coordinated bank!
      let targetPitch = 0;
      let targetBank = 0;
      if (!state.onGround) {
        const horiz = Math.max(0.01, Math.hypot(tmpTan.x, tmpTan.z));
        const slopeDeg = Math.atan2(tmpTan.y, horiz) * (180 / Math.PI);
        // Gentle landing flare right before touchdown
        if (activeAnim.isLanding && tmpPos.y < 8 && tmpTan.y < 0) {
          targetPitch = 4.2;
        } else {
          targetPitch = clamp(slopeDeg * 0.72, -7.5, 10.5);
        }
        // Coordinated bank proportional to spline curvature (left turn = negative bank, right = positive)
        targetBank = clamp(-turnDelta * 1.15, -24, 24);
      }

      const attSmooth = 1 - Math.exp(-4.8 * dt);
      state.pitch += (targetPitch - state.pitch) * attSmooth;
      state.bank += (targetBank - state.bank) * attSmooth;

      state.x = tmpPos.x;
      state.y = Math.max(0, tmpPos.y);
      state.z = tmpPos.z;

      if (uRaw >= 1) {
        finishActiveAnim();
      }
    } else {
      const relax = 1 - Math.exp(-6 * dt);
      state.steer *= (1 - relax);
      state.pitch *= (1 - relax);
      state.bank *= (1 - relax);
    }

    syncPlaneTransform();
    planeData.pose({
      prop: state.propAngle,
      wheel: state.wheelDist,
      wheelN: state.wheelDist,
      steer: state.steer,
      rud: state.steer * 0.8,
      flap: !state.onGround && state.y < 36 ? 0.35 : 0,
      ail: clamp(state.bank * 0.02, -0.35, 0.35),
      elev: clamp(state.pitch * 0.025, -0.25, 0.25),
    });

    // Camera target calculation (Speaker Focus OR Ownship Chase/Cockpit/Overhead)
    const airportCenterX = 0;
    const airportCenterZ = airport.type === "towered" ? -55 : -35;

    if (speakerFocus) {
      if (speakerFocus.type === "tower") {
        // Frame Control Tower cab from the ownship side looking across the cab toward the runway!
        const tp = speakerFocus.pos;
        const toOwn = new THREE.Vector3(state.x - tp.x, 0, state.z - tp.z);
        if (toOwn.lengthSq() < 1) toOwn.set(0, 0, 1);
        toOwn.normalize();
        const side = new THREE.Vector3(-toOwn.z, 0, toOwn.x);
        desiredPos.set(
          tp.x + toOwn.x * 46 + side.x * 16,
          tp.y + 15,
          tp.z + toOwn.z * 46 + side.z * 16
        );
        desiredLook.set(tp.x, tp.y + 1, tp.z);
      } else if (speakerFocus.type === "traffic" && speakerFocus.traffic) {
        // Frame the speaking traffic aircraft with the runway/ownship direction visible behind it!
        const tp = speakerFocus.traffic.pos;
        const refX = (state.x + airportCenterX) * 0.5;
        const refZ = (state.z + airportCenterZ) * 0.5;
        const awayFromRef = new THREE.Vector3(tp.x - refX, 0, tp.z - refZ);
        if (awayFromRef.lengthSq() < 1) awayFromRef.set(1, 0, 0);
        awayFromRef.normalize();
        const side = new THREE.Vector3(-awayFromRef.z, 0, awayFromRef.x);
        desiredPos.set(
          tp.x + awayFromRef.x * 38 + side.x * 18,
          Math.max(12, tp.y + 14),
          tp.z + awayFromRef.z * 38 + side.z * 18
        );
        // Look slightly past the traffic aircraft toward the runway/ownship so relative geometry is crystal clear!
        desiredLook.set(
          tp.x - awayFromRef.x * 14,
          Math.max(2, tp.y - 1),
          tp.z - awayFromRef.z * 14
        );
      }
    } else {
      const fwd = hdgToVec(state.hdg);
      if (state.camMode === "overhead") {
        const distFromField = Math.hypot(state.x - airportCenterX, state.z - airportCenterZ);
        const h = state.onGround ? 280 : clamp(380 + distFromField * 0.55, 380, 920);
        desiredPos.set(state.x * 0.45, h, state.z * 0.45 + h * 0.42);
        desiredLook.set(state.x * 0.35, 0, state.z * 0.35 - 12);
      } else if (state.camMode === "cockpit") {
        desiredPos.set(state.x + fwd.x * 1.6, state.y + 3.2, state.z + fwd.z * 1.6);
        desiredLook.set(state.x + fwd.x * 65, state.y + (state.onGround ? 1.8 : -4), state.z + fwd.z * 65);
      } else {
        const back = state.onGround ? 30 : 44;
        const height = state.onGround ? 14 : 21;
        const ahead = state.onGround ? 28 : 54;
        desiredPos.set(state.x - fwd.x * back, state.y + height, state.z - fwd.z * back);
        desiredLook.set(
          state.x + fwd.x * ahead,
          Math.max(0.5, state.y + (state.onGround ? 1.5 : -9)),
          state.z + fwd.z * ahead
        );
      }
    }

    if (!camSnapped) {
      camPos.copy(desiredPos);
      camLook.copy(desiredLook);
      camSnapped = true;
    } else {
      // Silky frame-rate-independent exponential damping (slower cinematic glide for speaker focus)
      const rate = speakerFocus ? 2.8 : 4.2;
      const k = 1 - Math.exp(-rate * dt);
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
    skipAnimation,
    setCamMode,
    setRouteHint,
    setTraffic,
    focusSpeaker,
    clearSpeakerFocus,
    setSpeakerFocusListener,
    getSpeakerFocus: () => speakerFocus,
    flashIncursion,
    getState: () => ({ ...state }),
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onCanvasPointerDown);
      renderer.dispose();
      canvas.remove();
    },
  };
}
