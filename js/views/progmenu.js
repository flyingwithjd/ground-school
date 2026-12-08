// The lesson progress header (one thin bar, "12 / 28 | page title", a chevron that opens a list of every page).
// Used by the lesson view and the Review blind spots lesson. The caller hands update() the whole state each time, so this file
// knows nothing about lessons: rows = [{ i, ic, t, st, tag, cls, on }], i is the caller's own step index passed back to onGo.
import { h, esc } from "../core/util.js?v=23a9e634d5";
let UID = 0;
export function progressMenu({ label = "Lesson", listLabel = "All pages", onGo }) {
  const id = "prog-menu-" + ++UID;
  const el = h("div", { class: "prog" });
  el.innerHTML = `<div class="prog-bar" role="progressbar" aria-label="${esc(label)} progress" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <button class="prog-trig" type="button" aria-expanded="false" aria-controls="${id}"><span class="prog-lab"></span><span class="prog-sep" aria-hidden="true"></span><span class="prog-ttl"></span><span class="prog-chev" aria-hidden="true">▾</span></button>
    <div class="prog-menu" id="${id}" role="group" aria-label="${esc(listLabel)}" hidden><div class="prog-head"><span class="label">${esc(listLabel)}</span><span class="label prog-sum"></span></div><ul class="prog-list"></ul><div class="prog-foot" hidden></div></div>`;
  const $ = (s) => el.querySelector(s); const bar = $(".prog-bar"), trig = $(".prog-trig"), menu = $(".prog-menu"), list = $(".prog-list"), foot = $(".prog-foot");
  let isOpen = false; const phone = window.matchMedia("(max-width: 760px)");
  function update(s) {
    bar.setAttribute("aria-valuenow", String(Math.round(s.pct * 100))); bar.firstElementChild.style.width = Math.round(s.pct * 1000) / 10 + "%";
    const lab = $(".prog-lab"); lab.textContent = s.lab; lab.style.setProperty("--n", s.width || s.lab.length);
    $(".prog-ttl").textContent = s.title; trig.setAttribute("aria-label", `${listLabel}. ${s.spoken || s.lab}: ${s.title}`);
    $(".prog-sum").textContent = s.sum || "";
    list.innerHTML = s.rows.map((r) => `<li><button type="button" class="prog-row ${r.cls || ""}${r.on ? " on" : ""}" data-i="${r.i}"${r.on ? ' aria-current="step"' : ""}><span class="ic" aria-hidden="true">${esc(r.ic)}</span><span class="t">${esc(r.t)}</span><span class="st">${r.tag ? `<span class="prog-tag">${esc(r.tag)}</span>` : ""}${r.st ? esc(r.st) : ""}</span></button></li>`).join("");
    foot.innerHTML = s.foot || ""; foot.hidden = !s.foot; if (isOpen) size(); }
  // The list never runs under the phone's bottom tab bar or off the window.
  function size() { const nav = phone.matches ? (document.getElementById("nav") || {}).offsetHeight || 0 : 0; const top = menu.getBoundingClientRect().top;
    menu.style.maxHeight = Math.max(260, Math.min(640, innerHeight - top - nav - 14)) + "px"; }
  function open() { if (isOpen) return; isOpen = true;
    const t = el.getBoundingClientRect().top; if (t > innerHeight * 0.5) scrollBy({ top: t - 110, behavior: "instant" });   // header far down the screen: bring it up so the list has room
    menu.hidden = false; el.classList.add("open"); trig.setAttribute("aria-expanded", "true"); size();
    const cur = list.querySelector("[aria-current]"); if (cur) { const want = cur.offsetTop - list.clientHeight * 0.35; let snap = 0; for (const li of list.children) if (li.offsetTop <= want + 1) snap = li.offsetTop;   // snap to a row edge so no row is cut at the top
    list.scrollTop = snap; cur.focus({ preventScroll: true }); } }
  function close(refocus) { if (!isOpen) return; isOpen = false; menu.hidden = true; el.classList.remove("open"); trig.setAttribute("aria-expanded", "false"); if (refocus) trig.focus({ preventScroll: true }); }
  trig.onclick = () => (isOpen ? close(false) : open());
  trig.onkeydown = (e) => { if (e.key === "ArrowDown" && !isOpen) { e.preventDefault(); open(); } };
  list.onclick = (e) => { const b = e.target.closest(".prog-row"); if (!b) return; close(true); onGo(+b.dataset.i); };
  list.onkeydown = (e) => { const rows = [...list.querySelectorAll(".prog-row")]; const k = rows.indexOf(document.activeElement); let n = -1;
    if (e.key === "ArrowDown") n = Math.min(rows.length - 1, k + 1); else if (e.key === "ArrowUp") n = Math.max(0, k - 1); else if (e.key === "Home") n = 0; else if (e.key === "End") n = rows.length - 1;
    if (n >= 0) { e.preventDefault(); rows[n].focus(); } };
  // outside tap (a click, so a touch scroll that starts outside never closes it), Escape, and tabbing away
  const onDoc = (e) => { if (isOpen && !el.contains(e.target)) close(false); };
  const onKey = (e) => { if (isOpen && e.key === "Escape") { e.preventDefault(); close(true); } };
  const onFocus = (e) => { if (isOpen && !el.contains(e.target)) close(false); };
  const onSize = () => isOpen && size();
  document.addEventListener("click", onDoc, true); document.addEventListener("keydown", onKey); document.addEventListener("focusin", onFocus); addEventListener("resize", onSize);
  return { el, update, close, destroy() { document.removeEventListener("click", onDoc, true); document.removeEventListener("keydown", onKey); document.removeEventListener("focusin", onFocus); removeEventListener("resize", onSize); } };
}
