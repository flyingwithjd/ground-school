// Phone variants of SVG visuals: on phones (<=600px) a visual may build a narrower picture whose labels render at 11px or more.
// export const mount = responsive(build);  build(host, opts, P) -> { destroy }.  vb(F, P, wide, phone) sets the stage aspect and returns the viewBox string.
const mq = window.matchMedia("(max-width: 600px)");
export function responsive(build) {
  return (host, opts = {}) => { let inst = build(host, opts, mq.matches); const sw = () => { inst.destroy(); host.replaceChildren(); inst = build(host, opts, mq.matches); };
    mq.addEventListener("change", sw); return { destroy() { mq.removeEventListener("change", sw); inst.destroy(); } }; };
}
export function vb(F, P, wide, phone) { const v = P ? phone : wide; if (P) F.stage.style.aspectRatio = `${v[2]} / ${v[3]}`; return v.join(" "); }
