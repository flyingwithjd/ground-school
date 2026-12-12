import {horizon,rose} from "../../js/views/illustrations.js?v=0a356342a3";
import {situations} from "../data/situations.js?v=0a356342a3";
import {runwayPlan} from "../data/runways.js?v=0a356342a3";
import { lessons } from "../data/decisions.js?v=0a356342a3";
import { questions,startDrill,identificationRound,phoneticRound } from "./drills.js?v=0a356342a3";
import { esc } from "../../js/core/util.js?v=0a356342a3";
import { createAirportDiagram } from "./diagram.js?v=0a356342a3";
import { createAirport } from "../data/airports.js?v=0a356342a3";
import { MISSION_CATALOG } from "../data/missions.js?v=0a356342a3";

const ordered = [...MISSION_CATALOG].sort((a,b)=>a.order-b.order);
const find = id=>ordered.find(m=>m.id===id);
const next = store=>find(store.resume?.id) || ordered.find(m=>!store.missions[m.id]?.done) || ordered[0];
export function welcome(store) {
  const mission = next(store);
  const resume = mission.id===store.resume?.id;
  const completed = ordered.filter(m=>store.missions[m.id]?.done).length;

  return `<div class="rd-heading">
    <h1>Radio<span>.</span></h1>
    <div class="rd-track"><span>${completed} of ${ordered.length} flights complete</span>
      <div aria-hidden="true">${ordered.map(m=>`<i class="${store.missions[m.id]?.done?"done":m===mission?"current":""}"></i>`).join("")}</div>
    </div>
  </div>
  <section class="rd-opening">
    <div class="rd-brief">
      <div class="label">${resume?"Resume · Step "+(store.resume.stepIdx+1):"Up next · "+mission.duration} · ${mission.airportId}</div>
      <h2 id="next-title">${esc(mission.title)}</h2>
      <p id="brief-copy"></p>
    </div>
    <div class="rd-airframe" aria-hidden="true">${horizon()}${rose()}</div>
    <div class="btns rd-launch"><button class="btn pri arrow" id="launch">${resume?"Resume flight":"Start flight"}</button>
      <button class="btn" id="random-situation" title="A multi-step flight with a random runway">Random situation</button></div>
  </section>
  <details class="rd-prefs rd-runways">
    <summary>Runways <span id="rwy-summary"><span>Non-towered <b id="summary-field"></b></span><span>Towered <b id="summary-tower"></b></span></span></summary>
    <div class="rd-runway-layout">
      <div class="rd-controls">
        ${["field","tower"].map(key=>`<div class="rd-axis">
          <label for="runway-${key}">${key==="field"?"Non-towered":"Towered"}</label>
          <output id="ends-${key}" for="runway-${key}"></output>
          <input type="range" id="runway-${key}" min="1" max="36" value="${store.runways[key]}" step="1">
          <button type="button" class="rd-mini-btn" id="random-${key}" aria-label="Randomize ${key==="field"?"non-towered":"towered"} runway">Randomize</button>
        </div>`).join("")}
        <div class="rd-field-info"><span>Field 0 ft MSL<br>Pattern 1,000 ft MSL</span><button class="rd-mini-btn" id="runway-reset">Reset</button></div>
        ${resume?'<p class="dim">Changes apply to new flights. Resume keeps your original runways.</p>':""}
      </div>
      <div class="rd-rwy-preview"><span class="rd-north" aria-label="Magnetic north">N<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1 19 23 10 18 1 23Z" fill="#b6c9e3"/><path d="M10 1 10 18 19 23Z" fill="#5b83bb"/></svg></span><div id="rwy-map"></div><span class="label" id="rwy-bearing"></span></div>
    </div>
  </details>
  <details class="rd-prefs"><summary>Aircraft &amp; audio <span class="mono" id="profile"></span></summary>`;
}

