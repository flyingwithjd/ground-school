// Reusable zoom-to-focus for dense 2D (SVG) visuals. Animates the viewBox, on demand only (0 frames when idle).
// const Z = zoomer(svgEl, "0 0 1600 900"); Z.to([cx, cy, width]); Z.reset(); Z.zoomed
// A box is [centerX, centerY, width]; height follows the picture's aspect so the focus always fills the view.
import { tween } from "./base.js?v=93bdcc270b";
export function zoomer(el, full, { dur = 650, onchange } = {}) {
  const F = full.split(/[ ,]+/).map(Number), asp = F[3] / F[2]; let cur = F.slice(), stop = null, zoomed = false;
  const rect = ([cx, cy, w]) => { w = Math.min(w, F[2]); const h = w * asp; return [Math.min(Math.max(cx - w / 2, F[0]), F[0] + F[2] - w), Math.min(Math.max(cy - h / 2, F[1]), F[1] + F[3] - h), w, h]; };
  const apply = (v) => { cur = v; el.setAttribute("viewBox", v.map((n) => +n.toFixed(2)).join(" ")); };
  function go(target, isZoom) { stop && stop(); zoomed = isZoom; const from = { x: cur[0], y: cur[1], w: cur[2], h: cur[3] }, to = { x: target[0], y: target[1], w: target[2], h: target[3] };
    stop = tween(from, to, dur, (v) => apply([v.x, v.y, v.w, v.h]), () => { stop = null; }); onchange && onchange(isZoom); }
  return { to: (box) => go(rect(box), true), reset: () => go(F, false), get zoomed() { return zoomed; }, get box() { return cur; } };
}

// Same idea for ordinary HTML content (a grid of gauges): scale and move `content` inside `box` so one element fills it. Vector and text
// stay crisp because the browser re-renders the transform. Runs only while moving; box needs overflow hidden.
export function domZoomer(box, content, { dur = 650, top = 0, bottom = 8, onchange } = {}) {
  let cur = { k: 1, x: 0, y: 0 }, stop = null, zoomed = false;
  const apply = (v) => { cur = { k: v.k, x: v.x, y: v.y }; content.style.transform = `translate(${v.x.toFixed(1)}px,${v.y.toFixed(1)}px) scale(${v.k.toFixed(3)})`; };
  function go(to, isZoom) { stop && stop(); zoomed = isZoom; content.style.transformOrigin = "0 0";
    stop = tween(cur, to, dur, apply, () => { stop = null; if (!isZoom) content.style.transform = ""; }); onchange && onchange(isZoom); }
  return {
    to(el, { pad = 6 } = {}) { const br = box.getBoundingClientRect(), cr = content.getBoundingClientRect(), er = el.getBoundingClientRect();
      const W = box.clientWidth, H = box.clientHeight - top - bottom, cw = er.width / cur.k + 2 * pad, ch = er.height / cur.k + 2 * pad, k = Math.min(W / cw, H / ch);
      const ox = (er.left - cr.left) / cur.k, oy = (er.top - cr.top) / cur.k, lx = cr.left - br.left - cur.x, ly = cr.top - br.top - cur.y;
      const left = (W - cw * k) / 2 + pad * k, tp = top + (H - ch * k) / 2 + pad * k;
      go({ k, x: left - lx - k * ox, y: tp - ly - k * oy }, true); },
    reset() { go({ k: 1, x: 0, y: 0 }, false); }, get zoomed() { return zoomed; },
  };
}
