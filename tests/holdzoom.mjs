// Hold-markings visual: zoom to focus, one selection at a time, header never overlaps the picture, phone fit.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://127.0.0.1:8765/index.html"; let bad = 0;
const ok = (c, m) => { console.log(c ? "   ok  " : "  FAIL ", m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [W, H] of [[390, 844], [744, 1133], [1280, 800]]) {
  const p = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: W < 800 })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.addInitScript(() => localStorage.setItem("sqs.access", "1")); await p.goto(BASE + "#/lesson/ap3/0"); await p.waitForSelector(".viz.hm"); await p.waitForTimeout(800);
  const st = () => p.evaluate(() => { const v = document.querySelector(".viz.hm"), vb = v.querySelector("svg.full").viewBox.baseVal;
    return { w: Math.round(vb.width), chipOn: v.querySelectorAll(".chip.on").length, walkOn: v.querySelectorAll(".walk.on").length, hl: v.querySelectorAll("svg.full g.hl").length, back: v.querySelector(".zoom-back").classList.contains("show") }; });
  const tag = `${W}x${H}`; let s = await st();
  ok(s.w === 1600 && s.chipOn === 0 && s.walkOn === 0 && s.hl === 0 && !s.back, `${tag} starts at the full view with nothing selected`);
  const geo = await p.evaluate(() => { const v = document.querySelector(".viz.hm"), sv = v.querySelector("svg.full").getBoundingClientRect(); const cs = [...v.querySelectorAll(".corner")].map((c) => c.getBoundingClientRect()); const last = [...v.querySelectorAll(".ctrl button")].pop().getBoundingClientRect(); const st = v.querySelector(".stage").getBoundingClientRect();
    return { overlap: cs.some((c) => c.bottom > sv.top + 1), cornersOneLine: cs.every((c) => c.height < 24), span: last.bottom - st.top, small: [...v.querySelectorAll(".ctrl button")].filter((x) => x.getBoundingClientRect().height < 44).length }; });
  ok(!geo.overlap && geo.cornersOneLine, `${tag} header text sits above the picture, one line each`);
  if (W < 600) { ok(geo.span <= 700, `${tag} picture to last control ${Math.round(geo.span)}px (<=700)`); ok(geo.small === 0, `${tag} every control is 44px+ tall`); }
  await p.locator('.viz.hm .chip[data-v="nmb"]').tap(); await p.waitForTimeout(1100); s = await st();
  ok(s.w < 800 && s.chipOn === 1 && s.walkOn === 0 && s.hl === 1 && s.back, `${tag} marking: zooms in (${s.w}), one highlight, Full view shown`);
  await p.locator('.viz.hm .walk[data-v="exit"]').tap(); await p.waitForTimeout(1900); s = await st();
  ok(s.chipOn === 0 && s.walkOn === 1 && s.hl === 1 && s.w < 800, `${tag} scenario replaces the marking selection (one focus)`);
  const bb = await p.locator(".viz.hm .zoom-back").boundingBox(); ok(bb.height >= 44 && bb.width >= 44, `${tag} Full view button is 44px+`);
  await p.locator(".viz.hm .zoom-back").tap(); await p.waitForTimeout(1100); s = await st();
  ok(s.w === 1600 && s.chipOn === 0 && s.walkOn === 0 && s.hl === 0 && !s.back, `${tag} Full view returns to everything, nothing selected`);
  await p.locator('.viz.hm .chip[data-v="hold"]').tap(); await p.waitForTimeout(900); await p.locator('.viz.hm .chip[data-v="hold"]').tap(); await p.waitForTimeout(1100); s = await st();
  ok(s.w === 1600 && s.chipOn === 0, `${tag} tapping the same marking again zooms out`);
  ok(errs.length === 0, `${tag} no page errors`); await p.context().close();
}
await b.close(); console.log(bad ? `holdzoom: ${bad} FAILED` : "holdzoom: all good"); process.exit(bad ? 1 : 0);
