// ACS readiness map (#/acs): for every single-engine land task in FAA-S-ACS-6C, how much the course teaches (elements cited
// on pages), how well you know the questions on those pages (readiness from your answers, as on Now), and your checkride oral
// self-grades. Read-only: it reads ppg.v1 and sqs.oral.v1 and writes nothing. Static page, no animation.
import { h, esc } from "../core/util.js?v=1eb1ae539b";
import { autoTerms } from "../core/rich.js?v=1eb1ae539b";
import { ACS_AREAS, ACS_TASKS, ACS_EL } from "../../data/acs.js?v=1eb1ae539b";
import { EP, TP } from "../../data/acspages.js?v=1eb1ae539b";
import { pageIds, pagesOf } from "../core/flow.js?v=1eb1ae539b";
import { stats } from "../core/progress.js?v=1eb1ae539b";
import { LESSONS } from "../../data/index.js?v=1eb1ae539b";
import { TASKS as ORAL_TASKS } from "../../data/oral.js?v=1eb1ae539b";
import { taskStats, oralGrades } from "./oral.js?v=1eb1ae539b";
const pct = (v) => Math.round(v * 100) + "%";
const bar = (v, cls = "") => `<span class="acs-bar ${cls}" role="img" aria-label="${pct(v)}"><i style="width:${Math.max(0, Math.min(1, v)) * 100}%"></i></span>`;
const short = (c) => c.replace(/^PA\./, "");
const pgName = (x) => { const [l, s] = x.split("/"), pg = pagesOf(l).find((q) => q.id === s), L = LESSONS[l]; return `${L ? L.code || l.toUpperCase() : l} · ${pg ? String(pg.label || pg.title).split(" · ")[0] : s}`; };
export function acs(host) {
  const p = h("div", { class: "page" }); host.append(p); window.scrollTo(0, 0);
  const g = oralGrades(), allEl = Object.keys(ACS_EL), taught = allEl.filter((k) => EP[k]).length;
  const idsOf = (task) => [...new Set((TP[task] || []).flatMap((pg) => { const [l, s] = pg.split("/"); return pageIds(l, s); }))];
  const all = stats([...new Set(Object.keys(ACS_TASKS).flatMap(idsOf))]);
  p.innerHTML = `<section class="hero"><span class="label">ACS readiness map · FAA-S-ACS-6C</span><h1>Where you stand, task by task</h1><p>Every task in the Private Pilot ACS for single-engine land airplanes, with three numbers: how many of its knowledge and risk management elements this course teaches, your readiness on the questions from those pages, and your checkride oral self-grades. It's an estimate to guide your study, not an endorsement; your CFI decides when you're ready.</p></section>
  <div class="acs-sum"><div><span class="label">Elements taught</span><b>${taught} / ${allEl.length}</b>${bar(taught / allEl.length)}</div><div><span class="label">Your readiness</span><b>${pct(all.readiness)}</b>${bar(all.readiness, "you")}<small>${all.seen} of ${all.total} questions answered</small></div><div><span class="label">Oral answered</span><b>${Object.keys(g).length}</b><small><a href="#/oral">Checkride oral →</a></small></div></div>
  <p class="dim mt" style="font-size:15px">Readiness counts each question by your latest answer: Certain and correct counts fully, Fairly sure counts half, and a guess, a miss or an unseen question counts zero. Skills (S) elements are flown with your CFI, so they're not counted here. Tap a task for its elements.</p>`;
  for (const [a, name] of Object.entries(ACS_AREAS)) { const codes = Object.keys(ACS_TASKS).filter((c) => c.split(".")[1] === a);
    const sec = h("section", { class: "mt2 acs-area" }); sec.innerHTML = `<span class="label">Area ${a} · ${esc(name)}</span>`;
    for (const c of codes) { const els = allEl.filter((k) => k.startsWith(c + ".")), tn = els.filter((k) => EP[k]).length, st = stats(idsOf(c)), os = ORAL_TASKS[c] ? taskStats(c, g) : null;
      const d = h("details", { class: "acs-task" });
      d.innerHTML = `<summary><span class="code">${esc(short(c))}</span><span class="acs-name">${esc(ACS_TASKS[c])}</span><span class="acs-ms"><span class="acs-m"><span class="acs-k">Taught</span><b>${tn}/${els.length}</b>${bar(els.length ? tn / els.length : 0)}</span><span class="acs-m"><span class="acs-k">You</span><b>${st.total ? pct(st.readiness) : "—"}</b>${bar(st.readiness, "you")}</span><span class="acs-m"><span class="acs-k">Oral</span><b>${os ? `${os.good}/${os.n}` : "—"}</b>${bar(os ? os.good / os.n : 0, "oral")}</span></span></summary>`;
      const body = h("div", { class: "acs-body" });
      body.innerHTML = `<ul class="acs-els">${els.map((k) => { const pg = EP[k] || []; return `<li class="${pg.length ? "on" : "off"}"><span class="code">${esc(k.split(".").pop())}</span><span>${esc(ACS_EL[k])}${pg.length ? ` <span class="acs-where">${pg.slice(0, 3).map((x) => `<a href="#/lesson/${x}">${esc(pgName(x))}</a>`).join(" ")}</span>` : ` <span class="acs-where dim">not taught here yet</span>`}</span></li>`; }).join("")}</ul>
        <p class="acs-foot">${st.total ? `${st.seen} of ${st.total} questions answered on these pages. ` : "No questions on these pages yet. "}${os ? `<a href="#/oral/${c}">Oral practice for this task →</a>` : ""}</p>`;
      d.append(body); sec.append(d); }
    p.append(sec); }
  p.append(h("p", { class: "src mt2", style: "white-space:normal" }, "Tasks and elements: FAA-S-ACS-6C, Private Pilot for Airplane Category Airman Certification Standards (November 2023), single-engine land; seaplane- and multiengine-only tasks are left out. Each course page lists the ACS codes it teaches."));
  autoTerms(p);
}
