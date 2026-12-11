// Fictional airport definitions for Squawk School Radio Trainer.
// Coordinates in scaled world units (1 unit ≈ 10 feet; C172S scaled to ~3.6 units span so signs & markings read clearly).
// +X = East, -X = West, +Z = South, -Z = North. Heading 0° = North (-Z), 90° = East (+X), 180° = South (+Z), 270° = West (-X).

export const AIRPORTS = {
  KSQK: {
    id: "KSQK",
    name: "Squawk Regional",
    shortName: "Squawk",
    type: "towered",
    airspace: "Class D",
    elevation: 840,
    tpa: 1840,
    description: "Class D towered field with intersecting Runways 27/09 & 18/36, parallel Taxiway A, connectors B & C, and Hot Spot HS 1.",
    freqs: {
      atis: { freq: "124.85", label: "ATIS", short: "ATIS" },
      ground: { freq: "121.9", label: "Squawk Ground", short: "GND" },
      tower: { freq: "119.1", label: "Squawk Tower", short: "TWR" },
    },
    defaultWind: { dir: 260, speed: 8 },
    activeRunway: "27",
    runways: [
      {
        id: "27-09",
        ends: ["09", "27"], // west end = 09 (heading 090), east end = 27 (heading 270)
        x1: -220, z1: -55,  // West threshold (Rwy 09)
        x2: 220, z2: -55,   // East threshold (Rwy 27)
        width: 26,
      },
      {
        id: "18-36",
        ends: ["18", "36"], // north end = 18 (heading 180), south end = 36 (heading 360)
        x1: 30, z1: -175,   // North threshold (Rwy 18)
        x2: 30, z2: 120,    // South threshold (Rwy 36)
        width: 22,
      },
    ],
    taxiways: [
      // Parallel Taxiway A south of Runway 27/09
      { id: "A", segments: [[-205, 18, 205, 18]], width: 12 },
      // Connector A1 (west end to Rwy 09)
      { id: "A1", label: "A", segments: [[-205, 18, -205, -55]], width: 12 },
      // Connector C (midfield west of Rwy 18/36, main exit from Rwy 27)
      { id: "C", segments: [[-85, 18, -85, -55]], width: 12 },
      // Connector B (east of Rwy 18/36, leads up to Rwy 27 or down to ramp)
      { id: "B", segments: [[110, 18, 110, -55]], width: 12 },
      // Connector A east end (to Rwy 27 threshold)
      { id: "A2", label: "A", segments: [[205, 18, 205, -55]], width: 12 },
      // Ramp lead-in from FBO Ramp (south-west) to Taxiway A via C-south
      { id: "RAMP_IN", label: "", segments: [[-130, 82, -130, 18]], width: 12 },
    ],
    aprons: [
      { id: "fbo", label: "FBO RAMP", x: -155, z: 96, w: 96, h: 46, nonMovement: true },
      { id: "runup", label: "RUN-UP", x: 170, z: 36, w: 38, h: 22, nonMovement: false },
    ],
    hotSpots: [
      { id: "HS 1", x: 30, z: 18, rx: 32, ry: 26, note: "Taxiway A crosses Runway 18/36 — hold short unless explicitly cleared across." },
    ],
    holdLines: [
      // Taxiway A crossing Runway 18/36 from West (solid on West side)
      { x: 11, z: 18, angle: Math.PI / 2, rwy: "18-36", twy: "A", width: 12, signSide: -1, nodeId: "hs_18_w" },
      // Taxiway A crossing Runway 18/36 from East (solid on East side)
      { x: 49, z: 18, angle: -Math.PI / 2, rwy: "18-36", twy: "A", width: 12, signSide: -1, nodeId: "hs_18_e" },
      // Holding short of Runway 27 at East end of Alpha
      { x: 205, z: -34, angle: 0, rwy: "27", twy: "A", width: 12, signSide: -1, nodeId: "hs_27" },
      // Holding short of Runway 27-09 on Bravo
      { x: 110, z: -34, angle: 0, rwy: "9-27", twy: "B", width: 12, signSide: -1, nodeId: "hs_b" },
      // Holding short of Runway 27-09 on Charlie
      { x: -85, z: -34, angle: 0, rwy: "9-27", twy: "C", width: 12, signSide: -1, nodeId: "hs_c" },
    ],
    nonMovementLines: [
      { x1: -140, z1: 68, x2: -120, z2: 68, solidSide: "south" },
    ],
    signs: [
      { x: -116, z: 26, type: "dir", text: "A →", angle: Math.PI },
      { x: -75, z: 26, type: "loc", text: "A", angle: Math.PI / 2 },
      { x: -75, z: 10, type: "dir", text: "← C", angle: Math.PI / 2 },
      { x: 5, z: 28, type: "hold", text: "18-36", loc: "A", angle: Math.PI / 2 },
      { x: 55, z: 8, type: "hold", text: "18-36", loc: "A", angle: -Math.PI / 2 },
      { x: 100, z: 26, type: "dir", text: "← B  A →", angle: Math.PI / 2 },
      { x: 194, z: -28, type: "hold", text: "27", loc: "A", angle: 0 },
      { x: -96, z: -28, type: "hold", text: "9-27", loc: "C", angle: 0 },
    ],
    buildings: [
      { type: "tower", x: -30, z: 68, label: "TOWER" },
      { type: "hangar", x: -175, z: 124, w: 44, d: 24, h: 12, label: "SQUAWK FBO" },
      { type: "hangar", x: -122, z: 124, w: 34, d: 20, h: 10 },
      { type: "windsock", x: -42, z: -102 },
    ],
    towerPos: { x: -30, y: 27, z: 68 },
    // 3D sky traffic pattern corridor for Right Traffic Runway 27 (exact coordinates matching pattern nodes)
    patternLoop: [
      { x: 205, y: 8,  z: -55 },
      { x: -240, y: 42, z: -55 },
      { x: -225, y: 62, z: -185 },
      { x: 0,    y: 62, z: -185 },
      { x: 265,  y: 62, z: -185 },
      { x: 280,  y: 42, z: -125 },
      { x: 275,  y: 22, z: -55 },
      { x: 205,  y: 8,  z: -55 },
    ],
    // Navigation & taxi graph nodes (ground + airborne pattern waypoints)
    // Scale: ~90 units = 1 NM when airborne; airport runways are ~440 units (scaled clearly for visual legibility)
    nodes: {
      ramp:       { x: -130, y: 0, z: 92,  hdg: 0,   area: "FBO Ramp (Non-Movement)", ground: true },
      ramp_edge:  { x: -130, y: 0, z: 62,  hdg: 0,   area: "Ramp / Movement Boundary", ground: true },
      twy_a_w:    { x: -130, y: 0, z: 18,  hdg: 90,  area: "Taxiway A (West)", ground: true },
      twy_a_c:    { x: -85,  y: 0, z: 18,  hdg: 90,  area: "Taxiway A at Charlie", ground: true },
      hs_18_w:    { x: -4,   y: 0, z: 18,  hdg: 90,  area: "Hold Short Runway 18/36 on Alpha", ground: true, holdShort: "18-36" },
      cross_18:   { x: 30,   y: 0, z: 18,  hdg: 90,  area: "Crossing Runway 18/36 on Alpha", ground: true, onRunway: "18-36" },
      twy_a_e:    { x: 64,   y: 0, z: 18,  hdg: 90,  area: "Taxiway A (East of Rwy 18)", ground: true },
      twy_a_b:    { x: 110,  y: 0, z: 18,  hdg: 90,  area: "Taxiway A at Bravo", ground: true },
      runup:      { x: 170,  y: 0, z: 34,  hdg: 270, area: "Run-Up Pad (Runway 27)", ground: true },
      twy_a_end:  { x: 205,  y: 0, z: 18,  hdg: 0,   area: "Taxiway A (Approach End 27)", ground: true },
      hs_27:      { x: 205,  y: 0, z: -22, hdg: 0,   area: "Hold Short Runway 27 on Alpha", ground: true, holdShort: "27" },
      rwy_27_lu:  { x: 205,  y: 0, z: -55, hdg: 270, area: "Runway 27 — Lined Up", ground: true, onRunway: "27" },
      rwy_27_mid: { x: 20,   y: 0, z: -55, hdg: 270, area: "Runway 27 Rollout", ground: true, onRunway: "27" },
      rwy_27_ex:  { x: -85,  y: 0, z: -55, hdg: 180, area: "Exiting Runway 27 at Charlie", ground: true, onRunway: "27" },
      clear_c:    { x: -85,  y: 0, z: -18, hdg: 180, area: "Clear of Runway 27 on Charlie", ground: true },
      hs_b_wrong: { x: 110,  y: 0, z: -22, hdg: 0,   area: "Taxiway B Hold Short (Wrong Turn)", ground: true },
      // Airborne nodes (Right traffic for Rwy 27 is north of the runway, -Z)
      upwind_27:  { x: -240, y: 42,  z: -55,  hdg: 270, altFt: 1450, distNm: 1.2, area: "Upwind — Runway 27", ground: false },
      dep_west:   { x: -560, y: 88,  z: -55,  hdg: 270, altFt: 2400, distNm: 5.5, area: "Departing Westbound", ground: false },
      crosswind:  { x: -225, y: 62,  z: -185, hdg: 0,   altFt: 1840, distNm: 1.4, area: "Right Crosswind — Runway 27", ground: false },
      inbound_e:  { x: 880,  y: 125, z: -240, hdg: 258, altFt: 3500, distNm: 10.0, area: "10 Miles East — Inbound", ground: false },
      dw_entry:   { x: 210,  y: 66,  z: -215, hdg: 270, altFt: 1840, distNm: 1.8, area: "Entering Right Downwind — Rwy 27", ground: false },
      dw_mid:     { x: 0,    y: 62,  z: -185, hdg: 90,  altFt: 1840, distNm: 0.7, area: "Midfield Right Downwind — Rwy 27", ground: false },
      dw_ext:     { x: 265,  y: 62,  z: -185, hdg: 90,  altFt: 1840, distNm: 1.5, area: "Extended Right Downwind — Rwy 27", ground: false },
      base_27:    { x: 280,  y: 42,  z: -125, hdg: 180, altFt: 1540, distNm: 1.4, area: "Right Base — Runway 27", ground: false },
      final_27:   { x: 275,  y: 22,  z: -55,  hdg: 270, altFt: 1240, distNm: 1.2, area: "Final — Runway 27", ground: false },
      short_fin:  { x: 235,  y: 10,  z: -55,  hdg: 270, altFt: 1020, distNm: 0.5, area: "Short Final — Runway 27", ground: false },
      go_around:  { x: -120, y: 46,  z: -72,  hdg: 270, altFt: 1550, distNm: 0.6, area: "Go-Around Climb — Runway 27", ground: false },
    },
  },

  KCDC: {
    id: "KCDC",
    name: "Cedar Creek",
    shortName: "Cedar Creek",
    type: "nontowered",
    airspace: "Class G / E",
    elevation: 1120,
    tpa: 2120,
    description: "Non-towered country strip with Runway 32/14, partial Taxiway A, segmented circle, AWOS, and busy weekend CTAF traffic.",
    freqs: {
      awos: { freq: "118.325", label: "Cedar Creek AWOS", short: "AWOS" },
      ctaf: { freq: "122.8", label: "Cedar Creek Traffic (CTAF)", short: "CTAF" },
    },
    defaultWind: { dir: 310, speed: 7 },
    activeRunway: "32",
    runways: [
      {
        id: "32-14",
        ends: ["14", "32"],
        x1: -200, z1: -35,
        x2: 200, z2: -35,
        width: 22,
      },
    ],
    taxiways: [
      { id: "A", segments: [[-80, 32, 185, 32]], width: 11 },
      { id: "A_SE", label: "A", segments: [[185, 32, 185, -35]], width: 11 },
      { id: "A_MID", label: "A", segments: [[-35, 32, -35, -35]], width: 11 },
      { id: "RAMP_IN", label: "", segments: [[-70, 88, -70, 32]], width: 11 },
    ],
    aprons: [
      { id: "ramp", label: "TIEDOWN RAMP", x: -82, z: 102, w: 84, h: 42, nonMovement: true },
      { id: "runup", label: "RUN-UP", x: 152, z: 50, w: 34, h: 20, nonMovement: false },
    ],
    hotSpots: [],
    holdLines: [
      { x: 185, z: -16, angle: 0, rwy: "32", twy: "A", width: 11, signSide: -1, nodeId: "hs_32" },
      { x: -35, z: -16, angle: 0, rwy: "14-32", twy: "A", width: 11, signSide: -1, nodeId: "hs_mid" },
    ],
    nonMovementLines: [],
    signs: [
      { x: 174, z: -10, type: "hold", text: "32", loc: "A", angle: 0 },
      { x: -46, z: -10, type: "hold", text: "14-32", loc: "A", angle: 0 },
      { x: -55, z: 40, type: "loc", text: "A", angle: Math.PI / 2 },
    ],
    buildings: [
      { type: "hangar", x: -100, z: 128, w: 38, d: 20, h: 10, label: "CEDAR FBO" },
      { type: "hangar", x: -56, z: 128, w: 28, d: 18, h: 9 },
      { type: "segcircle", x: 35, z: 82 },
      { type: "windsock", x: 35, z: 82 },
    ],
    // 3D sky traffic pattern corridor for Left Traffic Runway 32 (exact coordinates matching pattern nodes)
    patternLoop: [
      { x: 185,  y: 8,  z: -35 },
      { x: -225, y: 42, z: -35 },
      { x: -200, y: 62, z: 120 },
      { x: 25,   y: 62, z: 120 },
      { x: 255,  y: 62, z: 120 },
      { x: 255,  y: 42, z: 45 },
      { x: 255,  y: 22, z: -35 },
      { x: 185,  y: 8,  z: -35 },
    ],
    // Left traffic for Rwy 32
    nodes: {
      ramp:          { x: -70,  y: 0,   z: 96,   hdg: 0,   area: "Cedar Creek Tiedown Ramp", ground: true },
      twy_a_w:       { x: -70,  y: 0,   z: 32,   hdg: 90,  area: "Taxiway A", ground: true },
      twy_a_mid:     { x: -35,  y: 0,   z: 32,   hdg: 90,  area: "Taxiway A (Midfield)", ground: true },
      runup:         { x: 152,  y: 0,   z: 48,   hdg: 270, area: "Run-Up Pad (Runway 32)", ground: true },
      twy_a_e:       { x: 185,  y: 0,   z: 32,   hdg: 0,   area: "Taxiway A (Approach End 32)", ground: true },
      hs_32:         { x: 185,  y: 0,   z: -4,   hdg: 0,   area: "Hold Short Runway 32", ground: true, holdShort: "32" },
      rwy_32_lu:     { x: 185,  y: 0,   z: -35,  hdg: 270, area: "Runway 32 — Taking the Runway", ground: true, onRunway: "32" },
      rwy_32_mid:    { x: 10,   y: 0,   z: -35,  hdg: 270, area: "Runway 32 Rollout", ground: true, onRunway: "32" },
      rwy_32_ex:     { x: -35,  y: 0,   z: -35,  hdg: 180, area: "Exiting Runway 32 at Midfield", ground: true, onRunway: "32" },
      clear_mid:     { x: -35,  y: 0,   z: 4,    hdg: 180, area: "Clear of Runway 32 on Alpha", ground: true },
      // Airborne nodes (realistic 10 NM / 8 NM inbound distances + exact pattern legs!)
      upwind_32:     { x: -225, y: 42,  z: -35,  hdg: 270, altFt: 1750, distNm: 1.1, area: "Upwind — Runway 32", ground: false },
      cross_32:      { x: -200, y: 62,  z: 120,  hdg: 180, altFt: 2120, distNm: 1.3, area: "Left Crosswind — Runway 32", ground: false },
      dep_sw:        { x: -490, y: 92,  z: 340,  hdg: 218, altFt: 2600, distNm: 5.8, area: "Departing Pattern Southwest", ground: false },
      inbound_s:     { x: -210, y: 120, z: 860,  hdg: 14,  altFt: 3000, distNm: 10.0, area: "10 Miles South — Inbound", ground: false },
      inbound_n:     { x: 25,   y: 118, z: -720, hdg: 182, altFt: 3000, distNm: 8.0, area: "8 Miles North — Opposite Side", ground: false },
      midfield_over: { x: 0,    y: 82,  z: -35,  hdg: 180, altFt: 2620, distNm: 0.1, area: "Overflying Midfield (TPA + 500 ft)", ground: false },
      teardrop_out:  { x: -65,  y: 68,  z: 275,  hdg: 140, altFt: 2300, distNm: 2.1, area: "Descending Clear of Pattern (Teardrop)", ground: false },
      entry_45:      { x: -85,  y: 62,  z: 210,  hdg: 45,  altFt: 2120, distNm: 1.4, area: "45° Entry to Left Downwind — Rwy 32", ground: false },
      dw_32:         { x: 25,   y: 62,  z: 120,  hdg: 90,  altFt: 2120, distNm: 0.8, area: "Left Downwind — Runway 32", ground: false },
      dw_32_ext:     { x: 215,  y: 62,  z: 120,  hdg: 90,  altFt: 2120, distNm: 1.4, area: "Extended Left Downwind — Rwy 32", ground: false },
      base_32:       { x: 255,  y: 42,  z: 45,   hdg: 0,   altFt: 1820, distNm: 1.3, area: "Left Base — Runway 32", ground: false },
      final_32:      { x: 255,  y: 22,  z: -35,  hdg: 270, altFt: 1520, distNm: 1.1, area: "Final — Runway 32", ground: false },
      short_fin:     { x: 215,  y: 10,  z: -35,  hdg: 270, altFt: 1280, distNm: 0.5, area: "Short Final — Runway 32", ground: false },
    },
  },
};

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

export function randomWeather(airportId) {
  const ap = AIRPORTS[airportId];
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
    temp: 18 + Math.floor(Math.random() * 7),
    dew: 7 + Math.floor(Math.random() * 5),
  };
}
