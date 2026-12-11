// Frame-sequence capture for visual review (not an assertion test).
// Usage: node tests/radio-v8-frames.mjs [ipad|iphone] [traffic|pattern]
import { createRequire } from "module";
import fs from "fs";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const dev = process.argv[2] === "iphone" ? { w: 390, h: 844, tag: "iphone" } : { w: 744, h: 1133, tag: "ipad" };
const which = process.argv[3] || "traffic";
const OUT = "/tmp/sqs-shots/radio-v8/frames";
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: true, isMobile: true });
const pg = await ctx.newPage();
await pg.addInitScript(() => {
  localStorage.setItem("sqs.access", "1");
  localStorage.setItem("sqs.radio.v1", JSON.stringify({ tail: "N172SP", type: "Skyhawk", realism: "guided", inputMode: "type", voice: "auto", missions: {} }));
  // Fake speech that lasts ~3.5 s, like a real transmission.
  window.speechSynthesis.speak = (u) => { setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 3500); }, 5); };
});
const errs = [];
pg.on("pageerror", (e) => {console.error(e);errs.push(e.message)});
const snap = async (name) => { await pg.screenshot({ path: `${OUT}/${which}_${dev.tag}_${name}.png` }); console.log("shot", name); };
async function start(id) {
  await pg.goto("http://127.0.0.1:8765/radio/");
  await pg.waitForSelector("[data-mission]");
  await pg.locator(`[data-mission="${id}"] h3`).click();
  await pg.waitForFunction(() => window.__rd && window.__rd.step);
  await pg.waitForTimeout(1500);
}
const step = () => pg.evaluate(() => { const s = window.__rd.step; return s && { id: s.id, kind: s.kind, hint: s.hint, freqKey: s.freqKey, correct: (s.choices || []).find((c) => c.correct)?.label }; });
async function say(text) {
  await pg.locator("#fs-type-in").fill(text);
  await pg.locator("#fs-type-form button[type=submit]").click();
}
if (which === "traffic") {
  await start("sqf-busy-saturday");
  let st = await step();
  console.log(st);
  if (st.freqKey) { const fb = pg.locator(`.fs-freq[data-fkey="${st.freqKey}"]`); if (await fb.count()) await fb.click(); }
  for (const [i, t] of [[0, 300], [1, 1100], [2, 2200], [3, 5200]]) { await pg.waitForTimeout(i ? t - [0, 300, 1100, 2200][i] : t); await snap(`t${i}`); }
} else {
  await start("sqf-pattern-first");
  let n = 0;
  for (let k = 0; k < 14; k++) {
    const st = await step();
    if (!st) break;
    if (st.kind === "taxi") {
      await pg.locator(".fs-taxi-btn", { hasText: st.correct }).first().click();
      for (const ms of [900, 2200]) { await pg.waitForTimeout(ms === 900 ? 900 : 1300); await snap(`${String(n++).padStart(2, "0")}_${st.id}`); }
      await pg.waitForFunction(() => !window.__rd.state.moving, null, { timeout: 30000 });
      await pg.waitForTimeout(400);
    } else if (st.kind === "transmit" || st.kind === "readback") {
      let text = st.hint;
      if (/final/.test(st.id) && !/-l1-/.test(st.id)) text = text.replace("full stop", "touch and go");
      await say(text);
      await pg.waitForTimeout(800);
      const c = pg.locator("#fs-continue-btn"); if (await c.count()) await c.click();
      await pg.waitForTimeout(400);
    } else if (st.kind === "listen") {
      await pg.locator("#fs-listen-next").click();
    }
    if (/crosswind/.test(st.id) && n > 8) break;
  }
}
console.log("errors:", errs.join(" | ") || "none");
await b.close();
