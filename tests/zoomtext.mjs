// Phone zoom check (390x844): open each tap-to-zoom visual, tap every "Zoom in" button, and measure the smallest rendered text that is
// actually inside the picture. Everything must read at 11px or more; "Full view" and the same button must zoom back out.
// usage: node tests/zoomtext.mjs [route,route...]   (default: the four phone zoom visuals)
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const ROUTES = (process.argv[2] || "#/lesson/gl1/7,#/lesson/gl2/16,#/lesson/gl1/8,#/lesson/gl1/9").split(",");
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
await p.addInitScript(() => localStorage.setItem("sqs.access", "1")); let bad = 0;
const SEL = ".viz :is(.ip-zoomrow,.sf-zoom) .chip";
const probe = () => p.evaluate(() => { // smallest text (px) whose box is mostly inside the stage
  const st = document.querySelector(".viz .stage").getBoundingClientRect(); let min = 99, who = "", n = 0;
  const inside = (r) => { const w = Math.min(r.right, st.right) - Math.max(r.left, st.left), hh = Math.min(r.bottom, st.bottom) - Math.max(r.top, st.top); return r.width > 0 && r.height > 0 && w > r.width * 0.6 && hh > r.height * 0.6; };
  for (const t of document.querySelectorAll(".viz .stage svg text")) { if (!t.textContent.trim()) continue; const cs = getComputedStyle(t); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue; const cell = t.closest(".ip-cell"); if (cell && +getComputedStyle(cell).opacity < 0.5) continue;
    const r = t.getBoundingClientRect(); if (!inside(r)) continue; const m = t.getScreenCTM(), fs = parseFloat(cs.fontSize) * Math.hypot(m.a, m.b); n++; if (fs < min) { min = fs; who = t.textContent.trim().slice(0, 18); } }
  for (const t of document.querySelectorAll(".viz .stage .ip-name, .viz .stage .ip-read")) { const cs = getComputedStyle(t); if (+getComputedStyle(t.closest(".ip-cell")).opacity < 0.5) continue; const r = t.getBoundingClientRect(); if (!r.width || !inside(r)) continue;
    const k = r.height / (parseFloat(cs.lineHeight) || 1) ; const fs = parseFloat(cs.fontSize) * (t.closest(".ip-grid") ? new DOMMatrix(getComputedStyle(t.closest(".ip-grid")).transform).a : 1); n++; if (fs < min) { min = fs; who = t.textContent.trim().slice(0, 18); } }
  return { min: +min.toFixed(1), who, n, pill: document.querySelector(".viz .zoom-back")?.classList.contains("show") }; });
for (const r of ROUTES) { await p.goto("http://localhost:8765/index.html" + r); await p.waitForSelector(SEL); await p.waitForTimeout(900);
  const keys = await p.locator(SEL).evaluateAll((els) => els.map((e) => e.dataset.v)); const full = await p.evaluate(() => document.querySelector(".viz .zoom-back")?.classList.contains("show"));
  console.log(r, "opens at full view:", !full, "| zoom buttons:", keys.length);
  for (const k of keys) { await p.locator(SEL + `[data-v="${k}"]`).first().scrollIntoViewIfNeeded(); await p.locator(SEL + `[data-v="${k}"]`).first().tap(); await p.waitForTimeout(1500);
    const m = await probe(); const ok = m.min >= 10.85 && m.pill; if (!ok) bad++; console.log(ok ? "  ok " : "  BAD", k.padEnd(8), "min", m.min + "px", JSON.stringify(m.who), "texts", m.n, "pill", m.pill); }
  // same button again zooms out; Full view zooms out
  await p.locator(SEL + `[data-v="${keys[0]}"]`).first().tap(); await p.waitForTimeout(1000); await p.locator(SEL + `[data-v="${keys[0]}"]`).first().tap(); await p.waitForTimeout(900);
  const off = await p.evaluate(() => !document.querySelector(".viz .zoom-back").classList.contains("show")); if (!off) bad++; console.log(off ? "  ok " : "  BAD", "same button zooms out");
  await p.locator(SEL + `[data-v="${keys[1]}"]`).first().tap(); await p.waitForTimeout(900); await p.locator(".viz .zoom-back").tap(); await p.waitForTimeout(900);
  const off2 = await p.evaluate(() => !document.querySelector(".viz .zoom-back").classList.contains("show")); if (!off2) bad++; console.log(off2 ? "  ok " : "  BAD", "Full view pill zooms out"); }
console.log(errs.length ? "page errors: " + errs.join("|") : "no page errors"); console.log(bad ? "zoomtext: " + bad + " problem(s)" : "zoomtext: all good"); await b.close(); process.exit(bad ? 1 : 0);
