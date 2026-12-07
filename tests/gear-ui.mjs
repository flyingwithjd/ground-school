// Landing-gear visual in a real browser (iPad size): every gear type renders without errors, the chips and the 3D stage never move
// between types, the swerve ends the right way (tricycle straightens, tailwheel ground-loops), and the labels match the selected type.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
for (const vp of [{ w: 744, h: 1133 }, { w: 390, h: 844 }]) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, hasTouch: true }); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch {} });
  await p.goto(BASE + "#/lesson/gl2/airframe", { waitUntil: "domcontentloaded", timeout: 30000 });
  await p.waitForSelector(".viz.gear3d canvas", { timeout: 20000 }); await p.locator(".viz.gear3d").scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
  const tag = `${vp.w}px`;
  const read = () => p.evaluate(() => { const r = document.querySelector(".viz.gear3d"), q = (s) => r.querySelector(s), top = (e) => e && Math.round(e.getBoundingClientRect().top + scrollY);
    const chips = [...r.querySelectorAll(".chip")].map((c) => Math.round(c.getBoundingClientRect().left)); const lab = (q(".corner.tr") || {}).textContent || "", rc = q(".corner.tr").getBoundingClientRect(), lc = q(".corner.tl").getBoundingClientRect(), gap = Math.round(rc.left - lc.right), cr = Math.round(r.getBoundingClientRect().right - rc.right), cap = r.querySelector(".caption"), tags = [...r.querySelectorAll(".t3-tag")].filter((t) => +t.style.opacity > 0).map((t) => t.textContent);
    return { gap, cr, chipTop: top(q(".chip")), stageH: Math.round(q(".stage").getBoundingClientRect().height), chips: chips.join(","), corner: lab, caption: cap ? cap.textContent : "", tags, yaw: +r.dataset.yaw, swerve: r.dataset.swerve }; });
  const chip = (t) => p.locator(".viz.gear3d .chip", { hasText: new RegExp("^" + t + "$") }).first().click();
  const base = await read(); const WANT = { Tricycle: /CESSNA 172$/i, Tailwheel: vp.w <= 600 ? /172 TAILWHEEL$/i : /172 TAILWHEEL CONVERSION/i, Retractable: /172RG/i, Floats: /FLOATS/i, Skis: /SKIS/i };
  for (const [name, re] of Object.entries(WANT)) { await chip(name); await p.waitForTimeout(600); const r = await read();
    ok(r.gap > 8 && r.cr >= 0, `${tag} ${name}: header labels do not touch each other or the edge (gap ${r.gap}px)`);
    ok(re.test(r.corner), `${tag} ${name}: header label "${r.corner}" matches the selected type`);
    ok(r.chipTop === base.chipTop && r.stageH === base.stageH && r.chips === base.chips, `${tag} ${name}: chips and 3D stage do not move (chips top ${r.chipTop}, stage ${r.stageH}px)`);
    if (name === "Tailwheel") { ok(/Tailwheel \(conventional\) gear/i.test(r.caption) && /CG behind the main wheels/i.test(r.caption), `${tag} Tailwheel: caption says tailwheel gear, CG behind the main wheels`);
      ok(/Some 172s have been converted/i.test(await p.locator('.viz.gear3d .explain').first().textContent()), `${tag} Tailwheel: text says some 172s are converted and the Cub is built that way`);
      ok(r.tags.some((t) => /^Tailwheel$/i.test(t)) && r.tags.some((t) => /^Main wheels$/i.test(t)) && !r.tags.some((t) => /Nosewheel/i.test(t)), `${tag} Tailwheel: labels are MAIN WHEELS and TAILWHEEL, no nosewheel (${r.tags.join(", ")})`); }
    if (name === "Tricycle") ok(r.tags.some((t) => /Nosewheel/i.test(t)) && /Nosewheel \(tricycle\) gear/i.test(r.caption), `${tag} Tricycle: nosewheel label and caption (${r.tags.join(", ")})`);
  }
  for (const [name, want] of [["Tricycle", "straight"], ["Tailwheel", "loop"]]) { await chip(name); await p.waitForTimeout(500);
    await p.locator(".viz.gear3d .g3-go").click(); await p.waitForFunction(() => document.querySelector(".viz.gear3d").dataset.swerve === "done", null, { timeout: 15000 });
    const r = await read(); ok(want === "straight" ? Math.abs(r.yaw) < 1 : r.yaw > 90, `${tag} ${name} swerve ends ${want === "straight" ? "straight (yaw " + r.yaw + "°)" : "in a ground loop (yaw " + r.yaw + "°)"}`);
    ok(r.chipTop === base.chipTop && r.stageH === base.stageH, `${tag} ${name}: chips and stage did not move during the swerve`);
    await p.locator(".viz.gear3d .g3-go").click(); await p.waitForTimeout(400); }
  ok(errs.length === 0, `${tag}: no page errors` + (errs.length ? " " + errs.slice(0, 2).join(" | ") : ""));
  await ctx.close();
}
await b.close(); console.log(bad ? `\n${bad} check(s) failed` : "\nall good"); process.exit(bad ? 1 : 0);
