// FAA knowledge-test figures, taken unchanged from the official FAA-CT-8080-2H supplement (the edition named in the FAA
// Airman Knowledge Testing Matrix of September 25, 2026). Images are cropped page renders of the faa.gov PDF; each one
// is credited "FAA-CT-8080-2H, Figure N" with a link to its page. Questions that use them are original (data/lessons/figq.js).
export const SUPP = { code: "FAA-CT-8080-2H", title: "Airman Knowledge Testing Supplement for Sport Pilot, Recreational Pilot, Remote Pilot, and Private Pilot", year: 2018,
  pdf: "https://www.faa.gov/sites/faa.gov/files/training_testing/testing/supplements/sport_rec_private_akts.pdf", page: "https://www.faa.gov/training_testing/testing/supplements" };
// n: FAA figure number · t: FAA title · p: PDF page · w/h: image px · at: "lesson/section" where it is taught · g: group on the Figure practice page
const F = (n, t, p, w, h, at, g) => ({ n, t, p, w, h, at, g, src: `assets/fig/f${n}.webp` });
export const FIGS = Object.fromEntries([
  F(8, "Density Altitude Chart", 42, 1390, 1419, "gl5/da", "perf"),
  F(12, "Aviation Routine Weather Reports (METAR)", 46, 1529, 425, "gl8/metar", "wx"),
  F(15, "Terminal Aerodrome Forecasts (TAF)", 49, 1540, 645, "gl8/taf", "wx"),
  F(17, "Winds and Temperatures Aloft Forecast", 50, 1529, 473, "gl8/fb", "wx"),
  F(20, "Sectional Chart Excerpt", 53, 1671, 2324, "gl10/chart", "chart"),
  F(21, "Sectional Chart Excerpt", 54, 1670, 2323, "gl10/chart", "chart"),
  F(22, "Sectional Chart Excerpt", 55, 1671, 2332, "gl14/charts", "chart"),
  F(23, "Sectional Chart Excerpt", 56, 1671, 2333, "gl10/chart", "chart"),
  F(26, "Sectional Chart Excerpt", 59, 1671, 2331, "gl10/chart", "chart"),
  F(32, "Airplane Weight and Balance Tables", 63, 856, 1864, "gl5/calc", "wb"),
  F(33, "Airplane Weight and Balance Tables", 64, 802, 1862, "gl5/calc", "wb"),
  F(34, "Airplane Weight and Balance Graphs", 65, 1390, 1836, "gl5/wbgraph", "wb"),
  F(35, "Airplane Power Setting Table", 66, 1781, 734, "gl5/cruise", "perf"),
  F(36, "Crosswind Component Graph", 67, 1390, 1217, "wx1/comp", "perf"),
  F(37, "Airplane Landing Distance Graph", 68, 1786, 1118, "gl5/runway", "perf"),
  F(38, "Airplane Landing Distance Table", 69, 1963, 430, "gl5/runway", "perf"),
  F(40, "Airplane Takeoff Distance Graph", 71, 1784, 1067, "gl5/tochart", "perf"),
  F(48, "Airport Diagram", 79, 1526, 1757, "ap2/disp", "apt"),
  F(49, "Airport Diagram", 80, 1531, 1375, "ap6/seg", "apt"),
  F(64, "Airport Markings", 95, 1390, 1494, "ap3/hold", "apt"),
  F(65, "U.S. Airport Signs", 96, 1298, 1836, "ap4/learn", "apt"),
].map((f) => [f.n, f]));
export const GROUPS = [["chart", "Sectional charts"], ["wx", "Weather reports and forecasts"], ["wb", "Weight and balance"], ["perf", "Performance and wind"], ["apt", "Airport diagrams, markings and signs"]];
export const credit = (n) => `${SUPP.code}, Figure ${n}`;
export const figLink = (n) => `${SUPP.pdf}#page=${FIGS[n] ? FIGS[n].p : 1}`;
