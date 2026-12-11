// Accident-lesson library (#/accidents, #/accidents/<id>): real NTSB final reports retold generically (no names, registrations
// or airports), each with the NTSB's probable cause quoted, where the chain could have been broken (FAA-cited), and links to
// the course pages that teach it. Lesson pages listed in a case's "at" link back here. Static page, no animation.
import { h, esc } from "../core/util.js?v=f44bd53654";
import { rich, autoTerms } from "../core/rich.js?v=f44bd53654";
import { ACCIDENTS, ACC_AT } from "../../data/accidents.js?v=f44bd53654";
import { pagesOf } from "../core/flow.js?v=f44bd53654";
import { LESSONS } from "../../data/index.js?v=f44bd53654";
const pgName = (x) => { const [l, s] = x.split("/"), pg = pagesOf(l).find((q) => q.id === s), L = LESSONS[l]; return `${L ? L.code || l.toUpperCase() : l} · ${pg ? String(pg.title || pg.label).split(" · ")[0] : s}`; };
const meta = (a) => `${a.year} · ${esc(a.state)} · ${esc(a.type)} · ${esc(a.hurt)}`;
const NOTE = `These are real accidents, taken from the NTSB's final reports and retold without names, registration numbers or airports. Each one is here so the rest of us can learn from it. Read them with respect for the people involved and their families.`;
export function accidents(host, id) {
  const p = h("div", { class: "page" }); host.append(p); window.scrollTo(0, 0);
  const i = ACCIDENTS.findIndex((a) => a.id === id);
  if (id && i < 0) { p.innerHTML = `<h2>Case not found.</h2><p><a href="#/accidents">All cases →</a></p>`; return; }
  if (!id) {
    p.innerHTML = `<section class="hero"><span class="label">Learn from real accidents · NTSB</span><h1>How good flights go wrong</h1><p>${NOTE}</p></section>
    <div class="acc-list mt">${ACCIDENTS.map((a) => `<a class="acc-row" href="#/accidents/${a.id}"><span class="label">${esc(a.pattern)}</span><span class="acc-t">${esc(a.title)}</span><span class="dim acc-m">${meta(a)}</span></a>`).join("")}</div>
    <p class="src mt2" style="white-space:normal">Source for every case: the NTSB final report named on its page (data.ntsb.gov, CAROL). Probable causes are quoted word for word; the rest is paraphrased. Lessons cite the PHAK (FAA-H-8083-25C), AFH (FAA-H-8083-3C), AIM, AWH and 14 CFR.</p>`;
    autoTerms(p); return; }
  const a = ACCIDENTS[i], prev = ACCIDENTS[i - 1], next = ACCIDENTS[i + 1];
  p.innerHTML = `<section class="hero"><span class="label">${esc(a.pattern)} · NTSB ${esc(a.ntsb)}</span><h1>${esc(a.title)}</h1><p class="dim">${meta(a)}</p></section>
  <h3 class="mt2">What happened</h3><ol class="acc-chain prose">${a.story.map((t) => `<li>${rich(t)}</li>`).join("")}</ol>
  <div class="acc-cause"><span class="label">NTSB probable cause</span><p>“${esc(a.cause)}”</p></div>
  <h3 class="mt2">Where the chain could break</h3><ul class="prose acc-breaks">${a.breaks.map((t) => `<li>${rich(t)}</li>`).join("")}</ul>
  <div class="figlinks mt2"><span class="label">Study it in the course</span>${a.at.map((x) => `<a class="figlink" href="#/lesson/${x}"><span>${esc(pgName(x))}</span><span class="dim">Open →</span></a>`).join("")}</div>
  <p class="src mt2" style="white-space:normal">${esc(a.src)}. <a href="${esc(a.url)}" target="_blank" rel="noopener">Read the NTSB final report (PDF) →</a></p>
  <p class="dim" style="font-size:15px">${NOTE}</p>
  <div class="btns mt2">${prev ? `<a class="btn ghost" href="#/accidents/${prev.id}">← Previous case</a>` : ""}<a class="btn ghost" href="#/accidents">All cases</a>${next ? `<a class="btn pri" href="#/accidents/${next.id}">Next case →</a>` : ""}</div>`;
  autoTerms(p);
}
// Lesson pages: a link to each real accident that teaches this page (null when there's none).
export function accLinks(lesson, sec) { const cs = ACC_AT[`${lesson}/${sec}`]; if (!cs) return null;
  const d = h("div", { class: "figlinks mt" }); d.innerHTML = `<span class="label">Learn from a real accident</span>` + cs.map((a) => `<a class="figlink" href="#/accidents/${a.id}"><span>${esc(a.pattern)} · ${esc(a.title)}</span><span class="dim">NTSB ${esc(a.ntsb)} →</span></a>`).join(""); return d; }
