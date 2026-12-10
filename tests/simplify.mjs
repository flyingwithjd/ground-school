// The simplified student experience: minimal Now page, no study plan or goals, all practice tools open from the start,
// Find a Lesson without stage buttons, End session away from Next (two taps), calm blind-spots page, FAA-style test Done + history.
// Usage: node tests/simplify.mjs [SHOTDIR]
import { createRequire } from "module"; import { seedProgress } from "/workspace/p1/seed.mjs";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.SBASE || "http://localhost:8765/index.html"; const shots = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
const mk = async () => { const ctx = await b.newContext({ viewport: { width: 744, height: 1133 }, hasTouch: true }); const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} }); return { ctx, pg, errs }; };
const text = (pg) => pg.evaluate(() => document.querySelector("main").innerText);
const BAN = /study plan|test date|minutes a day|min a day|daily goal|goal setting|never seen|not studied|stretch your schedule|Today.s 5|Scenario of the day/i;
// ---- new user
{ const { ctx, pg, errs } = await mk(); await pg.goto(BASE + "#/"); await pg.waitForSelector("#begin"); await pg.waitForTimeout(700);
  let t = await text(pg); ok(!BAN.test(t), "new-user home mentions none of the removed things"); ok(!(await pg.$("#due-card, #plan-card, .today-card, .sod")), "no due / plan / today cards on home");
  ok(await pg.evaluate(() => [...document.querySelectorAll("main a.btn, main button")].filter((e) => e.offsetParent).length) <= 3, "home has at most 3 buttons");
  if (shots) await pg.screenshot({ path: shots + "/home-new.png" });
  await pg.goto(BASE + "#/tools"); await pg.waitForTimeout(700); t = await text(pg);
  ok(/FAA-style/i.test(t) && /#\/ktest/.test(await pg.locator("#ktest-tile").getAttribute("href") || ""), "Tools: FAA-style test is open before the first lesson");
  ok((await pg.locator(".cell.locked, .tool-row.locked, .unlock").count()) === 0, "Tools: no locked items or unlock notes");
  ok((await pg.locator("#tools-practice a[href='#/sim']").count()) === 1, "Tools: stage checks is in Test yourself");
  ok((await pg.locator("#tools-practice a[href='#/figures']").count()) === 1, "Tools: figure practice is in Test yourself");
  ok((await pg.locator("#tools-practice a[href='#/today']").count()) === 1, "Tools: quick practice is in Test yourself");
  ok((await pg.locator("#tools-practice a[href='#/oral']").count()) === 1, "Tools: oral is in Test yourself");
  ok((await pg.locator("#tools-practice a[href='#/presolo']").count()) === 1, "Tools: pre-solo is in Test yourself");
  ok((await pg.locator("#tools-practice a[href='#/scenario']").count()) === 1, "Tools: scenario is in Test yourself");
  ok((await pg.locator("#tools-proc a[href='#/procedures']").count()) >= 1, "Tools: Procedures section links to the hub");
  ok((await pg.locator("a.tools-set[href='#/settings']").count()) === 1, "Tools: settings is a header link, not in a content group");
  ok((await pg.locator("#tools-practice a[href='#/settings'], #tools-proc a[href='#/settings'], #tools-lookup a[href='#/settings']").count()) === 0, "Tools: settings is not mixed into a content group");
  await pg.goto(BASE + "#/"); await pg.waitForSelector("#begin"); ok(await pg.locator("a[href='#/ktest']").count(), "new-user home has a quiet practice-test link");
  await pg.goto(BASE + "#/sim"); await pg.waitForTimeout(700); t = await text(pg);
  ok(/Stage 1 check/i.test(t) && !/Finish a lesson first/i.test(t) && (await pg.locator("a[href='#/check/s1/written']").count()) > 0, "#/sim is open before the first lesson");
  await pg.goto(BASE + "#/check/s1/written"); await pg.waitForTimeout(700); t = await text(pg);
  ok(/40 questions/i.test(t) && !/No questions yet|Finish a lesson first/i.test(t) && (await pg.locator("button", { hasText: /^Begin$/ }).count()) > 0, "new user can start a full Stage 1 written check");
  await pg.goto(BASE + "#/ktest"); await pg.waitForTimeout(700); ok(/60 questions/i.test(await text(pg)) && (await pg.locator("button", { hasText: /Begin the test/ }).count()) > 0, "#/ktest is open before the first lesson");
  await pg.goto(BASE + "#/course"); await pg.waitForTimeout(700); ok((await pg.locator("main a.btn").filter({ hasText: /Pre-solo/i }).count()) > 0, "Find a Lesson: Pre-solo written is available");
  ok((await pg.locator("#cf-stage").count()) === 0 && (await pg.locator(".finder .chip").count()) > 3, "Find a Lesson: subject buttons only");
  const hdrs = await pg.evaluate(() => [...document.querySelectorAll("main .list-head .label, main h2, main h3")].map((e) => e.textContent.trim()).filter((s) => /^Stage \d/.test(s)));
  ok(hdrs.length >= 4, "Find a Lesson: lessons grouped under Stage headers: " + hdrs.join(" | "));
  if (shots) await pg.screenshot({ path: shots + "/course.png" });
  await pg.goto(BASE + "#/map"); await pg.waitForTimeout(700); t = await text(pg); ok(!BAN.test(t) && !/Never seen/i.test(t), "Blind spots page for a new user shows no unseen list"); if (shots) await pg.screenshot({ path: shots + "/map-new.png" });
  await pg.goto(BASE + "#/settings"); await pg.waitForTimeout(700); ok(!BAN.test(await text(pg)), "Settings: no study time, test date or goals");
  ok(!errs.length, "no page errors (new user) " + errs.join("|")); await ctx.close(); }
// ---- with progress
{ const { ctx, pg, errs } = await mk(); await seedProgress(pg, BASE, { lessons: ["gl1"], answers: 16, miss: 3, kt: true });
  await pg.goto(BASE + "#/"); await pg.waitForSelector("#next-step"); await pg.waitForTimeout(700); let t = await text(pg);
  ok(!BAN.test(t), "home with progress mentions none of the removed things"); ok(!!(await pg.$("#ready-card")) && !!(await pg.$("#blind-card")), "home: readiness + blind spots cards");
  ok(/Practice test: 78%/.test(t), "home: last practice test shown in the readiness card: " + (t.match(/Practice test[^\n]*/) || [""])[0]);
  ok(await pg.evaluate(() => [...document.querySelectorAll("main a.btn, main button")].filter((e) => e.offsetParent).length) <= 4, "home with progress: at most 4 buttons");
  if (shots) await pg.screenshot({ path: shots + "/home-progress.png" });
  await pg.goto(BASE + "#/tools"); await pg.waitForTimeout(700); t = await text(pg); ok(/FAA-style/i.test(t) && /Figure practice/i.test(t), "Tools: tests still appear after a finished lesson");
  ok((await pg.locator("#ktest-tile").getAttribute("href")) === "#/ktest", "Tools: unlocked FAA-style tile goes to the test");
  ok((await pg.locator(".cell.locked, .tool-row.locked, .unlock").count()) === 0, "Tools: no locked items after a finished lesson");
  ok(/Last: 78%/.test(t), "Tools: last FAA-style score is on the featured card");
  // blind spots page
  await pg.goto(BASE + "#/map"); await pg.waitForTimeout(800); t = await text(pg); ok(!/Never seen/i.test(t), "Blind spots: no 'Never seen'"); ok(!!(await pg.$("#up-next")), "Blind spots: one gentle Up next card"); ok(!!(await pg.$("#blind-open")), "Blind spots: missed-questions card");
  const topics = await pg.evaluate(() => document.querySelectorAll("main .tile, main .cell").length); ok(topics < 30, "Blind spots: short page (" + topics + " tiles)");
  if (shots) await pg.screenshot({ path: shots + "/map.png" });
  // FAA test
  await pg.goto(BASE + "#/ktest"); await pg.waitForTimeout(800); t = await text(pg); ok(/78%/.test(t) && /63%/.test(t), "FAA-style test start: last score and earlier attempt shown"); if (shots) await pg.screenshot({ path: shots + "/ktest-start.png" });
  const startBtn = pg.locator("main button, main a.btn").filter({ hasText: /^(Start|Begin|Take)/ }).first(); ok((await startBtn.count()) > 0, "FAA-style test: Start button");
  if (await startBtn.count()) { await startBtn.click(); await pg.waitForTimeout(700);
    ok(await pg.locator(".qend").count() === 1, "FAA-style test: stop control present in the header");
    const g = await pg.evaluate(() => { const e = document.querySelector(".qend"), r = e.getBoundingClientRect(); return { top: r.top, right: r.right, w: innerWidth }; }); ok(g.top < 260 && g.right > g.w * 0.7, "stop control sits in the top-right corner");
    await pg.locator(".qend").click(); await pg.waitForTimeout(300); ok(/Tap again/i.test(await pg.locator(".qend").innerText()), "stop needs a second tap");
    await pg.locator(".qend").click(); await pg.waitForTimeout(900);
    const done = pg.locator("button", { hasText: /^Done$/ }); ok((await done.count()) > 0, "FAA-style test result has Done");
    if (await done.count()) { await done.first().click(); await pg.waitForTimeout(900); t = await text(pg); ok(/Your last test|Last test/i.test(t) && (await pg.locator(".qtext").count()) === 0, "Done returns to the test start screen"); } }
  // practice session: End session placement + two taps
  await pg.goto(BASE + "#/practice/gl1"); await pg.waitForTimeout(900); const st = pg.locator("button", { hasText: /^(Start|Practice ahead)$/ }); if (await st.count()) { await st.first().click(); await pg.waitForTimeout(500); }
  await pg.waitForSelector(".qtext"); await pg.locator(".choice:not([disabled])").first().click(); await pg.waitForTimeout(300); const conf = pg.locator(".conf .chip"); if (await conf.count()) await conf.first().click(); else await pg.locator("button", { hasText: "Check" }).click(); await pg.waitForTimeout(500);
  const geo = await pg.evaluate(() => { const e = document.querySelector(".qend").getBoundingClientRect(); const nx = [...document.querySelectorAll("button")].find((x) => /Next/.test(x.textContent) && x.offsetParent); const n = nx && nx.getBoundingClientRect(); return { end: [e.left, e.top, e.right, e.bottom], next: n ? [n.left, n.top, n.right, n.bottom] : null, label: document.querySelector(".qend").textContent }; });
  ok(!!geo.next && Math.abs(geo.next[1] - geo.end[1]) > 120, `End session is well away from Next (${Math.round(Math.abs(geo.next[1] - geo.end[1]))}px apart)`);
  if (shots) await pg.screenshot({ path: shots + "/session.png" });
  const w0 = await pg.evaluate(() => document.querySelector(".qend").getBoundingClientRect().width), l0 = await pg.evaluate(() => [...document.querySelectorAll(".qhead .label")].find((e) => /^Answered/.test(e.textContent.trim())).getBoundingClientRect().left);
  await pg.locator(".qend").click(); await pg.waitForTimeout(250); ok(await pg.locator(".qtext").count() === 1, "one tap on End session does not end it");
  const l1 = await pg.evaluate(() => [...document.querySelectorAll(".qhead .label")].find((e) => /^Answered/.test(e.textContent.trim())).getBoundingClientRect().left); ok(Math.abs(l1 - l0) < 1, "count label does not move when End session asks for a second tap");
  await pg.locator(".qend").click(); await pg.waitForTimeout(800); ok(await pg.locator(".qtext").count() === 0, "second tap ends the session");
  // pre-solo test Done (same-route exit)
  ok(!errs.length, "no page errors (progress) " + errs.join("|")); await ctx.close(); }
await b.close(); console.log(bad ? `${bad} problem(s)` : "simplify: all good"); process.exit(bad ? 1 : 0);
