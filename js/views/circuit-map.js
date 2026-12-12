import { reduced } from "../core/util.js?v=9ca7760e36";
import { heading } from "../core/circuit.js?v=9ca7760e36";

// Runway-up schematic. Each segment ends at the next decision point.
// The airplane stays on the ramp side of the holding position through run-up.
const legs = [
  "M318 151H292Q251 151 251 190V203",
  "M251 203V215Q251 226 263 226H268Q285 226 285 243Q285 257 269 257H264",
  "M264 257H233",
  "M233 257H182Q150 257 150 226V86Q150 33 203 33H350Q403 33 403 86V180",
  "M403 180V300Q403 353 350 353H201Q150 353 150 302V297"
];
const repeat = (n, f) => Array.from({length:n}, (_,i)=>f(i)).join("");
const station = ["FBO ramp","Alfa","Run-up pad","Holding short","Right downwind","Final"];
const plane = `<path d="M0-18Q3-17 3-12L3-6 18-4 19-3 19 1 3 1 1.6 12 7 14 7 17 0 16-7 17-7 14-1.6 12-3 1-19 1-19-3-18-4-3-6-3-12Q-3-17 0-18Z" stroke="#141821" stroke-width="2" fill="#ffb641" stroke-linejoin="round"/>
  <path d="M-2-9H2L2-6H-2ZM-2 1H2L1 4H-1Z" fill="#253446"/>`;
