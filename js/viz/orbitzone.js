// The part of a 3D visual that grabs touch. A phone held sideways makes a 16:9 stage as tall as the screen, so a canvas that
// captures every touch leaves no way to scroll the page. On touch screens, when the stage is much wider than tall, the drag area
// is a centered box around the model (height x 1.7) and the margins left and right stay ordinary page: a swipe there scrolls.
// Mouse, and touch on tall/square stages, keep the whole stage as the drag area.
const coarse = matchMedia("(pointer: coarse)");
export function orbitZone(stage, canvas) {
  const el = document.createElement("div"); el.className = "orbit-zone"; canvas.after(el); stage.classList.add("has3d");
  function layout() {
    const R = canvas.getBoundingClientRect(), S = stage.getBoundingClientRect(); if (!R.width || !R.height) return;
    const small = coarse.matches && R.width > R.height * 1.9, w = small ? Math.round(R.height * 1.7) : R.width;
    el.classList.toggle("small", small);
    Object.assign(el.style, { left: Math.round(R.left - S.left + (R.width - w) / 2) + "px", top: Math.round(R.top - S.top) + "px", width: Math.round(w) + "px", height: Math.round(R.height) + "px" });   // not cssText: OrbitControls keeps touch-action here
  }
  return { el, layout };
}
