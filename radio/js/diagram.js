// Live G1000 / ForeFlight-style GPS Moving Map & Airport Diagram (v4).
// - AIRBORNE GPS MODE: Dynamically frames the airport, Class D ring, magenta GPS line,
//   blue traffic pattern, ADS-B traffic, and your ownship — even 10 NM out!
// - GROUND DIAGRAM MODE: Tight zoom on taxiways, runway numbers, hold-short bars, and Hot Spots.
// - ACTIVE SPEAKER HIGHLIGHT: Pulses a live radio ring on whichever aircraft or Control Tower is transmitting.

const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null) n.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(n);
  return n;
}

function shortTrafficTag(label = "") {
  const clean = String(label).replace(/\s*·.*$/, "").trim();
  if (!clean) return "";
  if (clean.length <= 8) return clean;
  const parts = clean.split(/\s+/);
  return parts[parts.length - 1].slice(0, 8);
}

function matchesSpeaker(traffic, info) {
  if (!info) return false;
  const spk = `${info.speaker || ""} ${info.text || ""}`.toLowerCase();
  const role = (info.role || "").toLowerCase();
  if (traffic.role && role && traffic.role.toLowerCase() === role) return true;
  const rawLabel = (traffic.label || "").toLowerCase();
  if (!rawLabel) return false;
  // Match by full callsign or distinctive tokens (e.g. "bonanza", "44b", "cherokee", "412m", "cub", "mooney", "77x")
  const tokens = rawLabel
    .replace(/·/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !["final", "downwind", "straight", "rwy", "base", "ctaf", "traffic"].includes(tok));
  return tokens.some((tok) => spk.includes(tok));
}

