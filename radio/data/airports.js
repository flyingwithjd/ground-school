import {LEAD_RADIUS} from "../js/pavement.js?v=f321962051";
import {runwayPlan} from "./runways.js?v=f321962051";
// Fictional generic training airports for Squawk School Radio Trainer:
//  - KSQR: Squawk Regional  — Class C Towered, Parallel Runways 10L/28R & 10R/28L
//  - KSQF: Squawk Field Airport (Fictional training airport) — Non-Towered CTAF 122.8, Runway 12/30 (Right Traffic 30 / Left Traffic 12)
//
// World coordinate convention:
//   +X = East (090°), -X = West (270°), +Z = South (180°), -Z = North (000°).
//   Scale: ~90 units ≈ 1 NM airborne; runways/taxiways scaled clearly for crisp 3D sign & marking legibility.
//   Each airport is defined cleanly in its local runway frame (u = along runway, v = perpendicular right/south)
//   and rotated by its true magnetic runway alignment (+10° for KSQR 100°/280°, +30° for KSQF 120°/300°).

const D2R = Math.PI / 180;

function makeRotator(rotDeg) {
  const rad = rotDeg * D2R;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    rotDeg,
    pt(u, v) {
      return {
        x: +(u * c - v * s).toFixed(2),
        z: +(u * s + v * c).toFixed(2),
      };
    },
    hdg(h) {
      return Math.round(((h + rotDeg) % 360 + 360) % 360) || 360;
    },
    // Three.js Y-rotation increases CCW; clockwise airport rotation subtracts rad.
    ang(localRad = 0) {
      return +(localRad - rad).toFixed(4);
    },
    seg(u1, v1, u2, v2) {
      const p1 = this.pt(u1, v1);
      const p2 = this.pt(u2, v2);
      return [p1.x, p1.z, p2.x, p2.z];
    },
  };
}

