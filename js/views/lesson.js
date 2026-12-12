import { lessons as labLessons, phases } from "../core/circuit.js?v=879bf8be18";
import { h, esc, pct } from "../core/util.js?v=879bf8be18";
import { S, save, lessonState } from "../core/store.js?v=879bf8be18";
import { LESSONS, lessonItems } from "../../data/index.js?v=879bf8be18";
import { lessonStats, onlyReached, nextLesson, isKnown } from "../core/progress.js?v=879bf8be18";
import { plan, pick, pickDrill, KC_SET, wrapPool, pageIds, pageStats, pageBlind, cpState, cpMark, finish } from "../core/flow.js?v=879bf8be18";
import { get } from "../core/srs.js?v=879bf8be18";
import { rich, autoTerms } from "../core/rich.js?v=879bf8be18";
import { mountViz, destroyAll } from "../viz/index.js?v=879bf8be18";
import { practiceSet, allLabel, session } from "./quiz.js?v=879bf8be18";
import { mergeSections } from "./merge-sections.js?v=879bf8be18";
import { PAGE_ORDER } from "../../data/order.js?v=879bf8be18";
import { progressMenu, readingHtml } from "./progmenu.js?v=879bf8be18";
import { lessonReading } from "../core/reading.js?v=879bf8be18";
import { figLinks } from "./figview.js?v=879bf8be18";
import { accLinks } from "./accidents.js?v=879bf8be18";
export { mergeSections };
const KIND = { ground: "Ground lesson", flight: "Flight lesson briefing", module: "Module unit" };
// Lesson text is code-split: question banks load up front (the review engine needs them); prose loads when the lesson opens.
// Supplement sections (data/text/x/<id>.js) slot in after the section named by `at` ("^" = first), else at the end.
export function loadLesson(id) { const L0 = LESSONS[id]; if (!L0) return Promise.reject(new Error("Lesson not found."));
  return Promise.all([import(`../../data/text/${id}.js?v=879bf8be18`), L0.textx ? import(`../../data/text/x/${id}.js?v=879bf8be18`) : null])
    .then(([m, x]) => ({ ...L0, ...m.default, sections: mergeSections(m.default.sections || [], x ? x.default.sections || [] : [], PAGE_ORDER[id]) })); }
// One page of lesson prose with its visuals, Know/Do/Risk card and ACS codes (also used by the Review blind spots lesson).
export function renderPage(sec, S0, terms = autoTerms, lesson = null) {
  sec.innerHTML = `<span class="label">${esc(S0.label)}</span><h2>${esc(S0.title)}</h2>`;
  const pr = h("div", { class: "prose mt" }); pr.innerHTML = rich(S0.body); sec.append(pr);
  // Visuals sit right after the short explanation (first paragraph) at full width; the rest of the prose continues below.
  let anchor = null; (S0.viz ? [].concat(S0.viz) : []).forEach((v) => { const vh = h("div");
    if (anchor) anchor.after(vh);
    else if (v.before) pr.before(vh);   // the visual leads the page (GL1 page 1: the 3D airplane is on the first screen)
    else { const at = v.after === "end" ? null : v.after ? pr.querySelector(v.after) : pr.firstElementChild;
      if (at && at.parentNode === pr && at.nextElementSibling) { const rest = h("div", { class: "prose" }); while (at.nextSibling) rest.append(at.nextSibling); pr.after(vh, rest); } else pr.after(vh); }
    anchor = vh; mountViz(vh, v); });
  if (S0.body2) { const p2 = h("div", { class: "prose mt" }); p2.innerHTML = rich(S0.body2); sec.append(p2); }
  if (S0.kdr) { const k = h("div", { class: "kdr" }); k.innerHTML = [["Know it", S0.kdr.k], ["Do it", S0.kdr.d], ["Manage the risk", S0.kdr.r]].map(([t, x]) => `<div><span class="label">${t}</span><p>${rich(x || "")}</p></div>`).join(""); sec.append(k); if (S0.kdr.codes) sec.append(h("p", { class: "src", style: "margin-top:10px;white-space:normal" }, "ACS " + [].concat(S0.kdr.codes).join(", "))); }
  terms(sec);
  const phase = labLessons.indexOf(lesson + "/" + S0.id);
  if (phase >= 0) sec.append(h("a", { class: "flight-link", href: "#/flight/" + phase }, "Flight Lab · " + phases[phase] + " decision →"));
  const fl = lesson && figLinks(lesson, S0.id); if (fl) sec.append(fl); const al = lesson && accLinks(lesson, S0.id); if (al) sec.append(al); }
