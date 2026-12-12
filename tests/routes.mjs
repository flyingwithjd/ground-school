// Prints every route: top-level pages, every lesson section with its first quick check and wrap-up, every module, stage checks.
import { LESSONS } from "../data/index.js"; import { MODULES } from "../data/course.js";
const out = ["#/", "#/flight", "#/course", "#/review", "#/map", "#/tools", "#/procedures", "#/procedures/climb", "#/procedures/landing", "#/glossary", "#/settings", "#/about", "#/sim", "#/coverage", "#/presolo", "#/blindspots", "#/blindspots/quiz", "#/figures", "#/oral", "#/oral/PA.I.A", "#/oral/mix", "#/acs", "#/accidents", "#/accidents/fuel", "#/accidents/da", "#/ktest", "#/figures/20", "#/figures/32",
  ...["s1", "s2", "s3", "s4"].flatMap((s) => [`#/check/${s}`, `#/check/${s}/written`])];
for (const id of Object.keys(LESSONS)) { out.push("#/lesson/" + id);
  try { const m = await import(`../data/text/${id}.js`); const t = m.default || m; let n = (t.sections || []).length; try { n += ((await import(`../data/text/x/${id}.js`)).default.sections || []).length; } catch {}
    for (let i = 0; i < n; i++) out.push(`#/lesson/${id}/${i}`); if (n >= 3) out.push(`#/lesson/${id}/check1`); out.push(`#/lesson/${id}/wrap`); } catch {} }
for (const m of MODULES || []) out.push("#/module/" + m.id);
console.log(out.join("\n"));
