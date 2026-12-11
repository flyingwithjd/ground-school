// The lesson progress header (one thin bar, "12 / 28 | page title", a chevron that opens a list of every page).
// Used by the lesson view and the Review blind spots lesson. The caller hands update() the whole state each time, so this file
// knows nothing about lessons: rows = [{ i, ic, t, st, tag, cls, on }], i is the caller's own step index passed back to onGo.
import { h, esc } from "../core/util.js?v=92b6a62952";
let UID = 0;
export function progressMenu({ label = "Lesson", listLabel = "All pages", onGo }) {
  const id = "prog-menu-" + ++UID;
  const el = h("div", { class: "prog" });
  el.innerHTML = `<div class="prog-bar" role="progressbar" aria-label="${esc(label)} progress" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <button class="prog-trig" type="button" aria-expanded="false" aria-controls="${id}"><span class="prog-lab"></span><span class="prog-sep" aria-hidden="true"></span><span class="prog-ttl"></span><span class="prog-chev" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16" focusable="false"><path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>
    <div class="prog-menu" id="${id}" role="group" aria-label="${esc(listLabel)}" hidden><div class="prog-head"><span class="label">${esc(listLabel)}</span><span class="label prog-sum"></span></div><ul class="prog-list"></ul><div class="prog-foot" hidden></div></div>`;
  const $ = (s) => el.querySelector(s); const bar = $(".prog-bar"), trig = $(".prog-trig"), menu = $(".prog-menu"), list = $(".prog-list"), foot = $(".prog-foot");
  let isOpen = false; 
  function update(s) {
    bar.setAttribute("aria-valuenow", String(Math.round(s.pct * 100))); bar.firstElementChild.style.width = Math.round(s.pct * 1000) / 10 + "%";
    const lab = $(".prog-lab"); lab.textContent = s.lab; lab.style.setProperty("--n", s.width || s.lab.length);
    $(".prog-ttl").textContent = s.title; trig.setAttribute("aria-label", `${listLabel}. ${s.spoken || s.lab}: ${s.title}`);
    $(".prog-sum").textContent = s.sum || "";
    list.innerHTML = s.rows.map((r) => `<li><button type="button" class="prog-row ${r.cls || ""}${r.on ? " on" : ""}" data-i="${r.i}"${r.on ? ' aria-current="step"' : ""}><span class="ic" aria-hidden="true">${esc(r.ic)}</span><span class="t">${esc(r.t)}</span><span class="st">${r.tag ? `<span class="prog-tag">${esc(r.tag)}</span>` : ""}${r.st ? esc(r.st) : ""}</span></button></li>`).join("");
    foot.innerHTML = s.foot || ""; foot.hidden = !s.foot; }
  function open(viaKey) { if (isOpen) return; isOpen = true;
    menu.hidden = false; el.classList.add("open"); trig.setAttribute("aria-expanded", "true");
    const cur = list.querySelector("[aria-current]"); if (cur) { const want = cur.offsetTop - list.clientHeight * 0.35; let snap = 0; for (const li of list.children) if (li.offsetTop <= want + 1) snap = li.offsetTop;   // snap to a row edge so no row is cut at the top
    list.scrollTop = snap; if (viaKey) cur.focus({ preventScroll: true });   // keyboard: move into the list; pointer/touch: leave focus on the button so the same button closes it
      // bring the list (and the header above it) into view if it opened below the fold
      const mr = menu.getBoundingClientRect(); if (mr.bottom > innerHeight || el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: "instant" }); } }
  function close(refocus) { if (!isOpen) return; isOpen = false; menu.hidden = true; el.classList.remove("open"); trig.setAttribute("aria-expanded", "false"); if (refocus) trig.focus({ preventScroll: true }); }
  trig.onclick = () => (isOpen ? close(false) : open());
  trig.onkeydown = (e) => { if (e.key === "ArrowDown") { e.preventDefault(); if (!isOpen) open(true); const c = list.querySelector("[aria-current]") || list.querySelector(".prog-row"); if (c) c.focus({ preventScroll: true }); } };
  list.onclick = (e) => { const b = e.target.closest(".prog-row"); if (!b) return; close(true); onGo(+b.dataset.i); };
  list.onkeydown = (e) => { const rows = [...list.querySelectorAll(".prog-row")]; const k = rows.indexOf(document.activeElement); let n = -1;
    if (e.key === "ArrowDown") n = Math.min(rows.length - 1, k + 1); else if (e.key === "ArrowUp") n = Math.max(0, k - 1); else if (e.key === "Home") n = 0; else if (e.key === "End") n = rows.length - 1;
    if (n >= 0) { e.preventDefault(); rows[n].focus(); } };
  // It stays open until the same button is pressed again, a row is picked, or Escape. No outside-tap close: that was what let a
  // tap on the button close the list and then reopen it.
  const onKey = (e) => { if (isOpen && e.key === "Escape") { e.preventDefault(); close(true); } };
  document.addEventListener("keydown", onKey);
  return { el, update, close, destroy() { document.removeEventListener("keydown", onKey); } };
}

// "Recommended reading" block for the footer of the lesson menu: r = lessonReading(id) from core/reading.js.
export function readingHtml(r) {
  if (!r || (!r.main.length && !r.poh)) return "";
  return `<div class="prog-reading"><span class="label">Recommended reading</span>${r.main.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener"><b>${esc(x.chapter)}</b> · ${esc(x.title)} ↗</a>`).join("")}${r.poh ? `<span class="pr-poh">Your airplane's POH${r.poh.secs.length ? " · section" + (r.poh.secs.length > 1 ? "s " : " ") + r.poh.secs.join(", ") : ""}</span>` : ""}<a class="pr-all" href="#/guide">Full study guide →</a></div>`;
}
