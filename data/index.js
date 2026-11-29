// Gathers every lesson/module file into lookup tables used by the learning engine.
import { STAGES, MODULES } from "./course.js?v=d6cb7921f5";
import gl1 from "./lessons/gl1.js?v=d6cb7921f5"; import gl2 from "./lessons/gl2.js?v=d6cb7921f5"; import gl3 from "./lessons/gl3.js?v=d6cb7921f5"; import gl4 from "./lessons/gl4.js?v=d6cb7921f5"; import gl5 from "./lessons/gl5.js?v=d6cb7921f5"; import gl6 from "./lessons/gl6.js?v=d6cb7921f5";
import fl1 from "./lessons/fl1.js?v=d6cb7921f5"; import fl2 from "./lessons/fl2.js?v=d6cb7921f5"; import fl3 from "./lessons/fl3.js?v=d6cb7921f5"; import fl4 from "./lessons/fl4.js?v=d6cb7921f5"; import fl5 from "./lessons/fl5.js?v=d6cb7921f5"; import fl6 from "./lessons/fl6.js?v=d6cb7921f5"; import fl7 from "./lessons/fl7.js?v=d6cb7921f5"; import fl9 from "./lessons/fl9.js?v=d6cb7921f5"; import fl11 from "./lessons/fl11.js?v=d6cb7921f5"; import fl10 from "./lessons/fl10.js?v=d6cb7921f5"; import fl8 from "./lessons/fl8.js?v=d6cb7921f5";
import gl7 from "./lessons/gl7.js?v=d6cb7921f5"; import gl8 from "./lessons/gl8.js?v=d6cb7921f5"; import gl9 from "./lessons/gl9.js?v=d6cb7921f5"; import gl10 from "./lessons/gl10.js?v=d6cb7921f5"; import gl11 from "./lessons/gl11.js?v=d6cb7921f5"; import gl12 from "./lessons/gl12.js?v=d6cb7921f5";
import gl13 from "./lessons/gl13.js?v=d6cb7921f5"; import gl14 from "./lessons/gl14.js?v=d6cb7921f5"; import gl15 from "./lessons/gl15.js?v=d6cb7921f5"; import gl16 from "./lessons/gl16.js?v=d6cb7921f5"; import gl17 from "./lessons/gl17.js?v=d6cb7921f5"; import gl18 from "./lessons/gl18.js?v=d6cb7921f5"; import gl19 from "./lessons/gl19.js?v=d6cb7921f5";
// Supplements: new sections' questions for the original GL1–GL8, merged into those lessons (item ids stay stable).
import x1 from "./lessons/x/gl1.js?v=d6cb7921f5"; import x2 from "./lessons/x/gl2.js?v=d6cb7921f5"; import x3 from "./lessons/x/gl3.js?v=d6cb7921f5"; import x4 from "./lessons/x/gl4.js?v=d6cb7921f5"; import x5 from "./lessons/x/gl5.js?v=d6cb7921f5"; import x6 from "./lessons/x/gl6.js?v=d6cb7921f5"; import x7 from "./lessons/x/gl7.js?v=d6cb7921f5"; import x8 from "./lessons/x/gl8.js?v=d6cb7921f5";
// Coverage batches: extra questions that close syllabus items (see data/coverage.json).
import c1 from "./lessons/c/gl1.js?v=d6cb7921f5"; import c2 from "./lessons/c/gl2.js?v=d6cb7921f5"; import c3 from "./lessons/c/gl3.js?v=d6cb7921f5"; import c4 from "./lessons/c/gl4.js?v=d6cb7921f5"; import c5 from "./lessons/c/gl5.js?v=d6cb7921f5"; import c7 from "./lessons/c/gl7.js?v=d6cb7921f5"; import c8 from "./lessons/c/gl8.js?v=d6cb7921f5"; import c9 from "./lessons/c/gl9.js?v=d6cb7921f5"; import c10 from "./lessons/c/gl10.js?v=d6cb7921f5"; import c11 from "./lessons/c/gl11.js?v=d6cb7921f5"; import c13 from "./lessons/c/gl13.js?v=d6cb7921f5"; import c14 from "./lessons/c/gl14.js?v=d6cb7921f5"; import c15 from "./lessons/c/gl15.js?v=d6cb7921f5"; import c16 from "./lessons/c/gl16.js?v=d6cb7921f5"; import c17 from "./lessons/c/gl17.js?v=d6cb7921f5";
import airport from "./modules/airport.js?v=d6cb7921f5"; import wind from "./modules/wind.js?v=d6cb7921f5"; import radio from "./modules/radio.js?v=d6cb7921f5"; import regs from "./modules/regs.js?v=d6cb7921f5";
import emerg from "./modules/emerg.js?v=d6cb7921f5"; import adm from "./modules/adm.js?v=d6cb7921f5"; import flows from "./modules/flows.js?v=d6cb7921f5"; import mnemo from "./modules/mnemo.js?v=d6cb7921f5"; import vspeeds from "./modules/vspeeds.js?v=d6cb7921f5";
// Questions written from the retired oral items, and the page (section) every question comes from.
import oralmc from "./lessons/oralmc.js?v=d6cb7921f5"; import fill from "./lessons/fill.js?v=d6cb7921f5"; import QSEC from "./qsec.js?v=d6cb7921f5"; import RETIRED_MAP from "./retired.js?v=d6cb7921f5"; import RULES from "./lessons/rules.js?v=d6cb7921f5"; import P2 from "./lessons/p2.js?v=d6cb7921f5"; import FIGQ from "./lessons/figq.js?v=d6cb7921f5"; import P3 from "./lessons/p3.js?v=d6cb7921f5";
const SUPP = { gl1: x1, gl2: x2, gl3: x3, gl4: x4, gl5: x5, gl6: x6, gl7: x7, gl8: x8 };
for (const [id, X] of Object.entries(SUPP)) { const L = { gl1, gl2, gl3, gl4, gl5, gl6, gl7, gl8 }[id];
  if (L.__merged) continue; L.__merged = true;   // idempotent even if this module is ever evaluated twice
  L.topics = { ...(L.topics || {}), ...(X.topics || {}) }; L.questions = [...(L.questions || []), ...(X.questions || [])];
  for (const k of ["title", "short", "intro", "refs", "includes", "stage"]) if (X[k]) L[k] = X[k];
  if (X.textx) L.textx = true; }