function buildKSQR(delta=0) {
  // Real KSQR orientation: Runway 10L/28R & 10R/28L = 100° / 280° (+10° CW from E-W)
  const R = makeRotator(10+delta);
  const N = (u, v, y, hdg, extra = {}) => {
    const p = R.pt(u, v);
    return { x: p.x, y, z: p.z, hdg: R.hdg(hdg), ...extra };
  };

  return {
    id: "KSQR",
    name: "Squawk Regional",
    shortName: "Squawk Regional",
    city: "Fictional airport",
    type: "towered",
    airspace: "Class C",
    airspaceRadiusNm: 5,
    rotDeg: R.rotDeg,
    elevation: 0,
    tpa: 1000,
    description: "Fictional towered airport inside Class C airspace. Parallel Runways 10L/28R and 10R/28L, Taxiways A and B, an FBO ramp on the north side, and Squawk Approach for arrivals.",
    freqs: {
      atis:     { freq: "127.4", label: "Squawk ATIS", short: "ATIS" },
      ground:   { freq: "121.7", label: "Squawk Ground", short: "GND" },
      tower:    { freq: "118.1", label: "Squawk Tower", short: "TWR" },
      departure:{ freq: "125.2", label: "Squawk Departure", short: "DEP" },
      approach: { freq: "124.6", label: "Squawk Approach", short: "APP" },
    },
    defaultWind: { dir: 280, speed: 9 },
    activeRunway: "28R",
    center: R.pt(0, 18),
    runways: [
      {
        id: "10L-28R",
        ends: ["10L", "28R"],
        ...(() => { const a = R.pt(-240, -42), b = R.pt(240, -42); return { x1: a.x, z1: a.z, x2: b.x, z2: b.z }; })(),
        width: 26,
      },
      {
        id: "10R-28L",
        ends: ["10R", "28L"],
        // Slightly staggered east just like real KSQR 10R/28L
        ...(() => { const a = R.pt(-205, 78), b = R.pt(265, 78); return { x1: a.x, z1: a.z, x2: b.x, z2: b.z }; })(),
        width: 26,
      },
    ],
    taxiways: [
      // Parallel Taxiway B along North GA / the FBO & Airline Terminal
      { id: "B", segments: [R.seg(-225, -96, 225, -96)], width: 12 },
      // Central Parallel Taxiway A between 10L/28R and 10R/28L
      { id: "A", segments: [R.seg(-225, 18, 250, 18)], width: 12 },
      // Connector W (west end — Hot Spot HS 1 area!)
      { id: "W", segments: [R.seg(-225, -96, -225, 18)], width: 12 },
      // Connector F (west-mid — FBO exit & parallel crossing)
      { id: "F", segments: [R.seg(-115, -96, -115, 78)], width: 12 },
      // Connector C (midfield)
      { id: "C", segments: [R.seg(5, -96, 5, 78)], width: 12 },
      // Connector D (east-mid)
      { id: "D", segments: [R.seg(120, -96, 120, 78)], width: 12 },
      // Connector M (east end — Runway 28R & 28L thresholds)
      { id: "M", segments: [R.seg(225, -96, 225, 18), R.seg(250, 18, 250, 78)], width: 12 },
      // FBO Ramp lead-in from the FBO
      { id: "RAMP_IN", label: "", segments: [R.seg(-145, -142, -145, -96)], width: 12 },
    ],
    twyLabels: [
      { ...R.pt(-170, -108), t: "B" },
      { ...R.pt(68, -108), t: "B" },
      { ...R.pt(-58, 30), t: "A" },
      { ...R.pt(178, 30), t: "A" },
      { ...R.pt(-129, -68), t: "F" },
      { ...R.pt(-9, -68), t: "C" },
      { ...R.pt(211, -68), t: "M" },
      { ...R.pt(-239, -68), t: "W" },
    ],
    aprons: [
      { id: "fbo", label: "FBO RAMP", ...R.pt(-152, -154), w: 94, h: 42, angleDeg: R.rotDeg, nonMovement: true },
      { id: "terminal", label: "TERMINAL", ...R.pt(55, -154), w: 124, h: 42, angleDeg: R.rotDeg, nonMovement: true },
      { id: "runup", label: "RUN-UP", ...R.pt(182, -116), w: 38, h: 20, angleDeg: R.rotDeg, nonMovement: false },
    ],
    hotSpots: [
      {
        id: "HS 1",
        ...R.pt(-115, -42),
        rx: 32,
        ry: 24,
        note: "Taxiway F crosses active Runway 10L/28R — never cross without explicit ATC clearance.",
      },
    ],
    holdLines: [
      // Holding short of Runway 10L/28R from North (Taxiway F heading south toward 10L/28R)
      { ...R.pt(-115, -62), angle: R.ang(Math.PI), rwy: "10L-28R", twy: "F", width: 12, nodeId: "hs_28r_f" },
      // Holding short of Runway 10L/28R from South (Taxiway F heading north toward 10L/28R)
      { ...R.pt(-115, -22), angle: R.ang(0), rwy: "10L-28R", twy: "F", width: 12, nodeId: "hs_28r_f_s" },
      // Holding short of Runway 28R at East end (Taxiway M heading south)
      { ...R.pt(225, -62), angle: R.ang(Math.PI), rwy: "28R", twy: "M", width: 12, nodeId: "hs_28r" },
      // Holding short of Runway 28L at East end (Taxiway M heading south from Alpha)
      { ...R.pt(250, 58), angle: R.ang(Math.PI), rwy: "28L", twy: "M", width: 12, nodeId: "hs_28l" },
      // Holding short of Runway 10L/28R on Charlie from North
      { ...R.pt(5, -62), angle: R.ang(Math.PI), rwy: "10L-28R", twy: "C", width: 12, nodeId: "hs_c_n" },
    ],
    nonMovementLines: [
      { ...(() => { const a = R.pt(-156, -132), b = R.pt(-134, -132); return { x1: a.x, z1: a.z, x2: b.x, z2: b.z }; })(), angle: R.ang(0) },
    ],
    signs: [
      { ...R.pt(-130, -106), type: "dir", text: "B →", angle: R.ang(0) },
      { ...R.pt(-102, -68), type: "hold", text: "10L-28R", loc: "F", angle: R.ang(Math.PI) },
      { ...R.pt(-102, 28), type: "dir", text: "A →", angle: R.ang(Math.PI / 2) },
      { ...R.pt(212, -68), type: "hold", text: "28R", loc: "M", angle: R.ang(Math.PI) },
      { ...R.pt(236, 52), type: "hold", text: "28L", loc: "M", angle: R.ang(Math.PI) },
      { ...R.pt(18, -68), type: "hold", text: "10L-28R", loc: "C", angle: R.ang(Math.PI) },
    ],
    buildings: [
      { type: "tower", ...R.pt(-38, -134), label: "TOWER" },
      { type: "hangar", ...R.pt(-176, -182), w: 46, d: 24, h: 12, angle: R.ang(0), label: "FBO" },
      { type: "hangar", ...R.pt(-122, -182), w: 36, d: 20, h: 10, angle: R.ang(0) },
      { type: "terminal", ...R.pt(55, -186), w: 118, d: 26, h: 10, angle: R.ang(0), label: "TERMINAL" },
      { type: "windsock", ...R.pt(-56, 128) },
    ],
    towerPos: { ...R.pt(-38, -134), y: 29 },
    // 3D glowing blue Right Traffic Pattern corridor for Runway 28R (north of Runway 28R)
    patternLoop: [
      { ...R.pt(225, -42),  y: 8 },
      { ...R.pt(-270, -42), y: 42 },
      { ...R.pt(-245, -210), y: 64 },
      { ...R.pt(0, -210),   y: 64 },
      { ...R.pt(290, -210), y: 64 },
      { ...R.pt(386, -95), y: 42 },
      { ...R.pt(315, -42),  y: 22 },
      { ...R.pt(225, -42),  y: 8 },
    ],
    nodes: {
      // Ground nodes (North FBO -> Taxiway B -> 28R or cross 28R at F -> Alpha -> 28L)
      ramp:       N(-145, -148, 0, 180, { area: "the FBO Ramp", ground: true }),
      ramp_edge:  N(-145, -122, 0, 180, { area: "FBO Movement Boundary", ground: true }),
      twy_b_w:    N(-145, -96,  0, 90,  { area: "Taxiway B (West)", ground: true }),
      twy_b_f:    N(-115, -96,  0, 90,  { area: "Taxiway B at Foxtrot", ground: true }),
      hs_28r_f:   N(-115, -72,  0, 180, { area: "Hold Short Runway 28R at Foxtrot", ground: true, holdShort: "28R" }),
      cross_28r:  N(-115, -42,  0, 180, { area: "Crossing Runway 10L/28R on Foxtrot", ground: true, onRunway: "28R" }),
      twy_a_f:    N(-115, 18,   0, 90,  { area: "Taxiway A at Foxtrot", ground: true }),
      twy_a_c:    N(5,    18,   0, 90,  { area: "Taxiway A at Charlie", ground: true }),
      twy_a_d:    N(120,  18,   0, 90,  { area: "Taxiway A at Delta", ground: true }),
      twy_a_m:    N(250,  18,   0, 180, { area: "Taxiway A at Mike (Approach 28L)", ground: true }),
      hs_28l:     N(250,  46,   0, 180, { area: "Hold Short Runway 28L at Mike", ground: true, holdShort: "28L" }),
      rwy_28l_lu: N(250-LEAD_RADIUS,  78,   0, 270, { lineUp:true, area: "Runway 28L — Lined Up", ground: true, onRunway: "28L" }),
      rwy_28l_md: N(20,   78,   0, 270, { area: "Runway 28L Takeoff Roll", ground: true, onRunway: "28L" }),
      twy_b_c:    N(5,    -96,  0, 90,  { area: "Taxiway B at Charlie", ground: true }),
      twy_b_d:    N(120,  -96,  0, 90,  { area: "Taxiway B at Delta", ground: true }),
      runup:      N(182,  -114, 0, 90, { area: "Run-Up Pad (Runway 28R)", ground: true }),
      twy_b_m:    N(225,  -96,  0, 180, { area: "Taxiway B at Mike", ground: true }),
      hs_28r:     N(225,  -72,  0, 180, { area: "Hold Short Runway 28R at Mike", ground: true, holdShort: "28R" }),
      rwy_28r_lu: N(225-LEAD_RADIUS,  -42,  0, 270, { lineUp:true, area: "Runway 28R — Lined Up", ground: true, onRunway: "28R" }),
      rwy_28r_td: N(145,  -42,  0, 270, { area: "Runway 28R Touchdown Zone", ground: true, onRunway: "28R" }),
      rwy_28r_md: N(20,   -42,  0, 270, { area: "Runway 28R Rollout", ground: true, onRunway: "28R" }),
      rwy_28r_rot: N(-45, -42,  0, 270, { area: "Runway 28R Touch-and-Go Liftoff", ground: true, onRunway: "28R" }),
      rwy_28r_ex: N(-115, -42,  0, 0,   { area: "Exiting Runway 28R at Foxtrot", ground: true, onRunway: "28R" }),
      clear_f:    N(-115, -76,  0, 0,   { area: "Clear of Runway 28R on Foxtrot", ground: true }),
      // Extra traffic rollout/exit nodes (for authentic animated traffic!)
      twy_b_whiskey: N(-225,-96,0,90,{ground:true,area:"Bravo at Whiskey"}),
      rwy_28r_c: N(5,-42,0,180,{ground:true,onRunway:"28R",area:"Runway 28R at Charlie"}),
      rwy_28r_w:  N(-225, -42,  0, 270, { area: "Runway 28R West End", ground: true, onRunway: "28R" }),
      clear_c_s:  N(5,    -12,  0, 180, { area: "Clear of Runway 28R on Charlie", ground: true }),
      clear_f_s:  N(-115, -10,  0, 180, { area: "Clear of Runway 28R on Foxtrot (South)", ground: true }),
      // Airborne nodes (Right traffic 28R is north of 28R)
      upwind_28r: N(-270, -42,  44,  285, { altFt: 700, distNm: 1.4, area: "Upwind — Runway 28R", ground: false }),
      upwind_28l: N(-250, 78,   44,  270, { altFt: 700, distNm: 1.4, area: "Upwind — Runway 28L", ground: false }),
      dep_west:   N(-620, -42,  92,  270, { altFt: 1700, distNm: 6.2, area: "Departing Westbound", ground: false }),
      crosswind:  N(-245, -285, 64,  15,  { altFt: 1000, distNm: 1.8, area: "Right Crosswind — Runway 28R", ground: false }),
      cruise: N(2250,-390,128,260,{altFt: 5500,distNm:25,area:"25 miles east · En route",ground:false}),
      outside: N(1080, -180, 128, 260, {altFt: 5500,distNm:12,area:"12 miles east · Outside airspace",ground:false}),
      inbound_e:  N(900,  -220, 128, 256, { altFt: 5500, distNm: 10.0, area: "10 Miles East — Inbound Squawk Regional", ground: false }),
      dw_entry:   N(-100, -285, 68, 90, { altFt: 1000, distNm: 2.2, area: "Entering Right Downwind — Rwy 28R", ground: false,
        via:[R.pt(-85,-463),R.pt(-149,-436),R.pt(-175,-373),R.pt(-151,-311)] }),
      dw_mid:     N(0,    -285, 64,  90,  { altFt: 1000, distNm: 1.1, area: "Midfield Right Downwind — Rwy 28R", ground: false }),
      dw_ext:     N(290,  -285, 60,  90, { altFt: 1000, distNm: 1.9, area: "Extended Right Downwind — Runway 28R", ground: false }),
      // Stay parallel until Tower calls the base. A wider circuit rolls
      // out two miles from the threshold when landing clearance is delayed.
      extend_28r: N(397,-285,45,90,{altFt:1000,area:"Extended right downwind",ground:false}),
      wide_base: N(475,-120,36,180,{altFt:800,area:"Right base",ground:false}),
      short_base: N(318,-132,26,180,{altFt:540,area:"Short right base",ground:false}),
      base_28r:   N(386,  -95,  36,  187, { altFt: 650, distNm: 1.6, area: "Turning Final — Runway 28R", ground: false }),
      final_28r:  N(330,  -42,  22,  270, { altFt: 350, distNm: 1, area: "One-mile final — Runway 28R", ground: false }),
      final_2mi:  N(420,  -42,  36,  270, { altFt: 650, distNm: 2, area: "2-Mile Final — Runway 28R", ground: false }),
      short_fin:  N(276,  -42,  10,  270, { altFt: 170, distNm: 0.4, area: "Short Final — Runway 28R", ground: false }),
      go_around:  N(-140, -42,  48,  270, { altFt: 700, distNm: 0.8, area: "Go-Around Climb — Runway 28R", ground: false }),
    },
  };
}

