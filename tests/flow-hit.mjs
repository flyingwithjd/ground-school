// A tap on a control's visible body (or its label) must register that control, not a neighbor.
// Hit rects of different controls must not overlap. The switch-row bug was STROBE sitting
// under AVIONICS after group-bbox hit targets were inflated by the labels.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

const ROUTES = [
  ["#/lesson/gl1/ground", "start"],
  ["#/lesson/gl1/runup", "runup"],
  ["#/procedures/takeoff", "takeoff"],
  ["#/procedures/climb", "climb"],
  ["#/procedures/cruise", "cruise"],
  ["#/procedures/descent", "descent"],
  ["#/procedures/preland", "preland"],
  ["#/procedures/landing", "landing"],
  ["#/procedures/goaround", "goaround"],
  ["#/procedures/afterland", "afterland"],
];
const VIEWS = [[744, 1133, "ipad"], [390, 844, "phone"], [844, 390, "landscape"]];

const ov = (a, b) => a.x + a.w > b.x + 0.05 && b.x + b.w > a.x + 0.05 && a.y + a.h > b.y + 0.05 && b.y + b.h > a.y + 0.05;

async function arm(p) {
  await p.evaluate(() => {
    window.__hit = null;
    const svg = document.querySelector("svg.sf-panel");
    if (!svg || svg.dataset.hitArm) return;
    svg.dataset.hitArm = "1";
    const mark = (e) => { const g = e.target.closest?.(".sf-c"); if (g) window.__hit = g.getAttribute("data-id"); };
    svg.addEventListener("pointerdown", mark, true);
    svg.addEventListener("click", mark, true);
  });
}

async function showMode(p, mode) {
  const chip = p.locator(`.viz.startflow .chip[data-v="${mode}"]`);
  if (await chip.count()) {
    const on = await chip.first().getAttribute("class");
    if (!/\bon\b|aria-pressed="true"|chip on/.test(on || "")) {
      await chip.first().click();
      await p.waitForTimeout(80);
    }
  }
}

function auditFn() {
  const ov = (a, b) => a.x + a.w > b.x + 0.05 && b.x + b.w > a.x + 0.05 && a.y + a.h > b.y + 0.05 && b.y + b.h > a.y + 0.05;
  const svg = document.querySelector("svg.sf-panel");
  if (!svg) return { err: "no svg" };
  const nav = document.querySelector("nav.nav");
  const navTop = nav ? nav.getBoundingClientRect().top : innerHeight;
  const reveal = (el) => {
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const r = el.getBoundingClientRect();
    if (r.bottom > navTop - 4) window.scrollBy(0, r.bottom - (navTop - 8));
    if (r.top < 8) window.scrollBy(0, r.top - 8);
    return el.getBoundingClientRect();
  };
  const at = (x, y) => document.elementFromPoint(x, y)?.closest(".sf-c")?.getAttribute("data-id") || null;
  const hits = [];
  const bodies = [];
  const labs = [];
  for (const g of svg.querySelectorAll(".sf-c")) {
    const id = g.getAttribute("data-id");
    if (!id) continue;
    for (const el of g.querySelectorAll(".sf-hit")) {
      hits.push({ id, x: +el.getAttribute("x"), y: +el.getAttribute("y"), w: +el.getAttribute("width"), h: +el.getAttribute("height") });
    }
    for (const el of g.querySelectorAll(".sf-body")) {
      const r = reveal(el);
      if (r.width < 0.5 || r.height < 0.5) continue;
      if (r.top < 4 || r.bottom > navTop - 2 || r.left < 0 || r.right > innerWidth) continue;
      bodies.push({ id, x: r.left + r.width / 2, y: r.top + r.height / 2, ev: at(r.left + r.width / 2, r.top + r.height / 2) });
    }
    for (const el of g.querySelectorAll(".sf-lab")) {
      const r = reveal(el);
      if (r.width < 0.5 || r.height < 0.5) continue;
      if (r.top < 4 || r.bottom > navTop - 2 || r.left < 0 || r.right > innerWidth) continue;
      labs.push({ id, t: (el.textContent || "").trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, ev: at(r.left + r.width / 2, r.top + r.height / 2) });
    }
  }
  const overlaps = [];
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    if (hits[i].id === hits[j].id) continue;
    const A = hits[i], B = hits[j];
    if (ov(A, B)) {
      const ox = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
      const oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
      overlaps.push(`${A.id}/${B.id} ${ox.toFixed(2)}x${oy.toFixed(2)}`);
    }
  }
  return { overlaps, bodies, labs, navTop };
}

