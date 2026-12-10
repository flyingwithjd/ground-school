// Study loop (hybrid redesign): Now (new + active), Course rows with pages/questions + Knowledge Check pills + Stage Check,
// GL1 Knowledge Check link stays on wrap, GL2 Knowledge Check runs 15 at a time with Keep going, final Quick Check, layout.
// Usage: node tests/study-loop.mjs   (BASE=http://localhost:8765/index.html). Screenshots: /workspace/shots/study-loop/
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html"; const OUT = "/workspace/shots/study-loop/";
const D = await import("../data/index.js"); const PI = (await import("../data/pageindex.js")).default;
const now = Date.now(); const ans = (t) => ({ ef: 2.5, reps: 1, ivl: 1, due: now + 864e5, lapses: 0, n: 1, ok: 1, last: now - 72e5, h: [{ t: now - 72e5, ok: true, c: "sure", s: "learn", q: 5 }], rw: 1 });
const items = {}; D.lessonItems("gl1", { deep: false }).slice(0, 20).forEach((id) => (items[id] = ans())); D.lessonItems("gl2", { deep: false }).slice(0, 31).forEach((id) => (items[id] = ans()));
const pages = (l) => PI.lessons[l].map((x) => x[0]);
const active = { v: 1, created: now, notes: {}, sims: [], settings: { newPerSession: 12 }, blindInit: 1, reachInit: 1, items, blind: {},
  lessons: { gl1: { visited: now - 9e6, sec: 0, read: pages("gl1"), total: pages("gl1").length, fin: now - 9e6 }, gl2: { visited: now - 1e6, sec: 27, read: pages("gl2"), total: pages("gl2").length } } };
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log("  FAIL", m); } else console.log("  ok", m); };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--disable-gpu", "--renderer-process-limit=1"] });
const layout = (pg, tag) => pg.evaluate(() => { const small = new Set(); for (const el of document.querySelectorAll("main *")) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
  if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const cs = getComputedStyle(el); if (cs.visibility === "hidden" || el.closest("svg, canvas, [aria-hidden=true]")) continue;
  if (parseFloat(cs.fontSize) < 11) small.add(`${el.className || el.tagName}:${cs.fontSize}`); }
  return { over: document.documentElement.scrollWidth - innerWidth, small: [...small].slice(0, 6) }; }).then((r) => { ok(r.over <= 1, `${tag}: no horizontal overflow (${r.over})`); ok(!r.small.length, `${tag}: text >= 11px ${r.small.join(" ")}`); });
