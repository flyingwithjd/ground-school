// Tappable plain-language terms for the Radio Trainer (same look as the main course's glossary popovers).
import { RADIO_TERMS, TERM_PATTERNS } from "../data/terms.js?v=c0459b2c10";
import { esc } from "../../js/core/util.js?v=c0459b2c10";

const COMBINED = new RegExp(TERM_PATTERNS.map(([, re]) => `(${re.source})`).join("|"), "gi");

/** Escape plain text and wrap the first use of each known term in a tappable button. */
export function termify(text, seen = new Set()) {
  const s = String(text ?? "");
  let out = "";
  let last = 0;
  COMBINED.lastIndex = 0;
  let m;
  while ((m = COMBINED.exec(s))) {
    const idx = m.slice(1).findIndex((g) => g !== undefined);
    const [key, re] = TERM_PATTERNS[idx];
    // Case-sensitive patterns (acronyms) must match their own case.
    if (!re.flags.includes("i") && !new RegExp(`^(?:${re.source})$`).test(m[0])) continue;
    if (seen.has(key) || !RADIO_TERMS[key]) continue;
    seen.add(key);
    out += esc(s.slice(last, m.index)) + `<button type="button" class="gl auto rd-term" data-rterm="${esc(key)}">${esc(m[0])}</button>`;
    last = m.index + m[0].length;
  }
  return out + esc(s.slice(last));
}

let popEl = null;
let openBtn = null;
export function initTermPopovers() {
  if (popEl) return;
  popEl = document.createElement("div");
  popEl.className = "pop rd-pop";
  popEl.setAttribute("role", "dialog");
  popEl.setAttribute("aria-label", "Definition");
  popEl.hidden = true;
  document.body.appendChild(popEl);
  const close = () => { popEl.hidden = true; if (openBtn) openBtn.setAttribute("aria-expanded", "false"); openBtn = null; };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-rterm]");
    if (!b) { if (!e.target.closest || !e.target.closest(".rd-pop")) close(); return; }
    e.preventDefault();
    e.stopPropagation();
    if (openBtn === b) return close();
    const t = RADIO_TERMS[b.dataset.rterm];
    if (!t) return;
    popEl.innerHTML = `<span class="label">${esc(t.term)}</span><div class="pdef">${esc(t.def)}</div>${t.src ? `<span class="src">${esc(t.src)}</span>` : ""}`;
    popEl.hidden = false;
    openBtn = b;
    b.setAttribute("aria-expanded", "true");
    const r = b.getBoundingClientRect();
    const pw = Math.min(360, innerWidth - 24);
    popEl.style.width = pw + "px";
    popEl.style.left = Math.min(innerWidth - pw - 12, Math.max(12, r.left + r.width / 2 - pw / 2)) + "px";
    const ph = popEl.offsetHeight;
    const below = innerHeight - r.bottom - 16 >= ph;
    popEl.style.top = (below ? r.bottom + 8 : Math.max(12, r.top - ph - 8)) + "px";
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  window.addEventListener("scroll", close, { passive: true });
}