let fail = 0, ok = 0;
const seenTap = new Set();
for (const [w, h, vname] of VIEWS) {
  for (const pn of ["r", "g"]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true });
    const p = await ctx.newPage();
    await p.addInitScript((pn) => { try { localStorage.setItem("sqs.access", "1"); localStorage.setItem("sqs.panel", pn); } catch {} }, pn);
    for (const [route, name] of ROUTES) {
      for (const mode of ["learn", "practice"]) {
        const tag = `${name} ${pn} ${mode} ${vname}`;
        await p.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 30000 });
        await p.waitForSelector(".viz.startflow svg.sf-panel", { timeout: 8000 });
        await showMode(p, mode);
        await arm(p);
        const m = await p.evaluate(auditFn);
        if (m.err) { fail++; console.log("FAIL", tag, m.err); continue; }
        if (m.overlaps.length) { fail++; console.log("FAIL", tag, "hit overlap", m.overlaps); }
        else ok++;
        const badEv = [
          ...m.bodies.filter((x) => x.ev !== x.id).map((x) => `body ${x.id} -> ${x.ev}`),
          ...m.labs.filter((x) => x.ev !== x.id).map((x) => `label ${x.id} "${x.t}" -> ${x.ev}`),
        ];
        if (badEv.length) { fail++; console.log("FAIL", tag, "elementFromPoint", badEv); }
        else ok++;
        // Real touch at each on-screen body center. Every control is tapped on a floor
        // flow (runup) and a no-floor flow (climb); other routes still get the overlap
        // and elementFromPoint checks, plus the switch-row ids that regressed.
        const tapAll = name === "runup" || name === "climb";
        const switchRow = new Set(["strb", "avn", "bus1", "bus2", "land", "taxi", "nav", "malt", "mbat", "bcn", "pump"]);
        for (const body of m.bodies) {
          if (!tapAll && !switchRow.has(body.id)) continue;
          const key = `${vname}:${pn}:${mode}:${body.id}:${tapAll ? name : "row"}`;
          if (seenTap.has(key)) continue;
          seenTap.add(key);
          await p.evaluate(({ x, y }) => {
            window.__hit = null;
            const nav = document.querySelector("nav.nav");
            const navTop = nav ? nav.getBoundingClientRect().top : innerHeight;
            const el = document.elementFromPoint(x, y);
            el?.scrollIntoView?.({ block: "center" });
            const r = el?.getBoundingClientRect?.();
            if (r && r.bottom > navTop - 4) window.scrollBy(0, r.bottom - (navTop - 8));
          }, { x: body.x, y: body.y });
          // Re-measure after scroll, then tap
          const pt = await p.evaluate((id) => {
            const nav = document.querySelector("nav.nav");
            const navTop = nav ? nav.getBoundingClientRect().top : innerHeight;
            const g = document.querySelector(`svg.sf-panel .sf-c[data-id="${id}"]`);
            const el = g?.querySelector(".sf-body");
            if (!el) return null;
            el.scrollIntoView({ block: "center", inline: "nearest" });
            let r = el.getBoundingClientRect();
            if (r.bottom > navTop - 4) window.scrollBy(0, r.bottom - (navTop - 8));
            if (r.top < 8) window.scrollBy(0, r.top - 8);
            r = el.getBoundingClientRect();
            if (r.top < 4 || r.bottom > navTop - 2 || r.left < 0 || r.right > innerWidth) return null;
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }, body.id);
          if (!pt) continue;
          await arm(p);
          await p.evaluate(() => { window.__hit = null; });
          await p.touchscreen.tap(pt.x, pt.y);
          const got = await p.evaluate(() => window.__hit);
          if (got !== body.id) {
            // Click event should still have fired; one retry with a mouse click at the same point.
            await p.evaluate(() => { window.__hit = null; });
            await p.mouse.click(pt.x, pt.y);
            const got2 = await p.evaluate(() => window.__hit);
            if (got2 !== body.id) { fail++; console.log("FAIL", tag, `tap ${body.id} registered ${got2 || got}`); }
            else ok++;
          } else ok++;
          // Practice mode advances or flashes; redraw keeps hits. Re-arm if the tree was rebuilt (it isn't on a miss/hit except render classes).
        }
      }
    }
    await ctx.close();
  }
}
console.log(`${ok} clear, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
