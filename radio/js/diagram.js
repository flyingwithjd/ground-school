import {coursePlan} from "./motion.js?v=288e2303a6";
import {pavement} from "./pavement.js?v=288e2303a6";
// Live G1000 / ForeFlight-style GPS Moving Map & Airport Diagram (v5 — KSQR Class C & KSQF CTAF).
// Supports true-heading rotated runways (10L/28R, 10R/28L, 12/30), Class C 5 NM magenta ring,
// dynamic 10 NM auto-framing, live-moving choreographed ADS-B traffic, and pulsing active-speaker rings.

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
  if (clean.length <= 9) return clean;
  const parts = clean.split(/\s+/);
  return parts[parts.length - 1].slice(0, 8);
}

function matchesSpeaker(traffic, info) {
  if (!info) return false;
  const role = (info.role || "").toLowerCase();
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

export function createAirportDiagram(host, airport, { compact = false, preview = false } = {}) {
  host.innerHTML = "";
  const isTowered = airport.type === "towered";
  const isClassB = airport.airspace==="Class B";
  const isClassC = /class\s*c/i.test(airport.airspace || "");
  const airportCenter = airport.center || { x: 0, z: 0 };
  const towerBldg = (airport.buildings || []).find((b) => b.type === "tower") || null;

  // Ground viewBox auto-fitted cleanly to the airport's rotated runways + aprons
  const vertical=Math.abs(Math.sin(airport.rotDeg*Math.PI/180))>.53;
  const VB_GROUND = preview
    ? (isTowered?{x:-380,y:-360,w:760,h:720}:{x:-350,y:-320,w:700,h:640})
    : vertical
      ? (isTowered ? {x:-320,y:-310,w:640,h:620} : {x:-250,y:-250,w:500,h:500})
      : (isTowered ? {x:-305,y:-230,w:620,h:390} : {x:-265,y:-205,w:540,h:335});

  const svg = el("svg", {
    viewBox: `${VB_GROUND.x} ${VB_GROUND.y} ${VB_GROUND.w} ${VB_GROUND.h}`,
    class: "rd-diag-svg",
    role: "img",
    "aria-label": `${airport.name} GPS moving map and airport diagram`,
  }, host);

  // Range rings (2 NM, 5 NM Class C / 4 NM, 8 NM, 10 NM at ~90 units/NM) + crosshairs
  const bg = el("g", { opacity: "0.2" }, svg);
  for (const r of [180, 450, 720, 900]) {
    el("circle", {
      cx: airportCenter.x, cy: airportCenter.z, r,
      fill: "none", stroke: "#f2f1ec", "stroke-width": 1.1, "stroke-dasharray": "5 8",
    }, bg);
  }
  el("line", { x1: -1150, y1: airportCenter.z, x2: 1150, y2: airportCenter.z, stroke: "#f2f1ec", "stroke-width": 0.7 }, bg);
  el("line", { x1: airportCenter.x, y1: -1150, x2: airportCenter.x, y2: 1150, stroke: "#f2f1ec", "stroke-width": 0.7 }, bg);

  // Class C magenta ring (5 NM = 450 units) or Class D blue ring (4 NM = 360 units)
  if (isTowered) {
    const ringR = (airport.airspaceRadiusNm || 5) * 90;
    const strokeCol = isClassC ? "#c084fc" : "#3b82f6";
    el("circle", {
      cx: airportCenter.x, cy: airportCenter.z, r: ringR,
      fill: isClassC ? "rgba(192,132,252,0.035)" : "rgba(59,130,246,0.035)",
      stroke: strokeCol,
      "stroke-width": 2.6,
      "stroke-dasharray": isClassC || isClassB ? "none" : "14 8",
      opacity: 0.75,
    }, svg);
    if (!compact) {
      const cd = el("text", {
        x: airportCenter.x + ringR * 0.66,
        y: airportCenter.z - ringR * 0.74,
        fill: strokeCol,
        "font-size": 15,
        "letter-spacing": "0.14em",
        opacity: 0.85,
      }, svg);
      cd.textContent = `${(airport.airspace || "CLASS C").toUpperCase()} · ${airport.airspaceRadiusNm || 5} NM`;
    }
  }

  // Glowing amber traffic pattern loop
  let patternLine = null;
  if (airport.patternLoop && airport.patternLoop.length >= 2) {
    const pPts = coursePlan(airport.patternLoop).map((p) => `${p.x},${p.z}`).join(" ");
    patternLine = el("polyline", {
      points: pPts,
      fill: "none",
      stroke: "rgba(255,152,41,0.58)",
      "stroke-width": 2.4,
      "stroke-linejoin": "round",
      opacity: 0.28,
    }, svg);
  }

  // Aprons / Ramps (rotated cleanly to match true runway alignment)
  for (const ap of airport.aprons || []) {
    const ag = el("g", {
      transform: `translate(${ap.x},${ap.z}) rotate(${ap.angleDeg || 0})`,
    }, svg);
    el("rect", {
      x: -ap.w / 2,
      y: -ap.h / 2,
      width: ap.w,
      height: ap.h,
      rx: 4,
      fill: ap.nonMovement ? "#161820" : "#1d2029",
      stroke: "rgba(242,241,236,0.3)",
      "stroke-width": 1.2,
    }, ag);
    if (ap.label && !compact) {
      const t = el("text", {
        x: 0,
        y: 3.5,
        "text-anchor": "middle",
        fill: "rgba(242,241,236,0.55)",
        "font-size": 9,
        "letter-spacing": "0.12em",
      }, ag);
      t.textContent = ap.label;
    }
  }

  const layout=pavement(airport);
  const points=path=>path.map(([x,y])=>x.toFixed(2)+","+y.toFixed(2)).join(" ");
  for(const corner of layout.corners)el("polygon",{points:points(corner),fill:"#262b38"},svg);
  // Taxiways
  for (const twy of airport.taxiways || []) {
    for (const [x1, z1, x2, z2] of twy.segments) {
      el("line", {
        x1, y1: z1, x2, y2: z2,
        stroke: "#262b38",
        "stroke-width": twy.width || 11,
        "stroke-linecap": "round",
      }, svg);
    }
  }

  // Taxiway letter badges (read dynamically from airport.twyLabels)
  for (const lb of airport.twyLabels || []) {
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

  // Runways (works at ANY true magnetic angle!)
  for (const rwy of airport.runways || []) {
    const dx = rwy.x2 - rwy.x1;
    const dz = rwy.z2 - rwy.z1;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;

    el("line", {
      x1: rwy.x1, y1: rwy.z1, x2: rwy.x2, y2: rwy.z2,
      stroke: "#363c4b",
      "stroke-width": rwy.width || 22,
      "stroke-linecap": "butt",
    }, svg);
    el("line", {
      x1: rwy.x1, y1: rwy.z1, x2: rwy.x2, y2: rwy.z2,
      stroke: "rgba(242,241,236,0.74)",
      "stroke-width": 1.5,
      "stroke-dasharray": "9 8",
    }, svg);

    const end1 = el("text", {
      x: (rwy.x1 + ux * 38).toFixed(1),
      y: (rwy.z1 + uz * 38 + 4).toFixed(1),
      "text-anchor": "middle",
      fill: "#f2f1ec",
      "font-size": rwy.ends[0].length > 2 ? 10.5 : 12.5,
      "font-weight": 800,
    }, svg);
    end1.textContent = rwy.ends[0];

    const end2 = el("text", {
      x: (rwy.x2 - ux * 38).toFixed(1),
      y: (rwy.z2 - uz * 38 + 4).toFixed(1),
      "text-anchor": "middle",
      fill: "#f2f1ec",
      "font-size": rwy.ends[1].length > 2 ? 10.5 : 12.5,
      "font-weight": 800,
    }, svg);
    end2.textContent = rwy.ends[1];
    if (preview) {
      // Labels stay at their approach thresholds. The arrow points along
      // the selected magnetic heading, with north fixed at the top.
      if(rwy.ends[1]===airport.activeRunway) {
        const x=(rwy.x1+rwy.x2)/2,z=(rwy.z1+rwy.z2)/2;
        const direction=Math.atan2(-ux,uz)*180/Math.PI;
        el("path",{class:"rd-heading-arrow",transform:`translate(${x} ${z}) rotate(${direction})`,
          d:"M0 99 V-99 M-22 -71 L0 -99 22 -71",stroke:"#ffad42","stroke-width":9,
          "stroke-linecap":"round","stroke-linejoin":"round",fill:"none"},svg);
        svg.setAttribute("aria-label",`${airport.name}, north up. Runway ${airport.activeRunway}, ${Math.round((direction+360)%360)||360} degrees magnetic.`);
      }
      for(const [i,t] of [end1,end2].entries()) {
        const sign=i?1:-1;
        t.dataset.dyn="1";
        t.setAttribute("x",(i?rwy.x2:rwy.x1)+sign*ux*49);
        t.setAttribute("y",(i?rwy.z2:rwy.z1)+sign*uz*49+13);
        t.setAttribute("font-size",isTowered?39:48);
        t.setAttribute("fill",i?"#ffda65":"#fff");
      }
    }
  }

  for(const {kind,path} of layout.paint){
    if(kind==="white"||kind==="edge")continue;
    el("polyline",{points:points(path),fill:"none",stroke:"#eab308","stroke-width":1.35,
      "stroke-linejoin":"round","stroke-linecap":"round",opacity:.88},svg);
  }
  // Hold-short bars (exact arbitrary rotation!)
  for (const hl of airport.holdLines || []) {
    const hw = (hl.width || 11) * 0.65;
    const c = Math.cos(hl.angle || 0);
    const s = Math.sin(hl.angle || 0);
    el("line", {
      x1: (hl.x - c * hw).toFixed(1),
      y1: (hl.z + s * hw).toFixed(1),
      x2: (hl.x + c * hw).toFixed(1),
      y2: (hl.z - s * hw).toFixed(1),
      stroke: "#ef4444",
      "stroke-width": 3.4,
    }, svg);
  }

  // Hot spots
  for (const hs of airport.hotSpots || []) {
    el("ellipse", {
      cx: hs.x, cy: hs.z, rx: hs.rx, ry: hs.ry,
      fill: "rgba(239,68,68,0.12)",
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
      el("circle", { cx: b.x, cy: b.z, r: 7.5, fill: "#0a0a0b", stroke: "#ff9829", "stroke-width": 2.2 }, svg);
      const t = el("text", { x: b.x, y: b.z - 12, "text-anchor": "middle", fill: "#ffad42", "font-size": 10, "font-weight": 700, "letter-spacing": "0.14em" }, svg);
      t.textContent = "TWR";
    } else if (b.type === "segcircle") {
      el("circle", { cx: b.x, cy: b.z, r: 10, fill: "none", stroke: "rgba(242,241,236,0.55)", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
    }
  }

  // Active amber route path (Guided mode)
  const routePath = el("polyline", {
    points: "",
    fill: "none",
    stroke: "#ffad42",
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

  // Active speaker pulsing ring
  const speakerRingG = el("g", { opacity: "0" }, svg);
  const speakerOuter = el("circle", { cx: 0, cy: 0, r: 22, fill: "none", stroke: "#ff9829", "stroke-width": 2.6, class: "rd-gps-pulse" }, speakerRingG);
  const speakerInner = el("circle", { cx: 0, cy: 0, r: 14, fill: "rgba(255,152,41,0.22)", stroke: "#ffad42", "stroke-width": 1.6 }, speakerRingG);

  const trafficG = el("g", {}, svg);

  // Ownship icon
  const ownG = el("g", { class: "rd-ownship" }, svg);
  el("circle", { cx: 0, cy: 0, r: 15, fill: "rgba(255,152,41,0.24)" }, ownG);
  el("path", {
    d: "M 0,-11.5 L 2.6,-2.5 L 11.5,1.2 L 11.5,3.5 L 2.6,2.2 L 1.8,8.2 L 5.4,10 L 5.4,11.8 L 0,10.4 L -5.4,11.8 L -5.4,10 L -1.8,8.2 L -2.6,2.2 L -11.5,3.5 L -11.5,1.2 L -2.6,-2.5 Z",
    fill: "#ff9829",
    stroke: "#f2f1ec",
    "stroke-width": 1.1,
  }, ownG);

  let currentTraffic = [];
  let activeSpeakerInfo = null;
  let lastOwn = { x: 0, z: 0, hdg: 0, onGround: true };
  let curIconScale = 1;

  function computeAirViewBox(ownX, ownZ) {
    let minX = isTowered ? -310 : -260;
    let maxX = isTowered ? 330 : 300;
    let minZ = isTowered ? -270 : -240;
    let maxZ = isTowered ? 220 : 185;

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

    const targetAspect = compact ? 1.72 : 1.55;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    if (w / h < targetAspect) w = h * targetAspect;
    else h = w / targetAspect;
    if (w < 680) {
      w = 680;
      h = w / targetAspect;
    }
    return { x: cx - w / 2, y: cz - h / 2, w, h };
  }

  // Map labels that would render under 11 px at the current zoom are hidden instead of shown unreadably small.
  let pxPerUnit = 0;
  function fitTexts(vb) {
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const ppu = Math.min(r.width / vb.w, r.height / vb.h);
    if (Math.abs(ppu - pxPerUnit) < 1e-4) return;
    pxPerUnit = ppu;
    svg.querySelectorAll("text").forEach((t) => {
      if (t.dataset.dyn) return;
      if (!t.dataset.fs) t.dataset.fs = String(parseFloat(t.getAttribute("font-size") || getComputedStyle(t).fontSize) || 11);
      t.style.display = +t.dataset.fs * ppu < 11 ? "none" : "";
    });
  }

  function renderTrafficAndSpeaker() {
    trafficG.innerHTML = "";
    const sc = curIconScale;
    let matchedTraffic = null;

    for (const t of currentTraffic) {
      const isSpk = matchesSpeaker(t, activeSpeakerInfo);
      if (isSpk) matchedTraffic = t;

      const g = el("g", {
        transform: `translate(${(t.x || 0).toFixed(1)},${(t.z || 0).toFixed(1)}) scale(${sc.toFixed(2)}) rotate(${(t.hdg || 0).toFixed(1)})`,
      }, trafficG);

      const isJet = t.kind === "jet";
      el("path", {
        d: isJet ? "M 0,-11 L 8,5 L 0,2 L -8,5 Z" : "M 0,-10 L 7,6 L 0,2.5 L -7,6 Z",
        fill: isSpk ? "#fde047" : isJet ? "#38bdf8" : "#f59e0b",
        stroke: "#0a0a0b",
        "stroke-width": 1.1,
      }, g);

      // The aircraft that is talking gets its full callsign; others a short tag in the mini map.
      const tag = compact && !isSpk ? shortTrafficTag(t.label) : (t.label || "");
      if (tag) {
        // Never smaller than 11.5 screen px, whatever the map zoom.
        const fontSize = Math.max((compact ? 11 : 10.5) * sc, 11.5 / (pxPerUnit || 1));
        const lb = el("text", {
          x: (t.x || 0).toFixed(1),
          y: ((t.z || 0) - 13 * sc).toFixed(1),
          "text-anchor": "middle",
          fill: isSpk ? "#fef08a" : isJet ? "#bae6fd" : "#fbbf24",
          "font-size": fontSize.toFixed(1),
          "font-weight": 700,
          "paint-order": "stroke",
          stroke: "#0a0a0b",
          "stroke-width": (2.6 * sc).toFixed(1),
        }, trafficG);
        lb.textContent = tag;
        lb.dataset.dyn = "1";
      }
    }

    if (matchedTraffic) {
      speakerRingG.setAttribute("opacity", "1");
      speakerRingG.setAttribute("transform", `translate(${(matchedTraffic.x || 0).toFixed(1)},${(matchedTraffic.z || 0).toFixed(1)}) scale(${sc.toFixed(2)})`);
      speakerOuter.setAttribute("stroke", "#f59e0b");
      speakerInner.setAttribute("stroke", "#fde047");
      speakerInner.setAttribute("fill", "rgba(245,158,11,0.25)");
    } else if (
      activeSpeakerInfo &&
      towerBldg &&
      ["tower", "ground", "approach"].includes((activeSpeakerInfo.role || "").toLowerCase())
    ) {
      speakerRingG.setAttribute("opacity", "1");
      speakerRingG.setAttribute("transform", `translate(${towerBldg.x.toFixed(1)},${towerBldg.z.toFixed(1)}) scale(${sc.toFixed(2)})`);
      speakerOuter.setAttribute("stroke", "#ff9829");
      speakerInner.setAttribute("stroke", "#93c5fd");
      speakerInner.setAttribute("fill", "rgba(255,152,41,0.28)");
    } else {
      speakerRingG.setAttribute("opacity", "0");
    }
  }

  function updateOwnship(x, z, hdg, onGround = true) {
    lastOwn = { x, z, hdg, onGround };
    // On the ground the map shows the airport, unless an airborne aircraft is talking: then zoom
    // out so you can see where it is.
    const spkT = activeSpeakerInfo ? currentTraffic.find((t) => matchesSpeaker(t, activeSpeakerInfo)) : null;
    const spkOutside = spkT && (spkT.x < VB_GROUND.x || spkT.x > VB_GROUND.x + VB_GROUND.w || spkT.z < VB_GROUND.y || spkT.z > VB_GROUND.y + VB_GROUND.h);
    const vb = onGround && !spkOutside ? VB_GROUND : computeAirViewBox(x, z);
    svg.setAttribute("viewBox", `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
    fitTexts(vb);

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
    const nodes=(nodeIds||[]).map(id=>airport.nodes[id]).filter(Boolean);
    const pts=coursePlan(nodes.flatMap((node,i)=>i && node.via ? [...node.via,node] : [node]))
      .map((n) => `${n.x},${n.z}`)
      .join(" ");
    routePath.setAttribute("points", pts);
  }

  function setTraffic(list = []) {
    currentTraffic = (Array.isArray(list) ? list : []).map((t) => {
      if (t.nodeId && airport.nodes[t.nodeId]) {
        const n = airport.nodes[t.nodeId];
        return { ...t, x: n.x, z: n.z, hdg: n.hdg };
      }
      return t;
    });
    renderTrafficAndSpeaker();
  }

  function setActiveSpeaker(info = null) {
    activeSpeakerInfo = info || null;
    renderTrafficAndSpeaker();
  }

  // The pattern is drawn larger than true scale so the legs stay readable, while far nodes sit at
  // 90 units per NM. Interpolate between the airport's own labelled nodes so the live GPS readout
  // always agrees with the distances the prompts state.
  const distTable = (() => {
    const pts = Object.entries(airport.nodes || {})
      .filter(([key,n]) => n && n.ground === false && n.distNm != null && !/^(final_|short_fin)/.test(key))
      .map(([,n])=>n)
      .map((n) => [Math.hypot(n.x - airportCenter.x, n.z - airportCenter.z), n.distNm])
      .sort((p, q) => p[0] - q[0]);
    const out = [[0, 0]];
    for (const [u, nm] of pts) {
      const last = out[out.length - 1];
      if (u > last[0] + 1 && nm >= last[1]) out.push([u, nm]);
    }
    return out;
  })();
  function unitsToNm(u) {
    for (let i = 1; i < distTable.length; i++) {
      const [u1, n1] = distTable[i];
      if (u <= u1) { const [u0, n0] = distTable[i - 1]; return n0 + ((u - u0) / (u1 - u0)) * (n1 - n0); }
    }
    const [uL, nL] = distTable[distTable.length - 1];
    return distTable.length > 1 ? nL + (u - uL) / 90 : u / 90;
  }

  function getGpsInfo(x, z, onGround, exactDistNm = null) {
    const dx = airportCenter.x - x;
    const dz = airportCenter.z - z;
    const distUnits = Math.hypot(dx, dz);
    const distNm = onGround
      ? 0
      : exactDistNm != null
        ? +Number(exactDistNm).toFixed(1)
        : Math.max(0.1, +unitsToNm(distUnits).toFixed(1));
    const brg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) || 360;
    return { distNm, brg };
  }

  return { updateOwnship, setRouteHint, setTraffic, setActiveSpeaker, getGpsInfo, unitsToNm };
}
