// FAA-style simulated knowledge test (#/ktest): 60 questions, 2 hours, 70% to pass, like the FAA Private Pilot Airplane (PAR)
// test, alongside the 80% stage checks. The question mix comes from the ACS areas: each multiple-choice question belongs to the
// areas of operation whose tasks its page teaches (data/acspages.js), and each area gets a share of the 60 from our estimate of
// the real test's emphasis (W below; JD approved weighting toward Area I, Dec 2026). About 11 FAA figure questions per test.
// Only pages you have read are asked (as in every check). Static page, no animation.
import { h, esc, shuffle } from "../core/util.js?v=9ad0442ecc";
import { S, save } from "../core/store.js?v=9ad0442ecc";
import { QUESTIONS } from "../../data/index.js?v=9ad0442ecc";
import { ACS_AREAS } from "../../data/acs.js?v=9ad0442ecc";
import { TP } from "../../data/acspages.js?v=9ad0442ecc";
import { reachedSet, isReached } from "../core/progress.js?v=9ad0442ecc";
import { session } from "./quiz.js?v=9ad0442ecc";
import { autoTerms } from "../core/rich.js?v=9ad0442ecc";
export const KT = { n: 60, minutes: 120, pass: 0.7, title: "FAA-style knowledge test" };
// Target questions per area out of 60: our estimate, not an FAA number. The written test leans heavily on Area I (regulations,
// weather, airspace, performance and W&B, aeromedical, ADM) and navigation, and much less on flight maneuvers. Page -> its areas.
const W = { I: 27, II: 4, III: 4, IV: 3, V: 1, VI: 8, VII: 3, VIII: 3, IX: 4, XI: 2, XII: 1 };
const PA = {}; for (const [t, pgs] of Object.entries(TP)) for (const pg of pgs) (PA[pg] ||= new Set()).add(t.split(".")[1]);
export function areasOf(q) { return [...(PA[`${q.lesson}/${q.sec}`] || [])]; }
// Pool per area: multiple-choice questions only (the FAA test has no ordering items), from pages already read.
export function pools(all = false) { const R = reachedSet(), P = {};
  for (const q of Object.values(QUESTIONS)) { if (q.type || !Array.isArray(q.c) || (!all && !isReached(q.id, R))) continue; for (const a of areasOf(q)) (P[a] ||= []).push(q.id); }
  return P; }
// Largest-remainder split of n over the areas that have questions, by the target weights; at least 1 each; capped at the pool size.
export function plan(P, n = KT.n) { const live = Object.keys(ACS_AREAS).filter((a) => (P[a] || []).length && W[a]);
  const cap = Object.fromEntries(live.map((a) => [a, P[a].length])), out = Object.fromEntries(live.map((a) => [a, 0]));
  const avail = Math.min(n, new Set(live.flatMap((a) => P[a])).size); let left = avail, open = live.filter((a) => out[a] < cap[a]);
  while (left > 0 && open.length) { const tw = open.reduce((s, a) => s + W[a], 0), share = open.map((a) => [a, (left * W[a]) / tw]);
    let given = 0; for (const [a, x] of share) { const k = Math.min(cap[a] - out[a], Math.floor(x)); out[a] += k; given += k; }
    if (!given) { share.sort((x, y) => (y[1] % 1) - (x[1] % 1)); for (const [a] of share) { if (given >= left) break; if (out[a] < cap[a]) { out[a]++; given++; } } }
    left -= given; open = open.filter((a) => out[a] < cap[a]); }
  for (const a of live) if (!out[a] && avail >= live.length) { const big = live.reduce((m, b) => (out[b] > out[m] ? b : m), live[0]); out[big]--; out[a]++; }
  return out; }
// Within each area about 22% of its slots go to FAA figure questions when it has them: about 11 per 60-question test.
const FIG_SHARE = 0.22;
export function draw(P, out) { const used = new Set(), byArea = {};
  for (const a of Object.keys(out).sort((x, y) => P[x].length - P[y].length)) { const free = shuffle(P[a].filter((id) => !used.has(id)));
    const figs = free.filter((id) => QUESTIONS[id].fig), nf = Math.min(figs.length, Math.round(out[a] * FIG_SHARE));
    const pick = [...figs.slice(0, nf), ...free.filter((id) => !QUESTIONS[id].fig)].slice(0, out[a]);
    if (pick.length < out[a]) pick.push(...figs.slice(nf, nf + out[a] - pick.length));
    pick.forEach((id) => { used.add(id); byArea[id] = a; }); }
  return { queue: shuffle([...used]), byArea }; }
