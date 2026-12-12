// Exercise the real View slider, DOM callouts and SVG leaders over a full orbit.
// Set STEP=4 for a faster smoke test or BASE to exercise a deployed build.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const base = process.env.BASE || "http://127.0.0.1:8765/";
const step = Number(process.env.STEP || 1);
assert.ok(Number.isInteger(step) && step > 0 && 360 % step === 0);

async function orbit(stage, step) {
  const input = stage.closest(".viz").querySelector(".viewctl input");
  const frame = () => new Promise(requestAnimationFrame);
  const tags = [...stage.querySelectorAll(".t3-tag")];
  const lines = [...stage.querySelectorAll(".t3-lines line")];
  const dots = [...stage.querySelectorAll(".t3-lines circle")];
  if (tags.length !== 6 || lines.length !== 6 || dots.length !== 6) throw Error("Missing Cessna callouts");
  let previous, first, max = 0, maxDot = 0;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let angle = -180; angle <= 180; angle += step) {
    input.value = angle;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await frame();
    await frame();
    const s = stage.getBoundingClientRect(), top = +stage.dataset.band;
    const boxes = tags.map(e => {
      const r = e.getBoundingClientRect();
      return new DOMRect(r.x - s.x, r.y - s.y, r.width, r.height);
    });
    const points = dots.map(e => ({ x: +e.getAttribute("cx"), y: +e.getAttribute("cy") }));
    for (const [i, a] of boxes.entries()) {
      const check = (ok, error) => { if (!ok) throw Error(`${angle}° ${tags[i].textContent} ${error}`); };
      check(a.left >= 0 && a.right <= s.width && a.top >= top && a.bottom <= s.height, "out of bounds");
      for (const b of boxes.slice(i + 1)) {
        check(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, "overlap");
      }
      for (const {x,y} of points) {
        check(x < a.left || x > a.right || y < a.top || y > a.bottom, "covers a pointer");
      }
      const line = lines[i];
      check(+line.getAttribute("x1") === points[i].x && +line.getAttribute("y1") === points[i].y, "detached pointer");
      const x = +line.getAttribute("x2"), y = +line.getAttribute("y2");
      check(x >= a.left-1 && x <= a.right+1 && y >= a.top-1 && y <= a.bottom+1, `detached leader ${x},${y} vs ${a.x},${a.y},${a.width},${a.height}`);
      if (previous) {
        max = Math.max(max, distance(a, previous.boxes[i]));
        maxDot = Math.max(maxDot, distance(points[i], previous.points[i]));
      }
    }
    previous = { boxes, points };
    first ??= boxes;
  }
  const drift = Math.max(...first.map((a,i) => distance(a, previous.boxes[i])));
  return {max, maxDot, drift};
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome"),
  args: ["--enable-unsafe-swiftshader"]
});
try {
  for (const width of [1366, 744, 390, 320]) {
    const p = await browser.newPage({
      viewport: {width, height: width===744 ? 1133 : 844},
      isMobile: width < 900, hasTouch: width < 900,
      reducedMotion: width === 320 ? "reduce" : "no-preference"
    });
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem("sqs.access", "1"));
    await p.goto(base + "#/lesson/gl1/1");
    const stage = p.locator(".p3-tour");
    await stage.scrollIntoViewIfNeeded();
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    const {max, maxDot, drift} = await stage.evaluate(orbit, step, {timeout: 180000});
    console.log(`${width}px · ${step}° steps · max label movement ${max.toFixed(2)}px · pointer ${maxDot.toFixed(2)}px · drift ${drift.toFixed(2)}px`);
    assert.ok(max <= step * 12 && maxDot <= step * 7 && maxDot > .5 && drift < .2);
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally { await browser.close(); }