export function createAirportDiagram(host, airport, { compact = false } = {}) {
  host.innerHTML = "";
  const isTowered = airport.type === "towered";
  const airportCenter = isTowered ? { x: 0, z: -55 } : { x: 0, z: -35 };
  const towerBldg = (airport.buildings || []).find((b) => b.type === "tower") || null;

  const VB_GROUND = isTowered
    ? { x: -260, y: -195, w: 540, h: 350 }
    : { x: -240, y: -95, w: 490, h: 275 };

  const svg = el("svg", {
    viewBox: `${VB_GROUND.x} ${VB_GROUND.y} ${VB_GROUND.w} ${VB_GROUND.h}`,
    class: "rd-diag-svg",
    role: "img",
    "aria-label": `${airport.name} GPS moving map and airport diagram`,
  }, host);

  // Range rings (2 NM, 4 NM, 8 NM, 10 NM at ~90 units/NM) + crosshairs
  const bg = el("g", { opacity: "0.2" }, svg);
  for (const r of [180, 360, 720, 900]) {
    el("circle", {
      cx: airportCenter.x, cy: airportCenter.z, r,
      fill: "none", stroke: "#f2f1ec", "stroke-width": 1.1, "stroke-dasharray": "5 8",
    }, bg);
  }
  el("line", { x1: -1100, y1: airportCenter.z, x2: 1100, y2: airportCenter.z, stroke: "#f2f1ec", "stroke-width": 0.7 }, bg);
  el("line", { x1: airportCenter.x, y1: -1100, x2: airportCenter.x, y2: 1100, stroke: "#f2f1ec", "stroke-width": 0.7 }, bg);

  // Class D dashed blue airspace ring (4 NM = 360 units) for towered airport
  if (isTowered) {
    el("circle", {
      cx: airportCenter.x, cy: airportCenter.z, r: 360,
      fill: "rgba(59,130,246,0.035)",
      stroke: "#3b82f6",
      "stroke-width": 2.4,
      "stroke-dasharray": "14 8",
      opacity: 0.72,
    }, svg);
    if (!compact) {
      const cd = el("text", {
        x: 245, y: -322,
        fill: "#60a5fa",
        "font-size": 14,
        "letter-spacing": "0.14em",
        opacity: 0.82,
      }, svg);
      cd.textContent = "CLASS D · 4 NM";
    }
  }

  // Visible blue traffic pattern loop (matches 3D blue pattern corridor exactly)
  let patternLine = null;
  if (airport.patternLoop && airport.patternLoop.length >= 2) {
    const pPts = airport.patternLoop.map((p) => `${p.x},${p.z}`).join(" ");
    patternLine = el("polyline", {
      points: pPts,
      fill: "none",
      stroke: "rgba(59,130,246,0.52)",
      "stroke-width": 2.4,
      "stroke-linejoin": "round",
      opacity: 0.25,
    }, svg);
  }

  // Aprons / Ramps
  for (const ap of airport.aprons || []) {
    el("rect", {
      x: ap.x - ap.w / 2,
      y: ap.z - ap.h / 2,
      width: ap.w,
      height: ap.h,
      rx: 4,
      fill: ap.nonMovement ? "#161820" : "#1d2029",
      stroke: "rgba(242,241,236,0.28)",
      "stroke-width": 1.2,
    }, svg);
    if (ap.label && !compact) {
      const t = el("text", {
        x: ap.x,
        y: ap.z + 3,
        "text-anchor": "middle",
        fill: "rgba(242,241,236,0.52)",
        "font-size": 9.5,
        "letter-spacing": "0.14em",
      }, svg);
      t.textContent = ap.label;
    }
  }

  // Taxiways
  for (const twy of airport.taxiways || []) {
    for (const [x1, z1, x2, z2] of twy.segments) {
      el("line", {
        x1, y1: z1, x2, y2: z2,
        stroke: "#262a35",
        "stroke-width": twy.width || 11,
        "stroke-linecap": "round",
      }, svg);
      el("line", {
        x1, y1: z1, x2, y2: z2,
        stroke: "#eab308",
        "stroke-width": 1.5,
        opacity: 0.85,
      }, svg);
    }
  }

  // Taxiway letter badges
  const twyLabels = isTowered
    ? [
        { x: -165, z: 34, t: "A" },
        { x: 78, z: 34, t: "A" },
        { x: -99, z: -12, t: "C" },
        { x: 124, z: -12, t: "B" },
      ]
    : [{ x: 65, z: 50, t: "A" }];

  for (const lb of twyLabels) {
    el("rect", {
      x: lb.x - 9, y: lb.z - 9, width: 18, height: 18, rx: 3,
      fill: "#0a0a0b", stroke: "#eab308", "stroke-width": 1.4,
    }, svg);
    const tx = el("text", {
      x: lb.x, y: lb.z + 4, "text-anchor": "middle",
      fill: "#eab308", "font-size": 11, "font-weight": 800,
    }, svg);
    tx.textContent = lb.t;
  }

  // Runways
  for (const rwy of airport.runways || []) {
    const isHoriz = Math.abs(rwy.x2 - rwy.x1) > Math.abs(rwy.z2 - rwy.z1);
    el("line", {
      x1: rwy.x1, y1: rwy.z1, x2: rwy.x2, y2: rwy.z2,
      stroke: "#343946",
      "stroke-width": rwy.width || 22,
      "stroke-linecap": "butt",
    }, svg);
    el("line", {
      x1: rwy.x1, y1: rwy.z1, x2: rwy.x2, y2: rwy.z2,
      stroke: "rgba(242,241,236,0.72)",
      "stroke-width": 1.5,
      "stroke-dasharray": "9 8",
    }, svg);

    const end1 = el("text", {
      x: isHoriz ? rwy.x1 + 15 : rwy.x1,
      y: isHoriz ? rwy.z1 + 4.5 : rwy.z1 + 16,
      "text-anchor": "middle",
      fill: "#f2f1ec",
      "font-size": 13,
      "font-weight": 800,
    }, svg);
    end1.textContent = rwy.ends[0];

    const end2 = el("text", {
      x: isHoriz ? rwy.x2 - 15 : rwy.x2,
      y: isHoriz ? rwy.z2 + 4.5 : rwy.z2 - 8,
      "text-anchor": "middle",
      fill: "#f2f1ec",
      "font-size": 13,
      "font-weight": 800,
    }, svg);
    end2.textContent = rwy.ends[1];
  }

  // Hold short bars
  for (const hl of airport.holdLines || []) {
    const vert = Math.abs(Math.sin(hl.angle || 0)) > 0.5;
    const hw = (hl.width || 11) * 0.65;
    el("line", {
      x1: vert ? hl.x : hl.x - hw,
      y1: vert ? hl.z - hw : hl.z,
      x2: vert ? hl.x : hl.x + hw,
      y2: vert ? hl.z + hw : hl.z,
      stroke: "#ef4444",
      "stroke-width": 3.4,
    }, svg);
  }

  // Hot spots
  for (const hs of airport.hotSpots || []) {
    el("ellipse", {
      cx: hs.x, cy: hs.z, rx: hs.rx, ry: hs.ry,
      fill: "rgba(239,68,68,0.1)",
      stroke: "#ef4444",
      "stroke-width": 1.6,
      "stroke-dasharray": "4 4",
    }, svg);
    const t = el("text", {
      x: hs.x + hs.rx - 2, y: hs.z - hs.ry + 6,
      fill: "#f87171", "font-size": 11, "font-weight": 800,
    }, svg);
    t.textContent = hs.id;
  }

  // Tower / Segmented circle marker
  for (const b of airport.buildings || []) {
    if (b.type === "tower") {
      el("circle", { cx: b.x, cy: b.z, r: 7.5, fill: "#0a0a0b", stroke: "#3b82f6", "stroke-width": 2.2 }, svg);
      const t = el("text", { x: b.x, y: b.z + 20, "text-anchor": "middle", fill: "#60a5fa", "font-size": 10, "font-weight": 700, "letter-spacing": "0.14em" }, svg);
      t.textContent = "TWR";
    } else if (b.type === "segcircle") {
      el("circle", { cx: b.x, cy: b.z, r: 10, fill: "none", stroke: "rgba(242,241,236,0.55)", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
    }
  }

  // Active blue route path (Guided mode)
  const routePath = el("polyline", {
    points: "",
    fill: "none",
    stroke: "#60a5fa",
    "stroke-width": 3.6,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    opacity: 0.95,
  }, svg);

  // Magenta GPS line (ownship -> airport center when airborne)
  const gpsLine = el("line", {
    x1: 0, y1: 0, x2: airportCenter.x, y2: airportCenter.z,
    stroke: "#e879f9",
    "stroke-width": 2.6,
    "stroke-dasharray": "10 6",
    opacity: 0,
  }, svg);

  // Active speaker highlight pulse group (renders pulsing ring on Tower or active traffic!)
  const speakerRingG = el("g", { opacity: "0" }, svg);
  const speakerOuter = el("circle", { cx: 0, cy: 0, r: 22, fill: "none", stroke: "#3b82f6", "stroke-width": 2.6, class: "rd-gps-pulse" }, speakerRingG);
  const speakerInner = el("circle", { cx: 0, cy: 0, r: 14, fill: "rgba(59,130,246,0.22)", stroke: "#60a5fa", "stroke-width": 1.6 }, speakerRingG);

  // Traffic group
  const trafficG = el("g", {}, svg);

  // Ownship icon
  const ownG = el("g", { class: "rd-ownship" }, svg);
  el("circle", { cx: 0, cy: 0, r: 15, fill: "rgba(59,130,246,0.24)" }, ownG);
  el("path", {
    d: "M 0,-11.5 L 2.6,-2.5 L 11.5,1.2 L 11.5,3.5 L 2.6,2.2 L 1.8,8.2 L 5.4,10 L 5.4,11.8 L 0,10.4 L -5.4,11.8 L -5.4,10 L -1.8,8.2 L -2.6,2.2 L -11.5,3.5 L -11.5,1.2 L -2.6,-2.5 Z",
    fill: "#3b82f6",
    stroke: "#f2f1ec",
    "stroke-width": 1.1,
  }, ownG);

  let currentTraffic = [];
  let activeSpeakerInfo = null;
  let lastOwn = { x: 0, z: 0, hdg: 0, onGround: true };
  let curIconScale = 1;

  function computeAirViewBox(ownX, ownZ) {
    // Always frame airport core + ownship + all traffic cleanly
    let minX = isTowered ? -270 : -245;
    let maxX = isTowered ? 310 : 290;
    let minZ = isTowered ? -245 : -105;
    let maxZ = isTowered ? 165 : 210;

    const include = (px, pz) => {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    };
    include(ownX, ownZ);
    for (const t of currentTraffic) include(t.x, t.z);

    let w = maxX - minX;
    let h = maxZ - minZ;
    const padX = Math.max(95, w * 0.18);
    const padZ = Math.max(75, h * 0.18);
    minX -= padX; maxX += padX;
    minZ -= padZ; maxZ += padZ;
    w = maxX - minX;
    h = maxZ - minZ;

    // Fit nicely to ~1.65:1 aspect ratio so widget uses full width & height
    const targetAspect = compact ? 1.72 : 1.55;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    if (w / h < targetAspect) {
      w = h * targetAspect;
    } else {
      h = w / targetAspect;
    }
    // Minimum airborne zoom span so pattern legs look spacious
    if (w < 680) {
      w = 680;
      h = w / targetAspect;
    }
    return { x: cx - w / 2, y: cz - h / 2, w, h };
  }

  function renderTrafficAndSpeaker() {
    trafficG.innerHTML = "";
    const sc = curIconScale;
    let matchedTraffic = null;

    for (const t of currentTraffic) {
      const isSpk = matchesSpeaker(t, activeSpeakerInfo);
      if (isSpk) matchedTraffic = t;

      const g = el("g", {
        transform: `translate(${t.x.toFixed(1)},${t.z.toFixed(1)}) scale(${sc.toFixed(2)}) rotate(${(t.hdg || 0).toFixed(1)})`,
      }, trafficG);

      // ADS-B traffic chevron
      el("path", {
        d: "M 0,-10 L 7,6 L 0,2.5 L -7,6 Z",
        fill: isSpk ? "#fde047" : "#f59e0b",
        stroke: "#0a0a0b",
        "stroke-width": 1.1,
      }, g);

      const tag = compact ? shortTrafficTag(t.label) : (t.label || "");
      if (tag) {
        const fontSize = (compact ? 11 : 10.5) * sc;
        const lb = el("text", {
          x: t.x.toFixed(1),
          y: (t.z - 13 * sc).toFixed(1),
          "text-anchor": "middle",
          fill: isSpk ? "#fef08a" : "#fbbf24",
          "font-size": fontSize.toFixed(1),
          "font-weight": 700,
          "paint-order": "stroke",
          stroke: "#0a0a0b",
          "stroke-width": (2.6 * sc).toFixed(1),
        }, trafficG);
        lb.textContent = tag;
      }
    }

    // Highlight active speaker on GPS (either a traffic aircraft OR the Tower!)
    if (matchedTraffic) {
      speakerRingG.setAttribute("opacity", "1");
      speakerRingG.setAttribute("transform", `translate(${matchedTraffic.x.toFixed(1)},${matchedTraffic.z.toFixed(1)}) scale(${sc.toFixed(2)})`);
      speakerOuter.setAttribute("stroke", "#f59e0b");
      speakerInner.setAttribute("stroke", "#fde047");
      speakerInner.setAttribute("fill", "rgba(245,158,11,0.25)");
    } else if (
      activeSpeakerInfo &&
      towerBldg &&
      ["tower", "ground"].includes((activeSpeakerInfo.role || "").toLowerCase())
    ) {
      speakerRingG.setAttribute("opacity", "1");
      speakerRingG.setAttribute("transform", `translate(${towerBldg.x.toFixed(1)},${towerBldg.z.toFixed(1)}) scale(${sc.toFixed(2)})`);
      speakerOuter.setAttribute("stroke", "#3b82f6");
      speakerInner.setAttribute("stroke", "#93c5fd");
      speakerInner.setAttribute("fill", "rgba(59,130,246,0.28)");
    } else {
      speakerRingG.setAttribute("opacity", "0");
    }
  }

  function updateOwnship(x, z, hdg, onGround = true) {
    lastOwn = { x, z, hdg, onGround };
    const vb = onGround ? VB_GROUND : computeAirViewBox(x, z);
    svg.setAttribute("viewBox", `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);

    // Scale symbols smoothly so ownship, traffic, and lines stay readable even at 10 NM
    curIconScale = onGround ? 1 : Math.max(1.05, Math.min(2.6, vb.w / 620));
    ownG.setAttribute(
      "transform",
      `translate(${x.toFixed(1)},${z.toFixed(1)}) scale(${curIconScale.toFixed(2)}) rotate(${hdg.toFixed(1)})`
    );

    if (patternLine) {
      patternLine.setAttribute("opacity", onGround ? "0.18" : "0.78");
      patternLine.setAttribute("stroke-width", (onGround ? 1.8 : 2.6 * Math.min(1.8, curIconScale)).toFixed(1));
    }
    routePath.setAttribute("stroke-width", (onGround ? 3.4 : 4.2 * Math.min(1.8, curIconScale)).toFixed(1));

    if (!onGround) {
      gpsLine.setAttribute("x1", x.toFixed(1));
      gpsLine.setAttribute("y1", z.toFixed(1));
      gpsLine.setAttribute("x2", airportCenter.x);
      gpsLine.setAttribute("y2", airportCenter.z);
      gpsLine.setAttribute("stroke-width", (2.4 * Math.min(1.9, curIconScale)).toFixed(1));
      gpsLine.setAttribute("stroke-dasharray", `${(10 * curIconScale).toFixed(0)} ${(6 * curIconScale).toFixed(0)}`);
      gpsLine.setAttribute("opacity", "0.88");
    } else {
      gpsLine.setAttribute("opacity", "0");
    }

    renderTrafficAndSpeaker();
  }

  function setRouteHint(nodeIds = []) {
    const pts = (nodeIds || [])
      .map((id) => airport.nodes[id])
      .filter(Boolean)
      .map((n) => `${n.x},${n.z}`)
      .join(" ");
    routePath.setAttribute("points", pts);
  }

  function setTraffic(list = []) {
    currentTraffic = Array.isArray(list) ? list : [];
    updateOwnship(lastOwn.x, lastOwn.z, lastOwn.hdg, lastOwn.onGround);
  }

  function setActiveSpeaker(info = null) {
    activeSpeakerInfo = info || null;
    renderTrafficAndSpeaker();
  }

  // Distance (NM) & magnetic bearing to airport center
  // Calibrated to ~90 units/NM so 10-mile inbound reads 10.0 NM and pattern legs read ~0.7-1.4 NM!
  function getGpsInfo(x, z, onGround, exactDistNm = null) {
    const dx = airportCenter.x - x;
    const dz = airportCenter.z - z;
    const distUnits = Math.hypot(dx, dz);
    const distNm = onGround
      ? 0
      : exactDistNm != null
        ? +Number(exactDistNm).toFixed(1)
        : Math.max(0.1, +(distUnits / 90).toFixed(1));
    const brg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) || 360;
    return { distNm, brg };
  }

  return { updateOwnship, setRouteHint, setTraffic, setActiveSpeaker, getGpsInfo };
}
