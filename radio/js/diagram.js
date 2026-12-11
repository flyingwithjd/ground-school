// Live G1000 / ForeFlight-style GPS Moving Map & Airport Diagram.
// Automatically adapts between:
//  - AIRBORNE GPS MODE: Wide view showing Class D ring (4 NM), magenta Direct-To course line
//    from your aircraft to the runway, distance (NM), bearing, pattern arrows, and ADS-B traffic.
//  - GROUND DIAGRAM MODE: Tight zoom on taxiways, runway numbers, hold-short bars, and Hot Spots.

const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null) n.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(n);
  return n;
}

export function createAirportDiagram(host, airport, { compact = false } = {}) {
  host.innerHTML = "";
  const isTowered = airport.type === "towered";

  const VB_GROUND = isTowered ? "-260 -195 540 350" : "-240 -95 490 275";
  const VB_AIR    = isTowered ? "-390 -290 830 500" : "-330 -150 680 480";

  const svg = el("svg", {
    viewBox: VB_GROUND,
    class: "rd-diag-svg",
    role: "img",
    "aria-label": `${airport.name} GPS moving map and airport diagram`,
  }, host);

  // Subtle radar/GPS range rings + crosshairs
  const bg = el("g", { opacity: "0.18" }, svg);
  for (const r of [120, 240, 360]) {
    el("circle", { cx: 0, cy: -45, r, fill: "none", stroke: "#f2f1ec", "stroke-width": 0.7, "stroke-dasharray": "3 6" }, bg);
  }
  el("line", { x1: -420, y1: -45, x2: 460, y2: -45, stroke: "#f2f1ec", "stroke-width": 0.5 }, bg);
  el("line", { x1: 0, y1: -320, x2: 0, y2: 340, stroke: "#f2f1ec", "stroke-width": 0.5 }, bg);

  // Class D dashed blue airspace ring (4 NM) for towered airport
  if (isTowered) {
    el("circle", {
      cx: 0, cy: -55, r: 295,
      fill: "rgba(59,130,246,0.035)",
      stroke: "#3b82f6",
      "stroke-width": 1.6,
      "stroke-dasharray": "10 6",
      opacity: 0.7,
    }, svg);
    const cd = el("text", {
      x: 208, y: -252,
      fill: "#60a5fa",
      "font-size": 10,
      "letter-spacing": "0.14em",
      opacity: 0.8,
    }, svg);
    cd.textContent = "CLASS D · 4 NM";
  }

  // Subtle ghost pattern outline (never competes with magenta GPS line or active blue route)
  if (airport.patternLoop && airport.patternLoop.length >= 2) {
    const pPts = airport.patternLoop.map((p) => `${p.x},${p.z}`).join(" ");
    el("polyline", {
      points: pPts,
      fill: "none",
      stroke: "rgba(242,241,236,0.22)",
      "stroke-width": 1.4,
      "stroke-dasharray": "5 5",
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
      stroke: "rgba(242,241,236,0.68)",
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
      el("circle", { cx: b.x, cy: b.z, r: 7, fill: "#0a0a0b", stroke: "#3b82f6", "stroke-width": 2 }, svg);
      const t = el("text", { x: b.x, y: b.z + 19, "text-anchor": "middle", fill: "#60a5fa", "font-size": 9.5, "letter-spacing": "0.14em" }, svg);
      t.textContent = "TWR";
    } else if (b.type === "segcircle") {
      el("circle", { cx: b.x, cy: b.z, r: 10, fill: "none", stroke: "rgba(242,241,236,0.55)", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
    }
  }

  // Guided active taxi/leg path (only when Guided mode active)
  const routePath = el("polyline", {
    points: "",
    fill: "none",
    stroke: "#3b82f6",
    "stroke-width": 3,
    "stroke-dasharray": "7 5",
    opacity: 0.92,
  }, svg);

  // Magenta GPS Direct-To course line (ownship -> airport center when airborne!)
  const airportCenter = isTowered ? { x: 0, z: -55 } : { x: 0, z: -35 };
  const gpsLine = el("line", {
    x1: 0, y1: 0, x2: airportCenter.x, y2: airportCenter.z,
    stroke: "#e879f9",
    "stroke-width": 2.4,
    "stroke-dasharray": "8 4",
    opacity: 0,
  }, svg);

  // Traffic group
  const trafficG = el("g", {}, svg);

  // Ownship icon
  const ownG = el("g", { class: "rd-ownship" }, svg);
  el("circle", { cx: 0, cy: 0, r: 14, fill: "rgba(59,130,246,0.2)" }, ownG);
  el("path", {
    d: "M 0,-11 L 2.5,-2.5 L 11,1.2 L 11,3.4 L 2.5,2.2 L 1.8,8 L 5.2,9.8 L 5.2,11.6 L 0,10.2 L -5.2,11.6 L -5.2,9.8 L -1.8,8 L -2.5,2.2 L -11,3.4 L -11,1.2 L -2.5,-2.5 Z",
    fill: "#3b82f6",
    stroke: "#f2f1ec",
    "stroke-width": 1,
  }, ownG);

  let currentMode = "ground";

  function updateOwnship(x, z, hdg, onGround = true) {
    ownG.setAttribute("transform", `translate(${x.toFixed(1)},${z.toFixed(1)}) rotate(${hdg.toFixed(1)})`);

    const wantMode = onGround ? "ground" : "air";
    if (wantMode !== currentMode) {
      currentMode = wantMode;
      svg.setAttribute("viewBox", wantMode === "air" ? VB_AIR : VB_GROUND);
    }

    if (!onGround) {
      gpsLine.setAttribute("x1", x.toFixed(1));
      gpsLine.setAttribute("y1", z.toFixed(1));
      gpsLine.setAttribute("x2", airportCenter.x);
      gpsLine.setAttribute("y2", airportCenter.z);
      gpsLine.setAttribute("opacity", "0.85");
    } else {
      gpsLine.setAttribute("opacity", "0");
    }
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
    trafficG.innerHTML = "";
    for (const t of list) {
      const g = el("g", { transform: `translate(${t.x},${t.z}) rotate(${t.hdg || 0})` }, trafficG);
      // ADS-B diamond chevron
      el("path", {
        d: "M 0,-9 L 6,5 L 0,2 L -6,5 Z",
        fill: "#f59e0b",
        stroke: "#0a0a0b",
        "stroke-width": 0.9,
      }, g);
      if (t.label && !compact) {
        const lb = el("text", {
          x: t.x,
          y: t.z - 12,
          "text-anchor": "middle",
          fill: "#fbbf24",
          "font-size": 10,
          "font-weight": 700,
        }, trafficG);
        lb.textContent = t.label;
      }
    }
  }

  // Helper returning distance (NM) & bearing to airport center for GPS HUD pill
  function getGpsInfo(x, z, onGround) {
    const dx = airportCenter.x - x;
    const dz = airportCenter.z - z;
    const distUnits = Math.hypot(dx, dz);
    // Calibrated so inbound_s / inbound_e (~320-400 units) reads cleanly ~8-10 NM, pattern ~1-2 NM
    const distNm = onGround ? 0 : Math.max(0.2, +(distUnits / 38).toFixed(1));
    const brg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) || 360;
    return { distNm, brg };
  }

  return { updateOwnship, setRouteHint, setTraffic, getGpsInfo };
}
