// FAA figure viewer and the Figure practice pages (#/figures, #/figures/<n>).
// The viewer is a native scroll box: at Fit the figure fills the box exactly, so a one-finger swipe scrolls the page; zoomed
// in, the box scrolls in both directions and hands the swipe back to the page at its edges (no scroll trap). Two-finger pinch,
// Ctrl+wheel, double-click/double-tap and the − / + / Fit buttons zoom about a point. Nothing animates: 0 frames when idle.
import { h, esc } from "../core/util.js?v=e6a81f1b38";
import { FIGS, GROUPS, SUPP, credit, figLink } from "../../data/figures.js?v=e6a81f1b38";
import { QUESTIONS, LESSONS } from "../../data/index.js?v=e6a81f1b38";
import { session } from "./quiz.js?v=e6a81f1b38";
import { autoTerms } from "../core/rich.js?v=e6a81f1b38";
const STEPS = [1, 1.5, 2, 3, 4, 6];
export function figViewer(nums, { compact = false } = {}) {
  nums = [].concat(nums).filter((n) => FIGS[n]); const wrap = h("div", { class: "figv" + (compact ? " compact" : "") });
  if (!nums.length) return wrap;
  let F = FIGS[nums[0]], z = 1, fit = 1, boxW = 0;
  const bar = h("div", { class: "figv-bar", role: "group", "aria-label": "Figure controls" });
  const tabs = h("div", { class: "figv-tabs" }); const tabBtns = nums.length < 2 ? [] : nums.map((n) => { const b = h("button", { type: "button", class: "chip" + (n === F.n ? " on" : "") }, "Figure " + n); b.onclick = () => show(n); tabs.append(b); return b; });
  if (nums.length < 2) tabs.append(h("span", { class: "figv-name" }, "Figure " + F.n));
  const out = h("button", { type: "button", class: "chip figv-z", "aria-label": "Zoom out" }, "−"), lvl = h("span", { class: "figv-lvl", "aria-live": "polite" }, "1×"), inn = h("button", { type: "button", class: "chip figv-z", "aria-label": "Zoom in" }, "+"), fitB = h("button", { type: "button", class: "chip figv-fit" }, "Fit");
  const zg = h("div", { class: "figv-zoom" }, out, lvl, inn, fitB); bar.append(tabs, zg);
  const img = h("img", { alt: "", decoding: "async", draggable: "false" }); const box = h("div", { class: "figv-box", tabindex: "0" }, img);
  const cap = h("p", { class: "src figv-cap" }); wrap.append(bar, box, cap);
  const maxZ = () => Math.max(2, (F.w * 1.6) / (F.w * fit));
  function layout() { boxW = box.clientWidth || wrap.clientWidth || 340; const vh = window.innerHeight || 800;
    const maxH = Math.min(compact ? vh * 0.56 : vh * 0.66, compact ? 560 : 820); fit = Math.min(boxW / F.w, maxH / F.h); box.classList.toggle("zoomed", z > 1.001);
    box.style.height = Math.floor(F.h * fit) + (box.offsetHeight - box.clientHeight) + "px"; size(); }
  function size() { const w = Math.floor(F.w * fit * z), hh = Math.floor(F.h * fit * z); img.style.width = w + "px"; img.style.height = hh + "px";
    box.classList.toggle("zoomed", z > 1.001); lvl.textContent = z > 1.001 ? (Math.round(z * 10) / 10) + "×" : "1×"; out.disabled = z <= 1.001; fitB.disabled = z <= 1.001; inn.disabled = z >= maxZ() - 0.001; }
  // zoom to z2 keeping the content point under (cx, cy) (box coordinates) fixed
  function zoomTo(z2, cx = box.clientWidth / 2, cy = box.clientHeight / 2) { z2 = Math.max(1, Math.min(maxZ(), z2)); if (Math.abs(z2 - z) < 1e-3) return;
    const w0 = img.offsetWidth || 1, h0 = img.offsetHeight || 1, ox = img.offsetLeft, oy = img.offsetTop;
    const nx = (box.scrollLeft + cx - ox) / w0, ny = (box.scrollTop + cy - oy) / h0; z = z2; size();
    box.scrollLeft = nx * img.offsetWidth + img.offsetLeft - cx; box.scrollTop = ny * img.offsetHeight + img.offsetTop - cy; }
  const step = (d) => { const i = STEPS.findIndex((s) => s >= z - 1e-3); const k = d > 0 ? (STEPS[i] > z + 1e-3 ? i : i + 1) : (i > 0 ? i - 1 : 0); zoomTo(STEPS[Math.max(0, Math.min(STEPS.length - 1, k))] || maxZ()); };
  out.onclick = () => step(-1); inn.onclick = () => step(1); fitB.onclick = () => { zoomTo(1); box.scrollTo(0, 0); };
  function show(n) { F = FIGS[n]; z = 1; tabBtns.forEach((b, i) => b.classList.toggle("on", nums[i] === n));
    img.src = F.src; img.alt = `${credit(F.n)}: ${F.t}`; box.setAttribute("aria-label", `${credit(F.n)}, ${F.t}. Zoomable: use the plus and minus buttons, pinch, or Ctrl and the scroll wheel.`);
    cap.innerHTML = `<span>${esc(credit(F.n))} · ${esc(F.t)}</span> <a href="${esc(figLink(F.n))}" target="_blank" rel="noopener">FAA PDF ↗</a> <a href="${esc(F.src)}" target="_blank" rel="noopener">Full size ↗</a>`;
    layout(); box.scrollTo(0, 0); }
  // Two-finger pinch (touch). One finger is never handled here, so it scrolls natively.
  let pin = null; const mid = (t) => { const r = box.getBoundingClientRect(); return [(t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top]; };
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  box.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { pin = { d: dist(e.touches), z }; } }, { passive: true });
  box.addEventListener("touchmove", (e) => { if (!pin || e.touches.length !== 2) return; e.preventDefault(); const [cx, cy] = mid(e.touches); zoomTo(pin.z * dist(e.touches) / pin.d, cx, cy); }, { passive: false });
  box.addEventListener("touchend", (e) => { if (e.touches.length < 2) pin = null; }, { passive: true });
  box.addEventListener("gesturestart", (e) => e.preventDefault());   // Safari: keep the page itself from zooming
  // Desktop: Ctrl/⌘ + wheel zooms (a plain wheel scrolls), drag pans when zoomed, double-click toggles 2× / Fit.
  box.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = box.getBoundingClientRect(); zoomTo(z * Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  let drag = null; box.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || z <= 1.001 || e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; box.setPointerCapture(e.pointerId); box.classList.add("drag"); });
  box.addEventListener("pointermove", (e) => { if (!drag) return; box.scrollLeft = drag.l - (e.clientX - drag.x); box.scrollTop = drag.t - (e.clientY - drag.y); });
  const endDrag = () => { drag = null; box.classList.remove("drag"); }; box.addEventListener("pointerup", endDrag); box.addEventListener("pointercancel", endDrag);
  box.addEventListener("dblclick", (e) => { const r = box.getBoundingClientRect(); if (z > 1.001) { zoomTo(1); box.scrollTo(0, 0); } else zoomTo(2.5, e.clientX - r.left, e.clientY - r.top); });
  box.addEventListener("keydown", (e) => { if (e.key === "+" || e.key === "=") { e.preventDefault(); step(1); } else if (e.key === "-") { e.preventDefault(); step(-1); } else if (e.key === "0") { e.preventDefault(); fitB.onclick(); } });
  let rw = 0, was = false; const ro = new ResizeObserver(() => { if (!wrap.isConnected) { if (was) ro.disconnect(); return; } was = true; const w = box.clientWidth; if (w && Math.abs(w - rw) > 1) { rw = w; const zz = z; layout(); if (zz > 1) size(); } }); ro.observe(wrap);
  show(F.n); return wrap; }