const page = (host) => { const p = h("div", { class: "page" }); host.append(p); window.scrollTo(0, 0); return p; };
const roman = (a) => `Area ${a}`;
export function ktest(host) { const p = page(host); const P = pools(), out = plan(P), n = Object.values(out).reduce((s, k) => s + k, 0), full = pools(true);
  const minutes = n >= KT.n || !n ? KT.minutes : Math.max(10, n * 2), hist = (S().sims || []).filter((x) => x.title === KT.title).slice(-5).reverse();
  p.innerHTML = `<section class="hero"><span class="label">FAA-style knowledge test · Private Pilot Airplane</span><h1>60 questions, 2 hours, 70%</h1><p>A full-length practice of the FAA knowledge test: no hints, no feedback until the end, figures from the FAA's own testing supplement, and the FAA's 70% passing score. Take it near the end of the course. The stage checks stay at 80%, because a lesson standard should be higher than the test's minimum.</p></section>
  <div class="kt-sum"><div><span class="label">Questions</span><b>${n}</b><small>${n < KT.n ? `of ${KT.n}: only pages you have read are asked` : "drawn fresh each attempt"}</small></div><div><span class="label">Time</span><b>${minutes} min</b><small>${n && n < KT.n ? "2 minutes a question" : "same as the FAA test"}</small></div><div><span class="label">To pass</span><b>70%</b><small>${Math.ceil((n || KT.n) * KT.pass)} of ${n || KT.n} correct</small></div></div>
  <h3 class="mt2">Questions by ACS area</h3><p class="dim" style="font-size:15px">The FAA doesn't publish how many test questions come from each area. The mix below is our estimate: like the real test, it leans heavily on Preflight Preparation (regulations, weather, airspace, performance, aeromedical factors and decision making) and on navigation, and much less on flight maneuvers, which your CFI and the checkride cover. About 11 questions use the FAA test figures.</p>
  <div class="kt-areas">${Object.keys(ACS_AREAS).filter((a) => W[a] && (full[a] || []).length).map((a) => `<div class="kt-row"><span class="code">${esc(a)}</span><span class="kt-name">${esc(ACS_AREAS[a])}</span><b>${out[a] || 0}</b></div>`).join("")}</div>`;
  const b = h("button", { class: "btn pri arrow", type: "button" }, "Begin the test"); p.append(h("div", { class: "btns mt2" }, ...(n ? [b] : []), h("a", { class: "btn ghost", href: "#/sim" }, "Stage checks")));
  if (!n) p.append(h("p", { class: "dim" }, "Read a few lessons first: questions come only from pages you have read."));
  if (hist.length) p.insertAdjacentHTML("beforeend", `<div class="list-head section-gap"><span class="label">Recent attempts</span><span class="label">Score</span></div>${hist.map((x) => `<div class="row"><span class="code">${new Date(x.t).toLocaleDateString()}</span><span><div class="t">${x.ok} of ${x.n}</div></span><span class="pct">${Math.round(x.score * 100)}%</span></div>`).join("")}`);
  p.insertAdjacentHTML("beforeend", `<p class="src mt2" style="white-space:normal">Format: FAA Airman Knowledge Testing Matrix, Private Pilot Airplane (PAR): 60 questions, 2.0 hours, 70% minimum passing score. The real test has three answer choices; these questions have four. Areas: FAA-S-ACS-6C. Figures: FAA-CT-8080-2H.</p>`);
  autoTerms(p);
  b.onclick = () => { const { queue, byArea } = draw(P, out), got = {}; p.innerHTML = ""; window.scrollTo(0, 0);
    session(p, { queue, mode: "exam", title: KT.title, label: `${KT.title} · ${queue.length} questions`, minutes, passMark: KT.pass, onExit: () => (location.hash = "#/ktest"),
      onAnswer: (id, ok) => { got[id] = !!ok; },
      onFinish: (r) => { S().sims.push({ t: Date.now(), n: r.total, ok: r.correct, score: r.score, title: KT.title }); save();
        const rows = Object.keys(ACS_AREAS).map((a) => { const ids = queue.filter((id) => byArea[id] === a); if (!ids.length) return ""; const ok = ids.filter((id) => got[id]).length;
          return `<div class="kt-row${ok < ids.length ? " miss" : ""}"><span class="code">${esc(a)}</span><span class="kt-name">${esc(ACS_AREAS[a])}</span><b>${ok}/${ids.length}</b></div>`; }).join("");
        const c = h("div", { class: "card mt2 kt-result" }); c.innerHTML = `<span class="label">By ACS area</span><p class="dim" style="font-size:15px;margin:6px 0 10px">Like the ACS codes on an FAA test report, this shows where your misses were. Unanswered questions count as misses. Go over every miss with your CFI.</p><div class="kt-areas">${rows}</div>`;
        setTimeout(() => { const v = p.querySelector(".verdict"); (v || p).after ? (v ? v.after(c) : p.append(c)) : p.append(c); autoTerms(c); }, 0); } }); };
}
