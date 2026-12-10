// Sectional chart reader (FAA Aeronautical Chart User's Guide; PHAK 16): one made-up chart, three drills.
// Find it: a prompt names a chart item; tap it. Divert: a reason to leave the planned route; tap an airport and read
// the course, distance, time, fuel and hazards on the line. Lost: a description of what's below you; tap where you
// think you are, then check it with a VOR radial. Chart colors are kept on purpose (blue = towered, magenta =
// nontowered). Static scene: draws only on a tap. 1 chart unit = 0.5 NM. Not for navigation.
import { chips, row } from "./base.js?v=9c58382cdd";
import { h } from "../core/util.js?v=9c58382cdd";
import { pxScene, T, L, C, P, R, hit, wrapT, ACC, INK, GRAY } from "./kit.js?v=9c58382cdd";
const MAG = "#D946EF", BLU = "#60A5FA", VAR = 6, TAS = 110, GPH = 8.5;
const SRC = `<span class="src">FAA Aeronautical Chart User's Guide · PHAK 16</span>`;
// chart geometry (units; x east, y south; 100 x 80 units = 50 x 40 NM)
const AP = { twr: [34, 44], soft: [12, 14], pine: [14, 62], cedar: [84, 62], pvt: [88, 10] };
const VOR = [62, 58], OBS = [48, 30], TALL = [78, 32], LAKE = [70, 18], RST = [40, 4, 58, 20], CLSD_R = 8, VIG_R = 9;
const riverY = (x) => { const t = x / 100; return 22 + 38 * t + 3 * Math.sin(7 * t); };
const hwyY = (x) => 62 - 0.22 * x, railX = (y) => 20 + 0.45 * y;
const RXH = (() => { const y = (62 - 0.22 * 20) / (1 + 0.22 * 0.45); return [railX(y), y]; })();   // railroad crosses highway
// [name, what it is, explanation]
const IT = {
  twr: ["Riverton", "a towered airport", "Blue means a control tower. Runways inside the circle: hard-surfaced, 1,500 to 8,069 ft. Ticks: fuel. Star: rotating beacon. <strong>CT – 119.2★ⓒ</strong>: tower on 119.2, part-time (★), and it's the CTAF (ⓒ) when the tower is closed. <strong>1043 L 55</strong>: 1,043 ft MSL, lighted, 5,500 ft longest runway."],
  clsd: ["Class D airspace", "Class D airspace", "The dashed blue ring is Class D airspace. <strong>[30]</strong> is its ceiling in hundreds of feet MSL: surface to 3,000 ft. Two-way radio contact with the tower is required before you enter."],
  soft: ["Hilltop", "a soft-surface airport", "An open circle with no runway inside: not hard-surfaced (turf or gravel). <strong>1610 – 22</strong>: 1,610 ft MSL, a dash for no runway lights, 2,200 ft longest runway. No ticks: no fuel."],
  pine: ["Pine Bluff", "a nontowered airport", "Magenta: no tower. Ticks: fuel. <strong>880 L 41 122.7ⓒ</strong>: 880 ft MSL, lighted, 4,100 ft runway, and 122.7 is the CTAF where you announce your position."],
  cedar: ["Cedar Flat", "a nontowered airport", "Magenta: no tower. Ticks: fuel. <strong>1240 L 32 122.8ⓒ</strong>: 1,240 ft MSL, lighted, 3,200 ft runway, CTAF 122.8."],
  pvt: ["Lake Ridge", "a private airport", "An <strong>R</strong> in a circle with <strong>(Pvt)</strong>: a private-use airport. Land there only with the owner's permission, or in an emergency. It's shown because it's a landmark and an emergency option."],
  vor: ["STONE VORTAC", "a VORTAC", "A VORTAC with a compass rose turned to magnetic north, so you read radials straight off the chart. <strong>STONE 112.4 STN</strong>: name, frequency and identifier."],
  obs: ["Tower 1549 (512)", "an obstacle under 1,000 ft AGL", "A tower under 1,000 ft tall. Bold: its top in feet MSL (<strong>1549</strong>). In parentheses: its height above the ground (<strong>512</strong>)."],
  tall: ["Tower 2049 (1105)", "an obstacle 1,000 ft or more AGL", "The taller symbol marks an obstacle 1,000 ft or more above the ground; the flashes show it's lighted. <strong>2049 (1105)</strong>: top at 2,049 ft MSL, 1,105 ft above the ground."],
  rst: ["R-4401", "restricted airspace", "A blue hatched border marks restricted airspace. Entering it while it's active needs permission from the controlling agency; its altitudes and times are in the chart's Special Use Airspace table. Hazards like artillery fire can be invisible."],
  wpt: ["VPLKE", "a VFR waypoint", "A magenta four-point star is a VFR waypoint, with a five-letter ident starting with VP you can load into a GPS. This one sits over a lake you can see."],
  mef: ["Maximum Elevation Figure", "a Maximum Elevation Figure", "The big number in each quadrant is the Maximum Elevation Figure: the highest terrain or obstacle in that quadrant plus an allowance, rounded up, in thousands and hundreds of feet MSL. <strong>2⁵</strong> = 2,500 ft."],
  iso: ["Isogonic line 6°E", "the magnetic variation line", "A dashed magenta isogonic line joins points with the same magnetic variation. <strong>6°E</strong>: subtract 6° from a true course to get magnetic (east is least)."],
  vig: ["Class E from 700 ft", "Class E that starts at 700 ft AGL", "The fuzzy magenta band (a vignette) shows Class E airspace starting at 700 ft above the ground, instead of the usual 1,200 ft. It supports instrument approaches into Cedar Flat."],
  rail: ["Railroad", "a railroad", "A line with cross ticks is a railroad: a good checkpoint, because it's straight and easy to follow."],
  hwy: ["Highway", "a highway", "A road. Roads, rivers, railroads and towns make the best checkpoints; small ones change faster than the chart does."],
  river: ["River", "a river", "Blue lines are water. A river bend or a lake is a strong checkpoint because its shape is unique."],
  town: ["Riverton (town)", "a town", "Yellow is a built-up area. Its shape helps you confirm which town is below you."],
};
const FIND = ["twr", "soft", "pvt", "vor", "tall", "rst", "clsd", "wpt", "mef", "iso", "vig", "rail", "pine"];
const PROMPT = { pine: "a nontowered airport with fuel and lights" };
const DIV = [
  { t: 0.6, cue: "Clouds lowering ahead. Divert to clear weather.", txt: "Clouds are lowering ahead toward Cedar Flat; the weather behind you is clear. Pick an airport that keeps you in good weather.",
    v: { twr: [2, "the nearest airport behind you, in clear weather, with a tower, lights and fuel. Call the tower before you enter its Class D."], pine: [1, "it works, but it's about twice as far as Riverton."], soft: [1, "it's behind you in good weather, but it's far, unlit and has no fuel."], cedar: [0, "that's into the lowering clouds you're trying to avoid."], pvt: [0, "private: permission only, or an emergency. This isn't one yet."] } },
  { t: 0.15, cue: "Oil pressure dropping. Land as soon as possible.", txt: "The oil pressure is dropping and the oil temperature is rising. Land as soon as possible.",
    v: { soft: [2, "it's the nearest runway. A 2,200 ft turf strip is fine for a small airplane, and an engine that's failing may not make it farther."], twr: [1, "it's a better airport, but about twice as far. Every minute counts with a failing engine."], pine: [0, "far too far with a failing engine."], cedar: [0, "far too far with a failing engine."], pvt: [0, "far too far with a failing engine, even with an emergency allowing a private field."] } },
  { t: 0.4, cue: "Fuel low, sunset soon, Riverton closed.", txt: "Your fuel is lower than planned and sunset is in 25 minutes. Riverton's tower says its runway is closed for a disabled aircraft. You need fuel and runway lights.",
    v: { pine: [2, "the closest airport with fuel (ticks) and runway lights (L)."], cedar: [1, "it has fuel and lights too, but it's a few miles farther."], soft: [0, "no fuel and no runway lights (the dash), with sunset coming."], twr: [0, "its runway is closed."], pvt: [0, "private, and no fuel or lights are shown."] } },
];
const LOST = [
  { p: RXH, cue: "Railroad crosses a highway; towered airport NW.", txt: "Below you, a railroad crosses a highway. A town with a towered airport is a few miles to the northwest." },
  { p: [70, 14], cue: "North shore of a lake; tall lit tower ~8 NM S.", txt: "You're over the north shore of a small lake. A very tall lighted tower is about 8 NM to the south, and an area with a hatched blue border lies to the west." },
  { p: [84, riverY(84)], cue: "Over a river; field with magenta ring ~5 NM S.", txt: "You're over a river. An airport with a fuzzy magenta band around it is about 5 NM to the south, and a highway runs about 4 NM to the north." },
];
const ROUTE = [AP.soft, AP.cedar], at = (t) => [ROUTE[0][0] + (ROUTE[1][0] - ROUTE[0][0]) * t, ROUTE[0][1] + (ROUTE[1][1] - ROUTE[0][1]) * t];
const crs = (a, b) => (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI + 360) % 360;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;   // NM
const d3 = (n) => String(Math.round(n) % 360 || 360).padStart(3, "0");
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function hazards(a, b, dest) { const out = [];
  let inR = false, inD = false; for (let i = 0; i <= 200; i++) { const x = a[0] + (b[0] - a[0]) * i / 200, y = a[1] + (b[1] - a[1]) * i / 200; if (x > RST[0] && x < RST[2] && y > RST[1] && y < RST[3]) inR = true; if (Math.hypot(x - AP.twr[0], y - AP.twr[1]) < CLSD_R) inD = true; }
  if (inR) out.push("the line crosses restricted area R-4401: go around it unless you know it's inactive");
  if (inD) out.push(dest === "twr" ? "you'll enter Riverton's Class D: call the tower first" : "the line crosses Riverton's Class D: call the tower before entering, or go around it");
  if (segDist(TALL, a, b) < 4) out.push("it passes within 2 NM of the 2,049 ft tower: stay well above or to the side");
  if (segDist(OBS, a, b) < 4) out.push("it passes near the 1,549 ft tower");
  return out; }
