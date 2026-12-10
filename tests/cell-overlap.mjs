// Usage: W=744 H=1133 node tests/cell-overlap.mjs   — on every route, finds grid/table/flex rows whose sibling cells' TEXT
// collides (a label overflowing its fixed column into the next cell) or spills past the row. Uses Range text rects, so
// element boxes that don't overlap but whose text does are caught.
import { createRequire } from "module"; const require = createRequire("/workspace/pgs-build/");
const { chromium } = require("playwright-core"); import { execSync } from "child_process";
const routes = execSync("node tests/routes.mjs", { cwd: "/workspace/pilot-ground-school" }).toString().trim().split("\n").filter((r) => r.startsWith("#/") && !process.env.ONLY || (process.env.ONLY && process.env.ONLY.split(",").some((o) => o !== "#/" && r.startsWith(o) || o === "#/" && r === "#/")));
const w = +(process.env.W || 390), hh = +(process.env.H || 844);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const ctx = await b.newContext({ viewport: { width: w, height: hh } }); const pg = await ctx.newPage();
await pg.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
const check = () => pg.evaluate((SPILL) => { const out = new Set();
  const vis = (e) => { const cs = getComputedStyle(e); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.05 && e.getClientRects().length; };
  const textRects = (cell) => { const rs = []; const wlk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT); let n;
    while ((n = wlk.nextNode())) { if (!n.nodeValue.trim()) continue; const p = n.parentElement; if (!p || p.closest("svg") && p.tagName !== "text" && !p.closest("foreignObject")) continue; if (!vis(p)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r0 of rg.getClientRects()) { let r = { left: r0.left, right: r0.right, top: r0.top, bottom: r0.bottom };
        for (let a = p; a && a !== document.body; a = a.parentElement) { const acs = getComputedStyle(a); if (acs.position === "fixed" || acs.position === "sticky") { r.overlay = true; break; }
          if (acs.overflowX !== "visible" || acs.overflowY !== "visible") { const q = a.getBoundingClientRect(); r.left = Math.max(r.left, q.left); r.right = Math.min(r.right, q.right); r.top = Math.max(r.top, q.top); r.bottom = Math.min(r.bottom, q.bottom); } }
        if (!r.overlay && r.right - r.left > 0.5 && r.bottom - r.top > 0.5) rs.push(r); } }
    // include replaced/controls like checkboxes? no — text only
    return rs; };
  const hit = (a, c) => a.left < c.right - 1.5 && c.left < a.right - 1.5 && a.top < c.bottom - 1.5 && c.top < a.bottom - 1.5;
  for (const par of document.querySelectorAll("body *")) {
    if (par.closest("svg") || !vis(par)) continue; const cs = getComputedStyle(par);
    if (!/grid|flex|table/.test(cs.display)) continue;
    const kids = [...par.children].filter((k) => vis(k) && !/^(script|style|canvas)$/i.test(k.tagName)); if (kids.length < 2) continue;
    const T = kids.map(textRects);
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const ci = kids[i].getBoundingClientRect(), cj = kids[j].getBoundingClientRect();
      if (hit(ci, cj)) continue; // overlapping cells (overlays, positioned) are out of scope
      for (const a of T[i]) for (const c of T[j]) if (hit(a, c)) { out.add(`${par.tagName.toLowerCase()}.${[...par.classList].join(".")} :: "${kids[i].textContent.trim().slice(0, 40)}" ⟂ "${kids[j].textContent.trim().slice(0, 40)}"`); }
    }
    // text spilling out of its own cell into a gap but not into another cell's text: flag only if it leaves the parent
    const pr = par.getBoundingClientRect();
    if (/hidden|clip/.test(cs.overflowX)) continue;
    if (SPILL) kids.forEach((k, i) => { for (const a of T[i]) if (a.right > pr.right + 2 || a.left < pr.left - 2) out.add(`${par.tagName.toLowerCase()}.${[...par.classList].join(".")} :: "${k.textContent.trim().slice(0, 40)}" spills out of row`); });
  }
  return [...out]; }, false);
let bad = 0;
for (const r of routes) { process.stderr.write(r + "\n"); await pg.goto("http://localhost:8765/index.html" + r); await pg.waitForTimeout(+(process.env.WAIT || 450));
  // open any <details> so collapsed content is checked too
  await pg.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true))); await pg.waitForTimeout(150);
  const ov = await check(); if (ov.length) { bad++; console.log(r + "\n  " + ov.join("\n  ")); } }
console.log(`${w}x${hh}: ${routes.length} routes, ${bad} with problems`);
await b.close();
