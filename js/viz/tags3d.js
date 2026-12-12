// Projected labels with one or more leaders. The dot always stays on the
// current 3D anchor. Only the text box moves to make room for its neighbors.
import { h, s, clamp } from "../core/util.js?v=9ca7760e36";
import { arrangeLabels } from "./label-layout.js?v=9ca7760e36";

export function tags3d(stage) {
  const svg = s("svg", { class: "t3-lines", "aria-hidden": "true" });
  stage.append(svg);
  const leader = cls => ({
    ln: s("line", { class: cls }, svg),
    dot: s("circle", { r: 3, class: cls }, svg)
  });

  function add(text, { cls = "", dx = 40, dy = -40, extras = 0, extraCls = [], tight = false } = {}) {
    const el = h("div", { class: "t3-tag " + cls }, text);
    stage.append(el);
    const primary = leader(cls);
    const extra = Array.from({ length: extras }, (_, i) => leader(extraCls[i] || cls));
    return { el, ...primary, dx, dy, on: true, extra, tight };
  }

  function drawLeader({ ln, dot }, q, box) {
    if (!box || !q || q.z >= 1) {
      ln.style.opacity = dot.style.opacity = 0;
      return;
    }
    // The nearest point slides around the rim, including across corners.
    const x = clamp(q.x, box.x - box.w / 2, box.x + box.w / 2);
    const y = clamp(q.y, box.y - box.h / 2, box.y + box.h / 2);
    ln.style.opacity = clamp((Math.hypot(q.x - x, q.y - y) - 3) / 7, 0, 1);
    dot.style.opacity = 1;
    ln.setAttribute("x1", q.x.toFixed(2));
    ln.setAttribute("y1", q.y.toFixed(2));
    ln.setAttribute("x2", x.toFixed(2));
    ln.setAttribute("y2", y.toFixed(2));
    dot.setAttribute("cx", q.x.toFixed(2));
    dot.setAttribute("cy", q.y.toFixed(2));
  }

  // A scene can provide a preferred screen-space center instead of an
  // offset. Read sizes as a batch before writing transforms or SVG attributes.
  function place(items, top = 30, bottom = stage.clientHeight - 6) {
    const W = stage.clientWidth, boxes = [];
    for (const {t, q, qs, center} of items) {
      if (!t.on || !q || q.z >= 1) {
        t.lastY = null;
        t.el.style.opacity = 0;
        drawLeader(t);
        t.extra.forEach(e => drawLeader(e));
        continue;
      }
      const w = t.el.offsetWidth, h = t.el.offsetHeight;
      const x = center ? center.x : q.x + t.dx + Math.sign(t.dx) * w / 2;
      const y = center ? center.y : q.y + t.dy + Math.sign(t.dy) * h / 2;
      boxes.push({ tag: t, x: clamp(x, 6 + w / 2, W - 6 - w / 2), y, w, h, q, qs });
    }
    arrangeLabels(boxes, top, bottom);
    for (const b of boxes) {
      const t = b.tag;
      t.el.style.opacity = 1;
      t.el.style.transform = `translate3d(${(b.x - b.w / 2).toFixed(2)}px,${(b.y - b.h / 2).toFixed(2)}px,0)`;
      drawLeader(t, b.q, b);
      t.extra.forEach((e, i) => drawLeader(e, b.qs?.[i], b));
    }
  }
  return { add, place };
}
