// Checkride oral practice by ACS task (#/oral, #/oral/<task code>, #/oral/mix). Read the examiner-style question, answer out
// loud, reveal the points a good answer covers, grade yourself. Grades are saved only on this device under sqs.oral.v1
// (never in ppg.v1). The buttons sit above the revealed points, so revealing never moves them.
import { h, esc } from "../core/util.js?v=0a30bbefb0";
import { rich, autoTerms } from "../core/rich.js?v=0a30bbefb0";
import { AREAS, TASKS, ORAL } from "../../data/oral.js?v=0a30bbefb0";
const KEY = "sqs.oral.v1";
export const oralGrades = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
const save = (g) => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch (e) {} };
const page = (host) => { const p = h("div", { class: "page" }); host.append(p); window.scrollTo(0, 0); return p; };
const areaOf = (code) => code.split(".")[1];
const GR = [[2, "Nailed it"], [1, "Partly"], [0, "Missed"]];
export function taskStats(code, g = oralGrades()) { const items = ORAL.filter((o) => o.task === code); const done = items.filter((o) => g[o.id]); return { n: items.length, done: done.length, good: done.filter((o) => g[o.id].g === 2).length }; }
export function oral(host, arg) {
  if (arg === "mix") return session(host, mix(), "Mixed set", "#/oral");
  if (arg && TASKS[arg]) return session(host, ORAL.filter((o) => o.task === arg), "Checkride oral", "#/oral");
  const p = page(host), g = oralGrades(), seen = ORAL.filter((o) => g[o.id]).length, good = ORAL.filter((o) => g[o.id] && g[o.id].g === 2).length;
  p.innerHTML = `<section class="hero"><span class="label">Checkride oral · FAA-S-ACS-6C</span><h1>Practice the oral, task by task</h1><p>On the practical test, the examiner asks about each ACS task before and during the flight, often as a scenario. Pick a task, answer each question out loud as if the examiner asked it, then show the points a good answer covers and grade yourself honestly. Your grades stay on this device.</p></section>
  <div class="oral-sum"><div><span class="label">Answered</span><b>${seen} / ${ORAL.length}</b></div><div><span class="label">Nailed</span><b>${good}</b></div><div><span class="label">Tasks</span><b>${Object.keys(TASKS).length}</b></div></div>`;
  const go = h("a", { class: "btn pri arrow", href: "#/oral/mix" }, "Mixed set of 10"), map = h("a", { class: "btn ghost arrow", href: "#/acs" }, "ACS readiness map");
  p.append(h("div", { class: "btns mt" }, go, map));
  for (const [a, name] of AREAS) { const codes = Object.keys(TASKS).filter((c) => areaOf(c) === a); if (!codes.length) continue;
    const sec = h("section", { class: "mt2" }); sec.innerHTML = `<span class="label">Area ${a} · ${esc(name)}</span>`;
    for (const c of codes) { const s = taskStats(c, g); const r = h("a", { class: "row grow oral-row", href: `#/oral/${c}` });
      r.innerHTML = `<span class="code">${esc(c.replace(/^PA\./, ""))}</span><div><div class="t">${esc(TASKS[c])}</div><div class="s">${s.n} questions · ${s.done ? `${s.done} answered, ${s.good} nailed` : "not started"}</div></div><span class="go">→</span>`; sec.append(r); }
    p.append(sec); }
  p.append(h("p", { class: "src mt2", style: "white-space:normal" }, "Questions are original, written to the knowledge and risk management elements of FAA-S-ACS-6C (Private Pilot, Airplane). The examiner's questions will differ; know the why, not the words. Review answers with your CFI."));
  autoTerms(p);
}
function mix() { const g = oralGrades(), w = (o) => (!g[o.id] ? 3 : g[o.id].g === 0 ? 4 : g[o.id].g === 1 ? 2 : 1);
  return ORAL.map((o) => ({ o, k: Math.random() * w(o) })).sort((a, b) => b.k - a.k).slice(0, 10).map((x) => x.o); }
function session(host, list, title, back) {
  const p = page(host); let i = 0; const res = [];
  const top = h("div", { class: "oral-top" }); const card = h("div", { class: "card oral-card" }); p.append(top, card);
  top.innerHTML = `<a class="btn ghost" href="${back}">← All tasks</a>`;
  function show() {
    const o = list[i]; if (!o) return done();
    card.innerHTML = `<span class="label">${esc(title)} · ${i + 1} of ${list.length}</span><p class="oral-task">${esc(o.task.replace(/^PA\./, ""))} ${esc(TASKS[o.task])}</p><h2 class="oral-q">${esc(o.q)}</h2><p class="dim oral-hint">Answer out loud first, as if to the examiner. Then check.</p>`;
    const bar = h("div", { class: "btns oral-bar" }), out = h("div", { class: "oral-out prose", "aria-live": "polite" });
    const reveal = h("button", { type: "button", class: "btn pri" }, "Show the points"); bar.append(reveal); card.append(bar, out);
    reveal.onclick = () => { bar.innerHTML = ""; GR.forEach(([v, t]) => { const b = h("button", { type: "button", class: "btn" + (v === 2 ? " pri" : " ghost") }, t); b.onclick = () => grade(o, v); bar.append(b); });
      const [l, s] = o.see.split("/");
      out.innerHTML = `<span class="label">A good answer covers</span><ul>${o.pts.map((x) => `<li>${rich(esc(x))}</li>`).join("")}</ul><p class="oral-meta"><a href="#/lesson/${l}/${s}">Review this in the course →</a></p><p class="src">${esc(o.src)} · ACS ${o.codes.map(esc).join(", ")}</p>`;
      autoTerms(out); };
    autoTerms(card);
  }
  function grade(o, v) { const g = oralGrades(); g[o.id] = { g: v, t: Date.now() }; save(g); res.push(v); i++; window.scrollTo(0, 0); show(); }
  function done() { const n = res.length, good = res.filter((v) => v === 2).length, part = res.filter((v) => v === 1).length;
    card.innerHTML = `<span class="label">${esc(title)} · done</span><h2 class="oral-q">${good} nailed, ${part} partly, ${n - good - part} missed</h2><p class="dim">Missed and partly answered questions come up more often in the mixed set. Read the linked pages, then try again tomorrow.</p>`;
    const bar = h("div", { class: "btns mt" }); const again = h("a", { class: "btn pri arrow", href: "#/oral/mix" }, "Mixed set of 10"); const back2 = h("a", { class: "btn ghost", href: back }, "All tasks");
    if (location.hash === "#/oral/mix") { again.removeAttribute("href"); again.setAttribute("role", "button"); again.tabIndex = 0; again.onclick = () => { list = mix(); i = 0; res.length = 0; show(); }; }
    bar.append(again, back2); card.append(bar); }
  show();
}