export function lessonView(host, id, secIdx) {
  const L0 = LESSONS[id]; const p = h("div", { class: "page" }); host.append(p);
  if (!L0) { p.innerHTML = `<h2>Lesson not found.</h2>`; return; }
  let api = { destroy() {} }; let dead = false;
  loadLesson(id).then((T) => { if (dead) return; api = build(p, T, id, secIdx); })
    .catch((e) => { p.innerHTML = `<h2>Could not load this lesson.</h2><p class="dim mt">${esc(e.message)}</p>`; });
  return { destroy() { dead = true; api.destroy(); } };
}
// Old links and saved places: a number is a page index (one past the pages = briefing card if any, else the end of the
// lesson); a string is a page id or a step key (check1, check2, brief, wrap).
function resolve(steps, sections, hasPrep, v) { const at = (key) => steps.findIndex((s) => s.key === key);
  if (typeof v === "number") return v < sections.length ? at(String(v)) : hasPrep && v === sections.length ? at("brief") : at("wrap");
  if (typeof v === "string") { const k = sections.findIndex((s) => s.id === v); if (k >= 0) return at(String(k)); if (v === "check" || v === "checkyourself") return at("wrap"); const i = at(v); return i >= 0 ? i : null; }
  return null; }
function build(p, L, id, secIdx) {
  const ls = lessonState(id); ls.visited = Date.now(); ls.total = L.sections.length;
  const sections = L.sections.slice(); const hasPrep = !!L.prep; const steps = plan(id, sections, hasPrep);
  let cur = resolve(steps, sections, hasPrep, secIdx);
  if (cur == null || cur < 0) { const a = ls.at != null ? resolve(steps, sections, hasPrep, ls.at) : null; cur = a != null && a >= 0 ? a : resolve(steps, sections, hasPrep, ls.sec || 0);
    if (cur == null || cur < 0) cur = 0; }
  const nItems = lessonItems(id).length;
  const top = h("section", { class: "hero", style: "margin-bottom:0" });
  const tagLine = `${L.code} · Stage ${L.stage || 1} · ${KIND[L.kind] || ""}`;
  top.innerHTML = `<span class="label">${esc(tagLine)}</span><h1>${esc(L.title)}</h1>${L.intro ? `<p>${rich(L.intro)}</p>` : ""}`;
  // item count, readiness and the FAA references live in the "Pages and readiness" drawer, so the first screen reaches the page
  // the V-speeds lesson defines these terms in place, so it skips the dotted underlines
  const terms = id === "vs1" ? () => {} : autoTerms;
  terms(top.querySelector("p")); p.append(top);
  // Included units: a collapsed list on the first page and the wrap-up only, so it never pushes every page's content down.
  let inc = null; if (L.includes) { inc = h("details", { class: "mt units-inc" }); inc.innerHTML = `<summary class="list-head mt2"><span class="label">This lesson includes ${L.includes.length} units ▾</span><span class="label">Readiness</span></summary>${L.includes.map((u) => { const U = LESSONS[u]; const s = lessonStats(u); return `<a class="row" href="#/lesson/${u}"><span class="code">${U.code}</span><span><div class="t">${esc(U.title)}</div><div class="s">${esc(U.short || "")}</div></span><span><div class="meter"><i style="width:${Math.round(s.readiness * 100)}%"></i></div></span></a>`; }).join("")}`; p.append(inc); }
  // One progress header: thin bar, "12 / 28 | page title", and a list of every page, quick check and the wrap-up (with the readiness and references).
  const prog = progressMenu({ label: "Lesson", listLabel: "All pages", onGo: (i) => go(i) }); p.append(prog.el);
  const body = h("div"); p.append(body);
  const stepDone = (s) => s.kind === "sec" ? ls.read.includes(sections[s.si].id) : s.kind === "cp" ? !!cpState(id, s.key) : s.kind === "wrap" ? !!ls.fin : false;
  function mark() { const nPages = sections.length; const s0 = steps[cur]; const nRead = sections.filter((x) => ls.read.includes(x.id)).length;
    const pos = s0.kind === "sec" ? s0.si + 1 : s0.kind === "cp" ? s0.to + 1 : nPages;   // checks sit after their last page; the briefing card and wrap-up come after the last
    const title = s0.kind === "sec" ? sections[s0.si].title || sections[s0.si].label : s0.label;
    const rows = steps.map((s, i) => { const on = i === cur;
      if (s.kind === "sec") { const S0 = sections[s.si]; const n = pageIds(id, S0.id).length; const read = ls.read.includes(S0.id); const bl = pageBlind(id, S0.id);
        return { i, on, cls: read && !on ? "done" : "", ic: read && !on ? "✓" : String(s.si + 1).padStart(2, "0"), t: S0.title || S0.label, tag: bl ? "Blind spot" : "", st: on ? "Now" : n && read ? pct(pageStats(id, S0.id).readiness) : "" }; }
      const c = s.kind === "cp" ? cpState(id, s.key) : null; const done = (s.kind === "cp" && !!c) || (s.kind === "wrap" && !!ls.fin);
      const st = s.kind === "cp" ? (c ? (c.skip ? "Skipped" : `${c.ok} of ${c.n} right`) : `${s.size} questions`) : s.kind === "wrap" ? kcLine() : "";
      return { i, on, cls: "chk" + (done && !on ? " done" : ""), ic: done && !on ? "✓" : "•", t: s.label, st: on ? "Now" : st }; });
    prog.update({ lab: `${pos} / ${nPages}`, width: String(nPages).length * 2 + 3, pct: pos / nPages, title, spoken: `Page ${pos} of ${nPages}`, rows, sum: `${nRead} of ${nPages} read`,
      foot: `<span class="pct" id="lready">${nItems} items · readiness ${pct(lessonStats(id).readiness)}</span>${readingHtml(lessonReading(id))}` }); }
  const legacy = (s) => s.kind === "sec" ? s.si : s.kind === "cp" ? s.to : sections.length;
  function go(i, scroll = true) { cur = i; ls.sec = legacy(steps[i]); ls.at = steps[i].key; save(); history.replaceState(null, "", `#/lesson/${id}/${steps[i].key}`); render(); if (scroll) toTop(); }
  // a new section always opens at the very top: an instant jump (a smooth scroll from the bottom of a long section can be
  // cut short on iOS when the new visuals resize the page, leaving it near the bottom), repeated once the visuals have laid out
  function toTop() { const up = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" }); up(); requestAnimationFrame(() => { up(); setTimeout(up, 120); }); }
  let sess = null;
  const backTo = () => (location.hash = L.module ? "#/module/" + L.module : "#/course");
  function render() { body.innerHTML = ""; sess && sess.destroy && sess.destroy(); sess = null; destroyAll();
    const s = steps[cur]; const sec = h("section", { class: "sec" }); body.append(sec);
    if (s.kind === "sec") { const S0 = sections[s.si]; if (!ls.read.includes(S0.id)) { ls.read.push(S0.id); save(); } renderPage(sec, S0, terms, id); sec.classList.toggle("lead", !!(S0.viz && [].concat(S0.viz)[0].before)); }
    else if (s.kind === "prep") { briefing(sec); terms(sec); }
    else if (s.kind === "cp") checkpoint(sec, s);
    else wrapUp(sec);
    mark(); top.classList.toggle("compact", cur > 0); if (inc) inc.hidden = !(cur === 0 || s.kind === "wrap");
    // Pager: two equal cells, a mono PREVIOUS / NEXT label over a title that wraps to 2 lines, so long titles never collide.
    const nav = h("nav", { class: "secnav", "aria-label": "Lesson sections" });
    const cell = (cls, label, title) => { const b = h("button", { class: "pg " + cls, type: "button" }); b.append(h("span", { class: "pg-l" }, label), h("span", { class: "pg-t" }, title)); if (title) b.title = title; return b; };
    const prev = cur > 0 ? cell("prev", "← Previous", steps[cur - 1].label) : h("span", { class: "pg-gap", "aria-hidden": "true" }); if (cur > 0) prev.onclick = () => go(cur - 1);
    const last = cur >= steps.length - 1;
    const nx = cell("next", last ? "Done →" : "Next →", last ? "Back to course" : steps[cur + 1].label); nx.onclick = () => (!last ? go(cur + 1) : backTo());
    if (!body.querySelector(".quiz")) body.append(nav), nav.append(prev, nx);
  }
  // Hide the pager while questions are on screen; the session's own buttons lead on.
  // Once a quiz session starts, the step's own eyebrow and big heading ("Knowledge Check · GL2" / "Knowledge Check", "Quick check N · pages" /
  // "Quick check") go too: the progress header above already says it, so the question moves up and nothing is repeated.
  const startSession = (sec) => { sec.querySelectorAll(".cp-intro").forEach((n) => n.remove()); [...sec.children].forEach((n) => { if (n.matches("h2, span.label")) n.remove(); }); body.querySelectorAll(".secnav").forEach((n) => n.remove()); const box = h("div", { class: "quiz-in-lesson" }); sec.append(box); return box; };
  const skipBtn = (onclick) => h("button", { class: "btn ghost skip-now", type: "button", onclick }, "Skip for now");
  // A quick check after every 2-3 pages: 2-6 questions (flow.js budget) from only those pages, never a gate.
  function checkpoint(sec, s) { const pool = s.pages.flatMap((sid) => pageIds(id, sid)); const ids = pick(pool, s.size); const unread = s.pages.filter((sid) => !ls.read.includes(sid));
    const titles = s.pages.map((sid) => sections.find((x) => x.id === sid)).map((x) => x.title || x.label);
    const st = cpState(id, s.key); const range = s.from === s.to ? `page ${s.from + 1}` : `pages ${s.from + 1}–${s.to + 1}`;
    sec.innerHTML = `<span class="label">Quick Check ${s.n} · ${range}</span><h2>Quick Check</h2>`;
    const intro = h("div", { class: "cp-intro" }); sec.append(intro);
    const msg = ids.length ? `${ids.length} question${ids.length > 1 ? "s" : ""} on ${esc(titles.join(", "))}. After each answer, tap how sure you are.${st && st.done ? ` Last time: ${st.ok} of ${st.n} right.` : ""}`
      : unread.length ? `Read ${unread.length > 1 ? "these pages" : "this page"} first: only pages you've opened are asked.` : "You answered these a moment ago. They'll come back later. Carry on reading.";
    intro.innerHTML = `<p class="dim mt cp-msg">${msg}</p>`;
    const startB = h("button", { class: "btn pri arrow", type: "button", "data-primary": "" }, "Start");
    startB.onclick = () => { const box = startSession(sec);
      sess = session(box, { queue: ids, mode: "learn", title: `${L.code} · Quick Check ${s.n}`, label: `${L.code} · Quick Check ${s.n}`, inLesson: true, doneLabel: "Quick Check done", onExit: () => go(cur + 1),
        endButtons: ({ correct, total }) => { if (total) cpMark(id, s.key, { done: 1, ok: correct, n: total }); mark(); const nx = steps[cur + 1]; const b = h("div", { class: "btns mt2 next-btns" });
          const c = h("button", { class: "btn pri arrow", type: "button", "data-primary": "" }, `Continue · ${nx.label}`); c.onclick = () => go(cur + 1); b.append(c); return b; } }); };
    const bt = h("div", { class: "btns mt cp-btns" }); if (ids.length) bt.append(startB); bt.append(skipBtn(() => { if (ids.length) cpMark(id, s.key, { skip: 1 }); go(cur + 1); })); intro.append(bt); }
  // Lesson finished card: readiness, the weakest pages read so far, and where to go next.
  function finishedCard() { const st = lessonStats(id); const nl = nextLesson(); const N = nl && nl !== id ? LESSONS[nl] : null;
    const weak = sections.map((S0, si) => ({ S0, si, n: pageIds(id, S0.id).length, st: pageStats(id, S0.id) })).filter((x) => x.n && ls.read.includes(x.S0.id) && x.st.readiness < 0.75).sort((a, b) => a.st.readiness - b.st.readiness).slice(0, 3);
    const el = h("div", { class: "card finished mt2" }); el.innerHTML = `<span class="label">Lesson finished</span><div class="num mt">${pct(st.readiness)}<small>readiness</small></div>${meter(st.readiness)}
      <p class="dim mt" style="font-size:16px">A lesson counts as finished once you have been through the pages. Readiness grows as you answer correctly and with confidence over several reviews; the questions come back on their own.</p>
      ${weak.length ? `<span class="label mt2" style="display:block">Weakest pages</span><div class="plist">${weak.map((w) => `<button type="button" class="prow" data-si="${w.si}"><span class="n">${String(w.si + 1).padStart(2, "0")}</span><span class="t">${esc(w.S0.title || w.S0.label)}</span><span class="r"><span class="meter"><i style="width:${Math.round(w.st.readiness * 100)}%"></i></span><span class="pr">${pct(w.st.readiness)}</span></span></button>`).join("")}</div>` : ""}`;
    el.querySelectorAll("[data-si]").forEach((b) => (b.onclick = () => go(steps.findIndex((s) => s.kind === "sec" && s.si === +b.dataset.si))));
    const b = h("div", { class: "btns mt2 next-btns" }); if (N) b.append(h("a", { class: "btn pri arrow", href: `#/lesson/${N.id}` }, `Next · ${N.code} ${N.title}`));
    const radioFlight = id==="rc1"?"sqf-pattern-first":/airspace/i.test(L.title)?"municipal-arrival":/airport operations|runway incursion/i.test(L.title)?"sqr-holdshort-hs1":/traffic pattern/i.test(L.title)?"sqf-inbound":null;
    if (radioFlight) b.append(h("a",{class:"btn",href:"./radio/?flight="+radioFlight},"Practice on the radio"));
    const bk = h("button", { class: "btn" + (N ? " ghost" : " pri"), type: "button" }, "Back to course"); bk.onclick = backTo; b.append(bk); el.append(b); return el; }
  const meter = (x) => `<div class="meter big mt"><i style="width:${Math.round(x * 100)}%"></i></div>`;
  // Knowledge Check: a continuous drill over the whole lesson, 15 at a time, unanswered first, then missed and unsure, with no
  // cooldown. "Keep going" launches the next 15 straight from the results; nothing here is a gate.
  const kcAll = () => wrapPool(id, sections, !L.includes);
  function kcCounts() { const all = kcAll(); let answered = 0, known = 0; for (const q of all) { const it = get(q); if (it && it.n) answered++; if (isKnown(q)) known++; } return { all, total: all.length, answered, known, reached: onlyReached(all).length }; }
  function kcLine() { const c = kcCounts(); return `${c.answered} / ${c.total} answered`; }
  function wrapUp(sec) { const c = kcCounts(); const seen = new Set(); const ids = pickDrill(c.all, KC_SET);
    sec.innerHTML = `<span class="label">Knowledge Check · ${esc(L.code)}</span><h2>Knowledge Check</h2>`;
    const intro = h("div", { class: "cp-intro" }); sec.append(intro);
    const stat = `<p class="kc-stat mt"><b>${c.answered} / ${c.total}</b> answered<span class="kc-dot">·</span><b>${c.known}</b> known for sure<span class="kc-dot">·</span>readiness <b>${pct(lessonStats(id).readiness)}</b></p>`;
    const msg = !c.reached ? "Open the pages of this lesson first; their questions show up here." : `Work through unanswered and weak questions ${KC_SET} at a time, and keep going as long as you like. Moving on never requires 100%.${c.reached < c.total ? ` ${c.reached} of ${c.total} are open now: only pages you've read are asked.` : ""}`;
    intro.innerHTML = `${stat}<p class="dim mt cp-msg" style="max-width:48rem">${msg}</p>`;
    const bt = h("div", { class: "btns mt cp-btns" });
    const done = () => { finish(id); mark(); };
    if (ids.length) { const sb = h("button", { class: "btn pri arrow", type: "button", "data-primary": "" }, `${c.answered ? "Continue" : "Start"} · ${ids.length} question${ids.length > 1 ? "s" : ""}`); bt.append(sb);
      sb.onclick = () => { const box = startSession(sec); runKC(box, ids); }; }
    if (c.reached) { const allB = h("button", { class: "btn", type: "button" }, allLabel(id, c.reached)); allB.onclick = () => { const box = startSession(sec); sess = practiceSet(box, { ids: c.all, key: id, all: true, title: L.code, label: L.code, onExit: backTo, inLesson: true }); }; bt.append(allB); }
    bt.append(skipBtn(() => { done(); intro.innerHTML = ""; intro.append(finishedCard()); }));
    intro.append(bt); if (ls.fin) intro.append(finishedCard());
    function runKC(box, q) { q.forEach((x) => seen.add(x)); box.innerHTML = "";
      sess = session(box, { queue: q, mode: "learn", title: `${L.code} · Knowledge Check`, label: `${L.code} · Knowledge Check`, inLesson: true, doneLabel: "Knowledge Check set done", onExit: backTo,
        endButtons: () => { done(); const nx = pickDrill(kcAll(), KC_SET, seen); const k = kcCounts(); const w = h("div", { class: "kc-end" });
          w.insertAdjacentHTML("beforeend", `<p class="kc-stat mt"><b>${k.answered} / ${k.total}</b> answered<span class="kc-dot">·</span><b>${k.known}</b> known for sure</p>`);
          const b = h("div", { class: "btns mt2 next-btns" });
          if (nx.length) { const kg = h("button", { class: "btn pri arrow", type: "button", "data-primary": "", id: "kc-more" }, `Keep going · next ${nx.length}`); kg.onclick = () => { runKC(box, nx); box.scrollIntoView({ block: "start" }); }; b.append(kg); }
          const nl = nextLesson(); const N = nl && nl !== id ? LESSONS[nl] : null;
          if (N) b.append(h("a", { class: "btn" + (nx.length ? "" : " pri") + " arrow", href: `#/lesson/${N.id}` }, `Next lesson · ${N.code}`));
          const bk = h("button", { class: "btn ghost", type: "button" }, "Back to course"); bk.onclick = backTo; b.append(bk); w.append(b); return w; } }); } }
  function briefing(sec) { const P = L.prep;
    sec.innerHTML = `<span class="label">Briefing card</span><h2>Before and after the flight</h2>
    <div class="cards2 mt">${[["What to expect", P.expect], ["Chair-fly this", P.chairfly], ["Common mistakes", P.mistakes], ["Debrief questions", P.debrief]].filter((x) => x[1]).map(([t, list]) => `<div class="card"><span class="label">${t}</span><ul class="prose mt" style="font-size:16.5px">${list.map((x) => `<li>${rich(x)}</li>`).join("")}</ul></div>`).join("")}</div>
    ${P.note ? `<div class="note cfi">${rich(P.note)}</div>` : ""}<h3 class="mt2">Your debrief notes</h3><p class="dim" style="font-size:16px">Saved only on this device. Write what went well, what to fix, and what your instructor said.</p>`;
    const ta = h("textarea", { "aria-label": "Debrief notes" }); ta.value = S().notes[id] || ""; ta.oninput = () => { S().notes[id] = ta.value; save(); }; sec.append(ta); }
  render();
  return { destroy() { prog.destroy(); sess && sess.destroy && sess.destroy(); } };
}
