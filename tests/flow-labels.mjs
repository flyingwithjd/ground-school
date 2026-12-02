import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const PAD = 0.6;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function measure(p) {
  return p.evaluate((PAD) => {
    const svg = document.querySelector(".viz.startflow svg.sf-panel, .viz.startflow svg");
    if (!svg) return { err: "no svg" };
    const ctm = svg.getScreenCTM();
    const toUser = (el) => {
      const r = el.getBoundingClientRect();
      const p1 = svg.createSVGPoint(); p1.x = r.left; p1.y = r.top;
      const p2 = svg.createSVGPoint(); p2.x = r.right; p2.y = r.bottom;
      const a = p1.matrixTransform(ctm.inverse()), c = p2.matrixTransform(ctm.inverse());
      return { x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y, t: (el.textContent || "").trim(),
        tag: el.tagName.toLowerCase(), cls: el.getAttribute("class") || "",
        id: el.closest(".sf-c, .sf-off")?.getAttribute("aria-label") || "" };
    };
    const hits = (A, B, pad = 0) => A.x < B.x + B.w + pad && B.x < A.x + A.w + pad && A.y < B.y + B.h + pad && B.y < A.y + A.h + pad;
    const labs = [...svg.querySelectorAll(".sf-lab, .sf-dim")].map(toUser).filter((x) => x && x.t && x.w > 0.2 && x.h > 0.2);
    const shapes = [...svg.querySelectorAll("rect.sf-body, circle.sf-body, ellipse.sf-body, ellipse")]
      .filter((el) => !el.closest("defs, marker") && !el.classList.contains("sf-hit"))
      .map(toUser);
    const labLab = [];
    for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) {
      if (hits(labs[i], labs[j], PAD)) labLab.push(labs[i].t + "/" + labs[j].t);
    }
    // Eyebrow labels must clear every visible body, including their own (they sit beside, not on, the ink)
    const eyebrow = labs.filter((l) => /^(CHECKLIST|ANNUN|PROP AREA)$/.test(l.t));
    const labShape = [];
    for (const L of eyebrow) {
      for (const S of shapes) {
        if (hits(L, S, PAD)) labShape.push(`${L.t} vs ${S.tag} ${S.w.toFixed(0)}x${S.h.toFixed(0)} @${S.x.toFixed(0)},${S.y.toFixed(0)} [${S.id||"bare"}]`);
      }
    }
    // Leader lines: the end nearer the control must sit on that control's ink.
    // Paired bodies with the tick in the gap (LAND/TAXI) need a bracket that spans them.
    const ticks = [];
    for (const grp of svg.querySelectorAll(".sf-c")) {
      const id = grp.getAttribute("aria-label") || "";
      const bodies = [...grp.querySelectorAll(".sf-body")];
      if (!bodies.length) continue;
      let x1 = Infinity, x2 = -Infinity;
      const boxes = bodies.map((el) => el.getBBox());
      for (const b of boxes) { x1 = Math.min(x1, b.x); x2 = Math.max(x2, b.x + b.width); }
      const vertical = [...grp.querySelectorAll("line.sf-tick")].filter((el) => Math.abs(+el.getAttribute("x1") - +el.getAttribute("x2")) < 0.25);
      const brackets = [...grp.querySelectorAll("line.sf-tick, line.sf-bracket")].filter((el) => Math.abs(+el.getAttribute("x1") - +el.getAttribute("x2")) > 0.25);
      for (const el of vertical) {
        const x = +el.getAttribute("x1");
        if (x < x1 - 0.25 || x > x2 + 0.25) ticks.push(`${id}: tick x=${x.toFixed(1)} outside body ${x1.toFixed(1)}–${x2.toFixed(1)}`);
        const onBody = boxes.some((b) => x >= b.x - 0.25 && x <= b.x + b.width + 0.25);
        if (!onBody && boxes.length > 1) {
          const covers = brackets.some((br) => {
            const a = Math.min(+br.getAttribute("x1"), +br.getAttribute("x2"));
            const c = Math.max(+br.getAttribute("x1"), +br.getAttribute("x2"));
            return a <= x1 + 0.5 && c >= x2 - 0.5;
          });
          if (!covers) ticks.push(`${id}: tick points at a gap and has no bracket across the pair`);
        }
      }
    }
    return { labLab, labShape, ticks, eyebrow: eyebrow.map((l) => `${l.t}[${l.x.toFixed(1)},${l.y.toFixed(1)} ${l.w.toFixed(1)}x${l.h.toFixed(1)}]`) };
  }, PAD);
}

const jobs = [
  ["#/procedures/climb", "climb"],
  ["#/lesson/gl1/ground", "start"],
  ["#/lesson/fw1/start", "bstart"],
  ["#/lesson/gl1/runup", "runup"],
  ["#/procedures/takeoff", "takeoff"],
];
let fail = 0, ok = 0;
for (const [route, name] of jobs) {
  for (const [w, h] of [[390, 844], [744, 1133], [1024, 1366]]) {
    for (const pn of ["r", "g"]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      const p = await ctx.newPage();
      await p.addInitScript((pn) => { localStorage.setItem("sqs.access", "1"); localStorage.setItem("sqs.panel", pn); }, pn);
      await p.goto(BASE + route, { waitUntil: "domcontentloaded" });
      await p.waitForSelector(".viz.startflow svg");
      await p.waitForTimeout(250);
      for (const mode of ["learn", "practice"]) {
        const chip = p.locator(`.viz.startflow .chip[data-v="${mode}"]`);
        if (await chip.count()) { await chip.first().click(); await p.waitForTimeout(150); }
        const m = await measure(p);
        const bad = [...(m.labLab||[]), ...(m.labShape||[]), ...(m.ticks||[])];
        const tag = `${name} ${pn} ${mode} ${w}`;
        if (mode === "practice") {
          const names = await p.evaluate(() => [...document.querySelectorAll(".viz.startflow .sf-lab, .viz.startflow .sf-dim")].map((el) => el.textContent.trim()));
          const has = (s) => names.includes(s);
          if (has("LAND/TAXI")) bad.push("shared LAND/TAXI label is still present");
          if (!has("LAND") || !has("TAXI")) bad.push("LAND and TAXI must each have their own label");
          if (!has("ALT") || !has("BAT") || !has("MASTER")) bad.push("Master switch should show MASTER, ALT and BAT");
          if (pn === "g") {
            if (!has("BUS 1") || !has("BUS 2") || !has("AVIONICS")) bad.push("G1000 avionics should show AVIONICS, BUS 1 and BUS 2");
          } else {
            if (has("BUS 1") || has("BUS 2")) bad.push("Round panel should not show BUS 1/BUS 2");
            if (!has("AVIONICS")) bad.push("Round panel is missing the AVIONICS master label");
          }
        }
        if (bad.length) { fail++; console.log("FAIL", tag, "lab/lab=", m.labLab, "lab/shape=", m.labShape, "ticks=", m.ticks, "extra=", bad.filter((x) => typeof x === "string" && x.includes("should") || x.includes("must") || x.includes("missing") || x.includes("present") || x.includes("not show")), m.eyebrow); }
        else ok++;
      }
      await ctx.close();
    }
  }
}
console.log(`${ok} clear, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
