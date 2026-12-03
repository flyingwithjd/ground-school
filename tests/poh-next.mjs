// POH Find-it: a normal Next button advances; tabs only answer; no "tap any tab" hint.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 744, height: 1133 }, deviceScaleFactor: 2, hasTouch: true });
const p = await ctx.newPage();
await p.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch {} });
let bad = 0;
const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };

await p.goto(BASE + "#/lesson/gl1/poh", { waitUntil: "domcontentloaded", timeout: 30000 });
await p.waitForSelector(".viz.px svg", { timeout: 8000 });
const find = p.locator(".viz.px .chip", { hasText: /^Find it$/ });
ok(await find.count() > 0, "Find it mode chip is present");
await find.first().click();
await p.waitForTimeout(200);
await p.locator(".viz.px .poh-bar").waitFor({ state: "attached" });

const body = await p.evaluate(() => document.querySelector(".viz.px")?.innerText || "");
ok(!/TAP ANY TAB/i.test(body), "no 'TAP ANY TAB FOR THE NEXT ONE' copy");
ok(/FIND IT · 1 OF 10/i.test(await p.evaluate(() => [...document.querySelectorAll(".viz.px svg text")].map((t) => t.textContent).join("\n"))), "starts at FIND IT · 1 OF 10");

const nextVis = await p.evaluate(() => {
  const b = document.querySelector(".viz.px .poh-bar .btn.pri");
  if (!b) return { present: false };
  const s = getComputedStyle(b);
  return { present: true, vis: s.visibility, disabled: b.disabled, text: b.textContent.trim(), h: b.getBoundingClientRect().height };
});
ok(nextVis.present, "Next button is in the visual");
ok(nextVis.vis === "visible" && nextVis.disabled, "Next is visible but disabled before an answer");

async function tab(n) {
  const loc = p.locator(`.viz.px svg [aria-label^="Section ${n},"]`);
  await loc.first().scrollIntoViewIfNeeded();
  await loc.first().click();
  await p.waitForTimeout(80);
}
async function texts() {
  return p.evaluate(() => [...document.querySelectorAll(".viz.px svg text")].map((t) => t.textContent).join("\n"));
}
async function itemNo() {
  const t = await texts();
  const m = t.match(/FIND IT · (\d+) OF/);
  return m ? +m[1] : null;
}

// First item is VNE, section 2 (Limitations). Tap section 1 first (wrong).
await tab(1);
ok(await itemNo() === 1, "a wrong tab does not advance the item");
ok(/Not section 1/i.test(await texts()), "wrong tab shows a try-again message");
const afterWrong = await p.evaluate(() => {
  const show = document.querySelector(".viz.px .poh-bar .btn.ghost");
  const next = document.querySelector(".viz.px .poh-bar .btn.pri");
  return { show: show && getComputedStyle(show).visibility === "visible" && !show.disabled, nextVis: next && getComputedStyle(next).visibility === "visible" && !next.disabled };
});
ok(afterWrong.show, "Show me is available after a wrong tab");
ok(!afterWrong.nextVis, "Next stays disabled until the item is resolved");

// Try again with the correct tab (section 2).
await tab(2);
ok(await itemNo() === 1, "the correct tab still does not advance the item");
ok(/Yes\.|Section 2/i.test(await texts()), "correct tab shows the answer");
const afterOk = await p.evaluate(() => {
  const next = document.querySelector(".viz.px .poh-bar .btn.pri");
  const r = next.getBoundingClientRect();
  return { vis: getComputedStyle(next).visibility, disabled: next.disabled, text: next.textContent.trim(), h: r.height, y: r.y };
});
ok(afterOk.vis === "visible" && !afterOk.disabled && afterOk.text === "Next", "Next is a visible primary button after the answer");
ok(afterOk.h >= 44, "Next is a normal-size button, not tiny type");

// Tapping another tab must not skip ahead.
await tab(9);
ok(await itemNo() === 1, "tabs never advance after the answer is shown");

await p.locator(".viz.px .poh-bar .btn.pri").click();
await p.waitForTimeout(120);
ok(await itemNo() === 2, "Next advances to item 2");

// Walk the rest with Show me + Next, confirm last item offers Start over and a score.
for (let i = 2; i <= 10; i++) {
  const show = p.locator(".viz.px .poh-bar .btn.ghost");
  if (await show.isVisible()) await show.click();
  await p.waitForTimeout(60);
  const next = p.locator(".viz.px .poh-bar .btn.pri");
  const label = (await next.textContent() || "").trim();
  if (i < 10) {
    ok(label === "Next", `item ${i}: button still says Next`);
    await next.click();
    await p.waitForTimeout(60);
  } else {
    ok(label === "Start over", "last item's button says Start over");
    ok(/You found \d+ of 10 on the first try/i.test(await texts()), "last item shows a score");
    await next.click();
    await p.waitForTimeout(120);
    ok(await itemNo() === 1, "Start over returns to item 1");
  }
}

console.log(bad ? `${bad} failed` : "poh-next: all good");
await b.close();
process.exit(bad ? 1 : 0);