// Merge coverage batches into their ground lessons (questions only; topics must already exist).
const COV = { gl1: [gl1, c1], gl2: [gl2, c2], gl3: [gl3, c3], gl4: [gl4, c4], gl5: [gl5, c5], gl7: [gl7, c7], gl8: [gl8, c8], gl9: [gl9, c9], gl10: [gl10, c10], gl11: [gl11, c11], gl13: [gl13, c13], gl14: [gl14, c14], gl15: [gl15, c15], gl16: [gl16, c16], gl17: [gl17, c17] };
for (const [L, C] of Object.values(COV)) { if (L.__cmerged) continue; L.__cmerged = true;
  L.questions = [...(L.questions || []), ...(C.questions || [])]; }
const ALL = [gl1, gl2, gl3, gl4, gl5, gl6, fl1, fl2, fl3, fl4, fl5, fl6, fl7, fl8, fl9, fl10, fl11, gl7, gl8, gl9, gl10, gl11, gl12, gl13, gl14, gl15, gl16, gl17, gl18, gl19, ...airport, ...wind, ...radio, ...regs, ...emerg, ...adm, ...flows, ...mnemo, ...vspeeds];
for (const L of ALL) if (oralmc[L.id] && !L.__omerged) { L.__omerged = true; L.questions = [...(L.questions || []), ...oralmc[L.id]]; }
// Step C: questions that fill thin units and pages (data/lessons/fill.js).
for (const L of ALL) if (fill[L.id] && !L.__fmerged) { L.__fmerged = true; L.questions = [...(L.questions || []), ...fill[L.id]]; }
// P1c rules batch (data/lessons/rules.js): new pages' topics and questions.
for (const L of ALL) if (RULES.questions[L.id] && !L.__pmerged) { L.__pmerged = true; L.topics = { ...(L.topics || {}), ...(RULES.topics[L.id] || {}) }; L.questions = [...(L.questions || []), ...RULES.questions[L.id]]; }
// Phase 2 batches (data/lessons/p2.js): new pages' topics and questions.
for (const L of ALL) if (P2.questions[L.id] && !L.__p2merged) { L.__p2merged = true; L.topics = { ...(L.topics || {}), ...(P2.topics[L.id] || {}) }; L.questions = [...(L.questions || []), ...P2.questions[L.id]]; }
// FAA figure practice (data/lessons/figq.js): questions on FAA-CT-8080-2H figures, each carrying `fig` (figure numbers).
for (const L of ALL) if (FIGQ.questions[L.id] && !L.__fgmerged) { L.__fgmerged = true; L.topics = { ...(L.topics || {}), ...(FIGQ.topics[L.id] || {}) }; L.questions = [...(L.questions || []), ...FIGQ.questions[L.id]]; }
// Phase 3 batches (data/lessons/p3.js): questions for the Phase 3 tools.
for (const L of ALL) if (P3.questions[L.id] && !L.__p3merged) { L.__p3merged = true; L.topics = { ...(L.topics || {}), ...(P3.topics[L.id] || {}) }; L.questions = [...(L.questions || []), ...P3.questions[L.id]]; }
// Oral (say-it-out-loud) items were retired: confidence on every answer now carries that signal. Old answers to them stay
// in saved progress, harmlessly ignored.
// Retired near-duplicates (data/retired.js) are dropped here; their ids stay reserved in the source files.
export const RETIRED = new Set(Object.keys(RETIRED_MAP));
for (const L of ALL) if (!L.__rmerged) { L.__rmerged = true; L.questions = (L.questions || []).filter((q) => !RETIRED.has(q.id)); }
export const LESSONS = {}; export const QUESTIONS = {}; export const TOPICS = {};
for (const L of ALL) {
  if (LESSONS[L.id]) console.error("duplicate lesson", L.id); LESSONS[L.id] = L;
  for (const [tid, title] of Object.entries(L.topics || {})) TOPICS[tid] = { id: tid, title, lesson: L.id };
  for (const q of L.questions || []) { if (QUESTIONS[q.id]) console.error("duplicate question id", q.id); if (!TOPICS[q.t]) console.warn("unknown topic", q.t, q.id); QUESTIONS[q.id] = { ...q, lesson: L.id, sec: q.sec || QSEC[q.id] || null }; }
}
for (const m of MODULES) for (const u of m.units) if (LESSONS[u]) LESSONS[u].module = m.id;
// A module unit belongs to the stage of the ground lesson that includes it.
for (const L of Object.values(LESSONS)) for (const u of L.includes || []) if (LESSONS[u]) { LESSONS[u].parent = L.id; LESSONS[u].stage = L.stage; }
export const SYLLABUS = STAGES.flatMap((s) => [...s.ground, ...s.flight].map((id) => ({ id, stage: s.id })));
// Recommended order interleaves ground and flight like a Part 141 syllabus: each flight lesson follows the ground it depends on.
export const ORDER = ["gl1", "fw1", "fl1", "gl2", "vs1", "gl3", "fl2", "fl3", "gl4", "ap1", "ap2", "ap3", "ap4", "ap5", "ap6", "ap7", "rc1", "wx1", "wx2", "wx3", "fl4", "fl5", "gl5", "wx4", "fl6", "gl6", "fl7",
  "gl7", "gl8", "gl9", "em1", "em2", "gl10", "gl11", "rg1", "rg2", "rg3", "gl12",
  "gl13", "gl14", "gl15", "gl16", "ad1", "ad2", "gl17", "mn1", "gl18", "gl19"];
export const item = (id) => QUESTIONS[id];
export function lessonItems(id, { deep = true } = {}) { const L = LESSONS[id]; if (!L) return [];
  let ids = (L.questions || []).map((q) => q.id);
  if (deep && L.includes) L.includes.forEach((u) => (ids = ids.concat(lessonItems(u, { deep })))); return ids; }
// A question's page as "lesson/section" (a stage-check review question points at the page in the lesson that teaches it).
export const secKey = (q) => (!q || !q.sec ? null : q.sec.includes("/") ? q.sec : q.lesson + "/" + q.sec);
