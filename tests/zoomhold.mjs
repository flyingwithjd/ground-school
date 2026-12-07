// Rotation keeps the zoom: on every visual with a View slider, the camera distance (stage[data-camd]) must be identical at every slider
// angle, with nothing selected and again after a part/step/chip is chosen. It may change only when the selection changes (eased).
// usage: node tests/zoomhold.mjs [route,route...]  (default: the 17 visuals below)  W=744 H=1133 for iPad
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const ROUTES = (process.argv[2] || "gl1/parts,gl1/c172,gl1/subs,gl1/axes,fl1,gl1/aero,gl3/forces,gl1/build,gl1/wind,gl2/primary,fl2,gl2/fuel,gl2/fuellim,gl2/elec,gl2/airframe,gl7/front,gl10/overview").split(",").map((r) => (r.startsWith("#") ? r : "#/lesson/" + r));
const W = +(process.env.W || 390), H = +(process.env.H || 844);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
await p.addInitScript(() => localStorage.setItem("sqs.access", "1")); let bad = 0;
const camd = (i) => p.evaluate((i) => { const s = document.querySelectorAll(".viz .stage.has-viewctl")[i]; return +(s.dataset.camd || s.dataset.camdist || 0); }, i);
async function sweep(i) { const out = []; for (const a of [0, -180, -135, -90, -45, 45, 90, 135, 180, 30]) {
    await p.evaluate(([i, a]) => { const inp = document.querySelectorAll(".viz .has-viewctl + .viewctl input")[i]; inp.value = a; inp.dispatchEvent(new Event("input", { bubbles: true })); }, [i, a]); await p.waitForTimeout(120); out.push(await camd(i)); }
  return out; }
for (const r of ROUTES) { await p.goto("http://localhost:8765/index.html" + r); await p.waitForSelector(".viz .stage.has-viewctl", { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
  const n = await p.evaluate(() => document.querySelectorAll(".viz .stage.has-viewctl").length); if (!n) { console.log("  ?? no View slider", r); bad++; continue; }
  for (let i = 0; i < n; i++) { await p.evaluate((i) => document.querySelectorAll(".viz .stage.has-viewctl")[i].scrollIntoView({ block: "center" }), i); await p.waitForTimeout(900);
    const a = await sweep(i), flat = Math.max(...a) - Math.min(...a) < 0.02; if (!flat) bad++; console.log(flat ? "  ok " : "  BAD", r, `#${i} no selection  d=${a[0]}`, flat ? "" : JSON.stringify(a));
    // choose something: the first chip that is not already on, inside this visual's own controls
    const viz = await p.evaluateHandle((i) => document.querySelectorAll(".viz .stage.has-viewctl")[i].closest(".viz"), i); const chip = await viz.asElement().$$(".ctrl .chip:not(.on)");
    let sel = null; for (const c of chip) { if (await c.isVisible()) { sel = c; break; } }
    if (sel) { await sel.scrollIntoViewIfNeeded(); await sel.tap(); await p.waitForTimeout(2300); const c = await sweep(i), flat2 = Math.max(...c) - Math.min(...c) < 0.02; if (!flat2) bad++;
      console.log(flat2 ? "  ok " : "  BAD", r, `#${i} selected         d=${c[0]}`, flat2 ? "" : JSON.stringify(c)); } } }
console.log(errs.length ? "page errors: " + errs.slice(0, 3).join(" | ") : "no page errors"); console.log(bad ? "zoomhold: " + bad + " problem(s)" : "zoomhold: all good"); await b.close(); process.exit(bad ? 1 : 0);
