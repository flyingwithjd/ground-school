// Screen-space callouts. Follow the projected part directly, maintaining the
// vertical order of nearby labels until they have enough room to pass.
// All coordinates are CSS pixels. No tween, second clock or settling frames.
import { clamp } from "../core/util.js?v=288e2303a6";

export function arrangeLabels(boxes, top, bottom) {
  // As the horizontal gap closes, smoothly make room for a full line of
  // text. When far apart, labels are free to cross vertically. Previous
  // positions only break the ordering ambiguity, never delay the anchors.
  // A deliberate row of labels keeps its authored stacking order.
  if (!boxes.every(b => b.y === boxes[0].y)) {
    boxes.sort((a, b) => (a.tag.lastY ?? a.y) - (b.tag.lastY ?? b.y) || a.y - b.y);
  }
  const separation = (a, b) => {
    const gap = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
    const pad = a.tag.tight || b.tag.tight ? 3 : 5;
    return (a.h + b.h) / 2 + pad - Math.max(0, gap - 6) * 0.7;
  };

  // Pack in both directions and share the displacement. Limit both passes
  // at the stage edges so a stack can slide away from a corner or caption.
  const n = boxes.length;
  function pack(key, dir) {
    for (let i = dir > 0 ? 0 : n - 1; i >= 0 && i < n; i += dir) {
      const b = boxes[i];
      let y = b[key];
      for (let j = i - dir; j >= 0 && j < n; j -= dir) {
        const a = boxes[j], d = separation(a, b);
        y = dir > 0 ? Math.max(y, a[key] + d) : Math.min(y, a[key] - d);
      }
      b[key] = dir > 0 ? Math.max(top + b.h / 2, y) : Math.min(bottom - b.h / 2, y);
    }
  }
  for (const b of boxes) b.down = b.up = clamp(b.y, top + b.h / 2, bottom - b.h / 2);
  pack("down", 1);
  pack("down", -1);
  pack("up", -1);
  pack("up", 1);
  for (const b of boxes) {
    b.y = b.tag.lastY = clamp((b.down + b.up) / 2, top + b.h / 2, bottom - b.h / 2);
  }
}

// Labels without leaders use their anchor as the preferred center. Measure
// everything first so transform writes never trigger a layout per label.
export function placeProjected(stage, tags, project, top) {
  const W = stage.clientWidth, H = stage.clientHeight, boxes = [];
  for (const tag of tags) {
    const q = project(tag, W, H);
    if (!q) { tag.lastY = null; continue; }
    const w = tag.e.offsetWidth, h = tag.e.offsetHeight;
    boxes.push({ tag, w, h, x: clamp(q.x, w / 2 + 4, W - w / 2 - 4), y: q.y });
  }
  arrangeLabels(boxes, top, H - 4);
  for (const {tag, x, y} of boxes) {
    tag.e.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%)`;
  }
}