function buildKSQF(delta=0) {
  // Real KSQF orientation: Runway 12/30 = 120° / 300° (+30° CW from E-W)
  // Real KSQF pattern: Runway 12 = Left Traffic, Runway 30 = Right Traffic (both Northeast of runway!)
  const R = makeRotator(30+delta);
  const N = (u, v, y, hdg, extra = {}) => {
    const p = R.pt(u, v);
    return { x: p.x, y, z: p.z, hdg: R.hdg(hdg), ...extra };
  };

  return {
    id: "KSQF",
    name: "Squawk Field",
    shortName: "Squawk Field",
    city: "Fictional airport",
    type: "nontowered",
    airspace: "Class G / E",
    rotDeg: R.rotDeg,
    elevation: 0,
    tpa: 1000,
    description: "Fictional non-towered training field. Single Runway 12/30 with a parallel Taxiway A. Runway 30 uses right traffic and Runway 12 left traffic (published so both patterns stay northeast of the field). CTAF/UNICOM 122.8.",
    freqs: {
      awos: { freq: "118.325", label: "Squawk Field AWOS", short: "AWOS" },
      ctaf: { freq: "122.8",   label: "Squawk Field Traffic (CTAF)", short: "CTAF" },
    },
    defaultWind: { dir: 300, speed: 8 },
    activeRunway: "30",
    center: R.pt(0, 0),
    runways: [
      {
        id: "12-30",
        ends: ["12", "30"],
        ...(() => { const a = R.pt(-210, 0), b = R.pt(210, 0); return { x1: a.x, z1: a.z, x2: b.x, z2: b.z }; })(),
        width: 22,
      },
    ],
    taxiways: [
      // Full parallel Taxiway A on the North-Northeast side (real KSQF layout!)
      { id: "A", segments: [R.seg(-195, -56, 195, -56)], width: 11 },
      { id: "A1", label: "A", segments: [R.seg(-195, -56, -195, 0)], width: 11 },
      { id: "A2", label: "A", segments: [R.seg(-35, -56, -35, 0)], width: 11 },
      { id: "A3", label: "A", segments: [R.seg(85, -56, 85, 0)], width: 11 },
      { id: "A4", label: "A", segments: [R.seg(195, -56, 195, 0)], width: 11 },
      { id: "RAMP_IN", label: "", segments: [R.seg(-75, -104, -75, -56)], width: 11 },
    ],
    twyLabels: [
      { ...R.pt(-125, -68), t: "A" },
      { ...R.pt(25, -68), t: "A" },
      { ...R.pt(140, -68), t: "A" },
    ],
    aprons: [
      { id: "ramp", label: "FBO RAMP", ...R.pt(-85, -118), w: 94, h: 42, angleDeg: R.rotDeg, nonMovement: true },
      { id: "runup", label: "RUN-UP", ...R.pt(158, -74), w: 34, h: 20, angleDeg: R.rotDeg, nonMovement: false },
    ],
    hotSpots: [],
    holdLines: [
      { ...R.pt(195, -20), angle: R.ang(Math.PI), rwy: "30", twy: "A", width: 11, nodeId: "hs_30" },
      { ...R.pt(-35, -20), angle: R.ang(Math.PI), rwy: "12-30", twy: "A", width: 11, nodeId: "hs_mid" },
      { ...R.pt(85, -20),  angle: R.ang(Math.PI), rwy: "12-30", twy: "A", width: 11, nodeId: "hs_a3" },
    ],
    nonMovementLines: [],
    signs: [
      { ...R.pt(183, -26), type: "hold", text: "30", loc: "A", angle: R.ang(Math.PI) },
      { ...R.pt(-47, -26), type: "hold", text: "12-30", loc: "A", angle: R.ang(Math.PI) },
      { ...R.pt(-60, -64), type: "loc", text: "A", angle: R.ang(Math.PI / 2) },
    ],
    buildings: [
      { type: "hangar", ...R.pt(-108, -144), w: 42, d: 22, h: 11, angle: R.ang(0), label: "FBO" },
      { type: "hangar", ...R.pt(-56, -144), w: 32, d: 18, h: 9.5, angle: R.ang(0) },
      { type: "segcircle", ...R.pt(25, 62) },
      { type: "windsock", ...R.pt(25, 62) },
    ],
    // 3D glowing blue RIGHT Traffic Pattern corridor for Runway 30 (Northeast side of Runway 12/30 — FAA Chart Supplement: RWY 30 RGT TFC, helicopters SW)
    patternLoop: [
      { ...R.pt(195, 0),    y: 8 },
      { ...R.pt(-230, 0),   y: 44 },
      { ...R.pt(-205, -165), y: 62 },
      { ...R.pt(15, -165),  y: 62 },
      { ...R.pt(260, -165), y: 58 },
      { ...R.pt(333, -64),  y: 34 },
      { ...R.pt(285, 0),    y: 22 },
      { ...R.pt(195, 0),    y: 8 },
    ],
    nodes: {
      // Ground nodes (North the FBO FBO -> Taxiway A -> Runway 30)
      ramp:          N(-75, -112, 0, 180, { area: "FBO Ramp", ground: true }),
      twy_a_w:       N(-75, -56,  0, 90,  { area: "Taxiway A", ground: true }),
      twy_a_mid:     N(-35, -56,  0, 90,  { area: "Taxiway A (Midfield)", ground: true }),
      twy_a_a3:      N(85,  -56,  0, 90,  { area: "Taxiway A (East-Mid)", ground: true }),
      runup:         N(158, -72,  0, 90, { area: "Run-Up Pad (Runway 30)", ground: true }),
      twy_a_e:       N(195, -56,  0, 180, { area: "Taxiway A (Approach End 30)", ground: true }),
      hs_30:         N(195, -28,  0, 180, { area: "Hold Short Runway 30 on Alpha", ground: true, holdShort: "30" }),
      rwy_30_lu:     N(195-LEAD_RADIUS, 0,    0, 270, { lineUp:true, area: "Runway 30 — Taking the Runway", ground: true, onRunway: "30" }),
      low_30: N(0,0,10,270,{altFt:200,area:"Low approach · Runway 30",ground:false}),
      rwy_30_td:     N(135, 0,    0, 270, { area: "Runway 30 Touchdown Zone", ground: true, onRunway: "30" }),
      rwy_30_mid:    N(15,  0,    0, 270, { area: "Runway 30 Rollout", ground: true, onRunway: "30" }),
      rwy_30_rot:    N(-45, 0,    0, 270, { area: "Runway 30 Touch-and-Go Liftoff", ground: true, onRunway: "30" }),
      rwy_30_ex:     N(-35, 0,    0, 0,   { area: "Exiting Runway 30 at Midfield", ground: true, onRunway: "30" }),
      clear_mid:     N(-35, -34,  0, 0,   { area: "Clear of Runway 30 on Alpha", ground: true }),
      // Extra traffic rollout/clear nodes
      rwy_30_a3:     N(85,  0,    0, 0,   { area: "Exiting Runway 30 at Alpha-3", ground: true, onRunway: "30" }),
      clear_a3:      N(85,  -38,  0, 0,   { area: "Clear of Runway 30 on Alpha", ground: true }),
      clear_ramp:    N(-75, -80,  0, 0,   { area: "Taxiing to the FBO ramp", ground: true }),
      // Airborne nodes (Right traffic 30 is Northeast = -v in local frame!)
      upwind_30:     N(-230, 0,    44,  285, { altFt: 700, distNm: 1.1, area: "Upwind — Turning Right Crosswind 30", ground: false }),
      cross_30:      N(-205, -165, 62,  15,  { altFt: 1000, distNm: 1.4, area: "Right Crosswind — Runway 30", ground: false }),
      dep_ne:        N(-420, -420, 92,  315, { altFt: 1800, distNm: 6.2, area: "Departing Pattern Northbound", ground: false }),
      // 10 miles NE (right-traffic entry side for Rwy 30!)
      inbound_ne:    N(40,   -880, 122, 180, { altFt: 4500, distNm: 10.0, area: "10 Miles Northeast — Inbound", ground: false }),
      // 8 miles SW (opposite side from right traffic 30 -> midfield overflight + teardrop!)
      inbound_sw:    N(-20,  720,  118, 0,   { altFt: 4500, distNm: 8.0, area: "8 Miles Southwest — Opposite Side", ground: false }),
      midfield_over: N(0,    0,    84,  0,   { altFt: 1500, distNm: 0.1, area: "Overflying Midfield (TPA + 500 ft)", ground: false }),
      teardrop_out:  N(-155,-339,70,155,  { altFt: 1200, distNm: 2.2, area: "Descending Clear of Pattern (Teardrop)", ground: false,
        via:[R.pt(0,-344),R.pt(-24,-400),R.pt(-80,-425),R.pt(-136,-398)] }),
      entry_45:      N(-85,  -255, 62,  135, { altFt: 1000, distNm: 1.6, area: "45° Entry to Right Downwind — Rwy 30", ground: false }),
      dw_30:         N(15,   -165, 62,  90,  { altFt: 1000, distNm: 0.9, area: "Midfield Right Downwind — Runway 30", ground: false }),
      // Rounding the downwind-to-base turn.
      dw_30_ext:     N(297,  -152, 58,  125, { altFt: 950, distNm: 1.5, area: "Turning Right Base — Runway 30", ground: false }),
      // Start of Final Turn (on right base, just rolling into final with Runway 30 ahead!)
      base_30:       N(357,  -64,  34,  189, { altFt: 600, distNm: 1.4, area: "Turning Final — Runway 30", ground: false }),
      final_30:      N(300,  0,    22,  270, { altFt: 350, distNm: 1, area: "Final — Runway 30", ground: false }),
      final_3mi:     N(480,  0,    42,  270, { altFt: 950, distNm: 3.0, area: "3-Mile Straight-In — Runway 30", ground: false }),
      short_fin:     N(246,  0,    10,  270, { altFt: 170, distNm: 0.4, area: "Short Final — Runway 30", ground: false }),
    },
  };
}

