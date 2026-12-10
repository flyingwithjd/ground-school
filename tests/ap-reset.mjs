// Autopilot: after the runaway-trim drill the breaker is out; "Reset demo" (always in the DRILL row, greyed until the breaker
// is out) puts it back in so AP and the modes work again. Checks no layout jump of the TYPE / MODE / DRILL groups or the tiles.
// Usage: node tests/ap-reset.mjs      BASE=https://squawkschool.com/ to check live
import { createRequire } from "module"; const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("   FAIL " + m); } else console.log("   ok   " + m); };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disk-cache-size=0"] });
const STEPS = ["1 · Grasp wheel", "2 · Hold A/P DISC", "3 · Trim by hand", "4 · Pull AP breaker", "5 · Release DISC"];
for (const [w, h] of [[390, 844], [744, 1133], [1280, 800]]) {
  console.log(`\n== ${w}x${h}`);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1100, isMobile: w < 600 });
  const pg = await ctx.newPage();
  const errs = []; pg.on("pageerror", (e) => errs.push(e.message)); pg.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); });
  await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
  await pg.goto(BASE + "#/lesson/gl2/ap", { waitUntil: "domcontentloaded" }); await pg.waitForTimeout(2500);
  const viz = pg.locator("[data-viz='ap3d']").first();
  const st = () => pg.evaluate(() => {
    const v = document.querySelector("[data-viz='ap3d']"); const vr = v.getBoundingClientRect();
    const rel = (e) => { const r = e.getBoundingClientRect(); return [+(r.left - vr.left).toFixed(1), +(r.top - vr.top).toFixed(1), +r.width.toFixed(1), +r.height.toFixed(1)]; };
    const rows = {}; v.querySelectorAll(".ctrl-row").forEach((r) => { const lab = (r.querySelector(".ctrl-lab") || {}).textContent || "?"; rows[lab.trim()] = rel(r); });
    const btn = (t) => [...v.querySelectorAll("button")].find((x) => x.textContent.trim() === t);
    const rs = btn("Reset demo"), rb = btn("Runaway trim");
    const tiles = v.querySelector(".pr-p");
    const ann = [...v.querySelectorAll(".ap-ann span")].map((s) => s.textContent.trim()).join(" ").trim();
    return { rows, tiles: tiles ? rel(tiles) : null, cap: (v.querySelector(".caption") || {}).innerText?.replace(/\s+/g, " ").trim() || "",
      reset: rs ? { vis: !!rs.offsetParent, dis: rs.disabled, pri: rs.classList.contains("pri"), box: rel(rs), fs: parseFloat(getComputedStyle(rs).fontSize) } : null,
      runaway: rb ? { dis: rb.disabled, box: rel(rb) } : null,
      apOn: btn("AP").classList.contains("on"), ann, vizH: +vr.height.toFixed(1),
      steps: [...v.querySelectorAll("button")].filter((x) => /^\d ·/.test(x.textContent.trim()) && x.offsetParent && !x.hidden).length };
  });
  const click = async (t) => { const l = viz.locator("button", { hasText: new RegExp("^" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }).first(); await l.click(); await pg.waitForTimeout(350); };
  const near = (a, c, tol = 1) => a && c && a.every((x, i) => Math.abs(x - c[i]) <= tol);

  const s0 = await st();
  ok(!!s0.reset && s0.reset.vis, "Reset demo is present in the DRILL row at rest");
  ok(s0.reset && s0.reset.dis, "Reset demo is greyed (disabled) while power is normal");
  ok(s0.reset && s0.reset.fs >= 11, `Reset demo text ${s0.reset?.fs}px >= 11`);
  // clicking AP at rest engages
  await click("AP"); let s = await st(); ok(s.apOn, `AP engages at rest (ann "${s.ann}")`); await click("AP");

  await click("Runaway trim");
  const sStart = await st();
  ok(near(s0.reset.box, sStart.reset.box) && near(s0.runaway.box, sStart.runaway.box), "Runaway trim and Reset demo stay put when the drill starts");
  ok(sStart.reset.dis, "Reset demo stays greyed during the drill");
  for (const t of STEPS) await click(t);
  await pg.waitForTimeout(500);
  const sOut = await st();
  ok(/recovered/i.test(sOut.cap), `after drill caption "${sOut.cap}"`);
  ok(sOut.reset.vis && !sOut.reset.dis && sOut.reset.pri, "Reset demo is enabled and highlighted once the breaker is out");
  ok(near(s0.reset.box, sOut.reset.box) && near(s0.runaway.box, sOut.runaway.box), "Runaway trim and Reset demo stay put after the drill");
  for (const g of Object.keys(s0.rows)) ok(near(s0.rows[g], sOut.rows[g]), `${g} row unchanged from rest to breaker-out (${s0.rows[g]} vs ${sOut.rows[g]})`);
  ok(near(s0.tiles, sOut.tiles), `readout tiles unchanged (${s0.tiles} vs ${sOut.tiles})`);

  // AP while breaker is out -> NO POWER reminder
  await click("AP"); s = await st();
  ok(!s.apOn && /no power/i.test(s.cap) && /breaker is out/i.test(s.cap), `AP while breaker out: "${s.cap}"`);
  ok(!s.reset.dis, "Reset demo still available after pressing AP with breaker out");
  // TYPE switch while breaker out keeps power state
  await click("Single-axis"); s = await st(); ok(!s.reset.dis, "switching TYPE to single-axis keeps the breaker out (Reset still offered)");
  await click("AP"); s = await st(); ok(!s.apOn && /no power/i.test(s.cap), "AP still refused in single-axis while breaker out");
  await click("Two-axis");

  // Reset
  await click("Reset demo"); s = await st();
  ok(/demo reset/i.test(s.cap) && /on the ground/i.test(s.cap), `reset caption "${s.cap}"`);
  ok(s.reset.dis && !s.reset.pri, "Reset demo greys out again after reset");
  ok(near(s0.reset.box, s.reset.box) && near(s0.runaway.box, s.runaway.box), "buttons stay put after reset");
  for (const g of Object.keys(s0.rows)) ok(near(s0.rows[g], s.rows[g]), `${g} row unchanged after reset`);
  ok(!s.runaway.dis, "Runaway trim available again after reset");
  await click("AP"); s = await st(); ok(s.apOn && /AP/.test(s.ann), `AP engages after reset (ann "${s.ann}")`);
  await click("HDG"); s = await st(); ok(/heading mode/i.test(s.cap), `HDG works after reset: "${s.cap}"`);
  await click("HDG"); await click("ALT"); s = await st(); ok(/altitude hold/i.test(s.cap) && /ALT/.test(s.ann), `ALT works after reset: "${s.cap}" (ann "${s.ann}")`);
  // re-run the drill after reset
  await click("Runaway trim"); s = await st(); ok(/runaway trim/i.test(s.cap) && s.steps === 1, "drill can be re-run after reset");
  for (const t of STEPS) await click(t);
  s = await st(); ok(!s.reset.dis, "Reset demo offered again after a second drill");
  await click("Reset demo"); await click("AP"); s = await st(); ok(s.apOn, "AP engages after second reset");
  ok(!errs.length, "no page/console errors: " + errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log(bad ? `\n${bad} problem(s)` : "\nap reset: all good");
process.exit(bad ? 1 : 0);
