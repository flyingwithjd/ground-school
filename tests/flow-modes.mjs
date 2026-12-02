// Flow trainer has only Learn and Practice. Labels stay visible in Practice. No Recall.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.SBASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 744, height: 1133 } });
const pg = await ctx.newPage();
await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); localStorage.setItem("sqs.panel", "r"); } catch {} });
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };

async function open(hash) {
  await pg.goto(BASE + hash, { waitUntil: "networkidle", timeout: 30000 });
  await pg.waitForSelector(".viz.startflow, .viz.mnemo", { timeout: 8000 });
  await pg.waitForTimeout(300);
}

function modes() {
  return pg.evaluate(() => {
    const chips = [...document.querySelectorAll(".viz.startflow .ctrl .chip, .viz.mnemo .ctrl .chip")].map((c) => (c.getAttribute("data-v") || c.textContent.trim()));
    const labels = [...document.querySelectorAll(".sf-panel .sf-lab")].filter((t) => t.getAttribute("visibility") !== "hidden").map((t) => t.textContent);
    const body = document.querySelector(".sf-card, .mnemo")?.innerText || "";
    return { chips, labels, body, hasRecall: chips.some((x) => /recall/i.test(x)), hasLearn: chips.some((x) => /^learn$/i.test(x)), hasPractice: chips.some((x) => /^practice$/i.test(x)) };
  });
}

await open("#/procedures/climb");
let s = await modes();
ok(s.hasLearn && s.hasPractice, "Climb: Learn and Practice are present");
ok(!s.hasRecall, "Climb: no Recall chip");
ok(s.labels.includes("AIRSPEED"), "Climb Learn: AIRSPEED label is visible");
ok(!/from memory/i.test(s.body), "Climb Learn: no 'from memory' prompt");

await pg.locator(".viz.startflow .chip, .viz.startflow button").filter({ hasText: /^Practice$/ }).first().click();
await pg.waitForTimeout(300);
s = await modes();
ok(!s.hasRecall, "Climb Practice: still no Recall");
ok(s.labels.includes("AIRSPEED") || s.labels.includes("THROTTLE") || s.labels.includes("MIXTURE"), "Climb Practice: panel labels stay visible");
ok(/Tap the control for the next item/.test(s.body), "Climb Practice: clear tap prompt");
ok(!/from memory/i.test(s.body), "Climb Practice: no 'from memory' prompt");

await open("#/lesson/gl1/ground");
s = await modes();
ok(s.hasLearn && s.hasPractice && !s.hasRecall, "Engine start: Learn and Practice only");

await open("#/lesson/gl1/walk");
s = await modes();
ok(s.hasLearn && s.hasPractice && !s.hasRecall, "Walk-around: Learn and Practice only");

await open("#/lesson/gl1/handprop");
const mnemo = await pg.evaluate(() => {
  const chips = [...document.querySelectorAll(".viz.mnemo .ctrl .chip")].map((c) => (c.getAttribute("data-v") || c.textContent.trim()));
  return { chips, hasRecall: chips.some((x) => /recall/i.test(x)), hasLearn: chips.some((x) => /^learn$/i.test(x)), hasPractice: chips.some((x) => /^practice$/i.test(x)) };
});
ok(mnemo.hasLearn && mnemo.hasPractice && !mnemo.hasRecall, "Hand-prop mnemonic: Learn and Practice only");

const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
ok(!errs.length, "no page errors" + (errs.length ? ": " + errs.join("; ") : ""));
await b.close();
if (bad) { console.log("flow-modes: " + bad + " failed"); process.exit(1); }
console.log("flow-modes: all good");