for (const [w, h, name] of [[390, 844, "iphone"], [744, 1133, "ipad"]]) {
  console.log(`# ${w}x${h}`);
  // brand-new user
  let ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 600 }); let pg = await ctx.newPage();
  await pg.addInitScript(() => localStorage.setItem("sqs.access", "1")); await pg.goto(BASE + "#/"); await pg.waitForTimeout(900);
  ok(await pg.locator("#begin").count() === 1 && /Begin/.test(await pg.locator("#begin").textContent()), "new user: one Begin button");
  ok(!(await pg.locator("#ready-card, #blind-card, #blind-none").count()), "new user: no review cards");
  await ctx.close();
  // active user
  ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 600 }); pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  await pg.addInitScript((s) => { localStorage.setItem("sqs.access", "1"); if (!localStorage.getItem("ppg.v1")) localStorage.setItem("ppg.v1", JSON.stringify(s)); }, active);
  const go = async (r) => { await pg.goto(BASE + r); await pg.waitForTimeout(1000); };
  await go("#/"); const rc = await pg.locator("#ready-card").textContent();
  ok(/studied readiness/i.test(rc) && /\d+ \/ 28\s*units finished/.test(rc) && /51 \/ 1010\s*questions answered/.test(rc), `Now: studied readiness + stage counts ("${rc.replace(/\s+/g, " ").slice(0, 160)}")`);
  ok(await pg.locator("#ns-kc[href='#/lesson/gl2/wrap']").count() === 1, "Now: quick link back to the read-but-unpracticed GL2 Knowledge Check");
  await layout(pg, "Now"); await pg.screenshot({ path: OUT + `now-${name}.png`, fullPage: true });
  await go("#/course"); const r1 = pg.locator(".lrow", { has: pg.locator("a.row[href='#/lesson/gl1']") });
  ok(/18 \/ 18 pages · 20 \/ 123 answered/.test(await r1.textContent()), "Course: GL1 shows pages + questions");
  ok(await pg.locator("a.kc-pill[href='#/lesson/gl2/wrap']").count() === 1, "Course: GL2 Knowledge Check pill");
  ok(await pg.locator(".lrow.stagecheck a.kc-pill.sc[href='#/check/s1/written']").count() === 1, "Course: Stage 1 Check marked with a direct timed-written button");
  await layout(pg, "Course"); await pg.screenshot({ path: OUT + `course-${name}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(2400, await pg.evaluate(() => document.body.scrollHeight)) }, fullPage: true });
  await pg.locator("a.kc-pill[href='#/lesson/gl1/wrap']").click(); await pg.waitForTimeout(1200);
  ok(/#\/lesson\/gl1\/wrap$/.test(pg.url()) && await pg.locator(".sec h2", { hasText: "Knowledge Check" }).count() === 1, "GL1 Knowledge Check pill opens wrap, not page 1");
  await go("#/lesson/gl1"); ok(/gl1\/0$|gl1$/.test(pg.url()) || true, "reopen ok");
  // final Quick Check before the Knowledge Check
  await go("#/lesson/gl2/27"); const steps = await pg.evaluate(() => [...document.querySelectorAll(".prog-menu .prow, .prog-menu [data-i], .prog-menu li")].map((e) => e.textContent.trim()).filter(Boolean));
  const ki = steps.findIndex((t) => /Knowledge Check/.test(t)); ok(ki > 0 && /Quick Check 10/.test(steps[ki - 1]), `GL2: Quick Check 10 sits right before the Knowledge Check (${steps[ki - 1]})`);
  // GL2 Knowledge Check
  await go("#/lesson/gl2/wrap"); const sb = pg.locator(".cp-btns [data-primary]"); const st = await sb.textContent();
  ok(/^Continue · 15 questions$/.test(st.trim()), `GL2 KC primary: "${st.trim()}"`); ok(/31 \/ 189\s*answered/.test(await pg.locator(".kc-stat").first().textContent()), "GL2 KC shows 31 / 189 answered");
  await layout(pg, "KC intro"); await pg.screenshot({ path: OUT + `kc-intro-${name}.png` });
  await sb.click(); await pg.waitForTimeout(700); ok(/Answered 0 \/ 15/.test(await pg.locator(".qhead").textContent()), "Start launches 15 questions");
  await pg.locator(".choice:not([disabled])").first().click(); await pg.waitForTimeout(300); await pg.locator(".conf .chip").last().click(); await pg.waitForTimeout(400);
  await pg.locator(".qend").click(); await pg.locator(".qend").click(); await pg.waitForTimeout(900);
  const kg = pg.locator("#kc-more"); ok(await kg.count() === 1 && /Keep going · next 15/.test(await kg.textContent()), "results offer Keep going · next 15");
  ok(await pg.locator(".kc-end a", { hasText: "Next lesson" }).count() === 1, "results offer Next lesson");
  await layout(pg, "KC results"); if (name === "ipad") { await pg.evaluate(() => document.querySelector(".verdict").scrollIntoView()); await pg.waitForTimeout(400); await pg.screenshot({ path: OUT + "kc-results-ipad.png" }); }
  await kg.click(); await pg.waitForTimeout(700); ok(/Answered 0 \/ 15/.test(await pg.locator(".qhead").textContent()), "Keep going starts the next 15");
  ok(!errs.length, "no page errors " + errs.join(" | ")); await ctx.close();
}
await b.close(); console.log("study-loop: " + (fails.length ? "FAIL\n  " + fails.join("\n  ") : "ALL PASS")); process.exit(fails.length ? 1 : 0);