export function circuitMap(plan, index) {
  const { runway, other, angle, wind, kt } = plan;
  const end = (id,y,rot) => `<g transform="translate(150 ${y}) rotate(${rot})">
    <path d="${repeat(8,i=>`M${-14+i*4} -4v-9`)}" stroke="#d9e6f7" stroke-width="2.5"/>
    <text y="-19" text-anchor="middle" font-size="19" font-weight="bold" fill="#fff">${id}</text></g>`;
  return `<div class="lab-chart">
    <div class="lab-tele"><b>KSQF</b><span>Wind ${heading(wind)} · ${kt} kt</span><span>CTAF 122.8</span></div>
    <svg viewBox="0 0 510 386" role="img" aria-label="Squawk Field schematic, Runway ${runway} up. Right traffic. Aircraft at ${station[index]}.">
      <defs>
        <mask id="lab-route-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="510" height="386">
          <rect width="510" height="386" fill="white"/>
          <path fill="black" d="M136 111h28v23h-28ZM136 236h28v20h-28Z"/>
        </mask>
        <pattern id="sheet" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 32V0H32" fill="none" stroke="#6f91b5" opacity=".17"/></pattern>
        <path id="alfa" d="M150 129Q150 112 167 112H237Q251 112 251 126V239Q251 257 233 257H167Q150 257 150 240M251 151H318M251 188H150M251 226H269Q285 226 285 242Q285 257 269 257H233"/>
      </defs>
      <rect width="510" height="386" fill="url(#sheet)"/>
      <g fill="none" stroke="#7991ab" opacity=".19">
        <circle cx="255" cy="194" r="158" stroke-dasharray="3 5"/><circle cx="255" cy="194" r="114"/>
        ${repeat(11,i=>`<path d="M-5 ${212+i*10}q${75+i*2} -35 90 61t120 129M329 ${-8-i*8}q100 17 139 142t92 46"/>`)}
      </g>
      <g transform="translate(61 72)">
        <circle r="35" fill="#101823" stroke="#536577"/>
        <g transform="rotate(${-10*runway})" fill="#bac9db">
          ${repeat(36,i=>`<path d="M0 -34v${i%9===0?7:3}" transform="rotate(${i*10})" stroke="currentColor" opacity=".55"/>`)}
          <text y="-41" text-anchor="middle" font-size="15">N</text>
        </g>
        <g transform="rotate(${angle})" stroke="#ffcd54" stroke-width="3" fill="none">
          <path d="M0-23V22M-9 12 0 22 9 12"/>
        </g>
        <text text-anchor="middle" y="62" font-size="14" fill="#ffd56a">WIND</text>
      </g>
      <g fill="#202f40" stroke="#5a6a82">
        <rect x="273" y="121" width="73" height="58" rx="4"/>
        ${repeat(3,i=>`<path d="M${275+i*24} 125v-19h19v19Z M${284+i*24} 125v-19"/>`)}
        <rect x="254" y="213" width="46" height="52" rx="6"/>
        <path d="M231 96V270" stroke="#425468"/>
      </g>
      <g fill="none"><use href="#alfa" stroke="#293848" stroke-width="14"/>
        <use href="#alfa" stroke="#e7bb4c" stroke-width="1.5"/>
        <path d="M159 151H189M159 226H189" stroke="#385068"/>
        <rect x="131" y="96" width="38" height="177" fill="#242f42" stroke="#bdcbe0" stroke-width="1.5"/>
        <path d="M150 136V235" stroke="#eff5ff" stroke-dasharray="7 6" stroke-width="2"/>
        ${repeat(12,i=>`<path d="M126 ${101+15*i}h1m46 0h1" stroke="#e2f0ff" stroke-linecap="round" stroke-width="2.2"/>`)}
        ${[112,188,257].map(y=>`<g transform="translate(196 ${y-8})" stroke="#ffe06e" stroke-width="2"><path d="M0 0v16m4 0V0" stroke-dasharray="3 2"/><path d="M8 0v16m4 0V0"/></g>`).join("")}
      </g>
      ${end(runway,273,0)}${end(other,96,180)}
      <g fill="#b7c9df" font-size="15"><text x="294" y="88">FBO</text>
        <rect x="212" y="133" width="21" height="23" rx="2" fill="#141819" stroke="#ffd564"/>
        <text x="218" y="150" fill="#ffd564">A</text>
        <text transform="translate(436 190) rotate(90)" text-anchor="middle" letter-spacing="2">RIGHT TRAFFIC</text>
      </g>
      <g fill="none" stroke-linecap="round" mask="url(#lab-route-mask)">
        ${legs.map((d,i)=>`<path data-leg="${i}" d="${d}" stroke="${i<index?"#ffb040":"#99b2cc"}" stroke-width="${i<index?2.7:1.6}" ${i<index?"":'stroke-dasharray="5 6" opacity=".7"'}/>`).join("")}
      </g>
      ${(index===5 && plan.conflict==="occupied") || index===1 ? `<g transform="translate(150 ${index===5?177:311}) scale(.72)" style="filter:grayscale(1)">${plane}</g>` : ""}
      <g id="lab-plane"><circle r="24" fill="#ffae2e" opacity=".13"/><circle r="24" stroke="#ffbd4f" opacity=".5" fill="none"/>${plane}</g>
    </svg>
    <div class="lab-tele"><b>${station[index]}</b><span>RWY ${runway} up · schematic</span></div>
  </div>`;
}

// Sample a short distance either side of the current point for a smooth tangent.
// Never replay the flight when reviewing an answer or jumping between phases.
export function movePlane(root, index, animate) {
  const plane = root.querySelector("#lab-plane");
  if (!plane) return;
  const path = root.querySelector(`[data-leg="${Math.max(0,index-1)}"]`);
  const length = path.getTotalLength(), start = performance.now();
  const duration = animate && !reduced() ? Math.min(3500, 480+length*4) : 0;
  function frame(now) {
    if (!plane.isConnected) return;
    const t = duration ? Math.min(1, (now-start)/duration) : 1;
    const d = index ? length*t*t*(3-2*t) : 0;
    const p = path.getPointAtLength(d), a = path.getPointAtLength(Math.max(0,d-2)), b = path.getPointAtLength(Math.min(length,d+2));
    plane.setAttribute("transform",`translate(${p.x} ${p.y}) rotate(${Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI+90})`);
    if (t<1) requestAnimationFrame(frame);
  }
  frame(start);
}