export function library(store) {
  const review=questions.filter(q=>store.drills[q.id]===false).length;
  return `<div class="rd-settings">
    <label>Controller speed <select id="rate">${[.75,.9,1,1.15].map(v=>`<option value="${v}" ${store.rate===v?"selected":""}>${v}×</option>`).join("")}</select></label>
    <label>Lighting <select id="lighting">${["day","dusk","night"].map(v=>`<option value="${v}" ${store.lighting===v?"selected":""}>${v}</option>`).join("")}</select></label>
    <label><input type="checkbox" id="haze" ${store.haze?"checked":""}> Visual haze</label>
    <label>Mic <select id="press"><option value="hold">Hold to talk</option><option value="tap" ${store.tap?"selected":""}>Tap to talk</option></select></label>
    <label><input type="checkbox" id="clean" ${store.clean?"checked":""}> Clear audio</label>
    <label><input type="checkbox" id="light" ${store.light?"checked":""}> Map only</label>
    <label><input type="checkbox" id="left" ${store.left?"checked":""}> Left-handed</label>
    <label>ATC volume <input type="range" min="0" max="1" step=".05" id="radioVolume" value="${Number(store.radioVolume)}"></label>
    <label>Traffic volume <input type="range" min="0" max="1" step=".05" id="trafficVolume" value="${Number(store.trafficVolume)}"></label>
    <label><input type="checkbox" id="record" ${store.record?"checked":""}> Record my calls for this session</label>
    <div class="rd-asr">
      <div><strong>Aviation recognition <span class="mono">Beta</span></strong>
        <p>Practice callsigns, runway numbers and readbacks with our on-device speech model. Optional for this tab. <a href="./asr/p1/credits.txt" target="_blank" rel="noopener">Model credits</a></p>
      </div>
      <button type="button" class="rd-mini-btn" id="pilot-asr">Enable aviation model</button>
      <button type="button" class="rd-mini-btn" id="pilot-retry" hidden>Retry download</button>
      <small role="status" id="pilot-status"></small>
    </div>
    <button class="rd-mini-btn" id="mic-test">Test mic</button>
    <small>Optional recordings stay in memory for the debrief and are discarded when you leave the flight or debrief. Your current flight and its transcripts stay in this browser until completion or replacement.</small>
    ${store.resume?'<button class="rd-mini-btn" id="discard">Forget unfinished flight</button>':""}
    <div id="mic-status" role="status"></div>
  </div></details>
  <h2 class="rd-library-title">Practice library</h2><nav class="rd-tabs" aria-label="Practice library">
    ${[[0,"Flight course"],[7,"Situations"],[1,"Non-towered"],[2,"Towered"],[3,"Listening"],[4,"Single calls"],[5,"Random flights"],[6,"Reference"]].map(([i,t])=>`<button class="chip" data-tab="${i}">${t}</button>`).join("")}
  </nav>
  <section id="situations" hidden>
    <p class="rd-group-desc">${situations.filter(m=>store.missions[m.id]?.done).length} of ${situations.length} complete · Choose a short exchange below. Random situation combines calls and decisions into a longer flight.</p>
    ${situations.map(m=>`<button type="button" class="rd-case" data-situation="${m.id}"><span class="mono">${String(m.order).padStart(2,"0")}</span><strong>${esc(m.title)}</strong><small>${store.missions[m.id]?.done?"✓ ":""}${esc(m.badge)}</small></button>`).join("")}
  </section>
  <section id="drill-list" hidden><h2>Listen and decide</h2><p class="dim">Use headphones or follow the transcript. Each round includes an explanation and an FAA reference.</p>
  <div class="rd-missions">
  <button class="rd-mcard" data-drill="${review?"review":"mix"}"><span class="label">Listening</span><h3>${review?"Review "+review+" missed":"Quick drill"}</h3></button>
  <button class="rd-mcard" data-drill="identity"><span class="label">5 calls · Your aircraft</span><h3>Was that for you? →</h3><p>Pick out your full callsign among similar ones.</p></button>
  <button class="rd-mcard" data-drill="phonetic"><span class="label">5 groups · Random</span><h3>Phonetics and numbers →</h3><p>Decode three characters at a time.</p></button>
  ${lessons.map(([name,,items],i)=>`<button class="rd-mcard" data-drill="${i}"><span class="label">${items.filter((_,j)=>store.drills[i+"-"+j]).length} / ${items.length} correct</span><h3>${name} →</h3><p>${esc(items[0][1])}</p></button>`).join("")}</div></section>
  <section id="single-list" hidden><h2>Practice one call</h2><p class="dim">Jump directly to a transmission or readback. Your saved flight stays in place.</p></section>`;
}

