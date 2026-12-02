// The part of a 3D visual that grabs touch. A phone held sideways makes a wide stage as tall as the screen, so a canvas
// that captures every touch leaves no way to scroll the page. On a touch screen, when the stage is much wider than tall,
// the canvas (and the drag box) shrinks to about 72% of the stage width and nearly its full height, so the airplane fills
// that box. The margins stay a lighter gray — a swipe there scrolls the page. Mouse, and touch on tall stages, keep the
// whole stage as the drag area.
const coarse = matchMedia("(pointer: coarse)");
export function orbitZone(stage, canvas) {
  const el = document.createElement("div"); el.className = "orbit-zone"; canvas.after(el); stage.classList.add("has3d");
  function layout() {
    const S = stage.getBoundingClientRect(); if (!S.width || !S.height) return;
    const band = Math.max(0, +(stage.dataset.band || 0)); stage.style.setProperty("--band", band + "px");
    const small = coarse.matches && S.width > Math.max(1, S.height - band) * 1.9;
    el.classList.toggle("small", small);
    stage.classList.toggle("has3d-wide", small);
    stage.style.background = small ? "#1c1c1f" : "";
    let w, h, left, top;
    if (small) {
      w = Math.round(S.width * 0.72); h = Math.round(S.height - band);
      left = Math.round((S.width - w) / 2); top = band;
      Object.assign(canvas.style, { left: left + "px", top: top + "px", width: w + "px", height: h + "px", right: "auto", bottom: "auto" });
    } else {
      canvas.style.left = canvas.style.width = canvas.style.right = canvas.style.bottom = "";
      if (!band) { canvas.style.top = ""; canvas.style.height = ""; }
      left = 0; top = band; w = Math.round(S.width); h = Math.round(S.height - band);
    }
    Object.assign(el.style, { left: left + "px", top: top + "px", width: w + "px", height: h + "px" });   // not cssText: OrbitControls keeps touch-action here
  }
  return { el, layout };
}
