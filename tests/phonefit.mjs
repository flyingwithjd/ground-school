// Phone fit (pilot: taxi wind). At 390x844 the visual's picture, View slider and wind buttons must fit one screen
// (between the top bar and the bottom nav), with nothing overlapping, in all six wind cases. At 744x1133 the iPad layout keeps the yoke panel.
// Usage: node tests/phonefit.mjs   (BASE=... for another host; SHOTS=dir to save screenshots)
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html", SHOTS = process.env.SHOTS;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; }; const errs = [];
const hit = (a, c) => a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5;
for (const [W, H] of [[390, 844], [375, 667], [744, 1133]]) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 700, isMobile: W < 700, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} }); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE + "#/lesson/gl1/wind"); await p.waitForSelector(".tw canvas"); await p.waitForTimeout(1500);
  const phone = W <= 600; const tag = `${W}x${H}`;
  const bars = await p.evaluate(() => { const n = document.querySelector("#nav").getBoundingClientRect(), t = document.querySelector("header,.top,.topbar"); return { navTop: n.top, topBottom: t ? t.getBoundingClientRect().bottom : 56 }; });
  // scroll so the card's title sits just under the top bar
  await p.evaluate((tb) => window.scrollTo(0, document.querySelector(".tw").getBoundingClientRect().top + scrollY - tb - 4), bars.topBottom); await p.waitForTimeout(1800);
  const keys = ["hl", "head", "hr", "tl", "tail", "tr"]; let rows0 = null;
  for (const k of keys) {
    await p.locator(`.tw .chip[data-v="${k}"]`).click(); await p.evaluate((tb) => window.scrollTo(0, document.querySelector(".tw").getBoundingClientRect().top + scrollY - tb - 4), bars.topBottom); await p.waitForTimeout(1500);   // a click scrolls its button into view; put the card back
    const g = await p.evaluate(() => {
      const R = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
      const tw = document.querySelector(".tw"), st = tw.querySelector(".stage"), S = R(st), chips = [...tw.querySelectorAll(".ctrl .chip")].map(R), view = R(tw.querySelector(".viewctl")), ins = tw.querySelector(".tw-inset"), hud = R(tw.querySelector(".tw-wind-hud"));
      const d = st.__taxi(); const sr = st.getBoundingClientRect();
      return { S, chips, view, hud, ins: ins && R(ins), insUS: ins && getComputedStyle(ins).userSelect, pts: d.pts.map((q) => [q.x + sr.left, q.y + sr.top]), order: [...tw.children].map((c) => c.className.split(" ")[0] || c.tagName), yokePanel: !!tw.querySelector(".pf-ctl .pf-item"), vh: innerHeight };
    });
    const last = Math.max(...g.chips.map((c) => c.bottom));
    if (phone) {
      ok(g.S.top >= bars.topBottom - 1 && last <= bars.navTop - 4, `${tag} ${k}: picture top ${Math.round(g.S.top)} and last button bottom ${Math.round(last)} fit between the top bar (${Math.round(bars.topBottom)}) and the bottom nav (${Math.round(bars.navTop)})`);
      ok(!!g.ins && !g.yokePanel, `${tag} ${k}: yoke readout is an inset inside the picture, no separate panel`);
      if (g.ins) {
        ok(g.ins.left >= g.S.left && g.ins.right <= g.S.right && g.ins.top >= g.S.top && g.ins.bottom <= g.S.bottom, `${tag} ${k}: inset stays inside the picture`);
        ok(!hit(g.ins, g.hud), `${tag} ${k}: inset does not cover the wind arrow band`);
        const under = g.pts.filter(([x, y]) => x > g.ins.left && x < g.ins.right && y > g.ins.top && y < g.ins.bottom).length; ok(under === 0, `${tag} ${k}: no part of the airplane is under the inset (${under} points)`);
        ok(g.insUS === "none", `${tag} ${k}: inset text is not selectable`); }
      const ys = [...new Set(g.chips.map((c) => Math.round(c.top)))]; ok(g.chips.length === 6 && ys.length === 2, `${tag} ${k}: six buttons in two rows of three (${ys.length} rows)`);
      ok(g.chips.every((c) => c.height >= 44 && c.width >= 44), `${tag} ${k}: every button is at least 44px (${Math.round(Math.min(...g.chips.map((c) => c.height)))}x${Math.round(Math.min(...g.chips.map((c) => c.width)))})`);
      let ov = false; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (hit(g.chips[i], g.chips[j])) ov = true; ok(!ov, `${tag} ${k}: buttons do not overlap`);
      ok(g.chips.every((c) => c.left >= 0 && c.right <= W), `${tag} ${k}: buttons stay inside the screen`);
      ok(g.S.bottom <= g.view.top + 1 && g.view.bottom <= Math.min(...g.chips.map((c) => c.top)) + 1, `${tag} ${k}: order is picture, View slider, buttons`);
    } else { ok(!g.ins && g.yokePanel, `${tag} ${k}: iPad keeps the yoke panel beside the picture`); }
    const pos = JSON.stringify(g.chips.map((c) => [Math.round(c.left), Math.round(c.top), Math.round(c.width)])); rows0 ??= pos; ok(pos === rows0, `${tag} ${k}: buttons did not move`);
    if (SHOTS && ["hl", "tl"].includes(k)) await p.screenshot({ path: `${SHOTS}/taxiwind-${k}-${W}x${H}.png` });
  }
  await ctx.close();
}
ok(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
await b.close(); console.log(bad ? `${bad} problem(s)` : "phonefit: all good"); process.exit(bad ? 1 : 0);
