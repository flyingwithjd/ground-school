// Quiz option highlight: before the student picks, all options must look identical. On touch screens a tapped button
// (e.g. "Continue · 15 questions") leaves a sticky :hover on whatever sits under the finger, so hover styling for
// options must only apply on devices with a real pointer. Usage: node tests/opt-highlight.mjs
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html"; const OUT = "/workspace/shots/opt-highlight-fix/";
const PI = (await import("../data/pageindex.js")).default;
const now = Date.now(); const pages = (l) => PI.lessons[l].map((x) => x[0]);
const st = { v: 1, created: now, notes: {}, sims: [], settings: { newPerSession: 12 }, blindInit: 1, reachInit: 1, items: {}, blind: {},
  lessons: { gl1: { visited: now - 9e6, sec: 0, read: pages("gl1"), total: pages("gl1").length, fin: now - 9e6 } } };
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log(c ? "  ok" : "  FAIL", m); };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--disable-gpu", "--renderer-process-limit=1"] });
const look = (p) => p.evaluate(() => [...document.querySelectorAll(".choice")].map((e) => { const cs = getComputedStyle(e);
  return [e.className, cs.borderColor, cs.borderWidth, cs.borderStyle, cs.backgroundColor, cs.outlineStyle, cs.outlineColor, cs.boxShadow, cs.opacity].join("|"); }));
async function forceHover(p, idx) { const cdp = await p.context().newCDPSession(p); await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument"); const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: ".choice" });
  await cdp.send("CSS.forcePseudoState", { nodeId: nodeIds[idx], forcedPseudoClasses: ["hover"] }); await p.waitForTimeout(450); await cdp.detach(); }
async function checkAll(p, tag, shot) {
  const base = await look(p); ok(base.length === 4 && new Set(base).size === 1, `${tag}: all 4 options identical on render`);
  await forceHover(p, 2);
  const hv = await look(p); ok(new Set(hv).size === 1, `${tag}: sticky :hover on option C does not change it (${hv[2].split("|")[1]})`);
  if (shot) await p.screenshot({ path: shot });
  const act = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains("choice")); ok(!act, `${tag}: no option has focus`);
}
for (const [w, h, name] of [[744, 1133, "ipad"], [390, 844, "iphone"]]) {
  console.log(`# ${w}x${h} touch`);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript((s) => { localStorage.setItem("sqs.access", "1"); if (!localStorage.getItem("ppg.v1")) localStorage.setItem("ppg.v1", JSON.stringify(s)); }, st);
  await p.goto(BASE + "#/lesson/gl1/wrap"); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => matchMedia("(hover: none)").matches), `${name}: touch emulation reports hover: none`);
  await p.locator("main .btn.pri.arrow").first().tap(); await p.waitForTimeout(1000);
  ok(/answered 0 \/ 15/i.test(await p.locator(".qhead").innerText()), `${name}: GL1 Knowledge Check, Answered 0 / 15`);
  await checkAll(p, `${name} KC q1`, name === "ipad" ? OUT + "kc-q1-ipad.png" : OUT + "kc-q1-iphone.png");
  await p.locator(".choice").first().tap(); await p.waitForTimeout(300);
  await p.locator(".chip").first().tap(); await p.waitForTimeout(600);
  await p.locator(".verdict .btn.pri").first().tap(); await p.waitForTimeout(1000);
  await checkAll(p, `${name} KC q2 (after Next)`, name === "ipad" ? OUT + "kc-q2-ipad.png" : null);
  ok(!errs.length, `${name}: no page errors ${errs.join(" ")}`);
  await ctx.close();
}
// desktop with a mouse: hover feedback on options is kept
{ console.log("# desktop mouse");
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
  await p.addInitScript((s) => { localStorage.setItem("sqs.access", "1"); if (!localStorage.getItem("ppg.v1")) localStorage.setItem("ppg.v1", JSON.stringify(s)); }, st);
  await p.goto(BASE + "#/lesson/gl1/wrap"); await p.waitForTimeout(1200);
  await p.locator("main .btn.pri.arrow").first().click(); await p.waitForTimeout(1000);
  const under = await look(p); console.log("  note desktop: option under the mouse after clicking Start ->", under.map((x, k) => x.includes("0.38") ? "ABCD"[k] : "").join("") || "none", "(mouse stays put, so it hovers whatever is now there)");
  await p.mouse.move(2, 450); await p.waitForTimeout(450); const base = await look(p); ok(new Set(base).size === 1, "desktop: mouse moved away, all 4 options identical"); await p.locator(".choice").nth(2).hover(); await p.waitForTimeout(450);
  const hv = await look(p); ok(hv[2] !== base[2] && hv[0] === base[0], "desktop: hovering option C still highlights only C");
  await ctx.close(); }
await b.close();
console.log(fails.length ? `FAILED ${fails.length}` : "ALL OK"); process.exit(fails.length ? 1 : 0);