export function mount(host) {
  let mode = "find", fi = 0, fFound = false, fMiss = 0, fWrong = null, fShow = false, score = 0, tried = new Set();
  let di = 0, dPick = null, li = 0, lTap = null, lShow = false;
  const S = pxScene(host, { cls: "chartrd", corners: { tl: "Chart reader (fictional)", tr: "Chart User's Guide" } }, draw);
  const mc = chips(row(S.F.ctrl), [["find", "Find it"], ["div", "Divert"], ["lost", "Lost"]], mode, (v) => { mode = v; S.redraw(); }, { label: "Drill" });
  const r2 = row(S.F.ctrl), bShow = h("button", { type: "button", class: "btn ghost" }, "Show me"), bNext = h("button", { type: "button", class: "btn pri" }, "Next ›");
  r2.append(bShow, bNext);
  bShow.onclick = () => { if (mode === "find") { fShow = true; fFound = true; } else if (mode === "div") dPick = Object.keys(DIV[di].v).find((k) => DIV[di].v[k][0] === 2); else lShow = true; S.redraw(); };
  bNext.onclick = () => { if (mode === "find") { fi = (fi + 1) % FIND.length; fFound = false; fMiss = 0; fWrong = null; fShow = false; if (fi === 0) { score = 0; tried.clear(); } }
    else if (mode === "div") { di = (di + 1) % DIV.length; dPick = null; } else { li = (li + 1) % LOST.length; lTap = null; lShow = false; } S.redraw(); };
  function tapFind(key) { const tgt = FIND[fi]; if (fFound) return; const ok = key === tgt || (tgt === "pine" && key === "cedar");
    if (ok) { fFound = true; if (!fMiss && !tried.has(fi)) score++; tried.add(fi); fWrong = null; } else { fMiss++; fWrong = key; tried.add(fi); } S.redraw(); }
  function draw(g, W, H, top) {
    const ph = W < 520, ban = 36, bot = 30, k = Math.min((W - 8) / 100, (H - top - ban - bot) / 80);
    const ox = W / 2 - 50 * k, oy = top + ban + (H - top - ban - bot - 80 * k) / 2;
    const m = (x, y) => [ox + x * k, oy + y * k];
    const halo = (e) => { e.setAttribute("stroke", "#000"); e.setAttribute("stroke-width", "4"); e.setAttribute("paint-order", "stroke"); e.setAttribute("stroke-linejoin", "round"); return e; };
    const tx = (x, y, s, o = {}) => { const [a, b] = m(x, y); const w = s.length * (o.size || 11) * 0.62; let anc = o.anchor || "start", xa = a + (o.dx || 0);
      if (anc === "start" && xa + w > W - 4) { anc = "end"; xa = a - (o.dx || 0); } if (anc === "end" && xa - w < 4) { anc = "start"; xa = a - (o.dx || 0); }
      if (anc === "middle") xa = Math.max(4 + w / 2, Math.min(W - 4 - w / 2, xa));
      return halo(T(g, xa, b + (o.dy || 0), s, { size: 11, ...o, anchor: anc })); };
    const path = (pts, o) => P(g, "M" + pts.map(([x, y]) => m(x, y).map((v) => v.toFixed(1)).join(",")).join(" L"), o);
    const tgt = mode === "find" ? FIND[fi] : null, focus = mode === "find" && fFound ? tgt : mode === "div" ? dPick : null;
    const hi = (key) => focus === key;
    const lines = [], items = [];   // tap targets
    // background tap layer (Find: a miss; Lost: your position)
    const bg = R(g, ox, oy, 100 * k, 80 * k, { fill: "rgba(0,0,0,0)" }); bg.style.pointerEvents = "all";
    if (mode === "lost") { bg.style.cursor = "crosshair"; bg.addEventListener("click", (e) => { const r = S.el.getBoundingClientRect(), sx = W / r.width; lTap = [((e.clientX - r.left) * sx - ox) / k, ((e.clientY - r.top) * sx - oy) / k]; S.redraw(); }); }
    else if (mode === "find") bg.addEventListener("click", () => { if (!fFound) { fWrong = "none"; S.redraw(); } });
    // frame, quadrant lines
    R(g, ox, oy, 100 * k, 80 * k, { stroke: "rgba(242,241,236,.25)", sw: 1 });
    path([[50, 0], [50, 80]], { stroke: "rgba(242,241,236,.16)", w: 1, dash: "2 6" }); path([[0, 40], [100, 40]], { stroke: "rgba(242,241,236,.16)", w: 1, dash: "2 6" });
    // terrain spot elevations
    for (const [x, y, v] of [[24, 24, "2140"], [8, 76, "1320"], [92, 70, "1480"]]) { const [a, b] = m(x, y); C(g, a, b, 1.6, { fill: GRAY }); tx(x, y, v, { dx: 5, dy: 4, fill: GRAY }); }
    // town, lake, river, highway, railroad
    { const c = []; for (let i = 0; i <= 20; i++) { const t = i / 20 * 2 * Math.PI; c.push([27 + Math.cos(t) * 5, 37 + Math.sin(t) * 3.2]); } path(c, { stroke: "rgba(250,204,21,.55)", w: 1, fill: "rgba(250,204,21,.16)" }); items.push(["town", 26, 37, 14]); }
    { const c = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 2 * Math.PI; c.push([LAKE[0] + Math.cos(t) * 7 * (1 + 0.15 * Math.sin(3 * t)), LAKE[1] + Math.sin(t) * 4]); } path(c, { stroke: "rgba(96,165,250,.7)", w: 1.2, fill: "rgba(96,165,250,.12)" }); }
    { const pts = []; for (let x = 0; x <= 100; x += 2) pts.push([x, riverY(x)]); path(pts, { stroke: hi("river") ? INK : "rgba(96,165,250,.6)", w: 1.8 }); lines.push(["river", pts]); }
    { const pts = [[0, hwyY(0)], [100, hwyY(100)]]; path(pts, { stroke: hi("hwy") ? INK : "rgba(242,241,236,.5)", w: 2.2 }); lines.push(["hwy", pts]); }
    { const pts = [[railX(0), 0], [railX(80), 80]], col = hi("rail") ? INK : "rgba(242,241,236,.7)"; path(pts, { stroke: col, w: 1.3 });
      for (let y = 2; y < 80; y += 3.5) { const [a, b] = m(railX(y), y); L(g, a - 3.4, b - 1.5, a + 3.4, b + 1.5, { stroke: col, w: 1 }); } lines.push(["rail", pts]); }
    // isogonic line
    { const pts = [[8, 0], [2, 80]]; path(pts, { stroke: MAG, w: hi("iso") ? 2.6 : 1.4, dash: "8 5" }); tx(6, 22, "6°E", { dx: 6, dy: 4, fill: hi("iso") ? INK : MAG, weight: 700, size: 12 }); lines.push(["iso", pts]); items.push(["iso", 7, 21, 16]); }
    // restricted area: blue hatched border
    { const [x1, y1, x2, y2] = RST, [a, b] = m(x1, y1), [c, d] = m(x2, y2), col = hi("rst") ? INK : BLU; R(g, a, b, c - a, d - b, { stroke: col, sw: hi("rst") ? 2 : 1.2 });
      const per = 2 * (c - a + d - b), n = Math.floor(per / 7); for (let i = 0; i < n; i++) { let s = i * 7, x, y, nx, ny; if (s < c - a) { x = a + s; y = b; nx = 0; ny = 1; } else if ((s -= c - a) < d - b) { x = c; y = b + s; nx = -1; ny = 0; } else if ((s -= d - b) < c - a) { x = c - s; y = d; nx = 0; ny = -1; } else { s -= c - a; x = a; y = d - s; nx = 1; ny = 0; } L(g, x, y, x + nx * 5 + ny * 3, y + ny * 5 - nx * 3, { stroke: col, w: 1 }); }
      tx(49, 12, "R-4401", { anchor: "middle", dy: 4, fill: col, weight: 700 }); items.push(["rst", 49, 12, 18]); }
    // MEFs, one per quadrant
    const mef = (x, y, a, b) => { const [px, py] = m(x, y), big = ph ? 20 : 24, col = hi("mef") ? INK : "rgba(96,165,250,.8)"; halo(T(g, px, py, a, { size: big, fill: col, weight: 700, anchor: "end" })); halo(T(g, px + 1, py - big * 0.45, b, { size: Math.round(big * 0.6), fill: col, weight: 700 })); items.push(["mef", x - 1, y - 2.5, 18]); };
    mef(30, 9, "2", "5"); mef(64, 9, "2", "2"); mef(38, 79, "1", "7"); mef(95, 79, "1", "8");
    // obstacles
    { const [a, b] = m(...OBS), col = hi("obs") ? INK : MAG; P(g, `M${a - 4},${b + 5} L${a},${b - 7} L${a + 4},${b + 5}`, { stroke: col, w: 1.5 }); C(g, a, b + 5, 1.4, { fill: col });
      tx(OBS[0], OBS[1], "1549", { anchor: "middle", dy: -22, fill: col, weight: 700 }); tx(OBS[0], OBS[1], "(512)", { anchor: "middle", dy: -10, fill: col }); items.push(["obs", OBS[0], OBS[1] - 1, 16]); }
    { const [a, b] = m(...TALL), col = hi("tall") ? INK : MAG; P(g, `M${a - 6},${b + 7} L${a - 2},${b - 11} L${a + 2},${b - 11} L${a + 6},${b + 7}`, { stroke: col, w: 1.6 }); C(g, a, b + 7, 1.5, { fill: col });
      for (const s of [-1, 1]) P(g, `M${a + s * 5},${b - 13} L${a + s * 9},${b - 10} L${a + s * 7},${b - 9} L${a + s * 11},${b - 6}`, { stroke: col, w: 1.1 });
      tx(TALL[0], TALL[1], "2049", { anchor: "middle", dy: -28, fill: col, weight: 700 }); tx(TALL[0], TALL[1], "(1105)", { anchor: "middle", dy: 20, fill: col }); items.push(["tall", TALL[0], TALL[1], 18]); }
    // Class D ring with ceiling; Class E vignette around Cedar Flat
    { const [a, b] = m(...AP.twr), col = hi("clsd") ? INK : BLU; C(g, a, b, CLSD_R * k, { stroke: col, sw: hi("clsd") ? 2.4 : 1.3, dash: "7 5" });
      halo(T(g, a, b - CLSD_R * k + 4, "[30]", { size: 12, anchor: "middle", fill: col, weight: 700 })); items.push(["clsd", AP.twr[0], AP.twr[1] - CLSD_R + 0.5, 15]); items.push(["clsd", AP.twr[0] - CLSD_R, AP.twr[1], 14]); }
    { const [a, b] = m(...AP.cedar), on = hi("vig"); for (let i = 0; i < 5; i++) C(g, a, b, VIG_R * k - i * 2, { stroke: MAG, sw: 2, op: on ? 0.8 - i * 0.14 : 0.42 - i * 0.08 });
      const t = Math.PI * 0.75; items.push(["vig", AP.cedar[0] + Math.cos(t) * (VIG_R - 0.8), AP.cedar[1] + Math.sin(t) * (VIG_R - 0.8), 14]); }
    // VORTAC
    { const [a, b] = m(...VOR), rr = Math.max(24, 7 * k), on = hi("vor"), col = on ? INK : BLU, vr = VAR * Math.PI / 180;
      C(g, a, b, rr, { stroke: col, sw: on ? 1.8 : 1.1 });
      for (let d = 0; d < 360; d += 10) { const t = d * Math.PI / 180 + vr, l = d % 30 ? 3 : 7; L(g, a + Math.sin(t) * rr, b - Math.cos(t) * rr, a + Math.sin(t) * (rr - l), b - Math.cos(t) * (rr - l), { stroke: col, w: 1 }); }
      L(g, a + Math.sin(vr) * rr, b - Math.cos(vr) * rr, a + Math.sin(vr) * (rr + 7), b - Math.cos(vr) * (rr + 7), { stroke: col, w: 1.6 });
      P(g, [0, 1, 2, 3, 4, 5].map((i) => { const t = i / 6 * 2 * Math.PI; return (i ? "L" : "M") + (a + Math.cos(t) * 5).toFixed(1) + "," + (b + Math.sin(t) * 5).toFixed(1); }).join(" ") + " Z", { stroke: col, w: 1.4 });
      const bx = b + rr + 15, tt = "STONE 112.4 STN", w = tt.length * 6.9 + 10; R(g, a - w / 2, bx - 12, w, 17, { stroke: col, sw: 1.2, fill: "#000" }); T(g, a, bx, tt, { size: 11, anchor: "middle", fill: col, weight: 600 });
      items.push(["vor", VOR[0], VOR[1], 20]); }
    // VFR waypoint over the lake
    { const [a, b] = m(...LAKE), on = hi("wpt"), col = on ? INK : MAG; P(g, `M${a},${b - 7} L${a + 2},${b - 2} L${a + 7},${b} L${a + 2},${b + 2} L${a},${b + 7} L${a - 2},${b + 2} L${a - 7},${b} L${a - 2},${b - 2} Z`, { stroke: col, fill: on ? INK : "none", w: 1.3 });
      tx(LAKE[0], LAKE[1], "VPLKE", { anchor: "end", dx: -10, dy: 4, fill: col, weight: 600 }); items.push(["wpt", LAKE[0], LAKE[1], 15]); }
    // airports
    const apt = (key, col, { rw = true, ticks = true, star = false, pvt = false } = {}) => { const [a, b] = m(...AP[key]), r = 6.5, on = hi(key);
      if (on) C(g, a, b, r + 6, { stroke: INK, sw: 1.2, dash: "3 3" });
      if (pvt) { C(g, a, b, r, { stroke: col, sw: 1.8 }); T(g, a, b + 4, "R", { size: 11, anchor: "middle", fill: col, weight: 700 }); }
      else if (rw) { C(g, a, b, r, { stroke: col, sw: 2 }); L(g, a - 3.5, b + 3.5, a + 3.5, b - 3.5, { stroke: col, w: 2.2 }); L(g, a - 4.5, b - 1, a + 4.5, b - 1, { stroke: col, w: 2.2 }); }
      else C(g, a, b, r - 1, { stroke: col, sw: 2.2 });
      if (ticks) for (let i = 0; i < 6; i++) { const t = i / 6 * 2 * Math.PI + Math.PI / 6; L(g, a + Math.cos(t) * r, b + Math.sin(t) * r, a + Math.cos(t) * (r + 3.2), b + Math.sin(t) * (r + 3.2), { stroke: col, w: 1.8 }); }
      if (star) { const sy = b - r - 7; P(g, `M${a},${sy - 4} L${a + 1.3},${sy - 1.2} L${a + 4},${sy - 1} L${a + 2},${sy + 1} L${a + 2.6},${sy + 4} L${a},${sy + 2.4} L${a - 2.6},${sy + 4} L${a - 2},${sy + 1} L${a - 4},${sy - 1} L${a - 1.3},${sy - 1.2} Z`, { stroke: col, fill: col, w: 0.8 }); }
      items.push([key, ...AP[key], 17]); };
    apt("twr", BLU, { star: true }); apt("soft", MAG, { rw: false, ticks: false }); apt("pine", MAG, { star: true }); apt("cedar", MAG); apt("pvt", MAG, { ticks: false, pvt: true });
    // names, or a full data block for the focused airport
    const NM = { twr: [["RIVERTON (X21)", "CT – 119.2★ⓒ", "1043 L 55 122.95"], "middle", 0, 21], soft: [["HILLTOP (X47)", "1610 – 22 122.9ⓒ"], "start", 13, 4],
      pine: [["PINE BLUFF (X52)", "880 L 41 122.7ⓒ"], "middle", 0, 21], cedar: [["CEDAR FLAT (X34)", "1240 L 32 122.8ⓒ"], "middle", 0, -VIG_R * k - 18], pvt: [["LAKE RIDGE (Pvt)"], "end", -13, 4] };
    for (const [key, [ls, anc, dx, dy]] of Object.entries(NM)) { const on = hi(key), col = on ? INK : key === "twr" ? BLU : MAG, show = on ? ls : [ls[0].replace(/ \(.*\)$/, "")];
      const up = anc === "middle" && dy < 0 ? -(show.length - 1) * 13 : 0;
      show.forEach((s, i) => tx(...AP[key], s, { anchor: anc, dx, dy: dy + up + i * 13, fill: col, weight: i ? 500 : 700 })); }
    // Divert: planned route, the airplane, the diversion line
    let dv = null;
    if (mode === "div") { const sc = DIV[di], pos = at(sc.t), [a0, b0] = m(...ROUTE[0]), [a1, b1] = m(...ROUTE[1]); L(g, a0, b0, a1, b1, { stroke: "rgba(242,241,236,.6)", w: 1.6, dash: "6 4" });
      if (dPick) { const [pa, pb] = m(...pos), [qa, qb] = m(...AP[dPick]); L(g, pa, pb, qa, qb, { stroke: ACC, w: 2.6, arrow: true });
        const tc = crs(pos, AP[dPick]), nm = dist(pos, AP[dPick]); dv = { tc, mc: tc - VAR, nm, min: nm / TAS * 60, gal: nm / TAS * GPH, hz: hazards(pos, AP[dPick], dPick), v: sc.v[dPick] }; }
      const [pa, pb] = m(...pos), rot = crs(ROUTE[0], ROUTE[1]) * Math.PI / 180, ca = Math.cos(rot), sa = Math.sin(rot), pt = (x, y) => `${(pa + x * ca - y * sa).toFixed(1)},${(pb + x * sa + y * ca).toFixed(1)}`;
      P(g, `M${pt(0, -9)} L${pt(1.5, -3)} L${pt(9, 1)} L${pt(1.5, 1)} L${pt(1, 6)} L${pt(4, 8)} L${pt(-4, 8)} L${pt(-1, 6)} L${pt(-1.5, 1)} L${pt(-9, 1)} L${pt(-1.5, -3)} Z`, { stroke: ACC, fill: "#000", w: 1.6 }); }
    // Lost: your tap and the true spot with the VOR cross-check
    let lv = null;
    if (mode === "lost") { const sc = LOST[li], err = lTap ? dist(lTap, sc.p) : null, ok = err != null && err <= 3.5;
      if (lTap) { const [a, b] = m(...lTap); L(g, a - 6, b - 6, a + 6, b + 6, { stroke: ACC, w: 2.4 }); L(g, a - 6, b + 6, a + 6, b - 6, { stroke: ACC, w: 2.4 }); }
      if (ok || lShow) { const [a, b] = m(...sc.p), [va, vb] = m(...VOR); L(g, va, vb, a, b, { stroke: ACC, w: 1.6, dash: "5 4" }); C(g, a, b, 3.5 * 2 * k, { stroke: INK, sw: 1.6 }); C(g, a, b, 2.5, { fill: INK });
        lv = { rad: crs(VOR, sc.p) - VAR, nm: dist(VOR, sc.p) }; }
      lv = { ...(lv || {}), err, ok }; }
    // taps
    if (mode !== "lost") {
      if (mode === "find") for (const [key, pts] of lines) { const e = P(g, "M" + pts.map(([x, y]) => m(x, y).map((v) => v.toFixed(1)).join(",")).join(" L"), { stroke: "rgba(0,0,0,0)", w: 16 }); e.style.pointerEvents = "stroke"; hit(g, e, IT[key][0], () => tapFind(key)); }
      for (const [key, x, y, r] of items) { const isApt = key in AP; if (mode === "div" && !isApt) continue; const [a, b] = m(x, y), d = C(g, a, b, r, { fill: "rgba(0,0,0,0)" }); d.style.pointerEvents = "all";
        hit(g, d, IT[key][0], () => { if (mode === "find") tapFind(key); else { dPick = key; S.redraw(); } }); } }
    // banner cue (two lines reserved) and scale bar
    const cue = mode === "find" ? `Find ${PROMPT[tgt] || IT[tgt][1]}.` : mode === "div" ? DIV[di].cue + " Tap an airport." : LOST[li].cue + " Tap where you are.";
    wrapT(cue, Math.floor((W - 16) / 7.6)).slice(0, 2).forEach((s, i) => T(g, 8, top + 12 + i * 16, s, { size: 12, fill: i ? INK : ACC, weight: 600 }));
    { const len = 20 * k, x0 = ox + 4, y = H - 12; L(g, x0, y, x0 + len, y, { stroke: INK, w: 2 }); L(g, x0, y - 4, x0, y + 4, { stroke: INK, w: 1.5 }); L(g, x0 + len, y - 4, x0 + len, y + 4, { stroke: INK, w: 1.5 }); T(g, x0 + len + 8, y + 4, "10 NM · made up, not for navigation", { size: 11, fill: GRAY }); }
    // caption and explanation
    bNext.textContent = "Next ›";
    if (mode === "find") { const it = IT[tgt]; S.F.caption(`Find it ${fi + 1}/${FIND.length}`, `First-try score ${score}`);
      const head = fFound ? (fShow ? `<p><strong>Here it is: ${it[0]}.</strong> ` : `<p><strong>Yes: ${it[0]}.</strong> `) + it[2] + (tgt === "pine" ? " Cedar Flat also fits." : "") + "</p>"
        : fWrong === "none" ? `<p>Nothing to read there. Tap a chart symbol or line.</p>` : fWrong ? `<p>That's ${IT[fWrong][0]}: ${IT[fWrong][1]}. Look again for ${PROMPT[tgt] || it[1]}.</p>` : `<p>Tap the chart where you see ${PROMPT[tgt] || it[1]}. Stuck? Tap Show me.</p>`;
      S.F.explain(head + `<p>This chart is made up and simplified: not for navigation. ${SRC}</p>`); }
    else if (mode === "div") { const sc = DIV[di]; S.F.caption(`Divert ${di + 1}/${DIV.length}`, dv ? `${d3(dv.mc)}° mag · ${dv.nm.toFixed(1)} NM` : "Tap an airport");
      let ex = `<p>${sc.txt}</p>`;
      if (dv) { const [score2, why] = dv.v, tag = ["Poor choice", "Works, not best", "Best choice"][score2];
        ex += `<p><strong>${tag}: ${IT[dPick][0]}</strong>, ${why}</p><p>True course ${d3(dv.tc)}°, magnetic ${d3(dv.mc)}° (6°E: subtract). ${dv.nm.toFixed(1)} NM: about ${Math.max(1, Math.round(dv.min))} min at ${TAS} kt and ${dv.gal.toFixed(1)} gal at ${GPH} gal/h, with no wind (made-up numbers; use your airplane's POH and the real winds).${dv.hz.length ? " Watch out: " + dv.hz.join("; ") + "." : " Nothing charted in the way."}</p>`; }
      else ex += `<p>Turn toward your choice first, then do the math: course from the chart, distance, time and fuel.</p>`;
      S.F.explain(ex + `<p>Made-up chart, not for navigation. ${SRC}</p>`); }
    else { const sc = LOST[li]; S.F.caption(`Lost ${li + 1}/${LOST.length}`, lv.err == null ? "Tap your position" : lv.ok ? `Found · off ${lv.err.toFixed(1)} NM` : `Off by ${lv.err.toFixed(1)} NM`);
      let ex = `<p>${sc.txt}</p>`;
      if (lv.err != null && !lv.ok && !lShow) ex += `<p>Not quite: that's ${lv.err.toFixed(1)} NM from where you are. Match more than one feature, then tap again, or tap Show me.</p>`;
      if (lv.rad != null) ex += `<p><strong>${lv.ok ? "Got it." : "Here you are."}</strong> Cross-check with a second source: tuned to STONE (112.4), the VOR would show you on the <strong>${d3(lv.rad)}° radial</strong>, about ${lv.nm.toFixed(0)} NM out. Two features plus a radial make a solid fix.</p>`;
      ex += `<p>Can't match the ground to the chart? Climb for a wider view and better radio range, hold your heading, and ask ATC or Flight Service for help (121.5 MHz in an emergency). Don't wander. Made-up chart, not for navigation. ${SRC}</p>`;
      S.F.explain(ex); }
  }
  return { destroy() { S.F.destroy(); } };
}