// Questions per figure, in source order
export function figQuestions(n) { return Object.values(QUESTIONS).filter((q) => q.fig && q.fig.includes(+n)).map((q) => q.id); }
const where = (F) => { const [l, s] = F.at.split("/"); const L = LESSONS[l]; return { href: `#/lesson/${l}/${s}`, name: L ? `${L.code ? L.code + " · " : ""}${L.title}` : l }; };
const page = (host) => { const p = h("div", { class: "page figpage" }); host.append(p); return p; };
function practice(host, ids, title, back) { host.innerHTML = ""; const p = page(host);
  return session(p, { queue: ids, mode: "learn", title, label: title, onExit: () => (location.hash = back), more: null }); }
export function figures(host, n) {
  if (n != null && FIGS[n]) return figurePage(host, +n);
  const p = page(host); const all = Object.values(FIGS).flatMap((F) => figQuestions(F.n)); const ids = [...new Set(all)];
  p.innerHTML = `<section class="hero"><span class="label">Figure practice · ${esc(SUPP.code)}</span><h1>Read the FAA's own figures</h1><p>On the knowledge test you answer questions from the FAA's figure book: sectional excerpts, weather reports, performance and weight and balance charts, airport diagrams and signs. These are the official figures, cropped from the FAA PDF. The questions are written for Squawk School and every answer shows how to read the figure.</p></section>`;
  const go = h("button", { type: "button", class: "btn pri arrow" }, `Practice all ${ids.length} questions`); go.onclick = () => run(ids, "Figure practice", "#/figures");
  p.append(h("div", { class: "btns mt" }, go));
  for (const [g, name] of GROUPS) { const fs = Object.values(FIGS).filter((F) => F.g === g); if (!fs.length) continue;
    const sec = h("section", { class: "mt figgroup" }); sec.innerHTML = `<span class="label">${esc(name)}</span>`;
    for (const F of fs) { const k = figQuestions(F.n).length; const w = where(F);
      const a = h("a", { class: "row grow figrow", href: `#/figures/${F.n}` }); a.innerHTML = `<span class="code">FIG ${F.n}</span><div><div class="t">${esc(F.t)}</div><div class="s">${k ? `${k} question${k > 1 ? "s" : ""}` : "Reference for other figures"} · taught in ${esc(w.name)}</div></div><span class="go">→</span>`; sec.append(a); }
    p.append(sec); }
  p.append(h("p", { class: "src mt", style: "white-space:normal" }, `Figures: ${SUPP.code}, ${SUPP.title} (FAA, ${SUPP.year}), the edition the FAA testing matrix names for the private pilot test. `), );
  const lk = h("a", { href: SUPP.page, target: "_blank", rel: "noopener", class: "src" }, "faa.gov supplements page ↗"); p.lastChild.append(lk);
  function run(list, title, back) { practice(host, list, title, back); } }
