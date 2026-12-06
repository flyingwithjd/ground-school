// Touch scrolling over visuals (iPad 744x1133, touch emulation).
// Part 1: real touch swipes (CDP Input.dispatchTouchEvent, which goes through the browser's touch-action handling) must scroll the page when they start
//         on static visuals: the GL2 airspeed dial, the blank area beside the chair-fly buttons, and the pitot-static trainer.
// Part 2 (--audit): every route, every element whose computed touch-action blocks vertical panning must be a small cockpit-style drag
//         control (.pad: yoke, trim wheel; the V-g handle). No 3D view is exempt: none of them may block panning.
import { createRequire } from "module"; import { execSync } from "child_process";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 744, height: 1133 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
let pg = await ctx.newPage(); await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
let cdp = await ctx.newCDPSession(pg); let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
async function swipeFrom(x, y) { const y0 = await pg.evaluate(() => scrollY);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 20 }] }); await pg.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await pg.waitForTimeout(500);
  return (await pg.evaluate(() => scrollY)) - y0; }
async function open(route, sel) { await pg.goto(BASE + route); await pg.waitForTimeout(1500); await pg.waitForSelector(sel, { timeout: 8000 });
  await pg.evaluate((s) => { const v = document.querySelector(s); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 120); }, sel); await pg.waitForTimeout(700); }
