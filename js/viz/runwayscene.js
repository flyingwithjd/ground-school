// The runway for the landing-gear swerve (gear3d.js): a strip of runway seen from above and behind, with edge lines, a dashed centerline and a
// few edge markers, so forward motion and a swerve read clearly. Lives in the stage's world (not under the airplane), so it stays put while the
// airplane rolls and yaws. Units are feet, +x is the direction of travel, z is across the runway.
export function buildRunway(THREE, { x0 = -60, x1 = 120, halfW = 24 } = {}) {
  const g = new THREE.Group(); g.visible = false;
  const flat = (w, l, color, opacity = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, w), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; return m; };
  const surf = flat(halfW * 2, x1 - x0, 0x26282d); surf.position.set((x0 + x1) / 2, 0.0, 0); surf.renderOrder = -2; g.add(surf);
  const line = (w, l, x, z, color = 0xd9d7cf, op = 0.85) => { const m = flat(w, l, color, op); m.position.set(x, 0.02, z); m.renderOrder = -1; g.add(m); return m; };
  for (const sd of [-1, 1]) line(0.7, x1 - x0, (x0 + x1) / 2, sd * (halfW - 1.2));                 // edge lines
  for (let x = x0 + 4; x < x1 - 4; x += 16) line(0.9, 9, x + 4.5, 0, 0xe8e6de, 0.9);               // dashed centerline
  const markers = [];
  for (let x = x0 + 8; x < x1; x += 24) for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.9), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
    m.position.set(x, 0.8, sd * (halfW + 2.2)); g.add(m); markers.push(m); }
  // tire skid trails: two ribbons (one per main wheel) rewritten in place
  const N = 260, trails = [0, 1].map(() => { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })); m.renderOrder = 0; m.frustumCulled = false; g.add(m);
    return { geo, m, pts: [] }; });
  function setTrail(i, pts) { const t = trails[i], a = t.geo.attributes.position.array; const n = Math.min(pts.length, N); let k = 0;
    for (let j = 0; j < n - 1; j++) { const p = pts[j], q = pts[j + 1]; const dx = q[0] - p[0], dz = q[2] - p[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L * 0.45, nz = dx / L * 0.45;
      a.set([p[0] + nx, 0.05, p[2] + nz, p[0] - nx, 0.05, p[2] - nz, q[0] + nx, 0.05, q[2] + nz, p[0] - nx, 0.05, p[2] - nz, q[0] - nx, 0.05, q[2] - nz, q[0] + nx, 0.05, q[2] + nz], k); k += 18; }
    t.geo.setDrawRange(0, k / 3); t.geo.attributes.position.needsUpdate = true; }
  const mats = []; g.traverse((o) => { if (o.material) { o.material.transparent = true; mats.push([o.material, o.material.opacity]); } });
  function setOpacity(k) { mats.forEach(([m, o]) => { m.opacity = o * k; }); g.visible = k > 0.003; }
  return { group: g, setOpacity, setTrail, clearTrails() { setTrail(0, []); setTrail(1, []); }, halfW };
}
