// Reusable zoom-to-focus for dense 2D (SVG) visuals. Animates the viewBox, on demand only (0 frames when idle).
// const Z = zoomer(svgEl, "0 0 1600 900"); Z.to([cx, cy, width]); Z.reset(); Z.zoomed
// A box is [centerX, centerY, width]; height follows the picture's aspect so the focus always fills the view.
import { tween } from "./base.js?v=e713202476";
export function zoomer(el, full, { dur = 650, onchange } = {}) {
  const F = full.split(/[ ,]+/).map(Number), asp = F[3] / F[2]; let cur = F.slice(), stop = null, zoomed = false;
  const rect = ([cx, cy, w]) => { w = Math.min(w, F[2]); const h = w * asp; return [Math.min(Math.max(cx - w / 2, F[0]), F[0] + F[2] - w), Math.min(Math.max(cy - h / 2, F[1]), F[1] + F[3] - h), w, h]; };
  const apply = (v) => { cur = v; el.setAttribute("viewBox", v.map((n) => +n.toFixed(2)).join(" ")); };
  function go(target, isZoom) { stop && stop(); zoomed = isZoom; const from = { x: cur[0], y: cur[1], w: cur[2], h: cur[3] }, to = { x: target[0], y: target[1], w: target[2], h: target[3] };
    stop = tween(from, to, dur, (v) => apply([v.x, v.y, v.w, v.h]), () => { stop = null; }); onchange && onchange(isZoom); }
  return { to: (box) => go(rect(box), true), reset: () => go(F, false), get zoomed() { return zoomed; }, get box() { return cur; } };
}
