// Tile grids must not leave an empty gray cell when the last row has a leftover item.
// Widths: 390 (1 col), 744 / 1024 / 1366 (2 col for .g2).
import { createRequire } from "module";
import { seedProgress } from "/workspace/p1/seed.mjs";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.SBASE || "http://localhost:8765/index.html";
const widths = [390, 744, 1024, 1366];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };

async function holes(pg, where) {
  return pg.evaluate((where) => {
    const out = [];
    for (const g of document.querySelectorAll(".grid")) {
      const st = getComputedStyle(g);
      const cols = st.gridTemplateColumns.split(" ").filter((x) => x && x !== "none").length;
      const kids = [...g.children];
      if (!kids.length) continue;
      const G = g.getBoundingClientRect();
      const last = kids[kids.length - 1].getBoundingClientRect();
      // A leftover last item on a multi-column grid must span to the right edge (no empty gray cell).
      if (cols > 1 && kids.length % cols !== 0) {
        if (Math.abs((last.right) - (G.right)) > 3) out.push(`${where} ${g.id || g.className}: last tile does not span the leftover row (${Math.round(last.width)} of ${Math.round(G.width)}px, ${cols} cols, ${kids.length} tiles)`);
      }
      // No child should sit in a 0-size hole; every cell background is not the grid line color in a vacant slot.
    }
    return out;
  }, where);
}

for (const W of widths) {
  const ctx = await b.newContext({ viewport: { width: W, height: 1100 }, hasTouch: W < 1100 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
  const errs = []; pg.on("pageerror", (e) => errs.push(e.message));

  await pg.goto(BASE + "#/tools"); await pg.waitForSelector("#tools-practice"); await pg.waitForTimeout(500);
  ok((await pg.locator("#ktest-tile").count()) === 1, `${W}: FAA-style test tile is on Tools when locked`);
  ok((await pg.locator("#ktest-tile").getAttribute("href")) === "#/ktest", `${W}: FAA-style tile goes to the test even before a lesson`);
  ok(!(await pg.locator("#ktest-tile").evaluate((e) => e.classList.contains("locked"))), `${W}: FAA-style tile is not locked`);
  for (const h of await holes(pg, `${W} tools locked`)) ok(false, h);
  ok((await pg.locator("#tools-lookup .cell").count()) === 5, `${W}: look-up section has 5 tiles (odd)`);

  await pg.goto(BASE + "#/"); await pg.waitForTimeout(600);
  for (const h of await holes(pg, `${W} home new`)) ok(false, h);

  await seedProgress(pg, BASE, { lessons: ["gl1"], answers: 8, miss: 2, kt: true });
  await pg.goto(BASE + "#/tools"); await pg.waitForSelector("#ktest-tile"); await pg.waitForTimeout(500);
  ok((await pg.locator("#ktest-tile").getAttribute("href")) === "#/ktest", `${W}: unlocked FAA-style tile goes to #/ktest`);
  ok((await pg.locator("#tools-practice .cell.locked").count()) === 0, `${W}: no locked practice tiles after a finished lesson`);
  for (const h of await holes(pg, `${W} tools unlocked`)) ok(false, h);

  await pg.goto(BASE + "#/"); await pg.waitForTimeout(600);
  for (const h of await holes(pg, `${W} home progress`)) ok(false, h);

  await pg.goto(BASE + "#/sim"); await pg.waitForTimeout(700);
  for (const h of await holes(pg, `${W} stage checks`)) ok(false, h);

  ok(!errs.length, `${W}: no page errors ${errs.join("|")}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} problem(s)` : "tile-grid: all good");
process.exit(bad ? 1 : 0);
