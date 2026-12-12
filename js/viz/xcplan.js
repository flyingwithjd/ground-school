// Cross-country planner capstone (PHAK 16; 14 CFR 91.103, 91.151, 91.159; AWH; AIM 7-1): one made-up trip, Ashford to
// Bramble Valley, planned step by step: route and altitude, nav log, weight and balance, takeoff performance, weather,
// airspace and NOTAMs, then a go/no-go call. Each step shows its made-up data and asks one question. Controls sit on
// top so the growing answer text below never moves them. Not for navigation; use your airplane's POH.
import { frame, chips, row } from "./base.js?v=0a356342a3";
import { h } from "../core/util.js?v=0a356342a3";
const STEPS = [
  { k: "route", n: "Route", t: "1 · Route and altitude",
    d: ["Ashford (KXAF) → Bramble Valley (KXBV)", "True course 072° · 86 NM", "Variation 8° W → magnetic course 080°", "Checkpoints: Long Lake 18 NM · Fenwick 41 NM · BRM VOR 63 NM", "Highest obstacle near the route: 3,900 ft MSL"],
    q: "Which VFR cruising altitude fits this course above 3,000 ft AGL?", c: ["4,500 ft", "5,500 ft", "6,000 ft"], a: 1,
    w: "Below 18,000 ft MSL and more than 3,000 ft AGL, a magnetic course of 0–179° takes odd thousands plus 500 ft. 080° is eastbound, so 5,500 ft; it also clears the 3,900 ft obstacle. (14 CFR 91.159)" },
  { k: "log", n: "Nav log", t: "2 · Navigation log",
    d: ["Winds aloft at 6,000 ft: 3015 (300° at 15 kt), made up", "True airspeed 110 kt · true course 072°", "Wind from behind and to the left", "Cruise fuel burn 8.5 gal/h (use your POH)"],
    q: "About what groundspeed and heading do you plan?", c: ["101 kt, true heading 078°", "110 kt, true heading 072°", "119 kt, true heading 066°"], a: 2,
    w: "The wind is 132° off the nose from the left: about 10 kt of tailwind and 11 kt of crosswind. Correct about 6° left into it: true heading 066°, magnetic 074°. Groundspeed ≈ 119 kt, so 86 NM takes about 43 min and 6.1 gal, plus your POH's start, taxi and climb allowance. (PHAK 16)" },
  { k: "e6b", n: "E6B", t: "3 · In flight: groundspeed check",
    d: ["Over Ashford at 1702Z, level at 5,500 ft", "Long Lake (18 NM) passes under the nose at 1712Z", "Planned groundspeed 119 kt · 68 NM still to go", "Fuel burn 8.5 gal/h (use your POH)"],
    q: "What are your actual groundspeed and new ETA at Bramble Valley?", c: ["108 kt, about 1750Z", "119 kt, about 1746Z", "100 kt, about 1753Z"], a: 0,
    w: "18 NM in 10 min is 108 kt: on the E6B, set 10 on the inner scale under 18 and read 108 over the 60 arrow. 68 NM at 108 kt takes about 38 min, so the ETA is 1750Z. You're 11 kt slower than planned, so the wind is stronger or more on the nose than forecast; update the next legs too. Fuel for the rest of the trip is about 5.4 gal, and 14 CFR 91.151 still wants 30 minutes (about 4.3 gal) left on landing in day VFR. (PHAK 16)" },
  { k: "wb", n: "W&B", t: "4 · Weight and balance",
    d: ["Empty airplane: 1,680 lb at 39.8 in", "Pilot and passenger: 340 lb at 37.0 in", "Fuel, 40 gal: 240 lb at 48.0 in", "Baggage: 40 lb at 95.0 in", "Made-up limits: 2,550 lb max, CG 35.0–47.3 in"],
    q: "What are the takeoff weight and CG?", c: ["2,300 lb, CG 41.2 in", "2,300 lb, CG 39.8 in", "2,060 lb, CG 41.2 in"], a: 0,
    w: "Moments: 66,864 + 12,580 + 11,520 + 3,800 = 94,764 lb-in. Weight 2,300 lb. CG = 94,764 ÷ 2,300 = 41.2 in: inside the limits. With fuel burned the CG moves slightly forward; check landing too. (FAA-H-8083-1B)" },
  { k: "perf", n: "Performance", t: "5 · Takeoff performance",
    d: ["Field elevation 2,400 ft · 25 °C · altimeter 29.82", "Runway 09: 4,200 ft, paved, dry", "Made-up chart at your weight:", "  ground roll 1,250 ft · over a 50 ft obstacle 2,250 ft"],
    q: "About what are the pressure and density altitudes?", c: ["2,300 ft and 2,300 ft", "2,500 ft and 4,300 ft", "2,400 ft and 3,100 ft"], a: 1,
    w: "Pressure altitude = 2,400 + (29.92 − 29.82) × 1,000 = 2,500 ft. Standard there is about 10 °C, so it's 15 °C hot: about 120 ft per degree adds 1,800 ft, for 4,300 ft density altitude. The 2,250 ft obstacle distance fits 4,200 ft with margin. (PHAK 4, 11)" },
  { k: "wx", n: "Weather", t: "6 · Weather (made up)",
    d: ["METAR KXAF 241653Z 31008KT 10SM SCT060 25/08 A2982", "TAF KXBV 241130Z 2412/2512 30010KT P6SM SCT050", "     FM242100 27015G25KT 5SM -TSRA BKN040CB", "Convective outlook: TSTM area over Bramble Valley after 21Z", "Planned departure 1700Z · ETA about 1750Z"],
    q: "At your ETA, which TAF period applies?", c: ["The first period: VFR", "FM2100: thunderstorms", "Neither; the TAF expired"], a: 0,
    w: "1750Z is before the FM242100 group, so the first period is in effect: wind 300° at 10, visibility more than 6 SM, scattered at 5,000 ft. Storms are forecast from 2100Z, only about three hours later. Note that margin. (AIM 7-1 · AWH 27)" },
  { k: "air", n: "Airspace", t: "7 · Airspace and NOTAMs",
    d: ["Fenwick Class C outer shelf: 41/25 (2,500–4,100 ft MSL)", "NOTAM: !XBV RWY 09/27 CLSD 1600-2000Z", "KXBV also has runway 15/33: 3,100 ft, paved", "Made-up landing distance over 50 ft: 1,350 ft"],
    q: "What does the plan need to change?", c: ["Nothing; ignore NOTAMs at a destination", "Plan to land on runway 33", "Call Fenwick Approach for a clearance"], a: 1,
    w: "At 5,500 ft you pass above the Class C shelf, so no contact is needed, though ADS-B Out and a transponder are required above Class C up to 10,000 ft. Runway 09/27 is closed at your ETA; 15/33 is long enough and runway 33 lines up well with a 300° wind. (14 CFR 91.103, 91.215, 91.225)" },
  { k: "go", n: "Go / no-go", t: "8 · The call",
    d: ["A maintenance squawk delays you three hours.", "New departure 2000Z · new ETA about 2050Z", "TAF at KXBV: thunderstorms from 2100Z", "No other airport near the destination fits your plan"],
    q: "What's the best decision?", c: ["Go; you'll land 10 minutes early", "Go and dodge cells on datalink", "Delay or cancel; storms are due"], a: 2,
    w: "Ten minutes is no margin: forecast timing is approximate and storms can arrive early, with gusts, wind shear and lightning far ahead of the cells. Datalink weather is minutes old and is for avoiding storms, not picking through them. Wait until tomorrow or replan. (AIM 7-1 · PHAK 2, 12)" },
];
export function mount(host) {
  const F = frame(host, { cls: "xcp capin ctrl-top" }); F.root.insertBefore(F.ctrl, F.stage);
  const wrap = h("div", { class: "mt-wrap xcp-wrap" }); F.stage.prepend(wrap);
  let cur = 0; const done = new Set();
  chips(row(F.ctrl, "Step"), STEPS.map((s, i) => [String(i), String(i + 1)]), "0", (v) => { if (v != null) { cur = +v; show(); } });
  function map(k) {   // a small made-up route chart in ink; the current step is highlighted in amber
    const B = "#ffad42", W_ = "#F2F1EC", dim = "rgba(242,241,236,.45)", M = "#C084FC", f = (x) => (x ? B : dim);
    const P0 = [16, 90], P1 = [330, 40], at = (d) => [P0[0] + (P1[0] - P0[0]) * d / 86, P0[1] + (P1[1] - P0[1]) * d / 86];
    const [lx, ly] = at(18), [fx, fy] = at(41), [bx, by] = at(63), t = (x, y, s, o = "") => `<text x="${x}" y="${y}" font-size="13" font-family="var(--mono)" ${o}>${s}</text>`;
    const route = k === "route" || k === "log", air = k === "air", e6 = k === "e6b";
    return `<svg class="xcp-map" viewBox="0 0 360 124" role="img" aria-label="Made-up route chart from Ashford to Bramble Valley">
<circle cx="170" cy="92" r="30" fill="none" stroke="${air ? B : M}" stroke-width="${air ? 2.4 : 1.3}" opacity="${air ? 1 : 0.7}"/><circle cx="170" cy="92" r="14" fill="none" stroke="${air ? B : M}" stroke-width="${air ? 2.4 : 1.3}" opacity="${air ? 1 : 0.7}"/>
${t(170, 119, "41/25", `text-anchor="middle" fill="${air ? B : M}"`)}
<ellipse cx="${lx}" cy="${ly + 2}" rx="13" ry="6" fill="rgba(96,165,250,.12)" stroke="${e6 ? B : "rgba(96,165,250,.6)"}" stroke-width="${e6 ? 2 : 1.2}"/>
<line x1="${P0[0]}" y1="${P0[1]}" x2="${P1[0]}" y2="${P1[1]}" stroke="${route ? B : W_}" stroke-width="${route ? 3 : 1.8}" stroke-dasharray="7 5"/>
${e6 ? `<line x1="${P0[0]}" y1="${P0[1]}" x2="${lx}" y2="${ly}" stroke="${B}" stroke-width="3.4"/>` : ""}
<circle cx="${bx}" cy="${by}" r="12" fill="none" stroke="${dim}" stroke-width="1.2"/><circle cx="${bx}" cy="${by}" r="3" fill="none" stroke="${dim}" stroke-width="1.4"/>
<path d="M106 64 l4 -10 l4 10" fill="none" stroke="${dim}" stroke-width="1.4"/>${t(110, 48, "3900", `text-anchor="middle" fill="${dim}"`)}
${[[lx, ly, "Long Lake 18", 104, e6], [fx, fy, "Fenwick 41", fy - 12, false], [bx, by, "BRM 63", by - 18, false]].map(([x, y, n, ty, on]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${f(on)}"/>${t(x, ty, n, `text-anchor="middle" fill="${on ? B : dim}"`)}`).join("")}
<circle cx="${P0[0]}" cy="${P0[1]}" r="6" fill="${k === "wb" || k === "perf" || e6 ? B : W_}"/>${t(6, 112, "KXAF", `fill="${W_}"`)}
<circle cx="${P1[0]}" cy="${P1[1]}" r="6" fill="${k === "wx" || k === "go" || air ? B : W_}"/>${t(352, 22, "KXBV", `text-anchor="end" fill="${W_}"`)}
<g stroke="${k === "log" || e6 ? B : dim}" stroke-width="2" fill="none"><line x1="24" y1="16" x2="50" y2="31"/><path d="M50 31 l-9 -1 M50 31 l-5 -7"/></g>${t(58, 30, "wind 300/15", `fill="${dim}"`)}
</svg>`; }
  const LOG = [["Long Lake", 18, "9:05", 1.3], ["Fenwick", 23, "11:36", 1.6], ["BRM", 22, "11:06", 1.6], ["KXBV", 23, "11:36", 1.6]];
  const logTable = () => `<table class="xcp-log"><thead><tr><th>To</th><th>NM</th><th>MH</th><th>GS</th><th>ETE</th><th>Gal</th></tr></thead><tbody>${LOG.map(([n, d, e, g]) => `<tr><td>${n}</td><td>${d}</td><td>074°</td><td>119</td><td>${e}</td><td>${g.toFixed(1)}</td></tr>`).join("")}<tr class="tot"><td>Total</td><td>86</td><td></td><td></td><td>43:23</td><td>6.1</td></tr></tbody></table><p class="dim">The filled-in log: true course 072°, wind correction 6° left, true heading 066°, variation 8° W, magnetic heading 074°. One forecast wind is used for every leg here; a real log can use a different wind for each leg. Fuel excludes start, taxi, climb and the reserve.</p>`;
  function show() {
    const s = STEPS[cur]; wrap.innerHTML = "";
    const tag = h("div", { class: "mt-tag" }, "Made up · not for navigation · use your POH");
    const m = h("div", { class: "xcp-mapbox" }); m.innerHTML = map(s.k);
    const dat = h("pre", { class: "xcp-data" }, s.d.join("\n"));
    const q = h("div", { class: "wg-q" }, s.q), out = h("div", { class: "mt-det", "aria-live": "polite" });
    const ab = h("div", { class: "chips xcp-ans", role: "group", "aria-label": "answers" });
    const btns = s.c.map((c, i) => { const b = h("button", { class: "chip", type: "button" }, c); b.addEventListener("click", () => answer(i)); ab.append(b); return b; });
    wrap.append(tag, h("h4", { class: "xcp-t" }, s.t), m, dat, q, ab, out);
    out.innerHTML = `<p class="dim">Work it out, then pick an answer.</p>`;
    function answer(i) { btns.forEach((b, j) => { b.disabled = true; if (j === s.a) b.classList.add("on"); else if (j === i) b.classList.add("wrong"); });
      const good = i === s.a; if (good) done.add(cur);
      out.innerHTML = `<span class="label">${good ? "Right" : "Not quite"}</span><p>${s.w}</p>${s.k === "log" ? logTable() : ""}${cur < STEPS.length - 1 ? `<p class="dim">Next: step ${cur + 2}, ${STEPS[cur + 1].n}, in the row above.</p>` : ""}`;
      cap(); }
    cap();
  }
  function cap() { F.caption(`Step ${cur + 1} of ${STEPS.length} · ${done.size} right so far`, STEPS[cur].n); }
  F.explain(`A capstone trip that puts the course together: chart, nav log, an in-flight E6B check, weight and balance, performance, the weather brief, airspace and NOTAMs, then the go/no-go decision 14 CFR 91.103 makes yours. Every number here is made up; plan real trips with current charts, weather and your airplane's POH, and review them with your CFI. <span class="src">PHAK 16 · 14 CFR 91.103, 91.151, 91.159 · AIM 7-1</span>`);
  show();
  return { destroy() { F.destroy && F.destroy(); } };
}
