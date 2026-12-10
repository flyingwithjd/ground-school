// Cloud base from the temperature / dew point spread (PHAK Ch 12). A lifted, unsaturated parcel cools about 5.4 °F
// per 1,000 ft while its dew point falls about 1 °F per 1,000 ft, so they close at 4.4 °F per 1,000 ft. Where they meet, cloud.
import { frame, slider, svg, readout, drawOn, ACC, FAINT, FAINT2, INK } from "./base.js?v=c01f20ec3a";
import { s } from "../core/util.js?v=c01f20ec3a";
import { T } from "./shapes.js?v=c01f20ec3a";
// Phones get a portrait chart (560 wide) so every label renders at 11px or more; wider screens keep the landscape one.
const mq = window.matchMedia("(max-width: 600px)");
export function mount(host, opts = {}) { let inst = build(host, opts, mq.matches); const sw = () => { inst.destroy(); host.replaceChildren(); inst = build(host, opts, mq.matches); };
  mq.addEventListener("change", sw); return { destroy() { mq.removeEventListener("change", sw); inst.destroy(); } }; }
function build(host, opts, P) {
  const F = frame(host, { cls: "capin", corners: { tl: P ? "Rising air" : "Rising air · estimate", tr: "PHAK Ch 12" } });
  const VW = P ? 560 : 1600, TOP = P ? 48 : 0, VH = P ? 470 : 900; if (P) F.stage.style.aspectRatio = `${VW} / ${VH + TOP}`; const el = svg(F.stage, `0 ${-TOP} ${VW} ${VH + TOP}`); const g = s("g", {}, el);
  const X0 = P ? 105 : 220, X1 = P ? 545 : 1460, Y0 = P ? 370 : 800, Y1 = P ? 40 : 90, fs = P ? 19 : 14, k = P ? 0.45 : 1, AMAX = 12000, TMIN = 20, TMAX = 110;
  const xT = (t) => X0 + ((t - TMIN) / (TMAX - TMIN)) * (X1 - X0), yA = (a) => Y0 - (a / AMAX) * (Y0 - Y1);
  for (let a = 0; a <= AMAX; a += 2000) { s("line", { x1: X0, y1: yA(a), x2: X1, y2: yA(a), stroke: FAINT, "stroke-width": 1 }, g); T(g, X0 - (P ? 10 : 16), yA(a) + (P ? 7 : 5), (a / 1000) + "k ft", { anchor: "end", size: fs, op: P ? 0.6 : 0.5 }); }
  for (let t = 30; t <= 110; t += 20) T(g, xT(t), Y0 + (P ? 30 : 34), t + " °F", { anchor: "middle", size: fs, op: P ? 0.6 : 0.5 });
  const tl = s("line", { stroke: INK, "stroke-width": 3 }, g), dl = s("line", { stroke: FAINT2, "stroke-width": 3, "stroke-dasharray": "10 8" }, g);
  const base = s("line", { x1: X0, x2: X1, stroke: ACC, "stroke-width": 3, filter: "url(#gw)" }, g);
  const cl = s("path", { fill: "none", stroke: ACC, "stroke-width": 2.5 }, g);
  const tLab = T(g, 0, 0, P ? "solid: temp −5.4 °F / 1,000 ft" : "temperature −5.4 °F / 1,000 ft", { size: fs, op: 0.8 }), dLab = T(g, 0, 0, P ? "dashed: dew pt −1 °F / 1,000 ft" : "dew point −1 °F / 1,000 ft", { size: fs, op: 0.7 });
  const ro = readout(F.ctrl, [["sp", "spread"], ["b", "cloud base AGL"]]);
  let t = opts.t ?? 85, d = opts.d ?? 71, first = true;
  function update() { if (d > t) d = t; const sp = t - d, b = (sp / 4.4) * 1000, aTop = Math.min(AMAX, Math.max(b, 2000));
    tl.setAttribute("x1", xT(t)); tl.setAttribute("y1", Y0); tl.setAttribute("x2", xT(t - 5.4 * aTop / 1000)); tl.setAttribute("y2", yA(aTop));
    dl.setAttribute("x1", xT(d)); dl.setAttribute("y1", Y0); dl.setAttribute("x2", xT(d - aTop / 1000)); dl.setAttribute("y2", yA(aTop));
    const yb = yA(Math.min(b, AMAX)); base.setAttribute("y1", yb); base.setAttribute("y2", yb); base.setAttribute("opacity", b <= AMAX ? 1 : 0);
    const cx = xT(d - b / 1000); cl.setAttribute("d", `M${cx - 120 * k},${yb} Q${cx - 120 * k},${yb - 60 * k} ${cx - 50 * k},${yb - 50 * k} Q${cx},${yb - 110 * k} ${cx + 50 * k},${yb - 50 * k} Q${cx + 120 * k},${yb - 60 * k} ${cx + 120 * k},${yb} Z`); cl.setAttribute("opacity", b <= AMAX ? 1 : 0);
    if (P) { tLab.setAttribute("x", 8); tLab.setAttribute("y", Y0 + 66); dLab.setAttribute("x", 8); dLab.setAttribute("y", Y0 + 92); } else { tLab.setAttribute("x", xT(t) + 16); tLab.setAttribute("y", Y0 - 24); dLab.setAttribute("x", xT(d) - 16); dLab.setAttribute("y", Y0 - 56); dLab.setAttribute("text-anchor", "end"); }
    ro("sp", sp + " °F"); ro("b", b > AMAX ? "above 12,000 ft" : Math.round(b).toLocaleString("en-US") + " ft");
    F.caption("Spread ÷ 4.4 × 1,000", b < 1000 ? "Under 1,000 ft: fog or low cloud likely" : (b > AMAX ? "Base above 12,000 ft" : `Base ≈ ${(Math.round(b / 10) * 10).toLocaleString("en-US")} ft AGL`));
    F.explain(`Lifted, unsaturated air cools about 5.4 °F per 1,000 ft while its dew point drops about 1 °F, so they converge at about 4.4 °F per 1,000 ft. ${sp} ÷ 4.4 × 1,000 ≈ ${Math.round(b).toLocaleString("en-US")} ft. It's an estimate for clouds formed by rising air, not a forecast. Read the reported ceiling. <span class="src">PHAK Ch 12</span>`);
    if (first) { first = false; drawOn(tl, { dur: 1200 }); drawOn(dl, { dur: 1200, delay: 200, light: false }); drawOn(base, { dur: 1100, delay: 1200 }); } }
  const sd = slider(F.ctrl, { label: "Dew point", min: 20, max: 100, value: d, fmt: (v) => v + " °F", oninput: (v) => { d = Math.min(v, t); if (v > t) sd.set(t, false); update(); } });
  slider(F.ctrl, { label: "Temperature", min: 30, max: 105, value: t, fmt: (v) => v + " °F", oninput: (v) => { t = v; if (d > t) { d = t; sd.set(t, false); } update(); } });
  update();
  return { destroy: () => F.destroy() };
}
