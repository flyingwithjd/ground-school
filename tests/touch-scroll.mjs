// Touch scrolling over visuals (iPad 744x1133, touch emulation).
// Part 1: real touch swipes (CDP Input.dispatchTouchEvent, which goes through the browser's touch-action handling) must scroll the page when they start
//         on static visuals: the GL2 airspeed dial, the blank area beside the chair-fly buttons, and the pitot-static trainer.
// Part 2 (--audit): every route, every element whose computed touch-action blocks vertical panning must be a real drag surface:
//         an OrbitControls canvas or a .pad control. Anything else is reported.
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
  // A real 3D orbit view still captures the drag on its canvas, while its title band scrolls
  await open("#/lesson/gl1/0", ".viz .orbit-zone");
  const orb = await pg.evaluate(() => { const c = [...document.querySelectorAll(".viz .orbit-zone")].find((c) => c.style.touchAction === "none"); if (!c) return null; const R = c.getBoundingClientRect(), S = c.closest(".stage").getBoundingClientRect(); return { cx: R.left + R.width / 2, cy: R.top + R.height / 2, band: R.top - S.top, sx: S.left + 30, sy: S.top + 8 }; });
  ok(!!orb, "GL1 3D airplane: orbit area keeps touch-action:none");
  if (orb) { ok(Math.abs(await swipeFrom(orb.cx, orb.cy)) < 20, "GL1 3D airplane: swipe on the model orbits instead of scrolling"); }
  // Phone held sideways (844x390): the 3D visual must not take the whole screen. The stage is capped, only a box around the model
  // captures touch, and a swipe that starts in the margin beside the box scrolls the page.
  { const lctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const keep = [pg, cdp]; pg = await lctx.newPage(); await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} }); cdp = await lctx.newCDPSession(pg); pg.on("pageerror", (e) => errs.push(e.message));
    for (const route of ["#/lesson/gl1/0", "#/lesson/gl1/build"]) {
      await pg.goto(BASE + route); await pg.waitForSelector(".viz .orbit-zone", { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(800); if (!(await pg.$(".viz .orbit-zone"))) { console.log("   (no 3D visual on " + route + ", skipped)"); continue; }
      await pg.evaluate(() => { const v = document.querySelector(".viz:has(.orbit-zone)"); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 10); }); await pg.waitForTimeout(900);
      const g = await pg.evaluate(() => { const z = document.querySelector(".viz .orbit-zone"), S = z.closest(".stage").getBoundingClientRect(), R = z.getBoundingClientRect(); return { sh: S.height, sw: S.width, zw: R.width, zh: R.height, zl: R.left, zt: R.top, sl: S.left, st: S.top, vh: innerHeight, ta: z.style.touchAction }; });
      ok(g.sh <= g.vh * 0.64 + 1, `${route} landscape phone: 3D stage is capped (${Math.round(g.sh)}px of ${g.vh}px)`);
      ok(g.zw >= g.sw * 0.68 && g.zw <= g.sw * 0.78, `${route} landscape phone: drag box is about 72% of the stage (${Math.round(g.zw)} of ${Math.round(g.sw)}px)`);
      ok(g.zh >= g.sh * 0.7, `${route} landscape phone: drag box is nearly the full stage height (${Math.round(g.zh)} of ${Math.round(g.sh)}px)`);
      const look = await pg.evaluate(() => {
        const z = document.querySelector(".viz .orbit-zone"), clip = document.querySelector(".viz .orbit-clip");
        const stage = z.closest(".stage"), viz = z.closest(".viz");
        const zcs = getComputedStyle(z), ccs = clip ? getComputedStyle(clip) : null;
        const sbg = getComputedStyle(stage).backgroundColor, vbg = getComputedStyle(viz).backgroundColor, page = getComputedStyle(document.body).backgroundColor;
        const effective = (sbg === "rgba(0, 0, 0, 0)" || sbg === "transparent") ? vbg : sbg;
        const before = getComputedStyle(stage, "::before").content;
        return { effective, page, vbg, inside: !!(clip && clip.contains(z.previousElementSibling) || (clip && clip.querySelector("canvas"))),
          canvasInClip: !!(clip && clip.querySelector("canvas")),
          radius: parseFloat(ccs && ccs.borderRadius) || 0, overflow: ccs && ccs.overflow,
          ticks: !!(before && before !== "none" && before !== '""' && before !== "''") };
      });
      const sameGray = look.effective === look.page || /^rgb\(\s*10,\s*10,\s*11\s*\)$/.test(look.effective);
      ok(sameGray, `${route} landscape phone: margins match the page (${look.effective})`);
      ok(look.canvasInClip && look.radius >= 10 && look.overflow === "hidden", `${route} landscape phone: canvas is clipped to the rounded box (radius ${look.radius}, overflow ${look.overflow})`);
      ok(!look.ticks, `${route} landscape phone: no scroll tick marks`);
      ok(g.ta === "none", `${route} landscape phone: drag box captures touch`);
      const mx = g.sl + (g.zl - g.sl) / 2, my = g.st + g.sh * 0.5;   // middle of the left margin
      ok((await swipeFrom(mx, my)) > 100, `${route} landscape phone: swipe starting in the margin scrolls the page`);
      await pg.evaluate(() => { const v = document.querySelector(".viz:has(.orbit-zone)"); window.scrollTo(0, v.getBoundingClientRect().top + scrollY - 10); }); await pg.waitForTimeout(500);
      const ny = await pg.evaluate(() => { const S = document.querySelector(".viz .orbit-zone").getBoundingClientRect(); return { x: S.left + S.width / 2, y: S.top + S.height / 2 }; });
      ok(Math.abs(await swipeFrom(ny.x, ny.y)) < 20, `${route} landscape phone: swipe on the model orbits instead of scrolling`);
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
        .filter((e) => !(e.classList.contains("orbit-zone") && e.style.touchAction === "none") && !(e.tagName === "CANVAS" && e.style.touchAction === "none") && !e.classList.contains("pad") && !e.closest(".pad"))
        .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join(".")} [${getComputedStyle(e).touchAction}] in ${e.closest(".viz")?.className || "page"}`));
      for (const hh of hits) { if (!found.has(hh)) found.set(hh, []); found.get(hh).push(rt); }
    } catch (e) { console.log("   route error", rt, String(e.message).slice(0, 80)); }
  }
  console.log(`audited ${routes.length} routes`); for (const [k, v] of found) { bad++; console.log("   BLOCKS SCROLL", k, "on", v.slice(0, 6).join(" "), v.length > 6 ? `(+${v.length - 6})` : ""); }
}
ok(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
await b.close(); console.log(bad ? `${bad} problem(s)` : "touch scroll: all good"); process.exit(bad ? 1 : 0);