// Keep the parallel-runway geometry consistent across the three airspace labs.
function airspaceLab(bravo,delta) {
  const airport=buildKSQR(delta);
  const name=bravo?"International":"Municipal";
  Object.assign(airport,{id:bravo?"KSQI":"KSQM",name:"Squawk "+name,shortName:name,
    airspace:bravo?"Class B":"Class D",airspaceRadiusNm:bravo?7:4,
    description:"Fictional "+name+" exercise on the shared training diagram."});
  for(const freq of Object.values(airport.freqs)) freq.label=freq.label.replace("Squawk",name);
  delete airport.freqs.departure;
  if (!bravo) delete airport.freqs.approach;
  return airport;
}
export const FEET_PER_UNIT=22;
export function createAirport(id,selection={}) {
  const plan=runwayPlan(id,selection);
  const ap=id==="KSQF"?buildKSQF(plan.delta):id==="KSQR"?buildKSQR(plan.delta):airspaceLab(id==="KSQI",plan.delta);
  ap.defaultWind.dir=plan.number*10;
  // Only signage and descriptions are renamed. Routing keys never change.
  function label(obj) {
    for (const [k,v] of Object.entries(obj)) {
      if (v && typeof v==="object") label(v);
      else if (typeof v==="string" && !["nodeId","path"].includes(k)) obj[k]=plan.text(v,true);
    }
  }
  label(ap);
  for(const n of Object.values(ap.nodes)) {
    if(n.ground) n.altFt=0;
    n.y=n.altFt/FEET_PER_UNIT;
  }
  const circuit=id==="KSQF"?["upwind_30","cross_30","dw_30","dw_30_ext","base_30","final_30"]:
    ["upwind_28r","crosswind","dw_mid","dw_ext","base_28r","final_28r"];
  circuit.forEach((key,i)=>{
    const {x,y,z}=ap.nodes[key];
    ap.patternLoop[i+1]={x,y,z};
  });
  return ap;
}
export const AIRPORTS=Object.fromEntries(["KSQM","KSQI","KSQR","KSQF"].map(id=>[id,createAirport(id)]));

export const ATIS_LETTERS = [
  { code: "B", word: "Bravo" },
  { code: "D", word: "Delta" },
  { code: "F", word: "Foxtrot" },
  { code: "K", word: "Kilo" },
  { code: "M", word: "Mike" },
  { code: "R", word: "Romeo" },
  { code: "T", word: "Tango" },
  { code: "W", word: "Whiskey" },
];

export function randomWeather(airportId,ap=AIRPORTS[airportId]) {
  const atis = ATIS_LETTERS[Math.floor(Math.random() * ATIS_LETTERS.length)];
  const altWhole = 2992 + Math.floor(Math.random() * 28); // 29.92 - 30.19
  const altimeter = (altWhole / 100).toFixed(2);
  const windDir = ap.defaultWind.dir + (Math.floor(Math.random() * 3) - 1) * 10;
  const windSpd = ap.defaultWind.speed + Math.floor(Math.random() * 5);
  return {
    atisCode: atis.code,
    atisWord: atis.word,
    altimeter,
    windDir: ((windDir + 360) % 360) || 360,
    windSpd,
    temp: 16 + Math.floor(Math.random() * 8),
    dew: 4 + Math.floor(Math.random() * 6),
  };
}