const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
if (!process.argv.includes("--audit-only")) {
  // GL2 "The numbers on the dial": swipe up starting on the dial face
  await open("#/lesson/gl2/limits", ".viz.vspd .stage");
  let r = await pg.locator(".viz.vspd .stage").boundingBox(); ok((await swipeFrom(r.x + r.width / 2, r.y + Math.min(r.height * 0.45, 500))) > 100, "GL2 airspeed dial (vspeeds): swipe on the dial scrolls the page");
  // EM1 engine failure (chair-fly): blank stage area right of the item buttons
  await open("#/lesson/em1/to", ".viz.chairfly .stage");
  const pt = await pg.evaluate(() => { const st = document.querySelector(".viz.chairfly .stage"), R = st.getBoundingClientRect();
    for (let y = R.top + 20; y < Math.min(R.bottom, innerHeight) - 20; y += 12) for (let x = R.right - 20; x > R.left + 20; x -= 12) { const e = document.elementFromPoint(x, y); if (e && !e.closest("button,a,input,[role=slider]")) return [x, y]; } return null; });
  ok(!!pt, "EM1 chair-fly: found blank area in the chair-fly visual"); if (pt) ok((await swipeFrom(pt[0], pt[1])) > 100, `EM1 chair-fly: swipe on blank area (${pt.map(Math.round)}) scrolls the page`);
  // GL1 engine-start flow: swipe on the panel picture (on a control and between controls) scrolls the page
  await open("#/lesson/gl1/ground", ".viz.startflow .sf-panel");
  r = await pg.locator(".viz.startflow .sf-panel").boundingBox(); ok((await swipeFrom(r.x + r.width * 0.42, r.y + r.height * 0.4)) > 100, "GL1 start flow: swipe on the panel scrolls the page");
  await open("#/lesson/gl1/ground", ".viz.startflow .sf-panel");
  r = await pg.locator('.viz.startflow .sf-c[aria-label="the throttle"]').boundingBox(); ok((await swipeFrom(r.x + r.width / 2, r.y + r.height / 2)) > 100, "GL1 start flow: swipe starting on a control scrolls the page");
  // The other flow trainers (FW1 Before start and Securing, GL1 run-up and walk-around): swipe from the middle of the picture
  for (const [route, name] of [["#/lesson/fw1/start", "FW1 before start flow"], ["#/lesson/fw1/sec", "FW1 securing flow"], ["#/lesson/gl1/runup", "GL1 run-up flow"], ["#/lesson/gl1/walk", "GL1 walk-around flow"]]) {
    await open(route, ".viz.startflow .sf-panel"); r = await pg.locator(".viz.startflow .sf-panel").boundingBox();
    ok((await swipeFrom(r.x + r.width * 0.5, r.y + r.height * 0.45)) > 100, `${name}: swipe on the picture scrolls the page`);
    await open(route, ".viz.startflow .sf-panel"); const c = await pg.locator(".viz.startflow .sf-c").first().boundingBox();
    ok((await swipeFrom(c.x + c.width / 2, c.y + c.height / 2)) > 100, `${name}: swipe starting on a control scrolls the page`); }
  // Pitot-static trainer gauges
  await open("#/lesson/gl2/pitot", ".viz.px .stage");
  r = await pg.locator(".viz.px .stage").boundingBox(); ok((await swipeFrom(r.x + r.width / 2, r.y + r.height * 0.3)) > 100, "GL2 pitot-static: swipe on the gauges scrolls the page");
  // 3D visuals no longer grab touch: a swipe that starts in the middle of the model scrolls the page (the View slider turns it instead)
  for (const [route, name] of [["#/lesson/gl1/parts", "GL1 3D airplane"], ["#/lesson/gl1/build", "GL1 fuselage construction"], ["#/lesson/gl1/wind", "GL1 taxi wind"], ["#/lesson/gl10/overview", "GL10 3D airspace"]]) {
    await open(route, ".viz .viewctl"); const g = await pg.evaluate(() => { const v = document.querySelector(".viz .viewctl"), st = v.closest(".viz").querySelector(".stage"), R = st.getBoundingClientRect(); return { x: R.left + R.width / 2, y: R.top + R.height / 2, ta: getComputedStyle(st.querySelector("canvas")).touchAction }; });
    ok(/pan-y|auto|manipulation/.test(g.ta), `${name}: the 3D canvas lets the page pan (touch-action ${g.ta})`);
    ok((await swipeFrom(g.x, g.y)) > 100, `${name}: swipe on the model scrolls the page`); }
  // Drag controls: the rudder pedals move sideways only, so an up/down swipe that starts on them scrolls the page
  await open("#/lesson/gl2/primary", ".viz .pf-pedals"); r = await pg.locator(".viz .pf-pedals").first().boundingBox();
  ok((await swipeFrom(r.x + r.width / 2, r.y + r.height / 2)) > 100, "GL2 flight controls: an up/down swipe starting on the rudder pedals scrolls the page");
  // Phone held sideways (844x390): the 3D stage is capped so the page above and below stays reachable, and a swipe anywhere on it scrolls
  { const lctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const keep = [pg, cdp]; pg = await lctx.newPage(); await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} }); cdp = await lctx.newCDPSession(pg); pg.on("pageerror", (e) => errs.push(e.message));
    for (const route of ["#/lesson/gl1/parts", "#/lesson/gl1/build"]) {
      await pg.goto(BASE + route); await pg.waitForSelector(".viz .viewctl", { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(800); if (!(await pg.$(".viz .viewctl"))) { ok(false, "no 3D visual on " + route); continue; }
      await pg.evaluate(() => { const v = document.querySelector(".viz:has(.viewctl)"); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 10); }); await pg.waitForTimeout(900);
      const g = await pg.evaluate(() => { const S = document.querySelector(".viz:has(.viewctl) .stage").getBoundingClientRect(); return { sh: S.height, vh: innerHeight, x: S.left + S.width / 2, y: S.top + S.height / 2 }; });
      ok(g.sh <= g.vh * 0.64 + 1, `${route} landscape phone: 3D stage is capped (${Math.round(g.sh)}px of ${g.vh}px)`);
      ok((await swipeFrom(g.x, g.y)) > 100, `${route} landscape phone: swipe on the model scrolls the page`);
      const full = await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); ok(full, `${route} landscape phone: no sideways overflow`); }
    await lctx.close(); [pg, cdp] = keep; }
}
if (process.argv.includes("--audit") || process.argv.includes("--audit-only")) {
  const routes = execSync("node tests/routes.mjs", { cwd: new URL("..", import.meta.url).pathname }).toString().trim().split("\n");
  const found = new Map();
  for (const rt of routes) {
    try { await pg.goto(BASE + rt); await pg.waitForTimeout(900);
      // bring each visual on screen so lazily mounted ones start
      const n = await pg.evaluate(() => document.querySelectorAll(".viz").length);
      for (let i = 0; i < n; i++) { await pg.evaluate((i) => document.querySelectorAll(".viz")[i]?.scrollIntoView({ block: "center" }), i); await pg.waitForTimeout(350); }
      const hits = await pg.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => { const t = getComputedStyle(e).touchAction; if (!t || t === "auto" || t === "manipulation" || /pan-y/.test(t)) return false; const R = e.getBoundingClientRect(); return R.width > 0 && R.height > 0; })
        .filter((e) => !e.classList.contains("pad") && !e.closest(".pad"))
        .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join(".")} [${getComputedStyle(e).touchAction}] in ${e.closest(".viz")?.className || "page"}`));
      for (const hh of hits) { if (!found.has(hh)) found.set(hh, []); found.get(hh).push(rt); }
    } catch (e) { console.log("   route error", rt, String(e.message).slice(0, 80)); }
  }
  console.log(`audited ${routes.length} routes`); for (const [k, v] of found) { bad++; console.log("   BLOCKS SCROLL", k, "on", v.slice(0, 6).join(" "), v.length > 6 ? `(+${v.length - 6})` : ""); }
}
ok(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
await b.close(); console.log(bad ? `${bad} problem(s)` : "touch scroll: all good"); process.exit(bad ? 1 : 0);
