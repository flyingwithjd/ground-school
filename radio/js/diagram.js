// Live SVG Airport Diagram & Traffic Pattern Mini-Map.
// Matches Squawk School's technical schematic style with real FAA colors for hold lines and hot spots.

const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null) n.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(n);
  return n;
}

export function createAirportDiagram(host, airport) {
  host.innerHTML = "";
  const isTowered = airport.type === "towered";
  // Generous viewBox covering ground & nearby pattern legs
  const vb = isTowered ? "-310 -240 660 400" : "-270 -120 570 340";
  const svg = el("svg", { viewBox: vb, class: "rd-diag-svg", role: "img", "aria-label": `${airport.name} airport diagram` }, host);

  // Subtle background grid
  const bg = el("g", { opacity: "0.14" }, svg);
  for (let x = -300; x <= 340; x += 40) {
    el("line", { x1: x, y1: -240, x2: x, y2: 260, stroke: "#f2f1ec", "stroke-width": 0.6 }, bg);
  }
  for (let z = -240; z <= 260; z += 40) {
    el("line", { x1: -300, y1: z, x2: 340, y2: z, stroke: "#f2f1ec", "stroke-width": 0.6 }, bg);
  }

  // Aprons / Ramps
  for (const ap of airport.aprons || []) {
    el("rect", {
      x: ap.x - ap.w / 2,
      y: ap.z - ap.h / 2,
      width: ap.w,
      height: ap.h,
      rx: 4,
      fill: ap.nonMovement ? "#16171d" : "#1c1e26",
      stroke: "rgba(242,241,236,0.28)",
      "stroke-width": 1.2,
    }, svg);
    if (ap.label) {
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
        stroke: "#23262f",
        "stroke-width": twy.width || 11,
        "stroke-linecap": "round",
      }, svg);
      el("line", {
        x1, y1: z1, x2, y2: z2,
        stroke: "#eab308",
        "stroke-width": 1.4,
        opacity: 0.78,
      }, svg);
    }
  }

  // Taxiway letter badges
  const twyLabels = isTowered
    ? [
        { x: -165, z: 33, t: "A" },
        { x: 145, z: 33, t: "A" },
        { x: -97, z: -12, t: "C" },
        { x: 122, z: -12, t: "B" },
      ]
    : [
        { x: 65, z: 48, t: "A" },
      ];
  for (const lb of twyLabels) {
    el("rect", {
      x: lb.x - 8, y: lb.z - 8, width: 16, height: 16, rx: 3,
      fill: "#0a0a0b", stroke: "#eab308", "stroke-width": 1.2,
    }, svg);
    const tx = el("text", {
      x: lb.x, y: lb.z + 3.8, "text-anchor": "middle",
      fill: "#eab308", "font-size": 10.5, "font-weight": 700,
    }, svg);
    tx.textContent = lb.t;
  }

  // Runways
  for (const rwy of airport.runways || []) {
    const isHoriz = Math.abs(rwy.x2 - rwy.x1) > Math.abs(rwy.z2 - rwy.z1);
    el("line", {
      x1: rwy.x1, y1: rwy.z1, x2: rwy.x2, y2: rwy.z2,
      stroke: "#2d313b",
      "stroke-width": rwy.width || 22,
      "stroke-linecap": "butt",
    }, svg);
    el("line", {
      x1: rwy.x1, y1: rwy.z1, x2: rwy.x2, y2: rwy.z2,
      stroke: "rgba(242,241,236,0.55)",
      "stroke-width": 1.4,
      "stroke-dasharray": "9 8",
    }, svg);

    // End labels
    const end1 = el("text", {
      x: isHoriz ? rwy.x1 + 14 : rwy.x1,
      y: isHoriz ? rwy.z1 + 4 : rwy.z1 + 16,
      "text-anchor": "middle",
      fill: "#f2f1ec",
      "font-size": 12,
      "font-weight": 800,
    }, svg);
    end1.textContent = rwy.ends[0];

    const end2 = el("text", {
      x: isHoriz ? rwy.x2 - 14 : rwy.x2,
      y: isHoriz ? rwy.z2 + 4 : rwy.z2 - 8,
      "text-anchor": "middle",
      fill: "#f2f1ec",
      "font-size": 12,
      "font-weight": 800,
    }, svg);
    end2.textContent = rwy.ends[1];
  }

  // Hold short bars (red/yellow markers)
  for (const hl of airport.holdLines || []) {
    const vert = Math.abs(Math.sin(hl.angle || 0)) > 0.5;
    const hw = (hl.width || 11) * 0.58;
    el("line", {
      x1: vert ? hl.x : hl.x - hw,
      y1: vert ? hl.z - hw : hl.z,
      x2: vert ? hl.x : hl.x + hw,
      y2: vert ? hl.z + hw : hl.z,
      stroke: "#dc2626",
      "stroke-width": 3,
    }, svg);
  }

  // Hot spots
  for (const hs of airport.hotSpots || []) {
    el("ellipse", {
      cx: hs.x, cy: hs.z, rx: hs.rx, ry: hs.ry,
      fill: "rgba(220,38,38,0.08)",
      stroke: "#ef4444",
      "stroke-width": 1.5,
      "stroke-dasharray": "4 4",
    }, svg);
    const t = el("text", {
      x: hs.x + hs.rx - 4, y: hs.z - hs.ry + 6,
      fill: "#f87171", "font-size": 10, "font-weight": 700,
    }, svg);
    t.textContent = hs.id;
  }

  // Tower / Segmented circle marker
  for (const b of airport.buildings || []) {
    if (b.type === "tower") {
      el("circle", { cx: b.x, cy: b.z, r: 7, fill: "#0a0a0b", stroke: "#3b82f6", "stroke-width": 1.8 }, svg);
      const t = el("text", { x: b.x, y: b.z + 18, "text-anchor": "middle", fill: "#3b82f6", "font-size": 9, "letter-spacing": "0.14em" }, svg);
      t.textContent = "TWR";
    } else if (b.type === "segcircle") {
      el("circle", { cx: b.x, cy: b.z, r: 10, fill: "none", stroke: "rgba(242,241,236,0.5)", "stroke-width": 1.4, "stroke-dasharray": "3 3" }, svg);
    }
  }

  // Route hint path
  const routePath = el("polyline", {
    points: "",
    fill: "none",
    stroke: "#3b82f6",
    "stroke-width": 2.8,
    "stroke-dasharray": "6 5",
    opacity: 0.9,
  }, svg);

  // Traffic group
  const trafficG = el("g", {}, svg);

  // Ownship icon (crisp glowing blue airplane pointer)
  const ownG = el("g", { class: "rd-ownship" }, svg);
  el("circle", { cx: 0, cy: 0, r: 12, fill: "rgba(59,130,246,0.18)" }, ownG);
  el("path", {
    d: "M 0,-9 L 2.2,-2 L 9,1 L 9,3 L 2.2,2 L 1.6,7 L 4.5,8.5 L 4.5,10 L 0,9 L -4.5,10 L -4.5,8.5 L -1.6,7 L -2.2,2 L -9,3 L -9,1 L -2.2,-2 Z",
    fill: "#3b82f6",
    stroke: "#f2f1ec",
    "stroke-width": 0.8,
  }, ownG);

  // North indicator
  const north = el("g", { transform: isTowered ? "translate(320,-210)" : "translate(272,-92)" }, svg);
  el("path", { d: "M0,-12 L4,4 L0,1 L-4,4 Z", fill: "rgba(242,241,236,0.55)" }, north);
  const nt = el("text", { x: 0, y: 15, "text-anchor": "middle", fill: "rgba(242,241,236,0.55)", "font-size": 9 }, north);
  nt.textContent = "N";

  function updateOwnship(x, z, hdg) {
    ownG.setAttribute("transform", `translate(${x.toFixed(1)},${z.toFixed(1)}) rotate(${hdg.toFixed(1)})`);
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
      el("path", {
        d: "M 0,-7 L 1.8,-1.5 L 7,1 L 7,2.5 L 1.8,1.5 L 1.2,5.5 L 3.5,6.8 L 3.5,8 L 0,7 L -3.5,8 L -3.5,6.8 L -1.2,5.5 L -1.8,1.5 L -7,2.5 L -7,1 L -1.8,-1.5 Z",
        fill: "#f59e0b",
        opacity: 0.9,
      }, g);
      if (t.label) {
        const lb = el("text", {
          x: t.x,
          y: t.z - 11,
          "text-anchor": "middle",
          fill: "#fbbf24",
          "font-size": 9,
          "font-weight": 600,
        }, trafficG);
        lb.textContent = t.label;
      }
    }
  }

  return { updateOwnship, setRouteHint, setTraffic };
}