export function bindTraining({main,store,audio,save,launch,home,hub,recognizer,singles,onRunwayChange}) {
  const el = id=>main.querySelector("#"+id);
  const mission=next(store);
  const saved=mission.id===store.resume?.id;
  function preview(key) {
    const selected=saved ? store.resume.runways || {} : store.runways;
    const ap=createAirport(mission.airportId,selected);
    el("next-title").textContent=runwayPlan(ap.id,selected).text(mission.title);
    el("brief-copy").textContent=mission.id==="sqf-pattern-first"
      ? "Make the downwind, base and final calls for Runway "+ap.activeRunway+". Speak, type or build each call."
      : runwayPlan(ap.id,selected).text(mission.short);
    const field=runwayPlan("KSQF",store.runways), tower=runwayPlan("KSQR",store.runways);
    el("summary-field").textContent=field.number+"/"+field.other;
    el("summary-tower").textContent=`${tower.number}L/${tower.other}R · ${tower.number}R/${tower.other}L`;
    el("runway-field").setAttribute("aria-valuetext","Runway "+field.number+", heading "+field.heading+" degrees");
    el("runway-tower").setAttribute("aria-valuetext","Runways "+tower.number+" left and right, heading "+tower.heading+" degrees");
    el("ends-field").textContent=field.number+" / "+field.other;
    el("ends-tower").textContent=el("summary-tower").textContent;
    const id=key==="field"?"KSQF":"KSQR";
    const sample=createAirport(id,store.runways);
    const diagram=createAirportDiagram(el("rwy-map"),sample,{preview:true});
    const threshold=sample.nodes[key==="field"?"rwy_30_lu":"rwy_28r_lu"];
    diagram.updateOwnship(threshold.x,threshold.z,threshold.hdg,true);
    el("rwy-bearing").textContent="RWY "+sample.activeRunway+" · "+runwayPlan(id,store.runways).heading+"° magnetic";
  }
  function change(key) {
    store.runways[key]=Number(el("runway-"+key).value);
    preview(key);
    save(store);
    onRunwayChange();
  }
  for(const key of ["field","tower"]) {
    const input=el("runway-"+key);
    input.oninput=()=>change(key);
    input.onfocus=()=>preview(key);
    el("random-"+key).onclick=()=>{
      input.value=(Number(input.value)+Math.floor(Math.random()*35))%36+1;
      change(key);
    };
  }
  el("runway-reset").onclick=()=>{
    store.runways.tower=28;
    el("runway-tower").value=28;
    el("runway-field").value=30;
    change("field");
  };
  preview(mission.kind==="towered"?"tower":"field");
  el("launch").onclick=()=>{audio.unlock();launch(mission,mission.id===store.resume?.id?store.resume:null)};
  const tabs=main.querySelectorAll("[data-tab]");
  function select(n) {
    tabs.forEach(b=>{b.classList.toggle("on",+b.dataset.tab===n);b.setAttribute("aria-pressed",String(+b.dataset.tab===n))});
    main.querySelectorAll(".rd-group").forEach((g,i)=>g.hidden=n!==0 && (i===2?n>2:n!==i+1));
    el("situations").hidden=n!==7;
    el("drill-list").hidden=n!==3;
    el("single-list").hidden=n!==4;
    main.querySelector(".rd-gen").hidden=n!==5;
    main.querySelector(".rd-slang-sec").hidden=n!==6;
    if (n===4) singles(el("single-list"));
    main.querySelector(".rd-fict").hidden=n>2;
  }
  tabs.forEach(b=>b.onclick=()=>select(+b.dataset.tab));
  select(0);
  main.querySelectorAll("[data-drill]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.drill;
    let queue=key==="identity"?identificationRound(store):key==="phonetic"?phoneticRound():questions.filter(q=>key==="review"?store.drills[q.id]===false:key==="mix" || q.group===+key);
    if (key==="mix" || key==="identity") {
      for(let i=queue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]]}
      queue=queue.slice(0,5);
    }
    recognizer.cancel();
    audio.setMicActive(false);
    audio.unlock();
    hub.hidden=false;
    startDrill({queue,main,store,save,audio,home});
  });
  const natural=el("natural"),demo=el("natural-test");
  natural.onchange=()=>{
    audio.stop();store.natural=natural.checked;audio.setNatural(store.natural);save(store);
  };
  demo.onclick=async()=>{
    if(demo.dataset.playing) {audio.stop();return}
    audio.unlock();
    if(audio.isMuted()) {demo.textContent="Audio muted";setTimeout(()=>{if(!demo.dataset.playing)demo.textContent="Preview"},1600);return}
    demo.dataset.playing="yes";demo.textContent="Stop";
    audio.setNatural(true);
    const playback=audio.speak({text:"Skyhawk five seven five Yankee, traffic on a two mile final. Report in sight.",role:"tower",clean:store.clean,volume:store.radioVolume,speed:store.rate});
    audio.setNatural(store.natural);
    await playback;
    delete demo.dataset.playing;demo.textContent="Preview";
  };
  el("rate").onchange=e=>{store.rate=+e.target.value;save(store)};
  el("press").onchange=e=>{store.tap=e.target.value==="tap";save(store)};
  el("lighting").onchange=e=>{store.lighting=e.target.value;save(store)};
  for(const k of ["radioVolume","trafficVolume"]) el(k).oninput=e=>{store[k]=Number(e.target.value);save(store)};
  el("record").disabled=!recognizer.supported || !window.MediaRecorder || !navigator.mediaDevices?.getUserMedia;
  el("record").onchange=e=>store.record=e.target.checked;
  for(const k of ["clean","light","left","haze"]) el(k).onchange=e=>{store[k]=e.target.checked;save(store)};
  if(el("discard")) el("discard").onclick=()=>{
    if(window.confirm("Clear this unfinished flight? Your completed flights and scores stay saved.")){store.resume=null;save(store);home()}
  };
  const mic=el("mic-test"),status=el("mic-status");
  recognizer.bind(main,()=>{
    audio.setMicActive(false);
    mic.textContent="Test mic";
    status.textContent="";
    if(recognizer.local)store.inputMode="ptt";
  });
  mic.onclick=()=>{
    if(recognizer.isListening()){recognizer.stop();return}
    audio.stop();
    audio.setMicActive(true);
    status.textContent=recognizer.local?"Starting mic…":"Say your callsign, then tap Stop. Your browser may process speech online.";
    mic.textContent="Stop";
    const reset=t=>{
      audio.setMicActive(false);
      mic.textContent="Test mic";
      status.textContent=t;
    };
    recognizer.start({onReady:()=>status.textContent="Speak a practice call, then tap Stop.",onInterim:t=>status.textContent=t,onEnd:t=>reset(t?"Heard “"+t+"”":"No speech detected. Check microphone access."),onError:()=>reset("Microphone unavailable. You can still type or build calls.")});
  };
}
