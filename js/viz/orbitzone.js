// The part of a 3D visual that grabs touch. A phone held sideways makes a wide stage as tall as the screen, so a canvas
// that captures every touch leaves no way to scroll the page. On a touch screen, when the stage is much wider than tall,
// the drag box shrinks to about 72% of the stage width and nearly its full height, so the airplane fills that box.
// Margins match the page — a swipe there scrolls. The canvas sits in a rounded clip under the outlined box, so the black
// fill never pokes past the corners. Mouse, and touch on tall stages, keep the whole stage as the drag area.
const coarse = matchMedia("(pointer: coarse)");
export function orbitZone(stage, canvas) {
  const el = document.createElement("div"); el.className = "orbit-zone";
  const clip = document.createElement("div"); clip.className = "orbit-clip";
  canvas.after(clip); clip.append(canvas); clip.after(el); stage.classList.add("has3d");
  function layout() {
    const S = stage.getBoundingClientRect(); if (!S.width || !S.height) return;
    const band = Math.max(0, +(stage.dataset.band || 0)); stage.style.setProperty("--band", band + "px");
    const small = coarse.matches && S.width > Math.max(1, S.height - band) * 1.9;
    el.classList.toggle("small", small); clip.classList.toggle("small", small);
    stage.classList.toggle("has3d-wide", small);
    stage.style.background = "";   // margins are the page/card color, never a lighter shade
    let w, h, left, top;
    if (small) {
      w = Math.round(S.width * 0.72); h = Math.round(S.height - band);
      left = Math.round((S.width - w) / 2); top = band;
    } else {
      left = 0; top = band; w = Math.round(S.width); h = Math.round(S.height - band);
    }
    const box = { left: left + "px", top: top + "px", width: w + "px", height: h + "px" };
    Object.assign(el.style, box);   // not cssText: OrbitControls keeps touch-action here
    Object.assign(clip.style, box);
    // canvas fills the clip via CSS; drop leftover inline sizes from setTopBand or a prior layout
    canvas.style.left = canvas.style.top = canvas.style.width = canvas.style.height = canvas.style.right = canvas.style.bottom = "";
  }
  return { el, layout };
}
