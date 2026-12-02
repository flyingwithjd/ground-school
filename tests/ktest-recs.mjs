// studyRecs groups misses by lesson, most missed first, max 5, links to a lesson page.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.SBASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 744, height: 1133 } });
const pg = await ctx.newPage(); await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
await pg.goto(BASE + "#/ktest"); await pg.waitForTimeout(900);
ok(/60 questions/i.test(await pg.locator("main h1").innerText()), "ktest start is open with no lesson finished");
ok((await pg.locator("button", { hasText: /Begin the test/ }).count()) > 0, "Begin the test is offered to a new user");
const recs = await pg.evaluate(async () => {
  const v = document.querySelector('meta[name="build"]').content;
  const { studyRecs } = await import(`/js/views/ktest.js?v=${v}`);
  const { QUESTIONS } = await import(`/data/index.js?v=${v}`);
  const byL = {};
  for (const q of Object.values(QUESTIONS)) { if (q.type || !q.lesson || !Array.isArray(q.c)) continue; (byL[q.lesson] ||= []).push(q.id); }
  const lids = Object.keys(byL);
  const queue = [...byL[lids[0]].slice(0, 4), ...byL[lids[1]].slice(0, 2), ...byL[lids[2]].slice(0, 1), ...byL[lids[3]].slice(0, 3), ...byL[lids[4]].slice(0, 1), ...byL[lids[5]].slice(0, 1)];
  const got = Object.fromEntries(queue.map((id, i) => [id, i >= 11])); // first 11 missed (5 lessons + leftover), last few "correct"
  return studyRecs(queue, got);
});
ok(recs.recs.length <= 5 && recs.recs.length >= 4, "at most 5 recs, got " + recs.recs.length);
ok(recs.recs.every((r, i) => !i || r.n <= recs.recs[i - 1].n), "recs are most-missed first");
ok(recs.recs.every((r) => /^#\/lesson\/[\w-]+(\/[\w-]+)?$/.test(r.href)), "each rec links to a lesson page: " + recs.recs.map((r) => r.href).join(", "));
ok(recs.recs[0].n === 4, "the weakest lesson is first (" + recs.recs[0].n + " misses, " + recs.recs[0].title + ")");
ok(recs.known >= 1, "correct answers on unstudied items are counted (" + recs.known + ")");
ok(!errs.length, "no page errors " + errs.join("|"));
await b.close();
console.log(bad ? `${bad} problem(s)` : "ktest-recs: all good");
process.exit(bad ? 1 : 0);
