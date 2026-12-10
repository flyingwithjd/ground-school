// Study guide: Now keeps one Begin for new users; Blind Spots card links to #/guide; #/guide lists FAA chapters behind missed
// questions with official links; the lesson menu shows Recommended reading. Usage: node tests/study-guide.mjs
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html"; const OUT = "/workspace/shots/study-guide/";
const D = await import("../data/index.js"); const PI = (await import("../data/pageindex.js")).default;
const now = Date.now(); const items = {}, blind = {}; const miss = D.lessonItems("gl2", { deep: false }).slice(0, 8);
miss.forEach((id) => { items[id] = { ef: 2.5, reps: 0, ivl: 0, due: now - 1e3, lapses: 1, n: 1, ok: 0, last: now - 9e7, h: [{ t: now - 9e7, ok: false, c: "unsure", s: "learn", q: 1 }], rw: 0 }; blind[id] = { t: now - 9e7, last: now - 9e7, conf: null, n: 1, k: 0, kd: "2026-12-09", done: null }; });
const pgs = PI.lessons.gl2.map((x) => x[0]);
const active = { v: 1, created: now, notes: {}, sims: [], settings: { newPerSession: 12 }, blindInit: 1, reachInit: 1, items, blind, lessons: { gl2: { visited: now - 1e6, sec: 3, read: pgs, total: pgs.length } } };
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log("  FAIL", m); } else console.log("  ok", m); };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--disable-gpu", "--renderer-process-limit=1"] });
const layout = (pg, tag) => pg.evaluate((tag) => { const SEL = /menu/.test(tag) ? ".prog-menu *" : "main *"; const small = []; for (const el of document.querySelectorAll(SEL)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
  if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const cs = getComputedStyle(el); if (cs.visibility === "hidden" || el.closest("svg, canvas, [aria-hidden=true], [hidden]")) continue;
  if (parseFloat(cs.fontSize) < 11) small.push(el.textContent.trim().slice(0, 30) + " " + cs.fontSize); }
  return { over: document.documentElement.scrollWidth - innerWidth, small: small.slice(0, 4), tag }; }, tag).then((r) => { ok(r.over <= 1, `${r.tag}: no horizontal overflow (${r.over})`); ok(!r.small.length, `${r.tag}: text >= 11px ${r.small.join("|")}`); });
for (const [name, w, h] of [["iphone", 390, 844], ["ipad", 744, 1133]]) {
  console.log(name);
  let ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 600 }); let pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  await pg.addInitScript(() => localStorage.setItem("sqs.access", "1"));
  await pg.goto(BASE + "#/"); await pg.waitForTimeout(900);
  ok((await pg.locator("#begin").count()) === 1 && !(await pg.locator("#blind-card, #blind-none, .go-sg").count()), "new user: one Begin, no cards, no study guide link"); await ctx.close();
  ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 600 }); pg = await ctx.newPage(); pg.on("pageerror", (e) => errs.push(e.message));
  await pg.addInitScript((s) => { localStorage.setItem("sqs.access", "1"); if (!localStorage.getItem("ppg.v1")) localStorage.setItem("ppg.v1", JSON.stringify(s)); }, active);
  const go = async (r) => { await pg.goto(BASE + r); await pg.waitForTimeout(900); };
  await go("#/"); ok((await pg.locator("#blind-card .go-sg").count()) === 1, "Now: Blind Spots card has Study guide link"); await layout(pg, name + " Now");
  if (name === "ipad") await pg.screenshot({ path: OUT + "now-ipad.png", fullPage: true });
  await pg.locator("#blind-card .go-sg").click(); await pg.waitForTimeout(700); ok(/#\/guide$/.test(pg.url()), "link opens #/guide: " + pg.url());
  const rows = await pg.$$eval("#sg-rec .sg-row", (rs) => rs.map((r) => ({ ch: r.querySelector(".sg-ch").textContent, why: r.querySelector(".sg-why").textContent, href: (r.querySelector("a[target=_blank]") || {}).href || "" })));
  ok(rows.length >= 1 && /\d+ questions? to review · from GL2/.test(rows[0].why), "recommended rows: " + JSON.stringify(rows.slice(0, 2)));
  ok(rows.every((r) => !r.href || /^https:\/\/(www\.faa\.gov|www\.ecfr\.gov)\//.test(r.href)), "all links are official faa.gov / ecfr.gov");
  const expect = {}; miss.forEach((id) => { const m = D.QUESTIONS[id].src.match(/PHAK Ch (\d+)/); if (m) expect["PHAK Ch " + m[1]] = (expect["PHAK Ch " + m[1]] || 0) + 1; });
  const top = Object.entries(expect).sort((a, c) => c[1] - a[1])[0]; ok(!top || rows[0].ch === top[0] || rows.some((r) => r.ch === top[0]), "top missed chapter listed: " + (top && top[0]));
  ok((await pg.locator(".sg-stage").count()) === 4, "four stage reading lists"); ok((await pg.locator("#sg-s1 .sg-row").count()) >= 3, "stage 1 has reading rows");
  await layout(pg, name + " Guide"); await pg.screenshot({ path: OUT + `guide-${name}.png`, fullPage: false });
  await go("#/blindspots/quiz"); await go("#/map"); ok((await pg.locator("#bs-guide").count()) === 1, "Blind Spots page: Study guide link");
  await go("#/tools"); ok((await pg.locator('a.tool-row[href="#/guide"]').count()) === 1, "Tools: Study guide row");
  await go("#/lesson/gl2/3"); await pg.locator(".prog-trig").click(); await pg.waitForTimeout(500);
  const rr = await pg.$$eval(".prog-reading a", (a) => a.map((x) => x.textContent + "|" + x.getAttribute("href")));
  ok(rr.length >= 3 && rr.some((x) => /Full study guide/.test(x)) && rr.some((x) => /PHAK Ch/.test(x) && /faa\.gov/.test(x)), "lesson menu Recommended reading: " + JSON.stringify(rr));
  await layout(pg, name + " lesson menu"); if (name === "ipad") await pg.screenshot({ path: OUT + "lesson-reading-ipad.png" });
  ok(!errs.length, "no page errors " + errs.join("|")); await ctx.close();
}
await b.close(); console.log(fails.length ? "FAILED " + fails.length : "ALL OK"); process.exit(fails.length ? 1 : 0);
