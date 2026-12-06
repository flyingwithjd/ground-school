// View controls on 3D visuals (iPad 744x1133, touch emulation).
// Part 1 (every route): list each visual with a View slider; its row sits directly under the picture, has a fixed height,
//   its label/slider/output don't overlap, and nothing on the picture blocks vertical panning.
// Part 2 (sample routes): a real touch swipe that starts in the middle of the 3D picture scrolls the page, the mouse wheel over it
//   scrolls the page, and moving the View slider turns the camera (the picture changes and the side name updates).
import { createRequire } from "module"; import { execSync } from "child_process"; import { writeFileSync } from "fs";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 744, height: 1133 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const pg = await ctx.newPage(); await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
const cdp = await ctx.newCDPSession(pg); let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
async function swipeFrom(x, y) { const y0 = await pg.evaluate(() => scrollY);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 20 }] }); await pg.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await pg.waitForTimeout(500);
  return (await pg.evaluate(() => scrollY)) - y0; }
const only = process.argv.includes("--sample");
const list = new Map();
if (!only) {
  const routes = execSync("node tests/routes.mjs", { cwd: new URL("..", import.meta.url).pathname }).toString().trim().split("\n").filter((r) => r.startsWith("#/lesson/"));
  for (const rt of routes) {
    try { await pg.goto(BASE + rt); await pg.waitForTimeout(700);
      const n = await pg.evaluate(() => document.querySelectorAll(".viz").length);
      for (let i = 0; i < n; i++) { await pg.evaluate((i) => document.querySelectorAll(".viz")[i]?.scrollIntoView({ block: "center" }), i); await pg.waitForTimeout(300); }
      const r = await pg.evaluate(() => [...document.querySelectorAll(".viz .viewctl")].map((v) => { const viz = v.closest(".viz"), st = viz.querySelector(".stage"), S = st.getBoundingClientRect(), V = v.getBoundingClientRect();
        const kids = [...v.querySelectorAll("label,input,output")].map((e) => e.getBoundingClientRect()); let ov = false;
        for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) { const a = kids[i], c = kids[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) ov = true; }
        const block = [...st.querySelectorAll("*")].filter((e) => !e.closest(".pad")).filter((e) => { const t = getComputedStyle(e).touchAction; const R = e.getBoundingClientRect(); return R.width > 60 && R.height > 60 && t && !(t === "auto" || t === "manipulation" || /pan-y/.test(t)); }).map((e) => e.tagName + "." + e.className);
        const out = v.querySelector("output"); const fitsOut = out.scrollWidth <= out.clientWidth + 1;
        return { cls: viz.className.replace(/\b(viz|slfirst|tall|square|capin)\b/g, "").trim(), glued: st.nextElementSibling === v || (st.parentElement.nextElementSibling === v && st.parentElement !== viz), h: Math.round(V.height), ov, block, fitsOut, out: out.textContent, inside: (() => { const Z = viz.getBoundingClientRect(); return V.left >= Z.left - 1 && V.right <= Z.right + 1 && V.top >= S.bottom - 1; })() }; }));
      for (const x of r) { const k = x.cls; if (!list.has(k)) list.set(k, { routes: [], ...x }); list.get(k).routes.push(rt);
        ok(x.glued && x.h >= 44 && x.h <= 56 && !x.ov && !x.block.length && x.fitsOut && x.inside, `${rt} ${k}: View row under the picture (${x.h}px, "${x.out}")` + (x.block.length ? " BLOCKS " + x.block.join(",") : "") + (x.ov ? " OVERLAP" : "") + (x.fitsOut ? "" : " OUTPUT CLIPPED")); }
    } catch (e) { console.log("   route error", rt, String(e.message).slice(0, 80)); }
  }
  const sum = [...list].map(([k, v]) => `${k}\t${v.routes.join(" ")}`).join("\n"); writeFileSync("/tmp/viewctl-list.txt", sum + "\n"); console.log("visuals with a View slider:\n" + sum);
}
// Part 2: behaviour on sample visuals
const SAMPLE = [["#/lesson/gl1/parts", ""], ["#/lesson/gl1/build", "fus3d"], ["#/lesson/gl10/overview", "as3d"], ["#/lesson/gl2/airframe", "gear3d"], ["#/lesson/gl1/wind", "tw"], ["#/lesson/gl2/primary", "pf"]];
for (const [rt0, cls] of (process.env.SAMPLE ? JSON.parse(process.env.SAMPLE) : SAMPLE)) {
  const rt = rt0;
  await pg.goto(BASE + rt); await pg.waitForTimeout(1200);
  const sel = cls ? `.viz.${cls}` : ".viz:has(.viewctl)"; if (!(await pg.$(sel + " .viewctl"))) { ok(false, `${rt}: no View slider found (${sel})`); continue; }
  await pg.evaluate((s) => { const v = document.querySelector(s); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 140); }, sel); await pg.waitForTimeout(1800);
  const st = await pg.locator(sel + " .stage").first().boundingBox();
  ok((await swipeFrom(st.x + st.width / 2, st.y + st.height / 2)) > 100, `${rt} ${sel}: swipe starting on the 3D picture scrolls the page`);
  await pg.evaluate((s) => { const v = document.querySelector(s); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 140); }, sel); await pg.waitForTimeout(600);
  const st2 = await pg.locator(sel + " .stage").first().boundingBox(); const y0 = await pg.evaluate(() => scrollY);
  await pg.mouse.move(st2.x + st2.width / 2, st2.y + st2.height / 2); await pg.mouse.wheel(0, 300); await pg.waitForTimeout(600);
  ok((await pg.evaluate(() => scrollY)) - y0 > 100, `${rt} ${sel}: mouse wheel over the picture scrolls the page`);
  await pg.evaluate((s) => { const v = document.querySelector(s); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 140); }, sel); await pg.waitForTimeout(600);
  const before = await pg.locator(sel + " .stage").first().screenshot(); const t0 = await pg.locator(sel + " .viewctl output").first().textContent();
  const vrow = await pg.locator(sel + " .viewctl").first().boundingBox(), chipsY = await pg.evaluate((s) => document.querySelector(s + " .ctrl")?.getBoundingClientRect().top ?? 0, sel);
  await pg.locator(sel + " .viewctl input").first().evaluate((i) => { i.value = 90; i.dispatchEvent(new Event("input", { bubbles: true })); }); await pg.waitForTimeout(900);
  const after = await pg.locator(sel + " .stage").first().screenshot(); const t1 = await pg.locator(sel + " .viewctl output").first().textContent();
  ok(!before.equals(after), `${rt} ${sel}: moving the View slider turns the picture`);
  ok(t0 !== t1, `${rt} ${sel}: the side name updates ("${t0}" → "${t1}")`);
  const vrow2 = await pg.locator(sel + " .viewctl").first().boundingBox(), chipsY2 = await pg.evaluate((s) => document.querySelector(s + " .ctrl")?.getBoundingClientRect().top ?? 0, sel);
  ok(Math.abs(vrow2.y - vrow.y) < 1 && Math.abs(vrow2.height - vrow.height) < 1 && Math.abs(chipsY2 - chipsY) < 1, `${rt} ${sel}: the View row and the controls below it don't move`);
}
ok(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
await b.close(); console.log(bad ? `${bad} problem(s)` : "viewctl: all good"); process.exit(bad ? 1 : 0);