function figurePage(host, n) { const F = FIGS[n]; const p = page(host); const ids = figQuestions(n); const w = where(F);
  p.innerHTML = `<a class="label" href="#/figures">← Figure practice</a><h1 class="mt figh">Figure ${F.n}. ${esc(F.t)}</h1>`;
  p.append(figViewer([n]));
  const info = h("div", { class: "prose mt" }); info.innerHTML = `<p>${ids.length ? `${ids.length} question${ids.length > 1 ? "s" : ""} use this figure.` : "Other figures' questions use this one for reference."} It belongs with <a href="${w.href}">${esc(w.name)}</a>. Zoom with the − and + buttons, pinch with two fingers, or hold Ctrl and scroll.</p>`; autoTerms(info); p.append(info);
  if (ids.length) { const go = h("button", { type: "button", class: "btn pri arrow" }, `Practice ${ids.length} question${ids.length > 1 ? "s" : ""}`); go.onclick = () => practice(host, ids, `Figure ${n}`, `#/figures/${n}`); p.append(h("div", { class: "btns mt" }, go)); }
  const others = Object.values(FIGS).filter((x) => x.g === F.g && x.n !== n); if (others.length) { const s = h("p", { class: "src mt", style: "white-space:normal" }); s.innerHTML = "More in this group: " + others.map((x) => `<a href="#/figures/${x.n}">Figure ${x.n}</a>`).join(" · "); p.append(s); } }
// The "On the test" link at the end of a lesson page that a figure belongs with.
export function figLinks(lesson, sec) { const fs = Object.values(FIGS).filter((F) => F.at === `${lesson}/${sec}`); if (!fs.length) return null;
  const d = h("div", { class: "figlinks mt" }); d.innerHTML = `<span class="label">On the knowledge test</span>` + fs.map((F) => { const k = figQuestions(F.n).length; return `<a class="figlink" href="#/figures/${F.n}"><span>Figure ${F.n} · ${esc(F.t)}</span><span class="dim">${k ? `${k} question${k > 1 ? "s" : ""}` : "reference"} →</span></a>`; }).join(""); return d; }
