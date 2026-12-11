// View control for 3D visuals. Swipes over a visual always scroll the page (nothing on the picture grabs touch or the
// mouse wheel); to look from another side, the visual gets one slim slider in its own row directly under the picture.
// It turns the camera around the scene, -180..+180 degrees from the visual's own view, and names where you are looking
// from (Front, Left side, Rear...). The row never moves or changes size; a new preset view (a part, a step) re-centres it.
import { slider } from "./base.js?v=463312f5e3";
import { h } from "../core/util.js?v=463312f5e3";
// camera azimuth (deg) -> where you are looking from. az 0 = camera ahead of the nose, +90 = off the right wing.
const SIDES = ["Front", "Front right", "Right side", "Rear right", "Rear", "Rear left", "Left side", "Front left"];
export function sideName(az) { const a = ((az % 360) + 360) % 360; return SIDES[Math.round(a / 45) % 8]; }
export function viewControl(stage, { name = null, oninput } = {}) {
  const row = h("div", { class: "viewctl" });
  const fmt = (v) => (name ? name(v) : v === 0 ? "0°" : (v > 0 ? "+" : "−") + Math.abs(v) + "°");
  const sl = slider(row, { label: "View", min: -180, max: 180, step: 1, value: 0, fmt, oninput });
  sl.input.setAttribute("aria-label", "Turn the view");
  stage.after(row); stage.classList.add("has-viewctl");
  return { el: row, get value() { return sl.value; }, set: (v, fire = false) => sl.set(v, fire), refresh: () => sl.set(sl.value, false) };
}
